import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchLatestFlashes } from '../background/jin10-source.js';

const realFetch = globalThis.fetch;

function mockFetch({ ok = true, status = 200, body = '' }) {
  globalThis.fetch = async () => ({
    ok,
    status,
    text: async () => body,
  });
}

function restoreFetch() {
  globalThis.fetch = realFetch;
}

test('parse normal payload', async () => {
  mockFetch({
    body:
      'var newest = [{"id":"x","time":"2026-04-25 10:00:00","type":0,"important":1,"data":{"content":"hi","title":"t","source_link":"u"}}];',
  });
  const out = await fetchLatestFlashes();
  restoreFetch();
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'x');
  assert.equal(out[0].important, 1);
  assert.equal(out[0].content, 'hi');
  assert.equal(out[0].title, 't');
  assert.equal(out[0].sourceLink, 'u');
});

test('parse empty array', async () => {
  mockFetch({ body: 'var newest = [];' });
  const out = await fetchLatestFlashes();
  restoreFetch();
  assert.equal(out.length, 0);
});

test('parse multiline payload', async () => {
  mockFetch({
    body:
      'var newest = [\n  {"id":"a","time":"2026-04-25 10:00:00","type":0,"important":0,"data":{"content":"x"}},\n  {"id":"b","time":"2026-04-25 10:00:01","type":0,"important":2,"data":{"content":"y"}}\n];',
  });
  const out = await fetchLatestFlashes();
  restoreFetch();
  assert.equal(out.length, 2);
  assert.equal(out[1].important, 2);
});

test('parse shell mismatch throws', async () => {
  mockFetch({ body: '<html>error</html>' });
  await assert.rejects(fetchLatestFlashes, /shell mismatch/);
  restoreFetch();
});

test('parse HTTP 503 throws', async () => {
  mockFetch({ ok: false, status: 503, body: '' });
  await assert.rejects(fetchLatestFlashes, /HTTP 503/);
  restoreFetch();
});

test('normalize handles missing fields', async () => {
  mockFetch({ body: 'var newest = [{"id":"z"}];' });
  const out = await fetchLatestFlashes();
  restoreFetch();
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'z');
  assert.equal(out[0].content, '');
  assert.equal(out[0].title, '');
  assert.equal(out[0].important, 0);
});

test('normalize drops items without id', async () => {
  mockFetch({ body: 'var newest = [{"id":""},{"id":"ok","data":{"content":"c"}}];' });
  const out = await fetchLatestFlashes();
  restoreFetch();
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'ok');
});
