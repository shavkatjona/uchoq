// node lo.mjs jet.glb out.bin (also land/shop.glb) : coarse triangle lists over the same corners, for shadows and for jets far away. Layout: length of the JSON, the JSON {name: count}, then 16 bit numbers.
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder, MeshoptSimplifier as S } from 'meshoptimizer'; import { writeFileSync } from 'node:fs';
await MeshoptDecoder.ready; await S.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (let a = 2; a < process.argv.length; a += 2) {
  const d = await io.read(process.argv[a]), head = {}, out = []; let all = 0, kept = 0;
  for (const n of d.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const s = n.getWorldScale(); m.listPrimitives().forEach((p, i) => {
    const mat = p.getMaterial()?.getName(); const shop = /^bay/.test(n.getName()); if (mat !== 'jet' && !shop) return; const P = p.getAttribute('POSITION'), c = P.getCount(), v = new Float32Array(c * 3), e = []; for (let k = 0; k < c; k++) { P.getElement(k, e); for (let j = 0; j < 3; j++) v[k * 3 + j] = e[j] * s[j]; }
    const I = new Uint32Array(p.getIndices().getArray()), [q] = shop ? S.simplifySloppy(I, v, 3, null, Math.floor(I.length * .2 / 3) * 3, .004) : S.simplify(I, v, 3, Math.floor(I.length * .04 / 3) * 3, .02, ['Prune', 'ErrorAbsolute']); if (c > 65535) throw new Error('too many corners'); head[(n.getName() || m.getName()) + (i ? '_' + i : '')] = q.length; out.push(Uint16Array.from(q)); all += I.length / 3; kept += q.length / 3; }); }
  let h = JSON.stringify(head); while ((h.length + 4) % 2) h += ' '; const b = Buffer.concat([Buffer.from(new Uint32Array([h.length]).buffer), Buffer.from(h), ...out.map((x) => Buffer.from(x.buffer))]); writeFileSync(process.argv[a + 1], b); console.log(process.argv[a + 1], all, '->', kept, b.length >> 10, 'KB');
}
