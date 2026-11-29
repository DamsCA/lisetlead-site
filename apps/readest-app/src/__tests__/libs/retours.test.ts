import { describe, expect, it } from 'vitest';
import { lireEnvoi, octetsBase64, resumeAppareil } from '@/libs/ouiread/retours';

// « Signaler un problème » (owner's request, 29 Nov 2026): what the server keeps.

const base = { type: 'bug', message: 'Écouter ne marche pas', contexte: { source: 'site' } };

describe('lireEnvoi', () => {
  it('keeps a normal message', () => {
    const r = lireEnvoi({
      ...base,
      contexte: { source: 'site', page: '/library', ecran: '390×844' },
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.envoi.message).toBe('Écouter ne marche pas');
      expect(r.envoi.contexte.page).toBe('/library');
    }
  });

  it('refuses an empty or unknown message', () => {
    expect(lireEnvoi({ ...base, message: '  ' })).toEqual({
      ok: false,
      erreur: 'MESSAGE_TOO_SHORT',
    });
    expect(lireEnvoi({ ...base, type: 'spam' })).toEqual({ ok: false, erreur: 'BAD_TYPE' });
    expect(lireEnvoi(null)).toEqual({ ok: false, erreur: 'BAD_REQUEST' });
    expect(lireEnvoi({ ...base, message: 'x'.repeat(2001) })).toEqual({
      ok: false,
      erreur: 'MESSAGE_TOO_LONG',
    });
  });

  it('checks the e-mail and the screenshot', () => {
    expect(lireEnvoi({ ...base, email: 'pas-une-adresse' })).toEqual({
      ok: false,
      erreur: 'BAD_EMAIL',
    });
    expect(lireEnvoi({ ...base, capture: 'data:text/html;base64,PGI+' })).toEqual({
      ok: false,
      erreur: 'BAD_CAPTURE',
    });
    expect(
      lireEnvoi({ ...base, capture: `data:image/jpeg;base64,${'A'.repeat(700_000)}` }),
    ).toEqual({
      ok: false,
      erreur: 'CAPTURE_TOO_BIG',
    });
    expect(lireEnvoi({ ...base, capture: 'data:image/jpeg;base64,/9j/4AAQ' }).ok).toBe(true);
  });

  it('keeps at most 10 errors and drops unknown sources', () => {
    const erreurs = Array.from({ length: 15 }, (_, i) => ({ quand: 'x', message: `e${i}` }));
    const r = lireEnvoi({ ...base, contexte: { source: 'pirate', erreurs } });
    expect(r.ok && r.envoi.contexte.erreurs?.length).toBe(10);
    expect(r.ok && r.envoi.contexte.erreurs?.[0]?.message).toBe('e5');
    expect(r.ok && r.envoi.contexte.source).toBe('site');
  });
});

describe('octetsBase64', () => {
  it('counts decoded bytes', () => {
    expect(octetsBase64('QUJD')).toBe(3);
    expect(octetsBase64('QUI=')).toBe(2);
    expect(octetsBase64('QQ==')).toBe(1);
  });
});

describe('resumeAppareil', () => {
  it('names the phone and the browser', () => {
    expect(
      resumeAppareil(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('iPhone · Safari');
    expect(
      resumeAppareil(
        'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36 musical_ly_2023',
      ),
    ).toBe('Android · dans TikTok');
    expect(resumeAppareil(null)).toBe('Appareil inconnu');
  });
});
