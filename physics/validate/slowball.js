global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const { Bot, teamRoles } = RLBots; const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  const H = {}; let n = 0;
  for (let g = 0; g < 2; g++) {
    phys.newMatch(3, 3, g + 31); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90)); let kickoff = true, pred = phys.predict(160, 3), kStart = 0;
    for (let tick = 0; tick < 120 * 120; tick++) {
      const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)));
      phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; kStart = tick; continue; }
      const A = phys.read(); if (A.cars.some((c) => c.hitTick >= 0 && A.tick - c.hitTick < 2)) kickoff = false;
      if (tick % 12) continue; n++;
      if (len(A.ball.v) >= 500 || len(A.ball.v) < 1) continue;
      const b = A.ball.p, dists = A.cars.map((c) => len([c.p[0] - b[0], c.p[1] - b[1], c.p[2] - b[2]])).sort((x, y) => x - y);
      const k = (tick - kStart < 120 * 4 ? 'within 4 s of kickoff ' : '') + (kickoff ? 'KICKOFF ' : '') + (Math.abs(b[0]) > 3700 || Math.abs(b[1]) > 4800 ? 'by a wall ' : 'open field ') + (b[2] > 160 ? 'in air/on car ' : 'on ground ') + '| nearest car ' + (dists[0] < 250 ? 'on it' : dists[0] < 800 ? 'close' : 'far') + (dists[1] < 300 ? ' + 2nd car on it' : '');
      H[k] = (H[k] || 0) + 1;
      if (k.includes('close') && !k.includes('KICK') && (globalThis.shown = (globalThis.shown || 0) + 1) <= 12) { const ci = A.cars.map((c, i) => [i, len([c.p[0] - b[0], c.p[1] - b[1], c.p[2] - b[2]])]).sort((x, y) => x[1] - y[1])[0][0], c = A.cars[ci], bb = bots[ci]; console.log('  slow ball', b.map(Math.round).join(','), 'v', Math.round(len(A.ball.v)), '| nearest car', ci, 'role', roles.get(bb), 'dist', Math.round(len([c.p[0] - b[0], c.p[1] - b[1], 0])), 'speed', Math.round(len(c.v)), 'onGround', c.onGround, 'seq', bb.seq && bb.seq.kind, 'aer', !!bb.aer, 'facing ball', (( (b[0]-c.p[0])*c.f[0] + (b[1]-c.p[1])*c.f[1]) / Math.max(1, Math.hypot(b[0]-c.p[0], b[1]-c.p[1]))).toFixed(2), 'boost', Math.round(c.boost)); }
    }
  }
  console.log('slow-ball share of time', (Object.values(H).reduce((a, b) => a + b, 0) / n).toFixed(2)); for (const [k, v] of Object.entries(H).sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(String(v).padStart(4), k);
});
