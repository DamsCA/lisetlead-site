'use client';

import { useEffect, useState } from 'react';
import { isTauriAppPlatform } from '@/services/environment';
import { mesurer } from '@/utils/mesure';
import {
  activerNotifications,
  couperNotifications,
  type EtatNotifications,
  etatNotifications,
} from '@/utils/notifications';

// The switch for the daily reminder on this device (owner's rule, 30 Nov 2026:
// « un interrupteur pour couper dans la page Compte »). Shown only where the
// browser, or the phone app, can receive them (utils/notifications.ts).

export default function NotificationsSection() {
  const [etat, setEtat] = useState<EtatNotifications | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const lire = () => void etatNotifications().then(setEtat);
    // Read again when the reader comes back from the settings.
    const auRetour = () => {
      if (document.visibilityState === 'visible') lire();
    };
    lire();
    document.addEventListener('visibilitychange', auRetour);
    return () => document.removeEventListener('visibilitychange', auRetour);
  }, []);

  if (etat !== 'actives' && etat !== 'a_proposer' && etat !== 'bloquees') return null;

  const basculer = async () => {
    setEnvoi(true);
    setMessage('');
    if (etat === 'actives') {
      const ok = await couperNotifications();
      setEtat(ok ? 'a_proposer' : 'actives');
      if (!ok) setMessage('Les rappels n’ont pas pu être coupés. Réessayez.');
    } else {
      const resultat = await activerNotifications();
      if (resultat === 'actives') {
        mesurer('notif_acceptee');
        setEtat('actives');
      } else if (resultat === 'refusees') {
        mesurer('notif_refusee');
        setEtat(await etatNotifications());
      } else {
        setMessage('Les rappels n’ont pas pu être activés. Réessayez.');
      }
    }
    setEnvoi(false);
  };

  return (
    <section className='bg-base-100 border-base-300 rounded-xl border p-5'>
      <div className='flex items-center justify-between gap-4'>
        <div>
          <h3 className='text-base-content text-lg font-semibold'>Rappels de lecture</h3>
          <p className='text-base-content/70 mt-1 text-sm'>
            Une notification sur cet appareil, une fois par jour au plus, pour le défi lecture.
          </p>
        </div>
        {etat !== 'bloquees' && (
          <input
            type='checkbox'
            className='toggle toggle-primary shrink-0'
            aria-label='Rappels de lecture sur cet appareil'
            checked={etat === 'actives'}
            disabled={envoi}
            onChange={() => void basculer()}
          />
        )}
      </div>
      {etat === 'bloquees' && (
        <p className='text-base-content/70 mt-3 text-sm'>
          {isTauriAppPlatform()
            ? 'Les notifications de Lis et Lead sont bloquées dans les réglages de votre téléphone.'
            : 'Les notifications de lisetlead.com sont bloquées dans les réglages de votre navigateur.'}{' '}
          Autorisez-les là, puis revenez ici.
        </p>
      )}
      {message && (
        <p className='text-error mt-3 text-sm' role='alert'>
          {message}
        </p>
      )}
    </section>
  );
}
