'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Toast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { useEnv } from '@/context/EnvContext';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useAppUrlIngress } from '@/hooks/useAppUrlIngress';
import { useClipUrlIngress } from '@/hooks/useClipUrlIngress';
import { useOpenAnnotationLink } from '@/hooks/useOpenAnnotationLink';
import { useOpenShareLink } from '@/hooks/useOpenShareLink';
import { useOpenWithBooks } from '@/hooks/useOpenWithBooks';
import { aujourdhui, mancheDu, moisOffert, peutGagner } from '@/libs/ouiread/defi';
import { MOIS, NB_SEANCES, SEANCE_OFFERTE } from '@/libs/ouiread/mois/mois';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import {
  commence,
  type EtatMois,
  etatVide,
  type Motif,
  nbFaits,
  premierPaiement,
  repondre,
  terminer,
} from '@/libs/ouiread/mois/progression';
import { finProche } from '@/libs/ouiread/mois/rappels';
import { jourIci } from '@/libs/ouiread/rappel';
import {
  type Achat,
  acheterPlus,
  BOUTIQUE_MUETTE,
  chargerFormules,
  type FormulePlus,
  type FormulesPlus,
  REFUS,
  restaurerPlus,
} from '@/libs/payment/iap/boutiqueAppli';
import { oublierVoix } from '@/services/mois/depot';
import { unitesDe } from '@/services/mois/texteDuMois';
import { preparerSeance } from '@/services/mois/voixSeance';
import { useThemeStore } from '@/store/themeStore';
import { setSystemUIVisibility } from '@/utils/bridge';
import { eventDispatcher } from '@/utils/event';
import { COMPTE_POUR_LE_DEFI, noterDemande } from '@/utils/inscriptionDefi';
import { mesurer } from '@/utils/mesure';
import {
  achatEnAttente,
  arrivant,
  changerMois,
  copierMois,
  estPlus,
  lireMois,
  MOIS_CHANGE,
  moisMontre,
  noterAchat,
  noterArrivant,
  retrouverMois,
} from '@/utils/moisAppli';
import { noterEssai } from '@/utils/moisRappel';
import { activerRappel, etatRappel, replanifierRappel } from '@/utils/rappelAppli';
import { RAPPEL_DU_MOIS } from '@/utils/rappelNatif';
import { Promesse, Question } from './Accueil';
import { type Choix, Offre, prixEnMots } from './Offre';
import { LivreFini, Programme } from './Programme';
import { Seance } from './Seance';
import { Action, Heure } from './Suite';

// The guided month, screen by screen: one question, the promise, the first
// session offered, the day's action, then Plus. After that, the month itself.

type Vue =
  | { nom: 'attente' }
  | { nom: 'question' }
  | { nom: 'promesse' }
  | { nom: 'seance'; jour: number }
  | { nom: 'action'; jour: number }
  | { nom: 'offre'; jour: number; retour: boolean }
  | { nom: 'heure'; ouverture: boolean }
  | { nom: 'programme' }
  | { nom: 'fini' };

/** Leaving the first session after this long, the reader knows what is offered. */
const ASSEZ_ECOUTE_S = 60;

const dire = (type: 'info' | 'success' | 'error', message: string) =>
  eventDispatcher.dispatch('toast', { type, message, timeout: 6000 });

export default function Mois() {
  const routeur = useAppRouter();
  const { appService } = useEnv();
  const { token, refresh } = useAuth();
  const [etat, setEtat] = useState<EtatMois>(() => moisMontre() ?? etatVide(MOIS.id));
  const [vue, setVue] = useState<Vue>({ nom: 'attente' });
  const [formules, setFormules] = useState<FormulesPlus | 'panne' | null>(null);
  const [enCours, setEnCours] = useState(false);
  /** Taps on a reminder: the month is shown afresh, from the top, at each one. */
  const [appels, setAppels] = useState(0);
  const plus = estPlus(token);
  const defi = mancheDu(aujourdhui());
  /** The end of a free trial that nobody stopped. */
  const paiement = premierPaiement(etat, new Date());

  const bibliotheque = useCallback(() => routeur.replace('/library'), [routeur]);

  // A book opened from the phone's files, or a link, goes first, as everywhere
  // else in the app (app/library, app/reader).
  useAppUrlIngress();
  useOpenWithBooks();
  useOpenAnnotationLink();
  useOpenShareLink();
  useClipUrlIngress();

  useEffect(() => {
    const relire = () => setEtat(moisMontre() ?? etatVide(MOIS.id));
    window.addEventListener(MOIS_CHANGE, relire);
    return () => window.removeEventListener(MOIS_CHANGE, relire);
  }, []);

  // A reminder tapped while the month is open. A session goes on, unless a free
  // trial is about to end: that reminder says where to stop it.
  useEffect(() => {
    const montrer = () => {
      const e = lireMois();
      const fin = !!e && finProche(e, new Date());
      if (!e || !(commence(e) || fin)) return;
      setAppels((n) => n + 1);
      setVue((v) => (v.nom === 'seance' && !fin ? v : { nom: 'programme' }));
    };
    window.addEventListener(RAPPEL_DU_MOIS, montrer);
    return () => window.removeEventListener(RAPPEL_DU_MOIS, montrer);
  }, []);

  // Light characters in the phone's status bar: every screen here is dark.
  useEffect(() => {
    if (!appService?.isMobileApp) return;
    setSystemUIVisibility({ visible: true, darkMode: true }).catch(() => {});
    useThemeStore.getState().showSystemUI();
  }, [appService]);

  // ---------- The store ----------
  const lirePrix = useCallback(() => {
    setFormules(null);
    chargerFormules()
      .then((f) => setFormules(f.an || f.mois ? f : 'panne'))
      .catch(() => setFormules('panne'));
  }, []);

  const demanderPlus = useCallback(
    (jour: number, retour: boolean) => {
      mesurer('offre_plus_vue');
      setFormules((f) => {
        if (!f || f === 'panne') setTimeout(lirePrix, 0);
        return f === 'panne' ? null : f;
      });
      setVue({ nom: 'offre', jour, retour });
    },
    [lirePrix],
  );

  const ouvert = useCallback(
    async (achat: Achat) => {
      if (!achat.ok) {
        if (achat.raison !== 'ferme') {
          const enChemin = achat.raison === 'verification' || achat.raison === 'attente';
          dire(enChemin ? 'info' : 'error', REFUS[achat.raison]);
        }
        return;
      }
      mesurer('achat_reussi');
      const { fin, essai } = achat;
      if (essai !== undefined) void noterEssai({ fin, prix: essai });
      // The new plan is in the next sign-in token.
      await refresh();
      setVue({ nom: 'heure', ouverture: true });
    },
    [refresh],
  );

  const acheter = useCallback(
    async (choix: Choix, formule: FormulePlus) => {
      if (!token) {
        // The account first: the purchase is tied to it, on every device.
        noterAchat(choix);
        routeur.push('/auth?inscription=1&redirect=/mois');
        return;
      }
      noterAchat(null);
      setEnCours(true);
      mesurer('achat_commence');
      try {
        const apres = formule.essaiJours ? prixEnMots(choix, formule) : undefined;
        await ouvert(await acheterPlus(formule.id, apres, formule.essaiJours));
      } finally {
        setEnCours(false);
      }
    },
    [token, routeur, ouvert],
  );

  const restaurer = async () => {
    if (!token) {
      noterAchat('restaurer');
      routeur.push('/auth?redirect=/mois');
      return;
    }
    setEnCours(true);
    try {
      await ouvert(await restaurerPlus());
    } catch {
      dire('error', BOUTIQUE_MUETTE);
    } finally {
      setEnCours(false);
    }
  };

  // Plus opened while its offer was on screen: a parent, or a bank, agreed.
  const avaitPlus = useRef(plus);
  useEffect(() => {
    if (enCours) return;
    if (plus && !avaitPlus.current) {
      setVue((v) => (v.nom === 'offre' ? { nom: 'heure', ouverture: true } : v));
    }
    avaitPlus.current = plus;
  }, [plus, enCours]);

  // ---------- Where to begin ----------
  const parti = useRef(false);
  // Once, at the opening.
  useEffect(() => {
    if (parti.current) return;
    parti.current = true;
    if (!MOIS_POSSIBLE) {
      bibliotheque();
      return;
    }
    const debut = async () => {
      const e = lireMois();
      // Its last days are shown there, also to a reader who began no session.
      const fin = !!e && finProche(e, new Date());
      if (!e || !(commence(e) || fin)) {
        setVue({ nom: e?.motif ? 'promesse' : 'question' });
        return;
      }
      // Closed before the hour was chosen: the end of the trial has to be announced,
      // as the offer promised.
      const oubli =
        plus && !fin && premierPaiement(e, new Date()) && (await etatRappel()) === 'a_proposer';
      setVue(oubli ? { nom: 'heure', ouverture: true } : { nom: 'programme' });
    };
    const choix = token ? achatEnAttente() : null;
    noterAchat(null);
    const e = lireMois();
    if (!token || (!choix && e && commence(e))) {
      void debut();
      if (token) void retrouverMois().then(copierMois);
      return;
    }
    // Just signed in: this account may have the month, or Plus, already.
    void (async () => {
      await Promise.race([retrouverMois(), new Promise((r) => setTimeout(r, 4000))]);
      void copierMois();
      if (!choix) {
        await debut();
        return;
      }
      if (estPlus(localStorage.getItem('token'))) {
        dire('success', 'Votre compte a déjà Plus : vos séances sont ouvertes.');
        setVue({ nom: 'heure', ouverture: true });
        return;
      }
      setVue({ nom: 'offre', jour: SEANCE_OFFERTE + 1, retour: false });
      try {
        const f = await chargerFormules();
        setFormules(f.an || f.mois ? f : 'panne');
        if (choix === 'restaurer') {
          await restaurer();
          return;
        }
        const formule = f[choix];
        if (formule) await acheter(choix, formule);
      } catch {
        setFormules('panne');
      }
    })();
  }, []);

  // ---------- The sessions ----------
  const ecouter = (jour: number) => {
    mesurer('ecoute_lancee');
    // The offer comes next: its prices are ready when it opens.
    if (!plus && !formules) lirePrix();
    setVue({ nom: 'seance', jour });
  };

  const finir = (jour: number) => {
    const e = changerMois((x) => terminer(x, jour, jourIci(new Date())));
    if (jour === SEANCE_OFFERTE) mesurer('mois_seance_1_finie');
    void copierMois();
    void replanifierRappel();
    if (plus && jour < NB_SEANCES) {
      // Tomorrow's session is fetched now, while there is a network.
      void unitesDe(jour + 1)
        .then((u) => preparerSeance(jour + 1, e.voix, u))
        .then(() => oublierVoix((j) => j === jour || j === jour + 1))
        .catch(() => {});
    }
    setVue({ nom: 'action', jour });
  };

  const apresAction = (jour: number) => {
    if (nbFaits(etat) >= NB_SEANCES) setVue({ nom: 'fini' });
    else if (!plus) demanderPlus(jour + 1, false);
    else if (jour === SEANCE_OFFERTE && !etat.heure) setVue({ nom: 'heure', ouverture: false });
    else setVue({ nom: 'programme' });
  };

  const choisirHeure = async (heure: string) => {
    changerMois((e) => ({ ...e, heure: heure || null }));
    if (!heure && !paiement) {
      void replanifierRappel();
      return 'actives' as const;
    }
    const r = await activerRappel();
    if (r !== 'actives') changerMois((e) => ({ ...e, heure: null }));
    mesurer(r === 'actives' ? 'notif_acceptee' : 'notif_refusee');
    return r;
  };

  // ---------- The screens ----------
  const ecran = () => {
    switch (vue.nom) {
      case 'attente':
        return <main className='fixed inset-0 bg-[#0b1120]' />;
      case 'question':
        return (
          <Question
            connecte={!!token}
            onReponse={(motif: Motif) => {
              mesurer(`mois_question_${motif}`);
              changerMois((e) => ({ ...e, accueil: e.accueil || arrivant(), motif }));
              setVue({ nom: 'promesse' });
            }}
            onMesLivres={() => {
              mesurer('mois_question_livres');
              changerMois((e) => ({ ...e, accueil: false }));
              noterArrivant(false);
              bibliotheque();
            }}
            onCompte={() => {
              changerMois((e) => e);
              routeur.push('/auth?redirect=/library');
            }}
            onDefi={
              !token && moisOffert(defi) && peutGagner(defi, aujourdhui())
                ? () => {
                    mesurer('defi_inscription');
                    noterDemande();
                    routeur.push(COMPTE_POUR_LE_DEFI);
                  }
                : undefined
            }
          />
        );
      case 'promesse':
        return (
          <Promesse
            motif={etat.motif ?? 'temps'}
            onCommencer={() => ecouter(SEANCE_OFFERTE)}
            onRetour={() => setVue({ nom: 'question' })}
            onPasser={bibliotheque}
          />
        );
      case 'seance':
        return (
          <Seance
            key={vue.jour}
            jour={vue.jour}
            onQuitter={(s) => {
              if (!commence(lireMois() ?? etat)) setVue({ nom: 'promesse' });
              else if (!plus && s >= ASSEZ_ECOUTE_S) demanderPlus(SEANCE_OFFERTE + 1, true);
              else setVue({ nom: 'programme' });
            }}
            onFini={() => finir(vue.jour)}
            onCompte={() => routeur.push('/auth?redirect=/mois')}
            onOffre={() => demanderPlus(vue.jour, true)}
          />
        );
      case 'action':
        return <Action jour={vue.jour} onContinuer={() => apresAction(vue.jour)} />;
      case 'offre':
        return (
          <Offre
            jour={vue.jour}
            formules={formules}
            enCours={enCours}
            onAcheter={(choix, f) => {
              mesurer('offre_plus_choisie');
              void acheter(choix, f);
            }}
            onRestaurer={() => void restaurer()}
            onReessayer={lirePrix}
            onGratuit={() => {
              mesurer('offre_plus_refusee');
              if (vue.retour) setVue({ nom: 'programme' });
              else bibliotheque();
            }}
            onRetour={vue.retour ? () => setVue({ nom: 'programme' }) : undefined}
          />
        );
      case 'heure':
        return (
          <Heure
            heure={etat.heure}
            finEssai={paiement}
            ouverture={vue.ouverture}
            onChoisir={choisirHeure}
            onFini={() => setVue({ nom: 'programme' })}
          />
        );
      case 'fini':
        return (
          <LivreFini
            etat={etat}
            onProgramme={() => setVue({ nom: 'programme' })}
            onBibliotheque={bibliotheque}
          />
        );
      case 'programme':
        return (
          <Programme
            key={appels}
            etat={etat}
            plus={plus}
            onSeance={ecouter}
            onOffre={(jour) => demanderPlus(jour, true)}
            onRepondre={(jour, tenue) => {
              changerMois((e) => repondre(e, jour, tenue));
              void copierMois();
            }}
            onHeure={() => setVue({ nom: 'heure', ouverture: false })}
            onBibliotheque={bibliotheque}
          />
        );
    }
  };

  return (
    <>
      {ecran()}
      <Toast />
    </>
  );
}
