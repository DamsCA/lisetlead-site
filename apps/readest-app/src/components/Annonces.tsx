'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { IconAvis, IconNouvelles } from '@/components/icons/lisetlead';
import {
  ANNONCES_LUES,
  annoncesDuJour,
  annoncesNonLues,
  marquerAnnoncesLues,
} from '@/libs/ouiread/annonces';
import { signalerProbleme } from '@/utils/signaler';
import { mesurer } from '@/utils/mesure';

// The bell with Lis et Lead's news, and the button for the readers' opinions and
// ideas (owner's ask, 30 Nov 2026). On a phone they sit in the bottom bar
// (library/components/LibraryTabBar.tsx), on a wide screen in the header.

const date = (jour: string) =>
  new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

/** Opens « Signaler un problème » as the window for opinions and ideas. */
export const ouvrirAvis = () => {
  mesurer('avis_ouvert');
  signalerProbleme({ type: 'idee', avis: true });
};

export function BoutonAvis({ className }: { className: string }) {
  return (
    <button
      type='button'
      aria-label='Votre avis, vos idées'
      title='Votre avis, vos idées'
      onClick={ouvrirAvis}
      className={className}
    >
      <IconAvis aria-hidden='true' className='h-[22px] w-[22px]' />
    </button>
  );
}

export function BoutonAnnonces({ className }: { className: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [point, setPoint] = useState(false);
  const routeur = useRouter();

  useEffect(() => {
    const relire = () => setPoint(annoncesNonLues());
    relire();
    window.addEventListener(ANNONCES_LUES, relire);
    return () => window.removeEventListener(ANNONCES_LUES, relire);
  }, []);

  const ouvrir = () => {
    setOuvert(true);
    mesurer('annonces_vues');
    marquerAnnoncesLues();
  };

  return (
    <>
      <button
        type='button'
        aria-label={point ? 'Nouvelles de Lis et Lead (nouveau)' : 'Nouvelles de Lis et Lead'}
        title='Nouvelles'
        onClick={ouvrir}
        className={`${className} relative`}
      >
        <IconNouvelles aria-hidden='true' className='h-[22px] w-[22px]' />
        {point && (
          <span
            aria-hidden='true'
            className='absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-[#e5484d] ring-2 ring-[#f3ecdd]'
          />
        )}
      </button>
      {ouvert &&
        createPortal(
          <div
            className='lel-annonces'
            role='dialog'
            aria-modal='true'
            aria-labelledby='lel-annonces-titre'
          >
            <style>{STYLES}</style>
            <button
              type='button'
              className='lel-annonces__fond'
              aria-label='Fermer'
              onClick={() => setOuvert(false)}
            />
            <div className='lel-annonces__carte'>
              <button
                type='button'
                className='lel-annonces__croix'
                aria-label='Fermer'
                onClick={() => setOuvert(false)}
              >
                ×
              </button>
              <h2 id='lel-annonces-titre' className='lel-annonces__titre'>
                Les nouvelles de Lis et Lead
              </h2>
              <ul className='lel-annonces__liste'>
                {annoncesDuJour().map((a) => (
                  <li key={a.id} className='lel-annonces__une'>
                    <p className='lel-annonces__date'>{date(a.le)}</p>
                    <p className='lel-annonces__nom'>{a.titre}</p>
                    <p className='lel-annonces__texte'>{a.texte}</p>
                    {a.lien && (
                      <a
                        className='lel-annonces__lien'
                        href={a.lien.href}
                        onClick={(e) => {
                          // A page of our own opens here: in the app too, not in a browser.
                          const page = a.lien!.href.split('https://lisetlead.com')[1];
                          if (!page) return;
                          e.preventDefault();
                          setOuvert(false);
                          routeur.push(page);
                        }}
                      >
                        {a.lien.texte}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
              <button
                type='button'
                className='lel-annonces__avis'
                onClick={() => {
                  setOuvert(false);
                  ouvrirAvis();
                }}
              >
                <IconAvis aria-hidden='true' className='h-5 w-5' />
                Une idée, un souci ? Écrivez-nous
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

const STYLES = `
.lel-annonces { position: fixed; inset: 0; z-index: 60; display: flex; align-items: flex-end; justify-content: center; }
@media (min-width: 640px) { .lel-annonces { align-items: center; } }
.lel-annonces__fond { position: absolute; inset: 0; border: 0; background: rgba(6, 10, 20, 0.5);
  -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
.lel-annonces__carte { position: relative; width: 100%; max-width: 26rem; max-height: 85vh; overflow-y: auto;
  padding: 1.6rem 1.4rem calc(1.25rem + env(safe-area-inset-bottom)); border-radius: 2rem 2rem 0 0;
  background: linear-gradient(180deg, #223b78 0%, #101728 58%); color: #f3ecdd;
  box-shadow: 0 -18px 48px -16px rgba(3, 6, 13, 0.5); animation: lel-annonces-monte 0.35s cubic-bezier(0.2, 0.9, 0.25, 1) both; }
@media (min-width: 640px) { .lel-annonces__carte { border-radius: 1.75rem; padding-bottom: 1.5rem; } }
.lel-annonces__croix { position: absolute; top: 0.75rem; right: 0.9rem; width: 2.25rem; height: 2.25rem;
  border-radius: 999px; font-size: 1.6rem; line-height: 1; color: #f3ecdd; opacity: 0.7; background: rgba(243, 236, 221, 0.08); }
.lel-annonces__titre { font-family: 'Bricolage Grotesque Variable', 'DM Sans Variable', sans-serif;
  font-size: 1.35rem; font-weight: 800; color: #f3d48d; padding-right: 2.5rem; }
.lel-annonces__liste { margin-top: 1rem; display: flex; flex-direction: column; gap: 0.75rem; }
.lel-annonces__une { padding: 0.9rem 1rem; border-radius: 1.1rem; background: rgba(243, 236, 221, 0.06);
  border: 1px solid rgba(232, 192, 106, 0.3); }
.lel-annonces__date { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #e8c06a; }
.lel-annonces__nom { margin-top: 0.2rem; font-size: 1rem; font-weight: 700; color: #fff; }
.lel-annonces__texte { margin-top: 0.25rem; font-size: 0.92rem; line-height: 1.45; opacity: 0.88; }
.lel-annonces__lien { display: inline-block; margin-top: 0.5rem; font-size: 0.9rem; font-weight: 700; color: #f3d48d;
  text-decoration: underline; text-underline-offset: 3px; }
.lel-annonces__avis { margin-top: 1.1rem; width: 100%; min-height: 3rem; display: flex; align-items: center;
  justify-content: center; gap: 0.5rem; border-radius: 999px; background: #e8c06a; color: #101728; font-weight: 700; }
@keyframes lel-annonces-monte { from { transform: translateY(40px); opacity: 0; } to { transform: none; opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .lel-annonces__carte { animation: none; } }
`;
