import type { Metadata } from 'next';
import type { SiteLang } from '@/lib/operators-lang';

export function operatorsPageMetadata(
  lang: SiteLang,
  opts: {
    title: string;
    description: string;
    pathname?: string;
    index?: boolean;
  },
): Metadata {
  const indexed = opts.index !== false;
  const base = opts.pathname ?? '/operators';
  const landing = lang === 'es' ? '/operators?lang=es' : '/operators';
  const url = indexed ? landing : (lang === 'es' ? `${base}?lang=es` : base);
  const locale = lang === 'en' ? 'en_US' : 'es_MX';

  return {
    title: opts.title,
    description: opts.description,
    alternates: {
      canonical: url,
      languages: indexed
        ? { en: '/operators', es: '/operators?lang=es' }
        : { en: base, es: `${base}?lang=es` },
    },
    openGraph: {
      title: opts.title,
      description: opts.description,
      url,
      locale,
    },
    twitter: {
      card: 'summary_large_image',
      title: opts.title,
      description: opts.description,
    },
    ...(indexed ? {} : { robots: { index: false, follow: false } }),
  };
}
