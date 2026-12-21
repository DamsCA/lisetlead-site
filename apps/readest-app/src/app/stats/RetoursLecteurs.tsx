'use client';

import { useCallback, useEffect, useState } from 'react';
import { getAccessToken } from '@/utils/access';
import { NOMS_TYPE, resumeAppareil, type Retour } from '@/libs/ouiread/retours';
import { ourApiUrl } from '@/services/environment';

// The « Signaler un problème » messages on /stats (api/retours), newest first.

const SOURCES: Record<string, string> = {
  site: 'site',
  android: 'appli Android',
  ios: 'appli iPhone',
};

const heure = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', {
    timeZone: 'Indian/Reunion',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

function Capture({ cle }: { cle: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [etat, setEtat] = useState<'' | 'charge' | 'erreur'>('');
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const voir = async () => {
    setEtat('charge');
    try {
      const token = await getAccessToken();
      const r = await fetch(ourApiUrl(`/api/retours/capture?cle=${encodeURIComponent(cle)}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!r.ok) throw new Error(String(r.status));
      setUrl(URL.createObjectURL(await r.blob()));
      setEtat('');
    } catch {
      setEtat('erreur');
    }
  };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className='lel-retour__image' src={url} alt='Capture envoyée par le lecteur' />;
  }
  return (
    <button type='button' className='lel-retour__voir' onClick={() => void voir()}>
      {etat === 'charge'
        ? 'Chargement…'
        : etat === 'erreur'
          ? 'Capture introuvable, réessayer'
          : 'Voir la capture d’écran'}
    </button>
  );
}

export default function RetoursLecteurs() {
  const [donnees, setDonnees] = useState<{ total: number; retours: Retour[] } | null>(null);
  const [tout, setTout] = useState(false);
  const [erreur, setErreur] = useState(false);

  const charger = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) return;
      const r = await fetch(ourApiUrl('/api/retours'), {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!r.ok) throw new Error(String(r.status));
      setDonnees(await r.json());
      setErreur(false);
    } catch {
      setErreur(true);
    }
  }, []);

  useEffect(() => {
    void charger();
    const t = setInterval(() => void charger(), 60_000);
    return () => clearInterval(t);
  }, [charger]);

  const liste = donnees?.retours ?? [];
  const vus = tout ? liste : liste.slice(0, 5);

  return (
    <>
      <style>{STYLES}</style>
      <h2>Retours des lecteurs{donnees ? ` (${donnees.total})` : ''}</h2>
      {erreur && <p className='lel-stats__petit'>Les retours n’ont pas pu être chargés.</p>}
      {donnees && liste.length === 0 && (
        <p className='lel-stats__petit'>
          Aucun message pour l’instant. Les lecteurs écrivent depuis le menu, « Signaler un problème
          ».
        </p>
      )}
      <div className='lel-retours'>
        {vus.map((r) => (
          <article key={r.id} className='lel-retour'>
            <p className='lel-retour__haut'>
              <time>{heure(r.le)}</time>
              <span className={`lel-retour__type lel-retour__type--${r.type}`}>
                {NOMS_TYPE[r.type]}
              </span>
            </p>
            <p className='lel-retour__qui'>
              {r.email ?? 'Visiteur sans compte, pas d’e-mail'} ·{' '}
              {SOURCES[r.contexte.source] ?? r.contexte.source} · {resumeAppareil(r.appareil)}
              {r.pays ? ` · ${r.pays}` : ''}
            </p>
            <p className='lel-retour__message'>{r.message}</p>
            <p className='lel-retour__contexte'>
              {r.contexte.page ? `Page ${r.contexte.page}` : ''}
              {r.contexte.livre ? ` · livre « ${r.contexte.livre} »` : ''}
              {r.contexte.ecran ? ` · écran ${r.contexte.ecran}` : ''}
              {r.contexte.version ? ` · version ${r.contexte.version}` : ''}
            </p>
            {(r.contexte.erreurs ?? []).length > 0 && (
              <details className='lel-retour__erreurs'>
                <summary>
                  {r.contexte.erreurs!.length} erreur
                  {r.contexte.erreurs!.length > 1 ? 's' : ''} de la page
                </summary>
                {r.contexte.erreurs!.map((e, i) => (
                  <p key={i}>
                    <time>{heure(e.quand)}</time> {e.message}
                    {e.ou ? ` (${e.ou})` : ''}
                  </p>
                ))}
              </details>
            )}
            {r.capture && <Capture cle={r.capture} />}
          </article>
        ))}
      </div>
      {liste.length > 5 && (
        <button type='button' className='lel-retour__voir' onClick={() => setTout(!tout)}>
          {tout ? 'Voir moins' : `Voir les ${liste.length - 5} autres`}
        </button>
      )}
    </>
  );
}

const STYLES = `
.lel-retours { display: flex; flex-direction: column; gap: 0.6rem; }
.lel-retour { padding: 0.9rem; border-radius: 1rem; background: rgba(243,236,221,0.07); }
.lel-retour__haut { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
  font-size: 0.8rem; opacity: 0.85; }
.lel-retour__type { padding: 0.15rem 0.55rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700;
  background: rgba(243,236,221,0.12); }
.lel-retour__type--bug { background: #ffb4a8; color: #3b0d06; }
.lel-retour__type--idee { background: #e8c06a; color: #101728; }
.lel-retour__qui { margin-top: 0.35rem; font-size: 0.8rem; opacity: 0.75; overflow-wrap: anywhere; }
.lel-retour__message { margin-top: 0.5rem; font-size: 0.95rem; line-height: 1.45; white-space: pre-wrap;
  overflow-wrap: anywhere; }
.lel-retour__contexte { margin-top: 0.45rem; font-size: 0.75rem; opacity: 0.6; overflow-wrap: anywhere; }
.lel-retour__erreurs { margin-top: 0.45rem; font-size: 0.75rem; }
.lel-retour__erreurs summary { cursor: pointer; color: #ffb4a8; }
.lel-retour__erreurs p { margin-top: 0.3rem; opacity: 0.8; overflow-wrap: anywhere; font-family: ui-monospace, monospace; }
.lel-retour__voir { margin-top: 0.5rem; font-size: 0.85rem; font-weight: 600; color: #e8c06a;
  text-decoration: underline; text-underline-offset: 3px; }
.lel-retour__image { margin-top: 0.6rem; max-width: 100%; max-height: 70vh; border-radius: 0.75rem; }
`;
