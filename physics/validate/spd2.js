global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  phys.newMatch(3, 3, 3); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
  let kickoff = true, pred = phys.predict(160, 3); const H = {}; let N = 0;
  for (let tick = 0; tick < 120 * 120; tick++) {
    const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
    const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
    bots.forEach((b) => { b.dbg = null; const o = b.think(S, pred, roles.get(b), 1 / 120); phys.control(b.i, o); const c = S.cars[b.i]; if (!c.onGround || b.seq || b.aer) return;
      const k = roles.get(b) + ':' + (b.dbg || '-'); N++;
      const h = H[k] || (H[k] = { n: 0, v: 0, boost: 0, bl: 0, ang: 0 }); h.n++; h.v += len(c.v); h.boost += o.boost ? 1 : 0; h.bl += c.boost; h.ang += Math.abs(o.steer); });
    phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; } const A = phys.read(); if (A.cars.some((c) => c.hitTick >= 0 && c.hitTick > A.tick - 2)) kickoff = false;
  }
  for (const [k, h] of Object.entries(H).sort((a, b) => b[1].n - a[1].n)) console.log(k.padEnd(20), 'share', (h.n / N).toFixed(3), 'speed', Math.round(h.v / h.n), 'boosting', (h.boost / h.n).toFixed(2), 'boostLvl', Math.round(h.bl / h.n), '|steer|', (h.ang / h.n).toFixed(2));
});
