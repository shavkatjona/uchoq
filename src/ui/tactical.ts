import { Vector3 } from 'three';
import { KNOTS, type Flight } from '../sim/flight';
import { RUNWAY } from '../sim/terrain-height';
import { BEARING } from '../world/air';
import { relief } from './mfd';

const W = 712, H = 558, RANGE_KM = 15;
const CYAN = '#5fd4f5', BLUE = '#4aa3ff', WHITE = '#eef4f6', GREEN = '#59f08a', YELLOW = '#ffd23c';

/**
 * The F-35's tactical picture, 10 by 7 inches, half of its screen: dark ground, range rings, a compass rose
 * and the jet itself in blue. Anything it should point out is a contact: a ring on a stick.
 */
export function createTactical() {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!, land = relief(), p = new Vector3();
  const contacts: { at: Vector3 }[] = [];
  return {
    canvas,
    /** What to mark on the picture; empty in ordinary flight */
    contacts,
    draw(f: Flight) {
      const { heading } = f.attitude(), cx = W / 2, cy = H * 0.555, rose = 238, k = rose / (RANGE_KM * 1000);
      const text = (s: string, x: number, y: number, size: number, color = WHITE, align: CanvasTextAlign = 'center') => {
        g.font = `600 ${size}px Arial, sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y);
      };
      g.textBaseline = 'middle';
      g.fillStyle = '#04080c'; g.fillRect(0, 0, W, H);
      g.save();
      g.translate(cx, cy); g.rotate(-heading); g.scale(k, k); g.translate(-f.pos.x, -f.pos.z);
      g.globalAlpha = 0.5; g.drawImage(land.canvas, -land.span / 2, -land.span / 2, land.span, land.span); g.globalAlpha = 1;
      g.strokeStyle = CYAN; g.lineWidth = 45; g.setLineDash([420, 300]);
      g.beginPath(); g.moveTo(0, RUNWAY.halfLength); g.lineTo(0, 13_000); g.stroke(); g.setLineDash([]);
      g.strokeStyle = WHITE; g.lineWidth = 260;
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
        text(name ?? String(d / 10), cx + Math.sin(a) * (rose - 40), cy - Math.cos(a) * (rose - 40), name ? 34 : 27, name ? WHITE : CYAN);
      }

      g.lineWidth = 4;
      for (const c of contacts) {
        p.copy(c.at).sub(f.pos);
        const x = (p.x * Math.cos(heading) + p.z * Math.sin(heading)) * k, y = (-p.x * Math.sin(heading) + p.z * Math.cos(heading)) * k;
        if (Math.hypot(x, y) > rose) continue;
        g.strokeStyle = YELLOW; g.beginPath(); g.arc(cx + x, cy + y, 8, 0, 7); g.moveTo(cx + x, cy + y - 8); g.lineTo(cx + x, cy + y - 22); g.stroke();
      }

      // The jet, with a line as long as the way it covers in 15 seconds
      g.strokeStyle = g.fillStyle = BLUE;
      const drift = Math.atan2(f.vel.x, -f.vel.z) - heading, far = Math.hypot(f.vel.x, f.vel.z) * 15 * k;
      if (far > 4) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(drift) * far, cy - Math.cos(drift) * far); g.stroke(); }
      g.beginPath();
      [[0, -21], [5, -6], [19, 7], [19, 12], [5, 9], [10, 20], [-10, 20], [-5, 9], [-19, 12], [-19, 7], [-5, -6]].forEach(([x, y], i) => { if (i) g.lineTo(cx + x, cy + y); else g.moveTo(cx + x, cy + y); });
      g.fill();

      // Wind on the ground, where there is any: the arrow points where it blows to.
      const wind = (f as Flight & { breeze?: Vector3 }).breeze, blow = wind ? Math.hypot(wind.x, wind.z) : 0;
      if (wind && blow > 0.5) {
        g.save();
        g.translate(W - 118, 34); g.rotate(Math.atan2(wind.x, -wind.z) - heading);
        g.strokeStyle = g.fillStyle = GREEN; g.lineWidth = 5;
        g.beginPath(); g.moveTo(0, 21); g.lineTo(0, -6); g.stroke();
        g.beginPath(); g.moveTo(0, -23); g.lineTo(10, -4); g.lineTo(-10, -4); g.fill();
        g.restore();
        text(`${Math.round(blow * KNOTS)} kt`, W - 18, 35, 32, GREEN, 'right');
      }
      text('XARITA', 24, 32, 32, CYAN, 'left'); text(`${RANGE_KM} km`, 24, 68, 32, WHITE, 'left');

      // Which way home, and how far
      const bearing = ((Math.atan2(-f.pos.x, f.pos.z) + BEARING) * 180 / Math.PI + 720) % 360;
      text("YO'LAK", 24, H - 66, 29, CYAN, 'left');
      text(`${String(Math.round(bearing) || 360).padStart(3, '0')}°  ${(Math.hypot(f.pos.x, f.pos.z) / 1000).toFixed(1)} km`, 24, H - 30, 34, WHITE, 'left');
    },
  };
}
