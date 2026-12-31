import type { PlaneId } from '../planes';
import { inRow, read, settle, task, today, worth, type Done } from '../sim/daily';
import type { Graded } from '../sim/grade';

const JET: PlaneId = 'f35';

/** The task of the day: a strip in the menu that leads to it, and a line in the result of the flight that did it */
export function createDaily(saved: (key: string) => string | null, save: (key: string, value: string) => void, take: (m: Graded, jet: PlaneId) => void) {
  const strip = document.getElementById('daily') as HTMLButtonElement;
  const kept = () => read(saved('daily'));
  function draw() {
    const day = today(), k = kept(), t = task(day), done = k.day === day, row = inRow(k, day);
    // Whoever has not flown yet learns to fly first.
    strip.hidden = !(Number(saved('xp')) > 0) && !saved('learnt');
    strip.classList.toggle('done', done);
    strip.querySelector('b')!.textContent = done ? 'Bajarildi' : 'Bugun';
    strip.querySelector('span')!.textContent = done ? 'Ertaga yangi topshiriq keladi' : t.text;
    strip.querySelector('em')!.textContent = row > 1 ? `${row} kun ketma-ket` : done ? '' : `+${worth(row + 1)}`;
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
      p.className = 'risen'; p.textContent = `Bugungi topshiriq bajarildi: +${xp} tajriba${k.row > 1 ? `, ${k.row} kun ketma-ket` : ''}`;
      return { xp, row: p };
    },
  };
}
