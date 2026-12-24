// Shared by the scripts of this folder. See README.md.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';

export const APPLI = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const OUT = join(APPLI, 'out');
export const LISTE = 'ecrans.json';
export const PLATEFORMES = ['ios', 'android'];

/** Which native part the screens are made for (src-tauri/src/ecrans.rs). */
export const socle = () => {
  const code = readFileSync(join(APPLI, 'src-tauri/src/ecrans.rs'), 'utf8');
  return Number(/^pub const SOCLE: u32 = (\d+);$/m.exec(code)[1]);
};

export const empreinte = (octets) =>
  createHash('sha256').update(octets).digest('hex').slice(0, 32);

/** Every file under a folder, as the app names them: « /index.html ». */
export const fichiersDe = (dossier, prefixe = '') =>
  readdirSync(dossier, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory()
        ? fichiersDe(join(dossier, e.name), `${prefixe}/${e.name}`)
        : [`${prefixe}/${e.name}`],
    )
    .sort();

/** The lists of the apps in the stores that take these screens: socles/<socle>/<plateforme>-*. */
export const bases = (liste) => {
  const dossier = join(APPLI, 'socles', String(liste.socle));
  const noms = existsSync(dossier) ? readdirSync(dossier) : [];
  return noms
    .filter((nom) => nom.startsWith(`${liste.plateforme}-`))
    .map((nom) => ({ nom, ...JSON.parse(readFileSync(join(dossier, nom), 'utf8')) }));
};

/** Minisign, as the app checks it: ed25519 over the BLAKE2b hash of the file. */
export const signeParNous = (octets, signature) => {
  const { pubkey } = JSON.parse(readFileSync(join(APPLI, 'src-tauri/tauri.conf.json'), 'utf8'))
    .plugins.updater;
  const deuxiemeLigne = (base64) =>
    Buffer.from(Buffer.from(base64, 'base64').toString('utf8').split('\n')[1], 'base64');
  const cle = deuxiemeLigne(pubkey);
  const signe = deuxiemeLigne(signature);
  if (signe.subarray(0, 2).toString() !== 'ED') return false;
  if (!signe.subarray(2, 10).equals(cle.subarray(2, 10))) return false;
  return verify(
    null,
    createHash('blake2b512').update(octets).digest(),
    createPublicKey({
      key: { kty: 'OKP', crv: 'Ed25519', x: cle.subarray(10).toString('base64url') },
      format: 'jwk',
    }),
    signe.subarray(10),
  );
};

/** Everything the app checks before it opens a pack, for each app in the stores. */
export const controler = (octets, { version, taille, signature }) => {
  if (octets.length !== taille) throw new Error(`poids : ${octets.length} au lieu de ${taille}`);
  if (!signeParNous(octets, signature)) throw new Error('la signature n’est pas la nôtre');
  const contenu = unzipSync(octets);
  const liste = JSON.parse(Buffer.from(contenu[LISTE]).toString('utf8'));
  if (liste.version !== version) throw new Error(`version ${liste.version}, annoncée ${version}`);
  if (!liste.fichiers['/index.html']) throw new Error('pas de première page');
  const apps = bases(liste);
  if (!apps.length) throw new Error(`aucune appli ${liste.plateforme} pour le socle ${liste.socle}`);
  for (const app of apps) {
    if (app.version >= version) throw new Error(`pas plus récents que ceux de ${app.nom}`);
  }
  for (const [nom, attendue] of Object.entries(liste.fichiers)) {
    const dedans = contenu[nom.slice(1)];
    if (dedans ? empreinte(dedans) !== attendue : apps.some((a) => a.fichiers[nom] !== attendue)) {
      throw new Error(`${nom} manque ou diffère`);
    }
  }
  for (const [page, empreintes] of Object.entries(liste.scripts)) {
    if (!liste.fichiers[page] || !empreintes.length) throw new Error(`scripts de ${page}`);
  }
  return liste;
};
