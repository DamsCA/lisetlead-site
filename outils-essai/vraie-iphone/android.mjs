// Sur un Android qui a le vrai Google Play : la vraie version du site, de la fenêtre d'accueil jusqu'à la fiche de l'appli (servir.sh doit tourner).
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
const S = 'sortie/android'; fs.mkdirSync(S, { recursive: true }); const B = 'http://localhost:3000';
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 40000 }); return (r.stdout || '') + (r.stderr || ''); };
const sh = (c) => adb('shell', c); const dors = (ms) => new Promise((r) => setTimeout(r, ms));
let np = 0; const photo = (n) => { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }); fs.writeFileSync(`${S}/${String(++np).padStart(2, '0')}-${n}.png`, r.stdout); };
const devant = () => (sh("dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity'").match(/u0 ([\w.]+)\/([\w.$]+)/) || ['', '?', '?']).slice(1, 3).join('/');
const ecran = () => { sh('uiautomator dump /sdcard/v.xml >/dev/null 2>&1'); const x = sh('cat /sdcard/v.xml'); fs.writeFileSync(`${S}/ecran.xml`, x); return x; };
const bornes = (texte, x = ecran()) => { for (const m of x.matchAll(/<node [^>]*>/g)) { if (texte.test(m[0])) { const c = m[0].match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); if (c && +c[4] > +c[2]) return [(+c[1] + +c[3]) >> 1, (+c[2] + +c[4]) >> 1]; } } return null; };
let rates = 0; const note = (nom, vu, bon) => { if (bon === false) rates++; console.log(`${bon === undefined ? '   ' : bon ? 'OK ' : 'NON'} ${nom} : ${vu}`); };
let depuis = 0; const dits = async () => (await (await fetch(`${B}/__compteurs?id=appareil`)).json()).filter((c) => c.t >= depuis);
const dit = async () => (await dits()).map((c) => `${c.e} (${c.p})`).join(', ') || 'aucun'; const compte = async (e, p) => (await dits()).filter((c) => c.e === e && (!p || c.p === p)).length;
const chercher = async (texte, fois = 14) => { for (let i = 0; i < fois; i++) { const x = ecran(); const c = bornes(texte, x); if (c) return c; const ok = bornes(/text="(Accept &amp; continue|Use without an account|No thanks|Got it|Skip|No, thanks|Wait|Accepter et continuer|Utiliser l.{1,6}appli sans compte|Utiliser sans compte|J.{1,6}ai compris|Non merci|Non, merci|Ignorer)"/, x); if (ok) sh(`input tap ${ok.join(' ')}`); await dors(1000); } return null; };
const ouvrir = async (chemin, chaud) => { if (!chaud) { sh('input keyevent 3'); sh('am force-stop com.android.chrome'); await dors(700); } depuis = Date.now(); sh(`am start -a android.intent.action.VIEW -d '${B}${chemin}' com.android.chrome`); };
const toucher = async (c, duree = 7000) => { const t0 = Date.now(); sh(`input tap ${c.join(' ')}`); const vus = []; let avant = ''; while (Date.now() - t0 < duree) { const d = devant(); if (d !== avant) { vus.push(`${d} à ${((Date.now() - t0) / 1000).toFixed(1)} s`); avant = d; } await dors(150); } note("à l'écran", vus.join(' → ')); return avant; };
note('écran', (sh('wm size').match(/\d+x\d+/) || ['?'])[0]); note('le site sur le téléphone', adb('reverse', 'tcp:3000', 'tcp:3000').trim());
sh(`'echo "_ --disable-fre --no-first-run --no-default-browser-check" > /data/local/tmp/chrome-command-line'`); sh('am set-debug-app --persistent com.android.chrome');
// Chrome en français, comme chez un lecteur : en anglais, il pose sa barre « Traduire » sur le bas de la page.
sh('cmd locale set-app-locales com.android.chrome --locales fr-FR'); note('Chrome parle', sh('cmd locale get-app-locales com.android.chrome').trim());
const DORE = /Dans l.appli, sur/, PLAY = /Puis touchez/, PLUS_TARD = /Plus tard, je visite/, PASSER = /text="Passer"|content-desc="Passer"/;
await ouvrir('/appli'); await chercher(PLAY); // Chrome est réveillé.
// 1. La fenêtre (filmée), le bouton doré, le vrai Google Play, le retour.
const film = spawn('adb', ['shell', 'screenrecord', '--time-limit', '9', '--size', '540x1200', '/sdcard/accueil.mp4'], { stdio: 'ignore' }); await dors(500);
await ouvrir('/', true); await new Promise((r) => film.on('exit', r)); await dors(500); adb('pull', '/sdcard/accueil.mp4', `${S}/accueil.mp4`); let c = await chercher(DORE); photo('1-fenetre'); note('1. la fenêtre', c, !!c);
if (c) {
  await dors(6000); photo('1-site-pret'); note('1. comptés', await dit(), (await compte('vue')) === 1 && (await compte('invitation_vue')) === 1 && !(await compte('erreur_js')));
  c = (await chercher(DORE)) || c; const d = await toucher(c); photo('1-google-play'); note("1. l'appli Google Play est devant", d, d.startsWith('com.android.vending/')); note('1. comptés', await dit(), (await compte('invitation_play')) === 1 && (await compte('invitation_play_parti')) === 1);
  for (let i = 0; i < 4 && !devant().startsWith('com.android.chrome'); i++) { sh('input keyevent 4'); await dors(1200); }
  await dors(1500); let r = await chercher(PLUS_TARD, 5); photo('1-retour'); note('1. au retour, la fenêtre est là', r, !!r);
  if (r) { sh(`input tap ${r.join(' ')}`); const v = await chercher(PASSER, 10); photo('1-visite-guidee'); note('1. « Plus tard » : la visite guidée', v, !!v && (await compte('invitation_fermee')) === 1); }
}
// 2. Dans TikTok (la page le croit) : /appli, puis Google Play.
await ouvrir('/?n=androidTikTok'); c = await chercher(DORE); photo('2-tiktok'); note('2. TikTok, la fenêtre', c, !!c);
if (c) { sh(`input tap ${c.join(' ')}`); const g = await chercher(PLAY); photo('2-appli'); note('2. le bouton doré ouvre /appli', await dit(), !!g && (await compte('invitation_page_appli')) === 1 && (await compte('vue', '/appli')) === 1); if (g) { const d = await toucher(g); note('2. puis Google Play', d, d.startsWith('com.android.vending/')); } }
// 3. Un téléphone lent : fermée avant que le site soit là. La visite guidée, déjà vue à la première épreuve, ne revient pas : c'est la bibliothèque.
await fetch(`${B}/__retard?ms=7000`); await ouvrir('/?lent'); c = await chercher(PLUS_TARD); photo('3-avant-le-site'); note('3. la fenêtre, le site pas encore là', c, !!c);
if (c) { sh(`input tap ${c.join(' ')}`); await dors(900); photo('3-on-attend'); note('3. on attend', !!bornes(/Votre biblioth.que s.ouvre/), undefined); const v = await chercher(/text="Passer"|content-desc="Passer"|Commencez votre biblioth/, 40); photo('3-bibliotheque'); note('3. puis la bibliothèque', await dit(), !!v && (await compte('invitation_fermee')) === 1 && (await compte('vue')) === 1); }
await fetch(`${B}/__retard?ms=0`);
console.log(rates ? `${rates} point(s) à revoir` : 'TOUT EST BON'); process.exit(rates ? 1 : 0);
