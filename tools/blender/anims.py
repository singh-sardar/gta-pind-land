"""Animazioni dei personaggi: retarget di Quaternius UAL 1/2 (CC0) e CMU mocap sullo scheletro di people.glb, piu' quelle costruite a mano.
Uso: Blender -b --factory-startup --python tools/blender/anims.py -- [clip ...] [--sheet DIR] [--noexport]
Scrive public/models/anims.glb e anims.json. Tutto in spazio glTF: Y su, Z avanti, +X = sinistra del personaggio; quaternioni xyzw."""
import json, struct, sys, os, glob, subprocess, tempfile
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); SRC = ROOT+'/assets-src/anims/'; FPS = 30

# ------------------------------------------------------------------ quaternioni (…,4) xyzw
def qn(q): return q/np.maximum(np.linalg.norm(q, axis=-1, keepdims=True), 1e-12)
def qm(a, b):
    a, b = np.broadcast_arrays(a, b); av, aw, bv, bw = a[..., :3], a[..., 3:], b[..., :3], b[..., 3:]
    return np.concatenate([aw*bv+bw*av+np.cross(av, bv), aw*bw-(av*bv).sum(-1, keepdims=True)], -1)
def qi(q): return q*np.array([-1, -1, -1, 1.])
def qr(q, v): u, w = q[..., :3], q[..., 3:]; t = 2*np.cross(u, v); return v+w*t+np.cross(u, t)
def nrm(v): return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def axq(axis, deg):
    a = np.radians(np.asarray(deg, float))[..., None]/2; v = nrm(np.asarray(axis, float))*np.sin(a); return np.concatenate([v, np.broadcast_to(np.cos(a), v.shape[:-1]+(1,))], -1)
def eul(x=0, y=0, z=0): return qm(axq([0, 1, 0], y), qm(axq([1, 0, 0], x), axq([0, 0, 1], z)))     # x = piega avanti, y = ruota a sinistra, z = inclina a destra
def fromto(a, b):
    a, b = np.broadcast_arrays(nrm(a), nrm(b)); w = 1+(a*b).sum(-1, keepdims=True); return qn(np.concatenate([np.cross(a, b), np.maximum(w, 1e-6)], -1))
def slerp(a, b, t):
    t = np.asarray(t, float)[..., None] if np.ndim(t) else t; d = (a*b).sum(-1, keepdims=True); b = np.where(d < 0, -b, b); d = np.clip(np.abs(d), 0, 1); th = np.arccos(d); s = np.sin(th); small = s < 1e-4; s = np.where(small, 1, s)
    return qn(np.where(small, a*(1-t)+b*t, (np.sin((1-t)*th)*a+np.sin(t*th)*b)/s))
def mat2q(M):
    M = np.asarray(M); K = np.zeros(M.shape[:-2]+(4, 4)); m = lambda i, j: M[..., i, j]
    K[..., 0, 0] = m(0, 0)-m(1, 1)-m(2, 2); K[..., 1, 1] = m(1, 1)-m(0, 0)-m(2, 2); K[..., 2, 2] = m(2, 2)-m(0, 0)-m(1, 1); K[..., 3, 3] = m(0, 0)+m(1, 1)+m(2, 2)
    for i, j, v in ((0, 1, m(0, 1)+m(1, 0)), (0, 2, m(0, 2)+m(2, 0)), (1, 2, m(1, 2)+m(2, 1)), (0, 3, m(2, 1)-m(1, 2)), (1, 3, m(0, 2)-m(2, 0)), (2, 3, m(1, 0)-m(0, 1))): K[..., i, j] = K[..., j, i] = v
    return qn(np.linalg.eigh(K)[1][..., :, -1])
def frame(d, n):
    """rotazione che porta X su d e Y sul verso n (ortogonalizzato)"""
    d, n = np.broadcast_arrays(nrm(np.asarray(d, float)), np.asarray(n, float)); y = nrm(n-(n*d).sum(-1, keepdims=True)*d); return mat2q(np.stack([d, y, np.cross(d, y)], -1))
def smooth(x, a, b): x = np.clip((x-a)/(b-a), 0, 1); return x*x*(3-2*x)
def gauss(a, s, loop):
    if s <= 0: return a
    r = int(3*s)+1; w = np.exp(-.5*(np.arange(-r, r+1)/s)**2); w /= w.sum(); n = len(a); i = np.arange(n)[:, None]+np.arange(-r, r+1); i = i % n if loop else np.clip(i, 0, n-1); return np.tensordot(a[i], w, ([1], [0]))

# ------------------------------------------------------------------ lettura glb / bvh
def read_glb(p):
    d = open(p, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]
    if b'EXT_meshopt_compression' in d[20:20+n]:   # public/models is packed by tools/models.mjs: read a plain copy
        t = os.path.join(tempfile.mkdtemp(), 'plain.glb'); subprocess.run(['node', ROOT+'/tools/models.mjs', '--decode', p, t], check=True); return read_glb(t)
    return json.loads(d[20:20+n]), d[28+n:]
def acc(j, B, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = np.dtype({5126: '<f4', 5123: '<u2', 5121: 'u1', 5125: '<u4', 5122: '<i2', 5120: 'i1'}[a['componentType']]); c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    o = v.get('byteOffset', 0)+a.get('byteOffset', 0); s = v.get('byteStride', dt.itemsize*c); r = np.ndarray((a['count'], c), dt, B, o, (s, dt.itemsize)).astype(float)
    return r/{5121: 255, 5123: 65535, 5120: 127, 5122: 32767}[a['componentType']] if a.get('normalized') else r
class Skel:
    """gerarchia in ordine padre→figlio, con rotazioni e posizioni di riposo nel mondo"""
    def __init__(s, names, par, lp, lq):
        s.n = names; s.i = {n: k for k, n in enumerate(names)}; s.par = par; s.lp = np.array(lp, float); s.lq = qn(np.array(lq, float)); s.W, s.X = s.fk(s.lq[None], s.lp[None]); s.W, s.X = s.W[0], s.X[0]
    def fk(s, lq, lp):
        W = np.empty(lq.shape); X = np.empty(lq.shape[:-1]+(3,)); lp = np.broadcast_to(lp, X.shape)
        for k, p in enumerate(s.par):
            if p < 0: W[:, k], X[:, k] = lq[:, k], lp[:, k]
            else: W[:, k] = qm(W[:, p], lq[:, k]); X[:, k] = X[:, p]+qr(W[:, p], lp[:, k])
        return W, X
def glb_skel(j, root, owner):
    N = j['nodes']; names, par, lp, lq, ids = [], [], [], [], []
    def rec(i, p):
        if 'mesh' in N[i]: return
        k = len(names); names.append(N[i]['name']); par.append(p); lp.append(N[i].get('translation', [0, 0, 0])); lq.append(N[i].get('rotation', [0, 0, 0, 1])); ids.append(i)
        for c in N[i].get('children', []): rec(c, k)
    rec(next(c for x in N if x.get('name') == owner for c in x['children'] if N[c]['name'] == root), -1); return Skel(names, par, lp, lq), ids
class Glb:
    def __init__(s, p, owner): s.j, s.b = read_glb(p); s.sk, s.ids = glb_skel(s.j, 'root', owner); s.an = {a['name']: a for a in s.j['animations']}
    def sample(s, name, t0=0, t1=None, n=None):
        """fotogrammi a 30 fps fra t0 e t1 (secondi), estremi inclusi"""
        a = s.an[name]; dur = max(s.j['accessors'][x['input']]['max'][0] for x in a['samplers']); t1 = dur if t1 is None else t1; n = n or max(2, round((t1-t0)*FPS)+1); T = np.linspace(t0, t1, n)
        lq = np.repeat(s.sk.lq[None], n, 0); lp = np.repeat(s.sk.lp[None], n, 0); where = {i: k for k, i in enumerate(s.ids)}
        for c in a['channels']:
            k = where.get(c['target']['node']); path = c['target']['path']
            if k is None or path == 'scale': continue
            q = a['samplers'][c['sampler']]; x = acc(s.j, s.b, q['input'])[:, 0]; y = acc(s.j, s.b, q['output']); assert q.get('interpolation', 'LINEAR') != 'CUBICSPLINE'
            i = np.clip(np.searchsorted(x, T, 'right')-1, 0, max(len(x)-2, 0)); f = np.clip((T-x[i])/np.maximum(x[min(1, len(x)-1):][i] - x[i], 1e-9), 0, 1) if len(x) > 1 else np.zeros(n); e = np.minimum(i+1, len(x)-1)
            if path == 'rotation': lq[:, k] = slerp(qn(y[i]), qn(y[e]), f)
            else: lp[:, k] = y[i]*(1-f)[:, None]+y[e]*f[:, None]
        return s.sk.fk(lq, lp)
def read_bvh(p, step=4):
    L = open(p).read().split('MOTION'); names, par, off, ch, st = [], [], [], [], []
    for l in L[0].splitlines():
        w = l.split()
        if not w: continue
        if w[0] in ('ROOT', 'JOINT'): names.append(w[1]); par.append(st[-1] if st else -1); st.append(len(names)-1)
        elif w[0] == 'End': st.append(None)
        elif w[0] == '}': st.pop()
        elif w[0] == 'OFFSET' and st[-1] is not None: off.append([float(x) for x in w[1:]])
        elif w[0] == 'CHANNELS': ch.append(w[2:])
    M = L[1].split('\n'); D = np.array([l.split() for l in M[3:] if l.strip()], float); D = np.concatenate([D[:1], D[1::step]]); lq = np.zeros((len(D), len(names), 4)); lp = np.repeat(np.array(off)[None], len(D), 0); c = 0
    for k, cs in enumerate(ch):
        q = np.array([0, 0, 0, 1.])
        for x in cs:
            if x.endswith('position'): lp[:, k, 'XYZ'.index(x[0])] += D[:, c]
            else: q = qm(q, axq(np.eye(3)['XYZ'.index(x[0])], D[:, c]))
            c += 1
        lq[:, k] = q
    s = Skel(names, par, off, [[0, 0, 0, 1]]*len(names)); return s, *s.fk(lq, lp)      # fotogramma 0 = posa a T

# ------------------------------------------------------------------ scheletro di arrivo
PJ, PB = read_glb(ROOT+'/public/models/people.glb'); T = glb_skel(PJ, 'Root', 'player')[0]; I = T.i; NB = len(T.n)
assert all(n in I for n in ('pelvis', 'spine_03', 'hand_l', 'ball_r', 'middle_03_l', 'head')), 'scheletro cambiato'
FING = ('index', 'middle', 'ring', 'pinky', 'thumb'); ARM = ('clavicle_', 'upperarm_', 'lowerarm_', 'hand_')
def kids(n): k = I[n]; out = [k]; [out.append(i) for i in range(NB) if T.par[i] in out and i not in out]; return out
UPPER = kids('spine_01'); LEG = T.X[I['thigh_l'], 1]-T.X[I['foot_l'], 1]; HIPC = (T.X[I['thigh_l']]+T.X[I['thigh_r']])/2
def sole():
    """punti d'appoggio (tacco, avampiede, punta) misurati sulla scarpa, nello spazio di riposo"""
    N = PJ['nodes']; nd = next(x for x in N if x.get('name') == 'player_mesh'); J = [N[i]['name'] for i in PJ['skins'][nd['skin']]['joints']]; pts = {}
    P, G = [], []
    for q in PJ['meshes'][nd['mesh']]['primitives']: a = q['attributes']; P.append(acc(PJ, PB, a['POSITION'])); jo = acc(PJ, PB, a['JOINTS_0']).astype(int); G.append(jo[np.arange(len(jo)), acc(PJ, PB, a['WEIGHTS_0']).argmax(1)])
    P, G = np.concatenate(P), np.concatenate(G)
    for s in 'lr':
        f, b = P[G == J.index('foot_'+s)], P[G == J.index('ball_'+s)]; x = T.X[I['foot_'+s], 0]; pts[s] = np.array([[x, 0, f[f[:, 1] < .012][:, 2].min()], [x, 0, T.X[I['ball_'+s], 2]], [x, 0, b[b[:, 1] < .02][:, 2].max()]])
    return pts
SOLE = sole()

class Clip:
    """q = rotazioni locali dell'osso rispetto al riposo (come pose_bone), p = bacino nel mondo"""
    def __init__(c, q, p, loop=False): c.q, c.p, c.loop, c.speed, c.dx = q, p, loop, 0, 0
    n = property(lambda c: len(c.q))
    def t(c): return np.linspace(0, 1, c.n)
    def copy(c): r = Clip(c.q.copy(), c.p.copy(), c.loop); r.speed, r.dx = c.speed, c.dx; r.stance = getattr(c, 'stance', None); r.mark = getattr(c, 'mark', None); return r
    def fk(c):
        lp = np.repeat(T.lp[None], c.n, 0); lp[:, I['pelvis']] = qr(qi(T.W[0]), c.p-T.X[0]); return T.fk(qm(T.lq, c.q), lp)
    def put(c, W):
        """imposta rotazioni mondo {osso: q}; i figli non elencati seguono il padre"""
        cur = {}
        def get(k):
            if k not in cur: cur[k] = T.lq[0][None].repeat(c.n, 0) if T.par[k] < 0 else qm(get(T.par[k]), qm(T.lq[k], c.q[:, k]))
            return cur[k]
        for n in sorted(W, key=lambda n: I[n]):
            k = I[n]; c.q[:, k] = qn(qm(qi(qm(get(T.par[k]), T.lq[k])), np.broadcast_to(W[n], (c.n, 4)))); cur[k] = np.broadcast_to(W[n], (c.n, 4))
        return c
    def at(c, x):
        """campiona ai fotogrammi (frazionari) x; se loop l'ultimo coincide col primo"""
        x = np.asarray(x, float); m = c.n-1; x = x % m if c.loop else np.clip(x, 0, m); i = np.minimum(np.floor(x).astype(int), m-1) if m else np.zeros(len(x), int); f = x-i; r = Clip(slerp(c.q[i], c.q[i+(m > 0)], np.repeat(f[:, None], NB, 1)), c.p[i]*(1-f)[:, None]+c.p[i+(m > 0)]*f[:, None], c.loop); r.speed, r.dx = c.speed, c.dx; return r
    def resize(c, sec): n = round(sec*FPS)+1; return c.at(np.linspace(0, c.n-1, n) if not c.loop else np.linspace(0, c.n-1-1e-9, n))
    def turn(c, bone, q):
        """ruota nel mondo un osso (e tutto quel che regge)"""
        W, _ = c.fk(); return c.put({bone: qm(q, W[:, I[bone]])})
    def move(c, x=0, y=0, z=0): c.p = c.p+np.stack(np.broadcast_arrays(np.asarray(x, float)*np.ones(c.n), y, z), -1); return c
def mix(a, b, w, bones=None):
    """miscela locale a→b con peso w (scalare o per fotogramma)"""
    w = np.broadcast_to(np.asarray(w, float), (a.n,)); r = a.copy(); k = list(range(NB)) if bones is None else bones; r.q[:, k] = slerp(a.q[:, k], b.q[:, k], np.repeat(w[:, None], len(k), 1))
    if bones is None: r.p = a.p*(1-w)[:, None]+b.p*w[:, None]
    return r
def cat(*cs, over=6):
    """in fila, con dissolvenza di `over` fotogrammi"""
    r = cs[0]
    for b in cs[1:]:
        o = min(over, r.n, b.n); m = mix(Clip(r.q[-o:], r.p[-o:]), Clip(b.q[:o], b.p[:o]), smooth(np.arange(1, o+1)/(o+1), 0, 1)); r = Clip(np.concatenate([r.q[:-o], m.q, b.q[o:]]), np.concatenate([r.p[:-o], m.p, b.p[o:]]))
    return r

# ------------------------------------------------------------------ IK e appoggi
def two_bone(H, A, l1, l2, pole):
    d = A-H; L = np.linalg.norm(d, axis=-1, keepdims=True); u = d/np.maximum(L, 1e-9); L = np.clip(L, abs(l1-l2)+.02, (l1+l2)*.9995); a = (l1*l1-l2*l2+L*L)/(2*L); h = np.sqrt(np.maximum(l1*l1-a*a, 0)); p = nrm(pole-(pole*u).sum(-1, keepdims=True)*u); return H+u*a+p*h, H+u*L
SEG = lambda a, b: np.linalg.norm(T.X[I[a]]-T.X[I[b]])
def legs(c, A, WF, knee=None):
    """gambe verso le caviglie A{l,r}, piedi con rotazione WF; ginocchio nella direzione attuale (o knee{l,r})"""
    W, X = c.fk(); out = {}
    for s in 'lr':
        h, k, f = I['thigh_'+s], I['calf_'+s], I['foot_'+s]; fwd = qr(qm(W[:, h], qi(T.W[h])), np.array([0, 0, 1.])); pole = nrm(X[:, k]-(X[:, h]+X[:, f])/2)*np.linalg.norm(X[:, k]-(X[:, h]+X[:, f])/2, axis=-1, keepdims=True)*4+fwd*.25 if knee is None else np.broadcast_to(knee[s], (c.n, 3))
        K, E = two_bone(X[:, h], A[s], SEG('thigh_'+s, 'calf_'+s), SEG('calf_'+s, 'foot_'+s), pole)
        out['thigh_'+s] = qm(fromto(X[:, k]-X[:, h], K-X[:, h]), W[:, h]) if knee is None else limb(T.X[k]-T.X[h], K-X[:, h], [0, 0, 1.], pole, T.W[h]); out['calf_'+s] = qm(fromto(X[:, f]-X[:, k], E-K), W[:, k]) if knee is None else limb(T.X[f]-T.X[k], E-K, [0, 0, 1.], pole, T.W[k]); out['foot_'+s] = WF[s]
    return c.put(out)
def limb(d0, d1, n0, n1, W0): return qm(qm(frame(d1, n1), qi(frame(d0, n0))), W0)
def points(c, W=None, X=None):
    """punti d'appoggio nel mondo {l,r: (F,3,3)}"""
    if W is None: W, X = c.fk()
    o = {}
    for s in 'lr':
        f, b = I['foot_'+s], I['ball_'+s]; P = [X[:, f]+qr(W[:, f], qr(qi(T.W[f]), SOLE[s][i]-T.X[f])) for i in (0, 1)]; P.append(X[:, b]+qr(W[:, b], qr(qi(T.W[b]), SOLE[s][2]-T.X[b]))); o[s] = np.stack(P, 1)
    return o
def ground(c, v=None, lock=True, hi=.055, planted=False):
    """piedi a terra: niente compenetrazioni, chi appoggia sta a y=0 e scorre esattamente a -v (v=None: velocita' misurata sull'appoggio)"""
    n = c.n; lp = c.loop; W, X = c.fk(); P = points(c, W, X); low = np.minimum(P['l'][..., 1].min(1), P['r'][..., 1].min(1)); c.move(y=-np.percentile(low, 25) if not planted else -low.mean()); W, X = c.fk(); P = points(c, W, X)
    A = {s: X[:, I['foot_'+s]].copy() for s in 'lr'}; WF = {s: W[:, I['foot_'+s]].copy() for s in 'lr'}; st = {}; cp = {}
    for s in 'lr':
        h = P[s][..., 1]; m = h.min(1); w = 1-smooth(m, .018, hi) if not planted else np.ones(n); dy = -m*w; dy = np.maximum(dy, -m); A[s][:, 1] += dy; h = h+dy[:, None]
        k = np.exp(-(h-h.min(1, keepdims=True))/.008); k /= k.sum(1, keepdims=True); st[s] = w; cp[s] = k
    vel = {}
    for s in 'lr':       # velocita' del punto che appoggia
        d = np.diff(P[s], axis=0); k = (cp[s][1:]+cp[s][:-1])/2; vel[s] = (d*k[..., None]).sum(1)*FPS
    on = {s: np.minimum(st[s][1:], st[s][:-1]) > .9 for s in 'lr'}
    if v is None: v = -np.concatenate([vel[s][on[s]] for s in 'lr']); v = np.median(v, 0) if len(v) else np.zeros(3)
    v = np.array([v[0], 0, v[2]]); vv = v@v
    if vv > .04:       # appoggia davvero solo chi va all'indietro col terreno: chi sfiora in avanti e' in volo
        for s in 'lr': g = -(vel[s]@v)/vv; g = (np.concatenate([g[-1:] if lp else g[:1], g])+np.concatenate([g, g[:1] if lp else g[-1:]]))/2; st[s] = st[s]*smooth(g, .4, .75); on[s] = np.minimum(st[s][1:], st[s][:-1]) > .9
    elif not planted:       # terreno fermo: un piede che si muove davvero e' in volo anche se sfiora
        for s in 'lr': g = np.linalg.norm(vel[s][:, [0, 2]], axis=1); g = np.maximum(np.append(g[-1:] if lp else g[:1], g), np.append(g, g[:1] if lp else g[-1:])); st[s] = st[s]*(1-smooth(gauss(g, 1, lp), .45, .9)); on[s] = np.minimum(st[s][1:], st[s][:-1]) > .9
    c.dx = v[0]; c.speed = float(np.linalg.norm(v)); slip = 0
    if lock:
        for s in 'lr':
            e = (vel[s]+v)/FPS*np.array([1, 0, 1.]); m = len(e); g = np.minimum(st[s][1:], st[s][:-1])
            if on[s].all() and lp: off = np.concatenate([[np.zeros(3)], np.cumsum(e, 0)]); off -= off.mean(0); off -= (off[-1]-off[0])*np.linspace(0, 1, n)[:, None]; A[s] -= off; continue
            off = np.full((n, 3), np.nan); act = st[s] > .5; idx = np.arange(n-1 if lp else n)
            start = next((i for i in idx if act[i] and not act[i-1]), None) if lp else 0
            if start is None: start = 0
            order = [(start+i) % (n-1) for i in range(n-1)] if lp else list(range(n)); runs = []; cur = []
            for i in order:
                if act[i]: cur.append(i)
                elif cur: runs.append(cur); cur = []
            if cur: runs.append(cur)
            for r in runs:
                o = np.zeros((len(r), 3))
                for a in range(1, len(r)): o[a] = o[a-1]+e[r[a-1]]
                off[r] = o-o[len(o)//2]
            if runs:
                good = np.where(~np.isnan(off[:n-1 if lp else n, 0]))[0]; N = n-1
                for i in idx:
                    if np.isnan(off[i, 0]):
                        a = good[good < i]; b = good[good > i]; a = a[-1] if len(a) else (good[-1]-N if lp else good[0]); b = b[0] if len(b) else (good[0]+N if lp else good[-1]); f = smooth(i, a, b) if b > a else 0; off[i] = off[a % N if lp else a]*(1-f)+off[b % N if lp else b]*f
                if lp: off[-1] = off[0]
                A[s] -= off
    need = np.zeros(n); R = (SEG('thigh_l', 'calf_l')+SEG('calf_l', 'foot_l'))*.997          # bacino giu' se la gamba d'appoggio non arriva
    for s in 'lr':
        d = A[s]-X[:, I['thigh_'+s]]; hz = np.hypot(d[:, 0], d[:, 2]); need = np.maximum(need, np.where(st[s] > .3, -d[:, 1]-np.sqrt(np.maximum(R*R-hz*hz, .01)), 0))
    need = np.maximum(need, 0); pk = np.max([np.roll(need[:-1], k) for k in range(-3, 4)], 0) if lp else np.max([need[np.clip(np.arange(n)+k, 0, n-1)] for k in range(-3, 4)], 0); pk = gauss(pk, 1.5, lp); c.move(y=-(np.append(pk, pk[0]) if lp else pk))
    legs(c, A, WF)
    P = points(c); worst = 0
    for s in 'lr':
        d = np.diff(P[s], axis=0); k = (cp[s][1:]+cp[s][:-1])/2; z = (d*k[..., None]).sum(1)*FPS+v; z = np.hypot(z[:, 0], z[:, 2])[on[s]]; worst = max(worst, z.max() if len(z) else 0)
    c.slip = worst; c.low = min(P[s][..., 1].min() for s in 'lr'); c.stance = st; return c

# ------------------------------------------------------------------ retarget
UE = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head']+[a+s for s in 'lr' for a in (*ARM, *(f'{f}_0{k}_' for f in FING for k in (1, 2, 3)), 'thigh_', 'calf_', 'foot_', 'ball_')]
def rig_name(n):
    s = n[-1]; S = '.'+s.upper(); b = n[:-2]; f = b.split('_')[0]
    return {'pelvis': 'DEF-hips', 'spine_01': 'DEF-spine.001', 'spine_02': 'DEF-spine.002', 'spine_03': 'DEF-spine.003', 'neck_01': 'DEF-neck', 'head': 'DEF-head'}.get(n) or 'DEF-'+({'clavicle': 'shoulder', 'upperarm': 'upper_arm', 'lowerarm': 'forearm', 'hand': 'hand', 'thigh': 'thigh', 'calf': 'shin', 'foot': 'foot', 'ball': 'toe'}.get(b) or ('thumb' if f == 'thumb' else 'f_'+f)+'.'+b[-2:])+S
def cmu_name(n):
    S = {'l': 'Left', 'r': 'Right'}[n[-1]] if n[-2:] in ('_l', '_r') else ''; return {'pelvis': 'Hips', 'spine_01': 'LowerBack', 'spine_02': 'Spine', 'spine_03': 'Spine1', 'neck_01': 'Neck1', 'head': 'Head'}.get(n) or {'clavicle': 'Shoulder', 'upperarm': 'Arm', 'lowerarm': 'ForeArm', 'hand': 'Hand', 'thigh': 'UpLeg', 'calf': 'Leg', 'foot': 'Foot', 'ball': 'ToeBase'}.get(n[:-2], '?')
    # le dita del CMU non sono registrate: restano rilassate
def cmu_full(n): b = cmu_name(n); return ({'l': 'Left', 'r': 'Right'}[n[-1]]+b if n[-2:] in ('_l', '_r') else b)
def palm(X, i, s, k=1):
    """(verso delle dita, normale del palmo) di una mano a riposo"""
    d = X[i('middle_01_'+s)]-X[i('hand_'+s)]; a = X[i('index_01_'+s)]-X[i('pinky_01_'+s)]; return d, np.cross(a, d)*(-1 if s == 'l' else 1)
HAND0 = {s: palm(T.X, I.get, s) for s in 'lr'}
def retarget(W, X, W0, X0, idx, wide=1., feet=None):
    """W,X = sorgente nel mondo; W0,X0 = sua posa a T; idx = nome UE → indice sorgente (None se manca). Delta mondo rispetto al riposo, con riposi allineati osso per osso."""
    g = lambda n: idx.get(n); D = lambda n: qm(W[:, g(n)], qi(W0[g(n)])); C = {}; out = {}; ID = np.array([0, 0, 0, 1.])
    nxt = {'upperarm_': 'lowerarm_', 'lowerarm_': 'hand_', 'thigh_': 'calf_', 'calf_': 'foot_'}
    for n in sorted((n for n in UE if g(n) is not None), key=lambda n: I[n]):
        s = n[-1]; b = n[:-1]; pc = C.get(T.n[T.par[I[n]]], ID); sd = td = None
        if b in nxt: m = nxt[b]+s; sd, td = X0[g(m)]-X0[g(n)], T.X[I[m]]-T.X[I[n]]
        elif b[:-3] in FING and b[-2] != '3': m = f'{b[:-2]}{int(b[-2])+1}_{s}'; sd, td = X0[g(m)]-X0[g(n)], T.X[I[m]]-T.X[I[n]]
        if b == 'hand_' and g('middle_01_'+s) is not None: C[n] = qm(frame(*palm(X0, g, s)), qi(frame(*HAND0[s])))
        elif b == 'hand_' or b[:-3] in FING and sd is None: C[n] = pc
        elif sd is not None: pc = pc if b not in ('thigh_',) else ID; C[n] = qm(fromto(qr(pc, td), sd), pc)
        else: C[n] = ID
        out[n] = qm(D(n), qm(C[n], T.W[I[n]]))
    hs = (X[:, g('thigh_l')]+X[:, g('thigh_r')])/2; h0 = (X0[g('thigh_l')]+X0[g('thigh_r')])/2; leg = np.mean([np.linalg.norm(X0[g('thigh_'+s)]-X0[g('calf_'+s)])+np.linalg.norm(X0[g('calf_'+s)]-X0[g('foot_'+s)]) for s in 'lr']); k = (SEG('thigh_l', 'calf_l')+SEG('calf_l', 'foot_l'))/leg
    hc = k*(hs-h0)*np.array([1, 1, 1.])+HIPC; c = Clip(np.tile(ID, (len(W), NB, 1)), np.zeros((len(W), 3))); c.p = hc-qr(D('pelvis'), HIPC-T.X[I['pelvis']]); c.put(out)
    side = X[:, g('thigh_l')]-X[:, g('thigh_r')]; yaw = np.arctan2(-side[:, 2], side[:, 0]); Y = np.stack([0*yaw, np.sin(yaw/2), 0*yaw, np.cos(yaw/2)], -1); A, F = {}, {}
    for s in 'lr':
        d = (T.X[I['foot_'+s]]-HIPC)-k*(X0[g('foot_'+s)]-h0); d = d*np.array([wide, 1, 1]); A[s] = hc+k*(X[:, g('foot_'+s)]-hs)+qr(Y, d); F[s] = out['foot_'+s]
    legs(c, A, F); c.yaw = yaw; c.k = k; return c
def mirror(c):
    """scambia destra e sinistra"""
    W, _ = c.fk(); D = qm(W, qi(T.W[None])); M = np.array([1, -1, -1, 1.]); r = c.copy(); r.p = c.p*[-1, 1, 1]; o = {}
    for n in UE: m = n[:-1]+{'l': 'r', 'r': 'l'}[n[-1]] if n[-2:] in ('_l', '_r') else n; o[n] = qm(D[:, I[m]]*M, T.W[I[n]])
    return r.put(o)
def untwist(c, amount=.6):
    """parte della torsione del polso passa all'avambraccio, come in un braccio vero"""
    W, X = c.fk(); o = {}
    for s in 'lr':
        f, h = I['lowerarm_'+s], I['hand_'+s]; d = qm(W[:, h], qi(qm(W[:, f], qm(qi(T.W[f]), T.W[h])))); a = nrm(X[:, h]-X[:, f]); d = np.where(d[:, 3:] < 0, -d, d); ang = 2*np.arctan2((d[:, :3]*a).sum(1), d[:, 3]); ang = (ang+np.pi) % (2*np.pi)-np.pi
        o['lowerarm_'+s] = qm(np.concatenate([a*np.sin(ang*amount/2)[:, None], np.cos(ang*amount/2)[:, None]], -1), W[:, f]); o['hand_'+s] = W[:, h]
    return c.put(o)
_g = {}
def ual(name, t0=0, t1=None, loop=None, wide=1., n=None):
    for lib, path, root in ((1, 'ual1/*/Godot/*.glb', 'Rig'), (2, 'ual2/*/Unreal-Godot/UAL2*.glb', 'Armature')):
        G = _g.get(lib) or _g.setdefault(lib, Glb(glob.glob(SRC+path)[0], root))
        if name in G.an:
            W, X = G.sample(name, t0, t1, n); idx = {u: G.sk.i.get(rig_name(u) if lib == 1 else 'Head' if u == 'head' else u) for u in UE}; c = retarget(W, X, G.sk.W, G.sk.X, idx, wide); c.loop = name.endswith('Loop') if loop is None else loop
            if c.loop: c.q[-1] = c.q[0]; c.p[-1] = c.p[0]
            return untwist(c)
    raise KeyError(name)
def cmu(name, wide=1.):
    s, W, X = _g.get(name) or _g.setdefault(name, read_bvh(SRC+f'cmu/{name}.bvh')); c = retarget(W, X, W[0], X[0], {u: s.i.get(cmu_full(u)) for u in UE}, wide)
    for f in 'lr':       # la suola in appoggio e' piatta: correggi il beccheggio medio del piede
        A = X[:, s.i[cmu_full('foot_'+f)]]; sp = np.append(np.linalg.norm(np.diff(A, axis=0), axis=1), 9)*c.k*FPS; low = (sp < .15) & (A[:, 1] < np.percentile(A[1:, 1], 40)); low[0] = False
        if low.sum() > 5:
            WW, _ = c.fk(); k = I['foot_'+f]; d = qr(qm(WW[:, k], qi(T.W[k])), np.array([0, 0, 1.])); el = np.degrees(np.median(np.arcsin(d[low, 1]))); el *= abs(el) < 15; ax = nrm(np.cross(np.array([0, 1., 0]), d)); print(f'   {name} piede {f}: beccheggio {el:.1f}'); c.put({'foot_'+f: qm(axq(ax, np.full(c.n, el)), WW[:, k])})
    return fingers(untwist(c.at(np.arange(1, c.n))), .55)
def fingers(c, curl, s='lr', thumb=None):
    """curl 0 = mano aperta, .55 rilassata, 1.6 presa, 2 pugno (costante o per fotogramma)"""
    curl = np.broadcast_to(np.asarray(curl, float), (c.n,)); th = curl*.5 if thumb is None else np.broadcast_to(np.asarray(thumb, float), (c.n,))
    for x in s:
        for i, f in enumerate(('index', 'middle', 'ring', 'pinky')):
            for k, a in ((1, 38), (2, 44), (3, 26)): c.q[:, I[f'{f}_0{k}_{x}']] = axq([1, 0, 0], a*curl*(1+.12*i*(curl < 1))-4)
        for k, a in ((1, 14), (2, 22), (3, 30)): c.q[:, I[f'thumb_0{k}_{x}']] = axq([1, 0, 0], a*th)
    return c
def yaw_of(c): _, X = c.fk(); d = X[:, I['thigh_l']]-X[:, I['thigh_r']]; return np.arctan2(-d[:, 2], d[:, 0])
def heading(c, target=0., path=True):
    """toglie traiettoria e direzione: il personaggio cammina sul posto lungo l'asse chiesto (gradi, 0 = avanti)"""
    d = c.p[-1]-c.p[0]; f = np.median(yaw_of(c)); a = np.arctan2(d[0], d[2]) if path else f
    if target is None: target = 90*np.round(np.degrees((a-f+np.pi) % (2*np.pi)-np.pi)/90)       # laterale o all'indietro: conta dove guarda
    q = axq([0, 1, 0], np.degrees(-a)+target); W, X = c.fk(); c.p = qr(q, c.p-c.p[0])+[0, 0, 0]+np.array([0, 1, 0])*c.p[0]; c.put({'pelvis': qm(q, W[:, I['pelvis']])}); return c
def cycle(c, lo=.7, hi=1.6, start=6, target=0., vmin=.6, path=True, end=None, over=8):
    """estrae un ciclo ripetibile dalla registrazione, lo raddrizza e lo chiude con dissolvenza"""
    W, X = c.fk(); rel = np.concatenate([(X[:, I[b]]-c.p) for b in ('foot_l', 'foot_r', 'hand_l', 'hand_r', 'calf_l', 'calf_r')], 1); vel = np.gradient(rel, axis=0)*6; F = np.concatenate([rel, vel], 1); best = (9e9,)
    for m in range(int(lo*FPS), int(hi*FPS)+1):
        for a in range(start, (end or c.n)-m-1):
            if np.hypot(*(c.p[a+m]-c.p[a])[[0, 2]])*FPS < vmin*m: continue
            e = ((F[a]-F[a+m])**2).sum()+((F[a-3]-F[a+m-3])**2).sum()
            if e < best[0]: best = (e, a, m)
    e, a, m = best; o = min(over, a); seg = heading(Clip(c.q[a-o:a+m+1].copy(), c.p[a-o:a+m+1].copy()), target, path); v = (seg.p[-1]-seg.p[o])/m; v[1] = 0; seg.p = seg.p-v*np.arange(-o, m+1)[:, None]; r = Clip(seg.q[o:], seg.p[o:], True); w = np.zeros(m+1); w[m-o:] = smooth(np.arange(o+1)/o, 0, 1); pre = Clip(np.concatenate([seg.q[o:o+m-o], seg.q[:o+1]]), np.concatenate([seg.p[o:o+m-o], seg.p[:o+1]])); r = mix(r, pre, w); r.loop = True; r.q[-1] = r.q[0]; r.p[-1] = r.p[0]
    r.p[:, [0, 2]] -= r.p[:-1, [0, 2]].mean(0); print(f'   ciclo: errore {e:.3f}, da {a} per {m} fotogrammi, v {np.linalg.norm(v)*FPS:.2f} m/s'); r.v = v*FPS; return r
def left0(c):
    """fa partire il ciclo dal contatto del tallone sinistro"""
    st = c.stance['l'][:-1]; on = st > .5; k = [i for i in range(len(on)) if on[i] and not on[i-1]]; k = max(k, key=lambda i: next((j for j in range(1, len(on)) if not on[(i+j) % len(on)]), 99)) if k else 0; s = c.slip, c.low; r = c.at(np.arange(c.n)+k); r.slip, r.low = s; r.q[-1], r.p[-1] = r.q[0], r.p[0]; r.stance = {x: np.append(np.roll(c.stance[x][:-1], -k), np.roll(c.stance[x][:-1], -k)[0]) for x in 'lr'}; return r

# ------------------------------------------------------------------ costruzione a mano
def kf(n, keys, loop=False):
    """curva morbida per chiavi [(t, valore)], t in 0..1 (Catmull-Rom non uniforme; periodica se loop)"""
    k = sorted(keys, key=lambda a: a[0]); t = np.array([a[0] for a in k], float); v = np.array([np.atleast_1d(a[1]) for a in k], float)
    if loop: t = np.concatenate([[t[-1]-1], t, [t[0]+1, t[1 % len(t)]+1]]) if len(t) > 1 else np.array([t[0]-1, t[0], t[0]+1]); v = np.concatenate([v[-1:], v, v[:1], v[1 % len(v):][:1]]) if len(v) > 1 else v[[0, 0, 0]]
    m = np.zeros_like(v)
    if len(t) > 2:
        a = np.diff(v, axis=0)/np.diff(t)[:, None]; m[1:-1] = np.where(a[1:]*a[:-1] > 0, 2*a[1:]*a[:-1]/np.where(np.abs(a[1:]+a[:-1]) < 1e-9, 1, a[1:]+a[:-1]), 0)      # media armonica: niente sorpassi
    x = np.linspace(0, 1, n); x = np.where(x >= 1, 0, x) if loop else x; i = np.clip(np.searchsorted(t, x, 'right')-1, 0, len(t)-2); h = (t[i+1]-t[i])[:, None]; u = ((x-t[i])[:, None]/h).clip(0, 1); r = (2*u**3-3*u**2+1)*v[i]+(u**3-2*u**2+u)*h*m[i]+(3*u**2-2*u**3)*v[i+1]+(u**3-u**2)*h*m[i+1]
    return r[:, 0] if v.shape[1] == 1 else r
def osc(n, k=1, ph=0): return np.sin(2*np.pi*(np.linspace(0, 1, n)*k+ph))
def stand(sec, loop=True, name='Idle_Loop', at=0.):
    """posa ferma di partenza, presa da una clip"""
    c = ual(name, loop=False); n = round(sec*FPS)+1; i = round(at*(c.n-1)); r = Clip(np.repeat(c.q[i:i+1], n, 0), np.repeat(c.p[i:i+1], n, 0), loop); return ground(r, v=(0, 0, 0), planted=True)
def col(a, n): return np.broadcast_to(np.asarray(a, float), (n,)) if np.ndim(a) < 2 else np.asarray(a, float)
def V(n, *a): return np.stack([np.broadcast_to(np.asarray(x, float), (n,)) for x in a], -1)
def body(c, y=0, z=0, x=0, lean=0, twist=0, side=0, pel=.35, head=.5, feet=None, knees=None, flat=True):
    """sposta il bacino e piega il tronco (gradi) tenendo i piedi dove sono (o in feet {s: (x, z, yaw)} con pianta piatta)"""
    n = c.n; W, X = c.fk(); A = {}; F = {}
    for s in 'lr':
        f = I['foot_'+s]; A[s], F[s] = X[:, f], W[:, f]
        if feet: fx, fz, yw = feet[s][:3]; up = feet[s][3] if len(feet[s]) > 3 else 0; pi = feet[s][4] if len(feet[s]) > 4 else 0; q = eul(x=col(pi, n), y=col(yw, n)); F[s] = qm(q, T.W[f]); b = SOLE[s][1]-T.X[f]; A[s] = V(n, fx, up, fz)+V(n, 0, -SOLE[s][1][1], 0)-qr(q, b)+qr(eul(y=col(yw, n)), b*np.array([1, 0, 1])); c.q[:, I['ball_'+s]] = axq([1, 0, 0], -np.maximum(col(pi, n), 0))
    c.move(x=x, y=y, z=z); lean, twist, side = (col(v, n) for v in (lean, twist, side)); par = [('pelvis', pel)]+[(b, (1-pel)/3) for b in ('spine_01', 'spine_02', 'spine_03')]+[('neck_01', -head*.5), ('head', -head*.5)]; O = {}; tot = 0
    for b, k in par: tot += k; O[b] = qm(eul(x=lean*tot, y=twist*(tot if b != 'pelvis' else pel*.6), z=side*tot), W[:, I[b]])
    c.put(O); return legs(c, A, F, None if knees is None else {s: V(n, *knees[s]) for s in 'lr'})
def arm(c, s, pos, fd, pn, pole=None, w=1, curl=None, shrug=0, thumb=None):
    """centro del palmo in pos, dita verso fd, palmo rivolto a pn; w = quanto prende il posto della posa di base"""
    n = c.n; k = 1 if s == 'l' else -1; r = c.copy(); W, X = r.fk()
    if np.any(shrug): r.turn('clavicle_'+s, axq([0, 0, 1], col(shrug, n)*k)); W, X = r.fk()
    fd, pn = nrm(np.broadcast_to(np.asarray(fd, float), (n, 3))), np.broadcast_to(np.asarray(pn, float), (n, 3)); pn = nrm(pn-(pn*fd).sum(-1, keepdims=True)*fd); H = X[:, I['upperarm_'+s]]; A = np.broadcast_to(np.asarray(pos, float), (n, 3))-fd*.085-pn*.028; pole = np.broadcast_to(np.array([.75*k, -1., -.45]) if pole is None else np.asarray(pole, float), (n, 3)); u, l = SEG('upperarm_l', 'lowerarm_l'), SEG('lowerarm_l', 'hand_l'); K, E = two_bone(H, A, u, l, pole)
    U, L, D = (I[b+s] for b in ('upperarm_', 'lowerarm_', 'hand_')); d0, d1 = T.X[L]-T.X[U], T.X[D]-T.X[L]; n0 = np.cross(d0, d1); nn = np.cross(pole, A-H); r.put({'upperarm_'+s: limb(d0, K-H, n0, nn, T.W[U]), 'lowerarm_'+s: limb(d1, E-K, n0, nn, T.W[L]), 'hand_'+s: qm(qm(frame(fd, pn), qi(frame(*HAND0[s]))), T.W[D])}); untwist(r)
    if curl is not None: fingers(r, curl, s, thumb)
    c.q = mix(c, r, w, kids('clavicle_'+s)).q; return c
def tool(c, top, bot, w=1, lead='r', curl=1.75, poles={}):
    """due mani su un manico: la mano `lead` in basso (bot), l'altra in alto (top)"""
    n = c.n; ax = nrm(bot-top)
    for s, P in ((lead, bot), ('l' if lead == 'r' else 'r', top)):
        k = 1 if s == 'l' else -1; _, X = c.fk(); d = nrm(P-X[:, I['upperarm_'+s]]); fd = d-(d*ax).sum(-1, keepdims=True)*ax; pn = np.cross(fd, ax)*k; arm(c, s, P, fd+np.array([-k*.5, 0, 0]), pn, w=w, curl=curl, thumb=1.1, pole=poles.get(s))
    return c
def breathe(c, a=1., k=1):
    """respiro: petto e spalle appena mossi"""
    b = osc(c.n, k)*a; c.turn('spine_02', eul(x=-.8*b)); c.turn('neck_01', eul(x=.7*b)); c.turn('clavicle_l', eul(z=1.1*b)); return c.turn('clavicle_r', eul(z=-1.1*b))

# ------------------------------------------------------------------ export
def write(clips, path):
    N = [{'name': n, 'translation': [float(x) for x in T.lp[i]], 'rotation': [float(x) for x in T.lq[i]], **({'children': k} if (k := [j for j in range(NB) if T.par[j] == i]) else {})} for i, n in enumerate(T.n)]; N.append({'name': 'player', 'children': [0]})
    b = bytearray(); V, Ac, An = [], [], []
    def add(a, ty, mm=False): a = np.asarray(a, '<f4'); V.append({'buffer': 0, 'byteOffset': len(b), 'byteLength': a.nbytes}); b.extend(a.tobytes()); Ac.append({'bufferView': len(V)-1, 'componentType': 5126, 'count': len(a), 'type': ty, **({'min': [float(a.min())], 'max': [float(a.max())]} if mm else {})}); return len(Ac)-1
    for name, c in clips.items():
        ti = add(np.arange(c.n)/FPS, 'SCALAR', True); t2 = add(np.array([0, (c.n-1)/FPS]), 'SCALAR', True); S, Ch = [], []; lq = qm(T.lq, c.q); lp = qr(qi(T.W[0]), c.p-T.X[0])
        for k in range(1, NB):
            q = qn(lq[:, k].copy())
            for i in range(1, len(q)):
                if q[i]@q[i-1] < 0: q[i] = -q[i]
            still = np.abs(q-q[0]).max() < 2e-4; Ch.append({'sampler': len(S), 'target': {'node': k, 'path': 'rotation'}}); S.append({'input': t2 if still else ti, 'output': add(q[[0, 0]] if still else q, 'VEC4'), 'interpolation': 'LINEAR'})
        Ch.append({'sampler': len(S), 'target': {'node': I['pelvis'], 'path': 'translation'}}); S.append({'input': ti, 'output': add(lp, 'VEC3'), 'interpolation': 'LINEAR'}); An.append({'name': name, 'samplers': S, 'channels': Ch})
    j = {'asset': {'version': '2.0', 'generator': 'anims.py'}, 'scene': 0, 'scenes': [{'nodes': [NB]}], 'nodes': N, 'animations': An, 'accessors': Ac, 'bufferViews': V, 'buffers': [{'byteLength': len(b)}]}
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' '*(-len(t) % 4); tmp = path+'.tmp'; open(tmp, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28+len(t)+len(b))+struct.pack('<II', len(t), 0x4E4F534A)+t+struct.pack('<II', len(b), 0x004E4942)+bytes(b)); os.replace(tmp, path)
    tmp = path[:-4]+'.json.tmp'; open(tmp, 'w').write(json.dumps({n: {'duration': round((c.n-1)/FPS, 4), 'speed': round(c.speed, 3), 'loop': bool(c.loop), **({'marks': {k: round(v/FPS, 3) for k, v in c.mark.items()}} if getattr(c, 'mark', None) else {}), **({'root': [round(float(v), 3) for v in c.root]} if hasattr(c, 'root') else {})} for n, c in clips.items()}, indent=1)); os.replace(tmp, path[:-4]+'.json')
    subprocess.run(['node', ROOT+'/tools/models.mjs', path])   # meshopt, see tools/models.mjs

# ------------------------------------------------------------------ provini
SEATS = {'bike': ('motorcycle', 'moto_seat'), 'cycle': ('cycle', 'cycle_seat'), 'tractor': ('tractor', 'seat'), 'drive': ('tractor', 'seat')}
def sheets(clips, out, w=190, h=300, k=8):
    import bpy
    from mathutils import Quaternion, Vector
    os.makedirs(out, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=ROOT+'/public/models/people.glb'); sc = bpy.context.scene; rig = bpy.data.objects['player']; keep = {'player', 'player_mesh', 'outfit_kurta', 'dastar_patiala'}
    for o in list(bpy.data.objects):
        if o.name not in keep: o.hide_render = True
    rig.animation_data_clear(); me = bpy.data.meshes.new('floor'); me.from_pydata([(-3, -3, -.004), (3, -3, -.004), (3, 3, -.004), (-3, 3, -.004), (-3, -3, -.03), (3, -3, -.03), (3, 3, -.03), (-3, 3, -.03)], [], [(0, 1, 2, 3), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)]); f = bpy.data.objects.new('floor', me); f.color = (.35, .5, .3, 1); sc.collection.objects.link(f)
    sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.film_transparent = False; sc.world = bpy.data.worlds.new('w'); sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.15; sc.collection.objects.link(cam); sc.camera = cam
    for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
    veh = {v: None for v in SEATS if any(n.endswith(v) for n in clips)}
    if veh:
        old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=ROOT+'/public/models/vehicles.glb'); new = set(bpy.data.objects)-old
        for v, (a, b) in SEATS.items(): veh[v] = o = bpy.data.objects[a]; p = bpy.data.objects[b].matrix_world.translation; o.location = -p+Vector((0, 0, .5))
        for o in new: o.hide_render = True
    for name, c in clips.items():
        f.location.z = 0
        for v, o in veh.items():
            for x in [o, *o.children_recursive]: x.hide_render = True
        for v, o in veh.items():
            if name.endswith(v):
                for x in [o, *o.children_recursive]: x.hide_render = False
                f.location.z = {'bike': -.35, 'cycle': -.45}.get(v, -.62)
        W, X = c.fk(); S = np.zeros((h*2, w*k, 4), np.float32)
        for a in range(k):
            i = round(a*(c.n-1)/(k if c.loop else k-1)); pel = rig.pose.bones['pelvis']
            for pb in rig.pose.bones: q = c.q[i, I[pb.name]]; pb.rotation_quaternion = Quaternion((q[3], q[0], q[1], q[2])); pb.location = (0, 0, 0)
            d = c.p[i]-T.X[I['pelvis']]; pel.location = pel.bone.matrix_local.to_3x3().inverted() @ Vector((d[0], -d[2], d[1])); bpy.context.view_layer.update(); ch = rig.pose.bones['hand_l'].head; x = X[i, I['hand_l']]; assert (ch-Vector((x[0], -x[2], x[1]))).length < 2e-3, ('FK diverso da Blender', tuple(ch), x, [(b, tuple(rig.pose.bones[b].head), X[i, I[b]].round(3)) for b in ('pelvis', 'spine_03', 'upperarm_l')])
            for r, (loc, rot) in enumerate((((5, -.15, .93), (np.pi/2, 0, np.pi/2)), ((1.7, -4.7, 1.15), (1.523, 0, .347)))):
                cam.location = Vector(loc)+Vector((0, 0, f.location.z*.5)); cam.rotation_euler = rot; sc.render.filepath = out+'/_.png'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(out+'/_.png', check_existing=False); b = np.empty(w*h*4, np.float32); im.pixels.foreach_get(b); bpy.data.images.remove(im); S[h*(1-r):h*(2-r), w*a:w*(a+1)] = b.reshape(h, w, 4)
        im = bpy.data.images.new('s', w*k, h*2); im.pixels.foreach_set(S.ravel()); im.filepath_raw = f'{out}/{name}.png'; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)

# ------------------------------------------------------------------ le clip
CLIPS = {}
def clip(f): CLIPS[f.__name__] = f; return f
def gait(c, **k): return left0(ground(c, **k))
def even(c):
    """passo destro = passo sinistro: media fra il ciclo e il suo specchio mezzo giro dopo (le registrazioni zoppicano: un piede appoggia piu' a lungo)"""
    v = c.v; c.p[:, 0] -= c.p[:-1, 0].mean(); m = mirror(c); m.loop = True; r = mix(c, m.at(np.arange(c.n)+(c.n-1)/2), .5); r.loop = True; r.v = np.array([0., v[1], v[2]]); r.q[-1], r.p[-1] = r.q[0], r.p[0]; return r
def mocap(f, wide=.3, lo=.55, hi=1.5, target=0., **k): c = cycle(cmu(f, wide), lo, hi, target=target, **k); c = c if target is None else even(c); return gait(fingers(c, .8) if lo < .7 else c, v=c.v)
def still(c, **k): return ground(c, v=(0, 0, 0), **k)
def cached(f):
    m = {}
    def g(*a): return (m[a] if a in m else m.setdefault(a, f(*a))).copy()
    return g
def take(name, t0, t1, wide=.3, yaw=0.):
    """tratto di registrazione CMU (secondi), girato perche' all'inizio guardi avanti, partenza sopra l'origine"""
    k = (name, wide); c = _t.get(k) or _t.setdefault(k, cmu(name, wide)); c = c.at(np.arange(round(t0*FPS), round(t1*FPS)+1)); W, _ = c.fk(); q = axq([0, 1, 0], yaw-np.degrees(np.median(np.unwrap(yaw_of(c)[:8])))); o = c.p[0]*[1, 0, 1]; c.p = qr(q, c.p-o); return c.put({'pelvis': qm(q, W[:, I['pelvis']])})
_t = {}
FEET = {'l': (.115, .03, 9), 'r': (-.115, -.03, -11)}
def rest(sec, loop=True, feet=FEET, breath=.7):
    """in piedi, rilassato: colonna naturale del modello, braccia lungo i fianchi, piedi composti"""
    n = round(sec*FPS)+1; c = Clip(np.tile([0, 0, 0, 1.], (n, NB, 1)), np.tile(T.X[I['pelvis']]+[0, -.012, -.01], (n, 1)), loop); fingers(c, .6)
    for s, k in (('l', 1), ('r', -1)): c.turn('upperarm_'+s, eul(z=-27*k, x=3)); c.turn('lowerarm_'+s, eul(x=-13, z=-3*k)); c.turn('hand_'+s, eul(z=-4*k))
    body(c, lean=2, feet=feet); return breathe(c, breath, max(1, round(sec/3))) if breath and loop else c
def plant(c, feet=FEET, **k):
    """tronco e braccia registrati sopra piedi fermi: scivolamento zero, stessa posa di partenza dell'idle"""
    _, X = c.fk(); m = (X[:, I['foot_l']]+X[:, I['foot_r']])/2; c.p[:, [0, 2]] -= np.median(m, 0)[[0, 2]]-[0, -.016]; c.p[:, 2] -= .03; c.p[:, 1] += T.X[I['pelvis'], 1]-.014-np.percentile(c.p[:, 1], 90); return body(c, feet=feet, **k)
def palmof(c, s):
    """(centro del palmo, verso delle dita, normale del palmo, polo del gomito) attuali"""
    W, X = c.fk(); h = I['hand_'+s]; q = qm(W[:, h], qi(T.W[h])); fd = qr(q, nrm(HAND0[s][0])); n = HAND0[s][1]; n = nrm(n-(n@nrm(HAND0[s][0]))*nrm(HAND0[s][0])); pn = qr(q, n); H = X[:, I['upperarm_'+s]]; return X[:, h]+fd*.085+pn*.028, fd, pn, X[:, I['lowerarm_'+s]]-(H+X[:, h])/2
def grip(c, s, w=1, fd=None, pn=None, off=None, to=None, wt=1., curl=None, thumb=None, pole=None):
    """tiene la traiettoria registrata della mano ma ne corregge presa e arrivo: off = scarto, to = bersaglio con peso wt"""
    P, f, n, E = palmof(c, s); m = c.n
    if off is not None: P = P+off
    if to is not None: u = np.broadcast_to(np.asarray(wt, float), (m,))[:, None]; P = P*(1-u)+np.asarray(to, float)*u
    return arm(c, s, P, f if fd is None else fd, n if pn is None else pn, pole=nrm(E)+(np.array([.2*(1 if s == 'l' else -1), -.25, -.1]) if pole is None else np.asarray(pole, float)), w=w, curl=curl, thumb=thumb)
def alive(c, a=1.):
    """peso che passa da una gamba all'altra, testa che si guarda intorno, braccia che seguono in ritardo"""
    n = c.n; s1 = osc(n)+.25*osc(n, 2, .3); body(c, x=.018*a*s1, y=-.003*np.abs(s1), side=-1.3*a*s1, twist=1.6*osc(n, 1, .2)*a, lean=.6*osc(n, 2, .1), pel=.5); c.turn('neck_01', eul(y=5*a*(osc(n, 1, .6)+.4*osc(n, 2, .15)), x=1.2*osc(n, 1, .4))); c.turn('head', eul(y=4*a*osc(n, 1, .57), z=1.2*osc(n, 1, .3)))
    for s, k in (('l', 1), ('r', -1)): c.turn('upperarm_'+s, eul(x=1.4*osc(n, 1, .1+.2*(k > 0)), z=.8*osc(n, 2, .2))); c.turn('lowerarm_'+s, eul(x=-1.8*osc(n, 2, .05+.3*(k > 0))))
    return c
def standing(name, t0, t1, lo, hi, **k):
    """attesa registrata, chiusa dove la posa torna simile a se stessa"""
    return cycle(take(name, t0, t1), lo, hi, start=20, vmin=0, path=False, over=20, **k)
def gaze(c, pitch=0., w=1.):
    """riporta lo sguardo medio all'altezza chiesta (gradi, + = in basso) lasciando i movimenti piccoli"""
    W, _ = c.fk(); d = qr(qm(W[:, I['head']], qi(T.W[I['head']])), np.array([0, 0, 1.])); now = np.degrees(np.median(np.arcsin(np.clip(-d[:, 1], -1, 1)))); ax = lambda k: qr(eul(y=np.degrees(yaw_of(c))), np.array([1., 0, 0])); a = (pitch-now)*np.broadcast_to(np.asarray(w, float), (c.n,))
    for b in ('neck_01', 'head'): W, _ = c.fk(); c.put({b: qm(axq(ax(0), a/2), W[:, I[b]])})
    return c
@clip
def idle(): return gaze(plant(standing('139_02', 0, 7.8, 4.5, 6.8), z=-.05, y=.01), 3)
def sway(c, sec):
    """avanti e indietro lungo un tratto quasi fermo: ciclo sempre chiuso, senza dissolvenze"""
    r = c.at((c.n-1)*(1-np.cos(2*np.pi*np.linspace(0, 1, round(sec*FPS)+1)))/2); r.loop = True; return r
def unyaw(c, k=1.):
    """toglie (in parte) la rotazione del bacino: chi ha i piedi fermi non si volta di spalle"""
    y = np.degrees(np.unwrap(yaw_of(c))); W, _ = c.fk(); return c.put({'pelvis': qm(axq([0, 1, 0], -k*y), W[:, I['pelvis']])})
@clip
def idle_b(): return gaze(plant(unyaw(sway(take('137_28', 17.6, 20.2), 6), .7)), 2)
def over(c, spine=1.):
    """busto della clip su gambe composte"""
    r = rest((c.n-1)/FPS, c.loop, breath=0); a = mix(r, c, 1, [k for k in UPPER if not T.n[k].startswith('spine')]); return mix(a, c, spine, [I['spine_01'], I['spine_02'], I['spine_03']])
def ends(c, a=.2, b=.2):
    """parte e finisce nella posa di riposo"""
    t = c.t(); r = rest((c.n-1)/FPS, False); return mix(mix(r, c, smooth(t, 0, a) if a else 1), r, smooth(t, 1-b, 1) if b else 0)
@cached
def walk_(): return mocap('137_29', lo=.8)
@clip
def walk(): return walk_()
def transit(t0, t1, stop, src='137_29'):
    """partenza / arresto registrati (stesso cammino di walk), agganciati al contatto sinistro di walk; root = avanzamento in metri, lo mette il gioco"""
    c = take(src, t0, t1); d = c.p[c.n//2 if stop else -1]-c.p[0]; q = axq([0, 1, 0], -np.degrees(np.arctan2(d[0], d[2]))); W, _ = c.fk(); c.p = qr(q, c.p); c.put({'pelvis': qm(q, W[:, I['pelvis']])}); ground(c, v=(0, 0, 0)); w = walk_(); X = c.fk()[1]-c.p[:, None]; Y = w.fk()[1]-w.p[:, None]; e = ((X[1:, 1:]-Y[0, 1:])**2).sum((1, 2))+((X[:-1, 1:]-Y[-2, 1:])**2).sum((1, 2)); lo, hi = (3, min(75, c.n-25)) if stop else (c.n-40, c.n-2); k = 1+lo+int(np.argmin(e[lo:hi])); print(f'   aggancio a {k}/{c.n}, errore {e[k-1]:.3f}')
    c = c.at(np.arange(k, c.n) if stop else np.arange(k+1)); n = c.n; r = gauss(c.p[:, 2], 5, False); o = 8; v = w.speed/FPS
    d = np.diff(r); f = 1-smooth(np.arange(n-1) if stop else np.arange(n-1)[::-1], 0, o*2); r = np.append(0, np.cumsum(d*(1-f)+v*f)); r0 = gauss(c.p[:, 2], 5, False)
    c.p[:, 2] = c.p[:, 2]-r0; c.p[:, 0] -= gauss(c.p[:, 0], 8, False); i = np.arange(n); g = w.at(i if stop else i-(n-1)); g.loop = False; u = 1-smooth(i, 0, o) if stop else smooth(i, n-1-o, n-1); c = mix(c, g, u); z = rest((n-1)/FPS, False); c = mix(c, z, smooth(i, n-14, n-1) if stop else 1-smooth(i, 0, 10), UPPER); c.p[:, 2] += r; ground(c, v=(0, 0, 0)); c.p[:, 2] -= r; c.root = r; c.speed = w.speed; return nofloor(c)
@clip
def walk_start(): return transit(.55, 3.4, False)
@clip
def walk_stop(): return transit(0, 2.36, True, '16_33')
@clip
def walk_stop_r(): c = walk_stop(); r = mirror(c); r.loop = False; r.root = c.root; r.speed = c.speed; return r
@clip
def jog(): return mocap('104_04')
@clip
def run(): return mocap('104_37')
@clip
def walk_f():
    c = even(cycle(cmu('137_24', wide=.1), .75, 1.5)); w = walk_(); w = w.at(np.linspace(0, w.n-1.0001, c.n)); c = left0(ground(c, v=c.v)); c = mix(c, w, 1, kids('clavicle_l')+kids('clavicle_r')); c.loop = True; W, X = c.fk()
    for s, k in (('l', 1), ('r', -1)): c.turn('upperarm_'+s, eul(z=3*k)); c.turn('lowerarm_'+s, eul(x=-9)); c.turn('hand_'+s, eul(z=8*k))
    c.q[-1], c.p[-1] = c.q[0], c.p[0]; st = c.resize(1.067); return gait(st)
@clip
def jog_f():
    c = even(cycle(cmu('104_04', wide=0), .55, 1.2)); c.turn('pelvis', eul(y=4*osc(c.n, 1, .1), z=2.5*osc(c.n, 1, .3))); c.turn('spine_02', eul(y=-6*osc(c.n, 1, .1), z=-3*osc(c.n, 1, .3), x=-3))
    for s, k in (('l', 1), ('r', -1)): c.turn('upperarm_'+s, eul(z=-5*k)); c.turn('lowerarm_'+s, eul(x=-12)); c.turn('hand_'+s, eul(x=14))
    v = c.v; return gait(fingers(c, .45), v=v)
@clip
def walk_back():
    """camminata vera a ritroso nel tempo (punta prima, poi tallone), passo piu' corto"""
    w = walk_(); w = w.at(np.arange(w.n)[::-1]); w = mix(rest((w.n-1)/FPS, breath=0), w, .72); w.q[-1], w.p[-1] = w.q[0], w.p[0]; return gait(w.resize(1.3))
@cached
def side_(): return mocap('141_33', lo=.7, wide=.8, target=None)
@clip
def strafe_l(): return side_() if side_().dx > 0 else gait(mirror(side_()))
@clip
def strafe_r(): return side_() if side_().dx < 0 else gait(mirror(side_()))
def turning(name, t0, t1, sec=1.):
    """giro sul posto registrato: piedi bloccati nel mondo, poi si toglie la rotazione media, che la mette il gioco (90 gradi/s)"""
    c = ground(take(name, t0, t1), v=(0, 0, 0)); y = np.unwrap(yaw_of(c)); t = np.arange(c.n)/FPS; best = (9e9,)
    for m in range(40, 75):
        for a in range(10, c.n-m-1):
            if abs(abs(y[a+m]-y[a])-np.pi/2) > .12: continue
            d = Clip(c.q[[a, a+m]], c.p[[a, a+m]]); d.put({'pelvis': qm(axq([0, 1, 0], -np.degrees(y[[a, a+m]])), d.fk()[0][:, 0+I['pelvis']])}); _, X = d.fk(); X = X-d.p[:, None]; e = ((X[0]-X[1])**2).sum()
            if e < best[0]: best = (e, a, m)
    e, a, m = best; w = np.degrees(y[a+m]-y[a])/m; o = 8; i = np.arange(a-o, a+m+1); g = Clip(c.q[i].copy(), c.p[i].copy()); _, X = g.fk(); mid = (X[o:, I['foot_l']]+X[o:, I['foot_r']]).mean(0)/2*[1, 0, 1]; q = axq([0, 1, 0], -((np.degrees(y[a:a+m+1])-w*np.arange(m+1)).mean()+w*(i-a))); W, _ = g.fk(); g.p = qr(q, g.p-mid); g.put({'pelvis': qm(q, W[:, I['pelvis']])}); r = Clip(g.q[o:], g.p[o:], True); u = np.zeros(m+1); u[m-o:] = smooth(np.arange(o+1)/o, 0, 1); pre = Clip(np.concatenate([g.q[o:m], g.q[:o+1]]), np.concatenate([g.p[o:m], g.p[:o+1]])); r = mix(r, pre, u); r.loop = True; r.q[-1], r.p[-1] = r.q[0], r.p[0]; print(f'   giro: errore {e:.3f}, {w*FPS:.0f} gradi/s registrati'); return nofloor(r.resize(sec))
@clip
def turn_l(): return turning('69_16', 0, 8.2)
@clip
def turn_r(): return turning('69_18', 1.2, 8)
def nofloor(c): P = points(c); lo = np.maximum(-np.minimum(P['l'][..., 1].min(1), P['r'][..., 1].min(1)), 0); g = gauss(lo, .8, c.loop); return c.move(y=np.maximum(lo, g))
def leap(name, t0, t1, w, loop=False):
    """le clip di salto della libreria sono da eroe: qui si attenuano verso la posa in piedi; l'altezza la da' il gioco"""
    c = ual(name, t0, t1, loop=loop); c.p[:, [0, 2]] = 0; c.p[:, 1] = np.minimum(c.p[:, 1], T.X[I['pelvis'], 1]*.985); r = rest((c.n-1)/FPS, loop, breath=0); return mix(r, c, w)
@clip
def jump_start(): c = leap('Jump_Start', .0, .36, .5); return nofloor(ends(c, .3, 0))
@clip
def jump_air(): return nofloor(leap('Jump_Loop', 0, None, .5, True))
@clip
def jump_land(): c = leap('Jump_Land', .0, .8, .55); c = c.resize(.6); return nofloor(ends(c, 0, .5))
@clip
def jump(): a = jump_start(); b = jump_air(); d = jump_land(); return nofloor(cat(a.at(np.linspace(2, a.n-1, 8)), Clip(b.q[:12], b.p[:12]), d.at(np.linspace(0, d.n-1, 15)), over=5)).resize(.8)
@clip
def crouch_idle(): return still(ual('Crouch_Idle_Loop'), planted=True)
@clip
def crouch_walk():
    """passo basso, busto non orizzontale, mani sulle ginocchia"""
    c = gait(ual('Crouch_Fwd_Loop', wide=.5)); v = c.speed; body(c, y=.10, lean=-20, pel=.4, head=.6); c = onknee(onknee(c, 'l', .85, .14), 'r', .85, .14); c.speed = v; return c
SQ = {'l': (.17, .10, 24), 'r': (-.17, .10, -24)}
def squatting(sec, w=1., loop=True, feet=SQ, lean=38., hands=True, dy=0.):
    """accovacciato a pianta piatta; w = quanto e' sceso (per fotogramma)"""
    c = rest(sec, loop, breath=0); n = c.n; w = col(w, n); f = {s: tuple(FEET[s][i]*(1-w)+feet[s][i]*w for i in range(3)) for s in 'lr'} if loop else feet; bow = np.sin(np.pi*w)*14
    body(c, y=(.30+dy-c.p[0, 1])*w, z=-.17*w+.10*(1-w)*(not loop)*np.minimum(w*0+1, 1), lean=lean*w+bow, pel=.45, head=.75, feet=f, knees={'l': (.42, .35-.2*(1-w), 1), 'r': (-.42, .35-.2*(1-w), 1)})
    if hands:
        for s, k in (('l', 1), ('r', -1)): arm(c, s, V(n, k*.05, .47+.55*(1-w), .47-.03*k), [-k*.55, -.55, .6], [-k*.35, -.75, -.4], pole=[k*.9, -.35, -.1], curl=.6, w=smooth(w, .25, .95))
    return c
@clip
def squat(): return breathe(squatting(3, 1+.004*osc(91)), .6)
@clip
def squat_down():
    """discesa registrata (CMU 22_14), che finisce nella posa a pianta piatta di squat"""
    c = squatting(1.2, smooth(np.linspace(0, 1, 37), .05, 1), False); r = plant(take('22_14', .95, 1.75)).resize(1.2); f = squatting(1.2, 1., False); t = c.t(); c = mix(c, r, smooth(t, .05, .3)*(1-smooth(t, .4, .85)), UPPER); return mix(c, f, smooth(t, .85, 1))
@clip
def squat_up(): c = squat_down(); return c.at(np.arange(c.n)[::-1])
@cached
def seated(): c = ual('Sitting_Idle_Loop').resize(3.3); c.p[:] = [0, .545, 0]; c = breathe(body(c, feet={'l': (.13, .40, 8), 'r': (-.13, .36, -9)}), .8); c.turn('neck_01', eul(y=5*osc(c.n))); return c
@clip
def sit_chair(): return seated()
def sitting(t0, t1, up=False):
    """seduta registrata (CMU 143_18); radice sul posto a sedere: in piedi si sta 0,38 m davanti"""
    c = unyaw(take('143_18', t0, t1), .8); n = c.n; t = c.t(); a, b = (0, -1) if up else (-1, 0); d = c.p-c.p[a]; c.p = np.stack([d[:, 0]*.5, .545+d[:, 1]*(T.X[I['pelvis'], 1]-.012-.545)/d[b, 1], .38*np.clip(d[:, 2]/d[b, 2], -.12, 1.25)], -1); body(c, feet={'l': (.13, .40, 8), 'r': (-.13, .36, -9)}); s = seated(); s = Clip(np.repeat(s.q[:1], n, 0), np.repeat(s.p[:1], n, 0)); z = rest((n-1)/FPS, False); z.p[:, 2] = .38; body(z, feet={'l': (.13, .40, 8), 'r': (-.13, .36, -9)}); u = smooth(t, .7, 1); v = 1-smooth(t, 0, .2)
    if up: u, v = 1-smooth(t, 0, .3), smooth(t, .8, 1)
    c = mix(mix(c, s, u), z, v); return body(c, feet={'l': (.13, .40, 8), 'r': (-.13, .36, -9)})
@clip
def sit_down(): return sitting(.35, 2.05)
@clip
def stand_up(): return sitting(2.35, 3.35, True).resize(1.25)
@cached
def crosslegged():
    """a gambe incrociate per terra; schiena, collo e testa si muovono come nell'attesa registrata"""
    c = idle(); n = c.n; r = rest((n-1)/FPS, breath=0); k = [I[b] for b in ('spine_01', 'spine_02', 'spine_03', 'neck_01', 'head')]; c.q = mix(r, c, 1, k).q; c.p[:] = [0, .125, 0]; body(c, lean=7, pel=-.4, head=.4, feet=FEET); A = {'l': V(n, -.10, .075, .27), 'r': V(n, .10, .065, .36)}
    F = {s: qm(qm(frame([-k*.85, -.18, .15], [k*.05, .45, .9]), qi(frame([0, 0, 1], [0, 1, 0]))), T.W[I['foot_'+s]])*np.ones((n, 1)) for s, k in (('l', 1), ('r', -1))}; c.loop = True; return legs(c, A, F, {'l': [1, .12, .42], 'r': [-1, .12, .42]})
def onknee(c, s, w=1, up=.085):
    k = 1 if s == 'l' else -1; _, X = c.fk(); return arm(c, s, X[:, I['calf_'+s]]+np.array([-k*.05, up, -.03]), [k*.1, -.35, .9], [0, -1, -.2], pole=[k*.9, -.5, -.4], curl=.6, w=w)
@clip
def sit_ground(): return onknee(onknee(crosslegged(), 'l'), 'r')
@clip
def eat():
    """langar: la destra spezza la roti nella thali posata davanti (palmo a y 0,10, z 0,50) e porta il boccone alla bocca, due volte; la sinistra regge il bordo"""
    c = crosslegged().resize(6); n = c.n; K = lambda *k: kf(n, k, True); u = K((0, 0), (.12, 0), (.22, 1), (.29, 1), (.40, 0), (.56, 0), (.67, 1), (.75, 1), (.88, 0)); c.turn('spine_01', eul(x=17-9*u)); c.turn('neck_01', eul(x=6*(1-u)-3)); W, X = c.fk(); h = I['head']; m = X[:, h]+qr(qm(W[:, h], qi(T.W[h])), np.array([-.02, -.075, .175]))
    P = K((0, (-.12, .115, .47)), (.05, (-.09, .10, .51)), (.10, (-.13, .105, .47)), (.40, (-.10, .13, .45)), (.45, (-.12, .10, .50)), (.50, (-.08, .105, .47)), (.55, (-.12, .10, .49)), (.88, (-.10, .13, .46))); v = u[:, None]; way = np.array([-.05, .02, .07])*np.sin(np.pi*u)[:, None]; onknee(c, 'l'); arm(c, 'l', V(n, .17, .105, .44), [-.45, -.35, .8], [-.5, -.8, -.2], pole=[.9, .1, -.4], curl=.5, w=1)
    return arm(c, 'r', P*(1-v)+m*v+way, V(n, .35+.35*u, -.75+1.05*u, .6-.5*u), V(n, .1+.25*u, -.65+.35*u, -.7), pole=[-.9, -.45, -.1], curl=.75+.35*np.clip(u*3, 0, 1), thumb=1.)
@clip
def tie_dastar():
    """in piedi: la sinistra ferma il capo della stoffa alla bocca, la destra comincia; cinque giri che salgono strato su strato passandosi la stoffa davanti e dietro; rimbocco sulla fronte; lisciata a due mani. Corpo da CMU 139_02, braccia a mano"""
    b = idle(); n = 271; c = b.at(np.arange(n) % (b.n-1)); c.loop = False; t = np.arange(n)/FPS; a, T_, N = 1.5, 1.05, 5; e = a+N*T_; ph = np.clip((t-a)/T_, 0, N); on = smooth(t, a-.3, a)*(1-smooth(t, e, e+.3)); u = ph*2*np.pi
    c.turn('neck_01', eul(x=-3*on+5*smooth(t, e, e+.4)*(1-smooth(t, 8.4, 8.9)), y=-7*np.sin(u)*on, z=5*np.sin(u+.6)*on)); c.turn('spine_03', eul(y=5*np.sin(u+.4)*on)); W, X = c.fk(); h = I['head']; R = qm(W[:, h], qi(T.W[h])); L = lambda v: X[:, h]+qr(R, np.asarray(v, float)*np.ones((n, 3))); lay = .085+.075*np.clip(ph/N, 0, 1)+.02*np.sin(ph*np.pi)
    for s, k in (('r', -1), ('l', 1)):
        g = u if k < 0 else u+np.pi*smooth(t, a-.9, a); f = (1-np.cos(g))/2             # f: 0 davanti, 1 dietro
        th = np.pi*(.06+.80*f); rad = .155+.05*np.maximum(-np.sin(g), 0); ring = np.stack([k*rad*np.sin(th)*.95+k*.015, lay+.02*np.maximum(-np.sin(g), 0), .03+rad*np.cos(th)*1.1], -1)
        start = np.array([.02, -.055, .20]) if s == 'l' else np.array([-.16, .02, .17]); tuck = np.array([k*.035, .125, .195]); sm = kf(n, [(0, (k*.05, .15, .19)), ((e+.95)/9, (k*.05, .15, .19)), ((e+1.45)/9, (k*.165, .15, .04)), ((e+1.6)/9, (k*.16, .15, .05)), ((e+1.7)/9, (k*.05, .185, .17)), ((e+2.2)/9, (k*.15, .16, -.02)), (1, (k*.15, .16, -.02))])
        P = ring*(smooth(t, a-1., a-.6)*(1-smooth(t, e, e+.3)))[:, None]; w0 = (1-smooth(t, a-1., a-.6))[:, None]; w1 = smooth(t, e, e+.3)[:, None]; w2 = smooth(t, e+.75, e+1)[:, None]; P = P+start*w0+w1*(tuck+np.stack([0*t, .006*np.sin(t*22), -.008*np.abs(np.sin(t*11))], -1))*(1-w2)+w1*w2*sm
        out = P*[1, 0, 1]-[0, 0, .02]; pn = -nrm(out)+[0, -.05, 0]; tan = np.cross([0, 1., 0], nrm(out))*-k; fd = nrm(tan*.75+[0, .75, 0]); fd = nrm(fd*(1-.6*w1)+np.array([-k*.35, .85, -.1])*.6*w1)
        c = arm(c, s, L(P), qr(R, fd), qr(R, pn), pole=[k*1., -.45, .15], w=smooth(t, 0, .7)*(1-smooth(t, 8.4, 9.)), curl=.95-.65*w2[:, 0]*w1[:, 0], thumb=.9-.5*w2[:, 0], shrug=9*on)
    c.mark = {'wrap_start': round(a*FPS), 'wrap_end': round(e*FPS), 'tuck': round((e+.3)*FPS), 'smooth': round((e+1)*FPS), 'hands_leave': round(8.4*FPS)}; return c
@clip
def pooni():
    """due mani tengono la stoffa tesa all'altezza del petto: strappo leggero, mani che si uniscono per piegare, di nuovo tesa"""
    c = idle().resize(4); n = c.n; K = lambda *k: kf(n, k, True); g = K((0, .33), (.08, .37), (.13, .34), (.18, .38), (.26, .36), (.46, .06), (.56, .05), (.66, .10), (.90, .33)); y = K((0, 1.17), (.26, 1.17), (.46, 1.24), (.56, 1.19), (.90, 1.16)); z = K((0, .38), (.26, .37), (.46, .33), (.56, .34), (.90, .38)); c.turn('spine_02', eul(x=3)); c.turn('neck_01', eul(x=9)); fold = K((0, 0), (.30, 0), (.46, 1), (.58, 1), (.75, 0))
    for s, k in (('l', 1), ('r', -1)): arm(c, s, V(n, k*g, y+k*.035*fold, z+k*.02*fold), V(n, -k*.35, .15, 1), V(n, -k*.75, -.55+.3*fold, 0), pole=[k*.5, -1., -.4], curl=1.45, thumb=1.2)
    return c
# --- mezzi: la radice e' sempre quella di guida, 0,5 m sotto il nodo del sedile; il terreno sta sotto lo zero
def hold(c, s, P, w=1, bar=(1, 0, 0), curl=1.5):
    """mano chiusa su un manubrio che corre lungo `bar`"""
    k = 1 if s == 'l' else -1; return arm(c, s, np.asarray(P, float)+[0, .022, 0], [-k*.15, -.35, .92], [0, -.93, -.35], pole=[k*.75, -.8, -.45], w=w, curl=curl, thumb=.95)
@clip
def drive():
    """mani sulla corona del volante del trattore (0, .74, .54), piedi sulle pedane"""
    c = seated().resize(3); n = c.n; c.p[:] = [0, .555, 0]; w = osc(n)*7; body(c, lean=9+.4*osc(n, 6), feet={'l': (.29, .60, 10, -.055), 'r': (-.29, .60, -10, -.055)}); C = np.array([0, .74, .54]); U = np.array([1, 0, 0]); R = np.array([0, .62, .785])
    for s, k in (('l', 1), ('r', -1)): g = np.radians(w)+(np.radians(14) if k > 0 else np.pi-np.radians(14)); rim = C+(U*np.cos(g)[:, None]+R*np.sin(g)[:, None])*.2; arm(c, s, rim+np.array([0, .012, 0]), [-k*.45, -.12, .9], [-k*.55, -.75, -.1], pole=[k*.8, -.8, -.5], curl=1.35, thumb=.9)
    return gaze(c, 8)
MOTO = dict(g=-.35, y=.60, bar=(.33, .69, .60), foot=(.185, .08, 6, -.02), over=(-.40, .60))
CYCLE = dict(g=-.45, y=.60, bar=(.271, .54, .485), foot=None, over=(-.36, .42))
def crank(a, s):
    """piede sul pedale: angolo della pedivella destra a (radianti), la sinistra e' opposta"""
    k = 1 if s == 'l' else -1; a = np.asarray(a, float)+(np.pi if k > 0 else 0); pi = 8-14*np.cos(a-.6); return k*.143, .215+.165*np.cos(a)-.13, k*4, -.149+.165*np.sin(a), pi
def riding(n, M, a=None, lean=6.):
    """a = angolo della pedivella (bici) o None (pedane fisse)"""
    r = seated().resize(3); c = Clip(r.q[np.arange(n) % (r.n-1)], np.tile([0, M['y'], -.02], (n, 1)), True); f = {s: crank(a, s) for s in 'lr'} if a is not None else {s: (k*M['foot'][0], M['foot'][1], k*M['foot'][2], M['foot'][3]) for s, k in (('l', 1), ('r', -1))}
    side = np.zeros(n) if a is None else np.sin(np.asarray(a)+np.pi/2)*0+2.2*np.sin(a); body(c, x=-.012*side/2.2, side=side, lean=lean, pel=.5, head=.75, feet=f)
    for s, k in (('l', 1), ('r', -1)): hold(c, s, np.array(M['bar'])*[k, 1, 1])
    return c
@clip
def ride_bike(): c = riding(91, MOTO); return breathe(c, .7)
@clip
def pedal_cycle():
    """un giro di pedali in 1,2 s; la pedivella destra parte a -28,6 gradi come nel modello e gira in avanti"""
    n = 37; c = riding(n, CYCLE, -.5-2*np.pi*np.linspace(0, 1, n), 7.); c.q[-1], c.p[-1] = c.q[0], c.p[0]; return c
def straddle(M, sec, end):
    """dal lato sinistro: mani al manubrio, la gamba destra passa dietro la sella, piede a terra, poi in sella coi piedi sulle pedane"""
    b = idle().resize(5); n = round(sec*FPS)+1; c = Clip(b.q[:n].copy(), b.p[:n].copy()); K = lambda *k: kf(n, k); t = np.linspace(0, 1, n); g = M['g']; st = g+.955; oz, oy = M['over']; y = M['y']; low = min(y, g+.93)
    c.p = K((0, (.50, st, .06)), (.14, (.49, st-.01, .08)), (.34, (.40, st+.01, .10)), (.50, (.22, st+.03, .08)), (.66, (.05, max(low, st-.04), .02)), (.80, (0, y+.01, -.01)), (1, (0, y, -.02)))
    e = end.at(np.zeros(1)); F = {}; _, X = e.fk()
    for s in 'lr': f = crank(-.5, s) if M['foot'] is None else ((1 if s == 'l' else -1)*M['foot'][0], M['foot'][1], (1 if s == 'l' else -1)*M['foot'][2], M['foot'][3], 0); F[s] = [float(v) for v in f]
    L = [(.60, g, .10, 4, 0)]*1; r0 = (.38, .02, -12, g, 0); lr = (-.30, .06, -10, g, 0); l0 = (.36, .10, 6, g, 0); l1 = (F['l'][0]+.10, (F['l'][1]+.10)/2, 6, max(g+.12, (g+F['l'][3])/2+.05), 8)
    R = K((0, r0), (.18, r0), (.27, (.40, -.18, -14, g+.10, 40)), (.38, (.36, oz-.02, -20, oy-.18, 62)), (.47, (.10, oz, -14, oy+.03, 50)), (.55, (-.18, oz+.06, -12, oy-.05, 40)), (.66, (-.32, -.06, -10, g+.12, 14)), (.72, lr), (.86, lr), (.93, ((lr[0]+F['r'][0])/2-.06, (lr[1]+F['r'][1])/2, -8, max(g+.10, (g+F['r'][3])/2+.05), 6)), (1, F['r'])); l = K((0, l0), (.74, l0), (.81, l1), (.88, F['l']), (1, F['l']))
    sw = K((0, 0), (.2, .15), (.40, 1), (.52, .9), (.70, .1), (1, 0)); body(c, lean=13*smooth(t, 0, .25)+17*sw, side=-17*sw, twist=-10*sw, pel=.62, head=.8, feet={'l': tuple(l.T), 'r': tuple(R.T)}, knees={'l': (.12, 0, 1), 'r': K((0, (-.1, 0, 1)), (.2, (-.15, -.1, 1)), (.36, (-.5, -.8, .5)), (.5, (-.6, -.5, .6)), (.68, (-.2, 0, 1)), (1, (-.15, 0, 1))).T})
    B = np.array(M['bar']); _, X = c.fk(); hold(c, 'l', B, w=smooth(t, .03, .16), curl=.5+1.*smooth(t, .13, .18)); hold(c, 'r', B*[-1, 1, 1], w=smooth(t, .20, .40), curl=.4+1.1*smooth(t, .37, .43)); E_ = Clip(np.repeat(e.q, n, 0), c.p); c = mix(c, E_, smooth(t, .80, 1), UPPER); c.mark = {'hand_l': round(.16*(n-1)), 'hand_r': round(.40*(n-1)), 'foot_r_leaves_ground': round(.18*(n-1)), 'foot_r_over_seat': round(.47*(n-1)), 'foot_r_ground_right': round(.72*(n-1)), 'seated': round(.80*(n-1)), 'foot_l_rest': round(.88*(n-1)), 'foot_r_rest': n-1}
    for s, k in (('l', 1), ('r', -1)): hold(c, s, B*[k, 1, 1], w=smooth(t, .8, .9))
    return mix(c, E_, smooth(t, .88, 1))
def back(c, sec):
    """la discesa ripercorre la salita all'indietro"""
    n = c.n; m = c.mark; r = c.at(np.linspace(n-1, 0, round(sec*FPS)+1)); r.mark = {k: round((n-1-v)/(n-1)*(r.n-1)) for k, v in m.items()}; r.loop = False; return r
@clip
def mount_bike(): return straddle(MOTO, 2.5, ride_bike())
@clip
def dismount_bike(): return back(mount_bike(), 2.2)
@clip
def mount_cycle(): return straddle(CYCLE, 2.3, pedal_cycle())
@clip
def dismount_cycle(): return back(mount_cycle(), 2.)
@clip
def mount_tractor():
    """da terra a sinistra: piede sinistro sul gradino, destro sulla pedana, il destro scavalca il cambio, giu' sul sedile. Tronco da CMU 13_36 (scale)"""
    n = 115; t = np.linspace(0, 1, n); K = lambda *k: kf(n, k); b = take('13_36', 1.7, 4.4); c = b.at(np.interp(t, [0, .55, 1], [0, b.n-1, b.n-1])); c = unyaw(c); g = -.62; c.p = K((0, (1.02, g+.955, .80)), (.12, (1.0, g+.95, .81)), (.24, (.86, g+.98, .82)), (.38, (.64, g+1.22, .78)), (.50, (.44, .80, .68)), (.60, (.38, .86, .56)), (.70, (.28, .84, .42)), (.82, (.10, .66, .16)), (.92, (0, .56, .01)), (1, (0, .555, 0)))
    c.turn('pelvis', eul(y=K((0, -90), (.2, -88), (.40, -72), (.60, -42), (.76, -14), (.90, 0), (1, 0))))
    l0, l1, l2, l3 = (1.03, .92, -84, g, 0), (.575, .87, -84, -.254, 4), (.38, .74, -20, -.058, 0), (.29, .60, 10, -.055, 0); r0, r1, r2 = (1.03, .69, -98, g, 0), (.33, .66, -58, -.058, 0), (-.29, .60, -10, -.055, 0)
    l = K((0, l0), (.08, l0), (.15, (.86, .90, -84, -.30, 10)), (.22, l1), (.50, l1), (.56, (.50, .84, -50, .06, 20)), (.63, l2), (.84, l2), (.90, (.33, .67, -4, 0, 4)), (.96, l3), (1, l3)); r = K((0, r0), (.27, r0), (.33, (.90, .70, -94, -.40, 30)), (.40, (.58, .68, -80, .04, 20)), (.47, r1), (.66, r1), (.74, (.05, .64, -26, .16, 8)), (.82, r2), (1, r2))
    body(c, lean=K((0, 2), (.20, 14), (.38, 22), (.55, 14), (.75, 26), (.90, 12), (1, 9)), pel=.45, head=.6, feet={'l': tuple(l.T), 'r': tuple(r.T)}); e = drive().at(np.zeros(1)); E_ = Clip(np.repeat(e.q, n, 0), np.repeat(e.p, n, 0)); W0, X0 = e.fk()
    arm(c, 'l', [.17, .80, .57], K((0, (-.9, .1, .3)), (.5, (-.8, -.1, .5)), (1, (-.45, -.12, .9))), [-.4, -.8, -.1], pole=[.6, -1, -.2], w=smooth(t, .06, .20), curl=.4+1.*smooth(t, .17, .22), thumb=.9)
    c = mix(c, E_, smooth(t, .80, .98), UPPER); arm(c, 'l', [.194, .782, .57], [-.45, -.12, .9], [-.55, -.75, -.1], pole=[.8, -.8, -.5], w=smooth(t, .7, .85)*(1-smooth(t, .93, 1)), curl=1.4, thumb=.9)
    arm(c, 'r', [.61, .61, .44], [-.75, -.1, -.3], [.1, -1, 0], pole=[.3, -.6, -1], w=smooth(t, .14, .26)*(1-smooth(t, .50, .62)), curl=.8); c = mix(c, E_, smooth(t, .92, 1)); body(c, feet={'l': tuple(l.T), 'r': tuple(r.T)})
    m = lambda x: round(x*(n-1)); c.mark = {'hand_l_wheel': m(.20), 'foot_l_step': m(.22), 'hand_r_fender': m(.26), 'foot_r_leaves_ground': m(.27), 'foot_r_platform_left': m(.47), 'hand_r_leaves_fender': m(.50), 'foot_l_platform': m(.63), 'foot_r_platform_right': m(.82), 'seated': m(.92), 'hand_r_wheel': m(.98)}; return c
@clip
def dismount_tractor(): return back(mount_tractor(), 3.3)
def when(c, s, sign=-1, a=.15, b=.85):
    """fotogramma in cui il palmo e' piu' in basso (sign -1) o piu' in alto"""
    y = palmof(c, s)[0][:, 1]*sign; i, j = int(a*c.n), int(b*c.n); return i+int(np.argmax(y[i:j]))
GLASS = dict(fd=[.62, .30, .55], pn=[.62, -.05, -.78])       # presa di un bicchiere nella destra
@clip
def pickup():
    """si piega e la destra prende da terra (CMU 137_27)"""
    c = plant(unyaw(take('137_27', 4.6, 7.5), .85)); g = when(c, 'r'); t = np.arange(c.n); P = palmof(c, 'r')[0][g]; w = smooth(t, g-14, g-2)*(1-smooth(t, g+3, g+22)); grip(c, 'r', to=[P[0], .055, P[2]], wt=w, w=smooth(t, 0, 10)); fingers(c, .45+.0*t-.3*smooth(t, g-14, g-5)*(1-smooth(t, g-1, g+4))+1.*smooth(t, g-1, g+4), 'r'); c.mark = {'attach_r': g+2}; m = c.mark; c = ends(c, .12, .22); c.mark = m; return c
@cached
def table():
    """prende un bicchiere dal tavolo (CMU 137_26, 'coffee mug')"""
    c = plant(unyaw(take('137_26', 5.1, 7.6), .8)); t = np.arange(c.n); P = palmof(c, 'r')[0]; g = 8+int(np.argmax(P[8:45, 2])); grip(c, 'r', w=smooth(t, 2, g-4), to=[P[g][0], .93, max(P[g][2], .46)], wt=smooth(t, g-14, g-1)*(1-smooth(t, g+3, g+20)), **GLASS); grip(c, 'r', to=[-.17, 1.17, .34], wt=smooth(t, g+8, c.n-1), pole=[-.25, -1, -.3]); fingers(c, .5-.35*smooth(t, g-12, g-4)*(1-smooth(t, g-1, g+4))+.65*smooth(t, g-1, g+4), 'r'); r = ends(c, .15, 0); r.mark = {'attach_r': g+2}; print('   presa sul tavolo, palmo', palmof(r, 'r')[0][g].round(3)); return r
@clip
def pickup_table(): return table()
@clip
def put_down(): c = table(); r = c.at(np.arange(c.n)[::-1]); r.mark = {'detach_r': c.n-1-table().mark['attach_r']}; return r
@clip
def carry():
    """fermo, tiene qualcosa davanti con due mani: stesse mani di carry_walk"""
    c = idle(); _, X = c.fk(); b = X[:, I['spine_03']]-X[:, I['spine_03']].mean(0)
    for s, k in (('l', 1), ('r', -1)): arm(c, s, V(c.n, k*.235, .97, .39)+b, [-k*.22, -.12, 1], [-k*.8, .6, 0], pole=[k*.6, -1, -.6], curl=.9)
    return c
@cached
def heave():
    """si accovaccia, prende un oggetto grande con due mani e lo porta davanti al petto"""
    n = 46; t = np.linspace(0, 1, n); K = lambda *k: kf(n, k); w = K((0, 0), (.34, .54), (.48, .54), (.88, .0), (1, 0)); c = squatting(1.5, np.clip(w, 0, 1), False, lean=50, hands=False); e = carry(); e = Clip(np.repeat(e.q[:1], n, 0), np.repeat(e.p[:1], n, 0)); c = mix(c, e, smooth(t, .78, 1))
    P = K((0, (.24, .80, .20)), (.20, (.35, .45, .38)), (.36, (.245, .24, .45)), (.48, (.235, .26, .45)), (.70, (.235, .66, .43)), (.92, (.235, .97, .39)), (1, (.235, .97, .39)))
    for s, k in (('l', 1), ('r', -1)): arm(c, s, P*[k, 1, 1], [-k*.22, -.12-.35*0, 1], [-k*.8, .6, 0], pole=[k*.6, -1, -.6], curl=.25+.65*smooth(t, .32, .42), w=smooth(t, 0, .24))
    c = gaze(c, 40, 1-smooth(t, .6, .95)); c = mix(c, e, smooth(t, .88, 1)); c.mark = {'attach': round(.42*(n-1))}; return c
@clip
def lift(): return heave()
@clip
def set_down(): c = heave(); m = c.mark['attach']; r = c.at(np.arange(c.n)[::-1]); r.mark = {'detach': c.n-1-m}; return r
@clip
def carry_walk():
    c = walk_(); n = c.n; st = c.speed; W, X = c.fk(); b = X[:, I['spine_03']]-X[:, I['spine_03']].mean(0)
    for s, k in (('l', 1), ('r', -1)): arm(c, s, V(n, k*.235, .97, .39)+b, [-k*.22, -.12, 1], [-k*.8, .6, 0], pole=[k*.6, -1, -.6], curl=.9)
    c.turn('spine_02', eul(x=-5)); return c
@clip
def push(): return gait(ual('Push_Loop', wide=.5))
@clip
def punch_l(): return fingers(still(ual('Punch_Jab'), planted=True), 1.9)
@clip
def punch_r(): return fingers(still(ual('Punch_Cross'), planted=True), 1.9)
def guard(sec, loop=False): c = ual('Punch_Jab', 0, .05); n = round(sec*FPS)+1; return still(Clip(np.repeat(c.q[:1], n, 0), np.repeat(c.p[:1], n, 0), loop), planted=True)
@clip
def kick():
    n = 28; c = guard(.9); K = lambda *k: kf(n, k); t = np.linspace(0, 1, n); W, X = c.fk(); a = X[0, I['foot_r']]; ho = (a[0], a[2]+.05); u = smooth(t, .05, .2)*(1-smooth(t, .85, 1))
    fy = K((0, 0), (.25, .30), (.42, .78), (.52, .74), (.7, .28), (1, 0)); fz = K((0, ho[1]), (.25, .10), (.42, .84), (.52, .80), (.7, .12), (1, ho[1])); L = X[0, I['foot_l']]
    return body(c, y=.03*u, z=.05*u, lean=-20*K((0, 0), (.42, 1), (.52, 1), (1, 0)), pel=.6, head=.8, feet={'l': (L[0], L[2]+.06, 22), 'r': (ho[0]*(1-u)-.09*u, fz, -14*(1-u), fy, -K((0, 0), (.25, -20), (.42, 62), (.52, 58), (.7, -25), (1, 0)))})
@clip
def block():
    n = 25; t = np.linspace(0, 1, n); c = guard(.8); w = smooth(t, 0, .2)*(1-smooth(t, .75, 1)); body(c, y=-.05*w, z=-.05*w, lean=6*w)
    for s, k in (('l', 1), ('r', -1)): arm(c, s, V(n, k*.055, 1.60-.02*w-.05*(s == 'r'), .33+.06*(s == 'l')), [-k*.25, 1, -.12], [-k*.5, 0, -.85], pole=[k*.6, -1, .3], w=w, curl=1.8)
    return c
@clip
def hit(): c = ual('Hit_Chest'); h = rest(.6, False); c = cat(c, Clip(h.q[:9], h.p[:9]), over=6); return still(ends(c, .12, .3), planted=True)
@cached
def dying(): return ual('Death01')
@clip
def fall(): return nofloor(ends(dying(), .15, 0))
@clip
def get_up(): d = fall(); c = ual('LayToIdle').resize(1.9); n = c.n; t = c.t(); c.p[:, 2] -= .0; return nofloor(ends(mix(Clip(np.repeat(d.q[-1:], n, 0), np.repeat(d.p[-1:], n, 0)), c, smooth(t, 0, .28)), 0, .22))
@clip
def stick_swing():
    """lathi a due mani: carica sopra la spalla destra, fendente in diagonale"""
    n = 34; c = rest(1.1, False); K = lambda *k: kf(n, k); body(c, y=K((0, -.03), (.34, -.03), (.5, -.12), (.65, -.12), (1, -.03)), z=K((0, 0), (.34, -.06), (.5, .10), (.65, .10), (1, 0)), lean=K((0, 3), (.34, -7), (.5, 20), (.65, 22), (1, 3)), twist=K((0, -8), (.34, -38), (.5, 22), (.65, 32), (1, -8)), feet={'l': (.13, .24, 6), 'r': (-.15, -.20, -34)}, pel=.4, head=.3)
    top = K((0, (-.02, 1.22, .36)), (.34, (-.18, 1.72, .02)), (.43, (-.06, 1.62, .42)), (.5, (.06, 1.10, .58)), (.65, (.20, .95, .40)), (1, (-.02, 1.22, .36))); bot = K((0, (.07, .95, .30)), (.34, (.02, 1.52, .20)), (.43, (.10, 1.38, .40)), (.5, (.17, .93, .40)), (.65, (.32, .86, .24)), (1, (.07, .95, .30))); return tool(c, bot, top)
def blade(c, P, B):
    """un'arma nella destra: palmo in P, lama verso B (dalla parte del pollice); la sinistra resta aperta per l'equilibrio"""
    B = nrm(B); _, X = c.fk(); d = nrm(P-X[:, I['upperarm_r']]); fd = nrm(d-(d*B).sum(-1, keepdims=True)*B); return arm(c, 'r', P, fd, np.cross(fd, B)*-1, curl=1.75, thumb=1.1)
def gatka(P, B, lean, twist, left):
    n = 34; K = lambda *k: kf(n, k); c = rest(1.1, False, breath=0)
    body(c, y=K((0, -.05), (.30, -.04), (.48, -.13), (.66, -.12), (1, -.05)), z=K((0, 0), (.30, -.05), (.48, .10), (.66, .09), (1, 0)), lean=K(*lean), twist=K(*twist), pel=.45, feet={'l': (.13, .24, 6), 'r': (-.14, -.18, -34)})
    arm(c, 'l', K(*left), np.array([.15, .75, .6]), np.array([-.35, -.4, .85]), curl=.35); c = blade(c, K(*P), K(*B)); c.mark = {'cut': round(.48*(n-1))}; return c
G0 = (-.24, 1.12, .36), (.12, .80, .55)
@clip
def gatka_a():
    """gatka, una mano: taglio diagonale dall'alto a destra al basso a sinistra"""
    return gatka([(0, G0[0]), (.30, (-.40, 1.58, .10)), (.40, (-.26, 1.52, .42)), (.48, (-.02, 1.26, .60)), (.62, (.24, .96, .42)), (1, G0[0])], [(0, G0[1]), (.30, (-.15, .75, -.60)), (.40, (-.10, .95, .25)), (.48, (.12, .40, .90)), (.62, (.72, -.25, .60)), (1, G0[1])],
                 [(0, 3), (.30, -5), (.48, 13), (.66, 15), (1, 3)], [(0, -8), (.30, -26), (.48, 10), (.66, 24), (1, -8)], [(0, (.30, 1.16, .32)), (.30, (.24, 1.22, .42)), (.62, (.50, 1.12, .02)), (1, (.30, 1.16, .32))])
@clip
def gatka_b():
    """gatka, una mano: rovescio dal basso a sinistra all'alto a destra"""
    return gatka([(0, G0[0]), (.30, (.22, 1.02, .36)), (.40, (.12, 1.12, .52)), (.48, (-.10, 1.28, .60)), (.62, (-.48, 1.50, .32)), (1, G0[0])], [(0, G0[1]), (.30, (.90, .10, .15)), (.40, (.70, .20, .65)), (.48, (.15, .40, .90)), (.62, (-.55, .75, .35)), (1, G0[1])],
                 [(0, 3), (.30, 10), (.48, 8), (.66, 0), (1, 3)], [(0, -8), (.30, 26), (.48, -2), (.66, -28), (1, -8)], [(0, (.30, 1.16, .32)), (.30, (.36, 1.05, .22)), (.62, (.44, 1.14, .20)), (1, (.30, 1.16, .32))])
@clip
def dig():
    """kahi: colpo registrato (CMU 80_05); tronco e mani veri, il manico gira da dietro la testa a terra"""
    c = cycle(take('80_05', 5.6, 9.), 1.3, 1.9, start=3, vmin=0, path=False, over=8); c = c.resize(2.); n = c.n; P = (palmof(c, 'l')[0]+palmof(c, 'r')[0])/2; u = gauss(P[:, 1], 1.5, True); u = np.clip((u-u.min())/(u.max()-u.min()), 0, 1); k = int(np.argmin(u)); c = c.at((np.arange(n)+k) % (n-1)); c.loop = True; c.q[-1], c.p[-1] = c.q[0], c.p[0]; u = np.append(np.roll(u[:-1], -k), u[k]); d = 1-u
    plant(c, {'l': (.14, .20, 8), 'r': (-.16, -.14, -20)}); body(c, y=-.09*d*d, z=-.05*d, lean=16*d, feet={'l': (.14, .20, 8), 'r': (-.16, -.14, -20)}); P = (palmof(c, 'l')[0]+palmof(c, 'r')[0])/2; P[:, 0] = c.fk()[1][:, I['spine_03'], 0]+.10*u; w = smooth(d, .45, 1); P[:, 1] = np.minimum(P[:, 1], 1.36)*(1-w)+.60*w; P[:, 2] = np.maximum(P[:, 2], .30)*(1-w)+.42*w; a = np.radians(np.interp(gauss(u, 1, True), [0, .5, 1], [-57, 20, 98])); D = np.stack([a*0-.05, np.sin(a), np.cos(a)], -1)
    P[:, 2] = np.maximum(P[:, 2], gauss(.17+.19*D[:, 2]+.10*d, 2, True))      # la mano dietro resta davanti al corpo: mai staccata dal manico
    c = gaze(tool(c, P-.17*D, P+.17*D, lead='l'), 38, d); r = c.at(np.interp(np.arange(52)/FPS, [0, .45, .70, 1.7], [0, .45*FPS, 1.0*FPS, c.n-1])); r.loop = True; r.mark = {'strike': 42}; return r      # attesa breve in alto
@clip
def reap():
    """daati: due ciuffi per giro. La sinistra afferra, la lama tira verso di se', poi il mazzo va a sinistra"""
    n = 97; K = lambda *k: gauss(kf(n, k, True), 1.6, True); c = squatting(3.2, 1, True, {'l': (.18, .16, 22), 'r': (-.18, -.02, -26)}, K((0, 46), (.14, 55), (.32, 49), (.46, 57), (.64, 49), (.82, 42)), False, .04); t = K((0, 6), (.14, -10), (.32, 8), (.46, -14), (.64, 12), (.82, 24)); c.turn('spine_01', eul(y=t*.45)); c.turn('spine_03', eul(y=t*.55)); c.p[:, 0] += .0009*t
    arm(c, 'l', K((0, (.16, .34, .60)), (.10, (.06, .27, .70)), (.30, (.07, .33, .60)), (.40, (-.04, .28, .72)), (.62, (.02, .36, .58)), (.80, (.42, .20, .42)), (.88, (.40, .26, .44))), K((0, (-.55, -.2, .8)), (.62, (-.55, -.2, .8)), (.80, (.1, -.4, .9))), [-.6, 0, -.6], pole=[1, .2, -.2], curl=K((0, .4), (.07, .3), (.14, 1.5), (.76, 1.5), (.82, .3)))
    arm(c, 'r', K((0, (-.24, .24, .52)), (.14, (-.28, .15, .68)), (.22, (-.04, .13, .62)), (.29, (.00, .18, .44)), (.36, (-.20, .24, .50)), (.46, (-.34, .15, .70)), (.55, (-.10, .13, .62)), (.62, (-.04, .19, .44)), (.80, (-.20, .30, .46))), [.45, -.30, .85], [-.15, -1, -.25], pole=[-1, .3, -.3], curl=1.7); c.mark = {'cut_1': round(.24*(n-1)), 'cut_2': round(.57*(n-1))}; m = c.mark; c = gaze(c, 52, .7); c.q[-1], c.p[-1] = c.q[0], c.p[0]; c.mark = m; return c
@clip
def sow_throw():
    """semina a spaglio: la mano pesca dal telo in vita e lancia ad arco"""
    n = 49; c = rest(1.6, breath=0); K = lambda *k: kf(n, k, True); body(c, y=-.02, lean=K((0, 10), (.3, 8), (.6, 3)), twist=K((0, 14), (.3, 6), (.58, -30), (.8, -12)), feet={'l': (.12, .14, 8), 'r': (-.12, -.12, -18)}, pel=.35); arm(c, 'l', V(n, .10, 1.0, .25), [-.95, 0, .35], [0, .7, -.7], curl=.9)
    c.mark = {'throw': round(.52*(n-1))}
    return arm(c, 'r', K((0, (.03, 1.03, .27)), (.12, (.03, 1.0, .27)), (.34, (.04, 1.12, .42)), (.55, (-.38, 1.20, .52)), (.66, (-.60, 1.15, .22)), (.84, (-.30, 1.0, .25))), K((0, (.6, -.6, .4)), (.34, (.5, .1, .9)), (.55, (-.5, .2, .9)), (.66, (-1, .1, .2)), (.84, (.1, -.6, .7))), K((0, (.2, -.3, -.9)), (.34, (.2, .9, -.3)), (.55, (.3, .9, .1)), (.66, (0, .8, .6)), (.84, (.6, .2, -.5))), curl=K((0, .5), (.12, 1.4), (.36, 1.3), (.5, .1), (.7, .1)))
@clip
def sow_walk():
    """semina camminando: due passi doppi sotto un lancio"""
    w = walk_(); v = w.speed; c = cat(Clip(w.q[:-1], w.p[:-1]), Clip(w.q, w.p), over=1); s_ = sow_throw().resize((c.n-1)/FPS); s_ = s_.at(np.linspace(0, s_.n-1, c.n)); c = mix(c, s_, 1, UPPER); c.loop = True; c.speed = v; c.mark = {'throw': round(.52*(c.n-1))}; return c
@clip
def water():
    """secchio a due mani: lo inclina, versa, lo raddrizza"""
    n = 91; c = rest(3); K = lambda *k: kf(n, k, True); u = K((0, 0), (.25, 1), (.7, 1), (.95, 0)); body(c, y=-.03*u, lean=5+17*u, twist=8*osc(n, 2)*u, feet={'l': (.13, .12, 8), 'r': (-.13, -.10, -16)}); arm(c, 'r', V(n, -.06+.03*osc(n, 2)*u, .92+.10*u, .36+.14*u), V(n, .35, -.75+.5*u, .75), [.9, .1, -.3], curl=1.7)
    return arm(c, 'l', V(n, .07+.03*osc(n, 2)*u, .74+.17*u, .33+.05*u), V(n, -.5, -.3-.2*u, .8), V(n, -.3, 1-.5*u, .5*u), curl=.8)
@clip
def pet():
    n = 67; c = rest(2.2); K = lambda *k: kf(n, k, True); u = K((0, 0), (.45, 1), (.62, 1), (.85, .2)); body(c, y=-.02, lean=13+3*u, twist=-6+14*u, feet={'l': (.12, .14, 8), 'r': (-.12, -.10, -14)}); return arm(c, 'r', V(n, -.22+.34*u, 1.045+.05*K((0, .3), (.2, 0), (.6, 0), (.75, 1), (.92, 1)), .52), [.35, -.1, .95], [0, -1, .05], curl=.25)
@clip
def feed():
    n = 73; c = rest(2.4); body(c, y=-.05, lean=22+2*osc(n), head=.8, feet={'l': (.12, .16, 8), 'r': (-.12, -.12, -14)})
    for s, k in (('l', 1), ('r', -1)): arm(c, s, V(n, k*.055, .92+.012*osc(n, 2), .58+.015*osc(n)), [-k*.35, .05, 1], [-k*.25, 1, 0], pole=[k*.6, -1, -.6], curl=.7)
    return c
@clip
def wave(): return ends(plant(unyaw(take('141_16', 0, 2.1))).resize(2.8), .25, .25)
def together(c, s='lr'):
    """dita tese e accostate verso il medio"""
    for x in s:
        k = 1 if x == 'l' else -1
        for f, a in (('index', 8), ('ring', -5), ('pinky', -11)): j = I[f'{f}_01_{x}']; c.q[:, j] = qm(axq([0, 0, 1], SPREAD*k*a), c.q[:, j])
    return c
SPREAD = -1.6
@clip
def namaste():
    c = rest(2.5); n = c.n; b = osc(n); body(c, lean=6+1.2*b, head=-.8)
    for s, k in (('l', 1), ('r', -1)): arm(c, s, V(n, k*.002, 1.32+.003*b, .26), [0, 1, .30], [-k, 0, 0], pole=[k*1., -.8, -.1], curl=.05, thumb=.3)
    return together(c)
@clip
def talk(): return gaze(plant(unyaw(standing('18_08', 6, 17, 4.5, 7))), 1)
@clip
def talk_b(): return over(ual('Sitting_Talking_Loop'), .35)
@clip
def phone():
    """guarda il telefono nella destra, davanti al petto"""
    c = rest(3); b = osc(c.n); body(c, lean=4, pel=.1, head=-3.6+.15*b); return arm(c, 'r', V(c.n, -.07, 1.24+.003*b, .33), [.34, .62, .52], [.22, .62, -.62], pole=[-.6, -1, -.3], curl=.8, thumb=.8+.5*np.maximum(0, osc(c.n, 2, .1))**2)
@clip
def drink():
    """parte e finisce col bicchiere davanti al petto (fine di pickup_table); sorso registrato (CMU 13_08)"""
    c = plant(take('13_08', 2.5, 6.6)); n = c.n; t = c.t(); a = table(); W, X = c.fk(); h = I['head']; m = X[:, h]+qr(qm(W[:, h], qi(T.W[h])), np.array([-.02, -.125, .165])); y = palmof(c, 'r')[0][:, 1]; u = smooth(y, np.percentile(y, 15), np.percentile(y, 80)); q = palmof(a, 'r')[0][-1]
    grip(c, 'r', to=m*u[:, None]+q*(1-u)[:, None], wt=np.ones(n), curl=1.15, fd=nrm(np.array(GLASS['fd'])+u[:, None]*[.1, .25, -.35]), pn=GLASS['pn'], pole=[-.6, -1, .1]); e = Clip(np.repeat(a.q[-1:], n, 0), np.repeat(a.p[-1:], n, 0)); return mix(mix(e, c, smooth(t, 0, .2)), e, smooth(t, .82, 1))
BEAT = 4        # battiti in 2,4 s a 100 bpm
@clip
def bhangra():
    """passo base: molleggio a ogni battito, ginocchio alto alternato, braccia al cielo che pompano dalle spalle"""
    n = 73; t = np.linspace(0, 1, n); c = rest(2.4, breath=0); ph = (t*BEAT) % 1; dip = np.cos(2*np.pi*t*BEAT); f = {}
    for s, k, b in (('l', 1, 0), ('r', -1, 1)): u = ((t*BEAT-b) % 2); h = np.sin(np.pi*np.clip(u, 0, 1))**1.4*(u < 1); f[s] = (k*(.13-.02*h), .02+.20*h, k*(14+8*h), .30*h, 24*h)
    sw = np.cos(np.pi*t*BEAT); s1 = np.sin(np.pi*t*BEAT); body(c, y=-.075-.035*dip, x=-.045*s1, lean=4-3*dip, twist=9*s1, side=5*s1, feet=f, pel=.3)
    for s, k in (('l', 1), ('r', -1)): p = np.sin(2*np.pi*t*BEAT+(.6 if k > 0 else 0)); arm(c, s, V(n, k*(.36+.05*p)-.05*s1, 1.80+.07*p, .16+.05*sw*k), V(n, k*(.25+.35*p), 1, .05), V(n, -k*.25, .1, 1), pole=[k*1, -.6, .1], curl=.15, thumb=.4, shrug=12+7*p)
    return c
def dance(name, t0, t1, lo=1.9, hi=3.):
    """passo registrato di danza indiana (CMU, soggetto 94) chiuso a ciclo e portato a 4 battiti a 100 bpm"""
    c = still(unyaw(cycle(take(name, t0, t1), lo, hi, start=12, vmin=0, path=False, over=12), .6)); r = c.resize(2.4); r.q[-1], r.p[-1] = r.q[0], r.p[0]; return nofloor(fingers(r, .25))
@clip
def bhangra_b(): return dance('94_01', 13, 29.5)
@clip
def bhangra_c(): return dance('94_05', 2, 22)
@clip
def bhangra_d(): return dance('94_10', 2, 27)
@clip
def bhangra_e(): return dance('94_13', 1, 14.5)
@clip
def gidha():
    """ondeggia a passi piccoli e batte le mani in alto a destra e a sinistra, sui battiti"""
    n = 73; t = np.linspace(0, 1, n); c = rest(2.4, breath=0); s1 = np.sin(np.pi*t*BEAT); s2 = np.sin(np.pi*t*BEAT/2); f = {}
    for s, k, b in (('l', 1, 0), ('r', -1, 1)): u = ((t*BEAT-b) % 2); h = np.sin(np.pi*np.clip(u, 0, 1))**2*(u < 1); f[s] = (k*.10, .02+.09*h, 9*k, .055*h, 16*h)
    body(c, y=-.05-.018*np.cos(2*np.pi*t*BEAT), x=-.05*s1, lean=3, twist=13*s2, side=6*s1, feet=f, pel=.4); g = .012+.13*(1-np.cos(2*np.pi*(t*BEAT)))/2
    for s, k in (('l', 1), ('r', -1)): arm(c, s, V(n, k*g+.17*s2, 1.40+.10*np.abs(s2), .36), [k*-.12, 1, .25], [-k, 0, .1], pole=[k*1, -.8, 0], curl=.1, thumb=.3, shrug=4)
    return c
@clip
def clap():
    c = rest(1.2, breath=0); n = c.n; t = np.linspace(0, 1, n); g = .008+.15*((1-np.cos(2*np.pi*t*2))/2)**.8; body(c, y=-.008+.006*np.cos(4*np.pi*t), lean=3)
    for s, k in (('l', 1), ('r', -1)): arm(c, s, V(n, k*g, 1.20, .36), [-k*.1, .75, .7], [-k, 0, .05], pole=[k*1, -.9, -.1], curl=.15, thumb=.3)
    return c
@clip
def sleep():
    """supino, testa verso -Z, un braccio sulla pancia; la superficie e' y=0"""
    n = 151; c = Clip(np.tile([0, 0, 0, 1.], (n, NB, 1)), np.tile([0, .115, .1], (n, 1)), True); c.put({'pelvis': qm(eul(x=-90), T.W[I['pelvis']])*np.ones((n, 1))}); fingers(c, .6); b = osc(n, 1); c.turn('spine_02', eul(x=1.2*b)); c.turn('neck_01', eul(x=14-1.2*b, z=6)); c.turn('head', eul(x=6, y=0, z=8))
    for s, k in (('l', 1), ('r', -1)): c.turn('thigh_'+s, eul(y=0, x=-3, z=0)); c.turn('foot_'+s, eul(x=-24)); c.turn('foot_'+s, eul(z=0, y=28*k))
    arm(c, 'l', V(n, -.03, .285+.007*b, -.05), [-.95, .0, .25], [0, -1, .1], pole=[1, -.25, .2], curl=.5); return arm(c, 'r', V(n, -.36, .05, .02), [-.12, -.02, 1], [.15, -1, 0], pole=[-1, .1, 0], curl=.6)

if __name__ == '__main__':
    av = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []; out = av[av.index('--sheet')+1] if '--sheet' in av else None; want = [a for a in av if a in CLIPS]; done = {}
    for n in want or CLIPS:
        c = done[n] = CLIPS[n](); lo = min(p[..., 1].min() for p in points(c).values()); print(f'## {n}: {(c.n-1)/FPS:.3f} s, v {c.speed:.3f}, slitta {getattr(c, "slip", 0)*100:.1f} cm/s, min {lo*1000:.0f} mm'); assert not c.loop or np.abs(np.abs((c.q[0]*c.q[-1]).sum(-1))-1).max() < 1e-4, n+': ciclo aperto'; assert np.isfinite(c.q).all() and np.isfinite(c.p).all(), n
    if out: sheets(done, out)
    if not want and '--noexport' not in av: done['sit'] = done['sit_chair']; write(done, ROOT+'/public/models/anims.glb'); print('MB', round(os.path.getsize(ROOT+'/public/models/anims.glb')/1e6, 2))
