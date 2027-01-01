import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cadeauAOuvrir, demanderLivresOfferts, oublierCadeauAOuvrir } from '@/utils/livresOfferts';

const appel = vi.fn();
beforeEach(() => {
  localStorage.clear();
  appel.mockReset().mockImplementation(async () => Response.json({ hash: 'h1' }));
  vi.stubGlobal('fetch', appel);
});

describe('the welcome books, away from the library', () => {
  it.each(['/mois', '/defi', '/user', '/reader'])('asks for them on %s', async (page) => {
    await demanderLivresOfferts('u1', 'jeton', page);
    expect(appel).toHaveBeenCalledTimes(1);
    expect(appel.mock.calls[0]![1].headers.Authorization).toBe('Bearer jeton');
    expect(cadeauAOuvrir('u1')).toBe('h1');
  });

  it.each(['/', '/library', '/auth', '/auth/callback'])('leaves %s alone', async (page) => {
    await demanderLivresOfferts('u1', 'jeton', page);
    expect(appel).not.toHaveBeenCalled();
  });

  it('asks once per account, and again for another one', async () => {
    await Promise.all([
      demanderLivresOfferts('u1', 'j', '/mois'),
      demanderLivresOfferts('u1', 'j', '/mois'),
    ]);
    await demanderLivresOfferts('u1', 'j', '/defi');
    expect(appel).toHaveBeenCalledTimes(1);
    await demanderLivresOfferts('u2', 'j', '/defi');
    expect(appel).toHaveBeenCalledTimes(2);
  });

  it('asks again after a failure', async () => {
    appel.mockResolvedValueOnce(new Response('{}', { status: 503 }));
    await demanderLivresOfferts('u1', 'j', '/mois');
    appel.mockRejectedValueOnce(new TypeError('offline'));
    await demanderLivresOfferts('u1', 'j', '/mois');
    expect(cadeauAOuvrir('u1')).toBeNull();
    await demanderLivresOfferts('u1', 'j', '/mois');
    expect(cadeauAOuvrir('u1')).toBe('h1');
  });

  it('keeps the gift for its own account, until it is unwrapped', async () => {
    await demanderLivresOfferts('u1', 'j', '/mois');
    expect(cadeauAOuvrir('u2')).toBeNull();
    oublierCadeauAOuvrir();
    expect(cadeauAOuvrir('u1')).toBeNull();
  });

  it('has nothing to unwrap when the books were there already', async () => {
    appel.mockResolvedValueOnce(Response.json({ hash: null }));
    await demanderLivresOfferts('u1', 'j', '/mois');
    expect(cadeauAOuvrir('u1')).toBeNull();
  });
});
