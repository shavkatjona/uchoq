import { FEET, GEAR_LENGTH, KNOTS, type Flight } from '../sim/flight';
import type { Plane } from '../planes';
import { RUNWAY } from '../sim/terrain-height';

export type Mission = 'takeoff' | 'landing' | 'free';

/** One short instruction for the moment, for people who have never flown a simulator. */
export function hint(f: Flight, plane: Plane, mission: Mission, elapsed: number): string {
  const c = f.controls;
  const kt = f.indicated * KNOTS, ft = f.heightAboveGround * FEET;
  const { heading } = f.attitude();
  const north = Math.cos(heading) > 0.8;
  const togo = f.pos.z - RUNWAY.aimZ;

  if (f.stalling) return "Tezlik kam! Dastakni qo'yib yuboring, tortqini oshiring";
  if (Math.hypot(f.pos.x, f.pos.z) > 38_000) return "Aerodromdan uzoqlashdingiz, orqaga buriling";

  if (f.onGround) {
    if (f.touchdown) return c.throttle > 0.05 ? "Tortqini to'liq tushiring" : c.brake ? "Yo'lak o'rtasida ushlab turing" : 'Tormozni bosing';
    if (c.throttle < 0.6) return "Tortqini tepaga suring";
    if (c.brake) return "Tormozni qo'yib yuboring";
    return kt < plane.rotate ? `Tezlik yig'ilyapti: ${Math.round(kt)} / ${plane.rotate + 5} kt` : 'Dastakni ohista pastga torting';
  }

  if (mission === 'takeoff' && !f.touchdown) {
    if (ft < 100) return 'Burunni biroz tepada ushlang';
    if (c.gearDown && ft < 1500) return "Shassini yig'ing";
    if (c.flaps > 0 && ft < 2500) return "Zakrilkani 0% ga o'tkazing";
    if (elapsed < 75) return "Ajoyib! Burilish uchun dastakni yonga suring";
  }

  const approach = togo > 0 && togo < 12_000 && north && Math.abs(f.pos.x) < togo * 0.5 + 60 && ft < 3500;
  if (approach && (mission === 'landing' || c.gearDown)) {
    if (!c.gearDown) return 'Shassini oching';
    if (ft < 45) return "Tortqini tushiring, burunni ohista ko'taring";
    if (c.flaps < 1) return "Zakrilkani 100% qiling";
    if (kt > plane.approach[1]) return 'Tezlik baland: tortqini kamaytiring';
    if (kt < plane.approach[0]) return "Tezlik past: tortqini oshiring";
    const slope = Math.atan2(f.pos.y - GEAR_LENGTH, togo) * 180 / Math.PI;
    if (slope > 3.8) return "Balandsiz: burunni biroz tushiring";
    if (slope < 2.3) return "Pastsiz: burunni biroz ko'taring";
    if (Math.abs(f.pos.x) > 25 + togo * 0.03) return f.pos.x > 0 ? "Yo'lak chapda, biroz chapga buriling" : "Yo'lak o'ngda, biroz o'ngga buriling";
    return "Yaxshi, yo'lak boshiga qarab boring";
  }
  if (mission === 'free' && elapsed < 9) return 'Dastak yonga: burilish. Pastga: burun tepaga';
  return '';
}
