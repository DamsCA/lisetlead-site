import { beforeEach, describe, expect, it, vi } from 'vitest';

// Audit of 2 Dec 2026, hole 1: importing a shared book charged the recipient
// the size the sharer declared, against the token's (up to an hour old)
// usage. The recipient is now billed what is really copied, against the live
// total from the database.

const objectSizeMock = vi.fn();
const copyObjectMock = vi.fn();
let usage: number = 0;
const inserts: Array<Record<string, unknown>> = [];

vi.mock('@/libs/shareServer', async (orig) => {
  const actual = await orig<typeof import('@/libs/shareServer')>();
  return {
    ...actual,
    resolveActiveShare: async () => ({
      ok: true,
      share: {
        userId: 'sharer',
        bookHash: 'h',
        bookSize: 1, // what the sharer declared
        cfi: null,
        bookFileKey: 'sharer/Readest/Books/h/h.epub',
        coverFileKey: null,
      },
    }),
  };
});
vi.mock('@/utils/access', () => ({
  validateUserAndToken: async () => ({ user: { id: 'me' }, token: 'jwt' }),
  // The token says nothing is used: the route must not trust it.
  getStoragePlanData: () => ({ usage: 0, quota: 1000 }),
  STORAGE_QUOTA_GRACE_BYTES: 0,
}));
vi.mock('@/utils/object', () => ({
  objectSize: (...a: unknown[]) => objectSizeMock(...a),
  objectExists: async () => true,
  copyObject: (...a: unknown[]) => copyObjectMock(...a),
}));
vi.mock('@/utils/storageQuota', () => ({
  readStorageUsage: async () => usage,
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: () => {
      // The recipient's existing rows: select().eq(user_id).eq(book_hash) -> none.
      const q: Record<string, unknown> = {};
      q['select'] = () => q;
      q['eq'] = () => ({ eq: async () => ({ data: [], error: null }) });
      q['insert'] = (row: Record<string, unknown>) => {
        inserts.push(row);
        return {
          select: () => ({ single: async () => ({ data: { id: 'new-row' }, error: null }) }),
        };
      };
      return q;
    },
  }),
}));

import { POST } from '@/app/api/share/[token]/import/route';

const importer = () =>
  POST(
    new Request('https://lisetlead.com/api/share/tok/import', {
      method: 'POST',
      headers: { authorization: 'Bearer t' },
    }),
    { params: Promise.resolve({ token: 'aBcDeFgHiJkLmNoPqRsTuV' }) },
  );

beforeEach(() => {
  objectSizeMock.mockReset();
  copyObjectMock.mockReset().mockResolvedValue(new Response(null, { status: 200 }));
  usage = 0;
  inserts.length = 0;
});

describe('POST /api/share/[token]/import', () => {
  it('records the real size of the copied book', async () => {
    objectSizeMock.mockResolvedValue(700);
    const res = await importer();
    expect(res.status).toBe(200);
    expect(inserts[0]).toMatchObject({ file_key: 'me/Readest/Books/h/h.epub', file_size: 700 });
  });

  it('refuses when the real size goes over the quota, before copying', async () => {
    objectSizeMock.mockResolvedValue(5 * 1024 * 1024 * 1024);
    const res = await importer();
    expect(res.status).toBe(402);
    expect(copyObjectMock).not.toHaveBeenCalled();
    expect(inserts).toEqual([]);
  });

  it('measures against the live usage, not the token', async () => {
    objectSizeMock.mockResolvedValue(10);
    usage = 995;
    const res = await importer();
    expect(res.status).toBe(402);
    expect(copyObjectMock).not.toHaveBeenCalled();
  });

  it('reports a missing source', async () => {
    objectSizeMock.mockResolvedValue(null);
    const res = await importer();
    expect(res.status).toBe(410);
    expect(inserts).toEqual([]);
  });
});
