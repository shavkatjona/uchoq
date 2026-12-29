"""The F/A-18E's instrument panel: cockpit.webp with a fuel dial that goes to 6 tonnes. python tools/build_cockpit18.py public"""
import sys
from PIL import Image, ImageDraw, ImageFont

im = Image.open(f'{sys.argv[1]}/cockpit.webp').convert('RGBA'); g = ImageDraw.Draw(im)
font = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', 13)
for x, y, t in ((1029, 1435, '2'), (1087, 1435, '4'), (1087, 1493, '6')):
    g.rectangle([x - 5, y - 6, x + 5, y + 6], fill=im.getpixel((1058, 1470))); g.text((x, y), t, font=font, fill=(236, 236, 230, 255), anchor='mm')
im.save(f'{sys.argv[1]}/f18-cockpit.webp', quality=88, alpha_quality=92, method=6)
