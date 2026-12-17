// physics games: demos and bumps per game-minute (definitions as physics/tools/demoreal.py)
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
if (process.env.HOOK) require(process.env.HOOK);
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const len = (a) => Math.hypot(a[0], a[1], a[2]), G = +(process.argv[2] || 2);
RLPhys.load().then((phys) => {
  let live = 0, demos = 0, bumps = 0, goals = 0; const sp = [];
  for (let g = 0; g < G; g++) {
    phys.newMatch(3, 3, 130 + g + (+process.env.SEED || 0) * 100); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
    let kickoff = true, pred = phys.predict(160, 3), prev = phys.read(); const wasD = prev.cars.map(() => false), lastB = {};
    for (let tick = 0; tick < 120 * 150; tick++) {
      const S = phys.read(); if (tick % 12 === 0) pred = phys.predict(160, 3); S.kickoffPhase = kickoff;
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)));
      phys.step(1); if (phys.goal() >= 0) { goals++; phys.kickoff(tick); kickoff = true; prev = phys.read(); continue; }
      const A = phys.read(); live++;
      A.cars.forEach((c, k) => {
        if (c.hitTick >= 0 && kickoff && c.hitTick > A.tick - 2) kickoff = false;
        if (c.demoed && !wasD[k]) { demos++; const opp = A.cars.filter((q) => q.team !== c.team && !q.demoed).sort((x, y) => len([x.p[0] - c.p[0], x.p[1] - c.p[1], 0]) - len([y.p[0] - c.p[0], y.p[1] - c.p[1], 0]))[0]; if (opp) sp.push(len(prev.cars[A.cars.indexOf(opp)].v)); }
        wasD[k] = c.demoed;
        for (let j = k + 1; j < A.cars.length; j++) { const q = A.cars[j]; if (q.team === c.team || c.demoed || q.demoed) continue;
          if (len([c.p[0] - q.p[0], c.p[1] - q.p[1], c.p[2] - q.p[2]]) < 180) { const dv = Math.max(len([c.v[0] - prev.cars[k].v[0], c.v[1] - prev.cars[k].v[1], c.v[2] - prev.cars[k].v[2]]), len([q.v[0] - prev.cars[j].v[0], q.v[1] - prev.cars[j].v[1], q.v[2] - prev.cars[j].v[2]])) * 4;
            if (dv > 400 && tick - (lastB[k + '-' + j] || -999) > 120 && !q.demoed && !c.demoed) { bumps++; lastB[k + '-' + j] = tick; } } }
      });
      prev = A;
    }
  }
  const gm = live / 120 / 60; sp.sort((a, b) => a - b);
  console.log(JSON.stringify({ demos: +(demos / gm).toFixed(2), bumps: +(bumps / gm).toFixed(2), demoerSpeedMed: Math.round(sp[sp.length >> 1] || 0), goalsPer5: +(goals / gm * 5).toFixed(1) }));
});
