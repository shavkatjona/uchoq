import { Quaternion, Vector3 } from 'three';
import { clamp, type Flight } from '../sim/flight';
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
  /** How far down the struts sit that carry the picture's sides on to the edge of a wide screen. */
  rails: number;
  /** The area where the green symbols may appear, and the box they are laid out in. */
  symbols: { outline: [number, number][]; left: number; right: number; top: number; helmet: boolean };
}

/** Head-up display on a glass plate, round gauges and two small screens. */
export const CLASSIC: PanelSpec = {
  boresight: { x: 557, y: 700 }, windowBottom: 1235, screensBottom: 1738, focal: 1.2375, wide: { top: 470, bottom: 1432 }, dials: { top: 1110, bottom: 1890 }, rails: 0,
  parts: { map: [785, 1483, 226, 244], fuel: [921, 1296, 118, 118], state: [106, 1483, 226, 244] },
  symbols: {
    outline: [[452, 509], [668, 509], [774, 642], [750, 760], [735, 900], [722, 1044], [592, 1044], [586, 1010], [530, 1010], [524, 1044], [396, 1044], [382, 900], [364, 760], [342, 642]],
    left: 368, right: 748, top: 505, helmet: false,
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

/** Draws the live instruments; the context is already scaled to the picture's grid. */
/** `small`: on a phone, where only a few large figures can be read. */
export type DrawPanel = (g: CanvasRenderingContext2D, f: Flight, small: boolean) => void;

export function createCockpit(panel: Promise<string>, spec: PanelSpec, drawPanel: DrawPanel) {
  const root = document.getElementById('cockpit')!;
  const image = document.getElementById('panel') as HTMLImageElement;
  const shade = document.getElementById('shade')!, glow = document.getElementById('glow')!, sweep = document.getElementById('sweep')!;
  const rails = document.getElementById('rails')!, bows = document.getElementById('bows')!, frame = document.getElementById('frame')!;
  const canvas = document.getElementById('dials') as HTMLCanvasElement;
  const g = canvas.getContext('2d')!;
  let k = 1, rest = 0, small = false;
  const inv = new Quaternion(), sun = new Vector3();
  let lastShade = -1, url = '', shown = false;
  void panel.then((u) => { url = u; if (shown) wear(); });
  function wear() {
    if (image.src === url) return;
    image.src = url;
    for (const e of [shade, bows, glow]) e.style.maskImage = e.style.webkitMaskImage = `url("${url}")`;
  }

  return {
    show(on: boolean) {
      root.hidden = !on; shown = on;
      if (on && url) wear();
    },

    /** Fits the picture so that its screens sit right above the touch controls. */
    layout(width: number, height: number, controlsTop: number, ratio: number, wide: boolean): View {
      // In a squarish computer window the width is what limits the picture: the screens must stay in sight.
      // Upright, a little of both sides stays off the screen: the head leans in a turn, and the picture must not end in sight.
      const scale = wide ? Math.min(height / (spec.wide.bottom - spec.wide.top), width / 800) : width / (GRID.w * 0.915);
      small = scale < 0.55;
      const top = wide ? height - spec.wide.bottom * scale : Math.min(controlsTop - spec.screensBottom * scale + LOWER * scale, 80), lowered = Math.max(0, top - controlsTop + spec.screensBottom * scale);
      const left = (width - GRID.w * scale) / 2;
      root.classList.toggle('wide', wide);
      root.style.setProperty('--sides', spec.sides ?? '29%');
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

    /** The pilot turns the head: the picture slides by as much as the world behind it. */
    slide(x: number, y: number, turn = '') { root.style.transform = `${turn}translate(${x.toFixed(1)}px,${(rest + y).toFixed(1)}px)`; },
    /** With the head turned far enough nothing of the picture is left to see. */
    hide(on: boolean) { root.style.visibility = on ? 'hidden' : ''; },
    /** While the head is turned the picture's sides melt into the cockpit drawn behind it. */
    melt(on: boolean) { root.classList.toggle('turned', on); },

    draw(f: Flight) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(k, 0, 0, k, 0, -spec.dials.top * k);

      drawPanel(g, f, small);
    },

    /** The sun stands still in the world, so its light moves over the panel as the jet turns. */
    light(quat: Quaternion) {
      sun.copy(SUN_DIR).applyQuaternion(inv.copy(quat).invert());
      const lit = clamp(sun.y * 0.9 + 0.15, 0, 1) * clamp(0.75 + sun.z * 0.45, 0.25, 1);
      // At night only the screens glow, drawn over a panel that is nearly black. Lightning shows it for a moment.
      const night = WEATHER.uNight.value, dull = Math.max(WEATHER.uRain.value, WEATHER.uFog.value), dark = Math.round((night ? 0.86 : (0.34 - 0.34 * lit) * (1 - 0.8 * Math.min(1, WEATHER.uFlash.value * 2))) * 100) / 100;
      if (dark !== lastShade) { shade.style.opacity = String(dark); lastShade = dark; }
      glow.style.opacity = (0.95 * lit * (1 - night)).toFixed(2);
      // The canopy's frame keeps the sun off a band of the panel. The band has a sharp edge, and it wanders as the jet turns.
      const seen = dull || night ? 0 : clamp(sun.y * 2.2, 0, 1) * clamp(1.15 + sun.z * 0.5, 0, 1);
      frame.style.opacity = (0.72 * seen).toFixed(2);
      if (seen) frame.style.transform = `translate(${(-sun.x / Math.max(sun.y, 0.35) * 32).toFixed(1)}%,${(-sun.z / Math.max(sun.y, 0.35) * 24).toFixed(1)}%)`;
      sweep.style.transform = `translate(${(-sun.x * 45).toFixed(1)}%,${(-sun.z * 12).toFixed(1)}%)`;
    },
  };
}
