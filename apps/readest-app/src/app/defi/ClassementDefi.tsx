'use client';

import { useEffect, useState } from 'react';
import { getAccessToken } from '@/utils/access';
import { mesurer } from '@/utils/mesure';
import { noterLecture } from '@/utils/rappelAppli';
import RappelDefi from './RappelDefi';
import { ourApiUrl } from '@/services/environment';

// The live part of lisetlead.com/defi: a podium for the first three, the rest of
// the leaderboard and, for a signed-in reader, their own card with the day's 15
// minutes (api/defi/classement). Redrawn on the owner's ask, 30 Nov 2026: « pour
// la page du classement fait un jolie UI », like the app's screen.

type Ligne = {
  rang: number;
  pseudo: string | null;
  avatar: string | null;
  points: number;
  joursLus: number;
  livres: number;
  moi?: boolean;
};
type Moi = {
  pseudo: string | null;
  rang: number | null;
  horsConcours: boolean;
  points: number;
  minutes: number;
  joursLus: number;
  livres: number;
  minutesAujourdhui: number;
  serie: number;
};
type Reponse = {
  manche: { titre: string; debut: string; fin: string; enCours: boolean; termine: boolean };
  bareme: { seuilJour: number; gagnants: number };
  participants: number;
  classement: Ligne[];
  moi: Moi | null;
};

const nom = (l: { pseudo: string | null }) => l.pseudo || 'Lecteur anonyme';
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

const joursRestants = (fin: string) => {
  const ms = Date.parse(`${fin}T23:59:59Z`) - Date.now();
  return Math.max(0, Math.ceil(ms / 86_400_000));
};

const ClassementDefi = () => {
  const [donnees, setDonnees] = useState<Reponse | null>(null);
  const [connecte, setConnecte] = useState(false);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    mesurer('defi_vu');
    const charger = async () => {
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
        // Read on the site or on another phone: the reminder knows it too.
        if (reponse.moi) void noterLecture(reponse.moi.minutesAujourdhui, reponse.moi.serie);
      } catch {
        setErreur(true);
      }
    };
    void charger();
    const t = window.setInterval(charger, 60_000);
    return () => window.clearInterval(t);
  }, []);

  if (erreur && !donnees) {
    return (
      <p className='text-[#101728]/60'>
        Le classement n’a pas pu être chargé. Réessayez dans un instant.
      </p>
    );
  }
  if (!donnees) return <p className='text-[#101728]/60'>Chargement du classement…</p>;

  const { manche, classement, moi, participants, bareme } = donnees;
  const reste = joursRestants(manche.fin);
  const minutes = moi?.minutesAujourdhui ?? 0;
  const manque = Math.max(0, bareme.seuilJour - minutes);
  const avance = Math.min(1, bareme.seuilJour > 0 ? minutes / bareme.seuilJour : 0);
  const podium = classement.slice(0, 3);
  const suite = classement.slice(3);

  return (
    <div className='grid gap-5 md:grid-cols-[1fr_20rem] md:gap-x-8'>
      <div className='min-w-0 md:col-start-1 md:row-start-1'>
        {/* The first three on a podium, the winner in the middle and higher. */}
        <div className='rounded-[2rem] bg-[linear-gradient(160deg,#2a4790_0%,#182a5e_55%,#101c40_100%)] px-4 pt-5 text-[#f3ecdd] shadow-xl ring-1 ring-white/10 sm:px-8'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <h2 className='font-serif text-2xl font-bold'>Le classement</h2>
            <div className='flex flex-wrap gap-2 text-xs font-bold'>
              <span className='rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-[#e8c06a]/40'>
                {manche.enCours
                  ? `Encore ${pluriel(reste, 'jour')}`
                  : manche.termine
                    ? 'Défi terminé'
                    : 'Bientôt'}
              </span>
              <span className='rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-[#e8c06a]/40'>
                {pluriel(participants, 'lecteur')}
              </span>
            </div>
          </div>
          {classement.length === 0 ? (
            <p className='pb-8 pt-6 text-[15px] leading-relaxed text-[#f3ecdd]/80'>
              Personne n’a encore marqué de point. Ouvrez un livre : la première place est à
              prendre.
            </p>
          ) : (
            <ol className='mt-6 grid grid-cols-3 items-end gap-2 sm:gap-4'>
              {[podium[1], podium[0], podium[2]].map((l, i) =>
                l ? <Marche key={l.rang} ligne={l} /> : <li key={`vide-${i}`} aria-hidden='true' />,
              )}
            </ol>
          )}
        </div>
      </div>

      <aside className='self-start md:col-start-2 md:row-span-2 md:row-start-1 rounded-[2rem] bg-[#101728] p-6 text-[#f3ecdd] shadow-xl ring-1 ring-[#e8c06a]/30 md:sticky md:top-6'>
        {moi ? (
          <>
            <div className='flex items-start justify-between gap-3'>
              <div>
                <p className='text-xs font-bold uppercase tracking-[0.16em] text-[#e8c06a]'>Vous</p>
                <p className='mt-1 font-serif text-5xl font-bold tabular-nums'>
                  {moi.points}
                  <span className='ml-1.5 text-base font-semibold text-[#f3ecdd]/60'>points</span>
                </p>
              </div>
              <p className='rounded-2xl bg-white/10 px-3 py-2 text-center'>
                {moi.horsConcours ? (
                  <span className='block text-xs font-bold leading-tight'>
                    Hors
                    <br />
                    concours
                  </span>
                ) : moi.rang ? (
                  <>
                    <span className='block font-serif text-2xl font-bold text-[#e8c06a]'>
                      {moi.rang}
                      <sup className='text-xs'>{moi.rang === 1 ? 'er' : 'e'}</sup>
                    </span>
                    <span className='block text-[11px] text-[#f3ecdd]/65'>sur {participants}</span>
                  </>
                ) : (
                  <span className='block text-xs font-bold leading-tight'>
                    Pas encore
                    <br />
                    classé
                  </span>
                )}
              </p>
            </div>
            {manche.enCours && (
              <div className='mt-5'>
                <div className='h-2.5 overflow-hidden rounded-full bg-white/10'>
                  <div
                    className='h-full rounded-full bg-[#e8c06a]'
                    style={{ width: `${Math.round(avance * 100)}%` }}
                  />
                </div>
                <p className='mt-2 text-sm leading-relaxed text-[#f3ecdd]/80'>
                  {manque > 0
                    ? `Aujourd’hui : ${pluriel(minutes, 'minute')} sur ${bareme.seuilJour}. Encore ${pluriel(manque, 'minute')} pour les 20 points du jour.`
                    : 'Les 20 points du jour sont à vous. Chaque minute de plus compte.'}
                </p>
              </div>
            )}
            <div className='mt-5 grid grid-cols-3 gap-2 text-center'>
              {(
                [
                  ['🔥', String(moi.serie), 'jours d’affilée'],
                  ['📅', String(moi.joursLus), 'jours de lecture'],
                  ['📚', String(moi.livres), moi.livres > 1 ? 'livres terminés' : 'livre terminé'],
                ] as const
              ).map(([icone, valeur, legende]) => (
                <div key={legende} className='rounded-2xl bg-white/10 px-1 py-2.5'>
                  <span className='block text-base' aria-hidden='true'>
                    {icone}
                  </span>
                  <span className='block font-serif text-lg font-bold'>{valeur}</span>
                  <span className='block text-[11px] leading-tight text-[#f3ecdd]/65'>
                    {legende}
                  </span>
                </div>
              ))}
            </div>
            {!moi.pseudo && (
              <a href='/user' className='mt-4 block text-sm font-semibold text-[#e8c06a] underline'>
                Choisir mon pseudo pour le classement
              </a>
            )}
            <a
              href='/library'
              className='mt-5 flex justify-center rounded-full bg-[#e8c06a] px-5 py-3 text-sm font-bold text-[#101728] hover:bg-[#f0cd80]'
            >
              Lire maintenant
            </a>
            <RappelDefi />
          </>
        ) : (
          <>
            <p className='text-3xl' aria-hidden='true'>
              🏆
            </p>
            <p className='mt-2 font-serif text-xl font-bold'>Participez gratuitement</p>
            <p className='mt-2 text-sm leading-relaxed text-[#f3ecdd]/80'>
              Créez votre compte Lis et Lead, ouvrez un livre, et vos minutes de lecture comptent
              dès aujourd’hui.
            </p>
            <a
              href={connecte ? '/library' : '/auth?inscription=1&redirect=/defi'}
              className='mt-5 flex justify-center rounded-full bg-[#e8c06a] px-5 py-3 text-sm font-bold text-[#101728] hover:bg-[#f0cd80]'
            >
              {connecte ? 'Lire maintenant' : 'Je participe'}
            </a>
          </>
        )}
      </aside>

      {suite.length > 0 && (
        <ol className='min-w-0 space-y-2 md:col-start-1 md:row-start-2' start={4}>
          {suite.map((l) => (
            <li
              key={l.rang}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 sm:gap-4 sm:px-5 ${
                l.moi ? 'bg-[#e8c06a]/15 ring-2 ring-[#e8c06a]' : 'bg-white ring-1 ring-[#101728]/5'
              }`}
            >
              <span className='w-7 text-center font-serif text-lg font-bold text-[#101728]/40'>
                {l.rang}
              </span>
              <Visage ligne={l} taille='h-10 w-10' />
              <span className='min-w-0 flex-1'>
                <span className='block truncate font-semibold'>
                  {nom(l)}
                  {l.moi ? ' (vous)' : ''}
                </span>
                <span className='block text-xs text-[#101728]/55'>
                  {pluriel(l.joursLus, 'jour')} de lecture · {pluriel(l.livres, 'livre')}
                </span>
              </span>
              <span className='rounded-full bg-[#101728]/5 px-3 py-1 text-sm font-bold tabular-nums'>
                {l.points} pts
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};

// Gold, silver and bronze rings and steps for the first three.
const MEDAILLES = ['#e8c06a', '#c9d2de', '#d39a6a'];
const HAUTEURS = ['h-24 sm:h-28', 'h-16 sm:h-20', 'h-12 sm:h-14'];

const Visage = ({ ligne, taille, anneau }: { ligne: Ligne; taille: string; anneau?: string }) =>
  ligne.avatar ? (
    <img
      src={ligne.avatar}
      alt=''
      width={64}
      height={64}
      className={`${taille} shrink-0 rounded-full object-cover`}
      style={anneau ? { boxShadow: `0 0 0 3px ${anneau}` } : undefined}
    />
  ) : (
    <span
      className={`${taille} flex shrink-0 items-center justify-center rounded-full bg-[#101728]/5 font-bold text-[#354e89]`}
      style={
        anneau
          ? { boxShadow: `0 0 0 3px ${anneau}`, color: anneau, background: '#101c40' }
          : undefined
      }
    >
      {nom(ligne).slice(0, 1).toUpperCase()}
    </span>
  );

const Marche = ({ ligne }: { ligne: Ligne }) => {
  const couleur = MEDAILLES[ligne.rang - 1] ?? '#f3ecdd';
  const premier = ligne.rang === 1;
  return (
    <li className='flex min-w-0 flex-col items-center text-center'>
      {premier && (
        <span className='mb-1 text-2xl' aria-hidden='true'>
          🏆
        </span>
      )}
      <Visage
        ligne={ligne}
        taille={premier ? 'h-16 w-16 text-2xl' : 'h-12 w-12 text-lg'}
        anneau={couleur}
      />
      <span className='mt-2 block w-full truncate text-sm font-bold'>
        {nom(ligne)}
        {ligne.moi ? ' (vous)' : ''}
      </span>
      <span className='text-sm font-bold tabular-nums' style={{ color: couleur }}>
        {ligne.points} pts
      </span>
      <span
        className={`mt-2 flex w-full items-center justify-center rounded-t-2xl font-serif text-3xl font-bold ${
          HAUTEURS[ligne.rang - 1] ?? 'h-12'
        }`}
        style={{
          background: `linear-gradient(180deg, ${couleur}99 0%, ${couleur}1a 100%)`,
          boxShadow: `inset 0 1px 0 ${couleur}`,
        }}
      >
        {ligne.rang}
      </span>
    </li>
  );
};

export default ClassementDefi;
