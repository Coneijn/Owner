export const OPERATOR_LANG_COOKIE = 'otd_lang';
export const HTML_LANG_HEADER = 'x-html-lang';

export type SiteLang = 'es' | 'en';

export function parseSiteLang(value: string | null | undefined): SiteLang | null {
  return value === 'en' || value === 'es' ? value : null;
}

export function isOperatorsPath(pathname: string): boolean {
  return pathname === '/operators' || pathname.startsWith('/operators/');
}

/**
 * Language rendered on /operators, /operators/success, and /operators/cancel.
 * The URL wins for this view, then a language saved by the toggle, then English.
 */
export function operatorsDisplayLang(
  queryLang: string | null | undefined,
  savedLang: string | null | undefined,
): SiteLang {
  return parseSiteLang(queryLang) ?? parseSiteLang(savedLang) ?? 'en';
}

/**
 * Language copied onto links that leave /operators.
 *
 * The toggle stores the choice in `otd_lang`. A bare /operators visit is English
 * only on this page, so those links stay on the site default (Spanish).
 * Stripe echoes `lang` onto the success and cancel URLs; that echo is not a choice.
 * On the landing page, an explicit `?lang=` (the toggle, or a shared link) does travel.
 */
export function operatorsLinkLang(
  pathname: string,
  queryLang: string | null | undefined,
  savedLang: string | null | undefined,
): SiteLang {
  if (pathname === '/operators') {
    return parseSiteLang(queryLang) ?? parseSiteLang(savedLang) ?? 'es';
  }
  return parseSiteLang(savedLang) ?? 'es';
}

/** Where the success page sends the visitor back without turning the default into a site-wide choice. */
export function operatorsReturnHref(lang: SiteLang, linkLang: SiteLang): string {
  if (lang === 'es') return '/operators?lang=es';
  if (linkLang === 'en') return '/operators?lang=en';
  return '/operators';
}

/**
 * `<html lang>` for the document.
 * Only operators routes follow the page language. Every other route stays Spanish,
 * which is what the root layout rendered before this page had its own default.
 */
export function documentLang(
  pathname: string,
  queryLang: string | null | undefined,
  savedLang: string | null | undefined,
): SiteLang {
  if (!isOperatorsPath(pathname)) return 'es';
  return operatorsDisplayLang(queryLang, savedLang);
}
