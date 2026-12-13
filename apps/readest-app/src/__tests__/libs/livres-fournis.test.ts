import { describe, expect, it, vi } from 'vitest';
import type { ZipWriter } from '@zip.js/zip.js';
import type { Book } from '@/types/book';
import type { AppService } from '@/types/system';
import type { FileSyncProvider } from '@/services/sync/file/provider';
import type { LocalStore } from '@/services/sync/file/localStore';
import { CATALOGUE } from '@/libs/ouiread/catalogue';
import { isLivreFourni } from '@/libs/ouiread/livresFournis';
import { getBookContextMenuItemIds } from '@/app/library/utils/libraryUtils';
import { addBackupEntriesToZip, reviveRestoredBooks } from '@/services/backupService';
import { FileSyncEngine } from '@/services/sync/file/engine';

// Owner, 13 Dec 2026: the books we hand out never leave as a file; a reader's
// own books still do.

const CA_MARCHE = 'ad24a93423abbba362527553b81bc76e';
const PERSO = '0123456789abcdef0123456789abcdef';

const livre = (hash: string, plus: Partial<Book> = {}): Book => ({
  hash,
  format: 'EPUB',
  title: 'Titre',
  author: 'A',
  createdAt: 1,
  updatedAt: 1,
  downloadedAt: 5,
  uploadedAt: 5,
  ...plus,
});

vi.mock('@/services/features', async (original) => ({
  ...(await original<typeof import('@/services/features')>()),
  READEST_CLOUD_ENABLED: true,
}));

describe('isLivreFourni', () => {
  it('knows the library, the welcome books and their older versions', () => {
    for (const l of CATALOGUE) expect(isLivreFourni(livre(l.hash))).toBe(true);
    expect(isLivreFourni(livre(CA_MARCHE))).toBe(true);
    expect(isLivreFourni(livre('00cb4fcf4ababf920d68678aee804a62'))).toBe(true);
  });

  it('knows an unlisted version by the identifier inside the file', () => {
    const metadata = (identifier: string) => ({ identifier }) as Book['metadata'];
    expect(
      isLivreFourni(livre(PERSO, { metadata: metadata('urn:lisetlead:catalogue:le-fonceur') })),
    ).toBe(true);
    expect(isLivreFourni(livre(PERSO, { metadata: metadata('urn:isbn:9782290114216') }))).toBe(
      false,
    );
  });

  it("leaves a reader's own book alone", () => {
    expect(isLivreFourni(livre(PERSO))).toBe(false);
  });
});

describe('the ways out', () => {
  it('share entry: only for own books', () => {
    expect(getBookContextMenuItemIds(livre(CA_MARCHE), true)).not.toContain('share');
    expect(getBookContextMenuItemIds(livre(PERSO), true)).toContain('share');
  });

  it('backup zip: no file for our books, but their progress and cover stay', async () => {
    const ajoutes: string[] = [];
    const contenus: unknown[] = [];
    const writer = {
      add: async (nom: string, lecteur: { array?: Uint8Array }) => {
        ajoutes.push(nom);
        contenus.push(lecteur.array);
      },
    } as unknown as ZipWriter<unknown>;
    const service = {
      loadLibraryBooks: async () => [livre(CA_MARCHE), livre(PERSO)],
      loadSettings: async () => ({}) as never,
      resolveFilePath: async () => '/Books',
      readDirectory: async () => [
        { path: `${CA_MARCHE}/Ça marche.epub`, size: 10 },
        { path: `${CA_MARCHE}\\Ça marche.epub`, size: 10 },
        { path: `${CA_MARCHE}/config.json`, size: 10 },
        { path: `${CA_MARCHE}/cover.png`, size: 10 },
        { path: `${PERSO}/mien.epub`, size: 10 },
      ],
      readFile: async () => new ArrayBuffer(8),
    } as unknown as AppService;
    await addBackupEntriesToZip(writer, service, {});
    expect(ajoutes.filter((n) => n.includes('/'))).toEqual([
      `${CA_MARCHE}/config.json`,
      `${CA_MARCHE}/cover.png`,
      `${PERSO}/mien.epub`,
    ]);
    const biblio = JSON.parse(new TextDecoder().decode(contenus[0] as Uint8Array)) as Book[];
    expect(biblio.map((b) => b.downloadedAt)).toEqual([null, 5]);
  });

  it('restoring a deleted book of ours asks the account for its file again', () => {
    const nôtre = livre(CA_MARCHE, { downloadedAt: null });
    const mien = livre(PERSO, { downloadedAt: null });
    reviveRestoredBooks([
      { book: nôtre, backup: livre(CA_MARCHE, { downloadedAt: null }) },
      { book: mien, backup: livre(PERSO, { downloadedAt: 7 }) },
    ]);
    expect(nôtre.downloadedAt).toBeNull();
    expect(mien.downloadedAt).toBe(7);
  });

  it("reader's own server: our file is never sent, their own is", async () => {
    const uploadStream = vi.fn(async () => true);
    const provider = {
      rootPath: '/',
      head: async () => null,
      ensureDir: async () => {},
      uploadStream,
    } as unknown as FileSyncProvider;
    const store = {
      resolveLocalBookPath: async () => ({ path: '/x.epub', size: 1 }),
    } as unknown as LocalStore;
    const moteur = new FileSyncEngine(provider, store);
    expect(await moteur.pushBookFile(livre(CA_MARCHE))).toEqual({
      uploaded: false,
      reason: 'not-exportable',
    });
    expect(uploadStream).not.toHaveBeenCalled();
    expect(await moteur.pushBookFile(livre(PERSO))).toEqual({ uploaded: true });
  });
});
