// Makes a book « ours » for the premium voices: puts its text next to it in the
// private bucket, where the server reads it (libs/ouiread/livresVoix.ts). From
// then on, every reader hears it in Claire and Mathieu from the shared memory,
// free (owner's decision, 1 Dec 2026). The text never enters this repository,
// which is public.
//
//   node scripts/voix-livres/publier-textes.mjs cadeaux/it-works cadeaux/guide-formule
//   node scripts/voix-livres/publier-textes.mjs catalogue/le-fonceur
//   node scripts/voix-livres/publier-textes.mjs --essai cadeaux/ca-marche   (nothing sent)
//
// Each argument is the book's place in R2 without its extension: <place>.epub
// is read, <place>.txt is written. For a book given at sign-up, its
// <place>.json (written by its publier-cadeau.mjs) holds the fingerprint the
// reader's app knows it by; for the library, public/catalogue/liste.json does.
// Run again after each new making of the book. The server sees a new text
// within ten minutes.
import { epubText, r2Get, r2PutText, readEpub } from './outils.mjs';

const args = process.argv.slice(2);
const essai = args.includes('--essai');
const places = args.filter((a) => !a.startsWith('--'));
if (places.length === 0) {
  console.error('Usage: node scripts/voix-livres/publier-textes.mjs [--essai] cadeaux/<nom> ...');
  process.exit(1);
}

for (const place of places) {
  if (!/^(cadeaux|catalogue)\/[a-z0-9-]+$/.test(place)) {
    console.error(`${place} : attendu cadeaux/<nom> ou catalogue/<id>`);
    process.exitCode = 1;
    continue;
  }
  const book = readEpub(r2Get(`${place}.epub`));
  const text = epubText(book);
  if (!essai) r2PutText(`${place}.txt`, text);
  console.log(
    `${place}.txt : ${book.spine.length} sections, ${text.length} caractères${essai ? ' (essai, rien envoyé)' : ', envoyé'}`,
  );
}
