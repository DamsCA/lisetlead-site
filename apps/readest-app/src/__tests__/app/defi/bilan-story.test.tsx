import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mesures: string[] = [];
vi.mock('@/utils/mesure', () => ({ mesurer: (e: string) => mesures.push(e) }));
vi.mock('@/utils/access', () => ({ getAccessToken: async () => null }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));
vi.mock('@/utils/bridge', () => ({ setSystemUIVisibility: async () => ({}) }));

// Finding a button by its name is slow on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

import { type Bilan, bilanFini } from '@/app/defi/bilan';
import BilanStory from '@/app/defi/BilanStory';

const lecteur = (pseudo: string, points: number) => ({
  pseudo,
  avatar: null,
  points,
  minutes: 90,
  joursLus: 2,
  serie: 2,
  livres: 1,
});
const bilan = (livre?: string | null): Bilan => ({
  enTete: true,
  manche: {
    id: '2026-12',
    titre: 'Le défi lecture de décembre',
    debut: '2026-11-28',
    fin: '2026-12-31',
  },
  participants: 97,
  minutes: 2493,
  livres: 43,
  podium: [
    { rang: 1, ...lecteur('Un', 1106) },
    { rang: 2, ...lecteur('Deux', 674) },
    { rang: 3, ...lecteur('Trois', 234) },
  ],
  gagnants: [
    { rang: 2, pseudo: 'Deux', avatar: null },
    { rang: 3, pseudo: 'Trois', avatar: null },
    { rang: 4, pseudo: 'Quatre', avatar: null },
  ],
  lecon: { titre: 'La leçon du mois', texte: 'Janvier commence.' },
  regularite: { points: 1190, premier: 1106 },
  moi: {
    ...lecteur('Trois', 234),
    rang: 3,
    calendrier: [0, 40, 50, ...Array(31).fill(0)],
    message: { titre: 'Troisième place', texte: 'Franchement, c’est peu.' },
    prix: livre === undefined ? null : { titre: 'Un livre', auteur: 'Quelqu’un', livre },
  },
});
const ouvrir = (b: Bilan) => {
  const gestes = { onFermer: vi.fn(), onLire: vi.fn(), onLivre: vi.fn() };
  render(<BilanStory bilan={b} {...gestes} />);
  return gestes;
};
const fleche = (key: string) => fireEvent.keyDown(window, { key });
const titre = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
const glisser = (de: [number, number], a: [number, number]) => {
  const scene = document.querySelector('.lb__scene')!;
  vi.spyOn(scene, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 390 } as DOMRect);
  fireEvent.pointerDown(scene, { clientX: de[0], clientY: de[1], pointerType: 'touch' });
  fireEvent.pointerUp(scene, { clientX: a[0], clientY: a[1], pointerType: 'touch' });
};

beforeEach(() => {
  mesures.length = 0;
  localStorage.clear();
});
afterEach(cleanup);

describe('BilanStory', () => {
  it('goes from the third to the first, then to the reader’s own month and the lesson', () => {
    ouvrir(bilan());
    expect(titre()).toEqual(['Le podium de décembre']);
    const vus: string[] = [];
    for (let i = 0; i < 6; i++) {
      fleche('ArrowRight');
      vus.push(document.querySelector('.lb__corps')!.textContent!.replace(/\u00a0/g, ' '));
    }
    expect(vus[0]).toContain('Troisième place');
    expect(vus[1]).toContain('Deuxième place');
    expect(vus[2]).toContain('Première place');
    expect(vus[3]).toContain('Un livre chacun pour Deux, Trois et Quatre');
    expect(vus.join(' ')).not.toMatch(/concours|organisat/i);
    expect(vus[4]).toContain('Franchement, c’est peu.');
    expect(vus[4]).toContain('Le 30 : 50 minutes');
    expect(vus[5]).toContain('La leçon du mois');
    // Seen to the end: the ring of the bubble goes out.
    expect(mesures).toEqual(['bilan_vu', 'bilan_fini']);
    expect(bilanFini('2026-12')).toBe(true);
  });

  it('names the only winner, and does not cheer a podium without a book', () => {
    ouvrir({ ...bilan(), gagnants: [{ rang: 2, pseudo: 'Deux', avatar: null }] });
    for (let i = 0; i < 4; i++) fleche('ArrowRight');
    const podium = document.querySelector('.lb__corps')!.textContent!.replace(/\u00a0/g, ' ');
    expect(podium).toContain('Un livre pour Deux');
    expect(podium).not.toMatch(/chacun|concours/);
    fleche('ArrowRight');
    expect(document.querySelector('.lb-vous__mois img')!.getAttribute('src')).toContain('-montre.');
  });

  it('is held by the finger, turned by a tap or a slide, closed downwards', () => {
    const { onFermer } = ouvrir(bilan());
    const scene = document.querySelector('.lb__scene')!;
    fireEvent.pointerDown(scene, { clientX: 300, clientY: 400, pointerType: 'touch' });
    expect(document.querySelector('.lb--pause')).not.toBeNull();
    fireEvent.pointerCancel(scene);
    expect(document.querySelector('.lb--pause')).toBeNull();
    glisser([300, 400], [301, 401]);
    expect(document.querySelector('.lb-place')).not.toBeNull();
    glisser([40, 400], [41, 401]);
    expect(titre()).toEqual(['Le podium de décembre']);
    glisser([300, 400], [180, 410]);
    expect(document.querySelector('.lb-place')).not.toBeNull();
    glisser([200, 200], [205, 420]);
    expect(onFermer).toHaveBeenCalledOnce();
  });

  it('gives the winner their book when it is there, and says it is coming otherwise', () => {
    const arrive = ouvrir(bilan(null));
    for (let i = 0; i < 6; i++) fleche('ArrowRight');
    expect(screen.getByText(/Il arrive dans votre bibliothèque/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    expect(titre()).toEqual(['La leçon du mois']);
    fireEvent.click(screen.getByRole('button', { name: /Lire mes 15/ }));
    expect(arrive.onLire).toHaveBeenCalledOnce();
    cleanup();

    const la = ouvrir(bilan('hash-prix'));
    for (let i = 0; i < 6; i++) fleche('ArrowRight');
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir mon livre' }));
    expect(la.onLivre).toHaveBeenCalledWith('hash-prix');
  });

  it('gives the month of Plus with its end, before the book, and waits for the reader', () => {
    const b = bilan('hash');
    b.moi!.mois = { fin: '2027-03-01' };
    ouvrir(b);
    for (let i = 0; i < 6; i++) fleche('ArrowRight');
    expect(titre()).toEqual(['Votre mois de Lis et Lead Plus']);
    expect(document.querySelector('.lb__corps')!.textContent).toContain(
      'Il est ouvert jusqu’au 1er\u00a0mars\u00a0: toute la bibliothèque, la traduction IA et les voix premium.',
    );
    fireEvent.click(screen.getByText('Continuer'));
    expect(titre()).toEqual(['Votre livre']);
  });

  it('draws a screen too tall for the phone smaller, and lets it slide when that is not enough', () => {
    const corps = () => document.querySelector<HTMLElement>('.lb__corps')!;
    const zoom = () => Number(corps().style.getPropertyValue('zoom')) || 1;
    // A screen 500 px high, 18 of them empty; drawn at 0.8, it holds 607 px.
    let contenu = 400;
    const poser = (nom: 'clientHeight' | 'offsetHeight' | 'offsetTop', lire: () => number) =>
      vi.spyOn(HTMLElement.prototype, nom, 'get').mockImplementation(lire);
    const espions = [
      poser('clientHeight', () => 500 / zoom()),
      poser('offsetHeight', () => contenu),
      poser('offsetTop', () => 0),
    ];
    const ecran = (hauteur: number) => {
      contenu = hauteur;
      fleche('ArrowRight');
      const active = document.querySelector<HTMLElement>('.lb__barre--active i');
      return [
        zoom(),
        corps().classList.contains('lb__corps--long'),
        active?.style.getPropertyValue('--duree'),
      ];
    };
    ouvrir(bilan());
    expect(zoom()).toBe(1);
    expect(ecran(600)).toEqual([0.8, false, '6000ms']);
    // Twice the time to read what must be slid down.
    expect(ecran(900)).toEqual([1, true, '12000ms']);
    expect(ecran(480)).toEqual([1, false, '7000ms']);
    // The phone turned: measured again.
    contenu = 560;
    fireEvent(window, new Event('resize'));
    expect(zoom()).toBe(0.85);
    for (const e of espions) e.mockRestore();
  });

  it('closes with the cross and with Escape', () => {
    const { onFermer } = ouvrir({ ...bilan(), moi: null });
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    fleche('Escape');
    expect(onFermer).toHaveBeenCalledTimes(2);
  });
});
