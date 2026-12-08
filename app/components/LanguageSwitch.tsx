'use client';

import { useSearchParams, usePathname, useRouter } from 'next/navigation';
import { type SiteLang } from '@/lib/operators-lang';
import { persistLangChoice } from './persist-lang';

export default function LanguageSwitch({ lang }: { lang: SiteLang }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const { replace } = useRouter();

  const nextLang: SiteLang = lang === 'es' ? 'en' : 'es';

  const toggleLanguage = () => {
    persistLangChoice(nextLang);
    const params = new URLSearchParams(searchParams);
    params.set('lang', nextLang);
    replace(`${pathname}?${params.toString()}`);
  };

  return (
    <button
      onClick={toggleLanguage}
      className="
        px-5 py-3
        rounded-full
        border-4 border-[#529e14]
        bg-yellow-300
        text-black
        text-lg font-semibold
        hover:bg-yellow-50
        transition-colors
      "
    >
      {nextLang === 'en' ? 'English' : 'Español'}
    </button>
  );
}
