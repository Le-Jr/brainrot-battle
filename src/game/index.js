import { UNLOCKS } from './progression/unlocks.js';
import { isLocalHost } from './dev/local.js';
/* Engine entry point. The React shell calls createGame() once the <canvas> is mounted. */
import { AU } from './audio/synth.js';
import { VO } from './audio/voice.js';
import { FONT, setFont } from './config.js';
import { clearLayers, ctx, initCanvas, watchCanvasResolution } from './core/canvas.js';
import { attachKeyboard, pressVirtual, pressedQ, releaseVirtual } from './core/input.js';
import { go, scene, startLoop, stopLoop } from './core/scene.js';
import { on } from './events.js';
import { XP } from './progression/xp.js';
import { Intro } from './scenes/intro.js';
import { Title } from './scenes/title.js';
import { loadHD } from './sprites/hd.js';
import { loadProjectileArt } from './sprites/projectile-art.js';
import { loadBonusArt } from './sprites/bonus-art.js';
import { artImage, loadStageArt } from './stages/art.js';
import { useMapArt } from './world/map.js';
import { buildStages } from './stages/index.js';
import { loadAudioSettings } from './audio/settings.js';
import { buildLogo } from './ui/logo.js';
import { loadTupinicodeArt } from './ui/tupinicode.js';

let booting = null;
/**
 * One-time boot: web font, atlases, saved XP, narrator voices and the logo.
 * With the intro, the Tupinicode loading screen is up right away and paints the 13 stages one per frame;
 * without it (tests, tools) the stages are painted at once and the game starts on the title screen.
 */
function boot(assetBase, intro, stageBase) {
  if (booting) return booting;
  loadAudioSettings();
  if (intro) go(Intro);
  const fontReady =
    document.fonts && document.fonts.load
      ? Promise.race([document.fonts.load('8px ' + FONT), new Promise((r) => setTimeout(r, 2500))])
      : Promise.resolve();
  booting = Promise.all([
    // text painted before the web font arrived must not stay in the raster cache
    fontReady.then(clearLayers, clearLayers),
    loadTupinicodeArt(),
    loadHD(assetBase),
    loadProjectileArt(assetBase),
    loadBonusArt(assetBase),
    loadStageArt(stageBase),
  ]).then(() => {
    const map = artImage('map', 'map');
    if (map) useMapArt(map);
    XP.load();
    UNLOCKS.load();
    VO.init();
    buildLogo();
    if (intro) Intro.assetsReady = true;
    else {
      buildStages();
      go(Title);
    }
  });
  return booting;
}

/**
 * Bind the engine to a display-resolution canvas and start it.
 * Returns a handle right away; `ready` resolves when the font and atlases are loaded (and, without the intro,
 * once the title screen is up).
 * The engine is a singleton: calling destroy() and createGame() again (React StrictMode, remounts) resumes the same run.
 */
function createGame({
  canvas,
  fontFamily,
  assetBase = '/atlases',
  stageBase = '/stages',
  autoStart = true,
  keyboardTarget = window,
  intro = true,
}) {
  initCanvas(canvas);
  const detachResolution = watchCanvasResolution(canvas);
  if (fontFamily) setFont(fontFamily);
  ctx.fillStyle = '#0c0814';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const detachKeyboard = keyboardTarget ? attachKeyboard(keyboardTarget) : () => {};
  const onPointer = () => {
    AU.init();
    if (canvas.focus) canvas.focus();
    if (scene && scene.tapStart) pressedQ.add('T_start');
  };
  if (canvas.addEventListener) canvas.addEventListener('pointerdown', onPointer);
  let alive = true;
  let inspector = null;
  const ready = boot(assetBase, intro, stageBase).then(async () => {
    if (alive && isLocalHost(globalThis.location?.hostname)) {
      const { installLocalInspector } = await import('./dev/inspector.js');
      if (alive)
        inspector = installLocalInspector({ hostname: globalThis.location.hostname, target: keyboardTarget });
    }
    if (alive && autoStart) startLoop();
  });
  // the intro animates its own loading screen, so the loop starts before the assets arrive
  if (intro && autoStart) startLoop();
  return {
    ready,
    destroy() {
      alive = false;
      stopLoop();
      detachKeyboard();
      detachResolution();
      inspector?.destroy();
      if (canvas.removeEventListener) canvas.removeEventListener('pointerdown', onPointer);
      VO.stop();
    },
    setMusic(enabled) {
      AU.music = enabled;
      AU.init();
      AU.applyLevels();
    },
    setNarrator(enabled) {
      VO.on = enabled;
      if (!enabled) VO.stop();
    },
    openTests() {
      AU.init();
      inspector?.toggle();
    },
    get localTestsAvailable() {
      return !!inspector;
    },
    pressButton: pressVirtual,
    releaseButton: releaseVirtual,
    on,
  };
}

export { createGame };
