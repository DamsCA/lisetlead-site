'use client';

import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { isWebAppPlatform } from '@/services/environment';
import { GOOGLE_WEB_CLIENT_ID } from '@/services/features';
import { startGoogleSignIn } from '@/app/auth/utils/googleWeb';
import { startAppleSignIn } from '@/app/auth/utils/appleWeb';
import type { FenetreAccueil, GesteAccueil } from '@/libs/ouiread/fenetreAccueil';
import {
  debloquerSon,
  type FinTutoriel,
  INVITATION_FERMEE,
  TUTORIEL_FERME,
  tutorielOuvert,
} from '../utils/tutoriel';

// The owner's ask (23 Nov 2026): a visitor lands in the app itself, then a
// window invites them to sign up with the gift books as the reason; they may
// close it and look around without an account. Web only, never for a signed-in
// reader. Closed, it stays closed until the next visit.
// Since 27 Nov 2026 this window comes first, and the welcome tour after it
// (owner's ask: « lorsqu'il fait plus tard, je vais d'abord, il a le droit à son
// onboarding »): closing it brings the tour (Tutoriel.tsx, INVITATION_FERMEE);
// a sign-up brings it after the account is made. While the tour is on screen
// this window waits; the tour's « Recevoir mes livres » opens it again.
//
// Since 31 Dec 2026 the window itself, with the phone app first, is drawn by the page's
// HTML before any of this runs (libs/ouiread/fenetreAccueil.ts). This is what it needs from
// the site: the sign-in with Apple or Google, the tour, and the moments when it opens again.
// Its text is in the HTML already; it is fetched here only after a navigation without a
// reload, from the sign-up page for instance.

const DELAI_MS = 1500;

const doitInviter = () => {
  if (tutorielOuvert()) return false;
  try {
    return !localStorage.getItem('token') && !sessionStorage.getItem(INVITATION_FERMEE);
  } catch {
    return false;
  }
};

const marquerFermee = () => {
  try {
    sessionStorage.setItem(INVITATION_FERMEE, '1');
  } catch {
    // Private browsing: it simply shows again next time.
  }
};

const agir = (geste: GesteAccueil) => {
  if (geste === 'fermer') {
    // This tap lets the tour that follows speak at once (utils/tutoriel.ts).
    debloquerSon();
    // « Plus tard, je visite d'abord »: the visitor's tour starts (Tutoriel.tsx).
    window.dispatchEvent(new Event(INVITATION_FERMEE));
  } else if (geste === 'apple') {
    void startAppleSignIn('/library');
  } else if (GOOGLE_WEB_CLIENT_ID) {
    void startGoogleSignIn('/library');
  } else {
    window.location.assign('/auth?inscription=1');
  }
};

/** Takes the window over for a visitor; returns what lets go of it. */
const brancher = (fenetre: FenetreAccueil) => {
  fenetre.agir = agir;
  // The library is there: it shows behind the window, or in its place.
  fenetre.arriver();
  // Apple or Google, touched before the site was there.
  const { voulu } = fenetre;
  fenetre.voulu = null;
  if (voulu) agir(voulu);

  const attendre = () =>
    setTimeout(() => {
      if (doitInviter()) fenetre.ouvrir();
    }, DELAI_MS);
  let t = attendre();
  const apresTutoriel = (e: Event) => {
    clearTimeout(t);
    const fin = (e as CustomEvent<FinTutoriel>).detail;
    if (fin?.inscription) fenetre.ouvrir();
    else if (fin?.cadeauVu) marquerFermee();
    else t = attendre();
  };
  window.addEventListener(TUTORIEL_FERME, apresTutoriel);
  return () => {
    clearTimeout(t);
    window.removeEventListener(TUTORIEL_FERME, apresTutoriel);
    fenetre.agir = null;
  };
};

export default function InvitationInscription() {
  const { user } = useAuth();

  useEffect(() => {
    if (!isWebAppPlatform()) return undefined;
    if (user) {
      window.__lelAccueil?.retirer();
      return undefined;
    }
    if (window.__lelAccueil) return brancher(window.__lelAccueil);
    let partie = false;
    let lacher = () => {};
    void import('@/libs/ouiread/fenetreAccueil').then(({ fenetreAccueil }) => {
      const fenetre = partie ? null : fenetreAccueil();
      if (fenetre) lacher = brancher(fenetre);
    });
    return () => {
      partie = true;
      lacher();
    };
  }, [user]);

  // Another page, without a reload: the window goes with the library.
  useEffect(() => () => window.__lelAccueil?.retirer(), []);

  return null;
}
