import Stripe from 'stripe';
import { NextRequest, NextResponse } from 'next/server';
import {
  getStripe,
  createOrUpdateSubscription,
  createOrUpdatePayment,
  getHighestActivePlan,
} from '@/libs/payment/stripe/server';
import { type IssueEssai, unEssaiParCarte } from '@/libs/payment/stripe/essaiCarte';
import { achatDuPaiement, paiementDe } from '@/libs/payment/stripe/remboursements';
import { markPaymentRefunded } from '@/libs/payment/iap/payments';
import { createSupabaseAdminClient } from '@/utils/supabase';

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const signature = request.headers.get('stripe-signature');

    if (!signature) {
      return NextResponse.json({ error: 'Missing Stripe signature' }, { status: 401 });
    }

    const stripe = getStripe();

    let event;
    try {
      event = stripe.webhooks.constructEvent(
        body,
        signature,
        process.env['STRIPE_WEBHOOK_SECRET']!,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      console.error(`Webhook signature verification failed: ${message}`);
      return NextResponse.json(
        {
          error: `Webhook signature verification failed: ${message}`,
        },
        { status: 400 },
      );
    }

    switch (event.type) {
      case 'checkout.session.completed':
        const session = event.data.object;
        const userId = session.metadata?.['userId'];
        if (userId) {
          if (session.mode === 'subscription') {
            await handleSuccessfulSubscription(session, userId);
          } else {
            await handleSuccessfulPayment(session, userId);
          }
        }
        break;

      case 'invoice.payment_succeeded':
        await handleSuccessfulInvoice(event.data.object);
        break;

      case 'invoice.payment_failed':
        await handleFailedInvoice(event.data.object);
        break;

      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object);
        break;

      case 'customer.subscription.deleted':
        await handleSubscriptionCancelled(event.data.object.id);
        break;

      // A payment taken back (audit of 2 Dec 2026): a full refund or a dispute
      // ends the Plus subscription it paid for, or closes the book it bought.
      // A partial refund is a gesture: it changes nothing.
      case 'charge.refunded':
        if (event.data.object.refunded) {
          await handlePaymentTakenBack(paiementDe(event.data.object), 'remboursement');
        }
        break;

      case 'charge.dispute.created':
        await handlePaymentTakenBack(await disputedPayment(event.data.object), 'contestation');
        break;
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('Webhook error:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function handleSuccessfulPayment(session: Stripe.Checkout.Session, userId: string) {
  const customerId = session.customer as string;

  await createOrUpdatePayment(userId, customerId, session.id);
}

async function handleSuccessfulSubscription(session: Stripe.Checkout.Session, userId: string) {
  const customerId = session.customer as string;
  const subscriptionId = session.subscription as string;

  // One free trial per card (libs/payment/stripe/essaiCarte.ts): a card that
  // already had one pays now. A check that fails never blocks the subscription:
  // it is logged and the subscription recorded as Stripe has it.
  let essai: IssueEssai | 'echec' = 'sans_objet';
  try {
    essai = await unEssaiParCarte(getStripe(), subscriptionId);
    if (essai === 'essai_termine') {
      console.warn(`Essai par carte : carte déjà utilisée, essai terminé (${subscriptionId})`);
    }
  } catch (error) {
    essai = 'echec';
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error(`Essai par carte : vérification impossible (${subscriptionId}):`, message);
  }

  await createOrUpdateSubscription(userId, customerId, subscriptionId);

  // The card already had a trial but Stripe would not end this one: no Plus
  // from it. Plus comes with the first payment (customer.subscription.updated).
  if (essai === 'refus_impossible') {
    await createSupabaseAdminClient().from('plans').update({ plan: 'free' }).eq('id', userId);
  }
}

async function handleSuccessfulInvoice(invoice: Stripe.Invoice) {
  const customerId = invoice.customer;
  const subscriptionId = invoice.parent?.subscription_details?.subscription;

  if (!subscriptionId) {
    return;
  }

  const supabase = createSupabaseAdminClient();
  const { data: customerData } = await supabase
    .from('customers')
    .select('user_id')
    .eq('stripe_customer_id', customerId)
    .single();

  if (!customerData?.user_id) {
    console.error('Customer not found:', customerId);
    return;
  }

  await supabase
    .from('subscriptions')
    .update({
      status: 'active',
      current_period_end: new Date(invoice.lines.data[0]!.period.end * 1000).toISOString(),
    })
    .eq('stripe_subscription_id', subscriptionId);

  await supabase
    .from('plans')
    .update({
      status: 'active',
    })
    .eq('user_id', customerData.user_id);
}

async function handleFailedInvoice(invoice: Stripe.Invoice) {
  const customerId = invoice.customer;
  const subscriptionId = invoice.parent?.subscription_details?.subscription;

  if (!subscriptionId) {
    return;
  }

  const supabase = createSupabaseAdminClient();
  const { data: customerData } = await supabase
    .from('customers')
    .select('user_id')
    .eq('stripe_customer_id', customerId)
    .single();

  if (!customerData?.user_id) {
    console.error('Customer not found:', customerId);
    return;
  }

  await supabase
    .from('subscriptions')
    .update({
      status: 'past_due',
    })
    .eq('stripe_subscription_id', subscriptionId);

  await supabase
    .from('plans')
    .update({
      status: 'past_due',
    })
    .eq('id', customerData.user_id);
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
  const subscriptionId = subscription.id;

  const supabase = createSupabaseAdminClient();
  const { data: subscriptionData } = await supabase
    .from('subscriptions')
    .select('user_id, stripe_customer_id')
    .eq('stripe_subscription_id', subscriptionId)
    .single();

  if (!subscriptionData) {
    console.error('Subscription not found:', subscriptionId);
    return;
  }
  const { user_id, stripe_customer_id } = subscriptionData;
  await createOrUpdateSubscription(user_id, stripe_customer_id, subscriptionId);
}

async function handleSubscriptionCancelled(subscriptionId: string) {
  const supabase = createSupabaseAdminClient();
  await supabase
    .from('subscriptions')
    .update({
      status: 'cancelled',
      cancelled_at: new Date().toISOString(),
    })
    .eq('stripe_subscription_id', subscriptionId);

  const { data: subscriptionData } = await supabase
    .from('subscriptions')
    .select('user_id, stripe_customer_id')
    .eq('stripe_subscription_id', subscriptionId)
    .single();

  if (subscriptionData?.user_id) {
    // The user may still hold other active subscriptions (e.g. cancelling the
    // old Plus subscription after upgrading to Pro). Reflect the highest plan
    // that remains active rather than always dropping to free.
    const plan = await getHighestActivePlan(getStripe(), subscriptionData.stripe_customer_id);
    await supabase
      .from('plans')
      .update({
        plan,
        status: plan === 'free' ? 'cancelled' : 'active',
      })
      .eq('id', subscriptionData.user_id);
  }
}

/** The payment intent of a disputed charge (older charges may only name the charge). */
async function disputedPayment(dispute: Stripe.Dispute): Promise<string | null> {
  const direct = paiementDe(dispute);
  if (direct) return direct;
  const chargeId = typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.id;
  if (!chargeId) return null;
  return paiementDe(await getStripe().charges.retrieve(chargeId));
}

/**
 * A Lis et Lead payment refunded in full or disputed: the Plus subscription it
 * paid for ends now (then the plan is set as on any cancellation), or the book
 * it bought closes. Anything that was not for Lis et Lead is left alone.
 */
async function handlePaymentTakenBack(
  paymentIntentId: string | null,
  motif: 'remboursement' | 'contestation',
) {
  if (!paymentIntentId) return;
  const stripe = getStripe();
  const achat = await achatDuPaiement(stripe, paymentIntentId);
  if (!achat) return;

  if (achat.type === 'achat') {
    await markPaymentRefunded(achat.userId, 'stripe_payment_intent_id', paymentIntentId);
    console.warn(`Stripe ${motif} : achat repris (${paymentIntentId})`);
    return;
  }

  if (!achat.termine) {
    await stripe.subscriptions.cancel(achat.subscriptionId, {
      cancellation_details: { comment: `Lis et Lead : ${motif} du paiement ${paymentIntentId}` },
    });
  }
  await handleSubscriptionCancelled(achat.subscriptionId);
  console.warn(`Stripe ${motif} : abonnement ${achat.subscriptionId} terminé`);
}
