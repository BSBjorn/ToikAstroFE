import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

let handler: (url: URL) => Response = () => new Response('Not found', { status: 404 });
const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL) =>
  handler(
    new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
  )) as typeof fetch;

const require = createRequire(import.meta.url);
const astroRequire = createRequire(require.resolve('astro/package.json'));
const { createServer } = await import(astroRequire.resolve('vite'));
const server = await createServer({
  configFile: false,
  root: process.cwd(),
  logLevel: 'silent',
  server: { middlewareMode: true, watch: null },
});
const { getArticleCategories } = await server.ssrLoadModule('/src/lib/strapi.ts');
const { purgeAll } = await server.ssrLoadModule('/src/lib/cache.ts');

after(async () => {
  await server.close();
  globalThis.fetch = originalFetch;
});

function respondWith(categories: string[]) {
  purgeAll();
  handler = () => Response.json({ data: categories.map((category) => ({ category })) });
}

test('returns only categories that have articles, deduplicated', async () => {
  respondWith(['nyhet', 'nyhet', 'vikings']);
  assert.deepEqual(await getArticleCategories(), [
    { value: 'nyhet', label: 'Nyhet' },
    { value: 'vikings', label: 'Vikings' },
  ]);
});

test('orders categories by the Strapi enum, not alphabetically', async () => {
  respondWith(['bredde', 'nyhet', 'kampreferat']);
  assert.deepEqual(await getArticleCategories(), [
    { value: 'nyhet', label: 'Nyhet' },
    { value: 'kampreferat', label: 'Kampreferat' },
    { value: 'bredde', label: 'Bredde' },
  ]);
});

test('capitalises categories missing from the label map', async () => {
  respondWith(['nytt']);
  assert.deepEqual(await getArticleCategories(), [{ value: 'nytt', label: 'Nytt' }]);
});

test('asks Strapi for only the category field', async () => {
  purgeAll();
  let requested: URL | undefined;
  handler = (url) => {
    requested = url;
    return Response.json({ data: [] });
  };
  assert.deepEqual(await getArticleCategories(), []);
  assert.equal(requested?.pathname, '/api/articles');
  assert.equal(requested?.searchParams.get('fields[0]'), 'category');
  assert.equal(requested?.searchParams.get('pagination[pageSize]'), '500');
});