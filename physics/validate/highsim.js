// sim: climbs of the ball through 600 that go on above 1000, per minute, and what sent it up (as tools/highball.py)
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
if (process.env.HOOK) require(process.env.HOOK);
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const len = (a) => Math.hypot(a[0], a[1], a[2]), G = +(process.argv[2] || 2);
RLPhys.load().then((phys) => {
  let climbs = 0, live = 0; const src = {};
  for (let g = 0; g < G; g++) {
    phys.newMatch(3, 3, 70 + g + (+process.env.SEED || 0) * 100); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
    let kickoff = true, pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick), prevV = phys.read().ball.v, lastEv = null, zPrev = 93, climbAt = -1, maxZ = 0;
    for (let tick = 0; tick < 120 * 150; tick++) {
      const S = phys.read(); if (tick % 12 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)));
      phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; climbAt = -1; continue; }
      const A = phys.read(), B = A.ball; live++;
      let touched = false;
      A.cars.forEach((c, k) => { if (c.hitTick >= 0 && c.hitTick - last[k] > 12) { last[k] = c.hitTick; kickoff = false; touched = true; } });
      const dv = len([B.v[0] - prevV[0], B.v[1] - prevV[1], B.v[2] - prevV[2] + 650 / 120]);
      if (touched) lastEv = 'touch, ball ' + (B.p[2] > 300 ? 'high (>300)' : 'low (<300)');
      else if (dv > 300) lastEv = B.p[2] < 200 ? 'floor' : Math.abs(B.p[0]) > 3700 ? 'side wall' : Math.abs(B.p[1]) > 4800 ? 'back wall' : B.p[2] > 1850 ? 'ceiling' : 'other';
      prevV = B.v;
      if (zPrev < 600 && B.p[2] >= 600) { climbAt = tick; maxZ = 0; climbSrc = lastEv; }
      if (climbAt >= 0) { maxZ = Math.max(maxZ, B.p[2]); if (tick - climbAt > 270) climbAt = -1; else if (maxZ >= 1000) { climbs++; src[climbSrc] = (src[climbSrc] || 0) + 1; climbAt = -1; } }
      zPrev = B.p[2];
    }
  }
  const mins = live / 120 / 60;
  console.log(JSON.stringify({ climbsPerMin: +(climbs / mins).toFixed(2), climbs, src: Object.fromEntries(Object.entries(src).map(([k, v]) => [k, +(v / climbs).toFixed(2)])) }));
});
var climbSrc = null;
