// [Render] 把 Flash[] 渲染到 DOM。纯 DOM API，绝不 innerHTML 用户文本(防 XSS)。
/** @typedef {import('../background/types.js').Flash} Flash */

import { parseRichContent } from './content-rich.js';

const JIN10_HOMEPAGE = 'https://www.jin10.com/';

/**
 * 完整重渲染列表(初始化 / 切筛选时使用)
 * @param {HTMLElement} container
 * @param {Flash[]} flashes  已是倒序(最新在前)
 */
export function renderList(container, flashes) {
  container.replaceChildren(...flashes.map(createItem));
}

/**
 * 把新增条目插到顶部(增量更新)
 * @param {HTMLElement} container
 * @param {Flash[]} fresh  已是倒序
 */
export function prependItems(container, fresh) {
  if (fresh.length === 0) return;
  const nodes = fresh.map(createItem);
  container.prepend(...nodes);
}

/**
 * 移除超出 max 的尾部 DOM 节点(避免 DOM 膨胀)
 * @param {HTMLElement} container
 * @param {number} max
 */
export function trimTo(container, max) {
  while (container.childElementCount > max) {
    container.lastElementChild.remove();
  }
}

/**
 * 决定是否在新条目插入后自动滚到顶部
 * @param {number} scrollTopBefore
 * @returns {boolean}
 */
export function shouldAutoScroll(scrollTopBefore) {
  return scrollTopBefore <= 8;
}

/**
 * 提取 HH:MM 显示；原始 time 形如 "2026-04-25 20:19:31"
 * @param {string} time
 */
export function shortTime(time) {
  const m = /\b(\d{2}):(\d{2}):\d{2}/.exec(time || '');
  return m ? m[1] + ':' + m[2] : '--:--';
}

/** @param {Flash} flash */
function createItem(flash) {
  const root = document.createElement('article');
  const importance = Number(flash.important) || 0;
  const importanceClass =
    importance >= 2 ? ' item--critical' : (importance >= 1 ? ' item--notable' : '');
  // 解析 content:可能是纯文本或含白名单图片 HTML(广告/活动位)
  const rich = parseRichContent(flash.content);
  const promoClass = rich.isPromo ? ' item--promo' : '';
  root.className = 'item' + importanceClass + promoClass;
  root.setAttribute('role', 'listitem');
  root.dataset.id = flash.id;

  const time = document.createElement('span');
  time.className = 'item__time';
  time.textContent = shortTime(flash.time);

  const star = document.createElement('span');
  star.className = 'item__star' + (importance <= 0 ? ' item__star--empty' : '');
  star.setAttribute('aria-label', '重要性 ' + importance);
  star.textContent = importance >= 2 ? '★★' : (importance >= 1 ? '★' : '·');

  const content = document.createElement('span');
  content.className = 'item__content';
  if (rich.isPromo) {
    const tag = document.createElement('span');
    tag.className = 'item__tag';
    tag.textContent = '广告';
    content.append(tag);
  }
  if (rich.type === 'image') {
    if (flash.title) {
      const title = document.createElement('span');
      title.className = 'item__title';
      title.textContent = flash.title + ' ';
      content.append(title);
    }
    const img = document.createElement('img');
    img.className = 'item__image';
    img.src = rich.imgSrc;
    img.loading = 'lazy';
    img.alt = rich.text;
    content.append(img);
  } else {
    // CRITICAL: textContent 防 XSS,绝不 innerHTML
    const textNode = document.createTextNode(
      flash.title ? (flash.title + ' ' + rich.text) : rich.text
    );
    content.append(textNode);
  }

  root.append(time, star, content);
  root.addEventListener('click', () => {
    // 富文本条目优先用解析出的 linkHref;否则 fallback 到 sourceLink 或首页
    const url = (rich.type === 'image' && rich.linkHref) || flash.sourceLink || JIN10_HOMEPAGE;
    chrome.tabs.create({ url })
      .catch((err) => console.error('[Render] open tab failed', err));
  });
  return root;
}
