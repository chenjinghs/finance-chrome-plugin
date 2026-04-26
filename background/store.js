// [Store] chrome.storage.local 读写封装 + 去重 + 截断
const KEY_FLASHES = 'flashes';
const KEY_MAX_ID = 'maxId';
const MAX_KEEP = 200;

/**
 * @returns {Promise<{ flashes: import('./types.js').Flash[], maxId: string }>}
 */
export async function readState() {
  const got = await chrome.storage.local.get([KEY_FLASHES, KEY_MAX_ID]);
  return {
    flashes: Array.isArray(got[KEY_FLASHES]) ? got[KEY_FLASHES] : [],
    maxId: typeof got[KEY_MAX_ID] === 'string' ? got[KEY_MAX_ID] : '',
  };
}

/**
 * 合并新拉到的快讯：按 id 去重，倒序（最新在前），截断 MAX_KEEP。
 * 返回新增条数和倒序的 fresh 数组（Phase 4 dispatcher 直接消费）。
 * @param {import('./types.js').Flash[]} incoming
 * @returns {Promise<{ added: number, maxId: string, fresh: import('./types.js').Flash[] }>}
 */
export async function mergeIncoming(incoming) {
  if (!incoming || incoming.length === 0) {
    const cur = await readState();
    return { added: 0, maxId: cur.maxId, fresh: [] };
  }
  const { flashes: existing, maxId: prevMaxId } = await readState();
  const seen = new Set(existing.map((f) => f.id));
  const fresh = incoming.filter((f) => f.id && !seen.has(f.id) && f.id > prevMaxId);
  if (fresh.length === 0) {
    return { added: 0, maxId: prevMaxId, fresh: [] };
  }
  // 金十 id 是数字字符串,数值排序;若解析失败 fallback 到字符串字典序保证稳定。
  const cmp = (a, b) => {
    const na = Number(a.id);
    const nb = Number(b.id);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return nb - na;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  };
  const merged = [...fresh, ...existing]
    .sort(cmp)
    .slice(0, MAX_KEEP);
  const newMaxId = merged[0].id;
  await chrome.storage.local.set({
    [KEY_FLASHES]: merged,
    [KEY_MAX_ID]: newMaxId,
  });
  // fresh 倒序排列(与 merged 顶部一致),便于 Phase 4 dispatcher 直接消费
  const freshSorted = [...fresh].sort(cmp);
  return { added: fresh.length, maxId: newMaxId, fresh: freshSorted };
}
