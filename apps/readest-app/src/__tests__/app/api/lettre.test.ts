import { beforeEach, describe, expect, it, vi } from 'vitest';

// The Sunday letter (30 Nov 2026): signed unsubscribe links, the letter's frame,
// stopping the news, and sending only to the readers who said yes.

const validateUserAndTokenMock = vi.fn();
const updateUserById = vi.fn();
let utilisateurs: Array<{ id: string; email: string; app_metadata: Record<string, unknown> }> = [];
let admin = true;

vi.mock('@/utils/access', () => ({
  validateUserAndToken: (...a: unknown[]) => validateUserAndTokenMock(...a),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    auth: {
      admin: {
        getUserById: async (id: string) => ({
          data: { user: utilisateurs.find((u) => u.id === id) ?? null },
          error: null,
        }),
        updateUserById: (...a: unknown[]) => updateUserById(...a),
        listUsers: async () => ({ data: { users: utilisateurs }, error: null }),
      },
    },
    from: (table: string) => {
      const chaine = {
        select: () => chaine,
        eq: () => chaine,
        in: async () => ({ data: [{ user_id: 'u-oui', pseudo: 'Didine' }], error: null }),
        maybeSingle: async () => ({
          data: table === 'admins_stats' && admin ? { user_id: 'moi' } : null,
        }),
      };
      return chaine;
    },
  }),
}));

import {
  habillerLettre,
  signerDesinscription,
  verifierDesinscription,
} from '@/libs/ouiread/lettre';
import { POST as desinscrire } from '@/app/api/nouvelles/desinscrire/route';
import { POST as envoyer } from '@/app/api/nouvelles/envoyer/route';

const envois: Array<{ to: string[]; html: string; headers: Record<string, string> }> = [];

beforeEach(() => {
  process.env['SUPABASE_ADMIN_KEY'] = 'secret-de-test';
  process.env['RESEND_API_KEY'] = 're_test';
  admin = true;
  envois.length = 0;
  updateUserById.mockReset().mockResolvedValue({ error: null });
  validateUserAndTokenMock
    .mockReset()
    .mockResolvedValue({ user: { id: 'moi', email: 'moi@x.fr' } });
  utilisateurs = [
    { id: 'u-oui', email: 'oui@x.fr', app_metadata: { nouvelles_email: { oui: true } } },
    { id: 'u-non', email: 'non@x.fr', app_metadata: { nouvelles_email: { oui: false } } },
    { id: 'u-rien', email: 'rien@x.fr', app_metadata: {} },
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_u: string, i: { body: string }) => {
      envois.push(JSON.parse(i.body));
      return new Response('{"id":"e1"}', { status: 200 });
    }),
  );
});

describe('lettre', () => {
  it('signs the unsubscribe link for one account only', async () => {
    const s = await signerDesinscription('u-oui', 'k');
    expect(await verifierDesinscription('u-oui', s, 'k')).toBe(true);
    expect(await verifierDesinscription('u-non', s, 'k')).toBe(false);
    expect(await verifierDesinscription('u-oui', s, 'autre')).toBe(false);
    expect(await verifierDesinscription('u-oui', '', 'k')).toBe(false);
  });

  it('puts the pseudo in, or nothing, and the unsubscribe link at the bottom', () => {
    const avec = habillerLettre({
      corps: '<p>Bonjour {pseudo},</p>',
      pseudo: 'Didine',
      desinscription: 'L',
    });
    expect(avec).toContain('<p>Bonjour Didine,</p>');
    expect(avec).toContain('href="L"');
    const sans = habillerLettre({
      corps: '<p>Bonjour {pseudo},</p>',
      pseudo: null,
      desinscription: 'L',
    });
    expect(sans).toContain('<p>Bonjour,</p>');
    const piege = habillerLettre({
      corps: 'Bonjour {pseudo}',
      pseudo: '<b>x</b>',
      desinscription: 'L',
    });
    expect(piege).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
});

describe('POST /api/nouvelles/desinscrire', () => {
  it('stops the news with a good signature, and only then', async () => {
    const s = await signerDesinscription('u-oui', 'secret-de-test');
    const mauvais = await desinscrire(
      new Request('https://x/api/nouvelles/desinscrire', {
        method: 'POST',
        body: JSON.stringify({ u: 'u-oui', s: 'faux' }),
      }),
    );
    expect(mauvais.status).toBe(400);
    expect(updateUserById).not.toHaveBeenCalled();
    // One-tap unsubscribe from a mail app: the account and signature in the address.
    const bon = await desinscrire(
      new Request(`https://x/api/nouvelles/desinscrire?u=u-oui&s=${s}`, {
        method: 'POST',
        body: 'List-Unsubscribe=One-Click',
      }),
    );
    expect(bon.status).toBe(200);
    const [id, maj] = updateUserById.mock.calls[0]!;
    expect(id).toBe('u-oui');
    expect(maj.app_metadata.nouvelles_email.oui).toBe(false);
  });
});

describe('POST /api/nouvelles/envoyer', () => {
  const requete = (body: unknown) =>
    new Request('https://x/api/nouvelles/envoyer', { method: 'POST', body: JSON.stringify(body) });

  it('is the owner’s alone, and needs the Resend key', async () => {
    admin = false;
    expect((await envoyer(requete({ objet: 'o', corps: 'c' }))).status).toBe(403);
    admin = true;
    delete process.env['RESEND_API_KEY'];
    expect((await envoyer(requete({ objet: 'o', corps: 'c' }))).status).toBe(503);
    expect(envois).toHaveLength(0);
  });

  it('a trial goes to the owner alone', async () => {
    const r = await envoyer(requete({ objet: 'Objet', corps: '<p>Bonjour {pseudo},</p>' }));
    expect((await r.json()).envoyes).toBe(1);
    expect(envois.map((e) => e.to[0])).toEqual(['moi@x.fr']);
  });

  it('the real sending goes only to the readers who said yes, with one-tap unsubscribe', async () => {
    const r = await envoyer(
      requete({ objet: 'Objet', corps: '<p>Bonjour {pseudo},</p>', essai: false }),
    );
    expect(await r.json()).toMatchObject({ essai: false, destinataires: 1, envoyes: 1 });
    expect(envois.map((e) => e.to[0])).toEqual(['oui@x.fr']);
    expect(envois[0]!.html).toContain('Bonjour Didine,');
    expect(envois[0]!.headers['List-Unsubscribe']).toContain(
      '/api/nouvelles/desinscrire?u=u-oui&s=',
    );
    expect(envois[0]!.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  });
});
