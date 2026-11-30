// What the profile routes answer when something goes wrong (audit of 30 Nov
// 2026: readers saw the database's own words, in English). A refusal the
// reader can fix keeps its code, which the site and the app turn into their
// own sentence, plus that sentence in « message »; anything else is a French
// sentence, never the database's message.

export const MESSAGES_PROFIL: Record<string, string> = {
  PSEUDO_INVALID: '3 à 20 caractères : lettres, chiffres, espaces, « _ », « . » ou « - ».',
  PSEUDO_RESERVED: 'Ce pseudo est réservé. Choisissez-en un autre.',
  PSEUDO_TAKEN: 'Ce pseudo est déjà pris. Choisissez-en un autre.',
  AVATAR_TYPE: 'Choisissez une image (JPEG, PNG ou WebP).',
  AVATAR_EMPTY: 'Cette image est vide. Choisissez-en une autre.',
  AVATAR_TOO_LARGE: 'Cette image est trop lourde.',
};

export const CONNEXION = 'Connectez-vous pour modifier votre profil.';
export const ENREGISTREMENT = 'Votre profil n’a pas pu être enregistré. Réessayez dans un instant.';
export const LECTURE = 'Votre profil n’a pas pu être lu. Réessayez dans un instant.';
export const PHOTOS = 'Les photos de profil ne sont pas disponibles pour le moment.';

/** A refusal with its code and the French sentence. */
export const refus = (code: string, status: number) =>
  Response.json({ error: code, message: MESSAGES_PROFIL[code] ?? ENREGISTREMENT }, { status });

/** A French sentence; the database's own message goes to the logs only. */
export const echec = (texte: string, status: number, cause?: { message?: string } | null) => {
  if (cause?.message) console.error('profile:', cause.message);
  return Response.json({ error: texte }, { status });
};
