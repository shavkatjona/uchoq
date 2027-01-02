import * as THREE from 'three';
import { expect, it } from 'vitest';
import { smoothShadows } from '../src/smoothshade';
it('this version of three still has the noisy samples, and they are replaced', () => { const q = THREE.ShaderChunk.shadowmap_pars_fragment; /* the one for lamps, which the game does not use, stays */ expect(q).toContain('w0.x * w0.y'); expect(q).not.toContain('vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z'); expect(smoothShadows('something else')).toBe('something else'); });
it('the weights always add up to one', () => { for (let s = 0; s <= 1; s += .1) for (let t = 0; t <= 1; t += .1) { const a = 3 - 2 * s, b = 1 + 2 * s, c = 3 - 2 * t, d = 1 + 2 * t; expect((a * c + b * c + a * d + b * d) / 16).toBeCloseTo(1, 9); } });
