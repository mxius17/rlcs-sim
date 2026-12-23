// air-dribble bench: the ball popped up in front of a car with boost (as after a pop / wall touch); the bot goes up.
// How many touches does it chain in the air before landing, and how far up the field does it carry the ball?
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
let seed = +(process.env.SEED || 5); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const N = +(process.argv[2] || 30), TRACE = +(process.env.TRACE ?? -1);
RLPhys.load().then((phys) => {
  const chains = [], carry = []; let goals = 0;
  phys.newMatch(1, 0, 1);
  for (let i = 0; i < N; i++) {
    let raw = null, at = 0;
    const bx = (rnd() * 2 - 1) * 2000, by = -1500 + rnd() * 3000;
    phys.setBall([bx, by, 250], [(rnd() * 2 - 1) * 200, 300 + rnd() * 500, 700 + rnd() * 500]);
    const cs = 900 + rnd() * 600;
    phys.setCar(0, { p: [bx + (rnd() * 2 - 1) * 200, by - 700 - rnd() * 500, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, cs, 0], boost: 100 });
    const b = new Bot(0, 0, 95); let last = phys.read().cars[0].hitTick, n = 0, airborneSinceTouch = false, y0 = by, scored = false, done = false;
    for (let t = 0; t < 120 * 5 && !done; t++) {
      const S = phys.read(); if (t % 12 === 0) { raw = phys.predict(160, 3); at = t; } const age = (t - at) / 120, pred = age ? raw.filter((q) => q.t > age + 1e-4).map((q) => ({ p: q.p, v: q.v, t: q.t - age })) : raw; b.dbg = null; const o = b.think(S, pred, 'attack', 1 / 120);
      if (i === TRACE && t % 10 === 0) { const c = S.cars[0]; console.log((t / 120).toFixed(2), b.aer ? 'aer' : b.seq ? b.seq.kind : b.dbg, 'car', c.p.map(Math.round).join(','), 'gnd', c.onGround, 'boost', Math.round(c.boost), 'ball', S.ball.p.map(Math.round).join(','), 'bv', S.ball.v.map(Math.round).join(','), 'touches', n, 'carry', b.carry ? 'Y' : '-'); }
      if (b.carry) global.CS = (global.CS || 0) + 1 / 120; phys.control(0, o); RLBots.airAssist(phys, [b], S, 1 / 120); phys.step(1);
      const A = phys.read(), c = A.cars[0]; if (c.onGround && c.p[2] > 120 && Math.hypot(...c.p.map((v, k) => v - A.ball.p[k])) < 150) c.onGround = false; // (wheels on the ball: a flip reset, not a landing)
      if (c.hitTick >= 0 && c.hitTick - last > 12) { last = c.hitTick; if (!c.onGround && c.p[2] > 150) n++; else if (n > 0) done = true; }
      if (n > 0 && c.onGround && c.p[2] < 30) done = true;
      if (phys.goal() >= 0) { scored = true; done = true; }
    }
    if (!scored) for (let k = 0; k < 360 && !scored; k++) { phys.control(0, { throttle: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, handbrake: false }); phys.step(1); if (phys.goal() >= 0) scored = true; }
    chains.push(n); carry.push(Math.round(phys.read().ball.p[1] - y0)); if (scored) goals++;
    if (process.env.LIST) console.log(i, 'air touches', n, scored ? 'GOAL' : '');
  }
  const h = {}; chains.forEach((x) => { h[x] = (h[x] || 0) + 1; });
  console.log(`goals ${goals}/${N} | carry ${((global.CS || 0) / N).toFixed(2)}s each | touches per attempt ${JSON.stringify(h)} | mean ${(chains.reduce((a, b) => a + b, 0) / N).toFixed(2)} | 2+ ${chains.filter((x) => x >= 2).length}/${N} | 3+ ${chains.filter((x) => x >= 3).length}/${N}`);
});
