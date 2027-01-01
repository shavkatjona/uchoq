import { expect, test } from 'vitest';
import { bind, DEEDS, free, key, mean, read, sign, type Binds, type Deed } from '../src/binds';
const all = Object.keys(DEEDS) as Deed[];
test('without a choice every key means itself', () => { for (const c of ['KeyS', 'ShiftLeft', 'Space', 'ArrowUp', 'Escape', 'ControlLeft', 'Minus']) expect(mean(c, {})).toBe(c); expect(mean('ShiftRight', {})).toBe('ShiftLeft'); });
test('a new key does the work and the old one does nothing', () => { const b: Binds = {}; expect(bind('gear', 'KeyL', b)).toBe(null); expect(mean('KeyL', b)).toBe('KeyG'); expect(mean('KeyG', b)).toBe(''); });
test('a key already in use changes places, nothing is left without a key', () => {
  const b: Binds = {}; expect(bind('less', 'KeyW', b)).toBe('down'); expect(mean('KeyW', b)).toBe('KeyZ'); expect(mean('KeyZ', b)).toBe('KeyW'); bind('brake', 'Space', b); bind('more', 'KeyW', b); bind('less', 'ShiftRight', b);
  expect(new Set(all.map((d) => key(d, b))).size).toBe(all.length); for (const d of all) expect(mean(key(d, b), b)).toBe(DEEDS[d][1]); bind('gear', 'KeyG', b); expect(read(JSON.stringify(b))).toEqual(b);
});
test('what is kept is read with care', () => { expect(read('nonsense')).toEqual({}); expect(read('null')).toEqual({}); expect(read('{"gear":"Escape","brake":5}')).toEqual({}); expect(read('{"gear":"KeyB"}')).toEqual({}); expect(read('{"gear":"KeyL"}')).toEqual({ gear: 'KeyL' }); });
test('keys of the browser stay free of the game', () => { for (const c of ['Escape', 'Tab', 'F5', 'ControlLeft', 'AltLeft', 'MetaLeft', 'ArrowUp', 'CapsLock']) expect(free(c)).toBe(false); for (const d of all) expect(free(DEEDS[d][1])).toBe(true); expect([sign('KeyG'), sign('Digit4'), sign('ShiftRight'), sign('Numpad8')]).toEqual(['G', '4', 'Shift', 'Num 8']); });
