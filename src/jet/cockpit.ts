import { createMirrors } from './mirrors';
import { Quaternion, Vector3 } from 'three';
import { drawBoot, type Screen } from './boot';
import { readings } from './readings';
import { clamp, type Flight } from '../sim/flight';
import { fileUrl } from '../files';
import { SUN_DIR, WEATHER } from '../world/air';

/** Every cockpit picture is measured on a 1116 x 2000 grid; all positions below are on it. */
const GRID = { w: 1116, h: 2000 };

/** On an upright phone the pilot sits higher: the picture stands this much lower on its grid, partly behind the controls, and the world gets the room.
 *  The screens come up when the head goes down to them. */
const LOWER = 234;

export interface PanelSpec {
  /** Where straight ahead is, how low the windows reach, and the lower edge of the screens. */
  boresight: { x: number; y: number };
  windowBottom: number;
  screensBottom: number;
  /** Focal length as a share of the picture's width. */
  focal: number;
  /** Held sideways, only this part of the picture fits. */
  wide: { top: number; bottom: number };
  /** The part of the picture that has live instruments. */
  dials: { top: number; bottom: number };
  /** The screens the lesson points at: x, y, width, height */
  parts: Record<'map' | 'fuel' | 'state', [number, number, number, number]>;
  /** The same where a phone's simpler screens have them elsewhere */
  few?: Partial<PanelSpec['parts']>;
  /** Held sideways the canopy's bow is left out: above this line only the glass in the middle is shown. */
  sides?: string;
  /** How far an upright cockpit may move up, in pixels, and that it always does, not only with weapons on board: the F-16's two screens lie lowest of all, behind lever and stick. */
  raise?: number;
  /** In the picture, where the head-up display's post stands on a wide screen; what is beside it there is cut off */
  glass?: string;
  /** How far down the struts sit that carry the picture's sides on to the edge of a wide screen. */
  rails: number;
  /** It has mirrors on the canopy bow, see mirrors.ts */
  mirrors?: boolean;
  /** What is left of the panel at night without the screens' light. Round gauges have lamps of their own, which here light the whole panel a little. */
  flood?: string;
  /** Picture of its letters and scales, which are lit from behind at night */
  lit?: string;
  /** Its screens, in the order in which they wake */
  screens: Screen[];
  /** The area where the green symbols may appear, and the box they are laid out in. */
  symbols: { outline: [number, number][]; /** The edge of the hood from right to left, where the glass goes on below the signs */ foot?: [number, number][]; /** Outer side of the plate's bright cut edge, where the picture has one */ rim?: [number, number][]; left: number; right: number; top: number; helmet: boolean; /** Writes the hardest pull of the flight on the glass */ peak?: boolean; /** Its ladder's lines point at the horizon, the more so the steeper */ bent?: boolean; /** A small sight on the helmet's visor, by day */ sight?: boolean; /** Two arrows run together as the ground comes near */ chevrons?: boolean };
}

/** Head-up display on a glass plate, round gauges and two small screens. */
export const CLASSIC: PanelSpec = {
  boresight: { x: 557, y: 700 }, windowBottom: 1235, screensBottom: 1738, focal: 1.2375, wide: { top: 470, bottom: 1432 }, dials: { top: 912, bottom: 1890 }, rails: 0, flood: '#2b3833', lit: 'cockpit-lit.webp', screens: [[106, 1483, 226, 244], [785, 1483, 226, 244]],
  parts: { map: [785, 1483, 226, 244], fuel: [921, 1296, 118, 118], state: [106, 1483, 226, 244] },
  raise: 80,
  symbols: {
    sight: true, chevrons: true,
    rim: [[316, 645], [427, 485], [687, 485], [802, 645], [774, 645], [668, 509], [452, 509], [342, 645]],
    outline: [[452, 509], [668, 509], [774, 642], [750, 760], [735, 900], [722, 1044], [592, 1044], [586, 1010], [530, 1010], [524, 1044], [396, 1044], [382, 900], [364, 760], [342, 642]],
    left: 368, right: 748, top: 505, helmet: false, peak: true,
  },
};

/** Where the dark hood over the F-35's wide screen begins, on the picture's grid */
export const HOOD = 805;

export interface View {
  scale: number;
  left: number;
  top: number;
  boresight: { x: number; y: number };
  /** Pixels per unit of tangent now, and before the view widens with speed. */
  focal: number;
  lens: number;
  /** Height of the part of the screen where the world can be seen. */
  bottom: number;
  symbols: PanelSpec['symbols'];
  parts: PanelSpec['parts'];
  /** How far the pilot can look to a side, up and down at the screens, in pixels on the picture. */
  reach: { x: number; up: number; down: number };
}

/**
 * At night the screens are the lamps of the cockpit. Their own picture, shrunk until nothing but the light is left, falls on the
 * panel round them: near a bright screen the bezel and switches can be seen, and a red warning reddens them.
 * How far and how strongly is by judgement.
 */
function createSpill(out: HTMLCanvasElement, dials: { top: number; bottom: number }, flood = '#1f232b') {
  const g = out.getContext('2d')!, steps = [[448, 288], [112, 72], [28, 18], [9, 6]].map(([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, w, h, g: c.getContext('2d')! }; });
  const ghost = (document.getElementById('ghost') as HTMLCanvasElement).getContext('2d')!;
  const { width: w, height: h } = out, y = dials.top / GRID.h * h, tall = (dials.bottom - dials.top) / GRID.h * h;
  return (screens: HTMLCanvasElement) => {
    let from = screens;
    for (const s of steps) { s.g.imageSmoothingQuality = 'high'; s.g.fillStyle = '#000'; s.g.fillRect(0, 0, s.w, s.h); s.g.drawImage(from, 0, 0, s.w, s.h); from = s.c; }
    // The hood keeps the screens' light off the glass ahead, but the canopy overhead mirrors them, upside down and drawn wide by its curve.
    ghost.setTransform(1, 0, 0, -1, 0, 144); ghost.drawImage(steps[0].c, 0, 0, 224, 144);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.imageSmoothingQuality = 'high';
    g.fillStyle = flood; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    // Close by and strong, then wide and weak. A picture drawn larger than its screens reaches past their edge.
    for (const [i, alpha, times, over] of [[2, 1, 2, 1.06], [3, 1, 2, 1.45]]) {
      g.globalAlpha = alpha;
      for (let n = 0; n < times; n++) g.drawImage(steps[i].c, w / 2 * (1 - over), y + tall / 2 * (1 - over), w * over, tall * over);
    }
  };
}

/**
 * How much of a screen's contrast the daylight takes, 0 to 1. With the sun ahead the hood shades the screens, from behind the pilot's back it falls
 * straight on their glass. Under cloud or in fog there is only a little light from everywhere. Strengths by judgement: the figures must stay readable.
 */
export function sheen(sun: { x: number; y: number; z: number }, dull: number) {
  return clamp((sun.z + 0.05) / 0.6, 0, 1) * clamp(sun.y * 9, 0, 1) * (1 - dull) + 0.2 * dull;
}

/** Daylight on the screens' glass: a thin veil, and in it the brighter streak where the sun is mirrored. It runs on from one screen to the next and wanders as the jet turns. */
function wash(g: CanvasRenderingContext2D, screens: Screen[], { most, mid, tone }: { most: number; mid: number; tone: string }) {
  const veil = g.createLinearGradient(mid - 330, 0, mid + 330, 210);
  for (const [at, part] of [[0, 0.07], [0.3, 0.09], [0.44, 0.25], [0.56, 0.25], [0.62, 0.1], [1, 0.07]]) veil.addColorStop(at, `rgba(${tone},${(part * most).toFixed(3)})`);
  g.save(); g.translate(0, 1000); g.fillStyle = veil;
  for (const [x, y, w, h] of screens) g.fillRect(x, y - 1000, w, h);
  g.restore();
}

/** Draws the live instruments; the context is already scaled to the picture's grid. */
/** `small`: on a phone, where only a few large figures can be read. */
export type DrawPanel = (g: CanvasRenderingContext2D, f: Flight, small: boolean) => void;

export function createCockpit(panel: Promise<string>, spec: PanelSpec, drawPanel: DrawPanel) {
  const root = document.getElementById('cockpit')!;
  const image = document.getElementById('panel') as HTMLImageElement;
  const shade = document.getElementById('shade')!, glow = document.getElementById('glow')!, sweep = document.getElementById('sweep')!, spill = document.getElementById('spill') as HTMLCanvasElement, ghost = document.getElementById('ghost')!, lit = document.getElementById('lit') as HTMLImageElement, spread = createSpill(spill, spec.dials, spec.flood);
  const rails = document.getElementById('rails')!, bows = document.getElementById('bows')!, frame = document.getElementById('frame')!;
  const canvas = document.getElementById('dials') as HTMLCanvasElement, mirrors = createMirrors();
  const g = canvas.getContext('2d')!;
  let k = 1, rest = 0, small = false;
  const inv = new Quaternion(), sun = new Vector3(); const washed = { most: 0, mid: 0, tone: '' };
  let melted = '', broad = false, mood = 'x', lastShade = -1, url = '', shown = false, spilt = 0;
  void panel.then((u) => { url = u; if (shown) wear(); });
  function wear() {
    if (image.src === url) return;
    image.src = url;
    // Without it the black round the lit letters would lie over the world outside.
    for (const e of [shade, spill, lit, bows, glow]) e.style.maskImage = e.style.webkitMaskImage = `url("${url}")`;
  }

  return {
    show(on: boolean) {
      root.hidden = !on; shown = on;
      if (on && url) wear();
    },

    /** Fits the picture so that its screens sit right above the touch controls. */
    /** `clear`: with weapons on board an upright cockpit stands higher, so that their buttons do not cover the big screens; but its symbols stay below this line, where the words on top end. */
    layout(width: number, height: number, controlsTop: number, ratio: number, wide: boolean, clear = Infinity): View {
      // In a squarish computer window the width is what limits the picture: the screens must stay in sight.
      // Upright, a little of both sides stays off the screen: the head leans in a turn, and the picture must not end in sight.
      const scale = wide ? Math.min(height / (spec.wide.bottom - spec.wide.top), width / 800) : width / (GRID.w * 0.915);
      small = scale < 0.55;
      const stand = Math.min(controlsTop - spec.screensBottom * scale + LOWER * scale, 80);
      const top = wide ? height - spec.wide.bottom * scale : stand - Math.min(spec.raise ?? 64, Math.max(0, stand + spec.symbols.top * scale - clear)), lowered = Math.max(0, top - controlsTop + spec.screensBottom * scale);
      const left = (width - GRID.w * scale) / 2;
      root.classList.toggle('wide', broad = wide);
      root.style.setProperty('--sides', spec.sides ?? '29%'); root.style.setProperty('--glass', spec.glass ?? '27.5%');
      root.classList.toggle('helmet', spec.symbols.helmet);
      rails.style.display = wide ? 'block' : 'none';
      rails.style.transform = `translateY(${spec.rails * scale}px)`;
      root.style.left = `${left}px`;
      root.style.width = `${GRID.w * scale}px`;
      rest = top;
      root.style.transform = `translateY(${top}px)`;
      root.style.height = `${GRID.h * scale}px`;
      canvas.style.top = `${spec.dials.top * scale}px`;
      canvas.style.height = `${(spec.dials.bottom - spec.dials.top) * scale}px`;
      k = scale * ratio;
      mirrors.fit(scale, ratio, !!spec.mirrors && !wide);
      canvas.width = Math.round(GRID.w * k);
      canvas.height = Math.round((spec.dials.bottom - spec.dials.top) * k);
      return {
        scale, left, top, focal: spec.focal * GRID.w * scale, lens: spec.focal * GRID.w * scale, bottom: wide ? height : Math.ceil(top + spec.windowBottom * scale),
        reach: wide ? { x: Math.min(880 * scale - left, 0.45 * spec.focal * GRID.w * scale), up: 0.3 * spec.focal * GRID.w * scale, down: Math.max(0, spec.screensBottom + 14 - spec.wide.bottom) * scale + 0.02 * height }
          : { x: 0.24 * width, up: 60, down: 40 + lowered },
        boresight: { x: left + spec.boresight.x * scale, y: top + spec.boresight.y * scale }, symbols: spec.symbols, parts: small ? { ...spec.parts, ...spec.few } : spec.parts,
      };
    },

    get small() { return small; },
    /** Snow lies on the land behind */
    snow(on: boolean) { mirrors.snow = on; },
    high: !!spec.raise,
    map: spec.parts.map, state: spec.parts.state,

    /** Which place of the picture lies under a point of the page, however the head is turned */
    under(x: number, y: number): [number, number] {
      const r = canvas.getBoundingClientRect();
      return [(x - r.left) / r.width * GRID.w, spec.dials.top + (y - r.top) / r.height * (spec.dials.bottom - spec.dials.top)];
    },

    /** The pilot turns the head: the picture slides by as much as the world behind it. */
    slide(x: number, y: number, turn = '') { root.style.transform = `${turn}translate(${x.toFixed(1)}px,${(rest + y).toFixed(1)}px)`; },
    /** With the head turned far enough nothing of the picture is left to see. */
    hide(on: boolean) { root.style.visibility = on ? 'hidden' : ''; },
    /** While the head is turned the picture's sides melt into the cockpit drawn behind it. */
    melt(on: boolean) { root.classList.toggle('turned', on); },
    /** How far they have melted, 0 to 1: it must not happen at a stroke */
    blend(k: number) {
      // Sideways the picture's own edge goes first, the struts beside it take longer.
      const edge = Math.max(0, 1 - k * (broad ? 4 : 1)).toFixed(2), struts = (1 - k).toFixed(2); if (edge + struts === melted) return;
      melted = edge + struts; root.style.setProperty('--edge', `rgba(0,0,0,${edge})`); root.style.setProperty('--struts', struts);
    },

    draw(f: Flight) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(k, 0, 0, k, 0, -spec.dials.top * k);

      drawPanel(g, f, small);
      mirrors.draw(f);
      if (washed.most > 0.01) wash(g, spec.screens, washed);
      if (f.power > 0) drawBoot(g, spec.screens, readings.awake);
      spill.hidden = ghost.hidden = !WEATHER.uNight.value; lit.hidden = spill.hidden || !spec.lit;
      if (!lit.hidden && lit.dataset.of !== spec.lit) { lit.dataset.of = spec.lit; lit.src = fileUrl(spec.lit!); }
      if (!spill.hidden && performance.now() - spilt > 200) { spilt = performance.now(); spread(canvas); }
    },

    /** The sun stands still in the world, so its light moves over the panel as the jet turns. */
    /** `mist`: how deep in a cloud, 0 to 1. In there the light comes from everywhere and nothing throws a shadow. */
    light(quat: Quaternion, mist = 0) {
      mirrors.mist = mist;
      sun.copy(SUN_DIR).applyQuaternion(inv.copy(quat).invert());
      const lit = clamp(sun.y * 0.9 + 0.15, 0, 1) * clamp(0.75 + sun.z * 0.45, 0.25, 1);
      // At night the light comes from the screens, see createSpill. Lightning shows it for a moment.
      const night = WEATHER.uNight.value, rain = WEATHER.uRain.value, fog = WEATHER.uFog.value, dawn = WEATHER.uDawn.value, dull = Math.max(rain, fog, mist);
      // At dawn the sun stands low: ahead it leaves the panel in a dim, brownish shade, from behind it lies on it like gold. Under the rain cloud the light is flat, grey and weak,
      // in fog pale and without any sun. The world outside has these lights already; how strong they are in here is by judgement.
      const behind = dawn * clamp(0.5 + 0.8 * sun.z + 0.25 * Math.abs(sun.x), 0, 1), day = 0.34 - 0.34 * lit;
      const level = night ? 0 : dawn ? 0.5 - 0.38 * behind : day + (0.46 - day) * rain + (0.16 - day) * fog * (1 - rain), dark = Math.round(level * (1 - 0.8 * Math.min(1, WEATHER.uFlash.value * 2)) * 100) / 100;
      if (dark !== lastShade) { shade.style.opacity = String(dark); lastShade = dark; }
      const kind = dawn ? 'dawn' : fog ? 'fog' : rain > 0.5 ? 'rain' : '';
      if (kind !== mood) { mood = kind; root.dataset.light = kind; }
      washed.most = night ? 0 : sheen(sun, dull); washed.mid = GRID.w / 2 - sun.x * 620; washed.tone = dawn ? '255,206,150' : '255,246,228';
      glow.style.opacity = (0.95 * (dawn ? behind : lit * (1 - dull)) * (1 - night)).toFixed(2);
      // The canopy's frame keeps the sun off a band of the panel. The band has a sharp edge, and it wanders as the jet turns.
      const seen = rain || fog || night ? 0 : (1 - mist) * clamp(sun.y * 2.2, 0, 1) * clamp(1.15 + sun.z * 0.5, 0, 1);
      frame.style.opacity = (0.72 * seen).toFixed(2);
      if (seen) frame.style.transform = `translate(${(-sun.x / Math.max(sun.y, 0.35) * 32).toFixed(1)}%,${(-sun.z / Math.max(sun.y, 0.35) * 24).toFixed(1)}%)`;
      sweep.style.transform = `translate(${(-sun.x * 45).toFixed(1)}%,${(-sun.z * 12).toFixed(1)}%)`;
    },
  };
}
