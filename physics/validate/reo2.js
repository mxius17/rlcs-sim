global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
RLPhys.load().then((phys) => {
  phys.newMatch(1, 0, 1); phys.setCar(0, { p: [0, 0, 1000], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], boost: 0 });
  const tgt = RLU.lookAt([0, -1, 0.5], [0, 0, 1]), st = {};
  for (let t = 0; t < 120; t++) {
    const c = phys.read().cars[0], r = RLU.reorient(c, tgt, st, 1 / 120);
    if (t % 10 === 0) console.log(t, 'f', c.f.map((x) => x.toFixed(2)).join(','), 'w', c.w.map((x) => x.toFixed(2)).join(','), 'ctl', [r.roll, r.pitch, r.yaw].map((x) => x.toFixed(2)).join(','));
    phys.control(0, { pitch: r.pitch, yaw: r.yaw, roll: r.roll });
    const s = phys.read().cars[0]; phys.setCar(0, { p: [0, 0, 1000], f: s.f, r: s.r, u: s.u, v: [0, 0, 0], w: s.w, boost: 0 }); phys.step(1);
  }
});
