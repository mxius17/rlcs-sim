# real wall play (3v3): time on walls, touches made from the wall, flights (air >600) that start from a wall
import numpy as np, json, glob
G = 650
wall_t = alive_t = 0; wall_touch = 0; flights = 0; wall_flights = 0; mins = 0; wall_drives = 0
for fn in sorted(glob.glob('rdata/*.npy')):
    m = json.load(open(fn[:-4] + '.json')); a = np.load(fn); ng = len(m['global']); n = m['n0'] + m['n1']
    if n != 6: continue
    ball = a[:, 0:12]; bv = ball[:, 6:9]; live = np.linalg.norm(bv, axis=1) > 0
    mins += live.sum() / 30 / 60 * n
    dv = np.diff(bv, axis=0) + np.array([0, 0, G / 30])
    for i in range(n):
        c = a[:, ng + i * 14: ng + (i + 1) * 14]; alive = np.linalg.norm(c[:, 0:3], axis=1) > 0
        x, y, z = c[:, 0], c[:, 1], c[:, 2]
        nearwall = (np.abs(x) > 3900) | (np.abs(y) > 4950) | (np.abs(x) + np.abs(y) > 8000 - 250)
        ground = z < 25; wall = (~ground) & nearwall & (z < 1950) & (z > 150); air = (~ground) & (~nearwall)
        wall_t += (wall & alive & live).sum(); alive_t += (alive & live).sum()
        # wall drives: stretches on a wall reaching 500+ high
        seg = np.where(np.diff(np.r_[0, (wall & alive).astype(int), 0]))[0].reshape(-1, 2)
        wall_drives += sum(1 for s0, s1 in seg if s1 - s0 > 6 and z[s0:s1].max() > 500)
        d = np.linalg.norm(ball[:, 0:3] - c[:, 0:3], axis=1)
        t = np.where(alive[:-1] & live[:-1] & (np.linalg.norm(dv, axis=1) > 400) & (d[:-1] < 260))[0]
        t = t[np.r_[True, np.diff(t) > 8]] if len(t) else t
        wall_touch += sum(1 for k in t if wall[k])
        seg = np.where(np.diff(np.r_[0, ((~ground) & (~(wall & (z > 150))) & alive).astype(int), 0]))[0].reshape(-1, 2)
        for s0, s1 in seg:
            if s1 - s0 < 6 or z[s0:s1].max() < 600: continue
            flights += 1
            if s0 > 0 and wall[s0 - 1]: wall_flights += 1
print('real 3v3 per player-minute: time on walls (above 150) %.3f | wall drives (to 500+) %.2f | touches from a wall %.2f | flights >600 %.2f of which start from a wall %.2f (%.0f%%)' % (wall_t / alive_t, wall_drives / mins, wall_touch / mins, flights / mins, wall_flights / mins, 100 * wall_flights / max(1, flights)))
