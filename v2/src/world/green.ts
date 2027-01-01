import * as THREE from 'three';
import { rng, tex } from '../util';
import { inAir } from './sky';
import { LX, LZ, hull } from './kit';
import { LEAFLIGHT, bodies, card, treeMat } from './trees';

/** Trees among the buildings: a trunk with limbs and sprays of leaves, whitewashed at the foot as garrisons do. Kinds and places are judgement. */
type V3 = THREE.Vector3; const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Bodies each kind takes in turn: poplar, broad, juniper; and how wide each is at each height, for its shadow. */
const KIND = [['poplar'], ['elm', 'elm2', 'mulberry'], ['juniper']] as const;
const inside = [(y: number) => .5 * Math.sin(Math.PI * Math.min(1, .1 + y * .95)) ** .55, (y: number) => .5 * Math.sqrt(Math.max(0, 1 - ((y - .62) / .42) ** 2)), (y: number) => .5 * (1.02 - y) ** .8 * Math.min(1, .55 + y * 5)];
export type Tree = [number, number, number, number?]; // u, v, kind, size
export class Green {
  group = new THREE.Group(); private time = { value: 0 }; private last = v3(1e9, 0, 0); private sets: { all: { at: V3; m: THREE.Matrix4; c: THREE.Color }[]; lod: THREE.InstancedMesh[] }[] = [];
  async plant(l: Tree[], shade: THREE.Material) {
    const [t, B, far] = await Promise.all([tex('tex/leaf.webp', { srgb: true }), bodies(), treeMat()]), r = rng(9), mat = inAir(new THREE.MeshStandardMaterial({ map: t, alphaTest: .42, side: THREE.DoubleSide, roughness: .9, vertexColors: true }), (s) => {
      s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; varying float vFoot;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vFoot = uv.x < -.5 ? uv.y : 1e3; { float w = transformed.y * transformed.y, p = instanceMatrix[3].x * .7 + instanceMatrix[3].z; transformed.x += (sin(time * 1.1 + p) * .012 + sin(time * 2.9 + p + position.z * 9.) * .005) * w; if (uv.x > -.5) transformed += vec3(sin(time * 5.3 + position.y * 40. + p), sin(time * 4.1 + position.x * 30.), cos(time * 4.7 + position.y * 33.)) * .0022; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFoot;').replace('#include <map_fragment>', `if (vFoot > 500.) { vec4 m = texture2D(map, vMapUv); float f = max(fwidth(vMapUv.x) * 1152., 1.); m.a *= 1. + .10 * log2(f); m.rgb *= vec3(1.16, 1.14, 1.3); diffuseColor *= m; } else if (vFoot < 1.25) diffuseColor.rgb = vec3(.50, .49, .45) * (.8 + .2 * sin(vFoot * 31.)); else diffuseColor.rgb = vColor.rgb / max(vColor.g, .01) * .30 * vec3(.62, .57, .49);`).replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= .25; material.specularF90 = .12;')
        .replace('#include <opaque_fragment>', `if (vFoot > 500.) { ${LEAFLIGHT} } // light through the leaves\n#include <opaque_fragment>`);
    }, 'green');
    const P: number[] = [], I: number[] = [];
    for (let k = 0; k < 3; k++) KIND[k].forEach((name, turn) => { const b = B.find((e) => e.name === name)!, { h, w } = b, all = l.filter((e) => e[2] === k).filter((_, i) => i % KIND[k].length === turn).map(([u, v, , z = 1]) => { const f = z * (.82 + r() * .36), at = v3(u, 0, -v), q = f * (.9 + r() * .25), m = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .05, r() * 6.28, (r() - .5) * .05)), v3(w * q, h * f, w * q)); const s: [number, number][] = []; for (const y of [.15, .35, .55, .75, .95]) for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + y * 7, e = inside[k](y) * w * q * (.72 + r() * .3); s.push([u + Math.cos(a) * e + LX * y * h * f, -v + Math.sin(a) * e + LZ * y * h * f]); } const o = hull(s), n = P.length / 3; for (const [x, z2] of o) P.push(x, 0, z2); for (let i = 1; i + 1 < o.length; i++) I.push(n, n + i + 1, n + i); const g = .85 + r() * .35; return { at, m, c: new THREE.Color(g * (.9 + r() * .25), g, g * (.85 + r() * .2)) }; });
      if (!all.length) return; const make = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.InstancedMesh(g, m, all.length); o.setColorAt(0, all[0].c); this.group.add(o); return o; }, lod = [make(b.near, mat), make(b.mid, mat), make(card(b.cell), far)]; lod[0].receiveShadow = lod[1].receiveShadow = true; this.sets.push({ all, lod }); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const s = new THREE.Mesh(g, shade); s.renderOrder = -.5; this.group.add(s);
  }
  /** eye in the field's own axes. Those close by get all their leaves. */
  update(t: number, eye: V3) { this.time.value = t; if (this.last.distanceToSquared(eye) < 36) return; this.last.copy(eye); for (const s of this.sets) { const n = [0, 0, 0]; for (const e of s.all) { const d = e.at.distanceTo(eye), k = d < 90 ? 0 : d < 260 ? 1 : 2; if (d > 4500) continue; const i = n[k]++; s.lod[k].setMatrixAt(i, e.m); s.lod[k].setColorAt(i, e.c); } s.lod.forEach((o, k) => { o.count = n[k]; o.visible = n[k] > 0; if (!n[k]) return; o.instanceMatrix.needsUpdate = true; o.instanceColor!.needsUpdate = true; o.computeBoundingSphere(); }); s.lod[0].castShadow = n[0] > 0; } }
}
