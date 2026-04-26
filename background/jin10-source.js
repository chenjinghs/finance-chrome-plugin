// [Jin10Source] fetch flash_newest.js 并剥壳为 Flash[]
const ENDPOINT = 'https://www.jin10.com/flash_newest.js';
// 抓样确认：响应形如 `var newest = [ ... ];`（JS 赋值语句，非 JSONP）
const SHELL_RE = /^\s*var\s+newest\s*=\s*(\[[\s\S]*\])\s*;?\s*$/;

/**
 * @returns {Promise<import('./types.js').Flash[]>}
 */
export async function fetchLatestFlashes() {
  // CDN 边缘缓存按 URL key,即使带 cache:'no-store' 也无法穿透。
  // 加 _ 时间戳查询参数让每次 URL 不同,确保拿到最新一版。
  const url = ENDPOINT + '?_=' + Date.now();
  const res = await fetch(url, {
    cache: 'no-store',
    headers: {
      Accept: 'text/javascript,*/*;q=0.9',
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const text = await res.text();
  const match = text.match(SHELL_RE);
  if (!match) {
    throw new Error('shell mismatch');
  }
  /** @type {Array<any>} */
  const raw = JSON.parse(match[1]);
  return raw.map(normalize).filter((f) => f && f.id);
}

function normalize(item) {
  if (!item || typeof item !== 'object') return null;
  const data = item.data && typeof item.data === 'object' ? item.data : {};
  const isVip = data.lock === true;
  return {
    id: String(item.id ?? ''),
    time: String(item.time ?? ''),
    type: Number(item.type ?? 0),
    important: Number(item.important ?? 0),
    content: isVip
      ? String(data.vip_desc ?? 'VIP专享内容')
      : String(data.content ?? ''),
    title: isVip
      ? String(data.vip_title ?? '')
      : String(data.title ?? ''),
    sourceLink: String(data.source_link ?? ''),
  };
}
