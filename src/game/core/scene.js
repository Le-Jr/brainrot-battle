/* Scene manager (go/step) and the fixed-timestep render loop. */
import { VO } from '../audio/voice.js';
import { cv, prepareFrame, quality, setQuality } from './canvas.js';
import { pressedQ } from './input.js';

let inspector = null;
function setInspector(value) {
  inspector = value;
}
function drawScene() {
  scene.draw();
  inspector?.draw(scene);
}

let scene = null,
  tick = 0;
function go(s) {
  VO.stop();
  scene = s;
  if (s.enter) s.enter();
}
function step() {
  tick++;
  if (inspector?.beforeStep(scene)) {
    pressedQ.clear();
    return;
  }
  scene.update();
  pressedQ.clear();
}

/*
 * Fixed 60 Hz logic step with an accumulator (max 4 catch-up steps); rendering on requestAnimationFrame.
 * On ~60 Hz screens each refresh runs exactly one step (timer jitter no longer skips or doubles a frame);
 * on faster screens `blend` tells the scenes how far between the last two steps this frame falls.
 */
const STEP = 1000 / 60;
let acc = 0,
  last = 0,
  raf = 0,
  refresh = STEP,
  blend = 1;

/* Frame-time governor: when the device cannot keep up, lower the backbuffer density instead of the frame rate. */
const LEVELS = [1, 0.75, 0.5];
const governor = { sum: 0, n: 0, before: 0, locked: false };
/** `dt` is the unclamped frame time. Hitches and loading scenes say nothing about the drawing speed. */
function govern(dt) {
  if (governor.locked || dt >= 100 || scene?.loading) return;
  governor.sum += dt;
  if (++governor.n < 90) return;
  const avg = governor.sum / governor.n;
  governor.sum = governor.n = 0;
  const level = LEVELS.indexOf(quality);
  if (governor.before && avg > governor.before * 0.9) {
    // Fewer pixels did not help (a 30 Hz screen, a busy CPU): give the sharp image back and stop trying.
    setQuality(LEVELS[Math.max(0, level - 1)]);
    governor.locked = true;
  } else if (avg > 21 && level < LEVELS.length - 1 && cv.width > 640) {
    governor.before = avg;
    setQuality(LEVELS[level + 1]);
  } else governor.before = 0;
}

function frame(now) {
  const elapsed = Math.max(0, now - last),
    dt = Math.min(100, elapsed);
  last = now;
  refresh += (Math.min(50, dt) - refresh) * 0.05;
  acc += Math.abs(dt - STEP) < 3 ? STEP : dt;
  let n = 0;
  // The epsilon keeps float rounding from postponing a due step to the next refresh.
  while (acc >= STEP - 0.01 && n < 4) {
    step();
    acc = Math.max(0, acc - STEP);
    n++;
  }
  if (n === 4) acc = 0;
  blend = refresh < 13 ? Math.min(1, acc / STEP) : 1;
  govern(elapsed);
  prepareFrame();
  try {
    drawScene();
  } catch (e) {
    console.error(e);
  }
  raf = requestAnimationFrame(frame);
}
function startLoop() {
  if (raf) return;
  acc = 0;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
function stopLoop() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}

export { blend, drawScene, go, govern, scene, setInspector, startLoop, step, stopLoop, tick };
