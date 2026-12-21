'use client';

import { useState } from 'react';
import { supabase } from '@/utils/supabase';
import { ESSAI } from '@/libs/ouiread/notifications';
import { ourApiUrl } from '@/services/environment';

// The daily reminder on /stats (30 Nov 2026): who was offered it, who said yes
// or no, who opened one, the devices that receive it, and a button that sends
// the test notification to the owner's own devices only (api/notifications/envoyer).

export type ChiffresNotifications = {
  lecteurs: number;
  web: number;
  appli: number;
  envois: number;
  vous: number;
};

type Lecture = Partial<
  Record<'notif_proposee' | 'notif_acceptee' | 'notif_refusee' | 'notif_ouverte', number>
>;

export default function NotificationsStats({
  lecture,
  chiffres,
  periode,
}: {
  lecture: Lecture;
  chiffres?: ChiffresNotifications;
  periode: string;
}) {
  const [resultat, setResultat] = useState('');
  const [envoi, setEnvoi] = useState(false);

  const essai = async () => {
    setEnvoi(true);
    setResultat('');
    try {
      const { data } = await supabase.auth.getSession();
      const jeton = data.session?.access_token;
      const r = await fetch(ourApiUrl('/api/notifications/envoyer'), {
        method: 'POST',
        headers: {
          ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ...ESSAI, essai: true }),
      });
      const d = (await r.json().catch(() => ({}))) as {
        appareils?: number;
        envoyes?: number;
        erreurs?: string[];
        error?: string;
      };
      if (!r.ok) setResultat(`Refusé : ${d.error ?? r.status}`);
      else if (!d.appareils) {
        setResultat(
          'Aucun de vos appareils n’est abonné. Activez les rappels dans votre compte, puis réessayez.',
        );
      } else {
        setResultat(
          `Envoyé à ${d.envoyes} appareil(s) sur ${d.appareils}` +
            (d.erreurs?.length ? ` · erreurs : ${d.erreurs.join(', ')}` : ''),
        );
      }
    } catch {
      setResultat('Pas de réponse. Réessayez.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <>
      <h2>Rappels de lecture · {periode}</h2>
      <div className='lel-stats__cartes'>
        <div>
          <strong>{lecture.notif_proposee ?? 0}</strong>
          <span>ont vu la proposition</span>
        </div>
        <div>
          <strong>{lecture.notif_acceptee ?? 0}</strong>
          <span>ont accepté</span>
        </div>
        <div>
          <strong>{lecture.notif_refusee ?? 0}</strong>
          <span>ont refusé ou remis à plus tard</span>
        </div>
        <div>
          <strong>{lecture.notif_ouverte ?? 0}</strong>
          <span>ont ouvert une notification</span>
        </div>
      </div>
      {chiffres && (
        <p className='lel-stats__petit'>
          Aujourd’hui, {chiffres.lecteurs} lecteurs reçoivent les rappels ({chiffres.web} sur le
          site, {chiffres.appli} dans l’appli) · {chiffres.envois} notifications envoyées sur la
          période · vos appareils abonnés : {chiffres.vous}. Compté depuis le 30/11.
        </p>
      )}
      <p className='lel-stats__petit'>
        <button type='button' disabled={envoi} onClick={() => void essai()}>
          {envoi ? 'Envoi…' : 'Envoyer un essai sur mes appareils'}
        </button>{' '}
        « {ESSAI.corps} »{resultat && <> · {resultat}</>}
      </p>
    </>
  );
}
