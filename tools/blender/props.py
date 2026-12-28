"""Oggetti del pind -> public/models/props.glb. Stesso uso di buildings.py (che fornisce il costruttore B)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from buildings import *
import buildings

TERRA, STEELC, DWOOD = (.52, .24, .13), (.78, .79, .8), (.30, .19, .11)


def manji():
    b = B(1); X, Y, h = .95, .5, .42
    with b.col((.50, .20, .10)):
        for x in (-X + .05, X - .05):
            for y in (-Y + .05, Y - .05):
                b.lathe("wood", [(.001, 0), (.022, 0), (.026, .02), (.018, .06), (.032, .10), (.034, .15), (.022, .19), (.03, .22), (.024, .25), (.036, .29), (.038, .345), (.038, .47), (.028, .49), (.02, .505), (.001, .51)], 10, x, y)
    for x in (-X + .05, X - .05):
        for y in (-Y + .05, Y - .05):
            for z, c in ((.125, (.75, .55, .08)), (.32, (.08, .28, .18))):
                with b.col(c): b.lathe("paint", [(.0345, z - .012), (.0362, z), (.0345, z + .012)] if z < .2 else [(.038, z - .012), (.0395, z), (.038, z + .012)], 10, x, y)
    with b.col((.55, .36, .22)):
        for y in (-Y + .05, Y - .05): b.tube("wood", [(-X + .05, y, h), (0, y, h - .012), (X - .05, y, h)], .024, 8)
        for x in (-X + .05, X - .05): b.tube("wood", [(x, -Y + .05, h - .01), (x, Y - .05, h - .01)], .024, 8)
    # corda avvolta sui longheroni
    x1 = X - .30
    for y in (-Y + .05, Y - .05): b.tube("jute", [(-X + .1, y, h), (0, y, h - .012), (x1, y, h - .004)], .031, 8)
    b.tube("jute", [(-X + .05, -Y + .1, h - .01), (-X + .05, Y - .1, h - .01)], .031, 8); b.tube("jute", [(x1, -Y + .05, h - .015), (x1, 0, h - .035), (x1, Y - .05, h - .015)], .018, 8)
    for dz, o in ((0, 0), (-.012, .017)):   # due strati d'intreccio con pancia al centro
        n, m = 14, 8; vs = [(-X + .05 + (x1 + X - .05) * i / n, -Y + .05 + (2 * Y - .1) * j / m, h + .022 + dz - .055 * sin(pi * i / n)**.7 * sin(pi * j / m)**.7) for j in range(m + 1) for i in range(n + 1)]
        q = [[j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i] for j in range(m) for i in range(n)]; b.add(vs, q, "rope", [[(vs[k][0] * 1.5 + o, vs[k][1] * 1.5) for k in f] for f in q])
    for i in range(11):   # tiranti (adwain) ai piedi
        y0, y1 = -Y + .1 + i * .08, -Y + .1 + (i + .5) * .08
        with b.col((1, .9, .75)): b.tube("jute", [(x1, y0, h - .012), (X - .05, y1, h + .012)], .006, 5, False); b.tube("jute", [(X - .05, y1, h + .012), (x1, y0 + .08, h - .012)], .006, 5, False)
    return b

def nalka():
    b = B(2); G = (.07, .24, .20)
    b.box(CON, -.55, .55, -.75, .45, 0, .1, .025, .5)
    for a in ((-.55, .55, .39, .45), (-.55, -.49, -.75, .39), (.49, .55, -.75, .39)): b.box(CON, *a, .1, .17, .015)
    with b.col(G):
        b.lathe("paint", [(.11, .1), (.11, .125), (.06, .13), (.05, .16), (.045, .62), (.05, .64), (.095, .65), (.095, .675), (.07, .69), (.068, .98), (.072, 1.0), (.10, 1.01), (.10, 1.035), (.06, 1.05), (.03, 1.10), (.022, 1.12)], 16)
        for z in (.66, 1.02):
            for i in range(6): a = i * pi / 3 + .3; b.tube("paint", [(.08 * cos(a), .08 * sin(a), z - .03), (.08 * cos(a), .08 * sin(a), z + .035)], .009, 6)
        b.tube("paint", [(0, -.04, .84), (0, -.17, .85), (0, -.25, .84), (0, -.30, .80), (0, -.315, .74)], [.034, .032, .031, .031, .034], 12, False); b.tube("paint", [(0, -.315, .74), (0, -.30, .80), (0, -.25, .84)], .027, 12, False)
        for s in (-1, 1): b.tube("paint", [(s * .025, .05, 1.03), (s * .025, .10, 1.14), (s * .025, .09, 1.22)], .012, 6)
        b.tube("paint", [(0, -.01, 1.20), (0, .09, 1.205), (0, .30, 1.19), (0, .52, 1.08), (0, .70, .92), (0, .80, .80)], [.02, .024, .019, .016, .015, .018], 9)
    with b.col(STEELC): b.tube("steel", [(0, 0, 1.08), (0, 0, 1.2)], .008, 6); b.tube("steel", [(-.05, .09, 1.205), (.05, .09, 1.205)], .009, 6)
    with b.at(0, -.30, .101): b.quad("grime", (-.4, -.42, 0), (.4, -.42, 0), (.4, .42, 0), (-.4, .42, 0), uv=(.52, .01, .98, .4))
    return b

def gohara():
    b = B(3); D = (.62, .56, .52); prof = [(1.12, 0), (1.14, .35), (1.10, .75), (.98, 1.1), (.78, 1.45), (.52, 1.72), (.27, 1.9), (.10, 1.98), (.001, 2.0)]
    b.lathe(DUNG, prof, 28, wob=.05)
    def cake(r=.12, t=.035, n=8):
        k = b.rng.uniform(.75, 1.25)
        with b.col(tuple(c * k for c in D)): b.lathe("straw", [(r, 0), (r * .94, t * .9), (.001, t * 1.15)], n, wob=.14, a0=b.rng.random())
    for z, r, tilt in ((.0, 1.13, 78), (.21, 1.15, 74), (.42, 1.13, 70)):   # file di pathian appoggiate di taglio
        n = int(2 * pi * r / .225)
        for i in range(n):
            a = 2 * pi * (i + (z * 5 % 2) * .5) / n + b.rng.uniform(-.02, .02)
            if b.rng.random() < .06: continue
            with b.at(r * cos(a), r * sin(a), z + .11, a + pi / 2, radians(tilt)): cake()
    for i in range(9): a = b.rng.uniform(3.6, 5.8); d = b.rng.uniform(1.35, 1.6); b.M = Mx.Translation((d * cos(a), d * sin(a), 0)); cake(.13); b.M = Mx()
    for i in range(16):   # rilievi decorativi
        a = 2 * pi * i / 16
        for s in (-1, 1): b.tube(DUNG, [((R + .012) * cos(a + s * k), (R + .012) * sin(a + s * k), z) for R, z, k in ((1.09, .82, 0), (1.02, 1.0, .10), (.93, 1.2, .196))], .018, 4, False)
    return b

def tuuri_kup():
    b = B(4); n = 30; rng = b.rng
    R = lambda z: 1.75 + .28 * sin(min(1, z / 1.9) * pi * .75) if z < 1.9 else max(0, 1.95 * (1 - ((z - 1.9) / 2.6)**1.15))
    with b.col((.85, .76, .60)): b.lathe("straw", [(R(z), z) for z in (0, .5, 1.0, 1.5, 1.95)], n, wob=.05)
    zs = [1.62, 2.05, 2.5, 2.95, 3.4, 3.85, 4.5]
    for k in range(6):   # strati di paglia legata con frangia irregolare
        z0, z1 = zs[k], zs[k + 1] + .16 if k < 5 else 4.5; r0, r1 = R(max(z0, 1.91)) + .16, max(.02, R(z1) - .02); m = 84 - k * 10
        def ring(r, z, jag, dr=0):
            o = []
            for j in range(m):
                a = 2 * pi * j / m; q = (jag * (1 if j % 2 else -1) * rng.uniform(.2, 1.6) + jag * noise.noise((cos(a) * 3, sin(a) * 3, k * 5))); w = 1 + .04 * noise.noise((cos(a) * 2, sin(a) * 2, k)); o.append(((r * w + dr) * cos(a), (r * w + dr) * sin(a), z + q))
            return o
        with b.col(tuple(c * (1 - .06 * (k % 2)) for c in (1, .93, .78))):
            b.loft([ring(r0 - .10, z0 + .06, 0), ring(r0, z0 - .03, .07), ring((r0 * .68 + r1 * .32) + .05, z0 + (z1 - z0) * .32, .01), ring(r1, z1, 0)], "straw", False, False, True)
    for z in (2.25, 2.75, 3.25, 3.75):   # corde
        r = R(z) + .13; b.tube("jute", [((r + .02 * sin(j * 2.3)) * cos(a), (r + .02 * sin(j * 2.3)) * sin(a), z + .03 * sin(j)) for j in range(25) for a in [2 * pi * (j % 24) / 24]], .017, 5, False)
    with b.col((1, .9, .7)): b.lathe("straw", [(.07, 4.25), (.17, 4.4), (.10, 4.47), (.13, 4.62), (.03, 4.66)], 10, wob=.2)
    # paglia sparsa alla base
    with b.col((.95, .85, .65)): b.lathe("straw", [(2.35, .0), (2.05, .05), (1.85, .22), (1.72, .4)], n, wob=.12)
    return b

def toka():
    b = B(5); RED, GR = (.42, .06, .04), (.06, .22, .14)
    with b.col(GR):
        for x in (-.30, .30):
            for y0, y1 in ((-.05, -.18), (.42, .55)): b.box("paint", x - .02, x + .02, min(y0, y1) + .04, max(y0, y1) - .04, 0, .03, .004); b.tube("paint", [(x, y1, .02), (x * .8, y0, .78)], .022, 6)
        for x in (-.24, .24): b.box("paint", x - .02, x + .02, -.10, .48, .76, .81, .006)
        b.box("paint", -.24, .24, -.10, -.05, .76, .81, .006); b.box("paint", -.24, .24, .43, .48, .76, .81, .006); b.box("paint", -.26, .26, .18, .21, .3, .34, .004)
        for s in (-1, 1): b.box("paint", s * .15 - .012, s * .15 + .012, -.09, .05, .81, 1.1, .006)
        b.box("paint", -.16, .16, -.09, .05, 1.08, 1.11, .006)
    with b.col(IRON):
        for z in (.90, 1.02): b.tube("metal", [(-.15, -.0, z), (.15, 0, z)], .042, 10)
        b.tube("metal", [(.0, -.26, .86), (.0, .1, .86)], .02, 8)
    with b.col((.45, .32, .2)):   # canala di carico in legno
        b.box("wood", -.14, .14, .05, 1.25, .84, .86, .006); [b.box("wood", s * .15 - .012, s * .15 + .012, .05, 1.25, .84, 1.0, .006) for s in (-1, 1)]
        for x in (-.12, .12): b.tube("wood", [(x * 1.5, 1.2, 0), (x, 1.15, .84)], .022, 6)
    for i in range(16):   # foraggio
        with b.col((.12 + .06 * b.rng.random(), .25 + .1 * b.rng.random(), .05)): x = b.rng.uniform(-.11, .11); z = .875 + b.rng.random() * .08; b.tube("matte", [(x, .1, z), (x + b.rng.uniform(-.03, .03), .7, z + .02), (x + b.rng.uniform(-.1, .1), 1.4, z + b.rng.uniform(-.05, .06))], [.008, .007, .002], 4, False)
    with b.at(0, -.2, .86):   # volano con lame
        with b.col(RED):
            b.tube("paint", [(.56 * cos(a), 0, .56 * sin(a)) for a in [2 * pi * i / 28 for i in range(29)]], .026, 8, False); b.lathe("paint", [(.001, -.04), (.07, -.04), (.07, .06), (.001, .06)], 12) if False else b.tube("paint", [(0, -.05, 0), (0, .07, 0)], .065, 12)
            for k in range(4): a0 = k * pi / 2 + .3; b.tube("paint", [(r * cos(a0 + t), 0, r * sin(a0 + t)) for r, t in ((.05, 0), (.2, .22), (.38, .26), (.55, .1))], [.024, .02, .018, .02], 7)
        with b.col(STEELC):
            for k in range(2):
                a0 = k * pi + .55; V0 = [(r * cos(a0 + t), yy, r * sin(a0 + t)) for yy in (.035, .043) for r, t in ((.12, -.1), (.30, -.16), (.50, -.10), (.50, .08), (.30, .12), (.12, .2))]; b.add(V0, [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6)] + [((j + 1) % 6, j, j + 6, (j + 1) % 6 + 6) for j in range(6)], "steel")
        with b.col(DWOOD): b.tube("wood", [(.40, -.03, .40), (.40, -.22, .40)], [.016, .021], 8)
    return b

def pot(b, r=.2, h=.38, neck=.09, lip=.12, col=TERRA, x=0, y=0, z=0, seg=20):
    with b.col(col):
        p = [(.35, 0), (.62, .05), (.88, .18), (1, .38), (.97, .55), (.80, .72), (.56, .82)]
        b.lathe("matte", [(.001, z)] + [(r * a, z + h * c) for a, c in p] + [(neck, z + h * .87), (neck, z + h * .92), (lip, z + h * .98), (lip, z + h), (lip * .88, z + h), (neck * .85, z + h * .9), (r * .5, z + h * .8), (.001, z + h * .78)], seg, x, y, wob=.012)
    with b.col(tuple(c * .55 for c in col)):   # fasce decorative scure
        for c, a in ((.56, .972), (.61, .925)): b.lathe("matte", [(r * a + .0025, z + h * c), (r * (a - .02) + .0032, z + h * (c + .018))], seg, x, y, wob=.012)

def matka():
    b = B(6); pot(b, .21, .40)
    with b.col(STEELC): b.lathe("steel", [(.001, .405), (.115, .405), (.13, .425), (.128, .427), (.11, .41), (.001, .411)], 18); b.lathe("steel", [(.030, .412), (.038, .51), (.036, .51), (.028, .418), (.001, .418)], 14)
    with b.col((.75, .72, .62)): b.lathe("jute", [(.10, .0), (.15, .012), (.16, .035), (.13, .05), (.10, .04)], 16)
    return b

def chaati_madhani():
    b = B(7); pot(b, .23, .46, .115, .145, (.46, .22, .12), z=.03)
    with b.col(DWOOD):
        b.lathe("wood", [(.001, .485), (.13, .485), (.135, .495), (.13, .507), (.02, .508)], 16)
        b.lathe("wood", [(.014, .3), (.014, .72), (.02, .74), (.02, .755), (.013, .77), (.013, .86), (.02, .875), (.02, .89), (.013, .90), (.013, 1.12), (.021, 1.14), (.018, 1.17), (.001, 1.18)], 10)
        # sostegno: palo laterale con anello
        b.tube("wood", [(.02, .30, 0), (.02, .30, 1.15)], .02, 8); b.box("wood", -.12, .12, .22, .38, 0, .035, .008); b.box("wood", -.018, .018, .02, .3, 1.0, 1.03, .005); b.box("wood", -.018, .018, .02, .3, .68, .71, .005)
    for z in (.80, .82, .84): b.tube("jute", [(.019 * cos(a), .019 * sin(a), z + .003 * i / 8) for i in range(9) for a in [2 * pi * i / 8]], .005, 5, False)
    for s in (-1, 1): b.tube("jute", [(s * .018, 0, .82), (s * .06, -.18, .79), (s * .09, -.34, .70), (s * .09, -.37, .58)], .005, 5, False)
    with b.col(DWOOD):
        for s in (-1, 1): b.tube("wood", [(s * .09 - .05, -.37, .58), (s * .09 + .05, -.37, .58)], .011, 7)
    with b.col((.75, .72, .62)): b.lathe("jute", [(.11, .0), (.16, .012), (.17, .035), (.13, .05), (.10, .04)], 16)
    return b

def tandoor_chulha():
    b = B(8)
    with b.at(-.58, 0, .05):
        chulha(b)
        with b.col((.05, .05, .05)): b.lathe("metal", [(.001, .27), (.15, .262), (.17, .278), (.168, .283), (.15, .268), (.001, .276)], 18, 0, 0); b.tube("metal", [(.0, -.16, .275), (0, -.33, .30)], .009, 6)
        with b.col((.80, .62, .38)): b.lathe("matte", [(.105, .279), (.108, .284), (.06, .291), (.001, .287)], 14, .01, 0, wob=.05)
        with b.col((.10, .09, .08)): b.lathe("metal", [(.001, .255), (.12, .26), (.155, .30), (.15, .41), (.13, .43), (.138, .445), (.128, .445), (.12, .42), (.13, .3), (.001, .29)], 16, .5, 0)
        with b.col((.5, .4, .3)):
            for x, a in ((-.04, .1), (.04, -.12), (.46, .05), (.54, -.1)): b.tube("wood", [(x, -.02, .07), (x + a * .5, -.42, .025)], .018, 6)
    b.box(DUNG, -.95, 1.05, -.36, .46, 0, .05, .03, .5)
    return b

def sack(b, lying=False, tint=(1, 1, 1), n=16):
    """Sacco di juta: sezione superellittica con pancia e bocca cucita. 0.55x0.32x0.92 in piedi."""
    W, D, H = .28, .165, .90; P = [(.80, .75, 0), (.98, .98, .035), (1.04, 1.12, .18), (1.02, 1.1, .42), (1, 1, .66), (.95, .74, .82), (.90, .40, .92), (.93, .10, .985), (.95, .07, 1.0)]; R = []; k = b.rng.random() * 50
    for i, (w, d, z) in enumerate(P):
        o = []
        for j in range(n):
            a = 2 * pi * j / n; c, s = cos(a), sin(a); e = .72; x, y = W * w * abs(c)**e * (1 if c > 0 else -1), D * d * abs(s)**e * (1 if s > 0 else -1); q = V((x, y, z * H)); f = 1 + .10 * noise.noise(V((x * 5 + k, y * 5, z * 4))); ear = .035 * abs(c)**4 if i >= 7 else 0
            o.append((x * f, y * f, z * H + ear))
        R.append(o)
    with b.col(tint):
        with (b.at(0, 0, D * 1.02, 0, pi / 2) if lying else b.at()): b.loft(R, "jute", True, True, True)

def sack_one(): b = B(9); sack(b); return b

def sack_pile():
    b = B(10)
    for lay, (n, z) in enumerate(((4, 0), (3, .30), (2, .60))):
        for r in range(2 if lay < 2 else 1):
            for i in range(n):
                t = b.rng.uniform(.8, 1.05)
                y = .45 if lay == 2 else (0, .92)[r]
                with b.at((i - (n - 1) / 2) * .60 + b.rng.uniform(-.03, .03), y + b.rng.uniform(-.03, .03), z, b.rng.uniform(-.08, .08)): sack(b, True, (t, t, t * .97), 12)
    with b.at(1.45, -.1, 0, .3): sack(b)
    return b

def insulator(b, x, y, z, s=1):
    with b.col((.30, .13, .07)): b.lathe("paint", [(.018 * s, z), (.05 * s, z + .03 * s), (.045 * s, z + .05 * s), (.028 * s, z + .055 * s), (.042 * s, z + .09 * s), (.03 * s, z + .105 * s), (.02 * s, z + .11 * s), (.03 * s, z + .14 * s), (.001, z + .155 * s)], 10, x, y)

def pole(b, x=0, H=8):
    b.box(CON, x - .28, x + .28, -.28, .28, 0, .12, .04)
    R = [[(x + sx * w, sy * d, z) for sx, sy in ((-1, -.8), (-.8, -1), (.8, -1), (1, -.8), (1, .8), (.8, 1), (-.8, 1), (-1, .8))] for z, w, d in [(H * t, .09 - .03 * t, .15 - .06 * t) for t in (0, .2, .4, .6, .8, 1)]]; b.loft(R, CON)

def power_pole():
    b = B(11); pole(b); z = 7.35; E = {}
    with b.col((.40, .41, .42)):
        b.box("metal", -.85, .85, -.115, -.065, z, z + .07, .006); b.box("metal", -.85, .85, -.115, -.105, z - .04, z, 0, 9); b.box("metal", -.07, .07, -.13, .11, z - .01, z + .08, .006)
        for s in (-1, 1): b.tube("metal", [(s * .6, -.09, z), (s * .07, -.1, z - .5)], .014, 6)
        b.tube("metal", [(0, 0, 7.9), (0, 0, 8.18)], .016, 6)
        for x in (-.75, .75): b.tube("metal", [(x, -.09, z + .05), (x, -.09, z + .16)], .011, 6)
        b.box("metal", -.10, .10, -.15, .14, 2.45, 2.5, .004); b.box("metal", -.10, .10, -.16, -.13, 5.2, 5.24, 0)
    for n, (x, y, zz) in dict(wire_a=(-.75, -.09, z + .14), wire_b=(0, 0, 8.14), wire_c=(.75, -.09, z + .14)).items(): insulator(b, x, y, zz, 1.15); E[n] = V((x, y, zz + .14))
    with b.col((.70, .55, .06)): b.box("paint", -.09, .09, -.155, -.145, 2.6, 2.85, .002)   # targa senza scritte
    with b.col(BLACK): b.tube("matte", [(.75, -.09, z + .27), (.4, -.12, z - .1), (.1, -.13, 6.6), (.075, -.14, 5.2), (.09, -.15, 3.2)], .009, 5, False)
    b.empties = E; b.coll(-.28, .28, -.28, .28, 8); return b

def transformer():
    b = B(12); g = (.34, .38, .38)
    for s in (-1, 1): pole(b, s * 1.05)
    with b.col((.42, .43, .44)):
        for z in (2.9, 3.0, 5.4, 7.2):
            for y in (-.19, .14): b.box("metal", -1.35, 1.35, y, y + .05, z, z + .09, .006, 3)
        for x in (-.42, .42): b.box("metal", x - .04, x + .04, -.45, .45, 3.09, 3.16, .006)
        for x in (-.9, 0, .9): b.tube("metal", [(x, 0, 7.25), (x, 0, 7.42)], .012, 6)
        for x in (-.5, 0, .5): b.tube("metal", [(x, -.17, 5.48), (x, -.17, 5.6)], .012, 6)
        b.box("metal", -.95, .95, -.2, .2, 7.24, 7.29, .004) if False else None
    with b.at(0, 0, 3.16), b.col(g):   # cassa con alette
        b.box("paint", -.50, .50, -.24, .24, 0, .95, .03); b.box("paint", -.54, .54, -.28, .28, .95, .99, .01)
        for i in range(9): x = -.44 + i * .11; b.box("paint", x - .008, x + .008, -.40, -.24, .12, .85, 0); b.box("paint", x - .008, x + .008, .24, .40, .12, .85, 0)
        for i in range(4): y = -.17 + i * .11; b.box("paint", .5, .64, y - .008, y + .008, .12, .85, 0)
        b.tube("paint", [(-.60, .12, 1.22), (.0, .12, 1.22)], .10, 14); b.tube("paint", [(-.3, .12, .99), (-.3, .12, 1.15)], .025, 8)
        with b.col((.75, .72, .65)): b.box("paint", -.12, .12, -.247, -.238, .55, .75, 0)
    for i, x in enumerate((-.32, .0, .32)):
        with b.col((.30, .13, .07)): b.lathe("paint", [(.03, 4.15), (.05, 4.2), (.03, 4.22), (.05, 4.27), (.03, 4.29), (.05, 4.34), (.028, 4.36), (.045, 4.4), (.02, 4.43), (.012, 4.5), (.001, 4.51)], 10, x, -.12)
        X = (-.9, 0, .9)[i]; X2 = (-.5, 0, .5)[i]; insulator(b, X, 0, 7.4, 1.3); insulator(b, X2, -.17, 5.58, 1.3)
        with b.col(BLACK): b.tube("matte", [(X, 0, 7.58), (X * .8, -.22, 6.7), (X2, -.17, 5.78)], .008, 5, False); b.tube("matte", [(X2, -.17, 5.78), (X2 * .9, -.3, 5.0), (x, -.12, 4.5)], .008, 5, False)
    with b.col((.45, .47, .46)): b.box("paint", -1.32, -.78, -.40, -.12, 1.2, 1.95, .02); b.box("paint", -1.35, -.75, -.43, -.1, 1.95, 1.98, .006)
    with b.col((.66, .09, .05)): b.box("paint", -1.12, -.98, -.41, -.40, 1.55, 1.7, 0)
    with b.col(BLACK):
        for d in (0, .06): b.tube("matte", [(-1.0 + d, -.2, 1.98), (-1.0 + d, -.18, 2.8), (-.7, -.3, 3.3 + d), (-.5, -.1, 3.5 + d)], .02, 6, False)
    b.empties = dict(tr_wire_a=V((-.9, 0, 7.58)), tr_wire_b=V((0, 0, 7.58)), tr_wire_c=V((.9, 0, 7.58))); return b

def milk_can():
    b = B(13)
    with b.col((.72, .73, .74)):
        b.lathe("metal", [(.001, .0), (.155, .0), (.165, .012), (.165, .03), (.158, .035), (.158, .33), (.163, .335), (.163, .35), (.158, .355), (.150, .40), (.10, .47), (.088, .49), (.088, .55), (.105, .565), (.105, .575), (.112, .577), (.112, .60), (.09, .612), (.03, .618), (.028, .63), (.001, .632)], 24)
        for s in (-1, 1): b.tube("metal", [(s * .145, -.035, .40), (s * .20, -.03, .45), (s * .20, .03, .45), (s * .145, .035, .40)], .009, 6)
        b.tube("metal", [(-.06, 0, .612), (-.05, 0, .655), (.05, 0, .655), (.06, 0, .612)], .008, 6)
    return b

def lassi_glass():
    b = B(14)
    with b.col((.86, .86, .87)): b.lathe("steel", [(.001, .004), (.027, .004), (.029, 0), (.031, .003), (.034, .06), (.0405, .138), (.043, .148), (.0425, .15), (.0395, .147), (.036, .12)], 28)
    with b.col((.93, .90, .82)): b.lathe("paint", [(.0385, .132), (.030, .134), (.022, .138), (.001, .136)], 28)
    return b

def kahi():
    """Kahi in piedi: lama a terra, manico verso l'alto (+Y glTF)."""
    b = B(15)
    with b.col((.55, .38, .22)): b.tube("wood", [(0, .02, .02), (0, .01, .45), (0, 0, .95)], [.017, .018, .020], 10)
    with b.col((.32, .33, .34)):
        b.tube("metal", [(0, .024, .0), (0, .02, .10)], .027, 10)
        prof = [(0.0, .055, .095), (-.09, .06, .115), (-.19, .045, .125), (-.29, .012, .12)]   # y, z, mezza larghezza
        n = 6
        for sgn in (1, -1):
            vs = [((i / n * 2 - 1) * w, y, z + .012 * ((i / n * 2 - 1)**2) + sgn * .002) for y, z, w in prof for i in range(n + 1)]; f = [(k * (n + 1) + i, k * (n + 1) + i + 1, (k + 1) * (n + 1) + i + 1, (k + 1) * (n + 1) + i) for k in range(3) for i in range(n)]
            b.add(vs, [q[::-1] if sgn > 0 else q for q in f], "metal")
        b.box("metal", -.03, .03, -.03, .03, .035, .075, .006)
    with b.col((.72, .73, .74)):
        y, z, w = prof[-1]; vs = [((i / 6 * 2 - 1) * w, y - d, z + .012 * ((i / 6 * 2 - 1)**2) + .0025 - d * .3) for d in (-.02, .002) for i in range(7)]; b.add(vs, [(i + 7, i + 8, i + 1, i) for i in range(6)], "steel")
    return b

def daati():
    """Falcetto in piedi sull'impugnatura; lama curva verso +X."""
    b = B(16)
    with b.col((.45, .26, .13)): b.lathe("wood", [(.001, 0), (.014, 0), (.018, .012), (.0145, .04), (.016, .08), (.0135, .115), (.001, .118)], 10)
    n = 16; C = []
    for i in range(n + 1): t = i / n; a = pi * (1.0 - 1.02 * t); r = .115 + .012 * t; C.append((.112 + r * cos(a) * 1.0, .20 + r * sin(a) * 1.25, .026 * (1 - t)**.55 + .001))
    C = [(0, .11, .007), (-.004, .155, .009)] + C; vs, fs = [], []
    for i, (x, z, w) in enumerate(C):
        p, q = C[max(i - 1, 0)], C[min(i + 1, len(C) - 1)]; d = V((q[0] - p[0], q[1] - p[1])).normalized(); nx, nz = d.y, -d.x
        vs += [(x - nx * w * .5, -.0018, z - nz * w * .5), (x + nx * w * .5, 0, z + nz * w * .5), (x - nx * w * .5, .0018, z - nz * w * .5)]
    for i in range(len(C) - 1): a = i * 3; fs += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4), (a + 2, a, a + 3, a + 5)]
    with b.col((.62, .63, .64)): b.add(vs, fs, "steel")
    return b

def bricks_pile():
    b = B(17); L, W, H = .23, .11, .072
    for k in range(8):
        for i in range(10 if k % 2 else 5):
            for j in range(4 if k % 2 else 8):
                nx, ny = (10, 4) if k % 2 else (5, 8)
                if (0 < i < nx - 1 and 0 < j < ny - 1 and k < 6) or (k == 7 and b.rng.random() < .45 + .06 * i) or (k == 6 and b.rng.random() < .12): continue
                lx, ly = (W, L) if k % 2 else (L, W); sx, sy = 1.2 / nx, .96 / ny; x, y = -.6 + (i + .5) * sx, -.48 + (j + .5) * sy
                k2 = b.rng.uniform(.75, 1.2)
                with b.at(x + b.rng.uniform(-.006, .006), y + b.rng.uniform(-.006, .006), k * (H + .003), b.rng.uniform(-.04, .04)), b.col((.58 * k2, .24 * k2, .13 * k2)): b.box("matte", -lx / 2, lx / 2, -ly / 2, ly / 2, 0, H, 0)
    for x, y, a in ((.85, -.3, .5), (.78, .1, 1.3), (-.8, -.45, 2.2), (.1, -.72, .2), (.95, .0, 2.6)):
        with b.at(x, y, 0, a), b.col((.55, .22, .12)): b.box("matte", -L / 2, L / 2, -W / 2, W / 2, 0, H, .005)
    return b

def signboard():
    b = B(18)
    with b.col((.16, .30, .22)):
        for x in (-1.05, 1.05): b.box("paint", x - .04, x + .04, .03, .11, 0, 2.85, .008, 3)
        b.box("paint", -1.2, 1.2, .0, .03, 1.5, 2.7, .006, 3)
        for a in ((-1.24, 1.24, 1.46, 1.50), (-1.24, 1.24, 2.70, 2.74), (-1.24, -1.20, 1.50, 2.70), (1.20, 1.24, 1.50, 2.70)): b.box("paint", a[0], a[1], -.02, .04, a[2], a[3], .006, 3)
        for z in (1.75, 2.45): b.box("paint", -1.09, 1.09, .03, .06, z, z + .05, .004, 3)
    b.quad("sign_face", (-1.2, -.003, 1.5), (1.2, -.003, 1.5), (1.2, -.003, 2.7), (-1.2, -.003, 2.7), 4, 2, uv=(0, 0, 1, 1))
    for x in (-1.05, 1.05): b.box(CON, x - .18, x + .18, -.11, .25, 0, .14, .03)
    return b

def grain_heap():
    b = B(19); R = [(1.55, -.01), (1.42, .035), (1.2, .16), (.95, .34), (.70, .53), (.45, .70), (.22, .81), (.08, .845), (.001, .85)]; n = 40
    f = lambda a, r: 1 + .09 * noise.noise((cos(a) * 1.3, sin(a) * 1.3, r)) + .03 * noise.noise((cos(a) * 5, sin(a) * 5, r * 3))
    rings = [[(r * f(a, r) * cos(a), r * f(a, r) * sin(a), z * (1 + .06 * noise.noise((cos(a) * 2, sin(a) * 2, 4)))) for j in range(n) for a in [2 * pi * j / n]] for r, z in R]
    k = len(b.f); b.loft(rings, "grain", False, False); vs = b.v   # uv planari: niente stiramento
    b.uv = [[(vs[i].x * 1.4, vs[i].y * 1.4) for i in q] for q in b.f]
    for i in range(60):
        a, d = b.rng.uniform(0, 2 * pi), 1.5 + abs(b.rng.gauss(0, .13))
        with b.at(d * cos(a), d * sin(a), .004, a * 3), b.col((.75, .5, .24)): b.tube("matte", [(-.012, 0, 0), (0, 0, .002), (.012, 0, 0)], [.002, .006, .002], 4, False)
    return b

def for_sale():
    b = B(31)
    with b.col((.55, .38, .22)): b.box("wood", -.045, .045, .02, .10, 0, 1.95, .008, 3)
    with b.col((.16, .30, .22)):
        b.box("paint", -.5, .5, -.005, .02, 1.15, 1.85, .004, 3)
        for a in ((-.53, .53, 1.12, 1.15), (-.53, .53, 1.85, 1.88), (-.53, -.5, 1.15, 1.85), (.5, .53, 1.15, 1.85)): b.box("paint", a[0], a[1], -.02, .03, a[2], a[3], .004, 3)
    b.quad("sale_face", (-.5, -.008, 1.15), (.5, -.008, 1.15), (.5, -.008, 1.85), (-.5, -.008, 1.85), 2, 2, uv=(0, 0, 1, 1)); b.lathe(CON, [(.17, 0), (.14, .1), (.001, .12)], 10, 0, .06, wob=.15); return b


# ---------- serbatoi-scultura da tetto (Doaba), base a z=0, fronte -Y ----------
def plinth(b, x, y, h=.3):
    b.box(CON, -x, x, -y, y, 0, h, .03); b.box("whitewash", -x - .06, x + .06, -y - .06, y + .06, h, h + .08, .02)
    with b.col((.55, .57, .58)): b.tube("metal", [(x * .8, y - .1, h + .3), (x * .8, y + .14, h + .3), (x * .8, y + .14, 0)], .022, 6)
    for i in (-.5, .3):
        with b.at(x * i, -y): b.drip(0, h, .5, h * .9, -.012)

def tank_tractor():
    b = B(51); plinth(b, 1.35, .85, .24); b.minbev = .4
    with b.at(-.05, 0, .32): roof_tractor(b)
    return b

def tank_football():
    b = B(52); plinth(b, .85, .85); R = 1.05; zc = .38 + R + .12; b.lathe(CON, [(.62, .38), (.5, .5), (.62, .68)], 16)
    g = (1 + 5**.5) / 2; I = [V(p) for a in (-1, 1) for c in (-g, g) for p in ((0, a, c), (a, c, 0), (c, 0, a))]; near = lambda p: [q for q in I if .1 < (q - p).length < 2.1]
    def patch(pts, c):   # poligono proiettato sulla sfera, con cucitura incassata
        cen = sum(pts, V()) / len(pts); n = cen.normalized(); u = (pts[0] - cen).normalized(); w = n.cross(u); pts = sorted(pts, key=lambda p: math.atan2((p - cen).dot(w), (p - cen).dot(u)))
        ed = [q for p, q2 in zip(pts, pts[1:] + pts[:1]) for q in (p, p.lerp(q2, .5))]; m = len(ed); sph = lambda k, r: [V((0, 0, zc)) + cen.lerp(p, k).normalized() * R * r for p in ed]
        with b.col(c): b.add([V((0, 0, zc)) + n * R * 1.012] + sph(.55, 1.01) + sph(.95, 1), [(0, 1 + i, 1 + (i + 1) % m) for i in range(m)] + [(1 + i, 1 + m + i, 1 + m + (i + 1) % m, 1 + (i + 1) % m) for i in range(m)], "paint")
        with b.col((.12, .12, .12)): b.add(sph(.95, 1) + sph(1, .982), [(i, m + i, m + (i + 1) % m, (i + 1) % m) for i in range(m)], "paint")
    for p in I: patch([p.lerp(q, 1 / 3) for q in near(p)], (.05, .05, .055))
    T = {tuple(sorted((I.index(a), I.index(c), I.index(d)))) for a in I for c in near(a) for d in near(a) if .1 < (c - d).length < 2.1}
    for t in T: a, c, d = (I[i] for i in t); patch([x.lerp(y, 1 / 3) for x in (a, c, d) for y in (a, c, d) if x is not y], (.88, .87, .83))
    return b

def tank_plane():
    b = B(53); plinth(b, .55, .45); W, BLU = (.88, .87, .84), (.05, .16, .42); z = 1.08
    b.box(CON, -.22, .22, -.12, .12, .38, z - .1, .04)
    F = [(-1.5, .02, -.05), (-1.44, .09, -.035), (-1.30, .155, -.01), (-1.08, .20, 0), (-.6, .215, 0), (.5, .215, 0), (.95, .17, .04), (1.3, .09, .10), (1.5, .03, .14)]; n = 16   # muso verso -X
    with b.at(0, 0, z):
        with b.col(W): b.loft([[(x, -r2 * sin(a), dz + r2 * cos(a)) for a in [2 * pi * j / n for j in range(n)]] for x, r2, dz in F], "paint")
        def slab(P, t, vert=False):   # ala/pinna: pianta P (4 punti) con spessore a losanga
            top = [(x, y, zz + (0 if vert else t)) for x, y, zz in P]; bot = [(x, y, zz - (0 if vert else t)) for x, y, zz in P]
            if vert: top = [(x, y - t, zz) for x, y, zz in P]; bot = [(x, y + t, zz) for x, y, zz in P]
            a, c, d, e = (V(p) for p in P); nn = (V(top[1]) - V(top[0])).cross(V(top[2]) - V(top[0])); f = [(0, 1, 2, 3), (7, 6, 5, 4)] + [((i + 1) % 4, i, i + 4, (i + 1) % 4 + 4) for i in range(4)]
            if nn.dot(V((0, -1, 0)) if vert else V((0, 0, 1))) < 0: f = [q[::-1] for q in f]
            b.add(top + bot, f, "paint")
        for s in (-1, 1):
            with b.col(W): slab([(-.35, s * .18, -.08), (.22, s * .18, -.08), (.62, s * 1.38, .05), (.42, s * 1.38, .05)], .022); slab([(1.08, s * .06, .12), (1.36, s * .06, .12), (1.52, s * .52, .16), (1.38, s * .52, .16)], .014)
            with b.col(BLU): slab([(.42, s * 1.38, .05), (.62, s * 1.38, .05), (.68, s * 1.42, .22), (.58, s * 1.42, .22)], .012, True)
            with b.at(-.12, s * .52, -.17, 0, 0, pi / 2):
                with b.col(BLU): b.lathe("paint", [(.085, -.22), (.10, -.17), (.10, .05), (.055, .22), (.001, .23)], 12)
                with b.col((.1, .1, .1)): b.lathe("paint", [(.001, -.18), (.085, -.22)], 12)
            with b.col((.06, .07, .09)):
                for i in range(15): x = -.98 + i * .112; b.add([(x, s * .2145, .035), (x + .05, s * .2145, .035), (x + .05, s * .205, .095), (x, s * .205, .095)], [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], "paint")
                b.add([(-1.33, s * .02, .125), (-1.29, s * .10, .10), (-1.18, s * .115, .135), (-1.21, s * .02, .172)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], "paint")
            with b.col(BLU): b.add([(-1.05, s * .2145, -.03), (.5, s * .2305, -.03), (1.2, s * .1420, .06), (1.2, s * .1470, .10), (.5, s * .2305, .015), (-1.05, s * .2145, .01)], [(0, 1, 2, 3, 4, 5) if s < 0 else (5, 4, 3, 2, 1, 0)], "paint")
        with b.col(BLU): slab([(.98, 0, .18), (1.42, 0, .18), (1.60, 0, .70), (1.38, 0, .70)], .018, True)
    return b

def tank_eagle():
    """Baaz ad ali aperte, 3 m di apertura, sguardo verso il fronte."""
    b = B(54); plinth(b, .60, .55); BR, DK, CR, YE = (.42, .24, .12), (.24, .13, .07), (.86, .76, .58), (.95, .62, .08)
    with b.at(0, 0, .38): b.lathe(CON, [(.42, 0), (.40, .12), (.26, .24), (.001, .28)], 12, wob=.25)
    body = [(.10, .22, .72), (.05, .27, .86), (0, .285, 1.02), (-.04, .27, 1.20), (-.07, .20, 1.36), (-.09, .145, 1.46), (-.115, .15, 1.55), (-.13, .13, 1.64), (-.13, .07, 1.71), (-.13, .01, 1.73)]; n = 14   # y, r, z
    with b.col(BR): b.loft([[(r2 * cos(a), y + r2 * .85 * sin(a), z) for a in [2 * pi * j / n for j in range(n)]] for y, r2, z in body], "matte")
    with b.col(CR):   # petto a piume chiare
        for k in range(5):
            for i in range(4 + k % 2):
                w = (i - (3 + k % 2) / 2) * .095; z = .88 + k * .10; r2 = .275 - .02 * abs(k - 2); y = -.03 * k / 4 + .02 - r2 * .85 * (1 - (w / r2)**2)**.5 - .035; b.add([(w - .045, y + .012, z + .09), (w, y - .012, z - .02), (w + .045, y + .012, z + .09), (w, y + .002, z + .10)], [(0, 1, 2, 3)], "matte")
    with b.col(YE):   # becco e artigli
        b.loft([[(rx * cos(a), y + .0 * a, z + rz * sin(a)) for a in [2 * pi * j / 7 for j in range(7)]] for y, z, rx, rz in ((-.20, 1.59, .050, .045), (-.30, 1.585, .035, .036), (-.355, 1.55, .018, .022), (-.37, 1.505, .003, .004))], "paint")
        for s in (-1, 1):
            b.tube("paint", [(s * .12, .02, .80), (s * .13, -.02, .62)], [.075, .035], 8)
            for t in (-.5, 0, .5): b.tube("paint", [(s * .13, -.02, .64), (s * .13 + .13 * sin(t), -.14, .665), (s * .13 + .17 * sin(t), -.21, .60)], [.03, .024, .005], 6)
    with b.col((.03, .03, .03)):
        for s in (-1, 1): ball(b, "paint", s * .098, -.215, 1.625, .022, 6, 2)
    def feather(p, d, L, w, c, side):   # penna piatta con spina centrale rialzata, due facce
        p, d = V(p), V(d).normalized(); u = V((0, -1, 0)); q = d.cross(u).normalized() * w / 2; P = [p - q * .6, p + d * L * .75 - q, p + d * L, p + d * L * .75 + q, p + q * .6]; m = [p + u * .015, p + d * L * .75 + u * .02]
        with b.col(c): b.add(P + m, [(0, 1, 6, 5), (1, 2, 6), (2, 3, 6), (3, 4, 5, 6)], "matte"); b.add([x + V((0, .012, 0)) for x in P], [(4, 3, 2, 1, 0)], "matte")
    for s in (-1, 1):
        A = lambda t: V((s * (.17 + .74 * t), .06 - .05 * sin(pi * t), 1.28 + .42 * sin(pi * min(1, t * 1.15) * .62)))   # osso dell'ala
        with b.col(BR): b.tube("matte", [A(i / 8) for i in range(9)], [.10, .095, .085, .08, .072, .065, .055, .045, .03], 8)
        for i in range(17):
            t = i / 16; ang = radians(-88 + 100 * t**1.7); L = .52 + .22 * t; feather(A(t) + V((0, .045, -.01)), (s * cos(ang) if t > .15 else s * .05, 0, sin(ang)), L, .115, DK if i % 2 else (.30, .17, .09), s)
        for i in range(13): t = i / 12; ang = radians(-86 + 80 * t**1.7); feather(A(t * .97) + V((0, .0, -.0)), (s * cos(ang), 0, sin(ang)), .30 + .08 * t, .12, BR, s)
        for i in range(10): t = i / 9; ang = radians(-84 + 66 * t**1.6); feather(A(t * .93) + V((0, -.045, .02)), (s * cos(ang), 0, sin(ang)), .17, .11, (.56, .36, .20), s)
    for i in range(7): a = radians(-90 + (i - 3) * 9); feather((.03 * (i - 3), .20 + .01 * abs(i - 3), .88), (cos(a), .35, sin(a)), .55, .10, DK if i % 2 else CR, 1)
    return b

# ---------- oggetti distruttibili e detriti ----------
RUB = (.085, .083, .08)
def tyre(b, R, W, rim, lugs, z=0, ag=False):
    """Pneumatico sdraiato (asse Z), base a z."""
    h = W / 2; zc = z + h; n = 32 if ag else 26; dep = .035 if ag else .008; r = R - dep
    with b.col(RUB):
        P = [(rim, -h * .72), (rim + .02, -h * .80), ((rim + r) / 2, -h * .98), (r * .95, -h * .90), (r, -h * .66), (r + .004, 0), (r, h * .66), (r * .95, h * .90), ((rim + r) / 2, h * .98), (rim + .02, h * .80), (rim, h * .72), (rim + .03, h * .62), (r * .93, h * .5), (r * .95, -h * .5), (rim + .03, -h * .62), (rim, -h * .72)]
        b.lathe("matte", [(a, zc + c) for a, c in P], n)
    with b.col(tuple(c * 1.5 for c in RUB)):   # scultura: tacchetti a V o blocchi
        for i in range(lugs):
            for s in (-1, 1):
                a = 2 * pi * (i + (.25 if s > 0 else -.25)) / lugs
                with b.at(0, 0, zc, a):
                    if ag:
                        q = .10; v = [(rr * cos(t), rr * sin(t), s * zz) for rr in (r - .01, R) for t, zz in ((-.02, .01), (.03, .01), (q + .045, h * .84), (q, h * .84))]; f = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]; b.add(v, f if s > 0 else [k[::-1] for k in f], "matte")
                    else:
                        t = pi / lugs * .72; v = [(rr * cos(k), rr * sin(k), s * zz) for rr in (r - .004, R) for k, zz in ((-t, h * .08), (t, h * .08), (t, h * .62), (-t, h * .62))]; f = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]; b.add(v, f if s > 0 else [k[::-1] for k in f], "matte")

def tyre_tractor(): b = B(71); tyre(b, .70, .38, .37, 18, ag=True); return b
def tyre_small(): b = B(72); tyre(b, .30, .185, .185, 30); return b
def tyre_stack():
    b = B(73)
    for i, (x, y) in enumerate(((0, 0), (.035, -.02), (-.03, .025))):
        with b.at(x, y, 0, i * 1.1): tyre(b, .30, .185, .185, 24, i * .183)
    return b

def plank(b, L, w=.085, t=.012, snap=0, c=(.72, .54, .34)):
    """Assicella lungo X centrata; snap = estremita' spezzata a schegge."""
    k = b.rng.uniform(.8, 1.1)
    with b.col(tuple(v * k for v in c)):
        if not snap: return b.box("wood", -L / 2, L / 2, -w / 2, w / 2, 0, t, .002, 9)
        n = 6; top = [(-L / 2, -w / 2)] + [(L / 2 - b.rng.uniform(0, .09) * (i % 2 + .25), -w / 2 + w * i / n) for i in range(n + 1)] + [(-L / 2, w / 2)]; m = len(top)
        b.add([(x, y, z) for z in (0, t) for x, y in top] + [(-L / 2, 0, 0), (-L / 2, 0, t)], [(2 * m + 1, m + i, m + i + 1) for i in range(m - 1)] + [(2 * m, i + 1, i) for i in range(m - 1)] + [(i, (i + 1) % m, (i + 1) % m + m, i + m) for i in range(m)], "wood")

def crate():
    b = B(74); X, Y, H = .275, .19, .30
    for i in range(4):
        with b.at(0, -Y + .05 + i * (2 * Y - .1) / 3, 0): plank(b, 2 * X, .085)
    for j in range(3):
        z = .06 + j * .098
        for s in (-1, 1):
            with b.at(0, s * (Y + .006), z, 0, pi / 2): plank(b, 2 * X + .02)
            with b.at(s * (X - .006), 0, z, pi / 2, pi / 2): plank(b, 2 * Y)
    with b.col((.60, .44, .27)):
        for sx in (-1, 1):
            for sy in (-1, 1): b.box("wood", sx * (X - .035) - .016, sx * (X - .035) + .016, sy * (Y - .018) - .016, sy * (Y - .018) + .016, .012, H + .005, .003, 9)
    with b.col((.3, .3, .3)):
        for sx in (-1, 1):
            for j in range(3): b.box("metal", sx * (X - .035) - .004, sx * (X - .035) + .004, -Y - .014, -Y - .010, .056 + j * .098, .064 + j * .098, 0)
    return b

def crate_broken():
    b = B(75)
    for i, (x, y, z, rz, rx, L, sn) in enumerate(((-.05, -.10, 0, .2, 0, .56, 0), (.12, .08, 0, -.5, 0, .40, 1), (-.22, .14, 0, 1.3, 0, .38, 0), (.02, .02, .014, .9, .06, .50, 1), (.28, -.14, 0, 2.2, 0, .30, 1), (-.14, -.02, .028, -.35, -.08, .56, 0), (.16, -.24, 0, .1, 0, .26, 1), (-.32, -.16, 0, -1.0, 0, .34, 1), (.10, .22, .01, .3, .12, .38, 0))):
        k = B(76 + i)
        with k.at(x, y, z, rz, rx): plank(k, L, .085, .012, sn)
        b.shard(f"crate_shard_{i + 1}", k)
    return b

def matka_broken():
    b = B(90); r, h = .21, .40; prof = [(.35, 0), (.62, .05), (.88, .18), (1, .38), (.97, .55), (.80, .72), (.56, .82), (.47, .90), (.60, 1.0)]
    at = lambda t: (lambda i, f: (r * (prof[i][0] * (1 - f) + prof[i + 1][0] * f), h * (prof[i][1] * (1 - f) + prof[i + 1][1] * f)))(min(int(t), 7), t - min(int(t), 7))
    # (t0, t1, angolo0, angolo1, posizione, rotazione): il pezzo poggia sul lato convesso
    for q, (t0, t1, a0, a1, x, y, rz) in enumerate(((0, 2.6, 0, 6.283, 0, 0, 0), (2.6, 5.4, 0, 1.9, .24, -.10, .4), (2.6, 5.6, 1.9, 3.7, -.27, -.08, 2.4), (2.7, 5.2, 3.7, 5.1, .05, .27, 4.2), (5.4, 8, .3, 4.0, -.12, -.30, 1.0))):
        k = B(91 + q); n, m = (18 if q == 0 else 9), 4; full = q == 0; jag = lambda j, e: .42 * noise.noise((j * 1.7, e * 9 + q, 3)); cols = n if full else n + 1; S = []
        for lay in (0, 1):
            for i in range(m + 1):
                for j in range(cols):
                    u = i / m; t = t0 + (t1 - t0) * u + (jag(j, 1) * u if t1 < 8 else 0) + (jag(j, 0) * (1 - u) if t0 > 0 else 0); a = a0 + (a1 - a0) * j / n + (.18 * noise.noise((i * 1.9, j // max(1, n) * 7 + q, 5)) if not full and j in (0, n) else 0)
                    R, z = at(max(0, min(8, t))); R -= lay * .011; z += .006 * lay * (1 if i < 2 else -1) * (1 if full else 0); S.append((R * cos(a), R * sin(a), z))
        N = (m + 1) * cols; f = []
        for i in range(m):
            for j in range(n): c = [i * cols + j, i * cols + (j + 1) % cols, (i + 1) * cols + (j + 1) % cols, (i + 1) * cols + j]; f += [c, [N + v for v in c[::-1]]]
        for j in range(n): c, d = m * cols + j, m * cols + (j + 1) % cols; f.append([c, d, d + N, c + N]); c, d = j, (j + 1) % cols; f.append([d, c, c + N, d + N])
        if not full:
            for i in range(m): c, d = i * cols, (i + 1) * cols; f.append([c, d, d + N, c + N]); c += n; d += n; f.append([d, c, c + N, d + N])
        if full: S += [(0, 0, 0), (0, 0, .012)]; f += [[(j + 1) % cols, j, 2 * N] for j in range(n)] + [[N + j, N + (j + 1) % cols, 2 * N + 1] for j in range(n)]
        else:   # ruota perche' la normale media guardi in basso
            mid = sum((V(p) for p in S), V()) / len(S); am = (a0 + a1) / 2; nr = V((cos(am), sin(am), .15 if q < 4 else .9)).normalized(); M = Mx.Rotation(rz, 4, "Z") @ nr.rotation_difference(V((0, 0, -1))).to_matrix().to_4x4(); S = [M @ (V(p) - mid) for p in S]; zz = min(p[2] for p in S); S = [(p[0] + x, p[1] + y, p[2] - zz) for p in S]
        with k.col(TERRA): k.add(S, f, "matte")
        b.shard(f"matka_shard_{q + 1}", k)
    return b

def drum():
    b = B(77)
    with b.col((.05, .24, .62)):
        b.lathe("paint", [(.001, .012), (.25, .012), (.262, 0), (.275, .006), (.288, .035), (.290, .29), (.297, .30), (.297, .33), (.290, .34), (.290, .60), (.297, .61), (.297, .64), (.290, .65), (.287, .86), (.274, .895), (.278, .90), (.278, .93), (.262, .935), (.256, .905), (.001, .905)], 28)
        for s in (-1, 1): b.lathe("paint", [(.045, .905), (.045, .925), (.032, .93), (.001, .93)], 12, s * .15, 0)
    return b

def hay_bale():
    b = B(78); X, Y, H = .5, .25, .5; n, m = 9, 16; R = []
    for i in range(n + 1):
        x = -X + 2 * X * i / n; pin = .025 * max(0, 1 - min(abs(x - .22), abs(x + .22)) / .08); o = []
        for j in range(m):
            a = 2 * pi * (j + .5) / m; c, s2 = cos(a), sin(a); k = 1 / max(abs(c), abs(s2)); k = min(k, 1.32); f = 1 + .05 * noise.noise((x * 5, c * 2, s2 * 2)) - pin; o.append((x + .015 * noise.noise((c * 3, s2 * 3, i)), Y * c * k * f, H / 2 + H / 2 * s2 * k * f))
        R.append(o)
    b.loft(R, "straw", True, True)
    for x in (-.22, .22):
        i = min(range(n + 1), key=lambda i: abs(R[i][0][0] - x)); c = V((x, 0, H / 2))
        with b.col((.85, .35, .12)): b.tube("matte", [V((x, p[1] * 1.0, H / 2 + (p[2] - H / 2) * 1.0)) for p in [*R[i], R[i][0]]], .006, 4, False)
    for i in range(120):   # fili che spuntano
        p = V(b.rng.choice(b.rng.choice(R))); d = (p - V((p.x * .5, 0, H / 2))).normalized() + V((b.rng.uniform(-1, 1), b.rng.uniform(-1, 1), b.rng.uniform(-.6, .8))); d = d.normalized() * b.rng.uniform(.04, .10); w = d.cross(V((.3, .5, .8))).normalized() * .003
        if (p + d).z > .01: b.add([p - w, p + w, p + d], [(0, 1, 2), (2, 1, 0)], "straw")
    return b

def branch(b, p, q, r, n=5, w=.03, seg=6, c=(.42, .33, .25)):
    p, q = V(p), V(q); k = b.rng.random() * 90
    with b.col(tuple(v * b.rng.uniform(.9, 1.1) for v in c)): b.tube("wood", [p.lerp(q, i / n) + V((noise.noise((i * .8, k, 0)), noise.noise((k, i * .8, 0)), 0)) * w * (0 if i in (0, n) else 1) for i in range(n + 1)], [r * (1 - .35 * i / n) for i in range(n + 1)], seg)

def fence_wood():
    b = B(79)
    for i, x in enumerate((-.95, -.02, .93)):
        branch(b, (x, 0, 0), (x + .04 * (i - 1), .02, 1.18 + .06 * (i % 2)), .045, 5, .05, 8); branch(b, (x + .02, .01, .85), (x + .16, -.05, 1.10), .018, 3, .02, 5)
    for z0, z1, y in ((.32, .40, -.05), (.68, .62, .05), (1.0, .95, -.05)): branch(b, (-1.0, y, z0), (1.0, y * .6, z1), .030, 8, .07, 7)
    for i in range(7): x = -.8 + i * .27; branch(b, (x, .0, .03), (x + b.rng.uniform(-.12, .12), b.rng.uniform(-.04, .04), b.rng.uniform(.85, 1.15)), .017, 4, .05, 5, (.36, .29, .22))
    for x, z in ((-.95, .33), (-.95, .68), (-.94, .99), (-.02, .36), (-.02, .65), (-.01, .97), (.93, .39), (.95, .63), (.96, .95)): b.tube("jute", [(x + .055 * cos(a), .07 * sin(a), z + .012 * sin(a * 2)) for a in [i * pi / 4 for i in range(9)]], .009, 5, False)
    return b

def scarecrow():
    b = B(80); branch(b, (0, .03, 0), (0, .03, 1.85), .032, 6, .03, 7); branch(b, (-.78, .03, 1.38), (.78, .03, 1.42), .024, 6, .03, 7)
    with b.col((.72, .70, .60)):   # kurta logora: corpo e maniche
        P = [(.30, .16, .62), (.27, .15, .80), (.24, .13, 1.05), (.25, .13, 1.28), (.19, .11, 1.44), (.07, .07, 1.52)]; n = 24
        b.loft([[(w * cos(a) * (1 + .06 * sin(a * 6) * (1.3 - z)), .03 + d * sin(a) * (1 + .12 * sin(a * 6 + 1) * (1.4 - z)), z + (.05 * sin(j * 2.6) if k == 0 else 0)) for j in range(n) for a in [2 * pi * j / n]] for k, (w, d, z) in enumerate(P)], "drape", False, False)
        for s in (-1, 1): b.tube("drape", [(s * .16, .03, 1.38), (s * .38, .03, 1.38), (s * .58, .02, 1.36), (s * .66, .02, 1.35)], [.085, .078, .085, .095], 12, False)
    for (x, z), c in (((.09, .95), (.62, .15, .10)), ((-.12, 1.15), (.15, .28, .50))):   # toppe
        with b.col(c): b.quad("matte", (x - .05, -.128, z - .055), (x + .055, -.128, z - .05), (x + .05, -.122, z + .055), (x - .055, -.122, z + .05))
    for i in range(70):   # paglia da maniche, orlo e collo
        k = i % 3; s = 1 if i % 2 else -1; p = V((s * .64, .02, 1.35)) if k == 0 else V((b.rng.uniform(-.24, .24), .03 + b.rng.uniform(-.1, .1), .66)) if k == 1 else V((b.rng.uniform(-.06, .06), .03, 1.50)); d = V((s * .2, b.rng.uniform(-.09, .09), b.rng.uniform(-.12, .06))) if k == 0 else V((b.rng.uniform(-.06, .06), b.rng.uniform(-.06, .06), -.2)) if k == 1 else V((b.rng.uniform(-.14, .14), b.rng.uniform(-.14, .08), .04)); w = d.cross(V((.2, .9, .4))).normalized() * .006; b.add([p - w, p + w, p + d], [(0, 1, 2), (2, 1, 0)], "straw")
    with b.at(0, .03, 1.86, 0, pi): pot(b, .135, .30, .06, .08)   # testa: matka capovolta con faccia dipinta
    with b.col((.93, .90, .80)):
        for s in (-1, 1): ball(b, "paint", s * .048, -.090, 1.735, .022, 9, 3)
    with b.col((.03, .03, .03)):
        for s in (-1, 1): ball(b, "paint", s * .048, -.109, 1.733, .010, 7, 2)
        b.tube("matte", [(-.055 + i * .0138, -.112 + .012 * abs(i - 4) / 4, 1.655 + .0016 * (i - 4)**2) for i in range(9)], .005, 5)
    return b

def gulli():
    """Dang: 1,4 m, impugnatura all'origine, asta verso l'alto (+Y glTF)."""
    b = B(81)
    with b.col((.62, .44, .24)):
        z = [-.14, -.135, .1, .13, .16, .42, .45, .48, .76, .79, .82, 1.08, 1.11, 1.14, 1.255, 1.26]; b.tube("wood", [(.004 * sin(q * 4), .003 * cos(q * 5), q) for q in z], [.012, .0165, .0165, .019, .0165, .0165, .019, .0165, .017, .0195, .017, .0175, .020, .0175, .018, .013], 10)
    with b.col((.55, .42, .18)):
        for q in (-.12, 1.20): b.tube("metal", [(.004 * sin(q * 4), 0, q), (.004 * sin(q * 4 + .1), 0, q + .045)], .0195, 10)
    for i in range(5): b.tube("jute", [(.018 * cos(a), .018 * sin(a), -.05 + i * .02 + .02 * j / 8) for j in range(9) for a in [2 * pi * j / 8]], .0035, 4, False)
    return b

def debris_brick():
    b = B(82)
    with b.col((.58, .24, .13)): b.box("matte", -.115, .115, -.055, .055, 0, .07, .006)
    with b.col((.62, .58, .50)): b.quad("matte", (-.085, -.035, .0706), (.07, -.042, .0706), (.082, .03, .0706), (-.07, .038, .0706))   # resto di malta
    return b

def debris_plaster():
    b = B(83)
    for x, y, r, rz in ((0, 0, .13, 0), (.17, .08, .07, 1), (-.14, .12, .055, 2), (.08, -.15, .045, 4)):
        n = 9; P = [(r * q * cos(a), r * q * sin(a) * .8) for i in range(n) for a in [2 * pi * i / n] for q in [b.rng.uniform(.65, 1.15)]]; t = .022
        with b.at(x, y, 0, rz, .10 if r > .1 else 0):
            with b.col((.80, .72, .55)): b.add([(0, 0, t + .004)] + [(p, q, t) for p, q in P], [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], "matte")
            with b.col((.50, .45, .38)): b.add([(p * 1.08, q * 1.08, 0) for p, q in P] + [(p, q, t) for p, q in P], [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], "matte")
    return b

def crack_decal():
    b = B(84); b.quad("crack", (-.5, 0, -.5), (.5, 0, -.5), (.5, 0, .5), (-.5, 0, .5), uv=(0, 0, 1, 1)); return b

# ---------- matrimonio ----------
RED, GOLDC, FUC = (.62, .05, .05), (.95, .62, .10), (.75, .08, .35)
MARI = [(1, .48, .02), (1, .68, .04), (.95, .35, .01)]

def cloth(b, mat, f, nu, nv, uv=None):
    """Telo da funzione f(u,v) con u,v in 0..1; il lato visibile e' quello con u a destra e v in alto."""
    n = nu + 1; vs = [f(i / nu, j / nv) for j in range(nv + 1) for i in range(n)]; q = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(nv) for i in range(nu)]
    b.add(vs, q, mat, uv and [[uv(k % n / nu, k // n / nv) for k in f2] for f2 in q])

def flower(b, x, y, z, r, c=None):
    with b.col(c or b.rng.choice(MARI)): ball(b, "matte", x, y, z, r, 7, 2, .75, b.rng.random() * 6)

def pleats(b, x0, x1, z0, z1, y, mat="matte", amp=.025, per=.13, pinch=0, back=False):
    """Tenda a pieghe sul piano xz; pinch = quanto si stringe a meta' altezza."""
    nu = max(4, round((x1 - x0) / per * 4)); w = x1 - x0
    def f(u, v): k = 1 - pinch * sin(pi * min(1, v * 1.1))**2; return (x0 + u * w * k, y + amp * sin(u * w / per * 2 * pi), z0 + (z1 - z0) * v)
    cloth(b, mat, f, nu, 5 if pinch else 1)
    if back: cloth(b, mat, lambda u, v: f(1 - u, v), nu, 5 if pinch else 1)

def shamiana():
    b = B(32); X, Y = 6, 4.5; PX = (-6, -2, 2, 6)
    def top(u, v):
        x, y = (u * 2 - 1) * X, (v * 2 - 1) * Y; t = max(abs(x) / X, abs(y) / Y) ; ridge = 3.62 - .72 * (abs(y) / Y)**1.15 - .10 * (abs(x) / X)**3
        sag = .13 * abs(sin(pi * (x + 6) / 4)) * (abs(y) / Y)**2 + .10 * abs(sin(pi * (y + 4.5) / 4.5)) * (abs(x) / X)**4 + .06 * abs(sin(pi * (x + 6) / 4)); return (x, y, ridge - sag)
    cloth(b, "shamiana_cloth", top, 24, 16, lambda u, v: (u * 6, v * 4.5))
    for k, (p, q) in b.sides(-X, X, -Y, Y).items():   # mantovana smerlata
        L = (V(q) - V(p)).length; m = int(L / .5); n = m * 6; pt = lambda t: V(p).lerp(V(q), t)
        def edge(t): a = pt(t); return top((a.x / X + 1) / 2, (a.y / Y + 1) / 2)
        def f(u, v): e = edge(u); s2 = abs(sin(pi * u * m)); return (e[0] * 1.004, e[1] * 1.004, e[2] + .01 - (1 - v) * (.20 + .17 * s2**.7))
        cloth(b, "shamiana_cloth", f, n, 1, lambda u, v: (u * L / 2, .25 + v * .125))
    posts = [(x, y) for x in PX for y in (-Y, Y)] + [(-X, 0), (X, 0)]
    for i, (x, y) in enumerate(posts):   # pali fasciati di stoffa
        h = top((x / X + 1) / 2, (y / Y + 1) / 2)[2]; px, py = x * .992, y * .99
        with b.col(RED): b.lathe("matte", [(.05, 0), (.05, h)], 7, px, py)
        with b.col(GOLDC): b.tube("matte", [(px + .053 * cos(t), py + .053 * sin(t), .1 + (h - .2) * k / 12) for k in range(13) for t in [k * pi / 2.2]], .018, 4, False); b.lathe("matte", [(.12, 0), (.12, .06), (.05, .09)], 8, px, py)
        b.coll(px - .12, px + .12, py - .12, py + .12, 3)
        # drappo legato al palo
        inw = [s for s in (-1, 1) if abs(x + s) <= X and abs(y) > 1]
        for s in inw:
            def f(u, v): w = .10 + .75 * abs(v - .42)**1.3 * (1.5 if v > .42 else .9); return (px + s * (.05 + u * w), py - (.05 if y > 0 else -.05) + .03 * sin(u * 3.5 * pi), .12 + (h - .25) * v)
            with b.col(RED if i % 2 else (.90, .55, .06)): cloth(b, "drape", f, 7, 6)
        for t in range(3): a = t * 2 * pi / 3; flower(b, px + .13 * cos(a), py + .11 * sin(a), .12 + (h - .25) * .42, .045)
    for y in (-Y, 0, Y):
        with b.col((.5, .35, .2)): b.tube("wood", [(x, y * .99, top((x / X + 1) / 2, (y / Y + 1) / 2)[2] - .03) for x in (-5.95, -4, -2, 0, 2, 4, 5.95)], .025, 5, False)
    with b.col(GOLDC): b.lathe("paint", [(.05, 3.05), (.20, 3.1), (.26, 3.2), (.05, 3.4), (.01, 3.6)], 12)
    b.lathe("lamp_glow", [(.001, 2.98), (.10, 3.0), (.13, 3.08), (.05, 3.1)], 12)
    for x in (-4, 4): b.lathe("lamp_glow", [(.001, 3.05), (.08, 3.08), (.09, 3.16), (.02, 3.22)], 10, x, 0)
    return b

def stage():
    b = B(33); X, Y, h = 2.5, 1.25, .45; IV = (.93, .88, .78)
    with b.col((.50, .03, .05)): b.box("matte", -X, X, -Y, Y, h - .06, h, .012); b.box("matte", -.7, .7, -Y - .62, -Y - .02, 0, .15, .01); b.box("matte", -.7, .7, -Y - .32, -Y - .02, .15, .30, .01)
    with b.col(GOLDC):
        for p, q in list(b.sides(-X, X, -Y, Y).values()):
            with b.frame(p, q): pleats(b, 0, (V(q) - V(p)).length, .01, h - .06, -.015, amp=.018, per=.3)
    with b.col((.5, .5, .5)): [b.tube("metal", [(x, Y - .1, h), (x, Y - .1, 3.2)], .025, 6) for x in (-X + .05, X - .05)]; b.tube("metal", [(-X + .05, Y - .1, 3.2), (X - .05, Y - .1, 3.2)], .025, 6)
    with b.col(IV): pleats(b, -X + .05, X - .05, h, 3.2, Y - .14, amp=.03, per=.35); cloth(b, "matte", lambda u, v: (X - .05 - u * (2 * X - .1), Y - .08, h + v * 2.75), 1, 1)
    with b.col(FUC):
        pleats(b, -X + .03, -X + .95, h, 3.22, Y - .22, amp=.035, per=.15, pinch=.55)
        cloth(b, "matte", lambda u, v: (X - .03 - (1 - u) * .92 * (1 - .55 * sin(pi * min(1, v * 1.1))**2), Y - .22 + .035 * sin((1 - u) * .92 / .15 * 2 * pi), h + 2.77 * v), 24, 5)
    PAL = [(1, .48, .02), (1, .68, .04), (.80, .03, .06), (.95, .90, .85), (.85, .25, .40)]
    for i in range(24):   # arco di fiori sullo sfondo
        a = pi * i / 23; flower(b, 1.35 * cos(a) + b.rng.uniform(-.04, .04), Y - .26 + b.rng.uniform(-.03, .03), h + .9 + 1.45 * sin(a) + b.rng.uniform(-.04, .04), b.rng.uniform(.10, .15), PAL[i % 5])
        if i % 2: flower(b, 1.22 * cos(a), Y - .25, h + .9 + 1.32 * sin(a), .08, PAL[(i + 2) % 5])
    for s in (-1, 1):
        for i in range(7): flower(b, s * 1.36 + b.rng.uniform(-.06, .06), Y - .26, h + .08 + i * .13, .09, PAL[(i * 2) % 5])
        for i in range(7): a = i * 2.4; flower(b, s * 2.1 + .13 * cos(a) * (i % 3) / 2, -.75 + .13 * sin(a) * (i % 3) / 2, h + .72 + .04 * (9 - i) / 2, .075, PAL[i % 5])   # vasi
        b.lathe("gold", [(.13, h), (.06, h + .06), (.05, h + .35), (.13, h + .6), (.15, h + .66), (.001, h + .64)], 12, s * 2.1, -.75)
    for i in range(17): x = -X + .1 + i * (2 * X - .2) / 16; flower(b, x, Y - .22, 3.18 - .10 * abs(sin(i * pi / 4)), .075, MARI[i % 3])
    # divano a due posti
    with b.at(0, .25, h):
        with b.col((.50, .03, .08)): b.box("matte", -.72, .72, -.32, .30, .22, .32, .03); [b.box("matte", s * .345 - .33, s * .345 + .33, -.34, .22, .32, .46, .05) for s in (-1, 1)]; b.box("matte", -.70, .70, .20, .34, .32, .98, .06); [b.box("matte", s * .74 - .085, s * .74 + .085, -.34, .30, .24, .66, .06) for s in (-1, 1)]
        b.tube("gold", [(-.76, .27, .60), (-.74, .27, .98), (-.45, .27, 1.03), (-.2, .27, 1.10), (0, .27, 1.18), (.2, .27, 1.10), (.45, .27, 1.03), (.74, .27, .98), (.76, .27, .60)], .028, 6)
        for s in (-1, 1): b.tube("gold", [(s * .74, -.36, .02), (s * .74, -.37, .25), (s * .74, -.36, .66), (s * .74, .1, .68)], .026, 5); b.tube("gold", [(s * .70, .28, .0), (s * .70, .27, .25)], .024, 5); ball(b, "gold", s * .74, -.37, .68, .04, 8, 3)
        b.box("gold", -.72, .72, -.345, -.32, .20, .25, .008)
        for s in (-1, 1):
            with b.col(GOLDC), b.at(s * .42, .10, .62, s * .15, radians(-12)): b.box("matte", -.17, .17, -.05, .05, -.16, .16, .045)
    b.coll(-X, X, -Y, Y, h); b.coll(-.7, .7, -Y - .62, -Y - .32, .15); b.coll(-.7, .7, -Y - .32, -Y, .3); b.coll(-X, X, Y - .3, Y, 3.2); b.coll(-.82, .82, -.12, .6, 1.4); return b

def chair_wedding():
    b = B(34)
    for s in (-1, 1): b.tube("gold", [(s * .19, -.19, 0), (s * .18, -.18, .44)], .013, 7); b.tube("gold", [(s * .18, .20, 0), (s * .175, .18, .44), (s * .17, .215, .92)], .013, 7); b.tube("gold", [(s * .185, -.185, .2), (s * .178, .19, .2)], .008, 5, False)
    for y in (-.185, .19): b.tube("gold", [(-.185, y, .24), (.185, y, .24)], .008, 5, False)
    for z in (.62, .76, .90): b.tube("gold", [(-.172, .19 + (z - .44) * .07, z), (0, .205 + (z - .44) * .07, z + .01), (.172, .19 + (z - .44) * .07, z)], .010, 6, False)
    for i in range(5): x = -.115 + i * .0575; b.tube("gold", [(x, .183, .46), (x, .205, .62)], .007, 5, False); b.tube("gold", [(x, .212, .76), (x, .223, .90)], .007, 5, False)
    b.box("gold", -.205, .205, -.205, .205, .425, .45, .012)
    with b.col((.60, .05, .08)): b.box("matte", -.195, .195, -.20, .18, .45, .50, .022)
    return b

def tray(b, x, y, z, r=.2):
    b.lathe("steel", [(.001, z + .002), (r * .85, z + .003), (r, z + .028), (r * 1.02, z + .03), (r, z + .022), (r * .86, z)], 20, x, y)

def table_food():
    b = B(35); X, Y, h = 1.1, .42, .78
    with b.col((.93, .90, .84)): b.box("matte", -X, X, -Y, Y, h - .03, h, .012)
    with b.col((.62, .05, .07)):
        for p, q in list(b.sides(-X, X, -Y, Y).values()):
            with b.frame(p, q): pleats(b, 0, (V(q) - V(p)).length, .02, h - .02, -.01, amp=.014, per=.13)
    with b.col(GOLDC): [b.box("matte", *a, h - .10, h - .03, .004, 3) for a in ((-X - .03, X + .03, -Y - .032, -Y - .022), (-X - .032, -X - .022, -Y - .03, Y + .03), (X + .022, X + .032, -Y - .03, Y + .03))]
    # laddoo a piramide
    tray(b, -.80, -.12, h, .19)
    for n, z, r0 in ((9, .035, .125), (5, .078, .07), (1, .118, 0)):
        for i in range(n):
            a = 2 * pi * i / n + z * 20
            with b.col((1, .52, .06)): ball(b, "grain", -.80 + r0 * cos(a), -.12 + r0 * sin(a), h + z, .027, 7, 3)
    with b.col((1, .52, .06)): [ball(b, "grain", -.80 + .055 * cos(a), -.12 + .055 * sin(a), h + .035, .027, 7, 3) for a in (0, 2.1, 4.2)]
    # jalebi: spirali
    tray(b, -.34, -.12, h, .19)
    with b.col((1, .42, .02)):
        for i in range(8):
            a = i * 2.4; d = .115 if i < 5 else .05; cx, cy, z = -.34 + d * cos(a), -.12 + d * sin(a), h + .012 + .016 * (i // 5 + i % 2 * .6)
            b.tube("paint", [(cx + (.008 + .0042 * k) * cos(k * .8 + i), cy + (.008 + .0042 * k) * sin(k * .8 + i), z + .003 * sin(k)) for k in range(12)], .0065, 4, False)
    # scaldavivande e ciotole
    for x, c in ((.22, (.70, .28, .05)), (.80, (.16, .28, .08))):
        b.box("steel", x - .24, x + .24, -.14, .20, h + .12, h + .20, .015)
        for sx in (-.2, .2):
            for sy in (-.11, .17): b.tube("steel", [(x + sx, sy, h), (x + sx, sy, h + .13)], .008, 5, False)
        with b.col(c): cloth(b, "paint", lambda u, v: (x - .22 + .44 * u, -.12 + .30 * v, h + .203 + .012 * noise.noise((u * 7, v * 5, x))), 8, 6)
        with b.at(x, .20, h + .20, 0, radians(-68)):   # coperchio aperto
            R = [[(-.24, .32 * v0, .0 + .10 * sin(pi * v0)), (.24, .32 * v0, .10 * sin(pi * v0))] for v0 in [i / 8 for i in range(9)]]; b.add([p for r in R for p in r], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(8)] + [(2 * i + 2, 2 * i + 3, 2 * i + 1, 2 * i) for i in range(8)], "steel"); b.tube("steel", [(-.08, .16, .10), (-.08, .16, .14), (.08, .16, .14), (.08, .16, .10)], .007, 5)
        with b.col((1, .45, .08)): b.lathe("lamp_glow", [(.02, h + .05), (.012, h + .07), (.001, h + .10)], 6, x, .03); b.lathe("steel", [(.03, h), (.03, h + .05), (.001, h + .05)], 8, x, .03)
    for i in range(9): b.lathe("steel", [(.06, h + i * .007), (.095, h + .008 + i * .007), (.096, h + .010 + i * .007), (.001, h + .004 + i * .007)], 12, -.98 + .02 * sin(i), .26)
    for i in range(5): b.lathe("steel", [(.022, h), (.032, h + .10), (.030, h + .10), (.02, h + .02), (.001, h + .02)], 10, -.72 + i * .085, .30)
    b.coll(-X, X, -Y, Y, h); return b

def dhol():
    """Origine al centro del tamburo, asse lungo X."""
    b = B(36); L, rc, re = .30, .205, .165
    with b.at(0, 0, 0, 0, 0, pi / 2):
        with b.col((.50, .24, .10)): b.lathe("wood", [(re, -L), (re + .025, -L * .6), (rc, -L * .15), (rc, L * .15), (re + .025, L * .6), (re, L)], 26)
        for s in (-1, 1):
            with b.col((.88, .80, .66)): P = [(.001, s * (L + .012)), (re - .01, s * (L + .010)), (re + .008, s * L)]; b.lathe("matte", P[::-1] if s > 0 else P, 26)
            with b.col((.12, .09, .07)):
                if s > 0: b.lathe("matte", [(.06, L + .0125), (.001, L + .0145)], 18)
            with b.col((.60, .05, .05)): b.tube("matte", [((re + .010) * cos(a), (re + .010) * sin(a), s * (L - .012)) for a in [2 * pi * i / 26 for i in range(27)]], .014, 6, False)
        n = 14
        R = lambda z: re + .004 + (rc - re) * (1 - (z / L)**2)
        for i in range(n):   # tiranti a zigzag
            for d in (0, 1):
                a0, a1 = 2 * pi * (i + d) / n, 2 * pi * (i + .5) / n; b.tube("jute", [(R(z) * 1.01 * cos(a), R(z) * 1.01 * sin(a), z) for t in (0, .33, .67, 1) for z, a in [((-1 + 2 * t) * (L - .02), a0 + (a1 - a0) * t)]], .0048, 4, False)
            a = 2 * pi * (i + .25) / n; z = L * .55
            with b.col((.85, .65, .2)): b.tube("paint", [(R(z) * 1.03 * cos(a), R(z) * 1.03 * sin(a), z - .015), (R(z) * 1.03 * cos(a), R(z) * 1.03 * sin(a), z + .015)], .009, 5, False)
        for z, c in ((0, (.75, .06, .05)), (.045, GOLDC), (-.045, GOLDC)):
            with b.col(c): b.lathe("matte", [(R(z) + .003, z - .02), (R(z) + .006, z), (R(z) + .003, z + .02)], 26)
    # tracolla: nastro ad arco sopra il tamburo (passa sul collo)
    with b.col((.62, .05, .06)):
        b.tube("matte", [((L - .02) * cos(a), .23 * sin(a), re + .47 * sin(a)) for a in [pi * i / 16 for i in range(17)]], .012, 6)
    for s in (-1, 1):
        for i, c in enumerate(((.75, .06, .05), GOLDC, (.05, .35, .15))):   # nappe
            with b.col(c): b.lathe("matte", [(.004, re - .03), (.022, re - .06 - .02), (.026, re - .17), (.001, re - .17)][::-1], 7, s * (L + .025) , .05 * (i - 1) - 0)
    return b

def jaago():
    """Gagar d'ottone con diyas accese; origine alla base, si porta sul capo."""
    b = B(37)
    with b.col(RED): b.tube("matte", [(.085 * cos(a), .085 * sin(a), .02) for a in [2 * pi * i / 16 for i in range(17)]], .022, 7, False)
    b.lathe("gold", [(.05, .02), (.10, .045), (.155, .11), (.165, .165), (.14, .225), (.085, .262), (.06, .285), (.058, .31), (.085, .335), (.09, .342), (.08, .345), (.001, .34)], 24)
    b.lathe("gold", [(.05, .335), (.20, .355), (.215, .37), (.21, .375), (.05, .36)], 24)
    with b.col((.90, .82, .66)): b.lathe("matte", [(.19, .366), (.15, .39), (.10, .43), (.05, .455), (.001, .46)], 18, wob=.04)
    def diya(x, y, z, k=1):
        with b.col((.55, .24, .12)): b.lathe("matte", [(.012 * k, z), (.026 * k, z + .010 * k), (.030 * k, z + .018 * k), (.026 * k, z + .018 * k), (.001, z + .011 * k)], 8, x, y)
        b.lathe("lamp_glow", [(.002, z + .014 * k), (.0085 * k, z + .027 * k), (.006 * k, z + .042 * k), (.0008, z + .064 * k)], 6, x, y)
    for i in range(11): a = 2 * pi * i / 11; diya(.178 * cos(a), .178 * sin(a), .372)
    for i in range(6): a = 2 * pi * i / 6 + .3; diya(.105 * cos(a), .105 * sin(a), .425)
    diya(0, 0, .457, 1.4)
    for i in range(22): a = 2 * pi * i / 22; flower(b, .163 * cos(a), .163 * sin(a), .20 - .012 * (i % 2), .016)
    for i in range(10):   # nappe lungo il bordo
        a = 2 * pi * (i + .5) / 10
        with b.col([RED, (.05, .35, .15), FUC][i % 3]): b.tube("matte", [(.212 * cos(a), .212 * sin(a), .365), (.214 * cos(a), .214 * sin(a), .33), (.214 * cos(a), .214 * sin(a), .27)], [.003, .008, .011], 5)
    return b

def light_string():
    """6 m lungo X; origine a meta' della retta tra i due attacchi (z=0), freccia 0,55 m."""
    b = B(38); f = lambda t: (-3 + 6 * t, 0, -.55 * (1 - (2 * t - 1)**2))
    with b.col((.04, .10, .05)): b.tube("matte", [f(i / 24) for i in range(25)], .006, 4, False)
    for i in range(24):
        x, y, z = f((i + .5) / 24)
        with b.col((.04, .10, .05)): b.tube("matte", [(x, 0, z + .004), (x, 0, z - .035)], .011, 6)
        ball(b, "lamp_glow" + ("__red", "__yellow", "__green", "", "__blue")[i % 5], x, 0, z - .065, .028, 8, 4, 1.25)
    return b

def marigold_garland():
    """Toran 2 m lungo X, appeso: filo a z=0, pendenti verso il basso."""
    b = B(39); f = lambda t: (-1 + 2 * t, 0, -.05 * abs(sin(4 * pi * t)))
    for i in range(41): x, y, z = f(i / 40); flower(b, x, y, z, .03, MARI[i % 3])
    for k in range(9):
        x, _, z = f(k / 8 if k in (0, 8) else k / 8); n = 9 if k % 4 == 0 else 5 + k % 2
        for i in range(n): flower(b, x + b.rng.uniform(-.004, .004), 0, z - .05 - i * .046, .026, (.95, .92, .86) if i % 4 == 3 else MARI[(i // 2) % 3])
        with b.col((.06, .22, .04)):   # foglie di mango in fondo
            zz = z - .05 - n * .046
            for s in (-1, 0, 1): c = V((x, 0, zz + .02)); d = V((s * .035, 0, -.10)); e = V((.014, -.006, s * .005)); b.add([c, c + d * .5 - e, c + d, c + d * .5 + e], [(0, 1, 2, 3), (3, 2, 1, 0)], "matte")
    return b

def mithai_box():
    b = B(40); X, Y, h = .14, .10, .055
    with b.col((.70, .05, .10)):
        b.box("paint", -X, X, -Y, Y, 0, .003, 0)
        for a in ((-X, X, -Y, -Y + .003), (-X, X, Y - .003, Y), (-X, -X + .003, -Y, Y), (X - .003, X, -Y, Y)): b.box("paint", *a, 0, h, .001)
        with b.at(0, Y, h, 0, radians(68)): b.box("paint", -X - .002, X + .002, 0, 2 * Y, 0, .003, .001); [b.box("paint", *a, -.018, 0, 0) for a in ((-X - .002, X + .002, 2 * Y - .003, 2 * Y), (-X - .002, -X + .001, 0, 2 * Y), (X - .001, X + .002, 0, 2 * Y))]
    with b.at(0, Y, h, 0, radians(68)), b.col(GOLDC): b.quad("paint", (-.10, .03, .0036), (.10, .03, .0036), (.10, .17, .0036), (-.10, .17, .0036))
    for i in range(6):
        for j in range(4):
            x, y = -.113 + i * .0452, -.072 + j * .048; k = (i + j) % 3
            if (i // 2) % 2 == 0:
                with b.col([(.94, .90, .80), (.45, .58, .24), (.92, .68, .42)][k]), b.at(x, y, .004, pi / 4 * 0): b.box("matte", -.018, .018, -.019, .019, 0, .026, .003)
                with b.col((.85, .86, .88)): b.quad("steel", (x - .012, y - .012, .0305), (x + .012, y - .012, .0305), (x + .012, y + .012, .0305), (x - .012, y + .012, .0305))
            else:
                with b.col((1, .52, .06)): ball(b, "grain", x, y, .024, .021, 8, 3)
    return b

WED = dict(shamiana=shamiana, stage=stage, chair_wedding=chair_wedding, table_food=table_food, dhol=dhol, jaago=jaago, light_string=light_string, marigold_garland=marigold_garland, mithai_box=mithai_box)
ALLP = dict(manji=manji, nalka=nalka, gohara=gohara, tuuri_kup=tuuri_kup, toka=toka, chaati_madhani=chaati_madhani, matka=matka, tandoor_chulha=tandoor_chulha, sack=sack_one, sack_pile=sack_pile, power_pole=power_pole,
            transformer=transformer, milk_can=milk_can, lassi_glass=lassi_glass, kahi=kahi, daati=daati, bricks_pile=bricks_pile, signboard=signboard, grain_heap=grain_heap, for_sale=for_sale, tyre_tractor=tyre_tractor, tyre_small=tyre_small, tyre_stack=tyre_stack, crate=crate, drum=drum, hay_bale=hay_bale, fence_wood=fence_wood, scarecrow=scarecrow, gulli=gulli, matka_broken=matka_broken, crate_broken=crate_broken, debris_brick=debris_brick, debris_plaster=debris_plaster, crack_decal=crack_decal, tank_tractor=tank_tractor, tank_plane=tank_plane, tank_football=tank_football, tank_eagle=tank_eagle) | WED

if __name__ == "__main__":
    main(ALLP, {k: 0 for k in ALLP} | dict(gohara=.04, tuuri_kup=.05, tandoor_chulha=.015), "props.glb", lambda n: 6000 if n in WED else 2500 if n.startswith("tank_") else 4000, "buildings-colliders.json")
