import assert from 'node:assert/strict';
import test from 'node:test';
import Stripe from 'stripe';
import {
  OPERATOR_MONTHLY_CENTS,
  OPERATOR_SETUP_CENTS,
  appOriginFromRequest,
  classifyOperatorLines,
  isAllowedAppOrigin,
  isOperatorStripeEvent,
  operatorCheckoutLineItems,
  readOperatorBuyer,
  sanitizeUtm,
} from './operator-billing';
import { buildOperatorNote, operatorTagList, splitName } from './operator-ghl';
import { constructStripeEvent } from './stripe-webhook';
import { handleOperatorStripeEvent, type OperatorWebhookDeps } from './operator-stripe-webhook';

const setupLine = {
  unitAmount: OPERATOR_SETUP_CENTS,
  quantity: 1,
  currency: 'usd',
  interval: null,
};
const monthlyLine = {
  unitAmount: OPERATOR_MONTHLY_CENTS,
  quantity: 1,
  currency: 'usd',
  interval: 'month',
};

test('inline checkout charges $10,000 once and $99 per month', () => {
  const items = operatorCheckoutLineItems(null);
  assert.equal(items.length, 2);
  const monthly = items[0];
  const setup = items[1];
  assert.equal('price_data' in monthly && monthly.price_data.unit_amount, 9900);
  assert.equal('price_data' in monthly && monthly.price_data.recurring?.interval, 'month');
  assert.equal('price_data' in setup && setup.price_data.unit_amount, 1_000_000);
  assert.equal('price_data' in setup && setup.price_data.recurring, undefined);
  assert.equal(
    items.reduce((sum, item) => sum + ('price_data' in item ? item.price_data.unit_amount : 0), 0),
    1_009_900,
  );
});

test('configured price ids are passed through without amounts on the session', () => {
  const items = operatorCheckoutLineItems({ setup: 'price_setup', monthly: 'price_month' });
  assert.deepEqual(items, [
    { price: 'price_month', quantity: 1 },
    { price: 'price_setup', quantity: 1 },
  ]);
});

test('line items match only the operator prices', () => {
  assert.equal(classifyOperatorLines([setupLine, monthlyLine]), 'match');
  assert.equal(classifyOperatorLines([monthlyLine, setupLine]), 'match');
  assert.equal(classifyOperatorLines([{ ...setupLine, unitAmount: 100 }, monthlyLine]), 'mismatch');
  assert.equal(classifyOperatorLines([{ ...monthlyLine, interval: 'year' }, setupLine]), 'mismatch');
  assert.equal(classifyOperatorLines([{ ...setupLine, unitAmount: null }, monthlyLine]), 'incomplete');
});

test('buyer fields come from Checkout and the territory dropdown', () => {
  const buyer = readOperatorBuyer({
    customer_details: {
      individual_name: '  Ana López ',
      email: ' Ana@Example.com ',
      phone: ' +15551212 ',
    },
    custom_fields: [{ key: 'territory', dropdown: { value: 'miami' } }],
    metadata: { lang: 'en', utm_source: 'ig' },
  });
  assert.deepEqual(buyer, {
    name: 'Ana López',
    email: 'ana@example.com',
    phone: '+15551212',
    city: 'miami',
    lang: 'en',
  });
  assert.equal(readOperatorBuyer({ custom_fields: [{ key: 'territory', dropdown: { value: 'nope' } }] }).city, '');
});

test('utm values are trimmed and limited to known keys', () => {
  assert.deepEqual(sanitizeUtm({ utm_source: ' ads ', utm_evil: 'x', utm_medium: 1 }), { utm_source: 'ads' });
});

test('operator events are recognized from checkout, subscription, and invoice metadata', () => {
  assert.equal(isOperatorStripeEvent({
    type: 'checkout.session.completed',
    data: { object: { metadata: { type: 'OPERATOR' } } },
  }), true);
  assert.equal(isOperatorStripeEvent({
    type: 'invoice.payment_failed',
    data: { object: { parent: { subscription_details: { metadata: { type: 'OPERATOR' } } } } },
  }), true);
  assert.equal(isOperatorStripeEvent({
    type: 'checkout.session.completed',
    data: { object: { metadata: { type: 'SALE' } } },
  }), false);
  assert.equal(isOperatorStripeEvent({
    type: 'charge.succeeded',
    data: { object: { metadata: { type: 'OPERATOR' } } },
  }), false);
});

test('paid operator tags keep the application tag and add operator-paid', () => {
  assert.deepEqual(operatorTagList('paid', 'dallas'), ['operator-application', 'operator-paid', 'territory-dallas']);
  assert.deepEqual(operatorTagList('canceled', ''), ['operator-subscription-canceled']);
  assert.deepEqual(operatorTagList('payment_failed', 'houston'), ['operator-payment-failed', 'territory-houston']);
  const note = buildOperatorNote({
    kind: 'paid',
    name: 'Ana López',
    email: 'ana@example.com',
    phone: '+1555',
    city: 'dallas',
    lang: 'es',
    eventId: 'evt_1',
    sessionId: 'cs_1',
    subscriptionId: 'sub_1',
    utm: { utm_source: 'ig' },
  });
  assert.match(note, /stripe_event:evt_1/);
  assert.match(note, /Territory: Dallas, TX/);
  assert.match(note, /Setup: 10000 USD/);
  assert.deepEqual(splitName('Ana López'), { firstName: 'Ana', lastName: 'López' });
});

test('success redirects stay on this site', () => {
  assert.equal(isAllowedAppOrigin('https://ownertodueno.com', null), true);
  assert.equal(isAllowedAppOrigin('https://evilownertodueno.com', null), false);
  assert.equal(isAllowedAppOrigin('https://ownertodueno.com.evil.com', null), false);
  assert.equal(appOriginFromRequest('https://evil.example', null), 'https://ownertodueno.com');
  assert.equal(appOriginFromRequest('http://localhost:3000', null), 'http://localhost:3000');
});

test('webhook signatures are verified with STRIPE_WEBHOOK_SECRET', () => {
  const stripe = new Stripe('sk_test_placeholder', { apiVersion: '2026-03-25.dahlia' });
  const payload = JSON.stringify({
    id: 'evt_test_signature',
    object: 'event',
    type: 'checkout.session.completed',
    data: { object: { id: 'cs_test_signature' } },
  });
  const header = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: 'whsec_right',
  } as Parameters<typeof stripe.webhooks.generateTestHeaderString>[0]);
  const event = constructStripeEvent(payload, header, 'whsec_right', stripe);
  assert.equal(event.id, 'evt_test_signature');
  assert.throws(() => constructStripeEvent(payload, header, 'whsec_wrong', stripe));
  assert.throws(() => constructStripeEvent(payload, null, 'whsec_right', stripe));
});

function paidEvent(id = 'evt_paid') {
  return {
    id,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_paid',
        mode: 'subscription',
        payment_status: 'paid',
        subscription: 'sub_test',
        metadata: { type: 'OPERATOR', lang: 'es', utm_source: 'ig' },
        customer_details: {
          individual_name: 'Ana López',
          email: 'ana@example.com',
          phone: '+15551212',
        },
        custom_fields: [{ key: 'territory', dropdown: { value: 'miami' } }],
      },
    },
  } as unknown as Stripe.Event;
}

test('a paid checkout syncs the buyer once and ignores a duplicate event', async () => {
  const seen = new Set<string>();
  const upserts: string[] = [];
  const metadataWrites: Record<string, string>[] = [];
  const deps: OperatorWebhookDeps = {
    listLineItems: async () => [setupLine, monthlyLine],
    updateSubscription: async (_id, metadata) => {
      metadataWrites.push(metadata);
    },
    retrieveCustomer: async () => null,
    upsertGhl: async (input) => {
      upserts.push(`${input.kind}:${input.email}:${input.city}`);
    },
    claimEvent: async (eventId) => {
      if (seen.has(eventId)) return 'duplicate';
      seen.add(eventId);
      return 'proceed';
    },
    finishEvent: async () => undefined,
  };

  const first = await handleOperatorStripeEvent(paidEvent(), deps);
  const second = await handleOperatorStripeEvent(paidEvent(), deps);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.deepEqual(upserts, ['paid:ana@example.com:miami']);
  assert.equal(metadataWrites[0]?.type, 'OPERATOR');
  assert.equal(metadataWrites[0]?.city, 'miami');
  assert.equal(metadataWrites.length, 1);
});

test('unpaid, mismatched, and failed payments do not mark a buyer as paid', async () => {
  const upserts: string[] = [];
  const deps: OperatorWebhookDeps = {
    listLineItems: async () => [{ ...setupLine, unitAmount: 100 }, monthlyLine],
    updateSubscription: async () => undefined,
    retrieveCustomer: async () => null,
    upsertGhl: async (input) => {
      upserts.push(input.kind);
    },
    claimEvent: async () => 'proceed',
    finishEvent: async () => undefined,
  };

  const unpaid = paidEvent('evt_unpaid');
  (unpaid.data.object as { payment_status: string }).payment_status = 'unpaid';
  assert.equal((await handleOperatorStripeEvent(unpaid, deps)).ok, true);

  const mismatch = await handleOperatorStripeEvent(paidEvent('evt_bad_amount'), deps);
  assert.equal(mismatch.ok, true);

  const failed = await handleOperatorStripeEvent({
    id: 'evt_invoice',
    type: 'invoice.payment_failed',
    data: {
      object: {
        customer_email: 'ana@example.com',
        customer_name: 'Ana López',
        customer_phone: '+1555',
        parent: {
          subscription_details: {
            subscription: 'sub_test',
            metadata: { type: 'OPERATOR', email: 'ana@example.com', city: 'atlanta', lang: 'es' },
          },
        },
      },
    },
  } as unknown as Stripe.Event, {
    ...deps,
    listLineItems: async () => [setupLine, monthlyLine],
  });
  assert.equal(failed.ok, true);

  const canceled = await handleOperatorStripeEvent({
    id: 'evt_cancel',
    type: 'customer.subscription.deleted',
    data: {
      object: {
        id: 'sub_test',
        customer: 'cus_test',
        metadata: { type: 'OPERATOR', email: 'ana@example.com', name: 'Ana López', phone: '+1555', city: 'atlanta', lang: 'es' },
      },
    },
  } as unknown as Stripe.Event, deps);

  assert.equal(canceled.ok, true);
  assert.deepEqual(upserts, ['payment_failed', 'canceled']);
});

test('a GHL failure is retryable and does not finish the event', async () => {
  let finished = false;
  const result = await handleOperatorStripeEvent(paidEvent('evt_ghl'), {
    listLineItems: async () => [setupLine, monthlyLine],
    updateSubscription: async () => undefined,
    retrieveCustomer: async () => null,
    upsertGhl: async () => {
      throw new Error('ghl down');
    },
    claimEvent: async () => 'proceed',
    finishEvent: async () => {
      finished = true;
    },
  });
  assert.deepEqual(result, { ok: false, error: 'operator_sync_failed' });
  assert.equal(finished, false);
});
