// bouncing-ball bench: a ball dropping / bouncing ahead of a moving car; does the bot meet it in the air, and where does it go?
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot } = RLBots;
RLPhys.load().then((phys) => {
  const rows = []; let air = 0, n = 0, fwd = 0; const zs = [], vzs = [];
  for (const z of [250, 450, 700]) for (const dy of [1000, 1800]) for (const vy of [-500, 0, 500]) for (const vx of [0, 400]) {
    n++; phys.newMatch(1, 0, 1);
    phys.setCar(0, { p: [-300, -dy - 2000, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 1200, 0], boost: 0 });
    phys.setBall([0, -2000, z], [vx, vy, 300]);
    const b = new Bot(0, 0, 95); let h0 = phys.read().cars[0].hitTick, res = 'no touch';
    for (let t = 0; t < 120 * 3; t++) {
      const S = phys.read(), pred = phys.predict(140, 3);
      phys.control(0, b.think(S, pred, 'attack', 1 / 120)); phys.step(1); const A = phys.read();
      if (A.cars[0].hitTick !== h0 && A.cars[0].hitTick >= 0) {
        const bz = A.ball.p[2]; for (let k = 0; k < 8; k++) phys.step(1); const v = phys.read().ball.v;
        const inAir = bz > 150; air += inAir; zs.push(bz); vzs.push(v[2]); fwd += v[1] > 300;
        res = `touch at z${Math.round(bz)} t${(t / 120).toFixed(2)} ball v ${v.map(Math.round).join(',')}`; break;
      }
    }
    rows.push(`z${z} d${dy} vy${vy} vx${vx}: ${res}`);
  }
  const pc = (a, q) => { a = a.slice().sort((x, y) => x - y); return Math.round(a[Math.floor(q * (a.length - 1))]); };
  if (process.argv[2] === 'v') console.log(rows.join('\n'));
  console.log(`touched with ball above 150: ${air}/${n} | sent upfield ${fwd}/${n} | touch z 25/50/75 ${[0.25, 0.5, 0.75].map((q) => pc(zs, q))} | ball vz after 50/75 ${pc(vzs, 0.5)} ${pc(vzs, 0.75)}`);
});
