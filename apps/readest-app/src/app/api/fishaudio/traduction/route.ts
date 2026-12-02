import { NextRequest } from 'next/server';
import { validateUserAndToken } from '@/utils/access';
import { getVoiceBucket, readOurTranslation } from '@/libs/ouiread/livresVoix';

// GET ?livre=<fingerprint> -> our own translation of a book we give, as
// [source paragraph, translation] pairs (libs/ouiread/livresVoix.ts).
//
// « It Works » is read by every reader in « Ça marche »'s French (owner's
// decision, 2 Dec 2026: « fais celui qui me coûte le moins cher »): no AI
// translation paid per reader, and one French text for all, so its audio in
// Claire and Mathieu is made once and shared. Signed-in readers only: the
// book is given with an account, and the text stays out of reach of robots.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return Response.json({ error: 'Non connecté' }, { status: 401 });

  const hash = req.nextUrl.searchParams.get('livre') ?? '';
  const bucket = getVoiceBucket();
  const translation = bucket ? await readOurTranslation(bucket, hash).catch(() => null) : null;
  if (!translation) return Response.json({ error: 'Aucune traduction' }, { status: 404 });
  return Response.json(translation, { headers: { 'Cache-Control': 'private, max-age=3600' } });
}
