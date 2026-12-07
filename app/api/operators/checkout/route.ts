import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { OPERATOR_CITIES } from '@/app/operators/copy';
import {
  OPERATOR_CHECKOUT_TYPE,
  appOriginFromRequest,
  checkoutFieldCopy,
  isOperatorMonthlyPrice,
  isOperatorSetupPrice,
  operatorCheckoutLineItems,
  sanitizeUtm,
} from '@/lib/operator-billing';

const STRIPE_API_VERSION = '2026-03-25.dahlia';

function configuredPriceIds(): { setup: string; monthly: string } | null {
  const setup = process.env.STRIPE_OPERATOR_SETUP_PRICE_ID?.trim() || '';
  const monthly = process.env.STRIPE_OPERATOR_MONTHLY_PRICE_ID?.trim() || '';
  if (!setup && !monthly) return null;
  if (!setup || !monthly) {
    throw new Error('partial_price_config');
  }
  return { setup, monthly };
}

export async function POST(req: Request) {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) {
    console.error('Operator checkout: STRIPE_SECRET_KEY is not configured.');
    return NextResponse.json({ error: 'checkout_unconfigured' }, { status: 503 });
  }

  let body: { lang?: unknown; utm?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const lang = body.lang === 'en' ? 'en' : 'es';
  const utm = sanitizeUtm(body.utm);
  const copy = checkoutFieldCopy(lang);
  const origin = appOriginFromRequest(
    req.headers.get('origin'),
    process.env.NEXT_PUBLIC_APP_URL || process.env.AUTH_URL || null,
  );

  try {
    const stripe = new Stripe(secret, { apiVersion: STRIPE_API_VERSION });
    const priceIds = configuredPriceIds();
    if (priceIds) {
      const [setup, monthly] = await Promise.all([
        stripe.prices.retrieve(priceIds.setup),
        stripe.prices.retrieve(priceIds.monthly),
      ]);
      if (!isOperatorSetupPrice(setup) || !isOperatorMonthlyPrice(monthly)) {
        console.error('Operator price IDs are not $10,000 once and $99/month.');
        return NextResponse.json({ error: 'checkout_unavailable' }, { status: 500 });
      }
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      locale: copy.locale,
      line_items: operatorCheckoutLineItems(priceIds),
      phone_number_collection: { enabled: true },
      name_collection: { individual: { enabled: true, optional: false } },
      custom_fields: [
        {
          key: 'territory',
          label: { type: 'custom', custom: copy.territoryLabel },
          type: 'dropdown',
          optional: false,
          dropdown: {
            options: OPERATOR_CITIES.map((city) => ({
              label: city[lang],
              value: city.value,
            })),
          },
        },
      ],
      custom_text: { submit: { message: copy.submitMessage } },
      success_url: `${origin}/operators/success?session_id={CHECKOUT_SESSION_ID}&lang=${lang}`,
      cancel_url: `${origin}/operators/cancel?lang=${lang}`,
      metadata: {
        type: OPERATOR_CHECKOUT_TYPE,
        lang,
        ...utm,
      },
      subscription_data: {
        metadata: {
          type: OPERATOR_CHECKOUT_TYPE,
          lang,
          ...utm,
        },
      },
    });

    if (!session.url) {
      return NextResponse.json({ error: 'checkout_unavailable' }, { status: 502 });
    }
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error('Operator checkout failed:', error instanceof Error ? error.message : error);
    const status = error instanceof Error && error.message === 'partial_price_config' ? 500 : 502;
    return NextResponse.json({ error: 'checkout_unavailable' }, { status });
  }
}
