# real multi-touch air plays: a player touching the ball again before landing (air dribbles / double touches), and
# air touches in a row by teammates (aerial passes)
import numpy as np, json, glob
G = 650
mins = 0; seqs = {2: 0, 3: 0, 4: 0}; airT = 0; passes = 0
for fn in sorted(glob.glob('rdata/*.npy')):
    m = json.load(open(fn[:-4] + '.json')); a = np.load(fn); ng = len(m['global']); n = m['n0'] + m['n1']
    if n != 6: continue
    ball = a[:, 0:12]; bv = ball[:, 6:9]; live = np.linalg.norm(bv, axis=1) > 0
    mins += live.sum() / 30 / 60
    dv = np.diff(bv, axis=0) + np.array([0, 0, G / 30])
    T = []
    for i in range(n):
        c = a[:, ng + i * 14: ng + (i + 1) * 14]; alive = np.linalg.norm(c[:, 0:3], axis=1) > 0
        d = np.linalg.norm(ball[:, 0:3] - c[:, 0:3], axis=1)
        t = np.where(alive[:-1] & live[:-1] & (np.linalg.norm(dv, axis=1) > 250) & (d[:-1] < 260))[0]
        t = t[np.r_[True, np.diff(t) > 6]] if len(t) else t
        z = c[:, 2]
        for k in t: T.append((k, i, i < m['n0'], z[k]))
        # same player, airborne (z > 150 and no floor contact between touches)
        air = [k for k in t if z[k] > 150]
        run = 1
        for j in range(1, len(air)):
            k0, k1 = air[j - 1], air[j]
            if k1 - k0 < 75 and z[k0:k1 + 1].min() > 60: run += 1
            else:
                if run >= 2: seqs[min(run, 4)] += 1
                run = 1
        if run >= 2: seqs[min(run, 4)] += 1
        airT += len(air)
    T.sort()
    for j in range(1, len(T)):
        (k0, i0, b0, z0), (k1, i1, b1, z1) = T[j - 1], T[j]
        if b0 == b1 and i0 != i1 and z0 > 300 and z1 > 300 and k1 - k0 < 60: passes += 1
print('real 3v3 per game-minute: air touches %.2f | same-player air chains: 2 touches %.2f, 3 %.2f, 4+ %.2f | air-to-air team passes %.2f' % (airT / mins, seqs[2] / mins, seqs[3] / mins, seqs[4] / mins, passes / mins))
