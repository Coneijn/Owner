import type { Metadata } from 'next';
import { OPERATORS_COPY } from '../copy';
import { operatorsPageMetadata } from '../metadata';
import OperatorCheckoutButton from '../checkout-button';
import OperatorStatusPage from '../status-page';
import { operatorsPageLang } from '@/lib/operators-request-lang';

type PageProps = {
  searchParams?: Promise<{ lang?: string }>;
};

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const { lang } = await operatorsPageLang('/operators/cancel', params?.lang);
  const t = OPERATORS_COPY[lang].cancel;
  return operatorsPageMetadata(lang, {
    title: `${t.title} · Dueño a Dueño`,
    description: t.body,
    pathname: '/operators/cancel',
    index: false,
  });
}

export default async function OperatorCancelPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const { lang, linkLang } = await operatorsPageLang('/operators/cancel', params?.lang);
  const t = OPERATORS_COPY[lang].cancel;

  return (
    <OperatorStatusPage lang={lang} linkLang={linkLang} title={t.title} body={t.body}>
      <OperatorCheckoutButton
        lang={lang}
        className="bg-[#f8ed1a] text-black font-black uppercase tracking-tight rounded-full px-8 py-4 disabled:opacity-60"
      >
        {t.retry}
      </OperatorCheckoutButton>
    </OperatorStatusPage>
  );
}
