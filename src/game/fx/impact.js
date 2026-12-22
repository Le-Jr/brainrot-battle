/*
 * Hit sparks and slash arcs. Each frame is painted once, pixel by pixel at sheet density (2 px per logical pixel),
 * and then copied, so they match the sprites and cost one drawImage each.
 */
import { REDUCED } from '../config.js';
import { ctx, mk } from '../core/canvas.js';
import { hex2rgb } from '../core/color.js';
import { hsh } from '../core/math.js';
import { FX } from './particles.js';

const cache = new Map();
/** Paint a square of `size` sheet pixels with `shade(x, y) -> [r, g, b, alpha] | null`, coordinates from the center. */
function paint(key, size, shade) {
  let c = cache.get(key);
  if (c) return c;
  c = mk(size, size);
  const g = c.getContext('2d'),
    img = g.createImageData(size, size),
    h = size / 2;
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i += 4) {
      const p = shade(x + 0.5 - h, y + 0.5 - h);
      if (!p) continue;
      img.data[i] = p[0];
      img.data[i + 1] = p[1];
      img.data[i + 2] = p[2];
      img.data[i + 3] = p[3] * 255;
    }
  g.putImageData(img, 0, 0);
  if (cache.size > 160) cache.clear();
  cache.set(key, c);
  return c;
}

/* ---- hit sparks: [radius in logical px, spikes, core, mid, edge, extra ring] ---- */
const BURSTS = {
  light: [15, 7, '#ffffff', '#fff07a', '#ff9a2a', 0],
  heavy: [25, 9, '#ffffff', '#ffd23a', '#ff5a2a', 1],
  counter: [31, 11, '#ffffff', '#ff8a6a', '#e0203a', 1],
  block: [14, 6, '#ffffff', '#9adcff', '#3f8ae0', 1],
  perfect: [24, 8, '#ffffff', '#c8f4ff', '#4ab4ff', 2],
  chaos: [44, 13, '#ffffff', '#ff9ae8', '#a03aff', 2],
};
const BURST_FRAMES = 6;
function burstFrame(kind, frame) {
  const [radius, spikes, core, mid, edge, rings] = BURSTS[kind],
    size = radius * 4 + 8,
    cols = [core, mid, edge].map(hex2rgb),
    p = frame / (BURST_FRAMES - 1),
    grow = [0.62, 1, 1.05, 1.08, 1.1, 1.12][frame],
    hollow = [0, 0, 0.2, 0.45, 0.68, 0.86][frame];
  return paint('b' + kind + frame, size, (x, y) => {
    const r = Math.hypot(x, y) / (radius * 2),
      a = Math.atan2(y, x),
      n = ((a / Math.PI + 1) / 2) * spikes,
      tooth = Math.abs((n % 1) - 0.5) * 2, // 1 on the ray, 0 between two rays
      long = 0.55 + 0.45 * hsh(Math.floor((n + 0.5) % spikes) + spikes),
      reach = grow * (0.3 + 0.7 * long * tooth ** 1.7) * (1 - 0.35 * p * (1 - tooth));
    if (r < reach && r > reach * hollow) {
      const depth = r / reach;
      return [...cols[depth < 0.45 - p * 0.3 ? 0 : depth < 0.78 ? 1 : 2], 1];
    }
    for (let k = 0; k < rings; k++) {
      const at = (0.35 + p * 0.62) * (1 - k * 0.24);
      if (frame > 0 && Math.abs(r - at) < 0.035 * (1 - p) + 0.012) return [...cols[1], 0.9 - p * 0.5];
    }
    return null;
  });
}
/** Spawn a hit spark. */
function burst(kind, x, y, dir = 1) {
  if (FX.bursts.length > 12) FX.bursts.shift();
  FX.bursts.push({ kind, x, y, dir, t: 0 });
}
function drawBursts(cam) {
  for (const b of FX.bursts) {
    const frame = Math.min(BURST_FRAMES - 1, b.t >> 1),
      c = burstFrame(b.kind, REDUCED ? Math.max(2, frame) : frame),
      s = c.width / 2;
    ctx.drawImage(c, Math.round((b.x - cam) * 2 - s) / 2, Math.round(b.y * 2 - s) / 2, s, s);
  }
}

/* ---- slash arcs: start angle, sweep, x and y radius factors, thickness (angles grow clockwise, 0 = forward) ---- */
const ARCS = {
  thrust: { from: -0.95, sweep: 1.8, rx: 1, ry: 0.4, w: 0.3 },
  up: { from: 1.25, sweep: -2.75, rx: 0.82, ry: 1.05, w: 0.3 },
  down: { from: -1.95, sweep: 2.75, rx: 0.95, ry: 1, w: 0.3 },
  low: { from: -0.7, sweep: 1.9, rx: 1, ry: 0.24, w: 0.4 },
  spin: { from: 0, sweep: Math.PI * 2, rx: 1, ry: 0.3, w: 0.3 },
};
const ARC_SIZE = 176; // sheet pixels
const SPAN = [
  [0, 0.55],
  [0.08, 0.95],
  [0.35, 1],
  [0.68, 1],
];
function arcFrame(kind, col, frame) {
  const { from, sweep, rx, ry, w } = ARCS[kind],
    [r, g, b] = hex2rgb(col),
    light = [r, g, b].map((v) => v + (255 - v) * 0.55),
    [tail, head] = SPAN[frame],
    alpha = [0.95, 0.9, 0.7, 0.42][frame];
  return paint('a' + kind + col + frame, ARC_SIZE, (x, y) => {
    const nx = x / rx / (ARC_SIZE / 2 - 2),
      ny = y / ry / (ARC_SIZE / 2 - 2),
      rad = Math.hypot(nx, ny);
    if (rad > 1 || rad < 1 - w) return null;
    let a = Math.atan2(ny, nx) - from;
    if (sweep > 0) while (a < 0) a += Math.PI * 2;
    else while (a > 0) a -= Math.PI * 2;
    const u = kind === 'spin' ? (a / sweep + frame * 0.27) % 1 : a / sweep;
    if (kind === 'spin' ? u < 0.25 : u < tail || u > head) return null;
    // a crescent: thin at the tail, full near the head, closing to a point
    const k = kind === 'spin' ? (u - 0.25) / 0.75 : (u - tail) / (head - tail),
      thick = w * Math.min(1, k * 1.25) * Math.min(1, (1 - k) * 7),
      depth = (1 - rad) / Math.max(0.001, thick);
    if (depth > 1) return null;
    // ordered dither where the trail fades, like the arcade boards without alpha did
    if (k < 0.3 && ((Math.floor(x) + Math.floor(y)) & 1) === 0) return null;
    return depth < 0.3 ? [255, 255, 255, alpha] : depth < 0.65 ? [...light, alpha] : [r, g, b, alpha * 0.8];
  });
}
/** Slash of a strike: `k` frames into its active window, tip aligned with the end of the hitbox `b` (world x). */
function drawArc(kind, col, k, dir, x, y, b, big) {
  const frame = Math.min(3, k >> 1),
    c = arcFrame(kind, col, frame),
    { rx, ry } = ARCS[kind],
    reach = b.w * (kind === 'spin' ? 0.62 : big ? 0.92 : 0.8),
    size = Math.min(92, Math.max(46, (reach / rx) * 1.5)),
    r = size / 2;
  // the body sits between x and the far edge of the box
  const cx = x + dir * (kind === 'spin' ? 0 : Math.max(4, b.w - r * rx - 6)),
    cy = kind === 'low' ? Math.min(y - 3, b.y + b.h - r * ry * 0.4) : b.y + b.h * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  if (dir < 0) ctx.scale(-1, 1);
  ctx.drawImage(c, -r, -r, size, size);
  ctx.restore();
}

/** One job per effect frame a fighter of color `col` can show, for the warm-up queue. */
function effectJobs(col) {
  const jobs = [];
  for (const kind of Object.keys(BURSTS))
    for (let f = 0; f < BURST_FRAMES; f++) jobs.push(() => burstFrame(kind, f));
  for (const kind of Object.keys(ARCS)) for (let f = 0; f < 4; f++) jobs.push(() => arcFrame(kind, col, f));
  return jobs;
}

export { ARCS, BURSTS, burst, drawArc, drawBursts, effectJobs };
