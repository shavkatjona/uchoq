import type { Mission } from './coach';
import type { PlaneId } from '../planes';
import { grade } from '../sim/grade';
import { CHAPTERS, SEASONS, finished, pictureOf } from '../story';
import { parts } from '../words';

/**
 * Everything that can be flown, in one list that may grow to hundreds: sections, chapters in them, missions in those.
 * To add a mission, write one line here; the pages of the menu, their counts, the search and "next" all follow from it.
 */
export interface Entry {
  id: string; name: string; mission: Mission;
  /** 1 easy, 2 medium, 3 hard */
  level: 1 | 2 | 3;
  /** About how long it takes; none: as long as one likes */
  minutes?: number;
  /** What is written down when it is chosen, beside the mode itself */
  set?: Record<string, string>;
  /** The chapter of the story, from 0 */
  chapter?: number;
  /** The jet it is always flown in; none: the player's own */
  plane?: PlaneId;
  picture: string;
  /** What is said of it; none: what is said of its mode */
  about?: string;
  /** Not offered as the next one until the story and the challenges are behind the player */
  later?: boolean;
}
export interface Part { name: string; entries: Entry[] }
export interface Section { id: string; name: string; about: string; picture: string; parts: Part[] }

// A flight in the player's own jet has a picture with no jet in it, so that it never shows another one than is flown.
const of = (mission: Mission, name: string, level: Entry['level'], minutes?: number, more: Partial<Entry> = {}): Entry => ({ id: mission, name, mission, level, minutes, picture: `mode-${mission}.webp`, ...more });
const lesson = (n: number, name: string, more: Partial<Entry> = {}) => of('learn', name, 1, 2, { id: `learn-${n}`, set: { 'lesson-part': String(n) }, ...more });
const landing = (id: string, name: string, level: Entry['level'], trial = '', weather = 'clear', by = '', about?: string) => of('landing', name, level, 2, { about, picture: `view-runway${weather === 'clear' ? '' : `-${weather}`}.webp`, later: id !== '' && !by, id: `landing${id && `-${id}`}`, set: { trial, 'landing-how': by || trial, 'landing-by': by, weather } });
const sky = (weather: string, name: string) => of('free', name, 1, undefined, { id: weather === 'clear' ? 'free' : `free-${weather}`, set: { weather }, picture: `view-${weather}.webp` });

/** Four groups, so that the first page of the missions is understood at a glance. New missions go into these; a group may hold as many chapters as it needs. */
export const SECTIONS: Section[] = [
  { id: 'learn', name: 'Learn [O\'rganish]', about: 'Steer, take off, land [Boshqarish, uchish, qo\'nish]', picture: 'mode-takeoff.webp', parts: [
    { name: 'First flight [Birinchi parvoz]', entries: [
      lesson(0, 'Stick and throttle [Dastak va tortqi]'),
      of('takeoff', 'Take off from the runway [Yo\'lakdan uchish]', 1, 1, { picture: 'view-strip.webp', id: 'takeoff-runway', set: { begin: 'runway', weather: 'clear' }, about: "The engine is running and the runway is ahead. Full power, and up. [Dvigatel ishlab turibdi, yo'lak oldingizda. To'liq tortqi va osmonga.]" }),
      of('takeoff', 'Take off from parking [Parkovkadan uchish]', 1, 4, { picture: 'view-parking.webp', later: true, about: "The jet is parked with its engine off. Start it, taxi to the runway and take off. [Samolyot parkovkada, dvigateli o'chiq. Uni yoqib, yo'lakkacha o'zingiz borasiz va uchasiz.]", id: 'takeoff-parking', set: { begin: 'parking', weather: 'clear' } }),
    ] },
    { name: 'The cockpit [Kabina]', entries: [
      lesson(1, 'Reading the glass [Oynadagi belgilar]', { about: "Speed, height and the nose are all shown on the glass before you. Learn to read them. [Tezlik, balandlik va burun holati ko'z oldingizdagi oynada. Ularni o'qishni o'rganasiz.]" }), lesson(2, 'The screens [Ekranlar]', { about: "What each screen in the cockpit tells you. [Kabinadagi har bir ekran nimani ko'rsatishini bilib olasiz.]" }), lesson(3, 'The buttons [Tugmalar]', { about: "Gear, flaps and brakes: when to use which. [Shassi, zakrilka va tormoz: qaysi biri qachon kerak.]" }), lesson(4, 'First landing [Birinchi qo\'nish]', { picture: 'mode-landing.webp', about: "Your first time down to the runway, with hints all the way. [Yo'lakka birinchi marta qo'nasiz, maslahatlar oxirigacha yoningizda.]" }),
    ] },
    { name: 'Landing [Qo\'nish]', entries: [
      landing('teacher', 'Instructor lands [Ustoz ko\'rsatadi]', 1, '', 'clear', 'teacher', "The instructor lands and explains each move. You watch. [Ustoz qo'nadi va har bir harakatini tushuntiradi. Siz kuzatasiz.]"), landing('', 'Your landing [O\'zingiz qo\'ning]', 2),
    ] },
    { name: 'Harder [Qiyinroq]', entries: [
      landing('night', 'Night landing [Tungi qo\'nish]', 2, '', 'night', '', "Only the runway lights show the way down. [Yo'lni faqat yo'lak chiroqlari ko'rsatadi.]"),
      landing('fog', 'Into the fog [Tuman ichida]', 3, '', 'fog', '', "The runway shows only at the last moment. Trust your instruments. [Yo'lak faqat oxirida ko'rinadi. Asboblarga ishoning.]"), landing('cross', 'Crosswind [Yon shamol]', 3, 'cross', 'clear', '', "A strong wind from the side pushes you off the runway. [Yondan esgan kuchli shamol yo'lakdan surib yuboradi.]"), landing('glide', 'No engine [Dvigatelsiz]', 3, 'glide', 'clear', '', "The engine is dead. You glide, and there is only one try. [Dvigatel o'chgan. Sirpanib qo'nasiz, imkoniyat bitta.]"),
    ] },
  ] },
  { id: 'story', name: 'Story [Hikoya]', about: 'Your career, chapter by chapter [Uchuvchi yo\'li, bobma-bob]', picture: 'story-dawn.webp', parts: SEASONS.map((s, k) => ({
    name: `Season ${k + 1} [${k + 1}-mavsum]`,
    entries: CHAPTERS.slice(k ? SEASONS[k - 1].last + 1 : 0, s.last + 1).map((c, i): Entry => {
      const n = (k ? SEASONS[k - 1].last + 1 : 0) + i;
      return { id: `story-${n + 1}`, name: c.title, mission: c.mission, level: 2, chapter: n, plane: c.plane, picture: pictureOf(c) };
    }),
  })) },
  { id: 'challenges', name: 'Challenges [Sinovlar]', about: 'Dogfight, race, refueling and more [Havo jangi, poyga, yoqilg\'i olish]', picture: 'mode-duel.webp', parts: [{ name: '', entries: [
    of('range', 'Target practice [Nishon mashqi]', 2, 2, { set: { weather: 'clear' } }), of('low', 'Low flying [Past parvoz]', 2, 2, { plane: 'f35' }), of('escort', 'Airliner escort [Hamrohlik]', 2, 3, { plane: 'f35' }),
    of('race', 'Gorge race [Dara poygasi]', 3, 1, { plane: 'f35' }), of('refuel', 'Air refueling [Havoda yoqilg\'i]', 3, 2, { plane: 'f35' }),
    of('duel', 'Dogfight [Havo jangi]', 3, 4, { plane: 'f35' }), of('strike', 'Mountain strike [Tog\' missiyasi]', 3, 2, { plane: 'f18' }),
  ] }] },
  { id: 'free', name: 'Free flight [Erkin parvoz]', about: 'No task, just fly [Topshiriqsiz, shunchaki uching]', picture: 'mode-free.webp', parts: [{ name: '', entries: [
    sky('clear', 'Clear day [Ochiq kun]'), sky('dawn', 'Dawn [Tong]'), sky('night', 'Night [Tun]'), sky('rain', 'Rain [Yomg\'ir]'), sky('fog', 'Fog [Tuman]'),
  ] }] },
];
export const entriesOf = (s: Section) => s.parts.flatMap((p) => p.entries);
export const ALL = SECTIONS.flatMap(entriesOf);
export const sectionOf = (e: Entry) => SECTIONS.find((s) => entriesOf(s).includes(e))!;

export type Saved = (key: string) => string | null;
/** The entry that the choices of the player amount to; the closest one if a choice was made elsewhere */
export function current(mission: Mission, saved: Saved): Entry {
  const all = ALL.filter((e) => e.mission === mission && e.chapter === undefined), fits = (e: Entry) => Object.entries(e.set ?? {}).filter(([k, v]) => (saved(k) ?? '') === v).length;
  return all.reduce((a, b) => (fits(b) > fits(a) ? b : a), all[0]);
}

/** What was reached: 0 to 3 stars where a flight is marked, or whether it is behind the player at all */
export interface Reached { stars: number | null; done: boolean; locked: boolean }
export function reached(e: Entry, saved: Saved, plane: PlaneId): Reached {
  if (e.chapter !== undefined) { const at = finished(saved('story')); return { stars: null, done: e.chapter < at, locked: e.chapter > at }; }
  const marks = (points: number, mode: Parameters<typeof grade>[0]): Reached => ({ stars: points > 0 ? { A: 3, B: 2, C: 1 }[grade(mode, points).letter] : 0, done: points > 0, locked: false }), plain = (done: boolean): Reached => ({ stars: null, done, locked: false });
  switch (e.mission) {
    case 'learn': return plain(!!saved('learnt') || !!saved(`seen-${e.id}`));
    case 'takeoff': return plain(!!saved(`seen-${e.id}`) || (e.id === 'takeoff-parking' && !!saved('seen-takeoff')));
    case 'free': return plain(!!saved('seen-free'));
    case 'landing': {
      if (e.set!['landing-by']) return plain(!!saved('seen-landing-teacher'));
      const more = e.set!.trial || (e.set!.weather === 'clear' ? '' : e.set!.weather);
      return marks(Number(saved(`best-landing${plane === 'f16' ? '' : `-${plane}`}${more && `-${more}`}`)) || 0, 'landing');
    }
    case 'race': { let time = 0; try { time = (JSON.parse(saved('best-race') ?? 'null') as { time?: number } | null)?.time ?? 0; } catch { /* nothing yet */ } return marks(time ? Math.max(1, Math.round(100 - time)) : 0, 'race'); }
    case 'duel': return marks(Number(saved('best-duel-points')) || 0, 'duel');
    default: return marks(Number(saved(`best-${e.mission}`)) || 0, e.mission);
  }
}
const BASICS = ALL.filter((e) => !e.later && sectionOf(e).id === 'learn'), BEYOND = [...ALL.filter((e) => e.chapter !== undefined), ...ALL.filter((e) => sectionOf(e).id === 'challenges')];
/** What to fly next: the basics, the story, which brings in every kind of mission by itself, the challenges, and last the harder landings.
    Who is past a step is not sent back to the ones before it: after a landing nobody has to learn the stick. Free flight is never owed. */
export function nextOf(saved: Saved, plane: PlaneId): Entry {
  const done = (e: Entry) => reached(e, saved, plane).done, open = (e: Entry) => { const r = reached(e, saved, plane); return !r.done && !r.locked; };
  const basics = BEYOND.some(done) ? [] : BASICS.slice(BASICS.reduce((last, e, i) => (done(e) ? i + 1 : last), 0));
  return [...basics, ...BEYOND, ...ALL.filter((e) => e.later)].find(open) ?? ALL.find((e) => e.id === 'free')!;
}

export interface Filter { text: string; plane: PlaneId | ''; level: 0 | 1 | 2 | 3; result: '' | 'new' | 'done' }
const flat = (s: string) => s.toLowerCase().replace(/['’‘`]/g, '');
/** Names are looked for in both languages; every word has to be there. */
export function find(f: Filter, saved: Saved, plane: PlaneId): Entry[] {
  const words = flat(f.text).split(/\s+/).filter(Boolean);
  return ALL.filter((e) => {
    const r = reached(e, saved, plane), text = flat(`${parts(e.name).join(' ')} ${parts(sectionOf(e).name).join(' ')}`);
    return !r.locked && words.every((w) => text.includes(w)) && (!f.plane || !e.plane || e.plane === f.plane) && (!f.level || e.level === f.level) && (!f.result || (f.result === 'done') === r.done);
  });
}
