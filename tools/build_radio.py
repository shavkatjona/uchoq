#!/usr/bin/env python3
"""Cuts the spoken takes into single lines, gives them the sound of a cockpit radio, and joins them
into one file with a list of where each line starts.

    python3 tools/build_radio.py <folder with the takes and cuts.json> [uz]

With uz the takes are the Uzbek ones: only radio-uz.webm, radio-uz.mp3 and the Uzbek times are written. Without it only the English ones.

cuts.json: take -> [[line, from, to], ...] in seconds, from the word times that ElevenLabs gives with a take.
Texts are in tools/radio.txt, the cast and how names are respelt for it in tools/voices.json.
The player's lines (p_) are written only, and stand as long as reading them takes.
Writes public/radio.webm (Opus), public/radio.mp3 for browsers that cannot read it, and src/radio-lines.json: start and length in English,
the text, start and length in Uzbek. Needs numpy, scipy and ffmpeg.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt

RATE = 16000
ROOT = Path(__file__).resolve().parent.parent
rng = np.random.default_rng(5)
band = butter(4, [320, 3300], 'band', fs=RATE, output='sos')


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def pieces(folder):
    """Every line of every take by its name: a little more than its words, but never into the line beside it"""
    out = {}
    for name, cut in json.loads((folder / 'cuts.json').read_text()).items():
        x = read(folder / f'{name}.mp3')
        for i, (id, a, b) in enumerate(cut):
            left = (cut[i - 1][2] + a) / 2 if i else 0
            right = (b + cut[i + 1][1]) / 2 if i + 1 < len(cut) else len(x) / RATE
            out[id] = trimmed(x[int(max(a - 0.25, left) * RATE):int(min(b + 0.45, right) * RATE)])
    return out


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


def texts(file):
    """id -> English and Uzbek of tools/radio.txt"""
    return {l.split('|')[0]: l.split('|')[1:3] for l in file.read_text().splitlines() if l and l[0] != '#'}


def main():
    uzbek = sys.argv[2:] == ['uz']
    said, words = pieces(Path(sys.argv[1])), texts(ROOT / 'tools/radio.txt')
    before = json.loads((ROOT / 'src/radio-lines.json').read_text())
    parts, lines, at = [], {}, 0
    silence = np.zeros(int(0.12 * RATE))
    for id, both in words.items():
        text = f'{both[0]} [{both[1]}]'
        read_ = lambda t: round(max(1.7, len(t) * 0.062 + 0.4), 3)  # long enough to be read
        if id[0] == 'p': mine = [None, read_(both[uzbek])]
        else:
            y = beside(said[id]) if id[0] == 'u' else radio(said[id], id[0])
            mine = [round(at / RATE, 3), round(len(y) / RATE, 3)]
            parts += [y, silence]; at += len(y) + len(silence)
        # A new line has no voice in the other language until that is built too.
        old = before.get(id, [None, read_(both[0]), text, None, read_(both[1])])
        lines[id] = [*old[:2], text, *mine] if uzbek else [*mine, text, *old[3:]]

    save('radio-uz' if uzbek else 'radio', np.concatenate(parts))
    (ROOT / 'src/radio-lines.json').write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in lines.items()) + '\n}\n')
    print(f'{len(lines)} lines, {at / RATE:.0f} s')


if __name__ == '__main__': main()
