import { NextRequest } from 'next/server';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { COOKIE_PROPRIETAIRE, empreinteReseau, empreinteVisiteur } from '@/utils/empreinte';
import { sousLaLimite } from '@/libs/ouiread/limiteDebit';

// Audience of the web reader (owner's ask, 23 Nov 2026: « c'est pas normal de
// pas savoir s'il y a des visiteurs »). Each page shown, and each step of the
// sign-up invitation, sends one small event here (utils/mesure.ts). Nothing is
// stored on the device and no IP is kept: a visitor is a hash of the day, the
// IP, the browser and a server secret, which counts unique visitors per day
// without following anyone from one day to the next (utils/empreinte.ts).
// The owner is not counted: devices that opened /stats carry a cookie and are
// dropped here, and the network the owner opened /stats from is left out of
// that day's figures by stats_visites.
// Table public.visites (docker/volumes/db/ouiread/ouiread-visites.sql).

export const dynamic = 'force-dynamic';

const EVENEMENTS = new Set([
  'vue',
  'invitation_vue',
  'invitation_google',
  'invitation_apple',
  'invitation_email',
  'invitation_fermee',
  // The same window with the phone app first (libs/ouiread/fenetreAccueil.ts, 31 Dec 2026):
  // its gold button to the reader's store, or to /appli inside TikTok and on a computer; the
  // store came to the front; the code of the computer's window, scanned with a phone.
  'invitation_app_store',
  'invitation_play',
  'invitation_page_appli',
  'invitation_app_store_parti',
  'invitation_play_parti',
  'appli_qr',
  'invitation_navigateur',
  // Arrived in the phone's own browser from TikTok, Instagram or Facebook (29 Nov 2026).
  'invitation_arrivee',
  // The TikTok bio page (legenieendormi.web.app, ktaffilliate/bio-genie-endormi).
  'bio_vue',
  // Our French guide to Kevin's book, opened at legenieendormi.web.app/guide.
  'bio_guide',
  // The end of that guide leads to the page about the book (public/en-francais.html).
  'guide_suite',
  'bio_kevin',
  'bio_liseuse',
  'bio_cadeau',
  'bio_telegram',
  'bio_arrivee',
  // The phone app (26 Nov 2026, the owner's « active maintenant »): its welcome
  // tour with the bookmark mascot, the reminders in the reader, and sign-ups.
  'tuto_vu',
  'tuto_traduire',
  'tuto_difference',
  'tuto_ecouter',
  'tuto_voix_telephone',
  'tuto_cadeau',
  'tuto_plus',
  'tuto_gratuit',
  'tuto_passe_1',
  'tuto_passe_2',
  'tuto_passe_3',
  'tuto_passe_4',
  'tuto_passe_5',
  'tuto_passe_6',
  'visite_vue',
  'visite_fin',
  'visite_passe_1',
  'visite_passe_2',
  'visite_passe_3',
  'visite_passe_4',
  'rappel_traduction',
  'rappel_voix',
  'rappel_chapitre',
  'rappel_plus_clic',
  'app_inscription_email',
  // Inside the reader, on the site and in the app (owner's ask, 28 Nov 2026:
  // « analyser et améliorer le taux de conversion » — what happens after the
  // sign-up was not measured at all).
  'livre_ouvert',
  'traduction_lancee',
  'ecoute_lancee',
  'quota_atteint',
  'quota_voix',
  'plus_vu',
  'achat_commence',
  'achat_reussi',
  'offerts_vus',
  'offert_ajoute',
  'invitation_appli',
  // The Lis et Lead library, for Plus readers (28 Nov 2026).
  'catalogue_vu',
  'catalogue_verrou',
  'catalogue_ajoute',
  // The reading challenge page (28 Nov 2026), and « Je m’inscris » tapped before the
  // account is made (1 Jan 2027): those signed up are rows of usage_stats.
  'defi_vu',
  'defi_inscription',
  // The pseudo asked after the sign-up (29 Nov 2026).
  'pseudo_vu',
  'pseudo_choisi',
  // The Plus window at the moment of value, and the consent to news by e-mail
  // (29 Nov 2026).
  'offre_plus_vue',
  'offre_plus_choisie',
  'offre_plus_refusee',
  'nouvelles_oui',
  'retour_vu',
  'retour_repris',
  // Where the sign-up breaks inside TikTok's browser (utils/sondePage.ts, 30 Nov 2026).
  'page_ouverte',
  'page_rechargee',
  'page_retour',
  'page_quittee_vide',
  'page_cachee_vide',
  'erreur_js',
  'retour_en_ligne',
  // The TikTok bio link page and the last step before the stores (lisetlead.com/liens and
  // /appli, libs/ouiread/pageAppli.ts, 30 Dec 2026): the gold button inside TikTok, which
  // leads to /appli; the App Store and Google Play buttons; the small link to the site.
  'liens_appli',
  'liens_app_store',
  'liens_play',
  'liens_web',
  // What became of a tap on a store: it came to the front, or it did not and the page said
  // how to find the app there; and the name copied from that help.
  'liens_app_store_parti',
  'liens_app_store_bloque',
  'liens_play_parti',
  'liens_play_bloque',
  'liens_nom_copie',
  // Kevin's buttons on the same page: his free training (18 to 31 Dec 2026), his monthly
  // live call (in the page since 27 Dec 2026, counted from 30 Dec).
  'liens_formation_kevin',
  'liens_mentorat_kevin',
  // Sent by the page as it was from 30 Nov to 30 Dec 2026, still open on some phones.
  'liens_livre',
  'liens_app_store_android',
  'liens_play_web',
  'liens_play_question',
  'liens_play_ios',
  // The two French pages around the book (public/en-francais.html and
  // public/en-francais/commande.html, 31 Dec 2026): opened, the order buttons, and the way
  // back after the order.
  'fr_page_vue',
  'fr_demo_traduite',
  'fr_essai_faq',
  'fr_commander_haut',
  'fr_commander_milieu',
  'fr_commander_bas',
  'fr_commander_barre',
  'fr_deja_commande',
  'fr_retour_oui',
  'fr_commande_vue',
  'fr_cmd_appli',
  'fr_cmd_web',
  // The bell with the news, and the opinions and ideas button (30 Nov 2026).
  'annonces_vues',
  'avis_ouvert',
  // The « Laisser un avis et des étoiles » button of the iPhone app (4 Dec 2026).
  'noter_ouvert',
  // A book of the library bought on its own (api/stripe/livre, 30 Nov 2026).
  'livre_achat_vu',
  'livre_achat_choisi',
  'livre_achat_reussi',
  // The challenge band at the top of the library (counted from 30 Nov 2026).
  'defi_bandeau',
  // The results of a round, told like a story (app/defi/BilanStory.tsx, 31 Dec 2026):
  // opened, seen to the end, the winner's book opened.
  'bilan_vu',
  'bilan_fini',
  'bilan_livre',
  // The daily reminder (libs/ouiread/notifications.ts, 30 Nov 2026): offered by
  // our card or the challenge page, accepted or refused, and opened (sent by
  // the service worker when the notification is tapped).
  // The guided month of the phone apps (app/mois, 23 Dec 2026).
  'mois_question_temps',
  'mois_question_concentration',
  'mois_question_finir',
  'mois_question_livres',
  'mois_seance_1_finie',
  'notif_proposee',
  'notif_acceptee',
  'notif_refusee',
  'notif_ouverte',
  // The card telling signed-in readers on Android that the app is on Google Play
  // (library/components/AppliAndroid.tsx, 20 Dec 2026): shown, tapped, put off.
  'appli_android_vue',
  'appli_android_installer',
  'appli_android_plus_tard',
  // The « Mise à jour » card of the phone apps (library/components/MiseAJour.tsx,
  // 22 Dec 2026): shown, and gone to the store.
  'maj_appli_vue',
  'maj_appli_ouverte',
]);

// Link previews and crawlers are not visitors. « lel-verif » marks our own
// checks of the live site.
const ROBOTS = /bot|crawl|spider|preview|facebookexternalhit|bytespider|headless|lel-verif/i;

const texte = (value: unknown, max: number) =>
  typeof value === 'string' && value ? value.slice(0, max) : null;

const domaine = (referrer: string | null) => {
  if (!referrer) return null;
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, '');
    return host === 'lisetlead.com' ? null : host;
  } catch {
    return null;
  }
};

// The kind of phone and the app whose browser opened the page, read from the
// user agent: « iPhone · TikTok », « Android », « ordinateur »…
const appareil = (navigateur: string) => {
  // The phone app itself (no browser): React Native on Android sends okhttp,
  // the iPhone app « LisetLead/<build> CFNetwork… ». Until the app is public,
  // these are the store testers, left out by stats_visites (stats_reglages).
  // The Google Play app built from the site (21 Dec 2026) is a WebView that
  // adds « LisetLead-Android » (build-android-lisetlead.yml).
  if (/okhttp|LisetLead-Android/i.test(navigateur)) return 'Android · appli';
  if (
    /LisetLead\//i.test(navigateur) ||
    (/CFNetwork/i.test(navigateur) && !/Mozilla/i.test(navigateur))
  ) {
    return 'iPhone · appli';
  }
  const sorte = /iPhone|iPad|iPod/i.test(navigateur)
    ? 'iPhone'
    : /Android/i.test(navigateur)
      ? 'Android'
      : 'ordinateur';
  const appli = /musical_ly|BytedanceWebview|TikTok|trill_/i.test(navigateur)
    ? 'TikTok'
    : /Instagram/i.test(navigateur)
      ? 'Instagram'
      : /FBAN|FBAV|FB_IAB/i.test(navigateur)
        ? 'Facebook'
        : null;
  return appli ? `${sorte} · ${appli}` : sorte;
};

const rien = () => new Response(null, { status: 204 });

export async function POST(req: NextRequest) {
  let corps: { e?: unknown; p?: unknown; r?: unknown; c?: unknown } | null = null;
  try {
    corps = JSON.parse(await req.text());
  } catch {
    return rien();
  }
  const evenement = texte(corps?.e, 40);
  if (!evenement || !EVENEMENTS.has(evenement)) return rien();

  const navigateur = req.headers.get('user-agent') || '';
  if (!navigateur || ROBOTS.test(navigateur)) return rien();
  // The owner's own devices (marked when they open /stats).
  if (req.cookies.get(COOKIE_PROPRIETAIRE)?.value === '1') return rien();
  // Anyone may send, so a cap per IP (libs/ouiread/limiteDebit.ts): a flood
  // would fill the database. Generous, as phones behind one carrier share an
  // IP and a page sends several events.
  if (!(await sousLaLimite('LIMITE_EVENEMENTS', req))) {
    return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
  }

  const visiteur = await empreinteVisiteur(req);
  const reseau = await empreinteReseau(req);

  const chemin = texte(corps?.p, 200)?.split('?')[0] ?? null;
  const { error } = await createSupabaseAdminClient()
    .from('visites')
    .insert({
      evenement,
      chemin,
      provenance: domaine(texte(corps?.r, 500)),
      pays: req.headers.get('cf-ipcountry'),
      visiteur,
      appareil: appareil(navigateur),
      connecte: corps?.c === true,
      reseau,
    });
  if (error) console.error('visites:', error.message);
  return rien();
}
