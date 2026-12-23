// The requests to record for the guided month, in the order to make them: Claire
// first, then Mathieu, session after session. Sent from the owner's signed-in page
// (as scripts/voix-livres/pregenerer.mjs --lister), one at a time.
//   node scripts/mois/textes.mjs <book.epub> <requests.json> [first day] [last day]
import { writeFileSync } from 'node:fs';
import { corpsDe, seancesDe } from './outils.mjs';

const [epub, sortie, premier = 1, dernier = 30] = process.argv.slice(2);
const { VOIX_MOIS, seances } = await seancesDe(epub);
const demandes = [];
for (const [voix, { id }] of Object.entries(VOIX_MOIS)) {
  for (const s of seances) {
    if (s.jour < Number(premier) || s.jour > Number(dernier)) continue;
    s.unites.forEach((u, unite) => demandes.push({ voix, jour: s.jour, unite, corps: corpsDe(u.dit, id) }));
  }
}
writeFileSync(sortie, JSON.stringify(demandes));
const longueurs = seances.flatMap((s) => s.unites.map((u) => u.dit.length));
console.log(`${demandes.length} requests, ${longueurs.length} per voice, ${Math.min(...longueurs)} to ${Math.max(...longueurs)} characters`);
for (const s of seances) console.log(s.jour, s.unites.length, s.unites.reduce((n, u) => n + u.dit.length, 0), s.titre);
process.exit(0);
