import { clamp, toward } from '../maths';

/** What load does to the pilot's eyes. The suit and a hard strain hold some nine g for a while, and the strain wears out (Air & Space Forces Magazine 1991, "G-Lock and the Fighter Jock").
    The eyes go first, from the edge inwards, seconds after the load comes; they clear soon after it goes. How much is lost at which g is a judgement. */
export class Sight {
  /** 0 clear, 1 dark */ dim = 0; /** Blood pushed up into the eyes */ red = 0; tired = 0;
  clear() { this.dim = this.red = this.tired = 0; }
  step(dt: number, g: number) {
    this.tired = clamp(this.tired + (g > 5 ? (g - 5) / 4 * dt / 20 : -dt / 20)); const hold = 9 - 3 * this.tired, want = clamp((g - hold + 1.6) / 3.2), d = want - this.dim; this.dim = toward(this.dim, want, dt * (d > 0 ? .06 + d * .38 : .9)); const r = clamp((-g - 1.3) / 2); this.red = toward(this.red, r, dt * (r > this.red ? .35 : .6));
  }
  /** As a picture laid over the view. */
  css() { const d = this.dim, r = this.red; if (d < .015 && r < .015) return ''; const a = []; if (d >= .015) { const open = 74 - 66 * d, soft = open + 48 - 14 * d; a.push(`radial-gradient(ellipse 78% 82% at 50% 46%, rgba(9,10,12,${(d * d * .55).toFixed(3)}) ${Math.max(0, open - 20).toFixed(1)}%, rgba(9,10,12,${Math.min(.55, d * .9).toFixed(3)}) ${open.toFixed(1)}%, rgba(4,5,6,${Math.min(.97, d * 2.2).toFixed(3)}) ${soft.toFixed(1)}%)`); } if (r >= .015) a.push(`radial-gradient(ellipse 90% 95% at 50% 50%, rgba(120,12,8,${(r * .38).toFixed(3)}) 20%, rgba(70,4,2,${(r * .8).toFixed(3)}) 100%)`); return a.join(','); }
}
