import { expect, test } from 'vitest';
import { SPECS } from '../src/jets/specs';
import { Surfaces } from '../src/jets/surfaces';
import { SURF, surf } from '../src/jets/tomcat';
import { Flight } from '../src/sim/flight';

test('the F-14 indicator of the control surfaces follows the stick, and is striped without power', () => {
  const f = new Flight(SPECS.f14, () => 0), s = new Surfaces(), key = (power: boolean) => SURF.key(f, { power } as never, {} as never); f.hyd = true; const go = (r: number) => { f.c.roll = r; for (let i = 0; i < 90; i++) s.step(1 / 60, f); for (const k of Object.keys(surf) as (keyof typeof surf)[]) surf[k] = s[k]; };
  go(0); const rest = key(true); go(1); expect(key(true)).not.toBe(rest); expect(surf.stabL).toBeGreaterThan(surf.stabR); expect(surf.spoilR).toBeGreaterThan(20); expect(surf.spoilL).toBe(0); expect(key(false)).toBe('off');
});
