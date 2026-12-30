// Sur un Android qui a le vrai Google Play : du bouton doré de /liens (dans TikTok) jusqu'à la fiche de l'appli.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const { servir, compteurs } = await import('./serveur.mjs');
const S = 'sortie'; fs.mkdirSync(S, { recursive: true }); await servir(8000);
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 40000 }); return (r.stdout || '') + (r.stderr || ''); };
const sh = (c) => adb('shell', c); const dors = (ms) => new Promise((r) => setTimeout(r, ms));
let np = 0; const photo = (n) => { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }); fs.writeFileSync(`${S}/${String(++np).padStart(2, '0')}-${n}.png`, r.stdout); };
const devant = () => (sh("dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity'").match(/u0 ([\w.]+)\/([\w.$]+)/) || ['', '?', '?']).slice(1, 3).join('/');
const ecran = () => { sh('uiautomator dump /sdcard/v.xml >/dev/null 2>&1'); const x = sh('cat /sdcard/v.xml'); fs.writeFileSync(`${S}/ecran.xml`, x); return x; };
const bornes = (texte, x = ecran()) => { for (const m of x.matchAll(/<node [^>]*>/g)) { if (texte.test(m[0])) { const c = m[0].match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); if (c && +c[4] > +c[2]) return [(+c[1] + +c[3]) >> 1, (+c[2] + +c[4]) >> 1]; } } return null; };
let rates = 0; const note = (nom, vu, bon) => { if (bon === false) rates++; console.log(`${bon === undefined ? '   ' : bon ? 'OK ' : 'NON'} ${nom} : ${vu}`); };
const dits = () => compteurs.map((c) => `${c.e} (${c.p})`).join(', ') || 'aucun';
const chercher = async (texte, fois = 12) => { for (let i = 0; i < fois; i++) { const x = ecran(); const c = bornes(texte, x); if (c) return c; const ok = bornes(/text="(Accept &amp; continue|Use without an account|No thanks|Got it|Skip|No, thanks)"/, x); if (ok) sh(`input tap ${ok.join(' ')}`); await dors(1200); } return null; };
const ouvrir = async (chemin) => { sh('input keyevent 3'); sh('am force-stop com.android.chrome'); await dors(700); compteurs.length = 0; sh(`am start -a android.intent.action.VIEW -d 'http://10.0.2.2:8000${chemin}' com.android.chrome`); };
const toucher = async (c, duree = 7000) => { const t0 = Date.now(); sh(`input tap ${c.join(' ')}`); const vus = []; let avant = ''; while (Date.now() - t0 < duree) { const d = devant(); if (d !== avant) { vus.push(`${d} à ${((Date.now() - t0) / 1000).toFixed(1)} s`); avant = d; } await dors(150); } note("à l'écran", vus.join(' → ')); return avant; };
note('écran', (sh('wm size').match(/\d+x\d+/) || ['?'])[0]); note('Google Play', sh('dumpsys package com.android.vending | grep -m1 versionName').trim());
sh(`'echo "_ --disable-fre --no-first-run --no-default-browser-check" > /data/local/tmp/chrome-command-line'`); sh('am set-debug-app --persistent com.android.chrome');
const DORE = /Dans l.appli, sur/, PLAY = /Puis touchez/;
// 1. Dans TikTok (la page le croit), le bouton doré mène à /appli, puis au vrai Google Play.
await ouvrir('/liens?n=androidTikTok'); let c = await chercher(DORE); photo('1-liens'); note('1. /liens, le bouton doré', c, !!c);
if (c) {
  sh(`input tap ${c.join(' ')}`); const g = await chercher(PLAY); photo('1-appli'); note('1. il ouvre /appli', dits(), !!g && compteurs.some((x) => x.e === 'vue' && x.p === '/appli') && compteurs.some((x) => x.e === 'liens_appli'));
  if (g) {
    const d = await toucher(g); photo('1-google-play'); note("1. l'appli Google Play est devant", d, d.startsWith('com.android.vending/')); note('1. compté', dits(), compteurs.some((x) => x.e === 'liens_play_parti'));
    note('1. adresse reçue par Google Play', (sh('dumpsys activity activities').match(/Intent \{[^}]*com\.android\.vending[^}]*\}/) || ['?'])[0].slice(0, 200));
    for (let i = 0; i < 4 && !devant().startsWith('com.android.chrome'); i++) { sh('input keyevent 4'); await dors(1200); }
    await dors(1500); const r = await chercher(PLAY, 4); photo('1-retour'); note('1. au retour, la page est là, sans la fiche d’aide', devant(), !!r && !bornes(/Copier le nom/));
  }
}
// 2. Resté dans TikTok : la demande directe, puis (sans Google Play) la fiche d'aide.
await ouvrir('/appli?n=androidTikTok'); c = await chercher(PLAY); if (!c) note('2. /appli dans TikTok', 'bouton introuvable', false);
else { const d = await toucher(c, 5000); note('2. la demande directe ouvre Google Play (ici Chrome la laisse passer)', d, d.startsWith('com.android.vending/')); }
note('sans Google Play', sh('pm disable-user --user 0 com.android.vending').trim());
await ouvrir('/appli?n=androidTikTok'); c = await chercher(PLAY); if (!c) note('3. /appli', 'bouton introuvable', false);
else { await toucher(c, 4000); const a = await chercher(/Copier le nom/, 4); photo('3-aide'); note("3. rien ne s'ouvre : la fiche d'aide", dits(), !!a && compteurs.some((x) => x.e === 'liens_play_bloque'));
  if (a) { sh(`input tap ${a.join(' ')}`); await dors(1200); photo('3-copie'); note('3. copier le nom', dits(), !!bornes(/Nom copi/)); } }
sh('pm enable com.android.vending');
// 4. Le mouvement, sur un vrai écran Android.
for (const r of ['animator_duration_scale', 'transition_animation_scale', 'window_animation_scale']) sh(`settings put global ${r} 1`);
await ouvrir('/liens?n=androidTikTok'); await dors(2500); for (let i = 0; i < 8; i++) { photo(`4-mouvement-${i}`); await dors(700); }
console.log(rates ? `${rates} point(s) à revoir` : 'TOUT EST BON'); process.exit(rates ? 1 : 0);
