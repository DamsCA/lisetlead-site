import { type NextRequest, NextResponse } from 'next/server';
import { ESSAI_JOURS, etatEssai, getStripe } from '@/libs/payment/stripe/server';
import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';

export async function POST(request: NextRequest) {
  const {
    priceId,
    planType = 'subscription',
    embedded = true,
    metadata = {},
  } = await request.json();

  const { user, token } = await validateUserAndToken(request.headers.get('authorization'));
  if (!user || !token) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 403 });
  }

  const enhancedMetadata = {
    ...metadata,
    userId: user.id,
  };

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
    const origin = request.headers.get('origin') || '';
    // A first subscriber gets the free trial (decided here, never by the page).
    const essai =
      planType === 'subscription' && (await etatEssai(user.id).catch(() => null))?.essai === true;
    const conditions = `[conditions générales de vente](${origin}/cgv)`;
    const successUrl = `${request.headers.get('origin')}/user/subscription/success?payment=stripe&session_id={CHECKOUT_SESSION_ID}`;
    const returnUrl = `${request.headers.get('origin')}/user`;
    const session = await stripe.checkout.sessions.create({
      ui_mode: embedded ? 'embedded_page' : 'hosted_page',
      customer: customerId,
      mode: planType === 'subscription' ? 'subscription' : 'payment',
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
          message: essai
            ? `Vous ne payez rien pendant ${ESSAI_JOURS} jours. Résiliez avant la fin de l’essai depuis votre compte et vous ne serez pas prélevé. En vous abonnant, vous acceptez nos ${conditions} et demandez à profiter de Plus tout de suite.`
            : `En vous abonnant, vous acceptez nos ${conditions} et demandez à profiter de Plus tout de suite. Vous pouvez résilier à tout moment depuis votre compte.`,
        },
      },
      line_items: [
        {
          price: priceId,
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
