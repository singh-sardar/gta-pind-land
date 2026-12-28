"""Animazioni dei personaggi: retarget di Quaternius UAL 1/2 (CC0) e CMU mocap sullo scheletro di people.glb, piu' quelle costruite a mano.
Uso: Blender -b --factory-startup --python tools/blender/anims.py -- [clip ...] [--sheet DIR] [--noexport]
Scrive public/models/anims.glb e anims.json. Tutto in spazio glTF: Y su, Z avanti, +X = sinistra del personaggio; quaternioni xyzw."""
import json, struct, sys, os, glob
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
    d = open(p, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; return json.loads(d[20:20+n]), d[28+n:]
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
    def copy(c): r = Clip(c.q.copy(), c.p.copy(), c.loop); r.speed, r.dx = c.speed, c.dx; r.stance = getattr(c, 'stance', None); return r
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
            WW, _ = c.fk(); k = I['foot_'+f]; d = qr(qm(WW[:, k], qi(T.W[k])), np.array([0, 0, 1.])); el = np.degrees(np.median(np.arcsin(d[low, 1]))); ax = nrm(np.cross(np.array([0, 1., 0]), d)); print(f'   {name} piede {f}: beccheggio {el:.1f}'); c.put({'foot_'+f: qm(axq(ax, np.full(c.n, el)), WW[:, k])})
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
def cycle(c, lo=.7, hi=1.6, start=6, target=0., vmin=.6, path=True, end=None):
    """estrae un ciclo ripetibile dalla registrazione, lo raddrizza e lo chiude con dissolvenza"""
    W, X = c.fk(); rel = np.concatenate([(X[:, I[b]]-c.p) for b in ('foot_l', 'foot_r', 'hand_l', 'hand_r', 'calf_l', 'calf_r')], 1); vel = np.gradient(rel, axis=0)*6; F = np.concatenate([rel, vel], 1); best = (9e9,)
    for m in range(int(lo*FPS), int(hi*FPS)+1):
        for a in range(start, (end or c.n)-m-1):
            if np.hypot(*(c.p[a+m]-c.p[a])[[0, 2]])*FPS < vmin*m: continue
            e = ((F[a]-F[a+m])**2).sum()+((F[a-3]-F[a+m-3])**2).sum()
            if e < best[0]: best = (e, a, m)
    e, a, m = best; o = min(8, a); seg = heading(Clip(c.q[a-o:a+m+1].copy(), c.p[a-o:a+m+1].copy()), target, path); v = (seg.p[-1]-seg.p[o])/m; v[1] = 0; seg.p = seg.p-v*np.arange(-o, m+1)[:, None]; r = Clip(seg.q[o:], seg.p[o:], True); w = np.zeros(m+1); w[m-o:] = smooth(np.arange(o+1)/o, 0, 1); pre = Clip(np.concatenate([seg.q[o:o+m-o], seg.q[:o+1]]), np.concatenate([seg.p[o:o+m-o], seg.p[:o+1]])); r = mix(r, pre, w); r.loop = True; r.q[-1] = r.q[0]; r.p[-1] = r.p[0]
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
    tmp = path[:-4]+'.json.tmp'; open(tmp, 'w').write(json.dumps({n: {'duration': round((c.n-1)/FPS, 4), 'speed': round(c.speed, 3), 'loop': bool(c.loop)} for n, c in clips.items()}, indent=1)); os.replace(tmp, path[:-4]+'.json')

# ------------------------------------------------------------------ provini
def sheets(clips, out, w=190, h=300, k=8):
    import bpy
    from mathutils import Quaternion, Vector
    os.makedirs(out, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=ROOT+'/public/models/people.glb'); sc = bpy.context.scene; rig = bpy.data.objects['player']; keep = {'player', 'player_mesh', 'dastar_patiala'}
    for o in list(bpy.data.objects):
        if o.name not in keep: o.hide_render = True
    rig.animation_data_clear(); me = bpy.data.meshes.new('floor'); me.from_pydata([(-3, -3, -.004), (3, -3, -.004), (3, 3, -.004), (-3, 3, -.004), (-3, -3, -.03), (3, -3, -.03), (3, 3, -.03), (-3, 3, -.03)], [], [(0, 1, 2, 3), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)]); f = bpy.data.objects.new('floor', me); f.color = (.35, .5, .3, 1); sc.collection.objects.link(f)
    sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.film_transparent = False; sc.world = bpy.data.worlds.new('w'); sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.15; sc.collection.objects.link(cam); sc.camera = cam
    for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
    for name, c in clips.items():
        W, X = c.fk(); S = np.zeros((h*2, w*k, 4), np.float32)
        for a in range(k):
            i = round(a*(c.n-1)/(k if c.loop else k-1)); pel = rig.pose.bones['pelvis']
            for pb in rig.pose.bones: q = c.q[i, I[pb.name]]; pb.rotation_quaternion = Quaternion((q[3], q[0], q[1], q[2])); pb.location = (0, 0, 0)
            d = c.p[i]-T.X[I['pelvis']]; pel.location = pel.bone.matrix_local.to_3x3().inverted() @ Vector((d[0], -d[2], d[1])); bpy.context.view_layer.update(); ch = rig.pose.bones['hand_l'].head; x = X[i, I['hand_l']]; assert (ch-Vector((x[0], -x[2], x[1]))).length < 2e-3, ('FK diverso da Blender', tuple(ch), x, [(b, tuple(rig.pose.bones[b].head), X[i, I[b]].round(3)) for b in ('pelvis', 'spine_03', 'upperarm_l')])
            for r, (loc, rot) in enumerate((((5, -.15, .93), (np.pi/2, 0, np.pi/2)), ((1.7, -4.7, 1.15), (1.523, 0, .347)))):
                cam.location = loc; cam.rotation_euler = rot; sc.render.filepath = out+'/_.png'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(out+'/_.png', check_existing=False); b = np.empty(w*h*4, np.float32); im.pixels.foreach_get(b); bpy.data.images.remove(im); S[h*(1-r):h*(2-r), w*a:w*(a+1)] = b.reshape(h, w, 4)
        im = bpy.data.images.new('s', w*k, h*2); im.pixels.foreach_set(S.ravel()); im.filepath_raw = f'{out}/{name}.png'; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)

# ------------------------------------------------------------------ le clip
CLIPS = {}
def clip(f): CLIPS[f.__name__] = f; return f
def gait(c, **k): return left0(ground(c, **k))
def mocap(f, wide=.3, lo=.55, hi=1.5, target=0., **k): c = cycle(cmu(f, wide), lo, hi, target=target, **k); return gait(fingers(c, .8) if lo < .7 else c, v=c.v)
def still(c, **k): return ground(c, v=(0, 0, 0), **k)
def cached(f):
    m = {}
    def g(*a): return (m[a] if a in m else m.setdefault(a, f(*a))).copy()
    return g
FEET = {'l': (.115, .03, 9), 'r': (-.115, -.03, -11)}
def rest(sec, loop=True, feet=FEET, breath=.7):
    """in piedi, rilassato: colonna naturale del modello, braccia lungo i fianchi, piedi composti"""
    n = round(sec*FPS)+1; c = Clip(np.tile([0, 0, 0, 1.], (n, NB, 1)), np.tile(T.X[I['pelvis']]+[0, -.012, -.01], (n, 1)), loop); fingers(c, .6)
    for s, k in (('l', 1), ('r', -1)): c.turn('upperarm_'+s, eul(z=-27*k, x=3)); c.turn('lowerarm_'+s, eul(x=-13, z=-3*k)); c.turn('hand_'+s, eul(z=-4*k))
    body(c, lean=2, feet=feet); return breathe(c, breath, max(1, round(sec/3))) if breath and loop else c
def alive(c, a=1.):
    """peso che passa da una gamba all'altra, testa che si guarda intorno, braccia che seguono in ritardo"""
    n = c.n; s1 = osc(n)+.25*osc(n, 2, .3); body(c, x=.018*a*s1, y=-.003*np.abs(s1), side=-1.3*a*s1, twist=1.6*osc(n, 1, .2)*a, lean=.6*osc(n, 2, .1), pel=.5); c.turn('neck_01', eul(y=5*a*(osc(n, 1, .6)+.4*osc(n, 2, .15)), x=1.2*osc(n, 1, .4))); c.turn('head', eul(y=4*a*osc(n, 1, .57), z=1.2*osc(n, 1, .3)))
    for s, k in (('l', 1), ('r', -1)): c.turn('upperarm_'+s, eul(x=1.4*osc(n, 1, .1+.2*(k > 0)), z=.8*osc(n, 2, .2))); c.turn('lowerarm_'+s, eul(x=-1.8*osc(n, 2, .05+.3*(k > 0))))
    return c
@clip
def idle(): return alive(rest(6))
@clip
def idle_b(): f = ual('Idle_FoldArms_Loop'); c = rest(6); k = kids('clavicle_l')+kids('clavicle_r'); c.q[:, k] = f.q[0][None][:, k]; return alive(c, 1.2)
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
@clip
def jog(): return mocap('104_04')
@clip
def run(): return mocap('104_37')
@clip
def walk_f():
    c = cycle(cmu('137_24', wide=.1), .75, 1.5); w = walk_(); w = w.at(np.linspace(0, w.n-1.0001, c.n)); c = left0(ground(c, v=c.v)); c = mix(c, w, 1, kids('clavicle_l')+kids('clavicle_r')); c.loop = True; W, X = c.fk()
    for s, k in (('l', 1), ('r', -1)): c.turn('upperarm_'+s, eul(z=3*k)); c.turn('lowerarm_'+s, eul(x=-9)); c.turn('hand_'+s, eul(z=8*k))
    c.q[-1], c.p[-1] = c.q[0], c.p[0]; st = c.resize(1.067); return gait(st)
@clip
def jog_f():
    c = cycle(cmu('104_04', wide=0), .55, 1.2); c.turn('pelvis', eul(y=4*osc(c.n, 1, .1), z=2.5*osc(c.n, 1, .3))); c.turn('spine_02', eul(y=-6*osc(c.n, 1, .1), z=-3*osc(c.n, 1, .3), x=-3))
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
def turning(d):
    """giro sul posto a 90 gradi/s: il piede d'appoggio resta fermo mentre la radice ruota"""
    n = 25; t = np.linspace(0, 1, n); f = {}; a = 21.6
    for s, k, ph in (('l', 1, 0 if d > 0 else .5), ('r', -1, .5 if d > 0 else 0)): u = (t+ph) % 1; y = np.where(u < .6, a-2*a*u/.6, -a+2*a*smooth(u, .6, 1))*d; h = .055*np.sin(np.pi*np.clip((u-.6)/.4, 0, 1))**2; r = np.radians(y); f[s] = (k*.115*np.cos(r), -k*.115*np.sin(r), y+9*k, h, 5*(h > 0)*np.sin(np.pi*np.clip((u-.6)/.4, 0, 1)))
    c = rest(.8, feet=FEET, breath=0); body(c, y=-.012, x=.022*osc(n, 1, .5 if d > 0 else 0), lean=2, feet=f); c.turn('spine_02', eul(y=5*d)); c.turn('neck_01', eul(y=9*d)); return c
@clip
def turn_l(): return turning(1)
@clip
def turn_r(): return turning(-1)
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
def crouch_walk(): return gait(ual('Crouch_Fwd_Loop', wide=.5))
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
def squat_down(): return squatting(1.2, smooth(np.linspace(0, 1, 37), .05, 1), False)
@clip
def squat_up(): c = squat_down(); return c.at(np.arange(c.n)[::-1])
@cached
def seated(): c = ual('Sitting_Idle_Loop').resize(3.3); c.p[:] = [0, .545, 0]; c = breathe(body(c, feet={'l': (.13, .40, 8), 'r': (-.13, .36, -9)}), .8); c.turn('neck_01', eul(y=5*osc(c.n))); return c
@clip
def sit_chair(): return seated()
def sitting(w):
    """radice sul posto a sedere: in piedi si sta 0,38 m davanti"""
    n = len(w); c = rest((n-1)/FPS, False); r = seated(); c.q = mix(c, Clip(np.repeat(r.q[:1], n, 0), c.p), w, UPPER).q; c.p[:, 1] = c.p[:, 1]*(1-w)+.545*w; c.p[:, 2] = .38*(1-smooth(w, 0, .95)); return body(c, lean=30*np.sin(np.pi*w)**1.3, pel=.45, feet={'l': (.13, .40, 8), 'r': (-.13, .36, -9)})
@clip
def sit_down(): return sitting(smooth(np.linspace(0, 1, 40), .03, 1))
@clip
def stand_up(): return sitting(1-smooth(np.linspace(0, 1, 37), .05, 1))
@clip
def sit_ground():
    c = rest(3.3); n = c.n; c.p[:] = [0, .125, 0]; body(c, lean=9+.6*osc(n), pel=-.4, head=.4, feet=FEET); A = {'l': V(n, -.10, .075, .27), 'r': V(n, .10, .065, .36)}
    F = {s: qm(qm(frame([-k*.85, -.18, .15], [k*.05, .45, .9]), qi(frame([0, 0, 1], [0, 1, 0]))), T.W[I['foot_'+s]])*np.ones((n, 1)) for s, k in (('l', 1), ('r', -1))}; legs(c, A, F, {'l': [1, .12, .42], 'r': [-1, .12, .42]}); W, X = c.fk()
    for s, k in (('l', 1), ('r', -1)): K = X[:, I['calf_'+s]]; arm(c, s, K+np.array([-k*.05, .085, -.03]), [k*.1, -.35, .9], [0, -1, -.2], pole=[k*.9, -.5, -.4], curl=.6)
    return c
@clip
def drive():
    c = seated().resize(3); n = c.n; c.p[:] = [0, .555, 0]; w = osc(n)*8; body(c, lean=6+.4*osc(n, 6), feet={'l': (.165, .50, 8, .02), 'r': (-.165, .50, -8, .02)}); C = np.array([0, .90, .50]); U = np.array([1, 0, 0]); R = np.array([0, np.cos(np.radians(35)), np.sin(np.radians(35))])
    for s, k in (('l', 1), ('r', -1)): g = np.radians(w)+(np.radians(14) if k > 0 else np.pi-np.radians(14)); rim = C+(U*np.cos(g)[:, None]+R*np.sin(g)[:, None])*.205; arm(c, s, rim+np.array([0, .012, 0]), [-k*.45, -.12, .9], [-k*.55, -.75, -.1], pole=[k*.8, -.8, -.5], curl=1.35, thumb=.9)
    return c
@clip
def pickup():
    n = 43; t = np.linspace(0, 1, n); w = smooth(t, .02, .45)*(1-smooth(t, .55, .98)); c = rest(1.4, False); body(c, y=-.40*w, z=-.16*w, lean=58*w, pel=.5, head=.35, feet={'l': (.13, .10, 10), 'r': (-.14, -.12, -16)}); arm(c, 'r', kf(n, [(0, (-.25, .85, .15)), (.45, (-.12, .10, .42)), (.56, (-.12, .11, .42)), (1, (-.18, 1.0, .32))]), [.15, -.9, .35], [.6, -.1, -.5], w=smooth(t, .05, .35)*(1-smooth(t, .72, 1)), curl=kf(n, [(0, .4), (.42, .2), (.55, 1.4), (1, 1.4)]))
    W, X = c.fk(); return arm(c, 'l', X[:, I['calf_l']]+np.array([-.02, .11, .0]), [-.3, -.4, .9], [0, -1, -.2], w=smooth(w, .5, 1), curl=.5)
@clip
def carry_walk():
    c = walk_(); n = c.n; st = c.speed; W, X = c.fk(); b = X[:, I['spine_03']]-X[:, I['spine_03']].mean(0)
    for s, k in (('l', 1), ('r', -1)): arm(c, s, V(n, k*.19, .98, .36)+b, [-k*.25, -.05, 1], [-k*.75, .65, 0], pole=[k*.6, -1, -.6], curl=.9)
    c.turn('spine_02', eul(x=-5)); return c
@clip
def push(): return gait(ual('Push_Loop', wide=.5))
@clip
def punch_l(): return still(ual('Punch_Jab'), planted=True)
@clip
def punch_r(): return still(ual('Punch_Cross'), planted=True)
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
@clip
def dig():
    """kahi: si alza sopra la spalla, cade davanti ai piedi, si tira indietro la terra"""
    n = 67; c = rest(2.2, breath=0); K = lambda *k: kf(n, k, True); body(c, y=K((0, -.12), (.32, -.03), (.52, -.19), (.72, -.19)), z=K((0, -.12), (.32, -.02), (.52, -.14), (.72, -.20)), lean=K((0, 48), (.32, 0), (.52, 66), (.72, 60)), twist=K((0, -4), (.32, -14), (.52, 0), (.72, -8)), feet={'l': (.13, .20, 8), 'r': (-.16, -.16, -22)}, pel=.45, head=.3)
    top = K((0, (.08, .74, .36)), (.32, (.05, 1.40, .32)), (.42, (.06, 1.22, .50)), (.52, (.06, .64, .46)), (.72, (.07, .68, .30))); bot = K((0, (-.05, .48, .60)), (.32, (-.12, 1.70, .12)), (.42, (-.08, 1.36, .66)), (.52, (-.04, .40, .74)), (.72, (-.04, .44, .54))); return tool(c, top, bot)
@clip
def reap():
    """datri (falcetto): accovacciato, la sinistra afferra il ciuffo, la destra taglia verso di se'"""
    n = 46; K = lambda *k: kf(n, k, True); c = squatting(1.5, 1, True, {'l': (.18, .16, 22), 'r': (-.18, -.02, -26)}, 50+4*osc(n, 1, .1), False, .04); c.turn('spine_02', eul(y=K((0, 5), (.35, -12), (.65, 10))))
    arm(c, 'l', K((0, (.10, .30, .62)), (.25, (.04, .28, .68)), (.65, (.05, .30, .66)), (.85, (.20, .38, .50))), [-.55, -.2, .8], [-.6, 0, -.6], pole=[1, .2, -.2], curl=K((0, .3), (.25, 1.5), (.7, 1.5), (.85, .4))); return arm(c, 'r', K((0, (-.20, .22, .52)), (.35, (-.26, .17, .66)), (.55, (-.02, .16, .62)), (.68, (.02, .18, .46)), (.85, (-.12, .22, .44))), [.35, -.45, .8], [.75, -.2, -.4], pole=[-1, .2, -.3], curl=1.6)
@clip
def sow_throw():
    """semina a spaglio: la mano pesca dal telo in vita e lancia ad arco"""
    n = 49; c = rest(1.6, breath=0); K = lambda *k: kf(n, k, True); body(c, y=-.02, lean=K((0, 10), (.3, 8), (.6, 3)), twist=K((0, 14), (.3, 6), (.58, -30), (.8, -12)), feet={'l': (.12, .14, 8), 'r': (-.12, -.12, -18)}, pel=.35); arm(c, 'l', V(n, .10, 1.0, .25), [-.95, 0, .35], [0, .7, -.7], curl=.9)
    return arm(c, 'r', K((0, (.03, 1.03, .27)), (.12, (.03, 1.0, .27)), (.34, (.04, 1.12, .42)), (.55, (-.38, 1.20, .52)), (.66, (-.60, 1.15, .22)), (.84, (-.30, 1.0, .25))), K((0, (.6, -.6, .4)), (.34, (.5, .1, .9)), (.55, (-.5, .2, .9)), (.66, (-1, .1, .2)), (.84, (.1, -.6, .7))), K((0, (.2, -.3, -.9)), (.34, (.2, .9, -.3)), (.55, (.3, .9, .1)), (.66, (0, .8, .6)), (.84, (.6, .2, -.5))), curl=K((0, .5), (.12, 1.4), (.36, 1.3), (.5, .1), (.7, .1)))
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
def wave():
    n = 61; t = np.linspace(0, 1, n); c = rest(2, False); o = np.sin(2*np.pi*t*2*2)*smooth(t, .12, .25)*(1-smooth(t, .78, .92)); body(c, lean=-2*smooth(t, 0, .2)*(1-smooth(t, .8, 1))); return arm(c, 'r', V(n, -.36-.10*o, 1.68-.02*abs(o), .20), V(n, -.42*o, 1, .05), [0, 0, 1], pole=[-1, -.9, -.1], w=smooth(t, 0, .24)*(1-smooth(t, .76, 1)), curl=.1, shrug=5)
@clip
def namaste():
    c = rest(2.5); n = c.n; b = osc(n); body(c, lean=6+1.2*b, head=-.8)
    for s, k in (('l', 1), ('r', -1)): arm(c, s, V(n, k*.002, 1.25+.003*b, .27), [0, 1, .30], [-k, 0, 0], pole=[k*1., -.8, -.1], curl=.05, thumb=.3)
    return c
@clip
def talk(): return over(ual('Idle_Talking_Loop'), .6)
@clip
def talk_b(): return over(ual('Sitting_Talking_Loop'), .35)
@clip
def phone():
    """guarda il telefono nella destra, davanti al petto"""
    c = rest(3); b = osc(c.n); body(c, lean=4, pel=.1, head=-3.6+.15*b); return arm(c, 'r', V(c.n, -.07, 1.24+.003*b, .33), [.34, .62, .52], [.22, .62, -.62], pole=[-.6, -1, -.3], curl=.8, thumb=.8+.5*np.maximum(0, osc(c.n, 2, .1))**2)
@clip
def drink():
    n = 73; t = np.linspace(0, 1, n); c = rest(2.4, False); u = smooth(t, .28, .42)*(1-smooth(t, .70, .84)); body(c, lean=-9*u, pel=.1, head=-1.6); return arm(c, 'r', kf(n, [(0, (-.25, .9, .15)), (.24, (-.12, 1.28, .34)), (.42, (-.045, 1.60, .225)), (.70, (-.045, 1.63, .225)), (.86, (-.12, 1.28, .34)), (1, (-.2, .95, .25))]), V(n, .55, .35+.25*u, .15), V(n, .25, .1, -1), pole=[-1, -.7, .1], w=smooth(t, 0, .22)*(1-smooth(t, .82, 1)), curl=1.15)
BEAT = 4        # battiti in 2,4 s a 100 bpm
@clip
def bhangra():
    """passo base: molleggio a ogni battito, ginocchio alto alternato, braccia al cielo che pompano dalle spalle"""
    n = 73; t = np.linspace(0, 1, n); c = rest(2.4, breath=0); ph = (t*BEAT) % 1; dip = np.cos(2*np.pi*t*BEAT); f = {}
    for s, k, b in (('l', 1, 0), ('r', -1, 1)): u = ((t*BEAT-b) % 2); h = np.sin(np.pi*np.clip(u, 0, 1))**1.4*(u < 1); f[s] = (k*(.13-.02*h), .02+.20*h, k*(14+8*h), .30*h, 24*h)
    sw = np.cos(np.pi*t*BEAT); s1 = np.sin(np.pi*t*BEAT); body(c, y=-.075-.035*dip, x=-.045*s1, lean=4-3*dip, twist=9*s1, side=5*s1, feet=f, pel=.3)
    for s, k in (('l', 1), ('r', -1)): p = np.sin(2*np.pi*t*BEAT+(.6 if k > 0 else 0)); arm(c, s, V(n, k*(.36+.05*p)-.05*s1, 1.80+.07*p, .16+.05*sw*k), V(n, k*(.25+.35*p), 1, .05), V(n, -k*.25, .1, 1), pole=[k*1, -.6, .1], curl=.15, thumb=.4, shrug=12+7*p)
    return c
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
