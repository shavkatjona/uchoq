import type { Flight } from './flight';
import type { JetId } from '../jets/model';
import { toward } from '../maths';

const KT = 1.94384;
export type Switch = 'batt' | 'apu' | 'engR' | 'engL' | 'gen' | 'air' | 'park' | 'canopy' | 'gear' | 'flap' | 'test' | 'idleR' | 'idleL';
/** Everything between the switches and the jet: power, the small turbine, starting the engines, canopy, warnings. */
export class Systems {
  on: Record<Switch, boolean> = { batt: false, apu: false, engR: false, engL: false, gen: false, air: false, park: true, canopy: false, gear: true, flap: false, test: false, idleR: false, idleL: false };
  power = false; apu = 0; canopy = 1; boot = 0; warn: string[] = []; stall = false; pull = false; /** Too fast for what hangs out. */ fast: '' | 'gear' | 'flap' | 'tyre' = ''; /** Light test: how far it is, 0 when it does not run. */ test = 0; tested = false; /** Has been in the air since the start. */ flown = false; /** The last thing that was refused, in words. */ refuse = '';
  constructor(public id: JetId, public f: Flight) {}
  /** An engine as its switch names it; the F-35 has only one. */
  engine(k: 'engR' | 'engL') { const e = this.f.engines; return this.id === 'f35' ? e[0] : e[k === 'engL' ? 0 : 1]; }
  get running() { return this.f.engines.every((e) => e.on && e.n > this.f.s.idle - .03); }
  /** Turns a switch the way the player asked, or says why not. */
  press(k: Switch) {
    const { f, on } = this, f14 = this.id === 'f14'; this.refuse = ''; const no = (s: string) => { this.refuse = s; return false; };
    // the F-14's throttles stand at OFF until the engine turns fast enough: then IDLE lets the fuel in
    if (k === 'idleR' || k === 'idleL') { const e = this.engine(k === 'idleR' ? 'engR' : 'engL'); if (on[k]) { if (!this.flown || !on.park || f.vel.length() > .5) return no('Dvigatel ishlab tursin: u faqat to‘xtash joyida o‘chiriladi'); on[k] = false; e.on = e.crank = false; return true; } if (!e.crank) return no('Avval shu dvigatelni aylantiring'); if (e.n < .19) return no('Aylanish 20 foizga yetsin. Yoqilg‘i erta berilsa, dvigatel qizib ketadi'); on[k] = true; return true; }
    if (f14 && (k === 'engR' || k === 'engL') && this.engine(k).on) return no('Bu dvigatel allaqachon ishlayapti');
    if (k === 'engR' || k === 'engL') {
      const e = this.engine(k); if (e.dead) return no('Bu dvigatel ishdan chiqqan, uni qayta yoqib bo‘lmaydi'); if (on[k]) { if (!f.onGround) return no('Havoda dvigatel o‘chirilmaydi'); on[k] = false; e.on = e.crank = false; return true; }
      if (f14 ? !on.air : this.apu < .95) return no(f14 ? 'Avval havo manbasini yoqing: dvigatelni aynan shu havo aylantiradi' : `Avval ${this.id === 'f35' ? 'IPP' : 'APU'} to‘liq ishga tushsin`);
      if (f.engines.some((x) => x !== e && x.crank)) return no('Avval birinchi dvigatel barqaror ishlasin'); if (f.c.throttle > .05) return no('Gaz dastagini eng pastga tushiring'); on[k] = true; e.crank = true; return true;
    }
    if (k === 'apu' && !on.batt) return no('Avval akkumulyatorni yoqing'); if (k === 'batt' && on.batt && !this.running) { on.apu = false; }
    if (k === 'canopy') { if (!this.power) return no('Fonar uchun tok kerak'); if (f.tas > 30) return no('Uchishda fonar ochilmaydi'); }
    if (k === 'test') { if (!this.power) return no('Sinov uchun tok kerak'); if (this.test) return true; this.test = .001; on.test = true; return true; }
    if (k === 'gear') { if (f.onGround && on.gear) return no('Samolyot yerda: shassi qulflangan'); if (!f.hyd) return no('Gidravlika bosimi yo‘q'); if (f.harm.gear >= 1) return no('Shassi eshiklari shikastlangan, shassi qimirlamaydi'); if (!on.gear && f.cas * KT > f.limits.gear) return no(`Shassi uchun tezlik katta: ${f.limits.gear} tugundan kam bo‘lsin`); }
    if (k === 'flap' && f.harm.flap >= 1) return no('Zakrilka shikastlangan, u qimirlamaydi'); if (k === 'flap' && !on.flap && f.cas * KT > f.limits.flap) return no(`Zakrilka uchun tezlik katta: ${f.limits.flap} tugundan kam bo‘lsin`);
    if (k === 'flap' && !f.hyd) return no('Gidravlika bosimi yo‘q'); on[k] = !on[k]; return true;
  }
  /** As if the crew had done the whole start. */
  ready() { Object.assign(this.on, { batt: true, apu: true, engR: this.id !== 'f14', engL: this.id !== 'f14', idleR: true, idleL: true, gen: true, air: false, canopy: true, flap: this.id === 'f14' }); this.power = true; this.apu = 1; this.canopy = 0; this.boot = 1; this.f.hyd = true; for (const e of this.f.engines) Object.assign(e, { on: true, crank: false, n: this.f.s.idle, light: 1, egt: 430 }); }
  step(dt: number) {
    const { f, on } = this, f14 = this.id === 'f14'; this.apu = toward(this.apu, on.apu && on.batt ? 1 : 0, dt / 7); this.power = f14 ? on.gen : on.batt; this.boot = this.power ? Math.min(1, this.boot + dt / 4.5) : 0;
    for (const k of ['engR', 'engL'] as const) { if (k === 'engL' && this.id === 'f35') continue; const e = this.engine(k); if (e.crank && e.n > .2 && (!f14 || on[k === 'engR' ? 'idleR' : 'idleL'])) e.on = true; if (e.on && e.n > .5 && e.crank) { e.crank = false; if (f14) on[k] = false; /* the starter lets go and its switch springs back */ } }
    f.hyd = f.engines.some((e) => e.n > .45) || (!f14 && this.apu > .95); this.canopy = toward(this.canopy, on.canopy ? 0 : 1, this.power ? dt / 5.5 : 0);
    if (f.harm.gear >= 1) on.gear = true; /* the wheels hang out, the handle goes with them */ f.c.gear = on.gear; f.c.flap = on.flap; f.c.park = on.park;
    if (!f.onGround && f.agl > 15) this.flown = true; if (this.test) { this.test += dt / 5; if (this.test >= 1) { this.test = 0; this.tested = true; on.test = false; } } const w: string[] = [], kt = f.cas * KT, air = !f.onGround; this.stall = air && f.alpha > f.s.stall * .0175 && f.tas > 20; this.pull = air && f.gear < .5 && f.vs < -12 && f.agl < -f.vs * 7 && f.agl < 900;
    if (this.pull) w.push('PULL UP'); if (this.stall) w.push('STALL'); this.fast = air && kt > f.limits.gear && f.gear > .1 && f.harm.gear < 1 ? 'gear' : air && kt > f.limits.flap && f.flap > .1 && f.harm.flap < 1 ? 'flap' : !air && f.harm.tyre < 1 && f.vel.length() * KT > 205 ? 'tyre' : ''; if (this.fast && this.fast !== 'tyre') w.push(this.fast === 'gear' ? 'GEAR SPEED' : 'FLAP SPEED'); if (f.harm.gear >= 1) w.push('GEAR DOOR'); if (f.harm.flap >= 1) w.push('FLAP'); if (this.canopy > .01) w.push('CANOPY'); for (const [i, e] of f.engines.entries()) if (!e.on) w.push(f.engines.length > 1 ? `ENGINE ${'LR'[i]}` : 'ENGINE'); if (!f.hyd) w.push('HYD PRESS');
    if (on.park && f.hyd) w.push('PARK BRAKE'); if (f.fuel < f.s.fuelMax * .12) w.push('FUEL LOW'); if (air && !on.gear && kt < 190 && f.agl < 300 && f.vs < -1) w.push('GEAR UP'); this.warn = w;
  }
}
/** Between the keys and the stick: a key is only on or off, so a tap moves the stick a little and holding it moves it far; near the ground never to its end. */
export class Hands {
  p = 0; r = 0; y = 0;
  step(dt: number, want: { p: number; r: number; y: number }, stick: boolean, low = false) {
    const lim = low && !stick ? .42 : 1, go = (x: number, w: number, k: number) => toward(x, w * lim, dt * (stick ? 14 : w ? (w * x < 0 ? 7 : k) : 5)); this.p = go(this.p, want.p, low ? 1.0 : 2); this.r = go(this.r, want.r, low ? 1.1 : 2.4); this.y = toward(this.y, want.y, dt * 2.5);
  }
}
