import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Heard } from '../src/heard';

/** Flies past an ear 60 m beside its way; gives what is heard at each moment. Closest at t = 4 */
function pass(speed: number) {
  const h = new Heard(), ear = new Vector3(60, 0, 0), pos = new Vector3(), vel = new Vector3(0, 0, -speed), out: { t: number; far: number; coming: number; silent: boolean; boom: boolean }[] = [];
  for (let t = 0; t < 8; t += 1 / 60) { pos.set(0, 0, speed * (4 - t)); h.put(t, pos, vel); const { far, coming, silent, boom } = h.listen(ear); out.push({ t, far, coming, silent, boom }); }
  return out;
}
it('a jet is heard where it was: the sound turns after the picture', () => {
  const p = pass(200), turned = p.find((x) => x.t > 2.5 && x.coming < 0)!; expect(turned.t).toBeGreaterThan(4.1); expect(turned.t).toBeLessThan(4.3);
  const at = p.find((x) => x.t >= 6)!; expect(at.far).toBeCloseTo(255, -1.3); expect(p.some((x) => x.boom)).toBe(false);
});
it('faster than sound it comes in silence, then with one bang', () => {
  const p = pass(420); expect(p.find((x) => x.t >= 3.9)!.silent).toBe(true); expect(p.filter((x) => x.boom)).toHaveLength(1);
  const bang = p.find((x) => x.boom)!; expect(bang.t).toBeGreaterThan(4); expect(bang.t).toBeLessThan(4.5);
});
