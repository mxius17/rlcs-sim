global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const { Bot, teamRoles } = RLBots; const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  phys.newMatch(3, 3, 4); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90)); let kickoff = true, pred = phys.predict(160, 3);
  const where = {}; let shown = 0;
  for (let tick = 0; tick < 120 * 120; tick++) {
    const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
    const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
    bots.forEach((b) => { const o = b.think(S, pred, roles.get(b), 1 / 120); phys.control(b.i, o); const c = S.cars[b.i];
      if (roles.get(b) === 'back' && len(c.v) < 500 && c.onGround && tick % 30 === 0) {
        const sy = b.sign * c.p[1]; const k = (Math.abs(c.p[0]) > 3700 ? 'sidewall ' : '') + (sy < -4900 ? 'own goal line ' : sy < -4000 ? 'near own goal ' : 'field ') + (c.p[2] > 40 ? 'on wall/ramp' : '');
        where[k] = (where[k] || 0) + 1;
        if (shown++ < 8) console.log('slow back', Math.round(c.p[0]), Math.round(c.p[1]), Math.round(c.p[2]), 'v', Math.round(len(c.v)), 'fwd', c.f.map((x) => x.toFixed(2)).join(','), 'ctl thr', o.throttle.toFixed(2), 'steer', o.steer.toFixed(2), 'hb', o.handbrake, 'ball', S.ball.p.map(Math.round).join(','));
      } });
    phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; } const A = phys.read(); if (A.cars.some((c) => c.hitTick >= 0 && A.tick - c.hitTick < 2)) kickoff = false;
  }
  console.log(where);
});
