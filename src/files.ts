/** Names of the files beside the page, as the server build renamed them (vite.config.ts); empty in the other builds. */
declare const __FILES__: Record<string, string>;

export const fileUrl = (name: string) => new URL(__FILES__[name] ?? name, document.baseURI).href;

/** A file of this version is no longer on the server: a newer version of the game has taken its place while the page stood open. */
export const outdated = { yes: false };

/** Fetches a file, twice more when the network or a crowded server lets it down. A file that is not there is not asked for again. */
export async function fetchFile(name: string, wait = 700): Promise<Response> {
  for (let turn = 0; ; turn++) {
    const r = await fetch(fileUrl(name)).catch((e: Error) => e);
    if (r instanceof Response && r.ok) return r;
    const lasting = r instanceof Response && r.status < 500 && r.status !== 429;
    if (r instanceof Response && r.status === 404 && __FILES__[name]) outdated.yes = true;
    if (lasting || turn === 2) throw r instanceof Response ? new Error(`${name}: ${r.status}`) : r;
    // Not all at the same moment, or a crowd that failed together would come back together.
    await new Promise((done) => setTimeout(done, wait * 2 ** turn * (0.5 + Math.random())));
  }
}
