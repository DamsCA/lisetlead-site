'use client';

import clsx from 'clsx';
import { Fragment, type ReactNode, useCallback, useEffect, useState } from 'react';
import {
  IconBooksRead,
  IconCrown,
  IconDaysRead,
  IconFlame,
  IconReadingTime,
} from '@/components/icons/lisetlead';
import { getAccessToken } from '@/utils/access';
import { mesurer } from '@/utils/mesure';
import { noterLecture } from '@/utils/rappelAppli';
import RappelDefi from './RappelDefi';
import { ourApiUrl } from '@/services/environment';

// The live part of lisetlead.com/defi (api/defi/classement): the first three with
// their names in full and all their figures, the reader's own card, then the
// rest. Third drawing, on the owner's ask of 28 Dec 2026: « pour les 3 premiers,
// on doit avoir leur streak et tout, et même on doit avoir leur nom en premier,
// parce que moi on voit même pas mon nom en premier alors que je suis premier »
// (his name was cut, and the second one's came before it on the podium).

type Ligne = {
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
type Moi = Omit<Ligne, 'rang' | 'moi'> & {
  rang: number | null;
  horsConcours: boolean;
  minutesAujourdhui: number;
  serie: number;
  pourPasser?: number | null;
  avance?: number | null;
  semaine?: Array<{ jour: string; lu: boolean }>;
};
type Reponse = {
  manche: { titre: string; debut: string; fin: string; enCours: boolean; termine: boolean };
  bareme: { seuilJour: number; bonusJour?: number; gagnants: number };
  participants: number;
  classement: Ligne[];
  moi: Moi | null;
};

const nom = (l: { pseudo: string | null }) => l.pseudo || 'Lecteur anonyme';
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const enPoints = (n: number) => `${n.toLocaleString('fr-FR')} point${n > 1 ? 's' : ''}`;
const rangEcrit = (n: number) => (
  <>
    {n}
    <sup className='text-[0.55em] font-semibold'>{n === 1 ? 'er' : 'e'}</sup>
  </>
);
/** « 45 min », « 9 h 39 ». */
const duree = (minutes: number) => {
  if (minutes < 60) return `${minutes} min`;
  const m = minutes % 60;
  return `${Math.floor(minutes / 60)} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`;
};

const joursRestants = (fin: string) => {
  const ms = Date.parse(`${fin}T23:59:59Z`) - Date.now();
  return Math.max(0, Math.ceil(ms / 86_400_000));
};

// Gold, silver, bronze.
const MEDAILLES = ['#e8c06a', '#cfd8e6', '#dda274'];
const FEU = '#ff9a3d';

/** A name is written whole: on a second line rather than cut. */
const NOM = 'font-display font-bold [overflow-wrap:anywhere] text-balance';

/** The parts of a name that must not be cut: « Jean_Marc » can only break after its « _ ». */
const morceaux = (texte: string) => texte.match(/[^\s_.-]*[\s_.-]?/g)?.filter(Boolean) ?? [texte];
const plusLong = (texte: string) => Math.max(...morceaux(texte).map((m) => m.trim().length));

const NomEntier = ({ ligne }: { ligne: { pseudo: string | null } }) => (
  <>
    {morceaux(nom(ligne)).map((m, i) => (
      <Fragment key={i}>
        {i > 0 && <wbr />}
        {m}
      </Fragment>
    ))}
  </>
);

const ClassementDefi = ({ children }: { children?: ReactNode }) => {
  const [donnees, setDonnees] = useState<Reponse | null>(null);
  const [connecte, setConnecte] = useState(false);
  const [erreur, setErreur] = useState(false);

  const charger = useCallback(async () => {
    const token = await getAccessToken().catch(() => null);
    setConnecte(!!token);
    try {
      const r = await fetch(ourApiUrl('/api/defi/classement'), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: 'no-store',
      });
      if (!r.ok) throw new Error(String(r.status));
      const reponse = (await r.json()) as Reponse;
      setDonnees(reponse);
      setErreur(false);
      // Read on the site or on another phone: the reminder knows it too.
      if (reponse.moi) void noterLecture(reponse.moi.minutesAujourdhui, reponse.moi.serie);
    } catch {
      setErreur(true);
    }
  }, []);

  useEffect(() => {
    mesurer('defi_vu');
    void charger();
    const t = window.setInterval(charger, 60_000);
    return () => window.clearInterval(t);
  }, [charger]);

  const { manche, classement = [], moi, participants = 0, bareme } = donnees ?? {};
  const suite = classement.slice(3);
  // The reader's own line, under the first twenty when it is further down.
  const maLigne: Ligne | null =
    moi?.rang && !classement.some((l) => l.moi) ? { ...moi, rang: moi.rang, moi: true } : null;

  return (
    <>
      <section className='bg-[radial-gradient(90%_34rem_at_50%_16rem,#24407f_0%,rgba(36,64,127,0)_100%),linear-gradient(180deg,#101728_0%,#0d1426_100%)] text-[#f3ecdd]'>
        <div className='mx-auto max-w-5xl px-4 pb-8 pt-4 sm:px-8 md:pb-12 md:pt-8'>
          {children}
          <div className='mt-4 flex min-h-8 flex-wrap gap-2 text-[13px] font-semibold'>
            {manche && (
              <>
                <Pastille>
                  {manche.enCours
                    ? `Encore ${pluriel(joursRestants(manche.fin), 'jour')}`
                    : manche.termine
                      ? 'Défi terminé'
                      : 'Bientôt'}
                </Pastille>
                <Pastille>{pluriel(participants, 'lecteur')}</Pastille>
              </>
            )}
          </div>

          <div className='mt-5 grid gap-3 sm:gap-4 md:grid-cols-[1fr_21rem] md:items-start md:gap-6'>
            {donnees ? (
              classement.length ? (
                <ol className='grid min-w-0 grid-cols-2 gap-3 sm:gap-4'>
                  {classement
                    .slice(0, 3)
                    .map((l) =>
                      l.rang === 1 ? (
                        <Premier key={l.rang} ligne={l} />
                      ) : (
                        <Suivant key={l.rang} ligne={l} />
                      ),
                    )}
                </ol>
              ) : (
                <p className='rounded-[2rem] bg-white/[0.07] p-6 text-center leading-relaxed ring-1 ring-white/10'>
                  Personne n’a encore marqué de point. Ouvrez un livre : la première place est à
                  prendre.
                </p>
              )
            ) : erreur ? (
              <div className='rounded-[2rem] bg-white/[0.07] p-6 text-center ring-1 ring-white/10'>
                <p>Le classement n’a pas pu être chargé.</p>
                <button
                  type='button'
                  onClick={() => void charger()}
                  className='mt-4 rounded-full bg-[#e8c06a] px-5 py-2.5 text-sm font-bold text-[#101728]'
                >
                  Réessayer
                </button>
              </div>
            ) : (
              <Attente />
            )}

            {donnees && bareme && manche && (
              <aside className='rounded-[2rem] bg-[#0b1120]/70 p-5 ring-1 ring-[#e8c06a]/35 sm:p-6'>
                {moi ? (
                  <MaCarte
                    moi={moi}
                    participants={participants}
                    seuil={bareme.seuilJour}
                    bonus={bareme.bonusJour ?? 20}
                    enCours={manche.enCours}
                  />
                ) : (
                  <Invitation connecte={connecte} />
                )}
              </aside>
            )}
          </div>
        </div>
      </section>

      {(suite.length > 0 || maLigne) && (
        <section className='mx-auto max-w-5xl px-4 pt-8 sm:px-8'>
          <ol className='space-y-2' start={4}>
            {suite.map((l) => (
              <Rangee key={l.rang} ligne={l} />
            ))}
            {maLigne && (
              <>
                <li aria-hidden='true' className='py-1 text-center leading-none text-[#101728]/35'>
                  • • •
                </li>
                <Rangee ligne={maLigne} />
              </>
            )}
          </ol>
        </section>
      )}
    </>
  );
};

const Pastille = ({ children }: { children: ReactNode }) => (
  <span className='flex h-8 items-center rounded-full bg-white/10 px-3.5 ring-1 ring-white/15'>
    {children}
  </span>
);

const CestVous = ({ clair = false }: { clair?: boolean }) => (
  <span
    className={clsx(
      'inline-flex h-5 items-center whitespace-nowrap rounded-full px-2 align-middle font-sans text-[11px] font-bold leading-none',
      clair ? 'bg-[#101728] text-[#f3ecdd]' : 'bg-[#e8c06a] text-[#101728]',
    )}
  >
    C’est vous
  </span>
);

// Without a photo, a letter on a colour of one's own.
const TEINTES = ['#4f7cd8', '#3f9c8f', '#c56a56', '#8a6bc9', '#b98a2e', '#4c93b8', '#b45c86'];
const teinte = (texte: string) =>
  TEINTES[[...texte].reduce((n, c) => (n * 31 + c.codePointAt(0)!) >>> 0, 7) % TEINTES.length]!;

const Visage = ({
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

const Medaille = ({ rang, fond }: { rang: number; fond: string }) => (
  <span
    className={clsx(
      'font-display absolute left-1/2 flex -translate-x-1/2 items-center justify-center rounded-full px-1 font-bold leading-none text-[#101728]',
      // Under the letter of the smaller portraits, not over it.
      rang === 1 ? '-bottom-2.5 h-7 min-w-7 text-[15px]' : '-bottom-3 h-6 min-w-6 text-[13px]',
    )}
    style={{ background: MEDAILLES[rang - 1], boxShadow: `0 0 0 ${rang === 1 ? 4 : 3}px ${fond}` }}
  >
    {rang}
  </span>
);

/** The four figures of a reader: streak, days, books, time. */
const chiffres = (l: Omit<Ligne, 'rang'>) => {
  const serie = l.serie ?? 0;
  return [
    {
      Icone: IconFlame,
      couleur: serie > 0 ? FEU : undefined,
      valeur: String(serie),
      court: 'Série',
      legende: serie > 1 ? 'jours d’affilée' : 'jour d’affilée',
    },
    {
      Icone: IconDaysRead,
      valeur: String(l.joursLus),
      court: l.joursLus > 1 ? 'Jours lus' : 'Jour lu',
      legende: l.joursLus > 1 ? 'jours de lecture' : 'jour de lecture',
    },
    {
      Icone: IconBooksRead,
      valeur: String(l.livres),
      court: l.livres > 1 ? 'Livres' : 'Livre',
      legende: l.livres > 1 ? 'livres terminés' : 'livre terminé',
    },
    ...(l.minutes === undefined
      ? []
      : [
          {
            Icone: IconReadingTime,
            valeur: duree(l.minutes),
            court: 'Temps lu',
            legende: 'de lecture',
          },
        ]),
  ];
};

/** The first one: the whole width, the name in large type. */
const Premier = ({ ligne }: { ligne: Ligne }) => (
  <li className='col-span-2 flex flex-col items-center rounded-[2rem] bg-[radial-gradient(85%_75%_at_50%_0%,#4668bd_0%,#263f80_50%,#182a5c_100%)] px-4 pb-4 pt-9 text-center shadow-[0_26px_60px_-30px_rgba(232,192,106,0.75)] ring-1 ring-[#e8c06a]/60'>
    <span className='relative'>
      <IconCrown
        size={34}
        aria-hidden='true'
        className='absolute -top-[1.7rem] left-1/2 -translate-x-1/2 text-[#e8c06a] drop-shadow'
      />
      <Visage ligne={ligne} taille='h-20 w-20 text-4xl' anneau={MEDAILLES[0]} />
      <Medaille rang={1} fond='#2c478d' />
    </span>
    <p
      className={clsx(
        NOM,
        'mt-5 leading-[1.08] sm:text-4xl',
        plusLong(nom(ligne)) > 15 ? 'text-[1.5rem]' : 'text-[1.9rem]',
      )}
    >
      <NomEntier ligne={ligne} />
    </p>
    <p className='mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1'>
      <span className='font-display text-xl font-bold tabular-nums text-[#e8c06a]'>
        {enPoints(ligne.points)}
      </span>
      {ligne.moi && <CestVous />}
    </p>
    <ul
      className={clsx(
        'mt-4 grid w-full rounded-2xl bg-[#0b1120]/45 py-3',
        ligne.minutes === undefined ? 'grid-cols-3' : 'grid-cols-[1fr_1fr_1fr_1.35fr]',
      )}
    >
      {chiffres(ligne).map(({ Icone, couleur, valeur, court, legende }) => (
        <li
          key={legende}
          title={`${valeur} ${legende}`}
          className='flex min-w-0 flex-col items-center border-s border-white/10 px-1 first:border-s-0'
        >
          <Icone size={20} aria-hidden='true' style={{ color: couleur ?? '#aebfe6' }} />
          <span className='font-display mt-1 whitespace-nowrap text-lg font-bold leading-tight tabular-nums'>
            {valeur}
          </span>
          <span className='mt-0.5 whitespace-nowrap text-[11px] leading-tight text-[#f3ecdd]/75'>
            {court}
          </span>
        </li>
      ))}
    </ul>
  </li>
);

/** The second and the third, side by side: portrait, name, points and figures on
 * the same lines in both, even when one name takes two lines and not the other. */
const Suivant = ({ ligne }: { ligne: Ligne }) => (
  <li className='row-span-4 grid min-w-0 grid-rows-[auto_1fr_auto_auto] justify-items-center rounded-[1.75rem] bg-[#1a2a55] px-2.5 pb-2.5 pt-5 text-center ring-1 ring-white/15 supports-[grid-template-rows:subgrid]:grid-rows-subgrid supports-[grid-template-rows:subgrid]:gap-y-0'>
    <span className='relative'>
      <Visage ligne={ligne} taille='h-14 w-14 text-2xl' anneau={MEDAILLES[ligne.rang - 1]} />
      <Medaille rang={ligne.rang} fond='#1a2a55' />
    </span>
    <div className='mt-[1.125rem] self-center'>
      <p
        className={clsx(
          NOM,
          'leading-tight',
          plusLong(nom(ligne)) > 13
            ? 'text-sm sm:text-lg'
            : plusLong(nom(ligne)) > 10
              ? 'text-base sm:text-lg'
              : 'text-lg',
        )}
      >
        <NomEntier ligne={ligne} />
      </p>
      {ligne.moi && (
        <p className='mt-1'>
          <CestVous />
        </p>
      )}
    </div>
    <p
      className='font-display mb-3 mt-0.5 font-bold tabular-nums'
      style={{ color: MEDAILLES[ligne.rang - 1] }}
    >
      {enPoints(ligne.points)}
    </p>
    {/* The time is the longest of the four: « 12 h 45 ». */}
    <ul className='grid w-full grid-cols-[5fr_8fr] gap-1.5'>
      {chiffres(ligne).map(({ Icone, couleur, valeur, legende }) => (
        <li
          key={legende}
          title={`${valeur} ${legende}`}
          className='flex h-8 items-center justify-center gap-1 rounded-xl bg-[#0b1120]/45 text-sm font-semibold tabular-nums'
        >
          <Icone size={16} aria-hidden='true' style={{ color: couleur ?? '#aebfe6' }} />
          <span className='whitespace-nowrap'>{valeur}</span>
          <span className='sr-only'>{legende}</span>
        </li>
      ))}
    </ul>
  </li>
);

/** From the fourth on: one line each, all of the same height. */
const Rangee = ({ ligne }: { ligne: Ligne }) => (
  <li
    className={clsx(
      'flex min-h-16 items-center gap-3 rounded-2xl px-3 py-2.5 sm:gap-4 sm:px-5',
      ligne.moi ? 'bg-[#fbefcf] ring-2 ring-[#e8c06a]' : 'bg-white ring-1 ring-[#101728]/[0.07]',
    )}
  >
    <span className='font-display w-7 shrink-0 text-center text-lg font-bold tabular-nums text-[#101728]/45'>
      {ligne.rang}
    </span>
    <Visage ligne={ligne} taille='h-10 w-10 text-lg' />
    <div className='min-w-0 flex-1'>
      <p className='font-semibold leading-snug [overflow-wrap:anywhere]'>
        <NomEntier ligne={ligne} /> {ligne.moi && <CestVous clair />}
      </p>
      <ul className='mt-1 flex items-center text-[13px] leading-none tabular-nums text-[#101728]/65'>
        {chiffres({ ...ligne, minutes: undefined }).map(({ Icone, couleur, valeur, legende }) => (
          // One width for each figure: down the list, they stand in columns.
          <li
            key={legende}
            title={`${valeur} ${legende}`}
            className={clsx(
              'flex min-w-[2.875rem] items-center gap-1',
              valeur === '0' && 'text-[#101728]/40',
            )}
          >
            <Icone
              size={15}
              aria-hidden='true'
              style={{ color: couleur ? '#e0701a' : 'rgba(16,23,40,0.35)' }}
            />
            {valeur}
            <span className='sr-only'>{legende}</span>
          </li>
        ))}
      </ul>
    </div>
    <p className='font-display shrink-0 text-end text-lg font-bold leading-tight tabular-nums'>
      {ligne.points.toLocaleString('fr-FR')}
      <span className='block font-sans text-[11px] font-medium leading-tight text-[#101728]/55'>
        points
      </span>
    </p>
  </li>
);

const LETTRES = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const DIAMETRE = 2 * Math.PI * 15;

/** The reader's own card: who and which place, the week, the day's minutes. */
const MaCarte = ({
  moi,
  participants,
  seuil,
  bonus,
  enCours,
}: {
  moi: Moi;
  participants: number;
  seuil: number;
  bonus: number;
  enCours: boolean;
}) => {
  const minutes = moi.minutesAujourdhui;
  const manque = Math.max(0, seuil - minutes);
  const part = seuil > 0 ? Math.min(1, minutes / seuil) : 0;
  const place = moi.avance
    ? `${enPoints(moi.avance)} d’avance sur le deuxième.`
    : moi.pourPasser && moi.rang
      ? `Encore ${enPoints(moi.pourPasser)} pour gagner une place.`
      : null;
  return (
    <>
      <div className='flex items-center gap-3'>
        <Visage ligne={moi} taille='h-12 w-12 text-xl' anneau='#e8c06a' />
        <div className='min-w-0 flex-1'>
          <p className={clsx(NOM, 'text-xl leading-tight')}>{moi.pseudo ?? 'Vous'}</p>
          <p className='text-sm tabular-nums text-[#f3ecdd]/75'>{enPoints(moi.points)}</p>
        </div>
        <p className='shrink-0 text-end leading-tight'>
          {moi.horsConcours ? (
            <span className='text-sm font-semibold'>Hors concours</span>
          ) : moi.rang ? (
            <>
              <span className='font-display text-3xl font-bold leading-none text-[#e8c06a]'>
                {rangEcrit(moi.rang)}
              </span>
              <span className='block text-xs text-[#f3ecdd]/70'>sur {participants}</span>
            </>
          ) : (
            <span className='text-sm font-semibold'>Pas encore classé</span>
          )}
        </p>
      </div>
      {place && <p className='mt-3 text-sm font-medium text-[#f3ecdd]/85'>{place}</p>}

      {enCours && (
        <div className='mt-4 rounded-2xl bg-white/[0.06] p-4'>
          <p className='flex items-center gap-2 font-semibold'>
            <IconFlame
              size={20}
              aria-hidden='true'
              style={{ color: moi.serie > 0 ? FEU : 'rgba(243,236,221,0.4)' }}
            />
            {moi.serie > 0
              ? `${pluriel(moi.serie, 'jour')} d’affilée`
              : 'Votre série commence aujourd’hui'}
          </p>
          {!!moi.semaine?.length && (
            <ol className='mt-3 grid grid-cols-7 justify-items-center'>
              {moi.semaine.map(({ jour, lu }, i) => {
                const aujourdhui = i === moi.semaine!.length - 1;
                return (
                  <li key={jour} className='flex flex-col items-center gap-1.5'>
                    <span
                      className={clsx(
                        'text-[11px] leading-none',
                        aujourdhui ? 'font-bold text-[#e8c06a]' : 'text-[#f3ecdd]/65',
                      )}
                    >
                      {LETTRES[new Date(`${jour}T12:00:00Z`).getUTCDay()]}
                    </span>
                    <span
                      className={clsx(
                        'relative flex h-8 w-8 items-center justify-center rounded-full',
                        lu ? 'bg-[#e8c06a] text-[#101728]' : 'bg-white/10 text-[#f3ecdd]/30',
                      )}
                    >
                      <IconFlame size={18} aria-hidden='true' />
                      {aujourdhui && !lu && (
                        <svg
                          viewBox='0 0 32 32'
                          aria-hidden='true'
                          className='absolute inset-0 -rotate-90'
                        >
                          <circle
                            cx='16'
                            cy='16'
                            r='15'
                            fill='none'
                            stroke='#e8c06a'
                            strokeWidth='2'
                            strokeLinecap='round'
                            strokeDasharray={`${part * DIAMETRE} ${DIAMETRE}`}
                          />
                        </svg>
                      )}
                      <span className='sr-only'>{lu ? 'lu' : 'pas encore lu'}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          <p className='mt-3 text-sm leading-snug text-[#f3ecdd]/80'>
            {manque > 0
              ? `Aujourd’hui : ${pluriel(minutes, 'minute')} sur ${seuil}. Encore ${pluriel(manque, 'minute')} pour vos ${bonus} points du jour.`
              : `Vos ${bonus} points du jour sont à vous. Chaque minute de plus compte.`}
          </p>
        </div>
      )}

      {!moi.pseudo && (
        <a
          href='/user'
          className='mt-4 flex h-11 items-center justify-center rounded-full text-sm font-bold text-[#e8c06a] ring-1 ring-[#e8c06a]/60'
        >
          Choisir mon pseudo
        </a>
      )}
      <a
        href='/library'
        className='mt-4 flex h-12 items-center justify-center rounded-full bg-[#e8c06a] text-[15px] font-bold text-[#101728] hover:bg-[#f0cd80]'
      >
        Lire maintenant
      </a>
      <RappelDefi />
    </>
  );
};

const Invitation = ({ connecte }: { connecte: boolean }) => (
  <>
    <p className='font-display text-xl font-bold'>Prenez votre place</p>
    <p className='mt-2 text-sm leading-relaxed text-[#f3ecdd]/80'>
      Créez votre compte gratuit, ouvrez un livre : vos minutes de lecture et d’écoute comptent dès
      aujourd’hui.
    </p>
    <a
      href={connecte ? '/library' : '/auth?inscription=1&redirect=/defi'}
      className='mt-4 flex h-12 items-center justify-center rounded-full bg-[#e8c06a] text-[15px] font-bold text-[#101728] hover:bg-[#f0cd80]'
    >
      {connecte ? 'Lire maintenant' : 'Je participe'}
    </a>
  </>
);

/** The place of the first three while they arrive: nothing jumps after. */
const Attente = () => (
  <div className='grid grid-cols-2 gap-3 motion-safe:animate-pulse sm:gap-4' aria-busy='true'>
    <span className='sr-only'>Chargement du classement…</span>
    <div className='col-span-2 h-[19rem] rounded-[2rem] bg-white/[0.07]' />
    <div className='h-56 rounded-[1.75rem] bg-white/[0.07]' />
    <div className='h-56 rounded-[1.75rem] bg-white/[0.07]' />
  </div>
);

export default ClassementDefi;
