// [Metrics] Phase 6 dogfood 埋点。环形缓冲,session 内有效,关浏览器丢弃。
// 不持久化,不上报,仅供 SW console 调试调用 __jin10Stats() 查看。
/** @typedef {import('./types.js').Flash} Flash */

const LATENCY_RING_MAX = 1000;
const HEARTBEAT_RING_MAX = 200;
const LATENCY_ANOMALY_MAX_MS = 60_000;
const HEARTBEAT_LIVE_MAX_MS = 60_000;

/** @type {number[]} 每条 fresh flash 的 latency ms */
let latencyRing = [];
/** @type {number[]} 相邻 heartbeat 的间隔 ms */
let heartbeatRing = [];
let lastHeartbeatAt = 0;

/**
 * 解析金十 time "YYYY-MM-DD HH:MM:SS" (北京时间 UTC+8) 为 epoch ms。
 * @param {string} t
 * @returns {number} 0 表示解析失败
 */
export function parseFlashTime(t) {
  if (!t || typeof t !== 'string') return 0;
  const m = /^(\d{4})-(\d{2})-(\d{2})\s(\d{2}):(\d{2}):(\d{2})$/.exec(t);
  if (!m) return 0;
  const [, y, mo, d, h, mi, s] = m;
  const utcMs = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  return utcMs - 8 * 3600 * 1000;
}

/**
 * 记录每条 fresh flash 的 latency(now - 发布时刻)。异常值丢弃。
 * @param {Flash[]} fresh
 */
export function recordLatency(fresh) {
  if (!Array.isArray(fresh) || fresh.length === 0) return;
  const now = Date.now();
  for (const f of fresh) {
    const t = parseFlashTime(f && f.time);
    if (t === 0) continue;
    const dt = now - t;
    if (dt < 0 || dt > LATENCY_ANOMALY_MAX_MS) continue;
    latencyRing.push(dt);
  }
  if (latencyRing.length > LATENCY_RING_MAX) {
    latencyRing = latencyRing.slice(-LATENCY_RING_MAX);
  }
}

/** 记录心跳间隔。第一次调用不计 gap,只设基线。 */
export function recordHeartbeat() {
  const now = Date.now();
  if (lastHeartbeatAt > 0) {
    heartbeatRing.push(now - lastHeartbeatAt);
    if (heartbeatRing.length > HEARTBEAT_RING_MAX) {
      heartbeatRing = heartbeatRing.slice(-HEARTBEAT_RING_MAX);
    }
  }
  lastHeartbeatAt = now;
}

/** @param {number[]} arr @param {number} p 0-100 */
function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

/**
 * 存活率估算:heartbeat 间隔 ≤ 60s 视为存活,> 60s 视为缺失。
 * 无样本视为 100%(尚未运行足够久)。
 * @returns {number} 0-1
 */
function liveness() {
  if (heartbeatRing.length === 0) return 1;
  const live = heartbeatRing.filter((g) => g <= HEARTBEAT_LIVE_MAX_MS).length;
  return live / heartbeatRing.length;
}

/** @returns {object} 统计快照,SW console 可调用 __jin10Stats() 查看 */
export function getStats() {
  return {
    sampleCount: latencyRing.length,
    latencyP50Ms: percentile(latencyRing, 50),
    latencyP95Ms: percentile(latencyRing, 95),
    latencyP99Ms: percentile(latencyRing, 99),
    latencyMaxMs: latencyRing.length ? Math.max(...latencyRing) : 0,
    heartbeatCount: heartbeatRing.length,
    heartbeatAvgMs: heartbeatRing.length
      ? Math.round(heartbeatRing.reduce((a, b) => a + b, 0) / heartbeatRing.length)
      : 0,
    heartbeatMaxMs: heartbeatRing.length ? Math.max(...heartbeatRing) : 0,
    livenessRate: Number(liveness().toFixed(4)),
  };
}

/** 测试 hook:重置内部状态 */
export function __reset() {
  latencyRing = [];
  heartbeatRing = [];
  lastHeartbeatAt = 0;
}
