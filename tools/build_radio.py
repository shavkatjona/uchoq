#!/usr/bin/env python3
"""Cuts the spoken takes into single lines, gives them the sound of a cockpit radio, and joins them
into one file with a list of where each line starts.

    python3 tools/build_radio.py <folder with h1.mp3, h2.mp3, h3.mp3, p.mp3, b.mp3, the instructor's u_*.mp3, the tanker's t_*.mp3 and takes.json>

takes.json names the lines of each take in the order they are spoken, - for one that is not used.
Have short lines spoken from Cyrillic text: from Latin letters alone "Lochin" can come out as "loxin". Texts are in tools/radio.txt.
The player's lines (p_) are timed but left out of the recording: they appear in writing only.
Writes public/radio.webm (Opus), public/radio.mp3 for browsers that cannot read it, and src/radio-lines.json. Needs numpy, scipy and ffmpeg.
"""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt

RATE = 16000
ROOT = Path(__file__).resolve().parent.parent
# The jet warns of the ground by itself, with its own sound: the tower keeps quiet then.
UNUSED = {'h_up1', 'h_up2', 'h_turn'}
# Shortest pause between two lines, in seconds
PAUSE = {'h2': 0.3, 'h4': 0.7, 'h5': 1.5}
rng = np.random.default_rng(5)
band = butter(4, [320, 3300], 'band', fs=RATE, output='sos')


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def cuts(path, length):
    name = path.stem
    log = subprocess.run(['ffmpeg', '-i', path, '-af', f'silencedetect=noise=-38dB:d={PAUSE.get(name, 0.38)}', '-f', 'null', '-'], capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r'silence_start: ([-\d.]+)', log)]
    ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', log)]
    gaps = [(a, b) for a, b in zip(starts, ends + [length]) if a > 0.05 and b < length - 0.05]
    head = ends[0] if starts and starts[0] <= 0.05 else 0
    tail = next((a for a, b in zip(starts, ends + [length]) if b >= length - 0.05), length)
    return list(zip([head] + [b for _, b in gaps], [a for a, _ in gaps] + [tail]))


def radio(x, who):
    """Narrow band, levelled and slightly overdriven, over a breath of hiss that opens and shuts with a click."""
    x = sosfilt(band, x)
    level = np.sqrt(np.convolve(x * x, np.ones(480) / 480, 'same')) + 1e-4
    x = x * (0.16 / np.maximum(level, 0.02)) ** 0.6
    x = np.tanh(x / np.abs(x).max() * 2.2) * 0.62
    lead, tail = int(0.07 * RATE), int(0.13 * RATE)
    x = np.concatenate([np.zeros(lead), x, np.zeros(tail)])
    # The two in the cockpit breathe through a mask next to an engine, the tower sits in a quiet room.
    hiss = sosfilt(band, rng.normal(0, 1, len(x))) * (0.012 if who == 'h' else 0.022)
    x = x + hiss
    shut = sosfilt(band, rng.normal(0, 1, tail)) * np.exp(-np.arange(tail) / (0.028 * RATE)) * 0.2
    x[-tail:] += shut
    x[:80] += sosfilt(band, rng.normal(0, 1, 80)) * 0.25
    x[:32] *= np.linspace(0, 1, 32); x[-160:] *= np.linspace(1, 0, 160)
    return x


def beside(x):
    """The instructor sits in the same cockpit: a clear voice, only levelled, without the static of the set."""
    x = sosfilt(butter(2, [110, 7000], 'band', fs=RATE, output='sos'), x)
    x = np.tanh(x / np.sqrt(np.mean(x * x)) * 0.17 * 1.1) * 0.85
    x[:160] *= np.linspace(0, 1, 160); x[-320:] *= np.linspace(1, 0, 320)
    return x


def trimmed(x):
    """One line without the silence around it"""
    loud = np.flatnonzero(np.sqrt(np.convolve(x * x, np.ones(320) / 320, 'same')) > 10 ** (-38 / 20))
    return x[max(loud[0] - int(0.03 * RATE), 0):loud[-1] + int(0.06 * RATE)]


def save(name, x):
    whole = np.clip(x, -1, 1).astype(np.float32)
    for file, how in (f'{name}.mp3', ['-b:a', '32k']), (f'{name}.webm', ['-c:a', 'libopus', '-b:a', '18k', '-application', 'voip']):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', *how, '-map_metadata', '-1', ROOT / 'public' / file], input=whole.tobytes(), check=True)


def main():
    SRC = Path(sys.argv[1])
    texts = dict(l.split('|', 1) for l in (ROOT / 'tools/radio.txt').read_text().splitlines() if l and l[0] != '#')
    takes = json.loads((SRC / 'takes.json').read_text())
    parts, lines, at = [], {}, 0
    silence = np.zeros(int(0.12 * RATE))
    for name, ids in takes.items():
        x = read(SRC / f'{name}.mp3'); found = cuts(SRC / f'{name}.mp3', len(x) / RATE)
        if len(ids) == 1: found = [(found[0][0], found[-1][1])]
        assert len(found) == len(ids), f'{name}: {len(found)} pieces for {len(ids)} lines'
        for id, (a, b) in zip(ids, found):
            if id in UNUSED or id == '-': continue
            if id[0] == 'p':  # the player's own words are only written, long enough to be read
                lines[id] = [None, round(max(1.7, b - a + 0.4), 3), texts[id]]
                continue
            piece = x[int(max(a - 0.03, 0) * RATE):int((b + 0.06) * RATE)]
            y = beside(piece) if id[0] == 'u' else radio(piece, id[0])
            lines[id] = [round(at / RATE, 3), round(len(y) / RATE, 3), texts[id]]
            parts += [y, silence]; at += len(y) + len(silence)
    # Words of the player that nobody has spoken: as long as reading them takes
    for id in texts:
        if id[0] == 'p' and id not in lines: lines[id] = [None, round(max(1.7, len(texts[id]) * 0.062 + 0.4), 3), texts[id]]
    assert set(lines) | UNUSED == set(texts), set(lines) ^ set(texts)

    save('radio', np.concatenate(parts))
    (ROOT / 'src/radio-lines.json').write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in lines.items()) + '\n}\n')
    print(f'{len(lines)} lines, {at / RATE:.0f} s, {(ROOT / "public/radio.mp3").stat().st_size // 1024} KB; longest {max(v[1] for v in lines.values())} s, shortest {min(v[1] for v in lines.values())} s')


if __name__ == '__main__': main()
