/* CPU opponent: per-difficulty reaction, blocking, anti-air, chains and meter use. */
import { FLOOR } from '../config.js';
import { CHAIN, CHAOS_COST, COMBOS, IMPACT_COST, PROJ_SP } from './constants.js';
import { moveOf } from './moves.js';

/** Buttons and directions (relative to the facing side) that produce each normal. */
const KEYS = {
  p: ['pp'],
  hp: ['pp', 'fwd'],
  bp: ['pp', 'back'],
  cp: ['pp', 'down'],
  up: ['pp', 'up'],
  k: ['pk'],
  fk: ['pk', 'fwd'],
  bk: ['pk', 'back'],
  ck: ['pk', 'down'],
  uk: ['pk', 'up'],
  jp: ['pp'],
  jk: ['pk'],
  jdp: ['pp', 'down'],
  jdk: ['pk', 'down'],
  juk: ['pk', 'up'],
};
/** Strings worth finishing from each starter, besides the fighter's own signature combos. */
const FOLLOW = {
  p: ['p', 'k', 'bp', 'hp'],
  cp: ['cp', 'ck', 'k'],
  bp: ['k', 'fk', 'uk'],
  k: ['up', 'ck', 'fk'],
  hp: ['up', 'uk'],
  fk: ['up'],
  dp: ['up'],
  up: ['jp', 'jk'],
  uk: ['jp', 'jk'],
  jp: ['juk', 'jk'],
  juk: ['jk', 'jdp'],
  jk: ['jdp'],
};
const any = (list) => list[Math.floor(Math.random() * list.length)];

class AI {
  constructor(lvl, boost = 0) {
    this.lvl = lvl;
    this.boost = boost;
    this.wait = 20;
    this.move = null;
    this.moveT = 0;
    this.def = null;
    this.chainT = 0;
  }
  think(me, op, g) {
    const L = [
      { r: 24, b: 0.22, ag: 0.35, sp: 0.25, aa: 0.08, ch: 0.15 },
      { r: 14, b: 0.5, ag: 0.55, sp: 0.35, aa: 0.3, ch: 0.45 },
      { r: 7, b: 0.78, ag: 0.72, sp: 0.45, aa: 0.55, ch: 0.8 },
    ][this.lvl];
    const blockP = Math.min(0.93, L.b + this.boost * 0.12);
    const o = {
      left: false,
      right: false,
      up: false,
      down: false,
      p: false,
      k: false,
      s: false,
      pp: false,
      pk: false,
      ps: false,
      pup: false,
    };
    const dx = op.x - me.x,
      d = Math.abs(dx),
      F = dx >= 0 ? 'right' : 'left',
      B = dx >= 0 ? 'left' : 'right';
    const press = (name) => {
      for (const key of KEYS[name]) o[key === 'fwd' ? F : key === 'back' ? B : key] = true;
    };
    if (op.grab === me && op.loose && op.t2 === 4 && Math.random() < [0.08, 0.25, 0.45][this.lvl]) {
      press('fk'); // throw escape
      return o;
    }
    if (me.atk && me.atk.conn && !me.atk.aiTried) {
      // continue the string: prefer the next step of a signature combo, else a generic follow-up or a cancel
      me.atk.aiTried = true;
      if (Math.random() < L.ch + this.boost * 0.1) {
        const n = me.atk.n,
          clean = me.atk.conn === 'hit',
          signature = (COMBOS[me.ch.id] || []).filter(
            ({ seq }) =>
              me.route.length < seq.length &&
              me.route.every((step, i) => step === seq[i]) &&
              seq[me.route.length],
          ),
          next =
            signature.length && Math.random() < 0.35 + this.lvl * 0.25
              ? any(signature).seq[me.route.length]
              : null;
        if (next) press(next);
        else if (
          clean &&
          this.lvl > 0 &&
          me.meter >= CHAOS_COST &&
          me.meter < 100 &&
          !CHAIN[n]?.length &&
          Math.random() < 0.3
        )
          o.pp = o.pk = true;
        else if (['k', 'hp', 'fk', 'jk'].includes(n) && me.meter < 100 && Math.random() < 0.45) {
          o.ps = true;
          if (me.y >= FLOOR) {
            if (me.meter >= 50) o.qcf = true;
            else if (Math.random() < 0.6) o[F] = true;
          }
        } else if (FOLLOW[n]) press(any(FOLLOW[n]));
      }
      return o;
    }
    if (!['idle', 'walk', 'crouch', 'jump', 'blockstun'].includes(me.st)) {
      this.def = null;
      return o;
    }
    const inc = g.projs.find(
      (p) =>
        p.o === op && !p.beh && Math.sign(p.vx || 1) === Math.sign(me.x - p.x) && Math.abs(p.x - me.x) < 100,
    );
    // mines, peels and roots: hop over them instead of walking in
    const trap = g.projs.find((p) => p.o === op && p.beh && p.beh !== 'fall' && Math.abs(p.x - me.x) < 34);
    if (
      me.y >= FLOOR &&
      op.y < FLOOR - 14 &&
      d < 64 &&
      Math.sign(op.vx || dx * -1) !== Math.sign(dx) &&
      me.st !== 'blockstun' &&
      Math.random() < L.aa * 0.25
    ) {
      o.pp = true;
      if (Math.random() < 0.35) {
        o.pp = false;
        o.ps = true;
        o.up = true;
      } else o.dp = true;
      return o;
    }
    // a rival waiting in a counter stance is baited, not hit; an impact is answered by getting out of the way
    if (op.spec?.guard && d < 90 && Math.random() < 0.3 + this.lvl * 0.3) {
      o[d < 40 && this.lvl > 1 ? F : B] = true;
      if (d < 40 && this.lvl > 1 && me.canThrow(op)) o.pk = true;
      return o;
    }
    if (trap && me.y >= FLOOR && Math.random() < 0.05 + this.lvl * 0.08) {
      o.up = true;
      o[Math.random() < 0.7 ? F : B] = true;
      return o;
    }
    const threat = (op.atk && d < 80) || (op.st === 'special' && d < 130) || inc;
    if (threat && me.y >= FLOOR) {
      if (this.def === null) this.def = Math.random() < blockP;
      if (this.def) {
        o[B] = true;
        if (
          (op.atk && op.atk.d.lvl === 'low') ||
          (op.spec && (op.spec.data ? op.spec.data.lvl === 'low' : op.spec.variant === 'down')) ||
          (inc && inc.data.lvl === 'low')
        )
          o.down = true;
        return o;
      }
    } else this.def = null;
    if (me.st === 'jump') {
      if (me.vy <= -1.5 || me.atk) return o;
      if (d < 52 && Math.random() < 0.5) press(any(this.lvl ? ['jk', 'jk', 'jp', 'jdp'] : ['jk', 'jp']));
      else if (this.lvl && d < 110 && FLOOR - me.y > 24 && Math.random() < 0.02) {
        if (Math.random() < 0.5) o.ps = true;
        else press('jdk');
      }
      return o;
    }
    if (this.moveT > 0) {
      this.moveT--;
      if (this.move === 'fwd') o[F] = true;
      else if (this.move === 'back') o[B] = true;
      else if (this.move === 'crouch') o.down = true;
    }
    if (this.wait > 0) {
      this.wait--;
      return o;
    }
    this.wait = L.r + Math.floor(Math.random() * L.r);
    const ranged = PROJ_SP.has(me.ch.sp),
      r = Math.random();
    if (me.meter >= 100 && d < (ranged ? 240 : 96) && r < 0.6) {
      o.ps = true;
      return o;
    }
    if (me.meter >= 50 && d < (ranged ? 220 : 90) && r < 0.18) {
      o.ps = true;
      o.qcf = true;
      return o;
    }
    if (d < 36 && op.y >= FLOOR && ['idle', 'walk', 'crouch'].includes(op.st) && r < 0.22 + this.lvl * 0.06) {
      o.pk = true;
      o[F] = true;
      return o;
    }
    if (d > 110) {
      if (r < L.sp)
        this.special(me, o, d, F, B, ranged ? ['forward', 'forward', 'back', 'rush'] : ['rush', 'back']);
      else if (r < 0.1 + L.ag * 0.1) {
        o.up = true;
        o[F] = true;
      } else {
        this.move = 'fwd';
        this.moveT = this.wait;
      }
    } else if (d > 50) {
      if (r < L.sp * 0.7) this.special(me, o, d, F, B, ['forward', 'rush', 'rush', 'down', 'back']);
      else if (r < L.sp * 0.7 + 0.15) {
        o.up = true;
        o[F] = true;
      } else {
        this.move = 'fwd';
        this.moveT = this.wait;
      }
    } else {
      if (r < L.ag) {
        const q = Math.random();
        if (q < 0.24) press('p');
        else if (q < 0.4) press('k');
        else if (q < 0.5) press('hp');
        else if (q < 0.58) press('bp');
        else if (q < 0.7) press('cp');
        else if (q < 0.82) press('ck');
        else if (q < 0.87 && this.lvl) press('bk');
        else if (q < 0.9 && this.lvl && me.meter >= IMPACT_COST && me.meter < 50) o.pp = o.pk = true;
        else this.special(me, o, d, F, B, ['forward', 'down', 'back', 'rush']);
        this.wait = Math.floor(this.wait * 0.6);
      } else if (r < L.ag + 0.15) {
        this.move = 'back';
        this.moveT = 12;
      } else {
        this.move = 'crouch';
        this.moveT = 10;
      }
    }
    return o;
  }
  /** Press special with the direction of one of `variants` (a move the fighter cannot use at this range is skipped). */
  special(me, o, d, F, B, variants) {
    const variant = any(variants),
      m = moveOf(me.ch, variant);
    if (variant === 'forward' && !PROJ_SP.has(me.ch.sp) && d > 110) return;
    if (
      (m?.kind === 'counter' && d > 70) ||
      (m?.kind === 'grab' && d > 60) ||
      (m?.kind === 'rewind' && d > 60)
    )
      return;
    o.ps = true;
    if (variant === 'rush') o[F] = true;
    else if (variant === 'back') o[B] = true;
    else if (variant === 'down') o.down = true;
    else if (variant === 'up') o.up = true;
  }
}

export { AI };
