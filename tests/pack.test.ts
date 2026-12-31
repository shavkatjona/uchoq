import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { columns, corners, jetBytes, summed, type PackedJet } from '../src/pack';
import { groundHeight, setRelief } from '../src/sim/terrain-height';

const read = (name: string) => JSON.parse(readFileSync(`public/${name}.json`, 'utf8'));

describe('packed files', () => {
  it('turns differences back into numbers', () => {
    const u = [6, 0, 1, 600], raw = [...u.map((x) => x & 255), ...u.map((x) => x >> 8)];
    expect([...summed(columns(deflateRawSync(Uint8Array.from(raw)).toString('base64'))(4))]).toEqual([3, 3, 2, 302]);
    expect([...corners(Int32Array.from([0, 0, 0, 1, 0, 3, 0, 0, 0]), [6, 3])]).toEqual([0, 1, 2, 2, 3, 1, 0, 1, 2]);
  });
  it.each(['jet', 'f35', 'f18', 'f22'])('%s: every triangle lies inside its part, normals are one long (a few points of slivers have none)', (name) => {
    const packed = read(name) as PackedJet, file = jetBytes(packed), v = new DataView(file), start = 4 + v.getUint32(0, true), { vertices: n, parts } = packed.head as unknown as { vertices: number; parts: { v: number[]; i: number[] }[] };
    for (const p of parts) for (let k = p.i[0]; k < p.i[0] + p.i[1]; k++) if (v.getUint16(start + n * 16 + k * 2, true) >= p.v[1]) throw new Error(`corner ${k}`);
    for (let k = 0; k < n; k++) { const o = start + k * 16 + 8, long = Math.hypot(v.getInt8(o), v.getInt8(o + 1), v.getInt8(o + 2)); if (long && Math.abs(long - 127) > 2) throw new Error(`normal ${k}: ${long}`); }
  });
  it('relief: a flat runway, mountains further out, trees on the map', () => {
    const trees = setRelief(read('terrain'));
    expect(Math.abs(groundHeight(0, 0))).toBeLessThan(1); expect(trees.length).toBe(9000);
    expect(trees.every(([x, z, c]) => Math.abs(x) < 11000 && Math.abs(z) < 11000 && c >= 0 && c <= 0xffffff)).toBe(true);
  });
});
