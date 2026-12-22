// quality of air play in full 3v3 physics games: per air touch, did it move the ball on toward their goal, was it a
// shot on target, did the car meet the ball nose-first; air chains (air dribbles): how they ended; and how sideways
// cars fly during aerials / carries (nose vs velocity). usage: node airquality.js games  (P_JSON, SEED as elsewhere)
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const G = +(process.argv[2] || 3), GOAL_Y = 5120;
const len = (a) => Math.hypot(a[0], a[1], a[2]), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// on target: the ball's straight-line path (with gravity) crosses their goal line inside the mouth
function onTarget(p, v, sign) {
  if (sign * v[1] < 300) return false;
  const t = (sign * GOAL_Y - p[1]) / v[1]; if (t < 0 || t > 3) return false;
  const x = p[0] + v[0] * t, z = p[2] + v[2] * t - 325 * t * t;
  return Math.abs(x) < 893 - 80 && z < 642 - 60 && z > -400;
}
RLPhys.load().then((phys) => {
  const Q = { aim: [], aerT: 0, aerFwd: 0, aerOnT: 0, aerNose: 0, carT: 0, carFwd: 0, sideA: [], sideC: [], air: 0, fwd: 0, onT: 0, goals: 0, nose: 0, chains: 0, chEnd: { shot: 0, goal: 0, lost: 0 }, side: [], live: 0 };
  for (let g = 0; g < G; g++) {
    phys.newMatch(3, 3, 300 + g + (+process.env.SEED || 0) * 100); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90));
    let kickoff = true, pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick);
    const run = bots.map(() => ({ n: 0, lastTick: -1e9, minZ: 1e9 })); let lastAir = null;
    for (let tick = 0; tick < 120 * 150; tick++) {
      const S = phys.read(); if (tick % 12 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120))); RLBots.airAssist(phys, bots, S, 1 / 120); const mode = bots.map((b) => (b.carry ? 'c' : b.aer ? 'a' : ''));
      // sideways flight: cars in their own aerial / carry, moving fast
      if (tick % 10 === 0) bots.forEach((b) => { const c = S.cars[b.i]; if (b.aer && b.aer.hp && !c.onGround) Q.aim.push(Math.acos(Math.max(-1, Math.min(1, dot(c.f, norm(sub(b.aer.hp, c.p)))))) * 57.3); if ((b.aer || b.carry) && !c.onGround && len(c.v) > 600) (b.carry ? Q.sideC : Q.sideA).push(Math.acos(Math.max(-1, Math.min(1, dot(c.f, norm(c.v))))) * 57.3); });
      phys.step(1);
      const gl = phys.goal();
      if (gl >= 0) { if (lastAir && tick - lastAir.tick < 360 && lastAir.team === gl) { Q.goals++; if (lastAir.chain) Q.chEnd.goal++; } phys.kickoff(tick); kickoff = true; lastAir = null; continue; }
      const A = phys.read(); Q.live++;
      A.cars.forEach((c, k) => {
        const r = run[k]; r.minZ = Math.min(r.minZ, c.p[2]);
        if (c.hitTick >= 0 && c.hitTick - last[k] > 6) {
          last[k] = c.hitTick; kickoff = false;
          const sign = c.team ? -1 : 1;
          if (c.p[2] > 150) {
            Q.air++;
            const b = A.ball, toGoal = norm(sub([0, sign * GOAL_Y, 0], b.p));
            if (dot(b.v, toGoal) > 400) Q.fwd++;
            const ot = onTarget(b.p, b.v, sign); if (ot) Q.onT++;
            if (dot(c.f, norm(sub(b.p, c.p))) > 0.7) Q.nose++;
            if (mode[k] === 'a') { Q.aerT++; if (dot(b.v, toGoal) > 400) Q.aerFwd++; if (ot) Q.aerOnT++; if (dot(c.f, norm(sub(b.p, c.p))) > 0.7) Q.aerNose++; }
            else if (mode[k] === 'c') { Q.carT++; if (dot(b.v, toGoal) > 400) Q.carFwd++; }
            if (tick - r.lastTick < 300 && r.minZ > 60) r.n++; else r.n = 1;
            if (r.n === 2) Q.chains++;
            if (r.n >= 2 && ot) { Q.chEnd.shot++; r.n = 99; } // (count each chain's shot once)
            lastAir = { team: c.team, tick, chain: r.n >= 2 };
            r.lastTick = tick; r.minZ = 1e9;
          }
        }
      });
    }
  }
  const gm = Q.live / 120 / 60 / 5, med = (x) => { x.sort((a, b) => a - b); return Math.round(x[x.length >> 1] || 0); }, p80 = (x) => Math.round(x[Math.floor(x.length * 0.8)] || 0);
  console.log(JSON.stringify({ airTouchesPerGame: +(Q.air / gm).toFixed(1), forwardPct: Math.round(100 * Q.fwd / Q.air), onTargetPct: Math.round(100 * Q.onT / Q.air), noseFirstPct: Math.round(100 * Q.nose / Q.air), airGoalsPerGame: +(Q.goals / gm).toFixed(2), chainsPerGame: +(Q.chains / gm).toFixed(2), chainShotPct: Q.chains ? Math.round(100 * Q.chEnd.shot / Q.chains) : 0, chainGoalPct: Q.chains ? Math.round(100 * Q.chEnd.goal / Q.chains) : 0, aerialTouches: +(Q.aerT / gm).toFixed(1), aerialFwdPct: Math.round(100 * Q.aerFwd / Q.aerT), aerialOnTargetPct: Math.round(100 * Q.aerOnT / Q.aerT), aerialNosePct: Math.round(100 * Q.aerNose / Q.aerT), carryTouches: +(Q.carT / gm).toFixed(1), carryFwdPct: Math.round(100 * Q.carFwd / Q.carT), noseToTargetMed: med(Q.aim), noseToTargetP80: p80(Q.aim), aerialSideMed: med(Q.sideA), aerialSideP80: p80(Q.sideA), carrySideMed: med(Q.sideC) }));
});
