// On the owner's computer, where wrangler is signed in:
//   node scripts/ecrans/mettre-en-ligne.mjs <run>            both platforms
//   node scripts/ecrans/mettre-en-ligne.mjs <run> android    one of them
//   node scripts/ecrans/mettre-en-ligne.mjs retirer ios      nobody else takes the last ones
//
// The packs are plain files behind lisetlead.com/ecrans/, in a Cloudflare Worker of their own
// (« lisetlead-ecrans »): the site and its deployments are never touched. A deployment replaces
// all the files, so what is online and does not change is fetched first and sent again.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APPLI, controler, PLATEFORMES, socle } from './commun.mjs';

const DEPOT = 'DamsCA/lisetlead-site';
const EN_LIGNE = 'https://lisetlead.com/ecrans';
const RIEN = { version: 0 };

const [quoi, seule] = process.argv.slice(2);
if (!quoi || (seule && !PLATEFORMES.includes(seule))) throw new Error('voir le haut du fichier');
const plateformes = seule ? [seule] : PLATEFORMES;
const travail = mkdtempSync(join(tmpdir(), 'ecrans-'));
const dossier = join(travail, 'public', 'ecrans');

/** What is online for an app, or nothing. */
const enLigne = async (base) => {
  const r = await fetch(`${EN_LIGNE}/${base}.json?${Date.now()}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${base}.json : ${r.status}`);
  const annonce = await r.json();
  if (!annonce.version) return { annonce };
  const zip = await fetch(`${EN_LIGNE}/${base}-${annonce.version}.zip`);
  if (!zip.ok) throw new Error(`${base}-${annonce.version}.zip : ${zip.status}`);
  return { annonce, octets: Buffer.from(await zip.arrayBuffer()) };
};

const poser = (base, { annonce, octets }) => {
  writeFileSync(join(dossier, `${base}.json`), JSON.stringify(annonce));
  if (octets) writeFileSync(join(dossier, `${base}-${annonce.version}.zip`), octets);
};

/** Only what our own push of appli-ecrans has built, from a commit we have here. */
const telecharger = () => {
  const champs = '[.event,.head_branch,.head_sha,.head_repository.full_name,.conclusion]|@tsv';
  const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim();
  const [evenement, branche, commit, depot, fin] = gh(
    'api',
    `repos/${DEPOT}/actions/runs/${quoi}`,
    '--jq',
    champs,
  ).split('\t');
  if (evenement !== 'push' || branche !== 'appli-ecrans' || depot !== DEPOT || fin !== 'success') {
    throw new Error(`${quoi} : ${evenement} ${branche} ${depot} ${fin}`);
  }
  execFileSync('git', ['cat-file', '-e', `${commit}^{commit}`], { cwd: APPLI });
  gh('run', 'download', quoi, '--repo', DEPOT, '--dir', join(travail, 'recu'));
  return commit;
};

const nouveaux = {};
if (quoi === 'retirer') {
  for (const p of plateformes) nouveaux[`${socle()}/${p}`] = { annonce: RIEN };
} else {
  const commit = telecharger();
  for (const p of plateformes) {
    const recu = join(travail, 'recu', `ecrans-${p}`);
    const annonce = JSON.parse(readFileSync(join(recu, `${p}.json`), 'utf8'));
    const octets = readFileSync(join(recu, `${p}-${annonce.version}.zip`));
    const liste = controler(octets, annonce);
    if (liste.plateforme !== p) throw new Error(`${p} : paquet de ${liste.plateforme}`);
    nouveaux[`${liste.socle}/${p}`] = { annonce, octets };
    console.log(`${p} ${annonce.version} (${commit.slice(0, 8)}), ${octets.length} octets : bon`);
  }
}

for (let s = 1; s <= socle(); s++) {
  mkdirSync(join(dossier, String(s)), { recursive: true });
  for (const p of PLATEFORMES) {
    const base = `${s}/${p}`;
    const avant = await enLigne(base);
    if (avant?.annonce.version && nouveaux[base]?.annonce.version <= avant.annonce.version && quoi !== 'retirer') {
      throw new Error(`${base} : ${avant.annonce.version} est déjà en ligne`);
    }
    poser(base, nouveaux[base] ?? avant ?? { annonce: RIEN });
  }
}

writeFileSync(
  join(travail, 'wrangler.toml'),
  `name = "lisetlead-ecrans"
compatibility_date = "2026-04-10"
workers_dev = false
preview_urls = false
routes = [{ pattern = "lisetlead.com/ecrans/*", zone_name = "lisetlead.com" }]
[assets]
directory = "./public"
`,
);
const wrangler = join(APPLI, 'node_modules/wrangler/bin/wrangler.js');
if (!existsSync(wrangler)) throw new Error('wrangler absent : pnpm install');
execFileSync(process.execPath, [wrangler, 'deploy', '--config', join(travail, 'wrangler.toml')], {
  cwd: travail,
  stdio: 'inherit',
});

// Read back from the outside, as a phone would.
for (const base of Object.keys(nouveaux)) {
  let recu;
  for (let essai = 0; essai < 20; essai++) {
    // The pack can come online a moment after what announces it (a 404 on 24 Dec 2026).
    recu = await enLigne(base).catch(() => undefined);
    if (recu?.annonce.version === nouveaux[base].annonce.version) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  if (recu?.annonce.version !== nouveaux[base].annonce.version) throw new Error(`${base} : pas en ligne`);
  if (recu.octets) controler(recu.octets, recu.annonce);
  console.log(`${base} : ${recu.annonce.version || 'plus rien'} en ligne`);
}
console.log(readdirSync(dossier).length, 'socle(s)');
