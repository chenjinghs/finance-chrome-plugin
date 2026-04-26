// [Filter] 纯函数:按重要性档位过滤 Flash[]
/** @typedef {import('../background/types.js').Flash} Flash */

/** @typedef {'all' | '1' | '2'} FilterLevel */

/**
 * @param {Flash[]} flashes
 * @param {FilterLevel} level
 * @returns {Flash[]}
 */
export function applyFilter(flashes, level) {
  if (!Array.isArray(flashes)) return [];
  if (level === 'all') return [...flashes];
  const min = level === '2' ? 2 : 1;
  return flashes.filter((f) => Number(f.important) >= min);
}

/**
 * 校验从 storage 读出的 filterLevel,非法值降级为 'all'
 * @param {unknown} raw
 * @returns {FilterLevel}
 */
export function normalizeLevel(raw) {
  return raw === '1' || raw === '2' ? raw : 'all';
}
