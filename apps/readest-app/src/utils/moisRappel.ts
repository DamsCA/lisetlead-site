import { commence } from '@/libs/ouiread/mois/progression';
import { planifierMois } from '@/libs/ouiread/mois/rappels';
import type { Rappel } from '@/libs/ouiread/rappel';
import { changerMois, estPlus, lireMois } from '@/utils/moisAppli';

/**
 * The reminders of the guided month for the coming days, or null when the usual
 * ones are due (utils/rappelAppli.ts): no month on this phone, or no hour chosen.
 */
export const rappelsDuMois = (): Rappel[] | null => {
  let e = lireMois();
  if (!e || !(commence(e) || e.essai)) return null;
  if (e.essai && !(new Date(e.essai.fin) > new Date()))
    e = changerMois((x) => ({ ...x, essai: null }));
  // « Sans rappel »: none at all for who came by the month, the usual ones for the others.
  if (!e.heure && !e.essai) return e.accueil ? [] : null;
  // Its Plus is over: no word about sessions that are closed again.
  if (!e.essai && !estPlus(localStorage.getItem('token'))) return e.accueil ? [] : null;
  const rappels = planifierMois(new Date(), e);
  // The book is read: the readers of the challenge get its reminder back.
  return rappels.length || e.accueil || e.essai ? rappels : null;
};
