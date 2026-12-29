import { ClampToEdgeWrapping, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import type { PlaneId } from './planes';
import type { ReliefData } from './sim/terrain-height';

export interface WorldData extends ReliefData {
  bearing: number;
  /** x, z, colour triples */
  trees: number[];
}

const FILES = {
  relief: 'terrain.json', near: 'ground-near.webp', mid: 'ground-mid.webp', far: 'ground-far.webp',
  detail: 'detail.webp', clouds: 'clouds.webp', trees: 'trees.webp',
  land: 'land.webp', town: 'town.webp', field: 'field.webp',
};
// Sizes in KB, only for an honest progress bar.
const WEIGHT: Record<string, number> = {
  relief: 924, near: 1096, mid: 1316, far: 1463, detail: 55, clouds: 130, trees: 30, land: 60, town: 108, field: 272,
};

export interface Assets {
  world: WorldData;
  near: Texture; mid: Texture; far: Texture; detail: Texture; clouds: Texture; trees: Texture;
  /** Where the towns are, and what a town and a field look like from close by */
  land: Texture; town: Texture; field: Texture;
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

async function fetched(name: string) {
  const r = await fetch(new URL(name, document.baseURI));
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.blob();
}

export interface JetFiles { mesh: ArrayBuffer; color: Texture; normal: Texture; orm: Texture; cockpitUrl: string }

const JET_FILES: Record<PlaneId, { file: string; cockpit: string }> = {
  f16: { file: 'jet', cockpit: 'cockpit.webp' },
  f35: { file: 'f35', cockpit: 'f35-cockpit.webp' },
};

/** Each aircraft is about 1.2 MB and is fetched only when it is chosen. */
export async function loadJet(id: PlaneId): Promise<JetFiles> {
  const { file, cockpit } = JET_FILES[id];
  const picture = async (name: string, color: boolean) => texture(URL.createObjectURL(await fetched(name)), false, color);
  const [mesh, color, normal, orm, cockpitUrl] = await Promise.all([
    fetched(`${file}.json`).then(async (b) => Uint8Array.from(atob((JSON.parse(await b.text()) as { mesh: string }).mesh), (c) => c.charCodeAt(0)).buffer),
    picture(`${file}-color.webp`, true), picture(`${file}-normal.webp`, false), picture(`${file}-orm.webp`, false),
    fetched(cockpit).then((b) => URL.createObjectURL(b)),
  ]);
  return { mesh, color, normal, orm, cockpitUrl };
}

export async function loadAssets(progress: (share: number) => void): Promise<Assets> {
  const total = Object.values(WEIGHT).reduce((a, b) => a + b, 0);
  let done = 0;
  const get = async (key: keyof typeof FILES) => {
    const blob = await fetched(FILES[key]);
    done += WEIGHT[key];
    progress(done / total);
    return blob;
  };
  const picture = async (key: keyof typeof FILES) => URL.createObjectURL(await get(key));
  const [world, near, mid, far, detail, clouds, trees, land, town, field] = await Promise.all([
    get('relief').then(async (b) => JSON.parse(await b.text()) as WorldData),
    picture('near').then((u) => texture(u)), picture('mid').then((u) => texture(u)), picture('far').then((u) => texture(u)),
    picture('detail').then((u) => texture(u, true, false)),
    picture('clouds').then((u) => texture(u, false, false)), picture('trees').then((u) => texture(u)),
    picture('land').then((u) => texture(u, false, false)), picture('town').then((u) => texture(u, true)), picture('field').then((u) => texture(u, true, false)),
  ]);
  return { world, near, mid, far, detail, clouds, trees, land, town, field };
}
