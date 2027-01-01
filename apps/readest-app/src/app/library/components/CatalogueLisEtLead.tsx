'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PiLockSimpleDuotone } from 'react-icons/pi';
import { IconPlus } from '@/components/icons/lisetlead';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useLibraryStore } from '@/store/libraryStore';
import { CATALOGUE } from '@/libs/ouiread/catalogue';
import {
  livresAchetes,
  pageDeverrouillage,
  statutLecteur,
  telechargerLivre,
  type StatutLecteur,
} from '@/libs/ouiread/catalogueClient';
import { eventDispatcher } from '@/utils/event';
import { mesurer } from '@/utils/mesure';
import { offrirPlus } from '@/utils/offrePlus';
import { navigateToReader } from '@/utils/nav';

// Under the reader's books: the Lis et Lead library (libs/ouiread/catalogue.ts),
// classics of personal development translated into French, for Plus readers.
// Everyone sees the covers; a Plus reader adds a book in one touch and it opens;
// the others are taken to the sign-up, then to the Plus offer (28 Nov 2026). A
// book a free reader bought on its own opens like a Plus one (30 Nov 2026).
const CatalogueLisEtLead = () => {
  const router = useAppRouter();
  const library = useLibraryStore((state) => state.library);
  const [statut, setStatut] = useState<StatutLecteur | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [achetes, setAchetes] = useState<Set<string>>(new Set());
  const compte = useRef(false);

  useEffect(() => {
    statutLecteur().then((s) => {
      setStatut(s);
      if (s === 'gratuit') void livresAchetes().then(setAchetes);
    });
  }, []);

  const restants = useMemo(() => {
    const presents = new Set(library.filter((b) => !b.deletedAt).map((b) => b.hash));
    return CATALOGUE.filter((l) => !presents.has(l.hash));
  }, [library]);

  useEffect(() => {
    if (restants.length === 0 || compte.current) return;
    compte.current = true;
    mesurer('catalogue_vu');
  }, [restants.length]);

  if (restants.length === 0) return null;
  const plus = statut === 'plus';

  const ouvrir = async (id: string, hash: string) => {
    if (enCours) return;
    const actuel = statut ?? (await statutLecteur());
    if (actuel !== 'plus' && !achetes.has(id)) {
      mesurer('catalogue_verrou');
      // A free reader gets the Plus window on the spot (29 Nov 2026); a visitor
      // without an account still goes to the sign-up.
      const titre = CATALOGUE.find((l) => l.id === id)?.title;
      if (actuel === 'gratuit' && offrirPlus({ raison: 'livre', livre: titre, id })) return;
      router.push(pageDeverrouillage(actuel, id));
      return;
    }
    setEnCours(id);
    const resultat = await telechargerLivre(id);
    if (!resultat.ok) {
      setEnCours(null);
      if (resultat.raison === 'reseau') {
        eventDispatcher.dispatch('toast', {
          type: 'error',
          message: 'Le livre n’a pas pu être ajouté. Vérifiez votre connexion et réessayez.',
        });
      } else {
        const titre = CATALOGUE.find((l) => l.id === id)?.title;
        if (resultat.raison === 'plus' && offrirPlus({ raison: 'livre', livre: titre, id })) {
          return;
        }
        router.push(
          pageDeverrouillage(resultat.raison === 'connexion' ? 'anonyme' : 'gratuit', id),
        );
      }
      return;
    }
    await eventDispatcher.dispatch('import-book-files', {
      files: [{ file: resultat.fichier }],
      groupId: '',
    });
    mesurer('catalogue_ajoute');
    setEnCours(null);
    if (useLibraryStore.getState().library.some((b) => b.hash === hash && !b.deletedAt)) {
      navigateToReader(router, [hash]);
    }
  };

  return (
    <section aria-label='La bibliothèque Lis et Lead' className='mb-2 mt-9'>
      <div className='flex items-baseline justify-between gap-3 px-5 min-[700px]:px-10'>
        <h2 className='font-display text-base-content text-[19px] font-bold leading-tight tracking-[-0.01em]'>
          La bibliothèque Lis et Lead
        </h2>
        <a href='/bibliotheque' className='lel-accent-text shrink-0 py-2 text-[15px] font-semibold'>
          Tout voir
        </a>
      </div>
      <div className='no-scrollbar mt-1 flex gap-3.5 overflow-x-auto px-5 pb-3 pt-1 min-[700px]:px-10'>
        {restants.map((livre) => (
          <button
            key={livre.id}
            type='button'
            onClick={() => ouvrir(livre.id, livre.hash)}
            disabled={!!enCours}
            aria-label={`${livre.title}, ${livre.author}`}
            className='w-24 shrink-0 disabled:opacity-60 min-[700px]:w-[140px]'
          >
            <span className='relative block'>
              <img
                src={livre.cover}
                alt=''
                width={300}
                height={480}
                loading='lazy'
                className='not-eink:shadow-[0_10px_18px_-10px_rgba(3,6,13,0.55)] aspect-[5/8] w-full rounded-[4px_9px_9px_4px] object-cover'
              />
              <span className='absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-[#e8c06a]'>
                {enCours === livre.id ? (
                  <span className='loading loading-spinner h-4 w-4' role='status' />
                ) : plus || achetes.has(livre.id) ? (
                  <IconPlus size={14} aria-hidden='true' />
                ) : (
                  <PiLockSimpleDuotone size={15} aria-hidden='true' />
                )}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};

export default CatalogueLisEtLead;
