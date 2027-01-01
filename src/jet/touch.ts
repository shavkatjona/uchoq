/**
 * The F-35's wide screen is worked by finger: a touch on the picture of the situation changes how far it reaches,
 * a touch on the other half turns its page. Which pages and ranges there are is by judgement; that the portals answer to touch is not.
 */
export type Page = 'flight' | 'engine' | 'stores';
/** Kilometres from the jet to the outer ring */
export const RANGES = [15, 30, 60, 8] as const;

export const touch = {
  range: RANGES[0] as number, page: 'flight' as Page,
  /** What hangs in the bays, how much of it is left and how much there was */
  stores: [] as { name: string; left: number; of: number }[],
  /** The last touch on the picture's grid, and when */
  x: 0, y: 0, at: -1e4,
  reset() { this.range = RANGES[0]; this.page = 'flight'; this.stores = []; this.at = -1e4; },
  /** A finger at this place of the panel's picture. False: there is no screen. */
  press(x: number, y: number, now: number) {
    if (x < 202 || x > 915 || y < 990 || y > 1309) return false;
    if (x < 558) this.range = RANGES[(RANGES.indexOf(this.range as 15) + 1) % RANGES.length];
    else {
      const pages: Page[] = this.stores.length ? ['flight', 'engine', 'stores'] : ['flight', 'engine'];
      this.page = pages[(pages.indexOf(this.page) + 1) % pages.length];
    }
    this.x = x; this.y = y; this.at = now;
    return true;
  },
};
