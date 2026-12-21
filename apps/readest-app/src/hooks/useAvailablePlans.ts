import { useEffect, useState } from 'react';
import { fetchAndTransformIAPPlans, isIAPAvailable } from '@/libs/payment/iap/client';
import { fetchStripePlans } from '@/libs/payment/stripe/client';
import { AvailablePlan } from '@/types/quota';
import { stubTranslation as _ } from '@/utils/misc';

// Lis et Lead's store apps (21 Dec 2026): Plus, monthly and yearly. On Google
// Play one subscription « lisetlead_plus » with two base plans (product:basePlan,
// see BillingManager.kt); on the App Store two products.
const LISETLEAD_IAP_PRODUCT_IDS = (process.env['NEXT_PUBLIC_IAP_PRODUCT_IDS'] ?? '')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);
// Google and Apple forbid any other way to pay inside their apps.
const STORE_APP = ['playstore', 'appstore'].includes(process.env['NEXT_PUBLIC_DIST_CHANNEL'] ?? '');

const READEST_IAP_PRODUCT_IDS = [
  'com.bilingify.readest.monthly.plus',
  'com.bilingify.readest.monthly.pro',
  'com.bilingify.readest.storage.1gb.purchase',
  'com.bilingify.readest.storage.2gb.purchase',
  'com.bilingify.readest.storage.5gb.purchase',
  'com.bilingify.readest.storage.10gb.purchase',
];

interface UseAvailablePlansParams {
  hasIAP: boolean;
  onError?: (message: string) => void;
}

export const useAvailablePlans = ({ hasIAP, onError }: UseAvailablePlansParams) => {
  const [availablePlans, setAvailablePlans] = useState<AvailablePlan[]>([]);
  const [iapAvailable, setIapAvailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const fetchPlans = async () => {
      setLoading(true);
      setError(null);

      try {
        if (hasIAP && (await isIAPAvailable())) {
          const plans = await fetchAndTransformIAPPlans(
            LISETLEAD_IAP_PRODUCT_IDS.length ? LISETLEAD_IAP_PRODUCT_IDS : READEST_IAP_PRODUCT_IDS,
          );
          setAvailablePlans(plans);
          setIapAvailable(true);
        } else if (!STORE_APP) {
          const plans = await fetchStripePlans();
          setAvailablePlans(plans);
        }
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Unknown error');
        setError(error);
        console.error(`Failed to fetch ${hasIAP ? 'IAP' : 'Stripe'} plans:`, error);

        if (onError) {
          onError(_('Failed to load subscription plans.'));
        }
      } finally {
        setLoading(false);
      }
    };

    fetchPlans();
  }, [hasIAP, onError]);

  return { availablePlans, iapAvailable, loading, error };
};
