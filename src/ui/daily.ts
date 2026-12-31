import type { PlaneId } from '../planes';
import { inRow, read, settle, task, today, worth, type Done } from '../sim/daily';
import type { Graded } from '../sim/grade';
import { put } from '../words';

const JET: PlaneId = 'f35';
const TICK = '<path d="m6 12.5 4 4 8-9"/>', SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>';

/** The task of the day: a strip in the menu that leads to it, and a line in the result of the flight that did it */
export function createDaily(saved: (key: string) => string | null, save: (key: string, value: string) => void, take: (m: Graded, jet: PlaneId) => void) {
  const strip = document.getElementById('daily') as HTMLButtonElement;
  const kept = () => read(saved('daily'));
  function draw() {
    const day = today(), k = kept(), t = task(day), done = k.day === day, row = inRow(k, day);
    // Whoever has not flown yet learns to fly first.
    strip.hidden = !(Number(saved('xp')) > 0) && !saved('learnt');
    strip.classList.toggle('done', done);
    strip.querySelector('svg')!.innerHTML = done ? TICK : SUN;
    put(strip.querySelector('b')!, done ? "Today's task is done [Bugungi topshiriq bajarildi]" : "Today's task [Bugungi topshiriq]");
    put(strip.querySelector('small')!, done ? 'A new one comes tomorrow [Ertaga yangisi keladi]' : t.text);
    put(strip.querySelector('em')!, row > 1 ? `${row} days\nin a row [${row} kun ketma-ket]` : done ? '' : `+${worth(row + 1)}`);
  }
  strip.addEventListener('click', () => {
    const t = task(today());
    save('weather', t.weather ?? 'clear');
    if (t.mode === 'landing') { save('trial', t.trial ?? ''); save('landing-how', t.trial ?? ''); save('landing-by', ''); }
    take(t.mode, JET);
  });
  // A page left open over midnight gets the new day.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });
  return {
    draw,
    /** After a flight that was finished: its share of experience and the line that says so, if it did the task */
    settle(d: Done): { xp: number; row: Node } | null {
      const k = settle(kept(), today(), d);
      if (!k) return null;
      save('daily', JSON.stringify(k));
      const p = document.createElement('p'), xp = worth(k.row);
      p.className = 'risen'; put(p, `Today's task is done: +${xp} XP${k.row > 1 ? `, ${k.row} days in a row` : ''} [Bugungi topshiriq bajarildi: +${xp} tajriba${k.row > 1 ? `, ${k.row} kun ketma-ket` : ''}]`);
      return { xp, row: p };
    },
  };
}
