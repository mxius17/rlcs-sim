// headless bot matches on RLPhys: play N games and measure them like the replays (tools/modes.py)
global.window = globalThis;
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const NP = +(process.env.NP || 3), GAMES = +(process.argv[2] || 2), SECS = +(process.env.SECS || 300);
const { Bot, teamRoles } = RLBots;
if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const len = (a) => Math.hypot(a[0], a[1], a[2]);
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
RLPhys.load().then((phys) => {
  const R = { goals: [0, 0], touches: 0, aerialTouches: 0, frames: 0, ground: 0, wall: 0, low: 0, high: 0, speed: 0, ss: 0, flips: 0, boostUsed: 0, mins: 0, ballSpeed: 0, stuck: 0, kickoffs: 0, kickoffTouch: [] };
  for (let g = 0; g < GAMES; g++) {
    phys.newMatch(NP, NP, g * 7 + 1 + 1000 * +(process.env.SEED || 0));
    const bots = phys.cars.map((c, k) => new Bot(k, c.team, 88 + (k % 3) * 3));
    let kickoff = true, kStart = 0, prev = phys.read(), pred = phys.predict(160, 3), lastHits = prev.cars.map((c) => c.hitTick);
    const dt = 1 / 120;
    for (let tick = 0; tick < SECS * 120; tick++) {
      const S = phys.read();
      if (tick % 6 === 0) pred = phys.predict(160, 3); // 4 s of ball path, refreshed 20x a second
      S.kickoffPhase = kickoff;
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), dt)));
      phys.step(1);
      const scored = phys.goal();
      if (scored >= 0) { R.goals[scored]++; phys.kickoff(tick); kickoff = true; kStart = tick; R.kickoffs++; bots.forEach((b) => { b.seq = null; b.aer = null; }); continue; }
      if (tick % 4) continue; // stats at 30 Hz like the replays
      const T = phys.read(); if (len(T.ball.v) < 1) { prev = T; continue; } // like the replays: only while the ball is in play
      R.frames++;
      T.cars.forEach((c, k) => {
        const z = c.p[2], near = Math.abs(c.p[0]) > 3900 || Math.abs(c.p[1]) > 4950;
        if (c.onGround && z < 40) R.ground++; else if (c.onGround) R.wall++; else if (z < 840) R.low++; else R.high++;
        const sp = len(c.v); R.speed += sp; if (sp > 2200) R.ss++; { const B = [500, 1000, 1400, 1800, 2200, 1e9]; R.sb = R.sb || [0, 0, 0, 0, 0, 0]; R.sb[B.findIndex((x) => sp < x)]++; }
        if (c.isFlipping && !prev.cars[k].isFlipping) R.flips++;
        R.seg = R.seg || {}; const sg = R.seg[k] || (R.seg[k] = { n: 0, mz: 0 });
        if (!c.onGround) { sg.n++; sg.mz = Math.max(sg.mz, z); } else { if (sg.n > 6 && sg.mz > 600) R.flights600 = (R.flights600 || 0) + 1; sg.n = 0; sg.mz = 0; }
        R.boostUsed += Math.max(0, prev.cars[k].boost - c.boost); R.boostGot = (R.boostGot || 0) + Math.max(0, c.boost - prev.cars[k].boost); { const inc = c.boost - prev.cars[k].boost; if (inc > 40) R.bigP = (R.bigP || 0) + 1; else if (inc > 6) R.smallP = (R.smallP || 0) + 1; }
        if (c.hitTick >= 0 && c.hitTick - lastHits[k] > 15) { R.touches++; (R.hitSp = R.hitSp || []).push(len(prev.cars[k].v)); (R.hitFlip = R.hitFlip || []).push(c.isFlipping || prev.cars[k].isFlipping ? 1 : 0); if (z > 300) R.aerialTouches++; lastHits[k] = c.hitTick; if (kickoff) { kickoff = false; R.kickoffTouch.push((tick - kStart) / 120); } }
      });
      R.ballSpeed += len(T.ball.v); { const bs = len(T.ball.v); R.bs = R.bs || [0, 0, 0, 0]; R.bs[bs < 500 ? 0 : bs < 1000 ? 1 : bs < 2000 ? 2 : 3]++; } const bz = T.ball.p[2]; R.bz = R.bz || [0, 0, 0, 0]; R.bz[bz < 150 ? 0 : bz < 500 ? 1 : bz < 1000 ? 2 : 3]++; R.boostLvl = (R.boostLvl || 0) + T.cars.reduce((a, c) => a + c.boost, 0) / T.cars.length;
      prev = T;
    }
    R.mins += SECS / 60;
  }
  const cf = R.frames * NP * 2, pm = (n) => +(n / R.mins / (NP * 2)).toFixed(2);
  console.log(JSON.stringify({ NP, games: GAMES, goalsPerGame: +((R.goals[0] + R.goals[1]) / GAMES).toFixed(1), goals: R.goals,
    touchesPerPlayerMin: pm(R.touches), aerialTouchesPerPlayerMin: pm(R.aerialTouches), aerialsPerPlayerMin_replayDef: pm(R.flights600 || 0), flipsPerPlayerMin: pm(R.flips), boostPerPlayerMin: Math.round(R.boostUsed / R.mins / (NP * 2)),
    ground: +(R.ground / cf).toFixed(3), wall: +(R.wall / cf).toFixed(3), lowAir: +(R.low / cf).toFixed(3), highAir: +(R.high / cf).toFixed(3),
    speed: Math.round(R.speed / cf), speedShares: R.sb.map((x) => +(x / cf).toFixed(3)), supersonic: +(R.ss / cf).toFixed(3), ballSpeed: Math.round(R.ballSpeed / R.frames), ballSpeedShare: R.bs.map((x) => +(x / R.frames).toFixed(3)), ballZ: R.bz.map((x) => +(x / R.frames).toFixed(3)), boostLevel: Math.round(R.boostLvl / R.frames), boostCollectedPerPlayerMin: Math.round(R.boostGot / R.mins / (NP * 2)), bigPadsPerPlayerMin: pm(R.bigP || 0), smallPadsPerPlayerMin: pm(R.smallP || 0),
    carSpeedAtTouchMedian: R.hitSp ? Math.round(R.hitSp.slice().sort((a, b) => a - b)[R.hitSp.length >> 1]) : null, touchesMidFlip: R.hitFlip ? +(R.hitFlip.reduce((a, b) => a + b, 0) / R.hitFlip.length).toFixed(2) : null, kickoffFirstTouchS: R.kickoffTouch.length ? +(R.kickoffTouch.reduce((a, b) => a + b, 0) / R.kickoffTouch.length).toFixed(2) : null, kickoffTouches: R.kickoffTouch.map((x) => +x.toFixed(2)) }));
});
