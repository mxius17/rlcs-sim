// wall-ball bench: a ball rolling / flying into a side wall (it climbs or bounces off it) and a car on the field
// heading that way. Does the bot get a touch, from the wall, and where does the ball go? usage: node wallbench.js [n]
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
let seed = +(process.env.SEED || 3); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const N = +(process.argv[2] || 40), TRACE = +(process.env.TRACE ?? -1);
RLPhys.load().then((phys) => {
  let touched = 0, wallT = 0, upfield = 0, tt = []; const kinds = {};
  for (let i = 0; i < N; i++) {
    phys.newMatch(1, 0, 1);
    const side = rnd() < 0.5 ? -1 : 1, by = (rnd() * 2 - 1) * 3000, bx = side * (2200 + rnd() * 900);
    const vx = side * (900 + rnd() * 1100), vy = (rnd() * 2 - 1) * 900, vz = rnd() < 0.4 ? 300 + rnd() * 500 : 0;
    phys.setBall([bx, by, 93 + (vz ? 100 : 0)], [vx, vy, vz || -1]);
    // the car: on the field behind the ball (toward its own goal, -y), a little inside it, moving
    const cx = bx - side * (300 + rnd() * 1200), cy = by - 800 - rnd() * 1500, h = Math.atan2(by - cy, bx - cx) + (rnd() - 0.5) * 0.8, f = [Math.cos(h), Math.sin(h), 0], cs = 600 + rnd() * 1000;
    phys.setCar(0, { p: [cx, Math.max(-4800, cy), 17], f, r: [-f[1], f[0], 0], u: [0, 0, 1], v: [f[0] * cs, f[1] * cs, 0], boost: 50 });
    const b = new Bot(0, 0, 92), h0 = phys.read().cars[0].hitTick; let res = null;
    for (let t = 0; t < 120 * 4; t++) {
      const S = phys.read(), pred = phys.predict(140, 3); b.dbg = null; const o = b.think(S, pred, 'attack', 1 / 120);
      if (i === TRACE && t % 10 === 0) { const c = S.cars[0]; console.log((t / 120).toFixed(2), b.seq ? b.seq.kind : b.aer ? 'aer' : b.dbg, 'car', c.p.map(Math.round).join(','), 'u', c.u.map((x) => x.toFixed(2)).join(','), 'v', Math.round(Math.hypot(...c.v)), 'gnd', c.onGround, 'ball', S.ball.p.map(Math.round).join(','), 'ctl', o.throttle.toFixed(1), o.steer.toFixed(1), o.jump ? 'J' : '', o.boost ? 'B' : ''); }
      phys.control(0, o); phys.step(1);
      const A = phys.read(), c = A.cars[0];
      if (c.hitTick !== h0 && c.hitTick >= 0) {
        const onWall = c.onGround && c.u[2] < 0.7 && c.p[2] > 150, inAirOffWall = !c.onGround && Math.abs(c.p[0]) > 3500;
        for (let k = 0; k < 6; k++) phys.step(1); const v = phys.read().ball.v;
        res = { t: t / 120, kind: onWall ? 'from wall' : inAirOffWall ? 'in air by wall' : c.onGround ? 'from floor' : 'in air', up: v[1] > 300 };
        break;
      }
    }
    if (res) { touched++; tt.push(res.t); kinds[res.kind] = (kinds[res.kind] || 0) + 1; if (res.kind !== 'from floor') wallT++; if (res.up) upfield++; }
    if (process.env.LIST) console.log(i, res ? `${res.kind} t${res.t.toFixed(2)} ${res.up ? 'upfield' : ''}` : 'no touch');
  }
  tt.sort((a, b) => a - b);
  console.log(`touched ${touched}/${N} | by kind ${JSON.stringify(kinds)} | wall/air touches ${wallT} | sent upfield ${upfield} | time to touch median ${tt.length ? tt[tt.length >> 1].toFixed(2) : '-'}`);
});
