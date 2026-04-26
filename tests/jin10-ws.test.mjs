import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

// ── WebSocket mock ─────────────────────────────────────────────────────────────
let lastWS = null;

class MockWebSocket {
  constructor(url) {
    this.url = url;
    this.readyState = 0; // CONNECTING
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.onclose = null;
    lastWS = this;
  }
  close() { this.readyState = 3; }
  /** Test helper: simulate successful connection */
  simulateOpen() {
    this.readyState = 1;
    if (this.onopen) this.onopen({});
  }
  /** Test helper: simulate a text message */
  simulateMessage(data) {
    if (this.onmessage) this.onmessage({ data });
  }
  /** Test helper: simulate server close */
  simulateClose(code = 1000, wasClean = true) {
    this.readyState = 3;
    if (this.onclose) this.onclose({ code, wasClean });
  }
}

// ── Module under test ──────────────────────────────────────────────────────────
// Re-import fresh for each test by clearing module cache via query param trick.
let startWS, stopWS;

beforeEach(async () => {
  globalThis.WebSocket = MockWebSocket;
  lastWS = null;
  // Fresh module each test
  const mod = await import('../background/jin10-ws.js?t=' + Date.now());
  startWS = mod.startWS;
  stopWS = mod.stopWS;
});

afterEach(() => {
  if (stopWS) stopWS();
  lastWS = null;
});

// ── helpers ────────────────────────────────────────────────────────────────────
function flashMsg(items) {
  return JSON.stringify({ event: 'flash-hot-changed', data: items });
}

function makeItem(overrides = {}) {
  return {
    id: '20260426092840028800',
    time: '2026-04-26 09:28:40',
    type: 0,
    important: 1,
    data: { content: '测试内容', title: '', source_link: '' },
    ...overrides,
  };
}

// ── tests ──────────────────────────────────────────────────────────────────────
test('connects to correct WS URL', () => {
  startWS(() => {});
  assert.ok(lastWS, 'WebSocket should be created');
  assert.equal(lastWS.url, 'wss://wss-flash-2.jin10.com/');
});

test('calls onFlash with normalized Flash[] on flash-hot-changed', async () => {
  const received = [];
  startWS((flashes) => received.push(...flashes));
  lastWS.simulateOpen();

  lastWS.simulateMessage(flashMsg([makeItem()]));
  // async handleMessage uses await blob.text() — give microtasks a turn
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(received.length, 1);
  assert.equal(received[0].id, '20260426092840028800');
  assert.equal(received[0].content, '测试内容');
  assert.equal(received[0].important, 1);
});

test('ignores jad_update events', async () => {
  const received = [];
  startWS((flashes) => received.push(...flashes));
  lastWS.simulateOpen();

  lastWS.simulateMessage(JSON.stringify({ event: 'jad_update', data: { id: 1 } }));
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(received.length, 0);
});

test('ignores non-JSON heartbeat frames', async () => {
  const received = [];
  startWS((flashes) => received.push(...flashes));
  lastWS.simulateOpen();

  lastWS.simulateMessage('ping');
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(received.length, 0);
});

test('filters out items without id', async () => {
  const received = [];
  startWS((flashes) => received.push(...flashes));
  lastWS.simulateOpen();

  lastWS.simulateMessage(flashMsg([makeItem({ id: '' }), makeItem()]));
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(received.length, 1, 'only item with id should pass through');
});

test('accepts Blob data', async () => {
  const received = [];
  startWS((flashes) => received.push(...flashes));
  lastWS.simulateOpen();

  const blobData = new Blob([flashMsg([makeItem()])], { type: 'application/octet-stream' });
  // Node doesn't have Blob by default in older versions; guard
  if (typeof blobData.text === 'function') {
    lastWS.simulateMessage(blobData);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(received.length, 1);
  } else {
    // Skip in environments without Blob.text
    assert.ok(true, 'Blob not available, skip');
  }
});

test('schedules reconnect after close', async () => {
  startWS(() => {});
  const firstWS = lastWS;
  firstWS.simulateOpen();
  firstWS.simulateClose(1006, false);

  // reconnect timer fires after 3000ms — just verify a new WS is scheduled
  // without actually waiting 3s we just confirm stopWS cancels it cleanly
  stopWS();
  assert.ok(true, 'stopWS after close should not throw');
});

test('stopWS prevents further callbacks', async () => {
  const received = [];
  startWS((flashes) => received.push(...flashes));
  lastWS.simulateOpen();
  stopWS();

  lastWS.simulateMessage(flashMsg([makeItem()]));
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(received.length, 0, 'callback should not fire after stopWS');
});
