// strike bench: a slow / rolling ball, a car somewhere nearby at some speed and heading. How fast does the bot get a
// touch, how hard is it, does it go the right way? usage: node strike.js [n] (SEED env)
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
let seed = +(process.env.SEED || 3); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const N = +(process.argv[2] || 40), TRACE = +(process.env.TRACE || -1);
RLPhys.load().then((phys) => {
  const T = [], V = [], up = [], fw = [], onT = [], CS = [], FL = []; let miss = 0;
  for (let i = 0; i < N; i++) {
    phys.newMatch(1, 0, 1);
    const bp = [(rnd() * 2 - 1) * 3000, (rnd() * 2 - 1) * 3500, 93], bang = rnd() * 6.28, bs = rnd() * 600;
    const d = 600 + rnd() * 2200, a = rnd() * 6.28, cp = [bp[0] + Math.cos(a) * d, bp[1] + Math.sin(a) * d, 17];
    cp[0] = Math.max(-3800, Math.min(3800, cp[0])); cp[1] = Math.max(-4800, Math.min(4800, cp[1]));
    const h = rnd() * 6.28, f = [Math.cos(h), Math.sin(h), 0], cs = rnd() * 1600;
    phys.setCar(0, { p: cp, f, r: [-f[1], f[0], 0], u: [0, 0, 1], v: [f[0] * cs, f[1] * cs, 0], boost: 50 });
    phys.setBall(bp, [Math.cos(bang) * bs, Math.sin(bang) * bs, -1]);
    const b = new Bot(0, 0, 92), h0 = phys.read().cars[0].hitTick; let hit = false;
    for (let t = 0; t < 120 * 5; t++) {
      const S = phys.read(), pred = phys.predict(140, 3);
      const o = b.think(S, pred, 'attack', 1 / 120); phys.control(0, o); phys.step(1);
      if (i === TRACE && t % 15 === 0) { const c = S.cars[0], r = b.reach(c, pred, 520); console.log((t / 120).toFixed(2), b.seq ? b.seq.kind : b.dbg, 'car', c.p.map(Math.round).join(','), 'spd', Math.round(Math.hypot(...c.v)), 'ball', S.ball.p.map(Math.round).join(','), 'reach', r && r.s.p.map(Math.round).join(',') + ' t' + r.t.toFixed(2), 'ctl t', o.throttle.toFixed(2), 's', o.steer.toFixed(2), 'b', o.boost, 'h', o.handbrake); }
      const A = phys.read();
      if (A.cars[0].hitTick !== h0 && A.cars[0].hitTick >= 0) {
        CS.push(Math.hypot(...A.cars[0].v)); if (process.env.LIST) console.log('case', i, 'touch speed', Math.round(Math.hypot(...A.cars[0].v)), 't', (t / 120).toFixed(2)); FL.push(A.cars[0].isFlipping ? 1 : 0);
        for (let k = 0; k < 6; k++) phys.step(1); const B = phys.read().ball, v = B.v, sp = Math.hypot(...v);
        T.push(t / 120); V.push(sp); fw.push(v[1] / sp); hit = true;
        // heading for the orange goal (y = +5120, |x| < 893)?
        const tt = v[1] > 0 ? (5120 - B.p[1]) / v[1] : -1, gx = B.p[0] + v[0] * tt; onT.push(tt > 0 && Math.abs(gx) < 900 ? 1 : 0);
        break;
      }
    }
    if (!hit) { miss++; T.push(5); if (process.env.LIST) console.log('miss case', i); }
  }
  const pc = (a, q) => { a = a.slice().sort((x, y) => x - y); return Math.round(a[Math.floor(q * (a.length - 1))] * 100) / 100; }, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(`time to touch 25/50/75/mean ${[0.25, 0.5, 0.75].map((q) => pc(T, q))} ${mean(T).toFixed(2)} | no touch ${miss}/${N} | ball speed after 25/50/75 ${[0.25, 0.5, 0.75].map((q) => Math.round(pc(V, q)))} | upfield share ${(fw.filter((x) => x > 0.2).length / fw.length).toFixed(2)} | toward goal ${(mean(onT)).toFixed(2)} | car speed at touch 25/50/75 ${[0.25, 0.5, 0.75].map((q) => Math.round(pc(CS, q)))} | flipping ${mean(FL).toFixed(2)}`);
});
