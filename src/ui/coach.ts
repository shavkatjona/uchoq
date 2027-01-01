import { FEET, GEAR_LENGTH, KNOTS, type Flight } from '../sim/flight';
import type { Plane } from '../planes';
import { LINED, STOP, bendAhead, nextExit, type Route } from '../sim/field';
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
  // Fast, a balloon goes by before the ring is on it; slow, the nose no longer comes round.
  if (mission === 'range' && kt > 440 && c.throttle > 0.3) return by('Too fast to aim: throttle back [Nishonga olish uchun tezsiz: tortqini tushiring]', 'Too fast to aim: hold Q [Nishonga olish uchun tezsiz: Q ni bosing]');
  if (mission === 'range' && kt < 210 && c.throttle < 0.8) return by('Getting slow: add throttle [Tezlik kamayyapti: tortqini oshiring]', 'Getting slow: hold Shift [Tezlik kamayyapti: Shift ni bosing]');
  if (mission !== 'strike' && mission !== 'race' && mission !== 'duel' && Math.hypot(f.pos.x, f.pos.z) > 38_000) return `The airfield is far behind. ${homeward(f, desk)}`.replace('[', '[Aerodrom uzoqda qoldi. ');

  if (f.fuel <= 0 && !f.onGround) return "Out of fuel: keep the nose a little low and glide to flat ground [Yoqilg'i tugadi: burunni pastroq tutib, tekis joyga sirpanib boring]";

  if (way?.active) return rolling(f, way, by);

  // A jet that has just touched down often skips a few centimetres up again: for a second the words stay those of a jet on the ground.
  if (f.onGround || (f.touchdown && f.airTime < 1)) {
    turns.delete(f);
    // (Held gently, the nose stays at twelve degrees by itself, clear of the tail.)
    if (f.attitude().pitch > f.spec.tail - (f.touchdown && c.pitch <= 0.7 ? 0.015 : 0.04) && kt > 50) return f.scraping ? by("Tail strike! Ease off the stick [Dum yerga tegdi! Dastakni bo'shating]", "Tail strike! Let go of S [Dum yerga tegdi! S ni qo'yib yuboring]") : by("Nose too high: ease off the stick a little [Burun juda baland: dastakni biroz bo'shating]", "Nose too high: ease off S a little [Burun juda baland: S ni biroz qo'yib yuboring]");
    if (f.touchdown && c.throttle > 0.8 && kt > 80) return by('Going around: gently pull the stick down [Qayta uchyapsiz: dastakni ohista pastga torting]', 'Going around: gently press S [Qayta uchyapsiz: S ni ohista bosing]');
    // Rolling out: which way back, seen from where the wheels will be in three seconds
    const off = side + f.vel.x * dir * 3;
    // Slow enough to turn off: who wants to may roll on to the stand.
    const exit = f.touchdown && way?.open && kt < 38 && kt > 6 && c.throttle <= 0.3 && f.pos.x > -23 && f.pos.x < 30 ? nextExit(f.pos.z, f.attitude().heading) : null;
    if (exit && exit.far < 260 && Math.sin(f.attitude().heading) > 0.6) return "Roll on, off the runway [Yuravering: yo'lakdan chiqyapsiz]";
    if (exit && exit.far < 260) { const right = exit.side > 0; return exit.far > 70 ? `Exit in ${Math.round(exit.far / 50) * 50} m on the ${right ? 'right' : 'left'}: turn off there, or stop [Yon yo'l ${Math.round(exit.far / 50) * 50} m dan keyin ${right ? "o'ngda" : 'chapda'}: o'sha yerda buriling yoki to'xtang]` : `Exit on the ${right ? 'right' : 'left'}: turn off slowly, or stop [Yon yo'l ${right ? "o'ngda" : 'chapda'}: sekin buriling yoki to'xtang]`; }
    // The F-16 is slowed by its own wing first: nose up at twelve degrees down to about 90 kt, if the runway is long enough for it.
    const aloft = f.touchdown && plane.id === 'f16' && !c.brake && c.throttle <= 0.05 && f.attitude().pitch > 0.1 && left > (f.speed ** 2 - 2100) / 2 + 400;
    if (aloft && kt > 90 && Math.abs(off) > 6 && off * side > 0) return by(`Hold the nose up, a little ${off > 0 ? 'left' : 'right'} stick: off the centerline [Burunni baland tuting, dastakni biroz ${off > 0 ? 'chapga' : "o'ngga"} suring: yo'lak o'rtasidan chetlashdingiz]`, `Hold the nose up, tap ${off > 0 ? 'A' : 'D'}: off the centerline [Burunni baland tuting, ${off > 0 ? 'A' : 'D'} ni qisqa bosing: yo'lak o'rtasidan chetlashdingiz]`);
    if (aloft) return kt > 90 ? by('Hold the nose up: the wing slows the jet [Burunni baland tutib turing: qanot samolyotni sekinlatadi]', 'Hold the nose up with S: the wing slows the jet [S bilan burunni baland tuting: qanot samolyotni sekinlatadi]') : by("Let the nose down, then tap Brake [Burunni ohista tushiring, keyin Tormozni bosing]", "Let go of S, then press B for the brakes [S ni qo'yib yuboring, keyin B ni bosing]");
    if (f.touchdown && c.throttle <= 0.05 && kt > 12 && Math.abs(off) > (c.brake ? 6 : kt > 95 ? 14 : Infinity)) return off * side < 0 && Math.abs(side) > 2 ? by(`Enough: a little ${off > 0 ? 'left' : 'right'} stick back [Yetarli: dastakni biroz ${off > 0 ? 'chapga' : "o'ngga"} qaytaring]`, `Enough: tap ${off > 0 ? 'A' : 'D'} [Yetarli: ${off > 0 ? 'A' : 'D'} ni qisqa bosing]`)
      : by(`Off the centerline: a little ${off > 0 ? 'left' : 'right'} stick [Yo'lak o'rtasidan chetlashdingiz: dastakni biroz ${off > 0 ? 'chapga' : "o'ngga"} suring]`, `Off the centerline: tap ${off > 0 ? 'A' : 'D'} [Yo'lak o'rtasidan chetlashdingiz: ${off > 0 ? 'A' : 'D'} ni qisqa bosing]`);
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

  // The lever that holds the speed on the way down, wheels and flaps out
  const trim = f.spec.approach.throttle, much = (t: number) => `${Math.round(clamp01(t) * 20) * 5}%`, above = (t: number) => c.throttle > Math.round(clamp01(t) * 20) / 20 + 0.045;
  // The runway is 23 m to each side: near its edge the way must be right long before the last moment. What counts is where the jet will be
  // five seconds on: told by the place alone, a beginner keeps turning until the runway has gone by on the other side.
  const soon = side + f.vel.x * dir * (togo > 0 ? Math.min(5, Math.max(2.5, togo / Math.max(f.speed, 30))) : 2.5), edge = 11 + Math.max(0, togo - 300) * 0.016;
  const beside = Math.abs(soon) > edge ? (soon * side < 0 ? (soon > 0 ? "Enough: now turn back left a little [Yetarli: endi biroz chapga qayting]" : "Enough: now turn back right a little [Yetarli: endi biroz o'ngga qayting]")
    : soon > 0 ? "Runway is to the left: turn left a little [Yo'lak chapda: biroz chapga buriling]" : "Runway is to the right: turn right a little [Yo'lak o'ngda: biroz o'ngga buriling]") : '';
  // Past the touchdown marks and still in the air: what is left of the runway must be enough to come down and stop (3.2 m/s2 dry, 1.8 wet, as the jets do here).
  if ((mission === 'landing' || mission === 'free') && c.gearDown && c.throttle < 0.75 && togo <= 0 && left > 0 && Math.abs(side) < 60 && Math.abs(Math.cos(heading)) > 0.9 && ft < 200 && f.vel.y < (c.throttle < 0.1 ? 4 : 1.5)) {
    // Without an engine nobody goes around: the jet has to come down here.
    const dead = f.flameout || f.starved;
    if (dead && left < f.speed ** 2 / (f.wet ? 3.6 : 6.4) + 200) return "Put it down now, then brake [Hozir yerga o'tiring, keyin tormozlang]";
    if (left < f.speed ** 2 / (f.wet ? 3.6 : 6.4) + 200) return by("Not enough runway left: full throttle, go around [Yo'lak yetmaydi: tortqini oxirigacha suring, qayta aylanamiz]", "Not enough runway left: hold Shift, go around [Yo'lak yetmaydi: Shift ni bosib turing, qayta aylanamiz]");
    // From higher up the power has to stay on until the round-out.
    if (ft < 90 && f.vel.y < -4.6) return "Sinking too fast: raise the nose a little [Tez pasayapsiz: burunni biroz ko'taring]";
    if ((ft > 30 || (ft > 6 && f.vel.y > -3 && Math.abs(soon) > 13)) && f.vel.y < 1.2 && beside) return beside;
    if (ft < 70 && f.vel.y > -1.6 && c.throttle < 0.1 && left >= f.speed ** 2 / (f.wet ? 3.6 : 6.4) + 200) return f.vel.y > 1.2 ? by('Climbing again: push the stick up a little [Yana ko\'tarilyapsiz: dastakni biroz tepaga suring]', 'Climbing again: tap W [Yana ko\'tarilyapsiz: W ni qisqa bosing]') : by('Enough: let go of the stick, let it settle [Yetarli: dastakni qo\'yib yuboring, o\'zi o\'tiradi]', 'Enough: let go of S, let it settle [Yetarli: S ni qo\'yib yuboring, o\'zi o\'tiradi]');
    if (ft > 45 && f.vel.y > -2 && !dead && c.throttle > trim - 0.18) return `Come down: throttle back to ${much(trim - 0.2)} [Pasaying: tortqini ${much(trim - 0.2)} ga tushiring]`;
    // Coming down with the lever back: "keep the speed" alone does not keep it, and the jet falls the last metres.
    if (ft > 30 && !dead && kt < plane.approach[0] && c.throttle < trim) return by(`Slow: add throttle, to ${much(trim + 0.05)} [Sekinsiz: tortqini ${much(trim + 0.05)} ga oshiring]`, `Slow: add throttle with Shift, to ${much(trim + 0.05)} [Sekinsiz: Shift bilan tortqini ${much(trim + 0.05)} ga oshiring]`);
    if (ft > 45) return "Come down gently, keep the speed [Ohista pasaying, tezlikni ushlang]";
    if (dead || c.throttle <= 0.05) return "Settle down gently: hold the nose [Ohista o'tiring: burunni ushlang]";
    return by("Settle down gently: throttle back, hold the nose [Ohista o'tiring: tortqini tushiring, burunni ushlang]", "Settle down gently: throttle back with Q, hold the nose [Ohista o'tiring: Q bilan tortqini tushiring, burunni ushlang]");
  }
  // Crossing the line of the runway is not being on it: far out the nose has to come round first, and the jet has to be near the line.
  const off = Math.atan2(Math.sin(heading), Math.cos(heading)), across = mission === 'landing' && dir > 0 && togo > 2500 && (Math.abs(side) > 500 || Math.abs(off) > (off * bank < -0.05 ? 0.12 : 0.3));
  // Short of fuel, or with the wheels out again: the way home, one step at a time
  const homing = mission === 'free' && (f.lowFuel || (c.gearDown && elapsed > 30));
  if (homing && c.brake && !f.onGround && kt < 265 && ft > 300) return by('Slow enough: tap Brake, close it [Tezlik yetarli: Brake ni yana bosib yoping]', 'Slow enough: press B, close the brake [Tezlik yetarli: B ni yana bosib tormozni yoping]');
  // (On that way the height, the speed and the line come first: from too high up, too fast or still across the line, nobody gets down in time.)
  const approach = togo < 12_000 && lined && ft < 3500 && !across && (!homing || c.gearDown || (f.pos.y < togo * 0.1 && kt < 300 && Math.abs(side + f.vel.x * dir * 10) < 700 && Math.abs(Math.sin(heading)) < 0.25));
  if (approach && (mission === 'landing' || c.gearDown || homing)) {
    // (The way home is flown at 250 kt; the doors stand 300.)
    if (!c.gearDown && kt > (homing ? 265 : 235)) return c.throttle > 0.12 ? 'Too fast for the gear: throttle back to 10% [Shassi uchun tezsiz: tortqini 10% ga tushiring]'
      : 'Let it slow down, then the gear [Sekinlashini kuting, keyin shassi]';
    if (!c.gearDown) return by("Tap Gear: wheels down [Shassini bosing: g'ildiraklar chiqadi]", "Press G: wheels down [G ni bosing: g'ildiraklar chiqadi]");
    // Full power and no longer sinking: the pilot has decided to go around, and words about too much speed would talk them out of it.
    if (c.throttle > 0.75 && f.vel.y > -1 && togo < 3500) return 'Going around: climb straight ahead [Qayta aylanamiz: to\'g\'ri balandlang]';
    // The same low down while the power still has to lift it: words about the flare would take the power away.
    if (c.throttle > 0.75 && kt < plane.approach[0] && f.heightAboveGround < 60 && togo < 3500) return by("Going around: keep the power, hold the nose [Qayta aylanamiz: tortqi to'la tursin, burunni ushlang]", "Going around: keep the power, hold the nose with S [Qayta aylanamiz: tortqi to'la tursin, S bilan burunni ushlang]");
    // Slow and falling, the last thing to do is to take power away.
    if (kt < plane.approach[0] - 4 && f.vel.y < -4.6) return c.throttle > trim + 0.25 ? 'The power is coming: hold the nose, wait [Kuch kelyapti: burunni ushlab, kuting]' : by(`Too slow: throttle up to ${much(trim + 0.3)}, hold the nose [Sekinsiz: tortqini ${much(trim + 0.3)} ga oshiring, burunni ushlang]`, `Too slow: throttle up to ${much(trim + 0.3)} with Shift, hold the nose [Sekinsiz: Shift bilan tortqini ${much(trim + 0.3)} ga oshiring, burunni ushlang]`);
    // The faster it sinks, the higher up: about three seconds are left to read this and act.
    if (ft < 45 && ft > 6 && f.vel.y > -3 && Math.abs(soon) > 13 && beside) return beside;
    // A pull held on through the flare sends the jet up again.
    if (ft < 45 && f.vel.y > -1.6) return c.throttle > 0.05 ? by('Good: stop pulling, throttle all the way down [Yaxshi: tortmang, tortqini oxirigacha tushiring]', 'Good: let go of S, hold Q [Yaxshi: S ni qo\'yib yuboring, Q ni bosib turing]') : by('Good: stop pulling, let it settle [Yaxshi: tortmang, o\'zi o\'tiradi]', 'Good: let go of S, let it settle [Yaxshi: S ni qo\'yib yuboring, o\'zi o\'tiradi]');
    if (ft < 30 || f.heightAboveGround < -f.vel.y * 2.4) return by("Flare: gently raise the nose, throttle back [Burunni ohista ko'taring, tortqini tushiring]", 'Flare: gently press S, throttle back with Q [S ni ohista bosing, Q bilan tortqini tushiring]');
    // A gust near the ground can take the lift away: there is no time left to wait for the round-out.
    if (f.heightAboveGround < 60 && f.vel.y < -5.6) return "Sinking too fast: raise the nose a little [Tez pasayapsiz: burunni biroz ko'taring]";
    if (c.flaps < 1) return by("Tap Flaps until 100% [Zakrilkani bosing: 100% bo'lsin]", "Press F until the flaps are at 100% [F ni bosing: zakrilka 100% bo'lsin]");
    // Four metres a second is usual here. Whatever else is wrong, this comes first.
    // (High above the way in and high above the ground a steeper way down is what was asked for.)
    const steep = Math.atan2(f.pos.y, Math.max(togo, 1)), room = ft > 400 && (mission === 'landing' || togo > 1500) && steep > 0.065 ? (mission === 'landing' ? 2 : 3.5) : 0;
    if (f.vel.y < -6.5 - room && kt > plane.approach[0] + 4) return f.vel.y < -8.5 - room ? "Sink rate! Raise the nose a little [Juda tez pasayapsiz: burunni biroz ko'taring]" : "Sinking too fast: raise the nose a little [Tez pasayapsiz: burunni biroz ko'taring]";
    if (f.vel.y < -8.5 - room) return "Sink rate! Raise the nose, add throttle [Juda tez pasayapsiz: burunni ko'taring, tortqini oshiring]";
    // A nose left up after a turn or a dip carries the jet away over the runway, while the words speak of the line.
    if (mission !== 'landing' && f.vel.y > 2 && steep > 0.05 && ft > 200 && kt > plane.approach[0] - 4) return by("You're climbing: push the stick up a little [Ko'tarilib ketyapsiz: dastakni biroz tepaga suring]", "You're climbing: tap W [Ko'tarilib ketyapsiz: W ni qisqa bosing]");
    // The power that was taken off for the wheels has to come back before the speed is gone, line or no line.
    if (mission !== 'landing' && togo > 2500 && c.throttle < trim - 0.12 && kt < plane.approach[1] + 4 && steep < 0.075) return `Speed is nearly right: throttle up to ${much(trim)} [Tezlik deyarli joyida: tortqini ${much(trim)} ga oshiring]`;
    if (mission !== 'landing' && togo > 2500 && above(trim - 0.15) && kt > plane.approach[1] + 30) return `Too fast: throttle back to ${much(trim - 0.15)} [Tezlik katta: tortqini ${much(trim - 0.15)} ga tushiring]`;
    // Far out there is time for the slope later: first the line, judged by where the jet will be in a quarter of a minute.
    const later = side + f.vel.x * dir * 15;
    if (mission !== 'landing' && togo > 2500 && Math.abs(later) > 150 + togo * 0.02) {
      const dip = steep > 0.07 && f.vel.y > -5;
      return later > 0 ? `Runway is to the left: turn left a little${dip ? ', come down' : ''} [Yo'lak chapda: biroz chapga buriling${dip ? ', pasaying' : ''}]` : `Runway is to the right: turn right a little${dip ? ', come down' : ''} [Yo'lak o'ngda: biroz o'ngga buriling${dip ? ', pasaying' : ''}]`;
    }
    if (beside) return beside;
    // Far too fast on the way down, that throttle only holds the speed: it has to come nearly all the way back for a while.
    if (kt > plane.approach[1] + 15 && f.vel.y < -3 && above(trim - 0.3)) return `Too fast: throttle back to ${much(trim - 0.3)} [Tezlik katta: tortqini ${much(trim - 0.3)} ga tushiring]`;
    if (kt > plane.approach[1]) return !above(trim - 0.15) ? 'Fast, but slowing down: hold it there [Tezsiz, lekin sekinlayapsiz: shunday tursin]' : `Too fast: throttle back to ${much(trim - 0.15)} [Tezlik katta: tortqini ${much(trim - 0.15)} ga tushiring]`;
    // Slow and above the glideslope: the height is the speed that is missing, and more power would only lift the jet further.
    if (kt < plane.approach[0] + 2 && ft > 250 && f.vel.y > -3.5 && f.pos.y - GEAR_LENGTH > Math.max(togo, 1) * 0.06) return by('High and slow: push the stick up a little [Baland va sekinsiz: dastakni biroz tepaga suring]', 'High and slow: tap W [Baland va sekinsiz: W ni qisqa bosing]');
    if (kt < plane.approach[0]) return c.throttle > trim + 0.12 ? 'The speed is coming back: hold the throttle there [Tezlik qaytyapti: tortqi shunday tursin]' : `Slow: add throttle, to ${much(trim + 0.15)} [Tezlik kam: tortqini ${much(trim + 0.15)} ga oshiring]`;
    // Power that was added for the speed has to come off again, and the other way round.
    if (c.throttle > trim + 0.1 && kt > plane.approach[0] + 4) return `Speed is right: throttle back to ${much(trim)} [Tezlik joyida: tortqini ${much(trim)} ga tushiring]`;
    // The engine and the jet take seconds to answer. So the words look ahead here too, name the setting, and then ask for patience.
    const wait = Math.min(5, togo / Math.max(f.speed, 30) / 2), angle = (t: number) => Math.atan2(f.pos.y - GEAR_LENGTH + f.vel.y * t, togo - f.speed * t) * 180 / Math.PI, slope = angle(0), then = angle(wait);
    // (Not while the speed is still at its upper end: the next word would take the power away again.)
    if (c.throttle < trim - 0.06 && then < 3.2 && (kt < plane.approach[1] - 5 || then < 2.6)) return `Nearly on the glideslope: throttle up to ${much(trim)} [Yo'lga tushyapsiz: tortqini ${much(trim)} ga oshiring]`;
    if (slope > 3.5 || then > 3.7) return then < Math.min(slope, 3.7) - 0.05 ? 'High, but coming down to the glideslope: hold it there [Balandsiz, lekin yo\'lga tushyapsiz: shunday tursin]'
        : above(trim - 0.12) ? `High on the glideslope: throttle back to ${much(trim - 0.12)} [Balandsiz: tortqini ${much(trim - 0.12)} ga tushiring]` : ft < 160 || slope < 4.6 ? 'High, but coming down: hold it there [Balandsiz, lekin pasayapsiz: shunday tursin]' : by('High on the glideslope: push the stick up a little [Balandsiz: dastakni biroz tepaga suring]', 'High on the glideslope: tap W [Balandsiz: W ni qisqa bosing]');
    if (slope < 2.4 || then < 2.2) return then > Math.max(slope, 2.2) + 0.05 ? 'Low, but coming back to the glideslope: hold it there [Pastsiz, lekin yo\'lga qaytyapsiz: shunday tursin]'
      : c.throttle < trim + 0.08 ? `Low on the glideslope: add throttle, to ${much(trim + 0.1)} [Pastsiz: tortqini ${much(trim + 0.1)} ga oshiring]` : by('Low on the glideslope: raise the nose a little [Pastsiz: burunni biroz ko\'taring]', 'Low on the glideslope: tap S [Pastsiz: S ni qisqa bosing]');
    if (togo > 5200 && Math.abs(wind) > 1) return `Wind from the ${wind > 0 ? 'left' : 'right'}: the nose points a little ${wind > 0 ? 'left' : 'right'}, that's right [Shamol ${wind > 0 ? 'chapdan' : "o'ngdan"}: burun biroz ${wind > 0 ? 'chapga' : "o'ngga"} qarab turadi, bu to'g'ri]`;
    return "Looking good! Aim for the start of the runway [Yaxshi! Yo'lak boshiga qarab uching]";
  }
  if (homing && !approach) {
    // Over the runway and too high to come down on it: nobody turns away at this height with the wheels out. First straight ahead and up.
    if (c.gearDown && togo < 600 && left > -1500 && Math.abs(side) < 400 && Math.cos(heading) * dir > 0.9 && ft < 700) return c.throttle < 0.7 && kt < 190 ? by("Too high: full throttle, go around [Juda baland: tortqini oxirigacha suring, qayta aylanamiz]", "Too high: hold Shift, go around [Juda baland: Shift ni bosib turing, qayta aylanamiz]") : 'Go around: climb straight ahead [Qayta aylanamiz: to\'g\'ri balandlang]';
    const say = homeward(f, desk);
    return f.lowFuel ? `Low fuel. ${say}`.replace('[', "[Yoqilg'i kam. ") : say;
  }
  // Past the runway: a round of the field and another try, with the wheels out and no faster than they can bear
  if (mission === 'landing' && ft > 150 && !approach && !f.flameout && !f.starved) {
    if (ft < 1000 && f.vel.y < -4 || ft < 700 && f.vel.y < 2) return by('Raise the nose a little: climb [Burunni biroz ko\'taring: balandlang]', 'Tap S: climb [S ni qisqa bosing: balandlang]');
    // Once the lever is right, the speed sees to itself and the words go on with the way. On the way in the speed of the approach comes before the glideslope asks for everything at once.
    const late = dir > 0 && togo > 2500 && f.pos.z > TURN - 1500, brisk = late ? plane.approach[1] + 15 : 225;
    if (kt > brisk && c.throttle > trim - (late ? 0.05 : 0)) return `Fast enough: throttle back to ${much(trim - (late ? 0.1 : 0.1))} [Tezlik yetadi: tortqini ${much(trim - (late ? 0.1 : 0.1))} ga tushiring]`;
    // Wheels, flaps and a bank together cost more than the lever for level flight gives: before the speed is gone the words ask for more, ahead of the turn.
    if (kt < plane.approach[0] + (Math.abs(bank) > 0.25 ? 4 : 0) && c.throttle < trim + 0.2) return `Getting slow: throttle up to ${much(trim + 0.25)} [Tezlik kamayyapti: tortqini ${much(trim + 0.25)} ga oshiring]`;
    if (kt < plane.approach[1] && c.throttle < trim + (late ? 0 : 0.1)) return `Add throttle, to ${much(trim + (late ? 0.05 : 0.15))} [Tortqini ${much(trim + (late ? 0.05 : 0.15))} ga oshiring]`;
    if (ft > 1100 && f.vel.y > 3) return by('High enough: push the stick up a little, fly level [Balandlik yetadi: dastakni biroz tepaga suring, tekis uching]', 'High enough: tap W, fly level [Balandlik yetadi: W ni qisqa bosib, tekis uching]');
    if (togo <= 0 && ft < 700) return 'Go around: climb straight ahead [Qayta aylanamiz: to\'g\'ri balandlang]';
    return round(f, heading, togo, ft);
  }
  if (f.lowFuel && !approach) return "Low fuel: return to base [Yoqilg'i kam: aerodromga qayting]";
  if (mission === 'free' && elapsed < 9 && !easy) return by('Stick a little sideways: bank. Then pull the stick down: turn [Dastakni sal yonga suring: qiyshayish. Keyin dastakni pastga torting: burilish]', 'Tap A or D: bank. Then hold S: turn [A yoki D: qiyshayish. Keyin S ni bosib turing: burilish]');
  if (mission === 'free' && elapsed < 9) return by("Stick sideways: turn. Stick down: climb [Dastak yonga: burilish. Pastga: ko'tarilish]", "A and D: turn. S: climb, W: dive [A va D: burilish. S: ko'tarilish, W: pasayish]");
  if (mission === 'free' && elapsed < 17) return by("Drag on the sky to look around: sideways, back, or down at the screens [Osmonga barmoq qo'yib suring: yonga, orqaga yoki pastga, ekranlarga qaraysiz]", 'Hold J or L to look sideways and back [J va L ni bosib turing: yonga va orqaga qaraysiz]');
  if (mission === 'free' && plane.id === 'f35' && elapsed < 25) return by('Tap the big screen: the map changes its range, the right half its page [Katta ekranni bosing: xarita masofasi, o\'ng tomonning sahifasi almashadi]', 'Click the big screen: the map changes its range, the right half its page [Katta ekranni bosing: xarita masofasi, o\'ng tomonning sahifasi almashadi]');
  return '';
}

/** Where the way in begins, metres south of the field */
const GATE = 9500;

/** What each flight was last asked for on the way home. Once asked, it stays asked until it is done: words that come and go at a limit help nobody. */
const asked = new WeakMap<Flight, { turn: boolean; much: boolean; fast: boolean; slow: boolean; high: boolean; low: boolean; to: number; inbound: boolean }>();
function asks(f: Flight) { let a = asked.get(f); if (!a) asked.set(f, a = { turn: false, much: false, fast: false, slow: false, high: false, low: false, to: 2000, inbound: false }); return a; }
/** True from above `from` until below `to` */
const held = (was: boolean, now: number, from: number, to: number) => now > (was ? to : from);

/** Which way to turn to come home: first to the place where the way in begins, then along the runway. Near it the speed and the height come along with the turn,
    one at a time: a fast jet only circles round the place, and a high one flies over the field. */
function homeward(f: Flight, desk: boolean) {
  const { heading } = f.attitude(), { x, z } = f.pos, far = Math.hypot(x, z - GATE), nm = Math.max(1, Math.round(Math.hypot(x, z) / 1852)), a = asks(f);
  // Aimed straight at that place, a jet that cannot turn tightly enough circles round it for ever. So it goes past the field beside the runway first,
  // and turns in from there; one that comes from that side anyway turns in at once. (Six kilometres aside: a gentle turn at 250 kt is that wide.)
  // Turned in from far aside it would meet the line close to the field and be sent round again: it turns in only where it meets the line eleven kilometres out.
  if (a.inbound ? z < 4500 : (z > GATE + 2500 && z - Math.abs(x) / 1.96 > 11_000) || (z > 8500 + Math.abs(x) * 0.5 && Math.cos(heading) > 0.3) || (z > 8000 && Math.abs(x) > 7500 && Math.abs(x) < 16_000)) { a.inbound = !a.inbound; a.high = false; }
  // Onto the line of the runway, the more steeply the farther off it is
  // From aside and not far enough out it goes round a place beside the line, so that the line is not met too close to the field.
  const aside = Math.abs(x), to = a.inbound ? -Math.sign(x) * (aside > 3500 ? Math.max(1.1, Math.atan2(aside - 2500, z - 15_000)) : Math.min(1.1, aside / 3000)) : Math.atan2((x < 0 ? -6000 : 6000) - x, z - GATE - 5000);
  const turn = Math.atan2(Math.sin(to - heading), Math.cos(to - heading)), near = far < 15_000;
  a.turn = held(a.turn, Math.abs(turn), 0.2, 0.07); a.much = held(a.much, Math.abs(turn), 0.6, 0.4);
  // With the wheels out 200 kt suit all four jets, without them 250.
  const kt = f.indicated * KNOTS, out = f.controls.gearDown, V = out ? 200 : 250;
  a.fast = near && held(a.fast, kt, out ? 235 : 290, V + 12); a.slow = kt < (a.slow ? 185 : 165);
 const ft = f.pos.y * 3.281, slope = z * 3.281;
  // On the way in the height that is right falls with every mile; what was asked for stays the same until it is reached.
  const high = near && (a.high ? ft > a.to + 100 : ft > (a.inbound ? Math.min(2200, slope * 0.07) : 2200));
  if (high && (!a.high || (a.inbound && ft > slope * 0.08))) a.to = a.inbound ? Math.max(800, Math.min(2000, Math.floor(slope * 0.05 / 100) * 100)) : 1600;
  a.high = high;
  a.low = f.heightAboveGround * 3.281 < (a.low ? 1400 : 900);
  const way = a.turn ? [`turn ${turn < 0 ? 'left' : 'right'}${a.much ? '' : ' a little'}`, `${a.much ? '' : 'biroz '}${turn < 0 ? 'chapga' : "o'ngga"} buriling`] : ["keep flying straight", "to'g'ri uching"];
  // Once the throttle is back, height and speed go down together: one after the other, a fast jet comes to the line too high and has to go round.
  // Much too fast with the throttle back already: that is what the speed brake is for. Opened, it is closed again in good time (`hint`).
  if (near && !out && !f.controls.brake && kt > 330 && f.controls.throttle <= 0.15) {
    const [en, uz] = way[0] === 'keep flying straight' ? ['', ''] : [`${way[0]}, `, `${way[1]}, `];
    return desk ? `Runway ${nm} NM: too fast, ${en}press B: speed brake [Yo'lakkacha ${nm} NM: juda tez, ${uz}B ni bosing: tormoz]` : `Runway ${nm} NM: too fast, ${en}tap Brake [Yo'lakkacha ${nm} NM: juda tez, ${uz}Brake ni bosing]`;
  }
  const also = a.slow || (a.low && f.controls.throttle < 0.45 && kt < 220) ? (a.low ? ['add throttle and climb', "tortqini oshirib, ko'tariling"] : ['add throttle to 200 kt', 'tortqini oshiring, 200 kt yetadi'])
    // With the wheels out the speed comes first: their doors tear off long before the height is reached.
    : out && a.fast && f.controls.throttle > 0.3 ? [`throttle back to ${V} kt`, `tezlikni ${V} kt gacha tushiring`]
    : a.low ? ['climb to 1500 ft', "1500 ft gacha ko'tariling"]
    : a.fast && !(a.high && f.controls.throttle <= 0.15) ? (f.controls.throttle > 0.15 ? [`throttle back to ${V} kt`, `tezlikni ${V} kt gacha tushiring`] : [`let it slow to ${V} kt`, `tezlik ${V} kt ga tushsin`]) : a.high ? [`come down to ${a.to} ft`, `${a.to} ft gacha pasaying`] : null;
  if (also && !a.turn) way.splice(0, 2);
  const say = [way[0], also?.[0]].filter(Boolean).join(', '), uz = [way[1], also?.[1]].filter(Boolean).join(', ');
  return `Runway ${nm} NM: ${say} [Yo'lakkacha ${nm} NM: ${uz}]`;
}

/** How far each flight is in its first turn: 0 bank, 1 pull, 2 level out, 3 done */
const turns = new WeakMap<Flight, { at: number; stage: number; from: number }>();

/** Has the first turn been flown and levelled out? */
export const turned = (f: Flight) => turns.get(f)?.stage === 3;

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
  if (way.home && !f.running) return 'Engine off: it is running down [Dvigatel o\'chirildi: aylanishi sekinlayapti]';
  if (f.cold) return by('Tap the engine start button [Dvigatelni yoqish tugmasini bosing]', 'Press Enter to start the engine [Enter ni bosing: dvigatel yonadi]');
  if (!f.running) {
    const i = f.spec.engines === 2 && f.spool[0] === 1 ? 1 : 0, two = f.spec.engines === 2, name = two ? (i ? 'Ikkinchi dvigatel' : 'Birinchi dvigatel') : 'Dvigatel', turning = f.spool[i] < 0.3, share = Math.round(f.turns(i as 0 | 1) / 5) * 5;
    return `${two ? (i ? 'Engine two' : 'Engine one') : 'Engine'} ${turning ? 'turning, about to light' : 'lit, spooling up'}: ${share}% [${name} ${turning ? "aylanyapti, hozir o't oladi" : "yondi, kuch to'playapti"}: ${share}%]`;
  }
  const bend = bendAhead(way.at, way.path), right = !!bend && bend.way > 0, side = right ? "o'ngga" : 'chapga', turn = right ? 'right' : 'left';
  if (V > 15) return by('Too fast: throttle down, tap Brake [Juda tez: tortqini tushiring, tormozni bosing]', 'Too fast: hold Q, brake with B [Juda tez: Q ni bosib turing, B bilan tormozlang]');
  if (way.home && way.left < 45 && way.left >= 10 && V > 5) return by('Your stand is ahead: throttle down, tap Brake [Joyingiz oldinda: tortqini tushirib, tormozni bosing]', 'Your stand is ahead: hold Q, brake with B [Joyingiz oldinda: Q ni bosib turing, B bilan tormozlang]');
  if (way.home && way.left < 10) return V > 1 && c.brake ? 'Your stand: stop here [Joyingiz shu: shu yerda to\'xtang]' : by('Your stand: tap Brake and stop [Joyingiz shu: tormozni bosib to\'xtang]', 'Your stand: stop with B [Joyingiz shu: B bilan to\'xtang]');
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
  if (way.home) { const step = way.left > 250 ? 50 : 10, m = Math.max(10, Math.round(way.left / step) * step); return `Follow the green lights to parking, ${m} m to go [Yashil chiroqlar bo'ylab to'xtash joyiga yuring, yana ${m} m]`; }
  if (way.at > STOP - 40 && way.at < LINED) return "Runway is clear: line up [Yo'lak bo'sh: yo'lakka chiqing]";
  return `Follow the green lights, ${Math.max(10, Math.round((LINED - way.at) / 10) * 10)} m to the runway [Yashil chiroqlar bo'ylab yuring, yo'lakkacha ${Math.max(10, Math.round((LINED - way.at) / 10) * 10)} m]`;
}

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** So far behind the start of the runway the way back ends and the turn in begins, metres */
const TURN = 9500, AHEAD = 15;
/** What the words on the round last asked for: 1 left, -1 right; down */
const legs = new WeakMap<Flight, { turn: number; high: boolean }>();

/** The round of the field after a landing that was broken off: up, left, back beside the runway, left again, and in. Each turn is called until the nose is round. */
function round(f: Flight, heading: number, togo: number, ft: number): string {
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), nose = wrap(heading), { x, z } = f.pos;
  const inbound = z > TURN || (z > 3500 && Math.abs(nose) < 1.5);
  // In: across to the line of the runway, the nearer it is the more along it, so that one long turn leads in. Out: back at some 3 km beside it; whoever still points ahead goes round by the left.
  const lane = x > 500 ? 3000 : -3000, way = (x: number) => wrap(nose - (inbound ? Math.atan2(-x, 1000) : Math.PI + Math.max(-0.3, Math.min(0.3, (x - lane) / 8000)))), off = way(x), left = off > 0 || (!inbound && off < -2);
  // A turn once called is called until the nose is right for the place some seconds further on; after that it is left alone until it is clearly off. The same with the height.
  const leg = legs.get(f) ?? { turn: 0, high: false }; legs.set(f, leg);
  const { bank } = f.attitude(), lead = Math.abs(Math.tan(bank)) * 9.81 / Math.max(f.speed, 50) * 1.5, then = way(x + f.vel.x * AHEAD), side = left ? 1 : -1;
  if (leg.turn === side ? !(left ? then > lead || then < -2 : then < -lead) : Math.abs(off) > 0.35) leg.turn = leg.turn === side ? 0 : side; else if (leg.turn !== side) leg.turn = 0;
  leg.high = ft > (leg.high ? 1250 : 1600);
  if (leg.turn) {
    if (inbound) return left ? "Turn left toward the runway [Yo'lakka qarab chapga buriling]" : "Turn right toward the runway [Yo'lakka qarab o'ngga buriling]";
    return left ? "Keep turning left, back past the runway [Chapga burilaverib, yo'lak yonidan orqaga qayting]" : "Turn right, back past the runway [O'ngga burilib, yo'lak yonidan orqaga qayting]";
  }
  // The way in begins at some 1,200 ft: whoever comes to it higher never gets down to the glideslope.
  if (leg.high) return 'Too high: push the stick up a little, come down to 1,200 ft [Balandsiz: dastakni biroz tepaga suring, 1200 ft gacha pasaying]';
  const far = inbound ? togo : TURN - z, miles = Math.max(1, Math.round(far / 1852)), km = Math.max(1, Math.round(far / 1000));
  return inbound ? `Fly toward the runway: ${miles} NM to go [Yo'lakka qarab uching: yana ${miles} NM, taxminan ${km} km]` : `Fly downwind beside the runway: ${miles} NM to go [Yo'lak yonidan orqaga uching: yana ${miles} NM, taxminan ${km} km]`;
}

/** Hints that cannot wait: their box turns red. */
export const urgent = (text: string) => /^(Terrain!|Auto recovery|Low speed!|Overspeed|Sink rate!|You're (graying|blacking) out|Missile (launch|close)!|Now! (Tap Flares|Press (Space|T): flares)|Behind you!|Roll upright!|Too close!|Stop pushing!|(Nose|(Left|Right) wing|Tail) hit:|Radar sees you!)/.test(text);
