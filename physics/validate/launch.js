global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const { Bot, teamRoles } = RLBots;
RLPhys.load().then((phys) => {
  const el = [], sp = [], gz = []; let kickoff = true;
  for (let g = 0; g < 3; g++) {
    phys.newMatch(3, 3, g + 5); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90)); let pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick), pend = [];
    for (let tick = 0; tick < 120 * 120; tick++) {
      const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)));
      phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; continue; }
      const A = phys.read();
      A.cars.forEach((c, k) => { if (c.hitTick >= 0 && c.hitTick - last[k] > 15) { last[k] = c.hitTick; kickoff = false; pend.push({ at: tick + 8, z: A.ball.p[2] }); } });
      pend = pend.filter((q) => { if (tick < q.at) return true; const v = A.ball.v; el.push(Math.atan2(v[2], Math.hypot(v[0], v[1])) * 57.3); sp.push(Math.hypot(...v)); gz.push(q.z); return false; });
    }
  }
  const pc = (a, q) => { a = a.slice().sort((x, y) => x - y); return Math.round(a[Math.floor(q * (a.length - 1))]); };
  const g = el.filter((_, i) => gz[i] < 200), ai = el.filter((_, i) => gz[i] >= 200);
  console.log('sim touches', el.length, '| launch elevation 25/50/75%:', [0.25, 0.5, 0.75].map((q) => pc(el, q)), '| speed after 50%:', pc(sp, 0.5), '| ground-ball share', (g.length / el.length).toFixed(2), 'elev 50%', pc(g, 0.5), '| air-ball elev 50%', pc(ai, 0.5));
});
