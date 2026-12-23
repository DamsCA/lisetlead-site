// Le rappel de lecture sur un emulateur : le vrai bouton, l'arrivee a 19 h, une
// seule fois par jour, rien si l'appli est devant ou si la journee est faite,
// redemarrage, veille profonde, refus, fuseau. Hors ligne du debut a la fin :
// rien n'est compte dans l'audience du site.
import http from 'node:http';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const PKG = 'com.lisetlead.app', ACT = `${PKG}/com.bilingify.readest.MainActivity`;
const PARTIE = process.env.PARTIE;
const S = 'sortie'; fs.mkdirSync(S, { recursive: true });
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 60000 }); return (r.stdout || '') + (r.stderr || ''); };
const sh = (c) => adb('shell', c);
const dors = (ms) => new Promise((r) => setTimeout(r, ms));
let np = 0;
const photo = (n) => { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }); fs.writeFileSync(`${S}/${PARTIE}-${String(++np).padStart(2, '0')}-${n}.png`, r.stdout); };
const R = []; let rates = 0;
const note = (nom, vu, bon) => { if (bon === false) rates++; const l = `${bon === undefined ? '   ' : bon ? 'OK ' : 'NON'} ${nom} : ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`; R.push(l); console.log(l); };
const json = (path) => new Promise((ok, ko) => { const q = http.get({ host: '127.0.0.1', port: 9333, path, headers: { Host: 'localhost' } }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { ok(JSON.parse(d)); } catch (e) { ko(e); } }); }); q.on('error', ko); q.setTimeout(5000, () => q.destroy(new Error('delai'))); });

let ws, n = 1; const att = new Map();
let moi = { pseudo: 'Essai', rang: 1, horsConcours: false, points: 0, minutes: 0, joursLus: 0, livres: 0, minutesAujourdhui: 0, serie: 0 };
// La fiche du lecteur, sans compte ni reseau.
const factice = () => `(()=>{const f=window.__f||(window.__f=window.fetch);const moi=${JSON.stringify(moi)};window.fetch=(u,o)=>String(u&&u.url||u).includes('api/defi/classement')?Promise.resolve(new Response(JSON.stringify({manche:{titre:'Essai',debut:'2026-12-01',fin:'2026-12-31',enCours:true,termine:false},bareme:{seuilJour:15,gagnants:3},participants:1,classement:[],moi}))):f(u,o)})()`;
const envoie = (method, params = {}) => new Promise((ok) => { const id = n++; att.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
async function connecter() {
  for (let i = 0; i < 60; i++) {
    const pid = sh(`pidof ${PKG}`).trim().split(/\s+/)[0];
    if (pid && sh('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`)) {
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      try {
        const p = (await json('/json/list')).find((x) => x.type === 'page' && /tauri/.test(x.url));
        if (p) {
          ws = new WebSocket(`ws://127.0.0.1:9333/devtools/page/${p.id}`);
          await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('ws')); });
          ws.onmessage = (e) => { const m = JSON.parse(e.data); if (att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); } };
          await envoie('Page.enable'); await envoie('Page.addScriptToEvaluateOnNewDocument', { source: factice() });
          return p.url;
        }
      } catch {}
    }
    await dors(1000);
  }
  throw new Error('pas de page');
}
const js = (e, d = 15000) => Promise.race([envoie('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }).then((m) => m.result?.exceptionDetails ? 'EXC ' + (m.result.exceptionDetails.exception?.description || '').slice(0, 300) : m.result?.result?.value), dors(d).then(() => 'DELAI')]);
const appel = (cmd, args = {}) => js(`window.__TAURI_INTERNALS__.invoke('plugin:native-bridge|${cmd}', ${JSON.stringify(args)}).then(v=>v===undefined?null:v,e=>'ERR '+(e&&e.message||e))`);
const jusqua = async (f, ms = 20000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return { v, s: Math.round((Date.now() - t) / 1000) }; if (Date.now() - t > ms) return { v: null, s: Math.round((Date.now() - t) / 1000) }; await dors(1000); } };
const aller = async (page) => { await js(`void(location.href='/${page}')`); await dors(3000); await connecter(); await jusqua(() => js("document.readyState==='complete' && document.body.innerText.length>40")); await dors(1500); };
const ecran = () => js('document.body.innerText').then((t) => String(t || '').replace(/\s+/g, ' '));

// L'heure du telephone. JOUR + i, a hh:mm, dans son fuseau.
const FUSEAUX = { 'Europe/Paris': 1, 'Indian/Reunion': 4 };
let tz = 'Europe/Paris';
const fuseau = (z) => { tz = z; return sh(`cmd alarm set-timezone ${z}`).trim(); };
const heure = (i, hm) => { const t = Date.parse(`2026-12-${String(24 + i).padStart(2, '0')}T${hm}:00Z`) - FUSEAUX[tz] * 3600e3; sh(`cmd alarm set-time ${t}`); return sh('date "+%Y-%m-%d %H:%M %Z"').trim(); };
const alarmes = () => [...sh('dumpsys alarm').matchAll(/Alarm\{[^\n]*com\.lisetlead\.app\}\s*\n\s*tag=[^\n]*READING_REMINDER\s*\n\s*type=\S+ origWhen=(\S+ \d\d:\d\d)[^\n]*? window=(\S+)/g)].map((m) => `${m[1]} ${m[2].replace(/^\+/, '')}`).sort().map((x) => x.slice(5));
const jours = (a) => [...new Set(a.map((x) => x.slice(0, 11)))];
const affichees = () => sh('dumpsys notification --noredact').split(/(?=NotificationRecord\()/).filter((b) => new RegExp(`^NotificationRecord\\([^\\n]*pkg=${PKG}`).test(b)).map((b) => `${(b.match(/android\.title=\w+ \((.*)\)/) || [])[1]} | ${(b.match(/android\.text=\w+ \((.*)\)/) || [])[1]}`).filter((x, i, l) => l.indexOf(x) === i);
const arrivee = (ms = 60000) => jusqua(() => { const a = affichees(); return a.length ? a : null; }, ms);
const accueil = async () => { sh('input keyevent 3'); await dors(3000); };
const ouvrir = async () => { sh(`am start -n ${ACT}`); await dors(5000); await connecter(); await dors(2500); };
const toucher = (motif) => { sh('uiautomator dump /sdcard/u.xml'); const u = sh('cat /sdcard/u.xml'); const b = u.match(new RegExp(`(?:text|resource-id)="[^"]*${motif}[^"]*"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]`)); if (b) sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`); return !!b; };
const toucherRappel = async () => { sh('cmd statusbar expand-notifications'); await dors(2500); photo('volet'); const vu = toucher('Votre livre vous attend') || toucher('heure de lire'); await dors(8000); await connecter(); await dors(3000); return vu; };
const chemin = () => js('location.pathname');
const bouton = () => js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.innerText.includes('Me rappeler de lire'));if(!b)return false;b.scrollIntoView({block:'center'});return true})()");
const cliquer = () => js("void([...document.querySelectorAll('button')].find(b=>b.innerText.includes('Me rappeler de lire')).click())");

// Ce que le telephone sait du rappel : prefs, autorisation, alarmes, seau de veille.
const diagnostic = (n) => { const u = sh(`dumpsys package ${PKG}`), al = sh('dumpsys alarm'), no = sh('dumpsys notification');
  fs.writeFileSync(`${S}/${PARTIE}-diag-${n}.txt`, [sh('date'), sh(`cat /data/data/${PKG}/shared_prefs/readest_reading_reminders_v1.xml`),
    u.split('\n').filter((l) => /POST_NOTIFICATIONS|stopped=|userId=/.test(l)).join('\n'), 'seau ' + sh(`am get-standby-bucket ${PKG}`), 'pid ' + sh(`pidof ${PKG}`),
    no.split('\n').filter((l) => l.includes(PKG)).slice(0, 20).join('\n'), '=== alarmes', al.split(/(?=\n +(?:RTC|ELAPSED)\S* #)/).filter((b) => b.includes(PKG)).join('').slice(0, 9000),
    al.split('\n').map((l, i, t) => (l.includes(PKG) ? t.slice(Math.max(0, i - 1), i + 3).join('\n') : '')).filter(Boolean).slice(-25).join('\n--\n')].join('\n')); };

async function preparer() {
  adb('root'); await dors(2500); adb('wait-for-device');
  sh('svc wifi disable'); sh('svc data disable'); sh('settings put global auto_time 0'); sh('settings put global auto_time_zone 0'); sh('svc power stayon true');
  // Les services Google Play de l'emulateur redemarrent peu apres l'allumage et
  // emportent l'appli : on attend qu'ils soient stables 90 secondes.
  for (let vu = '', t = Date.now(), t0 = t; Date.now() - t < 90000 && Date.now() - t0 < 300000; await dors(3000)) { const p = sh('pidof com.google.android.gms.persistent').trim(); if (p !== vu) { vu = p; t = Date.now(); } }
  note('fuseau', fuseau('Europe/Paris')); note('heure', heure(0, '12:00'));
  sh('logcat -c'); note('demarrage', sh(`am start -W -n ${ACT}`).match(/TotalTime: \d+/)?.[0] || '?');
  note('page', await connecter()); await dors(6000);
  const e = await appel('reading_reminder_state');
  note('etat au depart', e, e?.enabled === false && e?.permission === 'prompt' && e?.opened === false);
  await aller('defi'); photo('defi'); note('le bouton est propose', await bouton(), (await bouton()) === true);
}

try {
  await preparer();
  if (PARTIE === 'soir') {
    await cliquer(); await dors(3500); photo('demande');
    note('autorisation touchee', toucher('permission_allow_button')); await dors(3500); photo('active');
    const t = await ecran(); note('texte apres accord', (t.match(/Rappel activé[^.]*\./) || [t.slice(0, 200)])[0], t.includes('Rappel activé : chaque jour à 19 h.'));
    let a = alarmes(); note('alarmes prevues', a, jours(a).length === 7 && a.every((x) => x.includes(' 19:00')) && a[0].startsWith('12-24'));
    await accueil(); note('heure', heure(0, '18:55')); await dors(8000); note('rien avant 19 h', affichees(), affichees().length === 0);
    note('heure', heure(0, '19:11')); let r = await arrivee(); note(`rappel arrive (${r.s} s)`, r.v, r.v?.length === 1 && r.v[0] === 'Votre livre vous attend 📖 | 15 minutes de lecture aujourd’hui, et vous gagnez 20 points de plus au défi.');
    note('rappel touche', await toucherRappel()); note('un appui ouvre', await chemin(), /^\/defi/.test(await chemin())); photo('apres-appui');
    note('le rappel a disparu', affichees(), affichees().length === 0);
    await accueil(); note('heure', heure(0, '20:15')); await dors(20000); note('pas de second rappel le meme jour', affichees(), affichees().length === 0);
    // Appli devant.
    note('heure', heure(1, '18:50')); await ouvrir(); a = alarmes(); note('alarmes le 25', jours(a), a[0]?.startsWith('12-25'));
    note('heure', heure(1, '19:11')); await dors(20000); note('rien quand l’appli est devant', affichees(), affichees().length === 0); photo('appli-devant');
    await accueil(); note('heure', heure(1, '20:15')); await dors(15000); note('ni apres', affichees(), affichees().length === 0);
    // Journee faite : 15 minutes lues, serie de 3 jours.
    note('heure', heure(2, '12:00')); moi = { ...moi, minutesAujourdhui: 15, serie: 3 }; await ouvrir(); await aller('defi');
    a = alarmes(); note('journee faite : prochain jour', jours(a), a[0]?.startsWith('12-27'));
    await accueil(); note('heure', heure(2, '19:11')); await dors(20000); note('rien ce soir-la', affichees(), affichees().length === 0);
    note('heure', heure(3, '19:11')); r = await arrivee(); note(`le lendemain, texte de la serie (${r.s} s)`, r.v, r.v?.[0] === 'C’est l’heure de lire 📖 | 15 minutes aujourd’hui, et votre série continue.');
    sh('cmd statusbar expand-notifications'); await dors(2500); photo('volet-serie'); sh('cmd statusbar collapse');
    // Couper.
    await ouvrir(); note('coupe', await appel('set_reading_reminders', { enabled: false, reminders: [] }));
    const e = await appel('reading_reminder_state'); note('etat une fois coupe', e, e?.enabled === false && e?.permission === 'granted');
    note('plus d’alarme', alarmes(), alarmes().length === 0); note('et plus de rappel affiche', affichees(), affichees().length === 0);
    await accueil(); note('heure', heure(4, '19:11')); await dors(20000); note('rien une fois coupe', affichees(), affichees().length === 0);
  } else {
    let a;
    if (PARTIE === 'redemarre') { await cliquer(); await dors(3500); const p0 = sh(`pidof ${PKG}`).trim(); note('autorisation touchee', toucher('permission_allow_button')); await dors(3500); note('meme processus', `${p0} ${sh(`pidof ${PKG}`).trim()}`); photo('active'); note('alarmes', jours(alarmes()), jours(alarmes()).length === 7); fs.writeFileSync(`${S}/${PARTIE}-logcat-avant.txt`, adb('logcat', '-d')); }
    else {
    // Refus, deux fois : Android ne repose plus la question.
    await cliquer(); await dors(3500); note('refus touche', toucher('permission_deny_button')); await dors(3000);
    let e = await appel('reading_reminder_state'); note('apres un refus', e, e?.enabled === false); note('bouton encore la', await bouton());
    if (await bouton()) { await cliquer(); await dors(3500); note('second refus', toucher('permission_deny')); await dors(3000); }
    e = await appel('reading_reminder_state'); note('apres deux refus', e, e?.permission === 'denied' && !e?.enabled); await aller('defi'); note('le bouton disparait', await bouton(), (await bouton()) === false);
    // Autorise dans les reglages du telephone.
    sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`); await aller('defi'); note('de nouveau propose', await bouton(), (await bouton()) === true);
    await cliquer(); await dors(3000); a = alarmes(); note('alarmes', jours(a), jours(a).length === 7);
    }
    diagnostic('avant'); // Redemarrage, appli jamais rouverte.
    adb('reboot'); await dors(15000); adb('wait-for-device'); await jusqua(() => sh('getprop sys.boot_completed').trim() === '1', 150000); await dors(20000); adb('root'); await dors(2500); adb('wait-for-device');
    note('heure apres redemarrage', sh('date "+%Y-%m-%d %H:%M %Z"').trim());
    { const x = await jusqua(() => { const l = alarmes(); return l.length ? l : null; }, 60000); note(`alarmes remises (${x.s} s)`, jours(x.v || []), jours(x.v || []).length === 7); }
    if (PARTIE === 'froid') sh(`pm clear-permission-flags ${PKG} android.permission.POST_NOTIFICATIONS user-fixed user-set; pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
    diagnostic('demarre'); sh('input keyevent 82'); note('fuseau remis (l’emulateur l’oublie)', fuseau('Europe/Paris') || sh('date +%Z').trim()); await dors(4000); note('alarmes a l’heure du fuseau', alarmes().slice(0, 2), alarmes().every((x) => x.includes(' 19:00')));
    note('heure', heure(0, '18:58')); await dors(6000); note('rien avant 19 h', affichees(), affichees().length === 0); diagnostic('18h58'); sh('logcat -G 8M'); note('heure', heure(0, '19:11')); let r = await arrivee(); diagnostic('19h11'); note(`rappel apres redemarrage (${r.s} s)`, r.v, r.v?.length === 1);
    sh('am kill ' + PKG); await dors(1500); note('appli fermee', !sh(`pidof ${PKG}`).trim());
    note('rappel touche', await toucherRappel()); note('demarrage a froid ouvre', await chemin(), /^\/defi/.test(await chemin())); photo('froid');
    // Retour par les applis recentes : pas de second passage par le defi.
    await aller('library'); await accueil(); sh('input keyevent 187'); await dors(2500); sh('input tap 540 1000'); await dors(6000); await connecter(); note('retour par les applis recentes', await chemin(), !/^\/defi/.test(await chemin()));
    // Veille profonde.
    note('heure', heure(1, '12:00')); await ouvrir(); await accueil(); note('heure', heure(1, '18:59'));
    sh('svc power stayon false'); sh('dumpsys battery unplug'); sh('input keyevent 223'); await dors(2000); note('veille', sh('dumpsys deviceidle force-idle').trim(), /idle/i.test(sh('dumpsys deviceidle get deep')));
    note('heure', heure(1, '20:05')); r = await arrivee(); note(`rappel en veille profonde (${r.s} s)`, r.v, r.v?.length === 1); note('toujours en veille', sh('dumpsys deviceidle get deep').trim());
    sh('dumpsys deviceidle unforce'); sh('dumpsys battery reset'); sh('input keyevent 224'); sh('input keyevent 82'); sh('svc power stayon true'); await dors(2000);
    await connecter(); const avant = await chemin(); note('rappel touche', await toucherRappel()); note(`appli ouverte sur ${avant} : un appui ouvre`, await chemin(), !/^\/defi/.test(avant) && /^\/defi/.test(await chemin())); photo('chaud');
    // Fuseau et mise a jour de l'appli.
    note('heure', heure(2, '09:00')); await ouvrir(); await accueil(); note('fuseau', fuseau('Indian/Reunion')); await dors(6000);
    a = alarmes(); note('19 h a la Reunion', { heure: sh('date "+%m-%d %H:%M %z"').trim(), a: a.slice(0, 2) }, jours(a).length >= 6 && a.every((x) => x.includes(' 19:00')));
    note('mise a jour', adb('install', '-r', 'appli.apk').trim().slice(-40)); await dors(10000); a = alarmes(); note('alarmes apres mise a jour', jours(a), jours(a).length >= 6);
  }
} catch (e) { rates++; note('ARRET', String(e.stack || e)); photo('arret'); }
const log = adb('logcat', '-d', '-v', 'brief'); fs.writeFileSync(`${S}/${PARTIE}-logcat.txt`, log);
note('plantages', [...new Set(log.split('\n').filter((l) => /FATAL EXCEPTION|ClassNotFound|NoSuchMethod|InvalidDefinition|jackson.*Exception|No command|ReadingReminders/i.test(l)).map((l) => l.trim().slice(0, 200)))].slice(0, 20));
fs.writeFileSync(`${S}/${PARTIE}-resultat.txt`, R.join('\n') + `\n${rates} NON\n`);
process.exit(rates ? 1 : 0);
