import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { en, join, parts, say, speakIn, uz } from '../src/words';
import { urgent } from '../src/ui/coach';
import lines from '../src/radio-lines.json';

describe('texts in two languages', () => {
  it('are taken apart and put together', () => {
    expect(parts('Gear down [Shassini oching]')).toEqual(['Gear down', 'Shassini oching']);
    expect(parts('240 kt')).toEqual(['240 kt', '']); expect(uz('Burgut')).toBe('');
    expect(join(['Contact! [Ulandi!]', 'Ease back [Pasaytiring]'])).toBe('Contact! Ease back [Ulandi! Pasaytiring]');
    expect(join(['+100', 'You saved Burgut [Burgutni qutqardingiz]'], ' · ')).toBe('+100 · You saved Burgut [+100 · Burgutni qutqardingiz]');
  });
  it('are shown one at a time, in Uzbek until English is chosen', () => {
    expect(say('Gear down [Shassini oching]')).toBe('Shassini oching'); expect(say('240 kt')).toBe('240 kt');
    speakIn('en'); expect(say('Gear down [Shassini oching]')).toBe('Gear down'); speakIn('uz');
  });
  it('stand on the radio in both, each with its own voice', () => {
    for (const [id, l] of Object.entries(lines) as [string, [number | null, number, string, number | null, number]][]) {
      expect(l, id).toHaveLength(5); expect(uz(l[2]), id).not.toBe(''); expect(en(l[2]), id).not.toMatch(/[[\]]/);
      expect([l[0] === null, l[3] === null], id).toEqual([id[0] === 'p', id[0] === 'p']);
      expect(Math.min(l[1], l[4]), id).toBeGreaterThan(0.5); expect(Math.max(l[1], l[4]), id).toBeLessThan(14);
    }
  });
  it('turn the hint red by its English words, and every such word is really used', () => {
    for (const s of ['Terrain! Hold S', 'Low speed! Lower the nose', 'Overspeed: hold Q', "You're blacking out: let go", 'Missile launch! Let it come', 'Missile close! Break hard', 'Now! Tap Flares', 'Now! Press T: flares', 'Behind you! Break hard', 'Radar sees you! Get lower']) expect(urgent(s), s).toBe(true);
    for (const s of ['Now! Press R: missile', 'Now! Tap Missile', 'Too fast: throttle back', 'Slow: add throttle', 'Missile away! Wait for the hit']) expect(urgent(s), s).toBe(false);
    const all = ['src/ui/coach.ts', 'src/main.ts', 'src/sim/duel.ts', 'src/sim/strike.ts'].map((f) => readFileSync(f, 'utf8')).join('');
    for (const s of ['Terrain!', 'Low speed!', 'Overspeed', 'Sink rate!', "You're blacking out", "You're graying out", 'Missile launch!', 'Missile close!', 'Now! Tap Flares', 'Now! Press Space: flares', 'Now! Press T: flares', 'Behind you!', 'Radar sees you!']) expect(all, s).toContain(s);
  });
  it('are not left in Uzbek alone', () => {
    const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${d}/${e.name}`) : e.name.endsWith('.ts') ? [`${d}/${e.name}`] : []));
    for (const f of files('src')) for (const [i, l] of readFileSync(f, 'utf8').split('\n').entries()) {
      if (/^\s*(\*|\/\/|\/\*)/.test(l) || f === 'src/words.ts') continue;
      expect(l.replace(/\[[^[\]]*\]/g, ''), `${f}:${i + 1}`).not.toMatch(/['"`>][^'"`<]*\b(bosing|uching|turing|qo'n|samolyot|tortqi|yo'lak|raketa|natija|rekord|tugadi)/i);
    }
  });
});
