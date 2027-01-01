import { expect, test } from 'vitest';
import { ROOM } from '../src/sim/meet';
import { fields } from '../src/world/director';

const at = (y: number, z: number) => fields({ y, z }, ROOM.refuel);

test('in its place the middle field of both rows is lit', () => { expect(at(0, 0)).toEqual([2, 2]); expect(at(0.9, -1.5)).toEqual([2, 2]); });

test('too low or too far forward lights the fields in front, too high or too far back those behind', () => {
  expect(at(3, 0)).toEqual([3 - 2, 2]); expect(at(20, 0)).toEqual([0, 2]); expect(at(-20, 0)).toEqual([4, 2]);
  expect(at(0, -60)).toEqual([2, 4]); expect(at(0, 60)).toEqual([2, 0]);
});
