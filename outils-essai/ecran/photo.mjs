// Photographie chaque page figee dans les moteurs de Safari et de Chrome, et mesure le bouton.
import { readFileSync, mkdirSync } from 'node:fs';
import * as pw from 'playwright';
const { BASE, NOM } = process.env;
mkdirSync('sortie', { recursive: true });
const cas = JSON.parse(readFileSync('pages/cas.json', 'utf-8'));
for (const moteur of (process.env.MOTEURS || 'webkit').split(' ')) {
  const b = await pw[moteur].launch();
  console.log(`#### ${NOM} ${moteur} ${b.version()}`);
  for (const [cle, [w, h, direct]] of Object.entries(cas)) {
    // direct : { url, appareil } = une page en ligne, ouverte comme par ce telephone, sans compter dans l'audience.
    const c = await b.newContext({ ...(direct && { ...pw.devices[direct.appareil], locale: 'fr-FR' }), viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    if (direct) {
      // La fenetre des cadeaux et la visite guidee sont deja fermees : on voit la page elle-meme.
      await c.addInitScript(() => { localStorage.setItem('lel-moi', '1'); localStorage.setItem('lel-tutoriel-vu:visiteur', '1'); sessionStorage.setItem('lel-invitation-fermee', '1'); });
      await c.route(/\/api\/stats\//, (r) => r.abort());
    }
    const p = await c.newPage();
    const erreurs = [];
    p.on('pageerror', (e) => erreurs.push(String(e).slice(0, 160)));
    await p.goto(direct?.url ?? `${BASE}/${cle}.html`, { waitUntil: 'load' });
    await p.waitForTimeout(500);
    if (direct) {
      const pret = await p.waitForFunction(() => [...document.querySelectorAll('button')].some((e) => /^Import/.test(e.textContent)), null, { timeout: 25000 }).then(() => true, () => false);
      await p.waitForTimeout(1500);
      if (!pret) {
        console.log(cle.padEnd(20), 'pas de bibliotheque vide ici :', p.url(), (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 260), erreurs.join(' | '));
        await p.screenshot({ path: `sortie/${NOM}-${moteur}-${cle}.png` });
        await c.close();
        continue;
      }
    }
    const m = await p.evaluate(() => {
      const r = (x) => x.map((v) => Math.round(v));
      const trouve = (t) => [...document.querySelectorAll('button')].find((e) => t.test(e.textContent));
      const e = trouve(/^Import/);
      const a = e.getBoundingClientRect();
      const n = document.querySelector('nav')?.getBoundingClientRect() ?? { top: innerHeight, bottom: innerHeight };
      const l = trouve(/^(Connectez|Sign in)/)?.getBoundingClientRect();
      const c = document.querySelector('.hero.drop-zone') ?? document.querySelector('.hero');
      const carte = trouve(/^Un livre en/)?.getBoundingClientRect();
      const titre = document.querySelector('[role=banner]')?.getBoundingClientRect() ?? { bottom: 0 };
      const vu = [0.15, 0.5, 0.85].filter((k) => {
        const s = document.elementFromPoint(a.left + a.width / 2, a.top + a.height * k);
        return s && (s === e || e.contains(s));
      }).length;
      const mesure = { espace: carte && Math.round(carte.top - titre.bottom), carte: carte && r([carte.left, carte.top, carte.right, carte.bottom]), icone: r([(document.querySelector('.hero-content svg.text-base-content\\/60') ?? e).getBoundingClientRect().top])[0], bouton: r([a.top, a.bottom]), barre: r([n.top, n.bottom]), lien: l && r([l.top, l.bottom]), bloc: Math.round(c.getBoundingClientRect().height), defile: c.scrollHeight - c.clientHeight, vu: `${vu}/3` };
      // Tout en bas de la page : ce qui reste encore derriere la barre.
      c.scrollTop = 99999;
      const fin = (trouve(/^(Connectez|Sign in)/) ?? e).getBoundingClientRect().bottom;
      mesure.enBas = fin <= n.top ? 'tout se voit' : `cache de ${Math.round(fin - n.top)}`;
      c.scrollTop = 0;
      return mesure;
    });
    console.log(cle.padEnd(20), JSON.stringify(m), erreurs.join(' | '));
    await p.screenshot({ path: `sortie/${NOM}-${moteur}-${cle}.png` });
    await c.close();
  }
  await b.close();
}
