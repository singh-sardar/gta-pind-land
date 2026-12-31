"""Alberi e cespugli del pind -> public/models/trees.glb
Blender -b --factory-startup -P tools/blender/trees.py [-- specie1,specie2]
Le funzioni comuni (Buf, ribbon, atlante, export) sono usate anche da crops.py.
UV2: x = peso del vento (0 tronco, 1 punte), y = occlusione (1 esterno, ~0.35 interno chioma)."""
import bpy, math, os, struct, subprocess, sys, tempfile, zlib
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."))
TMP = tempfile.mkdtemp(prefix="veg_")
UP = np.array([0., 0., 1.])


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def lin(rgb):
    c = np.asarray(rgb, float) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


# ---------------------------------------------------------------- mesh
class Buf:
    """Accumula vertici/quad; attributi per vertice: normale, uv, uv2 (vento, ao), colore."""
    def __init__(s):
        s.v, s.n, s.uv, s.w, s.c, s.f, s.k = [], [], [], [], [], [], 0

    def add(s, v, f, n=None, uv=None, w=None, c=None):
        m = len(v)
        s.v.append(v); s.f.append(np.asarray(f) + s.k); s.k += m
        s.n.append(np.zeros((m, 3)) if n is None else n)
        s.uv.append(np.zeros((m, 2)) if uv is None else uv)
        s.w.append(np.zeros((m, 2)) if w is None else w)
        s.c.append(np.ones((m, 3)) if c is None else c)

    def cat(s):
        return [np.concatenate(a) for a in (s.v, s.n, s.uv, s.w, s.c, s.f)]

    @property
    def tris(s):
        return 2 * sum(len(f) for f in s.f)


def grid_faces(rows, cols):
    i = np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)
    i = i.ravel()
    return np.stack([i, i + 1, i + cols + 1, i + cols], 1)


def make_object(name, bufs, mats, scene=None, color=False):
    v, n, uv, w, c, f, mi = [], [], [], [], [], [], []
    k = 0
    for j, b in enumerate(bufs):
        a = b.cat()
        v.append(a[0]); n.append(a[1]); uv.append(a[2]); w.append(a[3]); c.append(a[4]); f.append(a[5] + k)
        mi.append(np.full(len(a[5]), j)); k += len(a[0])
    v, n, uv, w, c, f, mi = map(np.concatenate, (v, n, uv, w, c, f, mi))
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(v)); me.vertices.foreach_set("co", v.astype("f").ravel())
    me.loops.add(f.size); me.loops.foreach_set("vertex_index", f.astype("i").ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(len(f), dtype="i") * 4)
    me.polygons.foreach_set("material_index", mi.astype("i"))
    me.update(calc_edges=True)
    li = f.ravel()
    if color:
        a = me.color_attributes.new("col", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", np.c_[c, np.ones(len(c))].astype("f").ravel())
    else:
        l = me.uv_layers.new(name="UVMap"); l.data.foreach_set("uv", uv[li].astype("f").ravel())
        l = me.uv_layers.new(name="wind")
        # l'export glTF inverte V: qui si salva 1-ao
        l.data.foreach_set("uv", np.c_[w[li, 0], 1 - w[li, 1]].astype("f").ravel())
        me.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
        me.normals_split_custom_set_from_vertices(unit(n).tolist())
    for m in mats:
        me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    (scene or bpy.context.scene).collection.objects.link(o)
    return o


# ---------------------------------------------------------------- atlante foglie
LIGHT = unit([.15, .55, .8])


def ribbon(B, pts, side, hw, col, nu=3, fold=0., vein=0., rib=None):
    """Nastro lungo pts. hw = semi-larghezza, vein = contrasto nervature, rib = colore nervatura centrale."""
    pts = np.asarray(pts, float); n = len(pts)
    side = np.broadcast_to(unit(side), (n, 3)); hw = np.broadcast_to(hw, (n,))
    tan = unit(np.gradient(pts, axis=0)); nr = unit(np.cross(side, tan))
    u = np.linspace(-1, 1, nu)
    P = pts[:, None] + side[:, None] * (u[None, :, None] * hw[:, None, None]) + nr[:, None] * (np.abs(u)[None, :, None] * hw[:, None, None] * fold)
    C = np.broadcast_to(np.asarray(col, float).reshape(-1, 1, 3), (n, nu, 3)).copy()
    if vein:
        s = np.linspace(0, 1, n)[:, None]
        C *= (1 + vein * np.maximum(0, np.cos((s * 9 - np.abs(u)[None] * 1.6) * 2 * np.pi)) ** 6)[..., None]
        C *= (1 - .12 * np.abs(u)[None, :, None])
    if rib is not None:
        C[:, nu // 2] = C[:, nu // 2] * .45 + np.asarray(rib) * .38
    slope = np.stack([unit(nr + side * (fold * -np.sign(x))) for x in u], 1)
    C *= (.72 + .28 * np.abs(slope @ LIGHT))[..., None]
    B.add(P.reshape(-1, 3), grid_faces(n, nu), c=C.reshape(-1, 3))


PROF = {
    "ovate": lambda t: np.sin(np.pi * t ** .72) ** .8 * (1 - .15 * t),
    "round": lambda t: np.where(t < .86, np.sin(np.pi * np.minimum(t / .95, 1) ** .85) ** .62, .55 * (1 - (t - .86) / .14) ** .8 * .8),
    "lance": lambda t: np.sin(np.pi * t ** .62) ** .9,
    "oval": lambda t: np.sin(np.pi * t) ** .55,
}


def leaf(B, rng, base, d, L, W, prof, col, vein=0., rib=None, nv=9, nu=5, bend=.25, fold=.25, tilt=.7, curl=0.):
    d = unit(d); nr = unit(np.array([0, 0, 1.]) + rng.normal(0, tilt, 3)); side = unit(np.cross(d, nr)); nr = np.cross(side, d)
    t = np.linspace(0, 1, nv)[:, None]
    pts = np.asarray(base) + d * L * t - nr * L * bend * t ** 2 + side * L * curl * t ** 2
    hw = np.maximum(PROF[prof](t[:, 0]), 0.02) * W / 2
    c = np.asarray(col) * rng.uniform(.58, .84) * np.array([rng.uniform(.9, 1.15), 1, rng.uniform(.85, 1.1)])
    ribbon(B, pts, side, hw, c, nu, fold, vein, rib)


def curve(p0, d, L, n, rng, wob=.12, pull=(0, 0, 0)):
    """Polilinea che curva dolcemente; ritorna i punti."""
    d = unit(d); pts = [np.asarray(p0, float)]
    for _ in range(n):
        d = unit(d + rng.normal(0, wob, 3) + np.asarray(pull))
        pts.append(pts[-1] + d * L / n)
    return np.array(pts)


def stem(B, pts, r0, r1, col):
    t = unit(np.gradient(pts, axis=0)); s = np.stack([t[:, 1], -t[:, 0], 0 * t[:, 0]], 1)
    ribbon(B, pts, s, np.linspace(r0, r1, len(pts)), col, 3, .6)


def render_tile(B, w, h, pw, ph, depth=.45, fit=True):
    """Rende il rametto (x destra, y alto, z verso la camera) con albedo non illuminata. RGBA sRGB, riga 0 in alto."""
    v, _, _, _, c, _ = B.cat()
    mx = np.abs(v[:, 0]).max(); mt = v[:, 1].max()
    k = min(w * .485 / mx, h * .975 / mt) if fit else 1
    s = np.array([min(k, w * .49 / mx), min(k, h * .985 / mt), 1])
    z = v[:, 2]; z0, z1 = np.percentile(z, [3, 97])
    c = c * (1 - depth + depth * np.clip((z - z0) / max(z1 - z0, 1e-4), 0, 1))[:, None]
    B.c = [c]; B.v = [v * s]
    sc = bpy.data.scenes.get("atlas")
    if not sc:
        sc = bpy.data.scenes.new("atlas")
        cam = bpy.data.objects.new("acam", bpy.data.cameras.new("acam")); sc.collection.objects.link(cam); sc.camera = cam
        cam.data.type = "ORTHO"
        r = sc.render; r.engine = "BLENDER_EEVEE"; r.film_transparent = True; r.filter_size = .8
        sc.eevee.taa_render_samples = 48
        sc.view_settings.view_transform = "Standard"; r.dither_intensity = 0
        r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
        m = bpy.data.materials.new("albedo"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        at = nt.nodes.new("ShaderNodeVertexColor"); at.layer_name = "col"
        em = nt.nodes.new("ShaderNodeEmission"); out = nt.nodes.new("ShaderNodeOutputMaterial")
        nt.links.new(at.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], out.inputs[0])
    assert abs(w / h - pw / ph) < .01
    cam = sc.camera; cam.data.ortho_scale = max(w, h); cam.location = (0, h / 2, 6)
    sc.render.resolution_x, sc.render.resolution_y = pw, ph
    o = make_object("tile", [B], [bpy.data.materials["albedo"]], sc, color=True)
    p = os.path.join(TMP, "tile.png"); sc.render.filepath = p
    bpy.ops.render.render(write_still=True, scene="atlas")
    me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    return read_png(p)


def read_png(p):
    im = bpy.data.images.load(p, check_existing=False); im.alpha_mode = "CHANNEL_PACKED"
    a = np.empty(len(im.pixels), "f"); im.pixels.foreach_get(a)
    a = a.reshape(im.size[1], im.size[0], 4)[::-1].copy(); bpy.data.images.remove(im)
    return a


def dilate(a, boost=1.35):
    """Colore dei bordi esteso nel trasparente (push-pull) contro gli aloni; alpha rinforzata per il MASK."""
    H, W = a.shape[:2]; p2 = lambda n: 2 ** math.ceil(math.log2(n)) - n
    a = np.pad(a, ((0, p2(H)), (0, p2(W)), (0, 0)))
    rgb, al = a[..., :3], a[..., 3:]
    lv = [(rgb * (al > .9), (al > .9).astype("f"))]
    while min(lv[-1][0].shape[:2]) > 1:
        c, w = lv[-1]; h2, w2 = c.shape[0] // 2, c.shape[1] // 2
        q = lambda x: x[:h2 * 2, :w2 * 2].reshape(h2, 2, w2, 2, -1).sum((1, 3))
        c, w = q(c), q(w); m = np.maximum(w, 1e-6)
        lv.append((c / m * (w > 0), (w > 0).astype("f")))
    fill = lv[-1][0]
    for c, w in reversed(lv[:-1]):
        fill = np.repeat(np.repeat(fill, 2, 0), 2, 1)[:c.shape[0], :c.shape[1]]
        fill = np.where(w > 0, c, fill)
    return np.concatenate([fill, np.clip(al * boost, 0, 1)], -1)[:H, :W]


def write_png(a, name):
    """PNG RGBA con filtro Sub/Up per riga (bpy azzererebbe il colore dove alpha=0)."""
    b = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); h, w = b.shape[:2]
    x = b.reshape(h, -1).astype(np.int16)
    sub = x.copy(); sub[:, 4:] -= x[:, :-4]
    upf = x.copy(); upf[1:] -= x[:-1]
    cost = lambda q: np.abs(((q + 128) & 255) - 128).sum(1)
    k = cost(upf) < cost(sub)
    rows = np.where(k[:, None], upf, sub) & 255
    raw = np.c_[np.where(k, 2, 1), rows].astype(np.uint8).tobytes()
    ch = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    p = os.path.join(TMP, name + ".png")
    with open(p, "wb") as fp:
        fp.write(b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw, 9)) + ch(b"IEND", b""))
    return p


def foliage_material(name, png, rough=.9):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(png); t.image.name = name; t.extension = 'EXTEND'
    r = nt.nodes.new("ShaderNodeMath"); r.operation = "ROUND"  # l'export lo riconosce come alphaMode MASK 0.5
    nt.links.new(t.outputs[0], bs.inputs["Base Color"]); nt.links.new(t.outputs[1], r.inputs[0]); nt.links.new(r.outputs[0], bs.inputs["Alpha"])
    bs.inputs["Roughness"].default_value = rough
    m.use_backface_culling = False
    return m


def bark_material(folder, variant, tint):
    m = bpy.data.materials.new(f"tex_{folder}__{variant}"); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value = (*tint, 1); bs.inputs["Roughness"].default_value = .9
    p = f"{ROOT}/assets-src/textures/{folder}/diff.jpg"
    if os.path.exists(p):  # solo anteprima/impostori, scollegata prima dell'export
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(p, check_existing=True)
        mx = nt.nodes.new("ShaderNodeVectorMath"); mx.operation = "MULTIPLY"; mx.inputs[1].default_value = BOOST.get(variant, (1, 1, 1))
        nt.links.new(t.outputs[0], mx.inputs[0]); nt.links.new(mx.outputs[0], bs.inputs["Base Color"])
    return m


def export(objs, name, test=False):
    for m in bpy.data.materials:
        if m.name.startswith("tex_"):
            for l in list(m.node_tree.links):
                if l.to_socket.name == "Base Color": m.node_tree.links.remove(l)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    out = os.path.join(os.environ.get("VEG_TEST_DIR", TMP), name + "_test.glb") if test else f"{ROOT}/public/models/{name}.glb"; tmp = os.path.join(TMP, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=tmp, export_format="GLB", use_selection=True, export_apply=False,
                              export_animations=False, export_vertex_color="NONE", export_yup=True)
    import shutil; shutil.copy(tmp, out + ".tmp"); os.replace(out + ".tmp", out)
    subprocess.run(['node', os.path.join(ROOT, 'tools/models.mjs'), out])   # meshopt + WebP, see tools/models.mjs
    for o in objs:
        d = o.dimensions
        print(f"ASSET {o.name:18s} tris {2*len(o.data.polygons):6d}  {d.x:.2f}x{d.y:.2f}x{d.z:.2f} m  {[m.name for m in o.data.materials]}")
    print("FILE", out, round(os.path.getsize(out) / 1e6, 2), "MB")


# ---------------------------------------------------------------- rametti
def twig(B, rng, H, nlat, lean, spacing, put, wood, r=.005, start=.12):
    """Rametto con laterali alterni; put(base, dir, z, tip) disegna una foglia."""
    axes = [curve((0, 0, 0), (rng.normal(0, .15), 1, 0), H * .62, 8, rng, .1)]
    for i in range(nlat):
        t = start + (i + .5) / nlat * (.9 - start); k = t * 8; j = int(k)
        p = axes[0][j] * (1 - k + j) + axes[0][min(j + 1, 8)] * (k - j)
        s = 1 if i % 2 else -1
        axes.append(curve(p, (s * lean * rng.uniform(.8, 1.3), 1 * rng.uniform(.5, 1), rng.uniform(-.6, .8)), H * .5 * (1 - .45 * t), 6, rng, .1))
    for a, ax in enumerate(axes):
        stem(B, ax, r * (1 if a == 0 else .6), r * .35, wood)
        L = np.linalg.norm(np.diff(ax, axis=0), axis=1).sum(); n = max(3, int(L / spacing)); s = 1
        for i in range(n + 1):
            t = (.25 if a == 0 else .15) + (i / n) * (.85 if a else .75); t = min(t, 1); k = t * (len(ax) - 1); j = min(int(k), len(ax) - 2)
            p = ax[j] + (ax[j + 1] - ax[j]) * (k - j); td = unit(ax[j + 1] - ax[j]); s = -s
            put(p, unit(td * (.55 + .9 * (i == n)) + np.array([td[1], -td[0], 0]) * s * (i < n) + [0, 0, rng.normal(.1, .5)]), i == n)


def ball(B, c, r, col):
    t = np.linspace(-1, 1, 9); ribbon(B, np.asarray(c) + np.outer(t * r, [0, 1, 0]), [1, 0, 0], np.sqrt(1 - t ** 2 * .98) * r, np.asarray(col)[None] * (1 + .35 * t[:, None]), 9, 0)


def flower(B, rng, c, r, col, n=26, petal=.75, prof="round"):
    """Fiore pieno: petali a raggiera, quelli centrali piu' chiari e corti."""
    for q in range(n):
        f = q / n; a = q * 2.4; e = np.array([math.cos(a), math.sin(a), .2 + 1.6 * f]); L = r * (1 - .55 * f)
        leaf(B, rng, np.asarray(c) + [0, 0, r * .5 * f], e, L, L * petal, prof, np.asarray(col) * (1 + .5 * f), nv=5, nu=3, bend=.2, fold=.15, tilt=.1)


def tw_bohar(B, rng, i=0):
    g = lin((72, 112, 38)); y = lin((128, 150, 66)); rb = lin((160, 172, 100))
    def put(p, d, tip):
        c = y if tip and rng.random() < .5 else g; q = p + d * .035
        stem(B, np.array([p, p + d * .018, q]), .002, .0015, rb)
        leaf(B, rng, q, d, rng.uniform(.12, .19), rng.uniform(.075, .11), "ovate", c, .28, rb, 25, 11, .2, .22, .5)
    twig(B, rng, .8, 5, .95, .042, put, lin((120, 108, 88)), .008)


def pinnate(B, rng, p, d, L, n, put, pull, wood):
    ax = curve(p, d, L, 7, rng, .05, pull)
    stem(B, ax, .0016, .0008, wood)
    for i in range(n):
        t = .2 + .75 * i / (n - 1); k = t * 7; j = min(int(k), 6); q = ax[j] + (ax[j + 1] - ax[j]) * (k - j); td = unit(ax[j + 1] - ax[j])
        nn = np.array([td[1], -td[0], 0]); put(q, td, nn, t, i)


def tw_neem(B, rng, i=0):
    g = lin((84, 124, 44)); y = lin((136, 164, 66)); rb = lin((138, 160, 74))
    def put(p, d, tip):
        c = y if tip and rng.random() < .6 else g
        def lf(q, td, nn, t, i):
            for s in (-1, 1):
                leaf(B, rng, q, unit(td * .75 + nn * s + [0, 0, rng.normal(0, .15)]), .072 * (1 - .35 * abs(t - .5)), .021, "lance", c, .1, rb, 7, 5, .2, .2, .35, curl=.16 * s)
        pinnate(B, rng, p, d, rng.uniform(.24, .32), 8, lf, (0, -.07, 0), rb)
    twig(B, rng, .8, 3, .9, .085, put, lin((112, 96, 74)), .006)


def tw_tahli(B, rng, i=0):
    g = lin((106, 146, 54)); y = lin((152, 178, 80)); rb = lin((158, 178, 96))
    def put(p, d, tip):
        c = y if tip and rng.random() < .6 else g
        def lf(q, td, nn, t, i):
            s = (-1) ** i; e = i == 4
            leaf(B, rng, q, unit(td * (.45 + 2 * e) + nn * s * (not e) + [0, 0, rng.normal(0, .25)]), .052 * rng.uniform(.85, 1.15), .041, "round", c, .16, rb, 13, 7, .15, .12, .5)
        pinnate(B, rng, p, d, rng.uniform(.13, .18), 5, lf, (0, -.05, 0), rb)
    twig(B, rng, .7, 5, .9, .052, put, lin((120, 100, 74)), .005)


def tw_safeda(B, rng, i=0):
    g = lin((120, 150, 88)); y = lin((158, 166, 104)); rb = lin((170, 168, 112)); red = lin((146, 92, 60))
    def put(p, d, tip):
        d = unit(d * np.array([1, .35, 1]) + [0, -.75, 0])
        leaf(B, rng, p, d, rng.uniform(.13, .22), rng.uniform(.018, .028), "lance", y if rng.random() < .2 else g, .05, rb, 11, 5, .1, .15, .8, curl=rng.uniform(-.3, .3))
    # i rametti pendono: la base della carta e' in alto, poi l'immagine viene capovolta
    ax = [curve((0, .97, 0), (rng.normal(0, .25), -1, 0), .75, 8, rng, .1)]
    for i in range(9):
        q = ax[0][min(i, 7)]; s = 1 if i % 2 else -1
        ax.append(curve(q, (s * rng.uniform(.6, 1.2), -.2, rng.uniform(-.6, .6)), rng.uniform(.25, .42), 6, rng, .08, (0, -.22, 0)))
    for a in ax:
        stem(B, a, .003, .001, red)
        for i in range(1, len(a)):
            for _ in range(3): put(a[i] + (a[i - 1] - a[i]) * rng.random(), unit(np.array([rng.normal(0, 1), rng.normal(0, .5), rng.normal(0, .7)])), False)


def tw_kikkar(B, rng, i=0):
    g = lin((110, 140, 68)); wood = lin((116, 92, 66)); pf = lin((246, 200, 30)); wh = lin((224, 216, 196))
    def put(p, d, tip):
        def pinna(q, td, nn, t, i):
            for s in (-1, 1):
                a = curve(q, unit(td * .6 + nn * s), .034, 3, rng, .04); c = g * rng.uniform(.6, .85)
                # la fila di foglioline: nastro dentellato (larghezza alternata), le foglioline vere sono < 1 px
                m = 16; tt = np.linspace(0, 3, m); pp = np.stack([np.interp(tt, range(4), a[:, x]) for x in range(3)], 1)
                ta = unit(a[-1] - a[0]); ribbon(B, pp, [ta[1], -ta[0], 0], np.where(np.arange(m) % 2, .0042, .0011), c, 3, .2)
        pinnate(B, rng, p, d, rng.uniform(.06, .09), 6, pinna, (0, 0, 0), g)
        if rng.random() < .4:
            for s in (-1, 1): stem(B, np.array([p, p + unit([s * .8, .6, .3]) * .018, p + unit([s * .8, .6, .3]) * .036]), .0011, .0003, wh)
        if rng.random() < .3: puff(p + unit(d + [0, .4, .6]) * .03)
    def puff(c):
        a = np.linspace(0, 2 * np.pi, 13); r = rng.uniform(.0085, .012)
        for q in range(26):  # stami: raggiera di nastri
            e = unit(rng.normal(0, 1, 3)); stem(B, np.array([c, c + e * r * .6, c + e * r]), .0022, .0022, pf * rng.uniform(.8, 1.1))
    twig(B, rng, .5, 5, .95, .034, put, wood, .004)


def tw_berry(B, rng, i=0):
    g = lin((92, 122, 52)); y = lin((140, 158, 80)); rb = lin((150, 166, 96)); red = [lin((176, 62, 26)), lin((206, 132, 34)), lin((150, 158, 60))]
    def put(p, d, tip):
        leaf(B, rng, p + d * .006, d, rng.uniform(.04, .06), rng.uniform(.028, .038), "oval", y if tip else g, .15, rb, 13, 7, .15, .2, .5)
        if rng.random() < .22:
            ball(B, p + np.array([rng.normal(0, .008), -.022, .03]), rng.uniform(.009, .012), red[rng.integers(3)])
    twig(B, rng, .5, 6, 1., .021, put, lin((122, 104, 84)), .0045)


def simple_twig(B, rng, H, nlat, sp, L, W, prof, g, y, extra=None, vein=.12, rib=(150, 176, 96)):
    g, y, rb = lin(g), lin(y), lin(rib)
    def put(p, d, tip):
        if extra and extra(p, d, tip): return
        leaf(B, rng, p + d * L * .08, d, L * rng.uniform(.75, 1.15), W * rng.uniform(.85, 1.1), prof, y if tip or rng.random() < .12 else g, vein, rb, 13, 7, .2, .25, .5)
    twig(B, rng, H, nlat, .95, sp, put, lin((112, 104, 70)), .004)


def tw_kinnow(B, rng, i=0):
    simple_twig(B, rng, .4, 6, .017, .078, .038, "lance", (84, 140, 44), (146, 184, 66))
    for _ in range((0, 2, 0, 1)[i]): ball(B, (rng.uniform(-.13, .13), rng.uniform(.12, .32), .09), rng.uniform(.027, .033), lin((250, 128, 14)))


def tw_amrood(B, rng, i=0):
    simple_twig(B, rng, .5, 5, .026, .11, .054, "oval", (116, 158, 66), (164, 192, 90), vein=.25)
    for _ in range(2): ball(B, (rng.uniform(-.15, .15), rng.uniform(.15, .38), .09), .026, lin((190, 206, 92)))


def tw_shrub(B, rng, i=0):
    def ex(p, d, tip):
        if rng.random() < .06:
            for _ in range(7): flower(B, rng, p + [rng.normal(0, .008), rng.normal(0, .008), .05], .007, lin([(240, 120, 60), (236, 90, 140), (250, 200, 60)][i % 3]), 5)
            return True
    simple_twig(B, rng, .32, 6, .015, .05, .03, "ovate", (110, 160, 54), (166, 196, 80), ex, .2)


def tw_hedge(B, rng, i=0):
    simple_twig(B, rng, .24, 8, .0085, .031, .016, "oval", (100, 156, 50), (164, 204, 78), vein=0)


def tw_boug(B, rng, i=0):
    m = [lin((214, 24, 124)), lin((232, 48, 150)), lin((186, 16, 110))]
    def ex(p, d, tip):
        if rng.random() < (.52 if p[1] > .1 else .12):
            c = m[rng.integers(3)] * 1.25; a0 = rng.uniform(0, 2)
            for q in range(3): leaf(B, rng, p + [0, 0, .03], unit([math.cos(a0 + q * 2.1), math.sin(a0 + q * 2.1), .5]), .031, .027, "ovate", c, .12, c * 1.1, 7, 5, .15, .3, .35)
            leaf(B, rng, p + [0, 0, .045], (0, .3, 1), .006, .005, "round", lin((250, 244, 214)) * 1.4, nv=4, nu=3)
            return True
    simple_twig(B, rng, .4, 7, .017, .05, .031, "ovate", (96, 146, 52), (150, 182, 76), ex)


def tw_bel(B, rng, i=0):
    g = lin((106, 158, 58)); rb = lin((176, 200, 118))
    def big(p, d, R, z=0):
        """Foglia palmata di zucca: disco lobato con nervature radiali."""
        a = np.linspace(-math.pi, math.pi, 73); lob = R * (.80 + .10 * np.cos(5 * a) + .05 * np.cos(15 * a)) * (1 - .55 * np.exp(-((np.abs(a) - math.pi) / .3) ** 2)); q = np.linspace(0, 1, 9); t = unit(np.array(d, float)); nn = np.array([t[1], -t[0], 0])
        c0 = np.asarray(p) + t * R * .55; P = c0 + (q[:, None, None] * lob[None, :, None]) * (t * np.cos(a)[None, :, None] + nn * np.sin(a)[None, :, None]); P[..., 2] += z - .25 * R * q[:, None] ** 2
        ve = np.exp(-(np.abs(((a / (2 * math.pi / 5) + .5) % 1) - .5) / .035) ** 2)[None] * (1 - q[:, None] * .6); C = (g * rng.uniform(.6, .85) * (.9 + .1 * np.cos(q * 25))[:, None, None]) * (1 - .55 * ve[..., None]) + rb * .4 * ve[..., None]
        C = C * (1 + .18 * np.sin(a + 1))[None, :, None]; B.add(P.reshape(-1, 3), grid_faces(9, 73), c=C.reshape(-1, 3)); stem(B, np.array([np.asarray(p), np.asarray(p) + t * R * .3, c0]), .0022, .0016, rb)
    if i == 3:  # lauki
        t = np.linspace(0, 1, 24); hw = .012 + .034 * np.sin(np.pi * np.clip(t, 0, 1) ** 1.9 * .97) ** .6 * (t > .02); ribbon(B, np.c_[.01 * np.sin(t * 3), .04 + t * .27, .02 + 0 * t], [1, 0, 0], hw, lin((172, 204, 112)) * (1.05 - .2 * t[:, None]), 9, 0); stem(B, np.array([[0, 0, 0], [0, .03, 0], [0, .05, .02]]), .004, .004, rb); return
    stem(B, curve((0, 0, -.02), (.1, 1, 0), .3, 8, rng, .1), .0028, .0016, rb)
    big((0, .085, 0), (.15, 1, 0), .142); big((-.02, .2, -.04), (-1, .7, 0), .075); big((.03, .2, -.04), (1, .8, 0), .075)
    if i == 2:
        for x in (-.07, .08): flower(B, rng, (x, .24, .06), .034, lin((250, 214, 40)) * 1.3, 6, .8)
    a = curve((0, .12, .01), (-.6, 1, 0), .16, 14, rng, .25, (.08, 0, 0)); stem(B, a, .0012, .0008, rb)


def tw_tulsi(B, rng, i=0):
    def ex(p, d, tip):
        if tip:
            for q in range(9): leaf(B, rng, p + [rng.normal(0, .002), q * .0055, 0], (rng.choice([-1, 1]), .5, .3), .008, .006, "oval", lin((150, 96, 150)) * 1.4, nv=4, nu=3)
            stem(B, np.array([p, p + [0, .025, 0], p + [0, .05, 0]]), .0012, .0008, lin((120, 80, 100)))
    simple_twig(B, rng, .24, 5, .014, .036, .021, "ovate", (100, 150, 58), (150, 184, 82), ex, .25)


def tw_pot(B, rng, i=0):
    simple_twig(B, rng, .22, 5, .014, .04, .022, "ovate", (84, 142, 52), (136, 176, 70))
    for _ in range(4): flower(B, rng, (rng.uniform(-.075, .075), rng.uniform(.13, .23), .07), rng.uniform(.02, .026), lin([(252, 128, 8), (252, 190, 16), (226, 34, 40), (252, 128, 8)][i]) * 1.25, 30, .8)


# nome: (funzione, lato tile in m)
TWIGS = {"bohar": (tw_bohar, .8), "neem": (tw_neem, .8), "tahli": (tw_tahli, .7), "safeda": (tw_safeda, 1.), "kikkar": (tw_kikkar, .5), "berry_bush": (tw_berry, .5), "kinnow": (tw_kinnow, .4), "amrood": (tw_amrood, .5), "shrub": (tw_shrub, .32),
         "hedge": (tw_hedge, .24), "bougainvillea": (tw_boug, .4), "bel": (tw_bel, .34), "tulsi_pot": (tw_tulsi, .26), "flower_pot": (tw_pot, .26)}


def leaf_atlas(sp, px=1024):
    fn, side = TWIGS[sp]; rng = np.random.default_rng(zlib.crc32(sp.encode())); q = px // 2; a = np.zeros((px, px, 4), "f")
    for i in range(4):
        B = Buf(); fn(B, rng, i); t = render_tile(B, side, side, q, q)
        if sp == "safeda": t = t[::-1]
        t[:2] = t[-2:] = 0; t[:, :2] = t[:, -2:] = 0
        a[(i // 2) * q:(i // 2 + 1) * q, (i % 2) * q:(i % 2 + 1) * q] = t
    print("ATLAS", sp, "copertura", round(float((a[..., 3] > .5).mean()), 2))
    return foliage_material("leaves_" + sp, write_png(dilate(a), "leaves_" + sp))


# ---------------------------------------------------------------- scheletro
def lv(seg, sides, curv, up, kids=0, t0=.3, ang=(60, 40), len=1., dw=.2, tip=.25, vary=.25):
    return dict(seg=seg, sides=sides, curv=curv, up=up, kids=kids, t0=t0, ang=ang, len=len, dw=dw, tip=tip, vary=vary)


# env: centro e semiassi dell'inviluppo della chioma; leaves: quad LOD0; card: lato carta in m
SPECIES = {
    "bohar": dict(seed=11, H=3.4, r=.78, env=((0, 0, 5.0), (8.7, 8.7, 7.2)), zmin=2.7, flare=(.45, .5), flute=.13, bark=("bark_willow", (1, 1, 1)),
        lv=[lv(9, 28, .05, .05, 12, .5, (80, 22), 12., .03, .5), lv(10, 8, .10, .02, 9, .22, (58, 40), 5., .2, .16), lv(4, 4, .14, .05, 6, .2, (52, 35), 2.3, .25, .2), lv(2, 3, .15, .04, len=1., dw=.2)],
        leaves=6050, card=1.05, droop=.12),
    "neem": dict(seed=4, H=4.9, r=.25, env=((0, 0, 5.0), (3.8, 3.8, 3.5)), zmin=2.2, flare=(.7, .35), flute=.05, bark=("bark_brown_02", (.62, .56, .5)),
        lv=[lv(9, 11, .07, .06, 9, .4, (62, 24), 5., .08, .3), lv(7, 6, .11, .06, 7, .22, (55, 35), 2.3, .25, .18), lv(3, 4, .15, .02, 5, .2, (55, 40), 1.1, .25, .2), lv(1, 3, .15, -.05, len=.6, dw=.15)],
        leaves=3400, card=.74, droop=.3),
    "tahli": dict(seed=23, H=7.4, r=.23, env=((.2, 0, 6.3), (3.2, 3.2, 4.3)), zmin=2.8, flare=(.6, .35), flute=.05, bark=("bark_brown_02", (.72, .68, .62)),
        lv=[lv(12, 11, .11, .05, 11, .32, (58, 24), 3.9, .12, .2), lv(7, 5, .16, .07, 7, .25, (55, 35), 1.9, .25, .18), lv(3, 4, .2, .02, 4, .25, (55, 40), .95, .25, .2), lv(1, 3, .2, -.08, len=.55, dw=.15)],
        leaves=3000, card=.62, droop=.25),
    "safeda": dict(seed=7, H=15.8, r=.19, env=((0, 0, 10.8), (2.05, 2.05, 6.0)), zmin=5.6, flare=(.4, .3), flute=.02, bark=("eucalyptus_bark", (1, 1, 1)),
        lv=[lv(18, 10, .03, .05, 21, .38, (46, 30), 3.4, .35, .1), lv(6, 4, .09, .07, 5, .4, (46, 32), 1.4, .3, .15), lv(3, 3, .12, -.05, 3, .4, (50, 40), .75, .2, .2), lv(1, 3, .15, -.25, len=.4, dw=.1)],
        leaves=2300, card=.8, droop=1.5),
    "kikkar": dict(seed=36, H=2.7, r=.16, env=((0, 0, 4.35), (3.5, 3.5, 1.25)), zmin=3.0, flare=(.5, .25), flute=.06, bark=("bark_brown_02", (.36, .32, .29)),
        lv=[lv(8, 10, .10, .03, 8, .5, (56, 34), 5., .1, .5), lv(8, 5, .13, 0., 9, .3, (50, 35), 2.4, .25, .18), lv(4, 4, .2, .03, 6, .2, (50, 38), 1.0, .25, .2), lv(1, 3, .2, .03, len=.5, dw=.15)],
        leaves=3000, card=.44, droop=.0),
    "berry_bush": dict(seed=5, H=.35, r=.035, env=((0, 0, .62), (.85, .85, .75)), zmin=.08, flare=(.3, .05), flute=0, bark=("bark_brown_02", (.6, .52, .45)),
        lv=[lv(2, 5, .1, .1, 9, .15, (70, 20), 1.2, .15, .6), lv(5, 3, .15, -.03, 5, .25, (50, 35), .6, .35, .25), lv(2, 3, .15, 0, len=.3, dw=.3)],
        leaves=430, card=.42, droop=.05),
    "kinnow": dict(seed=8, H=1.5, r=.075, env=((0, 0, 1.72), (1.35, 1.35, 1.28)), zmin=.55, flare=(.4, .12), flute=.03, bark=("bark_brown_02", (.6, .55, .48)),
        lv=[lv(6, 8, .06, .05, 9, .35, (68, 22), 2., .12, .4), lv(4, 4, .12, .04, 7, .25, (55, 35), .95, .3, .2), lv(2, 3, .15, 0, len=.45, dw=.25)],
        leaves=1950, card=.36, droop=.15),
    "amrood": dict(seed=14, H=2.3, r=.095, env=((0, 0, 2.35), (1.65, 1.65, 1.5)), zmin=1., flare=(.4, .15), flute=.05, bark=("eucalyptus_bark", (1, 1, 1)),
        lv=[lv(7, 8, .12, .05, 8, .3, (58, 24), 2.4, .15, .35), lv(5, 4, .16, .05, 7, .25, (55, 35), 1.2, .3, .2), lv(2, 3, .2, 0, len=.55, dw=.25)],
        leaves=1650, card=.46, droop=.2),
    "shrub": dict(seed=17, H=.3, r=.03, env=((0, 0, .38), (.6, .6, .5)), zmin=.04, flare=(.3, .05), flute=0, bark=("bark_brown_02", (.6, .52, .45)),
        lv=[lv(2, 5, .1, .1, 10, .1, (72, 14), 1., .15, .6), lv(4, 3, .15, .03, 5, .25, (50, 35), .5, .35, .25), lv(1, 3, .15, 0, len=.25, dw=.3)],
        leaves=620, card=.27, droop=.0),
}
ONE_LOD = ("berry_bush", "amrood", "shrub")
# moltiplicatore del colore corteccia consigliato al gioco (glTF non ammette tinte > 1)
BOOST = {"safeda": (4.6, 4.7, 5.2), "bohar": (2.6, 2.7, 2.8), "neem": (.95, .85, .8), "tahli": (1.1, 1., .95), "kikkar": (.5, .45, .42), "kinnow": (.9, .85, .75), "amrood": (3.4, 2.9, 2.4), "bougainvillea": (.9, .8, .7), "hedge": (.8, .7, .6)}


def rot(d, ang, az):
    a = unit(np.cross(d, UP if abs(d[2]) < .95 else [1., 0, 0])); b = np.cross(d, a)
    return unit(d * math.cos(ang) + (a * math.cos(az) + b * math.sin(az)) * math.sin(ang))


def env_dist(S, p, d):
    c, R = map(np.array, S["env"]); o = (p - c) / R; e = d / R
    A, B, C = e @ e, o @ e, o @ o - 1; D = B * B - A * C
    if D <= 0: return 0
    lump = 1 + .13 * math.sin(3.1 * d[0] * 2 + S["seed"]) * math.cos(2.7 * d[1] * 2 + 1.3) + .06 * math.sin(9 * d[0] + 7 * d[2])
    L = (-B + math.sqrt(D)) / A * lump
    if d[2] < 0: L = min(L, (p[2] - S["zmin"]) / -d[2])
    return L


def skeleton(S):
    rng = np.random.default_rng(S["seed"]); out = []; c0 = np.array(S["env"][0])
    def rec(p, d, L, r0, k, w0, cc):
        P = S["lv"][k]; n = P["seg"]; pts = [p]
        for i in range(n):
            d = unit(d + rng.normal(0, P["curv"], 3) + UP * P["up"]); pts.append(pts[-1] + d * L / n)
        pts = np.array(pts); t = np.linspace(0, 1, n + 1)
        r = r0 * (P["tip"] + (1 - P["tip"]) * (1 - t) ** .85); w = np.minimum(w0 + P["dw"] * t, .95)
        if k == 1 or (k == 2 and len(S["lv"]) == 4): cc = pts[int(n * .65)]
        out.append(dict(p=pts, r=r, w=w, k=k, cc=cc))
        az = rng.uniform(0, 6.28); K = P["kids"]
        for i in range(K):
            u = P["t0"] + (1 - P["t0"]) * (i + rng.uniform(.2, .8)) / K; j = min(int(u * n), n - 1); q = u * n - j
            b = pts[j] + (pts[j + 1] - pts[j]) * q; az += 2.4 + rng.normal(0, .35)
            s = (u - P["t0"]) / (1 - P["t0"]); a = math.radians(P["ang"][0] + (P["ang"][1] - P["ang"][0]) * s + rng.normal(0, 7))
            cd = rot(unit(pts[j + 1] - pts[j]), a, az); D = env_dist(S, b, cd)
            cl = min(P["len"] * rng.uniform(1 - P["vary"], 1 + P["vary"]) * (1 - .35 * s * (k > 0)), D * rng.uniform(.82, 1.04))
            if cl < .12 * P["len"]: continue
            rr = r[j] + (r[j + 1] - r[j]) * q
            rec(b, cd, cl, min(rr * .72, .035 * cl + .012 * (cl > 1)) if k else min(rr * .62, .04 * cl + .02), k + 1, w[j], cc)
    rec(np.zeros(3) - UP * .15, unit([.03, .02, 1]), S["H"] + .15, S["r"], 0, 0., c0)
    return out


def tube(B, pts, r, sides, w, ao, flute=0., flare=None, seed=0):
    n = len(pts); T = unit(np.gradient(pts, axis=0)); a = unit(np.cross(T[0], [0, 1., 0] if abs(T[0][1]) < .9 else [1., 0, 0])); A = []
    for t in T:  # trasporto parallelo
        a = unit(a - t * (a @ t)); A.append(a)
    A = np.array(A); Bn = np.cross(T, A); th = np.linspace(0, 2 * np.pi, sides + 1)
    R = np.repeat(r[:, None], sides + 1, 1)
    if flute or flare:
        h = np.maximum(pts[:, 2:3], 0); f = np.exp(-h / flare[1]) if flare else 0 * h
        lob = .5 * np.cos(5 * th + seed) + .3 * np.cos(8 * th + 2 * seed + .5 * h) + .2 * np.cos(3 * th + 1.7)
        R = R * (1 + flare[0] * f * (1 + .7 * lob) + flute * lob * (1 - .5 * np.linspace(0, 1, n))[:, None])
    P = pts[:, None] + R[..., None] * (A[:, None] * np.cos(th)[None, :, None] + Bn[:, None] * np.sin(th)[None, :, None])
    du = np.roll(P[:, :-1], -1, 1) - np.roll(P[:, :-1], 1, 1); du = np.concatenate([du, du[:, :1]], 1); dv = np.gradient(P, axis=0)
    N = unit(np.cross(du, dv))
    circ = 2 * np.pi * r[0]; q = np.linspace(0, 1, sides + 1)
    # tronchi: giro intero in metri interi; rami: U specchiata, cosi' non c'e' cucitura
    if circ > .75: U = max(1, round(circ)); u = q * U
    else: U = circ; u = np.minimum(q, 1 - q) * circ
    ds = np.r_[0, np.linalg.norm(np.diff(pts, axis=0), axis=1)]; V = np.cumsum(ds * np.clip(U / (2 * np.pi * np.maximum(r, 1e-4)), 1, 2.2))
    uv = np.stack(np.broadcast_arrays(u[None], V[:, None]), -1); W = np.stack(np.broadcast_arrays(w[:, None], np.asarray(ao)[..., None] * np.ones((n, sides + 1))), -1)
    B.add(P.reshape(-1, 3), grid_faces(n, sides + 1), N.reshape(-1, 3), uv.reshape(-1, 2), W.reshape(-1, 2))


def crown_ao(S, p):
    c, R = map(np.array, S["env"]); e = np.linalg.norm((p - c) / R, axis=-1)
    under = np.clip((p[..., 2] - c[2]) / R[2], -1, 1) * .12  # un po' piu' scuro sotto
    return np.clip(.42 + .58 * np.clip(e, 0, 1) ** 1.6 + under, .4, 1)


def resample(b, n):
    m = len(b["p"]) - 1; t = np.linspace(0, m, n + 1); f = lambda y: np.interp(t, range(m + 1), y)
    return np.stack([f(b["p"][:, i]) for i in range(3)], 1), f(b["r"]), f(b["w"])


def bohar_roots(S, sk):
    """Radici aeree: pilastri fino a terra, ciuffi sospesi e radici fuse col tronco."""
    rng = np.random.default_rng(3); limbs = [b for b in sk if b["k"] == 1]; out = []
    for i in range(11):  # fuse al tronco
        a = i / 11 * 2 * np.pi + rng.normal(0, .15); h = np.linspace(rng.uniform(2.4, 3.6), -.1, 8); rr = (.8 + .12 * rng.random()) * np.array([.35, .8, 1, 1, 1, 1, 1, 1]) + .55 * np.exp(-np.maximum(h, 0) / .35)
        aa = a + np.cumsum(rng.normal(0, .035, 8)); r = np.linspace(.07, .17, 8) * rng.uniform(.6, 1.2)
        out.append(dict(p=np.stack([rr * np.cos(aa), rr * np.sin(aa), h], 1), r=r, w=np.zeros(8), k="pil"))
    for i in range(13):  # pilastri
        b = limbs[i % len(limbs)]; j = rng.integers(3, 8); p = b["p"][j]; z = p[2]; r = rng.uniform(.025, .11)
        h = np.linspace(z, -.1, 7); q = np.cumsum(rng.normal(0, .045, (7, 2)), 0); q -= q[0]
        out.append(dict(p=np.c_[p[0] + q[:, 0], p[1] + q[:, 1], h], r=r * (1 + 1.2 * np.exp(-np.maximum(h, 0) / .25)) * np.linspace(.75, 1, 7), w=.25 * np.sin(np.linspace(0, np.pi, 7)), k="pil"))
    for i in range(80):  # sospese, a ciuffi
        b = limbs[rng.integers(len(limbs))]; j = rng.integers(1, 9); p = b["p"][j] + (b["p"][j + 1] - b["p"][j]) * rng.random(); L = min(rng.uniform(.6, 2.6), p[2] - 1.9)
        if L < .3: continue
        q = np.cumsum(rng.normal(0, .035, (4, 2)), 0); q -= q[0]; t = np.linspace(0, 1, 4)
        out.append(dict(p=np.c_[p[0] + q[:, 0], p[1] + q[:, 1], p[2] - t * L], r=.018 * rng.uniform(.5, 1.3) * (1 - .6 * t), w=.2 + .6 * t, k="str"))
    return out


def leaf_cards(B, S, sk, n, scale, rng, droop):
    c, R = map(np.array, S["env"]); last = len(S["lv"]) - 1; an = []
    for b in sk:
        if b["k"] not in (last, last - 1): continue
        m = 5 if b["k"] == last else 4; lo = .3 if b["k"] == last else .55
        for t in np.linspace(lo, 1, m):
            k = t * (len(b["p"]) - 1); j = min(int(k), len(b["p"]) - 2); q = k - j
            an.append((*(b["p"][j] + (b["p"][j + 1] - b["p"][j]) * q), *unit(b["p"][j + 1] - b["p"][j]), *b["cc"], b["w"][j]))
    an = np.array(an); print("  ancore", len(an), "->", n)
    an = an[rng.choice(len(an), n, replace=len(an) < n)]; p, d, cc, w = an[:, :3], an[:, 3:6], an[:, 6:9], an[:, 9]
    o = unit((p - c) / R ** 2); s = (S["card"] * scale * rng.uniform(.75, 1.2, n))[:, None]
    d = unit(d * .7 + o * .55 + rng.normal(0, .35, (n, 3)) - UP * droop); fn = unit(o + UP * .5 + rng.normal(0, .75, (n, 3)))
    p = p + rng.normal(0, .12, (n, 3)) * s - d * s * (.1 if scale == 1 else .3)
    quads(B, rng, p, d, fn, s, w, lambda V: unit(.6 * unit((V - c) / R) + .55 * unit(V - cc[:, None]) + .42 * UP), lambda V: crown_ao(S, V))


def quads(B, rng, p, d, fn, s, w, nfn, aofn, tile=None, clip=None):
    """Carte foglia dall'atlante 2x2: base in p, direzione d, faccia verso fn, lato s (n,1)."""
    n = len(p); side = unit(np.cross(d, fn)); tile = rng.integers(0, 4, n) if tile is None else tile; flip = rng.random(n) < .5
    V = np.stack([p - side * s / 2, p + side * s / 2, p + side * s / 2 + d * s, p - side * s / 2 + d * s], 1)
    if clip: V = clip(V)
    u0 = np.where(flip[:, None], [1, 0, 0, 1], [0, 1, 1, 0]); v0 = np.array([0, 0, 1, 1])
    uv = np.stack([(tile[:, None] % 2 + u0) / 2, 1 - (tile[:, None] // 2 + 1 - v0) / 2], -1)
    W = np.stack([np.stack([w, w, np.minimum(w + .5, 1), np.minimum(w + .5, 1)], 1), aofn(V)], -1)
    B.add(V.reshape(-1, 3), np.arange(4 * n).reshape(n, 4), nfn(V).reshape(-1, 3), uv.reshape(-1, 2), W.reshape(-1, 2))


def build(sp, mats, lod):
    S = SPECIES[sp]; sk = skeleton(S); last = len(S["lv"]) - 1; bark, lf = Buf(), Buf()
    roots = bohar_roots(S, sk) if sp == "bohar" else []
    for b in sk + roots:
        k = b["k"]; special = isinstance(k, str)
        sd = (7 if k == "pil" else 3) if special else S["lv"][k]["sides"]; seg = len(b["p"]) - 1
        if lod:
            if k in (last, "str") or (k == last - 1 and len(b["p"]) and b["r"][0] < (.022 if sp == "bohar" else .014)): continue
            sd = max(3, round(sd * .5)); seg = max(1, round(seg * .45)) if k else 6
        p, r, w = resample(b, seg); ao = crown_ao(S, p) if not special else np.full(len(p), .7)
        if k == 0:
            ao = np.where(p[:, 2] < S["zmin"], 1, ao); t = np.linspace(0, 1, len(p)) ** 1.7  # piu' anelli alla base
            q = t * (len(p) - 1); p = np.stack([np.interp(q, range(len(p)), p[:, i]) for i in range(3)], 1); r, w, ao = (np.interp(q, range(len(r)), x) for x in (r, w, ao))
            if sp == "bohar": ao = ao * .85
        if k != "pil": r = r * np.r_[np.ones(len(r) - 1), .08]  # punta chiusa
        tube(bark, p, r, sd, w, ao, S["flute"] if k == 0 else 0, S["flare"] if k == 0 else None, S["seed"])
    n = S["leaves"]; rng = np.random.default_rng(S["seed"] + 100)
    leaf_cards(lf, S, sk, int(n * .2) if lod else n, 1.85 if lod else 1, rng, S["droop"])
    print(f"  {sp} lod{lod}: corteccia {bark.tris} foglie {lf.tris}")
    return make_object(sp if sp in ONE_LOD or (sp == "kinnow" and not lod) else f"{sp}_lod{lod}", [bark, lf], mats)


# ---------------------------------------------------------------- canna da zucchero
def ganna():
    rng = np.random.default_rng(9); a = np.zeros((1024, 256, 4), "f")
    # atlante: sinistra 3/4 = due lame di foglia, destra = culmo
    for i, (g, tipc) in enumerate([((104, 142, 58), (150, 158, 84)), ((122, 154, 66), (176, 158, 96))]):
        B = Buf(); t = np.linspace(0, 1, 60)[:, None]; pts = np.c_[0 * t, t * 1.0, 0 * t]
        hw = .044 * np.minimum(1, .55 + t[:, 0] * 4) * (1 - t[:, 0] ** 3) ** .8 + .0015
        ribbon(B, pts, [1, 0, 0], hw, lin(g) * (1 - .0 * t) + (lin(tipc) - lin(g)) * t ** 3, 15, .1, 0, lin((206, 212, 168)))
        a[:, i * 96:(i + 1) * 96] = render_tile(B, .09375, 1., 96, 1024, 0, False)
    B = Buf(); y = np.linspace(0, 1, 120); node = np.minimum(1, np.abs(((y * 7) % 1) - .5) * -14 + 7.6)[:, None]
    band = np.where((((y * 7) % 1) > .93)[:, None], .55, 1.) * (.9 + .1 * np.sin(y * 40))[:, None]
    ribbon(B, np.c_[0 * y, y, 0 * y], [1, 0, 0], .05, (lin((150, 142, 66)) * (1 - y[:, None] * .3) + lin((90, 40, 50)) * .25) * band, 9, 0)
    a[:, 192:] = render_tile(B, .0625, 1., 64, 1024, 0, False); a[:, 192:, 3] = 1
    m = foliage_material("leaves_ganna", write_png(dilate(a), "leaves_ganna"), .55); B = Buf()
    for i in range(13):
        az = i * 2.4; rad = .3 * math.sqrt((i + .5) / 13); d = unit([math.cos(az) * .12 + rng.normal(0, .05), math.sin(az) * .12 + rng.normal(0, .05), 1]); L = rng.uniform(1.15, 1.6)
        p = curve([rad * math.cos(az), rad * math.sin(az), -.05], d, L, 3, rng, .03); n, s = 4, 4
        th = np.linspace(0, 2 * np.pi, s + 1); ring = np.c_[np.cos(th), np.sin(th), 0 * th]; o = np.array([math.cos(az), math.sin(az), 0])
        V = p[:, None] + ring[None] * np.linspace(.017, .012, n)[:, None, None]
        uv = np.stack(np.broadcast_arrays(.77 + .2 * th[None] / 6.283, np.linspace(0, .99, n)[:, None]), -1)
        W = np.stack(np.broadcast_arrays(np.linspace(0, .45, n)[:, None], np.linspace(.4, .8, n)[:, None] * np.ones(s + 1)), -1)
        B.add(V.reshape(-1, 3), grid_faces(n, s + 1), (np.repeat(ring[None], n, 0) + o * .5).reshape(-1, 3), uv.reshape(-1, 2), W.reshape(-1, 2))
        for j in range(9):
            t = .35 + .65 * j / 8; k = t * 3; q = min(int(k), 2); b = p[q] + (p[q + 1] - p[q]) * (k - q)
            a2 = az + j * math.pi + rng.normal(0, .6); h = np.array([math.cos(a2), math.sin(a2), 0]); el = math.radians(rng.uniform(58, 80) if j < 8 else 85); LL = rng.uniform(.95, 1.35) * (.75 + .25 * t)
            dr = math.radians(rng.uniform(95, 150)) * (.55 if j > 6 else 1); pts = [b]; m2 = 5
            for x in range(m2):
                e = el - dr * ((x + .5) / m2) ** 1.7; pts.append(pts[-1] + (h * math.cos(e) + UP * math.sin(e)) * LL / m2)
            pts = np.array(pts); sd = unit(np.cross(h, UP)); hw = .042
            V = np.stack([pts - sd * hw, pts + sd * hw], 1); c = 96 / 256 * (rng.integers(2)); f = np.linspace(0, .995, m2 + 1)
            uv = np.stack(np.broadcast_arrays(np.array([c + .003, c + .372])[None], f[:, None]), -1)
            N = unit(np.repeat((UP * .9 + h * np.linspace(.1, .9, m2 + 1)[:, None])[:, None], 2, 1) + np.array([-.25, .25])[None, :, None] * sd)
            W = np.stack(np.broadcast_arrays((.3 + .7 * f)[:, None], np.clip(V[..., 2] / 2.2, .35, 1)), -1)
            B.add(V.reshape(-1, 3), grid_faces(m2 + 1, 2), N.reshape(-1, 3), uv.reshape(-1, 2), W.reshape(-1, 2))
    return make_object("ganna", [B], [m])


def arch_leaf(B, b, h, el, dr, L, hw, seg, u, v=(0, 1), fold=.25, w=(.3, 1), ao=.6):
    """Foglia larga ricadente in geometria vera, 3 vertici di larghezza (piega a V)."""
    pts = [np.asarray(b, float)]; f = np.linspace(0, 1, seg + 1); h = np.asarray(h, float)
    for x in range(seg):
        e = el - dr * ((x + .5) / seg) ** 1.6; pts.append(pts[-1] + (h * math.cos(e) + UP * math.sin(e)) * L / seg)
    pts = np.array(pts); tn = unit(np.gradient(pts, axis=0)); sd = unit(np.cross(h, UP)); nr = unit(np.cross(sd, tn)); prof = np.sin(np.pi * np.clip(f * .85 + .15, 0, 1)) ** .5 * .15 + .85
    V = np.stack([pts - sd * hw + nr * hw * fold, pts, pts + sd * hw + nr * hw * fold], 1); N = unit(np.stack([nr + sd * fold, nr, nr - sd * fold], 1) * np.where(nr[:, 2:3] < 0, -.3, 1)[:, None] + UP * .5)
    uv = np.stack(np.broadcast_arrays(np.linspace(u[0], u[1], 3)[None], (v[0] + (v[1] - v[0]) * f)[:, None]), -1)
    W = np.stack(np.broadcast_arrays((w[0] + (w[1] - w[0]) * f)[:, None], (ao + (1 - ao) * f)[:, None], np.zeros((1, 3)))[:2], -1)
    B.add(V.reshape(-1, 3), grid_faces(seg + 1, 3), N.reshape(-1, 3), uv.reshape(-1, 2), W.reshape(-1, 2))


def kela():
    rng = np.random.default_rng(12); a = np.zeros((1024, 320, 4), "f"); t = np.linspace(0, 1, 160)[:, None]
    for i, c in enumerate([(112, 172, 54), (140, 190, 66)]):
        B = Buf(); hw = .0615 * np.minimum(1, (t[:, 0] / .12) ** .5) * (1 - t[:, 0] ** 6) ** .7 + .003; vn = (1 + .10 * np.sin(t * 420) + .05 * np.sin(t * 97))
        ribbon(B, np.c_[0 * t, t, 0 * t], [1, 0, 0], hw, lin(c) * vn * (1 - .1 * t), 21, 0, 0, lin((214, 226, 150)))
        im = render_tile(B, .125, 1., 128, 1024, 0, False); X = np.abs(np.arange(128) - 63.5) / 64
        for _ in range(16):  # strappi del vento
            y = rng.integers(60, 860); sg = rng.choice([-1, 1]); st = rng.uniform(.15, .6); g = rng.uniform(4, 13)
            for x in range(128):
                if (x - 63.5) * sg > 0 and X[x] > st: k = (X[x] - st) / (1 - st); y0 = int(y - X[x] * 26); im[max(y0, 0):int(y0 + 1 + g * k), x, 3] = 0
        a[:, i * 128:(i + 1) * 128] = im
    B = Buf(); y = np.linspace(0, 1, 90)[:, None]
    ribbon(B, np.c_[0 * y, y, 0 * y], [1, 0, 0], .05, (lin((150, 164, 84)) * (1 - y) + lin((134, 180, 80)) * y) * (.93 + .05 * np.sin(y * 31 + np.sin(y * 9)) + .04 * np.sin(y * 170)) , 9, 0); a[:, 256:] = render_tile(B, .0625, 1., 64, 1024, 0, False); a[:, 256:, 3] = 1
    m = foliage_material("leaves_kela", write_png(dilate(a), "leaves_kela"), .6); B = Buf()
    for i, (x, y, H) in enumerate([(0, 0, 1.75), (.42, .22, 1.35), (-.4, .3, 1.5), (-.1, -.45, .95), (.35, -.4, .6)]):
        p = curve([x, y, -.05], (x * .2, y * .2, 1), H, 4, rng, .03); n, s = 5, 8; th = np.linspace(0, 2 * np.pi, s + 1); ring = np.c_[np.cos(th), np.sin(th), 0 * th]; rad = np.array([.125, .105, .09, .075, .05]) * (.5 + .5 * H / 1.75)
        V = p[:, None] + ring[None] * rad[:, None, None]; uv = np.stack(np.broadcast_arrays(.81 + .18 * np.abs(th / math.pi - 1)[None], np.linspace(0, .99, n)[:, None]), -1); W = np.stack(np.broadcast_arrays(np.linspace(0, .2, n)[:, None], np.linspace(.6, .8, n)[:, None], np.zeros((1, s + 1)))[:2], -1)
        B.add(V.reshape(-1, 3), grid_faces(n, s + 1), np.repeat(ring[None], n, 0).reshape(-1, 3), uv.reshape(-1, 2), W.reshape(-1, 2)); nl = 9 if H > 1 else 6
        for j in range(nl):
            az = i + j * 2.4; f = j / (nl - 1); c = .4 * rng.integers(2); q = np.array([math.cos(az), math.sin(az), 0]); L = (1.0 + .5 * H / 1.75) * rng.uniform(.85, 1.1) * (.8 + .2 * f)
            arch_leaf(B, p[-1] - UP * .16 * (1 - f) + q * .02, q, math.radians(32 + 50 * f), math.radians(rng.uniform(85, 125)) * (1 - .45 * f), L, .215 * (.7 + .3 * H / 1.75), 7, (c + .005, c + .395), (0, .995), .28, (.2, 1), .6)
    return make_object("kela", [B], [m])


def bark_buf(paths, sides=4):
    B = Buf()
    for p, r0, r1 in paths: tube(B, np.asarray(p), np.linspace(r0, r1, len(p)), sides, np.linspace(0, .3, len(p)), np.full(len(p), .7))
    return B


def bougainvillea(mats):
    rng = np.random.default_rng(21); n = 1000; P = []
    while len(P) < n:
        x, z = rng.uniform(-1.3, 1.3), rng.uniform(.25, 2.05); e = (x / (1.22 + .1 * math.sin(7 * z))) ** 2 + ((z - 1.35) / (.72 + .12 * math.sin(5 * x) if z > 1.35 else .95 + .15 * math.sin(6 * x + 1))) ** 2
        if e < 1: P.append((x, -.04 - .5 * rng.random() ** .7 * math.sqrt(1 - e) * (.5 + .4 * z / 2), z))
    P = np.array(P); d = unit(np.c_[P[:, 0] * .5, np.full(n, -.55), rng.uniform(-.9, .9, n)] + rng.normal(0, .3, (n, 3))); fn = unit([0, -1, .4] + rng.normal(0, .6, (n, 3))); s = .3 * rng.uniform(.8, 1.2, (n, 1)); L = Buf()
    clip = lambda V: np.stack([V[..., 0], np.minimum(V[..., 1], -.004), V[..., 2]], -1); cl = np.array([0, .3, 1.2])
    quads(L, rng, P - d * s * .3, d, fn, s, np.full(n, .4), lambda V: unit(unit(V - cl) + UP * .4), lambda V: np.clip(.5 + -V[..., 1] * 1.1, .4, 1), clip=clip)
    st = [(np.minimum(curve((rng.normal(0, .06), -.06, -.05), (x * .4, 0, 1), rng.uniform(1.3, 1.9), 7, rng, .1, (x * .06, 0, 0)), [9, -.02, 9]), .022, .006) for x in np.linspace(-1, 1, 7)]
    return make_object("bougainvillea", [bark_buf(st, 5), L], mats)


def bel(mats):
    rng = np.random.default_rng(22); n = 620; x = (np.arange(n) % 31 + rng.random(n)) / 31 * 2.8 - 1.4; z = (np.arange(n) // 31 + rng.random(n)) / 20 * 1.9 + .12
    k = z < 1.85 + .12 * np.sin(4 * x); k &= (z > .55 + .45 * np.sin(3.1 * x + 1)) | (rng.random(n) < .35); x, z = x[k], z[k]; n = len(x)
    P = np.c_[x, -.02 - .14 * rng.random(n), z]; d = unit(np.c_[rng.normal(0, .5, n), np.full(n, -.3), np.full(n, -.8)]); fn = unit([0, -1, .5] + rng.normal(0, .35, (n, 3))); t = rng.choice(4, n, p=[.41, .37, .18, .04]); s = .29 * rng.uniform(.7, 1.2, (n, 1)); L = Buf()
    d[t == 3] = [0, -.05, -1]; P[t == 3, 1] = -.2
    clip = lambda V: np.stack([np.clip(V[..., 0], -1.5, 1.5), np.minimum(V[..., 1], -.004), np.clip(V[..., 2], .01, 2.02)], -1)
    quads(L, rng, P - d * s * .3, d, fn, s, np.full(n, .3), lambda V: unit(np.array([0, -1, .75]) + (V - V.mean(1, keepdims=True)) * 1.5), lambda V: np.clip(.55 - V[..., 1] * 2.2, .5, 1), tile=t, clip=clip)
    st = [(np.clip(curve((a, -.03, -.03), (rng.normal(0, .3), 0, 1), 2., 8, rng, .16, (0, 0, .12)), [-1.45, -.05, -.1], [1.45, -.01, 1.95]), .011, .004) for a in np.linspace(-1.2, 1.2, 9)]
    B = Buf()
    for p, a, b in st: tube(B, p, np.linspace(a, b, len(p)), 3, np.zeros(len(p)), np.full(len(p), .8))
    return make_object("bel", [B, L], mats)


def hedge(mats):
    rng = np.random.default_rng(23); hx, hy, hz = 1., .3, .9; F = [((1, 0, 0), .54), ((-1, 0, 0), .54), ((0, 1, 0), 1.8), ((0, -1, 0), 1.8), ((0, 0, 1), 1.2)]; P, No = [], []; N = 1130
    for nr, ar in F:
        m = round(N * ar / 5.88); q = np.c_[rng.uniform(-hx, hx, m), rng.uniform(-hy, hy, m), rng.uniform(.04, hz, m)]; nr = np.array(nr, float); ax = np.abs(nr).argmax(); q[:, ax] = {0: hx, 1: hy, 2: hz}[ax] * (nr[ax] if ax < 2 else 1) - nr[ax] * rng.uniform(0, .07, m); P.append(q); No.append(np.tile(nr, (m, 1)))
    P, No = np.concatenate(P), np.concatenate(No); n = len(P); d = unit(rng.normal(0, 1, (n, 3)) * (1 - np.abs(No)) + No * .3 + UP * .35); fn = unit(No + rng.normal(0, .28, (n, 3))); s = .25 * rng.uniform(.85, 1.2, (n, 1)); L = Buf()
    lim = np.array([hx, hy]) + .0; clip = lambda V: np.concatenate([np.clip(V[..., :2], -lim, lim) + rng.normal(0, .006, V[..., :2].shape), np.clip(V[..., 2:], .02, hz) + rng.normal(0, .008, V[..., 2:].shape)], -1)
    quads(L, rng, P - d * s * .5, d, fn, s, np.full(n, .1), lambda V: unit(No[:, None] + UP * .35 + .3 * (V - V.mean(1, keepdims=True))), lambda V: np.clip(.5 + .5 * V[..., 2] / hz, .5, 1), clip=clip)
    return make_object("hedge", [bark_buf([(curve((x, 0, -.05), (rng.normal(0, .3), 0, 1), .6, 3, rng, .1), .018, .008) for x in np.linspace(-.85, .85, 7)], 4), L], mats)


def pot(name, m, terra):
    """Vaso di coccio tornito + pianta a carte."""
    rng = np.random.default_rng(zlib.crc32(name.encode())); pr = np.array([(0, .0), (.095, 0), (.105, .012), (.145, .2), (.15, .212), (.168, .216), (.172, .235), (.17, .262), (.156, .268), (.15, .245), (.145, .225), (0, .235)]); s = 20; th = np.linspace(0, 2 * np.pi, s + 1)
    V = np.stack([pr[:, :1] * np.cos(th), pr[:, :1] * np.sin(th), np.repeat(pr[:, 1:], s + 1, 1)], -1); g = np.gradient(pr, axis=0); nr = unit(np.c_[g[:, 1], -g[:, 0]]); N = np.stack([nr[:, :1] * np.cos(th), nr[:, :1] * np.sin(th), np.repeat(nr[:, 1:], s + 1, 1)], -1)
    A = Buf(); A.add(V.reshape(-1, 3), grid_faces(len(pr), s + 1), N.reshape(-1, 3), w=np.tile([0, 1.], (V.size // 3, 1)))
    tall = name == "tulsi_pot"; n = 260 if tall else 230; c = np.array([0, 0, .52 if tall else .4]); R = np.array([.2, .2, .27]) if tall else np.array([.22, .22, .17]); e = unit(rng.normal(0, 1, (n, 3))) * rng.random((n, 1)) ** .4; p = c + e * R; p[:, 2] = np.maximum(p[:, 2], .25)
    d = unit(e * .8 + UP * .7 + rng.normal(0, .3, (n, 3))); fn = unit(e + rng.normal(0, .7, (n, 3)) + UP * .2); z = (.2 if tall else .19) * rng.uniform(.8, 1.2, (n, 1)); L = Buf()
    quads(L, rng, p - d * z * .5, d, fn, z, np.full(n, .25), lambda V: unit(unit(V - c) + UP * .45), lambda V: np.clip(.4 + .7 * np.linalg.norm((V - c) / R, axis=-1), .45, 1), clip=lambda V: np.concatenate([V[..., :2], np.maximum(V[..., 2:], .24)], -1))
    return make_object(name, [A, L], [terra, m])


# ---------------------------------------------------------------- impostori
def cycles(sc, samples):
    sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.use_denoising = False
    pr = bpy.context.preferences.addons["cycles"].preferences
    try: pr.compute_device_type = "METAL"; pr.get_devices(); [setattr(d, "use", True) for d in pr.devices]; sc.cycles.device = "GPU"
    except Exception as e: print("CPU:", e)


def impostor_look(m, on=True):
    """Meta' albedo*ao (come la vedra' il gioco, che poi aggiunge la luce), meta' cielo uniforme per il rilievo dei ciuffi."""
    nt = m.node_tree; bs = nt.nodes["Principled BSDF"]
    if on:
        uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = "wind"; sp = nt.nodes.new("ShaderNodeSeparateXYZ"); inv = nt.nodes.new("ShaderNodeMath"); inv.operation = "MULTIPLY_ADD"; inv.inputs[1].default_value = -.62; inv.inputs[2].default_value = .62
        nt.links.new(uv.outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], inv.inputs[0]); nt.links.new(inv.outputs[0], bs.inputs["Emission Strength"])
        nt.links.new(bs.inputs["Base Color"].links[0].from_socket, bs.inputs["Emission Color"]); bs.inputs["Specular IOR Level"].default_value = 0
        for q in nt.nodes:  # la corteccia e' poco occlusa: si riequilibra con la chioma
            if q.type == "VECT_MATH": q.inputs[1].default_value = [x * .6 for x in q.inputs[1].default_value]
    else:
        for k in ("Emission Strength", "Emission Color"):
            for l in list(bs.inputs[k].links): nt.links.remove(l)
        bs.inputs["Emission Strength"].default_value = 0; bs.inputs["Emission Color"].default_value = (0, 0, 0, 1); bs.inputs["Specular IOR Level"].default_value = .5


def impostors(lods):
    """Un solo atlante 1024 e un solo materiale `trees_far`; ogni nodo e' una croce di 2 quad."""
    sc = bpy.context.scene; cycles(sc, 48); r = sc.render; r.film_transparent = True; sc.view_settings.view_transform = "Standard"; r.dither_intensity = 0
    r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
    wd = sc.world or bpy.data.worlds.new("w"); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1); wd.node_tree.nodes["Background"].inputs[1].default_value = .62
    for m in bpy.data.materials:  # la corteccia e' meno occlusa della chioma: si riequilibra
        if m.name.startswith('tex_') or m.name.startswith('leaves_'): impostor_look(m)
    cam = bpy.data.objects.new("icam", bpy.data.cameras.new("icam")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = "ORTHO"; cam.data.clip_end = 200
    atlas = np.zeros((1024, 1024, 4), "f"); slot = {}; x = 0; rows = [("bohar", 0, 0, 512, 340)] + [(s, (i % 2) * 512, 340 + (i // 2) * 342, 256, 342) for i, s in enumerate(["neem", "tahli", "safeda", "kikkar"])]
    objs = [o for o in sc.objects if o.type == "MESH"]
    for sp, X, Y, w, h in rows:
        if sp not in lods: continue
        o = lods[sp]; [setattr(q, "hide_render", q is not o) for q in objs]
        bb = np.array([c[:] for c in o.bound_box]); W = 2 * np.abs(bb[:, :2]).max() * 1.02; H = bb[:, 2].max() * 1.01
        # render ad aspetto reale, poi UV stirate sul riquadro: si usa pixel_aspect
        r.resolution_x, r.resolution_y = w, h; pa = (W / w) / (H / h); r.pixel_aspect_x, r.pixel_aspect_y = (pa, 1) if pa >= 1 else (1, 1 / pa)
        cam.data.sensor_fit = "HORIZONTAL"; cam.data.ortho_scale = W
        for i, (pos, rz) in enumerate([((0, -60, H / 2), 0), ((60, 0, H / 2), math.pi / 2)]):
            cam.location = pos; cam.rotation_euler = (math.pi / 2, 0, rz); r.filepath = os.path.join(TMP, "imp.png"); bpy.ops.render.render(write_still=True)
            t = read_png(r.filepath); t[0] = t[:, 0] = t[:, -1] = 0; atlas[Y:Y + h, X + i * w:X + (i + 1) * w] = t
        slot[sp] = (X, Y, w, h, W, H)
    r.pixel_aspect_x = r.pixel_aspect_y = 1; [setattr(q, "hide_render", False) for q in objs]; bpy.data.objects.remove(cam)
    for m in bpy.data.materials:
        if m.name.startswith('tex_') or m.name.startswith('leaves_'): impostor_look(m, False)
    m = foliage_material("trees_far", write_png(dilate(atlas, 1.2), "trees_far"), 1.); out = []
    for sp, (X, Y, w, h, W, H) in slot.items():
        B = Buf()
        for i, s in enumerate([np.array([1., 0, 0]), np.array([0, 1., 0])]):
            V = np.array([-s * W / 2, s * W / 2, s * W / 2 + UP * H, -s * W / 2 + UP * H]); u0, u1 = (X + i * w + 1) / 1024, (X + (i + 1) * w - 1) / 1024; v0, v1 = 1 - (Y + h - 1.5) / 1024, 1 - (Y + 1.5) / 1024
            N = unit(np.array([-s * .5 + UP * .6, s * .5 + UP * .6, s * .45 + UP, -s * .45 + UP]))
            B.add(V, [[0, 1, 2, 3]], N, np.array([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]), np.array([[0, 1], [0, 1], [.6, 1], [.6, 1]], float))
        out.append(make_object(sp + "_far", [B], [m]))
    return out


def terracotta():
    m = bpy.data.materials.get("terracotta") or bpy.data.materials.new("terracotta"); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*lin((172, 92, 58)), 1); b.inputs["Roughness"].default_value = .88; return m


def wood(v): return bark_material("bark_brown_02", v, (.62, .54, .46))


FAR = ("bohar", "neem", "tahli", "safeda", "kikkar")
SPECIAL = {"ganna": ganna, "kela": kela, "bougainvillea": lambda: bougainvillea([wood("bougainvillea"), leaf_atlas("bougainvillea")]), "hedge": lambda: hedge([wood("hedge"), leaf_atlas("hedge", 512)]),
           "bel": lambda: bel([wood("bel"), leaf_atlas("bel")]), "tulsi_pot": lambda: pot("tulsi_pot", leaf_atlas("tulsi_pot", 512), terracotta()), "flower_pot": lambda: pot("flower_pot", leaf_atlas("flower_pot", 512), terracotta())}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def main():
    reset(); arg = sys.argv[sys.argv.index("--") + 1].split(",") if "--" in sys.argv else [*SPECIES, *SPECIAL]
    objs, lod0 = [], {}
    for sp in arg:
        if sp in SPECIAL: objs.append(SPECIAL[sp]()); continue
        f, tint = SPECIES[sp]["bark"]; mats = [bark_material(f, sp, tint if sp != "bohar" and sp != "safeda" else (1, 1, 1)), leaf_atlas(sp)]
        o = build(sp, mats, 0); objs.append(o)
        if sp in FAR: lod0[sp] = o
        if sp not in ONE_LOD: objs.append(build(sp, mats, 1))
    objs += impostors(lod0)
    export(objs, "trees", "--" in sys.argv)


if __name__ == "__main__":
    main()
