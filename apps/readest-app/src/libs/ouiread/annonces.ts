// The news behind the bell (owner's ask, 30 Nov 2026: « une petite cloche de
// notification pour leur prévenir des mises à jour… de ce qui se passe sur
// l'application… pour leur dire que ce sera bientôt disponible sur Play Store »).
// The site shows them (components/Annonces.tsx) and serves them to the phone
// app at /api/annonces. Newest first; the bell carries a dot until the reader has
// opened it once after a new id appears. Each text is the owner's to approve.
// (Not to be mixed up with libs/ouiread/nouvelles.ts, the consent to e-mails.)

export interface Annonce {
  /** Never reused: the dot on the bell is keyed on it. */
  id: string;
  /** Day it was published, YYYY-MM-DD. */
  le: string;
  titre: string;
  texte: string;
  lien?: { texte: string; href: string };
}

export const ANNONCES: Annonce[] = [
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
    id: '2026-11-30-defi',
    le: '2026-11-30',
    titre: 'Le défi lecture de décembre',
    texte:
      'Chaque minute de lecture ou d’écoute vous rapporte un point, et 20 de plus les jours où vous lisez au moins 15 minutes. Les 3 premiers du mois gagnent un livre conseillé par Kevin Trudeau. Touchez « Classement » pour voir votre place.',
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
  return ANNONCES.some((a) => !deja.includes(a.id));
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
