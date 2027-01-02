import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { weld } from '../src/jets/weld';
describe('welding loose triangles', () => {
  it('keeps every corner of every triangle and drops the copies', () => {
    const g = new THREE.TorusGeometry(1, .3, 12, 24).toNonIndexed(), was = Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, Array.from(a.array)])), n = g.attributes.position.count; weld(g);
    expect(g.attributes.position.count).toBeLessThan(n * .25); expect(Array.from(g.toNonIndexed().attributes.position.array)).toEqual(was.position); expect(Array.from(g.toNonIndexed().attributes.normal.array)).toEqual(was.normal); expect(Array.from(g.toNonIndexed().attributes.uv.array)).toEqual(was.uv);
  });
  it('leaves hard edges hard', () => { const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3).toNonIndexed(), was = Array.from(g.attributes.normal.array); weld(g); expect(Array.from(g.toNonIndexed().attributes.normal.array)).toEqual(was); });
});
