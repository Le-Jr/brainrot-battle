import { mk } from '../core/canvas.js';

/** Edge-aware Scale2x: smooth pixel-art diagonals without blurring their palette. */
export function scale2x(image) {
  const w = image.width,
    h = image.height,
    W = w * 2,
    source = mk(w, h),
    g = source.getContext('2d', { willReadFrequently: true }); // keeps the read-back off the GPU
  g.drawImage(image, 0, 0);
  const pixels = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer),
    out = mk(W, h * 2),
    target = out.getContext('2d'),
    result = target.createImageData(W, h * 2),
    dest = new Uint32Array(result.data.buffer);
  for (let y = 0; y < h; y++) {
    const row = y * w,
      above = y ? row - w : row,
      below = y < h - 1 ? row + w : row;
    for (let x = 0; x < w; x++) {
      const e = pixels[row + x],
        b = pixels[above + x],
        next = pixels[below + x],
        i = row * 4 + x * 2;
      if (b !== next) {
        const d = pixels[x ? row + x - 1 : row],
          f = pixels[x < w - 1 ? row + x + 1 : row + x];
        if (d !== f) {
          dest[i] = d === b ? d : e;
          dest[i + 1] = b === f ? f : e;
          dest[i + W] = d === next ? d : e;
          dest[i + W + 1] = next === f ? f : e;
          continue;
        }
      }
      if (e) dest[i] = dest[i + 1] = dest[i + W] = dest[i + W + 1] = e; // the rest is already transparent
    }
  }
  target.putImageData(result, 0, 0);
  return out;
}
