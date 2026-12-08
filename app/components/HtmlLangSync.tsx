'use client';

import { useLayoutEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { OPERATOR_LANG_COOKIE, documentLang } from '@/lib/operators-lang';

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/** Keeps `<html lang>` aligned after client navigations. The root layout does not re-render. */
export default function HtmlLangSync() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useLayoutEffect(() => {
    document.documentElement.lang = documentLang(
      pathname,
      searchParams.get('lang'),
      readCookie(OPERATOR_LANG_COOKIE),
    );
  }, [pathname, searchParams]);

  return null;
}
