import { FEET, GEAR_LENGTH, KNOTS, type Flight } from '../sim/flight';
import type { Plane } from '../planes';
import { LINED, STOP, bendAhead, type Route } from '../sim/field';
import { inbound } from '../sim/terrain-height';

export type Mission = 'takeoff' | 'landing' | 'free' | 'range' | 'strike' | 'duel' | 'race' | 'escort' | 'refuel' | 'low' | 'learn';

/** One short instruction for the moment, for people who have never flown a simulator. */
export function hint(f: Flight, plane: Plane, mission: Mission, elapsed: number, desk = false, way?: Route): string {
  // The same advice, in keys or in fingers
  const by = (touch: string, keys: string) => (desk ? keys : touch);
  const c = f.controls;
  const kt = f.indicated * KNOTS, ft = f.heightAboveGround * FEET;
  const { heading } = f.attitude();
  const north = Math.cos(heading) > 0.8;
  const { dir, togo, side, lined } = inbound(f.pos, f.vel, heading), wind = f.breeze.x * dir;

  // Upside down a pull leads into the ground: first the wings, the shorter way round.
  const { bank } = f.attitude();
  if (f.pullUp && Math.abs(bank) > 1.4) return bank > 0 ? by('Yer yaqin! Avval dastakni chapga: tekislang', "Yer yaqin! Avval A ni bosib tekislang") : by("Yer yaqin! Avval dastakni o'ngga: tekislang", 'Yer yaqin! Avval D ni bosib tekislang');
  if (f.pullUp && f.heightAboveGround > 3) return by("Yer yaqin! Dastakni pastga torting", "Yer yaqin! S ni bosib turing");
  if (f.stalling) return by("Tezlik kam! Tortqini oshiring, dastakni bo'shating", "Tezlik kam! S ni qo'yib yuboring, Shift ni bosib turing");
  // The speed is back but the nose still points down, and one who was told to let go keeps letting go.
  if (f.fell < 25 && f.vel.y < -12 && !f.onGround) {
    if (kt < 175) return by("Speed is building: leave the stick alone [Tezlik yig'ilyapti: dastakni bo'sh qoldiring]", "Speed is building: don't pull yet [Tezlik yig'ilyapti: S ga hali tegmang]");
    // Straight down the bank means nothing: any pull leads out.
    if (Math.abs(bank) > 0.5 && f.vel.y > -0.9 * f.speed) return bank > 0 ? by('Speed is back: level the wings, stick left [Tezlik yetarli: qanotni tekislang, dastakni chapga]', 'Speed is back: level the wings with A [Tezlik yetarli: A bilan qanotni tekislang]')
      : by("Speed is back: level the wings, stick right [Tezlik yetarli: qanotni tekislang, dastakni o'ngga]", 'Speed is back: level the wings with D [Tezlik yetarli: D bilan qanotni tekislang]');
    return by('Speed is back: pull up gently [Tezlik yetarli: dastakni ohista pastga torting]', 'Speed is back: pull up gently with S [Tezlik yetarli: S ni ohista bosing]');
  }
  // In the lesson the card does the talking.
  if (mission === 'learn') return '';
  if (mission === 'range' && elapsed < 9) return by('Halqani shar ustiga keltirib, Otishni bosing', 'Halqani shar ustiga keltirib, Probelni bosing');
  if (mission === 'range' && elapsed < 18) return by("Raketani bosing: sharga o'zi boradi", "R ni bosing: raketa belgilangan sharga o'zi boradi");
  if (mission !== 'strike' && mission !== 'race' && Math.hypot(f.pos.x, f.pos.z) > 38_000) return 'Aerodrom uzoqda qoldi. Orqaga buriling';

  if (f.fuel <= 0 && !f.onGround) return "Yoqilg'i tugadi: burunni pastroq tutib, tekis joyga sirpanib boring";

  if (way?.active) return rolling(f, way, by);

  if (f.onGround) {
    if (f.attitude().pitch > f.spec.tail - 0.04 && kt > 50) return f.scraping ? by("Dum yerga tegdi! Dastakni bo'shating", "Dum yerga tegdi! S ni qo'yib yuboring") : by("Burun juda baland: dastakni biroz bo'shating", "Burun juda baland: S ni biroz qo'yib yuboring");
    if (f.touchdown && c.throttle > 0.8 && kt > 80) return by('Qayta uchyapsiz: dastakni ohista pastga torting', "Qayta uchyapsiz: S ni ohista bosing");
    if (f.touchdown) return c.throttle > 0.05 ? by('Tortqini oxirigacha tushiring', 'Q ni bosib turing: tortqi 0% ga tushsin') : c.brake ? (f.wet && kt > 50 ? "Yo'lak ho'l: to'xtash uzoqroq cho'ziladi, o'rtadan chiqmang" : "Yo'lak o'rtasidan chiqmang") : by('Tormozni bosing', 'B ni bosing: tormoz ishlaydi');
    if (c.throttle < 0.6) return by('Tortqini tepaga suring', 'Shift ni bosib turing: tortqi oshadi');
    if (c.brake) return by("Tormozni o'chiring: samolyot yuradi", "B ni bosing: tormoz o'chadi, samolyot yuradi");
    if (Math.abs(f.pos.x) > 7) return by(`Yo'lak o'rtasidan chetlashdingiz: dastakni biroz ${side > 0 ? 'chapga' : "o'ngga"} suring`, `Yo'lak o'rtasidan chetlashdingiz: ${side > 0 ? 'A' : 'D'} ni biroz bosing`);
    if (kt < 60 && c.throttle >= 0.6) return `Shamol ${f.breeze.x > 0 ? 'chapdan' : "o'ngdan"}, ${Math.round(Math.hypot(f.breeze.x, f.breeze.z) * KNOTS)} kt: yo'lak o'rtasini ushlang`;
    return kt < plane.rotate ? `Tezlik oshyapti: ${Math.round(kt)} / ${plane.rotate + 5} kt` : by('Dastakni ohista pastga torting', "S ni ohista bosing: burun ko'tariladi");
  }

  if (f.tooFast) return by('Tezlik haddan oshdi: tortqini kamaytiring', 'Tezlik haddan oshdi: Q ni bosib turing');
  if (f.gearTooFast) return `Shassi uchun tezlik baland: ${Math.round(f.spec.gearSpeed * KNOTS / 10) * 10} kt dan pastga tushiring`;
  if (f.gearJammed && elapsed % 30 < 6) return "Shassi eshigi tezlikda shikastlandi, endi yig'ilmaydi";

  if (mission === 'takeoff' && !f.touchdown) {
    if (ft < 100) return "Burunni biroz tepaga qaratib turing";
    if (c.gearDown && !f.gearJammed && ft < 1500) return by("Shassini bosing: g'ildiraklar yig'iladi", "G ni bosing: g'ildiraklar yig'iladi");
    if (c.flaps > 0 && ft < 2500) return by("Zakrilkani bosing: 0% bo'lsin", "F ni bosing: zakrilka 0% bo'lsin");
    if (elapsed < 75) return by('Ajoyib! Burilish uchun dastakni yonga suring', 'Ajoyib! Burilish uchun A yoki D ni bosing');
  }

  const approach = togo < 12_000 && lined && ft < 3500;
  if (approach && (mission === 'landing' || c.gearDown)) {
    if (!c.gearDown) return by("Shassini bosing: g'ildiraklar chiqadi", "G ni bosing: g'ildiraklar chiqadi");
    // The faster it sinks, the higher up: about three seconds are left to read this and act.
    if (ft < 45 || f.heightAboveGround < -f.vel.y * 3.2) return by("Burunni ohista ko'taring, tortqini tushiring", 'S ni ohista bosing, Q bilan tortqini tushiring');
    // A gust near the ground can take the lift away: there is no time left to wait for the round-out.
    if (f.heightAboveGround < 60 && f.vel.y < -5.6) return 'Sinking too fast: raise the nose a little [Tez pasayapsiz: burunni biroz ko\'taring]';
    if (c.flaps < 1) return by("Zakrilkani bosing: 100% bo'lsin", "F ni bosing: zakrilka 100% bo'lsin");
    // Four metres a second is usual here. Whatever else is wrong, this comes first.
    if (f.vel.y < -8.5) return "Juda tez pasayapsiz: burunni ko'taring, tortqini oshiring";
    if (kt > plane.approach[1]) return 'Tezlik katta: tortqini kamaytiring';
    if (kt < plane.approach[0]) return 'Tezlik kam: tortqini oshiring';
    const slope = Math.atan2(f.pos.y - GEAR_LENGTH, togo) * 180 / Math.PI;
    if (slope > 3.8) return 'Balandsiz: tortqini biroz kamaytiring';
    if (slope < 2.3) return "Pastsiz: tortqini biroz oshiring";
    // The runway is 23 m to each side: near its edge the way must be right long before the last moment.
    if (Math.abs(side) > 9 + Math.max(0, togo - 300) * 0.02) return side > 0 ? "Yo'lak chapda: biroz chapga buriling" : "Yo'lak o'ngda: biroz o'ngga buriling";
    if (togo > 5200 && Math.abs(wind) > 1) return `Shamol ${wind > 0 ? 'chapdan' : "o'ngdan"}: burun biroz ${wind > 0 ? 'chapga' : "o'ngga"} qarab turadi, bu to'g'ri`;
    return "Yaxshi! Yo'lak boshiga qarab uching";
  }
  // Past the runway: a round of the field and another try
  if (mission === 'landing' && ft > 150) {
    if (north && togo <= 0) return ft < 1200 ? "Qayta aylanamiz: tortqini oshirib, balandlang" : 'Endi chapga buriling va orqaga qayting';
    if (!north && f.pos.z < 8100) return `Yo'lak yonidan orqaga uching: yana ${Math.max(1, Math.round((8100 - f.pos.z) / 1000))} km`;
    if (!north) return "Endi yo'lakka qarab buriling";
  }
  if (f.lowFuel && !approach) return "Yoqilg'i kam: aerodromga qayting";
  if (mission === 'free' && elapsed < 9) return by("Dastak yonga: burilish. Pastga: ko'tarilish", "A va D: burilish. S: ko'tarilish, W: pasayish");
  if (mission === 'free' && elapsed < 17) return by("Osmonga barmoq qo'yib suring: yonga, orqaga yoki pastga, ekranlarga qaraysiz", "J va L ni bosib turing: yonga va orqaga qaraysiz");
  return '';
}

/** From the parking place to the runway: one thing at a time */
function rolling(f: Flight, way: Route, by: (touch: string, keys: string) => string): string {
  const c = f.controls, V = f.speed;
  if (f.cold) return by('Dvigatelni yoqish tugmasini bosing', 'Enter ni bosing: dvigatel yonadi');
  if (!f.running) {
    const i = f.spec.engines === 2 && f.spool[0] === 1 ? 1 : 0, name = f.spec.engines === 2 ? (i ? 'Ikkinchi dvigatel' : 'Birinchi dvigatel') : 'Dvigatel';
    return `${name} ${f.spool[i] < 0.3 ? "aylanyapti, hozir o't oladi" : "yondi, kuch to'playapti"}: ${Math.round(f.turns(i as 0 | 1) / 5) * 5}%`;
  }
  const bend = bendAhead(way.at), side = bend && bend.way > 0 ? "o'ngga" : 'chapga';
  if (V > 15) return by("Juda tez: tortqini tushiring, tormozni bosing", 'Juda tez: Q ni bosib turing, B bilan tormozlang');
  if (c.brake) return V > 1 && ((bend && bend.far < 60 && V > 8) || V > 13) ? 'Sekinlayapti. Tormozni ushlab turing' : by("Tormozni o'chiring: samolyot yuradi", "B ni bosing: tormoz o'chadi");
  // Soft ground holds the wheels: idle power, or the little that the taxiway needs, does not move it.
  if (!f.onPavement() && V < 4) return by("O'tda g'ildiraklar botadi: tortqini 60% gacha suring", "O'tda g'ildiraklar botadi: Shift bilan tortqini 60% ga oshiring");
  if (V < 2 && c.throttle < 0.17) return by('Tortqini 20% gacha suring', 'Shift ni bosing: tortqi 20% ga chiqsin');
  if (Math.abs(way.off) > 5) return `Yashil chiroqlar ${way.off > 0 ? 'chapda: chapga' : "o'ngda: o'ngga"} buriling`;
  if (bend && bend.far < 60 && V > 8.5) return `Oldinda burilish: tortqini tushirib, sekinlang`;
  if (bend && bend.far < 14) return by(`Yashil chiroqlar bo'ylab ${side} buriling`, `Yashil chiroqlar bo'ylab ${side} buriling: ${bend.way > 0 ? 'D' : 'A'}`);
  if (way.at > STOP - 40 && way.at < LINED) return "Yo'lak bo'sh: yo'lakka chiqing";
  return `Yashil chiroqlar bo'ylab yuring, yo'lakkacha ${Math.max(10, Math.round((LINED - way.at) / 10) * 10)} m`;
}

/** Hints that cannot wait: their box turns red. */
export const urgent = (text: string) => /^(Yer yaqin!|Tezlik kam!|Tezlik haddan|Juda tez(?!:)|Ko'z|Raketa |Hozir! (Tuzoq|Probel|T )|Orqangizda!|Raketa yaqin!|Radar sizni)/.test(text);
