# Words, warning signs and lamps strips painted on the skin; run inside bake.py. Places in metres: x right, y aft of the nose, z up.
from PIL import ImageDraw, ImageFont
from scipy.ndimage import map_coordinates
FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'stencil.ttf')
def plane(at, face, rot=0.):
    """Local metres (u right, v up as read by the one who looks) for a sign on a side of the jet."""
    X, Y, Z = x - at[0], y - at[1], z - at[2]
    if face == 'R': u, v, n_, d = -Y, Z, nx, X
    elif face == 'L': u, v, n_, d = Y, Z, -nx, X
    elif face == 'T': u, v, n_, d = X, -Y, nz, Z
    else: u, v, n_, d = X, Y, -nz, Z
    c, s_ = math.cos(math.radians(rot)), math.sin(math.radians(rot)); return u * c + v * s_, -u * s_ + v * c, n_, d
SIGNS, PICS = [], {}
def stamp(im, W, H, at, face, color, rot=0., ro=.5, a=.9, deep=.5, k=1.):
    """Noted down, not painted: the game lays the sign on the skin as a sharp picture (signs.ts). im: grey picture, W x H metres, centred at `at`."""
    if a <= 0: return
    im = im.resize((8, 8) if im.getextrema()[0] == 255 else (max(3, round(im.width * k)), max(3, round(im.height * k))), Image.LANCZOS); key = (im.size, im.tobytes()); PICS.setdefault(key, im)
    SIGNS.append((key, [round(float(v), 4) for v in (W, H, *at)], face, round(float(rot), 2), color, a, deep))
def save_signs():
    """All signs of one jet on one sheet, and where each of them sits."""
    S = 1024; sheet = Image.new('L', (S, S)); X = Y = R = 2; spot = {}
    for key, im in sorted(PICS.items(), key=lambda q: -q[1].height):
        if X + im.width + 6 > S: X = 2; Y += R; R = 0
        assert Y + im.height < S, 'the sheet of signs is full'
        sheet.paste(im, (X, Y)); spot[key] = (X, Y, im.width, im.height); X += im.width + 6; R = max(R, im.height + 6)
    h = 2 ** math.ceil(math.log2(Y + R)); sheet = sheet.crop((0, 0, S, h)); out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/jets', name + '-signs'); sheet.save(out + '.webp', lossless=True, method=6)
    import json; json.dump([dict(r=spot[k], m=m, f=f, t=t, c=c, a=a, d=d) for k, m, f, t, c, a, d in SIGNS], open(out + '.json', 'w'), separators=(',', ':')); print(f'{name} signs {len(SIGNS)} on {S}x{h}, {os.path.getsize(out + ".webp") // 1024} KB')
def words(t, h, at, face, color, rot=0., **k):
    """Lines of text, letters h metres high."""
    L = t.split('\n'); f = ImageFont.truetype(FONT, 72); n = max(f.getlength(l) for l in L); W, H = int(n) + 24, int(len(L) * 84 + 24); im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for i, l in enumerate(L): d.text((W / 2, 12 + 84 * i + 42), l, 255, f, 'mm')
    m = h / 50; stamp(im, W * m, H * m, at, face, color, rot, k=min(50, max(22, h * 900)) / 50, **k)
def shape(fn, W, H, at, face, color, rot=0., res=400, **k):
    """fn(draw, w, h) draws the sign in white."""
    w, h = (res, int(res * H / W)) if W > H else (int(res * W / H), res); im = Image.new('L', (w, h)); fn(ImageDraw.Draw(im), w, h); stamp(im, W, H, at, face, color, rot, k=min(1, 900 * W / w, 160 / min(w, h)), **k)
def frame(t=.06): return lambda d, w, h: d.rectangle((0, 0, w - 1, h - 1), outline=255, width=max(2, int(min(w, h) * t)))
def tri(d, w, h): d.polygon([(w / 2, h * .96), (w * .03, h * .05), (w * .97, h * .05)], fill=255)
def tri0(d, w, h): d.polygon([(w / 2, h * .96), (w * .03, h * .05), (w * .97, h * .05)], outline=255, width=int(w * .06))
def arrow(d, w, h): d.polygon([(0, h * .5), (h * .9, 0), (h * .9, h * .22), (w, h * .22), (w, h * .78), (h * .9, h * .78), (h * .9, h)], fill=255)
def dot(d, w, h): d.ellipse((1, 1, w - 2, h - 2), fill=255)
def ringd(d, w, h): d.ellipse((1, 1, w - 2, h - 2), outline=255, width=int(w * .1))
def full(d, w, h): d.rectangle((0, 0, w, h), fill=255)
def strip(L, H, at, face, rot=0.):
    """Night formation light: pale strip in a thin frame."""
    shape(full, L + .03, H + .03, at, face, '3a3d3e', rot, a=.8); shape(full, L, H, at, face, 'b9c49a', rot, ro=.35, a=1)
def walk(pts, face, color, w=.02, dash=.12):
    """Broken line round the part that may be walked on; points (x, y), seen from above."""
    for a_, b_ in zip(pts, pts[1:]):
        L = math.hypot(b_[0] - a_[0], b_[1] - a_[1]); n = max(1, round(L / dash / 1.6)); g = L / n; z_ = .3
        shape(lambda d, W_, H_: [d.rectangle((W_ * i / n, H_ * .2, W_ * (i + .62) / n, H_ * .8), fill=255) for i in range(n)], L, w / .6, ((a_[0] + b_[0]) / 2, (a_[1] + b_[1]) / 2, z_), face, color, math.degrees(math.atan2(-(b_[1] - a_[1]), b_[0] - a_[0])), res=900, a=.85, deep=1)
def each(f): f('R', 1); f('L', -1)
if name == 'f22':
    DK, RD, YE = '43494e', '7c2a22', 'a98a2c'
    def sides(s_, k):
        shape(arrow, .34, .10, (k * .72, 3.72, .24), s_, YE, 0 if s_ == 'L' else 180); words('RESCUE', .05, (k * .72, 3.98, .24), s_, DK)
        shape(tri, .13, .12, (k * .66, 4.62, .30), s_, RD); words('DANGER', .022, (k * .66, 4.62, .385), s_, RD); words('EJECTION SEAT', .018, (k * .66, 4.62, .21), s_, RD)
        words('DANGER\nJET INTAKE', .05, (k * .92, 5.02, -.10), s_, RD); words('NO STEP', .035, (k * 1.5, 6.5, .30), 'T', DK); words('GROUND HERE', .018, (k * .8, 5.9, -.35), s_, DK); shape(dot, .03, .03, (k * .8, 5.82, -.35), s_, DK)
        words('CANOPY RELEASE\nPULL HANDLE', .016, (k * .74, 4.15, .17), s_, DK); shape(frame(), .20, .12, (k * .76, 3.35, -.10), s_, DK, a=.6); words('PITOT\nDO NOT COVER', .016, (k * .3, .82, -.06), s_, DK)
        strip(.52, .05, (k * .55, 2.45, .10), s_, 4 * k); strip(.40, .05, (k * 2.35, 13.4, 1.5), s_, 62 * k); strip(.55, .05, (k * 1.6, 15.2, .1), s_)
        for i, (a_, b_) in enumerate(((3.0, 10.3), (4.2, 11.0), (5.2, 11.8))): words('NO STEP', .035, (k * a_, b_ + .9, .2), 'T', DK)
        words('NO STEP', .04, (k * 3.0, 13.55, .2), 'T', DK); words('NO PUSH', .03, (k * 3.0, 17.0, .1), 'T', DK); words('HOIST', .02, (k * 1.9, 9.2, .3), 'T', DK); shape(ringd, .07, .07, (k * 1.9, 9.1, .3), 'T', DK)
        words('TIRE PRESSURE 310 PSI', .018, (k * 1.5, 10.45, -.5), s_, DK); words('JACK POINT', .022, (k * 1.35, 9.9, -.7), 'B', DK); shape(ringd, .06, .06, (k * 1.35, 9.82, -.7), 'B', DK)
        d = np.maximum(np.abs(ax - 1.45) - .28, np.abs(y - 7.35) - .30); on = isp('body') & skin & (nz > .5) & (x * k > 0) & (d < 0); g_ = ((ax / .022) % 1 - .5) ** 2 + ((y / .022) % 1 - .5) ** 2; base[on] *= np.where(g_[on] < .09, .45, .92)[:, None]; mark(d, on=isp('body') & skin & (nz > .5) & (x * k > 0), a=1)
        words('FUEL VENT', .02, (k * 1.3, 15.2, -.3), 'B', DK); shape(full, .09, .07, (k * .62, 2.0, .15), s_, '2b2024', ro=.12); shape(full, .09, .07, (k * 1.0, 12.9, .55), 'T', '2b2024', ro=.12)
    each(sides)
    shape(frame(.03), .36, .62, (0, 8.6, .78), 'T', DK); shape(lambda d, w, h: [d.line((w / 2, 0, w / 2, h), fill=255, width=6), d.line((0, h * .25, w / 2, 0), fill=255, width=6), d.line((w, h * .25, w / 2, 0), fill=255, width=6)], .30, .5, (0, 8.05, .8), 'T', DK); words('AIR REFUELING', .03, (0, 9.05, .78), 'T', DK)
    walk([(1.15, 7.9), (2.0, 8.6), (2.0, 12.8), (1.25, 12.8), (1.15, 7.9)], 'T', DK); walk([(-1.15, 7.9), (-2.0, 8.6), (-2.0, 12.8), (-1.25, 12.8), (-1.15, 7.9)], 'T', DK)
    words('WEAPON BAY', .03, (-.45, 7.1, -.67), 'B', DK); words('WEAPON BAY', .03, (.45, 7.1, -.67), 'B', DK); shape(ringd, .07, .07, (0, 5.75, -.64), 'B', DK); words('JACK', .02, (0, 5.66, -.64), 'B', DK)
    h_ = K('hot', 'ti'); q_ = h_ & (y > 16.2); mark(((ax / .158) % 1 - .5) * .158, px * .8, .7, q_); mark((((y + (np.floor(ax / .158) % 2) * .07) / .14) % 1 - .5) * .14, px * .8, .7, q_)
if name == 'f35':
    DK, RD, YE, LT = '363b40', '5e2a24', '8a7630', '83898d'
    def sides(s_, k):
        shape(arrow, .34, .10, (k * .74, 3.05, .22), s_, YE, 0 if s_ == 'L' else 180); words('RESCUE', .05, (k * .74, 3.32, .22), s_, LT); shape(tri, .13, .12, (k * .72, 4.1, .30), s_, RD); words('DANGER', .022, (k * .72, 4.1, .385), s_, RD); words('EJECTION SEAT', .018, (k * .72, 4.1, .21), s_, RD)
        words('DANGER\nJET INTAKE', .05, (k * 1.5, 5.3, -.15), s_, RD); words('CANOPY JETTISON', .016, (k * .74, 3.6, .17), s_, LT); words('PITOT\nDO NOT COVER', .016, (k * .3, .95, -.18), s_, LT); words('NO STEP', .035, (k * 1.35, 5.5, .4), 'T', LT)
        strip(.46, .045, (k * .55, 2.2, .08), s_, 5 * k); strip(.36, .045, (k * 1.9, 11.0, 1.5), s_, 65 * k); strip(.45, .045, (k * 1.5, 12.6, .05), s_)
        for a_, b_ in ((2.3, 7.55), (3.3, 8.2), (4.3, 8.9)): words('NO STEP', .035, (k * a_, b_, .2), 'T', LT)
        words('NO STEP', .04, (k * 3.0, 9.95, .2), 'T', LT); words('NO PUSH', .03, (k * 2.5, 13.9, 0), 'T', LT); words('TIRE PRESSURE 320 PSI', .018, (k * 1.5, 7.6, -.5), s_, LT); words('JACK POINT', .022, (k * .9, 6.2, -.8), 'B', LT, deep=.7); shape(ringd, .06, .06, (k * .9, 6.1, -.8), 'B', LT, deep=.7)
        shape(full, .12, .10, (k * .62, 1.75, .12), s_, '241a20', ro=.1); shape(frame(.1), .16, .14, (k * .62, 1.75, .12), s_, LT); words('GROUND HERE', .018, (k * .8, 6.3, -.5), s_, LT); words('HOIST', .02, (k * .9, 8.3, .7), 'T', LT); shape(ringd, .07, .07, (k * .9, 8.2, .7), 'T', LT)
    each(sides)
    shape(frame(.03), .30, .52, (0, 7.9, .87), 'T', LT); words('AIR REFUELING', .03, (0, 8.25, .87), 'T', LT); shape(lambda d, w, h: [d.line((w / 2, 0, w / 2, h), fill=255, width=6), d.line((0, h * .25, w / 2, 0), fill=255, width=6), d.line((w, h * .25, w / 2, 0), fill=255, width=6)], .26, .45, (0, 7.35, .87), 'T', LT); shape(full, .13, .13, (0, 5.5, -.7), 'B', '241a20', ro=.1, deep=.8); shape(frame(.1), .18, .18, (0, 5.5, -.7), 'B', LT, deep=.8)
    words('WEAPON BAY', .03, (-.5, 5.8, -.8), 'B', LT, deep=.6); words('WEAPON BAY', .03, (.5, 5.8, -.8), 'B', LT, deep=.6); words('ARRESTING HOOK', .025, (0, 11.3, -.75), 'B', LT); shape(frame(.04), .24, 1.5, (0, 12.2, -.65), 'B', LT, a=.6)
if name == 'f14':
    BK, RD = '202224', 'a81a14'
    def sides(s_, k):
        shape(arrow, .42, .13, (k * .7, 4.25, .22), s_, 'e0b020', 0 if s_ == 'L' else 180); words('RESCUE', .065, (k * .7, 4.62, .22), s_, BK); shape(tri, .17, .16, (k * .7, 5.35, .30), s_, RD); words('DANGER', .03, (k * .7, 5.35, .41), s_, RD); words('EJECTION SEAT', .024, (k * .7, 5.35, .195), s_, RD); shape(tri, .17, .16, (k * .7, 7.0, .32), s_, RD); words('EJECTION SEAT', .024, (k * .7, 7.0, .215), s_, RD)
        shape(tri, .34, .30, (k * 1.95, 7.3, -.12), s_, RD); words('DANGER', .06, (k * 1.95, 7.3, .09), s_, RD); words('JET INTAKE', .06, (k * 1.95, 7.3, -.36), s_, RD); words('BEWARE OF BLAST', .05, (k * 2.0, 15.6, .05), s_, RD)
        words('NO STEP', .045, (k * 1.5, 7.2, .55), 'T', BK); words('NO STEP', .045, (k * 3.7, 12.9, .5), 'T', BK); words('NO STEP', .045, (k * 6.0, 14.2, .5), 'T', BK); words('NO STEP', .045, (k * 8.2, 14.9, .5), 'T', BK); words('NO PUSH', .04, (k * 3.3, 16.9, 0), 'T', BK)
        words('PITOT STATIC\nDO NOT COVER', .02, (k * .5, 1.75, -.02), s_, BK); words('GROUND HERE', .024, (k * .7, 6.35, -.3), s_, BK); shape(dot, .035, .035, (k * .7, 6.26, -.3), s_, BK); words('TIRE PRESSURE 245 PSI', .024, (k * 2, 9.0, -.55), s_, BK); words('JACK POINT', .03, (k * 1.6, 8.9, -.78), 'B', BK); shape(ringd, .07, .07, (k * 1.6, 8.78, -.78), 'B', BK); words('HYD FLUID\nMIL-H-83282', .02, (k * 2.05, 11.5, -.25), s_, BK); words('OIL', .03, (k * 2.02, 12.6, -.2), s_, BK)
        strip(.55, .06, (k * .6, 3.05, .02), s_, 6 * k); strip(.45, .06, (k * 1.75, 15.0, 1.9), s_); strip(.6, .06, (k * 2.02, 14.2, .12), s_)
        words('CANOPY\nEXTERNAL RELEASE', .022, (k * .7, 4.95, -.02), s_, BK); shape(frame(.05), .22, .14, (k * .7, 4.95, -.14), s_, BK); shape(frame(.04), .32, .46, (k * .7, 5.85, -.28), s_, BK, a=.5); words('BOARDING LADDER', .02, (k * .7, 5.85, -.02), s_, BK, a=.8 if s_ == 'L' else 0)
        walk([(.72, 8.3), (2.3, 8.3), (2.3, 12.9), (1.0, 12.9), (.72, 8.3)] if k > 0 else [(-.72, 8.3), (-2.3, 8.3), (-2.3, 12.9), (-1.0, 12.9), (-.72, 8.3)], 'T', BK, .025)
    each(sides)
    shape(frame(.04), .9, .30, (.66, 3.0, .28), 'R', BK, a=.6); words('REFUELING PROBE', .025, (.66, 3.0, .28), 'R', BK); words('GUN PORT\nKEEP CLEAR', .03, (-.55, 2.75, .0), 'L', RD); shape(dot, .16, .13, (-.5, 2.15, -.12), 'L', '0c0c0d', a=1)
    gs = np.clip((fbm(.35, 91) * 1.5 - .45) * np.exp(-np.maximum(0, y - 2.15) / .7) * (y > 2.1) * (x < 0) * (np.abs(z + .12) < .25), 0, 1) * skin * .7; base = base * (1 - gs[..., None]) + srgb('2b2826') * gs[..., None]
# grime where hands, oil and brakes leave it
w_ = K('white'); gr = np.clip((mid * .7 + fine * .5 - .62) * 2.2, 0, 1) * np.where(y > 2, 1, 0); base[w_] *= (1 - .38 * gr[w_])[:, None]; rough[w_] += .15 * gr[w_]
b_ = K('bay'); base[b_] *= (1 - .30 * gr[b_])[:, None]
save_signs()
