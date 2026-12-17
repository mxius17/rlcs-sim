// aerial bench: ball floating ahead at a height, car on the ground facing it; does the bot get there and touch it?
global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
if (process.env.RLU_CFG) Object.assign(RLU.CFG, JSON.parse(process.env.RLU_CFG)); if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const { Bot } = RLBots; const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  phys.newMatch(1, 0, 1);
  let ok = 0, n = 0; const rows = [];
  for (const z of [400, 700, 1000, 1400]) for (const dy of [800, 1500, 2300]) for (const vz0 of [0, 400]) {
    n++;
    phys.setCar(0, { p: [0, -dy, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 900, 0], boost: 100 });
    phys.setBall([0, 0, z], [0, 0, vz0 || -1]);
    const b = new Bot(0, 0, 97); b.aer = null; let hit = false, planned = false, minD = 1e9;
    const h0 = phys.read().cars[0].hitTick;
    for (let t = 0; t < 120 * 3.5; t++) {
      const S = phys.read(), pred = phys.predict(140, 3);
      phys.control(0, b.think(S, pred, 'attack', 1 / 120)); if (b.aer) planned = true;
      phys.step(1); const A = phys.read(); minD = Math.min(minD, len([A.ball.p[0] - A.cars[0].p[0], A.ball.p[1] - A.cars[0].p[1], A.ball.p[2] - A.cars[0].p[2]]));
      if (A.cars[0].hitTick !== h0 && A.cars[0].hitTick >= 0) { hit = A.ball.p[2] > 250; break; }
    }
    if (hit) ok++;
    rows.push(`z${z} d${dy} vz${vz0}: ${planned ? 'aerial' : 'no aerial'} ${hit ? 'HIT' : 'miss (closest ' + Math.round(minD) + ')'}`);
  }
  console.log(rows.join('\n')); console.log('hit', ok, 'of', n);
});
