import { type NextRequest } from 'next/server';
import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { TEXTE_NOUVELLES } from '@/libs/ouiread/nouvelles';

// The reader's consent to news by e-mail (owner's question, 29 Nov 2026: « on
// peut se permettre d'envoyer des emails ? » — CNIL: commercial e-mails to a
// private person need a prior, specific consent, an unticked box; creating an
// account is not enough). Kept in the account's app_metadata, which the reader
// cannot write himself, with the date and the exact sentence he accepted.

export async function POST(req: NextRequest) {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return Response.json({ error: 'NOT_AUTHENTICATED' }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { oui?: unknown } | null;
  if (typeof body?.oui !== 'boolean')
    return Response.json({ error: 'BAD_REQUEST' }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.getUserById(user.id);
  if (error || !data?.user) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const { error: erreur } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: {
      ...(data.user.app_metadata ?? {}),
      nouvelles_email: { oui: body.oui, le: new Date().toISOString(), texte: TEXTE_NOUVELLES },
    },
  });
  if (erreur) return Response.json({ error: erreur.message }, { status: 500 });
  return Response.json({ oui: body.oui });
}
