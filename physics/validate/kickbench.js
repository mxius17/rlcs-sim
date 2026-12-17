// one car's kickoff from a diagonal spawn (no opponent): time to the ball and speed at it. usage: node kickbench.js
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  const rows = [];
  for (const [x, y] of [[-2048, -2560], [2048, -2560], [-256, -3840], [0, -4608]]) {
    phys.newMatch(1, 0, 1);
    const h = Math.atan2(-y, -x), f = [Math.cos(h), Math.sin(h), 0];
    phys.setCar(0, { p: [x, y, 17], f, r: [-f[1], f[0], 0], u: [0, 0, 1], v: [0, 0, 0], boost: 33 });
    phys.setBall([0, 0, 93], [0, 0, 0]);
    const b = new Bot(0, 0, 95); let res = 'miss', prev = 0, peak = 0;
    for (let t = 0; t < 120 * 4; t++) {
      const S = phys.read(); S.kickoffPhase = true; const o = b.think(S, [], 'kickoff', 1 / 120);
      prev = len(S.cars[0].v); peak = Math.max(peak, prev);
      phys.control(0, o); phys.step(1);
      const c = phys.read().cars[0]; if (c.hitTick >= 0) { res = `touch ${((t + 1) / 120).toFixed(3)} s at ${Math.round(prev)} uu/s (tilt ${Math.round(Math.acos(Math.min(1, c.u[2])) * 57.3)} deg)`; break; }
    }
    rows.push(`${x},${y}: ${res}`);
  }
  console.log(rows.join(' | '));
});
