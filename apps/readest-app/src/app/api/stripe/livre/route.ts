import { type NextRequest, NextResponse } from 'next/server';
import { CATALOGUE } from '@/libs/ouiread/catalogue';
import { livreAchete, prixLivre } from '@/libs/payment/stripe/livre';
import { clientStripe, getStripe } from '@/libs/payment/stripe/server';
import { validateUserAndToken } from '@/utils/access';
import { origineDuSite } from '@/libs/payment/stripe/site';

// One book of the Lis et Lead library, bought on its own (libs/payment/stripe/
// livre.ts). GET: its price, or null while none is set in Stripe (then the site
// offers nothing). POST { id }: a Stripe payment page for that book; the price is
// always the one in Stripe, never one sent by the page.

export async function GET() {
  try {
    const prix = await prixLivre();
    return NextResponse.json(
      { prix: prix ? { montant: prix.montant, devise: prix.devise } : null },
      { headers: { 'Cache-Control': 'public, max-age=300' } },
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ prix: null });
  }
}

export async function POST(request: NextRequest) {
  const { user, token } = await validateUserAndToken(request.headers.get('authorization'));
  if (!user || !token) return NextResponse.json({ error: 'Not authenticated' }, { status: 403 });

  let id = '';
  try {
    const body = (await request.json()) as { id?: unknown };
    id = typeof body.id === 'string' ? body.id : '';
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const livre = CATALOGUE.find((l) => l.id === id);
  if (!livre) return NextResponse.json({ error: 'UNKNOWN_BOOK' }, { status: 404 });

  try {
    const prix = await prixLivre();
    if (!prix) return NextResponse.json({ error: 'NOT_FOR_SALE' }, { status: 404 });
    if (await livreAchete(user.id, livre.id)) {
      return NextResponse.json({ error: 'ALREADY_BOUGHT' }, { status: 409 });
    }

    const origin = origineDuSite(request);
    const conditions = `[conditions générales de vente](${origin}/cgv)`;
    const session = await getStripe().checkout.sessions.create({
      ui_mode: 'hosted_page',
      customer: await clientStripe(user),
      mode: 'payment',
      line_items: [{ price: prix.priceId, quantity: 1 }],
      metadata: { userId: user.id, livre: livre.id },
      payment_intent_data: {
        description: `${livre.title} — Lis et Lead`,
        metadata: { userId: user.id, livre: livre.id },
      },
      // Same look as the Plus page (api/stripe/checkout): the account also sells
      // for another business.
      branding_settings: {
        display_name: 'Lis et Lead',
        button_color: '#101728',
        border_style: 'rounded',
      },
      // The book, the terms of sale, and the request to receive it at once
      // (withdrawal right, CGV § 6).
      custom_text: {
        submit: {
          message: `Vous achetez « ${livre.title} », de ${livre.author}, en français : il s’ajoute à votre bibliothèque Lis et Lead. En payant, vous acceptez nos ${conditions} et demandez à recevoir le livre tout de suite : vous renoncez ainsi à votre droit de rétractation pour ce livre.`,
        },
      },
      success_url: `${origin}/user/subscription/success?payment=stripe&session_id={CHECKOUT_SESSION_ID}&livre=${encodeURIComponent(livre.id)}`,
      cancel_url: `${origin}/library`,
    });
    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error creating checkout session' }, { status: 500 });
  }
}
