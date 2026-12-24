// the keeper on real shots: collects balls on their way into the goal from matches (every car and the ball as they were),
// then replays the very same ones with other settings. node saves.js collect file games  |  node saves.js run file
// (SEED, P_JSON; BOTS=another bots.js; TRACE=1 lists every shot)
global.window = globalThis; globalThis.RocketSimWasm = require('../../js/phys/rsweb.js'); ['arena', 'rlphys', 'rlu'].forEach((f) => require('../../js/phys/' + f + '.js')); require(process.env.BOTS || '../../js/phys/bots.js');
const fs = require('fs'), [mode, file, n] = process.argv.slice(2), B = RLBots; if (process.env.P_JSON) Object.assign(B.P, JSON.parse(process.env.P_JSON));
const seed = (k) => { let rs = k | 0; Math.random = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const R = (a) => a.map((v) => Math.round(v * 1000) / 1000);
RLPhys.load().then((phys) => {
  const tick = (bots, M, ko) => { const S = phys.read(), pred = B.readPath(phys, S, M); S.kickoffPhase = ko; const roles = new Map([...B.teamRoles(S, pred, bots, 0, ko), ...B.teamRoles(S, pred, bots, 1, ko)]); bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120))); B.airAssist(phys, bots, S, 1 / 120); phys.step(1); if (B.touchHelp(phys, bots, phys.read(), ko)) M.raw = null; };
  if (mode === 'collect') { seed(5 + (+process.env.SEED || 0) * 7919); const out = [];
    for (let g = 0; g < +n; g++) { phys.newMatch(3, 3, 900 + g + (+process.env.SEED || 0) * 50); const bots = phys.cars.map((c, k) => new B.Bot(k, c.team, 90)), M = {}; let ko = true, was = -1, off = 0, h0 = phys.read().cars.map((c) => c.hitTick);
      for (let t = 0; t < 36000; t++) { tick(bots, M, ko); const A = phys.read(); if (ko && A.cars.some((c, i) => c.hitTick !== h0[i])) ko = false; if (t % 4) { if (phys.goal() < 0) continue; phys.kickoff(t); ko = true; was = -1; h0 = phys.read().cars.map((c) => c.hitTick); bots.forEach((b, k) => { bots[k] = new B.Bot(k, b.team, 90); }); M.raw = null; continue; } const pr = B.readPath(phys, A, M), q = [1, -1].map((s) => pr.find((x) => s * x.p[1] > 5130 && Math.abs(x.p[0]) < 890 && x.p[2] < 640)), tm = q[0] ? 0 : q[1] ? 1 : -1;
        if (tm >= 0 && was !== tm && !ko && q[tm].t > 0.35 && !A.cars.some((c) => c.demoed)) { out.push({ tm, t: q[tm].t, ball: { p: R(A.ball.p), v: R(A.ball.v), w: R(A.ball.w) }, cars: A.cars.map((c) => ({ p: R(c.p), f: R(c.f), r: R(c.r), u: R(c.u), v: R(c.v), w: R(c.w), boost: Math.round(c.boost) })) }); was = tm; off = 0; } else if (tm < 0 && ++off > 7) was = -1;
        if (phys.goal() >= 0) { phys.kickoff(t); ko = true; was = -1; h0 = phys.read().cars.map((c) => c.hitTick); bots.forEach((b, k) => { bots[k] = new B.Bot(k, b.team, 90); }); M.raw = null; } } }
    fs.writeFileSync(file, JSON.stringify(out)); console.log(out.length, 'shots'); return; }
  const L = JSON.parse(fs.readFileSync(file, 'utf8')), C = {}; phys.newMatch(3, 3, 7);
  L.forEach((s, k) => { phys.kickoff(3); s.cars.forEach((c, i) => phys.setCar(i, c)); phys.setBall(s.ball.p, s.ball.v, s.ball.w); phys.goal(); seed(1000 + k); const bots = phys.cars.map((c, i) => new B.Bot(i, c.team, 90)), M = {}; let goal = false; for (let t = 0; t < (s.t + 1.6) * 120; t++) { tick(bots, M, false); const g = phys.goal(); if (g >= 0) { goal = g === s.tm; break; } }
    const b = s.t < 0.6 ? '<0.6s' : s.t < 1 ? '0.6-1s' : s.t < 1.6 ? '1-1.6s' : '>1.6s', x = C[b] || (C[b] = [0, 0]); x[0]++; if (!goal) x[1]++; if (process.env.TRACE) console.log('#', k, s.t.toFixed(2), goal ? 'GOAL' : 'kept out'); });
  console.log(JSON.stringify(C));
});
