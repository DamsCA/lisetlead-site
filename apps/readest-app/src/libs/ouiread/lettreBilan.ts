import type { Message } from './bilanDefi';
import { enDate } from './defi';

// The e-mail at the end of a round of the reading challenge (api/defi/bilan/messages):
// the same words as the story, the reader's figures, and for a winner the book that is
// already in their library. Each text is the owner's to approve (31 Dec 2026).

const echapper = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const p = (html: string, style = '') => `<p style="margin:0 0 16px;${style}">${html}</p>`;

// « 文A » is what the reader's button looks like (TranslationToggler.tsx): it has no word.
const EN_ANGLAIS =
  'Il est en anglais. Pour le lire en français, ouvrez-le, touchez le milieu de la page, puis le bouton 文A en haut&nbsp;: le français s’affiche sous le texte.';

const lot = (sur: string, nom: string, detail: string) =>
  `<div style="margin:0 0 18px;padding:16px 18px;border-radius:14px;background:#101728;color:#f3ecdd"><p style="margin:0 0 4px;font-size:13px;color:#e8c06a;font-weight:bold">${sur}</p><p style="margin:0;font-size:18px;font-weight:bold;line-height:1.3">${echapper(nom)}</p><p style="margin:2px 0 0;font-size:14px;opacity:.8">${echapper(detail)}</p></div>`;

export const lettreBilan = ({
  manche,
  pseudo,
  message,
  lecon,
  prix,
  mois = null,
  lien,
  desinscription,
}: {
  manche: { titre: string };
  pseudo: string | null;
  message: Message;
  lecon: Message;
  prix: { titre: string; auteur: string; enAnglais?: boolean } | null;
  /** The month of Plus they won, already open. */
  mois?: { fin: string } | null;
  lien: string;
  /** Null for a winner: the rules say winners are told by e-mail. */
  desinscription: string | null;
}) => {
  const objet = prix
    ? `${message.titre} au défi lecture : votre livre est arrivé`
    : mois
      ? 'Votre mois de Lis et Lead Plus est ouvert'
      : `Le défi ${manche.titre.replace(/^Le défi lecture /, '')} est terminé : merci d’avoir participé`;
  const corps = [
    p(`Bonjour${pseudo ? ` ${echapper(pseudo)}` : ''},`),
    `<h1 style="margin:0 0 12px;font-size:24px;line-height:1.2">${echapper(message.titre)}</h1>`,
    p(echapper(message.texte)),
    ...(mois
      ? [
          lot('Votre mois offert', 'Lis et Lead Plus', `jusqu’au ${enDate(mois.fin)}`),
          p(
            'Il est déjà ouvert sur votre compte&nbsp;: toute la bibliothèque, la traduction IA et les voix premium. Vous n’avez rien à faire, et il s’arrête tout seul.',
          ),
        ]
      : []),
    ...(prix
      ? [
          lot('Votre livre', prix.titre, prix.auteur),
          p(
            `Il est déjà dans votre bibliothèque Lis et Lead.${prix.enAnglais ? ` ${EN_ANGLAIS}` : ''}`,
          ),
          p(
            'Vous préférez un autre titre de la liste de Kevin Trudeau&nbsp;? Répondez à cet e-mail dans les 30&nbsp;jours.',
          ),
        ]
      : []),
    p(`<b>${echapper(lecon.titre)}.</b> ${echapper(lecon.texte)}`),
    `<a href="${lien}" style="display:inline-block;background:#e8c06a;color:#101728;font-weight:bold;text-decoration:none;border-radius:999px;padding:13px 24px;font-size:16px">Voir le podium</a>`,
  ].join('');
  const pied = desinscription
    ? `Vous recevez cette lettre parce que vous avez accepté les nouvelles de Lis et Lead. <a href="${desinscription}" style="color:#6b7280">Ne plus recevoir les nouvelles</a>.`
    : `Vous recevez ce message parce que vous avez gagné un ${prix ? 'livre' : 'mois de Lis et Lead Plus'} au défi lecture de Lis et Lead.`;
  return {
    objet,
    html: `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#faf6ee;font-family:Helvetica,Arial,sans-serif;color:#101728">
<div style="max-width:560px;margin:0 auto;padding:28px 20px">
<p style="margin:0 0 20px;font-size:15px;font-weight:bold;color:#101728">Lis et Lead</p>
<div style="background:#ffffff;border-radius:20px;padding:26px 22px;font-size:16px;line-height:1.55">${corps}</div>
<p style="margin:22px 4px 0;font-size:12px;line-height:1.5;color:#6b7280">${pied}</p>
</div></body></html>`,
  };
};
