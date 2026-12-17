# where do real high balls (z > 1000) come from? the last event before the ball climbed through 600: a car touch
# (and how high the ball was then) or a wall / ceiling bounce
import numpy as np, json, glob
G = 650
src = {}; tot = 0; climbs = 0
for fn in sorted(glob.glob('rdata/*.npy')):
    m = json.load(open(fn[:-4] + '.json')); a = np.load(fn); ng = len(m['global']); n = m['n0'] + m['n1']
    if n != 6: continue
    ball = a[:, 0:12]; bp = ball[:, 0:3]; bv = ball[:, 6:9]; live = np.linalg.norm(bv, axis=1) > 0
    dv = np.diff(bv, axis=0) + np.array([0, 0, G / 30])
    cars = [a[:, ng + i * 14: ng + (i + 1) * 14] for i in range(n)]
    dmin = np.min([np.linalg.norm(bp - c[:, 0:3], axis=1) for c in cars], axis=0)
    ev = np.where(live[:-1] & (np.linalg.norm(dv, axis=1) > 300))[0]  # velocity jumps: touches or bounces
    kind = {}
    for k in ev:
        if dmin[k] < 260: kind[k] = 'touch'
        else:
            p = bp[k]
            kind[k] = 'floor' if p[2] < 200 else ('side wall' if abs(p[0]) > 3700 else ('back wall' if abs(p[1]) > 4800 else ('ceiling' if p[2] > 1850 else 'other')))
    evs = np.array(sorted(kind))
    # each climb through z=600 that goes on above 1000
    z = bp[:, 2]
    up = np.where((z[:-1] < 600) & (z[1:] >= 600) & live[:-1])[0]
    for u in up:
        seg = z[u:u + 90]
        if seg.max() < 1000: continue
        climbs += 1
        prev = evs[evs <= u]
        if not len(prev): continue
        k = prev[-1]; kd = kind[k]
        if kd == 'touch': kd = 'touch, ball ' + ('high (>300)' if z[k] > 300 else 'low (<300)')
        src[kd] = src.get(kd, 0) + 1
mins = 0
print('climbs to >1000:', climbs, {k: round(v / climbs, 2) for k, v in sorted(src.items(), key=lambda x: -x[1])})
