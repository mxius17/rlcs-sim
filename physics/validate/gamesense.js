// game sense in full 3v3 physics games: own goals (the last touch before a goal was by the team conceding), whiffs
// (a car closing on the ball within reach that passes it without a touch), and touches that send the ball back toward
// the toucher's own goal from inside its own half. usage: node gamesense.js games  (P_JSON, SEED as elsewhere)
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const G = +(process.argv[2] || 3), GOAL_Y = 5120, len = (a) => Math.hypot(a[0], a[1], a[2]), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
RLPhys.load().then((phys) => {
  const Q = { ogAnyway: 0, ogMade: 0, ogLog: [], atkWhiff: 0, atkWhy: {}, goals: 0, own: 0, ownWhy: {}, whiff: 0, whiffGround: 0, whiffAir: 0, backTouch: 0, touches: 0, live: 0 };
  for (let g = 0; g < G; g++) {
    phys.newMatch(3, 3, 500 + g + (+process.env.SEED || 0) * 100); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
    let kickoff = true, pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick), lastT = null;
    const near = bots.map(() => ({ min: 1e9, closing: false, t0: 0 }));
    for (let tick = 0; tick < 120 * 300; tick++) {
      const S = phys.read(); if (tick % 12 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120))); RLBots.airAssist(phys, bots, S, 1 / 120);
      const mode = bots.map((b) => (b.aer ? 'aer' : b.carry ? 'carry' : b.seq ? b.seq.kind : b.dbg || '?'));
      const preBall = { p: S.ball.p.slice(), v: S.ball.v.slice() };
      phys.step(1);
      const gl = phys.goal();
      if (gl >= 0) { Q.goals++; if (lastT && lastT.team !== gl) { Q.own++; Q.ownWhy[lastT.mode] = (Q.ownWhy[lastT.mode] || 0) + 1; if (lastT.anyway) Q.ogAnyway++; else Q.ogMade++; if (Q.ogLog.length < 12) Q.ogLog.push(lastT.mode + (lastT.anyway ? ' (going in anyway)' : ' (MADE it)') + ' ball y' + Math.round(lastT.by) + ' vy' + Math.round(lastT.bvy) + ' z' + Math.round(lastT.bz)); } phys.kickoff(tick); kickoff = true; lastT = null; near.forEach((n) => { n.min = 1e9; n.closing = false; }); continue; }
      const A = phys.read(); Q.live++;
      A.cars.forEach((c, k) => {
        const d = len(sub(A.ball.p, c.p)), n = near[k];
        if (c.hitTick >= 0 && c.hitTick - last[k] > 6) {
          last[k] = c.hitTick; kickoff = false; Q.touches++; n.min = 1e9; n.closing = false;
          const sign = c.team ? -1 : 1;
          // was the ball, just before this touch, on its way into this team's own goal?
          const pb = preBall, ownY = -sign * GOAL_Y; let anyway = false;
          if (pb && -sign * pb.v[1] > 200) { const t = (ownY - pb.p[1]) / pb.v[1]; if (t > 0 && t < 2.5) { const x = pb.p[0] + pb.v[0] * t, z = pb.p[2] + pb.v[2] * t - 325 * t * t; anyway = Math.abs(x) < 893 && z < 642 && z > -300; } }
          lastT = { team: c.team, mode: mode[k], anyway, by: pb.p[1], bvy: pb.v[1], bz: pb.p[2] };
          if (sign * A.ball.p[1] < 0 && sign * A.ball.v[1] < -600) Q.backTouch++; // in its own half, sent toward its own goal
          return;
        }
        // a whiff: got within reach (ball centre within 200 uu of the car centre), then moved away untouched
        const going = /^(aer|dodge|jumpshot|atk|k-go|carry|airflip|pop)/.test(mode[k]);
        if (d < 200) { n.closing = true; n.min = Math.min(n.min, d); if (going) n.going = mode[k]; }
        else if (n.closing && d > 320) { if (n.going) { Q.atkWhiff++; Q.atkWhy[n.going] = (Q.atkWhy[n.going] || 0) + 1; } n.going = null; Q.whiff++; if (A.ball.p[2] > 200) Q.whiffAir++; else Q.whiffGround++; n.closing = false; n.min = 1e9; }
      });
    }
  }
  const gm = Q.live / 120 / 300;
  console.log(JSON.stringify({ goalsPerGame: +(Q.goals / gm).toFixed(2), ownGoalsPerGame: +(Q.own / gm).toFixed(2), ownGoalPct: Q.goals ? Math.round(100 * Q.own / Q.goals) : 0, ownBy: Q.ownWhy, ogGoingInAnyway: Q.ogAnyway, ogMadeByTouch: Q.ogMade, ogLog: Q.ogLog, attackWhiffsPerGame: +(Q.atkWhiff / gm).toFixed(1), attackWhiffBy: Object.fromEntries(Object.entries(Q.atkWhy).map(([k, v]) => [k, +(v / gm).toFixed(1)])), whiffsPerGame: +(Q.whiff / gm).toFixed(1), whiffGround: +(Q.whiffGround / gm).toFixed(1), whiffAir: +(Q.whiffAir / gm).toFixed(1), touchesPerGame: +(Q.touches / gm).toFixed(0), backTouchesPerGame: +(Q.backTouch / gm).toFixed(1) }));
});
