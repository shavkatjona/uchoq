import { describe, expect, it } from 'vitest';
import { better, createKeeper } from '../src/keep';
import { atLeast } from '../src/telegram';

const phone = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); return { m, get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => { m.set(k, v); } }; };
function store(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init)), s = { m, down: false,
    keys: async () => { if (s.down) throw new Error('down'); return [...m.keys()]; },
    read: async (k: string[]) => Object.fromEntries(k.map((x) => [x, m.get(x) ?? ''])),
    write: async (k: string, v: string) => { if (s.down) throw new Error('down'); if (v.length > 4096 || !/^[\w-]{1,128}$/.test(k)) throw new Error('refused'); m.set(k, v); } };
  return s;
}
const race = (time: number, n = 0) => JSON.stringify({ time, at: [1], way: Array.from({ length: n }, (_, i) => i) });

describe('records at Telegram', () => {
  it('come back on an empty phone, long ones too', async () => {
    const cloud = store(), old = phone({ xp: '900', 'best-race': race(80, 4000) }), a = createKeeper(cloud, old, 0);
    await a.restore(['xp', 'best-race']); await a.flush();
    expect(cloud.m.get('best-race')).toMatch(/^#\d$/);
    const fresh = phone();
    await createKeeper(cloud, fresh, 0).restore([]);
    expect(Object.fromEntries(fresh.m)).toEqual(Object.fromEntries(old.m));
  });
  it('keep the later task of the day and the further chapter', () => {
    expect(better('daily', '{"day":9,"row":1}', '{"day":8,"row":7}')).toBe('{"day":9,"row":1}');
    expect(better('daily', '{"day":9,"row":1}', '{"day":9,"row":8}')).toBe('{"day":9,"row":8}');
    expect(better('daily', 'x', '{"day":9,"row":8}')).toBe('{"day":9,"row":8}');
    expect(better('story', '2', '5')).toBe('5');
  });
  it('keep the better of two phones and the settings of this one', async () => {
    const cloud = store({ xp: '500', 'best-low': '70', stick: 'up', medals: '{"a":3,"b":1}', 'best-race': race(90) });
    const here = phone({ xp: '200', 'best-low': '95', stick: 'down', medals: '{"a":1,"c":2}', 'best-race': race(85) }), k = createKeeper(cloud, here, 0);
    await k.restore([...here.m.keys()]); await k.flush();
    expect(here.m.get('xp')).toBe('500'); expect(here.m.get('best-low')).toBe('95'); expect(here.m.get('stick')).toBe('down');
    expect(JSON.parse(here.m.get('medals')!)).toEqual({ a: 3, b: 1, c: 2 });
    for (const [key, value] of here.m) expect(cloud.m.get(key)).toBe(value);
  });
  it('are not overwritten when the store could not be read', async () => {
    const cloud = store({ xp: '500' }), here = phone(), k = createKeeper(cloud, here, 0);
    cloud.down = true; expect(await k.restore([])).toBe(false); cloud.down = false;
    here.set('xp', '10'); k.saved('xp'); await k.flush();
    expect(cloud.m.get('xp')).toBe('500');
  });
  it('a torn race is dropped', () => { expect(better('best-race', race(85), '{"time":1')).toBe(race(85)); });
});
it('compares versions as numbers', () => { expect(atLeast('7.10', '7.7')).toBe(true); expect(atLeast('7.7', '7.10')).toBe(false); expect(atLeast('8.0', '8.0')).toBe(true);
});
