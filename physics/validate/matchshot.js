// in-match shooting: of the touches a team makes in its attacking third, how many are heading into the goal?
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require(process.env.BOTS || '../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const G = +(process.argv[2] || 2), NP = +(process.env.NP || 3);
RLPhys.load().then((phys) => {
  let att = 0, onT = 0, goals = 0, pend = [];
  for (let g = 0; g < G; g++) {
    phys.newMatch(NP, NP, +(process.env.SEED || 1) * 10 + g); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
    let kickoff = true, pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick);
    for (let tick = 0; tick < 120 * 120; tick++) {
      const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)));
      phys.step(1); if (phys.goal() >= 0) { goals++; phys.kickoff(tick); kickoff = true; pend = []; continue; }
      const A = phys.read();
      A.cars.forEach((c, k) => { if (c.hitTick >= 0 && c.hitTick - last[k] > 12) { last[k] = c.hitTick; kickoff = false; const sg = c.team === 0 ? 1 : -1; if (sg * A.ball.p[1] > 1700) pend.push({ at: tick + 6, sg }); } });
      pend = pend.filter((q) => { if (tick < q.at) return true; att++; const P = phys.predict(120, 3); if (P.some((s) => q.sg * s.p[1] > 5150 && Math.abs(s.p[0]) < 893 && s.p[2] < 640)) onT++; return false; });
    }
  }
  console.log(JSON.stringify({ attackingThirdTouches: att, onTarget: onT, onTargetPct: +(onT / att * 100).toFixed(1), goalsPer5min: +(goals / G / 2 * 5).toFixed(1) }));
});
