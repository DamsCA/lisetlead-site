import { MOIS, NB_SEANCES } from '@/libs/ouiread/mois/mois';
import { APERCU, MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import {
  avecCopie,
  commence,
  type CopieMois,
  enCopie,
  essaiEnCours,
  type EtatMois,
  etatVide,
  nbFaits,
} from '@/libs/ouiread/mois/progression';
import { finProche } from '@/libs/ouiread/mois/rappels';
import { getSubscriptionPlan } from '@/utils/access';
import { lecteurIci } from '@/utils/lecteurIci';
import { supabase } from '@/utils/supabase';

// The guided month on this phone (libs/ouiread/mois). Kept on the phone, and its
// progress copied to the account: a new phone, or the app installed again, finds
// the month where it was. In the phone apps only.

const CLE = 'lel-mois';
const CLE_ACHAT = 'lel-mois-achat';
export const MOIS_CHANGE = 'lel-mois-change';

export const lireMois = (): EtatMois | null => {
  if (!MOIS_POSSIBLE || typeof window === 'undefined') return null;
  try {
    const e = JSON.parse(localStorage.getItem(CLE) || 'null') as EtatMois | null;
    if (e?.v !== 1) return null;
    if (e.id === MOIS.id) return { ...etatVide(MOIS.id), ...e };
    // Another month than ours: the past one, over. This one begins with the reader's
    // choices, and a free trial under way still has its end to be announced.
    const { accueil, motif, voix, vitesse, heure, essai } = e;
    return { ...etatVide(MOIS.id), accueil, motif, voix, vitesse, heure, essai };
  } catch {
    return null;
  }
};

export const garderMois = (e: EtatMois) => {
  try {
    localStorage.setItem(CLE, JSON.stringify(e));
  } catch {
    // No storage left: the month goes on until the app is closed.
  }
  window.dispatchEvent(new Event(MOIS_CHANGE));
};

/** Reads, changes and keeps, so that two screens never undo each other. */
export const changerMois = (changer: (e: EtatMois) => EtatMois): EtatMois => {
  const e = changer(lireMois() ?? etatVide(MOIS.id));
  garderMois(e);
  return e;
};

/**
 * The month as its screens show it. On a phone that two readers share, the free trial
 * noted may be the other one's: « vous ne paierez rien » is not for this one. Its last
 * days are shown to whoever holds the phone, as the offer promised.
 */
export const moisMontre = (): EtatMois | null => {
  const e = lireMois();
  const autrui = !!e?.essai?.de && e.essai.de !== lecteurIci();
  return e && autrui && !finProche(e, new Date()) ? { ...e, essai: null } : e;
};

/**
 * A trial stopped in the store is no longer followed by a payment. The store is
 * asked at each opening while the trial lasts: this phone's, or by our server the one it
 * was taken in, which answers for the reader signed in. True when that changed.
 */
export const relireEssai = async (): Promise<boolean> => {
  const e = lireMois();
  const essai = e && essaiEnCours(e, new Date());
  if (!essai || (essai.chez && essai.de && essai.de !== lecteurIci())) return false;
  const boutique = await import('@/libs/payment/iap/boutiqueAppli');
  const demander = essai.chez ? boutique.seraRenouveleAilleurs : boutique.seraRenouvele;
  const suite = await demander().catch(() => null);
  if (suite === null || suite === !essai.arrete) return false;
  changerMois((x) => (x.essai ? { ...x, essai: { ...x.essai, arrete: !suite } } : x));
  return true;
};

/** Started and not over. */
export const moisEnCours = (e: EtatMois | null): e is EtatMois =>
  !!e && commence(e) && nbFaits(e) < NB_SEANCES;

/** The whole month is open: Plus, or its free trial. */
export const estPlus = (token: string | null) => {
  if (APERCU && localStorage.getItem('lel-apercu-plus')) return true;
  try {
    return !!token && getSubscriptionPlan(token) !== 'free';
  } catch {
    return false;
  }
};

/** Nothing of a reader on this phone yet: the welcome is for them alone. */
export const nouveauVenu = () => {
  if (!MOIS_POSSIBLE || lireMois()) return false;
  try {
    return !localStorage.getItem('token');
  } catch {
    return false;
  }
};

const CLE_ARRIVANT = 'lel-mois-arrivant';
/**
 * The app opened on the month by itself, for somebody new (useMoisDabord): if they
 * begin it, it goes on opening there. A reader who came from the library keeps the
 * library first. For this launch only.
 */
export const noterArrivant = (oui: boolean) => {
  if (oui) sessionStorage.setItem(CLE_ARRIVANT, '1');
  else sessionStorage.removeItem(CLE_ARRIVANT);
};
export const arrivant = () => sessionStorage.getItem(CLE_ARRIVANT) === '1';

const texteCopie = (c: Partial<CopieMois> | null | undefined) =>
  c ? [c.id, c.d, c.f, c.t].join('|') : '';
let derniereCopie = '';
/**
 * Sends the progress to the account. Best effort: sent again at the next session.
 * Added to what the account has: another phone may be further on.
 */
export const copierMois = async () => {
  const e = lireMois();
  const ici = e && texteCopie(enCopie(e));
  if (!ici || ici === derniereCopie) return;
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    const la = data.user.user_metadata?.['mois'] as Partial<CopieMois> | undefined;
    // Read again: a session may have ended while the account answered.
    const complet = avecCopie(lireMois() ?? e, la);
    const copie = enCopie(complet);
    if (texteCopie(copie) !== texteCopie(la)) {
      const { error } = await supabase.auth.updateUser({ data: { mois: copie } });
      if (error) return;
    }
    if (nbFaits(complet) > nbFaits(e)) changerMois((x) => avecCopie(x, la));
    derniereCopie = texteCopie(copie);
  } catch {
    // No network.
  }
};

/** Brings back the account's progress; true when it added something. */
export const retrouverMois = async (): Promise<boolean> => {
  if (!MOIS_POSSIBLE) return false;
  try {
    const { data } = await supabase.auth.getUser();
    const copie: unknown = data.user?.user_metadata?.['mois'];
    if (!copie) return false;
    const avant = lireMois();
    const apres = avecCopie(avant ?? etatVide(MOIS.id), copie);
    if (nbFaits(apres) === (avant ? nbFaits(avant) : 0)) return false;
    garderMois(apres);
    return true;
  } catch {
    return false;
  }
};

/** What was asked for before the account was made, or found: it goes on after it. */
export type AchatEnAttente = 'mois' | 'an' | 'restaurer';
const DUREE_ACHAT_MS = 30 * 60_000;

export const noterAchat = (formule: AchatEnAttente | null) => {
  try {
    if (formule) localStorage.setItem(CLE_ACHAT, JSON.stringify({ formule, le: Date.now() }));
    else localStorage.removeItem(CLE_ACHAT);
  } catch {
    // The reader taps the button again.
  }
};

export const achatEnAttente = (): AchatEnAttente | null => {
  try {
    const a = JSON.parse(localStorage.getItem(CLE_ACHAT) || 'null') as {
      formule?: string;
      le?: number;
    } | null;
    if (!a || Date.now() - Number(a.le) > DUREE_ACHAT_MS) return null;
    return a.formule === 'mois' || a.formule === 'an' || a.formule === 'restaurer'
      ? a.formule
      : null;
  } catch {
    return null;
  }
};
