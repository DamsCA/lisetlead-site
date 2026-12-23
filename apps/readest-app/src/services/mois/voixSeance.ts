import { getAccessToken } from '@/utils/access';
import { getAPIBaseUrl } from '@/services/environment';
import { parseFishTimestampStream } from '@/services/tts/fishTimestamps';
import { MOIS, SEANCE_OFFERTE, VOIX_MOIS, type VoixMois } from '@/libs/ouiread/mois/mois';
import { compterMots, type MotEntendu, type Unite } from '@/libs/ouiread/mois/texte';
import { aLaVoix, garderVoix, lireVoix } from './depot';
import { seanceOfferte } from './texteDuMois';

// Where a session's voice comes from: the phone (already fetched), the app itself
// (the first session, offered), then our site, which asks an account with Plus.
// The site keeps every recording for everybody (api/fishaudio/tts): the month is
// recorded once, ahead, by scripts/mois.

/** Why the voice does not come. */
export type Panne = 'reseau' | 'compte' | 'plus' | 'quota' | 'occupe';

export class PanneVoix extends Error {
  constructor(readonly panne: Panne) {
    super(panne);
  }
}

export interface Morceau {
  octets: ArrayBuffer;
  mots: MotEntendu[];
  /** Seconds. */
  duree: number;
}

/** The site's clips are 128 kbit/s all along (api/fishaudio/tts). */
const OCTETS_PAR_SECONDE = 16_000;

/** Several phones ask at the same time: the voice may be busy for a moment. */
const ATTENTES_MS = [1500, 4000, 9000];

const cle = (jour: number, voix: VoixMois, unite: Unite) => `${jour}/${voix}/${unite.dit}`;

const attendre = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((oui, non) => {
    const t = setTimeout(oui, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      non(new DOMException('Aborted', 'AbortError'));
    });
  });

const estUnSon = (octets: ArrayBuffer) => {
  if (octets.byteLength < 1024) return false;
  const [a, b, c] = new Uint8Array(octets, 0, 3);
  return (a === 0x49 && b === 0x44 && c === 0x33) || (a === 0xff && (b! & 0xe0) === 0xe0);
};

/** One request to our site. Throws PanneVoix. */
const demander = async (voix: VoixMois, unite: Unite, signal?: AbortSignal): Promise<Morceau> => {
  let panne: Panne = 'reseau';
  for (let essai = 0; essai <= ATTENTES_MS.length; essai++) {
    if (essai) await attendre(ATTENTES_MS[essai - 1]!, signal);
    const token = await getAccessToken();
    if (!token) throw new PanneVoix('compte');
    let reponse: Response;
    try {
      reponse = await fetch(`${getAPIBaseUrl()}/fishaudio/tts?timestamps=1`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        // The very body the recordings are kept under: do not add anything to it.
        body: JSON.stringify({
          text: unite.dit,
          reference_id: VOIX_MOIS[voix].id,
          format: 'mp3',
          mp3_bitrate: 128,
        }),
        signal,
      });
    } catch (e) {
      if (signal?.aborted) throw e;
      panne = 'reseau';
      // No network at all: the reader is told at once rather than after 15 seconds.
      if (essai >= 1) break;
      continue;
    }
    if (reponse.status === 401) throw new PanneVoix('compte');
    if (reponse.status === 402) throw new PanneVoix('plus');
    if (reponse.status === 429) throw new PanneVoix('quota');
    if (!reponse.ok) {
      panne = reponse.status === 503 ? 'occupe' : 'reseau';
      continue;
    }
    try {
      const { audio, words } = parseFishTimestampStream(await reponse.text());
      const octets = audio.slice().buffer as ArrayBuffer;
      if (estUnSon(octets)) {
        return {
          octets,
          mots: compterMots(words),
          duree: octets.byteLength / OCTETS_PAR_SECONDE,
        };
      }
    } catch (e) {
      if (signal?.aborted) throw e;
    }
    panne = 'reseau';
  }
  throw new PanneVoix(panne);
};

/** Asked for by the player and by the fetching ahead at once: fetched once. */
const enRoute = new Map<string, Promise<Morceau>>();

/** The recording of one request of a session. Throws PanneVoix. */
export const chargerMorceau = async (
  jour: number,
  voix: VoixMois,
  unite: Unite,
  index: number,
  signal?: AbortSignal,
): Promise<Morceau> => {
  const k = cle(jour, voix, unite);
  const deja = enRoute.get(k);
  if (deja) {
    try {
      return await deja;
    } catch (e) {
      // Given up by whoever asked first (the screen was left): ours goes on.
      if ((e as Error)?.name !== 'AbortError' || signal?.aborted) throw e;
    }
  }
  const promesse = chercher(k, jour, voix, unite, index, signal);
  enRoute.set(k, promesse);
  try {
    return await promesse;
  } finally {
    if (enRoute.get(k) === promesse) enRoute.delete(k);
  }
};

const chercher = async (
  k: string,
  jour: number,
  voix: VoixMois,
  unite: Unite,
  index: number,
  signal?: AbortSignal,
): Promise<Morceau> => {
  if (jour === SEANCE_OFFERTE) {
    const offerte = await seanceOfferte().catch(() => null);
    const clip = offerte?.voix[voix]?.[index];
    if (!clip) throw new PanneVoix('reseau');
    const r = await fetch(`/mois/${MOIS.id}/${voix}-${index + 1}.mp3`, { signal });
    if (!r.ok) throw new PanneVoix('reseau');
    return { octets: await r.arrayBuffer(), mots: clip.mots, duree: clip.duree };
  }
  const garde = await lireVoix(k);
  if (garde && estUnSon(garde.octets)) return garde;
  const morceau = await demander(voix, unite, signal);
  await garderVoix({ cle: k, jour, ...morceau });
  return morceau;
};

/**
 * Fetches a whole session ahead, two requests at a time, from where the reader is.
 * False when it stops on a failure.
 */
export const preparerSeance = async (
  jour: number,
  voix: VoixMois,
  unites: Unite[],
  signal?: AbortSignal,
  recu?: (index: number, duree: number) => void,
  depuis = 0,
): Promise<boolean> => {
  let suivante = 0;
  let bon = true;
  const file = async () => {
    while (bon && suivante < unites.length && !signal?.aborted) {
      const i = (depuis + suivante++) % unites.length;
      try {
        if (!recu && (await aLaVoix(cle(jour, voix, unites[i]!)))) continue;
        const { duree } = await chargerMorceau(jour, voix, unites[i]!, i, signal);
        recu?.(i, duree);
      } catch {
        bon = false;
      }
    }
  };
  await Promise.all([file(), file()]);
  return bon && !signal?.aborted;
};
