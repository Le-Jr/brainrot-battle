/* Particles, floating popups and hit rings. */
import { FLOOR } from '../config.js';
import { ctx, snap, txt } from '../core/canvas.js';
import { rnd } from '../core/math.js';
import { drawBursts } from './impact.js';

/* ============================== EFFECTS ============================== */
const FX = { parts: [], pops: [], rings: [], bursts: [] };
/** Particles beyond this are not worth their fill cost: a super with rubble and smoke stays under it. */
const MAX_PARTS = 280;
function resetFX() {
  for (const list of Object.values(FX)) list.length = 0;
}
/** Drop finished items in place, without allocating a new array every step. */
function prune(list, alive) {
  let n = 0;
  for (const item of list) if (alive(item)) list[n++] = item;
  list.length = n;
}
function spark(x, y, cols, n, spd, grav = 0.12) {
  n = Math.min(n, MAX_PARTS - FX.parts.length);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2,
      s = rnd(spd * 0.3, spd);
    FX.parts.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 0.6,
      life: rnd(10, 22),
      c: cols[i % cols.length],
      s: Math.random() < 0.35 ? 2 : 1,
      g: grav,
    });
  }
}
function popup(x, y, text, col = '#ffe066', size = 8) {
  FX.pops.push({ x, y, text, col, life: 46, size });
}
function updFX() {
  for (const p of FX.parts) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += p.g;
    p.vx *= 0.96;
    p.life--;
    if (p.y > FLOOR + 2) {
      p.y = FLOOR + 2;
      p.vy *= -0.3;
    }
  }
  prune(FX.parts, (p) => p.life > 0);
  for (const p of FX.pops) {
    // quick rise that settles, instead of a constant drift
    p.y -= Math.max(0.15, (p.life - 28) * 0.075);
    p.life--;
  }
  prune(FX.pops, (p) => p.life > 0);
  for (const r of FX.rings) r.t++;
  prune(FX.rings, (r) => r.t < 10);
  for (const b of FX.bursts) b.t++;
  prune(FX.bursts, (b) => b.t < 12);
}
function drawFX(cam) {
  for (const r of FX.rings) {
    if (r.t < 0) continue;
    const L = 4 + r.t * 2.2,
      x = Math.round(r.x - cam),
      y = Math.round(r.y);
    ctx.fillStyle = r.t < 4 ? '#ffffff' : r.c;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + 0.2,
        ex = Math.round(Math.cos(a) * L),
        ey = Math.round(Math.sin(a) * L);
      const l2 = L * 0.55;
      ctx.fillRect(x + Math.round(Math.cos(a) * l2), y + Math.round(Math.sin(a) * l2), 2, 2);
      ctx.fillRect(x + ex, y + ey, 1, 1);
    }
  }
  for (const p of FX.parts) {
    ctx.fillStyle = p.c;
    const x = snap(p.x - cam),
      y = snap(p.y);
    ctx.fillRect(x, y, p.s, p.s);
    // fast sparks leave a short streak
    if (p.s === 1 && Math.abs(p.vx) + Math.abs(p.vy) > 1.6)
      ctx.fillRect(x - p.vx * 0.9, y - p.vy * 0.9, 1, 1);
  }
  drawBursts(cam);
  for (const p of FX.pops) {
    const a = Math.min(1, p.life / 12);
    ctx.globalAlpha = a;
    txt(p.text, Math.round(p.x - cam), Math.round(p.y), p.size, p.col, 'center');
    ctx.globalAlpha = 1;
  }
}

export { FX, drawFX, popup, resetFX, spark, updFX };
