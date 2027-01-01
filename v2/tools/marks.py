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
def stamp(im, W, H, at, face, color, rot=0., ro=.5, a=.9, deep=.5, on=True):
    """im: grey picture, W x H metres, centred at `at`."""
    u, v, n_, d = plane(at, face, rot); q = (np.abs(u) < W / 2) & (np.abs(v) < H / 2) & (n_ > .3) & (np.abs(d) < deep) & (skin | K('white', 'ti')) & on
    if not q.any(): return
    g = np.asarray(im, np.float32) / 255; k = px / (H / g.shape[0]); g = gaussian_filter(g, k * .42) if k > .8 else g
    w = map_coordinates(g, [(.5 - v[q] / H) * g.shape[0] - .5, (u[q] / W + .5) * g.shape[1] - .5], order=1, mode='constant') * a; c = srgb(color) if isinstance(color, str) else color
    base[q] = base[q] * (1 - w[:, None]) + c * w[:, None]; rough[q] = rough[q] * (1 - w) + ro * w; metal[q] *= 1 - .8 * w
def words(t, h, at, face, color, rot=0., **k):
    """Lines of text, letters h metres high."""
    L = t.split('\n'); f = ImageFont.truetype(FONT, 72); n = max(f.getlength(l) for l in L); W, H = int(n) + 24, int(len(L) * 84 + 24); im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for i, l in enumerate(L): d.text((W / 2, 12 + 84 * i + 42), l, 255, f, 'mm')
    m = h / 50; stamp(im, W * m, H * m, at, face, color, rot, **k)
def shape(fn, W, H, at, face, color, rot=0., res=400, **k):
    """fn(draw, w, h) draws the sign in white."""
    w, h = (res, int(res * H / W)) if W > H else (int(res * W / H), res); im = Image.new('L', (w, h)); fn(ImageDraw.Draw(im), w, h); stamp(im, W, H, at, face, color, rot, **k)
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
def walk(pts, face, color, w=.02, on=True, dash=.12):
    """Broken line round the part that may be walked on; points (x, y), seen from above."""
    for a_, b_ in zip(pts, pts[1:]):
        a_, b_ = np.array(a_), np.array(b_); L = np.linalg.norm(b_ - a_); t = ((x - a_[0]) * (b_[0] - a_[0]) + (y - a_[1]) * (b_[1] - a_[1])) / L; d = np.abs((x - a_[0]) * (b_[1] - a_[1]) - (y - a_[1]) * (b_[0] - a_[0])) / L
        q = (d < w / 2 + px) & (t > 0) & (t < L) & (nz * (1 if face == 'T' else -1) > .4) & skin & on & ((t / dash) % 1.6 < 1); k = np.clip((w / 2 + px / 2 - d[q]) / px, 0, 1) * .85; base[q] = base[q] * (1 - k[:, None]) + srgb(color) * k[:, None]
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
# grime where hands, oil and brakes leave it
w_ = K('white'); gr = np.clip((mid * .7 + fine * .5 - .62) * 2.2, 0, 1) * np.where(y > 2, 1, 0); base[w_] *= (1 - .38 * gr[w_])[:, None]; rough[w_] += .15 * gr[w_]
b_ = K('bay'); base[b_] *= (1 - .30 * gr[b_])[:, None]
