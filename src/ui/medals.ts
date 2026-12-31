import { both, en, join, uz } from '../words';
import { MEDAL, RANKS, kept, rank } from '../sim/rank';
import { MEDALS, counts, earned, type Deeds, type Medal, type MedalId, type Place } from '../sim/medals';

const SIGNS: Record<Place, string> = {
  landing: '<path d="m9.5 7.5-3 9.5M14.5 7.5l3 9.5M12 8v2M12 12.5v3"/>',
  range: '<circle cx="12" cy="10.5" r="3.6"/><path d="m12 14.2-1 3.3h2z"/>',
  strike: '<path d="m5.5 16.5 4.5-8 2.6 4.5 1.7-2.5 4.2 6z"/>',
  duel: '<circle cx="12" cy="12" r="3.7"/><path d="M12 6v3.5M12 14.5V18M6 12h3.5M14.5 12H18"/>',
  race: '<circle cx="12" cy="12" r="4.7"/><path d="M4.5 12h9m-3-2.5 3 2.5-3 2.5"/>',
  escort: '<path d="m12 6 2 6.5 4.5 3h-4.5L12 18l-2-2.5H5.5l4.5-3z"/>',
  low: '<path d="M4 17.5c3 0 3.5-4 6.5-4s3.5 4 9.5 4M5 9.5h13m-3.5-3 3.5 3-3.5 3"/>',
  story: '<path d="M12 9.5C9.5 6.5 6 6 3.5 7c1 3.500 3.500 5.500 6.500 5.500L8.500 17 12 15l3.500 2-1.500-4.500c3 0 5.500-2 6.500-5.500-2.500-1-6-.5-8.500 2.500z"/>',
  refuel: '<path d="M12 6.5c2.5 3.5 4 5.2 4 7.2a4 4 0 0 1-8 0c0-2 1.5-3.7 4-7.2z"/>',
};
const el = (tag: string, cls = '', ...inside: (Node | string)[]) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inside.flatMap((x) => (typeof x === 'string' ? both(x) : x))); return e; };
function disc(m: Medal) { const e = el('i', `disc ${m.mode}`); e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SIGNS[m.mode]}</svg>`; return e; }
const row = (m: Medal, note: string, cls = '') => el('li', cls, disc(m), el('div', '', el('b', '', m.name), el('small', '', m.about)), ...(note ? [el('em', '', note)] : []));

/** Medals: those of a flight for its result, and all of them on a page of their own, opened from the menu */
export function createMedals(saved: (key: string) => string | null, save: (key: string, value: string) => void) {
  const $ = (id: string) => document.getElementById(id)!, page = $('medals'), opener = $('open-medals');
  const have = () => counts(saved('medals'));
  const told = () => { const n = Object.keys(have()).length; opener.lastElementChild!.replaceChildren(el('i', '', 'Medals [Medallar]'), ' ', n ? `${n}/${MEDALS.length}` : ''); opener.classList.toggle('some', n > 0); };
  /** Experience so far. Who earned medals before there were ranks begins with what they are worth. */
  const xp = () => kept(saved('xp'));
  if (saved('xp') === null) { const n = Object.keys(have()).length * MEDAL; save('xp', String(n)); save('rank', String(rank(n).at)); }
  /** Shoulder straps: a stripe for each step, and the way to the next one */
  function strap(more = '') {
    const r = rank(xp()), box = el('div', 'rank'), marks = el('i', 'strap'), bar = el('i', 'way');
    for (let i = 0; i < Math.max(1, r.at); i++) marks.append(el('i', r.at ? '' : 'none'));
    bar.style.setProperty('--share', String(r.share));
    box.append(marks, el('div', '', el('b', '', r.name), el('small', '', join([more, r.next ? `${r.missing} to ${en(r.next)} [${uz(r.next) || r.next} unvonigacha ${r.missing}]` : 'Top rank [Eng yuqori unvon]'], ' · '))), bar);
    return box;
  }
  function open() {
    const c = have();
    $('my-rank').replaceChildren(strap(`${xp()} XP [${xp()} tajriba]`), el('p', '', `Every flight earns XP. Ranks: ${RANKS.map(([n]) => en(n).toLowerCase()).join(', ')}. [Har parvoz tajriba beradi. Unvonlar: ${RANKS.map(([n]) => (uz(n) || n).toLowerCase()).join(', ')}.]`));
    $('medal-list').replaceChildren(...[...MEDALS].sort((a, b) => Number(!!c[b.id]) - Number(!!c[a.id])).map((m) => row(m, c[m.id]! > 1 ? `×${c[m.id]}` : '', c[m.id] ? '' : 'missing')));
    page.hidden = false; $('medals-close').focus({ preventScroll: true }); page.querySelector('.scroll')!.scrollTop = 0;
  }
  function close() { page.hidden = true; opener.focus({ preventScroll: true }); }
  opener.addEventListener('click', open); $('medals-close').addEventListener('click', close);
  addEventListener('keydown', (e) => { if (page.hidden) return; e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } }, true);
  told();
  return {
    /** The disc of one medal, and what the pilot is so far, for the last page of the story */
    disc: (id: MedalId) => disc(MEDALS.find((m) => m.id === id)!),
    has: (id: MedalId) => !!have()[id],
    get pilot() { return { rank: rank(xp()).name, medals: Object.keys(have()).length, all: MEDALS.length }; },
    /** Adds the experience of one flight. The row for its result, and whether a new rank came with it */
    earn(points: number): { row: Node; risen: string | null } {
      save('xp', String(xp() + points));
      const now = rank(xp()), risen = now.at > kept(saved('rank')); save('rank', String(now.at));
      return { row: strap(`+${points} XP [+${points} tajriba]`), risen: risen ? now.name : null };
    },
    /** Writes down what the flight has earned and gives the lines for its result, new ones first, three at most */
    award(d: Deeds): Node[] {
      const c = have(), got: MedalId[] = earned(d);
      if (!got.length) return [];
      const fresh = new Set(got.filter((id) => !c[id]));
      for (const id of got) c[id] = (c[id] ?? 0) + 1;
      save('xp', String(xp() + fresh.size * MEDAL));
      save('medals', JSON.stringify(c)); told();
      const list = MEDALS.filter((m) => got.includes(m.id)).sort((a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id))).slice(0, 3);
      return [el('ul', 'medals', ...list.map((m) => row(m, fresh.has(m.id) ? 'New [Yangi]' : `×${c[m.id]}`, fresh.has(m.id) ? 'fresh' : '')))];
    },
  };
}
