global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 57.3;
RLPhys.load().then((phys) => {
  phys.newMatch(1, 0, 1); const res = [];
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, -1, 0.5], [0.5, 0.5, -0.7], [0, 0, -1], [-0.6, -0.6, 0.5], [0.2, -1, 0]]) {
    phys.setCar(0, { p: [0, 0, 1000], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], boost: 0 });
    const tgt = RLU.lookAt(d, [0, 0, 1]), st = {}; let tDone = null;
    for (let t = 0; t < 240; t++) {
      phys.setBall([3000, 3000, 93]);
      const c = phys.read().cars[0], r = RLU.reorient(c, tgt, st, 1 / 120);
      const fwd = c.f, want = [tgt[0][0], tgt[1][0], tgt[2][0]];
      if (tDone == null && ang(fwd, want) < 5 && Math.hypot(...c.w) < 0.5) tDone = t / 120;
      phys.control(0, { pitch: r.pitch, yaw: r.yaw, roll: r.roll });
      // hold the car in place (gravity off for the test) so only the turn is measured
      const s = phys.read().cars[0]; phys.setCar(0, { p: [0, 0, 1000], f: s.f, r: s.r, u: s.u, v: [0, 0, 0], w: s.w, boost: 0 }); phys.step(1);
    }
    const c = phys.read().cars[0]; res.push(`target ${d.join(',')}: settled ${tDone == null ? 'no' : tDone.toFixed(2) + ' s'}, final nose error ${ang(c.f, norm3([tgt[0][0], tgt[1][0], tgt[2][0]])).toFixed(1)} deg`);
  }
  function norm3(a) { const l = Math.hypot(...a); return a.map((x) => x / l); }
  console.log(res.join('\n'));
});
