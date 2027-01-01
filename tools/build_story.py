#!/usr/bin/env python3
"""Joins the spoken lines of the story's scenes into one file, with a list of where each line starts.

    python3 tools/build_story.py <folder with the takes and cuts.json, as for build_radio.py> [uz]

With uz the takes are the Uzbek ones and the texts those of tools/story-uz.txt: story-uz.webm, story-uz.mp3 and the Uzbek times.

A line's name is its chapter, b (before the flight) or a (after it), and its place in that scene, from 0.
What was spoken stands in tools/story.txt; tests/story.test.ts compares it with src/story.ts, so a changed line has to be spoken anew.
The cast and how names are respelt stand in tools/voices.json. The player's own lines and what is only told stay silent.
Writes public/story.webm, public/story.mp3 and src/story-lines.json: name, start and length in English, 1 for a clear voice (0 comes over the radio), start and length in Uzbek. Needs numpy, scipy and ffmpeg.
"""
import json, re, sys
from pathlib import Path
import numpy as np
from build_radio import RATE, ROOT, beside, pieces, radio, save

UZBEK = sys.argv[2:] == ['uz']
BEFORE = json.loads((ROOT / 'src/story-lines.json').read_text())
SAID = pieces(Path(sys.argv[1]))
# Said over the radio though the speaker is otherwise in the same room: Quzg'un passing by, Burgut in the air, the last landing
ON_AIR = {'6a2', '9a1', '10b1', '11a1', '11a3', '15a1', '16b1'}

parts, lines, at = [], {}, 0
silence = np.zeros(int(0.12 * RATE))
for id, who, *_ in (l.split('|') for l in (ROOT / ('tools/story-uz.txt' if UZBEK else 'tools/story.txt')).read_text().splitlines() if l and l[0] != '#'):
    assert re.fullmatch(r'\d+[ab]\d', id), id
    piece = SAID[id]
    clear = who in ('Burgut', "Quzg'un", "Qaldirg'och") and id not in ON_AIR
    y = beside(piece) if clear else radio(piece, 'h' if who == 'Hisor' else 'b')
    mine, old = [round(at / RATE, 3), round(len(y) / RATE, 3)], BEFORE.get(id, [None, 2, 0, None, 2])
    lines[id] = [*old[:2], int(clear), *mine] if UZBEK else [*mine, int(clear), *old[3:]]
    parts += [y, silence]; at += len(y) + len(silence)
save('story-uz' if UZBEK else 'story', np.concatenate(parts))
(ROOT / 'src/story-lines.json').write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in lines.items()) + '\n}\n')
print(f'{len(lines)} lines, {at / RATE:.0f} s, ' + ', '.join(f'{p.name} {p.stat().st_size // 1024} KB' for p in sorted((ROOT / 'public').glob('story.*'))))
