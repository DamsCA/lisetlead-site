import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOGUE } from '@/libs/ouiread/catalogue';

// Audit of 2 Dec 2026, hole 9: a link made before /api/share/create refused
// catalogue books must stop serving them (metadata, download, cover, import
// all go through resolveActiveShare).

let shareRow: Record<string, unknown> | null = null;

vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq']) q[m] = () => q;
      q['maybeSingle'] = async () => ({ data: shareRow, error: null });
      q['is'] = async () => ({
        data: table === 'files' ? [{ file_key: 'u1/Readest/Books/h/h.epub' }] : [],
        error: null,
      });
      return q;
    },
  }),
}));

import { isEmpreinteFournie } from '@/libs/ouiread/livresFournis';
import { rejectionToHttp, resolveActiveShare } from '@/libs/shareServer';

const TOKEN = 'aBcDeFgHiJkLmNoPqRsTuV';
const row = (bookHash: string) => ({
  id: 's1',
  user_id: 'u1',
  book_hash: bookHash,
  book_title: 'Titre',
  book_author: null,
  book_format: 'EPUB',
  book_size: 300,
  cfi: null,
  expires_at: new Date(Date.now() + 86_400_000).toISOString(),
  revoked_at: null,
  download_count: 0,
  created_at: new Date().toISOString(),
});

beforeEach(() => {
  shareRow = null;
});

describe('catalogue books and share links', () => {
  it('knows every catalogue book by its fingerprint', () => {
    for (const livre of CATALOGUE) expect(isEmpreinteFournie(livre.hash)).toBe(true);
    expect(isEmpreinteFournie(` ${CATALOGUE[0]!.hash.toUpperCase()} `)).toBe(true);
    expect(isEmpreinteFournie('0123456789abcdef0123456789abcdef')).toBe(false);
  });

  it('stops an existing link to a catalogue book', async () => {
    shareRow = row(CATALOGUE[0]!.hash);
    const result = await resolveActiveShare(TOKEN);
    expect(result).toEqual({ ok: false, reason: { kind: 'not_shareable' } });
    if (!result.ok) {
      const { status, body } = rejectionToHttp(result.reason);
      expect(status).toBe(403);
      expect(body.code).toBe('not_shareable');
    }
  });

  it('stops a link to a welcome book', async () => {
    shareRow = row('ad24a93423abbba362527553b81bc76e');
    const result = await resolveActiveShare(TOKEN);
    expect(result).toEqual({ ok: false, reason: { kind: 'not_shareable' } });
  });

  it('still resolves a link to an ordinary book', async () => {
    shareRow = row('0123456789abcdef0123456789abcdef');
    const result = await resolveActiveShare(TOKEN);
    expect(result.ok).toBe(true);
  });
});
