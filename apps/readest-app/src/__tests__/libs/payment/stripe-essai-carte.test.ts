// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Stripe from 'stripe';

// One free trial of Plus per card (audit of 2 Dec 2026): accounts are free and
// unlimited, so the same card used to start a new 7-day trial from every new
// account. A card that already had a Lis et Lead trial now ends the new trial at
// once; another business's subscriptions on the shared account are never touched.

import {
  CLE_ABONNEMENT,
  CLE_EMPREINTE,
  empreinteDuMoyen,
  unEssaiParCarte,
} from '@/libs/payment/stripe/essaiCarte';

const s = {
  retrieve: vi.fn(),
  update: vi.fn(),
  search: vi.fn(),
  customersUpdate: vi.fn(),
  listPaymentMethods: vi.fn(),
  pmRetrieve: vi.fn(),
};

const stripe = {
  subscriptions: { retrieve: s.retrieve, update: s.update },
  customers: {
    search: s.search,
    update: s.customersUpdate,
    listPaymentMethods: s.listPaymentMethods,
  },
  paymentMethods: { retrieve: s.pmRetrieve },
} as unknown as Stripe;

const carte = (fingerprint: string) => ({ id: 'pm_1', type: 'card', card: { fingerprint } });

const abonnement = (o: { status?: string; plan?: string | null; pm?: unknown } = {}) => ({
  id: 'sub_nouveau',
  status: o.status ?? 'trialing',
  trial_end: 1_900_000_000,
  customer: 'cus_nouveau',
  default_payment_method: o.pm === undefined ? carte('fpCarteA') : o.pm,
  items: {
    data: [
      {
        price: {
          id: 'price_plus',
          product: {
            id: 'prod_plus',
            metadata: o.plan === null ? {} : { plan: o.plan ?? 'plus' },
          },
        },
      },
    ],
  },
});

beforeEach(() => {
  for (const f of Object.values(s)) f.mockReset();
  s.search.mockResolvedValue({ data: [] });
  s.update.mockResolvedValue({});
  s.customersUpdate.mockResolvedValue({});
  s.listPaymentMethods.mockResolvedValue({ data: [] });
});

describe('unEssaiParCarte', () => {
  it('a first trial with this card runs, and the card is remembered (hashed)', async () => {
    s.retrieve.mockResolvedValue(abonnement());

    expect(await unEssaiParCarte(stripe, 'sub_nouveau')).toBe('premier_essai');

    expect(s.update).not.toHaveBeenCalled();
    const empreinte = await empreinteDuMoyen(carte('fpCarteA') as Stripe.PaymentMethod);
    expect(empreinte).toMatch(/^[0-9a-f]{32}$/);
    expect(empreinte).not.toContain('fpCarteA');
    expect(s.search).toHaveBeenCalledWith(
      expect.objectContaining({ query: `metadata['${CLE_EMPREINTE}']:'${empreinte}'` }),
    );
    expect(s.customersUpdate).toHaveBeenCalledWith('cus_nouveau', {
      metadata: { [CLE_EMPREINTE]: empreinte, [CLE_ABONNEMENT]: 'sub_nouveau' },
    });
  });

  it('a card that already had a trial on another account ends the new trial now', async () => {
    s.retrieve.mockResolvedValue(abonnement());
    s.search.mockResolvedValue({
      data: [{ id: 'cus_ancien', metadata: { [CLE_ABONNEMENT]: 'sub_ancien' } }],
    });

    expect(await unEssaiParCarte(stripe, 'sub_nouveau')).toBe('essai_termine');

    expect(s.update).toHaveBeenCalledWith(
      'sub_nouveau',
      expect.objectContaining({ trial_end: 'now' }),
    );
    // Only this Lis et Lead subscription is written to; the old customer is left alone.
    expect(s.update).toHaveBeenCalledTimes(1);
    expect(s.customersUpdate).not.toHaveBeenCalled();
  });

  it('the same event delivered twice does not end the trial it recorded', async () => {
    s.retrieve.mockResolvedValue(abonnement());
    s.search.mockResolvedValue({
      data: [{ id: 'cus_nouveau', metadata: { [CLE_ABONNEMENT]: 'sub_nouveau' } }],
    });

    expect(await unEssaiParCarte(stripe, 'sub_nouveau')).toBe('premier_essai');
    expect(s.update).not.toHaveBeenCalled();
  });

  it('never touches a subscription of the other business (no plan on the product)', async () => {
    s.retrieve.mockResolvedValue(abonnement({ plan: null }));
    s.search.mockResolvedValue({ data: [{ id: 'cus_ancien', metadata: {} }] });

    expect(await unEssaiParCarte(stripe, 'sub_nouveau')).toBe('sans_objet');

    expect(s.search).not.toHaveBeenCalled();
    expect(s.update).not.toHaveBeenCalled();
    expect(s.customersUpdate).not.toHaveBeenCalled();
  });

  it('a subscription that is not in trial is left as it is', async () => {
    s.retrieve.mockResolvedValue(abonnement({ status: 'active' }));

    expect(await unEssaiParCarte(stripe, 'sub_nouveau')).toBe('sans_objet');
    expect(s.update).not.toHaveBeenCalled();
  });

  it('falls back on the customer’s card when the subscription names none', async () => {
    s.retrieve.mockResolvedValue(abonnement({ pm: null }));
    s.listPaymentMethods.mockResolvedValue({ data: [carte('fpCarteA')] });
    s.search.mockResolvedValue({
      data: [{ id: 'cus_ancien', metadata: { [CLE_ABONNEMENT]: 'sub_ancien' } }],
    });

    expect(await unEssaiParCarte(stripe, 'sub_nouveau')).toBe('essai_termine');
    expect(s.listPaymentMethods).toHaveBeenCalledWith('cus_nouveau', { limit: 1 });
  });

  it('a payment method without fingerprint lets the trial run, writing nothing', async () => {
    s.retrieve.mockResolvedValue(abonnement({ pm: { id: 'pm_x', type: 'revolut_pay' } }));

    expect(await unEssaiParCarte(stripe, 'sub_nouveau')).toBe('inconnu');
    expect(s.update).not.toHaveBeenCalled();
    expect(s.customersUpdate).not.toHaveBeenCalled();
  });

  it('Stripe refusing to end the trial is reported, never thrown', async () => {
    s.retrieve.mockResolvedValue(abonnement());
    s.search.mockResolvedValue({ data: [{ id: 'cus_ancien', metadata: {} }] });
    s.update.mockRejectedValue(new Error('permission denied'));

    expect(await unEssaiParCarte(stripe, 'sub_nouveau')).toBe('refus_impossible');
  });

  it('a Link account is recognised by its e-mail, whatever the case', async () => {
    const a = await empreinteDuMoyen({
      type: 'link',
      link: { email: 'Lecteur@Exemple.fr' },
    } as unknown as Stripe.PaymentMethod);
    const b = await empreinteDuMoyen({
      type: 'link',
      link: { email: 'lecteur@exemple.fr ' },
    } as unknown as Stripe.PaymentMethod);
    expect(a).toBe(b);
    expect(a).not.toBe(await empreinteDuMoyen(carte('fpCarteA') as Stripe.PaymentMethod));
  });
});
