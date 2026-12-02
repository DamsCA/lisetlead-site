import { beforeEach, describe, expect, it, vi } from 'vitest';

// Audit of 2 Dec 2026, hole 1: the `files` row holds the size the client
// declared. Before the server trusts an upload (share links), it measures the
// real object; one bigger than its row is billed at its real size, and deleted
// with its row when that goes over the quota.

const objectSizeMock = vi.fn();
const deleteObjectMock = vi.fn();
const updates: Array<{ id: string; values: Record<string, unknown> }> = [];
const deletedRows: string[] = [];
let usage: number | null = 0;

vi.mock('@/utils/access', () => ({ STORAGE_QUOTA_GRACE_BYTES: 0 }));
vi.mock('@/utils/object', () => ({
  objectSize: (...a: unknown[]) => objectSizeMock(...a),
  deleteObject: (...a: unknown[]) => deleteObjectMock(...a),
}));

import { checkRealSize } from '@/utils/storageQuota';

const supabase = {
  rpc: async () =>
    usage === null ? { data: null, error: { message: 'down' } } : { data: usage, error: null },
  from: () => ({
    update: (values: Record<string, unknown>) => ({
      eq: async (_c: string, id: string) => {
        updates.push({ id, values });
        return { error: null };
      },
    }),
    delete: () => ({
      eq: async (_c: string, id: string) => {
        deletedRows.push(id);
        return { error: null };
      },
    }),
    // Page-by-page fallback when the RPC fails: down too.
    select: () => {
      const q: Record<string, unknown> = {};
      for (const m of ['eq', 'is', 'order']) q[m] = () => q;
      q['range'] = async () => ({ data: null, error: { message: 'down' } });
      return q;
    },
  }),
} as never;

const check = (recordedSize: number, quota = 1000) =>
  checkRealSize({
    supabase,
    userId: 'u1',
    fileId: 'row-1',
    fileKey: 'u1/Readest/Books/h/h.epub',
    recordedSize,
    quota,
  });

beforeEach(() => {
  objectSizeMock.mockReset();
  deleteObjectMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  updates.length = 0;
  deletedRows.length = 0;
  usage = 0;
});

describe('checkRealSize', () => {
  it('passes an object no bigger than its row, without writing', async () => {
    objectSizeMock.mockResolvedValue(500);
    expect(await check(500)).toEqual({ ok: true, size: 500 });
    expect(updates).toEqual([]);
    expect(deleteObjectMock).not.toHaveBeenCalled();
  });

  it('reports a missing object', async () => {
    objectSizeMock.mockResolvedValue(null);
    expect(await check(500)).toEqual({ ok: false, reason: 'missing' });
  });

  it('bills a bigger object at its real size when it fits', async () => {
    objectSizeMock.mockResolvedValue(800);
    usage = 900;
    expect(await check(1)).toEqual({ ok: true, size: 800 });
    expect(updates).toEqual([{ id: 'row-1', values: { file_size: 800 } }]);
    expect(deleteObjectMock).not.toHaveBeenCalled();
  });

  it('deletes the object and its row when the real size goes over the quota', async () => {
    objectSizeMock.mockResolvedValue(5 * 1024 * 1024 * 1024);
    usage = 5 * 1024 * 1024 * 1024;
    expect(await check(1)).toEqual({ ok: false, reason: 'over_quota' });
    expect(deleteObjectMock).toHaveBeenCalledWith('u1/Readest/Books/h/h.epub');
    expect(deletedRows).toEqual(['row-1']);
  });

  it('keeps the row (billed at the real size) when the bytes could not be deleted', async () => {
    objectSizeMock.mockResolvedValue(5000);
    usage = 5000;
    deleteObjectMock.mockResolvedValue(new Response(null, { status: 500 }));
    expect(await check(1)).toEqual({ ok: false, reason: 'over_quota' });
    expect(deletedRows).toEqual([]);
    expect(updates).toEqual([{ id: 'row-1', values: { file_size: 5000 } }]);
  });

  it('is unavailable when the usage cannot be read', async () => {
    objectSizeMock.mockResolvedValue(5000);
    usage = null;
    expect(await check(1)).toEqual({ ok: false, reason: 'unavailable' });
    expect(deleteObjectMock).not.toHaveBeenCalled();
  });
});
