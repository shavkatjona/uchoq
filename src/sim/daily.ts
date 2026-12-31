import type { Graded } from './grade';
import type { Trial } from './trial';

/** One task a day, the same for everybody. It needs no server: the day alone says which one it is. */
export interface Task { mode: Graded; text: string; /** Points the flight has to reach; none: it is enough to bring it to its end */ points: number; weather?: 'dawn' | 'night' | 'rain' | 'fog'; trial?: Exclude<Trial, ''> }
/** All of them are flown in the F-35. Hard ones never stand next to each other. Limits chosen for play. */
export const TASKS: readonly Task[] = [
  { mode: 'range', points: 8, text: '90 soniyada 8 ta shar yoring' },
  { mode: 'landing', points: 60, weather: 'dawn', text: "Tongda qo'nib, kamida 60 ball oling" },
  { mode: 'duel', points: 0, text: 'Havo jangida Humoni himoya qilib, yuting' },
  { mode: 'low', points: 700, text: "Past parvozda 700 ball yig'ing" },
  { mode: 'escort', points: 55, text: 'Sirli samolyotni kamida 55 ball bilan boshlab keling' },
  { mode: 'race', points: 22, text: "Dara poygasini 78 soniyada tugating" },
  { mode: 'landing', points: 60, weather: 'rain', text: "Yomg'irda qo'nib, kamida 60 ball oling" },
  { mode: 'range', points: 12, text: '90 soniyada 12 ta shar yoring' },
  { mode: 'landing', points: 0, trial: 'glide', text: "Dvigateli o'chgan samolyotni yo'lakka qo'ndiring" },
  { mode: 'escort', points: 70, text: 'Sirli samolyotni kamida 70 ball bilan boshlab keling' },
  { mode: 'refuel', points: 0, text: "Havoda tankerdan bakni to'ldiring" },
  { mode: 'landing', points: 60, weather: 'night', text: "Tunda qo'nib, kamida 60 ball oling" },
  { mode: 'low', points: 1200, text: "Past parvozda 1200 ball yig'ing" },
  { mode: 'landing', points: 50, trial: 'cross', text: "Kuchli yon shamolda qo'nib, kamida 50 ball oling" },
];

/** The day in Tashkent, where most players are: a new task comes at midnight there, for everybody at once. */
export const today = (now = Date.now()) => Math.floor((now / 3_600_000 + 5) / 24);
export const task = (day: number): Task => TASKS[((day % TASKS.length) + TASKS.length) % TASKS.length];

/** The last day on which a task was done, and how many days in a row it has been */
export interface Kept { day: number; row: number }
export function read(text: string | null): Kept {
  try { const o = JSON.parse(text ?? 'null') as Partial<Kept> | null; if (o && Number.isInteger(o.day) && Number.isInteger(o.row) && o.row! > 0) return { day: o.day!, row: Math.min(9999, o.row!) }; } catch { /* nothing yet */ }
  return { day: -1, row: 0 };
}
/** Days in a row as they stand on this day: a day left out ends the row. */
export const inRow = (k: Kept, day: number) => (k.day === day || k.day === day - 1 ? k.row : 0);

export interface Done { mode: Graded; points: number; weather: string; trial: Trial; /** Flown from the beginning, not taken up near the end */ whole: boolean }
/** In the fight one may go on after a loss: it is long, and to win it is enough. */
export const meets = (t: Task, d: Done) => d.mode === t.mode && d.points >= t.points && (d.whole || t.mode === 'duel') && (!t.weather || d.weather === t.weather) && (!t.trial || d.trial === t.trial);
/** Experience for the task: more for every further day in a row, for a week */
export const worth = (row: number) => 100 + 20 * (Math.min(7, Math.max(1, row)) - 1);

/** What is kept after this flight, or nothing if it did not do the task or the task was done before */
export function settle(k: Kept, day: number, d: Done): Kept | null {
  return k.day === day || !meets(task(day), d) ? null : { day, row: inRow(k, day) + 1 };
}
