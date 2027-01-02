import { now } from '../world/weather';
import * as THREE from 'three';
import { canvas, PHONE, rng } from '../util';
import { SUN } from '../world/sky';

/**
 * What the sun does in the plastic of the canopy, seen from the seat: a soft veil round it and hair-fine wiping scratches that light up
 * only where they lie across the way to the sun, so they make rings round it. Scratches keep their place on the glass when the head turns.
 * After dark the lit screens stand in the glass as well: each dot of it sends the eye's ray back into the cockpit, as a real pane does.
 */
export class Glare {
  private u = { map: { value: null as THREE.Texture | null }, sun: { value: new THREE.Vector3() }, jet: { value: new THREE.Matrix3() }, amount: { value: 1 }, dark: { value: 0 }, body: { value: new THREE.Matrix3() }, tex: { value: [] as THREE.Texture[] }, to: { value: [] as THREE.Matrix4[] }, size: { value: [] as THREE.Vector2[] } }; private shown: THREE.Mesh[]; private list: THREE.Mesh[] = [];
  constructor(glass: THREE.Mesh[], eye: THREE.Object3D, private root: THREE.Object3D, screens: THREE.Mesh[]) {
    const wide = (m: THREE.Mesh) => (m.geometry as THREE.PlaneGeometry).parameters, N = Math.min(4, screens.length); this.shown = [...screens].sort((a, b) => wide(b).width * wide(b).height - wide(a).width * wide(a).height).slice(0, N); this.u.tex.value = this.shown.map((m) => (m.material as THREE.MeshBasicMaterial).map!); this.u.size.value = this.shown.map((m) => new THREE.Vector2(wide(m).width / 2, wide(m).height / 2)); this.u.to.value = this.shown.map((m) => { m.updateMatrix(); return m.matrix.clone().invert(); });
    this.u.map.value = scratches(); const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 d, g; uniform mat3 jet; void main() { vec4 w = modelMatrix * vec4(position, 1.); d = jet * (w.xyz - cameraPosition); g = jet * mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 d, g; uniform float dark; uniform sampler2D tex[${N}]; uniform mat4 to[${N}]; uniform vec2 size[${N}]; uniform sampler2D map; uniform vec3 sun; uniform float amount; 
        vec3 seen(sampler2D t, mat4 m, vec2 h, vec3 o, vec3 r) { vec3 a = (m * vec4(o, 1.)).xyz, b = mat3(m) * r; vec2 w = a.xy - b.xy * a.z / min(b.z, -.02), p = w / h, X = dFdx(w), Y = dFdy(w); /* where the bent pane draws the picture out into long streaks the light is spread too thin to see */ float even = smoothstep(.30, .62, 2. * abs(X.x * Y.y - X.y * Y.x) / (dot(X, X) + dot(Y, Y) + 1e-12)) * step(b.z, -.02); vec2 e = 1. - smoothstep(.96, 1.04, abs(p)); return texture2D(t, clamp(p * .5 + .5, 0., 1.), 1.5).rgb * e.x * e.y * even; }
        vec3 room(vec3 n) { vec3 k = normalize(g), o = d, r; float c = abs(dot(n, k)), f = .04 + .96 * pow(1. - c, 5.); r = reflect(n, k); float t = (-.22 - o.y) / min(r.y, -1e-3); if (r.y > -.02 || o.z + r.z * t < -.69) return vec3(0.); /* the glareshield keeps the windscreen clear */ vec3 q = vec3(0.);
          ${this.shown.map((_, i) => `q += seen(tex[${i}], to[${i}], size[${i}], o, r);`).join(' ')} return sqrt(q) * min(1., f * 2.2) * dark; }
        void main() { vec3 n = normalize(d); vec3 in_ = dark > .01 ? room(n) : vec3(0.); float c = dot(n, sun); if (c < .55 || amount < .01) { if (dark < .01) discard; gl_FragColor = vec4(in_, 1.); return; }
        vec2 at = vec2(atan(n.x, -n.z), n.y), su = vec2(atan(sun.x, -sun.z), sun.y), r = normalize(at - su + 1e-4); vec4 s = texture2D(map, at * 1.7), q = texture2D(map, at * 3.1 + .37); float near = smoothstep(.55, 1., c);
        vec2 a = normalize(s.rg * 2. - 1. + 1e-4), b = normalize(q.rg * 2. - 1. + 1e-4); float f = s.b * pow(abs(a.x * r.y - a.y * r.x), 14.) + .6 * q.b * pow(abs(b.x * r.y - b.y * r.x), 14.);
        float veil = .05 * pow(near, 3.) + .30 * pow(max(c, 0.), 90.) + .3 * pow(max(c, 0.), 900.), dust = s.a * s.a * .05 * near * near; gl_FragColor = vec4(vec3(1., .94, .82) * (veil + f * .5 * near * near * near + dust) * amount + in_, 1.); }` });
    for (const g of glass) { const x = new THREE.Mesh(g.geometry, m); x.renderOrder = 7; x.visible = false; g.add(x); this.list.push(x); } void eye;
  }
  show(v: boolean) { for (const x of this.list) x.visible = v; }
  /** `open`: how much sun gets to the glass; none under a roof. */
  update(open: number, dark = 0) { /* against a sky that is still light the screens hardly show */ this.u.dark.value = dark ** 3; Q.setFromRotationMatrix(M.extractRotation(this.root.matrixWorld)).invert(); this.u.sun.value.copy(SUN).applyQuaternion(Q); this.u.jet.value.setFromMatrix4(M.makeRotationFromQuaternion(Q)); this.u.amount.value += (open * now.sun * now.time.edge * Math.min(1, now.time.beam[1] * 2.5) - this.u.amount.value) * .2; }
}
const Q = new THREE.Quaternion(), M = new THREE.Matrix4(); let one: THREE.Texture | null = null;
/** Red and green: which way a scratch lies, blue: how deep, alpha: dust. */
function scratches() {
  if (one) return one; const S = PHONE ? 512 : 1024, [c, d] = canvas(S, S), r = rng(41); d.fillStyle = 'rgb(128,128,0)'; d.fillRect(0, 0, S, S); d.lineCap = 'round';
  for (let i = 0; i < 1500; i++) { const a = r() * Math.PI, x = r() * S, y = r() * S, l = (8 + r() ** 3 * 90) * S / 1024, bend = (r() - .5) * .5, dx = Math.cos(a), dy = Math.sin(a), deep = 60 + 195 * r() ** 2; d.strokeStyle = `rgb(${Math.round(128 + 127 * dx)},${Math.round(128 - 127 * dy)},${Math.round(deep)})`; d.lineWidth = (.5 + r() * .7) * S / 1024; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x + ox < -99 || x + ox > S + 99 || y + oy < -99 || y + oy > S + 99) continue; d.beginPath(); d.moveTo(x + ox - dx * l / 2, y + oy - dy * l / 2); d.quadraticCurveTo(x + ox - dy * l * bend * .3, y + oy + dx * l * bend * .3, x + ox + dx * l / 2, y + oy + dy * l / 2); d.stroke(); } }
  const im = d.getImageData(0, 0, S, S), p = im.data, data = new Uint8Array(S * S * 4); data.set(p); for (let i = 3; i < data.length; i += 4) data[i] = 0; for (let i = 0; i < 2600; i++) { const q = Math.floor(r() * S * S) * 4 + 3; data[q] = 120 + r() * 135; if (r() < .25) data[(q + 4) % data.length] = 160; }
  one = new THREE.DataTexture(data, S, S); one.wrapS = one.wrapT = THREE.RepeatWrapping; one.minFilter = THREE.LinearMipmapLinearFilter; one.magFilter = THREE.LinearFilter; one.generateMipmaps = true; one.needsUpdate = true; return one;
}
