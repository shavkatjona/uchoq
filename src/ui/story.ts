import './story.css';
import { fileUrl } from '../files';
import { CHAPTERS, finished, pictureOf, type Said } from '../story';
import type { Hands } from './hands';
import { lead as controlsOf } from './menu';

const el = (tag: string, cls = '', ...inside: (Node | string)[]) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inside); return e; };

interface Hooks {
  saved(key: string): string | null;
  save(key: string, value: string): void;
  /** Flies a chapter. False if something it needs could not be fetched. */
  fly(n: number): Promise<boolean>;
  desk(): boolean;
}

/** The pages of the story: the scene before a flight, the one after it, and the list of chapters */
export function createStory({ saved, save, fly, desk }: Hooks) {
  const $ = (id: string) => document.getElementById(id)!, page = $('story'), body = $('story-body'), list = $('story-list'), go = $('story-go') as HTMLButtonElement, back = $('story-back');
  const done = () => finished(saved('story'));
  let next = () => {}, before = () => {}, busy = false;

  function show(n: number, small: string, title: string, inside: Node[], lead: string, on: () => void, side: string, off: () => void) {
    $('story-picture').style.backgroundImage = `url(${fileUrl(pictureOf(CHAPTERS[n]))})`;
    $('story-small').textContent = small; $('story-title').textContent = title;
    body.replaceChildren(...inside); go.hidden = !lead; go.firstElementChild!.textContent = lead; next = on; back.textContent = side; before = off;
    page.hidden = false; page.querySelector('.scroll')!.scrollTop = 0;
    if (desk()) (lead ? go : back).focus({ preventScroll: true });
  }
  const talk = (lines: Said[]) => el('div', 'talk', ...lines.map(([who, text], i) => {
    const p = el('p', who ? '' : 'told', ...(who ? [el('b', '', who)] : []), el('span', '', text));
    p.dataset.who = who; p.style.setProperty('--at', String(i)); return p;
  }));
  const close = () => { page.hidden = true; };

  function open(n = Math.min(done(), CHAPTERS.length - 1)) {
    list.hidden = false;
    const c = CHAPTERS[n];
    show(n, `${n + 1}-bob`, c.title, [talk(c.before), el('p', 'task', c.task)], 'Uchish', () => (!saved('stick') || !saved(`seen-${c.mission}`) ? hands(n) : void start(n)), 'Orqaga', close);
  }
  /** The first time a mode is flown: its controls, and before the very first flight which way the stick lifts the nose */
  let asking = false;
  function hands(n: number, again = false) {
    if (!again) asking = !saved('stick');
    list.hidden = true;
    const now: Hands = saved('stick') === 'up' ? 'up' : 'down', { mission } = CHAPTERS[n], inside: Node[] = [controlsOf(mission, desk(), now)];
    if (asking) {
      const box = el('div', 'from'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', "Burunni ko'tarish");
      for (const [name, way] of [['Pastga tortaman', 'down'], ['Tepaga suraman', 'up']] as const) {
        const b = el('button', '', name) as HTMLButtonElement; b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(now === way));
        b.addEventListener('click', () => { save('stick', way); hands(n, true); }); box.append(b);
      }
      inside.push(el('h3', '', "Burunni ko'tarish uchun dastakni"), box);
    }
    show(n, `${n + 1}-bob`, 'Boshqaruv', inside, 'Uchish', () => { if (!saved('stick')) save('stick', 'down'); void start(n); }, 'Orqaga', () => open(n));
  }
  async function start(n: number) {
    if (busy) return;
    busy = true; go.setAttribute('aria-busy', 'true'); go.firstElementChild!.textContent = 'Yuklanmoqda';
    const ok = await fly(n).catch((e) => { console.error(e); return false; });
    busy = false; go.setAttribute('aria-busy', 'false');
    if (ok) { save(`seen-${CHAPTERS[n].mission}`, '1'); close(); return; }
    // Left meanwhile, or no connection
    go.firstElementChild!.textContent = 'Qayta urinish';
    if (!page.hidden) { const p = el('p', 'wrong', "Yuklab bo'lmadi. Internetni tekshiring."); p.setAttribute('role', 'alert'); body.querySelector('.wrong')?.remove(); body.append(p); }
  }
  /** The scene after chapter n */
  function after(n: number) {
    list.hidden = true;
    const last = n + 1 === CHAPTERS.length;
    show(n, last ? 'Hikoya tugadi' : `${n + 1}-bob tugadi`, CHAPTERS[n].title, [talk(CHAPTERS[n].after)], last ? 'Tayyor' : 'Keyingi bob', () => (last ? close() : open(n + 1)), last ? 'Boblar' : 'Menyu', last ? chapters : close);
  }
  /** Finished ones can be flown again; what comes later keeps its name to itself. */
  function chapters() {
    list.hidden = true;
    const at = done(), rows = CHAPTERS.map((c, i) => {
      const b = el('button', i < at ? 'done' : '', el('i', '', String(i + 1)), el('b', '', i > at ? 'Hali yopiq' : c.title), el('small', '', i < at ? "O'tilgan" : i === at ? 'Navbatdagi' : '')) as HTMLButtonElement;
      b.type = 'button'; b.disabled = i > at; b.addEventListener('click', () => open(i)); return b;
    });
    show(Math.min(at, CHAPTERS.length - 1), `${at}/${CHAPTERS.length} bob o'tilgan`, 'Boblar', [el('div', 'chapters', ...rows)], '', () => {}, 'Orqaga', () => open());
  }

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
    /** Which chapter comes next, for the card in the menu */
    get card() { const n = done(), c = CHAPTERS[Math.min(n, CHAPTERS.length - 1)]; return { label: n === CHAPTERS.length ? "O'tilgan" : `${n + 1}-bob`, picture: pictureOf(c) }; },
    /** Writes down that chapter n is behind the player */
    pass(n: number) { if (n >= done()) save('story', String(n + 1)); },
  };
}
