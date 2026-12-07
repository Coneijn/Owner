import { cache } from 'react';
import Stripe from 'stripe';
import { OPERATOR_CHECKOUT_TYPE } from '@/lib/operator-billing';

const STRIPE_API_VERSION = '2026-03-25.dahlia';

export type OperatorReceipt = {
  state: 'paid' | 'pending';
  name: string;
};

export const loadOperatorCheckoutReceipt = cache(async (sessionId: string): Promise<OperatorReceipt | null> => {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId) || sessionId.length > 255) return null;
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) return null;

  try {
    const stripe = new Stripe(secret, { apiVersion: STRIPE_API_VERSION });
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.metadata?.type !== OPERATOR_CHECKOUT_TYPE) return null;
    const name = (session.customer_details?.individual_name || session.customer_details?.name || '').trim().slice(0, 120);
    if (session.payment_status === 'paid') return { state: 'paid', name };
    return { state: 'pending', name: '' };
  } catch (error) {
    console.error('Operator success page could not read Checkout:', error instanceof Error ? error.message : error);
    return null;
  }
});
