import { MOIS, NB_SEANCES } from '@/libs/ouiread/mois/mois';
import { APERCU, MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import {
  avecCopie,
  commence,
  enCopie,
  type EtatMois,
  etatVide,
  nbFaits,
} from '@/libs/ouiread/mois/progression';
import { getSubscriptionPlan } from '@/utils/access';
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
    // Another month than ours: the past one, over.
    return e?.v === 1 && e.id === MOIS.id ? { ...etatVide(MOIS.id), ...e } : null;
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

/** A free trial begun elsewhere than in the month: its end is said, and reminded, there. */
export const noterEssai = (essai: NonNullable<EtatMois['essai']>) => {
  const e = lireMois();
  if (e && commence(e)) garderMois({ ...e, essai });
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

let derniereCopie = '';
/** Sends the progress to the account. Best effort: sent again at the next session. */
export const copierMois = async () => {
  const e = lireMois();
  const copie = e && enCopie(e);
  if (!copie) return;
  const texte = JSON.stringify(copie);
  if (texte === derniereCopie) return;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const la = data.session.user.user_metadata?.['mois'];
    if (JSON.stringify(la) !== texte) {
      const { error } = await supabase.auth.updateUser({ data: { mois: copie } });
      if (error) return;
    }
    derniereCopie = texte;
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

/** The plan chosen before the account was made: the payment goes on after it. */
const DUREE_ACHAT_MS = 30 * 60_000;

export const noterAchat = (formule: 'mois' | 'an' | null) => {
  try {
    if (formule) localStorage.setItem(CLE_ACHAT, JSON.stringify({ formule, le: Date.now() }));
    else localStorage.removeItem(CLE_ACHAT);
  } catch {
    // The reader taps the button again.
  }
};

export const achatEnAttente = (): 'mois' | 'an' | null => {
  try {
    const a = JSON.parse(localStorage.getItem(CLE_ACHAT) || 'null') as {
      formule?: string;
      le?: number;
    } | null;
    if (!a || Date.now() - Number(a.le) > DUREE_ACHAT_MS) return null;
    return a.formule === 'mois' || a.formule === 'an' ? a.formule : null;
  } catch {
    return null;
  }
};
