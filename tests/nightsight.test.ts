import { ShaderChunk } from 'three';
import { expect, test } from 'vitest';
import { DAYLIGHT, exposure, SIGHT } from '../src/world/nightsight';

test('three.js still has the place where night vision goes in', () => {
  const chunk = ShaderChunk.tonemapping_pars_fragment;
  expect(chunk).toContain('vec3 sighted(vec3 color, float most)'); expect(chunk).toContain('return sighted(color, 0.36);'); expect(SIGHT).toContain('sighted(');
  expect(chunk.indexOf('uniform float toneMappingExposure')).toBeLessThan(chunk.indexOf('vec3 sighted'));
});

test('only the amplified picture is above the border, and its grain never changes its brightness', () => {
  expect(exposure(false)).toBe(DAYLIGHT); expect(DAYLIGHT).toBeLessThan(4);
  const gains = new Set(Array.from({ length: 200 }, () => Math.floor(exposure(true)))); expect(gains.size).toBe(1); expect([...gains][0]).toBeGreaterThan(4);
  expect(exposure(true, true)).toBe(exposure(true, true));
});
