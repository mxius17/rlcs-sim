// physics games, measured like physics/tools/airplay.py: air touches, same-player air chains, air-to-air passes
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const G = +(process.argv[2] || 2);
RLPhys.load().then((phys) => {
  let live = 0, airT = 0, passes = 0; const seqs = { 2: 0, 3: 0, 4: 0 };
  for (let g = 0; g < G; g++) {
    phys.newMatch(3, 3, 110 + g + (+process.env.SEED || 0) * 100); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
    let kickoff = true, pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick), prevT = null;
    const run = bots.map(() => ({ n: 0, minZ: 1e9, lastTick: -1e9 }));
    for (let tick = 0; tick < 120 * 150; tick++) {
      const S = phys.read(); if (tick % 12 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120))); RLBots.airAssist(phys, bots, S, 1 / 120);
      phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; continue; }
      const A = phys.read(); live++;
      A.cars.forEach((c, k) => {
        const r = run[k]; r.minZ = Math.min(r.minZ, c.p[2]);
        if (c.hitTick >= 0 && c.hitTick - last[k] > 6) {
          last[k] = c.hitTick; kickoff = false;
          if (c.p[2] > 150) {
            airT++;
            if (tick - r.lastTick < 300 && r.minZ > 60) r.n++; else { if (r.n >= 2) seqs[Math.min(r.n, 4)]++; r.n = 1; }
            r.lastTick = tick; r.minZ = 1e9;
          }
          if (prevT && prevT.team === c.team && prevT.k !== k && prevT.z > 300 && c.p[2] > 300 && tick - prevT.tick < 240) passes++;
          prevT = { team: c.team, k, z: c.p[2], tick };
        }
      });
    }
    run.forEach((r) => { if (r.n >= 2) seqs[Math.min(r.n, 4)]++; });
  }
  const gm = live / 120 / 60;
  console.log(JSON.stringify({ airTouches: +(airT / gm).toFixed(2), chain2: +(seqs[2] / gm).toFixed(2), chain3: +(seqs[3] / gm).toFixed(2), chain4: +(seqs[4] / gm).toFixed(2), airPasses: +(passes / gm).toFixed(2) }));
});
