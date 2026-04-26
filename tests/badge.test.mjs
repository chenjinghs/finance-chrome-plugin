import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

function installMock() {
  const storage = {};
  const badgeCalls = { setText: [], setBg: [] };
  globalThis.chrome = {
    storage: {
      local: {
        get: async (k) => {
          if (typeof k === 'string') return k in storage ? { [k]: storage[k] } : {};
          const out = {};
          for (const x of (Array.isArray(k) ? k : [])) if (x in storage) out[x] = storage[x];
          return out;
        },
        set: async (obj) => Object.assign(storage, obj),
      },
    },
    action: {
      setBadgeText: async (o) => badgeCalls.setText.push(o.text),
      setBadgeBackgroundColor: async (o) => badgeCalls.setBg.push(o.color),
    },
  };
  return { storage, badgeCalls };
}

let mock;
let badge;
beforeEach(async () => {
  mock = installMock();
  if (!badge) badge = await import('../background/badge.js');
});

test('incrementUnread: writes storage and badge text', async () => {
  const total = await badge.incrementUnread(3);
  assert.equal(total, 3);
  assert.equal(mock.storage.unreadCount, 3);
  assert.deepEqual(mock.badgeCalls.setText, ['3']);
});

test('incrementUnread: accumulates', async () => {
  await badge.incrementUnread(2);
  await badge.incrementUnread(5);
  assert.equal(mock.storage.unreadCount, 7);
});

test('incrementUnread: > 99 displays 99+', async () => {
  await badge.incrementUnread(150);
  assert.equal(mock.badgeCalls.setText.at(-1), '99+');
});

test('incrementUnread: 0/NaN/negative is noop', async () => {
  await badge.incrementUnread(0);
  await badge.incrementUnread(-3);
  await badge.incrementUnread(NaN);
  assert.equal(mock.storage.unreadCount, undefined);
  assert.equal(mock.badgeCalls.setText.length, 0);
});

test('clearUnread: zeros storage and clears badge', async () => {
  await badge.incrementUnread(5);
  await badge.clearUnread();
  assert.equal(mock.storage.unreadCount, 0);
  assert.equal(mock.badgeCalls.setText.at(-1), '');
});

test('syncBadgeFromStorage: empty storage → empty badge', async () => {
  await badge.syncBadgeFromStorage();
  assert.equal(mock.badgeCalls.setText.at(-1), '');
});

test('syncBadgeFromStorage: existing count → badge text', async () => {
  mock.storage.unreadCount = 7;
  await badge.syncBadgeFromStorage();
  assert.equal(mock.badgeCalls.setText.at(-1), '7');
});

test('incrementUnread: concurrent calls serialize (no lost update)', async () => {
  // 并发触发 5 次 +1。若无 queue,read-modify-write 交错会丢失更新。
  await Promise.all([
    badge.incrementUnread(1),
    badge.incrementUnread(1),
    badge.incrementUnread(1),
    badge.incrementUnread(1),
    badge.incrementUnread(1),
  ]);
  assert.equal(mock.storage.unreadCount, 5);
});

test('clearUnread vs incrementUnread: queued in order', async () => {
  // 先排 increment(3),再 clear,最后 increment(2) → 终态 = 2(clear 后只有最后一次 +2)
  const p1 = badge.incrementUnread(3);
  const p2 = badge.clearUnread();
  const p3 = badge.incrementUnread(2);
  await Promise.all([p1, p2, p3]);
  assert.equal(mock.storage.unreadCount, 2);
  assert.equal(mock.badgeCalls.setText.at(-1), '2');
});
