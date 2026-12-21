'use client';

// The phone apps at the top of /stats (21 Dec 2026, the owner: « combien
// d'utilisateurs sont sur Play Store et Apple… je devrais pouvoir le voir
// depuis les stats »). Figures from stats_applis (ouiread-visites.sql), each
// since the store release of its platform.

export type ChiffresAppli = {
  sortie: string | null;
  comptes: number;
  actifs_7j: number;
  passages_7j: number;
  dernier_passage: string | null;
};

export type ChiffresApplis = { android?: ChiffresAppli; ios?: ChiffresAppli };

const REUNION: Intl.DateTimeFormatOptions = { timeZone: 'Indian/Reunion' };

const jour = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { ...REUNION, day: '2-digit', month: '2-digit' });

const moment = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', {
    ...REUNION,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

const APPLIS = [
  { cle: 'android', nom: 'Android · Google Play' },
  { cle: 'ios', nom: 'iPhone · App Store' },
] as const;

export default function AppliStats({ applis }: { applis?: ChiffresApplis | null }) {
  if (!applis) return null;
  return (
    <>
      <h2>Les applis</h2>
      <div className='lel-stats__cartes'>
        {APPLIS.flatMap(({ cle, nom }) => {
          const a = applis[cle];
          if (!a) return [];
          return [
            <div key={`${cle}-comptes`}>
              <strong>{a.comptes}</strong>
              <span>{nom} : comptes connectés depuis la sortie</span>
            </div>,
            <div key={`${cle}-actifs`}>
              <strong>{a.actifs_7j}</strong>
              <span>{nom} : ont ouvert l’appli ces 7 jours</span>
            </div>,
          ];
        })}
      </div>
      {APPLIS.map(({ cle, nom }) => {
        const a = applis[cle];
        if (!a) return null;
        return (
          <p key={cle} className='lel-stats__petit'>
            {nom} : {a.sortie ? `sortie le ${jour(a.sortie)}` : 'pas encore sortie'} ·{' '}
            {a.passages_7j} passages ces 7 jours (un téléphone compte une fois par jour, avec ou
            sans compte)
            {a.dernier_passage ? ` · dernier passage le ${moment(a.dernier_passage)}` : ''}
          </p>
        );
      })}
      <p className='lel-stats__petit'>
        Seuls les comptes encore connectés dans l’appli sont vus. Vos téléphones ne sont retirés des
        passages que sur les connexions où vous avez ouvert cette page. Les téléchargements
        eux-mêmes se lisent dans Play Console et App Store Connect.
      </p>
    </>
  );
}
