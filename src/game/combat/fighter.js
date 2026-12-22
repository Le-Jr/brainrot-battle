/* Fighter state machine: movement, attacks, motion inputs, input buffer, throws and physics. */
import { AU } from '../audio/synth.js';
import { FLOOR, W, WORLD } from '../config.js';
import { clamp } from '../core/math.js';
import { FX, popup, spark } from '../fx/particles.js';
import { profile } from '../sprites/sprite.js';
import {
  ATK,
  CHAIN,
  CHAOS_COST,
  GRAV,
  IMPACT_COST,
  JUMPV,
  PROJ_SP,
  REPEATS,
  SPCANCEL,
  comboOf,
} from './constants.js';
import { dust, moveOf, runMove } from './moves.js';
import { SPEC } from './specials.js';

/** Buffered buttons stay valid this many frames: after a connected hit, and when a recovery ends. */
const CANCEL_BUFFER = 10,
  NEUTRAL_BUFFER = 5;
/** Frames to answer a throw with your own (direction + kick) and escape it. */
const TECH_WINDOW = 9;
/** Release frame of each neutral special, so the drawn throw matches the projectile. */
const RELEASE = { wave: 8, bomb: 9, banana: 7, clock: 10, quake: 12, bat: 6, spin: 4, ring: 10, slash: 10 };

class Fighter {
  constructor(ch, side, alt, lvl = 1) {
    this.ch = ch;
    this.side = side;
    this.alt = alt;
    this.lvl = lvl;
    this.meter = 0;
    this.reset();
  }
  reset() {
    this.x = WORLD / 2 + (this.side ? 56 : -56);
    this.y = FLOOR;
    this.vx = 0;
    this.vy = 0;
    this.dir = this.side ? -1 : 1;
    this.hp = 100;
    this.dhp = 100;
    this.dhpT = 0;
    this.st = 'idle';
    this.t = 0;
    this.t2 = 0;
    this.atk = null;
    this.spec = null;
    this.stunT = 0;
    this.inv = 0;
    this.frozen = 0;
    this.flash = 0;
    this.combo = 0;
    this.comboTaken = 0;
    this.jug = 0;
    this.hidden = false;
    this.cblock = false;
    this.downT = 0;
    this.isKO = false;
    this.trail = [];
    this.walkDir = 1;
    this.inDown = false;
    this.inBack = false;
    this.inFwd = false;
    this.buf = [];
    this.grab = null;
    this.bb = null;
    this.tap = null;
    this.heldHorizontal = 0;
    this.dashT = 0;
    this.upLock = false;
    this.route = []; // normals chained so far, for the signature strings
    this.clock = 0; // like t, but it also runs during hit-stop
    this.lastP = this.lastK = -99;
    this.backT = 99; // frames since "back" was pressed (perfect guard)
    this.walked = 0;
    this.past = []; // recent positions, for the rewind special
    this.bounces = 0; // wall / floor bounces already used in this combo
    this.wb = this.gb = false;
    this.riseT = 34;
    this.ghost = 0; // passes through projectiles while > 0
    this.shakeT = 0;
    this.comboDmg = 0;
    this.px = this.x;
    this.py = this.y;
    this.look = null;
  }
  get spd() {
    return this.ch.st.spd;
  }
  get pw() {
    return this.ch.st.pow * (1 + 0.025 * (this.lvl - 1));
  }
  get df() {
    return this.ch.st.def * (1 + 0.025 * (this.lvl - 1));
  }
  get crouching() {
    return (
      this.st === 'crouch' ||
      (this.spec && this.spec.variant === 'down' && (!this.spec.m || this.spec.m.low)) ||
      (this.atk && this.atk.d.crouch) ||
      (this.st === 'blockstun' && this.cblock)
    );
  }
  hurt() {
    const P = profile(this.ch);
    let t = this.crouching ? P.ct : P.t;
    // flat on the floor, but a whole tumbling body while still in the air
    if (this.st === 'down' || this.st === 'ko') t = this.y < FLOOR - 6 ? P.t * 0.7 : -14;
    const l = this.dir > 0 ? this.x + P.l : this.x - P.r,
      r = this.dir > 0 ? this.x + P.r : this.x - P.l;
    return { x: l, y: this.y + t, w: r - l, h: -t };
  }
  bodyW() {
    const P = profile(this.ch);
    return P.r - P.l;
  }
  atkBox() {
    const d = this.atk.d,
      P = profile(this.ch),
      re = this.ch.st.reach;
    let b;
    if (d.rise || d.box === 'rise') b = { x0: P.r - 12, x1: P.r + 12, y0: P.t - 16, y1: P.t * 0.45 };
    else {
      const pr = P[d.key];
      if (pr) b = { x0: pr.x0, x1: pr.x1 + (d.ext || 0) + (re - 1) * 8, y0: pr.y0, y1: pr.y1 };
      else {
        const hs = -P.t / 58,
          cx = d.fx * re;
        b = {
          x0: cx - (d.w * re) / 2,
          x1: cx + (d.w * re) / 2 + (d.ext || 0),
          y0: d.fy * hs - d.h / 2,
          y1: d.fy * hs + d.h / 2,
        };
      }
    }
    const x0 = this.dir > 0 ? this.x + b.x0 : this.x - b.x1,
      x1 = this.dir > 0 ? this.x + b.x1 : this.x - b.x0;
    return { x: x0, y: this.y + b.y0, w: x1 - x0, h: b.y1 - b.y0 };
  }
  dirCode(inp) {
    const f = this.inFwd,
      b = this.inBack,
      u = inp.up,
      d = inp.down;
    return d ? (f ? 3 : b ? 1 : 2) : u ? (f ? 9 : b ? 7 : 8) : f ? 6 : b ? 4 : 5;
  }
  /** Remember a button press with its direction, so it can come out as soon as the fighter is able to act. */
  hold(inp) {
    if (inp.pp) this.lastP = this.clock;
    if (inp.pk) this.lastK = this.clock;
    if (!inp.pp && !inp.pk && !inp.ps) return;
    this.bb = {
      b: inp.pp ? 'pp' : inp.pk ? 'pk' : 'ps',
      t: this.t,
      down: !!inp.down,
      up: !!inp.up,
      fwd: this.inFwd,
      back: this.inBack,
      dp: !!(inp.dp || this.motion([6, 2, 3])),
      qcf: !!(inp.qcf || this.motion([2, 3, 6])),
      qcb: !!(inp.qcb || this.motion([2, 1, 4])),
      dd: this.motion([2, 5, 2]),
    };
  }
  /** Input during hit-stop or a super flash: the fighter is frozen, the player is not. */
  buffer(inp) {
    this.clock++;
    this.facing(inp);
    this.record(this.dirCode(inp));
    this.hold(inp);
  }
  facing(inp) {
    this.inDown = !!inp.down;
    this.inBack = this.dir > 0 ? !!inp.left : !!inp.right;
    this.inFwd = this.dir > 0 ? !!inp.right : !!inp.left;
  }
  /** Punch and kick together, with a three-frame tolerance between the two fingers. */
  both(inp) {
    return (inp.pp && this.clock - this.lastK <= 3) || (inp.pk && this.clock - this.lastP <= 3);
  }
  record(code) {
    const L = this.buf;
    if (!L.length || L[L.length - 1].d !== code) L.push({ d: code, t: this.t });
    if (L.length > 14) L.shift();
  }
  motion(seq, win = 18) {
    const L = this.buf;
    let i = seq.length - 1;
    for (let j = L.length - 1; j >= 0 && i >= 0; j--) {
      if (this.t - L[j].t > win) break;
      if (L[j].d === seq[i]) i--;
    }
    return i < 0;
  }
  /** Start normal `n`; `chain` continues the current string, which may complete a signature combo. */
  startAtk(n, chain = false, g = null) {
    let d = ATK[n];
    if (!chain) this.route.length = 0;
    this.route.push(n);
    const combo = chain && comboOf(this.ch, this.route);
    if (combo) {
      d = { ...d, ...combo.mod, dmg: d.dmg * 1.25, finisher: 1 };
      g?.callout?.(this.side, combo.name, '#ffd23a');
    }
    this.atk = { n, d, t: 0, t0: this.t, hit: false, conn: false };
    if (d.air) this.st = 'jump';
    else {
      this.st = 'attack';
      this.vx = 0;
    }
    AU.sfx('whoosh');
  }
  /** Direction + special picks the move; the motion inputs (↓↘→, ↓↙←, →↓↘, ↓↓) spend half a gauge on its EX. */
  trySpecial(o, g, inp) {
    const qcf = inp.qcf || this.motion([2, 3, 6]),
      qcb = inp.qcb || this.motion([2, 1, 4]),
      dp = inp.dp || this.motion([6, 2, 3]),
      dd = inp.dd || this.motion([2, 5, 2]),
      fwd = inp.fwd ?? this.inFwd,
      back = inp.back ?? this.inBack;
    let variant = 'forward';
    if (this.y < FLOOR) variant = 'air';
    else if (qcf) variant = inp.down ? 'down' : inp.up ? 'up' : 'forward';
    else if (dp) variant = 'up';
    else if (inp.down) variant = 'down';
    else if (inp.up) variant = 'up';
    else if (qcb || back) variant = 'back';
    else if (fwd) variant = 'rush';
    if (this.meter >= 100) return this.startSpecial(o, g, 'super', variant);
    if ((qcf || qcb || dp || dd || inp.ex) && this.meter >= 50) return this.startSpecial(o, g, 'ex', variant);
    return this.startSpecial(o, g, '', variant);
  }
  startSpecial(o, g, kind, variant = 'forward') {
    const type = this.ch.sp,
      m = moveOf(this.ch, variant),
      sup = kind === 'super',
      ex = kind === 'ex';
    // one projectile (or trap) of each kind on screen per fighter
    if (m?.kind === 'shot' && g.projs.some((p) => p.o === this && p.variant === variant && p.type !== 'boom'))
      return false;
    if (!m && PROJ_SP.has(type) && g.projs.some((p) => p.o === this && !p.variant && p.type !== 'boom'))
      return false;
    if (sup) {
      this.meter = 0;
      g.superFlash(this, m?.name);
    } else if (ex) {
      this.meter -= 50;
      g.exFlash(this);
    } else {
      AU.sfx('special');
      if (!m) popup(this.x, this.y - this.ch.hurt.h - 10, this.ch.shout, this.ch.col);
    }
    if (m && !sup) g.callout?.(this.side, (ex ? 'EX ' : '') + m.name, ex ? '#4af0ff' : this.ch.col);
    this.spec = {
      type,
      variant,
      m,
      t: 0,
      sup,
      ex,
      hits: 0,
      last: -99,
      box: null,
      data: null,
      max: 1,
      rehit: 99,
    };
    this.st = 'special';
    if (this.y >= FLOOR) this.vx = 0;
    this.atk = null;
    return true;
  }
  /** Chaos Cancel: half a gauge turns any blow that connected back into neutral while the rival moves in slow motion. */
  chaosCancel(g) {
    this.meter -= CHAOS_COST;
    this.atk = null;
    this.spec = null;
    this.hidden = false;
    this.bb = null;
    this.route.length = 0;
    this.lastP = this.lastK = -99;
    this.st = this.y < FLOOR ? 'jump' : 'idle';
    this.vx *= 0.3;
    if (this.y < FLOOR) this.vy = Math.min(this.vy, -1.5);
    g.chaosFx?.(this);
  }
  endSpec() {
    this.spec = null;
    this.st = this.y < FLOOR ? 'jump' : 'idle';
    this.hidden = false;
    this.vx = 0;
  }
  canThrow(o, extra = 10) {
    if (o.y < FLOOR || this.y < FLOOR || o.inv > 0 || o.isCar) return false;
    if (!['idle', 'walk', 'crouch', 'attack', 'blockstun'].includes(o.st)) return false;
    return Math.abs(o.x - this.x) < (this.bodyW() + o.bodyW()) / 2 + extra;
  }
  poseInfo(tk) {
    let pose = 'idle',
      f = (tk >> 2) & 1,
      a = 0;
    switch (this.st) {
      case 'idle':
        f = Math.floor(tk / 7) % 8;
        if (this.landT > 0) {
          pose = 'crouch';
          f = 1;
        }
        break;
      case 'dash':
      case 'walk':
        pose = 'walk';
        // steps follow the ground covered, so the feet do not slide
        f = ((Math.floor(this.walked / 6.5) % 8) + 8) % 8;
        if (this.landT > 0) {
          pose = 'crouch';
          f = 1;
        }
        break;
      case 'crouch':
        pose = 'crouch';
        f = 0;
        break;
      case 'jump':
        if (this.atk) {
          pose = this.atk.d.pose;
          a = this.atk.t < this.atk.d.st ? 0.5 : 1;
        } else {
          pose = 'jump';
          f = this.vy < -2 ? 0 : this.vy > 2 ? 2 : 1;
        }
        break;
      case 'attack':
        if (this.atk) {
          const { d, t } = this.atk,
            hold = d.rise ? 12 : 0;
          pose = d.pose;
          a = t < d.st ? 0.5 : t < d.st + d.ac + hold ? 1 : 0.25;
          if (d.rise && a === 0.25) {
            pose = 'jump';
            f = this.vy > 2 ? 2 : 1;
          }
        }
        break;
      case 'throw':
        pose = this.t2 < 10 ? 'punch' : 'smash';
        a = 1;
        break;
      case 'blockstun':
        pose = this.cblock ? 'cblock' : 'block';
        break;
      case 'hitstun':
        pose = 'hit';
        f = (this.stunT >> 1) & 1;
        break;
      case 'special':
        ({ pose, f, a } = this.specialPose());
        break;
      case 'down':
      case 'ko':
        if (this.y < FLOOR - 2) {
          pose = 'fall';
          f = Math.max(0, Math.min(4, Math.floor((this.vy + 5) / 2)));
        } else if (this.st === 'down' && this.downT > this.riseT - 8) {
          pose = 'crouch';
          f = 2;
        } else pose = 'down';
        break;
      case 'win':
        pose = 'win';
        f = Math.floor(tk / 7) % 8;
        break;
    }
    return { pose, f, a };
  }
  specialPose() {
    const { m, t, type, struck, down } = this.spec;
    if (!m) return { pose: 'special', f: 0, a: t >= (RELEASE[type] || 8) ? 1 : 0.5 };
    if (m.kind === 'counter' && struck)
      return { pose: 'smash', f: 0, a: struck < 7 ? 0.5 : struck < 18 ? 1 : 0.25 };
    if (m.kind === 'counter') return { pose: 'block', f: 0, a: 0 };
    if (m.pose === 'tumble') return { pose: 'tumble', f: (t >> 1) % 8, a: 0 };
    if (down) return { pose: 'crouch', f: 0, a: 0 };
    const active = m.fall ? 99 : (m.on || 6) + (m.vy ? 10 : 4);
    if (t < m.st) return { pose: m.pose, f: 0, a: 0.5 };
    if (t < m.st + active) return { pose: m.pose, f: 0, a: 1 };
    if (this.y < FLOOR) return { pose: 'jump', f: this.vy > 2 ? 2 : 1, a: 0 };
    return { pose: m.pose, f: 0, a: m.pose === 'special' ? 1 : 0.25 };
  }
  neutralAct(inp, o, g) {
    if (this.both(inp) && this.meter >= IMPACT_COST) {
      this.impact(g);
      return true;
    }
    if (inp.ps && this.trySpecial(o, g, inp)) return true;
    const fwd = inp.fwd ?? this.inFwd,
      back = inp.back ?? this.inBack;
    if (inp.pp) {
      if ((!inp.down && inp.up) || inp.dp || this.motion([6, 2, 3])) {
        this.startAtk('up');
        popup(this.x, this.y - this.ch.hurt.h - 8, 'UPPER!', '#ffd23a');
        return true;
      }
      this.startAtk(inp.down ? 'cp' : fwd ? 'hp' : back ? 'bp' : 'p');
      return true;
    }
    if (inp.pk) {
      if (inp.up && !inp.down) {
        this.startAtk('uk');
        return true;
      }
      if (fwd && !inp.down && this.canThrow(o)) {
        this.doGrab(o);
        return true;
      }
      this.startAtk(inp.down ? 'ck' : fwd ? 'fk' : back ? 'bk' : 'k');
      return true;
    }
    return false;
  }
  impact(g) {
    this.meter -= IMPACT_COST;
    this.startAtk('imp');
    this.bb = null;
    AU.sfx('ex');
    g.callout?.(this.side, 'IMPACTO BRAINROT', '#ff8a3a');
    spark(this.x, this.y - 30, ['#ffb03a', '#ffffff', '#ff5a2a'], 14, 2.2, 0);
  }
  /** The normal a buffered press asks for, given the state it will come out in. */
  chained(B, air) {
    if (air) return B.b === 'pp' ? (B.down ? 'jdp' : 'jp') : B.down ? 'jdk' : B.up ? 'juk' : 'jk';
    if (B.b === 'pp')
      return (B.up && !B.down) || B.dp ? 'up' : B.down ? 'cp' : B.fwd ? 'hp' : B.back ? 'bp' : 'p';
    return B.up && !B.down ? 'uk' : B.down ? 'ck' : B.fwd ? 'fk' : B.back ? 'bk' : 'k';
  }
  /** Turn a buffered press into the next hit of the string (or a special) once the current blow connected. */
  cancelInto(o, g) {
    const a = this.atk,
      B = this.bb;
    if (!a || !a.conn || !B || this.t - B.t > CANCEL_BUFFER || B.t <= a.t0) return;
    if (a.d.rise && a.conn !== 'hit') return;
    if (B.b === 'ps') {
      if (SPCANCEL.has(a.n) && this.trySpecial(o, g, B)) {
        this.bb = null;
        g.cancelFx(this);
      }
      return;
    }
    // rising attacks follow their launch into the air, but only when it was a clean hit
    const air = !!a.d.air || (!!a.d.rise && this.y < FLOOR);
    if (a.d.rise && !air) return;
    const next = this.chained(B, air),
      used = this.route.reduce((n, move) => n + (move === next), 0);
    if (!CHAIN[a.n]?.includes(next) || used >= (REPEATS[next] || 1)) return;
    this.bb = null;
    this.startAtk(next, true, g);
    if (air) {
      // chase the launched rival, or the short arms would never reach the second hit
      const gap = Math.abs(o.x - this.x) - (this.bodyW() + o.bodyW()) * 0.3;
      this.vx = this.dir * clamp(Math.abs(o.vx) + gap / 6, 0, 4.5);
      this.vy = o.y < FLOOR ? clamp((o.y - this.y) / 8 + o.vy, -4.2, -1.4) : Math.min(this.vy, -1.4);
    }
    g.cancelFx(this);
  }
  /** The plain throw can be escaped (see 'hitstun'); a named one, from a special, cannot. */
  doGrab(o, dmg = 13 * this.pw, name = '') {
    this.grabDmg = dmg;
    this.loose = !name;
    this.st = 'throw';
    this.t2 = 0;
    this.vx = 0;
    this.grab = o;
    o.st = 'hitstun';
    o.stunT = 40;
    o.atk = null;
    o.spec = null;
    o.hidden = false;
    o.vx = 0;
    AU.sfx('whoosh');
    popup(this.x, this.y - this.ch.hurt.h - 8, name || 'AGARRÃO!', '#ff8a3a');
  }
  update(inp, o, g) {
    this.t++;
    this.clock++;
    // Count physical direction edges, never key-repeat or a held direction.
    const horizontal = inp.left === inp.right ? 0 : inp.left ? -1 : inp.right ? 1 : 0;
    const edge = horizontal && horizontal !== this.heldHorizontal;
    this.heldHorizontal = horizontal;
    const neutral = ['idle', 'walk', 'crouch'].includes(this.st) && this.y === FLOOR;
    let dash = 0;
    if (!neutral || inp.down || inp.up) this.tap = null;
    else if (edge) {
      if (this.tap && this.tap.dir === horizontal && this.t - this.tap.t <= 12) {
        dash = horizontal;
        this.tap = null;
      } else this.tap = { dir: horizontal, t: this.t };
    }
    if (this.flash > 0) this.flash--;
    if (this.inv > 0) this.inv--;
    if (this.landT > 0) this.landT--;
    if (this.ghost > 0) this.ghost--;
    if (this.shakeT > 0) this.shakeT--;
    if (this.ch.sp === 'clock') {
      this.past.push(this.x);
      if (this.past.length > 55) this.past.shift();
    }
    const air = this.y < FLOOR;
    if (!inp.up) this.upLock = false;
    const wasBack = this.inBack;
    if (neutral) this.dir = o.x >= this.x ? 1 : -1;
    this.facing(inp);
    this.backT = this.inBack ? (wasBack ? this.backT + 1 : 0) : 99;
    this.record(this.dirCode(inp));
    this.hold(inp);
    switch (this.st) {
      case 'idle':
      case 'walk':
      case 'crouch': {
        if (this.neutralAct(inp, o, g)) {
          this.bb = null; // used: it must not come out again after the recovery
          break;
        }
        // a press made in the last frames of a recovery comes out on the first free frame
        const B = this.bb;
        if (B && B.t < this.t && this.t - B.t <= NEUTRAL_BUFFER) {
          this.bb = null;
          if (this.neutralAct({ ...B, [B.b]: true }, o, g)) break;
        }
        if (dash) {
          this.st = 'dash';
          this.dashT = 12;
          this.walkDir = dash === this.dir ? 1 : -1;
          this.vx = dash * this.spd * (this.walkDir === 1 ? 2.8 : 2.4);
          AU.sfx('whoosh');
          dust(this.x - dash * 10);
          break;
        }
        if (inp.up) {
          this.st = 'jump';
          this.upLock = true; // still holding the jump itself
          this.route.length = 0;
          dust(this.x, 5);
          this.vy = -JUMPV;
          this.vx = this.inFwd ? this.dir * this.spd * 1.3 : this.inBack ? -this.dir * this.spd * 1.15 : 0;
          AU.sfx('jump');
          break;
        }
        if (inp.down) {
          this.st = 'crouch';
          this.vx *= 0.6;
          break;
        }
        if (this.inFwd) {
          this.st = 'walk';
          this.vx = this.dir * this.spd;
          this.walkDir = 1;
        } else if (this.inBack) {
          this.st = 'walk';
          this.vx = -this.dir * this.spd * 0.8;
          this.walkDir = -1;
        } else {
          this.st = 'idle';
          this.vx *= 0.6;
        }
        break;
      }
      case 'dash':
        if (this.walkDir === 1 && this.dashT < 11 && (inp.pp || inp.pk || inp.ps)) {
          // dashing forward: shoulder, slide or the EX of the rushing special
          this.bb = null;
          if (inp.ps) {
            if (this.trySpecial(o, g, { ...inp, fwd: true, back: false, ex: true })) break;
          } else {
            this.startAtk(inp.pp ? 'dp' : 'dk');
            break;
          }
        }
        if (--this.dashT <= 0) {
          this.st = 'idle';
          this.vx = 0;
        }
        break;
      case 'attack': {
        const a = this.atk;
        if (a && this.both(inp)) {
          if (a.conn && this.meter >= CHAOS_COST) {
            this.chaosCancel(g);
            break;
          }
          // the second finger arrived just after the first one started a normal
          if (!a.conn && a.t <= 3 && !a.d.rise && a.n !== 'imp' && this.meter >= IMPACT_COST) {
            this.impact(g);
            break;
          }
        }
        this.cancelInto(o, g);
        const n = this.atk;
        if (this.st !== 'attack' || !n) break;
        if (n.d.lunge) {
          if (n.t < n.d.st) this.vx = this.dir * n.d.lunge;
          else this.vx *= 0.7;
        }
        if (n.d.rise && n.t === n.d.st) {
          this.vy = n.d.rise;
          this.vx = this.dir * 1.3;
          this.y -= 1;
          dust(this.x);
        }
        break;
      }
      case 'throw':
        this.t2++;
        if (this.t2 === 10 && this.grab) {
          const v = this.grab;
          v.x = clamp(this.x - this.dir * 20, g.cam + 14, g.cam + W - 14);
          AU.sfx('throw');
          g.applyHit(
            this,
            v,
            { dmg: this.grabDmg, kd: 1, heavy: 1, unblock: 1, push: 3, lvl: 'mid' },
            this.x,
          );
          this.grab = null;
        }
        if (this.t2 >= 24) {
          this.st = 'idle';
          this.grab = null;
        }
        break;
      case 'jump':
        if (this.atk) {
          if (this.atk.conn && this.both(inp) && this.meter >= CHAOS_COST) this.chaosCancel(g);
          else this.cancelInto(o, g);
        } else if (inp.ps && FLOOR - this.y > 8) this.trySpecial(o, g, inp);
        else if (inp.pp || inp.pk) {
          this.bb = null;
          this.startAtk(
            this.chained({ b: inp.pp ? 'pp' : 'pk', down: inp.down, up: inp.up && !this.upLock }, true),
          );
        }
        if (this.st === 'jump' && this.atk?.d.dive && this.atk.t >= this.atk.d.st && !this.atk.conn) {
          this.vx = this.dir * this.atk.d.dive[0];
          this.vy = this.atk.d.dive[1];
        }
        break;
      case 'hitstun':
      case 'blockstun':
        if (o.grab === this && o.loose && o.t2 < TECH_WINDOW && inp.pk && (this.inFwd || this.inBack)) {
          g.techThrow(o, this);
          break;
        }
        this.stunT--;
        this.vx *= 0.85;
        if (this.stunT <= 0) {
          this.st = this.inDown ? 'crouch' : 'idle';
          this.cblock = false;
          this.frozen = 0;
        }
        break;
      case 'special':
        if (this.spec.hits && this.both(inp) && this.meter >= CHAOS_COST) this.chaosCancel(g);
        else if (!runMove(this, o, g)) SPEC[this.spec.type](this, o, g);
        break;
      case 'down':
        if (!air && this.vy === 0) {
          this.downT++;
          this.vx *= 0.8;
          this.jug = 0;
          // any button right after landing gets up early
          if (this.downT === 1) this.riseT = 34;
          if (this.downT < 12 && (inp.pp || inp.pk || inp.ps || inp.pup)) this.riseT = 20;
          if (this.downT > this.riseT) {
            this.st = 'idle';
            this.inv = 26;
            this.downT = 0;
            this.comboTaken = 0;
          }
        } else if (air && this.wb) this.wallBounce(g);
        break;
      case 'ko':
        if (!air) this.vx *= 0.85;
        break;
      case 'win':
        this.vx *= 0.7;
        break;
    }
    if (this.st !== 'hitstun' && this.st !== 'down' && this.st !== 'ko') {
      this.comboTaken = 0;
      this.bounces = 0;
      this.wb = this.gb = false;
    }
    if (this.frozen > 0) this.frozen--;
    if (this.atk) {
      this.atk.t++;
      const d = this.atk.d;
      if (!d.air && this.atk.t >= d.st + d.ac + d.rc) {
        const wasCrouch = d.crouch;
        this.atk = null;
        if (this.st === 'attack')
          this.st = this.y < FLOOR ? 'jump' : this.inDown && wasCrouch ? 'crouch' : 'idle';
      } else if (d.air && this.atk.t >= d.st + d.ac + 10) this.atk = null;
    }
    if (
      (this.spec &&
        (this.spec.m?.kind === 'strike' ||
          this.spec.type === 'bat' ||
          this.spec.type === 'slash' ||
          this.spec.type === 'spin')) ||
      (this.atk && (this.atk.d.rise || this.atk.d.dive || this.atk.d.finisher || this.atk.n === 'imp')) ||
      this.st === 'dash'
    ) {
      this.trail.push([this.x, this.y]);
      if (this.trail.length > 5) this.trail.shift();
    } else if (this.trail.length) this.trail.shift();
    if (this.st === 'walk' || this.st === 'dash') this.walked += this.vx * this.dir;
    this.x += this.vx;
    this.y += this.vy;
    if (this.y < FLOOR) this.vy += GRAV;
    if (this.y >= FLOOR) {
      const fell = this.vy > 0;
      this.y = FLOOR;
      if (fell) {
        const v = this.vy;
        this.vy = 0;
        if (this.st === 'jump') {
          this.st = 'idle';
          this.atk = null;
          this.vx = 0;
          this.landT = 6;
          AU.sfx('land');
          dust(this.x, 6);
        } else if (this.st === 'attack' && this.atk?.d.rise) {
          this.vx = 0;
          AU.sfx('land');
        } else if (this.st === 'down' || this.st === 'ko') {
          if (this.gb && this.st === 'down') {
            // spiked into the floor: one more chance to continue the combo
            this.gb = false;
            this.bounces++;
            this.vy = -4.6;
            this.vx *= 0.5;
            this.jug = Math.max(this.jug, 2);
            g.shake = Math.max(g.shake, 5);
            FX.rings.push({ x: this.x, y: FLOOR - 4, t: 0, c: '#ffffff' });
            dust(this.x, 16);
            AU.sfx('boom');
            return;
          }
          this.jug = 0;
          if (v > 2.5) {
            this.vy = -v * 0.35;
            g.shake = Math.max(g.shake, 3);
          }
          dust(this.x, 10);
          AU.sfx('land');
        } else if (this.st === 'hitstun') {
          this.st = 'down';
          this.downT = 0;
        }
      }
    }
  }
  /** Launched against the edge of the screen: bounce back into reach. */
  wallBounce(g) {
    const left = Math.max(14, g.cam + 12) + 1,
      right = Math.min(WORLD - 14, g.cam + W - 12) - 1;
    if (!(this.x <= left && this.vx < 0) && !(this.x >= right && this.vx > 0)) return;
    this.wb = false;
    this.bounces++;
    this.vx *= -0.45;
    this.vy = -3.8;
    this.jug = Math.max(this.jug, 2);
    g.shake = Math.max(g.shake, 6);
    g.hitstop = Math.max(g.hitstop, 5);
    FX.rings.push({ x: this.x, y: this.y - 30, t: 0, c: '#ffffff' });
    spark(this.x, this.y - 30, ['#ffffff', '#ffd23a', '#c8ccd6'], 18, 3, 0.08);
    AU.sfx('boom');
  }
}

export { Fighter };
