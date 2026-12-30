// Sert /liens et /appli depuis le code du site (site/), comme le fera le site. ?n=<navigateur> : se faire passer pour lui.
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const ICI = dirname(fileURLToPath(import.meta.url));
const { pageAppli } = await import('./site/pageAppli.ts');
const { SONDE_PAGE } = await import('./site/sondePage.ts');
export const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iphoneTikTok: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_42.0.0 BytedanceWebview/d8a21c6',
  android: 'Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  androidTikTok: 'Mozilla/5.0 (Linux; Android 15; SM-S928B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 musical_ly_2024709030 AppName/musical_ly ByteLocale/fr',
};
const TYPES = { webp: 'image/webp', png: 'image/png', woff2: 'font/woff2', ico: 'image/x-icon' };
export const compteurs = [];
export const servir = (port) => new Promise((ok) => {
  http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'); const p = u.pathname.slice(1);
    if (p === 'liens' || p === 'appli') {
      const n = UA[u.searchParams.get('n')];
      let page = pageAppli({ page: p, navigateur: n || q.headers['user-agent'] || '', maintenant: Date.parse(u.searchParams.get('t') || '') || Date.now(), sonde: SONDE_PAGE });
      if (n) page = page.replace('<script>', `<script>Object.defineProperty(navigator,'userAgent',{get:function(){return ${JSON.stringify(n)}}});</script><script>`);
      r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return r.end(page);
    }
    if (p.startsWith('api/stats')) { let d = ''; q.on('data', (c) => (d += c)); q.on('end', () => { try { const o = JSON.parse(d); compteurs.push({ e: o.e, p: o.p, t: Date.now() }); console.log('compté', o.e, o.p); } catch {} r.writeHead(204); r.end(); }); return; }
    const f = join(ICI, 'public', p); const type = TYPES[p.split('.').pop()];
    if (type && !p.includes('..') && existsSync(f)) { r.writeHead(200, { 'content-type': type }); return r.end(readFileSync(f)); }
    console.log('absent', p); r.writeHead(p ? 404 : 200, { 'content-type': 'text/html; charset=utf-8' }); r.end(p ? '' : '<h1>Le site</h1>');
  }).listen(port, '0.0.0.0', ok);
});
if (process.argv[2]) { await servir(+process.argv[2]); console.log('servi sur', process.argv[2]); }
