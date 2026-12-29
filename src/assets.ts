import { ClampToEdgeWrapping, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import type { ReliefData } from './sim/terrain-height';

export interface WorldData extends ReliefData {
  bearing: number;
  /** x, z, colour triples */
  trees: number[];
  houses: number[];
}

const FILES = {
  relief: 'terrain.json', near: 'ground-near.webp', mid: 'ground-mid.webp', far: 'ground-far.webp',
  detail: 'detail.webp', clouds: 'clouds.webp', trees: 'trees.webp', cockpit: 'cockpit.webp',
  jet: 'jet.json', jetColor: 'jet-color.webp', jetNormal: 'jet-normal.webp', jetOrm: 'jet-orm.webp',
};
// Sizes in KB, only for an honest progress bar.
const WEIGHT: Record<string, number> = {
  relief: 924, near: 1096, mid: 1316, far: 1463, detail: 55, clouds: 130, trees: 30, cockpit: 147,
  jet: 862, jetColor: 82, jetNormal: 79, jetOrm: 45,
};

export interface Assets {
  world: WorldData;
  near: Texture; mid: Texture; far: Texture; detail: Texture; clouds: Texture; trees: Texture;
  jet: ArrayBuffer;
  jetColor: Texture; jetNormal: Texture; jetOrm: Texture;
  cockpitUrl: string;
}

async function texture(url: string, repeat = false, color = true) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const t = new Texture(image);
  t.flipY = false;
  t.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  t.wrapS = t.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export async function loadAssets(progress: (share: number) => void): Promise<Assets> {
  const total = Object.values(WEIGHT).reduce((a, b) => a + b, 0);
  let done = 0;
  const get = async (key: keyof typeof FILES) => {
    const r = await fetch(new URL(FILES[key], document.baseURI));
    if (!r.ok) throw new Error(`${FILES[key]}: ${r.status}`);
    const blob = await r.blob();
    done += WEIGHT[key];
    progress(done / total);
    return blob;
  };
  const picture = async (key: keyof typeof FILES) => URL.createObjectURL(await get(key));
  const [world, near, mid, far, detail, clouds, trees, cockpitUrl, jet, jetColor, jetNormal, jetOrm] = await Promise.all([
    get('relief').then(async (b) => JSON.parse(await b.text()) as WorldData),
    picture('near').then((u) => texture(u)), picture('mid').then((u) => texture(u)), picture('far').then((u) => texture(u)),
    picture('detail').then((u) => texture(u, true, false)),
    picture('clouds').then((u) => texture(u, false, false)), picture('trees').then((u) => texture(u)),
    picture('cockpit'),
    get('jet').then(async (b) => Uint8Array.from(atob((JSON.parse(await b.text()) as { mesh: string }).mesh), (c) => c.charCodeAt(0)).buffer), picture('jetColor').then((u) => texture(u)),
    picture('jetNormal').then((u) => texture(u, false, false)), picture('jetOrm').then((u) => texture(u, false, false)),
  ]);
  return { world, near, mid, far, detail, clouds, trees, cockpitUrl, jet, jetColor, jetNormal, jetOrm };
}
