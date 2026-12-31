import { KNOTS, clamp, type Flight } from './flight';
import { RUNWAY } from './terrain-height';

/** Harder landings, chosen on the landing's card: a strong wind from the side, or an engine that has stopped */
export type Trial = '' | 'cross' | 'glide';
export const TRIALS: [string, Trial][] = [['Oddiy', ''], ['Yon shamol', 'cross'], ["Dvigatel o'chgan", 'glide']];
export const isTrial = (s: string | null): s is Trial => s === 'cross' || s === 'glide';
/** Metres a second, and how far round from the runway's own direction it blows. About 22 knots, what these jets are still allowed to land in. */
export const CROSS = { speed: 11.5, from: 1.4 };
/** Knots at which a jet without an engine comes furthest, and metres it glides for each metre of height, wheels up and wheels down. Measured in this flight model. */
export const BEST = 240, FAR = [8, 4.2];
/** From this far out the wheels may come down */
export const WHEELS = 1700;

/** Metres of way that are left over once the runway is reached; less than nothing: it will not be reached like this */
export function spare(f: Flight) {
  const togo = f.pos.z - RUNWAY.aimZ, last = Math.min(togo, WHEELS), high = f.heightAboveGround + (f.indicated ** 2 - (150 / KNOTS) ** 2) / 19.6 * 0.6;
  const need = Math.max(0, togo - last) / FAR[0] + last / FAR[f.controls.gearDown || togo < WHEELS + 400 ? 1 : 0];
  return (high - need) * FAR[0];
}

/** What to do next with a dead engine */
export function gliding(f: Flight, by: (touch: string, keys: string) => string, elapsed: number): string {
  const kt = f.indicated * KNOTS, togo = f.pos.z - RUNWAY.aimZ, h = f.heightAboveGround, left = spare(f), side = f.pos.x;
  if (f.onGround || h < 3) return '';
  if (elapsed < 5) return "Dvigatel o'chdi. Balandlikni tejab, yo'lakka sirpanib boring";
  if (h < 45 && togo < 900 && left > 1100 && !f.controls.brake) return by("Tezlik katta: tormozni bosing", "Tezlik katta: B ni bosing");
  if (h < 45) return by("Burunni ohista ko'taring", "S ni ohista bosing: burun ko'tariladi");
  if (togo < WHEELS && !f.controls.gearDown) return by("Endi shassini bosing: g'ildiraklar chiqadi", "Endi G ni bosing: g'ildiraklar chiqadi");
  if (togo > WHEELS + 300 && f.controls.gearDown) return by("Shassini yig'ing: u sizni sekinlatadi", "G ni bosib, shassini yig'ing: u sizni sekinlatadi");
  if (Math.abs(side) > 60 + togo * 0.05) return side > 0 ? "Yo'lak chapda: ohista chapga buriling" : "Yo'lak o'ngda: ohista o'ngga buriling";
  if (kt < BEST - 35 && h > 150) return "Tezlik tushib ketdi: burunni biroz pastga tushiring";
  if (left < -300) return "Balandlik kam: keskin burilmang, tezlikni 240 kt da ushlang";
  if (left > 2600) return by("Juda balandsiz: tormozni bosing, tezroq pasayasiz", "Juda balandsiz: B ni bosing, tezroq pasayasiz");
  if (f.controls.brake) return by("Tormozni o'chiring: balandlikni tejang", "B ni bosib, tormozni o'chiring: balandlikni tejang");
  if (kt > BEST + 35 && h > 150) return "Tezlik katta: burunni biroz ko'taring";
  return `Yaxshi: tezlikni 240 kt atrofida ushlang. Yo'lakkacha ${(Math.max(0, togo) / 1000).toFixed(1).replace('.', ',')} km`;
}

/** A pilot for the tests: it flies the glide with the same stick, wheels and brake as the player */
export function glidePilot(f: Flight, dt: number) {
  const c = f.controls, togo = f.pos.z - RUNWAY.aimZ, h = f.heightAboveGround, kt = f.indicated * KNOTS, { bank } = f.attitude();
  if (f.onGround) { c.pitch = 0; c.roll = 0; c.yaw = clamp(f.pos.x * 0.004 + f.vel.x * 0.03, -0.3, 0.3); c.brake = f.speed < 95; return; }
  if (togo < WHEELS) { c.gearDown = true; c.flaps = 1; }
  c.brake = spare(f) > (togo > WHEELS + 400 ? 1500 : 700) && h > 8;
  const now = Math.asin(clamp(f.vel.y / Math.max(f.speed, 1), -1, 1));
  let way = clamp((kt - BEST) * 0.004 - 0.115, -0.3, 0.05);
  if (togo < WHEELS) way = Math.max(-0.28, -(h - 12) / Math.max(togo + 50, 60));
  let push = (way - now) * 3 - f.rates.pitch * 0.9;
  if (h < 60) {
    // Rounding out: the sink dies away with the height, and the nose rises as the speed runs out.
    const { speed, angle } = f.spec.approach, sink = -(0.8 + h * 0.2), need = angle * clamp(speed / Math.max(f.indicated, 30), 0.5, 1.12) ** 2;
    push = (clamp(need + (sink + (sink - f.vel.y) * 1.6) / Math.max(f.speed, 40), -0.08, Math.min(angle + 0.06, f.spec.tail - 0.03)) - f.attitude().pitch) * 5 - f.rates.pitch * 0.8;
  }
  c.pitch += (clamp(push, -1, 1) - c.pitch) * Math.min(1, dt * 9);
  c.roll = clamp((clamp(-f.pos.x * 0.002 - f.vel.x * 0.03, -0.4, 0.4) - bank) * 1.6, -1, 1);
}
