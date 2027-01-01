'use client';

import { useEffect, useRef, useState } from 'react';

// How many take part, for everybody to see (owner's ask, 1 Jan 2027: « que tout le
// monde voit le nombre de participants qui augmente au fur et à mesure »). The real
// number, never another: it climbs when the page opens, then each time somebody joins.

const STYLES = `
.cp { display: inline-flex; align-items: center; gap: 9px; }
.cp__point { position: relative; width: 9px; height: 9px; border-radius: 99px; background: #7fdca4; }
.cp__point::after { content: ''; position: absolute; inset: 0; border-radius: inherit; background: inherit; animation: cp-onde 2.4s ease-out infinite; }
.cp__n { font-size: 30px; font-weight: 800; line-height: 1; letter-spacing: -.02em; color: #e8c06a; font-variant-numeric: tabular-nums; }
.cp__n--plus { animation: cp-plus .7s cubic-bezier(.2,.9,.25,1); }
@keyframes cp-onde { from { opacity: .7; transform: none; } 70%, to { opacity: 0; transform: scale(2.8); } }
@keyframes cp-plus { 35% { transform: scale(1.35) translateY(-3px); } }
@media (min-width: 640px) { .cp__n { font-size: 38px; } }
@media (prefers-reduced-motion: reduce) { .cp__point::after, .cp__n--plus { animation: none; } }
`;

const DUREE_MS = 900;

export default function Compteur({ nombre }: { nombre: number }) {
  const [montre, setMontre] = useState(0);
  const avant = useRef(0);

  useEffect(() => {
    const depart = avant.current;
    avant.current = nombre;
    if (
      depart === nombre ||
      document.hidden ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setMontre(nombre);
      return;
    }
    const debut = performance.now();
    let image = 0;
    const avancer = (t: number) => {
      const part = Math.min(1, Math.max(0, (t - debut) / DUREE_MS));
      setMontre(Math.round(depart + (nombre - depart) * (1 - (1 - part) ** 3)));
      if (part < 1) image = requestAnimationFrame(avancer);
    };
    image = requestAnimationFrame(avancer);
    return () => {
      cancelAnimationFrame(image);
      setMontre(nombre);
    };
  }, [nombre]);

  if (nombre < 1) return null;
  const mot = nombre > 1 ? 'participants' : 'participant';
  return (
    <span className='cp'>
      <style>{STYLES}</style>
      <span className='cp__point' aria-hidden='true' />
      {/* Read once, at its value, and not at every step of the climb. */}
      <span className='sr-only' role='status'>
        {nombre} {mot}
      </span>
      <span key={nombre} className='cp__n cp__n--plus font-display' aria-hidden='true'>
        {montre}
      </span>
      <span className='text-base font-semibold sm:text-lg' aria-hidden='true'>
        {mot}
      </span>
    </span>
  );
}
