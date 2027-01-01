# ---- paint: run by homes.py, with the places (pos, nor, kind, part, ao) under every texel
from atlas import Atlas, srgb
class T_: pass
T = T_(); T.pos, T.part = pos, np.maximum(part, 0) % 97; noise = lambda size, seed, sq=(1, 1, 1): Atlas.noise(T, size, seed, sq); fbm = lambda size, seed, n=4: sum(noise(size / 2 ** i, seed + i) * .5 ** (i + 1) for i in range(n)) / (1 - .5 ** n)
K_ = lambda *w: np.isin(kind, [MATS.index(q) for q in w]); x, y, z = (pos[..., i] for i in range(3)); nx, ny, nz = (nor[..., i] for i in range(3)); along = np.where(np.abs(nx) > np.abs(ny), y, x); low, mid, fine = fbm(2.6, 3), fbm(.6, 13), fbm(.14, 33, 3); base = np.full((N, N, 3), .3); mask = np.zeros((N, N)); rnd = lambda a, b: np.modf(np.abs(np.sin(a * 127.1 + b * 311.7 + part * 17.3) * 43758.5453))[0]; tex_ = 1 / lo
def put(k, c, v=.3): q = K_(k); base[q] = srgb(c) * (1 + v * (mid[q][:, None] - .5))
for a in (('foot', '77736b'), ('glass', '20262a', 0), ('white', 'c9c9c2', .1), ('plank', '6f5a42', .5), ('pipe', 'c9a020', .1), ('tin', '8e9294', .25), ('door', '5d4127', .3), ('gate', '48626a', .2), ('straw', 'a8905a', .8), ('leaf', '57603c', .9), ('cloth', '8a3a34', .5), ('earth', '95826a', .4), ('inside', '55504a'), ('pole', '6b5238', .4), ('coal', '171614'), ('stl', '7d8180'), ('chrome', 'c0c0c0'), ('brick', 'a5846a', .25)): put(*a)
dirt = np.clip(1 - z / .9, 0, 1) ** 1.5; streak = np.clip(noise(.10, 41, (1, 1, 16)) * 1.9 - .95, 0, 1)
q = K_('wall'); base[q] = .46; mask[q] = .5; v = 1 + .12 * (low - .5) + .14 * (mid - .5) + .08 * (fine - .5); patch = fbm(1.1, 71, 3); v = np.where(patch > .655, v * .84, v); base[q] *= v[q][:, None]; fall = q & (fbm(.7, 91, 4) + .25 * dirt > .765); base[fall] = (srgb('9a7a5c') * (.8 + .4 * fine[fall])[:, None]); mask[fall] = 0 # plaster gone, brick and clay show
q = K_('clay'); base[q] = srgb('a68c6c') * (1 + .30 * (low[q] - .5) + .35 * (mid[q] - .5) + .22 * (fine[q] - .5))[:, None]; crack = np.abs(fbm(.5, 55, 3) - .5) < .012; base[q & crack] *= .72
q = K_('brick'); r_ = np.floor(z / .085); b_ = np.floor((along + .13 * (r_ % 2)) / .26); base[q] *= (.72 + .5 * rnd(r_, b_))[q][:, None]; m_ = (np.modf(z / .085)[0] < .16) | (np.modf(np.abs(along + 50 + .13 * (r_ % 2)) / .26)[0] < .05); base[q & m_] = base[q & m_] * .6 + srgb('a79f92') * .4
up = np.where(np.abs(nz) > .05, z / np.maximum(.2, np.sqrt(np.clip(1 - nz ** 2, 0, 1))), z) # metres up the slope
q = K_('slate'); base[q] = .47; mask[q] = 1; row, col = np.floor(up / 1.55), np.floor(along / 1.0 + .5 * 0); tone = .80 + .34 * rnd(row, col); rib = .90 + .16 * np.sin(along / .15 * 2 * math.pi); lap = np.clip(1 - (np.modf(np.abs(up) / 1.55)[0] * 1.55) / .09, 0, 1); moss = np.clip(fbm(.9, 101) * 2.6 - 1.25, 0, 1); base[q] *= (tone * rib * (1 - .45 * lap) * (1 - .42 * moss) * (1 - .3 * streak))[q][:, None]; new = q & (rnd(row + 3, col + 5) > .965); base[new] *= 1.3
q = K_('sheet'); base[q] = .46; mask[q] = 1; c_ = np.modf(np.abs(along + 90) / .60)[0] * .60; seam = np.clip(1 - np.abs(c_ - .03) / max(.02, tex_ * .7), 0, 1); tone = .92 + .14 * rnd(np.floor((along + 90) / .60), np.floor(up / 2.4)); lap = np.clip(1 - (np.modf(np.abs(up) / 2.4)[0] * 2.4) / .05, 0, 1); base[q] *= (tone * (1 - .30 * seam) * (1 - .3 * lap) * (1 - .22 * streak) * (1 + .14 * (low - .5)))[q][:, None]; ru = q & (fbm(.55, 131, 4) + .22 * lap + .1 * streak > .70); k_ = (.5 + .5 * fine[ru])[:, None]; base[ru] = base[ru] * (1 - k_) + srgb('7a4a2c') * k_; mask[ru] *= .4
q = K_('pan'); base[q] = .45; mask[q] = 1; a_, b_ = np.modf(np.abs(up) / .35)[0], np.modf(np.abs(along + 90) / .19)[0]; base[q] *= ((.78 + .34 * a_) * (.90 + .16 * np.sin(b_ * 2 * math.pi)) * (1 + .12 * (low - .5)) * (1 - .14 * streak))[q][:, None]
q = K_('tin'); c_ = np.modf(np.abs(along + 90) / .09)[0]; base[q] *= ((.9 + .16 * np.sin(c_ * 6.283)) * (.8 + .36 * rnd(np.floor((along + 90) / .9), np.floor(up / 1.8))))[q][:, None]; ru = q & (fbm(.5, 151, 4) + .12 * streak > .60); k_ = (.45 + .5 * fine[ru])[:, None]; base[ru] = base[ru] * (1 - k_) + srgb('74482c') * k_
q = K_('plank'); base[q] *= (.75 + .45 * rnd(np.floor((along + 90) / .16), 1.) * (1 - .0))[q][:, None]; base[q & (np.modf(np.abs(along + 90) / .16)[0] < .09)] *= .55
q = K_('gate'); base[q] *= (1 - .25 * streak[q])[:, None]; ru = q & (fbm(.4, 171, 4) + .2 * dirt > .68); base[ru] = srgb('70452b') * (.7 + .5 * fine[ru])[:, None]
q = K_('glass'); cu = rnd(np.floor(along / .68), np.floor(z / 2.6)); base[q] = (A(.030, .036, .042) * (1 + 1.2 * np.clip((z[q] - 1.1), 0, 1))[:, None]); w_ = q & (cu > .5); base[w_] = np.where((cu[w_] > .78)[:, None], srgb('8d8472'), srgb('7f8a86')) * (.55 + .25 * np.sin(along[w_] * 48))[:, None]
q = K_('leaf'); base[q] *= (.35 + .8 * rnd(np.floor(x / .25), np.floor(y / .25)) + .3 * mid)[q][:, None]
q = K_('earth'); base[q] *= (1 + .5 * (fine[q] - .5))[:, None]
# wet and mud from below, rain from above, and the shade under eaves and in corners
v = ~K_('glass') & (np.abs(nz) < .6); k_ = np.clip(dirt * (.35 + .9 * mid), 0, .8) * v; base = base * (1 - k_)[..., None] + srgb('7d6c56') * .9 * k_[..., None]; mask *= 1 - .85 * k_; base *= (1 - .22 * streak * v * (1 - dirt))[..., None]; base *= (.38 + .62 * ao ** 1.2)[..., None]
ok = kind >= 0; idx = distance_transform_edt(~ok, return_distances=False, return_indices=True); base = base[idx[0], idx[1]]; mask = mask[idx[0], idx[1]]; enc = lambda a: np.where((a := np.clip(a, 0, 1)) <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055); im = Image.fromarray((np.dstack([enc(base), np.clip(mask, 0, 1)]) * 255 + .5).astype(np.uint8)[::-1]); OUT = os.path.join(HERE, '../public/land')
for z_, t in ((N, ''), (N // 2, '-s')): f = f'{OUT}/homes-color{t}.webp'; (im if z_ == N else Image.merge('RGBA', [b.resize((z_, z_), 3) for b in im.split()])).save(f, quality=82, method=5, exact=True); print(f[-22:], os.path.getsize(f) // 1024, 'KB')
# ---- the light bodies, in the game's axes (x, up, towards the front); first what is always drawn, then what only from near
out = []
for i, s in enumerate(TYPES):
    P, Q, U, I, n0 = [], [], [], [], 0
    def face(p, uv, n):
        b = len(P); P.extend([[round(float(v[0]), 3), round(float(v[2]), 3), round(float(-v[1]), 3)] for v in p]); Q.extend([[round(float(n[0]), 3), round(float(n[2]), 3), round(float(-n[1]), 3)]] * len(p)); U.extend([[round(float(a), 5), round(float(c), 5)] for a, c in uv]); I.extend(k for j in range(1, len(p) - 1) for k in (b, b + j, b + j + 1))
    for near in (False, True):
        for j, c in enumerate(s.cards):
            if c['near'] != near: continue
            a, b, w, h = AT[i, j]; n = np.cross(c['u'], c['v']); n /= np.linalg.norm(n); face([c['o'] + c['u'] * q[0] + c['v'] * q[1] for q in c['poly']], [((a + q[0] * w) / N, (b + q[1] * h) / N) for q in c['poly']], n)
        if near:
            for c, d, m in s.boxes:
                k = solid_.index(m); u0, u1, v0, v1 = (3 + k * 14) / N, (13 + k * 14) / N, 2 / N, 10 / N; c, d = A(*c), A(*d) / 2
                for ax_ in range(3):
                    for g in (-1, 1):
                        if ax_ == 2 and g < 0: continue
                        n = np.zeros(3); n[ax_] = g; e, f = np.zeros(3), np.zeros(3); e[(ax_ + 1) % 3] = d[(ax_ + 1) % 3]; f = np.cross(n, e); f = f / np.linalg.norm(f) * abs(d @ np.abs(f / np.linalg.norm(f))); o = c + n * d; face([o - e - f, o + e - f, o + e + f, o - e + f], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], n)
        else: n0 = len(I)
    out.append(dict(name=s.name, dim=s.dim, far=n0, p=[v for a in P for v in a], n=[v for a in Q for v in a], u=[v for a in U for v in a], i=I)); print(s.name, n0 // 3, len(I) // 3, 'triangles')
json.dump(out, open(f'{OUT}/homes.json', 'w'), separators=(',', ':')); print(os.path.getsize(f'{OUT}/homes.json') // 1024, 'KB')
