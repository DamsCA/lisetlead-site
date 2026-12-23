import type { Metadata } from 'next';
import Mois from './Mois';

// The guided month of the phone apps (libs/ouiread/mois). On the site this page
// only leads to the library: it is no page to find in Google.
export const metadata: Metadata = {
  title: 'Le mois guidé',
  robots: { index: false, follow: false },
};

export default function MoisPage() {
  return <Mois />;
}
