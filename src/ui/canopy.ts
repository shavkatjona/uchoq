import { Camera, Color, LinearSRGBColorSpace, Matrix4, Mesh, type PerspectiveCamera, PlaneGeometry, Quaternion, Scene, ShaderMaterial, Vector2, Vector3, type WebGLRenderer } from 'three';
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

/** The light inside a cloud from top to bottom: white by day, rosy at dawn, next to none at night, unless night vision makes it an even green glow */
const tones = (sight: boolean) => (sight ? ['#3d7a52', '#336a46', '#275339'] : WEATHER.uNight.value ? ['#10151c', '#0b0f15', '#07090d'] : WEATHER.uDawn.value ? ['#e6cfc8', '#c9aeae', '#a8939b'] : ['#e3e8ec', '#c3cbd2', '#aeb8c0']);
const lightInside = (sight: boolean) => { const [a, b, c] = tones(sight); return `${a},${b} 60%,${c}`; };

/** The jet's own lamps, seen from inside a cloud at night. `side`: how far the head is turned to the left, in radians; `wide`: what the eye takes in from side to side; `beam`, `flame`: landing light and burner, 0 to 1 */
export interface Own { side: number; wide: number; beam: number; flame: number }

/**
 * A lamp cannot be seen through the mist, but it lights the mist round itself: red at the left wing, green at the right one, white ahead of the landing light, orange behind
 * with the burner lit. That it does is plain physics; how bright and how wide is by judgement.
 */
export function halos({ side, wide, beam, flame }: Own) {
  const list: string[] = [], glow = (at: number, color: string, k: number, rx: number, ry: number, y: number) => {
    // The nearest way round, so that the flame behind is there over either shoulder
    const off = Math.atan2(Math.sin(at - side), Math.cos(at - side)), x = 50 - off / wide * 100;
    if (k > 0.01 && Math.abs(x - 50) < 50 + rx) list.push(`radial-gradient(${rx}% ${ry}% at ${x.toFixed(1)}% ${y}%,rgba(${color},${k.toFixed(2)}),rgba(${color},${(k * 0.35).toFixed(2)}) 45%,rgba(${color},0))`);
  };
  glow(1.85, '170,34,22', 0.45, 190, 90, 55); glow(-1.85, '30,160,84', 0.38, 190, 90, 55);
  glow(0, '196,204,200', 0.5 * beam, 95, 62, 64); glow(Math.PI, '214,112,44', 0.7 * flame, 200, 100, 55);
  return list;
}

/**
 * The same white drawn into the world's picture, between the world and the jet: with the head turned the sills, the seat and the wing stand before the mist, not behind it.
 */
export function createMist() {
  const u = { uThick: { value: 0 }, uTop: { value: new Color() }, uMid: { value: new Color() }, uLow: { value: new Color() }, uTurn: { value: new Matrix4() }, uView: { value: new Vector2() }, uGone: { value: 0 }, uLamps: { value: new Vector3() } };
  const sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    // The colours are the page's own ones, written as they are.
    fragmentShader: `varying vec2 vAt; uniform float uThick, uGone; uniform vec3 uTop, uMid, uLow, uLamps; uniform vec2 uView; uniform mat4 uTurn;
      float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5); }
      float n(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1, 0, 0)), f.x), mix(h(i + vec3(0, 1, 0)), h(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h(i + vec3(0, 0, 1)), h(i + vec3(1, 0, 1)), f.x), mix(h(i + vec3(0, 1, 1)), h(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      vec3 lamp(vec3 d, vec3 at, vec3 color, float k, float wide) { float a = acos(clamp(dot(d, normalize(at)), -1.0, 1.0)) / wide; return color * k * exp(-a * a * 2.2); }
      void main() {
        vec3 d = normalize((uTurn * vec4(vAt * uView, -1.0, 0.0)).xyz); float y = 0.5 - 0.5 * vAt.y;
        vec3 c = y < 0.6 ? mix(uTop, uMid, y / 0.6) : mix(uMid, uLow, (y - 0.6) / 0.4);
        vec3 p = d * 3.2 - vec3(0.0, 0.0, uGone); float b = 0.65 * n(p) + 0.35 * n(p * 2.3);
        c += lamp(d, vec3(-1.0, -0.1, 0.3), vec3(0.67, 0.13, 0.09), 0.26 * uLamps.x, 1.0) + lamp(d, vec3(1.0, -0.1, 0.3), vec3(0.12, 0.63, 0.33), 0.22 * uLamps.x, 1.0)
          + lamp(d, vec3(0.0, -0.2, -1.0), vec3(0.77, 0.8, 0.78), 0.5 * uLamps.y, 0.5) + lamp(d, vec3(0.0, -0.1, 1.0), vec3(0.84, 0.44, 0.17), 0.7 * uLamps.z, 1.1);
        gl_FragColor = vec4(c * (0.86 + 0.28 * b), uThick);
      }` })), scene = new Scene(), flat = new Camera(), q = new Quaternion();
  sheet.frustumCulled = false; scene.add(sheet);
  return {
    draw(renderer: WebGLRenderer, eye: PerspectiveCamera, jet: Quaternion, thick: number, speed: number, dt: number, sight: boolean, own: Own) {
      if (thick < 0.02) return;
      const [a, b, c] = tones(sight), lit = WEATHER.uNight.value && !sight ? 1 : 0;
      for (const [to, from] of [[u.uTop, a], [u.uMid, b], [u.uLow, c]] as const) to.value.setStyle(from, LinearSRGBColorSpace);
      u.uThick.value = Math.min(1, thick * 1.06); u.uGone.value = (u.uGone.value + dt * speed / 60) % 289; u.uLamps.value.set(lit, lit * own.beam, lit * own.flame);
      u.uView.value.set(Math.tan(eye.fov * Math.PI / 360) * eye.aspect, Math.tan(eye.fov * Math.PI / 360));
      u.uTurn.value.makeRotationFromQuaternion(q.copy(jet).invert().multiply(eye.quaternion));
      const auto = renderer.autoClear; renderer.autoClear = false; renderer.render(scene, flat); renderer.autoClear = auto;
    },
  };
}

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
    draw(dt: number, mist: number, rain: number, speed: number, x: number, y: number, width: number, height: number, inside: boolean, sight = false, own: Own | null = null, turned = false) {
      thick += (mist - thick) * Math.min(1, dt * (mist > thick ? 5 : 8));
      white.hidden = thick < 0.02 || turned; if (!white.hidden) { white.style.opacity = (inside ? Math.min(1, thick * 1.06) : thick * 0.93).toFixed(3); white.style.height = `${height}px`;
        const now = [...(own && !sight && WEATHER.uNight.value ? halos(own) : []), `linear-gradient(${lightInside(sight)})`].join(','); if (now !== light) { if (!light) for (const d of layers) d.style.backgroundImage = `url(${billows()})`; white.style.background = light = now; }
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
