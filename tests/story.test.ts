import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHAPTERS, finished, pictureOf } from '../src/story';

describe('the story', () => {
  it('has a scene before and after every flight, and a picture', () => {
    for (const c of CHAPTERS) {
      expect(c.before.length).toBeGreaterThan(1); expect(c.after.length).toBeGreaterThan(1);
      expect(existsSync(`public/${pictureOf(c)}`)).toBe(true);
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
    for (const c of CHAPTERS) for (const [, text] of [...c.before, ...c.after]) expect(text.length).toBeLessThan(120);
  });
});
