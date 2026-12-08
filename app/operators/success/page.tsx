import type { Metadata } from 'next';
import Link from 'next/link';
import { OPERATORS_COPY } from '../copy';
import { operatorsPageMetadata } from '../metadata';
import OperatorStatusPage from '../status-page';
import { loadOperatorCheckoutReceipt } from '@/lib/operator-checkout-status';
import { operatorsReturnHref } from '@/lib/operators-lang';
import { operatorsPageLang } from '@/lib/operators-request-lang';

type PageProps = {
  searchParams?: Promise<{ lang?: string; session_id?: string }>;
};

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const { lang } = await operatorsPageLang('/operators/success', params?.lang);
  const t = OPERATORS_COPY[lang].success;
  const receipt = params?.session_id ? await loadOperatorCheckoutReceipt(params.session_id) : null;
  const paid = receipt?.state === 'paid';
  const title = `${paid ? t.title : t.pendingTitle} · Dueño a Dueño`;
  const description = paid ? t.body : t.pendingBody;
  return operatorsPageMetadata(lang, {
    title,
    description,
    pathname: '/operators/success',
    index: false,
  });
}

export default async function OperatorSuccessPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const { lang, linkLang } = await operatorsPageLang('/operators/success', params?.lang);
  const t = OPERATORS_COPY[lang].success;
  const receipt = params?.session_id ? await loadOperatorCheckoutReceipt(params.session_id) : null;
  const paid = receipt?.state === 'paid';
  const hello = paid && receipt.name ? t.hello.replace('{name}', receipt.name) : '';

  return (
    <OperatorStatusPage
      lang={lang}
      linkLang={linkLang}
      title={paid ? t.title : t.pendingTitle}
      body={hello ? `${hello} ${paid ? t.body : t.pendingBody}` : (paid ? t.body : t.pendingBody)}
    >
      <Link
        href={operatorsReturnHref(lang, linkLang)}
        className="bg-[#f8ed1a] text-black font-black uppercase tracking-tight rounded-full px-8 py-4"
      >
        {t.back}
      </Link>
    </OperatorStatusPage>
  );
}
