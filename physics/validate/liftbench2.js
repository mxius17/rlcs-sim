// which touch sends a ground ball high? car at speed V straight at a ball rolling toward / away from it;
// mechanics: drive through, jump at D, jump at D then front flip after F
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js');
RLPhys.load().then((phys) => {
  const out = {};
  for (const V of [1200, 1800]) for (const bv of [-400, 0]) for (const [nm, D, F, flipPitch] of [['drive', 0, 0, 0], ['jump@250', 250, 0, 0], ['jump@400', 400, 0, 0], ['jump@500', 500, 0, 0], ['jump@400+flip.15', 400, 0.15, -1], ['jump@500+flip.2', 500, 0.2, -1], ['jump@600+flip.25', 600, 0.25, -1], ['jump@400+backflip.15', 400, 0.15, 1]]) {
    phys.newMatch(1, 0, 1);
    phys.setCar(0, { p: [0, -2000, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, V, 0], boost: 0 });
    phys.setBall([0, 0, +process.env.BZ], [0, bv, +(process.env.BVZ || -100)]);
    let t0 = -1, res = null;
    for (let t = 0; t < 480; t++) {
      const c = phys.read().cars[0], b = phys.read().ball, d = Math.hypot(b.p[0] - c.p[0], b.p[1] - c.p[1], b.p[2] - c.p[2]);
      const o = { throttle: 1 };
      if (D && t0 < 0 && d < D) t0 = t;
      if (t0 >= 0) { const q = (t - t0) / 120; if (q < 0.1) o.jump = true; else if (F && q >= F && q < F + 0.04) { o.jump = true; o.pitch = flipPitch; } }
      phys.control(0, o); phys.step(1);
      if (phys.read().cars[0].hitTick >= 0) { for (let k = 0; k < 6; k++) phys.step(1); const v = phys.read().ball.v; res = [Math.round(v[2]), Math.round(Math.hypot(v[0], v[1]))]; break; }
    }
    (out[nm] = out[nm] || []).push(res ? `${res[0]}/${res[1]}` : 'miss');
  }
  console.log('vz/horizontal speed after the touch, for V 1200 & 1800 x ball rolling -400/0/+400:');
  for (const [k, v] of Object.entries(out)) console.log('  ' + k.padEnd(22), v.join('  '));
});
