import type { ErreurJournal, TypeRetour } from '@/libs/ouiread/retours';

// Opens the « Signaler un problème » window (components/SignalerProbleme.tsx)
// from any menu, and keeps the page's last errors so the message says what
// broke without the reader having to explain it.

export const SIGNALER = 'lel-signaler';

export interface DetailSignaler {
  type?: TypeRetour;
  livre?: string;
  /** An error the page already caught (error.tsx). */
  erreur?: string;
  /** Opened from the opinions and ideas button (components/Annonces.tsx). */
  avis?: boolean;
}

export const signalerProbleme = (detail: DetailSignaler = {}) => {
  window.dispatchEvent(new CustomEvent<DetailSignaler>(SIGNALER, { detail }));
};

const JOURNAL: ErreurJournal[] = [];
const BRUIT = /ResizeObserver loop|Script error\.?$|^cancel(l)?ed$|AbortError/i;
let installe = false;

export const noterErreur = (message: string, ou?: string) => {
  const m = message.trim().slice(0, 500);
  if (!m || BRUIT.test(m)) return;
  JOURNAL.push({ quand: new Date().toISOString(), message: m, ...(ou ? { ou } : {}) });
  if (JOURNAL.length > 10) JOURNAL.shift();
};

/** Listens to the page's errors from the first render (Providers). */
export const installerJournalErreurs = () => {
  if (installe || typeof window === 'undefined') return;
  installe = true;
  window.addEventListener('error', (e) => {
    noterErreur(e.message || String(e.error ?? ''), e.filename ? `${e.filename}:${e.lineno}` : '');
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { message?: string } | string | undefined;
    noterErreur(typeof r === 'string' ? r : (r?.message ?? String(r ?? '')));
  });
};

export const dernieresErreurs = (): ErreurJournal[] => [...JOURNAL];
