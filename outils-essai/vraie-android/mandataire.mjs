// Devant la vraie version : note les compteurs sans les laisser passer, compresse comme Cloudflare, et sait faire attendre les programmes du site.
//   ?n=<navigateur> : la page se croit dans ce navigateur. L'agent « essai-<nom> » sépare les essais entre eux.
//   /__compteurs?id=<nom> : les compteurs de cet essai.   /__retard?ms=5000 : les programmes du site arrivent plus tard.
import http from 'node:http';
import { brotliCompressSync, constants } from 'node:zlib';
const [, , PORT, SITE] = process.argv; let retard = 0; const compteurs = []; const gardes = new Map();
export const UA = {
  iphoneTikTok: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_42.0.0 BytedanceWebview/d8a21c6',
  androidTikTok: 'Mozilla/5.0 (Linux; Android 15; SM-S928B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 musical_ly_2024709030 AppName/musical_ly ByteLocale/fr',
};
const texte = /javascript|css|html|json|svg|manifest|text\/plain/;
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'); const id = (String(q.headers['user-agent']).match(/essai-([\w-]+)/) || [])[1] || 'appareil';
  if (u.pathname === '/__compteurs') { const v = u.searchParams.get('id'); r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify(compteurs.filter((c) => !v || c.id === v))); }
  if (u.pathname === '/__retard') { retard = +u.searchParams.get('ms') || 0; r.writeHead(200); return r.end(String(retard)); }
  if (u.pathname.startsWith('/api/stats/')) {
    let d = ''; q.on('data', (c) => (d += c));
    return q.on('end', () => { try { const o = JSON.parse(d); compteurs.push({ id, e: o.e, p: o.p, t: Date.now() }); console.log(new Date().toISOString().slice(14, 23), id, o.e, o.p); } catch {} r.writeHead(204); r.end(); });
  }
  const cle = q.method === 'GET' && u.pathname.startsWith('/_next/static/') ? u.pathname : '';
  const rendre = (code, tetes, corps) => {
    const h = { ...tetes }; for (const k of ['transfer-encoding', 'content-length', 'connection', 'content-encoding']) delete h[k];
    if (texte.test(h['content-type'] || '') && corps.length > 600 && /\bbr\b/.test(q.headers['accept-encoding'] || '')) {
      let c = cle && gardes.get(cle); if (!c) { c = brotliCompressSync(corps, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }); if (cle) gardes.set(cle, c); }
      corps = c; h['content-encoding'] = 'br';
    }
    h['content-length'] = corps.length; const partir = () => { r.writeHead(code, h); r.end(corps); };
    if (retard && u.pathname.startsWith('/_next/static/') && u.pathname.endsWith('.js')) setTimeout(partir, retard); else partir();
  };
  const p = http.request({ host: '127.0.0.1', port: SITE, path: q.url, method: q.method, headers: { ...q.headers, 'accept-encoding': 'identity' } }, (s) => {
    const m = []; s.on('data', (c) => m.push(c)); s.on('end', () => {
      let corps = Buffer.concat(m); const n = UA[u.searchParams.get('n')];
      if (n && /html/.test(s.headers['content-type'] || '')) corps = Buffer.from(corps.toString('utf8').replace('<head>', `<head><script>Object.defineProperty(navigator,'userAgent',{get:function(){return ${JSON.stringify(n)}}});document.currentScript.remove()</script>`));
      rendre(s.statusCode, s.headers, corps);
    });
  });
  p.on('error', (e) => { r.writeHead(502); r.end(String(e)); }); q.pipe(p);
}).listen(+PORT, '0.0.0.0', () => console.log('mandataire', PORT, '→', SITE));
