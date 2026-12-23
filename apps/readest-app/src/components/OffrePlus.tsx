'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/context/AuthContext';
import { getAccessToken } from '@/utils/access';
import { mesurer } from '@/utils/mesure';
import { eventDispatcher } from '@/utils/event';
import { getAPIBaseUrl } from '@/services/environment';
import {
  createStripeCheckoutSession,
  fetchStripePlans,
  redirectToStripeCheckout,
} from '@/libs/payment/stripe/client';
import { chargerFormules, NOM_BOUTIQUE, STORE_APP } from '@/libs/payment/iap/boutiqueAppli';
import { getSubscriptionSuccessUrl, purchaseIAPProduct } from '@/libs/payment/iap/client';
import { acheterLivre, prixLivreUnite, type PrixUnite } from '@/libs/ouiread/catalogueClient';
import { OFFRE_PLUS, type DetailOffre } from '@/utils/offrePlus';
import { openExternalUrl } from '@/utils/open';
import { formatPrix as prix } from '@/utils/prix';

// The Plus window (utils/offrePlus.ts says when it opens). It sells at the moment
// the reader wants more, and lets him go on for free with one tap: the reading
// never stops for it. A first subscriber gets 7 free days (api/stripe/checkout).
// For a book of the library, a second way under Plus: that book alone, bought
// once (api/stripe/livre, 30 Nov 2026), shown only when a price is set in Stripe.

// In the Google Play and App Store apps, Plus is paid through the store, as
// both require (21 Dec 2026): no Stripe there, no book bought on its own, and the
// free days are those the store gives this reader (23 Dec 2026). The price stands
// first there: Apple refuses a trial shown more clearly than the amount billed.

type Formule = { id: string; prix: number; devise: string };
type Offre = {
  mois: Formule | null;
  an: Formule | null;
  /** Free days first; 0 without a trial. */
  essai: number;
  unite: PrixUnite | null;
};

const ESSAI_JOURS = 7;

const essaiPossible = async () => {
  try {
    const token = await getAccessToken();
    if (!token) return false;
    const r = await fetch(`${getAPIBaseUrl()}/stripe/essai`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const d = (await r.json().catch(() => ({}))) as { essai?: boolean };
    return r.ok && d.essai === true;
  } catch {
    return false;
  }
};

const chargerOffre = async (d: DetailOffre): Promise<Offre> => {
  if (STORE_APP) {
    const { mois, an } = await chargerFormules().catch(() => ({ mois: null, an: null }));
    return { mois, an, essai: mois?.essaiJours ?? 0, unite: null };
  }
  const [plans, essai, unite] = await Promise.all([
    fetchStripePlans().catch(() => []),
    essaiPossible(),
    d.raison === 'livre' && d.id ? prixLivreUnite() : Promise.resolve(null),
  ]);
  const formule = (intervalle: 'month' | 'year'): Formule | null => {
    const p = (
      plans as Array<{
        plan?: string;
        productId?: string;
        price?: number;
        currency?: string;
        interval?: string;
      }>
    ).find((x) => x.plan === 'plus' && x.interval === intervalle);
    return p?.productId && typeof p.price === 'number'
      ? { id: p.productId, prix: p.price, devise: p.currency || 'eur' }
      : null;
  };
  return {
    mois: formule('month'),
    an: formule('year'),
    essai: essai ? ESSAI_JOURS : 0,
    unite,
  };
};

const textes = (d: DetailOffre) => {
  if (d.raison === 'voix') {
    const qui = d.voix ?? 'une voix premium';
    return {
      titre: d.voix ? `Continuer l’écoute avec ${d.voix} ?` : 'Continuer avec la voix premium ?',
      texte: `Votre écoute offerte avec les voix premium est terminée pour ce mois-ci : la lecture continue avec la voix standard. Avec Plus, ${qui} reprend tout de suite, en français, même dans vos livres écrits en anglais.`,
      non: 'Continuer avec la voix standard',
    };
  }
  if (d.raison === 'traduction') {
    return {
      titre: 'Continuer en traduction IA ?',
      texte:
        'Votre traduction IA offerte du jour est terminée : la suite passe en traduction standard. Avec Plus, tout le livre est traduit avec des phrases naturelles, et une voix premium vous le lit.',
      non: 'Continuer en traduction standard',
    };
  }
  return {
    titre: d.livre ? `Lire « ${d.livre} »` : 'Lire ce livre',
    texte:
      'Ce livre fait partie de la bibliothèque Lis et Lead, incluse dans Plus. Avec Plus, ajoutez tous ses livres, lisez-les en traduction IA et écoutez-les avec une voix premium.',
    non: 'Plus tard',
  };
};

export default function OffrePlus() {
  const { user } = useAuth();
  const [detail, setDetail] = useState<DetailOffre | null>(null);
  const [offre, setOffre] = useState<Offre | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    const ouvrir = (e: Event) => {
      const d = (e as CustomEvent<DetailOffre>).detail;
      if (!d) return;
      setDetail(d);
      setOffre(null);
      setEnvoi(false);
      mesurer('offre_plus_vue');
      void chargerOffre(d).then((o) => {
        setOffre(o);
        if (o.unite) mesurer('livre_achat_vu');
      });
    };
    window.addEventListener(OFFRE_PLUS, ouvrir);
    return () => window.removeEventListener(OFFRE_PLUS, ouvrir);
  }, []);

  if (!detail || !user) return null;
  const t = textes(detail);
  const essai = offre?.essai ?? 0;

  const fermer = () => {
    mesurer('offre_plus_refusee');
    setDetail(null);
  };

  const choisir = async (f: Formule | null | undefined) => {
    if (envoi) return;
    mesurer('offre_plus_choisie');
    if (!f) {
      window.location.assign('/user');
      return;
    }
    setEnvoi(true);
    if (STORE_APP) {
      const achat = await purchaseIAPProduct(f.id).catch(() => null);
      if (achat) window.location.assign(getSubscriptionSuccessUrl(achat));
      else setEnvoi(false);
      return;
    }
    try {
      const { url } = await createStripeCheckoutSession(f.id);
      await redirectToStripeCheckout(url);
    } catch {
      setEnvoi(false);
      eventDispatcher.dispatch('toast', {
        type: 'error',
        message: 'Le paiement n’a pas pu s’ouvrir. Réessayez dans un instant.',
      });
    }
  };

  const acheter = async () => {
    if (envoi || !detail.id) return;
    mesurer('livre_achat_choisi');
    setEnvoi(true);
    if (!(await acheterLivre(detail.id))) {
      setEnvoi(false);
      eventDispatcher.dispatch('toast', {
        type: 'error',
        message: 'Le paiement n’a pas pu s’ouvrir. Réessayez dans un instant.',
      });
    }
  };

  const mois = offre?.mois;
  const an = offre?.an;
  const unite = detail.raison === 'livre' && detail.id ? offre?.unite : null;

  return createPortal(
    <div
      className='lel-offre'
      role='dialog'
      aria-modal='true'
      aria-labelledby='lel-offre-titre'
      onClick={(e) => {
        if (e.target === e.currentTarget) fermer();
      }}
    >
      <style>{STYLES}</style>
      <div className='lel-offre__carte'>
        <p className='lel-offre__sur'>Lis et Lead Plus</p>
        <h2 id='lel-offre-titre' className='lel-offre__titre'>
          {t.titre}
        </h2>
        <p className='lel-offre__texte'>{t.texte}</p>
        {STORE_APP && mois && (
          <p className='lel-offre__montant'>
            {prix(mois.prix, mois.devise)} <span>par mois</span>
          </p>
        )}
        <button
          type='button'
          className='lel-offre__oui'
          disabled={envoi || !offre}
          onClick={() => void choisir(mois)}
        >
          {envoi
            ? 'Un instant…'
            : !essai
              ? 'Passer à Plus'
              : STORE_APP && mois
                ? `Essayer ${essai} jours, puis ${prix(mois.prix, mois.devise)}`
                : `Essayer Plus gratuitement ${essai} jours`}
        </button>
        {mois && (
          <p className='lel-offre__prix'>
            {STORE_APP
              ? `${essai ? `Gratuit pendant ${essai} jours, puis ` : ''}${prix(mois.prix, mois.devise)} par mois, jusqu’à ce que vous l’arrêtiez dans ${NOM_BOUTIQUE}.`
              : essai
                ? `Gratuit pendant ${essai} jours, puis ${prix(mois.prix, mois.devise)} par mois. Résiliable à tout moment depuis votre compte.`
                : `${prix(mois.prix, mois.devise)} par mois, résiliable à tout moment.`}
          </p>
        )}
        {an && (
          <button
            type='button'
            className='lel-offre__an'
            disabled={envoi}
            onClick={() => void choisir(an)}
          >
            Ou à l’année : {prix(an.prix, an.devise)}, soit{' '}
            {prix(Math.round(an.prix / 12), an.devise)} par mois
          </button>
        )}
        {unite && (
          <div className='lel-offre__unite'>
            <p className='lel-offre__ou'>ou</p>
            <button
              type='button'
              className='lel-offre__livre'
              disabled={envoi}
              onClick={() => void acheter()}
            >
              Acheter seulement ce livre : {prix(unite.montant, unite.devise)}
            </button>
            <p className='lel-offre__prix'>
              Paiement unique, sans abonnement. Le livre reste dans votre bibliothèque.
            </p>
          </div>
        )}
        <button type='button' className='lel-offre__non' onClick={fermer}>
          {t.non}
        </button>
        {STORE_APP && (
          <p className='lel-offre__liens'>
            <button type='button' onClick={() => openExternalUrl('https://lisetlead.com/cgv')}>
              Conditions
            </button>
            <button
              type='button'
              onClick={() => openExternalUrl('https://lisetlead.com/confidentialite')}
            >
              Confidentialité
            </button>
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
}

const STYLES = `
.lel-offre {
  position: fixed; inset: 0; z-index: 1002;
  display: flex; align-items: center; justify-content: center; padding: 20px;
  background: rgba(9, 13, 22, 0.72);
  font-family: 'DM Sans Variable', ui-sans-serif, system-ui, sans-serif;
  animation: lel-offre-fondu .25s ease-out both;
}
.lel-offre__carte {
  width: 100%; max-width: 420px; padding: 28px 24px 18px; border-radius: 24px;
  display: flex; flex-direction: column; align-items: center; text-align: center;
  background: radial-gradient(120% 90% at 50% 0%, #1d273f 0%, #101728 70%);
  color: #f3ecdd; box-shadow: 0 24px 60px -20px rgba(0, 0, 0, 0.7);
  border: 1px solid rgba(232, 192, 106, 0.35);
  max-height: 100%; overflow-y: auto; overscroll-behavior: contain;
}
.lel-offre__sur {
  font-size: 0.75rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase;
  color: #e8c06a;
}
.lel-offre__titre {
  margin-top: 0.5rem; font-family: 'Bricolage Grotesque Variable', 'DM Sans Variable', sans-serif;
  font-size: 1.45rem; font-weight: 800; line-height: 1.2; color: #f3d48d;
}
.lel-offre__texte { margin-top: 0.75rem; font-size: 0.95rem; line-height: 1.45; opacity: 0.9; }
.lel-offre__montant {
  margin-top: 1.1rem; font-size: 1.75rem; font-weight: 800; line-height: 1;
  font-variant-numeric: tabular-nums;
}
.lel-offre__montant span { font-size: 1rem; font-weight: 600; opacity: 0.85; }
.lel-offre__montant + .lel-offre__oui { margin-top: 1rem; }
.lel-offre__oui {
  margin-top: 1.3rem; width: 100%; min-height: 3.25rem; border-radius: 999px;
  background: #e8c06a; color: #101728; font-size: 1rem; font-weight: 700;
  box-shadow: 0 10px 24px -10px rgba(232, 192, 106, 0.9);
}
.lel-offre__oui:disabled { opacity: 0.6; box-shadow: none; }
.lel-offre__prix { margin-top: 0.6rem; font-size: 0.8rem; line-height: 1.4; opacity: 0.75; }
.lel-offre__an {
  margin-top: 0.7rem; font-size: 0.88rem; font-weight: 600; color: #f3d48d;
  text-decoration: underline; text-underline-offset: 3px;
}
.lel-offre__unite { width: 100%; margin-top: 1rem; display: flex; flex-direction: column; align-items: center; }
.lel-offre__ou {
  display: flex; align-items: center; gap: 0.75rem; width: 100%;
  font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.14em; opacity: 0.55;
}
.lel-offre__ou::before, .lel-offre__ou::after {
  content: ''; flex: 1; height: 1px; background: rgba(243, 236, 221, 0.25);
}
.lel-offre__livre {
  margin-top: 0.8rem; width: 100%; min-height: 3rem; border-radius: 999px;
  border: 1.5px solid rgba(232, 192, 106, 0.75); color: #f3d48d;
  font-size: 0.95rem; font-weight: 700;
}
.lel-offre__livre:disabled { opacity: 0.6; }
.lel-offre__non {
  margin-top: 0.9rem; min-height: 2.75rem; padding: 0 1rem; font-size: 0.9rem; opacity: 0.75;
}
.lel-offre__liens { display: flex; gap: 1.25rem; font-size: 0.8rem; opacity: 0.7; }
.lel-offre__liens button { min-height: 2.75rem; }
@keyframes lel-offre-fondu { from { opacity: 0; } to { opacity: 1; } }
`;
