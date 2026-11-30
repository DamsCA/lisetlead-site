import { ANNONCES } from '@/libs/ouiread/annonces';

// The news behind the bell, for the phone app (libs/ouiread/annonces.ts). The
// site reads the same list from its own code.

export const dynamic = 'force-static';

export function GET() {
  return Response.json(
    { annonces: ANNONCES },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
