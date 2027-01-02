import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { en, uz } from '../src/words';
import { CHAPTERS, LINKS, SEASONS, boast, endOf, finished, pictureOf, voiceOf } from '../src/story';

describe('the story', () => {
  it('has a scene before and after every flight, and a picture', () => {
    for (const c of CHAPTERS) {
      expect(c.before.length).toBeGreaterThan(1); expect(c.after.length).toBeGreaterThan(1);
      for (const after of [false, true]) expect(existsSync(`public/${pictureOf(c, after)}`)).toBe(true);
    }
    expect(new Set(CHAPTERS.map((c) => c.title)).size).toBe(CHAPTERS.length);
  });
  it('flies the jets that its modes are made for', () => {
    for (const c of CHAPTERS) if (c.mission === 'strike') expect(c.plane).toBe('f18'); else if (!['landing', 'takeoff'].includes(c.mission)) expect(c.plane).toBe('f35');
  });
  it('is read back from the browser, whatever stands there', () => {
    expect(finished(null)).toBe(0); expect(finished('x')).toBe(0); expect(finished('-2')).toBe(0); expect(finished('2.5')).toBe(0); expect(finished('3')).toBe(3); expect(finished('99')).toBe(CHAPTERS.length);
  });
  it('writes with the straight apostrophe, in lines that fit a phone', () => {
    expect(JSON.stringify(CHAPTERS)).not.toMatch(/[\u2018\u2019\u02bb\u02bc]/);
    for (const c of CHAPTERS) for (const [, text] of [...c.before, ...c.after]) { expect(en(text).length).toBeLessThan(120); expect(uz(text)).not.toBe(''); };
  });
  it('has a voice for every spoken line, saying what is written', () => {
    for (const [file, word] of [['story', en], ['story-uz', (t: string) => uz(t) || t]] as const) {
      const spoken = readFileSync(`tools/${file}.txt`, 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('|').slice(0, 3).join('|')), written: string[] = [];
      CHAPTERS.forEach((c, n) => { for (const [part, lines] of [['b', c.before], ['a', c.after]] as const) lines.forEach(([who, text], i) => {
        const own = who === '' || who === 'You';
        if (!own) written.push(`${n + 1}${part}${i}|${who}|${word(text)}`);
        expect(!voiceOf(n, part, i), `${n + 1}${part}${i}`).toBe(own);
      }); });
      expect(written.sort(), file).toEqual(spoken.sort());
    }
  });
  it('boasts with the right number of chapters, and sends friends to addresses that are ours', () => {
    expect(SEASONS.at(-1)!.last).toBe(CHAPTERS.length - 1); expect(endOf(9)?.medal).toBe('heir'); expect(endOf(3)).toBeUndefined();
    expect(boast(10)).toContain('10 chapters'); expect(boast(10) + JSON.stringify(SEASONS)).not.toMatch(/[\u2018\u2019\u02bb\u02bc]/);
    expect(LINKS).toEqual({ telegram: 'https://t.me/lochinair_game?startapp=story', web: 'https://lochinair.com/' });
  });
});
