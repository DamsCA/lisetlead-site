import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The two French pages around the book are static files: nothing else ties their
// counters to the list the API accepts, and an unknown name is dropped in silence.

const lire = (chemin: string) => readFileSync(chemin, 'utf8');
const pages = ['public/en-francais.html', 'public/en-francais/commande.html'];
const route = lire('src/app/api/stats/evenement/route.ts');
const stats = lire('src/app/stats/page.tsx');

describe('French book pages', () => {
  for (const page of pages) {
    const html = lire(page);
    const noms = [
      ...[...html.matchAll(/data-mesure="(\w+)"/g)].map((m) => m[1]!),
      ...[...html.matchAll(/mesurer\('(\w+)'\)/g)].map((m) => m[1]!),
    ];

    it(`${page}: every counter is accepted and has a name in /stats`, () => {
      expect(noms.length).toBeGreaterThan(1);
      for (const nom of noms) {
        expect(route).toContain(`'${nom}'`);
        expect(stats).toContain(`${nom}:`);
      }
    });

    it(`${page}: stays out of search engines`, () => {
      expect(html).toContain('<meta name="robots" content="noindex">');
    });
  }

  it('the guide ends on the page about the book, which greets its readers', () => {
    const guide = lire('public/guide.html');
    expect(guide).toContain('data-mesure="guide_suite" href="/en-francais?de=guide"');
    expect(guide).not.toContain('freeyourwish');
    expect(route).toContain("'guide_suite'");
    expect(stats).toContain('guide_suite:');
    expect(lire(pages[0]!)).toContain('class="par-guide"');
  });

  it('every order button carries the same address', () => {
    const liens = [...lire(pages[0]!).matchAll(/href="(https:\/\/getyourwishbook[^"]+)"/g)];
    expect(liens.length).toBe(4);
    for (const [, lien] of liens) expect(lien).toContain('/order?ref=dv8x7b&amp;');
  });
});
