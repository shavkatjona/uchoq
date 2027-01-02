import { key, sign } from './binds';
import type { Systems, Switch } from './sim/systems';
import type { Flight } from './sim/flight';
import { field, HOLD, RUNWAY, world } from './world/field';
import { WAYPOINT } from './plan';
import { clamp, D2R, turn } from './maths';

const KT = 1.94384;
export interface Say { who: string; text: string }
export interface Step {
  id: string; part: string; /** What to do. */ do: string; /** Why, in plain words. */ why: string; sw?: Switch; done: (w: Flow) => boolean; begin?: (w: Flow) => void; key?: string;
}
/** Way of the jet from its place in the hangar to the runway, u and v; one for each place. */
export const ROUTES: [number, number][][] = [26, 0, -26].map((d) => {
  const start: [number, number][] = d > 0 ? [[-874, 378], [-874, 352], [-880, 338], [-898, 327], [-925, 320]] : d < 0 ? [[-926, 378], [-926, 348], [-932, 332], [-950, 320], [-975, 315]] : [[-900, 378], [-900, 350], [-908, 333], [-926, 322], [-950, 318]];
  return [...start, [-1105, 300], [-1180, 268], [-1222, 215], [-1232, 150], [-1230, 52], [-1222, 18], [-1200, 2], [-1160, 0]];
});
void HOLD; const HOLD_V = 52;
/** The same way back, to a place before the hangar doors. */
export const HOME: [number, number][][] = ROUTES.map((r) => [...r.slice(2).reverse(), [r[0][0], 343]]);
/** The last fixes before landing on 25: on the middle line, 14 km before the near end. */
export const FAR_FIX = (() => { const p = world(1240 + 14500, 0); return { name: 'FAF', x: p.x, z: p.z, h: 800 }; })();
/** Out again after a broken-off landing: north of the line, so that a right turn ends on it. */
const ROUND = (() => { const p = world(1240 + 15500, 4300); return { name: 'FAF', x: p.x, z: p.z, h: 800 }; })();
export const AIM = 940; // where the slope lamps point
/** Landing beam of 25: how far off, degrees, and metres to go. Positive: fly right, fly up. */
export function beam(f: Flight) { const [u, v] = field(f.pos), d = u - AIM; return { d, loc: Math.atan2(v, u + 1240) / D2R * -1, gs: 3 - Math.atan2(f.agl, Math.max(50, d)) / D2R, v }; }


const spool = (k: 'engR' | 'engL') => (w: Flow) => { const e = w.s.engine(k); return e.on && e.n > w.f.s.idle - .02; };
const START: Record<Flight['s']['id'], Step[]> = {
  f35: [
    { id: 'batt', part: 'Ishga tushirish', do: 'Akkumulyatorni yoqing', why: 'BATTERY. Undan ekranlar va aloqa tok oladi.', sw: 'batt', done: (w) => w.s.on.batt && w.s.boot >= 1 },
    { id: 'apu', part: 'Ishga tushirish', do: 'IPP turbinasini yoqing', why: 'Kichik yordamchi turbina. U dvigatelni aylantirishga kuch beradi.', sw: 'apu', done: (w) => w.s.apu > .99 },
    { id: 'engR', part: 'Ishga tushirish', do: 'Dvigatelni ishga tushiring', why: 'ENGINE. Aylanish 58 foizga chiqib, barqaror bo‘lishini kuting.', sw: 'engR', done: spool('engR') },
  ],
  f22: [
    { id: 'batt', part: 'Ishga tushirish', do: 'Akkumulyatorni yoqing', why: 'BATTERY. Undan ekranlar va aloqa tok oladi.', sw: 'batt', done: (w) => w.s.on.batt && w.s.boot >= 1 },
    { id: 'apu', part: 'Ishga tushirish', do: 'APU turbinasini yoqing', why: 'Kichik yordamchi turbina. U dvigatellarni aylantirishga havo beradi.', sw: 'apu', done: (w) => w.s.apu > .99 },
    { id: 'engR', part: 'Ishga tushirish', do: 'O‘ng dvigatelni ishga tushiring', why: 'ENG R. Aylanish 60 foizga chiqishini kuting.', sw: 'engR', done: spool('engR') },
    { id: 'engL', part: 'Ishga tushirish', do: 'Chap dvigatelni ishga tushiring', why: 'ENG L. Ikkinchisi birinchisi barqaror bo‘lgach yoqiladi.', sw: 'engL', done: spool('engL') },
  ],
  f14: [
    { id: 'gen', part: 'Ishga tushirish', do: 'Asosiy generatorni ulang', why: 'MASTER GEN. Hozircha tokni yerdagi qurilma beradi.', sw: 'gen', done: (w) => w.s.on.gen && w.s.boot >= 1 },
    { id: 'test', part: 'Ishga tushirish', do: 'Chiroqlarni sinab ko‘ring', why: 'MASTER TEST. Hamma ogohlantirish chiroqlari yonadi, strelkalar sinov joyiga boradi. Kuygani bo‘lsa, shu yerda bilinadi.', sw: 'test', done: (w) => w.s.tested },
    { id: 'air', part: 'Ishga tushirish', do: 'Havo manbasini oching', why: 'AIR SOURCE. Yerdagi qurilmaning siqilgan havosi dvigatelni aylantiradi.', sw: 'air', done: (w) => w.s.on.air },
    { id: 'engR', part: 'Ishga tushirish', do: 'O‘ng dvigatelni aylantiring', why: 'ENG CRANK R. F-14 da avval o‘ng dvigatel yoqiladi. Aylanish 20 foizga chiqishini kuting.', sw: 'engR', done: (w) => w.s.engine('engR').n > .2 },
    { id: 'idleR', part: 'Ishga tushirish', do: 'O‘ng gaz dastagini IDLE ga suring', why: 'OFF dan IDLE ga: yoqilg‘i boradi va dvigatel yonadi. 50 foizda ENG CRANK kaliti o‘zi qaytadi.', sw: 'idleR', done: spool('engR') },
    { id: 'engL', part: 'Ishga tushirish', do: 'Chap dvigatelni aylantiring', why: 'ENG CRANK L. Yana 20 foizni kuting.', sw: 'engL', done: (w) => w.s.engine('engL').n > .2 },
    { id: 'idleL', part: 'Ishga tushirish', do: 'Chap gaz dastagini IDLE ga suring', why: 'Aylanish 66 foizga chiqadi. L GEN chirog‘i 59 foizda o‘chadi.', sw: 'idleL', done: spool('engL') },
  ],
};
function plan(id: Flight['s']['id']): Step[] {
  const f14 = id === 'f14', rot = { f14: 130, f35: 150, f22: 138 }[id], app = { f14: 134, f35: 148, f22: 132 }[id];
  return [
    ...START[id],
    { id: 'canopy', part: 'Tayyorgarlik', do: 'Fonarni yoping', why: 'CANOPY. Kabina ustidagi shisha qopqoq. To‘liq yopilib, qulflanishini kuting.', sw: 'canopy', done: (w) => w.s.canopy < .01 && w.s.on.canopy },
    ...(f14 ? [{ id: 'flap', part: 'Tayyorgarlik', do: 'Zakrilkalarni tushiring', why: 'FLAP. Qanot orqasidagi qismlar: past tezlikda ko‘tarish kuchini oshiradi.', sw: 'flap' as Switch, done: (w: Flow) => w.f.flap > .95 }] : []),
    { id: 'check', part: 'Tayyorgarlik', do: 'Boshqaruvni tekshiring', why: 'Dastakni oldinga, orqaga, chapga va o‘ngga oxirigacha suring.', key: 'stick', done: (w) => w.seen.every((x) => x > .6) },
    { id: 'park', part: 'Yerda yurish', do: 'To‘xtash tormozini bo‘shating', why: 'PARK BRAKE. Shundan keyin samolyot joyidan qo‘zg‘aladi.', sw: 'park', done: (w) => !w.s.on.park },
    { id: 'taxi', part: 'Yerda yurish', do: 'Sariq chiziq bo‘ylab yuring', why: 'Gazni ozgina oching, dastak chapga va o‘ngga buradi. Tezlik 20 tugun (soatiga 37 km), burilishda 10 tugun.', done: (w) => { const [u, v] = field(w.f.pos); return u < -1180 && v < HOLD_V + 34; } },
    { id: 'hold', part: 'Yerda yurish', do: 'Yo‘lak oldidagi chiziqda to‘xtang', why: 'Ruxsatsiz uchish yo‘lagiga chiqib bo‘lmaydi. Tormozni bosing.', key: 'brake', done: (w) => w.still > 1 || field(w.f.pos)[1] < 20 },
    { id: 'line', part: 'Uchish', do: 'Yo‘lakka chiqib, o‘rta chiziqqa turing', why: 'Burun yo‘lak bo‘ylab, 077 yo‘nalishga qarasin.', done: (w) => { const [, v] = field(w.f.pos); return Math.abs(v) < 6 && Math.abs(turn(w.f.heading, 76.6)) < 6; } },
    { id: 'run', part: 'Uchish', do: 'Tormozni bosib turing, gazni yarmigacha oching', why: 'Uchishdan oldingi oxirgi sinov: aylanish 80 foizga chiqsin, qizil chiroq yonmasin.', key: 'brake', done: (w) => { const n = Math.min(...w.f.engines.map((e) => e.n)); if (n < .78 || w.f.vel.length() > 1.5) w.ran1 = w.t; return w.f.vel.length() > 12 || w.t - w.ran1 > 1.6; } },
    { id: 'roll', part: 'Uchish', do: 'Tormozni qo‘yib yuboring, gazni oxirigacha oching', why: `Gaz oxirida forsaj yonadi: soploga qo‘shimcha yoqilg‘i purkalib, kuch keskin oshadi. Burunni o‘rta chiziqda ushlang, ${rot} tugunni kuting.`, done: (w) => w.kt > rot || !w.f.onGround },
    { id: 'rotate', part: 'Uchish', do: 'Dastakni o‘zingizga torting', why: 'Dastakni pastga suring, burunni 10–12 gradusga ko‘taring. Juda keskin tortilsa, dumi yerga uriladi.', done: (w) => !w.f.onGround && w.f.agl > 15 },
    { id: 'up', part: 'Uchish', do: 'Shassini yig‘ing', why: 'LDG GEAR. Balandlik oshyapti, endi g‘ildiraklar kerak emas.', sw: 'gear', done: (w) => !w.s.on.gear && w.f.gear < .05 },
    ...(f14 ? [{ id: 'flapup', part: 'Uchish', do: 'Zakrilkalarni yig‘ing', why: 'FLAP. Tezlik oshdi, ular endi faqat to‘sqinlik qiladi.', sw: 'flap' as Switch, done: (w: Flow) => !w.s.on.flap && w.f.flap < .1 }] : []),
    { id: 'out', part: 'Parvoz', do: `${WAYPOINT.full} tomon uching`, why: f14 ? 'Balandlik 3000 metr (9 800 fut), tezlik 500 tugun. Tezlashganda qanotlar o‘zi orqaga yig‘iladi. Avtopilot ham bor.' : 'Balandlik 3000 metr (9 800 fut), tezlik 400 tugun. Avtopilotni yoqsangiz ham bo‘ladi.', done: (w) => w.out < WAYPOINT.r },
    { id: 'back', part: 'Qaytish', do: 'Ortga buriling va pasaying', why: 'Aerodrom tomon, 800 metr (2 600 fut) balandlikka. Gazni kamaytirib, tezlikni 300 tugunga tushiring.', done: (w) => w.toField < 17500 && w.f.pos.y < 1500 },
    { id: 'down', part: 'Qo‘nish', do: 'Shassini chiqaring', why: `LDG GEAR. Tezlik 250 tugundan past bo‘lsin. ${f14 ? 'Uchta oynachada g‘ildirak belgisi chiqsin.' : 'Uchta yashil chiroq yonsin.'}`, sw: 'gear', done: (w) => w.s.on.gear && w.f.gear > .98 },
    ...(f14 ? [{ id: 'flapdn', part: 'Qo‘nish', do: 'Zakrilkalarni tushiring', why: 'FLAP. Sekin uchganda ham qanot yaxshi ko‘tarsin.', sw: 'flap' as Switch, done: (w: Flow) => (w.s.on.flap && w.f.flap > .9) || w.f.harm.flap >= 1 || (w.f.onGround && w.f.touch.n > 0) }] : []),
    { id: 'final', part: 'Qo‘nish', do: 'Qiyalik bo‘ylab yo‘lakka tushing', why: `Tezlik ${app} tugun. Yo‘lak yonidagi to‘rt chiroq: ikki oq, ikki qizil bo‘lsa, balandlik to‘g‘ri. Oq ko‘p bo‘lsa, balandsiz.`, done: (w) => w.f.onGround && w.f.touch.n > 0 && field(w.f.pos)[0] < 2500 },
    { id: 'slow', part: 'Qo‘nish', do: 'Gazni yoping, tormozni bosing', why: 'Burun g‘ildiragi yerga tushsin, keyin tekis tormozlang. Tezlik 40 tugunga tushsin.', key: 'brake', done: (w) => w.f.onGround && w.f.vel.length() < 20 },
    { id: 'vacate', part: 'Yerda yurish', do: 'Yo‘lak oxirigacha yurib, o‘ngga chiqing', why: 'Yo‘lakni bo‘shatish kerak. Sariq chiziq o‘ngga buriladi, burilishda tezlik 10 tugun.', done: (w) => { const [u, v] = field(w.f.pos); return v > HOLD_V + 16 && u < -1100; } },
    { id: 'home', part: 'Yerda yurish', do: 'Sariq chiziq bo‘ylab angarga qayting', why: 'Tezlik 20 tugun atrofida, burilishda 10 tugun.', done: (w) => w.left() < 14 },
    { id: 'stand', part: 'Yerda yurish', do: 'Angar oldida to‘xtang', why: 'Gaz eng pastda, tormozni bosing. Ichkariga samolyotni texniklar kiritadi.', key: 'brake', done: (w) => w.still > .8 },
    { id: 'parkin', part: 'O‘chirish', do: 'To‘xtash tormozini qo‘ying', why: 'PARK BRAKE. Dvigatel o‘chgach ham samolyot joyida qoladi.', sw: 'park', done: (w) => w.s.on.park },
    ...(id === 'f35' ? [] : [{ id: 'offL', part: 'O‘chirish', do: 'Chap dvigatelni o‘chiring', why: id === 'f14' ? 'Chap gaz dastagi IDLE dan OFF ga: yoqilg‘i to‘xtaydi.' : 'ENG L. Gaz dastagi eng pastda bo‘lsin.', sw: (id === 'f14' ? 'idleL' : 'engL') as Switch, done: (w: Flow) => !w.s.engine('engL').on }]),
    { id: 'offR', part: 'O‘chirish', do: id === 'f35' ? 'Dvigatelni o‘chiring' : 'O‘ng dvigatelni o‘chiring', why: id === 'f14' ? 'O‘ng gaz dastagi OFF ga. Turbina sekin aylanib to‘xtaydi.' : 'Yoqilg‘i to‘xtaydi, turbina sekin aylanib to‘xtaydi.', sw: id === 'f14' ? 'idleR' : 'engR', done: (w) => !w.s.engine('engR').on && w.f.engines.every((e) => e.n < .25) },
    { id: 'open', part: 'O‘chirish', do: 'Fonarni oching', why: 'CANOPY. Parvoz tugadi, texnik narvonni keltiradi.', sw: 'canopy', done: (w) => w.s.canopy > .98 },
  ];
}
const BACK: Step = { id: 'offback', part: 'Yerda yurish', do: 'Yo‘lakka qayting', why: 'Gazni ozgina oching va sekin buriling. Uchish yo‘lakda qaytadan boshlanadi.', done: () => false };
/** Leads the player through the flight: one step at a time, from the first switch to the stop after landing. */
export class Flow {
  steps: Step[]; i = 0; still = 0; seen = [0, 0, 0, 0]; out = 1e9; toField = 1e9; kt = 0; t = 0; over = false; bay = 1; /** Left the runway while still fast. */ ran = false; /** When the engines came up to speed for the test before take-off. */ ran1 = 0; /** Landings broken off: the pilot went round once more. */ missed = 0; onStep: (s: Step) => void = () => {}; apMax = 0;
  constructor(public s: Systems, public f: Flight) { this.steps = plan(f.s.id); }
  get step() { return this.steps[Math.min(this.i, this.steps.length - 1)]; }
  at(id: string) { return this.i >= this.index(id); } index(id: string) { return this.steps.findIndex((x) => x.id === id); }
  go(id: string) { this.i = Math.max(0, this.index(id)); this.t = 0; this.still = 0; this.step.begin?.(this); this.onStep(this.step); }
  update(dt: number) {
    const f = this.f; this.t += dt; this.loss += ((this.kt - f.cas * KT) / Math.max(dt, .001) - this.loss) * Math.min(1, dt * 1.5); this.kt = f.cas * KT; this.still = f.vel.length() < .3 && f.onGround ? this.still + dt : 0; this.out = Math.hypot(f.pos.x - WAYPOINT.x, f.pos.z - WAYPOINT.z); this.toField = Math.hypot(f.pos.x, f.pos.z);
    const c = f.c; this.seen[0] = Math.max(this.step.id === 'check' ? this.seen[0] : 0, c.pitch); this.seen[1] = Math.max(this.step.id === 'check' ? this.seen[1] : 0, -c.pitch); this.seen[2] = Math.max(this.step.id === 'check' ? this.seen[2] : 0, c.roll); this.seen[3] = Math.max(this.step.id === 'check' ? this.seen[3] : 0, -c.roll);
    { const level = this.step.id === 'final' && !f.onGround && f.agl < 22 && f.vel.y > -.9; this.float = level ? this.float + dt : Math.max(0, this.float - dt); }
    { const c = f.c, v = f.vel.length() * KT, wants = f.onGround && /^(taxi|vacate|home|short|offback|line)$/.test(this.step.id) && c.throttle >= .1 && c.brake < .05 && !c.park; this.stood = !wants || v > (this.stuck ? 4 : 1) ? 0 : this.stood + dt; }
    this.hop = this.step.id === 'slow' && !f.onGround ? this.hop + dt : 0;
    if (this.step.id === 'slow' && f.onGround && f.vel.length() > 14 && this.grass(Math.abs(field(f.pos)[1]))) this.ran = true;
    // not down by the middle of the runway, or climbing away again: once more round
    { const n = f.pitch / D2R; this.lifts += ((n - this.nose0) / Math.max(dt, .001) - this.lifts) * Math.min(1, dt * 6); this.nose0 = n; const d = Math.atan2(-f.vel.y, Math.hypot(f.vel.x, f.vel.z)) / D2R; this.dips += ((d - this.dive) / Math.max(dt, .001) - this.dips) * Math.min(1, dt * 4); this.dive = d; { const up = this.above && this.eased <= 0; /* still too high: the speed may fall a little further */ this.faded = f.c.throttle < .15 && this.loss > .7 && this.kt - this.loss * 4 < f.s.app - (up ? 6 : 2) && this.kt < f.s.app + (up ? 2 : 8) ? 2 : Math.max(0, this.faded - dt); this.slack = this.eased > 0 && this.step.id === 'final' ? this.slack + dt : 0; } { const d = turn(this.head0, f.heading); /* more in one step is a jet set down elsewhere */ this.yaws += ((Math.abs(d) < 5 ? d / Math.max(dt, .001) : 0) - this.yaws) * Math.min(1, dt * 6); } this.head0 = f.heading; const b = f.bank / D2R; this.rolls += ((b - this.bank0) / Math.max(dt, .001) - this.rolls) * Math.min(1, dt * 8); this.bank0 = b; }
    this.away = (this.step.id === 'final' || this.step.id === 'down') && !f.onGround && (this.lost < 0 || !!this.gone || this.aslant /* on one engine full power alone may only mend the speed */) && (f.c.throttle > .93 || f.c.throttle > .78 && f.vel.y > 3.5 /* power given because the card asked for it is not a landing broken off */) && this.kt > f.s.app - 5 /* slower, full power only mends the speed */ && (field(f.pos)[0] < AIM + 2500 || this.lofty || this.wide /* told to go round further out */) ? this.away + dt : 0; if (this.away > 1 && f.vel.y > 2 && f.agl > 20) this.around();
    if (!f.onGround && f.agl > 12 && (this.step.id === 'final' || this.step.id === 'slow' || this.step.id === 'down' && this.toField < 4000)) { const u = field(f.pos)[0]; if (u < -100 || (u < AIM + 1500 && f.vel.y > 4 && f.agl > 45)) this.around(); }
    if (!this.bent && !f.onGround && Math.max(f.harm.gear, f.harm.flap) >= 1) { this.bent = true; const wheels = f.harm.gear >= 1, n = wheels ? 'Shassi' : 'Zakrilka'; if (this.at('rotate') && !this.at('back')) { this.turnBack(`${n} shikastlandi: aerodromga qayting`, `${n} endi yig‘ilmaydi. Tezlikni ${this.f.limits[wheels ? 'gear' : 'flap']} tugundan oshirmang,`); this.go('back'); } }
    this.strayOff(); if (this.step.id === 'down' && !f.onGround && f.agl < 40) this.around(); /* too low for the gear to come out in time */ if (this.step.id === 'final' && !f.onGround && this.t > .5) { if (!this.s.on.gear && f.harm.gear < 1) this.go('down'); else if (this.index('flapdn') > 0 && !this.s.on.flap && f.harm.flap < 1) this.go('flapdn'); } // taken in again by mistake: asked for once more
    let moved = false; while (!this.over && this.t > .25 && this.step.done(this)) { if (this.i === this.steps.length - 1) { this.over = true; break; } this.i++; this.still = 0; moved = true; const t = this.t; this.t = .3; void t; if (this.step.id === 'line' || this.step.id === 'run' || this.step.id === 'final') break; }
    if (moved) { this.t = 0; this.onStep(this.step); }
  }
  /** Off the paving while taking off: the card, the lever and the brake all ask for the same, first a stop, then the way back to the line, and the take-off begins anew. These steps stand in the place of 'roll' for that time. */
  private was: Step | null = null; private put(s: Step) { const i = this.was ? this.i : this.index('roll'); this.was ??= this.steps[i]; this.steps[i] = s; this.i = i; this.t = 0; this.onStep(s); }
  /** Past the edge with a wheel on the grass, or past the concrete shoulder beside the runway. */
  private grass(v: number) { return v > RUNWAY.width / 2 + 1 && (v > RUNWAY.width / 2 + 13 || !this.f.paved.every((x) => x)); }
  private strayOff() {
    const f = this.f, id = this.step.id, [u, v] = field(f.pos), sp = f.vel.length(), none = () => false, off = this.grass(Math.abs(v)), whole = () => { this.steps[this.i] = this.was!; this.was = null; };
    if ((id === 'roll' || id === 'rotate') && f.onGround && off) this.put({ id: 'off', part: 'Uchish', do: 'Yo‘lakdan chiqdingiz: gazni yoping, tormozni bosing', why: 'O‘tda g‘ildirak botadi, silkinadi, tez yursangiz shassi sinadi. Avval to‘xtating.', key: 'brake', done: none });
    else if ((id === 'line' || id === 'short') && f.onGround && off && !f.paved.some((x) => x)) this.put({ ...BACK });
    else if (!this.was) return;
    else if (!f.onGround && f.agl > 3) { whole(); this.go('rotate'); }
    else if (id === 'off' && sp < 5) this.put({ ...BACK });
    else if (id === 'offback' && Math.abs(v) < 12) { if (u > 300) this.put({ id: 'short', part: 'Yerda yurish', do: 'Yo‘l qisqa qoldi: yo‘lak boshiga qayting', why: 'Uchish uchun bir kilometrcha yo‘l kerak. Orqaga buriling va yo‘lak bo‘ylab yuring.', done: none }); else { whole(); this.go('line'); } }
    else if (id === 'short' && u < -500) { whole(); this.go('line'); }
  }
  /** Which engine has stopped, 0 left, 1 right; -1 while both run. */ lost = -1; /** Too near the field to go straight in: first out to the east, then round on to the line. */ near = false; get round() { return this.near || this.missed > 0; }
  /** An engine stops in the air: the flight turns for home, whatever it was about. */
  lose(i: number) {
    const f = this.f; if (this.lost >= 0 || f.engines.length < 2 || f.onGround) return false; f.lose(i); this.lost = i; const which = i ? 'O‘ng' : 'Chap', foot = i ? 'chap' : 'o‘ng';
    if (!this.at('down')) this.turnBack(`${which} dvigatel o‘chdi: aerodromga qayting`, `Burun ${i ? 'o‘ngga' : 'chapga'} tortadi, uni ${foot} pedal (${sign(key(i ? 'yawL' : 'yawR'))}) yoki "Pedal trimi" tugmasi bilan tekislang. Gazni ko‘proq oching,`);
    const n = this.index('final'), s = this.steps[n]; this.steps[n] = { ...s, why: `Bitta dvigatel bilan: gazni oldindan oching, tezlikni ${f.s.app} tugundan tushirmang. Chiroqlar ikki oq, ikki qizil bo‘lsin.` };
    if (this.at('final')) this.onStep(this.step); else if (!this.at('down')) this.go('back'); return true;
  }
  /** The flight is broken off; near the field the way home first leads out to the east. */
  private turnBack(what: string, why: string) { const near = this.near = beam(this.f).d < 16000; this.steps[this.index('back')] = { id: 'back', part: 'Favqulodda', do: what, why: `${why} ${near ? 'aerodromdan sharqqa uzoqlashib, ' : ''}800 metrga pasaying.`, done: (w) => near ? beam(w.f).d > 12500 && w.f.pos.y < 1000 : w.toField < 17500 && w.f.pos.y < 1500 }; }
  /** Wheels or flaps bent by speed and no longer to be taken in. */ bent = false; /** The fastest the autopilot may go with them. */ get most() { const h = this.f.harm, l = this.f.limits; return h.flap >= 1 ? l.flap - 10 : h.gear >= 1 ? l.gear - 20 : 1e9; }
  /** Seconds of nearly full power close to the runway: the pilot breaks the landing off, and nothing may then ask for less. */ away = 0;
  private around() {
    this.away = 0; this.missed++; this.f.touch.n = 0; this.ran = false; this.steps[this.index('back')] = { id: 'back', part: 'Qaytish', do: 'Ikkinchi doira: sharqqa qaytib uching', why: 'Gaz bering, 800 metrga chiqing. Yo‘lakni o‘ng tomonda qoldirib uzoqlashing, 220 tugun yetadi.', done: (w) => beam(w.f).d > 12500 && w.f.pos.y < 1500 }; this.go('back');
  }
  /** Metres to the place before the hangar, along the yellow line. */
  left() { const r = HOME[this.bay], [u, v] = field(this.f.pos); let best = 1e9, left = 0, sum = 0; for (let i = r.length - 1; i > 0; i--) { const [a, b] = [r[i - 1], r[i]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), t = clamp(((u - a[0]) * dx + (v - a[1]) * dy) / (l * l)), d = Math.hypot(u - a[0] - dx * t, v - a[1] - dy * t); if (d < best) { best = d; left = sum + l * (1 - t); } sum += l; } return left; }
  /** Which way to turn to come onto the middle line: for 07, or for the way back to the beginning of the runway. Far aside it points straight at the runway, near it along it. */
  private bound = 0; private onto(back = false) {
    const v = field(this.f.pos)[1], lean = clamp(v * 2.5, -90, 90), e = turn(this.f.heading, back ? 256.6 - lean : 76.6 + lean), mid = turn(this.f.heading, v > 0 ? 166.6 : 346.6), a = Math.abs(e); let to = a > 140 ? (mid > 0 ? 1 : -1) : e > 0 ? 1 : -1; if (this.bound) to = this.bound; /* a side once named for a large turn stands until a quarter is left */
    const left = to * e > 0 ? a : 360 - a; this.bound = left > 90 && a > 15 ? to : 0; const d = Math.round(left / 5) * 5; return a < (Math.abs(v) < 4 ? 15 : 7.5) ? '' : left > 90 ? `, orqaga buriling: dastak ${to > 0 ? 'o‘ngga' : 'chapga'} oxirigacha` : `, ${to > 0 ? 'o‘ngga' : 'chapga'} buriling, ${d}°`;
  }
  /** Far above the way down to the runway. */
  high() {
    const f = this.f, h = f.pos.y; if (h > 700 + .075 * this.toField) return ', pastroq tushing'; if (f.onGround || f.agl < 200 || f.vel.y > 1.5) return '';
    return this.step.id === 'back' ? h < 720 ? `, balandlik ${Math.round(h / 10) * 10} m, 800 ga chiqing` : '' : h < Math.min(800, beam(f).d * .0524) - 80 ? ', pastdasiz, tekis uching' : '';
  }
  /** Slower than this on the way back, the card asks for power: well before the jet is slow enough to be in trouble. */
  get least() { const a = this.f.s.app; return this.step.id !== 'back' ? a + (this.toField < 6000 ? -7 : 15) : this.round || this.toField < 20000 || this.top < 260 ? a + 40 : 245; }
  /** Once more round, and the ground still near: first full power. */
  get late() { return this.step.id === 'back' && !this.f.onGround && this.f.agl < 60 && !this.up && this.kt < this.top + 10; }
  /** Surely climbing: now the wheels may come in. */
  private get up() { return this.f.vel.y > 3 && this.f.agl > 20; }
  /** Climbing away with the wheels still out. */
  get hang(): '' | 'gear' | 'flap' | 'both' { const f = this.f, s = this.s; if (this.step.id !== 'back' || f.onGround || f.agl < 60 && !this.up) return ''; const g = s.on.gear && f.harm.gear < 1, fl = f.s.id === 'f14' && s.on.flap && f.harm.flap < 1 && (this.kt > 150 || !g); return g && fl ? 'both' : g ? 'gear' : fl ? 'flap' : ''; }
  /** The speed that the card asks to stay under on the way back: less while the gear or the F-14's flaps are out. */
  get top() { const f = this.f, l = f.limits; return this.step.id === 'down' ? 250 : Math.min(320, f.gear > .05 && f.harm.gear < 1 ? l.gear - 20 : 999, f.flap > .05 && f.harm.flap < 1 ? l.flap - 20 : 999); }
  /** Where the runway lies, seen from the seat. */
  private side() { const v = field(this.f.pos)[1], e = turn(this.f.heading, v > 0 ? 166.6 : 346.6); return Math.abs(e) < 30 ? 'oldinda' : Math.abs(e) > 150 ? 'orqada' : e > 0 ? 'o‘ngda' : 'chapda'; }
  /** What the card says of the wheel: 1 a little, 2 now, 3 all the way round; minus is left. And how fast the nose swings, degrees a second. */ private steer = 0; private steerAt = -9; private yaws = 0; private head0 = 0;
  private strayed: { at: number; say: string; to: number } | null = null;
  /** What the yellow line does next: words for the next bend within 130 m, or nothing; where it is, when the jet has left it. */
  bend(r: [number, number][]) {
    const [u, v] = field(this.f.pos); let best = 1e9, k = 1, q = 0; for (let i = 1; i < r.length; i++) { const [a, b] = [r[i - 1], r[i]], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy)), d = Math.hypot(u - a[0] - dx * t, v - a[1] - dy * t); if (d < best - .01) { best = d; k = i; q = (1 - t) * Math.hypot(dx, dy); } }
    const q0 = q; if (best > (this.strayed ? 6 : k === 1 ? 20 : 11)) { /* the line begins before the hangar */ /* far off the line: the way to a point on it some 15 m further on; each word stays long enough to be read */ const now = this.f.time, [a, b] = [r[k - 1], r[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = Math.min(1, 1 - (q - 15) / l), e = turn(this.f.heading, Math.atan2(a[0] + (b[0] - a[0]) * s - u, a[1] + (b[1] - a[1]) * s - v) / D2R + 76.6 - 90); if (!this.strayed || now - this.strayed.at > 2.5) { /* behind: a full turn, and the side once named stands, or the player turns to and fro */
        const was = this.strayed?.to ?? 0, to = Math.abs(e) > (was ? 90 : 130) ? was || (e > 0 ? 1 : -1) : 0, m = `sariq chiziq ${Math.round(best / 5) * 5} m`;
        this.strayed = { at: now, to, say: `, ${this.f.paved.every((x) => x) ? '' : 'o‘tga chiqdingiz, '}${to ? `orqaga buriling: dastak ${to > 0 ? 'o‘ngga' : 'chapga'} oxirigacha, ${m} orqada` : `${m} ${Math.abs(e) < 30 ? 'oldinda' : e > 0 ? 'o‘ngda' : 'chapda'}`}` }; }
      this.steer = 0; return this.strayed.say; } this.strayed = null;
    /* the nose against a point on the line some way ahead: named by the place alone, "turn right now" still stood when the jet had long turned, and who obeyed it went round in circles */
    const sp = this.f.vel.length(), far = clamp(12 + sp * 2.5, 12, 30); let i0 = k, rest = far; while (i0 < r.length - 1 && rest > q) { rest -= q; q = Math.hypot(r[i0 + 1][0] - r[i0][0], r[i0 + 1][1] - r[i0][1]); i0++; } const [a, b] = [r[i0 - 1], r[i0]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = 1 - (q - rest) / l, e = turn(this.f.heading + this.yaws * 1.2, Math.atan2(a[0] + (b[0] - a[0]) * s - u, a[1] + (b[1] - a[1]) * s - v) / D2R + 76.6 - 90), x = Math.abs(e), to = e > 0 ? 1 : -1, was = this.steer, same = Math.sign(was) === to, m = Math.abs(was);
    const next = x > (m === 3 ? 80 : 115) ? 3 * (m === 3 ? Math.sign(was) : to) : x > (same && m >= 2 ? 14 : 28) ? 2 * to : x > (same && m ? 5 : best < 2.5 ? 19 : 11) ? to : 0; if (next !== this.steer && this.f.time - this.steerAt > (next === 0 ? .7 : this.steer ? 1.5 : 2.5)) { this.steer = next; this.steerAt = this.f.time; } const side = this.steer > 0 ? 'o‘ngga' : 'chapga';
    const slow = sp * KT > 17.5 && sp * KT <= 21; if (this.steer) return Math.abs(this.steer) === 3 ? `, orqaga buriling: dastak ${side} oxirigacha` : (slow && Math.abs(this.steer) === 2 ? ', tormozni bosing' : '') + `, ${Math.abs(this.steer) === 2 ? 'hozir' : 'ozgina'} ${side}`;
    const dir = (i: number) => Math.atan2(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]) / D2R; for (let i = k, d = q0; i < r.length - 1 && d < 130; i++) { const e = turn(dir(i), dir(Math.min(r.length - 1, i + 2))); if (Math.abs(e) > 30 && d >= 15) return (d < 45 && slow ? ', tormozni bosing' : '') + `, ${Math.round(d / 10) * 10} m dan keyin ${e > 0 ? 'o‘ngga' : 'chapga'}`; if (Math.abs(e) > 30) return ''; d += Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]); }
    return '';
  }
  /** On the runway: a word when the jet strays from the middle line, and what to do once it has left the paving. The words look two and a half seconds ahead: a jet already on its way back is not told to turn more, or the player weaves from edge to edge. */
  aside() { const f = this.f; if (!f.onGround) return ''; const way = Math.abs(turn(f.heading, 76.6)) < 90 ? 1 : -1, v = field(f.pos)[1], out = v * way, soon = field({ x: f.pos.x + f.vel.x * 2.5, z: f.pos.z + f.vel.z * 2.5 })[1] * way, to = (x: number) => x > 0 ? 'o‘ngga' : 'chapga', d = Math.abs(v); if (d > RUNWAY.width / 2 + 1 && !this.grass(d)) return `, yo‘lak chetidasiz: ${to(out)} qayting`; if (d > RUNWAY.width / 2 + 1) return this.step.id === 'roll' ? `, yo‘lakdan chiqdingiz: gazni yoping, ${to(out)} qayting` : `, yo‘lakdan chiqdingiz: ${to(out)} qayting`;
    const back = (out - soon) * Math.sign(out); if (d > 3 && back > d + 2) return ', burunni yo‘lak bo‘ylab tekislang'; return d > 4 && back < 2 ? `, ${to(out)} oling` : Math.abs(soon) > 5 && back < 0 ? `, ${to(soon)} oling` : ''; }
  /** On the way down to the runway: which way to turn so that the jet comes onto the middle line, looking ahead by what the bank still turns; and when to put the wings level.
   *  "To the right" alone kept a player turning until the jet stood on its wing at 130 knots and sank into the fields. */
  private told: -1 | 0 | 1 | 2 | 3 = 0; line() {
    if (this.f.agl < 60 && beam(this.f).d < 1400) return this.drift(); const f = this.f, b = beam(f), bank = f.bank / D2R, rate = 9.81 * Math.tan(clamp(f.bank, -1.2, 1.2)) / Math.max(40, f.vel.length()) / D2R, e = turn(f.track, 256.6 + clamp(b.loc * 6, -30, 30)) - rate * 2.5, a = Math.abs(bank), d = Math.max(5, Math.round(Math.abs(e) / 5) * 5);
    /* a word once said goes out only at a second limit further on, so that it can be read */
    const was = this.told; if (a > (was === 3 ? 18 : 25)) this.told = 3; else if (b.d > 300 && Math.abs(e) > (Math.sign(e) === was ? 2.5 : b.d < 3500 ? 4 : 6)) this.told = e > 0 ? 1 : -1; else this.told = a > (was === 2 || was === 3 ? 4 : 10) ? 2 : 0;
    return this.told === 3 ? ', og‘ish katta: qanotni tekislang' : this.told === 2 ? ', qanotni tekislang' : this.told ? `, ${d}° ${e > 0 ? 'o‘ngga' : 'chapga'}` : '';
  }
  /** The last seconds: where the jet will be across the runway a few seconds on, from its sideways speed and what the bank still turns; the wings level before everything else, since a wing held down to go aside touches the ground.
   *  The distance alone was named here before: a jet sliding across from one side heard of it only when it was 9 m out on the other, and who held the stick over for as long as the word stood put a wing into the runway. */
  private way0: -1 | 0 | 1 | 2 = 0; drift() {
    const f = this.f, b = beam(f), high = f.agl > 22, low = f.agl < 5, o = field({ x: f.pos.x + f.vel.x, z: f.pos.z + f.vel.z })[1] - b.v, bank = f.bank / D2R + this.rolls * .5, flat = b.v + o * (high ? 9 : 4), most = high ? 8 : 6;
    /* the bank that brings the jet back without carrying it over to the other side; in the last metres none */
    const want = low || Math.abs(flat) < 4 ? 0 : clamp(-flat * .35, -most, most), e = want - bank, was = this.way0, to = e > 0 ? 1 : -1, level = want * bank <= 0 ? Math.abs(want) < 2 : Math.abs(want) < Math.abs(bank);
    this.way0 = Math.abs(e) < (was === 2 ? 1.5 : was === to ? 1 : 3) ? 0 : level ? 2 : to;
    return this.way0 === 2 ? ', qanotni tekislang' : this.way0 ? `, ozgina ${this.way0 > 0 ? 'o‘ngga' : 'chapga'}` : '';
  }
  /** How fast the jet rolls, degrees a second. */
  private rolls = 0; private bank0 = 0;
  /** The throttle is open a little and the jet still does not roll: wheels sink into the grass, in rain deeper. */
  get stuck() { return this.stood > 3; } private stood = 0;
  /** Speed lost, knots a second. */
  private loss = 0;
  /** On final with the throttle shut and the speed running away below the approach speed: the engines need some seconds, so the word comes before the speed is low. */
  get fading() { return this.faded > 0 && this.step.id === 'final' && !this.f.onGround && this.f.agl > 22 && this.f.c.throttle < .2; } private faded = 0; /* stands at least two seconds, so that it can be read */
  /** Coming down on the ground in front of the runway: the nose goes before the speed. Once said it stands until the sink is caught. */
  short() {
    const f = this.f, u = field(f.pos)[0], sink = -f.vel.y, was = this.brief; this.brief = false; if (f.onGround || this.step.id !== 'final' || f.agl > 110 || this.away > .6) return '';
    const hit = u - f.agl / Math.max(.1, sink) * Math.hypot(f.vel.x, f.vel.z); /* where it would touch if nothing changed */ if (!(was ? sink > 1.5 && hit > 1150 : sink > 4.5 && hit > 1300 && f.agl < sink * 8)) return '';
    this.brief = true; return 'Yer yaqin: burunni ko‘taring' + (this.kt < f.s.app - 5 || f.agl > 30 && sink > 6.5 && this.kt < f.s.app + 6 /* the nose alone does not hold up a jet that falls at its approach speed */ ? ', gaz bering' : '');
  }
  brief = false;
  /** So high that the runway can no longer be reached without a dive: the landing is to be broken off while there is still room. */
  get lofty() { const f = this.f, b = beam(f); return this.gone = this.step.id === 'final' && !f.onGround && f.agl > 30 && f.agl / Math.tan((this.gone ? 5.8 : 6.5) * D2R) > b.d + 600; } private gone = false;
  /** So far aside that the middle line can no longer be reached before the runway, even at the thirty degrees the card turns in with. Without this a jet low beside the runway was talked down into the field with the words of a landing. */
  get wide() { const f = this.f, b = beam(f), o = field({ x: f.pos.x + f.vel.x, z: f.pos.z + f.vel.z })[1] - b.v; return this.aslant = this.step.id === 'final' && !f.onGround && f.agl > 3 && Math.min(Math.abs(b.v), Math.abs(b.v + o * 4) /* already on its way back */) > Math.max(45, (b.d - 1000) * .5 + 60) * (this.aslant ? .85 : 1); } private aslant = false;
  /** The landing cannot come to anything from here: what the card says until the power is on. */
  get hopeless() { return this.away > .6 ? '' : this.wide ? 'Yo‘lakka chiqib ulgurmaysiz: gazni oxirigacha oching, ikkinchi doiraga keting' : this.lofty ? 'Juda balanddasiz: gazni oxirigacha oching, ikkinchi doiraga keting' : ''; }
  private above = false; /** How steeply the jet comes down, degrees, and how fast that changes. */ private dive = 0; private dips = 0; private slack = 0; private eased: -1 | 0 | 1 = 0;
  /** Height against the way down to the runway. */
  slope() {
    const b = beam(this.f), v = this.f.vel.y; if (b.gs > .35 && b.d > 700) return v > 1.5 ? 'pastdasiz: burunni ozgina tushiring' : v > -1.2 ? 'pastdasiz: balandlikni shunday ushlang' : b.gs > .8 ? 'juda pastdasiz: burunni ko‘taring' : this.dive > 4 ? 'pastdasiz: burunni ozgina ko‘taring' : 'pastdasiz'; /* level is enough, the slope comes down to the jet: told to raise the nose on and on, players climbed away */
    /* high: what counts is whether the jet comes down more steeply than the way to the runway, not how fast it sinks. Judged by the sink alone the card said only "balanddasiz", for a minute and a half, until the jet was over the runway at 200 m */
    const way = this.dive + clamp(this.dips, -3, 3) * 1.2, h = this.f.agl, high = b.gs < (this.above ? -.25 : -.5), most = h < 130 ? 5 : h < 220 ? 6.2 : 7.5, need = Math.min(most, 3.4 - b.gs * 1.5), was = this.eased; this.above = high; this.eased = 0; if (b.gs > .35) return 'pastdasiz';
    if (way > (was > 0 ? most - 1 : most + 1) || !high && way > (was > 0 ? 3.6 : 4.8)) this.eased = 1; else if (high ? way < (was < 0 ? need : need - 1) : v > -1.5) this.eased = -1;
    const bit = this.slack > 1.5 && this.dips > -.6 ? '' : 'ozgina '; /* a little was not enough */
    return high ? 'balanddasiz: burunni ' + (this.eased > 0 ? bit + 'ko‘taring' : this.eased < 0 ? need - way > 2.5 ? 'tushiring' : 'ozgina tushiring' : 'shunday ushlang') : this.eased > 0 ? 'tez pastlayapsiz: burunni ' + bit + 'ko‘taring' : this.eased < 0 ? 'pastlashni boshlang: burunni ozgina tushiring' : 'balandlik yaxshi';
  }
  /** Touched so softly that the wheels left the runway again: it is still to be landed. */
  get skip() { return this.hop > .3; } private hop = 0;
  /** The last seconds before the wheels touch. The nose comes up first and the power goes last: closed at 20 m, the F-14 comes down hard enough to break its gear. */
  flare(helped = false) {
    this.power = 0; const f = this.f, u = field(f.pos)[0]; if (this.away > .6) return 'Ikkinchi doiraga ketyapsiz: burunni ko‘taring'; if (f.onGround || f.agl > 22 || u > 1700) { this.nose = 99; this.shut = false; return ''; }
    const side = helped ? '' : this.drift(); if (this.nose > 90) { this.nose = f.pitch / D2R; this.enough = false; }
    if (this.kt < f.s.app - (this.slowly ? 9 : 12) && f.agl > 6 && (f.agl > 15 || f.vel.y < -1.5) /* level and close to the ground, slowing down is the landing itself: told to add power there, the jet ran off at 200 kt */) { this.slowly = true; this.power = 1; return (f.agl < 15 ? 'Tezlik kam, ozgina gaz bering' : 'Tezlik kam, gaz bering') + side; } this.slowly = false; if (helped) this.power = f.agl < 6 ? -1 : 0; if (helped) return 'Yordam o‘zi qo‘ndiradi, dastakni qo‘yib turing'; /* and no side with it: who turned as told dipped a wing just above the runway */
    /* where the nose will be once the thumb has answered: said at the full three degrees it would go on to six, and the jet would climb again */
    const sink = -f.vel.y, more = clamp((sink - 4) * 1.2, 0, Math.max(0, Math.min(4, 10 - this.nose))) /* coming down hard, three degrees do not catch it */, left = this.nose + 3 + more - f.pitch / D2R - Math.max(0, this.lifts) * .5;
    if (left < .5 || sink < 1.2) this.enough = true; else if (left > 2.1 && sink > 2.4) this.enough = false; const over = f.pitch / D2R - this.nose > 5 && sink < .8 && f.agl > 4;
    /* slow or still sinking fast after a hard pull: the power stays until the last two metres, or it hits harder */
    this.shut = f.agl < 6 && (this.shut || f.agl < 2 || sink < 2.6 && this.kt > f.s.app - 25); const gas = this.shut ? ', gazni yoping' : sink < 1.5 && this.kt > f.s.app - 5 && (this.float > 1.5 || this.kt > f.s.app + 8) ? this.kt > f.s.app + 14 ? ', gazni kamaytiring' : ', gazni biroz kamaytiring' : ', gazga tegmang'; /* the air under the wings holds the jet up with the power left as it was: the F-22 hung there for 20 s */
    if (/yoping|kamaytiring/.test(gas)) this.power = -1;
    return (sink < -.2 || over ? 'Burunni ozgina tushiring' : this.enough ? 'Burunni shunday ushlang' : `Burunni ${clamp(Math.round(this.nose + 3 + more - f.pitch / D2R), 1, 3)}° ko‘taring`) + gas + side;
  }
  /** The nose at the start of the flare, degrees; whether it is up far enough; how fast it comes up, degrees a second. */
  /** What the flare's words ask of the throttle: 1 more, -1 less, for its yellow light. */
  power: -1 | 0 | 1 = 0;
  /** How long the jet has flown level above the runway, s. */
  private float = 0; private shut = false; private nose = 99; private enough = false; private slowly = false; private nose0 = 0; private lifts = 0;
  /** On the way out: height and speed, when they are far from what the card asks. */
  pace() { const f = this.f, h = f.pos.y, want = f.s.id === 'f14' ? 500 : 400; return (h > 3700 ? ', pastroq tushing' : h < 2300 && f.vel.y < 4 ? ', balandroq chiqing' : '') + (this.kt > want + 60 ? ', gazni kamaytiring' : this.kt < want - 90 && f.vel.y < 15 ? ', gaz bering' : ''); }
  /** In the air: which way to turn for the place the needles point at. */
  way() { if (this.step.id === 'back' && this.f.agl < 200) return ', avval balandlik oling'; const e = turn(this.f.track, this.nav().brg), d = Math.round(Math.abs(e) / 5) * 5; return Math.abs(e) < 7 ? ', yo‘nalish to‘g‘ri' : d > 150 ? ', orqaga buriling' : `, ${d}° ${e > 0 ? 'o‘ngga' : 'chapga'}`; }
  /** The line under the task while the jet rolls in. */
  words() {
    const sp = Math.round(this.f.vel.length() * KT), fast = (n: number) => (sp > n ? ', tormozni bosing' : ''), [u] = field(this.f.pos);
    switch (this.step.id) { case 'rotate': return this.f.onGround ? `Burun ${Math.round(this.f.pitch / D2R)}°, tezlik ${sp} tugun${this.kt > this.f.s.rot + 14 ? ', burunni ko‘proq ko‘taring' : ''}${this.aside()}` : `Balandlik ${Math.round(this.f.agl)} m`; case 'slow': return `Tezlik ${sp} tugun${this.aside()}`; case 'off': return `Tezlik ${sp} tugun`; case 'line': return `Tezlik ${sp} tugun${sp > (this.bound ? 10 : 15) ? ', tormozni bosing' : ''}${this.onto()}`; case 'offback': return `Tezlik ${sp} tugun${sp > 15 ? ', tormozni bosing' : ''}${Math.abs(field(this.f.pos)[1]) > 30 ? `, yo‘lak ${this.side()}` : this.onto(u > 300)}`; case 'short': return `Yo‘lak boshigacha ${Math.max(0, Math.round((u + 500) / 10) * 10)} m${this.onto(true) ? `, tezlik ${sp} tugun${sp > 15 ? ', tormozni bosing' : ''}${this.onto(true)}` : `, tezlik ${sp} tugun${sp > 27 ? ', tormozni bosing' : ''}`}`; case 'vacate': { const d = Math.round((u + 1185) / 10) * 10; const slow = fast(d > 300 ? 55 : d > 120 ? 30 : 17), way = d > 100 ? '' : this.bend([[1200, 0], ...HOME[this.bay]]).replace(/, \d+ m dan keyin (o‘ngga|chapga)/, '').replace(', tormozni bosing', slow ? '' : ', tormozni bosing'); /* the bend itself and the way back to it: before, the words ended 15 m in front of the turn */
      return `${d > 15 ? `Burilishgacha ${d} m, tezlik` : 'Tezlik'} ${sp} tugun${slow}${d > 100 ? this.aside() : way}`; } case 'home': case 'stand': return `Angargacha ${Math.round(this.left())} m, tezlik ${sp} tugun${sp > 21 ? ', tormozni bosing' : ''}${this.step.id === 'home' ? this.bend(HOME[this.bay]) : ''}`; case 'run': return `Aylanish ${this.f.engines.map((e) => `${Math.round(e.n * 100)}%`).join(' va ')}${sp > 2 ? ', tormozni bosing' : ''}`; case 'offR': return `${Math.round(Math.max(...this.f.engines.map((e) => e.n)) * 100)}%`; }
    return '';
  }
  /** Where the needles point now. */
  nav() {
    const f = this.f, home = this.at('back'), fin = this.at('down'), p = !this.at('out') || !home ? WAYPOINT : fin ? { name: 'RWY 25', ...(() => { const q = world(AIM, 0); return { x: q.x, z: q.z }; })(), h: 0 } : this.round ? ROUND : FAR_FIX; const dx = p.x - f.pos.x, dz = p.z - f.pos.z, b = beam(f);
    return { brg: (Math.atan2(dx, -dz) / D2R + 360) % 360, nm: Math.hypot(dx, dz) / 1852, name: p.name, course: fin ? 257 : 77, dme: Math.hypot(f.pos.x, f.pos.z) / 1852, loc: b.loc, gs: b.gs, ils: home && b.d > 0 && b.d < 32000 && Math.abs(b.loc) < 12, h: p.h };
  }
  /** What the landing was worth. */
  result() {
    const f = this.f, t = f.touch, [u, v] = field(t.at), fpm = Math.round(t.vs * 196.85 / 10) * 10, far = Math.round(AIM + 300 - u), miss = Math.abs(v), soft = clamp(1 - (t.vs - 1.2) / 3.5), place = clamp(1 - Math.max(0, Math.abs(u - AIM + 60) - 120) / 700), line = clamp(1 - Math.max(0, miss - 1.5) / 12), score = Math.round(100 * (.45 * soft + .3 * place + .25 * line)); return { fpm, vs: t.vs, far, side: v, kt: Math.round(t.v * KT), score, off: this.ran, n: t.n, fuel: Math.round(f.fuel) };
  }
}
