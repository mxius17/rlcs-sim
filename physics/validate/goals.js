global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const { Bot, teamRoles } = RLBots; const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  const sum = {};
  for (let g = 0; g < 4; g++) {
    phys.newMatch(3, 3, g + 11); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90)); let kickoff = true, pred = phys.predict(160, 3), lastTouch = -1, roleLog = [], saveT = [-1e9, -1e9];
    let last = phys.read().cars.map((c) => c.hitTick);
    for (let tick = 0; tick < 120 * 120; tick++) {
      const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)));
      for (const [b, r] of roles) if (r === 'save') { saveT[b.team] = tick; }
      phys.step(1);
      const A = phys.read(); A.cars.forEach((c, k) => { if (c.hitTick >= 0 && c.hitTick !== last[k]) { last[k] = c.hitTick; lastTouch = k; kickoff = false; } });
      const sc = phys.goal();
      if (sc >= 0) {
        const def = A.cars.filter((c) => c.team !== sc), own = lastTouch >= 0 && A.cars[lastTouch].team !== sc;
        const defNear = Math.min(...def.map((c) => len([c.p[0] - A.ball.p[0], c.p[1] - A.ball.p[1], c.p[2] - A.ball.p[2]])));
        const k = (own ? 'OWN GOAL' : 'shot') + ' | ball ' + (len(A.ball.v) > 1500 ? 'fast' : 'slow') + ' | nearest defender ' + (defNear < 800 ? '<800' : defNear < 2000 ? '<2000' : 'far') + ' | save attempted ' + (tick - saveT[1 - sc] < 360 ? 'yes' : 'no');
        sum[k] = (sum[k] || 0) + 1;
        phys.kickoff(tick); kickoff = true; bots.forEach((b) => { b.seq = null; b.aer = null; });
      }
    }
  }
  console.log(sum);
});
