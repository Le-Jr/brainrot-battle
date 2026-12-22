/* Stage registry (built once at boot) and the 4-layer parallax renderer. */
import { W } from '../config.js';
import { ctx, cv, mk, snap } from '../core/canvas.js';
import { applyArt } from './art.js';
import { hBeach } from './beach.js';
import { hByd } from './byd.js';
import { hCafe } from './cafe.js';
import { hCielo } from './cielo.js';
import { hCyber } from './cyber.js';
import { hDesert } from './desert.js';
import { hJungle } from './jungle.js';
import { hPiantagione } from './piantagione.js';
import { hPiazza } from './piazza.js';
import { hSaturno } from './saturno.js';
import { hStrada } from './strada.js';
import { hTeatro } from './teatro.js';
import { hVillaggio } from './villaggio.js';

/** Stage builders in stage-id order (characters' home stage, story panels, bonus stages and the map use these ids). */
const BUILDERS = [
  hBeach,
  hPiazza,
  hJungle,
  hDesert,
  hCafe,
  hVillaggio,
  hCielo,
  hTeatro,
  hPiantagione,
  hSaturno,
  hStrada,
  hCyber,
  hByd,
];
/** The painted stages, indexed by stage id. Filled by buildNextStage()/buildStages() at boot. */
const STAGES = [];
/** Paint the next stage (one to two hundred ms each). Returns the loading progress from 0 to 1. */
function buildNextStage() {
  if (STAGES.length < BUILDERS.length) STAGES.push(applyArt(STAGES.length, BUILDERS[STAGES.length]()));
  return STAGES.length / BUILDERS.length;
}
/** Paint every remaining stage at once (tests and tools). */
function buildStages() {
  while (buildNextStage() < 1);
  return STAGES;
}
/*
 * Upscaling four full-screen layers was the most expensive part of a frame. The layers of the stage on screen are
 * resampled once to display resolution, without their empty rows, and then copied pixel by pixel.
 * Above MAX_BAKED the copies would take too much memory, so those screens keep the direct draw.
 */
const MAX_BAKED = 2560;
const LAYERS = ['sky', 'far', 'mid', 'floor'];
const NONE = { stage: null, width: 0, layers: {} };
let baked = NONE,
  shown = null,
  shownFor = 0;
/** First and last painted row of a layer, in source pixels. */
function paintedRows(img) {
  const c = mk(img.width, img.height),
    g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const painted = (y) => {
    for (let i = (y * c.width + 1) * 4 - 1, end = (y + 1) * c.width * 4; i < end; i += 4)
      if (d[i]) return true;
    return false;
  };
  let top = 0,
    bottom = c.height - 1;
  while (top < bottom && !painted(top)) top++;
  while (bottom > top && !painted(bottom)) bottom--;
  return [top, bottom + 1];
}
/** Resample the layers of `st` for the current canvas size (also called ahead of the fight by the VS screen). */
function bakeStage(st) {
  const width = cv.width;
  if (baked.stage === st && baked.width === width) return;
  baked = { stage: st, width, layers: {} };
  if (width <= 640 || width > MAX_BAKED) return;
  const s = (width / W) * (st.hd ? 0.5 : 1);
  for (const name of LAYERS) {
    const img = st[name];
    const [top, bottom] = paintedRows(img),
      y0 = Math.floor(top * s),
      c = mk(Math.round(img.width * s), Math.max(1, Math.ceil(bottom * s) - y0)),
      g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, -y0, c.width, Math.round(img.height * s));
    baked.layers[name] = { c, y: y0 };
  }
}
function drawLayer(st, name, x) {
  const img = st[name],
    b = baked.stage === st && baked.width === cv.width ? baked.layers[name] : null,
    px = W / cv.width;
  if (b) ctx.drawImage(b.c, x, b.y * px, b.c.width * px, b.c.height * px);
  else {
    const k = st.hd ? 0.5 : 1;
    ctx.drawImage(img, x, 0, img.width * k, img.height * k);
  }
}
function drawStage(st, cam, t) {
  // Menus and cutscenes flip through stages: only one that stays on screen is worth resampling.
  if (st !== shown) {
    shown = st;
    shownFor = 0;
  }
  if (++shownFor === 20 || (baked.stage === st && baked.width !== cv.width)) bakeStage(st);
  drawLayer(st, 'sky', 0);
  if (st.back) st.back(ctx, cam, t);
  drawLayer(st, 'far', -snap(cam * 0.3));
  if (st.farA) st.farA(ctx, cam, t);
  drawLayer(st, 'mid', -snap(cam * 0.6));
  if (st.midA) st.midA(ctx, cam, t);
  drawLayer(st, 'floor', -snap(cam));
}

export { BUILDERS, STAGES, bakeStage, buildNextStage, buildStages, drawStage };
