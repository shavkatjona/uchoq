import * as THREE from 'three';
import { PHONE, canvas, clamp, rng } from '../util';
import { inAir } from './sky';
import { ROADS } from './moves';

/** Grass that stands up, only round the eye and only on the airfield: blades without a picture, moved along with the eye by the shader. Where it grows is read from the satellite picture, less the paving. */
const U0 = -1600, V0 = -160, W = 3200, H = 1000, NX = 2048, NY = 640, R = PHONE ? 12 : 20, STEP = PHONE ? .5 : .34;
export type Flat = { p: (readonly [number, number])[]; w?: number };
export class Blades {
  mesh!: THREE.Mesh; private u = { time: { value: 0 }, eye: { value: new THREE.Vector3() }, lawn: { value: null as THREE.Texture | null } };
  /** near: the picture of the 10 km round the field; flats: outlines (or lines of a width) in u and v that are paved; foot: houses. */
  make(near: THREE.Texture, toWorld: (u: number, v: number) => { x: number; z: number }, flats: Flat[], foot: readonly (readonly [number, number, number, number, number])[]) {
    const [c, d] = canvas(NX, NY), s = NX / W, im = near.image as CanvasImageSource & { width: number; height: number }, n = im.width, k = 10240 / n, o = toWorld(U0, V0), a = toWorld(U0 + 1, V0), b = toWorld(U0, V0 + 1), ax = a.x - o.x, az = a.z - o.z, bx = b.x - o.x, bz = b.z - o.z;
    // picture dot → world → u, v → this canvas: the two axes are square to each other, so the way back is the transpose
    d.setTransform(k * ax * s, k * bx * s, k * az * s, k * bz * s, ((-5120 - o.x) * ax + (-5120 - o.z) * az) * s, ((-5120 - o.x) * bx + (-5120 - o.z) * bz) * s); d.imageSmoothingQuality = 'high'; d.drawImage(im, 0, 0); d.setTransform(1, 0, 0, 1, 0, 0); const q = d.getImageData(0, 0, NX, NY), l = (v: number) => (v / 255) ** 2.2;
    for (let i = 0; i < q.data.length; i += 4) { const g = clamp((l(q.data[i + 1]) - Math.max(l(q.data[i]), l(q.data[i + 2]) * 1.25) + .012) / .047), v = 75 + 180 * g; q.data[i] = q.data[i + 1] = q.data[i + 2] = v; } d.putImageData(q, 0, 0);
    d.setTransform(s, 0, 0, s, -U0 * s, -V0 * s); d.fillStyle = d.strokeStyle = '#000'; const line = (p: Flat['p']) => { d.beginPath(); p.forEach(([u, v], i) => i ? d.lineTo(u, v) : d.moveTo(u, v)); }; for (const f of [...flats, ...ROADS, { p: [[-1242, 0], [1242, 0]], w: 43 } as Flat]) { line(f.p); if (f.w) { d.lineWidth = f.w; d.stroke(); } else { d.closePath(); d.fill(); } } for (const [u, v, y, w, e] of foot) { d.save(); d.translate(u, v); d.rotate(y); d.fillRect(-w / 2 - .8, -e / 2 - 1.6, w + 1.6, e + 2.4); d.restore(); }
    { const e = d.getImageData(0, 0, NX, NY).data; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) if (e[(j * NX + i) * 4] > 40) this.some[(j >> 1) * (NX >> 1) + (i >> 1)] = 1; }
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; this.u.lawn.value = t;
    const r = rng(3), P: number[] = [], B: number[] = [], m = Math.floor(2 * R / STEP); // root, then: which corner, height, lean, tone
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = (i + r()) * STEP, z = (j + r()) * STEP, rank = r(), tone = r(); for (let e = 0; e < (PHONE ? 4 : 5); e++) { const g = r() * 6.283, h = .45 + r() * .55, lean = .2 + r() * .55, rx = x + (r() - .5) * .3, rz = z + (r() - .5) * .3; for (const q of [-1, 1, 0]) { P.push(rx, q, rz); B.push(g, h, lean, Math.floor(rank * 100) + tone * .99); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('blade', new THREE.Float32BufferAttribute(B, 4)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => +(i % 3 === 1)), 3));
    this.mesh = new THREE.Mesh(g, inAir(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), (s) => {
      Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform float time; uniform vec3 eye; uniform sampler2D lawn; attribute vec4 blade; varying vec3 vC; float h22(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n22(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h22(i), h22(i + vec2(1, 0)), f.x), mix(h22(i + vec2(0, 1)), h22(i + vec2(1, 1)), f.x), f.y); }`).replace('#include <begin_vertex>', `vec3 transformed; { float L = ${(m * STEP).toFixed(3)}; vec2 p = mod(position.xz - eye.xz, L) - L * .5 + eye.xz; float d = distance(p, eye.xz), grow = texture2D(lawn, vec2((p.x - ${U0.toFixed(1)}) / ${W.toFixed(1)}, (-p.y - ${V0.toFixed(1)}) / ${H.toFixed(1)})).r, rank = floor(blade.w) * .01, tone = fract(blade.w), tip = 1. - abs(position.y);
          float patch_ = n22(p * .23 + 50.), tall = blade.y * mix(.07, .24, smoothstep(.25, .9, grow)) * (.55 + .9 * patch_) * (1. + 1.2 * step(.97, tone)); tall *= step(rank, grow * (1. + .8 * patch_)) * smoothstep(.05, .28, grow) * (1. - smoothstep(${(R * .55).toFixed(1)}, ${(R * .97).toFixed(1)}, d)) * (1. - smoothstep(5., 11., eye.y)) * smoothstep(.5, 1.1, length(vec3(p.x, 0., p.y) - eye));
          vec2 a = vec2(cos(blade.x), sin(blade.x)); float w = (.0035 + .0011 * d) * step(1e-4, tall), gust = sin(time * 1.7 + p.x * .35 + p.y * .2) * .5 + sin(time * 4.3 + p.x * 1.9 + blade.x) * .25;
          transformed = vec3(p.x, 0., p.y) + vec3(-a.y, 0., a.x) * position.y * w + tip * (vec3(a.x, 0., a.y) * tall * blade.z + vec3(.9, 0., .5) * gust * tall * .22 + vec3(0., tall, 0.)); transformed.y -= (1. - tip) * .02;
          float dry = smoothstep(.45, .9, n22(p * .09 + 11.) * .5 + tone * .5 + .25 * (1. - grow)); vC = mix(mix(vec3(.060, .085, .018), vec3(.115, .135, .035), tone), vec3(.27, .225, .11), dry) * (.45 + .85 * tip); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;').replace('#include <color_fragment>', 'diffuseColor.rgb = vC * (1. - .25 * uDay.y);').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= .2; material.specularF90 = .1;');
    }, 'blades')); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; return this.mesh;
  }
  /** Which squares of 3 m have any grass: in the middle of the runway or the apron nothing is drawn at all. */
  private some = new Uint8Array((NX >> 1) * (NY >> 1));
  private grassy(u: number, v: number) { const s = NX / W / 2, i = Math.floor((u - U0) * s), j = Math.floor((v - V0) * s), r = Math.ceil(R * .8 * s); for (let b = Math.max(0, j - r); b <= Math.min((NY >> 1) - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min((NX >> 1) - 1, i + r); a++) if (this.some[b * (NX >> 1) + a] && Math.hypot(Math.max(0, a / s + U0 - u, u - (a + 1) / s - U0), Math.max(0, b / s + V0 - v, v - (b + 1) / s - V0)) < R * .9) return true; return false; }
  /** eye in the field's own axes. */
  update(t: number, eye: THREE.Vector3) { if (!this.mesh) return; this.mesh.visible = eye.y < 11 && eye.x > U0 && eye.x < U0 + W && -eye.z > V0 && -eye.z < V0 + H && this.grassy(eye.x, -eye.z); this.u.time.value = t; this.u.eye.value.copy(eye); }
}
