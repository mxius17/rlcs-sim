global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const { Bot, teamRoles } = RLBots; const NP = +(process.env.NP || 3);
const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  phys.newMatch(NP, NP, 3);
  const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
  let kickoff = true, pred = phys.predict(160, 3); const T = { 0: { stuck: 0, roles: {}, hits: 0, slow: 0 }, 1: { stuck: 0, roles: {}, hits: 0, slow: 0 } };
  let lastHits = phys.read().cars.map((c) => c.hitTick);
  for (let tick = 0; tick < 120 * +(process.env.SECS || 60); tick++) {
    const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
    const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
    bots.forEach((b) => { const r = roles.get(b); T[b.team].roles[r] = (T[b.team].roles[r] || 0) + 1; phys.control(b.i, b.think(S, pred, r, 1 / 120)); });
    phys.step(1);
    const g = phys.goal(); if (g >= 0) { console.log('GOAL team', g, 'at', (tick / 120).toFixed(1)); phys.kickoff(tick); kickoff = true; continue; }
    const A = phys.read();
    A.cars.forEach((c, k) => { if (c.hitTick !== lastHits[k] && c.hitTick >= 0) { T[c.team].hits++; lastHits[k] = c.hitTick; kickoff = false; } if (len(c.v) < 300 && c.onGround) T[c.team].slow++; });
    if (tick % 240 === 0) console.log((tick / 120).toFixed(0).padStart(3), 'ball', A.ball.p.map(Math.round).join(','), '|', A.cars.map((c, k) => `${c.team ? 'O' : 'B'}${k}:${(roles.get(bots[k]) || '').slice(0, 3)} ${Math.round(c.p[0])},${Math.round(c.p[1])},${Math.round(c.p[2])} v${Math.round(len(c.v))} b${Math.round(c.boost)}${bots[k].seq ? ' ' + bots[k].seq.kind : ''}${bots[k].aer ? ' AER' : ''}`).join(' | '));
  }
  console.log(JSON.stringify(T));
});
