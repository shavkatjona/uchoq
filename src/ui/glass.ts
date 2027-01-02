import { Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { clamp } from '../sim/flight';
import { SUN_DIR, WEATHER } from '../world/air';

const SIZE = 512;

/** Years of wiping leave fine scratches on a canopy. Against the sun only those lying across its rays light up, so they always seem to stand in rings round it. */
function scratches() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = SIZE;
  const mid = SIZE / 2; g.lineCap = 'round';
  for (let i = 0; i < 620; i++) {
    const r = 16 + Math.random() ** 1.3 * (mid - 22), from = Math.random() * 7, long = (5 + Math.random() * 26) / r, bend = (Math.random() - 0.5) * 9;
    g.strokeStyle = `hsla(${30 + Math.random() * 30},60%,92%,${(0.8 * (1 - r / mid) ** 1.4 * (0.3 + Math.random() * 0.7)).toFixed(3)})`; g.lineWidth = 0.6 + Math.random() * 0.8;
    // Not quite round: a scratch is straight or bent its own way.
    g.beginPath(); g.arc(mid + bend, mid - bend, r, from, from + long); g.stroke();
  }
  return c;
}

/** The sun on the canopy: a veil of light that washes out what lies near it, and scratches that glint. How strong is by judgement. */
export function createGlass(before: HTMLElement) {
  const veil = document.createElement('div'), marks = scratches(), v = new Vector3(), q = new Quaternion();
  for (const e of [veil, marks]) { e.style.cssText = `position:absolute;left:0;top:0;width:${SIZE}px;height:${SIZE}px;margin:-${SIZE / 2}px;pointer-events:none;will-change:transform`; e.hidden = true; before.before(e); }
  veil.style.background = 'radial-gradient(closest-side,rgba(255,250,236,.62),rgba(255,244,222,.34) 14%,rgba(255,238,212,.17) 36%,rgba(255,236,210,.06) 66%,rgba(255,236,210,0))';
  return {
    /** `seen`: how much of the sun gets through, 0 to 1. The picture is width by height pixels. */
    draw(eye: PerspectiveCamera, jet: Quaternion, seen: number, width: number, height: number) {
      // In a steep bank the sun can stand below the sills: then the floor and the walls are in its way.
      const above = clamp((v.copy(SUN_DIR).applyQuaternion(q.copy(jet).invert()).y + 0.42) / 0.2, 0, 1);
      const k = WEATHER.uNight.value ? 0 : seen * above * (1 - Math.max(WEATHER.uRain.value, WEATHER.uFog.value));
      v.copy(SUN_DIR).transformDirection(eye.matrixWorldInverse);
      const ahead = -v.z, reach = Math.max(width, height) * 1.5;
      let show = k > 0.02 && ahead > 0.15, x = 0, y = 0;
      if (show) {
        // The picture's middle is not where the nose points, so the whole projection counts.
        v.applyMatrix4(eye.projectionMatrix); x = (v.x + 1) / 2 * width; y = (1 - v.y) / 2 * height;
        show = x > -reach / 2 && x < width + reach / 2 && y > -reach / 2 && y < height + reach / 2;
      }
      veil.hidden = marks.hidden = !show; if (!show) return;
      const at = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      veil.style.transform = `${at} scale(${(reach / SIZE).toFixed(3)})`; veil.style.opacity = k.toFixed(2);
      // As the sun wanders over the glass other scratches catch it.
      marks.style.transform = `${at} rotate(${((x - y) / 70).toFixed(3)}rad) scale(${(reach * 0.5 / SIZE).toFixed(3)})`; marks.style.opacity = k.toFixed(2);
    },
  };
}
