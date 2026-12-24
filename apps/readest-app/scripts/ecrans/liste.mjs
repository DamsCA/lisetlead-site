// After `next build` for a store app: writes out/ecrans.json, the list of its screens. The app
// is built with it (lisetlead.conf.json), and so are the packs that renew them.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { APPLI, empreinte, fichiersDe, LISTE, OUT, socle } from './commun.mjs';

const boutique = /^NEXT_PUBLIC_DIST_CHANNEL=(\w+)$/m.exec(
  readFileSync(join(APPLI, '.env.local'), 'utf8'),
)?.[1];
const plateforme = { appstore: 'ios', playstore: 'android' }[boutique];
if (!plateforme) throw new Error(`pas une appli des boutiques : ${boutique}`);

/** The hashes of the scripts written in a page: its security policy lets no other one run. */
const scriptsDe = (html) => {
  const { document } = new JSDOM(html).window;
  return [...document.querySelectorAll('script')]
    .map((script) => script.textContent)
    .filter(Boolean)
    .map((code) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
};

const fichiers = {};
const scripts = {};
for (const nom of fichiersDe(OUT)) {
  if (nom === `/${LISTE}`) continue;
  const octets = readFileSync(join(OUT, nom));
  fichiers[nom] = empreinte(octets);
  if (nom.endsWith('.html')) {
    const uniques = [...new Set(scriptsDe(octets.toString('utf8')))];
    if (uniques.length) scripts[nom] = uniques;
  }
}

// The minute, to tell which screens are newer: 2612240530 for 24 Dec 2026, 05:30 UTC.
const version = Number(new Date().toISOString().replace(/\D/g, '').slice(2, 12));
const liste = { version, socle: socle(), plateforme, fichiers, scripts };
writeFileSync(join(OUT, LISTE), JSON.stringify(liste));
console.log(
  `écrans ${plateforme} ${version}, socle ${liste.socle} : ${Object.keys(fichiers).length} fichiers, ${Object.keys(scripts).length} pages à scripts`,
);
