import { versionsAppli } from '@/libs/ouiread/versionsAppli';

// What the phone apps ask at each opening, to announce an update
// (libs/ouiread/versionsAppli.ts, library/components/MiseAJour.tsx).

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(await versionsAppli(), {
    headers: { 'Cache-Control': 'public, max-age=300' },
  });
}
