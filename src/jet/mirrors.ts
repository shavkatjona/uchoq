import type { Flight } from '../sim/flight';
import { FOG_TOP, WEATHER } from '../world/air';

/** The F/A-18E's three mirrors on the canopy bow, on the picture's grid: the glass inside each frame, right of the middle mirrored from the left */
const TOP = 225, BOTTOM = 820, WIDTH = 1116;
const SIDE: [number, number][] = [[-4, 620], [0, 613], [16, 587], [22, 580], [30, 578], [40, 580], [72, 596], [78, 604], [79, 613], [75, 624], [50, 680], [25, 745], [8, 790], [-4, 830]];
type Tone = [sky: string, low: string, haze: string, land: string, jet: string];
/** Colours of the sky high up and low down, of the haze at the horizon, of the land and of the jet's tail. By judgement, beside the world outside. */
const TONES: Record<'day' | 'dawn' | 'rain' | 'fog' | 'night' | 'snow', Tone> = {
  day: ['#6f9ccb', '#b9cfe0', '#a9b6b8', '#69725a', '#8b9397'], dawn: ['#7d86a8', '#d9b49a', '#c39f83', '#6d5a3e', '#8a7a70'], rain: ['#5d666c', '#7f888c', '#6d7677', '#434a42', '#5f676b'],
  fog: ['#7ba0c6', '#c6d2da', '#d3d8da', '#d9dcdd', '#8b9397'], night: ['#05080f', '#0b101a', '#0c1016', '#06080a', '#12161a'], snow: ['#7ea0c4', '#c0cfdb', '#b4bec6', '#a9b2b8', '#8b9397'],
};

/** What the pilot sees of the world behind: it banks with the horizon ahead, and comes up where the nose goes up. */
export function createMirrors() {
  const canvas = document.getElementById('mirrors') as HTMLCanvasElement, g = canvas.getContext('2d')!;
  let k = 0, last = '';
  /** The mirror on top, its glass */
  const middle = () => { g.beginPath(); g.moveTo(407, 262); g.quadraticCurveTo(408, 251, 420, 249); g.quadraticCurveTo(557, 224, 698, 250); g.quadraticCurveTo(711, 252, 712, 264); g.lineTo(713, 296); g.quadraticCurveTo(711, 308, 698, 307); g.quadraticCurveTo(557, 285, 420, 308); g.quadraticCurveTo(409, 308, 408, 298); g.closePath(); };
  const side = (right: boolean) => { g.beginPath(); SIDE.forEach(([x, y], i) => { const at = right ? WIDTH - x : x; if (i) g.lineTo(at, y); else g.moveTo(at, y); }); g.closePath(); };
  /** `deg`: units for one degree. A curved mirror shows much on a small glass. */
  function world(cx: number, cy: number, deg: number, pitch: number, bank: number, tone: Tone) {
    const at = Math.max(-34, Math.min(34, -pitch * 180 / Math.PI)) * deg, far = 900;
    g.translate(cx, cy); g.rotate(-bank);
    const sky = g.createLinearGradient(0, at - 30 * deg, 0, at); sky.addColorStop(0, tone[0]); sky.addColorStop(1, tone[1]);
    g.fillStyle = sky; g.fillRect(-far, at - far, 2 * far, far);
    const land = g.createLinearGradient(0, at, 0, at + 14 * deg); land.addColorStop(0, tone[2]); land.addColorStop(1, tone[3]);
    g.fillStyle = land; g.fillRect(-far, at, 2 * far, far);
  }
  const cloud = (white: number, tone: Tone) => { if (white > 0.01) { g.globalAlpha = white; g.fillStyle = tone[1]; g.fillRect(0, TOP, WIDTH, BOTTOM - TOP); g.globalAlpha = 1; } };
  return {
    snow: false,
    /** How deep in a cloud, 0 to 1: the mirrors show nothing but white there, grey under the rain */
    mist: 0,
    fit(scale: number, ratio: number, on: boolean) {
      canvas.hidden = !on; last = ''; if (!on) return;
      k = scale * ratio;
      canvas.style.top = `${TOP * scale}px`; canvas.style.height = `${(BOTTOM - TOP) * scale}px`;
      canvas.width = Math.round(WIDTH * k); canvas.height = Math.round((BOTTOM - TOP) * k);
    },
    draw(f: Flight) {
      if (canvas.hidden) return;
      const { pitch, bank } = f.attitude(), w = WEATHER, kind = w.uNight.value ? 'night' : w.uDawn.value ? 'dawn' : w.uFog.value ? 'fog' : w.uRain.value > 0.5 ? 'rain' : this.snow ? 'snow' : 'day';
      const white = Math.max(this.mist, w.uFog.value * Math.max(0, Math.min(1, (FOG_TOP + 30 - f.pos.y) / 60)));
      const now = `${kind}${white.toFixed(2)}${pitch.toFixed(3)}${bank.toFixed(3)}`; if (now === last) return;
      last = now;
      const tone = TONES[kind];
      g.setTransform(k, 0, 0, k, 0, -TOP * k); g.clearRect(0, TOP, WIDTH, BOTTOM - TOP);
      g.save(); middle(); g.clip(); g.save(); world(557, 280, 3, pitch, bank, tone); g.restore(); cloud(white, tone);
      // Both fins, leaning outwards, and the seat with the pilot's helmet before them
      g.fillStyle = tone[4];
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(557 + s * 62, 312); g.lineTo(557 + s * 79, 262); g.lineTo(557 + s * 88, 262); g.lineTo(557 + s * 84, 312); g.fill(); }
      g.beginPath(); g.moveTo(420, 312); g.quadraticCurveTo(557, 288, 694, 312); g.fill();
      g.fillStyle = '#17191b'; g.beginPath(); g.roundRect(521, 284, 72, 40, 8); g.fill();
      g.fillStyle = '#2b2e30'; g.beginPath(); g.ellipse(557, 297, 21, 23, 0, 0, 7); g.fill();
      g.restore();
      for (const right of [false, true]) {
        g.save(); side(right); g.clip(); g.save(); world(right ? WIDTH : 0, 690, 4, pitch, bank, tone); g.restore(); cloud(white, tone);
        // The wing's edge low in the glass
        g.fillStyle = tone[4]; g.beginPath(); g.moveTo(right ? WIDTH + 9 : -9, 742); g.lineTo(right ? WIDTH - 60 : 60, 764); g.lineTo(right ? WIDTH - 60 : 60, 840); g.lineTo(right ? WIDTH + 9 : -9, 840); g.fill();
        g.restore();
      }
      // Glass is never quite clean, and its edge lies in the frame's shadow
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 4; middle(); g.stroke(); side(false); g.stroke(); side(true); g.stroke();
    },
  };
}
