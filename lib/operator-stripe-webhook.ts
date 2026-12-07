import Stripe from 'stripe';
import {
  OPERATOR_CHECKOUT_TYPE,
  classifyOperatorLines,
  readOperatorBuyer,
  sanitizeUtm,
  type PricedLine,
} from '@/lib/operator-billing';
import { upsertOperatorInGhl, type OperatorGhlInput } from '@/lib/operator-ghl';

const STALE_MS = 60_000;

export type OperatorWebhookResult = { ok: true } | { ok: false; error: string };

export type OperatorWebhookDeps = {
  listLineItems: (sessionId: string) => Promise<PricedLine[]>;
  updateSubscription: (subscriptionId: string, metadata: Record<string, string>) => Promise<void>;
  retrieveCustomer: (customerId: string) => Promise<{ email: string; name: string; phone: string } | null>;
  upsertGhl: (input: OperatorGhlInput) => Promise<void>;
  claimEvent: (eventId: string, type: string) => Promise<'proceed' | 'duplicate'>;
  finishEvent: (eventId: string) => Promise<void>;
};

class OperatorEventInProgress extends Error {
  constructor() {
    super('operator_event_in_progress');
    this.name = 'OperatorEventInProgress';
  }
}

function prismaCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error && 'code' in error && typeof (error as { code: unknown }).code === 'string') {
    return (error as { code: string }).code;
  }
  return undefined;
}

let warnedMissingTable = false;

function warnMissingTable() {
  if (warnedMissingTable) return;
  warnedMissingTable = true;
  console.error('OperatorStripeEvent table is missing. Run `npx prisma migrate deploy`. Falling back to GHL note markers for idempotency.');
}

function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === 'string' ? value : value.id;
}

function metaString(metadata: Stripe.Metadata | null | undefined, key: string) {
  const value = metadata?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

export function createOperatorWebhookDeps(stripe: Stripe): OperatorWebhookDeps {
  return {
    async listLineItems(sessionId) {
      const list = await stripe.checkout.sessions.listLineItems(sessionId, {
        limit: 10,
        expand: ['data.price'],
      });
      return list.data.map((item) => ({
        unitAmount: item.price?.unit_amount ?? null,
        quantity: item.quantity,
        currency: item.price?.currency ?? null,
        interval: item.price?.recurring?.interval ?? null,
      }));
    },
    async updateSubscription(subscriptionId, metadata) {
      await stripe.subscriptions.update(subscriptionId, { metadata });
    },
    async retrieveCustomer(customerId) {
      const customer = await stripe.customers.retrieve(customerId);
      if (customer.deleted) return null;
      return {
        email: customer.email || '',
        name: customer.name || '',
        phone: customer.phone || '',
      };
    },
    upsertGhl: upsertOperatorInGhl,
    async claimEvent(eventId, type) {
      const prisma = (await import('@/prisma/client')).default;
      try {
        const existing = await prisma.operatorStripeEvent.findUnique({ where: { id: eventId } });
        if (existing?.status === 'done') return 'duplicate';
        if (existing?.status === 'processing') {
          if (Date.now() - existing.createdAt.getTime() < STALE_MS) throw new OperatorEventInProgress();
          return 'proceed';
        }
        await prisma.operatorStripeEvent.create({
          data: { id: eventId, type, status: 'processing' },
        });
        return 'proceed';
      } catch (error) {
        if (error instanceof OperatorEventInProgress) throw error;
        const code = prismaCode(error);
        if (code === 'P2002') {
          const existing = await prisma.operatorStripeEvent.findUnique({ where: { id: eventId } });
          if (existing?.status === 'done') return 'duplicate';
          throw new OperatorEventInProgress();
        }
        if (code === 'P2021') {
          warnMissingTable();
          return 'proceed';
        }
        throw error;
      }
    },
    async finishEvent(eventId) {
      const prisma = (await import('@/prisma/client')).default;
      try {
        await prisma.operatorStripeEvent.update({
          where: { id: eventId },
          data: { status: 'done', processedAt: new Date() },
        });
      } catch (error) {
        const code = prismaCode(error);
        if (code === 'P2021' || code === 'P2025') return;
        throw error;
      }
    },
  };
}

async function withClaim(
  event: Stripe.Event,
  deps: OperatorWebhookDeps,
  work: () => Promise<void>,
): Promise<OperatorWebhookResult> {
  try {
    const claim = await deps.claimEvent(event.id, event.type);
    if (claim === 'duplicate') return { ok: true };
    await work();
    await deps.finishEvent(event.id);
    return { ok: true };
  } catch (error) {
    if (error instanceof OperatorEventInProgress) {
      return { ok: false, error: 'in_progress' };
    }
    console.error('Operator Stripe sync failed:', event.id, event.type, error instanceof Error ? error.message : error);
    return { ok: false, error: 'operator_sync_failed' };
  }
}

export async function handleOperatorStripeEvent(
  event: Stripe.Event,
  deps: OperatorWebhookDeps,
): Promise<OperatorWebhookResult> {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      return handlePaidCheckout(event, deps);
    case 'customer.subscription.deleted':
      return handleSubscriptionSignal(event, deps, 'canceled');
    case 'customer.subscription.updated':
      return handleSubscriptionUpdated(event, deps);
    case 'invoice.payment_failed':
      return handleInvoiceFailed(event, deps);
    default:
      return { ok: true };
  }
}

async function handlePaidCheckout(event: Stripe.Event, deps: OperatorWebhookDeps): Promise<OperatorWebhookResult> {
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.metadata?.type !== OPERATOR_CHECKOUT_TYPE) return { ok: true };
  if (session.payment_status !== 'paid') return { ok: true };
  if (session.mode !== 'subscription') {
    console.error('AMOUNT_MISMATCH operator checkout mode', event.id, session.id);
    return { ok: true };
  }

  let lines: PricedLine[];
  try {
    lines = await deps.listLineItems(session.id);
  } catch (error) {
    console.error('Operator checkout line items unavailable:', event.id, error instanceof Error ? error.message : error);
    return { ok: false, error: 'line_items_unavailable' };
  }

  const verdict = classifyOperatorLines(lines);
  if (verdict === 'incomplete') {
    return { ok: false, error: 'line_items_incomplete' };
  }
  if (verdict === 'mismatch') {
    console.error('AMOUNT_MISMATCH operator checkout', event.id, session.id);
    return { ok: true };
  }

  const buyer = readOperatorBuyer(session);
  if (!buyer.email.includes('@')) {
    console.error('Paid operator checkout missing email:', event.id, session.id);
    return { ok: false, error: 'missing_email' };
  }

  const subscriptionId = idOf(session.subscription) || '';
  return withClaim(event, deps, async () => {
    await deps.upsertGhl({
      kind: 'paid',
      name: buyer.name,
      email: buyer.email,
      phone: buyer.phone,
      city: buyer.city,
      lang: buyer.lang,
      eventId: event.id,
      sessionId: session.id,
      subscriptionId,
      utm: sanitizeUtm(session.metadata),
    });

    if (!subscriptionId) return;
    const metadata: Record<string, string> = {
      type: OPERATOR_CHECKOUT_TYPE,
      email: buyer.email,
      lang: buyer.lang,
      checkout_session_id: session.id,
    };
    if (buyer.name) metadata.name = buyer.name;
    if (buyer.phone) metadata.phone = buyer.phone;
    if (buyer.city) metadata.city = buyer.city;
    await deps.updateSubscription(subscriptionId, metadata);
  });
}

async function handleSubscriptionUpdated(event: Stripe.Event, deps: OperatorWebhookDeps): Promise<OperatorWebhookResult> {
  const subscription = event.data.object as Stripe.Subscription;
  if (subscription.metadata?.type !== OPERATOR_CHECKOUT_TYPE) return { ok: true };
  if (subscription.status === 'past_due') {
    return handleSubscriptionSignal(event, deps, 'past_due');
  }
  if (subscription.status === 'canceled' || subscription.status === 'unpaid' || subscription.status === 'incomplete_expired') {
    return handleSubscriptionSignal(event, deps, 'canceled');
  }
  return { ok: true };
}

async function handleSubscriptionSignal(
  event: Stripe.Event,
  deps: OperatorWebhookDeps,
  reason: 'canceled' | 'past_due',
): Promise<OperatorWebhookResult> {
  const subscription = event.data.object as Stripe.Subscription;
  if (subscription.metadata?.type !== OPERATOR_CHECKOUT_TYPE) return { ok: true };

  let email = metaString(subscription.metadata, 'email');
  let name = metaString(subscription.metadata, 'name');
  let phone = metaString(subscription.metadata, 'phone');
  const city = metaString(subscription.metadata, 'city');
  const lang = subscription.metadata?.lang === 'en' ? 'en' : 'es';

  if (!email.includes('@')) {
    const customerId = idOf(subscription.customer);
    if (customerId) {
      const customer = await deps.retrieveCustomer(customerId);
      email = customer?.email || '';
      name = name || customer?.name || '';
      phone = phone || customer?.phone || '';
    }
  }

  if (!email.includes('@')) {
    console.error('Operator subscription event missing email:', event.id);
    return { ok: true };
  }

  const buyer = readOperatorBuyer({
    customer_details: { email, name, phone },
    custom_fields: city ? [{ key: 'territory', dropdown: { value: city } }] : [],
    metadata: { lang },
  });

  return withClaim(event, deps, () => deps.upsertGhl({
    kind: reason === 'past_due' ? 'payment_failed' : 'canceled',
    name: buyer.name,
    email: buyer.email,
    phone: buyer.phone,
    city: buyer.city,
    lang: buyer.lang,
    eventId: event.id,
    subscriptionId: subscription.id,
    detail: reason === 'past_due' ? subscription.status : 'canceled',
  }));
}

async function handleInvoiceFailed(event: Stripe.Event, deps: OperatorWebhookDeps): Promise<OperatorWebhookResult> {
  const invoice = event.data.object as Stripe.Invoice;
  const metadata = invoice.parent?.subscription_details?.metadata || null;
  if (metadata?.type !== OPERATOR_CHECKOUT_TYPE) return { ok: true };

  const email = metaString(metadata, 'email') || invoice.customer_email || '';
  if (!email.includes('@')) {
    console.error('Operator invoice.payment_failed missing email:', event.id);
    return { ok: true };
  }

  const city = metaString(metadata, 'city');
  const lang = metadata?.lang === 'en' ? 'en' : 'es';
  const buyer = readOperatorBuyer({
    customer_details: {
      email,
      name: metaString(metadata, 'name') || invoice.customer_name,
      phone: metaString(metadata, 'phone') || invoice.customer_phone,
    },
    custom_fields: city ? [{ key: 'territory', dropdown: { value: city } }] : [],
    metadata: { lang },
  });
  const subscriptionId = idOf(invoice.parent?.subscription_details?.subscription) || '';

  return withClaim(event, deps, () => deps.upsertGhl({
    kind: 'payment_failed',
    name: buyer.name,
    email: buyer.email,
    phone: buyer.phone,
    city: buyer.city,
    lang: buyer.lang,
    eventId: event.id,
    subscriptionId,
    detail: 'invoice_payment_failed',
  }));
}
