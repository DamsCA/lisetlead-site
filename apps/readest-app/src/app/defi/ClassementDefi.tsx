'use client';

import { useEffect, useState } from 'react';
import { getAccessToken } from '@/utils/access';
import { mesurer } from '@/utils/mesure';

// The live part of lisetlead.com/defi: the leaderboard and, for a signed-in
// reader, their own rank (api/defi/classement).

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
        const r = await fetch('/api/defi/classement', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        });
        if (!r.ok) throw new Error(String(r.status));
        setDonnees((await r.json()) as Reponse);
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
  const manque = moi ? Math.max(0, bareme.seuilJour - moi.minutesAujourdhui) : bareme.seuilJour;

  return (
    <div className='grid gap-8 md:grid-cols-[1fr_20rem]'>
      <div>
        <div className='flex items-baseline justify-between gap-4'>
          <h2 className='font-serif text-2xl font-bold'>Le classement</h2>
          <p className='text-sm text-[#101728]/60'>
            {manche.enCours
              ? `${pluriel(participants, 'lecteur')} · encore ${pluriel(reste, 'jour')}`
              : manche.termine
                ? 'Défi terminé'
                : 'Bientôt'}
          </p>
        </div>
        {classement.length === 0 ? (
          <p className='mt-6 rounded-3xl bg-white p-6 text-[15px] leading-relaxed text-[#101728]/75 ring-1 ring-[#101728]/5'>
            Personne n’a encore marqué de point. Ouvrez un livre : la première place est à prendre.
          </p>
        ) : (
          <ol className='mt-5 divide-y divide-[#101728]/5 overflow-hidden rounded-3xl bg-white ring-1 ring-[#101728]/5'>
            {classement.map((l) => (
              <li
                key={l.rang}
                className={`flex items-center gap-4 px-5 py-3.5 ${l.moi ? 'bg-[#e8c06a]/15' : ''}`}
              >
                <span
                  className={`w-7 text-center font-serif text-lg font-bold ${
                    l.rang <= bareme.gagnants ? 'text-[#b8862b]' : 'text-[#101728]/40'
                  }`}
                >
                  {l.rang}
                </span>
                {l.avatar ? (
                  <img
                    src={l.avatar}
                    alt=''
                    width={36}
                    height={36}
                    className='h-9 w-9 rounded-full object-cover'
                  />
                ) : (
                  <span className='flex h-9 w-9 items-center justify-center rounded-full bg-[#101728]/5 text-sm font-bold text-[#354e89]'>
                    {nom(l).slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className='min-w-0 flex-1'>
                  <span className='block truncate font-semibold'>
                    {nom(l)}
                    {l.moi ? ' (vous)' : ''}
                  </span>
                  <span className='block text-xs text-[#101728]/55'>
                    {pluriel(l.joursLus, 'jour')} de lecture · {pluriel(l.livres, 'livre')} terminé
                    {l.livres > 1 ? 's' : ''}
                  </span>
                </span>
                <span className='text-right font-bold tabular-nums'>
                  {l.points}
                  <span className='ml-1 text-xs font-semibold text-[#101728]/50'>pts</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <aside className='self-start rounded-3xl bg-[#101728] p-6 text-[#f3ecdd]'>
        {moi ? (
          <>
            <p className='text-xs font-bold uppercase tracking-[0.16em] text-[#e8c06a]'>Vous</p>
            <p className='mt-2 font-serif text-4xl font-bold tabular-nums'>
              {moi.points}
              <span className='ml-1.5 text-base font-semibold text-[#f3ecdd]/60'>points</span>
            </p>
            <p className='mt-1 text-sm text-[#f3ecdd]/75'>
              {moi.horsConcours
                ? 'Hors concours (organisateur)'
                : moi.rang
                  ? `${moi.rang}${moi.rang === 1 ? 'er' : 'e'} sur ${participants}`
                  : 'Pas encore classé'}
            </p>
            <dl className='mt-5 grid grid-cols-2 gap-3 text-sm'>
              <div>
                <dt className='text-[#f3ecdd]/60'>Aujourd’hui</dt>
                <dd className='font-semibold'>{pluriel(moi.minutesAujourdhui, 'minute')}</dd>
              </div>
              <div>
                <dt className='text-[#f3ecdd]/60'>Jours d’affilée</dt>
                <dd className='font-semibold'>{moi.serie}</dd>
              </div>
              <div>
                <dt className='text-[#f3ecdd]/60'>Jours de lecture</dt>
                <dd className='font-semibold'>{moi.joursLus}</dd>
              </div>
              <div>
                <dt className='text-[#f3ecdd]/60'>Livres terminés</dt>
                <dd className='font-semibold'>{moi.livres}</dd>
              </div>
            </dl>
            {manche.enCours && (
              <p className='mt-5 text-sm leading-relaxed text-[#f3ecdd]/80'>
                {manque > 0
                  ? `Encore ${pluriel(manque, 'minute')} aujourd’hui pour les 20 points du jour.`
                  : 'Les 20 points du jour sont à vous. Chaque minute de plus compte.'}
              </p>
            )}
            {!moi.pseudo && (
              <a href='/user' className='mt-4 block text-sm font-semibold text-[#e8c06a] underline'>
                Choisir mon pseudo pour le classement
              </a>
            )}
            <a
              href='/library'
              className='mt-5 inline-flex rounded-full bg-[#e8c06a] px-5 py-2.5 text-sm font-bold text-[#101728] hover:bg-[#f0cd80]'
            >
              Lire maintenant
            </a>
          </>
        ) : (
          <>
            <p className='font-serif text-xl font-bold'>Participez gratuitement</p>
            <p className='mt-2 text-sm leading-relaxed text-[#f3ecdd]/80'>
              Créez votre compte Lis et Lead, ouvrez un livre, et vos minutes de lecture comptent
              dès aujourd’hui.
            </p>
            <a
              href={connecte ? '/library' : '/auth?inscription=1&redirect=/defi'}
              className='mt-5 inline-flex rounded-full bg-[#e8c06a] px-5 py-2.5 text-sm font-bold text-[#101728] hover:bg-[#f0cd80]'
            >
              {connecte ? 'Lire maintenant' : 'Je participe'}
            </a>
          </>
        )}
      </aside>
    </div>
  );
};

export default ClassementDefi;
