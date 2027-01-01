import { WEATHER } from '../world/air';

/** What stands between the pilot's eye and the world: raindrops on the glass, and the white inside of a cloud. */
const MOST = 110;
interface Drop { x: number; y: number; r: number; run: number }

/** One drop, drawn once: like a small lens it shows the ground above and the sky below, with a bright edge. */
function lens() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 64;
  const body = g.createLinearGradient(0, 4, 0, 60);
  body.addColorStop(0, 'rgba(24,30,34,.45)'); body.addColorStop(0.45, 'rgba(120,132,140,.22)'); body.addColorStop(1, 'rgba(226,234,240,.72)');
  g.fillStyle = body; g.beginPath(); g.ellipse(32, 32, 24, 28, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(10,14,17,.35)'; g.lineWidth = 3; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(24, 18, 4, 5.5, 0.5, 0, 7); g.fill();
  return c;
}

/** Thicker and thinner places of a cloud, soft and without an order */
function billows() {
  const n = 256, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = n;
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * n, y = Math.random() * n, r = n * (0.07 + 0.16 * Math.random()), soft = g.createRadialGradient(x, y, 0, x, y, r), tone = i % 2 ? '255,255,255' : '104,116,128';
    soft.addColorStop(0, `rgba(${tone},${i % 2 ? 0.34 : 0.26})`); soft.addColorStop(1, `rgba(${tone},0)`); g.fillStyle = soft; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  return c.toDataURL();
}

/** The light inside a cloud: white by day, rosy at dawn, next to none at night, unless night vision makes it an even green glow */
const lightInside = (sight: boolean) => (sight ? '#3d7a52,#336a46 60%,#275339' : WEATHER.uNight.value ? '#10151c,#0b0f15 60%,#07090d' : WEATHER.uDawn.value ? '#e6cfc8,#c9aeae 60%,#a8939b' : '#e3e8ec,#c3cbd2 60%,#aeb8c0');

export function createCanopy(before: HTMLElement) {
  const page = document.createElement('canvas'), g = page.getContext('2d')!, white = document.createElement('div');
  page.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none'; white.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
  // Two layers of billows come towards the eye by turns, so that one sees the speed in the white.
  const layers = [0, 0.5].map(() => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:-5%;background-size:100% 100%;will-change:transform,opacity'; white.append(d); return d; });
  page.hidden = white.hidden = true;
  before.before(page, white);
  const drops: Drop[] = [], one = lens(), R = Math.random;
  let w = 0, h = 0, wait = 0, thick = 0, clean = true, light = '', gone = 0;
  const born = (d: Drop) => { d.x = R(); d.y = R(); d.r = 0.35 + R() ** 3 * 0.9; d.run = 0; return d; };
  return {
    /** How white it is outside now, 0 to 1 */
    get white() { return thick; },
    clear() { thick = 0; white.hidden = true; drops.length = 0; },
    /**
     * `mist`: how deep in a cloud. From `inside` nothing at all is seen through it; from outside the jet itself must not vanish. `sight`: seen with night vision. `rain`: 0 to 1. `speed` in m/s: standing still the drops sit and slowly run down; in flight the air
     * drives them back, away from the point (x, y) that the jet flies towards.
     */
    draw(dt: number, mist: number, rain: number, speed: number, x: number, y: number, width: number, height: number, inside: boolean, sight = false) {
      thick += (mist - thick) * Math.min(1, dt * (mist > thick ? 5 : 8));
      white.hidden = thick < 0.02; if (!white.hidden) { white.style.opacity = (inside ? Math.min(1, thick * 1.06) : thick * 0.93).toFixed(3); white.style.height = `${height}px`;
        const now = lightInside(sight); if (now !== light) { if (!light) for (const d of layers) d.style.backgroundImage = `url(${billows()})`; white.style.background = `linear-gradient(${light = now})`; }
        gone += dt * speed / 190;
        layers.forEach((d, i) => { const t = (gone + i * 0.5) % 1; d.style.transformOrigin = `${x.toFixed(0)}px ${y.toFixed(0)}px`; d.style.transform = `scale(${(1 + 2.2 * t * t).toFixed(3)})`; d.style.opacity = (Math.sin(t * Math.PI) * (sight ? 0.16 : WEATHER.uNight.value ? 0.07 : 0.75)).toFixed(3); });
      }
      if (!rain && clean) return;
      if (!rain) { clean = page.hidden = true; drops.length = 0; return; }
      // Half the points of the screen and thirty pictures a second are enough for something this near and blurred.
      if ((wait -= dt) > 0) return;
      const step = Math.min(0.1, 0.033 - wait); wait = 0.033; clean = page.hidden = false;
      const W = Math.round(width / 1.5), H = Math.round(height / 1.5);
      if (W !== w || H !== h) { page.width = w = W; page.height = h = H; page.style.width = `${width}px`; page.style.height = `${height}px`; }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      while (drops.length < MOST * rain) drops.push(born({ x: 0, y: 0, r: 0, run: 0 }));
      drops.length = Math.min(drops.length, Math.ceil(MOST * rain));
      const unit = Math.min(w, h) / 90, air = Math.min(1, Math.max(0, (speed - 25) / 60)), cx = x / width, cy = y / height;
      for (const d of drops) {
        const dx = (d.x - cx) * w, dy = (d.y - cy) * h, far = Math.hypot(dx, dy) || 1;
        // Bigger drops give way first; near the middle, where the air meets the glass head on, they hardly move.
        d.run += (air * (0.25 + far / w * 2.6) * (0.5 + d.r) + (1 - air) * (d.r > 0.75 ? 0.05 : 0) - d.run) * Math.min(1, step * 6);
        const vx = dx / far * air, vy = dy / far * air + (1 - air);
        d.x += vx * d.run * step; d.y += vy * d.run * step * (w / h);
        // A drop on its way loses water to its trail.
        d.r -= step * d.run * 0.42 * air;
        if (d.r < 0.16 || d.x < -0.05 || d.x > 1.05 || d.y < -0.05 || d.y > 1.05 || R() < step * 0.05) { born(d); continue; }
        const long = 1 + air * Math.min(9, d.run * 7), size = d.r * unit * (1.5 - 0.95 * air);
        g.setTransform(1, 0, 0, 1, d.x * w, d.y * h); g.rotate(Math.atan2(vy, vx) - Math.PI / 2); g.globalAlpha = 0.85 - 0.4 * air;
        g.drawImage(one, -size, -size * long * 1.6, size * 2, size * 2 * long);
      }
      g.globalAlpha = 1;
    },
  };
}
