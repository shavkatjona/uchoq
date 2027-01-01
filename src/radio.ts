import type { Plane } from './planes';
import { join, spokenIn } from './words';
import lines from './radio-lines.json';
import { FEET, GEAR_LENGTH, KNOTS, type Flight } from './sim/flight';
import { STOP, bendAhead, type Route } from './sim/field';
import { CROSSINGS, RUN } from './sim/gorge';
import type { Duel } from './sim/duel';
import type { Range } from './sim/range';
import type { Meet } from './sim/meet';
import type { Race } from './sim/race';
import type { Strike } from './sim/strike';
import type { Low } from './sim/low';
import { BEST, spare, type Trial } from './sim/trial';
import { RUNWAY, inbound } from './sim/terrain-height';
import { ROUND } from './sim/teacher';
import type { Mission } from './ui/coach';

export type Line = keyof typeof lines;
/** Call signs: the tower, the player, the partner, the captain of the passenger plane and the ace on the other side. The instructor sits in the same cockpit. */
const NAMES: Record<string, string> = { h: 'Hisor', p: 'You [Siz]', b: 'Burgut', u: 'Instructor [Ustoz]', c: 'Humo One [Humo bir]', q: "Quzg'un", t: 'Buloq' };
/** A line in the chosen language: where its voice starts in radio.webm or radio-uz.webm (null: written only), how long it lasts, and the words in both */
const spoken = (id: Line) => { const l = lines[id] as [number | null, number, string, number | null, number], own = spokenIn() === 'uz'; return [own ? l[3] : l[0], own ? l[4] : l[1], l[2]] as const; };
/** What the instructor explains on the way in, in this order */
const TAUGHT: Line[] = ['u_path', 'u_aim', 'u_centre', 'u_speed', 'u_slope', 'u_calm'];

/** What a talk is about: idle chat waits for silence, calls wait their turn, an alarm cuts in. */
const CHAT = 0, CALL = 1, ALARM = 2;
type Talk = { lines: (Line | (() => Line))[]; rank: number; until: number; still: () => boolean };
/** Seconds between a call and its answer, and between two talks */
const ANSWER = 0.3, REST = 1.1;

/** Modes flown so near the ground that the jet's own warning does not silence the radio */
const LOWLY: Mission[] = ['strike', 'race', 'low'];
/** When the jet warns of the ground by itself */
const falling = (f: Flight) => f.pullUp;

export interface Moment { flight: Flight; plane: Plane; mission: Mission; elapsed: number; range: Range; strike: Strike; duel?: Duel; race?: Race; meet?: Meet; way?: Route; low?: Low; /** A harder landing, and the weather it is flown in */ trial?: Trial; weather?: string; /** The instructor flies and talks, and the tower keeps quiet */ taught?: boolean; /** The chapter of the story that is flown, from 0; -1 outside it */ chapter?: number }

/**
 * The radio: a tower that follows the flight and the player who answers it. Only one voice at a time.
 * The player's own answers have no sound (their start in the recording is null), they are only written.
 * It knows how long each line lasts, so it runs the same with the sound off, when only the words are shown.
 */
export class Radio {
  /** The line on the air, for the words on the screen */
  who = ''; text = '';
  /** Lines so far, for the tests */
  readonly log: { at: number; id: Line }[] = [];
  private clock = 0; private free = 0; private quiet = 0;
  private on: { id: Line; from: number; talk: Talk } | null = null;
  private queue: Talk[] = [];
  private seen = new Set<string>();
  private last = new Map<string, number>();
  private since = new Map<string, number>();
  private chats = 0; private pause = 60; private bursts = 0; private flares = 0; private missiles = 0; private away = false; private end: 1 | -1 = 1; private fault = false;

  constructor(private readonly play: (from: number, length: number, clear: boolean) => void = () => {}, private readonly stop: () => void = () => {}) {}

  /** `midway`: the mission goes on from a saved place, so nobody says hello again */
  start(midway = false) {
    this.silence();
    this.clock = this.free = this.quiet = this.chats = this.bursts = this.missiles = 0; this.pause = 60; this.flares = Infinity; this.away = this.fault = false;
    this.end = 1; this.seen.clear(); if (midway) for (const k of ['in', 'final']) this.seen.add(k); this.last.clear(); this.since.clear(); this.log.length = 0;
  }

  silence() { this.queue.length = 0; if (this.on) this.stop(); this.on = null; this.who = this.text = ''; }

  hold() { if (this.on) this.stop(); }
  resume() { if (this.on) { const [from, length] = spoken(this.on.id), done = this.clock - this.on.from; if (from !== null && length > done) this.play(from + done, length - done, this.on.id[0] === 'u'); } }
  /** The line on the air */
  get line(): Line | null { return this.on?.id ?? null; }

  /** `keep`: a line that could not be said within so many seconds is old news. `still`: what has to hold for the rest of the talk to make sense. */
  private call(rank: number, keep: number, says: Talk['lines'], still = () => true) {
    if (rank === ALARM) {
      this.queue = this.queue.filter((t) => t.rank === ALARM);
      if (this.on && this.on.talk.rank < ALARM) { this.stop(); this.on = null; this.who = this.text = ''; this.free = this.clock + 0.1; }
    } else if (rank === CHAT && (this.on || this.queue.length)) return;
    this.queue.push({ lines: [...says], rank, until: this.clock + keep, still });
  }

  private once(key: string, when: boolean, rank: number, keep: number, says: Talk['lines'], still?: () => boolean) {
    if (!when || this.seen.has(key)) return;
    this.seen.add(key); this.call(rank, keep, says, still);
  }

  /** At most once in so many seconds */
  private again(key: string, when: boolean, every: number, rank: number, keep: number, says: () => Talk['lines'], still?: () => boolean) {
    if (!when || this.clock - (this.last.get(key) ?? -1e9) < every) return;
    this.last.set(key, this.clock); this.call(rank, keep, says(), still);
  }

  /** True once something has lasted this long */
  private held(key: string, when: boolean, seconds: number) {
    if (!when) { this.since.delete(key); return false; }
    if (!this.since.has(key)) this.since.set(key, this.clock);
    return this.clock - this.since.get(key)! >= seconds;
  }

  /** Without a moment, after the flight has ended, it only finishes what is still to be said. */
  update(dt: number, m: Moment | null) {
    this.clock += dt;
    if (m) this.listen(m);
    if (this.on && this.clock >= this.on.from + spoken(this.on.id)[1]) {
      const more = this.on.talk.lines.length > 0;
      if (!more) this.queue = this.queue.filter((t) => t !== this.on!.talk);
      this.free = this.clock + (more ? ANSWER : this.queue.some((t) => t.rank === ALARM) ? 0.15 : REST);
      this.on = null; this.who = this.text = ''; this.quiet = this.clock;
    }
    if (this.on || this.clock < this.free || (m && !LOWLY.includes(m.mission) && falling(m.flight))) return;
    this.queue = this.queue.filter((t) => t.lines.length && this.clock <= t.until && t.still());
    const talk = this.queue.find((t) => t.rank === ALARM) ?? this.queue[0];
    if (!talk) return;
    const next = talk.lines.shift()!, id = typeof next === 'function' ? next() : next, [from, length, text] = spoken(id);
    talk.until = this.clock + length + 6;
    this.on = { id, from: this.clock, talk };
    this.who = NAMES[id[0]]; this.text = id === 'h_clear' || id === 'h_cleared' || id === 'h_lineup' || id === 'h_other' ? join([text, this.wind]) : text; this.log.push({ at: this.clock, id });
    if (from !== null) this.play(from, length, id[0] === 'u');
  }

  /** Runway and wind, in writing only: they are not in the recording */
  private wind = '';

  private listen(m: Moment) {
    const b = m.flight.breeze, kt = Math.round(Math.hypot(b.x, b.z) * KNOTS);
    const { dir } = inbound(m.flight.pos, m.flight.vel, m.flight.attitude().heading), tail = b.z * dir < -1.5;
    const end = dir > 0 ? 12 : 30, [from, uz] = tail && Math.abs(b.z) > Math.abs(b.x) ? ['tailwind', 'orqadan'] : b.x * dir > 0 ? ['wind from the left', 'chapdan'] : ['wind from the right', "o'ngdan"];
    this.wind = kt > 1 ? `Runway ${end}, ${from}, ${kt} kt. [Yo'lak ${end}, shamol ${uz} ${kt} kt.]` : `Runway ${end}, wind calm. [Yo'lak ${end}, shamol yo'q.]`;
    if (m.taught) { this.teach(m.flight, m.elapsed); return; }
    if (m.mission === 'strike') this.gorge(m);
    else if (m.mission === 'duel') this.fight(m);
    else if (m.mission === 'race') this.rings(m);
    else if (m.mission === 'low') this.skim(m);
    else if (m.mission === 'escort' || m.mission === 'refuel') this.beside(m);
    else {
      if (m.mission === 'range') this.practice(m);
      this.tower(m);
    }
    if ((m.chapter ?? -1) >= 0) this.plot(m, m.chapter! + 1);
    const f = m.flight;
    // The jet's own alarm about the ground comes first. In the gorge everybody flies that low, and the calls matter.
    if (!LOWLY.includes(m.mission) && this.on && falling(f)) this.silence();
    this.again('stall', !falling(f) && this.held('stall', f.stalling && !f.onGround, 0.8), 14, ALARM, 1, () => ['h_stall']);
  }

  /**
   * What the story says during a flight: a line or two, and only into a silence. The calls of the flight itself, its alarms and
   * a jet that is falling, stalling or about to touch down come first; a line whose moment has passed is left out.
   */
  private plot({ flight: f, elapsed, meet, race, duel, strike, trial, low }: Moment, chapter: number) {
    const h = f.heightAboveGround, kt = f.indicated * KNOTS, up = () => !f.onGround;
    if (this.on || this.queue.length || this.clock < this.free || falling(f) || f.stalling || !up()) return;
    const calm = this.clock - this.quiet > 2.5, say = (key: string, when: boolean, says: Talk['lines'], still = up) => this.once(`plot-${key}`, when, CALL, 2, says, still);
    if (chapter === 1) say('dawn', h > 200 && f.gear < 0.02, ['b_dawn']);
    if (chapter === 11) say('tapping', h > 200 && f.gear < 0.02, ['h_tapping']);
    if (chapter === 3) say('cut', calm && low?.phase === 'fly' && elapsed > 28 && low.left > 20, ['h_cut', 'p_cut'], () => low!.phase === 'fly');
    if (chapter === 4) say('shadow', calm && meet?.phase === 'follow' && meet.along > 8, ['h_shadow', 'p_shadow'], () => meet!.phase === 'follow');
    if (chapter === 5) say('old', calm && meet?.phase === 'hold' && meet.good && meet.held > 5, ['t_old'], () => meet!.good);
    if (chapter === 6) say('warm', calm && race?.phase === 'run' && race.next >= 8, ['b_warm'], () => race!.phase === 'run');
    // In the middle of the fight with him, when nobody is shooting
    if (chapter === 7) say('name', calm && duel?.mark === 2 && this.seen.has('ace') && !duel.threat(f) && !duel.behind(f) && duel.foes.some((e) => e.ace && e.life > 0), ['q_name'], () => duel!.phase === 'fight');
    if (chapter === 9) {
      say('ridge', strike.phase === 'run' && f.pos.z > RUN.ridge - 4200 && f.pos.z < RUN.ridge - 2700, ['q_ridge'], () => strike.phase === 'run');
      say('calm', strike.phase === 'home' && this.seen.has('out'), ['q_calm']);
    }
    // The last landing: he talks the player down, by what the jet really does. Below that both hands are needed, and the words stop.
    if (chapter === 10 && trial === 'glide' && this.seen.has('final')) {
      const sink = Math.max(1, -f.vel.y), left = spare(f), fine = left > -300 && left < 2600 && !f.controls.brake && Math.abs(f.pos.x) < 60 + (f.pos.z - RUNWAY.aimZ) * 0.05;
      // The same limits as the hint on the screen (trial.ts), so that the two never disagree
      const advice: Line | null = kt < BEST - 35 ? 'q_slow' : fine && kt > BEST + 35 ? 'q_fast' : fine ? 'q_good' : null;
      this.once('plot-flare', h < 45 && h / sink < 5, ALARM, 1, ['q_flare'], up);
      if (advice && h > 150 && this.clock - this.quiet > 3) this.again('plot-glide', advice !== 'q_good' || this.clock - (this.last.get('plot-glide') ?? -99) > 24, 9, CHAT, 1, () => [advice], up);
    }
  }

  /** The instructor's words, each when it can be seen: the signs on the way in, then what the hands do */
  private teach(f: Flight, elapsed: number) {
    this.once('hi', elapsed > 1.2, CALL, 9, ['u_hi']);
    const h = f.heightAboveGround, down = f.touchdown;
    if (!f.onGround && !down) {
      // Seconds until the nose has to come up. What can no longer be finished before that is left out.
      const left = (h - ROUND) / Math.max(1, -f.vel.y), next = TAUGHT.find((l) => !this.seen.has(l));
      if (next && elapsed > 2 && !this.on && !this.queue.length && left > spoken(next)[1] + 11) this.once(next, true, CALL, 3, [next]);
      this.once('ready', left < 10.5 && left > 7, CALL, 1.5, ['u_ready']);
      this.once('flare', left < 1.6, ALARM, 2, ['u_flare']);
    }
    if (down && f.onGround) {
      this.once('down', true, CALL, 6, ['u_touch']);
      this.once('brake', f.controls.brake, CALL, 9, ['u_brake']);
      this.once('points', f.speed < 30, CALL, 20, ['u_points']);
    }
  }

  /** From the parking place to the runway */
  private taxi(f: Flight, way: Route, elapsed: number) {
    const rolling = () => way.active;
    this.seen.add('ask');
    this.once('start', elapsed > 1.5, CALL, 6, ['p_start', 'h_start'], () => way.active && !f.running);
    this.once('taxi', f.running, CALL, 12, ['p_taxi', 'h_taxi', 'p_go'], () => way.active && way.at < STOP - 60);
    const bend = bendAhead(way.at);
    this.again('easy', !!bend && bend.far < 45 && bend.far > 8 && f.speed > 11, 14, CALL, 2, () => ['h_easy', 'p_ok3'], rolling);
    this.again('strayed', this.held('strayed', Math.abs(way.off) > 15, 2), 18, CALL, 3, () => ['h_strayed', 'p_ok3'], () => way.active && Math.abs(way.off) > 8);
    this.once('short', way.at > STOP - 130, CALL, 12, ['p_short', 'h_lineup', 'p_clear'], () => f.onGround && f.speed < 40);
  }

  private tower({ flight: f, plane, mission, elapsed, way, trial = '', weather = '' }: Moment) {
    const c = f.controls, up = !f.onGround, ft = f.heightAboveGround * FEET, kt = f.indicated * KNOTS;
    const { dir, togo, side: across, lined } = inbound(f.pos, f.vel, f.attitude().heading);
    const welcome: Line = trial === 'cross' ? 'h_cross' : weather === 'fog' ? 'h_fog' : weather === 'night' ? 'h_night' : 'h_land';
    const home = Math.hypot(f.pos.x, f.pos.z), flying = () => !f.onGround;

    if (mission === 'takeoff') {
      if (way?.active) { this.taxi(f, way, elapsed); return; }
      const rolling = () => f.onGround && f.speed < 65;
      this.once('ask', elapsed > 1.5, CALL, 5, ['p_ask', 'h_clear', 'p_clear'], rolling);
      this.once('wait', this.held('wait', elapsed > 5 && f.onGround && f.speed < 3, 25), CALL, 5, ['h_wait', 'p_ok3'], rolling);
      this.once('air', up && ft > 60, CALL, 8, ['h_air', 'p_air'], flying);
      this.once('gear', up && ft > 900 && c.gearDown, CALL, 5, ['h_gear', 'p_ok3'], () => c.gearDown);
      this.once('folded', up && ft > 100 && f.gear < 0.02, CALL, 10, ['p_gear'], flying);
      this.once('climb', up && ft > 3000 && !c.gearDown, CALL, 12, ['h_climb', 'p_ok2'], flying);
      this.once('bye', up && ft > 3000 && this.held('up', up, 55), CALL, 15, ['h_bye', 'p_bye'], flying);
    }
    if (mission === 'landing' && trial === 'glide') {
      // Nobody hurries a pilot whose engine has stopped.
      this.once('final', elapsed > 1.2, CALL, 5, ['h_dead', 'p_dead'], flying);
      if (f.touchdown && f.onGround) this.once('down', f.speed < 40, CALL, 9, ['h_deadok', 'p_home']);
      return;
    }
    if (mission === 'landing') this.once('final', elapsed > 1.2, CALL, 5, ['p_land', welcome, 'p_ok2'], flying);
    if (mission === 'free') this.once('free', elapsed > 2, CALL, 5, ['p_free', 'h_free', 'p_ok2'], flying);

    // On the way in the tower talks the pilot down.
    // With the wheels still up it counts as coming only when it is low, slow and sinking towards the runway.
    const slope = Math.atan2(f.pos.y - GEAR_LENGTH, togo) * 180 / Math.PI, sinking = togo < 6000 && ft < 1500 && kt < 260 && f.vel.y < -1;
    const coming = up && lined && togo < 9000 && ft < 3500 && (mission === 'landing' || c.gearDown || sinking || this.seen.has('wheels')) && mission !== 'range' && !(mission === 'takeoff' && !this.seen.has('back'));
    // After a take-off it can come back only once it has been away.
    if (mission === 'takeoff' && (f.pos.z > 3100 || home > 5000)) this.seen.add('back');
    if (coming) {
      // The other end: everything starts again, and the tower says that it has noticed.
      if (dir !== this.end) { this.end = dir; for (const k of ['final', 'other', 'five', 'wheels', 'opened', 'three', 'cleared', 'one', 'waveoff']) this.seen.delete(k); }
      if (togo > 2500) this.seen.delete('waveoff');
      this.seen.delete('around'); this.seen.delete('down'); this.seen.delete('home');
      if (dir < 0) this.once('other', togo > 1500 && togo < 8200, CALL, 5, ['h_other', 'p_ok2'], flying);
      else this.once('final', togo > 6000 && togo < 8200 && c.gearDown, CALL, 3, ['p_land', welcome], flying);
      this.once('five', togo < 5100 && togo > 4000, CALL, 3, ['h_five'], flying);
      this.once('wheels', togo < 5700, CALL, 9, ['h_wheels', () => (f.gear > 0.98 ? 'p_wheels' : c.gearDown ? 'p_opening' : 'p_ok1')], flying);
      this.once('three', togo < 3050 && togo > 2400, CALL, 3, ['h_three'], flying);
      // Nobody is cleared to land without wheels, from far too high or much too fast.
      const fit = c.gearDown && slope < 5.5 && kt < plane.approach[1] + 40;
      this.once('cleared', togo < 2700 && togo > 500 && fit, CALL, 9, ['h_cleared', 'p_cleared'], () => !f.onGround && c.gearDown);
      this.once('one', togo < 1050 && togo > 600, CALL, 2, ['h_one'], flying);
      this.again('nowheels', !c.gearDown && togo < 2000 && ft < 900, 7, ALARM, 2, () => ['h_nowheels'], () => !c.gearDown);
      this.once('opened', this.seen.has('wheels') && c.gearDown && f.gear < 0.9 && f.gear > 0.05, CALL, 2, ['p_opening'], flying);
      this.once('waveoff', !fit && togo < 1100 && togo > 350 && ft < 900, ALARM, 2, ['h_waveoff', 'p_around'], flying);
      // One correction at a time, and time to carry it out
      const idle = !this.on && !this.queue.length;
      if (idle && togo > 700 && togo < 6500 && this.clock - this.quiet > 3) {
        const side = Math.abs(across) > 25 + togo * 0.03, turn = this.chats++ % 2;
        const say: Line = kt < plane.approach[0] - 3 ? 'h_slow' : slope < 2.2 ? (turn ? 'h_low1' : 'h_low2') : slope > 4 ? (turn ? 'h_high2' : 'h_high1') : kt > plane.approach[1] + 8 ? 'h_fast' : side ? (across > 0 ? 'h_left' : 'h_right') : 'h_good';
        // Praise once in a while, or as soon as a fault is put right
        const fine = say === 'h_good', right = this.fault; this.fault = !fine;
        // Praise does not run into a distance call that is about to come.
        const soon = [5100, 3050, 1050].some((call) => togo > call && togo < call + f.speed * 5);
        this.again('advice', !fine || !soon && (right || this.clock - (this.last.get('advice') ?? -9) > 18), 7, CHAT, 1, () => (fine ? [say] : [say, turn ? 'p_ok1' : 'p_ok3']), flying);
      }
    }
    const past = f.pos.z * this.end - RUNWAY.aimZ, missed = up && ft > 120 && past < -1900 && past > -6000 && (this.seen.has('cleared') || this.seen.has('waveoff')) && Math.abs(f.pos.x) < 1500;
    if (missed) { if (!this.seen.has('waveoff')) this.once('around', true, CALL, 5, ['h_around', 'p_around'], flying); for (const k of ['final', 'five', 'wheels', 'opened', 'three', 'cleared', 'one']) this.seen.delete(k); }

    const t = f.touchdown;
    if (t && f.onGround) {
      this.once('down', true, ALARM, 2, [t.sinkRate < 1.5 ? 'h_soft' : t.sinkRate < 3 ? 'h_down' : 'h_hard', 'p_ok1']);
      this.once('home', f.speed < 22, CALL, 12, ['h_home', 'p_home']);
    }
    if (!up || coming || mission === 'range') return;

    this.again('fast', c.gearDown && f.indicated > f.spec.gearSpeed * 0.88, 25, CALL, 3, () => ['h_over', 'p_ok3'], flying);
    this.once('fuel', this.held('fuel', f.lowFuel, 5), CALL, 15, ['h_fuel', 'p_fuel'], flying);
    this.again('far', home > 36_000, 60, CALL, 8, () => ['h_far', 'p_far'], flying);
    if (home > 15_000) this.away = true;
    if (this.away && home < 9000) { this.away = false; this.call(CALL, 8, ['h_back', 'p_ok2'], flying); }

    // Somebody asks after the pilot now and then.
    if (mission === 'landing' || (mission === 'takeoff' && !this.seen.has('bye')) || this.clock - this.quiet < this.pause || this.on || this.queue.length) return;
    this.pause = 45 + 15 * (this.chats % 3);
    const low = this.held('low', ft < 1000, 1) || ft < 700;
    this.call(CHAT, 3, ft > 25_000 ? ['h_askhigh', 'p_high'] : f.speed > 330 ? ['h_askfast', 'p_fast'] : low ? ['h_asklow', 'p_low'] : ([['h_ask1', 'p_fine1'], ['h_ask3', 'p_ok2'], ['h_ask2', 'p_fine2']] as Line[][])[this.chats % 3], flying);
    this.chats++;
  }

  private practice({ range, elapsed }: Moment) {
    this.once('range', elapsed > 1, CALL, 4, ['h_range', 'p_range']);
    if (range.burst > this.bursts) { this.bursts = range.burst; this.again('pop', !this.on, 6, CHAT, 1, () => [(['h_pop1', 'h_pop2', 'h_pop3'] as const)[range.burst % 3]]); }
    this.once('ten', range.left < 10.6, ALARM, 1, ['h_ten']);
    this.once('end', range.left === 0, ALARM, 3, ['h_rangeend']);
  }

  /** The story of the air fight. Every line waits for what it speaks of. */
  private fight({ flight: f, duel: d, elapsed }: Moment) {
    if (!d) return;
    const act = d.mark, foes = d.alive.length > 0, on = (n: number) => () => d.mark === n && d.phase === 'fight', mate = () => d.mate.life > 0, live = () => d.phase === 'fight';
    if (act === 0) {
      this.once('mayday', elapsed > 0.6 && foes, CALL, 6, ['c_help', 'h_mayday', 'b_wing', 'p_mayday'], () => live() && !d.told.awake && foes);
      this.once('turned', d.told.awake, ALARM, 3, ['b_turned', 'p_duel'], () => foes && live());
    }
    if (act === 1) {
      this.once('twomore', foes, CALL, 5, ['h_twomore'], on(1));
      this.once('help', d.role === 'chased', ALARM, 6, ['b_help', 'p_help'], () => d.role === 'chased');
      this.once('hurry', d.role === 'chased' && d.peril > 0.55, ALARM, 6, ['b_hurry'], () => d.role === 'chased');
      this.once('saved', d.told.saved, ALARM, 12, ['b_saved'], mate);
    }
    this.once('down', d.role === 'out' && act === 1 && !mate(), ALARM, 8, ['b_down', 'h_chute'], live);
    if (act === 2) {
      this.once('ace', foes, CALL, 6, ['h_ace', 'p_ace', 'q_hello'], () => on(2)() && foes);
      this.once('shot', d.plane.shotAt, ALARM, 6, ['c_shot'], () => live() && d.plane.health < 1);
      this.once('burning', d.plane.health < 0.5, ALARM, 6, ['c_fire'], live);
      this.once('luck', d.told.luck, ALARM, 4, ['q_luck'], () => foes && live());
      this.once('mine', d.told.mine && d.foes.some((e) => !e.ace && e.life <= 0), ALARM, 5, ['b_mine'], () => mate() && foes);
    }
    if (d.phase === 'fight' && !foes && act === 2) this.once('won', true, ALARM, 12, ['q_end', 'c_thanks', 'h_hero', 'p_hero']);
    if (d.downed > this.bursts) {
      this.bursts = d.downed; const ace = d.foes.some((e) => e.ace && e.life <= 0);
      if (d.phase === 'fight' && !ace && !d.told.mine) this.call(ALARM, 2.5, [mate() && d.downed % 2 ? 'b_hit' : (['h_splash', 'h_pop1', 'h_pop2'] as const)[d.downed % 3]]);
    }
    const alarm = !!d.threat(f);
    this.again('missile', this.held('threat', (d.threat(f)?.far ?? Infinity) < 2000, 0.05), 5, ALARM, 1.5, () => [(['h_missile1', 'h_missile2'] as const)[this.missiles++ % 2]], () => !!d.threat(f));
    this.again('behind', this.held('behind', !!d.behind(f) && !alarm, 0.6), 14, ALARM, 1.5, () => ['h_behind'], () => !!d.behind(f));
    this.again('spike', this.held('spike', d.spiked && !alarm && !d.behind(f), 0.8), 18, CALL, 1.5, () => ['h_spike'], () => d.spiked);
    this.again('flare', d.decoys.left < this.flares && this.flares < Infinity, 6, ALARM, 1.5, () => ['p_flare']);
    this.flares = d.decoys.left;
    const fired = d.missiles.find((m) => m.own && m.lit && m.age < 0.7);
    this.again('fired', !!fired, 9, CHAT, 1, () => [fired!.kind === 'radar' ? 'p_radar' : 'p_heat']);
    if (d.phase === 'lost') this.over(d.why === 'plane' ? 'c_lost' : 'h_lost');
  }

  private skim({ low: l, elapsed }: Moment) {
    if (!l) return;
    this.once('in', elapsed > 0.8, CALL, 5, ['h_lowfly', 'p_ok2']);
    this.once('end', l.phase === 'done', ALARM, 6, ['h_lowend']);
  }

  /** Something for after the flight, once everything else has been said */
  tell(id: Line) { this.call(CALL, 14, [id]); }

  private rings({ race: r, elapsed }: Moment) {
    if (!r) return;
    this.once('in', elapsed > 0.5, CALL, 4, ['h_race']);
    this.once('end', r.phase === 'done', CALL, 6, [r.best && r.time < r.best.time ? 'h_racebest' : 'h_raceend']);
  }

  /** The airliner itself is silent: that is why somebody has to fly there. The tanker talks for itself. */
  private beside({ meet: m, elapsed, chapter }: Moment) {
    if (!m) return;
    if (m.kind === 'escort') {
      // In the second season it is known who sits in there.
      this.once('in', elapsed > 0.8, CALL, 5, [chapter === 14 ? 'h_swallow' : 'h_ghost', 'p_ghost']);
      this.once('near', m.phase === 'hold', CALL, 6, ['p_ghostnear', 'h_ghosthold'], () => m.phase === 'hold');
      this.once('rock', m.phase === 'rock', CALL, 6, ['h_ghostrock'], () => m.phase === 'rock');
      this.once('back', m.phase === 'follow', CALL, 6, ['p_ghostback']);
      this.once('home', m.phase === 'done', CALL, 8, ['h_ghosthome']);
      return;
    }
    this.once('in', elapsed > 0.8, CALL, 5, ['t_hi', 'p_tank']);
    this.once('slow', m.phase !== 'done' && m.fast && m.far < 220, CALL, 2, ['t_slow'], () => m.fast);
    this.once('on', m.good && m.phase === 'hold', CALL, 3, ['t_on'], () => m.good);
    this.again('off', m.slips > this.chats, 8, CALL, 3, () => { this.chats = m.slips; return ['t_off']; }, () => !m.good && m.phase === 'hold');
    this.once('full', m.phase === 'follow', CALL, 6, ['t_full', 'p_thanks']);
  }

  private gorge({ flight: f, strike: s, elapsed }: Moment) {
    const z = f.pos.z, first = CROSSINGS[0].z, second = CROSSINGS[CROSSINGS.length - 1].z, run = () => s.phase === 'run', attack = () => s.phase === 'attack';
    if (s.phase === 'run') {
      this.once('in', elapsed > 0.5, CALL, 4, ['h_gorge', 'b_in'], run);
      this.once('bridge1', z > first - 1300, CALL, 6, ['b_bridge1', 'p_bridge'], () => f.pos.z < first);
      this.once('low', z > first + 250, CALL, 4, ['b_low', 'p_lead'], run);
      this.once('bridge2', z > second - 1500, CALL, 4, ['b_bridge2', 'p_ok1'], () => f.pos.z < second);
      this.once('ridge', z > RUN.ridge - 1900, CALL, 5, ['b_ridge', 'p_ready'], run);
      this.once('hurry', s.left < 30, CALL, 4, ['h_hurry', 'p_ok3'], run);
      const turn = this.chats;
      this.again('seen', this.held('seen', s.visible, 0.4), 5, ALARM, 1, () => { this.chats++; return [turn % 2 ? 'h_seen2' : 'h_seen1']; }, () => s.visible);
    }
    const own = s.bombs.some((b) => b.own);
    if (s.phase === 'attack') {
      this.once('target', !s.lead.dropped && !s.open, CALL, 2, ['p_target'], attack);
      this.once('first', s.lead.dropped && !s.open, CALL, 1.5, ['b_first'], attack);
      this.once('open', s.open && !own, ALARM, 1.5, ['b_open'], attack);
      // The mark lies close to the target, not just within reach
      this.once('drop', s.ready(f) && s.spot.distanceTo(s.target) < 90 && !own, ALARM, 1.2, ['h_drop'], () => s.ready(f) && !s.bombs.some((b) => b.own));
    }
    this.once('gone', own, ALARM, 1.5, ['p_drop']);
    if (s.phase === 'home') {
      this.once('hit', true, ALARM, 3, ['h_hit', 'p_climb']);
      const threat = s.missiles.some((x) => !x.after);
      if (threat) this.seen.delete('escape');
      this.again('missile', this.held('threat', (s.threat(f)?.far ?? Infinity) < 2000, 0.05), 4.5, ALARM, 1.5, () => [(['h_missile1', 'b_missile', 'h_missile2'] as const)[this.missiles++ % 3]], () => s.missiles.some((x) => !x.after));
      this.again('flare', s.flaresLeft < this.flares, 6, ALARM, 1.5, () => ['p_flare']);
      this.once('escape', this.missiles > 0 && this.held('clear', !threat, 3.2), CALL, 3, ['p_escape']);
      this.once('out', z > RUN.wall + 1500 && !s.missiles.length, CALL, 12, ['b_home', 'h_out'], () => !s.missiles.some((x) => !x.after));
    }
    this.flares = s.flaresLeft;
    this.once('done', s.phase === 'done', CALL, 14, ['p_done', 'h_done']);
    if (s.phase === 'lost') this.over(s.why === 'hit' ? 'h_lost' : s.why === 'seen' ? 'h_lostseen' : s.why === 'late' ? 'h_lostlate' : 'h_lostmiss');
  }

  /** The flight is over: nothing else matters any more. */
  over(id: Line) { if (this.seen.has('over')) return; this.seen.add('over'); this.silence(); this.free = this.clock + 1.2; this.call(ALARM, 6, [id]); }
}
