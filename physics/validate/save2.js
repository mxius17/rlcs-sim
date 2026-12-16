global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot } = RLBots;
RLPhys.load().then((phys) => {
  phys.newMatch(1, 1, 1);
  phys.setCar(0, { p: [150, -4700, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], boost: 60 });
  const bp = [700, -2600, 93], tgt = [-500, -5300, 93], spd = 3000, d = [tgt[0] - bp[0], tgt[1] - bp[1]], T = Math.hypot(...d) / spd;
  phys.setBall(bp, [d[0] / T, d[1] / T, 0]);
  const S = phys.read(), pred = phys.predict(120, 3), b = new Bot(0, 0, 92);
  console.log('sign', b.sign, 'pred0', JSON.stringify(pred[0]), 'n', pred.length);
  const inIdx = pred.findIndex((q) => -b.sign * q.p[1] > 5050 && Math.abs(q.p[0]) < 950 && q.p[2] < 700);
  console.log('inIdx', inIdx, inIdx >= 0 && pred[inIdx].t, 'reach', JSON.stringify(b.reach(S.cars[0], pred.slice(0, inIdx + 1), 700)), 'react', b.sk.react);
});
