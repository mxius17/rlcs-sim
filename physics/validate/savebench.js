// save bench: one defender (blue, defends -y) waiting in goal; shots from range at the goal; how many are kept out?
global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const { Bot, teamRoles } = RLBots;
let seed = +(process.env.SEED || 7); const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
RLPhys.load().then((phys) => {
  phys.newMatch(1, 1, 1);
  const R = {}; let saved = 0, n = 0;
  for (let k = 0; k < +(process.argv[2] || 40); k++) {
    const dist = 2000 + rnd() * 3000, ang = (rnd() - 0.5) * 1.6, spd = 1700 + rnd() * 1800, hi = rnd() < 0.4;
    const bp = [Math.sin(ang) * dist, -5120 + Math.cos(ang) * dist, hi ? 300 : 93];
    const tgt = [(rnd() - 0.5) * 1500, -5300, hi ? 200 + rnd() * 350 : 93];
    const d = [tgt[0] - bp[0], tgt[1] - bp[1]], dl = Math.hypot(...d), T = dl / spd;
    const v = [d[0] / T, d[1] / T, hi ? (tgt[2] - bp[2] + 0.5 * 650 * T * T) / T : 0];
    // keeper: in goal, facing out, still; the shooter car parked far away
    phys.setCar(0, { p: [(rnd() - 0.5) * 600, -4700, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], boost: 60 });
    phys.setCar(1, { p: [3500, 4000, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], boost: 0 });
    phys.setBall(bp, v);
    const bots = [new Bot(0, 0, 92), new Bot(1, 1, 60)]; bots[1].think = () => ({});
    let goal = false; phys.goal();
    for (let t = 0; t < 120 * 4; t++) {
      const S = phys.read(), pred = phys.predict(120, 3);
      const roles = teamRoles(S, pred, bots, 0, false);
      phys.control(0, bots[0].think(S, pred, roles.get(bots[0]), 1 / 120)); phys.control(1, {});
      phys.step(1); if (phys.goal() >= 0) { goal = true; break; }
    }
    n++; if (!goal) saved++;
    const key = (dist < 3000 ? 'close' : 'far') + ' ' + (spd > 2600 ? 'fast' : 'slow') + ' ' + (hi ? 'high' : 'low');
    R[key] = R[key] || [0, 0]; R[key][0] += goal ? 0 : 1; R[key][1]++;
  }
  console.log('kept out', saved, 'of', n, JSON.stringify(Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v[0] + '/' + v[1]]))));
});
