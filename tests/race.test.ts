import { appendFileSync, readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Flight, clamp } from '../src/sim/flight';
import { CROSSINGS } from '../src/sim/gorge';
import { MEET, Meet, type Kind } from '../src/sim/meet';
import { RACE, Race, type Best } from '../src/sim/race';
import { groundHeight, setGorge, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
afterEach(() => setGorge(null));
const say = (...a: unknown[]) => { if (process.env.TALK) appendFileSync(process.env.TALK, a.join(' ') + '\n'); };

function steer(f: Flight, to: Vector3) {
  const back = new Quaternion().copy(f.quat).invert(), way = f.vel.clone().normalize();
  const turn = to.clone().sub(f.pos).normalize().sub(way).multiplyScalar(f.speed * 0.9).add(new Vector3(0, 9.81, 0));
  const b = turn.applyQuaternion(back), bank = Math.atan2(b.x, Math.max(b.y, 0.5));
  f.controls.roll = clamp(bank * 1.6, -0.8, 0.8);
  f.controls.pitch = clamp((b.y - 9.81 * Math.max(0, new Vector3(0, 1, 0).applyQuaternion(back).y)) / 45, -0.5, 1);
}

function race(dt: number, throttle: number, best: Best | null = null, skip = -1) {
  const f = new Flight(), r = new Race(), said: string[] = []; f.spec = PLANES.f35.flight; r.start(f, best); let ghosts = 0;
  for (let t = 0; t < 160 && !f.crash && r.phase !== 'done'; t += dt) {
    // Eyes on the line from ring to ring, a little ahead
    const z = f.pos.z + 410, u = clamp((z - RACE.from) / (RACE.to - RACE.from) * (RACE.rings - 1), 0, RACE.rings - 1.001), i = Math.floor(u), to = r.rings[i].at.clone().lerp(r.rings[i + 1].at, u - i).setZ(z);
    if (r.next === skip) to.y += 110;
    f.controls.throttle = f.speed > throttle ? 0.3 : 1; steer(f, to); f.update(dt); r.update(dt, f, (w) => said.push(w)); if (r.ghost.on) ghosts += dt;
  }
  say('race', dt, throttle, f.crash, r.phase, r.next, 'missed', r.missed, r.time.toFixed(2), 'bytes', JSON.stringify(r.kept).length);
  return { f, r, said, ghosts };
}

describe('the race through the gorge', () => {
  it('has rings that a careful pilot flies through, all of them, in the same time at any frame rate', () => {
    const a = race(1 / 60, 250), b = race(1 / 20, 250);
    for (const { f, r } of [a, b]) { expect(f.crash).toBeNull(); expect(r.phase).toBe('done'); expect(r.missed).toBe(0); expect(r.at.length).toBe(RACE.rings); }
    expect(Math.abs(a.r.time - b.r.time)).toBeLessThan(1);
  });
  it('begins with the nose at the first ring: with the hands off the jet flies through it', () => {
    const f = new Flight(), r = new Race(), said: string[] = []; f.spec = PLANES.f35.flight; r.start(f, null);
    for (let t = 0; t < 4; t += 1 / 30) { f.update(1 / 30); r.update(1 / 30, f, (w) => said.push(w)); }
    expect(said).toEqual(['through']); expect(f.crash).toBeNull();
  });
  it('sets no ring near a bridge or in the rock', () => {
    const { r } = race(1 / 30, 250);
    for (const g of r.rings) { expect(Math.min(...CROSSINGS.map((c) => Math.abs(c.z - g.at.z)))).toBeGreaterThan(150); expect(g.at.y - groundHeight(g.at.x, g.at.z)).toBeGreaterThan(g.wide + 8);
      for (const s of [-1, 1]) expect(g.at.y - groundHeight(g.at.x + s * g.wide, g.at.z)).toBeGreaterThan(5); }
  });
  it('costs three seconds to miss a ring, and shows the best flight with the difference to it', () => {
    const first = race(1 / 30, 250), kept = JSON.parse(JSON.stringify(first.r.kept)) as Best;
    const again = race(1 / 30, 250, kept);
    expect(Math.abs(again.r.gap!)).toBeLessThan(0.05); expect(again.ghosts).toBeGreaterThan(40);
    expect(again.r.ghost.pos.distanceTo(again.f.pos)).toBeLessThan(60);
    const late = new Race(), jet = new Flight(); late.start(jet, null); expect(late.hint(false)).not.toMatch(/Faster/);
    late.phase = 'run'; late.next = 2; late.rings[1].state = 2; jet.vel.setLength(230); late.since = 2; late.update(1 / 60, jet, () => {}); expect(late.hint(false)).toMatch(/^Too fast: slow down before the turn/);
    jet.vel.setLength(160); late.update(1 / 60, jet, () => {}); expect(late.hint(false)).not.toMatch(/Too fast/);
    jet.pos.copy(late.rings[2].at).add(new Vector3(0, 0, -600)); jet.vel.setLength(150); late.since = 9; late.update(1 / 60, jet, () => {}); expect(late.hint(false)).toMatch(/^Too slow: add throttle/);
    late.next = 8; jet.pos.copy(late.rings[7].at); jet.vel.setLength(190); late.update(1 / 60, jet, () => {}); expect(late.hint(false)).toMatch(/^Climb ahead: add throttle/);
    const miss = race(1 / 30, 250, kept, 4);
    expect(miss.said[4]).toBe('missed'); expect(miss.r.time - first.r.time).toBeGreaterThan(2.5);
  });
});

/** Flies to the place, then lets go of the stick */
function meet(kind: Kind, dt: number, how: 'good' | 'idle' = 'good') {
  const f = new Flight(), m = new Meet(), said: string[] = []; f.spec = PLANES.f35.flight; m.start(f, kind); const spot = new Vector3();
  for (let t = 0; t < 400 && !f.crash && m.phase !== 'done' && m.phase !== 'lost'; t += dt) {
    m.spot(spot); const c = f.controls, near = f.pos.distanceTo(spot);
    if (how === 'idle') { c.pitch = c.roll = 0; c.throttle = 0.6; }
    else if (m.phase === 'rock') { c.pitch = 0; c.roll = clamp((Math.floor(m.time / 1.5) % 2 ? 0.6 : -0.6) - f.attitude().bank, -0.7, 0.7); }
    else if (m.phase === 'follow') { c.pitch = c.roll = 0; c.throttle = kind === 'refuel' ? 0 : 0.6; if (kind === 'refuel') c.pitch = -0.4; else { const { bank } = f.attitude(); if (Math.abs(bank) > 0.15) c.roll = clamp(-bank, -0.6, 0.6); } }
    else {
      const ahead = spot.clone().sub(f.pos).dot(m.big.vel.clone().normalize());
      c.throttle = clamp(0.5 + (m.big.vel.length() + clamp(ahead / 12, -30, 80) - f.speed) / 40, 0, 1);
      if (near > (kind === 'escort' ? 250 : 90)) { steer(f, spot.addScaledVector(m.big.vel, near / 260)); } else c.pitch = c.roll = 0;
    }
    f.update(dt); m.update(dt, f, (w) => said.push(w));
    expect(Number.isFinite(f.pos.x + f.quat.w + m.big.pos.y)).toBe(true);
  }
  say(kind, how, dt, f.crash, m.phase, m.why, 't', m.time.toFixed(0), 'held', m.held.toFixed(1), 'slips', m.slips, 'near', m.nearest.toFixed(0), JSON.stringify(m.score()), 'fuel', f.fuel.toFixed(0), said.join(' '));
  return { f, m, said };
}

describe('beside a big aircraft', () => {
  it('leads the silent airliner home', () => {
    for (const dt of [1 / 60, 1 / 15]) { const { m, said } = meet('escort', dt); expect(m.phase).toBe('done'); expect(said).toContain('rocked'); expect(m.score().total).toBeGreaterThan(60); expect(m.time).toBeLessThan(MEET.escort.seconds); }
  });
  it('takes fuel from the tanker', () => {
    for (const dt of [1 / 60, 1 / 15]) { const { f, m } = meet('refuel', dt); expect(m.phase).toBe('done'); expect(f.fuel).toBeGreaterThan(3000); expect(m.score().total).toBeGreaterThan(60); }
  });
  it('is lost by touching it, and by never coming', () => {
    const g = new Flight(), n = new Meet(); g.spec = PLANES.f35.flight; n.start(g, 'refuel'); g.pos.copy(n.big.pos).add(new Vector3(12, -1, 0)); n.update(1 / 30, g, () => {}); expect([n.phase, n.why]).toEqual(['lost', 'touch']);
    const { m, f } = meet('escort', 1 / 30, 'idle'); expect(m.phase === 'lost' ? m.why : f.crash).toBeTruthy();
  });
});
