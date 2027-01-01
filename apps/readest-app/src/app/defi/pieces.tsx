import clsx from 'clsx';
import { Fragment, type ReactNode, useState } from 'react';
import type { Manche } from '@/libs/ouiread/defi';
import { ourApiUrl } from '@/services/environment';
import { nom, teinte } from './lecteurs';

// What the screens of the challenge share: the leaderboard (ClassementDefi.tsx) and the
// week before a round begins (Depart.tsx).

export type Ligne = {
  rang: number;
  pseudo: string | null;
  avatar: string | null;
  points: number;
  joursLus: number;
  livres: number;
  // Missing while an older server answers.
  minutes?: number;
  serie?: number;
  moi?: boolean;
};
export type Moi = Omit<Ligne, 'rang' | 'moi'> & {
  rang: number | null;
  horsConcours: boolean;
  /** Signed up for a round that has a week for that (api/defi/inscription). */
  inscrit?: boolean;
  minutesAujourdhui: number;
  serie: number;
  pourPasser?: number | null;
  avance?: number | null;
  semaine?: Array<{ jour: string; lu: boolean }>;
};
export type Reponse = {
  manche: Manche & { avant?: boolean; enCours: boolean; termine: boolean };
  bareme: { seuilJour: number; bonusJour?: number; gagnants: number; joursPourGagner?: number };
  /** Those with points: the leaderboard. */
  participants: number;
  /** Those with points and those who signed up. Missing while an older server answers. */
  joueurs?: number;
  /** How many signed up, and the latest of them while the round has yet to begin. */
  inscrits?: number | null;
  depart?: Array<Pick<Ligne, 'pseudo' | 'avatar' | 'moi'>>;
  classement: Ligne[];
  moi: Moi | null;
};

/** A name is written whole: on a second line rather than cut. */
export const NOM = 'font-display font-bold [overflow-wrap:anywhere] text-balance';

/** The parts of a name that must not be cut: « Jean_Marc » can only break after its « _ ». */
const morceaux = (texte: string) => texte.match(/[^\s_.-]*[\s_.-]?/g)?.filter(Boolean) ?? [texte];
export const plusLong = (texte: string) => Math.max(...morceaux(texte).map((m) => m.trim().length));

export const NomEntier = ({ ligne }: { ligne: { pseudo: string | null } }) => (
  <>
    {morceaux(nom(ligne)).map((m, i) => (
      <Fragment key={i}>
        {i > 0 && <wbr />}
        {m}
      </Fragment>
    ))}
  </>
);

export const Pastille = ({ children }: { children: ReactNode }) => (
  <span className='flex h-8 items-center rounded-full bg-white/10 px-3.5 ring-1 ring-white/15'>
    {children}
  </span>
);

export const CestVous = ({ clair = false }: { clair?: boolean }) => (
  <span
    className={clsx(
      'inline-flex h-5 items-center whitespace-nowrap rounded-full px-2 align-middle font-sans text-[11px] font-bold leading-none',
      clair ? 'bg-[#101728] text-[#f3ecdd]' : 'bg-[#e8c06a] text-[#101728]',
    )}
  >
    C’est vous
  </span>
);

export const Visage = ({
  ligne,
  taille,
  anneau,
}: {
  ligne: Pick<Ligne, 'pseudo' | 'avatar'>;
  taille: string;
  anneau?: string;
}) => {
  const [perdue, setPerdue] = useState(false);
  const cercle = anneau ? { boxShadow: `0 0 0 3px ${anneau}` } : undefined;
  return ligne.avatar && !perdue ? (
    <img
      src={ourApiUrl(ligne.avatar)}
      alt=''
      width={96}
      height={96}
      onError={() => setPerdue(true)}
      className={clsx(taille, 'shrink-0 rounded-full object-cover')}
      style={cercle}
    />
  ) : (
    <span
      aria-hidden='true'
      className={clsx(
        taille,
        'font-display flex shrink-0 items-center justify-center rounded-full font-bold text-white',
      )}
      style={{ ...cercle, background: teinte(nom(ligne)) }}
    >
      {nom(ligne).slice(0, 1).toUpperCase()}
    </span>
  );
};
