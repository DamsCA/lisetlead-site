import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import * as moduleLivre from '@/app/bibliotheque/[livre]/page';
import LivrePage, { generateMetadata, generateStaticParams } from '@/app/bibliotheque/[livre]/page';
import BibliothequePage from '@/app/bibliotheque/page';
import { metadata as metadataLibrary } from '@/app/library/layout';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { CATALOGUE } from '@/libs/ouiread/catalogue';
import {
  chapitresDe,
  dureeDeLecture,
  lectureDe,
  livreParId,
  suggestionsDe,
} from '@/libs/ouiread/pageLivre';
import { estPageDeTexte } from '@/utils/pagesDeTexte';

// One page per book of the library (owner's go, 5 Dec 2026: « Oui, crée-les »).
// Google had crawled the 28 « Lire ce livre » links (/library?livre=<id>) and kept
// none: the same app page each time. Each book now has a page of its own, drawn on
// the server, without a price.

const params = (livre: string) => ({ params: Promise.resolve({ livre }) });
const page = async (livre: string) => renderToStaticMarkup(await LivrePage(params(livre)));

describe('page de chaque livre de la bibliothèque', () => {
  it('existe pour chacun des livres, et pour eux seuls', () => {
    expect(generateStaticParams().map((p) => p.livre)).toEqual(CATALOGUE.map((l) => l.id));
    expect(CATALOGUE.length).toBe(28);
  });

  it('ne passe pas en dynamicParams = false (404 en ligne sans cache)', () => {
    // Without an incremental cache (open-next.config.ts), Next.js answers 404 for
    // every page of a `fallback: false` route: the 28 pages did on 5 Dec 2026.
    expect((moduleLivre as Record<string, unknown>)['dynamicParams']).not.toBe(false);
  });

  it('dit tout du livre, mène à la liseuse, sans prix', async () => {
    for (const l of CATALOGUE) {
      const html = await page(l.id);
      expect(html).toContain(`<h1 class="mt-3 font-serif`);
      expect(html).toContain(`>${l.title}</h1>`);
      expect(html).toContain(l.author);
      expect(html).toContain(`<i lang="en">${l.original.replace(/'/g, '&#x27;')}</i>`);
      expect(html).toContain(`href="/library?livre=${l.id}"`);
      // No price (owner's rule of 26 Nov 2026); « Le prix de la maîtrise » is a chapter.
      expect(html).not.toMatch(/€|\/\s*mois|\/\s*an\b|Readest/i);
      for (const s of [...suggestionsDe(l).memeAuteur, ...suggestionsDe(l).autres]) {
        expect(html).toContain(`href="/bibliotheque/${s.id}"`);
      }
    }
  });

  it("garde l'étiquette « Conseillé par » dans le cadre du livre", () => {
    // w-max kept it on one line whatever the room: it stuck out of the card on a
    // 360 px phone (23 Dec 2026). It has to be free to wrap.
    const html = renderToStaticMarkup(<BibliothequePage />);
    const etiquettes = html.match(/<p class="[^"]*">Conseillé par Kevin Trudeau<\/p>/g) ?? [];
    expect(etiquettes.length).toBe(CATALOGUE.filter((l) => l.kevin).length);
    expect(etiquettes.length).toBeGreaterThan(0);
    for (const e of etiquettes) expect(e).not.toMatch(/w-max|whitespace-nowrap/);
  });

  it('a son titre, sa description et son adresse pour les moteurs', async () => {
    const meta = await generateMetadata(params('le-fonceur'));
    expect(meta.title).toEqual({
      absolute: 'Le Fonceur, de Peter B. Kyne, en français — Lis et Lead',
    });
    expect(meta.description).toMatch(/^Le Fonceur \(« The Go-Getter »\), de Peter B\. Kyne/);
    expect(meta.alternates?.canonical).toBe('/bibliotheque/le-fonceur');
    expect(await generateMetadata(params('inconnu'))).toEqual({});
  });

  it('décrit le livre pour les moteurs (Book, fil d’Ariane, questions)', async () => {
    const html = await page('la-science-de-l-enrichissement');
    const json = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1] ?? '';
    const donnees = JSON.parse(json.replace(/&quot;/g, '"'));
    const [livre, fil, questions] = donnees['@graph'];
    expect(livre['@type']).toBe('Book');
    expect(livre.translationOfWork).toMatchObject({
      name: 'The Science of Getting Rich',
      datePublished: '1910',
    });
    expect(fil['@type']).toBe('BreadcrumbList');
    expect(questions['@type']).toBe('FAQPage');
  });

  it('montre les chapitres quand le livre en a au moins trois qui ont un titre', async () => {
    const science = await page('la-science-de-l-enrichissement');
    expect(science).toContain('Au fil des chapitres');
    expect(science).toContain('Le droit d’être riche');
    // Le Fonceur n'a que « I » à « V » : pas de chapitres sur sa page.
    expect(chapitresDe('le-fonceur')).toEqual([]);
    expect(await page('le-fonceur')).not.toContain('Au fil des chapitres');
  });

  it('ne montre aucun reste de traduction ni chapitre écarté', () => {
    const tous = CATALOGUE.flatMap((l) => chapitresDe(l.id)).join('\n');
    expect(tous).not.toMatch(/ANGLAIS|FRANÇAIS|\bI AM\b|santé|^Chapitre\b/m);
  });

  it('donne une durée de lecture arrondie', () => {
    expect(dureeDeLecture(2160)).toBe('10 min');
    expect(dureeDeLecture(12183)).toBe('55 min');
    expect(dureeDeLecture(13500)).toBe('1 h');
    expect(dureeDeLecture(23309)).toBe('1 h 45');
    expect(dureeDeLecture(126416)).toBe('9 h 15');
    expect(lectureDe('inconnu')).toBeNull();
  });

  it('propose d’abord les livres du même auteur, jamais le livre lui-même', () => {
    const marden = livreParId('une-volonte-de-fer')!;
    const { memeAuteur, autres } = suggestionsDe(marden);
    expect(memeAuteur.length).toBeGreaterThan(0);
    expect(memeAuteur.every((x) => x.author === marden.author && x.id !== marden.id)).toBe(true);
    expect(autres).toHaveLength(4);
    expect(autres.every((x) => x.author !== marden.author)).toBe(true);
  });

  it('refuse un livre inconnu', async () => {
    await expect(LivrePage(params('inconnu'))).rejects.toThrow();
  });
});

describe('ce qui relie les pages de livre au reste du site', () => {
  it('la bibliothèque mène à la page de chaque livre', () => {
    const html = renderToStaticMarkup(<BibliothequePage />);
    for (const l of CATALOGUE) {
      expect(html).toContain(`href="/bibliotheque/${l.id}"`);
      expect(html).toContain(`href="/library?livre=${l.id}"`);
    }
    expect(html).toContain('https://lisetlead.com/bibliotheque/le-fonceur');
  });

  it('le plan du site donne les 28 pages de livre', () => {
    const adresses = sitemap().map((e) => e.url);
    for (const l of CATALOGUE)
      expect(adresses).toContain(`https://lisetlead.com/bibliotheque/${l.id}`);
    expect(adresses).toContain('https://lisetlead.com/bibliotheque');
  });

  it('robots.txt laisse les pages de livre ouvertes', () => {
    const regle = [robots().rules].flat()[0]!;
    expect([regle.disallow].flat().some((d) => d && '/bibliotheque/le-fonceur'.startsWith(d))).toBe(
      false,
    );
  });

  it('la bibliothèque de l’appli sort des résultats, sans fermer ses liens', () => {
    expect(metadataLibrary.robots).toEqual({ index: false, follow: true });
  });

  it('les pages de livre sont dessinées sur le serveur, comme la bibliothèque', () => {
    expect(estPageDeTexte('/bibliotheque/le-fonceur')).toBe(true);
    expect(estPageDeTexte('/bibliotheque/le-fonceur/')).toBe(true);
    expect(estPageDeTexte('/bibliotheque')).toBe(true);
    expect(estPageDeTexte('/library')).toBe(false);
    expect(estPageDeTexte('/')).toBe(false);
    expect(estPageDeTexte(null)).toBe(false);
  });
});
