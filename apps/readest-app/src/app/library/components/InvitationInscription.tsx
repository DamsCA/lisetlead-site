'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FcGoogle } from 'react-icons/fc';
import { FaApple } from 'react-icons/fa';
import { useAuth } from '@/context/AuthContext';
import { isWebAppPlatform } from '@/services/environment';
import { AUTH_OAUTH_PROVIDERS, GOOGLE_WEB_CLIENT_ID } from '@/services/features';
import { startGoogleSignIn } from '@/app/auth/utils/googleWeb';
import { startAppleSignIn } from '@/app/auth/utils/appleWeb';
import { mesurer } from '@/utils/mesure';
import { appliHote } from '@/utils/appliHote';
import {
  debloquerSon,
  type FinTutoriel,
  INVITATION_FERMEE,
  TUTORIEL_FERME,
  tutorielOuvert,
} from '../utils/tutoriel';

// The owner's ask (23 Nov 2026): a visitor lands in the app itself, then a
// window invites them to sign up with the gift book as the reason; they may
// close it and look around without an account. Web only, never for a signed-in
// reader. Closed, it stays closed until the next visit.
// Since 27 Nov 2026 this window comes first, and the welcome tour after it
// (owner's ask: « lorsqu'il fait plus tard, je vais d'abord, il a le droit à son
// onboarding »): closing it brings the tour (Tutoriel.tsx, INVITATION_FERMEE);
// a sign-up brings it after the account is made. While the tour is on screen
// this window waits; the tour's « Recevoir mes livres » opens it again.

// 29/11: « It Works » (English) comes first: it is the book that opens after sign-up.
const COVER = '/images/it-works-couverture.webp';
// 25/11 : the second welcome book, our French guide (src/libs/ouiread/welcomeGift.ts).
const COVER_GUIDE = '/images/guide-formule-couverture.webp';
const DELAI_MS = 1500;
const INSCRIPTION_EMAIL = '/auth?inscription=1';

// Sign in with Apple (owner's ask, 24 Nov 2026: not everyone has a Google
// account, and iPhone readers sign in with Face ID in Safari). Shown once Apple
// is on in NEXT_PUBLIC_AUTH_PROVIDERS; first on an iPhone.
const APPLE = AUTH_OAUTH_PROVIDERS.includes('apple');

const doitInviter = () => {
  if (!isWebAppPlatform() || tutorielOuvert()) return false;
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

export default function InvitationInscription() {
  const { user } = useAuth();
  const [ouverte, setOuverte] = useState(false);
  const [appli, setAppli] = useState<string | null>(null);
  const [iphone, setIphone] = useState(false);

  useEffect(() => {
    if (user) {
      setOuverte(false);
      return undefined;
    }
    const montrer = () => {
      const hote = appliHote();
      setAppli(hote);
      setIphone(/iPhone|iPad|iPod/i.test(navigator.userAgent));
      setOuverte(true);
      mesurer('invitation_vue');
      if (hote) mesurer('invitation_appli');
    };
    const attendre = () =>
      setTimeout(() => {
        if (doitInviter()) montrer();
      }, DELAI_MS);
    let t = attendre();
    const apresTutoriel = (e: Event) => {
      clearTimeout(t);
      const fin = (e as CustomEvent<FinTutoriel>).detail;
      if (fin?.inscription) montrer();
      else if (fin?.cadeauVu) marquerFermee();
      else t = attendre();
    };
    window.addEventListener(TUTORIEL_FERME, apresTutoriel);
    return () => {
      clearTimeout(t);
      window.removeEventListener(TUTORIEL_FERME, apresTutoriel);
    };
  }, [user]);

  if (!ouverte) return null;

  const fermer = () => {
    // This tap lets the tour that follows speak at once (utils/tutoriel.ts).
    debloquerSon();
    marquerFermee();
    mesurer('invitation_fermee');
    setOuverte(false);
    // « Plus tard, je visite d'abord »: the visitor's tour starts (Tutoriel.tsx).
    window.dispatchEvent(new Event(INVITATION_FERMEE));
  };

  const avecApple = () => {
    mesurer('invitation_apple');
    void startAppleSignIn('/library');
  };

  const avecGoogle = () => {
    mesurer('invitation_google');
    if (GOOGLE_WEB_CLIENT_ID) {
      void startGoogleSignIn('/library');
    } else {
      window.location.assign(INSCRIPTION_EMAIL);
    }
  };

  return createPortal(
    <div className='lel-invite' role='dialog' aria-modal='true' aria-labelledby='lel-invite-titre'>
      <style>{STYLES}</style>
      <button type='button' className='lel-invite__fond' aria-label='Fermer' onClick={fermer} />
      {appli && (
        <span className='lel-invite__fleche' aria-hidden='true'>
          ↑
        </span>
      )}
      <div className='lel-invite__carte'>
        <button type='button' className='lel-invite__croix' aria-label='Fermer' onClick={fermer}>
          ×
        </button>
        <div className='lel-invite__livres'>
          <img className='lel-invite__livre' src={COVER} alt='« It Works »' draggable={false} />
          <img
            className='lel-invite__livre lel-invite__livre--guide'
            src={COVER_GUIDE}
            alt='« La formule de Kevin Trudeau »'
            draggable={false}
          />
        </div>
        <p className='lel-invite__sur'>Cadeau de bienvenue</p>
        <h2 id='lel-invite-titre' className='lel-invite__titre'>
          Trois livres vous attendent
        </h2>
        <p className='lel-invite__texte'>
          « It Works », le petit livre de 1926 en anglais, que Lis et Lead vous traduit en français,
          plus « Ça marche » et « La formule de Kevin Trudeau ». Gratuit : ils arrivent dès votre
          inscription.
        </p>
        {/* Inside TikTok, Instagram or Facebook (owner's ask, 29 Nov 2026: « rends le chemin
            simple d'accès »). Tested on his phone: only TikTok's ⋯ menu opens the phone's
            browser, where Google takes one tap; a link cannot do it. So: the two gestures
            first, then the e-mail, which works where the visitor is. */}
        {appli && (
          <>
            <div className='lel-invite__etapes'>
              <p className='lel-invite__etapes-titre'>
                Pour vous inscrire en un geste avec Google :
              </p>
              <ol>
                <li>
                  Touchez <b>⋯</b> en haut à droite de l’écran
                </li>
                <li>
                  Puis <b>« Ouvrir dans le navigateur »</b>
                </li>
              </ol>
            </div>
            <p className='lel-invite__ou'>ou sans quitter {appli} :</p>
            <a
              className='lel-invite__google'
              href={INSCRIPTION_EMAIL}
              onClick={() => mesurer('invitation_email')}
            >
              Créer mon compte avec mon e-mail
            </a>
            {APPLE && iphone && (
              <button type='button' className='lel-invite__apple' onClick={avecApple}>
                <FaApple size={20} aria-hidden='true' />
                Continuer avec Apple
              </button>
            )}
          </>
        )}
        {APPLE && iphone && !appli && (
          <button
            type='button'
            className='lel-invite__apple lel-invite__apple--haut'
            onClick={avecApple}
          >
            <FaApple size={20} aria-hidden='true' />
            Recevoir mes livres avec Apple
          </button>
        )}
        {!appli && (
          <button type='button' className='lel-invite__google' onClick={avecGoogle}>
            <FcGoogle size={22} aria-hidden='true' />
            Recevoir mes livres avec Google
          </button>
        )}
        {APPLE && !iphone && !appli && (
          <button type='button' className='lel-invite__apple' onClick={avecApple}>
            <FaApple size={20} aria-hidden='true' />
            Recevoir mes livres avec Apple
          </button>
        )}
        {!appli && (
          <a
            className='lel-invite__email'
            href={INSCRIPTION_EMAIL}
            onClick={() => mesurer('invitation_email')}
          >
            Créer mon compte avec mon e-mail
          </a>
        )}
        <p className='lel-invite__note'>Gratuit, sans carte bancaire</p>
        <button type='button' className='lel-invite__plus-tard' onClick={fermer}>
          Plus tard, je visite d’abord
        </button>
      </div>
    </div>,
    document.body,
  );
}

const STYLES = `
.lel-invite {
  position: fixed; inset: 0; z-index: 60;
  display: flex; align-items: flex-end; justify-content: center;
}
@media (min-width: 640px) { .lel-invite { align-items: center; } }
.lel-invite__fond {
  position: absolute; inset: 0; border: 0; cursor: default;
  background: rgba(6, 10, 20, 0.5);
  -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
  animation: lel-invite-fondu 0.3s ease both;
}
.lel-invite__carte {
  position: relative; width: 100%; max-width: 26rem;
  display: flex; flex-direction: column; align-items: center; text-align: center;
  padding: 1.75rem 1.5rem calc(1.25rem + env(safe-area-inset-bottom));
  border-radius: 2rem 2rem 0 0;
  background: linear-gradient(180deg, #223b78 0%, #101728 58%);
  color: #f3ecdd;
  box-shadow: 0 -18px 48px -16px rgba(3, 6, 13, 0.5);
  animation: lel-invite-monte 0.45s cubic-bezier(0.2, 0.9, 0.25, 1) both;
}
@media (min-width: 640px) { .lel-invite__carte { border-radius: 1.75rem; padding-bottom: 1.5rem; } }
.lel-invite__croix {
  position: absolute; top: 0.75rem; right: 0.9rem;
  width: 2.25rem; height: 2.25rem; border-radius: 999px;
  font-size: 1.6rem; line-height: 1; color: #f3ecdd; opacity: 0.7;
  background: rgba(243, 236, 221, 0.08);
}
.lel-invite__livres { display: flex; justify-content: center; align-items: flex-end; }
.lel-invite__livres .lel-invite__livre { width: 6.4rem; }
.lel-invite__livres .lel-invite__livre--guide {
  margin-left: -1.4rem; position: relative;
  animation-name: lel-invite-livre-guide; animation-delay: 0.3s;
}
.lel-invite__livre {
  width: 7.5rem; height: auto; border-radius: 0.5rem;
  box-shadow: 0 18px 36px -12px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(232, 192, 106, 0.35);
  margin-bottom: 1.1rem;
  animation: lel-invite-livre 0.7s 0.15s cubic-bezier(0.2, 0.9, 0.25, 1) both;
}
.lel-invite__sur {
  font-size: 0.72rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase;
  color: #e8c06a;
}
.lel-invite__titre {
  margin-top: 0.35rem;
  font-family: 'Bricolage Grotesque Variable', 'DM Sans Variable', ui-sans-serif, sans-serif;
  font-size: 1.5rem; font-weight: 800; line-height: 1.15; letter-spacing: -0.01em;
  color: #f3d48d;
}
.lel-invite__texte {
  margin-top: 0.6rem; font-size: 0.95rem; line-height: 1.45; opacity: 0.9;
}
.lel-invite__google {
  margin-top: 1.25rem; width: 100%; min-height: 3.25rem;
  display: flex; align-items: center; justify-content: center; gap: 0.6rem;
  border-radius: 999px; background: #e8c06a; color: #101728;
  font-size: 1rem; font-weight: 700;
  box-shadow: 0 10px 24px -10px rgba(232, 192, 106, 0.9);
}
.lel-invite__google:active { transform: scale(0.98); }
.lel-invite__google svg {
  background: #fff; border-radius: 999px; padding: 2px; width: 26px; height: 26px;
}
.lel-invite__etapes {
  margin-top: 1.1rem; width: 100%; padding: 0.85rem 1rem; border-radius: 1.1rem; text-align: left;
  background: rgba(232, 192, 106, 0.12); border: 1px solid rgba(232, 192, 106, 0.55);
  font-size: 0.95rem; line-height: 1.45;
}
.lel-invite__etapes-titre { font-weight: 700; color: #f3d48d; }
.lel-invite__etapes ol { margin: 0.45rem 0 0; padding-left: 1.3rem; list-style: decimal; }
.lel-invite__etapes li { margin: 0.2rem 0; }
.lel-invite__etapes b { color: #fff; }
.lel-invite__ou { margin-top: 1rem; font-size: 0.85rem; opacity: 0.75; }
.lel-invite__ou + .lel-invite__google { margin-top: 0.5rem; }
.lel-invite__fleche {
  position: absolute; top: 2px; right: 14px; z-index: 2;
  font-size: 2.4rem; line-height: 1; font-weight: 700; color: #e8c06a;
  animation: lel-invite-fleche 1.1s ease-in-out infinite;
}
@keyframes lel-invite-fleche { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
.lel-invite__apple {
  margin-top: 0.7rem; width: 100%; min-height: 3.25rem;
  display: flex; align-items: center; justify-content: center; gap: 0.55rem;
  border-radius: 999px; background: #000; color: #fff; font-size: 1rem; font-weight: 700;
  border: 1px solid rgba(243, 236, 221, 0.25);
}
.lel-invite__apple--haut { margin-top: 1.25rem; }
.lel-invite__apple:active { transform: scale(0.98); }
.lel-invite__email {
  margin-top: 0.85rem; font-size: 0.92rem; font-weight: 600;
  color: #f3ecdd; text-decoration: underline; text-underline-offset: 3px;
}
.lel-invite__note { margin-top: 0.75rem; font-size: 0.78rem; opacity: 0.65; }
.lel-invite__plus-tard {
  margin-top: 0.4rem; padding: 0.5rem 1rem; font-size: 0.85rem; color: #f3ecdd; opacity: 0.75;
}
@keyframes lel-invite-fondu { from { opacity: 0; } to { opacity: 1; } }
@keyframes lel-invite-monte { from { transform: translateY(40px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes lel-invite-livre { from { transform: translateY(16px) rotate(-6deg) scale(0.9); opacity: 0; } to { transform: rotate(-3deg); opacity: 1; } }
@keyframes lel-invite-livre-guide { from { transform: translateY(16px) rotate(8deg) scale(0.9); opacity: 0; } to { transform: translateY(0.3rem) rotate(5deg); opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .lel-invite__fond, .lel-invite__carte, .lel-invite__livre { animation: none; }
}
`;
