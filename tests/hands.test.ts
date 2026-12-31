import { expect, it } from 'vitest';
import { worded } from '../src/ui/hands';

it('turns the words round for those who push to go up, in both languages', () => {
  const up = (t: string) => worded(t, 'up');
  expect(up('Terrain! Pull the stick down [Yer yaqin! Dastakni pastga torting]')).toBe('Terrain! Push the stick up [Yer yaqin! Dastakni tepaga suring]');
  expect(up('Pull the stick down on the right side and hold it.')).toBe('Push the stick up on the right side and hold it.');
  expect(up('Push the stick up until the nose is below the horizon.')).toBe('Pull the stick down until the nose is below the horizon.');
  expect(up('Rotate: gently pull the stick down')).toBe('Rotate: gently push the stick up');
  expect(up('Push the stick gently up, bring the circle down to the long horizon line')).toBe('Pull the stick gently down, bring the circle down to the long horizon line');
  expect(up('Stick on the right: pull it down to raise the nose')).toBe('Stick on the right: push it up to raise the nose');
  expect(up("A and D: turn. S: climb, W: dive [A va D: burilish. S: ko'tarilish, W: pasayish]")).toBe("A and D: turn. W: climb, S: dive [A va D: burilish. W: ko'tarilish, S: pasayish]");
  expect(up("Low speed! Let go of S, hold Shift [Tezlik kam! S ni qo'yib yuboring, Shift ni bosib turing]")).toBe("Low speed! Let go of W, hold Shift [Tezlik kam! W ni qo'yib yuboring, Shift ni bosib turing]");
  expect(up('Push the throttle up [Tortqini tepaga suring]')).toBe('Push the throttle up [Tortqini tepaga suring]');
  expect(up("Stick sideways: turn. Stick down: climb [Dastak yonga: burilish. Pastga: ko'tarilish]")).toBe("Stick sideways: turn. Stick up: climb [Dastak yonga: burilish. Tepaga: ko'tarilish]");
  expect(worded('Pull the stick down', 'down')).toBe('Pull the stick down');
});
