import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOGUE } from '@/libs/ouiread/catalogue';

// Audit of 2 Dec 2026: share links must not hand out the paid Lis et Lead
// library (hole 9), and the shared file is measured in storage before the link
// goes public (hole 1).

const checkRealSizeMock = vi.fn();
const shareInserts: Array<Record<string, unknown>> = [];
const tablesRead: string[] = [];
let bookFiles: Array<Record<string, unknown>> = [];

vi.mock('@/utils/access', () => ({
  validateUserAndToken: async () => ({ user: { id: 'u1' }, token: 'tok' }),
  getStoragePlanData: () => ({ usage: 0, quota: 1000 }),
}));
vi.mock('@/utils/storageQuota', () => ({
  checkRealSize: (...a: unknown[]) => checkRealSizeMock(...a),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      tablesRead.push(table);
      if (table === 'book_shares') {
        const q: Record<string, unknown> = {};
        for (const m of ['select', 'eq', 'is']) q[m] = () => q;
        q['gt'] = async () => ({ count: 0, error: null });
        q['insert'] = async (row: Record<string, unknown>) => {
          shareInserts.push(row);
          return { error: null };
        };
        return q;
      }
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq']) q[m] = () => q;
      q['is'] = async () => ({ data: bookFiles, error: null });
      return q;
    },
  }),
}));

import { POST } from '@/app/api/share/create/route';

const post = (body: Record<string, unknown>) =>
  POST(
    new Request('https://lisetlead.com/api/share/create', {
      method: 'POST',
      headers: { authorization: 'Bearer t', 'Content-Type': 'application/json' },
      body: JSON.stringify({ expirationDays: 7, title: 'Un livre', format: 'EPUB', ...body }),
    }),
  );

beforeEach(() => {
  checkRealSizeMock.mockReset().mockResolvedValue({ ok: true, size: 300 });
  shareInserts.length = 0;
  tablesRead.length = 0;
  bookFiles = [
    { id: 'row-cover', file_key: 'u1/Readest/Books/h/cover.png', file_size: 10 },
    { id: 'row-book', file_key: 'u1/Readest/Books/h/h.epub', file_size: 300 },
  ];
});

describe('POST /api/share/create', () => {
  it('refuses a book of the paid catalogue, whatever the case of its hash', async () => {
    const livre = CATALOGUE[0]!;
    for (const bookHash of [livre.hash, livre.hash.toUpperCase()]) {
      const res = await post({ bookHash });
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe('not_shareable');
    }
    expect(tablesRead).toEqual([]);
    expect(shareInserts).toEqual([]);
  });

  it('shares an ordinary book at the size measured in storage', async () => {
    checkRealSizeMock.mockResolvedValue({ ok: true, size: 321 });
    const res = await post({ bookHash: '0123456789abcdef0123456789abcdef' });
    expect(res.status).toBe(200);
    expect(checkRealSizeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        fileId: 'row-book',
        fileKey: 'u1/Readest/Books/h/h.epub',
        recordedSize: 300,
        quota: 1000,
      }),
    );
    expect(shareInserts[0]).toMatchObject({ book_size: 321 });
  });

  it('makes no link for an oversized upload over the quota', async () => {
    checkRealSizeMock.mockResolvedValue({ ok: false, reason: 'over_quota' });
    const res = await post({ bookHash: '0123456789abcdef0123456789abcdef' });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('quota_exceeded');
    expect(shareInserts).toEqual([]);
  });

  it('makes no link when the bytes are not there', async () => {
    checkRealSizeMock.mockResolvedValue({ ok: false, reason: 'missing' });
    const res = await post({ bookHash: '0123456789abcdef0123456789abcdef' });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('upload_incomplete');
    expect(shareInserts).toEqual([]);
  });
});
