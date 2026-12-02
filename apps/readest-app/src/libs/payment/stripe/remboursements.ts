import type Stripe from 'stripe';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { abonnementLisEtLead } from './essaiCarte';

// A Stripe payment taken back, by a full refund or a dispute (audit of 2 Dec
// 2026: Plus and the bought book stayed on). The Stripe account also sells for
// another business: only a payment that was for Lis et Lead is ever acted on.

export type AchatRepris =
  /** A single book or another one-time Lis et Lead product (payments row). */
  | { type: 'achat'; userId: string; paymentIntentId: string }
  /** An invoice of a Plus subscription bought on the site. */
  | { type: 'abonnement'; userId: string; subscriptionId: string; termine: boolean };

const idDe = (x: string | { id: string } | null | undefined) =>
  typeof x === 'string' ? x : (x?.id ?? null);

/** The payment intent behind a refunded or disputed charge. */
export const paiementDe = (objet: {
  payment_intent: string | { id: string } | null;
}): string | null => idDe(objet.payment_intent);

/**
 * What a payment paid for at Lis et Lead, or null for anything else. A one-time
 * purchase is our payments row for this payment intent, with a Lis et Lead
 * product (metadata plan or achat=livre). A subscription payment is an invoice
 * of a subscription that our checkout recorded (subscriptions table) and whose
 * items are all Lis et Lead plans. Only reads; a failed read throws (the webhook
 * answers 500 and Stripe delivers the event again).
 */
export const achatDuPaiement = async (
  stripe: Stripe,
  paymentIntentId: string,
): Promise<AchatRepris | null> => {
  const supabase = createSupabaseAdminClient();

  const { data: paiement, error } = await supabase
    .from('payments')
    .select('user_id, metadata')
    .eq('stripe_payment_intent_id', paymentIntentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (paiement?.user_id) {
    const meta = paiement.metadata as Record<string, unknown> | null;
    return meta?.['plan'] || meta?.['achat'] === 'livre'
      ? { type: 'achat', userId: paiement.user_id as string, paymentIntentId }
      : null;
  }

  const { data: reglements } = await stripe.invoicePayments.list({
    payment: { type: 'payment_intent', payment_intent: paymentIntentId },
    expand: ['data.invoice'],
    limit: 10,
  });
  for (const reglement of reglements) {
    const facture = reglement.invoice;
    if (typeof facture !== 'object' || (facture as Stripe.DeletedInvoice).deleted) continue;
    const subscriptionId = idDe(
      (facture as Stripe.Invoice).parent?.subscription_details?.subscription,
    );
    if (!subscriptionId) continue;
    const { data: ligne, error: erreur } = await supabase
      .from('subscriptions')
      .select('user_id')
      .eq('stripe_subscription_id', subscriptionId)
      .maybeSingle();
    if (erreur) throw new Error(erreur.message);
    if (!ligne?.user_id) continue;
    const sub = await stripe.subscriptions.retrieve(subscriptionId, {
      expand: ['items.data.price.product'],
    });
    if (!abonnementLisEtLead(sub)) continue;
    return {
      type: 'abonnement',
      userId: ligne.user_id as string,
      subscriptionId,
      termine: sub.status === 'canceled' || sub.status === 'incomplete_expired',
    };
  }
  return null;
};
