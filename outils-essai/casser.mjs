// A partir d'un bon paquet : le meme, casse (tous ses scripts tombent en erreur), puis le meme,
// bon. Chacun avec un numero plus recent que le precedent. Pour essai-ecrans.yml.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { unzipSync, zipSync } from 'fflate';
const [recu, sortie] = process.argv.slice(2);
fs.mkdirSync(sortie, { recursive: true });
const zip = fs.readdirSync(recu).find((f) => /^android-\d+\.zip$/.test(f));
const bon = Number(zip.match(/\d+/)[0]);
const contenu = unzipSync(fs.readFileSync(`${recu}/${zip}`));
const liste = JSON.parse(Buffer.from(contenu['ecrans.json']));
const empreinte = (o) => createHash('sha256').update(o).digest('hex').slice(0, 32);
const ecrire = (version, dedans, fichiers) => {
  dedans['ecrans.json'] = Buffer.from(JSON.stringify({ ...liste, version, fichiers }));
  fs.writeFileSync(`${sortie}/android-${version}.zip`, zipSync(dedans, { level: 6 }));
};
const panne = Buffer.from("throw new Error('ecran casse expres');");
const casse = { ...contenu }, fichiers = { ...liste.fichiers };
let n = 0;
for (const nom of Object.keys(fichiers)) if (/^\/_next\/static\/chunks\/.*\.js$/.test(nom)) { casse[nom.slice(1)] = panne; fichiers[nom] = empreinte(panne); n++; }
ecrire(bon + 1, casse, fichiers);
ecrire(bon + 2, { ...contenu }, liste.fichiers);
fs.copyFileSync(`${recu}/${zip}`, `${sortie}/${zip}`);
console.log(`bon ${bon}, casse ${bon + 1} (${n} scripts), encore ${bon + 2}`);
