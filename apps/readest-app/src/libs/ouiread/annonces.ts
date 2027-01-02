// The news behind the bell (owner's ask, 30 Nov 2026: « une petite cloche de
// notification pour leur prévenir des mises à jour… de ce qui se passe sur
// l'application… pour leur dire que ce sera bientôt disponible sur Play Store »).
// The site shows them (components/Annonces.tsx) and serves them to the phone
// app at /api/annonces. Newest first; the bell carries a dot until the reader has
// opened it once after a new id appears. Each text is the owner's to approve.
// (Not to be mixed up with libs/ouiread/nouvelles.ts, the consent to e-mails.)

import { aujourdhui } from './defi';

export interface Annonce {
  /** Never reused: the dot on the bell is keyed on it. */
  id: string;
  /** Day it was published, YYYY-MM-DD. */
  le: string;
  titre: string;
  texte: string;
  lien?: { texte: string; href: string };
  /** The last day it is true (UTC): gone from the bell the day after. */
  jusquau?: string;
}

export const ANNONCES: Annonce[] = [
  {
    id: '2027-01-02-bonne-annee',
    le: '2027-01-02',
    titre: 'Bonne année 2027 🎉',
    texte:
      'Merci de lire avec nous. Que cette année vous apporte de belles lectures, et le temps d’en profiter.',
  },
  {
    // In place of December's challenge, which is over.
    id: '2027-01-02-defi',
    le: '2027-01-02',
    titre: 'Le défi de janvier est ouvert',
    texte:
      'Lisez ou écoutez 15 minutes par jour, 10 jours dans le mois, et gagnez 1 mois de Lis et Lead Plus. Les premiers gagnent aussi un livre. Inscrivez-vous maintenant, départ le 8 janvier.',
    lien: { texte: 'Je m’inscris', href: 'https://lisetlead.com/defi' },
    jusquau: '2027-01-07',
  },
  {
    // Replaces « Bientôt sur Google Play » (30 Nov) the day the app went live there
    // (owner's ask, 20 Dec 2026); worded like the App Store one he approved.
    id: '2026-12-20-google-play',
    le: '2026-12-20',
    titre: 'Lis et Lead est sur Google Play',
    texte: 'Sur Android, l’appli Lis et Lead est maintenant disponible dans Google Play.',
    lien: {
      texte: 'Voir dans Google Play',
      href: 'https://play.google.com/store/apps/details?id=com.lisetlead.app',
    },
  },
  {
    id: '2026-11-30-app-store',
    le: '2026-11-30',
    titre: 'Lis et Lead est sur l’App Store',
    texte: 'Sur iPhone, l’appli Lis et Lead est maintenant disponible dans l’App Store.',
    lien: {
      texte: 'Voir dans l’App Store',
      href: 'https://apps.apple.com/app/lis-et-lead/id6839031055',
    },
  },
];

/** Those still true today, newest first. */
export const annoncesDuJour = (jour = aujourdhui()) =>
  ANNONCES.filter((a) => !a.jusquau || jour <= a.jusquau);

const CLE_VUES = 'lel-annonces-vues';
export const ANNONCES_LUES = 'lel-annonces-lues';

const vues = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_VUES) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

/** Whether the bell should carry its dot. */
export const annoncesNonLues = () => {
  const deja = vues();
  return annoncesDuJour().some((a) => !deja.includes(a.id));
};

/** The reader opened the bell: every news is seen, on every bell of the page. */
export const marquerAnnoncesLues = () => {
  try {
    localStorage.setItem(CLE_VUES, JSON.stringify(ANNONCES.map((a) => a.id)));
  } catch {
    // Private browsing: the dot comes back next time.
  }
  window.dispatchEvent(new Event(ANNONCES_LUES));
};
