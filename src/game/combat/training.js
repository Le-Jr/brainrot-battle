import { UI, panel } from '../ui/theme.js';
/* Training mode: dummy opponent, infinite health, combo damage readout. */
import { W } from '../config.js';
import { txt } from '../core/canvas.js';
import { XP } from '../progression/xp.js';
import { NOINP } from './constants.js';
import { Fight } from './fight.js';

class Training extends Fight {
  constructor(ch, opp) {
    super(ch, opp, Math.floor(Math.random() * 11), { dummy: true, lv: [XP.lvl(ch.id), 1], quiet: true });
    this.idleT = 0;
    this.show = 0;
    this.log = [];
  }
  update() {
    this.tickFx();
    if (this.frozen()) return;
    if (this.phase === 'intro') {
      this.phase = 'fight';
    }
    const d = this.f[1];
    if (d.st === 'ko') {
      d.st = 'down';
      d.isKO = false;
    }
    this.core([this.input(0), NOINP]);
    if (d.hp < 1) d.hp = 1;
    const busy = ['hitstun', 'down', 'blockstun'].includes(d.st);
    if (busy) this.idleT = 0;
    else if (++this.idleT === 50) {
      if (this.lastDmg) {
        this.show = { dmg: this.lastDmg, t: 150 };
      }
      this.lastDmg = 0;
      for (const f of this.f) {
        f.hp = 100;
        f.dhp = 100;
      }
    }
    this.f[0].meter = Math.min(100, this.f[0].meter + 0.15);
    if (this.show && this.show.t > 0) this.show.t--;
  }
  onKO() {}
  input(i) {
    const inp = super.input(i);
    if (i === 0) this.record(inp);
    return inp;
  }
  /** Keep the last buttons, each with the direction held when it was pressed. */
  record(inp) {
    const btn = (inp.pp ? 'S' : '') + (inp.pk ? 'C' : '') + (inp.ps ? 'E' : '');
    if (!btn) return;
    const f = this.f[0],
      fwd = f.dir > 0 ? inp.right : inp.left,
      back = f.dir > 0 ? inp.left : inp.right;
    this.log.unshift((inp.down ? '↓' : inp.up ? '↑' : fwd ? '→' : back ? '←' : '') + btn);
    this.log.length = Math.min(this.log.length, 8);
  }
  drawBanner() {
    const y = 54,
      best = this.show && this.show.t > 0;
    panel(W / 2 - 68, y, 136, 34, UI.line, 'rgba(5,8,18,.88)');
    txt(best ? 'DANO: ' + this.show.dmg : 'TREINO', W / 2, y + 5, 6, best ? UI.gold : UI.p2, 'center', null);
    txt(
      this.log.length ? [...this.log].reverse().join(' ').slice(-19) : 'PRATIQUE COMBOS',
      W / 2,
      y + 15,
      6,
      UI.white,
      'center',
      null,
    );
    txt('ESC GOLPES · TAB BOX', W / 2, y + 25, 6, UI.muted, 'center', null);
  }
}

export { Training };
