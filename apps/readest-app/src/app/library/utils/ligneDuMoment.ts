import {
  avantLeDepart,
  enDate,
  GAGNANTS,
  JOURS_POUR_GAGNER,
  joursPourGagner,
  mancheApres,
  mancheDu,
  moisOffert,
  peutGagner,
  SEUIL_JOUR,
} from '@/libs/ouiread/defi';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';

// The one piece of news above the tabs of the library: signing up for the challenge,
// the results of the last one, then where the reader is in it. One at a time.

export type MoiAuDefi = {
  pseudo: string | null;
  points: number;
  rang: number | null;
  joursLus: number;
  minutesAujourdhui: number;
  inscrit?: boolean;
};

export type Ligne = {
  titre: string;
  detail: string;
  /** What the button does; the line itself always leads to the challenge. */
  bouton?: { texte: string; fait: 'inscrire' | 'podium' | 'voir' };
};

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

export const ligneDuMoment = ({
  jour,
  moi,
  podium,
  accueil,
}: {
  jour: string;
  /** Null for a visitor. */
  moi: MoiAuDefi | null;
  /** The results of the last round, while they are news and not seen yet. */
  podium: { titre: string; aParticipe: boolean } | null;
  /** Welcomed by the guided month of the store apps: they have their own daily meeting. */
  accueil: boolean;
}): Ligne | null => {
  const manche = mancheDu(jour);
  const avant = avantLeDepart(manche, jour);
  const offre = moisOffert(manche);
  const manque = Math.max(0, SEUIL_JOUR - (moi?.minutesAujourdhui ?? 0));
  const possible = peutGagner(manche, jour, { joursLus: moi?.joursLus, luAujourdhui: !manque });
  const participe = !!moi && (!!moi.inscrit || moi.points > 0);

  if (offre && possible && !participe) {
    return {
      titre: 'Gagnez 1 mois de Lis\u00a0et\u00a0Lead\u00a0Plus',
      detail: avant
        ? `Départ le ${enDate(manche.debut)}`
        : `${SEUIL_JOUR} minutes par jour, ${JOURS_POUR_GAGNER} jours`,
      bouton: { texte: 'Je m’inscris', fait: 'inscrire' },
    };
  }
  if (podium) {
    return {
      titre: podium.titre,
      detail: podium.aParticipe ? 'Et votre mois, jour par jour' : 'Voyez qui a le plus lu',
      bouton: { texte: 'Voir', fait: 'podium' },
    };
  }
  if (accueil && !offre) return null;
  if (avant) {
    return moi?.pseudo
      ? { titre: 'Vous participez au défi', detail: `Départ le ${enDate(manche.debut)}` }
      : {
          titre: 'Vous participez au défi',
          detail: 'Choisissez le pseudo que les autres verront.',
          bouton: { texte: 'Choisir', fait: 'voir' },
        };
  }
  if (!moi) {
    return {
      titre: 'Le défi lecture du mois',
      detail: possible
        ? // Somebody who found the app in a store does not know Kevin Trudeau.
          `Lisez ${JOURS_POUR_GAGNER} jours dans le mois : les ${GAGNANTS} premiers gagnent un livre${MOIS_POSSIBLE ? '' : ' conseillé par Kevin Trudeau'}.`
        : `Le prochain commence le ${enDate(mancheApres(manche).debut)}.`,
    };
  }
  const total = joursPourGagner(manche);
  const points = `${pluriel(moi.points, 'point')}${moi.rang ? ` · ${moi.rang}${moi.rang === 1 ? 'er' : 'e'}` : ''}`;
  return {
    titre:
      total && possible
        ? `Défi lecture : ${pluriel(Math.min(moi.joursLus, total), 'jour')} sur ${total}`
        : 'Le défi lecture du mois',
    detail:
      manque > 0
        ? `Encore ${manque} min aujourd’hui`
        : offre && total && moi.joursLus >= total
          ? 'Votre mois de Lis et Lead Plus est gagné'
          : points,
  };
};
