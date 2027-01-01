import { readFileSync } from 'fs';
import { expect, it } from 'vitest';

it('the map of the towns has the size the ground reads it with', () => {
  const b = readFileSync('public/land.webp'), at = b.indexOf('VP8 ') + 14; // a plain VP8 frame: its size follows the start code
  const side = Number(/LAND = (\d+) \* 48/.exec(readFileSync('src/world/terrain.ts', 'utf8'))![1]);
  expect([b.readUInt16LE(at) & 0x3fff, b.readUInt16LE(at + 2) & 0x3fff]).toEqual([side, side]);
});
