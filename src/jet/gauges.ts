import { POUND } from '../ui/units';
import { clamp, type Flight } from '../sim/flight';
import { BEARING } from '../world/air';
import type { DrawPanel } from './cockpit';
import { readings } from './readings';
import { touch } from './touch';

/** Round gauges, horizon ball and two small screens. */
export function classicPanel(left: HTMLCanvasElement, right: HTMLCanvasElement): DrawPanel {
  let g!: CanvasRenderingContext2D;

  function needle(x: number, y: number, r: number, angle: number, color = '#f2f0e4', width = 5, tail = 0.22) {
    const k = g.getTransform().a;
    g.save();
    g.translate(x, y); g.rotate(angle);
    g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 5 * k; g.shadowOffsetY = 4 * k;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-width / 2, r * tail); g.lineTo(-width / 2, -r * 0.72); g.lineTo(0, -r * 0.86); g.lineTo(width / 2, -r * 0.72); g.lineTo(width / 2, r * tail);
    g.fill();
    g.restore();
  }

  function hub(x: number, y: number) {
    g.fillStyle = '#26282b';
    g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.12)';
    g.beginPath(); g.arc(x - 2, y - 3, 5, 0, 7); g.fill();
  }

  /** Light falling on the domed glass of a gauge. */
  function dome(x: number, y: number, r: number) {
    const s = g.createLinearGradient(x - r, y - r, x + r * 0.5, y + r);
    s.addColorStop(0, 'rgba(255,255,255,.13)'); s.addColorStop(0.42, 'rgba(255,255,255,.02)'); s.addColorStop(1, 'rgba(0,0,0,.22)');
    g.fillStyle = s;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }

  function horizon(x: number, y: number, r: number, pitch: number, bank: number) {
    g.save();
    g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
    g.translate(x, y); g.rotate(-bank);
    const deg = r / 28, y0 = clamp(pitch * 180 / Math.PI, -85, 85) * deg;
    g.fillStyle = '#4d8fb8'; g.fillRect(-2 * r, -200 * deg + y0, 4 * r, 200 * deg);
    g.fillStyle = '#5b3a22'; g.fillRect(-2 * r, y0, 4 * r, 200 * deg);
    g.strokeStyle = g.fillStyle = '#f1f3f0';
    g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(-2 * r, y0); g.lineTo(2 * r, y0); g.stroke();
    g.lineWidth = 1.8;
    g.font = '700 13px Arial, sans-serif'; g.textBaseline = 'middle';
    for (let p = -80; p <= 80; p += 5) {
      const yy = y0 - p * deg;
      if (!p || Math.abs(yy) > r * 0.9) continue;
      const w = p % 10 ? 8 : 18;
      g.beginPath(); g.moveTo(-w, yy); g.lineTo(w, yy); g.stroke();
      if (p % 10 === 0) { g.textAlign = 'right'; g.fillText(String(Math.abs(p)), -w - 4, yy); g.textAlign = 'left'; g.fillText(String(Math.abs(p)), w + 4, yy); }
    }
    g.fillStyle = '#ffd23c';
    g.beginPath(); g.moveTo(0, -r + 3); g.lineTo(7, -r + 15); g.lineTo(-7, -r + 15); g.fill();
    g.restore();
    const s = g.createRadialGradient(x - r * 0.3, y - r * 0.45, r * 0.1, x, y, r);
    s.addColorStop(0, 'rgba(255,255,255,.2)'); s.addColorStop(0.6, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.62)');
    g.fillStyle = s; g.beginPath(); g.arc(x, y, r + 0.5, 0, 7); g.fill();
    g.strokeStyle = '#ffb52e'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x - 38, y); g.lineTo(x - 14, y); g.lineTo(x, y + 11); g.lineTo(x + 14, y); g.lineTo(x + 38, y); g.stroke();
  }

  function compass(x: number, y: number, r: number, heading: number) {
    g.save();
    g.translate(x, y);
    g.save(); g.rotate(-heading);
    g.strokeStyle = g.fillStyle = '#eceade'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 72; i++) {
      g.lineWidth = i % 2 ? 1.2 : 2;
      g.beginPath(); g.moveTo(0, -r); g.lineTo(0, -r + (i % 2 ? 5 : 9)); g.stroke();
      if (i % 6 === 0) { g.font = '700 14px Arial, sans-serif'; g.fillText(['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'][i / 6], 0, -r + 19); }
      g.rotate(Math.PI / 36);
    }
    // The runway's direction
    g.rotate(BEARING);
    g.fillStyle = '#ffc13d';
    g.beginPath(); g.moveTo(0, -r + 28); g.lineTo(6, -r + 40); g.lineTo(2, -r + 40); g.lineTo(2, r - 30); g.lineTo(-2, r - 30); g.lineTo(-2, -r + 40); g.lineTo(-6, -r + 40); g.fill();
    g.restore();
    g.fillStyle = '#f3f2ea';
    g.fillRect(-1.5, -14, 3, 32); g.fillRect(-13, -1, 26, 3); g.fillRect(-6, 14, 12, 3);
    g.restore();
    dome(x, y, r);
  }

  return (context: CanvasRenderingContext2D, f: Flight, small: boolean) => {
    g = context;
    const { pitch, bank, heading } = f.attitude();
    const { kt, ft, fpm, rpm } = readings;
    const T = Math.PI;
    needle(136, 1356, 57, clamp(kt / 900, 0, 1) * T * 2 * 0.9); hub(136, 1356);
    needle(287, 1356, 40, (ft / 10_000) * T * 2, '#f2f0e4', 8); needle(287, 1356, 57, ((ft % 1000) / 1000) * T * 2, '#f2f0e4', 4); hub(287, 1356);
    needle(285, 1205, 56, clamp(fpm / 6000, -1, 1) * T * 0.75 - T / 2); hub(285, 1205);
    needle(828, 1357, 57, (-0.75 + 1.5 * rpm / 100) * T); hub(828, 1357);
    needle(980, 1355, 57, (-0.75 + 1.5 * clamp(f.fuel * POUND / 7000, 0, 1.03)) * T, f.lowFuel ? '#ff6a4a' : undefined); hub(980, 1355);
    for (const [x, y] of [[136, 1356], [287, 1356], [285, 1205], [828, 1357], [980, 1355]]) dome(x, y, 57);

    // Beside the glass, never off in the F-16 (forum.dcs.world/topic/335032): a V when too slow for landing, a ring at the right angle to the air,
    // a roof below (wiki.hoggitworld.com, "Instrument Panel"). Red, green and yellow are from memory. The box's painted bar gets covered.
    g.fillStyle = '#0d0c0b'; g.fillRect(305, 1012, 27, 13);
    const glow = (color: string, draw: () => void) => { g.save(); g.globalAlpha = f.power; g.strokeStyle = g.fillStyle = g.shadowColor = color; g.shadowBlur = 9 * g.getTransform().a; g.lineWidth = 4; draw(); g.restore(); };
    if (f.power > 0) {
      const off = (f.alpha - f.spec.approach.angle) * 180 / Math.PI;
      if (off > 1) glow('#ff4a36', () => { g.beginPath(); g.moveTo(304, 935); g.lineTo(312, 949); g.lineTo(320, 935); g.stroke(); });
      if (Math.abs(off) < 2) glow('#46ff7e', () => { g.beginPath(); g.arc(312, 968, 7.5, 0, 7); g.stroke(); });
      if (off < -1) glow('#ffc53a', () => { g.beginPath(); g.moveTo(304, 1001); g.lineTo(312, 987); g.lineTo(320, 1001); g.stroke(); });
      // The dark lamps on the panel: care on the left, danger on the right. Which one says what is by judgement.
      const sign = (x: number, y: number, wide: number, color: string, a: string, b: string) => glow(color, () => {
        g.beginPath(); g.roundRect(x, y, wide, 16, 2); g.fill(); g.shadowBlur = 0; g.fillStyle = '#140d06'; g.font = '700 8px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(a, x + wide / 2, y + 4.5, wide - 3); g.fillText(b, x + wide / 2, y + 12, wide - 3);
      });
      const blink = performance.now() % 500 < 320, engine = f.flameout || f.starved, wheels = f.wheelsForgotten || f.gearJammed || f.gearTooFast;
      if (f.lowFuel || engine || wheels || f.tooFast) sign(160, 1212, 39, '#ffb52e', 'MASTER', 'CAUTION');
      if (engine && blink) sign(949, 1230, 34, '#ff4a36', 'ENG', 'FAIL');
      if (wheels && blink) sign(949, 1250, 34, '#ff4a36', 'LDG', 'CONFIG');
    }

    horizon(557, 1578, 68, pitch, bank);
    compass(555, 1807, 75, heading + BEARING);

    g.fillStyle = '#050708'; g.fillRect(106, 1483, 226, 244); g.fillRect(785, 1483, 226, 244);
    g.globalAlpha = f.power; g.drawImage(touch.swapped ? right : left, 106, 1483, 226, 244); g.drawImage(touch.swapped ? left : right, 785, 1483, 226, 244); g.globalAlpha = 1;
    for (const x of [105, 784]) {
      const s = g.createLinearGradient(x, 1481, x + 230, 1729);
      s.addColorStop(0, 'rgba(200,220,255,.10)'); s.addColorStop(0.35, 'rgba(200,220,255,.03)'); s.addColorStop(0.36, 'rgba(0,0,0,0)');
      g.fillStyle = s; g.fillRect(x, 1481, 228, 248);
    }

    // Small display above the right-hand gauges
    g.font = '700 17px "Courier New", monospace'; g.textAlign = 'left'; g.textBaseline = 'middle';
    const moving = f.gear > 0.01 && f.gear < 0.99;
    g.fillStyle = moving ? '#ffb52e' : f.gear > 0.5 ? '#4dff7c' : '#0f2616';
    for (const x of [812, 834, 823]) { g.beginPath(); g.arc(x, x === 823 ? 1139 : 1157, 7, 0, 7); g.fill(); }
    if (small) {
      g.font = '700 29px Arial, sans-serif'; g.fillStyle = f.controls.brake ? '#ffb52e' : f.flaps > 0.01 ? '#4dff7c' : '#2f7f48';
      g.fillText(f.controls.brake ? 'BRAKE' : `F ${Math.round(f.flaps * 100)}%`, 850, 1149, 112);
      return;
    }
    g.fillStyle = f.flaps > 0.01 ? '#4dff7c' : '#2f7f48'; g.fillText(`FLP${String(Math.round(f.flaps * 100)).padStart(3)}`, 858, 1139);
    g.fillStyle = f.controls.brake ? '#ffb52e' : '#2f7f48'; g.fillText('BRAKE', 858, 1159);
  };
}
