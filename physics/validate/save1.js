global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');

const { Bot, teamRoles } = RLBots;
RLPhys.load().then((phys) => {
  phys.newMatch(1, 1, 1);
  phys.setCar(0, { p: [150, -4700, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], boost: 60 });
  phys.setCar(1, { p: [3500, 4000, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], boost: 0 });
  const bp = [700, -2600, 93], tgt = [-500, -5300, 93], spd = 3000, d = [tgt[0] - bp[0], tgt[1] - bp[1]], T = Math.hypot(...d) / spd;
  phys.setBall(bp, [d[0] / T, d[1] / T, 0]);
  const b = new Bot(0, 0, 92), b1 = new Bot(1, 1, 60);
  for (let t = 0; t < 120 * 1.6; t++) {
    const S = phys.read(), pred = phys.predict(120, 3), roles = teamRoles(S, pred, [b, b1], 0, false), o = b.think(S, pred, roles.get(b), 1 / 120);
    if (t % 8 === 0) console.log((t / 120).toFixed(2), 'role', roles.get(b), 'seq', b.seq && b.seq.kind, 'car', S.cars[0].p.map(Math.round).join(','), 'ball', S.ball.p.map(Math.round).join(','), 'ctl', JSON.stringify({ t: +o.throttle.toFixed(1), s: +o.steer.toFixed(1), j: o.jump, b: o.boost }));
    phys.control(0, o); phys.control(1, {}); phys.step(1); const g = phys.goal(); if (g >= 0) { console.log('GOAL at', (t / 120).toFixed(2)); break; }
  }
});
