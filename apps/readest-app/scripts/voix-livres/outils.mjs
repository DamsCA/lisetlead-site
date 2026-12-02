// Tools shared by the scripts of our books' shared audio (owner's decision,
// 1 Dec 2026: our books are read once for every reader, in Claire and Mathieu).
//   publier-textes.mjs : puts a book's text next to it in R2 (it becomes « ours »)
//   pregenerer.mjs     : makes its audio once, through the site, as a reader would
//
// R2 is reached through wrangler and the account it is signed in to (no key in
// this repository). Run from apps/readest-app.
import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';

export const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const BUCKET = 'ouiread-livres';

// One command line (npx is a script on Windows, so it goes through the shell);
// every argument is a bucket key or a temporary path, quoted.
const wrangler = (args) =>
  execSync(['npx', 'wrangler', ...args.map((a) => `"${a}"`), '--remote'].join(' '), {
    cwd: APP_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

/** Downloads an object of the private bucket; returns its bytes. */
export const r2Get = (key) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'voix-livres-'));
  const file = path.join(dir, path.basename(key));
  try {
    wrangler(['r2', 'object', 'get', `${BUCKET}/${key}`, '--file', file]);
    return readFileSync(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

/** Uploads text to the private bucket. */
export const r2PutText = (key, text, contentType = 'text/plain') => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'voix-livres-'));
  const file = path.join(dir, path.basename(key));
  try {
    writeFileSync(file, text, 'utf8');
    wrangler([
      'r2',
      'object',
      'put',
      `${BUCKET}/${key}`,
      '--file',
      file,
      '--content-type',
      contentType,
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

/** The book's own files and its reading order (the OPF spine), as foliate opens it. */
export const readEpub = (bytes) => {
  const files = unzipSync(new Uint8Array(bytes));
  const text = (name) => strFromU8(files[name]);
  const container = text('META-INF/container.xml');
  const opfPath = container.match(/full-path="([^"]+)"/)[1];
  const opf = text(opfPath);
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const items = new Map();
  for (const [tag] of opf.matchAll(/<item\b[^>]*>/g)) {
    const attr = (n) => tag.match(new RegExp(`\\b${n}="([^"]*)"`))?.[1];
    items.set(attr('id'), { href: decodeURI(attr('href')), mediaType: attr('media-type') });
  }
  const spine = [...opf.matchAll(/<itemref\b[^>]*\bidref="([^"]+)"/g)]
    .map(([, id]) => items.get(id))
    .filter(Boolean)
    .map(({ href, mediaType }) => ({ href, mediaType, content: text(base + href) }));
  const lang = opf.match(/<dc:language[^>]*>([^<]+)</)?.[1]?.trim() || '';
  return { files, spine, lang };
};

const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  laquo: '«',
  raquo: '»',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  mdash: '—',
  ndash: '–',
};
const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);

/**
 * The book's text, as the server reads it to recognize a sentence of ours
 * (libs/ouiread/livresVoix.ts compares letters and digits only): every page,
 * tags removed. Same as ktaffilliate/ouiread-ca-marche/publier-texte-voix.mjs,
 * which made cadeaux/ca-marche.txt.
 */
export const epubText = ({ files }) => {
  const pages = Object.keys(files)
    .filter((name) => /\.(x?html?)$/i.test(name))
    .sort();
  return pages
    .map((name) =>
      decode(
        strFromU8(files[name])
          .replace(/<head[\s\S]*?<\/head>/gi, ' ')
          .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
          .replace(/<[^>]+>/g, ' '),
      )
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .join('\n');
};

/**
 * The app's own code, loaded in Node: sectionChunks (src/services/tts/bookChunks.ts),
 * the very sentences a reader's voice asks for, on a DOM from jsdom.
 */
export const loadChunker = async () => {
  const { JSDOM } = await import('jsdom');
  const { window } = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  for (const name of [
    'window',
    'document',
    'Node',
    'NodeFilter',
    'DOMParser',
    'XMLSerializer',
    'Range',
    'Element',
    'HTMLElement',
    'DocumentFragment',
  ]) {
    if (!(name in globalThis)) globalThis[name] = name === 'window' ? window : window[name];
  }
  const { createServer } = await import('vite');
  const { default: tsconfigPaths } = await import('vite-tsconfig-paths');
  const server = await createServer({
    configFile: false,
    root: APP_DIR,
    logLevel: 'error',
    appType: 'custom',
    plugins: [tsconfigPaths()],
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  const chunks = await server.ssrLoadModule('/src/services/tts/bookChunks.ts');
  const voices = await server.ssrLoadModule('/src/services/tts/fishVoices.ts');
  const lang = await server.ssrLoadModule('/src/utils/lang.ts');
  return {
    sectionChunks: chunks.sectionChunks,
    voices,
    isSameLang: lang.isSameLang,
    parse: (content, mediaType) => new window.DOMParser().parseFromString(content, mediaType),
    // Another module of the reader, run as the reader runs it.
    load: (modulePath) => server.ssrLoadModule(modulePath),
    close: () => server.close(),
  };
};
