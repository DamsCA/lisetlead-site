import { validateUserAndToken } from '@/utils/access';
import { enArrierePlan } from '@/libs/ouiread/arrierePlan';
import { giveBooksToNewAccount } from '@/libs/ouiread/welcomeGift';
import { json } from '../defi/serveur';

// POST -> the welcome books of an account made away from the library (the guided month,
// the challenge, the account page). Asked by components/LivresOfferts.tsx, once per
// account; the server gives them once whatever is asked (libs/ouiread/welcomeGift.ts).
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json({ error: 'NOT_AUTHENTICATED' }, 401);
  const cadeau = giveBooksToNewAccount(user.id);
  // The app may be closed while the files are being copied.
  enArrierePlan(cadeau);
  const { hash, settled } = await cadeau;
  return settled ? json({ hash }) : json({ error: 'Réessayez plus tard.' }, 503);
}
