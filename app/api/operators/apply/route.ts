import { NextResponse } from 'next/server';
import { OPERATOR_CITIES, OPERATOR_EXPERIENCE, type OperatorCity, type OperatorExperience } from '@/app/operators/copy';

const CITY_VALUES = new Set<string>(OPERATOR_CITIES.map((city) => city.value));
const EXPERIENCE_VALUES = new Set<string>(OPERATOR_EXPERIENCE.map((item) => item.value));

const CITY_CRM: Record<OperatorCity, { label: string; city?: string; state?: string }> = {
  dallas: { label: 'Dallas, TX', city: 'Dallas', state: 'TX' },
  houston: { label: 'Houston, TX', city: 'Houston', state: 'TX' },
  atlanta: { label: 'Atlanta, GA', city: 'Atlanta', state: 'GA' },
  miami: { label: 'Miami, FL', city: 'Miami', state: 'FL' },
  other: { label: 'Otra ciudad' },
};

const EXPERIENCE_CRM: Record<OperatorExperience, string> = {
  business: 'Ninguna, pero tengo experiencia en negocios',
  investor: 'Inversionista',
  agent: 'Agente / broker con licencia',
  leadership: 'Ventas o liderazgo de equipos',
};

interface OperatorApplication {
  name?: string;
  phone?: string;
  email?: string;
  city?: string;
  experience?: string;
  about?: string;
  lang?: string;
  utm?: Record<string, string>;
}

function clean(value: unknown, max: number) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

export async function POST(req: Request) {
  let body: OperatorApplication;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const name = clean(body.name, 120);
  const phone = clean(body.phone, 40);
  const email = clean(body.email, 160).toLowerCase();
  const about = clean(body.about, 2000);
  const lang = body.lang === 'en' ? 'en' : 'es';
  const cityKey = clean(body.city, 40);
  const experienceKey = clean(body.experience, 40);

  if (!name || !phone || !email || !email.includes('@') || !CITY_VALUES.has(cityKey) || !EXPERIENCE_VALUES.has(experienceKey)) {
    return NextResponse.json({ error: 'missing_fields' }, { status: 400 });
  }

  const ghlApiKey = process.env.GHL_ACCESS_TOKEN;
  const ghlLocationId = process.env.GHL_LOCATION_ID;
  if (!ghlApiKey || !ghlLocationId) {
    console.warn('Operator application: GHL credentials are not configured.');
    return NextResponse.json({ error: 'crm_unconfigured' }, { status: 503 });
  }

  const city = CITY_CRM[cityKey as OperatorCity];
  const experience = EXPERIENCE_CRM[experienceKey as OperatorExperience];
  const nameParts = name.split(/\s+/);
  const firstName = nameParts[0];
  const lastName = nameParts.slice(1).join(' ');

  const utmEntries = body.utm && typeof body.utm === 'object'
    ? Object.entries(body.utm).filter(([key, value]) => key.startsWith('utm_') && typeof value === 'string' && value.trim())
    : [];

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
      name,
      email,
      phone,
      ...(city.city ? { city: city.city } : {}),
      ...(city.state ? { state: city.state } : {}),
      country: 'US',
      source: 'operator_application',
      tags: ['operator-application', `territory-${cityKey}`],
    }),
  });

  if (!contactRes.ok) {
    const errText = await contactRes.text();
    console.error('Operator application GHL upsert failed:', contactRes.status, errText);
    return NextResponse.json({ error: 'crm_rejected' }, { status: 502 });
  }

  const contactData = await contactRes.json();
  const contactId = contactData?.contact?.id || contactData?.id;

  if (contactId) {
    const note = [
      'Operator application · /operators',
      `Language: ${lang}`,
      `Territory: ${city.label}`,
      `Experience: ${experience}`,
      about ? `About: ${about}` : '',
      ...utmEntries.map(([key, value]) => `${key}: ${String(value).trim().slice(0, 200)}`),
    ].filter(Boolean).join('\n');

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
      console.error('Operator application note failed:', noteRes.status, await noteRes.text());
    }
  }

  return NextResponse.json({ success: true });
}
