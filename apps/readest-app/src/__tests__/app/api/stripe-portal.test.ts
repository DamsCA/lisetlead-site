import { beforeEach, describe, expect, it, vi } from 'vitest';

// The subscription portal (audit of 30 Nov 2026): its legal links never come
// from the caller's Origin, and its return address is the site's when the
// request has no Origin.

const creerConfiguration = vi.fn();
const creerSession = vi.fn();

vi.mock('@/utils/access', () => ({
  validateUserAndToken: async () => ({ user: { id: 'u1' }, token: 't' }),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        single: async () => ({ data: { stripe_customer_id: 'cus_1' } }),
      };
      return q;
    },
  }),
}));
vi.mock('@/libs/payment/stripe/server', () => ({
  getStripe: () => ({
    billingPortal: {
      configurations: {
        list: async () => ({ data: [] }),
        create: (...a: unknown[]) => creerConfiguration(...a),
      },
      sessions: { create: (...a: unknown[]) => creerSession(...a) },
    },
  }),
}));

import { POST } from '@/app/api/stripe/portal/route';

const demande = (origine?: string) =>
  POST(
    new Request('https://lisetlead.com/api/stripe/portal', {
      method: 'POST',
      headers: { authorization: 'Bearer x', ...(origine ? { origin: origine } : {}) },
    }) as never,
  );

beforeEach(() => {
  creerConfiguration.mockReset().mockResolvedValue({ id: 'bpc_1' });
  creerSession.mockReset().mockResolvedValue({ url: 'https://billing.stripe.com/s' });
});

describe('POST /api/stripe/portal', () => {
  it('writes the legal links on the site itself, whatever the Origin', async () => {
    const res = await demande('https://ailleurs.example');
    expect(res.status).toBe(200);
    const config = creerConfiguration.mock.calls[0]![0];
    expect(config.business_profile.privacy_policy_url).toBe(
      'https://lisetlead.com/confidentialite',
    );
    expect(config.business_profile.terms_of_service_url).toBe('https://lisetlead.com/cgv');
    expect(creerSession.mock.calls[0]![0].return_url).toBe('https://lisetlead.com/user');
  });

  it('returns to the site when the request has no Origin', async () => {
    await demande();
    expect(creerSession.mock.calls[0]![0].return_url).toBe('https://lisetlead.com/user');
  });
});
