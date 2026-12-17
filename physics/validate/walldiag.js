global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
RLPhys.load().then((phys) => {
  const H = {}, WHY = {}; global.WHY = WHY; let near = 0, nearAer = 0, n = 0;
  phys.newMatch(3, 3, 91); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
  let kickoff = true, pred = phys.predict(160, 3);
  for (let tick = 0; tick < 120 * 240; tick++) {
    const S = phys.read(); if (tick % 12 === 0) pred = phys.predict(160, 3);
    const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
    bots.forEach((b) => { b.dbg = null; phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)); });
    S.cars.forEach((c, k) => {
      if (!(c.onGround && c.u[2] < 0.7 && c.p[2] > 150)) return;
      n++; const b = bots[k], key = roles.get(b) + ':' + (b.aer ? 'aerial' : b.seq ? b.seq.kind : b.dbg || '-'); H[key] = (H[key] || 0) + 1;
      const d = Math.hypot(S.ball.p[0] - c.p[0], S.ball.p[1] - c.p[1], S.ball.p[2] - c.p[2]);
      if (d < 1500 && S.ball.p[2] > 300) { near++; if (b.aer) nearAer++;
        if (near % 5 === 0) { const P = RLBots.P, flat = (a) => [a[0], a[1], 0], len = (a) => Math.hypot(...a), norm = (a) => { const l = len(a) || 1; return a.map((x) => x / l); }, dot = (a, q) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2], sub = (a, q) => a.map((x, i) => x - q[i]);
          let r = 'none';
          for (const s of pred) { if (s.t < 0.25) continue; if (s.t > P.aerialMaxT) break; if (s.p[2] < P.aerialMinZ || s.p[2] > b.sk.maxAerialZ || Math.abs(s.p[0]) > 3950 || Math.abs(s.p[1]) > 5050) { r = r === 'none' ? 'range' : r; continue; }
            const tgt = b.airTarget(c, s.p); if (b.sign * (tgt[1] - s.p[1]) <= 0) { r = 'dir'; continue; }
            const dd = sub(tgt, s.p), hp = sub(s.p, norm([dd[0], dd[1], dd[2] * P.aerialZComp]).map((x) => x * P.aerialAim)); const v = RLU.aerialViable(c, hp, s.t, c.boost);
            if (!v) { if (r === 'none' || r === 'range') r = 'notViable'; continue; } r = 'VIABLE'; break; }
          WHY[r] = (WHY[r] || 0) + 1; } }
    });
    phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; } const A = phys.read(); if (A.cars.some((c) => c.hitTick >= 0 && c.hitTick > A.tick - 2)) kickoff = false;
  }
  console.log('on-wall ticks', n, 'by role:action', JSON.stringify(Object.fromEntries(Object.entries(H).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => [k, +(v / n).toFixed(2)]))));
  console.log('planner on those ticks:', JSON.stringify(WHY)); console.log('on a wall with the ball airborne within 1500:', (near / n).toFixed(2), 'of wall time; of those, already in an aerial:', (nearAer / Math.max(1, near)).toFixed(2));
});
