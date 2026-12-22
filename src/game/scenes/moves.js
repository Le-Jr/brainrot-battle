/* COMANDOS screen: basics, combat systems and one move-list page per fighter. */
import { AU } from '../audio/synth.js';
import { availableRoster } from '../characters/roster.js';
import { ctx, txt } from '../core/canvas.js';
import { CONFIRM, anyPressed, menuPad } from '../core/input.js';
import { go } from '../core/scene.js';
import { drawMoveList } from '../ui/movelist.js';
import { UI, fitLabel, screenBackdrop, screenFooter, screenHeader } from '../ui/theme.js';
import { Title } from './title.js';

const BASICS = [
  ['SOCO / CHUTE', 'J / K · 2P: B / N'],
  ['DIREÇÃO+GOLPE', '→ ← ↑ ↓ · CADA UMA É UM GOLPE'],
  ['NO AR', 'SOCO, CHUTE, ↑C, ↓S, ↓C'],
  ['DASH', '→→ OU ←← · DEPOIS SOCO / CHUTE'],
  ['UPPERCUT', '→ ↓ DIAGONAL + SOCO'],
  ['AGARRÃO', 'PERTO + → + CHUTE · ESCAPE IGUAL'],
  ['ESPECIAL', 'L · 2P: M · 6 DIREÇÕES'],
  ['EX · 50%', 'MEIA-LUA (→ OU ←) + ESPECIAL'],
  ['SUPER', 'ESPECIAL COM BARRA CHEIA'],
];
const SYSTEMS = [
  ['CORRENTE', 'S → S → C → FORTE → ESPECIAL'],
  ['IMPACTO', 'SOCO + CHUTE · 25% · ARMADURA'],
  ['CAOS CANCEL', 'ACERTOU? SOCO + CHUTE · 50%'],
  ['DEFESA', 'SEGURE ← · NA HORA H É PERFEITA'],
  ['CONTRA', 'ACERTE DURANTE O GOLPE DO RIVAL'],
  ['COMBO AÉREO', '↑S LANÇA · SOCO, ↑C, CHUTE'],
  ['PAREDE / CHÃO', 'O RIVAL QUICA · CONTINUE BATENDO'],
  ['LEVANTAR', 'APERTE UM BOTÃO AO CAIR'],
  ['TREINO', 'TAB MOSTRA AS HITBOXES'],
];

const Moves = {
  id: 'moves',
  enter() {
    this.t = 0;
    this.pg = 0;
  },
  pages() {
    return 2 + availableRoster().length;
  },
  update() {
    this.t++;
    const p = menuPad(),
      n = this.pages();
    if (p.pleft || p.pright) {
      this.pg = (this.pg + (p.pright ? 1 : n - 1)) % n;
      AU.sfx('blip');
    }
    if (anyPressed(['Escape', 'Backspace']) || anyPressed(CONFIRM)) go(Title);
  },
  draw() {
    screenBackdrop(this.t);
    screenHeader(['COMANDOS', 'SISTEMA'][this.pg] || 'GOLPES', this.pg + 1 + '/' + this.pages());
    if (this.pg > 1) drawMoveList(availableRoster()[this.pg - 2], 36, this.t);
    else
      (this.pg ? SYSTEMS : BASICS).forEach(([name, value], i) => {
        const y = 37 + i * 14;
        if (i % 2 === 0) {
          ctx.fillStyle = UI.panel;
          ctx.fillRect(10, y - 3, 300, 13);
        }
        txt(name, 16, y, 6, UI.gold, 'left', null);
        fitLabel(value, 104, y, 202, 6, UI.white);
      });
    screenFooter('←→ MUDAR PÁGINA', 'ENTER / ESC VOLTAR');
  },
};

export { BASICS, Moves, SYSTEMS };
