import * as THREE from 'three';
import { GROUND, LAID } from './order';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas, clamp, glb, rng, tex } from '../util';
import { AIR, air, inAir, lit, misty } from './sky';
import { A, field, HANGAR, OX, OZ, world } from './field';
import { ROUTES } from '../flow';
import { edges, inside } from './edge';
import type { Flat } from './blades';
import { Site } from './site';
import { faint, now, sheet } from './weather';
export * from './field';

/** From the satellite picture (400 points of 10 m, shown four times as large) to the field. */

const MARKS = /* glsl */`
uniform sampler2D digits; varying vec2 vP;
float h31(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n31(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h31(i), h31(i + vec2(1, 0)), f.x), mix(h31(i + vec2(0, 1)), h31(i + vec2(1, 1)), f.x), f.y); }
float band(float x, float a, float b, float w) { return clamp((x - a) / w + .5, 0., 1.) * clamp((b - x) / w + .5, 0., 1.); }`;

import { Shop } from './shop';
import { DRIVES } from './shelter';
import { BAYS, PAVE, STAND, WAYS, px } from './paving';
/** Far away the depth of the picture is too coarse to tell a lamp from the ground under it: lamps are tested as if they were nearer to the eye. */
const near = <M extends THREE.Material>(m: M) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <fog_vertex>', '{ vec4 q = projectionMatrix * vec4(mvPosition.xyz * .35, 1.); gl_Position.z = q.z / q.w * gl_Position.w; }'); }; m.customProgramCacheKey = () => 'lamp'; return m; };
/** How much of the lamps' baked light, which was made six times too strong, is used. */
const LAMPS = .8;
/** land/hall.webp holds ln(1 + 50 x) of the light, this much at most (as in tools/hall.cjs). */
const HALLTOP = 8;
/** Paint on steel that has stood in a hangar for years: uneven coats, dust on what lies flat, runs of dirt, knocks down to the grey primer where carts and boots reach. By judgement. */
const used = (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOld;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOld = (modelMatrix * vec4(position, 1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOld;
    float h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
    float g3(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    { float far = length(vViewPosition), near = smoothstep(26., 8., far); vec3 p = vec3(mod(vOld.x, 512.), vOld.y, mod(vOld.z, 512.)), N = inverseTransformDirection(normal, viewMatrix);
      float coat = g3(p * vec3(1.7, .8, 1.7)) * .6 + g3(p * vec3(6., 2.2, 6.)) * .4; diffuseColor.rgb *= .88 + .24 * coat;
      float dust = smoothstep(.5, .9, N.y) * (.45 + .4 * g3(p * 5.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.235, .215, .18), dust * .8); roughnessFactor = mix(roughnessFactor, .95, dust);
      if (near > 0. && abs(N.y) < .6) { float run = smoothstep(.58, .82, g3(vec3(p.x * 19., p.y * .7, p.z * 19.))) * (.35 + .65 * g3(p * vec3(2., .5, 2.))); float low = smoothstep(.55, .0, p.y) * (.5 + .5 * g3(p * vec3(7., 9., 7.)));
        diffuseColor.rgb *= 1. - near * (.24 * run + .42 * low); float k = g3(p * 31.) * .6 + g3(p * 74.) * .4, at = .88 - .09 * smoothstep(1.7, .2, p.y) - .12 * smoothstep(.55, .85, g3(p * 2.1)), chip = smoothstep(at, at + .03, k) * near, rim = smoothstep(at - .035, at, k) * near - chip;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.16, .155, .145), vec3(.17, .075, .035), smoothstep(.45, .75, g3(p * 12.))), chip * .9); diffuseColor.rgb *= 1. + .25 * max(0., rim); roughnessFactor = mix(roughnessFactor, .9, max(chip, low * .6)); } }`);
};
/** The hangar's low walls: concrete cast in panels, oil paint up to the chest as in old workshops, runs of water from the top, dirt and scuffs at the foot. Its picture is laid in metres (1 is the floor). By judgement. */
const cast = (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    float h2w(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n2w(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h2w(i), h2w(i + vec2(1, 0)), f.x), mix(h2w(i + vec2(0, 1)), h2w(i + vec2(1, 1)), f.x), f.y); }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    { vec2 p = vec2(vMapUv.x + 40., 1. - vMapUv.y), w = max(fwidth(p), vec2(1e-4)); float near = 1. - smoothstep(.02, .09, max(w.x, w.y));
      // panels of 2 m, each of its own pouring, with a seam between them and the holes of the formwork's ties
      vec2 c = vec2(floor(p.x / 2.), step(1.3, p.y)), q = vec2(mod(p.x, 2.) - 1., mod(p.y, 1.3) - .65), e = vec2(1. - abs(q.x), abs(p.y - 1.3)); diffuseColor.rgb *= .91 + .16 * h2w(c + 7.);
      float seam = max((1. - smoothstep(.006, .006 + w.x * 1.5, e.x)) * min(1., .012 / w.x), (1. - smoothstep(.004, .004 + w.y * 1.5, e.y)) * min(1., .008 / w.y)), tie = (1. - smoothstep(.016, .018 + w.x, length(vec2(abs(q.x) - .6, abs(q.y) - .33)))) * near;
      // water from the top
      float run = smoothstep(.56, .84, n2w(vec2(p.x * 7., p.y * .35)) * .7 + n2w(vec2(p.x * 23., p.y * .6)) * .3) * smoothstep(.2, 2.6, p.y + n2w(vec2(p.x * 3., 1.)) * 1.2); diffuseColor.rgb *= 1. - .30 * run;
      // paint: a brushed upper edge, thin coats, flakes off where things knock against it
      float coat = n2w(p * vec2(1.3, 2.2)) * .6 + n2w(p * vec2(9., 2.5)) * .4, up = 1. - smoothstep(-.003 - w.y, .003 + w.y, p.y - 1.25 - .006 * (n2w(vec2(p.x * 11., 2.)) - .5)), fl = n2w(p * 5.) * .45 + n2w(p * 17.) * .33 + n2w(p * 51.) * .22, at = .76 - .11 * smoothstep(.45, .05, p.y) - .05 * smoothstep(.04, .0, e.x), paint = up * (1. - smoothstep(at, at + .02 + w.x, fl));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.150, .205, .185) * (.86 + .28 * coat) * (1. - .16 * run), paint); roughnessFactor = mix(roughnessFactor, .5 + .2 * coat, paint);
      diffuseColor.rgb *= 1. - .55 * seam * (1. - .45 * paint) - .6 * tie * (1. - .6 * paint);
      // the foot: splashed dirt, and black marks of tyres and trolleys
      float foot = smoothstep(.42 * (.35 + n2w(vec2(p.x * 2.3, 5.))), 0., p.y) * (.55 + .45 * n2w(p * vec2(9., 14.))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105, .095, .078), foot * .7);
      float sc = smoothstep(.70, .86, n2w(vec2(p.x * 1.7 + 3., p.y * 26.))) * smoothstep(.52, .78, n2w(vec2(p.x * .9, 8.))) * smoothstep(.15, .28, p.y) * smoothstep(.75, .5, p.y); diffuseColor.rgb *= 1. - .6 * sc * near; roughnessFactor = mix(roughnessFactor, .95, foot); }`);
};

export class Base {
  /** Cabinets, carts and signs in the hangar. */ shop = new Shop();
  /** Where the air goes, metres a second east and south. */ wind = { x: 0, z: 2 };
  private flats: Flat[] = []; /** Concrete or grass, by the outlines that are drawn. */ paved(u: number, v: number) { return Math.abs(v) < 20.5 && Math.abs(u) < 1242 || this.flats.some((f) => inside(f, u, v)); }
  group = new THREE.Group(); site!: Site; hangar!: THREE.Group; probe: THREE.Texture | null = null; papi: { at: THREE.Vector3; dir: THREE.Vector3; m: THREE.MeshBasicMaterial[] }[] = []; private sock!: THREE.Object3D; private lampMat!: THREE.MeshBasicMaterial;
  private hallDay!: THREE.Texture;
  async load() {
    void glb('land/shop.glb').catch(() => 0); // asked for now, not when all else is there
    const g = this.group; g.position.set(OX, 0, OZ); g.rotation.y = A;
    const [con, conN, floor, floorR, sheet, sheetN, light, lightF, hall, hg] = await Promise.all([tex('tex/concrete.webp', { srgb: true, repeat: true }), tex('tex/concrete-n.webp', { repeat: true }), tex('tex/floor.webp', { srgb: true, repeat: true }), tex('tex/floor-r.webp', { repeat: true }), tex('tex/sheet.webp', { srgb: true, repeat: true }), tex('tex/sheet-n.webp', { repeat: true }), tex('land/hangar-light.webp'), tex('land/hangar-floor.webp'), tex('land/hall.webp'), glb('land/hangar.glb')]);
    // ---- paving: slabs of 6 m, tar in the joints, stains; the runway draws its own paint. It leaves no depth behind: long faces lift by distance unevenly and would bury the lines close to the eye
    const [c, d] = canvas(512, 256); d.fillStyle = '#fff'; d.font = '700 250px "Arial Narrow", Arial, sans-serif'; d.textAlign = 'center'; d.textBaseline = 'middle'; for (const [i, t] of ['07', '25'].entries()) { d.save(); d.translate(128 + i * 256, 134); d.scale(.82, 1); d.fillText(t, 0, 0); d.restore(); }
    const digits = new THREE.CanvasTexture(c); digits.anisotropy = 8;
    const slab = (runway: boolean, tone: number) => inAir(new THREE.MeshStandardMaterial({ map: con, normalMap: conN, roughness: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8, ...LAID }), (s) => {
      s.uniforms.digits = { value: digits };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvP = vec2(position.x, -position.z); vNormalMapUv = ${runway ? 'vP.yx' : 'vP'} / 4.1; { float far_ = distance(cameraPosition, (modelMatrix * vec4(position, 1.)).xyz); transformed.y += far_ * .0011; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nfloat gPool = 0.;\n${MARKS}`).replace('#include <map_fragment>', `
        vec2 cell = floor(vP / 6.), f6 = abs(fract(vP / 6.) - .5) * 6.; float fw = max(fwidth(vP.x), fwidth(vP.y)), tone = h31(cell), joint; vec2 fj = max(fwidth(vP), vec2(.012)), jo = clamp((f6 - 2.985) / fj + .5, 0., 1.) * min(vec2(1.), .075 / fj); joint = max(jo.x, jo.y);
        vec2 tu = ${runway ? 'vP.yx' : 'vP'} / 4.1 + h31(cell + 7.) * 9.; vec3 t1 = mix(vec3(0.606,0.585,0.536), texture2D(map, tu).rgb, ${runway ? '.75' : '1.'}); vec3 c = t1 * ${tone.toFixed(2)} * (.90 + .11 * tone) * (.82 + .36 * n31(vP * .045) * n31(vP * .21 + 5.) * 1.6); float rep = step(.955, h31(cell + 3.3)); c = mix(c, c * vec3(.70, .70, .72), rep * .6);
        c = mix(c, vec3(.028), joint * .75); float oil = smoothstep(.72, .95, n31(vP * .33)) * smoothstep(.5, .9, n31(vP * 1.7)); c *= 1. - .35 * oil; float wet = 0.;
        ${runway ? '' : `float near_ = 1. - smoothstep(.02, .09, fw), pit = 0.;
          { float dr = abs(vP.y - 298.8); if (dr < .34) { float bar = smoothstep(.30, .42, abs(fract(vP.x / .06) - .5)), far2 = smoothstep(.01, .05, fw); vec3 iron = mix(mix(vec3(.13, .115, .10), vec3(.012), bar), vec3(.07, .063, .056), far2); iron = mix(iron, vec3(.10, .088, .075), 1. - smoothstep(.006, .012 + fw, abs(mod(vP.x, 1.) - .5))); c = mix(c * .8, iron, (1. - smoothstep(.2, .205 + fw, dr)) * min(1., .5 / max(fw, .01))); } } // the drain before the halls
           if (near_ > 0.) { // what shows only from close by
          vec2 id = mod(cell, 173.), loc = vP - (cell + .5) * 6., e3 = 3. - abs(loc); float k1 = h31(id + 1.7), k2 = h31(id + 4.1), k3 = h31(id + 8.6), edge = min(e3.x, e3.y), ragged = n31(vP * 2.1), grit = n31(vP * 7.3);
          c *= 1. + (k3 - .5) * .13; // each slab was poured on its own day
          if (edge < .2) { c = mix(c, vec3(.05, .048, .045), .7 * near_ * smoothstep(.05 + .05 * ragged, .0, edge) * smoothstep(.45, .7, n31(vP * .4 + 11.))); // tar that ran over
          c = mix(c, vec3(.34, .295, .22), .55 * near_ * smoothstep(.16 * grit + .02, .0, edge - .012) * smoothstep(.5, .75, n31(vP * .23 + 3.))); // sand blown into the joints, and weeds that live on it
          c = mix(c, vec3(.075, .095, .03) * (.6 + .8 * grit), near_ * smoothstep(.06 + .09 * n31(vP * 19.), .0, edge) * smoothstep(.62, .8, n31(vP * .6 + 40.)) * step(.45, n31(vP * 13.))); }
          if (k3 > .70 || k3 < .11) {float a = k1 * 6.283, w = max(fw, .004); vec2 d = vec2(cos(a), sin(a)); float bend = (n31(vP * .9 + k2 * 40.) - .5) * 1.1 + (ragged - .5) * .28 + (grit - .5) * .07, cr = abs(dot(loc, d) + (k2 - .5) * 2.4 + bend), on = step(.70, k3); // a crack across
          float thin = .25 + .75 * smoothstep(.3, .7, n31(vP * 1.3 + 30.)), line = (1. - smoothstep(w * .5, w * 1.3 + .003, cr + (n31(vP * 23.) - .5) * .022)) * on * thin; c *= 1. - .1 * on * (1. - smoothstep(.0, .12, cr)); vec2 s_ = vec2(k1 < .5 ? 1. : -1., k2 < .5 ? 1. : -1.); float cut_ = abs(6. - dot(loc, s_) - .7 - k2 * .7 + (ragged - .5) * .3 + (grit - .5) * .1), broke = step(k3, .11); line = max(line, broke * (1. - smoothstep(w * .5, w * 1.6 + .006, cut_)));
          if (broke > .5 && 6. - dot(loc, s_) < .7 + k2 * .7) c *= .84; c = mix(c, vec3(.06, .057, .052), line * .8 * near_); }
          vec2 g2 = vP / .9, gi = floor(g2); float much = smoothstep(.56, .76, n31(vP * .085 + 21.)), h1 = h31(mod(gi, 191.)), h2 = h31(mod(gi, 191.) + 5.5); vec2 off = fract(g2) - .5 - (vec2(h1, h2) - .5) * .55; float rad = .03 + .2 * h2 * h2 * h2; if (length(off) < rad * 2. + .1 + fw && h31(mod(gi, 191.) + 9.1) < .12 + .5 * much) { float spot = (1. - smoothstep(rad * .45, rad * 1.15 + fw, length(off * vec2(1., .8 + .5 * h1)) + (grit - .5) * .09 + (n31(vP * 17.) - .5) * .05)); c = mix(c, c * vec3(.42, .40, .38), spot * .75 * near_); } // drips under parked machines
          if (vP.y > 185. && vP.y < 297.) { vec2 t2 = mod(cell, 2.); if (t2.x + t2.y < .5) { float r = length(loc); c = mix(c, c * vec3(.74, .58, .44), .6 * near_ * smoothstep(.42, .1, length(loc * vec2(1., .55) + vec2(0., .1)) + (grit - .5) * .16)); c = mix(c, vec3(.17, .155, .14), near_ * (1. - smoothstep(.095, .1 + fw, r))); pit = 1. - smoothstep(.065, .068 + fw, r); c = mix(c, vec3(.02), pit * near_); c = mix(c, vec3(.30, .27, .24), near_ * (1. - smoothstep(.009, .01 + fw, abs(loc.y))) * step(r, .07)); } } // rings to tie down and to earth, sunk in the slab
        }`}
        ${runway ? `float U = abs(vP.x), V = abs(vP.y), e = 1240. - U, w = max(fw * 1.2, .06); // e: metres from the near end
          float v1 = exp(-pow((V - 3.4) / 1.7, 2.)), touch = smoothstep(90., 260., e) * (1. - smoothstep(430., 900., e)), mark = smoothstep(.52, .9, n31(vec2(vP.x * .011 + 3., vP.y * 4.1)) * .62 + n31(vec2(vP.x * .05, vP.y * 9.)) * .38); // tyres leave black on both sides of the line where jets touch down; further on only a faint track
          float rub = touch * (v1 * (.5 + .9 * mark) + .55 * exp(-pow(V / 7.5, 2.)) * mark) + .16 * v1 * (.5 + mark); c *= 1. - .66 * clamp(rub, 0., 1.);
          float p = band(mod(vP.x + 15., 50.), 0., 30., w) * band(V, -1., .45, w) * step(95., e); // middle line
          p = max(p, band(V, 18.6, 19.5, w)); p = max(p, band(e, 6., 36., w) * band(mod(V - 1.8, 3.6), .0, 1.8, w) * band(V, 1.8, 17.9, w));
          p = max(p, band(e, 300., 345., w) * band(V, 5., 11., w)); p = max(p, band(mod(e, 150.), 0., 22.5, w) * step(140., e) * step(e, 480.) * (1. - step(290., e) * step(e, 340.)) * band(mod(V - 5., 3.), 0., 1.8, w) * band(V, 5., e < 200. ? 13.8 : 10.8, w));
          vec2 q = vec2(vP.y * (vP.x < 0. ? -1. : 1.), e - 48.); if (abs(q.x) < 9. && q.y > 0. && q.y < 18.) p = max(p, texture2D(digits, vec2((q.x / 18. + .5 + (vP.x < 0. ? 0. : 1.)) * .5, q.y / 18.)).a);
          p *= .55 + .5 * n31(vP * 2.3) * n31(vP * .7 + 3.) + .25 * n31(vP * 9.); p *= 1. - .55 * clamp(rub, 0., 1.); c = mix(c, vec3(.74, .73, .69), clamp(p, 0., .93));` : ''}
        // rain: the concrete darkens, water stands in the low places
        if (uDay.y > 0.) { float low = n31(vP * .055 + 9.) * .6 + n31(vP * .19 + 2.) * .4; gPool = smoothstep(.56, .68, low) * smoothstep(.5, 1., uDay.y); c *= 1. - (.42 + .18 * gPool) * uDay.y; }
        diffuseColor.rgb = c;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, mix(.42, .06, gPool), uDay.y);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, uDay.y * mix(.55, .985, gPool)));');
    }, `slab${runway}${tone}`);
    const rw = new THREE.PlaneGeometry(2480, 40, 62, 1).rotateX(-Math.PI / 2), rm = new THREE.Mesh(rw, slab(true, .62)); rm.receiveShadow = true; rm.renderOrder = -.9; g.add(rm);
    const flats = this.flats; const old = slab(false, .74), fresh = slab(false, 1.02), lay = (pts: (readonly [number, number])[], m: THREE.Material, hole?: [number, number][], order = -1) => { flats.push({ p: pts }); const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v))); if (hole) s.holes.push(new THREE.Path(hole.map(([u, v]) => new THREE.Vector2(u, v)))); const sg = this.fine(new THREE.ShapeGeometry(s)).rotateX(-Math.PI / 2), up = sg.getAttribute('position'); sg.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: up.count }, (_, i) => [up.getX(i), up.getZ(i)]).flat(), 2)); sg.computeVertexNormals(); const q = new THREE.Mesh(sg, m); q.receiveShadow = true; q.renderOrder = order; g.add(q); };
    for (const p of PAVE) lay(p.map(([x, y]) => px(x, y)), old);
    for (const s of [-1, 1]) { flats.push({ p: [[-1242, s * 19.8], [1242, s * 19.8], [1242, s * 32], [-1242, s * 32]] }); const e = new THREE.PlaneGeometry(2484, 12.2, 62, 1).rotateX(-Math.PI / 2).translate(0, 0, s * 25.9), q = new THREE.Mesh(e, old), at = e.getAttribute('position'); e.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getZ(i)]).flat(), 2)); q.receiveShadow = true; q.renderOrder = -1.005; g.add(q); } /* shoulders: in the picture the concrete is some 65 m wide, the runway itself is 40 */ for (const p of BAYS) lay(p.map(([x, y]) => px(x, y)), fresh); lay(STAND.map(([x, y]) => px(x, y)), old);
    for (const p of DRIVES) lay(p, old, undefined, -1.01); // from the shelters' doors to their taxiway
    for (const [w, p] of WAYS) { flats.push({ p: p.map(([x, y]) => px(x, y)), w }); const q = new THREE.Mesh(this.ribbon(p.map(([x, y]) => px(x, y)), w), w > 30 ? fresh : old); q.receiveShadow = true; q.renderOrder = -1; g.add(q); }
    // the hangar's own forecourt and the yellow line to the runway
    lay([[-945, 300], [-855, 300], [-855, 430], [-945, 430]], old, [[HANGAR.u - 39, HANGAR.v - 16], [HANGAR.u - 39, HANGAR.v + 16], [HANGAR.u + 39, HANGAR.v + 16], [HANGAR.u + 39, HANGAR.v - 16]], -1.02); // the hangar has its own floor
    { const a = Math.atan2(113, 302), c = Math.cos(a), q = Math.sin(a); lay([[-166, -25], [166, -25], [166, 22], [-166, 22]].map(([x, y]) => [-61 + x * c - y * q, 611 + x * q + y * c] as const), old); } // under the white roof
    lay([[-857, 326], [-812, 326], [-812, 413], [-857, 413]], old);
    const yellow = inAir(new THREE.MeshStandardMaterial({ color: 0xf2b210, roughness: .7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16, ...LAID }), (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = vec2(position.x, -position.z); transformed.y += distance(cameraPosition, (modelMatrix * vec4(position, 1.)).xyz) * .0015;'); 
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vY;\n${MARKS}`).replace('#include <color_fragment>', `{ float f = 1. - smoothstep(.01, .08, max(fwidth(vY.x), fwidth(vY.y))), a = n31(vY * 11.) * .55 + n31(vY * 37.) * .45, b = n31(vY * .6); diffuseColor.rgb *= .82 + .24 * b; vec3 old_ = vec3(.30, .285, .25) * (.8 + .4 * a); diffuseColor.rgb = mix(diffuseColor.rgb, old_, max(smoothstep(.60, .74, a + .22 * b - .08) * .8 * f, .10)); vec2 q = abs(fract(vY / 6.) - .5) * 6.; diffuseColor.rgb *= 1. - .6 * f * smoothstep(2.975, 2.99, max(q.x, q.y)); }`); // worn by tyres and sun, and cracked over the joints
    }, 'line');
    for (const r of ROUTES) { const q = new THREE.CatmullRomCurve3(r.map(([u, v]) => new THREE.Vector3(u, v, 0)), false, 'centripetal').getSpacedPoints(190), l = new THREE.Mesh(this.ribbon(q.map((p) => [p.x, p.y] as const), .42), yellow); l.receiveShadow = true; l.renderOrder = -.8; g.add(l); }
    // where jets have rolled for years: three dark, broken bands beside the line
    const worn = inAir(new THREE.MeshBasicMaterial({ color: 0x15140f, blending: THREE.CustomBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12, ...LAID }), (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 way; varying vec3 vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = way; transformed.y += distance(cameraPosition, (modelMatrix * vec4(position, 1.)).xyz) * .0013;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vY;\n${MARKS}`).replace('#include <color_fragment>', `{ float x = abs(vY.x) + (n31(vec2(vY.y * .05, 3.)) - .5) * .5, f = fwidth(vY.x), k = exp(-pow((x - 2.1) / (.24 + f), 2.)) + .55 * exp(-pow((x - 2.75) / (.3 + f), 2.)) + .45 * exp(-pow((x - .42) / (.16 + f), 2.)); k *= .3 + 1.1 * n31(vec2(vY.y * .11, vY.x * 1.3)) * (.6 + .7 * n31(vec2(vY.y * .8, vY.x * 6.))); diffuseColor.a = clamp(k, 0., 1.) * .22 * smoothstep(0., 8., min(vY.y, vY.z - vY.y)) * (1. - .5 * uDay.y); }`);
    }, 'worn');
    for (const [i, r] of ROUTES.entries()) { const all = new THREE.CatmullRomCurve3(r.map(([u, v]) => new THREE.Vector3(u, v, 0)), false, 'centripetal').getSpacedPoints(190), q = this.ribbon((i === 1 ? all : all.slice(0, 50)).map((p) => [p.x, p.y] as const), 8), P = q.getAttribute('position'), W: number[] = []; let run = 0; for (let k = 0; k < P.count; k += 2) { if (k) run += Math.hypot((P.getX(k) + P.getX(k + 1) - P.getX(k - 1) - P.getX(k - 2)) / 2, (P.getZ(k) + P.getZ(k + 1) - P.getZ(k - 1) - P.getZ(k - 2)) / 2); W.push(-4, run, 0, 4, run, 0); } for (let k = 2; k < W.length; k += 3) W[k] = run; q.setAttribute('way', new THREE.Float32BufferAttribute(W, 3)); const m = new THREE.Mesh(q, worn); m.renderOrder = -.85; g.add(m); }
    { const [hu, hv] = [-1230, 52]; for (const o of [0, .6, 1.5, 2.1]) { const dash = o > 1; const l: THREE.BufferGeometry[] = []; for (let i = -8; i < 8; i++) { const q = new THREE.PlaneGeometry(dash ? .55 : 1.02, .22).rotateX(-Math.PI / 2); q.translate(hu + i + .5, 0, -(hv - o)); l.push(q); } for (const q of l) { const m = new THREE.Mesh(q, yellow); m.renderOrder = -.8; g.add(m); } } }
    { // the paving's place in depth, a little above the land and below all that lies on it: the land is not painted where the paving will cover it
      const all = g.children.filter((o) => { const m = (o as THREE.Mesh).material; return m === old || m === fresh || o === rm; }) as THREE.Mesh[], k = mergeGeometries(all.map((m) => { const q = new THREE.BufferGeometry(), s = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry; m.updateMatrix(); q.setAttribute('position', s.getAttribute('position').clone()); return q.applyMatrix4(m.matrix); }))!;
      // It has the plain colour of concrete in this light: along the far edges a dot of the picture may belong to the bed and not to the paving, and would stay black.
      const b = new THREE.ShaderMaterial({ uniforms: air, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 12, ...GROUND, // far off it lifts as the paving does, or a thin gap shows along the near edge; its colour is worked out at the corners, which is enough
        vertexShader: `varying vec3 c; ${AIR}\nvoid main() { vec3 p = (modelMatrix * vec4(position, 1.)).xyz; p.y += max(0., distance(cameraPosition, p) * .0011 - .015); c = hazed(vec3(.275, .254, .209) * (uBeam * uDay.x * 1.5 + uVault * .8) * (1. - .45 * uDay.y), cameraPosition, p); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
        fragmentShader: 'varying vec3 c; void main() { gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
      const q = this.bed = new THREE.Mesh(k, b); q.renderOrder = -3; g.add(q); }
    this.lights(g); this.sockAt(g); g.add(edges([...flats, { p: [[-1240, 0], [1240, 0]], w: 40 }])); this.site = new Site(this.glow()); g.add(this.site.group); this.site.grow(flats);
    // ---- hangar
    this.hallDay = hall; this.hangar = hg; hg.position.set(HANGAR.u, .0, -HANGAR.v); hg.rotation.y = Math.PI; g.add(hg); await this.shop.load();
    const lm = THREE.ShaderChunk.lights_fragment_maps.replace('vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );', 'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv ); lightMapTexel.rgb *= lightMapTexel.rgb;');
    light.channel = lightF.channel = 1; const done = new Set<THREE.Material>(); const mats: Record<string, THREE.MeshStandardMaterial> = {
      floor: new THREE.MeshStandardMaterial({ map: floor, roughnessMap: floorR, roughness: 1, envMapIntensity: 1 }), wall: new THREE.MeshStandardMaterial({ map: con, color: 0xc9cec8, roughness: .8, envMapIntensity: 0, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), sheet: new THREE.MeshStandardMaterial({ map: sheet, normalMap: sheetN, color: 0xb9c0c2, roughness: .6, envMapIntensity: 0, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }),
      steel: new THREE.MeshStandardMaterial({ color: 0x7f8a8e, roughness: .55, envMapIntensity: 0 }), yellow: new THREE.MeshStandardMaterial({ color: 0xd8a010, roughness: .6, envMapIntensity: 0 }), red: new THREE.MeshStandardMaterial({ color: 0xa31612, roughness: .4, envMapIntensity: 0 }), door: new THREE.MeshStandardMaterial({ color: 0x6f8088, roughness: .55, envMapIntensity: 0 }), lamp: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4de, emissiveIntensity: 7 }) };
    for (const t of [floor, floorR]) { t.repeat.set(1 / 13, 1 / 13); } sheet.repeat.set(.5, .5); sheetN.repeat.set(1, 1);
    hg.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const k = (m.material as THREE.Material).name, q = mats[k]; if (k !== 'lamp' && !done.has(q)) { q.lightMap = k === 'floor' ? lightF : light; q.lightMapIntensity = 4 * 2.5 * Math.PI * .86; q.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', lm); if (k === 'floor') s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 f = abs(fract(vMapUv * 13. / 6.) - .5); float j = smoothstep(.494, .4985, max(f.x, f.y)); diffuseColor.rgb *= 1. - .5 * j; float d = abs(abs(mod(vMapUv.x * 13. + 13., 26.) - 13.)); float y = step(abs(d), .11); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .36, .02), y * .8); }'); if (k === 'steel' || k === 'yellow' || k === 'door' || k === 'red') used(s); if (k === 'wall') cast(s); }; q.customProgramCacheKey = () => 'hg' + k; } if (!done.has(q)) { done.add(q); misty(q); if (k === 'sheet' || k === 'wall' || k === 'door') { const c = world(HANGAR.u, HANGAR.v, 2), out = (n: string) => `smoothstep(.0, .2, dot(${n}, normalize(vLit - vec3(${c.x.toFixed(1)}, ${c.y.toFixed(1)}, ${c.z.toFixed(1)}))))`, own = q.onBeforeCompile; q.onBeforeCompile = (s, r) => { own.call(q, s, r); s.fragmentShader = s.fragmentShader.replace('lightMapTexel.rgb *= lightMapTexel.rgb;', `lightMapTexel.rgb *= lightMapTexel.rgb; if (uNight.y > .5) lightMapTexel.rgb *= 1. - ${out('inverseTransformDirection(normal, viewMatrix)')};`); }; lit(q, out('vN')); } /* a sheet has one baked light for both sides: that of the inside */ /* the masts light only the outside */ if (k !== 'lamp') this.baked.push([q, q.lightMap!]); } if (k === 'floor') this.floors.add(q); m.material = q; if (k === 'steel' || k === 'red' || k === 'yellow') this.frames.push(m); m.castShadow = k === 'sheet' || k === 'door' || k === 'wall'; m.receiveShadow = true; });
    this.join(g); hg.add(this.shop.group); return this;
  }
  /** In the garage the walls, posts and boxes between the eye and the jet are left away: all that lies before this plane. */
  cut(p: THREE.Plane | null) {
    if (!p) { if (this.sliced) for (const m of this.sliced) { m.clippingPlanes = null; } if (this.sliced?.length) this.sliced = null; return; }
    this.knife.copy(p); if (this.sliced) return; const all = new Set<THREE.Material>(); this.hangar.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && !this.floors.has(m)) all.add(m); }); this.sliced = [...all]; for (const m of this.sliced) m.clippingPlanes = [this.knife];
  }
  bed!: THREE.Mesh;
  private frames: THREE.Mesh[] = [];
  private knife = new THREE.Plane(); private sliced: THREE.Material[] | null = null; private floors = new Set<THREE.Material>();
  /** Hundreds of small boxes that never move are drawn at once, one picture for each material: a phone counts the calls. */
  private join(g: THREE.Group) {
    const sets = new Map<string, THREE.Mesh[]>(); for (const o of g.children) { const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || m === this.sock || m.children.length || Array.isArray(m.material)) continue; const k = [(m.material as THREE.Material).uuid, m.castShadow, m.receiveShadow, m.renderOrder, Object.keys(m.geometry.attributes).sort()].join(); sets.set(k, [...(sets.get(k) ?? []), m]); }
    for (const l of sets.values()) { if (l.length < 3) continue; const q = mergeGeometries(l.map((m) => { m.updateMatrix(); return (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix); })); if (!q) continue; const a = l[0], n = new THREE.Mesh(q, a.material); n.castShadow = a.castShadow; n.receiveShadow = a.receiveShadow; n.renderOrder = a.renderOrder; for (const m of l) { g.remove(m); m.geometry.dispose(); } g.add(n); }
  }
  private baked: [THREE.MeshStandardMaterial, THREE.Texture][] = []; private dark = false; private shade: [THREE.Texture, THREE.Texture] | null = null;
  /** After dark the hangar is lit by its own lamps alone: a second baked light (tools/hangar.py --night), loaded when it is first needed. True if anything changed. */
  async hour() {
    const on = now.time.lamps > 0; if (on === this.dark) return false; if (on && !this.shade) { this.shade = await Promise.all([tex('land/hangar-light-night.webp'), tex('land/hangar-floor-night.webp')]); for (const t of this.shade) t.channel = 1; if (on !== now.time.lamps > 0) return false; }
    this.dark = on; for (const [m, day] of this.baked) { m.lightMap = on ? this.shade![this.floors.has(m) ? 1 : 0] : day; m.lightMapIntensity = 4 * 2.5 * Math.PI * .86 * (on ? LAMPS : 1); } return true;
  }
  /** What shiny things inside the hangar see round them. */
  look(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.probe?.dispose(); const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(.3, 6000, rt); cam.position.copy(world(HANGAR.u + 8, HANGAR.v - 4, 2.2)); scene.add(cam); const tm = gl.toneMapping; gl.toneMapping = THREE.NoToneMapping; gl.shadowMap.needsUpdate = true; cam.update(gl, scene); gl.toneMapping = tm; scene.remove(cam);
    const g = new THREE.PMREMGenerator(gl); const t = g.fromCubemap(rt.texture).texture; rt.dispose(); g.dispose(); return this.worn(t);
  }
  /** What shines in the hangar by day, taken beforehand (tools/hall.cjs): to take it anew, half of all shaders are built once more, only for that. */
  lookDay() {
    const b = this.hallDay.image as ImageBitmap, [, c] = canvas(b.width, b.height), one = THREE.DataUtils.toHalfFloat(1), l = Uint16Array.from({ length: 256 }, (_, i) => THREE.DataUtils.toHalfFloat((Math.exp(i / 255 * HALLTOP) - 1) / 50)); c.drawImage(b, 0, 0);
    const level = (y: number, n: number) => Array.from({ length: 6 }, (_, k) => { const d = c.getImageData(k * n, y, n, n).data, o = new Uint16Array(d.length); for (let i = 0; i < d.length; i += 4) { o[i] = l[d[i]]; o[i + 1] = l[d[i + 1]]; o[i + 2] = l[d[i + 2]]; o[i + 3] = one; } return new THREE.DataTexture(o, n, n, THREE.RGBAFormat, THREE.HalfFloatType); }), all: THREE.DataTexture[][] = []; for (let n = b.width / 6, y = 0; n >= 8; y += n, n /= 2) all.push(level(y, n));
    const t = new THREE.CubeTexture(all[0] as unknown as HTMLImageElement[], THREE.CubeReflectionMapping, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearMipmapLinearFilter, THREE.RGBAFormat, THREE.HalfFloatType); t.mipmaps = all.slice(1).map((e) => ({ image: e })) as unknown as typeof t.mipmaps; t.generateMipmaps = false; t.isPMREMTexture = true; t.needsUpdate = true; return this.worn(t);
  }
  private worn(t: THREE.Texture) {
    this.probe = t; this.hangar.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.map && m.roughnessMap) { m.envMap = this.probe; m.needsUpdate = true; } }); this.shop.look(this.probe, 2.3); return this.probe;
  }
  /** Cuts faces until no side is longer than 26 m: they lift by distance at their corners, and a long face would float over what lies flat beside it. */
  private fine(g: THREE.BufferGeometry) {
    const n = g.index ? g.toNonIndexed() : g, p = n.getAttribute('position'), P: number[] = []; type C = [number, number, number]; const at = (i: number): C => [p.getX(i), p.getY(i), p.getZ(i)], d = (a: C, b: C) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mid = (a: C, b: C): C => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const go = (a: C, b: C, c: C) => { const x = d(a, b), y = d(b, c), z = d(c, a), m = Math.max(x, y, z); if (m <= 26) { P.push(...a, ...b, ...c); return; } if (m === x) { const q = mid(a, b); go(a, q, c); go(q, b, c); } else if (m === y) { const q = mid(b, c); go(a, b, q); go(a, q, c); } else { const q = mid(c, a); go(a, b, q); go(q, b, c); } };
    for (let i = 0; i < p.count; i += 3) go(at(i), at(i + 1), at(i + 2)); const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return r;
  }
  private ribbon(p: (readonly [number, number])[], w: number) {
    const P: number[] = [], I: number[] = []; let n = 0; const q: (readonly [number, number])[] = []; p.forEach((a, i) => { if (i) { const b = p[i - 1], k = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 26); for (let j = 1; j < k; j++) q.push([b[0] + (a[0] - b[0]) * j / k, b[1] + (a[1] - b[1]) * j / k]); } q.push(a); });
    for (let i = 0; i < q.length; i++) { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); P.push(q[i][0] - dy / l * w / 2, 0, -(q[i][1] + dx / l * w / 2), q[i][0] + dy / l * w / 2, 0, -(q[i][1] - dx / l * w / 2)); if (i) { I.push(n - 2, n - 1, n, n, n - 1, n + 1); } n += 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((_, i) => i % 3 === 2 ? [P[i - 2], P[i]] : []), 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  private lights(g: THREE.Group) {
    const P: number[] = [], C: number[] = [], add = (u: number, v: number, y: number, c: [number, number, number]) => { P.push(u, y, -v); C.push(...c); };
    for (let u = -1240; u <= 1240; u += 60) for (const s of [-1, 1]) add(u, s * 21.5, .35, [1, .95, .8]); for (let v = -18; v <= 18; v += 3) { for (const s of [-1, 1]) add(s * 1243, v, .3, [2, 2, 2]); } // green for the one who comes, red for the one who leaves
    for (const s of [-1, 1]) for (let d = 60; d <= 720; d += 60) for (const v of d === 300 ? [-12, -9, -6, -3, 0, 3, 6, 9, 12] : [-1.5, 0, 1.5]) add(s * (1240 + d), v, 1, [1, .96, .85]);
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.add(new THREE.Points(q, near(new THREE.ShaderMaterial({ uniforms: { uMist: sheet.uMist, uNight: sheet.uNight }, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform vec4 uMist; uniform vec2 uNight; varying vec3 c; varying float dim, haze; void main() { dim = exp(-uMist.x * .34 * distance(cameraPosition, (modelMatrix * vec4(position, 1.)).xyz)); /* a lamp pierces mist three times as far as other things */ c = color; if (c.r > 1.5) c = ((inverse(modelMatrix) * vec4(cameraPosition, 1.)).x - position.x) * position.x > 0. ? vec3(.1, 1., .35) : vec3(1., .12, .08); vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; vec4 mvPosition = p;\n#include <fog_vertex>\n float m_ = smoothstep(0., 2e-3, uMist.x); gl_PointSize = clamp(900. / -p.z, 1.6, 9.) * (1. + 2.6 * m_); haze = m_; dim *= (1. + .3 * m_) * (1. + .6 * uNight.y); { float w_ = min(1., 2600. / -p.z); dim *= mix(w_ * w_, 1., max(m_, uNight.y)); } /* by day a lamp is lost in the sunlit concrete a few km away; a point cannot get smaller than a dot, so it gets weaker */ gl_PointSize *= 1. + uNight.y * (.15 + .55 * smoothstep(300., 1500., -p.z)); // in mist they are turned up and wear a halo\n }', fragmentShader: 'varying vec3 c; varying float dim, haze; void main() { float r = length(gl_PointCoord - .5) * 2., soft = max(0., 1. - r); /* mist: a small bright heart in a wide faint glow */ float a = mix(smoothstep(1., .1, r), smoothstep(.32, .05, r) + .30 * soft * soft, haze); gl_FragColor = vec4(c * 1.2, dim * .75 * a); }' }))));
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(.07, .12, .34, 8), inAir(new THREE.MeshStandardMaterial({ color: 0xc98f1c, roughness: .6 })), 84); const M = new THREE.Matrix4(); let i = 0; for (let u = -1240; u <= 1240; u += 60) for (const s of [-1, 1]) post.setMatrixAt(i++, M.makeTranslation(u, .17, -s * 21.5)); post.count = i; post.frustumCulled = false; g.add(post);
    // slope lamps: red below the path of 3 degrees, white above
    for (const s of [1, -1]) { const m: THREE.MeshBasicMaterial[] = []; for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.9, .45, 1.1), inAir(new THREE.MeshStandardMaterial({ color: 0xc06a14 }))); const u = -s * (1240 - 330), v = s * (35 + k * 9); b.position.set(u, .55, -v); g.add(b); const a = new THREE.MeshBasicMaterial({ color: 0xff2010, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: this.glow(), toneMapped: false }); const l = new THREE.Sprite(a as unknown as THREE.SpriteMaterial); (l as THREE.Object3D & { material: unknown }).material = new THREE.SpriteMaterial({ map: this.glow(), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, sizeAttenuation: false }); near(l.material as THREE.Material); l.scale.setScalar(.0085); l.position.set(u - s * .7, .6, -v); g.add(l); l.material.userData.l = l; m.push((l as THREE.Sprite).material as unknown as THREE.MeshBasicMaterial); } this.papi.push({ at: world(-s * (1240 - 330), 0, .6), dir: new THREE.Vector3(-s * Math.cos(A), 0, s * Math.sin(A)), m }); }
  }
  private glowT: THREE.Texture | null = null;
  glow() { if (this.glowT) return this.glowT; const [c, d] = canvas(64, 64), r = d.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); d.fillStyle = r; d.fillRect(0, 0, 64, 64); return this.glowT = new THREE.CanvasTexture(c); }
  private sockAt(g: THREE.Group) {
    const so = new THREE.Mesh(new THREE.CylinderGeometry(.26, .48, 3, 14, 5, true).translate(0, 1.6, 0), inAir(new THREE.MeshStandardMaterial({ color: 0xe8641a, roughness: .9, side: THREE.DoubleSide }))), pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .09, 6.5, 10).translate(0, 3.25, 0), inAir(new THREE.MeshStandardMaterial({ color: 0xd9d5ca, roughness: .7 }))); pole.position.set(-1060, 0, 60); g.add(pole);
    so.position.set(-1060, 6.3, 60); so.rotation.set(0, .5, -1.25); this.sock = so; g.add(so);
  }
  update(eye: THREE.Vector3, t: number, cam?: THREE.Camera) {
    { const h = world(HANGAR.u, HANGAR.v); { const d = Math.hypot(eye.x - h.x, eye.y, eye.z - h.z); for (const m of this.frames) m.visible = d < 750; /* rods thinner than a point from there */ } this.shop.group.visible = Math.hypot(eye.x - h.x, eye.y, eye.z - h.z) < 600; const [u, v] = field(eye); this.shop.near(u - HANGAR.u, v - HANGAR.v); } // small things in the hangar are not drawn from afar
    for (const p of this.papi) { const d = eye.clone().sub(p.at), pale = faint(d.length(), 6000), on = d.x * p.dir.x + d.z * p.dir.z, e = Math.atan2(d.y - 3.2, Math.hypot(d.x, d.z)) * 57.3; p.m.forEach((m, k) => { m.visible = on > 0; const w = clamp((e - (3.5 - k * .33)) / .06 + .5); m.color.setRGB(1.4, .12 + w * 1.25, .06 + w * 1.15).multiplyScalar(Math.exp(-sheet.uMist.value.x * .34 * d.length()) * pale * pale); (m.userData.l as THREE.Sprite).scale.setScalar(clamp(10 / d.length(), .0026, .0085) * pale); /* no wider than the 9 m from one lamp to the next, or the four run together into white */ }); }
    // it hangs in still air and stands straight out from about 8 m/s
    if (this.sock) { const { x, z } = this.wind, k = clamp(Math.hypot(x, z) / 8); this.sock.rotation.set(0, Math.atan2(-z, x) - A + Math.sin(t * .9) * .09, -Math.PI + k * Math.PI / 2 + (Math.sin(t * 2.1) * .07 + Math.sin(t * 3.7) * .04) * (.4 + k)); }
    this.site.update(t, eye, cam);
  }
}
