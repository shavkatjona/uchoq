/** The player's records, kept at Telegram too: they come back on a new phone, or when the phone has cleared the page's memory. */
export interface Cloud { keys(): Promise<string[]>; read(keys: string[]): Promise<Record<string, string>>; write(key: string, value: string): Promise<unknown> }
export interface Local { get(key: string): string | null; set(key: string, value: string): void }

/** Telegram takes 4096 letters in one value; the way of the fastest race is longer and goes in parts. */
const PART = 4000, HEAD = /^#(\d+)$/;
const parse = (s: string) => { try { return JSON.parse(s) as unknown; } catch { return null; } };

/** Of two values the one worth more to the player. Settings stay as they are on this phone. */
export function better(key: string, here: string | null, there: string | null): string | null {
  if (here === null || there === null) return here ?? there;
  if (key === 'best-race') {
    const time = (s: string) => (parse(s) as { time?: number } | null)?.time ?? Infinity;
    return time(there) < time(here) ? there : here;
  }
  if (key === 'medals') {
    const a = parse(here) as Record<string, number> | null, b = parse(there) as Record<string, number> | null;
    if (!a || !b) return a ? here : there;
    const all = { ...a }; let more = false;
    for (const [id, n] of Object.entries(b)) if (n > (all[id] ?? 0)) { all[id] = n; more = true; }
    return more ? JSON.stringify(all) : here;
  }
  // The task of the day: the later day, and on one day the longer row
  if (key === 'daily') {
    const a = parse(here) as { day?: number; row?: number } | null, b = parse(there) as { day?: number; row?: number } | null, worth = (x: typeof a) => (x?.day ?? -1) * 1e4 + (x?.row ?? 0);
    return worth(b) > worth(a) ? there : here;
  }
  if (key === 'xp' || key === 'rank' || key === 'story' || key.startsWith('best-')) return Number(there) > Number(here) ? there : here;
  return here;
}

export function createKeeper(cloud: Cloud, local: Local, wait = 1200) {
  const dirty = new Set<string>();
  /** Nothing is written before the store has been read, or an empty phone would wipe the records. */
  let known = false, timer: ReturnType<typeof setTimeout> | undefined, work: Promise<void> = Promise.resolve();

  async function put(key: string, value: string) {
    if (value.length <= PART) { await cloud.write(key, value); return; }
    const parts = Math.ceil(value.length / PART);
    // The head last: until then the old one stands.
    for (let i = 0; i < parts; i++) await cloud.write(`${key}_${i}`, value.slice(i * PART, (i + 1) * PART));
    await cloud.write(key, `#${parts}`);
  }
  async function send() {
    for (const key of [...dirty]) {
      const value = local.get(key);
      dirty.delete(key);
      if (value !== null) try { await put(key, value); } catch (e) { dirty.add(key); throw e; }
    }
  }
  const flush = () => { clearTimeout(timer); if (known && dirty.size) work = work.then(send).catch((e) => { console.warn(e); }); return work; };

  async function restore() {
    const keys = await cloud.keys(), whole = keys.filter((k) => !/_\d+$/.test(k)), found = whole.length ? await cloud.read(whole) : {};
    for (const key of whole) {
      let there: string | null = found[key] || null;
      const parts = Number(HEAD.exec(there ?? '')?.[1] ?? 0);
      if (parts) {
        const names = Array.from({ length: parts }, (_, i) => `${key}_${i}`), got = await cloud.read(names);
        there = names.map((n) => got[n] ?? '').join('');
        if (!parse(there)) there = null;
      }
      const here = local.get(key), best = better(key, here, there);
      if (best !== null && best !== here) local.set(key, best);
      if (best !== null && best !== there) dirty.add(key);
    }
    known = true;
  }
  return {
    /** Brings the records; `false` when they did not come */
    async restore(had: string[]) { try { await restore(); } catch (e) { console.warn(e); return false; } for (const k of had) dirty.add(k); void flush(); return true; },
    saved(key: string) { dirty.add(key); clearTimeout(timer); timer = setTimeout(flush, wait); },
    flush,
  };
}
