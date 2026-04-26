// [Jin10WS] WebSocket 实时推送接入 wss://wss-flash-2.jin10.com/
// 消息格式（来自抓包）:
//   { "event": "flash-hot-changed", "data": [ ...Flash[] ] }
//   { "event": "jad_update", "data": { ... } }  ← 广告，忽略
// permessage-deflate 压缩，但浏览器 WebSocket 自动解压，JS 层收到明文 JSON。

const WS_URL = 'wss://wss-flash-2.jin10.com/';
const RECONNECT_DELAYS_MS = [3000, 6000, 15000, 30000, 60000];

/** @typedef {import('./types.js').Flash} Flash */

/**
 * @callback OnFlashCallback
 * @param {Flash[]} flashes  本次推送的条目（已 normalize，数组长度 >= 1）
 */

let ws = null;
let reconnectAttempt = 0;
let reconnectTimer = null;
let stopped = false;
/** @type {OnFlashCallback|null} */
let onFlashCb = null;

/**
 * 启动 WebSocket 监听。
 * @param {OnFlashCallback} onFlash  每次收到新快讯时调用
 */
export function startWS(onFlash) {
  stopped = false;
  onFlashCb = onFlash;
  connect();
}

/** 永久停止（扩展卸载 / 测试销毁用）。 */
export function stopWS() {
  stopped = true;
  clearReconnectTimer();
  closeSocket();
  onFlashCb = null;
}

function connect() {
  if (stopped) return;
  clearReconnectTimer();
  closeSocket();

  try {
    ws = new WebSocket(WS_URL);
  } catch (err) {
    console.error('[Jin10WS] WebSocket() threw', err && err.message);
    scheduleReconnect();
    return;
  }

  ws.onopen = () => {
    console.log('[Jin10WS] connected');
    reconnectAttempt = 0;
  };

  ws.onmessage = (evt) => {
    handleMessage(evt.data);
  };

  ws.onerror = (evt) => {
    // Chrome 不暴露 evt.message，仅记录类型
    console.error('[Jin10WS] onerror type=' + evt.type);
  };

  ws.onclose = (evt) => {
    console.warn('[Jin10WS] closed code=' + evt.code + ' clean=' + evt.wasClean);
    ws = null;
    if (!stopped) scheduleReconnect();
  };
}

/**
 * 处理一条 WebSocket 消息。
 * @param {string|Blob} raw
 */
async function handleMessage(raw) {
  let text;
  try {
    text = raw instanceof Blob ? await raw.text() : String(raw);
  } catch (err) {
    console.error('[Jin10WS] blob.text() failed', err && err.message);
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    // 心跳等非 JSON 帧，静默忽略
    return;
  }

  if (!parsed || parsed.event !== 'flash-hot-changed') return;
  if (!Array.isArray(parsed.data) || parsed.data.length === 0) return;

  const flashes = parsed.data.map(normalizeItem).filter((f) => f !== null);
  if (flashes.length === 0) return;

  if (typeof onFlashCb === 'function') {
    try {
      onFlashCb(flashes);
    } catch (err) {
      console.error('[Jin10WS] onFlash callback threw', err && err.message);
    }
  }
}

/**
 * 将 WS 推送的原始条目规范化为 Flash 形状。
 * @param {any} item
 * @returns {Flash|null}
 */
function normalizeItem(item) {
  if (!item || typeof item !== 'object') return null;
  const data = item.data && typeof item.data === 'object' ? item.data : {};
  const id = String(item.id ?? '');
  if (!id) return null;
  return {
    id,
    time: String(item.time ?? ''),
    type: Number(item.type ?? 0),
    important: Number(item.important ?? 0),
    content: String(data.content ?? ''),
    title: String(data.title ?? ''),
    sourceLink: String(data.source_link ?? ''),
  };
}

function scheduleReconnect() {
  if (stopped) return;
  const delay = RECONNECT_DELAYS_MS[Math.min(reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)];
  reconnectAttempt += 1;
  console.log('[Jin10WS] reconnect in ' + delay + 'ms attempt=' + reconnectAttempt);
  reconnectTimer = setTimeout(connect, delay);
}

function clearReconnectTimer() {
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function closeSocket() {
  if (ws !== null) {
    try { ws.close(); } catch { /* ignore */ }
    ws = null;
  }
}
