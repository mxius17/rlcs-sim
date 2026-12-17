// pure flip mechanics: car driving straight (+y) at a still ball, front/diagonal flip started at distance D, the ball off
// the car's centre line by `off`. Where does the ball go? usage: node flipbench.js [speed]
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js');
const V = +(process.argv[2] || 1600);
RLPhys.load().then((phys) => {
  const rows = [];
  for (const off of [-60, -30, 0, 30, 60]) for (const D of [220, 300, 380, 460]) for (const rx of [0, 'side']) {
    phys.newMatch(1, 0, 1);
    phys.setCar(0, { p: [off, -1500, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, V, 0], boost: 0 });
    phys.setBall([0, 0, 93], [0, 0, -1]);
    let t0 = -1, res = 'miss';
    for (let t = 0; t < 400; t++) {
      const c = phys.read().cars[0], dist = Math.hypot(c.p[0], c.p[1]);
      // car-frame side of the ball: + means toward the car's right vector r (here r = -x)
      const side = (0 - c.p[0]) * c.r[0] + (0 - c.p[1]) * c.r[1];
      if (t0 < 0 && dist < D) t0 = t;
      const q = t0 < 0 ? -1 : (t - t0) / 120, o = { throttle: 1 };
      if (q >= 0) { const sx = rx === 'side' ? Math.max(-1, Math.min(1, side / 60)) : 0; if (q < 0.07) o.jump = true; else if (q < 0.1) o.jump = false; else if (q < 0.13) { o.jump = true; o.pitch = -1; o.yaw = sx; } else o.pitch = -0.2; }
      phys.control(0, o); phys.step(1);
      const A = phys.read(); if (A.cars[0].hitTick >= 0) { for (let k = 0; k < 6; k++) phys.step(1); const v = phys.read().ball.v; res = { ang: Math.round(Math.atan2(v[0], v[1]) * 57.3), spd: Math.round(Math.hypot(...v)), vz: Math.round(v[2]), tFlip: +(((t - t0) / 120).toFixed(2)) }; break; }
    }
    rows.push(`off ${off} D ${D} ${rx === 0 ? 'front' : 'diag '}: ${typeof res === 'string' ? res : `ball dir ${res.ang}deg speed ${res.spd} vz ${res.vz} contact ${res.tFlip}s after flip start`}`);
  }
  console.log(rows.join('\n'));
});
