global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const { Bot, teamRoles } = RLBots;
RLPhys.load().then((phys) => {
  const el = [], sp = [], gz = [], vz = []; let kickoff = true;
  for (let g = 0; g < 3; g++) {
    phys.newMatch(3, 3, g + 5); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90)); let pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick), pend = [];
    for (let tick = 0; tick < 120 * 120; tick++) {
      const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)));
      phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; continue; }
      const A = phys.read();
      A.cars.forEach((c, k) => { if (c.hitTick >= 0 && c.hitTick - last[k] > 15) { last[k] = c.hitTick; kickoff = false; const rel = [A.ball.p[0] - c.p[0], A.ball.p[1] - c.p[1], A.ball.p[2] - c.p[2]], fF = rel[0] * c.f[0] + rel[1] * c.f[1] + rel[2] * c.f[2], fU = rel[0] * c.u[0] + rel[1] * c.u[1] + rel[2] * c.u[2]; if (bots[k].aer) { (globalThis.LOC = globalThis.LOC || []).push([Math.round(fF), Math.round(fU), Math.round(c.v[2]), Math.round(bots[k].aer.el * 100) / 100, Math.round((bots[k].aer.arrive - A.tick / 120) * 100) / 100, c.f[2].toFixed(2)]); }
          pend.push({ at: tick + 8, z: A.ball.p[2], flip: c.isFlipping, seq: bots[k].seq ? bots[k].seq.kind : (bots[k].aer ? 'aerial' : (c.onGround ? 'drive' : 'air')) }); } });
      pend = pend.filter((q) => { if (tick < q.at) return true; const v = A.ball.v; (globalThis.BY = globalThis.BY || {}); const kk = q.seq + (q.flip ? '+flip' : ''); (BY[kk] = BY[kk] || []).push(Math.atan2(v[2], Math.hypot(v[0], v[1])) * 57.3); el.push(Math.atan2(v[2], Math.hypot(v[0], v[1])) * 57.3); sp.push(Math.hypot(...v)); vz.push(v[2]); gz.push(q.z); return false; });
    }
  }
  const pc = (a, q) => { a = a.slice().sort((x, y) => x - y); return Math.round(a[Math.floor(q * (a.length - 1))]); };
  const g = el.filter((_, i) => gz[i] < 200), ai = el.filter((_, i) => gz[i] >= 200);
  for (const [k, a] of Object.entries(globalThis.BY || {}).sort((x, y) => y[1].length - x[1].length)) console.log('  ', k.padEnd(16), 'n', a.length, 'elevation median', pc(a, 0.5), '75%', pc(a, 0.75));
  console.log('aerial touch: [ball ahead of car along nose, above roof, car vz, time into aerial, planned arrival in, nose z]');
  (globalThis.LOC || []).slice(0, 14).forEach((x) => console.log('   ', JSON.stringify(x)));
  console.log('sim touches', el.length, '| launch elevation 25/50/75%:', [0.25, 0.5, 0.75].map((q) => pc(el, q)), '| speed after 50%:', pc(sp, 0.5), '| ground-ball share', (g.length / el.length).toFixed(2), 'elev 50%', pc(g, 0.5), '| air-ball elev 50%', pc(ai, 0.5));
  console.log('vz after 25/50/75/90%', [0.25, 0.5, 0.75, 0.9].map((q) => pc(vz, q)), '| vz>500 share', (vz.filter((x) => x > 500).length / vz.length).toFixed(3), '| ball z at touch 25/50/75%', [0.25, 0.5, 0.75].map((q) => pc(gz, q)), '| elev 10/90%', pc(el, 0.1), pc(el, 0.9));
});
