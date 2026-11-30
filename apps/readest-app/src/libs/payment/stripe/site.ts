// The site's address in what Stripe shows or sends back to (return addresses,
// the terms in the payment page, the portal's legal links). The caller's Origin
// is used only when it is the site itself or a local development server; with
// no Origin, or any other one, the addresses are built on the site (audit of
// 30 Nov 2026: they read « /cgv » or « null/user » without one).
export const SITE = 'https://lisetlead.com';

const DEVELOPPEMENT = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export const origineDuSite = (request: Request) => {
  const origine = request.headers.get('origin');
  return origine && (origine === SITE || DEVELOPPEMENT.test(origine)) ? origine : SITE;
};
