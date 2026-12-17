// physics games, measured like physics/tools/wallreal.py: time on walls, wall drives, touches from a wall, flights
// (air > 600) and how many start from a wall. usage: node wallsim.js [games] (SEED, P_JSON env)
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
if (process.env.RLU_CFG) Object.assign(RLU.CFG, JSON.parse(process.env.RLU_CFG));
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const G = +(process.argv[2] || 2);
RLPhys.load().then((phys) => {
  let wallT = 0, allT = 0, drives = 0, wTouch = 0, flights = 0, wFlights = 0, climbs = 0, live = 0;
  for (let g = 0; g < G; g++) {
    phys.newMatch(3, 3, 90 + g + (+process.env.SEED || 0) * 100); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
    let kickoff = true, pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick);
    const st = bots.map(() => ({ wall: false, wz: 0, air: false, az: 0, fromWall: false, prevWall: false }));
    let zPrev = 93, climbAt = -1;
    for (let tick = 0; tick < 120 * 150; tick++) {
      const S = phys.read(); if (tick % 12 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)));
      phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; continue; }
      const A = phys.read(); live++;
      A.cars.forEach((c, k) => {
        const [x, y, z] = c.p, nearwall = Math.abs(x) > 3900 || Math.abs(y) > 4950 || Math.abs(x) + Math.abs(y) > 7750;
        const ground = z < 25, wall = !ground && nearwall && z < 1950 && z > 150, air = !ground && !wall && !nearwall;
        const s = st[k]; allT++; if (wall) wallT++;
        if (wall) { s.wz = Math.max(s.wz, z); } else if (s.wall) { if (s.wz > 500) drives++; s.wz = 0; }
        const flying = !ground && !(wall);
        if (flying && !s.air) { s.air = true; s.az = 0; s.fromWall = s.prevWall; }
        if (flying) s.az = Math.max(s.az, z);
        if (!flying && s.air) { s.air = false; if (s.az > 600) { flights++; if (s.fromWall) wFlights++; } }
        s.wall = wall; s.prevWall = wall;
        if (c.hitTick >= 0 && c.hitTick - last[k] > 12) { last[k] = c.hitTick; kickoff = false; if (wall) wTouch++; }
      });
      const bz = A.ball.p[2];
      if (zPrev < 600 && bz >= 600) climbAt = tick; if (climbAt >= 0 && bz >= 1000) { climbs++; climbAt = -1; } if (climbAt >= 0 && tick - climbAt > 270) climbAt = -1; zPrev = bz;
    }
  }
  const pm = live / 120 / 60 * 6, gm = live / 120 / 60;
  console.log(JSON.stringify({ wallTime: +(wallT / allT).toFixed(3), wallDrives: +(drives / pm).toFixed(2), wallTouches: +(wTouch / pm).toFixed(2), flights: +(flights / pm).toFixed(2), wallFlights: +(wFlights / pm).toFixed(2), climbsPerMin: +(climbs / gm).toFixed(2) }));
});
