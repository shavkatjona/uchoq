export const D2R = Math.PI / 180;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Moves x towards y by at most d. */
export const toward = (x: number, y: number, d: number) => x + clamp(y - x, -d, d);
/** Shortest way round the compass from a to b, degrees. */
export const turn = (a: number, b: number) => ((b - a + 540) % 360) - 180;
