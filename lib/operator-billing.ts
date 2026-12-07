import { OPERATOR_CITIES, type OperatorCity } from '@/app/operators/copy';

export const OPERATOR_SETUP_CENTS = 1_000_000;
export const OPERATOR_MONTHLY_CENTS = 9_900;
export const OPERATOR_CHECKOUT_TYPE = 'OPERATOR';

const CITY_VALUES = new Set<string>(OPERATOR_CITIES.map((city) => city.value));

export type OperatorLang = 'es' | 'en';

export type PricedLine = {
  unitAmount: number | null;
  quantity: number | null;
  currency: string | null;
  interval: string | null;
};

export type LineCheck = 'match' | 'mismatch' | 'incomplete';

export type OperatorBuyer = {
  name: string;
  email: string;
  phone: string;
  city: OperatorCity | '';
  lang: OperatorLang;
};

type CheckoutField = {
  key?: string;
  text?: { value?: string | null } | null;
  dropdown?: { value?: string | null } | null;
};

type CheckoutLike = {
  customer_details?: {
    email?: string | null;
    phone?: string | null;
    name?: string | null;
    individual_name?: string | null;
  } | null;
  custom_fields?: CheckoutField[] | null;
  metadata?: Record<string, string> | null;
};

const UTM_KEYS = ['utm_campaign', 'utm_source', 'utm_medium', 'utm_content'] as const;

export function isOperatorCity(value: string): value is OperatorCity {
  return CITY_VALUES.has(value);
}

export function sanitizeUtm(input: unknown): Record<string, string> {
  if (!input || typeof input !== 'object') return {};
  const source = input as Record<string, unknown>;
  const utm: Record<string, string> = {};
  for (const key of UTM_KEYS) {
    const value = source[key];
    if (typeof value !== 'string') continue;
    const cleaned = value.trim().replace(/[\r\n]/g, ' ').slice(0, 200);
    if (cleaned) utm[key] = cleaned;
  }
  return utm;
}

export function operatorCheckoutLineItems(priceIds: { setup: string; monthly: string } | null) {
  if (priceIds) {
    return [
      { price: priceIds.monthly, quantity: 1 },
      { price: priceIds.setup, quantity: 1 },
    ];
  }

  return [
    {
      quantity: 1,
      price_data: {
        currency: 'usd',
        unit_amount: OPERATOR_MONTHLY_CENTS,
        recurring: { interval: 'month' as const },
        product_data: {
          name: 'Operator monthly · Dueño a Dueño',
          description: 'CRM, Discord, and the weekly operator call',
          metadata: { type: OPERATOR_CHECKOUT_TYPE, role: 'monthly' },
        },
      },
    },
    {
      quantity: 1,
      price_data: {
        currency: 'usd',
        unit_amount: OPERATOR_SETUP_CENTS,
        product_data: {
          name: 'Operator setup · Dueño a Dueño',
          description: 'One-time territory setup, training, brand, and website',
          metadata: { type: OPERATOR_CHECKOUT_TYPE, role: 'setup' },
        },
      },
    },
  ];
}

export function isOperatorSetupPrice(price: {
  unit_amount: number | null;
  currency: string;
  recurring: { interval: string } | null;
}): boolean {
  return price.currency === 'usd' && price.unit_amount === OPERATOR_SETUP_CENTS && !price.recurring;
}

export function isOperatorMonthlyPrice(price: {
  unit_amount: number | null;
  currency: string;
  recurring: { interval: string } | null;
}): boolean {
  return price.currency === 'usd'
    && price.unit_amount === OPERATOR_MONTHLY_CENTS
    && price.recurring?.interval === 'month';
}

export function classifyOperatorLines(lines: PricedLine[]): LineCheck {
  if (lines.length === 0 || lines.some((line) => line.unitAmount == null || line.quantity == null || !line.currency)) {
    return 'incomplete';
  }
  if (lines.length !== 2) return 'mismatch';

  const setup = lines.filter((line) => !line.interval);
  const monthly = lines.filter((line) => line.interval === 'month');
  const matches = setup.length === 1
    && monthly.length === 1
    && setup[0].unitAmount === OPERATOR_SETUP_CENTS
    && setup[0].quantity === 1
    && setup[0].currency === 'usd'
    && monthly[0].unitAmount === OPERATOR_MONTHLY_CENTS
    && monthly[0].quantity === 1
    && monthly[0].currency === 'usd';

  return matches ? 'match' : 'mismatch';
}

function clean(value: string | null | undefined, max: number) {
  if (!value) return '';
  return value.trim().replace(/[\r\n]/g, ' ').slice(0, max);
}

export function readOperatorBuyer(session: CheckoutLike): OperatorBuyer {
  const details = session.customer_details;
  const territory = session.custom_fields?.find((field) => field.key === 'territory');
  const cityValue = clean(territory?.dropdown?.value, 40);
  const lang = session.metadata?.lang === 'en' ? 'en' : 'es';

  return {
    name: clean(details?.individual_name || details?.name, 120),
    email: clean(details?.email, 160).toLowerCase(),
    phone: clean(details?.phone, 40),
    city: isOperatorCity(cityValue) ? cityValue : '',
    lang,
  };
}

function metadataType(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = value as {
    metadata?: { type?: unknown } | null;
    parent?: { subscription_details?: { metadata?: { type?: unknown } | null } | null } | null;
  };
  if (typeof record.metadata?.type === 'string') return record.metadata.type;
  const nested = record.parent?.subscription_details?.metadata?.type;
  return typeof nested === 'string' ? nested : undefined;
}

const OPERATOR_EVENT_TYPES = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'customer.subscription.deleted',
  'customer.subscription.updated',
  'invoice.payment_failed',
]);

export function isOperatorStripeEvent(event: { type: string; data: { object: unknown } }): boolean {
  return OPERATOR_EVENT_TYPES.has(event.type) && metadataType(event.data.object) === OPERATOR_CHECKOUT_TYPE;
}

export function isAllowedAppOrigin(origin: string, configured: string | null): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') return true;
  if (url.protocol === 'https:' && (host === 'ownertodueno.com' || host.endsWith('.ownertodueno.com'))) {
    return true;
  }
  if (!configured) return false;
  try {
    return url.origin === new URL(configured).origin;
  } catch {
    return false;
  }
}

export function appOriginFromRequest(originHeader: string | null, configured: string | null): string {
  if (originHeader && isAllowedAppOrigin(originHeader, configured)) {
    return originHeader.replace(/\/$/, '');
  }
  if (configured) return configured.replace(/\/$/, '');
  return 'https://ownertodueno.com';
}

export function checkoutFieldCopy(lang: OperatorLang) {
  const spanish = lang !== 'en';
  return {
    locale: spanish ? 'es-419' as const : 'en' as const,
    submitMessage: spanish
      ? 'Hoy se cobra el setup de $10,000. La suscripción de $99 al mes empieza en este mismo checkout.'
      : 'Today you pay the $10,000 setup. The $99/month subscription starts in this same checkout.',
    territoryLabel: spanish ? 'Ciudad / territorio' : 'City / territory',
  };
}
