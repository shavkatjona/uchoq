import * as THREE from 'three';
import { rng } from '../util';
import { MASTS, world } from './field';
import { AIR, air } from './sky';

/** Lights seen from afar after dark: windows and street lamps of villages and towns, the lamps on the masts. Made when the first dark hour is chosen; by day there is nothing of it. Which window is lit is invented. */
export class Lamps {
  group = new THREE.Group(); private made = false;
  /** homes: x, y, z of every house on the satellite picture. town: places further on where the picture shows a town. */
  constructor(private homes: number[], private town: () => number[], private posts: () => number[], private floods: () => number[]) { this.group.visible = false; }
  update() { const on = air.uNight.value.y > .5; this.group.visible = on; if (on && !this.made) { this.made = true; this.make(); } }
  private make() {
    const r = rng(77), P: number[] = [], C: number[] = [], add = (x: number, y: number, z: number, c: [number, number, number], k: number) => { P.push(x, y, z); C.push(c[0] * k, c[1] * k, c[2] * k, k); };
    const WARM: [number, number, number] = [1, .62, .30], TUBE: [number, number, number] = [.80, .95, 1], SODIUM: [number, number, number] = [1, .50, .14];
    const house = (x: number, y: number, z: number) => { const a = r(), t = r() * 6.28; if (a < .46) add(x + Math.cos(t) * 7, y + 1.7, z + Math.sin(t) * 7, r() < .7 ? WARM : TUBE, .35 + .6 * r()); else if (a < .56) add(x + Math.cos(t) * 13, y + 6.5, z + Math.sin(t) * 13, r() < .55 ? TUBE : SODIUM, 2.2 + r() * 1.5); };
    for (const l of [this.homes, this.town()]) for (let i = 0; i < l.length; i += 3) house(l[i], l[i + 1], l[i + 2]);
    { const p = this.posts(); for (let i = 0; i < p.length; i += 4) { const t = .5 + .5 * Math.sin(p[i] * .0011 + p[i + 2] * .0007), c = r() < t ? TUBE : SODIUM; if (r() < .25 + p[i + 3]) add(p[i], p[i + 1], p[i + 2], c, 1.2 + 3.6 * p[i + 3]); } const f = this.floods(); for (let i = 0; i < f.length; i += 3) add(f[i], f[i + 1], f[i + 2], [1, .96, .88], 14); }
    for (const [u, v, h, yaw] of MASTS) for (let i = 0; i < 5; i++) { const x = -1.44 + i * .72, z = 1.05, p = world(u + Math.cos(yaw) * x + Math.sin(yaw) * z, v + Math.sin(yaw) * x - Math.cos(yaw) * z, h + .45); add(p.x, p.y, p.z, [1, .94, .82], 14); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(C, 4));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: air, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      // a lamp is smaller than a dot of the picture: from afar its dot stays and only grows fainter
      vertexShader: `attribute vec4 tint; varying vec4 c; varying float fine; ${AIR}\nvoid main() { vec4 p = viewMatrix * vec4(position, 1.); float d = length(p.xyz), want = 1500. * sqrt(tint.a) / d, size = clamp(want, 1.8, 7. + 9. * smoothstep(3., 12., tint.a)); float up = max(cameraPosition.y - position.y, 0.) / d, tall = smoothstep(1., 2.2, tint.a), chance = tint.a > 12. ? 1. : exp(-mix(5.2, 2.2, tall) / (max(up, .0015) * 300.)), seen = smoothstep(-.06, .06, chance - fract(sin(dot(position.xz, vec2(.0127, .0311))) * 437.5)); /* low down, houses and trees stand before most of the far lamps */ fine = smoothstep(2., 5., size); c = vec4(tint.rgb / max(tint.a, .01), min(1., pow(want / size, .85) * 1.3) * seen * dot(through(cameraPosition, position), vec3(.5, .4, .1)) * uNight.x); gl_Position = projectionMatrix * p; vec4 q = projectionMatrix * vec4(p.xyz * .6, 1.); gl_Position.z = q.z / q.w * gl_Position.w; gl_PointSize = size; if (c.a < .012) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: `varying vec4 c; varying float fine; void main() { float r = length(gl_PointCoord - .5) * 2., a = smoothstep(1., .0, r); gl_FragColor = vec4(mix(c.rgb, vec3(1.), smoothstep(.45, .0, r) * .6 * fine), a * a * c.a * 1.5); }` }));
    m.frustumCulled = false; m.renderOrder = 2; this.group.add(m);
  }
}
