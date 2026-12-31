import { describe, expect, it } from 'vitest';
import { TASKS, inRow, meets, read, settle, task, today, worth, type Done } from '../src/sim/daily';

const done = (day: number, more: Partial<Done> = {}): Done => { const t = task(day); return { mode: t.mode, points: t.points, weather: t.weather ?? 'clear', trial: t.trial ?? '', whole: true, ...more }; };

describe('the task of the day', () => {
  it('changes at midnight in Tashkent', () => {
    const before = Date.UTC(2027, 0, 4, 18, 59, 59), after = Date.UTC(2027, 0, 4, 19, 0, 0);
    expect(today(after)).toBe(today(before) + 1);
    expect(task(today(after))).not.toBe(task(today(before)));
  });
  it('does not ask for the same mode two days running', () => { TASKS.forEach((t, i) => expect(t.mode).not.toBe(task(i + 1).mode)); });
  it('is done only as it was asked', () => {
    const night = TASKS.findIndex((t) => t.weather === 'night'), glide = TASKS.findIndex((t) => t.trial === 'glide'), duel = TASKS.findIndex((t) => t.mode === 'duel');
    expect(meets(task(night), done(night))).toBe(true);
    expect(meets(task(night), done(night, { weather: 'clear' }))).toBe(false);
    expect(meets(task(night), done(night, { points: 59 }))).toBe(false);
    expect(meets(task(night), done(night, { whole: false }))).toBe(false);
    expect(meets(task(glide), done(glide, { trial: '' }))).toBe(false);
    expect(meets(task(duel), done(duel, { whole: false }))).toBe(true);
  });
  it('counts once a day, and days in a row until one is left out', () => {
    let k = read(null); const d = 20_000;
    expect(inRow(k, d)).toBe(0);
    k = settle(k, d, done(d))!; expect(k).toEqual({ day: d, row: 1 });
    expect(settle(k, d, done(d))).toBeNull();
    k = settle(k, d + 1, done(d + 1))!; expect(k.row).toBe(2);
    expect(inRow(k, d + 2)).toBe(2); expect(inRow(k, d + 3)).toBe(0);
    expect(settle(k, d + 3, done(d + 3))!.row).toBe(1);
    expect(worth(1)).toBe(100); expect(worth(7)).toBe(220); expect(worth(50)).toBe(220);
  });
  it('is read back from the browser, whatever stands there', () => {
    for (const s of [null, '', 'x', 'null', '{}', '{"day":"1","row":2}', '{"day":5,"row":0}']) expect(read(s)).toEqual({ day: -1, row: 0 });
    expect(read('{"day":5,"row":3}')).toEqual({ day: 5, row: 3 });
  });
  it('writes with the straight apostrophe', () => { expect(JSON.stringify(TASKS)).not.toMatch(/[\u2018\u2019\u02bb\u02bc]/); });
});
