// Shared by the scripts of the guided month (src/libs/ouiread/mois): the app's own
// cut of the book, run in Node, so that what is recorded ahead of the readers is
// exactly what their phones will ask for. The book's text never enters this
// repository, except the first session, offered to everybody.
import { readFileSync } from 'node:fs';
import { loadChunker } from '../voix-livres/outils.mjs';

/** The sessions as the app cuts them, from an EPUB of the book. */
export const seancesDe = async (epub) => {
  const app = await loadChunker();
  try {
    const { MOIS, VOIX_MOIS } = await app.load('/src/libs/ouiread/mois/mois.ts');
    const texte = await app.load('/src/libs/ouiread/mois/texte.ts');
    const octets = readFileSync(epub);
    const livre = texte.lireLivre(
      octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.length),
    );
    if (!texte.memeDecoupe(livre, MOIS)) {
      throw new Error(`the book is cut differently: ${livre.map((c) => c.length).join(',')}`);
    }
    const seances = MOIS.seances.map((s) => {
      const blocs = texte.blocsDe(livre, s);
      return { ...s, blocs, unites: texte.unitesSeance(blocs, s) };
    });
    return { MOIS, VOIX_MOIS, seances };
  } finally {
    await app.close();
  }
};

/** The request a phone sends for it (services/mois/voixSeance.ts): the site keeps the answer under this very text. */
export const corpsDe = (dit, reference) =>
  JSON.stringify({ text: dit, reference_id: reference, format: 'mp3', mp3_bitrate: 128 });
