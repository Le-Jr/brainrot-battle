// The directional move set: command normals, five extra specials per fighter, signature strings, air combos and
// the system mechanics (hit-stop buffer, impact, chaos cancel, perfect guard, counters, bounces, traps).
import assert from 'node:assert/strict';
import { T } from './harness.js';
import { ATK, CHAIN, COMBOS, NOINP } from '../src/game/combat/constants.js';
import { MOVES, moveOf } from '../src/game/combat/moves.js';
import { MEGA_BOSS } from '../src/game/characters/fighters/saturnita-mega.js';
import { PLAYABLE } from '../src/game/characters/roster.js';
import { FLOOR, W, WORLD } from '../src/game/config.js';
import { VO } from '../src/game/audio/voice.js';
VO.on = false;

const everyone = [...PLAYABLE, T.BOSS, MEGA_BOSS];
const I = (o = {}) => ({ ...NOINP, ...o });
/** A fight already under way, driven through core() (or through update() with real pads when `live`). */
function duel(ch = T.CH[0], { rival = T.CH[1], gap = 44, meter = 0 } = {}) {
  const g = new T.Fight(ch, rival, 1, { quiet: true, cpu: false });
  g.phase = 'fight';
  const [f, o] = g.f;
  f.x = 200;
  o.x = 200 + gap;
  f.meter = meter;
  const step = (a = {}, b = {}) => {
    g.tickFx();
    if (g.hitstop > 0) {
      g.hitstop--;
      f.buffer(I(a));
      return;
    }
    g.core([I(a), I(b)]);
  };
  const wait = (n, a, b) => {
    for (let i = 0; i < n; i++) step(a, b);
  };
  const until = (test, limit = 120, a, b) => {
    for (let i = 0; i < limit && !test(); i++) step(a, b);
    assert.ok(test(), 'condition reached');
  };
  return { g, f, o, step, wait, until };
}

// ---- command normals: ten on the ground, five in the air, two from a dash
for (const [input, name] of [
  [{ pp: true, right: true }, 'hp'],
  [{ pp: true, left: true }, 'bp'],
  [{ pk: true, right: true }, 'fk'],
  [{ pk: true, left: true }, 'bk'],
]) {
  const { f, step, until } = duel(undefined, { gap: 90 });
  step(input);
  assert.equal(f.atk.n, name);
  until(() => f.st === 'idle' || f.st === 'walk');
}
for (const [input, name] of [
  [{ pp: true }, 'jp'],
  [{ pk: true }, 'jk'],
  [{ pp: true, down: true }, 'jdp'],
  [{ pk: true, down: true }, 'jdk'],
  [{ pk: true, up: true }, 'juk'],
]) {
  const { f, step, wait, until } = duel(undefined, { gap: 100 });
  step({ up: true });
  wait(12);
  step(input);
  assert.equal(f.atk.n, name);
  assert.equal(f.st, 'jump');
  until(() => f.st === 'idle');
  assert.equal(f.y, FLOOR);
}
{
  // holding ↑ from the jump itself must still give the normal jumping kick
  const { f, step, wait } = duel(undefined, { gap: 100 });
  wait(12, { up: true });
  step({ up: true, pk: true });
  assert.equal(f.atk.n, 'jk');
}
for (const [button, name] of [
  ['pp', 'dp'],
  ['pk', 'dk'],
]) {
  const { f, step, wait } = duel(undefined, { gap: 100 });
  step({ right: true });
  step();
  step({ right: true });
  wait(3, { right: true });
  step({ right: true, [button]: true });
  assert.equal(f.atk.n, name);
}
for (const [name, list] of Object.entries(CHAIN))
  for (const next of [name, ...list]) assert.ok(ATK[next], name + ' -> ' + next);

// ---- specials: six different moves per fighter, all of them finish and hand control back
for (const ch of everyone) {
  const names = ['rush', 'back', 'up', 'down', 'air'].map((v) => moveOf(ch, v)?.name);
  assert.equal(new Set([...names, ch.spName]).size, 6, ch.id + ': six distinct specials');
  assert.ok(names.every((n) => n && n.length <= 24));
  for (const kind of ['', 'ex', 'super'])
    for (const variant of ['rush', 'back', 'up', 'down', 'air']) {
      const label = [ch.id, variant, kind].join(' ');
      const { g, f, o, step, wait } = duel(ch, { gap: 60, meter: kind === 'super' ? 100 : kind ? 50 : 0 });
      if (variant === 'air') {
        step({ up: true });
        wait(10);
      }
      assert.ok(f.startSpecial(o, g, kind, variant), label);
      let frames = 0,
        threat = false;
      while (f.spec || f.st === 'throw') {
        step();
        threat ||=
          o.hp < 100 ||
          !!f.spec?.box ||
          !!f.spec?.guard ||
          f.st === 'throw' ||
          g.projs.some((p) => p.o === f);
        assert.ok(f.poseInfo(frames).pose, label);
        assert.ok([f.x, f.y, f.vx, f.vy, o.x, o.y].every(Number.isFinite), label);
        assert.ok(++frames < 170, label + ': must end');
      }
      assert.ok(threat, label + ': does something');
      assert.ok(!f.hidden, label);
      if (frames % 3 === 0) g.draw();
    }
}
for (const type of Object.values(MOVES))
  for (const move of Object.values(type))
    for (const s of move.shots || []) assert.ok(s.type && s.dmg > 0 && s.w > 0, move.name);

// direction picks the variant, and each motion pays for its EX
for (const [input, variant] of [
  [{ ps: true }, 'forward'],
  [{ ps: true, right: true }, 'rush'],
  [{ ps: true, left: true }, 'back'],
  [{ ps: true, up: true }, 'up'],
  [{ ps: true, down: true }, 'down'],
]) {
  const { f, step } = duel(undefined, { gap: 100 });
  step(input);
  assert.equal(f.spec.variant, variant);
}
for (const [motion, variant] of [
  [[{ down: true }, { down: true, right: true }, { right: true }], 'forward'],
  [[{ down: true }, { down: true, left: true }, { left: true }], 'back'],
  [[{ right: true }, { down: true }, { down: true, right: true }], 'up'],
  [[{ down: true }, {}, { down: true }], 'down'],
]) {
  const { f, step } = duel(undefined, { gap: 100, meter: 60 });
  for (const m of motion) step(m);
  step({ ...motion.at(-1), ps: true });
  assert.equal(f.spec.variant, variant);
  assert.ok(f.spec.ex, variant + ': EX');
  assert.equal(f.meter, 10);
}

// ---- signature strings, typed as a player would (one button every few frames, hit-stop included)
const KEYS = {
  p: { pp: true },
  hp: { pp: true, right: true },
  bp: { pp: true, left: true },
  cp: { pp: true, down: true },
  k: { pk: true },
  fk: { pk: true, right: true },
  bk: { pk: true, left: true },
};
for (const ch of everyone) {
  assert.equal(COMBOS[ch.id].length, 2, ch.id);
  for (const { seq, name } of COMBOS[ch.id]) {
    seq.slice(1).forEach((n, i) => assert.ok(CHAIN[seq[i]].includes(n), `${ch.id}: ${seq.join()}`));
    const { g, f, o, step, until } = duel(ch, { gap: 40 });
    // stay in reach of the short jabs of small bodies
    o.x = f.x + (f.bodyW() + o.bodyW()) * 0.45 + 2;
    step(KEYS[seq[0]]);
    for (const n of seq.slice(1)) {
      until(() => f.atk?.conn, 30);
      step(KEYS[n]); // pressed during the hit-stop
      until(() => f.atk?.n === n && f.atk.t < 3, 30);
    }
    assert.ok(f.atk.d.finisher, `${ch.id}: ${name}`);
    assert.ok(g.notes[0].some((n) => n.text === name));
  }
}

// ---- buttons pressed during hit-stop reach the cancel through the real update()
{
  const { g, f, o } = duel(undefined, { gap: 40 });
  o.x = f.x + 50;
  const press = (...codes) => codes.forEach((c) => (T.pressedQ.add(c), T.keys.add(c)));
  const tick = () => {
    g.update();
    T.pressedQ.clear();
    T.keys.clear();
  };
  press('KeyJ');
  tick();
  while (!g.hitstop) tick();
  press('KeyK');
  tick();
  assert.ok(g.hitstop > 0, 'still frozen');
  for (let i = 0; i < 10; i++) tick();
  assert.equal(f.atk.n, 'k', 'the kick typed while frozen came out');
}

// ---- launcher into an air string; the juggle budget always runs out
{
  const { f, o, step, until } = duel(T.CH[1], { gap: 40 });
  step({ pp: true, up: true });
  until(() => f.atk?.conn === 'hit');
  assert.equal(o.st, 'down');
  step({ pp: true });
  until(() => f.atk?.n === 'jp');
  until(() => f.atk?.conn === 'hit');
  assert.ok(f.combo >= 2, 'air follow-up combos');
  let hits = 0;
  o.st = 'down';
  o.y = FLOOR - 40;
  o.jug = 5;
  const { g } = duel();
  while (g.applyHit(f, o, { dmg: 1, stun: 10, push: 1, lvl: 'mid', launch: 1 }, f.x) === 'hit') {
    o.y = FLOOR - 40;
    assert.ok(++hits < 12, 'launchers never refill the juggle budget');
  }
}
// links fade: the same jab cannot stun for ever
{
  const { g, f, o } = duel();
  const stuns = [];
  for (let i = 0; i < 9; i++) {
    g.applyHit(f, o, { ...ATK.bp, dmg: 1 }, f.x);
    stuns.push(o.stunT);
  }
  assert.ok(stuns.at(-1) <= stuns[0] - 6);
}

// ---- wall and floor bounces, once per combo
{
  const { g, f, o, step, until } = duel();
  o.x = Math.min(WORLD - 14, g.cam + W - 12) - 20;
  f.x = o.x - 40;
  o.st = 'hitstun';
  o.stunT = 20;
  g.applyHit(f, o, { ...ATK.fk, wb: 1 }, f.x);
  assert.equal(o.wb, true);
  until(() => o.bounces === 1, 60);
  assert.ok(o.vx < 0, 'comes back');
  assert.ok(o.jug >= 1, 'and can be hit');
  until(() => o.st === 'idle', 200);
  assert.equal(o.bounces, 0, 'reset after the combo');
  step();
  o.y = FLOOR - 40;
  o.st = 'down';
  o.jug = 3;
  o.inv = 0;
  g.applyHit(f, o, { ...ATK.jdp }, f.x);
  assert.equal(o.gb, true);
  until(() => o.bounces === 1, 40);
  assert.ok(o.vy < 0, 'pops up from the floor');
}

// ---- impact: both fingers, tolerance, cost, armor
for (const delay of [0, 2]) {
  const { f, step } = duel(undefined, { gap: 100, meter: 40 });
  if (delay) {
    step({ pp: true });
    step();
    step({ pk: true });
  } else step({ pp: true, pk: true });
  assert.equal(f.atk.n, 'imp', 'delay ' + delay);
  assert.equal(f.meter, 15);
}
{
  const { g, f, o, step } = duel(undefined, { gap: 100, meter: 40 });
  step({ pp: true, pk: true });
  step();
  assert.equal(g.applyHit(o, f, { ...ATK.k }, o.x), 'armor');
  assert.equal(f.atk.n, 'imp', 'the blow keeps coming');
  assert.ok(f.hp < 100);
  g.applyHit(o, f, { ...ATK.k }, o.x);
  assert.equal(f.atk, null, 'only one hit is absorbed');
}
{
  const { f, step } = duel(undefined, { gap: 100, meter: 10 });
  step({ pp: true, pk: true });
  assert.equal(f.atk.n, 'p', 'without gauge it is a plain punch');
  assert.equal(f.meter, 10);
}

// ---- chaos cancel: after contact only, half a gauge, slow rival
{
  const { g, f, step, until } = duel(undefined, { gap: 50, meter: 60 });
  step({ pk: true });
  until(() => f.atk?.conn);
  f.meter = 60;
  step({ pp: true, pk: true });
  until(() => !g.hitstop || g.slow);
  if (!g.slow) step({ pp: true, pk: true });
  assert.equal(f.meter, 10);
  assert.equal(f.atk, null);
  assert.equal(g.slow.side, 1);
  until(() => !g.slow, 80);
}

// ---- guard: perfect guard, counter stance, reflection, counter hit
{
  const { g, f, o, step, wait } = duel(undefined, { gap: 60 });
  wait(1, { left: true });
  const hp = f.hp;
  assert.equal(g.applyHit(o, f, { ...ATK.k, chip: 1 }, o.x), 'block');
  assert.equal(f.hp, hp, 'no chip');
  assert.equal(f.meter, 10);
  const late = f.stunT;
  f.st = 'idle';
  wait(20, { left: true });
  g.hitstop = 0;
  step({ left: true });
  g.applyHit(o, f, { ...ATK.k, chip: 1 }, o.x);
  assert.equal(f.hp, hp - 1);
  assert.ok(f.stunT > late, 'a late guard recovers sooner');
}
{
  const { g, f, o, step, until } = duel(T.CH[1], { gap: 44 });
  step({ ps: true, left: true });
  until(() => f.spec.guard);
  assert.equal(g.applyHit(o, f, { ...ATK.k }, o.x), 'countered');
  assert.equal(f.hp, 100);
  assert.equal(o.st, 'hitstun');
  until(() => o.hp < 100, 60);
}
{
  const { g, f, o, step, until } = duel(PLAYABLE[8], { gap: 90 });
  step({ ps: true, left: true });
  until(() => f.spec.guard);
  o.startSpecial(f, g, '', 'forward');
  g.projs.push({
    o,
    type: 'wave',
    t: 1,
    x: f.x + 20,
    y: f.y - 30,
    vx: -3,
    vy: 0,
    w: 18,
    h: 18,
    dir: -1,
    dead: false,
    hit: false,
    data: { dmg: 10, stun: 10, bstun: 8, push: 2, lvl: 'mid' },
  });
  step();
  assert.equal(g.projs[0].o, f, 'the shield sends it back');
  assert.ok(g.projs[0].vx > 0);
}
{
  const hit = (busy) => {
    const { g, f, o } = duel();
    if (busy) o.startAtk('k');
    g.applyHit(f, o, { ...ATK.k }, f.x);
    return 100 - o.hp;
  };
  assert.ok(hit(true) > hit(false), 'counter hits hurt more');
}

// ---- traps wait on the floor, expire, and only one of each can be out
{
  const { g, f, step, wait, until } = duel(T.CH[5], { gap: 150 });
  step({ ps: true, left: true });
  until(() => g.projs.length === 1);
  until(() => !f.spec);
  assert.equal(f.startSpecial(g.f[1], g, '', 'back'), false);
  g.f[1].x = 440;
  f.x = 60;
  wait(280);
  assert.equal(g.projs.length, 0, 'the peel does not stay for ever');
}
{
  const { g, f, o, step, until } = duel(T.CH[7], { gap: 90 });
  const start = f.x;
  for (let i = 0; i < 30; i++) step({ right: true });
  assert.ok(f.x > start + 20);
  step({ ps: true, left: true });
  until(() => g.projs.length === 1);
  assert.ok(f.x < start + 12, 'rewinds to where it was');
  assert.ok(o.hp === 100);
}
// ---- fairness: equal timing trades, double K.O., nothing hurts the winner afterwards, combos end with the stun
{
  const { g, f, o } = duel(T.CH[0], { rival: T.CH[0], gap: 40 });
  const clash = () => {
    for (const p of [f, o]) {
      p.st = 'idle';
      p.inv = p.comboTaken = 0;
      p.startAtk('p');
      p.atk.t = ATK.p.st;
    }
    for (const c of g.contacts()) g.applyHit(c.a, c.d, { ...c.atk.d }, c.a.x);
  };
  clash();
  assert.ok(f.hp < 100 && f.hp === o.hp, 'a trade costs both the same');
  f.hp = o.hp = 1;
  clash();
  assert.deepEqual([g.phase, g.res.w], ['ko', -1], 'double K.O. is a draw');
  g.draw();
}
{
  const { g, f, o } = duel();
  f.hp = o.hp = 1;
  g.applyHit(f, o, { ...ATK.p }, f.x);
  g.slowT = 1;
  assert.equal(g.applyHit(o, f, { ...ATK.p }, o.x), false);
  assert.equal(g.res.w, 0, 'a shot in flight cannot steal the round');
}
{
  const { g, f, o, until } = duel(undefined, { gap: 100 });
  for (let i = 0; i < 3; i++) g.applyHit(f, o, { ...ATK.p }, f.x);
  assert.equal(f.combo, 3);
  until(() => o.st === 'idle');
  o.st = 'jump';
  o.y = FLOOR - 30;
  g.applyHit(f, o, { ...ATK.p }, f.x);
  assert.equal(f.combo, 1, 'hitting a jumping rival starts a new combo');
}

// ---- throw escape: direction + kick in time; command grabs hold on
for (const [when, name, escapes] of [
  [3, '', true],
  [12, '', false],
  [3, 'ABRACCIO', false],
]) {
  const { f, o, step, wait } = duel(undefined, { gap: 30 });
  f.doGrab(o, 13, name);
  wait(when);
  step({}, { left: true, pk: true });
  wait(40);
  assert.equal(o.hp === 100, escapes, `throw escape at ${when} ${name}`);
  assert.equal(f.grab, null);
}

// ---- round medals: the HUD letter says how each round was won
for (const [how, finish] of [
  ['ko', ({ g, f, o }) => ((f.hp = 60), (o.hp = 1), g.applyHit(f, o, { ...ATK.p }, f.x))],
  ['perfect', ({ g, f, o }) => ((o.hp = 1), g.applyHit(f, o, { ...ATK.p }, f.x))],
  ['super', ({ g, f, o }) => ((o.hp = 1), g.applyHit(f, o, { ...ATK.p, super: true }, f.x))],
  ['time', ({ g, f }) => ((f.hp = 60), (g.f[1].hp = 20), (g.timer = 1))],
]) {
  const { g, f, o } = duel();
  finish({ g, f, o });
  // rounds are closed by update(), not by core()
  for (let i = 0; i < 400 && !g.wins[0]; i++) g.update();
  assert.deepEqual(g.wonBy[0], [how], 'medal for a round won by ' + how);
}
console.log(
  'ALL OK: command normals, 55 directional specials, signature strings, air combos and system mechanics',
);
