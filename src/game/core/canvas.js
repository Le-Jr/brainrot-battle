/* Main canvas binding plus low-level drawing helpers (offscreen canvases, rects, pixel ellipses, outlined text). */
import { pixelText } from './pixel-font.js';
import { FONT, W, H } from '../config.js';

/** Display-resolution canvas; all gameplay coordinates remain in logical space. */
let cv = null,
  ctx = null;
/** Render budget chosen by the frame-time governor in scene.js (1 = native density). */
let quality = 1,
  applyResolution = null;
function setQuality(value) {
  if (value === quality) return;
  quality = value;
  applyResolution?.();
}
function initCanvas(canvas) {
  cv = canvas;
  ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return ctx;
}
/** Keep the backbuffer at display density, with a 4K desktop / 720p touch budget. */
function watchCanvasResolution(canvas) {
  const resize = () => {
    const width = canvas.clientWidth;
    if (!width) return; // Headless tools keep their explicitly requested resolution.
    const touch = globalThis.matchMedia?.('(pointer: coarse)').matches;
    const limit = touch ? 1280 : 3840;
    const pixels = Math.min(limit, Math.max(640, Math.ceil(width * (globalThis.devicePixelRatio || 1))));
    const targetWidth = Math.ceil(Math.max(640, pixels * quality) / 16) * 16;
    const targetHeight = (targetWidth * H) / W;
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }
  };
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);
  globalThis.addEventListener?.('resize', resize);
  applyResolution = resize;
  resize();
  return () => {
    if (applyResolution === resize) applyResolution = null;
    observer?.disconnect();
    globalThis.removeEventListener?.('resize', resize);
  };
}
function prepareFrame() {
  const scale = cv.width / W;
  if (scale !== layerScale) {
    clearLayers();
    layerScale = scale;
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = cv.width > 640;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha = 1;
}
/** Round a logical coordinate to the nearest physical pixel: sub-pixel motion without blurry edges. */
const snap = (v) => {
  const scale = cv.width / W;
  return Math.round(v * scale) / scale;
};

/*
 * Raster cache. Most of the frame time is spent filling pixels, not running JavaScript, so anything that looks
 * the same for many frames (outlined text, HUD frames) is painted once at display resolution and copied after that.
 * An image is only stored the second time it is requested: text that changes every frame never fills the cache.
 */
const LAYER_LIMIT = 320;
const layers = new Map(),
  seen = new Set();
let layerScale = 0;
function clearLayers() {
  layers.clear();
  seen.clear();
}
/** Paint `paint()` into the logical box (x, y, w, h) through the cache. `key` must describe everything it draws. */
function layer(key, x, y, w, h, paint) {
  const scale = cv.width / W,
    m = ctx.getTransform();
  // Zoomed or rotated text is drawn directly, so it stays sharp.
  if (scale !== layerScale || Math.abs(m.a - scale) > 1e-6 || m.b) return paint();
  const left = Math.floor(x * scale),
    top = Math.floor(y * scale),
    id = key + '|' + (x * scale - left).toFixed(2) + '|' + (y * scale - top).toFixed(2);
  let c = layers.get(id);
  if (!c) {
    if (!seen.has(id)) {
      if (seen.size > 1200) seen.clear();
      seen.add(id);
      return paint();
    }
    c = mk(Math.ceil(w * scale) + 1, Math.ceil(h * scale) + 1);
    const main = ctx,
      g = c.getContext('2d');
    g.setTransform(scale, 0, 0, scale, -left, -top);
    g.imageSmoothingEnabled = main.imageSmoothingEnabled;
    ctx = g;
    try {
      paint();
    } finally {
      ctx = main;
    }
    if (layers.size >= LAYER_LIMIT) layers.delete(layers.keys().next().value);
  } else layers.delete(id);
  layers.set(id, c); // most recently used last
  ctx.drawImage(c, left / scale, top / scale, c.width / scale, c.height / scale);
}

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function R(g, x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function fe(g, cx, cy, rx, ry, c) {
  g.fillStyle = c;
  cx = Math.round(cx);
  cy = Math.round(cy);
  for (let y = -ry; y <= ry; y++) {
    const k = 1 - (y / (ry + 0.5)) ** 2;
    if (k < 0) continue;
    const hw = Math.floor((rx + 0.5) * Math.sqrt(k));
    g.fillRect(cx - hw, cy + y, hw * 2 + 1, 1);
  }
}
/*
 * Press Start 2P has no uppercase accented letters (MÚSICA came out as "MúSICA"). Those are drawn as the base
 * letter plus a pixel-art accent; the font is monospaced (advance = 1em), so every glyph cell is `size` wide.
 * Accent rectangles are in font units (size / 8), relative to the top-left of the glyph cell.
 */
const ACCENTS = {
  Á: ['A', 'acute'],
  À: ['A', 'grave'],
  Â: ['A', 'circ'],
  Ã: ['A', 'tilde'],
  É: ['E', 'acute'],
  È: ['E', 'grave'],
  Ê: ['E', 'circ'],
  Í: ['I', 'acute'],
  Ì: ['I', 'grave'],
  Ó: ['O', 'acute'],
  Ò: ['O', 'grave'],
  Ô: ['O', 'circ'],
  Õ: ['O', 'tilde'],
  Ú: ['U', 'acute'],
  Ù: ['U', 'grave'],
};
const MARKS = {
  acute: [
    [4, -3, 2, 1],
    [3, -2, 2, 1],
  ],
  grave: [
    [1, -3, 2, 1],
    [2, -2, 2, 1],
  ],
  circ: [
    [3, -3, 1, 1],
    [2, -2, 1, 1],
    [4, -2, 1, 1],
  ],
  tilde: [
    [2, -3, 2, 1],
    [5, -3, 1, 1],
    [1, -2, 1, 1],
    [4, -2, 2, 1],
  ],
};
/** Split uppercase accented letters into base letters plus accent marks (null when there are none). */
function splitAccents(s) {
  if (!/[À-Ý]/.test(s)) return null;
  const marks = [];
  const plain = Array.from(s, (c, i) => {
    const a = ACCENTS[c];
    if (!a) return c;
    marks.push([i, a[1]]);
    return a[0];
  }).join('');
  return marks.length ? { plain, marks } : null;
}
function drawMarks(marks, n, x, y, size, align, col, o) {
  const u = size / 8,
    x0 = align === 'center' ? x - (n * size) / 2 : align === 'right' ? x - n * size : x;
  ctx.fillStyle = col;
  for (const [i, type] of marks)
    for (const [mx, my, mw, mh] of MARKS[type])
      ctx.fillRect(x0 + i * size + mx * u - o, y + my * u - o, mw * u + o * 2, mh * u + o * 2);
}

function txt(s, x, y, size = 8, col = '#ffffff', align = 'left', ol = '#120a1c') {
  s = String(s);
  if (size <= 7 && typeof col === 'string' && cv.width <= 640) {
    pixelText(ctx, s, Math.round(x), Math.round(y), size, col, align, ol);
    return;
  }
  x = Math.round(x);
  y = Math.round(y);
  // Gradients are absolute, so the cache key stores where the text sits inside them.
  const paint = typeof col === 'string' ? col : col.id && col.id + '@' + (y - col.top);
  if (!paint) return drawText(s, x, y, size, col, align, ol);
  const w = s.length * size,
    left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  layer(
    't' + s + '|' + size + '|' + paint + '|' + align + '|' + ol,
    left - 4,
    y - size / 2 - 3,
    w + 9,
    size * 1.5 + 8,
    () => drawText(s, x, y, size, col, align, ol),
  );
}
function drawText(s, x, y, size, col, align, ol) {
  const acc = splitAccents(s);
  if (acc) s = acc.plain;
  ctx.font = size + 'px ' + FONT;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  if (ol) {
    ctx.fillStyle = ol;
    const o = size >= 16 ? 2 : 1;
    for (const [dx, dy] of [
      [-o, 0],
      [o, 0],
      [0, -o],
      [0, o],
      [o, o],
      [-o, o],
      [o, -o],
      [-o, -o],
    ])
      ctx.fillText(s, x + dx, y + dy);
    if (size >= 16) {
      ctx.fillText(s, x + o + 1, y + o + 1);
    }
  }
  if (acc && ol) drawMarks(acc.marks, s.length, x, y, size, align, ol, size >= 16 ? 2 : 1);
  ctx.fillStyle = col;
  ctx.fillText(s, x, y);
  if (acc) drawMarks(acc.marks, s.length, x, y, size, align, col, 0);
}
const gradients = new Map();
/** Vertical gradient from y to y + h. Gradients are immutable once built, so equal requests share one object. */
function vgrad(y, h, stops) {
  const shape = h + ':' + stops.join(),
    key = y + ':' + shape;
  let g = gradients.get(key);
  if (g) return g;
  g = ctx.createLinearGradient(0, y, 0, y + h);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  g.id = shape;
  g.top = y;
  if (gradients.size > 400) gradients.clear();
  gradients.set(key, g);
  return g;
}
function wrapTxt(s, n) {
  const out = [];
  let line = '';
  for (const w of s.split(' ')) {
    if (line && (line + w).length > n) {
      out.push(line.trimEnd());
      line = '';
    }
    line += w + ' ';
  }
  if (line.trim()) out.push(line.trimEnd());
  return out;
}
const wrap = wrapTxt;

export {
  R,
  clearLayers,
  ctx,
  cv,
  fe,
  initCanvas,
  layer,
  mk,
  prepareFrame,
  quality,
  setQuality,
  snap,
  txt,
  vgrad,
  watchCanvasResolution,
  wrap,
  wrapTxt,
};
