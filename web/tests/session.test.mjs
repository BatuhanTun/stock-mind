import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: "export * from './auth'; export * from './client';",
    resolveDir: new URL('../src/api/', import.meta.url).pathname,
  },
  bundle: true,
  format: 'esm',
  define: { 'import.meta.env.VITE_API_BASE_URL': '""' },
  write: false,
});
const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const request = api.createAuthenticatedRequest('/api', 'Request failed');
const token = (exp) => 'header.' + btoa(JSON.stringify({ exp })) + '.signature';
const user = { id: '1', username: 'test' };
const expired = { user, accessToken: token(1), refreshToken: 'session.old' };
const tokens = { accessToken: token(Date.now() / 1000 + 3600), refreshToken: 'session.new' };

function storage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

beforeEach(() => {
  Object.defineProperties(globalThis, {
    sessionStorage: { configurable: true, value: storage() },
    localStorage: { configurable: true, value: storage() },
    window: { configurable: true, value: new EventTarget() },
  });
  sessionStorage.setItem(api.AUTH_STORAGE_KEY, JSON.stringify(expired));
});

test('concurrent page and API checks share rotation and keep session storage', async () => {
  let refreshes = 0;
  globalThis.fetch = async (url, options) => {
    if (url === '/api/auth/refresh') {
      refreshes++;
      assert.deepEqual(JSON.parse(options.body), { refreshToken: expired.refreshToken });
      return Response.json(tokens);
    }
    assert.equal(options.headers.Authorization, 'Bearer ' + tokens.accessToken);
    return Response.json([]);
  };
  await Promise.all([api.ensureSession(), request('/users'), request('/products')]);
  assert.equal(refreshes, 1);
  assert.deepEqual(api.getStoredAuth(), { ...tokens, user });
  assert.equal(localStorage.getItem(api.AUTH_STORAGE_KEY), null);
});

test('401 retries once and late responses reuse the rotated token', async () => {
  api.clearStoredAuth();
  const original = { ...expired, accessToken: token(Date.now() / 1000 + 100) };
  localStorage.setItem(api.AUTH_STORAGE_KEY, JSON.stringify(original));
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push(url);
    if (url === '/api/auth/refresh') return Response.json(tokens);
    assert.equal(options.body, '{}');
    return Response.json({}, { status: calls.length === 1 ? 401 : 200 });
  };
  await request('/products', { method: 'POST', body: '{}' });
  await api.ensureSession(original);
  assert.deepEqual(calls, ['/api/products', '/api/auth/refresh', '/api/products']);
  assert.equal(JSON.parse(localStorage.getItem(api.AUTH_STORAGE_KEY)).refreshToken, tokens.refreshToken);
});

test('temporary failure preserves session, rejected refresh expires it', async () => {
  let events = 0;
  window.addEventListener(api.SESSION_EXPIRED, () => events++);
  globalThis.fetch = async () => new Response(null, { status: 503 });
  await assert.rejects(api.ensureSession(), { status: 503 });
  assert.deepEqual(api.getStoredAuth(), expired);
  assert.equal(events, 0);
  globalThis.fetch = async () => new Response(null, { status: 401 });
  await assert.rejects(api.ensureSession(), { status: 401 });
  assert.equal(api.getStoredAuth(), null);
  assert.equal(events, 1);
});

test('a pending refresh cannot restore a cleared session', async () => {
  globalThis.fetch = async () => {
    api.clearStoredAuth();
    return Response.json(tokens);
  };
  await assert.rejects(api.ensureSession(), /Session changed/);
  assert.equal(api.getStoredAuth(), null);
});
