"""Veicoli del traffico. Genera public/models/traffic.glb con gli strumenti di vehicles.py.
Uso: Blender -b --factory-startup --python tools/blender/traffic.py [-- nome1,nome2|all out.glb cartella_anteprime risoluzione]

Stesse convenzioni: si modella con x=destra, y=avanti, z=alto, poi rotazione di 180 gradi (fronte -Y in Blender, +Z in glTF).
Origine a terra, a meta' fra gli assi; ganna_load ha l'origine del rimorchio (gancio). Ruote: <nome>_wheel_*, asse x. Guidatore: <nome>_seat.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import random, numpy as np, vehicles as veh
from vehicles import *

FONT = 'font-family="Gurmukhi MN" font-weight="bold" text-anchor="middle"'
UV = lambda x0, y0, x1, y1: (x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024)
XS = [-1, -.85, -.5, 0, .5, .85, 1]
LIMIT = {'bus': 9000, 'truck': 9000, 'combine': 9000}          # gli altri 6000


def flower(x, y, r, c, k=8, c2='#f4c224'):
    return f'<g transform="translate({x} {y})">' + ''.join(f'<ellipse cy="{-r*.62}" rx="{r*.25}" ry="{r*.40}" fill="{c}" transform="rotate({360*i/k})"/>' for i in range(k)) + f'<circle r="{r*.27}" fill="{c2}"/></g>'


def zigzag(y, h, bg, fg, step=32):
    return f'<rect y="{y}" width="1024" height="{h}" fill="{bg}"/>' + ''.join(f'<path d="M{x} {y} l{step/2} {h} l{step/2} {-h}z" fill="{fg}"/>' for x in range(0, 1024, step))


def glass():
    if 'tf_glass' in bpy.data.materials: return bpy.data.materials['tf_glass']
    m = plain('tf_glass', (.10, .13, .13), .05); m.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .35; m.surface_render_method = 'BLENDED'; return m


def lens(): return plain('headlight', (.72, .74, .72), .06, .35)


def side(d, sx, y0, y1, x, z0, z1, m, uv):
    """Decalco sulla fiancata sx (y0<y1), leggibile da fuori."""
    a, b = (y0, y1) if sx > 0 else (y1, y0); d.decal((sx * x, a, z0), (0, b - a, 0), (0, 0, z1 - z0), m, uv)


def wheel(name, c, r, w, rim, M, disc, seg=26, dual=0.):
    """Ruota a disco economica; dual = distanza verso l'interno della gemella (ruota destra)."""
    g = G(name, c)
    for dx in ((0, -dual) if dual else (0,)):
        g.lathe([(rim, .38 * w), (rim + .6 * (r - rim), .5 * w), (r * .97, .44 * w), (r, .26 * w), (r, -.26 * w), (r * .97, -.44 * w), (rim + .6 * (r - rim), -.5 * w), (rim, -.38 * w)], V(c) + V((dx, 0, 0)), (1, 0, 0), M['rubber'], seg, True)
    g.lathe([(rim * 1.02, -.36 * w), (rim * 1.02, .40 * w), (rim * .90, .38 * w), (rim * .84, .05 * w), (rim * .45, .16 * w), (rim * .36, .34 * w)], c, (1, 0, 0), disc, seg)
    for i in range(6):
        a = TAU * i / 6; p = V(c) + V((.11 * w, cos(a) * rim * .62, sin(a) * rim * .62)); g.box(p, (.05 * w + .02, rim * .11, rim * .11), M['iron'], 0)
    return g


def spoked(name, c, r, w, rim, M):
    g = G(name, c); c = V(c)
    g.lathe([(rim, .4 * w), (r - .3 * w, .5 * w), (r, 0), (r - .3 * w, -.5 * w), (rim, -.4 * w)], c, (1, 0, 0), M['rubber'], 34, True)
    g.lathe([(rim + .004, .4 * w), (rim - .014, .2 * w), (rim - .014, -.2 * w), (rim + .004, -.4 * w)], c, (1, 0, 0), M['chrome'], 34, True)
    g.cyl(c - V((.045, 0, 0)), c + V((.045, 0, 0)), .024, M['steel'], 10)
    for i in range(18):
        a = TAU * i / 18; b = a + (.6 if i % 4 < 2 else -.6); s = .035 if i % 2 else -.035
        p, q = c + V((s, cos(b) * .022, sin(b) * .022)), c + V((0, cos(a) * (rim - .01), sin(a) * (rim - .01))); u, v, _ = basis(q - p)
        g.loft([[e + (u * cos(TAU * j / 3) + v * sin(TAU * j / 3)) * .0022 for j in range(3)] for e in (p, q)], M['chrome'], caps=False)
    return g


def finish(g, d, wheels, twins, res, seat):
    """Cuoce corpo+ruote e decalchi in due atlanti, unisce, aggancia ruote e sedile. twins: (nome, x, y, sorgente)."""
    n = g.name; o, a, ws = g.obj(), d.obj(), [w.obj() for w in wheels]
    bake([o, *ws], n, res, vis=[a]); bake([a], n + '_art', res, vis=[o])
    select([o, a]); bpy.ops.object.join()
    for w in ws: parent_to(w, o)
    for name, x, y, i in twins: twin(ws[i], f'{n}_wheel_{name}', (x, y, wheels[i].pivot.z), o)
    empty(n + '_seat', seat, o); return o


def arch(yc, zc, R, a0=pi, a1=0., n=8): return [(yc + R * cos(a0 + (a1 - a0) * i / n), zc + R * sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def sack(g, c, s, m, rot=0): g.box(c, s, m, min(s) * .36, (0, 0, rot), 2)


# ---------------------------------------------------------------- corriera
def bus(res):
    M = lib(); bk, st, cr, ir = M['black'], M['steel'], M['chrome'], M['iron']; gl = glass()
    wt = mat('bus_white', (.60, .61, .58), .4, dust=.65, wear=.45, wearcol=(.20, .11, .06)); bl = mat('bus_blue', (.018, .13, .42), .38, dust=.55, wear=.45, wearcol=(.35, .34, .32))
    inn = mat('bus_in', (.22, .30, .32), .6, dust=.4); se = mat('bus_seat', (.05, .10, .20), .6, dust=.45); sk = mat('sack', (.42, .32, .18), .95, dust=.5)
    art = svg('bus', f'''<rect width="1024" height="128" fill="#1d5aa6"/><rect y="10" width="1024" height="8" fill="#f2efe2"/><rect y="110" width="1024" height="8" fill="#f2efe2"/><text x="512" y="98" font-size="92" {FONT} fill="#f6f2e2">ਪੰਜਾਬ</text>
      <rect y="128" width="1024" height="128" fill="#1d5aa6"/><rect y="138" width="1024" height="8" fill="#f2efe2"/><rect y="238" width="1024" height="8" fill="#f2efe2"/><path d="M0 192 h300 l40 -26 h344 l40 26 h300" fill="none" stroke="#f2efe2" stroke-width="9"/>
      <rect y="256" width="1024" height="170" fill="#14181c"/><text x="512" y="385" font-size="130" {FONT} fill="#f4c224">ਜਲੰਧਰ — ਪਿੰਡ</text>
      <rect y="430" width="512" height="110" fill="#e8b90f"/><text x="256" y="512" font-size="78" text-anchor="middle" font-family="Helvetica" font-weight="bold" fill="#111">PB 08 G 1147</text>
      <rect x="512" y="430" width="512" height="110" fill="#f2efe2"/><text x="768" y="506" font-size="58" text-anchor="middle" font-family="Georgia" font-weight="bold" fill="#a81f17">HORN PLEASE</text>''')
    da = mat('bus_art', (.5, .5, .5), .42, img=art, dust=.5, wear=.35, wearcol=(.3, .3, .3)); DENSITY.update(bus_white=1., bus_blue=.8, bus_in=.3, bus_seat=.35, sack=.6)
    g, d = G('bus'), G('bus_dec'); W, Y0, Y1, AX, R = 1.2, -5.25, 3.62, 2.5, .48
    # fiancate: a sinistra due porte aperte
    segs = {1: [(Y0, Y1, (-AX, AX))], -1: [(Y0, -4.45, ()), (-3.65, .95, (-AX,)), (1.70, Y1, (AX,))]}
    pil = {1: [Y0 + .04 + (Y1 - Y0 - .08) * i / 10 for i in range(11)], -1: [Y0 + .04, -4.49, -3.61, -2.72, -1.81, -.89, .03, .91, 1.74, 2.7, Y1 - .04]}
    for sx in (-1, 1):
        for y0, y1, ar in segs[sx]:
            g.prism([(y0, .50)] + [p for a in ar for p in arch(a, .50, .60)] + [(y1, .50), (y1, 1.14), (y0, 1.14)], sx * (W - .035), sx * W, wt, 0)
            g.box((sx * (W - .012), (y0 + y1) / 2, 1.31), (.05, y1 - y0, .34), bl, 0); g.box((sx * (W - .005), (y0 + y1) / 2, 1.49), (.07, y1 - y0, .035), wt, 0)
            if y1 - y0 > 3:
                m = (y0 + y1) / 2; side(d, sx, m - 1.35, m + 1.35, W + .017, 1.15, 1.475, da, UV(0, 0, 1024, 128))
                for a, b in ((y0 + .02, m - 1.35), (m + 1.35, y1 - .02)): side(d, sx, a, b, W + .017, 1.15, 1.475, da, UV(0, 128, 1024, 256))
            else: side(d, sx, y0 + .02, y1 - .02, W + .017, 1.15, 1.475, da, UV(0, 128, 400, 256))
            for a in ar: g.tube([(sx * (W + .004), y, z) for y, z in arch(a, .50, .61)], .018, bk, 6, 1)
        for y in pil[sx]: g.box((sx * (W - .025), y, 1.92), (.05, .075, .88), wt, 0)
        g.box((sx * (W - .02), (Y0 + Y1) / 2, 2.50), (.05, Y1 - Y0, .33), wt, 0); g.box((sx * (W + .008), (Y0 + Y1) / 2, 2.40), (.02, Y1 - Y0, .06), bl, 0); g.box((sx * (W + .02), (Y0 + Y1) / 2, 2.655), (.05, Y1 - Y0, .03), bl, 0)
        for z in (1.68, 1.84):                             # sbarre dei finestrini
            for y0, y1, _ in segs[sx]: g.tube([(sx * (W - .012), y0, z), (sx * (W - .012), y1, z)], .009, st, 4, 1)
    for y0, y1 in ((-4.45, -3.65), (.95, 1.70)):           # gradini, anta ripiegata, corrimano
        for z, x in ((.50, 1.04), (.72, .86)): g.box((-x, (y0 + y1) / 2, z), (.32, y1 - y0, .04), ir, 0)
        g.box((-.88, y0 + .03, 1.50), (.60, .03, 1.70), bl, 0); g.box((-.88, y0 + .05, 1.90), (.44, .012, .60), gl, 0); g.tube([(-1.15, y1 - .06, .80), (-1.23, y1 - .06, 1.0), (-1.23, y1 - .06, 2.0), (-1.15, y1 - .06, 2.1)], .016, cr, 6, 1)
    # frontale
    F = lambda x, z: Y1 + .24 * (1 - abs(x) ** 3) - .10 * max(0, z - 1.5)
    face = lambda zs, m, t=.02: g.sheet([[(W * x, F(x, z), z) for x in XS] for z in zs], t, m)
    face((.50, .95, 1.5), wt); face((2.33, 2.52, 2.70), wt); g.mesh([(W * .97 * x, F(x, z), z) for z in (1.5, 2.33) for x in XS], [(i, i + 1, i + 8, i + 7) for i in range(6)], gl, fix=False)
    for x in (-.99, 0, .99): g.box((W * x, F(x, 1.92) - .01, 1.92), (.06, .07, .88), wt, 0, (6.5, 0, 0))
    cur = lambda e, k=1.: lambda u, v: V((0, .24 * (1 - abs((u * 2 - 1) * k) ** 3) - .24 * (1 - k ** 3) + e, 0))
    d.decal((W, Y1, 1.17), (-2 * W, 0, 0), (0, 0, .30), da, UV(0, 128, 1024, 256), 8, 1, cur(.016)); d.decal((.72, F(.6, 2.36), 2.36), (-1.44, 0, 0), (0, -.030, .27), da, UV(0, 256, 1024, 426), 6, 1, cur(.018, .6))
    g.box((0, F(0, .9) + .01, .90), (1.05, .05, .36), bk, .01)
    for i in range(5): g.box((0, F(0, .9) + .04, .77 + i * .065), (1.0, .02, .018), cr, 0)
    for sx in (-1, 1):
        g.lathe([(.125, -.04), (.125, .03), (.10, .035)], (sx * .80, F(.67, .9), .90), (sx * .12, 1, 0), cr, 18); g.lathe([(.10, .032), (.05, .052), (0, .058)], (sx * .80, F(.67, .9), .90), (sx * .12, 1, 0), lens(), 16)
        g.box((sx * 1.02, F(.85, 1.08) + .01, 1.08), (.12, .05, .07), M['yellow'], .01); g.tube([(sx * 1.16, Y1 + .02, 2.25), (sx * 1.40, Y1 + .22, 2.20), (sx * 1.40, Y1 + .22, 1.75)], .012, bk, 5, 1); g.box((sx * 1.40, Y1 + .21, 1.95), (.19, .04, .32), bk, .015); g.box((sx * 1.40, Y1 + .187, 1.95), (.16, .006, .28), cr, 0)
        g.tube([(sx * .25, F(.2, 1.5) + .03, 1.52), (sx * .62, F(.4, 2.0) + .025, 2.0)], .008, bk, 4, 1)
    g.box((0, Y1 + .27, .56), (2.40, .12, .20), bk, .02); d.decal((.27, Y1 + .335, .50), (-.54, 0, 0), (0, 0, .12), da, UV(0, 430, 512, 540))
    # coda
    B = lambda x: Y0 - .10 * (1 - abs(x) ** 4)
    for zs in ((.50, 1.0, 1.55), (2.28, 2.70)): g.sheet([[(W * x, B(x), z) for x in XS] for z in zs], .02, wt)
    for sx in (-1, 1): g.box((sx * .99, Y0 - .055, 1.92), (.42, .05, .76), wt, 0)
    g.box((0, B(0) + .02, 1.92), (1.58, .012, .74), gl, 0); cb = lambda u, v: V((0, -.10 * (1 - abs(u * 2 - 1) ** 4) - .014, 0))
    d.decal((-W, Y0, 1.17), (2 * W, 0, 0), (0, 0, .30), da, UV(0, 0, 1024, 128), 8, 1, cb); d.decal((-.62, B(0) - .016, .80), (1.24, 0, 0), (0, 0, .26), da, UV(512, 430, 1024, 540)); d.decal((-.27, B(0) - .016, .60), (.54, 0, 0), (0, 0, .12), da, UV(0, 430, 512, 540))
    for sx in (-1, 1): g.box((sx * .98, B(.8) - .01, .96), (.13, .05, .13), M['red'], .012); g.box((sx * .98, B(.8) - .01, .80), (.13, .05, .11), M['yellow'], .012)
    g.box((0, B(0) - .06, .46), (2.3, .09, .12), bk, .012)
    # tetto, portapacchi, scaletta
    ys = (3.80, 3.45, 2.8, 0, -4.6, -5.1, -5.36); Z = lambda x, y: 2.67 + .19 * (1 - abs(x) ** 2.6) - .11 * max(0, (y - 2.8) / 1.) ** 2 - .10 * max(0, (-4.6 - y) / .76) ** 2
    g.sheet([[(1.215 * x, y - (.20 * abs(x) ** 3 if y > 3.6 else 0), Z(x, y)) for x in XS] for y in ys], .02, wt)
    for z in (2.98, 3.14): g.tube([(-.98, 1.9, z), (.98, 1.9, z), (.98, -4.9, z), (-.98, -4.9, z), (-.98, 1.9, z)], .016, st, 6, 1)
    for i in range(7):
        y = 1.88 - i * 1.128; g.box((0, y, 2.925), (1.98, .06, .025), st, 0)
        for sx in (-1, 1): g.tube([(sx * .98, y, 2.70), (sx * .98, y, 3.14)], .014, st, 4, 1)
    for x in (-.6, -.2, .2, .6): g.box((x, -1.5, 2.945), (.07, 6.8, .016), M['iron'], 0)
    for c, s, r in (((-.45, -3.9, 3.12), (.85, .55, .34), 12), ((.42, -3.6, 3.11), (.8, .5, .32), 80), ((-.3, -2.9, 3.10), (.9, .5, .30), -8), ((.35, -.6, 3.10), (.8, .55, .30), 25)): sack(g, c, s, sk, r)
    g.box((.45, -2.6, 3.11), (.75, .45, .30), M['green'], .015, (0, 0, 6)); sack(g, (-.35, .35, 3.08), (.6, .5, .26), M['red'], 14)
    for x in (.42, .80): g.tube([(x, Y0 - .20, .75), (x, Y0 - .20, 2.75), (x, Y0 + .10, 3.12), (x, Y0 + .36, 3.14)], .015, st, 5, 1)
    for i in range(8): g.tube([(.42, Y0 - .20, .90 + i * .26), (.80, Y0 - .20, .90 + i * .26)], .012, st, 4, 1)
    # interni e telaio
    g.box((0, (Y0 + Y1) / 2, .95), (2.3, Y1 - Y0, .04), ir, 0); g.box((0, Y0 + 1.5, .94), (.9, 1., .02), ir, 0)
    for i in range(9):
        y = 1.0 - i * .72 + (.5 if i == 0 else 0)
        for sx, w in ((1, 1.12), (-1, .82)):
            if sx < 0 and (i == 0 or -4.7 < y < -3.4): continue
            x = sx * (1.13 - w / 2); g.box((x, y, 1.38), (w, .40, .10), se, 0); g.box((x, y - .22, 1.66), (w, .07, .56), se, 0); g.box((x, y - .05, 1.15), (w * .7, .05, .36), st, 0)
    g.box((.62, 2.72, 1.36), (.50, .46, .12), se, .02); g.box((.62, 2.47, 1.68), (.48, .08, .56), se, .02); g.box((-.05, 3.05, 1.16), (.62, .85, .42), inn, .04); g.box((0, 3.56, 1.40), (2.2, .26, .16), inn, 0)
    g.ring((.62, 3.20, 1.68), (0, -.55, 1), .23, .013, bk, 18, 4); g.tube([(.62, 3.20, 1.68), (.62, 3.45, 1.2)], .02, bk, 5, 1)
    for sx in (-1, 1): g.box((sx * .42, -.8, .78), (.08, 8.4, .20), ir, 0)
    for y in (AX, -AX): g.cyl((-.95, y, R), (.95, y, R), .06, ir, 8)
    g.lathe([(.10, -.25), (.20, -.10), (.20, .10), (.10, .25)], (0, -AX, R), (1, 0, 0), ir, 12); g.box((.86, .2, .66), (.45, 1.1, .36), bk, .03); g.box((-.86, -.6, .68), (.40, .7, .30), ir, .02)
    wd = M['white']; w = [wheel('bus_wheel_fr', (1.03, AX, R), R, .25, .28, M, wd), wheel('bus_wheel_rr', (1.03, -AX, R), R, .24, .28, M, wd, dual=.29)]
    return finish(g, d, w, [('fl', -1.03, AX, 0), ('rl', -1.03, -AX, 1)], res, (.62, 2.70, 1.42))


# ---------------------------------------------------------------- camion decorato
def truck(res):
    M = lib(); bk, st, cr, ir, red, yel = (M[k] for k in 'black steel chrome iron red yellow'.split()); gl = glass()
    kw = dict(dust=.6, wear=.6, wearcol=(.16, .09, .05)); cab = mat('tk_cab', (.62, .26, .015), .4, **kw); fr = mat('tk_frame', (.34, .03, .02), .45, **kw); wood = mat('tk_wood', (.19, .10, .045), .75, dust=.6, wear=.4, wearcol=(.3, .2, .11)); tarp = mat('tk_tarp', (.10, .15, .10), .85, dust=.8); rope = mat('rope', (.45, .33, .17), .95, dust=.3)
    def frame(x, y, bg, bd, body, w=340, h=256): return f'<g transform="translate({x} {y})"><rect width="{w}" height="{h}" fill="{bd}"/><rect x="18" y="18" width="{w-36}" height="{h-36}" rx="12" fill="{bg}"/><rect x="26" y="26" width="{w-52}" height="{h-52}" rx="8" fill="none" stroke="#f4c224" stroke-width="6"/>{body}</g>'
    leaf = lambda x, y, a: f'<path transform="translate({x} {y}) rotate({a})" d="M0 0 C14 -22 44 -26 70 0 C44 26 14 22 0 0Z" fill="#1d7a3a"/>'
    field = '<rect x="30" y="30" width="280" height="110" fill="#f0a63a"/><circle cx="170" cy="128" r="44" fill="#f6e08a"/><rect x="30" y="132" width="280" height="94" fill="#2c8a3c"/>' + ''.join(f'<path d="M170 132 L{x} 226" stroke="#d8b13a" stroke-width="6"/>' for x in range(40, 310, 38)) + '<path d="M58 132 v-46 h54 v46z" fill="#f4efe0"/><path d="M50 88 l35 -26 l35 26z" fill="#b3201a"/><path d="M262 136 v-52" stroke="#5a3417" stroke-width="9"/><circle cx="262" cy="74" r="30" fill="#1d6a33"/>'
    lotus = ''.join(f'<path transform="translate(170 178) rotate({a})" d="M0 0 C-34 -44 -22 -96 0 -124 C22 -96 34 -44 0 0Z" fill="{c}" stroke="#f4efe0" stroke-width="4"/>' for a, c in ((-72, '#d8447f'), (72, '#d8447f'), (-38, '#e86a9c'), (38, '#e86a9c'), (0, '#f39abb'))) + '<path d="M60 196 q110 40 220 0" stroke="#f4efe0" stroke-width="8" fill="none"/>'
    art = svg('tk', frame(0, 0, '#123f8c', '#b3201a', ''.join(leaf(170, 128, a) for a in (20, 160, 200, 340)) + flower(170, 128, 84, '#e0562a', 12) + ''.join(flower(a, b, 34, '#f4efe0', 8, '#e0562a') for a in (62, 278) for b in (62, 194)))
      + frame(342, 0, '#f0a63a', '#12539c', field) + frame(684, 0, '#0f6a5a', '#b3201a', lotus) + f'''
      <rect y="260" width="1024" height="230" fill="#e8a417"/><rect x="12" y="272" width="1000" height="206" fill="none" stroke="#8f1717" stroke-width="12"/><text x="512" y="380" font-size="92" font-family="Georgia" font-weight="bold" text-anchor="middle" fill="#8f1717">HORN PLEASE</text><text x="512" y="462" font-size="70" {FONT} fill="#123f8c">ਫੇਰ ਮਿਲਾਂਗੇ</text>{flower(88, 375, 56, '#c22318')}{flower(936, 375, 56, '#c22318')}
      <rect y="494" width="1024" height="220" fill="#8f1717"/><rect x="12" y="506" width="1000" height="196" fill="none" stroke="#f4c224" stroke-width="10"/><text x="512" y="655" font-size="150" {FONT} fill="#f4e9c0">ਪੰਜਾਬ</text>{flower(150, 604, 84, '#e8a417', 10, '#f4efe0')}{flower(874, 604, 84, '#e8a417', 10, '#f4efe0')}{flower(300, 604, 48, '#f08bb0')}{flower(724, 604, 48, '#f08bb0')}''' + zigzag(718, 60, '#f4c224', '#b3201a', 64) + zigzag(780, 60, '#12539c', '#f4efe0', 64) + f'''
      <rect y="844" width="512" height="100" fill="#e8b90f"/><text x="256" y="922" font-size="76" text-anchor="middle" font-family="Helvetica" font-weight="bold" fill="#111">PB 10 C 5521</text>
      <rect x="512" y="844" width="512" height="100" fill="#14181c"/>{''.join(f'<path d="M{x} 944 l60 -100 h42 l-60 100z" fill="#f4c224"/>' for x in range(480, 1010, 100))}''')
    da = mat('tk_art', (.5, .5, .5), .42, img=art, dust=.45, wear=.45, wearcol=(.12, .07, .045), grime=.6); DENSITY.update(tk_wood=.5, tk_tarp=.5, tk_cab=.9, tk_frame=.7)
    pan = [UV(0, 0, 340, 256), UV(342, 0, 682, 256), UV(684, 0, 1024, 256)]; HORN, NAME, Z1, Z2, PL, STR = UV(0, 260, 1024, 490), UV(0, 494, 1024, 714), UV(0, 718, 1024, 778), UV(0, 780, 1024, 840), UV(0, 844, 512, 944), UV(512, 844, 1024, 944)
    g, d = G('truck'), G('truck_dec'); AX, R, W, F, T, Y0, Y1 = 2.1, .50, 1.2, 1.20, 2.40, -3.60, 1.60
    # cassone in legno
    g.box((0, (Y0 + Y1) / 2, F - .03), (2 * W, Y1 - Y0, .06), wood, 0)
    for i in range(7): g.box((0, Y0 + .1 + i * .83, F - .11), (2.3, .09, .10), wood, 0)
    bays = [Y0 + .03 + (Y1 - Y0 - .06) * i / 6 for i in range(7)]
    for sx in (-1, 1):
        for i in range(4): g.box((sx * (W - .03), (Y0 + Y1) / 2, F + .15 + i * .30), (.035, Y1 - Y0, .285), wood, 0)
        for z in (F, T): g.box((sx * W, (Y0 + Y1) / 2, z), (.09, Y1 - Y0 + .06, .09), fr, .012)
        side(d, sx, Y0, Y1, W + .048, F - .042, F + .042, da, Z1); side(d, sx, Y0, Y1, W + .048, T - .042, T + .042, da, Z2)
        for y in bays: g.box((sx * (W + .01), y, (F + T) / 2), (.075, .07, T - F), fr, 0)
        for i in range(6): side(d, sx, bays[i] + .045, bays[i + 1] - .045, W - .008, F + .24, F + .24 + .60, da, pan[i % 3]); side(d, sx, bays[i] + .045, bays[i + 1] - .045, W - .008, F + .90, F + 1.12, da, Z2 if i % 2 else Z1)
        g.tassel((sx * 1.23, Y0 - .06, T - .05), .42, bk, red, .035); g.tassel((sx * 1.05, Y0 - .06, T - .05), .32, M['pink'], yel, .028)
    for i in range(4): g.box((0, Y0 + .02, F + .15 + i * .30), (2 * W, .035, .285), wood, 0)
    for z in (F, T): g.box((0, Y0, z), (2 * W + .09, .09, .09), fr, .012)
    for x in (-W, 0, W): g.box((x, Y0 - .01, (F + T) / 2), (.08, .075, T - F), fr, .008) if x else None
    d.decal((-W + .06, Y0 - .004, F + .07), (2 * W - .12, 0, 0), (0, 0, .56), da, HORN); d.decal((-W + .06, Y0 - .004, F + .66), (2 * W - .12, 0, 0), (0, 0, .46), da, NAME); d.decal((-W, Y0 - .048, F - .042), (2 * W, 0, 0), (0, 0, .084), da, Z1)
    # testata sopra la cabina, a corona
    top = lambda x: 2.74 + .26 * cos(x * pi / 2) ** .8 if abs(x) < 1 else 2.74
    xs = [i / 6 - 1 for i in range(13)]; g.prism([(-W, F), (W, F)] + [(W * x, top(x)) for x in reversed(xs)], Y1 - .02, Y1 + .03, wood, 0, 'y'); g.tube([(W * x, Y1, top(x)) for x in xs], .035, fr, 6, 1)
    d.decal((W * .97, Y1 + .036, 2.40), (-2 * W * .97, 0, 0), (0, 0, 1), da, NAME, 12, 1, lambda u, v: V((0, 0, v * (top(1 - 2 * u) - 2.40 - .03 - 1))))
    # telone sul carico
    r = random.Random(4); g.sheet([[(1.13 * x, y, T - .04 + .50 * (1 - abs(x) ** 2.4) ** .7 * (1 - abs((y + 1.0) / 2.58) ** 6) + (r.uniform(-.04, .04) if abs(x) < .9 else 0)) for x in XS] for y in [1.55 - i * .57 for i in range(10)]], .015, tarp)
    for y in (.9, -.3, -1.5, -2.7): g.tube([(1.13 * x, y, T - .01 + .52 * (1 - abs(x) ** 2.4) ** .7) for x in (-1, -.93, -.6, 0, .6, .93, 1)], .013, rope, 4, 1)
    # cabina
    CW, C0, C1 = 1.13, 1.72, 3.10; f = lambda x, z: C1 + .16 * (1 - abs(x) ** 3) - .12 * max(0, z - 1.65)
    for sx in (-1, 1):
        a0, a1 = math.acos((C0 - AX) / .63), math.asin(.12 / .63); g.prism(arch(AX, .50, .63, a0, a1) + [(C1, .62), (C1, 1.66), (C0, 1.66)], sx * (CW - .035), sx * CW, cab, 0)
        g.tube([(sx * (CW + .01), y, z) for y, z in arch(AX, .50, .64, a0, a1)], .022, bk, 6, 1)
        for y, w in ((C0 + .05, .10), (C1 - .10, .08)): g.box((sx * (CW - .025), y, 1.97), (.05, w, .64), cab, 0)
        side(d, sx, C0 + .12, C1 - .14, CW + .005, 1.17, 1.60, da, pan[0]); g.box((sx * CW, (C0 + C1) / 2, 1.665), (.05, C1 - C0, .035), cr, 0); g.box((sx * (CW + .015), C0 + .2, 1.63), (.02, .12, .025), cr, 0)
        g.box((sx * .95, 2.75, .56), (.30, .45, .04), ir, 0)
    face = lambda zs, m: g.sheet([[(CW * x, f(x, z), z) for x in XS] for z in zs], .02, m)
    face((.62, 1.1, 1.66), cab); face((2.26, 2.42), cab); g.mesh([(CW * .95 * x, f(x, z), z) for z in (1.66, 2.26) for x in XS], [(i, i + 1, i + 8, i + 7) for i in range(6)], gl, fix=False); g.box((0, f(0, 1.96), 1.96), (.05, .05, .62), cab, 0, (7, 0, 0))
    g.box((0, C0 + .02, 1.50), (2 * CW, .04, 1.75), cab, 0); g.box((0, (C0 + C1) / 2 - .02, 2.38), (2 * CW + .04, C1 - C0 + .06, .08), cab, .02)
    cz = lambda x: .20 + .24 * cos(x * pi / 2); g.prism([(-CW, 2.38), (CW, 2.38)] + [(CW * x, 2.38 + cz(x)) for x in reversed(xs)], C1 - .06, C1 - .02, fr, 0, 'y')
    d.decal((CW * .98, C1 - .012, 2.43), (-2 * CW * .98, 0, 0), (0, 0, 1), da, NAME, 12, 1, lambda u, v: V((0, 0, v * (cz(1 - 2 * u) - .07 - 1))))
    g.sheet([[(CW * x, f(x, 2.2) + t, 2.30 - .10 * t / .22) for x in XS] for t in (.0, .22)], .015, fr)                       # visiera
    fc = lambda k, e: lambda u, v: V((0, .16 * (1 - abs((2 * u - 1) * k) ** 3) + e, 0))
    d.decal((CW, C1, 1.42), (-2 * CW, 0, 0), (0, 0, .20), da, Z1, 8, 1, fc(1, .014)); d.decal((CW * .5, C1, 1.13), (-CW, 0, 0), (0, 0, .28), da, NAME, 6, 1, fc(.5, .016))
    g.box((0, f(0, .9) + .01, .90), (1.0, .05, .38), bk, .01)
    for i in range(6): g.box((0, f(0, .9) + .04, .76 + i * .057), (.96, .02, .016), cr, 0)
    for sx in (-1, 1):
        p = (sx * .78, f(.7, .9), .92); g.lathe([(.12, -.04), (.12, .035), (.095, .04)], p, (sx * .1, 1, 0), cr, 18); g.lathe([(.095, .036), (.05, .055), (0, .06)], p, (sx * .1, 1, 0), lens(), 16)
        g.box((sx * .99, f(.88, 1.1) + .01, 1.12), (.11, .05, .07), yel, .01); g.tube([(sx * 1.08, C1, 2.15), (sx * 1.36, C1 + .20, 2.12), (sx * 1.36, C1 + .20, 1.70)], .012, bk, 5, 1); g.box((sx * 1.36, C1 + .19, 1.88), (.18, .04, .32), bk, .015); g.box((sx * 1.36, C1 + .167, 1.88), (.15, .006, .28), cr, 0)
        g.tassel((sx * 1.36, C1 + .20, 1.70), .50, bk, red, .036); g.tassel((sx * .95, C1 + .24, .50), .32, bk, M['pink'], .028); g.tassel((sx * .98, C1 + .12, 2.24), .22, M['green'], yel, .02)
        g.lathe([(.02, -.10), (.02, .10), (.06, .20)], (sx * .45, C1 - .15, 2.47), (0, 1, 0), cr, 10)
    g.box((0, C1 + .22, .58), (2.36, .11, .22), bk, .02); d.decal((1.15, C1 + .28, .485), (-.80, 0, 0), (0, 0, .19), da, STR); d.decal((-.35, C1 + .28, .485), (-.80, 0, 0), (0, 0, .19), da, STR); d.decal((.30, C1 + .28, .51), (-.60, 0, 0), (0, 0, .13), da, PL)
    # interno
    g.box((0, 2.4, .98), (2.2, 1.35, .05), ir, 0); g.box((0, 2.05, 1.30), (2.0, .46, .16), red, .03); g.box((0, 1.82, 1.62), (2.0, .10, .52), red, .03); g.box((0, 2.98, 1.52), (2.1, .22, .22), bk, 0); g.ring((.55, 2.72, 1.66), (0, -.6, 1), .22, .013, bk, 18, 4); g.tube([(.55, 2.72, 1.66), (.55, 2.95, 1.2)], .02, bk, 5, 1)
    # telaio e coda
    for sx in (-1, 1):
        g.box((sx * .42, -.2, .92), (.09, 6.6, .22), ir, 0); g.box((sx * .95, -AX - .80, .58), (.50, .02, .50), bk, 0); g.sheet([[(sx * x, y, z) for x in (.70, 1.2)] for y, z in arch(-AX, .50, .60, 2.7, .45, 6)], .012, ir)
        g.box((sx * .92, Y0 - .02, 1.0), (.28, .05, .13), bk, .01); g.box((sx * .99, Y0 - .05, 1.0), (.10, .03, .09), red, 0); g.box((sx * .86, Y0 - .05, 1.0), (.10, .03, .09), yel, 0)
        for y in (-AX, AX): g.sheet([[(sx * .50 + dx, y + t * .6, .60 + .10 * t * t) for t in (-1, 0, 1)] for dx in (-.04, .04)], .06, ir)
    g.box((0, Y0 + .1, .78), (2.2, .08, .12), fr, .01); d.decal((-.30, Y0 + .056, .72), (.60, 0, 0), (0, 0, .12), da, PL)
    for y in (AX, -AX): g.cyl((-.9, y, R), (.9, y, R), .06, ir, 8)
    g.lathe([(.10, -.25), (.21, -.10), (.21, .10), (.10, .25)], (0, -AX, R), (1, 0, 0), ir, 12); g.cyl((.88, -.25, .78), (.88, .65, .78), .24, st, 14); g.box((-.88, .2, .78), (.42, .6, .34), wood, .01); g.lathe([(.26, -.1), (.46, -.12), (.46, .12), (.26, .1)], (0, -3.0, .70), (0, 0, 1), M['rubber'], 18)
    w = [wheel('truck_wheel_fr', (.97, AX, R), R, .26, .29, M, red), wheel('truck_wheel_rr', (1.0, -AX, R), R, .24, .29, M, red, dual=.29)]
    return finish(g, d, w, [('fl', -.97, AX, 0), ('rl', -1.0, -AX, 1)], res, (.55, 2.05, 1.38))


# ---------------------------------------------------------------- carico di canna da zucchero
def cane_mat():
    """Atlante dipinto: u 0-.5 otto canne, .5-.75 quattro foglie, .75-1 fascio fitto per il nucleo. v si ripete."""
    if 'cane' in bpy.data.materials: return bpy.data.materials['cane']
    N = 512; r = np.random.default_rng(3); a = np.zeros((N, N, 4), np.float32); a[..., 3] = 1; v = np.arange(N)[:, None] / N
    cols = np.array([(.62, .62, .26), (.50, .58, .24), (.70, .60, .30), (.55, .42, .28), (.44, .54, .22), (.66, .64, .36), (.48, .32, .27), (.58, .60, .28)])
    def stalk(x0, w, c, ph, k, node=.6):
        u = (np.arange(w) + .5) / w * 2 - 1; q = (v * k + ph) % 1; wob = .5 + .5 * np.sin(TAU * (v * 3 + ph * 7))
        s = (.55 + .45 * np.sqrt(np.clip(1 - u * u, 0, 1)))[None] * (.86 + .14 * wob) * (1 - .10 * q); px = np.array(c)[None, None] * s[..., None]
        px = np.where((q < .10)[..., None], px * (1 - node) + np.array((.80, .78, .60)) * node * s[..., None], px); px = np.where((q > .955)[..., None], px * .42, px); a[:, x0:x0 + w, :3] = px
    for i in range(8): stalk(i * 32, 32, cols[i], r.random(), 8)
    for i, c in enumerate(((.36, .50, .18), (.52, .58, .26), (.74, .66, .42), (.62, .52, .30))):
        u = np.abs((np.arange(32) + .5) / 16 - 1); px = np.array(c) * (.80 + .16 * np.sin(u * 40) * .5 + .1 * (1 - u))[:, None]; px[u < .10] = np.array(c) * .5 + .42
        a[:, 256 + i * 32:288 + i * 32, :3] = px[None] * (.9 + .1 * np.sin(TAU * (v * 5 + i * .3)))[..., None]
    for i in range(12): stalk(384 + round(i * 10.67), 11, cols[r.integers(8)] * r.uniform(.55, 1.), r.random(), 4, .15)
    a[..., :3] *= r.uniform(.90, 1.06, (N, N, 1)); img = bpy.data.images.new('cane', N, N); img.pixels.foreach_set(np.clip(a, 0, 1).ravel()); img.update(); img.pack()
    m = plain('cane', (.6, .6, .3), .75); nt = m.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.links.new(t.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color']); return m


def ends_mat():
    """Teste tagliate delle canne viste di fronte, ripetibile."""
    if 'cane_ends' in bpy.data.materials: return bpy.data.materials['cane_ends']
    N = 256; r = np.random.default_rng(5); a = np.full((N, N, 4), (.10, .10, .05, 1), np.float32); Y, X = np.mgrid[0:N, 0:N]
    for i in range(620):
        x, y, q = r.uniform(0, N), r.uniform(0, N), r.uniform(5.5, 8); D = np.hypot((X - x + N / 2) % N - N / 2, (Y - y + N / 2) % N - N / 2); k = r.uniform(.5, 1.)
        a[D < q + 1, :3] = (.09, .10, .04); a[D < q, :3] = np.array((.40, .46, .18)) * k; a[D < q * .74, :3] = np.array((.80, .74, .50)) * k
    img = bpy.data.images.new('cane_ends', N, N); img.pixels.foreach_set(a.ravel()); img.update(); img.pack()
    m = plain('cane_ends', (.6, .6, .3), .85); nt = m.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.links.new(t.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color']); return m


def ganna_load(res, light=False):
    m = cane_mat(); r = random.Random(11); g = G('ganna_load' + ('_lod1' if light else ''), (0, 0, HZ)); half = [(-.96, 1.62), (-1.16, 1.76), (-1.31, 2.05), (-1.34, 2.45), (-1.24, 2.82), (-.88, 3.08), (-.42, 3.20)]
    prof = smooth_path([(x, 0, z) for x, z in half + [(0, 3.24)] + [(-x, z) for x, z in reversed(half)]], 3); K = len(prof) - 1; A, B = -.98, -4.78; ROPES = (-1.75, -2.85, -3.95)
    cum = np.cumsum([0] + [(b - a).length for a, b in zip(prof, prof[1:])]); cum /= cum[-1]
    def env(s, y, out=0.):
        """Punto sulla superficie del carico: s 0..1 da sinistra a destra, out = distanza verso fuori."""
        t = float(np.interp(s, cum, range(K + 1))); i = min(int(t), K - 1); p = prof[i].lerp(prof[i + 1], t - i); n = V((p.x, 0, (p.z - 2.1) * 1.1)).normalized(); w = min(1, 5 * min(s, 1 - s) + .15)
        k = .07 * sin(y * 2.3 + s * 9) + .05 * sin(y * 4.1 - s * 17) - .10 * sum(math.exp(-((y - q) / .22) ** 2) for q in ROPES); d = max(0, B - y); e = max(0, y - A)
        q = p + n * (k * w + out); return V((q.x, y, q.z - .28 * d * d - .10 * e)), n
    vs, fs, uv = [], [], []
    def face(P, U): fs.append(tuple(range(len(vs), len(vs) + len(P)))); vs.extend(P); uv.extend(U)
    def stalk(P, rad_, cap=(0, 1)):
        k = r.randrange(8); u0 = k / 16; v0 = r.random(); L = [0]; rings = []; a0 = r.random() * TAU
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); a, b, _ = basis(t); rings.append([p + (a * cos(a0 + TAU * j / 3) + b * sin(a0 + TAU * j / 3)) * rad_ for j in range(3)])
            if i: L.append(L[-1] + (p - P[i - 1]).length / 1.3)
        for i in range(len(P) - 1):
            for j in range(3): face([rings[i][j], rings[i][(j + 1) % 3], rings[i + 1][(j + 1) % 3], rings[i + 1][j]], [(u0 + x / 16, v0 + L[q]) for x, q in ((.15, i), (.85, i), (.85, i + 1), (.15, i + 1))])
        for q in cap: face(rings[-q], [(5.5 / 16, .012)] * 3)
    def leaf(p, dr, L, w, fall):
        k = r.choice((0, 0, 1, 1, 2, 2, 3)); u0 = .5 + k / 16; dr = V(dr).normalized(); sd = dr.cross(V((0, 0, 1))).normalized() if abs(dr.z) < .95 else V((0, 1, 0)); sd = (sd + V((0, 0, r.uniform(-.5, .5)))).normalized(); n = 2 if light else 3
        Q = [p + dr * L * t - V((0, 0, fall * L * t * t)) for t in [i / n for i in range(n + 1)]]; W = [w * (.6 + .4 * sin(pi * min(1, i / n + .25))) / 2 for i in range(n)]
        for i in range(n - 1): face([Q[i] - sd * W[i], Q[i] + sd * W[i], Q[i + 1] + sd * W[i + 1], Q[i + 1] - sd * W[i + 1]], [(u0, i / n), (u0 + 1 / 16, i / n), (u0 + 1 / 16, (i + 1) / n), (u0, (i + 1) / n)])
        face([Q[-2] - sd * W[-1], Q[-2] + sd * W[-1], Q[-1]], [(u0, .7), (u0 + 1 / 16, .7), (u0 + 1 / 32, 1)])
    # nucleo: superficie chiusa con fascio dipinto
    ns, ny = (12, 5) if light else (14, 9); ys = [A + (B - A) * i / ny for i in range(ny + 1)]
    for i in range(ns):
        o = r.random()
        for j in range(ny): face([env((i + a) / ns, ys[j + b], -.02)[0] for a, b in ((0, 0), (0, 1), (1, 1), (1, 0))], [(.752 + .246 * a, o + ys[j + b] / 1.3) for a, b in ((0, 0), (0, 1), (1, 1), (1, 0))])
    for y, out in ((A, .10), (B, -.10)):                   # capi irregolari con le teste tagliate
        E = [env(i / ns, y, -.02)[0] for i in range(ns + 1)]; c = V((0, y + out, 2.35)); I = [e.lerp(c, .45) + V((0, out * (.4 + .9 * r.random()), 0)) for e in E]; T = [t for i in range(ns) for t in ((E[i], E[i + 1], I[i + 1], I[i]), (I[i], I[i + 1], c))] + [(E[-1], E[0], c)]
        q = [p for t in T for p in t]; o = [sum(len(t) for t in T[:i]) for i in range(len(T))]; g.mesh(q, [tuple(range(b, b + len(t))) for b, t in zip(o, T)], ends_mat(), uvs=[(p.x / .62, p.z / .62) for p in q], fix=False)
    face([V((x, y, 1.62)) for x, y in ((-.96, A), (.96, A), (.96, B), (-.96, B))], [(.76, 0), (.99, 0), (.99, 2.6), (.76, 2.6)])
    # canne singole all'esterno: due file sovrapposte
    for i in range(26 if light else 200):
        s, back = r.random() * .98 + .01, i % 2; L = r.uniform(2.1, 2.9); y1 = r.uniform(-4.95, -5.75) if back else r.uniform(-3.0, -3.7); y0 = min(y1 + L, -.72 - r.random() * .2); ds = r.gauss(0, .035); o = r.uniform(-.005, .055); lift = r.uniform(0, .10) if r.random() < .25 else 0
        P = [env(s + ds * (t - .5) * 2, y0 + (y1 - y0) * t, o + lift * t)[0] for t in ((0, 1) if light else (0, .5, 1))]; stalk(P, r.uniform(.017, .023) * (1.5 if light else 1), () if light else (0, 1))
        if back and r.random() < .75 and not light: leaf(P[-1], (r.uniform(-.5, .5), -1, r.uniform(-.2, .5)), r.uniform(.45, .95), r.uniform(.035, .055), r.uniform(.4, 1.0))
    # punte tagliate che riempiono i due capi
    for i in range(24 if light else 150):
        back = i % 3 > 0; s, k, y = r.random(), r.random() ** .5, B if back else A; p = V((0, y, 2.15)).lerp(env(s, y, -.03)[0], k); e = r.uniform(.12, .75) if back else r.uniform(.04, .26)
        if not back and p.z < 1.95: continue
        q = p + V((r.uniform(-.07, .07), -e if back else e, r.uniform(-.05, .05) - (.25 * e * e if back else 0))); stalk([p, q], r.uniform(.017, .023) * (1.5 if light else 1), (1,))
        if back and i % 3 == 1 and not light: leaf(q, (r.uniform(-.6, .6), -1, r.uniform(-.3, .3)), r.uniform(.4, .85), r.uniform(.035, .055), r.uniform(.5, 1.1))
    # foglie secche che pendono dai fianchi e in cima
    for i in range(50 if light else 150):
        sx = r.choice((0, 1)); hang = r.random() < .7; s = (r.uniform(.02, .24) if hang else r.uniform(.2, .5)); s = 1 - s if sx else s; p, n = env(s, r.uniform(-1.05, -5.0), .03)
        leaf(p, (n.x * .55, r.uniform(-.9, .3), .15 if hang else .25), r.uniform(.30, .65), r.uniform(.03, .05) * (1.8 if light else 1), r.uniform(.7, 1.3) if hang else r.uniform(.2, .5))
    g.mesh(vs, fs, m, uvs=uv, fix=False)
    if not light:
        rp = plain('cane_rope', (.36, .25, .12), .95)
        for y in ROPES: g.tube([(-1.0, y, 1.0)] + [env(i / 11, y + .05 * sin(i), .065)[0] for i in range(12)] + [(1.0, y, 1.0)], .017, rp, 5, 1)
    o = g.obj(); o.data.uv_layers[0].name = 'UVMap'; o.modifiers.clear(); return at_hitch(o)


# ---------------------------------------------------------------- tempu da carico a tre ruote
def tempu(res):
    M = lib(); bk, st, cr, ir, red, yel = (M[k] for k in 'black steel chrome iron red yellow'.split()); gl = glass()
    pa = mat('tp_paint', (.60, .33, .02), .38, dust=.6, wear=.5, wearcol=(.2, .12, .06)); bd = mat('tp_bed', (.02, .20, .17), .45, dust=.65, wear=.6, wearcol=(.25, .15, .09)); sk = mat('sack', (.42, .32, .18), .95, dust=.5); al = mat('milkcan', (.55, .56, .57), .32, .9, dust=.35)
    art = svg('tp', f'''<rect width="1024" height="256" fill="#0f5a50"/><rect x="10" y="10" width="1004" height="236" fill="none" stroke="#f4c224" stroke-width="12"/><text x="512" y="172" font-size="130" {FONT} fill="#f6e7b0">ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ</text>{flower(100, 128, 76, '#e0562a')}{flower(924, 128, 76, '#e0562a')}
      <rect y="260" width="512" height="110" fill="#e8b90f"/><text x="256" y="342" font-size="76" text-anchor="middle" font-family="Helvetica" font-weight="bold" fill="#111">PB 08 K 3390</text>''' + zigzag(380, 80, '#b3201a', '#f4c224', 64))
    da = mat('tp_art', (.5, .5, .5), .42, img=art, dust=.5, wear=.4, wearcol=(.2, .12, .06)); g, d = G('tempu'), G('tempu_dec'); AX, R = 1.0, .24; ART, PL, ZZ = UV(0, 0, 1024, 256), UV(0, 260, 512, 370), UV(0, 380, 1024, 460)
    # cassone
    Y0, Y1, W, F, T = -1.68, .06, .70, .62, .98
    g.box((0, (Y0 + Y1) / 2, F - .02), (2 * W, Y1 - Y0, .04), bd, 0)
    for sx in (-1, 1):
        g.box((sx * (W - .012), (Y0 + Y1) / 2, (F + T) / 2), (.024, Y1 - Y0, T - F), bd, 0); g.box((sx * W, (Y0 + Y1) / 2, T), (.05, Y1 - Y0 + .04, .045), bd, .008); side(d, sx, Y0 + .08, Y1 - .08, W + .004, F + .05, T - .05, da, ART)
        for i in (0, 3): g.box((sx * (W + .008), Y0 + .03 + i * .56, (F + T) / 2), (.04, .045, T - F), bd, 0)
        g.box((sx * .36, -.35, .50), (.06, 2.6, .10), ir, 0); g.sheet([[(sx * x, y, z) for x in (.50, .70)] for y, z in arch(-AX, R, .32, 2.8, .3, 7)], .008, bk); g.box((sx * .60, -1.36, .34), (.18, .012, .26), bk, 0)
        g.box((sx * .58, Y0 - .02, .50), (.13, .04, .08), red, .008); g.tassel((sx * .68, Y0 - .05, T), .22, bk, red, .02)
    g.box((0, Y0, (F + T) / 2), (2 * W, .024, T - F), bd, 0); g.box((0, Y0, T), (2 * W + .05, .05, .045), bd, .008); d.decal((-.62, Y0 - .016, F + .05), (1.24, 0, 0), (0, 0, T - F - .1), da, ART); d.decal((-.2, Y0 - .02, .47), (.4, 0, 0), (0, 0, .09), da, PL); g.box((0, Y0 + .02, .50), (1.3, .05, .10), ir, 0)
    # cabina: muso bombato
    hw = lambda z: .62 * (.72 + .28 * min(1, max(0, z - .36) / .45)); f = lambda x, z: 1.36 - .22 * abs(x) ** 2.4 - .30 * max(0, z - .98) + .05 * sin((z - .36) * 4)
    g.sheet([[(hw(z) * x, f(x, z), z) for x in XS] for z in (.38, .55, .75, .98)], .014, pa); g.sheet([[(hw(z) * x, f(x, z), z) for x in XS] for z in (1.52, 1.68)], .014, pa); g.mesh([(hw(1) * .97 * x, f(x, z), z) for z in (.98, 1.52) for x in XS], [(i, i + 1, i + 8, i + 7) for i in range(6)], gl, fix=False)
    for sx in (-1, 1):
        g.sheet([[(sx * hw(z), y, z) for y in (f(1, z), .98, .84)] for z in (.38, .55, .75, .98)], .012, pa); g.tube([(sx * .615, f(1, .98), .97), (sx * .61, f(1, 1.55), 1.56)], .018, pa, 6, 1); g.box((sx * .60, .12, 1.10), (.05, .10, 1.10), pa, .01)
        g.box((sx * .60, .30, .62), (.03, .36, .46), pa, .008); g.tube([(sx * .62, .92, 1.15), (sx * .74, .98, 1.22)], .007, bk, 4, 1); g.box((sx * .78, .98, 1.26), (.10, .025, .15), bk, .01); g.box((sx * .78, .965, 1.26), (.085, .005, .13), cr, 0)
        g.lathe([(.075, -.05), (.080, .02), (.066, .028)], (sx * .36, f(.6, .75) + .0, .76), (sx * .22, 1, 0), cr, 16); g.lathe([(.066, .022), (.03, .038), (0, .042)], (sx * .36, f(.6, .75), .76), (sx * .22, 1, 0), lens(), 14); g.lathe([(.03, -.02), (.03, .015), (0, .03)], (sx * .45, f(.75, .60), .60), (sx * .3, 1, 0), yel, 10); g.tassel((sx * .60, .98, 1.50), .20, bk if sx < 0 else M['pink'], yel, .018)
    g.sheet([[(.66 * x, y - (.16 * abs(x) ** 2.4 if y > 1.1 else 0), 1.72 - .05 * abs(x) ** 2.5 - .05 * max(0, (y - .9) / .3) ** 2) for x in XS] for y in (1.24, .95, .5, .03)], .016, pa)
    g.box((0, .08, 1.10), (1.20, .03, .30), pa, 0); g.box((0, .08, .72), (1.20, .03, .50), pa, 0); g.box((0, .08, 1.62), (1.20, .03, .12), pa, 0)
    fc = lambda k, e, z: lambda u, v: V((0, f((2 * u - 1) * k, z) + e, 0)); d.decal((.42, 0, 1.54), (-.84, 0, 0), (0, -.03, .12), da, ART, 6, 1, fc(.68, .014, 1.55)); d.decal((.60, 0, .90), (-1.20, 0, 0), (0, 0, .07), da, ZZ, 8, 1, fc(.97, .016, .93)); d.decal((.19, 1.39, .43), (-.38, 0, 0), (0, 0, .095), da, PL)
    g.box((0, 1.36, .37), (.98, .06, .07), bk, .012); g.box((0, 1.05, .95), (1.1, .22, .05), bk, .01)
    # guida
    g.box((0, .55, .40), (1.1, .98, .03), ir, 0); g.box((0, .34, .60), (.92, .36, .30), bk, .01); g.box((0, .34, .79), (.96, .40, .09), red, .03); g.box((0, .15, 1.06), (.94, .07, .34), red, .025)
    g.tube([(0, AX, .44), (0, .86, .98), (0, .82, 1.04)], .022, bk, 6, 1); g.tube([(-.32, .70, 1.07), (-.18, .81, 1.05), (.18, .81, 1.05), (.32, .70, 1.07)], .013, cr, 6, 1)
    for sx in (-1, 1): g.cyl((sx * .33, .69, 1.07), (sx * .25, .755, 1.06), .019, bk, 8); g.cyl((sx * .075, .98, .50), (sx * .075, AX, R), .018, cr, 7)
    guard(g, (0, AX, R), R + .04, 15, 165, .15, bk, 8, .02); g.cyl((-.55, -AX, R), (.55, -AX, R), .03, ir, 8); g.lathe([(.05, -.12), (.10, -.06), (.10, .06), (.05, .12)], (0, -AX, R), (1, 0, 0), ir, 10)
    # carico: bidoni del latte e sacchi
    for x, y in ((-.42, -.22), (-.02, -.25), (.40, -.20), (-.40, -.65)): g.lathe([(.15, 0), (.165, .03), (.165, .34), (.10, .44), (.10, .50), (.125, .51), (.125, .55), (.03, .57)], (x, y, F), (0, 0, 1), al, 16)
    for c, s, a in (((.25, -.85, .76), (.78, .46, .26), 8), ((-.22, -1.30, .76), (.80, .46, .26), -6), ((.30, -1.28, .97), (.72, .44, .22), 20)): sack(g, c, s, sk, a)
    w = [wheel('tempu_wheel_f', (0, AX, R), R, .10, .13, M, M['white'], 22), wheel('tempu_wheel_rr', (.60, -AX, R), R, .11, .13, M, M['white'], 22)]
    return finish(g, d, w, [('rl', -.60, -AX, 1)], res, (0, .36, .84))


# ---------------------------------------------------------------- riscio' a pedali
def rikshaw(res):
    M = lib(); st, cr, bk, red, yel, ir = (M[k] for k in 'steel chrome black red yellow iron'.split()); fr = mat('rk_frame', (.012, .10, .055), .35, dust=.5, wear=.5, rust=.1); cl = mat('rk_hood', (.03, .06, .20), .75, dust=.55); wd = mat('rk_wood', (.24, .13, .05), .7, dust=.5, wear=.4); se = mat('rk_seat', (.36, .02, .03), .5, dust=.4)
    art = svg('rk', f'''<rect width="1024" height="400" fill="#8f1717"/><rect x="12" y="12" width="1000" height="376" fill="none" stroke="#f4c224" stroke-width="14"/>{flower(512, 200, 150, '#f08bb0', 12)}{flower(210, 200, 100, '#f4efe0', 8, '#e0562a')}{flower(814, 200, 100, '#f4efe0', 8, '#e0562a')}<rect y="404" width="1024" height="200" fill="#12539c"/><rect x="10" y="414" width="1004" height="180" fill="none" stroke="#f4c224" stroke-width="10"/><text x="512" y="545" font-size="120" {FONT} fill="#f6e7b0">ਜੀ ਆਇਆਂ ਨੂੰ</text>''' + zigzag(610, 90, '#f4c224', '#1d7a3a', 64))
    da = mat('rk_art', (.5, .5, .5), .42, img=art, dust=.45, wear=.4); g, d = G('rikshaw'), G('rikshaw_dec'); AX, R = .80, .355; T = lambda p, r=.015, m=fr, s=8, k=1: g.tube(p, r, m, s, k)
    # parte bicicletta
    bb, sc, h1, h0 = V((0, .20, .30)), V((0, .06, .82)), V((0, .58, .94)), V((0, .62, .80))
    T([h1, sc]); T([h0, bb], .017); T([bb, sc], .016); T([h0 + V((0, 0, .03)), (0, .02, .62), (0, -.35, .52)], .017); g.cyl(h1 + V((0, -.01, .03)), h0 + V((0, .01, -.03)), .022, fr, 8)
    for sx in (-1, 1):
        T([h0 + V((sx * .03, .02, -.03)), (sx * .055, .68, .66), (sx * .055, AX, R)], .012); T([bb, (sx * .10, -.30, .36), (sx * .12, -AX, R)], .014); T([(sx * .05, .60, 1.0), (sx * .22, .56, 1.02), (sx * .29, .38, .99)], .012, cr, 6, 2); g.cyl((sx * .29, .37, .99), (sx * .28, .47, 1.005), .018, bk, 8); g.tassel((sx * .29, .37, .985), .16, M['pink'] if sx < 0 else M['green'], yel, .014)
        T([(sx * .03, AX + .36 * cos(1.9), R + .36 * sin(1.9)), (sx * .06, AX, R)], .004, cr, 4)
    g.cyl((0, .60, .92), (0, .60, 1.0), .014, cr, 8); T([(-.06, .60, 1.0), (.06, .60, 1.0)], .012, cr, 6); g.lathe([(.02, -.05), (.05, 0), (.05, .02), (0, .03)], (0, .68, .90), (0, 1, 0), cr, 12); guard(g, (0, AX, R), R + .025, 25, 170, .07, fr, 9, .022)
    g.sheet([[(x * w, .06 + y, z - .03 * x * x) for x in (-1, -.5, 0, .5, 1)] for y, w, z in ((.17, .02, .94), (.06, .045, .945), (-.04, .09, .95), (-.12, .10, .955))], .03, bk); g.cyl(sc, sc + V((0, -.01, .10)), .013, cr, 6)
    g.lathe([(.10, -.004), (.10, .004)], (.05, .20, .30), (1, 0, 0), st, 16); T([(.05, .20, .398), (.05, -AX, R + .045)], .006, ir, 4); T([(.05, .20, .202), (.05, -AX, R - .045)], .006, ir, 4)
    for s in (-1, 1): p = bb + V((s * .09, s * .13, s * .10)); T([bb + V((s * .06, 0, 0)), p], .010, cr, 5); g.box(p + V((s * .055, 0, 0)), (.10, .08, .022), bk, 0)
    # cassa passeggeri
    g.cyl((-.50, -AX, R), (.50, -AX, R), .018, st, 8); g.box((0, -.42, .50), (.84, .62, .025), wd, 0)
    for sx in (-1, 1):
        T([(sx * .40, -.08, .49), (sx * .40, -1.18, .49)], .018); g.sheet([[(sx * .40 + dx, -AX + .38 * t, .47 - .06 * (1 - t * t)) for t in (-1, -.5, 0, .5, 1)] for dx in (-.02, .02)], .014, ir); g.box((sx * .40, -AX, .40), (.05, .06, .06), ir, 0)
        g.prism([(-.48, .50), (-.50, .80), (-.62, .98), (-1.10, 1.02), (-1.16, .50)], sx * .425, sx * .445, wd, 0); T([(sx * .435, -.48, .50), (sx * .435, -.50, .80), (sx * .435, -.62, .985), (sx * .435, -1.12, 1.02)], .014, cr, 6); side(d, sx, -1.10, -.56, .449, .56, .80, da, UV(0, 0, 1024, 400)); side(d, sx, -1.10, -.66, .449, .84, .93, da, UV(0, 610, 1024, 700))
        g.sheet([[(sx * x, y, z) for x in (.46, .60)] for y, z in arch(-AX, R, .40, 2.75, .4, 8)], .006, fr); T([(sx * .53, -AX - .37, .50), (sx * .435, -1.12, .60)], .007, st, 4)
    g.box((0, -.80, .66), (.84, .56, .30), wd, 0); g.box((0, -.78, .85), (.84, .56, .11), se, .035); g.box((0, -1.08, 1.13), (.84, .10, .46), se, .035, (-8, 0, 0)); g.box((0, -1.155, .80), (.86, .02, .62), wd, 0)
    d.decal((-.42, -1.170, .52), (.84, 0, 0), (0, 0, .33), da, UV(0, 0, 1024, 400)); d.decal((-.42, -1.170, .87), (.84, 0, 0), (0, 0, .165), da, UV(0, 404, 1024, 604)); d.decal((.42, -.512, .53), (-.84, 0, 0), (0, 0, .22), da, UV(0, 404, 1024, 604)); T([(-.42, -.13, .52), (-.42, -.09, .62), (.42, -.09, .62), (.42, -.13, .52)], .012, cr, 6)
    # capote: archi incernierati ai braccioli
    H = V((0, -.80, 1.0))
    ang = [166, 138, 110, 80, 50]; hp = lambda a, x: (x * .47, H.y + .56 * cos(rad(a)), H.z + .80 * sin(rad(a)) * (1 - .09 * abs(x) ** 4))
    g.sheet([[hp(a, x) for x in (-1, -.8, -.3, .3, .8, 1)] for a in ang], .010, cl)
    for sx in (-1, 1):
        q = [hp(a, sx) for a in ang]; h = (sx * .47, H.y, H.z + .02); g.mesh([h] + q + [(x - sx * .008, y, z) for x, y, z in [h] + q], [(0, i, i + 1) for i in range(1, 5)] + [(6, i + 7, i + 6) for i in range(1, 5)] + [(0, 1, 7, 6), (0, 5, 11, 6)] + [(i, i + 1, i + 7, i + 6) for i in range(1, 5)], cl)
        for a in ang[::2]: T([h, hp(a, sx * 1.02)], .008, cr, 4)
        g.tassel(hp(ang[-1], sx), .16, red, yel, .016)
    for a in ang[::2]: T([hp(a - .5, x) for x in (-1, -.8, -.3, .3, .8, 1)], .011, cr, 4)
    e = [hp(ang[-1], x) for x in (1, .8, .3, -.3, -.8, -1)]; d.mesh([(x, y + .012, z - k) for k in (0.085, -.005) for x, y, z in e], [(i, i + 1, i + 7, i + 6) for i in range(5)], da, uvs=[(i / 5, v) for v in (1 - 700 / 1024, 1 - 610 / 1024) for i in range(6)], fix=False)
    w = [spoked('rikshaw_wheel_f', (0, AX, R), R, .042, .318, M), spoked('rikshaw_wheel_rr', (.53, -AX, R), R, .042, .318, M)]
    o = finish(g, d, w, [('rl', -.53, -AX, 1)], res, (0, .04, .96)); empty('rikshaw_passenger', (0, -.76, .91), o); return o


# ---------------------------------------------------------------- scooter d'epoca
def scooter(res):
    M = lib(); st, cr, bk, red, yel, ir = (M[k] for k in 'steel chrome black red yellow iron'.split()); pa = mat('sc_paint', (.13, .30, .30), .28, dust=.45, wear=.45, wearcol=(.22, .13, .08)); DENSITY.update(sc_paint=1.3)
    art = svg('sc', f'<rect width="1024" height="420" fill="#f2efe2"/><rect x="10" y="10" width="1004" height="400" fill="none" stroke="#111" stroke-width="12"/><text x="512" y="185" font-size="150" text-anchor="middle" font-family="Helvetica" font-weight="bold" fill="#111">PB 08</text><text x="512" y="360" font-size="170" text-anchor="middle" font-family="Helvetica" font-weight="bold" fill="#111">M 4712</text>')
    da = mat('sc_art', (.5, .5, .5), .42, img=art, dust=.4); g, d = G('scooter'), G('scooter_dec'); AX, R = .62, .225; T = lambda p, r=.012, m=cr, s=8, k=2: g.tube(p, r, m, s, k)
    # scudo e pedana
    sw = lambda z: .10 + .13 * sin(min(1, (z - .24) / .50) * pi / 2) if z < .74 else .23 - .10 * ((z - .74) / .20) ** 2; sy = lambda x, z: .335 + .13 * (z - .24) * -.55 + .05 - .06 * x * x
    g.sheet([[(sw(z) * x * 1.05, sy(x, z), z) for x in XS] for z in (.25, .36, .50, .64, .76, .86, .93)], .010, pa)
    for sx in (-1, 1): T([(sx * sw(z) * 1.06, sy(1, z), z) for z in (.25, .36, .50, .64, .76, .86, .93)], .009, cr, 6, 1)
    g.sheet([[(x, y, z) for x in (-.21, -.10, 0, .10, .21)] for y, z in ((.40, .27), (.30, .235), (0, .23), (-.14, .235))], .022, pa)
    for x in (-.15, -.09, .09, .15): g.box((x, .09, .247), (.018, .40, .012), bk, 0)
    g.tube([(0, .34, .30), (0, .30, .27), (0, -.12, .28)], .05, pa, 10, 1)
    # carrozzeria posteriore: corpo centrale e gobbe laterali
    rr = lambda cy, z0, z1, w: [(x, cy, (z0 + z1) / 2 + z) for x, z in rrect(w, z1 - z0, .09, 3)]
    g.loft([rr(-.10, .26, .66, .20), rr(-.16, .27, .72, .27), rr(-.40, .32, .74, .30), rr(-.68, .38, .70, .26), rr(-.86, .44, .62, .18), rr(-.90, .48, .58, .10)], pa)
    for sx in (-1, 1):
        L = []
        for t in (0, .12, .3, .5, .7, .88, 1.):
            q = sin(pi * (t * .92 + .04)) ** .55; L.append([(sx * (.115 + .175 * q * max(0, cos(a)) ** .7), -.17 - .66 * t, .445 + .02 * sin(pi * t) + (.05 + .13 * q) * sin(a)) for a in [(-.5 + i / 7) * pi for i in range(8)]] )
        g.loft(L, pa); T([(sx * .283, -.32, .47), (sx * .292, -.50, .475), (sx * .275, -.68, .465)], .007, cr, 5)
        for i in range(4) if sx > 0 else (): g.box((sx * .285, -.42 - i * .035, .53), (.014, .014, .07), bk, 0, (0, -18, 0))
    # sella lunga e portapacchi
    g.loft([[(x, y, z - .03 + zz) for x, zz in rrect(w, h, .035, 3)] for y, z, w, h in ((.03, .775, .12, .06), (-.02, .785, .20, .09), (-.22, .785, .27, .10), (-.40, .80, .27, .11), (-.66, .80, .25, .10), (-.72, .80, .18, .06))], bk); T([(-.13, -.40, .815), (0, -.42, .842), (.13, -.40, .815)], .008, cr, 5)
    # ruota di scorta
    c = (0, -.965, .66); g.lathe([(.12, -.04), (.18, -.05), (.215, -.03), (.215, .03), (.18, .05), (.12, .04)], c, (0, 1, .15), M['rubber'], 22, True); g.lathe([(.125, -.045), (.11, -.02), (.05, -.03)], c, (0, 1, .15), pa, 18); T([(0, -.80, .60), (0, -.95, .62)], .02, ir, 6, 1)
    # avantreno
    T([(0, .355, .95), (0, .47, .50), (0, .50, .40)], .028, pa, 8, 1); T([(-.0, .50, .42), (-.075, .54, .34), (-.075, AX, R)], .024, pa, 8, 2); coil(g, (-.10, .53, .40), (-.09, AX, R + .02), .022, cr, 4, 8)
    g.sheet([[(x * (.085 if 40 < a < 150 else .065), AX + (.275 - .05 * abs(x) ** 2.2) * cos(rad(a)), R + .035 + (.275 - .05 * abs(x) ** 2.2) * sin(rad(a))) for x in (-1, -.75, -.3, .3, .75, 1)] for a in (8, 32, 56, 80, 104, 128, 152, 172)], .008, pa); T([(0, AX + .29 * cos(rad(a)), R + .035 + .29 * sin(rad(a))) for a in (20, 45, 70, 90)], .009, cr, 5, 1)
    g.box((0, .335, .985), (.17, .13, .10), pa, .035); g.lathe([(.05, -.06), (.082, -.01), (.085, .02), (.072, .028)], (0, .40, .99), (0, 1, .05), pa, 18); g.lathe([(.086, .012), (.080, .032), (.072, .028)], (0, .40, .99), (0, 1, .05), cr, 18); g.lathe([(.072, .024), (.035, .038), (0, .042)], (0, .40, .99), (0, 1, .05), lens(), 16); g.lathe([(.04, 0), (.04, .008), (0, .012)], (0, .30, 1.03), (0, -.5, 1), bk, 12)
    for sx in (-1, 1):
        T([(sx * .06, .335, 1.0), (sx * .20, .31, 1.02), (sx * .32, .25, 1.015)], .016, pa, 8); g.cyl((sx * .23, .297, 1.02), (sx * .345, .235, 1.013), .020, bk, 10); T([(sx * .18, .335, 1.01), (sx * .31, .31, 1.0)], .005, cr, 4, 1); T([(sx * .17, .32, 1.03), (sx * .25, .31, 1.13)], .005, cr, 4, 1); g.lathe([(.043, -.010), (.043, .005), (.036, .008)], (sx * .26, .31, 1.16), (0, -1, 0), cr, 14)
    g.lathe([(.05, -.02), (.055, .01), (.03, .02)], (.06, .425, .66), (0, 1, 0), cr, 12)
    g.box((0, -.90, .50), (.085, .04, .06), red, .012); d.decal((-.09, -.945, .335), (.18, 0, 0), (0, .02, .085), da, UV(0, 0, 1024, 420)); g.box((0, -.935, .378), (.19, .008, .095), bk, 0, (-13, 0, 0)); d.decal((.10, .905, .43), (-.20, 0, 0), (0, -.01, .07), da, UV(0, 0, 1024, 420))
    g.box((0, .897, .465), (.21, .008, .08), bk, 0); g.box((0, .86, .44), (.03, .08, .02), ir, 0)
    # motore, scarico, cavalletto
    g.box((.10, -.48, .27), (.16, .30, .18), ir, .03); g.cyl((-.02, -AX, R), (.12, -AX, R), .05, ir, 10); T([(.06, -.36, .20), (-.05, -.44, .15), (-.10, -.62, .14)], .032, ir, 8, 1); T([(-.10, -.62, .14), (-.11, -.92, .16)], .014, st, 6, 1)
    for sx in (-1, 1): T([(sx * .08, -.12, .23), (sx * .13, -.20, .10), (sx * .16, -.22, .012)], .010, ir, 5, 1)
    g.tassel((.33, .235, 1.0), .14, bk, red, .012); w = [wheel('scooter_wheel_f', (0, AX, R), R, .09, .135, M, cr, 26), wheel('scooter_wheel_r', (0, -AX, R), R, .09, .135, M, cr, 26)]
    return finish(g, d, w, [], res, (0, -.12, .80))


# ---------------------------------------------------------------- macchine: utilitaria, jeep, pickup
def shell(g, poly, w, m, taper=0., z0=0., bevel=0.):
    """Profilo (y,z) estruso su ±w; taper: quanto si stringe per metro sopra z0 (tetto piu' stretto)."""
    g.loft([[(s * (w - taper * max(0, z - z0)), y, z) for y, z in poly] for s in (-1, 1)], m, bevel=bevel)


def plate(name, bg, text, sticker, sbg='#1d5aa6', sfg='#f6e7b0'):
    """Targa (in alto, 4:1) e adesivo in gurmukhi (sotto)."""
    return svg(name, f'''<rect width="1024" height="256" fill="{bg}"/><rect x="8" y="8" width="1008" height="240" fill="none" stroke="#111" stroke-width="10"/><text x="512" y="176" font-size="140" text-anchor="middle" font-family="Helvetica" font-weight="bold" fill="#111">{text}</text>
      <rect y="260" width="1024" height="200" fill="{sbg}"/><rect x="10" y="270" width="1004" height="180" fill="none" stroke="#f4c224" stroke-width="10"/><text x="512" y="405" font-size="130" {FONT} fill="{sfg}">{sticker}</text>''')
PL, STK = UV(0, 0, 1024, 256), UV(0, 260, 1024, 460)


def cabin(g, pa, bk, se, W, zb, pillars, mirror_y, seat, wheel_at, dash_y, hr):
    """Montanti, specchietti, righe delle porte, sedili e volante: guida a destra come in Punjab."""
    for sx in (-1, 1):
        for a, b, r in pillars: g.tube([(sx * a[0], a[1], a[2]), (sx * b[0], b[1], b[2])], r, pa, 6, 1)
        g.tube([(sx * (W - .03), mirror_y, zb + .02), (sx * (W + .06), mirror_y + .02, zb + .08)], .012, bk, 4, 1); g.box((sx * (W + .09), mirror_y + .02, zb + .12), (.10, .04, .09), bk, .012)
        g.box((sx * seat[0], seat[1] - .26, (zb + hr) / 2 - .06), (.46, .10, hr - zb - .04), se, .03, (-9, 0, 0)); g.box((sx * seat[0], seat[1] - .30, hr), (.24, .08, .12), se, .03)
    g.box((0, dash_y, zb + .06), (2 * W - .2, .30, .14), bk, .02); g.ring((seat[0], wheel_at, zb + .22), (0, 1, .7), .17, .014, bk, 18, 5); g.cyl((seat[0], wheel_at + .02, zb + .2), (seat[0], dash_y, zb + .06), .02, bk, 6)


def car(res):
    M = lib(); bk, cr, red, yel = (M[k] for k in 'black chrome red yellow'.split()); gl = glass()
    pa = mat('car_paint', (.60, .58, .52), .34, dust=.55, wear=.35, wearcol=(.20, .12, .06)); se = mat('car_seat', (.16, .10, .07), .7, dust=.3); DENSITY.update(car_paint=1.1)
    da = mat('car_art', (.5, .5, .5), .42, img=plate('car', '#f2efe2', 'PB 08 AK 5521', 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ'), dust=.4)
    g, d = G('car'), G('car_dec'); AX, R, W, ZB = 1.10, .28, .75, .92
    shell(g, [(-1.70, .44), (-1.64, .36)] + arch(-AX, .36, .32) + arch(AX, .36, .32) + [(1.72, .36), (1.84, .44), (1.86, .64), (1.82, .82), (1.0, ZB), (-1.62, .96), (-1.72, .90)], W, pa, bevel=.02)
    shell(g, [(1.0, ZB), (.18, 1.38), (-1.40, 1.40), (-1.62, .96)], W - .04, gl, .25, ZB)
    rw = W - .04 - .25 * .48; g.box((0, -.61, 1.415), (2 * rw + .04, 1.66, .05), pa, .02)
    cabin(g, pa, bk, se, W, ZB, [((W - .04, 1.0, ZB + .01), (rw, .18, 1.39), .03), ((W - .03, -.45, ZB + .01), (rw, -.45, 1.40), .035), ((W - .03, -1.60, .97), (rw, -1.38, 1.40), .06)], .86, (.36, -.15), .50, .74, 1.24)
    for sx in (-1, 1):
        for y in (.05, -.95): g.box((sx * (W + .002), y, .64), (.006, .012, .50), bk, 0)
        for y in (-.10, -1.05): g.box((sx * (W + .01), y, .84), (.02, .12, .03), cr, .004)
        g.box((sx * .55, 1.86, .68), (.30, .04, .14), cr, .01); g.box((sx * .55, 1.875, .68), (.26, .02, .11), lens(), .008); g.box((sx * .78, 1.80, .68), (.05, .10, .08), yel, .008)
        g.box((sx * .60, -1.71, .80), (.20, .04, .16), red, .01); g.box((sx * .60, -1.72, .70), (.20, .03, .05), yel, .006)
    g.box((0, 1.87, .68), (.62, .03, .12), bk, .01)
    for i in range(3): g.box((0, 1.885, .64 + i * .04), (.58, .01, .012), cr, 0)
    g.box((0, 1.90, .44), (1.56, .12, .13), bk, .03); g.box((0, -1.76, .46), (1.56, .10, .13), bk, .03)
    d.decal((.22, 1.965, .40), (-.44, 0, 0), (0, 0, .11), da, PL); d.decal((-.22, -1.815, .42), (.44, 0, 0), (0, 0, .11), da, PL); d.decal((-.34, -1.555, 1.12), (.68, 0, 0), (0, .063, .126), da, STK)
    w = [wheel('car_wheel_fr', (.63, AX, R), R, .17, .18, M, M['steel'], 22), wheel('car_wheel_rr', (.63, -AX, R), R, .17, .18, M, M['steel'], 22)]
    return finish(g, d, w, [('fl', -.63, AX, 0), ('rl', -.63, -AX, 1)], res, (.36, -.15, .62))


def jeep(res):
    M = lib(); bk, cr, red, yel, rub = (M[k] for k in 'black chrome red yellow rubber'.split()); gl = glass()
    pa = mat('jp_paint', (.30, .03, .02), .36, dust=.65, wear=.4, wearcol=(.18, .12, .08)); se = mat('jp_seat', (.05, .05, .05), .7, dust=.4); DENSITY.update(jp_paint=1.1)
    da = mat('jp_art', (.5, .5, .5), .42, img=plate('jp', '#f2efe2', 'PB 10 JT 0786', 'ਪੰਜਾਬ', '#14181c', '#f4c224'), dust=.5)
    g, d = G('jeep'), G('jeep_dec'); AX, R, W, ZB = 1.22, .37, .84, 1.02
    shell(g, [(-1.86, .58), (-1.80, .50)] + arch(-AX, .50, .42) + arch(AX, .50, .42) + [(1.98, .50), (2.08, .58), (2.10, .98), (1.10, ZB), (-1.84, ZB)], W, pa, bevel=.02)
    shell(g, [(1.10, ZB), (.88, 1.82), (-1.78, 1.84), (-1.84, ZB)], W - .03, gl, .08, ZB)
    rw = W - .03 - .08 * .82; g.box((0, -.46, 1.87), (2 * rw + .08, 2.72, .08), bk, .03)
    for sx in (-1, 1):
        g.box((sx * (rw + .045), -1.28, 1.43), (.03, 1.0, .80), bk, .01, (0, -sx * 4.6, 0))   # fianchi posteriori chiusi del tetto rigido
        for yc in (AX, -AX): g.prism(arch(yc, .50, .50) + arch(yc, .50, .42)[::-1], sx * (W - .01), sx * (W + .07), bk, 0)
        g.box((sx * (W + .03), 0, .50), (.14, 1.3, .04), bk, .01)
        g.lathe([(.105, -.02), (.112, .02), (.095, .03)], (sx * .58, 2.10, .84), (0, 1, 0), cr, 16); g.lathe([(.095, .02), (.05, .04), (0, .046)], (sx * .58, 2.10, .84), (0, 1, 0), lens(), 14)
        g.box((sx * .80, 2.08, .72), (.08, .06, .06), yel, .008); g.box((sx * .76, -1.87, .92), (.10, .04, .22), red, .01); g.box((sx * .76, -1.875, .77), (.10, .03, .06), yel, .006)
        g.box((sx * (W + .002), .30, .76), (.006, .012, .50), bk, 0); g.box((sx * (W + .01), .0, .92), (.02, .12, .03), cr, .004)
    cabin(g, pa, bk, se, W, ZB, [((W - .03, 1.10, ZB + .01), (rw + .01, .88, 1.83), .035), ((W - .03, -.15, ZB + .01), (rw + .005, -.15, 1.84), .04)], .98, (.40, -.05), .60, .84, 1.56)
    g.box((0, -1.42, ZB + .20), (1.3, .12, .42), se, .03)
    g.box((0, 2.115, .80), (.70, .03, .26), bk, .01)
    for i in range(3): g.box((0, 2.13, .72 + i * .08), (.66, .012, .02), cr, 0)
    g.box((0, 2.16, .60), (1.80, .14, .18), bk, .02); g.box((0, -1.92, .60), (1.80, .12, .16), bk, .02)
    c = (0, -1.96, 1.08); g.lathe([(.22, -.12), (.33, -.13), (.37, -.08), (.37, .08), (.33, .13), (.22, .12)], c, (0, -1, 0), rub, 20, True); g.lathe([(.30, .13), (.30, .145), (0, .15)], c, (0, -1, 0), bk, 18); g.box((0, -1.86, 1.08), (.14, .12, .14), bk, .01)
    d.decal((-.25, -2.118, 1.03), (.5, 0, 0), (0, 0, .1), da, STK); d.decal((.22, 2.235, .56), (-.44, 0, 0), (0, 0, .11), da, PL); d.decal((-.22, -1.985, .56), (.44, 0, 0), (0, 0, .11), da, PL)
    w = [wheel('jeep_wheel_fr', (.70, AX, R), R, .26, .20, M, bk, 24), wheel('jeep_wheel_rr', (.70, -AX, R), R, .26, .20, M, bk, 24)]
    return finish(g, d, w, [('fl', -.70, AX, 0), ('rl', -.70, -AX, 1)], res, (.40, -.05, .80))


def pickup(res):
    M = lib(); bk, cr, red, yel, ir = (M[k] for k in 'black chrome red yellow iron'.split()); gl = glass()
    pa = mat('pk_paint', (.16, .25, .33), .36, dust=.7, wear=.5, wearcol=(.20, .14, .09)); se = mat('pk_seat', (.20, .14, .09), .7, dust=.4); DENSITY.update(pk_paint=1.1)
    sk = mat('sack', (.42, .32, .18), .95, dust=.5); al = mat('milkcan', (.55, .56, .57), .32, .9, dust=.35)
    da = mat('pk_art', (.5, .5, .5), .42, img=plate('pk', '#e8b90f', 'PB 08 CG 4417', 'ਵਾਹਿਗੁਰੂ', '#8f1717'), dust=.5)
    g, d = G('pickup'), G('pickup_dec'); AX, R, W, ZB, BY = 1.45, .34, .84, 1.0, -.55
    shell(g, [(-2.36, .58), (-2.30, .50)] + arch(-AX, .50, .39) + arch(AX, .50, .39) + [(2.26, .50), (2.36, .58), (2.38, .92), (1.15, ZB), (BY, ZB), (BY, .92), (-2.36, .92)], W, pa, bevel=.015)
    shell(g, [(1.15, ZB), (.60, 1.68), (-.42, 1.70), (-.50, ZB)], W - .03, gl, .10, ZB)
    rw = W - .03 - .10 * .70; g.box((0, .09, 1.70), (2 * rw + .04, 1.06, .05), pa, .02)
    cabin(g, pa, bk, se, W, ZB, [((W - .03, 1.15, ZB + .01), (rw, .60, 1.69), .035), ((W - .03, -.46, ZB + .01), (rw, -.42, 1.70), .07)], 1.02, (.38, .05), .45, .90, 1.50)
    # cassone aperto
    L, yc = 2.36 + BY, (BY - 2.36) / 2
    for sx in (-1, 1): g.box((sx * (W - .03), yc, 1.13), (.06, L, .42), pa, .01); g.box((sx * (W - .03), yc, 1.35), (.08, L + .02, .04), bk, .008)
    g.box((0, BY - .03, 1.13), (2 * W, .06, .42), pa, .01); g.box((0, -2.33, 1.13), (2 * W, .06, .42), pa, .01); g.box((0, -2.37, 1.13), (1.2, .012, .02), cr, 0); g.box((0, yc, .93), (2 * W - .12, L - .1, .02), bk, 0)
    for x, y in ((-.45, -.85), (-.05, -.85), (-.45, -1.25)): g.lathe([(.15, 0), (.165, .03), (.165, .34), (.10, .44), (.10, .50), (.125, .51), (.125, .55), (.03, .57)], (x, y, .94), (0, 0, 1), al, 16)
    for c, s, a in (((.40, -1.0, 1.08), (.70, .45, .28), 8), ((.35, -1.70, 1.08), (.72, .46, .28), -6), ((-.30, -1.85, 1.08), (.75, .44, .28), 80)): sack(g, c, s, sk, a)
    for sx in (-1, 1):
        g.box((sx * .58, 2.38, .78), (.34, .04, .16), cr, .01); g.box((sx * .58, 2.395, .78), (.30, .02, .13), lens(), .008); g.box((sx * .80, 2.32, .78), (.05, .08, .08), yel, .008)
        g.box((sx * .78, -2.37, 1.05), (.10, .03, .22), red, .01); g.box((sx * (W + .002), .30, .78), (.006, .012, .46), bk, 0); g.box((sx * (W + .01), .0, .90), (.02, .12, .03), cr, .004)
    g.box((0, 2.39, .78), (.76, .03, .16), bk, .01)
    for i in range(4): g.box((0, 2.405, .72 + i * .04), (.72, .01, .012), cr, 0)
    g.box((0, 2.42, .56), (1.72, .10, .14), cr, .02); g.box((0, -2.40, .62), (1.60, .10, .12), bk, .02)
    d.decal((.22, 2.475, .43), (-.44, 0, 0), (0, 0, .11), da, PL); d.decal((-.22, -2.365, .82), (.44, 0, 0), (0, 0, .11), da, PL); d.decal((-.42, -2.366, 1.18), (.84, 0, 0), (0, 0, .16), da, STK)
    w = [wheel('pickup_wheel_fr', (.70, AX, R), R, .22, .19, M, M['white'], 22), wheel('pickup_wheel_rr', (.70, -AX, R), R, .22, .19, M, M['white'], 22)]
    return finish(g, d, w, [('fl', -.70, AX, 0), ('rl', -.70, -AX, 1)], res, (.38, .05, .70))


# ---------------------------------------------------------------- mietitrebbia (combine): ruote grandi davanti, sterza dietro, aspo a parte
def combine(res):
    M = lib(); bk, st, cr, ir, red, yel, rub = (M[k] for k in 'black steel chrome iron red yellow rubber'.split()); gl = glass()
    pa = mat('cb_paint', (.45, .04, .02), .4, dust=.8, wear=.45, wearcol=(.22, .15, .09)); hd = mat('cb_head', (.62, .40, .04), .45, dust=.85, wear=.5, wearcol=(.2, .14, .08)); se = mat('cb_seat', (.05, .05, .05), .7, dust=.5); DENSITY.update(cb_paint=1.0, cb_head=.9)
    da = mat('cb_art', (.5, .5, .5), .42, img=plate('cb', '#f2efe2', 'PB 10 CK 0052', 'ਕਿਰਤ ਕਰੋ', '#1d7a3a'), dust=.6)
    g, d = G('combine'), G('combine_dec'); FY, FR, RY, RR = 1.6, .75, -1.6, .45
    # corpo trebbiatore, serbatoio del grano sopra, piattaforma e cabina
    shell(g, [(-3.05, .95), (1.45, .95), (1.45, 1.95), (.2, 2.05), (-2.3, 2.05), (-3.1, 1.6)], .95, pa, bevel=.03)
    shell(g, [(-2.3, 2.0), (.5, 2.0), (.6, 2.75), (.3, 3.0), (-2.2, 3.0), (-2.4, 2.75)], 1.25, pa, bevel=.03)
    g.box((0, -.85, 3.03), (2.3, 2.6, .05), st, .01); g.box((0, -.85, 2.42), (2.52, 2.9, .06), yel, .005)
    g.box((0, 1.25, 1.95), (1.7, 1.5, .12), ir, .01)
    shell(g, [(.55, 2.0), (1.95, 2.0), (2.02, 3.25), (.55, 3.32)], .72, gl, .06, 2.0)
    g.box((0, 1.26, 3.36), (1.58, 1.62, .08), pa, .02); g.box((0, 1.98, 3.30), (1.5, .14, .06), bk, .01)
    for sx in (-1, 1):
        for y, z0 in ((1.98, 2.0), (.58, 2.0)): g.tube([(sx * .71, y, z0), (sx * .65, y + (.05 if y > 1 else 0), 3.32)], .03, bk, 6, 1)
        g.tube([(sx * .72, 1.9, 1.3), (sx * .72, 1.9, 1.95)], .02, st, 5, 1)
        g.box((sx * .82, 1.98, 3.26), (.12, .05, .08), lens(), .01); g.box((sx * .95, -3.04, 1.4), (.10, .04, .16), red, .01)
        g.box((sx * .96, -.4, 1.55), (.01, 2.0, .16), M['white'], 0)
    for i in range(4): g.box((0, 1.95 - i * .35, 1.2 - i * .1), (.7, .28, .04), ir, .005)   # scaletta
    g.box((.0, 1.05, 2.25), (.55, .50, .12), se, .03); g.box((0, .84, 2.55), (.55, .10, .55), se, .03, (-8, 0, 0)); g.ring((0, 1.55, 2.65), (0, 1, .7), .18, .015, bk, 18, 5); g.cyl((0, 1.6, 2.6), (0, 1.75, 2.1), .025, bk, 6)
    # canale di alimentazione e barra di taglio
    g.box((0, 2.05, 1.02), (1.2, 1.3, .55), pa, .02, (-24, 0, 0))
    g.prism([(2.45, .30), (3.42, .24), (3.52, .34), (3.4, .42), (2.7, .50), (2.55, 1.10), (2.42, 1.10)], -1.6, 1.6, hd, .01)
    for i in range(16): g.box((-1.5 + i * .2, 3.5, .30), (.06, .14, .04), st, 0)
    for sx in (-1, 1): g.prism([(2.45, .25), (3.75, .25), (2.6, 1.1)], sx * 1.58, sx * 1.66, hd, .008); g.cyl((sx * 1.62, 2.75, 1.35), (sx * 1.62, 3.05, 1.35), .03, st, 6)
    g.cyl((0, 2.62, .78), (0, 2.62, .78), .01, st, 4)
    g.tube([(-1.5, 2.75, 1.35), (1.5, 2.75, 1.35)], .025, st, 6, 1)
    # scarico del grano ripiegato sul fianco, spargipaglia dietro
    g.cyl((-1.3, .2, 2.85), (-1.3, -3.4, 2.95), .13, pa, 10); g.cyl((-1.3, -3.4, 2.95), (-1.3, -3.6, 2.7), .11, pa, 8)
    g.box((0, -3.2, 1.2), (1.6, .35, .35), bk, .02); g.box((.55, -1.6, 3.35), (.14, .14, .65), bk, .01)
    d.decal((-.22, -3.065, 1.62), (.44, 0, 0), (0, 0, .11), da, PL)
    for sx in (-1, 1): side(d, sx, -2.1, .3, 1.252, 2.35, 2.35 + 2.4 / 5.12, da, STK)
    # aspo: ruota a parte
    rl = G('combine_reel', (0, 3.05, 1.35)); c = V((0, 3.05, 1.35)); rl.cyl(c - V((1.5, 0, 0)), c + V((1.5, 0, 0)), .06, st, 10)
    for i in range(6):
        a = TAU * i / 6; p = c + V((0, cos(a) * .45, sin(a) * .45)); rl.tube([(-1.5, p.y, p.z), (1.5, p.y, p.z)], .02, hd, 5, 1)
        for x in (-1.4, 0, 1.4): rl.tube([(x, c.y, c.z), (x, p.y, p.z)], .012, st, 4, 1)
    w = [wheel('combine_wheel_fr', (1.25, FY, FR), FR, .55, .40, M, hd, 30), wheel('combine_wheel_rr', (1.0, RY, RR), RR, .30, .26, M, hd, 24), rl]
    return finish(g, d, w, [('fl', -1.25, FY, 0), ('rl', -1.0, RY, 1)], res, (0, 1.05, 2.33))


# ---------------------------------------------------------------- anteprime ed export
LODS = {'bus': (1150, .45), 'truck': (1150, .42), 'tempu': (1100, .22), 'rikshaw': (1100, .20), 'scooter': (1000, .14), 'car': (1100, .2), 'jeep': (1150, .2), 'pickup': (1150, .2), 'combine': (1150, .3)}
VIEWS = {'bus': ({'34': ((-7.5, -9.5, 3.6), (0, .8, 1.4), 42), 'back': ((7.5, 11, 4.2), (0, .8, 1.5), 42), 'side': ((13, .8, 2.), (0, .8, 1.5), 42)}, 0),
         'truck': ({'34': ((-6, -8, 2.8), (0, .1, 1.4), 42), 'back': ((5.5, 8.5, 3.6), (0, .3, 1.4), 42), 'side': ((-11, .2, 2.), (0, .2, 1.5), 42)}, 0),
         'ganna_load': ({'34': ((-5.4, -2.4, 1.9), (0, 2.8, 1.1), 40), 'back': ((4.4, 9.4, 1.6), (0, 3.2, 1.1), 40), 'side': ((-8.5, 3, 1.4), (0, 3, 1.1), 42)}, -.45),
         'tempu': ({'34': ((-3.2, -3.8, 1.8), (0, .1, .8), 45), 'back': ((3.0, 4.0, 2.0), (0, .1, .8), 45), 'side': ((-5.2, .1, 1.2), (0, .1, .85), 45)}, 0),
         'rikshaw': ({'34': ((-2.6, -3.0, 1.6), (0, .1, .85), 45), 'back': ((2.4, 3.2, 1.7), (0, .1, .85), 45), 'side': ((-4.4, .1, 1.1), (0, .1, .9), 45)}, 0),
         'scooter': ({'34': ((-1.7, -2.2, 1.2), (0, 0, .58), 45), 'back': ((1.7, 2.2, 1.2), (0, 0, .58), 45), 'side': ((-3.1, 0, .8), (0, 0, .6), 45)}, 0),
         **{n: ({'34': ((-4.2 * k, -5.0 * k, 2.2), (0, .1, .8), 45), 'back': ((4.0 * k, 5.2 * k, 2.4), (0, .1, .8), 45), 'side': ((-7.0 * k, .1, 1.3), (0, .1, .85), 45)}, 0) for n, k in (('car', 1.), ('jeep', 1.1), ('pickup', 1.25), ('combine', 1.9))}}
ASSETS = {f.__name__: f for f in (bus, truck, ganna_load, tempu, rikshaw, scooter, car, jeep, pickup, combine)}


def contact(files, cols, out):
    """Unisce le anteprime in un solo foglio."""
    im = [bpy.data.images.load(f) for f in files]; w, h = im[0].size; rows = -(-len(im) // cols); A = np.zeros((rows * h, cols * w, 4), np.float32); A[..., 3] = 1
    for i, m in enumerate(im): p = np.empty(w * h * 4, np.float32); m.pixels.foreach_get(p); y = rows - 1 - i // cols; A[y * h:(y + 1) * h, i % cols * w:(i % cols + 1) * w] = p.reshape(h, w, 4)
    o = bpy.data.images.new('contact', cols * w, rows * h); o.pixels.foreach_set(A.ravel()); o.filepath_raw = out; o.file_format = 'PNG'; o.save()


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    names = a[0].split(',') if a and a[0] != 'all' else list(ASSETS); out = a[1] if len(a) > 1 and a[1] else os.path.join(ROOT, 'public/models/traffic.glb')
    bpy.ops.wm.read_factory_settings(use_empty=True); roots, over = [], []
    for n in names:
        o = ASSETS[n](int(a[3]) if len(a) > 3 else 512); l = ganna_load(0, True) if n == 'ganna_load' else lod(o, *LODS[n]); roots += [o, l]
        bpy.context.view_layer.update(); P = [q.matrix_world @ V(c) for q in [o, *o.children_recursive] if q.type == 'MESH' for c in q.bound_box]
        print('DIM', n, 'LxWxH', [round(max(p[i] for p in P) - min(p[i] for p in P), 2) for i in (1, 0, 2)], 'tris', total(o), 'lod', total(l), 'mat', len(o.data.materials))
        if total(o) > LIMIT.get(n, 6000) or total(l) >= 1200: over.append(n)
    assert not over, f'troppi triangoli: {over}'
    export(out, roots)
    if len(a) > 2 and a[2]:
        veh.STAGE = stage(); files = []; tr = []
        if 'ganna_load' in names: t = veh.trolley(512); tr = [q for q in (t, *t.children_recursive) if 'grain' not in q.name]; t.location = (0, 0, 0)
        for r in roots:
            only(r); bpy.data.objects.get('trolley_grain') and setattr(bpy.data.objects['trolley_grain'], 'hide_render', True); lo = r.name.endswith('_lod1'); v, z = VIEWS[r.name.replace('_lod1', '')]
            for q in tr: q.hide_render = not r.name.startswith('ganna')
            v = {'34': v['34']} if lo else v; shots(a[2], r.name, v, (460, 320), z); files += [os.path.join(a[2], f'{r.name}_{k}.png') for k in v]
        contact(files, 4, os.path.join(a[2], 'sheet.png'))
