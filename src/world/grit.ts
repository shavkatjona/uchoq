import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { SUN_DIR } from './air';

let made: DataTexture | undefined;

/**
 * The stones in asphalt and concrete, too small for any photograph we have: 512 dots that repeat without a seam.
 * r: how light each stone is, g: its side towards or away from the sun, b: the tar between them. Grey means no change.
 */
export function grit() {
  if (made) return made;
  const n = 512, cell = 4, m = n / cell, data = new Uint8Array(n * n * 4);
  let seed = 77;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const px = new Float32Array(m * m), py = new Float32Array(m * m), size = new Float32Array(m * m), tone = new Float32Array(m * m);
  for (let i = 0; i < m * m; i++) { px[i] = 0.1 + 0.8 * rnd(); py[i] = 0.1 + 0.8 * rnd(); size[i] = 0.7 + 0.5 * rnd(); tone[i] = rnd() + rnd() + (rnd() < 0.04 ? 1.4 : 0); }
  const flat = Math.hypot(SUN_DIR.x, SUN_DIR.z), sx = SUN_DIR.x / flat, sz = SUN_DIR.z / flat;
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
    const u = (x + 0.5) / cell, v = (y + 0.5) / cell, cu = Math.floor(u), cv = Math.floor(v);
    let best = 9, second = 9, at = 0, dx = 0, dy = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = ((cv + j + m) % m) * m + (cu + i + m) % m, ex = u - (cu + i + px[k]), ey = v - (cv + j + py[k]), d = Math.sqrt(ex * ex + ey * ey) / size[k];
      if (d < best) { second = best; best = d; at = k; dx = ex; dy = ey; } else if (d < second) second = d;
    }
    const gap = Math.min(Math.max((second - best) * 3.2, 0), 1);
    data[o] = Math.min(255, 128 + (tone[at] - 1.03) * 74);
    data[o + 1] = Math.min(255, Math.max(0, 128 + (dx * sx + dy * sz) * 150));
    data[o + 2] = 40 + 215 * gap;
    data[o + 3] = 255;
  }
  const t = made = new DataTexture(data, n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
