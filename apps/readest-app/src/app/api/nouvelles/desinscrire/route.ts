import { secretLettre, verifierDesinscription } from '@/libs/ouiread/lettre';
import { TEXTE_NOUVELLES } from '@/libs/ouiread/nouvelles';
import { createSupabaseAdminClient } from '@/utils/supabase';

// Stops the news by e-mail for one account, from the signed link at the bottom of
// each letter (libs/ouiread/lettre.ts). POST only: mail scanners open links, and
// an opened link must never unsubscribe anyone. The page /nouvelles/desinscription
// posts here, and so do mail apps' one-tap « unsubscribe » (RFC 8058), with the
// account and the signature in the address.

export const dynamic = 'force-dynamic';

// GET ?u=&s= -> { valide }: whether the link is good, so the page shows its
// button only for a real link (audit of 30 Nov 2026). Changes nothing.
export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const valide = await verifierDesinscription(
    url.searchParams.get('u') ?? '',
    url.searchParams.get('s') ?? '',
    secretLettre(),
  );
  return Response.json({ valide }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request): Promise<Response> {
  const url = new URL(req.url);
  let u = url.searchParams.get('u') ?? '';
  let s = url.searchParams.get('s') ?? '';
  if (!u || !s) {
    const body = (await req.json().catch(() => null)) as { u?: unknown; s?: unknown } | null;
    u = typeof body?.u === 'string' ? body.u : '';
    s = typeof body?.s === 'string' ? body.s : '';
  }
  if (!(await verifierDesinscription(u, s, secretLettre()))) {
    return Response.json({ error: 'Ce lien n’est pas valide.' }, { status: 400 });
  }
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.getUserById(u);
  if (error || !data?.user) {
    return Response.json({ error: 'Ce compte n’existe plus.' }, { status: 404 });
  }
  const { error: erreur } = await admin.auth.admin.updateUserById(u, {
    app_metadata: {
      ...(data.user.app_metadata ?? {}),
      nouvelles_email: {
        oui: false,
        le: new Date().toISOString(),
        texte: TEXTE_NOUVELLES,
        via: 'lien de la lettre',
      },
    },
  });
  if (erreur) {
    console.error('nouvelles/desinscrire', erreur.message);
    return Response.json(
      { error: 'Votre choix n’a pas pu être enregistré. Réessayez dans un instant.' },
      { status: 500 },
    );
  }
  return Response.json({ oui: false });
}
