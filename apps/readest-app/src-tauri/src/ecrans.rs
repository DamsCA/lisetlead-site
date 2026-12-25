//! The app's screens, renewed without going through the stores (owner's ask, 24 Dec 2026).
//!
//! The screens (the static export of the site's code) are built into the app. A newer set can
//! take their place: a signed pack, looked for on lisetlead.com at each opening, downloaded in
//! the background and shown from the next opening on. A pack only holds what changed since the
//! app was built; the rest comes from the app itself.
//!
//! What must never happen is an app that no longer opens, so:
//! - a pack is opened only if it is signed by us, and if nothing is missing from it;
//! - the page says when it is up ([`ecrans_confirmer`]). New screens that have not said so the
//!   third time the reader has them under the eyes, or after 25 seconds of it ([`GARDIEN`]), are
//!   dropped for good, and those that worked before come back;
//! - all of this is native: broken screens cannot keep the next ones from coming.
//!
//! Only the screens change this way. What belongs to the phone (purchases, reminders, the icon)
//! still goes through the stores: [`SOCLE`] tells which screens an app can run.
//!
//! The packs are made and put online by `scripts/ecrans` (read its README first).

use std::borrow::Cow;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Cursor, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock, RwLock};
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};
use tauri::utils::assets::{AssetKey, AssetsIter, CspHash};
use tauri::{App, Assets, Context, Manager, Runtime, State};
use zip::ZipArchive;

/// Raised when the screens need something new from the native part (a command, a plugin): an app
/// never takes screens made for another number.
pub const SOCLE: u32 = 1;

const PLATEFORME: &str = if cfg!(target_os = "ios") {
    "ios"
} else {
    "android"
};

/// Where the packs are. A test build may look elsewhere.
const ADRESSE: &str = match option_env!("ECRANS_ADRESSE") {
    Some(adresse) => adresse,
    None => "https://lisetlead.com/ecrans",
};

/// The list that comes with every set of screens (`scripts/ecrans/liste.mjs`).
const LISTE: &str = "/ecrans.json";

/// Times new screens are given in front of the reader to show that they work.
const ESSAIS_MAX: u32 = 3;

/// Starts after which they are dropped although nobody saw them. Far more than [`ESSAIS_MAX`]: a
/// phone may start the app ahead of time and never show it (an iPhone « prewarms » it).
const DEPARTS_MAX: u32 = 10;

/// The site is not asked again before this long.
const PAUSE: Duration = Duration::from_secs(10 * 60);

/// Far above any pack: the whole app is lighter.
const POIDS_MAX: u64 = 80 * 1024 * 1024;

/// The hash of nothing. A page's policy must hold one hash at least: without any, it would let
/// every script written inside the page run (« unsafe-inline »), a book's included.
const EMPREINTE_DE_RIEN: &str = "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='";

/// Runs in the page before anything else, and does not depend on the screens: says when they are
/// in front of the reader and, if they are not up 25 seconds later, brings back those from before.
pub const GARDIEN: &str = r#"
(function () {
  if (window.top !== window) return;
  var secondes = 0;
  function dire(quoi) {
    return window.__TAURI_INTERNALS__.invoke(quoi).catch(function () {});
  }
  var minuterie = setInterval(function () {
    if (window.__LEL_ECRANS_OK) return clearInterval(minuterie);
    if (document.visibilityState !== 'visible') return;
    if (++secondes === 1) dire('ecrans_vus');
    if (secondes < 25) return;
    clearInterval(minuterie);
    dire('ecrans_en_panne').then(function (change) {
      if (change) location.replace('/');
    });
  }, 1000);
})();
"#;

/// What a set of screens is made of.
#[derive(Clone, Debug, Default, Deserialize)]
struct Liste {
    /// The minute it was built: 2612240530 for 24 Dec 2026, 05:30 UTC.
    version: u64,
    socle: u32,
    plateforme: String,
    /// Every file, with its fingerprint.
    fichiers: HashMap<String, String>,
    /// The hashes of the scripts written inside each page, for its security policy.
    #[serde(default)]
    scripts: HashMap<String, Vec<String>>,
}

/// A pack, read whole in memory: what happens to its file afterwards changes nothing.
struct Paquet {
    version: u64,
    fichiers: HashSet<String>,
    dedans: HashSet<String>,
    scripts: HashMap<String, Vec<&'static str>>,
    archive: ZipArchive<Cursor<Arc<[u8]>>>,
}

fn extraire(archive: &mut ZipArchive<Cursor<Arc<[u8]>>>, nom: &str) -> Option<Vec<u8>> {
    let mut fichier = archive.by_name(nom.trim_start_matches('/')).ok()?;
    let mut octets = Vec::with_capacity(fichier.size() as usize);
    fichier.read_to_end(&mut octets).ok()?;
    Some(octets)
}

impl Paquet {
    /// `integre` is the list of the screens built into the app.
    fn ouvrir(octets: Vec<u8>, integre: &Liste) -> Result<Self, String> {
        let mut archive = ZipArchive::new(Cursor::new(Arc::<[u8]>::from(octets)))
            .map_err(|e| format!("not a pack: {e}"))?;
        let liste = extraire(&mut archive, LISTE).ok_or("a pack without its list")?;
        let liste: Liste = serde_json::from_slice(&liste).map_err(|e| format!("list: {e}"))?;
        if liste.socle != integre.socle || liste.plateforme != integre.plateforme {
            return Err(format!("made for {} {}", liste.plateforme, liste.socle));
        }
        if liste.version <= integre.version {
            return Err(format!("not newer than the app's own {}", integre.version));
        }
        if !liste.fichiers.contains_key("/index.html") {
            return Err("no first page".into());
        }
        let dedans: HashSet<String> = archive.file_names().map(|n| format!("/{n}")).collect();
        let manque = liste.fichiers.iter().find(|(nom, empreinte)| {
            !dedans.contains(*nom) && integre.fichiers.get(*nom) != Some(*empreinte)
        });
        if let Some((nom, _)) = manque {
            return Err(format!("{nom} is missing"));
        }
        // Tauri borrows these for as long as the app lives. A few dozen kilobytes, once or twice.
        let scripts = liste
            .scripts
            .into_iter()
            .map(|(page, empreintes)| {
                let empreintes = empreintes.into_iter().map(|e| &*e.leak()).collect();
                (page, empreintes)
            })
            .collect();
        Ok(Self {
            version: liste.version,
            fichiers: liste.fichiers.into_keys().collect(),
            dedans,
            scripts,
            archive,
        })
    }

    fn lire(&self, nom: &str) -> Option<Vec<u8>> {
        // A copy of the reader, not of the pack: several files can be read at once.
        extraire(&mut self.archive.clone(), nom)
    }
}

/// What is remembered from one opening to the next.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
struct Carnet {
    /// Seen working.
    sure: Option<u64>,
    /// Downloaded, not seen working yet.
    nouvelle: Option<u64>,
    /// Times `nouvelle` was in front of the reader so far.
    essais: u32,
    /// Starts of the app with `nouvelle` since it last was.
    departs: u32,
    /// Did not work: never taken again.
    refusee: Option<u64>,
}

impl Carnet {
    fn sans_nouvelle(&mut self) {
        self.nouvelle = None;
        self.essais = 0;
        self.departs = 0;
    }
}

type Verifier = Box<dyn Fn(&[u8], &str) -> bool + Send + Sync>;

struct Rangement {
    dossier: PathBuf,
    integre: Liste,
    signe: Verifier,
}

impl Rangement {
    fn paquet(&self, version: u64) -> PathBuf {
        self.dossier.join(format!("{version}.zip"))
    }

    fn signature(&self, version: u64) -> PathBuf {
        self.dossier.join(format!("{version}.sig"))
    }

    fn carnet(&self) -> PathBuf {
        self.dossier.join("carnet.json")
    }

    /// Nothing is trusted because it is on the phone: checked again at each opening.
    fn ouvrir(&self, version: u64) -> Result<Arc<Paquet>, String> {
        let octets = fs::read(self.paquet(version)).map_err(|e| e.to_string())?;
        let signature = fs::read_to_string(self.signature(version)).map_err(|e| e.to_string())?;
        if !(self.signe)(&octets, &signature) {
            return Err("not signed by us".into());
        }
        let paquet = Paquet::ouvrir(octets, &self.integre)?;
        if paquet.version != version {
            return Err(format!("holds {}", paquet.version));
        }
        Ok(Arc::new(paquet))
    }

    fn lire_carnet(&self) -> Carnet {
        fs::read(self.carnet())
            .ok()
            .and_then(|octets| serde_json::from_slice(&octets).ok())
            .unwrap_or_default()
    }

    /// Also throws away the packs that are no longer needed, but for the one in use.
    fn ecrire_carnet(&self, carnet: &Carnet, active: Option<u64>) -> bool {
        let ecrit = serde_json::to_vec(carnet)
            .map_err(|e| e.to_string())
            .and_then(|octets| ecrire(&self.carnet(), &octets));
        if let Err(e) = ecrit {
            log::warn!("screens: nothing can be remembered: {e}");
            return false;
        }
        let gardes: Vec<String> = [carnet.sure, carnet.nouvelle, active]
            .into_iter()
            .flatten()
            .map(|v| v.to_string())
            .collect();
        for entree in fs::read_dir(&self.dossier).into_iter().flatten().flatten() {
            let chemin = entree.path();
            let garde = chemin.file_stem().is_some_and(|nom| {
                nom == "carnet" || gardes.iter().any(|g| nom == std::ffi::OsStr::new(g))
            });
            if !garde {
                let _ = fs::remove_file(chemin);
            }
        }
        true
    }
}

/// Whole or not at all, even if the phone goes off in the middle.
fn ecrire(chemin: &Path, octets: &[u8]) -> Result<(), String> {
    let provisoire = chemin.with_extension("tmp");
    fs::File::create(&provisoire)
        .and_then(|mut fichier| {
            fichier.write_all(octets)?;
            fichier.sync_all()
        })
        .and_then(|()| fs::rename(&provisoire, chemin))
        .map_err(|e| e.to_string())
}

/// The screens in use, and those to come.
#[derive(Default)]
pub struct Etat {
    /// Absent when the app was built without the list: nothing is renewed then.
    rangement: OnceLock<Rangement>,
    /// None: the screens built into the app.
    actif: RwLock<Option<Arc<Paquet>>>,
    carnet: Mutex<Carnet>,
    /// When the site last answered. Held while it is asked: once at a time.
    demande: tauri::async_runtime::Mutex<Option<SystemTime>>,
}

impl Etat {
    fn actif(&self) -> Option<Arc<Paquet>> {
        self.actif.read().unwrap_or_else(|e| e.into_inner()).clone()
    }

    fn montrer(&self, paquet: Option<Arc<Paquet>>) {
        *self.actif.write().unwrap_or_else(|e| e.into_inner()) = paquet;
    }

    fn version_active(&self) -> Option<u64> {
        self.actif().map(|p| p.version)
    }

    fn carnet(&self) -> MutexGuard<'_, Carnet> {
        self.carnet.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Chooses the screens of this opening.
    fn demarrer(&self, rangement: Rangement) {
        if let Err(e) = fs::create_dir_all(&rangement.dossier) {
            log::warn!("screens: no folder: {e}");
            return;
        }
        let r = self.rangement.get_or_init(|| rangement);
        let mut carnet = self.carnet();
        *carnet = r.lire_carnet();
        let mut choix = None;
        if let Some(version) = carnet.nouvelle {
            if carnet.essais >= ESSAIS_MAX || carnet.departs >= DEPARTS_MAX {
                log::warn!("screens: {version} never came up, dropped");
                carnet.refusee = Some(version);
                carnet.sans_nouvelle();
            } else {
                match r.ouvrir(version) {
                    Ok(paquet) => {
                        carnet.departs += 1;
                        // Without a trace of this start, they could fail for ever.
                        if r.ecrire_carnet(&carnet, None) {
                            choix = Some(paquet);
                        }
                    }
                    Err(e) => {
                        log::warn!("screens: {version} set aside: {e}");
                        carnet.sans_nouvelle();
                    }
                }
            }
            if carnet.nouvelle.is_none() {
                r.ecrire_carnet(&carnet, None);
            }
        }
        if choix.is_none() {
            if let Some(version) = carnet.sure {
                match r.ouvrir(version) {
                    Ok(paquet) => choix = Some(paquet),
                    Err(e) => {
                        log::info!("screens: {version} no longer used: {e}");
                        carnet.sure = None;
                        r.ecrire_carnet(&carnet, None);
                    }
                }
            }
        }
        match &choix {
            Some(paquet) => log::info!("screens: {}", paquet.version),
            None => log::info!("screens: the app's own, {}", r.integre.version),
        }
        self.montrer(choix);
    }

    /// The page is in front of the reader: until it is up, this counts.
    fn vus(&self) {
        let (Some(r), Some(version)) = (self.rangement.get(), self.version_active()) else {
            return;
        };
        let mut carnet = self.carnet();
        if carnet.nouvelle == Some(version) {
            carnet.essais += 1;
            carnet.departs = 0;
            r.ecrire_carnet(&carnet, None);
        }
    }

    /// The page is up: these screens work.
    fn confirmer(&self) {
        let (Some(r), Some(version)) = (self.rangement.get(), self.version_active()) else {
            return;
        };
        let mut carnet = self.carnet();
        if carnet.sure == Some(version) {
            return;
        }
        carnet.sure = Some(version);
        if carnet.nouvelle == Some(version) {
            carnet.sans_nouvelle();
        }
        r.ecrire_carnet(&carnet, None);
    }

    /// The page never came up. True when other screens took their place.
    fn en_panne(&self) -> bool {
        let (Some(r), Some(version)) = (self.rangement.get(), self.version_active()) else {
            return false;
        };
        let mut carnet = self.carnet();
        if carnet.sure == Some(version) {
            return false;
        }
        log::warn!("screens: {version} did not come up, the ones before are back");
        carnet.refusee = Some(version);
        if carnet.nouvelle == Some(version) {
            carnet.sans_nouvelle();
        }
        r.ecrire_carnet(&carnet, None);
        self.montrer(carnet.sure.and_then(|v| r.ouvrir(v).ok()));
        true
    }

    /// The new screens waiting for the next opening, if any.
    fn prete(&self) -> Option<u64> {
        let version = self.carnet().nouvelle?;
        (self.version_active() != Some(version)).then_some(version)
    }

    /// Takes the new screens now. True when the page has to be loaded again.
    fn appliquer(&self) -> bool {
        let (Some(r), Some(version)) = (self.rangement.get(), self.prete()) else {
            return false;
        };
        let mut carnet = self.carnet();
        match r.ouvrir(version) {
            Ok(paquet) => {
                carnet.departs += 1;
                if !r.ecrire_carnet(&carnet, None) {
                    return false;
                }
                log::info!("screens: {version}, taken now");
                self.montrer(Some(paquet));
                true
            }
            Err(e) => {
                log::warn!("screens: {version} set aside: {e}");
                carnet.sans_nouvelle();
                r.ecrire_carnet(&carnet, self.version_active());
                false
            }
        }
    }

    fn a_prendre(&self, version: u64) -> bool {
        let Some(r) = self.rangement.get() else {
            return false;
        };
        let carnet = self.carnet();
        version > r.integre.version
            && carnet.refusee != Some(version)
            && [carnet.sure, carnet.nouvelle]
                .into_iter()
                .flatten()
                .all(|v| version > v)
    }

    /// Keeps a downloaded pack for the next opening, once checked.
    fn ranger(&self, version: u64, octets: &[u8], signature: &str) -> Result<(), String> {
        let r = self.rangement.get().ok_or("no folder")?;
        // Held all along: the packs no longer needed are thrown away under it.
        let mut carnet = self.carnet();
        let range = ecrire(&r.signature(version), signature.as_bytes())
            .and_then(|()| ecrire(&r.paquet(version), octets))
            .and_then(|()| r.ouvrir(version));
        if let Err(e) = range {
            let _ = fs::remove_file(r.paquet(version));
            let _ = fs::remove_file(r.signature(version));
            return Err(e);
        }
        let avant = carnet.clone();
        carnet.sans_nouvelle();
        carnet.nouvelle = Some(version);
        if !r.ecrire_carnet(&carnet, self.version_active()) {
            *carnet = avant;
            return Err("nothing can be remembered".into());
        }
        Ok(())
    }

    /// Asks the site for newer screens, and downloads them.
    async fn chercher(&self) -> Result<(), String> {
        #[derive(Deserialize)]
        struct Annonce {
            version: u64,
            #[serde(default)]
            taille: u64,
            #[serde(default)]
            signature: String,
        }

        if self.rangement.get().is_none() {
            return Ok(());
        }
        let mut demande = self.demande.lock().await;
        let depuis = demande.and_then(|quand| quand.elapsed().ok());
        if depuis.is_some_and(|d| d < PAUSE) {
            return Ok(());
        }
        let dire = |e: reqwest::Error| e.to_string();
        let client = reqwest::Client::builder()
            .user_agent("LisetLead")
            .connect_timeout(Duration::from_secs(10))
            .read_timeout(Duration::from_secs(20))
            .build()
            .map_err(dire)?;
        let base = format!("{ADRESSE}/{SOCLE}/{PLATEFORME}");
        let reponse = client.get(format!("{base}.json")).send().await;
        let annonce: Annonce = reponse
            .and_then(|r| r.error_for_status())
            .map_err(dire)?
            .json()
            .await
            .map_err(dire)?;
        if self.a_prendre(annonce.version) {
            if annonce.taille > POIDS_MAX {
                return Err(format!("{} is too heavy", annonce.version));
            }
            let reponse = client
                .get(format!("{base}-{}.zip", annonce.version))
                .send()
                .await;
            let octets = reponse
                .and_then(|r| r.error_for_status())
                .map_err(dire)?
                .bytes()
                .await
                .map_err(dire)?;
            if octets.len() as u64 != annonce.taille {
                return Err(format!("{} is not whole", annonce.version));
            }
            self.ranger(annonce.version, &octets, &annonce.signature)?;
            log::info!("screens: {} is here", annonce.version);
        }
        *demande = Some(SystemTime::now());
        Ok(())
    }
}

/// Serves the files of the pages: from the pack in use, or from the app itself.
struct Ecrans<R: Runtime> {
    integres: Box<dyn Assets<R>>,
    etat: Arc<Etat>,
}

impl<R: Runtime> Assets<R> for Ecrans<R> {
    fn setup(&self, app: &App<R>) {
        self.integres.setup(app);
        let Some(liste) = self.integres.get(&AssetKey::from(LISTE)) else {
            return;
        };
        let integre = match serde_json::from_slice::<Liste>(&liste) {
            Ok(integre) if integre.socle == SOCLE => integre,
            Ok(integre) => return log::error!("screens: built for {}", integre.socle),
            Err(e) => return log::error!("screens: list: {e}"),
        };
        let cle = app
            .config()
            .plugins
            .0
            .get("updater")
            .and_then(|updater| updater.get("pubkey")?.as_str())
            .map(str::to_owned);
        let (Some(cle), Ok(donnees)) = (cle, app.path().app_data_dir()) else {
            return log::error!("screens: no key, or no folder");
        };
        self.etat.demarrer(Rangement {
            dossier: donnees.join("ecrans"),
            integre,
            signe: Box::new(move |octets, signature| {
                crate::nightly_update::verify_signature_impl(octets, signature, &cle)
            }),
        });
        let etat = self.etat.clone();
        tauri::async_runtime::spawn(async move {
            // The opening first.
            tokio::time::sleep(Duration::from_secs(4)).await;
            if let Err(e) = etat.chercher().await {
                log::info!("screens: {e}");
            }
        });
    }

    fn get(&self, key: &AssetKey) -> Option<Cow<'_, [u8]>> {
        let nom = key.as_ref();
        if let Some(paquet) = self.etat.actif() {
            if paquet.dedans.contains(nom) {
                return paquet.lire(nom).map(Cow::Owned);
            }
            // These screens do without it: an old file must not answer in its place.
            if !paquet.fichiers.contains(nom) {
                return None;
            }
        }
        self.integres.get(key)
    }

    fn iter(&self) -> Box<AssetsIter<'_>> {
        self.integres.iter()
    }

    fn csp_hashes(&self, html_path: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        if let Some(paquet) = self.etat.actif() {
            if paquet.dedans.contains(html_path.as_ref()) {
                let mut empreintes = paquet
                    .scripts
                    .get(html_path.as_ref())
                    .cloned()
                    .unwrap_or_default();
                empreintes.push(EMPREINTE_DE_RIEN);
                return Box::new(empreintes.into_iter().map(CspHash::Script));
            }
        }
        self.integres.csp_hashes(html_path)
    }
}

/// Holds the place while the real ones change hands.
struct Aucun;

impl<R: Runtime> Assets<R> for Aucun {
    fn get(&self, _key: &AssetKey) -> Option<Cow<'_, [u8]>> {
        None
    }

    fn iter(&self) -> Box<AssetsIter<'_>> {
        Box::new(std::iter::empty())
    }

    fn csp_hashes(&self, _html_path: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        Box::new(std::iter::empty())
    }
}

/// Puts the renewable screens in front of those of the app.
pub fn installer<R: Runtime>(contexte: &mut Context<R>) -> Arc<Etat> {
    let etat = Arc::new(Etat::default());
    let integres = contexte.set_assets(Box::new(Aucun));
    contexte.set_assets(Box::new(Ecrans {
        integres,
        etat: etat.clone(),
    }));
    etat
}

#[derive(Serialize)]
pub struct Resume {
    /// The screens in use.
    version: u64,
    /// Those built into the app.
    integree: u64,
    /// Those of the next opening.
    prete: Option<u64>,
}

#[tauri::command(async)]
pub fn ecrans_etat(etat: State<'_, Arc<Etat>>) -> Option<Resume> {
    let integree = etat.rangement.get()?.integre.version;
    Some(Resume {
        version: etat.version_active().unwrap_or(integree),
        integree,
        prete: etat.prete(),
    })
}

#[tauri::command(async)]
pub fn ecrans_vus(etat: State<'_, Arc<Etat>>) {
    etat.vus();
}

#[tauri::command(async)]
pub fn ecrans_confirmer(etat: State<'_, Arc<Etat>>) {
    etat.confirmer();
}

#[tauri::command(async)]
pub fn ecrans_en_panne(etat: State<'_, Arc<Etat>>) -> bool {
    etat.en_panne()
}

/// Looks for newer screens. True when some are waiting for the next opening.
#[tauri::command]
pub async fn ecrans_chercher(etat: State<'_, Arc<Etat>>) -> Result<bool, String> {
    let recherche = etat.chercher().await;
    if etat.prete().is_some() {
        return Ok(true);
    }
    recherche.map(|()| false)
}

#[tauri::command(async)]
pub fn ecrans_appliquer(etat: State<'_, Arc<Etat>>) -> bool {
    etat.appliquer()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    const INTEGRE: u64 = 100;

    fn dossier() -> PathBuf {
        static SUIVANT: AtomicU32 = AtomicU32::new(0);
        let n = SUIVANT.fetch_add(1, Ordering::Relaxed);
        let dossier = std::env::temp_dir().join(format!("ecrans-{}-{n}", std::process::id()));
        let _ = fs::remove_dir_all(&dossier);
        dossier
    }

    fn integre() -> Liste {
        Liste {
            version: INTEGRE,
            socle: SOCLE,
            plateforme: "android".into(),
            fichiers: [
                ("/index.html", "a"),
                ("/voix.mp3", "v"),
                ("/ancien.js", "o"),
            ]
            .map(|(nom, e)| (nom.to_owned(), e.to_owned()))
            .into(),
            scripts: HashMap::new(),
        }
    }

    fn paquet_de(liste: serde_json::Value, dedans: &[(&str, &str)]) -> Vec<u8> {
        let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let options = zip::write::SimpleFileOptions::default();
        zip.start_file("ecrans.json", options).unwrap();
        zip.write_all(liste.to_string().as_bytes()).unwrap();
        for (nom, contenu) in dedans {
            zip.start_file(*nom, options).unwrap();
            zip.write_all(contenu.as_bytes()).unwrap();
        }
        zip.finish().unwrap().into_inner()
    }

    /// A good pack: a new first page, a new script, the voice that the app already has.
    fn paquet(version: u64) -> Vec<u8> {
        paquet_de(
            serde_json::json!({
                "version": version, "socle": SOCLE, "plateforme": "android",
                "fichiers": { "/index.html": "b", "/neuf.js": "n", "/voix.mp3": "v" },
                "scripts": { "/index.html": ["'sha256-x'"] },
            }),
            &[
                ("index.html", &format!("page {version}")),
                ("neuf.js", "neuf"),
            ],
        )
    }

    fn ouvrir_appli(dossier: &Path) -> Etat {
        let etat = Etat::default();
        etat.demarrer(Rangement {
            dossier: dossier.to_owned(),
            integre: integre(),
            signe: Box::new(|_, signature| signature == "la notre"),
        });
        etat
    }

    struct Integres;

    impl<R: Runtime> Assets<R> for Integres {
        fn get(&self, key: &AssetKey) -> Option<Cow<'_, [u8]>> {
            integre()
                .fichiers
                .contains_key(key.as_ref())
                .then(|| Cow::Owned(format!("integre {}", key.as_ref()).into_bytes()))
        }

        fn iter(&self) -> Box<AssetsIter<'_>> {
            Box::new(std::iter::empty())
        }

        fn csp_hashes(&self, _: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
            Box::new([CspHash::Script("'sha256-integre'")].into_iter())
        }
    }

    fn servis(etat: Etat) -> Ecrans<tauri::Wry> {
        Ecrans {
            integres: Box::new(Integres),
            etat: Arc::new(etat),
        }
    }

    fn lire(ecrans: &Ecrans<tauri::Wry>, nom: &str) -> Option<String> {
        let octets = ecrans.get(&AssetKey::from(nom))?;
        Some(String::from_utf8(octets.into_owned()).unwrap())
    }

    fn empreintes(ecrans: &Ecrans<tauri::Wry>) -> Vec<String> {
        let page = AssetKey::from("index.html");
        let empreintes = ecrans.csp_hashes(&page);
        empreintes.map(|e| e.hash().to_owned()).collect()
    }

    #[test]
    fn new_screens_come_at_the_next_opening_and_stay() {
        let d = dossier();
        let etat = ouvrir_appli(&d);
        assert_eq!(etat.version_active(), None);
        assert!(etat.a_prendre(200));
        etat.ranger(200, &paquet(200), "la notre").unwrap();
        assert_eq!(etat.version_active(), None, "not under the reader's eyes");
        assert_eq!(etat.prete(), Some(200));

        let etat = ouvrir_appli(&d);
        assert_eq!(etat.version_active(), Some(200));
        assert_eq!(etat.prete(), None);
        etat.confirmer();

        for _ in 0..5 {
            let etat = ouvrir_appli(&d);
            assert_eq!(etat.version_active(), Some(200));
            assert!(!etat.en_panne(), "they worked once: they stay");
        }
        assert!(!etat.a_prendre(200));
        assert!(!etat.a_prendre(150));
        assert!(etat.a_prendre(201));
    }

    #[test]
    fn files_come_from_the_pack_or_from_the_app() {
        let d = dossier();
        ouvrir_appli(&d)
            .ranger(200, &paquet(200), "la notre")
            .unwrap();
        let ecrans = servis(ouvrir_appli(&d));
        assert_eq!(lire(&ecrans, "index.html").unwrap(), "page 200");
        assert_eq!(lire(&ecrans, "/neuf.js").unwrap(), "neuf");
        assert_eq!(lire(&ecrans, "/voix.mp3").unwrap(), "integre /voix.mp3");
        assert_eq!(lire(&ecrans, "/ancien.js"), None);
        assert_eq!(empreintes(&ecrans), ["'sha256-x'", EMPREINTE_DE_RIEN]);

        let ecrans = servis(ouvrir_appli(&dossier()));
        assert_eq!(lire(&ecrans, "index.html").unwrap(), "integre /index.html");
        assert_eq!(lire(&ecrans, "/ancien.js").unwrap(), "integre /ancien.js");
        assert_eq!(empreintes(&ecrans), ["'sha256-integre'"]);
    }

    #[test]
    fn screens_that_never_come_up_are_dropped() {
        let d = dossier();
        ouvrir_appli(&d)
            .ranger(200, &paquet(200), "la notre")
            .unwrap();
        ouvrir_appli(&d).confirmer();
        ouvrir_appli(&d)
            .ranger(300, &paquet(300), "la notre")
            .unwrap();
        for _ in 0..ESSAIS_MAX {
            let etat = ouvrir_appli(&d);
            assert_eq!(etat.version_active(), Some(300));
            etat.vus();
        }
        let etat = ouvrir_appli(&d);
        assert_eq!(etat.version_active(), Some(200), "the ones before are back");
        assert!(!etat.a_prendre(300), "never again");
        assert!(etat.a_prendre(301));
    }

    #[test]
    fn a_start_that_nobody_sees_is_no_try() {
        let d = dossier();
        ouvrir_appli(&d)
            .ranger(200, &paquet(200), "la notre")
            .unwrap();
        for _ in 1..DEPARTS_MAX {
            assert_eq!(ouvrir_appli(&d).version_active(), Some(200));
        }
        let etat = ouvrir_appli(&d);
        assert_eq!(etat.version_active(), Some(200));
        etat.vus();
        for _ in 0..DEPARTS_MAX {
            assert_eq!(ouvrir_appli(&d).version_active(), Some(200));
        }
        let etat = ouvrir_appli(&d);
        assert_eq!(etat.version_active(), None, "no sign of life for too long");
        assert!(!etat.a_prendre(200));
    }

    #[test]
    fn a_blank_page_brings_back_the_screens_before_at_once() {
        let d = dossier();
        ouvrir_appli(&d)
            .ranger(200, &paquet(200), "la notre")
            .unwrap();
        let etat = ouvrir_appli(&d);
        assert!(etat.en_panne());
        assert_eq!(etat.version_active(), None);
        assert!(!etat.en_panne(), "the app's own screens stay");
        assert!(!etat.a_prendre(200));
        assert_eq!(ouvrir_appli(&d).version_active(), None);
    }

    #[test]
    fn they_can_be_taken_without_closing_the_app() {
        let d = dossier();
        let etat = ouvrir_appli(&d);
        assert!(!etat.appliquer());
        etat.ranger(200, &paquet(200), "la notre").unwrap();
        assert!(etat.appliquer());
        assert_eq!(etat.version_active(), Some(200));
        assert!(!etat.appliquer(), "once");
        // The next ones arrive before these have said that they work.
        etat.ranger(300, &paquet(300), "la notre").unwrap();
        etat.confirmer();
        assert_eq!(etat.prete(), Some(300));
        let etat = ouvrir_appli(&d);
        assert_eq!(etat.version_active(), Some(300));
        assert!(etat.en_panne());
        assert_eq!(etat.version_active(), Some(200));
    }

    #[test]
    fn only_whole_packs_signed_by_us_are_kept() {
        let d = dossier();
        let etat = ouvrir_appli(&d);
        let refuse = |version: u64, octets: &[u8], signature: &str, raison: &str| {
            let erreur = etat.ranger(version, octets, signature).unwrap_err();
            assert!(erreur.contains(raison), "{erreur}");
            assert_eq!(etat.prete(), None);
            assert_eq!(fs::read_dir(&d).unwrap().count(), 0, "nothing is left");
        };
        refuse(200, &paquet(200), "une autre", "not signed");
        refuse(200, b"rien", "la notre", "not a pack");
        refuse(201, &paquet(200), "la notre", "holds 200");
        refuse(100, &paquet(100), "la notre", "not newer");
        let liste = |fichiers: serde_json::Value, socle: u32| {
            serde_json::json!({
                "version": 200, "socle": socle, "plateforme": "android", "fichiers": fichiers,
            })
        };
        let page = serde_json::json!({ "/index.html": "b" });
        refuse(
            200,
            &paquet_de(liste(page.clone(), SOCLE), &[]),
            "la notre",
            "/index.html is missing",
        );
        refuse(
            200,
            &paquet_de(liste(page, SOCLE + 1), &[("index.html", "")]),
            "la notre",
            "made for",
        );
        // The voice changed, and the pack forgot it.
        let voix = serde_json::json!({ "/index.html": "b", "/voix.mp3": "w" });
        refuse(
            200,
            &paquet_de(liste(voix, SOCLE), &[("index.html", "")]),
            "la notre",
            "/voix.mp3 is missing",
        );
    }

    #[test]
    fn a_new_app_does_without_an_older_pack() {
        let d = dossier();
        ouvrir_appli(&d)
            .ranger(200, &paquet(200), "la notre")
            .unwrap();
        ouvrir_appli(&d).confirmer();
        let etat = Etat::default();
        etat.demarrer(Rangement {
            dossier: d.clone(),
            integre: Liste {
                version: 250,
                ..integre()
            },
            signe: Box::new(|_, _| true),
        });
        assert_eq!(etat.version_active(), None);
        assert!(!d.join("200.zip").exists());
    }

    #[test]
    fn a_damaged_pack_is_left_aside() {
        let d = dossier();
        ouvrir_appli(&d)
            .ranger(200, &paquet(200), "la notre")
            .unwrap();
        fs::write(d.join("200.zip"), b"abime").unwrap();
        let etat = ouvrir_appli(&d);
        assert_eq!(etat.version_active(), None);
        assert!(etat.a_prendre(200), "to be downloaded again");
    }
}
