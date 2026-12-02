import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextApiRequest, NextApiResponse } from 'next';

// Audit of 2 Dec 2026, hole 1: the upload URL binds the declared size
// (utils/r2.ts), so the route must sign that size and record that same size,
// including when a row already exists for the key (otherwise a 1-byte row
// could be re-signed for 500 MB and never billed).

const getUploadSignedUrlMock = vi.fn();
let existing: Record<string, unknown> | null = null;
let usage = 0;
const updates: Array<{ id: string; values: Record<string, unknown> }> = [];
const inserts: Array<Record<string, unknown>> = [];

vi.mock('@/utils/cors', () => ({
  corsAllMethods: {},
  runMiddleware: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/utils/access', () => ({
  validateUserAndToken: async () => ({ user: { id: 'u1' }, token: 'tok' }),
  getStoragePlanData: () => ({ usage: 0, quota: 1000 }),
  STORAGE_QUOTA_GRACE_BYTES: 0,
}));
vi.mock('@/utils/object', async (orig) => {
  const actual = await orig<typeof import('@/utils/object')>();
  return {
    ...actual,
    getUploadSignedUrl: (...a: unknown[]) => getUploadSignedUrlMock(...a),
    getDownloadSignedUrl: async () => 'https://r2/download',
  };
});
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    rpc: async () => ({ data: usage, error: null }),
    from: () => {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'limit']) q[m] = () => q;
      q['single'] = async () =>
        existing ? { data: existing, error: null } : { data: null, error: { code: 'PGRST116' } };
      q['insert'] = (rows: Array<Record<string, unknown>>) => {
        inserts.push(...rows);
        return {
          select: () => ({ single: async () => ({ data: { id: 'new-row' }, error: null }) }),
        };
      };
      q['update'] = (values: Record<string, unknown>) => ({
        eq: async (_c: string, id: string) => {
          updates.push({ id, values });
          return { error: null };
        },
      });
      q['delete'] = () => ({ eq: async () => ({ error: null }) });
      return q;
    },
  }),
}));

import handler from '@/pages/api/storage/upload';

const call = async (body: Record<string, unknown>) => {
  const req = {
    method: 'POST',
    headers: { authorization: 'Bearer t' },
    body,
  } as unknown as NextApiRequest;
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as NextApiResponse;
  await handler(req, res);
  return res as unknown as { status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> };
};

beforeEach(() => {
  getUploadSignedUrlMock.mockReset().mockResolvedValue('https://r2/upload');
  existing = null;
  usage = 0;
  updates.length = 0;
  inserts.length = 0;
});

describe('POST /api/storage/upload — the signed size is the recorded size', () => {
  it('signs and records the declared size for a new file', async () => {
    usage = 300;
    const res = await call({ fileName: 'Readest/Books/h/h.epub', fileSize: 300, bookHash: 'h' });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(inserts[0]).toMatchObject({ file_key: 'u1/Readest/Books/h/h.epub', file_size: 300 });
    expect(getUploadSignedUrlMock).toHaveBeenCalledWith('u1/Readest/Books/h/h.epub', 300, 1800);
  });

  it('re-records an existing row at the newly declared size before signing it', async () => {
    existing = { id: 'row-1', file_size: 1, deleted_at: null };
    usage = 900;
    const res = await call({ fileName: 'Readest/Books/h/h.epub', fileSize: 900 });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(updates).toEqual([{ id: 'row-1', values: { file_size: 900, deleted_at: null } }]);
    expect(getUploadSignedUrlMock).toHaveBeenCalledWith('u1/Readest/Books/h/h.epub', 900, 1800);
  });

  it('puts the old size back and signs nothing when the new size is over the quota', async () => {
    existing = { id: 'row-1', file_size: 1, deleted_at: null };
    usage = 2000; // what the database counts once the row says 1,999 (quota: 1,000)
    const res = await call({ fileName: 'Readest/Books/h/h.epub', fileSize: 1999 });
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ usage: 2 }));
    expect(getUploadSignedUrlMock).not.toHaveBeenCalled();
    expect(updates).toEqual([
      { id: 'row-1', values: { file_size: 1999, deleted_at: null } },
      { id: 'row-1', values: { file_size: 1, deleted_at: null } },
    ]);
  });

  it('brings a soft-deleted row back so its bytes count', async () => {
    existing = { id: 'row-2', file_size: 400, deleted_at: '2026-12-01T00:00:00Z' };
    usage = 400;
    const res = await call({ fileName: 'Readest/Books/h/h.epub', fileSize: 400 });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(updates).toEqual([{ id: 'row-2', values: { file_size: 400, deleted_at: null } }]);
  });

  it('leaves an unchanged row alone', async () => {
    existing = { id: 'row-3', file_size: 400, deleted_at: null };
    usage = 400;
    const res = await call({ fileName: 'Readest/Books/h/h.epub', fileSize: 400 });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(updates).toEqual([]);
    expect(getUploadSignedUrlMock).toHaveBeenCalledWith('u1/Readest/Books/h/h.epub', 400, 1800);
  });
});
