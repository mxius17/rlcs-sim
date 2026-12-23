// aerial shot bench: a ball floated up in the attacking third (a centre / a pop), one bot with boost, no defenders.
// Does it meet the ball in the air, is the strike on target, does it score? Fixed situations, so settings compare.
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
let seed = +(process.env.SEED || 11); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const N = +(process.argv[2] || 40), GOAL_Y = 5120, TRACE = +(process.env.TRACE ?? -1);
function onTarget(p, v) { if (v[1] < 300) return false; const t = (GOAL_Y - p[1]) / v[1]; if (t < 0 || t > 3) return false; const x = p[0] + v[0] * t, z = p[2] + v[2] * t - 325 * t * t; return Math.abs(x) < 813 && z < 582 && z > -400; }
RLPhys.load().then((phys) => {
  let air = 0, onT = 0, goals = 0, nose = 0, flips = 0; const why = {};
  phys.newMatch(1, 0, 1);
  for (let i = 0; i < N; i++) {
    const side = rnd() < 0.5 ? -1 : 1, bx = side * (1500 + rnd() * 1800), by = 2200 + rnd() * 1800;
    phys.setBall([bx, by, 200 + rnd() * 200], [-side * (700 + rnd() * 700), (rnd() * 2 - 1) * 300, 900 + rnd() * 500]); // a centre floating in
    phys.setCar(0, { p: [(rnd() * 2 - 1) * 1200, by - 2400 - rnd() * 800, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 900 + rnd() * 700, 0], boost: 100 });
    const b = new Bot(0, 0, 94); let last = phys.read().cars[0].hitTick, done = false, raw = null, at = 0, flipped = false, went = false, minD = 1e9, hitAir = false;
    for (let t = 0; t < 120 * 4 && !done; t++) {
      const S = phys.read(); if (t % 12 === 0) { raw = phys.predict(160, 3); at = t; } const age = (t - at) / 120, pred = age ? raw.filter((q) => q.t > age + 1e-4).map((q) => ({ p: q.p, v: q.v, t: q.t - age })) : raw; const o = b.think(S, pred, 'attack', 1 / 120);
      if (b.seq && b.seq.kind === 'airflip') flipped = true; if (b.aer || b.carry) went = true; { const c0 = S.cars[0]; if (!c0.onGround) minD = Math.min(minD, Math.hypot(S.ball.p[0] - c0.p[0], S.ball.p[1] - c0.p[1], S.ball.p[2] - c0.p[2])); }
      if (i === TRACE && t % 8 === 0) { const c = S.cars[0]; console.log((t / 120).toFixed(2), b.aer ? 'aer' : b.carry ? 'carry' : b.seq ? b.seq.kind : b.dbg, 'car', c.p.map(Math.round).join(','), 'ball', S.ball.p.map(Math.round).join(','), 'gnd', c.onGround); }
      phys.control(0, o); RLBots.airAssist(phys, [b], S, 1 / 120); phys.step(1);
      const A = phys.read(), c = A.cars[0];
      if (c.hitTick >= 0 && c.hitTick !== last) {
        last = c.hitTick;
        if (!c.onGround && A.ball.p[2] > 160) { air++; hitAir = true; const toB = [A.ball.p[0] - c.p[0], A.ball.p[1] - c.p[1], A.ball.p[2] - c.p[2]], l = Math.hypot(...toB); if ((c.f[0] * toB[0] + c.f[1] * toB[1] + c.f[2] * toB[2]) / l > 0.7) nose++;
          // judge the strike a few ticks on, once the contact has finished
          for (let k = 0; k < 6; k++) { phys.control(0, b.think(phys.read(), pred, 'attack', 1 / 120)); phys.step(1); }
          const B = phys.read().ball; if (onTarget(B.p, B.v)) onT++; }
        done = true;
      }
      if (phys.goal() >= 0) { goals++; done = true; }
    }
    if (flipped) flips++; if (!hitAir) { const k = !went ? 'never went up' : minD < 250 ? 'brushed past (<250)' : minD < 600 ? 'missed by 250-600' : 'missed by 600+'; why[k] = (why[k] || 0) + 1; }
    if (done && !phys.goal) {}
    // let a struck ball run on to see if it scores
    if (done) for (let k = 0; k < 360; k++) { phys.step(1); if (phys.goal() >= 0) { goals++; break; } }
  }
  console.log(`air strikes ${air}/${N} | on target ${onT}/${N} | goals ${goals}/${N} | nose-first ${nose}/${air} | air flips ${flips} | misses ${JSON.stringify(why)}`);
});
