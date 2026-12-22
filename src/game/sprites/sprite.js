import { hasFinaleArt, drawFinaleArt } from './finale-art.js';
/* Sprite cache, drawing with facing/scale, and collision profiles measured from the sprite pixels. */
import { ctx, cv, mk, snap } from '../core/canvas.js';
import { HD, drawHD } from './hd.js';
import { hasBonusArt, drawBonusArt } from './bonus-art.js';
import { hasMove } from './moves-art.js';
import { OX, OY, SH, SW, setTarget } from './primitives.js';
import { scale2x } from './scale2x.js';

/*
 * Poses of the directional moves, built from the authored frames: per attack phase (0.5 wind-up, 1 contact,
 * 0.25 recovery) the base pose, its frame/phase, a rotation around the body center and an offset in sheet pixels.
 */
const DERIVED = {
  upper: { 0.5: ['crouch', 0, 0], 1: ['win', 0, 0, -0.08], 0.25: ['jump', 1, 0] },
  axe: { 0.5: ['kick', 0, 0.5, -0.2], 1: ['kick', 0, 1, 0.26, 0, 2], 0.25: ['kick', 0, 0.25] },
  hook: { 0.5: ['punch', 0, 0.5, -0.1], 1: ['special', 0, 1, 0.04], 0.25: ['punch', 0, 0.25] },
  lunge: { 0.5: ['kick', 0, 0.5, -0.1], 1: ['kick', 0, 1, -0.07, 4], 0.25: ['kick', 0, 0.25] },
  ram: { 0.5: ['special', 0, 0.5, 0.06], 1: ['punch', 0, 0.5, 0.2, 4], 0.25: ['punch', 0, 0.25] },
  smash: { 0.5: ['special', 0, 0.5, -0.12, -3], 1: ['punch', 0, 1, 0.07, 4], 0.25: ['punch', 0, 0.25] },
  dive: { 0.5: ['jump', 0, 0], 1: ['kick', 0, 1, 0.55, 0, -10], 0.25: ['jump', 2, 0] },
  spike: { 0.5: ['win', 0, 0, -0.15], 1: ['punch', 0, 1, 0.5, 0, -10], 0.25: ['jump', 2, 0] },
  flip: { 0.5: ['jump', 0, 0, -0.5], 1: ['kick', 0, 1, -0.75, 0, -6], 0.25: ['jump', 1, 0] },
};
const SPR = new Map();
/** Sprites kept in memory: two fighters with every pose and tint fit; older ones are rebuilt on demand. */
const SPRITE_LIMIT = 300;
/** Poses with more than one drawing in the atlases. The others ignore `f`: caching them per frame built each one twice. */
const ANIMATED = new Set(['idle', 'walk', 'win', 'tumble', 'hit', 'jump', 'fall']);
function sprite(ch, pose, f, a, alt, tint) {
  if (f && !ANIMATED.has(pose) && (HD[ch.id] || hasFinaleArt(ch))) f = 0;
  const k = ch.id + '|' + pose + '|' + f + '|' + a + '|' + (alt ? 1 : 0) + '|' + (tint || '');
  let c = SPR.get(k);
  if (c) {
    SPR.delete(k);
    SPR.set(k, c);
    return c;
  }
  if (SPR.size >= SPRITE_LIMIT) SPR.delete(SPR.keys().next().value);
  if (tint) {
    const plain = sprite(ch, pose, f, a, alt, '');
    c = mk(plain.width, plain.height);
    c.hd = plain.hd;
    c.own = plain.own;
    c.dyed = { plain, tint };
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(plain, 0, 0);
    dye(g, tint, c);
    SPR.set(k, c);
    return c;
  }
  if ((DERIVED[pose] && !hasMove(ch.id, pose, f, a)) || pose === 'tumble') {
    c = derive(ch, pose, f, a, alt);
    SPR.set(k, c);
    return c;
  }
  const bonus = ch.id !== 'parrot' && hasBonusArt(ch.id);
  const finale = hasFinaleArt(ch);
  const hd = !!HD[ch.id] || bonus || finale;
  c = mk(SW * (hd ? 2 : 1), SH * (hd ? 2 : 1));
  c.hd = hd;
  if (bonus && ['car', 'cyber', 'byd'].includes(ch.id) && !alt)
    c.bonus = { id: ch.id, frame: Number(pose.slice(1)) || 0 };
  c.own = hd && (pose === 'down' || pose === 'fall');
  const g = c.getContext('2d', { willReadFrequently: true });
  if (finale) drawFinaleArt(g, ch, pose, f, a);
  else if (bonus) drawBonusArt(g, ch.id, Number(pose.slice(1)) || 0, OX * 2, OY * 2);
  else if (hd) drawHD(g, ch, pose, f, a);
  else {
    setTarget(g);
    try {
      ch.draw({ pose, f, a });
    } finally {
      setTarget(null);
    }
  }
  if (alt) {
    const id = g.getImageData(0, 0, c.width, c.height),
      d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i],
        gg = d[i + 1],
        b = d[i + 2];
      d[i] = b;
      d[i + 1] = r;
      d[i + 2] = gg;
    }
    g.putImageData(id, 0, 0);
  }
  SPR.set(k, c);
  return c;
}
/** Color the painted pixels of `c`: white hit flash, purple possession or blue ice. */
function dye(g, tint, c) {
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = tint === 'w' ? '#ffffff' : tint === 'p' ? 'rgba(170,60,255,.42)' : 'rgba(90,180,255,.55)';
  g.fillRect(0, 0, c.width, c.height);
}
/** Rotate and move a finished sprite around the body center (`tumble` is the jump pose in eight steps of a roll). */
function derive(ch, pose, f, a, alt) {
  const [base, frame, phase, rot = 0, dx = 0, dy = 0] =
    pose === 'tumble' ? ['jump', 1, 0, ((f % 8) * Math.PI) / 4] : DERIVED[pose][a] || DERIVED[pose][0.25];
  const src = sprite(ch, base, frame, phase, alt, ''),
    c = mk(src.width, src.height),
    g = c.getContext('2d', { willReadFrequently: true }),
    k = src.width / SW;
  c.hd = src.hd;
  const px = OX * k,
    py = (OY - ch.hurt.h * 0.5) * k;
  g.imageSmoothingEnabled = !!rot;
  g.imageSmoothingQuality = 'high';
  g.translate(px + (dx * k) / 2, py + (dy * k) / 2);
  g.rotate(rot);
  g.drawImage(src, -px, -py);
  return c;
}

function warmList(ch, alt) {
  const L = [];
  for (let f = 0; f < 8; f++)
    for (const pose of ['idle', 'walk', 'win', 'tumble']) L.push([ch, pose, f, 0, alt]);
  for (const f of [0, 1]) L.push([ch, 'hit', f, 0, alt]);
  for (const f of [0, 1, 2]) L.push([ch, 'jump', f, 0, alt]);
  for (let f = 0; f < 5; f++) L.push([ch, 'fall', f, 0, alt]);
  for (const pose of ['crouch', 'cblock', 'block', 'down']) L.push([ch, pose, 0, 0, alt]);
  for (const pose of [
    'punch',
    'cpunch',
    'kick',
    'ckick',
    'jpunch',
    'jkick',
    'special',
    ...Object.keys(DERIVED),
  ])
    for (const a of [0.5, 1, 0.25]) L.push([ch, pose, 0, a, alt]);
  // what the player needs first is popped first
  return L.reverse();
}
/** Build queued sprites, ready to draw, for at most `budget` milliseconds. */
function warm(list, budget = 5) {
  const end = performance.now() + budget;
  while (list.length && performance.now() < end) {
    const job = list.pop();
    if (typeof job === 'function') {
      job();
      continue;
    }
    const [ch, pose, f, a, alt] = job;
    trimmed(sprite(ch, pose, f, a, alt, ''));
  }
}

/**
 * The painted part of a sprite. Two thirds of every cell are transparent, and filling them cost more than the
 * characters themselves. On large screens the crop is also doubled with Scale2x, for cleaner outlines.
 */
function trimmed(img) {
  const dense = img.hd && cv.width > 960;
  if (img.trim && img.trim.dense === dense) return img.trim;
  if (img.dyed) {
    // Same outline as the plain sprite: dye its finished crop. Measuring and doubling it again cost several
    // milliseconds in the very frame a blow lands.
    const plain = trimmed(img.dyed.plain);
    if (!plain.c) return (img.trim = plain);
    const c = mk(plain.c.width, plain.c.height),
      g = c.getContext('2d');
    g.drawImage(plain.c, 0, 0);
    dye(g, img.dyed.tint, c);
    return (img.trim = { ...plain, c });
  }
  const w = img.width,
    h = img.height,
    d = new Uint32Array(img.getContext('2d').getImageData(0, 0, w, h).data.buffer);
  let l = w,
    r = -1,
    t = h,
    b = -1;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++)
      if (d[i]) {
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < t) t = y;
        b = y;
      }
  if (r < 0) return (img.trim = { dense, c: null });
  const k = img.hd ? 0.5 : 1;
  // one transparent pixel around the art keeps its edges soft when scaled
  const cut = mk(r - l + 3, b - t + 3);
  cut.getContext('2d').drawImage(img, l, t, r - l + 1, b - t + 1, 1, 1, r - l + 1, b - t + 1);
  return (img.trim = {
    dense,
    c: dense ? scale2x(cut) : cut,
    x: (l - 1) * k - OX,
    y: (t - 1) * k - OY,
    w: cut.width * k,
    h: cut.height * k,
  });
}
/** Draw a sprite standing at (x, y). `rot` turns it around a point `pivot` pixels above the feet. */
function drawSpr(img, x, y, dir, scale = 1, lying = false, alpha = 1, rot = 0, pivot = 0) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(snap(x), snap(y));
  if (dir < 0) ctx.scale(-1, 1);
  if (rot) {
    ctx.translate(0, -pivot);
    ctx.rotate(rot);
    ctx.translate(0, pivot);
  }
  if (lying && !img.own) {
    ctx.translate(26, -12);
    ctx.rotate(-Math.PI / 2);
  }
  if (img.bonus) drawBonusArt(ctx, img.bonus.id, img.bonus.frame, 0, 0, scale * 0.5);
  else {
    const t = trimmed(img);
    if (t.c) {
      if (t.dense) ctx.imageSmoothingQuality = 'low';
      ctx.drawImage(t.c, t.x * scale, t.y * scale, t.w * scale, t.h * scale);
    }
  }
  ctx.restore();
}
/* ---- collision profiles measured from the sprites themselves ---- */
function sprBox(img, minX) {
  const k = img.hd ? 2 : 1,
    d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data;
  let l = 1e9,
    r = -1e9,
    t = 1e9,
    b = -1e9;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      if (d[(y * img.width + x) * 4 + 3] < 128) continue;
      const lx = x / k - OX,
        ly = y / k - OY;
      if (minX !== undefined && lx <= minX) continue;
      if (lx < l) l = lx;
      if (lx > r) r = lx;
      if (ly < t) t = ly;
      if (ly > b) b = ly;
    }
  return l > r ? null : { l, r, t, b };
}
function profile(ch) {
  if (ch._prof) return ch._prof;
  const st = sprBox(sprite(ch, 'idle', 0, 0, false, '')) || {
      l: -ch.hurt.w / 2,
      r: ch.hurt.w / 2,
      t: -ch.hurt.h,
      b: 0,
    },
    cr = sprBox(sprite(ch, 'crouch', 0, 0, false, '')) || { t: st.t * 0.62 };
  const w = st.r - st.l,
    P = { l: st.l + w * 0.12, r: st.r - w * 0.12, t: st.t + 2, ct: cr.t + 2 };
  const tune = (pose, key, lowY) => {
    const img = sprite(ch, pose, 0, 1, false, ''),
      fr = sprBox(img, P.r + 2);
    if (!fr || fr.r < P.r + 8) {
      P[key] = null;
      return;
    }
    const tip = sprBox(img, fr.r - 12);
    let y0 = tip.t - 5,
      y1 = tip.b + 5;
    if (lowY !== undefined) y0 = Math.max(y0, lowY);
    if (y1 - y0 < 12) {
      const m = (y0 + y1) / 2;
      y0 = m - 6;
      y1 = m + 6;
    }
    P[key] = { x0: P.r - 10, x1: fr.r + 3, y0, y1 };
  };
  tune('punch', 'p');
  tune('kick', 'k');
  tune('cpunch', 'cp', cr.t - 4);
  tune('ckick', 'ck', -18);
  tune('jpunch', 'jp');
  tune('jkick', 'jk');
  ch._prof = P;
  return P;
}
function portrait(ch, x, y, w, h) {
  const img = sprite(ch, 'idle', 0, 0, false, ''),
    k = img.hd ? 2 : 1;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, (OX - w / 2) * k, (OY - ch.hurt.h - 4) * k, w * k, h * k, x, y, w, h);
  ctx.restore();
}

export { drawSpr, portrait, profile, sprite, warm, warmList };
