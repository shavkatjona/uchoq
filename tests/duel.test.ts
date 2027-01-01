import { appendFileSync, readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { DUEL, Duel, FOES, type Event } from '../src/sim/duel';
import { grade } from '../src/sim/grade';
import { Flares } from '../src/sim/flares';
import { Flight, clamp } from '../src/sim/flight';
import { groundHeight, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));

/** The same dice every time */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function steer(f: Flight, to: Vector3) {
  const back = new Quaternion().copy(f.quat).invert(), way = f.vel.clone().normalize();
  const turn = to.clone().sub(f.pos).normalize().sub(way).multiplyScalar(f.speed * 0.9).add(new Vector3(0, 9.81, 0));
  const b = turn.applyQuaternion(back), bank = Math.atan2(b.x, Math.max(b.y, 0.5));
  f.controls.roll = clamp(bank * 1.6, -0.8, 0.8);
  f.controls.pitch = clamp((b.y - 9.81 * Math.max(0, new Vector3(0, 1, 0).applyQuaternion(back).y)) / 45, -0.5, 1);
}

interface How { missiles?: boolean; gun?: boolean; flares?: boolean; idle?: boolean; dt?: number; from?: number }
function fight(seed: number, { missiles = true, gun = true, flares = true, idle = false, dt = 1 / 30, from = 0 }: How = {}) {
  const f = new Flight(), d = new Duel(groundHeight, dice(seed)), said: Event[] = [];
  f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun, from);
  let load = 0, low = Infinity, last = -9;
  for (let t = 0; t < 420 && !f.crash && d.phase === 'fight'; t += dt) {
    f.controls.throttle = idle ? 0.3 : 1; f.fuel = 4000; // with more power whoever flies straight on simply leaves them behind
    const e = d.target, shoot = !missiles || !d.missilesLeft;
    if (idle) steer(f, f.pos.clone().add(f.vel).setY(2600)); else {
      const to = e ? e.pos.clone().addScaledVector(e.vel, Math.min(1.2, e.pos.distanceTo(f.pos) / 1000)) : f.pos.clone().add(f.vel).setY(2600);
      // With the gun: the ring is brought onto the jet.
      if (e && shoot && e.pos.distanceTo(f.pos) < 1500) { to.copy(e.pos).addScaledVector(e.pos.clone().sub(d.lead(f, e, new Vector3())), 4); f.controls.throttle = clamp((e.pos.distanceTo(f.pos) - 450) / 200 + (e.vel.length() - f.speed) / 40, 0, 1); }
      if (f.heightAboveGround < 700) to.setY(f.pos.y + 1500);
      steer(f, to);
    }
    f.update(dt);
    if (missiles && !idle && d.ready(f) && !d.missiles.some((m) => m.own && !m.after)) d.launch(f);
    const m = d.threat(f); if (flares && m && m.far < 1000 && t - last > 1.5) { last = t; d.flare(f); }
    d.update(dt, f, gun && !idle && d.onTarget(f), () => {}, (what) => said.push(what));
    for (const a of d.alive) { load = Math.max(load, a.load); low = Math.min(low, a.pos.y - groundHeight(a.pos.x, a.pos.z)); expect(Number.isFinite(a.pos.x + a.vel.y + a.quat.w)).toBe(true); }
  }
  if (process.env.TALK) appendFileSync(process.env.TALK, [seed, JSON.stringify({ missiles, gun, flares, idle, dt }), f.crash ?? d.phase, d.phase === 'lost' ? d.why : '', 'downed', d.downed, 't', d.time.toFixed(0), 'left', d.missilesLeft, d.decoys.left, 'life', d.health.toFixed(2), 'points', d.points, JSON.stringify(d.bonus(true)), 'load', load.toFixed(1), 'low', low.toFixed(0), said.filter((s) => s !== 'hit' && s !== 'struck').join(' ')].join(' ') + '\n');
  return { f, d, said, load, low };
}

describe('the fight in the air', () => {
  it('can be won with missiles and flares, at any frame rate', () => {
    const all = [1, 2, 3, 4, 5, 6].map((s) => fight(s, { dt: s % 2 ? 1 / 30 : 1 / 12 }));
    expect(all.filter((r) => r.d.phase === 'done').length).toBeGreaterThanOrEqual(4);
    for (const r of all) { if (r.d.phase === 'done') expect(r.d.downed).toBe(FOES); expect(r.load).toBeLessThanOrEqual(9); }
  });

  it('gives points for every deed, keeps them at each act, and says what is missing for a better grade', () => {
    const { d } = fight(1), told = d.feats.reduce((n, x) => n + x.points, 0);
    expect(d.feats.filter((x) => x.text.includes('TUSHIRDI') || x.text.includes('TUSHIRILDI') || x.text.includes('YERGA'))).toHaveLength(FOES);
    expect(d.points).toBe(told); expect(d.points).toBeGreaterThan(450);
    const f = new Flight(), whole = d.points; d.start(f, PLANES.f35.gun, 2);
    expect(d.points).toBeGreaterThan(0); expect(d.points).toBeLessThan(whole); expect(d.bonus(false).time).toBe(0);
    d.start(f, PLANES.f35.gun); expect(d.points).toBe(0);
    expect(grade('landing', 78)).toEqual({ letter: 'B', next: 'A', missing: 7 });
    expect([grade('landing', 85).letter, grade('landing', 0).letter, grade('landing', 85).next]).toEqual(['A', 'C', null]);
  });

  it('is lost by one who only flies straight on', () => {
    for (const s of [1, 2, 3]) expect(fight(s, { idle: true, flares: false }).d.phase).toBe('lost');
  });

  it('gun alone brings jets down too', () => {
    expect([1, 2, 3].map((s) => fight(s, { missiles: false }).d.downed).reduce((a, b) => a + b)).toBeGreaterThan(1);
  });

  it('no jet climbs straight up and gains speed as well', () => {
    const d = new Duel(groundHeight, dice(1)); d.start(new Flight(), PLANES.f35.gun);
    const e = d.foes[0]; e.pos.set(0, 4000, 0); e.vel.set(0, 150, 0); e.up.set(0, 0, 1);
    for (let t = 0; t < 4; t += 1 / 60) (d as any).carry(e, 1 / 60, new Vector3(0, 1, 0), 5, 262, () => {});
    expect(e.vel.length()).toBeLessThan(145); expect(e.vel.length()).toBeGreaterThan(115);
  });

  it('a jet that was hit goes on falling until the ground, also when the next ones come', () => {
    const f = new Flight(), d = new Duel(() => 0, dice(3)), met: Event[] = []; d.start(f, PLANES.f35.gun);
    const e = d.foes[0]; e.pos.y = 2600; (d as any).harm(e, 1, () => {}, 'heat');
    let t = 0, fast = 0, slow = Infinity;
    for (; t < 60 && !e.gone; t += 1 / 30) { f.pos.y = 2600; d.update(1 / 30, f, false, () => {}, (what) => met.push(what)); fast = Math.max(fast, e.vel.length()); slow = Math.min(slow, e.vel.length()); }
    expect(d.mark).toBe(1); expect(t).toBeGreaterThan(12); expect(t).toBeLessThan(40); expect(met).toContain('wreck'); expect(d.wrecks).toHaveLength(0);
    expect(fast).toBeLessThan(290); expect(slow).toBeGreaterThan(130);
  });

  it('a jet that is shot down often loses a wing and rolls towards that side; one that flies into the ground does not', () => {
    let lost = 0;
    for (let n = 1; n <= 60; n++) {
      const d = new Duel(() => 0, dice(n)); d.start(new Flight(), PLANES.f35.gun);
      const e = d.foes[0]; expect(e.shorn).toBe(0); (d as any).harm(e, 1, () => {}, n % 2 ? 'gun' : 'missile');
      if (e.shorn) { lost++; expect(Math.sign(e.roll)).toBe(e.shorn); } else expect(Math.abs(e.roll)).toBeLessThan(0.46);
    }
    expect(lost).toBeGreaterThan(25); expect(lost).toBeLessThan(55);
    const d = new Duel(() => 0, dice(3)); d.start(new Flight(), PLANES.f35.gun); (d as any).harm(d.foes[0], 1, () => {}, 'ground'); expect(d.foes[0].shorn).toBe(0);
  });

  it('the player\'s own jet does not stop in the air when it is shot down: it flies on, falls and strikes the ground', () => {
    const f = new Flight(), d = new Duel(() => 0, dice(5)); d.start(f, PLANES.f35.gun); f.pos.y = 1500; f.vel.set(0, 0, -230);
    d.health = 0; d.update(1 / 30, f, false, () => {}, () => {}); expect(d.phase).toBe('lost'); d.down(f);
    const from = f.pos.clone(), met: Event[] = []; expect(Math.abs(d.fate!.shorn)).toBe(1);
    for (let t = 0; t < 1; t += 1 / 30) d.drift(1 / 30, f, (what) => met.push(what));
    expect(f.pos.distanceTo(from)).toBeGreaterThan(180); expect(d.chutes.length).toBe(1); expect(Number.isFinite(f.quat.x)).toBe(true);
    for (let t = 0; t < 60; t += 1 / 30) d.drift(1 / 30, f, (what) => met.push(what));
    expect(met).toEqual(['wreck']); expect(d.fate!.gone).toBe(true); expect(f.pos.y).toBeLessThan(5);
    d.start(f, PLANES.f35.gun); expect(d.fate).toBeNull();
  });

  it('a jet hit away from the air fight falls too, also when no fight was ever flown', () => {
    const f = new Flight(), d = new Duel(() => 0, dice(5)); f.pos.set(0, 900, 0); f.vel.set(0, 60, -210);
    d.fell(f); expect(d.solo).toBe(true);
    for (let t = 0; t < 60; t += 1 / 30) d.drift(1 / 30, f, () => {});
    expect(d.fate!.gone).toBe(true); expect(Number.isFinite(f.pos.x + f.quat.w)).toBe(true);
    d.start(f, PLANES.f35.gun); expect(d.solo).toBe(false);
  });

  it('a jet that hangs on its nose is told to gather speed, until it has', () => {
    const f = new Flight(), d = new Duel(() => -1e5, dice(3)); f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun); (d as any).told.awake = true;
    const said = (kt: number, alpha: number, s: number) => { for (let t = 0; t < s; t += 0.1) { f.indicated = kt / 1.944; f.alpha = alpha; d.health = 1; d.update(0.1, f, false, () => {}, () => {}); } return (d as any).hung >= 3; };
    expect(said(225, 0.54, 2)).toBe(false); expect(said(225, 0.54, 2)).toBe(true); expect(said(270, 0.1, 1)).toBe(true); expect(said(320, 0.1, 0.5)).toBe(false); expect(said(225, 0.1, 9)).toBe(false);
  });

  it('a round fired with the ring on a jet that pulls 6 g meets it', () => {
    const f = new Flight(), d = new Duel(() => -1e5, dice(3)); f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun);
    const e = d.foes[0], up = new Vector3(0.6, 0.8, 0), nose = new Vector3(0, 0, -1).applyQuaternion(f.quat);
    for (const far of [250, 600]) {
      e.pos.copy(f.pos).addScaledVector(nose, far); e.vel.copy(f.vel).setLength(220); e.up.copy(up); e.load = 6;
      e.pos.add(d.lead(f, e, new Vector3()).sub(e.pos)); // now the ring lies on it
      const gun = PLANES.f35.gun.speed, ball = new Vector3().copy(f.pos), move = nose.clone().multiplyScalar(gun).add(f.vel), pos = e.pos.clone(), vel = e.vel.clone(); let near = Infinity;
      for (let t = 0, h = 1 / 2000; t < 1.2; t += h) { move.multiplyScalar(1 - 0.0006 * move.length() * h); move.y -= 9.81 * h; ball.addScaledVector(move, h); vel.addScaledVector(up, 6 * 9.81 * h); vel.y -= 9.81 * h; pos.addScaledVector(vel, h); near = Math.min(near, ball.distanceTo(pos)); }
      expect(near).toBeLessThan(3);
    }
  });

  it('victory is called only when the last jet has fallen', () => {
    const f = new Flight(), d = new Duel(groundHeight, dice(3)); f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun, 2);
    expect(d.lastAct).toBe(true); d.update(1 / 30, f, false, () => {}, () => {}); (d as unknown as { news: number }).news = 0;
    d.foes[0].life = 0; d.target = null; expect(d.alive.length).toBeGreaterThan(0); expect(d.hint(f, false)).not.toMatch(/Victory/);
    for (const e of d.foes) e.life = 0; d.target = null; expect(d.hint(f, false)).toMatch(/Victory/);
  });
  it('a hit is counted for the whole fight and its part named once', () => {
    const f = new Flight(), d = new Duel(() => 0, dice(3)); d.start(f, PLANES.f35.gun);
    const wing = new Vector3(4, 0, 0).applyQuaternion(f.quat).add(f.pos); (d as any).tear(wing, f);
    expect(d.hint(f, false)).toMatch(/^Right wing hit/); expect(d.hits).toBe(1);
    for (let t = 0; t < 6; t += 0.1) d.update(0.1, f, false, () => {}, () => {});
    (d as any).tear(wing, f); expect(d.hint(f, false)).not.toMatch(/hit:/); expect(d.hits).toBe(2); expect(f.hurt[2]).toBeGreaterThan(0.3);
    d.start(f, PLANES.f35.gun, 1); expect(d.hits).toBe(2); d.start(f, PLANES.f35.gun); expect(d.hits).toBe(0);
  });

  it('is taken up again at the fight that was lost', () => {
    const f = new Flight(), d = new Duel(groundHeight, dice(1)); d.start(f, PLANES.f35.gun, 2);
    expect([d.mark, d.downed, d.foes.length, d.missilesLeft]).toEqual([2, 3, 2, DUEL.radar + DUEL.heat]);
  });
});

describe('flares', () => {
  it('leave in pairs, fall behind and below the jet, and sink ever more slowly', () => {
    const f = new Flight(); f.startInAir(2000, 230); const s = new Flares([1, -1, 0], dice(3)); s.reset(2);
    expect(s.throw(f)).toBe(true); let pairs = 1;
    for (let i = 0; i < 60; i++) { f.pos.addScaledVector(f.vel, 1 / 30); pairs += s.update(1 / 30, f); }
    expect([pairs, s.list.length, s.left]).toEqual([4, 8, 1]);
    for (const a of s.list) { expect(a.at.z - f.pos.z).toBeGreaterThan(60); expect(a.at.y).toBeLessThan(f.pos.y - 20); }
    expect(Math.abs(s.list[0].way.z)).toBeLessThan(90);
    for (let i = 0; i < 200; i++) s.update(1 / 30, f);
    expect(s.list.length).toBe(0);
  });
});

it('a partner who flies into the ground is lost, and is not counted as an enemy brought down', () => {
  const f = new Flight(), d = new Duel(groundHeight, dice(1)); f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun, 2);
  d.mate.pos.y = groundHeight(d.mate.pos.x, d.mate.pos.z) - 300; d.mate.pos.x += 900; const before = d.downed;
  for (let i = 0; i < 20; i++) { f.update(1 / 30); d.update(1 / 30, f, false, () => {}, () => {}); }
  expect(d.mate.life).toBe(0); expect(d.downed).toBe(before); expect(d.feats).toHaveLength(0);
});

it('the partner flies on his own wings: no jerks in his roll, near his leader in a hard turn, and never into him', () => {
  const f = new Flight(), d = new Duel(groundHeight, dice(3)); f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun);
  let near = 1e9, far = 0, jerk = 0, last = 0, tilt = 0;
  for (let i = 0; i < 16 * 60; i++) {
    const t = i / 60; f.fuel = 4000; f.controls.throttle = 0.85; f.controls.roll = clamp(((t > 3 && t < 13 ? 1.3 : 0) - f.attitude().bank) * 1.6, -1, 1); f.controls.pitch = t > 3 && t < 13 ? 0.55 : 0;
    f.update(1 / 60); d.update(1 / 60, f, false, () => {}, () => {}); if (d.role !== 'wing') break;
    const gap = d.mate.pos.distanceTo(f.pos); near = Math.min(near, gap); far = Math.max(far, gap); jerk = Math.max(jerk, Math.abs(d.mate.spin - last)); last = d.mate.spin; tilt = Math.max(tilt, d.mate.tilt);
  }
  expect(near).toBeGreaterThan(25); expect(far).toBeLessThan(120); expect(jerk).toBeLessThan(0.5); expect(tilt).toBeGreaterThan(0.12);
});

it('the airliner is never out of reach when new jets come, however far the chase went', () => {
  const f = new Flight(), d = new Duel(groundHeight, dice(3)); f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun, 0);
  f.pos.x += 30000; d.mark = 2; (d as unknown as { enter(f: Flight): void }).enter(f);
  const away = d.plane.pos.distanceTo(f.pos); expect(away).toBeGreaterThan(8000); expect(away).toBeLessThan(13000);
  expect(d.plane.pos.y).toBeGreaterThan(groundHeight(d.plane.pos.x, d.plane.pos.z) + 300);
});

it('asks for the burner when a hard turn without it has eaten the speed, and not with it', () => {
  const f = new Flight(), d = new Duel(groundHeight, dice(3)); f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun, 2);
  (d as unknown as { news: number }).news = 0; d.target = d.foes[0]; d.target.pos.copy(f.pos).addScaledVector(f.vel, 12); d.target.vel.copy(f.vel);
  f.indicated = 140; f.controls.pitch = 0.9; f.controls.throttle = 0.9; expect(d.hint(f, false)).toContain('Losing speed');
  f.controls.throttle = 1; expect(d.hint(f, false)).not.toContain('Losing speed'); f.controls.throttle = 0.9; f.indicated = 220; expect(d.hint(f, false)).not.toContain('Losing speed');
});

it('an enemy in a long turn does not circle flat and even: pull, height and speed all change', () => {
  const f = new Flight(), d = new Duel(groundHeight, dice(5));
  f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun, 0);
  const e = d.alive[0], load: number[] = [], high: number[] = [];
  for (let t = 0; t < 45 && d.phase === 'fight' && e.life > 0; t += 1 / 30) {
    f.controls.throttle = 1; f.fuel = 4000; steer(f, e.pos.clone()); f.update(1 / 30);
    if (d.threat(f)) d.flare(f);
    d.update(1 / 30, f, false, () => {}, () => {});
    if (t > 15 && e.load > 2) { load.push(e.load); high.push(e.pos.y); }
  }
  const mean = load.reduce((a, b) => a + b, 0) / load.length, spread = Math.sqrt(load.reduce((a, b) => a + (b - mean) ** 2, 0) / load.length);
  expect(load.length).toBeGreaterThan(200);
  expect(spread).toBeGreaterThan(0.3);
  expect(Math.max(...high) - Math.min(...high)).toBeGreaterThan(80);
});

it('an enemy with a jet on its tail breaks away to a side, and later to the other', () => {
  const f = new Flight(), d = new Duel(groundHeight, dice(5));
  f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun, 0);
  const e = d.alive[0], ways: number[] = [];
  let was = 0, turned = 0;
  for (let n = 0; n < 30 * 60 && e.life > 0; n++) {
    f.fuel = 4000; f.update(1 / 30);
    if (n > 300) { f.pos.copy(e.pos).addScaledVector(e.vel.clone().normalize(), -300); f.vel.copy(e.vel); f.quat.copy(e.quat); }
    d.update(1 / 30, f, false, () => {}, () => {});
    const now = Math.atan2(e.vel.x, -e.vel.z), step = Math.atan2(Math.sin(now - was), Math.cos(now - was)); was = now;
    if (n > 300) turned += step;
    if (n > 300 && n % 90 === 0) { ways.push(turned); turned = 0; }
  }
  expect(Math.max(...ways)).toBeGreaterThan(0.2);
  expect(Math.min(...ways)).toBeLessThan(-0.2);
});
