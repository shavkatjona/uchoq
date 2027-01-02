import * as THREE from 'three';
import { inAir } from './sky';
import { SX, SZ } from './kit';
/**
 * Concrete poles with three wires between them along country roads and the lanes of villages, and the lamp posts of the avenues. That they stand there, and how,
 * is judgement: the satellite picture is far too coarse for them. Both are only a few faces; what is thinner than a dot is drawn a dot wide and fainter.
 */
export const TALL = 8.6;
let pole: THREE.BufferGeometry, post: THREE.BufferGeometry, mat: THREE.Material, line: THREE.ShaderMaterial | THREE.Material;
function shape(parts: [number, number, number, number, number, number, number, number, number[]][]) { // x and z of the middle below, of the middle above, heights, half widths below and above, colour
  const P: number[] = [], C: number[] = [], M: number[] = []; for (const [x0, z0, x1, z1, y0, y1, a, b, c] of parts) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const [u, v] = q[i], [s, t] = q[(i + 1) % 4], f = [[x0 + s * a, y0, z0 + t * a], [x0 + u * a, y0, z0 + v * a], [x1 + u * b, y1, z1 + v * b], [x1 + s * b, y1, z1 + t * b]], m = [[x0, z0], [x0, z0], [x1, z1], [x1, z1]]; for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...f[k]); C.push(...c); M.push(...m[k]); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('core', new THREE.Float32BufferAttribute(M, 2)); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
function bar(x: number, z: number, y: number, c: number[]) { const g = new THREE.BoxGeometry(x, .12, z).translate(0, y, 0).toNonIndexed(), n = g.attributes.position.count; g.deleteAttribute('uv'); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c).flat(), 3)); g.setAttribute('core', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [g.attributes.position.getX(i), g.attributes.position.getZ(i)]).flat(), 2)); return g; }
const join = (a: THREE.BufferGeometry, b: THREE.BufferGeometry) => { const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['core', 2]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute([...a.attributes[k].array, ...b.attributes[k].array], n)); g.computeBoundingSphere(); return g; };
function make() {
  const grey = [.40, .385, .355]; pole = join(shape([[0, 0, 0, 0, -.5, TALL, .16, .10, grey]]), bar(.12, 1.7, TALL - .45, [.19, .17, .15]));
  post = join(shape([[0, 0, 0, 0, -.3, 8.6, .12, .07, [.36, .37, .37]], [0, 0, 1.7, 0, 8.5, 9.1, .05, .04, [.36, .37, .37]]]), new THREE.BufferGeometry().copy(bar(.75, .26, 9.1, [.46, .46, .45])).translate(1.95, 0, 0) as never);
  mat = inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 core;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float far_ = distance(cameraPosition, instanceMatrix[3].xyz); transformed.xz = core + (transformed.xz - core) * max(1., far_ * .0045); }'); }, 'pole');
  line = inAir(new THREE.MeshBasicMaterial({ color: 0x15171a, transparent: true, depthWrite: false }), (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a = clamp(22. / max(distance(cameraPosition, vAir), 22.), 0., 1.) * .75; if (diffuseColor.a < .035) discard;'); }, 'wire');
}
/** Poles at [x, y, z, turn] and wires between those that are neighbours, as one thing to show or hide. */
export function poles(at: number[][], spans: [number[], number[]][], lamp = false) {
  if (!mat) make(); const g = new THREE.Group(), m = new THREE.InstancedMesh(lamp ? post : pole, mat, at.length), M = new THREE.Matrix4(); at.forEach(([x, y, z, a], i) => m.setMatrixAt(i, M.makeRotationY(a).setPosition(x, y, z))); m.computeBoundingSphere(); g.add(m);
  if (spans.length) { const P: number[] = [], N = 6; for (const [a, b] of spans) for (const e of [-.75, 0, .75]) { const end = (p: number[]) => [p[0] + Math.sin(p[3]) * e, p[1] + TALL - .32, p[2] + Math.cos(p[3]) * e], p = end(a), q = end(b); for (let i = 0; i < N; i++) for (const k of [i, i + 1]) { const u = k / N; P.push(p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u - 3.2 * u * (1 - u), p[2] + (q[2] - p[2]) * u); } }
    const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); w.computeBoundingSphere(); const o = new THREE.LineSegments(w, line); o.renderOrder = 1; g.add(o); }
  return g;
}
/** The pole's thin shadow on the ground. */
export function thin(d: { P: number[]; I: number[] }, x: number, z: number, h: number, high: (x: number, z: number) => number) { const l = Math.hypot(SX, SZ), nx = -SZ / l * .14, nz = SX / l * .14, i = d.P.length / 3, X = x + SX * h, Z = z + SZ * h; for (const [a, b] of [[x - nx, z - nz], [x + nx, z + nz], [X + nx, Z + nz], [X - nx, Z - nz]]) d.P.push(a, high(a, b) + .1, b); d.I.push(i, i + 1, i + 2, i, i + 2, i + 3); }
export function free(g: THREE.Object3D) { for (const o of g.children) if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); else (o as THREE.LineSegments).geometry.dispose(); }
