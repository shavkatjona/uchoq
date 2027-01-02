import { describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { (globalThis as Record<string, unknown>).matchMedia = () => ({ matches: false, addEventListener() {} }); });
import * as THREE from 'three';
import { Kit, slim } from '../src/world/kit';

const make = () => { const k = new Kit(); k.at(0, 0, 0, () => { k.box(0, 0, 0, 20, 8, 12, { c: 0xffffff }); k.box(12, 0, 0, .1, .1, .1, { c: 0xffffff }); }); return k.build(new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()); };
const left = (o: THREE.Object3D, x: number, y: number, z: number) => { slim(o, new THREE.Vector3(x, y, z)); return (o.children[0] as THREE.Mesh).geometry.drawRange.count / 6; };
describe('faces the eye cannot see', () => {
  it('keeps all of them close by', () => expect(left(make(), 40, 5, 0)).toBe(10));
  it('leaves out small ones and those that look away from afar', () => { const o = make(); expect(left(o, 900, 200, 0)).toBe(4); expect(left(o, 50, 5, 0)).toBe(10); });
  it('never loses a face that looks at the eye', () => { const o = make(), g = (o.children[0] as THREE.Mesh).geometry; left(o, 900, 200, 500); const used = new Set<number>(); for (let i = 0; i < g.drawRange.count; i++) used.add(Math.floor(g.index!.getX(i) / 4)); for (const f of [0, 2, 4]) expect(used.has(f)).toBe(true); });
});
