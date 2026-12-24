#!/usr/bin/env node

/**
 * Post-deploy smoke check for Owner.
 *
 * Hits a target BASE_URL with no cookies or session and verifies:
 * - /admin* routes are not anonymously readable
 * - public pages still return 200
 * - /operators still renders lang="en"
 *
 * Usage:
 *   BASE_URL=https://ownertodueno.com node scripts/healthcheck.mjs
 *   node scripts/healthcheck.mjs https://ownertodueno.com
 */

const DEFAULT_BASE_URL = 'https://ownertodueno.com';
const TIMEOUT_MS = 15_000;

const ADMIN_PATHS = [
  '/admin',
  '/admin/buyers',
  '/admin/sellers',
  '/admin/creditos',
  '/admin/UserCreator',
];

const PUBLIC_PATHS = ['/', '/login', '/operators'];

function resolveBaseUrl() {
  const raw = (process.argv[2] || process.env.BASE_URL || DEFAULT_BASE_URL).trim();
  if (!raw) {
    throw new Error('BASE_URL is empty');
  }
  return raw.replace(/\/+$/, '');
}

function joinUrl(baseUrl, path) {
  return `${baseUrl}${path}`;
}

function redirectPathname(location, baseUrl) {
  if (!location) return null;
  try {
    return new URL(location, `${baseUrl}/`).pathname;
  } catch {
    return null;
  }
}

async function fetchAnonymous(url) {
  return fetch(url, {
    method: 'GET',
    redirect: 'manual',
    credentials: 'omit',
    headers: {
      Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

function isLoginRedirect(status, location, baseUrl) {
  if (status !== 307 && status !== 302) return false;
  return redirectPathname(location, baseUrl) === '/login';
}

async function checkAdminPath(baseUrl, path) {
  const url = joinUrl(baseUrl, path);
  const response = await fetchAnonymous(url);
  const location = response.headers.get('location');
  const status = response.status;

  if (status === 200) {
    return {
      ok: false,
      path,
      detail: `returned 200 without a session (unauthenticated access)`,
    };
  }

  if (status === 401 || status === 403) {
    return { ok: true, path, detail: `returned ${status}` };
  }

  if (isLoginRedirect(status, location, baseUrl)) {
    return {
      ok: true,
      path,
      detail: `returned ${status} to ${location}`,
    };
  }

  const locationNote = location ? `, Location: ${location}` : '';
  return {
    ok: false,
    path,
    detail: `expected 307/302 to /login or 401/403, got ${status}${locationNote}`,
  };
}

async function checkPublicPath(baseUrl, path) {
  const url = joinUrl(baseUrl, path);
  const response = await fetchAnonymous(url);
  const status = response.status;

  if (status !== 200) {
    const location = response.headers.get('location');
    const locationNote = location ? `, Location: ${location}` : '';
    return {
      ok: false,
      path,
      detail: `expected 200, got ${status}${locationNote}`,
    };
  }

  if (path === '/operators') {
    const html = await response.text();
    if (!html.includes('lang="en"')) {
      return {
        ok: false,
        path,
        detail: 'returned 200 but HTML did not contain lang="en"',
      };
    }
    return { ok: true, path, detail: 'returned 200 and HTML contains lang="en"' };
  }

  return { ok: true, path, detail: 'returned 200' };
}

async function runCheck(label, fn) {
  try {
    return await fn();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, path: label, detail: `request failed: ${message}` };
  }
}

async function main() {
  const baseUrl = resolveBaseUrl();
  console.log(`Healthcheck against ${baseUrl} (no cookies/session)`);

  const results = [];

  for (const path of ADMIN_PATHS) {
    results.push(await runCheck(path, () => checkAdminPath(baseUrl, path)));
  }

  for (const path of PUBLIC_PATHS) {
    results.push(await runCheck(path, () => checkPublicPath(baseUrl, path)));
  }

  const failures = results.filter((result) => !result.ok);

  for (const result of results) {
    const mark = result.ok ? 'PASS' : 'FAIL';
    console.log(`${mark} ${result.path}: ${result.detail}`);
  }

  if (failures.length > 0) {
    console.error('');
    console.error(`Healthcheck failed: ${failures.length} of ${results.length} checks`);
    for (const failure of failures) {
      console.error(`- ${failure.path}: ${failure.detail}`);
    }
    process.exit(1);
  }

  console.log('');
  console.log(`Healthcheck passed: ${results.length} checks`);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Healthcheck failed: ${message}`);
  process.exit(1);
});
