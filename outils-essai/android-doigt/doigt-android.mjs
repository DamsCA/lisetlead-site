// node doigt-android.mjs <site> <livre.epub> : un vrai toucher Android dans la liseuse, filmé (Chrome, puis le WebView des applis quand l'image l'a).
import fs from 'node:fs'; import { spawn, spawnSync } from 'node:child_process';
const [B, LIVRE] = process.argv.slice(2), S = 'sortie'; fs.mkdirSync(S, { recursive: true }); const t0 = Date.now();
const dit = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`, ...a); const dors = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 60000 }); return ((r.stdout || '') + (r.stderr || '')).trim(); }; const sh = (c) => adb('shell', c);
const photo = (n) => { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28, timeout: 60000 }); fs.writeFileSync(`${S}/${n}.png`, r.stdout); };
const ecran = () => { sh('uiautomator dump /sdcard/v.xml >/dev/null 2>&1'); return sh('cat /sdcard/v.xml'); };
const refuser = async () => { for (let i = 0; i < 4; i++) { const m = ecran().match(/<node [^>]*text="(Accept &amp; continue|Use without an account|No thanks|Got it|Skip|No, thanks|Accepter et continuer|Utiliser sans compte|OK|Non merci|Non, merci|Ignorer|Ne pas autoriser|Don.t allow)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); if (!m) return; dit('fenêtre écartée :', m[1]); sh(`input tap ${(+m[2] + +m[4]) >> 1} ${(+m[3] + +m[5]) >> 1}`); await dors(1200); } };
const [W, H] = (sh('wm size').match(/(\d+)x(\d+)/) || [0, 1080, 2400]).slice(1).map(Number);
dit('Android', sh('getprop ro.build.version.release'), '|', sh('dumpsys package com.android.chrome | grep -m1 versionName'), '|', sh("dumpsys webviewupdate | grep -m1 'Current WebView package'"), '| écran', W, H);
const AVANT = `try { localStorage.setItem('lel-moi', '1'); localStorage.setItem('lel-tutoriel-vu:visiteur', '1'); sessionStorage.setItem('lel-invitation-fermee', '1'); } catch {}
const clic = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file' && window.__livre) { const o = atob(window.__livre), u = new Uint8Array(o.length); for (let i = 0; i < o.length; i++) u[i] = o.charCodeAt(i); const dt = new DataTransfer(); dt.items.add(new File([u], 'alice.epub', { type: 'application/epub+zip' })); this.files = dt.files; setTimeout(() => this.dispatchEvent(new Event('change')), 0); return; } return clic.call(this); };`;
const brancher = async (prise) => {
  adb('forward', '--remove-all'); adb('forward', 'tcp:9222', `localabstract:${prise}`); let page; for (let i = 0; i < 40 && !page; i++) { try { page = (await (await fetch('http://127.0.0.1:9222/json/list')).json()).find((x) => x.type === 'page'); } catch {} if (!page) await dors(1000); }
  if (!page) throw new Error('pas de page à piloter'); const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('ws')); }); let id = 0; const att = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { att.get(m.id)?.(m); att.delete(m.id); } };
  const cdp = (method, params = {}) => new Promise((ok, ko) => { const i = ++id; att.set(i, (m) => (m.error ? ko(new Error(`${method} ${m.error.message}`)) : ok(m.result))); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (f, ...a) => { const r = await cdp('Runtime.evaluate', { expression: `(${f})(${a.map((x) => JSON.stringify(x)).join(',')})`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
  const attendre = async (f, ms = 60000, ...a) => { const d = Date.now(); while (Date.now() - d < ms) { try { const v = await js(f, ...a); if (v) return v; } catch {} await dors(400); } throw new Error(`rien après ${ms} ms : ${String(f).slice(0, 90)}`); };
  return { cdp, js, attendre, fermer: () => ws.close() };
};
const essai = async (nom, prise) => {
  const { cdp, js, attendre, fermer } = await brancher(prise); await cdp('Page.enable'); await cdp('Network.enable'); const ua = await js(() => navigator.userAgent); dit(nom, 'navigateur', ua.match(/Chrome\/[\d.]+/)?.[0], / wv\)/.test(ua) ? 'WebView' : '');
  await cdp('Network.setUserAgentOverride', { userAgent: `${ua} lel-verif` }); await cdp('Network.setBlockedURLs', { urls: ['*/api/stats/*', '*/api/defi/minute*', '*/api/defi/livre*'] }).catch((e) => dit('!', e.message)); await cdp('Page.addScriptToEvaluateOnNewDocument', { source: AVANT });
  await cdp('Page.navigate', { url: `${B}/library?site=1` }); await attendre(() => [...document.querySelectorAll('button')].some((b) => /Importer des livres/.test(b.innerText)), 90000); await dors(2500); await refuser(); photo(`${nom}-0-bibliotheque`);
  await js((l) => { window.__livre = l; }, fs.readFileSync(LIVRE).toString('base64')); await js(() => { [...document.querySelectorAll('button')].filter((b) => /Importer des livres/.test(b.innerText)).at(-1).click(); });
  const q = await attendre(() => { const e = [...document.querySelectorAll('[role=button][aria-label]')].find((x) => /alice/i.test(x.getAttribute('aria-label'))); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, 60000); await dors(2500);
  await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: q[0], y: q[1] }] }); await dors(60); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await attendre(() => document.querySelector('foliate-view')?.renderer?.getContents?.()?.length > 0, 90000); await dors(3000); await refuser();
  dit(nom, 'le livre est ouvert ; effet livre possible :', await js(() => CSS.supports('view-transition-group', 'nearest')), '| version du site', await js(async () => (await (await fetch('/BUILD_ID')).text()).trim().slice(0, 40)));
  await js(async () => { const v = document.querySelector('foliate-view'); const s = v.book.sections.map((x, i) => [x.size, i]).sort((a, b) => b[0] - a[0])[0][1]; await v.goTo(s); await v.next(); await v.next(); }); await dors(1500);
  const pos = () => js(() => { const r = document.querySelector('foliate-view').renderer; return [r.getContents()[0]?.index, r.page]; });
  const etat = () => js(() => { const h = document.documentElement; return [h.classList.contains('lel-turning'), h.dataset.turn ?? '', document.getAnimations().filter((a) => a.effect?.pseudoElement?.includes('view-transition')).length, [...document.querySelectorAll('*')].filter((e) => e.style?.viewTransitionName).length]; });
  const Y = Math.round(H * 0.5), G = Math.round(W * 0.14), D = Math.round(W * 0.86);
  const filmer = async (n, x1, x2, ms) => { const a = await pos(); photo(`${nom}-${n}-avant`); const f = spawn('adb', ['shell', 'screenrecord', '--time-limit', String(Math.ceil(ms / 1000) + 3), '--bit-rate', '24000000', `/sdcard/${n}.mp4`], { stdio: 'ignore' }); const fini = new Promise((r) => f.on('exit', r)); await dors(1100); const g = spawn('adb', ['shell', `input swipe ${x1} ${Y} ${x2} ${Y} ${ms}`], { stdio: 'ignore' }); const vus = new Set(); let on = true; g.on('exit', () => { on = false; }); await dors(Math.min(ms, 1500)); photo(`${nom}-${n}-tenu`); while (on) { vus.add(JSON.stringify(await etat())); await dors(120); } await fini; await dors(600); adb('pull', `/sdcard/${n}.mp4`, `${S}/${nom}-${n}.mp4`); photo(`${nom}-${n}-apres`); dit(nom, n, JSON.stringify(a), '→', JSON.stringify(await pos()), '| pendant', [...vus].join(' ').slice(0, 200), '| après', JSON.stringify(await etat())); };
  await filmer('suite', D, G, 3200); await filmer('retour', G, D, 3200); await filmer('vif', D, Math.round(W * 0.45), 160);
  for (const [n, x1, x2] of [['six glissés vers la suite', D, Math.round(W * 0.4)], ['six glissés en arrière', G, Math.round(W * 0.6)]]) { const a = await pos(); sh(Array.from({ length: 6 }, () => `input swipe ${x1} ${Y} ${x2} ${Y} 90`).join('; ')); await dors(4500); dit(nom, n, JSON.stringify(a), '→', JSON.stringify(await pos()), '| reste', JSON.stringify(await etat())); }
  const a = await pos(); sh(Array.from({ length: 4 }, () => `input tap ${D} ${Y}`).join('; sleep 0.3; ')); await dors(3500); dit(nom, 'quatre touchers à droite', JSON.stringify(a), '→', JSON.stringify(await pos()), '| reste', JSON.stringify(await etat())); photo(`${nom}-9-fin`); fermer();
};
let rates = 0;
// 1. Chrome
sh(`'echo "_ --disable-fre --no-first-run --no-default-browser-check" > /data/local/tmp/chrome-command-line'`); sh('am set-debug-app --persistent com.android.chrome'); sh('cmd locale set-app-locales com.android.chrome --locales fr-FR');
sh(`am start -a android.intent.action.VIEW -d '${B}/robots.txt' com.android.chrome`); await dors(9000); await refuser();
await essai('chrome', 'chrome_devtools_remote').catch((e) => { rates++; dit('CHROME, ARRÊT', e.message); photo('chrome-arret'); });
// 2. Le WebView, celui qui porte les applis Android
const coque = sh('pm list packages org.chromium.webview_shell'); dit('coque WebView', coque || 'absente');
if (coque) { sh(`am start -n org.chromium.webview_shell/.WebViewBrowserActivity -a android.intent.action.VIEW -d '${B}/robots.txt'`); await dors(6000); const prise = sh('cat /proc/net/unix').match(/webview_devtools_remote_\d+/)?.[0]; dit('prise', prise ?? 'aucune'); if (prise) await essai('webview', prise).catch((e) => { rates++; dit('WEBVIEW, ARRÊT', e.message); photo('webview-arret'); }); }
process.exit(rates ? 1 : 0);
