// physics kickoffs (3v3): per kickoff spawn of the taker - time to the first touch, taker speed at it, whose touch
// was first, the second man's distance, and the ball 1.5 s later. usage: node kicksim.js [kickoffs] (SEED, P_JSON)
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const len = (a) => Math.hypot(a[0], a[1], a[2]), N = +(process.argv[2] || 30);
RLPhys.load().then((phys) => {
  const R = []; let seed = +(process.env.SEED || 1);
  for (let k = 0; k < N; k++) {
    phys.newMatch(3, 3, seed * 1000 + k); phys.kickoff(seed * 1000 + k + 1);
    const bots = phys.cars.map((c, i) => new Bot(i, c.team, 90)); let pred = phys.predict(160, 3), roles;
    const h0 = phys.read().cars.map((c) => c.hitTick); let first = null, after = null;
    const spawn = phys.read().cars.map((c) => c.p.slice());
    for (let t = 0; t < 120 * 4.5; t++) {
      const S = phys.read(); if (t % 12 === 0) pred = phys.predict(160, 3);
      S.kickoffPhase = !first;
      roles = new Map([...teamRoles(S, pred, bots, 0, !first), ...teamRoles(S, pred, bots, 1, !first)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)));
      const prevV = S.cars.map((q) => len(q.v));
      phys.step(1);
      const A = phys.read();
      if (!first) A.cars.forEach((c, i) => { if (!first && c.hitTick !== h0[i] && c.hitTick >= 0) {
        const team = A.cars[i].team, mates = A.cars.filter((q, j) => q.team === team && j !== i);
        const sp = spawn[i], kind = Math.abs(sp[0]) > 1500 ? 'diagonal' : Math.abs(sp[0]) > 100 ? 'offset' : 'centre';
        first = { t: (t + 1) / 120, team, speed: prevV[i], kind, cheat: Math.min(...mates.map((q) => len([q.p[0] - A.ball.p[0], q.p[1] - A.ball.p[1], 0]))), at: t };
      } });
      if (first && t === first.at + 180) { after = { ballY: A.ball.p[1], speed: len(A.ball.v) }; break; }
    }
    const goal = phys.goal();
    if (first) R.push(Object.assign(first, after || {}));
  }
  const by = {}; R.forEach((r) => { (by[r.kind] = by[r.kind] || []).push(r); });
  const md = (a) => { a = a.slice().sort((x, y) => x - y); return a[a.length >> 1]; };
  for (const [k, a] of Object.entries(by)) console.log(k.padEnd(9), 'n', a.length, '| first touch median', md(a.map((r) => r.t)).toFixed(2), 's | taker speed', Math.round(md(a.map((r) => r.speed))), '| 2nd man dist', Math.round(md(a.map((r) => r.cheat))), '| |ball y| 1.5 s on', Math.round(md(a.filter((r) => r.ballY != null).map((r) => Math.abs(r.ballY)))));
});
