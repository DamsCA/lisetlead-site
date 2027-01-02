'use client';

import clsx from 'clsx';
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BookCover from '@/components/BookCover';
import { IconListen, IconPlus, IconReading } from '@/components/icons/lisetlead';
import { useEnv } from '@/context/EnvContext';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useThemeStore } from '@/store/themeStore';
import type { Book } from '@/types/book';
import { formatAuthors, formatTitle } from '@/utils/book';
import { useTeinte } from '../hooks/useTeinte';
import { useTuileMois } from '../hooks/useTuileMois';
import { getCurrentReads, getReadFraction } from '../utils/continueReading';

// Where the app opens (owner's yes to the drawing, 1 Jan 2027): one cover, the two
// buttons that matter, and a swipe to the next book being read. Everything else is a
// tab away (BarreAccueil).

type Tuile = {
  cle: string;
  titre: string;
  ligne: string;
  part: number | null;
  livre?: Book;
  /** The guided month's cover. */
  image?: string;
};

/** Written whole, however long: a file's name can be a paragraph. */
const corps = (titre: string) =>
  titre.length > 110 ? '1rem' : titre.length > 70 ? '1.2rem' : titre.length > 42 ? '1.5rem' : '';

/** A cover keeps its own shape, within what the row can hold. */
const entre = (ratio: number) => Math.min(0.78, Math.max(0.58, ratio));

const Couverture = ({ tuile }: { tuile: Tuile }) => {
  const [ratio, setRatio] = useState(5 / 8);
  return (
    <span className='el-couverture' style={{ aspectRatio: ratio }}>
      {tuile.livre ? (
        <BookCover
          mode='grid'
          book={tuile.livre}
          coverFit='crop'
          onAspectRatioChange={(r) => setRatio(entre(r))}
        />
      ) : (
        <img src={tuile.image} alt='' draggable={false} />
      )}
    </span>
  );
};

export default function EcranLire({
  books,
  onOpen,
  onListen,
  onImport,
}: {
  books: Book[];
  onOpen: (book: Book) => void;
  onListen: (book: Book) => void;
  onImport: () => void;
}) {
  const _ = useTranslation();
  const router = useAppRouter();
  const { appService } = useEnv();
  const { isDarkMode } = useThemeStore();
  const eink = useSettingsStore((s) => !!s.settings.globalViewSettings?.isEink);
  const mois = useTuileMois();
  const rail = useRef<HTMLDivElement>(null);
  const [ici, setIci] = useState(0);

  const tuiles = useMemo<Tuile[]>(() => {
    const livres: Tuile[] = getCurrentReads(books).map((livre) => ({
      cle: livre.hash,
      titre: formatTitle(livre.title),
      ligne: formatAuthors(livre.author, livre.primaryLanguage),
      part: getReadFraction(livre),
      livre,
    }));
    if (!mois) return livres;
    const tuile: Tuile = { cle: 'mois', image: mois.couverture, ...mois };
    // Begun, it comes right after the book being read; until then, last.
    return mois.part === null
      ? [...livres, tuile]
      : [...livres.slice(0, 1), tuile, ...livres.slice(1)];
  }, [books, mois]);

  const active = tuiles[ici];
  const livre = active?.livre;
  const teinte = useTeinte(
    active ? livre?.metadata?.coverImageUrl || livre?.coverImageUrl || active.image : null,
  );

  // The one in the middle of the row.
  const relire = useCallback(() => {
    const el = rail.current;
    if (!el) return;
    const cadre = el.getBoundingClientRect();
    const milieu = cadre.left + cadre.width / 2;
    let choisi = 0;
    let ecart = Number.POSITIVE_INFINITY;
    [...el.children].forEach((t, i) => {
      const r = t.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - milieu);
      if (d < ecart) {
        ecart = d;
        choisi = i;
      }
    });
    setIci(choisi);
  }, []);

  // The first and the last cover reach the middle too: the room beside them.
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const placer = () => {
      const largeur = (t: Element | null) => (t as HTMLElement | null)?.offsetWidth ?? 0;
      el.style.setProperty('--premiere', `${largeur(el.firstElementChild)}px`);
      el.style.setProperty('--derniere', `${largeur(el.lastElementChild)}px`);
      relire();
    };
    placer();
    if (typeof ResizeObserver === 'undefined') return;
    const taille = new ResizeObserver(placer);
    taille.observe(el);
    for (const t of el.children) taille.observe(t);
    return () => taille.disconnect();
  }, [tuiles, relire]);

  // Another book comes first (one was added, or read on another device): back to it.
  const premiere = tuiles[0]?.cle;
  useEffect(() => {
    rail.current?.scrollTo?.({ left: 0 });
  }, [premiere]);

  const aller = (i: number) => {
    const el = rail.current;
    const t = el?.children[i] as HTMLElement | undefined;
    if (!el || !t) return;
    const doux = !eink && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({
      left: t.offsetLeft + t.offsetWidth / 2 - el.clientWidth / 2,
      behavior: doux ? 'smooth' : 'auto',
    });
  };

  const ouvrir = (t: Tuile) => (t.livre ? onOpen(t.livre) : router.push('/mois'));

  const auClavier = (e: KeyboardEvent) => {
    const pas = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    const suivante = pas === undefined ? undefined : rail.current?.children[ici + pas];
    if (!suivante) return;
    e.preventDefault();
    aller(ici + pas!);
    suivante.querySelector('button')?.focus({ preventScroll: true });
  };

  const pourCent = active?.part ? Math.max(1, Math.round(active.part * 100)) : null;

  return (
    <div className='el' role='main' aria-label={_('Continue Reading')}>
      <style>{STYLES}</style>
      {!eink && (
        <div
          className='el-air'
          aria-hidden='true'
          style={{ ['--teinte' as string]: isDarkMode ? teinte.nuit : teinte.jour }}
        />
      )}
      <div
        ref={rail}
        className='el-rail no-scrollbar'
        role='list'
        onScroll={relire}
        onKeyDown={auClavier}
      >
        {tuiles.map((t, i) => (
          <div key={t.cle} role='listitem' className={clsx('el-tuile', i === ici && 'ici')}>
            <button
              type='button'
              aria-label={t.titre}
              aria-current={i === ici || undefined}
              onClick={() => (i === ici ? ouvrir(t) : aller(i))}
            >
              <Couverture tuile={t} />
            </button>
          </div>
        ))}
        <div role='listitem' className={clsx('el-tuile', ici === tuiles.length && 'ici')}>
          <button
            type='button'
            aria-label={_('Import Books')}
            onClick={() => (ici === tuiles.length ? onImport() : aller(tuiles.length))}
          >
            <span className='el-couverture el-ajout'>
              <IconPlus aria-hidden='true' size={30} />
            </span>
          </button>
        </div>
      </div>

      <div className='el-infos'>
        {/* All of them in one place, the others hidden: the covers do not change size
            from a title of one line to a title of three. */}
        <div className='el-titres'>
          {tuiles.map((t, i) => (
            <div key={t.cle} className={clsx(i === ici && 'ici')} aria-hidden={i !== ici}>
              <h2 className='font-display' style={{ fontSize: corps(t.titre) || undefined }}>
                {t.titre}
              </h2>
              {t.ligne && <p>{t.ligne}</p>}
            </div>
          ))}
          <div className={clsx(ici === tuiles.length && 'ici')} aria-hidden={ici !== tuiles.length}>
            <h2 className='font-display'>Ajouter un livre</h2>
            <p>EPUB ou PDF, depuis votre {appService?.isMobile ? 'téléphone' : 'ordinateur'}</p>
          </div>
        </div>
        <div
          className={clsx(
            'el-ou',
            pourCent === null && (tuiles.some((t) => t.part) ? 'invisible' : '!hidden'),
          )}
        >
          <span
            className='el-barre'
            role='progressbar'
            aria-label={_('Reading Progress')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pourCent ?? 0}
          >
            <span style={{ width: `${pourCent ?? 0}%` }} />
          </span>
          <span className='tabular-nums'>{pourCent ?? 0} %</span>
        </div>
        <div className={clsx('el-deux', !active && 'invisible', !livre && 'el-seul')}>
          <button
            type='button'
            className={clsx(livre ? 'el-second' : 'el-premier')}
            onClick={() => active && (livre ? onListen(livre) : ouvrir(active))}
          >
            <IconListen aria-hidden='true' size={22} />
            {_('Listen')}
          </button>
          {livre && (
            <button type='button' className='el-premier' onClick={() => onOpen(livre)}>
              <IconReading aria-hidden='true' size={22} />
              {_('Read')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const STYLES = `
.el { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden auto; scrollbar-width: none;
  padding-bottom: calc(var(--lel-barre, 96px) + 4px); }
.el-air { position: fixed; inset: 0; z-index: 0; pointer-events: none; transition: --teinte .5s;
  background: linear-gradient(180deg, var(--teinte), transparent 74%); }
@property --teinte { syntax: '<color>'; inherits: true; initial-value: transparent; }
.el-rail { position: relative; flex: 1 0 170px; max-height: 430px; display: flex; align-items: stretch; gap: 14px;
  overflow: auto hidden; scroll-snap-type: x mandatory; overscroll-behavior-x: contain; padding: 10px 0 46px; margin-bottom: -22px; }
.el-tuile { flex: none; height: 100%; scroll-snap-align: center; }
.el-tuile:first-child { margin-inline-start: calc(50% - var(--premiere, 200px) / 2); }
.el-tuile:last-child { margin-inline-end: calc(50% - var(--derniere, 200px) / 2); }
.el-tuile button { display: block; height: 100%; border-radius: 5px 12px 12px 5px; transform: scale(.84); opacity: .55;
  transition: transform .35s cubic-bezier(.2,.9,.25,1), opacity .35s; }
.el-tuile.ici button { transform: none; opacity: 1; }
.el-tuile button:focus-visible, .el-deux button:focus-visible { outline: 3px solid #e8c06a; outline-offset: 3px; }
.el-couverture { position: relative; display: block; height: 100%; overflow: hidden; border-radius: inherit;
  box-shadow: 0 26px 44px -18px rgba(3,6,13,.6), 0 6px 14px -6px rgba(3,6,13,.33); }
.el-couverture > img { width: 100%; height: 100%; object-fit: cover; }
.el-ajout { aspect-ratio: 5 / 8; display: grid; place-items: center; box-shadow: none; opacity: .75;
  border: 2px dashed oklch(var(--bc) / .28); }
.el-infos { position: relative; flex: none; width: 100%; max-width: 460px; margin: 0 auto; padding: 0 24px; text-align: center; }
.el-titres { display: grid; align-items: center; }
.el-titres > div { grid-area: 1 / 1; min-width: 0; opacity: 0; visibility: hidden; transition: opacity .25s, visibility .25s; }
.el-titres > .ici { opacity: 1; visibility: visible; }
.el h2 { font-size: clamp(24px, 7vw, 32px); font-weight: 800; line-height: 1.08; letter-spacing: -.025em; text-wrap: balance; overflow-wrap: anywhere; }
.el-titres p { margin-top: 6px; font-size: 16px; line-height: 1.35; opacity: .68; }
.el-ou { display: flex; align-items: center; gap: 12px; max-width: 260px; margin: 14px auto 0; font-size: 14px; font-weight: 600; }
.el-barre { flex: 1; height: 4px; border-radius: 9px; overflow: hidden; background: oklch(var(--bc) / .13); }
.el-barre > span { display: block; height: 100%; border-radius: 9px; background: #e8c06a; transition: width .5s; }
.el-deux { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 18px 0 20px; }
.el-seul { grid-template-columns: 1fr; }
.el-deux button { display: flex; height: 54px; align-items: center; justify-content: center; gap: 9px; border-radius: 99px;
  font-size: 17px; font-weight: 700; transition: transform .15s; }
.el-deux button:active { transform: scale(.97); }
.el-premier { background: oklch(var(--bc)); color: oklch(var(--b1)); }
.el-second { background: oklch(var(--b1) / .8); border: 1px solid oklch(var(--bc) / .12); }
@media (min-width: 700px) {
  .el-rail { max-height: 620px; } .el h2 { font-size: 40px; } .el-deux { max-width: 400px; margin-inline: auto; }
}
@media (min-width: 1000px) and (min-height: 461px) {
  .el { display: grid; grid-template: minmax(0, 1fr) / 1.15fr 1fr; align-items: center; }
  .el-rail { height: 100%; max-height: 560px; margin: 0;
    -webkit-mask-image: linear-gradient(90deg, #0000, #000 12%, #000 74%, #0000); mask-image: linear-gradient(90deg, #0000, #000 12%, #000 74%, #0000); }
  .el-infos { max-width: 560px; margin: 0; padding: 0 40px; text-align: start; }
  .el h2 { font-size: 46px; } .el-ou, .el-deux { margin-inline: 0; }
}
@media (max-height: 620px) {
  .el-ou { margin-top: 8px; } .el-deux { margin: 12px 0; } .el-deux button { height: 48px; } .el h2 { font-size: 24px; }
}
/* A phone on its side. */
@media (max-height: 460px) and (min-width: 560px) {
  .el { display: grid; grid-template: minmax(0, 1fr) / 1fr 1.3fr; align-items: center; }
  .el-rail { height: 100%; margin: 0; padding: 4px 0 14px;
    -webkit-mask-image: linear-gradient(90deg, #0000, #000 12%, #000 74%, #0000); mask-image: linear-gradient(90deg, #0000, #000 12%, #000 74%, #0000); }
  .el-infos { max-width: 420px; margin: 0; padding: 0 24px 0 0; text-align: start; }
  .el h2 { font-size: 23px; } .el-titres p { margin-top: 2px; } .el-ou { margin: 6px 0 0; } .el-deux { margin: 10px 0; } .el-deux button { height: 44px; }
}
@media (prefers-reduced-motion: reduce) { .el *, .el-air { transition: none !important; } }
html[data-eink='true'] .el * { transition: none !important; box-shadow: none !important; }
html[data-eink='true'] .el-couverture, html[data-eink='true'] .el-second { border: 1px solid currentColor; }
html[data-eink='true'] .el-tuile button { opacity: 1; }
html[data-eink='true'] .el-barre > span { background: currentColor; }
`;
