import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRichContent } from '../sidepanel/content-rich.js';

test('parseRichContent: plain text passes through', () => {
  const r = parseRichContent('罗马尼亚国防部：在俄罗斯对乌克兰的夜间攻击后…');
  assert.equal(r.type, 'text');
  assert.equal(r.text, '罗马尼亚国防部：在俄罗斯对乌克兰的夜间攻击后…');
});

test('parseRichContent: empty/null/undefined → text', () => {
  assert.deepEqual(parseRichContent(''), { type: 'text', text: '' });
  assert.deepEqual(parseRichContent(undefined), { type: 'text', text: '' });
  assert.deepEqual(parseRichContent(null), { type: 'text', text: '' });
});

test('parseRichContent: jin10 ad with whitelisted img', () => {
  const html =
    '<a href="https://www.jin10.com/activities/2026/4/boom/index.html" target="_blank">' +
    '<img src="https://img.jin10.com/misc/26/04/YE4JiYkaUQgdb16bLfiJm.jpg/lite" height="120"/>' +
    '</a>';
  const r = parseRichContent(html);
  assert.equal(r.type, 'image');
  assert.equal(r.imgSrc, 'https://img.jin10.com/misc/26/04/YE4JiYkaUQgdb16bLfiJm.jpg/lite');
  assert.equal(r.linkHref, 'https://www.jin10.com/activities/2026/4/boom/index.html');
});

test('parseRichContent: img on non-allowlisted host → strip to text', () => {
  const html = '<a href="http://evil.com/x"><img src="http://evil.com/x.jpg"/></a>';
  const r = parseRichContent(html);
  assert.equal(r.type, 'text');
  // 标签被剥掉,内容为空 → 显示占位
  assert.equal(r.text, '[活动]');
});

test('parseRichContent: img on allowlist but no anchor → image with empty linkHref', () => {
  const html = '<img src="https://static.jin10.com/banner.png"/>';
  const r = parseRichContent(html);
  assert.equal(r.type, 'image');
  assert.equal(r.imgSrc, 'https://static.jin10.com/banner.png');
  assert.equal(r.linkHref, '');
});

test('parseRichContent: javascript: href is rejected (linkHref empty)', () => {
  const html = '<a href="javascript:alert(1)"><img src="https://img.jin10.com/x.jpg"/></a>';
  const r = parseRichContent(html);
  assert.equal(r.type, 'image');
  assert.equal(r.linkHref, '');
});

test('parseRichContent: text containing < but not a tag stays text', () => {
  const r = parseRichContent('a < b 是真命题');
  assert.equal(r.type, 'text');
  assert.equal(r.text, 'a < b 是真命题');
});

test('parseRichContent: stray script tag is stripped (safe + visually clean)', () => {
  // 任何 HTML 标签都走 stripTags 路径,避免标签字面量出现在 UI 中。
  // textContent 渲染本来就防 XSS,这里更进一步移除视觉噪音。
  const html = '<script>alert(1)</script>正常文字';
  const r = parseRichContent(html);
  assert.equal(r.type, 'text');
  assert.equal(r.text, 'alert(1)正常文字');
});

test('parseRichContent: <font> tag is stripped but NOT marked as promo (inline emphasis)', () => {
  // <font> 是金十正常快讯的行内强调标签,不能误判为广告。
  const html = '正文 >>><font class="important-text"></font>';
  const r = parseRichContent(html);
  assert.equal(r.type, 'text');
  assert.equal(r.text, '正文 >>>');
  assert.notEqual(r.isPromo, true);
});

test('parseRichContent: <a> link without img is marked as promo (text activity)', () => {
  const html = '点击参与:<a href="https://www.jin10.com/x">活动详情</a>';
  const r = parseRichContent(html);
  assert.equal(r.type, 'text');
  assert.equal(r.isPromo, true);
});

test('parseRichContent: plain text is NOT marked as promo', () => {
  const r = parseRichContent('普通快讯文字');
  assert.notEqual(r.isPromo, true);
});

test('parseRichContent: whitelisted image ad is marked as promo', () => {
  const html = '<a href="https://www.jin10.com/x"><img src="https://img.jin10.com/x.jpg"/></a>';
  const r = parseRichContent(html);
  assert.equal(r.type, 'image');
  assert.equal(r.isPromo, true);
});

test('parseRichContent: img with extra attrs and single-quoted src (not matched)', () => {
  // 当前实现仅识别双引号 src;单引号当作不匹配 → 走 stripTags 分支
  const html = "<img src='https://img.jin10.com/x.jpg'/>";
  const r = parseRichContent(html);
  assert.equal(r.type, 'text');
});
