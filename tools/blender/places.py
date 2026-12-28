"""Luoghi da esplorare -> public/models/places.glb. Stesso uso di buildings.py."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from buildings import *
import props as P

YEL, ROSE, SKY = "tex_painted_plaster_wall__yellow", "tex_painted_plaster_wall__rose", "tex_painted_plaster_wall__sky"
MATS.update({YEL: (1, .78, .30), ROSE: (1, .52, .46), SKY: (.50, .78, 1), "tex_brown_mud_dry": (1, 1, 1), "tex_raked_dirt": (1, .92, .8), "tex_farm_soil": (1, 1, 1)})
SOIL = "tex_raked_dirt"

def sign(b, mat, x0, x1, z0, z1, y, frame=(.16, .30, .22)):
    b.quad(mat, (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), uv=(0, 0, 1, 1))
    with b.col(frame):
        for a in ((x0 - .05, x1 + .05, z0 - .05, z0), (x0 - .05, x1 + .05, z1, z1 + .05), (x0 - .05, x0, z0, z1), (x1, x1 + .05, z0, z1)): b.box("paint", a[0], a[1], y - .03, y + .05, a[2], a[3], .006, 4)

def tinroof(b, x0, x1, ya, za, yb, zb, w=1.05):
    """Lamiere sovrapposte dalla gronda (ya,za) al colmo (yb,zb)."""
    n = round((x1 - x0) / w); d = (x1 - x0) / n
    for i in range(n):
        x = x0 + i * d; e = .008 * (i % 2); q = [(x - .02, ya, za + e), (x + d + .03, ya, za + e), (x + d + .03, yb, zb + e), (x - .02, yb, zb + e)]; b.quad(TIN, *(q if yb > ya else [q[1], q[0], q[3], q[2]]), 1, 2)

def heap(b, mat, x, y, r, h, n=18, tint=(1, 1, 1), sy=1):
    k = b.rng.random() * 50; R = [[(x + r * a * cos(t) * f, y + r * a * sin(t) * f * sy, h * z) for j in range(n) for t in [2 * pi * j / n] for f in [1 + .28 * noise.noise((cos(t) * 1.4 + k, sin(t) * 1.4, a))]] for a, z in ((1, -.01), (.80, .28), (.52, .66), (.24, .93), (.001, 1))]
    f0 = len(b.f)
    with b.col(tint): b.loft(R, mat, False, False)
    b.uv[f0:] = [[(b.v[i].x, b.v[i].y) for i in q] for q in b.f[f0:]]

def pchair(b, c):
    """Sedia di plastica stampata."""
    with b.col(c):
        b.box("paint", -.22, .22, -.22, .20, .41, .44, 0)
        for x in (-1, 1):
            for y in (-.19, .18): b.tube("paint", [(x * .24, y * 1.15, 0), (x * .19, y, .42)], [.016, .024], 4)
            b.tube("paint", [(x * .22, -.19, .43), (x * .25, -.18, .62), (x * .25, .15, .64), (x * .21, .24, .78)], .016, 4)
        R = [[(-.21, .19 + .12 * v0, .43 + .42 * v0), (0, .23 + .12 * v0, .43 + .45 * v0), (.21, .19 + .12 * v0, .43 + .42 * v0)] for v0 in (0, .3, 1)]
        for a, c2 in ((0, 1), (1, 0)): b.add([p for r in R for p in r], [q if a == 0 else q[::-1] for q in ((0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 7, 6), (4, 5, 8, 7))], "paint")

def tubelight(b, x, y, z, L=1.1):
    with b.col((.85, .85, .82)): b.box("paint", x - L / 2, x + L / 2, y - .025, y + .025, z, z + .04, .004, 9)
    b.tube("lamp_glow", [(x - L / 2 + .03, y, z - .02), (x + L / 2 - .03, y, z - .02)], .014, 7)


def khuh():
    b = B(101)
    b.lathe(BRICKR, [(3.3, 0), (3.28, .16)], 36); b.lathe(FLOOR, [(3.28, .16), (3.26, .18), (2.0, .20)], 36)
    b.lathe(BRICKR, [(2.02, .18), (1.98, .85)], 30); b.lathe(CON, [(1.98, .85), (2.02, .87), (2.02, .95), (1.98, .97), (1.55, .97), (1.52, .94)], 30); b.lathe(BRICKR, [(1.52, .94), (1.5, .02)], 30)
    b.lathe("water_dark", [(1.5, .03), (.001, .031)], 24)
    for i in range(10):
        with b.at(2.0 * cos(i * pi / 5), 2.0 * sin(i * pi / 5), .2, i * pi / 5 + pi / 2): b.drip(0, .66, .7, .6, -.03); b.damp(-.6, .6, 0, .4, -.035)
    # due pilastri con l'asse della ruota (lungo X)
    zc = 1.95
    for s in (-1, 1):
        b.box(BRICKR, s * 2.0 - .27, s * 2.0 + .27, -.3, .3, .1, zc - .16, .02); b.box(CON, s * 2.0 - .3, s * 2.0 + .3, -.33, .33, zc - .16, zc - .09, .015)
        with b.col(OLDWOOD): [b.box("wood", s * 2.0 - .16, s * 2.0 + .16, y - .06, y + .06, zc - .1, zc + .14, .015) for y in (-.16, .16)]
    w = B(102); r = 1.0
    with w.at(0, 0, zc), w.col((.50, .36, .24)):
        w.tube("wood", [(-2.15, 0, 0), (2.95, 0, 0)], .085, 10)
        for x in (-.28, .28):
            w.tube("wood", [(x, r * cos(a), r * sin(a)) for a in [2 * pi * i / 24 for i in range(25)]], .045, 6, False)
            for i in range(4): a = i * pi / 4; w.tube("wood", [(x, r * cos(a), r * sin(a)), (x, -r * cos(a), -r * sin(a))], .034, 6)
        for i in range(16): a = 2 * pi * i / 16; w.tube("wood", [(-.40, r * cos(a), r * sin(a)), (.40, r * cos(a), r * sin(a))], .024, 5)
        for x in (2.62,):   # ruota dentata esterna
            w.tube("wood", [(x, .62 * cos(a), .62 * sin(a)) for a in [2 * pi * i / 20 for i in range(21)]], .06, 6, False)
            for i in range(3): a = i * pi / 3; w.tube("wood", [(x, .62 * cos(a), .62 * sin(a)), (x, -.62 * cos(a), -.62 * sin(a))], .035, 6)
            for i in range(20): a = 2 * pi * i / 20; w.tube("wood", [(x, .60 * cos(a), .60 * sin(a)), (x, .76 * cos(a), .76 * sin(a))], .022, 5)
    def tind(k, x, y, z, a):   # vasetto della catena
        with k.at(x, y, z, 0, a), k.col((.52, .24, .13)): k.lathe("matte", [(.001, -.13), (.05, -.12), (.082, -.05), (.075, .02), (.045, .06), (.06, .10), (.035, .06), (.001, .05)], 8)
    for i in range(12): a = 2 * pi * i / 12; tind(w, 0, 1.09 * cos(a), zc + 1.09 * sin(a), a)
    b.shard("halt_wheel", w, V((0, 0, zc)))
    for s in (-1, 1):   # catena che scende nel pozzo
        for x in (-.12, .12): b.tube("jute", [(x, s * 1.06, zc), (x, s * 1.05, 1.0), (x, s * 1.03, .05)], .014, 5, False)
        for z in (.35, .75, 1.15, 1.55): tind(b, 0, s * 1.10, z, 0 if s > 0 else pi)
    # albero verticale con ruota orizzontale e stanga per i buoi
    with b.col((.46, .33, .22)):
        X = 3.42; zz = 1.95; b.tube("wood", [(X, 0, 0), (X, 0, 2.75)], .09, 10); b.tube("wood", [(X + .72 * cos(a), .72 * sin(a), zz - .75) for a in [2 * pi * i / 24 for i in range(25)]], .06, 6, False)
        for i in range(3): a = i * pi / 3; b.tube("wood", [(X + .72 * cos(a), .72 * sin(a), zz - .75), (X - .72 * cos(a), -.72 * sin(a), zz - .75)], .035, 6)
        for i in range(22): a = 2 * pi * i / 22; b.tube("wood", [(X + .72 * cos(a), .72 * sin(a), zz - .75), (X + .72 * cos(a), .72 * sin(a), zz - .56)], .022, 5)
        b.tube("wood", [(X, 0, 1.0), (X + 1.4, -1.2, .95), (X + 2.6, -2.3, .85)], [.07, .06, .045], 8); b.tube("wood", [(X + 2.2, -2.75, .87), (X + 2.95, -1.85, .87)], .04, 7)
    # doccia di legno e vaschetta
    with b.col(OLDWOOD): b.box("wood", -.16, .16, -2.35, -.75, 1.05, 1.08, .008); [b.box("wood", s * .16 - .02, s * .16 + .02, -2.35, -.75, 1.05, 1.22, .006) for s in (-1, 1)]
    with b.at(0, -3.1, 0): b.room(-.95, .95, -.75, .75, 0, .75, .2, {}, BRICKR, ALGAE, .02); b.floor(ALGAE, -.8, .8, -.6, .6, .15); b.floor("water_dark", -.76, .76, -.56, .56, .58); b.damp(-.95, .95, 0, .5, -.78)
    b.coll(-2.0, 2.0, -2.0, 2.0, .97); b.coll(-.95, .95, -3.85, -2.35, .75); b.coll(3.3, 3.54, -.12, .12, 2.7); [b.coll(3.42 + t - .3, 3.42 + t + .3, -t * .88 - .3, -t * .88 + .3, 1.0) for t in (.7, 1.3, 1.9, 2.5)]; return b

def akhara():
    b = B(103); n = 16; q = 4.0
    vs = [(-q + 2 * q * i / n, -q + 2 * q * j / n, .12 + .035 * noise.noise((i * .9, j * .9, 1)) + .02 * noise.noise((i * 2.1, j * 2.1, 5))) for j in range(n + 1) for i in range(n + 1)]
    b.add(vs, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], SOIL)
    for k, (a, c) in b.sides(-q - .25, q + .25, -q - .25, q + .25).items():
        with b.frame(a, c): L = 2 * q + .5; b.box(BRICKR, 0, L, 0, .25, 0, .28, .015); b.box(YEL if k in "fb" else ROSE, -.01, L + .01, -.02, .27, .28, .34, .015); b.damp(0, L, 0, .28, -.012)
    for sx in (-1, 1):
        for sy in (-1, 1): b.box(BRICKR, sx * 4.12 - .2, sx * 4.12 + .2, sy * 4.12 - .2, sy * 4.12 + .2, 0, .62, .02); b.lathe("whitewash", [(.2, .62), (.21, .66), (.12, .74), (.13, .82), (.001, .92)], 12, sx * 4.12, sy * 4.12)
    # tettoia sul retro con piattaforma
    b.box(BRICKR, -4.2, 4.2, 4.55, 6.6, 0, .3, .015); b.box(CON, -4.25, 4.25, 4.5, 6.65, .3, .36, .015); b.floor(CON, -4.2, 4.2, 4.55, 6.6, .363)
    with b.col((.12, .30, .42)):
        for x in (-4, -1.35, 1.35, 4):
            for y, h in ((4.75, 2.7), (6.45, 3.15)): b.tube("paint", [(x, y, .36), (x, y, h)], .04, 8); b.coll(x - .06, x + .06, y - .06, y + .06, 3)
            b.tube("paint", [(x, 4.3, 2.6), (x, 6.75, 3.24)], .03, 6)
        for t in (.05, .5, .95): b.tube("paint", [(-4.2, 4.3 + 2.45 * t, 2.62 + .64 * t), (4.2, 4.3 + 2.45 * t, 2.62 + .64 * t)], .025, 6)
    tinroof(b, -4.4, 4.4, 4.2, 2.63, 6.85, 3.31)
    # mugdar (clave), gada, pietre, manubri di pietra
    with b.col(OLDWOOD): b.box("wood", -2.6, -.4, 6.3, 6.36, 1.0, 1.08, .006, 9); [b.box("wood", x, x + .06, 6.3, 6.36, .36, 1.08, .006, 9) for x in (-2.6, -.46)]
    for i in range(6):
        x = -2.35 + i * .34; k = .85 + .12 * (i % 3)
        with b.at(x, 6.12, .36, 0, radians(-10)), b.col((.50 - .05 * (i % 2), .32, .18)): b.lathe("wood", [(.001, 0), (.10 * k, .01), (.115 * k, .10), (.105 * k, .34 * k), (.055, .60 * k), (.028, .68 * k), (.024, .90 * k), (.034, .93 * k), (.001, .96 * k)], 14)
    for x in (.4, .95):
        with b.at(x, 5.9, .36, 0, radians(-8)), b.col((.5, .36, .22)): b.lathe("matte", [(.001, 0), (.13, .03), (.18, .13), (.17, .24), (.09, .33), (.02, .35)], 14); b.tube("wood", [(0, 0, .3), (0, 0, 1.35)], .02, 7)
    for x, y in ((2.0, 5.6), (2.7, 5.9), (3.3, 5.5)):   # naal: anello di pietra con maniglia
        with b.at(x, y, .52, .4 * x, pi / 2), b.col((.42, .40, .38)): b.lathe("matte", [(.06, -.09), (.17, -.09), (.19, 0), (.17, .09), (.06, .09), (.06, -.09)], 16); b.tube("wood", [(-.06, 0, 0), (.06, 0, 0)], .016, 6)
    with b.at(-4.9, 0, 0, pi / 2):
        with b.col((.12, .30, .42)): b.box("wood", -.9, .9, -.18, .18, .42, .47, .01); [b.box("wood", x, x + .07, -.15, .15, 0, .42, .006) for x in (-.8, .73)]
    b.coll(-5.1, -4.7, -.9, .9, .47)
    with b.at(3.6, 6.1, .36): b.absorb(P.matka())
    L = q + .25; b.coll(-L, L, -L, -q, .34); b.coll(-L, L, q, L, .34); b.coll(-L, -q, -L, L, .34); b.coll(q, L, -L, L, .34); b.coll(-4.25, 4.25, 4.5, 6.65, .36); return b

def dhaba():
    b = B(104); b.box(CON, -5.5, 5.5, -4.5, 4, 0, .10, .02); b.floor(CON, -5.5, 5.5, -4.5, 4, .103)
    of = [(.4, 5.4, .95, 2.3), (6.2, 8.2, 0, 2.3)]; H = 2.9
    b.room(-4.3, 4.3, .6, 3.8, .1, H, .2, dict(f=of, l=[(1.0, 2.0, 1.2, 2.0)]), SKY, "tex_painted_plaster_wall__cream"); S = b.sides(-4.3, 4.3, .6, 3.8)
    with b.frame(*S["f"], .1):
        b.box(ROSE, 0, 6.2, -.03, 0, 0, .55, .008, 3); b.box("whitewash", 0, 6.2, -.035, 0, .55, .60, .006, 4); b.box("tile", .3, 5.5, -.35, .25, .88, .95, .012, 2); b.box("tile", .4, 5.4, -.3, -.02, 0, .88, .01, 2)
        for x, c in ((.8, .16), (1.35, .19), (1.95, .21)):   # pentoloni
            with b.col((.45, .45, .46) if x != 1.35 else (.7, .5, .25)): b.lathe("steel", [(c * .8, .95), (c, 1.02), (c * .95, 1.22), (c * 1.04, 1.24), (c * 1.04, 1.25), (c * .9, 1.23), (.001, 1.2)], 12, x, -.05)
            with b.col([(.55, .28, .06), (.42, .10, .04), (.25, .30, .08)][int(x * 1.5) % 3]): b.lathe("paint", [(c * .92, 1.205), (.001, 1.215)], 14, x, -.05)
        for i in range(5):
            with b.col([(.85, .3, .1), (.9, .75, .2), (.6, .2, .1), (.3, .5, .2), (.85, .8, .7)][i]): b.lathe("paint", [(.065, .95), (.07, 1.14), (.05, 1.18), (.05, 1.2), (.001, 1.2)], 7, 3.0 + i * .19, -.12)
        for i in range(3): b.lathe("steel", [(.08, .95 + i * .012), (.13, .965 + i * .012), (.001, .955 + i * .012)], 12, 4.4 + i * .02, -.08)
        with b.col(IRON):
            b.lathe("metal", [(.001, 1.0), (.26, .995), (.30, 1.03), (.26, 1.005), (.001, 1.01)], 18, 4.95, -.05)
        for x in (.2, 5.8, 8.4): b.drip(x, H, .4, 1.4)
        tubelight(b, 2.2, -.1, 2.42); tubelight(b, 7.2, -.1, 2.5)
        with b.col(WOOD):
            for z in (1.3, 1.75): b.box("wood", .3, 5.4, 2.75, 3.0, z, z + .03, .005, 3)
    for i in range(18):
        x = -3.9 + i * .27; z = 1.43 + .45 * (i % 2); c = [(.7, .1, .08), (.1, .35, .6), (.85, .6, .1), (.15, .45, .2)][i % 4]; h = b.rng.uniform(.14, .3)
        with b.col(c): b.box("paint", x, x + .13, 3.42, 3.54, z, z + h, 0)
    with b.frame(*S["l"], .1): window(b, (1.0, 2.0, 1.2, 2.0), chajja=.3); b.damp(0, 3.2)
    b.box(CON, -4.5, 4.5, .3, 4.0, .1 + H, .22 + H, .02)
    for k in "rb":
        with b.frame(*S[k], .1): b.damp(0, 3.2 if k == "r" else 8.6); b.drip(1.5, H, 1, 1.6)
    with b.frame(*S["r"], .1): b.box(ROSE, 0, 3.2, -.02, 0, 0, .55, .008, 4)
    # tettoia su tubi
    with b.col((.20, .34, .28)):
        for x in (-5.2, -1.75, 1.75, 5.2): b.tube("paint", [(x, -4.2, .1), (x, -4.2, 2.62)], .045, 8); b.tube("paint", [(x, -4.4, 2.58), (x, .65, 3.0)], .032, 6); b.coll(x - .07, x + .07, -4.27, -4.13, 2.6)
        for y, z in ((-4.3, 2.62), (-2, 2.82), (.3, 3.0)): b.tube("paint", [(-5.4, y, z), (5.4, y, z)], .028, 6)
    tinroof(b, -5.5, 5.5, -4.5, 2.64, .75, 3.06)
    sign(b, "dhaba_face", -3.2, 3.2, 2.75, 3.65, -4.42, (.55, .08, .05))
    with b.col(IRON): [b.tube("metal", [(x, -4.36, 2.6), (x, -4.36, 3.65), (x, -3.5, 2.75)], .018, 5) for x in (-2.8, 2.8)]
    for x in (-3.6, 0, 3.6): tubelight(b, x, -3.0, 2.62)
    # tandoor in muratura
    with b.at(4.65, -.55, .1):
        b.box(DUNG, -.55, .55, -.5, .5, 0, .8, .06, .5); b.lathe(DUNG, [(.34, .8), (.34, .88), (.29, .9), (.26, .86), (.30, .5)], 18)
        with b.col((.08, .06, .05)): b.lathe("matte", [(.29, .6), (.001, .6)], 14)
        b.lathe("gur_hot", [(.20, .605), (.001, .612)], 12)
        with b.col(IRON): b.tube("metal", [(.45, -.55, 0), (.30, -.42, 1.3)], .008, 5); b.tube("metal", [(.52, -.52, 0), (.42, -.40, 1.25)], .008, 5)
    b.coll(4.1, 5.2, -1.05, -.05, .9)
    # arredi: manji, tavoli, sedie
    for x, y, a in ((-3.9, -1.9, .06), (-3.9, -3.45, -.04)):
        with b.at(x, y, .1, a): b.absorb(P.manji())
        b.coll(x - .95, x + .95, y - .5, y + .5, .5)
    with b.col((.50, .36, .22)): b.box("wood", -4.3, -3.5, -2.88, -2.46, .62, .65, .006); [b.box("wood", x, x + .04, y, y + .04, .1, .62, 0) for x in (-4.27, -3.57) for y in (-2.85, -2.53)]
    for x in (-.6, 2.3):
        with b.at(x, -2.6, .1):
            with b.col((.80, .78, .70)): b.box("paint", -.6, .6, -.38, .38, .71, .74, .01); [b.tube("paint", [(s * .5, t * .3, 0), (s * .5, t * .3, .72)], .018, 5) for s in (-1, 1) for t in (-1, 1)]
            for i, (cx, cy, a) in enumerate(((-.3, -.68, pi), (.32, -.7, pi + .2), (-.28, .68, .1))):
                with b.at(cx, cy, 0, a): pchair(b, (.62, .08, .06) if x < 0 else (.10, .22, .50))
            b.lathe("steel", [(.028, .74), (.036, .84), (.034, .84), (.001, .76)], 8, -.2, .1); b.lathe("steel", [(.06, .74), (.11, .755), (.001, .75)], 12, .15, -.08)
        b.coll(x - .62, x + .62, -3.0, -2.2, .75)
    with b.at(-5.0, .1, .1): b.absorb(P.matka())
    b.coll(-4.3, 1.5, .25, .85, 1.05); b.coll(-4.3, -3.9, .6, .8, 3); b.coll(1.1, 1.9, .6, .8, 3); b.coll(3.9, 4.3, .6, .8, 3); b.coll(-4.3, -4.1, .6, 3.8, 3); b.coll(4.1, 4.3, .6, 3.8, 3); b.coll(-4.3, 4.3, 3.6, 3.8, 3); return b

def bus_stop():
    b = B(105); b.box(CON, -3, 3, -1.7, 1.5, 0, .15, .02); b.floor(CON, -3, 3, -1.7, 1.5, .153)
    b.room(-2.8, 2.8, -.9, 1.3, .15, 2.45, .2, dict(f=[(.01, 5.59, 0, 2.449)], l=[(.9, 1.6, 1.0, 1.7)], r=[(.6, 1.3, 1.0, 1.7)]), YEL, YEL)
    for p, q in (((2.6, 1.1), (-2.6, 1.1)),):
        with b.at(-2.6, 1.1, .15, 0): b.box(ROSE, 0, 5.2, -.02, .02, 0, .75, .008, 3); b.box("whitewash", 0, 5.2, -.028, .02, .75, .80, .006, 4); b.damp(0, 5.2, 0, .5, -.035); [b.drip(x, 2.45, .8, .9, -.01) for x in (.8, 3.9)]
    for x in (-2.7, 2.7): b.box("whitewash", x - .13, x + .13, -1.5, -1.24, .15, 2.62, .02); b.coll(x - .13, x + .13, -1.5, -1.24, 2.6)
    b.box(CON, -3.15, 3.15, -1.75, 1.5, 2.6, 2.76, .025); b.box(ROSE, -3.0, 3.0, -1.72, -1.6, 2.76, 3.36, .02, 2); sign(b, "bus_face", -2.5, 2.5, 2.82, 3.28, -1.735)
    for x in (-2.6, 0, 2.6): b.drip(x, 2.76, .7, .16, -1.765)
    b.box(CON, -2.4, 2.4, .62, 1.1, .56, .64, .02); [b.box(BRICKR, x - .12, x + .12, .68, 1.08, .15, .56, .012) for x in (-2.1, 0, 2.1)]
    with b.col((.62, .60, .5)):   # manifesti strappati, senza testo
        for x, z, a, c in ((-1.6, 1.3, .04, (.75, .72, .6)), (-.9, 1.25, -.05, (.15, .35, .55)), (1.4, 1.35, .03, (.7, .25, .12))):
            with b.at(x, 1.068, .15 + z, 0, 0, a), b.col(c): b.quad("matte", (-.22, 0, -.3), (.22, 0, -.3), (.20, 0, .3), (-.21, 0, .28))
    for k in "lr":
        with b.frame(*b.sides(-2.8, 2.8, -.9, 1.3)[k], .15): b.box(ROSE, 0, 2.2, -.02, 0, 0, .75, .008, 4); b.damp(0, 2.2, 0, .5, -.03)
    with b.frame((2.8, 1.3), (-2.8, 1.3), .15): b.damp(0, 5.6); b.drip(2, 2.45, 1.2, 1.5); b.skin(PLA, 5.6, 0, 2.45, (), damage=.8, seed=9)
    b.coll(-2.8, 2.8, 1.1, 1.3, 2.6); b.coll(-2.8, -2.6, -.9, 1.3, 2.6); b.coll(2.6, 2.8, -.9, 1.3, 2.6); b.coll(-2.4, 2.4, .62, 1.1, .64); b.coll(-3, 3, -1.7, 1.5, .15); return b

def school():
    b = B(106); b.seg = 2; PZ = .3; x0, x1, y0, y1 = -10, 10, -1.2, 4.5; H = 3.4
    b.box(BRICKR, x0, x1, -3.6, y1, 0, PZ - .05, .015); b.box(CON, x0 - .03, x1 + .03, -3.63, y1 + .03, PZ - .05, PZ, .012); b.floor(CON, x0, x1, -3.6, y0, PZ + .003)
    of = [o for i in range(3) for u in [i * 6.67] for o in ((u + .7, u + 2.1, .9, 2.2), (u + 2.75, u + 3.85, 0, 2.2), (u + 4.5, u + 5.9, .9, 2.2))]; ob = [(u + 1.2, u + 2.6, .9, 2.2) for u in (1.5, 8.2, 14.9)]
    b.room(x0, x1, y0, y1, PZ, H, .25, dict(f=of, b=ob), YEL); S = b.sides(x0, x1, y0, y1)
    with b.frame(*S["f"], PZ):
        xs = [0] + [v for i in range(3) for v in (i * 6.67 + 2.75, i * 6.67 + 3.85)] + [20]
        for a, c in zip(xs[::2], xs[1::2]): b.box(ROSE, a, c, -.02, 0, 0, .82, .006, 4); b.box("whitewash", a, c, -.026, 0, .82, .87, .005, 9)
        for i, o in enumerate(of): (door if i % 3 == 1 else window)(b, o, **(dict(col=(.10, .30, .42), style="iron") if i % 3 == 1 else dict(col=(.10, .30, .42), chajja=0)))
        for i in range(3):   # lavagnette-targa sopra le porte, vuote
            with b.col((.05, .12, .08)): b.box("matte", i * 6.67 + 2.95, i * 6.67 + 3.65, -.03, 0, 2.38, 2.66, .006)
        for i in range(2): tubelight(b, 6.67 * (i + 1), -.9, 3.0)
    for k, L in (("l", 5.7), ("r", 5.7), ("b", 20)):
        with b.frame(*S[k], PZ):
            b.box(ROSE, 0, L, -.02, 0, 0, .82, .006, 4); b.damp(0, L, 0, .6, -.03); [b.drip(x, H, .9, 1.3) for x in range(1, int(L), 3)]
            if k == "b": [window(b, o, col=(.10, .30, .42), chajja=.35) for o in ob]
            else: downpipe(b, 4.8, H)
    zt = PZ + H; n = 7
    for i in range(n):
        x = x0 + .22 + i * (20 - .44) / (n - 1); b.box(ROSE, x - .19, x + .19, -3.55, -3.17, PZ, PZ + .8, .015); b.box(YEL, x - .15, x + .15, -3.51, -3.21, PZ + .8, zt - .35, .015); b.box("whitewash", x - .2, x + .2, -3.56, -3.16, zt - .45, zt - .35, .012); b.coll(x - .19, x + .19, -3.55, -3.17, 3.5)
        if i == 3: b.cols[-1]["w"] = .38
    b.box("whitewash", x0, x1, -3.52, -3.2, zt - .35, zt, .015, 5); b.box(CON, x0 - .3, x1 + .3, -4.0, y1 + .3, zt, zt + .14, .02, 5); b.room(x0, x1, -3.6, y1, zt + .14, .55, .13, {}, YEL); coping(b, x0, x1, -3.6, y1, zt + .69, .13, "whitewash"); b.floor(CON, x0, x1, -3.6, y1, zt + .15, 3)
    b.box(ROSE, -4.2, 4.2, -3.75, -3.5, zt + .14, zt + 1.35, .02, 5); sign(b, "school_face", -3.8, 3.8, zt + .30, zt + 1.2, -3.77)
    for i in range(2): b.box(CON, -1.2, 1.2, -3.63 - .3 * (2 - i), -3.55, i * .1, .1 + i * .1, .012)
    with b.at(6.8, -6.2, 0):   # pennone (senza bandiera: si alza nelle ricorrenze)
        for i, r2 in enumerate((.8, .55, .32)): b.lathe("whitewash" if i % 2 == 0 else ROSE, [(r2, i * .18), (r2, i * .18 + .15), (r2 - .03, i * .18 + .18), (.001, i * .18 + .18)], 20)
        with b.col((.8, .8, .8)): b.tube("metal", [(0, 0, .5), (0, 0, 7.0)], [.04, .028], 8); b.lathe("gold", [(.03, 7), (.07, 7.06), (.001, 7.13)], 10)
        b.tube("jute", [(.05, 0, 1.1), (.05, 0, 6.95)], .006, 4, False)
    b.coll(6, 7.6, -7, -5.4, .54); b.coll(x0, x1, y0, y1, 4); b.coll(x0, x1, -3.6, y0, PZ); b.coll(-1.2, 1.2, -4.23, -3.9, .1); b.coll(-1.2, 1.2, -3.93, -3.6, .2)
    # panca e campana
    with b.at(-7, -1.6, PZ), b.col((.45, .32, .20)): b.box("wood", -.9, .9, -.15, .15, .4, .44, .006); [b.box("wood", x, x + .05, -.13, .13, 0, .4, 0) for x in (-.8, .75)]
    with b.at(3.1, -3.0, zt - .9): b.tube("gold", [(0, -.012, 0), (0, .012, 0)], .16, 18); b.tube("jute", [(0, 0, .15), (0, 0, .55)], .006, 4, False)
    return b

def bhatta():
    b = B(107); b.seg = 3; n = 44; A, C, H = 13, 7, 2.3
    oval = lambda a, k=0: ((A - k) * (1 if cos(a) > 0 else -1) * abs(cos(a))**.75, (C - k) * (1 if sin(a) > 0 else -1) * abs(sin(a))**.75)
    R = [[(*oval(2 * pi * j / n, k), z + (.10 * noise.noise((j * .7, z, 1)) if z > .1 else 0)) for j in range(n)] for z, k in ((0, 0), (.7, .15), (1.5, .32), (H, .5))]; b.loft(R, BRICKR, False, False)
    R2 = [[(*oval(2 * pi * j / n, k), z + .12 * noise.noise((j * .5, k, 3))) for j in range(n)] for z, k in ((H, .5), (H + .15, .9), (H + .18, 3.0), (H + .15, 4.6))]; k0 = len(b.f); b.loft(R2, "tex_brown_mud_dry", False, False); b.uv[k0:] = [[(b.v[i].x, b.v[i].y) for i in q] for q in b.f[k0:]]
    top = R2[-1]; b.add([(0, 0, H + .16)] + top, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], "tex_brown_mud_dry")
    for j in range(n):   # bocche ad arco (wicket)
        if j % 4 == 1:
            a = 2 * pi * (j + .5) / n; p, q = V((*oval(2 * pi * j / n), 0)), V((*oval(2 * pi * (j + 1) / n), 0)); m = (p + q) / 2; d = (q - p).normalized()
            with b.at(m.x, m.y, 0, math.atan2(d.y, d.x), radians(-9)):
                pa = [(-.55, 0)] + arch_pts(1.1, 1.0, 1.6, n=8) + [(.55, 0)]
                with b.col((.035, .03, .028)): b.add([(x, -.03, z) for x, z in pa], [tuple(range(len(pa)))[::-1]], "matte")
                big = [(x * 1.28, z * 1.12) for x, z in pa]; m2 = len(pa); b.add([(x, -.07, z) for x, z in pa + big], [(i, i + 1, m2 + i + 1, m2 + i) for i in range(m2 - 1)], BRICK)
                if j % 8 == 1: b.box(BRICKR, -.5, .5, -.12, .0, 0, .55 + .3 * (j % 3), .01)
    # ciminiera rastremata
    Z = [0, 2.2, 6, 10, 14, 18, 22, 25.2]; rr = lambda z: 1.75 - .95 * z / 25.2; b.lathe(BRICK, [(rr(z) if z else 1.8, z) for z in Z], 26)
    b.box(BRICKR, -2.1, 2.1, -2.1, 2.1, 2.2, 3.6, .06)
    for z in (9.0, 17.0, 24.2): b.lathe(CON, [(rr(z) + .005, z), (rr(z) + .07, z + .03), (rr(z) + .07, z + .22), (rr(z) + .005, z + .25)], 26)
    b.lathe(BRICK, [(rr(25.2), 25.2), (rr(25) + .12, 25.4), (rr(25) + .12, 25.8), (.70, 25.95), (.60, 25.95), (.58, 25)], 26)
    with b.col((.03, .03, .03)): b.lathe("matte", [(.6, 25.2), (.001, 25.2)], 14)
    for i in range(10):
        a = 2 * pi * i / 10
        with b.at(rr(24) * cos(a), rr(24) * sin(a), 0, a + pi / 2): b.drip(0, 24.2, .5, 5 + 3 * sin(i * 5), -.10)
    with b.col(RUST):
        for z in range(4, 25): r2 = rr(z) + .12; b.tube("metal", [(-.2, -r2 + .15, z), (-.2, -r2 - .03, z), (.2, -r2 - .03, z), (.2, -r2 + .15, z)], .014, 4, False)
    with b.col(IRON):   # coperchi dei fori di carico
        for i in range(26):
            a = 2 * pi * i / 26; x, y = oval(a, 2.2 if i % 2 else 3.4); b.lathe("metal", [(.17, H + .12), (.17, H + .28), (.05, H + .31), (.001, H + .33)], 9, x, y)
    # rampa per salire
    with b.at(-A - 2.6, 0, 0): vs = [(0, -1.1, -.01), (0, 1.1, -.01), (3.6, 1.1, H + .15), (3.6, -1.1, H + .15), (3.9, 1.5, -.01), (3.9, -1.5, -.01)]; b.add(vs, [(3, 2, 1, 0), (1, 2, 4), (0, 5, 3)], "tex_brown_mud_dry")
    # cataste: mattoni crudi (grigi) e cotti (rossi)
    def stack(x, y, L, W, h, raw, rz=0):
        with b.at(x, y, 0, rz):
            if raw:
                with b.col((.44, .36, .28)):
                    for k in range(int(h / .23)):   # file di mattoni in piedi con vuoti
                        for i in range(int(L / .55)):
                            for s in (0, 1): b.box("matte", -L / 2 + i * .55 + .03 * (k % 2), -L / 2 + i * .55 + .40 + .03 * (k % 2), -W / 2 + s * W * .55, -W / 2 + s * W * .55 + W * .45, k * .235, k * .235 + .225, 0)
            else:
                b.box(BRICK, -L / 2, L / 2, -W / 2, W / 2, 0, h, .008)
                for i in range(int(L * W * 3)):
                    k = b.rng.uniform(.7, 1.2); s = b.rng.uniform
                    with b.col((.60 * k, .24 * k, .12 * k)), b.at(s(-L / 2 + .15, L / 2 - .15), s(-W / 2 + .1, W / 2 - .1), h, s(-.2, .2) + (pi / 2 if i % 2 else 0)): b.box("matte", -.115, .115, -.055, .055, 0, .072, 0)
        r2 = abs(cos(rz)) > .7; b.coll(x - (L if r2 else W) / 2, x + (L if r2 else W) / 2, y - (W if r2 else L) / 2, y + (W if r2 else L) / 2, h)
    for i in range(3): stack(-9 + i * 4.6, -10.2, 3.6, .55, .94, True); stack(-9 + i * 4.6, -11.8, 3.6, .55, .94, True)
    for i in range(3): stack(6.5 + i * 2.7, -10.6, 2.2, 1.5, 1.5 - .25 * i, False)
    stack(12.6, -8.6, 1.6, 1.1, .75, False)
    for i in range(18):
        with b.at(b.rng.uniform(5, 14), b.rng.uniform(-9.6, -8.0), 0, b.rng.uniform(0, 3)), b.col((.55, .22, .11)): b.box("matte", -.115, .115, -.055, .055, 0, .072, 0)
    heap(b, "matte", 4.4, -8.8, 1.2, .75, tint=(.07, .066, .062)); heap(b, "straw", -13.5, -9.2, 1.7, 1.1, tint=(.7, .55, .4))
    b.empties = dict(smoke_tip=V((0, 0, 26.0)))
    b.coll(-9.5, 9.5, -7, 7, H + .15); b.coll(-12.2, -9.5, -4.5, 4.5, H + .15); b.coll(9.5, 12.2, -4.5, 4.5, H + .15); b.coll(-2.1, 2.1, -2.1, 2.1, 26); return b

def canal_bridge():
    """Ponte lungo X; piano a 0.15, fianchi e pila scendono a -3."""
    b = B(108); X, Y, D = 4.5, 2.5, -3.0
    b.floor(CON, -X, X, -Y + .3, Y - .3, .15, 1.1)
    for s in (-1, 1):
        with (b.at(-X, -Y, 0, 0) if s < 0 else b.at(X, Y, 0, pi)):
            L = 2 * X
            for x0, x1 in ((0, .55), (4.15, 4.85), (L - .55, L)): b.quad(BRICKR, (x0, 0, D), (x1, 0, D), (x1, 0, .15), (x0, 0, .15), 1, 4)
            for xc in (2.35, 6.65): arch(b, BRICKR, xc, 3.6, -1.7, .15, .5, arch_pts(3.6, -1.7, -.55, n=16), .22, False, tmat=BRICK); 
            for x0 in (.55, 4.15): b.quad(BRICKR, (x0, 0, D), (x0, 5, D), (x0, 5, -1.7), (x0, 0, -1.7), 3, 1) if x0 == .55 and s < 0 else None
            b.box(CON, -.02, L + .02, -.07, .05, .02, .15, .015)
            b.box(BRICKR, 0, L, 0, .3, .1, .95, .015); b.box(CON, -.04, L + .04, -.05, .35, .95, 1.05, .02)
            for x in (0, 2.9, 5.7, L - .4): b.box(BRICKR, x, x + .4, -.06, .36, .1, 1.12, .015); b.box("whitewash", x - .03, x + .43, -.09, .39, 1.12, 1.2, .015)
            for i in range(6): b.drip(.8 + i * 1.5, .02, .8, 1.2, -.02)
            b.damp(0, .55, D, 1.4, -.02); b.damp(4.15, 4.85, D, 1.4, -.02); [b.drip(x, .95, .6, .7, -.012) for x in (1.5, 4.6, 7.4)]
    for x0, x1 in ((-X, -X + .55), (-.35, .35), (X - .55, X)): b.box(BRICKR, x0 + .001, x1 - .001, -Y + .01, Y - .01, D, -1.68 if x0 == -.35 else .1, .01)
    for xc in (-2.15, 2.15):   # intradosso
        p = arch_pts(3.6, -1.7, -.55, n=12); b.add([(xc + x, y, z) for y in (-Y + .4, Y - .4) for x, z in p], [(len(p) + i, len(p) + i + 1, i + 1, i) for i in range(len(p) - 1)], BRICKR)
    for s in (-1, 1):   # rostro della pila
        b.loft([[(-.33, s * Y, z), (0, s * (Y + .55), z), (.33, s * Y, z)][::1 if s > 0 else 1][::-1 if s > 0 else 1] for z in (D, -1.75)], CON, False, True)
    for s in (-1, 1): b.quad("grime", (-X, s * (Y - .32) - .3, .154), (X, s * (Y - .32) - .3, .154), (X, s * (Y - .32) + .3, .154), (-X, s * (Y - .32) + .3, .154), 4, 1, uv=(.52, .01, .98, .5))
    b.coll(-X, X, -Y - .06, -Y + .36, 1.2); b.coll(-X, X, Y - .36, Y + .06, 1.2); return b

def canal_gate():
    b = B(109); D = -.9
    k, f = len(b.v), len(b.f)
    with b.at(-1.4, -.15): b.wallf(2.8, 2.0, .3, [(.95, 1.85, 0, 1.0)], CON, CON)
    b.v[k:] = [p + V((0, 0, D)) for p in b.v[k:]]; b.bevel(k, f, .02)
    for s in (-1, 1): b.box(CON, s * .56 - .09, s * .56 + .09, -.32, -.12, D, 1.75, .015); b.box(BRICKR, min(s * .5, s * .72), max(s * .5, s * .72), -1.7, -.15, D, .35, .015); b.box(CON, min(s * .47, s * .75), max(s * .47, s * .75), -1.73, -.12, .35, .42, .015); b.box(BRICKR, min(s * .5, s * .72), max(s * .5, s * .72), .15, 1.5, D, .25, .015); b.box(CON, min(s * .47, s * .75), max(s * .47, s * .75), .12, 1.53, .25, .32, .015)
    b.floor(ALGAE, -.5, .5, -1.7, 1.5, D + .05); b.box(CON, -.72, .72, -.36, -.08, 1.68, 1.86, .02)
    with b.col((.12, .26, .36)): b.box("paint", -.47, .47, -.24, -.20, D + .55, .75, .006); [b.box("paint", -.47, .47, -.27, -.2, z, z + .05, .004) for z in (-.33, 0, .35, .69)]; b.box("paint", -.04, .04, -.28, -.2, D + .55, .75, .004)
    with b.col(IRON): b.tube("metal", [(0, -.22, .7), (0, -.22, 2.35)], .022, 8); b.lathe("metal", [(.05, 1.86), (.09, 1.88), (.09, 1.98), (.05, 2.02)], 12, 0, -.22)
    with b.col((.62, .08, .05)):
        b.tube("paint", [(.26 * cos(a), -.22 + .26 * sin(a), 2.05) for a in [2 * pi * i / 20 for i in range(21)]], .016, 6, False); [b.tube("paint", [(.26 * cos(a), -.22 + .26 * sin(a), 2.05), (-.26 * cos(a), -.22 - .26 * sin(a), 2.05)], .011, 5) for a in (0, pi / 3, 2 * pi / 3)]
    with b.at(0, -.15, D): b.damp(-1.4, -.6, 0, 1.3, -.02); b.damp(.75, 1.4, 0, 1.3, -.02); b.drip(-1, 2.0, .6, 1, -.02); b.drip(1.05, 2.0, .6, 1.2, -.02)
    b.coll(-1.4, 1.4, -.36, .15, 1.1); [b.coll(s * .61 - .13, s * .61 + .13, -1.7, 1.5, .42) for s in (-1, 1)]; return b

def gur_kulhari():
    b = B(110); b.floor("tex_brown_mud_dry", -5.5, 5.5, -4, 4, .02, 1.5)
    # tettoia
    with b.col(OLDWOOD):
        for x in (-5, -1.7, 1.7, 5):
            for y, h in ((-3.4, 2.75), (0.2, 3.85), (3.6, 2.75)): b.tube("wood", [(x, y, 0), (x + .04, y, h * .5), (x, y, h)], [.085, .078, .07], 8); b.coll(x - .1, x + .1, y - .1, y + .1, 2.7)
            b.tube("wood", [(x, -3.9, 2.62), (x, .2, 3.88), (x, 4.1, 2.62)], .055, 7)
        for y, z in ((-3.8, 2.68), (-1.8, 3.30), (.2, 3.92), (2.2, 3.30), (4.0, 2.68)): b.tube("wood", [(-5.4, y, z), (5.4, y, z)], .04, 6)
    tinroof(b, -5.6, 5.6, -4.1, 2.64, .2, 3.98); tinroof(b, -5.6, 5.6, 4.3, 2.64, .2, 3.98)
    # forno a trincea con tre pentole e camino in testa
    b.box(DUNG, -3.6, 3.3, .7, 2.5, 0, .75, .08, .7); b.box(BRICKR, 3.3, 4.6, 1.0, 2.2, 0, 1.3, .03)
    b.lathe(BRICK, [(.52, 1.3), (.42, 3.0), (.36, 5.6)], 18, 3.95, 1.6); b.lathe(CON, [(.36, 5.6), (.42, 5.65), (.42, 5.85), (.28, 5.9), (.26, 5.4)], 18, 3.95, 1.6)
    with b.col((.03, .03, .03)): b.lathe("matte", [(.28, 5.5), (.001, 5.5)], 12, 3.95, 1.6)
    for i, (x, r) in enumerate(((-2.5, .72), (-.55, .78), (1.5, .82))):
        with b.col((.20, .19, .18)): b.lathe("metal", [(r * .98, .74), (r * 1.06, .92), (r * 1.10, .93), (r * 1.10, .95), (r * 1.02, .94), (r * .92, .80)], 26, x, 1.6); [b.tube("metal", [(x + s * r * 1.08, 1.5, .92), (x + s * (r * 1.08 + .10), 1.55, .97), (x + s * (r * 1.08 + .10), 1.65, .97), (x + s * r * 1.08, 1.7, .92)], .013, 5) for s in (-1, 1)]
        R = [[(x + r * k * cos(a), 1.6 + r * k * sin(a), .865 + (.022 * noise.noise((k * 9 * cos(a), k * 9 * sin(a), i)) if .1 < k < .95 else 0)) for a in [2 * pi * j / 20 for j in range(20)]] for k in (.97, .75, .5, .25, .001)]; b.loft(R, "gur_hot", False, False)
        for j in range(16):   # bolle e schiuma
            a, d = b.rng.uniform(0, 2 * pi), r * b.rng.uniform(.1, .88)
            with b.col((.92, .66, .32) if j % 3 else (.75, .40, .12)): b.lathe("paint", [(.045, .865), (.036, .885), (.001, .90)], 7, x + d * cos(a), 1.6 + d * sin(a))
    with b.at(-3.6, 1.6, 0, -pi / 2):   # bocca del forno
        pa = [(-.4, .05)] + arch_pts(.8, .35, .62, n=8) + [(.4, .05)]
        with b.col((.04, .03, .03)): b.add([(x, -.012, z) for x, z in pa], [tuple(range(len(pa)))[::-1]], "matte")
        b.add([(x * .7, -.02, .05 + z * .45) for x, z in pa], [tuple(range(len(pa)))[::-1]], "gur_hot")
    for x, y in ((-1.5, .55), (.6, .55)):
        with b.col((.45, .32, .2)): b.tube("wood", [(x, y, .02), (x + .5, y + .5, 1.15)], .018, 6); b.lathe("metal", [(.12, 1.1), (.14, 1.18), (.12, 1.12), (.001, 1.1)], 12, x + .55, y + .55)
    b.coll(-3.7, 3.3, .7, 2.5, .95); b.coll(3.3, 4.6, 1.0, 2.2, 5)
    # pressa per la canna
    with b.at(-3.3, -1.7, .02):
        b.box(CON, -.75, .75, -.55, .55, 0, .3, .03)
        with b.col((.10, .28, .20)): [b.box("paint", x - .06, x + .06, -.38, .38, .3, 1.35, .02) for x in (-.5, .5)]; b.box("paint", -.56, .56, -.38, .38, 1.3, 1.4, .02)
        with b.col((.55, .56, .57)): [b.tube("metal", [(-.45, y, z), (.45, y, z)], .15, 14) for y, z in ((-.17, .70), (.17, .70), (0, 1.0))]
        with b.col((.55, .07, .05)): b.tube("paint", [(.72, .48 * cos(a), .95 + .48 * sin(a)) for a in [2 * pi * i / 26 for i in range(27)]], .045, 6, False); [b.tube("paint", [(.72, .48 * cos(a), .95 + .48 * sin(a)), (.72, -.48 * cos(a), .95 - .48 * sin(a))], .028, 6) for a in (0, pi / 3, 2 * pi / 3)]; b.tube("paint", [(.45, 0, .95), (.82, 0, .95)], .06, 10)
        with b.col((.6, .6, .6)): b.box("metal", -.42, .42, -.75, -.35, .72, .74, 0); b.box("metal", -.35, .35, -.1, .1, .42, .45, .004); b.tube("metal", [(0, .1, .44), (0, .65, .3)], .03, 7)
        with b.col((.05, .22, .5)): b.lathe("paint", [(.20, 0), (.22, .02), (.22, .38), (.23, .40), (.21, .40), (.20, .36), (.001, .34)], 16, 0, .85)
        for i in range(9):   # canne in ingresso
            with b.col((.45, .50, .16) if i % 2 else (.42, .28, .20)): x = -.35 + i * .085; b.tube("matte", [(x, -.1, .87), (x + .03, -1.0, .80), (x + b.rng.uniform(-.1, .1), -2.0, .55 + .1 * (i % 3))], .017, 5)
    b.coll(-4.1, -2.4, -2.3, -.6, 1.4)
    for i in range(34):   # catasta di canne
        z = .05 + .06 * (i // 9); x = -.7 + (i % 9) * .11 + .05 * (i // 9 % 2)
        with b.col([(.48, .54, .18), (.42, .28, .20), (.55, .52, .22)][i % 3]): b.tube("matte", [(x, -3.3 + b.rng.uniform(-.1, .1), z), (x + b.rng.uniform(-.06, .06), -.9 + b.rng.uniform(-.15, .15), z + .02)], .022, 5)
    b.coll(-.85, .5, -3.3, -.8, .35)
    heap(b, "straw", 7.4, -1.2, 1.9, 1.5, tint=(1, .92, .75)); heap(b, "straw", 7.0, 2.2, 1.5, 1.0, tint=(.95, .85, .68)); heap(b, "straw", -6.6, 1.5, 1.2, .7, tint=(1, .95, .8)); b.coll(6.2, 8.8, -2.4, 0, 1); b.coll(6.0, 8.1, 1.2, 3.3, .7)
    # tavolo di raffreddamento e panetti di gur
    with b.col((.5, .36, .22)): b.box("wood", 2.0, 4.4, -2.6, -1.5, .60, .64, .008); [b.box("wood", x, x + .07, y, y + .07, 0, .6, 0) for x in (2.05, 4.28) for y in (-2.55, -1.62)]; [b.box("wood", *a, .64, .72, .005) for a in ((2.0, 4.4, -2.6, -2.56), (2.0, 4.4, -1.54, -1.5), (2.0, 2.04, -2.56, -1.54), (4.36, 4.4, -2.56, -1.54))]
    for i in range(10):
        for j in range(4):
            if (i * 3 + j) % 11 == 5: continue
            with b.col((.72, .42 + .05 * ((i + j) % 3), .13)), b.at(2.18 + i * .225, -2.42 + j * .24, .64, b.rng.uniform(-.3, .3)): b.lathe("matte", [(.085, 0), (.095, .02), (.075, .055), (.001, .065)], 8)
    b.coll(2.0, 4.4, -2.6, -1.5, .75); b.empties = dict(smoke_tip_gur=V((3.95, 1.6, 5.95))); return b

def machan():
    b = B(111); h = 2.6; q = 1.15
    with b.col((.50, .38, .26)):
        for sx in (-1, 1):
            for sy in (-1, 1): b.tube("wood", [(sx * (q + .22), sy * (q + .22), 0), (sx * (q + .08), sy * (q + .06), 1.4), (sx * q, sy * q, h), (sx * (q - .05), sy * (q - .05), 4.35)], [.075, .068, .062, .05], 8); b.coll(sx * (q + .15) - .12, sx * (q + .15) + .12, sy * (q + .15) - .12, sy * (q + .15) + .12, 2.4)
        for s in (-1, 1):
            b.tube("wood", [(-q - .25, s * q, h - .13), (q + .25, s * q, h - .13)], .055, 7); b.tube("wood", [(-q - .15, s * (q + .15), .35), (q + .1, s * (q + .04), h - .3)], .032, 6); b.tube("wood", [(s * (q + .15), -q - .15, .35), (s * (q + .04), q + .1, h - .3)], .032, 6)
            b.tube("wood", [(s * q, -q, h + .75), (s * q, q, h + .75)], .03, 6); b.tube("wood", [(s * q, -q, h + .4), (s * q, q, h + .4)], .022, 6); b.tube("wood", [(-q - .3, s * (q - .05), 4.3), (q + .3, s * (q - .05), 4.3)], .04, 6)
        b.tube("wood", [(-q, q, h + .75), (q, q, h + .75)], .03, 6); b.tube("wood", [(-q, q, h + .4), (q, q, h + .4)], .022, 6)
        for s in (-1, 1): b.tube("wood", [(s * .75 + (0 if s < 0 else -.02), -q, h + .75), (s * q, -q, h + .75)], .03, 6)
        for i in range(17): y = -q - .12 + i * (2 * q + .24) / 16; b.tube("wood", [(-q - .2 + b.rng.uniform(-.06, .06), y, h - .045), (q + .2 + b.rng.uniform(-.06, .06), y, h - .045)], .044, 6)
        for s in (-1, 1): b.tube("wood", [(s * .24, -q - .95, 0), (s * .22, -q - .13, h + .55)], .034, 7)   # scala
        for i in range(9): t = (i + .7) / 9.6; b.tube("wood", [(-.27, -q - .95 + .82 * t * h / (h + .55) * 1.21, t * h), (.27, -q - .95 + .82 * t * h / (h + .55) * 1.21, t * h)], .022, 6)
    b.quad("straw", (-q - .1, -q - .1, h + .006), (q + .1, -q - .1, h + .006), (q + .1, q + .1, h + .006), (-q - .1, q + .1, h + .006), 5, 5)
    n = 30   # tetto di paglia con frangia
    for k, (z0, r0, z1, r1) in enumerate(((4.15, 1.95, 4.72, 1.25), (4.58, 1.42, 5.15, .70), (5.0, .86, 5.6, .06))):
        m = 48 - k * 12; ring = lambda r, z, j2: [(r * k2 * cos(a), r * k2 * sin(a), z + j2 * (1 if j % 2 else -1) * b.rng.uniform(.3, 1.5)) for j in range(m) for a in [2 * pi * j / m] for k2 in [min(1.18, 1 / max(abs(cos(a)), abs(sin(a)))**.5)]]
        with b.col((1, .93, .78)): b.loft([ring(r0, z0, .05), ring((r0 + r1) / 2, (z0 + z1) / 2 + .05, 0), ring(r1, z1, 0)], "straw", False, False, True); b.loft([ring(r0 * .97, z0 + .03, 0), ring(r1, z1 - .06, 0)][::-1], "straw", False, False, True)
    for sx in (-1, 1):
        for sy in (-1, 1): b.tube("jute", [(sx * q + .085 * cos(a), sy * q + .085 * sin(a), h - .13 + .05 * sin(a * 2)) for a in [i * pi / 4 for i in range(9)]], .014, 5, False)
    with b.at(.7, .75, h + .01): b.absorb(P.matka())
    b.coll(-.3, .3, -q - 1.0, -q - .2, 2.4); return b

def dairy_shed():
    b = B(112); b.seg = 3; X, Y = 9, 4; F = .1; ez, rz = 3.4, 4.7
    b.box(CON, -X, X, -Y, Y, 0, F, .015); b.floor(CON, -X, X, -Y, Y, F + .003, 2)
    xs = [-X + .2 + i * (2 * X - .4) / 6 for i in range(7)]
    for x in xs:
        for s in (-1, 1):
            b.box(CON, x - .13, x + .13, s * 3.85 - .13, s * 3.85 + .13, F, ez, .015); b.coll(x - .15, x + .15, s * 3.85 - .15, s * 3.85 + .15, 3.4)
            with b.col((.22, .36, .48)): b.tube("paint", [(x, s * 4.35, ez - .02), (x, s * .45, rz - .02)], .045, 6); b.tube("paint", [(x, s * 1.3, ez), (x, s * 1.9, rz - (rz - ez) * 1.45 / 3.9)], .025, 5); b.tube("paint", [(x, s * .45, rz - .02), (x, s * .45, rz + .3)], .03, 5)
        with b.col((.22, .36, .48)): b.tube("paint", [(x, -3.85, ez), (x, 3.85, ez)], .04, 6); b.tube("paint", [(x, -.95, rz + .24), (x, 0, rz + .5), (x, .95, rz + .24)], .03, 5)
    for s in (-1, 1):
        tinroof(b, -X - .4, X + .4, s * 4.55, ez - .02, s * .45, rz + .02, 1.8); tinroof(b, -X - .4, X + .4, s * 1.0, rz + .27, 0, rz + .56, 1.8)
        with b.col((.5, .51, .52)):
            for t in (.03, .35, .67, .98): b.tube("metal", [(-X - .3, s * (4.4 - 3.95 * t), ez + 1.3 * t), (X + .3, s * (4.4 - 3.95 * t), ez + 1.3 * t)], .025, 4)
        # muretto laterale, corridoio di alimentazione con autocatture
        with b.frame((-X, -4) if s < 0 else (X, 4), (X, -4) if s < 0 else (-X, 4)): b.box(BRICKR, 0, 2 * X, .06, .24, 0, .95, .012); b.box("tex_painted_plaster_wall__white", 0, 2 * X, .05, .07, .1, .92, .004, 6); b.box(CON, -.02, 2 * X + .02, .03, .27, .95, 1.02, .012); b.damp(0, 2 * X, 0, .6, .03)
        b.coll(-X, X, s * 3.75, s * 3.95, 1.02)
        b.box(CON, -X + .6, X - .6, s * 1.42 - .08, s * 1.42 + .08, F, .55, .02); b.box("tile", -X + .6, X - .6, min(s * .85, s * 1.34), max(s * .85, s * 1.34), F, F + .05, .008)
        with b.col((.62, .64, .66)):
            for z in (.75, 1.35): b.tube("metal", [(-X + .6, s * 1.42, z), (X - .6, s * 1.42, z)], .028, 6)
            m = 22
            for i in range(m + 1): x = -X + .6 + i * (2 * X - 1.2) / m; b.tube("metal", [(x, s * 1.42, .5), (x, s * 1.42, 1.38)], .02, 5, False); (b.tube("metal", [(x + .22, s * 1.42, .75), (x + .36, s * 1.42, 1.35)], .016, 5, False) if i < m else None)
        b.coll(-X + .6, X - .6, s * 1.42 - .1, s * 1.42 + .1, 1.4)
        for i in range(8):   # foraggio
            
            with b.at(0, 0, F + .05): heap(b, "straw", -7.4 + i * 2.1, s * 1.09, .85, .22, 9, (.42, .62, .22), .28)
        for x in (-6, 6): b.box(CON, x - .7, x + .7, s * 3.4 - .28, s * 3.4 + .28, F, .7, .03); b.quad("water_dark", (x - .58, s * 3.4 - .18, .705), (x + .58, s * 3.4 - .18, .705), (x + .58, s * 3.4 + .18, .705), (x - .58, s * 3.4 + .18, .705)); b.coll(x - .7, x + .7, s * 3.4 - .28, s * 3.4 + .28, .7)
    for x in (-6, -2, 2, 6):   # ventilatori e tubi al neon
        with b.at(x, 2.6, 3.0, 0, 0, pi / 2 + .25):
            with b.col((.30, .34, .38)): b.tube("paint", [(.45 * cos(a), .45 * sin(a), 0) for a in [2 * pi * i / 18 for i in range(19)]], .03, 5, False); [b.add([(0, 0, .01), (.40 * cos(a), .40 * sin(a), .03), (.40 * cos(a + .6), .40 * sin(a + .6), -.03), (.40 * cos(a + .6), .40 * sin(a + .6), -.031), (.40 * cos(a), .40 * sin(a), .029)], [(0, 1, 2), (0, 3, 4)], "metal") for a in (0, 2.09, 4.19)]
        tubelight(b, x, 0, 3.3)
    return b

def stadium_gate():
    b = B(113); b.seg = 2.5
    for s in (-1, 1):
        x = s * 3.3; b.box(CON, x - .75, x + .75, -.75, .75, 0, .25, .03); b.box(YEL, x - .55, x + .55, -.5, .5, .25, 5.0, .02); b.box(ROSE, x - .6, x + .6, -.55, .55, .25, 1.1, .02); b.box("whitewash", x - .65, x + .65, -.6, .6, 1.1, 1.2, .02)
        for z in (2.2, 3.4): b.box("whitewash", x - .3, x + .3, -.53, .53, z, z + .9, .02); b.box(SKY, x - .22, x + .22, -.545, .545, z + .08, z + .82, .012)
        b.box("whitewash", x - .7, x + .7, -.65, .65, 5.0, 5.15, .03); b.lathe("whitewash", [(.45, 5.15), (.3, 5.3), (.3, 5.36)], 16, x, 0)
        with b.col((.80, .28, .06)): ball(b, "paint", x, 0, 5.72, .40, 16, 7)
        b.coll(x - .65, x + .65, -.65, .65, 6)
        with b.frame((x - .55, -.5), (x + .55, -.5), 1.2): b.drip(.3, 3.8, .5, 1.5, -.01)
        b.box(BRICK, min(s * 3.85, s * 7), max(s * 3.85, s * 7), -.12, .12, 0, 2.0, .012); b.box(SKY, min(s * 3.85, s * 7), max(s * 3.85, s * 7), -.14, .14, .3, 1.9, .01); b.box(CON, min(s * 3.85, s * 7.03), max(s * 3.85, s * 7.03), -.17, .17, 2.0, 2.08, .015); b.coll(min(s * 3.85, s * 7), max(s * 3.85, s * 7), -.15, .15, 2.1)
        with b.at(s * 2.72, .3, .05, radians(90 - 14 * s)):   # cancello aperto
            sg = 1
            with b.col((.12, .28, .40)):
                for a in ((0, .06, 0, 2.2), (2.3, 2.36, 0, 2.2), (.06, 2.3, 0, .06), (.06, 2.3, 1.0, 1.05), (.06, 2.3, 2.14, 2.2)): b.box("paint", a[0], a[1], -.025, .025, a[2], a[3], .005, 9)
                b.box("paint", .06, 2.3, -.006, .006, .06, 1.0, 0, 9); [b.box("paint", i * .19, i * .19 + .02, -.01, .01, 1.05, 2.14, 0, 9) for i in range(1, 12)]
        b.coll(s * 2.72 - .35, s * 2.72 + .35, .3, 2.7, 2.2)
    # arco ribassato con insegna
    pts = [(-2.75 + 5.5 * i / 16, 3.75 + .55 * sin(pi * i / 16)) for i in range(17)]
    for y, fl in ((-.35, 0), (.35, 1)): b.add([(x, y, z) for x, z in pts] + [(x, y, 5.0) for x, _ in pts], [((i, i + 1, i + 18, i + 17) if not fl else (i + 17, i + 18, i + 1, i)) for i in range(16)], YEL)
    b.add([(x, y, z) for y in (-.35, .35) for x, z in pts], [(17 + i, 18 + i, i + 1, i) for i in range(16)], YEL)
    b.box("whitewash", -2.8, 2.8, -.42, .42, 5.0, 5.12, .02); b.box(ROSE, -2.7, 2.7, -.3, .3, 5.12, 6.15, .02); sign(b, "stadium_face", -2.5, 2.5, 5.22, 6.05, -.325); return b

def kabaddi_ground():
    """13 x 10 m: linee a gesso (y 0.03), pali con corda e bandierine."""
    b = B(114); X, Y = 6.5, 5; n, m = 13, 10
    b.quad(SOIL, (-X - 1, -Y - 1, .015), (X + 1, -Y - 1, .015), (X + 1, Y + 1, .015), (-X - 1, Y + 1, .015), 15, 12)
    def line(x0, x1, y0, y1): b.quad("whitewash", (x0, y0, .026), (x1, y0, .026), (x1, y1, .026), (x0, y1, .026), max(1, round((x1 - x0) / 2)), max(1, round((y1 - y0) / 2)))
    w = .03
    for y in (-Y, Y, -Y + 1, Y - 1): line(-X, X, y - w, y + w)
    for x in (-X, X, 0): line(x - w, x + w, -Y, Y)
    for x in (3.75, 4.75):
        for s in (-1, 1): line(s * x - w, s * x + w, -Y + 1, Y - 1)
    PX = [(-X - .9, -Y - .9), (0, -Y - .9), (X + .9, -Y - .9), (X + .9, 0), (X + .9, Y + .9), (0, Y + .9), (-X - .9, Y + .9), (-X - .9, 0)]; C = [(.75, .08, .05), (.95, .62, .06), (.06, .35, .18), (.10, .25, .60)]
    for i, (x, y) in enumerate(PX):
        with b.col((.62, .46, .28)): b.tube("wood", [(x, y, 0), (x, y, 1.35)], .04, 8)
        with b.col(C[i % 4]): b.lathe("matte", [(.044, .9), (.048, .95), (.048, 1.2), (.044, 1.25)], 8, x, y)
        b.coll(x - .06, x + .06, y - .06, y + .06, 1.3); q = PX[(i + 1) % 8]; p0, p1 = V((x, y, 0)), V((*q, 0)); L = (p1 - p0).length
        for z in (.65, 1.15): b.tube("jute", [p0.lerp(p1, t) + V((0, 0, z - .10 * sin(pi * t))) for t in [k / 8 for k in range(9)]], .011, 5, False)
        d = (p1 - p0).normalized() * .11
        for k in range(1, int(L / .55)):
            t = k * .55 / L; c = p0.lerp(p1, t) + V((0, 0, 1.15 - .10 * sin(pi * t)))
            with b.col(C[(k + i) % 4]): b.add([c - d, c + d, c + V((0, 0, -.24))], [(0, 2, 1), (0, 1, 2)], "matte")
    return b

ALLL = dict(khuh=khuh, akhara=akhara, dhaba=dhaba, bus_stop=bus_stop, school=school, bhatta=bhatta, canal_bridge=canal_bridge, canal_gate=canal_gate, gur_kulhari=gur_kulhari, machan=machan, dairy_shed=dairy_shed, stadium_gate=stadium_gate, kabaddi_ground=kabaddi_ground)

if __name__ == "__main__":
    main(ALLL, dict(khuh=.03, bhatta=.05, gur_kulhari=.03, machan=.02, kabaddi_ground=0, akhara=.008), "places.glb", lambda n: 12000, "buildings-colliders.json")
