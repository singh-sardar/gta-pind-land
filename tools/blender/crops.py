"""Zolle di colture/erba 0,5x0,5 m per InstancedMesh -> public/models/crops.glb
Blender -b --factory-startup -P tools/blender/crops.py
File di semina lungo Z (glTF) = Y (Blender), a x = +-0,125. UV2.x = peso vento, UV2.y = occlusione."""
import math, os, sys, zlib
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from trees import Buf, UP, arch_leaf, ball, curve, dilate, export, flower, foliage_material, grid_faces, leaf, lin, make_object, render_tile, reset, ribbon, stem, unit, write_png


def blade(B, rng, p, d, L, hw, c, c2=None, droop=.5, n=9, nu=3, z=None):
    """Foglia graminacea che sale e ricade; c -> c2 verso la punta."""
    s = np.sign(d[0]) or 1; ax = curve(p, d, L, n, rng, .05, (s * droop * .12, -droop * .16, 0)); t = np.linspace(0, 1, n + 1)
    tn = unit(np.gradient(ax, axis=0)); sd = unit(np.stack([tn[:, 1], -tn[:, 0], np.full(n + 1, rng.normal(0, .5))], 1))
    c = np.asarray(c) * rng.uniform(.8, 1.15); c2 = c if c2 is None else np.asarray(c2)
    ribbon(B, ax, sd, hw * np.minimum(1, .5 + 4 * t) * (1 - t ** 2.2) ** .8 + 2e-4, c + (c2 - c) * t[:, None] ** 2, nu, .35)


def z_(rng, s=.05): return rng.uniform(-s, s)


def t_sprout(B, rng, i, w, h):
    for x in np.linspace(-.045, .045, 6):
        for k in range(rng.integers(2, 4)):
            blade(B, rng, (x + rng.normal(0, .004), -.004, z_(rng)), (rng.normal(0, .35), 1, 0), rng.uniform(.045, .088), .0027, lin((112, 150, 58)), lin((158, 186, 88)), .9)


def t_green(B, rng, i, w, h):
    for x in np.linspace(-.085, .085, 6):
        p = np.array([x + rng.normal(0, .01), -.01, z_(rng)]); H = rng.uniform(.3, .4)
        ax = curve(p, (rng.normal(0, .08), 1, 0), H, 6, rng, .03); stem(B, ax, .0022, .0014, lin((112, 146, 64)))
        for k in range(6):
            j = min(k + 1, 6); s = (-1) ** k
            blade(B, rng, ax[j], (s * rng.uniform(.3, .8), 1, 0), rng.uniform(.17, .27), .0048, lin((78, 126, 46)), lin((124, 166, 66)), rng.uniform(.6, 1.7))


def t_gold(B, rng, i, w, h):
    straw = lin((190, 144, 72)); ear = lin((192, 134, 58)); awn = lin((206, 152, 76))
    for x in np.linspace(-.09, .09, 5):
        p = np.array([x + rng.normal(0, .012), -.01, z_(rng)]); H = rng.uniform(.6, .86)
        ax = curve(p, (-x * .5 + rng.normal(0, .05), 1, 0), H, 10, rng, .018); stem(B, ax, .0021, .0014, straw * rng.uniform(.85, 1.1))
        for k in rng.choice(np.arange(1, 9), 4, replace=False):
            blade(B, rng, ax[k], (rng.choice([-1, 1]) * .5, 1, 0), rng.uniform(.13, .22), .0042, lin((184, 140, 74)), lin((166, 120, 62)), rng.uniform(2, 3.6))
        s = rng.choice([-1, 1]); e = curve(ax[-1], unit(ax[-1] - ax[-2]) + [s * .15, 0, 0], .1, 10, rng, .03, (s * rng.uniform(.05, .16), -rng.uniform(.0, .12), 0)); stem(B, e, .0024, .001, ear * .7)
        c = ear * rng.uniform(.85, 1.15)
        for k in range(20):
            q = k / 19 * 9.5; j = int(q); b = e[j] + (e[j + 1] - e[j]) * (q - j); t = unit(e[j + 1] - e[j]); nn = np.array([t[1], -t[0], 0]); m = (-1) ** k
            d = unit(t + nn * m * .3 + [0, 0, rng.normal(0, .2)])
            leaf(B, rng, b, d, .0155, .0066, "oval", c * 1.4, nv=6, nu=3, bend=0, fold=.6, tilt=.2)
            stem(B, np.array([b + d * .012, b + d * .035 + t * .01, b + d * rng.uniform(.03, .045) + t * .03]), .00075, .0005, awn * rng.uniform(.85, 1.1))


def t_stubble(B, rng, i, w, h):
    if i == 4:  # paglia a terra
        for _ in range(26):
            a = rng.uniform(0, math.pi); d = np.array([math.cos(a), math.sin(a), 0]); L = rng.uniform(.03, .08); c = np.array([rng.uniform(-.05, .05), rng.uniform(.05, h - .05), z_(rng, .01)])
            stem(B, np.array([c - d * L / 2, c, c + d * L / 2]), .0013, .0012, lin((180, 150, 92)) * rng.uniform(.6, 1.))
        return
    for x in np.linspace(-.05, .05, 9):
        L = rng.uniform(.1, .165); ax = curve((x + rng.normal(0, .005), -.005, z_(rng)), (rng.normal(0, .1), 1, 0), L, 4, rng, .02)
        c = lin((210, 178, 108)) * rng.uniform(.75, 1.1); stem(B, ax, .003, .0026, c); stem(B, ax[-1] + np.array([[0, -.003, .001], [0, 0, .001], [0, .001, .001]]), .0021, .0021, lin((240, 222, 170)))
        if rng.random() < .7: blade(B, rng, ax[rng.integers(1, 4)], (rng.choice([-1, 1]) * .8, 1, 0), rng.uniform(.04, .08), .003, c * .85, None, 3)


def t_mustard(B, rng, i, w, h):
    g = lin((110, 142, 72)); lf = lin((84, 122, 58)); Y = lin((244, 190, 10)); Y2 = lin((250, 212, 40))
    def flowers(p, d, n, r):
        for _ in range(n):
            c = p + np.array([rng.normal(0, r), rng.normal(0, r * .8), rng.normal(0, r)]); a0 = rng.uniform(0, 1.57); sq = rng.uniform(.5, 1); col = (Y if rng.random() < .7 else Y2) * rng.uniform(.75, 1.1)
            stem(B, np.array([p - d * .012, (p + c) / 2, c]), .0006, .0006, g)
            for q in range(4):
                a = a0 + q * math.pi / 2; leaf(B, rng, c, (math.cos(a), math.sin(a) * sq, .15), .0098, .0088, "oval", col, nv=5, nu=3, bend=.1, fold=.1, tilt=.12)
    for x0 in (-.07, .06):
        ax = curve((x0 + rng.normal(0, .02), -.01, z_(rng)), (-x0 * .8 + rng.normal(0, .06), 1, 0), rng.uniform(1.0, 1.12), 12, rng, .03); stem(B, ax, .0045, .0016, g)
        flowers(ax[-1] + [0, .01, 0], np.array([0, 1, 0]), 20, .02)
        for k in range(3, 12):
            s = (-1) ** k; d = (s * rng.uniform(.5, .9), 1, 0)
            if k > 5:
                L = (12.6 - k) * .075 * rng.uniform(.8, 1.2) + .05; b = curve(ax[k], d, L, 6, rng, .05, (0, .1, 0)); stem(B, b, .0022, .001, g)
                flowers(b[-1], unit(b[-1] - b[-2]), 15, .018)
                for q in range(5):  # silique
                    m = b[2 + q % 4]; stem(B, np.array([m, m + [(-1) ** q * .012, .012, 0], m + [(-1) ** q * .02, .042, 0]]), .0011, .0006, g * 1.1)
            for q in range(2 if k < 7 else 1):
                leaf(B, rng, ax[k] - [0, .03 * q, 0], (s * (-1) ** q, rng.uniform(.0, .6), rng.normal(0, .3)), (.17 - .009 * k) * rng.uniform(.8, 1.2), .062 - .003 * k, "ovate", lf * 1.3, .2, lin((150, 170, 110)), 13, 7, .35, .2, .6)


def t_grass(dry):
    def fn(B, rng, i, w, h):
        a, b = (lin((190, 164, 104)), lin((206, 180, 120))) if dry else (lin((104, 156, 50)), lin((156, 190, 80)))
        for _ in range(26):
            x = rng.normal(0, .03); c, e = (a, b) if rng.random() < .93 else (lin((176, 158, 96)), lin((198, 172, 112)))
            blade(B, rng, (x, -.006, z_(rng)), (x * 9 + rng.normal(0, .22), 1, 0), rng.uniform(.12, .31), rng.uniform(.0022, .0038), c, e, rng.uniform(.3, 1.6))
        for _ in range(2 + 2 * dry):  # spighette
            ax = curve((rng.normal(0, .03), -.006, .04), (rng.normal(0, .3), 1, 0), rng.uniform(.2, .28), 6, rng, .04); stem(B, ax, .001, .0007, b); c = lin((196, 170, 112))
            for q in range(9): leaf(B, rng, ax[-1] - (ax[-1] - ax[-2]) * q / 7, (rng.choice([-1, 1]) * .5, 1, 0), .012, .004, "oval", c * 1.3, nv=5, nu=3)
    return fn


def t_ganna(B, rng, i, w, h):
    for x in (-.1, .02, .11):
        ax = curve((x + rng.normal(0, .015), -.02, z_(rng)), (rng.normal(0, .06), 1, 0), rng.uniform(1.45, 1.75), 14, rng, .02); k = np.arange(15) % 2
        ribbon(B, ax, [1, 0, 0], .0155 * (1 - .25 * np.linspace(0, 1, 15)), lin((158, 156, 72)) * np.where(k, 1, .72)[:, None], 5, 0)
        for q in range(11):
            j = 4 + q; s = (-1) ** q; blade(B, rng, ax[min(j, 14)], (s * rng.uniform(.25, .55) * (1.2 - q * .07), 1, 0), rng.uniform(.75, 1.1), .019, lin((104, 160, 52)), lin((160, 192, 84)), rng.uniform(1., 2.2), 12, 5)


def t_makki(B, rng, i, w, h):
    ax = curve((0, -.02, 0), (rng.normal(0, .03), 1, 0), 1.72, 14, rng, .015); stem(B, ax, .014, .006, lin((124, 164, 72)))
    for q in range(12):
        s = (-1) ** q; blade(B, rng, ax[1 + q], (s * rng.uniform(.5, .85), 1, 0), rng.uniform(.38, .5) * (1 - abs(q - 5) * .06), .032, lin((86, 144, 46)), lin((132, 176, 66)), rng.uniform(1.6, 2.8), 12, 5)
    for j, s in ((6, 1), (7, -1)) if i % 2 else ((6, -1),):  # pannocchia con barba
        d = unit([s * .38, 1, .25]); b = ax[j]; leaf(B, rng, b, d, .24, .065, "lance", lin((150, 188, 88)) * 1.45, .1, lin((190, 210, 130)), 13, 7, 0, .4, .1)
        leaf(B, rng, b + d * .1 + [0, 0, .012], d, .12, .036, "oval", lin((250, 204, 70)) * 1.4, .25, None, 13, 5, 0, .4, .1)
        for _ in range(9): stem(B, curve(b + d * .22, unit(d + rng.normal(0, .4, 3)), .06, 4, rng, .1, (0, -.3, 0)), .0014, .0008, lin((150, 74, 40)))
    for _ in range(8):  # pennacchio
        a = curve(ax[-1] - [0, rng.uniform(0, .06), 0], (rng.normal(0, .45), 1, rng.normal(0, .3)), rng.uniform(.17, .27), 6, rng, .05); ribbon(B, a, [1, .1, 0], .0028, lin((214, 184, 104)) * rng.uniform(.85, 1.15), 3, 0)


def t_berseem(B, rng, i, w, h):
    g = lin((104, 172, 48)); y = lin((150, 204, 78))
    for _ in range(34):
        x = rng.uniform(-.095, .095); H = rng.uniform(.12, .325); a = curve((x * .8, -.01, z_(rng, .08)), (x * 1.5 + rng.normal(0, .12), 1, 0), H, 5, rng, .06); stem(B, a, .0014, .0009, g)
        for b, k in ((a[-1], 1), (a[3], .85)):
            a0 = rng.uniform(.6, 2.5); c = (y if rng.random() < .3 else g) * 1.35
            for q in range(3): e = a0 + q * 2.1; leaf(B, rng, b, (math.cos(e), math.sin(e) * .75 + .15, .3), .026 * k, .0145, "oval", c, .1, None, 7, 5, .2, .2, .35)
    for _ in range(1 + i % 2): flower(B, rng, (rng.uniform(-.08, .08), rng.uniform(.28, .34), .1), .011, lin((244, 244, 226)) * 1.2, 24, .4, "lance")


def t_gobhi(B, rng, i, w, h):
    if i < 2:  # foglia grande, la geometria la curva
        t = np.linspace(0, 1, 60)[:, None]; hw = (.024 + .078 * np.clip((t[:, 0] - .12) / .3, 0, 1) ** .7) * (1 - np.clip((t[:, 0] - .55) / .45, 0, 1) ** 2.4) ** .6 + .004 * np.sin(t[:, 0] * 60)
        ribbon(B, np.c_[0 * t, t * h * .97, 0 * t], [1, 0, 0], np.maximum(hw, .003), lin([(116, 164, 98), (136, 180, 106)][i]) * (.95 + .05 * np.sin(t * 30)), 25, 0, .3, lin((206, 222, 176)))
        return
    yy, rr = [], []  # infiorescenza vista dall'alto, meta' bassa della tile
    for k in range(170):
        q = math.sqrt((k + .5) / 170); a = k * 2.39996; ball(B, (q * .105 * math.cos(a), .125 + q * .105 * math.sin(a), .05 * (1 - q * q) + .001 * (k % 3)), .0125, lin((240, 232, 200)) * rng.uniform(.8, 1.) * (1 - .22 * q))


def t_aloo(B, rng, i, w, h):
    g = lin((88, 142, 50)); y = lin((136, 178, 76))
    for x0 in (-.07, 0, .07):
        a = curve((x0 * .6, -.01, z_(rng)), (x0 * 6 + rng.normal(0, .15), 1, 0), rng.uniform(.22, .3), 7, rng, .05); stem(B, a, .0035, .002, g)
        for k in range(1, 8):
            s = (-1) ** k; b = curve(a[k], (s * rng.uniform(.5, 1), .75, rng.normal(0, .5)), rng.uniform(.08, .12), 5, rng, .05, (0, -.08, 0)); stem(B, b, .0013, .0008, g); c = (y if k > 5 else g) * 1.4
            leaf(B, rng, b[-1], unit(b[-1] - b[-2]), .055, .036, "ovate", c, .22, y, 11, 7, .25, .2, .4)
            for q in (2, 4):
                for m in (-1, 1): t = unit(b[q] - b[q - 1]); leaf(B, rng, b[q], unit(t * .5 + np.array([t[1], -t[0], 0]) * m), .04, .026, "ovate", c, .2, y, 9, 5, .25, .2, .4)
        if rng.random() < .5:
            for _ in range(4): flower(B, rng, a[-1] + [rng.normal(0, .014), .045 + rng.normal(0, .01), .06], .011, lin((236, 226, 244)) * 1.2, 5, .9); ball(B, a[-1] + [0, .045, .08], .003, lin((250, 200, 40)))


def sun_head(B, rng, c, R, back=False):
    c = np.asarray(c, float)
    for ring, n, L in ((0, 21, 1), (1, 21, .92)):
        for q in range(n): e = (q + .5 * ring) / n * 6.2832; leaf(B, rng, c + np.array([math.cos(e), math.sin(e), 0]) * R * .5 - [0, 0, .004 * ring], (math.cos(e), math.sin(e), .05), R * .5 * L, R * .17, "lance", lin((252, 192, 12)) * 1.4, .1, None, 7, 5, .1, .2, .15)
    if back:
        for q in range(26): e = q * 2.4; f = q / 26; leaf(B, rng, c + [0, 0, .01 + .01 * (1 - f)], (math.cos(e), math.sin(e), .3), R * (.3 + .4 * f), R * .2, "ovate", lin((126, 170, 76)) * 1.4, .1, nv=7, nu=5, tilt=.15)
        ball(B, c + [0, 0, .05], R * .52, lin((126, 166, 80)) * .7); return
    for k in range(240): q = math.sqrt((k + .5) / 240); a = k * 2.39996; ball(B, c + [q * R * .55 * math.cos(a), q * R * .55 * math.sin(a), .012 + .012 * (1 - q)], R * .038, lin((92, 58, 26) if q > .45 else (122, 104, 40)) * rng.uniform(.7, 1.15))


def t_sunflower(B, rng, i, w, h):
    if i == 3: sun_head(B, rng, (0, .2125, 0), .2); sun_head(B, rng, (0, .2125 * 3, 0), .2, True); return
    ax = curve((0, -.02, 0), (rng.normal(0, .02), 1, 0), 1.52, 12, rng, .015); stem(B, ax, .012, .008, lin((126, 162, 74)))
    for k in range(2, 12):
        for s in ((-1) ** k,) if k > 8 else (-1, 1):
            d = unit([s, rng.uniform(.2, .7), rng.normal(0, .3)]); b = ax[k] + d * .05; stem(B, np.array([ax[k], ax[k] + d * .025, b]), .003, .002, lin((126, 162, 74)))
            leaf(B, rng, b, d - np.array([0, .35, 0]), rng.uniform(.13, .165), .13 - .006 * k, "ovate", lin((92, 150, 50)) * 1.4, .22, lin((168, 194, 110)), 21, 9, .3, .15, .45)


def t_genda(B, rng, i, w, h):
    g = lin((78, 134, 44))
    for x0 in (-.075, -.025, .03, .08):
        a = curve((x0 * .5, -.01, z_(rng)), (x0 * 4.5, 1, 0), rng.uniform(.27, .36), 9, rng, .05); stem(B, a, .0028, .0016, g)
        for k in range(1, 9):
            for s in (-1, 1):
                b = curve(a[k], (s, .8, rng.normal(0, .5)), .062, 4, rng, .05)
                for q in range(1, 5):
                    for m in (-1, 1): leaf(B, rng, b[q], (s * .7 + m * .3, m * .8 + .4, .1), .022, .0065, "lance", g * 1.4, 0, None, 5, 3, .2, .2, .4)
    for q in range(6): flower(B, rng, (rng.uniform(-.115, .115), rng.uniform(.27, .405), .1), rng.uniform(.026, .034), lin([(255, 122, 4), (255, 196, 12), (255, 122, 4), (255, 150, 6)][i]) * 1.05, 34, .85)

def t_narma(B, rng, i, w, h):
    """Cotton (narma): a bushy plant, broad leaves, white bolls burst open in the upper half."""
    g = lin((96, 130, 56)); lf = lin((70, 118, 44)); wt = lin((246, 244, 236)); br = lin((122, 88, 52))
    for x0 in (-.06, .06):
        ax = curve((x0 + rng.normal(0, .015), -.01, z_(rng)), (-x0 * .6 + rng.normal(0, .05), 1, 0), rng.uniform(.95, 1.1), 10, rng, .03); stem(B, ax, .005, .002, br * 1.2)
        for k in range(2, 11):
            s = (-1) ** k; b = curve(ax[k], (s * rng.uniform(.6, 1), .6, rng.normal(0, .4)), (11.5 - k) * .028 + .04, 5, rng, .05, (0, -.05, 0)); stem(B, b, .0022, .0012, g)
            for q in (2, 4, 5):
                leaf(B, rng, b[q], unit(b[q] - b[q - 1] + [0, .3, rng.normal(0, .3)]), .06 * rng.uniform(.8, 1.2), .055, "ovate", lf * 1.35, .22, lin((140, 170, 96)), 11, 7, .3, .2, .5)
            if k > 3 and rng.random() < .75:
                c = b[-1] + [0, .012, .05]
                for m in range(4): leaf(B, rng, c - [0, .006, 0], (math.cos(m * 1.57), math.sin(m * 1.57) * .7 - .3, .2), .016, .012, "oval", br, nv=5, nu=3, bend=.2, fold=.2, tilt=.2)
                for m in range(5): a = m * 1.2566; ball(B, c + [math.cos(a) * .011, .008 + math.sin(a) * .009, .006], .0125, wt * rng.uniform(.9, 1.1))


def t_tall(B, rng, i, w, h):
    for _ in range(26):
        x = rng.normal(0, .045); blade(B, rng, (x, -.008, z_(rng)), (x * 5 + rng.normal(0, .16), 1, 0), rng.uniform(.3, .66), rng.uniform(.0035, .006), lin((104, 170, 50)), lin((172, 214, 88)), rng.uniform(.4, 1.9), 10)


def t_reeds(B, rng, i, w, h):
    for _ in range(15):
        x = rng.normal(0, .06); blade(B, rng, (x, -.01, z_(rng)), (x * 2 + rng.normal(0, .12), 1, 0), rng.uniform(1.0, 1.7), rng.uniform(.007, .011), lin((98, 150, 58)), lin((172, 184, 94)), rng.uniform(.1, .6), 12)
    for _ in range(2):
        a = curve((rng.normal(0, .05), -.01, .05), (rng.normal(0, .08), 1, 0), rng.uniform(1.35, 1.5), 8, rng, .02); stem(B, a, .0075, .005, lin((186, 176, 104))); s = rng.choice([-1, 1])
        for q in range(170):  # pennacchio piumoso
            f = rng.random(); b = a[-1] + np.array([s * .03 * f * f, .27 * f, .05]); stem(B, curve(b, (rng.normal(s * .15, .5), 1, 0), .085 * (1.2 - f), 3, rng, .1), .0036, .0018, lin((216, 194, 156)) * rng.uniform(.75, 1.05))


def t_lotus(B, rng, i, w, h):
    if i < 2:  # ninfea vista dall'alto
        a = np.linspace(.16, 2 * math.pi - .16, 90) + math.pi / 2; q = np.linspace(0, 1, 12); R = .235; P = np.stack([q[:, None] * R * np.cos(a), .25 + q[:, None] * R * np.sin(a), 0 * a[None] * q[:, None]], -1); v = np.abs(np.sin((a - math.pi / 2) * 9)) ** 14
        C = lin([(92, 156, 66), (120, 172, 74)][i]) * (1 - .1 * np.cos(q * 6))[:, None, None] * (1 + .35 * v[None, :, None] * (1 - q[:, None, None] * .5)); C[-1] = lin((150, 130, 70)); B.add(P.reshape(-1, 3), grid_faces(12, 90), c=C.reshape(-1, 3)); return
    c = np.array([0, .13, 0]); pk = lin((246, 146, 188))
    if i == 3: stem(B, np.array([[0, -.01, 0], [.01, .1, 0], [0, .2, 0]]), .005, .005, lin((112, 156, 74)))
    c = c + ([0, .07, 0] if i == 3 else 0)
    for ring, n, L, el in ((0, 9, .2, .25), (1, 8, .19, .75), (2, 7, .17, 1.5), (3, 5, .13, 3)):
        for q in range(n): e = (q + ring * .5) / n * 6.283; leaf(B, rng, c, (math.cos(e), el, math.sin(e)), L, .075, "oval", (pk * (1.3 - .1 * ring) + ring * .06), .08, None, 11, 7, -.15, .35, .12)


# funzione, tile (w,h m), px (w,h), n tile, occlusione alla base
CROPS = {
    "wheat_sprout": dict(fn=t_sprout, wh=(.12, .09), px=(128, 96), n=4, dark=.7, cards=30, seg=1, lean=.35, yaw=.6, jx=.012, up=.9),
    "wheat_green": dict(fn=t_green, wh=(.28, .56), px=(256, 512), n=4, dark=.3, cards=40, seg=2, lean=.3, yaw=1.57, jx=.05, up=.75),
    "wheat_gold": dict(fn=t_gold, wh=(.25, 1.0), px=(256, 1024), n=4, boost=1.35, dark=.34, cards=54, seg=2, lean=.2, yaw=1.57, jx=.06, up=.7),
    "wheat_stubble": dict(fn=t_stubble, wh=(.12, .18), px=(128, 192), n=5, dark=.55, cards=25, seg=1, lean=.12, yaw=.7, jx=.012, up=.7),
    "mustard": dict(fn=t_mustard, wh=(.32, 1.28), px=(256, 1024), n=4, dark=.34, cards=36, seg=3, lean=.22, yaw=1.57, jx=.06, up=.7),
    "grass_tuft": dict(fn=t_grass(False), wh=(.2, .3), px=(192, 288), n=4, dark=.45, cards=30, seg=1, lean=.45, yaw=1.57, jx=None, up=.85),
    "grass_dry": dict(fn=t_grass(True), wh=(.2, .3), px=(192, 288), n=4, dark=.5, cards=30, seg=1, lean=.5, yaw=1.57, jx=None, up=.85),
    "ganna_crop": dict(fn=t_ganna, wh=(.5, 2.56), px=(200, 1024), n=4, dark=.32, cards=40, seg=3, lean=.12, plants=10, up=.6),
    "makki": dict(fn=t_makki, wh=(.525, 2.1), px=(256, 1024), n=4, dark=.4, cards=36, seg=3, lean=.08, plants=12, up=.6),
    "berseem": dict(fn=t_berseem, wh=(.25, .36), px=(256, 368), n=4, dark=.35, cards=35, seg=2, lean=.4, yaw=1.57, jx=.08, up=.85),
    "gobhi": dict(fn=t_gobhi, wh=(.25, .5), px=(256, 512), n=3, dark=.75, cards=0, extra="gobhi"),
    "aloo": dict(fn=t_aloo, wh=(.32, .4), px=(256, 320), n=4, dark=.4, cards=35, seg=2, lean=.35, yaw=1.57, jx=.035, up=.8),
    "sunflower": dict(fn=t_sunflower, wh=(.425, 1.7), px=(256, 1024), n=4, dark=.42, cards=18, seg=3, lean=.05, plants=6, tiles=3, up=.6, extra="heads"),
    "narma": dict(fn=t_narma, wh=(.3, 1.2), px=(256, 1024), n=4, dark=.38, cards=36, seg=3, lean=.2, yaw=1.57, jx=.06, up=.7),
    "genda": dict(fn=t_genda, wh=(.3, .45), px=(256, 384), n=4, dark=.4, cards=35, seg=2, lean=.3, yaw=1.57, jx=.05, up=.8),
    "grass_tall": dict(fn=t_tall, wh=(.35, .6), px=(224, 384), n=4, dark=.4, cards=34, seg=1, lean=.35, yaw=1.57, jx=None, up=.8),
    "reeds": dict(fn=t_reeds, wh=(.45, 1.8), px=(256, 1024), n=4, dark=.4, cards=20, seg=3, lean=.2, yaw=1.57, jx=None, up=.65),
    "lotus": dict(fn=t_lotus, wh=(.5, .5), px=(256, 256), n=4, dark=1., cards=0, extra="lotus"),
}


def extra(kind, B, rng, R):
    """Geometria speciale: teste di girasole, cavolfiore, ninfee. R(i) = intervallo u della tile i."""
    def quad(c, a, b, u, v, n, w=0.):
        c, a, b = map(np.asarray, (c, a, b)); B.add(np.array([c - a - b, c + a - b, c + a + b, c - a + b]), [[0, 1, 2, 3]], np.tile(unit(n), (4, 1)), np.array([[u[0], v[0]], [u[1], v[0]], [u[1], v[1]], [u[0], v[1]]]), np.tile([w, 1.], (4, 1)))
    if kind == "heads":
        for i in range(6):
            x, y = PLANTS[i]; n = unit([rng.normal(0, .12), -1, rng.uniform(.15, .4)]); a = unit(np.cross(UP, n)); b = np.cross(n, a); k = .17 * rng.uniform(.9, 1.1); c = np.array([x, y, 1.53 + rng.normal(0, .05)]) + n * .05
            quad(c, a * k, b * k, R(3), (0, .25), n + UP * .5, .8); quad(c - n * .03, a * k, b * k, R(3), (.25, .5), UP - n * .5, .8)
    elif kind == "gobhi":
        for i in range(10):
            a = i * 2.4; h = np.array([math.cos(a), math.sin(a), 0]); f = i / 9; arch_leaf(B, h * .025 + UP * (.02 + .05 * f), h, math.radians(38 + 30 * f + rng.normal(0, 5)), math.radians(60 - 25 * f), .36 * rng.uniform(.88, 1.08), .12, 3, R(i % 2), fold=.35, w=(0, .5), ao=.6)
        th = np.linspace(0, 2 * np.pi, 9); q = np.array([0, .6, 1.])[:, None]; V = np.stack([.115 * q * np.cos(th), .115 * q * np.sin(th), .2 + .055 * np.sqrt(np.clip(1.02 - q ** 2, 0, 1)) + 0 * th], -1); u = R(2)
        uv = np.stack([(u[0] + u[1]) / 2 + (u[1] - u[0]) * .43 * q * np.cos(th), .25 + .215 * q * np.sin(th)], -1); B.add(V.reshape(-1, 3), grid_faces(3, 9), unit(V - [0, 0, .12]).reshape(-1, 3), uv.reshape(-1, 2), np.tile([.05, 1.], (27, 1)))
    else:
        P = []
        for i in range(400):  # dischi con poca sovrapposizione
            r = rng.uniform(.09, .2); p = rng.uniform(-.5 + r * .7, .5 - r * .7, 2)
            if all(np.hypot(*(p - q[:2])) > (r + q[2]) * .86 for q in P): P.append((*p, r))
        for i, (x, y, r) in enumerate(P[:16]): a = rng.uniform(0, 6.28); quad((x, y, .008 + .0015 * i), np.array([math.cos(a), math.sin(a), 0]) * r, np.array([-math.sin(a), math.cos(a), 0]) * r, R(i % 2), (0, 1), UP, .15)
        for i, (x, y) in enumerate([(-.2, .12), (.24, -.22)]):
            k = .1 + .02 * i; t = 3 if i == 1 else 2
            for j in range(3): a = j * math.pi / 3 + i; quad((x, y, k + .01), np.array([math.cos(a), math.sin(a), 0]) * k, UP * k, R(t), (.02, 1), UP, .3)


PLANTS = {}


def build(name, C):
    rng = np.random.default_rng(zlib.crc32(name.encode())); (w, h), (pw, ph), n = C["wh"], C["px"], C["n"]
    A = np.zeros((ph, pw * n, 4), "f")
    for i in range(n):
        B = Buf(); C["fn"](B, rng, i, w, h); y = np.concatenate(B.v)[:, 1] / h; k = np.clip(y / .75, 0, 1) if i < 4 else np.ones(len(y))
        B.c = [np.concatenate(B.c) * (C["dark"] + (1 - C["dark"]) * k * k * (3 - 2 * k))[:, None]]
        t = render_tile(B, w, h, pw, ph, .1 if C.get('extra') in ('gobhi', 'lotus') else .3, False); t[0] = t[:, 0] = t[:, -1] = 0; A[:, i * pw:(i + 1) * pw] = t
    print("ATLAS", name, "copertura", round(float((A[..., 3] > .5).mean()), 2))
    m = foliage_material("crop_" + name, write_png(dilate(A, C.get('boost', 1.7)), "crop_" + name), .9); B = Buf(); N = C["cards"]
    for i in range(N):
        if "plants" in C:  # carte incrociate su ogni pianta
            k = i % C["plants"]
            if i < C["plants"]: PLANTS[k] = ((.125 if k % 2 else -.125) + rng.normal(0, .018), ((k // 2 + .5 + rng.uniform(-.25, .25)) / (C["plants"] // 2) - .5) * .5)
            x, z = PLANTS[k]
        elif C["jx"] is None: x, z = rng.uniform(-.24, .24, 2)
        else:  # due file, passo regolare con jitter: la zolla si ripete senza buchi
            x = (.125 if i % 2 else -.125) + np.clip(rng.normal(0, C["jx"]), -.12, .12); z = ((i // 2 + rng.uniform(.1, .9)) / (N // 2) - .5) * .5
        a = i // C["plants"] * math.pi / (N // C["plants"]) + i % C["plants"] * 1.3 if "plants" in C else math.pi / 2 + rng.uniform(-1, 1) * C["yaw"]; sd = np.array([math.cos(a), math.sin(a), 0]); f = np.array([-sd[1], sd[0], 0]) * rng.choice([-1, 1])
        s = rng.uniform(.88, 1.06); g = C["seg"]; t = np.linspace(0, 1, g + 1); ln = rng.uniform(.3, 1) * C["lean"]
        P = np.array([x, z, 0]) + UP * (t * h * s * math.sqrt(1 - ln * ln * .5))[:, None] + f * (t ** 1.8 * h * s * ln)[:, None]
        V = np.stack([P - sd * w * s / 2, P + sd * w * s / 2], 1); k = (i % C["plants"] + i // C["plants"] if "plants" in C else i) % C.get("tiles", 4); u = np.array([k * pw + 1, (k + 1) * pw - 1]) / (pw * n); u = u[::rng.choice([-1, 1])]
        nr = unit(np.stack([-sd * .35, sd * .35], 0)[None] + UP * C["up"] + f * .3); nr = np.repeat(nr, g + 1, 0)
        B.add(V.reshape(-1, 3), grid_faces(g + 1, 2), nr.reshape(-1, 3), np.stack(np.broadcast_arrays(u[None], t[:, None] * (1 - 1 / ph)), -1).reshape(-1, 2), np.stack(np.broadcast_arrays(t[:, None] ** 1.5, (.45 + .55 * t)[:, None], np.zeros((1, 2)))[:2], -1).reshape(-1, 2))
    if "extra" in C: extra(C["extra"], B, rng, lambda k: ((k * pw + 1) / (pw * n), ((k + 1) * pw - 1) / (pw * n)))
    if name == "wheat_stubble":
        for i in range(5):  # paglia sparsa a terra
            x, z = rng.uniform(-.18, .18, 2); a = rng.uniform(0, 6.28); sd = np.array([math.cos(a), math.sin(a), 0]) * w * .9; f = np.array([-sd[1], sd[0], 0]) * h / w; c = np.array([x, z, .008 + .003 * i])
            B.add(np.array([c - sd / 2 - f / 2, c + sd / 2 - f / 2, c + sd / 2 + f / 2, c - sd / 2 + f / 2]), [[0, 1, 2, 3]], np.tile(UP, (4, 1)), np.array([[4 / 5, 0], [1, 0], [1, 1], [4 / 5, 1]]), np.tile([0, 1.], (4, 1)))
    return make_object(name, [B], [m])


if __name__ == "__main__":
    reset(); export([build(k, v) for k, v in CROPS.items()], "crops")
