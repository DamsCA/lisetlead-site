// Our own French for a book we give in English, put in the private bucket where
// the site reads it (api/fishaudio/traduction): « It Works » is read by every
// reader in « Ça marche »'s words (owner's decision, 2 Dec 2026: « fais celui qui
// me coûte le moins cher »). No AI translation per reader, one French text for
// all, so its audio in Claire and Mathieu is made once and shared.
//
//   node scripts/voix-livres/publier-traduction.mjs cadeaux/it-works cadeaux/ca-marche
//   node scripts/voix-livres/publier-traduction.mjs --essai cadeaux/it-works cadeaux/ca-marche
//
// The two books are matched section by section (same file name in both) and,
// inside a section, paragraph by paragraph, the way the reader's translator
// walks the page (utils/walk.ts). A section whose paragraphs do not line up
// (title page, closing links) is left out: the reader's translator does it.
// Only the chapters (files named 0N-…) are taken, as checked on 1 Dec 2026.
// The text never enters this repository, which is public.
import path from 'node:path';
import { loadChunker, r2Get, r2PutText, readEpub } from './outils.mjs';

const args = process.argv.slice(2);
const essai = args.includes('--essai');
const [source, french] = args.filter((a) => !a.startsWith('--'));
const PLACE = /^(cadeaux|catalogue)\/[a-z0-9-]+$/;
if (!PLACE.test(source ?? '') || !PLACE.test(french ?? '')) {
  console.error(
    'Usage: node scripts/voix-livres/publier-traduction.mjs [--essai] cadeaux/<livre anglais> cadeaux/<sa traduction>',
  );
  process.exit(1);
}

const { hash } = JSON.parse(r2Get(`${source}.json`).toString('utf8'));
if (!/^[a-f0-9]{32}$/.test(hash ?? '')) {
  console.error(`${source}.json : empreinte introuvable`);
  process.exit(1);
}
const en = readEpub(r2Get(`${source}.epub`));
const fr = readEpub(r2Get(`${french}.epub`));
const chunker = await loadChunker();
const { walkTextNodes, blockSourceText } = await chunker.load('/src/utils/walk.ts');
const SKIP = ['pre', 'code', 'math'];
const shape = (els) => els.map((e) => `${e.tagName}.${e.className || ''}`).join(',');

const pairs = [];
const left = [];
for (const section of en.spine) {
  const name = path.posix.basename(section.href);
  const match = fr.spine.find((s) => path.posix.basename(s.href) === name);
  if (!match || !/^0\d-/.test(name)) {
    left.push(name);
    continue;
  }
  const enEls = walkTextNodes(chunker.parse(section.content, section.mediaType).body, SKIP);
  const frEls = walkTextNodes(chunker.parse(match.content, match.mediaType).body, SKIP);
  if (enEls.length !== frEls.length || shape(enEls) !== shape(frEls)) {
    left.push(`${name} (paragraphes différents)`);
    continue;
  }
  let n = 0;
  enEls.forEach((el, i) => {
    const text = blockSourceText(el);
    const translation = frEls[i].textContent ?? '';
    if (!text.trim() || !translation.trim() || text === translation) return;
    pairs.push([text, translation]);
    n++;
  });
  console.log(`${name} : ${n} paragraphes`);
}
await chunker.close();

const key = `traductions/${hash}.json`;
if (pairs.length === 0) {
  console.error('Aucun paragraphe aligné : rien envoyé');
  process.exit(1);
}
if (!essai) r2PutText(key, JSON.stringify({ lang: 'fr', pairs }), 'application/json');
console.log(
  `${key} : ${pairs.length} paragraphes${essai ? ' (essai, rien envoyé)' : ', envoyé'} ; laissés au traducteur : ${left.join(', ') || 'aucun'}`,
);
