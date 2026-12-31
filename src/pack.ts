import { inflateSync } from 'fflate';

/**
 * Meshes and relief travel as columns of small differences (tools/pack.mjs), squeezed and written as text:
 * a fifth of what the plain numbers weigh. This turns them back.
 */
export const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Reads columns of `n` differences each: all low bytes, then all high bytes. Even numbers are positive, odd ones negative. */
export function columns(text: string) {
  const raw = inflateSync(bytes(text)); let at = 0;
  return (n: number) => {
    const out = new Int32Array(n);
    for (let k = 0; k < n; k++) { const u = raw[at + k] | raw[at + n + k] << 8; out[k] = u & 1 ? -(u + 1) / 2 : u / 2; }
    at += n * 2;
    return out;
  };
}

/** Running sums give the numbers themselves. */
export function summed(d: Int32Array) { for (let k = 1; k < d.length; k++) d[k] += d[k - 1]; return d; }

/** Corners of triangles, each told as how far it lies behind the newest point of its part */
export function corners(d: Int32Array, parts: number[]) {
  let at = 0;
  for (const n of parts) for (let end = at + n, next = 0; at < end; at++) { const p = next - d[at]; d[at] = p; if (p >= next) next = p + 1; }
  return d;
}

export interface PackedJet { head: { scale: number; vertices: number; indices: number; parts: { i: [number, number] }[] }; steps: number[]; data: string }

/** The jet as src/jet/model.ts reads it: a head, 16 bytes a point, then the triangles */
export function jetBytes({ head, steps, data }: PackedJet): ArrayBuffer {
  const read = columns(data), n = head.vertices;
  let words = JSON.stringify(head); words += ' '.repeat((4 - new TextEncoder().encode(words).length % 4) % 4);
  const said = new TextEncoder().encode(words), start = 4 + said.length, file = new ArrayBuffer(start + n * 16 + head.indices * 2), out = new DataView(file);
  out.setUint32(0, said.length, true); new Uint8Array(file, 4).set(said);
  // place x y z, sky, normal x y z, picture u v
  [0, 2, 4, 6, 8, 9, 10, 12, 14].forEach((o, c) => {
    const v = summed(read(n)), s = steps[c];
    for (let k = 0, p = start + o; k < n; k++, p += 16) {
      const x = v[k] * s;
      if (c > 3 && c < 7) out.setInt8(p, x); else if (c > 6) out.setUint16(p, Math.min(x, 65535), true); else out.setInt16(p, Math.max(-32768, Math.min(32767, x)), true);
    }
  });
  new Uint16Array(file, start + n * 16).set(corners(read(head.indices), head.parts.map((p) => p.i[1])));
  return file;
}
