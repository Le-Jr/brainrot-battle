/* Load-time art pass for the fighter sheets: light from above. */
import { mk } from '../core/canvas.js';

const SOLID = 128;

function pixelsOf(image, x = 0, y = 0, w = image.width, h = image.height) {
  const c = mk(w, h),
    g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, x, y, w, h, 0, 0, w, h);
  return g.getImageData(0, 0, w, h);
}

/**
 * Copy of a sheet lit from above: a warm rim just under the outline of every top edge and slightly darker feet,
 * so the characters sit in the scene instead of looking pasted on it. Shapes and outlines are untouched.
 */
function relight(image, cellHeight = image.height) {
  const data = pixelsOf(image),
    { width: w, height: h, data: d } = data,
    solid = (x, y) => y >= 0 && d[(y * w + x) * 4 + 3] >= SOLID;
  const gain = new Int8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!solid(x, y) || !solid(x, y - 1)) continue; // transparent, or the outline itself
      if (!solid(x, y - 2)) gain[y * w + x] = 40;
      else if (!solid(x, y - 3)) gain[y * w + x] = 18;
    }
  for (let y = 0; y < h; y++) {
    // cells are 208 px tall with the feet about 8 px above the bottom
    const fromFloor = cellHeight - 8 - (y % cellHeight),
      shadow = fromFloor < 26 ? 0.84 + (0.16 * Math.max(0, fromFloor)) / 26 : 1;
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        o = i * 4,
        k = gain[i];
      if (!d[o + 3]) continue;
      d[o] = Math.min(255, d[o] * shadow + k);
      d[o + 1] = Math.min(255, d[o + 1] * shadow + k * 0.85);
      d[o + 2] = Math.min(255, d[o + 2] * shadow + k * 0.55);
    }
  }
  const out = mk(w, h);
  out.getContext('2d').putImageData(data, 0, 0);
  return out;
}

export { relight };
