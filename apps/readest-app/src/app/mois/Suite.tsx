import clsx from 'clsx';
import { useState } from 'react';
import { LuCheck } from 'react-icons/lu';
import { NB_SEANCES, seance } from '@/libs/ouiread/mois/mois';
import { jourEnMots } from '@/libs/ouiread/mois/rappels';
import { BoutonDiscret, BoutonOr, Cadre, useRetour } from './pieces';

// What follows a session: the one thing to do today; then, once the month is
// open, the hour of the reminder.

export const Action: React.FC<{ jour: number; onContinuer: () => void }> = ({
  jour,
  onContinuer,
}) => {
  useRetour(onContinuer);
  const s = seance(jour)!;
  return (
    <Cadre pied={<BoutonOr onClick={onContinuer}>Continuer</BoutonOr>}>
      <div className='flex flex-1 flex-col justify-center py-10'>
        <div className='flex items-center gap-3 text-[17px] font-semibold'>
          <span className='flex h-9 w-9 items-center justify-center rounded-full bg-[#e8c06a] text-[#101728]'>
            <LuCheck aria-hidden className='h-5 w-5' strokeWidth={3.2} />
          </span>
          Séance {jour} terminée
        </div>
        <h1 className='mt-9 text-[17px] font-semibold text-[#e8c06a]'>À faire aujourd’hui</h1>
        <p className='font-display mt-3 text-pretty text-[1.72rem] font-bold leading-[1.22] tracking-[-0.015em]'>
          {s.action}
        </p>
        <div aria-hidden className='mt-10 h-1.5 overflow-hidden rounded-full bg-white/10'>
          <div
            className='h-full rounded-full bg-[#e8c06a]'
            style={{ width: `${(jour / NB_SEANCES) * 100}%` }}
          />
        </div>
        <p className='mt-2.5 text-sm text-[#f3ecdd]/75'>
          {jour} {jour > 1 ? 'séances' : 'séance'} sur {NB_SEANCES}
        </p>
      </div>
    </Cadre>
  );
};

const HEURES = ['07:00', '12:30', '18:00', '21:00'];

/** « 07:00 » → « 7 h », « 12:30 » → « 12 h 30 ». */
export const heureEnMots = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`;
};

export type ReponseRappel = 'actives' | 'refusees' | 'erreur';

export const Heure: React.FC<{
  heure: string | null;
  /** The free trial's end: its warning comes even without the daily reminder. */
  finEssai: Date | null;
  /** Just subscribed, or changing the hour later. */
  ouverture: boolean;
  /** « » : no daily reminder. */
  onChoisir: (heure: string) => Promise<ReponseRappel>;
  onFini: () => void;
}> = ({ heure, finEssai, ouverture, onChoisir, onFini }) => {
  const [voulue, setVoulue] = useState(heure || '21:00');
  const [refus, setRefus] = useState<ReponseRappel | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const autre = !HEURES.includes(voulue);

  const choisir = async (h: string) => {
    if (envoi) return;
    if (!h && !finEssai) {
      await onChoisir('');
      onFini();
      return;
    }
    setEnvoi(true);
    const r = await onChoisir(h);
    setEnvoi(false);
    if (r === 'actives') onFini();
    else setRefus(r);
  };
  // The phone's Back key, just subscribed: no hour is chosen, but the end of the
  // trial has to be announced all the same, as the offer promised.
  useRetour(() => (finEssai && ouverture && !refus ? void choisir('') : onFini()));

  if (refus) {
    return (
      <Cadre pied={<BoutonOr onClick={onFini}>Continuer</BoutonOr>}>
        <div className='flex flex-1 flex-col justify-center py-10'>
          <h1 className='font-display text-balance text-[2.1rem] font-extrabold leading-[1.08] tracking-[-0.025em]'>
            Pas de rappel pour l’instant.
          </h1>
          <p className='mt-4 text-[17px] leading-relaxed text-[#f3ecdd]/85'>
            Votre téléphone bloque les notifications de Lis et Lead. Vous pouvez les autoriser dans
            ses réglages, puis choisir votre heure ici. Votre séance vous attend de toute façon à
            chaque ouverture de l’appli.
          </p>
          {finEssai && (
            <p className='mt-4 text-[17px] font-semibold leading-relaxed'>
              Notez la date : votre abonnement commence le {jourEnMots(finEssai)}.
            </p>
          )}
        </div>
      </Cadre>
    );
  }

  return (
    <Cadre
      pied={
        <>
          <BoutonOr disabled={envoi} onClick={() => void choisir(voulue)}>
            Me prévenir chaque jour à {heureEnMots(voulue)}
          </BoutonOr>
          <BoutonDiscret disabled={envoi} onClick={() => void choisir('')} className='mt-1'>
            {finEssai ? 'Seulement avant la fin de l’essai' : 'Sans rappel'}
          </BoutonDiscret>
        </>
      }
    >
      <div className='flex flex-1 flex-col justify-center py-10 [@media(max-height:700px)]:py-2'>
        {ouverture && (
          <p className='text-[17px] font-semibold text-[#e8c06a]'>
            Vos {NB_SEANCES} séances sont ouvertes.
          </p>
        )}
        <h1 className='font-display mt-3 text-balance text-[2.1rem] font-extrabold leading-[1.08] tracking-[-0.025em] [@media(max-height:700px)]:text-[1.8rem]'>
          À quelle heure <span className='whitespace-nowrap'>voulez-vous</span> votre séance ?
        </h1>
        <p className='mt-3 text-[17px] leading-relaxed text-[#f3ecdd]/85'>
          Un seul rappel par jour, jamais plus.
          {finEssai &&
            ` Deux jours avant le ${jourEnMots(finEssai)}, il vous dira que l’essai se termine.`}
        </p>
        <div className='mt-8 grid grid-cols-2 gap-3 [@media(max-height:700px)]:mt-5'>
          {HEURES.map((h) => (
            <button
              key={h}
              type='button'
              aria-pressed={voulue === h}
              onClick={() => setVoulue(h)}
              className={clsx(
                'min-h-16 rounded-[1.35rem] text-xl font-bold tabular-nums transition active:scale-[0.98] [@media(max-height:700px)]:min-h-14',
                voulue === h
                  ? 'bg-[#e8c06a]/[0.13] text-[#f3d48d] shadow-[inset_0_0_0_2px_#e8c06a]'
                  : 'bg-white/[0.07] shadow-[inset_0_0_0_1px_rgba(243,236,221,0.1)]',
              )}
            >
              {heureEnMots(h)}
            </button>
          ))}
          <label
            className={clsx(
              'col-span-2 flex min-h-16 items-center justify-between rounded-[1.35rem] px-5 text-[17px] font-semibold [@media(max-height:700px)]:min-h-14',
              autre
                ? 'bg-[#e8c06a]/[0.13] text-[#f3d48d] shadow-[inset_0_0_0_2px_#e8c06a]'
                : 'bg-white/[0.07] shadow-[inset_0_0_0_1px_rgba(243,236,221,0.1)]',
            )}
          >
            Une autre heure
            <input
              type='time'
              value={voulue}
              onChange={(e) => e.target.value && setVoulue(e.target.value)}
              className='h-12 rounded-xl bg-transparent text-right text-xl font-bold tabular-nums text-inherit [color-scheme:dark] focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e8c06a]'
            />
          </label>
        </div>
      </div>
    </Cadre>
  );
};
