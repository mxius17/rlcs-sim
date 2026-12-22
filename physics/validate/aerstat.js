global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON)); const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  const R = { starts: 0, hits: 0, highBallSecs: 0, attackerOnGroundHighBall: 0, reasons: {} };
  let mins = 0;
  for (let g = 0; g < 3; g++) {
    phys.newMatch(3, 3, g + 21); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90)); let kickoff = true, pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick); const was = bots.map(() => false);
    for (let tick = 0; tick < 120 * 120; tick++) {
      const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b, k) => {
        const role = roles.get(b), c = S.cars[b.i];
        if (role === 'attack' && c.onGround && !b.aer && S.ball.p[2] > 300 && tick % 12 === 0) {
          R.attackerOnGroundHighBall++;
          // why no aerial? check the plan's gates
          const why = c.boost <= 12 ? 'boost<=12' : (() => { const a = b.planAerial(c, pred); return a ? 'would go' : 'no feasible point'; })();
          R.reasons[why] = (R.reasons[why] || 0) + 1;
        }
        phys.control(b.i, b.think(S, pred, role, 1 / 120));
        if (b.aer && !was[k]) R.starts++; was[k] = !!b.aer;
      });
      phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; bots.forEach((b) => { b.aer = null; b.seq = null; }); continue; }
      const A = phys.read(); if (A.ball.p[2] > 300) R.highBallSecs += 1 / 120;
      A.cars.forEach((c, k) => { if (c.hitTick >= 0 && c.hitTick - last[k] > 15) { last[k] = c.hitTick; kickoff = false; if (bots[k].aer || (!c.onGround && c.p[2] > 250)) R.hits++; } });
    }
    mins += 2;
  }
  console.log('per minute: aerial starts', (R.starts / mins).toFixed(1), '| air touches', (R.hits / mins).toFixed(1), '| ball above 300 uu', Math.round(R.highBallSecs / mins), 's/min | attacker on ground while ball high: samples', R.attackerOnGroundHighBall, JSON.stringify(R.reasons));
});
