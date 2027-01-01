import { FEET, GEAR_LENGTH, KNOTS, type Flight } from '../sim/flight';
import type { Plane } from '../planes';
import { LINED, STOP, bendAhead, type Route } from '../sim/field';
import { RUNWAY, inbound } from '../sim/terrain-height';

export type Mission = 'takeoff' | 'landing' | 'free' | 'range' | 'strike' | 'duel' | 'race' | 'escort' | 'refuel' | 'low' | 'learn';

/** One short instruction for the moment, for people who have never flown a simulator. */
export function hint(f: Flight, plane: Plane, mission: Mission, elapsed: number, desk = false, way?: Route, easy = false): string {
  // The same advice, in keys or in fingers
  const by = (touch: string, keys: string) => (desk ? keys : touch);
  const c = f.controls;
  const kt = f.indicated * KNOTS, ft = f.heightAboveGround * FEET;
  const { heading } = f.attitude();
  const { dir, togo, side, lined } = inbound(f.pos, f.vel, heading), wind = f.breeze.x * dir;
  /** Metres of runway still ahead */
  const left = RUNWAY.halfLength + f.pos.z * dir;

  // Upside down a pull leads into the ground: first the wings, the shorter way round.
  const { bank } = f.attitude();
  if (f.pullUp && Math.abs(bank) > 1.4) return bank > 0 ? by('Terrain! Level first: stick left [Yer yaqin! Avval dastakni chapga: tekislang]', 'Terrain! Level first: hold A [Yer yaqin! Avval A ni bosib tekislang]') : by("Terrain! Level first: stick right [Yer yaqin! Avval dastakni o'ngga: tekislang]", 'Terrain! Level first: hold D [Yer yaqin! Avval D ni bosib tekislang]');
  if (f.pullUp && f.heightAboveGround > 3) return by('Terrain! Pull the stick down [Yer yaqin! Dastakni pastga torting]', 'Terrain! Hold S [Yer yaqin! S ni bosib turing]');
  if (f.stalling) return by("Low speed! Add throttle, ease off the stick [Tezlik kam! Tortqini oshiring, dastakni bo'shating]", "Low speed! Let go of S, hold Shift [Tezlik kam! S ni qo'yib yuboring, Shift ni bosib turing]");
  // The speed is back but the nose still points down, and one who was told to let go keeps letting go.
  if (f.fell < 25 && f.vel.y < -12 && f.heightAboveGround > 25) {
    if (kt < 175) return by("Speed is building: leave the stick alone [Tezlik yig'ilyapti: dastakni bo'sh qoldiring]", "Speed is building: don't pull yet [Tezlik yig'ilyapti: S ga hali tegmang]");
    // Straight down the bank means nothing: any pull leads out.
    if (Math.abs(bank) > 0.5 && f.vel.y > -0.9 * f.speed) return bank > 0 ? by('Speed is back: level the wings, stick left [Tezlik yetarli: qanotni tekislang, dastakni chapga]', 'Speed is back: level the wings with A [Tezlik yetarli: A bilan qanotni tekislang]')
      : by("Speed is back: level the wings, stick right [Tezlik yetarli: qanotni tekislang, dastakni o'ngga]", 'Speed is back: level the wings with D [Tezlik yetarli: D bilan qanotni tekislang]');
    return by('Speed is back: pull up gently [Tezlik yetarli: dastakni ohista pastga torting]', 'Speed is back: pull up gently with S [Tezlik yetarli: S ni ohista bosing]');
  }
  // In the lesson the card does the talking.
  if (mission === 'learn') return '';
  // Left hanging on its side or on its back, the jet does not come level by itself, and nobody who has never flown knows why it sinks.
  if ((mission === 'free' || mission === 'range' || mission === 'takeoff' || mission === 'landing') && !f.onGround && f.fuel > 0 && Math.abs(bank) > 1.15 && f.vel.y < -8 && Math.abs(c.pitch) < 0.15
    // A beginner who does as told keeps the words until the job is done; later on they would only get in the way.
    && (Math.abs(c.roll) < 0.15 || (elapsed < 120 && c.roll * bank < 0))) {
    const over = Math.abs(bank) > 1.9 ? "You're upside down" : 'You are sinking on your side', uz = Math.abs(bank) > 1.9 ? "Ag'darilib qoldingiz" : 'Yonboshlab pasayapsiz';
    return bank > 0 ? by(`${over}: stick left until the wings are level [${uz}: dastakni chapga, qanot tekislanguncha]`, `${over}: hold A until the wings are level [${uz}: qanot tekislanguncha A ni bosing]`)
      : by(`${over}: stick right until the wings are level [${uz}: dastakni o'ngga, qanot tekislanguncha]`, `${over}: hold D until the wings are level [${uz}: qanot tekislanguncha D ni bosing]`);
  }
  if (mission === 'range' && elapsed < 9) return by('Put the ring on the balloon and tap Fire [Halqani shar ustiga keltirib, Otishni bosing]', 'Put the ring on the balloon and press Space [Halqani shar ustiga keltirib, Probelni bosing]');
  if (mission === 'range' && elapsed < 18) return by("Tap Missile: it finds the balloon by itself [Raketani bosing: sharga o'zi boradi]", "Press R: the missile finds the marked balloon by itself [R ni bosing: raketa belgilangan sharga o'zi boradi]");
  if (mission !== 'strike' && mission !== 'race' && Math.hypot(f.pos.x, f.pos.z) > 38_000) return 'The airfield is far behind. Turn back [Aerodrom uzoqda qoldi. Orqaga buriling]';

  if (f.fuel <= 0 && !f.onGround) return "Out of fuel: keep the nose a little low and glide to flat ground [Yoqilg'i tugadi: burunni pastroq tutib, tekis joyga sirpanib boring]";

  if (way?.active) return rolling(f, way, by);

  // A jet that has just touched down often skips a few centimetres up again: for a second the words stay those of a jet on the ground.
  if (f.onGround || (f.touchdown && f.airTime < 1)) {
    // (Held gently, the nose stays at twelve degrees by itself, clear of the tail.)
    if (f.attitude().pitch > f.spec.tail - (f.touchdown && c.pitch <= 0.7 ? 0.015 : 0.04) && kt > 50) return f.scraping ? by("Tail strike! Ease off the stick [Dum yerga tegdi! Dastakni bo'shating]", "Tail strike! Let go of S [Dum yerga tegdi! S ni qo'yib yuboring]") : by("Nose too high: ease off the stick a little [Burun juda baland: dastakni biroz bo'shating]", "Nose too high: ease off S a little [Burun juda baland: S ni biroz qo'yib yuboring]");
    if (f.touchdown && c.throttle > 0.8 && kt > 80) return by('Going around: gently pull the stick down [Qayta uchyapsiz: dastakni ohista pastga torting]', 'Going around: gently press S [Qayta uchyapsiz: S ni ohista bosing]');
    // The F-16 is slowed by its own wing first: nose up at twelve degrees down to about 90 kt, if the runway is long enough for it.
    if (f.touchdown && plane.id === 'f16' && !c.brake && c.throttle <= 0.05 && f.attitude().pitch > 0.1 && left > (f.speed ** 2 - 2100) / 2 + 400) return kt > 90 ? by('Hold the nose up: the wing slows the jet [Burunni baland tutib turing: qanot samolyotni sekinlatadi]', 'Hold the nose up with S: the wing slows the jet [S bilan burunni baland tuting: qanot samolyotni sekinlatadi]') : by("Let the nose down, then tap Brake [Burunni ohista tushiring, keyin Tormozni bosing]", "Let go of S, then press B for the brakes [S ni qo'yib yuboring, keyin B ni bosing]");
    if (f.touchdown) return c.throttle > 0.05 ? by('Throttle all the way down [Tortqini oxirigacha tushiring]', 'Hold Q: throttle down to 0% [Q ni bosib turing: tortqi 0% ga tushsin]') : c.brake ? (f.wet && kt > 50 ? "Wet runway: it takes longer to stop. Stay on the centerline [Yo'lak ho'l: to'xtash uzoqroq cho'ziladi, o'rtadan chiqmang]" : "Stay on the centerline [Yo'lak o'rtasidan chiqmang]") : by('Tap Brake [Tormozni bosing]', 'Press B for the brakes [B ni bosing: tormoz ishlaydi]');
    if (c.throttle < 0.6) return by('Push the throttle up [Tortqini tepaga suring]', 'Hold Shift to add throttle [Shift ni bosib turing: tortqi oshadi]');
    if (c.brake) return by("Release the brake and the jet will roll [Tormozni o'chiring: samolyot yuradi]", "Press B to release the brake: the jet will roll [B ni bosing: tormoz o'chadi, samolyot yuradi]");
    // Fast enough to fly, the way off the runway is up, wherever the jet stands on it.
    if (Math.abs(f.pos.x) > 7 && kt < plane.rotate) return by(`Off the centerline: a little ${side > 0 ? 'left' : 'right'} stick [Yo'lak o'rtasidan chetlashdingiz: dastakni biroz ${side > 0 ? 'chapga' : "o'ngga"} suring]`, `Off the centerline: tap ${side > 0 ? 'A' : 'D'} [Yo'lak o'rtasidan chetlashdingiz: ${side > 0 ? 'A' : 'D'} ni biroz bosing]`);
    if (kt < 60 && c.throttle >= 0.6) return `Wind from the ${f.breeze.x > 0 ? 'left' : 'right'}, ${Math.round(Math.hypot(f.breeze.x, f.breeze.z) * KNOTS)} kt: hold the centerline [Shamol ${f.breeze.x > 0 ? 'chapdan' : "o'ngdan"}, ${Math.round(Math.hypot(f.breeze.x, f.breeze.z) * KNOTS)} kt: yo'lak o'rtasini ushlang]`;
    // The nose is up far enough: from here the wing does the work, and a longer pull would only stand the jet on its tail.
    if (kt >= plane.rotate && f.attitude().pitch > 0.13) return "Hold the nose there: the jet lifts off by itself [Burunni shu holatda ushlang: samolyot o'zi ko'tariladi]";
    return kt < plane.rotate ? `Speed building: ${Math.round(kt)} / ${plane.rotate + 5} kt [Tezlik oshyapti: ${Math.round(kt)} / ${plane.rotate + 5} kt]` : by('Rotate: gently pull the stick down [Dastakni ohista pastga torting]', "Rotate: gently press S [S ni ohista bosing: burun ko'tariladi]");
  }

  if (f.tooFast) return by('Overspeed: throttle back [Tezlik haddan oshdi: tortqini kamaytiring]', 'Overspeed: hold Q [Tezlik haddan oshdi: Q ni bosib turing]');
  if (f.gearTooFast) return `Too fast for the gear: slow below ${Math.round(f.spec.gearSpeed * KNOTS / 10) * 10} kt [Shassi uchun tezlik baland: ${Math.round(f.spec.gearSpeed * KNOTS / 10) * 10} kt dan pastga tushiring]`;
  if (f.gearJammed && elapsed % 30 < 6) return "Gear doors damaged by the speed: the gear won't retract [Shassi eshigi tezlikda shikastlandi, endi yig'ilmaydi]";

  if (mission === 'takeoff' && !f.touchdown) {
    if (ft < 100) return 'Keep the nose a little up [Burunni biroz tepaga qaratib turing]';
    // One long hard pull stands the jet on its tail, where even the burner cannot keep the speed: first the nose, then the wheels.
    // (Once the hand pushes, the words stay until the nose is down where a climb can be held.)
    if (elapsed < 120 && f.attitude().pitch > (c.pitch < -0.1 && !easy ? 0.2 : Math.abs(bank) < 0.5 ? 0.33 : 0.42) && kt < 270 && Math.abs(bank) < 1.4) return by('Nose too high: push the stick up a little [Burun juda baland: dastakni biroz tepaga suring]', 'Nose too high: tap W [Burun juda baland: W ni qisqa bosing]');
    if (c.gearDown && !f.gearJammed && ft < 6000) return by("Tap Gear: wheels up [Shassini bosing: g'ildiraklar yig'iladi]", "Press G: wheels up [G ni bosing: g'ildiraklar yig'iladi]");
    if (c.flaps > 0 && ft < 6000) return by("Tap Flaps until 0% [Zakrilkani bosing: 0% bo'lsin]", "Press F until the flaps are at 0% [F ni bosing: zakrilka 0% bo'lsin]");
    if (elapsed < 120) { const text = firstTurn(f, elapsed, by, easy); if (text) return text; }
  }

  // Past the touchdown marks and still in the air: what is left of the runway must be enough to come down and stop (3.2 m/s2 dry, 1.8 wet, as the jets do here).
  if ((mission === 'landing' || mission === 'free') && c.gearDown && c.throttle < 0.75 && togo <= 0 && left > 0 && Math.abs(side) < 60 && Math.abs(Math.cos(heading)) > 0.9 && ft < 200 && f.vel.y < 1.5) {
    // Without an engine nobody goes around: the jet has to come down here.
    const dead = f.flameout || f.starved;
    if (dead && left < f.speed ** 2 / (f.wet ? 3.6 : 6.4) + 200) return "Put it down now, then brake [Hozir yerga o'tiring, keyin tormozlang]";
    if (left < f.speed ** 2 / (f.wet ? 3.6 : 6.4) + 200) return by("Not enough runway left: full throttle, go around [Yo'lak yetmaydi: tortqini oxirigacha suring, qayta aylanamiz]", "Not enough runway left: hold Shift, go around [Yo'lak yetmaydi: Shift ni bosib turing, qayta aylanamiz]");
    // From higher up the power has to stay on until the round-out.
    if (ft > 45) return "Come down gently, keep the speed [Ohista pasaying, tezlikni ushlang]";
    if (dead || c.throttle <= 0.05) return "Settle down gently: hold the nose [Ohista o'tiring: burunni ushlang]";
    return by("Settle down gently: throttle back, hold the nose [Ohista o'tiring: tortqini tushiring, burunni ushlang]", "Settle down gently: throttle back with Q, hold the nose [Ohista o'tiring: Q bilan tortqini tushiring, burunni ushlang]");
  }
  // Crossing the line of the runway is not being on it: far out the nose has to come round first.
  const swing = intercept(f.pos, heading), across = mission === 'landing' && dir > 0 && togo > 2500 && Math.abs(swing) > ((swing > 0 ? -bank : bank) > 0.2 ? 0.06 : 0.3);
  const approach = togo < 12_000 && lined && ft < 3500 && !across;
  if (approach && (mission === 'landing' || c.gearDown)) {
    if (!c.gearDown) return by("Tap Gear: wheels down [Shassini bosing: g'ildiraklar chiqadi]", "Press G: wheels down [G ni bosing: g'ildiraklar chiqadi]");
    // Full power and no longer sinking: the pilot has decided to go around, and words about too much speed would talk them out of it.
    if (c.throttle > 0.75 && f.vel.y > -1 && togo < 3500) return 'Going around: climb straight ahead [Qayta aylanamiz: to\'g\'ri balandlang]';
    // The same low down while the power still has to lift it: words about the flare would take the power away.
    if (c.throttle > 0.75 && kt < plane.approach[0] && f.heightAboveGround < 60 && togo < 3500) return by("Going around: keep the power, hold the nose [Qayta aylanamiz: tortqi to'la tursin, burunni ushlang]", "Going around: keep the power, hold the nose with S [Qayta aylanamiz: tortqi to'la tursin, S bilan burunni ushlang]");
    // Slow and falling, the last thing to do is to take power away.
    if (kt < plane.approach[0] - 4 && f.vel.y < -4.6) return by('Too slow: throttle up, hold the nose [Sekinsiz: tortqini oshiring, burunni ushlang]', 'Too slow: hold Shift, keep the nose up [Sekinsiz: Shift ni bosing, burunni ushlang]');
    // The faster it sinks, the higher up: about three seconds are left to read this and act.
    if (ft < 45 || f.heightAboveGround < -f.vel.y * 3.2) return by("Flare: gently raise the nose, throttle back [Burunni ohista ko'taring, tortqini tushiring]", 'Flare: gently press S, throttle back with Q [S ni ohista bosing, Q bilan tortqini tushiring]');
    // A gust near the ground can take the lift away: there is no time left to wait for the round-out.
    if (f.heightAboveGround < 60 && f.vel.y < -5.6) return "Sinking too fast: raise the nose a little [Tez pasayapsiz: burunni biroz ko'taring]";
    if (c.flaps < 1) return by("Tap Flaps until 100% [Zakrilkani bosing: 100% bo'lsin]", "Press F until the flaps are at 100% [F ni bosing: zakrilka 100% bo'lsin]");
    // Four metres a second is usual here. Whatever else is wrong, this comes first.
    if (f.vel.y < -8.5) return "Sink rate! Raise the nose, add throttle [Juda tez pasayapsiz: burunni ko'taring, tortqini oshiring]";
    if (kt > plane.approach[1]) return 'Too fast: throttle back [Tezlik katta: tortqini kamaytiring]';
    if (kt < plane.approach[0]) return 'Slow: add throttle [Tezlik kam: tortqini oshiring]';
    // Far out there is time for the slope later: first the line, judged by where the jet will be in a quarter of a minute.
    const soon = side + f.vel.x * dir * 15;
    if (togo > 2500 && Math.abs(soon) > 150 + togo * 0.02) return soon > 0 ? "Runway is to the left: turn left a little [Yo'lak chapda: biroz chapga buriling]" : "Runway is to the right: turn right a little [Yo'lak o'ngda: biroz o'ngga buriling]";
    const slope = Math.atan2(f.pos.y - GEAR_LENGTH, togo) * 180 / Math.PI;
    if (slope > 3.8) return 'High on the glideslope: ease the throttle back [Balandsiz: tortqini biroz kamaytiring]';
    if (slope < 2.3) return 'Low on the glideslope: add a little throttle [Pastsiz: tortqini biroz oshiring]';
    // The runway is 23 m to each side: near its edge the way must be right long before the last moment.
    if (Math.abs(side) > 9 + Math.max(0, togo - 300) * 0.02) return side > 0 ? "Runway is to the left: turn left a little [Yo'lak chapda: biroz chapga buriling]" : "Runway is to the right: turn right a little [Yo'lak o'ngda: biroz o'ngga buriling]";
    if (togo > 5200 && Math.abs(wind) > 1) return `Wind from the ${wind > 0 ? 'left' : 'right'}: the nose points a little ${wind > 0 ? 'left' : 'right'}, that's right [Shamol ${wind > 0 ? 'chapdan' : "o'ngdan"}: burun biroz ${wind > 0 ? 'chapga' : "o'ngga"} qarab turadi, bu to'g'ri]`;
    return "Looking good! Aim for the start of the runway [Yaxshi! Yo'lak boshiga qarab uching]";
  }
  // Past the runway: a round of the field and another try
  if (mission === 'landing' && ft > 150 && !f.flameout && !f.starved) { const words = round(f, heading, togo, kt, ft, plane.approach[0]); if (words) return words; }
  if (f.lowFuel && !approach) return "Low fuel: return to base [Yoqilg'i kam: aerodromga qayting]";
  if (mission === 'free' && elapsed < 9 && !easy) return by('Stick a little sideways: bank. Then pull the stick down: turn [Dastakni sal yonga suring: qiyshayish. Keyin dastakni pastga torting: burilish]', 'Tap A or D: bank. Then hold S: turn [A yoki D: qiyshayish. Keyin S ni bosib turing: burilish]');
  if (mission === 'free' && elapsed < 9) return by("Stick sideways: turn. Stick down: climb [Dastak yonga: burilish. Pastga: ko'tarilish]", "A and D: turn. S: climb, W: dive [A va D: burilish. S: ko'tarilish, W: pasayish]");
  if (mission === 'free' && elapsed < 17) return by("Drag on the sky to look around: sideways, back, or down at the screens [Osmonga barmoq qo'yib suring: yonga, orqaga yoki pastga, ekranlarga qaraysiz]", 'Hold J or L to look sideways and back [J va L ni bosib turing: yonga va orqaga qaraysiz]');
  if (mission === 'free' && plane.id === 'f35' && elapsed < 25) return by('Tap the big screen: the map changes its range, the right half its page [Katta ekranni bosing: xarita masofasi, o\'ng tomonning sahifasi almashadi]', 'Click the big screen: the map changes its range, the right half its page [Katta ekranni bosing: xarita masofasi, o\'ng tomonning sahifasi almashadi]');
  return '';
}

/** How far each flight is in its first turn: 0 bank, 1 pull, 2 level out, 3 done */
const turns = new WeakMap<Flight, { at: number; stage: number; from: number }>();

/** The first turn, one step after the other: a stick only held sideways rolls the jet onto its back, and a pull held on leads straight up. */
function firstTurn(f: Flight, elapsed: number, by: (touch: string, keys: string) => string, easy: boolean): string {
  const { bank, pitch, heading } = f.attitude(), over = Math.abs(bank);
  let t = turns.get(f);
  if (!t || elapsed < t.at) turns.set(f, t = { at: elapsed, stage: 0, from: heading });
  t.at = elapsed;
  if (t.stage === 0 && over > (easy ? 0.3 : 0.75)) { t.stage = 1; t.from = heading; }
  // Forty-five degrees is a turn; so is less of it, if the nose has climbed too far meanwhile.
  if (t.stage === 1 && (Math.cos(heading - t.from) < 0.7 || pitch > 0.35)) t.stage = 2;
  if (t.stage === 2 && over < 0.15) t.stage = 3;
  if (t.stage === 3) return '';
  // The easy controls pull by themselves and come level when let go.
  if (easy && t.stage === 1) return by('Hold it there: the jet turns [Shunday ushlab turing: samolyot buriladi]', 'Keep holding it: the jet turns [Bosib turing: samolyot buriladi]');
  if (easy && t.stage === 2) return by('Good turn! Let the stick go [Yaxshi burilish! Dastakni qo\'yib yuboring]', 'Good turn! Let the key go [Yaxshi burilish! Tugmani qo\'yib yuboring]');
  if (t.stage === 2 || over > 1.3) {
    const say = t.stage === 2 ? 'Good turn! Now level out' : 'Too much bank', uz = t.stage === 2 ? 'Yaxshi burilish! Endi tekislang' : 'Juda qiyshaydi';
    return bank > 0 ? by(`${say}: stick left [${uz}: dastakni chapga suring]`, `${say}: press A [${uz}: A ni bosing]`) : by(`${say}: stick right [${uz}: dastakni o'ngga suring]`, `${say}: press D [${uz}: D ni bosing]`);
  }
  if (t.stage === 1) return by('Now pull the stick down: the jet turns [Endi dastakni pastga torting: samolyot buriladi]', 'Now hold S: the jet turns [Endi S ni bosib turing: samolyot buriladi]');
  return by('Nice! To turn, move the stick a little sideways [Ajoyib! Burilish uchun dastakni sal yonga suring]', 'Nice! To turn, tap A or D [Ajoyib! Burilish uchun A yoki D ni qisqa bosing]');
}

/** From the parking place to the runway: one thing at a time */
function rolling(f: Flight, way: Route, by: (touch: string, keys: string) => string): string {
  const c = f.controls, V = f.speed;
  if (f.cold) return by('Tap the engine start button [Dvigatelni yoqish tugmasini bosing]', 'Press Enter to start the engine [Enter ni bosing: dvigatel yonadi]');
  if (!f.running) {
    const i = f.spec.engines === 2 && f.spool[0] === 1 ? 1 : 0, two = f.spec.engines === 2, name = two ? (i ? 'Ikkinchi dvigatel' : 'Birinchi dvigatel') : 'Dvigatel', turning = f.spool[i] < 0.3, share = Math.round(f.turns(i as 0 | 1) / 5) * 5;
    return `${two ? (i ? 'Engine two' : 'Engine one') : 'Engine'} ${turning ? 'turning, about to light' : 'lit, spooling up'}: ${share}% [${name} ${turning ? "aylanyapti, hozir o't oladi" : "yondi, kuch to'playapti"}: ${share}%]`;
  }
  const bend = bendAhead(way.at), right = !!bend && bend.way > 0, side = right ? "o'ngga" : 'chapga', turn = right ? 'right' : 'left';
  if (V > 15) return by('Too fast: throttle down, tap Brake [Juda tez: tortqini tushiring, tormozni bosing]', 'Too fast: hold Q, brake with B [Juda tez: Q ni bosib turing, B bilan tormozlang]');
  if (c.brake) return V > 1 && ((bend && bend.far < 60 && V > 8) || V > 13) ? 'Slowing down. Keep the brake on [Sekinlayapti. Tormozni ushlab turing]' : by("Release the brake and the jet will roll [Tormozni o'chiring: samolyot yuradi]", "Press B to release the brake [B ni bosing: tormoz o'chadi]");
  // Soft ground holds the wheels: idle power, or the little that the taxiway needs, does not move it.
  if (!f.onPavement() && V < 4) return by("The wheels sink in the grass: throttle up to 60% [O'tda g'ildiraklar botadi: tortqini 60% gacha suring]", "The wheels sink in the grass: throttle up to 60% with Shift [O'tda g'ildiraklar botadi: Shift bilan tortqini 60% ga oshiring]");
  if (V < 2 && c.throttle < 0.17) return by('Throttle up to 20% [Tortqini 20% gacha suring]', 'Press Shift: throttle up to 20% [Shift ni bosing: tortqi 20% ga chiqsin]');
  // On the runway: no power before the nose points down it.
  if (way.turning) {
    if (!way.swing) return "Roll slowly to the centerline [Yo'lak o'rtasiga sekin yuring]";
    return way.swing > 0 ? "Turn right until the runway is straight ahead [Yo'lak ro'parangizda bo'lguncha o'ngga buriling]" : "Turn left until the runway is straight ahead [Yo'lak ro'parangizda bo'lguncha chapga buriling]";
  }
  if (Math.abs(way.off) > 5) return `The green lights are to the ${way.off > 0 ? 'left: turn left' : 'right: turn right'} [Yashil chiroqlar ${way.off > 0 ? 'chapda: chapga' : "o'ngda: o'ngga"} buriling]`;
  if (bend && bend.far < 60 && V > 8.5) return 'Turn ahead: throttle down, slow down [Oldinda burilish: tortqini tushirib, sekinlang]';
  if (bend && bend.far < 14) return by(`Follow the green lights, turn ${turn} [Yashil chiroqlar bo'ylab ${side} buriling]`, `Follow the green lights, turn ${turn}: ${bend.way > 0 ? 'D' : 'A'} [Yashil chiroqlar bo'ylab ${side} buriling: ${bend.way > 0 ? 'D' : 'A'}]`);
  if (way.at > STOP - 40 && way.at < LINED) return "Runway is clear: line up [Yo'lak bo'sh: yo'lakka chiqing]";
  return `Follow the green lights, ${Math.max(10, Math.round((LINED - way.at) / 10) * 10)} m to the runway [Yashil chiroqlar bo'ylab yuring, yo'lakkacha ${Math.max(10, Math.round((LINED - way.at) / 10) * 10)} m]`;
}

/** How far the nose is to the right of the way that meets the line of the runway well before its start, radians */
function intercept({ x, z }: { x: number; z: number }, heading: number) { const a = heading - Math.atan2(-x, Math.max(z - 3500, 1500)); return Math.atan2(Math.sin(a), Math.cos(a)); }

/** The round of the field after a landing that was broken off: up, left, back beside the runway, left again, and in. Each turn is called until the nose is round. */
function round(f: Flight, heading: number, togo: number, kt: number, ft: number, slow: number): string {
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), nose = wrap(heading), { x, z } = f.pos, c = f.controls;
  const up = togo <= 0 && Math.abs(nose) < 0.6 && ft < 1200;
  // The wheels and flaps stay out on this round, so the speed comes first: about 200 kt suit all four jets.
  if (kt > 225 && c.throttle > 0.1) return up ? 'Good climb: throttle back, hold about 200 kt [Yaxshi ko\'tarilyapsiz: tortqini kamaytirib, 200 kt atrofida ushlang]' : 'Too fast: throttle back to about 200 kt [Tezlik katta: tortqini kamaytiring, 200 kt yetadi]';
  if (up) return kt > 180 && f.vel.y > 3 ? 'Keep climbing to 1,200 ft [1200 ft gacha ko\'tariling]' : 'Go around: add throttle and climb [Qayta aylanamiz: tortqini oshirib, balandlang]';
  if (kt < slow + 8) return 'Slow: add throttle [Tezlik kam: tortqini oshiring]';
  const inbound = z > 8100 || (z > 4500 && Math.abs(nose) < 1.2 && Math.abs(x) < (z - 3500) * 0.7);
  // In: to the line of the runway well before its start. Out: back at some 3 km beside it; whoever still points ahead goes round by the left.
  const lane = x > 500 ? 3000 : -3000, off = inbound ? intercept(f.pos, heading) : wrap(nose - Math.PI - Math.max(-0.3, Math.min(0.3, (x - lane) / 8000))), left = off > 0 || (!inbound && off < -2);
  // One who is in the turn is told to go on until the nose is round; one who flies level hears of it again only when it is clearly off.
  const { bank } = f.attitude(), turning = (left ? -bank : bank) > 0.2;
  if (Math.abs(off) > (turning ? 0.06 : 0.35)) {
    if (inbound) return left ? "Turn left toward the runway [Yo'lakka qarab chapga buriling]" : "Turn right toward the runway [Yo'lakka qarab o'ngga buriling]";
    return left ? "Keep turning left, back past the runway [Chapga burilaverib, yo'lak yonidan orqaga qayting]" : "Turn right, back past the runway [O'ngga burilib, yo'lak yonidan orqaga qayting]";
  }
  if (ft > 2600) return 'High: come down to 1,500 ft [Balandsiz: 1500 ft gacha pasaying]';
  const far = inbound ? togo : 8100 - z, miles = Math.max(1, Math.round(far / 1852)), km = Math.max(1, Math.round(far / 1000));
  return inbound ? `Fly toward the runway: ${miles} NM to go [Yo'lakka qarab uching: yana ${miles} NM, taxminan ${km} km]` : `Fly downwind beside the runway: ${miles} NM to go [Yo'lak yonidan orqaga uching: yana ${miles} NM, taxminan ${km} km]`;
}

/** Hints that cannot wait: their box turns red. */
export const urgent = (text: string) => /^(Terrain!|Auto recovery|Low speed!|Overspeed|Sink rate!|You're (graying|blacking) out|Missile (launch|close)!|Now! (Tap Flares|Press (Space|T): flares)|Behind you!|Roll upright!|Stop pushing!|(Nose|(Left|Right) wing|Tail) hit:|Radar sees you!)/.test(text);
