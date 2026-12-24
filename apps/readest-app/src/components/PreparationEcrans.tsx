'use client';

import { useEffect, useState } from 'react';

/** Before anything shows, so that a quick answer goes unnoticed. */
const DISCRETION_MS = 600;

/** The very first opening, while newer screens are looked for (hooks/useEcrans.ts). */
export default function PreparationEcrans() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const minuterie = setTimeout(() => setVisible(true), DISCRETION_MS);
    return () => clearTimeout(minuterie);
  }, []);

  return (
    <div
      className='flex h-screen flex-col items-center justify-center gap-5 transition-opacity duration-500'
      style={{ opacity: visible ? 1 : 0 }}
      role='status'
    >
      <img src='/icon-192.png' alt='' width={88} height={88} className='rounded-3xl' />
      <span className='text-base-content/70 text-sm'>Un instant…</span>
    </div>
  );
}
