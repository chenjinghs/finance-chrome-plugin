import { test, before } from 'node:test';
import assert from 'node:assert/strict';

// chrome.storage.local mock for store dependency
const storageData = {};
globalThis.chrome = {
  storage: {
    local: {
      get: async (keys) => {
        if (Array.isArray(keys)) {
          const out = {};
          for (const k of keys) if (k in storageData) out[k] = storageData[k];
          return out;
        }
        return { ...storageData };
      },
      set: async (obj) => {
        Object.assign(storageData, obj);
      },
    },
  },
};

// Programmable fetch sequence
let fetchScript = [];
let fetchCalls = 0;
globalThis.fetch = async () => {
  const step = fetchScript[Math.min(fetchCalls, fetchScript.length - 1)];
  fetchCalls += 1;
  if (step.throw) throw new Error(step.throw);
  return {
    ok: step.ok ?? true,
    status: step.status ?? 200,
    text: async () => step.body ?? 'var newest = [];',
  };
};

// Capture console BEFORE importing poller (poller logs on startPolling).
const logs = [];
const errors = [];
const origLog = console.log;
const origErr = console.error;
console.log = (...a) => { logs.push(a.join(' ')); };
console.error = (...a) => { errors.push(a.join(' ')); };

let poller;
before(async () => {
  poller = await import('../background/poller.js');
});

function reset() {
  fetchScript = [];
  fetchCalls = 0;
  logs.length = 0;
  errors.length = 0;
  for (const k of Object.keys(storageData)) delete storageData[k];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('poller: starts, fetches, stops', async () => {
  reset();
  fetchScript = [{ ok: true, body: 'var newest = [{"id":"100","time":"t","type":0,"important":1,"data":{"content":"c"}}];' }];
  poller.startPolling();
  await sleep(200);
  poller.stopPolling();
  assert.ok(logs.some((l) => l.includes('[Poller] start')), 'expected start log; got: ' + logs.join('|'));
  assert.ok(logs.some((l) => l.includes('[Poller] tick ok newCount=1')), 'expected tick ok log; got: ' + logs.join('|'));
  assert.equal(storageData.maxId, '100');
});

test('poller: failure produces backoff log', async () => {
  reset();
  fetchScript = [{ ok: false, status: 503 }];
  poller.startPolling();
  await sleep(200);
  poller.stopPolling();
  assert.ok(
    errors.some((e) => e.includes('[Poller] tick fail attempt=1') && e.includes('backoff=5000ms')),
    'expected fail log; got: ' + errors.join('|')
  );
});

test('poller: thrown network error also triggers backoff', async () => {
  reset();
  fetchScript = [{ throw: 'network' }];
  poller.startPolling();
  await sleep(200);
  poller.stopPolling();
  // consecutiveFailures persists across tests (module state); just verify a fail log was emitted with reason=network
  assert.ok(
    errors.some((e) => e.includes('[Poller] tick fail') && e.includes('reason=network')),
    'expected fail log; got: ' + errors.join('|')
  );
});

test('poller: started guard prevents double-start', async () => {
  reset();
  fetchScript = [{ ok: true, body: 'var newest = [];' }];
  poller.startPolling();
  poller.startPolling(); // second call ignored
  await sleep(150);
  poller.stopPolling();
  const startLogs = logs.filter((l) => l.includes('[Poller] start'));
  assert.equal(startLogs.length, 1, 'got: ' + logs.join('|'));
});

// Restore console at process exit
process.on('exit', () => {
  console.log = origLog;
  console.error = origErr;
});
