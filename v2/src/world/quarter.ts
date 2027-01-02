/**
 * Villages are laid out in quarters: each has streets in its own direction, and a wider road runs where two meet. The land's shader paints
 * the yards by the same numbers as the code here puts the houses, so both must be changed together. Only slow sines of small whole numbers are used:
 * the usual hash gives other values in the 32 bits of the graphics chip. x east, z south, metres.
 */
export const Q = 430, DEEP = 73, WIDE = 21, RUN = 196;
export const QUARTERS = `
        vec2 heart(vec2 i) { return (i + .5 + .33 * vec2(sin(i.x * 2.4 + i.y * 1.7), sin(i.x * 1.3 - i.y * 2.9 + 2.))) * ${Q}.; }
        float turnOf(vec2 i) { return .2321 + .72 * sin(i.x * 1.9 + i.y * 3.1 + 1.); }
        float setOff(float b, float a) { return 98. + 98. * sin(b * 2.3 + a * 9.); }
        vec4 quarter(vec2 p, out vec2 cell) { vec2 c = floor(p / ${Q}.), h = vec2(0.); float m = 1e9, e = 1e9; cell = c; for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) { vec2 i = c + vec2(a, b), s = heart(i) - p; float d = dot(s, s); if (d < m) { m = d; cell = i; h = s; } } for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) { vec2 s = heart(c + vec2(a, b)) - p, n = s - h; if (dot(n, n) > 1.) e = min(e, dot((s + h) * .5, normalize(n))); } return vec4(-h, e, turnOf(cell)); }`;
const heart = (i: number, j: number): [number, number] => [(i + .5 + .33 * Math.sin(i * 2.4 + j * 1.7)) * Q, (j + .5 + .33 * Math.sin(i * 1.3 - j * 2.9 + 2)) * Q], turnOf = (i: number, j: number) => .2321 + .72 * Math.sin(i * 1.9 + j * 3.1 + 1), setOff = (b: number, a: number) => 98 + 98 * Math.sin(b * 2.3 + a * 9);
/** A walled yard: its middle, its row (0: the street is towards -v), the way its street runs, c and s the cosine and sine of that. */
export interface Yard { x: number; z: number; row: number; face: number; c: number; s: number; id: string; /** Too near a road for a house: some trees at most. */ spare: boolean }
/** 2: the whole yard lies on its own quarter's side of the roads round it, 1: only its middle does, 0: it is on the road. */
function whole(i: number, j: number, x: number, z: number, c: number, s: number) {
  let o = 2;   const [hx, hz] = heart(i, j); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (a || b) { const [ox, oz] = heart(i + a, j + b), l = Math.hypot(ox - hx, oz - hz), nx = (ox - hx) / l, nz = (oz - hz) / l, d = ((ox + hx) / 2 - x) * nx + ((oz + hz) / 2 - z) * nz; if (d < 15) return 0; if (d < 4.6 + 10.4 * Math.abs(nx * c - nz * s) + 17 * Math.abs(nx * s + nz * c)) o = 1; } return o;
}
/** Every yard whose middle lies in this box. */
export function yards(x0: number, z0: number, x1: number, z1: number): Yard[] {
  const o: Yard[] = [], R = Q * .95; for (let i = Math.floor(x0 / Q) - 1; i <= Math.floor(x1 / Q) + 1; i++) for (let j = Math.floor(z0 / Q) - 1; j <= Math.floor(z1 / Q) + 1; j++) { const [hx, hz] = heart(i, j); if (hx < x0 - R || hx > x1 + R || hz < z0 - R || hz > z1 + R) continue; const A = turnOf(i, j), c = Math.cos(A), s = Math.sin(A);
    for (let b = Math.floor(-R / DEEP); b <= R / DEEP; b++) { const off = setOff(b, A); for (let run = -3; run <= 3; run++) for (let n = 0; n < 9; n++) { const u = run * RUN - off + n * WIDE + 10.5; if (Math.abs(u) > R) continue; for (const row of [0, 1]) { const v = b * DEEP + (row ? 51 : 17), x = hx + u * c + v * s, z = hz - u * s + v * c; if (x < x0 || z < z0 || x >= x1 || z >= z1 ) continue; const w = whole(i, j, x, z, c, s); if (w) o.push({ spare: w < 2, x, z, row, c, s, face: A + (row ? 0 : Math.PI), id: `${i},${j},${b},${run * 9 + n},${row}` }); } } } }
  return o;
}
/** The direction of the streets at a place, and how far it is from the middle of the nearest wide road. */
export function quarterAt(x: number, z: number) {
  const ci = Math.floor(x / Q), cj = Math.floor(z / Q); let m = 1e9, i = ci, j = cj; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const [hx, hz] = heart(ci + a, cj + b), d = Math.hypot(hx - x, hz - z); if (d < m) { m = d; i = ci + a; j = cj + b; } }
  const [hx, hz] = heart(i, j); let edge = 1e9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const [ox, oz] = heart(ci + a, cj + b), l = Math.hypot(ox - hx, oz - hz); if (l > 1) edge = Math.min(edge, (((ox + hx) / 2 - x) * (ox - hx) + ((oz + hz) / 2 - z) * (oz - hz)) / l); }
  return { edge, turn: turnOf(i, j) };
}
