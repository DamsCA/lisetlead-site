import { type NextRequest } from 'next/server';
import { validateUserAndToken } from '@/utils/access';
import { etatEssai } from '@/libs/payment/stripe/server';

// Whether this reader may start the free trial of Plus, and when a trial under
// way ends (components/OffrePlus.tsx, library/components/FinEssai.tsx).
export async function GET(req: NextRequest) {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return Response.json({ error: 'NOT_AUTHENTICATED' }, { status: 401 });
  try {
    return Response.json(await etatEssai(user.id), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    console.error('stripe essai:', e);
    return Response.json({ essai: false, finEssai: null });
  }
}
