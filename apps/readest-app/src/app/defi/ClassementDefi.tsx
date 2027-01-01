'use client';

import clsx from 'clsx';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import {
  IconBooksRead,
  IconCrown,
  IconDaysRead,
  IconFlame,
  IconReadingTime,
} from '@/components/icons/lisetlead';
import {
  avantLeDepart,
  dernierDepart,
  enDate,
  joursAvantLeDepart,
  joursPourGagner,
  mancheApres,
  mancheDu,
} from '@/libs/ouiread/defi';
import { ourApiUrl } from '@/services/environment';
import { getAccessToken } from '@/utils/access';
import { COMPTE_POUR_LE_DEFI, noterDemande, reprendreInscription } from '@/utils/inscriptionDefi';
import { mesurer } from '@/utils/mesure';
import { noterLecture } from '@/utils/rappelAppli';
import { ASSEZ_D_INSCRITS, Depart } from './Depart';
import { duree, enPoints, FEU, MEDAILLES, nom, pluriel } from './lecteurs';
import { MaCarte } from './MaCarte';
import {
  CestVous,
  type Ligne,
  NOM,
  NomEntier,
  Pastille,
  plusLong,
  type Reponse,
  Visage,
} from './pieces';
import { useJour } from './useJour';

// The live part of lisetlead.com/defi (api/defi/classement). Before a round begins,
// signing up (Depart.tsx). Then the leaderboard: the first three with
// their names in full and all their figures, the reader's own card, then the
// rest. Third drawing, on the owner's ask of 28 Dec 2026: « pour les 3 premiers,
// on doit avoir leur streak et tout, et même on doit avoir leur nom en premier,
// parce que moi on voit même pas mon nom en premier alors que je suis premier »
// (his name was cut, and the second one's came before it on the podium).

const joursRestants = (fin: string) => {
  const ms = Date.parse(`${fin}T23:59:59Z`) - Date.now();
  return Math.max(0, Math.ceil(ms / 86_400_000));
};

const ClassementDefi = ({
  initial,
  resultats,
  children,
}: {
  /** The day the page was built. */
  initial: string;
  /** The way into the results of the last round. */
  resultats?: ReactNode;
  children?: ReactNode;
}) => {
  const [donnees, setDonnees] = useState<Reponse | null>(null);
  const [connecte, setConnecte] = useState<boolean | null>(null);
  const [erreur, setErreur] = useState(false);
  const jour = useJour(initial);

  const charger = useCallback(async () => {
    const token = await getAccessToken().catch(() => null);
    setConnecte(!!token);
    // Back from making their account: they had tapped « Je m’inscris ».
    if (token) await reprendreInscription();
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
  const inscrits = donnees?.inscrits ?? 0;
  const duJour = mancheDu(jour);
  const avant = manche ? !!manche.avant : avantLeDepart(duJour, jour);
  const suite = classement.slice(3);
  // The reader's own line, under the first twenty when it is further down.
  const maLigne: Ligne | null =
    moi?.rang && !classement.some((l) => l.moi) ? { ...moi, rang: moi.rang, moi: true } : null;

  return (
    <>
      <section className='bg-[radial-gradient(90%_34rem_at_50%_16rem,#24407f_0%,rgba(36,64,127,0)_100%),linear-gradient(180deg,#101728_0%,#0d1426_100%)] text-[#f3ecdd]'>
        <div className='mx-auto max-w-5xl px-4 pb-8 pt-4 sm:px-8 md:pb-12 md:pt-8'>
          {!avant && resultats}
          {children}
          <div className='mt-4 flex min-h-8 flex-wrap gap-2 text-[13px] font-semibold'>
            {avant ? (
              <>
                <Pastille>{departDans(joursAvantLeDepart(duJour, jour))}</Pastille>
                {inscrits >= ASSEZ_D_INSCRITS && <Pastille>{inscrits} inscrits</Pastille>}
              </>
            ) : (
              manche && (
                <>
                  <Pastille>
                    {manche.enCours
                      ? `Encore ${pluriel(joursRestants(manche.fin), 'jour')}`
                      : 'Défi terminé'}
                  </Pastille>
                  {/* The first morning, nobody has read yet: those who signed up. */}
                  {participants > 0 ? (
                    <Pastille>{pluriel(participants, 'lecteur')}</Pastille>
                  ) : (
                    inscrits >= ASSEZ_D_INSCRITS && <Pastille>{inscrits} inscrits</Pastille>
                  )}
                </>
              )
            )}
          </div>

          {avant ? (
            <>
              <Depart
                donnees={donnees}
                connecte={connecte}
                panne={erreur}
                recharger={() => void charger()}
              />
              <div className='mt-9'>{resultats}</div>
            </>
          ) : (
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
                    <MaCarte moi={moi} donnees={donnees} recharger={() => void charger()} />
                  ) : (
                    <Invitation connecte={!!connecte} jour={jour} />
                  )}
                </aside>
              )}
            </div>
          )}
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

const Invitation = ({ connecte, jour }: { connecte: boolean; jour: string }) => {
  const manche = mancheDu(jour);
  const tard = jour > dernierDepart(manche);
  return (
    <>
      <p className='font-display text-xl font-bold'>Prenez votre place</p>
      <p className='mt-2 text-sm leading-relaxed text-[#f3ecdd]/80'>
        {tard
          ? `Il faut ${joursPourGagner(manche)} jours de lecture pour gagner : le prochain défi commence le ${enDate(mancheApres(manche).debut)}. Créez votre compte gratuit dès maintenant.`
          : 'Créez votre compte gratuit, ouvrez un livre : vos minutes de lecture et d’écoute comptent dès aujourd’hui.'}
      </p>
      <a
        href={connecte ? '/library' : COMPTE_POUR_LE_DEFI}
        onClick={connecte ? undefined : noterDemande}
        data-lel={connecte ? undefined : 'defi_inscription'}
        className='mt-4 flex h-12 items-center justify-center rounded-full bg-[#e8c06a] text-[15px] font-bold text-[#101728] hover:bg-[#f0cd80]'
      >
        {connecte ? 'Lire maintenant' : 'Je m’inscris'}
      </a>
    </>
  );
};

/** « Départ demain », « Départ dans 7 jours ». */
const departDans = (jours: number) =>
  jours === 1 ? 'Départ demain' : `Départ dans ${pluriel(jours, 'jour')}`;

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
