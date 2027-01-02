import * as THREE from 'three';
import { clamp } from '../util';
import { sheet } from '../world/weather';
import { AIR, air } from '../world/sky';

const TINT: Record<string, [number, number, number]> = { lampR: [1, .07, .03], lampG: [.05, 1, .30], lampW: [1, .93, .80], lampS: [1, .10, .05] };
const V = new THREE.Vector3(), SIZE = new THREE.Vector2(), N = 8;
/** What an eye sees of the jet's lamps from afar: a halo round each. Red shines ahead and to the left, green ahead and to the right, white to the back, as the rules of the air ask; how large and bright they look is a judgement. */
export class JetLights {
  private from: { part: THREE.Object3D; at: THREE.Vector3; kind: string }[] = []; private at = new THREE.BufferAttribute(new Float32Array(N * 3), 3); private tint = new THREE.BufferAttribute(new Float32Array(N * 4), 4); points: THREE.Points;
  /** Left, right and the flashing one, for the skin round them: place from the eye, strength. */
  near: THREE.Vector4[];
  constructor(private root: THREE.Object3D, bend: Record<string, { value: unknown }>, flexed: (v: string) => string) {
    this.near = bend.uLamp.value as THREE.Vector4[]; const g = new THREE.BufferGeometry(); g.setAttribute('position', this.at); g.setAttribute('tint', this.tint); g.setDrawRange(0, 0);
    const high = { value: 700 }, m = new THREE.ShaderMaterial({ uniforms: { ...air, ...bend, uHigh: high }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: flexed(`#include <common>\nattribute vec4 tint; uniform float uHigh; varying vec4 c; ${AIR}\nvoid main() { vec3 transformed = position;\n#include <project_vertex>
        float d = length(mvPosition.xyz), k = tint.a; vec3 e = normalize(-mvPosition.xyz * mat3(modelViewMatrix)); float back = e.z, side = e.x;
        // red and green end 110 degrees from the nose, white begins there, but a little of them still shows on the tips from behind; the flashing one shines all round
        if (tint.b > .6) k *= smoothstep(.25, .45, back); else if (tint.g > .6) k *= max(smoothstep(-.06, .04, side), smoothstep(.3, .6, back)) * (.55 + .45 * smoothstep(.45, .28, back)); else if (tint.b < .04) k *= max(smoothstep(-.06, .04, -side), smoothstep(.3, .6, back)) * (.55 + .45 * smoothstep(.45, .28, back));
        float size = uHigh * clamp(.075 * pow(20. / max(d, 4.), .38), .014, .11) * (.6 + .4 * min(k, 2.));
        c = vec4(tint.rgb, k * min(1., pow(900. / d, .8)) * dot(through(cameraPosition, (modelMatrix * vec4(position, 1.)).xyz), vec3(.5, .4, .1)) * mix(.10, 1., uNight.x));
        vec4 q = projectionMatrix * vec4(mvPosition.xyz * (1. - min(tint.b > .04 && tint.g < .5 || tint.b > .6 ? .35 : 3.5, d * .14) / d), 1.); gl_Position.z = q.z / q.w * gl_Position.w; gl_PointSize = max(size, 3.); if (c.a < .01) gl_Position = vec4(2., 2., 2., 1.); }`),
      fragmentShader: 'varying vec4 c; void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; float e = 1. - r, core = smoothstep(.24, .08, r); gl_FragColor = vec4(mix(c.rgb, vec3(1.), core * .55) * (e * e * e * .8 + core * 1.5) * c.a, 1.); }' });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 7; this.points.onBeforeRender = (r) => { const t = r.getRenderTarget(); high.value = t ? t.height : r.getDrawingBufferSize(SIZE).y; };
  }
  /** Finds the lamps in the model: what lies closer than half a metre is one. */
  find(kinds: Record<string, THREE.Material>, tail: THREE.Vector3[]) {
    this.root.updateMatrixWorld(true); this.root.traverse((o) => { const m = o as THREE.Mesh, kind = m.isMesh && Object.keys(kinds).find((k) => kinds[k] === m.material); if (!kind) return;
      const p = m.geometry.attributes.position, heaps: { s: THREE.Vector3; n: number; a: THREE.Vector3 }[] = []; for (let i = 0; i < p.count; i++) { m.localToWorld(V.fromBufferAttribute(p, i)); const h = heaps.find((q) => q.a.distanceTo(V) < .5); if (h) { h.s.add(V); h.n++; } else heaps.push({ s: V.clone(), n: 1, a: V.clone() }); }
      for (const h of heaps) this.from.push({ part: m, at: m.worldToLocal(h.s.divideScalar(h.n)).clone(), kind }); });
    for (const at of tail) this.from.push({ part: this.root, at, kind: 'lampW' }); this.from.length = Math.min(this.from.length, N); this.points.geometry.setDrawRange(0, this.from.length); this.root.add(this.points);
  }
  update(on: boolean, flash: number) {
    this.points.visible = on; this.glow = on ? [.8, .8, flash * 3] : [0, 0, 0]; if (!on) return; this.root.updateWorldMatrix(true, true);
    for (const [i, l] of this.from.entries()) { const [r, g, b] = TINT[l.kind]; this.root.worldToLocal(l.part.localToWorld(V.copy(l.at))); this.at.setXYZ(i, V.x, V.y, V.z); this.tint.setXYZW(i, r, g, b, l.kind === 'lampS' ? flash * 2.6 : 1); const j = l.kind === 'lampR' ? 0 : l.kind === 'lampG' ? 1 : l.kind === 'lampS' && V.y > 0 ? 2 : -1; if (j >= 0) this.spot[j].copy(V); }
    this.at.needsUpdate = this.tint.needsUpdate = true;
  }
  private spot = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  seen(eye: THREE.Vector3) { const k = clamp(sheet.uNight.value.x); for (const [i, q] of this.near.entries()) { V.copy(this.spot[i]); this.root.localToWorld(V).sub(eye); q.set(V.x, V.y, V.z, this.glow[i] * k); } }
  private glow = [0, 0, 0];
}
