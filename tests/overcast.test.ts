import { afterEach, expect, it } from 'vitest';
import { LID, ROOF, SUN_COLOR, WEATHER, emerge, inDeck, setWeather } from '../src/world/air';

afterEach(() => setWeather('clear'));

it('rain is grey below its cloud and a clear day above it, both ways', () => {
  setWeather('rain');
  expect(emerge(1000)).toBe(0); expect(WEATHER.uRain.value).toBe(1); expect(WEATHER.uLit.value.x).toBeCloseTo(0.47);
  expect(emerge(ROOF)).toBe(1); expect(WEATHER.uRain.value).toBe(0); expect(WEATHER.uLit.value.x).toBe(1); expect(SUN_COLOR.b).toBeCloseTo(0.76);
  expect(emerge(1000)).toBe(0); expect(WEATHER.uRain.value).toBe(1); expect(SUN_COLOR.b).toBeCloseTo(0.95);
  // The light changes only where nothing but cloud is seen.
  expect(emerge(LID + 300)).toBe(0); expect(inDeck((LID + ROOF) / 2)).toBe(1); expect(inDeck(LID)).toBe(0); expect(inDeck(ROOF)).toBe(0);
});

it('other weathers have no such cloud, and rain leaves nothing behind', () => {
  setWeather('rain'); emerge(5000); setWeather('night');
  expect(emerge(5000)).toBe(0); expect(inDeck(2900)).toBe(0); expect(WEATHER.uRain.value).toBe(0); expect(WEATHER.uLit.value.x).toBeCloseTo(0.03);
});
