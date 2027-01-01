import * as THREE from 'three';
import { clamp, smooth } from '../util';

/** The weather of the flight, chosen on the page of airfields. Heights in metres above the field. */
export type Sort = 'clear' | 'cloud' | 'rain' | 'fog';
export interface Day { name: string; say: string; /** Closed cloud from base to top. */ lid: [number, number] | null; /** Mist: what a metre takes, and how fast it thins with height. */ mist: [number, number]; white: [number, number, number]; /** Light under the cloud. */ grey: number; wet: number; rain: number }
export const DAYS: Record<Sort, Day> = {
  clear: { name: 'Ochiq', say: 'Ko‘rinish 10 km dan ortiq', lid: null, mist: [0, 1000], white: [0, 0, 0], grey: 1, wet: 0, rain: 0 },
  cloud: { name: 'Bulutli', say: 'Bulut 1 300 metrda, tepasi 1 900', lid: [1300, 1900], mist: [3.5e-5, 2500], white: [1.02, 1.08, 1.17], grey: 1, wet: 0, rain: 0 },
  rain: { name: 'Yomg‘ir', say: 'Bulut 900 metrda, ko‘rinish 6 km', lid: [900, 2100], mist: [5.2e-4, 3000], white: [.66, .71, .78], grey: .64, wet: 1, rain: 1 },
  fog: { name: 'Tuman', say: 'Ko‘rinish 900 metr, tepasi ochiq', lid: null, mist: [4.3e-3, 62], white: [1.16, 1.21, 1.27], grey: 1, wet: .35, rain: 0 },
};
/** What holds where the eye is. sun: how much of the sun gets there; lid: 1 under the closed cloud, 0 above it. */
export const now = { kind: 'clear' as Sort, day: DAYS.clear, sun: 1, lid: 0 };
/** For the shaders. uMist: what a metre takes, height it thins by; uDay: sun, wetness, closed cloud, rain. */
export const sheet = { uMist: { value: new THREE.Vector4(0, 1000, 0, 0) }, uWhite: { value: new THREE.Vector3() }, uDay: { value: new THREE.Vector4(1, 0, 0, 0) } };
export function choose(k: Sort) { now.kind = k; now.day = DAYS[k]; }
/** Works out the day for an eye at height h; sine is how high the sun stands. */
export function feel(h: number, sine: number) {
  const d = now.day, y = Math.max(0, h); now.lid = d.lid ? 1 - smooth(d.lid[0] + (d.lid[1] - d.lid[0]) * .7, d.lid[1], y) : 0;
  const m = d.lid ? d.mist[0] * now.lid : d.mist[0], up = m * d.mist[1] * Math.exp(-y / d.mist[1]) / sine; now.sun = (d.lid ? 1 - .97 * now.lid : 1) * Math.exp(-(d.lid ? 0 : up) * .8);
  sheet.uMist.value.set(m, d.mist[1], 0, 0); sheet.uWhite.value.set(...d.white); sheet.uDay.value.set(now.sun, d.wet, now.lid, clamp(d.rain * now.lid));
}
