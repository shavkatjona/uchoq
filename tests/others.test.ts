import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Others } from '../src/others';

/** Two jets meet at t = 4, 60 m apart */
function meet(mine: number, its: number) {
  const o = new Others(), me = { pos: new Vector3(), vel: new Vector3(0, 0, -mine) }, jet = { pos: new Vector3(), vel: new Vector3(0, 0, its) }, out: { t: number; loud: number; pitch: number }[] = [];
  for (let t = 0; t < 8; t += 1 / 60) { me.pos.set(0, 0, mine * (4 - t)); jet.pos.set(60, 0, its * (t - 4)); o.listen(t, me.pos, me.vel, [jet]); out.push({ t, loud: o.loud, pitch: o.pitch }); }
  return out;
}
it('a jet met head on is loudest just after it has passed, and its pitch falls', () => {
  const p = meet(200, 200), top = p.reduce((a, b) => b.loud > a.loud ? b : a), at = (t: number) => p.find((x) => x.t >= t)!;
  expect(top.t).toBeGreaterThan(3.95); expect(top.t).toBeLessThan(4.4);
  expect(at(3).pitch).toBeGreaterThan(2); expect(at(6).pitch).toBeLessThan(0.5); expect(at(3).loud).toBeLessThan(top.loud / 3); expect(at(7).loud).toBeLessThan(0.2);
});
it('a jet that flies along keeps its own pitch and loudness', () => {
  const o = new Others(), v = new Vector3(0, 0, -200), a = new Vector3(), jet = { pos: new Vector3(), vel: v }; let low = 9, high = 0;
  for (let t = 0; t < 6; t += 1 / 60) { a.set(0, 0, -200 * t); jet.pos.set(40, 0, -200 * t); o.listen(t, a, v, [jet]); if (t > 2) { low = Math.min(low, o.pitch); high = Math.max(high, o.pitch); } }
  expect(low).toBeGreaterThan(0.95); expect(high).toBeLessThan(1.05); expect(o.loud).toBeGreaterThan(0.4); expect(o.rush).toBeCloseTo(0.2);
  o.listen(6, a, v, [jet], new Vector3(1, 0, 0)); expect(o.side).toBeGreaterThan(0.6); o.listen(6, a, v, [jet], new Vector3(-1, 0, 0)); expect(o.side).toBeLessThan(-0.6);
});
it('nobody near, nothing heard', () => { const o = new Others(); expect(o.listen(0, new Vector3(), new Vector3(), []).loud).toBe(0); });
