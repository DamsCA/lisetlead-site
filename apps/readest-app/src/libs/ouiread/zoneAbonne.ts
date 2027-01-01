import { createSupabaseAdminClient } from '@/utils/supabase';
import { PRODUIT_GAGNE } from '@/libs/ouiread/moisGagne';
import { getStripe } from '@/libs/payment/stripe/server';
import {
  type Abonnement,
  type Zone,
  zoneDeLAbonnement,
  zoneDuPays,
  zoneDuPrix,
} from '@/libs/payment/stripe/zones';

// Which Plus a subscriber pays for, the Africa price or the full one (owner's
// rule, 29 Nov 2026: a subscriber must never cost more than he pays, so the
// premium voice and AI translation allowances follow the price paid; the
// allowances themselves are in api/fishaudio/tts and api/ai/translate).
//
// - On the site (Stripe): the price of the subscription, « Afrique » in its
//   description or lookup key (zoneDuPrix).
// - In the stores: store_subscriptions does not keep the store's country, so
//   the reader's country (cf-ipcountry) stands for it. On the App Store every
//   African storefront has the Africa price (29 Nov 2026, 41 territories). On
//   Google Play only the countries of GOOGLE_AFRIQUE do; the others are in Google's shared
//   « other countries » groups, at the full price.
// - Plus given by hand, or won at the reading challenge (no subscription behind it):
//   the full allowance.
// Any failure to read falls back to the reader's country, like the price shown.

const ACTIFS_STRIPE = ['active', 'trialing', 'past_due'];

// A price never changes zone; a subscriber's zone is read again every 10 minutes.
const zonesDesPrix = new Map<string, Zone>();
const zonesDesAbonnes = new Map<string, { zone: Zone; jusqua: number }>();
const DUREE = 10 * 60_000;

const zoneDuPrixStripe = async (priceId: string): Promise<Zone> => {
  const connue = zonesDesPrix.get(priceId);
  if (connue) return connue;
  const prix = await getStripe().prices.retrieve(priceId);
  const zone = zoneDuPrix(prix);
  zonesDesPrix.set(priceId, zone);
  return zone;
};

const lireAbonnement = async (userId: string): Promise<Abonnement> => {
  const supabase = createSupabaseAdminClient();
  const [site, boutique] = await Promise.all([
    supabase
      .from('subscriptions')
      .select('stripe_price_id')
      .eq('user_id', userId)
      .in('status', ACTIFS_STRIPE)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('store_subscriptions')
      .select('platform')
      .eq('user_id', userId)
      .eq('status', 'active')
      .neq('product_id', PRODUIT_GAGNE)
      .gt('expires_at', new Date().toISOString())
      .order('expires_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (site.error || boutique.error) throw new Error('subscription lookup failed');
  const priceId = site.data?.stripe_price_id as string | undefined;
  if (priceId) return { source: 'stripe', zonePrix: await zoneDuPrixStripe(priceId) };
  const plateforme = boutique.data?.platform as string | undefined;
  if (plateforme === 'ios' || plateforme === 'android') return { source: 'boutique', plateforme };
  return { source: 'aucun' };
};

/** The zone whose allowances a Plus subscriber gets. */
export const zoneAbonne = async (userId: string, pays?: string | null): Promise<Zone> => {
  const memo = zonesDesAbonnes.get(userId);
  if (memo && memo.jusqua > Date.now()) return memo.zone;
  let zone: Zone;
  try {
    zone = zoneDeLAbonnement(await lireAbonnement(userId), pays);
  } catch (err) {
    console.error('zoneAbonne', err);
    return zoneDuPays(pays);
  }
  if (zonesDesAbonnes.size > 5_000) zonesDesAbonnes.clear();
  zonesDesAbonnes.set(userId, { zone, jusqua: Date.now() + DUREE });
  return zone;
};
