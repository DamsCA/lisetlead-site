import Stripe from 'stripe';
import { NextResponse, type NextRequest } from 'next/server';
import { getStripe, paysDeLaRequete } from '@/libs/payment/stripe/server';
import { deviseDuPays, zoneDuPays, zoneDuPrix } from '@/libs/payment/stripe/zones';
import { validateUserAndToken } from '@/utils/access';
import { StripeProductMetadata } from '@/types/payment';

export async function GET(req: NextRequest) {
  try {
    const stripe = getStripe();
    // The plans of the reader's zone only (libs/payment/stripe/zones.ts): Africa
    // gets its own prices, in CFA francs where they are used.
    const auth = req.headers.get('authorization');
    const { user } = auth ? await validateUserAndToken(auth) : { user: null };
    const pays = await paysDeLaRequete(req, user?.id);
    const zone = zoneDuPays(pays);
    const devise = zone === 'afrique' ? deviseDuPays(pays) : null;

    // Stripe gives 10 prices by default: the account's other prices (the single
    // book, another business) must never push a Plus price out of the list.
    const prices = await stripe.prices.list({
      expand: ['data.product', 'data.currency_options'],
      active: true,
      limit: 100,
    });

    const plans = prices.data
      // The Stripe account also sells other products (another business):
      // only those tagged with a plan (metadata plan=plus) belong to the app.
      .filter((price) => {
        const product = price.product as Stripe.Product;
        return product.active === true && !!product.metadata?.['plan'];
      })
      .filter((price) => zoneDuPrix(price) === zone)
      .map((price) => {
        const product = price.product as Stripe.Product & {
          metadata: StripeProductMetadata;
        };
        const local = devise ? price.currency_options?.[devise]?.unit_amount : null;
        return {
          plan: product.metadata.plan,
          productId: price.id,
          price: typeof local === 'number' ? local : price.unit_amount,
          currency: typeof local === 'number' ? devise : price.currency,
          interval: price.recurring?.interval,
          product: price.product,
          productName: product.name,
          metadata: product.metadata,
          price_id: price.id, // deprecated
        };
      });

    return NextResponse.json(plans, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error fetching subscription plans' }, { status: 500 });
  }
}
