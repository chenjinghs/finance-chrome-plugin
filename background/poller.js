// [Poller] 周期调度 + 失败指数退避
import { fetchLatestFlashes } from './jin10-source.js';
import { mergeIncoming } from './store.js';
import { dispatchNewFlashes } from './dispatcher.js';
import { recordLatency } from './metrics.js';

const BASE_INTERVAL_MS = 2000;
const MAX_BACKOFF_MS = 60000;
// 退避序列：2s 正常；失败后 5s → 10s → 20s → 40s → 60s 封顶
const BACKOFF_LADDER_MS = [5000, 10000, 20000, 40000, 60000];

let timerId = null;
let consecutiveFailures = 0;
let started = false;

export function startPolling() {
  if (started) return;
  started = true;
  console.log('[Poller] start interval=' + BASE_INTERVAL_MS + 'ms');
  schedule(0);
}

export function stopPolling() {
  started = false;
  if (timerId !== null) {
    clearTimeout(timerId);
    timerId = null;
  }
  console.log('[Poller] stop');
}

/**
 * 用户主动触发的刷新:取消下一次定时,立即跑一次 tick。
 * tick 内部会重新调度后续 BASE_INTERVAL_MS 周期。
 * 若 poller 未启动,自动启动。
 */
export function refreshNow() {
  if (!started) {
    startPolling();
    return;
  }
  if (timerId !== null) {
    clearTimeout(timerId);
    timerId = null;
  }
  console.log('[Poller] manual refresh');
  schedule(0);
}

function schedule(delayMs) {
  if (!started) return;
  timerId = setTimeout(tick, delayMs);
}

async function tick() {
  if (!started) return;
  try {
    const incoming = await fetchLatestFlashes();
    const { added, maxId, fresh } = await mergeIncoming(incoming);
    if (consecutiveFailures > 0) {
      console.log('[Poller] recovered after ' + consecutiveFailures + ' failures');
    }
    consecutiveFailures = 0;
    // 记录"最近一次成功拉取时间"(无论是否有新增),供 Side Panel 顶栏显示
    chrome.storage.local
      .set({ lastRefreshAt: Date.now() })
      .catch((err) => console.error('[Poller] write lastRefreshAt failed', err));
    if (added > 0) {
      console.log('[Poller] tick ok newCount=' + added + ' maxId=' + maxId);
      recordLatency(fresh);
      await dispatchNewFlashes(fresh);
    }
    schedule(BASE_INTERVAL_MS);
  } catch (err) {
    consecutiveFailures += 1;
    const backoff = BACKOFF_LADDER_MS[Math.min(consecutiveFailures - 1, BACKOFF_LADDER_MS.length - 1)];
    console.error(
      '[Poller] tick fail attempt=' + consecutiveFailures +
      ' backoff=' + backoff + 'ms reason=' + (err && err.message ? err.message : 'unknown')
    );
    schedule(Math.min(backoff, MAX_BACKOFF_MS));
  }
}
