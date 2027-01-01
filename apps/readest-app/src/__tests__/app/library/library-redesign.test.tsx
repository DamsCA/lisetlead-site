import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import BarreAccueil from '@/app/library/components/BarreAccueil';
import EcranLire from '@/app/library/components/EcranLire';
import LibraryFilterChips from '@/app/library/components/LibraryFilterChips';
import { teinteDesPixels } from '@/app/library/hooks/useTeinte';
import { getCurrentReads } from '@/app/library/utils/continueReading';
import { ligneDuMoment } from '@/app/library/utils/ligneDuMoment';
import { garderVue, veutLesLivres, vueDeDepart } from '@/app/library/utils/vues';
import Compteur from '@/app/defi/Compteur';
import type { Book } from '@/types/book';
import { SIGNALER } from '@/utils/signaler';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
const themeState = { isDarkMode: false, safeAreaInsets: { top: 0, right: 0, bottom: 0, left: 0 } };
vi.mock('@/store/themeStore', () => ({ useThemeStore: () => themeState }));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: (lire: (s: object) => unknown) => lire({ settings: {} }),
}));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: { isMobile: true } }) }));
vi.mock('@/hooks/useAppRouter', () => ({ useAppRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/utils/mesure', () => ({ mesurer: vi.fn() }));
vi.mock('@/components/BookCover', () => ({ default: () => <div data-testid='cover' /> }));

const livre = (hash: string, plus: Partial<Book> = {}) =>
  ({
    hash,
    format: 'EPUB',
    title: `Livre ${hash}`,
    author: 'Lewis Carroll',
    createdAt: 1,
    updatedAt: 1,
    ...plus,
  }) as Book;
const alice = livre('alice', { progress: [42, 100], updatedAt: 50 });
const bob = livre('bob', { progress: [10, 100], updatedAt: 90 });

afterEach(() => {
  cleanup();
  themeState.safeAreaInsets.bottom = 0;
  sessionStorage.clear();
});

describe('getCurrentReads', () => {
  const noms = (books: Book[]) => getCurrentReads(books).map((b) => b.hash);

  it('opens on the last book read, then the others, and never one already finished', () => {
    const fini = livre('fini', { progress: [100, 100], readingStatus: 'finished', updatedAt: 99 });
    expect(noms([alice, livre('neuf'), fini, bob])).toEqual(['bob', 'alice', 'neuf']);
  });

  it('puts a book just added first, without pushing away the one being read', () => {
    const ajoutes = [1, 2, 3, 4].map((n) => livre(`ajout${n}`, { createdAt: 100 + n }));
    expect(noms([alice, ...ajoutes, bob])).toEqual(['ajout4', 'ajout3', 'bob', 'alice', 'ajout2']);
  });

  it('has the latest books when none was started, and never a deleted one', () => {
    const neufs = [livre('a', { createdAt: 5 }), livre('b', { createdAt: 9 })];
    expect(noms([...neufs, livre('c', { createdAt: 99, deletedAt: 1 })])).toEqual(['b', 'a']);
    expect(noms([livre('fini', { readingStatus: 'finished' })])).toEqual(['fini']);
  });
});

describe('EcranLire', () => {
  const gestes = () => ({ onOpen: vi.fn(), onListen: vi.fn(), onImport: vi.fn() });

  it('shows one book, how far it was read, and the two buttons', () => {
    const g = gestes();
    render(<EcranLire books={[alice, bob]} {...g} />);
    expect(screen.getByRole('heading', { name: 'Livre bob' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Livre alice' })).toBeNull();
    expect(screen.getByText('10 %')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Read' }));
    fireEvent.click(screen.getByRole('button', { name: 'Listen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Livre bob' }));
    expect(g.onOpen).toHaveBeenCalledTimes(2);
    expect(g.onOpen).toHaveBeenCalledWith(bob);
    expect(g.onListen).toHaveBeenCalledWith(bob);
  });

  it('writes a title whole, smaller when it is long', () => {
    const long = `${'Un titre interminable '.repeat(6)}fin`;
    render(<EcranLire books={[livre('l', { title: long })]} {...gestes()} />);
    const titre = screen.getByRole('heading', { name: long });
    expect(titre.style.fontSize).toBe('1rem');
    expect(titre.className).not.toMatch(/clamp|truncate/);
  });

  it('ends with the place to add a book', () => {
    render(<EcranLire books={[alice]} {...gestes()} />);
    expect(screen.getByRole('button', { name: 'Import Books' })).toBeTruthy();
    expect(screen.getByText('EPUB ou PDF, depuis votre téléphone')).toBeTruthy();
  });
});

describe('teinteDesPixels', () => {
  it('takes the colour of the cover, not its paper', () => {
    const papier = Array.from({ length: 50 }, () => [250, 249, 246, 255]).flat();
    const vert = Array.from({ length: 10 }, () => [20, 90, 50, 255]).flat();
    const { nuit } = teinteDesPixels([...papier, ...vert]);
    const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(nuit.slice(i, i + 2), 16));
    expect(g).toBeGreaterThan(r!);
    expect(g).toBeGreaterThan(b!);
  });
});

describe('LibraryFilterChips', () => {
  it('marks the active filter and reports a new choice', () => {
    const onChange = vi.fn();
    render(<LibraryFilterChips filter='pdf' onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'PDF' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Reading' }));
    expect(onChange).toHaveBeenCalledWith('reading');
  });
});

describe('BarreAccueil', () => {
  it('has four places, and changes screen without loading a page', () => {
    const onVue = vi.fn();
    render(<BarreAccueil ici='lire' onVue={onVue} />);
    expect(screen.getByRole('link', { name: 'Lire' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('link', { name: 'Livres' }));
    expect(onVue).toHaveBeenCalledWith('livres');
    expect(screen.getByRole('link', { name: 'Défi' }).getAttribute('href')).toBe('/defi');
    const ouverte = vi.fn();
    window.addEventListener(SIGNALER, ouverte);
    fireEvent.click(screen.getByRole('button', { name: 'Questions' }));
    window.removeEventListener(SIGNALER, ouverte);
    expect(ouverte).toHaveBeenCalledOnce();
  });

  it('floats 12px above the phone safe area, and says the room it takes', () => {
    themeState.safeAreaInsets.bottom = 20;
    const { container } = render(<BarreAccueil ici='livres' onVue={vi.fn()} />);
    expect((container.firstElementChild as HTMLElement).style.bottom).toBe('32px');
    expect(document.documentElement.style.getPropertyValue('--lel-barre')).toBe('32px');
  });

  it('fills the ring with the minutes of the day', () => {
    const { container, rerender } = render(<BarreAccueil ici='lire' minutes={0} />);
    expect(container.querySelector('.ba-lu')).toBeNull();
    rerender(<BarreAccueil ici='lire' minutes={40} />);
    const [lu, tour] = container
      .querySelector('.ba-lu')!
      .getAttribute('stroke-dasharray')!
      .split(' ');
    expect(lu).toBe(tour);
  });
});

describe('vues', () => {
  it('opens on « Lire », then where the reader was', () => {
    expect(vueDeDepart(new URLSearchParams())).toBe('lire');
    garderVue('livres');
    expect(vueDeDepart(new URLSearchParams())).toBe('livres');
    expect(vueDeDepart(new URLSearchParams('vue=lire'))).toBe('lire');
  });

  it('shows a search, a group or a filter among the books', () => {
    for (const q of ['q=napoleon', 'group=abc', 'filter=pdf'])
      expect(veutLesLivres(new URLSearchParams(q))).toBe(true);
    for (const q of ['', 'group=', 'filter=all', 'sort=title'])
      expect(veutLesLivres(new URLSearchParams(q))).toBe(false);
  });
});

describe('ligneDuMoment', () => {
  const moi = {
    pseudo: 'Zoé',
    points: 0,
    rang: null,
    joursLus: 0,
    minutesAujourdhui: 0,
    inscrit: false,
  };
  const podium = { titre: 'Le podium de décembre', aParticipe: true };
  const dit = (jour: string, plus: object = {}) =>
    ligneDuMoment({ jour, moi: null, podium: null, accueil: false, ...plus });

  it('offers the month of Plus first, to whoever can still win it', () => {
    const offre = {
      // The name never cut in two.
      titre: 'Gagnez 1 mois de Lis\u00a0et\u00a0Lead\u00a0Plus',
      detail: 'Départ le 8 janvier',
      bouton: { texte: 'Je m’inscris', fait: 'inscrire' },
    };
    expect(dit('2027-01-02', { podium })).toEqual(offre);
    expect(dit('2027-01-02', { moi, accueil: true })).toEqual(offre);
    expect(dit('2027-01-23', { moi })?.titre).toBe('Le défi lecture du mois');
  });

  it('then the results, until they were seen, then the day it begins', () => {
    const inscrit = { ...moi, inscrit: true };
    expect(dit('2027-01-02', { moi: inscrit, podium })?.titre).toBe('Le podium de décembre');
    expect(dit('2027-01-02', { moi: inscrit })).toEqual({
      titre: 'Vous participez au défi',
      detail: 'Départ le 8 janvier',
    });
    expect(dit('2027-01-02', { moi: { ...inscrit, pseudo: null } })?.bouton?.texte).toBe('Choisir');
  });

  it('follows the days of the reader', () => {
    const lit = { ...moi, inscrit: true, points: 150, rang: 2, joursLus: 3, minutesAujourdhui: 8 };
    expect(dit('2027-01-12', { moi: lit })).toEqual({
      titre: 'Défi lecture : 3 jours sur 10',
      detail: 'Encore 7 min aujourd’hui',
    });
    expect(dit('2027-01-12', { moi: { ...lit, minutesAujourdhui: 15 } })?.detail).toBe(
      '150 points · 2e',
    );
    expect(
      dit('2027-01-20', { moi: { ...lit, joursLus: 10, minutesAujourdhui: 20 } })?.detail,
    ).toBe('Votre mois de Lis et Lead Plus est gagné');
  });

  it('leaves the readers of the guided month alone when there is no month to win', () => {
    expect(dit('2027-02-10', { moi, accueil: true })).toBeNull();
  });
});

describe('Compteur', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the real number, from the first one on', () => {
    const { container, rerender } = render(<Compteur nombre={0} />);
    expect(container.firstChild).toBeNull();
    act(() => rerender(<Compteur nombre={1} />));
    expect(screen.getByRole('status').textContent).toBe('1 participant');
    act(() => rerender(<Compteur nombre={12} />));
    expect(screen.getByRole('status').textContent).toBe('12 participants');
    expect(container.querySelector('.cp__n')!.textContent).toBe('12');
  });
});
