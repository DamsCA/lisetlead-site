'use client';

import clsx from 'clsx';
import {
  type CSSProperties,
  type PointerEvent as Pointeur,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  IconBooksRead,
  IconClose,
  IconCrown,
  IconDaysRead,
  IconFlame,
  IconNext,
  IconPrevious,
  IconReadingTime,
} from '@/components/icons/lisetlead';
import { useEnv } from '@/context/EnvContext';
import { ourApiUrl } from '@/services/environment';
import { useDeviceControlStore } from '@/store/deviceStore';
import { useThemeStore } from '@/store/themeStore';
import { setSystemUIVisibility } from '@/utils/bridge';
import { eventDispatcher } from '@/utils/event';
import { mesurer } from '@/utils/mesure';
import { enDate } from '@/libs/ouiread/defi';
import { type Bilan, duMois, type Lecteur, marquerBilan } from './bilan';
import { STYLES } from './bilanStyles';
import { CartePlus } from './CartePlus';
import { duree, FEU, MEDAILLES, milliers, nom, pluriel, teinte } from './lecteurs';

// The results of a round of the reading challenge, told like a story (owner's ask,
// 31 Dec 2026: « il faudrait mettre comme une story dans l'application pour montrer
// qu'il y a le premier, le deuxième et le troisième… l'écran de félicitations, c'est
// par rapport à leur performance »). One idea per screen: the month, the third, the
// second, the first, the podium and the books, the reader's own month day by day, the
// month of Plus and the book they won, the next month. A tap on the right goes on, on the left goes back, a
// finger held down stops it, a slide down or the cross closes it. The words come from
// the server (libs/ouiread/bilanDefi.ts).

const E = '\u00a0';
const enPoints = (n: number) => `${milliers(n)}${E}point${n > 1 ? 's' : ''}`;
const MASCOTTE = '/tutoriel/marque-page';
/** Letters of the longest word: a long name shrinks on a small phone instead of being cut. */
const plusLongMot = (t: string) => Math.max(...t.split(/\s+/).map((m) => m.length));
const style = (valeurs: Record<string, string | number>) => valeurs as CSSProperties;

type Ecran = {
  id: string;
  /** What a screen reader says of the screen. */
  titre: string;
  /** Milliseconds before the next one; 0: the story waits for the reader. */
  duree: number;
  ton?: string;
  classe: string;
  contenu: ReactNode;
  bouton?: { texte: string; action: () => void };
};

const Portrait = ({
  lecteur,
  cote,
  anneau,
  couronne = false,
  rang,
}: {
  lecteur: Pick<Lecteur, 'pseudo' | 'avatar'>;
  cote: string;
  anneau?: string;
  couronne?: boolean;
  /** On a medal at the foot of the portrait. */
  rang?: number;
}) => {
  const [perdue, setPerdue] = useState(false);
  return (
    <span
      className='lb-portrait'
      style={style({ '--cote': cote, ...(anneau ? { '--anneau': anneau } : {}) })}
    >
      {couronne && (
        <span className='lb-portrait__couronne'>
          <IconCrown size={44} aria-hidden='true' />
        </span>
      )}
      {lecteur.avatar && !perdue ? (
        <img
          className='lb-portrait__rond'
          src={ourApiUrl(lecteur.avatar)}
          alt=''
          draggable={false}
          onError={() => setPerdue(true)}
        />
      ) : (
        <span
          aria-hidden='true'
          className='lb-portrait__rond'
          style={{ background: teinte(nom(lecteur)) }}
        >
          {nom(lecteur).slice(0, 1).toUpperCase()}
        </span>
      )}
      {rang && (
        <span className='lb-portrait__medaille' aria-hidden='true'>
          {rang}
        </span>
      )}
    </span>
  );
};

/** A number that climbs to its value; at once for a reader who wants no motion. */
const Compteur = ({ valeur, ecrit }: { valeur: number; ecrit: (n: number) => string }) => {
  const [n, setN] = useState(valeur);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let image = 0;
    const debut = window.performance.now();
    const avancer = (t: number) => {
      const part = Math.min(1, Math.max(0, (t - debut - 250) / 1000));
      setN(Math.round(valeur * (1 - (1 - part) ** 3)));
      if (part < 1) image = requestAnimationFrame(avancer);
    };
    image = requestAnimationFrame(avancer);
    return () => {
      cancelAnimationFrame(image);
      setN(valeur);
    };
  }, [valeur]);
  return <>{ecrit(n)}</>;
};

const PLACES = ['Première place', 'Deuxième place', 'Troisième place'];

const Place = ({ lecteur, jours }: { lecteur: Bilan['podium'][number]; jours: number }) => {
  const { rang, serie, joursLus } = lecteur;
  const dAffilee = serie >= 3 && serie === joursLus;
  const faits = [
    { Icone: IconReadingTime, valeur: duree(lecteur.minutes), legende: 'de lecture' },
    {
      Icone: dAffilee ? IconFlame : IconDaysRead,
      couleur: dAffilee ? FEU : undefined,
      valeur: pluriel(joursLus, 'jour'),
      legende: dAffilee ? `d’affilée, sur ${jours}` : `à 15${E}min ou plus, sur${E}${jours}`,
    },
    {
      Icone: IconBooksRead,
      valeur: pluriel(lecteur.livres, 'livre'),
      legende: lecteur.livres > 1 ? 'terminés' : 'terminé',
    },
  ];
  const long = nom(lecteur).length > 16;
  return (
    <>
      <p className='lb-sur' style={style({ '--i': 0, fontSize: 18 })}>
        {PLACES[rang - 1]}
      </p>
      <span style={style({ '--i': 1 })}>
        <Portrait
          lecteur={lecteur}
          cote={rang === 1 ? 'min(172px, 20vh)' : 'min(156px, 18.5vh)'}
          couronne={rang === 1}
          rang={rang}
        />
      </span>
      <h2 className='lb-titre' style={style({ '--i': 2, ...(long ? { fontSize: '1.6rem' } : {}) })}>
        {nom(lecteur)}
      </h2>
      <p className='lb-chiffre lb-place__points' style={style({ '--i': 3 })}>
        <Compteur valeur={lecteur.points} ecrit={enPoints} />
      </p>
      <ul className='lb-faits' style={style({ '--i': 5 })}>
        {faits.map(({ Icone, couleur, valeur, legende }) => (
          <li key={legende}>
            <Icone size={24} aria-hidden='true' style={couleur ? { color: couleur } : undefined} />
            <span className='lb-chiffre'>{valeur}</span>
            <span>{legende}</span>
          </li>
        ))}
      </ul>
    </>
  );
};

const enumerer = (noms: string[]) =>
  noms.length < 2 ? (noms[0] ?? '') : `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}`;

const Podium = ({ bilan }: { bilan: Bilan }) => {
  const { podium, gagnants } = bilan;
  return (
    <>
      <ol className='lb-marches' style={style({ '--i': 0 })}>
        {[podium[1], podium[0], podium[2]].map((l) =>
          l ? (
            <li
              key={l.rang}
              className={`lb-marche lb-marche--${l.rang}`}
              style={style({ '--ton': MEDAILLES[l.rang - 1]!, '--i': 4 - l.rang })}
            >
              <Portrait
                lecteur={l}
                cote={l.rang === 1 ? 'min(84px, 11vh)' : 'min(62px, 8.4vh)'}
                couronne={l.rang === 1}
              />
              <span className='lb-marche__nom' style={style({ '--lettres': plusLongMot(nom(l)) })}>
                {nom(l)}
              </span>
              <span className='lb-marche__points'>{enPoints(l.points)}</span>
              <span className='lb-marche__bloc'>{l.rang}</span>
            </li>
          ) : (
            <li key='vide' />
          ),
        )}
      </ol>
      {gagnants.length > 0 && (
        <div className='lb-remise' style={style({ '--i': 5 })}>
          <p className='lb-remise__titre'>
            {`Un livre${gagnants.length > 1 ? ' chacun' : ''} pour ${enumerer(gagnants.map(nom))}`}
          </p>
        </div>
      )}
    </>
  );
};

const INITIALES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** The round, day by day: gold when the reader read enough, pale for less, dark for nothing. */
const Calendrier = ({ debut, minutes }: { debut: string; minutes: number[] }) => {
  const premier = new Date(`${debut}T12:00:00Z`);
  const vides = (premier.getUTCDay() + 6) % 7;
  return (
    <ol className='lb-calendrier'>
      {INITIALES.map((l, i) => (
        <li key={`l${i}`} className='lb-j' aria-hidden='true'>
          {l}
        </li>
      ))}
      {Array.from({ length: vides }, (_, i) => (
        <li key={`v${i}`} className='lb-j' aria-hidden='true' />
      ))}
      {minutes.map((m, i) => {
        const jour = new Date(premier.getTime() + i * 86_400_000).getUTCDate();
        return (
          <li key={i} className={clsx(m >= 15 ? 'lb-j--lu' : m > 0 && 'lb-j--peu')}>
            <span aria-hidden='true'>{jour}</span>
            <span className='sr-only'>{`Le ${jour}${E}: ${pluriel(m, 'minute')}`}</span>
          </li>
        );
      })}
    </ol>
  );
};

const construire = (
  bilan: Bilan,
  suite: { lire: () => void; livre: (hash: string) => void; suivant: () => void },
): Ecran[] => {
  const { moi, podium, manche, lecon, regularite } = bilan;
  const deMois = duMois(bilan);
  const jours = Math.round((Date.parse(manche.fin) - Date.parse(manche.debut)) / 86_400_000) + 1;
  const ecrans: Ecran[] = [
    {
      id: 'ouverture',
      titre: `Le défi est terminé. Le podium ${deMois}`,
      duree: 5500,
      ton: '#7f9ae0',
      classe: 'lb-ouverture',
      contenu: (
        <>
          <img
            className='lb-mascotte'
            style={style({ '--i': 0 })}
            src={`${MASCOTTE}-salut-bleu-nuit.webp`}
            alt=''
            draggable={false}
          />
          <p className='lb-sur' style={style({ '--i': 1, color: '#e8c06a' })}>
            Le défi est terminé
          </p>
          <h2 className='lb-titre' style={style({ '--i': 2 })}>
            Le podium {deMois}
          </h2>
          <ul className='lb-totaux' style={style({ '--i': 3 })}>
            <li>
              <span className='lb-chiffre'>{bilan.participants}</span>
              <span>{bilan.participants > 1 ? 'lecteurs' : 'lecteur'}</span>
            </li>
            <li>
              <span className='lb-chiffre'>{duree(bilan.minutes)}</span>
              <span>de lecture</span>
            </li>
            <li>
              <span className='lb-chiffre'>{bilan.livres}</span>
              <span>{bilan.livres > 1 ? 'livres terminés' : 'livre terminé'}</span>
            </li>
          </ul>
        </>
      ),
    },
    ...[...podium].reverse().map(
      (l): Ecran => ({
        id: `place-${l.rang}`,
        titre: `${PLACES[l.rang - 1]}${E}: ${nom(l)}`,
        duree: l.rang === 1 ? 7000 : 6000,
        ton: MEDAILLES[l.rang - 1],
        classe: clsx('lb-place', l.rang === 1 && 'lb-place--une'),
        contenu: <Place lecteur={l} jours={jours} />,
      }),
    ),
    {
      id: 'podium',
      titre: 'Le podium',
      duree: 9000,
      classe: 'lb-podium',
      contenu: <Podium bilan={bilan} />,
    },
  ];

  if (moi) {
    ecrans.push({
      id: 'vous',
      titre: moi.message.titre,
      // Long enough to read it, and the reader may hold it.
      duree: 16_000,
      classe: 'lb-vous',
      contenu: (
        <>
          <div className='lb-vous__qui' style={style({ '--i': 0 })}>
            <Portrait lecteur={moi} cote='44px' anneau='rgba(232,192,106,.9)' />
            <p>
              <b>{moi.pseudo ?? 'Vous'}</b>
              <span>
                {enPoints(moi.points)}
                {moi.rang
                  ? ` · ${moi.rang}${moi.rang === 1 ? 'er' : 'e'} sur ${bilan.participants}`
                  : ''}
              </span>
            </p>
          </div>
          <div style={style({ '--i': 1 })}>
            <div className='lb-vous__mois'>
              <Calendrier debut={manche.debut} minutes={moi.calendrier} />
              <img
                src={`${MASCOTTE}-${moi.joursLus >= 10 ? 'fier' : moi.prix ? 'complice' : moi.livres && !(moi.rang && moi.rang <= 3) ? 'fier' : 'montre'}.webp`}
                alt=''
                draggable={false}
              />
            </div>
            <p className='lb-legende'>
              <span>
                <i />
                15{E}minutes ou plus
              </span>
              <span className='lb-peu'>
                <i />
                moins de 15{E}minutes
              </span>
            </p>
          </div>
          <h2 className='lb-titre' style={style({ '--i': 2 })}>
            {moi.message.titre}
          </h2>
          <p className='lb-texte' style={style({ '--i': 3, marginTop: '-.35em' })}>
            {moi.message.texte}
          </p>
        </>
      ),
    });
    if (moi.mois) {
      ecrans.push({
        id: 'mois',
        titre: 'Votre mois de Lis et Lead Plus',
        duree: 0,
        classe: 'lb-livre',
        contenu: (
          <>
            {/* The card they saw when they signed up. */}
            <div className='lb-carte' style={style({ '--i': 0 })} aria-hidden='true'>
              <CartePlus />
            </div>
            <h2 className='lb-titre' style={style({ '--i': 1 })}>
              Votre mois de Lis et Lead Plus
            </h2>
            <p className='lb-texte' style={style({ '--i': 2 })}>
              Il est ouvert jusqu’au {enDate(moi.mois.fin).replace(' ', E)}
              {E}: toute la bibliothèque, la traduction IA et les voix premium.
            </p>
            <p className='lb-note' style={style({ '--i': 3 })}>
              Vous n’avez rien à faire. Il s’arrête tout seul.
            </p>
          </>
        ),
        bouton: { texte: 'Continuer', action: suite.suivant },
      });
    }
    if (moi.prix) {
      const { titre, auteur, livre } = moi.prix;
      ecrans.push({
        id: 'livre',
        titre: 'Votre livre',
        duree: 0,
        classe: 'lb-livre',
        contenu: (
          <>
            <div className='lb-couverture' style={style({ '--i': 0 })} aria-hidden='true'>
              <b>{titre ?? 'Un livre conseillé par Kevin Trudeau'}</b>
              <span>{auteur ?? 'Lis et Lead'}</span>
            </div>
            <h2 className='lb-titre' style={style({ '--i': 1 })}>
              Votre livre
            </h2>
            <p className='lb-texte' style={style({ '--i': 2 })}>
              {titre ? `«${E}${titre}${E}»${auteur ? `, de ${auteur}` : ''}. ` : ''}
              {livre
                ? 'Il est dans votre bibliothèque.'
                : 'Il arrive dans votre bibliothèque. Un e-mail vous préviendra.'}
            </p>
            <p className='lb-note' style={style({ '--i': 3 })}>
              Vous en préférez un autre de la liste de Kevin Trudeau{E}? Répondez à notre e-mail
              dans les 30{E}jours.
            </p>
          </>
        ),
        bouton: livre
          ? { texte: 'Ouvrir mon livre', action: () => suite.livre(livre) }
          : { texte: 'Continuer', action: suite.suivant },
      });
    }
  }

  ecrans.push({
    id: 'lecon',
    titre: lecon.titre,
    duree: 0,
    classe: 'lb-lecon',
    contenu: (
      <>
        {regularite.points > regularite.premier && (
          <ul className='lb-duel' style={style({ '--i': 0 })}>
            {[
              [`15${E}minutes chaque jour`, regularite.points, '#e8c06a'],
              ['La première place', regularite.premier, 'rgba(243,236,221,.42)'],
            ].map(([texte, points, fond]) => (
              <li key={texte}>
                <p>
                  <span>{texte}</span>
                  <span className='lb-chiffre'>{milliers(points as number)}</span>
                </p>
                <span
                  className='lb-duel__barre'
                  style={{
                    width: `${((points as number) / regularite.points) * 100}%`,
                    background: fond as string,
                  }}
                />
              </li>
            ))}
          </ul>
        )}
        <h2 className='lb-titre' style={style({ '--i': 1 })}>
          {lecon.titre}
        </h2>
        <p className='lb-texte' style={style({ '--i': 2 })}>
          {lecon.texte}
        </p>
      </>
    ),
    bouton: { texte: `Lire mes 15${E}minutes`, action: suite.lire },
  });
  return ecrans;
};

const TAP_MS = 260;

const px = (v: string) => Number.parseFloat(v) || 0;

/** How much the phone enlarges the characters (Android's own setting): 1 for no change.
 * The letters that belong to a picture (the cover, the medals, the days) are drawn
 * without it, or they would spill out of it. */
const grossissement = (racine: HTMLElement) => {
  const temoin = document.createElement('span');
  temoin.style.fontSize = '100px';
  racine.append(temoin);
  const vu = px(getComputedStyle(temoin).fontSize) / 100;
  temoin.remove();
  return vu > 0 ? vu : 1;
};

/** A screen taller than its place (a small phone, large characters) is drawn a little
 * smaller, until the whole of it shows. When that is not enough, it keeps the size the
 * reader chose and slides under the finger: true. */
const faireTenir = (corps: HTMLElement) => {
  const enfants = [...corps.children].filter((e) => !e.classList.contains('sr-only'));
  const premier = enfants[0] as HTMLElement | undefined;
  const dernier = enfants.at(-1) as HTMLElement | undefined;
  if (!premier || !dernier) return false;
  const tient = () => {
    const cadre = getComputedStyle(corps);
    const place = corps.clientHeight - px(cadre.paddingTop) - px(cadre.paddingBottom);
    const haut = premier.offsetTop - px(getComputedStyle(premier).marginTop);
    return dernier.offsetTop + dernier.offsetHeight - haut <= place + 1;
  };
  corps.classList.remove('lb__corps--long');
  for (let taille = 100; taille >= 70; taille -= 5) {
    corps.style.setProperty('zoom', taille < 100 ? String(taille / 100) : '');
    if (tient()) return false;
  }
  corps.style.setProperty('zoom', '');
  corps.classList.add('lb__corps--long');
  return true;
};

export default function BilanStory({
  bilan,
  onFermer,
  onLire,
  onLivre,
}: {
  bilan: Bilan;
  onFermer: () => void;
  /** « Lire mes 15 minutes ». */
  onLire: () => void;
  /** « Ouvrir mon livre », once the prize is in the library. */
  onLivre: (hash: string) => void;
}) {
  const [n, setN] = useState(0);
  const [pause, setPause] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  const appui = useRef<{ x: number; y: number; t: number } | null>(null);
  const total = useRef(1);
  const suivant = useCallback(() => setN((i) => Math.min(i + 1, total.current - 1)), []);
  const precedent = useCallback(() => setN((i) => Math.max(i - 1, 0)), []);

  const ecrans = useMemo(
    () => construire(bilan, { lire: onLire, livre: onLivre, suivant }),
    [bilan, onLire, onLivre, suivant],
  );
  total.current = ecrans.length;
  const ecran = ecrans[n]!;
  const dernier = n === ecrans.length - 1;
  const calme = useMemo(
    () =>
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    [],
  );
  const avance = !calme && ecran.duree > 0;

  const { id } = bilan.manche;
  useEffect(() => {
    mesurer('bilan_vu');
  }, []);
  useEffect(() => {
    if (!dernier) return;
    mesurer('bilan_fini');
    marquerBilan(id, true);
  }, [dernier, id]);

  // In the phone apps: light characters for the clock over the midnight blue, then
  // the theme's own again; and Android's back button closes the story.
  const { appService } = useEnv();
  const { safeAreaInsets, statusBarHeight, isDarkMode, systemUIAlwaysHidden } = useThemeStore();
  const android = !!appService?.isAndroidApp;
  useEffect(() => {
    if (!appService?.isMobileApp) return;
    setSystemUIVisibility({ visible: true, darkMode: true }).catch(() => {});
    return () => {
      setSystemUIVisibility({ visible: !systemUIAlwaysHidden, darkMode: isDarkMode }).catch(
        () => {},
      );
    };
  }, [appService, isDarkMode, systemUIAlwaysHidden]);
  useEffect(() => {
    if (!android) return;
    const { acquireBackKeyInterception, releaseBackKeyInterception } =
      useDeviceControlStore.getState();
    const retour = (e: CustomEvent) => {
      if (e.detail.keyName !== 'Back') return false;
      onFermer();
      return true;
    };
    acquireBackKeyInterception();
    eventDispatcher.onSync('native-key-down', retour);
    return () => {
      releaseBackKeyInterception();
      eventDispatcher.offSync('native-key-down', retour);
    };
  }, [android, onFermer]);
  // As on the pages of the site (components/BandeHaut.tsx).
  const haut = Math.max(safeAreaInsets?.top ?? 0, android ? statusBarHeight : 0);
  const bas = safeAreaInsets?.bottom ?? 0;

  const corps = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const refaire = () => {
      if (!racine.current || !corps.current) return;
      racine.current.style.setProperty('--grossi', String(grossissement(racine.current)));
      setLong(faireTenir(corps.current));
    };
    refaire();
    document.fonts?.ready.then(refaire);
    window.addEventListener('resize', refaire);
    return () => window.removeEventListener('resize', refaire);
  }, [n, ecrans, haut, bas]);

  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null;
    racine.current?.focus();
    // Another page of the browser in front: the story waits.
    const cache = () => setPause(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', cache);
    return () => {
      document.removeEventListener('visibilitychange', cache);
      avant?.focus?.();
    };
  }, []);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFermer();
      else if (e.key === 'ArrowRight') suivant();
      else if (e.key === 'ArrowLeft') precedent();
      else return;
      e.stopPropagation();
    };
    window.addEventListener('keydown', touche, true);
    return () => window.removeEventListener('keydown', touche, true);
  }, [onFermer, suivant, precedent]);

  const surBouton = (e: Pointeur) => !!(e.target as HTMLElement).closest('button, a');
  const poser = (e: Pointeur) => {
    if (surBouton(e) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    appui.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    setPause(true);
  };
  const lever = (e: Pointeur<HTMLElement>) => {
    const a = appui.current;
    appui.current = null;
    if (!a) return;
    setPause(false);
    const dx = e.clientX - a.x;
    const dy = e.clientY - a.y;
    if (dy > 90 && dy > Math.abs(dx) * 1.4) onFermer();
    else if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy)) (dx < 0 ? suivant : precedent)();
    else if (e.timeStamp - a.t < TAP_MS && Math.hypot(dx, dy) < 14) {
      const cadre = e.currentTarget.getBoundingClientRect();
      (a.x - cadre.left < cadre.width * 0.32 ? precedent : suivant)();
    }
  };
  const lacher = () => {
    appui.current = null;
    setPause(false);
  };

  return createPortal(
    <div
      ref={racine}
      className={clsx('lb', pause && 'lb--pause')}
      role='dialog'
      aria-modal='true'
      aria-label={`Les résultats${E}: ${bilan.manche.titre}`}
      tabIndex={-1}
      style={style({
        '--ton': ecran.ton ?? '#e8c06a',
        '--haut': haut ? `${haut}px` : 'env(safe-area-inset-top, 0px)',
        '--bas': bas ? `${bas}px` : 'env(safe-area-inset-bottom, 0px)',
      })}
    >
      <style>{STYLES}</style>
      <button
        type='button'
        className='lb__fleche'
        aria-label='Écran précédent'
        disabled={n === 0}
        onClick={precedent}
      >
        <IconPrevious size={26} aria-hidden='true' />
      </button>
      <section
        className='lb__scene'
        onPointerDown={poser}
        onPointerUp={lever}
        onPointerCancel={lacher}
        onPointerLeave={lacher}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className='lb__lueur' aria-hidden='true' />
        <header className='lb__haut'>
          <div className='lb__barres' aria-hidden='true'>
            {ecrans.map((x, i) => (
              <span
                key={x.id}
                className={clsx(
                  'lb__barre',
                  (i < n || (i === n && !avance)) && 'lb__barre--faite',
                  i === n && avance && 'lb__barre--active',
                )}
              >
                {/* The bar itself keeps the time: held down, it stops. */}
                <i
                  key={i === n ? 'en-cours' : 'fixe'}
                  // Time to slide down a screen that does not show whole.
                  style={style({ '--duree': `${i === n && long ? 2 * x.duree : x.duree}ms` })}
                  onAnimationEnd={i === n ? suivant : undefined}
                />
              </span>
            ))}
          </div>
          <div className='lb__entete'>
            <img src='/icon.png?v=3' alt='' draggable={false} />
            <span>{bilan.manche.titre.replace(/^Le d/, 'D')}</span>
            <button type='button' className='lb__croix' aria-label='Fermer' onClick={onFermer}>
              <IconClose size={20} aria-hidden='true' />
            </button>
          </div>
        </header>
        <div
          key={ecran.id}
          ref={corps}
          className={clsx('lb__corps', ecran.classe)}
          aria-live='polite'
        >
          <span className='sr-only'>{`Écran ${n + 1} sur ${ecrans.length}. ${ecran.titre}`}</span>
          {ecran.contenu}
        </div>
        <footer className='lb__bas'>
          {ecran.bouton && (
            <button
              key={ecran.id}
              type='button'
              className='lb-bouton'
              onClick={ecran.bouton.action}
            >
              {ecran.bouton.texte}
            </button>
          )}
        </footer>
      </section>
      <button
        type='button'
        className='lb__fleche'
        aria-label='Écran suivant'
        disabled={dernier}
        onClick={suivant}
      >
        <IconNext size={26} aria-hidden='true' />
      </button>
    </div>,
    document.body,
  );
}
