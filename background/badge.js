// [Badge] 工具栏图标未读角标。storage 是 source of truth, Badge 是视图。
// 所有 unreadCount 读改写串行化通过 queue,避免 poller tick 与 Side Panel 清零竞态。
const KEY_UNREAD = 'unreadCount';
const BADGE_BG = '#dc2626';

/** 串行化所有 unreadCount 写操作的 promise 队列 */
let writeQueue = Promise.resolve();

/** @template T @param {() => Promise<T>} task @returns {Promise<T>} */
function enqueue(task) {
  const next = writeQueue.then(task, task);
  // 队列只串行化,不传播错误(失败由调用方各自处理)
  writeQueue = next.catch(() => {});
  return next;
}

/**
 * 把 storage.unreadCount 反映到 Badge 文本上。99+ 截断。
 */
export async function syncBadgeFromStorage() {
  return enqueue(async () => {
    const got = await chrome.storage.local.get(KEY_UNREAD);
    const n = Number(got[KEY_UNREAD]) || 0;
    await applyBadge(n);
  });
}

/**
 * 增量增加未读数并刷新 Badge。
 * @param {number} delta 必须 ≥ 0
 * @returns {Promise<number>} 新的总数
 */
export async function incrementUnread(delta) {
  return enqueue(async () => {
    if (!Number.isFinite(delta) || delta <= 0) {
      const cur = await chrome.storage.local.get(KEY_UNREAD);
      return Number(cur[KEY_UNREAD]) || 0;
    }
    const cur = await chrome.storage.local.get(KEY_UNREAD);
    const next = (Number(cur[KEY_UNREAD]) || 0) + delta;
    await chrome.storage.local.set({ [KEY_UNREAD]: next });
    await applyBadge(next);
    return next;
  });
}

/** 清零(Side Panel 打开时通过 runtime.sendMessage 触发) */
export async function clearUnread() {
  return enqueue(async () => {
    await chrome.storage.local.set({ [KEY_UNREAD]: 0 });
    await applyBadge(0);
  });
}

/**
 * 把数字渲染到 Badge text。0 显示空,1-99 显示数字,>99 显示 "99+"。
 * 内部函数,但导出便于测试。
 * @param {number} n
 */
export async function applyBadge(n) {
  const text = n <= 0 ? '' : (n > 99 ? '99+' : String(n));
  await chrome.action.setBadgeText({ text });
  if (n > 0) {
    await chrome.action.setBadgeBackgroundColor({ color: BADGE_BG });
  }
  if (text === '') {
    console.log('[Badge] cleared');
  } else {
    console.log('[Badge] text=' + text);
  }
}
