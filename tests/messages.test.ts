import { expect, test } from 'vitest';
import { messages } from '../src/jet/messages';
import { Flight } from '../src/sim/flight';

test('the jets list everything that is wrong, warnings first, and nothing in quiet flight', () => {
  const f = new Flight(); f.startInAir(1500, 200, 0.8);
  expect(messages(f)).toEqual([]);
  f.fuel = 300; f.flameout = true; f.controls.brake = true;
  expect(messages(f).map(([, kind]) => kind)).toEqual(['warning', 'caution', 'advisory']);
});
