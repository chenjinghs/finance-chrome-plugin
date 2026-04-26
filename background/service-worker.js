// Phase 5 — 保活与稳定性:keepalive 接管 alarm/onStartup/onInstalled + poller 启动
import { syncBadgeFromStorage, clearUnread } from './badge.js';
import { onNotificationClicked } from './notifier.js';
import { installKeepalive } from './keepalive.js';
import { getStats } from './metrics.js';
import { refreshNow } from './poller.js';

console.log('[SW] startup', new Date().toISOString());

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err) => console.error('[SW] setPanelBehavior failed', err));

// Phase 4: 通知点击。具名引用,Chrome 对同引用幂等。
chrome.notifications.onClicked.addListener(onNotificationClicked);

// Phase 4: Side Panel 打开时发消息清 Badge,串行化进 badge.js queue。
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'clearUnread') {
    clearUnread()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => {
        console.error('[SW] clearUnread failed', err);
        sendResponse({ ok: false });
      });
    return true; // 异步响应
  }
  if (msg && msg.type === 'refreshNow') {
    try {
      refreshNow();
      sendResponse({ ok: true });
    } catch (err) {
      console.error('[SW] refreshNow failed', err);
      sendResponse({ ok: false });
    }
    return false; // 同步响应
  }
  return false;
});

// Phase 4: SW 启动/唤醒时把 storage 中的未读数渲染回 Badge。
syncBadgeFromStorage().catch((err) => console.error('[SW] sync badge failed', err));

// Phase 5: 心跳保活 + 启动 poller(installKeepalive 内部调 startPolling)
installKeepalive();

// Phase 6: 暴露统计接口供 SW DevTools console 调用
globalThis.__jin10Stats = () => {
  const s = getStats();
  console.table(s);
  return s;
};
