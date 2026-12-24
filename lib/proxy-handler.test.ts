import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import type { Session } from 'next-auth';
import type { NextAuthRequest } from 'next-auth';
import { handleProxyRequest } from './proxy-handler';
import { HTML_LANG_HEADER } from './operators-lang';

function makeRequest(
  path: string,
  auth: Session | null,
  cookie?: string,
): NextAuthRequest {
  const headers = new Headers();
  if (cookie) headers.set('cookie', cookie);
  const req = new NextRequest(`http://localhost:3000${path}`, { headers }) as NextAuthRequest;
  req.auth = auth;
  return req;
}

function session(role: string, profiles: string[] = []): Session {
  return {
    expires: '2099-01-01T00:00:00.000Z',
    user: {
      id: 'user-1',
      role,
      profiles,
      email: 'user@example.com',
      name: 'Test User',
    },
  };
}

function redirectLocation(response: Response) {
  return response.headers.get('location');
}

function htmlLang(response: Response) {
  return response.headers.get(`x-middleware-request-${HTML_LANG_HEADER}`);
}

test('unauthenticated GET /admin redirects to /login', async () => {
  const response = await handleProxyRequest(makeRequest('/admin', null));
  assert.equal(response.status, 307);
  const location = redirectLocation(response);
  assert.ok(location);
  const url = new URL(location);
  assert.equal(url.pathname, '/login');
  assert.equal(url.searchParams.get('callbackUrl'), 'http://localhost:3000/admin');
});

test('unauthenticated GET /admin/buyers redirects to /login', async () => {
  const response = await handleProxyRequest(makeRequest('/admin/buyers', null));
  assert.equal(response.status, 307);
  const location = redirectLocation(response);
  assert.ok(location);
  const url = new URL(location);
  assert.equal(url.pathname, '/login');
  assert.equal(url.searchParams.get('callbackUrl'), 'http://localhost:3000/admin/buyers');
});

test('authenticated non-ADMIN user on /admin is redirected away', async () => {
  const response = await handleProxyRequest(
    makeRequest('/admin', session('USER', ['BUYER'])),
  );
  assert.ok(response.status === 307 || response.status === 302);
  const location = redirectLocation(response);
  assert.ok(location);
  assert.equal(new URL(location).pathname, '/buyersDashboard');
});

test('authenticated ADMIN user on /admin is allowed through', async () => {
  const response = await handleProxyRequest(makeRequest('/admin', session('ADMIN')));
  assert.equal(response.status, 200);
  assert.equal(redirectLocation(response), null);
  assert.equal(htmlLang(response), 'es');
});

test('/operators sets x-html-lang en on first visit and / sets es', async () => {
  const operators = await handleProxyRequest(makeRequest('/operators', null));
  assert.equal(operators.status, 200);
  assert.equal(htmlLang(operators), 'en');

  const operatorsEs = await handleProxyRequest(makeRequest('/operators?lang=es', null));
  assert.equal(htmlLang(operatorsEs), 'es');

  const operatorsSavedEs = await handleProxyRequest(
    makeRequest('/operators', null, 'otd_lang=es'),
  );
  assert.equal(htmlLang(operatorsSavedEs), 'es');

  const home = await handleProxyRequest(makeRequest('/', null));
  assert.equal(home.status, 200);
  assert.equal(htmlLang(home), 'es');
});

test('unauthenticated GET /chat redirects to /login', async () => {
  const response = await handleProxyRequest(makeRequest('/chat', null));
  assert.equal(response.status, 307);
  const location = redirectLocation(response);
  assert.ok(location);
  assert.equal(new URL(location).pathname, '/login');
});
