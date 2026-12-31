import './film.css';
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
export function createFilmBar(work: Work) {
  const root = $('film'), at = $<HTMLInputElement>('film-at'), ask = $('film-ask'), say = $('film-say'), share = $('film-share'), ways = $('film-ways'), take = $('film-take');
  let playing = true, busy = false, stop = false, ready: Blob | null = null, seen = 0, drag = false;
  const wake = () => { seen = performance.now(); root.classList.remove('calm'); };
  const play = (on: boolean) => { playing = on; root.classList.toggle('still', !on); $('film-play').setAttribute('aria-label', on ? "To'xtatish" : 'Davom ettirish'); wake(); };
  root.addEventListener('pointermove', wake);
  root.addEventListener('pointerdown', (e) => {
    const sleeping = root.classList.contains('calm'); wake();
    // A tap on the picture shows the buttons first, and stops the film the second time.
    if ((e.target as HTMLElement).closest('button,input,#film-ask') || !ask.hidden) return;
    if (!sleeping || e.pointerType === 'mouse') play(!playing);
  });
  $('film-play').addEventListener('click', () => play(!playing));
  at.addEventListener('pointerdown', () => { drag = true; });
  for (const n of ['pointerup', 'pointercancel', 'change']) at.addEventListener(n, () => { drag = false; });
  at.addEventListener('input', () => { wake(); work.seek(Number(at.value) / 1000 * work.seconds()); });

  function offer() {
    ready = null; play(false); ask.hidden = false; root.classList.remove('making'); share.hidden = take.hidden = true;
    const out = canHand(), can = out && canFilm(); ways.hidden = !can;
    say.textContent = !out ? "Telegram ichida video faylni saqlab bo'lmaydi. Telefoningizda ekranni yozib oling yoki o'yinni Chrome'da oching: lochinair.com" : can ? `${Math.round(work.seconds())} soniyalik video, Full HD sifatda. Qaysi shaklda kerak?` : "Bu brauzer video fayl yasay olmaydi. O'yinni yangi Chrome yoki Safari brauzerida ochib ko'ring.";
    $('film-bar').hidden = true;
  }
  function back() { if (busy) { stop = true; return; } ask.hidden = true; root.classList.remove('making'); $('film-bar').hidden = false; ready = null; play(true); }
  $('film-save').addEventListener('click', offer);
  $('film-back').addEventListener('click', back);
  ways.addEventListener('click', async (e) => {
    const way = (e.target as HTMLElement).closest<HTMLElement>('[data-way]')?.dataset.way as Way | undefined;
    if (!way || busy) return;
    busy = true; stop = false; ways.hidden = true; share.hidden = false; root.classList.add('making');
    const show = (k: number) => { const p = Math.round(k * 100); (share.firstElementChild as HTMLElement).style.width = `${p}%`; share.setAttribute('aria-valuenow', String(p)); say.textContent = `Video tayyorlanmoqda: ${p}%. Oynani yopmay turing.`; };
    show(0); $('film-back').textContent = "To'xtatish";
    let made: Awaited<ReturnType<Work['make']>> = null, wrong = false;
    try { made = await work.make(way, show, () => stop); } catch (x) { console.error(x); wrong = true; }
    busy = false; share.hidden = true; $('film-back').textContent = 'Orqaga';
    if (root.hidden) return;
    if (made) {
      ready = made.file; take.hidden = false;
      say.textContent = `Video tayyor: ${(made.file.size / 1e6).toFixed(0)} MB.${made.silent ? ' Bu brauzer ovozni yoza olmadi, video ovozsiz.' : ''}`;
      take.focus({ preventScroll: true });
    } else if (wrong) { ways.hidden = false; say.textContent = "Video yozilmadi. Yana bir marta urinib ko'ring yoki boshqa shaklni tanlang."; }
    else offer();
  });
  take.addEventListener('click', async () => {
    if (!ready) return;
    const r = await hand(ready, work.name());
    say.textContent = r === 'saved' ? 'Video saqlashga berildi.' : r === 'no' ? "Saqlanmadi. Xohlasangiz, tugmani yana bosing." : "Bu ilova fayl saqlay olmaydi. O'yinni kompyuterda, brauzerda ochib saqlang.";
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
      $('film-name').firstElementChild!.textContent = jet; $('film-name').lastElementChild!.textContent = 'Shahrisabz vodiysi'; play(true);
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
