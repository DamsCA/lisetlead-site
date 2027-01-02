import { repondre } from '@/libs/ouiread/pageAppli';
import { SONDE_PAGE } from '@/utils/sondePage';

// The last step before the App Store or Google Play (libs/ouiread/pageAppli.ts).

export const dynamic = 'force-dynamic';

export const GET = (req: Request) => repondre('appli', req, SONDE_PAGE);
