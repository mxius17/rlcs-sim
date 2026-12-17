// offset -> ball direction map for a flip (started 400 out) and for driving through, at a few speeds
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js');
RLPhys.load().then((phys) => {
  for (const mode of ['flip', 'drive']) for (const V of [1200, 1800, 2300]) {
    const row = [];
    for (const off of [0, 15, 30, 45, 60, 75, 90, 105]) {
      phys.newMatch(1, 0, 1);
      phys.setCar(0, { p: [-off, -1500, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, V, 0], boost: 0 });
      phys.setBall([0, 0, 93], [0, 0, -1]); let t0 = -1, out = 'x';
      for (let t = 0; t < 400; t++) {
        const c = phys.read().cars[0]; if (t0 < 0 && Math.hypot(c.p[0], c.p[1]) < 400) t0 = t;
        const q = t0 < 0 || mode === 'drive' ? -1 : (t - t0) / 120, o = { throttle: 1 };
        if (q >= 0) { if (q < 0.07) o.jump = true; else if (q < 0.1) o.jump = false; else if (q < 0.13) { o.jump = true; o.pitch = -1; } else o.pitch = -0.2; }
        phys.control(0, o); phys.step(1);
        if (phys.read().cars[0].hitTick >= 0) { for (let k = 0; k < 6; k++) phys.step(1); const v = phys.read().ball.v; out = `${Math.round(Math.atan2(v[0], v[1]) * 57.3)}/${Math.round(Math.hypot(...v))}`; break; }
      }
      row.push(`${off}:${out}`);
    }
    console.log(mode, V, 'offset:dir/speed', row.join('  '));
  }
});
