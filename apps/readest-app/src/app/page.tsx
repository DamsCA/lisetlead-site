import type { Metadata } from 'next';
import LibraryPage from './library/page';

// The address search engines keep for the home page (27 Nov 2026, référencement).
export const metadata: Metadata = { alternates: { canonical: '/' } };

// lisetlead.com opens the app itself, for everyone. The owner's call
// (23 Nov 2026): a visitor lands straight in the app; a window then offers
// them 3 gift books, in the phone app first and by signing up on the site
// just below (31 Dec 2026), and they may close it and look around
// (libs/ouiread/fenetreAccueil.ts). The old welcome page, /bienvenue, leads
// here (1 Dec 2026).
export default function HomePage() {
  return <LibraryPage />;
}
