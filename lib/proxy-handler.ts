import { NextResponse } from 'next/server';
import type { NextAuthRequest } from 'next-auth';
import { authConfig } from '../auth.config';
import { documentLang, HTML_LANG_HEADER, OPERATOR_LANG_COOKIE } from './operators-lang';

function loginRedirect(req: NextAuthRequest) {
  const signInPage = authConfig.pages?.signIn ?? '/login';
  const signInUrl = req.nextUrl.clone();
  signInUrl.pathname = signInPage;
  signInUrl.search = '';
  signInUrl.searchParams.set('callbackUrl', req.nextUrl.href);
  return NextResponse.redirect(signInUrl);
}

function withHtmlLang(req: NextAuthRequest) {
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(
    HTML_LANG_HEADER,
    documentLang(
      req.nextUrl.pathname,
      req.nextUrl.searchParams.get('lang'),
      req.cookies.get(OPERATOR_LANG_COOKIE)?.value,
    ),
  );
  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

/**
 * NextAuth v5 skips the default `authorized === false` login redirect when
 * `auth()` is given a custom callback. Re-run `auth.config.ts` rules here so
 * `/admin*` and `/chat*` stay protected, then keep the operators lang header.
 */
export async function handleProxyRequest(req: NextAuthRequest) {
  const authorized = authConfig.callbacks?.authorized
    ? await authConfig.callbacks.authorized({ request: req, auth: req.auth })
    : true;

  if (authorized instanceof Response) {
    return authorized;
  }

  if (!authorized) {
    return loginRedirect(req);
  }

  return withHtmlLang(req);
}
