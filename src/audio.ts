import type { Flight } from './sim/flight';

/** A silent looping clip. While it plays, an iPhone does not mute the game with the silent switch. */
function silentClip() {
  const n = 8000, bytes = new Uint8Array(44 + n).fill(128), v = new DataView(bytes.buffer);
  const tag = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF'); v.setUint32(4, 36 + n, true); tag(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  tag(36, 'data'); v.setUint32(40, n, true);
  const audio = new Audio(URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })));
  audio.loop = true;
  audio.setAttribute('playsinline', '');
  return audio;
}

/**
 * Engine, wind and warnings are synthesised, so there is nothing to download.
 * Phone speakers play almost nothing below 400 Hz, so every sound has a part above that.
 */
export class Sound {
  muted = false;
  private ctx?: AudioContext;
  private clip?: HTMLAudioElement;
  private out!: GainNode;
  /** Sounds that last as long as the flight does. One-off sounds go straight to `out`. */
  private flight!: GainNode;
  private rumble!: GainNode;
  private roar!: GainNode;
  private roarTone!: BiquadFilterNode;
  private crackle!: GainNode;
  private wind!: GainNode;
  private windTone!: BiquadFilterNode;
  private motor!: GainNode;
  private whines: { osc: OscillatorNode; gain: GainNode; pitch: number; level: number }[] = [];
  private warn!: GainNode;
  private warnTone!: OscillatorNode;
  private noise!: AudioBuffer;
  private gear = 0;
  private flaps = 0;

  /** Must be called from a tap: phones refuse to start sound at any other time. */
  start() {
    if (!this.ctx) {
      // An iPhone treats page sound like a ringtone and mutes it with the silent switch, unless told it is a game's own sound.
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      try { if (session) session.type = 'playback'; } catch { /* older iOS */ }
      // The setting may not reach a page inside another app's frame, so the clip plays as well.
      const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
      if (apple) this.clip = silentClip();
      try { this.build(new AudioContext()); } catch { return; }
    }
    // iOS suspends or interrupts sound after a call or a switch to another app.
    if (this.ctx!.state !== 'running') void this.ctx!.resume().catch(() => {});
    if (this.clip?.paused) void this.clip.play().catch(() => {});
  }

  sleep() { this.clip?.pause(); }

  private build(ctx: AudioContext) {
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.ratio.value = 12; limiter.knee.value = 8;
    limiter.attack.value = 0.004; limiter.release.value = 0.2;
    limiter.connect(ctx.destination);
    this.out = ctx.createGain();
    this.out.connect(limiter);
    this.flight = ctx.createGain();
    this.flight.gain.value = 0;
    this.flight.connect(this.out);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    [this.rumble] = this.hiss('lowpass', 260, 0.5);
    [this.roar, this.roarTone] = this.hiss('bandpass', 700, 0.6);
    [this.crackle] = this.hiss('bandpass', 1500, 0.5);
    [this.wind, this.windTone] = this.hiss('bandpass', 1600, 0.4);
    [this.motor] = this.hiss('bandpass', 900, 9);
    for (const [pitch, level] of [[1, 0.05], [1.51, 0.028], [2.98, 0.012]]) {
      const [osc, gain] = this.tone('triangle');
      this.whines.push({ osc, gain, pitch, level });
    }
    [this.warnTone, this.warn] = this.tone('square');
  }

  private hiss(type: BiquadFilterType, freq: number, q: number): [GainNode, BiquadFilterNode] {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f).connect(g).connect(this.flight);
    src.start(0, Math.random() * 2);
    return [g, f];
  }

  private tone(type: OscillatorType): [OscillatorNode, GainNode] {
    const osc = this.ctx!.createOscillator(), gain = this.ctx!.createGain();
    osc.type = type; gain.gain.value = 0;
    osc.connect(gain).connect(this.flight);
    osc.start();
    return [osc, gain];
  }

  update(f: Flight, active: boolean, outside: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const set = (p: AudioParam, v: number, k = 0.08) => p.setTargetAtTime(v, t, k);
    set(this.out.gain, this.muted ? 0 : 1, 0.02);
    set(this.flight.gain, active ? 1 : 0);
    if (!active) return;

    const near = outside ? 1.4 : 1, ab = f.afterburner;
    set(this.rumble.gain, (0.3 + 0.5 * f.rpm + 0.5 * ab) * near);
    set(this.roar.gain, (0.09 + 0.3 * f.rpm + 0.35 * ab) * near);
    set(this.roarTone.frequency, 520 + 500 * f.rpm);
    set(this.crackle.gain, ab * 0.45 * near);
    for (const w of this.whines) {
      set(w.osc.frequency, (620 + 1300 * f.rpm) * w.pitch);
      set(w.gain.gain, w.level * (1 - 0.45 * f.rpm) * near);
    }

    const air = Math.min((f.speed / 260) ** 2, 1.2);
    set(this.wind.gain, 0.28 * air + (f.airbrake * 0.18 + f.gear * 0.12) * Math.min(f.speed / 90, 1) * (f.onGround ? 0.4 : 1));
    set(this.windTone.frequency, 900 + 1500 * air);

    // Hydraulics while the gear or the flaps travel
    const travel = Math.abs(f.gear - this.gear) + Math.abs(f.flaps - this.flaps) > 1e-5;
    this.gear = f.gear; this.flaps = f.flaps;
    set(this.motor.gain, travel ? 1.1 : 0);

    // Stall: fast beeps. Ground ahead: a slower two-tone alarm.
    const sinking = !f.onGround && f.vel.y < -12 && f.heightAboveGround / -f.vel.y < 9;
    this.warnTone.frequency.setValueAtTime(f.stalling ? 880 : Math.floor(t * 4) % 2 ? 1150 : 760, t);
    set(this.warn.gain, f.stalling ? (Math.floor(t * 8) % 2 ? 0.1 : 0) : sinking ? 0.1 : 0, 0.008);
  }

  private burst(type: BiquadFilterType, freq: number, volume: number, length: number, q = 0.7) {
    const ctx = this.ctx!, t = ctx.currentTime;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise; src.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(freq * 0.45, t + length);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, Math.random());
    src.stop(t + length);
  }

  /** Tyres squeal, then the gear thumps. */
  touchdown(sinkRate: number) {
    if (!this.ctx) return;
    this.burst('bandpass', 2300, 2.2, 0.4, 5);
    this.burst('lowpass', 700, Math.min(0.5 + sinkRate * 0.25, 1.6), 0.35);
  }

  crash() {
    if (!this.ctx) return;
    this.burst('lowpass', 2600, 2, 2.4);
    this.burst('bandpass', 1200, 1.6, 0.6);
  }
}
