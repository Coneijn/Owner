import { cookies } from 'next/headers';
import {
  OPERATOR_LANG_COOKIE,
  operatorsDisplayLang,
  operatorsLinkLang,
  parseSiteLang,
  type SiteLang,
} from './operators-lang';

export async function operatorsPageLang(
  pathname: string,
  queryLang?: string,
): Promise<{ lang: SiteLang; linkLang: SiteLang }> {
  const saved = parseSiteLang((await cookies()).get(OPERATOR_LANG_COOKIE)?.value);
  return {
    lang: operatorsDisplayLang(queryLang, saved),
    linkLang: operatorsLinkLang(pathname, queryLang, saved),
  };
}
