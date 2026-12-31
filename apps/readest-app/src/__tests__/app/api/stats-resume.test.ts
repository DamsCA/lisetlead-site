import { beforeEach, describe, expect, it, vi } from 'vitest';

// /stats counted wrong past 1,000 rows (Supabase's ceiling per request) and read
// only the shared Stripe account's latest 100 subscriptions and payments (audit
// of 30 Nov 2026). Everything is now read page by page.

const listeAbonnements = vi.fn();
const listePaiements = vi.fn();
let tables: Record<string, Array<Record<string, unknown>>> = {};
const pagesLues: string[] = [];

vi.mock('@/utils/access', () => ({
  validateUserAndToken: async () => ({ user: { id: 'moi' } }),
}));
vi.mock('@/utils/empreinte', () => ({
  COOKIE_PROPRIETAIRE: 'lel_proprietaire',
  empreinteReseau: async () => 'reseau',
}));
vi.mock('@/libs/payment/stripe/server', () => ({
  getStripe: () => ({
    subscriptions: {
      list: (p: unknown) => ({ autoPagingToArray: async () => listeAbonnements(p) }),
    },
    charges: { list: (p: unknown) => ({ autoPagingToArray: async () => listePaiements(p) }) },
  }),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    rpc: async () => ({
      data: {
        entonnoir: { visiteurs: 1, invitation: 0, clic: 0, inscrits: 0 },
        clients_stripe: [{ stripe_customer_id: 'cus_1', email: 'a@x.fr', vous: false }],
      },
      error: null,
    }),
    from: (table: string) => {
      const q: Record<string, unknown> = {
        select: () => q,
        in: () => q,
        eq: () => q,
        not: () => q,
        gte: () => q,
        gt: () => q,
        order: () => q,
        upsert: async () => ({ error: null }),
        maybeSingle: async () => ({ data: { user_id: 'moi' } }),
        range: async (de: number, a: number) => {
          pagesLues.push(table);
          return { data: (tables[table] ?? []).slice(de, a + 1), error: null };
        },
      };
      // admins_stats is also awaited whole (the owner's accounts).
      return table === 'admins_stats'
        ? Object.assign(Promise.resolve({ data: [{ user_id: 'moi' }], error: null }), q)
        : q;
    },
  }),
}));

import { GET } from '@/app/api/stats/resume/route';

beforeEach(() => {
  pagesLues.length = 0;
  tables = {
    visites: Array.from({ length: 2500 }, (_, i) => ({
      id: i,
      evenement: 'livre_ouvert',
      visiteur: `v${i}`,
      at: new Date().toISOString(),
    })),
    usage_stats: Array.from({ length: 1200 }, (_, i) => ({
      user_id: `l${i}`,
      usage_date: '2026-11-30',
    })),
    notif_abonnements: Array.from({ length: 1001 }, (_, i) => ({
      id: i,
      user_id: `l${i}`,
      type: 'web',
    })),
    notif_envois: [],
  };
  listeAbonnements.mockReset().mockResolvedValue([
    {
      customer: 'cus_1',
      status: 'active',
      items: { data: [{ price: { unit_amount: 699, currency: 'eur', recurring: {} } }] },
      start_date: 1_700_000_000,
      cancel_at_period_end: false,
      canceled_at: null,
      ended_at: null,
    },
  ]);
  listePaiements.mockReset().mockResolvedValue([]);
});

describe('GET /api/stats/resume', () => {
  it('counts past 1,000 rows, page by page', async () => {
    const r = await GET(
      new Request('https://lisetlead.com/api/stats/resume?jours=7', {
        headers: { authorization: 'Bearer x' },
      }) as never,
    );
    const d = await r.json();
    expect(d.lecture.livre_ouvert).toBe(2500);
    expect(d.lecteurs.ontLu).toBe(1200);
    expect(d.notifications.web).toBe(1001);
    // visites: 3 pages for the events and 3 for the signed-in visits.
    expect(pagesLues.filter((t) => t === 'visites')).toHaveLength(6);
  });

  it('counts once each visitor sent to a store, and those whose store opened', async () => {
    const at = new Date().toISOString();
    const visite = (visiteur: string, evenement: string) => ({ visiteur, evenement, at });
    tables['visites'] = [
      visite('a', 'invitation_vue'),
      visite('a', 'invitation_app_store'),
      visite('a', 'invitation_app_store_parti'),
      visite('a', 'invitation_app_store'),
      visite('b', 'liens_play'),
      visite('b', 'invitation_play'),
      // Inside TikTok, then in the phone's own browser: counted there, on /appli.
      visite('c', 'invitation_page_appli'),
      visite('d', 'liens_app_store'),
      visite('d', 'liens_app_store_parti'),
    ];
    const r = await GET(
      new Request('https://lisetlead.com/api/stats/resume?jours=7', {
        headers: { authorization: 'Bearer x' },
      }) as never,
    );
    expect((await r.json()).boutiques).toEqual({ touchees: 3, ouvertes: 2 });
  });

  it('asks Stripe for every page of each Lis et Lead customer', async () => {
    const r = await GET(
      new Request('https://lisetlead.com/api/stats/resume', {
        headers: { authorization: 'Bearer x' },
      }) as never,
    );
    const d = await r.json();
    expect(listeAbonnements).toHaveBeenCalledWith(
      expect.objectContaining({ customer: 'cus_1', status: 'all' }),
    );
    expect(listePaiements).toHaveBeenCalledWith(expect.objectContaining({ customer: 'cus_1' }));
    expect(d.argent.abonnes).toBe(1);
  });
});
