/**
 * Extra poses of every fighter (public/atlases/<id>-moves.png, built by tools/sprite_poses): low attacks, air
 * attacks, the fall in five stages and the fighter lying on its back. One 256x208 cell each, feet at (128, 199).
 */
import { MOVE_POSES } from '../data/move-frames.js';
import { mk } from '../core/canvas.js';
import { relight } from './compose.js';
import { OX, OY } from './primitives.js';

const CELL_W = 256,
  CELL_H = 208;
const STRIPS = {};
/** The finale sheets keep the names of their layers. */
const stripOf = (id) => STRIPS[id === 'saturnita-mega' ? 'boss' : id];

const CONTACT = {
  cpunch: 'low-punch',
  ckick: 'sweep',
  jpunch: 'air-punch',
  jkick: 'air-kick',
  dive: 'dive',
  spike: 'spike',
  flip: 'flip',
};
/** Cell of the strip for a pose, or -1 when the fighter's main atlas has to draw it. */
function cellOf(pose, frame, attack) {
  if (pose === 'fall') return MOVE_POSES.indexOf('fall-' + Math.max(0, Math.min(4, frame)));
  if (pose === 'down') return MOVE_POSES.indexOf('down-back');
  return attack === 1 && CONTACT[pose] ? MOVE_POSES.indexOf(CONTACT[pose]) : -1;
}
const hasMove = (id, pose, frame, attack) => !!stripOf(id) && cellOf(pose, frame, attack) >= 0;

/** Paint the pose with the feet on the sprite's floor line. `drop` matches sheets whose pivot row sits lower. */
function drawMove(g, id, pose, frame, attack, drop = 0) {
  const cell = mk(CELL_W, CELL_H);
  cell
    .getContext('2d', { willReadFrequently: true })
    .drawImage(stripOf(id), cellOf(pose, frame, attack) * CELL_W, 0, CELL_W, CELL_H, 0, 0, CELL_W, CELL_H);
  g.drawImage(relight(cell), OX * 2 - 128, OY * 2 - 200 + drop);
}

/** Load the strips. A missing one leaves its fighter on the poses improvised from the main atlas. */
function loadMoves(base, ids) {
  return Promise.all(
    ids.map(
      (id) =>
        new Promise((res) => {
          const im = new Image();
          im.onload = () => {
            STRIPS[id] = im;
            res();
          };
          im.onerror = () => res();
          im.src = `${base}/${id}-moves.png`;
        }),
    ),
  );
}

export { drawMove, hasMove, loadMoves };
