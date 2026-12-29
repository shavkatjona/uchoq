import { ClampToEdgeWrapping, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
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
  materials: 'materials.webp', parked: 'parked.json',
};
// Sizes in KB, only for an honest progress bar.
const WEIGHT: Record<string, number> = {
  relief: 924, near: 1096, mid: 1316, far: 1463, detail: 55, clouds: 130, trees: 210, land: 60, town: 108, field: 272, materials: 274, parked: 127,
};

export interface Assets {
  world: WorldData;
  near: Texture; mid: Texture; far: Texture; detail: Texture; clouds: Texture; trees: Texture;
  /** Where the towns are, and what a town and a field look like from close by */
  land: Texture; town: Texture; field: Texture;
  /** Photographs of walls, roofs, paving and grass, one layer each; see tools/build_realism.py for the order */
  materials: DataArrayTexture;
  /** A light copy of the F-16 for the parking area */
  parked: ParkedJet;
}

export interface ParkedJet { points: number; scale: number; mesh: string; paint: string }

/** Cuts a sheet of 4 x 4 tiles into layers, so that each can repeat without showing its neighbours. */
async function tiles(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const n = image.width / 4, c = document.createElement('canvas');
  c.width = c.height = image.width;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  const data = new Uint8Array(n * n * 4 * 16);
  for (let k = 0; k < 16; k++) data.set(g.getImageData((k % 4) * n, Math.floor(k / 4) * n, n, n).data, k * n * n * 4);
  const t = new DataArrayTexture(data, n, n, 16);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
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
  f18: { file: 'f18', cockpit: 'f18-cockpit.webp' },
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
  const [world, near, mid, far, detail, clouds, trees, land, town, field, materials, parked] = await Promise.all([
    get('relief').then(async (b) => JSON.parse(await b.text()) as WorldData),
    picture('near').then((u) => texture(u)), picture('mid').then((u) => texture(u)), picture('far').then((u) => texture(u)),
    picture('detail').then((u) => texture(u, true, false)),
    picture('clouds').then((u) => texture(u, false, false)), picture('trees').then((u) => texture(u)),
    picture('land').then((u) => texture(u, false, false)), picture('town').then((u) => texture(u, true)), picture('field').then((u) => texture(u, true, false)),
    picture('materials').then(tiles), get('parked').then(async (b) => JSON.parse(await b.text()) as ParkedJet),
  ]);
  return { world, near, mid, far, detail, clouds, trees, land, town, field, materials, parked };
}

/** Pictures that only the mountain mission needs. The textures exist from the start and stay blank until `loadWinter` fills them. */
const blank = (repeat: boolean): Texture => {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const t: Texture = new Texture(c);
  t.flipY = false; t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping; t.anisotropy = 8;
  return t;
};
export const WINTER = { rock: blank(true), spruces: blank(false), concrete: blank(true) };
const WINTER_FILES: Record<keyof typeof WINTER, string> = { rock: 'snowrock.webp', spruces: 'spruces.webp', concrete: 'concrete.webp' };
let winter: Promise<unknown> | undefined;

/** Fetched once, when the mission is first chosen */
export function loadWinter() {
  return winter ??= Promise.all((Object.keys(WINTER) as (keyof typeof WINTER)[]).map(async (key) => {
    const image = new Image();
    image.src = URL.createObjectURL(await fetched(WINTER_FILES[key]));
    await image.decode();
    WINTER[key].dispose(); WINTER[key].image = image; WINTER[key].needsUpdate = true;
  })).catch((e) => { winter = undefined; throw e; });
}
