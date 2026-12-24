// After liste.mjs: dist-ecrans/<plateforme>-<version>.zip, the files that at least one app in
// the stores does not have. To be signed next (tauri signer), then annonce.mjs.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { zipSync } from 'fflate';
import { APPLI, bases, LISTE, OUT } from './commun.mjs';

const liste = JSON.parse(readFileSync(join(OUT, LISTE), 'utf8'));
const apps = bases(liste);
if (!apps.length) throw new Error(`aucune appli ${liste.plateforme} pour le socle ${liste.socle}`);
const neufs = Object.keys(liste.fichiers).filter((nom) =>
  apps.some((app) => app.fichiers[nom] !== liste.fichiers[nom]),
);
const DEJA_SERRES = new Set(['.png', '.jpg', '.jpeg', '.webp', '.woff2', '.mp3', '.m4a', '.zip']);
const contenu = Object.fromEntries(
  [`/${LISTE}`, ...neufs].map((nom) => [
    nom.slice(1),
    [readFileSync(join(OUT, nom)), { level: DEJA_SERRES.has(extname(nom)) ? 0 : 9 }],
  ]),
);
const paquet = zipSync(contenu, { mtime: '2026-01-01' });
const dossier = join(APPLI, 'dist-ecrans');
rmSync(dossier, { recursive: true, force: true });
mkdirSync(dossier);
const nom = `${liste.plateforme}-${liste.version}.zip`;
writeFileSync(join(dossier, nom), paquet);
console.log(
  `${nom} : ${neufs.length} fichiers sur ${Object.keys(liste.fichiers).length}, ${(paquet.length / 1e6).toFixed(1)} Mo (applis : ${apps.map((a) => a.nom).join(', ')})`,
);
for (const grand of neufs
  .map((n) => [readFileSync(join(OUT, n)).length, n])
  .sort((a, b) => b[0] - a[0])
  .slice(0, 8)) {
  console.log(`  ${(grand[0] / 1e6).toFixed(2)} Mo ${grand[1]}`);
}
