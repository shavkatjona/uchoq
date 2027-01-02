import { afterAll, expect, test } from 'vitest';
import { Flight } from '../src/sim/flight';
import { PLANES } from '../src/planes';
import { hint } from '../src/ui/coach';

const old = Math.random, seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
afterAll(() => { Math.random = old; });

const offs: number[] = [];

/** Somebody who has never flown: reads the words, acts half a second later, does nothing else but hold the wings level. */
function land(id: keyof typeof PLANES, far: number, run: number) {
  Math.random = seeded(run * 7919 + 13);
  const f = new Flight(); f.spec = PLANES[id].flight; f.setWind(2 + (run % 4) * 1.5, (run * 1.7) % 6.28); f.startOnFinal(far);
  return follow(f, id, 'landing');
}

function follow(f: Flight, id: keyof typeof PLANES, mission: 'landing' | 'free') {
  const late: string[] = [];
  const c = f.controls; let text = '', before = '';
  for (let i = 0; i < (mission === 'free' ? 900 : 400) * 60; i++) {
    if (mission === 'free') f.fuel = 600;
    if (i % 6 === 0) { late.push(hint(f, PLANES[id], mission, 60 + i / 60)); text = late.length > 6 ? late.shift()! : ''; }
    const { bank, pitch } = f.attitude(), little = text.includes('a little');
    let x = /stick left|turn left|Turn left|back left/.test(text) ? -0.3 : /stick right|turn right|Turn right|back right/.test(text) ? 0.3 : 0;
    if (x && Math.abs(bank) > (little ? 0.25 : 0.6) && Math.sign(bank) === Math.sign(x)) x = 0; else if (!x && Math.abs(bank) > 0.05) x = -Math.sign(bank) * Math.min(0.3, Math.abs(bank));
    const to = text.includes('Flaps') ? null : /(\d+)%/.exec(text), off = to ? Number(to[1]) / 100 - c.throttle : /throttle up|add throttle|full throttle/i.test(text) ? 1 : /throttle back|throttle all the way down/i.test(text) ? -1 : 0;
    if (Math.abs(off) > 0.04 && i % 20 === 0) c.throttle = Math.max(0, Math.min(1, c.throttle + Math.sign(off) * 0.08));
    if (/Tap Gear/.test(text)) c.gearDown = true; if (/Tap Flaps/.test(text)) c.flaps = 1;
    c.roll = f.onGround ? (/left stick/.test(text) ? -0.25 : /right stick/.test(text) ? 0.25 : 0) : x;
    c.pitch = (/raise the nose|hold the nose|climb straight/i.test(text) || (/climb( to|$)|and climb/.test(text) && f.vel.y < 5)) && pitch < 0.24 ? (little ? 0.14 : 0.22) : (/stick up/.test(text) && pitch > 0.02) || (/come down/.test(text) && f.vel.y > -6) ? -0.14 : 0;
    if (f.onGround && /brake/i.test(text)) c.brake = true;
    if (!f.onGround && /tap Brake/.test(text) && !/tap Brake/.test(before)) c.brake = !c.brake; before = text;
    f.update(1 / 60);
    if (f.crash) return false;
    if (f.onGround && f.speed < 3) offs.push(Math.abs(f.pos.x));
    if (f.onGround && f.speed < 3) return Math.abs(f.pos.x) < 23;
  }
  return false;
}

test('whoever only does what the words say gets down on the runway most of the time', () => {
  const down: string[] = []; let all = 0;
  for (const id of ['f16', 'f35', 'f18', 'f22'] as const) for (const far of [3000, 7000]) for (let run = 1; run <= 4; run++) { all++; if (land(id, far, run)) down.push(`${id} ${far} ${run}`); }
  // One in ten before the words looked ahead
  expect(down.length / all, down.join()).toBeGreaterThan(0.75);
  // And stops near the middle of it
  expect(offs.reduce((a, b) => a + b, 0) / offs.length).toBeLessThan(8);
}, 60_000);

/** The same beginner far from the field with little fuel, at his own speed and bank; he lets the height go up a little in turns. */
function home(id: keyof typeof PLANES, far: number, k: number, speed: number, lean: number, at?: [number, number]) {
  Math.random = seeded(k + 1); const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(900, speed, 0.6); const c = f.controls, start = k * 0.785 + 0.3; f.pos.set(Math.cos(start) * far, 900, Math.sin(start) * far); if (at) f.pos.set(at[0], 900, at[1]);
  const late: string[] = []; let level = 900, keep = speed, text = '', changes = 0, t = 0, before = '';
  for (let i = 0; i < 900 * 60; i++) {
    f.fuel = 600; t = i / 60;
    if (i % 6 === 0) { late.push(hint(f, PLANES[id], 'free', 60 + t)); const now = late.length > 6 ? late.shift()! : ''; if (now.replace(/\d+ NM/g, '') !== text.replace(/\d+ NM/g, '')) changes++; text = now; }
    if (/gear|wheels/i.test(text)) { const at = { in: true, t, ft: f.pos.y * 3.281, kt: f.indicated * 1.944, togo: f.pos.z, changes }; c.gearDown = false; return { ...at, down: follow(f, id, 'free') }; }
    const { bank } = f.attitude(), to = text.includes('turn left') ? (text.includes('a little') ? -0.3 : -lean) : text.includes('turn right') ? (text.includes('a little') ? 0.3 : lean) : 0;
    if (text.includes('come down')) level = f.pos.y - 60; else if (to) level = Math.max(level, f.pos.y);
    if (/throttle back|let it slow/.test(text)) keep = Math.min(keep, 128); else if (/add throttle/.test(text)) keep = Math.max(keep, 110);
    c.roll = Math.max(-0.5, Math.min(0.5, (to - bank) * 1.5)); c.pitch = Math.max(-0.3, Math.min(0.5, (level - f.pos.y) * 0.002 - f.vel.y * 0.02 + (1 / Math.cos(Math.min(1.2, Math.abs(bank))) - 1) * 0.25)); c.throttle = Math.max(0.1, Math.min(0.95, 0.35 + (keep - f.speed) * 0.03));
    if (/tap Brake/.test(text) && !/tap Brake/.test(before)) c.brake = !c.brake; before = text;
    f.update(1 / 60); if (f.crash) break;
  }
  return { in: false, down: false, t, ft: f.pos.y * 3.281, kt: f.indicated * 1.944, togo: f.pos.z, changes };
}

test('short of fuel in free flight, the words lead from anywhere to the beginning of the way in, low and slow enough', () => {
  const lost: string[] = []; let all = 0, down = 0;
  for (const [id, speed, lean] of [['f16', 150, 0.7], ['f35', 236, 0.96], ['f35', 236, 0.52], ['f22', 136, 0.5]] as const) for (const far of [4000, 12_000, 18_000, 40_000]) for (let k = 0; k < 8; k += 2) {
    const r = home(id, far, k, speed, lean); all++; if (r.down) down++;
    if (!r.in || r.ft > 3100 || r.kt > 300 || r.togo < 4000) lost.push(`${id} ${speed} ${lean} ${far} ${k} ${JSON.stringify(r)}`);
  }
  expect(lost).toEqual([]);
  // From there to the ground by the words alone: none of them before the words kept to the height and the speed
  expect(down / all).toBeGreaterThan(0.65);
}, 60_000);

test('from beside the line of the runway the words lead straight onto it, not towards the field and out again', () => {
  for (const id of ['f35', 'f22'] as const) for (const at of [[12_000, 15_000], [-12_000, 9000], [9000, 12_000]] as [number, number][]) {
    const r = home(id, 0, 0, 136, 0.7, at);
    // Up to 311 s before
    expect(r.in, `${id} ${at}`).toBe(true); expect(r.t, `${id} ${at}`).toBeLessThan(170); expect(r.togo, `${id} ${at}`).toBeGreaterThan(8500);
  }
});

test('a jet that comes home at 460 kt is slowed with the speed brake and does not have to go round', () => {
  const t = ([[12_000, 15_000], [-7000, 17_000], [3000, 20_000], [-12_000, 9000]] as [number, number][]).map((at) => home('f35', 0, 0, 236, 0.7, at).t);
  // 290 s and more before the words knew the brake
  expect(t.reduce((a, b) => a + b, 0) / t.length, t.join()).toBeLessThan(180);
});
