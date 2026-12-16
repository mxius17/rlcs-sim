// random search over RLBots.P: each candidate plays 3v3 matches; scored against the replay statistics
const { execFile } = require('child_process');
const T = { speed: 1518, aer: 2.33, ground: 0.129, high: 0.289, ballSpeed: 1720, boostLevel: 49, boostUse: 412, flips: 11.5, touches: 2.97 };
const loss = (m) => {
  const rel = (v, t) => Math.abs(v - t) / t;
  const g5 = m.goalsPerGame * 300 / +(process.env.SECS || 120);
  return rel(m.speed, T.speed) * 1.5 + rel(m.aerialsPerPlayerMin_replayDef, T.aer) * 1.5 + Math.abs(m.ballZ[0] - T.ground) * 3 + Math.abs(m.ballZ[3] - T.high) * 3
    + rel(m.ballSpeed, T.ballSpeed) + rel(m.boostLevel, T.boostLevel) * 0.7 + rel(m.boostPerPlayerMin, T.boostUse) * 0.7 + rel(m.flipsPerPlayerMin, T.flips) * 0.5
    + rel(m.touchesPerPlayerMin, T.touches) * 0.5 + (g5 < 2.5 ? (2.5 - g5) * 0.4 : g5 > 7 ? (g5 - 7) * 0.4 : 0);
};
const run = (P) => new Promise((res) => execFile('node', ['match.js', process.env.GAMES || '4'], { env: Object.assign({}, process.env, { NP: '3', SECS: process.env.SECS || '120', P_JSON: JSON.stringify(P) }), cwd: __dirname, maxBuffer: 1e7 }, (e, out) => {
  try { const m = JSON.parse(out.trim().split('\n').pop()); res({ P, m, L: loss(m) }); } catch (err) { res({ P, m: null, L: 99 }); }
}));
global.window = globalThis; require('../../js/phys/bots.js');
const base = Object.assign({}, RLBots.P);
const RANGES = { supportBack: [1200, 3000], supportSide: [600, 2000], lastBack3: [2000, 4200], aerialMinZ: [180, 450], aerialAccel: [850, 1150], aerialBoostFrac: [0.3, 0.9], aerialFacing: [-0.6, 0.5], supportAerialZ: [350, 900], jumpMaxZ: [400, 650], reachZ: [300, 700], dodgeDist: [280, 500], flipShotsBase: [0.2, 0.9], rotNoBoostDist: [1200, 4000], rotNoBoostLevel: [20, 80], padNeedPos: [50, 100], padNeedAtk: [20, 70], atkSpeedFar: [1300, 2300], atkSpeedNear: [900, 2000], wrongSide: [0.4, 2.0] };
const mutate = (P, scale) => { const Q = Object.assign({}, P); for (const k of Object.keys(RANGES)) if (Math.random() < 0.4) { const [a, b] = RANGES[k]; Q[k] = +Math.min(b, Math.max(a, Q[k] + (Math.random() * 2 - 1) * (b - a) * scale)).toFixed(2); } return Q; };
(async () => {
  const PAR = +(process.env.PAR || 4), ROUNDS = +(process.env.ROUNDS || 4);
  let best = await run(base); console.log('base loss', best.L.toFixed(3), JSON.stringify(best.m && { speed: best.m.speed, aer: best.m.aerialsPerPlayerMin_replayDef, ballZ: best.m.ballZ, ballSpeed: best.m.ballSpeed, boost: best.m.boostLevel }));
  for (let r = 0; r < ROUNDS; r++) {
    const cands = await Promise.all(Array.from({ length: PAR }, () => run(mutate(best.P, 0.35 - r * 0.05))));
    for (const c of cands) if (c.L < best.L) best = c;
    console.log('round', r, 'best loss', best.L.toFixed(3), JSON.stringify(best.m && { speed: best.m.speed, aer: best.m.aerialsPerPlayerMin_replayDef, ballZ: best.m.ballZ, ballSpeed: best.m.ballSpeed, boost: best.m.boostLevel, goals: best.m.goalsPerGame }));
  }
  // confirm the winner on fresh games (the matches are noisy)
  const conf = await Promise.all([run(best.P), run(best.P)]);
  console.log('confirm losses', conf.map((c) => c.L.toFixed(3)).join(' '));
  console.log('BEST', JSON.stringify(best.P));
})();
