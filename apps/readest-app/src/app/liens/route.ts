import { repondre } from '@/libs/ouiread/pageAppli';
import { SONDE_PAGE } from '@/utils/sondePage';

// The address in the TikTok bio (libs/ouiread/pageAppli.ts).

export const dynamic = 'force-dynamic';

export const GET = (req: Request) => repondre('liens', req, SONDE_PAGE);
