import type { Flight } from '../sim/flight';
import type { Switch, Systems } from '../sim/systems';
import type { JetId } from './model';
import { clamp } from '../maths';

/**
 * Small sounds of the cockpit itself: each kind of switch, relays, the fans that cool the boxes, gyros spinning up, igniters, canopy motor and its seal.
 * All made from noise and tones; how they sound is by judgement, no recordings were compared.
 */
export class Desk {
  private hum: { o: OscillatorNode; g: GainNode }; private gyro: { o: OscillatorNode; g: GainNode }; private motor: { o: OscillatorNode; g: GainNode }; private starter: { o: OscillatorNode; g: GainNode }; private fan: { f: BiquadFilterNode; g: GainNode };
  private spin = 0; private was = { power: false, canopy: -1, hyd: false, spark: 0, warn: '', t: 0, lit: [0, 0] };
  constructor(private c: BaseAudioContext, private out: AudioNode, private noise: AudioBuffer) {
    const tone = (type: OscillatorType, f: number) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.value = 0; o.connect(g).connect(out); o.start(); return { o, g }; };
    this.hum = tone('triangle', 400); this.gyro = tone('sine', 300); this.motor = tone('sawtooth', 90); this.starter = tone('sawtooth', 60);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = .6; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(); this.fan = { f, g };
  }
  private hit(type: BiquadFilterType, f: number, q: number, l: number, v: number, at = 0, f2 = f) { const c = this.c, s = c.createBufferSource(), x = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at; s.buffer = this.noise; x.type = type; x.Q.value = q; x.frequency.setValueAtTime(f, t); x.frequency.exponentialRampToValueAtTime(f2, t + l); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + l); s.connect(x).connect(g).connect(this.out); s.start(t, Math.random() * 2, l); }
  /** What the hand hears when it moves this control. */
  throw(k: Switch, id: JetId, on: boolean) {
    const guard = (id !== 'f14' && (k === 'engR' || k === 'engL')) || k === 'canopy';
    if (k === 'gear') { this.hit('bandpass', 900, 3, .04, .5); this.hit('lowpass', 240, 1.6, .14, 1, .16); this.hit('bandpass', 1500, 4, .05, .5, .17); return; } // pulled out of its lock, falls into the other
    if (k === 'idleR' || k === 'idleL') { this.hit('bandpass', 1300, 1.2, .22, .12, 0, 800); this.hit('lowpass', 420, 2, .06, .8, .2); this.hit('bandpass', 2100, 4, .03, .4, .2); return; } // slides round the stop
    if (k === 'park' && id === 'f14') { for (let i = 0; i < 4; i++) this.hit('bandpass', 1900, 5, .025, .4, i * .045); this.hit('lowpass', 300, 1.5, .09, .7, .2); return; } // a handle on its ratchet
    if (k === 'test') { this.hit('bandpass', 1500, 5, .03, .35); this.hit('bandpass', 1250, 4, .05, .5, .09); return; }
    if (guard && on) { this.hit('bandpass', 2700, 3, .03, .3); this.hit('bandpass', 850, 3, .05, .35, .04); }
    const a = guard && on ? .17 : 0; this.hit('highpass', 2600, 1, .03, .5, a); this.hit('bandpass', on ? 1200 : 980, 3, .05, .5, a + .035); this.hit('lowpass', 340, 2, .05, .35, a + .035);
  }
  /** A button on a screen's frame, or a finger on its glass. */
  press() { this.hit('bandpass', 1900, 3, .02, .3); this.hit('bandpass', 1300, 4, .025, .2, .06); }
  update(f: Flight | null, s: Systems | null, t: number, seat: boolean) {
    const c = this.c, now = c.currentTime, w = this.was, set = (p: AudioParam, v: number, k = .08) => p.setTargetAtTime(v, now, k), dt = clamp(t - w.t, 0, .1); w.t = t;
    if (!f || !s || f.crashed) { for (const x of [this.hum, this.gyro, this.motor, this.starter, this.fan]) set(x.g.gain, 0); w.canopy = -1; w.power = !!s?.power; this.spin = 0; return; }
    const first = w.canopy < 0, n = Math.max(...f.engines.map((e) => e.n)), here = seat ? 1 : 0, p = s.power ? 1 : 0; if (first) { w.canopy = s.canopy; w.power = s.power; w.hyd = f.hyd; this.spin = p; w.lit = f.engines.map((e) => e.on ? 1 : 0); w.warn = ''; }
    // relays pull in one after another when the current comes, and fall back together when it goes
    if (s.power !== w.power) { if (seat) { if (p) for (const [a, v] of [[0, .9], [.07, .5], [.19, .6], [.42, .35], [.9, .3]]) { this.hit('lowpass', 520, 2, .05, v, a); this.hit('bandpass', 2300, 5, .02, v * .4, a); } else this.hit('lowpass', 420, 2, .07, .9); } w.power = s.power; }
    // gyros need half a minute up, and longer down; fans follow in some seconds
    this.spin = clamp(this.spin + (p ? dt / 22 : -dt / 45)); set(this.gyro.o.frequency, 260 + 1150 * this.spin ** .6); set(this.gyro.g.gain, here * .0045 * clamp(this.spin * 5) * (1 - .6 * n)); set(this.hum.g.gain, here * p * .0035); set(this.fan.g.gain, here * p * .045 * (1 - .4 * n), .9); set(this.fan.f.frequency, p ? 640 : 260, 1.4);
    // the turbine turned by air before it burns: a growl that climbs, igniters ticking, then the fire takes hold
    const k = f.engines.findIndex((e) => e.crank), e = f.engines[k]; set(this.starter.o.frequency, 45 + 300 * (e?.n ?? 0)); set(this.starter.g.gain, e ? here * .018 * clamp(e.n * 12) : 0); if (e && e.on && e.n < .5 && t > w.spark) { w.spark = t + .42; if (seat) this.hit('highpass', 4200, 1, .012, .22); }
    f.engines.forEach((x, i) => { if (x.on && !w.lit[i] && seat) this.hit('lowpass', 85, 1.3, .7, .7, .25, 130); w.lit[i] = x.on ? 1 : 0; });
    // canopy: motor, latches, and the air that fills its rubber seal
    const go = s.canopy !== w.canopy; set(this.motor.g.gain, go ? here * .022 : 0, .05); set(this.motor.o.frequency, 82 + 16 * (1 - s.canopy)); if (!first && go && s.canopy === 0) { this.hit('lowpass', 190, 1.5, .16, 1.1); this.hit('bandpass', 1100, 3, .06, .5, .02); this.hit('lowpass', 260, 1.5, .09, .7, .2); this.hit('bandpass', 2900, .9, 1.3, .16, .35, 1700); } else if (!first && go && w.canopy === 0) { this.hit('bandpass', 2600, .9, .5, .18, 0, 1400); this.hit('lowpass', 230, 1.5, .12, .9, .12); } w.canopy = s.canopy;
    if (f.hyd && !w.hyd && seat && !first) { this.hit('lowpass', 150, 1.4, .18, .6); this.hit('bandpass', 420, 2, .5, .16, .05, 700); } w.hyd = f.hyd;
  }
}
