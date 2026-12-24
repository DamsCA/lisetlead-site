// After the signature: checks the pack as the app will, then writes dist-ecrans/<plateforme>.json,
// what the app reads first.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { APPLI, controler } from './commun.mjs';

const dossier = join(APPLI, 'dist-ecrans');
const nom = readdirSync(dossier).find((n) => n.endsWith('.zip'));
const [, plateforme, version] = /^(ios|android)-(\d+)\.zip$/.exec(nom);
const octets = readFileSync(join(dossier, nom));
const annonce = {
  version: Number(version),
  taille: octets.length,
  signature: readFileSync(join(dossier, `${nom}.sig`), 'utf8').trim(),
};
const { socle } = controler(octets, annonce);
writeFileSync(join(dossier, `${plateforme}.json`), JSON.stringify(annonce));
writeFileSync(join(dossier, 'socle.txt'), String(socle));
console.log(`${nom} : contrôlé, socle ${socle}`);
