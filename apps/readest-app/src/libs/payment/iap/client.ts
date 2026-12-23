import { AvailablePlan } from '@/types/quota';
import { IAPService, IAPPurchase, IAPProduct } from '@/utils/iap';
import { sansDecimale } from '@/utils/prix';
import { mapProductIdToInterval, mapProductIdToUserPlan } from './utils';

const SUBSCRIPTION_SUCCESS_PATH = '/user/subscription/success';

export const getPurchaseVerifyParams = (purchase: IAPPurchase) => {
  return new URLSearchParams({
    payment: 'iap',
    platform: purchase.platform,
    product_id: purchase.productId,
    transaction_id: purchase.transactionId || '',
    original_transaction_id: purchase.originalTransactionId || '',
    package_name: purchase.packageName || '',
    order_id: purchase.orderId || '',
    purchase_token: purchase.purchaseToken || '',
  });
};

export const isIAPAvailable = async () => {
  const available = await IAPService.isAvailable();
  return available;
};

export const purchaseIAPProduct = async (productId: string) => {
  const iapService = new IAPService();
  const purchase = await iapService.purchaseProduct(productId);
  return purchase;
};

/** `silent`: without any window of the store, which then says only what it knows already. */
export const restoreIAPPurchases = async (silent = false) => {
  const iapService = new IAPService();
  const purchases = await iapService.restorePurchases(silent);
  return purchases;
};

export const initializeIAP = async () => {
  const iapService = new IAPService();
  await iapService.initialize();
  return iapService;
};

export const fetchIAPProducts = async (productIds: string[]) => {
  const iapService = new IAPService();
  await iapService.initialize();
  const products = await iapService.fetchProducts(productIds);
  return products;
};

export const transformIAPProductToAvailablePlan = (product: IAPProduct): AvailablePlan => {
  const currency = product.priceCurrencyCode || 'USD';
  return {
    plan: mapProductIdToUserPlan(product.id),
    productId: product.id,
    // As Stripe gives them (utils/prix.ts): in cents, and the CFA francs have none.
    price: Math.round(product.priceAmountMicros / (sansDecimale(currency) ? 1_000_000 : 10_000)),
    currency,
    interval: mapProductIdToInterval(product.id),
    productName: product.title,
    trialDays: product.trialDays,
  };
};

export const fetchAndTransformIAPPlans = async (productIds: string[]): Promise<AvailablePlan[]> => {
  const products = await fetchIAPProducts(productIds);
  return products.map(transformIAPProductToAvailablePlan);
};

export const getSubscriptionSuccessUrl = (purchase: IAPPurchase) => {
  const params = getPurchaseVerifyParams(purchase);
  return `${SUBSCRIPTION_SUCCESS_PATH}?${params.toString()}`;
};
