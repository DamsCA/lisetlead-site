import { beforeEach, describe, expect, it, vi } from 'vitest';

// The Sunday letter (30 Nov 2026): signed unsubscribe links, the letter's frame,
// stopping the news, and sending only to the readers who said yes.

const validateUserAndTokenMock = vi.fn();
const updateUserById = vi.fn();
let utilisateurs: Array<{
  id: string;
  email: string;
  email_confirmed_at?: string | null;
  app_metadata: Record<string, unknown>;
}> = [];
let admin = true;
// What getUserById sees when it differs from the list (a reader who changed his mind meanwhile).
let maintenant: Record<string, Record<string, unknown>> = {};

vi.mock('@/utils/access', () => ({
  validateUserAndToken: (...a: unknown[]) => validateUserAndTokenMock(...a),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    auth: {
      admin: {
        getUserById: async (id: string) => ({
          data: {
            user: maintenant[id]
              ? { ...utilisateurs.find((u) => u.id === id), app_metadata: maintenant[id] }
              : (utilisateurs.find((u) => u.id === id) ?? null),
          },
          error: null,
        }),
        updateUserById: (...a: unknown[]) => updateUserById(...a),
        listUsers: async () => ({ data: { users: utilisateurs }, error: null }),
      },
    },
    from: (table: string) => {
      const chaine = {
        select: () => chaine,
        eq: () => chaine,
        in: async () => ({ data: [{ user_id: 'u-oui', pseudo: 'Didine' }], error: null }),
        maybeSingle: async () => ({
          data: table === 'admins_stats' && admin ? { user_id: 'moi' } : null,
        }),
      };
      return chaine;
    },
  }),
}));

import {
  habillerLettre,
  idDeLettre,
  signerDesinscription,
  verifierDesinscription,
} from '@/libs/ouiread/lettre';
import { GET as lienValide, POST as desinscrire } from '@/app/api/nouvelles/desinscrire/route';
import { POST as envoyer } from '@/app/api/nouvelles/envoyer/route';

const envois: Array<{ to: string[]; html: string; headers: Record<string, string> }> = [];

beforeEach(() => {
  process.env['SUPABASE_ADMIN_KEY'] = 'secret-de-test';
  process.env['RESEND_API_KEY'] = 're_test';
  admin = true;
  maintenant = {};
  envois.length = 0;
  updateUserById.mockReset().mockResolvedValue({ error: null });
  validateUserAndTokenMock
    .mockReset()
    .mockResolvedValue({ user: { id: 'moi', email: 'moi@x.fr' } });
  const confirme = '2026-11-20T10:00:00Z';
  utilisateurs = [
    {
      id: 'u-oui',
      email: 'oui@x.fr',
      email_confirmed_at: confirme,
      // Signed in with Google: the address is proven (audit of 2 Dec 2026).
      app_metadata: { provider: 'google', nouvelles_email: { oui: true } },
    },
    {
      id: 'u-non',
      email: 'non@x.fr',
      email_confirmed_at: confirme,
      app_metadata: { nouvelles_email: { oui: false } },
    },
    { id: 'u-rien', email: 'rien@x.fr', email_confirmed_at: confirme, app_metadata: {} },
    // Said yes, but never confirmed the address: nothing is sent.
    {
      id: 'u-pas-confirme',
      email: 'pas@x.fr',
      email_confirmed_at: null,
      app_metadata: { nouvelles_email: { oui: true } },
    },
    // Said yes on an e-mail account confirmed automatically, the address never
    // proven: anyone could have typed someone else's. Nothing is sent.
    {
      id: 'u-adresse-non-prouvee',
      email: 'quelquun@x.fr',
      email_confirmed_at: confirme,
      app_metadata: { provider: 'email', nouvelles_email: { oui: true } },
    },
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_u: string, i: { body: string }) => {
      envois.push(JSON.parse(i.body));
      return new Response('{"id":"e1"}', { status: 200 });
    }),
  );
});

describe('lettre', () => {
  it('signs the unsubscribe link for one account only', async () => {
    const s = await signerDesinscription('u-oui', 'k');
    expect(await verifierDesinscription('u-oui', s, 'k')).toBe(true);
    expect(await verifierDesinscription('u-non', s, 'k')).toBe(false);
    expect(await verifierDesinscription('u-oui', s, 'autre')).toBe(false);
    expect(await verifierDesinscription('u-oui', '', 'k')).toBe(false);
  });

  it('puts the pseudo in, or nothing, and the unsubscribe link at the bottom', () => {
    const avec = habillerLettre({
      corps: '<p>Bonjour {pseudo},</p>',
      pseudo: 'Didine',
      desinscription: 'L',
    });
    expect(avec).toContain('<p>Bonjour Didine,</p>');
    expect(avec).toContain('href="L"');
    const sans = habillerLettre({
      corps: '<p>Bonjour {pseudo},</p>',
      pseudo: null,
      desinscription: 'L',
    });
    expect(sans).toContain('<p>Bonjour,</p>');
    const piege = habillerLettre({
      corps: 'Bonjour {pseudo}',
      pseudo: '<b>x</b>',
      desinscription: 'L',
    });
    expect(piege).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
});

describe('GET /api/nouvelles/desinscrire', () => {
  it('tells the page whether the link is good, and changes nothing', async () => {
    const s = await signerDesinscription('u-oui', 'secret-de-test');
    const bon = await lienValide(new Request(`https://x/api/nouvelles/desinscrire?u=u-oui&s=${s}`));
    expect(await bon.json()).toEqual({ valide: true });
    const faux = await lienValide(
      new Request('https://x/api/nouvelles/desinscrire?u=u-non&s=' + s),
    );
    expect(await faux.json()).toEqual({ valide: false });
    const vide = await lienValide(new Request('https://x/api/nouvelles/desinscrire'));
    expect(await vide.json()).toEqual({ valide: false });
    expect(updateUserById).not.toHaveBeenCalled();
  });
});

describe('POST /api/nouvelles/desinscrire', () => {
  it('stops the news with a good signature, and only then', async () => {
    const s = await signerDesinscription('u-oui', 'secret-de-test');
    const mauvais = await desinscrire(
      new Request('https://x/api/nouvelles/desinscrire', {
        method: 'POST',
        body: JSON.stringify({ u: 'u-oui', s: 'faux' }),
      }),
    );
    expect(mauvais.status).toBe(400);
    expect(updateUserById).not.toHaveBeenCalled();
    // One-tap unsubscribe from a mail app: the account and signature in the address.
    const bon = await desinscrire(
      new Request(`https://x/api/nouvelles/desinscrire?u=u-oui&s=${s}`, {
        method: 'POST',
        body: 'List-Unsubscribe=One-Click',
      }),
    );
    expect(bon.status).toBe(200);
    const [id, maj] = updateUserById.mock.calls[0]!;
    expect(id).toBe('u-oui');
    expect(maj.app_metadata.nouvelles_email.oui).toBe(false);
  });
});

describe('POST /api/nouvelles/envoyer', () => {
  const requete = (body: unknown) =>
    new Request('https://x/api/nouvelles/envoyer', { method: 'POST', body: JSON.stringify(body) });

  it('is the owner’s alone, and needs the Resend key', async () => {
    admin = false;
    expect((await envoyer(requete({ objet: 'o', corps: 'c' }))).status).toBe(403);
    admin = true;
    delete process.env['RESEND_API_KEY'];
    expect((await envoyer(requete({ objet: 'o', corps: 'c' }))).status).toBe(503);
    expect(envois).toHaveLength(0);
  });

  it('a trial goes to the owner alone', async () => {
    const r = await envoyer(requete({ objet: 'Objet', corps: '<p>Bonjour {pseudo},</p>' }));
    expect((await r.json()).envoyes).toBe(1);
    expect(envois.map((e) => e.to[0])).toEqual(['moi@x.fr']);
  });

  it('the real sending goes only to the readers who said yes, with one-tap unsubscribe', async () => {
    const r = await envoyer(
      requete({ objet: 'Objet', corps: '<p>Bonjour {pseudo},</p>', essai: false }),
    );
    expect(await r.json()).toMatchObject({
      essai: false,
      destinataires: 1,
      envoyes: 1,
      restants: 0,
    });
    expect(envois.map((e) => e.to[0])).toEqual(['oui@x.fr']);
    expect(envois[0]!.html).toContain('Bonjour Didine,');
    expect(envois[0]!.headers['List-Unsubscribe']).toContain(
      '/api/nouvelles/desinscrire?u=u-oui&s=',
    );
    expect(envois[0]!.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  });

  it('notes the letter on each reader before sending, and never sends it twice', async () => {
    const corps = '<p>Bonjour {pseudo},</p>';
    const id = await idDeLettre('Objet', corps);
    // The reader got this very letter already (an earlier call).
    utilisateurs[0]!.app_metadata['lettre_recue'] = { id, le: '2026-12-06T08:00:00Z' };
    const r = await envoyer(requete({ objet: 'Objet', corps, essai: false }));
    expect(await r.json()).toMatchObject({ lettre: id, destinataires: 0, envoyes: 0, restants: 0 });
    expect(envois).toHaveLength(0);

    // Another letter (another text) goes to them, and is noted first.
    utilisateurs[0]!.app_metadata['lettre_recue'] = { id: 'ancienne' };
    await envoyer(requete({ objet: 'Objet', corps: '<p>Autre</p>', essai: false }));
    expect(envois).toHaveLength(1);
    const [qui, maj] = updateUserById.mock.calls[0]!;
    expect(qui).toBe('u-oui');
    expect(maj.app_metadata.lettre_recue.id).toBe(await idDeLettre('Objet', '<p>Autre</p>'));
    // The consent is kept next to it.
    expect(maj.app_metadata.nouvelles_email).toEqual({ oui: true });
  });

  it('sends by batches of 20, and says how many are left until none', async () => {
    utilisateurs = Array.from({ length: 25 }, (_, i) => ({
      id: `lecteur-${i}`,
      email: `l${i}@x.fr`,
      email_confirmed_at: '2026-11-20T10:00:00Z',
      app_metadata: { provider: 'google', nouvelles_email: { oui: true } } as Record<
        string,
        unknown
      >,
    }));
    updateUserById.mockImplementation(
      async (id: string, maj: { app_metadata: Record<string, unknown> }) => {
        const u = utilisateurs.find((x) => x.id === id);
        if (u) u.app_metadata = maj.app_metadata;
        return { error: null };
      },
    );
    const tot = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void) => {
      fn();
      return 0;
    }) as never);
    try {
      const corps = { objet: 'Objet', corps: '<p>Lot</p>', essai: false };
      const premier = await (await envoyer(requete(corps))).json();
      expect(premier).toMatchObject({ destinataires: 20, envoyes: 20, restants: 5 });
      const second = await (await envoyer(requete(corps))).json();
      expect(second).toMatchObject({ destinataires: 5, envoyes: 5, restants: 0 });
      const troisieme = await (await envoyer(requete(corps))).json();
      expect(troisieme).toMatchObject({ destinataires: 0, envoyes: 0, restants: 0 });
    } finally {
      tot.mockRestore();
    }
    expect(envois).toHaveLength(25);
    expect(new Set(envois.map((e) => e.to[0])).size).toBe(25);
  });

  it('a reader who said no a moment ago gets nothing, and his no stays', async () => {
    maintenant = { 'u-oui': { nouvelles_email: { oui: false } } };
    const r = await envoyer(requete({ objet: 'Objet', corps: '<p>x</p>', essai: false }));
    expect(await r.json()).toMatchObject({ envoyes: 0, restants: 0 });
    expect(envois).toHaveLength(0);
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it('a letter Resend refused stays to send, and the reader is not marked', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"message":"busy"}', { status: 429 })),
    );
    const r = await envoyer(requete({ objet: 'Objet', corps: '<p>x</p>', essai: false }));
    expect(await r.json()).toMatchObject({ envoyes: 0, restants: 1 });
    // Noted, then the note taken back.
    expect(updateUserById).toHaveBeenCalledTimes(2);
    expect(updateUserById.mock.calls[1]![1].app_metadata.lettre_recue).toBeNull();
  });
});
