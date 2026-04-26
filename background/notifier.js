// [Notifier] 仅对 important>=2 的 Flash 触发桌面通知。多条合并为一条(替换前一条)。
/** @typedef {import('./types.js').Flash} Flash */

const NOTIFICATION_ID = 'jin10-critical-latest';
const ICON_URL = 'icons/icon-128.png';
const KEY_LAST_NOTIFIED = 'lastNotifiedFlash';
const JIN10_HOMEPAGE = 'https://www.jin10.com/';
const MAX_NOTIFICATION_LEN = 200;

/**
 * 入口:从 added 列表中筛 ★≥2,弹一条合并通知。
 * @param {Flash[]} flashes 已是新增条目(倒序,最新在前)
 */
export async function notifyImportant(flashes) {
  if (!Array.isArray(flashes) || flashes.length === 0) return;
  const critical = flashes.filter((f) => Number(f.important) >= 2);
  if (critical.length === 0) return;

  // 取最新一条作为通知主体;多条时附 "+N more"
  const top = critical[0];
  const extra = critical.length - 1;
  const title = '金十 ★★' + (extra > 0 ? ' (+' + extra + ' 条)' : '');
  const message = top.title ? (top.title + ' ' + top.content) : top.content;

  await chrome.notifications.create(NOTIFICATION_ID, {
    type: 'basic',
    iconUrl: ICON_URL,
    title,
    message: truncate(message, MAX_NOTIFICATION_LEN),
    priority: 2,
  });

  await chrome.storage.local.set({
    [KEY_LAST_NOTIFIED]: { id: top.id, sourceLink: top.sourceLink || '' },
  });

  console.log('[Notifier] notify id=' + top.id + ' batchSize=' + critical.length);
}

/**
 * 通知点击处理。打开 sourceLink 或金十首页,清空通知。
 * @param {string} notificationId
 */
export async function onNotificationClicked(notificationId) {
  if (notificationId !== NOTIFICATION_ID) return;
  const got = await chrome.storage.local.get(KEY_LAST_NOTIFIED);
  const last = got[KEY_LAST_NOTIFIED];
  const url = (last && last.sourceLink) ? last.sourceLink : JIN10_HOMEPAGE;
  await chrome.tabs.create({ url });
  await chrome.notifications.clear(notificationId);
  console.log('[Notifier] clicked → ' + url);
}

/** @param {string} s */
function truncate(s, max) {
  const str = String(s || '');
  return str.length <= max ? str : str.slice(0, max - 1) + '…';
}
