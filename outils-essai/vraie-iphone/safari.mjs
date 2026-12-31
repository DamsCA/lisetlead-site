// Le vrai Safari d'un iPhone simulé, conduit par safaridriver : on touche la fenêtre d'accueil comme un lecteur (servir.sh doit tourner).
//   IPHONE=<udid> node safari.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const S = 'sortie/safari'; mkdirSync(S, { recursive: true }); const B = 'http://localhost:3000', W = 'http://localhost:4723'; const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let rates = 0; const note = (nom, vu, bon) => { if (bon === false) rates++; console.log(`${bon === undefined ? '   ' : bon ? 'OK ' : 'NON'} Safari iPhone, ${nom} : ${vu}`); };
const pilote = spawn('safaridriver', ['-p', '4723'], { stdio: ['ignore', 'inherit', 'inherit'] }); pilote.on('exit', (c) => console.log(`    safaridriver s'est arrêté : ${c}`));
// Sur un Mac lent, il met plus d'une seconde et demie à répondre (31/12 : « fetch failed » partout).
for (let i = 0; i < 120; i++) { try { if ((await fetch(`${W}/status`)).ok) { console.log(`    safaridriver répond après ${i} s`); break; } } catch {} await pause(1000); }
const w = async (methode, chemin, corps) => { const r = await fetch(W + chemin, { method: methode, headers: { 'content-type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined, signal: AbortSignal.timeout(280000) }); const j = await r.json(); if (j.value && j.value.error) throw new Error(`${j.value.error} ${String(j.value.message).slice(0, 200)}`); return j.value; };
const essai = async (nom, chemin, f) => {
  let s; const depuis = Date.now();
  try {
    s = await w('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': process.env.IPHONE } } });
    const id = s.sessionId; const p = {
      aller: (c) => w('POST', `/session/${id}/url`, { url: B + c }), dire: (js, ...a) => w('POST', `/session/${id}/execute/sync`, { script: js, args: a }), adresse: () => w('GET', `/session/${id}/url`),
      photo: async (n) => writeFileSync(`${S}/${nom}-${n}.png`, Buffer.from(await w('GET', `/session/${id}/screenshot`), 'base64')),
      toucher: async (choix) => { const e = await w('POST', `/session/${id}/execute/sync`, { script: "var a=document.querySelector('lel-accueil');return (a&&a.shadowRoot.querySelector(arguments[0]))||document.querySelector(arguments[0])", args: [choix] }); await w('POST', `/session/${id}/element/${Object.values(e)[0]}/click`, {}); },
      attendre: async (js, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await p.dire(js)) return Date.now() - t; } catch {} await pause(250); } throw new Error(`rien après ${ms} ms : ${js.slice(0, 80)}`); },
      compte: async () => (await (await fetch(`${B}/__compteurs?id=appareil`)).json()).filter((c) => c.t >= depuis).map((c) => c.e),
    };
    await p.aller(chemin); await f(p);
  } catch (e) { note(nom, String(e).slice(0, 260), false); } finally { if (s) await w('DELETE', `/session/${s.sessionId}`).catch(() => {}); }
};
const FENETRE = "return !!document.querySelector('lel-accueil')", PRETE = "var a=document.querySelector('lel-accueil');return !!a&&!/attend/.test(a.className)", TOUR = "return !!document.querySelector('[aria-label=\"Découvrir Lis et Lead\"]')";
const fois = (l, e) => l.filter((x) => x === e).length;
await essai('plus-tard', '/', async (p) => {
  await p.attendre(FENETRE); await p.attendre(PRETE, 240000); await pause(3000); await p.photo('1-fenetre'); const v = await p.dire("var t=document.querySelectorAll('lel-accueil');return [t.length,t[0].className,t[0].shadowRoot.querySelector('.titre').textContent].join(' · ')"); note('la fenêtre', v, /^1 · iphone · /.test(v));
  await p.toucher('.plus-tard'); await p.attendre(TOUR); await pause(1200); await p.photo('2-visite-guidee'); const k = await p.compte(); note('« Plus tard » : la visite guidée', k.join(' '), !(await p.dire(FENETRE)) && fois(k, 'vue') === 1 && fois(k, 'invitation_vue') === 1 && fois(k, 'invitation_fermee') === 1 && !fois(k, 'erreur_js'));
});
await essai('email', '/', async (p) => {
  await p.attendre(FENETRE); await p.attendre(PRETE, 240000); await p.toucher('.voie[href]'); await p.attendre("return !!document.querySelector('input[type=email]')", 40000); await pause(500); const k = await p.compte(); await p.photo('1-inscription'); note('E-mail : la page d’inscription', `${await p.adresse()} ${k.join(' ')}`, fois(k, 'invitation_email') === 1);
});
await essai('app-store', '/', async (p) => {
  await p.attendre(FENETRE); await p.toucher('.or .bouton'); await pause(7000); const k = await p.compte(); const a = await p.adresse().catch((e) => String(e).slice(0, 80)); await p.photo('1-app-store').catch(() => {}); note('le bouton doré, touché tout de suite', `${a} ${k.join(' ')}`, fois(k, 'invitation_app_store') === 1 && /apps\.apple\.com|App Store/.test(a) ? true : fois(k, 'invitation_app_store') === 1 ? undefined : false);
});
await essai('apple', '/', async (p) => { await p.attendre(FENETRE); await p.toucher('[data-geste="apple"]'); await p.attendre("return location.host!=='localhost:3000'", 60000); const k = await p.compte(); const a = await p.adresse(); note('Apple, touché tout de suite', `${new URL(a).host} ${k.join(' ')}`, /appleid\.apple\.com/.test(a) && fois(k, 'invitation_apple') === 1); });
pilote.kill(); console.log(rates ? `${rates} point(s) à revoir` : 'TOUT EST BON'); process.exit(rates ? 1 : 0);
