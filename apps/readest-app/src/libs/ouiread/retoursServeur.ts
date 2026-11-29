import { type NextRequest } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';

// Server side of « Signaler un problème » (api/retours): the R2 bucket where the
// messages live and the owner check for /stats.

interface Objet {
  key: string;
}
interface RetoursBucket {
  get: (key: string) => Promise<{
    text: () => Promise<string>;
    arrayBuffer: () => Promise<ArrayBuffer>;
    httpMetadata?: { contentType?: string };
  } | null>;
  put: (
    key: string,
    value: string | ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: { contentType?: string } },
  ) => Promise<unknown>;
  delete: (keys: string | string[]) => Promise<void>;
  list: (options: { prefix: string; limit?: number; cursor?: string }) => Promise<{
    objects: Objet[];
    truncated: boolean;
    cursor?: string;
  }>;
}

export const bucketRetours = (): RetoursBucket | undefined => {
  try {
    return (getCloudflareContext().env as { VOICE_CACHE?: RetoursBucket }).VOICE_CACHE;
  } catch {
    return undefined;
  }
};

export const estAdmin = async (req: NextRequest) => {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return { user: null, admin: false };
  const { data } = await createSupabaseAdminClient()
    .from('admins_stats')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  return { user, admin: !!data };
};
