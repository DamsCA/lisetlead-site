import { permanentRedirect } from 'next/navigation';

// The old welcome page (22 Nov 2026) showed old prices and a single gift book. Owner's
// decision of 1 Dec 2026: the address now leads to the home page.
export default function BienvenuePage() {
  permanentRedirect('/');
}
