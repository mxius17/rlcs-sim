// (SET=1: the keeper already set on its line where the ball comes in, still, facing out)
// long-shot save bench, match-like: the keeper is somewhere in front of its goal and on the move (rotating back or
// out of position), the shot comes from 4000-7000 out. usage: node longsave.js [n] (SEED, P_JSON, LIST, TRACE env)
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const { Bot, teamRoles } = RLBots;
let seed = +(process.env.SEED || 7); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const N = +(process.argv[2] || 40), TRACE = +(process.env.TRACE ?? -1);
RLPhys.load().then((phys) => {
  let saved = 0; const R = {};
  for (let k = 0; k < N; k++) {
    phys.newMatch(1, 1, 1);
    const dist = 4000 + rnd() * 3000, ang = (rnd() - 0.5) * 1.2, spd = 1800 + rnd() * 1100, hi = rnd() < 0.35;
    const bp = [Math.sin(ang) * dist, -5120 + Math.cos(ang) * dist, hi ? 400 : 93];
    const tgt = [(rnd() - 0.5) * 1500, -5300, hi ? 150 + rnd() * 400 : 93];
    const d = [tgt[0] - bp[0], tgt[1] - bp[1]], T = Math.hypot(...d) / spd;
    const v = [d[0] / T, d[1] / T, hi ? (tgt[2] - bp[2] + 0.5 * 650 * T * T) / T : 0];
    // keeper: 1000-4000 out, anywhere across, moving 0-1800 in a random direction
    const kp = [(rnd() - 0.5) * 5000, -5120 + 1000 + rnd() * 3000, 17], h = rnd() * 6.28, f = [Math.cos(h), Math.sin(h), 0], ks = rnd() * 1800;
    if (+process.env.SET === 1) { kp[0] = tgt[0] * 0.95; kp[1] = -4950; f[0] = 0; f[1] = 1; }
    if (+process.env.SET === 2) { kp[0] = (rnd() - 0.5) * 1600; kp[1] = -5120 + 300 + rnd() * 700; } // (SET=2: near the goal, any heading, moving a little)
    phys.setCar(0, { p: kp, f, r: [-f[1], f[0], 0], u: [0, 0, 1], v: +process.env.SET === 1 ? [0, 0, 0] : +process.env.SET === 2 ? [f[0] * ks * 0.35, f[1] * ks * 0.35, 0] : [f[0] * ks, f[1] * ks, 0], boost: 20 + rnd() * 60 });
    phys.setCar(1, { p: [3500, 4500, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], boost: 0 });
    phys.setBall(bp, v);
    const bots = [new Bot(0, 0, 88), new Bot(1, 1, 60)];
    let goal = false; phys.goal(); const tr = [];
    for (let t = 0; t < 120 * 6; t++) {
      const S = phys.read(), pred = phys.predict(160, 3), roles = teamRoles(S, pred, bots, 0, false);
      bots[0].dbg = null; const o = bots[0].think(S, pred, roles.get(bots[0]), 1 / 120); phys.control(0, o); phys.control(1, {});
      if (k === TRACE && t % 15 === 0) { const c = S.cars[0], b = bots[0]; tr.push(`${(t / 120).toFixed(2)} ${roles.get(b)}:${b.seq ? b.seq.kind : b.aer ? 'aer' : b.dbg} car ${c.p.map(Math.round).join(',')} spd ${Math.round(Math.hypot(...c.v))} ball ${S.ball.p.map(Math.round).join(',')} ctl t${o.throttle.toFixed(1)} s${o.steer.toFixed(1)} b${o.boost ? 1 : 0}`); }
      phys.step(1); if (phys.goal() >= 0) { goal = true; break; }
      const A = phys.read(); if (A.ball.v[1] > 300 && A.cars[0].hitTick >= 0) break; // cleared
    }
    if (k === TRACE) console.log(tr.join('\n'));
    if (!goal) saved++;
    const key = (spd > 2400 ? 'fast' : 'slow') + ' ' + (hi ? 'high' : 'low'); R[key] = R[key] || [0, 0]; R[key][0] += goal ? 0 : 1; R[key][1]++;
    if (process.env.LIST) console.log(k, goal ? 'GOAL ' : 'saved', 'tIn', T.toFixed(2), 'keeper', kp.map(Math.round).join(','), 'spd', Math.round(ks), 'head', (h * 57.3).toFixed(0), 'entry x', Math.round(tgt[0]));
  }
  console.log('long shots kept out', saved, 'of', N, JSON.stringify(Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v[0] + '/' + v[1]]))));
});
