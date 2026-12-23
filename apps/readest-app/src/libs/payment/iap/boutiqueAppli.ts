import { APERCU } from '@/libs/ouiread/mois/possible';
import { ourApiUrl } from '@/services/environment';
import { getAccessToken, getSubscriptionPlan } from '@/utils/access';
import { eventDispatcher } from '@/utils/event';
import type { IAPPurchase } from '@/utils/iap';
import { lecteurIci } from '@/utils/lecteurIci';
import { openExternalUrl } from '@/utils/open';
import {
  fetchAndTransformIAPPlans,
  fetchIAPProducts,
  initializeIAP,
  purchaseIAPProduct,
  restoreIAPPurchases,
} from './client';

// Plus bought in the Google Play and App Store apps, in one call: the store's own
// window, our check (api/store/verify), and when the free trial or the paid
// period ends. The store says whether this reader still has a right to the free
// trial: we never promise one it would not give.

export const STORE_APP = ['playstore', 'appstore'].includes(
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] ?? '',
);
const SUR_IPHONE = process.env['NEXT_PUBLIC_DIST_CHANNEL'] === 'appstore';
/** A store, by the phones it sells to. */
export type Boutique = 'ios' | 'android';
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

/**
 * Whether the store will renew this reader's subscription, or they stopped it;
 * null without one, or without an answer.
 */
export const seraRenouvele = async (): Promise<boolean | null> => {
  if (APERCU) return !localStorage.getItem('lel-apercu-arrete');
  const dits = (await fetchIAPProducts(STORE_IDS))
    .map((p) => p.renews)
    .filter((r) => typeof r === 'boolean');
  return dits.length ? dits.some(Boolean) : null;
};

export type Achat =
  /**
   * `essai`: it begins with free days, and this comes after (« 59,99 € par an »);
   * empty when they were taken with another phone, which alone knows the price.
   * `chez`: said by our server, and by it alone: the store they were taken in.
   */
  | { ok: true; fin: string; essai?: string; chez?: Boutique }
  /** The reader closed the store's window: nothing to say. */
  | { ok: false; raison: 'ferme' }
  /** Paid, and our check did not answer: « Restaurer mes achats » finishes it. */
  | { ok: false; raison: 'verification' }
  | { ok: false; raison: 'autre_compte' }
  /** The same, come across in the store: « Restaurer mes achats » may bring it here. */
  | { ok: false; raison: 'partage' }
  | { ok: false; raison: 'aucun' }
  /** Agreed later: by a parent (iPhone), or with cash or a bank (Google Play). */
  | { ok: false; raison: 'attente' }
  /** The store's window could not even open. */
  | { ok: false; raison: 'muette' };

export const BOUTIQUE_MUETTE =
  'La boutique ne répond pas pour l’instant. Réessayez dans un instant.';

/** What the reader is told when the purchase did not open Plus. */
export const REFUS: Record<Exclude<Extract<Achat, { ok: false }>['raison'], 'ferme'>, string> = {
  verification:
    'Votre achat est bien passé, mais nous n’avons pas pu ouvrir Lis et Lead Plus. Touchez « Restaurer mes achats » dans un instant.',
  autre_compte:
    'Cet abonnement est lié à un autre compte Lis et Lead. Connectez-vous avec ce compte.',
  partage:
    'L’abonnement de ce téléphone est ouvert sur un autre compte Lis et Lead. Connectez-vous avec ce compte, ou touchez « Restaurer mes achats » pour l’ouvrir ici à la place.',
  aucun: 'Aucun abonnement en cours n’a été trouvé.',
  attente:
    'Votre demande est partie. Lis et Lead Plus s’ouvrira ici dès que le paiement sera accepté.',
  muette: BOUTIQUE_MUETTE,
};

export type AVerifier = Pick<
  IAPPurchase,
  | 'platform'
  | 'productId'
  | 'purchaseToken'
  | 'transactionId'
  | 'originalTransactionId'
  | 'purchaseDate'
>;

const JOUR_MS = 86_400_000;

// A purchase under way, kept until our check answers. The app may be closed, or
// lose its network, while the reader pays or just after: finished by itself at the
// next opening (components/OffrePlus), for the same reader. For a month: someone who
// paid and comes back late must still find Plus open. By reader, '' when their name was
// not known: two may share a phone, and one never undoes what the other has paid.
const CLE_ACHAT = 'lel-achat-en-cours';
const DUREE_ACHAT_MS = 30 * JOUR_MS;
/** The free days a purchase begins with. */
interface Offert {
  jours: number;
  /** What is paid after them (see Achat, `essai`). */
  prix: string;
}
interface EnCours {
  id: string;
  /** What the store sold; null as long as it has not answered. */
  achat: AVerifier | null;
  /**
   * By formula asked for: an iPhone may sell one after all when the reader has asked
   * for the other since.
   */
  essais?: Record<string, Offert>;
  /** Come across in the store, not sold here, nor asked for (see api/store/verify, keepOwner). */
  trouve?: boolean;
  le: number;
}

const lireNotes = (): Record<string, EnCours> => {
  try {
    const notes = JSON.parse(localStorage.getItem(CLE_ACHAT) || '{}') as Record<string, EnCours>;
    return Object.fromEntries(
      Object.entries(notes).filter(([, p]) => p?.id && Date.now() - p.le < DUREE_ACHAT_MS),
    );
  } catch {
    return {};
  }
};
const lireEnCours = (): EnCours | null => {
  const notes = lireNotes();
  return notes[lecteurIci() ?? ''] ?? notes[''] ?? null;
};
const garderEnCours = (p: EnCours | null) => {
  const moi = lecteurIci() ?? '';
  const { [moi]: _mien, '': _inconnu, ...notes } = lireNotes();
  if (p) notes[moi] = p;
  try {
    if (Object.keys(notes).length) localStorage.setItem(CLE_ACHAT, JSON.stringify(notes));
    else localStorage.removeItem(CLE_ACHAT);
  } catch {
    // « Restaurer mes achats » finds it.
  }
};
/** What the other readers of this phone have paid for, or are asking for. */
const desAutres = () =>
  Object.entries(lireNotes()).flatMap(([de, p]) =>
    de && de !== lecteurIci() && !p.trouve ? [p] : [],
  );
/** Said by the phone: a purchase came that no window waits for (utils/rappelNatif). */
export const ACHAT_RECU = 'lel-achat-recu';
/** An iPhone gives each period a number of its own; the first one's stays. */
const numero = (a: AVerifier) => a.purchaseToken || a.originalTransactionId || a.transactionId;
const memeAchat = (a: AVerifier, b: AVerifier) => numero(a) === numero(b);
/** This phone has already looked at what this reader has in the store. */
const CLE_CONNU = 'lel-achat-connu';
const noterConnu = () => {
  try {
    localStorage.setItem(CLE_CONNU, lecteurIci() ?? '');
  } catch {
    // Looked at again at the next opening.
  }
};
/** Plus is open, and this phone does not know by what (see duCompte). */
const prisAilleurs = () => {
  try {
    const jeton = localStorage.getItem('token');
    return (
      !!jeton &&
      getSubscriptionPlan(jeton) !== 'free' &&
      localStorage.getItem(CLE_CONNU) !== lecteurIci()
    );
  } catch {
    return false;
  }
};

/** Google Play names the subscription alone, without « :annuel ». */
const sansFormule = (id: string) => id.split(':')[0]!;

/** The free days this purchase begins with, when it was asked for here. */
const offertAvec = ({ productId }: Pick<AVerifier, 'productId'>) => {
  const p = lireEnCours();
  return p?.essais?.[sansFormule(p.id) === productId ? p.id : productId];
};
/**
 * See Achat, `essai`. None for a paid period, which lasts a month at least: our check
 * may come after the free days. The stores' own test purchases last a day at most.
 */
const suiteDe = (
  { purchaseDate }: Pick<AVerifier, 'purchaseDate'>,
  fin: string,
  apres?: string,
) => {
  const jours = (Date.parse(fin) - Date.parse(purchaseDate)) / JOUR_MS;
  if (!fin || jours > 27) return undefined;
  return apres ?? (jours > 2 ? '' : undefined);
};

/** Our server may never answer, on a poor network: given up after this. */
const PATIENCE_MS = 15_000;
interface Reponse {
  statut: number;
  corps: {
    plan?: string;
    expiresAt?: string;
    essai?: { boutique: Boutique; fin: string; arrete: boolean } | null;
  };
}
/** Our server, about a purchase (`corps`), or the account's free trial; null without an answer. */
const demander = async (corps?: object): Promise<Reponse | null> => {
  // Not AbortSignal.timeout: an iPhone on iOS 15 has none.
  const arret = new AbortController();
  const minuterie = setTimeout(() => arret.abort(), PATIENCE_MS);
  try {
    const Authorization = `Bearer ${await getAccessToken()}`;
    const r = await fetch(ourApiUrl('/api/store/verify'), {
      signal: arret.signal,
      ...(corps
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization },
            body: JSON.stringify(corps),
          }
        : { cache: 'no-store', headers: { Authorization } }),
    });
    // Cut before its end, it is no answer.
    return { statut: r.status, corps: await r.json() };
  } catch {
    return null;
  } finally {
    clearTimeout(minuterie);
  }
};

const controler = async (achat: AVerifier, trouve: boolean, prix?: string): Promise<Achat> => {
  const lecteur = lecteurIci();
  for (let essai = 0; essai < 3; essai++) {
    if (essai) await new Promise((r) => setTimeout(r, 2000 * essai));
    // Somebody else has signed in since: it is not theirs.
    if (lecteur && lecteurIci() !== lecteur) break;
    const r = await demander({
      platform: achat.platform,
      productId: sansFormule(achat.productId),
      purchaseToken: achat.purchaseToken || undefined,
      transactionId: achat.transactionId || undefined,
      keepOwner: trouve || undefined,
    });
    if (r?.statut !== 200 && r?.statut !== 409) continue;
    garderEnCours(null);
    noterConnu();
    if (r.statut === 409) return { ok: false, raison: trouve ? 'partage' : 'autre_compte' };
    if (r.corps.plan !== 'plus') return { ok: false, raison: 'aucun' };
    const fin = r.corps.expiresAt ?? '';
    const suite = suiteDe(achat, fin, prix);
    return { ok: true, fin, ...(suite !== undefined && { essai: suite }) };
  }
  // Come across, it may be somebody else's: this reader has paid for nothing yet.
  return { ok: false, raison: trouve ? 'muette' : 'verification' };
};

/** The end of free days, noted and announced (utils/moisRappel.ts); null: none after all. */
const noterFin = async (essai: { fin: string; prix: string } | null) => {
  try {
    await (await import('@/utils/moisRappel')).noterEssai(essai);
  } catch {
    // Noted once our check answers.
  }
};

/**
 * Our own check of what the store sold: it opens Plus on the reader's account. Unless it
 * is somebody else's, for one that was only come across (`trouve`): two readers may share
 * a phone, and its store.
 */
export const verifierAchat = async (
  achat: AVerifier,
  { offert = offertAvec(achat), trouve = false }: { offert?: Offert; trouve?: boolean } = {},
): Promise<Achat> => {
  const avant = lireEnCours();
  const encore = !!avant?.achat && memeAchat(avant.achat, achat);
  // Paid for, or asked for, by this reader before it was come across again.
  if (encore && !avant.trouve) trouve = false;
  // By another one of this phone, and our server may not know it yet.
  if (trouve && desAutres().some((p) => p.achat && memeAchat(p.achat, achat))) {
    garderEnCours(null);
    return { ok: false, raison: 'partage' };
  }
  const { platform, productId, purchaseToken, transactionId, purchaseDate } = achat;
  const { originalTransactionId } = achat;
  // Noted before anything is waited for: Google Play counts it as received by now,
  // and gives no money back any more.
  garderEnCours({
    id: productId,
    achat: {
      platform,
      productId,
      purchaseToken,
      transactionId,
      originalTransactionId,
      purchaseDate,
    } as AVerifier,
    essais: offert ? { [productId]: offert } : undefined,
    trouve: trouve || undefined,
    le: encore ? avant.le : Date.now(),
  });
  const controle = controler(achat, trouve, offert?.prix);
  // Our check may not answer, and the app not be opened again before the first
  // payment: its end is announced already, by what the store sold.
  const fin = (Date.parse(purchaseDate) || Date.now()) + (offert?.jours ?? 0) * JOUR_MS;
  if (!offert?.jours || fin < Date.now()) return controle;
  await noterFin({ fin: new Date(fin).toISOString(), prix: offert.prix });
  const dit = await controle;
  if (dit.ok ? dit.essai === undefined : dit.raison === 'aucun') await noterFin(null);
  return dit;
};

/**
 * The free trial this account is in, taken with another phone, or before the app was
 * installed again: its end is said here too. Our server knows it, not this phone's
 * store: what that one has may be somebody else's. Asked once: a store gives free days
 * only once.
 */
const duCompte = async (): Promise<Achat | null> => {
  const r = await demander();
  // Asked again at the next opening.
  if (r?.statut !== 200) return null;
  noterConnu();
  const { essai } = r.corps;
  // Stopped: nothing is to be paid.
  if (!essai || essai.arrete) return null;
  return { ok: true, fin: essai.fin, essai: '', chez: essai.boutique };
};

/** Whether the store it was taken in will renew it (see seraRenouvele): our server asks it. */
export const seraRenouveleAilleurs = async (): Promise<boolean | null> => {
  const essai = (await demander())?.corps.essai;
  return essai ? !essai.arrete : null;
};

/** Already paid, says the store without any window; null when it knows of nothing. */
const dejaPaye = async (trouve = true): Promise<Achat | null> => {
  const deja = await restaurerPlus(true, trouve).catch(() => null);
  return deja && (deja.ok || deja.raison !== 'aucun') ? deja : null;
};

/** The store is selling: whatever it sells, acheterPlus sees to it. */
let enVente = 0;
/** `apres`: what is paid after the free days, when it begins with some (`jours`). */
export const acheterPlus = async (id: string, apres?: string, jours = 0): Promise<Achat> => {
  enVente++;
  try {
    return await vendre(id, apres, jours);
  } finally {
    enVente--;
  }
};

const vendre = async (id: string, apres?: string, jours = 0): Promise<Achat> => {
  if (APERCU) {
    localStorage.setItem('lel-apercu-plus', '1');
    const fin = new Date(Date.now() + 7 * 86_400_000).toISOString();
    return { ok: true, fin, ...(apres ? { essai: apres } : {}) };
  }
  // Paid the last time, and the app was closed before it knew: the App Store would
  // sell nothing more, and only say so. Or it knows, and our check never answered.
  if (SUR_IPHONE || lireEnCours()?.achat) {
    const deja = await dejaPaye();
    if (deja) return deja;
  }
  // One that never got an answer: once it is paid, the store has no trial to offer
  // any more, but this one still has its end to be said.
  const avant = lireEnCours();
  const essais = { ...avant?.essais, ...(apres && { [id]: { jours, prix: apres } }) };
  garderEnCours({ id, achat: null, essais, le: Date.now() });
  let dit = '';
  const achat: IAPPurchase | null = await purchaseIAPProduct(id).catch((e) => {
    dit = String(e?.message ?? e);
    return null;
  });
  // The attempt is kept: finirAchat finds the purchase once it is paid.
  if (achat?.purchaseState === 'pending' || /Waiting for approval/.test(dit)) {
    return { ok: false, raison: 'attente' };
  }
  if (achat) {
    // An iPhone may sell just now the other formula, asked for before this one.
    return verifierAchat(achat, { offert: essais[SUR_IPHONE ? achat.productId : id] });
  }
  // Google Play refuses to sell a subscription this reader already has (our check
  // had not answered, or the app was installed again), in the same words as a
  // window closed: looked up here, without a word when there is none.
  if (!SUR_IPHONE) {
    const deja = await dejaPaye();
    if (deja) return deja;
  }
  // An iPhone may say « failed », then sell all the same: once the reader has given
  // another card, or agreed to new terms (developer.apple.com, « Testing an
  // interrupted purchase »). The attempt is kept, and finirAchat looks.
  if (!SUR_IPHONE || avant?.achat) garderEnCours(avant);
  return { ok: false, raison: /Product not found/.test(dit) ? 'muette' : 'ferme' };
};

/** `silent`: see restoreIAPPurchases. `trouve`: see verifierAchat. */
export const restaurerPlus = async (silent = false, trouve = silent): Promise<Achat> => {
  let achats: IAPPurchase[];
  try {
    achats = await restoreIAPPurchases(silent);
  } catch (e) {
    // The reader closed the App Store's password window: nothing to say.
    if (/cancelled/.test(String((e as Error)?.message ?? e))) return { ok: false, raison: 'ferme' };
    throw e;
  }
  const dernier = achats
    .filter((a) => a.productId.startsWith('lisetlead'))
    .sort((a, b) => Date.parse(b.purchaseDate) - Date.parse(a.purchaseDate))[0];
  return dernier ? verifierAchat(dernier, { trouve }) : { ok: false, raison: 'aucun' };
};

/**
 * A purchase that was paid, and is not open yet; null when there is none. The
 * stores say it without any window: after an attempt that never got its answer (app
 * closed, a new card, or a parent who had to agree), whatever is paid is looked at.
 * Without one, Google Play alone is asked, at each opening and each return as it
 * recommends: it tells which purchase the app never received. One at a time.
 */
let enRecherche = false;
export const finirAchat = async (): Promise<Achat | null> => {
  if (APERCU || !STORE_APP || enVente || enRecherche) return null;
  enRecherche = true;
  try {
    return await chercherAchat();
  } finally {
    enRecherche = false;
  }
};

const chercherAchat = async (): Promise<Achat | null> => {
  const p = lireEnCours();
  // The one noted may be over: after its free days, an iPhone has another one, paid.
  if (p?.achat) {
    const { achat, trouve = false } = p;
    return (SUR_IPHONE && (await dejaPaye(trouve))) || verifierAchat(achat, { trouve });
  }
  const ailleurs = !p && prisAilleurs() ? await duCompte() : null;
  if (ailleurs) return ailleurs;
  // Whatever is paid now may be what another reader asked for: it waits for them.
  if (!p && desAutres().length) return null;
  // Listens to the store: what is paid later is said at once (ACHAT_RECU). An iPhone
  // has nothing to listen to without an attempt.
  if (!SUR_IPHONE || p) await initializeIAP();
  if (p) return dejaPaye();
  if (SUR_IPHONE) return null;
  const jamaisRecu = (await restoreIAPPurchases()).find(
    (a) => a.purchaseState === 'purchased' && a.productId.startsWith('lisetlead'),
  );
  const dit = jamaisRecu ? await verifierAchat(jamaisRecu, { trouve: true }) : null;
  // Nobody here asked for it: nothing to say.
  return dit?.ok ? dit : null;
};

/** Where the subscription is stopped: the store's own page. */
const PAGE_ABONNEMENT = SUR_IPHONE
  ? 'https://apps.apple.com/account/subscriptions'
  : 'https://play.google.com/store/account/subscriptions?sku=lisetlead_plus&package=com.lisetlead.app';

const ICI: Boutique = SUR_IPHONE ? 'ios' : 'android';
const nomBoutique = (chez = ICI) => (chez === 'ios' ? 'l’App Store' : 'Google Play');
export const NOM_BOUTIQUE = nomBoutique();
const LA_OU_PRIS = 'sur l’appareil où vous l’avez pris';
/** The other phones' store, for a trial that was taken there: nothing here can stop it. */
export const autreBoutique = (chez?: Boutique) => (chez && chez !== ICI ? chez : undefined);

/**
 * How long before its end a free trial must be stopped, for nothing to be paid.
 * Apple asks for a day (support.apple.com/118428), Google Play for nothing.
 */
const avantLaFin = (chez = ICI) => (chez === 'ios' ? 'au moins 24 heures avant' : 'avant');
export const AVANT_LA_FIN = avantLaFin();
/** The same, in a sentence that says where. */
export const pourNeRienPayer = (chez?: Boutique, ou = `dans ${nomBoutique(chez)}`) =>
  `Pour ne rien payer, arrêtez-le ${avantLaFin(chez)}, ${ou}${autreBoutique(chez) ? `, ${LA_OU_PRIS}` : ''}.`;
/** The same subscription, once it is too late for that. */
export const pourArreterAilleurs = (chez: Boutique) =>
  `Pour arrêter votre abonnement, ouvrez ${nomBoutique(chez)} ${LA_OU_PRIS}.`;
/** Too late for that: the App Store may already have taken the first payment. */
export const tropTardPourArreter = (fin: Date, maintenant: Date, chez = ICI) =>
  chez === 'ios' && fin.getTime() - maintenant.getTime() < JOUR_MS;

/**
 * To the store's page, in one tap. A subscription taken on the site, or with
 * another phone, is not there: that is said, rather than showing an empty page.
 */
export const gererAbonnement = async () => {
  const produits = APERCU ? [] : await fetchIAPProducts(STORE_IDS).catch(() => []);
  if (!produits.length || produits.some((p) => typeof p.renews === 'boolean')) {
    openExternalUrl(PAGE_ABONNEMENT);
    return;
  }
  eventDispatcher.dispatch('toast', {
    type: 'info',
    timeout: 8000,
    message:
      'Cet abonnement n’a pas été pris avec ce téléphone. Il se gère là où vous l’avez pris.',
  });
};
