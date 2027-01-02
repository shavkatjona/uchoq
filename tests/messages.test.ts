import { expect, test } from 'vitest';
import { messages } from '../src/jet/messages';
import { across } from '../src/ui/hud';
import { CLASSIC } from '../src/jet/cockpit';
import { Flight } from '../src/sim/flight';

test('the jets list everything that is wrong, warnings first, and nothing in quiet flight', () => {
  const f = new Flight(); f.startInAir(1500, 200, 0.8);
  expect(messages(f)).toEqual([]);
  f.fuel = 300; f.flameout = true; f.controls.brake = true;
  expect(messages(f).map(([, kind]) => kind)).toEqual(['warning', 'caution', 'advisory']);
});

test('the glass narrows towards the hood, and the flight path marker is held to it', () => {
  const [a, b] = across(CLASSIC.symbols.outline, 700), [c, d] = across(CLASSIC.symbols.outline, 1000);
  expect(a).toBeLessThan(c); expect(b).toBeGreaterThan(d); expect(d).toBeLessThan(CLASSIC.symbols.right);
});
