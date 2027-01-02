import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coarse, parts, weld } from '../src/jets/weld';
describe('welding loose triangles', () => {
  it('keeps every corner of every triangle and drops the copies', () => {
    const g = new THREE.TorusGeometry(1, .3, 12, 24).toNonIndexed(), was = Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, Array.from(a.array)])), n = g.attributes.position.count; weld(g);
    expect(g.attributes.position.count).toBeLessThan(n * .25); expect(Array.from(g.toNonIndexed().attributes.position.array)).toEqual(was.position); expect(Array.from(g.toNonIndexed().attributes.normal.array)).toEqual(was.normal); expect(Array.from(g.toNonIndexed().attributes.uv.array)).toEqual(was.uv);
  });
  it('leaves hard edges hard', () => { const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3).toNonIndexed(), was = Array.from(g.attributes.normal.array); weld(g); expect(Array.from(g.toNonIndexed().attributes.normal.array)).toEqual(was); });
  it('puts screws and cords behind the solid parts and keeps every triangle', () => {
    const box = new THREE.BoxGeometry(.1, .02, .1), plate = new THREE.PlaneGeometry(.1, .1).translate(1, 0, 0), screw = new THREE.CylinderGeometry(.004, .004, .002, 12).translate(0, .02, 0), cord = new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0, .1, 0), new THREE.Vector3(.3, .1, 0)), 20, .0009, 5), g = weld(mergeGeometries([screw, box, cord, plate].map((q) => q.toNonIndexed()))!);
    const was = g.index!.count, tris = () => { const o: string[] = []; for (let i = 0; i < g.index!.count; i += 3) o.push([0, 1, 2].map((k) => g.index!.getX(i + k)).join()); return o.sort(); }, before = tris(); expect(parts(g)).toBe(box.index!.count + plate.index!.count); expect(g.index!.count).toBe(was); expect(tris()).toEqual(before);
  });
  it('makes a coarser skin for the shadow that stays within a cell of the fine one', () => {
    const g = new THREE.SphereGeometry(.1, 64, 48), n = g.index!.count, was = Array.from(g.index!.array), [from, much] = coarse(g, n, .02), p = g.attributes.position; expect(from).toBe(n); expect(much).toBeLessThan(n * .3); expect(much).toBeGreaterThan(300); expect(Array.from(g.index!.array).slice(0, n)).toEqual(was); expect(g.index!.count).toBe(n + much);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let V = 0; for (let i = n; i < n + much; i += 3) { a.fromBufferAttribute(p, g.index!.getX(i)); b.fromBufferAttribute(p, g.index!.getX(i + 1)); c.fromBufferAttribute(p, g.index!.getX(i + 2)); V += a.dot(b.clone().cross(c)) / 6; expect(a.clone().add(b).add(c).divideScalar(3).length()).toBeGreaterThan(.092); } expect(V / (4 / 3 * Math.PI * .001)).toBeGreaterThan(.9);
  });
});
