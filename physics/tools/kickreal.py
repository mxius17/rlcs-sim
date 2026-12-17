# real kickoffs (3v3): time from the kickoff to the first touch, the taker's speed at the touch, peak speed in the
# first 0.9 s, the second man's distance from the ball at the touch, and who has the ball 1.5 s later
import numpy as np, json, glob
G = 650
R = {'t': [], 'spd': [], 'peak': [], 'cheat': [], 'ballSpd': [], 'side15': []}
for fn in sorted(glob.glob('rdata/*.npy')):
    m = json.load(open(fn[:-4] + '.json')); a = np.load(fn); ng = len(m['global']); n = m['n0'] + m['n1']
    if n != 6: continue
    ball = a[:, 0:12]; bp = ball[:, 0:3]; bv = ball[:, 6:9]
    cars = [a[:, ng + i * 14: ng + (i + 1) * 14] for i in range(n)]
    still = (np.linalg.norm(bp[:, :2], axis=1) < 5) & (np.linalg.norm(bv, axis=1) < 1)
    starts = np.where(still[:-1] & ~still[1:])[0]  # ball leaves the centre spot
    for s in starts:
        # kickoff start: when cars began moving (walk back while the ball sat still)
        k0 = s
        while k0 > 0 and still[k0 - 1]: k0 -= 1
        # cars start at countdown end: first frame any car moves
        mv = [np.argmax(np.linalg.norm(c[k0:s + 1, 6:9], axis=1) > 50) for c in cars]
        go = k0 + min(mv)
        tt = (s - go) / 30
        if not (1.5 < tt < 4): continue
        d = [np.linalg.norm(c[s, 0:3] - bp[s]) for c in cars]
        tk = int(np.argmin(d)); team = tk < m['n0']
        R['t'].append(tt); R['spd'].append(np.linalg.norm(cars[tk][s, 6:9]))
        R['peak'].append(max(np.linalg.norm(cars[tk][go:go + 27, 6:9], axis=1)))
        mates = [i for i in range(n) if (i < m['n0']) == team and i != tk]
        R['cheat'].append(min(d[i] for i in mates))
        k15 = min(len(bp) - 1, s + 45); R['ballSpd'].append(np.linalg.norm(bv[k15]))
        R['side15'].append(abs(bp[k15, 1]))
pc = lambda k, q: np.round(np.percentile(R[k], q), 2)
print('real kickoffs', len(R['t']))
print(' time to first touch 25/50/75', pc('t', [25, 50, 75]))
print(' taker speed at touch 25/50/75', pc('spd', [25, 50, 75]), '| peak speed in first 0.9 s 50%', pc('peak', [50]))
print(' second man distance from the ball at the touch 25/50/75', pc('cheat', [25, 50, 75]))
print(' 1.5 s later: ball speed 50%', pc('ballSpd', [50]), '| |ball y| 25/50/75', pc('side15', [25, 50, 75]))
