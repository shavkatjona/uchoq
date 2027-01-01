import { join, put, say as now } from '../words';

/** The touchdown part of the runway from above: the target, and where the wheels came down in this and in earlier tries */
export function plan(tries: { x: number; z: number }[], aim: number, width: number) {
  // Metres shown: the runway's beginning is on the left.
  const from = aim + 300, to = aim - 600, W = 360, H = 64, X = (z: number) => Math.max(4, Math.min(W - 4, (from - z) / (from - to) * W)), Y = (x: number) => H / 2 + Math.max(-1, Math.min(1, x / width)) * (H / 2 - 8);
  const px = W / (from - to), n = tries.length;
  const e = document.createElement('div'); e.className = 'plan';
  const dots = tries.map((t, i) => `<circle cx="${X(t.z).toFixed(1)}" cy="${Y(t.x).toFixed(1)}" r="${i === n - 1 ? 6 : 3.5}" fill="${i === n - 1 ? '#ffc561' : '#5fb6ff'}" stroke="#10161a" stroke-width="1.5"/>`).join('');
  const t = tries[n - 1], off = Math.round(aim - t.z);
  e.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${now("The runway from above [Yo'lak tepadan]")}"><rect y="4" width="${W}" height="${H - 8}" fill="#33383c"/><path d="M0 7H${W}M0 ${H - 7}H${W}" stroke="#e8e4da" stroke-width="1.5"/><path d="M40 ${H / 2}H${W}" stroke="#e8e4da" stroke-width="1.5" stroke-dasharray="16 11"/>
    <ellipse cx="${X(aim)}" cy="${H / 2}" rx="${120 * px}" ry="21" fill="none" stroke="#e8e4da" stroke-width="3"/><ellipse cx="${X(aim)}" cy="${H / 2}" rx="${60 * px}" ry="11" fill="none" stroke="#e2512f" stroke-width="4"/><ellipse cx="${X(aim)}" cy="${H / 2}" rx="6" ry="3.5" fill="#e2512f"/>${dots}</svg>`;
  const say = document.createElement('p');
  const where = Math.abs(off) < 15 ? "Right on the mark [Mo'ljalning o'ziga tegdingiz]" : `${Math.abs(off)} m ${off > 0 ? 'past' : 'short of'} the mark [Mo'ljaldan ${Math.abs(off)} m ${off > 0 ? 'uzoqroqqa' : 'berida'} tegdingiz]`;
  put(say, n > 1 ? join([where, `try ${n} [${n}-urinish]`], '. ') : where);
  e.append(say);
  return e;
}
