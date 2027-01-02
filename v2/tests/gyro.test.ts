import { expect, test } from 'vitest';
import { live, spin } from '../src/jets/tomcat';

test('the F-14 gauges wake with the power, the gyro later, and a running jet has both at once', () => {
  const run = (t: number, p: boolean, e = false) => { for (let i = 0; i < t * 60; i++) spin(1 / 60, p, e); };
  run(5, false); expect(live.amps).toBe(0); expect(live.gyro).toBe(0); run(3, true); expect(live.amps).toBe(1); expect(live.gyro).toBeLessThan(.5); run(12, true); expect(live.gyro).toBe(1);
  run(4, false); expect(live.amps).toBe(0); expect(live.gyro).toBeGreaterThan(.9); run(90, false); expect(live.gyro).toBe(0); spin(1 / 60, true, true); expect(live.gyro).toBe(1);
});
