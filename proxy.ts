import NextAuth from 'next-auth';
import { authConfig } from './auth.config';
import { handleProxyRequest } from './lib/proxy-handler';

const { auth } = NextAuth(authConfig);

export default auth((req) => handleProxyRequest(req));

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|.*\\.png$).*)'],
};
