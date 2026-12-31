import { beforeEach, expect, test } from 'vitest';
import { RANGES, touch } from '../src/jet/touch';

beforeEach(() => touch.reset());

test('a touch on the map goes through every range and comes back', () => {
  const seen = RANGES.map(() => { touch.press(300, 1200, 0); return touch.range; });
  expect(new Set(seen).size).toBe(RANGES.length); expect(touch.range).toBe(15); expect(touch.page).toBe('flight');
});

test('a touch on the right turns the page; weapons have one only when there are any', () => {
  touch.press(700, 1200, 0); expect(touch.page).toBe('engine'); touch.press(700, 1200, 0); expect(touch.page).toBe('flight');
  touch.stores = [{ name: 'GUN', left: 180, of: 180 }];
  touch.press(700, 1200, 0); touch.press(700, 1200, 0); expect(touch.page).toBe('stores');
  // The weapons are gone while their page is open: the next touch leads back.
  touch.stores = []; touch.press(700, 1200, 0); expect(touch.page).toBe('flight');
});

test('beside the screen nothing happens', () => { expect(touch.press(100, 1200, 0)).toBe(false); expect(touch.press(500, 1400, 0)).toBe(false); expect(touch.range).toBe(15); });
