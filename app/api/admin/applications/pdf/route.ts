import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { buildApplicationPdf } from '@/lib/applications/pdf';
import { normalizeApplication, type PdfKind } from '@/lib/applications/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KINDS = new Set<PdfKind>(['checklist', 'agreement', 'receipt']);

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user || session.user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const row = body && typeof body === 'object' ? (body as { kind?: unknown; data?: unknown }) : {};
  const kind = row.kind;
  if (typeof kind !== 'string' || !KINDS.has(kind as PdfKind)) {
    return NextResponse.json({ error: 'Unknown document' }, { status: 400 });
  }

  try {
    const data = normalizeApplication(row.data);
    const bytes = await buildApplicationPdf(kind as PdfKind, data);
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Application PDF generation failed', error);
    return NextResponse.json({ error: 'Could not generate the PDF' }, { status: 500 });
  }
}
