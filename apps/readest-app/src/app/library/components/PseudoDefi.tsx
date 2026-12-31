'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/context/AuthContext';
import { getAccessToken } from '@/utils/access';
import { mesurer } from '@/utils/mesure';
import { isWebAppPlatform, ourApiUrl } from '@/services/environment';
import { noterPseudoEnAttente, PSEUDO_CHOISI } from '../utils/tutoriel';
import { GAGNANTS, JOURS_POUR_GAGNER } from '@/libs/ouiread/defi';
import { TEXTE_NOUVELLES } from '@/libs/ouiread/nouvelles';

// The pseudo for the monthly reading challenge, asked right after the sign-up
// (owner's ask, 29 Nov 2026: « lorsqu'ils s'inscrivent, il faut mettre un pseudo
// pour le challenge mensuel… ils ont un pseudo en règle générale »). Any account
// without a pseudo gets it on the library, once, before the welcome tour and the
// gift (utils/tutoriel.ts, PSEUDO_CHOISI). Saved by api/profile, which checks it
// (3 to 20 characters, unique, not a reserved name).

const ERREURS: Record<string, string> = {
  PSEUDO_TAKEN: 'Ce pseudo est déjà pris. Essayez-en un autre.',
  PSEUDO_INVALID: 'De 3 à 20 caractères : lettres, chiffres, espaces, « . », « _ » ou « - ».',
  PSEUDO_RESERVED: 'Ce pseudo est réservé. Essayez-en un autre.',
};

/** A first guess from the account's name (first word only), which the reader can change. */
const suggestion = (nom: unknown) => {
  if (typeof nom !== 'string') return '';
  const premier = nom.trim().split(/\s+/)[0] ?? '';
  const propre = premier.replace(/[^\p{L}\p{N}_.-]/gu, '').slice(0, 20);
  return propre.length >= 3 ? propre : '';
};

const liberer = () => {
  noterPseudoEnAttente(false);
  window.dispatchEvent(new Event(PSEUDO_CHOISI));
};

export default function PseudoDefi() {
  const { user } = useAuth();
  const [ouvert, setOuvert] = useState(false);
  const [pseudo, setPseudo] = useState('');
  const [message, setMessage] = useState('');
  const [envoi, setEnvoi] = useState(false);
  // News by e-mail: an unticked box, the reader's own choice (CNIL, 29 Nov 2026).
  const [nouvelles, setNouvelles] = useState(false);
  const verifie = useRef<string | null>(null);

  useEffect(() => {
    if (!user || !isWebAppPlatform()) {
      noterPseudoEnAttente(false);
      return;
    }
    if (verifie.current === user.id) return;
    verifie.current = user.id;
    // Held at once, before the answer: the tour must not slip in first.
    noterPseudoEnAttente(true);
    void (async () => {
      try {
        const token = await getAccessToken();
        const r = await fetch(ourApiUrl('/api/profile'), {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        });
        const d = (await r.json().catch(() => ({}))) as { pseudo?: string | null };
        if (r.ok && !d.pseudo) {
          const meta = user.user_metadata as Record<string, unknown> | undefined;
          setPseudo(suggestion(meta?.['full_name'] ?? meta?.['name']));
          setOuvert(true);
          mesurer('pseudo_vu');
          return;
        }
      } catch {
        // No answer: the reader is not kept waiting.
      }
      liberer();
    })();
  }, [user]);

  if (!ouvert) return null;

  const enregistrer = async () => {
    setEnvoi(true);
    setMessage('');
    try {
      const token = await getAccessToken();
      const r = await fetch(ourApiUrl('/api/profile'), {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ pseudo }),
      });
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) {
        setMessage(ERREURS[d.error ?? ''] ?? 'Le pseudo n’a pas pu être enregistré. Réessayez.');
        return;
      }
      mesurer('pseudo_choisi');
      if (nouvelles) {
        mesurer('nouvelles_oui');
        await fetch(ourApiUrl('/api/nouvelles'), {
          method: 'POST',
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ oui: true }),
        }).catch(() => {});
      }
      setOuvert(false);
      liberer();
    } catch {
      setMessage('Le pseudo n’a pas pu être enregistré. Réessayez.');
    } finally {
      setEnvoi(false);
    }
  };

  const valide = pseudo.trim().length >= 3;

  return createPortal(
    <div className='lel-pseudo' role='dialog' aria-modal='true' aria-labelledby='lel-pseudo-titre'>
      <style>{STYLES}</style>
      <form
        className='lel-pseudo__carte'
        onSubmit={(e) => {
          e.preventDefault();
          if (valide && !envoi) void enregistrer();
        }}
      >
        <span className='lel-pseudo__trophee' aria-hidden='true'>
          🏆
        </span>
        <p className='lel-pseudo__sur'>Bienvenue dans Lis et Lead</p>
        <h2 id='lel-pseudo-titre' className='lel-pseudo__titre'>
          Votre pseudo pour le défi lecture
        </h2>
        <p className='lel-pseudo__texte'>
          Chaque mois, les {GAGNANTS} premiers qui ont lu au moins {JOURS_POUR_GAGNER} jours gagnent
          un livre conseillé par Kevin Trudeau. C’est ce nom que les autres verront dans le
          classement. Votre nom et votre e-mail restent privés.
        </p>
        <label className='lel-pseudo__label' htmlFor='lel-pseudo-champ'>
          Pseudo
        </label>
        <input
          id='lel-pseudo-champ'
          className='lel-pseudo__champ'
          value={pseudo}
          onChange={(e) => setPseudo(e.target.value)}
          maxLength={20}
          autoComplete='nickname'
          autoCapitalize='off'
          spellCheck={false}
          placeholder='Votre pseudo TikTok, par exemple'
          autoFocus
        />
        {message && (
          <p className='lel-pseudo__erreur' role='alert'>
            {message}
          </p>
        )}
        <label className='lel-pseudo__case'>
          <input
            type='checkbox'
            checked={nouvelles}
            onChange={(e) => setNouvelles(e.target.checked)}
          />
          <span>{TEXTE_NOUVELLES}</span>
        </label>
        <button type='submit' className='lel-pseudo__bouton' disabled={!valide || envoi}>
          {envoi ? 'Un instant…' : 'C’est mon pseudo'}
        </button>
        <p className='lel-pseudo__note'>Vous pourrez le changer plus tard dans votre compte.</p>
      </form>
    </div>,
    document.body,
  );
}

const STYLES = `
.lel-pseudo {
  position: fixed; inset: 0; z-index: 1001;
  display: flex; align-items: center; justify-content: center; padding: 20px;
  background: radial-gradient(120% 90% at 50% 30%, #1d273f 0%, #101728 55%, #090d16 100%);
  color: #f3ecdd; font-family: 'DM Sans Variable', ui-sans-serif, system-ui, sans-serif;
  animation: lel-pseudo-fondu .35s ease-out both;
}
.lel-pseudo__carte {
  width: 100%; max-width: 420px; display: flex; flex-direction: column; align-items: center;
  text-align: center;
}
.lel-pseudo__trophee { font-size: 2.6rem; line-height: 1; }
.lel-pseudo__sur {
  margin-top: 0.9rem; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.16em;
  text-transform: uppercase; color: #e8c06a;
}
.lel-pseudo__titre {
  margin-top: 0.45rem; font-family: 'Bricolage Grotesque Variable', 'DM Sans Variable', sans-serif;
  font-size: 1.6rem; font-weight: 800; line-height: 1.15; color: #f3d48d;
}
.lel-pseudo__texte { margin-top: 0.7rem; font-size: 0.95rem; line-height: 1.45; opacity: 0.88; }
.lel-pseudo__label {
  align-self: flex-start; margin-top: 1.4rem; font-size: 0.85rem; font-weight: 600; opacity: 0.8;
}
.lel-pseudo__champ {
  margin-top: 0.4rem; width: 100%; min-height: 3.25rem; padding: 0 1.1rem; border-radius: 1rem;
  border: 1px solid rgba(232, 192, 106, 0.55); background: rgba(243, 236, 221, 0.08);
  color: #fff; font-size: 1.1rem; font-weight: 600; outline: none;
}
.lel-pseudo__champ:focus { border-color: #e8c06a; box-shadow: 0 0 0 3px rgba(232, 192, 106, 0.25); }
.lel-pseudo__case {
  margin-top: 1rem; display: flex; gap: 0.6rem; align-items: flex-start; text-align: left;
  font-size: 0.82rem; line-height: 1.4; opacity: 0.85; cursor: pointer;
}
.lel-pseudo__case input { margin-top: 0.15rem; width: 1.1rem; height: 1.1rem; accent-color: #e8c06a; flex: none; }
.lel-pseudo__erreur { margin-top: 0.6rem; font-size: 0.88rem; color: #f2b8b5; }
.lel-pseudo__bouton {
  margin-top: 1.2rem; width: 100%; min-height: 3.25rem; border-radius: 999px;
  background: #e8c06a; color: #101728; font-size: 1rem; font-weight: 700;
  box-shadow: 0 10px 24px -10px rgba(232, 192, 106, 0.9);
}
.lel-pseudo__bouton:disabled { opacity: 0.5; box-shadow: none; }
.lel-pseudo__note { margin-top: 0.8rem; font-size: 0.8rem; opacity: 0.6; }
@keyframes lel-pseudo-fondu { from { opacity: 0; } to { opacity: 1; } }
`;
