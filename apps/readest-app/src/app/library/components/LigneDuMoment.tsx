'use client';

import { useEffect, useState } from 'react';
import { OUVRIR_BILAN } from '@/app/defi/bilan';
import { aujourdhui } from '@/libs/ouiread/defi';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import { COMPTE_POUR_LE_DEFI, inscrireAuDefi, noterDemande } from '@/utils/inscriptionDefi';
import type { useDefi } from '../hooks/useDefi';
import { usePodium } from '../hooks/usePodium';
import { ligneDuMoment } from '../utils/ligneDuMoment';

/** The news above the tabs (utils/ligneDuMoment.ts says which). */
export default function LigneDuMoment({ defi }: { defi: ReturnType<typeof useDefi> }) {
  const { etat, charger } = defi;
  const podium = usePodium();
  const [envoi, setEnvoi] = useState(false);
  const [accueil, setAccueil] = useState(MOIS_POSSIBLE);

  useEffect(() => {
    if (!MOIS_POSSIBLE) return;
    void import('@/utils/moisAppli').then((m) => setAccueil(!!m.lireMois()?.accueil));
  }, []);

  if (!etat) return null;
  const ligne = ligneDuMoment({ jour: aujourdhui(), moi: etat.moi, podium, accueil });
  if (!ligne) return null;

  const inscrire = async () => {
    setEnvoi(true);
    if (await inscrireAuDefi()) await charger();
    setEnvoi(false);
  };

  const { bouton } = ligne;
  return (
    <div className='lm'>
      <style>{STYLES}</style>
      <img src='/images/appli/cadeau.webp' alt='' width={292} height={594} />
      <p>
        {/* The whole line leads to the challenge, the button does what it says. */}
        <a href='/defi' data-lel='defi_bandeau'>
          {ligne.titre}
        </a>
        <small>{ligne.detail}</small>
      </p>
      {bouton?.fait === 'inscrire' &&
        (etat.connecte && etat.moi ? (
          <button type='button' disabled={envoi} onClick={() => void inscrire()}>
            {envoi ? 'Un instant…' : bouton.texte}
          </button>
        ) : (
          <a
            href={COMPTE_POUR_LE_DEFI}
            className='lm-bouton'
            data-lel='defi_inscription'
            onClick={noterDemande}
          >
            {bouton.texte}
          </a>
        ))}
      {bouton?.fait === 'podium' && (
        <button type='button' onClick={() => window.dispatchEvent(new Event(OUVRIR_BILAN))}>
          {bouton.texte}
        </button>
      )}
      {bouton?.fait === 'voir' && (
        <a href='/defi' className='lm-bouton'>
          {bouton.texte}
        </a>
      )}
    </div>
  );
}

const STYLES = `
.lm { position: relative; display: flex; align-items: center; gap: 10px; padding: 9px 9px 9px 16px; border-bottom: 1px solid oklch(var(--bc) / .09); }
.lm > img { width: auto; height: 46px; margin: -2px 0; }
.lm > p { flex: 1; min-width: 0; font-size: 15px; font-weight: 700; line-height: 1.25; }
.lm > p > a::after { content: ''; position: absolute; inset: 0; border-radius: 30px 30px 0 0; }
.lm small { display: block; font-size: 13px; font-weight: 500; opacity: .7; }
.lm > button, .lm-bouton { position: relative; z-index: 1; display: flex; flex: none; height: 40px; align-items: center; padding: 0 16px;
  border-radius: 99px; background: #e8c06a; color: #101728; font-size: 15px; font-weight: 700; transition: transform .15s; }
.lm > button:active, .lm-bouton:active { transform: scale(.97); }
.lm > button:disabled { opacity: .6; }
.lm a:focus-visible, .lm button:focus-visible { outline: 3px solid #e8c06a; outline-offset: 2px; }
@media (max-width: 345px) { .lm > img { display: none; } }
@media (max-height: 460px) and (min-width: 560px) {
  .lm { border: 0; padding: 4px 8px 4px 14px; } .lm > button, .lm-bouton { padding: 0 12px; }
}
`;
