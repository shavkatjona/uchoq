import { Quaternion, Vector3 } from 'three';
import type { Spec } from '../jets/specs';
import { clamp, lerp, smooth, toward, D2R } from '../maths';

/** What a tyre finds at most on a wet runway at v metres a second: the rule for airliners, 14 CFR 25.109(c), for 300 psi, near what fighters have. The brakes get eight tenths of it, as a good anti-skid does. */
export const wetGrip = (v: number) => { const k = Math.min(1.9, v / 51.44); return -.0401 * k ** 3 + .263 * k * k - .611 * k + .614; };
/** The jet as a rigid body: air, engines, wheels, and the computer between stick and rudders. World: x east, y up, z south. Body: x right, y up, z aft. */
export interface Controls { pitch: number; roll: number; yaw: number; throttle: number; brake: number; speedbrake: number; gear: boolean; flap: boolean; park: boolean; /** F-14: the pilot holds the wings back, whatever the speed */ aft: boolean }
export interface Engine { n: number; on: boolean; crank: boolean; egt: number; burn: number; thrust: number; flow: number; light: number; /** Broken: it will not run again. */ dead?: boolean }
const G = 9.80665, MSL = 397;
export const atmosphere = (h: number) => { const a = h + MSL, t = a < 11000 ? 290.5 - .0065 * a : 219; const p = a < 11000 ? 101325 * (t / 290.5) ** 5.2559 : 101325 * (219 / 290.5) ** 5.2559 * Math.exp(-G * (a - 11000) / (287.05 * 219)); return { rho: p / (287.05 * t), a: Math.sqrt(1.4 * 287.05 * t), t, p }; };
const table = (x: number, X: number[], Y: number[]) => { if (x <= X[0]) return Y[0]; for (let i = 1; i < X.length; i++) if (x < X[i]) return lerp(Y[i - 1], Y[i], (x - X[i - 1]) / (X[i] - X[i - 1])); return Y[Y.length - 1]; };
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q1 = new Quaternion();

export class Flight {
  pos = new Vector3(); vel = new Vector3(); q = new Quaternion(); w = new Vector3(); // w in body axes
  c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: 0, speedbrake: 0, gear: true, flap: false, park: true, aft: false };
  engines: Engine[]; fuel: number; gear = 1; flap = 0; slat = 0; sweep = 20; sb = 0; hyd = false; wind = new Vector3(.5, 0, 1.6); private gust = new Vector3(); private patch = 0; /** How much rougher the air is than on a clear day */ rough = 1; private tip = 0; private seed = 7;
  // read by the instruments
  tas = 0; cas = 0; mach = 0; alpha = 0; beta = 0; nz = 1; nx = 0; ny = 0; wow = [true, true, true]; comp = [0, 0, 0]; agl = 0; heading = 0; pitch = 0; bank = 0; gamma = 0; track = 0; vs = 0; buffet = 0; elev = 0; ail = 0; rud = 0; steer = 0; spin = 0; qbar = 0; slip = 0;
  /** Wings made to lose their lift once the wheels carry the jet: F-14 spoilers, the others' rudders and ailerons against the wind. */ dump = 0; private rolled = 0;
  /** Each wheel: where it stands, how fast its rubber slides over the ground, and whether that is paved. */ foot = [new Vector3(), new Vector3(), new Vector3()]; rub = [0, 0, 0]; paved = [true, true, true]; private ws = [0, 0, 0];
  crashed = ''; touch = { vs: 0, v: 0, at: new Vector3(), n: 0 }; private trim = 0; private aCmd = 0; private air = false; time = 0; private feel = { p: 0, r: 0, y: 0 };
  constructor(public s: Spec, public ground: (x: number, z: number) => number) { this.fuel = s.fuel; this.engines = Array.from({ length: s.engines }, () => ({ n: 0, on: false, crank: false, egt: 18, burn: 0, thrust: 0, flow: 0, light: 0 })); }
  get mass() { return this.s.empty + 180 + this.fuel; }
  /** Knots on the instruments: too little air to measure below 30. */ get ias() { const k = this.cas * 1.94384; return k < 30 ? 0 : k; }
  /** Way since the nose wheel crossed the last seam between the slabs, which lie seven metres apart. */ seam = 0;
  /** Water on the paving, 0 to 1. */ wet = 0;
  get onGround() { return this.wow[1] || this.wow[2]; }
  private rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 1073741823.5 - 1; }
  /** Fastest with the wheels out and with the flaps out, knots. F-14: 280 and 225, as quoted from its manual (forum.dcs.world/topic/275508). The others: the F-16's 300, an assumption; their flaps see to themselves. */
  get limits() { return this.s.id === 'f14' ? { gear: 280, flap: 225 } : { gear: 300, flap: 1e9 }; }
  /** What too much speed has done to the wheel doors and the flaps: at 1 they are bent and stay where they are. */ harm = { gear: 0, flap: 0 };
  place(x: number, y: number, z: number, headingDeg: number) { this.pos.set(x, y, z); this.q.setFromAxisAngle(v1.set(0, 1, 0), -headingDeg * D2R); this.vel.set(0, 0, 0); this.w.set(0, 0, 0); }
  /** Stands still on its wheels, settled. */
  park(x: number, z: number, headingDeg: number) { this.place(x, this.ground(x, z) - this.s.ground + this.s.cg[1] - .05, z, headingDeg); const k = this.c.park; this.c.park = true; for (let i = 0; i < 480; i++) this.tick(1 / 120); this.vel.set(0, 0, 0); this.w.set(0, 0, 0); this.pos.x = x; this.pos.z = z; this.c.park = k; this.touch.n = 0; }
  /** In the air, trimmed, engines running. */
  fly(x: number, y: number, z: number, headingDeg: number, kt: number, throttle = .6) { this.place(x, y, z, headingDeg); const a = .05; this.q.multiply(q1.setFromAxisAngle(v1.set(1, 0, 0), a)); this.vel.set(Math.sin(headingDeg * D2R), 0, -Math.cos(headingDeg * D2R)).multiplyScalar(kt * .5144); this.c.gear = false; this.gear = 0; this.c.park = false; this.hyd = true; this.c.throttle = throttle; this.agl = y - this.ground(x, z); this.wow = [false, false, false]; this.air = true; this.trim = this.aCmd = a; for (const e of this.engines) Object.assign(e, { on: true, n: .9, egt: 600, light: 1 }); }
  /** What the wing can carry at most in this state, and the angle that gives a wanted lift. The curve runs straight for the first 60 percent, then bends over. */
  private peak = 1.8; private slope = 4; private zero = 0;
  private bentLift(x: number) { const c = this.peak, b = .6 * c, n = Math.abs(x); return n < b ? x : Math.sign(x) * (b + (c - b) * (1 - Math.exp(-(n - b) / (c - b)))); }
  private angleFor(cl: number) { const c = this.peak, b = .6 * c, n = Math.abs(cl); return ((n < b ? cl : Math.sign(cl) * (b - (c - b) * Math.log(Math.max(.02, 1 - (n - b) / (c - b))))) - this.zero) / this.slope; }
  step(dt: number) { const n = Math.max(1, Math.ceil(dt * 240)); for (let i = 0; i < n && !this.crashed; i++) this.tick(dt / n); }

  /** How far each engine sits from the middle, metres; the jet models' own pipes. */
  private get arm() { return this.s.id === 'f14' ? 1.4 : .84; } /** What uneven thrust turns the nose with. */ private uneven = 0;
  /** One engine stops for good; 0 is the left one. */
  lose(i: number) { const e = this.engines[i]; if (e && this.engines.length > 1) { e.dead = true; e.on = e.crank = false; } }
  private motors(dt: number, rho: number) {
    const s = this.s, lever = this.c.throttle, M = this.mach; let sum = 0; this.uneven = 0; const sig = rho / 1.225, strain = clamp(1 - (this.qbar - 88000) / 55000);
    for (const e of this.engines) {
      const dry = e.on ? s.idle + (1 - s.idle) * clamp(lever / .8) ** .8 : e.crank ? .26 : /* the air keeps a dead one turning */ .22 * clamp(this.qbar / 30000);
      const rate = e.on ? (e.n < s.idle - .01 ? .032 : s.spool * (.25 + .75 * smooth(s.idle, 1, e.n)) * (dry < e.n ? 1.1 : 1)) : e.crank ? .024 : .05 * (.15 + e.n); e.n = toward(e.n, dry, rate * dt);
      e.light = toward(e.light, e.on ? 1 : 0, dt * .6); const want = e.on && e.n > .97 && lever > .82 ? clamp((lever - .82) / .18) * .8 + .2 : 0; e.burn = toward(e.burn, want, dt * (want > e.burn ? .9 : 2));
      const p = clamp((e.n - s.idle) / (1 - s.idle)), idle = .05 * clamp(1 - 1.3 * M), f = idle + (1 - idle) * p ** 1.55, mil = s.mil * sig ** .82 * (1 - .32 * M + .36 * M * M) * (M > 1.6 ? 1 - (M - 1.6) * .35 : 1), ab = s.ab * sig ** .9 * (1 - .12 * M + .30 * M * M) * (M > s.mmax ? Math.max(0, 1 - (M - s.mmax) * 2.5) : 1);
      e.thrust = e.on ? lerp(mil * f, Math.max(mil, ab), e.burn) * strain * clamp(e.n / s.idle) ** 2 : 0; e.flow = e.on ? e.thrust / G * lerp(.82, 1.95, e.burn) / 3600 + (e.n > .2 ? .10 : .03) : 0;
      const t = e.on ? 430 + 350 * p + 90 * e.burn + 260 * smooth(.25, .36, e.n) * (1 - smooth(.42, s.idle, e.n)) : 20 + 60 * e.n; e.egt += (t - e.egt) * (1 - Math.exp(-dt * (t > e.egt ? 1.1 : .25))); this.fuel = Math.max(0, this.fuel - e.flow * dt); if (this.fuel <= 0) e.on = false; sum += e.thrust; if (s.engines > 1) { const drag = e.on ? 0 : this.qbar * .09; sum -= drag; this.uneven += (e === this.engines[0] ? -1 : 1) * this.arm * (e.thrust - drag); }
    }
    return sum;
  }

  tick(dt: number) {
    const s = this.s, c = this.c; this.time += dt; const { rho, a: sound } = atmosphere(this.pos.y), m = this.mass, powered = this.hyd;
    const low = clamp(1 - this.agl / 2500) * .8 + .2;
    // Uneven air, met as it is flown through: whirls some 150 m long, about 0.9 m/s strong low down on a clear day, in patches, and a finer grain that tips one wing and then the other.
    { const w = Math.max(this.tas, 12) / 150 * dt, n = .9 * Math.sqrt(6 * w); for (const k of ['x', 'y', 'z'] as const) this.gust[k] += -this.gust[k] * w + this.rnd() * n; this.patch += -this.patch * w * .12 + this.rnd() * Math.sqrt(6 * w * .12); this.tip += -this.tip * w * 4 + this.rnd() * Math.sqrt(24 * w); }
    v1.copy(this.vel).sub(this.wind).addScaledVector(this.gust, -low * this.rough * clamp(.8 + .45 * this.patch, .25, 1.9) * clamp(this.agl / 40, .2, 1)); v1.y -= this.tip * .55 * low * this.rough * clamp(this.agl / 40); const qi = q1.copy(this.q).invert(), vb = v2.copy(v1).applyQuaternion(qi); const V = vb.length(); this.tas = V; this.mach = V / sound; this.qbar = .5 * rho * V * V; this.cas = Math.sqrt(2 * this.qbar / 1.225) * (1 - .09 * Math.max(0, this.mach - .4) * clamp(1 - rho / 1.2));
    const al = V > 3 ? Math.atan2(-vb.y, -vb.z) : 0, be = V > 3 ? Math.asin(clamp(vb.x / V, -1, 1)) : 0; this.alpha = al; this.beta = be; const aDeg = al / D2R;
    // moving parts
    if (powered) { this.gear = toward(this.gear, c.gear || this.harm.gear >= 1 ? 1 : 0, dt / 6); /* bent, they fall out and stay out */ const f = s.law === 'aoa' ? (c.flap ? 1 : 0) : (c.gear ? 1 : 0); this.flap = toward(this.flap, f * (this.cas > 130 && s.law !== 'aoa' ? 0 : 1), dt / 5 * (this.harm.flap < 1 ? 1 : 0)); { const kt = this.cas * 1.94384, L = this.limits, h = this.harm, worn = (k: 'gear' | 'flap', out: number) => { if (out > .1 && kt > L[k] + 8 && !this.onGround) h[k] = Math.min(1, h[k] + (kt - L[k]) / 170 * dt); }; worn('gear', this.gear); worn('flap', this.flap); }; this.slat = toward(this.slat, Math.max(this.flap * .6, smooth(4, 16, aDeg) * (this.mach < .95 ? 1 : 0)), dt); this.sb = toward(this.sb, c.speedbrake, dt * 1.2); }
    if (s.id === 'f14' && powered) this.sweep = toward(this.sweep, c.gear || c.flap ? 20 : Math.max(c.aft ? 68 : 20, table(this.mach, [.4, .7, .8, .9, 1], [20, 25, 50, 60, 68])), dt * 15 * clamp(1.5 - .13 * Math.abs(this.nz - 1), .35, 1)); /* 15 degrees a second, slower under load; the angles are the wing-sweep page's of f14.manuals.heatblur.se */
    this.rolled = this.wow[1] && this.wow[2] && powered ? this.rolled + dt : 0; this.dump = toward(this.dump, this.rolled > .25 && c.throttle < .12 && this.cas > 18 ? 1 : 0, dt * 2.2);
    // ---- air
    const M = this.mach, qS = this.qbar * s.S, sw = (this.sweep - 20) / 48, pg = M < .9 ? 1 / Math.sqrt(1 - Math.min(.72, M * M * .8)) : 1.55, sup = M < .95 ? pg : M < 1.15 ? lerp(1.5, 1.28, (M - .95) / .2) : 1.28 / Math.sqrt(Math.max(1, (M * M - 1) * 3)), cla = s.cla * Math.min(1.45, sup) * (1 - .38 * (s.id === 'f14' ? sw : 0));
    // Air pressed between wing and ground: NASA's landings with an F-15 (ntrs 19950005778) gave .2 / (1 + sink in ft/s) + .02 more lift coefficient at touchdown and under half of it at .3 of a span. Less for a slender wing, as the report's list of other jets shows.
    this.cushion = this.agl < s.span * 1.5 ? (.2 / (1 + Math.max(1, -this.vel.y * 3.281)) + .02) * Math.exp(-2.8 * Math.max(0, this.agl) / s.span) * 3.02 / (s.span * s.span / s.S) : 0;
    const stall = (s.stall + this.slat * 3) * D2R, x = al; this.slope = cla; this.zero = s.flapCL * this.flap; this.peak = (s.clMax + .7 * this.zero) * (1 - .22 * smooth(.6, .95, M)) * (s.id === 'f14' ? 1 - .24 * sw : 1); const lin = clamp(cla * x + this.zero, -4, 4), past = smooth(stall, stall * 1.5, Math.abs(x)), CL = lerp(this.bentLift(lin), 1.5 * Math.sin(2 * clamp(x, -1.57, 1.57)), past) * (1 - (s.id === 'f14' ? .6 : .35) * this.dump) + this.cushion * clamp(lin / .5);
    const ge = 1 - .38 * Math.exp(-Math.max(0, this.agl) / (s.span * .22)), k = s.k * (1 + 1.2 * (s.id === 'f14' ? sw : 0)) * (M > 1 ? 1 + 1.1 * (M - 1) : 1) * ge, drag0 = s.cd0 + s.wave * smooth(.88, 1.12, M) * (M > 1.2 ? 1 - .22 * (M - 1.2) : 1) * (s.id === 'f14' ? 1.5 - .6 * sw : 1);
    const CD = drag0 + k * CL * lin * (1 - past) + past * 3 * Math.sin(al) ** 2 * (1 - .35 * Math.sin(al) ** 2) + .030 * this.gear * (this.harm.gear < 1 ? 1 : 1.5) + (s.law === 'aoa' ? .095 : .055) * this.flap + .055 * this.sb + (s.id === 'f14' ? .045 : .06) * this.dump + (s.id === 'f14' ? .05 * clamp(this.feel.p) * this.dump : 0) /* its big tailplanes, stick held back, brake well: a Tomcat pilot on forum.dcs.world/topic/242116; how much is a guess */, CY = -.95 * be; this.buffet = past * .7 + smooth(.55, 1, Math.abs(al) / stall) * .5 * clamp(this.qbar / 6000) + .25 * this.sb * clamp(this.qbar / 15000) + .12 * this.gear * clamp(this.qbar / 7000) * (this.harm.gear < 1 ? 1 : 2);
    const F = v3.set(0, 0, 0); if (V > .5) { const u = vb.clone().divideScalar(-V); F.addScaledVector(u, qS * CD); const L = new Vector3(0, -u.z, u.y).normalize().multiplyScalar(-1); if (L.y < 0 && Math.abs(al) < 1.57) L.negate(); F.addScaledVector(L, qS * CL); F.x += qS * CY; }
    const T = this.motors(dt, rho); F.z -= T; const aero = F.clone();
    // ---- computer and rudders
    const wb = this.w, p = -wb.z, qq = wb.x, r = -wb.y, auth = clamp(this.qbar / 3600), grd = this.onGround, sh = (z: number) => z * (.45 + .55 * Math.abs(z));
    const f = this.feel, kf = 1 - Math.exp(-dt * 11); f.p += (sh(c.pitch) - f.p) * kf; f.r += (sh(c.roll) - f.r) * kf; f.y += (c.yaw - f.y) * kf; const up = v1.set(0, 1, 0).applyQuaternion(qi), cosTh = Math.sqrt(Math.max(0, 1 - up.z * up.z)), nzAero = aero.y / (m * G);
    const Mq = (this.qbar * s.S * s.chord * .30 * s.pitch + T * s.vector * 6.4 * clamp(T / 60000)) * (powered ? 1 : 0), Ml = this.qbar * s.S * s.span * .055 * (powered ? 1 : 0), Mn = this.qbar * s.S * s.span * .060 * (powered ? 1 : 0); let dq: number, dp: number, dr: number; const Vs = Math.max(V, 35), aMax = s.aMax * D2R * (this.gear > .5 ? (s.id === 'f14' ? .72 : .46) : 1), stick = f.p;
    const sp0 = this.vel.length(); if (!this.air || (grd && this.agl < 1)) { this.air = !grd; { const lim = Mq * .95 / s.I[1] * smooth(28, 48, this.cas) /* too little air over the tail: the nose comes down by itself at some 75 knots, as pilots tell of the F-15 (75 to 100, forum.dcs.world/topic/145988) */; /* the weight before the main wheels holds the nose down; pulled, the tail first carries that, then raises the nose: a light pull to a low attitude, a full one to the steepest that spares the tail */ const press = Math.max(0, m * G - nzAero * m * G) * Math.max(0, (s.main[1] - s.cg[0]) * Math.cos(this.pitch) + (s.ground - s.cg[1]) * Math.sin(this.pitch)) /* the higher the nose, the nearer the weight comes to the wheels */ / s.I[1] * clamp(f.p * 12); dq = clamp(f.p > .02 || this.pitch > .03 ? press + 5 * (Math.sqrt(Math.max(0, f.p)) * (s.id === 'f14' ? 10.5 : 12.5) * D2R - this.pitch) - 3.2 * qq : f.p * 2 - qq, -lim, lim); if (f.p <= .02 && this.pitch > .03) dq = clamp(dq, -.10, lim); } this.aCmd = this.trim = al; dp = clamp((f.r * .5 - p * 2.5 + Math.atan2(up.x, up.y) * 6) * auth, -2, 2); /* on its wheels the computer keeps the wings level */ dr = clamp((f.y * lerp(.5, .2, clamp(sp0 / 55)) + be * (s.id === 'f14' ? .5 : .4) /* the fins turn it into the wind, like a weathervane: by themselves about twice as hard (some .1 a radian, usual for fighters); the computer and the dampers hold off the rest. How much is a guess: who touches nothing must still get off the ground before the edge */ - r * 2.5) * auth, -.5, .5); }
    else {
      const bank = Math.atan2(-up.x, up.y), lean = Math.abs(bank), hold = s.law === 'g' ? 1.13 : .55, /* let go, the jet holds its path in a bank as steep as the computer helps in; further round it holds one g towards its own roof */
        flat = Math.cos(this.gamma) * lerp(1 / Math.cos(Math.min(lean, hold)), 1, smooth(hold, 1.75, lean)), one = (n: number) => (n * m * G - T * Math.sin(al)) / Math.max(1, qS);
      const aOf = (n: number) => this.angleFor(one(n)); let want: number;
      if (s.law === 'g') { const low = this.gear > .5, wing = (.94 * this.peak * qS + T * Math.sin(Math.max(0, al))) / (m * G), most = Math.max(flat + .2, Math.min(low ? 3 : s.gMax, wing)), // the stick's way is spread over what the wing can give at this speed; only its last part goes on to steeper angles, where the jet brakes on its own wing
        n = stick >= 0 ? lerp(flat, most, clamp(stick / .88)) : lerp(flat, low ? 0 : s.gMin, -stick); /* softer with the wheels out */ want = aOf(n); /* too slow to hold itself up, the jet is let sink: the computer keeps the angle modest and only a stick held right back asks for the steepest */ const cap = aMax * (low ? lerp(.82, .97, clamp(stick)) : lerp(.42, .75, clamp(stick / .88))), soft = cap * .72; if (want > soft) want = soft + (cap - soft) * (1 - Math.exp(-(want - soft) / (cap - soft))); want = Math.max(want, -.22); if (!low) want += Math.max(0, aMax - want) * smooth(.88, 1, stick) * clamp((s.gMax - wing) / 2); }
      else { const base = clamp(aOf(flat), -.12, .30); this.trim += (base - this.trim) * (1 - Math.exp(-dt * (Math.abs(stick) < .06 ? .9 : .15))); const lim = clamp(aOf(s.gMax), .08, aMax); want = stick >= 0 ? lerp(this.trim, lim, stick) : lerp(this.trim, Math.max(-.2, aOf(s.gMin)), -stick); }
      if (this.agl < 7 && this.gear > .5) want = Math.min(want, (s.id === 'f14' ? 11.5 : 14) * D2R - Math.max(-.09, this.gamma)); // the tail is close to the ground
      this.aCmd += (want - this.aCmd) * (1 - Math.exp(-dt * (s.law === 'g' ? 9 : 5))); const ff = (nzAero - cosTh * (up.y / Math.max(.05, Math.hypot(up.x, up.y)))) * G / Vs, qDes = clamp(ff + (s.law === 'g' ? 3.1 : 2.1) * (this.aCmd - al), -1, 1.1); dq = (s.law === 'g' ? 7 : 4.6) * (qDes - qq);
      const lim = Mq / s.I[1]; dq = clamp(dq, -lim, lim) - Math.max(0, al - s.aMax * D2R) * this.qbar * s.S * s.chord * .5 / s.I[1];
      const pm = s.roll * D2R * clamp(this.cas / 190, .22, 1) * (this.gear > .5 ? .62 : 1) * (1 - .65 * smooth(14, 40, aDeg)) * (1 - .25 * Math.max(0, M - 1)) * (s.id === 'f14' ? .75 + .25 * sw : 1), pd = f.r * pm; dp = clamp((s.law === 'g' ? 6.5 : 3.6) * (pd - p), -Ml / s.I[0], Ml / s.I[0]);
      // rough air tips the wings a little; near and beyond the wing's limit the air tears off in lumps and the jet wallows on them
      { const t = this.time, lumps = smooth(.8, 1.35, al / stall) * clamp(this.qbar / 2500); dp += this.tip * .22 * low * clamp(V / 200, .3, 1.3) * clamp(this.agl / 40) + lumps * .9 * (Math.sin(t * 2.6) + .7 * Math.sin(t * 4.3 + 2) * Math.sin(t * .6)); dq += lumps * .16 * (Math.sin(t * 3.3 + 1) + .6 * Math.sin(t * 5.9)); }
      const coord = G / Vs * -up.x, rDes = coord + 1.6 * (be + f.y * 7 * D2R * clamp(150 / Vs, .2, 1)) + p * Math.tan(clamp(al, -.3, .7)); dr = clamp(3.4 * (rDes - r), -Mn / s.I[2], Mn / s.I[2]);
    }
    if (!powered) { dq += -al * 1.2 * auth; dr += be * 1.5 * auth; dp += -p * auth; }
    this.elev = clamp(dq * s.I[1] / Math.max(4e4, Mq), -1, 1) * .7 + (powered ? f.p * .3 : 0); this.ail = clamp(f.r * .7 + dp * s.I[0] / Math.max(4e4, Ml) * .3, -1, 1); this.rud = clamp(f.y * .8 + dr * s.I[2] / Math.max(4e4, Mn) * .3, -1, 1);
    const Mo = new Vector3(dq * s.I[1], -dr * s.I[2] + this.uneven, -dp * s.I[0]);
    // ---- wheels
    const cg = s.cg, W: [number, number, number, number][] = [[0, s.ground - cg[1], s.nose[0] - cg[0], .14], [-s.main[0], s.ground - cg[1], s.main[1] - cg[0], .43], [s.main[0], s.ground - cg[1], s.main[1] - cg[0], .43]]; const gh = this.ground(this.pos.x, this.pos.z); this.agl = this.pos.y + s.ground - cg[1] - gh; const sp = this.vel.length(); this.steer = toward(this.steer, grd && powered ? c.yaw * lerp(55, 4, clamp((sp - 2) / 26)) + (s.law === 'g' ? 1.5 * smooth(26, 62, sp) * (c.yaw * 2.5 + this.w.y / D2R) : 0) : 0, dt * 70); /* the computer of the F-35 and F-22 lets the nose turn only as fast as the foot asks; the T-45 got the same in 2004, growing from 50 to 120 knots, after students had weaved off the runway (NATO RTO-MP-SCI-162, paper 1). That these two have it is a guess */
    { const L = s.main[1] - s.nose[0], most = Math.atan(2.9 * L / Math.max(1, sp * sp)) / D2R + 1.6 * clamp(sp / 20) * clamp((.25 - this.ny * Math.sign(this.steer)) / .15); /* and, unless the jet already turns hard that way, the little that a rolling tyre must point aside before it pulls at all */ this.steer = clamp(this.steer, -most, most); } // the faster, the less the nose wheel turns: never more than 0.3 g to the side, or the jet would fall over its wheels
    if (this.agl < 8) for (let i = 0; i < 3; i++) {
      const was = this.wow[i]; this.wow[i] = false; this.comp[i] = 0; this.rub[i] = 0; this.ws[i] = this.gear < .9 ? 0 : toward(this.ws[i], 0, dt * 2); if (this.gear < .95) continue; const [x0, y0, z0, sh2] = W[i], o = new Vector3(x0, y0 - .16, z0), at = o.clone().applyQuaternion(this.q).add(this.pos), d = this.ground(at.x, at.z) - at.y; if (d <= 0) continue;
      const ve = new Vector3().copy(this.w).cross(o).applyQuaternion(this.q).add(this.vel), k2 = m * G * sh2 / .16, dv = -ve.y, N = Math.max(0, k2 * d * (1 + Math.max(0, d - .16) * 5) + dv * k2 * (dv > 0 ? .11 : .2)); this.wow[i] = true; this.comp[i] = d;
      if (!was && i && !grd) { if (this.touch.n === 0 || this.time - this.touchT > 3) { this.touch.vs = dv; this.touch.v = this.cas; this.touch.at.copy(this.pos); this.touch.n++; } this.touchT = this.time; if (dv > 6.2) this.crashed = 'Shassi qattiq urilishdan sindi'; }
      const fw = new Vector3(0, 0, -1).applyQuaternion(this.q); if (!i) fw.applyAxisAngle(v1.set(0, 1, 0), -this.steer * D2R); fw.y = 0; fw.normalize(); const rt = new Vector3(-fw.z, 0, fw.x), vl = ve.dot(fw), vt = ve.dot(rt), rw = this.onRunway(at.x, at.z); const late = vl - this.ws[i]; this.ws[i] = toward(this.ws[i], vl, dt * 260); this.foot[i].copy(at); this.paved[i] = rw; this.rub[i] = Math.max(Math.abs(late) > 4 ? Math.abs(late) : 0, Math.abs(vt) * 2.2 - 4, 0); /* a standing wheel is spun up by the ground, which holds the jet back for a moment */ const hold = this.wet && rw ? wetGrip(Math.abs(vl)) : 0, br = i ? (c.park ? .7 : c.brake * (rw ? lerp(lerp(.64, .42, clamp(Math.abs(vl) - .5)), .8 * hold, this.wet) : .28) /* discs that stand still hold more */) : 0;
      const roll = rw ? .014 + .006 * this.wet : .07, side = rw ? lerp(.78, hold, this.wet) : .78, all = rw ? lerp(.82, hold, this.wet) : .82, slipF = clamp(vt / (.25 + .09 * Math.abs(vl)), -1, 1) * side, fl = -clamp(vl / .12, -1, 1) * (br + roll + (Math.abs(late) > 4 ? .3 : 0)), h = Math.hypot(fl, slipF), sc = h > all ? all / h : 1; const Fw = new Vector3(0, N, 0).addScaledVector(fw, fl * N * sc).addScaledVector(rt, -slipF * N * sc).applyQuaternion(qi); F.add(Fw); Mo.add(o.clone().cross(Fw)); if (i) this.spin += this.ws[i] * dt / .45 / 2 / D2R;
    } else { this.wow = [false, false, false]; this.rub = [0, 0, 0]; }
    // other parts of the jet must not touch the ground
    if (this.agl < 7) for (const [x0, y0, z0] of [[0, -.3, .5], [0, s.tail[1], s.tail[0]], [s.tip[0], s.tip[2], s.tip[1]], [-s.tip[0], s.tip[2], s.tip[1]], [0, -.75, cg[0]]]) { const at = new Vector3(x0, y0 - cg[1], z0 - cg[0]).applyQuaternion(this.q).add(this.pos); if (at.y < this.ground(at.x, at.z)) this.crashed ||= z0 === s.tail[0] && this.gear > .9 ? 'Dumi yerga urildi: burun juda baland ko‘tarildi' : x0 ? 'Qanot yerga tegdi' : this.gear < .9 && this.gamma > -.1 ? 'Shassisiz yerga tushdi' : 'Samolyot yerga urildi'; }
    // ---- motion
    const acc = F.clone().divideScalar(m); this.nz += (acc.y / G - this.nz) * Math.min(1, dt * 25); this.nx += (-acc.z / G - this.nx) * Math.min(1, dt * 20); this.ny += (acc.x / G - this.ny) * Math.min(1, dt * 20); this.slip = this.ny; acc.applyQuaternion(this.q); acc.y -= G; this.vel.addScaledVector(acc, dt); this.pos.addScaledVector(this.vel, dt);
    const I = s.I, wx = wb.x, wy = wb.y, wz = wb.z; wb.x += (Mo.x - (I[0] - I[2]) * wz * wy * .3) / I[1] * dt; wb.y += Mo.y / I[2] * dt; wb.z += Mo.z / I[0] * dt; const wl = wb.length(); if (wl > 1e-6) this.q.multiply(q1.setFromAxisAngle(v1.copy(wb).divideScalar(wl), wl * dt)).normalize();
    if (grd) this.seam = (this.seam + sp * dt) % 7;
    if (grd && (c.park || c.brake > .8) && sp < .06 && T < m * 2) { this.vel.x = this.vel.z = 0; wb.y = 0; }
    // ---- attitude for the instruments
    const fwd = v1.set(0, 0, -1).applyQuaternion(this.q); this.pitch = Math.asin(clamp(fwd.y, -1, 1)); this.heading = (Math.atan2(fwd.x, -fwd.z) / D2R + 360) % 360; const u2 = v2.set(0, 1, 0).applyQuaternion(this.q), ri = v3.set(1, 0, 0).applyQuaternion(this.q); this.bank = Math.atan2(-ri.y, u2.y); this.vs = this.vel.y; const hs = Math.hypot(this.vel.x, this.vel.z); this.gamma = sp > 3 ? Math.atan2(this.vel.y, hs) : 0; this.track = hs > 2 ? (Math.atan2(this.vel.x, -this.vel.z) / D2R + 360) % 360 : this.heading;
  }
  /** More lift coefficient close to the ground. */ cushion = 0;
  private touchT = -9;
  /** Told by the world: paved or grass. */
  onRunway: (x: number, z: number) => boolean = () => true;
}
