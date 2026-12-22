/*
 * Directional specials. Every fighter keeps the neutral special of specials.js and adds five moves:
 * rush (→), back (←), up (↑), down (↓) and air. They are data; runMove() plays them.
 *
 * Kinds
 *   strike   the body is the weapon: start-up `st`, active `on`, total `end`, speed `vx`/`vy`, `hits`, box shape
 *   shot     fires `shots`; `beh` picks how each projectile behaves (see updateShot in projectiles.js)
 *   counter  a stance: being hit inside the window answers with `hit` (`tp` appears behind, `reflect` returns shots)
 *   grab     unblockable at close range, loses to jumps
 *   rewind   goes back to where the fighter stood a moment ago and leaves a shot behind
 *
 * `dmg` is the total of a normal use. EX adds a hit (+30% damage), Super adds two (about double damage).
 */
import { AU } from '../audio/synth.js';
import { FLOOR, W, WORLD } from '../config.js';
import { clamp } from '../core/math.js';
import { FX, spark } from '../fx/particles.js';
import { profile } from '../sprites/sprite.js';

const strike = (name, o) => ({
  name,
  kind: 'strike',
  st: 7,
  on: 12,
  end: 34,
  vx: 4,
  dmg: 11,
  hits: 1,
  box: 'mid',
  lvl: 'mid',
  push: 3,
  stun: 20,
  pose: 'ram',
  arc: 'thrust',
  ...o,
});
const rise = (name, o) =>
  strike(name, {
    st: 6,
    end: 40,
    vx: 1.4,
    vy: -5.2,
    dmg: 12,
    box: 'rise',
    push: 1.5,
    launch: 1,
    pose: 'upper',
    arc: 'up',
    ...o,
  });
const slide = (name, o) =>
  strike(name, {
    st: 9,
    on: 11,
    vx: 3.2,
    dmg: 10,
    box: 'low',
    lvl: 'low',
    kd: 1,
    low: 1,
    pose: 'ckick',
    arc: 'low',
    ...o,
  });
const plunge = (name, o) =>
  strike(name, {
    st: 6,
    on: 60,
    end: 80,
    vx: 2.6,
    fall: 5.6,
    dmg: 10,
    box: 'plunge',
    lvl: 'high',
    gb: 1,
    pose: 'dive',
    arc: '',
    ...o,
  });
const shot = (name, o) => ({ name, kind: 'shot', st: 10, end: 32, pose: 'special', ...o });
const counter = (name, hit, o) => ({
  name,
  kind: 'counter',
  st: 3,
  on: 26,
  end: 44,
  pose: 'block',
  hit: { dmg: 15, stun: 22, bstun: 14, push: 4, lvl: 'mid', kd: 1, heavy: 1, wb: 1, ...hit },
  ...o,
});

const MOVES = {
  wave: {
    rush: strike('MORDIDA TURBO', { st: 8, vx: 5.2, push: 5, wb: 1, dmg: 11 }),
    back: shot('MARÉ BAIXA', {
      st: 9,
      vx: -3,
      shots: [{ type: 'wave', dx: 20, y: FLOOR - 9, vx: 2.1, w: 18, h: 18, dmg: 9, lvl: 'low', kd: 1 }],
    }),
    up: rise('SALTO DO TUBARÃO'),
    down: slide('SURFE RASTEIRO', { vx: 3.8 }),
    air: plunge('MERGULHO AZUL', { vx: 3.4 }),
  },
  bat: {
    rush: strike('HOME RUN', {
      st: 15,
      on: 6,
      end: 40,
      vx: 1.6,
      dmg: 16,
      push: 6,
      wb: 1,
      heavy: 1,
      pose: 'smash',
    }),
    back: counter('NÃO RESPONDEU?', { dmg: 17 }),
    up: rise('DESPERTADOR', { dmg: 13 }),
    down: slide('VARRE SAHUR', { vx: 2.4, dmg: 11 }),
    air: plunge('BATE-ESTACA', { vx: 0.8, fall: 6.6, dmg: 12, pose: 'spike', quake: 1 }),
  },
  bomb: {
    rush: strike('VOO RASANTE', { st: 10, on: 18, end: 42, vx: 5.4, vy: -2.2, dmg: 12, kd: 1 }),
    back: shot('CAMPO MINADO', {
      st: 10,
      shots: [
        { type: 'bomb', beh: 'mine', dx: 14, dy: -16, vx: 1.2, w: 10, h: 10, dmg: 12, kd: 1, heavy: 1 },
      ],
    }),
    up: rise('DECOLAGEM', { vy: -5.8, dmg: 12 }),
    down: slide('POUSO DE BARRIGA', { vx: 4, on: 14, end: 40 }),
    air: shot('BOMBARDEIO', {
      st: 7,
      float: 1,
      shots: [
        { type: 'bomb', beh: 'fall', dx: 6, dy: -14, vx: 0.8, vy: 2, w: 8, h: 8, dmg: 6, kd: 1, heavy: 1 },
        { type: 'bomb', beh: 'fall', dx: 14, dy: -14, vx: 2.4, vy: 1.6, w: 8, h: 8, dmg: 6, kd: 1, heavy: 1 },
      ],
    }),
  },
  spin: {
    rush: strike('GRAND JETÉ', {
      st: 7,
      on: 18,
      end: 38,
      vx: 4.6,
      vy: -2.6,
      hits: 2,
      dmg: 11,
      kd: 1,
      pose: 'lunge',
    }),
    back: counter('REVERENZA', { dmg: 13, launch: 1, wb: 0 }, { on: 28 }),
    up: rise('FOUETTÉ', { hits: 3, on: 20, dmg: 13, spin: 1, box: 'around', pose: 'special', arc: 'spin' }),
    down: slide('PLIÉ CORTANTE', { hits: 2, on: 16, end: 36, vx: 2.6, dmg: 10, spin: 1 }),
    air: strike('CHUVA DE ESPUMA', {
      st: 5,
      on: 40,
      end: 60,
      vx: 2.2,
      fall: 1.8,
      hits: 3,
      rehit: 7,
      dmg: 11,
      box: 'around',
      kd: 1,
      spin: 1,
      pose: 'special',
      arc: 'spin',
    }),
  },
  quake: {
    rush: { name: 'ABRACCIO', kind: 'grab', st: 9, end: 38, range: 18, dmg: 17, vx: 1.6, pose: 'smash' },
    back: shot('RAIZ SURPRESA', {
      st: 12,
      shots: [
        {
          type: 'quake',
          beh: 'erupt',
          at: 'rival',
          y: FLOOR - 7,
          vx: 0,
          w: 24,
          h: 14,
          dmg: 11,
          lvl: 'low',
          launch: 1,
          kd: 1,
          heavy: 1,
        },
      ],
    }),
    up: rise('GALHADA', { dmg: 13, st: 7 }),
    down: slide('PISÃO', { vx: 1.4, dmg: 12, quake: 1, st: 11 }),
    air: plunge('QUEDA DA ÁRVORE', { vx: 1.2, fall: 6.4, dmg: 12, quake: 1 }),
  },
  banana: {
    rush: strike('CAMBALHOTA', {
      st: 6,
      on: 20,
      end: 36,
      vx: 4.4,
      hits: 2,
      dmg: 10,
      box: 'around',
      pose: 'tumble',
      arc: 'spin',
      kd: 1,
      dodge: 1,
    }),
    back: shot('CASCA NO CHÃO', {
      st: 8,
      end: 26,
      shots: [
        { type: 'banana', beh: 'trap', dx: -4, y: FLOOR - 5, vx: 0, w: 16, h: 9, dmg: 6, lvl: 'low', kd: 1 },
      ],
    }),
    up: rise('CIPÓ', { hits: 2, on: 14, dmg: 12, pose: 'flip' }),
    down: slide('ESCORREGÃO', { vx: 4.4, end: 32 }),
    air: shot('BANANA BOMBA', {
      st: 6,
      float: 1,
      shots: [{ type: 'banana', beh: 'fall', dx: 10, dy: -20, vx: 2.6, vy: 2.6, w: 12, h: 12, dmg: 9 }],
    }),
  },
  slash: {
    rush: strike('CORTE RELÂMPAGO', { st: 10, on: 7, end: 32, vx: 9, dmg: 12, through: 1, pose: 'smash' }),
    back: counter('SOMBRA', { dmg: 15, launch: 1, wb: 0 }, { tp: 1 }),
    up: rise('LUA CRESCENTE', { dmg: 12, vy: -5.6 }),
    down: slide('CORTA-TORNOZELO', { st: 8, on: 8, end: 30, vx: 4 }),
    air: plunge('LÂMINA CADENTE', { vx: 4.2, fall: 5, pose: 'spike' }),
  },
  clock: {
    rush: strike('TROMBADA', {
      st: 13,
      on: 14,
      end: 42,
      vx: 3.8,
      dmg: 14,
      push: 5,
      wb: 1,
      heavy: 1,
      armor: 1,
    }),
    back: {
      name: 'REBOBINAR',
      kind: 'rewind',
      st: 8,
      end: 24,
      pose: 'tumble',
      shots: [{ type: 'clock', dx: 0, dy: -34, vx: 1.2, w: 14, h: 14, dmg: 6, freeze: 34, push: 1 }],
    },
    up: rise('ESPINHO DO MEIO-DIA', { dmg: 13, vy: -4.8 }),
    down: slide('AREIA RASA', { vx: 2.2, on: 14, end: 36, hits: 2, dmg: 11 }),
    air: plunge('MEIO-DIA EM PONTO', { vx: 0.6, fall: 6.4, dmg: 11, quake: 1 }),
  },
  ring: {
    rush: strike('CHIFRADA CÓSMICA', { st: 11, on: 14, end: 40, vx: 5, dmg: 13, push: 5, wb: 1, heavy: 1 }),
    back: shot('ÓRBITA', {
      st: 10,
      shots: [{ type: 'ring', beh: 'return', dx: 24, dy: -34, vx: 4.2, acc: -0.09, w: 30, h: 16, dmg: 10 }],
    }),
    up: rise('VACA VOADORA', { dmg: 13 }),
    down: slide('COICE LUNAR', { dmg: 11 }),
    air: shot('LEITE EM METEORO', {
      st: 8,
      float: 1,
      shots: [
        {
          type: 'meteor',
          beh: 'fall',
          dx: 12,
          dy: -22,
          vx: 2,
          vy: 2.4,
          w: 12,
          h: 12,
          dmg: 11,
          kd: 1,
          heavy: 1,
        },
      ],
    }),
  },
  aegis: {
    rush: strike('CARGA DA LEGIÃO', { st: 9, on: 14, vx: 4.8, dmg: 12, push: 5, wb: 1, armor: 1 }),
    back: counter('ESCUDO ESPELHO', { dmg: 14 }, { reflect: 1, on: 30, end: 46 }),
    up: rise('ASA DA LIBERDADE', { dmg: 12, vy: -5.6 }),
    down: slide('RASTEIRA ROMANA', { dmg: 10 }),
    air: plunge('JUSTIÇA DO ALTO', { vx: 3, fall: 6 }),
  },
  cosmos: {
    rush: strike('INVESTIDA ESTELAR', { st: 11, on: 16, end: 42, vx: 5, hits: 2, dmg: 13, wb: 1, heavy: 1 }),
    back: shot('ANÉIS GÊMEOS', {
      st: 11,
      end: 36,
      shots: [
        { type: 'ring', beh: 'return', dx: 24, dy: -20, vx: 3.6, acc: -0.08, w: 30, h: 16, dmg: 7 },
        { type: 'ring', beh: 'return', dx: 24, dy: -52, vx: 4.6, acc: -0.09, w: 30, h: 16, dmg: 7 },
      ],
    }),
    up: rise('SUPERNOVA', { dmg: 13 }),
    down: slide('ECLIPSE BAIXO', { dmg: 11 }),
    air: shot('CHUVA DE METEOROS', {
      st: 8,
      float: 1,
      shots: [
        {
          type: 'meteor',
          beh: 'fall',
          dx: 8,
          dy: -22,
          vx: 0.8,
          vy: 2.4,
          w: 12,
          h: 12,
          dmg: 6,
          kd: 1,
          heavy: 1,
        },
        {
          type: 'meteor',
          beh: 'fall',
          dx: 16,
          dy: -22,
          vx: 2.8,
          vy: 2.2,
          w: 12,
          h: 12,
          dmg: 6,
          kd: 1,
          heavy: 1,
        },
      ],
    }),
  },
};
const moveOf = (ch, variant) => (variant && variant !== 'forward' && MOVES[ch.sp]?.[variant]) || null;

function hitBox(f, shape) {
  const P = profile(f.ch),
    front = P.r,
    boxes = {
      mid: [-8, front + 18, P.t * 0.9, -4],
      low: [-8, front + 30, -18, 0],
      rise: [-8, front + 16, P.t - 18, -12],
      around: [P.l - 12, front + 12, P.t, -2],
      plunge: [P.l * 0.4, front + 8, P.t * 0.55, 10],
    },
    [x0, x1, y0, y1] = boxes[shape];
  return { x: f.dir > 0 ? f.x + x0 : f.x - x1, y: f.y + y0, w: x1 - x0, h: y1 - y0 };
}
const dust = (x, n = 8) => spark(x, FLOOR - 1, ['#e8dcc8', '#b8a890', '#8f8272'], n, 1.8, 0.04);

/** Put the shots of a move in play. Damage is split so more projectiles never mean more total damage. */
function fire(f, o, g, m) {
  const s = f.spec,
    list = m.shots,
    copies = s.sup ? 2 : 1,
    power = f.pw * (s.sup ? 1.1 : s.ex ? 1.35 : 1);
  for (let c = 0; c < copies; c++)
    for (const q of list) {
      const { type, beh, at, dx = 0, dy = -30, y, vx, vy = 0, w, h, acc = 0, dmg, ...data } = q,
        size = s.sup ? 1.35 : 1;
      g.projs.push({
        o: f,
        type,
        beh,
        acc: acc * f.dir,
        t: -c * 9,
        dir: f.dir,
        dead: false,
        hit: false,
        sup: s.sup || s.ex,
        super: s.sup,
        variant: s.variant,
        x:
          at === 'rival'
            ? clamp(o.x + c * 26 * f.dir, g.cam + 12, g.cam + W - 12)
            : f.x + f.dir * (dx + c * 10),
        y: y ?? f.y + dy,
        vx: vx * f.dir * (s.ex ? 1.25 : 1) * (1 + c * 0.35),
        vy,
        w: w * size,
        h: h * size,
        data: { stun: 18, bstun: 12, push: 2.5, lvl: 'mid', chip: 1, ...data, dmg: dmg * power },
      });
    }
}

function runStrike(f, o, g, s, m) {
  const hits = m.hits + (s.sup ? 2 : s.ex ? 1 : 0),
    rehit = m.rehit || 8,
    on = Math.max(m.on, hits * rehit),
    stretch = on - m.on;
  if (s.t < m.st) {
    if (m.fall) {
      // a short hang in the air tells the rival what is coming
      f.vx *= 0.8;
      f.vy = Math.min(f.vy, 0.4) * 0.6;
    }
    return;
  }
  if (s.t === m.st) {
    if (m.vy) {
      f.y -= 1;
      f.vy = m.vy;
    }
    AU.sfx(m.low || m.quake ? 'boom' : 'whoosh');
    spark(f.x + f.dir * 14, m.low ? FLOOR - 6 : f.y - 34, [f.ch.col, '#ffffff', '#ffd36a'], 10, 2, 0.04);
    if (!m.fall && f.y >= FLOOR - 2) dust(f.x - f.dir * 8, 6);
    if (m.quake && !m.fall) g.shake = Math.max(g.shake, 4);
  }
  const landed = m.fall && f.y >= FLOOR && s.t > m.st + 1;
  if (!landed && s.t < m.st + on) {
    const last = s.hits >= hits - 1;
    f.vx = f.dir * m.vx * (s.ex ? 1.15 : 1) * (s.hits && !m.through ? 0.45 : 1);
    if (m.fall) f.vy = m.fall;
    if (m.dodge) f.ghost = 2;
    s.box = hitBox(f, m.box);
    s.max = hits;
    s.rehit = rehit;
    s.data = {
      dmg: (m.dmg * (s.sup ? 2.1 : 1)) / hits,
      stun: m.stun,
      bstun: 14,
      chip: 1,
      lvl: m.lvl,
      heavy: last && (m.heavy || !m.low),
      push: last ? m.push : 1.2,
      launch: last && m.launch,
      kd: last && (m.kd || m.launch || s.sup),
      wb: last && m.wb,
      gb: last && m.gb,
    };
    if (m.spin && s.t % 8 === 0) AU.sfx('whoosh');
    if (s.t % 3 === 0)
      spark(f.x + f.dir * 10, m.low ? f.y - 5 : f.y - 32, [f.ch.col, '#ffffff'], 2, 1.2, 0.03);
    return;
  }
  s.box = null;
  if (m.fall) {
    if (!landed) return;
    if (!s.down) {
      s.down = s.t;
      f.vx = 0;
      dust(f.x, 14);
      g.shake = Math.max(g.shake, m.quake ? 6 : 3);
      AU.sfx(m.quake ? 'boom' : 'land');
    }
    if (s.t >= s.down + 13) f.endSpec();
    return;
  }
  f.vx *= 0.65;
  if (s.t >= m.end + stretch && f.y >= FLOOR) f.endSpec();
}

function runCounter(f, o, g, s, m) {
  if (!s.struck) {
    s.guard = s.t >= m.st && s.t < m.st + m.on * (s.ex || s.sup ? 1.25 : 1);
    if (s.t >= m.end) f.endSpec();
    return;
  }
  // struck: set by Fight.applyHit when a blow landed on the stance
  s.guard = false;
  const t = ++s.struck;
  f.inv = Math.max(f.inv, 2);
  if (t === 4) {
    if (m.tp) {
      spark(f.x, f.y - 24, ['#3a3440', '#6a6070', '#ffffff'], 14, 1.8, -0.02);
      f.x = clamp(
        o.x + (f.x < o.x ? 26 : -26),
        Math.max(14, g.cam + 14),
        Math.min(WORLD - 14, g.cam + W - 14),
      );
    }
    f.dir = o.x >= f.x ? 1 : -1;
    AU.sfx('whoosh');
  }
  if (t >= 7 && t < 15) {
    f.vx = f.dir * 3.4;
    s.box = hitBox(f, 'mid');
    s.max = 1;
    s.data = { ...m.hit, dmg: m.hit.dmg * (s.sup ? 1.9 : 1), chip: 1 };
  } else {
    s.box = null;
    f.vx *= 0.6;
  }
  if (t >= 32) f.endSpec();
}

/** Play one frame of a directional special. Returns false for the neutral one. */
function runMove(f, o, g) {
  const s = f.spec,
    m = s.m;
  if (!m) return false;
  s.t++;
  switch (m.kind) {
    case 'strike':
      runStrike(f, o, g, s, m);
      break;
    case 'shot':
      if (m.float && s.t < m.st + 8) {
        f.vy *= 0.6;
        f.vx *= 0.9;
      }
      if (s.t === m.st) {
        fire(f, o, g, m);
        if (m.vx) f.vx = m.vx * f.dir;
        else if (m.float) f.vy = -1.6;
        AU.sfx('whoosh');
      } else if (!m.float) f.vx *= 0.88;
      if (s.t >= m.end || (m.float && s.t > m.st + 12)) f.endSpec();
      break;
    case 'counter':
      runCounter(f, o, g, s, m);
      break;
    case 'grab':
      if (o.isCar) {
        // nobody to hug in the bonus stage: it becomes a plain blow
        s.box = s.t >= m.st && s.t < m.st + 6 ? hitBox(f, 'mid') : null;
        s.data = { dmg: m.dmg, stun: 20, bstun: 14, push: 3, lvl: 'mid', heavy: 1 };
      } else if (s.t >= m.st && s.t < m.st + 5) {
        f.vx = f.dir * m.vx;
        if (f.canThrow(o, m.range)) {
          f.spec = null;
          f.doGrab(o, m.dmg * (s.sup ? 1.9 : s.ex ? 1.3 : 1), m.name);
          return true;
        }
      } else f.vx *= 0.7;
      if (s.t >= m.end) f.endSpec();
      break;
    case 'rewind':
      f.inv = Math.max(f.inv, s.t < m.st + 6 ? 2 : 0);
      if (s.t === m.st) {
        fire(f, o, g, m);
        spark(f.x, f.y - 28, ['#ffe9a0', '#ffffff', '#9adcff'], 16, 2, 0);
        f.x = clamp(
          f.past.length ? f.past[0] : f.x,
          Math.max(14, g.cam + 12),
          Math.min(WORLD - 14, g.cam + W - 12),
        );
        f.past.length = 0;
        FX.rings.push({ x: f.x, y: f.y - 30, t: 0, c: '#ffe9a0' });
        AU.sfx('freeze');
      }
      if (s.t >= m.end) f.endSpec();
      break;
  }
  return true;
}

export { MOVES, dust, moveOf, runMove };
