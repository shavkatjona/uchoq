import * as THREE from 'three';
import { LAID } from './order';
import type { Flat } from './blades';
import { inAir } from './sky';

type P2 = readonly [number, number];
export const inside = (f: Flat, u: number, v: number) => {
  const p = f.p; if (f.w) { for (let i = 1; i < p.length; i++) { const [a, b] = p[i - 1], x = p[i][0] - a, y = p[i][1] - b, t = Math.min(1, Math.max(0, ((u - a) * x + (v - b) * y) / (x * x + y * y))); if (Math.hypot(u - a - x * t, v - b - y * t) < f.w / 2) return true; } return false; }
  let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > v !== p[j][1] > v && u < (p[j][0] - p[i][0]) * (v - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c;
};
/** Both sides of a line of some width, or the closed outline. */
const sides = (f: Flat): P2[][] => {
  if (!f.w) return [[...f.p, f.p[0]]]; const p = f.p, off = (s: number) => p.map((e, i): P2 => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [e[0] - (b[1] - a[1]) / l * s * f.w! / 2, e[1] + (b[0] - a[0]) / l * s * f.w! / 2]; });
  return [[...off(1), ...off(-1).reverse(), off(1)[0]]];
};
/** Where concrete ends and grass begins: the edge has crumbled, soil lies over it, and gravel beside it. Only where nothing else is paved beyond. */
export function edges(flats: Flat[]) {
  const P: number[] = [], W: number[] = [], I: number[] = []; let run = 0; const IN = .9, OUT = 1.7;
  for (const f of flats) for (const line of sides(f)) for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1], x = line[i][0] - a, y = line[i][1] - b, L = Math.hypot(x, y); if (L < .5) continue; const dx = x / L, dy = y / L, nx = -dy, ny = dx, n = Math.max(1, Math.ceil(L / 1.5)); let from = -1, side = 0;
    const end = (to: number) => { if (from >= 0) for (let s = from; s < to; s += 14) { const e = Math.min(to, s + 14), k = P.length / 3; for (const q of [s, e]) for (const o of [-IN, OUT]) { P.push(a + dx * q + nx * o * side, 0, -(b + dy * q + ny * o * side)); W.push(o, run + q); } I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } from = -1; };
    for (let j = 0; j < n; j++) { const q = (j + .5) * L / n, t = (o: number) => flats.some((g) => inside(g, a + dx * q + nx * o, b + dy * q + ny * o)), l = t(.12), r = t(-.12), now = l === r ? 0 : l ? -1 : 1; if (now !== side) { end(j * L / n); side = now; } if (now && from < 0) from = j * L / n; } end(L); run += L;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('way', new THREE.Float32BufferAttribute(W, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => +(i % 3 === 1)), 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, inAir(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, blending: THREE.CustomBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -10, ...LAID }), (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 way; varying vec2 vE, vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = way; vG = position.xz; transformed.y += distance(cameraPosition, (modelMatrix * vec4(position, 1.)).xyz) * .0012;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vE, vG; float h41(vec2 p) { p = fract(mod(p, 509.) * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n41(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h41(i), h41(i + vec2(1, 0)), f.x), mix(h41(i + vec2(0, 1)), h41(i + vec2(1, 1)), f.x), f.y); }`).replace('#include <color_fragment>', `{ float x = vE.x, f = max(fwidth(vG.x), fwidth(vG.y)), fine = 1. - smoothstep(.02, .12, f), big = n41(vG * .28), mid = n41(vG * 1.5 + 9.), small = n41(vG * 6.3), dot_ = n41(vG * 31.);
      float lip = (mid - .5) * .34 + (small - .5) * .16 - .05 - .34 * smoothstep(.62, .8, big) * mid, gone = smoothstep(-.03 - f, .03 + f, x - lip); // beyond the lip the slab has broken away
      float wash = smoothstep(-.85 * big * (.4 + .9 * mid) - .05, .1, x) * (.35 + .5 * small); // soil that rain and wind carried over it
      vec3 soil_ = mix(vec3(.335, .285, .195), vec3(.48, .44, .325), big * .5 + .5 * mid) * (.84 + .32 * small); { float gr = mix(.5, n41(vG * 73.), fine) * .6 + mix(.5, n41(vG * 19.), 1. - smoothstep(.05, .25, f)) * .4; soil_ *= .70 + .60 * gr; } /* dry loess, crumbly */ soil_ = mix(soil_, vec3(.27, .255, .125) * (.65 + .7 * small), .8 * smoothstep(.50, .66, n41(vG * .7 + 30.) * .45 + .30 * small + .25 * mix(.5, n41(vG * 17.), 1. - smoothstep(.05, .25, f)))); float stone = smoothstep(.70, .80, dot_ * .8 + .25 * small) * fine; soil_ = mix(soil_, vec3(.40, .385, .35) * (.7 + .6 * small), stone * (1. - smoothstep(.1, 1.3, abs(x)))); // gravel and crumbs
      soil_ *= 1. - .5 * fine * (1. - smoothstep(.0, .05, x - lip)) * gone; // the shade under the lip
      float away = 1. - smoothstep(-.15 + 1.1 * big * mid, .45 + 1.5 * big * mid, x + (small - .5) * .9 + (mix(.5, n41(vG * 17.), 1. - smoothstep(.05, .25, f)) - .5) * .7); away = max(away, 1. - smoothstep(.04, .1, x)); soil_ *= .74; /* dry, yet no paler than the concrete */ diffuseColor = vec4(soil_ * (1. - .35 * uDay.y), max(wash * (1. - gone), gone * .92) * away * smoothstep(1.2, .25, f)); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); // half of the strips are wound the other way round: taken as undersides they lay in the shade
  }, 'edge')); m.receiveShadow = true; m.renderOrder = -.87; return m;
}
