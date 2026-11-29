// TikTok, Instagram and Facebook open links in their own browser. There, nobody
// is signed in to Google: Google asks for the address and the password, and many
// give up. Tested on the owner's phone (29 Nov 2026): inside TikTok, a link that
// asks the phone to open its own browser does nothing; only TikTok's ⋯ menu,
// « Ouvrir dans le navigateur », does it. Used by the sign-up window
// (library/components/InvitationInscription.tsx) and the sign-up page (auth).
export const appliHote = (): string | null => {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent;
  if (/musical_ly|BytedanceWebview|TikTok|trill_/i.test(ua)) return 'TikTok';
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook';
  return null;
};
