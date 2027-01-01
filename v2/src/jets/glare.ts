import { now } from '../world/weather';
import * as THREE from 'three';
import { canvas, PHONE, rng } from '../util';
import { SUN } from '../world/sky';

/**
 * What the sun does in the plastic of the canopy, seen from the seat: a soft veil round it and hair-fine wiping scratches that light up
 * only where they lie across the way to the sun, so they make rings round it. Scratches keep their place on the glass when the head turns.
 */
export class Glare {
  private u = { map: { value: null as THREE.Texture | null }, sun: { value: new THREE.Vector3() }, jet: { value: new THREE.Matrix3() }, amount: { value: 1 } }; private list: THREE.Mesh[] = [];
  constructor(glass: THREE.Mesh[], eye: THREE.Object3D, private root: THREE.Object3D) {
    this.u.map.value = scratches(); const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 d; uniform mat3 jet; void main() { vec4 w = modelMatrix * vec4(position, 1.); d = jet * (w.xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 d; uniform sampler2D map; uniform vec3 sun; uniform float amount; void main() { vec3 n = normalize(d); float c = dot(n, sun); if (c < .55 || amount < .01) discard;
        vec2 at = vec2(atan(n.x, -n.z), n.y), su = vec2(atan(sun.x, -sun.z), sun.y), r = normalize(at - su + 1e-4); vec4 s = texture2D(map, at * 1.7), q = texture2D(map, at * 3.1 + .37); float near = smoothstep(.55, 1., c);
        vec2 a = normalize(s.rg * 2. - 1. + 1e-4), b = normalize(q.rg * 2. - 1. + 1e-4); float f = s.b * pow(abs(a.x * r.y - a.y * r.x), 14.) + .6 * q.b * pow(abs(b.x * r.y - b.y * r.x), 14.);
        float veil = .05 * pow(near, 3.) + .30 * pow(max(c, 0.), 90.) + .3 * pow(max(c, 0.), 900.), dust = s.a * s.a * .05 * near * near; gl_FragColor = vec4(vec3(1., .94, .82) * (veil + f * .5 * near * near * near + dust) * amount, 1.); }` });
    for (const g of glass) { const x = new THREE.Mesh(g.geometry, m); x.renderOrder = 7; x.visible = false; g.add(x); this.list.push(x); } void eye;
  }
  show(v: boolean) { for (const x of this.list) x.visible = v; }
  /** `open`: how much sun gets to the glass; none under a roof. */
  update(open: number) { Q.setFromRotationMatrix(M.extractRotation(this.root.matrixWorld)).invert(); this.u.sun.value.copy(SUN).applyQuaternion(Q); this.u.jet.value.setFromMatrix4(M.makeRotationFromQuaternion(Q)); this.u.amount.value += (open * now.sun - this.u.amount.value) * .2; }
}
const Q = new THREE.Quaternion(), M = new THREE.Matrix4(); let one: THREE.Texture | null = null;
/** Red and green: which way a scratch lies, blue: how deep, alpha: dust. */
function scratches() {
  if (one) return one; const S = PHONE ? 512 : 1024, [c, d] = canvas(S, S), r = rng(41); d.fillStyle = 'rgb(128,128,0)'; d.fillRect(0, 0, S, S); d.lineCap = 'round';
  for (let i = 0; i < 1500; i++) { const a = r() * Math.PI, x = r() * S, y = r() * S, l = (8 + r() ** 3 * 90) * S / 1024, bend = (r() - .5) * .5, dx = Math.cos(a), dy = Math.sin(a), deep = 60 + 195 * r() ** 2; d.strokeStyle = `rgb(${Math.round(128 + 127 * dx)},${Math.round(128 - 127 * dy)},${Math.round(deep)})`; d.lineWidth = (.5 + r() * .7) * S / 1024; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x + ox < -99 || x + ox > S + 99 || y + oy < -99 || y + oy > S + 99) continue; d.beginPath(); d.moveTo(x + ox - dx * l / 2, y + oy - dy * l / 2); d.quadraticCurveTo(x + ox - dy * l * bend * .3, y + oy + dx * l * bend * .3, x + ox + dx * l / 2, y + oy + dy * l / 2); d.stroke(); } }
  const im = d.getImageData(0, 0, S, S), p = im.data, data = new Uint8Array(S * S * 4); data.set(p); for (let i = 3; i < data.length; i += 4) data[i] = 0; for (let i = 0; i < 2600; i++) { const q = Math.floor(r() * S * S) * 4 + 3; data[q] = 120 + r() * 135; if (r() < .25) data[(q + 4) % data.length] = 160; }
  one = new THREE.DataTexture(data, S, S); one.wrapS = one.wrapT = THREE.RepeatWrapping; one.minFilter = THREE.LinearMipmapLinearFilter; one.magFilter = THREE.LinearFilter; one.generateMipmaps = true; one.needsUpdate = true; return one;
}
