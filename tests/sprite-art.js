// Animation integration: distinct authored phases, release timing, valid pivots and effect frames.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ATLAS_ANIMATIONS } from '../src/game/data/atlas-animations.js';
import { PROJECTILE_ART } from '../src/game/data/projectile-art.js';
import { T, createCanvas } from './harness.js';
import { drawProjectileArt } from '../src/game/sprites/projectile-art.js';
import { HD, drawHD } from '../src/game/sprites/hd.js';
import { MOVE_POSES } from '../src/game/data/move-frames.js';
import { hasMove } from '../src/game/sprites/moves-art.js';
import { BRIBRI } from '../src/game/characters/fighters/bribri.js';
import { MEGA_BOSS } from '../src/game/characters/fighters/saturnita-mega.js';

const hash = (canvas) =>
  crypto
    .createHash('sha256')
    .update(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data)
    .digest('hex');
const roster = [...T.CH, T.BOSS];
assert.equal(Object.keys(ATLAS_ANIMATIONS).length, roster.length);
for (const ch of roster) {
  const atlas = HD[ch.id];
  assert.ok(atlas.crouchScale > 1, ch.id + ': compensate undersized authored crouch');
  assert.ok(
    atlas.heights[atlas.animation.crouch] * atlas.crouchScale <=
      atlas.heights[atlas.animation.idle] * 0.9 + 1,
    ch.id + ': crouching remains lower than standing',
  );
  const walk = [0, 2, 4, 6].map((f) => hash(T.sprite(ch, 'walk', f, 0, false, '')));
  assert.equal(new Set(walk).size, 4, ch.id + ': walk phases must be different');
  for (const pose of ['punch', 'kick']) {
    const phases = [0.5, 1, 0.25].map((a) => hash(T.sprite(ch, pose, 0, a, false, '')));
    assert.equal(new Set(phases).size, 3, ch.id + ': ' + pose + ' phases');
  }
  assert.notEqual(
    hash(T.sprite(ch, 'crouch', 0, 0, false, '')),
    hash(T.sprite(ch, 'idle', 0, 0, false, '')),
    ch.id + ': authored crouch',
  );
  const fighter = new T.Fighter(ch, 0, false);
  for (const key of ['p', 'k', 'cp', 'ck', 'jp', 'jk']) {
    assert.ok(T.profile(ch)[key], ch.id + ': measured attack ' + key);
  }
  const standing = fighter.hurt();
  fighter.st = 'crouch';
  const crouching = fighter.hurt();
  assert.ok(standing.h > 20 && standing.h < 100, ch.id + ': standing hurtbox');
  assert.ok(crouching.h < standing.h, ch.id + ': crouch lowers hurtbox');
  fighter.st = 'special';
  fighter.spec = { type: ch.sp, t: 0 };
  assert.equal(fighter.poseInfo(0).a, 0.5);
  fighter.spec.t = 12;
  assert.equal(fighter.poseInfo(0).a, 1);
}
const canvas = createCanvas(128, 128),
  g = canvas.getContext('2d');
assert.equal(Object.keys(PROJECTILE_ART).length, 8);
for (const type of Object.keys(PROJECTILE_ART)) {
  const hashes = [0, 4, 8].map((t) => {
    g.clearRect(0, 0, 128, 128);
    assert.equal(drawProjectileArt(g, { type, t, dir: 1, w: 24 }, 64, 64, t), true);
    return hash(canvas);
  });
  assert.equal(new Set(hashes).size, 3, type + ': three effect phases');
}
assert.equal(drawProjectileArt(g, { type: 'missing', t: 0 }, 64, 64, 0), false);
console.log('ALL OK: 9 animated fighters, 8 animated projectile types');

// Pose workarounds may move/rotate/crop art, but must never squeeze body parts.
const rigidContext = {
  save() {},
  restore() {},
  translate() {},
  rotate() {},
  scale(x, y) {
    assert.equal(x, y, 'crouch correction preserves aspect ratio');
    assert.ok(x >= 1 && x <= 1.22, 'crouch correction never shrinks the character');
  },
  beginPath() {},
  rect() {},
  clip() {},
  drawImage(_image, _x, _y, sw, sh, _dx, _dy, dw, dh) {
    assert.equal(dw, sw, 'pose preserves source width');
    assert.equal(dh, sh, 'pose preserves source height');
  },
};
for (const ch of roster)
  for (const pose of ['idle', 'walk', 'crouch', 'cblock', 'cpunch', 'ckick', 'kick', 'jump', 'fall'])
    for (const phase of [0.5, 1, 0.25]) drawHD(rigidContext, ch, pose, 2, phase);
console.log('ALL OK: character poses never stretch or compress sprite pixels');

// Extra pose strips: every fighter has its own drawing for low, air and falling poses, on the floor and inside the cell.
const MOVES = [
  ['cpunch', 0, 1],
  ['ckick', 0, 1],
  ['jpunch', 0, 1],
  ['jkick', 0, 1],
  ['dive', 0, 1],
  ['spike', 0, 1],
  ['flip', 0, 1],
  ...[0, 1, 2, 3, 4].map((f) => ['fall', f, 0]),
  ['down', 0, 0],
];
assert.equal(MOVES.length, MOVE_POSES.length);
for (const ch of [...roster, BRIBRI, MEGA_BOSS]) {
  const drawn = new Set();
  for (const [pose, f, a] of MOVES) {
    const at = `${ch.id}: ${pose} ${f}`;
    assert.ok(hasMove(ch.id, pose, f, a), at + ' has a strip cell');
    const image = T.sprite(ch, pose, f, a, false, ''),
      { width: w, height: h } = image,
      { data } = image.getContext('2d').getImageData(0, 0, w, h);
    let area = 0,
      bottom = 0;
    for (let i = 3; i < data.length; i += 4)
      if (data[i] >= 128) {
        area++;
        bottom = Math.floor((i - 3) / 4 / w);
      }
    const floor = bottom - 199; // sheet pixels below the floor line
    assert.ok(area > 2500, at + ' is painted');
    assert.ok(floor <= 6, `${at} sinks ${floor} px into the floor`);
    if (['cpunch', 'ckick', 'down'].includes(pose)) assert.ok(floor >= -3, `${at} floats ${-floor} px`);
    drawn.add(hash(image));
  }
  assert.equal(drawn.size, MOVES.length, ch.id + ': no pose repeats another one');
  // single-drawing poses must not be cached once per animation frame
  assert.equal(T.sprite(ch, 'down', 1, 0, false, ''), T.sprite(ch, 'down', 0, 0, false, ''));
}
console.log(`ALL OK: ${MOVES.length} extra poses for ${roster.length + 2} fighters`);
