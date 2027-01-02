import * as THREE from 'three';
import { LAID } from './order';
import { raw, tex } from '../util';
import { inAir, near, SUN } from './sky';

/** The trees of tools/trees.py seen from the side: nine pictures on one sheet, each turned to the eye and leaning back under it, lit by the way each tuft faces. */
const CELLS = ['poplar', 'poplar2', 'elm', 'elm2', 'mulberry', 'apricot', 'willow', 'young', 'juniper'];
/** One upright leaf, a metre high and wide. Without `cell` each tree picks a picture by where it stands: see `tall`. */
export function card(cell = -1) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setAttribute('cell', new THREE.Float32BufferAttribute([cell, cell, cell, cell], 1)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }
/** Whether the tree standing at x is a poplar; its width is then POPLAR of its height. The shader reckons the same. */
export const tall = (x: number) => Math.floor((((x * .137) % 1) + 1) % 1 * 8) < 2;
export const POPLAR = .27;
/** Light that comes through leaves when the sun is behind them; `q` is the colour. */
const THROUGH = 'outgoingLight += diffuseColor.rgb * uBeam * uDay.x * (vec3(.05, .06, .02) + vec3(.40, .44, .14) * pow(clamp(dot(normalize(vAir - cameraPosition), uSun), 0., 1.), 3.));';
/** From an offset w in the world back to where the instance's own matrix brings it there. */
const BACK = 'vec3(dot(instanceMatrix[0].xyz, w) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, w) / dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, w) / dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))';
/** The tree's own outline laid on the ground away from the sun, holes between the leaves and all. For flat ground; see shade() in kit.ts for where it gives way to the real shadow. */
export const treeShade = async (laid = false) => {
  const map = await tex('tex/trees.webp', { srgb: true, flip: true });
  return inAir(new THREE.MeshBasicMaterial({ map, blending: THREE.CustomBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -24, ...LAID, side: THREE.DoubleSide }), (s) => {
    s.uniforms.near_ = near; if (laid) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += distance(cameraPosition, (modelMatrix * vec4(position, 1.)).xyz) * .0013;'); else s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float cell; uniform vec3 uSun;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vec2(mod(cell, 3.), 2. - floor(cell / 3.)) + uv) / 3.;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 foot = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz; vec2 sz = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)), l = -uSun.xz / uSun.y, r = normalize(vec2(l.y, -l.x)); vec3 w = vec3(r.x, 0., r.y) * position.x * sz.x + vec3(l.x, 0., l.y) * position.y * sz.y; w.y = .02 + distance(cameraPosition, foot + w) * .0013; w = transpose(mat3(modelMatrix)) * w; transformed = ${BACK}; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 near_;').replace('gl_FragColor.rgb = hazed(gl_FragColor.rgb, cameraPosition, vAir);', `{ vec3 d = vAir - near_.xyz; d -= uSun * dot(d, uSun); float a = smoothstep(.1, .75, texture2D(map, vMapUv, 1.).a); gl_FragColor = vec4(vec3(.008, .011, .018) * (uNight.x > .5 || uNight.y > .5 ? 0. : 1.), .60 * a * uDay.x * smoothstep(.86, .99, length(d) / near_.w) * through(cameraPosition, vAir).g); }`);
  }, laid ? 'treelaid' : 'treeshade');
};
const lx = -SUN.x / SUN.y, lz = -SUN.z / SUN.y, ll = Math.hypot(lx, lz);
/** Collects the shadows of trees on uneven land; the same pick of pictures as the trees themselves. */
export class Laid {
  private P: number[] = []; private U: number[] = []; private I: number[] = [];
  add(x: number, z: number, w: number, h: number, high: (x: number, z: number) => number) {
    const f = (v: number) => ((v % 1) + 1) % 1, cell = Math.floor(f(x * .137) * 8), i = this.P.length / 3, rx = lz / ll * w / 2, rz = -lx / ll * w / 2, a = cell % 3, b = 2 - Math.floor(cell / 3);
    for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const px = x + rx * s + lx * h * t, pz = z + rz * s + lz * h * t; this.P.push(px, high(px, pz) + .1, pz); this.U.push((a + (s + 1) / 2) / 3, (b + t) / 3); } this.I.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  mesh(m: THREE.Material) { if (!this.I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setIndex(this.I); g.computeBoundingSphere(); const o = new THREE.Mesh(g, m); o.renderOrder = -.5; return o; }
}
let mat: Promise<THREE.Material> | undefined;
export const treeMat = () => mat ??= (async () => {
  const [map, n] = await Promise.all([tex('tex/trees.webp', { srgb: true, flip: true }), tex('tex/trees-n.webp', { flip: true })]);
  return inAir(new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, roughness: 1, color: new THREE.Color(1.85, 1.58, 2.2) }), (s) => {
    s.uniforms.tuft = { value: n };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float cell; varying vec3 vSide, vFace;').replace('#include <uv_vertex>', `#include <uv_vertex>
      float pick = cell < 0. ? floor(fract(instanceMatrix[3].x * .137) * 8.) : cell, flip = fract(instanceMatrix[3].x * .731) < .5 ? -1. : 1.; vMapUv = (vec2(mod(pick, 3.), 2. - floor(pick / 3.)) + vec2(.5 + (uv.x - .5) * flip, uv.y)) / 3.;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 foot = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz; vec2 sz = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); vec3 to = cameraPosition - foot - vec3(0., sz.y * .5, 0.); float l = max(length(to.xz), .01), e = clamp(atan(to.y, l), -.2, 1.25) * .62; vec3 f = vec3(to.x / l, 0., to.z / l), x = vec3(f.z, 0., -f.x), y = vec3(-f.x * sin(e), cos(e), -f.z * sin(e));
      vSide = x * flip; vFace = normalize(vec3(f.x, clamp(to.y / l, 0., 2.5) * .8, f.z)); vec3 w = transpose(mat3(modelMatrix)) * (x * position.x * sz.x + y * position.y * sz.y + f * sin(e) * sz.y * .3);
      transformed = ${BACK}; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tuft; varying vec3 vSide, vFace; vec2 gLeaf = vec2(0.); float lf(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.99, 78.23)), dot(i + vec2(1., 0.), vec2(12.99, 78.23)), dot(i + vec2(0., 1.), vec2(12.99, 78.23)), dot(i + 1., vec2(12.99, 78.23)))) * 4375.85); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }`).replace('#include <map_fragment>', `{ vec4 m = texture2D(map, vMapUv); float fw = max(fwidth(vMapUv.y), fwidth(vMapUv.x)); m.a *= 1. + .11 * log2(max(fw * 768., 1.)); if (m.a < .08) discard; /* stays clear whatever the noise adds */ vec2 at = vMapUv * 3.; float L_ = clamp(log2(.42 / max(fw * 3., .0005)), 2.6, 6.), v_ = floor(L_), f1 = exp2(v_), t_ = L_ - v_, k1 = smoothstep(2.6, 3.4, L_), a_ = (mix(lf(at * f1 + v_ * 7.), lf(at * f1 * 2. + v_ * 7. + 7.), t_) - .5) * k1, b_ = (lf(at * f1 * .5 + 31.) - .5) * k1; /* from some way off the picture melts into smooth balls: twigs and the gaps between them again, as fine as a dot can show */ float green = smoothstep(0., .04, m.g - m.r); gLeaf = vec2(a_ + b_, (lf(at.yx * f1 + 17.) - .5) * k1) * green;
      m.a += (a_ * 1.1 + b_ * .6) * green * smoothstep(.08, .4, m.a) * (1. - smoothstep(.75, 1., m.a) * .45); m.rgb *= 1. + green * (1.25 * a_ + .7 * b_); m.rgb = mix(m.rgb, vec3(dot(m.rgb, vec3(.35, .55, .1))) * vec3(1.02, 1., .62), .30 * green); diffuseColor *= m; }`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 q_ = texture2D(tuft, vMapUv).xyz * 2. - 1.; q_.xy += gLeaf * 1.5; vec3 normal = normalize((viewMatrix * vec4(normalize(vSide * q_.x + vec3(0., q_.y * .8 + .42, 0.) + vFace * max(q_.z * .8, .05)), 0.)).xyz); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= .2; material.specularF90 = .1;').replace('#include <opaque_fragment>', THROUGH + '\n#include <opaque_fragment>');
  }, 'tree');
})();
/** Bodies for close by, one metre high and wide: the first with all its limbs, the second from some way off. */
export interface Body { name: string; cell: number; h: number; w: number; near: THREE.BufferGeometry; mid: THREE.BufferGeometry }
export async function bodies(): Promise<Body[]> {
  type L = { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] }; const l = JSON.parse(new TextDecoder().decode(await raw('land/trees.json'))) as { name: string; cell: number; h: number; w: number; l: L[] }[];
  const make = (o: L) => { const g = new THREE.BufferGeometry(), f = (n: string, a: number[], k: number, q: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a.map((e) => e / q), k)); f('position', o.p, 3, 2000); f('normal', o.n, 3, 100); f('uv', o.u, 2, 2000); f('color', o.c.flatMap((e) => [e, e, e]), 3, 200); g.setIndex(o.i); return g; };
  return l.map(({ name, cell, h, w, l: [a, b] }) => ({ name, cell, h, w, near: make(a), mid: make(b) }));
}
export const LEAFLIGHT = THROUGH; export const cellOf = (n: string) => CELLS.indexOf(n);
