'use client';

import { OPERATOR_LANG_COOKIE, type SiteLang } from '@/lib/operators-lang';

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/** Remember a language the visitor actually picked (toggle or welcome modal). */
export function persistLangChoice(lang: SiteLang) {
  document.cookie = `${OPERATOR_LANG_COOKIE}=${lang}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax`;
}
