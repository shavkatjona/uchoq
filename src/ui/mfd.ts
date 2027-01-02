import { MILE, kilopounds, miles, pounds } from './units';
import { FEET, KNOTS, type Flight } from '../sim/flight';
import { BEARING } from '../world/air';
import { ground } from './chart';
import { touch } from '../jet/touch';
import { radar } from './radar';
import type { Vector3 } from 'three';
import { RUNWAY } from '../sim/terrain-height';

const S = 320;
const GREEN = '#5dff8c', DIM = '#2b7a45', AMBER = '#ffc145', RED = '#ff5340', CYAN = '#6fd7ff';

function screen(width = S, height = S) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  return c;
}

/** Moving map: the valley, the runway and its centre line, always with the nose up. */
export function createMap(w: number, h: number) {
  const canvas = screen(w, h), b = canvas.getContext('2d')!;
  return {
    canvas,
    draw(f: Flight, small = false) {
      const { heading } = f.attitude();
      const cx = w / 2, cy = h * (small ? 0.43 : 0.6), ring = small ? 82 : 98;
      const reach = touch.range * 3 / 8, scale = ring / (reach * MILE);
      b.fillStyle = '#050c08'; b.fillRect(0, 0, w, h);
      b.save();
      b.translate(cx, cy); b.rotate(-heading); b.scale(scale, scale); b.translate(-f.pos.x, -f.pos.z);
      b.globalAlpha = 0.6; ground(b, f, touch.range * MILE); b.globalAlpha = 1;
      b.strokeStyle = CYAN; b.lineWidth = Math.max(40, 1.4 / scale); b.setLineDash([260, 200]);
      b.beginPath(); b.moveTo(0, RUNWAY.halfLength); b.lineTo(0, 12_000); b.moveTo(0, -RUNWAY.halfLength); b.lineTo(0, -12_000); b.stroke();
      b.setLineDash([]);
      b.strokeStyle = '#fff'; b.lineWidth = Math.max(230, 7 / scale);
      b.beginPath(); b.moveTo(0, RUNWAY.halfLength); b.lineTo(0, -RUNWAY.halfLength); b.stroke();
      b.restore();

      b.strokeStyle = 'rgba(93,255,140,.45)'; b.lineWidth = 1.5;
      b.beginPath(); b.arc(cx, cy, ring, 0, 7); b.stroke();
      b.fillStyle = GREEN; b.textAlign = 'center';
      [['N', 0], ['E', 1], ['S', 2], ['W', 3]].forEach(([t, i]) => {
        const r = (i as number) * Math.PI / 2 - heading - BEARING;
        b.font = `700 ${small ? 42 : 20}px Arial, sans-serif`;
        b.fillText(t as string, cx + Math.sin(r) * (ring + 16), cy - Math.cos(r) * (ring + 16) + (small ? 15 : 7));
      });
      b.fillStyle = '#fff';
      b.beginPath(); b.moveTo(cx, cy - 15); b.lineTo(cx + 11, cy + 12); b.lineTo(cx, cy + 5); b.lineTo(cx - 11, cy + 12); b.fill();

      // Wind on the ground: the arrow points where it blows to.
      const blow = Math.hypot(f.breeze.x, f.breeze.z);
      if (blow > 0.5 && !small) {
        b.save();
        b.translate(30, 34); b.rotate(Math.atan2(f.breeze.x, -f.breeze.z) - heading);
        b.strokeStyle = b.fillStyle = CYAN; b.lineWidth = 4;
        b.beginPath(); b.moveTo(0, 17); b.lineTo(0, -6); b.stroke();
        b.beginPath(); b.moveTo(0, -18); b.lineTo(8, -4); b.lineTo(-8, -4); b.fill();
        b.restore();
        b.fillStyle = CYAN; b.textAlign = 'left'; b.font = '700 19px Arial, sans-serif';
        b.fillText(`${Math.round(blow * KNOTS)} kt`, 52, 41);
      }

      const home = miles(Math.hypot(f.pos.x, f.pos.z));
      // How far the ring is
      b.fillStyle = CYAN; b.textAlign = 'right'; b.font = `700 ${small ? 38 : 19}px Arial, sans-serif`; b.fillText(String(reach), w - (small ? 10 : 14), small ? 38 : 27); b.textAlign = 'center';
      if (small) {
        b.fillStyle = 'rgba(3,12,8,.8)'; b.fillRect(0, h - 58, w, 58);
        b.fillStyle = '#fff'; b.font = '700 46px Arial, sans-serif'; b.fillText(`${home} NM`, w / 2, h - 13);
        return;
      }
      b.fillStyle = 'rgba(3,12,8,.75)'; b.fillRect(0, h - 38, w, 38);
      b.fillStyle = '#fff'; b.font = '700 21px Arial, sans-serif';
      b.textAlign = 'left'; b.fillText(`${home} NM`, 14, h - 12);
      b.textAlign = 'right';
      b.fillText(`${Math.round(f.altitude * FEET / 10) * 10} ft  ${Math.round(f.indicated * KNOTS)} kt`, w - 14, h - 12);
    },
  };
}

/** Left: engine and configuration. Right: moving map. */
export function createScreens() {
  const left = screen(), map = createMap(S, S);
  let wheels = false;
  const a = left.getContext('2d')!;

  function gauge(cx: number, value: number, text: string, label: string, redFrom: number) {
    const cy = 84, r = 54, from = Math.PI * 0.75, sweep = Math.PI * 1.5;
    a.lineWidth = 7;
    a.strokeStyle = '#1b3a27'; a.beginPath(); a.arc(cx, cy, r, from, from + sweep * redFrom); a.stroke();
    a.strokeStyle = '#5a2019'; a.beginPath(); a.arc(cx, cy, r, from + sweep * redFrom, from + sweep); a.stroke();
    const v = Math.max(0, Math.min(1, value));
    a.strokeStyle = v > redFrom ? AMBER : GREEN;
    a.beginPath(); a.arc(cx, cy, r, from, from + sweep * v + 0.001); a.stroke();
    a.fillStyle = '#fff'; a.font = '700 32px Arial, sans-serif'; a.textAlign = 'center';
    a.fillText(text, cx, cy + 11);
    a.fillStyle = GREEN; a.font = '600 17px Arial, sans-serif';
    a.fillText(label, cx, cy + 50);
  }

  function row(y: number, label: string, value: string, color: string, small = false) {
    const edge = small ? 8 : 20;
    a.textAlign = 'left'; a.fillStyle = GREEN; a.font = `600 ${small ? 38 : 21}px Arial, sans-serif`;
    a.fillText(label, edge, y);
    a.textAlign = 'right'; a.fillStyle = color; a.font = `700 ${small ? 45 : 24}px Arial, sans-serif`;
    a.fillText(value, S - edge, y);
  }

  return {
    left, right: map.canvas,
    /** `found`: what the radar may see; none: the lesson needs the list of gear, flaps and fuel in its place */
    draw(f: Flight, small = false, found?: readonly Vector3[]) {
      // Moving the gear lever gives the page back to the flight.
      if (f.controls.gearDown !== wheels) { wheels = f.controls.gearDown; touch.radar = null; }
      // In the air the radar, wheels out the list; a touch changes it. When which page is up is by judgement.
      if (found && (touch.radar ?? (!f.controls.gearDown && !f.onGround))) { map.draw(f, small); radar(a, f, found, small); return; }
      a.fillStyle = '#050c08'; a.fillRect(0, 0, S, S);
      const moving = f.gear > 0.01 && f.gear < 0.99;
      map.draw(f, small);
      if (small) {
        // On a phone the whole screen is as wide as a thumb: four lines, each as large as it goes
        row(58, 'G', f.load.toFixed(1), Math.abs(f.load) > 7.2 ? AMBER : '#fff', true);
        row(136, 'GEAR', moving ? '...' : f.gear > 0.5 ? 'DOWN' : 'UP', moving ? AMBER : GREEN, true);
        row(214, 'FLAPS', `${Math.round(f.flaps * 100)}%`, GREEN, true);
        row(292, 'FUEL', kilopounds(f.fuel), f.lowFuel ? RED : '#fff', true);
        a.strokeStyle = DIM; a.lineWidth = 2; a.beginPath(); for (const y of [80, 158, 236]) { a.moveTo(6, y); a.lineTo(S - 6, y); } a.stroke();
        return;
      }
      gauge(86, f.rpm, String(Math.round(f.turns())), 'RPM %', 0.92);
      gauge(234, f.load / 9, f.load.toFixed(1), 'G', 0.8);
      a.strokeStyle = DIM; a.lineWidth = 1.5; a.strokeRect(10, 160, S - 20, 150);
      row(190, 'GEAR', moving ? '...' : f.gear > 0.5 ? 'DOWN' : 'UP', moving ? AMBER : GREEN);
      row(226, 'FLAPS', `${Math.round(f.flaps * 100)}%`, GREEN);
      row(262, 'FUEL', `${pounds(f.fuel)} lb`, f.lowFuel ? RED : '#fff');
      row(298, 'AB', f.afterburner > 0.05 ? 'ON' : 'OFF', f.afterburner > 0.05 ? AMBER : DIM);
    },
  };
}
