import { loud } from './sim/reach';
import { spokenIn } from './words';
import { fetchFile } from './files';
import type { Plane } from './planes';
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
 * Engine, wind and tones are synthesised. The two spoken warnings are short recordings, see README.
 * Phone speakers play almost nothing below 400 Hz, so every sound has a part above that.
 */
type Word = 'pullup' | 'bingo';

/** Minutes of narrow speech: at the rate of the speakers it would fill a phone's memory for nothing. */
async function spoken(name: string) {
  const get = async (file: string) => new OfflineAudioContext(1, 1, 22_050).decodeAudioData(await (await fetchFile(file)).arrayBuffer());
  // Half the size, but older iPhones cannot read it.
  return get(`${name}.webm`).catch(() => get(`${name}.mp3`));
}

/**
 * The tearing in the sound of a burner. Small shocks come out of the jet of gas: the pressure leaps up at once and sinks back slowly,
 * uneven in strength, now and then one ten times stronger than the rest (Acoustics Today, July 2013). Even hiss has none of that.
 */
export function shocks(d: Float32Array, hz: number, chance = Math.random) {
  let level = 0, fall = 1, wait = 0, sum = 0;
  for (let i = 0; i < d.length; i++) {
    if (--wait <= 0) {
      const u = chance(), force = 0.25 * Math.min((1 - 0.985 * chance()) ** -0.62, 9);
      wait = -Math.log(1 - 0.999 * u) * hz / 260; level += force; fall = Math.exp(-1 / (hz * (0.0006 + 0.0016 * chance())));
    }
    level *= fall; d[i] = level + (chance() - 0.5) * 0.12; sum += d[i];
  }
  const mean = sum / d.length; let power = 0;
  for (let i = 0; i < d.length; i++) { d[i] -= mean; power += d[i] * d[i]; }
  const k = 0.3 / Math.sqrt(power / d.length); for (let i = 0; i < d.length; i++) d[i] *= k;
}

/** Drops that hit the canopy: about 220 a second, most of them small, each a short dull tap */
export function patter(d: Float32Array, hz: number, chance = Math.random) {
  d.fill(0);
  for (let n = Math.round(d.length / hz * 220); n > 0; n--) {
    const at = Math.floor(chance() * d.length), size = 0.12 + 0.88 * chance() ** 5, turn = 6.283 * (700 + 1700 * chance()) / hz, fall = 1 / (hz * (0.0015 + 0.003 * size));
    for (let i = 0; i < hz * 0.014; i++) d[(at + i) % d.length] += size * Math.sin(i * turn) * Math.exp(-i * fall);
  }
}

/**
 * The tone that tells the angle of attack by ear: beeps a second, 0 for silence, Infinity for a steady tone.
 * F-16: a tone from 15 degrees on with the wheels down. F/A-18: beeps that quicken from 15 to 35 degrees with the flaps half down and
 * from 12 to 32 with them all down, and from 40 to 60 degrees a second of yaw, steady beyond (its handbook, as pilots quote it on
 * the DCS forum; that is the older Hornet, the E is taken to sound alike). How quick the beeps grow is a guess.
 */
export function angleTone(f: Flight, horn: Plane['sound']['horn']) {
  if (!horn || f.onGround || f.speed < 20) return 0;
  const deg = f.alpha * 57.3;
  if (horn === 'f16') return f.gear > 0.5 && deg >= 15 ? Infinity : 0;
  const from = f.flaps > 0.75 ? 12 : 15, high = f.flaps > 0.25 ? (deg - from) / 20 : -1, slew = (Math.abs(f.rates.yaw) * 57.3 - 40) / 20, k = Math.max(high, slew);
  return k < 0 ? 0 : k >= 1 ? Infinity : 1 + 7 * k;
}

/** How far to one side a sound may go: both ears hear even a jet that is straight to the left */
const WIDE = 0.75;

/** Left alone up to 0.7, then bent gently, never past 1 */
export const rounded = (x: number) => { const a = Math.abs(x); return a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3)); };

export class Sound {
  muted = false;
  private ctx?: AudioContext;
  /** The voices on the radio, and the one that is speaking */
  private voices?: AudioBuffer;
  private asked = '';
  private speaker?: AudioBufferSourceNode;
  private clip?: HTMLAudioElement;
  private out!: GainNode;
  /** Sounds that last as long as the flight does. One-off sounds go straight to `out`. */
  private flight!: GainNode;
  private rumble!: GainNode;
  private roar!: GainNode;
  private roarTone!: BiquadFilterNode;
  private crackle!: GainNode;
  private shocks!: AudioBuffer;
  private wind!: GainNode;
  private windTone!: BiquadFilterNode;
  /** What the frame and the helmet let through of the air, and the uneven part of it */
  private hood!: BiquadFilterNode;
  private others!: GainNode; private beside?: StereoPannerNode; private othersTone!: BiquadFilterNode;
  private torn!: GainNode;
  private tornTone!: BiquadFilterNode;
  /** Rain on the canopy; `rain`: how hard it falls, 0 to 1 */
  rain = 0;
  private drops!: GainNode; private dropsTone!: BiquadFilterNode; private sheet!: GainNode;
  private motor!: GainNode;
  private whines: { osc: OscillatorNode; gain: GainNode; pitch: number; level: number }[] = [];
  private warn!: GainNode;
  private warnTone!: OscillatorNode;
  private noise!: AudioBuffer;
  /** The canopy and the helmet take the top off the engine's sound. */
  private canopy!: BiquadFilterNode;
  private engine!: GainNode;
  private cabin!: GainNode;
  private tyres!: GainNode;
  private buffet!: GainNode;
  /** How quickly the shaking beats: slower air, slower lumps */
  private lumps!: AudioParam;
  /** The mask: air drawn through the valve, and let out. `next`: when the next breath is due */
  private breath!: GainNode; private valve!: BiquadFilterNode;
  private next = 0;
  /** The suit that squeezes the legs under load: `full` is how much air is in it, 0 to 1 */
  private suit!: GainNode; private suitTone!: BiquadFilterNode;
  private full = 0; private last = 0;
  private burstOn?: { src: AudioBufferSourceNode; gain: GainNode; outside: boolean };
  private volleys = new Map<number, AudioBuffer>();
  private lit = false;
  private words: Partial<Record<Word, AudioBuffer>> = {};
  private quiet = 0;
  private beep = 0;
  private bingo = false;
  private gear = 0;
  private flaps = 0;
  private flame = 2;
  private growl?: { saw: OscillatorNode; second: OscillatorNode; beat: OscillatorNode; depth: GainNode; tone: BiquadFilterNode; gain: GainNode };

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

  /** Brings the voices of the radio, once the flight is under way. Until they arrive only the words are shown. */
  async tune() {
    const file = spokenIn() === 'uz' ? 'radio-uz' : 'radio';
    if (this.asked === file) return;
    this.asked = file; this.voices = undefined;
    try { const b = await spoken(file); if (this.asked === file) this.voices = b; } catch (e) { console.error(e); if (this.asked === file) this.asked = ''; }
  }

  /** Brings the voices of the story's scenes. Resolves once they are there or cannot be had. */
  private scenes?: AudioBuffer;
  private bringing?: Promise<void>;
  private tales = '';
  async recite() {
    const file = spokenIn() === 'uz' ? 'story-uz' : 'story';
    if (this.tales !== file) { this.tales = file; this.scenes = this.bringing = undefined; }
    await (this.bringing ??= spoken(file).then((b) => { if (this.tales === file) this.scenes = b; }, (e) => { console.error(e); if (this.tales === file) this.bringing = undefined; }));
    // A page opened from a link has not been touched yet: the phone lets no sound out, and the words go on without it.
    if (this.ctx && this.ctx.state !== 'running') await Promise.race([this.ctx.resume().catch(() => {}), new Promise((done) => setTimeout(done, 400))]);
  }
  /** Says one line of a scene. False without its voice */
  tell(from: number, length: number, clear: boolean) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.scenes || this.muted) return false;
    this.speak(from, length, clear, this.scenes);
    return true;
  }

  /** Plays a piece of the radio recording, seconds from its start. The jet steps back a little meanwhile. `clear`: someone in the same cockpit, not on the radio */
  speak(from: number, length: number, clear = false, voices = this.voices) {
    this.hush();
    if (!this.ctx || !voices) return;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = voices; g.gain.value = 1.25;
    src.connect(g).connect(this.out);
    // The set opens and closes with a tick of static.
    const tick = (volume: number) => { if (!this.muted && !clear) this.burst('bandpass', 2600, volume, 0.07, 0.9); };
    src.onended = () => { if (this.speaker === src) { this.speaker = undefined; tick(0.3); } };
    tick(0.22); src.start(0, from, length);
    this.speaker = src;
  }

  /**
   * The same sounds as in the game, but reckoned ahead for a film of so many seconds. `step` is called thirty times a second
   * and does what the game does while flying. Null where the browser cannot stop on the way.
   */
  static async film(live: Sound, seconds: number, step: (s: Sound, at: number, dt: number) => void): Promise<AudioBuffer | null> {
    if (typeof OfflineAudioContext === 'undefined' || !OfflineAudioContext.prototype.suspend) return null;
    const hz = 48_000, ctx = new OfflineAudioContext(2, Math.ceil(seconds * hz), hz), s = new Sound(), dt = 1 / 30;
    s.words = live.words; s.voices = live.voices; s.asked = live.asked;
    s.build(ctx as unknown as AudioContext);
    step(s, 0, dt);
    for (let i = 1; i * dt < seconds - 0.05; i++) void ctx.suspend(i * dt).then(() => { try { step(s, i * dt, dt); } finally { void ctx.resume(); } });
    return ctx.startRendering();
  }

  hush() { const s = this.speaker; this.speaker = undefined; try { s?.stop(); } catch { /* it had ended */ } }

  private build(ctx: AudioContext) {
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -5; limiter.ratio.value = 12; limiter.knee.value = 8;
    limiter.attack.value = 0.004; limiter.release.value = 0.2;
    // The limiter answers in 4 ms, the shocks of a burner are quicker: what still gets past it is rounded off here, where the phone would cut it square.
    const round = ctx.createWaveShaper(), curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) curve[i] = rounded((i / 1024 - 1) * 2);
    round.curve = curve;
    const half = ctx.createGain(); half.gain.value = 0.62; // the curve reaches from -2 to 2; the rest makes up for the limiter, which leaves quiet sounds alone
    limiter.connect(half).connect(round).connect(ctx.destination);
    this.out = ctx.createGain();
    this.out.connect(limiter);
    this.flight = ctx.createGain();
    this.flight.gain.value = 0;
    this.flight.connect(this.out);

    this.canopy = ctx.createBiquadFilter();
    this.canopy.type = 'lowpass'; this.canopy.Q.value = 0.5;
    this.engine = ctx.createGain();
    this.canopy.connect(this.engine).connect(this.flight);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    [this.rumble] = this.hiss('lowpass', 260, 0.5, this.canopy);
    [this.roar, this.roarTone] = this.hiss('bandpass', 700, 0.6, this.canopy);
    this.shocks = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); shocks(this.shocks.getChannelData(0), ctx.sampleRate);
    [this.crackle] = this.hiss('highpass', 180, 0.5, this.canopy, this.shocks);
    this.hood = ctx.createBiquadFilter(); this.hood.type = 'lowpass'; this.hood.Q.value = 0.5; this.hood.connect(this.flight);
    [this.cabin] = this.hiss('bandpass', 1500, 0.5, this.hood);
    [this.tyres] = this.hiss('bandpass', 420, 0.8);
    // Air that breaks away from the wing beats on the tail about eleven times a second.
    const beat = ctx.createGain(), shake = ctx.createOscillator(), depth = ctx.createGain();
    shake.type = 'triangle'; shake.frequency.value = 11; depth.gain.value = 0.9;
    shake.connect(depth).connect(beat.gain); beat.connect(this.flight); shake.start(); this.lumps = shake.frequency;
    [this.buffet] = this.hiss('bandpass', 480, 1.2, beat);
    [this.wind, this.windTone] = this.hiss('bandpass', 1600, 0.4, this.hood);
    // Air that no longer lies smoothly along the jet comes in gusts, a dozen or so a second and no two alike.
    const gusts = ctx.createGain(), sway = ctx.createBufferSource(), slow = ctx.createBiquadFilter(), deep = ctx.createGain();
    sway.buffer = this.noise; sway.loop = true; slow.type = 'lowpass'; slow.frequency.value = 13; slow.Q.value = 0.7; deep.gain.value = 26;
    sway.connect(slow).connect(deep).connect(gusts.gain); gusts.connect(this.hood); sway.start(0, Math.random() * 5);
    [this.torn, this.tornTone] = this.hiss('bandpass', 520, 0.7, gusts);
    const taps = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); patter(taps.getChannelData(0), ctx.sampleRate);
    [this.drops, this.dropsTone] = this.hiss('bandpass', 1300, 0.5, this.flight, taps); [this.sheet] = this.hiss('bandpass', 2100, 0.6);
    this.beside = this.side(0, this.flight); [this.others, this.othersTone] = this.hiss('lowpass', 600, 0.6, this.beside ?? this.flight);
    [this.motor] = this.hiss('bandpass', 900, 9);
    [this.suit, this.suitTone] = this.hiss('bandpass', 3600, 0.8);
    [this.breath, this.valve] = this.hiss('bandpass', 1500, 1.1);
    for (const [pitch, level] of [[1, 0.05], [1.51, 0.028], [2.98, 0.012]]) {
      const [osc, gain] = this.tone('triangle', this.canopy);
      this.whines.push({ osc, gain, pitch, level });
    }
    [this.warnTone, this.warn] = this.tone('square');

    // Until they arrive, or if they never do, the ground alarm stays a tone.
    for (const word of ['pullup', 'bingo'] as const) {
      if (this.words[word]) continue;
      void fetchFile(`voice-${word}.mp3`).then((r) => r.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b)).then((b) => { this.words[word] = b; }).catch(() => {});
    }
  }

  private hiss(type: BiquadFilterType, freq: number, q: number, to: AudioNode = this.flight, what = this.noise): [GainNode, BiquadFilterNode] {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = what; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f).connect(g).connect(to);
    src.start(0, Math.random() * 5);
    return [g, f];
  }

  private tone(type: OscillatorType, to: AudioNode = this.flight): [OscillatorNode, GainNode] {
    const osc = this.ctx!.createOscillator(), gain = this.ctx!.createGain();
    osc.type = type; gain.gain.value = 0;
    osc.connect(gain).connect(to);
    osc.start();
    return [osc, gain];
  }

  /** `strain`: how hard the pilot fights the load. `pass`: the listener stands `far` metres off and the jet comes nearer at `coming` m/s. */
  update(f: Flight, voice: Plane['sound'], active: boolean, outside: boolean, strain = 0, pass?: { far: number; coming: number; silent?: boolean; boom?: boolean }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const set = (p: AudioParam, v: number, k = 0.08) => p.setTargetAtTime(v, t, k);
    set(this.out.gain, this.muted ? 0 : 1, 0.02);
    // An engine idling on a quiet field would be lost in a phone's speaker beside full thrust: the ear opens up for it, and so does this.
    const still = 1 + 0.9 * (1 - f.rpm) * Math.max(0, 1 - f.speed / 70);
    set(this.flight.gain, active ? (this.speaker ? 0.62 : 1) * (outside ? 0.29 : 0.46) * still : 0); // room under the limiter: full thrust is louder than idle, the burner louder still, and a blast louder than both
    if (!active) { this.seeker(null); set(this.breath.gain, 0, 0.05); set(this.suit.gain, 0, 0.05); this.full = 0; return; }
    if (outside) { set(this.breath.gain, 0, 0.05); this.next = 0; } else this.breathe(strain);
    // The valve lets air into the suit from about two G on, with a rush as long as the load grows, and lets it out in a softer sigh.
    const past = Math.min(Math.max(t - this.last, 0), 0.1), was = this.full; this.last = t;
    this.full += (Math.min(Math.max((f.load - 2) / 6, 0), 1) - was) * (1 - Math.exp(-past * 5));
    const flow = past > 0 ? (this.full - was) / past : 0;
    set(this.suit.gain, outside ? 0 : flow > 0 ? Math.min(0.55, flow * 0.75) + 0.035 * this.full : Math.min(0.3, -flow * 0.35) + 0.035 * this.full, 0.05);
    set(this.suitTone.frequency, flow >= 0 ? 3300 + 1300 * this.full : 2100, 0.06);

    const ab = f.afterburner, thin = f.density / 1.225, n = (f.turning(0) + f.turning(1)) / 2, running = f.fuel > 0 ? 0.35 * Math.min(n * 6, 1) + 0.65 * n : 0.06;
    // From the ground: higher while it comes, lower once it has gone; the fan is heard ahead of the jet, the roar behind it.
    const doppler = pass ? Math.min(2, 340 / (340 - Math.min(pass.coming, 200))) : 1, ahead = pass ? pass.coming / Math.max(f.speed, 30) : 0;
    if (pass?.boom && !this.muted) { this.burst('lowpass', 900, 3, 0.22, 0.6); this.burst('lowpass', 900, 2.6, 0.3, 0.6, 0.11); this.burst('lowpass', 160, 1.4, 2.2, 0.6, 0.15); }
    // Loudest 125 degrees off the nose. Ahead of it a flying jet is about 3 dB weaker at cruise power (F-35 flyovers measured by
    // Brigham Young University); more with the burner, and weaker again straight behind: those two are guesses.
    const turn = Math.acos(Math.min(1, Math.max(-1, ahead))) * 57.3, lobe = pass ? 10 ** (-(turn < 125 ? (3 + 5 * f.afterburner) * ((125 - turn) / 125) ** 1.5 : 4 * ((turn - 125) / 55) ** 2) / 20) : 1;
    const near = pass?.silent ? 0 : pass ? Math.min(1.5, (70 / Math.max(pass.far, 20)) ** 0.7) : 1;
    set(this.canopy.frequency, pass ? 1500 + 12_000 * Math.min(1, 60 / pass.far) : outside ? 14_000 : 1900);
    // In flight the pilot hears the air outside and the air blown into the cabin before the engine, which is far behind and leaves its noise there.
    // Thin air carries less sound. An engine without fuel winds down to a whisper.
    set(this.engine.gain, (outside ? 1.35 : 1.05 - 0.37 * Math.min(f.speed / 150, 1)) * thin ** 0.6 * running * near, f.fuel > 0 ? 0.08 : 1.2);
    set(this.cabin.gain, outside ? 0 : 0.17 * f.power);
    set(this.tyres.gain, f.onGround ? (pass ? 0.2 * near : 0.7) * Math.min(f.speed / 75, 1) ** 1.3 : 0);
    set(this.lumps, 11 * Math.min(1.1, Math.max(0.5, f.speed / 130)));
    set(this.buffet.gain, f.onGround ? 0 : (1.1 * f.wash + 0.7 * f.doors * Math.min(1.2, thin * (f.speed / 200) ** 2)) * (pass ? 0 : 1) + 1.2 * Math.min(1, Math.max(0, f.alpha - (f.spec.ride?.buffet[0] ?? 0.2)) / 0.12) * Math.min(1, thin * (f.speed / 120) ** (2 - Math.min(1, Math.max(0, f.alpha - 0.38) / 0.17))) * (pass ? 0.3 * near : 1));
    // Lighting the burner is an event: a thump, then the roar.
    if (ab > 0.02 && !this.lit) { this.lit = true; if (!this.muted) this.burst('lowpass', outside ? 1500 : 1000, (outside ? 1.1 : 1.2) * thin ** 0.6, 0.55); }
    else if (ab < 0.005) this.lit = false;
    set(this.rumble.gain, (0.3 + 0.5 * f.rpm + 0.85 * ab) * voice.roar * lobe);
    set(this.roar.gain, (0.09 + voice.idle * (1 - f.rpm) + 0.3 * f.rpm + 0.42 * ab) * voice.roar * lobe);
    set(this.roarTone.frequency, (520 + 500 * f.rpm) * voice.tone * doppler);
    // It begins at full dry power and is strongest behind the jet.
    set(this.crackle.gain, (0.12 * Math.max(0, f.rpm - 0.8) / 0.2 + (outside ? 1.15 : 0.7) * ab) * voice.roar / 1.4 * (1 - 0.75 * Math.max(0, ahead)));
    for (const w of this.whines) {
      set(w.osc.frequency, (90 + 530 * n + 1300 * f.rpm) * w.pitch * voice.whine * doppler);
      set(w.gain.gain, w.level * voice.fan * (1 - 0.45 * f.rpm) * (1 + ahead));
    }

    const air = Math.min(thin / 0.93 * (f.speed / 260) ** 1.6, 1.5);
    set(this.wind.gain, (pass ? 0.8 * near : outside ? 1 : 1.4) * (0.55 * air + (f.airbrake * 0.18 + f.gear * 0.12) * Math.min(f.speed / 90, 1) * (f.onGround ? 0.4 : 1)));
    set(this.windTone.frequency, (outside ? 900 + 1500 * air : 700 + 700 * air) * doppler);
    // In a jet cockpit most of the noise lies between 300 and 2,400 Hz (US Army measurements of 1970, AD0705964). A passenger in an F-15D
    // heard the wind turn into a turbulent sound at high G; wheels and brake in the airflow are heard as well. How much is a guess.
    set(this.hood.frequency, outside ? 18_000 : 2000);
    const pull = f.onGround ? 0 : Math.min(1, Math.max(0, Math.abs(f.load) - 2.5) / 5), out = Math.min(1, f.speed / 95) ** 2;
    set(this.torn.gain, (pass ? 0.4 * near : outside ? 0.6 : 1) * (1.1 * pull * Math.min(air, 1) + (0.4 * f.gear + 0.55 * f.airbrake) * out * (f.onGround ? 0.4 : 1)), 0.12);
    set(this.tornTone.frequency, 480 + 260 * Math.max(pull, f.airbrake));

    // Standing still single drops are heard on the canopy. The faster it flies the more of them it meets, until they run into one hiss. Set by judgement.
    const swift = Math.min(1, f.speed / 110), beaten = outside ? 0 : this.rain;
    set(this.drops.gain, beaten * (0.35 + 0.35 * swift) * (1 - 0.55 * Math.min(1, f.speed / 260)), 0.2);
    set(this.dropsTone.frequency, 1300 + 900 * swift);
    set(this.sheet.gain, beaten * 0.42 * swift ** 1.5, 0.2);

    // Hydraulics while the gear or the flaps travel
    const travel = Math.abs(f.gear - this.gear) + Math.abs(f.flaps - this.flaps) > 1e-5;
    this.gear = f.gear; this.flaps = f.flaps;
    // The little starter turbine howls until the engine carries itself.
    const starter = f.starting && Math.min(f.turning(0), 1) < 0.6 || (f.starting && f.spool[0] === 1 && f.turning(1) < 0.6);
    set(this.motor.gain, travel ? (pass ? 0.3 * near : 1.1) : starter ? 0.5 : 0);
    const flame = Number(f.spool[0] > 0.3) + Number(f.spool[1] > 0.3);
    if (flame > this.flame && f.starting) this.burst('lowpass', 420, 1.6, 0.9);
    this.flame = flame;

    // Stall: fast beeps. Ground ahead: a voice. Fuel only just enough for the way home: the voice, once.
    const spoken = !!this.words.pullup && !this.speaker; // while the radio talks, the tone warns instead
    if (f.pullUp && !pass) this.say('pullup', 0.25);
    if (!f.lowFuel) this.bingo = false;
    else if (!this.bingo && !f.onGround && !pass && this.say('bingo', 0.5)) this.bingo = true;
    const horn = pass || f.stalling || f.pullUp ? 0 : angleTone(f, voice.horn);
    this.beep = horn && horn < 99 ? (this.beep + horn * past) % 1 : 0;
    this.warnTone.frequency.setValueAtTime(f.stalling ? 880 : horn ? (voice.horn === 'f16' ? 500 : 900) : (f.wheelsForgotten || f.tooFast) && !f.pullUp ? 620 : Math.floor(t * 4) % 2 ? 1150 : 760, t);
    set(this.warn.gain, pass ? 0 : f.stalling ? (Math.floor(t * 8) % 2 ? 0.1 : 0) : horn ? (this.beep < 0.5 ? 0.055 : 0) : f.pullUp && !spoken ? 0.1 : (f.wheelsForgotten || f.tooFast) && !f.pullUp ? (Math.floor(t * 3) % 2 ? 0.07 : 0) : 0, 0.008);
  }

  /** One warning at a time, with a pause after each, and never over the radio. */
  private say(word: Word, pause: number) {
    const ctx = this.ctx!, words = this.words[word];
    if (!words || ctx.state !== 'running' || this.speaker || ctx.currentTime < this.quiet) return false;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = words; g.gain.value = 1.5;
    src.connect(g).connect(this.flight);
    src.start();
    this.quiet = ctx.currentTime + words.duration + pause;
    return true;
  }

  /** One breath ahead at a time. Calm it is hardly noticed; under load the air is held for three seconds and changed in one gasp. */
  private breathe(strain: number) {
    const t = this.ctx!.currentTime;
    // A hard pull does not wait for the end of a calm breath.
    if (strain > 0.45 && this.next - t > 3.1) this.next = t;
    if (t < this.next) return;
    const g = this.breath.gain, tone = this.valve.frequency, hard = strain > 0.45, k = Math.min(1, strain);
    const part = (at: number, length: number, volume: number, from: number, to: number) => {
      g.setTargetAtTime(volume, at, length * 0.22); g.setTargetAtTime(0, at + length * 0.62, length * 0.16);
      tone.setTargetAtTime(from, at, 0.01); tone.setTargetAtTime(to, at + 0.03, length * 0.4);
    };
    g.cancelScheduledValues(t); tone.cancelScheduledValues(t);
    if (hard) { part(t, 0.32, 1.0 + 1.0 * k, 900, 620); part(t + 0.36, 0.42, 0.9 + 0.8 * k, 1500, 2100); this.next = t + 3; }
    else { part(t, 1.1, 0.3 + 0.9 * k, 1500, 1900); part(t + 1.5, 1.2, 0.22 + 0.8 * k, 950, 700); this.next = t + 4.4 - 1.4 * k; }
  }

  /** A switch or a lever under the glove */
  click() {
    if (!this.ctx) return;
    this.burst('bandpass', 3400, 1.3, 0.028, 1.2); this.burst('bandpass', 1300, 0.9, 0.05, 1.5);
  }

  /** The legs fall into their locks, one just after the other */
  lockGear(outside: boolean) {
    if (!this.ctx) return;
    const k = outside ? 0.3 : 0.8;
    for (const [late, loud] of [[0, 1], [0.13, 0.75], [0.31, 0.9]]) { this.burst('lowpass', 520, 1.9 * k * loud, 0.17, 0.9, late); this.burst('bandpass', 1450, 0.7 * k * loud, 0.06, 2, late); }
  }

  /** Metal drags along the concrete: called again and again for as long as it does */
  scrape(outside: boolean) {
    if (!this.ctx) return;
    const k = (outside ? 0.45 : 0.8) * (0.8 + Math.random() * 0.4);
    this.burst('bandpass', 700 + Math.random() * 500, 1.6 * k, 0.24, 3); this.burst('bandpass', 2900 + Math.random() * 900, 0.8 * k, 0.2, 7); this.burst('lowpass', 240, 1.1 * k, 0.24, 0.9);
  }

  /** A joint in the runway under one of the wheels */
  joint(force: number, outside: boolean) {
    if (!this.ctx) return;
    const k = outside ? 0.2 : 0.8;
    this.burst('lowpass', 620, 2.4 * force * k, 0.12, 1.1); this.burst('bandpass', 1050, 0.9 * force * k, 0.05, 1);
  }

  /** A place between the left ear and the right one; very old phones have none, there the sound comes from the middle */
  private side(at: number, to: AudioNode) {
    const p = this.ctx!.createStereoPanner?.(); if (!p) return undefined;
    p.pan.value = at * WIDE; p.connect(to); return p;
  }

  private burst(type: BiquadFilterType, freq: number, volume: number, length: number, q = 0.7, late = 0, side = 0) {
    const ctx = this.ctx!, t = ctx.currentTime + late;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise; src.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(freq * 0.45, t + length);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    src.connect(f).connect(g).connect((side && this.side(side, this.out)) || this.out);
    src.start(t, Math.random());
    src.stop(t + length);
  }

  /**
   * Each main wheel chirps as it is spun up, one a moment after the other, then the legs take the weight. In the cockpit the thump
   * comes through the frame and the chirp hardly at all. `far`: metres to somebody who stands beside the runway
   */
  touchdown(sinkRate: number, outside = true, far = 0) {
    if (!this.ctx) return;
    const late = far / 340, k = outside ? 0.65 * Math.min(1, (90 / Math.max(far, 1)) ** 0.7) : 0.34, hard = Math.min(0.5 + sinkRate * 0.25, 1.6);
    for (const [at, hz, loud] of [[0, 2300, 1], [0.075, 2050, 0.8]]) { this.burst('bandpass', hz, 2.2 * k * loud, 0.2, 6, late + at); this.burst('highpass', 2600, 0.35 * k * loud, 0.12, 0.7, late + at); }
    for (const at of [0.02, 0.1]) this.burst('lowpass', outside ? 700 : 420, hard * (outside ? 0.8 * k : 1), 0.32, 0.8, late + at);
  }

  /** Target practice: a balloon bursts */
  pop() {
    if (!this.ctx) return;
    this.burst('bandpass', 1500, 1.6, 0.16, 0.8); this.burst('highpass', 2600, 0.5, 0.3);
  }

  /**
   * The nearest of the other jets (`Others`). Outside it roars past; through the canopy, over the pilot's own noise, only one that comes
   * really close is heard, as a dull rush. How much the canopy and the helmet take away is a guess.
   */
  neighbour(loud: number, pitch: number, outside: boolean, side = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.beside?.pan.setTargetAtTime(side * WIDE, t, 0.05);
    this.others.gain.setTargetAtTime(loud * (outside ? 3.6 : 2.6), t, 0.03);
    this.othersTone.frequency.setTargetAtTime(Math.min((outside ? 1500 : 480) * pitch * (0.35 + 0.65 * loud), 9000), t, 0.05);
  }

  /** A round of the gun bursts on another jet: a dull knock, hardly heard beyond a few hundred metres */
  round(far: number) {
    if (!this.ctx) return;
    const k = loud(far);
    this.burst('lowpass', 620, 0.9 * k, 0.2); this.burst('bandpass', 1300, 0.35 * k * k, 0.07);
  }

  /**
   * The gun fires so fast that the shots run together into one tearing growl, whose pitch is the pace of the shots.
   * Inside it comes through the frame of the jet, dull and close; outside it is sharp and leaves an echo.
   */
  gun(firing: boolean, rate: number, outside: boolean) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    if (firing && !this.burstOn) {
      const src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), body = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = this.shots(rate); src.loop = true;
      // The barrels come up to speed in a third of a second.
      src.playbackRate.setValueAtTime(0.55, t); src.playbackRate.linearRampToValueAtTime(1, t + 0.3);
      tone.type = 'lowpass'; tone.frequency.value = outside ? 7500 : 1900;
      body.type = 'peaking'; body.frequency.value = outside ? 900 : 620; body.Q.value = 0.9; body.gain.value = 7;
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(outside ? 1.1 : 1.3, t + 0.03);
      src.connect(tone).connect(body).connect(gain).connect(this.out);
      src.start(t, Math.random());
      this.burstOn = { src, gain, outside };
    } else if (!firing && this.burstOn) {
      const { src, gain, outside: out } = this.burstOn;
      gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(0, t, 0.015);
      src.stop(t + 0.15);
      this.burstOn = undefined;
      // Barrels running down, and the echo from the ground
      this.burst('bandpass', 1300, 0.35, 0.55, 6);
      this.burst('lowpass', 900, out ? 1.1 : 0.35, out ? 0.9 : 0.3);
    }
  }

  /** A second and more of single shots, no two quite the same */
  private shots(rate: number) {
    const known = this.volleys.get(rate);
    if (known) return known;
    const ctx = this.ctx!, hz = ctx.sampleRate, n = Math.round(rate * 1.4), step = hz / rate;
    const buffer = ctx.createBuffer(1, Math.round(n * step), hz), d = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) {
      const from = Math.round(i * step + (Math.random() - 0.5) * step * 0.06), loud = 0.8 + Math.random() * 0.35;
      for (let k = 0; k < step * 2.5; k++) {
        const s = k / hz, crack = (Math.random() * 2 - 1) * Math.exp(-s * 420), thud = Math.sin(2 * Math.PI * 170 * s) * Math.exp(-s * 160);
        d[(from + k + d.length) % d.length] += loud * (0.6 * crack + 0.4 * thud);
      }
    }
    this.volleys.set(rate, buffer);
    return buffer;
  }

  /** Target practice: a party rocket leaves */
  whoosh(far = 0, side = 0) {
    if (!this.ctx) return;
    const k = loud(far);
    this.burst('bandpass', 750, 1.5 * k, 0.9, 0.6, 0, side); this.burst('highpass', 3200, 0.35 * k * k, 0.6, 0.7, 0, side);
  }

  /** A pair of flares leaves its boxes: a dry thump in the floor, then the hiss as they catch fire */
  flare() {
    if (!this.ctx) return;
    this.burst('lowpass', 240, 1.5, 0.12); this.burst('bandpass', 1100, 0.7, 0.07); this.burst('highpass', 2600, 0.16, 0.5);
  }

  /** Something blows up so many metres away. Call it when the sound arrives (`reach`): the further, the quieter and the duller */
  blast(big: boolean, far = 0, side = 0) {
    if (!this.ctx) return;
    const k = loud(far);
    this.burst('lowpass', 200 + 220 * k, (big ? 2.6 : 1.2) * k, 3.2, 0.7, 0, side); if (k > 0.2) this.burst('lowpass', 1500, (big ? 1.1 : 0.4) * k * k, 0.8, 0.7, 0, side);
  }

  /** Thunder from so many metres away: it comes later, and the further the duller */
  thunder(far: number) {
    if (!this.ctx) return;
    const late = Math.min(26, far / 340), near = Math.max(0.15, 1 - far / 14_000);
    this.burst('lowpass', 90 + 260 * near, 0.5 + 1.1 * near, 4.5, 0.6, late); this.burst('lowpass', 130, 0.7 * near + 0.25, 6, 0.5, late + 1.1);
  }

  /** Two quick notes: a missile is coming */
  lock() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(1180, t); o.frequency.setValueAtTime(880, t + 0.05);
    g.gain.setValueAtTime(0.09, t); g.gain.setValueAtTime(0.09, t + 0.09); g.gain.linearRampToValueAtTime(0, t + 0.1);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.11);
  }

  /** Somebody's radar rests on the player: one low note, again and again */
  spike() { this.note([620], 0.09, 0.06); }

  /** The radar holds the jet: two rising notes */
  held() { this.note([900, 1250], 0.07, 0.05); }

  private note(pitches: number[], length: number, volume: number) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), all = length * pitches.length;
    o.type = 'square'; pitches.forEach((p, i) => o.frequency.setValueAtTime(p, t + i * length));
    g.gain.setValueAtTime(volume, t); g.gain.setValueAtTime(volume, t + all - 0.01); g.gain.linearRampToValueAtTime(0, t + all);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + all + 0.01);
  }

  /**
   * What a heat seeker hears, in the helmet: a low hoarse growl while it only smells the sky, higher and firmer as it finds the jet,
   * a clear high tone once it holds. `level` 0 to 1; null shuts it off.
   */
  seeker(level: number | null) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.growl) {
      if (level === null) return;
      const saw = ctx.createOscillator(), second = ctx.createOscillator(), beat = ctx.createOscillator(), depth = ctx.createGain(), wave = ctx.createGain(), tone = ctx.createBiquadFilter(), gain = ctx.createGain();
      saw.type = second.type = 'sawtooth'; beat.type = 'square'; tone.type = 'bandpass'; tone.Q.value = 1.6; gain.gain.value = 0;
      beat.connect(depth).connect(wave.gain); saw.connect(wave); second.connect(wave); wave.connect(tone).connect(gain).connect(this.out);
      for (const o of [saw, second, beat]) o.start();
      this.growl = { saw, second, beat, depth, tone, gain };
    }
    const t = ctx.currentTime, k = level ?? 0, on = k >= 1, w = this.growl, pitch = on ? 760 : 105 + 190 * k;
    w.saw.frequency.setTargetAtTime(pitch, t, 0.04); w.second.frequency.setTargetAtTime(pitch * 1.013, t, 0.04); w.beat.frequency.setTargetAtTime(on ? 46 : 19 + 14 * k, t, 0.05);
    w.depth.gain.setTargetAtTime(on ? 0.18 : 0.55, t, 0.03); w.tone.frequency.setTargetAtTime(on ? 1500 : 420 + 500 * k, t, 0.05);
    w.gain.gain.setTargetAtTime(level === null || this.muted ? 0 : (on ? 0.085 : 0.05 + 0.03 * k) * (this.speaker ? 0.5 : 1), t, 0.04);
  }

  /** The bay's piston pushes a missile out: a hard knock in the floor */
  eject() {
    if (!this.ctx) return;
    this.burst('lowpass', 190, 2.4, 0.2); this.burst('bandpass', 900, 0.8, 0.06); this.burst('highpass', 2400, 0.25, 0.25);
  }

  /** Its motor lights: a crack, then a tearing roar that runs away ahead */
  ignite(outside: boolean) {
    if (!this.ctx) return;
    const k = outside ? 1.3 : 1;
    this.burst('lowpass', 900, 2.6 * k, 0.16); this.burst('bandpass', outside ? 1500 : 850, 2.3 * k, 1.5, 0.5, 0.02); this.burst('lowpass', 420, 2.0 * k, 2.3, 0.7, 0.02); this.burst('highpass', 3000, 0.5 * k, 0.9, 0.7, 0.02);
  }

  /** Another jet tears past, wing to wing */
  pass() {
    if (!this.ctx) return;
    this.burst('bandpass', 1900, 1.9, 0.75, 0.5); this.burst('lowpass', 500, 2.4, 1.0);
  }

  /** A ring flown through or a place reached: two rising notes. Missed: one that falls */
  chime(good: boolean) {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const [i, hz] of (good ? [880, 1320] : [330, 247]).entries()) {
      const t = ctx.currentTime + i * 0.09, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.3);
    }
  }

  /** The bay doors and the hooks that let a bomb go */
  clunk() {
    if (!this.ctx) return;
    this.burst('lowpass', 320, 1.5, 0.22); this.burst('bandpass', 1500, 0.4, 0.08);
  }

  crash() {
    if (!this.ctx) return;
    this.burst('lowpass', 2600, 2, 2.4);
    this.burst('bandpass', 1200, 1.6, 0.6);
  }
}
