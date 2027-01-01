import { put, say } from '../words';
import { Vector3 } from 'three';
import type { Tape } from '../film';
import { RUNWAY, groundHeight } from '../sim/terrain-height';
import { inTelegram } from '../telegram';

/** What the picture says besides the way itself */
export interface Told { title: string; jet: string; score: string; facts: [string, string][] }

export const W = 1080, H = 1350;
const MAP = { y: 190, h: 730 }, SIDE = { y: 960, h: 150 }, FACE = '"Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif';
/** Colour of the way by height above the ground: hot when low, cool when high */
const HEAT: [number, [number, number, number]][] = [[0, [255, 92, 52]], [120, [255, 181, 61]], [500, [122, 224, 160]], [1500, [92, 178, 255]], [4000, [214, 226, 255]]];
export function heat(h: number) {
  let i = 0; while (i < HEAT.length - 2 && h > HEAT[i + 1][0]) i++;
  const [a, p] = HEAT[i], [b, q] = HEAT[i + 1], k = Math.max(0, Math.min(1, (h - a) / (b - a)));
  return `rgb(${p.map((n, j) => Math.round(n + (q[j] - n) * k)).join(',')})`;
}

export interface Way { x: number; y: number; z: number; ground: number; speed: number; far: number }
/** The way that was flown, in at most so many places, and the numbers people ask for */
export function wayOf(r: Tape, most = 700): Way[] {
  const n = Math.min(most, r.count), p = new Vector3(), v = new Vector3(), out: Way[] = [];
  let far = 0;
  for (let i = 0; i < n; i++) {
    r.at(r.from + (r.to - r.from) * i / Math.max(1, n - 1), p, v);
    const last = out[i - 1]; if (last) far += Math.hypot(p.x - last.x, p.z - last.z);
    out.push({ x: p.x, y: p.y, z: p.z, ground: groundHeight(p.x, p.z), speed: v.length(), far });
  }
  return out;
}

/** The land from above with light from the north-west, the way on it, its height from the side, and the results */
export function drawTrack(canvas: HTMLCanvasElement, way: Way[], told: Told) {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!, fill = (c: string) => { g.fillStyle = c; }, font = (size: number, weight = 700) => { g.font = `${weight} ${size}px ${FACE}`; };
  fill('#0f161c'); g.fillRect(0, 0, W, H);
  // The map: north is up. At least four kilometres wide, with room round the way.
  const xs = way.map((p) => p.x), zs = way.map((p) => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const scale = Math.min(W / Math.max(4000, (x1 - x0) * 1.28), MAP.h / Math.max(2800, (z1 - z0) * 1.24)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const X = (x: number) => W / 2 + (x - cx) * scale, Z = (z: number) => MAP.y + MAP.h / 2 + (z - cz) * scale;
  const step = 4, nx = W / step, nz = Math.ceil(MAP.h / step), high = new Float32Array((nx + 1) * (nz + 1));
  let low = Infinity, top = -Infinity;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const h = groundHeight(cx + (i * step - W / 2) / scale, cz + (j * step - MAP.h / 2) / scale); high[j * (nx + 1) + i] = h; low = Math.min(low, h); top = Math.max(top, h); }
  const land = document.createElement('canvas'); land.width = nx; land.height = nz;
  const lg = land.getContext('2d')!, image = lg.createImageData(nx, nz), metres = step / scale;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const at = j * (nx + 1) + i, h = high[at], dx = (high[at + 1] - h) / metres, dz = (high[at + nx + 1] - h) / metres;
    // Gentle country gets its hills drawn a little steeper, or it would look flat.
    const steep = 2.6, light = Math.max(0.25, Math.min(1.5, (1 + (dx + dz) * steep * 0.6) / Math.hypot(1, dx * steep, dz * steep))), k = Math.min(1, (h - low) / Math.max(400, top - low)), o = (j * nx + i) * 4;
    image.data[o] = (62 + 88 * k) * light; image.data[o + 1] = (74 + 66 * k) * light; image.data[o + 2] = (58 + 62 * k) * light; image.data[o + 3] = 255;
  }
  lg.putImageData(image, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(land, 0, MAP.y, W, MAP.h);
  g.save(); g.beginPath(); g.rect(0, MAP.y, W, MAP.h); g.clip();
  const wide = Math.max(7, RUNWAY.halfWidth * 2 * scale), long = RUNWAY.halfLength * 2 * scale;
  fill('#20262a'); g.fillRect(X(0) - wide / 2, Z(-RUNWAY.halfLength), wide, long);
  g.strokeStyle = '#f4f1e8'; g.lineWidth = 2; g.strokeRect(X(0) - wide / 2, Z(-RUNWAY.halfLength), wide, long);
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = '#0a0f13cc'; g.lineWidth = 17; g.beginPath(); way.forEach((p, i) => { if (i) g.lineTo(X(p.x), Z(p.z)); else g.moveTo(X(p.x), Z(p.z)); }); g.stroke();
  g.lineWidth = 9;
  for (let i = 1; i < way.length; i++) { const a = way[i - 1], b = way[i]; g.strokeStyle = heat(b.y - b.ground); g.beginPath(); g.moveTo(X(a.x), Z(a.z)); g.lineTo(X(b.x), Z(b.z)); g.stroke(); }
  // Where it began, and the jet itself where it ended
  const a = way[0], b = way[way.length - 1], before = way[Math.max(0, way.length - 9)];
  g.lineWidth = 5; g.strokeStyle = '#fff'; fill('#0f161c'); g.beginPath(); g.arc(X(a.x), Z(a.z), 13, 0, 7); g.fill(); g.stroke();
  const turn = Math.hypot(b.x - before.x, b.z - before.z) > 1 ? Math.atan2(b.x - before.x, before.z - b.z) : 0;
  g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(turn); fill('#fff'); g.strokeStyle = '#0a0f13'; g.lineWidth = 3;
  g.beginPath(); for (const [x, y] of [[0, -30], [6, -10], [25, 10], [25, 16], [8, 12], [12, 26], [0, 22], [-12, 26], [-8, 12], [-25, 16], [-25, 10], [-6, -10]]) g.lineTo(x, y); g.closePath(); g.fill(); g.stroke(); g.restore();
  // A scale of a round number of metres
  const unit = [500, 1000, 2000, 5000, 10000, 20000].find((n) => n * scale > 110) ?? 20000;
  g.shadowColor = '#000c'; g.shadowBlur = 8; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(40, MAP.y + MAP.h - 34); g.lineTo(40 + unit * scale, MAP.y + MAP.h - 34); g.stroke();
  fill('#fff'); font(26, 600); g.textAlign = 'left'; g.fillText(unit < 1000 ? `${unit} m` : `${unit / 1000} km`, 40, MAP.y + MAP.h - 48);
  g.restore();
  // From the side: the ground, and above it the way
  const all = Math.max(1, b.far), roof = Math.max(...way.map((p) => p.y)), base = Math.min(...way.map((p) => p.ground)), tall = Math.max(120, roof - base) * 1.08;
  const SX = (far: number) => 48 + far / all * (W - 96), SY = (y: number) => SIDE.y + SIDE.h - (y - base) / tall * SIDE.h;
  fill('#3b4a3f'); g.beginPath(); g.moveTo(SX(0), SIDE.y + SIDE.h + 8); for (const p of way) g.lineTo(SX(p.far), SY(p.ground)); g.lineTo(SX(all), SIDE.y + SIDE.h + 8); g.closePath(); g.fill();
  g.lineWidth = 6; g.lineCap = 'round';
  for (let i = 1; i < way.length; i++) { const p = way[i - 1], q = way[i]; g.strokeStyle = heat(q.y - q.ground); g.beginPath(); g.moveTo(SX(p.far), SY(p.y)); g.lineTo(SX(q.far), SY(q.y)); g.stroke(); }
  // Words
  g.textAlign = 'left'; fill('#fff'); font(76); g.fillText(say(told.title), 48, 98);
  fill('#c9d3da'); font(34, 500); g.fillText(told.jet, 48, 148);
  if (told.score) { g.textAlign = 'right'; fill('#ffc561'); font(84); g.fillText(say(told.score), W - 48, 116); }
  const each = (W - 96) / Math.max(1, told.facts.length);
  told.facts.forEach(([name, value], i) => { g.textAlign = 'left'; fill('#c9d3da'); font(28, 500); g.fillText(say(name), 48 + each * i, 1184); fill('#fff'); font(41); g.fillText(value, 48 + each * i, 1234); });
  fill('#ffffff24'); g.fillRect(48, 1268, W - 96, 2);
  g.textAlign = 'left'; fill('#ff9152'); font(38); g.fillText('lochinair.com', 48, 1322);
  g.textAlign = 'right'; fill('#c9d3da'); font(26, 500); g.fillText(say("Shahrisabz valley, Uzbekistan [Shahrisabz vodiysi, O'zbekiston]"), W - 48, 1320);
}

/** The page that shows the picture large, and hands it over as a file */
export function createTrackPage(hand: (file: Blob, name: string) => Promise<'saved' | 'no' | 'closed'>) {
  const $ = (id: string) => document.getElementById(id)!, page = $('shot'), canvas = page.querySelector('canvas')!, save = $('shot-save'), says = save.firstElementChild!;
  let name = '', from: HTMLElement | null = null;
  function close() { page.hidden = true; from?.focus({ preventScroll: true }); }
  $('shot-close').addEventListener('click', close);
  addEventListener('keydown', (e) => { if (page.hidden) return; e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } }, true);
  save.addEventListener('click', () => canvas.toBlob((b) => {
    if (b) void hand(b, name).then((r) => { put(says, r === 'saved' ? 'Saved [Saqlandi]' : r === 'no' ? 'Save [Saqlash]' : inTelegram ? 'Take a screenshot [Skrinshot qilib oling]' : 'Press and hold the picture to save it [Rasmni bosib turib saqlang]'); });
  }, 'image/png'));
  return {
    async open(way: Way[], told: Told, file: string) {
      name = file; put(says, 'Save [Saqlash]'); from = document.activeElement as HTMLElement;
      await document.fonts.ready; drawTrack(canvas, way, told); page.hidden = false; save.focus({ preventScroll: true });
    },
  };
}
