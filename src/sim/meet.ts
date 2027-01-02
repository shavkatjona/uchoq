import { join } from '../words';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, type Flight } from './flight';

/** Two flights beside a big aircraft: `escort` finds a silent airliner and leads it home, `refuel` takes fuel from a tanker in the air. */
export type Kind = 'escort' | 'refuel';
export const MEET = {
  escort: { height: 2700, speed: 165, hold: 20, follow: 22, seconds: 330 },
  refuel: { height: 5000, speed: 172, hold: 20, follow: 0, seconds: 300 },
} as const;
/** Where the jet belongs, in the big one's own axes: beside its left wing, or under its tail with the boom's end at the jet's filler */
const LEFT = new Vector3(-46, 4, 32), UNDER = new Vector3(0, -10.5, 36);
/** The filler lies on the jet's back behind the pilot. */
export const FILLER: [number, number, number] = [0, 1.05, -1.9];
/** How far from that place still counts */
export const ROOM = { escort: new Vector3(44, 30, 46), refuel: new Vector3(3.6, 3, 5) };
const UP = new Vector3(0, 1, 0), G = 9.81;
export type Lost = 'touch' | 'late';
export type Meeting = 'near' | 'hold' | 'slip' | 'full' | 'rocked' | 'home';

export class Meet {
  kind: Kind = 'escort';
  phase: 'find' | 'hold' | 'rock' | 'follow' | 'done' | 'lost' = 'find';
  why: Lost = 'late';
  readonly big = { pos: new Vector3(), vel: new Vector3(), quat: new Quaternion() };
  time = 0;
  /** Seconds in the right place so far, whether it is right now, how often it was left, and seconds since it was first reached */
  held = 0; good = false; slips = 0; private since = 0; private away = 0;
  /** Swings of the wings so far, and seconds of flying along */
  swings = 0; along = 0; nearest = Infinity;
  far = Infinity;
  /** Comes up from behind much too quickly */
  fast = false;
  /** What the closing speed asks for on the way in, and whether the air brake was left out after it had done its work */
  pace: 'more' | 'keep' | 'less' = 'keep'; private open = false; private gain = 0;
  /** The lever as it stands, and where it holds the tanker's speed */
  private set = 0; private even = 0.4;
  private heading = 0; private bank = 0; private side = 0; private swung = 0; private leant = 0; private answer = 0; private fuel = [0, 0];
  private readonly rel = new Vector3(); private readonly back = new Quaternion(); private readonly v = new Vector3(); private readonly m = new Matrix4(); private readonly lean = new Quaternion();

  start(f: Flight, kind: Kind) {
    const s = MEET[kind];
    this.kind = kind; this.phase = 'find'; this.time = this.held = this.slips = this.since = this.away = this.swings = this.along = this.side = this.swung = this.answer = this.bank = 0; this.good = false; this.trim.set(0, 0, 0); this.nearest = Infinity;
    f.startInAir(s.height - (kind === 'refuel' ? 70 : 250), kind === 'refuel' ? 195 : 240, 0.7);
    if (kind === 'refuel') {
      // Little is left; the tanker is ahead, a little above.
      f.pos.x = 5000; f.pos.z = 21_000; this.heading = 0; this.big.pos.set(f.pos.x - 60, s.height, f.pos.z - 1100);
      this.fuel = [900, f.spec.startFuel * 1.6]; f.fuel = this.fuel[0];
    } else {
      f.pos.z = 9000; this.heading = 0.62; this.big.pos.set(f.pos.x + 3200, s.height, f.pos.z - 7600);
    }
    this.fly(0);
    this.place(f);
  }

  /** Straight on, and back in a wide turn before it leaves the valley. Leading home it turns towards the field. */
  private fly(dt: number) {
    const { pos, vel, quat } = this.big, speed = MEET[this.kind].speed, home = Math.atan2(pos.x, pos.z), out = Math.hypot(pos.x, pos.z) > 23_000;
    let turn = 0;
    if (this.phase === 'follow' || out) turn = clamp(Math.atan2(Math.sin(home - this.heading), Math.cos(home - this.heading)) * 0.5, -0.022, 0.022);
    this.heading += turn * dt;
    // So big a machine is never nailed to the air: it rises and sinks by half a metre, leans by half a degree, and carries its nose a
    // little high. The crew of a tanker holds it steadier. How much is by judgement.
    const t = this.time, calm = this.kind === 'refuel' ? 0.5 : 1, heave = calm * (0.2 * Math.cos(t * 0.45) + 0.12 * Math.cos(t * 0.83 + 1)), rock = calm * (0.006 * Math.sin(t * 0.52) + 0.004 * Math.sin(t * 0.91 + 2));
    vel.set(-Math.sin(this.heading), 0, -Math.cos(this.heading)).multiplyScalar(speed).setY(heave);
    pos.addScaledVector(vel, dt);
    // It answers by rocking its own wings.
    this.answer = Math.max(0, this.answer - dt);
    const want = Math.atan(turn * speed / G) + (this.answer > 0 ? 0.3 * Math.sin((6 - this.answer) * 2.1) : 0) + rock;
    this.bank += (want - this.bank) * Math.min(1, dt * 1.6);
    quat.setFromRotationMatrix(this.m.makeRotationY(this.heading)).multiply(this.lean.setFromAxisAngle(this.v.set(1, 0, 0), 0.04 - 0.02 * heave)).multiply(this.lean.setFromAxisAngle(this.v.set(0, 0, 1), this.bank));
  }

  /** The moments in which the pilot looks across at the airliner: beside it, and when it answers */
  get looking() { return this.kind === 'escort' && this.far < 160 && ((this.phase === 'hold' && this.good && this.held > 1.5 && this.held < 9) || (this.phase === 'follow' && this.along < 8)); }

  /** The place that has to be held, in the world */
  spot(out: Vector3) { return out.copy(this.kind === 'escort' ? LEFT : UNDER).applyQuaternion(this.back.setFromAxisAngle(UP, this.heading)).add(this.big.pos); }
  /** The point of the jet that has to be there */
  private point(f: Flight, out: Vector3) { return this.kind === 'escort' ? out.copy(f.pos) : out.fromArray(FILLER).applyQuaternion(f.quat).add(f.pos); }

  /** Metres still missing in the big one's axes: x to the right, y up, z backwards */
  private place(f: Flight) {
    this.spot(this.rel).sub(this.point(f, this.v)).applyQuaternion(this.back.setFromAxisAngle(UP, -this.heading));
    this.far = f.pos.distanceTo(this.big.pos);
    return this.rel;
  }
  get missing() { return this.rel; }

  /**
   * Holding a place in the air to a metre is hard with a thumb on glass. With the stick let go, a helper matches the big one's
   * speed and drifts towards the place, the more the nearer the jet already is; a hand on the stick is always the stronger one.
   */
  private readonly trim = new Vector3();
  private help(dt: number, f: Flight) {
    const c = f.controls, off = this.rel.length(), reach = this.kind === 'escort' ? 420 : 150;
    if (off > reach || this.phase === 'rock' || (this.phase === 'follow' && this.kind === 'refuel') || f.onGround) { this.trim.set(0, 0, 0); return; }
    const free = 1 - Math.min(1, Math.hypot(c.pitch, c.roll) * 5), k = 1 - Math.exp(-dt * (0.9 + 1.5 * (1 - off / reach)));
    const pull = this.kind === 'escort' ? 0.16 : 0.3, most = this.kind === 'escort' ? 14 : off < 20 ? 4 : 11;
    // What the jet keeps sinking or sliding is learnt while it is near.
    if (off < 25 && free > 0) this.trim.addScaledVector(this.rel, dt * 0.12).clampLength(0, 5);
    this.v.copy(this.rel).multiplyScalar(pull).clampLength(0, most).add(this.trim).applyQuaternion(this.back.setFromAxisAngle(UP, this.heading)).add(this.big.vel);
    // Along the way it only evens out what a lever set about right leaves over: idle drops back, much power runs ahead.
    // Coming in too fast it brakes harder, unless the lever says otherwise. To the sides it helps while the stick is free.
    const refuel = this.kind === 'refuel', fine = refuel ? 0.6 : 0.9, brake = c.throttle > 0.76 ? fine : off < (refuel ? 12 : 60) ? 1.2 : 30;
    const ahead = this.lead.copy(this.big.vel).normalize(), own = this.big.vel.length(), miss = this.v.dot(ahead) - own;
    // Never closer to the place than it can still stop with that little help.
    const calm = own + clamp(miss, -0.8 * Math.sqrt(2 * fine * Math.abs(this.rel.z)) - 0.3, 0.8 * Math.sqrt(2 * fine * Math.abs(this.rel.z)) + 0.3);
    const more = clamp((calm - f.vel.dot(ahead)) * k, -brake * dt, fine * dt);
    f.vel.addScaledVector(ahead, more);
    const cross = this.v.addScaledVector(ahead, -this.v.dot(ahead)).sub(this.now.copy(f.vel).addScaledVector(ahead, -f.vel.dot(ahead)));
    f.vel.addScaledVector(cross, k * free);
    // The tanker's wake shakes the jet, so that the hand has something to do.
    if (this.kind === 'refuel' && off < 40) { const t = this.time; f.vel.x += (Math.sin(t * 0.9) + Math.sin(t * 2.3)) * 0.55 * dt; f.vel.y += (Math.sin(t * 0.7 + 1) + Math.sin(t * 1.9)) * 0.6 * dt; }
    // The nose follows the way it is led.
    if (free > 0.5) { const a = this.lead.copy(f.vel).normalize(), nose = this.now.set(0, 0, -1).applyQuaternion(f.quat); f.quat.premultiply(this.lean.setFromUnitVectors(nose, this.v.copy(a).addScaledVector(UP, 0.05).normalize()).slerp(ONE, 1 - Math.min(1, dt * 0.8))).normalize(); }
  }
  private readonly lead = new Vector3(); private readonly now = new Vector3();

  update(dt: number, f: Flight, on: (what: Meeting) => void) {
    if (this.phase === 'done' || this.phase === 'lost') return;
    this.time += dt; this.fly(dt); const s0 = this.big.vel.length();
    this.place(f); this.fast = f.speed - s0 > 22;
    // Idle and the air brake take off about 5 m/s every second here; four seconds more for the hand.
    const gain = this.gain = f.speed - s0; this.pace = gain < 18 && this.far > 900 ? 'more' : gain > 12 && this.far > 260 && this.far - 150 < gain * gain / 10 + gain * 4 ? 'less' : 'keep';
    this.open = f.controls.brake && gain < 10; this.set = f.controls.throttle; this.even = f.spec.dryThrust > 200_000 ? 0.25 : this.kind === 'refuel' ? 0.4 : f.spec.dryThrust < 80_000 ? 0.3 : 0.35;
    this.help(dt, f);
    const s = MEET[this.kind], { rel } = this, room = ROOM[this.kind];
    this.nearest = Math.min(this.nearest, this.far);
    // Body, wings and tail as three spindles
    const own = this.v.copy(f.pos).sub(this.big.pos).applyQuaternion(this.back.copy(this.big.quat).invert());
    if ((Math.hypot(own.x, own.y) < 5 && Math.abs(own.z) < 25) || (Math.abs(own.x) < 23 && Math.abs(own.y + 1) < 3.2 && Math.abs(own.z - 1) < 9)) { this.phase = 'lost'; this.why = 'touch'; return; }
    if (this.time > s.seconds) { this.phase = 'lost'; this.why = 'late'; return; }
    if (this.phase === 'find' && this.far < (this.kind === 'escort' ? 700 : 160)) { this.phase = 'hold'; on('near'); }
    if (this.phase === 'hold') {
      const grown = this.good ? 1.25 : 1, now = Math.abs(rel.x) < room.x * grown && Math.abs(rel.y) < room.y * grown && Math.abs(rel.z) < room.z * grown;
      if (now && !this.good) { on('hold'); this.away = 0; }
      if (!now && this.good) { this.slips++; on('slip'); }
      this.good = now;
      if (this.held) this.since += dt;
      if (now) { this.held += dt; if (this.kind === 'refuel') f.fuel = Math.min(this.fuel[1], f.fuel + (this.fuel[1] - this.fuel[0]) * dt / s.hold); } else { this.away += dt; if (this.kind === 'escort' && this.away > 3) this.held = this.held && Math.max(0.01, this.held - dt * 0.4); }
      if (this.held >= s.hold) { on('full'); this.phase = this.kind === 'escort' ? 'rock' : 'follow'; this.swings = this.side = 0; }
    } else if (this.phase === 'rock') {
      // Far off nobody there sees the wings.
      if (this.far >= 900) this.swings = this.side = 0;
      const { bank } = f.attitude(), way = this.far < 900 && Math.abs(bank) > 0.3 ? Math.sign(bank) : 0; this.swung += dt; this.leant = bank;
      if (way && way !== this.side) { this.side = way; this.swings = this.swung > 5 ? 1 : this.swings + 1; this.swung = 0; }
      if (this.swings >= 3) { this.phase = 'follow'; this.answer = 6; on('rocked'); }
    } else if (this.phase === 'follow') {
      this.good = this.far < 650;
      if (this.kind === 'refuel') { if (this.far > 75) this.phase = 'done'; } else if (this.good && (this.along += dt) >= s.follow) { this.phase = 'done'; }
      if ((this.phase as string) === 'done') on('home');
    }
  }

  /** 100: half for steadiness, 30 for the time, 20 for never coming too near or losing the boom */
  score() {
    const steady = Math.round(50 * clamp(this.held / Math.max(this.since + 0.01, this.held), 0, 1)), [quick, slow] = this.kind === 'escort' ? [130, 290] : [75, 240];
    const time = Math.round(30 * clamp(1 - (this.time - quick) / (slow - quick), 0, 1)), care = this.kind === 'escort' ? Math.round(20 * clamp((this.nearest - 22) / 14, 0, 1)) : Math.max(0, 20 - 7 * this.slips);
    return { total: steady + time + care, steady, time, care };
  }

  /** The one correction that matters most now */
  sign(): string {
    const { rel, kind } = this, room = ROOM[kind];
    if (this.phase !== 'hold') return '';
    const [axis, much] = ([['x', Math.abs(rel.x) / room.x], ['y', Math.abs(rel.y) / room.y], ['z', Math.abs(rel.z) / room.z]] as ['x' | 'y' | 'z', number][]).reduce((a, b) => (b[1] > a[1] ? b : a));
    if (much < 0.75) return 'HOLD IT [YAXSHI]';
    return axis === 'x' ? (rel.x > 0 ? "RIGHT [O'NGGA]" : 'LEFT [CHAPGA]') : axis === 'y' ? (rel.y > 0 ? 'UP [YUQORIGA]' : 'DOWN [PASTGA]') : rel.z < 0 ? 'FORWARD [OLDINGA]' : 'BACK [ORQAGA]';
  }

  hint(desk: boolean) {
    if (this.kind === 'escort') {
      const pc = (by: number) => `${Math.round((this.even + by) * 20) * 5}%`, { rel, gain, set, even } = this;
      if (this.phase === 'find' || this.phase === 'hold') {
        if (this.open) return desk ? `Slow enough: press B, brake off, throttle to ${pc(0.05)} [B bilan tormozni o'chiring, tortqini ${pc(0.05)} ga qo'ying: tezlik yetarlicha pasaydi]` : `Slow enough: brake off, throttle to ${pc(0.05)} [Tormozni o'chiring, tortqini ${pc(0.05)} ga qo'ying: tezlik yetarlicha pasaydi]`;
        if (this.pace === 'less' && !this.good) return desk ? 'Slow down now: throttle back with Q, brake with B [Endi sekinlang: Q bilan tortqini tushiring, B bilan tormozni yoqing]' : 'Slow down now: throttle back, tap Brake [Endi sekinlang: tortqini tushiring, tormozni yoqing]';
      }
      const far = (this.far / 1852).toFixed(1), more = this.pace === 'more';
      if (this.phase === 'find') return this.time < 9 ? "Find the unknown aircraft: the marker shows you where [Noma'lum samolyotni toping: belgi qaysi tomonda ekanini ko'rsatadi]" : `Close in: ${far} NM. ${more ? (desk ? 'Speed up with Shift' : 'Add throttle') : 'Hold your speed'} [Yaqinlashing: ${far} NM, ya'ni ${(this.far / 1000).toFixed(1).replace('.', ',')} km. ${more ? (desk ? 'Shift bilan tezlashing' : 'Tortqini oshiring') : 'Tezlikni saqlang'}]`;
      // (His wing tip is 23 m from his middle, the place beside him 56 m.)
      if (this.far < 38) return desk ? 'Too close! Tap A: away from him [Juda yaqin! A ni bosing: undan uzoqlashing]' : 'Too close! Stick left: away from him [Juda yaqin! Dastakni chapga suring: undan uzoqlashing]';
      // The lever is asked for in numbers, as beside the tanker: whoever only hears "throttle back" falls behind for good.
      if (!this.open) {
        const shift = desk ? ' with Shift' : '', shift_ = desk ? 'Shift bilan ' : '', q = desk ? ' with Q' : '', q_ = desk ? 'Q bilan ' : '', wide = this.phase === 'hold' ? 26 : 60;
        if (gain < -12 && set < even + 0.2) return `Slower than him: add throttle${shift}, to ${pc(0.3)} [Undan sekinsiz: ${shift_}tortqini ${pc(0.3)} ga oshiring]`;
        if (this.phase === 'hold' || this.far < 650) {
        if (rel.z > wide && gain > -4 && set > even - 0.1) return `Overshooting: throttle back${q} to ${pc(-0.15)} [${q_}tortqini ${pc(-0.15)} ga tushiring: oldinga o'tib ketyapsiz]`;
        if (rel.z < -wide && gain < (this.far > 260 ? 10 : 2) && set < even + 0.1) return `Falling behind: add throttle${shift}, to ${pc(this.far > 600 ? 0.3 : 0.15)} [${shift_}tortqini ${pc(this.far > 600 ? 0.3 : 0.15)} ga oshiring: orqada qolyapsiz]`;
        if (rel.z <= -wide && this.far < 260 && gain > 8 && set > even + 0.07) return `Nearly there: throttle back${q} to ${pc(0)} [Yetib qoldingiz: ${q_}tortqini ${pc(0)} ga tushiring]`;
        if (Math.abs(rel.z) < wide && Math.abs(set - even) > 0.07 && Math.abs(gain) < 8) return `Set the throttle to ${pc(0)}: his speed [Tortqini ${pc(0)} ga qo'ying: uning tezligi]`;
        }
      }
      if (this.phase === 'hold') return this.good ? 'Good! Hold it right there, on his left [Yaxshi! Uning chap yonida shunday turing]' : 'Fly to the marker, off his left wing [Belgiga uching: uning chap qanoti yonida turasiz]';
      if (this.phase === 'rock' && this.far >= 900) return "You've drifted away: get back on his left wing [Uzoqlashib ketdingiz: qaytib, uning chap qanoti yonida turing]";
      if (this.phase === 'rock') {
        // One side after the other, and never further than it takes: held on, a stick to the side rolls the jet onto its back.
        const over = Math.abs(this.leant) > 0.75, left = over ? this.leant > 0 : this.side >= 0;
        const [way, key, tomon] = left ? ['left', 'A', 'chapga'] : ['right', 'D', "o'ngga"];
        if (over) return desk ? `Enough: tap ${key}, back to level [Yetarli: ${key} ni bosib, tekislang]` : `Enough: stick ${way}, back to level [Yetarli: dastakni ${tomon} surib, tekislang]`;
        return this.swings ? (desk ? `Good, now the other side: ${key} [Yaxshi, endi boshqa tomonga: ${key}]` : `Good, now the other side: stick ${way} [Yaxshi, endi boshqa tomonga: dastakni ${tomon}]`)
          : desk ? `Rock your wings at him: tap ${key} [Unga qanotingizni silkiting: ${key} ni bosing]` : `Rock your wings at him: stick a little ${way} [Unga qanotingizni silkiting: dastakni biroz ${tomon} suring]`;
      }
      if (!this.good && this.answer <= 0) return "You've drifted away: get back beside him [Uzoqlashib ketdingiz: qaytib, uning yonida uching]";
      return "He got it. He's turning for the airfield. Stay with him [U sizni tushundi va aerodromga burilyapti. Yonida uching]";
    }
    if (this.phase === 'find') return 'Tanker ahead. Come in from behind and below [Tanker oldinda. Uning orqasiga, pastroqdan yaqinlashing]';
    if (this.phase === 'hold') {
      // The lever is asked for one change at a time; once the jet drifts the right way, it goes back to what holds the place.
      const { rel, gain, even, set } = this, right = Math.round(even * 100), back = (rel.z > 2.5 && gain > -0.25) || (this.good && rel.z > -2 && gain > 1), on = rel.z < -2.5 && gain < 0.25;
      const lever = back ? (desk ? `Ease the throttle back with Q, to ${right - 10}% [Q bilan tortqini sal pasaytiring: ${right - 10}%]` : `Ease the throttle back to ${right - 10}% [Tortqini sal pasaytiring: ${right - 10}%]`) : on ? (desk ? `Add a touch of throttle with Shift, to ${right + 10}% [Shift bilan tortqini sal oshiring: ${right + 10}%]` : `Add a touch of throttle, to ${right + 10}% [Tortqini sal oshiring: ${right + 10}%]`) : Math.abs(set - even) > 0.07 ? `Set the throttle to ${right}% [Tortqini ${right}% ga qaytaring]` : '';
      if (this.good) return lever ? join(['Contact! [Ulandi!]', lever]) : "Contact! Keep the tanker's lights green [Ulandi! Tanker chiroqlari yashil tursin]";
      return this.far < 60 ? `Throttle about ${right}%, let go of the stick: the jet closes in by itself [Tortqi ${right}% atrofida, dastakni qo'yib yuboring: samolyot ohista yaqinlashadi]` : `Ease up to the marker, throttle about ${right}% [Belgiga ohista yaqinlashing, tortqi ${right}% atrofida]`;
    }
    return desk ? "Tanks full! Slow down with Q and back away [Bak to'ldi! Q bilan sekinlab, orqaga chiqing]" : "Tanks full! Throttle back and back away [Bak to'ldi! Tortqini tushirib, orqaga chiqing]";
  }
}
const ONE = new Quaternion();
