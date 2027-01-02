import { annoncesDuJour } from '@/libs/ouiread/annonces';

// The news behind the bell, for the phone app (libs/ouiread/annonces.ts). The
// site reads the same list from its own code.

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(
    { annonces: annoncesDuJour() },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
