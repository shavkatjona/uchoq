"""Small copies of the big pictures. The game opens with them and puts the real ones in their place as they arrive (src/assets.ts).
Run after any tool that writes one of these pictures: python3 tools/small.py"""
import os
from PIL import Image

WIDTH = {'ground-near': 512, 'ground-mid': 512, 'ground-far': 512, 'field': 256, 'materials': 768, 'trees': 512, 'town': 512, 'clouds': 1024,
         'jet-color': 1024, 'jet-normal': 1024, 'jet-orm': 512}
for name, w in WIDTH.items():
    im = Image.open(f'public/{name}.webp')
    im.resize((w, im.height * w // im.width), Image.LANCZOS).save(f'public/{name}-s.webp', quality=50, method=6)
    print(name, os.path.getsize(f'public/{name}.webp') // 1024, '->', os.path.getsize(f'public/{name}-s.webp') // 1024, 'KB')
