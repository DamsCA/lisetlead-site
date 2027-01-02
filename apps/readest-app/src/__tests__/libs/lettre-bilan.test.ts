import { describe, expect, it } from 'vitest';
import { PRIX } from '@/libs/ouiread/bilanDefi';
import { lettreBilan } from '@/libs/ouiread/lettreBilan';
import { isEmpreinteFournie } from '@/libs/ouiread/livresFournis';

const lettre = (prix: Parameters<typeof lettreBilan>[0]['prix']) =>
  lettreBilan({
    manche: { titre: 'Le défi lecture de décembre' },
    pseudo: 'A',
    message: { titre: 'Deuxième place', texte: 'Un mois de lecture.' },
    lecon: { titre: 'La règle change', texte: 'Dix jours.' },
    prix,
    lien: 'https://exemple.fr',
    desinscription: null,
  }).html;

describe('the e-mail at the end of a round', () => {
  const livre = { titre: 'Un livre', auteur: 'Quelqu’un' };

  it('says how to read an English prize in French, and only an English one', () => {
    expect(lettre({ ...livre, enAnglais: true })).toContain('le bouton 文A en haut');
    expect(lettre(livre)).toContain('Il est déjà dans votre bibliothèque Lis et Lead.</p>');
    expect(lettre(livre)).not.toContain('en anglais');
    expect(lettre(null)).not.toContain('bibliothèque');
  });

  it('December: one copy for each of the two winners, a book that cannot be exported', () => {
    const { exemplaires, enAnglais } = PRIX['2026-12']!;
    expect(exemplaires).toHaveLength(2);
    expect(enAnglais).toBe(true);
    for (const { hash } of exemplaires) expect(isEmpreinteFournie(hash)).toBe(true);
  });
});
