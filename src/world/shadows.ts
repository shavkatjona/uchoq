import { CanvasTexture, RepeatWrapping } from 'three';
import { WEATHER } from './air';
import { BLOCK, COS, SIN } from './village';
import town from './town.json';

type P = [number, number]; type P3 = [number, number, number];
const N = 1024;

/** The outline round a handful of points */
function hull(q: P[]) {
  q.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (s: P[]) => { const o: P[] = []; for (const c of s) { while (o.length > 1) { const a = o[o.length - 2], b = o[o.length - 1]; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break; o.pop(); } o.push(c); } o.pop(); return o; };
  return [...half(q), ...half([...q].reverse())];
}

/**
 * One block of a village from above. Red: the noon shadows that are painted into town.webp, so that they can be taken out again.
 * Blue: the crowns painted there and their noon shadows, flat blots from close by; at a third of its strength the shadows they throw under the present sun,
 * for the eye far off only: close by the real trees bring their own. Green: the shadows of houses and walls under the present sun.
 */
function draw() {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d')!, k = N / BLOCK, { homes, yards } = { homes: town.houses, yards: town.yards }, sun = WEATHER.uSun.value;
  const fill = (q: P[], colour: string, rim = 0) => {
    g.fillStyle = colour; g.strokeStyle = '#500'; g.lineWidth = rim * k;
    const lo = [0, 1].map((a) => Math.min(...q.map((p) => p[a]))), hi = [0, 1].map((a) => Math.max(...q.map((p) => p[a])));
    // What leaves the block on one side comes in again on the other.
    for (const i of [-BLOCK, 0, BLOCK]) for (const j of [-BLOCK, 0, BLOCK]) {
      if (hi[0] + i < 0 || lo[0] + i > BLOCK || hi[1] + j < 0 || lo[1] + j > BLOCK) continue;
      g.beginPath(); for (const p of q) g.lineTo((p[0] + i) * k, (p[1] + j) * k); g.closePath(); g.fill(); if (rim) g.stroke();
    }
  };
  // How far, and which way along the streets, a thing one metre high throws its shadow
  const x = -sun.x / sun.y, z = -sun.z / sun.y, far: P = [COS * x - SIN * z, SIN * x + COS * z];
  // The painter's own sun, see tools/build_ground.py
  const old: P = [-0.44 * COS - 0.9 * SIN, -0.44 * SIN + 0.9 * COS].map((v) => v / Math.hypot(0.44, 0.9) * 1.15 * 0.75) as P;
  const box = (u: number, v: number, w: number, d: number, by: P, h: number): P[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [u + a * w / 2 + by[0] * h, v + b * d / 2 + by[1] * h]);
  g.fillRect(0, 0, N, N);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < homes.length; i += 6) {
    const [u, v, w, d, h] = homes.slice(i, i + 5), eave = 0.62 * h;
    fill(hull([...box(u, v, w, d, old, 0), ...box(u, v, w, d, old, h)]), '#f00', 0.45); // the picture has soft edges
    fill(hull([...box(u, v, w, d, far, 0), ...box(u, v, w, d, far, eave), ...box(u, v, w * 0.8, 0, far, h)]), '#0f0');
  }
  for (let i = 0; i < yards.length; i += 5) {
    const [u, v, w, d, face] = yards.slice(i, i + 5), wall = (a: P, b: P, h: number) => fill(hull([a, b, [a[0] + far[0] * h, a[1] + far[1] * h], [b[0] + far[0] * h, b[1] + far[1] * h]]), '#0f0');
    const front = face < 0 ? v : v + d, back = face < 0 ? v + d : v;
    wall([u, front], [u + w, front], 2.3); wall([u, v], [u, v + d], 1.75);
    if (face < 0) wall([u, back], [u + w, back], 1.75);
  }
  // What stands about the yards: how high each kind is, and how much of its place it fills
  for (let i = 0; i < town.things.length; i += 6) {
    const [kind, u, v, turn, w, d] = town.things.slice(i, i + 6), [h, fw, fd] = ([[0.95, 0.92, 0.92], [1.9, 0.9, 0.05], [1.9, 0.75, 0.7], [0.95, 0.9, 0.6], [1.7, 0.5, 0.5]] as P3[])[kind] ?? [0, 0, 0], c = Math.cos(turn), s = Math.sin(turn);
    if (!h) continue;
    const foot = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]): P => { const x = a * w * fw / 2, z = b * d * fd / 2; return [u + c * x + s * z, v + c * z - s * x]; });
    fill(hull([...foot, ...foot.map(([x, z]): P => [x + far[0] * h, z + far[1] * h])]), '#0c0');
  }
  const round = (u: number, v: number, r: number): P[] => Array.from({ length: 10 }, (_, i) => [u + r * Math.cos(i * Math.PI / 5), v + r * Math.sin(i * Math.PI / 5)]);
  const crowns = town.crowns;
  for (let i = 0; i < crowns.length; i += 3) {
    const [u, v, r] = crowns.slice(i, i + 3);
    fill(round(u + old[0] / 0.75 * 1.1 * r, v + old[1] / 0.75 * 1.1 * r, r), '#b00');
    // A crown starts at a man's height and is a little taller than wide.
  }
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < crowns.length; i += 3) fill(round(crowns[i], crowns[i + 1], crowns[i + 2] * 0.85), '#000');
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < crowns.length; i += 3) {
    const [u, v, r] = crowns.slice(i, i + 3), ou = old[0] / 0.75 * 1.1 * r, ov = old[1] / 0.75 * 1.1 * r;
    fill(hull([...round(u + far[0] * 1.2 * r, v + far[1] * 1.2 * r, r * 0.8), ...round(u + far[0] * 2.4 * r, v + far[1] * 2.4 * r, r * 0.6)]), '#005');
    // The crown together with the noon shadow painted beside it, in three steps towards a soft edge
    for (const k of [1.55, 1.4, 1.25]) fill(hull([...round(u, v, r * k), ...round(u + ou, v + ov, r * k)]), '#003');
  }
  // Two steps and more are a blot; one third, as it stands alone, is a shadow.
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < homes.length; i += 6) fill(box(homes[i], homes[i + 1], homes[i + 2], homes[i + 3], far, 0), '#000');
  return c;
}

/** The shadows in the streets and yards. `update` draws them anew when the sun has moved. */
export function villageShade() {
  let last = '';
  const t = new CanvasTexture(document.createElement('canvas'));
  t.wrapS = t.wrapT = RepeatWrapping; t.flipY = false; t.anisotropy = 4;
  const update = () => {
    const s = WEATHER.uSun.value, now = `${s.x} ${s.y}`;
    if (now === last) return;
    last = now; t.image = draw(); t.dispose(); t.needsUpdate = true;
  };
  update();
  return { texture: t, update };
}
