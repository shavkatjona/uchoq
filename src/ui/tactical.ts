import { MILE, miles } from './units';
import type { Vector3 } from 'three';
import { KNOTS, type Flight } from '../sim/flight';
import { RUNWAY } from '../sim/terrain-height';
import { BEARING } from '../world/air';
import { relief } from './mfd';
import { touch } from '../jet/touch';

const W = 712, H = 558;
const CYAN = '#5fd4f5', BLUE = '#4aa3ff', WHITE = '#eef4f6', GREEN = '#59f08a', RED = '#ff5a45';

/**
 * The F-35's tactical picture, 10 by 7 inches, half of its screen: dark ground, range rings, a compass rose
 * and the jet itself in blue.
 */
/** What the radar and the eyes of the jet have found: the main loop writes it, the map shows it */
export const contacts: { at: Vector3; vel: Vector3; kind: 'jet' | 'chosen' | 'missile' | 'friend' }[] = [];

export function createTactical() {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!, near = relief();
  // The wide ranges look beyond the near picture's edge. It is made when somebody asks for it.
  let far: typeof near | undefined;
  return {
    canvas,
    draw(f: Flight, small = false) {
      const land = touch.range > 8 ? far ??= relief(240, 210_000) : near;
      const { heading } = f.attitude(), cx = W / 2, cy = H * 0.555, rose = 238, k = rose / (touch.range * MILE);
      const text = (s: string, x: number, y: number, size: number, color = WHITE, align: CanvasTextAlign = 'center') => {
        g.font = `600 ${size}px Arial, sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y);
      };
      g.textBaseline = 'middle';
      g.fillStyle = '#04080c'; g.fillRect(0, 0, W, H);
      g.save();
      g.translate(cx, cy); g.rotate(-heading); g.scale(k, k); g.translate(-f.pos.x, -f.pos.z);
      g.globalAlpha = 0.5; g.drawImage(land.canvas, -land.span / 2, -land.span / 2, land.span, land.span); g.globalAlpha = 1;
      g.strokeStyle = CYAN; g.lineWidth = Math.max(45, 1.6 / k); g.setLineDash([420, 300]);
      g.beginPath(); g.moveTo(0, RUNWAY.halfLength); g.lineTo(0, 13_000); g.stroke(); g.setLineDash([]);
      g.strokeStyle = WHITE; g.lineWidth = Math.max(260, 5 / k);
      g.beginPath(); g.moveTo(0, RUNWAY.halfLength); g.lineTo(0, -RUNWAY.halfLength); g.stroke();
      g.restore();

      // Range rings, a third of the range each, and the rose on the outer one
      g.strokeStyle = 'rgba(95,212,245,.5)'; g.lineWidth = 2;
      for (const r of [1 / 3, 2 / 3]) { g.beginPath(); g.arc(cx, cy, rose * r, 0, 7); g.stroke(); }
      g.strokeStyle = CYAN; g.lineWidth = 3;
      g.beginPath(); g.arc(cx, cy, rose, 0, 7);
      for (let d = 0; d < 360; d += 10) {
        const a = d * Math.PI / 180 - heading - BEARING, s = Math.sin(a), c = -Math.cos(a), inner = rose - (d % 30 ? 9 : 18);
        g.moveTo(cx + s * inner, cy + c * inner); g.lineTo(cx + s * rose, cy + c * rose);
      }
      g.stroke();
      for (let d = 0; d < 360; d += 30) {
        const a = d * Math.PI / 180 - heading - BEARING, name = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d];
        if (name || !small) text(name ?? String(d / 10), cx + Math.sin(a) * (rose - (small ? 54 : 40)), cy - Math.cos(a) * (rose - (small ? 54 : 40)), small ? 60 : name ? 34 : 27, name ? WHITE : CYAN);
      }

      // The jet, with a line as long as the way it covers in 15 seconds
      g.strokeStyle = g.fillStyle = BLUE; g.lineWidth = 4;
      const drift = Math.atan2(f.vel.x, -f.vel.z) - heading, ahead = Math.hypot(f.vel.x, f.vel.z) * 15 * k;
      if (ahead > 4) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(drift) * ahead, cy - Math.cos(drift) * ahead); g.stroke(); }
      g.beginPath();
      [[0, -21], [5, -6], [19, 7], [19, 12], [5, 9], [10, 20], [-10, 20], [-5, 9], [-19, 12], [-19, 7], [-5, -6]].forEach(([x, y], i) => { if (i) g.lineTo(cx + x, cy + y); else g.moveTo(cx + x, cy + y); });
      g.fill();

      // Others: red arrows with a line of ten seconds, the chosen one in a ring, a missile that comes as a dot. Beyond the rose they sit on its rim.
      for (const o of contacts) {
        const dx = o.at.x - f.pos.x, dz = o.at.z - f.pos.z, away = Math.hypot(dx, dz), a = Math.atan2(dx, -dz) - heading, out = Math.min(away * k, rose);
        const x = cx + Math.sin(a) * out, y = cy - Math.cos(a) * out, turn = Math.atan2(o.vel.x, -o.vel.z) - heading;
        g.save(); g.translate(x, y); g.scale(small ? 1.7 : 1, small ? 1.7 : 1); g.strokeStyle = g.fillStyle = RED; g.lineWidth = 4;
        if (o.kind === 'friend') g.strokeStyle = g.fillStyle = CYAN;
        if (o.kind === 'missile') { g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); g.restore(); continue; }
        if (o.kind === 'chosen') { g.beginPath(); g.arc(0, 0, 24, 0, 7); g.stroke(); }
        g.rotate(turn); g.beginPath(); g.moveTo(0, -14); g.lineTo(0, -14 - Math.hypot(o.vel.x, o.vel.z) * 10 * k); g.stroke();
        g.beginPath(); g.moveTo(0, -17); g.lineTo(12, 12); g.lineTo(0, 6); g.lineTo(-12, 12); g.closePath(); g.fill(); g.restore();
      }

      // Wind on the ground, where there is any: the arrow points where it blows to.
      const wind = (f as Flight & { breeze?: Vector3 }).breeze, blow = wind ? Math.hypot(wind.x, wind.z) : 0;
      if (wind && blow > 0.5) {
        g.save();
        g.translate(W - (small ? 190 : 118), small ? 44 : 34); if (small) g.scale(1.6, 1.6); g.rotate(Math.atan2(wind.x, -wind.z) - heading);
        g.strokeStyle = g.fillStyle = GREEN; g.lineWidth = 5;
        g.beginPath(); g.moveTo(0, 21); g.lineTo(0, -6); g.stroke();
        g.beginPath(); g.moveTo(0, -23); g.lineTo(10, -4); g.lineTo(-10, -4); g.fill();
        g.restore();
        text(`${Math.round(blow * KNOTS)} kt`, W - 18, small ? 46 : 35, small ? 58 : 32, GREEN, 'right');
      }
      const bearing = ((Math.atan2(-f.pos.x, f.pos.z) + BEARING) * 180 / Math.PI + 720) % 360, course = `${String(Math.round(bearing) || 360).padStart(3, '0')}°`, home = miles(Math.hypot(f.pos.x, f.pos.z));
      if (small) {
        // A few large figures in the corners the rose leaves free
        text(`${touch.range} NM`, 18, 46, 52, CYAN, 'left');
        text(course, 18, H - 40, 62, CYAN, 'left'); text(`${home} NM`, W - 14, H - 38, 52, WHITE, 'right');
        return;
      }
      text('MAP', 24, 32, 32, CYAN, 'left'); text(`${touch.range} NM`, 24, 68, 32, WHITE, 'left');

      // Which way home, and how far
      text('RWY', 24, H - 66, 29, CYAN, 'left');
      text(`${course}  ${home} NM`, 24, H - 30, 34, WHITE, 'left');
    },
  };
}
