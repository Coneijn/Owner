import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';
import { authConfig } from './auth.config';
import { documentLang, HTML_LANG_HEADER, OPERATOR_LANG_COOKIE } from './lib/operators-lang';

const { auth } = NextAuth(authConfig);

export default auth((req) => {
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
});

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|.*\\.png$).*)'],
};
