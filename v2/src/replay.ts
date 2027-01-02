import * as THREE from 'three';
import { Flight } from './sim/flight';
import type { Pose } from './jets/model';
import { clamp, lerp, D2R } from './maths';

const HZ = 30, KEEP = 60 * HZ, S = ['gear', 'flap', 'slat', 'sweep', 'sb', 'tas', 'cas', 'mach', 'alpha', 'beta', 'nz', 'agl', 'qbar', 'buffet', 'spin', 'dump', 'steer', 'seam'] as const, E = ['n', 'burn', 'thrust', 'light'] as const;
const V = (f: Flight) => [f.pos, f.vel, f.w, ...f.foot];
interface Frame { t: number; q: THREE.Quaternion; n: Float32Array; on: boolean[]; wow: boolean[]; paved: boolean[]; engines: boolean[]; heading: number; pose: Pose; bent: number; by: By }
/** What stood or hung at the jet just then: the crew ladder, the wedges under the wheels, a gear door that the wind has torn off. */
export interface By { ladder: boolean; chocks: boolean; torn: boolean }
/** A stretch of flight; `mark` is the moment it is about. */
export interface Clip { a: Frame[]; mark: number; from: number; to: number; crash: boolean }
const save = (f: Flight, pose: Pose, bent: number, by: By): Frame => { const n: number[] = []; for (const v of V(f)) n.push(v.x, v.y, v.z); for (const k of S) n.push(f[k]); for (const e of f.engines) for (const k of E) n.push(e[k]); n.push(...f.rub); return { t: f.time, q: f.q.clone(), n: Float32Array.from(n), on: f.engines.map((e) => e.on), wow: [...f.wow], paved: [...f.paved], engines: [], heading: f.heading, pose: { ...pose, legs: pose.legs && [...pose.legs] }, bent, by }; };

/** Writes the last minute down as it is flown, and keeps the stretch around the landing until the end. */
export class Recorder {
  private a: Frame[] = []; private n = 0; private at = -1; landing: Clip | null = null;
  clear() { this.a = []; this.n = 0; this.at = -1; this.landing = null; }
  add(f: Flight, pose: Pose, bent: number, by: By = { ladder: false, chocks: false, torn: false }) {
    const l = this.a[this.a.length - 1]; if (l && f.time - l.t < 1 / HZ - 1e-4 && !f.crashed) return; this.a.push(save(f, pose, bent, by)); if (this.a.length > KEEP + 90) this.a.splice(0, 90);
    if (f.touch.n > this.n) { this.n = f.touch.n; if (this.at < 0) this.at = f.time; } if (this.at >= 0 && f.time - this.at > 14) { this.landing = this.cut(this.at - 20, this.at); this.at = -1; }
  }
  private cut(from: number, mark: number, crash = false): Clip | null { const a = this.a.filter((x) => x.t >= from); return a.length < HZ ? null : { a, mark, from: a[0].t, to: a[a.length - 1].t, crash }; }
  /** The landing, or how it went wrong. */
  end(crashed: boolean) { const t = this.a[this.a.length - 1]?.t ?? 0; return crashed ? this.cut(t - 16, t, true) : this.at >= 0 ? this.cut(this.at - 20, this.at) : this.landing; }
  /** The last stretch before now. */
  last(s: number) { const t = this.a[this.a.length - 1]?.t ?? 0; return this.cut(t - s, 1e9); }
}

export const VIEWS = ['auto', 'side', 'ahead', 'round'] as const; export type View = typeof VIEWS[number];
/** Shows a clip again: a jet that only looks as if it flew, and the eyes that watch it. */
export class Replay {
  f: Flight; pose: Pose; by: By; bent = 0; t: number; playing = true; slow = false; view: View = 'auto'; /** how much time went by in the last picture */ went = 0; private i = 0; private spot = new THREE.Vector3(); private far = new THREE.Vector3(); private dir = new THREE.Vector3(); aim = new THREE.Vector3(); fov = 40;
  constructor(public clip: Clip, real: Flight, private ground: (x: number, z: number) => number, side: (at: THREE.Vector3, right: THREE.Vector3) => number) {
    this.f = new Flight(real.s, real.ground); this.f.wind.copy(real.wind); this.f.wet = real.wet; this.f.hyd = true; this.pose = { ...clip.a[0].pose }; this.by = clip.a[0].by; this.t = clip.from; this.show();
    // one eye stands in the grass where the jet meets the ground, one further down the runway
    const a = clip.a, m = a[Math.max(0, a.findIndex((x) => x.t >= Math.min(clip.mark, clip.to - .01)))] ?? a[a.length - 1], at = (x: Frame) => new THREE.Vector3(x.n[0], x.n[1], x.n[2]), p = at(m), d = this.dir.set(m.n[3], 0, m.n[5]); if (d.length() < 1) d.set(Math.sin(m.heading * D2R), 0, -Math.cos(m.heading * D2R)); d.normalize(); const r = new THREE.Vector3(-d.z, 0, d.x), s = side(p, r); const low = m.n[1] - ground(p.x, p.z) < 30;
    this.spot.copy(p).addScaledVector(d, 20).addScaledVector(r, s * 40); this.far.copy(p).addScaledVector(d, 620).addScaledVector(r, s * 30); for (const e of [this.spot, this.far]) e.y = low ? ground(e.x, e.z) + 1.9 : p.y + 4;
  }
  seek(t: number) { this.t = clamp(t, this.clip.from, this.clip.to); this.show(); }
  /** Slowed down by itself while the wheels meet the ground. */
  step(dt: number) { const k = this.t - this.clip.mark, r = this.slow ? .25 : Math.abs(k - .35) < .9 ? .4 : 1; this.went = this.playing ? Math.min(dt * r, this.clip.to - this.t) : 0; this.t += this.went; if (this.clip.to - this.t < 1e-3) this.playing = false; this.show(); }
  private show() {
    const a = this.clip.a, f = this.f; if (this.i >= a.length || a[this.i].t > this.t) this.i = 0; while (this.i < a.length - 2 && a[this.i + 1].t <= this.t) this.i++; const A = a[this.i], B = a[Math.min(this.i + 1, a.length - 1)], k = B.t > A.t ? clamp((this.t - A.t) / (B.t - A.t)) : 0, n = (j: number) => lerp(A.n[j], B.n[j], k); let j = 0;
    f.time = this.t; for (const v of V(f)) { v.set(n(j), n(j + 1), n(j + 2)); j += 3; } for (const s of S) f[s] = n(j++); f.engines.forEach((e, i) => { for (const s of E) e[s] = n(j++); e.on = A.on[i]; }); for (let i = 0; i < 3; i++) { f.rub[i] = n(j++); f.wow[i] = A.wow[i]; f.paved[i] = A.paved[i]; } f.q.slerpQuaternions(A.q, B.q, k); f.heading = A.heading; this.bent = lerp(A.bent, B.bent, k); this.by = A.by;
    const P = this.pose as unknown as Record<string, unknown>, X = A.pose as unknown as Record<string, unknown>, Y = B.pose as unknown as Record<string, unknown>; for (const s in X) P[s] = typeof X[s] === 'number' ? lerp(X[s] as number, Y[s] as number, k) : Array.isArray(X[s]) ? (X[s] as number[]).map((x, i) => lerp(x, (Y[s] as number[])[i], k)) : X[s];
  }
  /** Where the eye stands now. `yaw`, `pitch`, `zoom` are the finger's. */
  eye(out: THREE.Vector3, yaw: number, pitch: number, zoom: number, tall: boolean) {
    const k = this.t - this.clip.mark, v = this.view !== 'auto' ? this.view : this.clip.mark > 1e8 || k < -7 ? 'round' : k < 3.2 || this.clip.crash ? 'side' : 'ahead', p = this.f.pos; this.aim.copy(p); this.aim.y += .4;
    if (v === 'round') { const q = Math.atan2(this.f.vel.x, -this.f.vel.z) + 2.45 + (this.view === 'auto' ? (this.t - this.clip.from) * .035 : 0) - yaw, up = clamp(.14 + Math.sin(pitch), -.9, .95), d = 27 * zoom, h = d * Math.sqrt(1 - up * up); out.set(p.x - Math.sin(q) * h, p.y + up * d, p.z + Math.cos(q) * h); this.fov = tall ? 62 : 46; }
    else { out.copy(v === 'side' ? this.spot : this.far); const d = out.distanceTo(p); this.fov = clamp(2 * Math.atan((tall ? 24 : 11) * zoom / d) / D2R, 1.6, tall ? 74 : 56); }
    out.y = Math.max(out.y, this.ground(out.x, out.z) + 1); return v;
  }
}
