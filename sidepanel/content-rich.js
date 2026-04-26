// [ContentRich] 解析金十快讯 content 字段:可能是纯文本,也可能是 HTML(广告/活动位)。
// 只接受白名单图片域,严格防 XSS:不用 innerHTML,只手动 createElement。

const IMG_HOST_ALLOWLIST = [
  'https://img.jin10.com/',
  'https://static.jin10.com/',
];

/**
 * @typedef {Object} RichContent
 * @property {'text' | 'image'} type
 * @property {string} text          type='text' 时为正文;type='image' 时为图片 alt 文案
 * @property {string} [imgSrc]      type='image' 时的安全图片 URL
 * @property {string} [linkHref]    type='image' 时的点击跳转 URL(可空,空时由调用方 fallback)
 * @property {boolean} [isPromo]    true = 广告/活动位(原始 content 含 HTML 标签)
 */

/**
 * 解析 content,识别"含 HTML 的图片活动位"。识别失败一律降级为纯文本。
 * @param {string} content
 * @returns {RichContent}
 */
export function parseRichContent(content) {
  const text = String(content || '');
  // 快速通道:完全不含 HTML 标签 → 直接当文本
  if (!/<[a-z!\/]/i.test(text)) {
    return { type: 'text', text };
  }

  // 含图片标签 → 广告/活动位(图片横幅)
  if (/<\s*img\b/i.test(text)) {
    const img = extractAttr(text, 'img', 'src');
    if (img && isAllowedImgUrl(img)) {
      const href = extractAttr(text, 'a', 'href');
      return {
        type: 'image',
        text: '[活动图片]',
        imgSrc: img,
        linkHref: href && /^https?:\/\//i.test(href) ? href : '',
        isPromo: true,
      };
    }
    // 含 img 但不在白名单 → 剥标签 + 标广告
    return { type: 'text', text: stripTags(text) || '[活动]', isPromo: true };
  }

  // 含 <a> 链接 → 广告/活动位(纯文字活动)
  if (/<\s*a\b/i.test(text)) {
    return { type: 'text', text: stripTags(text) || '[活动]', isPromo: true };
  }

  // 仅含 <font> / <span> / <b> 等行内格式化标签 → 正常快讯,只剥标签,不标广告
  return { type: 'text', text: stripTags(text) };
}

/**
 * 用正则提取首个匹配标签的指定属性值。不解析整个 HTML,只取第一个出现的 attr。
 * @param {string} html
 * @param {'img' | 'a'} tag
 * @param {'src' | 'href'} attr
 */
function extractAttr(html, tag, attr) {
  const re = new RegExp('<\\s*' + tag + '\\b[^>]*\\b' + attr + '\\s*=\\s*"([^"]+)"', 'i');
  const m = re.exec(html);
  return m ? m[1] : '';
}

function isAllowedImgUrl(url) {
  const lower = String(url).toLowerCase();
  return IMG_HOST_ALLOWLIST.some((prefix) => lower.startsWith(prefix));
}

function stripTags(html) {
  return html.replace(/<[^>]*>/g, '').trim();
}
