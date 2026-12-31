import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Radio, type Line } from '../src/radio';
import lines from '../src/radio-lines.json';
import { Flight, clamp, scoreLanding } from '../src/sim/flight';
import { Duel } from '../src/sim/duel';
import { RUN, floor, middle } from '../src/sim/gorge';
import { Range } from '../src/sim/range';
import { Strike } from '../src/sim/strike';
import { Low } from '../src/sim/low';
import { glidePilot } from '../src/sim/trial';
import { RUNWAY, groundHeight, inbound, setGorge, setRelief } from '../src/sim/terrain-height';
import { hint, type Mission } from '../src/ui/coach';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
afterEach(() => setGorge(null));

/** Steers towards a point as a careful player would: bank first, then pull. */
function steer(f: Flight, to: Vector3) {
  const back = new Quaternion().copy(f.quat).invert(), way = f.vel.clone().normalize();
  const turn = to.clone().sub(f.pos).normalize().sub(way).multiplyScalar(f.speed * 0.9).add(new Vector3(0, 9.81, 0));
  const b = turn.applyQuaternion(back), bank = Math.atan2(b.x, Math.max(b.y, 0.5));
  f.controls.roll = clamp(bank * 1.6, -0.8, 0.8);
  f.controls.pitch = clamp((b.y - 9.81 * Math.max(0, new Vector3(0, 1, 0).applyQuaternion(back).y)) / 70, -0.5, 1);
}

function talk(mission: Mission, id: PlaneId, seconds: number, begin: (f: Flight, s: Strike, r: Range) => void, fly: (f: Flight, t: number, s: Strike) => void, chapter = -1) {
  const f = new Flight(), s = new Strike(), r = new Range(groundHeight), plane = PLANES[id];
  f.spec = plane.flight;
  let busy = 0, clash = 0, t = 0;
  const radio = new Radio((_, length) => { if (t < busy - 0.05) clash++; busy = t + length; }, () => { busy = t; });
  begin(f, s, r); radio.start();
  for (; t < seconds && !f.crash; t += 1 / 30) {
    fly(f, t, s); f.update(1 / 30);
    if (mission === 'strike') s.update(1 / 30, f, () => {});
    if (mission === 'range') r.update(1 / 30, f, false, () => {}, () => {});
    radio.update(1 / 30, { flight: f, plane, mission, elapsed: t, range: r, strike: s, chapter });
    if (s.phase === 'done' || s.phase === 'lost' || (f.touchdown && f.speed < 1)) break;
  }
  for (let i = 0; i < 900; i++) { t += 1 / 30; radio.update(1 / 30, null); }
  const said = radio.log.map((l) => l.id);
  if (process.env.TALK) writeFileSync(`${process.env.TALK}/${mission}.txt`, `${f.crash ?? s.phase} ${t}\n` + radio.log.map((l) => `${l.at.toFixed(1)} ${l.id} ${lines[l.id][2]}`).join('\n') + '\n');
  return { said, clash, f, s };
}
const inOrder = (said: Line[], want: Line[]) => { let i = -1; for (const id of want) { const at = said.indexOf(id, i + 1); expect(at, `${id} after ${want.slice(0, want.indexOf(id)).join(', ')} in ${said.join(' ')}`).toBeGreaterThan(i); i = at; } };

describe('radio', () => {
  it('has a recording and words for every line', () => {
    expect(existsSync('public/radio.mp3')).toBe(true);
    let end = 0;
    for (const [from, length, text] of Object.values(lines) as [number | null, number, string][]) {
      if (from === null) { expect(length).toBeGreaterThan(1.5); continue; }
      expect(from).toBeGreaterThanOrEqual(end); expect(text.length).toBeGreaterThan(3); end = from + length; }
  });

  it('clears the jet for take-off, answers it, and says goodbye', () => {
    const { said, clash, f } = talk('takeoff', 'f35', 200, (f) => f.startOnRunway(), (f, t) => {
      f.controls.brake = t < 11; f.controls.throttle = t < 11 ? 0.2 : 1;
      const { pitch } = f.attitude();
      f.controls.pitch = f.speed > 78 ? clamp((0.2 - pitch) * 4, -0.5, 0.6) : 0;
      if (f.heightAboveGround > 200) { f.controls.gearDown = false; f.controls.flaps = 0; f.controls.throttle = 0.6; }
    }, 0);
    expect(f.crash).toBeNull(); expect(clash).toBe(0);
    inOrder(said, ['p_ask', 'h_clear', 'p_clear', 'h_air', 'p_air', 'p_gear', 'b_dawn', 'h_climb', 'h_bye', 'p_bye']);
    // After that it checks on the pilot now and then, not all the time.
    expect(said.filter((id) => id.startsWith('h_ask')).length).toBeGreaterThan(0);
    expect(said.length).toBeLessThan(26);
  });

  it('talks the jet down to the runway', () => {
    const { said, clash } = talk('landing', 'f16', 140, (f) => f.startOnFinal(), (f) => {
      const togo = f.pos.z - RUNWAY.aimZ, path = Math.max(togo, 0) * 0.0524 + 2;
      const c = f.controls;
      if (f.onGround) { c.throttle = 0; c.brake = true; c.pitch = 0; c.roll = 0; return; }
      steer(f, new Vector3(0, Math.max(togo - 700, 0) * 0.0524 + 3, f.pos.z - 700));
      if (f.pos.y < 25) c.pitch = clamp((-1.2 - f.vel.y) * 0.25, -0.2, 0.7);
      c.throttle = clamp(0.45 + (78 - f.speed) * 0.05 + (path - f.pos.y) * 0.002, 0.05, 1);
    });
    expect(clash).toBe(0);
    inOrder(said, ['p_land', 'h_land', 'h_wheels', 'p_wheels', 'h_five', 'h_three', 'h_cleared', 'p_cleared', 'h_one', 'p_ok1', 'h_home', 'p_home']);
    expect(said).not.toContain('h_around');
  });

  it('talks the jet down from the far end too, with that end\'s name and wind', () => {
    let words = '';
    const { said, clash, f } = talk('landing', 'f35', 170, (f) => { f.setWind(4, 0.6); f.startOnFinal(); f.pos.set(-60, f.pos.y, -f.pos.z); f.vel.z *= -1; f.vel.x = 0; f.quat.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)); }, (f) => {
      const togo = -f.pos.z - RUNWAY.aimZ, path = Math.max(togo, 0) * 0.0524 + 2, c = f.controls;
      words ||= hint(f, PLANES.f35, 'landing', 20);
      if (f.onGround) { c.throttle = 0; c.brake = true; c.pitch = 0; c.roll = 0; return; }
      steer(f, new Vector3(0, Math.max(togo - 700, 0) * 0.0524 + 3, f.pos.z + 700));
      if (f.pos.y < 25) c.pitch = clamp((-1.2 - f.vel.y) * 0.25, -0.2, 0.7);
      c.throttle = clamp(0.45 + (78 - f.indicated) * 0.05 + (path - f.pos.y) * 0.002, 0.05, 1);
    });
    expect(clash).toBe(0); expect(f.crash).toBeNull(); expect(f.touchdown!.south).toBe(true); expect(scoreLanding({ ...f.touchdown!, z: -RUNWAY.aimZ }).zone).toBe(25);
    inOrder(said, ['h_other', 'p_ok2', 'h_five', 'h_three', 'h_cleared', 'p_cleared', 'h_home']);
    expect(said).not.toContain('h_land'); expect(words).not.toMatch(/Orqaga|orqaga|Qayta/);
  });

  it('does not take a jet that flies back beside the runway for one that lands from the far end', () => {
    const f = new Flight(); f.startInAir(300, 100, 0.5);
    for (const z of [-7000, -4000, -2000]) { f.pos.set(-1500, 300, z); f.vel.set(0, 0, 100); expect(inbound(f.pos, f.vel, Math.PI).lined).toBe(false); }
    f.pos.set(-200, 300, -6000); expect(inbound(f.pos, f.vel, Math.PI).lined).toBe(true);
    f.pos.x = 0; expect(inbound(f.pos, f.vel, Math.PI / 2).dir).toBe(1);
  });

  it('leads the jet through the gorge, over the target and out', () => {
    let flared = -9;
    const { said, clash, s } = talk('strike', 'f18', 170, (f, s) => s.start(f), (f, t, s) => {
      const z = f.pos.z + 900, to = new Vector3(middle(z), floor(z) + 160, z), own = s.bombs.some((b) => b.own);
      if (s.phase === 'attack') to.copy(s.target).setY(s.target.y + 60);
      if (s.phase === 'home' || own) to.set(middle(z), f.pos.z < RUN.wall ? f.pos.y + 700 : floor(RUN.wall) + 300, z);
      steer(f, to);
      if (s.ready(f) && !own && s.spot.distanceTo(s.target) < 90) s.drop(f);
      const m = s.threat(f);
      if (m && m.far < 900 && t - flared > 1.2) { flared = t; s.flare(f); }
    }, 8);
    expect(s.phase).toBe('done'); expect(clash).toBe(0);
    inOrder(said, ['h_gorge', 'b_in', 'b_bridge1', 'b_low', 'p_lead', 'b_bridge2', 'q_ridge', 'b_ridge', 'p_drop', 'h_hit', 'h_out', 'q_calm', 'p_done', 'h_done']);
  });

  it('tells the story of the air fight, with the partner saved or lost', () => {
    for (const saved of [true, false]) {
      const f = new Flight(), d = new Duel(groundHeight, () => 0.5), radio = new Radio(() => {}, () => {}), s = new Strike(), r = new Range(groundHeight);
      f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun); radio.start();
      let since = 0, act = 0;
      for (let t = 0; t < 400 && d.phase === 'fight'; t += 1 / 30) {
        steer(f, f.pos.clone().add(f.vel).setY(2600)); f.fuel = 4000; f.controls.throttle = 1; f.update(1 / 30);
        // Every act is given some time, then its jets are taken out of the sky.
        if (d.mark !== act) { act = d.mark; since = 0; } since += 1 / 30;
        if (since > (act === 1 && !saved ? 110 : 45)) for (const e of d.alive) { e.life = 0; d.downed++; }
        d.missiles.length = 0; d.health = 1; d.update(1 / 30, f, false, () => {}, () => {}); d.missiles.length = 0;
        radio.update(1 / 30, { flight: f, plane: PLANES.f35, mission: 'duel', elapsed: t, range: r, strike: s, duel: d, chapter: saved ? 6 : -1 });
      }
      for (let i = 0; i < 900; i++) radio.update(1 / 30, null);
      const said = radio.log.map((l) => l.id);
      expect(d.phase).toBe('done');
      inOrder(said, ['c_help', 'h_mayday', 'b_turned', 'h_twomore', 'b_help', ...(saved ? ['b_saved'] as const : ['b_down', 'h_chute'] as const), 'h_ace', 'q_hello', 'q_end', 'c_thanks', 'h_hero']);
      expect(said.includes('q_name')).toBe(saved);
      expect(said.some((id) => id === 'p_flare' || id === (saved ? 'b_down' : 'b_saved'))).toBe(false);
    }
  });

  it('goes quiet after a crash, but for one call', () => {
    const radio = new Radio(); radio.start();
    radio.over('h_lost'); radio.over('h_lost');
    for (let i = 0; i < 600; i++) radio.update(1 / 30, null);
    expect(radio.log.map((l) => l.id)).toEqual(['h_lost']);
  });
});

describe('radio in the new flights', () => {
  const run = (begin: (f: Flight) => void, more: object, seconds: number, fly: (f: Flight) => void = () => {}, mission: Mission = 'landing', step: (f: Flight) => void = () => {}) => {
    const f = new Flight(), r = new Range(groundHeight), s = new Strike(), radio = new Radio(); f.spec = PLANES.f35.flight; begin(f); radio.start();
    for (let t = 0; t < seconds && !f.crash; t += 1 / 30) { fly(f); f.update(1 / 30); step(f); radio.update(1 / 30, { flight: f, plane: PLANES.f35, mission, elapsed: t, range: r, strike: s, ...more }); }
    return { said: radio.log.map((l) => l.id), f };
  };
  it('says what is hard about the landing', () => {
    for (const [more, want] of [[{ trial: 'cross' }, 'h_cross'], [{ weather: 'fog' }, 'h_fog'], [{ weather: 'night' }, 'h_night'], [{ trial: 'glide' }, 'h_dead']] as [object, Line][]) expect(run((f) => f.startOnFinal(), more, 12).said).toContain(want);
  });
  it('leaves a gliding jet alone, and is glad when it is down', () => {
    const { said, f } = run((f) => f.startGliding(), { trial: 'glide' }, 220, (f) => glidePilot(f, 1 / 30));
    expect(f.crash).toBeNull(); expect(said).toEqual(['h_dead', 'p_dead', 'h_deadok', 'p_home']);
  });
  it('opens and closes the low flight', () => {
    const l = new Low();
    const { said } = run((f) => l.start(f), { low: l }, 97, (f) => { f.controls.pitch = clamp((groundHeight(f.pos.x + f.vel.x * 5, f.pos.z + f.vel.z * 5) + 260 - f.pos.y - f.vel.y * 3) * 0.004, -0.4, 0.8); f.controls.roll = -f.attitude().bank; }, 'low', (f) => l.update(1 / 30, f, () => {}));
    expect(said).toContain('h_lowfly'); expect(said).toContain('h_lowend');
  });
  it('tells the story in a chapter, and nowhere else', () => {
    const level = (f: Flight) => { f.startInAir(1200, 200, 0.7); }, hold = (f: Flight) => { f.controls.pitch = clamp(-f.vel.y * 0.01, -0.3, 0.3); f.controls.roll = -f.attitude().bank; };
    const cases: [number, Mission, object, Line[]][] = [
      [4, 'escort', { meet: { kind: 'escort', phase: 'follow', along: 12 } }, ['p_ghostback', 'h_shadow', 'p_shadow']],
      [5, 'refuel', { meet: { kind: 'refuel', phase: 'hold', good: true, held: 9, slips: 0, far: 30 } }, ['t_on', 't_old']],
      [6, 'race', { race: { phase: 'run', next: 9 } }, ['h_race', 'b_warm']],
      [3, 'low', { low: { phase: 'fly', left: 50 } }, ['h_lowfly', 'h_cut', 'p_cut']],
    ];
    for (const [n, mission, more, want] of cases) {
      const said = run(level, { ...more, chapter: n - 1 }, 45, hold, mission).said, without = run(level, more, 45, hold, mission).said;
      inOrder(said, want); expect(without).not.toContain(want[want.length - 1]);
      expect(said.filter((id) => id === want[want.length - 1]).length).toBe(1);
    }
  });
  it('has the old Lochin talk the jet down, without a word in the way of the touchdown', () => {
    for (const lazy of [0, 1]) {
      let down = 0, t = 0; const at: [number, Line][] = []; let n = 0;
      const f = new Flight(), radio = new Radio(); f.spec = PLANES.f18.flight; f.startGliding(); radio.start();
      for (; t < 220 && !f.crash && !(f.touchdown && f.speed < 1); t += 1 / 30) {
        glidePilot(f, 1 / 30); if (lazy && t > 14 && t < 24) f.controls.pitch = 0.12;
        f.update(1 / 30); radio.update(1 / 30, { flight: f, plane: PLANES.f18, mission: 'landing', elapsed: t, range: new Range(groundHeight), strike: new Strike(), trial: 'glide', chapter: 9 });
        if (f.touchdown) down ||= t;
        if (radio.log.length > n) at.push([t, radio.log[n++].id]);
      }
      if (process.env.TALK) writeFileSync(`${process.env.TALK}/glide${lazy}.txt`, `${f.crash} ${down}\n` + at.map(([s, id]) => `${s.toFixed(1)} ${id}`).join('\n'));
      expect(f.crash).toBeNull(); inOrder(at.map((a) => a[1]), ['h_dead', 'q_good', 'q_flare', 'h_deadok']);
      expect(at.filter(([, id]) => id[0] === 'q').length).toBeLessThan(9);
      if (lazy) expect(at.map((a) => a[1])).toContain('q_slow');
      for (const [s, id] of at) if (s < down && s > down - 8) expect(id).toBe('q_flare');
    }
  });
});
