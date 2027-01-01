import type { Texture } from 'three';
import { touch } from '../jet/touch';
import type { Flight } from '../sim/flight';
import { groundHeight, inGorge, landEnds } from '../sim/terrain-height';
import { WIDE } from '../world/sky';

/**
 * The ground on the moving maps: the valley seen from a satellite, shaded by its hills. The F/A-18's map (TAMMAC) has satellite pictures among its
 * modes, and it tints what stands higher than the jet in one colour and what lies just below it in another (apps.dtic.mil ADA507727, red and yellow
 * in its example). That the other jets' maps look the same, and how dark the picture is, is by judgement.
 */
export const photos: { mid?: Texture; far?: Texture } = {};

const CELLS = 200, PIXELS = 512;
interface Sheet { span: number; canvas: HTMLCanvasElement; heights: Float32Array; tint: HTMLCanvasElement; made: unknown; gorge: boolean; tinted: number }
const sheets = new Map<number, Sheet>();

const blank = (n: number) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };

function sheet(span: number, photo: Texture | undefined, gorge: boolean): Sheet {
  const old = sheets.get(span), image = photo?.image as HTMLImageElement | undefined;
  // The small copy of the photograph comes first, the real one takes its place.
  if (old && old.made === image && old.gorge === gorge) return old;
  const canvas = old?.canvas ?? blank(PIXELS), g = canvas.getContext('2d')!, heights = old?.heights ?? new Float32Array(CELLS * CELLS), hills = blank(CELLS), hg = hills.getContext('2d')!, img = hg.createImageData(CELLS, CELLS);
  for (let j = 0, k = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++, k++) {
    const x = ((i + 0.5) / CELLS - 0.5) * span, z = ((j + 0.5) / CELLS - 0.5) * span;
    // Past the measured land the map goes plain.
    const known = Math.min(1, Math.max(0, (landEnds() - Math.max(Math.abs(x), Math.abs(z))) / 9000)), h = heights[k] = groundHeight(x, z) * known;
    const light = 150 * (1 + Math.max(-0.55, Math.min(0.7, (groundHeight(x - 150, z) * known - h) / 150 * 1.6)));
    img.data[k * 4] = light; img.data[k * 4 + 1] = light * 1.04; img.data[k * 4 + 2] = light; img.data[k * 4 + 3] = 255;
  }
  hg.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'source-over'; g.imageSmoothingQuality = 'high';
  if (image) g.drawImage(image, 0, 0, PIXELS, PIXELS); else { g.fillStyle = '#5a7a52'; g.fillRect(0, 0, PIXELS, PIXELS); }
  g.globalCompositeOperation = 'multiply'; g.drawImage(hills, 0, 0, PIXELS, PIXELS);
  const made: Sheet = { span, canvas, heights, tint: old?.tint ?? blank(CELLS), made: image, gorge, tinted: -1e9 };
  sheets.set(span, made);
  return made;
}

/** 2 where the ground stands higher than the jet, 1 where it is less than the clearance below it, else 0 */
export const above = (ground: number, jet: number, clear: number) => (ground > jet ? 2 : ground > jet - clear ? 1 : 0);
/** Low over a plain everything would be yellow: there the clearance is smaller than the height over the ground. */
export const clearance = (overGround: number) => Math.min(150, overGround * 0.6);

function tint(s: Sheet, f: Flight) {
  const now = performance.now();
  if (now - s.tinted < 700) return;
  s.tinted = now;
  const g = s.tint.getContext('2d')!, img = g.createImageData(CELLS, CELLS), clear = clearance(f.heightAboveGround);
  for (let k = 0; k < s.heights.length; k++) {
    const a = above(s.heights[k], f.pos.y, clear); if (!a) continue;
    img.data[k * 4] = a === 2 ? 215 : 230; img.data[k * 4 + 1] = a === 2 ? 40 : 190; img.data[k * 4 + 2] = 25; img.data[k * 4 + 3] = a === 2 ? 95 : 80;
  }
  g.putImageData(img, 0, 0);
}

/** Draws the ground into a context that counts in metres, north up, with the runway in the middle. */
export function ground(g: CanvasRenderingContext2D, f: Flight, seen: number) {
  const mid = 49_152, wide = touch.range > 8 || Math.max(Math.abs(f.pos.x), Math.abs(f.pos.z)) + seen > mid / 2;
  const gorge = inGorge(f.pos.x, f.pos.z), s = wide ? sheet(WIDE, photos.far, gorge) : sheet(mid, photos.mid, gorge), at = -s.span / 2;
  g.drawImage(s.canvas, at, at, s.span, s.span);
  // On final the hills round the valley are no news. That it goes out with the gear is by judgement.
  if (f.onGround || f.controls.gearDown) return;
  tint(s, f); g.drawImage(s.tint, at, at, s.span, s.span);
}
