// [Keepalive] chrome.alarms 心跳 + onStartup/onInstalled 唤醒补偿
// MV3 SW 30s 空闲休眠,alarm 唤醒后 service-worker.js 顶层重新求值,所有监听器必须幂等。
import { startPolling } from './poller.js';
import { recordHeartbeat } from './metrics.js';

const ALARM_NAME = 'jin10-heartbeat';
const PERIOD_MIN = 0.5; // 30s,Chrome MV3 最小允许周期
const KEY_LAST_HEARTBEAT = 'lastHeartbeatAt';

/**
 * 注册周期 alarm。同名 create 会覆盖(Chrome 行为),SW 重启重复调用安全。
 */
export async function ensureHeartbeatAlarm() {
  await chrome.alarms.create(ALARM_NAME, { periodInMinutes: PERIOD_MIN });
  console.log('[Keepalive] alarm registered period=' + PERIOD_MIN + 'min');
}

/**
 * Alarm 触发处理:确保 poller 运行 + 写心跳时间戳供 Phase 6 KPI 测量。
 * @param {chrome.alarms.Alarm} alarm
 */
export function onAlarm(alarm) {
  if (!alarm || alarm.name !== ALARM_NAME) return;
  recordHeartbeat();
  startPolling(); // 幂等
  chrome.storage.local
    .set({ [KEY_LAST_HEARTBEAT]: Date.now() })
    .catch((err) => console.error('[Keepalive] heartbeat write failed', err));
  console.log('[Keepalive] heartbeat tick');
}

function onStartup() {
  console.log('[Keepalive] onStartup');
  ensureHeartbeatAlarm().catch((err) => console.error('[Keepalive] alarm setup failed', err));
  startPolling();
}

function onInstalled() {
  console.log('[Keepalive] onInstalled');
  ensureHeartbeatAlarm().catch((err) => console.error('[Keepalive] alarm setup failed', err));
  startPolling();
}

/**
 * SW 顶层装配。每次 SW 唤醒都执行,所有操作幂等:
 * - addListener 用具名引用 → Chrome 自动去重
 * - alarms.create 同名 → Chrome 覆盖
 * - startPolling → 模块 started 标志位
 */
export function installKeepalive() {
  chrome.alarms.onAlarm.addListener(onAlarm);
  chrome.runtime.onStartup.addListener(onStartup);
  chrome.runtime.onInstalled.addListener(onInstalled);
  ensureHeartbeatAlarm().catch((err) => console.error('[Keepalive] alarm setup failed', err));
  startPolling();
}
