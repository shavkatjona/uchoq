"""Cuts the cockpit picture into an overlay: windows become transparent, dials get clean faces.

Usage: python build_cockpit.py <cockpit.png 1536x2752> <output dir>
Coordinates below are on a 1116 x 2000 grid.
"""
import sys
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont

src = cv2.cvtColor(cv2.imread(sys.argv[1]), cv2.COLOR_BGR2RGB)
H, W = src.shape[:2]
K = W / 1116
FONT = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
P = lambda *q: np.round(np.array(q, float) * K).astype(np.int32)

# Windows: everything bright that is connected to the sky.
lum = cv2.GaussianBlur(src.max(-1), (0, 0), 1.2)
bright = (lum > 78).astype(np.uint8)
walls = np.zeros((H, W), np.uint8)
cv2.fillPoly(walls, [P((262, 170), (400, 138), (557, 128), (720, 138), (852, 170), (872, 225), (850, 290), (780, 292), (557, 252), (330, 292), (262, 285), (246, 225))], 1)
cv2.fillPoly(walls, [P((300, 1090), (345, 1078), (400, 1046), (520, 1036), (528, 1008), (557, 1000), (588, 1008), (594, 1036), (720, 1046), (765, 1082), (900, 1092), (1010, 1135), (1116, 1215), (1116, 2000), (0, 2000), (0, 1212), (100, 1130), (200, 1096))], 1)
cv2.fillPoly(walls, [P((294, 920), (328, 914), (345, 1032), (302, 1030))], 1)
bright[walls > 0] = 0
bright = cv2.morphologyEx(bright, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
fill = np.zeros((H, W), np.uint8)
for x, y in [(557, 40), (20, 60), (1096, 60), (557, 420), (120, 800), (1000, 800), (557, 780), (200, 1040), (900, 1040), (420, 1000)]:
    cx, cy = P((x, y))[0]
    m = np.zeros((H + 2, W + 2), np.uint8)
    m[1:-1, 1:-1] = 1 - bright
    if bright[cy, cx]:
        cv2.floodFill(fill, m, (int(cx), int(cy)), 1)
# Dark hills seen through the window and the glass are sky too.
for poly in [P((400, 1040), (365, 700), (345, 640), (450, 512), (668, 512), (770, 640), (748, 700), (716, 1040), (594, 1034), (586, 1008), (557, 1000), (530, 1008), (522, 1034)),
             P((800, 1070), (786, 1000), (806, 800), (806, 655), (1000, 560), (1116, 560), (1116, 1150), (1000, 1120), (900, 1080))]:
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [poly], 1)
    fill |= m & (src.max(-1) > 46).astype(np.uint8)
fill[walls > 0] = 0
fill = cv2.morphologyEx(fill, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
n, lab, st, _ = cv2.connectedComponentsWithStats(1 - fill)
for i in range(1, n):
    if st[i, cv2.CC_STAT_AREA] < 9000:
        fill[lab == i] = 1
fill = cv2.dilate(fill, np.ones((3, 3), np.uint8), iterations=2)
alpha = 1 - cv2.GaussianBlur(fill.astype(np.float32), (0, 0), 1.3)
alpha = np.clip((alpha - .35) / .65, 0, 1)

# Edge pixels keep the colour of the frame, not of the old sky.
solid = (alpha > .98).astype(np.uint8)
img = cv2.inpaint(src, ((alpha > 0) & (solid == 0)).astype(np.uint8), 5, cv2.INPAINT_TELEA)

# Erase the invented lettering, then print the real thing.
def wipe(polygon_or_box, thr, grow=5, size=31):
    x0, y0, x1, y1 = [int(v * K) for v in polygon_or_box]
    a = img[y0:y1, x0:x1]
    l = a.max(-1).astype(np.int16)
    m = (l - cv2.medianBlur(l.astype(np.uint8), size).astype(np.int16) > thr).astype(np.uint8)
    m = cv2.dilate(m, np.ones((grow, grow), np.uint8))
    img[y0:y1, x0:x1] = cv2.inpaint(a, m, 5, cv2.INPAINT_TELEA)

S = 1
font = lambda px: ImageFont.truetype(FONT, int(px * K))
bold = lambda px: ImageFont.truetype(FONT, int(px * K))
for y, row in zip((1190, 1249, 1309), [('1', '2', '3'), ('4', '5', '6'), ('7', '8', '9')]):
    for x in (450, 522, 594):
        wipe((x - 20, y - 20, x + 20, y + 20), 12, 5, 41)
for x in (421, 475, 530, 584, 638, 692):
    wipe((x - 13, 1118, x + 13, 1138), 10, 5, 31)
wipe((396, 1185, 418, 1340), 25); wipe((698, 1155, 720, 1345), 25)
wipe((656, 1180, 688, 1202), 12, 5, 41)
wipe((470, 1338, 648, 1356), 25); wipe((474, 1364, 512, 1384), 25); wipe((544, 1364, 578, 1384), 25)
wipe((610, 1364, 648, 1384), 25); wipe((470, 1389, 648, 1405), 25); wipe((648, 1330, 684, 1348), 25)
pil = Image.fromarray(img)
d = ImageDraw.Draw(pil)
put = lambda x, y, s, f, c: d.text((x * K, y * K), s, font=f, fill=c, anchor='mm')
for y, row in zip((1190, 1249, 1309), [('1', '2', '3'), ('4', '5', '6'), ('7', '8', '9')]):
    for x, s in zip((450, 522, 594), row):
        put(x, y, s, bold(25), (222, 224, 226))
for x, s in zip((421, 475, 530, 584, 638, 692), ('COM', 'NAV', 'ILS', 'MAP', 'FUEL', 'CLR')):
    put(x, 1128, s, bold(9.5), (205, 208, 210))
put(672, 1191, 'ENT', bold(13), (222, 224, 226))
for x, s in ((524, 'HUD'), (594, 'RADAR'), (664, 'BRT')):
    put(x, 1347, s, bold(11), (200, 203, 205))
for x, s in ((524, 'OFF'), (594, 'STBY')):
    put(x, 1397, s, bold(11), (200, 203, 205))

# Dial faces. The needles are drawn by the game.
def dial(x, y, r, marks, minor, start, sweep, title, unit='', red=None):
    r *= K; x *= K; y *= K
    s = 4
    n = int(r * 2 * s)
    f = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    g = ImageDraw.Draw(f)
    g.ellipse((0, 0, n - 1, n - 1), fill=(17, 18, 20, 255))
    c = n / 2
    pt = lambda a, k: (c + np.sin(a) * c * k, c - np.cos(a) * c * k)
    if red:
        g.arc((n * .035, n * .035, n * .965, n * .965), np.degrees(start + sweep * red) - 90, np.degrees(start + sweep) - 90, fill=(196, 40, 28, 255), width=int(n * .05))
    steps = (len(marks) - (sweep < 6.2)) * minor
    for i in range(steps + (sweep < 6.2)):
        a = start + sweep * i / steps
        big = i % minor == 0
        g.line([pt(a, .95), pt(a, .82 if big else .88)], fill=(226, 226, 218, 255), width=int(n * (.017 if big else .009)))
    F = ImageFont.truetype(FONT, int(n * .105))
    F2 = ImageFont.truetype(FONT, int(n * .075))
    for i, m in enumerate(marks):
        g.text(pt(start + sweep * i * minor / steps, .67), m, font=F, fill=(232, 232, 224, 255), anchor='mm')
    g.text((c, c * .66), title, font=F2, fill=(190, 192, 188, 255), anchor='mm')
    if unit:
        g.text((c, c * 1.4), unit, font=F2, fill=(150, 153, 150, 255), anchor='mm')
    f = f.resize((n // s, n // s), Image.LANCZOS)
    pil.paste(f, (int(x - r), int(y - r)), f)

q = np.pi
dial(136, 1356, 57, ['0', '1', '2', '3', '4', '5', '6', '7', '8'], 5, 0, q * 1.8, 'KNOTS', 'x100')
dial(287, 1356, 57, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], 5, 0, q * 2, 'ALT', '1000 FT')
dial(285, 1205, 56, ['-6', '-4', '-2', '0', '2', '4', '6'], 4, -q * 1.25, q * 1.5, 'CLIMB', '1000 FT/M')
dial(828, 1357, 57, ['0', '20', '40', '60', '80', '100'], 5, -q * .75, q * 1.5, 'RPM', '%', .92)
dial(980, 1355, 57, list('01234567'), 2, -q * .75, q * 1.5, 'FUEL', '1000 LB')
img = np.asarray(pil).copy()

# Screens and the horizon ball are live, so their glass is left dark.
def dark(x0, y0, x1, y1, c, r=10):
    p = Image.fromarray(img)
    ImageDraw.Draw(p).rounded_rectangle([v * K for v in (x0, y0, x1, y1)], r * K, fill=c)
    img[:] = np.asarray(p)
dark(104, 1481, 334, 1729, (5, 12, 8)); dark(783, 1481, 1013, 1729, (5, 12, 8))
dark(785, 1122, 936, 1173, (4, 10, 7), 4)
cv2.circle(img, tuple(int(v) for v in P((557, 1578))[0]), int(69 * K), (24, 24, 26), -1, cv2.LINE_AA)
cv2.circle(img, tuple(int(v) for v in P((555, 1807))[0]), int(76 * K), (16, 17, 19), -1, cv2.LINE_AA)

a8 = (alpha * 255).astype(np.uint8)
# Glass edge of the head-up display
rim = np.zeros((H, W), np.uint8)
outer = P((318, 640), (428, 487), (686, 487), (800, 640))
inner = P((342, 642), (452, 509), (668, 509), (774, 642))
band = np.zeros((H, W), np.uint8)
cv2.fillPoly(band, [np.vstack([outer, inner[::-1]])], 48, cv2.LINE_AA)
cv2.polylines(band, [outer], False, 175, 3, cv2.LINE_AA)
cv2.polylines(band, [inner], False, 130, 4, cv2.LINE_AA)
# A real combiner lets 70 to 80% of the light through (dtic.mil ADA047998): the rest of the shade is drawn by src/ui/hud.ts, which knows day from night.
glass = np.zeros((H, W), np.uint8)
cv2.fillPoly(glass, [P((342, 642), (452, 509), (668, 509), (774, 642), (718, 1046), (398, 1046))], 14, cv2.LINE_AA)
band = np.maximum(band, glass)
use = a8 < band
tint = np.array([196, 214, 210], np.float32)
t = (band != 14)[..., None]
img[use] = np.where(t, tint, np.array([6, 14, 12]))[use].astype(np.uint8)
a8 = np.maximum(a8, band)
# The real canopy is one bubble without a bow in front: above the panel only the sight's glass is left.
keep = np.zeros((H, W), np.uint8)
cv2.fillPoly(keep, [P((312, 644), (424, 482), (690, 482), (806, 644))], 1)
top = int(P((0, 600))[0][1])
a8[:top][keep[:top] == 0] = 0

rgba = np.dstack([img, a8])
rgba[a8 == 0, :3] = 20
im = Image.fromarray(rgba).resize((1206, round(1206 * H / W)), Image.LANCZOS)
im.save(sys.argv[2] + '/cockpit.webp', quality=84, alpha_quality=90, method=6)
test = Image.new('RGBA', im.size, (120, 170, 220, 255))
test.alpha_composite(im)
test.convert('RGB').save('/tmp/cockpit-test.jpg', quality=90)
