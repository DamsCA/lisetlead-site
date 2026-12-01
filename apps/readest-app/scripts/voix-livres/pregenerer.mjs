// Makes our books' audio once, ahead of the readers (owner's decision, 1 Dec
// 2026: « avoir l'audio complet… ils utilisent tous le même audio… une voix de
// femme, une voix d'homme »): every sentence of the book, in Claire and in
// Mathieu, asked from the site exactly as a reader's voice asks for it, so that
// the site's shared memory (R2, voix/) then serves every reader.
//
// Same sentences as the reader: sectionChunks (src/services/tts/bookChunks.ts,
// held against the real controller and client by
// src/__tests__/services/book-chunks.test.ts). Same request: POST
// /api/fishaudio/tts?timestamps=1 with { text, reference_id, format, mp3_bitrate },
// the server keying its memory on that body.
//
// Gently: Fish Audio takes 5 requests at once for the whole account, the
// readers' included. One request at a time by default (two at most), a pause
// after each, a longer wait when the site says the voice is busy. Stops on
// anything that is not the voice being busy. Resumes where it stopped: what is
// done is kept in --etat (outside the repository).
//
// Run from apps/readest-app:
//   node scripts/voix-livres/pregenerer.mjs --essai
//       counts the sentences and characters, per book and voice; sends nothing
//   LISETLEAD_TOKEN=... node scripts/voix-livres/pregenerer.mjs --livres ca-marche --voix claire --section 01-note
//       one short chapter, in Claire
//   LISETLEAD_TOKEN=... node scripts/voix-livres/pregenerer.mjs
//       everything (books given at sign-up, both voices)
//
// LISETLEAD_TOKEN: the access token of a Lis et Lead account, never printed. On
// lisetlead.com, signed in, the browser console gives it: localStorage.getItem('token').
// It lasts about an hour; when it runs out the script stops, and run again
// with a fresh one, it goes on. Use an account marked voice_unlimited (the
// owner's): any other account works too, but a new sentence counts against its
// monthly bound for our books (150,000 characters, api/fishaudio/tts).
//
// Options:
//   --livres ca-marche,guide-formule   books (cadeaux/<name>, or catalogue/<id>);
//                                      default: the books given at sign-up whose
//                                      sentences are the same for every reader
//   --voix claire,mathieu              default: both
//   --section <text>                   only the sections whose file name contains it
//   --simultanees 1                    requests at once (1 or 2)
//   --pause 1500                       milliseconds after each request
//   --site https://lisetlead.com
//   --etat <file>                      default: ~/.lisetlead-voix-livres/etat.json
//   --lister <file.json>               writes the requests ({ voice, text }) and
//                                      sends nothing: for a run from the owner's
//                                      signed-in page, where the token never leaves
//                                      the browser (1 Dec 2026)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { epubText, loadChunker, r2Get, readEpub } from './outils.mjs';

// « It Works » is English: its French is each reader's own translation (AI or
// standard), never the same twice, so it cannot be made ahead. Ask for it by
// name to count it anyway.
const DEFAULT_BOOKS = ['cadeaux/ca-marche', 'cadeaux/guide-formule'];

const options = (() => {
  const out = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const name = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[name] = true;
    else out[name] = argv[++i];
  }
  return out;
})();

const essai = !!options['essai'];
const books = (options['livres'] ? String(options['livres']).split(',') : DEFAULT_BOOKS).map(
  (b) => (b.includes('/') ? b : `cadeaux/${b}`),
);
const voiceNames = options['voix'] ? String(options['voix']).split(',') : ['claire', 'mathieu'];
const section = options['section'] ? String(options['section']) : '';
const simultaneous = Math.min(2, Math.max(1, Number(options['simultanees'] ?? 1) || 1));
const pauseMs = Math.max(500, Number(options['pause'] ?? 1500) || 1500);
const site = String(options['site'] ?? 'https://lisetlead.com').replace(/\/+$/, '');
const statePath = String(
  options['etat'] ?? path.join(os.homedir(), '.lisetlead-voix-livres', 'etat.json'),
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const minutes = (ms) => `${Math.max(1, Math.round(ms / 60000))} min`;
const keyOf = (voiceId, text) =>
  `${voiceId}:${createHash('sha256').update(text, 'utf8').digest('hex')}`;

const chunker = await loadChunker();
const { CLAIRE_VOICE_ID, MATHIEU_VOICE_ID } = chunker.voices;
const VOICES = { claire: CLAIRE_VOICE_ID, mathieu: MATHIEU_VOICE_ID };
for (const v of voiceNames) {
  if (!VOICES[v]) {
    console.error(`Voix inconnue : ${v} (claire ou mathieu)`);
    process.exit(1);
  }
}
// Same as libs/ouiread/livresVoix.ts: letters and digits only, without accents.
const squeeze = (s) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');

// Every sentence of each book, in reading order, as the reader's voice asks for it.
const plan = [];
for (const place of books) {
  const book = readEpub(r2Get(`${place}.epub`));
  const ours = squeeze(epubText(book));
  const sentences = [];
  let otherLanguage = 0;
  let notOurs = 0;
  for (const { href, mediaType, content } of book.spine) {
    if (section && !href.includes(section)) continue;
    const doc = chunker.parse(content, mediaType);
    for (const chunk of chunker.sectionChunks(doc, { primaryLang: book.lang })) {
      // Claire and Mathieu read French: a sentence in another language goes to
      // that language's voice (FishAudioTTSClient.getVoiceIdFromLang).
      if (!chunker.isSameLang(chunk.language, 'fr')) {
        otherLanguage++;
        continue;
      }
      // The server's own test (livresVoix.ts): a sentence it would not take for ours.
      if (!ours.includes(squeeze(chunk.text))) notOurs++;
      sentences.push(chunk.text);
    }
  }
  const unique = [...new Set(sentences)];
  plan.push({ place, lang: book.lang, unique, otherLanguage, notOurs, sections: book.spine.length });
}

const chars = (list) => list.reduce((n, t) => n + t.length, 0);
console.log(`Site : ${site} · voix : ${voiceNames.join(', ')}${section ? ` · section « ${section} »` : ''}`);
for (const p of plan) {
  console.log(
    `${p.place} (${p.lang}) : ${p.unique.length} phrases, ${chars(p.unique)} caractères par voix` +
      ` → ${p.unique.length * voiceNames.length} demandes, ${chars(p.unique) * voiceNames.length} caractères` +
      (p.otherLanguage ? ` · ${p.otherLanguage} phrases dans une autre langue, laissées` : '') +
      (p.notOurs ? ` · ATTENTION ${p.notOurs} phrases que le serveur ne prendrait pas pour les nôtres` : ''),
  );
}
const total = plan.reduce((n, p) => n + p.unique.length, 0) * voiceNames.length;
const totalChars = plan.reduce((n, p) => n + chars(p.unique), 0) * voiceNames.length;
console.log(`Total : ${total} demandes, ${totalChars} caractères.`);
await chunker.close();
if (essai) process.exit(0);
if (options['lister']) {
  const list = plan.flatMap((p) =>
    voiceNames.flatMap((v) => p.unique.map((text) => ({ voice: VOICES[v], text }))),
  );
  writeFileSync(String(options['lister']), JSON.stringify(list));
  console.log(`${list.length} demandes écrites dans ${options['lister']}`);
  process.exit(0);
}

const token = process.env['LISETLEAD_TOKEN'] || '';
if (!token) {
  console.error('LISETLEAD_TOKEN manque (voir en tête de ce fichier). Rien envoyé.');
  process.exit(1);
}

const state = existsSync(statePath)
  ? JSON.parse(readFileSync(statePath, 'utf8'))
  : { done: {} };
const save = () => {
  mkdirSync(path.dirname(statePath), { recursive: true });
  writeFileSync(`${statePath}.tmp`, JSON.stringify(state));
  renameSync(`${statePath}.tmp`, statePath);
};

class Stop extends Error {}

// One sentence, as a reader's voice asks for it. 'hit': already in the shared
// memory; 'miss': made now, and kept there for everyone.
const ask = async (voiceId, text) => {
  const body = JSON.stringify({ text, reference_id: voiceId, format: 'mp3', mp3_bitrate: 128 });
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(`${site}/api/fishaudio/tts?timestamps=1`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body,
      });
    } catch (err) {
      res = { status: 0, statusText: String(err?.message || err) };
    }
    if (res.status === 200) {
      await res.arrayBuffer();
      return res.headers.get('X-Voice-Cache') === 'hit' ? 'hit' : 'miss';
    }
    const detail = res.text ? (await res.text().catch(() => '')).slice(0, 160) : res.statusText;
    if (res.status === 401) throw new Stop('jeton expiré ou refusé : un nouveau LISETLEAD_TOKEN, puis relancer (on reprend où on en était)');
    if (res.status === 402) throw new Stop(`phrase pas reconnue comme la nôtre (texte absent de R2, ou serveur pas encore à jour) : ${detail}`);
    if (res.status === 429) throw new Stop(`borne mensuelle du compte atteinte pour nos livres : prendre un compte voice_unlimited (${detail})`);
    if (res.status === 400 || res.status === 413) return `refusée (${res.status})`;
    // 503 (the voice busy: 5 requests at once for the whole account), 5xx, network.
    const waits = [10_000, 30_000, 90_000, 180_000];
    if (attempt >= waits.length) throw new Stop(`le site ne répond pas (${res.status}) : ${detail}`);
    console.log(`  … ${res.status || 'réseau'}, nouvel essai dans ${waits[attempt] / 1000} s`);
    await sleep(waits[attempt]);
  }
};

const startedAt = Date.now();
let doneCount = 0;
let doneChars = 0;
let lastReport = 0;
const counts = { hit: 0, miss: 0, skipped: 0, refused: 0 };

try {
  for (const p of plan) {
    for (const voiceName of voiceNames) {
      const voiceId = VOICES[voiceName];
      const queue = p.unique.filter((t) => {
        if (state.done[keyOf(voiceId, t)]) {
          counts.skipped++;
          return false;
        }
        return true;
      });
      const todoChars = chars(queue);
      let laneDone = 0;
      let laneChars = 0;
      console.log(`${p.place} · ${voiceName} : ${queue.length} à demander (${p.unique.length - queue.length} déjà faites)`);
      const worker = async () => {
        while (queue.length) {
          const text = queue.shift();
          const result = await ask(voiceId, text);
          if (result === 'hit' || result === 'miss') {
            counts[result]++;
            state.done[keyOf(voiceId, text)] = result;
            save();
          } else {
            counts.refused++;
            console.log(`  ${result} : « ${text.slice(0, 60)} »`);
          }
          laneDone++;
          laneChars += text.length;
          doneCount++;
          doneChars += text.length;
          if (Date.now() - lastReport > 30_000 || queue.length === 0) {
            lastReport = Date.now();
            const rate = (Date.now() - startedAt) / Math.max(1, doneChars);
            console.log(
              `  ${p.place} · ${voiceName} : ${laneDone}/${laneDone + queue.length}, ${laneChars}/${todoChars} car.` +
                ` · déjà en mémoire ${counts.hit}, fabriquées ${counts.miss}` +
                ` · reste ~${minutes(rate * (todoChars - laneChars))}`,
            );
          }
          await sleep(pauseMs);
        }
      };
      await Promise.all(Array.from({ length: simultaneous }, worker));
    }
  }
  console.log(
    `Fini : ${doneCount} demandes, ${doneChars} caractères en ${minutes(Date.now() - startedAt)}` +
      ` · déjà en mémoire ${counts.hit}, fabriquées ${counts.miss}, déjà faites avant ${counts.skipped}` +
      (counts.refused ? `, refusées ${counts.refused}` : ''),
  );
} catch (err) {
  if (!(err instanceof Stop)) throw err;
  console.error(`Arrêt : ${err.message}`);
  console.error(`Fait : ${doneCount} demandes (état gardé dans ${statePath}).`);
  process.exitCode = 2;
}
