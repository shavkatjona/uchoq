import { expect, test } from 'vitest';
import { kilopounds, miles, pounds, pph, range } from '../src/ui/units';

test('panels speak pounds and nautical miles, close distances stay in metres', () => {
  expect(miles(1852)).toBe('1.0'); expect(miles(18_500)).toBe('10'); expect(miles(18_400)).toBe('9.9');
  expect(range(940)).toBe('940 m'); expect(range(1000)).toBe('0.5 NM');
  expect(pounds(4490)).toBe('9900'); expect(kilopounds(4200)).toBe('9.3K'); expect(pph(60)).toBe('7900');
});
