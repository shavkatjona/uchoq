import * as THREE from 'three';
import { canvas, clamp, rng, smooth } from '../util';
import type { Flight } from '../sim/flight';
import type { JetId } from './model';
import { AIR, air, SUN, SUNLIGHT } from '../world/sky';

/** What a jet leaves in the air: mist over the wing in a hard pull, whirls from the roots and the tips, the cloud near the speed of sound, a white trail high up, smoke of the tyres.
    Shapes follow photographs of these jets; how much load it takes is a judgement for a damp spring morning. */
interface Look { /** Over each wing: inner and outer edge, each with its front and back, and the height */ wing: [number, number, number, number, number, number, number]; /** Where the whirl begins, and where it is at the tail */ root: [number, number, number]; end: [number, number, number]; pipes: [number, number, number][]; middle: number; wide: number }
const LOOKS: Record<JetId, Look> = {
  f35: { wing: [1.1, 5.9, 11.1, 4.9, 8.3, 10.1, .34], root: [1.0, .30, 5.3], end: [1.5, 1.15, 13.2], pipes: [[0, 0, 14.6]], middle: 9.3, wide: 4.6 },
  f22: { wing: [1.5, 7.6, 14.2, 6.2, 11.9, 12.9, .36], root: [1.25, .34, 6.6], end: [1.9, 1.35, 16], pipes: [[-.84, .04, 17.3], [.84, .04, 17.3]], middle: 11.4, wide: 5.6 },
  f14: { wing: [1.2, 7.3, 13.4, 5.2, 10.9, 13.3, .66], root: [.95, .62, 6.0], end: [1.9, 1.5, 15.5], pipes: [[-1.4, -.08, 17.7], [1.4, -.08, 17.7]], middle: 11.4, wide: 5.4 },
};
const WHITE = `vec3(1., .975, .94) * ${(SUNLIGHT * .30).toFixed(2)}`, SHADE = `vec3(.50, .56, .66) * ${(SUNLIGHT * .17).toFixed(2)}`;
let grain: THREE.Texture | null = null;
/** A soft torn ball: how dense in alpha. */
function puff() {
  if (grain) return grain; const r = rng(5), [c, d] = canvas(128, 128);
  for (let i = 0; i < 90; i++) { const a = r() * 6.28, q = r() ** .7 * 32, x = 64 + Math.cos(a) * q, y = 64 + Math.sin(a) * q, s = 9 + r() * 16, g = d.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(255,255,255,.17)'); g.addColorStop(1, 'rgba(255,255,255,0)'); d.fillStyle = g; d.fillRect(0, 0, 128, 128); }
  return grain = new THREE.CanvasTexture(c);
}
const FRAG = `varying vec2 v, q; varying vec3 w, up; varying float a; uniform sampler2D map; uniform vec3 tint;\n${AIR}
  void main() { float m = texture2D(map, v).a; m = smoothstep(.04, .62, m) * (1. - smoothstep(.55, 1., length(q))) * a; if (m < .004) discard; float l = clamp(.55 + .45 * dot(up, uSun), 0., 1.); vec3 c = mix(${SHADE}, ${WHITE}, l) * tint; gl_FragColor = vec4(hazed(c, cameraPosition, w), m);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
/** Turns a square to the eye, each by an angle of its own; `up` is the way its rim would face if it were a ball. */
const FACE = 'void face(vec3 c, float s, float turn) { float x = cos(turn), y = sin(turn); q = position.xy; v = mat2(x, y, -y, x) * q * .5 + .5; w = c; up = normalize((vec4(q, .6, 0.) * viewMatrix).xyz); vec4 p = viewMatrix * vec4(c, 1.); p.xy += q * s; gl_Position = projectionMatrix * p; }';
const quad = (n: number) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.instanceCount = n; return g; };
const stuff = (vertexShader: string, more: Record<string, THREE.IUniform> = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...air, map: { value: puff() }, tint: { value: new THREE.Color(1, 1, 1) }, ...more }, vertexShader: `varying vec2 v, q; varying vec3 w, up; varying float a;\n${FACE}\n${vertexShader}`, fragmentShader: FRAG });

const SMOKE = 90, N = 64, P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), P3 = new THREE.Vector3();
/** A band left behind in the air, face to the eye, thinner with age. */
class Band {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private at = Array.from({ length: N }, () => new THREE.Vector3()); private age = new Float32Array(N); private pw = new Float32Array(N); private n = 0; private p = new Float32Array(N * 6); private m = new Float32Array(N * 4);
  constructor(private life: number, private gap: number, private width: number, private grow: number) {
    const g = new THREE.BufferGeometry(), x: number[] = []; for (let i = 0; i + 1 < N; i++) x.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(x); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('mist', new THREE.BufferAttribute(this.m, 2));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...air }, vertexShader: 'attribute vec2 mist; varying vec2 m; varying vec3 w; void main() { m = mist; w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 m; varying vec3 w;\n${AIR}\nvoid main() { float q = 1. - m.x * m.x; gl_FragColor = vec4(hazed(${WHITE} * .9, cameraPosition, w), q * q * m.y);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false;
  }
  clear() { this.n = 0; this.mesh.visible = false; }
  update(dt: number, tip: THREE.Vector3, power: number, eye: THREE.Vector3) {
    if (power <= 0 && !this.mesh.visible) { this.n = 0; return; } const { at, age, pw } = this; for (let i = 0; i < this.n; i++) age[i] += dt;
    if (this.n < 2 || at[1].distanceToSquared(tip) > this.gap ** 2) { at.unshift(at.pop()!); age.copyWithin(1, 0, N - 1); pw.copyWithin(1, 0, N - 1); this.n = Math.min(N, this.n + 1); } at[0].copy(tip); age[0] = 0; pw[0] = power; let seen = power > .01;
    for (let i = 0; i < N; i++) { const k = Math.min(i, this.n - 1), h = at[k], s = P1.copy(at[Math.max(0, k - 1)]).sub(at[Math.min(this.n - 1, k + 1)]).cross(P2.copy(eye).sub(h)).normalize().multiplyScalar(Math.max(this.width + this.grow * age[k], eye.distanceTo(h) * .0016)), live = i < this.n - 1 ? pw[k] * clamp(1 - age[k] / this.life) : 0; seen ||= live > .01; for (const j of [0, 1]) { const e = j ? -1 : 1, o = (i * 2 + j) * 3; this.p[o] = h.x + s.x * e; this.p[o + 1] = h.y + s.y * e; this.p[o + 2] = h.z + s.z * e; this.m[(i * 2 + j) * 2] = e; this.m[(i * 2 + j) * 2 + 1] = live; } }
    this.mesh.visible = seen; if (seen) { this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.mist.needsUpdate = true; }
  }
}

export class Trails {
  group = new THREE.Group(); private tips = [new Band(.85, 4, .045, .13), new Band(.85, 4, .045, .13)]; private cold = [new Band(26, 90, .9, .7), new Band(26, 90, .9, .7)];
  private mist: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private bell: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private smoke: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private own = { t: { value: 0 }, wing: { value: 0 }, whirl: { value: 0 }, shock: { value: 0 }, body: { value: new THREE.Matrix4() }, edge: { value: [new THREE.Vector4(), new THREE.Vector4()] }, root: { value: new THREE.Vector3() }, end: { value: new THREE.Vector3() }, ring: { value: new THREE.Vector3() } };
  private puffs: { at: THREE.Vector3; go: THREE.Vector3; age: number; own: number; floor: number }[] = []; private sat = new Float32Array(SMOKE * 4); private sl = new Float32Array(SMOKE * 2); private rub = 0; private owed = 0; private was = true; private id: JetId | null = null;
  constructor() {
    const WING = 110, WHIRL = 44, RING = 0, all = WING * 2 + WHIRL * 2 + RING, r = rng(3), g = quad(all), s = new Float32Array(all * 4), k = new Float32Array(all * 2);
    for (let i = 0; i < all; i++) { const kind = i < WING * 2 ? 0 : i < WING * 2 + WHIRL * 2 ? 1 : 2; s.set([r() ** (kind ? 1 : 1.25), r(), r(), r()], i * 4); k.set([kind, i % 2 ? 1 : -1], i * 2); } g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('kind', new THREE.InstancedBufferAttribute(k, 2));
    this.mist = new THREE.Mesh(g, stuff(`attribute vec4 seed; attribute vec2 kind; uniform mat4 body; uniform vec4 edge[2]; uniform vec3 root, end; uniform float t, wing, whirl;
      void main() { vec3 p; float s, turn = seed.w * 6.28 + t * (seed.z - .5) * 9.;
        if (kind.x < .5) { // over the wing: rises behind the front edge, thickest at the root, torn off behind the back edge
          float c = fract(seed.y + t * (2.6 + seed.z)) * 1.4, o = seed.x, on = clamp(wing * 1.9 - o * .85 - seed.z * .25, 0., 1.); vec4 e = mix(edge[0], edge[1], o);
          p = vec3(e.x * kind.y, e.w + .10 + .55 * sin(min(c, 1.1) * 2.6) * (1. - .6 * o) * seed.w, mix(e.y, e.z, c)); s = mix(.42, .95, min(c, 1.)) * (1.05 - .45 * o); a = on * smoothstep(.0, .22, c) * (1. - smoothstep(.8, 1.4, c)) * .34; }
        else if (kind.x < 1.5) { // a whirl from the root: a firm thread that swells and frays
          float c = fract(seed.y + t * 2.2), b = seed.x * 6.28 + c * 26. - t * 20., R = .03 + .26 * c * c; p = mix(root, end, c); p += vec3(cos(b), sin(b), 0.) * R; p.x *= kind.y; s = .10 + .42 * c; a = whirl * smoothstep(0., .06, c) * (1. - smoothstep(.45, 1., c)) * .5; }
        else { a = 0.; }
          float b = seed.y * 6.28, R = sqrt(mix(.10, 1., seed.x)); p = vec3(cos(b) * R * ring.y, sin(b) * R * ring.y * .8 + .1, ring.x - (1.1 - R) * ring.y * .7 * seed.z - .2); s = .55 + .5 * seed.z; a = shock * (1. - smoothstep(.75, 1., R)) * .32; }
        if (a < .003) { gl_Position = vec4(2.); return; } face((body * vec4(p, 1.)).xyz, s, turn); }`, this.own)); this.mist.frustumCulled = false; this.mist.renderOrder = 6; this.mist.visible = false;
    // Near the speed of sound: a smooth bell behind the thickest part, cut off sharply at its back, where the shock dries the air at once.
    const pts: THREE.Vector2[] = []; for (let i = 0; i <= 14; i++) { const u = i / 14; pts.push(new THREE.Vector2(.40 + .60 * Math.sqrt(u), u - 1)); } for (let i = 1; i <= 10; i++) pts.push(new THREE.Vector2(1 - .94 * i / 10, 0));
    this.bell = new THREE.Mesh(new THREE.LatheGeometry(pts, 48).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...air, ...this.own }, vertexShader: 'varying vec3 w, n, o; uniform mat4 body; uniform vec3 ring; void main() { o = position; w = (body * vec4(position * vec3(ring.y, ring.y * .82, ring.y * .95) + vec3(0., .1, ring.x), 1.)).xyz; n = mat3(body) * normal; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
      fragmentShader: `varying vec3 w, n, o; uniform float shock, t;
${AIR}
void main() { float R = length(o.xy), g = atan(o.y, o.x), back = step(-.001, o.z), slant = abs(dot(normalize(n), normalize(w - cameraPosition))); float l = .5 + .28 * sin(g * 3. + t * 7.) * sin(g * 5. - t * 11.) + .22 * sin(g * 11. + o.z * 5. + t * 23.); float m = back > .5 ? smoothstep(.10, .34, R) * (1. - smoothstep(.30, .92, R + .34 * (l - .5))) * .8 : smoothstep(-1., -.45, o.z + .3 * (l - .5)) * (1. - smoothstep(-.30, -.02, o.z + .12 * (l - .5))) * smoothstep(.08, .75, slant) * .7; gl_FragColor = vec4(hazed(mix(${SHADE}, ${WHITE}, .62 + .3 * dot(normalize(vec3(0., o.y, 0.) + .001), uSun)), cameraPosition, w), m * mix(.65, 1., l) * shock);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); this.bell.frustumCulled = false; this.bell.renderOrder = 6; this.bell.visible = false;
    const h = quad(SMOKE); h.setAttribute('at', new THREE.InstancedBufferAttribute(this.sat, 4)); h.setAttribute('look', new THREE.InstancedBufferAttribute(this.sl, 2)); this.smoke = new THREE.Mesh(h, stuff('attribute vec4 at; attribute vec2 look; void main() { a = look.x; if (a < .003) { gl_Position = vec4(2.); return; } face(at.xyz, at.w, look.y); a *= smoothstep(1.5, 7., distance(w, cameraPosition)); }', { tint: { value: new THREE.Color(.62, .64, .68) } })); this.smoke.frustumCulled = false; this.smoke.renderOrder = 7; this.smoke.visible = false;
    this.group.add(this.mist, this.bell, this.smoke, ...[...this.tips, ...this.cold].map((b) => b.mesh)); void SUN;
  }
  clear() { for (const b of [...this.tips, ...this.cold]) b.clear(); this.puffs.length = 0; this.rub = 0; this.was = true; this.mist.visible = this.bell.visible = this.smoke.visible = false; }
  /** `root`: the jet as it stands in the world, zero at its nose. */
  update(dt: number, t: number, f: Flight, root: THREE.Object3D, eye: THREE.Vector3) {
    const L = LOOKS[f.s.id], o = this.own; if (this.id !== f.s.id) { this.id = f.s.id; this.clear(); const [x0, f0, b0, x1, f1, b1, y] = L.wing; o.edge.value[0].set(x0, f0, b0, y); o.edge.value[1].set(x1, f1, b1, y); o.root.value.fromArray(L.root); o.end.value.fromArray(L.end); }
    root.updateWorldMatrix(true, false); const M = o.body.value.copy(root.matrixWorld), high = f.pos.y + 397, damp = clamp(1.25 - high / 4600), al = f.alpha * 57.3, live = !f.crashed;
    o.t.value = t % 300; o.wing.value = live ? clamp((f.nz - 4) / 3.4) * damp * smooth(7, 11, al) : 0; o.whirl.value = live ? clamp((al - 9) / 9) * clamp((f.nz - 2.4) / 2.6) * damp : 0;
    const m = f.mach, come = clamp(.95 + .9 * Math.sin(t * 5.3) * Math.sin(t * 3.1 + 1) + .35 * Math.sin(t * 17)); o.shock.value = live ? clamp((m - .94) / .03) * clamp((1.03 - m) / .025) * clamp(damp * 1.5 - .2) * come : 0; o.ring.value.set(L.middle + 3.6 * clamp((m - .94) / .08), L.wide, 0); this.mist.visible = o.wing.value > .01 || o.whirl.value > .01; this.bell.visible = o.shock.value > .01;
    const line = live && !f.onGround ? clamp((f.nz - 2.9) / 2.5) * clamp(damp + .25) * .75 : 0;
    for (const [i, b] of this.tips.entries()) { const e = i ? 1 : -1; if (f.s.id === 'f14') { const a = (f.sweep - 20) / 57.3, x = 9.72 - 2.72, z = 13.1 - 10.55; P3.set(e * (2.72 + x * Math.cos(a) - z * Math.sin(a)), .36, 10.55 + x * Math.sin(a) + z * Math.cos(a)); } else P3.set(e * f.s.tip[0], f.s.tip[2], f.s.tip[1] + .9); b.update(dt, P3.applyMatrix4(M), line, eye); }
    const ice = live ? smooth(7900, 9100, high) * clamp(f.engines[0].n * 2 - .6) * .7 : 0; for (const [i, b] of this.cold.entries()) { const p = L.pipes[i]; if (!p) continue; b.update(dt, P3.set(p[0], p[1], p[2] + 24).applyMatrix4(M), ice, eye); }
    // The wheels meet the concrete standing still and are dragged along until they turn as fast as the jet rolls: a third of a second of smoke.
    const g = f.onGround && live, v = f.vel.length(); if (g && !this.was && v > 35) { this.rub = .33 * Math.min(v / 70, 1.3); this.owed = 1; } this.was = f.onGround;
    if (this.rub > 0 && dt > 0) { this.owed += Math.min(dt, this.rub) * v / .9; this.rub -= dt; const many = Math.floor(this.owed); for (; this.owed >= 1; this.owed--) for (const e of [-1, 1]) { if (this.puffs.length >= SMOKE) this.puffs.shift(); const at = new THREE.Vector3(e * f.s.main[0], f.s.ground, f.s.main[1]).applyMatrix4(M).addScaledVector(f.vel, -(this.owed - 1) / many * dt); this.puffs.push({ floor: at.y = f.ground(at.x, at.z), at, go: f.vel.clone().multiplyScalar(.09 + .09 * Math.random()).setY(.5 + .8 * Math.random()).add(f.wind), age: 0, own: Math.random() }); } }
    while (this.puffs.length && this.puffs[0].age > 3) this.puffs.shift(); this.smoke.visible = this.puffs.length > 0; if (this.puffs.length) { this.sl.fill(0); this.puffs.forEach((q, i) => { q.age += dt; q.at.addScaledVector(q.go, dt * Math.exp(-q.age * 1.3)); const s = .55 + (2.1 + 1.3 * q.own) * (1 - Math.exp(-q.age * 1.8)); this.sat.set([q.at.x, Math.max(q.at.y, q.floor + s * .66), q.at.z, s], i * 4); this.sl.set([(.3 + .3 * ((q.own * 7) % 1)) * clamp(q.age * 14) * (1 - smooth(.25, 3, q.age)), q.own * 40 + q.age * .4], i * 2); }); this.smoke.geometry.attributes.at.needsUpdate = this.smoke.geometry.attributes.look.needsUpdate = true; }
  }
}

