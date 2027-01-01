import { InstancedBufferAttribute, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LENGTH, onRoad } from '../src/world/city';
import { RAIL, STATION, ramp } from '../src/world/rail';
import { gatherer } from '../src/world/gather';

describe('the railway', () => {
  it('bends gently enough for a goods train', () => {
    for (let s = 60; s < RAIL.length - 60; s += 20) { const a = RAIL.at(s).turn, b = RAIL.at(s + 40).turn, d = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); expect(40 / Math.max(d, 1e-6)).toBeGreaterThan(190); }
  });
  it('finds its own places again', () => {
    for (const s of [500, STATION, 9000]) { const p = RAIL.at(s, 9), [off, along] = RAIL.nearest(p.x, p.z); expect(off).toBeCloseTo(9, 0); expect(Math.abs(along - s)).toBeLessThan(3); }
  });
  it('never meets the main road', () => { for (let s = 0; s < LENGTH; s += 10) { const p = onRoad(s, 0); expect(RAIL.from(p.x, p.z)).toBeGreaterThan(20); } });
  it('lifts a street that crosses it, and nothing further away', () => { const p = RAIL.at(5000), q = RAIL.at(5000, 30); expect(ramp(p.x, p.z)).toBeGreaterThan(0.3); expect(ramp(p.x, p.z)).toBeLessThan(3); expect(ramp(q.x, q.z)).toBe(0); });
});

describe('what of the plants is drawn', () => {
  const at = new Float32Array([0, 0, -500, 5, 0, 0, 500, 5, 0, 0, 60, 5, 0, 0, -300, 0, 0, 0, -5000, 5]), look = at.map((_, i) => i), a = new InstancedBufferAttribute(new Float32Array(20), 4), b = new InstancedBufferAttribute(new Float32Array(20), 4);
  let n = 0; const gather = gatherer(at, look, 1000, a, b, (k) => { n = k; }), eye = new Vector3();
  it('leaves out what is behind, too far or of no size', () => { gather(eye, new Vector3(0, 0, -1)); expect(n).toBe(2); expect([a.array[2], a.array[6]]).toEqual([-500, 60]); expect(b.array[4]).toBe(8); });
  it('keeps everything round about when looking steeply down', () => { gather(eye, new Vector3(0, -1, 0)); expect(n).toBe(3); });
  it('follows a turn', () => { gather(eye, new Vector3(0, 0, 1)); expect(n).toBe(2); expect(a.array[2]).toBe(500); });
});
