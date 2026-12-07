import type { Metadata } from 'next';
import Link from 'next/link';
import { OPERATORS_COPY, type Lang } from '../copy';
import OperatorStatusPage from '../status-page';
import { loadOperatorCheckoutReceipt } from '@/lib/operator-checkout-status';

type PageProps = {
  searchParams?: Promise<{ lang?: string; session_id?: string }>;
};

function resolveLang(lang?: string): Lang {
  return lang === 'en' ? 'en' : 'es';
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const t = OPERATORS_COPY[resolveLang(params?.lang)].success;
  const receipt = params?.session_id ? await loadOperatorCheckoutReceipt(params.session_id) : null;
  const title = receipt?.state === 'paid' ? t.title : t.pendingTitle;
  return {
    title: `${title} · Dueño a Dueño`,
    robots: { index: false, follow: false },
  };
}

export default async function OperatorSuccessPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const lang = resolveLang(params?.lang);
  const t = OPERATORS_COPY[lang].success;
  const receipt = params?.session_id ? await loadOperatorCheckoutReceipt(params.session_id) : null;
  const paid = receipt?.state === 'paid';
  const hello = paid && receipt.name ? t.hello.replace('{name}', receipt.name) : '';

  return (
    <OperatorStatusPage
      lang={lang}
      title={paid ? t.title : t.pendingTitle}
      body={hello ? `${hello} ${paid ? t.body : t.pendingBody}` : (paid ? t.body : t.pendingBody)}
    >
      <Link
        href={`/operators?lang=${lang}`}
        className="bg-[#f8ed1a] text-black font-black uppercase tracking-tight rounded-full px-8 py-4"
      >
        {t.back}
      </Link>
    </OperatorStatusPage>
  );
}
