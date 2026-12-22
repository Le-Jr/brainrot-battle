/* Combat tables: physics, normal attacks (ATK), chains, special cancels and projectile specials. */
const JUMPV = 5.5,
  GRAV = 0.3;
/* key = which sprite-measured hitbox to use; fx/fy/w/h are the fallback when a pose has no visible limb */
const ATK = {
  p: {
    key: 'p',
    st: 3,
    ac: 3,
    rc: 8,
    dmg: 5,
    fx: 16,
    fy: -40,
    w: 18,
    h: 10,
    stun: 13,
    bstun: 9,
    push: 2.4,
    lvl: 'mid',
  },
  k: {
    key: 'k',
    st: 6,
    ac: 4,
    rc: 13,
    dmg: 8,
    fx: 20,
    fy: -30,
    w: 22,
    h: 12,
    stun: 16,
    bstun: 11,
    push: 3.2,
    lvl: 'mid',
    heavy: 1,
  },
  cp: {
    key: 'cp',
    st: 3,
    ac: 3,
    rc: 8,
    dmg: 4,
    fx: 16,
    fy: -22,
    w: 18,
    h: 10,
    stun: 12,
    bstun: 8,
    push: 2,
    lvl: 'mid',
    crouch: 1,
  },
  ck: {
    key: 'ck',
    st: 6,
    ac: 4,
    rc: 16,
    dmg: 7,
    fx: 20,
    fy: -6,
    w: 24,
    h: 10,
    stun: 16,
    bstun: 12,
    push: 2.5,
    lvl: 'low',
    crouch: 1,
    kd: 1,
  },
  jp: {
    key: 'jp',
    st: 3,
    ac: 7,
    rc: 0,
    dmg: 6,
    fx: 14,
    fy: -30,
    w: 18,
    h: 14,
    stun: 15,
    bstun: 10,
    push: 2,
    lvl: 'high',
    air: 1,
  },
  jk: {
    key: 'jk',
    st: 4,
    ac: 9,
    rc: 0,
    dmg: 8,
    fx: 16,
    fy: -18,
    w: 22,
    h: 14,
    stun: 17,
    bstun: 11,
    push: 2.5,
    lvl: 'high',
    air: 1,
    heavy: 1,
  },
  hp: {
    key: 'p',
    st: 8,
    ac: 4,
    rc: 15,
    dmg: 10,
    fx: 18,
    fy: -40,
    w: 22,
    h: 12,
    stun: 19,
    bstun: 12,
    push: 4,
    lvl: 'high',
    heavy: 1,
    ext: 8,
  },
  up: {
    key: 'up',
    st: 3,
    ac: 9,
    rc: 30,
    dmg: 11,
    fx: 12,
    fy: -50,
    w: 22,
    h: 30,
    stun: 20,
    bstun: 14,
    push: 1.5,
    lvl: 'mid',
    kd: 1,
    heavy: 1,
    launch: 1,
  },
};
/*
 * Presentation and command-normal fields: pose (sprite), arc (slash effect), lunge (forward speed during start-up),
 * air (usable in the air), rise (the attacker leaves the ground), inv (invincible until that frame),
 * wb / gb (wall / ground bounce), armor (absorbs one hit during start-up).
 */
Object.assign(ATK.p, { pose: 'punch', arc: 'thrust' });
Object.assign(ATK.k, { pose: 'kick', arc: 'thrust' });
Object.assign(ATK.cp, { pose: 'cpunch', arc: 'thrust' });
Object.assign(ATK.ck, { pose: 'ckick', arc: 'low' });
Object.assign(ATK.jp, { pose: 'jpunch', arc: 'thrust' });
Object.assign(ATK.jk, { pose: 'jkick', arc: 'down' });
Object.assign(ATK.hp, { pose: 'smash', arc: 'thrust', lunge: 2.2 });
Object.assign(ATK.up, { pose: 'upper', arc: 'up', rise: -4.8, inv: 7 });
// Rising kick trades startup speed for damage.
ATK.uk = { ...ATK.up, st: 5, ac: 10, rc: 28, dmg: 12, pose: 'flip', inv: 0 };
// → + kick: advancing kick, the longest ground normal.
ATK.fk = { ...ATK.k, st: 9, rc: 16, dmg: 9, stun: 18, push: 5, ext: 6, lunge: 2.6, pose: 'lunge' };
// ← + punch: hook that keeps the rival close, with enough stun to link another punch.
ATK.bp = { ...ATK.p, st: 7, ac: 4, rc: 14, dmg: 7, stun: 23, bstun: 11, push: 0.8, pose: 'hook', arc: 'up' };
// ← + kick: slow overhead that bounces the rival off the floor.
ATK.bk = {
  ...ATK.k,
  st: 15,
  ac: 4,
  rc: 15,
  dmg: 10,
  bstun: 13,
  push: 1.5,
  lvl: 'high',
  gb: 1,
  pose: 'axe',
  arc: 'down',
};
// Dash attacks.
ATK.dp = {
  ...ATK.p,
  st: 5,
  ac: 6,
  rc: 15,
  dmg: 9,
  bstun: 11,
  push: 4.5,
  heavy: 1,
  kd: 1,
  ext: 2,
  lunge: 3.6,
  pose: 'ram',
};
ATK.dk = { ...ATK.ck, st: 6, ac: 8, rc: 17, dmg: 7, lunge: 3.6 };
// Air normals by direction.
ATK.jdp = { ...ATK.jp, st: 6, ac: 8, dmg: 8, gb: 1, heavy: 1, pose: 'spike', arc: 'down' };
ATK.jdk = { ...ATK.jk, st: 4, ac: 26, dmg: 7, dive: [3.4, 4.6], push: 1.5, pose: 'dive', arc: '' };
ATK.juk = { ...ATK.jk, st: 4, ac: 8, dmg: 6, lvl: 'mid', box: 'rise', heavy: 0, pose: 'flip', arc: 'up' };
// Punch + kick: armored blow that costs a quarter of the gauge.
ATK.imp = {
  ...ATK.k,
  key: 'p',
  st: 20,
  ac: 5,
  rc: 22,
  dmg: 14,
  stun: 30,
  bstun: 18,
  push: 6,
  ext: 12,
  lunge: 1.4,
  armor: 1,
  wb: 1,
  pose: 'smash',
  arc: 'thrust',
};
const IMPACT_COST = 25,
  CHAOS_COST = 50;
/** What each normal can chain into once it connects. `up`/`uk` continue in the air. */
const CHAIN = {
  p: ['p', 'k', 'cp', 'ck', 'hp', 'bp', 'fk', 'bk', 'up', 'uk'],
  cp: ['cp', 'ck', 'p', 'k', 'bp', 'bk', 'up', 'uk'],
  k: ['hp', 'fk', 'bk', 'ck', 'up', 'uk'],
  bp: ['k', 'hp', 'fk', 'ck', 'bk', 'up', 'uk'],
  hp: ['fk', 'bk', 'up', 'uk'],
  fk: ['up', 'uk'],
  dp: ['up', 'uk'],
  bk: [],
  ck: [],
  dk: [],
  imp: [],
  up: ['jp', 'jk', 'juk', 'jdp'],
  uk: ['jp', 'jk', 'juk', 'jdp'],
  jp: ['jk', 'juk', 'jdp', 'jdk'],
  juk: ['jp', 'jk', 'jdp'],
  jk: ['juk', 'jdp', 'jdk'],
  jdp: [],
  jdk: [],
};
/** Quick jabs repeat up to this many times in one string; everything else appears once. */
const REPEATS = { p: 3, cp: 3 };
const SPCANCEL = new Set(['p', 'cp', 'k', 'hp', 'bp', 'fk', 'ck', 'jp', 'jk', 'juk', 'up', 'uk']);

/*
 * Signature strings: finishing one of these sequences turns its last normal into a named finisher.
 * `mod` overrides the normal: launch, wb (wall bounce), gb (ground bounce) or plain damage.
 */
const LAUNCH = { launch: 1, kd: 1, stun: 20, heavy: 1, push: 1.2 },
  WALL = { wb: 1, heavy: 1, push: 5 },
  SLAM = { gb: 1, heavy: 1 };
const COMBOS = {
  tralalero: [
    { seq: ['p', 'p', 'k'], name: 'TRALALERO TRALALÀ', mod: LAUNCH },
    { seq: ['p', 'k', 'hp'], name: 'TUBARÃO BOLADO', mod: WALL },
  ],
  tung: [
    { seq: ['p', 'p', 'hp'], name: 'TUNG TUNG TUNG', mod: WALL },
    { seq: ['cp', 'p', 'bk'], name: 'HORA DO SAHUR', mod: SLAM },
  ],
  bombardiro: [
    { seq: ['p', 'k', 'fk'], name: 'ESQUADRILHA', mod: WALL },
    { seq: ['cp', 'cp', 'k'], name: 'ALARME AÉREO', mod: LAUNCH },
  ],
  ballerina: [
    { seq: ['p', 'k', 'fk'], name: 'PAS DE TROIS', mod: LAUNCH },
    { seq: ['cp', 'p', 'k'], name: 'ESPRESSO DUPLO', mod: WALL },
  ],
  patapim: [
    { seq: ['p', 'bp', 'hp'], name: 'BRR BRR PATAPIM', mod: WALL },
    { seq: ['cp', 'k', 'bk'], name: 'TRONCO CAÍDO', mod: SLAM },
  ],
  chimp: [
    { seq: ['p', 'p', 'p'], name: 'BANANINI TRIPLO', mod: LAUNCH },
    { seq: ['p', 'k', 'bk'], name: 'BANANA SPLIT', mod: SLAM },
  ],
  assassino: [
    { seq: ['p', 'p', 'bp'], name: 'CORTE TRIPLO', mod: LAUNCH },
    { seq: ['cp', 'k', 'hp'], name: 'CAFÉ AMARGO', mod: WALL },
  ],
  lirili: [
    { seq: ['p', 'bp', 'k'], name: 'TIC TAC TUM', mod: LAUNCH },
    { seq: ['cp', 'k', 'fk'], name: 'TROMBA DO TEMPO', mod: WALL },
  ],
  saturnita: [
    { seq: ['p', 'k', 'hp'], name: 'LEITE DERRAMADO', mod: WALL },
    { seq: ['cp', 'p', 'k'], name: 'VACA LOUCA', mod: LAUNCH },
  ],
  bribri: [
    { seq: ['p', 'k', 'hp'], name: 'BICUS DICUS', mod: WALL },
    { seq: ['p', 'p', 'k'], name: 'VOO DA LIBERDADE', mod: LAUNCH },
  ],
};
COMBOS['saturnita-mega'] = COMBOS.saturnita;
/** The signature string of `ch` that ends exactly at the end of `route`, if any. */
const comboOf = (ch, route) =>
  (COMBOS[ch.id] || []).find(
    ({ seq }) =>
      route.length >= seq.length && seq.every((n, i) => route[route.length - seq.length + i] === n),
  );
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const PROJ_SP = new Set(['wave', 'bomb', 'banana', 'clock', 'quake', 'ring', 'cosmos']);
const NOINP = {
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

export {
  ATK,
  CHAIN,
  CHAOS_COST,
  COMBOS,
  GRAV,
  IMPACT_COST,
  JUMPV,
  NOINP,
  PROJ_SP,
  REPEATS,
  SPCANCEL,
  comboOf,
  overlap,
};
