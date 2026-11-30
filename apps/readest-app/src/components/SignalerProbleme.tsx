'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/context/AuthContext';
import { getAccessToken } from '@/utils/access';
import { getAPIBaseUrl } from '@/services/environment';
import { getAppVersion } from '@/utils/version';
import { dernieresErreurs, SIGNALER, type DetailSignaler } from '@/utils/signaler';
import {
  CAPTURE_MAX_OCTETS,
  MESSAGE_MAX,
  MESSAGE_MIN,
  NOMS_TYPE,
  octetsBase64,
  TYPES_RETOUR,
  type EnvoiRetour,
  type TypeRetour,
} from '@/libs/ouiread/retours';

// « Signaler un problème » (utils/signaler.ts opens it from the menus and the
// error page). The reader says what went wrong, may add a screenshot, and the
// page joins what we need to find it: the page, the screen, the device and its
// last errors (said in the window, and in the privacy policy).

const PLACEHOLDER: Record<TypeRetour, string> = {
  bug: 'Par exemple : quand je touche « Écouter », rien ne se passe.',
  idee: 'Par exemple : j’aimerais pouvoir choisir la vitesse de la voix.',
  autre: 'Votre message…',
};

/** Shrinks a photo to at most 1280 px and under the size the server takes. */
const reduire = async (fichier: File): Promise<string> => {
  const url = URL.createObjectURL(fichier);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => ko(new Error('image'));
      i.src = url;
    });
    const r = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const toile = document.createElement('canvas');
    toile.width = Math.max(1, Math.round(img.naturalWidth * r));
    toile.height = Math.max(1, Math.round(img.naturalHeight * r));
    toile.getContext('2d')?.drawImage(img, 0, 0, toile.width, toile.height);
    for (const q of [0.75, 0.6, 0.45, 0.3]) {
      const d = toile.toDataURL('image/jpeg', q);
      if (octetsBase64(d.split(',')[1] ?? '') <= CAPTURE_MAX_OCTETS) return d;
    }
    throw new Error('lourde');
  } finally {
    URL.revokeObjectURL(url);
  }
};

export default function SignalerProbleme() {
  const { user } = useAuth();
  const [detail, setDetail] = useState<DetailSignaler | null>(null);
  const [type, setType] = useState<TypeRetour>('bug');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [capture, setCapture] = useState<string | null>(null);
  const [etat, setEtat] = useState<'saisie' | 'envoi' | 'merci' | 'erreur'>('saisie');
  const [souci, setSouci] = useState('');
  const fichier = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const ouvrir = (e: Event) => {
      const d = (e as CustomEvent<DetailSignaler>).detail ?? {};
      setDetail(d);
      setType(d.type ?? 'bug');
      setMessage('');
      setCapture(null);
      setEtat('saisie');
      setSouci('');
    };
    window.addEventListener(SIGNALER, ouvrir);
    return () => window.removeEventListener(SIGNALER, ouvrir);
  }, []);

  if (!detail) return null;
  const fermer = () => setDetail(null);

  const choisirImage = async (f: File | undefined) => {
    if (!f) return;
    setSouci('');
    try {
      setCapture(await reduire(f));
    } catch {
      setSouci('Cette image n’a pas pu être ajoutée. Essayez une autre capture.');
    }
  };

  const envoyer = async () => {
    if (etat === 'envoi') return;
    if (message.trim().length < MESSAGE_MIN) {
      setSouci('Écrivez quelques mots pour nous dire ce qui se passe.');
      return;
    }
    setEtat('envoi');
    setSouci('');
    const erreurs = dernieresErreurs();
    if (detail.erreur) {
      erreurs.push({
        quand: new Date().toISOString(),
        message: detail.erreur,
        ou: 'page d’erreur',
      });
    }
    const corps: EnvoiRetour = {
      type,
      message: message.trim(),
      ...(!user && email.trim() ? { email: email.trim() } : {}),
      ...(capture ? { capture } : {}),
      contexte: {
        source: 'site',
        page: `${window.location.pathname}${window.location.search}`.slice(0, 300),
        ecran: `${window.innerWidth}×${window.innerHeight}`,
        langue: navigator.language,
        version: getAppVersion(),
        ...(detail.livre ? { livre: detail.livre } : {}),
        erreurs,
      },
    };
    try {
      const token = await getAccessToken().catch(() => null);
      const r = await fetch(`${getAPIBaseUrl()}/retours`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(corps),
      });
      if (r.ok) {
        setEtat('merci');
        return;
      }
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      setEtat('saisie');
      setSouci(
        d.error === 'BAD_EMAIL'
          ? 'Cette adresse e-mail ne semble pas complète.'
          : 'Le message n’est pas parti. Réessayez dans un instant.',
      );
    } catch {
      setEtat('saisie');
      setSouci('Pas de connexion : le message n’est pas parti. Réessayez dans un instant.');
    }
  };

  return createPortal(
    <div
      className='lel-signal'
      role='dialog'
      aria-modal='true'
      aria-labelledby='lel-signal-titre'
      onClick={(e) => {
        if (e.target === e.currentTarget && etat !== 'envoi') fermer();
      }}
    >
      <style>{STYLES}</style>
      <div className='lel-signal__carte'>
        {etat === 'merci' ? (
          <>
            <h2 id='lel-signal-titre' className='lel-signal__titre'>
              Merci&nbsp;!
            </h2>
            <p className='lel-signal__texte'>
              Votre message est bien arrivé. Nous le lisons et nous corrigeons au plus vite.
            </p>
            <button type='button' className='lel-signal__oui' onClick={fermer}>
              Revenir à ma lecture
            </button>
          </>
        ) : (
          <>
            <h2 id='lel-signal-titre' className='lel-signal__titre'>
              {detail.avis ? 'Votre avis, vos idées' : 'Signaler un problème'}
            </h2>
            <p className='lel-signal__texte'>
              {detail.avis
                ? 'Une idée, une envie, un souci ? Dites-le-nous : nous lisons chaque message.'
                : 'Dites-nous ce qui ne marche pas, ou ce qui vous manque. Nous lisons chaque message.'}
            </p>
            <div className='lel-signal__types' role='radiogroup' aria-label='Type de message'>
              {TYPES_RETOUR.map((t) => (
                <button
                  key={t}
                  type='button'
                  role='radio'
                  aria-checked={type === t}
                  className={type === t ? 'actif' : ''}
                  onClick={() => setType(t)}
                >
                  {NOMS_TYPE[t]}
                </button>
              ))}
            </div>
            <textarea
              className='lel-signal__champ'
              aria-label='Votre message'
              rows={5}
              maxLength={MESSAGE_MAX}
              placeholder={PLACEHOLDER[type]}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            {!user && (
              <input
                className='lel-signal__champ'
                type='email'
                inputMode='email'
                autoComplete='email'
                aria-label='Votre e-mail'
                placeholder='Votre e-mail, si vous voulez une réponse (facultatif)'
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
            {capture ? (
              <div className='lel-signal__capture'>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={capture} alt='Votre capture d’écran' />
                <button type='button' onClick={() => setCapture(null)}>
                  Retirer la capture
                </button>
              </div>
            ) : (
              <button
                type='button'
                className='lel-signal__ajout'
                onClick={() => fichier.current?.click()}
              >
                + Ajouter une capture d’écran (facultatif)
              </button>
            )}
            <input
              ref={fichier}
              type='file'
              accept='image/*'
              hidden
              onChange={(e) => {
                void choisirImage(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            {souci && (
              <p className='lel-signal__souci' role='alert'>
                {souci}
              </p>
            )}
            <button
              type='button'
              className='lel-signal__oui'
              disabled={etat === 'envoi'}
              onClick={() => void envoyer()}
            >
              {etat === 'envoi' ? 'Envoi…' : 'Envoyer'}
            </button>
            <button
              type='button'
              className='lel-signal__non'
              disabled={etat === 'envoi'}
              onClick={fermer}
            >
              Annuler
            </button>
            <p className='lel-signal__note'>
              Pour trouver le problème plus vite, nous joignons la page ouverte, la taille de
              l’écran, le modèle d’appareil et les dernières erreurs de la page.
            </p>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

const STYLES = `
.lel-signal {
  position: fixed; inset: 0; z-index: 1003;
  display: flex; align-items: center; justify-content: center; padding: 16px;
  background: rgba(9, 13, 22, 0.72);
  font-family: 'DM Sans Variable', ui-sans-serif, system-ui, sans-serif;
  animation: lel-signal-fondu .2s ease-out both;
}
.lel-signal__carte {
  width: 100%; max-width: 440px; max-height: calc(100dvh - 32px); overflow-y: auto;
  padding: 24px 20px 16px; border-radius: 22px;
  display: flex; flex-direction: column; align-items: stretch;
  background: radial-gradient(120% 90% at 50% 0%, #1d273f 0%, #101728 70%);
  color: #f3ecdd; box-shadow: 0 24px 60px -20px rgba(0, 0, 0, 0.7);
  border: 1px solid rgba(232, 192, 106, 0.3);
}
.lel-signal__titre {
  font-family: 'Bricolage Grotesque Variable', 'DM Sans Variable', sans-serif;
  font-size: 1.35rem; font-weight: 800; line-height: 1.2; color: #f3d48d; text-align: center;
}
.lel-signal__texte { margin-top: 0.5rem; font-size: 0.92rem; line-height: 1.45; opacity: 0.9; text-align: center; }
.lel-signal__types { margin-top: 1rem; display: flex; flex-wrap: wrap; gap: 0.4rem; justify-content: center; }
.lel-signal__types button {
  min-height: 2.4rem; padding: 0 0.85rem; border-radius: 999px; font-size: 0.85rem; font-weight: 600;
  background: rgba(243, 236, 221, 0.08); color: #f3ecdd; border: 1px solid rgba(243, 236, 221, 0.15);
}
.lel-signal__types button.actif { background: #e8c06a; color: #101728; border-color: #e8c06a; }
.lel-signal__champ {
  margin-top: 0.75rem; width: 100%; padding: 0.75rem 0.85rem; border-radius: 14px;
  background: rgba(243, 236, 221, 0.07); color: #f3ecdd; font-size: 16px; line-height: 1.4;
  border: 1px solid rgba(243, 236, 221, 0.18); resize: vertical;
}
.lel-signal__champ::placeholder { color: rgba(243, 236, 221, 0.5); }
.lel-signal__champ:focus { outline: 2px solid #e8c06a; outline-offset: 1px; }
.lel-signal__ajout {
  margin-top: 0.7rem; min-height: 2.6rem; font-size: 0.88rem; font-weight: 600; color: #f3d48d;
  text-decoration: underline; text-underline-offset: 3px;
}
.lel-signal__capture { margin-top: 0.7rem; display: flex; align-items: center; gap: 0.75rem; }
.lel-signal__capture img { width: 64px; height: 64px; object-fit: cover; border-radius: 10px; }
.lel-signal__capture button { font-size: 0.85rem; text-decoration: underline; opacity: 0.85; }
.lel-signal__souci { margin-top: 0.6rem; font-size: 0.85rem; color: #ffb4a8; text-align: center; }
.lel-signal__oui {
  margin-top: 1rem; width: 100%; min-height: 3.1rem; border-radius: 999px;
  background: #e8c06a; color: #101728; font-size: 1rem; font-weight: 700;
}
.lel-signal__oui:disabled { opacity: 0.6; }
.lel-signal__non { margin-top: 0.4rem; min-height: 2.6rem; font-size: 0.9rem; opacity: 0.75; }
.lel-signal__note { margin-top: 0.4rem; font-size: 0.72rem; line-height: 1.4; opacity: 0.6; text-align: center; }
@keyframes lel-signal-fondu { from { opacity: 0; } to { opacity: 1; } }
`;
