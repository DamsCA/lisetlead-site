'use client';

import { useState } from 'react';
import { supabase } from '@/utils/supabase';
import { ourApiUrl } from '@/services/environment';

// The Sunday letter on /stats (audit of 30 Nov 2026): the owner pastes the
// subject and the body he said yes to, sends a trial to himself, then to the
// readers who accepted the news. The server sends by batches
// (api/nouvelles/envoyer); this panel calls it again until nobody is left, and
// a reader who already got this letter never gets it twice.

type Reponse = {
  envoyes?: number;
  restants?: number;
  erreurs?: string[];
  error?: string;
};

const appeler = async (corps: Record<string, unknown>) => {
  const { data } = await supabase.auth.getSession();
  const jeton = data.session?.access_token;
  const r = await fetch(ourApiUrl('/api/nouvelles/envoyer'), {
    method: 'POST',
    headers: {
      ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(corps),
  });
  return { ok: r.ok, statut: r.status, d: (await r.json().catch(() => ({}))) as Reponse };
};

export default function LettreStats() {
  const [objet, setObjet] = useState('');
  const [corps, setCorps] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [resultat, setResultat] = useState('');

  const pret = objet.trim() !== '' && corps.trim() !== '' && !envoi;

  const essai = async () => {
    setEnvoi(true);
    setResultat('');
    try {
      const { ok, statut, d } = await appeler({ objet, corps, essai: true });
      setResultat(
        ok
          ? d.envoyes
            ? 'Essai envoyé à votre adresse.'
            : `Essai non parti${d.erreurs?.length ? ` (${d.erreurs.join(', ')})` : ''}.`
          : `Refusé : ${d.error ?? statut}`,
      );
    } catch {
      setResultat('Pas de réponse. Réessayez.');
    } finally {
      setEnvoi(false);
    }
  };

  const envoyer = async () => {
    if (!window.confirm('Envoyer cette lettre aux lecteurs qui ont accepté les nouvelles ?'))
      return;
    setEnvoi(true);
    setResultat('');
    let total = 0;
    const erreurs: string[] = [];
    try {
      // Batch after batch, until nobody is left or a batch sends nothing.
      for (let tour = 0; tour < 500; tour++) {
        const { ok, statut, d } = await appeler({ objet, corps, essai: false });
        if (!ok) {
          setResultat(`Arrêté après ${total} envoi(s) : ${d.error ?? statut}`);
          return;
        }
        total += d.envoyes ?? 0;
        erreurs.push(...(d.erreurs ?? []));
        const restants = d.restants ?? 0;
        setResultat(`Envoyée à ${total} lecteur(s) · ${restants} restant(s)…`);
        if (restants === 0) {
          setResultat(
            `Lettre envoyée à ${total} lecteur(s).` +
              (erreurs.length ? ` Erreurs : ${erreurs.join(', ')}` : ''),
          );
          return;
        }
        if (!d.envoyes) {
          setResultat(
            `Envoyée à ${total} lecteur(s), ${restants} non partie(s) : ${erreurs.join(', ')}. Réessayez plus tard : personne ne la recevra deux fois.`,
          );
          return;
        }
      }
    } catch {
      setResultat(
        `Pas de réponse après ${total} envoi(s). Réessayez : personne ne la recevra deux fois.`,
      );
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <>
      <h2>Lettre du dimanche</h2>
      <div className='lel-stats__lettre'>
        <input
          type='text'
          placeholder='Objet'
          aria-label='Objet de la lettre'
          value={objet}
          onChange={(e) => setObjet(e.target.value)}
        />
        <textarea
          rows={6}
          placeholder='Texte en HTML ; {pseudo} devient le pseudo du lecteur'
          aria-label='Texte de la lettre'
          value={corps}
          onChange={(e) => setCorps(e.target.value)}
        />
        <div>
          <button type='button' disabled={!pret} onClick={() => void essai()}>
            Essai à mon adresse
          </button>
          <button type='button' disabled={!pret} onClick={() => void envoyer()}>
            {envoi ? 'Envoi…' : 'Envoyer aux lecteurs'}
          </button>
        </div>
      </div>
      {resultat && <p className='lel-stats__petit'>{resultat}</p>}
    </>
  );
}
