import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

function installMock() {
  const storage = {};
  const calls = {
    create: [],
    onAlarmListeners: [],
    onStartupListeners: [],
    onInstalledListeners: [],
  };
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({}),
        set: async (o) => { Object.assign(storage, o); },
      },
    },
    alarms: {
      create: async (name, opts) => { calls.create.push({ name, opts }); },
      onAlarm: { addListener: (fn) => calls.onAlarmListeners.push(fn) },
    },
    runtime: {
      onStartup: { addListener: (fn) => calls.onStartupListeners.push(fn) },
      onInstalled: { addListener: (fn) => calls.onInstalledListeners.push(fn) },
    },
    action: {
      setBadgeText: async () => {},
      setBadgeBackgroundColor: async () => {},
    },
  };
  // poller.js 的 fetch 不会被真跑(startPolling 只 setTimeout),但兜底一下避免噪音
  globalThis.fetch = async () => { throw new Error('test-no-network'); };
  return { storage, calls };
}

let mock;
let keepalive;
beforeEach(async () => {
  mock = installMock();
  if (!keepalive) keepalive = await import('../background/keepalive.js');
});

test('installKeepalive: registers alarm + 3 listeners', async () => {
  keepalive.installKeepalive();
  // alarms.create 是 async,等微任务队列清空
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(mock.calls.create.length, 1);
  assert.equal(mock.calls.create[0].name, 'jin10-heartbeat');
  assert.equal(mock.calls.create[0].opts.periodInMinutes, 0.5);
  assert.equal(mock.calls.onAlarmListeners.length, 1);
  assert.equal(mock.calls.onStartupListeners.length, 1);
  assert.equal(mock.calls.onInstalledListeners.length, 1);
});

test('onAlarm: ignores foreign alarm name', async () => {
  keepalive.onAlarm({ name: 'something-else' });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(mock.storage.lastHeartbeatAt, undefined);
});

test('onAlarm: writes heartbeat timestamp on match', async () => {
  const before = Date.now();
  keepalive.onAlarm({ name: 'jin10-heartbeat' });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(typeof mock.storage.lastHeartbeatAt, 'number');
  assert.ok(mock.storage.lastHeartbeatAt >= before);
});

test('onAlarm: null/undefined alarm is noop', async () => {
  keepalive.onAlarm(null);
  keepalive.onAlarm(undefined);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(mock.storage.lastHeartbeatAt, undefined);
});

test('ensureHeartbeatAlarm: idempotent (Chrome overwrites same name)', async () => {
  await keepalive.ensureHeartbeatAlarm();
  await keepalive.ensureHeartbeatAlarm();
  assert.equal(mock.calls.create.length, 2);
  assert.equal(mock.calls.create[0].name, mock.calls.create[1].name);
  assert.equal(mock.calls.create[0].opts.periodInMinutes, 0.5);
});
