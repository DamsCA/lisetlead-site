import { getSubscriptionPlan, validateUserAndToken } from '@/utils/access';
import { r2Storage } from '@/utils/r2';
import { CATALOGUE } from '@/libs/ouiread/catalogue';
import { livreAchete, livresAchetes } from '@/libs/payment/stripe/livre';

// POST { id } -> a link to the book, valid ten minutes, for Plus readers only
// (owner's rule, 28 Nov 2026: « il faut s'abonner pour pouvoir avoir accès au
// catalogue »). The books sit in the private bucket under catalogue/<id>.epub
// (libs/ouiread/catalogue.ts). Used by the site and by the phone app.
// A free reader also gets the books he bought one at a time (api/stripe/livre,
// 30 Nov 2026). GET: the ids of those books, for the library's padlocks.
export const dynamic = 'force-dynamic';

const json = (status: number, body: unknown) => Response.json(body, { status });

export async function GET(req: Request): Promise<Response> {
  const { user, token } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user || !token) return json(200, { achetes: [] });
  return json(200, { achetes: await livresAchetes(user.id) });
}

export async function POST(req: Request): Promise<Response> {
  const { user, token } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user || !token) return json(401, { error: 'NOT_AUTHENTICATED' });

  let id = '';
  try {
    const body = (await req.json()) as { id?: unknown };
    id = typeof body.id === 'string' ? body.id : '';
  } catch {
    return json(400, { error: 'invalid json' });
  }
  const livre = CATALOGUE.find((l) => l.id === id);
  if (!livre) return json(404, { error: 'UNKNOWN_BOOK' });
  if (getSubscriptionPlan(token) === 'free' && !(await livreAchete(user.id, livre.id))) {
    return json(402, { error: 'PLUS_REQUIRED' });
  }

  const bucket = process.env['R2_BUCKET_NAME'];
  if (!bucket) return json(503, { error: 'catalogue unavailable' });
  const url = await r2Storage.getDownloadSignedUrl(bucket, `catalogue/${livre.id}.epub`, 600);
  return json(200, { url, fileName: `${livre.title}.epub`, hash: livre.hash });
}
