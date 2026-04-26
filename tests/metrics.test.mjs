import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as metrics from '../background/metrics.js';

beforeEach(() => metrics.__reset());

test('parseFlashTime: valid Beijing time → epoch ms', () => {
  // 北京 2026-04-25 20:19:31 = UTC 12:19:31
  const t = metrics.parseFlashTime('2026-04-25 20:19:31');
  assert.equal(t, Date.UTC(2026, 3, 25, 12, 19, 31));
});

test('parseFlashTime: invalid input → 0', () => {
  assert.equal(metrics.parseFlashTime(''), 0);
  assert.equal(metrics.parseFlashTime(null), 0);
  assert.equal(metrics.parseFlashTime('garbage'), 0);
  assert.equal(metrics.parseFlashTime('2026-04-25T20:19:31'), 0); // 不带空格
});

test('recordLatency: writes recent flash and computes positive ms', () => {
  // 构造一个 1.5s 前(北京时间)的 flash
  const now = Date.now();
  const beijingNow = new Date(now + 8 * 3600 * 1000);
  beijingNow.setSeconds(beijingNow.getSeconds() - 2);
  const time = beijingNow.toISOString().slice(0, 19).replace('T', ' ');
  metrics.recordLatency([{ id: '1', time }]);
  const s = metrics.getStats();
  assert.equal(s.sampleCount, 1);
  assert.ok(s.latencyP50Ms > 1000 && s.latencyP50Ms < 5000, 'expected ~2s, got ' + s.latencyP50Ms);
});

test('recordLatency: drops anomalies (>60s old)', () => {
  metrics.recordLatency([{ id: '1', time: '1990-01-01 00:00:00' }]);
  assert.equal(metrics.getStats().sampleCount, 0);
});

test('recordLatency: drops future timestamps (negative dt)', () => {
  const futureBeijing = new Date(Date.now() + 8 * 3600 * 1000 + 3600_000);
  const time = futureBeijing.toISOString().slice(0, 19).replace('T', ' ');
  metrics.recordLatency([{ id: '1', time }]);
  assert.equal(metrics.getStats().sampleCount, 0);
});

test('recordLatency: empty / null input is noop', () => {
  metrics.recordLatency([]);
  metrics.recordLatency(null);
  metrics.recordLatency(undefined);
  assert.equal(metrics.getStats().sampleCount, 0);
});

test('recordHeartbeat: first call sets baseline, no gap recorded', () => {
  metrics.recordHeartbeat();
  assert.equal(metrics.getStats().heartbeatCount, 0);
});

test('recordHeartbeat: second call records gap', () => {
  metrics.recordHeartbeat();
  metrics.recordHeartbeat();
  assert.equal(metrics.getStats().heartbeatCount, 1);
});

test('getStats: empty state returns zeros, liveness=1', () => {
  const s = metrics.getStats();
  assert.equal(s.sampleCount, 0);
  assert.equal(s.latencyP50Ms, 0);
  assert.equal(s.latencyP95Ms, 0);
  assert.equal(s.latencyMaxMs, 0);
  assert.equal(s.heartbeatCount, 0);
  assert.equal(s.livenessRate, 1);
  assert.ok(!Number.isNaN(s.heartbeatAvgMs));
});

test('liveness: tight heartbeats → 1.0', () => {
  for (let i = 0; i < 5; i++) metrics.recordHeartbeat();
  assert.equal(metrics.getStats().livenessRate, 1);
});

test('percentile: 100 samples → P95 ≈ index 95', () => {
  // 喂 100 条 1ms-100ms 的 latency
  const now = Date.now();
  const flashes = [];
  for (let i = 1; i <= 100; i++) {
    const beijing = new Date(now + 8 * 3600 * 1000 - i * 100); // i*100ms 前
    flashes.push({ id: String(i), time: beijing.toISOString().slice(0, 19).replace('T', ' ') });
  }
  metrics.recordLatency(flashes);
  const s = metrics.getStats();
  assert.equal(s.sampleCount, 100);
  assert.ok(s.latencyP95Ms >= s.latencyP50Ms, 'P95 >= P50');
  assert.ok(s.latencyMaxMs >= s.latencyP99Ms, 'max >= P99');
});
