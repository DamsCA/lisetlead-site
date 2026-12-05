import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// The reader's own library, kept out of search results (owner's go of 5 Dec
// 2026). It is the app itself, with the home page's title, and the « Lire ce
// livre » links of /bibliotheque (?livre=<id>) all opened it: Google saw 28
// copies of one page and kept none. Each book now has its own page,
// /bibliotheque/<id>. The home page (app/page.tsx) shows the same app and stays
// in the results; robots may still follow the links.
export const metadata: Metadata = { robots: { index: false, follow: true } };

export default function LibraryLayout({ children }: { children: ReactNode }) {
  return children;
}
