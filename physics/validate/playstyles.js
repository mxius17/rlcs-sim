// what each playstyle does in full physics games. Every game: three styles a side (the same three on both), so everybody
// meets the same opposition. usage: node playstyles.js games seed rating [plain]  -> JSON: per style, per game
global.window = globalThis; globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/stats.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots, [G, SEED, RT] = process.argv.slice(2, 5).map(Number), plain = process.argv[5] === 'plain', GOAL_Y = 5120, TICK = 1 / 120; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const ST = Object.keys(RLStats.STYLES), out = {}, tot = { games: 0, goals: 0, shots: 0, saves: 0, assists: 0, demos: 0 };
let sd = SEED * 7919 + 13; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
RLPhys.load().then((phys) => {
  const T0 = Date.now(), MAX = +(process.env.MAXS || 80) * 1000;
  for (let g = 0; g < G && Date.now() - T0 < MAX; g++) {
    phys.newMatch(3, 3, SEED * 1000 + g); const a = ST[(g * 3 + SEED) % 10], b = ST[(g * 3 + SEED + 1 + (g % 3)) % 10], c = ST[(g * 3 + SEED + 5 + (g % 4)) % 10], tri = [a, b, c], names = process.env.ALL ? Array(6).fill(process.env.ALL) : tri.concat(tri);
    const bots = phys.cars.map((q, i) => new Bot(i, q.team, q.team && process.env.RT2 ? +process.env.RT2 : RT, plain ? undefined : RLStats.bot({ name: 'p' + i + g + SEED, rating: q.team && process.env.RT2 ? +process.env.RT2 : RT, ps: names[i] })));
    const N = bots.map(() => ({ goals: 0, shots: 0, saves: 0, assists: 0, demos: 0, touches: 0, air: 0, flicks: 0, dribs: 0, dribT: 0, resets: 0, rsTry: 0, passes: 0, carry: 0, attack: 0, back: 0, speed: 0, n: 0, depth: 0 }));
    const M = {}; let last = phys.read().cars.map((q) => q.hitTick), kick = true, t = 0, roles = null, pend = null, tl = [], demo = phys.read().cars.map(() => false), tick = 0, wasF = bots.map(() => 0), wasC = bots.map(() => null);
    while (t < 300) {
      const S = phys.read(); tick++; const pred = RLBots.readPath(phys, S, M); if (!roles || tick % 6 === 0 || kick) roles = new Map([...teamRoles(S, pred, bots, 0, kick), ...teamRoles(S, pred, bots, 1, kick)]); S.kickoffPhase = kick;
      bots.forEach((q) => phys.control(q.i, q.think(S, pred, roles.get(q), TICK))); RLBots.airAssist(phys, bots, S, TICK); phys.step(1); t += TICK; const A = phys.read(); if (RLBots.touchHelp) RLBots.touchHelp(phys, bots, A, kick);
      if (tick % 12 === 0 && !kick) bots.forEach((q, i) => { const R = roles.get(q), n = N[i], k = A.cars[i]; n.n++; if (R === 'attack') n.attack++; if (R === 'back' || R === 'guard' || R === 'save') n.back++; n.depth += q.sign * k.p[1]; n.speed += Math.hypot(k.v[0], k.v[1]); });
      bots.forEach((q, i) => { const n = N[i]; if ((q.flicks || 0) > wasF[i]) { n.flicks++; wasF[i] = q.flicks; } if (q.carry && !wasC[i]) n.carry++; wasC[i] = q.carry; n.resets = q.resetShots || 0; n.dribs = q.dribs || 0; n.rsTry = q.rsTried || 0; if (q.gaveT != null && q.gaveT !== q._pt) { q._pt = q.gaveT; n.passes++; } if (q.drib && q.drib.on) n.dribT += TICK; const k = A.cars[i]; if (k.demoed && !demo[i]) { const by = bots.map((o, j) => [j, Math.hypot(...[0, 1, 2].map((x) => A.cars[j].p[x] - k.p[x]))]).filter(([j]) => A.cars[j].team !== k.team).sort((x, y) => x[1] - y[1])[0]; N[by[0]].demos++; } demo[i] = k.demoed; });
      A.cars.forEach((k, i) => { if (k.hitTick < 0 || k.hitTick === last[i]) return; const fresh = k.hitTick - last[i] > 12; last[i] = k.hitTick; if (!fresh) return; kick = false; const n = N[i]; n.touches++; if (!k.onGround && A.ball.p[2] > 300) n.air++; const dir = k.team ? -1 : 1, into = pred.some((q) => -dir * q.p[1] > GOAL_Y + 46 && Math.abs(q.p[0]) < 893 && q.p[2] < 643); if (into) n.saves++; tl.push({ i, t, team: k.team }); if (phys.predict(150, 4).some((q) => dir * q.p[1] > GOAL_Y + 46 && Math.abs(q.p[0]) < 893 && q.p[2] < 643)) { if (!(pend && pend.i === i && t - pend.t < 2)) n.shots++; pend = { i, t }; } });
      const scored = phys.goal(); if (scored >= 0) { const team = scored, by = tl.filter((q) => q.team === team).pop(); if (by) { N[by.i].goals++; const as = tl.filter((q) => q.team === team && q.i !== by.i && by.t - q.t < 4).pop(); if (as) N[as.i].assists++; } phys.kickoff(tick); kick = true; roles = null; tl = []; pend = null; M.raw = null; bots.forEach((q) => { q.seq = q.aer = q.carry = q.drib = q.ceil = null; q.kick = null; q.kickSF = false; q.hunt = null; }); last = phys.read().cars.map((q) => q.hitTick); }
    }
    { const ga = N.slice(0, 3).reduce((a, n) => a + n.goals, 0), gb = N.slice(3).reduce((a, n) => a + n.goals, 0); tot.winA = (tot.winA || 0) + (ga > gb ? 1 : ga === gb ? 0.5 : 0); tot.gA = (tot.gA || 0) + ga; tot.gB = (tot.gB || 0) + gb; }
    tot.games++; N.forEach((n, i) => { const o = (out[names[i]] = out[names[i]] || { g: 0 }); o.g++; Object.entries(n).forEach(([k, v]) => { o[k] = (o[k] || 0) + (['attack', 'back', 'speed', 'depth'].includes(k) ? v / Math.max(1, n.n) : v); }); ['goals', 'shots', 'saves', 'assists', 'demos'].forEach((k) => { tot[k] += n[k]; }); });
  }
  console.log(JSON.stringify({ tot, out }));
});
