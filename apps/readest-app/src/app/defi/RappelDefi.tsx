'use client';

import { useEffect, useState } from 'react';
import { isTauriAppPlatform } from '@/services/environment';
import { HEURE_RAPPEL } from '@/libs/ouiread/rappel';
import { mesurer } from '@/utils/mesure';
import {
  activerNotifications,
  type EtatNotifications,
  etatNotifications,
} from '@/utils/notifications';

// « Me rappeler de lire » on the reader's card of the challenge page: the other
// moment the reminder is offered (owner's rule, 30 Nov 2026), on a tap.

export default function RappelDefi() {
  const [etat, setEtat] = useState<EtatNotifications | 'ok' | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    void etatNotifications().then((e) => {
      setEtat(e);
      if (e === 'a_proposer') mesurer('notif_proposee');
    });
  }, []);

  if (etat === 'ok') {
    return (
      <p className='mt-3 text-center text-sm font-semibold text-[#e8c06a]'>
        {isTauriAppPlatform()
          ? `Rappel activé : chaque jour à ${HEURE_RAPPEL} h.`
          : 'Rappel activé : à demain !'}
      </p>
    );
  }
  if (etat !== 'a_proposer') return null;

  const activer = async () => {
    setEnvoi(true);
    const resultat = await activerNotifications();
    setEnvoi(false);
    if (resultat === 'actives') {
      mesurer('notif_acceptee');
      setEtat('ok');
    } else {
      if (resultat === 'refusees') mesurer('notif_refusee');
      setEtat(await etatNotifications());
    }
  };

  return (
    <button
      type='button'
      disabled={envoi}
      onClick={() => void activer()}
      className='mt-3 flex w-full justify-center rounded-full px-5 py-3 text-sm font-bold text-[#f3ecdd] ring-1 ring-[#e8c06a]/60 hover:bg-white/10'
    >
      {envoi ? 'Un instant…' : '🔔 Me rappeler de lire chaque jour'}
    </button>
  );
}
