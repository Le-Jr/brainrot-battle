/* A match: rounds, timer, hit resolution, projectiles, camera, HUD and banners. */
import { hype } from '../audio/announcer.js';
import { AU } from '../audio/synth.js';
import { IT, VO } from '../audio/voice.js';
import { FLOOR, H, REDUCED, W, WORLD } from '../config.js';
import { ctx, fe, snap, txt, vgrad } from '../core/canvas.js';
import { readPad } from '../core/input.js';
import { clamp, rnd } from '../core/math.js';
import { blend } from '../core/scene.js';
import { burst, drawArc } from '../fx/impact.js';
import { FX, drawFX, popup, resetFX, spark, updFX } from '../fx/particles.js';
import { HD } from '../sprites/hd.js';
import { motionOf } from '../sprites/motion.js';
import { drawSpr, sprite } from '../sprites/sprite.js';
import { STAGES, drawStage } from '../stages/index.js';
import { DEBUG } from '../state.js';
import { sparkle } from '../ui/arcade.js';
import {
  band,
  callouts,
  comboCounter,
  fighterHud,
  hudBackdrop,
  timerEmblem,
  winnerPlate,
} from '../ui/hud.js';
import { faceOf } from '../ui/portrait.js';
import { AI } from './ai.js';
import { NOINP, overlap } from './constants.js';
import { Fighter } from './fighter.js';
import { drawProj, updateShot } from './projectiles.js';

class Fight {
  constructor(c1, c2, stageIdx, opts) {
    const lv = opts.lv || [1, 1];
    this.f = [new Fighter(c1, 0, false, lv[0]), new Fighter(c2, 1, c1 === c2, lv[1])];
    this.perfects = [0, 0];
    this.stage = STAGES[stageIdx];
    this.opts = opts;
    this.ai = [null, opts.cpu ? new AI(opts.lvl, opts.boost || 0) : null];
    this.round = 1;
    this.wins = [0, 0];
    this.wonBy = [[], []]; // per side, how each round was won (the letters on the HUD medals)
    this.tick = 0;
    this.shake = 0;
    this.cam = (WORLD - W) / 2;
    this.bestCombo = 0;
    this.zoom = 1;
    resetFX();
    this.startRound();
  }
  startRound() {
    for (const f of this.f) f.reset();
    this.projs = [];
    this.timer = 99;
    this.timerT = 0;
    this.phase = 'intro';
    this.pt = 0;
    this.cam = (WORLD - W) / 2;
    this.hitstop = 0;
    this.superT = 0;
    this.slowT = 0;
    this.combo = [null, null];
    this.notes = [[], []];
    this.slow = null;
    this.still = true;
    this.pcam = this.cam;
    this.res = null;
    this.order = [0, 1];
    this.flashT = 0;
  }
  input(i) {
    if (DEBUG.local && DEBUG.testing && DEBUG.freezeCpu && this.ai[i]) return NOINP;
    if (this.ai[i]) return this.ai[i].think(this.f[i], this.f[1 - i], this);
    if (this.opts.dummy && i === 1) return NOINP;
    if (this.opts.cpu || this.opts.dummy) return readPad('p1', 'p1x');
    return readPad(i === 0 ? 'p1' : 'p2');
  }
  superFlash(f, name) {
    this.superT = 44;
    this.superWho = f;
    this.superName = name || f.ch.spName;
    AU.sfx('super');
    VO.say(f.ch.call || f.ch.voice, IT);
  }
  exFlash(f) {
    AU.sfx('ex');
    this.hitstop = Math.max(this.hitstop, 6);
    this.flashT = 8;
    popup(f.x, f.y - f.ch.hurt.h - 12, 'EX!', '#4af0ff', 16);
    spark(f.x, f.y - 30, ['#4af0ff', '#ffffff', '#9adcff'], 18, 2.6, -0.02);
  }
  cancelFx(f) {
    FX.rings.push({ x: f.x + f.dir * 14, y: f.y - 36, t: 0, c: '#4af0ff' });
  }
  /** Chaos Cancel: the rival's next moments run at half speed. */
  chaosFx(f) {
    this.slow = { side: 1 - f.side, t: 30 };
    this.hitstop = Math.max(this.hitstop, 10);
    this.flashT = 8;
    AU.sfx('ex');
    this.callout(f.side, 'CAOS CANCEL!', '#ff6ad5');
    burst('chaos', f.x, f.y - 32);
    for (const t of [0, -3, -6]) FX.rings.push({ x: f.x, y: f.y - 32, t, c: '#ff6ad5' });
    spark(f.x, f.y - 32, ['#ff6ad5', '#ffffff', '#4af0ff'], 22, 3, 0);
  }
  /** Short message on a player's side of the HUD: move names, counters, perfect guards. */
  callout(side, text, col) {
    const list = this.notes[side];
    if (list.length && list[0].text === text) list[0].t = 0;
    else list.unshift({ text, col, t: 0 });
    list.length = Math.min(list.length, 2);
  }
  spawn(f, type, o) {
    const s = f.spec.sup,
      ex = f.spec.ex,
      d = f.dir,
      P = (q) => {
        const p = Object.assign(
          { o: f, type, t: 0, vx: 0, vy: 0, dead: false, hit: false, sup: s || ex, super: s, dir: d },
          q,
        );
        if (ex) p.vx *= 1.25;
        this.projs.push(p);
        return p;
      };
    const dm = f.pw * (ex ? 1.35 : 1);
    switch (type) {
      case 'wave':
        P({
          x: f.x + d * 22,
          y: f.y - 30,
          vx: d * (s ? 3.6 : 3.2),
          w: s ? 26 : 18,
          h: s ? 32 : 18,
          data: {
            dmg: (s ? 24 : 10) * dm,
            stun: 18,
            bstun: 14,
            push: 3,
            lvl: 'mid',
            chip: 1,
            kd: s || ex,
            heavy: s,
          },
        });
        break;
      case 'bomb':
        for (const v of s ? [1.6, 2.6, 3.6] : ex ? [2, 3.2] : [2.6])
          P({
            x: f.x + d * 16,
            y: f.y - 36,
            vx: d * v,
            vy: -3.4,
            w: 8,
            h: 8,
            data: {
              dmg: (s ? 9 : 11) * dm,
              stun: 18,
              bstun: 12,
              push: 3,
              lvl: 'mid',
              kd: 1,
              heavy: 1,
              chip: 1,
            },
          });
        break;
      case 'banana':
        P({
          x: f.x + d * 18,
          y: f.y - 32,
          vx: d * (s ? 4.4 : 3.8),
          acc: -d * (s ? 0.09 : 0.1),
          w: s ? 16 : 12,
          h: s ? 16 : 12,
          data: { dmg: (s ? 22 : 9) * dm, stun: 16, bstun: 11, push: 2.5, lvl: 'mid', chip: 1, kd: s },
        });
        break;
      case 'clock':
        P({
          x: f.x + d * 20,
          y: f.y - 36,
          vx: d * 2.2,
          w: s ? 22 : 14,
          h: s ? 22 : 14,
          data: {
            dmg: (s ? 18 : 7) * dm,
            freeze: s ? 90 : ex ? 70 : 52,
            stun: 18,
            bstun: 12,
            push: 1,
            lvl: 'mid',
            chip: 1,
          },
        });
        break;
      case 'ring':
        P({
          x: f.x + d * 24,
          y: f.y - 38,
          vx: d * 3.4,
          w: 30,
          h: 16,
          data: { dmg: 11 * dm, stun: 18, bstun: 13, push: 3, lvl: 'mid', chip: 1 },
        });
        break;
      case 'meteor':
        [-36, 0, 36].forEach((off, k) =>
          P({
            x: clamp(o.x + off, this.cam + 10, this.cam + W - 10),
            y: -10 - k * 26,
            vx: 0,
            vy: 2.4,
            w: 12,
            h: 12,
            data: { dmg: 10 * dm, stun: 18, bstun: 12, push: 2.5, lvl: 'mid', kd: 1, heavy: 1, chip: 1 },
          }),
        );
        break;
      case 'quake':
        P({
          x: f.x + d * 20,
          y: FLOOR - 7,
          vx: d * (s ? 3.6 : 3),
          w: s ? 28 : 20,
          h: 14,
          data: {
            dmg: (s ? 24 : 11) * dm,
            stun: 18,
            bstun: 12,
            push: 2.5,
            lvl: 'low',
            kd: 1,
            heavy: 1,
            chip: 1,
          },
        });
        break;
    }
  }
  explode(p) {
    const b = {
      o: p.o,
      type: 'boom',
      t: 0,
      x: p.x,
      y: FLOOR - 16,
      vx: 0,
      vy: 0,
      w: 36,
      h: 34,
      dead: false,
      hit: false,
      data: p.data,
    };
    this.projs.push(b);
    this.shake = Math.max(this.shake, 6);
    AU.sfx('boom');
    spark(p.x, FLOOR - 8, ['#fff2b0', '#ffb040', '#ff5a2a', '#5a4a50'], 26, 3, 0.06);
  }
  applyHit(a, d, dat, srcX, hy) {
    if (DEBUG.local && DEBUG.testing && DEBUG.god && d.side === 0) return false;
    // the round is over: a shot still in flight must not hurt the winner
    if (this.phase === 'end' || (this.phase === 'ko' && this.slowT > 0)) return false;
    const shot = this.hitBy;
    if (d.inv > 0 || d.st === 'ko' || d.hidden || (shot && d.ghost > 0)) return false;
    if (d.st === 'down' && !(d.jug > 0 && d.y < FLOOR - 3)) return false;
    if (d.atk?.d.inv && d.atk.t <= d.atk.d.inv && !dat.unblock) return false;
    if (d.spec?.guard && !dat.unblock) return this.countered(a, d, shot);
    if (this.armored(a, d, dat)) return 'armor';
    const air = d.y < FLOOR - 1,
      back = d.inBack,
      can = !dat.unblock && back && !air && ['idle', 'walk', 'crouch', 'blockstun'].includes(d.st);
    let blocked = false;
    if (can) {
      const cr = d.inDown;
      blocked = dat.lvl === 'low' ? cr : dat.lvl === 'high' ? !cr : true;
    }
    const pd = Math.sign(d.x - srcX) || a.dir;
    const h = d.hurt(),
      cx = pd > 0 ? h.x + 3 : h.x + h.w - 3,
      cy = hy !== undefined ? clamp(hy, h.y + 2, h.y + h.h - 2) : h.y + Math.min(h.h * 0.4, 20);
    const nearWall = d.x <= Math.max(16, this.cam + 16) || d.x >= Math.min(WORLD - 16, this.cam + W - 16);
    if (blocked) {
      // Guarding at the last moment: no chip, a gauge bonus and a much earlier turn.
      const perfect = d.backT <= 6 && d.st !== 'blockstun' && !this.ai[d.side];
      d.st = 'blockstun';
      d.stunT = Math.max(1, (dat.bstun || 10) - (perfect ? 7 : 0));
      d.cblock = d.inDown;
      d.vx = pd * dat.push * (perfect ? 0.3 : 0.9);
      if (nearWall) a.vx = -pd * dat.push * 0.7;
      if (dat.chip && !perfect) d.hp = Math.max(1, d.hp - dat.chip);
      this.hitstop = perfect ? 9 : 4;
      AU.sfx(perfect ? 'metal' : 'block');
      spark(cx, cy, ['#9adcff', '#ffffff', '#4ab4ff'], 8, 2);
      burst(perfect ? 'perfect' : 'block', cx, cy, pd);
      if (perfect) this.callout(d.side, 'DEFESA PERFEITA', '#9adcff');
      a.meter = Math.min(100, a.meter + 3);
      d.meter = Math.min(100, d.meter + (perfect ? 10 : 2));
      return 'block';
    }
    const juggle = d.st === 'down';
    if (juggle) d.jug--;
    const scale = Math.max(0.2, 1 - d.comboTaken * 0.14);
    // Hitting someone out of their own attack hurts more and leaves more time to follow up.
    const counter =
      !d.isCar && !juggle && ((d.atk && d.atk.t < d.atk.d.st + d.atk.d.ac) || (d.spec && d.st === 'special'));
    const dmg = Math.max(1, Math.round((dat.dmg * scale * (counter ? 1.2 : 1)) / d.df));
    const inCombo = d.comboTaken > 0; // cleared as soon as the rival recovers
    const caught = inCombo || air || d.st === 'hitstun';
    d.hp = Math.max(0, d.hp - dmg);
    d.dhpT = 30;
    d.comboTaken++;
    a.combo = inCombo ? a.combo + 1 : 1;
    a.comboDmg = inCombo ? (a.comboDmg || 0) + dmg : dmg;
    if (counter) this.callout(a.side, 'CONTRA!', '#ff5a4a');
    if (a.combo >= 2) {
      this.combo[a.side] = { n: a.combo, t: 70, dmg: a.comboDmg };
      this.bestCombo = Math.max(this.bestCombo, a.combo);
      const lbl = { 3: 'COMBO!', 5: 'SUPER COMBO!', 7: 'ULTRA COMBO!', 10: 'BRAINROT COMBO!!' }[a.combo];
      if (lbl) {
        popup(W / 2 + this.cam, 56, lbl, a.combo >= 7 ? '#ff6ad5' : '#ffd23a', a.combo >= 5 ? 16 : 8);
        if (!a.isCar && !this.opts.quiet)
          hype(a.combo >= 7 ? 'combo7' : a.combo >= 5 ? 'combo5' : 'combo3', true);
      }
    }
    a.meter = Math.min(100, a.meter + dmg * 1.3);
    d.meter = Math.min(100, d.meter + dmg * 0.8);
    d.atk = null;
    d.spec = null;
    d.hidden = false;
    d.flash = 8;
    d.shakeT = 2;
    d.cblock = false;
    d.grab = null;
    if (d.hp <= 0) {
      d.st = 'ko';
      d.isKO = true;
      d.vy = -4.2;
      d.vx = pd * 2.4;
      this.onKO(a, d, dat);
    } else if (dat.launch) {
      d.st = 'down';
      d.downT = 0;
      d.vy = juggle ? -4 : -5.4;
      d.vx = pd * 1.2;
      if (!juggle) d.jug = 5;
      d.frozen = 0;
    } else if (
      (dat.wb || dat.gb) &&
      (dat.wb ? caught || counter || dat.armor : true) &&
      !d.bounces &&
      !d.isCar
    ) {
      // wall bounce: thrown flat across the screen. floor bounce: spiked down, or popped up if standing
      d.st = 'down';
      d.downT = 0;
      d.frozen = 0;
      d.wb = !!dat.wb;
      d.gb = !!dat.gb && air;
      d.vx = pd * (dat.wb ? 6.2 : 0.8);
      d.vy = dat.wb ? -2.8 : air ? 5.5 : -4.4;
      if (!d.gb && dat.gb) d.bounces++;
      d.jug = Math.max(d.jug, dat.wb ? 1 : 2);
    } else if (dat.kd || air || juggle) {
      d.st = 'down';
      d.downT = 0;
      d.vy = juggle ? -3.1 : -3.6;
      d.vx = pd * (juggle ? 1.5 : 2.4);
      d.frozen = 0;
      if (!juggle) d.jug = dat.kd ? 0 : 2;
    } else if (dat.freeze) {
      d.st = 'hitstun';
      d.stunT = dat.freeze;
      d.frozen = dat.freeze;
      d.vx = pd * 0.6;
      AU.sfx('freeze');
    } else {
      d.st = 'hitstun';
      // stun fades along the combo, so no string of links lasts forever
      d.stunT = Math.max(8, dat.stun - Math.floor(d.comboTaken * 0.8) + (counter ? 6 : 0));
      d.vx = pd * dat.push;
      if (nearWall) a.vx = -pd * dat.push * 0.8;
    }
    const heavy = dat.heavy || dmg >= 10;
    this.hitstop = (heavy ? 9 : 6) + (counter ? 4 : 0) + (dat.finisher || dat.armor ? 3 : 0);
    this.shake = Math.max(this.shake, dat.finisher || dat.armor ? 7 : heavy ? 5 : 2);
    burst(counter ? 'counter' : heavy ? 'heavy' : 'light', cx, cy, pd);
    spark(cx, cy, ['#ffffff', '#fff07a', '#ffb03a', '#ff6a3a'], heavy ? 14 : 8, heavy ? 3.4 : 2.4);
    AU.sfx(heavy ? 'hitH' : 'hitL');
    this.order = [d.side, a.side];
    this.lastDmg = (this.lastDmg || 0) + dmg;
    return 'hit';
  }
  /** A blow landed on a counter stance: the attacker freezes and the answer comes out. */
  countered(a, d, shot) {
    const s = d.spec,
      reflect = shot && s.m.reflect;
    if (reflect) {
      shot.o = d;
      shot.dir = -shot.dir;
      shot.vx *= -1.3;
      shot.acc = -(shot.acc || 0);
      shot.t = 0;
    } else if (!shot) {
      a.st = a.y < FLOOR ? 'down' : 'hitstun';
      a.stunT = 26;
      a.atk = null;
      a.spec = null;
      a.hidden = false;
      a.vx = 0;
      if (a.y < FLOOR) a.jug = 1;
    }
    // reflecting keeps the stance up; anything else spends it on the answer
    if (!reflect) {
      s.struck = 1;
      s.guard = false;
    }
    d.meter = Math.min(100, d.meter + 6);
    d.inv = Math.max(d.inv, 8);
    this.hitstop = 14;
    this.callout(d.side, reflect ? 'REFLETIU!' : 'CONTRA-ATAQUE!', '#9adcff');
    burst('perfect', d.x + d.dir * 16, d.y - 34, -d.dir);
    AU.sfx('metal');
    return reflect ? 'reflect' : 'countered';
  }
  /** Armored moves shrug off one blow during their start-up, for half its damage. */
  armored(a, d, dat) {
    const s = d.spec,
      move = d.atk?.d.armor ? d.atk : s?.m?.armor ? s : null,
      start = d.atk?.d.armor ? d.atk.d.st : s?.m?.st;
    if (!move || move.soaked || move.t > start || dat.unblock) return false;
    move.soaked = true;
    d.hp = Math.max(1, d.hp - Math.round((dat.dmg * 0.5) / d.df));
    d.dhpT = 30;
    d.flash = 6;
    this.hitstop = 8;
    burst('block', d.x + d.dir * 12, d.y - 34, d.dir);
    AU.sfx('metal');
    this.callout(d.side, 'ARMADURA!', '#ffb03a');
    return true;
  }
  /** Escaped throw: both are pushed back to neutral, unharmed. */
  techThrow(a, d) {
    a.grab = null;
    for (const [f, away] of [
      [a, a.x < d.x ? -1 : 1],
      [d, a.x < d.x ? 1 : -1],
    ]) {
      f.st = 'blockstun';
      f.cblock = false;
      f.stunT = 14;
      f.vx = away * 3.4;
    }
    this.hitstop = 8;
    this.callout(d.side, 'ESCAPOU!', '#9adcff');
    burst('block', (a.x + d.x) / 2, d.y - 34);
    AU.sfx('metal');
  }
  onKO(a, d, dat) {
    if (this.phase === 'ko') {
      this.res = { w: -1, type: 'ko' }; // both fell in the same step
      return;
    }
    this.phase = 'ko';
    this.slowT = 0;
    this.res = { w: a.side, type: 'ko', sup: !!(a.spec?.sup || dat?.super) };
    AU.sfx('ko');
    hype('ko');
    this.shake = 8;
  }
  /** Everything that keeps moving while the fighters are frozen: effects, trailing bars, HUD messages, zoom. */
  tickFx() {
    this.tick++;
    updFX();
    if (this.shake > 0) this.shake -= 0.5;
    if (this.flashT > 0) this.flashT--;
    for (const f of this.f) {
      // the lost health stays lit until the combo ends, then drains
      if (f.dhpT > 0) f.dhpT--;
      else if (f.dhp > f.hp && f.st !== 'hitstun')
        f.dhp = Math.max(f.hp, f.dhp - Math.max(0.6, (f.dhp - f.hp) * 0.06));
    }
    for (const c of this.combo) if (c) c.t--;
    for (const list of this.notes) {
      for (const n of list) n.t++;
      while (list.length && list[list.length - 1].t > 64) list.pop();
    }
    const zoom = REDUCED ? 1 : this.phase === 'ko' ? 1.16 : this.superT > 0 ? 1.08 : 1;
    this.zoom += (zoom - this.zoom) * 0.14;
    if (Math.abs(this.zoom - zoom) < 0.002) this.zoom = zoom;
  }
  /** Super flash or hit-stop: the fighters hold still, but buttons pressed now are kept for the cancel. */
  frozen() {
    if (this.superT > 0) this.superT--;
    else if (this.hitstop > 0) this.hitstop--;
    else return false;
    this.still = true;
    if (this.phase === 'fight')
      for (let i = 0; i < 2; i++)
        if (!this.ai[i] && !(this.opts.dummy && i)) this.f[i].buffer?.(this.input(i));
    return true;
  }
  update() {
    this.tickFx();
    if (this.frozen()) return;
    if (this.phase === 'ko') {
      this.slowT++;
      if (this.slowT >= 80) {
        this.phase = 'end';
        this.pt = 0;
        this.endRound();
      } else if (this.slowT % 3 !== 0) return;
    }
    this.pt++;
    if (this.phase === 'intro') {
      if (this.pt === 2) hype(this.round >= 3 ? 'final' : 'round');
      if (this.pt === 62) hype('fight', true);
      if (this.pt >= 96) {
        this.phase = 'fight';
        this.pt = 0;
      }
    }
    const fighting = this.phase === 'fight';
    if (this.phase === 'end' && this.pt === 40 && this.res.w >= 0) {
      const w = this.f[this.res.w];
      if (w.st !== 'ko' && w.st !== 'down') {
        w.st = 'win';
        w.atk = null;
        w.spec = null;
        w.hidden = false;
      }
    }
    this.core([fighting ? this.input(0) : NOINP, fighting ? this.input(1) : NOINP]);
    if (fighting && !this.opts.dummy) {
      this.timerT++;
      if (this.timerT >= 60) {
        this.timerT = 0;
        this.timer--;
        if (this.timer <= 0) {
          this.timer = 0;
          const a = this.f[0].hp,
            b = this.f[1].hp;
          this.res = { w: a > b ? 0 : b > a ? 1 : -1, type: 'time' };
          this.phase = 'end';
          this.pt = 0;
          this.endRound();
          hype('time');
        }
      }
    }
    if (this.phase === 'end' && this.pt === 70 && this.res && this.res.perfect) hype('perfect', true);
    if (this.phase === 'end' && this.pt === 150) {
      const w = this.res.w;
      if (w >= 0 && this.wins[w] >= 2) {
        this.done = w;
      } else if (this.round >= 5) {
        this.done = this.wins[0] >= this.wins[1] ? 0 : 1;
      } else {
        this.round++;
        this.startRound();
      }
    }
  }
  /** Blows touching a rival in this step. All are read before any is applied: equal timing trades, 1P has no edge. */
  contacts() {
    const list = [];
    for (let i = 0; i < 2; i++) {
      const a = this.f[i],
        d = this.f[1 - i],
        { atk, spec } = a;
      if (atk && !atk.hit && atk.t >= atk.d.st && atk.t < atk.d.st + atk.d.ac) {
        const box = a.atkBox();
        if (overlap(box, d.hurt())) list.push({ a, d, atk, box });
      }
      if (
        spec?.box &&
        spec.hits < spec.max &&
        this.tick - spec.last >= spec.rehit &&
        overlap(spec.box, d.hurt())
      )
        list.push({ a, d, spec });
    }
    return list;
  }
  core(inps) {
    // positions of the previous step, for drawing in between
    this.still = false;
    this.pcam = this.cam;
    for (const f of this.f) {
      f.px = f.x;
      f.py = f.y;
    }
    for (const p of this.projs) {
      p.px = p.x;
      p.py = p.y;
    }
    if (this.slow && --this.slow.t <= 0) this.slow = null;
    // whoever acts first wins a simultaneous throw, so the order alternates
    for (const i of this.tick & 1 ? [1, 0] : [0, 1]) {
      if (this.slow?.side === i && this.slow.t & 1) continue;
      this.f[i].update(inps[i], this.f[1 - i], this);
    }
    for (const { a, d, atk, spec, box } of this.contacts()) {
      if (atk) {
        atk.hit = true;
        const r = this.applyHit(a, d, { ...atk.d, dmg: atk.d.dmg * a.pw }, a.x, box.y + box.h / 2);
        if (r) atk.conn = r === 'hit' ? 'hit' : 'block';
      } else if (
        this.applyHit(a, d, { ...spec.data, dmg: spec.data.dmg * a.pw * (spec.ex ? 1.3 : 1) }, a.x)
      ) {
        spec.hits++;
        spec.last = this.tick;
      }
    }
    for (const p of this.projs) {
      if (p.dead) continue;
      p.t++;
      if (p.t < 0) continue; // second volley of a super, still waiting its turn
      if (p.beh) {
        if (updateShot(p, this)) continue;
      } else if (p.type === 'bomb' || p.type === 'meteor') {
        p.vy += p.type === 'bomb' ? 0.16 : 0.1;
        p.x += p.vx;
        p.y += p.vy;
        if (p.type === 'meteor' && p.t % 2 === 0)
          FX.parts.push({
            x: p.x + rnd(-2, 2),
            y: p.y - 4,
            vx: 0,
            vy: -0.3,
            life: 12,
            c: p.t % 4 ? '#ff8a2a' : '#ffd23a',
            s: 2,
            g: 0,
          });
        if (p.y >= FLOOR - 4) {
          p.dead = true;
          this.explode(p);
          continue;
        }
      } else if (p.type === 'banana') {
        p.vx += p.acc;
        p.x += p.vx;
        if (p.vx * p.dir < 0 && Math.abs(p.x - p.o.x) < 14) p.dead = true;
        if (p.t > 170) p.dead = true;
      } else if (p.type === 'boom') {
        if (p.t > 12) p.dead = true;
      } else {
        p.x += p.vx;
        if (p.type === 'quake' && p.t % 3 === 0) spark(p.x, FLOOR - 2, ['#7a5a3a', '#5f8a35'], 2, 1.2);
      }
      if (p.x < this.cam - 50 || p.x > this.cam + W + 50) p.dead = true;
      if (p.dead) continue;
      const d = this.f[1 - p.o.side];
      if (!p.hit && !p.idle && overlap({ x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h }, d.hurt())) {
        this.hitBy = p;
        const r = this.applyHit(p.o, d, p.data, p.x - (p.vx || p.dir) * 4, p.y);
        this.hitBy = null;
        if (r && r !== 'reflect') {
          p.hit = true;
          if (p.type === 'bomb' || p.type === 'meteor') {
            p.dead = true;
            this.explode(p);
            this.projs[this.projs.length - 1].hit = true;
          } else if (p.type !== 'boom') p.dead = true;
        }
      }
    }
    for (const a of this.projs)
      for (const b of this.projs) {
        if (a === b || a.dead || b.dead || a.o === b.o || a.type === 'boom' || b.type === 'boom') continue;
        if (a.t < 0 || b.t < 0 || a.idle || b.idle) continue;
        if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2) {
          a.dead = b.dead = true;
          spark((a.x + b.x) / 2, (a.y + b.y) / 2, ['#ffffff', '#ffd23a', '#9adcff'], 16, 2.6);
          AU.sfx('hitL');
          for (const q of [a, b]) if (q.type === 'bomb' || q.type === 'meteor') this.explode(q);
        }
      }
    this.projs = this.projs.filter((p) => !p.dead);
    const [a, b] = this.f;
    if (
      !a.hidden &&
      !b.hidden &&
      a.st !== 'ko' &&
      b.st !== 'ko' &&
      a.st !== 'down' &&
      b.st !== 'down' &&
      a.st !== 'throw' &&
      b.st !== 'throw'
    ) {
      const ha = a.hurt(),
        hb = b.hurt(),
        ca = ha.x + ha.w / 2,
        cb = hb.x + hb.w / 2,
        minD = (ha.w + hb.w) * 0.4,
        dx = cb - ca;
      if (Math.abs(dx) < minD && Math.abs(a.y - b.y) < 34) {
        const s = dx === 0 ? a.dir : Math.sign(dx),
          push = (minD - Math.abs(dx)) / 2;
        if (b.isCar) a.x -= s * push * 2;
        else {
          a.x -= s * push;
          b.x += s * push;
        }
      }
    }
    const tc = clamp((a.x + b.x) / 2 - W / 2, 0, WORLD - W);
    this.cam += (tc - this.cam) * 0.18;
    for (const f of this.f) {
      if (f.isCar) continue;
      f.x = clamp(f.x, Math.max(14, this.cam + 12), Math.min(WORLD - 14, this.cam + W - 12));
    }
  }
  endRound() {
    const w = this.res.w;
    if (w >= 0) {
      this.wins[w]++;
      if (this.f[w].hp >= 100) {
        this.res.perfect = true;
        this.perfects[w]++;
      }
      const { type, perfect, sup } = this.res;
      this.wonBy[w][this.wins[w] - 1] = sup ? 'super' : perfect ? 'perfect' : type;
    }
  }
  drawExtra() {}
  /** How far between the previous and the current step to draw: 1 when frozen, thirds during the K.O. slow motion. */
  between() {
    if (this.still) return 1;
    if (this.phase === 'ko') return ((this.slowT % 3) + 1) / 3;
    return blend;
  }
  drawShadow(f, x) {
    const height = FLOOR - f.y,
      w = Math.max(4, Math.round(f.bodyW() * 0.5) - Math.round(height / 8));
    fe(ctx, x, FLOOR + 1, w, height > 30 ? 1 : 2, 'rgba(24,8,34,.26)');
    fe(ctx, x, FLOOR + 1, Math.round(w * 0.7), 1, 'rgba(24,8,34,.34)');
  }
  drawFighter(f, x, y, cam) {
    const pi = f.poseInfo(this.tick),
      m = motionOf(f, this.tick, this.hitstop);
    let dir = f.dir;
    if ((f.ch.id === 'ballerina' && f.spec && !f.spec.m) || f.spec?.m?.spin)
      dir = (this.tick >> 2) & 1 ? -dir : dir;
    const lying = (f.st === 'down' || f.st === 'ko') && !f.isCar && !HD[f.ch.id],
      put = (pose, tint, px, py, alpha) =>
        drawSpr(
          sprite(f.ch, pose.pose, pose.f, pose.a, f.alt, tint),
          px,
          py,
          dir,
          f.renderScale || 1,
          lying,
          alpha,
          m.rot,
          m.pivot,
        );
    const px = x - cam + m.x * dir,
      py = y + m.y;
    for (let k = 0; k < f.trail.length; k++) put(pi, '', f.trail[k][0] - cam, f.trail[k][1], 0.1 + k * 0.05);
    // the previous key pose lingers for three frames, so the eye reads the change as movement
    const cycle = pi.pose === 'idle' || pi.pose === 'walk' || pi.pose === 'win' || pi.pose === 'hit',
      key = cycle ? pi.pose : pi.pose + pi.f + pi.a;
    const look = f.look;
    if (!look || look.key !== key) f.look = { key, now: pi, from: look?.now || null, t: this.tick };
    else look.now = pi;
    const age = this.tick - f.look.t;
    if (f.look.from && age < 4 && !f.isCar && !REDUCED)
      put(f.look.from, '', px - f.vx * 0.8, py, 0.42 - age * 0.1);
    const tint = f.flash > 0 && f.flash & 2 ? 'w' : f.frozen > 0 ? 'b' : '',
      blinking = f.inv > 0 && f.st !== 'special' && this.tick & 2;
    put(pi, tint, px, py, blinking ? 0.45 : 1);
    this.drawStrike(f, x - cam, y);
    if (f.frozen > 0 && !lying) {
      ctx.fillStyle = 'rgba(200,240,255,.9)';
      for (let k = 0; k < 4; k++)
        ctx.fillRect(
          Math.round(x - cam - 10 + k * 7),
          Math.round(y - 10 - ((this.tick * 0.6 + k * 13) % 50)),
          1,
          3,
        );
    }
    if (DEBUG.showBox) this.drawBoxes(f, cam);
  }
  /** Slash arcs of the active attack, guard glow of counters, and the charge of armored moves. */
  drawStrike(f, x, y) {
    const a = f.atk,
      s = f.spec;
    if (a) {
      const k = a.t - a.d.st;
      if (a.d.arc && k >= 0 && k < 8) {
        const b = f.atkBox();
        drawArc(a.d.arc, a.d.finisher ? '#ffd23a' : f.ch.col, k, f.dir, x, y, b, a.d.heavy);
      } else if (a.d.armor && k < 0) this.drawAura(f, x, y, '#ff8a3a', (a.t % 8) / 8);
      return;
    }
    if (!s?.m) return;
    if (s.guard) this.drawAura(f, x, y, '#9adcff', (s.t % 12) / 12);
    if (s.m.arc && s.box) {
      const k = s.t - s.m.st;
      drawArc(
        s.m.arc,
        s.sup ? '#ff6ad5' : s.ex ? '#4af0ff' : f.ch.col,
        s.m.arc === 'spin' ? k % 8 : k,
        f.dir,
        x,
        y,
        s.box,
        true,
      );
    } else if (s.struck >= 7 && s.struck < 15)
      drawArc('down', '#9adcff', s.struck - 7, f.dir, x, y, s.box || f.hurt(), true);
  }
  drawAura(f, x, y, col, p) {
    const h = f.ch.hurt.h * 0.55,
      r = f.bodyW() * 0.55 + 6;
    ctx.save();
    ctx.strokeStyle = col;
    for (const q of [p, (p + 0.5) % 1]) {
      ctx.globalAlpha = 0.75 * (1 - q);
      ctx.lineWidth = 2 - q;
      ctx.beginPath();
      ctx.ellipse(x, y - h, r * (0.8 + q * 0.4), h * (1 + q * 0.35), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  drawBoxes(f, cam) {
    const h = f.hurt();
    ctx.strokeStyle = 'rgba(80,160,255,.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(h.x - cam + 0.5, h.y + 0.5, h.w, h.h);
    const active = f.atk && f.atk.t >= f.atk.d.st && f.atk.t < f.atk.d.st + f.atk.d.ac,
      b = active ? f.atkBox() : f.spec?.box;
    if (!b) return;
    ctx.strokeStyle = 'rgba(255,60,60,.95)';
    ctx.strokeRect(b.x - cam + 0.5, b.y + 0.5, b.w, b.h);
  }
  draw() {
    const st = this.stage,
      sh = this.shake > 0 && !REDUCED ? Math.round(rnd(-this.shake, this.shake) * 0.6) : 0,
      k = this.between(),
      // teleports and wall corrections jump instead of sliding across the screen
      mix = (a, b) => (a === undefined || Math.abs(b - a) > 24 ? b : a + (b - a) * k),
      cam = snap(mix(this.pcam, this.cam));
    ctx.save();
    ctx.translate(sh, Math.round(sh * 0.5));
    if (this.zoom > 1) {
      const fx = clamp((this.f[0].x + this.f[1].x) / 2 - cam, 60, W - 60);
      ctx.translate(fx, 118);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-fx, -118);
    }
    drawStage(st, cam, this.tick);
    const spots = this.f.map((f) => [mix(f.px, f.x), mix(f.py, f.y)]);
    this.f.forEach((f, i) => {
      if (!f.hidden) this.drawShadow(f, spots[i][0] - cam);
    });
    const sup = this.superT > 0;
    if (sup) {
      ctx.fillStyle = 'rgba(10,0,20,.62)';
      ctx.fillRect(-4, -4, W + 8, H + 8);
    }
    for (const i of this.order)
      if (!this.f[i].hidden) this.drawFighter(this.f[i], spots[i][0], spots[i][1], cam);
    for (const p of this.projs) {
      const { x, y } = p;
      p.x = mix(p.px, x);
      p.y = mix(p.py, y);
      drawProj(p, cam, this.tick);
      p.x = x;
      p.y = y;
    }
    if (st.front) st.front(ctx, cam, this.tick);
    drawFX(cam);
    this.drawExtra(cam);
    ctx.restore();
    if (this.slow) {
      ctx.fillStyle = `rgba(120,30,140,${(0.16 * Math.min(1, this.slow.t / 10)).toFixed(2)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (this.flashT > 0) {
      ctx.fillStyle = `rgba(120,230,255,${(this.flashT / 16).toFixed(2)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (sup) this.drawSuper();
    this.drawHUD();
    this.drawBanner();
  }
  drawSuper() {
    const f = this.superWho,
      t = 44 - this.superT,
      c = f.ch.col;
    const y = 62;
    const slide = Math.min(1, t / 8);
    ctx.fillStyle = c;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, y, W, 46);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      const lx = ((i * 41 + t * 9) % (W + 40)) - 20;
      ctx.fillRect(Math.round(lx), y + 4 + ((i * 7) % 38), 18, 1);
    }
    ctx.fillStyle = '#120a1c';
    ctx.fillRect(0, y, W, 2);
    ctx.fillRect(0, y + 44, W, 2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y + 2, W, 42);
    ctx.clip();
    // close-up of the face, sliding in from the owner's edge and then drifting slowly
    const face = faceOf(f.ch),
      dir = f.side ? -1 : 1,
      zoom = Math.min(2.2, 62 / face.size),
      at = 58 - (1 - slide) * 90 + (REDUCED ? 0 : t * 0.2);
    drawSpr(
      sprite(f.ch, 'idle', 0, 0, f.alt, ''), // the pose the face was measured on
      (f.side ? W - at : at) - dir * face.cx * zoom,
      y + 23 - (face.top + face.size * 0.52) * zoom,
      dir,
      zoom,
    );
    ctx.restore();
    txt('SUPER', f.side ? 100 : W - 100, y + 8, 16, '#ffffff', 'center');
    txt(this.superName || f.ch.spName, f.side ? 100 : W - 100, y + 28, 8, '#fff07a', 'center');
  }
  drawHUD() {
    hudBackdrop();
    for (let i = 0; i < 2; i++) {
      fighterHud(i, this.f[i], { wins: this.wins[i], how: this.wonBy[i], need: 2, tick: this.tick });
      callouts(i, this.notes[i]);
      comboCounter(i, this.combo[i]);
    }
    const warn = !this.opts.dummy && this.timer <= 10;
    timerEmblem(this.opts.dummy ? '--' : String(this.timer).padStart(2, '0'), warn, this.tick);
  }

  drawBanner() {
    const p = this.phase,
      t = this.pt;
    if (p === 'intro') {
      if (t < 60) {
        // ROUND n: a band opens from the center, the title slides in, everything fades before FIGHT!
        const a = t < 52 ? 1 : 1 - (t - 52) / 8;
        ctx.globalAlpha = a;
        band(64, 26, t / 10);
        const label = this.round >= 3 ? 'FINAL ROUND' : 'ROUND ' + this.round,
          sx = Math.round((1 - Math.min(1, (t - 4) / 10)) * 200);
        if (t > 4) txt(label, W / 2 - sx, 69, 16, vgrad(69, 16, ['#fff7b0', '#ffb03a', '#ff5a2a']), 'center');
        if (t > 16) sparkle(W / 2 + label.length * 8 + 4, 68, ((t - 16) % 30) / 30);
        ctx.globalAlpha = 1;
      } else {
        const k = Math.max(1, 2.4 - (t - 60) / 5);
        band(62, 32, 1, t < 64 ? '255,255,255' : '90,8,24');
        ctx.save();
        ctx.translate(W / 2, 78);
        ctx.scale(k, k);
        txt('FIGHT!', 0, -12, 24, vgrad(-12, 24, ['#ffffff', '#ffd23a', '#ff4d5e']), 'center');
        ctx.restore();
      }
    }
    if ((p === 'ko' || p === 'end') && this.res) {
      if (this.res.type === 'ko') {
        const tt = p === 'ko' ? this.slowT : 80 + t;
        if (tt > 4) band(62, 32, (tt - 4) / 8, '90,8,24');
        if (tt > 6 && (tt < 70 ? (tt >> 2) & 1 : true))
          txt(
            this.res.w < 0 ? 'DUPLO K.O.' : 'K.O.',
            W / 2,
            66,
            24,
            vgrad(66, 24, ['#ffffff', '#ffd23a', '#ff3a3a']),
            'center',
          );
      } else if (p === 'end') {
        band(64, 26, t / 8, '8,30,80');
        txt('TEMPO!', W / 2, 69, 16, vgrad(69, 16, ['#ffffff', '#9adcff', '#45b4ff']), 'center');
      }
      if (p === 'end' && t > 50) {
        const w = this.res.w;
        winnerPlate(
          w < 0 ? 'EMPATE' : this.f[w].ch.short + ' VENCE',
          w < 0 ? '#8a8aa8' : this.f[w].ch.col,
          this.res.perfect,
          t,
        );
      }
    }
  }
}

export { Fight };
