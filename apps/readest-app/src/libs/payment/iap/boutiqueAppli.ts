import { APERCU } from '@/libs/ouiread/mois/possible';
import { ourApiUrl } from '@/services/environment';
import { getAccessToken } from '@/utils/access';
import type { IAPPurchase } from '@/utils/iap';
import { fetchAndTransformIAPPlans, purchaseIAPProduct, restoreIAPPurchases } from './client';

// Plus bought in the Google Play and App Store apps, in one call: the store's own
// window, our check (api/store/verify), and when the free trial or the paid
// period ends. The store says whether this reader still has a right to the free
// trial: we never promise one it would not give.

export const STORE_APP = ['playstore', 'appstore'].includes(
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] ?? '',
);
export const STORE_IDS = (process.env['NEXT_PUBLIC_IAP_PRODUCT_IDS'] ?? '')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);

export interface FormulePlus {
  id: string;
  /** In cents. */
  prix: number;
  devise: string;
  /** Free days this reader would get first; 0 without a trial. */
  essaiJours: number;
}

export interface FormulesPlus {
  mois: FormulePlus | null;
  an: FormulePlus | null;
}

export const chargerFormules = async (): Promise<FormulesPlus> => {
  if (APERCU) {
    const essaiJours = localStorage.getItem('lel-apercu-sans-essai') ? 0 : 7;
    return {
      mois: { id: 'mensuel', prix: 699, devise: 'EUR', essaiJours },
      an: { id: 'annuel', prix: 5999, devise: 'EUR', essaiJours },
    };
  }
  const plans = (await fetchAndTransformIAPPlans(STORE_IDS)).filter((p) => p.plan === 'plus');
  const formule = (intervalle: 'month' | 'year'): FormulePlus | null => {
    const p = plans.find((x) => x.interval === intervalle);
    return p?.productId && typeof p.price === 'number'
      ? {
          id: p.productId,
          prix: p.price,
          devise: p.currency || 'EUR',
          essaiJours: p.trialDays ?? 0,
        }
      : null;
  };
  return { mois: formule('month'), an: formule('year') };
};

export type Achat =
  | { ok: true; fin: string }
  /** The reader closed the store's window: nothing to say. */
  | { ok: false; raison: 'ferme' }
  /** Paid, and our check did not answer: « Restaurer mes achats » finishes it. */
  | { ok: false; raison: 'verification' }
  | { ok: false; raison: 'autre_compte' }
  | { ok: false; raison: 'aucun' };

/** What the reader is told when the purchase did not open Plus. */
export const REFUS: Record<Exclude<Extract<Achat, { ok: false }>['raison'], 'ferme'>, string> = {
  verification:
    'Votre achat est bien passé, mais nous n’avons pas pu ouvrir Lis et Lead Plus. Touchez « Restaurer mes achats » dans un instant.',
  autre_compte: 'Cet abonnement est déjà lié à un autre compte Lis et Lead.',
  aucun: 'Aucun abonnement en cours n’a été trouvé.',
};
export const BOUTIQUE_MUETTE =
  'La boutique ne répond pas pour l’instant. Réessayez dans un instant.';

export type AVerifier = Pick<
  IAPPurchase,
  'platform' | 'productId' | 'purchaseToken' | 'transactionId'
>;

/** Our own check of what the store sold: it opens Plus on the reader's account. */
export const verifierAchat = async (achat: AVerifier): Promise<Achat> => {
  for (let essai = 0; essai < 3; essai++) {
    if (essai) await new Promise((r) => setTimeout(r, 2000 * essai));
    try {
      const token = await getAccessToken();
      const r = await fetch(ourApiUrl('/api/store/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          platform: achat.platform,
          productId: achat.productId.split(':')[0],
          purchaseToken: achat.purchaseToken || undefined,
          transactionId: achat.transactionId || undefined,
        }),
      });
      const d = (await r.json().catch(() => ({}))) as { plan?: string; expiresAt?: string };
      if (r.status === 409) return { ok: false, raison: 'autre_compte' };
      if (r.ok) {
        return d.plan === 'plus'
          ? { ok: true, fin: d.expiresAt ?? '' }
          : { ok: false, raison: 'aucun' };
      }
    } catch {
      // No network: asked again.
    }
  }
  return { ok: false, raison: 'verification' };
};

export const acheterPlus = async (id: string): Promise<Achat> => {
  if (APERCU) {
    localStorage.setItem('lel-apercu-plus', '1');
    return { ok: true, fin: new Date(Date.now() + 7 * 86_400_000).toISOString() };
  }
  const achat: IAPPurchase | null = await purchaseIAPProduct(id).catch(() => null);
  if (achat) return verifierAchat(achat);
  // Google Play refuses to sell a subscription this reader already has (our check
  // had not answered, or the app was installed again), in the same words as a
  // window closed: looked up here, without a word when there is none. The App
  // Store may ask for a password for that: there, the reader taps « Restaurer ».
  if (process.env['NEXT_PUBLIC_DIST_CHANNEL'] === 'playstore') {
    const deja = await restaurerPlus().catch(() => null);
    if (deja && (deja.ok || deja.raison !== 'aucun')) return deja;
  }
  return { ok: false, raison: 'ferme' };
};

export const restaurerPlus = async (): Promise<Achat> => {
  const achats = await restoreIAPPurchases();
  const dernier = achats
    .filter((a) => a.productId.startsWith('lisetlead'))
    .sort((a, b) => Date.parse(b.purchaseDate) - Date.parse(a.purchaseDate))[0];
  return dernier ? verifierAchat(dernier) : { ok: false, raison: 'aucun' };
};

/** Where the subscription is stopped, in one tap: the store's own page. */
export const PAGE_ABONNEMENT =
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] === 'appstore'
    ? 'https://apps.apple.com/account/subscriptions'
    : 'https://play.google.com/store/account/subscriptions?sku=lisetlead_plus&package=com.lisetlead.app';

export const NOM_BOUTIQUE =
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] === 'appstore' ? 'l’App Store' : 'Google Play';
