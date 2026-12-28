// Le bouton « Télécharger sur Google Play » de lisetlead.com/liens, touché du doigt sur un Android qui a Google Play.
// La page est la vraie, servie d'ici avec le script de sonde.js ; elle se croit dans TikTok. Les compteurs arrivent ici.
import http from 'node:http';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const S = 'sortie'; fs.mkdirSync(S, { recursive: true });
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 40000 }); return (r.stdout || '') + (r.stderr || ''); };
const sh = (c) => adb('shell', c); const dors = (ms) => new Promise((r) => setTimeout(r, ms));
let np = 0; const photo = (n) => { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }); fs.writeFileSync(`${S}/${String(++np).padStart(2, '0')}-${n}.png`, r.stdout); };
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-A145F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 musical_ly_2024709030 AppName/musical_ly ByteLocale/fr';
let page = await (await fetch('https://lisetlead.com/liens', { headers: { cookie: 'lel_moi=1', 'user-agent': 'lel-verif' } })).text();
const a = page.indexOf('(function () {\n  try {\n    var l = window.location;'), b = page.indexOf('})();', a);
if (a < 0 || b < a) throw new Error('script introuvable dans la page');
page = page.slice(0, a) + `Object.defineProperty(navigator,'userAgent',{get:function(){return ${JSON.stringify(UA)}}});` + fs.readFileSync('outils-essai/lien-play/sonde.js', 'utf8') + page.slice(b + 5);
let t0 = Date.now(); let compteurs = [];
http.createServer((q, r) => {
  if (q.url.startsWith('/liens')) { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return r.end(page); }
  if (q.url.startsWith('/api/stats')) { let d = ''; q.on('data', (c) => (d += c)); q.on('end', () => { try { compteurs.push(`${JSON.parse(d).e} à ${((Date.now() - t0) / 1000).toFixed(1)} s`); } catch {} r.writeHead(204); r.end(); }); return; }
  r.writeHead(302, { location: 'https://lisetlead.com' + q.url }); r.end();
}).listen(8000, '0.0.0.0');
const devant = () => (sh("dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity'").match(/u0 ([\w.]+)\/([\w.$]+)/) || ['', '?', '?']).slice(1, 3).join('/');
const bornes = (texte) => { sh('uiautomator dump /sdcard/v.xml >/dev/null 2>&1'); const x = sh('cat /sdcard/v.xml'); fs.writeFileSync(`${S}/ecran.xml`, x); for (const m of x.matchAll(/<node [^>]*>/g)) { if (texte.test(m[0])) { const c = m[0].match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); if (c && +c[4] > +c[2]) return [(+c[1] + +c[3]) >> 1, (+c[2] + +c[4]) >> 1]; } } return null; };
const [LX, LY] = (sh('wm size').match(/(\d+)x(\d+)/) || ['', 320, 640]).slice(1).map(Number); const glisser = () => sh(`input swipe ${LX >> 1} ${(LY * 0.72) | 0} ${LX >> 1} ${(LY * 0.36) | 0} 250`);
let rates = 0; const note = (nom, vu, bon) => { if (bon === false) rates++; console.log(`${bon === undefined ? '   ' : bon ? 'OK ' : 'NON'} ${nom} : ${vu}`); };
const ouvrir = async (nom, cible) => {
  sh('input keyevent 3'); sh(`am force-stop ${cible.split('/')[0]}`); await dors(700); compteurs = []; t0 = Date.now();
  const quoi = cible.includes('/') ? `-n ${cible}` : cible; note(`${nom}, ouverture`, sh(`am start -a android.intent.action.VIEW -d http://10.0.2.2:8000/liens ${quoi}`).trim().split('\n').pop().slice(0, 140));
  let c = null; for (let i = 0; i < 12 && !c; i++) { await dors(1500); c = bornes(/Télécharger sur Google Play/); if (!c) { const ok = bornes(/text="(Accept &amp; continue|Use without an account|No thanks|Got it|Skip)"/); if (ok) sh(`input tap ${ok.join(' ')}`); else if (i > 1) glisser(); } }
  photo(`${nom}-page`); return c;
};
const toucher = async (nom, c) => {
  compteurs = []; t0 = Date.now(); sh(`input tap ${c.join(' ')}`); const vus = []; let avant = '';
  while (Date.now() - t0 < 7000) { const d = devant(); if (d !== avant) { vus.push(`${d} à ${((Date.now() - t0) / 1000).toFixed(1)} s`); avant = d; } await dors(150); }
  photo(`${nom}-apres`); note(`${nom}, à l'écran`, vus.join(' → ')); note(`${nom}, compteurs`, compteurs.join(', ') || 'aucun'); return avant;
};
note('écran', `${LX}x${LY}`); note('Google Play', sh('dumpsys package com.android.vending | grep -m1 versionName').trim()); note('hôte WebView', sh('pm path org.chromium.webview_shell').trim() || 'absent');
sh(`'echo "_ --disable-fre --no-first-run --no-default-browser-check" > /data/local/tmp/chrome-command-line'`); sh('am set-debug-app --persistent com.android.chrome');
// 1. Chrome sur Android : le doigt sur le bouton doit amener l'appli Google Play.
let c = await ouvrir('chrome', 'com.android.chrome');
if (!c) note('chrome, bouton', 'introuvable', false);
else {
  const d = await toucher('chrome', c); note("chrome : l'appli Google Play est devant", d, d.startsWith('com.android.vending/'));
  note('chrome, adresse reçue par Google Play', (sh('dumpsys activity activities').match(/Intent \{[^}]*com\.android\.vending[^}]*\}/) || ['?'])[0].slice(0, 220));
  note('chrome : compté « parti », pas « web »', compteurs.join(', '), compteurs.some((x) => x.startsWith('liens_play_parti')) && !compteurs.some((x) => x.startsWith('liens_play_web')));
  for (let i = 0; i < 4 && !devant().startsWith('com.android.chrome'); i++) { sh('input keyevent 4'); await dors(1200); }
  await dors(1500); const r = bornes(/Télécharger sur Google Play/); photo('chrome-retour'); note('chrome : au retour, la page est toujours là', devant(), !!r);
  if (r) { const d2 = await toucher('chrome-2e-fois', r); note('chrome : le bouton remarche', d2, d2.startsWith('com.android.vending/')); }
}
// 2. Une page dans une appli (WebView), qui ne laisse partir qu'après un vrai toucher.
if (/package:/.test(sh('pm path org.chromium.webview_shell'))) {
  c = await ouvrir('webview', 'org.chromium.webview_shell/.WebViewBrowserActivity');
  if (!c) note('webview, bouton', 'introuvable'); else { const d = await toucher('webview', c); note("webview : l'appli Google Play est devant", d, d.startsWith('com.android.vending/')); }
}
// 3. Un téléphone sans Google Play : la page web, comme avant.
note('sans Google Play', sh('pm disable-user --user 0 com.android.vending').trim());
c = await ouvrir('sans-play', 'com.android.chrome');
if (!c) note('sans Google Play, bouton', 'introuvable', false);
else { const d = await toucher('sans-play', c); await dors(1500); photo('sans-play-fin'); note('sans Google Play : la page web', `${d} | ${compteurs.join(', ')}`, d.startsWith('com.android.chrome') && compteurs.some((x) => x.startsWith('liens_play_web'))); }
console.log(rates ? `${rates} point(s) à revoir` : 'TOUT EST BON'); process.exit(rates ? 1 : 0);
