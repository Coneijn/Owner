import type { Metadata } from 'next';
import { OPERATORS_COPY, type Lang } from '../copy';
import OperatorCheckoutButton from '../checkout-button';
import OperatorStatusPage from '../status-page';

type PageProps = {
  searchParams?: Promise<{ lang?: string }>;
};

function resolveLang(lang?: string): Lang {
  return lang === 'en' ? 'en' : 'es';
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const t = OPERATORS_COPY[resolveLang(params?.lang)].cancel;
  return {
    title: `${t.title} · Dueño a Dueño`,
    robots: { index: false, follow: false },
  };
}

export default async function OperatorCancelPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const lang = resolveLang(params?.lang);
  const t = OPERATORS_COPY[lang].cancel;

  return (
    <OperatorStatusPage lang={lang} title={t.title} body={t.body}>
      <OperatorCheckoutButton
        lang={lang}
        className="bg-[#f8ed1a] text-black font-black uppercase tracking-tight rounded-full px-8 py-4 disabled:opacity-60"
      >
        {t.retry}
      </OperatorCheckoutButton>
    </OperatorStatusPage>
  );
}
