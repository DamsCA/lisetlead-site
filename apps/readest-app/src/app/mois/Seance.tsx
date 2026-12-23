import clsx from 'clsx';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LuPause, LuPlay, LuRotateCcw, LuRotateCw } from 'react-icons/lu';
import { CATALOGUE } from '@/libs/ouiread/catalogue';
import { MOIS, NB_SEANCES, seance, VOIX_MOIS, type VoixMois } from '@/libs/ouiread/mois/mois';
import type { Unite } from '@/libs/ouiread/mois/texte';
import { ourApiUrl } from '@/services/environment';
import { EcranVerrouille } from '@/services/mois/ecranVerrouille';
import { type Instant, LecteurSeance } from '@/services/mois/lecteurSeance';
import { type RaisonTexte, TexteAbsent, unitesDe } from '@/services/mois/texteDuMois';
import { chargerMorceau, type Panne, preparerSeance } from '@/services/mois/voixSeance';
import { getAccessToken } from '@/utils/access';
import { changerMois, lireMois } from '@/utils/moisAppli';
import { noterLecture } from '@/utils/rappelAppli';
import { Retour, useMarges, useRetour } from './pieces';

// A session: the book's text, lit sentence by sentence while the voice reads it.
// One tap on a sentence reads from there.

const SAUT_S = 15;
const VITESSES = [1, 1.25, 1.5, 0.85];
/** The page follows the voice again this long after the reader scrolled. */
const DEFILEMENT_LIBRE_MS = 6000;
/** Where the voice stands is kept this often. */
const REPERE_MS = 5000;

const temps = (s: number) => {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

const PANNES: Record<
  Panne | RaisonTexte,
  { texte: string; bouton: string; suite: 'encore' | 'compte' | 'offre' }
> = {
  reseau: {
    texte: 'Pas de connexion pour l’instant. Votre séance reprendra là où elle s’est arrêtée.',
    bouton: 'Réessayer',
    suite: 'encore',
  },
  occupe: {
    texte: 'La voix est très demandée en ce moment. Réessayez dans une minute.',
    bouton: 'Réessayer',
    suite: 'encore',
  },
  quota: {
    texte: 'Votre voix premium est épuisée pour ce mois-ci. Le texte reste là, à lire.',
    bouton: 'Réessayer',
    suite: 'encore',
  },
  livre: {
    texte: 'Cette séance demande la dernière version de l’application.',
    bouton: 'Réessayer',
    suite: 'encore',
  },
  compte: {
    texte: 'Connectez-vous pour écouter cette séance.',
    bouton: 'Se connecter',
    suite: 'compte',
  },
  plus: {
    texte: 'Cette séance fait partie de Lis et Lead Plus.',
    bouton: 'Voir l’offre',
    suite: 'offre',
  },
};

const Texte = memo(function Texte({
  unites,
  phrase,
  onPhrase,
}: {
  unites: Unite[];
  phrase: number;
  onPhrase: (i: number) => void;
}) {
  // Sentences put back into their paragraphs.
  const blocs = useMemo(() => {
    const sortie: Array<{ titre: boolean; phrases: Array<{ i: number; texte: string }> }> = [];
    let i = 0;
    let dernier = -1;
    for (const u of unites) {
      for (const p of u.phrases) {
        if (p.bloc !== dernier) sortie.push({ titre: p.titre, phrases: [] });
        dernier = p.bloc;
        sortie[sortie.length - 1]!.phrases.push({ i: i++, texte: p.texte });
      }
    }
    return sortie;
  }, [unites]);

  return (
    <>
      {blocs.map(({ titre, phrases }) => {
        const Balise = titre ? 'h2' : 'p';
        return (
          <Balise
            key={phrases[0]!.i}
            className={
              titre
                ? 'font-display mb-4 mt-9 text-[1.45rem] font-bold leading-tight first:mt-2'
                : 'mb-5 text-[1.16rem] leading-[1.7]'
            }
          >
            {phrases.map(({ i, texte }) => (
              <span
                key={i}
                data-phrase={i}
                onClick={() => onPhrase(i)}
                className={clsx(
                  'rounded-md decoration-clone transition-[color,background-color,box-shadow] duration-200',
                  // One solid colour: a see-through one shows a line where two rows meet.
                  i === phrase
                    ? 'bg-[#2e303b] text-[#fff6e2] shadow-[0_0_0_4px_#2e303b]'
                    : 'text-[#f3ecdd]/70',
                )}
              >
                {texte}{' '}
              </span>
            ))}
          </Balise>
        );
      })}
    </>
  );
});

const envoyerMinute = async (livre: string) => {
  try {
    const token = await getAccessToken();
    if (!token) return;
    const r = await fetch(ourApiUrl('/api/defi/minute'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ livre, mode: 'ecoute' }),
    });
    const d = (await r.json().catch(() => null)) as { minutes?: number } | null;
    void noterLecture(Number(d?.minutes ?? 0));
  } catch {
    // The minute is lost, never the listening.
  }
};

export const Seance: React.FC<{
  jour: number;
  onQuitter: (ecoulees: number) => void;
  onFini: () => void;
  onCompte: () => void;
  onOffre: () => void;
}> = ({ jour, onQuitter, onFini, onCompte, onOffre }) => {
  const s = seance(jour)!;
  const depart = useRef(lireMois());
  const [voix, setVoix] = useState<VoixMois>(depart.current?.voix ?? 'claire');
  const [vitesse, setVitesse] = useState(depart.current?.vitesse ?? 1);
  const [unites, setUnites] = useState<Unite[] | null>(null);
  const [absent, setAbsent] = useState<RaisonTexte | null>(null);
  const [essai, setEssai] = useState(0);
  const [instant, setInstant] = useState<Instant | null>(null);

  const lecteur = useRef<LecteurSeance | null>(null);
  const verrou = useRef<EcranVerrouille | null>(null);
  /** Where to start: the kept place, then the sentence being read when the voice changes. */
  const reprise = useRef<{ unite: number; s: number } | { phrase: number }>(
    depart.current?.reprise?.jour === jour
      ? { unite: depart.current.reprise.unite, s: depart.current.reprise.s }
      : { unite: 0, s: 0 },
  );
  const ecoulees = useRef(0);
  const fini = useRef(onFini);
  fini.current = onFini;
  const vitesseDite = useRef(vitesse);
  vitesseDite.current = vitesse;

  // ---------- The text ----------
  // `essai` asks again.
  useEffect(() => {
    let annule = false;
    setAbsent(null);
    unitesDe(jour)
      .then((u) => !annule && setUnites(u))
      .catch((e) => !annule && setAbsent(e instanceof TexteAbsent ? e.raison : 'reseau'));
    return () => {
      annule = true;
    };
  }, [jour, essai]);

  // ---------- The voice ----------
  useEffect(() => {
    if (!unites) return;
    const abandon = new AbortController();
    const hash = CATALOGUE.find((l) => l.id === MOIS.livre)?.hash ?? '';
    let avant: Instant | null = null;
    let minute = 0;
    let gardee = 0;

    const garder = (i: Instant) => {
      gardee = Date.now();
      verrou.current?.dire(i.phase === 'lecture', i.ecoule, i.total, vitesseDite.current);
      changerMois((e) =>
        // Heard again: the month's own place does not move.
        e.faits[jour] ? e : { ...e, reprise: { jour, unite: i.unite, s: i.s } },
      );
    };

    const surInstant = (i: Instant) => {
      if (i.phase === 'lecture' && avant?.phase === 'lecture') {
        const entendu = i.ecoule - avant.ecoule;
        // A jump is not listening.
        if (entendu > 0 && entendu < 6) {
          ecoulees.current += entendu;
          minute += entendu / vitesseDite.current;
          if (minute >= 60) {
            minute = 0;
            void envoyerMinute(hash);
          }
        }
      }
      const change = avant?.phase !== i.phase;
      avant = i;
      setInstant(i);
      if (i.phase === 'fin') {
        void verrou.current?.fermer();
        fini.current();
      } else if (i.phase === 'panne') {
        // The voice did not come: the locked screen offers to try again, and the phone may sleep.
        verrou.current?.dire(false, i.ecoule, i.total, vitesseDite.current);
      } else if (
        (change && (i.phase === 'pause' || i.phase === 'lecture')) ||
        (i.phase === 'lecture' && Date.now() - gardee > REPERE_MS)
      ) {
        garder(i);
      }
    };

    const l = new LecteurSeance(
      unites,
      (i) => chargerMorceau(jour, voix, unites[i]!, i, abandon.signal),
      surInstant,
    );
    l.vitesse = vitesseDite.current;
    lecteur.current = l;
    verrou.current ??= new EcranVerrouille(
      {
        title: `Séance ${jour} : ${s.titre}`,
        artist: 'Lis et Lead',
        album: MOIS.titre,
        artwork: `/mois/${MOIS.id}/couverture.jpg`,
      },
      {
        jouer: () => lecteur.current?.jouer(),
        pause: () => lecteur.current?.pause(),
        reculer: () => lecteur.current?.decaler(-SAUT_S),
        avancer: () => lecteur.current?.decaler(SAUT_S),
      },
    );
    const d = reprise.current;
    void verrou.current.ouvrir().then(() => {
      if (abandon.signal.aborted) return;
      if ('phrase' in d) l.allerPhrase(d.phrase);
      else {
        l.jouer();
        void l.aller(d.unite, d.s);
      }
    });
    void preparerSeance(
      jour,
      voix,
      unites,
      abandon.signal,
      (i, duree) => l.noterDuree(i, duree),
      'unite' in d ? d.unite : 0,
    );
    return () => {
      reprise.current = { phrase: l.instant.phrase };
      abandon.abort();
      l.detruire();
      if (lecteur.current === l) lecteur.current = null;
    };
  }, [unites, voix, jour, s.titre]);

  useEffect(
    () => () => {
      void verrou.current?.fermer();
      verrou.current = null;
    },
    [],
  );

  // ---------- The page follows the voice ----------
  const page = useRef<HTMLDivElement>(null);
  const touchee = useRef(0);
  const premiere = useRef(true);
  const phrase = instant?.phrase ?? -1;
  useEffect(() => {
    if (!unites || phrase < 0) return;
    if (!premiere.current && Date.now() - touchee.current < DEFILEMENT_LIBRE_MS) return;
    const cadre = page.current;
    const el = cadre?.querySelector<HTMLElement>(`[data-phrase="${phrase}"]`);
    if (!cadre || !el) return;
    const haut = el.getBoundingClientRect().top - cadre.getBoundingClientRect().top;
    cadre.scrollTo({
      top: Math.max(0, cadre.scrollTop + haut - cadre.clientHeight * 0.3),
      behavior: premiere.current ? 'auto' : 'smooth',
    });
    premiere.current = false;
  }, [phrase, unites]);

  const surPhrase = useCallback((i: number) => {
    touchee.current = 0;
    lecteur.current?.allerPhrase(i);
  }, []);

  const quitter = () => {
    lecteur.current?.pause();
    onQuitter(ecoulees.current);
  };
  useRetour(quitter);

  const changerVitesse = () => {
    const v = VITESSES[(VITESSES.indexOf(vitesse) + 1) % VITESSES.length]!;
    setVitesse(v);
    if (lecteur.current) lecteur.current.vitesse = v;
    changerMois((e) => ({ ...e, vitesse: v }));
  };
  const changerVoix = () => {
    const v: VoixMois = voix === 'claire' ? 'mathieu' : 'claire';
    setVoix(v);
    changerMois((e) => ({ ...e, voix: v }));
  };

  const probleme = absent ?? (instant?.phase === 'panne' ? (instant.panne ?? 'reseau') : null);
  const panne = probleme && PANNES[probleme];
  const reparer = () => {
    if (!panne) return;
    if (panne.suite === 'compte') onCompte();
    else if (panne.suite === 'offre') onOffre();
    else if (absent) setEssai((n) => n + 1);
    else lecteur.current?.jouer();
  };

  const lit = !!instant && (instant.phase === 'lecture' || instant.phase === 'charge');
  const charge = !probleme && (!instant || instant.phase === 'charge');
  const total = instant?.total ?? s.minutes * 60;
  const ecoule = instant?.ecoule ?? 0;
  const part = total ? Math.min(100, (ecoule / total) * 100) : 0;
  const { top, right, bottom, left } = useMarges();

  return (
    <main
      className='fixed inset-0 flex select-none flex-col overflow-hidden bg-[#0b1120] bg-[radial-gradient(120%_62%_at_50%_-8%,#24325d_0%,#131c36_46%,#0b1120_100%)] text-[#f3ecdd] antialiased'
      style={{ paddingTop: top, paddingLeft: left, paddingRight: right }}
    >
      <header className='mx-auto flex w-full max-w-xl items-center gap-2 px-6 py-1.5'>
        <Retour onClick={quitter} label='Quitter la séance' />
        <div className='min-w-0 flex-1'>
          <p className='text-[13px] font-semibold text-[#e8c06a]'>
            Séance {jour} sur {NB_SEANCES}
          </p>
          <h1 className='truncate text-[15px] font-semibold'>{s.titre}</h1>
        </div>
      </header>

      <div
        ref={page}
        className='min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent,#000_28px,#000_calc(100%-56px),transparent)]'
        onPointerDown={() => {
          touchee.current = Date.now();
        }}
        onWheel={() => {
          touchee.current = Date.now();
        }}
      >
        <div className='mx-auto w-full max-w-xl px-6 pb-16 pt-6'>
          {unites ? (
            <>
              <Texte unites={unites} phrase={phrase} onPhrase={surPhrase} />
              <button
                type='button'
                onClick={onFini}
                className='mt-6 min-h-12 w-full rounded-full text-[15px] font-semibold text-[#f3d48d] shadow-[inset_0_0_0_1.5px_rgba(232,192,106,0.55)]'
              >
                J’ai lu la séance
              </button>
            </>
          ) : (
            !probleme && (
              <div aria-hidden className='flex animate-pulse flex-col gap-4 pt-2'>
                {[70, 100, 94, 98, 60, 100, 90].map((l, i) => (
                  <span
                    key={i}
                    className='h-4 rounded-full bg-white/10'
                    style={{ width: `${l}%` }}
                  />
                ))}
              </div>
            )
          )}
        </div>
      </div>

      <footer
        className='mx-auto w-full max-w-xl px-6 pt-2'
        style={{ paddingBottom: Math.max(bottom, 8) + 10 }}
      >
        {panne && (
          <div
            role='alert'
            className='mb-3 flex items-center gap-4 rounded-2xl bg-white/[0.09] py-3 pe-3 ps-4'
          >
            <p className='flex-1 text-[15px] leading-snug'>{panne.texte}</p>
            <button
              type='button'
              onClick={reparer}
              className='min-h-11 shrink-0 rounded-full bg-[#e8c06a] px-4 text-sm font-bold text-[#101728]'
            >
              {panne.bouton}
            </button>
          </div>
        )}
        <input
          type='range'
          min={0}
          max={Math.max(1, Math.round(total))}
          value={Math.round(ecoule)}
          onChange={(e) => lecteur.current?.allerSeconde(Number(e.target.value))}
          disabled={!unites}
          aria-label='Position dans la séance'
          aria-valuetext={`${temps(ecoule)} sur ${temps(total)}`}
          className='lel-barre'
          style={{ '--part': `${part}%` } as React.CSSProperties}
        />
        <div className='mt-1 flex justify-between text-[13px] tabular-nums text-[#f3ecdd]/70'>
          <span>{temps(ecoule)}</span>
          <span>-{temps(total - ecoule)}</span>
        </div>
        <div className='mt-1 flex items-center justify-between'>
          <button
            type='button'
            onClick={changerVitesse}
            aria-label={`Vitesse : ${String(vitesse).replace('.', ',')}`}
            className='flex h-12 min-w-0 flex-1 items-center text-[15px] font-bold tabular-nums text-[#f3ecdd]/85'
          >
            {String(vitesse).replace('.', ',')}×
          </button>
          <div className='flex shrink-0 items-center gap-2'>
            <button
              type='button'
              onClick={() => lecteur.current?.decaler(-SAUT_S)}
              aria-label={`Reculer de ${SAUT_S} secondes`}
              className='relative flex h-14 w-14 items-center justify-center rounded-full active:bg-white/10'
            >
              <LuRotateCcw aria-hidden className='h-8 w-8' strokeWidth={1.6} />
              <span aria-hidden className='absolute pt-px text-[10px] font-bold'>
                {SAUT_S}
              </span>
            </button>
            <button
              type='button'
              onClick={() => lecteur.current?.basculer()}
              disabled={!unites}
              aria-label={lit ? 'Pause' : 'Écouter'}
              className='relative flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full bg-[#e8c06a] text-[#101728] shadow-[0_16px_36px_-14px_rgba(232,192,106,0.9)] transition-transform active:scale-95 disabled:opacity-60'
            >
              {charge && (
                <span
                  aria-hidden
                  className='absolute -inset-1.5 animate-spin rounded-full border-[3px] border-transparent border-t-[#e8c06a]'
                />
              )}
              {lit ? (
                <LuPause aria-hidden className='h-8 w-8' fill='currentColor' strokeWidth={0} />
              ) : (
                <LuPlay
                  aria-hidden
                  className='ml-1 h-8 w-8'
                  fill='currentColor'
                  strokeLinejoin='round'
                />
              )}
            </button>
            <button
              type='button'
              onClick={() => lecteur.current?.decaler(SAUT_S)}
              aria-label={`Avancer de ${SAUT_S} secondes`}
              className='relative flex h-14 w-14 items-center justify-center rounded-full active:bg-white/10'
            >
              <LuRotateCw aria-hidden className='h-8 w-8' strokeWidth={1.6} />
              <span aria-hidden className='absolute pt-px text-[10px] font-bold'>
                {SAUT_S}
              </span>
            </button>
          </div>
          <button
            type='button'
            onClick={changerVoix}
            disabled={!unites}
            aria-label={`Voix : ${VOIX_MOIS[voix].nom}. Changer de voix`}
            className='flex h-12 min-w-0 flex-1 items-center justify-end text-[15px] font-bold text-[#f3ecdd]/85'
          >
            {VOIX_MOIS[voix].nom}
          </button>
        </div>
      </footer>
      <style>{BARRE}</style>
    </main>
  );
};

const BARRE = `
.lel-barre {
  -webkit-appearance: none; appearance: none; display: block; width: 100%; height: 28px;
  margin: 0; background: transparent; cursor: pointer;
}
.lel-barre::-webkit-slider-runnable-track {
  height: 5px; border-radius: 99px;
  background: linear-gradient(to right, #e8c06a var(--part), rgba(243,236,221,.2) var(--part));
}
.lel-barre::-moz-range-track {
  height: 5px; border-radius: 99px;
  background: linear-gradient(to right, #e8c06a var(--part), rgba(243,236,221,.2) var(--part));
}
.lel-barre::-webkit-slider-thumb {
  -webkit-appearance: none; width: 17px; height: 17px; margin-top: -6px; border-radius: 50%;
  background: #f3d48d; box-shadow: 0 2px 8px rgba(0,0,0,.45);
}
.lel-barre::-moz-range-thumb {
  width: 17px; height: 17px; border: 0; border-radius: 50%; background: #f3d48d;
}
.lel-barre:focus-visible { outline: 2px solid #e8c06a; outline-offset: 2px; border-radius: 8px; }
`;
