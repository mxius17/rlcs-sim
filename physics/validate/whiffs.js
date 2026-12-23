// misses as a viewer sees them: a car closes in on the ball, comes within a car's length and goes past without a touch -
// on the ground too. One JSON line per miss: what it was doing, by how much and which way it missed, and whether another
// car had just played the ball away. usage: SEED=1 node whiffs.js games   (sums: whiffs.sh)
global.window = globalThis; globalThis.RocketSimWasm = require('../../js/phys/rsweb.js'); ['arena', 'rlphys', 'rlu', 'bots'].forEach((f) => require('../../js/phys/' + f + '.js'));
const { Bot, teamRoles } = RLBots; let PM = {}; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
let rs = 1234567 + (+process.env.SEED || 0) * 7919; Math.random = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], L = (a) => Math.hypot(...a), R = Math.round;
// gap between the ball's surface and the car's box (Octane)
const gapOf = (c, p) => { const r = sub(p, c.p), l = [dot(r, c.f) - 13.9, dot(r, c.r), dot(r, c.u) - 20.8], h = [59, 42.1, 18.1], d = l.map((v, i) => Math.max(0, Math.abs(v) - h[i])); return [L(d) - 92, l]; };
RLPhys.load().then((phys) => { let touches = 0; const GN = +process.argv[2] || 2;
  for (let g = 0; g < GN; g++) { PM = {}; phys.newMatch(3, 3, 900 + g + (+process.env.SEED || 0) * 50); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90)); let ko = true, pred, last = phys.read().cars.map((c) => c.hitTick), any = -999, anyK = -1; const E = bots.map(() => null), done = bots.map(() => -999), jumped = bots.map(() => null);
    for (let t = 0; t < 36000; t++) { const S = phys.read(); pred = RLBots.readPath(phys, S, PM); S.kickoffPhase = ko; const roles = new Map([...teamRoles(S, pred, bots, 0, ko), ...teamRoles(S, pred, bots, 1, ko)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120))); RLBots.airAssist(phys, bots, S, 1 / 120);
      bots.forEach((b, k) => { const c = S.cars[k]; if (c.demoed) { E[k] = null; return; } const [gap, l] = gapOf(c, S.ball.p), rel = sub(c.v, S.ball.v), clos = dot(rel, sub(S.ball.p, c.p)) / (L(sub(S.ball.p, c.p)) || 1);
        const mode = b.aer ? 'aerial' : b.carry ? 'carry' : b.seq ? b.seq.kind : (b.dbg || '?'), e = E[k];
        if (!e) { if (!ko && gap < 260 && clos > 350 && t - done[k] > 60) E[k] = { t0: t, gap, at: t, mode0: mode, clos0: R(clos) }; if (!E[k]) return; }
        const q = E[k]; if (gap <= q.gap) Object.assign(q, { gap, at: t, l: l.map(R), mode, role: roles.get(b), bz: R(S.ball.p[2]), cz: R(c.p[2]), gnd: c.onGround, bv: R(L(S.ball.v)), cv: R(L(c.v)), clos: Math.max(q.clos || 0, R(clos)), sq: b.seq ? b.seq.kind : '', bs: R(c.boost), toOwn: (c.team ? -1 : 1) * c.v[1] < 0, face: R(100 * dot(c.f, sub(S.ball.p, c.p)) / L(sub(S.ball.p, c.p))) });
        if (gap > q.gap + 60 && t - q.at > 6 || t - q.t0 > 150) { if (q.gap < 170 && q.gap > 3) console.log(JSON.stringify({ ...q, gap: R(q.gap), dur: t - q.t0, other: q.at - any < 50 && anyK !== k ? (bots[anyK].team === b.team ? 'mate' : 'opp') : '', g })); E[k] = null; done[k] = t; } });
      phys.step(1); if (phys.goal() >= 0) { phys.kickoff(t); ko = true; E.fill(null); bots.forEach((b) => { b.seq = null; b.aer = null; b.carry = null; }); last = phys.read().cars.map((c) => c.hitTick); continue; }
      phys.read().cars.forEach((c, k) => { if (c.hitTick >= 0 && c.hitTick - last[k] > 0) { if (c.hitTick - last[k] > 6) touches++; any = t; anyK = k; ko = false; E[k] = null; done[k] = t; } last[k] = c.hitTick; }); } }
  console.log(JSON.stringify({ touches, games: GN })); });
