// What readers send with « Signaler un problème » (owner's request, 29 Nov
// 2026: « qu'ils puissent envoyer des feedbacks pour savoir qu'est-ce qui bug
// dans l'application »). Shared by the site's window, the phone app and the
// server route (api/retours), which stores each message in the app's R2 bucket
// under retours/ and shows them on /stats.

export const TYPES_RETOUR = ['bug', 'idee', 'autre'] as const;
export type TypeRetour = (typeof TYPES_RETOUR)[number];

export const SOURCES_RETOUR = ['site', 'android', 'ios'] as const;
export type SourceRetour = (typeof SOURCES_RETOUR)[number];

export const MESSAGE_MIN = 3;
export const MESSAGE_MAX = 2000;
/**
 * Decoded size of the screenshot, after the window has shrunk it (1280 px,
 * JPEG, lower quality until it fits: components/SignalerProbleme.tsx). Was
 * 500 KB; 250 KB since the audit of 2 Dec 2026, as anyone may send one. A
 * 1280 px screen in JPEG at 0.45 or 0.3 weighs well under that.
 */
export const CAPTURE_MAX_OCTETS = 250_000;
export const ERREURS_MAX = 10;

export interface ErreurJournal {
  quand: string;
  message: string;
  ou?: string;
}

export interface ContexteRetour {
  source: SourceRetour;
  page?: string;
  ecran?: string;
  langue?: string;
  version?: string;
  livre?: string;
  erreurs?: ErreurJournal[];
}

export interface EnvoiRetour {
  type: TypeRetour;
  message: string;
  email?: string;
  /** data:image/jpeg;base64,… */
  capture?: string;
  contexte: ContexteRetour;
}

/** One stored message, as /stats reads it. */
export interface Retour extends Omit<EnvoiRetour, 'capture' | 'email'> {
  id: string;
  le: string;
  email: string | null;
  compte: string | null;
  appareil: string | null;
  pays: string | null;
  capture: string | null;
}

const texte = (v: unknown, max: number) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;

const RE_CAPTURE = /^data:image\/(jpeg|webp|png);base64,([A-Za-z0-9+/]+=*)$/;
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Decoded size of a base64 string. */
export const octetsBase64 = (b64: string) =>
  Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);

/** Checks what the window sent; anything unexpected is dropped or refused. */
export const lireEnvoi = (
  corps: unknown,
): { ok: true; envoi: EnvoiRetour } | { ok: false; erreur: string } => {
  if (!corps || typeof corps !== 'object') return { ok: false, erreur: 'BAD_REQUEST' };
  const c = corps as Record<string, unknown>;
  const type = TYPES_RETOUR.includes(c['type'] as TypeRetour) ? (c['type'] as TypeRetour) : null;
  if (!type) return { ok: false, erreur: 'BAD_TYPE' };
  const message = typeof c['message'] === 'string' ? c['message'].trim() : '';
  if (message.length < MESSAGE_MIN) return { ok: false, erreur: 'MESSAGE_TOO_SHORT' };
  if (message.length > MESSAGE_MAX) return { ok: false, erreur: 'MESSAGE_TOO_LONG' };

  const email = texte(c['email'], 200);
  if (email && !RE_EMAIL.test(email)) return { ok: false, erreur: 'BAD_EMAIL' };

  let capture: string | undefined;
  if (typeof c['capture'] === 'string' && c['capture']) {
    const m = RE_CAPTURE.exec(c['capture']);
    if (!m) return { ok: false, erreur: 'BAD_CAPTURE' };
    if (octetsBase64(m[2]!) > CAPTURE_MAX_OCTETS) return { ok: false, erreur: 'CAPTURE_TOO_BIG' };
    capture = c['capture'];
  }

  const x = (c['contexte'] && typeof c['contexte'] === 'object' ? c['contexte'] : {}) as Record<
    string,
    unknown
  >;
  const source = SOURCES_RETOUR.includes(x['source'] as SourceRetour)
    ? (x['source'] as SourceRetour)
    : 'site';
  const erreurs = Array.isArray(x['erreurs'])
    ? (x['erreurs'] as unknown[])
        .slice(-ERREURS_MAX)
        .filter((e): e is Record<string, unknown> => !!e && typeof e === 'object')
        .map((e) => ({
          quand: texte(e['quand'], 40) ?? '',
          message: texte(e['message'], 500) ?? '',
          ...(texte(e['ou'], 300) ? { ou: texte(e['ou'], 300) } : {}),
        }))
        .filter((e) => e.message)
    : [];

  return {
    ok: true,
    envoi: {
      type,
      message,
      ...(email ? { email } : {}),
      ...(capture ? { capture } : {}),
      contexte: {
        source,
        page: texte(x['page'], 300),
        ecran: texte(x['ecran'], 40),
        langue: texte(x['langue'], 20),
        version: texte(x['version'], 40),
        livre: texte(x['livre'], 200),
        erreurs,
      },
    },
  };
};

/** « iPhone · Safari », « Android · TikTok »… for /stats. */
export const resumeAppareil = (ua: string | null | undefined) => {
  if (!ua) return 'Appareil inconnu';
  const tel = /iPhone|iPad/.test(ua)
    ? 'iPhone'
    : /Android/.test(ua)
      ? 'Android'
      : /Macintosh/.test(ua)
        ? 'Mac'
        : /Windows/.test(ua)
          ? 'PC Windows'
          : 'Autre';
  const nav = /LisetLead|okhttp|CFNetwork/.test(ua)
    ? 'appli Lis et Lead'
    : /musical_ly|TikTok|BytedanceWebview/i.test(ua)
      ? 'dans TikTok'
      : /Instagram/.test(ua)
        ? 'dans Instagram'
        : /FBAN|FBAV/.test(ua)
          ? 'dans Facebook'
          : /EdgA?\//.test(ua)
            ? 'Edge'
            : /SamsungBrowser/.test(ua)
              ? 'Samsung Internet'
              : /CriOS|Chrome\//.test(ua)
                ? 'Chrome'
                : /Firefox|FxiOS/.test(ua)
                  ? 'Firefox'
                  : /Safari/.test(ua)
                    ? 'Safari'
                    : 'navigateur';
  return `${tel} · ${nav}`;
};

export const NOMS_TYPE: Record<TypeRetour, string> = {
  bug: 'Quelque chose ne marche pas',
  idee: 'Une idée',
  autre: 'Autre',
};
