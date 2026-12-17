// save bench: one defender (blue, defends -y) waiting in goal; shots from range at the goal; how many are kept out?
global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const { Bot, teamRoles } = RLBots; if (process.env.JTRACE) require(process.env.JTRACE);
let seed = +(process.env.SEED || 7); const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
RLPhys.load().then((phys) => {
  phys.newMatch(1, 1, 1);
  const R = {}; let saved = 0, n = 0;
  for (let k = 0; k < +(process.argv[2] || 40); k++) {
    const dist = (process.env.CLOSE ? 2000 : 2000) + rnd() * (process.env.CLOSE ? 1000 : 3000), ang = (rnd() - 0.5) * 1.6, spd = 1700 + rnd() * 1800, hi = rnd() < 0.4;
    const bp = [Math.sin(ang) * dist, -5120 + Math.cos(ang) * dist, hi ? 300 : 93];
    const tgt = [(rnd() - 0.5) * 1500, -5300, hi ? 200 + rnd() * 350 : 93];
    const d = [tgt[0] - bp[0], tgt[1] - bp[1]], dl = Math.hypot(...d), T = dl / spd;
    const v = [d[0] / T, d[1] / T, hi ? (tgt[2] - bp[2] + 0.5 * 650 * T * T) / T : 0];
    // keeper: in goal, facing out, still; the shooter car parked far away
    phys.setCar(0, { p: [(rnd() - 0.5) * 600, -4700, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], boost: 60 });
    phys.setCar(1, { p: [3500, 4000, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], boost: 0 });
    phys.setBall(bp, v);
    const bots = [new Bot(0, 0, 92), new Bot(1, 1, 60)]; bots[1].think = () => ({});
    let goal = false, acts = []; phys.goal(); const kx0 = phys.read().cars[0].p[0];
    for (let t = 0; t < 120 * 4; t++) {
      const S = phys.read(), pred = phys.predict(120, 3);
      const roles = teamRoles(S, pred, bots, 0, false);
      bots[0].dbg = null; const o = bots[0].think(S, pred, roles.get(bots[0]), 1 / 120); phys.control(0, o); phys.control(1, {});
      if (k === +(process.env.TRACE ?? -1) && t % 6 === 0) { const b = bots[0], c = S.cars[0]; console.log((t / 120).toFixed(2), roles.get(b), b.seq ? b.seq.kind : b.aer ? 'aer' : b.dbg, 'car', c.p.map(Math.round).join(','), 'f', c.f.map((x) => x.toFixed(2)).join(','), 'v', Math.round(Math.hypot(...c.v)), 'ball', S.ball.p.map(Math.round).join(','), 'plan', b.kplan ? b.kplan.q.p.map(Math.round).join(',') + ' in ' + (b.kplan.tq - S.tick / 120).toFixed(2) : '-', 'ctl', o.throttle.toFixed(1), o.steer.toFixed(1), o.jump ? 'J' : '', o.boost ? 'B' : ''); }
      if (t % 12 === 0) { const b = bots[0], c = S.cars[0]; acts.push(`${roles.get(b)}:${b.seq ? b.seq.kind : b.aer ? 'aer' : b.dbg || 'drv'}@${c.p.map(Math.round).join(',')}`); }
      phys.step(1); if (phys.goal() >= 0) { goal = true; break; }
    }
    n++; if (!goal) saved++;
    if (process.env.LIST) { const tIn = (Math.abs(-5120 - bp[1]) / Math.abs(v[1])).toFixed(2), ex = Math.round(bp[0] + v[0] * (-5120 - bp[1]) / v[1]); console.log(k, goal ? 'GOAL ' : 'saved', 'tIn', tIn, 'entry x', ex, 'z', Math.round(tgt[2]), 'keeper x0', Math.round(kx0), 'spd', Math.round(spd), '|', acts.slice(0, 8).join(' ')); }
    const key = (dist < 3000 ? 'close' : 'far') + ' ' + (spd > 2600 ? 'fast' : 'slow') + ' ' + (hi ? 'high' : 'low');
    R[key] = R[key] || [0, 0]; R[key][0] += goal ? 0 : 1; R[key][1]++;
  }
  console.log('kept out', saved, 'of', n, JSON.stringify(Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v[0] + '/' + v[1]]))));
});
