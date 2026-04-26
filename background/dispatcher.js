// [Dispatcher] 数据通路新增条目分发到 Badge / Notifier。
/** @typedef {import('./types.js').Flash} Flash */

import { incrementUnread } from './badge.js';
import { notifyImportant } from './notifier.js';

/**
 * Poller tick 成功后调用。
 * @param {Flash[]} fresh 本次新增条目(倒序)
 */
export async function dispatchNewFlashes(fresh) {
  if (!Array.isArray(fresh) || fresh.length === 0) return;
  await Promise.allSettled([
    incrementUnread(fresh.length).catch((err) => console.error('[Dispatcher] badge fail', err)),
    notifyImportant(fresh).catch((err) => console.error('[Dispatcher] notifier fail', err)),
  ]);
}
