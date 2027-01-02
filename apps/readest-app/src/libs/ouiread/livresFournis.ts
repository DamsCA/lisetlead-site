import type { Book } from '@/types/book';
import { CATALOGUE } from './catalogue';

/**
 * The books Lis et Lead hands to its readers: the paid library, the welcome
 * books, and the prizes of the reading challenge. They are read here and never
 * leave as a file (owner, 13 Dec 2026: « Il a juste le droit de mettre ses
 * fichiers à lui, mais pas exporter les fichiers que je leur envoie ») : no
 * export, no share link, not in the backup zip, not on the reader's own server.
 * A reader's own books keep all of these.
 *
 * Books are known by their fingerprint (utils/md5.ts, partialMD5), so a new
 * version of a welcome book, or a prize put in a winner's library, adds its
 * own here.
 */
const LIVRES_OFFERTS = [
  '53bac1925a8cbe10a7e06a83dc6be0d3', // It Works
  'ad24a93423abbba362527553b81bc76e', // Ça marche
  '164550dc558e5ad2bddc6f93b5823bdc', // Ça marche, Ouiread edition
  '54e93b1ed01bf4f6e1a2ae11c38d9ca5', // Ça marche, VoilaRead edition
  'bec209656e6003b13aec6ed6e8f6b335', // Ça marche, first Lis et Lead edition
  '079e62c5d31fbc55c6e00b92b7217db5', // La formule de Kevin Trudeau
  '161a179e8f03529e0eb8a6717c63633b', // La formule de Kevin Trudeau, earlier version
  '02c45b538fc10078e13dd45cd52cf2d5', // The prize of the challenge, 2026-12
];

/** Library books as they were before a correction: readers still hold them. */
const ANCIENNES_VERSIONS_CATALOGUE = [
  '00cb4fcf4ababf920d68678aee804a62',
  '048820f41345db0c4f88ba11e2007761',
  '31ae2b142dd5000cc5e9ad13470ef057',
  '49070c4a5bb7e4e11586c7f827298e12',
  '4e883573c058e403439648fe4597b4ff',
  '8e93ddd017fb449966e2b4e45329e8ea',
  'ae6019607cf92cb6830f7c83eb967d92',
  'b2bc03e6d5399325410d2666b1a754d9',
  'c4371534ffa388a12b8aa6f3b176a872',
  'c544dfa299d9fbbcec58a2e7315c29bc',
  'd3f12fc15bf698f56bfb8175c9abe070',
];

const EMPREINTES = new Set([
  ...CATALOGUE.map((livre) => livre.hash.toLowerCase()),
  ...ANCIENNES_VERSIONS_CATALOGUE,
  ...LIVRES_OFFERTS,
]);

// Written in our own EPUBs and kept from one version to the next, so a version
// missing from the lists above is still recognised once it has been opened.
const IDENTIFIANTS = [
  'lisetlead:catalogue:',
  'e4da7a8a-d558-5e87-8c4a-0181302ee558', // It Works
  'ac80ee0b-8164-514d-97be-2268e56d4a1e', // Ça marche
  '1558d850-1f1a-57ff-a9e4-30e8b43926c5', // La formule de Kevin Trudeau
];

export const isEmpreinteFournie = (hash: string): boolean =>
  EMPREINTES.has(hash.trim().toLowerCase());

export const isLivreFourni = (book: Pick<Book, 'hash' | 'metadata'>): boolean => {
  if (isEmpreinteFournie(book.hash)) return true;
  const identifiant = JSON.stringify(book.metadata?.identifier ?? '').toLowerCase();
  return IDENTIFIANTS.some((id) => identifiant.includes(id));
};
