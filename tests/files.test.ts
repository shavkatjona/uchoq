import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchFile } from '../src/files';

describe('fetching a file', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answers = (...list: (number | 'cut')[]) => {
    const ask = vi.fn(async () => { const x = list.shift()!; if (x === 'cut') throw new TypeError('network'); return new Response('', { status: x }); });
    vi.stubGlobal('fetch', ask); vi.stubGlobal('document', { baseURI: 'http://a/' }); return ask;
  };
  it('tries again when the network breaks or the server is busy', async () => {
    const ask = answers('cut', 503, 200);
    expect((await fetchFile('x.webp', 1)).status).toBe(200); expect(ask).toHaveBeenCalledTimes(3);
  });
  it('gives up after three times, and at once when the file is not there', async () => {
    let ask = answers(503, 503, 503, 200); await expect(fetchFile('x.webp', 1)).rejects.toThrow('503'); expect(ask).toHaveBeenCalledTimes(3);
    ask = answers(404, 200); await expect(fetchFile('x.webp', 1)).rejects.toThrow('404'); expect(ask).toHaveBeenCalledTimes(1);
  });
});
