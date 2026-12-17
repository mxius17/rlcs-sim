# real demos and bumps (3v3): a demo = a car vanishing mid-play with an opponent right there; a bump = two opposing
# cars meeting (< 180 apart) where one changes velocity sharply, without a demo
import numpy as np, json, glob
mins = 0; demos = 0; bumps = 0; dspeeds = []; dwhere = []
for fn in sorted(glob.glob('rdata/*.npy')):
    m = json.load(open(fn[:-4] + '.json')); a = np.load(fn); ng = len(m['global']); n = m['n0'] + m['n1']
    if n != 6: continue
    ball = a[:, 0:12]; live = np.linalg.norm(ball[:, 6:9], axis=1) > 0
    mins += live.sum() / 30 / 60
    cars = [a[:, ng + i * 14: ng + (i + 1) * 14] for i in range(n)]
    alive = [np.linalg.norm(c[:, 0:3], axis=1) > 0 for c in cars]
    team = [i < m['n0'] for i in range(n)]
    last_bump = {}
    for i in range(n):
        ci = cars[i]
        # a demo in these replays: the car freezes where it died (for ~3 s, play going on) then teleports to a respawn
        p = ci[:, 0:3]; step = np.linalg.norm(np.diff(p, axis=0), axis=1)
        tele = np.where((step > 1500) & live[1:] & (np.linalg.norm(ball[1:, 0:2], axis=1) > 50))[0]
        for k in tele:
            k0 = k
            while k0 > 0 and step[k0 - 1] < 1 and k - k0 < 120: k0 -= 1
            if k - k0 < 60: continue  # not frozen for ~2+ s: not a respawn after a demo
            opp = [j for j in range(n) if team[j] != team[i]]
            d = [np.linalg.norm(cars[j][k0, 0:3] - p[k0]) for j in opp]
            if min(d) < 400:
                demos += 1; j = opp[int(np.argmin(d))]; dspeeds.append(np.linalg.norm(cars[j][max(0, k0 - 1), 6:9]))
                sy = 1 if team[i] else -1
                dwhere.append('victim in own third' if -sy * p[k0, 1] > 1700 else 'victim in their third' if sy * p[k0, 1] > 1700 else 'midfield')
        for j in range(i + 1, n):
            if team[i] == team[j]: continue
            cj = cars[j]; d = np.linalg.norm(ci[:, 0:3] - cj[:, 0:3], axis=1)
            close = np.where((d[1:] < 180) & alive[i][1:] & alive[j][1:] & live[1:] & alive[i][:-1] & alive[j][:-1])[0] + 1
            for k in close:
                if k + 1 >= len(d) or not (alive[i][k + 1] and alive[j][k + 1]): continue
                dvi = np.linalg.norm(ci[k + 1, 6:9] - ci[k - 1, 6:9]); dvj = np.linalg.norm(cj[k + 1, 6:9] - cj[k - 1, 6:9])
                if max(dvi, dvj) > 400 and k - last_bump.get((i, j), -99) > 30: bumps += 1; last_bump[(i, j)] = k
from collections import Counter
print('real 3v3 per game-minute: demos %.2f | bumps (no demo) %.2f | demoer speed 25/50/75 %s | where %s' % (demos / mins, bumps / mins, np.round(np.percentile(dspeeds, [25, 50, 75])), dict(Counter(dwhere))))
