// how far does a dodge carry a standing car? (side, diagonal, front) - displacement and height over time
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js');
RLPhys.load().then((phys) => {
  for (const [nm, fx, rx, v0] of [['side', 0, 1, 0], ['diag', 0.7, 0.7, 0], ['front', 1, 0, 0], ['side@800', 0, 1, 800]]) {
    phys.newMatch(1, 0, 1);
    phys.setCar(0, { p: [0, -4000, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, v0, 0], boost: 0 });
    const row = [];
    for (let t = 0; t < 120; t++) {
      const q = t / 120, o = { throttle: v0 ? 1 : 0 };
      if (q < 0.07) o.jump = true; else if (q < 0.1) o.jump = false; else if (q < 0.13) { o.jump = true; o.pitch = -fx; o.yaw = rx; }
      phys.control(0, o); phys.step(1);
      if ((t + 1) % 12 === 0) { const c = phys.read().cars[0]; row.push(`${((t + 1) / 120).toFixed(1)}s lat ${Math.round(-c.p[0])} fwd ${Math.round(c.p[1] + 4000 - v0 * (t + 1) / 120)} z ${Math.round(c.p[2])}`); }
    }
    console.log(nm.padEnd(9), row.join(' | '));
  }
});
