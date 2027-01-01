import './film.css';
import { put } from '../words';
import { canFilm, canHand, hand } from '../movie';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export type Way = 'wide' | 'tall';
interface Work {
  seconds: () => number;
  /** Moves the film to this second. */
  seek(at: number): void;
  close(): void;
  /** Writes the film to a file; null if it was stopped on the way. */
  make(way: Way, progress: (k: number) => void, stopped: () => boolean): Promise<{ file: Blob; silent: boolean } | null>;
  name(): string;
}

/** The buttons round the film. What is shown is decided in main.ts. */
export function createFilmBar(work: Work, turned: () => boolean) {
  const root = $('film'), at = $<HTMLInputElement>('film-at'), line = $('film-line'), ask = $('film-ask'), say = $('film-say'), share = $('film-share'), ways = $('film-ways'), take = $('film-take');
  let playing = true, busy = false, stop = false, ready: Blob | null = null, seen = 0, drag = false;
  const wake = () => { seen = performance.now(); root.classList.remove('calm'); };
  const play = (on: boolean) => { playing = on; root.classList.toggle('still', !on); $('film-play').setAttribute('aria-label', on ? 'Pause' : 'Play'); put($('film-close'), on ? "Skip [O'tkazib yuborish]" : 'Close [Yopish]'); wake(); };
  root.addEventListener('pointermove', wake);
  root.addEventListener('pointerdown', (e) => {
    const sleeping = root.classList.contains('calm'); wake();
    // A tap on the picture shows the buttons first, and stops the film the second time.
    if ((e.target as HTMLElement).closest('button,#film-line,#film-ask') || !ask.hidden) return;
    if (!sleeping || e.pointerType === 'mouse') play(!playing);
  });
  $('film-play').addEventListener('click', () => play(!playing));
  // The finger is followed here, not by the browser: an iPhone's own slider wants its small knob to be hit, and knows nothing of a picture that lies on its side.
  let finger = -1;
  const pull = (e: PointerEvent) => {
    const r = line.getBoundingClientRect(), knob = 10, [way, long] = turned() ? [e.clientY - r.top, r.height] : [e.clientX - r.left, r.width];
    const k = Math.min(1, Math.max(0, (way - knob) / Math.max(1, long - knob * 2)));
    wake(); at.value = String(Math.round(k * 1000)); work.seek(k * work.seconds());
  };
  line.addEventListener('pointerdown', (e) => { if (drag || e.button) return; e.preventDefault(); drag = true; finger = e.pointerId; line.setPointerCapture(finger); pull(e); });
  line.addEventListener('pointermove', (e) => { if (drag && e.pointerId === finger) pull(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) line.addEventListener(n, (e) => { if (e.pointerId === finger) { drag = false; finger = -1; } });
  at.addEventListener('input', () => { wake(); work.seek(Number(at.value) / 1000 * work.seconds()); });

  function offer() {
    ready = null; play(false); ask.hidden = false; root.classList.remove('making'); share.hidden = take.hidden = true;
    const out = canHand(), can = out && canFilm(); ways.hidden = !can;
    put(say, !out ? "Video files can't be saved inside Telegram. Record your screen, or open the game in Chrome: lochinair.com [Telegram ichida video faylni saqlab bo'lmaydi. Telefoningizda ekranni yozib oling yoki o'yinni Chrome'da oching: lochinair.com]" : can ? `A ${Math.round(work.seconds())} second video in Full HD. Which shape do you want? [${Math.round(work.seconds())} soniyalik video, Full HD sifatda. Qaysi shaklda kerak?]` : "This browser can't make video files. Try opening the game in a recent Chrome or Safari. [Bu brauzer video fayl yasay olmaydi. O'yinni yangi Chrome yoki Safari brauzerida ochib ko'ring.]");
    $('film-bar').hidden = true;
  }
  function back() { if (busy) { stop = true; return; } ask.hidden = true; root.classList.remove('making'); $('film-bar').hidden = false; ready = null; play(true); }
  $('film-save').addEventListener('click', offer);
  $('film-back').addEventListener('click', back);
  ways.addEventListener('click', async (e) => {
    const way = (e.target as HTMLElement).closest<HTMLElement>('[data-way]')?.dataset.way as Way | undefined;
    if (!way || busy) return;
    busy = true; stop = false; ways.hidden = true; share.hidden = false; root.classList.add('making');
    const show = (k: number) => { const p = Math.round(k * 100); (share.firstElementChild as HTMLElement).style.width = `${p}%`; share.setAttribute('aria-valuenow', String(p)); put(say, `Making the video: ${p}%. Keep this window open. [Video tayyorlanmoqda: ${p}%. Oynani yopmay turing.]`); };
    show(0); put($('film-back'), "Stop [To'xtatish]");
    let made: Awaited<ReturnType<Work['make']>> = null, wrong = false;
    try { made = await work.make(way, show, () => stop); } catch (x) { console.error(x); wrong = true; }
    busy = false; share.hidden = true; put($('film-back'), 'Back [Orqaga]');
    if (root.hidden) return;
    if (made) {
      ready = made.file; take.hidden = false; const mb = (made.file.size / 1e6).toFixed(0);
      put(say, `The video is ready: ${mb} MB.${made.silent ? " This browser couldn't record the sound, so the video is silent." : ''} [Video tayyor: ${mb} MB.${made.silent ? ' Bu brauzer ovozni yoza olmadi, video ovozsiz.' : ''}]`);
      take.focus({ preventScroll: true });
    } else if (wrong) { ways.hidden = false; put(say, "The video wasn't made. Try again or choose the other shape. [Video yozilmadi. Yana bir marta urinib ko'ring yoki boshqa shaklni tanlang.]"); }
    else offer();
  });
  take.addEventListener('click', async () => {
    if (!ready) return;
    const r = await hand(ready, work.name());
    put(say, r === 'saved' ? 'The video was handed over to be saved. [Video saqlashga berildi.]' : r === 'no' ? 'Not saved. Tap the button again if you like. [Saqlanmadi. Xohlasangiz, tugmani yana bosing.]' : "This app can't save files. Open the game in a browser on a computer to save it. [Bu ilova fayl saqlay olmaydi. O'yinni kompyuterda, brauzerda ochib saqlang.]");
  });
  const leave = () => { stop = true; if (!busy) work.close(); else { root.hidden = true; const wait = () => (busy ? setTimeout(wait, 30) : work.close()); wait(); } };
  $('film-close').addEventListener('click', leave);
  addEventListener('keydown', (e) => {
    if (root.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); if (ask.hidden) leave(); else back(); }
    else if (e.key === ' ' && ask.hidden && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); play(!playing); }
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && ask.hidden && e.target !== at) work.seek(Number(at.value) / 1000 * work.seconds() + (e.key === 'ArrowLeft' ? -3 : 3));
  });

  return {
    get playing() { return playing && !drag; },
    get busy() { return busy; },
    open(jet: string) {
      root.hidden = false; ask.hidden = true; $('film-bar').hidden = false; root.classList.remove('making');
      $('film-name').firstElementChild!.textContent = jet; put($('film-name').lastElementChild!, 'Shahrisabz valley, Uzbekistan'); play(true);
    },
    close() { root.hidden = true; },
    /** The end of the film: it waits there with its buttons in sight. */
    end() { play(false); },
    show(now: number, dark: number, name: number) {
      const k = now / work.seconds();
      if (!drag) at.value = String(Math.round(k * 1000));
      at.style.setProperty('--done', `${(k * 100).toFixed(2)}%`);
      $('film-dark').style.opacity = dark.toFixed(3); $('film-name').style.opacity = String(name);
      if (playing && performance.now() - seen > 2600) root.classList.add('calm');
    },
  };
}
