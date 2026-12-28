// Photographie chaque écran du mode lecture (et le classement) au format téléphone, dans les moteurs de Safari et
// de Chrome, et relève ce qui est coupé, hors écran, ou trop petit pour le doigt. Lancé chez GitHub par pousser.sh.
//   BASE=https://lisetlead.com TAILLES="390x844" MOTEURS="webkit chromium" EPUB=livre.epub node ecrans.mjs
// Rien n'est compté dans l'audience (cookie lel_moi, /api/stats coupé).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as pw from 'playwright';
import { base, importer, telephone } from './commun.mjs';
const EPUB = process.env.EPUB;
// De faux lecteurs à la place du vrai classement : premier, 34e, simple visiteur.
const DEFIS = ['classement', 'classement-loin', 'classement-visiteur']
  .filter((n) => existsSync(`${n}.json`))
  .map((n) => [n, readFileSync(`${n}.json`, 'utf-8')]);
const QUOI = process.env.QUOI || 'tout'; // tout, classement, lecture (page, barres, écoute), reste, ou une partie du reste : bulles, panneaux, reglages
const RESTE = ['bulles', 'panneaux', 'reglages'];
const fait = (partie) => QUOI === 'tout' || QUOI === 'reste' || QUOI === partie;
const SOMBRE = process.env.SOMBRE === '1';
const tour = async (browser, moteur, width, height) => {
const out = `sortie/${moteur}-${width}x${height}${SOMBRE ? '-sombre' : ''}`;
mkdirSync(out, { recursive: true });
const ctx = await telephone(browser, moteur, width, height, SOMBRE);
let defi = DEFIS[0]?.[1];
await ctx.route('**/api/defi/classement', (r) => (defi ? r.fulfill({ contentType: 'application/json', body: defi }) : r.continue()));
const page = await ctx.newPage();
const journal = [];
const dire = (...a) => journal.push(a.join(' '));
page.on('pageerror', (e) => dire('ERREUR PAGE', String(e).slice(0, 200)));
page.on('console', (m) => {
  if (/warn|error/.test(m.type()) && /voice|speech|tts/i.test(m.text())) dire('  console :', m.text().replace(/\s+/g, ' ').slice(0, 160));
});

const detect = () => {
  const vw = document.documentElement.clientWidth;
  const found = [];
  const own = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) return false;
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05) return false;
    }
    return true;
  };
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('foliate-view, iframe') || !visible(el) || !own(el)) continue;
    const r = el.getBoundingClientRect();
    const t = (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    const cs = getComputedStyle(el);
    if (r.left < -1 || r.right > vw + 1) found.push(`hors écran : « ${t} » (${Math.round(r.left)}→${Math.round(r.right)})`);
    if (el.scrollWidth > el.clientWidth + 1 && (cs.textOverflow === 'ellipsis' || cs.overflowX === 'hidden') && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName))
      found.push(`tronqué : « ${t} » (${el.clientWidth}/${el.scrollWidth})`);
    if (cs.webkitLineClamp && cs.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 2) found.push(`coupé en hauteur : « ${t} »`);
    if (parseFloat(cs.fontSize) < 11) found.push(`petit texte ${cs.fontSize} : « ${t} »`);
  }
  for (const b of document.querySelectorAll('button, [role=button], a[href], input[type=checkbox]')) {
    if (b.closest('foliate-view, iframe') || !visible(b)) continue;
    const r = b.getBoundingClientRect();
    if (Math.min(r.width, r.height) < 32)
      found.push(`petite cible ${Math.round(r.width)}×${Math.round(r.height)} : ${(b.getAttribute('aria-label') || b.innerText || b.tagName).trim().slice(0, 40)}`);
  }
  // Une feuille plus large qu'elle-même : elle glisse de côté dès qu'on amène un de ses boutons en vue.
  for (const box of document.querySelectorAll('dialog[open] .modal-box, .sidebar-container, .notebook-container, .footer-bar')) {
    if (!visible(box) || (box.scrollWidth <= box.clientWidth + 1 && !box.scrollLeft)) continue;
    const bord = box.getBoundingClientRect().left - box.scrollLeft + box.clientWidth;
    const trop = [...box.querySelectorAll('*')].filter((e) => {
      if (e.getBoundingClientRect().right <= bord + 1) return false;
      for (let p = e.parentElement; p && p !== box; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false;
      return true;
    });
    found.push(`déborde de ${box.scrollWidth - box.clientWidth} px (glissé de ${box.scrollLeft}) : ${trop.slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).slice(0, 70)}`).join(' | ')}`);
  }
  return [...new Set(found)];
};
let n = 0;
const note = async (nom) => {
  const f = await page.evaluate(detect).catch((e) => [String(e).slice(0, 100)]);
  const file = `${String(++n).padStart(2, '0')}-${nom.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 40)}.png`;
  // du vide sous une page qui défile dans son propre cadre (28/12, classement) : le document ne doit pas dépasser l'écran
  const vide = await page.evaluate(() => { const c = [...document.querySelectorAll('main, body > div, #__next')].some((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2); return c ? Math.max(0, document.scrollingElement.scrollHeight - innerHeight) : 0; }).catch(() => 0);
  if (vide > 2) dire(`À VOIR ${file} : ${vide} px de vide sous la page`);
  await page.screenshot({ path: `${out}/${file}` });
  dire(`\n== ${nom} : ${f.length} [${file}]`);
  for (const x of f) dire('  -', x);
};
const barres = async () => {
  const la = await page.evaluate(() => {
    const b = document.querySelector('.footer-bar');
    return !!b && !b.className.includes('pointer-events-none');
  });
  if (la) return;
  await page.touchscreen.tap(width / 2, height / 2);
  await page.waitForTimeout(900);
};
const toucher = async (texte) => {
  const box = await page.evaluate((texte) => {
    const t = [...document.querySelectorAll('*')].find((e) => {
      const r = e.getBoundingClientRect();
      return (
        e.childElementCount === 0 &&
        e.textContent.trim() === texte &&
        r.height > 0 &&
        r.top >= 0 &&
        r.bottom <= innerHeight + 2 &&
        e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      );
    });
    const b = t?.closest('button, [role=button], label') || t;
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, texte);
  if (!box) return false;
  await page.touchscreen.tap(box.x, box.y);
  return true;
};
const toucherAria = async (label) => {
  // Avec l'apostrophe droite ou la courbe.
  const noms = [...new Set([label, label.replace(/'/g, '’'), label.replace(/’/g, "'")])];
  const b = page.locator(noms.flatMap((n) => [`button[aria-label="${n}"]:visible`, `[role=button][aria-label="${n}"]:visible`]).join(', ')).first();
  const box = (await b.count()) ? await b.boundingBox() : null;
  if (!box) return false;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  return true;
};
const fermer = async () => {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
};
// Le panneau de côté (sommaire, carnet) et les feuilles qui restent après « Échap ».
const toutFermer = async () => {
  await fermer();
  for (let k = 0; k < 3; k++) {
    const b = page.locator('.sidebar-container button[title="Fermer"]:visible, .notebook-container button[title="Fermer"]:visible, dialog[open] button[aria-label="Fermer"]:visible').first();
    const o = (await b.count()) ? await b.boundingBox() : null;
    if (!o || o.x < -5 || o.y > height) break;
    await page.touchscreen.tap(o.x + o.width / 2, o.y + o.height / 2);
    await page.waitForTimeout(500);
  }
};
const defiler = async (nom, max = 4) => {
  for (let k = 1; k <= max; k++) {
    const more = await page.evaluate(() => {
      const s = [...document.querySelectorAll('*')].filter((e) => {
        const cs = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        return /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 20 && r.height > 100 && r.top < innerHeight && !e.closest('foliate-view') && getComputedStyle(e).visibility !== 'hidden';
      });
      const el = s.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
      if (!el) return false;
      const before = el.scrollTop;
      el.scrollTop += el.clientHeight * 0.8;
      return el.scrollTop > before + 8;
    });
    if (!more) break;
    await page.waitForTimeout(500);
    await note(`${nom} (suite ${k})`);
  }
};

// Tout ce qui s'ouvre depuis la page : le mot choisi, les notes, la recherche, le carnet, le menu du livre, les réglages.
const reste = async () => {
  if (fait('bulles')) await bulles();
  if (fait('panneaux')) await panneaux();
  if (fait('reglages')) await reglages();
};
// Un vrai mot de la page, de cinq lettres ou plus, choisi comme par un doigt qui reste dessus (un double clic de souris
// tournait la page dans le moteur de Chrome) ; on recommence tant que sa barre n'est pas là.
const mots = async (y) => {
  const trouves = [];
  for (const f of page.frames()) {
    if (f === page.mainFrame()) continue;
    const cadre = await f.frameElement().then((e) => e.boundingBox()).catch(() => null);
    if (!cadre) continue;
    const l = await f.evaluate(({ dx, dy, w, h }) => {
      const out = [];
      window.__mots = [];
      const t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (t.nextNode()) {
        const n = t.currentNode;
        for (const m of n.data.matchAll(/\p{L}{5,}/gu)) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          const b = r.getBoundingClientRect();
          const x = b.left + b.width / 2 + dx;
          const y = b.top + b.height / 2 + dy;
          if (r.getClientRects().length === 1 && x > 40 && x < w - 40 && y > h * 0.2 && y < h * 0.8) out.push({ mot: m[0], x, y, i: window.__mots.push(r) - 1 });
        }
      }
      return out;
    }, { dx: cadre.x, dy: cadre.y, w: width, h: height }).catch(() => []);
    trouves.push(...l.map((m) => ({ ...m, f })));
  }
  return trouves.sort((a, b) => Math.abs(a.y - height * y) - Math.abs(b.y - height * y));
};
const choisir = async (y) => {
  await toutFermer();
  for (let k = 0; k < 4; k++) {
    const m = (await mots(y))[k * 2];
    if (!m) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(700);
      continue;
    }
    await m.f.evaluate(async (i) => {
      const r = window.__mots[i];
      const b = r.getBoundingClientRect();
      const doigt = (type) =>
        r.startContainer.parentElement.dispatchEvent(
          new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }),
        );
      doigt('pointerdown');
      await new Promise((ok) => setTimeout(ok, 350));
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      await new Promise((ok) => setTimeout(ok, 150));
      doigt('pointerup');
    }, m.i).catch((e) => dire('mot non tenu', String(e).slice(0, 100)));
    const la = await page.locator('.selection-popup:visible').first().waitFor({ timeout: 2500 }).then(() => true, () => false);
    await page.waitForTimeout(400);
    if (la) return m.mot;
    await toutFermer();
  }
  dire('aucun mot choisi');
};
const bulles = async () => {
  await choisir(0.45);
  await note('Mot choisi');
  for (const [label, nom] of [['Dictionnaire', 'Bulle, dictionnaire'], ['Traduire', 'Bulle, traduction'], ['Correction', 'Bulle, correction']]) {
    if (label !== 'Dictionnaire') await choisir(0.45);
    const ok = await toucherAria(label);
    await page.waitForTimeout(3500);
    await note(`${nom}${ok ? '' : ' (bouton introuvable)'}`);
  }
  // Une correction faite, puis retrouvée dans « Mes corrections ».
  const champ = page.locator('dialog[open] input[type="text"]:visible, dialog[open] textarea:visible').first();
  if (await champ.count()) {
    await champ.fill('Alice');
    await page.waitForTimeout(300);
    await note('Correction, remplie');
    (await toucher('Appliquer')) || dire('« Appliquer » introuvable');
    await page.waitForTimeout(2500);
    await ouvrirSommaire();
    await toucherAria('Menu du livre');
    await page.waitForTimeout(700);
    const la = await toucher('Mes corrections');
    await page.waitForTimeout(1200);
    await note(`Mes corrections${la ? '' : ' (introuvable)'}`);
  }
  await choisir(0.45);
  await toucherAria('Copier');
  await page.waitForTimeout(450);
  await note('Copié, l’annonce');
  await page.waitForTimeout(2500);
  await choisir(0.62);
  const ok = await toucherAria('Surligner');
  await page.waitForTimeout(900);
  await note(`Surligné${ok ? '' : ' (bouton introuvable)'}`);
  await page.mouse.click(width / 2, height * 0.25);
  await page.waitForTimeout(400);
};
const ouvrirSommaire = async () => {
  await toutFermer();
  for (let k = 0; k < 3; k++) {
    await barres();
    await toucher('Sommaire');
    await page.waitForTimeout(1800);
    const o = await page.locator('.sidebar-container').first().boundingBox().catch(() => null);
    if (o && o.x > -5 && o.y < height * 0.5) return;
  }
  dire('sommaire introuvable');
};
// Le temps que met la liste d'un onglet du panneau à se montrer.
const premiereLigne = () =>
  page.evaluate(async () => {
    const t0 = performance.now();
    while (performance.now() - t0 < 4000) {
      const box = document.querySelector('.sidebar-content .scroll-container');
      const la = [...(box?.querySelectorAll('*') ?? [])].some((e) => {
        const r = e.getBoundingClientRect();
        return e.childElementCount === 0 && e.textContent.trim() && r.height > 0 && r.top < innerHeight && r.bottom > 0;
      });
      let o = 1;
      for (let e = box; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
      if (la && o > 0.9) return Math.round(performance.now() - t0);
      await new Promise(requestAnimationFrame);
    }
    return 'plus de 4000';
  });
// Le panneau du sommaire, ouvert encore et encore : combien de millisecondes avant la première ligne, et reste-t-il
// parfois vide ? Une fois sur deux, la page tourne pendant qu'il s'ouvre, comme quand la voix lit.
const ouvertures = async () => {
  const temps = [[], []];
  let vides = 0;
  const fin = Date.now() + 80000;
  for (let k = 0; k < 60 && Date.now() < fin; k++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(420);
    await barres();
    const r = await page.evaluate(async (k) => {
      const b = [...document.querySelectorAll('.footer-bar button')].find((e) => e.innerText.trim() === 'Sommaire');
      if (!b) return 'bouton absent';
      const t0 = performance.now();
      b.click();
      const vue = document.querySelector('foliate-view');
      if (k % 2) setTimeout(() => (k % 4 === 1 ? vue?.next() : vue?.prev()), (k * 23) % 260);
      const liste = () => document.querySelector('.sidebar-content [data-testid="virtuoso-item-list"]');
      while (performance.now() - t0 < 3000) {
        const l = liste();
        const r = l?.firstElementChild?.getBoundingClientRect();
        if (r && r.height > 0 && r.top < innerHeight && getComputedStyle(l).visibility === 'visible') return Math.round(performance.now() - t0);
        await new Promise(requestAnimationFrame);
      }
      const l = liste();
      const s = document.querySelector('.sidebar-content [data-virtuoso-scroller]');
      const c = document.querySelector('.sidebar-container')?.getBoundingClientRect();
      return {
        lignes: l?.childElementCount,
        visible: l && getComputedStyle(l).visibility,
        marges: l && `${l.style.paddingTop} ${l.style.paddingBottom}`,
        cadre: s && [s.offsetHeight, s.scrollHeight, s.scrollTop],
        racine: s?.parentElement?.getAttribute('data-overlayscrollbars'),
        panneau: c && [Math.round(c.top), Math.round(c.height)],
      };
    }, k);
    if (typeof r === 'number') temps[k % 2].push(r);
    else {
      vides++;
      dire(`ouverture ${k}${k % 2 ? ' (page tournée)' : ''} : VIDE`, JSON.stringify(r));
      if (vides < 3) await note(`Sommaire vide ${vides}`);
    }
  }
  for (const [i, nom] of ['page immobile', 'page qui tourne'].entries()) {
    const t = temps[i].sort((a, b) => a - b);
    dire(`${nom} : ${t.length} ouvertures, première ligne après ${t[t.length >> 1]} ms (de ${t[0]} à ${t.at(-1)})`);
  }
  dire(`panneaux restés vides : ${vides}`);
};
const panneaux = async () => {
  // Une note à lire et à supprimer.
  await choisir(0.62);
  await toucherAria('Annoter');
  await page.waitForTimeout(1300);
  await note('Note, écriture');
  const champ0 = page.locator('.notebook-container textarea:visible, textarea:visible').first();
  if (await champ0.count()) {
    await champ0.fill('Une curiosité qui ne lâche pas : à relire ce soir.').catch(() => {});
    await page.waitForTimeout(300);
    (await toucher('Enregistrer')) || (await toucher('Save'));
    await page.waitForTimeout(900);
    await note('Carnet, une note');
  }
  await ouvrirSommaire();
  await note('Sommaire (panneau)');
  for (const onglet of ['Notes', 'Signets', 'Sommaire', 'Notes']) {
    const ok = (await toucher(onglet)) || (await toucherAria(onglet === 'Notes' ? 'Annoter' : 'Signet'));
    dire(`${onglet} : sa première ligne après ${await premiereLigne()} ms`);
    if (onglet === 'Sommaire') continue;
    await page.waitForTimeout(800);
    await note(`${onglet}${ok ? '' : ' (introuvable)'}`);
    if (onglet === 'Notes' && (await toucher('Supprimer'))) {
      await page.waitForTimeout(500);
      await note('Supprimer une note');
      await toucher('Annuler');
      await page.waitForTimeout(300);
    }
  }
  if (await toucherAria('Menu du livre')) {
    await page.waitForTimeout(700);
    await note('Menu du livre');
  }
  await ouvrirSommaire();
  if (await page.locator('button[title="Afficher la barre de recherche"]:visible').first().click({ timeout: 2000 }).then(() => true, () => false)) {
    await page.waitForTimeout(700);
    await note('Recherche');
    if (await toucherAria('Options de recherche')) {
      await page.waitForTimeout(600);
      await note('Recherche, options');
      await toucherAria('Options de recherche');
      await page.waitForTimeout(500);
    }
    const champ = page.locator('.sidebar-container input[type="text"]:visible, input.search-input:visible').first();
    await champ.fill('rabbit').catch((e) => dire('champ de recherche', String(e).slice(0, 120)));
    await champ.press('Enter').catch(() => {});
    await page.waitForTimeout(3500);
    await note('Recherche, résultats');
    // Un passage ouvert : la barre qui mène au suivant, seule puis avec la voix.
    const passage = page.locator('.search-results li[role="button"]:visible').first();
    if (await passage.count()) {
      const o = await passage.boundingBox();
      await page.touchscreen.tap(o.x + o.width / 2, o.y + o.height / 2);
      await page.waitForTimeout(1800);
      await note('Passage trouvé');
      await barres();
      await toucher('Écouter');
      await page.waitForTimeout(6000);
      await note('Passage trouvé, pendant l’écoute');
    } else dire('aucun passage trouvé');
  } else dire('recherche introuvable');
};
const SOUS_PAGES = { Control: ['Personnaliser la barre'], Language: ['Gérer les dictionnaires', 'Loupe des mots'], Font: ['Gérer les polices'] };
const reglages = async () => {
  await toutFermer();
  // Onglet par onglet.
  await barres();
  await toucherAria("Options d'affichage");
  await page.waitForTimeout(800);
  if (await toucher('Police et mise en page')) {
    await page.waitForTimeout(1500);
    const onglets = await page.locator('[data-tab]').evaluateAll((l) => l.map((b) => [b.dataset.tab, b.title]));
    for (const [tab, titre] of onglets) {
      // Sur le site d'avant, le dernier onglet est caché derrière une flèche : on l'amène.
      await page.locator(`[data-tab="${tab}"]`).evaluate((b) => (b.parentElement.scrollLeft = b.offsetLeft - b.parentElement.clientWidth / 2));
      await page.waitForTimeout(150);
      const b = await page.locator(`[data-tab="${tab}"]`).boundingBox();
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(900);
      await note(`Réglages, ${titre}`);
      if (tab === 'Font') {
        const f = page.locator('[data-setting-id="settings.font.serifFont"] button').first();
        const o = (await f.count()) ? await f.boundingBox() : null;
        if (o) {
          await f.evaluate((e) => e.scrollIntoView({ block: 'center' }));
          await page.waitForTimeout(400);
          await f.click();
          await page.waitForTimeout(600);
          await note('Réglages, liste des polices');
          await page.locator('.tab-title').first().click({ timeout: 1500 }).catch(() => {});
          await page.waitForTimeout(300);
        }
      }
      await defiler(`Réglages, ${titre}`, 6);
      // Les écrans qui s'ouvrent depuis cet onglet.
      for (const nom of SOUS_PAGES[tab] ?? []) {
        const ligne = page.locator(`dialog[open] button:has-text("${nom}"):visible, dialog[open] [role=button]:has-text("${nom}"):visible`).last();
        if (!(await ligne.count())) {
          dire(`« ${nom} » introuvable`);
          continue;
        }
        await ligne.click({ timeout: 3000 }).catch((e) => dire(nom, String(e).slice(0, 100)));
        await page.waitForTimeout(1000);
        await note(`${titre}, ${nom}`);
        await page.locator('dialog[open] .modal-box button:has(+ svg):visible').first().click({ timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(400);
      }
    }
  } else dire('réglages introuvables');
  await fermer();
};

try {
  // Le classement d'abord.
  if (QUOI === 'tout' || QUOI === 'classement') {
    for (const [nom, json] of DEFIS.length ? DEFIS : [['vrai', null]]) {
      defi = json;
      await page.goto(`${base}/defi`, { waitUntil: 'load', timeout: 90000 });
      await page.locator('ol li').first().waitFor({ timeout: 20000 }).catch(() => dire('classement absent'));
      await page.waitForTimeout(1500);
      await note(`${nom}, haut`);
      await defiler(nom, nom === 'classement' ? 5 : 3);
    }
  }
  if (QUOI === 'classement') throw new Error('FIN');

  await importer(page, EPUB, dire);
  if (!/reader/.test(page.url())) {
    await note('Bibliothèque');
    await page.locator('.book-item, .bookitem-main, [role=button]:has(img)').first().click({ timeout: 8000 });
  }
  await page.waitForURL(/reader/, { timeout: 30000 });
  await page.waitForTimeout(6000);
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 2500 }).catch(() => {});
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(600);
  }
  // La bibliothèque et chacun de ses menus.
  if (QUOI === 'tout' || QUOI === 'bibliotheque') {
    await page.goto(`${base}/library`, { waitUntil: 'load', timeout: 90000 });
    await page.locator('.book-item, .bookitem-main').first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(2500);
    await note('Bibliothèque');
    await defiler('Bibliothèque', 2);
    const menus = page.locator('[aria-haspopup="menu"]:visible');
    const nb = await menus.count();
    for (let k = 0; k < nb; k++) {
      const m = menus.nth(k);
      const nom = (await m.getAttribute('aria-label')) || `menu ${k + 1}`;
      const o = await m.boundingBox();
      if (!o || o.y < 0 || o.y > height) continue;
      await page.touchscreen.tap(o.x + o.width / 2, o.y + o.height / 2);
      await page.waitForTimeout(800);
      await note(`Menu, ${nom}`);
      await fermer();
    }
    if (QUOI === 'bibliotheque') throw new Error('FIN');
    await page.goBack();
    await page.waitForTimeout(3000);
  }
  if (QUOI === 'ouvertures') {
    await ouvertures();
    throw new Error('FIN');
  }
  if (QUOI === 'tout' || QUOI === 'lecture') {
  await note('Page de lecture');
  await barres();
  await note('Barres');
  for (const nom of ['Thème', 'Progression', 'Texte']) {
    await barres();
    const ok = await toucher(nom);
    await page.waitForTimeout(1000);
    await note(`${nom}${ok ? '' : ' (introuvable)'}`);
    await fermer();
  }
  await barres();
  await toucher('Sommaire');
  await page.waitForTimeout(1200);
  await note('Sommaire, tout de suite');
  await page.waitForTimeout(3000);
  await note('Sommaire');
  await fermer();
  for (const label of ["Options d'affichage", 'Options d’affichage', 'View Options']) {
    await barres();
    if (!(await toucherAria(label))) continue;
    await page.waitForTimeout(900);
    await note('Menu affichage');
    if (await toucher('Police et mise en page')) {
      await page.waitForTimeout(1500);
      await note('Réglages, police');
      await defiler('Réglages, police', 3);
    }
    await fermer();
    break;
  }
  // Les commandes audio : le lecteur au bas de la page, puis sa feuille et ses trois volets.
  await barres();
  await toucher('Écouter');
  await page.waitForTimeout(1200);
  await note('Écoute, au départ');
  await page.waitForTimeout(8000);
  await note('Écoute lancée, barres fermées');
  const bas = page.locator('[data-testid="tts-bar"]');
  if (await bas.count()) {
    const cellules = await bas.locator('button:visible').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label') || b.innerText));
    dire('lecteur :', JSON.stringify(cellules));
    const minuterie = bas.locator('button:visible').last();
    const b = await minuterie.boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(1200);
    await note('Lecteur, minuterie');
    for (const [id, nom] of [['speed', 'vitesse'], ['voice', 'voix']]) {
      const o = await page.locator(`#tts-tab-${id}`).boundingBox();
      if (!o) continue;
      await page.touchscreen.tap(o.x + o.width / 2, o.y + o.height / 2);
      await page.waitForTimeout(900);
      await note(`Lecteur, ${nom}`);
      await defiler(`Lecteur, ${nom}`, 3);
    }
    await fermer();
    await barres();
    await note('Lecteur et barres ensemble');
    await toucher('Texte');
    await page.waitForTimeout(1000);
    await note('Texte pendant l’écoute');
  } else {
    await barres();
    await toucher('Écouter');
    await page.waitForTimeout(1500);
    await note('Commandes audio (sans lecteur sur la page)');
    await defiler('Commandes audio', 4);
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  }
  if (QUOI !== 'lecture') await reste();
} catch (e) {
  if (e.message !== 'FIN') {
    dire('ARRÊT', String(e).slice(0, 300));
    await page.screenshot({ path: `${out}/99-arret.png` }).catch(() => {});
  }
}
writeFileSync(`${out}/journal.txt`, journal.join('\n'));
await ctx.close();
console.log(`\n######## ${out}\n${journal.join('\n')}`);
};
const tailles = (process.env.TAILLES || '390x844 360x640 412x892').split(' ').map((t) => t.split('x').map(Number));
await Promise.all(
  (process.env.MOTEURS || 'webkit chromium').split(' ').map(async (moteur) => {
    const nav = await pw[moteur].launch(moteur === 'chromium' ? { args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] } : {});
    for (const [w, h] of tailles) await tour(nav, moteur, w, h);
    await nav.close();
  }),
);
