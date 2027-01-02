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
/** The time of the flight. By night the full moon stands where the sun stands by day, so every shadow laid at the start stays true; in the half light there are none. */
export type Hour = 'day' | 'dawn' | 'dusk' | 'night'; type RGB = [number, number, number];
export interface Time { name: string; say: string; /** The true sun for the picture of the sky, degrees on the compass and above the horizon; null: where it stands by day. */ at: [number, number] | null; /** Direct light, light of the sky, and what the picture of the sky is multiplied by, all against full day. */ beam: RGB; vault: RGB; gain: RGB; /** Light scattered more than once. */ soft: number; /** How sharp shadows are. */ edge: number; night: number; lamps: number; stars: number; /** How much more of the light of the sky the eye takes in on things than in the sky itself: after sunset it opens up for the dark ground. */ fill?: number }
export const HOURS: Record<Hour, Time> = {
  dawn: { name: 'Tong', say: 'Quyosh chiqishidan oldin', at: [86, -2.2], beam: [.16, .085, .06], vault: [.13, .14, .19], gain: [9, 9, 9], soft: .022, edge: 0, night: .55, lamps: 1, stars: .12, fill: 1.9 },
  day: { name: 'Kunduz', say: 'Ertalabki quyosh', at: null, beam: [1, 1, 1], vault: [1, 1, 1], gain: [1, 1, 1], soft: 1, edge: 1, night: 0, lamps: 0, stars: 0 },
  dusk: { name: 'Shom', say: 'Quyosh hozirgina botdi', at: [276, -2.8], beam: [.15, .07, .055], vault: [.11, .115, .17], gain: [10, 10, 10], soft: .018, edge: 0, night: .65, lamps: 1, stars: .2, fill: 1.9 },
  night: { name: 'Tun', say: 'To‘lin oy, chiroqlar yoniq', at: null, beam: [.046, .057, .075], vault: [.022, .029, .045], gain: [.020, .025, .035], soft: 1, edge: .9, night: 1, lamps: 1, stars: 1 },
};
/** What holds where the eye is. night: 0 by day, 1 by night, for whatever is lit by lamps. sun: how much of the sun gets there; lid: 1 under the closed cloud, 0 above it. */
export const now = { kind: 'clear' as Sort, day: DAYS.clear, sun: 1, lid: 0, hour: 'day' as Hour, time: HOURS.day, night: 0 };
/** For the shaders. uMist: what a metre takes, height it thins by; uDay: sun, wetness, closed cloud, rain; uBeam, uVault: direct light and light of the sky against full day; uNight: night, lamps lit. */
export const sheet = { uMist: { value: new THREE.Vector4(0, 1000, 0, 0) }, uWhite: { value: new THREE.Vector3() }, uDay: { value: new THREE.Vector4(1, 0, 0, 0) }, uBeam: { value: new THREE.Vector3(1, 1, 1) }, uVault: { value: new THREE.Vector3(1, 1, 1) }, uNight: { value: new THREE.Vector2(0, 0) },
  /** The jet's landing light: where it is and how bright, and where it looks. */ uLand: { value: new THREE.Vector4(0, 0, 0, 0) }, uAim: { value: new THREE.Vector3(0, 0, -1) } };
export function choose(k: Sort) { now.kind = k; now.day = DAYS[k]; }
export function chooseHour(k: Hour) { now.hour = k; now.time = HOURS[k]; now.night = now.time.night; const t = now.time; sheet.uBeam.value.set(...t.beam); sheet.uVault.value.set(...t.vault); sheet.uNight.value.set(t.night, t.lamps); }
const way = new THREE.Vector3();
/** The lamp on the nose leg of the jet `o`, k how far it is lit. Only after dark does it light anything. */
export function landing(o: THREE.Object3D, k: number) { const on = now.time.lamps ? k : 0; if (on) { way.set(0, -.8, -5.3).applyQuaternion(o.quaternion).add(o.position); sheet.uLand.value.set(way.x, way.y, way.z, on); sheet.uAim.value.set(0, -.05, -1).normalize().applyQuaternion(o.quaternion); } else sheet.uLand.value.w = 0; }
/** Works out the day for an eye at height h; sine is how high the sun stands. */
export function feel(h: number, sine: number) {
  const d = now.day, y = Math.max(0, h); now.lid = d.lid ? 1 - smooth(d.lid[0] + (d.lid[1] - d.lid[0]) * .7, d.lid[1], y) : 0;
  const m = d.lid ? d.mist[0] * now.lid : d.mist[0], up = m * d.mist[1] * Math.exp(-y / d.mist[1]) / sine; now.sun = (d.lid ? 1 - .97 * now.lid : 1) * Math.exp(-(d.lid ? 0 : up) * 4);
  sheet.uMist.value.set(m, d.mist[1], 0, 0); sheet.uWhite.value.set(...d.white).multiply(sheet.uVault.value); sheet.uDay.value.set(now.sun * now.time.edge, d.wet, now.lid, clamp(d.rain * now.lid));
}

/** By day, in clear air, a lamp drawn at a fixed size on the screen is lost beyond `m` metres: how much of its size is left. At night and in mist all of it. */
export const faint = (d: number, m: number) => { const on = Math.max(sheet.uNight.value.y, Math.min(1, sheet.uMist.value.x / 2e-3)); return Math.min(1, m / Math.max(d, 1)) * (1 - on) + on; };
