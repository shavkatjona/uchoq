import { tgPhone } from './telegram';

// Writes pictures and sound into an MP4 file on the player's own device. Every picture is drawn for the file, however long it takes,
// so the film is smooth even where the game itself is not.

export interface Wish { width: number; height: number; rate: number }

/** What packs the file comes after the menu stands: few save a film, and it would only hold up the start. Called early, so that a release in between cannot take it away. */
export const muxing = () => import('mp4-muxer');

/** The best codecs first: H.264 opens everywhere, VP9 where a browser has no H.264 */
const VIDEO = [['avc', 'avc1.64002a'], ['avc', 'avc1.640028'], ['avc', 'avc1.4d0028'], ['avc', 'avc1.42e028'], ['vp9', 'vp09.00.41.08'], ['vp9', 'vp09.00.40.08']] as const;
const AUDIO = [['aac', 'mp4a.40.2'], ['opus', 'opus']] as const;

export const canFilm = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

/** The nearest thing this device can write to what is wished for */
async function videoPlan(w: Wish) {
  for (const rate of w.rate > 30 ? [w.rate, 30] : [w.rate]) for (const [kind, codec] of VIDEO) {
    const config: VideoEncoderConfig = { codec, width: w.width, height: w.height, framerate: rate, bitrate: w.width * w.height * rate * (rate > 30 ? 0.19 : 0.26), latencyMode: 'quality', ...(kind === 'avc' ? { avc: { format: 'avc' as const } } : {}) };
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) return { kind, config, rate }; } catch { /* the next one */ }
  }
  throw new Error('no video encoder');
}
async function audioPlan(sound: AudioBuffer) {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const [kind, codec] of AUDIO) {
    const config: AudioEncoderConfig = { codec, sampleRate: sound.sampleRate, numberOfChannels: sound.numberOfChannels, bitrate: 192_000 };
    try { if ((await AudioEncoder.isConfigSupported(config)).supported) return { kind, config }; } catch { /* the next one */ }
  }
  return null;
}

/**
 * `draw(at, step)` paints the picture for one second of the film and returns it. `sound` is as long as the film.
 * Gives null if `stopped` turns true meanwhile.
 */
export async function makeMovie(wish: Wish, seconds: number, sound: AudioBuffer | null, draw: (at: number, step: number) => HTMLCanvasElement, progress: (k: number) => void, stopped: () => boolean) {
  const { ArrayBufferTarget, Muxer } = await muxing();
  const { kind, config, rate } = await videoPlan(wish), voice = sound && await audioPlan(sound);
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target, fastStart: 'in-memory', firstTimestampBehavior: 'offset',
    video: { codec: kind, width: wish.width, height: wish.height, frameRate: rate },
    ...(voice ? { audio: { codec: voice.kind, sampleRate: sound!.sampleRate, numberOfChannels: sound!.numberOfChannels } } : {}),
  });
  let failed: unknown = null;
  const video = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { failed = e; } });
  video.configure(config);
  const breathe = () => new Promise<void>((done) => setTimeout(done, 0));
  try {
    if (voice) {
      const audio = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { failed = e; } });
      audio.configure(voice.config);
      const n = sound!.length, channels = sound!.numberOfChannels, hz = sound!.sampleRate, piece = 4800;
      for (let i = 0; i < n; i += piece) {
        const long = Math.min(piece, n - i), data = new Float32Array(long * channels);
        for (let c = 0; c < channels; c++) data.set(sound!.getChannelData(c).subarray(i, i + long), c * long);
        const a = new AudioData({ format: 'f32-planar', sampleRate: hz, numberOfFrames: long, numberOfChannels: channels, timestamp: Math.round(i / hz * 1e6), data });
        audio.encode(a); a.close();
      }
      await audio.flush(); audio.close();
    }
    const frames = Math.floor(seconds * rate);
    let rested = performance.now();
    for (let i = 0; i < frames; i++) {
      if (stopped()) return null;
      if (failed) throw failed;
      const picture = new VideoFrame(draw(i / rate, 1 / rate), { timestamp: Math.round(i / rate * 1e6), duration: Math.round(1e6 / rate) });
      video.encode(picture, { keyFrame: i % (rate * 2) === 0 }); picture.close();
      // The encoder must not drown, and the page has to stay alive.
      if (video.encodeQueueSize > 6 || performance.now() - rested > 60) { do await breathe(); while (video.encodeQueueSize > 6 && !failed && !stopped()); rested = performance.now(); progress(i / frames); }
    }
    await video.flush();
    if (failed) throw failed;
    muxer.finalize();
    return { file: new Blob([target.buffer], { type: 'video/mp4' }), silent: !voice, rate, kind };
  } finally { if (video.state !== 'closed') video.close(); }
}

interface Saver { save(r: { filename: string; data: Blob }): Promise<unknown> }
/** Inside Claude's page a file is handed over by the page around it; elsewhere the browser saves it. */
const host = (window as unknown as { claude?: { use?: (name: string) => Promise<Saver | null> } }).claude;
const saver: Promise<Saver | null> = host?.use ? host.use('downloads').catch(() => null) : Promise.resolve(null);
/** Telegram on a phone drops files a page makes. An iPhone can hand them to its share sheet; Android has no such call there. */
const sharable = (file: File) => !!navigator.canShare?.({ files: [file] });
export const canHand = () => !tgPhone || sharable(new File([''], 'a.mp4', { type: 'video/mp4' }));
/** `no`: the player said no. `closed`: this app cannot save files. */
export async function hand(file: Blob, filename: string): Promise<'saved' | 'no' | 'closed'> {
  if (tgPhone) {
    const f = new File([file], filename, { type: file.type });
    if (!sharable(f)) return 'closed';
    try { await navigator.share({ files: [f] }); return 'saved'; } catch (e) { return (e as Error).name === 'AbortError' ? 'no' : 'closed'; }
  }
  if (!host?.use) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    return 'saved';
  }
  // The answer may take long to come where nobody gives it.
  const s = await Promise.race([saver, new Promise<null>((done) => setTimeout(() => done(null), 4000))]);
  if (!s) return 'closed';
  try { await s.save({ filename, data: file }); return 'saved'; }
  catch (e) { const code = (e as { code?: string }).code; if (code === 'declined' || code === 'rate_limited') return 'no'; console.error(e); return 'closed'; }
}
