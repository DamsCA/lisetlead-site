// Essaie l'appli construite sur un emulateur : demarrage, page, et chaque
// commande native appelee depuis la page, comme le fait le site.
import http from 'node:http';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const PKG = 'com.lisetlead.app', ACT = `${PKG}/com.bilingify.readest.MainActivity`;
const PARTIE = process.env.PARTIE || 'tout';
const S = 'sortie'; fs.mkdirSync(S, { recursive: true });
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 60000 }); return (r.stdout || '') + (r.stderr || ''); };
const sh = (c) => adb('shell', c);
const dors = (ms) => new Promise((r) => setTimeout(r, ms));
const photo = (n) => { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }); fs.writeFileSync(`${S}/${n}.png`, r.stdout); };
const devant = () => (sh('dumpsys activity activities').match(/topResumedActivity=.*? ([\w.]+\/[\w.$]+)/) || [])[1] || '?';
const R = { appareil: sh('getprop ro.build.version.sdk').trim() + ' ' + sh('getprop ro.product.cpu.abilist').trim(), commandes: {}, faits: {} };
const json = (path) => new Promise((ok, ko) => { const q = http.get({ host: '127.0.0.1', port: 9333, path, headers: { Host: 'localhost' } }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { ok(JSON.parse(d)); } catch (e) { ko(e); } }); }); q.on('error', ko); q.setTimeout(5000, () => q.destroy(new Error('delai'))); });

// Hors ligne au depart : l'audience du site ne doit pas compter cet essai.
sh('svc wifi disable'); sh('svc data disable'); await dors(2000);
sh('logcat -c'); sh('svc power stayon true');
const t0 = Date.now(); console.log(sh(`am start -W -n ${ACT}`));
let ws, n = 1; const att = new Map();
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
          for (const [method, params] of [['Page.enable', {}], ['Network.enable', {}],
            ['Network.setBlockedURLs', { urls: ['*api/stats/evenement*'] }],
            ['Page.addScriptToEvaluateOnNewDocument', { source: "(()=>{const b=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=(u,d)=>String(u).includes('stats/evenement')?true:b(u,d);const f=window.fetch;window.fetch=(u,o)=>String(u&&u.url||u).includes('stats/evenement')?Promise.resolve(new Response('{}')):f(u,o)})()" }]])
            ws.send(JSON.stringify({ id: n++, method, params }));
          return p.url;
        }
      } catch {}
    }
    await dors(1500);
  }
  throw new Error('pas de page');
}
const js = (e, d = 20000) => Promise.race([new Promise((ok) => { const id = n++; att.set(id, (m) => ok(m.result?.exceptionDetails ? 'EXC ' + (m.result.exceptionDetails.exception?.description || '').slice(0, 300) : m.result?.result?.value)); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })); }), dors(d).then(() => 'DELAI')]);
const appel = async (cmd, args = {}, d = 8000) => {
  const v = await js(`Promise.race([window.__TAURI_INTERNALS__.invoke('plugin:${cmd}', ${JSON.stringify(args)}).then(v=>({ok:v===undefined?null:v}),e=>({err:String(e&&e.message||e)})),new Promise(r=>setTimeout(()=>r({delai:true}),${d}))])`, d + 4000);
  let t = JSON.stringify(v) ?? 'undefined'; if (t.length > 260) t = t.slice(0, 260) + `… (${t.length})`;
  R.commandes[cmd + (args.directory ? ' ' + args.directory : '')] = t; return v;
};
const ecoute = (plugin, ev) => js(`(async()=>{window.__ev=window.__ev||{};const k='${plugin}/${ev}';const id=__TAURI_INTERNALS__.transformCallback(m=>{(window.__ev[k]=window.__ev[k]||[]).push(JSON.stringify(m).slice(0,160))});try{await __TAURI_INTERNALS__.invoke('plugin:${plugin}|register_listener',{event:'${ev}',handler:'__CHANNEL__:'+id});return 'ok'}catch(e){return 'ERR '+(e.message||e)}})()`);
const recus = (k) => js(`(window.__ev&&window.__ev['${k}'])||[]`);

try {
  R.faits.url = await connecter(); R.faits.secondes_avant_page = Math.round((Date.now() - t0) / 1000);
  await dors(1500); sh('svc wifi enable'); sh('svc data enable'); await dors(6000); await js('void(location.reload())'); await dors(4000);
  R.faits.audience_neutralisee = await js("navigator.sendBeacon.toString().includes('stats/evenement')");
  await dors(12000); photo('1-ouverture');
  R.faits.agent = await js('navigator.userAgent');
  R.faits.texte = ((await js('document.body.innerText')) || '').replace(/\s+/g, ' ').slice(0, 400);
  const p = (o) => ({ payload: o });
  const CHAINES = [[/passphrase|keychain/], [/brightness/], [/iap_/], [/^native-tts/], [/clipboard/], [/haptics/], [/resolve_directory/], [/orientation|system_ui|safe_area|status_bar/]];
  const COMMANDES = [
    ['native-bridge|get_safe_area_insets'], ['native-bridge|get_status_bar_height'], ['native-bridge|get_sys_fonts_list'],
    ['native-bridge|get_screen_brightness'], ['native-bridge|set_screen_brightness', p({ brightness: 0.5 })],
    ['native-bridge|set_system_ui_visibility', p({ visible: true, darkMode: false })],
    ['native-bridge|intercept_keys', p({ volumeKeys: true, backKey: false })],
    ['native-bridge|lock_screen_orientation', p({ orientation: 'portrait' })],
    ['native-bridge|get_external_sdcard_path'], ['native-bridge|checkPermissions'],
    ['native-bridge|copy_uri_to_path', p({ uri: 'content://rien/1', dst: '/rien/x' })],
    ['native-bridge|save_image_to_gallery', p({ srcPath: '/rien.png', fileName: 'x.png', mimeType: 'image/png' })],
    ['native-bridge|is_sync_keychain_available'], ['native-bridge|set_sync_passphrase', p({ passphrase: 'essai-local' })],
    ['native-bridge|get_sync_passphrase'], ['native-bridge|clear_sync_passphrase'],
    ['native-bridge|iap_is_available'], ['native-bridge|iap_initialize', p({})],
    ['native-bridge|iap_fetch_products', p({ productIds: ['lisetlead_plus:mensuel', 'lisetlead_plus:annuel'] })],
    ['native-bridge|iap_purchase_product', p({ productId: 'inconnu' })], ['native-bridge|iap_restore_purchases'],
    ['native-tts|init'], ['native-tts|checkPermissions'], ['native-tts|get_all_voices'],
    ['native-tts|set_rate', p({ rate: 1.2 })], ['native-tts|set_pitch', p({ pitch: 1 })], ['native-tts|set_voice', p({ voice: 'fr-fr-x-vlf-local' })],
    ['device-info|get_device_info'], ['device-info|get_battery_info'], ['device-info|get_network_info'], ['device-info|get_storage_info'], ['device-info|get_display_info'],
    ['clipboard-manager|write_text', { label: 'essai', text: 'bonjour' }], ['clipboard-manager|read_text'],
    ['haptics|vibrate', { duration: 20 }], ['haptics|impact_feedback', { style: 'medium' }], ['haptics|notification_feedback', { type: 'success' }], ['haptics|selection_feedback'],
    ['biometric|status'], ['deep-link|get_current'], ['os|locale'],
    ['path|resolve_directory', { directory: 14 }], ['path|resolve_directory', { directory: 16 }],
    ['turso|ping', p({ value: 'x' })], ['sign-in-with-apple|ping', p({ value: 'x' })],
  ];
  const rang = ([c]) => { const k = CHAINES.findIndex(([m]) => m.test(c)); return k < 0 ? c : k; };
  const chaines = Object.values(Object.groupBy(COMMANDES, rang));
  if (PARTIE !== 'parcours') await Promise.all(chaines.map(async (l) => { for (const [c, a] of l) await appel(c, a || {}); }));

  if (PARTIE !== 'parcours') {
  // Evenements : enregistrement d'un ecouteur, puis un partage venu d'une autre appli.
  R.faits.ecouteurs = { tts: await ecoute('native-tts', 'tts_events'), partage: await ecoute('native-bridge', 'shared-intent'), lecture: await ecoute('native-tts', 'media-session-play') };
  await appel('native-tts|speak', p({ text: 'bonjour a tous', preload: false })); await dors(4000);
  R.faits.evenements_tts = await recus('native-tts/tts_events');
  await appel('native-tts|stop');
  sh(`am start -n ${ACT} -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT https://example.com/essai`); await dors(3000);
  R.faits.evenement_partage = await recus('native-bridge/shared-intent');

  // Notifications : la demande d'autorisation, acceptee a l'ecran, puis la lecture en cours.
  const demande = appel('native-tts|requestPermissions', { permissions: ['postNotification'] }, 25000); await dors(4000);
  R.faits.demande_notifications = devant(); photo('2-demande-notifications');
  sh('uiautomator dump /sdcard/u.xml'); const u = sh('cat /sdcard/u.xml');
  const b = u.match(/permission_allow_button"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
  if (b) sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`);
  await demande;
  await appel('native-tts|set_media_session_active', p({ active: true, keepAppInForeground: true, notificationTitle: 'Essai', notificationText: 'Lecture', foregroundServiceTitle: 'Essai', foregroundServiceText: 'Lecture' })); await dors(1500);
  await appel('native-tts|update_media_session_metadata', p({ title: 'Titre essai', artist: 'Auteur', album: 'Livre' }));
  await appel('native-tts|update_media_session_state', p({ playing: true, position: 1000, duration: 60000 })); await dors(2500);
  R.faits.session_media = (sh('dumpsys media_session').match(new RegExp(`package=${PKG}[\\s\\S]{0,600}?description=[^\\n]*`)) || [''])[0].split('\n').filter((l) => /active=|state=|description=/.test(l)).map((l) => l.trim().replace(/(updated|position|buffered position)=\d+/g, '$1=#'));
  R.faits.session_media_brut = sh('dumpsys media_session').split('\n').filter((l) => l.includes(PKG)).map((l) => l.trim().slice(0, 160)).slice(0, 6);
  R.faits.notification = (sh('dumpsys notification --noredact').match(new RegExp(`pkg=${PKG}`, 'g')) || []).length > 0;
  await appel('native-tts|set_media_session_active', p({ active: false, keepAppInForeground: false }));

  // Choix d'un fichier (retour par « activity callback »).
  const choix = appel('dialog|open', { options: { multiple: false, directory: false } }, 20000); await dors(4000);
  R.faits.choix_fichier = devant(); photo('3-choix-fichier'); sh('input keyevent 4'); await choix; await dors(1500);

  // Connexion : l'onglet du navigateur s'ouvre, puis le retour rend l'adresse a la page.
  const cnx = appel('native-bridge|auth_with_custom_tab', p({ authUrl: 'https://example.com/' }), 30000); await dors(6000);
  R.faits.connexion_navigateur = devant(); photo('4-connexion');
  sh(`am start -n ${ACT} -a android.intent.action.VIEW -d "readest://auth-callback?essai=1"`); await cnx; await dors(1500);
  sh(`am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d "lisetlead://connexion?essai=2" ${PKG}`); await dors(2500);
  R.faits.retour_connexion_app = devant();
  R.faits.lien_recu = await js(`__TAURI_INTERNALS__.invoke('plugin:deep-link|get_current').then(v=>JSON.stringify(v),e=>'ERR '+(e.message||e))`);

  }
  if (PARTIE !== 'commandes') {
  // Pages de l'appli, puis un vrai livre ouvert depuis Decouvrir.
  await connecter().catch(() => {});
  for (const page of ['library', 'decouvrir', 'user', 'defi']) {
    await js(`void(location.href='/${page}')`); await dors(9000); await connecter().catch(() => {});
    R.faits['page_' + page] = ((await js('document.body.innerText')) || '').replace(/\s+/g, ' ').slice(0, 300); photo('5-' + page);
  }
  // Un vrai livre, ouvert comme depuis le gestionnaire de fichiers (« Ouvrir avec »).
  adb('push', 'apps/readest-app/src/__tests__/fixtures/data/sample-alice.epub', '/sdcard/Download/essai-alice.epub');
  sh('content call --uri content://media --method scan_volume --arg external_primary'); await dors(3000);
  const id = (sh(`content query --uri content://media/external/file --projection _id:_display_name --where "_display_name='essai-alice.epub'"`).match(/_id=(\d+)/) || [])[1];
  R.faits.livre_fichier = id || 'introuvable';
  await js("void(location.href='/library')"); await dors(9000); await connecter().catch(() => {});
  R.faits.livre_ouverture = sh(`am start -n ${ACT} -a android.intent.action.VIEW -d content://media/external/file/${id} -t application/epub+zip --grant-read-uri-permission`).trim().slice(0, 300);
  await dors(20000); await connecter().catch(() => {});
  R.faits.livre_adresse = await js('location.pathname+location.search.slice(0,12)'); photo('6-livre');
  sh('input tap 300 330'); await dors(3000); sh('input tap 300 330'); await dors(4000); photo('7-livre-suite');
  sh('uiautomator dump /sdcard/l.xml'); R.faits.livre_texte = [...sh('cat /sdcard/l.xml').matchAll(/text="([^"]{12,})"/g)].map((m) => m[1]).join(' / ').slice(0, 500);

  R.faits.boutons_decouvrir = await js(`fetch('/decouvrir').then(r=>r.status+' '+r.url)`);
  }
} catch (e) { R.arret = String(e.stack || e); photo('9-arret'); }
R.faits.vivante = !!sh(`pidof ${PKG}`).trim();
const log = adb('logcat', '-d', '-v', 'brief'); fs.writeFileSync(`${S}/logcat.txt`, log);
R.erreurs = [...new Set(log.split('\n').filter((l) => /FATAL EXCEPTION|ClassNotFound|NoSuchMethod|NoSuchField|NoClassDefFound|UnsatisfiedLink|InvalidDefinition|jackson.*Exception|No command|JNI DETECTED/i.test(l)).map((l) => l.trim().replace(/\(\s*\d+\)/, '').slice(0, 240)))].slice(0, 40);
fs.writeFileSync(`${S}/resultat.json`, JSON.stringify(R, null, 1)); console.log(JSON.stringify(R, null, 1));
// Une commande sans reponse est un echec : le 23/12, 53 « DELAI » sur 53 (appli
// figee) etaient passes pour un succes.
const muettes = Object.entries(R.commandes || {}).filter(([, v]) => String(v).includes('DELAI')).map(([c]) => c);
console.log(`commandes sans reponse : ${muettes.length} ${muettes.join(', ')}`);
process.exit(muettes.length ? 1 : 0);
