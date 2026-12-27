// Photographie chaque page figee dans les moteurs de Safari et de Chrome, et mesure le bouton.
import { readFileSync, mkdirSync } from 'node:fs';
import * as pw from 'playwright';
const { BASE, NOM } = process.env;
mkdirSync('sortie', { recursive: true });
const cas = JSON.parse(readFileSync('pages/cas.json', 'utf-8'));
for (const moteur of (process.env.MOTEURS || 'webkit').split(' ')) {
  const b = await pw[moteur].launch();
  console.log(`#### ${NOM} ${moteur} ${b.version()}`);
  for (const [cle, [w, h]] of Object.entries(cas)) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await p.goto(`${BASE}/${cle}.html`, { waitUntil: 'load' });
    await p.waitForTimeout(500);
    const m = await p.evaluate(() => {
      const r = (x) => x.map((v) => Math.round(v));
      const trouve = (t) => [...document.querySelectorAll('button')].find((e) => t.test(e.textContent));
      const e = trouve(/^Import/);
      const a = e.getBoundingClientRect();
      const n = document.querySelector('nav').getBoundingClientRect();
      const l = trouve(/^(Connectez|Sign in)/)?.getBoundingClientRect();
      const c = document.querySelector('.hero');
      const vu = [0.15, 0.5, 0.85].filter((k) => {
        const s = document.elementFromPoint(a.left + a.width / 2, a.top + a.height * k);
        return s && (s === e || e.contains(s));
      }).length;
      return { bouton: r([a.top, a.bottom]), barre: r([n.top, n.bottom]), lien: l && r([l.top, l.bottom]), bloc: Math.round(c.getBoundingClientRect().height), defile: c.scrollHeight - c.clientHeight, vu: `${vu}/3` };
    });
    console.log(cle.padEnd(20), JSON.stringify(m));
    await p.screenshot({ path: `sortie/${NOM}-${moteur}-${cle}.png` });
    await p.close();
  }
  await b.close();
}
