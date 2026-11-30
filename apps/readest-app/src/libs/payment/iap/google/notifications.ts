import { createSupabaseAdminClient } from '@/utils/supabase';
import { IAPStatus } from '../types';
import { mapProductIdToProductName } from '../utils';
import { markPaymentRefunded } from '../payments';
import {
  BUNDLE_ID,
  ligneBoutique,
  majLigneBoutique,
  statutDeLErreur,
  verifyGoogle,
} from '../boutique';
import { VerifyPurchaseParams, getGoogleIAPVerifier } from './verifier';
import { VerifiedPurchase, createOrUpdateSubscription, processPurchaseData } from './server';

// Google Play subscription RTDN notification types.
// https://developer.android.com/google/play/billing/rtdn-reference#sub
const enum SubscriptionNotificationType {
  IN_GRACE_PERIOD = 6,
  ON_HOLD = 5,
  PAUSED = 10,
  REVOKED = 12,
  EXPIRED = 13,
}

// Google Play voided purchase product types.
const VOIDED_PRODUCT_TYPE_SUBSCRIPTION = 1;

interface SubscriptionNotification {
  version?: string;
  notificationType: number;
  purchaseToken: string;
  subscriptionId: string;
}

interface OneTimeProductNotification {
  version?: string;
  notificationType: number;
  purchaseToken: string;
  sku: string;
}

interface VoidedPurchaseNotification {
  purchaseToken: string;
  orderId?: string;
  productType?: number;
  refundType?: number;
}

export interface DeveloperNotification {
  version?: string;
  packageName?: string;
  eventTimeMillis?: string;
  subscriptionNotification?: SubscriptionNotification;
  oneTimeProductNotification?: OneTimeProductNotification;
  voidedPurchaseNotification?: VoidedPurchaseNotification;
  testNotification?: { version?: string };
}

export interface GoogleNotificationResult {
  handled: boolean;
  reason?: string;
  notificationType?: number;
  status?: IAPStatus;
}

interface GoogleSubscriptionRow {
  user_id: string;
  product_id: string;
  order_id: string;
  package_name: string;
}

// The re-verified state is the source of truth for renewals, but terminal/grace
// events must override it: the Play API can still report a subscription as
// active immediately after a revocation, and grace periods surface as a pending
// payment state rather than an entitled one.
const overrideStatus = (status: IAPStatus, notificationType: number): IAPStatus => {
  switch (notificationType) {
    case SubscriptionNotificationType.REVOKED:
      return 'revoked';
    case SubscriptionNotificationType.EXPIRED:
    case SubscriptionNotificationType.ON_HOLD:
    case SubscriptionNotificationType.PAUSED:
      return 'expired';
    case SubscriptionNotificationType.IN_GRACE_PERIOD:
      return 'in_grace_period';
    default:
      return status;
  }
};

const buildFallbackPurchase = (
  row: GoogleSubscriptionRow,
  purchaseToken: string,
  productId: string,
  packageName: string,
  status: IAPStatus,
): VerifiedPurchase => ({
  platform: 'android',
  status,
  customerEmail: '',
  orderId: row.order_id,
  subscriptionId: row.order_id,
  planName: mapProductIdToProductName(productId),
  planType: 'subscription',
  productId,
  purchaseToken,
  expiresDate: null,
  quantity: 1,
  environment: 'production',
  packageName,
  autoRenewing: false,
});

/**
 * Lis et Lead Plus bought in the app is recorded by /api/store/verify in
 * store_subscriptions, keyed by the purchase token (audit of 30 Nov 2026: a
 * refund left Plus on until the end of the period, a renewal was only seen
 * when the app opened). Terminal events end Plus; any other event (renewal,
 * recovery, cancellation that runs to the end of the period, grace period…)
 * asks Google for the subscription's own state and end date. Null when the
 * token is not a Lis et Lead purchase.
 */
async function handleLisEtLeadSubscription(
  notificationType: number,
  purchaseToken: string,
  quand: Date,
): Promise<GoogleNotificationResult | null> {
  const ligne = await ligneBoutique('android', purchaseToken);
  if (!ligne) return null;
  const terminal = overrideStatus('active', notificationType);
  if (terminal === 'revoked' || terminal === 'expired') {
    const applique = await majLigneBoutique(ligne, { status: terminal, quand });
    return applique
      ? { handled: true, status: terminal, notificationType }
      : { handled: false, reason: 'stale_notification', status: terminal, notificationType };
  }
  let verifie;
  try {
    verifie = await verifyGoogle(purchaseToken);
  } catch (e) {
    const code = String((e as Error)?.message || e);
    // Google out of reach: answer 500 so Pub/Sub delivers the notification again.
    if (statutDeLErreur(code) === 503) throw e;
    return { handled: false, reason: code, notificationType };
  }
  const status = verifie.active ? 'active' : 'expired';
  // Google's answer is its state now: newer than any earlier check.
  await majLigneBoutique(ligne, { status, expiresAt: verifie.expiresAt, quand: new Date() });
  return { handled: true, status, notificationType };
}

const quandDe = (eventTimeMillis: string | undefined) => {
  const ms = Number(eventTimeMillis);
  return new Date(Number.isFinite(ms) && ms > 0 ? ms : Date.now());
};

async function handleSubscriptionNotification(
  notification: SubscriptionNotification,
  packageName: string | undefined,
  eventTimeMillis?: string,
): Promise<GoogleNotificationResult> {
  const { notificationType, purchaseToken, subscriptionId } = notification;
  const lisEtLead = await handleLisEtLeadSubscription(
    notificationType,
    purchaseToken,
    quandDe(eventTimeMillis),
  );
  if (lisEtLead) return lisEtLead;
  const supabase = createSupabaseAdminClient();

  const { data: row } = await supabase
    .from('google_iap_subscriptions')
    .select('user_id, product_id, order_id, package_name')
    .eq('purchase_token', purchaseToken)
    .single();

  if (!row?.user_id) {
    return { handled: false, reason: 'subscription_not_found', notificationType };
  }

  const subRow = row as GoogleSubscriptionRow;
  const productId = subscriptionId || subRow.product_id;
  const pkg = packageName || subRow.package_name;
  const verifyParams: VerifyPurchaseParams = {
    orderId: subRow.order_id,
    purchaseToken,
    productId,
    packageName: pkg,
  };

  const verificationResult = await getGoogleIAPVerifier().verifyPurchase(verifyParams);

  if (verificationResult.success) {
    const status = overrideStatus(verificationResult.status!, notificationType);
    verificationResult.status = status;
    await processPurchaseData({ id: subRow.user_id, email: '' }, verifyParams, verificationResult);
    return { handled: true, status, notificationType };
  }

  // Re-verification failed (e.g. a revoked purchase is no longer queryable).
  // For terminal events we still downgrade the user using the stored row.
  const status = overrideStatus('expired', notificationType);
  await createOrUpdateSubscription(
    subRow.user_id,
    buildFallbackPurchase(subRow, purchaseToken, productId, pkg, status),
  );
  return { handled: true, status, notificationType };
}

async function handleVoidedPurchase(
  notification: VoidedPurchaseNotification,
  eventTimeMillis?: string,
): Promise<GoogleNotificationResult> {
  const { purchaseToken, productType } = notification;
  const supabase = createSupabaseAdminClient();

  if (productType === VOIDED_PRODUCT_TYPE_SUBSCRIPTION) {
    // A refunded Lis et Lead subscription: Plus ends now.
    const ligne = await ligneBoutique('android', purchaseToken);
    if (ligne) {
      const applique = await majLigneBoutique(ligne, {
        status: 'revoked',
        quand: quandDe(eventTimeMillis),
      });
      return applique
        ? { handled: true, status: 'revoked' }
        : { handled: false, reason: 'stale_notification', status: 'revoked' };
    }
    const { data: row } = await supabase
      .from('google_iap_subscriptions')
      .select('user_id, product_id, order_id, package_name')
      .eq('purchase_token', purchaseToken)
      .single();

    if (!row?.user_id) {
      return { handled: false, reason: 'subscription_not_found' };
    }

    const subRow = row as GoogleSubscriptionRow;
    await createOrUpdateSubscription(
      subRow.user_id,
      buildFallbackPurchase(
        subRow,
        purchaseToken,
        subRow.product_id,
        subRow.package_name,
        'revoked',
      ),
    );
    return { handled: true, status: 'revoked' };
  }

  const { data: paymentRow } = await supabase
    .from('payments')
    .select('user_id')
    .eq('google_purchase_token', purchaseToken)
    .single();

  if (!paymentRow?.user_id) {
    return { handled: false, reason: 'payment_not_found' };
  }

  await markPaymentRefunded(paymentRow.user_id, 'google_purchase_token', purchaseToken);
  return { handled: true, status: 'revoked' };
}

export async function handleGoogleNotification(
  messageData: string,
): Promise<GoogleNotificationResult> {
  const decoded = Buffer.from(messageData, 'base64').toString('utf-8');
  const notification = JSON.parse(decoded) as DeveloperNotification;

  if (notification.testNotification) {
    return { handled: false, reason: 'test_notification' };
  }

  // The Lis et Lead app (com.lisetlead.app) is always expected, whatever the
  // upstream package set in GOOGLE_IAP_PACKAGE_NAME.
  const expectedPackage = process.env['GOOGLE_IAP_PACKAGE_NAME'];
  if (
    expectedPackage &&
    notification.packageName &&
    notification.packageName !== expectedPackage &&
    notification.packageName !== BUNDLE_ID
  ) {
    throw new Error(`Unexpected package name: ${notification.packageName}`);
  }

  if (notification.voidedPurchaseNotification) {
    return handleVoidedPurchase(
      notification.voidedPurchaseNotification,
      notification.eventTimeMillis,
    );
  }

  if (notification.subscriptionNotification) {
    return handleSubscriptionNotification(
      notification.subscriptionNotification,
      notification.packageName,
      notification.eventTimeMillis,
    );
  }

  // One-time product purchases are recorded by the client verification flow;
  // their refunds arrive as voided purchase notifications instead.
  if (notification.oneTimeProductNotification) {
    return { handled: false, reason: 'ignored_one_time_event' };
  }

  return { handled: false, reason: 'unknown_notification' };
}
