global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const { Bot, teamRoles } = RLBots; const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  phys.newMatch(3, 3, 3); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
  let kickoff = true, pred = phys.predict(160, 3); const H = {};
  for (let tick = 0; tick < 120 * 90; tick++) {
    const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
    const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
    bots.forEach((b) => { const r = roles.get(b), o = b.think(S, pred, r, 1 / 120); phys.control(b.i, o); const c = S.cars[b.i]; const k = r + (b.seq ? '+seq' : '') + (b.aer ? '+aer' : '') + (c.onGround ? '' : ' air');
      const h = H[k] || (H[k] = { n: 0, v: 0, thr: 0, boost: 0, hb: 0, slow: 0 }); h.n++; h.v += len(c.v); h.thr += o.throttle; h.boost += o.boost ? 1 : 0; h.hb += o.handbrake ? 1 : 0; h.bl = (h.bl || 0) + c.boost; h.ang = (h.ang || 0) + Math.abs(o.steer); if (len(c.v) < 500) h.slow++; });
    phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; } const A = phys.read(); if (A.cars.some((c) => c.hitTick >= 0 && c.hitTick > A.tick - 2)) kickoff = false;
  }
  for (const [k, h] of Object.entries(H).sort((a, b) => b[1].n - a[1].n)) console.log(k.padEnd(18), 'share', (h.n / 120 / 90 / 6).toFixed(2), 'speed', Math.round(h.v / h.n), 'throttle', (h.thr / h.n).toFixed(2), 'boost', (h.boost / h.n).toFixed(2), 'slide', (h.hb / h.n).toFixed(2), 'slow<500', (h.slow / h.n).toFixed(2), 'boostLevel', Math.round(h.bl / h.n), '|steer|', (h.ang / h.n).toFixed(2));
});
