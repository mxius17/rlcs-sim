global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const { Bot } = RLBots; const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  phys.newMatch(1, 0, 1); phys.setCar(0, { p: [0, 0, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], boost: 50 });
  const b = new Bot(0, 0, 90); b.startSeq('halfflip', { roll: 1 }); let t = 0;
  for (; t < 1.6 * 120; t++) { const S = phys.read(); const o = { throttle: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, handbrake: false }; if (b.seq) b.runSeq(S.cars[0], 1 / 120, o); else o.throttle = 1; phys.control(0, o); phys.step(1); }
  const c = phys.read().cars[0]; console.log('after 1.6 s: facing', c.f.map((x) => x.toFixed(2)).join(','), 'up', c.u.map((x) => x.toFixed(2)).join(','), 'velocity y', Math.round(c.v[1]), 'onGround', c.onGround);
});
