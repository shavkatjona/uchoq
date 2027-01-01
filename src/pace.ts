/** How sharp the picture may be for this phone to keep up: fewer pixels while frames come late, more again once they have long come in time.
    A phone that saves its battery gives thirty pictures a second whatever they cost. There fewer pixels buy nothing, so the full picture comes back. */
export function createPace() {
  let slow = 0, fast = 0, even = 0, seen = 0, held = false, rest = 0, again = 1800, top = Infinity;
  return {
    /** Seconds since the last frame, pixels now and at most; gives the pixels for the next frames */
    step(dt: number, ratio: number, max: number): number {
      const least = Math.min(max, 0.65);
      const late = dt > 1 / 25 ? 2 : dt > 1 / 42 ? 1 : 0;
      slow = held && late < 2 ? Math.max(0, slow - 1) : late ? slow + late : Math.max(0, slow - 1);
      fast = dt < 1 / 55 ? fast + 1 : 0;
      // Quick frames for two seconds: the phone is out of its saving mode.
      if (fast > 120) held = false;
      // It may also be out of it and not show it, because the full picture is too much for more: now and then, and ever more rarely, it is tried again.
      if (held && ++rest > again) { held = false; again *= 4; }
      if (ratio <= least + 0.001 && !held) { seen++; if (dt > 0.031 && dt < 0.0365) even++; if (seen >= 90) { if (even > 72) { held = true; rest = slow = seen = even = 0; return Math.min(max, top); } seen = even = 0; } } else seen = even = 0;
      if (slow > 40 && ratio > least) {
        slow = 0; const next = Math.max(least, ratio * 0.82);
        // Too much even for thirty pictures a second: never straight back to that.
        if (held) top = next;
        return next;
      }
      if (fast > 900 && ratio < max) { fast = 0; return Math.min(max, ratio * 1.1); }
      return ratio;
    },
  };
}
