// dispatcher 是薄编排,用真实 badge+notifier + 模拟 chrome API。
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

function installMock() {
  const storage = {};
  const calls = { setText: [], create: [] };
  globalThis.chrome = {
    storage: { local: {
      get: async (k) => {
        if (Array.isArray(k)) {
          const out = {};
          for (const x of k) if (x in storage) out[x] = storage[x];
          return out;
        }
        return k in storage ? { [k]: storage[k] } : {};
      },
      set: async (o) => Object.assign(storage, o),
    } },
    action: {
      setBadgeText: async (o) => calls.setText.push(o.text),
      setBadgeBackgroundColor: async () => {},
    },
    notifications: { create: async (id, opts) => { calls.create.push({ id, opts }); return id; } },
    tabs: { create: async () => {} },
  };
  return { storage, calls };
}

const f = (id, important) => ({ id, important, time: '', type: 0, content: 'c', title: '', sourceLink: '' });

let mock;
let dispatcher;
beforeEach(async () => {
  mock = installMock();
  if (!dispatcher) dispatcher = await import('../background/dispatcher.js');
});

test('dispatchNewFlashes: empty → noop', async () => {
  await dispatcher.dispatchNewFlashes([]);
  assert.equal(mock.calls.setText.length, 0);
  assert.equal(mock.calls.create.length, 0);
});

test('dispatchNewFlashes: 3 mixed → badge=3, notify only ★≥2', async () => {
  await dispatcher.dispatchNewFlashes([f('a', 0), f('b', 2), f('c', 1)]);
  assert.equal(mock.storage.unreadCount, 3);
  assert.equal(mock.calls.setText.at(-1), '3');
  assert.equal(mock.calls.create.length, 1);
});

test('dispatchNewFlashes: all non-critical → badge increments, no notify', async () => {
  await dispatcher.dispatchNewFlashes([f('a', 0), f('b', 1)]);
  assert.equal(mock.calls.setText.at(-1), '2');
  assert.equal(mock.calls.create.length, 0);
});
