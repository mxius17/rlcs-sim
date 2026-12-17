// in-match aerial touch accuracy: the direction the ball leaves an aerial touch vs where the bot aimed it
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const len = (a) => Math.hypot(a[0], a[1], a[2]), G = +(process.argv[2] || 2);
RLPhys.load().then((phys) => {
  const errH = [], errV = [], pend = [], posE = [], velE = [];
  for (let g = 0; g < G; g++) {
    phys.newMatch(3, 3, 50 + g + (+process.env.SEED || 0) * 100); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
    let kickoff = true, pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick);
    for (let tick = 0; tick < 120 * 150; tick++) {
      const S = phys.read(); if (tick % 12 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      const aim = bots.map((b) => (b.aer ? b.airTarget(S.cars[b.i], S.ball.p, S.cars[b.i].v) : null));
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)));
      phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; continue; }
      const A = phys.read();
      A.cars.forEach((c, k) => { if (c.hitTick >= 0 && c.hitTick - last[k] > 12) { last[k] = c.hitTick; kickoff = false; if (aim[k] && !c.onGround) { const d = [aim[k][0] - S.ball.p[0], aim[k][1] - S.ball.p[1]], cb = [A.ball.p[0] - c.p[0], A.ball.p[1] - c.p[1]], cv = [c.v[0], c.v[1]]; const ang = (a, b) => { let x = (Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])) * 57.3; return Math.abs(((x + 540) % 360) - 180); }; posE.push(ang(cb, d)); velE.push(ang(cv, d)); } if (aim[k] && !c.onGround) pend.push({ at: tick + 6, dir: [aim[k][0] - S.ball.p[0], aim[k][1] - S.ball.p[1], aim[k][2] - S.ball.p[2]] }); } });
      for (let i = pend.length - 1; i >= 0; i--) { const q = pend[i]; if (tick < q.at) continue; pend.splice(i, 1); const v = A.ball.v;
        const h = (a) => Math.atan2(a[1], a[0]); let dh = (h(v) - h(q.dir)) * 57.3; dh = ((dh + 540) % 360) - 180;
        const el = (a) => Math.atan2(a[2], Math.hypot(a[0], a[1])) * 57.3; errH.push(Math.abs(dh)); errV.push(el(v) - el(q.dir)); }
    }
  }
  const pc = (a, q) => { a = a.slice().sort((x, y) => x - y); return Math.round(a[Math.floor(q * (a.length - 1))]); };
  console.log(`car->ball line vs aim 50/75: ${[0.5, 0.75].map((q) => pc(posE, q))} | car velocity vs aim 50/75: ${[0.5, 0.75].map((q) => pc(velE, q))}`);
  console.log(`aerial touches ${errH.length} | horizontal aim error 25/50/75/90 ${[0.25, 0.5, 0.75, 0.9].map((q) => pc(errH, q))} deg | within 15deg ${(errH.filter((x) => x < 15).length / errH.length).toFixed(2)} | elevation error 25/50/75 ${[0.25, 0.5, 0.75].map((q) => pc(errV, q))} deg`);
});
