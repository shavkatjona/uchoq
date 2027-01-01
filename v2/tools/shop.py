"""Things that stand in the hangar, as two meshes coloured by vertex (alpha: 1 - metal): `bay` stands in each of the three bays, `once` only once. +Y = out of the front door."""
import os
from detail import *
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/land'); reset()
C = dict(red=(.42, .022, .015), yellow=(.62, .36, .012), blue=(.05, .12, .22), grey=(.30, .32, .33), dark=(.035, .036, .038), rub=(.018, .018, .019), steel=(.52, .52, .51), chrome=(.78, .78, .79), wood=(.34, .20, .09), white=(.66, .66, .63), green=(.07, .15, .10), brass=(.55, .38, .12), olive=(.12, .13, .07), lampS=(1, .25, .02), paper=(.75, .74, .68))
METAL = dict(steel=.9, chrome=1, brass=.9, grey=.15, dark=.1)
MATS.extend(k for k in C if k not in MATS); I3 = None
def rb(c, s, m, b=.01, r=None): return box('x', c, s, m, b, r)
def cyl(a, b, r, m, n=18, r2=None): return tube('x', a, b, r, r2, n, m)
def castor(p, r=.06): return [cyl((p[0] - .02, p[1], r), (p[0] + .02, p[1], r), r, 'rub', 14), rb((p[0], p[1], r * 2.1), (.06, .06, .03), 'steel', .004), bar((p[0] - .03, p[1], r * 2), (p[0] - .03, p[1], r), .05, .03, .005, (0, 1, 0)), bar((p[0] + .03, p[1], r * 2), (p[0] + .03, p[1], r), .05, .03, .005, (0, 1, 0))]
def tyre(c, r, w, hub='steel', d=(1, 0, 0)):
    c, d = A(*c), A(*d); a, b = c - d * w / 2, c + d * w / 2; return [rod(a, b, [(w * .1, r * .55), (0, r * .7), (.0, r * .88), (w * .12, r * .98), (w * .3, r), (w * .7, r), (w * .88, r * .98), (w, r * .88), (w, r * .7), (w * .9, r * .55)], 'rub', 26), rod(a, b, [(w * .15, 0), (w * .15, r * .2), (w * .25, r * .25), (w * .25, r * .5), (w * .08, r * .56), (w * .92, r * .56), (w * .75, r * .5), (w * .75, r * .25), (w * .85, r * .2), (w * .85, 0)], hub, 20)]
def text_lines(c, w, n, dz, m='dark', ax=0): return [rb((c[0], c[1], c[2] - i * dz), ((.004, w, .012) if ax == 0 else (w, .004, .012)), m, 0) for i in range(n)]

def chest(x, y, s):
    """Red tool cabinet on castors; s: +1 when its front looks to +x."""
    o = [rb((x, y, .62), (.50, 1.05, .86), 'red', .015), rb((x, y, 1.07), (.52, 1.07, .04), 'dark', .008), rb((x, y, .175), (.48, 1.02, .04), 'dark', .005)]
    f = x + s * .252; z = .24
    for h in (.20, .16, .13, .10, .08, .08):
        o += [rb((f, y, z + h / 2), (.014, .98, h - .012), 'red', .004), rb((f + s * .014, y, z + h - .028), (.022, .90, .014), 'chrome', .004)]; z += h
    for a in (-1, 1):
        for b in (-1, 1): o += castor((x + a * .19, y + b * .45))
    o.append(hose([(x - .2, y - .53, .85), (x - .2, y - .62, .87), (x + .2, y - .62, .87), (x + .2, y - .53, .85)], .014, 'chrome', 8))
    r = random.Random(4)
    for i in range(7): a = r.uniform(-.25, .25); p = A(x + r.uniform(-.14, .14), y - .42 + i * .12, 1.095); d = A(math.cos(a), math.sin(a), 0) * .1; o += [cyl(p - d, p + d, .007, 'chrome', 6), cyl(p + d * .9 - A(0, 0, .005), p + d * .9 + A(0, 0, .008), .017, 'chrome', 6)]
    o += [rb((x - s * .05, y + .36, 1.13), (.26, .22, .08), 'blue', .01), rb((x - s * .05, y + .36, 1.175), (.05, .16, .012), 'dark', .003), cyl((x + .1, y + .1, 1.09), (x + .1, y + .1, 1.24), .032, 'yellow', 12), cyl((x + .1, y + .1, 1.24), (x + .1, y + .1, 1.30), .012, 'dark', 8)]
    return o

def bench(x, y, s):
    """Work bench with a vice, drawers and a board of tools behind; against the wall at x - s*.4."""
    o = [rb((x, y, .88), (.75, 2.3, .06), 'wood', .008), rb((x, y, .28), (.60, 2.1, .03), 'grey', .004)]
    for a in (-.32, .32):
        for b in (-1.08, 1.08): o.append(rb((x + a, y + b, .43), (.06, .06, .86), 'grey', .004))
    for a in (-.32, .32): o.append(rb((x + a, y, .80), (.04, 2.1, .08), 'grey', .004))
    o += [rb((x, y - .72, .62), (.60, .56, .44), 'blue', .01), *[rb((x + s * .305, y - .72, .47 + i * .145), (.014, .52, .13), 'blue', .004) for i in range(3)], *[rb((x + s * .32, y - .72, .50 + i * .145), (.018, .16, .012), 'chrome', .003) for i in range(3)]]
    v = (x + s * .24, y + .75); o += [rb((v[0], v[1], .93), (.14, .16, .05), 'blue', .01), rb((v[0], v[1], .99), (.11, .09, .09), 'blue', .012), rb((v[0] + s * .035, v[1], 1.05), (.03, .15, .07), 'steel', .005), rb((v[0] + s * .085, v[1], 1.05), (.03, .15, .07), 'steel', .005), cyl((v[0], v[1], 1.0), (v[0] + s * .24, v[1], 1.0), .014, 'steel', 10), cyl((v[0] + s * .24, v[1] - .09, 1.0), (v[0] + s * .24, v[1] + .09, 1.0), .007, 'steel', 8)]
    g = (x - s * .08, y - .1); o += [rb((g[0], g[1], .94), (.16, .14, .07), 'dark', .01), cyl((g[0], g[1] - .09, 1.05), (g[0], g[1] + .09, 1.05), .065, 'green', 16), *[cyl((g[0], g[1] + d * .11, 1.05), (g[0], g[1] + d * .145, 1.05), .085, 'grey', 20) for d in (-1, 1)]]
    w = x - s * .40; o.append(rb((w, y, 1.62), (.02, 2.3, 1.0), 'grey', .004)); r = random.Random(9)
    for i in range(9):  # spanners by size, hammers, pliers
        p = (w + s * .018, y - 1.0 + i * .1, 1.92); l = .30 - i * .022; o += [cyl(p, (p[0], p[1], p[2] - l), .008, 'chrome', 6), cyl((p[0] - .004, p[1], p[2]), (p[0] + .006, p[1], p[2]), .019, 'chrome', 8), cyl((p[0] - .004, p[1], p[2] - l), (p[0] + .006, p[1], p[2] - l), .017, 'chrome', 6)]
    for i in range(4): p = (w + s * .03, y + .15 + i * .2, 1.95); o += [cyl(p, (p[0], p[1], p[2] - .26), .012, 'wood' if i % 2 else 'red', 8), rb((p[0], p[1], p[2]), (.03, .11 - i * .012, .035), 'steel', .006)]
    for i in range(7): p = (w + s * .03, y - .95 + i * .11, 1.48); o += [cyl(p, (p[0], p[1], p[2] - .09), .014, 'red' if i % 2 else 'yellow', 8), cyl((p[0], p[1], p[2] - .09), (p[0], p[1], p[2] - .22), .004, 'chrome', 6)]
    for i in range(6):
        for j in range(2): q = (w + s * .07, y + .12 + i * .17, 1.24 + j * .14); o += [rb(q, (.12, .15, .012), ('blue', 'yellow', 'red')[(i + j) % 3], .002), rb((q[0] + s * .058, q[1], q[2] + .03), (.006, .15, .06), ('blue', 'yellow', 'red')[(i + j) % 3], .002), *[rb((q[0], q[1] + e * .073, q[2] + .035), (.12, .005, .07), ('blue', 'yellow', 'red')[(i + j) % 3], .001) for e in (-1, 1)]]
    o += [rb((x, y + .2, .93), (.30, .22, .015), 'paper', .002), rb((x + .02, y - .45, .95), (.2, .3, .09), 'olive', .01), cyl((x + .15, y + .45, .91), (x + .15, y + .45, 1.0), .04, 'white', 14)]
    return o

def bottle(x, y, s):
    """Fire extinguisher on wheels."""
    o = [rod((x, y, .22), (x, y, 2), [(0, 0), (.0, .08), (.03, .15), (.10, .17), (.78, .17), (.90, .13), (.96, .055), (1.02, .05), (1.02, 0)], 'red', 24), rod((x, y, 1.24), (x, y, 2), [(0, .035), (.06, .035), (.07, .05), (.10, .05), (.10, 0)], 'brass', 12), rb((x, y, .62), (.348, .12, .22), 'paper', .0)]
    for d in (-1, 1): o += tyre((x - s * .16, y + d * .23, .17), .17, .06, 'grey', (0, 1, 0)); o.append(hose([(x - s * .16, y + d * .15, .17), (x - s * .19, y + d * .15, .9), (x - s * .26, y + d * .14, 1.22), (x - s * .36, y + d * .14, 1.28)], .014, 'dark', 7))
    o += [cyl((x - s * .16, y - .2, .17), (x - s * .16, y + .2, .17), .016, 'steel', 8), cyl((x - s * .36, y - .15, 1.28), (x - s * .36, y + .15, 1.28), .016, 'rub', 8), hose([(x, y + .05, 1.28), (x + s * .1, y + .2, 1.18), (x + s * .18, y + .2, .8), (x + s * .14, y + .22, .42), (x + s * .05, y + .24, .5), (x, y + .23, .85)], .016, 'rub', 8), cyl((x, y + .23, .85), (x, y + .235, 1.16), .02, 'dark', 12, .055)]
    return o

def power(x, y, s):
    """Ground power cart with its coiled cable."""
    o = [rb((x, y, .84), (1.05, 1.9, .95), 'yellow', .05), rb((x, y, .33), (.9, 2.1, .08), 'dark', .01), rb((x, y, 1.34), (.95, 1.7, .05), 'yellow', .02)]
    for a in (-1, 1):
        for b in (-.68, .68): o += tyre((x + a * .50, y + b, .23), .23, .14, 'steel')
        for i in range(9): o.append(rb((x + a * .53, y - .25, .62 + i * .055), (.012, .9, .024), 'dark', .002, Matrix.Rotation(a * .5, 3, 'Y')))
        o.append(rb((x + a * .53, y + .55, .95), (.012, .5, .45), 'grey', .004)); o.append(rb((x + a * .537, y + .74, .95), (.02, .03, .09), 'dark', .003))
    f = y + .955; o += [rb((x, f, .98), (.72, .02, .42), 'dark', .004)]
    for i in range(3): o += [rod((x - .24 + i * .2, f, 1.08), (x - .24 + i * .2, f + 1, 1.08), [(0, .07), (.03, .07), (.032, .062), (.024, .06), (.024, 0)], 'white', 18), bar((x - .24 + i * .2, f + .027, 1.08), (x - .20 + i * .2, f + .027, 1.11), .006, .003, .002, (1, 0, 0))]
    for i in range(6): o.append(cyl((x - .28 + i * .1, f, .90), (x - .28 + i * .1, f + .035, .90), .015, ('red', 'green', 'yellow', 'chrome', 'chrome', 'red')[i], 10))
    o += [hose([(x + .2, f, .55), (x + .25, f + .16, .45), (x + .1, f + .32, .035), (x - .3, f + .5, .035), (x - .45, f + .9, .035), (x - .1, f + 1.15, .035), (x + .3, f + .95, .035), (x + .32, f + .6, .035), (x, f + .52, .055), (x - .25, f + .75, .035), (x - .05, f + 1.0, .035), (x + .15, f + .85, .05)], .026, 'rub', 9, 5), rb((x + .2, f + .80, .06), (.10, .16, .08), 'dark', .012)]
    o += [bar((x - .2, y - 1.05, .33), (x, y - 1.75, .30), .05, .05, .05, (1, 0, 0)), bar((x + .2, y - 1.05, .33), (x, y - 1.75, .30), .05, .05, .05, (1, 0, 0)), rod((x, y - 1.75, .28), (x, y - 1.75, 1), [(0, .03), (.0, .055), (.04, .055), (.04, .03)], 'steel', 14), cyl((x + .35, y - .6, 1.36), (x + .35, y - .6, 1.52), .03, 'steel', 12), rod((x + .38, y + .7, 1.36), (x + .38, y + .7, 2), [(0, .05), (.03, .05), (.04, .045), (.11, .04), (.13, .02), (.13, 0)], 'lampS', 14)]
    return o

def drums(x, y):
    o = [rb((x, y, .11), (1.15, 1.15, .025), 'wood', .002), *[rb((x, y + a, .05), (1.15, .09, .09), 'wood', .002) for a in (-.5, 0, .5)], *[rb((x + a, y, .135), (.13, 1.15, .02), 'wood', .002) for a in (-.5, -.25, 0, .25, .5)]]
    for (a, b), m in (((-.28, -.28), 'blue'), ((.28, -.28), 'olive'), ((-.28, .28), 'olive'), ((.29, .29), 'blue')):
        o += [rod((x + a, y + b, .145), (x + a, y + b, 2), [(0, 0), (0, .285), (.02, .29), (.28, .285), (.29, .297), (.31, .297), (.32, .285), (.57, .285), (.58, .297), (.60, .297), (.61, .285), (.86, .285), (.875, .292), (.88, .285), (.865, .275), (.865, 0)], m, 30), cyl((x + a + .18, y + b, 1.01), (x + a + .18, y + b, 1.03), .035, 'brass', 10), cyl((x + a - .18, y + b, 1.01), (x + a - .18, y + b, 1.025), .018, 'brass', 8)]
    o += [cyl((x - .28 + .18, y - .28, 1.0), (x - .10, y - .28, 1.5), .02, 'steel', 10), hose([(x - .1, y - .28, 1.45), (x + .05, y - .28, 1.47), (x + .1, y - .28, 1.3)], .016, 'rub', 7), cyl((x - .1, y - .28, 1.5), (x - .22, y - .28, 1.62), .009, 'red', 7)]
    return o

def stand(x, y, s=1):
    """Yellow work platform with steps and rails."""
    o = []; h = 1.5
    for a in (-.42, .42):
        for b in (-.45, .45): o += [cyl((x + a, y + b, .16), (x + a, y + b, h + 1.05), .022, 'yellow', 9), *castor((x + a, y + b), .075)]
        o += [cyl((x + a, y - .45, z), (x + a, y + .45, z), .018, 'yellow', 8) for z in (.25, h + .55, h + 1.05)] + [cyl((x + a, y - .45, .25), (x + a, y + .45, h), .014, 'yellow', 7)]
        o.append(bar((x + a, y + .47, h), (x + a, y + 1.45, .12), .10, .10, .02, (0, .6, 1))); o += [cyl((x + a, y + .47, h + .95), (x + a, y + 1.45, 1.05), .018, 'yellow', 8), cyl((x + a, y + 1.45, .12), (x + a, y + 1.45, 1.05), .018, 'yellow', 8)]
    o += [rb((x, y, h), (.9, .95, .04), 'steel', .004), cyl((x - .42, y - .45, h + 1.05), (x + .42, y - .45, h + 1.05), .018, 'yellow', 8), cyl((x - .42, y - .45, h + .55), (x + .42, y - .45, h + .55), .018, 'yellow', 8)]
    for i in range(6): t = (i + .6) / 6.4; o.append(rb((x, y + .47 + .98 * t, h - (h - .12) * t), (.82, .21, .025), 'steel', .003))
    return o

def jack(x, y):
    """Three-legged jack."""
    o = [rod((x, y, .12), (x, y, 2), [(0, 0), (0, .075), (.55, .075), (.56, .09), (.60, .09), (.61, .05), (.61, 0)], 'yellow', 18), rod((x, y, .70), (x, y, 2), [(0, .042), (.22, .042), (.23, .06), (.26, .06), (.27, .03), (.30, 0)], 'chrome', 14)]
    for i in range(3): a = 2 * math.pi * i / 3; p = A(x + .48 * math.cos(a), y + .48 * math.sin(a), 0); t = A(-math.sin(a), math.cos(a), 0); o += [bar((x, y, .62), p + A(0, 0, .09), .05, .05, .05, t), bar((x, y, .15), p + A(0, 0, .09), .04, .04, .04, t), rod(p, p + A(0, 0, 1), [(0, 0), (0, .08), (.02, .08), (.04, .03), (.09, .03), (.09, 0)], 'steel', 12)]
    o += [cyl((x + .08, y, .22), (x + .20, y, .22), .025, 'dark', 10), cyl((x + .18, y, .22), (x + .48, y + .06, .55), .012, 'steel', 7)]; return o

def cone(x, y): return [rb((x, y, .015), (.34, .34, .03), 'dark', .006), rod((x, y, .03), (x, y, 2), [(0, .13), (.16, .097), (.161, .099), (.30, .070), (.301, .068), (.45, .038), (.45, 0)], 'lampS', 18), rod((x, y, .19), (x, y, 2), [(0, .102), (.14, .073), (.14, .06)], 'white', 18)]

def towbar(x, y):
    """Lies on the floor beside the jet."""
    o = [cyl((x, y - 2.2, .24), (x, y + 1.7, .24), .045, 'yellow', 14), cyl((x - .34, y - .2, .17), (x + .34, y - .2, .17), .02, 'steel', 8), bar((x, y - .2, .24), (x, y - .2, .17), .10, .10, .05, (1, 0, 0)), rod((x, y + 1.85, .22), (x, y + 1.85, 1), [(0, .04), (0, .075), (.04, .075), (.04, .04)], 'steel', 16), bar((x, y + 1.68, .24), (x, y + 1.8, .24), .09, .05, .03, (1, 0, 0))]
    for d in (-1, 1): o += tyre((x + d * .36, y - .2, .17), .17, .08); o += [bar((x, y - 2.15, .24), (x + d * .20, y - 2.45, .24), .05, .05, .04, (0, 0, 1)), bar((x + d * .20, y - 2.43, .24), (x + d * .17, y - 2.75, .24), .05, .03, .04, (0, 0, 1)), cyl((x + d * .17, y - 2.72, .24), (x + d * .07, y - 2.72, .24), .018, 'steel', 8)]
    o += [rb((x, y - .9, .24), (.13, .25, .11), 'red', .01)]; return o

def wallbits(x, s, y0):
    """Cabinet, pipes, reel, box and clock on a wall; s: the way the wall looks."""
    w = x; o = [rb((w + s * .13, y0, 1.35), (.26, .9, 1.5), 'grey', .01), *[rb((w + s * .265, y0 + d * .22, 1.35), (.012, .42, 1.42), 'grey', .004) for d in (-1, 1)], rb((w + s * .28, y0 + .05, 1.35), (.02, .02, .14), 'dark', .003), rb((w + s * .274, y0 - .22, 1.75), (.004, .16, .14), 'yellow', 0)]
    o += [hose([(w + s * .03, y0 + d, 2.1), (w + s * .03, y0 + d, 2.5), (w + s * .03, y0 + d + .001, 2.58)], .02, 'steel', 8, 2) for d in (-.3, -.2, -.1, .25)]
    r = (w + s * .14, y0 + 2.2, 1.35); o += [rod((w, r[1], r[2]), (w + s, r[1], r[2]), [(.03, 0), (.03, .30), (.05, .30), (.05, .12), (.19, .12), (.19, .30), (.21, .30), (.21, 0)], 'red', 26), *[rod((w + s * (.075 + .035 * i), r[1], r[2]), (w + s, r[1], r[2]), [(0, .13), (-.013, .2), (0, .262), (.013, .2)], 'rub', 24) for i in range(4)], hose([(w + s * .12, r[1] + .26, 1.35), (w + s * .13, r[1] + .27, .9), (w + s * .15, r[1] + .22, .5), (w + s * .12, r[1] + .1, .42), (w + s * .1, r[1] + .02, .7)], .013, 'rub', 7), cyl((w + s * .1, r[1] + .02, .7), (w + s * .1, r[1] + .02, .86), .016, 'brass', 8)]
    o += [rb((w + s * .07, y0 - 1.1, 1.55), (.14, .36, .42), 'white', .01), rb((w + s * .143, y0 - 1.1, 1.55), (.004, .05, .2), 'green', 0), rb((w + s * .143, y0 - 1.1, 1.55), (.004, .2, .05), 'green', 0)]
    o += [rod((w, y0 + .1, 2.35), (w + s, y0 + .1, 2.35), [(0, .17), (.04, .17), (.045, .155), (.03, .15), (.03, 0)], 'dark', 24), rod((w + s * .0, y0 + .1, 2.35), (w + s, y0 + .1, 2.35), [(.0, 0), (.0, .149), (.033, .149), (.033, 0)], 'paper', 24), bar((w + s * .038, y0 + .1, 2.35), (w + s * .038, y0 + .16, 2.41), .012, .006, .002, (0, 1, 0)), bar((w + s * .038, y0 + .1, 2.35), (w + s * .038, y0 + .07, 2.47), .008, .004, .002, (0, 1, 0))]
    return o

def tug(x, y):
    """Low towing tractor."""
    o = [rb((x, y, .52), (1.55, 3.0, .46), 'yellow', .06), rb((x, y + .95, .86), (1.45, 1.05, .28), 'yellow', .05), rb((x, y - 1.05, .80), (1.45, .85, .14), 'yellow', .03), rb((x, y, .30), (1.35, 2.8, .1), 'dark', .01), rb((x, y + 1.56, .48), (1.5, .14, .30), 'dark', .03), rb((x, y - 1.56, .48), (1.5, .14, .30), 'dark', .03)]
    for a in (-1, 1):
        for b in (-.95, .95): o += tyre((x + a * .68, y + b, .36), .36, .26, 'white')
        o += [rod((x + a * .52, y + 1.49, .86), (x + a * .52, y + 3, .86), [(0, .10), (.03, .10), (.03, .085), (.015, 0)], 'chrome', 16), rb((x + a * .60, y - 1.49, .72), (.14, .03, .07), 'red', .005)]
        o += [rb((x + a * .33, y - .48, .88), (.5, .5, .12), 'dark', .03), rb((x + a * .33, y - .76, 1.14), (.5, .12, .46), 'dark', .035, Matrix.Rotation(.12, 3, 'X'))]
    for i in range(7): o.append(rb((x, y + 1.485, .70 + i * .035), (.72, .012, .014), 'dark', .002))
    o += [cyl((x - .33, y + .42, .9), (x - .33, y + .12, 1.16), .02, 'dark', 9), lathe('sw', [(-.014, .17), (0, .185), (.014, .17), (0, .155)], (x - .33, y + .12, 1.16), (0, .72, -.69), 26, 'dark', close=True), *[bar((x - .33, y + .12, 1.16), (x - .33 + .17 * math.cos(a), y + .12 + .12 * math.sin(a), 1.16 + .12 * math.sin(a)), .02, .02, .01, (0, .7, .7)) for a in (0, 2.1, 4.2)], rb((x, y + .44, 1.02), (1.3, .08, .18), 'dark', .02), rod((x + .5, y + 1.0, 1.0), (x + .5, y + 1.0, 2), [(0, .06), (.04, .06), (.05, .05), (.14, .045), (.16, 0)], 'lampS', 14), rod((x, y - 1.72, .42), (x, y - 1.72, 1), [(0, 0), (0, .05), (.05, .05), (.05, .025), (.22, .025), (.22, .04), (.24, .04), (.24, 0)], 'steel', 10), rb((x, y - 1.66, .44), (.2, .12, .05), 'steel', .01)]
    for a in (-.62, .62): o.append(cyl((x + a, y - .95, .8), (x + a, y - .95, 1.75), .022, 'dark', 8))
    o += [cyl((x - .62, y - .95, 1.75), (x + .62, y - .95, 1.75), .022, 'dark', 8)]
    return o

L, R_ = -11.9, 12.2
bay = [*chest(L, -3.6, 1), *bench(L - .05, -1.2, 1), *wallbits(L - .85 + .05, 1, 3.6), *drums(L + .2, 6.2), *power(R_ - .35, 3.6, -1), *bottle(R_ + .2, -4.6, -1), *bottle(R_ + .2, -5.3, -1), *stand(R_ - .2, -8.3), *jack(L + .1, 8.0), *jack(L + .1, 9.0), *cone(L + .9, 10.6), *cone(L + .9, 7.2), *cone(R_ - .8, 10.4), *towbar(R_ + .05, -.9)]
once = tug(-26 + 12.1 + .0, 9.4)
def bake(name, parts):
    o = join(name, parts); o.name = name; me = o.data; a = me.attributes['kind']; k = np.zeros(len(me.polygons), np.int32); a.data.foreach_get('value', k)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; w = bpy.data.worlds.get('w') or bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = .7
    f = bpy.data.meshes.new('f'); f.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)]); fl = bpy.data.objects.new('f', f); sc.collection.objects.link(fl)
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = col; m = bpy.data.materials.new('shop'); m.use_nodes = True; me.materials.clear(); me.materials.append(m)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; sc.render.bake.target = 'VERTEX_COLORS'; bpy.ops.object.bake(type='AO')
    v = np.zeros(len(me.loops) * 4, np.float32); me.color_attributes['Col'].data.foreach_get('color', v); v = v.reshape(-1, 4); r = np.random.default_rng(2)
    for p in me.polygons:
        n = MATS[k[p.index]]; c = C.get(n) or COL[n]
        for l in p.loop_indices: ao = .35 + .65 * v[l, 0]; v[l] = (*[q * ao for q in c], 1 - METAL.get(n, 0) * .99)
    me.color_attributes['Col'].data.foreach_set('color', v.ravel()); bpy.data.objects.remove(fl); me.attributes.remove(me.attributes['kind']); print(name, sum(len(p.vertices) - 2 for p in me.polygons), 'triangles')
bake('bay', bay); bpy.data.objects['bay'].hide_render = True; bake('once', once)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath='/tmp/shop.glb', export_format='GLB', export_yup=True, export_materials='EXPORT', export_texcoords=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False); print(os.path.getsize('/tmp/shop.glb') // 1024, 'KB')
