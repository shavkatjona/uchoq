import type { Flight } from './sim/flight';
import { clamp, smooth } from './maths';

/** All sounds are made here, from noise and tones: turbines, jet blast, rushing air, wheels, switches, warnings, radio. */
export class Sound {
  ctx: AudioContext | null = null; private out!: GainNode; private cabin!: BiquadFilterNode; private noise!: AudioBuffer; private g: Record<string, { g: GainNode; f?: BiquadFilterNode; o?: OscillatorNode }> = {}; muted = localStorage.getItem('v2-mute') === '1'; private was = { wow: true, gear: 1, warn: 0, stall: 0 };
  /** Browsers let sound begin only after a touch. */
  wake() {
    if (this.ctx) { void this.ctx.resume(); return; } const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!C) return; const c = this.ctx = new C(); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .8; const lim = c.createDynamicsCompressor(); this.out.connect(lim).connect(c.destination); this.cabin = c.createBiquadFilter(); this.cabin.type = 'lowpass'; this.cabin.frequency.value = 18000; this.cabin.connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = this.noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = .97 * b + .03 * w; d[i] = w * .35 + b * 3.2; }
    const hiss = (k: string, type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(x).connect(g).connect(this.cabin); s.start(0, Math.random() * 2); this.g[k] = { g, f: x }; }, tone = (k: string, type: OscillatorType) => { const o = c.createOscillator(); o.type = type; const g = c.createGain(); g.gain.value = 0; o.connect(g).connect(this.cabin); o.start(); this.g[k] = { g, o }; };
    hiss('blast', 'lowpass', 300, .4); hiss('burn', 'lowpass', 110, .8); hiss('air', 'bandpass', 900, .35); hiss('roll', 'lowpass', 160, .9); hiss('apu', 'bandpass', 1900, 3); hiss('breath', 'bandpass', 1300, 1.4); hiss('wind', 'bandpass', 420, .5); tone('whine', 'sine'); tone('whine2', 'triangle'); tone('hum', 'sine');
  }
  mute(on: boolean) { this.muted = on; localStorage.setItem('v2-mute', on ? '1' : '0'); if (this.ctx) this.out.gain.setTargetAtTime(on ? 0 : .8, this.ctx.currentTime, .05); }
  private to(k: string, v: number, f?: number) { const n = this.g[k], t = this.ctx!.currentTime; n.g.gain.setTargetAtTime(v, t, .06); if (f) (n.f?.frequency ?? n.o?.frequency)?.setTargetAtTime(f, t, .06); }
  /** `inside`: 0 in the open, 1 under a closed canopy. */
  update(f: Flight | null, apu: number, inside: number, warn: string, t: number, open: boolean) {
    if (!this.ctx) return; this.cabin.frequency.setTargetAtTime(inside > .5 ? 1500 : 16000, this.ctx.currentTime, .15); const near = open ? 1.5 : 1;
    if (!f) { this.to('wind', .035 + .015 * Math.sin(t * .7)); for (const k of ['blast', 'burn', 'air', 'roll', 'apu', 'breath', 'whine', 'whine2', 'hum']) this.to(k, 0); return; }
    const n = f.engines.reduce((a, e) => Math.max(a, e.n), 0), p = smooth(f.s.idle, 1, n), b = f.engines[0].burn, lit = f.engines.some((e) => e.on) ? 1 : n, q = clamp(f.qbar / 30000), v = f.vel.length();
    this.to('wind', (1 - inside) * .03); this.to('blast', (.05 * lit + .30 * p) * near, 220 + 900 * p); this.to('burn', b * .8 * near, 90 + 40 * b); this.to('whine', n > .03 ? (.012 + .02 * n) * (1 - .4 * p) * near : 0, 300 + n * (f.s.id === 'f14' ? 3100 : 2500)); this.to('whine2', n > .03 ? .010 * n * near : 0, 180 + n * 1640); this.to('hum', n > .1 ? .05 * n : 0, 55 + n * 62);
    this.to('air', q * .34 + clamp(v / 300) * .05 + f.buffet * .12 + f.gear * q * .2, 500 + v * 4); this.to('roll', f.onGround ? clamp(v / 60) * .42 : 0, 90 + v * 2.4); this.to('apu', apu * (1 - p) * .05, 1200 + apu * 900); this.to('breath', inside > .5 ? Math.max(0, Math.sin(t * 1.55)) ** 2 * .022 : 0, 1100 + 300 * Math.sin(t * 1.55));
    if (f.onGround && !this.was.wow) this.thump(.35 + .35 * Math.min(4, Math.abs(f.touch.vs))); this.was.wow = f.onGround;
    // each tyre cries out when the ground spins it up; over the joints of the slabs there is a knock
    for (let i = 0; i < 3; i++) { const r = f.rub[i] > 10; if (r && !this.cry[i]) this.squeal(clamp(f.rub[i] / 60) * (i ? .6 : .3), i ? 1500 - i * 130 : 1750); this.cry[i] = r; } this.way += v * Math.min(.05, Math.max(0, t - this.at)); this.at = t; if (this.way > 6) { this.way %= 6; if (f.wow[0] && v > 1.5 && v < 28 && f.paved[0]) { this.burst('lowpass', 75, 1.2, .07, .16); this.burst('lowpass', 75, 1.2, .07, .22, 6 / v * .85 % 6); } } if ((f.gear === 0 || f.gear === 1) !== (this.was.gear === 0 || this.was.gear === 1)) this.thump(.5); this.was.gear = f.gear;
    if (warn && t > this.was.warn) { this.was.warn = t + (warn === 'PULL UP' ? .55 : 1.1); this.beep(warn === 'PULL UP' ? 960 : 620, .16, .10); if (warn === 'PULL UP') this.beep(1280, .14, .10, .18); }
  }
  private beep(f: number, l: number, v: number, at = 0) { const c = this.ctx!; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.setValueAtTime(v, t + l - .02); g.gain.linearRampToValueAtTime(0, t + l); o.connect(g).connect(this.out); o.start(t); o.stop(t + l); }
  private burst(type: BiquadFilterType, f: number, q: number, l: number, v: number, at = 0, f2 = f) { if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(), x = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at; s.buffer = this.noise; x.type = type; x.frequency.setValueAtTime(f, t); x.frequency.exponentialRampToValueAtTime(f2, t + l); x.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + l); s.connect(x).connect(g).connect(this.out); s.start(t, Math.random() * 2, l); }
  click() { this.burst('highpass', 2600, 1, .03, .5); this.burst('bandpass', 1200, 3, .05, .5, .035); }
  tap() { this.burst('bandpass', 1800, 2, .03, .25); }
  step() { this.burst('lowpass', 260, 1, .11, .55); this.burst('highpass', 3200, .5, .05, .05, .02); }
  ladder() { this.burst('bandpass', 720, 9, .16, .9); }
  thump(v: number) { this.burst('lowpass', 90, 1.5, .35, v * 1.6); }
  private cry = [false, false, false]; private way = 0; private at = 0;
  private squeal(v: number, f: number) { this.burst('bandpass', f, 6, .32, v, 0, f * .6); }
  /** Radio: a click, a little hiss, a click. */
  radio(l: number) { this.burst('highpass', 1800, 1, .05, .3); this.burst('bandpass', 1900, 1.2, Math.min(3, l), .05, .05); this.burst('highpass', 1500, 1, .06, .25, Math.min(3, l)); }
  good() { if (this.ctx) { const c = this.ctx; for (const [f, a] of [[660, 0], [880, .09]]) { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + a; o.frequency.value = f; g.gain.setValueAtTime(.09, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g).connect(this.out); o.start(t); o.stop(t + .26); } } }
}
