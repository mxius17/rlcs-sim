global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const { Bot, teamRoles, P } = RLBots; const len = (a) => Math.hypot(a[0], a[1], a[2]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => a.map((x) => x * s), add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const norm = (a) => { const l = len(a) || 1; return a.map((x) => x / l); };
// why an aerial is not viable for the best candidate point (same maths as RLU.aerialViable)
function why(c, target, T, boost) {
  const G = [0, 0, -650]; let xf = add(add(c.p, mul(c.v, T)), mul(G, 0.5 * T * T)), vf = add(c.v, mul(G, T));
  if (c.onGround) { vf = add(vf, mul(c.u, 2 * 291.667 + 1458.333 * 0.2)); xf = add(xf, mul(c.u, 291.667 * (2 * T - 0.2) + 1458.333 * (T * 0.2 - 0.02))); }
  const dx = sub(target, xf), f = norm(dx), phi = Math.acos(Math.max(-1, Math.min(1, f[0] * c.f[0] + f[1] * c.f[1] + f[2] * c.f[2])));
  const turnT = 0.25 + phi * 0.32, tau1 = turnT * Math.max(0, Math.min(1, 1 - 0.3 / Math.max(phi, 1e-3)));
  if (T - tau1 <= 0.05) return 'no time to turn';
  const ratio = 2 * len(dx) / ((T - tau1) ** 2) / 1060; if (ratio >= 0.9) return 'needs too much acceleration';
  const tau2 = T - (T - tau1) * Math.sqrt(1 - Math.min(1, ratio)), vEst = len(add(vf, mul(f, 1060 * (tau2 - tau1))));
  if ((tau2 - tau1) * 33.3 >= 0.95 * boost) return 'not enough boost';
  if (vEst >= 0.9 * 2300) return 'would be too fast'; return 'viable';
}
RLPhys.load().then((phys) => {
  const H = {}; phys.newMatch(3, 3, 41); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90)); let kickoff = true, pred = phys.predict(160, 3);
  for (let tick = 0; tick < 120 * 240; tick++) {
    const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
    const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
    bots.forEach((b) => {
      const c = S.cars[b.i];
      if (roles.get(b) === 'attack' && c.onGround && !b.aer && c.boost > 12 && tick % 12 === 0) {
        const cands = pred.filter((s) => s.t > 0.25 && s.t < 3 && s.p[2] >= P.aerialMinZ && s.p[2] <= b.sk.maxAerialZ);
        let k = cands.length ? null : 'ball not in aerial range (height/time)';
        if (!k) { const rs = cands.map((s) => why(c, s.p, s.t, c.boost)); k = rs.includes('viable') ? 'viable (shot-direction or chance filter)' : 'best: ' + ['not enough boost', 'would be too fast', 'needs too much acceleration', 'no time to turn'].find((x) => rs.includes(x)); }
        H[k] = (H[k] || 0) + 1;
      }
      phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120));
    });
    phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; continue; } const A = phys.read(); if (A.cars.some((c) => c.hitTick >= 0 && A.tick - c.hitTick < 2)) kickoff = false;
  }
  console.log(H);
});
