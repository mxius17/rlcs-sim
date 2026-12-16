# free-ball segments from the replays: 1.5 s where no car comes within 500 uu of the ball (ball physics only)
import numpy as np, json, glob, sys
out = []
for fn in sorted(glob.glob('rdata/*.npy')):
    m = json.load(open(fn[:-4] + '.json')); a = np.load(fn); ng = len(m['global']); n = m['n0'] + m['n1']
    ball = a[:, 0:12]; tm = a[:, 12]
    cars = [a[:, ng + i * 14: ng + i * 14 + 3] for i in range(n)]
    dmin = np.min([np.linalg.norm(c - ball[:, 0:3], axis=1) for c in cars], axis=0)
    live = np.linalg.norm(ball[:, 6:9], axis=1) > 50
    N = 45; i = 0
    while i < len(a) - N:
        seg = slice(i, i + N)
        if live[seg].all() and (dmin[seg] > 500).all() and np.all(np.diff(tm[seg]) > 0):
            out.append({'t': (tm[seg] - tm[i]).tolist(), 'p': ball[seg, 0:3].tolist(), 'v0': ball[i, 6:9].tolist(), 'w0': ball[i, 9:12].tolist()})
            i += N
        else: i += 1
print(len(out), 'segments', file=sys.stderr)
json.dump(out, open('phys/ballsegs.json', 'w'))
