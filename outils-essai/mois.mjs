// Le mois guide sur un emulateur, avec de vrais appuis : la seance et l'ecran
// eteint, l'offre, les rappels a leur heure, un PDF francais lu a voix haute.
// L'audience du site ne compte rien de tout cela.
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
const photo = (n) => { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }); fs.writeFileSync(`${S}/${String(++np).padStart(2, '0')}-${n}.png`, r.stdout); };
const R = []; let rates = 0;
const note = (nom, vu, bon) => { if (bon === false) rates++; const l = `${bon === undefined ? '   ' : bon ? 'OK ' : 'NON'} ${nom} : ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`; R.push(l); console.log(l); };
const json = (path) => new Promise((ok, ko) => { const q = http.get({ host: '127.0.0.1', port: 9333, path, headers: { Host: 'localhost' } }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { ok(JSON.parse(d)); } catch (e) { ko(e); } }); }); q.on('error', ko); q.setTimeout(5000, () => q.destroy(new Error('muet'))); });
let ws, n = 1; const att = new Map();
const envoie = (method, params = {}) => new Promise((ok) => { const id = n++; att.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
// Ce que la page dit dans sa console, avec l'heure.
const consoles = [];
const entendre = (m) => {
  const h = new Date().toISOString().slice(11, 19);
  if (m.method === 'Runtime.consoleAPICalled') consoles.push(`${h} ${m.params.type} ${m.params.args.map((a) => a.value !== undefined ? String(a.value) : a.description || (a.preview ? JSON.stringify(a.preview.properties?.map((x) => `${x.name}:${x.value}`)) : a.type)).join(' ').slice(0, 600)}`);
  else if (m.method === 'Network.requestWillBeSent' && /ipc\.localhost.*listener/i.test(m.params.request.url)) consoles.push(`${h} IPC ${decodeURIComponent(m.params.request.url.split('ipc.localhost/')[1])} ${m.params.request.postData || ''} (${m.params.requestId})`);
  else if (m.method === 'Network.responseReceived' && /ipc\.localhost.*listener/i.test(m.params.response.url)) consoles.push(`${h} IPC reponse ${m.params.response.status} (${m.params.requestId})`);
  else if (m.method === 'Runtime.exceptionThrown') consoles.push(`${h} EXCEPTION ${(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').slice(0, 600)}`);
};
const SANS_AUDIENCE = "(()=>{const b=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=(u,d)=>String(u).includes('stats/evenement')?true:b(u,d);const f=window.fetch;window.fetch=(u,o)=>String(u&&u.url||u).includes('stats/evenement')?Promise.resolve(new Response('{}')):f(u,o)})()";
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
          ws.onmessage = (e) => { const m = JSON.parse(e.data); if (att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); } else entendre(m); };
          await envoie('Runtime.enable'); await envoie('Page.enable'); await envoie('Network.enable'); await envoie('Network.setBlockedURLs', { urls: ['*api/stats/evenement*'] });
          await envoie('Page.addScriptToEvaluateOnNewDocument', { source: SANS_AUDIENCE });
          return p.url;
        }
      } catch {}
    }
    await dors(1000);
  }
  throw new Error('pas de page');
}
const js = (e, d = 15000) => Promise.race([envoie('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }).then((m) => m.result?.exceptionDetails ? 'EXC ' + (m.result.exceptionDetails.exception?.description || '').slice(0, 300) : m.result?.result?.value), dors(d).then(() => 'DELAI')]);
const jusqua = async (f, ms = 20000) => { const t = Date.now(); for (;;) { const v = await f(); if (v && v !== 'DELAI') return v; if (Date.now() - t > ms) return null; await dors(700); } };
const ecran = () => js('document.body.innerText').then((t) => String(t || '').replace(/\s+/g, ' ').trim());
const voir = (t, ms) => jusqua(async () => (await ecran()).includes(t), ms);
// Un vrai doigt : l'endroit du bouton dans la page, puis un appui du telephone.
const toucher = async (t) => {
  const c = await jusqua(() => js(`(()=>{const t=${JSON.stringify(t)};const b=[...document.querySelectorAll('button,a,[role=button]')].filter(b=>b.offsetParent).find(b=>b.innerText.replace(/\\s+/g,' ').includes(t)||(b.getAttribute('aria-label')||'').includes(t));if(!b)return null;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return [Math.round((r.x+r.width/2)*devicePixelRatio),Math.round((r.y+r.height/2)*devicePixelRatio)]})()`), 12000);
  if (!c || !Array.isArray(c)) { note(`bouton « ${t} »`, await ecran(), false); return false; }
  sh(`input tap ${c[0]} ${c[1]}`); await dors(1200); return true;
};
const chemin = () => js('location.pathname');
const lu = () => js("(()=>{const m=document.body.innerText.match(/(\\d+):(\\d\\d)\\s+[-\\u2212\\u2013]/);return m?+m[1]*60+ +m[2]:null})()");
const marges = () => js("(()=>{const h=document.querySelector('main');const e=h&&[...h.querySelectorAll('header,h1,p,button')].map(x=>x.getBoundingClientRect().top).filter(x=>x>=0);return {haut:Math.round(Math.min(...e)),dpr:devicePixelRatio,l:innerWidth,h:innerHeight,langue:navigator.language}})()");
const FUSEAU = 3600e3;
const heure = (iso) => { sh(`cmd alarm set-time ${Date.parse(`${iso}:00Z`) - FUSEAU}`); return sh('date "+%Y-%m-%d %H:%M %Z"').trim(); };
const affichees = () => sh('dumpsys notification --noredact').split(/(?=NotificationRecord\()/).filter((b) => new RegExp(`^NotificationRecord\\([^\\n]*pkg=${PKG}`).test(b)).map((b) => `${(b.match(/android\.title=\w+ \((.*)\)/) || [])[1]} | ${(b.match(/android\.(?:bigText|text)=\w+ \((.*)\)/) || [])[1]}`);

let id;
async function preparerPdf() {
  adb('push', 'outils-essai/essai.pdf', '/sdcard/Download/essai-francais.pdf'); sh('content call --uri content://media --method scan_volume --arg external_primary'); await dors(3000);
  id = (sh(`content query --uri content://media/external/file --projection _id:_display_name --where "_display_name='essai-francais.pdf'"`).match(/_id=(\d+)/) || [])[1]; note('fichier', id || 'introuvable', !!id);
}
const ouvrirPdf = () => { const r = sh(`am start -n ${ACT} -a android.intent.action.VIEW -d content://media/external/file/${id} -t application/pdf --grant-read-uri-permission`).replace(/\s+/g, ' ').trim(); note('envoi du fichier', r.slice(0, 300), !/Exception|Error/.test(r)); };

async function preparer(hors) {
  // Seuls les rappels lisent les reglages de l'appli et changent l'heure. Les
  // autres parties restent « shell » : lui seul peut preter un fichier a l'appli.
  if (PARTIE.startsWith('rappels')) { adb('root'); await dors(2500); adb('wait-for-device'); }
  sh('wm size 720x1560'); sh('wm density 280'); sh(`cmd locale set-app-locales ${PKG} --user 0 --locales fr-FR`);
  sh('svc wifi disable'); sh('svc data disable'); sh('settings put global auto_time 0'); sh('settings put global auto_time_zone 0');
  for (let vu = '', t = Date.now(), t0 = t; Date.now() - t < 40000 && Date.now() - t0 < 200000; await dors(3000)) { const p = sh('pidof com.google.android.gms.persistent').trim(); if (p !== vu) { vu = p; t = Date.now(); } }
  sh('cmd alarm set-timezone Europe/Paris'); sh('logcat -G 8M'); sh('logcat -c');
  note('demarrage', sh(`am start -W -n ${ACT}`).match(/TotalTime: \d+/)?.[0] || '?'); await connecter(); await dors(2500);
  if (!hors) { sh('svc wifi enable'); sh('svc data enable'); await dors(6000); }
  await js('void(location.reload())'); await dors(3500);
  note('audience neutralisee', String(await js("navigator.sendBeacon.toString().includes('stats/evenement')")), true);
}

try {
  await preparer(PARTIE.startsWith('rappels'));
  if (PARTIE === 'seance') {
    note('la question', (await voir('Qu’est-ce qui vous empêche de lire', 30000)) ? 'affichee' : await ecran(), await voir('Qu’est-ce qui vous empêche de lire', 1000)); await dors(800); photo('question'); note('marge du haut', await marges());
    await toucher('Je n’ai pas le temps'); note('la promesse', !!(await voir('Moins de dix minutes par jour suffisent')), true); photo('promesse');
    await toucher('Écouter la première séance'); await dors(9000); photo('seance'); note('marge du haut', await marges());
    const a = await lu(); await dors(5000); const b = await lu(); note('la voix avance', `${a} s puis ${b} s`, b - a >= 3 && b - a <= 8);
    if (b - a < 3) { await toucher('Écouter'); await dors(5000); const c = await lu(); await dors(5000); const d = await lu(); photo('second-appui'); note('apres un second appui, la voix avance', `${c} s puis ${d} s`, d - c >= 3 && d - c <= 8); }
    // Ecran eteint, comme telephone en poche.
    const t0 = Date.now(), avant = await lu(); sh('input keyevent 223'); await dors(3000);
    note('ecran', (sh('dumpsys power').match(/mWakefulness=\w+/) || ['?'])[0], /Asleep|Dozing/.test(sh('dumpsys power').match(/mWakefulness=\w+/)?.[0] || ''));
    await dors(60000);
    note('lecture vue par le telephone', (sh('dumpsys media_session').match(new RegExp(`${PKG}[\\s\\S]{0,1500}?state=PlaybackState \\{state=[^,]+, position=\\d+`)) || ['?'])[0].slice(-60));
    note('service au premier plan', (sh(`dumpsys activity services ${PKG}`).match(/isForeground=\w+[^\n]*/) || ['?'])[0].slice(0, 90));
    sh('input keyevent 224'); await dors(2500); photo('ecran-verrouille');
    sh('wm dismiss-keyguard'); await dors(2500); const apres = await lu(), mur = Math.round((Date.now() - t0) / 1000);
    note('la voix a continue ecran eteint', `${avant} s, puis ${apres} s apres ${mur} s`, Math.abs(apres - avant - mur) <= 8); photo('apres-deverrouillage');
    sh('input keyevent 4'); await dors(3500); photo('offre'); const o = await ecran(); note('retour apres plus d’une minute : l’offre', o.slice(0, 500), /30 séances/.test(o) && /Continuer gratuitement/.test(o));
    await toucher('Continuer gratuitement'); await dors(2000); photo('programme'); note('puis le programme', (await ecran()).slice(0, 260));
    await toucher('Ma bibliothèque'); await dors(4500); photo('bibliotheque'); note('la bibliotheque', `${await chemin()} ${(await ecran()).slice(0, 260)}`, (await chemin()) === '/library');
    sh(`am force-stop ${PKG}`); await dors(1500); sh(`am start -n ${ACT}`); await connecter(); await dors(6000); photo('rouverte'); note('rouverte plus tard', `${await chemin()} ${(await ecran()).slice(0, 200)}`);
    if (await toucher('Reprendre')) {
      await dors(4000); if (await js("!![...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Écouter')")) await toucher('Écouter');
      const reste = () => js("(()=>{const m=document.body.innerText.match(/[-\\u2212\\u2013](\\d+):(\\d\\d)/);return m?+m[1]*60+ +m[2]:null})()");
      for (let i = 0; i < 45 && (await reste()) > 25; i++) await toucher('Avancer de 15 secondes');
      note('reste a ecouter', `${await reste()} s`); await dors(35000); photo('action'); note('la fin de la seance', (await ecran()).slice(0, 400));
    }
  } else if (PARTIE === 'plus') {
    // Un lecteur connecte, sans Plus, avec un livre a lui : la bibliotheque Lis et
    // Lead est sous ses livres. Une session inventee, gardee parce que le reseau
    // est coupe pour les comptes et pour le serveur du site.
    await preparerPdf();
    await toucher('J’ai déjà mes livres'); await dors(5000);
    if (await js("[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim()==='Passer')")) { await toucher('Passer'); await dors(1500); }
    ouvrirPdf(); note('un livre a lui', (await jusqua(async () => (await chemin()) === '/reader', 20000)) ? 'ouvert' : 'RIEN', (await chemin()) === '/reader'); await dors(3000);
    await js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>/biblioth/i.test(b.getAttribute('aria-label')||''));if(b)b.click()})()"); await dors(5000);
    await envoie('Network.setBlockedURLs', { urls: ['*api/stats/evenement*', '*auth/v1/*', '*lisetlead.com/api/*'] });
    note('session posee', await js(`(()=>{const b=(o)=>btoa(JSON.stringify(o)).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');const exp=Math.floor(Date.now()/1000)+3600,id='00000000-0000-4000-8000-000000000001';const token=b({alg:'HS256',typ:'JWT'})+'.'+b({sub:id,exp,plan:'free',role:'authenticated',email:'essai@exemple.test'})+'.x';const user={id,aud:'authenticated',email:'essai@exemple.test',created_at:new Date().toISOString(),user_metadata:{},app_metadata:{}};localStorage.setItem('sb-wwpqbnjktkpdpdaekfdu-auth-token',JSON.stringify({access_token:token,refresh_token:'essai',token_type:'bearer',expires_in:3600,expires_at:exp,user}));localStorage.setItem('token',token);localStorage.setItem('user',JSON.stringify(user));setTimeout(()=>location.reload(),50);return 'ok'})()`));
    await dors(9000); photo('bibliotheque'); note('la bibliotheque, connecte', `${await chemin()} ${(await ecran()).slice(0, 300)}`, !!(await js("localStorage.getItem('token')")));
    await toucher('Avec Plus'); const fenetre = () => js("document.querySelector('.lel-offre')?.innerText.replace(/\\s+/g,' ')||''");
    const f = await jusqua(async () => { const t = await fenetre(); return /ne répond pas|Essayer|Passer à Plus/.test(t) ? t : ''; }, 25000); photo('fenetre-plus');
    note('la fenetre Plus s’ouvre dans l’appli', f || (await ecran()).slice(0, 300), /Lis et Lead Plus/i.test(f || '') && /Plus tard/.test(f || ''));
    // Aucun compte Google sur ce telephone : la boutique ne repond pas, et c'est dit.
    note('la boutique muette est dite', /Google Play ne répond pas pour l’instant/.test(await fenetre()) && /Réessayer/.test(await fenetre()) ? 'oui' : await fenetre(), /Google Play ne répond pas/.test(await fenetre()));
    sh('input keyevent 4'); await dors(2000); photo('fenetre-fermee');
    note('le bouton retour du telephone ferme la fenetre, et elle seule', `${await chemin()}, fenetre : ${(await fenetre()) ? 'encore la' : 'fermee'}`, (await chemin()) === '/library' && !(await fenetre()));
    // Un essai commence : la fenetre dit sa fin, et le telephone demande s'il peut l'annoncer.
    const jourDe = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
    const alarmes = () => Number(sh('dumpsys alarm | grep -c READING_REMINDER').trim()) || 0; const avantOui = alarmes();
    await js("void(window.dispatchEvent(new CustomEvent('lel-plus-ouvert',{detail:{ok:true,fin:new Date(Date.now()+7*864e5).toISOString(),essai:'59,99 € par an'}})))"); await dors(3000); photo('essai-commence');
    { const v = await fenetre(); note('essai commence : la fenetre dit sa fin', v, v.includes(`Votre essai se termine le ${jourDe(7)}.`) && v.includes(`Me prévenir le ${jourDe(5)}`)); }
    await toucher('Me prévenir le'); await dors(3000); photo('autorisation');
    sh('uiautomator dump /sdcard/u.xml'); const oui = sh('cat /sdcard/u.xml').match(/permission_allow_button"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (oui) sh(`input tap ${(+oui[1] + +oui[3]) / 2} ${(+oui[2] + +oui[4]) / 2}`); await dors(4000); photo('essai-rappel');
    { const v = await fenetre(); note('le telephone demande, puis le rappel est prevu', `${oui ? 'demande' : 'PAS DEMANDE'}, alarmes ${avantOui} puis ${alarmes()} : ${v}`, !!oui && alarmes() > avantOui && v.includes(`Un rappel viendra le ${jourDe(5)}.`)); }
    await toucher('Continuer'); await dors(1500); note('puis la fenetre se ferme', (await fenetre()) || 'fermee', !(await fenetre())); photo('essai-ferme');
    // Le compte ferme a clef, sans reseau pour le renouveler : le lecteur reste connecte.
    note('session perimee posee', await js("(()=>{const c='sb-wwpqbnjktkpdpdaekfdu-auth-token',s=JSON.parse(localStorage.getItem(c));s.expires_at=Math.floor(Date.now()/1000)-600;localStorage.setItem(c,JSON.stringify(s));setTimeout(()=>location.reload(),50);return 'ok'})()"));
    await dors(20000); photo('perimee'); note('sans reseau, le lecteur reste connecte', `jeton : ${(await js("!!localStorage.getItem('token')")) ? 'garde' : 'EFFACE'}, lecteur : ${(await js("!!localStorage.getItem('user')")) ? 'garde' : 'EFFACE'}`, !!(await js("!!localStorage.getItem('token')&&!!localStorage.getItem('user')")));
  } else if (PARTIE === 'rappels') {
    note('heure', heure('2026-12-23T12:00')); sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
    const etat = { v: 1, id: 'concentration', accueil: true, motif: 'temps', faits: { 1: '2026-12-23' }, actions: { 1: true }, heure: '07:30', essai: { fin: '2026-12-30T11:00:00.000Z', prix: '59,99 € par an' } };
    note('etat pose', await js(`localStorage.setItem('lel-mois', ${JSON.stringify(JSON.stringify(etat))});window.__TAURI_INTERNALS__.invoke('plugin:native-bridge|set_reading_reminders',{enabled:true,reminders:[]}).then(()=>'ok',e=>'ERR '+(e.message||e))`));
    await dors(8000); sh('input keyevent 3'); await dors(4000); sh(`am force-stop ${PKG}`); await dors(1000); sh(`am start -n ${ACT}`); await connecter(); await dors(7000); photo('programme'); note('ouverture', `${await chemin()} ${(await ecran()).slice(0, 220)}`, (await chemin()) === '/mois');
    note('rappels gardes par le telephone', sh(`cat /data/data/${PKG}/shared_prefs/readest_reading_reminders_v1.xml`).replace(/&quot;/g, '"').replace(/\s+/g, ' ').slice(0, 1500));
    const attendre = (ms = 60000) => jusqua(() => { const a = affichees(); return a.length ? a : null; }, ms);
    const suite = async (jour, avant, apres, attendu, nom, devant, puis = '') => {
      if (!devant) { sh('input keyevent 3'); await dors(2000); } note('heure', heure(`${jour}T${avant}`)); await dors(6000); note('rien avant l’heure', affichees(), affichees().length === 0);
      note('heure', heure(`${jour}T${apres}`)); const r = await attendre(); note(nom, r, r?.length === 1 && r[0] === attendu);
      sh('cmd statusbar expand-notifications'); await dors(2500); photo(nom.replace(/\W+/g, '-'));
      sh('uiautomator dump /sdcard/u.xml'); const u = sh('cat /sdcard/u.xml'); const b = u.match(new RegExp(`text="${attendu.split(' | ')[0].slice(0, 18)}[^"]*"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]`));
      if (b) sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`); else { sh('cmd statusbar collapse'); sh(`am start -n ${ACT}`); } await dors(8000); await connecter(); await dors(2500); note('un appui ouvre', `${await chemin()} ${(await ecran()).slice(0, 300)}`, !!b && (await chemin()) === '/mois' && (await ecran()).includes(puis)); photo(`${nom.replace(/\W+/g, '-')}-ouvert`);
    };
    await suite('2026-12-24', '07:24', '07:36', 'Séance 2 : Aller au bout de ce que vous commencez | 7 minutes, et c’est fait pour aujourd’hui.', 'rappel du 24');
    // L'appli devant, sur la bibliotheque : l'annonce vient quand meme, et un appui mene au bouton d'arret.
    await toucher('Ma bibliothèque'); await dors(5000); note('devant, sur la bibliotheque', await chemin(), (await chemin()) === '/library');
    await suite('2026-12-28', '07:24', '07:36', 'Votre essai se termine le 30 décembre | Si vous ne l’avez pas arrêté, votre abonnement commence ce jour-là : 59,99 € par an. Pour l’arrêter à temps, touchez ici aujourd’hui.', 'fin d’essai, appli devant', true, 'Arrêter dans Google Play');
    const plan = () => sh(`cat /data/data/${PKG}/shared_prefs/readest_reading_reminders_v1.xml`).replace(/&quot;/g, '"').replace(/\s+/g, ' ');
    const essaiPrevu = () => (plan().match(/"at":"[^"]*"|\d{13}|Votre essai se termine[^"]*/g) || []).join(' ').slice(0, 700);
    note('vue : plus d’annonce prevue', essaiPrevu(), !plan().includes('Votre essai se termine'));
    // L'annonce jamais vue (appli ouverte a la meme minute, telephone eteint) : l'appli la dit.
    note('annonce jamais vue', await js(`(()=>{const e=JSON.parse(localStorage.getItem('lel-mois'));e.accueil=false;delete e.essai.dit;localStorage.setItem('lel-mois',JSON.stringify(e));return e.essai})()`)); await dors(8000);
    sh('input keyevent 3'); await dors(2000); sh(`am force-stop ${PKG}`); note('heure', heure('2026-12-28T12:00')); sh(`am start -n ${ACT}`); await connecter(); await dors(9000); photo('annonce-par-l-appli');
    const dit = await ecran(); note('l’appli le dit elle-meme', `${await chemin()} ${(dit.match(/Votre essai.{0,120}/) || [dit.slice(0, 200)])[0]}`, /^\/(library)?$/.test(await chemin()) && dit.includes('Votre essai se termine le 30 décembre. Si vous ne l’avez pas arrêté, votre abonnement commence ce jour-là : 59,99 € par an.') && dit.includes('Continuer ou arrêter'));
    note('sinon le telephone le redira demain', essaiPrevu(), plan().includes('Votre essai se termine le 30'));
    await toucher('Fermer'); await dors(3000); note('fermee : plus rien a l’ecran, plus rien de prevu', essaiPrevu(), !(await ecran()).includes('Votre essai se termine') && !plan().includes('Votre essai se termine')); photo('annonce-fermee');
    sh('input keyevent 3'); await dors(2000); sh(`am start -n ${ACT}`); await dors(5000); note('au retour, elle ne revient pas', (await ecran()).slice(0, 160), !(await ecran()).includes('Votre essai se termine'));
  } else if (PARTIE === 'rappels-eteint') {
    // Un telephone eteint a l'heure du rappel. L'horloge qui saute rend le meme
    // service : les alarmes passees sonnent d'un coup, comme au rallumage.
    sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
    const garde = () => sh(`cat /data/data/${PKG}/shared_prefs/readest_reading_reminders_v1.xml`).replace(/&quot;/g, '"').replace(/\s+/g, ' ');
    const attendre = (ms = 60000) => jusqua(() => { const a = affichees(); return a.length ? a : null; }, ms);
    const SEANCE = /^(Séance 2 : |Votre séance 2 )/, FIN = /^Votre essai se termine le 30 décembre \| Si vous ne l’avez pas arrêté/;
    // L'appli ouverte a 9 h, le programme prevu, puis plus jamais rouverte.
    const poser = async (jour, h) => {
      sh(`am force-stop ${PKG}`); sh(`rm -f /data/data/${PKG}/shared_prefs/readest_reading_reminders_v1.xml`); sh('service call notification 1'); note('heure', heure(`${jour}T09:00`));
      sh(`am start -n ${ACT}`); await connecter(); await dors(6000);
      const etat = { v: 1, id: 'concentration', accueil: true, motif: 'temps', faits: { 1: '2026-12-23' }, actions: { 1: true }, heure: h, essai: { fin: '2026-12-30T11:00:00.000Z', prix: '59,99 € par an' } };
      note('etat pose', await js(`localStorage.setItem('lel-mois', ${JSON.stringify(JSON.stringify(etat))});window.__TAURI_INTERNALS__.invoke('plugin:native-bridge|set_reading_reminders',{enabled:true,reminders:[]}).then(()=>'ok',e=>'ERR '+(e.message||e))`));
      await dors(3000); sh('input keyevent 3'); await dors(3000); sh(`am force-stop ${PKG}`); await dors(1000); sh(`am start -n ${ACT}`); await connecter(); await dors(8000);
      const plan = garde(); note('programme', (plan.match(/"at":"[^"]*"|"until":"[^"]*"/g) || []).join(' '), plan.includes('"at":"2026-12-28T') && plan.includes('"until":"2026-12-30T12:00"'));
      sh('input keyevent 3'); await dors(4000); note('rien pour l’instant', affichees(), affichees().length === 0);
    };
    const venir = async (quand, nom, attendu) => { note('heure', heure(quand)); const a = await attendre(); await dors(4000); const v = affichees(); note(nom, v.length ? v : a, v.length === 1 && attendu.test(v[0])); sh('cmd statusbar expand-notifications'); await dors(2500); photo(nom.replace(/\W+/g, '-')); sh('cmd statusbar collapse'); await dors(1500); };
    // Eteint tout le 28, jour de l'annonce, et rallume le 29 a midi : elle vient.
    await poser('2026-12-27', '07:30');
    await venir('2026-12-29T12:00', 'eteint le jour de l’annonce : elle vient au rallumage', FIN);
    note('garde', (garde().match(/name="(?:handled|shown)_day">[^<]*/g) || []).join(' '));
    // Eteint le 27 au soir, rallume a minuit et demi : le rappel du 27 vient encore, et
    // l'annonce du 28 au soir n'est pas perdue pour autant.
    await poser('2026-12-27', '21:00');
    await venir('2026-12-28T00:30', 'eteint le soir : le rappel vient apres minuit', SEANCE);
    note('garde', (garde().match(/name="(?:handled|shown)_day">[^<]*/g) || []).join(' '));
    await venir('2026-12-28T20:50', 'rien de plus dans la journee', SEANCE);
    note('heure', heure('2026-12-28T21:06')); await jusqua(() => affichees().some((x) => FIN.test(x)), 90000); await dors(4000); const fin = affichees(); photo('annonce-le-soir'); note('l’annonce vient le soir meme', fin, fin.length === 1 && FIN.test(fin[0]));
    // Le lendemain : un seul rappel, et l'essai fini, plus rien.
    note('heure', heure('2026-12-29T21:06')); await jusqua(() => affichees().some((x) => SEANCE.test(x)), 90000); await dors(4000); const apres = affichees(); note('le lendemain, la seance', apres, apres.length === 1 && SEANCE.test(apres[0]));
  } else {
    await preparerPdf();
    const lire = async (nom) => {
      await dors(12000); await connecter(); await dors(4000); photo(nom); const c = await chemin();
      note(`${nom} : le PDF s’ouvre`, `${c} ${(await ecran()).slice(0, 160)}`, c === '/reader'); return c === '/reader';
    };
    if (PARTIE === 'pdf-mois') { note('ecran de depart', await chemin(), (await chemin()) === '/mois'); ouvrirPdf(); await lire('depuis le mois'); }
    else if (PARTIE === 'pdf-neuf') { sh(`pm clear ${PKG}`); await dors(2000); ouvrirPdf(); await lire('premier lancement'); }
    else {
      await toucher('J’ai déjà mes livres'); await dors(6000); photo('bibliotheque'); note('bibliotheque', `${await chemin()} ${(await ecran()).slice(0, 300)}`);
      if (await js("[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim()==='Passer')")) { await toucher('Passer'); await dors(1500); }
      // Douze fois de suite, une fois l'appli devant, une fois en arriere-plan comme
      // quand on touche un fichier dans une autre appli.
      let bons = 0; const detail = [];
      for (let k = 0; k < 12; k++) {
        if (k % 2) { sh('input keyevent 3'); await dors(3000); }
        ouvrirPdf(); const t = Date.now(); const ok = await jusqua(async () => (await chemin()) === '/reader', 15000);
        detail.push(`${k % 2 ? 'arriere-plan' : 'devant'} ${ok ? `ouvert en ${Math.round((Date.now() - t) / 100) / 10} s` : 'RIEN'}`); if (ok) bons++;
        await dors(3000);
        if (k < 11) { await js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>/biblioth/i.test(b.getAttribute('aria-label')||''));if(b)b.click()})()"); await dors(5000); }
      }
      note('le PDF s’ouvre', `${bons} fois sur 12 : ${detail.join(', ')}`, bons === 12);
      if (await lire('depuis la bibliotheque')) {
        sh('input tap 360 780'); await dors(2000); photo('pdf-outils'); note('boutons', String(await js("[...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>(b.getAttribute('aria-label')||b.innerText||b.title||'').replace(/\\s+/g,' ').trim()).filter(Boolean).join(' | ')")).slice(0, 700));
        await toucher('Écouter'); await dors(9000); photo('pdf-lu-1'); await dors(7000); photo('pdf-lu-2'); note('ecran pendant la lecture', (await ecran()).slice(0, 400));
        note('lecture vue par le telephone', (sh('dumpsys media_session').match(new RegExp(`${PKG}[\\s\\S]{0,1500}?state=PlaybackState \\{state=[^,]+, position=\\d+`)) || ['?'])[0].slice(-60));
      }
    }
  }
} catch (e) { rates++; note('ARRET', String(e.stack || e)); photo('arret'); }
fs.writeFileSync(`${S}/console.txt`, consoles.join('\n'));
const log = adb('logcat', '-d', '-v', 'brief'); fs.writeFileSync(`${S}/logcat.txt`, log);
note('plantages', [...new Set(log.split('\n').filter((l) => /FATAL EXCEPTION|InvalidDefinition|jackson.*Exception|No command|chromium.*(Uncaught|Error)/i.test(l)).map((l) => l.trim().slice(0, 220)))].slice(0, 15));
fs.writeFileSync(`${S}/resultat.txt`, R.join('\n') + `\n${rates} NON\n`);
process.exit(rates ? 1 : 0);
