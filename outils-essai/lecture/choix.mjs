// Ce qu'on choisit en lisant doit rester. On règle tout dans un livre, on ferme la page d'un coup, on rouvre ce livre
// puis un autre, et on compare ce que la page montre vraiment. Marche sur le site d'avant comme sur le code nouveau.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as pw from 'playwright';
import { importer, telephone } from './commun.mjs';

const essai = async (browser, moteur, width, height) => {
  const out = `sortie/choix-${moteur}-${width}x${height}`;
  mkdirSync(out, { recursive: true });
  const journal = [];
  const dire = (...a) => journal.push(a.join(' '));
  const ctx = await telephone(browser, moteur, width, height);
  let page;
  const ouvrir = async (url) => {
    page = await ctx.newPage();
    page.on('pageerror', (e) => dire('ERREUR PAGE', String(e).slice(0, 160)));
    if (!url) return;
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.locator('foliate-view').first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(3500);
  };
  const barres = async () => {
    const la = await page.evaluate(() => !!document.querySelector('.footer-bar:not(.pointer-events-none)'));
    if (la) return;
    await page.touchscreen.tap(width / 2, height / 2);
    await page.waitForTimeout(800);
  };
  const toucher = async (texte) => {
    const o = await page.evaluate((texte) => {
      const t = [...document.querySelectorAll('*')].find((e) => {
        const r = e.getBoundingClientRect();
        return e.childElementCount === 0 && e.textContent.trim() === texte && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 2 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      });
      const b = t?.closest('button, [role=button], label') || t;
      const r = b?.getBoundingClientRect();
      return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, texte);
    if (o) await page.touchscreen.tap(o.x, o.y);
    else dire(`introuvable : « ${texte} »`);
    await page.waitForTimeout(700);
    return !!o;
  };
  const fermer = async () => {
    for (let k = 0; k < 2; k++) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(350);
    }
  };
  // Ce que la page montre, et non ce qui est rangé.
  const page_ = () =>
    page.evaluate(() => {
      const v = document.querySelector('foliate-view');
      const p = (v?.renderer?.getContents?.() ?? [])
        .flatMap(({ doc }) => [...(doc?.querySelectorAll('p') ?? [])])
        .find((e) => e.textContent.trim().length > 40);
      const cs = p && p.ownerDocument.defaultView.getComputedStyle(p);
      const px = (x) => Math.round(parseFloat(x) * 10) / 10;
      return {
        'mode défilement': v?.renderer?.getAttribute('flow') === 'scrolled',
        'taille du texte': cs && px(cs.fontSize),
        interligne: cs && Math.round((parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)) * 100) / 100,
        marges: v?.renderer?.getAttribute('gap'),
      };
    });
  const ecoute = async () => {
    await barres();
    await toucher('Écouter');
    await page.waitForTimeout(4500);
    const bas = page.locator('[data-testid="tts-bar"]');
    if (await bas.count()) {
      const l = await bas.locator('button:visible').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label') || ''));
      const de = (mot) => (l.find((x) => x.startsWith(mot)) || '').slice(mot.length).trim();
      const minutes = de('Minuterie').match(/^(\d+):(\d\d)$/);
      return { vitesse: de('Vitesse'), minuterie: minutes ? `${Number(minutes[1]) + 1} min` : de('Minuterie') || 'aucune' };
    }
    // Avant : tout est dans le panneau, qu'on rouvre en touchant « Écouter » une deuxième fois.
    await barres();
    await toucher('Écouter');
    await page.waitForTimeout(1200);
    return page.evaluate(() => {
      const v = document.querySelector('[role=slider][aria-label="Vitesse"]');
      const choisi = [...document.querySelectorAll('button[aria-pressed=true]')].map((b) => b.textContent.trim());
      return { vitesse: v?.getAttribute('aria-valuetext') || '?', minuterie: choisi.find((t) => / min$|h/.test(t)) || 'aucune' };
    });
  };
  const etat = async (nom) => {
    // Un vrai paragraphe sous les yeux : la couverture n'en a pas.
    for (let k = 0; k < 14 && (await page_())['taille du texte'] == null; k++) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(450);
    }
    const e = { ...(await page_()), ...(await ecoute()) };
    await page.screenshot({ path: `${out}/${nom}.png` });
    await fermer();
    return e;
  };

  try {
    await ouvrir();
    const adresses = [];
    for (const f of ['livre.epub', 'autre.txt']) {
      await importer(page, f, dire);
      if (!/reader/.test(page.url())) await page.locator('.book-item, .bookitem-main, [role=button]:has(img)').first().click({ timeout: 8000 });
      await page.waitForURL(/reader/, { timeout: 30000 });
      await page.waitForTimeout(4000);
      await page.getByRole('button', { name: 'Passer' }).click({ timeout: 1500 }).catch(() => {});
      adresses.push(page.url());
    }
    dire('livres :', adresses[0] !== adresses[1] ? 'deux' : 'UN SEUL');
    const [a, b] = adresses;
    await page.close();

    await ouvrir(a);
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(400);
    }
    const depart = await etat('1-depart');
    dire('au départ      ', JSON.stringify(depart));
    await page.close();

    // Tout régler.
    await ouvrir(a);
    await barres();
    await toucher('Texte');
    const lignes = page.locator('input[type=range]:visible');
    const n = Math.min(3, await lignes.count());
    dire('lignes à régler :', n);
    for (let i = 0; i < n; i++) {
      const o = await lignes.nth(i).boundingBox();
      await page.mouse.click(o.x + o.width * 0.78, o.y + o.height / 2);
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: `${out}/2-texte.png` });
    await fermer();
    await barres();
    await page.locator(`button[aria-label^="Options d"][aria-label$="affichage"]:visible, [role=button][aria-label^="Options d"][aria-label$="affichage"]:visible`).first().click({ timeout: 4000 }).catch(() => dire('menu affichage introuvable'));
    await page.waitForTimeout(700);
    await toucher('Mode défilement');
    await page.screenshot({ path: `${out}/3-affichage.png` });
    await fermer();
    // L'écoute : la vitesse, puis le temps, l'un et l'autre à la molette quand elle existe.
    await ecoute();
    const bas = page.locator('[data-testid="tts-bar"]');
    const nouveau = (await bas.count()) > 0;
    // Au doigt d'abord (un vrai geste, dans Chromium), puis aux flèches : chaque cran demandé doit être pris.
    const doigt = moteur === 'chromium' ? await ctx.newCDPSession(page) : null;
    const molette = async (nom, crans, touche, fois) => {
      const m = page.locator(`[role=slider][aria-label="${nom}"]:visible`).first();
      if (!(await m.count())) return dire(`molette introuvable : ${nom}`);
      const lire = () => m.getAttribute('aria-valuetext');
      const suite = [await lire()];
      const o = await m.boundingBox();
      if (doigt && nouveau) {
        // (« synthesizeScrollGesture » ne fait rien dans ce navigateur sans écran : le doigt est posé puis tiré.)
        const [x, y] = [o.x + o.width / 2 + crans * 6, o.y + o.height / 2];
        const poser = (type, px) => doigt.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y }] });
        await poser('touchStart', x);
        for (let k = 1; k <= crans; k++) {
          await poser('touchMove', x - k * 12);
          await page.waitForTimeout(24);
        }
        await page.waitForTimeout(250);
        await poser('touchEnd');
        await page.waitForTimeout(900);
        suite.push(`au doigt, ${crans} crans : ${await lire()}`);
      }
      await m.focus();
      for (let i = 0; i < fois; i++) await page.keyboard.press(touche);
      await page.waitForTimeout(500);
      suite.push(`${fois} fois la flèche : ${await lire()}`);
      dire(`${nom} :`, suite.join(' → '));
    };
    if (nouveau) {
      await bas.locator('button:visible').last().click();
      await page.waitForTimeout(1000);
      await page.locator('#tts-tab-speed').click();
      await page.waitForTimeout(500);
    }
    await molette('Vitesse', 12, 'ArrowRight', 5);
    await page.waitForTimeout(300);
    if (nouveau) {
      await page.locator('#tts-tab-timer').click();
      await page.waitForTimeout(500);
      await molette('Minuterie', 16, 'ArrowRight', 7);
    } else await toucher('45 min');
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/4-ecoute.png` });
    // D'un coup, sans rien refermer.
    await page.close();

    await ouvrir(a);
    const meme = await etat('5-meme-livre');
    dire('rouvert        ', JSON.stringify(meme));
    await page.close();
    await ouvrir(b);
    const autre = await etat('6-autre-livre');
    dire('un autre livre ', JSON.stringify(autre));
    await page.close();
    dire('');
    for (const k of Object.keys(depart)) {
      const change = meme[k] !== depart[k];
      // Le texte d'un autre livre a sa propre taille de paragraphe : on ne compare que ce que la page impose.
      dire(`${change ? 'GARDÉ' : 'PERDU'} ${autre[k] === meme[k] && change ? 'et repris par l’autre livre' : change ? `mais autre livre = ${autre[k]}` : ''} : ${k} (${depart[k]} → ${meme[k]})`);
    }
    // « Traduire », allumé dans un livre anglais : le prochain, jamais ouvert, s'ouvre traduit.
    const traduit = () => page.evaluate(() => !!document.querySelector('.lel-tuto-traduire svg.lel-accent-text'));
    await ouvrir(a);
    await barres();
    await page.locator('.lel-tuto-traduire:visible').first().click({ timeout: 4000 }).catch(() => dire('« Traduire » introuvable'));
    await page.waitForTimeout(1500);
    dire('traduction du premier livre :', (await traduit()) ? 'allumée' : 'éteinte');
    writeFileSync('troisieme.txt', `Another beginning\n\n${readFileSync('autre.txt', 'utf-8')}`);
    await importer(page, 'troisieme.txt', dire);
    if (!/reader/.test(page.url())) await page.locator('.book-item, .bookitem-main, [role=button]:has(img)').first().click({ timeout: 8000 });
    await page.waitForURL(/reader/, { timeout: 30000 });
    await page.waitForTimeout(4000);
    await barres();
    dire('un livre jamais ouvert      :', adresses.includes(page.url()) ? 'MÊME LIVRE' : (await traduit()) ? 'traduit d’office' : 'À RALLUMER');
    await page.screenshot({ path: `${out}/7-troisieme-livre.png` });
  } catch (e) {
    dire('ARRÊT', String(e).slice(0, 300));
    await page?.screenshot({ path: `${out}/99-arret.png` }).catch(() => {});
  }
  writeFileSync(`${out}/journal.txt`, journal.join('\n'));
  await ctx.close();
  console.log(`\n######## ${out}\n${journal.join('\n')}`);
};

await Promise.all(
  (process.env.MOTEURS || 'webkit chromium').split(' ').map(async (moteur) => {
    const nav = await pw[moteur].launch(moteur === 'chromium' ? { args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] } : {});
    await essai(nav, moteur, 390, 844);
    await nav.close();
  }),
);
