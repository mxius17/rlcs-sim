// pop-into-air-dribble bench: the ball rolling slowly ahead of a car with boost, no one near. Does the bot scoop it up,
// and how many touches does it chain in the air before landing?
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
RLBots.P.popChance = 1;
let seed = +(process.env.SEED || 7); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const N = +(process.argv[2] || 30), TRACE = +(process.env.TRACE ?? -1);
RLPhys.load().then((phys) => {
  const chains = []; let pops = 0, goals = 0;
  for (let i = 0; i < N; i++) {
    phys.newMatch(1, 0, 1);
    const bx = (rnd() * 2 - 1) * 1800, by = -3000 + rnd() * 2000;
    phys.setBall([bx, by, 93], [(rnd() * 2 - 1) * 100, 300 + rnd() * 500, 0]);
    phys.setCar(0, { p: [bx + (rnd() * 2 - 1) * 150, by - 1200 - rnd() * 400, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 600 + rnd() * 500, 0], boost: 100 });
    const b = new Bot(0, 0, 92); let last = phys.read().cars[0].hitTick, n = 0, done = false, popped = false;
    for (let t = 0; t < 120 * 6 && !done; t++) {
      const S = phys.read(), pred = phys.predict(140, 3); b.dbg = null; const o = b.think(S, pred, 'attack', 1 / 120);
      if (b.seq && b.seq.kind === 'pop') popped = true;
      if (i === TRACE && t % 10 === 0) { const c = S.cars[0]; console.log((t / 120).toFixed(2), b.aer ? 'aer' : b.carry ? 'carry' : b.seq ? b.seq.kind : b.dbg, 'car', c.p.map(Math.round).join(','), 'ball', S.ball.p.map(Math.round).join(','), 'gnd', c.onGround, 'boost', Math.round(c.boost)); }
      phys.control(0, o); phys.step(1);
      const A = phys.read(), c = A.cars[0];
      if (c.hitTick >= 0 && c.hitTick - last > 12) { last = c.hitTick; if (!c.onGround && A.ball.p[2] > 160) n++; else if (n > 0) done = true; }
      if (n > 0 && c.onGround && c.p[2] < 30) done = true;
      if (phys.goal() >= 0) { goals++; done = true; }
    }
    if (popped) pops++; chains.push(n);
    if (process.env.LIST) console.log(i, popped ? 'pop' : '-', 'air touches', n);
  }
  const h = {}; chains.forEach((x) => { h[x] = (h[x] || 0) + 1; });
  console.log(`pops ${pops}/${N} | air touches ${JSON.stringify(h)} | mean ${(chains.reduce((a, b) => a + b, 0) / N).toFixed(2)} | 2+ ${chains.filter((x) => x >= 2).length}/${N} | goals ${goals}`);
});
