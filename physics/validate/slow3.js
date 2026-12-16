global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; const len = (a) => Math.hypot(a[0], a[1], a[2]);
RLPhys.load().then((phys) => {
  const H = {}; let n = 0, shown = 0;
  phys.newMatch(3, 3, 11); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
  let kickoff = true, pred = phys.predict(160, 3), lastTouch = 0, last = phys.read().cars.map((c) => c.hitTick);
  for (let tick = 0; tick < 120 * 240; tick++) {
    const S = phys.read(); if (tick % 6 === 0) pred = phys.predict(160, 3);
    const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
    const outs = bots.map((b) => { b.dbg = null; const o = b.think(S, pred, roles.get(b), 1 / 120); phys.control(b.i, o); return o; });
    if (len(S.ball.v) < 500 && len(S.ball.v) > 1 && tick - lastTouch > 240) {
      const k = S.cars.map((c, i) => [len([c.p[0] - S.ball.p[0], c.p[1] - S.ball.p[1], 0]), i]).sort((a, b) => a[0] - b[0])[0][1], b = bots[k], c = S.cars[k];
      const key = roles.get(b) + ':' + (b.seq ? b.seq.kind : b.aer ? 'aerial' : b.dbg || '-'); H[key] = (H[key] || 0) + 1; n++;
      if (tick % 60 === 0 && shown < 14) { shown++; const toB = [S.ball.p[0] - c.p[0], S.ball.p[1] - c.p[1]]; console.log((tick / 120).toFixed(1), key, 'team', b.team, 'car', c.p.map(Math.round).join(','), 'spd', Math.round(len(c.v)), 'ball', S.ball.p.map(Math.round).join(','), 'bv', Math.round(len(S.ball.v)), 'fwd·toBall', ((c.f[0] * toB[0] + c.f[1] * toB[1]) / Math.hypot(...toB)).toFixed(2), 'ctl', JSON.stringify(outs[k]).replace(/"(\w)\w*":/g, '$1:')); }
    }
    phys.step(1); if (phys.goal() >= 0) { phys.kickoff(tick); kickoff = true; lastTouch = tick; continue; }
    const A = phys.read(); A.cars.forEach((c, i) => { if (c.hitTick >= 0 && c.hitTick - last[i] > 12) { last[i] = c.hitTick; kickoff = false; lastTouch = tick; } });
  }
  console.log(JSON.stringify(Object.fromEntries(Object.entries(H).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, (v / n).toFixed(2)]))));
});
