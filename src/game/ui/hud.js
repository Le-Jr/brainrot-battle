/* Fight HUD: slanted life bars, portrait chips, name plates, timer emblem, power gauges, combo counter, move-name
   callouts and the round/K.O. banners. Side 0 is the left player, side 1 the right one (mirrored). Whatever does not
   change from frame to frame goes through layer(), which keeps it as one ready-made image. */
import { REDUCED, W } from '../config.js';
import { ctx, layer, txt, vgrad } from '../core/canvas.js';
import { shade } from '../core/color.js';
import { sprite } from '../sprites/sprite.js';
import { frameBox, plate, sparkle } from './arcade.js';
import { fitShot, headShot } from './portrait.js';
import { UI, fitLabel } from './theme.js';

const BAR = { y: 8, h: 10, w: 106, skew: 4, inset: 34 };
const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);

/** Rows r0..r1 of a slanted bar of height h: row r is shifted by skew·(1 − r/(h−1)). Keeps every row pixel-crisp. */
function rows(x, y, w, h, skew, fill, r0 = 0, r1 = h) {
  if (w <= 0) return;
  ctx.fillStyle = fill;
  for (let r = r0; r < r1; r++)
    ctx.fillRect(x + Math.round(skew * (1 - r / Math.max(1, h - 1))), y + r, w, 1);
}

/** Rectangle with chamfered corners (the timer emblem). */
function chamfer(x, y, w, h, fill, cut) {
  ctx.fillStyle = fill;
  for (let i = 0; i <= cut; i++) ctx.fillRect(x + cut - i, y + i, w - (cut - i) * 2, h - i * 2);
}

/** Life bar fill: remaining health, the damage of the current combo still lit behind it, and a travelling shine. */
function lifeFill(side, frac, trail, t, hitFlash) {
  const { y, h, w } = BAR,
    sk = side ? -BAR.skew : BAR.skew,
    x = side ? W - BAR.inset - w : BAR.inset,
    hw = Math.round(w * Math.min(1, Math.max(0, frac)) * 2) / 2,
    dw = Math.round(w * Math.min(1, Math.max(0, trail)) * 2) / 2,
    hx = side ? x + w - hw : x;
  if (dw > hw)
    rows(
      side ? x + w - dw : x + hw,
      y,
      dw - hw,
      h,
      sk,
      hitFlash ? '#ffffff' : vgrad(y, h, ['#ff8a80', '#e8343f', '#8a1420']),
    );
  const low = frac < 0.3,
    hot = low && (t >> 3) & 1;
  rows(
    hx,
    y,
    hw,
    h,
    sk,
    low
      ? vgrad(y, h, [hot ? '#ffe0b0' : '#ffb070', '#ff5a2a', '#a8180c'])
      : vgrad(y, h, ['#fff9c8', '#f8cd55', '#e8860e']),
  );
  if (hw > 0) {
    rows(hx, y, hw, h, sk, 'rgba(255,255,255,.55)', 1, 3);
    rows(hx, y, hw, h, sk, 'rgba(90,30,0,.35)', h - 2, h);
    // bright leading edge: the eye finds the exact amount at a glance
    rows(side ? hx : hx + hw - 1, y, 1, h, sk, '#ffffff');
  }
  for (let q = 1; q < 4; q++) rows(x + Math.round((w * q) / 4), y, 1, h, sk, 'rgba(0,0,0,.28)');
  const s = REDUCED ? 999 : (t * 2) % (w + 160);
  if (s < hw - 5) rows(side ? x + w - s - 5 : x + s, y, 5, h, sk, 'rgba(255,255,255,.28)');
}

/** Everything of one side that only changes between rounds: frames, plates, name and medals. */
function fixedParts(side, f, wins, need, tag, how) {
  const { y, h, w } = BAR,
    sk = side ? -BAR.skew : BAR.skew,
    x = side ? W - BAR.inset - w : BAR.inset,
    accent = side ? UI.p2 : UI.p1;
  rows(x - 2, y - 2, w + 4, h + 4, sk, UI.ink);
  rows(x - 1, y - 1, w + 2, h + 2, sk, vgrad(y - 1, h + 2, ['#fff2b0', '#c98a2a', '#6a3a08']));
  rows(x, y, w, h, sk, vgrad(y, h, ['#2e0c1c', '#12040c']));
  const py = y + h + 3,
    pw = 84,
    px = side ? x + w - pw : x;
  plate(px, py, pw, 9, UI.panel, side ? -2 : 2);
  ctx.fillStyle = accent;
  ctx.fillRect(px, py + 9, pw, 1);
  fitLabel(f.ch.short, side ? px + pw - 4 : px + 4, py + 1, pw - 8, 6, UI.white, side ? 'right' : 'left');
  if (tag) {
    // a tab in the player's color hanging from the portrait, as wide as it
    const tw = Math.max(23, tag.length * 6 + 5),
      tx = side ? W - 6 - tw : 6;
    ctx.fillStyle = UI.ink;
    ctx.fillRect(tx - 1, 29, tw + 2, 11);
    ctx.fillStyle = accent;
    ctx.fillRect(tx, 30, tw, 9);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(tx, 30, tw, 1);
    txt(tag, tx + tw / 2, 32, 6, UI.ink, 'center', null);
  }
  // round medals next to the timer, each with how that round was won
  for (let k = 0; k < need; k++) {
    const mx = side ? x + 2 + k * 11 : x + w - 11 - k * 11,
      my = y + h + 3,
      won = k < wins;
    ctx.fillStyle = UI.ink;
    ctx.fillRect(mx - 1, my - 1, 11, 11);
    ctx.fillStyle = won ? UI.goldDark : UI.line;
    ctx.fillRect(mx, my, 9, 9);
    ctx.fillStyle = won ? UI.gold : UI.panel;
    ctx.fillRect(mx + 1, my + 1, 7, 7);
    if (won) {
      ctx.fillStyle = UI.white;
      ctx.fillRect(mx + 1, my + 1, 7, 1);
      txt(WON_BY[how?.[k]] || WON_BY.ko, mx + 5, my + 2, 6, UI.ink, 'center', null);
    }
  }
}
/** Letter of each medal: K.O., Super, Perfect or time over. */
const WON_BY = { ko: 'K', super: 'S', perfect: 'P', time: 'T' };

const CELLS = 4,
  CELL = 19,
  GAP = 2;
const GAUGE = CELLS * CELL + (CELLS - 1) * GAP;
const gaugeBox = (side) => ({ gw: GAUGE, gh: 7, gy: 169, gx: side ? W - 10 - GAUGE : 10, gk: side ? -3 : 3 });

/** Framed head shot next to the life bar; rattles and flashes when hit, blue when frozen, darkens on K.O. */
function portraitChip(side, f, t) {
  const S = 23,
    hurt = f.st === 'hitstun' || f.st === 'down' || f.flash > 0,
    x = (side ? W - 6 - S : 6) + (hurt && !REDUCED && f.flash > 0 ? (t & 1 ? 1 : -1) : 0),
    y = 6;
  frameBox(x, y, S, S, side ? UI.p2 : UI.p1, vgrad(y, S, [shade(f.ch.col, -0.35), shade(f.ch.col, -0.75)]));
  if (f.isCar) fitShot(sprite(f.ch, f.poseInfo().pose, 0, 0, false, ''), x + 1, y + 1, S - 2, !!side);
  else {
    const tint = f.flash > 0 && f.flash & 2 ? 'w' : f.frozen > 0 ? 'b' : '';
    headShot(f.ch, x + 1, y + 1, S - 2, { tint, flip: !!side, t, alt: f.alt });
  }
  if (f.st === 'ko' || f.dead) {
    ctx.fillStyle = 'rgba(20,0,10,.55)';
    ctx.fillRect(x, y, S, S);
  } else if (hurt) {
    ctx.fillStyle = 'rgba(255,40,40,.22)';
    ctx.fillRect(x + 1, y + 1, S - 2, S - 2);
  }
}

/** Meter shown last for each fighter, to flash what was just spent. */
const spent = new WeakMap();
const POWER = ['#d8fff4', '#4af0d0', '#1a8a84'],
  SUPER = ['#ffe6fa', '#ff6ad5', '#a02a90'];

/** Power gauge in four cells: 1 pays an Impact, 2 an EX or a Chaos Cancel, 4 the Super. */
function powerGauge(side, f, t) {
  const { gx: x, gy: y, gw: w, gh: h, gk: sk } = gaugeBox(side),
    value = Math.max(0, Math.min(100, f.meter)),
    ready = Math.floor(value / 25),
    full = ready === CELLS,
    pulse = full && !REDUCED && (t >> 3) & 1;
  const memo = spent.get(f) || { value, from: value, t: -99 };
  if (value < memo.value - 5) Object.assign(memo, { from: memo.value, t });
  memo.value = value;
  spent.set(f, memo);
  const lost = t >= memo.t && t - memo.t < 16 ? memo.from : 0;
  for (let i = 0; i < CELLS; i++) {
    const part = (v) => Math.round(CELL * 2 * Math.min(1, Math.max(0, v / 25 - i))) / 2,
      left = i * (CELL + GAP),
      at = (from, size) => (side ? x + w - left - from - size : x + left + from),
      on = part(value),
      gone = part(lost);
    if (gone > on) rows(at(on, gone - on), y, gone - on, h, sk, UI.white);
    if (!on) continue;
    if (on < CELL) {
      rows(at(0, on), y, on, h, sk, POWER[2]); // still filling: dull, so only usable cells shine
      rows(at(Math.max(0, on - 1), 1), y, 1, h, sk, POWER[1]);
      continue;
    }
    rows(at(0, on), y, on, h, sk, vgrad(y, h, full ? SUPER : POWER));
    rows(at(0, on), y, on, h, sk, pulse ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.45)', 1, 2);
  }
  const color = full ? (pulse ? UI.white : SUPER[1]) : ready ? POWER[1] : UI.muted,
    align = side ? 'right' : 'left';
  txt(String(ready), side ? x - 9 : x + w + 10, y - 1, 8, color, 'center', null);
  // what can be paid now, on a chip only as wide as the word: legible on any floor without covering it
  const label = ['POW', 'IMPACTO', 'EX/CAOS', 'EX/CAOS', 'SUPER!'][ready],
    cw = label.length * 6 + 5;
  plate(side ? x - 16 - cw : x + w + 16, y - 1, cw, 9, 'rgba(5,8,18,.82)', side ? -2 : 2);
  txt(label, side ? x - 18 : x + w + 19, y + 1, 6, color, align, null);
}

/** One player's side of the HUD. `gauge` is off for the bonus-stage cars. */
function fighterHud(
  side,
  f,
  { wins = 0, how = null, need = 2, tick = 0, tag = side ? '2P' : '1P', gauge = true } = {},
) {
  const max = f.maxhp || 100,
    key = ['hud', side, f.ch.id, wins, need, tag, how?.slice(0, wins)].join();
  // two boxes instead of one tall, mostly empty image
  layer(key + 'T', side ? W / 2 : 0, 0, W / 2, 46, () => fixedParts(side, f, wins, need, tag, how));
  if (gauge)
    layer('gauge' + side, side ? W - 116 : 0, 164, 116, 16, () => {
      const { gx, gy, gw, gh, gk } = gaugeBox(side);
      // a plate under the gauge only: the floor between the two players stays visible
      plate(side ? gx - 14 : 0, gy - 4, gw + 24, 15, 'rgba(5,8,18,.82)', side ? -4 : 4);
      rows(gx - 2, gy - 2, gw + 4, gh + 4, gk, UI.ink);
      rows(gx - 1, gy - 1, gw + 2, gh + 2, gk, UI.line);
      rows(gx, gy, gw, gh, gk, UI.ink);
      for (let i = 0; i < CELLS; i++) rows(gx + i * (CELL + GAP), gy, CELL, gh, gk, '#12263a');
    });
  portraitChip(side, f, tick);
  lifeFill(side, f.hp / max, f.dhp / max, tick, f.dhpT > 26);
  if (gauge) powerGauge(side, f, tick);
}

/** Timer emblem between the bars; red and pulsing in the last 10 seconds. */
function timerEmblem(label, warn, t) {
  const x = W / 2 - 15,
    y = 4,
    w = 30,
    h = 29;
  layer('timer' + warn, x - 2, y - 2, w + 4, h + 4, () => {
    chamfer(x - 1, y - 1, w + 2, h + 2, UI.ink, 4);
    chamfer(x, y, w, h, warn ? UI.danger : UI.gold, 3);
    chamfer(x + 1, y + 1, w - 2, h - 2, UI.panel, 3);
    txt('TIME', W / 2, 7, 6, warn ? UI.danger : UI.muted, 'center', null);
  });
  const beat = warn && !REDUCED && t % 60 < 8 ? 1 : 0;
  txt(label, W / 2, 16 - beat, 12, warn ? (beat ? UI.white : UI.danger) : UI.white, 'center');
}

/** Dark fade behind the life bars, so they read on any stage. */
function hudBackdrop() {
  layer('hud-top', 0, 0, W, 42, () => {
    ctx.fillStyle = vgrad(0, 42, ['rgba(5,8,18,.92)', 'rgba(5,8,18,.6)', 'rgba(5,8,18,0)']);
    ctx.fillRect(0, 0, W, 42);
  });
}

/** Tiers of the combo counter: hits needed, label and the two inner colors of the number. */
const TIERS = [
  [10, 'BRAINROT!!', '#ffb0f4', '#c03aff'],
  [7, 'ULTRA!', '#ffb0a0', '#ff2a4a'],
  [5, 'SUPER!', UI.gold, '#ff5a2a'],
  [3, 'COMBO!', UI.gold, '#ff8a2a'],
  [2, 'COMBO', UI.white, UI.p2],
];
/** Combo counter: hits, tier, total damage and a bar with the time left before it fades. */
function comboCounter(side, c) {
  if (!c || c.t <= 0 || c.n < 2) return;
  const age = 70 - c.t,
    [, label, mid, low] = TIERS.find(([hits]) => c.n >= hits),
    pop = REDUCED ? 1 : 1 + Math.max(0, 7 - age) / 11,
    size = c.n >= 7 ? 24 : 16,
    n = String(c.n),
    width = n.length * size,
    x = side ? W - 10 : 10,
    y = 54,
    align = side ? 'right' : 'left',
    // slides in from the edge on the first hits, fades at the end
    slide = c.n === 2 ? Math.round((1 - ease(age / 6)) * 40) * (side ? 1 : -1) : 0;
  ctx.save();
  ctx.globalAlpha = Math.min(1, c.t / 12);
  ctx.translate(slide, 0);
  // dark slanted plate with the tier color on the screen edge: readable over the moon and over the sunset
  const pw = width + 18 + Math.max(label.length, 4) * 6,
    ph = size + 22;
  plate(side ? W - pw : 0, y - 4, pw, ph, 'rgba(5,8,18,.58)', side ? -8 : 8);
  plate(side ? W - 3 : 0, y - 4, 3, ph, low, 0);
  ctx.save();
  ctx.translate(side ? x - width / 2 : x + width / 2, y + size / 2);
  ctx.scale(pop, pop);
  txt(n, 0, -size / 2, size, vgrad(-size / 2, size, ['#ffffff', mid, low]), 'center');
  ctx.restore();
  const tx = side ? x - width - 5 : x + width + 5;
  txt('HITS', tx, y + size - 16, 6, UI.white, align);
  txt(label, tx, y + size - 6, 6, mid, align);
  if (c.dmg) txt(c.dmg + ' DANO', x, y + size + 5, 6, UI.white, align);
  const bw = 44,
    left = Math.round(bw * Math.min(1, c.t / 70)),
    by = y + size + 14;
  ctx.fillStyle = UI.ink;
  ctx.fillRect(side ? x - bw - 1 : x - 1, by - 1, bw + 2, 4);
  ctx.fillStyle = low;
  ctx.fillRect(side ? x - left : x, by, left, 2);
  ctx.restore();
}

/** Move names, counters and perfect guards: slanted plates that slide in under the name plate. */
function callouts(side, list) {
  list.forEach(({ text, col, t }, i) => {
    const w = text.length * 6 + 14,
      k = Math.min(ease(t / 7), t > 54 ? 1 - ease((t - 54) / 10) : 1),
      x = side ? W - Math.round(w * k) - 4 : Math.round(w * (k - 1)) + 4,
      y = 41 + i * 114; // the older one moves down next to the gauge, away from the combo counter
    if (k <= 0) return;
    ctx.save();
    ctx.globalAlpha = i ? 0.75 * k : k;
    plate(x, y, w, 10, UI.ink, side ? -3 : 3);
    ctx.fillStyle = col;
    ctx.fillRect(side ? x + w - 3 : x, y, 3, 10);
    // lighter than the accent: several fighter colors are too dark to read on the plate
    txt(
      text,
      side ? x + w - 7 : x + 8,
      y + 2,
      6,
      t < 5 ? UI.white : shade(col, 0.45),
      side ? 'right' : 'left',
      null,
    );
    ctx.restore();
  });
}

/**
 * Banner band across the screen: grows from the center with `k` (0..1), gold rules top and bottom.
 * `col` is the band color as "r,g,b".
 */
function band(y, h, k, col = '10,4,24') {
  const bw = Math.round(W * ease(k)),
    x = (W - bw) / 2;
  if (bw <= 0) return;
  ctx.fillStyle = `rgba(${col},.82)`;
  ctx.fillRect(x, y, bw, h);
  ctx.fillStyle = '#f8cd55';
  ctx.fillRect(x, y, bw, 1);
  ctx.fillRect(x, y + h - 1, bw, 1);
  ctx.fillStyle = 'rgba(255,210,58,.35)';
  ctx.fillRect(x, y + 2, bw, 1);
  ctx.fillRect(x, y + h - 3, bw, 1);
}

/** Winner plate under the K.O. / TEMPO banner. */
function winnerPlate(label, col, perfect, t) {
  const w = label.length * 8 + 24,
    x = (W - w) / 2,
    y = 102;
  plate(x - 1, y - 1, w + 2, 12, '#050812', 5);
  plate(x, y, w, 10, vgrad(y, 10, [shade(col, 0.3), col, shade(col, -0.45)]), 5);
  txt(label, W / 2 + 2, y + 1, 8, '#ffffff', 'center', '#080e20');
  if (perfect) {
    txt('PERFEITO!', W / 2, y + 16, 12, vgrad(y + 16, 12, ['#fff7b0', '#f8cd55', '#ff8a2a']), 'center');
    sparkle(W / 2 - 58, y + 18, (t % 40) / 40);
    sparkle(W / 2 + 58, y + 26, ((t + 20) % 40) / 40);
  }
}

export { band, callouts, comboCounter, fighterHud, hudBackdrop, timerEmblem, winnerPlate };
