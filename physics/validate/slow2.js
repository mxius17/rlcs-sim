// where / why is the ball slow? (3v3, 2 x 2 min)
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  const H = {}; let N = 0, slow = 0, sinceT = [], near = [], gaps = [], tch = 0, mins = 0; const pc = (a, q) => { a = a.slice().sort((x, y) => x - y); return Math.round(a[Math.floor(q * (a.length - 1))] * 100) / 100; };
  for (let g = 0; g < 2; g++) {
    phys.newMatch(3, 3, g + 11); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
    let kickoff = true, pred = phys.predict(160, 3), lastTouch = 0, last = phys.read().cars.map((c) => c.hitTick);
    for (let tick = 0; tick < 120 * 120; tick++) {
      const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120)));
      phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; lastTouch = tick; continue; }
      const A = phys.read(), bs = len(A.ball.v); if (bs < 1) continue;
      A.cars.forEach((c, k) => { if (c.hitTick >= 0 && c.hitTick - last[k] > 12) { last[k] = c.hitTick; kickoff = false; gaps.push((tick - lastTouch) / 120); lastTouch = tick; tch++; } });
      N++; mins += 6 / 120 / 60;
      if (bs < 500) { slow++; sinceT.push((tick - lastTouch) / 120); near.push(Math.min(...A.cars.map((c) => len([c.p[0] - A.ball.p[0], c.p[1] - A.ball.p[1], 0]))));
        const p = A.ball.p, zone = p[2] > 300 ? 'air' : Math.abs(p[0]) > 3300 || Math.abs(p[1]) > 4400 ? 'wall/corner' : 'open floor'; H[zone] = (H[zone] || 0) + 1; }
    }
  }
  console.log('ball <500 share', (slow / N).toFixed(3), '| zones', JSON.stringify(Object.fromEntries(Object.entries(H).map(([k, v]) => [k, (v / slow).toFixed(2)]))));
  console.log('when slow: time since touch 25/50/75', [0.25, 0.5, 0.75].map((q) => pc(sinceT, q)), '| nearest car dist 25/50/75', [0.25, 0.5, 0.75].map((q) => pc(near, q)));
  console.log('touches/player-min', (tch / mins).toFixed(2), '| gap between touches 50/75/90', [0.5, 0.75, 0.9].map((q) => pc(gaps, q)));
});
