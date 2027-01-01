import * as THREE from 'three';
import { rng, tex } from '../util';
import { inAir } from './sky';
import { LEAFLIGHT, bodies, card, treeMat, treeShade } from './trees';

/** Trees among the buildings: a trunk with limbs and sprays of leaves, whitewashed at the foot as garrisons do. Kinds and places are judgement. */
type V3 = THREE.Vector3; const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Bodies each kind takes in turn: poplar, broad, juniper. */
const KIND = [['poplar'], ['elm', 'elm2', 'mulberry'], ['juniper']] as const;
export type Tree = [number, number, number, number?]; // u, v, kind, size
export class Green {
  group = new THREE.Group(); private time = { value: 0 }; private last = v3(1e9, 0, 0); private sets: { all: { at: V3; m: THREE.Matrix4; c: THREE.Color }[]; lod: THREE.InstancedMesh[] }[] = [];
  async plant(l: Tree[]) {
    const [t, B, far, dark] = await Promise.all([tex('tex/leaf.webp', { srgb: true }), bodies(), treeMat(), treeShade()]), r = rng(9), mat = inAir(new THREE.MeshStandardMaterial({ map: t, alphaTest: .42, side: THREE.DoubleSide, roughness: .9, vertexColors: true }), (s) => {
      s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; varying float vFoot;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vFoot = uv.x < -.5 ? uv.y : 1e3; { float w = transformed.y * transformed.y, p = instanceMatrix[3].x * .7 + instanceMatrix[3].z; transformed.x += (sin(time * 1.1 + p) * .012 + sin(time * 2.9 + p + position.z * 9.) * .005) * w; if (uv.x > -.5) transformed += vec3(sin(time * 5.3 + position.y * 40. + p), sin(time * 4.1 + position.x * 30.), cos(time * 4.7 + position.y * 33.)) * .0022; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFoot; float hb(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float nb(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hb(i), hb(i + vec2(1, 0)), f.x), mix(hb(i + vec2(0, 1)), hb(i + vec2(1, 1)), f.x), f.y); }').replace('#include <map_fragment>', `if (vFoot > 500.) { vec4 m = texture2D(map, vMapUv); float f = max(fwidth(vMapUv.x) * 1152., 1.); m.a *= 1. + .10 * log2(f); m.rgb *= vec3(1.16, 1.14, 1.3); diffuseColor *= m; } else { vec2 q = vec2((vAir.x + vAir.z * 1.7) * 13., vAir.y * 2.1); float rib = nb(q) * .6 + nb(q * vec2(2.3, 3.1)) * .4, spot = nb(vAir.xz * 2. + vAir.y * 1.7); vec3 bark = vec3(.215, .185, .15) * (.45 + 1.0 * rib) * (.8 + .4 * spot), lime = vec3(.52, .51, .47) * (.72 + .25 * rib + .12 * spot); diffuseColor.rgb = mix(lime, bark, clamp(smoothstep(1.1, 1.3, vFoot + .25 * rib - .1) + .8 * smoothstep(.62, .8, rib * .6 + spot * .5) + smoothstep(.22, .0, vFoot) * .5, 0., 1.)); }`).replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= .25; material.specularF90 = .12;')
        .replace('#include <opaque_fragment>', `if (vFoot > 500.) { ${LEAFLIGHT} } // light through the leaves\n#include <opaque_fragment>`);
    }, 'green');
    for (let k = 0; k < 3; k++) KIND[k].forEach((name, turn) => { const b = B.find((e) => e.name === name)!, { h, w } = b, all = l.filter((e) => e[2] === k).filter((_, i) => i % KIND[k].length === turn).map(([u, v, , z = 1]) => { const f = z * (.82 + r() * .36), at = v3(u, 0, -v), q = f * (.9 + r() * .25), m = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .05, r() * 6.28, (r() - .5) * .05)), v3(w * q, h * f, w * q)); const g = .85 + r() * .35; return { at, m, c: new THREE.Color(g * (.9 + r() * .25), g, g * (.85 + r() * .2)) }; });
      if (!all.length) return; const make = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.InstancedMesh(g, m, all.length); o.setColorAt(0, all[0].c); this.group.add(o); return o; }, lod = [make(b.near, mat), make(b.mid, mat), make(card(b.cell), far)]; lod[0].receiveShadow = lod[1].receiveShadow = true; const o = new THREE.InstancedMesh(card(b.cell), dark, all.length); all.forEach((e, i) => o.setMatrixAt(i, e.m)); o.renderOrder = -.5; this.group.add(o); this.sets.push({ all, lod }); });
  }
  /** eye in the field's own axes. Those close by get all their leaves. */
  update(t: number, eye: V3) { this.time.value = t; if (this.last.distanceToSquared(eye) < 36) return; this.last.copy(eye); for (const s of this.sets) { const n = [0, 0, 0]; for (const e of s.all) { const d = e.at.distanceTo(eye), k = d < 90 ? 0 : d < 260 ? 1 : 2; if (d > 4500) continue; const i = n[k]++; s.lod[k].setMatrixAt(i, e.m); s.lod[k].setColorAt(i, e.c); } s.lod.forEach((o, k) => { o.count = n[k]; o.visible = n[k] > 0; if (!n[k]) return; o.instanceMatrix.needsUpdate = true; o.instanceColor!.needsUpdate = true; o.computeBoundingSphere(); }); s.lod[0].castShadow = n[0] > 0; } }
}
