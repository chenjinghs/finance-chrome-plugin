import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

function installMock() {
  const storage = {};
  const calls = { create: [], clear: [], tabs: [] };
  globalThis.chrome = {
    storage: { local: {
      get: async (k) => k in storage ? { [k]: storage[k] } : {},
      set: async (o) => Object.assign(storage, o),
    } },
    notifications: {
      create: async (id, opts) => { calls.create.push({ id, opts }); return id; },
      clear: async (id) => { calls.clear.push(id); return true; },
    },
    tabs: { create: async (o) => { calls.tabs.push(o.url); } },
  };
  return { storage, calls };
}

const f = (id, important, content = 'c-' + id, sourceLink = '') =>
  ({ id, important, time: '', type: 0, content, title: '', sourceLink });

let mock;
let notifier;
beforeEach(async () => {
  mock = installMock();
  if (!notifier) notifier = await import('../background/notifier.js');
});

test('notifyImportant: empty input is noop', async () => {
  await notifier.notifyImportant([]);
  await notifier.notifyImportant(null);
  assert.equal(mock.calls.create.length, 0);
});

test('notifyImportant: all important=0 → noop', async () => {
  await notifier.notifyImportant([f('1', 0), f('2', 0)]);
  assert.equal(mock.calls.create.length, 0);
});

test('notifyImportant: single ★≥2 → one notification', async () => {
  await notifier.notifyImportant([f('a', 2, '美联储维持利率不变')]);
  assert.equal(mock.calls.create.length, 1);
  assert.equal(mock.calls.create[0].id, 'jin10-critical-latest');
  assert.match(mock.calls.create[0].opts.title, /★★/);
  assert.match(mock.calls.create[0].opts.message, /美联储/);
});

test('notifyImportant: 3 critical → title contains (+2 条)', async () => {
  await notifier.notifyImportant([f('a', 2), f('b', 3), f('c', 2)]);
  assert.equal(mock.calls.create.length, 1);
  assert.match(mock.calls.create[0].opts.title, /\+2 条/);
});

test('notifyImportant: stores lastNotifiedFlash', async () => {
  await notifier.notifyImportant([f('top', 2, 'x', 'https://www.jin10.com/x')]);
  assert.equal(mock.storage.lastNotifiedFlash.id, 'top');
  assert.equal(mock.storage.lastNotifiedFlash.sourceLink, 'https://www.jin10.com/x');
});

test('onNotificationClicked: opens stored sourceLink', async () => {
  mock.storage.lastNotifiedFlash = { id: 'x', sourceLink: 'https://example.com/x' };
  await notifier.onNotificationClicked('jin10-critical-latest');
  assert.deepEqual(mock.calls.tabs, ['https://example.com/x']);
  assert.deepEqual(mock.calls.clear, ['jin10-critical-latest']);
});

test('onNotificationClicked: ignores foreign id', async () => {
  await notifier.onNotificationClicked('some-other-notification');
  assert.equal(mock.calls.tabs.length, 0);
});

test('onNotificationClicked: missing storage → fallback to homepage', async () => {
  await notifier.onNotificationClicked('jin10-critical-latest');
  assert.equal(mock.calls.tabs[0], 'https://www.jin10.com/');
});

test('notifyImportant: long content is truncated', async () => {
  const long = 'x'.repeat(500);
  await notifier.notifyImportant([f('a', 2, long)]);
  assert.ok(mock.calls.create[0].opts.message.length <= 200);
  assert.match(mock.calls.create[0].opts.message, /…$/);
});
