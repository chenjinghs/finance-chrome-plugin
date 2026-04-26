# Jin10 Realtime (Chrome MV3 Extension)

金十快讯实时侧边栏 — 个人使用。通过 Chrome Side Panel 持续展示金十数据快讯,叠加桌面通知与未读 Badge,免去频繁切换 Tab 盯盘。

> **状态**: v0.1.0 · 单数据源(金十) · 7 天 dogfood 验收期

---

## Phase 进度

- Phase 1: 项目脚手架 ✅
- Phase 2: 数据通路 ✅
- Phase 3: Side Panel UI ✅
- Phase 4: 推送层(通知 + Badge) ✅
- Phase 5: 保活(alarms 心跳) ✅
- Phase 6: 联调与验收 — Step A 埋点 ✅ / Step B dogfood ⏳

---

## 核心特性

- **侧边栏实时流**:Side Panel 倒序展示快讯,2s 轮询,自动滚动新条目到顶部
- **重要性区分**:★≥2 红色加粗 / ★1 蓝色加粗 / 普通灰色
- **广告位识别**:含 HTML 标签的活动/广告条目自动加"广告"角标 + 浅灰底,与真快讯视觉切分
- **桌面通知**:仅 ★≥2 弹通知,避免打扰
- **未读 Badge**:扩展图标显示未读数,打开 Side Panel 即清零
- **后台保活**:`chrome.alarms` 每 30s 心跳,缓解 SW 闲置失活
- **零构建**:原生 ES Module,无打包工具

---

## 加载

1. 打开 `chrome://extensions`
2. 右上角开启"开发者模式"
3. 点击"加载已解压的扩展程序",选择本目录(`E:\claude-workspace\FinancePlugin`)
4. 点击工具栏图标 → 右侧自动打开 Side Panel

> 要求:Chrome ≥ 114(MV3 sidePanel API 起步版本)

---

## 调试

- **SW 日志**:`chrome://extensions` → "Inspect views: service worker"
- **Side Panel 日志**:右键 Side Panel → "Inspect"
- **运行时统计**:在 SW console 跑 `await __jin10Stats()`

```js
await __jin10Stats()
// {
//   sampleCount: 137,            // 延迟样本数
//   p50Ms: 1240, p95Ms: 1880,    // 快讯到达延迟分位数(目标 P95 ≤ 2000)
//   heartbeatCount: 412,
//   heartbeatAvgMs: 30050,
//   livenessRate: 1.0,           // 心跳健康度(目标 ≥ 0.99)
// }
```

---

## 目录结构

```
.
├── manifest.json              MV3 配置
├── background/
│   ├── service-worker.js      SW 入口:挂 alarms + 暴露 __jin10Stats
│   ├── jin10-source.js        金十 flash_newest.js 抓取与解析
│   ├── store.js               chrome.storage.local 存取(MAX 200 条)
│   ├── poller.js              2s 轮询 + 去重 + 写存储
│   ├── dispatcher.js          fresh → notifier + badge 分发
│   ├── notifier.js            ★≥2 桌面通知
│   ├── badge.js               未读数 Badge 增/清
│   ├── keepalive.js           alarms 心跳
│   ├── metrics.js             P50/P95/P99 + heartbeat 环形缓冲
│   └── types.js               JSDoc 类型定义
├── sidepanel/
│   ├── sidepanel.html         布局
│   ├── sidepanel.css          样式(普通 / 重要 / 广告三态)
│   ├── sidepanel.js           主入口 + storage 订阅 + 筛选
│   ├── render.js              条目 DOM 构造(防 XSS,无 innerHTML)
│   ├── filter.js              "全部 / ★≥1 / ★≥2"筛选
│   └── content-rich.js        content 字段解析(纯文本 / 白名单图片 / HTML 剥标签)
├── tests/                     Node test runner 单元测试
└── icons/
    └── icon-128.png
```

---

## 测试

```bash
npm test
```

- 框架:Node.js 内置 `node:test` + `node:assert/strict`
- 覆盖:84 tests, 0 fail
- 模块:jin10-source / store / poller / filter / render / content-rich / badge / notifier / dispatcher / keepalive / metrics

---

## 安全说明

- **零 innerHTML**:所有用户可见文本均通过 `textContent` / `createTextNode` 渲染,杜绝 XSS
- **图片白名单**:仅 `https://img.jin10.com/` / `https://static.jin10.com/` 域名图片被允许嵌入,其他一律剥标签降级为文本
- **链接协议白名单**:`<a href>` 仅接受 `http(s)://`,拒绝 `javascript:` 等危险协议
- **host 权限最小化**:`*://*.jin10.com/*`

---

## 已知限制(v1)

- 单数据源:仅金十(`flash_newest.js`)
- 2s 固定轮询:不自适应市场时段
- 无勿扰时段:夜间也会推送
- 无历史归档:storage 仅保留最新 200 条
- 无音效:仅系统通知音

v2 候选(按 dogfood 反馈优先级排序):多源(财联社) / 通知音效 / 历史搜索 / 勿扰时段 / 关键词高亮。

---

## PRD / Plans

详见同级仓库 `fs1-inter-beta-centos` 中的 `.claude/PRPs/`:

- PRD:`.claude/PRPs/prds/jin10-realtime-extension.prd.md`
- 各 phase 实施报告:`.claude/PRPs/reports/jin10-phase{1..6}-*-report.md`
- 验收模板:`.claude/PRPs/reports/jin10-phase6-acceptance-final.md`

---

## License

私人使用,未开源。
