// Puts the first session of the guided month in the app: its text, the only part of
// the book this repository holds (offered to everybody), and its two voices, taken
// from the site's shared memory once they are recorded (textes.mjs, then the
// owner's signed-in page). Made lighter: mono, 64 kbit/s.
//   node scripts/mois/premiere.mjs <book.epub> <folder for the recordings> [ffmpeg]
// The folder keeps what was fetched, under the name the shared memory gives it.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { APP_DIR, loadChunker, r2Get } from '../voix-livres/outils.mjs';
import { corpsDe, seancesDe } from './outils.mjs';

const [epub, dossier, ffmpeg = 'ffmpeg'] = process.argv.slice(2);
const { MOIS, VOIX_MOIS, seances } = await seancesDe(epub);
const { blocs, unites } = seances[0];
const app = await loadChunker();
const { parseFishTimestampStream } = await app.load('/src/services/tts/fishTimestamps.ts');
const { compterMots } = await app.load('/src/libs/ouiread/mois/texte.ts');

const sortie = path.join(APP_DIR, 'public', 'mois', MOIS.id);
mkdirSync(sortie, { recursive: true });
mkdirSync(dossier, { recursive: true });
const voix = {};
let octets = 0;
for (const [nom, { id }] of Object.entries(VOIX_MOIS)) {
  voix[nom] = [];
  for (const [i, unite] of unites.entries()) {
    const cle = createHash('sha256').update(corpsDe(unite.dit, id)).digest('hex');
    const garde = path.join(dossier, cle);
    if (!existsSync(garde)) writeFileSync(garde, r2Get(`voix/s2.1-pro-free/timed/${cle}`));
    const { audio, words } = parseFishTimestampStream(readFileSync(garde, 'utf8'));
    const brut = `${garde}.mp3`;
    writeFileSync(brut, audio);
    const fichier = path.join(sortie, `${nom}-${i + 1}.mp3`);
    const args = ['-map_metadata', '-1', '-ac', '1', '-b:a', '64k', '-compression_level', '0'];
    execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', brut, ...args, fichier]);
    const taille = statSync(fichier).size;
    octets += taille;
    voix[nom].push({ duree: Math.round((taille / 8000) * 100) / 100, mots: compterMots(words) });
  }
}
writeFileSync(path.join(sortie, 'seance-1.json'), JSON.stringify({ blocs, voix }));
await app.close();
for (const [nom, clips] of Object.entries(voix)) {
  const s = clips.reduce((n, c) => n + c.duree, 0);
  console.log(nom, `${clips.length} clips`, `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);
}
console.log(`${(octets / 1e6).toFixed(1)} MB`);
process.exit(0);
