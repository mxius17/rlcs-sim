#!/usr/bin/env python3
"""Packs the goals of goalbank.js into js/phys/goalbank.js: picks the best, at most a few of each combination.
   python3 physics/tools/packbank.py out.js max file.jsonl ...
   Format: gzip (base64) of: length of the head (4 bytes), head (JSON, one entry a goal), then for every goal its numbers column by column, each as the
   difference to the one before (zigzag, 7 bits a byte)."""
import sys, json, gzip, base64, re, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../js/')
app = open(R + 'app.js').read()
def table(name):
    t = re.search(r'const ' + name + r' = \{(.*?)\};', app, re.S).group(1)
    return {k: float(v) for k, v in re.findall(r"(\w+): ([\d.]+)", t)}
MD, SR = table('MECH_DIFF'), table('STYLE_RARITY')
diff1 = lambda k: MD.get(k, round(SR.get(k, 0) / 6, 1))
W = [1, .5, .3, .2, .1]
diff = lambda m: round(sum(d * (W[i] if i < 5 else .1) for i, d in enumerate(sorted((diff1(k) for k in m), reverse=True))), 1)
def construct(x):
    """How the goal came about, read off the recording: who hit the ball before the scorer got it. Returns (name, seconds before the goal, that car's slot) or None: all his own work."""
    F = x['frames']; n = (len(F[0]) - 3) // 10; i = x['i'] if x.get('i', -1) in (0, 1, 2) else None; hits = []
    dist = lambda f, j: sum((f[3 + j * 10 + k] - f[k]) ** 2 for k in range(3)) ** .5
    for t in range(2, len(F)): # a touch: the ball changes its way next to a car (gravity, 30 pictures a second, taken out)
        a, b, c = F[t - 2], F[t - 1], F[t]; dv = [((c[k] - b[k]) - (b[k] - a[k])) * 30 + (21.7 if k == 2 else 0) for k in range(3)]; j = min(range(n), key=lambda q: min(dist(b, q), dist(c, q)))
        if sum(q * q for q in dv) ** .5 > 170 and min(dist(b, j), dist(c, j)) < 215 and (not hits or hits[-1][1] != j or t - hits[-1][0] > 4): hits.append((t, j))
    if i is None: i = min(range(3), key=lambda j: sum(dist(f, j) for f in F))
    mine = [h for h in hits if h[1] == i]; others = [h for h in hits if h[1] != i]
    if not mine: return None
    last = mine[-1]; before = [h for h in others if h[0] < last[0]]
    if not before: return None
    o = before[-1]; first = min((h for h in mine if h[0] > o[0]), key=lambda h: h[0]); gap = (first[0] - o[0]) / 30
    if gap > 3.2 or gap < .25 or F[first[0]][2] < 330: return None # (too long ago, a fifty-fifty, or not in the air)
    at = round((len(F) - 1 - o[0]) / 30, 2); still = [f for f in F[:max(1, o[0] - 1)] if abs(f[0]) < 60 and abs(f[1]) < 60 and f[2] < 110]
    if len(still) > 12: return ('kickoffgoal', at, o[1])
    if o[1] > 2: return ('steal', at, o[1])
    board = any(F[t - 1][0] > 4850 and F[t - 1][0] - F[t - 2][0] > 5 and F[t][0] - F[t - 1][0] < -5 for t in range(o[0] + 2, first[0]))
    return ('boardpass' if board else 'teampass', at, o[1])
out, cap = sys.argv[1], int(sys.argv[2]); L = []; BAD = {}
for f in sys.argv[3:]:
    for l in open(f):
        x = json.loads(l); c9 = construct(x)
        if x.get('by') and (not c9 or c9[0] != {'pass': 'teampass', 'kickoff': 'kickoffgoal'}.get(x['by'], x['by'])): BAD[x['by'] + ' > ' + str(c9 and c9[0])] = BAD.get(x['by'] + ' > ' + str(c9 and c9[0]), 0) + 1; continue
        x['c'] = c9
        if c9:
            single = not x['reset'] and not any(re.search(r'read$|skim$|pinch$|psycho|tap$', k) for k in x['mech']) and c9[0] == 'teampass'
            if single: x['mech'], x['at'] = x['mech'] + ['aerialredirect'], x['at'] + [round(min(x['at'] + [c9[1] - .3, .6]), 2)]
            if c9[0] not in x['mech']: x['mech'], x['at'] = [c9[0]] + x['mech'], [c9[1]] + x['at']
            if x['at'][0] < max(x['at']): z = sorted(zip(x['at'], x['mech']), key=lambda q: -q[0]); x['mech'], x['at'] = [q[1] for q in z], [q[0] for q in z]
        x['d'] = round(diff(x['mech']) + 3 * max(0, x['reset'] - 1), 1); F = x['frames']
        # no clip in which a car is blown up and comes back somewhere else
        if any(abs(b[3 + j * 10 + k] - a[3 + j * 10 + k]) > 110 for a, b in zip(F, F[1:]) for j in range(6) for k in range(3)): continue
        # every move must be in the picture, with a run-up: names are only true if you can see it
        A = [t for k, t in zip(x['mech'], x['at']) if k not in ('ceiling', 'fullfield')] + ([c9[1]] if c9 else [])
        if len(F) < 120 or max(A + [0]) > (len(F) - 1) / 30 - 0.4: continue
        # as many flip resets named as there are contacts of the wheels with the ball
        rn = [k for k in x['mech'] if re.search(r'reset$|^(maktuf|murie|shay|jakze|rapid|tko|evample|cabbage)$', k)]
        if rn:
            sc, on, cn = min(range(3), key=lambda j: sum(sum((f[3 + j * 10 + k] - f[k]) ** 2 for k in range(3)) ** .5 for f in F)), 0, 0
            for f in F:
                o = 3 + sc * 10; v = [f[k] - f[o + k] for k in range(3)]; d = sum(q * q for q in v) ** .5; u = -sum(v[k] * f[o + 6 + k] for k in range(3)) / (d or 1)
                if d < 158 and u > .74 and f[2] > 230: cn += not on; on = 1
                elif d > 150 or u < .5: on = 0
            if cn < len(rn): continue
        e = F[-1]
        if min(((e[3 + j * 10] - e[0]) ** 2 + (e[4 + j * 10] - e[1]) ** 2) ** .5 for j in (3, 4, 5)) > 1400: continue # nobody there to beat
        if x['c'] and not x['reset'] and x['sp'] < 95 and not any(re.search(r'fullfield|skim$|psycho|kuxir|pinch$', k) for k in x['mech']): continue # (the list asks for that much)
        if x['sp'] < 45: continue # (no jaw drops at that speed)
        L.append(x)
L.sort(key=lambda x: (-x['d'], -x['sp'])); seen = {}; ups = {}; K = []
for x in L:
    c = '+'.join(sorted(x['mech'])); n = seen.get(c, 0)
    w0 = tuple(round(v / 40) for v in x['frames'][0][:3]) + (x.get('i', 0),) + tuple(k for k in x['mech'] if re.search(r'reset$|^(maktuf|murie|shay|evample)$', k) and x['reset'] > 1); ups[w0] = ups.get(w0, 0)
    if ups[w0] >= 4: continue # (four finishes of the same run-up at the most; with several resets: of the same row of resets)
    if n >= (4 if any(k == 'flipreset' for k in x['mech']) else 7) or (x['d'] < float(os.environ.get('MIND', 0)) and not (not x['reset'] and (x['sp'] >= 150 or (x['c'] and x['sp'] >= 95) or (x['d'] >= 5.5 and any(re.search('skim|psycho|fullfield|read$|pass$|steal|kickoffgoal', k) for k in x['mech']))))): continue # (a pinch at 150 km/h or a skim needs no difficulty)
    seen[c] = n + 1; ups[w0] += 1; K.append((n, x))
K.sort(key=lambda q: (q[0], -q[1]['d'])); K = [x for n, x in K[:cap]]
def num(v, o):
    z = (v << 1) ^ (v >> 63) if v >= 0 else ((-v) << 1) - 1
    while z > 127: o.append((z & 127) | 128); z >>= 7
    o.append(z)
body, head = bytearray(), []
for x in K:
    F = x['frames']; w = len(F[0]); s = len(body)
    for k in range(w):
        o = (k - 3) % 10; m = 100 if k > 2 and 2 < o < 9 else 1; p = 0
        for f in F:
            v = int(round((f[k] or 0) * m)); num(v - p, body); p = v
    # who scored: the car of side A that was at the ball last
    at = lambda f, j: ((f[3 + j * 10] - f[0]) ** 2 + (f[4 + j * 10] - f[1]) ** 2 + (f[5 + j * 10] - f[2]) ** 2) ** .5
    near = [sum(at(f, j) for f in F) for j in range(3)] if x['reset'] else [-max([k for k, f in enumerate(F) if at(f, j) < 190] or [-1]) for j in range(3)]
    runs = globals().setdefault('RUNS', {}); head.append({'u': runs.setdefault(tuple(round(v / 40) for v in F[0][:3]) + (x.get('i', 0),), len(runs)), 'm': x['mech'], 'a': x['at'], 's': x['style'], 'k': x['sp'], 'f': x['foes'], 'r': x['reset'], 'n': len(F), 'w': w, 'b': len(body) - s, 'o': x.get('o', 0), 'i': x['i'] if x.get('i', -1) in (0, 1, 2) else near.index(min(near)), 'd': x['d']}); [head[-1].__setitem__('p' if x['c'][2] < 3 else 'q', x['c'][2])] if x['c'] else 0
    if F[0][2] < 400 and any(b[2] < 110 for b in F[:25]): head[-1]['z'] = 1
h = json.dumps(head, separators=(',', ':')).encode(); z = gzip.compress(len(h).to_bytes(4, 'little') + h + bytes(body), 9, mtime=0)
open(out, 'w').write('/* Goals played in the physics engine, found with a long search (physics/tools/goalbank.js). Packed by physics/tools/packbank.py, read by js/app.js. */\nwindow.RLGoalBank = "' + base64.b64encode(z).decode() + '";\n')
print('not what it was meant to be:', BAD)
C = {'+'.join(sorted(x['mech'])) for x in K}; M = {k for x in K for k in x['mech']}
print(len(L), 'found,', len(K), 'kept,', len(C), 'combinations,', len(M), 'mechanics, difficulty', K and min(x['d'] for x in K), '-', K and max(x['d'] for x in K), '|', os.path.getsize(out) // 1024, 'KB'); print(' '.join(f"{k}:{sum(k in x['mech'] for x in K)}" for k in sorted(M, key=lambda k: -sum(k in x['mech'] for x in K))))
