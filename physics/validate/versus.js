// one version of the bots against another: which really plays better? usage: node versus.js games  (SEED; OLD=path to another
// bots.js; A_JSON / B_JSON parameter changes for the new / the other side). They swap ends every game. Sums: versus.sh
global.window = globalThis; globalThis.RocketSimWasm = require('../../js/phys/rsweb.js'); ['arena', 'rlphys', 'rlu'].forEach((f) => require('../../js/phys/' + f + '.js'));
const fs = require('fs'), NEW = require('path').join(__dirname, '../../js/phys/bots.js'), load = (p, j) => { new Function(fs.readFileSync(p, 'utf8'))(); const B = globalThis.RLBots; if (j) Object.assign(B.P, JSON.parse(j)); return B; };
const X = [load(NEW, process.env.A_JSON), load(process.env.OLD || NEW, process.env.B_JSON)], path = load(NEW).readPath;
let rs = 1234567 + (+process.env.SEED || 0) * 7919; Math.random = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const late = [], into = (P, V, sg) => { if (sg * V[1] < 200) return false; const t = (sg * 5120 - P[1]) / V[1]; if (t < 0 || t > 2.5) return false; const x = P[0] + V[0] * t, z = P[2] + V[2] * t - 325 * t * t; return Math.abs(x) < 893 && z < 642 && z > -400; };
RLPhys.load().then((phys) => { const R = { games: 0, goals: [0, 0], touches: [0, 0], half: 0, n: 0, shots: [0, 0], wins: [0, 0] };
  for (let g = 0; g < (+process.argv[2] || 2); g++) { const of = (team) => (team + g + (+process.env.SEED || 0)) % 2, M = {}, sc = [0, 0]; phys.newMatch(3, 3, 300 + g + (+process.env.SEED || 0) * 50); R.games++;
    const bots = phys.cars.map((c, k) => new X[of(c.team)].Bot(k, c.team, 90)); let ko = true, last = phys.read().cars.map((c) => c.hitTick);
    for (let t = 0; t < 36000; t++) { const S = phys.read(), pred = path(phys, S, M); S.kickoffPhase = ko;
      const roles = new Map(); [0, 1].forEach((tm) => X[of(tm)].teamRoles(S, pred, bots, tm, ko).forEach((r, b) => { if (b.team === tm) roles.set(b, r); }));
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120))); [0, 1].forEach((tm) => X[of(tm)].airAssist(phys, bots.filter((b) => b.team === tm), S, 1 / 120));
      const pb = S.ball; phys.step(1); [0, 1].forEach((tm) => { const Y = X[of(tm)]; if (Y.touchHelp && Y.touchHelp(phys, bots.filter((b) => b.team === tm), phys.read(), ko)) M.raw = null; }); const gl = phys.goal(); if (gl >= 0) { sc[of(gl)]++; R.goals[of(gl)]++; phys.kickoff(t); ko = true; M.raw = null; bots.forEach((b) => { b.seq = null; b.aer = null; b.carry = null; }); last = phys.read().cars.map((c) => c.hitTick); continue; }
      const A = phys.read(); while (late.length && late[0][0] <= t) { const [, tm, was] = late.shift(); if (!was && into(A.ball.p, A.ball.v, tm ? -1 : 1)) R.shots[of(tm)]++; } R.n++; if ((of(0) === 0 ? 1 : -1) * A.ball.p[1] > 0) R.half++; A.cars.forEach((c, k) => { if (c.hitTick >= 0 && c.hitTick - last[k] > 6) { ko = false; R.touches[of(c.team)]++; late.push([t + 5, c.team, into(pb.p, pb.v, c.team ? -1 : 1)]); } last[k] = c.hitTick; }); }
    late.length = 0; if (sc[0] !== sc[1]) R.wins[sc[0] > sc[1] ? 0 : 1]++; }
  console.log(JSON.stringify(R)); });
