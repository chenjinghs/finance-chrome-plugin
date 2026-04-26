// 统一 Flash 形状的 JSDoc 文档（无构建，纯文档约束）
/**
 * @typedef {Object} Flash
 * @property {string} id          20 位字符串 id，如 "20260425201931846800"
 * @property {string} time        服务端时间，如 "2026-04-25 20:19:31"
 * @property {number} type        0 = 普通快讯
 * @property {number} important   重要性等级（0/1/2），用于 Phase 3 ★ 筛选 / Phase 4 通知触发
 * @property {string} content     正文（金十原始 data.content）
 * @property {string} title       标题（可能为空）
 * @property {string} sourceLink  原始链接（可能为空）
 */

export {};
