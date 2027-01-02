import { inside } from './edge';
import { field } from './field';

/** Outlines of the airfield's concrete, read from the satellite picture in squares of 2.5 m. */
export const px = (x: number, y: number) => field({ x: x * 2.5 - 2000, z: y * 2.5 - 2000 });
/** Corners cut twice: concrete turns in a bow there, as wheels do. */
const soft = (p: [number, number][]): [number, number][] => p.flatMap((a, i): [number, number][] => { const b = p[(i + 1) % p.length]; return [[a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]]; });
export const PAVE: [number, number][][] = [
  [[283, 766], [478, 720], [494, 706], [496, 745], [480, 768], [352, 797], [346, 830], [332, 862], [330, 890], [296, 896], [294, 800], [284, 796]],
  [[487, 690], [618, 600], [634, 625], [508, 712]],
  [[500, 700], [634, 606], [640, 614], [506, 712]],
];
export const WAYS: [number, [number, number][]][] = [
  [17, [[492, 708], [512, 745], [539, 832]]], [20, [[625, 612], [778, 522], [800, 522], [900, 545], [1035, 582]]], [15, [[1035, 582], [1039, 640], [1042, 716]]], [15, [[1035, 582], [1130, 562], [1247, 540]]], [18, [[1247, 540], [1262, 600], [1269, 664]]],
  [42, [[355, 992], [1300, 764]]],
];
/** The turning bays between the runway's ends and the taxiway, and a stand by the apron, outlined on the satellite picture. */
export const BAYS: [number, number][][] = ([[[1252, 657], [1279, 650], [1286, 686], [1309, 691], [1317, 703], [1321, 740], [1310, 757], [1306, 775], [1257, 783], [1259, 763], [1277, 748], [1286, 731], [1281, 697], [1277, 684], [1254, 684]], [[301, 886], [330, 886], [326, 920], [323, 931], [330, 960], [337, 973], [354, 984], [371, 980], [377, 999], [363, 1011], [334, 1016], [330, 994], [323, 979], [297, 971], [291, 960], [288, 931], [300, 920]]] as [number, number][][]).map((p) => soft(soft(p)));
export const STAND: [number, number][] = [[353, 800], [387, 807], [393, 817], [391, 834], [357, 839]];
const ALL = [...[...PAVE, ...BAYS, STAND].map((p) => ({ p: p.map(([x, y]) => px(x, y)) })), ...WAYS.map(([w, p]) => ({ p: p.map(([x, y]) => px(x, y)), w: w + 24 }))];
/** Where no tree may stand: on the concrete, and on the strip between runway and taxiway, which an airfield keeps clear. x, z: the world's metres. */
export const clear = (x: number, z: number) => { const [u, v] = field({ x, z }); return Math.abs(u) < 1560 && v > -340 && v < 130 || Math.abs(u) < 1600 && Math.abs(v) < 800 && ALL.some((f) => inside(f, u, v) || [[9, 0], [-9, 0], [0, 9], [0, -9]].some(([a, b]) => inside(f, u + a, v + b))); };
