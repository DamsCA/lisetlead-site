'use client';

import clsx from 'clsx';
import { type MouseEvent, type ReactNode, useEffect, useRef } from 'react';
import { ouvrirAvis } from '@/components/Annonces';
import { IconAvis, IconDefi, IconLibrary, IconReading } from '@/components/icons/lisetlead';
import { SEUIL_JOUR } from '@/libs/ouiread/defi';
import { useThemeStore } from '@/store/themeStore';
import type { Vue } from '../utils/vues';

// The bar at the bottom of the library, on every screen: four places and, above them,
// one piece of news at a time (LigneDuMoment). The challenge's page has it too for
// those who came from their library (app/defi/BarreDuDefi.tsx).

const RAYON = 14;
const TOUR = 2 * Math.PI * RAYON;

/** The minutes read today, around the trophy: full at fifteen. */
const Anneau = ({ minutes }: { minutes: number }) => {
  const part = Math.min(1, minutes / SEUIL_JOUR);
  return (
    <span className='ba-anneau'>
      <svg viewBox='0 0 32 32' fill='none' strokeWidth='3' aria-hidden='true'>
        <circle cx='16' cy='16' r={RAYON} className='ba-piste' />
        {part > 0 && (
          <circle
            cx='16'
            cy='16'
            r={RAYON}
            className='ba-lu'
            strokeLinecap='round'
            strokeDasharray={`${TOUR * part} ${TOUR}`}
          />
        )}
      </svg>
      <IconDefi aria-hidden='true' size={17} />
    </span>
  );
};

export default function BarreAccueil({
  ici,
  onVue,
  minutes = 0,
  children,
}: {
  ici: Vue | 'defi';
  /** In the library: no page to load. */
  onVue?: (vue: Vue) => void;
  /** Read today. */
  minutes?: number;
  /** The news of the moment. */
  children?: ReactNode;
}) {
  const barre = useRef<HTMLDivElement>(null);
  const { safeAreaInsets } = useThemeStore();
  const bas = (safeAreaInsets?.bottom ?? 0) + 12;

  // The screens above leave it exactly the room it takes, news or not.
  useEffect(() => {
    const el = barre.current;
    if (!el) return;
    const noter = () =>
      document.documentElement.style.setProperty('--lel-barre', `${el.offsetHeight + bas}px`);
    noter();
    if (typeof ResizeObserver === 'undefined') return;
    const taille = new ResizeObserver(noter);
    taille.observe(el);
    return () => taille.disconnect();
  }, [bas]);

  const vers = (vue: Vue) => (e: MouseEvent) => {
    if (!onVue || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    onVue(vue);
  };
  const actif = (place: typeof ici) => (ici === place ? ('page' as const) : undefined);

  return (
    <div
      ref={barre}
      className={clsx('ba', ici === 'defi' ? 'ba--nuit' : 'lel-glass')}
      style={{ bottom: bas }}
    >
      <style>{STYLES}</style>
      {children}
      <nav aria-label='Navigation principale'>
        <a href='/library?vue=lire' aria-current={actif('lire')} onClick={vers('lire')}>
          <IconReading aria-hidden='true' size={24} />
          Lire
        </a>
        <a href='/library?vue=livres' aria-current={actif('livres')} onClick={vers('livres')}>
          <IconLibrary aria-hidden='true' size={24} />
          Livres
        </a>
        <a href='/defi' data-lel='defi_bandeau' aria-current={actif('defi')}>
          <Anneau minutes={minutes} />
          Défi
        </a>
        {onVue ? (
          <button type='button' onClick={ouvrirAvis}>
            <IconAvis aria-hidden='true' size={24} />
            Questions
          </button>
        ) : (
          <a href='/library?questions=1'>
            <IconAvis aria-hidden='true' size={24} />
            Questions
          </a>
        )}
      </nav>
    </div>
  );
}

const STYLES = `
.ba { position: fixed; inset-inline: 10px; z-index: 30; max-width: 600px; margin-inline: auto; border-radius: 30px; color: oklch(var(--bc)); }
.ba nav { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding: 6px; }
.ba nav > * { display: flex; height: 56px; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
  border-radius: 24px; font-size: 13px; font-weight: 600; line-height: 1.2; color: oklch(var(--bc) / .68); }
.ba nav > *:active { transform: scale(.97); }
.ba nav > [aria-current] { color: oklch(var(--bc)); background: rgba(232,192,106,.26); }
.ba a:focus-visible, .ba button:focus-visible { outline: 3px solid #e8c06a; outline-offset: -3px; }
.ba-anneau { position: relative; display: grid; width: 24px; height: 24px; place-items: center; }
.ba-anneau > svg:first-child { position: absolute; inset: -4px; width: 32px; height: 32px; transform: rotate(-90deg); }
.ba-piste { stroke: oklch(var(--bc) / .14); } .ba-lu { stroke: #e8c06a; transition: stroke-dasharray .6s; }
/* /defi is midnight blue, in light mode too. */
.ba--nuit { --bc: 94% 0.02 85; background: rgba(21,30,52,.96); box-shadow: 0 0 0 1px rgba(243,236,221,.14), 0 14px 34px -12px rgba(0,0,0,.6); }
@media (min-width: 700px) { .ba { margin-bottom: 8px; } }
@media (max-height: 460px) and (min-width: 560px) {
  .ba { display: grid; grid-template-columns: 1fr 1fr; max-width: none; margin-bottom: -4px; }
  .ba nav:only-of-type:nth-child(2) { grid-column: 1 / -1; }
  .ba nav { padding: 3px; } .ba nav > * { height: 50px; }
}
html[data-eink='true'] .ba { border: 1px solid currentColor; background: oklch(var(--b1)); }
html[data-eink='true'] .ba nav > [aria-current] { background: none; outline: 1px solid currentColor; }
html[data-eink='true'] .ba-lu { stroke: currentColor; }
`;
