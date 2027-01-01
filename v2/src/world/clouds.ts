import * as THREE from 'three';
import { canvas, PHONE, rng } from '../util';
import { AIR, air, SUN, SUNLIGHT } from './sky';

/** Fair weather cumulus at about 2,200 m: clumps of soft puffs that always face the eye, lit from the sun's side. */
export class Clouds {
  group = new THREE.Group(); private m!: THREE.InstancedMesh; private at: { p: THREE.Vector3; r: number; a: number }[] = []; private order: number[] = []; private last = new THREE.Vector3(1e9, 0, 0); private off = new THREE.InstancedBufferAttribute(new Float32Array(1), 1);
  async load() {
    const r = rng(11), [c, d] = canvas(256, 256); for (let i = 0; i < 150; i++) { const a = r() * 6.28, q = r() ** .6 * 78, x = 128 + Math.cos(a) * q, y = 128 + Math.sin(a) * q * .9, s = 16 + r() * 34, g = d.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(255,255,255,.20)'); g.addColorStop(.6, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(255,255,255,0)'); d.fillStyle = g; d.fillRect(0, 0, 256, 256); } const t = new THREE.CanvasTexture(c); t.anisotropy = 2;
    const n = PHONE ? 46 : 74; for (let i = 0; i < n; i++) { const a = r() * 6.28, q = 7000 + r() ** .7 * 42000, x = Math.cos(a) * q + 16000, z = Math.sin(a) * q - 5000, w = 420 + r() * 900, k = Math.round(7 + w / 90); for (let j = 0; j < k; j++) { const b = r() * 6.28, s = r() ** .6, h = (1 - s) * r(); this.at.push({ p: new THREE.Vector3(x + Math.cos(b) * s * w, 2150 + h * w * .75 + r() * 60, z + Math.sin(b) * s * w * .8), r: (.34 + .34 * (1 - s) + r() * .15) * w * .75, a: r() * 6.28 }); } }
    const N = this.at.length, g = new THREE.PlaneGeometry(2, 2), m = new THREE.ShaderMaterial({ uniforms: { ...air, map: { value: t } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float turn; varying vec2 v; varying vec3 w; varying float y; void main() { vec3 c = instanceMatrix[3].xyz; float s = length(instanceMatrix[0].xyz), a = cos(turn), b = sin(turn); vec2 q = vec2(a * position.x - b * position.y, b * position.x + a * position.y) * s; vec4 p = viewMatrix * vec4(c, 1.); p.xy += position.xy * s; v = mat2(a, b, -b, a) * position.xy * .5 + .5; y = position.y; w = c; gl_Position = projectionMatrix * p; void(q); }'.replace(' void(q);', ''),
      fragmentShader: `varying vec2 v; varying vec3 w; varying float y; uniform sampler2D map;\n${AIR}
      void main() { float a = texture2D(map, v).a; a = smoothstep(.10, .85, a); float l = distance(w, cameraPosition); a *= smoothstep(120., 900., l) * (1. - smoothstep(38000., 60000., l)); if (a < .01) discard; vec3 d = normalize(w - cameraPosition); float h = clamp((w.y - 2100.) / 700. + y * .32 + .25, 0., 1.), f = pow(max(dot(d, uSun), 0.), 8.);
        vec3 c = mix(vec3(.50, .55, .64) * ${(SUNLIGHT * .15).toFixed(2)}, vec3(1., .965, .91) * ${(SUNLIGHT * .30).toFixed(2)}, h) * (1. + f * .5); gl_FragColor = vec4(hazed(c, cameraPosition, w), a * .92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.m = new THREE.InstancedMesh(g, m, N); this.m.frustumCulled = false; this.m.renderOrder = 4; this.off = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); g.setAttribute('turn', this.off); this.order = this.at.map((_, i) => i); this.group.add(this.m); void SUN;
  }
  /** The farthest puffs are drawn first. */
  update(cam: THREE.Camera, t: number) { void t; if (!this.m || cam.position.distanceToSquared(this.last) < 250 * 250) return; this.last.copy(cam.position); const d = this.at.map((c) => c.p.distanceToSquared(cam.position)), M = new THREE.Matrix4(); this.order.sort((a, b) => d[b] - d[a]); this.order.forEach((k, i) => { const c = this.at[k]; M.makeScale(c.r, c.r, c.r).setPosition(c.p); this.m.setMatrixAt(i, M); this.off.setX(i, c.a); }); this.m.instanceMatrix.needsUpdate = this.off.needsUpdate = true; }
}
