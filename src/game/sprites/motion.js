/*
 * Procedural motion on top of the drawn poses: anticipation, follow-through, leans and hit shake.
 * Only rigid moves and turns (the art is never stretched), and purely visual: hitboxes do not read it.
 */
import { FLOOR, REDUCED } from '../config.js';

const out = { x: 0, y: 0, rot: 0, pivot: 0 };
const easeOut = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;

/** Offset (x forward, y down), rotation (positive leans forward) and pivot height for fighter `f` in this frame. */
function motionOf(f, tick, hitstop) {
  out.x = out.y = out.rot = 0;
  out.pivot = 0;
  if (REDUCED || f.isCar) return out;
  const air = f.y < FLOOR - 1;
  if (air) out.pivot = f.ch.hurt.h * 0.5;
  const facing = f.vx * f.dir;
  switch (f.st) {
    case 'walk':
      out.rot = f.walkDir > 0 ? 0.03 : -0.03;
      break;
    case 'dash':
      out.rot = f.walkDir > 0 ? 0.16 * easeOut((13 - f.dashT) / 4) : -0.1;
      break;
    case 'jump':
      if (!f.atk) out.rot = Math.max(-0.12, Math.min(0.12, facing * 0.03 * (f.vy < 0 ? 1 : -1)));
      break;
    case 'attack': {
      const a = f.atk;
      if (!a || air) break;
      const { st, ac, rc } = a.d;
      if (a.t < st) {
        // wind-up: sink back, then snap forward on the first active frame
        const k = easeOut(a.t / Math.max(1, st - 1));
        out.x = -3 * k;
        out.rot = -0.05 * k;
      } else {
        const k = 1 - easeOut((a.t - st - ac) / Math.max(6, rc * 0.7));
        out.x = 4 * k;
        out.rot = (a.d.heavy ? 0.06 : 0.03) * k;
      }
      break;
    }
    case 'hitstun': {
      const k = Math.min(1, f.stunT / 14);
      out.rot = f.frozen > 0 ? 0 : -0.13 * k * k;
      out.x = f.frozen > 0 ? 0 : -2 * k;
      break;
    }
    case 'blockstun':
      out.x = -2 * Math.min(1, f.stunT / 8);
      out.rot = -0.04 * Math.min(1, f.stunT / 8);
      break;
  }
  // the one who was hit rattles while the blow freezes, the attacker holds still
  if (hitstop > 0 && f.shakeT > 0) out.x += (tick & 1 ? 1 : -1) * Math.min(2.5, 0.8 + hitstop * 0.22);
  return out;
}

export { motionOf };
