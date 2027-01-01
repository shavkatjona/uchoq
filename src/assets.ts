import { ClampToEdgeWrapping, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { fetchFile } from './files';
import { jetBytes, type PackedJet } from './pack';
import type { PlaneId } from './planes';
import type { ReliefData } from './sim/terrain-height';

const FILES = {
  relief: 'terrain.json', near: 'ground-near.webp', mid: 'ground-mid.webp', far: 'ground-far.webp',
  detail: 'detail.webp', clouds: 'clouds.webp', trees: 'trees.webp',
  land: 'land.webp', town: 'town.webp', field: 'field.webp',
  materials: 'materials.webp', parked: 'parked.json',
};
/** Pictures that have a small copy (tools/small.py). The game opens with the copy; the real one follows, the most looked at first. */
const SMALL = ['near', 'mid', 'materials', 'field', 'trees', 'far', 'town', 'clouds'] as const;
type Small = (typeof SMALL)[number];
const small = (file: string) => file.replace('.webp', '-s.webp');
// Sizes in KB, only for an honest progress bar.
const WEIGHT: Record<keyof typeof FILES, number> = {
  relief: 270, near: 75, mid: 70, far: 60, detail: 55, clouds: 32, trees: 52, land: 117, town: 24, field: 18, materials: 30, parked: 23,
};

export interface Assets {
  world: ReliefData;
  near: Texture; mid: Texture; far: Texture; detail: Texture; clouds: Texture; trees: Texture;
  /** Where the towns are, and what a town and a field look like from close by */
  land: Texture; town: Texture; field: Texture;
  /** Photographs of walls, roofs, paving and grass, one layer each; see tools/build_realism.py for the order */
  materials: DataArrayTexture;
  /** A light copy of the F-16 for the parking area */
  parked: ParkedJet;
}

export interface ParkedJet { points: number; scale: number; corners: number; data: string }

/** For a phone with little memory the largest pictures come in half size: a quarter of the room, some 80 MB less in flight. */
export const LEAN = { on: false };

async function picture(blob: Blob): Promise<HTMLImageElement | HTMLCanvasElement> {
  const image = new Image(), url = image.src = URL.createObjectURL(blob);
  await image.decode();
  URL.revokeObjectURL(url);
  // The map of the towns (2134) is no photograph, and the clouds (2048 x 512) would lose their soft edges: both stay whole.
  if (!LEAN.on || image.width !== 2048 || image.height !== 2048) return image;
  const c = document.createElement('canvas'); c.width = image.width / 2; c.height = image.height / 2;
  const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, c.width, c.height);
  return c;
}

/** Cuts a sheet of 4 x 4 tiles into layers, so that each can repeat without showing its neighbours. */
function layers(image: HTMLImageElement | HTMLCanvasElement) {
  const n = image.width / 4, c = document.createElement('canvas');
  c.width = c.height = image.width;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  const data = new Uint8Array(n * n * 4 * 16);
  for (let k = 0; k < 16; k++) data.set(g.getImageData((k % 4) * n, Math.floor(k / 4) * n, n, n).data, k * n * n * 4);
  return { data, width: n, height: n, depth: 16 };
}
function tiles(image: HTMLImageElement | HTMLCanvasElement) {
  const { data, width, height, depth } = layers(image), t = new DataArrayTexture(data, width, height, depth);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

function texture(image: HTMLImageElement | HTMLCanvasElement, repeat = false, color = true) {
  const t = new Texture(image);
  t.flipY = false;
  t.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  t.wrapS = t.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

const fetched = async (name: string) => (await fetchFile(name)).blob();

/** Puts the real picture in place of the small copy. The size differs, so the old one has to leave the graphics card first. */
function sharpen(t: Texture, image: unknown) { t.dispose(); t.image = image; t.needsUpdate = true; }

/** Work that must not hold anything up: asked for again, less and less often, until it comes. */
async function surely<T>(work: () => Promise<T>): Promise<T> {
  for (let wait = 4000; ; wait = Math.min(wait * 2, 60_000)) {
    try { return await work(); } catch (e) { console.error(e); await new Promise((done) => setTimeout(done, wait)); }
  }
}

/** `panel`: the picture of the cockpit, which the menu does not need; it is on its way. */
export interface JetFiles { mesh: ArrayBuffer; color: Texture; normal: Texture; orm: Texture; panel: Promise<string> }

const JET_FILES: Record<PlaneId, { file: string; cockpit: string }> = {
  f16: { file: 'jet', cockpit: 'cockpit.webp' },
  f35: { file: 'f35', cockpit: 'f35-cockpit.webp' },
  f18: { file: 'f18', cockpit: 'f18-cockpit.webp' },
  f22: { file: 'f22', cockpit: 'f22-cockpit.webp' },
};

/** Each aircraft is about 0.5 MB and is fetched only when it is chosen. The F-16, which most people meet first, starts with small pictures. */
export async function loadJet(id: PlaneId): Promise<JetFiles> {
  const { file, cockpit } = JET_FILES[id], light = id === 'f16', kinds = ['color', 'normal', 'orm'] as const;
  const [mesh, ...[color, normal, orm]] = await Promise.all([
    fetched(`${file}.json`).then(async (b) => jetBytes(JSON.parse(await b.text()) as PackedJet)),
    ...kinds.map(async (k) => texture(await picture(await fetched(`${file}-${k}${light ? '-s' : ''}.webp`)), false, k === 'color')),
  ]);
  const panel = surely(async () => URL.createObjectURL(await fetched(cockpit)));
  if (light) void panel.then(async () => { for (const [k, t] of [['color', color], ['normal', normal], ['orm', orm]] as const) sharpen(t, await surely(async () => picture(await fetched(`${file}-${k}.webp`)))); });
  return { mesh, color, normal, orm, panel };
}

export async function loadAssets(progress: (share: number) => void): Promise<Assets> {
  const total = Object.values(WEIGHT).reduce((a, b) => a + b, 0);
  let done = 0;
  const get = async (key: keyof typeof FILES) => {
    const blob = await fetched((SMALL as readonly string[]).includes(key) ? small(FILES[key]) : FILES[key]);
    done += WEIGHT[key];
    progress(done / total);
    return blob;
  };
  const image = async (key: keyof typeof FILES) => picture(await get(key));
  const [world, near, mid, far, detail, clouds, trees, land, town, field, materials, parked] = await Promise.all([
    get('relief').then(async (b) => JSON.parse(await b.text()) as ReliefData),
    image('near').then((i) => texture(i)), image('mid').then((i) => texture(i)), image('far').then((i) => texture(i)),
    image('detail').then((i) => texture(i, true, false)),
    image('clouds').then((i) => texture(i, false, false)), image('trees').then((i) => texture(i)),
    image('land').then((i) => texture(i, false, false)), image('town').then((i) => texture(i, true)), image('field').then((i) => texture(i, true, false)),
    image('materials').then(tiles), get('parked').then(async (b) => JSON.parse(await b.text()) as ParkedJet),
  ]);
  return { world, near, mid, far, detail, clouds, trees, land, town, field, materials, parked };
}

/** Fetches the real pictures, two at a time, and hands each to the graphics card alone, so that no frame has to carry them all. */
export async function sharpenAll(a: Assets) {
  const queue: Small[] = [...SMALL];
  const next = async () => {
    for (let key = queue.shift(); key; key = queue.shift()) {
      const k = key, image = await surely(async () => picture(await fetched(FILES[k])));
      sharpen(a[k], k === 'materials' ? layers(image) : image);
    }
  };
  await Promise.all([next(), next()]);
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
