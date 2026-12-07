import Stripe from 'stripe';

export function constructStripeEvent(
  payload: string,
  signature: string | null,
  secret: string | undefined,
  stripe: Stripe,
): Stripe.Event {
  if (!secret || !signature) {
    throw new Error('Missing Stripe webhook signature');
  }
  return stripe.webhooks.constructEvent(payload, signature, secret);
}
