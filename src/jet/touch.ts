/**
 * The F-35's wide screen is worked by finger: a touch on the picture of the situation changes how far it reaches,
 * a touch on the other half turns its page. The other jets have keys round their screens for it; here a finger on the map does the same. Which pages and ranges there are is by judgement; that the portals answer to touch is not.
 */
export type Page = 'flight' | 'engine' | 'stores';
/** Kilometres from the jet to the F-35's outer ring. The other jets' maps have one ring, at a third of it. */
export const RANGES = [8, 16, 32, 4] as const;

export const touch = {
  range: RANGES[0] as number, page: 'flight' as Page,
  /** The F-16's left screen: radar or list; null: as the flight asks */
  radar: null as boolean | null,
  /** The F/A-18E's left screen: flight control page, or stores, wheels and flaps; null: as the flight asks */
  controls: null as boolean | null,
  /** The F-16's two screens have changed places, as its SWAP key does it: in target practice the buttons lie over the left one */
  swapped: false,
  /** What hangs in the bays, how much of it is left and how much there was */
  stores: [] as { name: string; left: number; of: number }[],
  /** The last touch on the picture's grid, and when */
  x: 0, y: 0, at: -1e4,
  reset() { this.range = RANGES[0]; this.page = 'flight'; this.radar = this.controls = null; this.stores = []; this.at = -1e4; },
  /** A finger at this place of the panel's picture. `map`: the place of the map in a jet that has only that. False: there is no screen. */
  press(x: number, y: number, now: number, map?: [number, number, number, number]) {
    const [l, t, w, h] = map ?? [202, 990, 713, 319];
    if (x < l || x > l + w || y < t || y > t + h) return false;
    if (map || x < 558) this.range = RANGES[(RANGES.indexOf(this.range as 8) + 1) % RANGES.length];
    else {
      const pages: Page[] = this.stores.length ? ['flight', 'engine', 'stores'] : ['flight', 'engine'];
      this.page = pages[(pages.indexOf(this.page) + 1) % pages.length];
    }
    this.x = x; this.y = y; this.at = now;
    return true;
  },
};
