global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot } = RLBots;
const [z, dy, vy, vx] = process.argv.slice(2).map(Number);
RLPhys.load().then((phys) => {
  phys.newMatch(1, 0, 1);
  phys.setCar(0, { p: [-300, -dy - 2000, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 1200, 0], boost: 0 });
  phys.setBall([0, -2000, z], [vx, vy, 300]);
  const b = new Bot(0, 0, 95);
  for (let t = 0; t < 120 * 2.5; t++) {
    const S = phys.read(), pred = phys.predict(140, 3), o = b.think(S, pred, 'attack', 1 / 120);
    if (t % 10 === 0) { const c = S.cars[0], r = b.reach(c, pred, 520); console.log((t / 120).toFixed(2), 'seq', b.seq && b.seq.kind, 'car', c.p.map(Math.round).join(','), 'v', Math.round(Math.hypot(...c.v)), 'ball', S.ball.p.map(Math.round).join(','), 'hit', S.cars[0].hitTick, S.tick, 'reach', r && r.s.p.map(Math.round).join(',') + ' t' + r.t.toFixed(2), JSON.stringify({ t: +o.throttle.toFixed(1), s: +o.steer.toFixed(1), j: o.jump, b: o.boost, hb: o.handbrake })); }
    phys.control(0, o); phys.step(1);
  }
});
