"""Our own Soccar arena collision meshes (RocketSim .cmf format: int32 nTris, int32 nVerts, tris int32x3, verts float32x3
in Bullet units = uu/50), built from the published field measurements - not dumped from the game.
RocketSim adds the floor, ceiling (z=2048) and side walls (x=+-4096) as planes itself; these meshes add the back walls
with the goal openings, the goals, the 45-degree corners and the curved quarter pipes (radius 256) at floor and ceiling."""
import struct, math, sys, os
EX, EY, H = 4096.0, 5120.0, 2048.0
CUT = float(os.environ.get('ARENA_CUT', 1152))  # corner: |x| + |y| = EX + EY - CUT
GW, GH, GD = 892.755, 642.775, 880.0
R = float(os.environ.get('ARENA_RF', 256)); RC = float(os.environ.get('ARENA_RC', 512)); NSEG = 16
RV = float(os.environ.get('ARENA_RV', 950))
RB = float(os.environ.get('ARENA_RB', 160))  # the floor ramp along the back walls  # corners rounded (seen from above) where they meet the side and back walls
S = 1 / 50.0

class Mesh:
    def __init__(s): s.v, s.t, s.idx = [], [], {}
    def vert(s, p):
        key = tuple(round(c, 2) for c in p)  # shared corners are one vertex (Bullet smooths the seams between triangles)
        if key not in s.idx: s.idx[key] = len(s.v); s.v.append(p)
        return s.idx[key]
    def tri(s, a, b, c, inward):
        # wind so the face normal points into the playing space (toward `inward`, a point inside)
        A, B, C = s.v[a], s.v[b], s.v[c]
        u = [B[i] - A[i] for i in range(3)]; w = [C[i] - A[i] for i in range(3)]
        n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
        d = [inward[i] - A[i] for i in range(3)]
        if sum(n[i] * d[i] for i in range(3)) < 0: b, c = c, b
        s.t.append((a, b, c))
    def quad(s, p0, p1, p2, p3, inward):
        a, b, c, d = (s.vert(p) for p in (p0, p1, p2, p3))
        s.tri(a, b, c, inward); s.tri(a, c, d, inward)
    def write(s, path):
        with open(path, 'wb') as f:
            f.write(struct.pack('<ii', len(s.t), len(s.v)))
            for t in s.t: f.write(struct.pack('<iii', *t))
            for p in s.v: f.write(struct.pack('<fff', p[0] * S, p[1] * S, p[2] * S))

def octagon_quadrant_runs(sx, sy):
    """The wall loop in one end of the field (sign sy), from the side wall to the goal post, as (points, normals)."""
    pass

def fillet(p_prev, v, p_next, r, n=8):
    """Points rounding the corner at v (between the lines from p_prev and to p_next) with radius r."""
    if r <= 0: return [v]
    d1 = [(v[0] - p_prev[0]), (v[1] - p_prev[1])]; l1 = math.hypot(*d1); d1 = [d1[0] / l1, d1[1] / l1]
    d2 = [(p_next[0] - v[0]), (p_next[1] - v[1])]; l2 = math.hypot(*d2); d2 = [d2[0] / l2, d2[1] / l2]
    turn = math.acos(max(-1, min(1, d1[0] * d2[0] + d1[1] * d2[1]))); t = r * math.tan(turn / 2)
    a = (v[0] - d1[0] * t, v[1] - d1[1] * t); b = (v[0] + d2[0] * t, v[1] + d2[1] * t)
    pts = []
    for i in range(n + 1):  # quadratic Bezier through the corner: close to the arc for these small turns
        u = i / n; pts.append(((1 - u) ** 2 * a[0] + 2 * u * (1 - u) * v[0] + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * v[1] + u * u * b[1]))
    return pts

def wall_runs():
    """Floor-level wall outline as runs of points; each run is (list of xy points). Runs break at the goal mouths."""
    runs = []
    for sy in (1, -1):
        for sx in (1, -1):
            # side wall middle (y from 0 to EY-CUT), corner, back wall to the post
            P = [(sx * EX, 0.0), (sx * EX, sy * (EY - CUT)), (sx * (EX - CUT), sy * EY), (sx * GW, sy * EY)]
            runs.append([P[0]] + fillet(P[0], P[1], P[2], RV) + fillet(P[1], P[2], P[3], RV) + [P[3]])
    return runs

def inward_normal(a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dy)
    n = (-dy / l, dx / l)
    if n[0] * -(a[0] + b[0]) + n[1] * -(a[1] + b[1]) < 0: n = (-n[0], -n[1])
    return n

def offset_point(pts, i, d):
    """Point i of a polyline moved d inward, mitred at interior vertices (straight cut at the ends)."""
    if i == 0: n = inward_normal(pts[0], pts[1]); return (pts[0][0] + n[0] * d, pts[0][1] + n[1] * d)
    if i == len(pts) - 1: n = inward_normal(pts[-2], pts[-1]); return (pts[-1][0] + n[0] * d, pts[-1][1] + n[1] * d)
    n1, n2 = inward_normal(pts[i - 1], pts[i]), inward_normal(pts[i], pts[i + 1])
    k = 1 + n1[0] * n2[0] + n1[1] * n2[1]
    return (pts[i][0] + (n1[0] + n2[0]) * d / k, pts[i][1] + (n1[1] + n2[1]) * d / k)

def ramp(m, pts, ceiling):
    for i in range(len(pts) - 1):
        for j in range(NSEG):
            a0, a1 = (j / NSEG) * math.pi / 2, ((j + 1) / NSEG) * math.pi / 2
            ring = []
            back = abs(abs(pts[i][1]) - EY) < 1e-6 and abs(abs(pts[i + 1][1]) - EY) < 1e-6
            for a in (a0, a1):
                r = RC if ceiling else (RB if back else R)
                d = r * (1 - math.sin(a)); z = r * (1 - math.cos(a))
                if ceiling: z = H - z
                ring.append([(*offset_point(pts, k, d), z) for k in (i, i + 1)])
            (p0, p1), (p2, p3) = ring
            c = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]; n = inward_normal(pts[i], pts[i + 1])
            r = RC if ceiling else R; inward = (c[0] + n[0] * 2 * r, c[1] + n[1] * 2 * r, (H - 2 * r) if ceiling else 2 * r)
            m.quad(p0, p1, p3, p2, inward)

def build():
    m = Mesh()
    centre = (0.0, 0.0, H / 2)
    for sy in (1, -1):
        Y = sy * EY
        # back wall beside the goal, and above it
        m.quad((-GW, Y, GH), (GW, Y, GH), (GW, Y, H), (-GW, Y, H), centre)
        # the goal: side walls, back, roof (inside faces)
        gin = (0.0, sy * (EY + GD / 2), GH / 2)
        D = sy * (EY + GD)
        for sx in (1, -1): m.quad((sx * GW, Y, 0), (sx * GW, D, 0), (sx * GW, D, GH), (sx * GW, Y, GH), gin)
        m.quad((-GW, D, 0), (GW, D, 0), (GW, D, GH), (-GW, D, GH), gin)
        m.quad((-GW, Y, GH), (GW, Y, GH), (GW, D, GH), (-GW, D, GH), gin)
    # the walls themselves along the outline (corners, their rounding, the back wall beside the goal), full height;
    # the side walls are RocketSim's own planes
    for run in wall_runs():
        pts = run[1:]  # from where the corner starts
        for i in range(len(pts) - 1):
            a, b = pts[i], pts[i + 1]
            if abs(a[0] - b[0]) < 1e-6 and abs(abs(a[0]) - EX) < 1e-6: continue  # still on the side wall plane
            m.quad((a[0], a[1], 0), (b[0], b[1], 0), (b[0], b[1], H), (a[0], a[1], H), centre)
    # quarter pipes along the floor (breaking at the goal mouths) and the ceiling (all the way round)
    for run in wall_runs(): ramp(m, run, False); ramp(m, run, True)
    # the ceiling ramp continues above the goal mouth
    for sy in (1, -1): ramp(m, [(GW, sy * EY), (-GW, sy * EY)], True)
    return m

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'arena_soccar.cmf'
    m = build(); m.write(out)
    print('verts', len(m.v), 'tris', len(m.t), '->', out, os.path.getsize(out), 'bytes')
