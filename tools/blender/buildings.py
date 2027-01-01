"""Edifici del pind -> public/models/buildings.glb + buildings-colliders.json.
Tutto:      Blender -b --factory-startup -P tools/blender/buildings.py
Anteprima:  ... -P tools/blender/buildings.py -- <cartella png> house_a,shop   (non esporta)
Coordinate Blender (fronte = -Y). Il costruttore B e' usato anche da props.py."""
import bpy, bmesh, sys, os, json, math, random, subprocess
import numpy as np
from math import pi, sin, cos, radians
from contextlib import contextmanager
from mathutils import Vector as V, Matrix as Mx, noise
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TEX = os.path.join(ROOT, "assets-src/textures")   # JPEG sources; the game loads the KTX2 copies in public/textures
MODELS = os.path.join(ROOT, "public/models")
# metri coperti da una ripetizione (solo anteprima; stimati contando i mattoni)
SIZE = dict(red_brick_03=1.05, brick_wall_09=2.25, worn_brick_floor=2.2, corrugated_iron_02=2.2, worn_plaster_wall=2.6, reed_roof_04=2.5)

# nome -> tinta (tex_*) oppure (colore, metallic, roughness[, immagine])
BRICK, BRICKR, PLA, CLAY, CON, TIN, FLOOR = ("tex_brick_wall_09__terracotta", "tex_red_brick_03", "tex_worn_plaster_wall",
    "tex_clay_plaster", "tex_concrete_wall_007", "tex_corrugated_iron_02", "tex_worn_brick_floor")
FLOORB = "tex_brick_wall_09__floor"
PEACH, MAROON = "tex_painted_plaster_wall__peach", "tex_painted_plaster_wall__maroon"
CREAM, WHITE, MINT, PINK, ALGAE, DUNG = ("tex_painted_plaster_wall__cream", "tex_painted_plaster_wall__white", "tex_painted_plaster_wall__mint",
    "tex_painted_plaster_wall__pink", "tex_concrete_wall_007__algae", "tex_clay_plaster__mud")
MATS = {
    BRICK: (1, .66, .47), CREAM: (1, .86, .58), WHITE: (1, 1, 1), MINT: (.62, .92, .80), PINK: (1, .70, .60),
    FLOORB: (1, .80, .60), ALGAE: (.42, .55, .30), DUNG: (.78, .72, .66), "tex_red_brick_03": (1, .86, .74), "tex_corrugated_iron_02": (1, .95, .88),
    # tinta per-vertice (COLOR_0): pochi materiali, molti colori
    "paint": ((1, 1, 1), 0, .42), "matte": ((1, 1, 1), 0, .9), "metal": ((1, 1, 1), .75, .42), "steel": ((1, 1, 1), 1, .22),
    "gold": ((.86, .58, .17), .85, .33), "glass_dark": ((.03, .04, .045), 0, .08), "marble": ((.74, .73, .70), 0, .3), "whitewash": ((.80, .79, .75), 0, .7),
    "wood": ((1, 1, 1), 0, .75, "wood"), "straw": ((1, 1, 1), 0, .95, "straw"), "jute": ((1, 1, 1), 0, .95, "jute"),
    "tile": ((1, 1, 1), 0, .25, "tile"), "grime": ((1, 1, 1), 0, .95, "grime"), "flag_cloth": ((1, 1, 1), 0, .8, "flag"),
    "rope": ((1, 1, 1), 0, .9, "rope"), "sign_face": ((.82, .84, .80), 0, .45), "grain": ((1, 1, 1), 0, .85, "grain"),
    PEACH: (1, .74, .42), MAROON: (.52, .16, .12), "name_face": ((.80, .74, .60), 0, .4), "sale_face": ((.85, .83, .76), 0, .5), "shamiana_cloth": ((1, 1, 1), 0, .85, "shamiana"), "drape": ((1, 1, 1), 0, .75), "crack": ((1, 1, 1), 0, .95, "crack"),
}
GLOW = {"lamp_glow": (1, .60, .22), "lamp_glow__red": (1, .06, .03), "lamp_glow__green": (.05, .9, .12), "lamp_glow__blue": (.06, .22, 1), "lamp_glow__yellow": (1, .75, .05)}   # emissivi
MATS |= {k: (c, 0, .4) for k, c in GLOW.items()}; GLOW["gur_hot"] = (.80, .22, .02)
MATS |= {"gur_hot": ((.36, .10, .012), 0, .5), "water_dark": ((.02, .035, .03), 0, .06), **{k + "_face": ((.82, .80, .72), 0, .45) for k in ("dhaba", "bus", "school", "stadium")}}
# texture Poly Haven aggiunte per le case d..h (il gioco le ripete ogni 2 m)
NBR, LIPAI, REED, SHUT, FTILE, TERR, PLANK = ("tex_medieval_red_brick", "tex_patterned_clay_plaster", "tex_reed_roof_04", "tex_painted_metal_shutter__green",
    "tex_rectangular_facade_tiles", "tex_terrazzo_tiles", "tex_weathered_planks")
MATS |= {LIPAI: (1, .9, .8), SHUT: (.62, .9, .8), NBR: (1, .9, .82)}
TWOSIDED = {"flag_cloth", TIN, "rope", "grime", "shamiana_cloth", "drape", REED}
WOOD, OLDWOOD, IRON, RUST, BLUE, GREEN, BLACK = (.62, .42, .27), (.42, .32, .24), (.23, .24, .25), (.33, .17, .10), (.10, .27, .45), (.10, .27, .19), (.025, .025, .028)


# ---------- texture procedurali incorporate ----------
def _blur(a, n):
    for _ in range(n):
        a = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 5
    return a

def _strands(n, count, length, rng, angle, spread):
    h = np.zeros((n, n)); c = np.zeros((n, n))
    for k in range(count):
        a = angle + rng.normal() * spread; x, y = rng.random(2) * n; l = length * rng.uniform(.5, 1.3)
        t = np.linspace(0, l, int(l) + 1)
        i, j = ((y + t * sin(a)) % n).astype(int), ((x + t * cos(a)) % n).astype(int)
        h[i, j] = k / count; c[i, j] = rng.random()
    return h, c

def _inpoly(X, Y, pts):
    r = np.zeros(X.shape, bool)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
        if y0 != y1:
            r ^= ((y0 > Y) != (y1 > Y)) & (X < (x1 - x0) * (Y - y0) / (y1 - y0) + x0)
    return r

def khanda(X, Y):
    """Maschera del Khanda, centrato, altezza ~2 (Y in alto)."""
    ax = abs(X)
    # spada centrale a doppio taglio: lama che si allarga in alto, guardia, impugnatura, pomo
    blade = [(0, 1.0), (.075, .87), (.115, .72), (.10, .56), (.07, .40), (.055, .1), (.055, -.42), (0, -.42)]
    m = _inpoly(ax, Y, [(-.01, 1.0)] + blade[1:] + [(-.01, -.42)])
    m |= (ax < .15) & (abs(Y + .45) < .035)
    m |= (ax < .035) & (Y < -.42) & (Y > -.72)
    m |= X**2 + (Y + .76)**2 < .062**2
    # chakkar
    r = np.hypot(X, Y - .12); m |= (r < .43) & (r > .345)
    # due kirpan: archi esterni che si incrociano in basso
    for s in (1, -1):
        x = X * s
        # falce tra due cerchi: la punta sale all'esterno, il manico incrocia sotto
        o = np.hypot(x + .04, Y - .13); i = np.hypot(x + .115, Y - .19)
        ang = np.degrees(np.arctan2(Y - .13, x + .04))
        m |= (o < .70) & (i > .665) & (ang > -100) & (ang < 58) & (r > .43)
        # manico oltre l'incrocio
        p0, p1 = np.array([-.10, -.565]), np.array([-.40, -.70]); d = p1 - p0
        t = np.clip(((x - p0[0]) * d[0] + (Y - p0[1]) * d[1]) / (d @ d), 0, 1)
        m |= np.hypot(x - p0[0] - t * d[0], Y - p0[1] - t * d[1]) < .036
        m |= np.hypot(x + .415, Y + .705) < .055
        g = np.array([.42, -.9]); q = np.array([-.13, -.58])
        u = (x - q[0]) * g[0] + (Y - q[1]) * g[1]; w = (x - q[0]) * g[1] - (Y - q[1]) * g[0]
        m |= (abs(u) < .10) & (abs(w) < .028)
    return m

def proc(name):
    rng = np.random.default_rng(7); n = 512; a = None; nor = None
    y, x = np.mgrid[0:n, 0:n] / n
    if name == "wood":
        g = _blur(rng.random((n, n)), 1); g = sum(np.roll(g, k, 0) for k in range(-24, 25)) / 49
        g = (g - g.min()) / np.ptp(g)
        plank = np.floor(x * 8); seam = np.minimum((x * 8) % 1, 1 - (x * 8) % 1) < .03
        g = .55 + .45 * g + .12 * np.sin(plank * 12.9)
        g = np.where(seam, g * .45, g); rgb = g[..., None] * np.array([1, .95, .88]); nor = g * 1.2
    elif name == "straw":
        h, c = _strands(n, 14000, 46, rng, pi / 2, .55); b = .25 + .75 * h**1.3
        rgb = (b * (.8 + .3 * c))[..., None] * np.array([.58, .40, .17]); nor = _blur(h, 1) * 2
    elif name == "grain":
        gx, gy = np.meshgrid(np.arange(64), np.arange(64)); p = np.stack([gx, gy], -1) + rng.uniform(-.3, .3, (64, 64, 2)); an = rng.uniform(0, pi, (64, 64)); co = rng.random((64, 64))
        X, Y = x * 64, y * 64; best = np.zeros((n, n)); col = np.zeros((n, n))
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                i, j = (np.floor(Y).astype(int) + di), (np.floor(X).astype(int) + dj); q = p[i % 64, j % 64]; A = an[i % 64, j % 64]
                dx, dy = X - (q[..., 0] + (j - j % 64)), Y - (q[..., 1] + (i - i % 64))
                u, v = dx * np.cos(A) + dy * np.sin(A), -dx * np.sin(A) + dy * np.cos(A)
                h = np.clip(1 - (u / .85)**2 - (v / .42)**2, 0, 1); k = h > best; best[k] = h[k]; col[k] = co[i % 64, j % 64][k]
        rgb = ((.35 + .65 * np.sqrt(best)) * (.8 + .3 * col))[..., None] * np.array([.60, .34, .12]); nor = np.sqrt(best)
    elif name == "jute":
        w = abs(np.sin(x * pi * 64)) * (np.sin(x * pi * 64) * np.sin(y * pi * 64) > 0) + abs(np.sin(y * pi * 64)) * (np.sin(x * pi * 64) * np.sin(y * pi * 64) <= 0)
        w = w * (.75 + .35 * _blur(rng.random((n, n)), 2)); rgb = (.35 + .65 * w)[..., None] * np.array([.46, .32, .17]); nor = w * .8
    elif name == "tile":   # lastre 25x50 cm su 1 m
        yy = y * 4; xx = x * 2 + .5 * (np.floor(yy) % 2); gx, gy = xx % 1, yy % 1
        grout = (np.minimum(gx, 1 - gx) < .008) | (np.minimum(gy, 1 - gy) < .016)
        v = .84 + .1 * np.sin(np.floor(xx) * 7.1 + np.floor(yy) * 3.7) + .25 * (_blur(rng.random((n, n)), 12) - .5)
        rgb = v[..., None] * np.array([.62, .40, .30]); rgb[grout] = (.55, .52, .48)
    elif name == "rope":   # intreccio diagonale del manji, alpha tra le corde
        U, W = (x + y) * 14, (x - y) * 14; fu, fw = U % 1, W % 1
        ru, rw = np.sin(pi * np.clip(fu / .78, 0, 1)), np.sin(pi * np.clip(fw / .78, 0, 1)); over = (np.floor(U) + np.floor(W)) % 2 == 0
        h = np.where(over, np.where(ru > .02, ru + .5, rw), np.where(rw > .02, rw + .5, ru)); a = (np.maximum(ru, rw) > .02).astype(float)
        tw = .85 + .15 * np.sin((np.where(over, W, U)) * 2 * pi * 5); rgb = ((.45 + .4 * h) * tw)[..., None] * np.array([.62, .48, .28])
    elif name == "grime":  # sinistra: colature dall'alto; destra: umido/fango dal basso
        w = _blur(rng.random((1, n)).repeat(8, 0), 3)[0]; w = (w - w.min()) / np.ptp(w); top = 1 - y[::-1]   # riga 0 = basso
        lenv = .25 + .75 * w; hh = 2 * x % 1; edge = np.clip(np.minimum(hh, 1 - hh) * 6, 0, 1)
        d = y[::-1] / lenv; s = np.clip(1 - d, 0, 1) * (.35 + .65 * w) * edge * .75
        nb = sum(_blur(rng.random((n, n)), k) * k**.5 for k in (4, 16, 40)); nb = (nb - nb.min()) / np.ptp(nb)
        b = np.clip(1.15 - y / (.25 + .75 * nb), 0, 1) * edge * .7
        left = x < .5; a = np.where(left, s, b)
        rgb = np.where(left[..., None], np.array([.05, .047, .04]), np.array([.13, .09, .055])) * np.ones((n, n, 1))
    elif name == "shamiana":   # 1 ripetizione = 2 m: teli rosso/giallo/verde/giallo con rosoni e bordi
        k = np.floor(x * 4).astype(int); fx, fy = (x * 4) % 1, (y * 4) % 1; C = np.array([[.55, .02, .015], [.86, .42, .01], [.02, .22, .06], [.86, .42, .01]]); rgb = C[k].copy()
        R, A = np.hypot(fx - .5, fy - .5), np.arctan2(fy - .5, fx - .5); al = np.array([[.90, .55, .05], [.50, .02, .02], [.90, .60, .08], [.02, .20, .06]])[k]
        m = (R < .30 + .06 * np.cos(8 * A)) & (R > .23 + .05 * np.cos(8 * A)) | (R < .15 + .05 * np.cos(6 * A)) & (R > .05); m |= np.hypot(np.minimum(fx, 1 - fx) - .13, np.minimum(fy, 1 - fy) - .13) < .045
        rgb[m] = al[m]; e = np.minimum(fx, 1 - fx); rgb[(e < .045) & (e > .02)] = (.85, .80, .70); rgb *= (.93 + .07 * np.sin(y * 900))[..., None]
    elif name == "crack":   # colpo al centro: buco con mattone a vista, crepe radiali e ad anello
        X, Y = x - .5, y - .5; R, A = np.hypot(X, Y), np.arctan2(Y, X); lo = _blur(rng.random((n, n)), 60); lo = (lo - lo.min()) / np.ptp(lo); hi = _blur(rng.random((n, n)), 3); hi = (hi - hi.min()) / np.ptp(hi)
        ed = .13 + .025 * np.sin(3 * A + 1) + .018 * np.sin(7 * A) + .012 * np.sin(13 * A + 2) + .05 * (lo - .5); d = R - ed; hole = d < 0
        cy = np.floor(Y / .075); mort = ((Y / .075) % 1 < .14) | (((X + .115 * (cy % 2)) / .23) % 1 < .05)
        br = np.where(mort[..., None], np.array([.30, .27, .22]), np.array([.36, .12, .055])) * (.55 + .6 * hi)[..., None] * np.clip(.35 - d * 14, .3, 1)[..., None]
        lip = (d >= 0) & (d < .022 + .03 * (hi - .5)); line = np.zeros((n, n)); t = np.linspace(0, 1, 500)
        def draw(px, py, w):
            for q, u, ww in zip(px, py, w):
                i, j = int((u + .5) * n), int((q + .5) * n)
                if 3 < i < n - 4 and 3 < j < n - 4: line[i - ww:i + ww + 1, j - ww:j + ww + 1] = 1
        for k in range(11):
            a = k * 2 * pi / 11 + rng.normal() * .2; L = rng.uniform(.30, .44); wa = np.cumsum(rng.normal(size=500)) * .008; rr = .10 + L * t * .9; draw(rr * np.cos(a + wa), rr * np.sin(a + wa), np.where(t < .35, 2, np.where(t < .7, 1, 0)))
            if k % 2:
                m = rng.integers(150, 300); a2 = a + wa[m] + rng.choice([-1, 1]) * .7; q = rr[m]; draw(q * np.cos(a + wa[m]) + .12 * t * np.cos(a2), q * np.sin(a + wa[m]) + .12 * t * np.sin(a2 + wa * .4), np.zeros(500, int))
        for q, a0, a1 in ((.23, .2, 1.7), (.25, 2.6, 3.9), (.31, 4.4, 5.5), (.22, 5.2, 6.1)): th = a0 + (a1 - a0) * t; q2 = q + np.cumsum(rng.normal(size=500)) * .0009; draw(q2 * np.cos(th), q2 * np.sin(th), np.zeros(500, int))
        a = np.where(hole, 1, np.where(lip, .95, np.where(line > 0, .85, np.clip(.35 - (d - .02) * 4, 0, .3) * hi)))
        rgb = np.where(hole[..., None], br, np.where(lip[..., None], np.array([.52, .48, .40]) * (.7 + .5 * hi)[..., None], np.where(line[..., None] > 0, np.array([.05, .04, .03]), np.array([.40, .36, .29]))))
    elif name == "flag":   # triangolo: u lungo la bandiera, khanda vicino all'asta
        n2 = 1024; y, x = np.mgrid[0:n2, 0:n2] / n2
        m = (khanda((x - .30) / .165, (y - .5) / .27)).astype(float); m = _blur(m, 1)
        base = np.array([.90, .46, .01]); wv = 1 + .04 * np.sin(x * 900) * np.sin(y * 900)
        rgb = (base * (1 - m[..., None]) + np.array([.013, .03, .10]) * m[..., None]) * wv[..., None]
    rgb = np.clip(rgb, 0, 1); s = np.where(rgb < .0031308, rgb * 12.92, 1.055 * rgb**(1 / 2.4) - .055)
    H, Wd = rgb.shape[:2]
    def img(nm, arr, alpha=None, nc=False):
        im = bpy.data.images.new(nm, Wd, H, alpha=alpha is not None)
        if nc: im.colorspace_settings.name = "Non-Color"
        im.pixels.foreach_set(np.dstack([arr, np.ones((H, Wd)) if alpha is None else alpha]).astype(np.float32).ravel())
        p = os.path.join(bpy.app.tempdir, nm + (".png" if alpha is not None else ".jpg")); im.filepath_raw = p
        im.file_format = "PNG" if alpha is not None else "JPEG"; im.save()
        im2 = bpy.data.images.load(p); im2.name = nm; im2.pack()
        if nc: im2.colorspace_settings.name = "Non-Color"
        bpy.data.images.remove(im); return im2
    c = img("p_" + name, s, a); nm = None
    if nor is not None:
        gx, gy = (np.roll(nor, 1, 1) - np.roll(nor, -1, 1)) * 1.6, (np.roll(nor, 1, 0) - np.roll(nor, -1, 0)) * 1.6
        l = np.sqrt(gx**2 + gy**2 + 1); nm = img("p_" + name + "_n", np.dstack([gx / l, gy / l, 1 / l]) * .5 + .5, nc=True)
    return c, nm

def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    m.use_backface_culling = name not in TWOSIDED
    d = MATS.get(name, (1, 1, 1))
    if name.startswith("tex_"): p.inputs["Base Color"].default_value = (*d, 1); p.inputs["Roughness"].default_value = .9; return m
    p.inputs["Base Color"].default_value = (*d[0], 1); p.inputs["Metallic"].default_value = d[1]; p.inputs["Roughness"].default_value = d[2]
    if name in GLOW: p.inputs["Emission Color"].default_value = (*GLOW[name], 1); p.inputs["Emission Strength"].default_value = .12 if name == "gur_hot" else 3
    if len(d) > 3:
        c, nor = proc(d[3]); t = nt.nodes.new("ShaderNodeTexImage"); t.image = c; nt.links.new(t.outputs[0], p.inputs["Base Color"])
        if name in ("grime", "rope", "crack"):
            a = t.outputs["Alpha"]
            if name == "rope":   # -> alphaMode MASK
                r = nt.nodes.new("ShaderNodeMath"); r.operation = "GREATER_THAN"; r.inputs[1].default_value = .5; nt.links.new(a, r.inputs[0]); a = r.outputs[0]
            nt.links.new(a, p.inputs["Alpha"])
        if nor:
            t = nt.nodes.new("ShaderNodeTexImage"); t.image = nor; k = nt.nodes.new("ShaderNodeNormalMap")
            nt.links.new(t.outputs[0], k.inputs[1]); nt.links.new(k.outputs[0], p.inputs["Normal"])
    return m


# ---------- costruttore ----------
class B:
    def __init__(s, seed=1):
        s.v, s.f, s.m, s.uv, s.t = [], [], [], [], []; s.M = Mx(); s.tint = (1, 1, 1); s.cols = []; s.rng = random.Random(seed); s.empties = {}; s.kids = []; s.seg = 1.2; s.minbev = 0

    @contextmanager
    def at(s, x=0, y=0, z=0, rz=0, rx=0, ry=0):
        o = s.M; s.M = o @ Mx.Translation((x, y, z)) @ Mx.Rotation(rz, 4, "Z") @ Mx.Rotation(rx, 4, "X") @ Mx.Rotation(ry, 4, "Y")
        yield; s.M = o

    @contextmanager
    def col(s, c):
        o = s.tint; s.tint = tuple(max(0, x) ** 1.3 for x in c); yield; s.tint = o   # tinte scritte "chiare": gamma 1.3

    def add(s, vs, fs, mat, uvs=None):
        k = len(s.v); vs = [V(p) for p in vs]; s.v += [s.M @ p for p in vs]
        for i, f in enumerate(fs):
            if uvs: uv = uvs[i] if mat != "jute" else [(p[0] * 2.5, p[1] * 2.5) for p in uvs[i]]   # trama fine
            else:
                e = [vs[j] for j in f]; n = (e[1] - e[0]).cross(e[2] - e[0])
                if len(e) > 3: n += (e[2] - e[0]).cross(e[3] - e[0])
                a = [abs(c) for c in n]
                uv = [(p.x, p.y) for p in e] if a[2] >= max(a[0], a[1]) * .99 else [(p.y, p.z) for p in e] if a[0] > a[1] else [(p.x, p.z) for p in e]
            s.f.append([j + k for j in f]); s.m.append(mat); s.uv.append(uv); s.t.append(s.tint)

    def loft(s, rings, mat, cap0=True, cap1=True, cyl=False, scale=1):
        n = len(rings[0]); vs = [p for r in rings for p in r]; fs, uvs = [], []; vv = 0
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]; u = 0; dv = max((V(b[j]) - V(a[j])).length for j in range(0, n, max(1, n // 4)))
            for j in range(n):
                k = (j + 1) % n; w = max((V(a[k]) - V(a[j])).length, (V(b[k]) - V(b[j])).length)
                q = [i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j]; t = [(u, vv), (u + w, vv), (u + w, vv + dv), (u, vv + dv)]; u += w
                if (V(a[k]) - V(a[j])).length < 1e-6: q, t = q[1:], t[1:]
                elif (V(b[k]) - V(b[j])).length < 1e-6: q, t = q[:3], t[:3]
                fs.append(q); uvs.append([(x * scale, y * scale) for x, y in t])
            vv += dv
        s.add(vs, fs, mat, uvs if cyl else None)
        if cap0: s.add(rings[0], [list(range(n))[::-1]], mat)
        if cap1: s.add(rings[-1], [list(range(n))], mat)

    def box(s, mat, x0, x1, y0, y1, z0, z1, bev=.008, seg=None):
        """Parallelepipedo smussato, suddiviso lungo l'asse maggiore."""
        lo, hi = (x0, y0, z0), (x1, y1, z1); L = [hi[i] - lo[i] for i in range(3)]; ax = L.index(max(L)); a, b = (ax + 1) % 3, (ax + 2) % 3; seg = seg or s.seg; bev = bev if min(L) >= s.minbev else 0
        if bev <= 0 and L[ax] <= seg * 1.5:
            c = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
            return s.add(c, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat)
        e = min(bev, min(L) * .3) if bev > 0 else 0
        def ring(t, k):
            A0, A1, B0, B1 = lo[a] + k, hi[a] - k, lo[b] + k, hi[b] - k; g = max(e - k * .4, 0)
            q = [(A0 + g, B0), (A1 - g, B0), (A1, B0 + g), (A1, B1 - g), (A1 - g, B1), (A0 + g, B1), (A0, B1 - g), (A0, B0 + g)] if e else [(A0, B0), (A1, B0), (A1, B1), (A0, B1)]
            o = []
            for p in q:
                w = [0, 0, 0]; w[ax] = t; w[a], w[b] = p; o.append(w)
            return o
        n = max(1, round(L[ax] / seg)); T0, T1 = lo[ax], hi[ax]
        R = ([ring(T0, e)] if e else []) + [ring(T0 + e + (T1 - T0 - 2 * e) * i / n, 0) for i in range(n + 1)] + ([ring(T1, e)] if e else [])
        s.loft(R, mat)

    def tube(s, mat, pts, r, seg=8, caps=True, scale=1):
        pts = [V(p) for p in pts]; R = []; t = (pts[1] - pts[0]).normalized(); n = t.orthogonal().normalized()
        for i, p in enumerate(pts):
            t2 = ((pts[min(i + 1, len(pts) - 1)] - p).normalized() + (p - pts[max(i - 1, 0)]).normalized()).normalized()
            n = (n - t2 * n.dot(t2)).normalized(); b = t2.cross(n); rr = r[i] if isinstance(r, (list, tuple)) else r
            R.append([p + (n * cos(2 * pi * j / seg) + b * sin(2 * pi * j / seg)) * rr for j in range(seg)])
        s.loft(R, mat, caps, caps, True, scale)

    def lathe(s, mat, prof, seg=16, x=0, y=0, caps=(False, False), wob=0, a0=0, scale=1):
        R = []
        for i, (r, z) in enumerate(prof):
            R.append([(x + rr * cos(a), y + rr * sin(a), z) for j in range(seg) for a in [a0 + 2 * pi * j / seg] for rr in [r * (1 + wob * noise.noise((cos(a) * 1.5 + x, sin(a) * 1.5, z * 1.3 + 9)))]])
        s.loft(R, mat, caps[0], caps[1], True, scale)

    def quad(s, mat, a, b, c, d, nu=1, nv=1, uv=None, sag=0):
        """Superficie a griglia; uv None -> metri lungo ab / ad."""
        a, b, c, d = map(V, (a, b, c, d)); n = (b - a).cross(d - a).normalized(); U, W = (b - a).length, (d - a).length
        P = lambda i, j: (a.lerp(b, i / nu)).lerp(d.lerp(c, i / nu), j / nv) - n * sag * sin(pi * i / nu) * sin(pi * j / nv)
        T = lambda i, j: (i / nu * U, j / nv * W) if uv is None else (uv[0] + (uv[2] - uv[0]) * i / nu, uv[1] + (uv[3] - uv[1]) * j / nv)
        vs = [P(i, j) for j in range(nv + 1) for i in range(nu + 1)]; fs, uvs = [], []
        for j in range(nv):
            for i in range(nu):
                fs.append([j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i]); uvs.append([T(i, j), T(i + 1, j), T(i + 1, j + 1), T(i, j + 1)])
        s.add(vs, fs, mat, uvs)

    def floor(s, mat, x0, x1, y0, y1, z, step=1.2):
        s.quad(mat, (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), max(1, round((x1 - x0) / step)), max(1, round((y1 - y0) / step)))

    def bevel(s, k0, f0, w):
        """Salda e smussa la geometria aggiunta da (k0 vertici, f0 facce) in poi."""
        bm = bmesh.new(); ul = bm.loops.layers.uv.new(); ml = bm.faces.layers.int.new(); names = list(dict.fromkeys(s.m[f0:]))
        vs = [bm.verts.new(p) for p in s.v[k0:]]
        for f, m, uv in zip(s.f[f0:], s.m[f0:], s.uv[f0:]):
            F = bm.faces.new([vs[j - k0] for j in f]); F[ml] = names.index(m)
            for l, t in zip(F.loops, uv): l[ul].uv = t
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.0005); bm.normal_update()
        ed = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle_signed(0) > 1]
        bmesh.ops.bevel(bm, geom=ed, offset=w, segments=1, affect="EDGES", profile=.5, clamp_overlap=True, material=-1, loop_slide=True)
        bm.verts.index_update(); t = s.tint
        s.v = s.v[:k0] + [v.co.copy() for v in bm.verts]; s.f = s.f[:f0]; s.m = s.m[:f0]; s.uv = s.uv[:f0]; s.t = s.t[:f0]
        for F in bm.faces:
            s.f.append([v.index + k0 for v in F.verts]); s.m.append(names[F[ml]]); s.uv.append([tuple(l[ul].uv) for l in F.loops]); s.t.append(t)
        bm.free()

    def frame(s, p0, p1, z=0):
        """Riferimento locale di un muro: x lungo p0->p1, y verso l'interno, z in alto (esterno a destra di p0->p1)."""
        return s.at(p0[0], p0[1], z, math.atan2(p1[1] - p0[1], p1[0] - p0[0]))

    def wallf(s, L, H, th, op=(), mat=BRICK, inner=None, mi=(0, 0), caps=(True, True), top=True, seg=None, side_mats=None):
        seg = seg or s.seg * .85
        """Muro nel riferimento locale con aperture op=[(s0,s1,z0,z1)]; inner=None -> solo esterno e spallette."""
        cut = lambda c, a, b: sorted({a, b} | {x for x in c if a < x < b})
        def dense(c):
            o = [c[0]]
            for a, b in zip(c, c[1:]):
                n = max(1, round((b - a) / seg)); o += [a + (b - a) * i / n for i in range(1, n + 1)]
            return o
        X = dense(cut([o[0] for o in op] + [o[1] for o in op], 0, L)); Z = dense(cut([o[2] for o in op] + [o[3] for o in op] + [.45], 0, H))
        solid = lambda i, j: 0 <= i < len(X) - 1 and 0 <= j < len(Z) - 1 and not any(o[0] < (X[i] + X[i + 1]) / 2 < o[1] and o[2] < (Z[j] + Z[j + 1]) / 2 < o[3] for o in op)
        ix = lambda x: mi[0] + (L - mi[0] - mi[1]) * 0 + max(mi[0], min(L - mi[1], x)) - mi[0]
        for i in range(len(X) - 1):
            for j in range(len(Z) - 1):
                x0, x1, z0, z1 = X[i], X[i + 1], Z[j], Z[j + 1]; xi0, xi1 = ix(x0), ix(x1)
                if not solid(i, j): continue
                s.add([(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1)], [(0, 1, 2, 3)], mat)
                if inner and xi1 > xi0: s.add([(xi0, th, z0), (xi1, th, z0), (xi1, th, z1), (xi0, th, z1)], [(3, 2, 1, 0)], inner)
                jm = side_mats or mat
                if not solid(i - 1, j) and (i > 0 or caps[0]): s.add([(x0, 0, z0), (x0, th, z0), (x0, th, z1), (x0, 0, z1)], [(3, 2, 1, 0)], jm)
                if not solid(i + 1, j) and (i < len(X) - 2 or caps[1]): s.add([(x1, 0, z0), (x1, th, z0), (x1, th, z1), (x1, 0, z1)], [(0, 1, 2, 3)], jm)
                if not solid(i, j - 1) and j > 0: s.add([(x0, 0, z0), (x1, 0, z0), (x1, th, z0), (x0, th, z0)], [(3, 2, 1, 0)], jm)
                if not solid(i, j + 1) and (j < len(Z) - 2 or top): s.add([(x0, 0, z1), (x1, 0, z1), (xi1 if j == len(Z) - 2 else x1, th, z1), (xi0 if j == len(Z) - 2 else x0, th, z1)], [(0, 1, 2, 3)], jm)

    def room(s, x0, x1, y0, y1, z0, h, th=.23, op={}, mat=BRICK, inner=None, bev=.012, top=True, mats={}):
        """Quattro muri saldati. op: {'f','r','b','l': aperture} con s da sinistra guardando la facciata da fuori."""
        k, f = len(s.v), len(s.f)
        for key, (a, b) in s.sides(x0, x1, y0, y1).items():
            with s.frame(a, b, z0): s.wallf((V(b) - V(a)).length, h, th, op.get(key, ()), mats.get(key, mat), inner, (th, th), (False, False), top)
        s.bevel(k, f, bev)

    @staticmethod
    def sides(x0, x1, y0, y1):
        return dict(f=((x0, y0), (x1, y0)), r=((x1, y0), (x1, y1)), b=((x1, y1), (x0, y1)), l=((x0, y1), (x0, y0)))

    def skin(s, mat, L, z0, z1, op=(), t=.014, damage=.35, step=.22, seed=0, top_damage=0):
        """Intonaco sopra il mattone, con bordo inferiore scrostato irregolare."""
        n = lambda x, k: .5 + .5 * noise.noise((x * .9 + seed * 7.3, k, seed)) + .22 * noise.noise((x * 4 + seed, k + 5, 1))
        lowf = lambda x: z0 + damage * max(0, n(x, 0) * 1.7 - .45); topf = lambda x: z1 - top_damage * max(0, n(x, 3) * 1.8 - .7)
        X = sorted({0, L} | {round(i * step, 3) for i in range(1, int(L / step))} | {v for o in op for v in o[:2]})
        X = [x for i, x in enumerate(X) if i == 0 or x - X[i - 1] > .02 or any(x in o[:2] for o in op)]
        for a, b in zip(X, X[1:]):
            o = next((o for o in op if o[0] < (a + b) / 2 < o[1]), None); la, lb, ta, tb = lowf(a), lowf(b), topf(a), topf(b)
            spans = [((la, lb), (ta, tb))] if not o else ([((la, lb), (o[2], o[2]))] if o[2] > max(la, lb) + .03 else []) + ([((o[3], o[3]), (ta, tb))] if o[3] < z1 - .02 else [])
            for (p, q), (r, u) in spans:
                k = max(1, round((min(r, u) - max(p, q)) / 1.1)); lerp = lambda A, C, i: A + (C - A) * i / k
                for i in range(k):
                    s.add([(a, -t, lerp(p, r, i)), (b, -t, lerp(q, u, i)), (b, -t, lerp(q, u, i + 1)), (a, -t, lerp(p, r, i + 1))], [(0, 1, 2, 3)], mat)
                s.add([(a, -t, p), (b, -t, q), (b, 0, q), (a, 0, p)], [(3, 2, 1, 0)], mat)
                if top_damage: s.add([(a, -t, r), (b, -t, u), (b, 0, u), (a, 0, r)], [(0, 1, 2, 3)], mat)

    def drip(s, x, z, w=.6, h=1.6, y=-.022):
        s.quad("grime", (x - w / 2, y, z - h), (x + w / 2, y, z - h), (x + w / 2, y, z), (x - w / 2, y, z), 1, 2, uv=(0.01, .01, .49, .99))
    def damp(s, x0, x1, z=0, h=.8, y=-.022):
        n = max(1, round((x1 - x0) / 2.4)); d = (x1 - x0) / n
        for i in range(n): s.quad("grime", (x0 + i * d, y, z), (x0 + (i + 1) * d, y, z), (x0 + (i + 1) * d, y, z + h), (x0 + i * d, y, z + h), 2, 1, uv=(.51, .01, .99, .99))

    def absorb(s, k):
        """Copia qui dentro la geometria di un altro costruttore, nel riferimento corrente."""
        n = len(s.v); s.v += [s.M @ p for p in k.v]; s.f += [[i + n for i in f] for f in k.f]; s.m += k.m; s.uv += k.uv; s.t += k.t

    def shard(s, name, k, c=None):
        """Pezzo separato: mesh centrata sul proprio baricentro (o su c), figlia di questo oggetto."""
        c = c or sum(k.v, V()) / len(k.v); k.v = [p - c for p in k.v]; o = k.finish(name, 0); o.location = c; s.kids.append(o)

    def finish(s, name, wob=.012, ao=True):
        if not s.v:
            ob = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(ob); ob["tris"] = sum(k["tris"] for k in s.kids)
            for k in s.kids: k.parent = ob; del k["tris"]
            return ob
        me = bpy.data.meshes.new(name); vs = s.v
        if wob: vs = [p + V((noise.noise(p * .4), noise.noise(p * .4 + V((9, 3, 1))), noise.noise(p * .5 + V((2, 7, 5))) * .8)) * wob * min(1, max(0, p.z) * 2) for p in vs]
        me.from_pydata(vs, [], s.f); mats = list(dict.fromkeys(s.m))
        for m in mats: me.materials.append(material(m))
        me.polygons.foreach_set("material_index", [mats.index(m) for m in s.m]); me.polygons.foreach_set("use_smooth", [True] * len(s.f))
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", [c for uv in s.uv for p in uv for c in p])
        me.set_sharp_from_angle(angle=radians(80))
        ca = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER"); out = np.ones((len(me.loops), 4), np.float32)
        tree = BVHTree.FromPolygons(vs, s.f); rng = random.Random(3); dirs = []
        while len(dirs) < 18:
            d = V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))
            if .1 < d.length < 1: dirs.append(d.normalized())
        reach = min(2.2, max(.35, max(p.z for p in vs) * .5)); cache = {}; ground = min(p.z for p in vs) > -.1   # gli oggetti appesi non hanno terreno sotto
        sharp = {v for e in me.edges if e.use_edge_sharp for v in e.vertices}   # altrove un solo colore per vertice: meno vertici duplicati
        for p, t, mt in sorted(zip(me.polygons, s.t, s.m), key=lambda q: -q[0].area):
            nr = p.normal; dirt = mt.startswith("tex_") or mt in ("paint", "matte", "wood")
            if mt in GLOW: out[p.loop_start:p.loop_start + p.loop_total, :3] = 1; continue
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index; key = (vi, round(nr.x, 1), round(nr.y, 1), round(nr.z, 1)) if vi in sharp else vi; c = cache.get(key)
                if c is None:
                    co = vs[vi].lerp(p.center, .03) + nr * .015; hit = 0
                    if ao and mt not in ("grime", "crack"):
                        for d in dirs:
                            q = (d + nr * 1.02).normalized(); g = -co.z / q.z if q.z < -.01 and ground else 9e9
                            loc, _, _, dist = tree.ray_cast(co, q, reach); dist = min(g, dist if loc else 9e9)
                            if dist < reach: hit += 1 - dist / reach * .7
                    k = 1 - .62 * hit / len(dirs); w = vs[vi]; c = [k, k, k]
                    if dirt:
                        e = .5 + .5 * noise.noise(w * 1.1); g = max(0, 1 - w.z / (.25 + .6 * e)) * .5 if reach > 1 else 0; e2 = .93 + .13 * noise.noise(w * .7 + V((5, 5, 5)))
                        c = [k * e2 * (1 - g * x) for x in (.35, .48, .62)]
                    cache[key] = c
                out[li, :3] = [c[i] * t[i] for i in range(3)]
        ca.data.foreach_set("color", out.ravel()); me.color_attributes.active_color = ca
        ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
        ob.modifiers.new("wn", "WEIGHTED_NORMAL").keep_sharp = True
        for n, p in s.empties.items():
            e = bpy.data.objects.new(n, None); bpy.context.scene.collection.objects.link(e); e.parent = ob; e.location = p; e.empty_display_size = .1
        for k in s.kids: k.parent = ob
        me.calc_loop_triangles(); xs = [[p[i] for p in vs] for i in range(3)]
        print(f"@ {name}: tris {len(me.loop_triangles)}  mats {len(mats)}  x[{min(xs[0]):.2f},{max(xs[0]):.2f}] z[{-max(xs[1]):.2f},{-min(xs[1]):.2f}] h[{min(xs[2]):.2f},{max(xs[2]):.2f}]", flush=True)
        ob["tris"] = len(me.loop_triangles); return ob

    def coll(s, x0, x1, y0, y1, h):
        s.cols.append(dict(x=round((x0 + x1) / 2, 3), z=round(-(y0 + y1) / 2, 3), w=round(abs(x1 - x0), 3), d=round(abs(y1 - y0), 3), h=h, rotation=0))


# ---------- componenti (riferimento locale del muro) ----------
def window(b, o, style="grille", col=GREEN, sill=True, chajja=.45, mat=CON):
    x0, x1, z0, z1 = o; w = .06
    with b.col(col):
        for a in ((x0, x0 + w, z0, z1), (x1 - w, x1, z0, z1), (x0 + w, x1 - w, z0, z0 + w), (x0 + w, x1 - w, z1 - w, z1)): b.box("paint", a[0], a[1], .07, .15, a[2], a[3], 0, 9)
        n = 2 if x1 - x0 < 1.5 else 3
        for i in range(1, n): x = x0 + (x1 - x0) * i / n; b.box("paint", x - .03, x + .03, .08, .14, z0 + w, z1 - w, 0, 9)
        if style == "shutter":
            for i in range(n):
                a, c = x0 + w + (x1 - x0 - 2 * w) * i / n, x0 + w + (x1 - x0 - 2 * w) * (i + 1) / n
                for zz in (z0 + w, (z0 + z1) / 2): b.box("wood", a + .05, c - .05, .10, .125, zz + .05, zz + (z1 - z0) / 2 - .1, .008)
    if style != "shutter": b.add([(x0, .13, z0), (x1, .13, z0), (x1, .13, z1), (x0, .13, z1)], [(0, 1, 2, 3)], "glass_dark")
    else:
        with b.col(tuple(c * .7 for c in col)): b.add([(x0, .13, z0), (x1, .13, z0), (x1, .13, z1), (x0, .13, z1)], [(0, 1, 2, 3)], "wood")
    if style in ("grille", "steel"):
        with b.col(IRON if style == "grille" else (.75, .76, .78)):
            n = round((x1 - x0) / .15)
            for i in range(1, n): x = x0 + (x1 - x0) * i / n; b.tube("metal", [(x, .04, z0), (x, .04, z1)], .008, 4, False)
            for k in (.33, .67): z = z0 + (z1 - z0) * k; b.box("metal", x0, x1, .03, .037, z - .012, z + .012, 0, 9)
    if sill: b.box(mat, x0 - .08, x1 + .08, -.07, .1, z0 - .06, z0, .012); b.drip(x0 + .02, z0 - .06, .3, .7); b.drip(x1 - .02, z0 - .06, .3, .55)
    if chajja: b.box(mat, x0 - .2, x1 + .2, -chajja, .02, z1 + .1, z1 + .17, .012)

def door(b, o, col=GREEN, style="wood", hinge=None):
    """hinge=angolo: anta unica socchiusa verso l'esterno."""
    x0, x1, z0, z1 = o; f = .07; m = "wood" if style == "wood" else "paint"
    with b.col(tuple(c * .85 for c in col)):
        for a in ((x0, x0 + f, z0, z1), (x1 - f, x1, z0, z1), (x0 + f, x1 - f, z1 - f, z1)): b.box("paint", a[0], a[1], .05, .15, a[2], a[3], .008)
    def leaf(w, h):
        b.box(m, 0, w, 0, .04, 0, h, .006)
        if style == "wood":
            for i in range(3): z = .1 + i * (h - .12) / 3; b.box(m, .09, w - .09, -.018, 0, z, z + (h - .12) / 3 - .09, .014)
        else:
            for z in (.0, h * .33, h * .66, h - .06): b.box(m, 0, w, -.02, 0, z, z + .05, .004)
            for x in (0, w - .05): b.box(m, x, x + .05, -.02, 0, .05, h - .06, .004)
    with b.col(col):
        w, h = x1 - x0 - 2 * f, z1 - f - z0 - .02
        if hinge is not None:
            with b.at(x0 + f, .06, z0 + .02, -hinge): leaf(w, h)
        else:
            n = 2 if w > .95 else 1
            for i in range(n):
                with b.at(x0 + f + i * w / n + .003, .09, z0 + .02): leaf(w / n - .006, h)
    if hinge is None:
        with b.col((.55, .5, .4)):
            xc = (x0 + x1) / 2 if w > .95 else x1 - f - .1
            b.box("metal", xc - .12, xc + .1, .05, .07, z0 + 1.25, z0 + 1.275, .004); b.box("metal", xc - .02, xc + .03, .045, .075, z0 + 1.15, z0 + 1.22, .008)
    b.box(CON, x0 - .05, x1 + .05, -.06, .15, z0 - .05, z0 + .02, .012)

def coping(b, x0, x1, y0, y1, z, th, mat=CON, over=.03, h=.06, skip=""):
    for k, (p, q) in b.sides(x0, x1, y0, y1).items():
        if k in skip: continue
        with b.frame(p, q, z): b.box(mat, -over, (V(q) - V(p)).length + over - (0 if k in "fb" else 0), -over, th + over, 0, h, .015)

def jali(b, L, rows=4, bw=.23, gap=.11, bh=.075, th=.11, mat=BRICKR):
    """Parapetto traforato: mattoni sfalsati con vuoti."""
    for r in range(rows):
        x = (bw + gap) / 2 * (r % 2) - gap / 2
        while x < L:
            a, c = max(0, x), min(L, x + bw)
            if c - a > .04: j = b.rng.uniform(-.006, .006); b.box(mat, a, c, j, th + j, r * bh, r * bh + bh - .004, 0)
            x += bw + gap

def spout(b, x, z, drop=2.2, L=.45):
    with b.col(RUST): b.tube("metal", [(x, .1, z + .02), (x, -L, z - .05)], .045, 8, False)
    b.drip(x, z - .05, .55, drop)

def downpipe(b, x, z1, z0=.15, col=(.62, .6, .54), r=.05):
    with b.col(col):
        b.tube("paint", [(x, .1, z1), (x, -.05, z1), (x, -.09, z1 - .06), (x, -.09, z0 + .1), (x, -.13, z0 + .03), (x, -.22, z0)], r, 8)
        z = z0 + .5
        while z < z1: b.box("metal", x - r - .03, x + r + .03, -.10, .0, z, z + .025, 0); z += 1.3

def stairs(b, w, n, rise, run, mat=BRICK, top=CON, z0=0):
    """Scala piena che sale lungo +y nel riferimento corrente, larga w da x=0."""
    for i in range(n):
        y, z = i * run, z0 + i * rise; b.box(top, -.015, w + .015, y - .02, y + run, z + rise - .05, z + rise, .01, 9)
        b.add([(0, y, z), (w, y, z), (w, y, z + rise - .05), (0, y, z + rise - .05)], [(0, 1, 2, 3)], mat)
        for x, f in ((0, (3, 2, 1, 0)), (w, (0, 1, 2, 3))): b.add([(x, y, z0), (x, y + run, z0), (x, y + run, z + rise - .05), (x, y, z + rise - .05)], [f], mat)

def arch_pts(w, zs, zc, lobes=0, n=24, depth=.09, point=.25, per=4):
    """Curva dell'arco da sinistra a destra, centrata in x=0; lobes>0 = arco polilobato."""
    P = []; n = lobes * per if lobes else n
    for i in range(n + 1):
        t = i / n; a = pi * (1 - t); x, z = cos(a), sin(a) ** (1 - .15 * point) + point * (1 - abs(cos(a))) ** 2 * .6
        k = 1 - (depth * (1 - abs(sin(lobes * pi * t)) ** .7) if lobes and 0 < i < n else 0)
        P.append((x * k * w / 2, z * k))
    top = max(p[1] for p in P); return [(x, zs + z / top * (zc - zs)) for x, z in P]

def arch(b, mat, xc, w, zs, zt, th, pts, trim=None, back=True, y=0, tmat=None):
    """Riempie il rettangolo sopra l'arco (da zs a zt) nel riferimento locale del muro."""
    Q = []
    for x, z in pts:
        dx, dz = x, z - zs; k = min(w / 2 / abs(dx) if abs(dx) > 1e-6 else 1e9, (zt - zs) / dz if dz > 1e-6 else 1e9); Q.append([dx * k, zs + dz * k])
    for cx in (-w / 2, w / 2): i = min(range(1, len(Q) - 1), key=lambda i: abs(Q[i][0] - cx) + abs(Q[i][1] - zt)); Q[i] = [cx, zt]
    def strip(p, q, ya, mt, flip=False):
        for i in range(len(p) - 1):
            c = [(xc + p[i][0], ya, p[i][1]), (xc + p[i + 1][0], ya, p[i + 1][1]), (xc + q[i + 1][0], ya, q[i + 1][1]), (xc + q[i][0], ya, q[i][1])]
            b.add(c, [(0, 1, 2, 3) if not flip else (3, 2, 1, 0)], mt)
    def soff(p, y0, y1, mt, out=False):
        for i in range(len(p) - 1): b.add([(xc + p[i][0], y0, p[i][1]), (xc + p[i + 1][0], y0, p[i + 1][1]), (xc + p[i + 1][0], y1, p[i + 1][1]), (xc + p[i][0], y1, p[i][1])], [(0, 1, 2, 3) if out else (3, 2, 1, 0)], mt)
    strip(pts, Q, y, mat); soff(pts, y - .035 if trim else y, y + th, mat)
    if back: strip(pts, Q, y + th, mat, True)
    if trim:
        big = [(x * (1 + trim * 2 / w), zs + (z - zs) * (1 + trim / (max(p[1] for p in pts) - zs))) for x, z in pts]; tm = tmat or mat
        strip(pts, big, y - .035, tm); soff(big, y - .035, y, tm, True)

def text(b, s, size, mat="matte", font="/System/Library/Fonts/Supplemental/Gurmukhi.ttf"):
    """Testo piatto centrato sul piano xz, rivolto a -y. s in ordine VISIVO dei glifi (Blender non fa shaping)."""
    c = bpy.data.curves.new("t", "FONT"); c.body = s; c.size = size; c.align_x = "CENTER"; c.align_y = "CENTER"; c.resolution_u = 2; c.font = bpy.data.fonts.load(font)
    o = bpy.data.objects.new("t", c); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update()
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
    b.add([(v.co.x, 0, v.co.y) for v in me.vertices], [tuple(t.vertices) for t in me.loop_triangles], mat); bpy.data.objects.remove(o)

def tank(b, x, y, z, r=.6, h=1.3):
    with b.col(BLACK):
        p = [(r * .97, 0)]
        for i in range(5): t = .05 + i * (h - .3) / 5; p += [(r, t), (r, t + .13), (r * .96, t + .16), (r * .96, t + .18)]
        b.lathe("paint", [(a, z + c) for a, c in p] + [(r * .9, z + h - .16), (r * .45, z + h - .03), (r * .42, z + h - .02), (r * .42, z + h + .05), (0.001, z + h + .06)], 18, x, y)

def bulb(b, x, y, z):
    with b.col(BLACK): b.tube("matte", [(x, y, z + .3), (x, y, z + .06)], .004, 4, False); b.tube("matte", [(x, y, z + .07), (x, y, z + .02)], .018, 6)
    with b.col((1, .9, .65)): b.lathe("paint", [(.001, z - .06), (.022, z - .05), (.03, z - .02), (.014, z + .02)], 8, x, y)

def chulha(b):
    """Due focolari di argilla con bordo e fuliggine + tandoor; ingombro ~1.6x0.8."""
    for x in (0, .5):
        R = lambda r, z: [(x + r * sin(a) * -1, r * cos(a), z) for a in [radians(40) + radians(280) * i / 12 for i in range(13)]]
        for z0, z1, ro, ri in ((0, .25, .22, .13),):
            o0, o1, i0, i1 = R(ro, z0), R(ro * .92, z1), R(ri, z0), R(ri, z1); n = 13; Rr = lambda p: [(-(q[0] - x) + x, -q[1], q[2]) for q in p]
            o0, o1, i0, i1 = map(Rr, (o0, o1, i0, i1)); vs = o0 + o1 + i1 + i0; fs = []
            for j in range(n - 1):
                for k in range(3): fs.append((k * n + j + 1, k * n + j, (k + 1) * n + j, (k + 1) * n + j + 1))
            fs += [(0, n, 2 * n, 3 * n), (4 * n - 1, 3 * n - 1, 2 * n - 1, n - 1)]
            b.add(vs, [f[::-1] for f in fs], DUNG)
            with b.col((.10, .09, .08)): b.lathe("matte", [(.13, .02), (.001, .05)], 10, x, 0)
    b.lathe(DUNG, [(.36, 0), (.37, .3), (.30, .62), (.24, .72), (.19, .73), (.17, .68), (.25, .4), (.28, .1), (.001, .08)], 16, 1.2, .05, wob=.05)


# ---------- edifici ----------
def house_a():
    b = B(1); P = .35; H = 3.15; x0, x1, y0, y1 = -5, 3.85, -1.6, 4
    b.box(BRICKR, x0, x1, -4, y1, 0, P - .05, .015); b.box(CON, x0 - .02, x1 + .02, -4.03, y1 + .02, P - .05, P, .012); b.floor(CON, x0, x1, -4, y0, P + .003)
    of = [(1.0, 2.1, .0, 2.15), (3.0, 4.4, .85, 2.1), (5.3, 6.4, 0, 2.15), (7.1, 8.3, .85, 2.1)]; ol = [(1.8, 3.0, .95, 2.1)]; ob = [(1.2, 2.2, 1.6, 2.2), (5.5, 6.7, .95, 2.1)]
    b.room(x0, x1, y0, y1, P, H, .23, dict(f=of, l=ol, b=ob))
    S = b.sides(x0, x1, y0, y1)
    with b.frame(*S["f"], P):
        b.skin(CREAM, x1 - x0, .0, H, of, damage=.5, seed=1)
        for i, o in enumerate(of): (door if i % 2 == 0 else window)(b, o, col=BLUE if i % 2 == 0 else (.16, .33, .45), **({} if i % 2 == 0 else dict(chajja=0)))
        with b.col((.5, .5, .48)): b.box("paint", 4.7, 5.0, -.12, 0, 1.5, 1.95, .015)
        with b.col(BLACK): b.tube("matte", [(4.85, -.05, 1.95), (4.85, -.04, 2.8), (4.2, -.03, 3.0)], .008, 4, False)
        bulb(b, 2.6, -1.1, 2.5)
    with b.frame(*S["l"], P):
        b.skin(PLA, 5.6, .0, H, ol, damage=1.5, seed=4, top_damage=.5); window(b, ol[0], col=(.16, .33, .45)); downpipe(b, 5.0, H - .1, -.2); b.damp(0, 5.6)
    with b.frame(*S["b"], P): window(b, ob[0], chajja=.3, col=(.16, .33, .45)); window(b, ob[1], col=(.16, .33, .45)); spout(b, 3.6, H - .15); spout(b, 7.9, H - .15); b.damp(0, 8.8)
    # veranda
    zt = P + H; b.box(CREAM, x0, x1, -4, -3.7, zt - .42, zt - .12, .012)
    for x in (x0 + .2, -.58, x1 - .2):
        b.box(CREAM, x - .19, x + .19, -4.0 + .0, -3.62, P, P + .35, .015); b.box(CREAM, x - .14, x + .14, -3.95, -3.67, P + .35, zt - .55, .02); b.box(CREAM, x - .2, x + .2, -4.0, -3.61, zt - .55, zt - .42, .02)
    b.box(CREAM, x0, x0 + .23, -3.7, y0, zt - .42, zt - .12, .01); b.box(CREAM, x1 - .23, x1, -3.7, y0, zt - .42, zt - .12, .01)
    b.box(CON, x0 - .1, x1, -4.45, y1 + .1, zt - .12, zt, .015)
    with b.frame((x0, -4.45), (x1, -4.45), zt - .12):
        for x in (1.5, 4.4, 7): b.drip(x, .1, .9, .22, -.006)
    with b.at(0, 0, .0):
        for i in range(2): b.box(CON, -.5 - .75, .9, -4.62 + i * .3, -4.0, i * .15, .15 + i * .15, .012)
    # parapetto a jali
    b.floor(CON, x0, x1, -4, y1, zt + .004)
    for k, (p, q) in b.sides(x0, x1, -4, y1).items():
        if k == "r":  # lascia il varco della scala
            q = (x1, .3)
        L = (V(q) - V(p)).length
        with b.frame(p, q, zt):
            b.box(BRICK, 0, L, 0, .12, 0, .22, .008)
            if k != "b":
                with b.at(0, .005, .22): jali(b, L, 3, bh=.1)
                n = max(1, round(L / 2.9))
                for i in range(n + 1): x = min(max(i * L / n, .12), L - .12); b.box(BRICK, x - .13, x + .13, -.02, .15, .2, .56, .008)
            else: b.box(BRICK, 0, L, 0, .12, .22, .52, .008)
            b.box(CON, -.03, L + .03, -.03, .15, .52, .58, .012); b.drip(L * .3, .2, 1.2, .5, -.012)
    # scala esterna
    n = 18; run = .25; ys = -3.6
    with b.at(3.87, ys, 0): stairs(b, 1.1, n, zt / n, run)
    b.box(BRICK, 3.87, 4.97, ys + n * run, ys + n * run + .95, 0, zt - .06, .012); b.box(CON, 3.85, 5.0, ys + n * run, ys + n * run + .97, zt - .06, zt, .012)
    with b.col(RUST):
        R = [(4.9, ys + .1, .95 + .2), (4.9, ys + n * run, zt + .9), (4.9, ys + n * run + .9, zt + .9)]; b.tube("metal", R, .022, 6)
        for i in range(0, 7): t = i / 6; y = ys + .1 + t * (n * run - .1); z = .2 + t * (zt - .2); b.tube("metal", [(4.9, y, z), (4.9, y, z + .95)], .014, 5, False)
        b.tube("metal", [(4.9, ys + n * run + .9, zt), (4.9, ys + n * run + .9, zt + .9)], .014, 5, False)
    # barsati
    bx0, bx1, by0, by1 = -.2, 3.7, 1.0, 3.9; o1, o2 = [(2.4, 3.3, 0, 2.0), (.6, 1.6, .8, 1.8)], [(1.0, 2.0, .9, 1.8)]
    b.room(bx0, bx1, by0, by1, zt, 2.35, .23, dict(f=o1, l=o2), BRICK)
    with b.frame((bx0, by0), (bx1, by0), zt): door(b, o1[0], BLUE); window(b, o1[1], chajja=.3, col=(.16, .33, .45))
    with b.frame((bx0, by1), (bx0, by0), zt): window(b, o2[0], chajja=.3, col=(.16, .33, .45))
    b.box(CON, bx0 - .3, bx1 + .15, by0 - .5, by1 + .1, zt + 2.35, zt + 2.47, .015)
    tank(b, -3.6, 2.6, zt + .3, .5, 1.1)
    for x in (-3.9, -3.3): b.box(BRICK, x - .11, x + .11, 2.1, 3.1, zt, zt + .3, .008)
    b.coll(-5, 3.87, -4, 4, 6.4); b.coll(3.87, 5, -3.6, 1.9, 3.6); return b

def railing(b, L, h=.95, bars=4, col=(.78, .79, .81)):
    with b.col(col):
        b.tube("steel", [(0, 0, h), (L, 0, h)], .025, 8)
        for i in range(1, bars): b.tube("steel", [(0, 0, h * i / bars), (L, 0, h * i / bars)], .009, 5, False)
        n = max(1, round(L / 1.1))
        for i in range(n + 1): b.tube("steel", [(L * i / n, 0, 0), (L * i / n, 0, h)], .019, 6, False)

def house_b():
    b = B(2); b.seg = 4; P = .45; F = 3.25; x0, x1, y0, y1 = -6, 6, -2.6, 4.5; W = PINK; T = "whitewash"
    b.box(CON, x0 - .05, x1 + .05, -4.5, y1 + .05, 0, P, .02)
    b.quad("marble", (x0, -4.45, P + .004), (x1, -4.45, P + .004), (x1, y0, P + .004), (x0, y0, P + .004), 10, 2)
    of = [(1.0, 2.6, .8, 2.2), (4.2, 5.5, 0, 2.3), (7.2, 9.0, .8, 2.2), (10.0, 11.3, .8, 2.2)]; og = [(1.0, 2.6, .8, 2.2), (4.2, 5.4, 0, 2.2), (7.0, 9.4, .5, 2.3), (10.2, 11.2, .9, 2.2)]
    side = [(1.2, 2.6, .9, 2.2), (4.6, 5.8, .9, 2.2)]; FR = (.36, .20, .12)
    b.room(x0, x1, y0, y1, P, F, .23, dict(f=of, r=side, l=side, b=[(2, 3, 1.4, 2.2), (7, 8.4, .9, 2.2)]), W, mats=dict(f="tile"))
    b.box(T, x0 - .06, x1 + .06, y0 - .06, y1 + .06, P + F, P + F + .25, .03)
    z2 = P + F + .25; b.room(x0, x1, y0, y1, z2, F, .23, dict(f=og, r=side, l=side, b=[(2, 3, 1.4, 2.2), (7, 8.4, .9, 2.2)]), W)
    for z, O in ((P, of), (z2, og)):
        S = b.sides(x0, x1, y0, y1)
        for k in "rl":
            with b.frame(*S[k], z):
                for o in side: window(b, o, "grille", FR, mat=T)
                if z == P: b.damp(0, 7.1)
                else: spout(b, 3.6, F - .1, 3)
        with b.frame(*S["b"], z):
            window(b, (2, 3, 1.4, 2.2), "grille", FR, chajja=.3, mat=T); window(b, (7, 8.4, .9, 2.2), "grille", FR, mat=T); downpipe(b, 5, F, .1 if z == P else 0); downpipe(b, 5.3, F, .1 if z == P else 0, (.35, .33, .3), .04)
        with b.frame(*S["f"], z):
            for i, o in enumerate(O):
                if i == 1: door(b, o, FR)
                else: window(b, o, "steel", FR, chajja=.0 if z == P else .4, mat=T)
                if z != P:  # cornici
                    for a in ((o[0] - .12, o[0], o[2], o[3] + .1), (o[1], o[1] + .12, o[2], o[3] + .1)): b.box(T, a[0], a[1], -.04, .0, a[2], a[3], .012)
    # balcone su colonne
    b.box(T, x0 - .1, x1 + .1, -4.5, y0 + .02, z2 - .28, z2 - .02, .03); b.box(T, x0 - .16, x1 + .16, -4.56, y0, z2 - .13, z2 - .04, .02); b.quad("marble", (x0, -4.4, z2), (x1, -4.4, z2), (x1, y0, z2), (x0, y0, z2), 10, 2)
    for x in (-5.6, -2.15, 1.0, 5.6):
        b.box(T, x - .24, x + .24, -4.4, -3.92, P, P + .3, .02); b.box(T, x - .24, x + .24, -4.4, -3.92, z2 - .5, z2 - .28, .03)
        b.lathe(T, [(.21, P + .3), (.21, P + .36), (.165, P + .42), (.17, P + 1.6), (.145, z2 - .66), (.2, z2 - .58), (.21, z2 - .5)], 18, x, -4.16)
    for p, q in (((x0, -4.4), (x1, -4.4)), ((x1, -4.4), (x1, y0)), ((x0, y0), (x0, -4.4))):
        with b.frame(p, q, z2): railing(b, (V(q) - V(p)).length)
    # tetto e cornicione
    zt = z2 + F; b.box(T, x0 - .35, x1 + .35, y0 - .75, y1 + .3, zt, zt + .14, .03); b.floor(CON, x0, x1, y0, y1, zt + .145)
    b.room(x0, x1, y0, y1, zt + .14, .75, .13, {}, W); coping(b, x0, x1, y0, y1, zt + .89, .13, T)
    with b.frame((x0, y0), (x1, y0), zt + .14):
        for x in (0.9, 3.4, 5.9, 8.4, 10.9): b.box(T, x - .5, x + .5, -.05, .0, .18, .6, .02)
        for x in (2, 4.6, 7.2, 9.8): b.drip(x, .7, .8, .6, -.012)
    # torretta scala + serbatoio
    b.room(1.6, 5.2, .9, 4.2, zt + .14, 2.5, .2, dict(f=[(1.2, 2.2, 0, 2.05)], l=[(1, 2, .9, 1.8)]), W)
    with b.frame((1.6, .9), (5.2, .9), zt + .14): door(b, (1.2, 2.2, 0, 2.05), FR)
    with b.frame((1.6, 4.2), (1.6, .9), zt + .14): window(b, (1, 2, .9, 1.8), "steel", FR, chajja=.3, mat=T)
    b.box(T, 1.3, 5.5, .4, 4.45, zt + 2.64, zt + 2.8, .03); tank(b, 4.2, 2.6, zt + 2.8, .62, 1.4)
    with b.col((.55, .56, .58)): b.tube("paint", [(4.75, 2.6, zt + 2.9), (5.35, 2.6, zt + 2.9), (5.35, 2.6, zt + .3)], .02, 6)
    # gradini, parabola, condizionatore
    for i in range(3): b.box("marble", -2.0 - .3 * (2 - i) * .3, .8 + .3 * (2 - i) * .3, -4.5 - .3 * (3 - i) + .0, -4.45, i * .15, .15 + i * .15, .012)
    with b.frame((x1, y0), (x1, y1), z2):
        with b.col((.80, .80, .77)): b.box("paint", 3.1, 3.95, -.42, -.1, 1.2, 1.8, .02)
        with b.col((.08, .08, .08)), b.at(3.42, -.425, 1.5, rx=pi / 2): b.lathe("matte", [(.24, 0), (.001, .002)], 16)
        with b.col(IRON):
            for x in (3.2, 3.8): b.box("metal", x, x + .04, -.42, 0, 1.15, 1.2, 0)
    with b.at(-4.8, 0, zt + .15):
        with b.col((.6, .6, .6)): b.tube("metal", [(0, 0, 0), (0, 0, 1.0)], .025, 6)
        with b.at(0, -.05, 1.05, rx=radians(50)), b.col((.72, .73, .74)): b.lathe("paint", [(.45, .14), (.28, .05), (.001, .0), (.27, .07), (.45, .15)][::-1], 18)
    b.coll(-6.05, 6.05, -4.5, 4.55, 8); return b

def house_c():
    b = B(3); H = 2.9; x0, x1, y0, y1 = -4, 4, -2.4, 3; P = .3
    b.box(DUNG, x0 - .06, x1 + .06, y0, y1 + .06, 0, P, .06); b.box(DUNG, x0 + .2, x1 - .4, -3, y0 + .05, 0, .42, .07, .6)
    of = [(.8, 1.7, .9, 1.9), (3.1, 4.4, .12, 2.1), (5.9, 6.7, .9, 1.8)]; ol = [(2.2, 3.0, 1.0, 1.8)]
    b.room(x0, x1, y0, y1, P, H, .4, dict(f=of, l=ol, r=[]), CLAY, bev=.05)
    ow = (.24, .15, .085)
    with b.frame((x0, y0), (x1, y0), P):
        with b.at(0, .12): window(b, of[0], "shutter", ow, False, 0); door(b, of[1], ow); window(b, of[2], "shutter", ow, False, 0)
        with b.col(OLDWOOD):
            for o in of: b.box("wood", o[0] - .18, o[1] + .18, -.02, .2, o[3], o[3] + .12, .015)
        # tettoia (chajja) di legno e lastre
        with b.col(OLDWOOD):
            for i in range(12): x = .35 + i * .66; b.tube("wood", [(x, .2, H - .42), (x, -.62 + .05 * sin(i * 3), H - .47)], .05, 7)
        b.box(CLAY, .05, 7.95, -.68, .05, H - .41, H - .3, .035, .5)
        b.damp(0, 8, 0, .6, -.012)
        for x in (2.4, 5.2, 7.4): b.drip(x, H - .02, .7, .5, -.012)
        with b.at(5.0, 0, 1.2), b.col((.05, .035, .02)): b.box("matte", 0, .24, -.006, .0, 0, .32, 0)   # nicchia (aala)
    b.tint = (1, 1, 1)
    with b.frame((x0, y1), (x0, y0), P):
        with b.at(0, .1): window(b, ol[0], "shutter", ow, False, 0)
        b.damp(0, 5.4, 0, .9, -.012); spout(b, 4.3, H - .1); b.drip(1, H, 1, 1.6, -.012)
    with b.frame((x1, y0), (x1, y1), P): b.damp(0, 5.4, 0, .9, -.012); spout(b, 1.6, H - .1); b.drip(3.7, H, 1.2, 1.4, -.012)
    with b.frame((x1, y1), (x0, y1), P): b.damp(0, 8, 0, .8, -.012); b.drip(3, H, 1.4, 1.3, -.012); b.drip(6, H, 1.0, 1.7, -.012)
    zt = P + H; b.floor(DUNG, x0, x1, y0, y1, zt - .12)
    for k, (p, q) in b.sides(x0, x1, y0, y1).items():
        L = (V(q) - V(p)).length
        with b.frame(p, q, zt - .03): b.box(CLAY, -.04, L + .04, -.04, .32, -.16, .32, .07, .5)
    with b.at(2.7, 1.5, zt - .12): b.lathe("tex_clay_plaster", [(.12, 0), (.2, .12), (.2, .22), (.1, .34), (.12, .38), (.08, .38)], 12)
    b.coll(-4.1, 4.1, -3, 3.1, 3.4); return b

def player_haveli():
    b = B(4); X, Y = 8, 6; H = 2.4; th = .23; C = 5.0
    b.floor(FLOORB, -X, X, -Y, Y, .02, 1.0); b.floor(CON, -2.6, 2.6, -Y - .3, -4.6, .028, 1.0)
    # muro di cinta (sinistra, destra, fronte ai lati del darwaza); il fondo e' la casa
    gx = 2.75
    segs = dict(l=((-X, 2.4), (-X, -Y)), r=((X, -Y), (X, Y)), fl=((-X, -Y), (-gx, -Y)), fr=((gx, -Y), (X, -Y)), b=((X, Y), (4.2, Y)))
    for i, (k, (p, q)) in enumerate(segs.items()):
        L = (V(q) - V(p)).length; h = 3.15 if k in "rb" else H; k0, f0 = len(b.v), len(b.f)
        with b.frame(p, q):
            b.wallf(L, h, th, (), BRICK, BRICK); b.bevel(k0, f0, .012); b.box(CON, -.03, L + .03, -.04, th + .04, h, h + .07, .015)
            b.skin(CREAM if k[0] == "f" else PLA, L, 0, h, (), damage=.75, seed=11 + i, top_damage=.35 if k[0] != "f" else 0); b.damp(0, L)
            for j in range(int(L / 2)): b.drip(1 + j * 2 + b.rng.uniform(-.5, .5), h, b.rng.uniform(.5, 1.1), b.rng.uniform(.6, 1.5))
        with b.frame(q, p):  # faccia interna, intonaco a calce
            with b.at(0, -th): b.skin("tex_painted_plaster_wall__cream", L, 0, h, (), damage=.55, seed=21 + i); b.damp(0, L, 0, .6)
    b.coll(-X, -X + th, -Y, Y, 2.5); b.coll(X - th, X, -Y, Y, 3.2); b.coll(-X, -1.8, -Y, -Y + .3, 2.5); b.coll(1.8, X, -Y, -Y + .3, 2.5)
    # darwaza: corpo 5.5 x 1.1, arco polilobato 3.6 x 3.6+
    D = 1.1; zt = 4.7; k0, f0 = len(b.v), len(b.f)
    with b.frame((-gx, -Y - .12), (gx, -Y - .12)):
        L = 2 * gx; o = (gx - 1.8, gx + 1.8, 0, zt - .35); b.wallf(L, zt, D, [o], CREAM, CREAM); b.bevel(k0, f0, .015)
        pts = arch_pts(3.6, 2.55, 3.85, 7, depth=.10); arch(b, CREAM, gx, 3.6, 2.55, zt - .35, D, pts, .16, tmat=PINK)
        for x in (.0, L - .62):   # lesene
            b.box(CREAM, x - .04, x + .66, -.1, .02, 0, .5, .02); b.box(CREAM, x + .02, x + .6, -.07, .02, .5, zt - .45, .02)
            for z0, z1 in ((.75, 1.9), (2.1, 3.7)): b.box(PINK, x + .13, x + .49, -.085, -.06, z0, z1, .012)
        for x in (gx - 1.8, gx + 1.8): b.box(PINK, x - .11 if x < gx else x - .02, x + .02 if x < gx else x + .11, -.05, D * .5, 2.42, 2.56, .02)
        b.box(PINK, -.08, L + .08, -.12, D + .06, zt - .3, zt - .2, .025); b.box(CREAM, -.14, L + .14, -.18, D + .1, zt, zt + .1, .03)
        for i in range(17): x = .16 + i * (L - .32) / 16; b.box(CREAM, x - .05, x + .05, -.12, -.0, zt - .2, zt, .012)
        # merlatura e cimasa centrale
        for i in range(9):
            x = .3 + i * (L - .6) / 8; w = .17; hh = .42 if i != 4 else .8
            Pp = [(-w, 0), (w, 0), (w, hh * .5), (w * .6, hh * .8), (0, hh), (-w * .6, hh * .8), (-w, hh * .5)]
            vs = [(x + a, .05, zt + .1 + c) for a, c in Pp] + [(x + a, .22, zt + .1 + c) for a, c in Pp]; n = 7
            b.add(vs, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [((i2 + 1) % n, i2, i2 + n, (i2 + 1) % n + n) for i2 in range(1, n)], CREAM)
        for x in (.33, 1.1, 4.3, 5.17): b.drip(x, zt - .3, .6, 1.7 if x < 1 or x > 5 else .75, -.03 if .65 < x < L - .65 else -.09)
        b.damp(0, .85, 0, .8, -.105); b.damp(L - .85, L, 0, .8, -.105)
        for x in (.33, L - .33):   # lanterne
            with b.col(IRON): b.box("metal", x - .02, x + .02, -.22, -.07, 3.95, 3.98, 0); b.box("metal", x - .07, x + .07, -.29, -.15, 3.62, 3.66, .004); b.box("metal", x - .09, x + .09, -.31, -.13, 3.9, 3.94, .01)
            with b.col((1, .88, .6)): b.box("paint", x - .055, x + .055, -.275, -.165, 3.66, 3.9, .008)
    b.coll(-gx, -1.8, -Y - .12, -Y - .12 + D, 5); b.coll(1.8, gx, -Y - .12, -Y - .12 + D, 5)
    # ante di ferro aperte verso il cortile
    for sx in (-1, 1):
        with b.at(sx * 1.79, -Y - .12 + D + .03, .06, radians(90 + 8 * -sx * -1) if sx < 0 else radians(82)):
            g = .0; w, h = 1.74, 2.5; ys = -1 if sx < 0 else 1
            with b.col(GREEN):
                b.box("paint", 0, w, -.012, .012, .05, h, .003, 9)
                for a in ((0, .06, 0, h), (w - .06, w, 0, h), (.06, w - .06, 0, .06), (.06, w - .06, h - .06, h), (.06, w - .06, .95, 1.01), (.06, w - .06, 1.75, 1.8)): b.box("paint", a[0], a[1], -.03, .03, a[2], a[3], .006, 9)
                for i in range(1, 6): b.box("paint", i * w / 6 - .012, i * w / 6 + .012, -.028, .028, 1.8, h - .06, 0, 9)
            with b.col((.72, .55, .2)):
                for s2 in (-1, 1):
                    for zc in (.5, 1.38):
                        with b.at(w / 2, s2 * .014, zc, rx=-s2 * pi / 2): b.lathe("paint", [(.2, 0), (.2, .012), (.15, .022), (.06, .018), (.001, .04)], 14)
        b.coll(sx * 1.86 - .16, sx * 1.86 + .16, -4.99, -3.2, 2.6)
    # due stanze + veranda
    P = .06; HH = 3.1; rx0, rx1, ry0 = -X, 4.2, 2.6
    of = [(1.0, 2.4, .95, 2.15), (3.4, 4.5, 0, 2.15), (6.6, 7.7, 0, 2.15), (8.8, 10.4, .95, 2.15)]; TEAL = (.09, .36, .38)
    b.room(rx0, rx1, ry0, Y, P, HH, .3, dict(f=of, b=[(2, 3, 1.7, 2.2), (8, 9, 1.7, 2.2)], l=[]), BRICK); b.coll(rx0, rx1, ry0, Y, 4)
    S = b.sides(rx0, rx1, ry0, Y); zr = P + HH
    with b.frame(*S["f"], P):
        b.skin("tex_painted_plaster_wall__cream", rx1 - rx0, 0, HH, of, damage=.12, seed=31)
        with b.col((.45, .20, .13)):
            for a, c in ((0, 1), (1, 3.4), (4.5, 6.6), (7.7, 8.8), (8.8, 12.2)): b.box("paint", a, c, -.02, 0, .0, .55 if True else 0, .004, 2)   # zoccolo dipinto
        for i, o in enumerate(of): (window if i in (0, 3) else door)(b, o, col=TEAL, **(dict(chajja=0) if i in (0, 3) else {}))
        for o in (of[1], of[2]):   # nicchia ad arco sopra le porte
            pa = arch_pts((o[1] - o[0]) + .3, o[3] + .06, o[3] + .6, 5, depth=.08); w = o[1] - o[0] + .3
            with b.at((o[0] + o[1]) / 2, -.016, 0): b.add([(x, 0, z) for x, z in pa], [tuple(range(len(pa)))[::-1]], PINK)
        with b.col((.5, .5, .48)): b.box("paint", 5.3, 5.65, -.14, 0, 1.5, 2.0, .015)
        with b.col(BLACK): b.tube("matte", [(5.5, -.05, 2.0), (5.5, -.04, 2.95), (3.95, -.6, 3.0)], .008, 4, False)
        bulb(b, 3.95, -.9, 2.55); bulb(b, 7.15, -.9, 2.55)
    with b.frame(*S["l"], P): b.skin(PLA, Y - ry0, 0, HH, (), damage=1.0, seed=33, top_damage=.4); b.damp(0, Y - ry0); spout(b, 1.2, HH)
    with b.frame(*S["b"], P):
        for o in ((2, 3, 1.7, 2.2), (8, 9, 1.7, 2.2)): window(b, o, col=TEAL, chajja=.25)
        b.skin(PLA, rx1 - rx0, 0, HH, [(2, 3, 1.7, 2.2), (8, 9, 1.7, 2.2)], damage=1.6, seed=34, top_damage=.7); b.damp(0, rx1 - rx0); spout(b, 5, HH - .1); spout(b, 11, HH - .1); downpipe(b, .8, HH, .1)
    vy = .55; b.box(CON, rx0 + th, rx1, vy, ry0, .0, P, .015); cs = [-7.6 + i * 2.9 for i in range(5)]
    for x in cs:
        x = min(x, 4.0); b.box(CREAM, x - .2, x + .2, vy + .02, vy + .42, P, P + .4, .02); b.lathe(CREAM, [(.17, P + .4), (.17, P + .46), (.13, P + .52), (.125, zr - .95), (.17, zr - .88), (.18, zr - .82)], 14, x, vy + .22); b.box(CREAM, x - .19, x + .19, vy + .03, vy + .41, zr - .82, zr - .7, .02)
        b.coll(x - .2, x + .2, vy + .02, vy + .42, 3)
    with b.frame((cs[0], vy + .1), (4.0, vy + .1), 0):
        for i in range(4):
            xa = 1.45 + i * 2.9; arch(b, CREAM, xa, 2.9, zr - .7, zr - .02, .24, arch_pts(2.6, zr - .7, zr - .14, 7, depth=.09), None)
    b.box(CON, rx0 - .1, rx1 + .15, vy - .45, Y + .12, zr, zr + .13, .02); b.floor(CON, rx0, rx1, vy, Y, zr + .135)
    for k, (p, q) in b.sides(rx0, rx1, vy, Y).items():
        L = (V(q) - V(p)).length
        with b.frame(p, q, zr + .13):
            b.box(BRICK, 0, L, 0, .12, 0, .2, .008)
            if k in "f":
                with b.at(0, .005, .2): jali(b, L, 3, bh=.1)
                for i in range(6): x = min(max(i * L / 5, .13), L - .13); b.box(CREAM, x - .14, x + .14, -.02, .16, .0, .62, .012)
            else: b.box(BRICK, 0, L, 0, .12, .2, .5, .008)
            b.box(CREAM, -.03, L + .03, -.03, .15, .5, .56, .012)
    tank(b, -6.4, 4.6, zr + .45, .55, 1.2)
    for x in (-6.7, -6.1): b.box(BRICK, x - .11, x + .11, 4.1, 5.1, zr + .13, zr + .45, .008)
    # tettoia del bestiame con khurli
    sx0, sx1, sy0, sy1 = 4.75, X - th, -4.6, Y - th
    with b.col(OLDWOOD):
        for i in range(4):
            y = sy0 + .15 + i * (sy1 - sy0 - .3) / 3; b.tube("wood", [(sx0 + .1, y, 0), (sx0 + .13, y + .02, 1.3), (sx0 + .1, y, 2.55)], [.085, .075, .07], 9); b.tube("wood", [(sx0 - .15, y, 2.58), (sx1, y, 3.02)], .06, 8)
            b.coll(sx0 - .02, sx0 + .22, y - .12, y + .12, 2.6)
        for i in range(5): t = (i + .15) / 4.4; b.tube("wood", [(sx0 - .1 + t * (sx1 - sx0), sy0 - .2, 2.63 + t * .44), (sx0 - .1 + t * (sx1 - sx0), sy1, 2.63 + t * .44)], .035, 6)
    n = 11; dy = (sy1 + .02 - sy0 + .35) / n
    for i in range(n):  # lamiere sovrapposte
        y = sy0 - .35 + i * dy; z = .012 * (i % 2) + b.rng.uniform(0, .012); e = b.rng.uniform(-.08, .05)
        b.quad(TIN, (sx0 - .4 + e, y + dy + .06, 2.62 + z), (sx0 - .4 + e, y - .02, 2.62 + z), (sx1, y - .02, 3.125 + z), (sx1, y + dy + .06, 3.125 + z), 1, 3, sag=.01)
    ky0, ky1 = sy0 + .3, sy1 - .4; kx = sx1 - .85
    b.box(BRICKR, kx, kx + .14, ky0, ky1, 0, .66, .015); b.box(CON, kx - .02, kx + .17, ky0, ky1, .66, .72, .025); b.box(DUNG, kx + .1, sx1, ky0, ky1, 0, .42, .01)
    for y in (ky0, (ky0 + ky1) / 2, ky1 - .14): b.box(CON, kx, sx1, y, y + .14, 0, .72, .02)
    b.coll(kx - .02, sx1, ky0, ky1, .72)
    for a, c in ((ky0 + .15, (ky0 + ky1) / 2), ((ky0 + ky1) / 2 + .14, ky1 - .14)):  # tuuri nella mangiatoia
        n = 9; m = 4; R = [[(kx + .14 + (sx1 - kx - .14) * j / m, a + (c - a) * i / n, .46 + (.12 * sin(pi * j / m) + .05 * noise.noise((i, j * 2, a)))) for j in range(m + 1)] for i in range(n + 1)]
        b.add([p for r in R for p in r], [(i * (m + 1) + j, i * (m + 1) + j + 1, (i + 1) * (m + 1) + j + 1, (i + 1) * (m + 1) + j) for i in range(n) for j in range(m)], "straw")
    with b.col(IRON):
        for i in range(5): y = ky0 + 1 + i * 1.9; b.tube("metal", [(kx - .03, y + .07 * cos(a), .5 + .07 * sin(a)) for a in [i2 * pi / 5 for i2 in range(11)]], .009, 5, False)
    # angolo cucina
    b.box(DUNG, -X + th, -5.0, -3.3, -3.12, 0, 1.0, .05, .6); b.box(DUNG, -5.2, -5.0, -4.4, -3.2, 0, .95, .05, .6); b.floor(DUNG, -X + th, -5.0, -Y + th, -3.2, .035)
    b.coll(-X + th, -5.0, -3.3, -3.12, 1); b.coll(-5.2, -5.0, -4.4, -3.2, 1)
    with b.at(-7.2, -5.35, .03, 0): chulha(b)
    b.coll(-7.45, -5.6, -Y + th, -4.95, .75)
    with b.col((.12, .11, .1)):
        with b.at(-6.9, -Y + th + .02, 0): b.quad("grime", (.9, .0, .3), (-.7, .0, .3), (-.7, .0, 2.0), (.9, 0, 2.0), 1, 2, uv=(.51, .01, .99, .99))
    with b.col(OLDWOOD):
        for z in (1.35, 1.75): b.box("wood", -X + th, -X + th + .22, -4.9, -3.6, z, z + .03, .006)
    for i in range(8):
        y = -4.75 + (i % 4) * .33; z = 1.38 if i < 4 else 1.78; r = .05 + .02 * (i * 7 % 3)
        with b.col([(.8, .8, .82), (.72, .5, .2), (.8, .8, .82), (.75, .75, .78)][i % 4]): b.lathe("steel", [(r * .8, z), (r, z + .06), (r, z + .1 + .03 * (i % 3)), (r * .9, z + .1), (r * .7, z + .01)], 12, -X + th + .12, y)
    # legna per il fuoco
    with b.col((.5, .4, .3)):
        for i in range(14): r = .03 + .012 * (i % 3); b.tube("wood", [(-5.95 + .11 * (i % 5) + .05 * (i // 5), -5.7, .06 + .085 * (i // 5)), (-5.95 + .11 * (i % 5) + .03 * sin(i), -5.05 + .1 * cos(i * 2), .06 + .085 * (i // 5))], r, 6)
    return b

def wall_seg(plaster=False):
    b = B(5 + plaster); L, h, th = 4, 2.03, .23; k, f = 0, 0
    with b.at(-L / 2, -th / 2):
        b.wallf(L, h, th, (), BRICK, BRICK, seg=.8); b.bevel(0, 0, .012)
        if plaster:
            b.skin(PLA, L, 0, h, (), damage=.8, seed=2, top_damage=.3)
            with b.at(L, th, 0, pi): b.skin(PLA, L, 0, h, (), damage=.9, seed=5, top_damage=.3)
        else:
            for x in (.0, L - .35): b.box(BRICK, x, x + .35, -.05, th + .05, 0, h, .012)
        for r in ((0, 0), (L, pi)):
            with b.at(r[0], th if r[1] else 0, 0, r[1]):
                b.damp(0, L, 0, .7)
                for x, w in ((.9, .7), (2.1, 1.0), (3.0, .6)): b.drip(x, h, w, .8 + w * .4)
        if plaster: b.box(CON, 0, L, -.04, th + .04, h, h + .07, .018, .5)
        else:   # mattoni di costa
            for i in range(35): x = i * L / 35; j = b.rng.uniform(-.008, .008); b.box(BRICKR, x + .004, x + L / 35 - .004, -.02 + j, th + .02 + j, h, h + .1 + j * .6, 0)
    b.coll(-2, 2, -.13, .13, 2.1); return b

def tooth(b, x):
    """Altezza del muro crollato alla colonna x (0..4), a corsi di mattoni."""
    d = abs(x - 2.0) - 1.02 + .10 * noise.noise((x * 2, 4, 0)); z = .27 + .10 * noise.noise((x * 3, 1, 0)) if d < 0 else .3 + (d / .42)**.75 * 1.75
    return min(2.03, max(.15, round((z + b.rng.uniform(-.09, .09)) / .075) * .075))

def wall_broken(plaster=False):
    b = B(61 + plaster); L, h, th, w = 4, 2.03, .23, .115; n = 35; w = L / n
    T = [tooth(b, (i + .5) * w) for i in range(n)]; T[:3] = T[-3:] = [h] * 3
    with b.at(-L / 2, -th / 2):
        for i, t in enumerate(T):
            x0, x1 = i * w, (i + 1) * w; zs = [0] + [z for z in (.45, 1.1, 1.6) if z < t - .05] + [t]
            for a, c in zip(zs, zs[1:]): b.add([(x0, 0, a), (x1, 0, a), (x1, 0, c), (x0, 0, c)], [(0, 1, 2, 3)], BRICK); b.add([(x0, th, a), (x1, th, a), (x1, th, c), (x0, th, c)], [(3, 2, 1, 0)], BRICK)
            b.add([(x0, 0, t), (x1, 0, t), (x1, th, t), (x0, th, t)], [(0, 1, 2, 3)], CON if t < h else BRICK)
            for x, o, f in ((x0, T[i - 1] if i else 0, (3, 2, 1, 0)), (x1, T[i + 1] if i < n - 1 else 0, (0, 1, 2, 3))):
                if o < t: b.add([(x, 0, o), (x, th, o), (x, th, t), (x, 0, t)], [f], BRICK)
        def brick(m):
            with m: k = b.rng.uniform(.7, 1.15); b.tint = tuple(v * k for v in (.47, .14, .06)); b.box("matte", -.115, .115, -.055, .055, 0, .072, .004); b.tint = (1, 1, 1)
        for i in range(3, n - 3):   # mattoni smossi sul bordo
            if b.rng.random() < .55: brick(b.at((i + .5) * w, b.rng.uniform(.06, .17), T[i] - .004, b.rng.uniform(-.5, .5)))
        for i in range(16):
            s2 = b.rng.choice((-1, 1)); brick(b.at(b.rng.gauss(2, .6), .115 + s2 * b.rng.uniform(.22, .75), 0, b.rng.uniform(0, 3), *((0, 0) if i % 3 else (.35, .1))))
        for s2 in (-1, 1): b.lathe(DUNG, [(.75, -.01), (.5, .05), (.22, .10), (.001, .12)], 14, 2 + s2 * .15, .115 + s2 * .33, wob=.35)
        for flip in (0, 1):
            with b.at(L if flip else 0, th if flip else 0, 0, pi if flip else 0):
                if plaster:
                    op = [(i * w, (i + 1) * w, max(.06, (T[n - 1 - i] if flip else T[i]) - b.rng.uniform(.04, .28) * (1 if 2 < i < n - 3 else .4)), 9) for i in range(n)]; b.skin(PLA, L, 0, h, op, damage=.7, seed=62 + flip, step=.2)
                b.damp(0, .85, 0, .6); b.damp(3.15, 4, 0, .6); b.drip(.4, h, .6, 1.1); b.drip(3.65, h, .55, .9)
        for a, c in ((0, 3 * w), (L - 3 * w, L)):
            if plaster: b.box(CON, a, c, -.04, th + .04, h, h + .07, .018)
            else: b.box(BRICKR, a + .004, c - .004, -.02, th + .02, h, h + .1, .006); b.box(BRICK, a, c, -.05, th + .05, 0, h, .012)
    b.coll(-2, -1.2, -.13, .13, 2.1); b.coll(1.2, 2, -.13, .13, 2.1); b.coll(-1.2, 1.2, -.13, .13, .27); return b

def wall_worn():
    b = B(63); L, h, th = 4, 2.03, .23
    with b.at(-L / 2, -th / 2):
        b.wallf(L, h, th, (), BRICK, BRICK, seg=.8); b.bevel(0, 0, .012)
        for flip in (0, 1):
            with b.at(L if flip else 0, th if flip else 0, 0, pi if flip else 0):
                b.skin("tex_painted_plaster_wall__cream", L, 0, h, (), damage=1.0, seed=65 + flip * 3, top_damage=.5)
                for k in range(4):   # chiazze senza intonaco: mattone + labbro
                    xc, zc, R = .55 + k * .95 + b.rng.uniform(-.15, .15), b.rng.uniform(.95, 1.5), b.rng.uniform(.17, .33); n = 20
                    P = [(rr * cos(a) * 1.25, rr * sin(a)) for i in range(n) for a in [2 * pi * i / n] for rr in [R * (1 + .30 * noise.noise((cos(a) * 1.6 + k * 5, sin(a) * 1.6, flip)) + .13 * b.rng.uniform(-1, 1))]]
                    b.add([(xc, -.0155, zc)] + [(xc + x, -.0155, zc + z) for x, z in P], [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], BRICK)
                    b.add([(xc + x, -.016, zc + z) for x, z in P] + [(xc + x * 1.05, -.024, zc + z * 1.05) for x, z in P] + [(xc + x * 1.10, -.0135, zc + z * 1.10) for x, z in P], [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in (0, 1) for i in range(n)], CON)
                for x, z, q in ((1.05, .75, .75), (2.75, 1.25, .95)): x += flip * .3; b.quad("crack", (x - q / 2, -.027, z - q / 2), (x + q / 2, -.027, z - q / 2), (x + q / 2, -.027, z + q / 2), (x - q / 2, -.027, z + q / 2), uv=(0, 0, 1, 1))
                b.damp(0, L, 0, .95, -.029)
                for x, w, l in ((.5, .7, 1.4), (1.5, .9, 1.0), (2.4, .6, 1.6), (3.4, 1.0, 1.3)): b.drip(x, h, w, l, -.03)
        b.box(CON, 0, L, -.04, th + .04, h, h + .07, .018, .5)
    b.coll(-2, 2, -.13, .13, 2.1); return b

def motor_kotha():
    b = B(7); H = 2.6; r = 1.5; P = .12; of = [(.45, 1.4, 0, 2.05)]; ol = [(1.0, 1.7, 1.3, 1.9)]
    b.box(CON, -r - .05, r + .05, -r - .05, r + .05, 0, P, .02)
    b.room(-r, r, -r, r, P, H, .23, dict(f=of, l=ol, r=[(1.2, 1.6, .25, .6)]), BRICK, BRICK)
    S = b.sides(-r, r, -r, r)
    with b.frame(*S["f"], P):
        b.skin(PLA, 3, 0, H, of, damage=.9, seed=41, top_damage=.5); door(b, of[0], BLUE, "iron", radians(68)); b.box(CON, .25, 1.6, -.4, .02, 2.12, 2.19, .012); b.damp(0, .4); b.damp(1.45, 3)
        for x in (.4, 1.9, 2.5): b.drip(x, H, .6, 1.5)
        # contatore, starter esterno e cavi
        with b.col((.42, .46, .45)): b.box("paint", 1.95, 2.45, -.19, -.015, 1.15, 1.8, .012); b.box("paint", 1.92, 2.48, -.23, -.01, 1.8, 1.83, .006)
        with b.col((.52, .56, .55)): b.box("paint", 1.98, 2.42, -.2, -.19, 1.18, 1.77, .004)
        for x, c in ((2.1, (.05, .4, .1)), (2.2, (.5, .03, .02)), (2.3, (.75, .55, .05))):
            with b.col(c), b.at(x, -.2, 1.42, rx=pi / 2): b.lathe("paint", [(.02, 0), (.02, .015), (.001, .02)], 10)
        with b.col((.8, .8, .78)): b.box("paint", 2.1, 2.3, -.205, -.198, 1.56, 1.68, .004)
        with b.col(BLACK):
            b.tube("matte", [(2.2, -.08, 1.83), (2.2, -.04, 2.2), (2.25, -.04, 2.62), (2.3, .1, 2.95), (2.3, .12, 3.5)], .012, 5, False); b.tube("matte", [(2.3, -.08, 1.15), (2.32, -.05, .7), (2.5, -.05, .3), (3.02, -.05, .22), (3.06, .5, .1)], .014, 5, False)
    with b.at(.8, -1.2, 2.75): b.box(CON, 0, .01, 0, .01, 0, .01, 0)
    with b.frame(*S["l"], P): window(b, ol[0], "grille", BLUE, chajja=.3); b.skin(PLA, 3, 0, H, ol, damage=1.7, seed=42, top_damage=.8); b.damp(0, 3); b.drip(2.5, H, .7, 1.4)
    with b.frame(*S["r"], P): b.damp(0, 3); b.drip(.7, H, .8, 1.6); spout(b, 2.3, H - .05, 1.5)
    with b.frame(*S["b"], P): b.damp(0, 3); b.drip(1.5, H, 1.4, 1.2); b.drip(2.6, H, .5, 1.8)
    b.box(CON, -r - .18, r + .18, -r - .25, r + .18, P + H, P + H + .13, .02)
    with b.col((.55, .5, .42)): b.quad("matte", (-r + .2, r - .2, P + H - .001), (r - .2, r - .2, P + H - .001), (r - .2, -r + .2, P + H - .001), (-r + .2, -r + .2, P + H - .001), 2, 2)
    # interno: tubo di pozzo, motore, quadro
    b.floor(CON, -r + .2, r - .2, -r + .2, r - .2, P + .004)
    with b.col((.12, .28, .2)):
        with b.at(.3, .4, P + .2, ry=pi / 2): b.lathe("paint", [(.02, -.38), (.13, -.36), (.16, -.28), (.16, .12), (.13, .16), (.05, .18), (.05, .3), (.19, .32), (.21, .4), (.19, .48), (.001, .5)], 14)
    with b.col(IRON): b.box("metal", -.1, .9, .2, .6, P, P + .06, .01)
    with b.col(RUST): b.tube("metal", [(.72, .4, P + .3), (.72, .4, 1.0), (.78, .4, 1.1), (.9, .4, 1.14), (1.0, .4, 1.1), (1.05, .4, 1.0), (1.05, .4, .62), (1.1, .4, .55), (1.75, .4, .55)], .055, 10)
    bulb(b, 0, 0, 2.3); b.v = [p for p in b.v]
    # antenna / isolatore dei fili sul tetto
    with b.col(RUST): b.tube("metal", [(.8, -1.38, 2.7), (.8, -1.38, 3.75)], .025, 6); b.box("metal", .5, 1.1, -1.4, -1.36, 3.6, 3.64, .004)
    with b.col((.75, .72, .66)):
        for x in (.55, .8, 1.05): b.lathe("paint", [(.02, 3.64), (.035, 3.68), (.02, 3.71), (.033, 3.74), (.001, 3.77)], 8, x, -1.38)
    t = .23
    b.coll(-r, -1.05, -r, -r + t, 2.8); b.coll(-.1, r, -r, -r + t, 2.8); b.coll(-r, r, r - t, r, 2.8); b.coll(-r, -r + t, -r, r, 2.8); b.coll(r - t, r, -r, r, 2.8); return b

def tubewell():
    b = B(8); X, Y, t = 1.5, 1.0, .25; H = 1.1; bot = .15; xi, yi = X - t, Y - t
    notch = [(.82, 1.18, .84, H)]; k0 = 0
    b.room(-X, X, -Y, Y, 0, H, t, dict(r=notch), CON, ALGAE, .03)
    b.floor(ALGAE, -xi, xi, -yi, yi, bot, .7)
    # mattone a vista alla base e bordo lucidato dall'uso
    for k, (p, q) in b.sides(-X, X, -Y, Y).items():
        L = (V(q) - V(p)).length
        with b.frame(p, q):
            b.damp(0, L, 0, .55, -.006); b.box(BRICKR, -.06, L + .06, -.07, .02, 0, .16, .015)
            for i in range(3): b.drip(L * (.2 + .3 * i), H - .03, .5, .5 + .2 * i, -.006)
    with b.col((.35, .5, .25)): b.quad("grime", (X + .004, -.25, .35), (X + .004, .25, .35), (X + .004, .25, .86), (X + .004, -.25, .86), 1, 1, uv=(.01, .01, .49, .99))
    # scivolo di troppo pieno -> canaletta
    n = 6; pr = []
    for i in range(n + 1): u = i / n; pr.append((X - .05 + .62 * u, .84 - .66 * u**1.7))
    R = [[(x, -.24, z - .1), (x, -.24, z + .13), (x, -.17, z + .13), (x, -.15, z), (x, .15, z), (x, .17, z + .13), (x, .24, z + .13), (x, .24, z - .1)][::-1] for x, z in pr]; b.loft(R, CON)
    b.box(CON, X + .1, X + .5, -.2, .2, 0, .35, .02)
    b.box(CON, X + .45, X + 1.7, -.42, .42, 0, .1, .02); b.floor(ALGAE, X + .5, X + 1.7, -.26, .26, .104)
    for y in (-.42, .26): b.box(BRICKR, X + .45, X + 1.7, y, y + .16, 0, .36, .015); b.box(CON, X + .45, X + 1.7, y - .01, y + .17, .36, .4, .012)
    b.box(BRICKR, X + .38, X + .5, -.42, .42, 0, .3, .015)
    # tubo di mandata: sale dietro la vasca, si piega sopra
    r = .075; yb = Y + .32; zp = 1.62
    arc = [(0, yb - .22 + .22 * cos(a), zp - .22 + .22 * sin(a)) for a in [i * pi / 2 / 6 for i in range(7)]]
    pts = [(0, yb, 0), (0, yb, .7)] + arc + [(0, .62, zp)]; end = [(0, .52, zp - .01), (0, .42, zp - .045), (0, .36, zp - .1)]
    with b.col((.30, .33, .31)):
        b.tube("metal", pts + end, r, 14, False); b.tube("metal", [end[-1], (0, .30, zp - .165)], r, 14, False)
        with b.at(0, 0): b.tube("metal", [(0, .30, zp - .165), (0, .36, zp - .1), (0, .42, zp - .045)], r * .86, 14, False)
        for z in (.55,): b.lathe("metal", [(r, z), (.13, z), (.13, z + .025), (.13, z + .03), (.13, z + .055), (r, z + .055)], 14, 0, yb)
        for i in range(6): a = i * pi / 3; b.tube("metal", [(.105 * cos(a), yb + .105 * sin(a), .53), (.105 * cos(a), yb + .105 * sin(a), .625)], .011, 6)
    # valvola
    with b.col((.45, .06, .04)): b.tube("paint", [(.17 * cos(a), yb + .17, .95 + .17 * sin(a)) for a in [i * pi / 7 for i in range(15)]], .012, 6, False); b.box("paint", -.16, .16, yb + .155, yb + .18, .94, .96, 0); b.tube("paint", [(0, yb, .95), (0, yb + .18, .95)], .018, 6)
    b.box(CON, -.28, .28, Y + .05, Y + .62, 0, .22, .03); b.box(CON, -.1, .1, Y - .1, Y + .3, H - .02, 1.42, .02)
    d = V((0, -.06, -.065)).normalized(); b.empties = dict(pipe_mouth=V((0, .30, zp - .165)), water_level=V((0, 0, .88)))
    b.coll(-X, X, -Y, Y, 1.1); b.coll(X, X + 1.7, -.42, .42, .4); b.coll(-.28, .28, Y, Y + .62, 1.6); return b

def dome(b, x, y, z, r, mat="gold", seg=24, ribs=0, base="whitewash", fin=True):
    """Cupola a bulbo su petali di loto, con kalash."""
    b.lathe(base, [(r * .95, z), (r * 1.05, z + r * .06), (r * 1.05, z + r * .14), (r * .88, z + r * .3)][0 if r > .8 else 1:], seg, x, y)
    for i in range(16 if r > .8 else 8):   # petali
        n = 16 if r > .8 else 8; a = 2 * pi * i / n
        with b.at(x + r * .9 * cos(a), y + r * .9 * sin(a), z + r * .16, a + pi / 2):
            w = r * .92 * pi / n; pp = [(-w, 0, 0), (w, 0, 0), (w * .95, -r * .09, r * .13), (0, -r * .15, r * .27), (-w * .95, -r * .09, r * .13)]; b.add(pp, [(0, 1, 2, 3, 4)], base)
    p = [(.86, .24), (.97, .38), (1.02, .56), (1.0, .74), (.9, .94), (.73, 1.13), (.5, 1.30), (.27, 1.43), (.1, 1.53), (.045, 1.6)]
    if r < .8: p = p[::2] + p[-1:]
    R = []
    for rr, zz in p: R.append([(x + r * rr * k * cos(a), y + r * rr * k * sin(a), z + r * zz) for j in range(seg) for a in [2 * pi * j / seg] for k in [1 + (.035 * (abs(cos(a * ribs / 2)) - .5) * min(1, (1.6 - zz) * 1.5) if ribs else 0)]])
    b.loft(R, mat, False, False, True)
    if fin:
        k = r * .5 if r > .8 else r * .7; f = [(.2, .03), (.05, .1), (.17, .3), (.035, .48), (.09, .61), (.025, .72), (.05, .8), (.002, 1.2)]
        b.lathe("gold", [(a * k * 1.3, z + r * 1.56 + c * k) for a, c in f], 10 if r > .8 else 6, x, y)

def chhatri(b, x, y, z, r=.62, h=1.15, cup="gold"):
    b.lathe("whitewash", [(r * 1.25, z), (r * 1.25, z + .1), (r * 1.1, z + .16), (.001, z + .16)], 8, x, y, a0=pi / 8)
    for i in range(8):
        a = pi / 8 + i * pi / 4; px, py = x + r * .95 * cos(a), y + r * .95 * sin(a); b.lathe("whitewash", [(.07, z + .16), (.045, z + .27), (.045, z + h - .32), (.08, z + h - .22)], 5, px, py)
    b.lathe("whitewash", [(r * .88, z + h), (r * .88, z + h - .2), (r * 1.03, z + h - .2), (r * 1.03, z + h - .04)], 8, x, y, a0=pi / 8)
    b.lathe("whitewash", [(r * .95, z + h), (r * 1.45, z + h - .06), (r * 1.45, z + h), (r * 1.05, z + h + .1), (r * .8, z + h + .12)], 16, x, y, a0=pi / 16)
    dome(b, x, y, z + h + .08, r * .82, cup, 12)

def gurdwara():
    b = B(9); b.seg = 4; b.minbev = .145; P = .9; b.box("whitewash", -8, 8, -5.6, 7, 0, P - .08, .02); b.box("marble", -8.05, 8.05, -5.65, 7.05, P - .08, P, .015); b.floor("marble", -8, 8, -5.6, 7, P + .003)
    for i in range(6): b.box("marble", -3.2, 3.2, -7 + i * .28, -5.6, i * .15, (i + 1) * .15 - (.002 if i == 5 else 0), .012)
    for s in (-1, 1): b.box("whitewash", s * 3.4 - .2, s * 3.4 + .2, -7, -5.6, 0, 1.05, .02); b.box("marble", s * 3.4 - .24, s * 3.4 + .24, -7.04, -5.6, 1.05, 1.11, .015)
    x0, x1, y0, y1 = -6.6, 6.6, -2.4, 6.2; H = 4.6
    of = [(5.6, 7.6, 0, 3.4), (1.2, 2.6, .9, 3.2), (10.6, 12.0, .9, 3.2)]; os_ = [(.9, 2.3, .9, 3.2), (3.6, 5.0, .9, 3.2), (6.3, 7.7, .9, 3.2)]
    b.room(x0, x1, y0, y1, P, H, .35, dict(f=of, r=os_, l=os_, b=[(1.8, 3.2, .9, 3.2), (6, 7.4, .9, 3.2), (10.2, 11.6, .9, 3.2)]), "whitewash", "whitewash")
    BL = (.07, .13, .30); S = b.sides(x0, x1, y0, y1)
    for k, O in dict(f=of, r=os_, l=os_, b=[(1.8, 3.2, .9, 3.2), (6, 7.4, .9, 3.2), (10.2, 11.6, .9, 3.2)]).items():
        with b.frame(*S[k], P):
            for i, o in enumerate(O):
                w = o[1] - o[0]; xc = (o[0] + o[1]) / 2; zs = o[3] - w * .55 - .1; arch(b, "whitewash", xc, w, zs, o[3], .17, arch_pts(w, zs, o[3] - .1, 5, depth=.10, per=3), .11 if k != "b" else None, False, tmat="marble")
                with b.at(0, .16):
                    if k == "f" and i == 0:   # portone sempre aperto: le ante stanno contro il muro interno
                        with b.col((.40, .22, .11)):
                            for x in (o[0] - 1.0, o[1] + .02): b.box("wood", x, x + .98, .22, .27, .02, zs + .2, .008); [b.box("wood", x + .1, x + .88, .27, .29, z, z + .75, .006) for z in (.25, 1.15)]
                    else: window(b, o, "plain", (.40, .22, .11), False, 0)
                if not (k == "f" and i == 0):
                    b.box("marble", o[0] - .16, o[1] + .16, -.12, .1, o[2] - .1, o[2], .02)
                    for s in (o[0] - .11, o[1] + .02): b.box("marble", s, s + .09, -.035, .02, o[2], zs, 0)
            L = (V(S[k][1]) - V(S[k][0])).length; b.box("whitewash", 0, L, -.06, .02, 0, .35, .02); b.damp(0, L, 0, .5, -.065) if k != "f" else None
            for x in (0, L - .45): b.box("whitewash", x, x + .45, -.08, .02, 0, H, 0, 9)
    # portico con archi polilobati
    n = 5; px0, px1, py = -6.6, 6.6, -5.0; w = (px1 - px0) / n; hp = 3.6
    for i in range(n + 1):
        x = px0 + i * w; x = min(max(x, px0 + .2), px1 - .2); b.box("marble", x - .22, x + .22, py - .02, py + .42, P, P + .4, .02); b.lathe("whitewash", [(.18, P + .4), (.2, P + .46), (.13, P + .55), (.13, P + 1.9), (.12, P + 2.0), (.2, P + 2.2)], 10, x, py + .2); b.box("marble", x - .22, x + .22, py - .02, py + .42, P + 2.2, P + 2.3, 0)
        b.coll(x - .22, x + .22, py - .02, py + .42, 5)
    with b.frame((px0, py), (px1, py), P):
        for i in range(n): arch(b, "whitewash", w * (i + .5), w, 2.3, hp + .02, .4, arch_pts(w - .42, 2.3, hp - .18, 7, depth=.08, per=3), .09, tmat="marble")
    for p, q in (((px1, py), (px1, y0)), ((px0, y0), (px0, py))):
        with b.frame(p, q, P): L = y0 - py; arch(b, "whitewash", L / 2, L, 2.3, hp + .02, .4, arch_pts(L - .42, 2.3, hp - .18, 7, depth=.08, per=3), .09, tmat="marble")
    b.box("whitewash", px0 - .35, px1 + .35, py - .45, y0 + .1, P + hp, P + hp + .16, .03)
    # cornicioni, merli a loto
    zt = P + H; b.box("whitewash", x0 - .4, x1 + .4, y0 - .4, y1 + .4, zt, zt + .18, .04); b.box("marble", x0 - .15, x1 + .15, y0 - .15, y1 + .15, zt - .14, zt, .03); b.floor("whitewash", x0, x1, y0, y1, zt + .185)
    def merlons(L, h=.42):
        m = round(L / .86)
        for i in range(m):
            x = (i + .5) * L / m; q = L / m * .47; Pp = [(-q, 0), (q, 0), (q * .95, h * .5), (0, h), (-q * .95, h * .5)]
            b.add([(x + a, .0, c) for a, c in Pp] + [(x + a, .1, c) for a, c in Pp], [tuple(range(5)), tuple(range(9, 4, -1))] + [((j + 1) % 5, j, j + 5, (j + 1) % 5 + 5) for j in range(1, 5)], "whitewash")
    for k, (p, q) in b.sides(x0, x1, y0, y1).items():
        with b.frame(p, q, zt + .18): L = (V(q) - V(p)).length; b.box("whitewash", 0, L, 0, .14, 0, .3, 0, 20); b.M = b.M @ Mx.Translation((0, .02, .3)); merlons(L) if k != 'b' else None
    with b.frame((px0 - .1, py - .1), (px1 + .1, py - .1), P + hp + .16): b.box("whitewash", 0, px1 - px0 + .2, 0, .14, 0, .22, .015); b.M = b.M @ Mx.Translation((0, .02, .22)); merlons(px1 - px0 + .2, .34)
    for sx in (-1, 1):
        for y in (y0 + .75, y1 - .75): b.box("whitewash", sx * 5.85 - .85, sx * 5.85 + .85, y - .85, y + .85, zt + .18, zt + .75, .03); chhatri(b, sx * 5.85, y, zt + .75)
    # tamburo e cupola principale
    q = 2.6; yc = 1.9; z0 = zt + .18; hh = 1.9; O = [(.55 + i * 1.5, 1.65 + i * 1.5, .35, 1.6) for i in range(3)]; b.room(-q, q, yc - q, yc + q, z0, hh, .25, {k: O for k in "frbl"}, "whitewash")
    for k, (p, r) in b.sides(-q, q, yc - q, yc + q).items():
        with b.frame(p, r, z0):
            for o in O: arch(b, "whitewash", (o[0] + o[1]) / 2, 1.1, 1.0, 1.6, .25, arch_pts(1.1, 1.0, 1.52, 3, depth=.1, per=3), .07 if k != "b" else None, False, tmat="marble"); b.add([(o[0], .18, o[2]), (o[1], .18, o[2]), (o[1], .18, o[3]), (o[0], .18, o[3])], [(0, 1, 2, 3)], "glass_dark")
    b.box("whitewash", -q - .3, q + .3, yc - q - .3, yc + q + .3, z0 + hh, z0 + hh + .16, .04)
    for k, (p, r) in b.sides(-q, q, yc - q, yc + q).items():
        with b.frame(p, r, z0 + hh + .16): merlons(2 * q, .34) if k != 'b' else None
    b.lathe("whitewash", [(2.15, z0 + hh + .16), (2.15, z0 + hh + .7), (2.25, z0 + hh + .75), (2.25, z0 + hh + .85), (.1, z0 + hh + .86)], 32, 0, yc); dome(b, 0, yc, z0 + hh + .8, 2.05, "gold", 24, 12)
    for sx in (-1, 1):
        for sy in (-1, 1): dome(b, sx * (q - .1), yc + sy * (q - .1), z0 + hh + .16, .36, "gold", 12)
    # dentro: darbar hall. Il Guru Granth Sahib non si raffigura: la palki sahib ha le tende chiuse
    b.box("whitewash", x0 + .3, x1 - .3, y0 + .3, y1 - .3, P + H - .12, P + H - .02, 0)
    with b.col((.55, .08, .10)): b.box("matte", -6.1, 6.1, -1.9, 5.7, P, P + .016, 0)
    with b.col((.93, .91, .84)): [b.box("matte", s * 3.55 - 2.35, s * 3.55 + 2.35, -1.6, 2.6, P + .016, P + .03, 0) for s in (-1, 1)]
    with b.col((.10, .20, .52)): b.box("matte", -.85, .85, -2.0, 2.9, P + .016, P + .034, 0)
    with b.col((.95, .93, .88)): b.box("matte", -1.35, 1.35, 3.3, 5.3, P, P + .42, .03); b.box("matte", 2.7, 5.4, 3.3, 5.0, P, P + .22, .03)
    with b.col((.85, .55, .08)): b.box("matte", -1.37, 1.37, 3.28, 5.32, P + .34, P + .40, 0); b.box("matte", -2.0, 2.0, 2.7, 5.6, P + 3.9, P + 3.93, 0)
    with b.col((.10, .20, .55)): [b.box("matte", a, c, d, e, P + .42, P + 2.0, 0) for a, c, d, e in ((-.95, .95, 3.62, 3.65), (-.95, .95, 4.95, 4.98), (-.97, -.94, 3.62, 4.98), (.94, .97, 3.62, 4.98))]
    for sx in (-1, 1):
        for y in (3.6, 5.0): b.lathe("gold", [(.045, P + .42), (.06, P + .5), (.035, P + .6), (.035, P + 1.9), (.06, P + 2.0), (.04, P + 2.1)], 12, sx * 1.0, y)
    b.box("gold", -1.12, 1.12, 3.5, 5.1, P + 2.0, P + 2.14, .015); dome(b, 0, 4.3, P + 2.14, .5, "gold", 16, 8)
    with b.col((.45, .26, .12)): b.box("wood", -.42, .42, 2.45, 2.85, P, P + .62, .015); b.box("wood", 3.2, 3.85, 3.7, 4.05, P + .22, P + .5, .012)
    for x, r in ((4.4, .15), (4.8, .12)): b.lathe("wood", [(r * .8, P + .22), (r * 1.1, P + .34), (r, P + .5)], 14, x, 3.9); b.lathe("whitewash", [(r, P + .5), (.01, P + .505)], 14, x, 3.9)
    # parikrama: camminamento di marmo tutto attorno, con la fascia scura
    for a, c, d, e in ((-9.6, 9.6, -10, -7.0), (-9.6, 9.6, 7.05, 10), (-9.6, -8.05, -7.0, 7.05), (8.05, 9.6, -7.0, 7.05), (-8.05, -3.6, -7.0, -5.65), (3.6, 8.05, -7.0, -5.65)): b.box("marble", a, c, d, e, -.1, .05, 0); b.floor("marble", a, c, d, e, .053)
    with b.col((.10, .10, .11)):
        for a, c, d, e in ((-9.5, 9.5, -9.9, -9.7), (-9.5, 9.5, 9.7, 9.9), (-9.5, -9.3, -9.7, 9.7), (9.3, 9.5, -9.7, 9.7)): b.box("matte", a, c, d, e, .0, .058, 0)
    for a, c, d, e in ((x0, -1.0, y0, y0 + .35), (1.0, x1, y0, y0 + .35), (x0, x0 + .35, y0, y1), (x1 - .35, x1, y0, y1), (x0, x1, y1 - .35, y1), (-1.4, 1.4, 3.3, 5.3), (-.42, .42, 2.45, 2.85), (2.7, 5.4, 3.3, 5.0)): b.coll(a, c, d, e, 5.5)
    b.coll(-8, 8, -5.6, 7, P)
    for i in range(6): b.coll(-3.2, 3.2, -7 + i * .28, -5.6 if i == 5 else -7 + (i + 1) * .28, round(.15 * (i + 1), 2))
    return b

def langar():
    """sala del langar: aperta davanti, file di stuoie a terra, cucina grande a destra (degh sul chulha, tawa per le roti), lavaggio a sinistra"""
    b = B(21); b.seg = 4; P = .15; X, Y = 8.0, 2.5; b.box("whitewash", -X, X, -Y, Y, -.1, P - .02, .01); b.box("marble", -X - .05, X + .05, -Y - .05, Y + .05, P - .02, P, 0); b.floor("marble", -X, X, -Y, Y, P + .003)
    b.box("whitewash", -X, X, Y - .23, Y, P, 3.2, .01); [b.box("whitewash", s * (X - .115) - .115, s * (X - .115) + .115, -Y + .3, Y - .23, P, 3.2, .01) for s in (-1, 1)]
    for i in range(7):
        x = -X + .2 + i * (2 * X - .4) / 6; b.box("marble", x - .2, x + .2, -Y + .02, -Y + .42, P, P + .35, .015); b.lathe("whitewash", [(.16, P + .35), (.12, P + .5), (.12, 2.8), (.2, 3.0), (.2, 3.2)], 12, x, -Y + .22); b.coll(x - .2, x + .2, -Y + .02, -Y + .42, 3.2)
    b.box("whitewash", -X - .4, X + .4, -Y - .5, Y + .2, 3.2, 3.36, .02)
    with b.col((.85, .50, .08)): b.box("matte", -X, X, -Y - .02, -Y + .04, 2.95, 3.2, 0)
    for y in (-.9, 1.1):      # tat: stuoie lunghe della pangat con le thali
        with b.col((.62, .14, .12)): b.box("matte", -5.8, 3.0, y - .3, y + .3, P, P + .012, 0)
        for i in range(11): x = -5.4 + i * .82; b.lathe("steel", [(.001, P + .02), (.15, P + .02), (.17, P + .045), (.165, P + .045), (.15, P + .026)], 18, x, y - .62); b.lathe("steel", [(.03, P + .03), (.035, P + .11), (.03, P + .11)], 10, x + .2, y - .62)
    with b.col((.52, .26, .15)): b.box("matte", 4.1, 7.7, .7, 2.2, P, P + .5, .04)   # chulha lungo con tre degh
    for x, r, c in ((4.75, .46, (.80, .45, .12)), (5.9, .46, (.93, .88, .74)), (7.0, .4, (.55, .34, .12))):
        b.lathe("steel", [(r * .7, P + .5), (r, P + .62), (r, P + 1.05), (r * 1.08, P + 1.07), (r * .95, P + 1.07), (r * .9, P + .6)], 20, x, 1.45)
        with b.col(c): b.lathe("matte", [(r * .9, P + .96), (.001, P + .97)], 18, x, 1.45)   # dal, kheer, sabzi
    b.tube("wood", [(4.75, 1.45, P + .9), (4.55, 1.2, P + 1.7)], .025, 6)   # kadchhi nella dal
    with b.col((.08, .07, .07)): b.lathe("matte", [(.42, P + .06), (.01, P + .5)], 6, 4.75, 1.45)   # fiamma annerita sotto
    with b.col((.52, .26, .15)): b.box("matte", 6.2, 7.5, -1.45, -.45, P, P + .35, .03)   # chulha basso del tawa
    with b.col((.12, .11, .10)): b.lathe("matte", [(.001, P + .37), (.42, P + .37), (.46, P + .4), (.44, P + .41)], 20, 6.85, -.95)   # tawa
    with b.col((.90, .78, .52)):
        for i in range(5): b.lathe("matte", [(.001, P + .39 + i * .012), (.11, P + .39 + i * .012), (.1, P + .4 + i * .012)], 10, 7.25 + (i % 2) * .02, -.75)   # roti cotte
    with b.col((.55, .34, .18)): b.lathe("wood", [(.001, P), (.2, P), (.2, P + .06), (.001, P + .06)], 16, 5.75, -1.0)   # chakla
    b.tube("wood", [(5.6, -1.2, P + .09), (5.9, -.8, P + .09)], .02, 6)   # belan
    b.lathe("steel", [(.001, P), (.28, P + .02), (.3, P + .12), (.28, P + .12), (.26, P + .04)], 18, 5.3, -.45)   # parat
    with b.col((.93, .88, .76)): b.lathe("matte", [(.2, P + .06), (.001, P + .13)], 12, 5.3, -.45)   # aata
    b.box("marble", -7.7, -6.9, -1.3, 1.9, P, P + .72, .02); b.box("steel", -7.6, -7.0, -1.1, 1.7, P + .72, P + .725, 0)
    for y in (-.8, 0, .8, 1.5): b.lathe("steel", [(.02, P + .95), (.02, P + 1.05), (.012, P + 1.06)], 8, -7.65, y)
    for i in range(9): b.lathe("steel", [(.001, P + .73 + i * .018), (.16, P + .73 + i * .018), (.17, P + .745 + i * .018)], 16, -7.3, 1.3)
    b.coll(-X, X, Y - .23, Y, 3.2); b.coll(-X, -X + .23, -Y + .3, Y, 3.2); b.coll(X - .23, X, -Y + .3, Y, 3.2); b.coll(4.1, 7.7, .7, 2.2, 1.1); b.coll(6.2, 7.5, -1.45, -.45, .45); b.coll(-7.7, -6.9, -1.3, 1.9, .9); b.coll(-X, X, -Y, Y, P); return b

def sarovar():
    """Sarovar accanto al gurdwara: vasca rialzata con tre gradini che scendono nell'acqua (piano in main: village.js), parikrama di marmo attorno"""
    b = B(22); b.seg = 4; H = .6; X, Y, x, y = 4.6, 6.6, 2.5, 4.5
    for a, c, d, e in ((-X, X, -Y, -y), (-X, X, y, Y), (-X, -x, -y, y), (x, X, -y, y)): b.box("whitewash", a, c, d, e, -.1, H - .04, .01); b.box("marble", a, c, d, e, H - .04, H, .008); b.coll(a, c, d, e, H)
    with b.col((.10, .10, .11)):   # fascia scura come la parikrama del gurdwara
        for a, c, d, e in ((-X + .2, X - .2, -Y + .2, -Y + .32), (-X + .2, X - .2, Y - .32, Y - .2), (-X + .2, -X + .32, -Y + .2, Y - .2), (X - .32, X - .2, -Y + .2, Y - .2)): b.box("matte", a, c, d, e, H, H + .006, 0)
    for k, z in enumerate((.45, .3, .15)):   # gradini dentro la vasca, ad anello
        o = .3 * k; i = o + .3
        for a, c, d, e in ((-x + o, x - o, -y + o, -y + i), (-x + o, x - o, y - i, y - o), (-x + o, -x + i, -y + i, y - i), (x - i, x - o, -y + i, y - i)): b.box("marble", a, c, d, e, 0, z, 0); b.coll(a, c, d, e, z)
    with b.col((.18, .24, .2)): b.box("matte", -x + .9, x - .9, -y + .9, y - .9, -.02, .02, 0)   # fondo
    for k in range(3):   # scale per salire sulla parikrama: a ovest (verso il gurdwara) e a sud
        z = .2 * (k + 1); d = .3 * (3 - k)
        b.box("marble", -X - d, -X, -1.2, 1.2, 0, z, .01); b.coll(-X - d, -X, -1.2, 1.2, z)
        b.box("marble", -1.2, 1.2, -Y - d, -Y, 0, z, .01); b.coll(-1.2, 1.2, -Y - d, -Y, z)
    for s in (-1, 1): b.tube("steel", [(s * 1.1, -y - .1, H), (s * 1.1, -y + .45, .9), (s * 1.1, -y + 1.1, .5)], .025, 8)   # corrimano per scendere
    return b

def joda_ghar():
    """Ingresso del gurdwara: a sinistra il jora ghar (scaffali con le scarpe della sangat), a destra i rubinetti e la vaschetta per lavare i piedi"""
    b = B(23); b.seg = 4; P = .12
    # jora ghar: stanzetta aperta verso il sentiero (+x), scaffali sul fondo, banco davanti
    b.box("whitewash", -5.1, -3.2, -2.4, 2.4, -.1, P, .01); b.floor("marble", -5.1, -3.2, -2.4, 2.4, P + .003)
    b.box("whitewash", -5.1, -4.9, -2.4, 2.4, P, 2.6, .01); [b.box("whitewash", -5.1, -3.2, s * 2.3 - .1, s * 2.3 + .1, P, 2.6, .01) for s in (-1, 1)]
    b.box("whitewash", -5.3, -3.0, -2.6, 2.6, 2.6, 2.75, .02)
    with b.col((.85, .50, .08)): b.box("matte", -3.02, -2.98, -2.6, 2.6, 2.45, 2.75, 0)
    with b.col((.93, .9, .8)), b.at(-2.965, 0, 2.6, pi / 2): text(b, "ਜੋੜਾ ਘਰ", .2, "matte")
    with b.col((.45, .26, .12)):
        for z in (.2, .65, 1.1, 1.55): b.box("wood", -4.9, -4.35, -2.2, 2.2, P + z - .03, P + z, 0)   # ripiani
        for yy in (-2.2, -1.1, 0, 1.1, 2.2): b.box("wood", -4.9, -4.35, yy - .02, yy + .02, P, P + 1.6, 0)
        b.box("wood", -3.55, -3.3, -1.9, 1.9, P, P + .95, .01)   # banco
    rng = random.Random(7); cols = [(.35, .18, .08), (.12, .1, .09), (.55, .35, .16), (.62, .12, .12), (.2, .22, .35), (.75, .6, .35)]
    for k, z in enumerate((.2, .65, 1.1, 1.55)):
        for bay in range(4):
            for j in range(2):
                if k == 1 and bay == 2 and j == 0: continue   # posto libero: li' vanno le scarpe del giocatore (langar.js)
                yc = -2.2 + bay * 1.1 + .3 + j * .5
                if rng.random() < .15: continue
                with b.col(cols[rng.randrange(len(cols))]):
                    for s in (-.06, .06): b.box("matte", -4.8, -4.52, yc + s - .045, yc + s + .045, P + z, P + z + .07, 0)
    with b.col((.62, .48, .26)): b.lathe("matte", [(.001, P + .95), (.2, P + .95), (.25, P + 1.2), (.23, P + 1.2)], 12, -3.42, 1.6)   # cesto dei rumal
    with b.col((.92, .52, .08)): b.lathe("matte", [(.2, P + 1.12), (.12, P + 1.24), (.001, P + 1.25)], 10, -3.42, 1.6)
    b.coll(-5.1, -4.9, -2.4, 2.4, 2.6); b.coll(-5.1, -3.2, 2.2, 2.4, 2.6); b.coll(-5.1, -3.2, -2.4, -2.2, 2.6); b.coll(-3.55, -3.3, -1.9, 1.9, 1.0); b.coll(-4.9, -4.35, -2.2, 2.2, 1.7)
    # rubinetti: muretto con la vasca, e la vaschetta bassa per i piedi davanti
    b.box("marble", 4.6, 5.2, -2.0, 2.0, 0, .85, .015); b.box("marble", 4.0, 4.6, -1.9, 1.9, 0, .55, .015)
    with b.col((.16, .22, .2)): b.box("matte", 4.08, 4.52, -1.8, 1.8, .5, .56, 0)
    for yy in (-1.35, -.45, .45, 1.35): b.tube("steel", [(4.75, yy, .78), (4.35, yy, .78), (4.35, yy, .68)], .018, 6)
    b.box("marble", 2.9, 3.9, -2.0, 2.0, -.05, .06, .008)
    with b.col((.16, .22, .2)): b.box("matte", 2.98, 3.82, -1.9, 1.9, .055, .058, 0)
    b.coll(4.0, 5.2, -2.0, 2.0, .85)
    return b

def nishan_sahib():
    b = B(10); b.lathe("marble", [(1.6, 0), (1.6, .17), (1.57, .2), (1.25, .2), (1.25, .4), (1.22, .43), (.85, .43), (.82, .9), (.9, .94), (.9, 1.02), (.86, 1.05), (.16, 1.06)], 32)
    Y = (.92, .55, .03); H = 18
    with b.col(Y):
        pr = []; z = 1.05
        while z < H - .7: pr += [(.105 + .012 * noise.noise((0, 0, z * 3)), z), (.118 - .025 * z / H, z + .06)]; z += .32   # tessuto avvolto
        b.lathe("matte", pr + [(.075, H - .7)], 12, wob=.06)
    with b.col((.02, .05, .16)):
        for z in (4.5, 9, 13.5): b.lathe("matte", [(.105, z), (.125, z + .03), (.125, z + .16), (.105, z + .19)], 12)
    b.lathe("steel", [(.07, H - .7), (.11, H - .66), (.05, H - .6), (.05, H - .5)], 12)   # base del khanda sommitale
    # khanda in acciaio: lama centrale piatta a doppio taglio
    bl = [(.0, .50), (.045, .44), (.075, .34), (.06, .22), (.035, .1), (.035, 0)]
    with b.at(0, 0, H - .5):
        P2 = [(x, z) for x, z in bl] + [(-x, z) for x, z in bl[::-1][:-1]]; n = len(P2); c = (0, .25)
        b.add([(x, 0, z) for x, z in P2] + [(0, -.012, c[1]), (0, .012, c[1])], [(i + 1 if i + 1 < n else 0, i, n) for i in range(n)] + [(i, (i + 1) % n, n + 1) for i in range(n)], "steel"); b.box("steel", -.12, .12, -.012, .012, -.02, .02, .004)
    f = B(11); W, h = 3.4, 2.0; nu, nv = 24, 10; z0 = H - 3.1; vs, uv, fs = [], [], []
    for i in range(nu + 1):
        for j in range(nv + 1):
            u, w = i / nu, j / nv; vv = .5 + (w - .5) * (1 - u); vs.append((.09 + u * W * .97, .16 * sin(u * 7 + w * 1.2) * u**.8, z0 + vv * h - .25 * u * u)); uv.append((u, vv))
    for i in range(nu):
        for j in range(nv): fs.append((i * (nv + 1) + j, (i + 1) * (nv + 1) + j, (i + 1) * (nv + 1) + j + 1, i * (nv + 1) + j + 1))
    f.add(vs, fs, "flag_cloth", [[uv[k] for k in q] for q in fs]); b.kids = [f.finish("flag", 0, False)]
    b.coll(-1.3, 1.3, -1.3, 1.3, 1.05); return b

def sath_platform():
    b = B(12); n = 40
    b.lathe(BRICK, [(3.46, 0), (3.44, .42)], n); b.lathe(CON, [(3.44, .42), (3.5, .425), (3.51, .44), (3.51, .485), (3.49, .5), (3.0, .505)], n)
    R = [[(r * cos(2 * pi * j / n), r * sin(2 * pi * j / n), .503) for j in range(n)] for r in (3.0, 2.2, 1.35)]; b.loft(R, FLOOR, False, False)
    b.lathe(CON, [(1.36, .5), (1.35, .58), (1.32, .6), (1.13, .6), (1.1, .58), (1.1, .0)], n)
    for i in range(12):
        a = i * 2 * pi / 12
        with b.at(3.45 * cos(a), 3.45 * sin(a), 0, a + pi / 2): b.damp(-.7, .7, 0, .4, -.03); b.drip(.3, .42, .5, .35, -.035)
    for i in range(2): b.box(CON, -.8, .8, -3.4 - .3 * (2 - i), -3.3, i * .17, .17 + i * .17, .02)
    for sx in (-1, 1):   # riquadri che lasciano aperto il foro dell'albero
        b.coll(-1.9, 1.9, sx * 1.15, sx * 3.4, .5); b.coll(sx * 1.15, sx * 3.4, -1.9, 1.9, .5)
        for sy in (-1, 1): b.coll(sx * 1.9, sx * 2.5, sy * 1.9, sy * 2.5, .5)
    return b

def shop():
    b = B(13); P = .3; H = 3.0; r = 2; of = [(.45, 3.55, 0, 2.35)]
    b.box(CON, -2.05, 2.05, -2.55, 2.05, 0, P, .02); b.room(-r, r, -r, r, P, H, .23, dict(f=of), BRICK, "tex_painted_plaster_wall__mint")
    S = b.sides(-r, r, -r, r)
    with b.frame(*S["f"], P):
        b.skin(MINT, 4, 0, H, of, damage=.4, seed=51)
        with b.col((.38, .42, .46)):   # serranda avvolta e guide
            with b.at(2, .13, 2.22, ry=pi / 2): b.lathe("metal", [(.001, -1.56), (.16, -1.56), (.16, 1.56), (.001, 1.56)], 14)
            for i in range(4): b.box("metal", .5, 3.5, .06 + .012 * (i % 2), .075 + .012 * (i % 2), 1.98 + i * .06, 2.04 + i * .06, .004, 9)
            for x in (.45, 3.5): b.box("metal", x, x + .05, .05, .12, 0, 2.3, .006)
        # insegna
        with b.col((.62, .10, .06)): b.box("paint", .2, 3.8, -.10, -.015, 2.5, 2.98, .01)
        with b.col((.85, .72, .2)):
            for z in (2.52, 2.945): b.box("paint", .23, 3.77, -.105, -.09, z, z + .015, .002, 9)
        with b.col((.93, .9, .8)), b.at(2, -.104, 2.70): text(b, "ਕਿਰਆਨਾ", .47, "matte")   # = "kariana", alimentari
        for x in (.27, 3.73): b.drip(x, H, .4, 1.8)
        b.damp(0, .45); b.damp(3.55, 4)
        # tenda di lamiera su mensole
        for i in range(4): xa = .0 + i * 1.0; b.quad(TIN, (xa - .02, -1.15, 1.98 + .008 * (i % 2)), (xa + 1.05, -1.15, 1.98 + .008 * (i % 2)), (xa + 1.05, -.03, 2.44 + .008 * (i % 2)), (xa - .02, -.03, 2.44 + .008 * (i % 2)), 1, 2)
        with b.col(IRON):
            for x in (.12, 2, 3.88): b.tube("metal", [(x, -1.1, 1.97), (x, -.02, 2.41)], .016, 6); b.tube("metal", [(x, -.75, 2.1), (x, -.02, 1.75)], .012, 5, False)
            b.tube("metal", [(0, -1.08, 1.975), (4, -1.08, 1.975)], .015, 6)
        # striscie di bustine appese
        PC = [(.75, .1, .08), (.1, .3, .65), (.85, .6, .08), (.1, .5, .2), (.6, .15, .5), (.85, .85, .8)]
        for i in range(9):
            x = .65 + i * .34
            for j in range(4 + i % 3):
                with b.col(PC[(i * 2) % 6]): b.box("paint", x - .05, x + .05, .16, .17, 1.86 - j * .13, 1.975 - j * .13, 0)
    # interno
    b.floor(CON, -1.8, 1.8, -1.8, 1.8, P + .004)
    with b.col((.6, .58, .5)): b.quad("matte", (-1.8, 1.8, P + H - .01), (1.8, 1.8, P + H - .01), (1.8, -1.8, P + H - .01), (-1.8, -1.8, P + H - .01), 2, 2)
    with b.col(WOOD):
        b.box("wood", -1.4, .75, -1.55, -1.05, P + .82, P + .87, .01); b.box("wood", -1.38, .73, -1.5, -1.1, P, P + .82, .01)
        for z in (.45, .95, 1.4, 1.85): b.box("wood", -1.76, 1.76, 1.45, 1.77, P + z, P + z + .03, .005); b.box("wood", 1.47, 1.76, -.9, 1.45, P + z, P + z + .03, .005)
        for x in (-1.76, -.6, .58, 1.73): b.box("wood", x, x + .03, 1.45, 1.77, P, P + 2.2, .004)
    for z in (0, .48, .98, 1.43, 1.88):
        for side in (0, 1):
            x = -1.7; end = 1.45 if side == 0 else .6
            while x < end:
                k = b.rng.randrange(4); w = b.rng.uniform(.09, .2); h = b.rng.uniform(.14, .36 if z else .4); c = PC[b.rng.randrange(6)]; c = tuple(v * b.rng.uniform(.6, 1) for v in c)
                with b.at(*((x, 1.5, P + z) if side == 0 else (1.52, .75 + x * .95 - .05, P + z)), *(() if side == 0 else ())):
                    dx, dy = (w, .2) if side == 0 else (.2, w)
                    with b.col(c):
                        if k < 3:
                            b.box("paint", 0, dx, 0, dy, 0, h, 0)
                            with b.col(PC[b.rng.randrange(6)]):   # etichetta
                                if side == 0: b.add([(dx * .1, -.002, h * .3), (dx * .9, -.002, h * .3), (dx * .9, -.002, h * .75), (dx * .1, -.002, h * .75)], [(0, 1, 2, 3)], "paint")
                                else: b.add([(-.002, dy * .9, h * .3), (-.002, dy * .1, h * .3), (-.002, dy * .1, h * .75), (-.002, dy * .9, h * .75)], [(0, 1, 2, 3)], "paint")
                        else:
                            b.lathe("paint", [(.05, 0), (.052, h * .7), (.03, h * .85), (.03, h)], 8, dx / 2, dy / 2, (False, True))
                x += w + .015
    for i in range(6):   # barattoli di dolci sul banco
        with b.col([(.8, .3, .1), (.85, .75, .2), (.5, .2, .1), (.2, .5, .2), (.85, .8, .7), (.7, .1, .2)][i]): b.lathe("paint", [(.07, P + .87), (.075, P + 1.05)], 10, -1.25 + i * .19, -1.3)
        with b.col((.65, .08, .05)): b.lathe("paint", [(.078, P + 1.05), (.078, P + 1.08), (.001, P + 1.085)], 10, -1.25 + i * .19, -1.3)
    with b.col((.55, .57, .6)): b.box("metal", .1, .45, -1.45, -1.15, P + .87, P + .93, .01); b.lathe("steel", [(.02, P + .93), (.02, P + .98), (.14, P + 1.0), (.15, P + 1.02)], 12, .27, -1.3)
    bulb(b, 0, -.3, P + 2.35)
    b.box(CON, -2.2, 2.2, -2.25, 2.2, P + H, P + H + .13, .02)
    for k in "rlb":
        with b.frame(*S[k], P): b.damp(0, 4); b.skin(PLA, 4, 0, H, (), damage=1.4, seed=52 + ord(k) % 5, top_damage=.7); b.drip(1, H, .8, 1.5); b.drip(3, H, .6, 1.2)
    # panca e cassette davanti
    with b.at(-1.15, -2.35, P):
        with b.col((.12, .30, .42)):
            b.box("wood", -.75, .75, -.17, .15, .42, .46, .008); b.box("wood", -.72, .72, -.14, .12, .36, .42, .006)
            for x in (-.68, .62):
                for y in (-.14, .08): b.box("wood", x, x + .06, y, y + .05, 0, .38, .005)
    for i, c in enumerate(((.55, .06, .04), (.06, .16, .42), (.55, .06, .04))):
        with b.at(1.45, -2.28 if i < 2 else -2.25, P + (.0 if i == 0 else .28 if i == 1 else .56)), b.col(c):
            b.box("paint", -.22, .22, -.16, .16, .0, .03, .004)
            for a in ((-.22, .22, -.16, -.14), (-.22, .22, .14, .16), (-.22, -.2, -.14, .14), (.2, .22, -.14, .14)): b.box("paint", *a, .03, .1, 0); b.box("paint", *a, .17, .26, .003)
    b.coll(-2, 2, -1.7, 2, 3.3); b.coll(-2, -1.55, -2, -1.7, 3.3); b.coll(1.55, 2, -2, -1.7, 3.3); b.coll(-1.9, -.4, -2.52, -2.2, .76); b.coll(1.23, 1.67, -2.44, -2.09, 1.15); return b

def water_tower():
    b = B(14); n = 6; R = 2.7; H = 8.6; P = [(R * cos(a), R * sin(a)) for a in [pi / 6 + i * pi / 3 for i in range(n)]]
    for x, y in P:
        b.box(CON, x - .5, x + .5, y - .5, y + .5, 0, .35, .03)
        with b.at(x, y, 0, math.atan2(y, x)): b.box(CON, -.2, .2, -.2, .2, .3, H, .025, 2)
        b.coll(x - .5, x + .5, y - .5, y + .5, 8.6)
    for z in (2.9, 5.7, H - .35):
        for i in range(n):
            with b.frame(P[i], P[(i + 1) % n], z): b.box(CON, .1, R - .1, -.13, .13, 0, .35, .02)
    b.lathe(CON, [(.4, H - .0), (2.5, H - .02), (3.0, H), (3.05, H + .02), (3.05, H + .3), (3.6, H + 1.0), (3.65, H + 1.05), (3.65, H + 1.2), (3.55, H + 1.25), (3.55, H + 4.1), (3.75, H + 4.15), (3.75, H + 4.3)], 32)
    b.lathe(CON, [(3.75, H + 4.3), (3.4, H + 4.4), (2.5, H + 4.78), (1.3, H + 5.05), (.5, H + 5.13), (.5, H + 5.3), (.001, H + 5.35)], 32)
    b.lathe("tex_painted_plaster_wall__mint", [(3.56, H + 2.2), (3.565, H + 2.2), (3.565, H + 3.1), (3.56, H + 3.1)], 32)
    for i in range(16):
        a = i * 2 * pi / 16
        with b.at(3.56 * cos(a), 3.56 * sin(a), 0, a + pi / 2): b.drip(0, H + 4.1, .7 + .4 * sin(i * 5), 1.6 + sin(i * 3), -.03); b.drip(.4, H + 1.15 + .05, .8, 0.4, -.09) if i % 2 else None
    with b.at(3.05 * cos(.2), 3.05 * sin(.2), 0, .2 + pi / 2):   # passerella: ringhiera e scala
        pass
    rr = 3.62
    with b.col((.2, .3, .42)):
        ring = lambda z: [(rr * cos(2 * pi * j / 32), rr * sin(2 * pi * j / 32), z) for j in range(33)]
        for z in (H + 4.75, H + 5.15): b.tube("metal", ring(z), .02, 5, False)
        for j in range(16): a = 2 * pi * j / 16; b.tube("metal", [(rr * cos(a), rr * sin(a), H + 4.25), (rr * cos(a), rr * sin(a), H + 5.15)], .018, 5, False)
        for s in (-.2, .2): b.tube("metal", [(s, -R - .35, 0), (s, -R - .6, H + .3), (s, -3.75, H + 1.0), (s, -3.85, H + 5.1), (s, -3.62, H + 5.15)], .025, 6)
        z = .3
        while z < H + 5: y = -R - .35 - .25 * z / (H + .3) if z < H + .3 else -3.3 - .45 * (z - H - .3) / .7 if z < H + 1 else -3.8; b.tube("metal", [(-.2, y, z), (.2, y, z)], .012, 5, False); z += .33
        for zz in (2.5, 5, 7.5, H + 2, H + 3.6):
            y = -R - .35 - .25 * zz / (H + .3) if zz < H else -3.8; b.box("metal", -.22, .22, y, -2.4 if zz < H else -3.5, zz, zz + .04, 0)
    with b.col((.32, .34, .33)):
        b.tube("metal", [(0, 0, 0), (0, 0, H)], .16, 12); b.tube("metal", [(.55, .2, 0), (.55, .2, H)], .1, 10)
        for z in (2.9, 5.7): b.lathe("metal", [(.16, z), (.26, z), (.26, z + .06), (.16, z + .06)], 12)
        b.box(CON, -.5, .9, -.5, .6, 0, .3, .03)
    b.coll(-.5, .9, -.5, .6, 8); b.coll(-.25, .25, -3.35, -2.95, 3); return b

def mandi_shed():
    b = B(15); X, Y = 12, 7; P = .3; ez, rz = 5.6, 7.0
    b.box(BRICKR, -X, X, -Y, Y, 0, P - .06, .015); b.box(CON, -X - .03, X + .03, -Y - .03, Y + .03, P - .06, P - .002, .015, 2); b.floor(FLOORB, -X + .3, X - .3, -Y + .3, Y - .3, P + .003, 1.6)
    for s in (-1, 1): b.quad(CON, (s * 2 - 1.8, -Y - 1.6, .0), (s * 2 + 1.8 - 0, -Y - 1.6, .0), (s * 2 + 1.8, -Y, P), (s * 2 - 1.8, -Y, P), 3, 2) if s > 0 else None
    for x in (.2, 3.8): b.add([(x, -Y - 1.6, 0), (x, -Y, 0), (x, -Y, P)], [(0, 1, 2) if x > 1 else (2, 1, 0)], CON)
    BL = (.13, .24, .36); n = 6; xs = [-X + .5 + i * (2 * X - 1) / (n - 1) for i in range(n)]; yr = Y - .5
    zr = lambda y: rz - .12 - (rz - ez) * abs(y) / Y
    for x in xs:
        for s in (-1, 1):
            y = s * yr; b.box(CON, x - .3, x + .3, y - .3, y + .3, P - .05, P + .9, .025)
            with b.col((.75, .55, .06)): b.box("paint", x - .31, x + .31, y - .31, y + .31, P + .55, P + .75, .02)
            with b.col(BL):
                for d in (-.1, .1): b.box("paint", x - .1, x + .1, y + d - .008, y + d + .008, P + .9, ez - .1, .002, 3)
                b.box("paint", x - .008, x + .008, y - .1, y + .1, P + .9, ez - .1, 0, 9); b.box("paint", x - .18, x + .18, y - .18, y + .18, P + .9, P + .93, .004)
            b.coll(x - .3, x + .3, y - .3, y + .3, 6)
        with b.col(BL):   # capriata
            zb = ez - .15; rod = lambda p, q, r=.035: b.tube("paint", [p, q], r, 4, False)
            rod((x, -yr, zb), (x, yr, zb), .05); rod((x, -Y, zr(Y)), (x, 0, rz - .12), .055); rod((x, 0, rz - .12), (x, Y, zr(Y)), .055)
            m = 8
            for i in range(m + 1):
                y = -yr + 2 * yr * i / m; rod((x, y, zb), (x, y, zr(y)), .028)
                if i < m: y2 = -yr + 2 * yr * (i + 1) / m; rod((x, y, zr(y) if i < m / 2 else zb), (x, y2, zb if i < m / 2 else zr(y2)), .028)
            for s in (-1, 1): rod((x, s * yr, ez - 1.1), (x, s * (yr - 1), zb))
    with b.col((.42, .43, .43)):
        for s in (-1, 1):
            for i in range(6): y = s * (.15 + i * (Y - .2) / 5); b.box("metal", -X, X, y - .03, y + .03, zr(y) + .04, zr(y) + .11, 0, 4.5)
    for s in (-1, 1):   # lamiere, qualcuna traslucida
        m = 24
        for i in range(m):
            x = -X - .2 + i * (2 * X + .4) / m; w = (2 * X + .4) / m + .05; e = .006 * (i % 2); yo = Y + .35 + b.rng.uniform(-.03, .03); zo = rz - (rz - ez) * yo / Y
            a, c, d, g = (x, s * yo, zo + e), (x + w, s * yo, zo + e), (x + w, 0, rz + e), (x, 0, rz + e)
            if s > 0: a, c, d, g = c, a, g, d
            if i % 6 == 3:
                with b.col((.72, .78, .74)): b.quad("paint", a, c, d, g, 1, 4); b.quad("paint", c, a, g, d, 1, 4)
            else: b.quad(TIN, a, c, d, g, 1, 4)
    with b.col((.45, .47, .48)): b.add([(-X - .2, -.3, rz - .03), (X + .2, -.3, rz - .03), (X + .2, 0, rz + .05), (-X - .2, 0, rz + .05), (X + .2, .3, rz - .03), (-X - .2, .3, rz - .03)], [(0, 1, 2, 3), (3, 2, 4, 5)], "metal")
    with b.col(BLACK):
        for x in (xs[1], xs[3], xs[4]): b.tube("matte", [(x + 1.5, 0, rz - .15), (x + 1.5, 0, 5.4)], .01, 4, False)
    for x in (xs[1], xs[3], xs[4]):
        with b.col((.2, .35, .3)): b.lathe("paint", [(.26, 5.12), (.22, 5.2), (.08, 5.36), (.05, 5.42), (.001, 5.43)], 14, x + 1.5, 0)
        with b.col((1, .95, .8)): b.lathe("paint", [(.001, 5.1), (.08, 5.14), (.05, 5.24)], 10, x + 1.5, 0)
    b.coll(-X, X, -Y, Y, P); return b

# ---------- migliorie della haveli (stessa origine di player_haveli) ----------
HX0, HX1, HY0, HZ = -8, 4.2, 2.6, 3.295; HOPS = [(1.0, 2.4, .95, 2.15), (3.4, 4.5, 0, 2.15), (6.6, 7.7, 0, 2.15), (8.8, 10.4, .95, 2.15)]; GX = 2.75; OCRA = (.80, .55, .16)

def ball(b, mat, x, y, z, r, seg=7, rings=3, sq=1, a0=0):
    b.lathe(mat, [(max(.0005, r * sin(pi * i / (rings + 1))), z - r * sq * cos(pi * i / (rings + 1))) for i in range(rings + 2)], seg, x, y, a0=a0, scale=5)

def haveli_up1():
    b = B(21); P = .06; HH = 3.1; L = HX1 - HX0
    with b.frame((HX0, HY0), (HX1, HY0), P):   # facciata sotto la veranda
        b.skin(PEACH, L, .0, HH, HOPS, t=.026, damage=0, step=.8)
        for x0, x1 in ((0, 1), (1, 3.4), (4.5, 6.6), (7.7, 8.8), (8.8, 12.2)): b.box(MAROON, x0, x1, -.04, 0, 0, .8, .005, 2); b.box("whitewash", x0, x1, -.05, 0, .8, .85, .006, 3)
        for o in HOPS[1:3]:
            pa = arch_pts(o[1] - o[0] + .5, o[3] + .06, o[3] + .72, 5, depth=.08)
            with b.at((o[0] + o[1]) / 2, -.036): b.add([(x, 0, z) for x, z in pa], [tuple(range(len(pa)))[::-1]], MAROON)
            pa = arch_pts(o[1] - o[0] + .3, o[3] + .08, o[3] + .6, 5, depth=.08)
            with b.at((o[0] + o[1]) / 2, -.042): b.add([(x, 0, z) for x, z in pa], [tuple(range(len(pa)))[::-1]], "whitewash")
        for o in HOPS:
            for x in (o[0] - .1, o[1]): b.box("whitewash", x, x + .1, -.045, 0, max(o[2], .02), o[3] + .04, .006, 3)
        for x in (3.0, 5.5, 8.25):   # riquadri dipinti con fiore
            z0, z1 = (1.05, 2.3) if x != 5.5 else (2.2, 2.75); w = .26
            for a in ((x - w, x + w, z0, z0 + .03), (x - w, x + w, z1 - .03, z1), (x - w, x - w + .03, z0, z1), (x + w - .03, x + w, z0, z1)): b.box(MAROON, a[0], a[1], -.036, -.02, a[2], a[3], 0, 9)
            for i in range(8):
                a = i * pi / 4; c = V((x, -.034, (z0 + z1) / 2)); d, e = V((cos(a), 0, sin(a))), V((-sin(a), 0, cos(a)))
                with b.col((.75, .12, .10) if i % 2 else OCRA): b.add([c, c + d * .11 - e * .05, c + d * .19, c + d * .11 + e * .05], [(0, 1, 2, 3)], "paint")
    # pavimento a scacchi della veranda
    for i in range(24):
        for j in range(4):
            x, y = HX0 + .23 + i * .4988, .57 + j * .5; b.add([(x, y, .068), (x + .4988, y, .068), (x + .4988, y + .5, .068), (x, y + .5, .068)], [(0, 1, 2, 3)], "marble" if (i + j) % 2 else "tile")
    # muri interni e fronte strada ridipinti
    with b.frame((-7.77, -5.77), (-7.77, HY0)):
        b.skin(PEACH, HY0 + 5.77, 0, 2.4, (), t=.026, damage=0, step=.9)
        for a, c in ((0, 5.6),): b.box(MAROON, a, c, -.04, 0, .05, .75, .005, 2); b.box("whitewash", a, c, -.05, 0, .75, .8, .006, 3)
    for x0, x1 in ((-GX, -7.77), (7.77, GX)):
        with b.frame((x0, -5.77), (x1, -5.77)): b.skin(PEACH, x0 - x1, 0, 2.4, (), t=.026, damage=0, step=.9)
    for x0, x1, k in ((-8, -GX, 0), (GX, 8, 1)):
        with b.frame((x0, -6), (x1, -6)):
            W = x1 - x0; b.skin(PEACH, W, 0, 2.4, (), t=.03, damage=0, step=.9); b.box(MAROON, 0, W, -.05, 0, 0, .6, .012, 2); b.box("whitewash", 0, W, -.06, 0, .6, .66, .01, 3); b.box("whitewash", -.02, W + .02, -.07, .3, 2.4, 2.5, .02, 2)
            for i in range(3):
                xa = .35 + i * 1.6; xb = xa + 1.35
                if k and i == 0: continue
                for a in ((xa, xb, .85, .9), (xa, xb, 2.1, 2.15), (xa, xa + .05, .9, 2.1), (xb - .05, xb, .9, 2.1)): b.box(MAROON, a[0], a[1], -.045, -.02, a[2], a[3], 0, 9)
    # darwaza: facciata, cornici, arco
    zt = 4.7; pts = arch_pts(3.6, 2.55, 3.85, 7, depth=.10)
    with b.frame((-GX, -6.12), (GX, -6.12)):
        L = 2 * GX; b.skin(PEACH, L, 0, zt - .3, [(GX - 1.8, GX + 1.8, 0, zt - .35)], t=.034, damage=0, step=.9); arch(b, PEACH, GX, 3.6, 2.55, zt - .35, .03, pts, None, False, y=-.034)
        big = [(x * 1.10, 2.55 + (z - 2.55) * 1.14) for x, z in pts]
        for q0, q1, y, m in ((pts, big, -.075, "whitewash"),):
            n = len(q0); b.add([(GX + x, y, z) for x, z in q0 + q1], [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], m); b.add([(GX + x, yy, z) for yy in (y, -.03) for x, z in q1], [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], m); b.add([(GX + x, yy, z) for yy in (y, -.03) for x, z in q0], [(n + i, n + i + 1, i + 1, i) for i in range(n - 1)], m)
        for x in (0, L - .62):
            b.box(MAROON, x - .06, x + .68, -.13, .02, 0, .55, .02); b.box(PEACH, x + .0, x + .62, -.082, .02, .55, zt - .45, .012, 2)
            for z0, z1 in ((.8, 1.95), (2.15, 3.45)): b.box("whitewash", x + .1, x + .52, -.105, -.06, z0, z1, .012); b.box(MAROON, x + .15, x + .47, -.115, -.09, z0 + .05, z1 - .05, .01)
        b.box(MAROON, -.1, L + .1, -.15, 1.18, zt - .31, zt - .19, .025); b.box("whitewash", -.17, L + .17, -.21, 1.22, zt - .005, zt + .11, .03)
    # targa del nome
    b.box("marble", 3.0, 4.32, -6.09, -6.02, 1.35, 1.92, .012); b.quad("name_face", (3.06, -6.094, 1.41), (4.26, -6.094, 1.41), (4.26, -6.094, 1.86), (3.06, -6.094, 1.86), uv=(0, 0, 1, 1))
    with b.col(IRON): b.tube("metal", [(3.66, -6.04, 2.0), (3.66, -6.22, 2.12), (3.66, -6.27, 2.08)], .012, 6)
    b.lathe("lamp_glow", [(.05, 2.03), (.03, 2.08), (.001, 2.085)], 10, 3.66, -6.27, (True, False))
    # vasi di cemento con terra
    for x in (-3.25, 2.55):
        for a in ((x - .65, x + .65, -.05, .02), (x - .65, x + .65, .36, .43), (x - .65, x - .58, .02, .36), (x + .58, x + .65, .02, .36)): b.box("whitewash", *a, .02, .46, .012)
        b.box(MAROON, x - .66, x + .66, -.06, .44, .02, .10, .01)
        with b.col((.13, .08, .05)): b.quad("matte", (x - .6, .0, .40), (x + .6, .0, .40), (x + .6, .38, .40), (x - .6, .38, .40), 4, 2, sag=-.03)
        b.coll(x - .66, x + .66, -.06, .44, .46)
    # filo di lampadine
    cs = [-7.6, -4.7, -1.8, 1.1, 4.0]
    for a, c in zip(cs, cs[1:]):
        f = lambda t: (a + (c - a) * t, .47, 2.98 - .28 * (1 - (2 * t - 1)**2))
        with b.col(BLACK): b.tube("matte", [f(i / 10) for i in range(11)], .006, 4, False)
        for i in range(9):
            x, y, z = f((i + .5) / 9); ball(b, "lamp_glow", x, y, z - .055, .03, 7, 3, 1.25)
            with b.col(BLACK): b.tube("matte", [(x, y, z - .03), (x, y, z + .008)], .011, 5, False)
    return b

def haveli_up2():
    b = B(22); z = HZ; H = 2.8; x0, x1, y0, y1 = -4, 4, 2.9, 5.85; TEAL = (.09, .36, .38)
    of = [(.6, 1.9, .8, 2.1), (2.5, 3.5, 0, 2.15), (4.5, 5.5, 0, 2.15), (6.1, 7.4, .8, 2.1)]; side = [(.9, 2.1, .85, 2.1)]; ob = [(1.4, 2.6, .9, 2.1), (5.4, 6.6, .9, 2.1)]
    b.room(x0, x1, y0, y1, z, H, .2, dict(f=of, l=side, r=side, b=ob), MINT)
    S = b.sides(x0, x1, y0, y1)
    for k, O in dict(f=of, l=side, r=side, b=ob).items():
        with b.frame(*S[k], z):
            L = (V(S[k][1]) - V(S[k][0])).length; b.box(MAROON, 0, L, -.02, .01, 0, .35, .006, 2) if k != "f" else [b.box(MAROON, a, c, -.02, .01, 0, .35, .006, 2) for a, c in ((0, 2.5), (3.5, 4.5), (5.5, 8))]
            for o in O:
                (door if o[2] == 0 else window)(b, o, col=TEAL, **({} if o[2] == 0 else dict(mat="whitewash", chajja=.4 if k != "f" else 0)))
                for x in (o[0] - .1, o[1]): b.box("whitewash", x, x + .1, -.035, .01, o[2], o[3] + .1, .008, 3)
                b.box("whitewash", o[0] - .1, o[1] + .1, -.035, .01, o[3], o[3] + .1, .008, 3)
            for x in (0, L - .25): b.box("whitewash", x, x + .25, -.05, .01, 0, H, .012, 3)
    with b.frame(*S["f"], z):   # applique
        for x in (2.2, 4.0, 5.8):
            with b.col(IRON): b.box("metal", x - .04, x + .04, -.05, 0, 1.75, 1.95, .006); b.tube("metal", [(x, -.04, 1.9), (x, -.13, 1.95), (x, -.14, 1.88)], .009, 5)
            b.lathe("lamp_glow", [(.045, 1.72), (.055, 1.8), (.03, 1.88)], 9, x, -.14, (True, True))
    # chajja frontale su colonnine, solaio, parapetto
    zt = z + H; b.box("whitewash", x0 - .45, x1 + .15, y0 - 1.25, y1 + .1, zt, zt + .13, .025, 2); b.floor(CON, x0, x1, y0 - 1.1, y1, zt + .134)
    for x in (-3.8, 0, 3.8):
        b.box("whitewash", x - .13, x + .13, y0 - 1.13, y0 - .87, z, z + .25, .015); b.lathe("whitewash", [(.11, z + .25), (.11, z + .3), (.075, z + .36), (.07, zt - .35), (.12, zt - .26)], 12, x, y0 - 1.0); b.box("whitewash", x - .13, x + .13, y0 - 1.13, y0 - .87, zt - .26, zt - .16, .015)
    with b.frame((x0 + .2, y0 - 1.0), (x1 - .2, y0 - 1.0)):
        for i in range(2): b.M = b.M; arch(b, "whitewash", 1.9 + i * 3.8, 3.8, zt - .55, zt + .02, .2, arch_pts(3.5, zt - .55, zt - .12, 9, depth=.08, per=3), None, y=-.1)
    for k, (p, q) in b.sides(x0, x1, y0 - 1.1, y1).items():
        L = (V(q) - V(p)).length
        with b.frame(p, q, zt + .13):
            if k == "b": b.box(MINT, 0, L, 0, .12, 0, .45, .01, 3)
            else:
                b.box(MINT, 0, L, 0, .12, 0, .12, .01, 3)
                with b.at(0, .01, .12): jali(b, L, 3, bh=.09, th=.1, mat="whitewash")
            b.box("whitewash", -.03, L + .03, -.03, .15, .39 if k != "b" else .45, .46 if k != "b" else .5, .012, 3)
    # ringhiera d'acciaio sul parapetto del terrazzo (fronte e lato sinistro)
    for p, q in (((-6.1, .61), (HX1 - .06, .61)), ((HX1 - .06, .61), (HX1 - .06, 2.8)), ((-7.94, 5.8), (-7.94, .61)), ((-7.94, .61), (-7.6, .61))):
        with b.frame(p, q, 3.85): railing(b, (V(q) - V(p)).length, .5, 3)
    # scala a chiocciola in ferro dal cortile al terrazzo
    cx, cy, n, R, top = -6.85, -.85, 18, .82, 3.87; a1 = pi / 2; a0 = a1 - 2 * pi * 1.05
    with b.col(TEAL):
        b.tube("paint", [(cx, cy, 0), (cx, cy, top + 1.0)], .05, 10); b.lathe("paint", [(.22, .02), (.22, .045), (.05, .05)], 12, cx, cy); da = (a1 - a0) / n
        for i in range(n):
            a = a0 + i * da; zz = top * (i + 1) / n; c, d = a, a + da * 1.12; e = .035
            v = [(cx + r2 * cos(t), cy + r2 * sin(t), zz - h) for h in (e, 0) for r2, t in ((.05, c), (R, c), (R, d), (.05, d))]; b.add(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)], "metal")
            b.tube("paint", [(cx + (R - .02) * cos(c + .05), cy + (R - .02) * sin(c + .05), zz), (cx + (R - .02) * cos(c + .05), cy + (R - .02) * sin(c + .05), zz + .92)], .009, 5, False)
        for dz, rr in ((.92, .02), (.5, .01)): b.tube("paint", [(cx + (R - .02) * cos(t), cy + (R - .02) * sin(t), top * (1 + k / 2) / n + dz) for k in range(2 * n) for t in [a0 + k * da / 2]], rr, 6)
        b.box("metal", cx - .42, cx + .42, cy + .55, .72, top - .035, top, .004); b.box("metal", cx - .42, cx + .42, .72, 1.02, HZ + .27, HZ + .30, .004); [b.box("metal", x, x + .03, .72, 1.02, HZ, HZ + .27, 0) for x in (cx - .42, cx + .39)]
        for x in (cx - .42, cx + .42): b.tube("paint", [(x, cy + .72, top), (x, cy + .72, top + .92), (x, .7, top + .92), (x, .7, top)], .014, 6)
    b.coll(cx - .82, cx + .82, cy - .82, cy + .82, 3.8); return b

def roof_tractor(b):
    """Trattore di cemento dipinto, ~2.9 m, muso verso -X, base a z=0."""
    BL, GY, TY = (.05, .22, .58), (.62, .63, .62), (.05, .05, .055)
    def wheel(x, y, r, w):
        with b.at(x, y, r, 0, pi / 2):
            n = 18 if r > .5 else 11
            with b.col(TY): b.lathe("matte", [(r * .56, -w / 2), (r * .93, -w / 2), (r, -w * .32), (r, w * .32), (r * .93, w / 2), (r * .56, w / 2)], n)
            with b.col(GY): b.lathe("matte", [(.001, -w * .22), (r * .2, -w * .3), (r * .28, -w * .16), (r * .5, -w * .2), (r * .58, -w * .46)], n); b.lathe("matte", [(r * .58, w * .46), (r * .5, w * .2), (r * .28, w * .16), (r * .2, w * .3), (.001, w * .22)], n)
    for s in (-1, 1): wheel(.72, s * .62, .66, .34); wheel(-1.0, s * .52, .37, .20)
    with b.col(BL):
        b.box("paint", -1.32, .15, -.27, .27, .62, 1.18, .09); b.box("paint", .1, .22, -.30, .30, .60, 1.24, .03)
        for s in (-1, 1):   # parafanghi
            P = [(.72 + .76 * cos(a), .66 + .76 * sin(a)) for a in [radians(20 + 145 * i / 9) for i in range(10)]]; R = [[(x, s * .62 + dy, zz + dz) for dy, dz in (((-.21, 0), (.21, 0), (.21, .04), (-.21, .04)) if True else ())] for x, zz in P]; b.loft([q[::-1] for q in R][::-1] if False else R[::-1], "paint")
    with b.col(GY): b.box("matte", -1.05, 1.05, -.17, .17, .40, .66, .04); b.box("matte", .45, 1.0, -.25, .25, .5, .8, .04); b.box("matte", -1.12, -.9, -.5, .5, .33, .43, .02); b.box("matte", .6, .85, -.55, .55, .58, .72, .02)
    with b.col(TY):
        b.box("matte", -1.345, -1.30, -.20, .20, .70, 1.08, .01); b.box("matte", .55, .95, -.22, .22, .98, 1.06, .03); b.box("matte", .90, .98, -.22, .22, 1.04, 1.36, .03)
        b.tube("matte", [(.22, 0, 1.15), (.38, 0, 1.36)], .02, 7); c = V((.39, 0, 1.38)); u, v = V((0, 1, 0)), V((.65, 0, .76)).cross(V((0, 1, 0))).normalized(); b.tube("matte", [c + (u * cos(t) + v * sin(t)) * .19 for t in [i * 2 * pi / 16 for i in range(17)]], .016, 6, False)
        b.tube("matte", [(-.45, .17, 1.15), (-.45, .17, 1.72), (-.38, .17, 1.80)], .035, 7)
    with b.col((.9, .88, .7)):
        for s in (-1, 1):
            with b.at(-1.33, s * .235, .98, 0, 0, -pi / 2): b.lathe("paint", [(.07, -.02), (.07, .015), (.001, .03)], 12)
    with b.col((.85, .83, .78)): [b.box("paint", -1.2, .05, s * .275 - .004, s * .275 + .004, .86, .92, 0, 9) for s in (-1, 1)]
    with b.col(BL): b.lathe("paint", [(.2, 1.16), (.2, 1.21), (.05, 1.23), (.001, 1.23)], 14, -.15, 0)   # botola

def haveli_up3():
    b = B(23); z = HZ + 2.8 + .134
    # serbatoio a forma di trattore (cemento dipinto), lato lungo verso strada
    GY = (.62, .63, .62)
    b.box(CON, 1.0, 3.8, 3.35, 5.15, z, z + .28, .03); b.box("whitewash", .95, 3.85, 3.3, 5.2, z + .28, z + .36, .02)
    with b.at(2.45, 4.25, z + .36):   # muso verso -X
        roof_tractor(b)
        with b.col(GY): b.tube("metal", [(1.0, .1, .6), (1.6, .1, .6), (1.6, .1, -.4), (1.6, 1.7, -.4), (1.6, 1.7, -3.2)], .025, 7)
    # 4 pannelli solari inclinati a -Y
    for i in range(4):
        with b.at(-3.35 + i * 1.04, 3.35, z + .25, 0, radians(24)):
            with b.col((.70, .71, .72)): b.box("metal", -.5, .5, 0, 1.6, 0, .035, .004, 9)
            with b.col((.015, .03, .09)): b.quad("paint", (-.475, .025, .037), (.475, .025, .037), (.475, 1.575, .037), (-.475, 1.575, .037))
            with b.col((.35, .38, .42)):
                for k in range(1, 6): x = -.475 + k * .95 / 6; b.quad("paint", (x - .003, .025, .039), (x + .003, .025, .039), (x + .003, 1.575, .039), (x - .003, 1.575, .039))
                for k in range(1, 10): y = .025 + k * .155; b.quad("paint", (-.475, y - .003, .039), (.475, y - .003, .039), (.475, y + .003, .039), (-.475, y + .003, .039))
        with b.col((.6, .61, .62)):
            for x in (-3.75 + i * 1.04, -2.95 + i * 1.04): b.box("metal", x - .02, x + .02, 3.42, 3.46, z, z + .28, 0); b.box("metal", x - .02, x + .02, 4.68, 4.72, z, z + .84, 0)
    # parabola
    with b.at(-5.0, 4.6, HZ):
        with b.col((.55, .56, .57)): b.tube("metal", [(0, 0, 0), (0, 0, 1.1)], .03, 8); [b.tube("metal", [(0, 0, .5), (.35 * cos(a), .35 * sin(a), 0)], .012, 5) for a in (.5, 2.6, 4.7)]
        with b.at(0, -.06, 1.2, .4, radians(48)):
            with b.col((.78, .79, .80)): b.lathe("paint", [(.001, -.012), (.30, .035), (.55, .15), (.62, .20), (.62, .21), (.55, .162), (.30, .047), (.001, 0)], 24)
            with b.col(IRON): b.tube("metal", [(0, -.55, .15), (0, -.05, .62)], .01, 5); b.tube("metal", [(0, -.07, .54), (0, -.03, .66)], .03, 8)
    # corona del darwaza
    b.box(PEACH, -2.9, 2.9, -6.26, -4.92, 4.79, 5.32, .025, 2); b.box(MAROON, -2.98, 2.98, -6.34, -4.86, 5.32, 5.42, .03, 2)
    for i in range(15):
        x = -2.6 + i * 5.2 / 14
        if abs(x) > 1.05: b.box("whitewash", x - .09, x + .09, -6.29, -6.2, 4.9, 5.2, .02)
    pa = [(-1.15, 4.85), (1.15, 4.85), (1.15, 5.6)] + [(x, z2) for x, z2 in arch_pts(2.3, 5.6, 6.35, 5, depth=.10, per=3)[::-1]][1:-1] + [(-1.15, 5.6)]; n = len(pa); c = (0, 5.4)
    def plate(k, y0, y1, mat):
        q = [((x - c[0]) * k + c[0], (zz - c[1]) * k + c[1]) for x, zz in pa]; b.add([(x, y0, zz) for x, zz in q] + [(0, y0, c[1])], [(i, (i + 1) % n, n) for i in range(n)], mat); b.add([(x, y1, zz) for x, zz in q] + [(0, y1, c[1])], [((i + 1) % n, i, n) for i in range(n)], mat); b.add([(x, y, zz) for y in (y0, y1) for x, zz in q], [((i + 1) % n, i, i + n, (i + 1) % n + n) for i in range(n)], mat)
    plate(1, -6.38, -5.9, "whitewash"); plate(.88, -6.41, -6.36, MAROON); plate(.80, -6.43, -6.4, PEACH)
    for i in range(12):   # rosone
        a = i * pi / 6; o, d, e = V((0, -6.445, 5.5)), V((cos(a), 0, sin(a))), V((-sin(a), 0, cos(a)))
        with b.col((.75, .12, .10) if i % 2 else OCRA): b.add([o, o + d * .2 - e * .055, o + d * .34, o + d * .2 + e * .055], [(0, 1, 2, 3)], "paint")
    for sx in (-1, 1): chhatri(b, sx * 2.3, -5.6, 5.42, .44, .85, MAROON)
    with b.at(0, -5.62, 6.3): b.lathe("gold", [(.2, -.05), (.2, .02), (.05, .1), (.16, .28), (.04, .46), (.09, .56), (.02, .68), (.002, .95)], 12)
    return b

# ---------- case del pind, seconda serie (d..h): stesso kit, texture nuove ----------
def kandh(b, segs, h=1.15, th=.3, mat=LIPAI, cap=DUNG):
    """Muretto basso di fango attorno al cortile: [(x0, y0, x1, y1)] in pianta, con collider."""
    for x0, y0, x1, y1 in segs:
        b.box(mat, x0, x1, y0, y1, 0, h - .08, .05); b.box(cap, x0 - .03, x1 + .03, y0 - .03, y1 + .03, h - .08, h, .04); b.coll(x0, x1, y0, y1, h)

def house_d():
    """Kacha: stanza di fango con lipai di gobar, chhappar di sarkanda su pali storti, kandh bassa attorno al vehra."""
    b = B(31); H = 2.55; P = .22; x0, x1, y0, y1 = -4.2, 1.4, .2, 3.8; ow = (.30, .2, .12)
    b.box(DUNG, x0 - .1, x1 + .1, y0 - .45, y1 + .1, 0, P, .06)
    of = [(.9, 1.8, .1, 1.9), (3.1, 3.8, .9, 1.55)]; orr = [(1.5, 2.1, 1.0, 1.5)]
    b.room(x0, x1, y0, y1, P, H, .4, dict(f=of, r=orr), LIPAI, bev=.06)
    with b.frame((x0, y0), (x1, y0), P):
        with b.at(0, .12): door(b, of[0], ow); window(b, of[1], "shutter", ow, False, 0)
        with b.col(OLDWOOD): b.box("wood", .7, 2.0, -.02, .2, 1.9, 2.02, .015); b.box("wood", 2.95, 3.95, -.02, .2, 1.55, 1.65, .015)
        with b.at(4.6, 0, 1.0), b.col((.05, .035, .02)): b.box("matte", 0, .26, -.006, .0, 0, .3, 0)   # aala per il diya
        b.damp(0, 5.6, 0, .75, -.012)
        for x in (.4, 2.5, 5.1): b.drip(x, H, .8, 1.1, -.012)
    with b.frame((x1, y0), (x1, y1), P):
        with b.at(0, .12): window(b, orr[0], "shutter", ow, False, 0)
        b.damp(0, 3.6, 0, .8, -.012)
    for k in "bl":
        S = b.sides(x0, x1, y0, y1)[k]
        with b.frame(*S, P): L = (V(S[1]) - V(S[0])).length; b.damp(0, L, 0, .9, -.012); spout(b, L * .6, H - .1, 1.6)
    zt = P + H; b.floor(DUNG, x0, x1, y0, y1, zt - .1)
    for k, (p, q) in b.sides(x0, x1, y0, y1).items():
        with b.frame(p, q, zt - .03): b.box(LIPAI, -.04, (V(q) - V(p)).length + .04, -.04, .36, -.14, .26, .06, .5)
    # chhappar: tetto di sarkanda inclinato appoggiato al muro, su pali di kikkar
    za, zb = zt - .35, 1.95
    b.quad(REED, (x1, -.2, za), (4.45, -.2, zb), (4.45, 3.95, zb), (x1, 3.95, za), 3, 3, sag=-.04)
    b.quad(REED, (x1, -.2, za + .07), (x1, 3.95, za + .07), (4.45, 3.95, zb + .07), (4.45, -.2, zb + .07), 2, 2)
    with b.col(OLDWOOD):
        for y in (-.05, 1.9, 3.8):
            b.tube("wood", [(4.15, y, 0), (4.13 + .04 * sin(y * 5), y + .03, 1.05), (4.17, y - .02, zb + .02)], .07, 7)
            b.tube("wood", [(x1 + .05, y, za - .05), (4.4, y, zb - .05)], .045, 6); b.coll(4.05, 4.25, y - .1, y + .1, 2.0)
        b.tube("wood", [(4.17, -.15, zb), (4.17, 3.95, zb)], .06, 7)
    b.box(DUNG, 2.0, 3.8, 2.8, 3.5, 0, .55, .08); b.box("water_dark", 2.12, 3.68, 2.92, 3.38, .52, .53, 0); b.coll(2.0, 3.8, 2.8, 3.5, .6)   # khurli
    with b.at(-2.9, -2.6, 0): chulha(b)
    b.coll(-2.9 - .5, -2.9 + 1.6, -2.6 - .45, -2.6 + .45, .7)
    kandh(b, [(-4.45, -3.95, -.75, -3.65), (.75, -3.95, 4.45, -3.65), (-4.45, -3.65, -4.15, y0 - .45), (4.15, -3.65, 4.45, -.25)])
    b.coll(x0, x1, y0, y1, 3.0); b.coll(x0 - .1, x1 + .1, y0 - .45, y0, P); return b

def house_e():
    """Nanakshahi: mattoni sottili a vista, porta e finestre ad arco con bordo di calce, jharokha di legno, cornicione a dentelli."""
    b = B(32); b.seg = 3; P = .3; F = 3.2; x0, x1, y0, y1 = -4.3, 4.3, -2.5, 3.7; L = x1 - x0; LI = "whitewash"; ow = (.36, .22, .12)
    b.box(NBR, x0 - .08, x1 + .08, y0 - 1.15, y1 + .08, 0, P, .012); b.floor(FLOORB, x0, x1, y0 - 1.1, y0, P + .003)
    D = (3.6, 5.0, 0, 2.95); WG = [(1.0, 2.0, .75, 2.55), (6.6, 7.6, .75, 2.55)]
    b.room(x0, x1, y0, y1, P, F, .3, dict(f=[D] + WG, r=[(2.6, 3.4, 1.0, 2.2)], l=[(2.6, 3.4, 1.0, 2.2)], b=[(3.9, 4.7, 1.2, 2.2)]), NBR, bev=.008)
    def arched(o, glass=True):
        w = o[1] - o[0]; xc = (o[0] + o[1]) / 2; zs = o[3] - w * .5
        arch(b, NBR, xc, w, zs, o[3], .3, arch_pts(w, zs, o[3] - .04), .09, tmat=LI)
        if glass: b.add([(o[0], .2, zs - .05), (o[1], .2, zs - .05), (o[1], .2, o[3]), (o[0], .2, o[3])], [(0, 1, 2, 3)], "glass_dark")
        return zs
    S = b.sides(x0, x1, y0, y1)
    with b.frame(*S["f"], P):
        zs = arched(D); door(b, (D[0], D[1], D[2], zs), ow)
        for o in WG: z = arched(o); window(b, (o[0], o[1], o[2], z), "shutter", ow, True, 0, LI)
        b.damp(0, L, 0, .5, -.012); b.drip(.4, F, .5, 1.6, -.012); b.drip(8.2, F, .5, 1.4, -.012)
    for k in "rlb":
        with b.frame(*S[k], P):
            Lk = (V(S[k][1]) - V(S[k][0])).length; o = (3.9, 4.7, 1.2, 2.2) if k == "b" else (2.6, 3.4, 1.0, 2.2)
            z = arched(o); window(b, (o[0], o[1], o[2], z), "grille", ow, True, 0, LI); b.damp(0, Lk, 0, .7, -.012)
            if k != "b": b.skin(PLA, Lk, .0, 1.1, (), damage=.9, seed=60 + ord(k) % 7, top_damage=.8)   # resti dell'intonaco di calce
    # fascia a dentelli tra i piani
    z1 = P + F; b.box(NBR, x0 - .06, x1 + .06, y0 - .06, y1 + .06, z1, z1 + .12, .006); b.box(LI, x0 - .1, x1 + .1, y0 - .1, y1 + .1, z1 + .26, z1 + .32, .008)
    with b.frame(*S["f"], z1 + .12):
        for i in range(int(L / .22)): x = .12 + i * .22; b.box(NBR, x - .055, x + .055, -.09, 0, 0, .14, 0)
    z2 = z1 + .32; F2 = 3.0; J = (3.55, 5.05, .55, 2.45); WU = [(1.1, 1.9, 1.0, 2.3), (6.7, 7.5, 1.0, 2.3)]
    b.room(x0, x1, y0, y1, z2, F2, .3, dict(f=[J] + WU, r=[(2.6, 3.4, 1.1, 2.1)], l=[(2.6, 3.4, 1.1, 2.1)]), NBR, bev=.008)
    with b.frame(*S["f"], z2):
        zs = arched(J)
        for o in WU: z = arched(o); window(b, (o[0], o[1], o[2], z), "shutter", ow, True, 0, LI)
        # jharokha: balconcino chiuso di legno su mensole
        jx0, jx1, jy = J[0] - .35, J[1] + .35, -.8
        with b.col(OLDWOOD):
            b.box(PLANK, jx0, jx1, jy, .02, .38, .5, .01)
            for x in (jx0 + .2, (jx0 + jx1) / 2, jx1 - .2): b.loft([[(x - .06, 0, .38), (x + .06, 0, .38), (x + .06, -.05, .38), (x - .06, -.05, .38)], [(x - .05, 0, -.35), (x + .05, 0, -.35), (x + .05, -.02, -.35), (x - .05, -.02, -.35)]], PLANK); b.tube(PLANK, [(x, -.04, -.3), (x, jy + .08, .36)], .035, 6)
            b.box(PLANK, jx0, jx1, jy, jy + .05, .5, 1.15, .006); [b.box(PLANK, x, x + .05, jy, .0, .5, 1.15, .006) for x in (jx0, jx1 - .05)]
            for i in range(5): x = jx0 + .12 + i * (jx1 - jx0 - .24) / 4; b.box(PLANK, x - .035, x + .035, jy - .01, jy + .06, 1.15, 2.4, .006)
            for x in (jx0, jx1 - .05): b.box(PLANK, x, x + .05, jy, 0, 1.15, 2.4, .006)
            with b.col((.30, .12, .07)):
                for i in range(4): x = jx0 + .15 + i * (jx1 - jx0 - .3) / 4; b.box("paint", x + .03, x + (jx1 - jx0 - .3) / 4 - .03, jy - .012, jy, .6, 1.05, .004)
        b.box(LI, jx0 - .15, jx1 + .15, jy - .35, .02, 2.4, 2.5, .012); b.quad(LI, (jx0 - .15, jy - .35, 2.5), (jx1 + .15, jy - .35, 2.5), (jx1 - .2, -.1, 2.85), (jx0 + .2, -.1, 2.85), 4, 1, sag=-.08)
        b.damp(0, L, 0, .3, -.012)
    for k in "rl":
        with b.frame(*S[k], z2): o = (2.6, 3.4, 1.1, 2.1); z = arched(o); window(b, (o[0], o[1], o[2], z), "grille", ow, True, 0, LI); spout(b, 5.2, F2 - .1, 2.6)
    zt = z2 + F2; b.box(NBR, x0 - .12, x1 + .12, y0 - .12, y1 + .12, zt, zt + .14, .006); b.floor(CON, x0, x1, y0, y1, zt + .145)
    b.room(x0, x1, y0, y1, zt + .14, .7, .23, {}, NBR); coping(b, x0, x1, y0, y1, zt + .84, .23, LI)
    with b.frame(*S["f"], zt + .9):
        for i in range(12): x = .36 + i * (L - .72) / 11; b.box(NBR, x - .1, x + .1, 0, .23, 0, .28, .006); b.box(LI, x - .12, x + .12, -.01, .24, .28, .32, .006)   # kangure
    for i in range(2): b.box(LI, -1.0 - .35 * (1 - i), 1.0 + .35 * (1 - i), y0 - 1.45 + i * .3, y0 - 1.1, 0, .15 + i * .15, .012)
    b.coll(x0, x1, y0, y1, zt + 1.2); b.coll(x0 - .08, x1 + .08, y0 - 1.15, y0, P); return b

def football_tank(b, x, y, z, r=.72):
    """Serbatoio sul tetto a forma di pallone: bianco con le 12 pezze nere a cinque lati, su un collo di cemento."""
    with b.col((.92, .92, .9)): ball(b, "paint", x, y, z + r, r, 16, 8)
    k = (1 + 5 ** .5) / 2
    for d in [V(v).normalized() for a in (-1, 1) for c in (-k, k) for v in ((0, a, c), (a, c, 0), (c, 0, a))]:
        u = d.orthogonal().normalized(); w = d.cross(u); c0 = V((x, y, z + r))
        pts = [c0 + (d + (u * cos(2 * pi * i / 5) + w * sin(2 * pi * i / 5)) * .36).normalized() * r * 1.012 for i in range(5)]
        with b.col(BLACK): b.add([c0 + d * r * 1.03] + pts, [(0, i + 1, (i + 1) % 5 + 1) for i in range(5)], "paint")
    b.lathe(CON, [(.3, z - .4), (.28, z + .1), (.18, z + .18)], 12, x, y, (False, True))

def house_f():
    """Kothi moderna a due piani: piastrelle in facciata, grate MS, balcone, parapetto a jali, serbatoio a pallone sul tetto."""
    b = B(33); b.seg = 4; P = .45; F = 3.2; x0, x1, y0, y1 = -5.6, 5.6, -2.2, 4.6; L = x1 - x0; T = "whitewash"; W = CREAM; GR = (.12, .13, .14)
    b.box(CON, x0 - .05, x1 + .05, -4.4, y1 + .05, 0, P, .02); b.quad(TERR, (x0, -4.4, P + .004), (x1, -4.4, P + .004), (x1, y0, P + .004), (x0, y0, P + .004), 8, 2)
    of = [(1.0, 2.8, .8, 2.3), (4.4, 5.6, 0, 2.35), (7.4, 9.6, .8, 2.3)]; os_ = [(1.4, 2.6, .9, 2.2), (4.2, 5.4, .9, 2.2)]
    b.room(x0, x1, y0, y1, P, F, .23, dict(f=of, r=os_, l=os_, b=[(2, 3, 1.4, 2.2), (7, 8.2, .9, 2.2)]), W)
    S = b.sides(x0, x1, y0, y1)
    with b.frame(*S["f"], P):
        for a, c in ((0, .8), (3.0, 4.2), (5.8, 7.2), (9.8, L)): b.box(FTILE, a + .02, c - .02, -.035, 0, 0, F - .05, .004)   # rivestimento a piastrelle
        for i, o in enumerate(of): door(b, o, (.35, .22, .14)) if i == 1 else window(b, o, "grille", GR, chajja=0, mat=T)
        b.damp(0, L, 0, .25, -.04)
    for k in "rlb":
        with b.frame(*S[k], P):
            for o in (os_ if k != "b" else [(2, 3, 1.4, 2.2), (7, 8.2, .9, 2.2)]): window(b, o, "grille", GR, chajja=.3, mat=T)
            if k == "b": downpipe(b, 5, F, .1)
    z2 = P + F + .25; b.box(T, x0 - .08, x1 + .08, y0 - .08, y1 + .08, P + F, z2, .03)
    # balcone a sbalzo con ringhiera MS
    b.box(T, x0 - .1, x1 + .1, -3.6, y0, z2 - .25, z2, .03); b.quad(TERR, (x0, -3.55, z2 + .003), (x1, -3.55, z2 + .003), (x1, y0, z2 + .003), (x0, y0, z2 + .003), 8, 1)
    for p, q in (((x0, -3.55), (x1, -3.55)), ((x1, -3.55), (x1, y0)), ((x0, y0), (x0, -3.55))):
        with b.frame(p, q, z2): railing(b, (V(q) - V(p)).length, col=GR)
    og = [(1.0, 2.8, .7, 2.3), (4.4, 5.6, 0, 2.3), (7.4, 9.6, .7, 2.3)]
    b.room(x0, x1, y0, y1, z2, F, .23, dict(f=og, r=os_, l=os_), W)
    with b.frame(*S["f"], z2):
        for i, o in enumerate(og): door(b, o, (.35, .22, .14)) if i == 1 else window(b, o, "grille", GR, chajja=.4, mat=T)
    for k in "rl":
        with b.frame(*S[k], z2):
            for o in os_: window(b, o, "grille", GR, chajja=.3, mat=T)
            spout(b, 6.0, F - .1, 3)
    zt = z2 + F; b.box(T, x0 - .3, x1 + .3, y0 - .45, y1 + .3, zt, zt + .15, .03); b.floor(CON, x0, x1, y0, y1, zt + .155)
    # parapetto a jali di mattoni intonacati
    for k, (p, q) in b.sides(x0, x1, y0, y1).items():
        Lk = (V(q) - V(p)).length
        with b.frame(p, q, zt + .15):
            b.box(T, 0, Lk, 0, .12, 0, .2 if k != "b" else .6, .008)
            if k != "b":
                with b.at(0, .005, .2): jali(b, Lk, 3, bh=.13, mat=W)
            for i in range(round(Lk / 2.2) + 1): x = min(max(i * Lk / round(Lk / 2.2), .13), Lk - .13); b.box(T, x - .13, x + .13, -.02, .15, .2, .62, .008)
            b.box(T, -.03, Lk + .03, -.03, .15, .6, .68, .012)
    # mumty della scala e serbatoio a pallone
    mx0, mx1, my0, my1 = 1.8, 5.2, 1.4, 4.4
    b.room(mx0, mx1, my0, my1, zt + .15, 2.5, .2, dict(f=[(1.2, 2.2, 0, 2.05)]), W)
    with b.frame((mx0, my0), (mx1, my0), zt + .15): door(b, (1.2, 2.2, 0, 2.05), GR)
    b.box(T, mx0 - .25, mx1 + .25, my0 - .3, my1 + .1, zt + 2.65, zt + 2.8, .03)
    football_tank(b, 3.6, 2.9, zt + 3.2)
    with b.col((.55, .56, .58)): b.tube("paint", [(3.6, 3.62, zt + 3.3), (3.6, 4.6, zt + 3.3), (3.6, 4.6, zt + .3)], .025, 6)
    # muro di cinta basso con cancello aperto e pilastri
    for a, c in ((x0 - .3, -1.9), (1.6, x1 + .3)):
        b.box(T, a, c, -4.95, -4.75, 0, .9, .01); b.box(T, a - .02, c + .02, -4.98, -4.72, .9, .98, .01); b.coll(a, c, -4.95, -4.75, 1.0)
        with b.frame((a, -4.85), (c, -4.85), .98): railing(b, c - a, .45, 1, GR)
    for x in (-2.1, 1.8): b.box(T, x - .2, x + .2, -5.0, -4.6, 0, 1.6, .02); ball(b, T, x, -4.8, 1.75, .16, 8, 3); b.coll(x - .2, x + .2, -5.0, -4.6, 1.7)
    for i in range(3): b.box(TERR, -1.6, 1.4, y0 - 2.2 - .2 * (2 - i), y0 - 2.15, i * .15, .15 + i * .15, .01); b.coll(-1.6, 1.4, y0 - 2.2 - .2 * (2 - i), y0 - 2.2, .15 + i * .15)
    b.coll(x0, x1, y0, y1, zt + 3.9); b.coll(x0 - .05, x1 + .05, -4.4, y0, P); return b

def house_g():
    """Casa-bottega: serranda abbassata, insegna senza scritte, tenda di lamiera, scala esterna al piano di sopra con balcone."""
    b = B(34); b.seg = 3; P = .25; F = 3.1; x0, x1, y0, y1 = -3.9, 2.55, -2.5, 3.8; L = x1 - x0; W = PEACH; T = "whitewash"
    b.box(CON, x0 - .05, x1 + .05, -3.15, y1 + .05, 0, P, .015)
    SO = (.5, 4.3, 0, 2.6); DO = (4.9, 5.85, 0, 2.2)
    b.room(x0, x1, y0, y1, P, F, .23, dict(f=[SO, DO], l=[(2.5, 3.5, 1.0, 2.0)]), BRICK, PLA)
    S = b.sides(x0, x1, y0, y1)
    with b.frame(*S["f"], P):
        b.skin(W, L, 0, F, [SO, DO], damage=.35, seed=71)
        b.quad(SHUT, (SO[0], .1, SO[2]), (SO[1], .1, SO[2]), (SO[1], .1, SO[3]), (SO[0], .1, SO[3]), 2, 2)
        with b.col((.3, .45, .4)):
            with b.at((SO[0] + SO[1]) / 2, .02, SO[3] + .17, ry=pi / 2): b.lathe("metal", [(.001, -1.95), (.19, -1.95), (.19, 1.95), (.001, 1.95)], 12)
            for x in (SO[0] - .04, SO[1] - .02): b.box("metal", x, x + .06, .02, .14, 0, SO[3], .006)
            b.box("metal", SO[0] + .1, SO[0] + .3, .04, .08, .05, .12, .005); b.box("metal", SO[1] - .3, SO[1] - .1, .04, .08, .05, .12, .005)   # maniglie e lucchetti
        door(b, DO, (.38, .26, .16))
        with b.col((.08, .32, .55)): b.box("paint", .3, 4.5, -.10, -.015, 2.85, 3.05, .008)   # insegna vuota (niente marchi)
        with b.col((.95, .78, .2)): b.box("paint", .33, 4.47, -.105, -.095, 2.87, 2.89, .002, 9); b.box("paint", .33, 4.47, -.105, -.095, 3.01, 3.03, .002, 9)
        for i in range(4): xa = .3 + i * 1.05; b.quad(TIN, (xa, -1.0, 2.25), (xa + 1.08, -1.0, 2.25), (xa + 1.08, -.03, 2.78), (xa, -.03, 2.78), 1, 2)
        with b.col(IRON):
            for x in (.35, 2.4, 4.45): b.tube("metal", [(x, -.95, 2.24), (x, -.02, 2.74)], .016, 6)
        b.damp(0, L, 0, .4, -.04)
    with b.frame(*S["l"], P): window(b, (2.5, 3.5, 1.0, 2.0), "grille", IRON); b.damp(0, 6.3); b.skin(PLA, 6.3, 0, F, [(2.5, 3.5, 1.0, 2.0)], damage=1.3, seed=72, top_damage=.6)
    with b.frame(*S["b"], P): b.damp(0, L); b.skin(PLA, L, 0, F, (), damage=1.5, seed=73, top_damage=.5); spout(b, 2, F - .1)
    with b.frame(*S["r"], P): b.damp(0, 6.3); b.skin(PLA, 6.3, 0, F, (), damage=1.2, seed=74)
    z2 = P + F; b.box(CON, x0 - .1, x1 + .1, -3.5, y1 + .1, z2, z2 + .18, .015); z2 += .18
    with b.frame((x0, -3.45), (x1, -3.45), z2): railing(b, L, col=(.12, .3, .26))
    with b.frame((x0, y0), (x0, -3.45), z2): railing(b, .95, col=(.12, .3, .26))
    UO = [(.8, 2.2, .8, 2.1), (3.0, 3.95, 0, 2.15), (4.6, 6.0, .8, 2.1)]
    b.room(x0, x1, y0, y1, z2, F - .2, .23, dict(f=UO, r=[(4.9, 5.9, 0, 2.1)]), W)
    with b.frame(*S["f"], z2):
        for i, o in enumerate(UO): door(b, o, (.12, .3, .26)) if i == 1 else window(b, o, "grille", (.12, .3, .26), chajja=.4)
    with b.frame(*S["r"], z2): door(b, (4.9, 5.9, 0, 2.1), (.12, .3, .26))
    zt = z2 + F - .2; b.box(CON, x0 - .25, x1 + .25, y0 - .3, y1 + .25, zt, zt + .13, .015); b.floor(CON, x0, x1, y0, y1, zt + .135)
    b.room(x0, x1, y0, y1, zt + .13, .8, .12, {}, W); coping(b, x0, x1, y0, y1, zt + .93, .12, CON)
    tank(b, -2.6, 2.6, zt + .3, .55, 1.2)
    # scala esterna lungo il fianco destro, fino al pianerottolo davanti alla porta di sopra
    n = 17; run = .31; ys = -2.4
    with b.at(x1 + .05, ys, 0): stairs(b, 1.1, n, z2 / n, run)
    b.box(BRICK, x1 + .05, x1 + 1.15, ys + n * run, y1, 0, z2 - .06, .012); b.box(CON, x1 + .03, x1 + 1.18, ys + n * run, y1 + .02, z2 - .06, z2, .012)
    with b.col((.12, .3, .26)):
        b.tube("metal", [(x1 + 1.1, ys + .1, 1.15), (x1 + 1.1, ys + n * run, z2 + .9), (x1 + 1.1, y1, z2 + .9)], .022, 6)
        for i in range(7): t = i / 6; b.tube("metal", [(x1 + 1.1, ys + .1 + t * (n * run - .1), .2 + t * (z2 - .2)), (x1 + 1.1, ys + .1 + t * (n * run - .1), .2 + t * (z2 - .2) + .95)], .014, 5, False)
    b.coll(x0, x1, y0, y1, zt + 1.6); b.coll(x1 + .05, x1 + 1.15, ys, y1, z2); b.coll(x0 - .05, x1 + .05, -3.15, y0, P); return b

def house_h():
    """Dera in campagna: stanze in fila dietro un dalaan aperto su pilastri, travi di legno a vista, tettoia di lamiera per il trattore."""
    b = B(35); b.seg = 4; P = .25; H = 3.1; x0, x1, yd, y0, y1 = -6.2, 3.6, -1.9, .8, 4.2; T = "whitewash"; ow = (.42, .28, .16)
    b.box(BRICKR, x0 - .1, x1 + .1, yd - .1, y1 + .1, 0, P, .012); b.floor(FLOORB, x0, x1, yd, y0, P + .003)
    L = x1 - x0; od = [(1.0, 2.0, 0, 2.2), (3.3, 4.2, .9, 1.9), (5.4, 6.4, 0, 2.2), (7.6, 8.5, .9, 1.9)]
    b.room(x0, x1, y0, y1, P, H, .3, dict(f=od, l=[(1.4, 2.2, 1.0, 1.9)], b=[(2.0, 2.8, 1.4, 2.0), (6.5, 7.3, 1.4, 2.0)]), BRICK, bev=.01)
    S = b.sides(x0, x1, y0, y1)
    with b.frame(*S["f"], P):
        b.skin(PLA, L, 0, H, od, damage=.6, seed=81)
        for i, o in enumerate(od): door(b, o, ow) if i % 2 == 0 else window(b, o, "shutter", ow, True, 0)
        with b.at(2.7, 0, 1.15), b.col((.05, .035, .02)): b.box("matte", 0, .28, -.02, .0, 0, .34, 0)
    for k in "lb":
        with b.frame(*S[k], P):
            Lk = (V(S[k][1]) - V(S[k][0])).length; b.damp(0, Lk, 0, .9)
            for o in ([(1.4, 2.2, 1.0, 1.9)] if k == "l" else [(2.0, 2.8, 1.4, 2.0), (6.5, 7.3, 1.4, 2.0)]): window(b, o, "grille", IRON, True, .25)
    with b.frame(*S["r"], P): b.skin(PLA, 3.4, 0, H, (), damage=1.4, seed=82, top_damage=.4); b.damp(0, 3.4)
    # dalaan: pilastri di mattoni, travi e karri di legno, tetto piano che copre tutto
    zt = P + H
    for i in range(5):
        x = x0 + .25 + i * (L - .5) / 4
        b.box(BRICKR, x - .22, x + .22, yd, yd + .44, P, P + .4, .01); b.box(BRICKR, x - .17, x + .17, yd + .05, yd + .39, P + .4, zt - .35, .01); b.box(T, x - .24, x + .24, yd - .02, yd + .46, zt - .35, zt - .25, .01)
        b.coll(x - .22, x + .22, yd, yd + .44, zt)
    with b.col(OLDWOOD):
        b.box(PLANK, x0, x1, yd + .02, yd + .42, zt - .25, zt - .05, .012)
        for i in range(14): x = x0 + .35 + i * (L - .7) / 13; b.box(PLANK, x - .05, x + .05, yd - .05, y0, zt - .14, zt - .04, .006)
    b.box(BRICKR, x0 - .25, x1 + .25, yd - .35, y1 + .2, zt - .04, zt + .12, .01); b.floor(CON, x0, x1, yd, y1, zt + .125)
    with b.frame((x0 - .25, yd - .35), (x1 + .25, yd - .35), zt - .04):
        for x in (1.5, 4.8, 8.1): b.drip(x, .14, .9, .5, -.006)
    b.room(x0, x1, yd, y1, zt + .12, .5, .2, {}, BRICK); coping(b, x0, x1, yd, y1, zt + .62, .2, CON)
    # tettoia di lamiera su tubi (tractor shed) e khurli di mattoni
    sx0, sx1 = 3.8, 6.35
    with b.col(RUST):
        for x in (sx0 + .1, sx1 - .1):
            for y in (-1.8, 1.2, 4.1): b.tube("metal", [(x, y, 0), (x, y, 2.9 - (x - sx0) * .16)], .045, 8); b.coll(x - .08, x + .08, y - .08, y + .08, 2.6)
        for y in (-1.8, 1.2, 4.1): b.tube("metal", [(sx0, y, 2.95), (sx1 + .2, y, 2.95 - (sx1 + .2 - sx0) * .16)], .035, 6, False)
    b.quad(TIN, (sx0 - .05, -2.2, 3.0), (sx1 + .3, -2.2, 3.0 - (sx1 + .35 - sx0) * .16), (sx1 + .3, 4.35, 3.0 - (sx1 + .35 - sx0) * .16), (sx0 - .05, 4.35, 3.0), 2, 4)
    b.box(BRICKR, -5.6, -2.6, -4.2, -3.6, 0, .6, .01); b.box("water_dark", -5.45, -2.75, -4.05, -3.75, .56, .57, 0); b.coll(-5.6, -2.6, -4.2, -3.6, .65)
    b.coll(x0, x1, y0, y1, zt + .7); b.coll(x0 - .1, x1 + .1, yd - .1, y0, P); return b


ALL = dict(wall_seg_broken=wall_broken, wall_seg_plaster_broken=lambda: wall_broken(True), wall_seg_worn=wall_worn, house_a=house_a, house_b=house_b, house_c=house_c, player_haveli=player_haveli, wall_seg=wall_seg, wall_seg_plaster=lambda: wall_seg(True), motor_kotha=motor_kotha, tubewell=tubewell,
           gurdwara=gurdwara, langar=langar, sarovar=sarovar, joda_ghar=joda_ghar, nishan_sahib=nishan_sahib, sath_platform=sath_platform, shop=shop, water_tower=water_tower, mandi_shed=mandi_shed, haveli_up1=haveli_up1, haveli_up2=haveli_up2, haveli_up3=haveli_up3,
           house_d=house_d, house_e=house_e, house_f=house_f, house_g=house_g, house_h=house_h)
WOB = dict(wall_seg_broken=0, wall_seg_plaster_broken=0, wall_seg_worn=0, house_a=.018, house_c=.05, player_haveli=.016, haveli_up1=.016, haveli_up2=.016, haveli_up3=.016, motor_kotha=.02, wall_seg=0, wall_seg_plaster=0, house_b=.006, gurdwara=.004, langar=.004, sarovar=.002, joda_ghar=.004, nishan_sahib=0, water_tower=.006, mandi_shed=.012, house_d=.045, house_e=.008, house_f=.004, house_g=.008, house_h=.012)


# ---------- export e anteprime ----------
def export(objs, path):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        for q in [o, *o.children]: q.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                              export_animations=False, export_image_format="AUTO", export_jpeg_quality=85)
    print(f"@ {path} {os.path.getsize(path) / 1e6:.2f} MB")

def preview_mats():
    for m in bpy.data.materials:
        nt = m.node_tree; p = nt and nt.nodes.get("Principled BSDF")
        if not p: continue
        i = p.inputs["Base Color"]; mul = nt.nodes.new("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"; mul.inputs[0].default_value = 1
        at = nt.nodes.new("ShaderNodeVertexColor"); at.layer_name = "Col"; nt.links.new(at.outputs[0], mul.inputs[7]); mul.inputs[6].default_value = i.default_value
        if m.name.startswith("tex_"):
            t = m.name[4:].split("__")[0]; uv = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); s = 1 / SIZE.get(t, 2); mp.inputs["Scale"].default_value = (s, s, s); nt.links.new(uv.outputs["UV"], mp.inputs[0])
            def im(f, nc=False):
                n = nt.nodes.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(os.path.join(TEX, t, f), check_existing=True); nt.links.new(mp.outputs[0], n.inputs[0])
                if nc: n.image.colorspace_settings.name = "Non-Color"
                return n
            m2 = nt.nodes.new("ShaderNodeMix"); m2.data_type = "RGBA"; m2.blend_type = "MULTIPLY"; m2.inputs[0].default_value = 1; m2.inputs[7].default_value = i.default_value
            nt.links.new(im("diff.jpg").outputs[0], m2.inputs[6]); nt.links.new(m2.outputs[2], mul.inputs[6])
            k = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(im("nor.jpg", True).outputs[0], k.inputs[1]); nt.links.new(k.outputs[0], p.inputs["Normal"])
            sp = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(im("arm.jpg", True).outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], p.inputs["Roughness"])
        elif i.links: nt.links.new(i.links[0].from_socket, mul.inputs[6])
        nt.links.new(mul.outputs[2], i)

def preview(objs, out, views=((-35, 12), (40, 22)), size=(720, 540), human=True):
    os.makedirs(out, exist_ok=True); preview_mats(); sc = bpy.context.scene; sc.render.engine = "BLENDER_EEVEE"; sc.eevee.taa_render_samples = 24; sc.render.resolution_x, sc.render.resolution_y = size
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.55, .70, .95, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .75
    l = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); l.data.energy = 4.2; l.data.color = (1, .9, .74); l.data.angle = .02; l.rotation_euler = (radians(52), 0, radians(-38)); sc.collection.objects.link(l)
    g = B(); g.quad("tex_brown_mud_dry", (-60, -60, -.005), (60, -60, -.005), (60, 60, -.005), (-60, 60, -.005)); go = g.finish("ground", 0, False)
    for m in go.data.materials: m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].links or preview_ground(m)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 40
    for o in objs:
        for q in objs:
            vis = q is o or bool(os.environ.get("TOGETHER")); q.hide_render = not vis; [setattr(c, "hide_render", not vis) for c in q.children]
        bb = [V(c) for c in o.bound_box] if o.type == "MESH" else [k.location + V(c) for k in o.children for c in k.bound_box]; lo, hi = V(map(min, zip(*bb))), V(map(max, zip(*bb))); c = (lo + hi) / 2; r = (hi - lo).length / 2
        go.location.z = lo.z - .4 if lo.z < -.1 else 0   # oggetti appesi
        for i, vw in enumerate(views):
            if len(vw) == 6:   # x:y:z:tx:ty:tz, inquadratura ravvicinata
                cam.location = vw[:3]; cam.rotation_euler = (V(vw[3:]) - V(vw[:3])).to_track_quat("-Z", "Y").to_euler(); cam.data.lens = 24; sc.render.filepath = os.path.join(out, f"{o.name}_{i}.png"); bpy.ops.render.render(write_still=True); continue
            az, el = vw; d = V((sin(radians(az)) * cos(radians(el)), -cos(radians(az)) * cos(radians(el)), sin(radians(el)))); cam.location = c + d * r * (2.35 if hi.z < 9 else 3.2); cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
            sc.render.filepath = os.path.join(out, f"{o.name}_{i}.png"); bpy.ops.render.render(write_still=True)

def preview_ground(m):
    nt = m.node_tree; n = nt.nodes.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(os.path.join(TEX, "brown_mud_dry/diff.jpg"), check_existing=True); uv = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (.5, .5, .5)
    nt.links.new(uv.outputs["UV"], mp.inputs[0]); nt.links.new(mp.outputs[0], n.inputs[0]); nt.links.new(n.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"])

def main(ALL, WOB, glb, limit, colliders=None):
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    names = a[1].split(",") if len(a) > 1 else list(ALL)
    bpy.ops.wm.read_factory_settings(use_empty=True); objs, cols, tris = [], {}, {}
    for n in names:
        b = ALL[n](); o = b.finish(n, WOB.get(n, .01)); objs.append(o); cols[n] = b.cols; tris[n] = o["tris"]; del o["tris"]
    if len(a) < 2:
        out = os.path.join(MODELS, glb); tmp = out[:-4] + ".tmp.glb"; export(objs, tmp); os.replace(tmp, out)   # il gioco puo' leggere mentre esporto
        subprocess.run(['node', os.path.join(ROOT, 'tools/models.mjs'), out])   # meshopt + WebP, see tools/models.mjs
        assert os.path.getsize(out) / 1e6 < 10   # what the game downloads, after packing
        if colliders:   # condiviso tra i due script: ognuno aggiorna le proprie voci
            cp = os.path.join(MODELS, colliders); old = json.load(open(cp)) if os.path.exists(cp) else {}; new = json.dumps({k: v for k, v in (old | cols).items() if v}, indent=1)
            with open(cp + ".tmp", "w") as fh: fh.write(new)
            os.replace(cp + ".tmp", cp)
        if "player_haveli" in cols:
            # il varco del darwaza e il cortile devono restare liberi
            for x, z in [(0, k * .5) for k in range(0, 15)] + [(x * .5, 1.7) for x in range(-10, 9)]:
                assert not any(abs(x - c["x"]) < c["w"] / 2 + .4 and abs(z - c["z"]) < c["d"] / 2 + .4 for c in cols["player_haveli"] + cols["haveli_up1"] + cols["haveli_up2"]), (x, z)

    over = {n: t for n, t in tris.items() if t > limit(n)}; print("@ oltre il limite:", over); assert a or not over
    if a: preview(objs, a[0], *([[tuple(map(float, v.split(":"))) for v in a[2].split(",")]] if len(a) > 2 else []))

if __name__ == "__main__":
    main(ALL, WOB, "buildings.glb", lambda n: {"player_haveli": 30000, "gurdwara": 19000}.get(n, 15000), "buildings-colliders.json")
