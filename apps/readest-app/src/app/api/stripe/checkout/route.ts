import type Stripe from 'stripe';
import { type NextRequest, NextResponse } from 'next/server';
import { ESSAI_JOURS, etatEssai, getStripe, paysDeLaRequete } from '@/libs/payment/stripe/server';
import { deviseDuPays, zoneDuPays, zoneDuPrix } from '@/libs/payment/stripe/zones';
import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { origineDuSite } from '@/libs/payment/stripe/site';

export async function POST(request: NextRequest) {
  const { priceId, planType = 'subscription', embedded = true } = await request.json();

  const { user, token } = await validateUserAndToken(request.headers.get('authorization'));
  if (!user || !token) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 403 });
  }
  if (typeof priceId !== 'string' || !priceId) {
    return NextResponse.json({ error: 'Offre introuvable.' }, { status: 400 });
  }

  // Never the page's metadata: a single library book is sold by api/stripe/livre
  // alone, which stamps the book itself (audit of 30 Nov 2026: a one-time price
  // of the shared Stripe account plus « livre » in the metadata opened any book).
  const enhancedMetadata = { userId: user.id };

  try {
    const supabase = createSupabaseAdminClient();
    const { data: customerData } = await supabase
      .from('customers')
      .select('stripe_customer_id')
      .eq('user_id', user.id)
      .single();

    let customerId: string;
    if (!customerData?.stripe_customer_id) {
      const stripe = getStripe();
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: {
          userId: user.id,
        },
      });
      customerId = customer.id;
      await supabase.from('customers').insert({
        user_id: user.id,
        stripe_customer_id: customerId,
      });
    } else {
      customerId = customerData.stripe_customer_id;
    }

    const stripe = getStripe();
    // Anything but a subscription must be one of Lis et Lead's own one-time
    // products (metadata plan=purchase), never another price of the account.
    if (planType !== 'subscription') {
      const prix = await stripe.prices.retrieve(priceId, { expand: ['product'] });
      const produit = prix.product as Stripe.Product;
      if (
        prix.type !== 'one_time' ||
        !prix.active ||
        typeof produit !== 'object' ||
        produit.active !== true ||
        produit.metadata?.['plan'] !== 'purchase'
      ) {
        return NextResponse.json({ error: 'Cette offre n’est pas disponible.' }, { status: 400 });
      }
    }
    const origin = origineDuSite(request);
    // A first subscriber gets the free trial (decided here, never by the page).
    const essai =
      planType === 'subscription' && (await etatEssai(user.id).catch(() => null))?.essai === true;
    const conditions = `[conditions générales de vente](${origin}/cgv)`;
    // The price of the reader's zone, whatever the page sent (libs/payment/stripe/
    // zones.ts): Africa pays the Africa price, in CFA francs where they are used,
    // and nobody else can.
    const pays = await paysDeLaRequete(request, user.id);
    const zone = zoneDuPays(pays);
    // Many African readers have no bank card, but their mobile money app gives
    // them a Visa card, which passes here (owner's yes, 6 Dec 2026: the first
    // African subscriber paid with a prepaid Visa of Orabank Côte d'Ivoire, the
    // bank of Wave's card). Said above the button, where they used to leave.
    const sansCarte =
      zone === 'afrique'
        ? 'Pas de carte bancaire ? Payez avec la carte Visa de votre appli Wave ou Orange Money. '
        : '';
    let prixId: string = priceId;
    let devise: string | null = null;
    if (planType === 'subscription') {
      const choisi = await stripe.prices.retrieve(priceId, { expand: ['currency_options'] });
      let retenu: Stripe.Price = choisi;
      if (zoneDuPrix(choisi) !== zone) {
        const produit = typeof choisi.product === 'string' ? choisi.product : choisi.product.id;
        const { data } = await stripe.prices.list({
          product: produit,
          active: true,
          limit: 20,
          expand: ['data.currency_options'],
        });
        const equivalent = data.find(
          (p) => zoneDuPrix(p) === zone && p.recurring?.interval === choisi.recurring?.interval,
        );
        if (!equivalent && zone === 'monde') {
          return NextResponse.json(
            { error: 'Cette offre n’est pas disponible dans votre pays.' },
            { status: 400 },
          );
        }
        if (equivalent) retenu = equivalent;
      }
      prixId = retenu.id;
      const cfa = zone === 'afrique' ? deviseDuPays(pays) : null;
      if (cfa && retenu.currency_options?.[cfa]) devise = cfa;
    }
    const successUrl = `${origin}/user/subscription/success?payment=stripe&session_id={CHECKOUT_SESSION_ID}`;
    const returnUrl = `${origin}/user`;
    const session = await stripe.checkout.sessions.create({
      ui_mode: embedded ? 'embedded_page' : 'hosted_page',
      customer: customerId,
      mode: planType === 'subscription' ? 'subscription' : 'payment',
      ...(devise ? { currency: devise } : {}),
      allow_promotion_codes: true,
      // A 100 % promotion code makes the first payment 0 €: no card is asked for
      // then (Stripe's default asks for one anyway). Paid checkouts still take one.
      // The free trial takes the card at once, for the first payment at its end;
      // without a card at that moment the subscription simply ends.
      ...(planType === 'subscription'
        ? {
            payment_method_collection: essai ? ('always' as const) : ('if_required' as const),
          }
        : {}),
      ...(essai
        ? {
            subscription_data: {
              trial_period_days: ESSAI_JOURS,
              trial_settings: { end_behavior: { missing_payment_method: 'cancel' as const } },
            },
          }
        : {}),
      // The Stripe account also sells for another business: the page shows
      // Lis et Lead at the top, in its colours (receipts still carry the
      // account's name until Lis et Lead has its own account).
      branding_settings: {
        display_name: 'Lis et Lead',
        button_color: '#101728',
        border_style: 'rounded',
      },
      // The terms of sale, accepted with the subscription (shown above the
      // button), and the request to start Plus at once (withdrawal right, CGV §5).
      custom_text: {
        submit: {
          message:
            sansCarte +
            (essai
              ? `Vous ne payez rien pendant ${ESSAI_JOURS} jours. Résiliez avant la fin de l’essai depuis votre compte et vous ne serez pas prélevé. Un seul essai par carte : une carte qui a déjà servi à un essai Lis et Lead est prélevée dès aujourd’hui. En vous abonnant, vous acceptez nos ${conditions} et demandez à profiter de Plus tout de suite.`
              : `En vous abonnant, vous acceptez nos ${conditions} et demandez à profiter de Plus tout de suite. Vous pouvez résilier à tout moment depuis votre compte.`),
        },
      },
      line_items: [
        {
          price: prixId,
          quantity: 1,
        },
      ],
      metadata: enhancedMetadata,
      success_url: embedded ? undefined : successUrl,
      cancel_url: embedded ? undefined : returnUrl,
      redirect_on_completion: embedded ? 'never' : undefined,
    });

    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
      clientSecret: session.client_secret,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error creating checkout session' }, { status: 500 });
  }
}
