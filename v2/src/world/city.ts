import * as THREE from 'three';
import { inAir } from './sky';
import { LAID } from './order';
import { Laid, POPLAR, card, tall } from './trees';
import { PHONE, rng } from '../util';
import type { Lent } from './life';
/**
 * Karshi's larger buildings (tools/city.py): blocks of flats, painted fronts along the avenues, halls. Places, lengths and the colours of roofs are
 * the satellite picture's; heights, walls, windows and the trees between the blocks are judgement. Each is a few faces, all the rest is painted on them in metres.
 */
export class City {
  group = new THREE.Group(); private plots: { m: THREE.Object3D; at: THREE.Vector3; far: number; from?: number }[] = [];
  constructor(d: Int16Array, L: Lent, taken: (x: number, z: number) => void, onRoad: (x: number, z: number, d: number) => boolean) {
    const mat = material(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), r = rng(21), SIDE = 1500;
    interface Plot { b: { m: THREE.Matrix4; c: number[] }[][]; t: { m: THREE.Matrix4; c: number[] }[]; dark: { P: number[]; I: number[] }; leaf: Laid; yard: { P: number[]; U: number[]; I: number[] } } const by = new Map<string, Plot>();
    for (let i = 0; i < d.length; i += 10) {
      const x = d[i], z = d[i + 1], a = d[i + 2] / 100, l = d[i + 3] / 4, w = d[i + 4] / 4, h = d[i + 5] / 4, kind = d[i + 6], c = [d[i + 7], d[i + 8], d[i + 9]].map((v) => v / 1000), ca = Math.cos(a), sa = Math.sin(a), k = Math.floor(x / SIDE) + ',' + Math.floor(z / SIDE); let p = by.get(k); if (!p) by.set(k, p = { b: [[], [], []], t: [], dark: { P: [], I: [] }, leaf: new Laid(), yard: { P: [], U: [], I: [] } });
      for (let u = -l / 2 - 8; u <= l / 2 + 8; u += 9) for (let v = -w / 2 - 8; v <= w / 2 + 8; v += 9) taken(x + u * ca - v * sa, z + u * sa + v * ca);
      let y = 1e9; for (const u of [-1, 1]) for (const v of [-1, 1]) y = Math.min(y, L.height(x + u * l / 2 * ca - v * w / 2 * sa, z + u * l / 2 * sa + v * w / 2 * ca));
      M.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(Y, -a), new THREE.Vector3(l, h, w)); M.elements[4] = (1 - L.sunAt(x, z)) * .01; p.b[kind].push({ m: M.clone(), c }); L.cast(p.dark, x, z, -a, l, h * (kind ? 1 : .96), w);
      if (!kind) { const A = p.yard, k = A.P.length / 3, U = l / 2 + 9, W = w / 2 + 17, half = i & 10 ? 1 : -1; for (const [u, v] of [[-U, -W], [U, -W], [U, W], [-U, W]]) { const X = x + u * ca - v * sa, Z = z + u * sa + v * ca; A.P.push(X, L.height(X, Z) + .1, Z); A.U.push(u, v * half, l / 2, w / 2); } A.I.push(k, k + 2, k + 1, k, k + 3, k + 2); }
      if (!kind) for (let n = 0; n < 12; n++) { const u = (r() - .5) * l, v = (w / 2 + 3.5 + r() * 13) * (n % 3 ? 1 : -1), X = x + u * ca - v * sa, Z = z + u * sa + v * ca; if (onRoad(X, Z, 7)) continue; const poplar = tall(X) && r() < .5, H = (poplar ? 11 : 6) + r() * 4, W = poplar ? H * POPLAR : H * .95, s = .4 + .6 * L.sunAt(X, Z); p.leaf.add(X, Z, W, H, L.height); p.t.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(X, L.height(X, Z) - .2, Z), q.setFromAxisAngle(Y, r() * 3), new THREE.Vector3(W, H, W)), c: [(.62 + r() * .4) * s, (.72 + r() * .35) * s, (.6 + r() * .3) * s] }); }
    }
    const court = courts(), shapes = [slab(), gable(.26), gable(.13)], tree = card(), plain = shape((face) => { walls(face, -.5, .5, -.5, .5, -.15, 1, 0); face([[-.5, 1, .5], [.5, 1, .5], [.5, 1, -.5], [-.5, 1, -.5]], 1); }), NEAR = PHONE ? 1300 : 1900;
    for (const p of by.values()) {
      const add = (g: THREE.BufferGeometry, m: THREE.Material, l: { m: THREE.Matrix4; c: number[] }[], far: number, from = 0) => { if (!l.length) return; const o = new THREE.InstancedMesh(g, m, l.length); l.forEach((e, i) => { o.setMatrixAt(i, e.m); o.setColorAt(i, C.setRGB(e.c[0], e.c[1], e.c[2])); }); o.computeBoundingSphere(); this.plots.push({ m: o, at: o.boundingSphere!.center, far, from }); this.group.add(o); };
      p.b.forEach((l, k) => k ? add(shapes[k], mat, l, PHONE ? 7000 : 9500) : (add(shapes[0], mat, l, NEAR), add(plain, mat, l, PHONE ? 7000 : 9500, NEAR))); add(tree, L.treeM, p.t, PHONE ? 1200 : 1700);
      if (p.dark.I.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.dark.P, 3)); g.setIndex(p.dark.I); g.computeBoundingSphere(); const o = new THREE.Mesh(g, L.dim); o.renderOrder = -.5; this.plots.push({ m: o, at: g.boundingSphere!.center, far: PHONE ? 5000 : 8000 }); this.group.add(o); }
      if (p.yard.I.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.yard.P, 3)); g.setAttribute('at', new THREE.Float32BufferAttribute(p.yard.U, 4)); g.setIndex(p.yard.I); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.yard.P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.computeBoundingSphere(); const o = new THREE.Mesh(g, court); o.renderOrder = -.96; this.plots.push({ m: o, at: g.boundingSphere!.center, far: PHONE ? 5000 : 8000 }); this.group.add(o); }
      const o = p.leaf.mesh(L.leafy); if (o) { this.plots.push({ m: o, at: o.geometry.boundingSphere!.center, far: PHONE ? 1200 : 1800 }); this.group.add(o); }
    }
  }
  update(eye: THREE.Vector3) { for (const p of this.plots) { const d = p.at.distanceTo(eye); p.m.visible = d < p.far && d >= (p.from ?? 0); } }
}
// all shapes are one metre each way and carry in `part`: 0 a wall, 1 a roof, 2 what stands on the roof
function shape(f: (face: (q: number[][], part: number) => void) => void) { const P: number[] = [], K: number[] = []; f((q, part) => { for (let i = 1; i + 1 < q.length; i++) for (const k of [0, i, i + 1]) { P.push(...q[k]); K.push(part); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(K, 1)); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
const walls = (face: (q: number[][], part: number) => void, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, part: number) => { const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; for (let i = 0; i < 4; i++) { const [a, b] = c[i], [e, h] = c[(i + 1) % 4]; face([[e, y0, h], [a, y0, b], [a, y1, b], [e, y1, h]], part); } };
const slab = () => shape((face) => { const s = .5, t = .485, u = .46; walls(face, -s, s, -s, s, -.15, 1, 0); for (const [a, b, c, d] of [[-s, -s, s, -u], [-s, u, s, s], [-s, -u, -t, u], [t, -u, s, u]]) face([[a, 1, d], [c, 1, d], [c, 1, b], [a, 1, b]], 2); // the rim of the roof
  walls((q, p) => face(q.slice().reverse(), p), -t, t, -u, u, .955, 1, 2); face([[-t, .955, u], [t, .955, u], [t, .955, -u], [-t, .955, -u]], 1); for (const x of [-.34, .02, .36]) { walls(face, x - .03, x + .03, -.16, .14, .955, 1.09, 2); face([[x - .03, 1.09, .14], [x + .03, 1.09, .14], [x + .03, 1.09, -.16], [x - .03, 1.09, -.16]], 2); } });
const gable = (rise: number) => shape((face) => { const s = .5, e = .515, y = 1 - rise; walls(face, -s, s, -s, s, -.15, y, 0); face([[-e, y, .53], [e, y, .53], [e, 1, 0], [-e, 1, 0]], 1); face([[e, y, -.53], [-e, y, -.53], [-e, 1, 0], [e, 1, 0]], 1); for (const k of [-1, 1]) face([[k * s, y, k * s], [k * s, y, -k * s], [k * s, 1, 0]], 0); });
/** The ground round a block of flats: a drive of old asphalt along the entrances, a path to each door, flower beds under the windows, trodden earth and grass. */
function courts() {
  return inAir(new THREE.MeshStandardMaterial({ roughness: .95, blending: THREE.CustomBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -16, ...LAID }), (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 at; varying vec4 vAt; varying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = at; vG = position.xz; transformed.y += .03 + distance(cameraPosition, position) * .0009;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vAt; varying vec2 vG; float h21(vec2 p) { p = fract(mod(p, 289.) * vec2(.12334, .45621)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`).replace('#include <map_fragment>', `{
      vec2 a = vec2(abs(vAt.x) - vAt.z, abs(vAt.y) - vAt.w); float fw = max(fwidth(vG.x), fwidth(vG.y)) + .03, n = n21(vG * .11), m = n21(vG * .6 + 9.), side = vAt.y;
      vec3 c = mix(vec3(.25, .215, .155), vec3(.095, .115, .045), smoothstep(.38, .62, n + .3 * (m - .5))) * (.8 + .4 * m);
      float foot = 1. - smoothstep(1.1, 1.1 + fw, max(a.x, a.y)); float drive = (1. - smoothstep(2.6, 2.6 + fw, abs(side - vAt.w - 8.6))) * (1. - smoothstep(5., 5. + fw, a.x)), door = (1. - smoothstep(.9, .9 + fw, abs(mod(vAt.x + vAt.z, 15.5) - 7.75))) * step(vAt.w, side) * step(side, vAt.w + 7.) * step(a.x, -2.), link = (1. - smoothstep(1.6, 1.6 + fw, abs(vAt.x - vAt.z - 4.))) * step(-vAt.w - 17., side);
      c = mix(c, vec3(.30, .29, .27) * (.85 + .3 * m), max(foot, door)); c = mix(c, vec3(.135, .13, .122) * (.8 + .4 * m), max(drive, link * .9)); c *= 1. - .3 * uDay.y;
      float end = min(vAt.z + 9. - abs(vAt.x), vAt.w + 17. - abs(vAt.y)); diffuseColor = vec4(c, max(smoothstep(.0, 4., end + (n - .5) * 3.) * .9, link * .8 * step(.1, end))); }`);
  }, 'court');
}
/** Walls of panels with rows of windows and glazed balconies, plaster with shop windows, sheet halls; all by the building's own number. */
function material() {
  return inAir(new THREE.MeshStandardMaterial({ roughness: .88 }), (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; uniform vec4 uDay; varying vec3 cP, cS; flat varying vec3 cN; flat varying float cK, cI, cCloud;').replace('#include <begin_vertex>', '#include <begin_vertex>\ncP = position; cN = normal; cK = part; cS = vec3(length(instanceMatrix[0].xyz), instanceMatrix[1].y, length(instanceMatrix[2].xyz)); cI = fract(instanceMatrix[3].x * .0137 + instanceMatrix[3].z * .0071); cCloud = instanceMatrix[1].x * 100. * uDay.x;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 cP, cS; flat varying vec3 cN; flat varying float cK, cI, cCloud; vec3 cLamp = vec3(0.); float cGlass = 0.; float h21(vec2 p) { p = fract(mod(p, 289.) * vec2(.12334, .45621)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float bnd(float x, float a, float b, float w) { return clamp((x - a) / w + .5, 0., 1.) * clamp((b - x) / w + .5, 0., 1.); }`).replace('#include <color_fragment>', `{
      vec3 m = cP * cS, c; float seed = floor(cI * 997.);
      if (cK > 1.5) c = vec3(.34, .33, .31) * (.8 + .3 * n21(m.xz * .9 + seed));
      else if (cK > .5) { float w = fwidth(m.x) + fwidth(m.z); c = vColor.rgb * (cS.z > 17. ? .8 : .92); float a = n21(m.xz * .22 + seed), b = n21(m.xz * 1.1 + seed); if (cN.y > .995) { c *= .70 + .42 * a + .16 * b; c = mix(c, c * .55, smoothstep(.66, .74, a) * .5); c *= 1. - .22 * (1. - smoothstep(.0, .06 + w, abs(mod(m.x, 7.5) - 3.75) - .05)) * min(1., .5 / max(w, .1)); } /* strips of roofing felt, patched */ else { c *= .86 + .26 * n21(vec2(m.x * .7, 3. + seed)) - .1 * b; c *= 1. + .12 * sin(m.x * 31.4 / 1.5) * (1. - smoothstep(.08, .4, w)); } }
      else {
        bool end = abs(cN.x) > .5; float W = end ? cS.z : cS.x, x = (end ? m.z : m.x) + W * .5, y = m.y, fx = max(fwidth(x), .004), fy = max(fwidth(y), .004), far_ = smoothstep(.5, 2.2, fx); bool flats = cS.y > 11.5 && cS.z < 13.; float tall_ = flats ? 3. : cS.y > 7.8 && cS.z > 17. ? 20. : 3.3, n = max(1., floor(W / (flats ? 3.1 : 3.6))), q = x / W * n, i = floor(q), u = (fract(q) - .5) * W / n, lv = floor((y - .5) / tall_), v = y - .5 - lv * tall_; vec2 id = vec2(i + seed, lv + (cN.x + cN.z * 2.) * 7. + 9.); float r = h21(id), r2 = h21(id + 31.7), top = flats || tall_ > 10. ? cS.y - .6 : cS.y * .76;
        float t = fract(cI * 17.3); c = t < .3 ? vec3(.50, .47, .41) : t < .5 ? vec3(.44, .42, .39) : t < .68 ? vec3(.52, .44, .32) : t < .82 ? vec3(.46, .36, .28) : vec3(.55, .54, .50); c *= .88 + .16 * n21(vec2(x * .35, y * .12) + seed) ; c *= 1. - .10 * smoothstep(.6, .9, n21(vec2(x * 1.3, y * .09) + seed + 7.)); // rain has run down
        if (tall_ > 10.) { c = mix(c, vec3(.42, .44, .45), .6) * (1. + .10 * sin(x * 31.4 / 2.) * (1. - smoothstep(.1, .5, fx))); float g = bnd(y, 3.2, 4.3, fy) * (1. - bnd(mod(x, 6.), 0., .5, fx)); c = mix(c, vec3(.05, .06, .07), g * .85); cGlass = g; }
        else if (y < top && y > .5) {
          float col = h21(vec2(i * 3. + seed, cN.z + 5.)); bool balcony = flats && !end && lv > .5 && col < .42, blank = end && (flats ? abs(i - floor(n * .5)) > .5 || t > .55 : r > .6), shop = !flats && lv < .5; float in_ = 0., fr = 0.;
          if (flats) c *= 1. - .16 * max(1. - smoothstep(.02, .05 + fy, min(v, tall_ - v)), 1. - smoothstep(.02, .05 + fx, W / n * .5 - abs(u))) * min(1., .2 / max(fx, .05)); // joints between the panels
          if (balcony) { float o = bnd(u, -1.35, 1.35, fx); c *= 1. - .35 * o * bnd(v, 2.75, 3., fy); vec3 skin = r2 < .45 ? c * 1.12 : r2 < .62 ? vec3(.30, .38, .44) : r2 < .78 ? vec3(.42, .44, .42) : vec3(.36, .27, .20); c = mix(c, skin, o * bnd(v, .05, 1.1, fy)); if (r < .68) { in_ = o * bnd(v, 1.15, 2.6, fy); fr = 1. - bnd(abs(mod(u + 1.35, .9) - .45), 0., .40, fx); } else c = mix(c, vec3(.05, .05, .055), o * bnd(v, 1.1, 2.75, fy) * .85); } // most are glazed by those who live there
          else if (!blank) { float hw = shop ? 1.4 : .74, lo = shop ? .5 : .85, hi = shop ? 2.7 : 2.3; in_ = bnd(u, -hw, hw, fx) * bnd(v, lo, hi, fy); fr = 1. - bnd(abs(u), .04, hw - .07, fx) * bnd(v, lo + .07, hi - .07, fy); c *= 1. - .22 * bnd(u, -hw, hw, fx) * bnd(v, lo - .35, lo, fy); if (flats && r2 > .72 && !shop) c = mix(c, vec3(.62), bnd(u, .85, 1.5, fx) * bnd(v, .7, 1.25, fy)); } // air conditioners
          vec3 pane = mix(vec3(.035, .045, .055), vec3(.30, .28, .24), step(.58, r) * (.3 + .5 * r2)); c = mix(c, mix(pane, vec3(.62, .62, .60), fr * (1. - .5 * far_)), in_); cGlass = in_ * (1. - fr);
          if (uNight.y > .5) cLamp = in_ * (1. - fr) * step(fract(r * 91.7), shop ? .5 : .34) * mix(vec3(1., .62, .30), vec3(.80, .95, 1.), step(.72, r2)) * (.35 + .65 * r2); }
        c = mix(c, c * .62, smoothstep(.9, .3, y)); c *= 1. - .3 * smoothstep(cS.y - .5, cS.y - .1, y) * step(cS.y, 1e3); }
      c *= 1. - .6 * cCloud; c *= 1. - .3 * uDay.y; diffuseColor.rgb = c; }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.9, .25, cGlass);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cLamp;');
  }, 'city');
}
