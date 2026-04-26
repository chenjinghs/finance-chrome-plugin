import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Install chrome.storage.local mock BEFORE importing store.js
function installStorageMock() {
  const data = {};
  globalThis.chrome = {
    storage: {
      local: {
        get: async (keys) => {
          if (Array.isArray(keys)) {
            const out = {};
            for (const k of keys) if (k in data) out[k] = data[k];
            return out;
          }
          return { ...data };
        },
        set: async (obj) => {
          Object.assign(data, obj);
        },
      },
    },
  };
  return data;
}

let storageData;
let store;

beforeEach(async () => {
  storageData = installStorageMock();
  // Re-import fresh each test would require cache busting; store.js has no module state, so single import is fine.
  if (!store) store = await import('../background/store.js');
});

function makeFlash(id, important = 0) {
  return {
    id,
    time: '2026-04-25 10:00:00',
    type: 0,
    important,
    content: 'c-' + id,
    title: '',
    sourceLink: '',
  };
}

test('mergeIncoming: empty input returns added=0', async () => {
  const r = await store.mergeIncoming([]);
  assert.equal(r.added, 0);
});

test('mergeIncoming: 3 fresh items', async () => {
  const r = await store.mergeIncoming([makeFlash('003'), makeFlash('001'), makeFlash('002')]);
  assert.equal(r.added, 3);
  assert.equal(r.maxId, '003');
  assert.equal(storageData.flashes.length, 3);
  assert.equal(storageData.flashes[0].id, '003');
  assert.equal(storageData.flashes[2].id, '001');
});

test('mergeIncoming: dedup on second feed of same batch', async () => {
  const batch = [makeFlash('001'), makeFlash('002')];
  await store.mergeIncoming(batch);
  const r = await store.mergeIncoming(batch);
  assert.equal(r.added, 0);
  assert.equal(storageData.flashes.length, 2);
});

test('mergeIncoming: rejects ids <= prevMaxId', async () => {
  await store.mergeIncoming([makeFlash('010')]);
  const r = await store.mergeIncoming([makeFlash('005'), makeFlash('010')]);
  assert.equal(r.added, 0);
  assert.equal(storageData.flashes.length, 1);
});

test('mergeIncoming: truncate to 200', async () => {
  const big = [];
  for (let i = 0; i < 250; i++) {
    big.push(makeFlash(String(i).padStart(20, '0')));
  }
  const r = await store.mergeIncoming(big);
  assert.equal(r.added, 250);
  assert.equal(storageData.flashes.length, 200);
  // newest in front
  assert.equal(storageData.flashes[0].id, '00000000000000000249');
  assert.equal(storageData.flashes[199].id, '00000000000000000050');
});

test('readState: defaults when empty', async () => {
  const s = await store.readState();
  assert.deepEqual(s.flashes, []);
  assert.equal(s.maxId, '');
});

test('mergeIncoming: incremental merge keeps order', async () => {
  await store.mergeIncoming([makeFlash('001'), makeFlash('002')]);
  await store.mergeIncoming([makeFlash('003')]);
  assert.equal(storageData.flashes[0].id, '003');
  assert.equal(storageData.maxId, '003');
});

test('mergeIncoming: returns fresh array sorted desc (Phase 4 contract)', async () => {
  const r = await store.mergeIncoming([makeFlash('001'), makeFlash('003'), makeFlash('002')]);
  assert.equal(r.fresh.length, 3);
  assert.deepEqual(r.fresh.map((f) => f.id), ['003', '002', '001']);
});

test('mergeIncoming: empty input returns fresh=[]', async () => {
  const r = await store.mergeIncoming([]);
  assert.deepEqual(r.fresh, []);
});

test('mergeIncoming: dedup path returns fresh=[]', async () => {
  await store.mergeIncoming([makeFlash('010')]);
  const r = await store.mergeIncoming([makeFlash('010'), makeFlash('005')]);
  assert.deepEqual(r.fresh, []);
});
