import type Stripe from 'stripe';

// One free trial of Plus per card (audit of 2 Dec 2026). etatEssai allows one
// trial per ACCOUNT, and accounts are free and unlimited: the same card started
// a new 7-day trial from every new account. When a Lis et Lead trial starts
// (checkout.session.completed), the payment method's fingerprint is looked up
// among the Stripe customers that already had a trial; a card seen before ends
// the new trial at once, so its first payment is taken now. Nothing new in the
// database: the fingerprint is kept in the customer's Stripe metadata (a hash,
// never the card), on Lis et Lead's own customers only.

/** Customer metadata: hash of the payment method that had the trial. */
export const CLE_EMPREINTE = 'lisetlead_essai_carte';
/** Customer metadata: the subscription whose trial that was. */
export const CLE_ABONNEMENT = 'lisetlead_essai_abonnement';

export type IssueEssai =
  /** No Lis et Lead trial under way: nothing done. */
  | 'sans_objet'
  /** No fingerprint for this payment method: the trial runs (as before). */
  | 'inconnu'
  /** First trial for this card: recorded for the next checks. */
  | 'premier_essai'
  /** The card already had a trial: the trial ended, the first payment is due now. */
  | 'essai_termine'
  /** The card already had a trial but Stripe refused to end it: no Plus from it. */
  | 'refus_impossible';

const idDe = (x: string | { id: string } | null | undefined) =>
  typeof x === 'string' ? x : (x?.id ?? null);

/**
 * A subscription of Lis et Lead's own: every item is a product tagged with a
 * plan (metadata plan=plus), like api/stripe/plans lists them. The Stripe
 * account also sells for another business, whose subscriptions are never touched.
 * Needs the items' products expanded.
 */
export const abonnementLisEtLead = (sub: Stripe.Subscription) =>
  sub.items.data.length > 0 &&
  sub.items.data.every((item) => {
    const produit = item.price.product;
    return (
      typeof produit === 'object' &&
      !(produit as Stripe.DeletedProduct).deleted &&
      !!(produit as Stripe.Product).metadata?.['plan']
    );
  });

/**
 * What identifies the payment method behind the account: the card's (or bank
 * account's) fingerprint, the PayPal payer, the Link e-mail. Hashed (SHA-256),
 * so the metadata never holds an address. Null when the method has none.
 */
export const empreinteDuMoyen = async (pm: Stripe.PaymentMethod): Promise<string | null> => {
  const details = (pm as unknown as Record<string, Record<string, unknown> | null | undefined>)[
    pm.type
  ];
  let brut: string | null = null;
  for (const champ of ['fingerprint', 'payer_id', 'email']) {
    const valeur = details?.[champ];
    if (typeof valeur === 'string' && valeur.trim()) {
      brut = champ === 'email' ? valeur.trim().toLowerCase() : valeur.trim();
      break;
    }
  }
  if (!brut) return null;
  const octets = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${pm.type}:${brut}`),
  );
  return [...new Uint8Array(octets)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
};

/** The payment method the trial will charge: the subscription's, else the customer's latest. */
const moyenDeLAbonnement = async (
  stripe: Stripe,
  sub: Stripe.Subscription,
  customerId: string,
): Promise<Stripe.PaymentMethod | null> => {
  const direct = sub.default_payment_method;
  if (direct && typeof direct === 'object') return direct;
  if (typeof direct === 'string') return stripe.paymentMethods.retrieve(direct);
  const { data } = await stripe.customers.listPaymentMethods(customerId, { limit: 1 });
  return data[0] ?? null;
};

/**
 * Checks the trial of a subscription just bought on the site. Only reads
 * anything that is not Lis et Lead's; writes only to this Lis et Lead
 * subscription and its customer. A lookup that fails throws: the caller logs it
 * and records the subscription as usual.
 */
export const unEssaiParCarte = async (
  stripe: Stripe,
  subscriptionId: string,
): Promise<IssueEssai> => {
  const sub = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ['items.data.price.product', 'default_payment_method'],
  });
  if (sub.status !== 'trialing' || !sub.trial_end || !abonnementLisEtLead(sub)) {
    return 'sans_objet';
  }
  const customerId = idDe(sub.customer as string | { id: string });
  if (!customerId) return 'sans_objet';

  const moyen = await moyenDeLAbonnement(stripe, sub, customerId);
  const empreinte = moyen ? await empreinteDuMoyen(moyen) : null;
  if (!empreinte || !/^[0-9a-f]{32}$/.test(empreinte)) {
    console.warn(`Essai par carte : pas d’empreinte pour ${sub.id} (${moyen?.type ?? 'aucun'})`);
    return 'inconnu';
  }

  // Every customer that already had a trial with this payment method, except
  // this very trial (a webhook delivered twice must not end it).
  const { data: deja } = await stripe.customers.search({
    query: `metadata['${CLE_EMPREINTE}']:'${empreinte}'`,
    limit: 20,
  });
  const dejaUtilisee = deja.some(
    (c) => !(c.id === customerId && c.metadata?.[CLE_ABONNEMENT] === sub.id),
  );

  if (dejaUtilisee) {
    try {
      await stripe.subscriptions.update(sub.id, {
        trial_end: 'now',
        metadata: { lisetlead_essai: 'refuse_carte_deja_utilisee' },
      });
      return 'essai_termine';
    } catch (e) {
      console.error(
        `Essai par carte : impossible de terminer l’essai de ${sub.id}:`,
        e instanceof Error ? e.message : e,
      );
      return 'refus_impossible';
    }
  }

  await stripe.customers.update(customerId, {
    metadata: { [CLE_EMPREINTE]: empreinte, [CLE_ABONNEMENT]: sub.id },
  });
  return 'premier_essai';
};
