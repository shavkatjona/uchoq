import { expect, it } from 'vitest';
import { worded } from '../src/ui/hands';

it('turns the words round for those who push to go up', () => {
  const up = (t: string) => worded(t, 'up');
  expect(up('Yer yaqin! Dastakni pastga torting')).toBe('Yer yaqin! Dastakni tepaga suring');
  expect(up("A va D: burilish. S: ko'tarilish, W: pasayish")).toBe("A va D: burilish. W: ko'tarilish, S: pasayish");
  expect(up("Tezlik kam! S ni qo'yib yuboring, Shift ni bosib turing")).toBe("Tezlik kam! W ni qo'yib yuboring, Shift ni bosib turing");
  expect(up('Tortqini tepaga suring')).toBe('Tortqini tepaga suring');
  expect(up("Dastak yonga: burilish. Pastga: ko'tarilish")).toBe("Dastak yonga: burilish. Tepaga: ko'tarilish");
  expect(worded('Dastakni pastga torting', 'down')).toBe('Dastakni pastga torting');
});
