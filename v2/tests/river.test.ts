import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
const read = (n: string) => JSON.parse(readFileSync(new URL(`../public/land/${n}`, import.meta.url), 'utf8'));
test('the river runs from the airfield to the reservoir without a gap', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false })); const { Life } = await import('../src/world/life');
  const l = read('river.json') as [number, number[]][]; for (const [half, p] of l) { expect(half).toBeGreaterThan(10); for (let i = 2; i < p.length; i += 2) expect(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])).toBeLessThan(60); }
  const life = new Life(() => 0, read('roads.json')); life.river = l; const q = l[1][1]; expect(life.toRiver(q[40], q[41])).toBe(0); expect(life.toRiver(0, 0)).toBe(100); expect(life.toRiver(q[q.length - 2], q[q.length - 1])).toBeLessThan(30);
  for (let i = 1; i < 3; i++) expect(life.toRiver(l[i][1][0], l[i][1][1])).toBeLessThan(1);
  const [a, b] = [l[1][1], l[2][1]]; expect(Math.hypot(a[a.length - 2] - b[0], a[a.length - 1] - b[1])).toBeLessThan(60);
});
