// [SidePanel] Phase 3 主入口:初始化 + storage 订阅 + 筛选交互
import { renderList, prependItems, trimTo, shouldAutoScroll } from './render.js';
import { applyFilter, normalizeLevel } from './filter.js';

const MAX_KEEP = 200;
const KEY_FLASHES = 'flashes';
const KEY_FILTER = 'filterLevel';
const KEY_LAST_REFRESH = 'lastRefreshAt';

console.log('[SidePanel] mounted', new Date().toISOString());

const listEl = /** @type {HTMLElement} */ (document.getElementById('list'));
const emptyEl = /** @type {HTMLElement} */ (document.getElementById('empty'));
const selectEl = /** @type {HTMLSelectElement} */ (document.getElementById('filter-select'));
const refreshBtn = /** @type {HTMLButtonElement} */ (document.getElementById('refresh-btn'));
const lastRefreshEl = /** @type {HTMLElement} */ (document.getElementById('last-refresh'));

/** 最近一次成功拉取的时间戳(ms),0 表示未知 */
let lastRefreshAt = 0;
/** 1s 节拍刷新"刚刚 / N 秒前"显示,避免文案滞留 */
let lastRefreshTimerId = null;

/** 当前生效的筛选档位(也是 storage 持久化值的镜像) */
let currentLevel = 'all';
/** 当前 storage 中的全量 flashes(倒序);切筛选时不重新读 storage */
let cachedFlashes = [];
/** bootstrap 完成前 listener 必须忽略事件,避免与初始读取竞态 */
let ready = false;

bootstrap().catch((err) => console.error('[SidePanel] bootstrap failed', err));

async function bootstrap() {
  // CRITICAL: 先注册 listener,再读快照。否则 [read snapshot] → [SW 写] → [register listener]
  // 中间窗口里的写入既不在快照里,也不会触发 listener,永久丢一条。
  // listener 在 cachedFlashes 还未初始化时收到事件会被 `if (!ready) return` 忽略,
  // 之后我们再用一次 storage 读取做对账,确保拿到最终一致快照。
  chrome.storage.onChanged.addListener(onStorageChanged);

  const got = await chrome.storage.local.get([KEY_FLASHES, KEY_FILTER, KEY_LAST_REFRESH]);
  cachedFlashes = Array.isArray(got[KEY_FLASHES]) ? got[KEY_FLASHES] : [];
  currentLevel = normalizeLevel(got[KEY_FILTER]);
  lastRefreshAt = Number(got[KEY_LAST_REFRESH]) || 0;
  selectEl.value = currentLevel;
  rerender();
  renderLastRefresh();
  startLastRefreshTicker();
  ready = true;

  // 对账:listener 在 ready=false 期间被忽略,这里再读一次拿最新值,确保不丢条。
  const reGot = await chrome.storage.local.get([KEY_FLASHES, KEY_LAST_REFRESH]);
  const reFlashes = Array.isArray(reGot[KEY_FLASHES]) ? reGot[KEY_FLASHES] : [];
  if (reFlashes.length > 0 && (cachedFlashes.length === 0 || reFlashes[0].id !== cachedFlashes[0].id)) {
    cachedFlashes = reFlashes;
    rerender();
    console.log('[SidePanel] reconciled top id=' + reFlashes[0].id);
  }
  const reLast = Number(reGot[KEY_LAST_REFRESH]) || 0;
  if (reLast > lastRefreshAt) {
    lastRefreshAt = reLast;
    renderLastRefresh();
  }

  // 诊断:输出各重要性等级的条数,用户可在 DevTools console 确认是否有 ★1/★★ 数据
  const tally = cachedFlashes.reduce((acc, f) => {
    const k = (Number(f.important) || 0) >= 2 ? 'critical' : (Number(f.important) || 0) >= 1 ? 'notable' : 'normal';
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
  console.log('[SidePanel] init flashes=' + cachedFlashes.length + ' level=' + currentLevel + ' tally=', tally);

  selectEl.addEventListener('change', onFilterChange);
  refreshBtn.addEventListener('click', onRefreshClick);

  // Phase 4: Side Panel 打开 = 全部已读。委托给 SW 串行执行,避免与 poller increment 竞态。
  try {
    await chrome.runtime.sendMessage({ type: 'clearUnread' });
    console.log('[SidePanel] requested SW to clear unread badge');
  } catch (err) {
    console.error('[SidePanel] clear badge failed', err);
  }
}

function rerender() {
  const view = applyFilter(cachedFlashes, currentLevel);
  renderList(listEl, view);
  emptyEl.hidden = view.length > 0;
}

function onFilterChange(ev) {
  const next = normalizeLevel(ev.target.value);
  if (next === currentLevel) return;
  currentLevel = next;
  chrome.storage.local
    .set({ [KEY_FILTER]: next })
    .catch((err) => console.error('[SidePanel] save filter failed', err));
  rerender();
  listEl.scrollTo({ top: 0 });
  console.log('[SidePanel] filter=' + next);
}

/** 主动刷新:委托 SW 触发一次 poller tick;旋转图标 ≥ 600ms 给反馈。 */
async function onRefreshClick() {
  if (refreshBtn.disabled) return;
  refreshBtn.disabled = true;
  refreshBtn.classList.add('topbar__refresh--spinning');
  const minSpinUntil = Date.now() + 600;
  try {
    await chrome.runtime.sendMessage({ type: 'refreshNow' });
    console.log('[SidePanel] manual refresh requested');
  } catch (err) {
    console.error('[SidePanel] refresh failed', err);
  } finally {
    const remaining = Math.max(0, minSpinUntil - Date.now());
    setTimeout(() => {
      refreshBtn.classList.remove('topbar__refresh--spinning');
      refreshBtn.disabled = false;
    }, remaining);
  }
}

/**
 * @param {{ [key: string]: chrome.storage.StorageChange }} changes
 * @param {string} areaName
 */
function onStorageChanged(changes, areaName) {
  if (areaName !== 'local') return;
  if (!ready) return; // bootstrap 未完成,忽略;bootstrap 末尾会做对账

  if (changes[KEY_LAST_REFRESH]) {
    lastRefreshAt = Number(changes[KEY_LAST_REFRESH].newValue) || 0;
    renderLastRefresh();
  }

  if (!changes[KEY_FLASHES]) return;

  const newAll = Array.isArray(changes[KEY_FLASHES].newValue) ? changes[KEY_FLASHES].newValue : [];
  const oldAll = Array.isArray(changes[KEY_FLASHES].oldValue) ? changes[KEY_FLASHES].oldValue : cachedFlashes;
  cachedFlashes = newAll;

  // 计算新增条目(newAll 顶部到 oldAll[0] 之前)
  const oldTopId = oldAll.length > 0 ? oldAll[0].id : '';
  const fresh = [];
  for (const f of newAll) {
    if (f.id === oldTopId) break;
    fresh.push(f);
  }
  if (fresh.length === 0) return;

  // 应用筛选后再渲染
  const visibleFresh = applyFilter(fresh, currentLevel);
  if (visibleFresh.length === 0) return;

  const scrollTopBefore = listEl.scrollTop;
  prependItems(listEl, visibleFresh);
  trimTo(listEl, MAX_KEEP);
  if (shouldAutoScroll(scrollTopBefore)) {
    listEl.scrollTo({ top: 0 });
  }
  emptyEl.hidden = listEl.childElementCount > 0;
  console.log('[SidePanel] +' + visibleFresh.length + ' (raw=' + fresh.length + ')');
}

/** 把 lastRefreshAt 渲染成"刚刚 / N 秒前 / N 分钟前 / HH:MM:SS"。 */
function renderLastRefresh() {
  if (!lastRefreshEl) return;
  if (!lastRefreshAt) {
    lastRefreshEl.textContent = '未刷新';
    return;
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - lastRefreshAt) / 1000));
  let label;
  if (diffSec < 3) label = '刚刚';
  else if (diffSec < 60) label = diffSec + ' 秒前';
  else if (diffSec < 3600) label = Math.floor(diffSec / 60) + ' 分钟前';
  else {
    const d = new Date(lastRefreshAt);
    const pad = (n) => String(n).padStart(2, '0');
    label = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  lastRefreshEl.textContent = '更新于 ' + label;
  lastRefreshEl.title = '最近一次成功拉取:' + new Date(lastRefreshAt).toLocaleString();
}

function startLastRefreshTicker() {
  if (lastRefreshTimerId !== null) return;
  lastRefreshTimerId = setInterval(renderLastRefresh, 1000);
}
