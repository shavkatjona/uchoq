import { FEET, GEAR_LENGTH, KNOTS, type Flight } from '../sim/flight';
import type { Plane } from '../planes';
import { RUNWAY } from '../sim/terrain-height';

export type Mission = 'takeoff' | 'landing' | 'free' | 'range' | 'strike';

/** One short instruction for the moment, for people who have never flown a simulator. */
export function hint(f: Flight, plane: Plane, mission: Mission, elapsed: number, desk = false): string {
  // The same advice, in keys or in fingers
  const by = (touch: string, keys: string) => (desk ? keys : touch);
  const c = f.controls;
  const kt = f.indicated * KNOTS, ft = f.heightAboveGround * FEET;
  const { heading } = f.attitude();
  const north = Math.cos(heading) > 0.8;
  const togo = f.pos.z - RUNWAY.aimZ;

  if (f.stalling) return by("Tezlik kam! Dastakni qo'yib yuboring, tortqini oshiring", "Tezlik kam! S ni qo'yib yuboring, Shift ni bosib turing");
  if (mission === 'range' && elapsed < 9) return by("Halqani sharga to'g'rilab, Otishni bosing", "Halqani sharga to'g'rilab, Probelni bosing");
  if (mission === 'range' && elapsed < 18) return by("Raketa tugmasi: raketa belgilangan sharga o'zi boradi", "R: raketa belgilangan sharga o'zi boradi");
  if (mission !== 'strike' && Math.hypot(f.pos.x, f.pos.z) > 38_000) return "Aerodromdan uzoqlashdingiz, orqaga buriling";

  if (f.fuel <= 0 && !f.onGround) return "Yoqilg'i tugadi: burunni pastroq tutib, tekis joyga sirpanib boring";

  if (f.onGround) {
    if (f.touchdown) return c.throttle > 0.05 ? by("Tortqini to'liq tushiring", "Q ni bosib turing: tortqi 0 ga tushsin") : c.brake ? "Yo'lak o'rtasida ushlab turing" : by('Tormozni bosing', 'Tormoz uchun B ni bosing');
    if (c.throttle < 0.6) return by("Tortqini tepaga suring", "Shift ni bosib turing: tortqi oshadi");
    if (c.brake) return by("Tormozni qo'yib yuboring", "B ni bosing: tormoz qo'yib yuboriladi");
    if (Math.abs(f.pos.x) > 7) return by(`Yo'lak o'rtasidan chetlashdingiz: dastakni biroz ${f.pos.x > 0 ? 'chapga' : "o'ngga"} suring`, `Yo'lak o'rtasidan chetlashdingiz: ${f.pos.x > 0 ? 'A' : 'D'} ni biroz bosing`);
    if (kt < 60 && c.throttle >= 0.6) return `Shamol ${f.breeze.x > 0 ? 'chapdan' : "o'ngdan"}, ${Math.round(Math.hypot(f.breeze.x, f.breeze.z) * KNOTS)} kt: yo'lak o'rtasini ushlang`;
    return kt < plane.rotate ? `Tezlik yig'ilyapti: ${Math.round(kt)} / ${plane.rotate + 5} kt` : by('Dastakni ohista pastga torting', 'S ni ohista bosing: burun ko\'tariladi');
  }

  if (f.gearTooFast) return `Shassi uchun tezlik baland: ${Math.round(f.spec.gearSpeed * KNOTS / 10) * 10} kt dan pastga tushiring`;
  if (f.gearJammed && elapsed % 30 < 6) return "Shassi eshigi tezlikda shikastlandi, endi yig'ilmaydi";

  if (mission === 'takeoff' && !f.touchdown) {
    if (ft < 100) return 'Burunni biroz tepada ushlang';
    if (c.gearDown && !f.gearJammed && ft < 1500) return by("Shassini yig'ing", "G ni bosing: shassi yig'iladi");
    if (c.flaps > 0 && ft < 2500) return by("Zakrilkani 0% ga o'tkazing", "F bilan zakrilkani 0% ga o'tkazing");
    if (elapsed < 75) return by("Ajoyib! Burilish uchun dastakni yonga suring", "Ajoyib! Burilish uchun A yoki D ni bosing");
  }

  const approach = togo > 0 && togo < 12_000 && north && Math.abs(f.pos.x) < togo * 0.5 + 60 && ft < 3500;
  if (approach && (mission === 'landing' || c.gearDown)) {
    if (!c.gearDown) return by('Shassini oching', 'G ni bosing: shassi ochiladi');
    if (ft < 45) return by("Tortqini tushiring, burunni ohista ko'taring", "Q bilan tortqini tushiring, S ni ohista bosing");
    if (c.flaps < 1) return by("Zakrilkani 100% qiling", "F bilan zakrilkani 100% qiling");
    if (kt > plane.approach[1]) return 'Tezlik baland: tortqini kamaytiring';
    if (kt < plane.approach[0]) return "Tezlik past: tortqini oshiring";
    const slope = Math.atan2(f.pos.y - GEAR_LENGTH, togo) * 180 / Math.PI;
    if (slope > 3.8) return "Balandsiz: burunni biroz tushiring";
    if (slope < 2.3) return "Pastsiz: burunni biroz ko'taring";
    if (Math.abs(f.pos.x) > 25 + togo * 0.03) return f.pos.x > 0 ? "Yo'lak chapda, biroz chapga buriling" : "Yo'lak o'ngda, biroz o'ngga buriling";
    if (togo > 5200 && Math.abs(f.breeze.x) > 1) return `Shamol ${f.breeze.x > 0 ? 'chapdan' : "o'ngdan"}: burun biroz ${f.breeze.x > 0 ? 'chapga' : "o'ngga"} qarab turadi, bu to'g'ri`;
    return "Yaxshi, yo'lak boshiga qarab boring";
  }
  if (f.lowFuel && !approach) return "Yoqilg'i kam: aerodromga qayting";
  if (mission === 'free' && elapsed < 9) return by('Dastak yonga: burilish. Pastga: burun tepaga', 'A va D: burilish. S: burun tepaga, W: pastga');
  return '';
}
