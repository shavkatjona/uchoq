import type { Flight } from './sim/flight';

/** Engine, wind and warnings are synthesised, so there is nothing to download. */
export class Sound {
  muted = false;
  private ctx?: AudioContext;
  private master!: GainNode;
  private rumble!: GainNode;
  private rumbleTone!: BiquadFilterNode;
  private whine!: OscillatorNode;
  private whineGain!: GainNode;
  private wind!: GainNode;
  private warn!: GainNode;
  private noise!: AudioBuffer;

  /** Must be called from a tap. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    let ctx: AudioContext;
    try { ctx = new AudioContext(); } catch { return; }
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    [this.rumble, this.rumbleTone] = this.hiss('lowpass', 200);
    [this.wind] = this.hiss('bandpass', 900);
    this.whine = ctx.createOscillator();
    this.whine.type = 'triangle';
    this.whineGain = ctx.createGain();
    this.whineGain.gain.value = 0;
    this.whine.connect(this.whineGain).connect(this.master);
    this.whine.start();
    const beep = ctx.createOscillator();
    beep.type = 'square'; beep.frequency.value = 820;
    this.warn = ctx.createGain(); this.warn.gain.value = 0;
    beep.connect(this.warn).connect(this.master);
    beep.start();
  }

  private hiss(type: BiquadFilterType, freq: number): [GainNode, BiquadFilterNode] {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return [g, f];
  }

  update(f: Flight, active: boolean, outside: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const set = (p: AudioParam, v: number, k = 0.08) => p.setTargetAtTime(v, t, k);
    set(this.master.gain, active && !this.muted ? 0.7 : 0);
    if (!active) return;
    const near = outside ? 1.5 : 1;
    set(this.rumble.gain, (0.12 + 0.3 * f.rpm + 0.5 * f.afterburner) * near);
    set(this.rumbleTone.frequency, 120 + 380 * f.rpm + 500 * f.afterburner);
    set(this.whine.frequency, 500 + 1500 * f.rpm);
    set(this.whineGain.gain, 0.012 + 0.012 * f.rpm);
    set(this.wind.gain, Math.min((f.speed / 300) ** 2 * 0.35 + f.airbrake * 0.05 + f.gear * f.speed / 2500, 0.4));
    set(this.warn.gain, f.stalling && Math.floor(t * 6) % 2 ? 0.06 : 0, 0.01);
  }

  burst(freq: number, volume: number, length: number) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise;
    f.type = 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(volume, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + length);
    src.connect(f).connect(g).connect(this.master);
    src.start(0, Math.random(), length);
  }
}
