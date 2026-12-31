import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { en, join, parts, uz } from '../src/words';
import { urgent } from '../src/ui/coach';
import lines from '../src/radio-lines.json';

describe('texts in two languages', () => {
  it('are taken apart and put together', () => {
    expect(parts('Gear down [Shassini oching]')).toEqual(['Gear down', 'Shassini oching']);
    expect(parts('240 kt')).toEqual(['240 kt', '']); expect(uz('Burgut')).toBe('');
    expect(join(['Contact! [Ulandi!]', 'Ease back [Pasaytiring]'])).toBe('Contact! Ease back [Ulandi! Pasaytiring]');
    expect(join(['+100', 'You saved Burgut [Burgutni qutqardingiz]'], ' · ')).toBe('+100 · You saved Burgut [+100 · Burgutni qutqardingiz]');
  });
  it('stand on the radio in both, and the voice is the English one', () => {
    for (const [id, l] of Object.entries(lines)) { expect(uz(l[2] as string), id).not.toBe(''); expect(en(l[2] as string), id).not.toMatch(/[[\]]/); }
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
