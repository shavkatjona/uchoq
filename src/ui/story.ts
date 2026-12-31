import './story.css';
import { fileUrl } from '../files';
import { CHAPTERS, SEASONS, endOf, finished, pictureOf, standing, voiceOf, type Said } from '../story';
import { both, en, put } from '../words';
import type { Hands } from './hands';
import { lead as controlsOf } from './menu';

const el = (tag: string, cls = '', ...inside: (Node | string)[]) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inside.flatMap((x) => (typeof x === 'string' ? both(x) : x))); return e; };

interface Hooks {
  saved(key: string): string | null;
  save(key: string, value: string): void;
  /** Flies a chapter. False if something it needs could not be fetched. */
  fly(n: number): Promise<boolean>;
  desk(): boolean;
  /** The medal of the story and what the pilot is by now, for the last page */
  honour(season: number): { disc: Node; facts: [string, string][] };
  /** Sends the player's news to a friend: `asked` when the phone shows whom to send it to, `copied` when the link waits to be pasted */
  share(chapters: number): Promise<'asked' | 'copied' | 'no'>;
  /** The voices of the scenes. `ready` brings them; `say` is false where there is no sound. */
  voice: { on(): boolean; turn(): void; ready(): Promise<void>; say(from: number, length: number, clear: boolean): boolean; hush(): void };
}

const over = (season: number) => `Season ${season + 1} complete [${season + 1}-mavsum tugadi]`;
/** The pages of the story: the scene before a flight, the one after it, and the list of chapters */
export function createStory({ saved, save, fly, desk, voice, honour, share }: Hooks) {
  const $ = (id: string) => document.getElementById(id)!, page = $('story'), body = $('story-body'), list = $('story-list'), go = $('story-go') as HTMLButtonElement, back = $('story-back'), ear = $('story-sound');
  const done = () => finished(saved('story'));
  let next = () => {}, before = () => {}, busy = false;

  /** The scene read aloud: every line in its turn, while all of them already stand there to be read. A new scene or leaving ends it. */
  let turn = 0, timer = 0, scene: { n: number; part: 'b' | 'a'; lines: Said[] } | null = null;
  function hush() { turn++; clearTimeout(timer); voice.hush(); for (const p of body.querySelectorAll('.now')) p.classList.remove('now'); body.querySelector('.talk')?.classList.remove('told-aloud'); }
  async function read() {
    hush();
    ear.setAttribute('aria-pressed', String(voice.on())); ear.hidden = !scene;
    if (!scene || !voice.on()) return;
    const mine = turn, { n, part, lines } = scene, began = performance.now();
    await voice.ready();
    // A slow line: by now the scene has been read, a voice would only start over.
    if (mine !== turn || performance.now() - began > 6000) return;
    const rows = [...body.querySelectorAll('.talk p')];
    const step = (i: number) => {
      rows[i - 1]?.classList.remove('now');
      if (i === lines.length) { hush(); return; }
      const at = voiceOf(n, part, i);
      if (at && !voice.say(at[0], at[1], !!at[2])) { hush(); return; }
      rows[0].parentElement!.classList.add('told-aloud'); rows[i].classList.add('now');
      const box = page.querySelector('.scroll')!.getBoundingClientRect(), row = rows[i].getBoundingClientRect();
      if (row.bottom > box.bottom) rows[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      timer = window.setTimeout(step, standing(en(lines[i][1]), at) * 1000, i + 1);
    };
    step(0);
  }

  function show(n: number, small: string, title: string, inside: Node[], lead: string, on: () => void, side: string, off: () => void, part?: 'b' | 'a', later = part === 'a') {
    scene = part ? { n, part, lines: part === 'b' ? CHAPTERS[n].before : CHAPTERS[n].after } : null;
    page.classList.toggle('later', later);
    $('story-picture').style.backgroundImage = `url(${fileUrl(pictureOf(CHAPTERS[n], later))})`;
    put($('story-small'), small); put($('story-title'), title);
    body.replaceChildren(...inside); go.hidden = !lead; put(go.firstElementChild!, lead); next = on; put(back, side); before = off;
    page.hidden = false; page.querySelector('.scroll')!.scrollTop = 0;
    if (desk()) (lead ? go : back).focus({ preventScroll: true });
    void read();
  }
  const talk = (lines: Said[]) => el('div', 'talk', ...lines.map(([who, text], i) => {
    const p = el('p', who ? '' : 'told', ...(who ? [el('b', '', who)] : []), el('span', '', text));
    p.dataset.who = who; p.style.setProperty('--at', String(i)); return p;
  }));
  const close = () => { page.hidden = true; scene = null; hush(); };

  function open(n = Math.min(done(), CHAPTERS.length - 1)) {
    list.hidden = false;
    const c = CHAPTERS[n];
    show(n, `Chapter ${n + 1} [${n + 1}-bob]`, c.title, [talk(c.before), el('p', 'task', c.task)], 'Fly [Boshlash]', () => (!saved('stick') || !saved(`seen-${c.mission}`) ? hands(n) : void start(n)), 'Back [Orqaga]', close, 'b');
  }
  /** The first time a mode is flown: its controls, and before the very first flight which way the stick lifts the nose */
  let asking = false;
  function hands(n: number, again = false) {
    if (!again) asking = !saved('stick');
    list.hidden = true;
    const now: Hands = saved('stick') === 'up' ? 'up' : 'down', { mission } = CHAPTERS[n], inside: Node[] = [controlsOf(mission, desk(), now)];
    if (asking) {
      const box = el('div', 'from'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', 'To raise the nose');
      for (const [name, way] of [['Down, like a pilot [Pastga tortaman]', 'down'], ['Up [Tepaga suraman]', 'up']] as const) {
        const b = el('button', '', name) as HTMLButtonElement; b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(now === way));
        b.addEventListener('click', () => { save('stick', way); hands(n, true); }); box.append(b);
      }
      inside.push(el('h3', '', "To raise the nose, the stick goes [Burunni ko'tarish uchun dastakni]"), box);
    }
    show(n, `Chapter ${n + 1} [${n + 1}-bob]`, 'Controls [Boshqaruv]', inside, 'Fly [Boshlash]', () => { if (!saved('stick')) save('stick', 'down'); void start(n); }, 'Back [Orqaga]', () => open(n));
  }
  async function start(n: number) {
    if (busy) return;
    hush(); busy = true; go.setAttribute('aria-busy', 'true'); put(go.firstElementChild!, 'Loading [Yuklanmoqda]');
    const ok = await fly(n).catch((e) => { console.error(e); return false; });
    busy = false; go.setAttribute('aria-busy', 'false');
    if (ok) { save(`seen-${CHAPTERS[n].mission}`, '1'); close(); return; }
    // Left meanwhile, or no connection
    put(go.firstElementChild!, 'Try again [Qayta urinish]');
    if (!page.hidden) { const p = el('p', 'wrong', "Couldn't load. Check your connection. [Yuklab bo'lmadi. Internetni tekshiring.]"); p.setAttribute('role', 'alert'); body.querySelector('.wrong')?.remove(); body.append(p); }
  }
  /** The scene after chapter n */
  function after(n: number) {
    list.hidden = true;
    const last = endOf(n);
    show(n, last ? over(SEASONS.indexOf(last)) : `Chapter ${n + 1} done [${n + 1}-bob tugadi]`, CHAPTERS[n].title, [talk(CHAPTERS[n].after)], last ? 'Continue [Davomi]' : 'Next chapter [Keyingi bob]', () => (last ? ending(SEASONS.indexOf(last)) : open(n + 1)), last ? 'Chapters [Boblar]' : 'Menu [Menyu]', last ? chapters : close, 'a');
  }
  /** The last page: what the player has become, to be kept as a picture of the screen or sent to a friend */
  function ending(season: number) {
    list.hidden = false;
    const { last, title, words, more } = SEASONS[season], further = last + 1 < CHAPTERS.length, { disc, facts } = honour(season), send = el('button', 'send', 'Share [Ulashish]') as HTMLButtonElement, dl = el('dl', '', ...facts.map(([name, value]) => el('div', '', el('dt', '', name), el('dd', '', value))));
    send.type = 'button'; send.addEventListener('click', () => { void share(last + 1).then((how) => { if (how !== 'asked') put(send, how === 'copied' ? 'Link copied [Havola nusxalandi]' : "Couldn't send [Yuborib bo'lmadi]"); }); });
    show(last, over(season), title, [el('div', 'crown', disc, el('p', '', words), dl, send), el('p', 'told', more)], further ? 'Season 2 [2-mavsum]' : 'Done [Tayyor]', () => (further ? open(last + 1) : close()), 'Menu [Menyu]', close, undefined, true);
  }
  /** Finished ones can be flown again; what comes later keeps its name to itself. */
  function chapters() {
    list.hidden = true;
    const at = done(), rows = CHAPTERS.flatMap((c, i) => {
      const b = el('button', i < at ? 'done' : '', el('i', '', String(i + 1)), el('b', '', i > at ? 'Locked [Hali yopiq]' : c.title), el('small', '', i < at ? "Done [O'tilgan]" : i === at ? 'Next [Navbatdagi]' : '')) as HTMLButtonElement;
      b.type = 'button'; b.disabled = i > at; b.addEventListener('click', () => open(i));
      const s = SEASONS.findIndex((x, k) => i === (k ? SEASONS[k - 1].last + 1 : 0));
      return s < 0 ? [b] : [el('h3', '', `Season ${s + 1} [${s + 1}-mavsum]`), b];
    });
    show(Math.min(at, CHAPTERS.length - 1), `${at}/${CHAPTERS.length} chapters done [${at}/${CHAPTERS.length} bob o'tilgan]`, 'Chapters [Boblar]', [el('div', 'chapters', ...rows)], at > SEASONS[0].last ? 'Ending [Yakun]' : '', () => ending(at === CHAPTERS.length ? SEASONS.length - 1 : 0), 'Back [Orqaga]', () => open());
  }

  ear.addEventListener('click', () => { voice.turn(); void read(); });
  go.addEventListener('click', () => next()); list.addEventListener('click', () => { if (!busy) chapters(); });
  back.addEventListener('click', () => { if (!busy) before(); });
  addEventListener('keydown', (e) => {
    if (page.hidden) return;
    // Nothing behind the page may answer, but its own buttons still get Enter and Tab.
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); if (!busy) before(); return; }
    const way = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!way) return;
    e.preventDefault();
    const all = [...page.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.disabled && b.offsetParent), at = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(at + way + all.length) % all.length]?.focus();
  }, true);

  return {
    open, after,
    /** The phone was put away: the voices stop, the words stay. */
    hush,
    /** Which chapter comes next, for the card in the menu */
    get card() { const n = done(), c = CHAPTERS[Math.min(n, CHAPTERS.length - 1)]; return { label: n === CHAPTERS.length ? "Done [O'tilgan]" : `Chapter ${n + 1} [${n + 1}-bob]`, picture: pictureOf(c) }; },
    /** Writes down that chapter n is behind the player */
    pass(n: number) { if (n >= done()) save('story', String(n + 1)); },
  };
}
