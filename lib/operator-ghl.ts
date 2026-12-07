import type { OperatorCity } from '@/app/operators/copy';
import { sanitizeUtm, type OperatorLang } from '@/lib/operator-billing';

const CITY_CRM: Record<OperatorCity, { label: string; city?: string; state?: string }> = {
  dallas: { label: 'Dallas, TX', city: 'Dallas', state: 'TX' },
  houston: { label: 'Houston, TX', city: 'Houston', state: 'TX' },
  atlanta: { label: 'Atlanta, GA', city: 'Atlanta', state: 'GA' },
  miami: { label: 'Miami, FL', city: 'Miami', state: 'FL' },
  other: { label: 'Otra ciudad' },
};

export type OperatorGhlKind = 'paid' | 'canceled' | 'payment_failed';

export type OperatorGhlInput = {
  kind: OperatorGhlKind;
  name: string;
  email: string;
  phone: string;
  city: OperatorCity | '';
  lang: OperatorLang;
  eventId: string;
  sessionId?: string;
  subscriptionId?: string;
  detail?: string;
  utm?: Record<string, string>;
};

export function operatorTagList(kind: OperatorGhlKind, city: OperatorCity | ''): string[] {
  const tags = kind === 'paid'
    ? ['operator-application', 'operator-paid']
    : kind === 'canceled'
      ? ['operator-subscription-canceled']
      : ['operator-payment-failed'];
  if (city) tags.push(`territory-${city}`);
  return tags;
}

export function territoryLabel(city: OperatorCity | ''): string {
  if (!city) return 'Unknown';
  return CITY_CRM[city].label;
}

export function buildOperatorNote(input: OperatorGhlInput): string {
  const heading = input.kind === 'paid'
    ? 'Operator paid checkout · /operators'
    : input.kind === 'canceled'
      ? 'Operator subscription canceled · /operators'
      : 'Operator payment failed · /operators';
  const utm = sanitizeUtm(input.utm);

  return [
    heading,
    `stripe_event:${input.eventId}`,
    `Language: ${input.lang}`,
    `Territory: ${territoryLabel(input.city)}`,
    input.detail ? `Status: ${input.detail}` : '',
    input.sessionId ? `Checkout: ${input.sessionId}` : '',
    input.subscriptionId ? `Subscription: ${input.subscriptionId}` : '',
    input.kind === 'paid' ? 'Setup: 10000 USD' : '',
    input.kind === 'paid' ? 'Monthly: 99 USD' : '',
    ...Object.entries(utm).map(([key, value]) => `${key}: ${value}`),
  ].filter(Boolean).join('\n');
}

function cityFields(city: OperatorCity | '') {
  if (!city) return {};
  const record = CITY_CRM[city];
  return {
    ...(record.city ? { city: record.city } : {}),
    ...(record.state ? { state: record.state } : {}),
  };
}

export function splitName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || 'Operator',
    lastName: parts.slice(1).join(' '),
  };
}

export async function upsertOperatorInGhl(input: OperatorGhlInput): Promise<void> {
  const ghlApiKey = process.env.GHL_ACCESS_TOKEN;
  const ghlLocationId = process.env.GHL_LOCATION_ID;
  if (!ghlApiKey || !ghlLocationId) {
    throw new Error('ghl_unconfigured');
  }

  const { firstName, lastName } = splitName(input.name);
  const note = buildOperatorNote(input);
  const marker = `stripe_event:${input.eventId}`;
  const contactRes = await fetch('https://services.leadconnectorhq.com/contacts/upsert', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ghlApiKey}`,
      Version: '2021-07-28',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      locationId: ghlLocationId,
      firstName,
      ...(lastName ? { lastName } : {}),
      name: input.name || firstName,
      email: input.email,
      ...(input.phone ? { phone: input.phone } : {}),
      ...cityFields(input.city),
      country: 'US',
      source: 'operator_paid',
      tags: operatorTagList(input.kind, input.city),
    }),
  });

  if (!contactRes.ok) {
    const errText = await contactRes.text();
    console.error('Operator GHL upsert failed:', contactRes.status, errText);
    throw new Error('ghl_rejected');
  }

  const contactData = await contactRes.json();
  const contactId = contactData?.contact?.id || contactData?.id;
  if (!contactId) return;

  if (await noteAlreadyStored(contactId, marker, ghlApiKey)) return;

  const noteRes = await fetch(`https://services.leadconnectorhq.com/contacts/${contactId}/notes`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ghlApiKey}`,
      Version: '2021-07-28',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ body: note }),
  });

  if (!noteRes.ok) {
    console.error('Operator GHL note failed:', noteRes.status, await noteRes.text());
    throw new Error('ghl_note_failed');
  }
}

async function noteAlreadyStored(contactId: string, marker: string, apiKey: string) {
  const notesRes = await fetch(`https://services.leadconnectorhq.com/contacts/${contactId}/notes`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Version: '2021-07-28',
    },
  });
  if (!notesRes.ok) return false;
  const data = await notesRes.json();
  const notes = Array.isArray(data?.notes) ? data.notes : Array.isArray(data) ? data : [];
  return notes.some((note: { body?: unknown }) => typeof note.body === 'string' && note.body.includes(marker));
}
