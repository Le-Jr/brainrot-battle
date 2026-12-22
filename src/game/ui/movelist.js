/* Move list of one fighter: six specials, the two signature strings and what the gauge pays for. Built from the same
   tables the fight uses, so it can never disagree with the game. */
import { COMBOS } from '../combat/constants.js';
import { moveOf } from '../combat/moves.js';
import { ctx, txt } from '../core/canvas.js';
import { UI, fitLabel, panel } from './theme.js';
import { headShot } from './portrait.js';

const SPECIALS = [
  ['forward', 'E'],
  ['rush', '→E'],
  ['back', '←E'],
  ['up', '↑E'],
  ['down', '↓E'],
  ['air', 'AR E'],
];
const STEP = {
  p: 'S',
  hp: '→S',
  bp: '←S',
  cp: '↓S',
  k: 'C',
  fk: '→C',
  bk: '←C',
  ck: '↓C',
  up: '↑S',
  uk: '↑C',
};
const HINT = {
  strike: 'ATAQUE',
  shot: 'PROJÉTIL',
  counter: 'CONTRA-ATAQUE',
  grab: 'AGARRÃO',
  rewind: 'REBOBINA',
};
const BEHAVIOR = { mine: 'ARMADILHA', trap: 'ARMADILHA', erupt: 'ARMADILHA', return: 'VAI E VOLTA' };

/** What a special does, in one word. */
function kindOf(ch, variant) {
  const m = moveOf(ch, variant);
  if (!m) return 'CLÁSSICO';
  if (variant === 'up') return 'ANTIAÉREO';
  if (variant === 'down' && m.kind === 'strike') return 'BAIXO';
  return BEHAVIOR[m.shots?.find((s) => s.beh)?.beh] || HINT[m.kind];
}

/** Draw the list from `y` down; it takes 124 logical pixels. */
function drawMoveList(ch, y, t = 0) {
  panel(12, y, 26, 26, ch.col);
  headShot(ch, 13, y + 1, 24, { t });
  fitLabel([ch.name].flat().join(' '), 46, y + 3, 262, 8, UI.white);
  txt('S SOCO · C CHUTE · E ESPECIAL', 46, y + 17, 6, UI.muted, 'left', null);
  SPECIALS.forEach(([variant, keys], i) => {
    const ry = y + 32 + i * 11;
    if (i % 2 === 0) {
      ctx.fillStyle = UI.panel;
      ctx.fillRect(10, ry - 2, 300, 11);
    }
    txt(keys, 16, ry, 6, UI.gold, 'left', null);
    fitLabel(moveOf(ch, variant)?.name || ch.spName, 64, ry, 156, 6, UI.white);
    txt(kindOf(ch, variant), 304, ry, 6, UI.p2, 'right', null);
  });
  (COMBOS[ch.id] || []).forEach(({ seq, name }, i) => {
    const ry = y + 102 + i * 11;
    txt(seq.map((s) => STEP[s]).join(' · '), 16, ry, 6, '#ff9a5a', 'left', null);
    fitLabel(name, 116, ry, 188, 6, UI.white);
  });
}

export { STEP, drawMoveList };
