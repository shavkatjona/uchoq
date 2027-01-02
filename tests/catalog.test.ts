import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL, SECTIONS, current, find, nextOf, reached, type Filter } from '../src/ui/catalog';
import { MISSIONS } from '../src/ui/menu';

const saved = (o: Record<string, string>) => (k: string) => o[k] ?? null;
const any: Filter = { text: '', plane: '', level: 0, result: '' };

describe('the list of missions', () => {
  it('names each one once, with its Uzbek, and leaves no mode out', () => {
    expect(new Set(ALL.map((e) => e.id)).size).toBe(ALL.length);
    for (const e of [...ALL, ...SECTIONS]) expect(e.name).toMatch(/^[^[\]]+ \[[^[\]]+\]$/);
    for (const m of MISSIONS) expect(ALL.some((e) => e.mission === m.id)).toBe(true);
  });
  it('finds the choice again that it wrote down', () => {
    for (const e of ALL) if (e.chapter === undefined) expect(current(e.mission, saved(e.set ?? {})).id).toBe(e.id);
  });
  it('starts with the first lesson and goes on from there', () => {
    expect(nextOf(saved({}), 'f16').id).toBe('learn-0');
    expect(nextOf(saved({ learnt: '1' }), 'f16').id).toBe('landing-teacher');
  });
  it('leads one way: the basics, the story, the challenges, and the hard landings last', () => {
    const had: Record<string, string> = { learnt: '1', 'seen-takeoff-runway': '1', 'best-landing': '700' }, next = () => nextOf(saved(had), 'f16').id;
    expect(next()).toBe('story-1');
    had.story = '5'; expect(next()).toBe('story-6');
    had.story = '99'; expect(next()).toBe('range');
    for (const m of ['range', 'low', 'escort', 'refuel', 'strike', 'duel-points']) had[`best-${m}`] = '500';
    had['best-race'] = '{"time":60}'; expect(next()).toBe('takeoff-parking');
  });
  it('sends nobody back to steps that are behind them', () => {
    const next = (o: Record<string, string>) => nextOf(saved(o), 'f16').id;
    expect(next({ 'seen-learn-0': '1' })).toBe('takeoff-runway');
    expect(next({ 'seen-learn-0': '1', 'seen-takeoff-runway': '1' })).toBe('learn-1');
    expect(next({ 'best-landing': '700' })).toBe('story-1');
    expect(next({ story: '3', 'best-landing': '700' })).toBe('story-4');
    expect(next({ 'best-low': '500' })).toBe('story-1');
  });
  it('has a picture for every mission', () => { for (const e of [...ALL, ...SECTIONS]) expect(existsSync(`public/${e.picture}`), e.picture).toBe(true); });
  it('keeps the first page of the missions to a few groups, each with its line', () => {
    expect(SECTIONS.length).toBeLessThanOrEqual(5);
    for (const s of SECTIONS) expect(s.about).toMatch(/^[^[\]]+ \[[^[\]]+\]$/);
  });
  it('looks for names in both languages, and never shows a locked chapter', () => {
    expect(find({ ...any, text: 'night' }, saved({}), 'f16').map((e) => e.id)).toContain('landing-night');
    expect(find({ ...any, text: 'QO‘NISH tungi' }, saved({}), 'f16').map((e) => e.id)).toContain('landing-night');
    expect(find({ ...any, text: 'zzz' }, saved({}), 'f16')).toEqual([]);
    for (const e of find(any, saved({}), 'f16')) expect(reached(e, saved({}), 'f16').locked).toBe(false);
  });
});
