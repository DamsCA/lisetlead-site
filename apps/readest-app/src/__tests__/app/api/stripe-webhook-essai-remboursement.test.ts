// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The Stripe webhook, audit of 2 Dec 2026:
// - one free trial per card: the check runs before the subscription is
//   recorded, and its failures never block the webhook nor give Plus;
// - a full refund or a dispute ends the Lis et Lead subscription it paid for,
//   or closes the book it bought, and never touches the other business's
//   objects on the shared Stripe account.

const st = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  createOrUpdateSubscription: vi.fn(),
  getHighestActivePlan: vi.fn(),
  invoicePaymentsList: vi.fn(),
  subRetrieve: vi.fn(),
  subCancel: vi.fn(),
  subUpdate: vi.fn(),
  chargeRetrieve: vi.fn(),
  search: vi.fn(),
  customersUpdate: vi.fn(),
  listPaymentMethods: vi.fn(),
}));

const db = vi.hoisted(() => ({
  payment: null as Record<string, unknown> | null,
  subscription: null as Record<string, unknown> | null,
  updates: [] as Array<{ table: string; values: Record<string, unknown> }>,
}));

vi.mock('@/libs/payment/stripe/server', () => ({
  getStripe: () => ({
    webhooks: { constructEvent: st.constructEvent },
    invoicePayments: { list: st.invoicePaymentsList },
    subscriptions: { retrieve: st.subRetrieve, cancel: st.subCancel, update: st.subUpdate },
    charges: { retrieve: st.chargeRetrieve },
    customers: {
      search: st.search,
      update: st.customersUpdate,
      listPaymentMethods: st.listPaymentMethods,
    },
    paymentMethods: { retrieve: vi.fn() },
  }),
  createOrUpdateSubscription: st.createOrUpdateSubscription,
  createOrUpdatePayment: vi.fn(),
  getHighestActivePlan: st.getHighestActivePlan,
}));

vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      const ligne = () =>
        table === 'payments' ? db.payment : table === 'subscriptions' ? db.subscription : null;
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        in: () => Promise.resolve({ data: [], error: null }),
        maybeSingle: () => Promise.resolve({ data: ligne(), error: null }),
        single: () => Promise.resolve({ data: ligne(), error: null }),
        update: (values: Record<string, unknown>) => {
          db.updates.push({ table, values });
          return { eq: () => Promise.resolve({ data: null, error: null }) };
        },
      };
      return q;
    },
  }),
}));

import { POST } from '@/app/api/stripe/webhook/route';

const requete = () =>
  new Request('https://lisetlead.com/api/stripe/webhook', {
    method: 'POST',
    headers: { 'stripe-signature': 'sig', 'content-type': 'application/json' },
    body: '{}',
  }) as unknown as Parameters<typeof POST>[0];

const evenement = (type: string, object: Record<string, unknown>) =>
  st.constructEvent.mockReturnValue({ type, data: { object } });

const abonnementStripe = (o: { status?: string; plan?: string | null } = {}) => ({
  id: 'sub_plus',
  status: o.status ?? 'active',
  trial_end: o.status === 'trialing' ? 1_900_000_000 : null,
  customer: 'cus_1',
  default_payment_method: { id: 'pm_1', type: 'card', card: { fingerprint: 'fpA' } },
  items: {
    data: [
      {
        price: {
          id: 'price_plus',
          product: { id: 'prod_plus', metadata: o.plan === null ? {} : { plan: 'plus' } },
        },
      },
    ],
  },
});

const factureDe = (subscriptionId: string) => ({
  data: [
    {
      invoice: {
        id: 'in_1',
        parent: { subscription_details: { subscription: subscriptionId } },
      },
    },
  ],
});

const misAJour = (table: string) => db.updates.filter((u) => u.table === table);

beforeEach(() => {
  for (const f of Object.values(st)) f.mockReset();
  db.payment = null;
  db.subscription = null;
  db.updates = [];
  process.env['STRIPE_WEBHOOK_SECRET'] = 'whsec_dummy';
  st.getHighestActivePlan.mockResolvedValue('free');
  st.invoicePaymentsList.mockResolvedValue({ data: [] });
  st.search.mockResolvedValue({ data: [] });
  st.listPaymentMethods.mockResolvedValue({ data: [] });
});

describe('checkout.session.completed — one trial per card', () => {
  const session = {
    id: 'cs_1',
    mode: 'subscription',
    customer: 'cus_1',
    subscription: 'sub_plus',
    metadata: { userId: 'lecteur-1' },
  };

  it('ends the trial of a card already used, before the subscription is recorded', async () => {
    evenement('checkout.session.completed', session);
    st.subRetrieve.mockResolvedValue(abonnementStripe({ status: 'trialing' }));
    st.search.mockResolvedValue({
      data: [{ id: 'cus_ancien', metadata: { lisetlead_essai_abonnement: 'sub_ancien' } }],
    });

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(st.subUpdate).toHaveBeenCalledWith(
      'sub_plus',
      expect.objectContaining({ trial_end: 'now' }),
    );
    expect(st.subUpdate.mock.invocationCallOrder[0]!).toBeLessThan(
      st.createOrUpdateSubscription.mock.invocationCallOrder[0]!,
    );
    expect(st.createOrUpdateSubscription).toHaveBeenCalledWith('lecteur-1', 'cus_1', 'sub_plus');
  });

  it('a check that fails is logged: the subscription is still recorded, 200', async () => {
    evenement('checkout.session.completed', session);
    st.subRetrieve.mockRejectedValue(new Error('Stripe down'));

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(st.createOrUpdateSubscription).toHaveBeenCalledWith('lecteur-1', 'cus_1', 'sub_plus');
    expect(misAJour('plans')).toHaveLength(0);
  });

  it('a card already used whose trial Stripe would not end gets no Plus from it', async () => {
    evenement('checkout.session.completed', session);
    st.subRetrieve.mockResolvedValue(abonnementStripe({ status: 'trialing' }));
    st.search.mockResolvedValue({ data: [{ id: 'cus_ancien', metadata: {} }] });
    st.subUpdate.mockRejectedValue(new Error('permission denied'));

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(st.createOrUpdateSubscription).toHaveBeenCalled();
    expect(misAJour('plans').at(-1)!.values).toEqual({ plan: 'free' });
  });
});

describe('charge.refunded / charge.dispute.created', () => {
  it('a full refund of a Plus invoice cancels the subscription and drops the plan', async () => {
    evenement('charge.refunded', { id: 'ch_1', refunded: true, payment_intent: 'pi_plus' });
    st.invoicePaymentsList.mockResolvedValue(factureDe('sub_plus'));
    db.subscription = { user_id: 'lecteur-1', stripe_customer_id: 'cus_1' };
    st.subRetrieve.mockResolvedValue(abonnementStripe());

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(st.invoicePaymentsList).toHaveBeenCalledWith(
      expect.objectContaining({ payment: { type: 'payment_intent', payment_intent: 'pi_plus' } }),
    );
    expect(st.subCancel).toHaveBeenCalledWith('sub_plus', expect.anything());
    expect(misAJour('subscriptions').at(-1)!.values).toMatchObject({ status: 'cancelled' });
    expect(misAJour('plans').at(-1)!.values).toEqual({ plan: 'free', status: 'cancelled' });
  });

  it('a partial refund changes nothing', async () => {
    evenement('charge.refunded', { id: 'ch_1', refunded: false, payment_intent: 'pi_plus' });

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(st.invoicePaymentsList).not.toHaveBeenCalled();
    expect(st.subCancel).not.toHaveBeenCalled();
    expect(db.updates).toHaveLength(0);
  });

  it('a refund of the other business’s subscription is left alone', async () => {
    evenement('charge.refunded', { id: 'ch_2', refunded: true, payment_intent: 'pi_autre' });
    st.invoicePaymentsList.mockResolvedValue(factureDe('sub_autre'));
    db.subscription = null; // never recorded by our checkout

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(st.subRetrieve).not.toHaveBeenCalled();
    expect(st.subCancel).not.toHaveBeenCalled();
    expect(db.updates).toHaveLength(0);
  });

  it('a subscription whose product is not a Lis et Lead plan is never cancelled', async () => {
    evenement('charge.refunded', { id: 'ch_2', refunded: true, payment_intent: 'pi_autre' });
    st.invoicePaymentsList.mockResolvedValue(factureDe('sub_autre'));
    db.subscription = { user_id: 'lecteur-1', stripe_customer_id: 'cus_1' };
    st.subRetrieve.mockResolvedValue(abonnementStripe({ plan: null }));

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(st.subCancel).not.toHaveBeenCalled();
    expect(db.updates).toHaveLength(0);
  });

  it('a full refund of a single book closes it (payment marked refunded)', async () => {
    evenement('charge.refunded', { id: 'ch_3', refunded: true, payment_intent: 'pi_livre' });
    db.payment = { user_id: 'lecteur-1', metadata: { achat: 'livre', livre: 'le-fonceur' } };

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(misAJour('payments').at(-1)!.values).toEqual({ status: 'refunded' });
    expect(st.invoicePaymentsList).not.toHaveBeenCalled();
    expect(st.subCancel).not.toHaveBeenCalled();
  });

  it('a payments row without a Lis et Lead product is left alone', async () => {
    evenement('charge.refunded', { id: 'ch_4', refunded: true, payment_intent: 'pi_x' });
    db.payment = { user_id: 'lecteur-1', metadata: {} };

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(db.updates).toHaveLength(0);
    expect(st.invoicePaymentsList).not.toHaveBeenCalled();
  });

  it('a dispute on a Plus payment cancels the subscription', async () => {
    evenement('charge.dispute.created', { id: 'dp_1', charge: 'ch_1', payment_intent: 'pi_plus' });
    st.invoicePaymentsList.mockResolvedValue(factureDe('sub_plus'));
    db.subscription = { user_id: 'lecteur-1', stripe_customer_id: 'cus_1' };
    st.subRetrieve.mockResolvedValue(abonnementStripe());

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(st.subCancel).toHaveBeenCalledWith('sub_plus', expect.anything());
    expect(misAJour('plans').at(-1)!.values).toEqual({ plan: 'free', status: 'cancelled' });
  });

  it('a dispute that names only the charge finds its payment through it', async () => {
    evenement('charge.dispute.created', { id: 'dp_2', charge: 'ch_9', payment_intent: null });
    st.chargeRetrieve.mockResolvedValue({ id: 'ch_9', payment_intent: 'pi_livre' });
    db.payment = { user_id: 'lecteur-1', metadata: { achat: 'livre' } };

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(st.chargeRetrieve).toHaveBeenCalledWith('ch_9');
    expect(misAJour('payments').at(-1)!.values).toEqual({ status: 'refunded' });
  });

  it('an already cancelled subscription is not cancelled again, the plan still follows', async () => {
    evenement('charge.refunded', { id: 'ch_1', refunded: true, payment_intent: 'pi_plus' });
    st.invoicePaymentsList.mockResolvedValue(factureDe('sub_plus'));
    db.subscription = { user_id: 'lecteur-1', stripe_customer_id: 'cus_1' };
    st.subRetrieve.mockResolvedValue(abonnementStripe({ status: 'canceled' }));

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(st.subCancel).not.toHaveBeenCalled();
    expect(misAJour('plans').at(-1)!.values).toEqual({ plan: 'free', status: 'cancelled' });
  });
});
