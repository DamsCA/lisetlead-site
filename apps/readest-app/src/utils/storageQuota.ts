import type { createSupabaseAdminClient } from '@/utils/supabase';
import { STORAGE_QUOTA_GRACE_BYTES } from '@/utils/access';
import { deleteObject, objectSize } from '@/utils/object';

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

// The reader's live storage, from the database. The SQL function
// (ouiread-extras.sql) sums it in one query; until it exists, the rows are
// added up page by page (the API returns at most 1,000 rows at a time).
// NaN on any error: the caller refuses.
export const readStorageUsage = async (supabase: AdminClient, userId: string): Promise<number> => {
  const { data, error } = await supabase.rpc('ouiread_storage_usage', { p_user_id: userId });
  if (!error) return Number(data);
  let total = 0;
  for (let from = 0; ; from += 1000) {
    const { data: rows, error: rowsError } = await supabase
      .from('files')
      .select('file_size')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('id')
      .range(from, from + 999);
    if (rowsError || !rows) return NaN;
    for (const row of rows) total += Number(row.file_size) || 0;
    if (rows.length < 1000) return total;
  }
};

export type RealSizeCheck =
  | { ok: true; size: number }
  | { ok: false; reason: 'missing' | 'over_quota' | 'unavailable' };

// Measures what is really stored under a `files` row before the server trusts
// it (audit of 2 Dec 2026: the row holds the size the client declared, and an
// upload URL signed before the Content-Length fix took any size). An object
// bigger than its row is billed at its real size; if that puts the reader over
// the quota, the object and its row are deleted.
export const checkRealSize = async ({
  supabase,
  userId,
  fileId,
  fileKey,
  recordedSize,
  quota,
}: {
  supabase: AdminClient;
  userId: string;
  fileId: string;
  fileKey: string;
  recordedSize: number;
  quota: number;
}): Promise<RealSizeCheck> => {
  const size = await objectSize(fileKey);
  if (size === null) return { ok: false, reason: 'missing' };
  if (size <= (Number(recordedSize) || 0)) return { ok: true, size };

  const { error: resizeError } = await supabase
    .from('files')
    .update({ file_size: size })
    .eq('id', fileId);
  if (resizeError) return { ok: false, reason: 'unavailable' };

  const usage = await readStorageUsage(supabase, userId);
  if (!Number.isFinite(usage)) return { ok: false, reason: 'unavailable' };
  if (usage > quota + STORAGE_QUOTA_GRACE_BYTES) {
    // R2 answers with a Response, S3 throws. If the bytes stay, so does the
    // row, at their real size: they keep counting against the quota.
    let deleted = false;
    try {
      const response = await deleteObject(fileKey);
      deleted = !(response instanceof Response) || response.ok;
    } catch (error) {
      console.error('Oversized object could not be deleted:', fileKey, error);
    }
    if (deleted) await supabase.from('files').delete().eq('id', fileId);
    return { ok: false, reason: 'over_quota' };
  }
  return { ok: true, size };
};
