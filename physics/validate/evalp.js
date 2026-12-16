// pooled evaluation: K parallel runs of match.js (3v3 by default), averaged; usage: node evalp.js '<P_JSON>' [K] [games]
const { execFile } = require('child_process');
const cfg = process.argv[2] || '{}', K = +(process.argv[3] || 4), GAMES = process.argv[4] || '3';
const keys = ['goalsPerGame', 'speed', 'supersonic', 'aerialsPerPlayerMin_replayDef', 'aerialTouchesPerPlayerMin', 'flipsPerPlayerMin', 'touchesPerPlayerMin', 'boostPerPlayerMin', 'boostLevel', 'bigPadsPerPlayerMin', 'smallPadsPerPlayerMin', 'ballSpeed', 'highAir', 'carSpeedAtTouchMedian', 'touchesMidFlip'];
Promise.all(Array.from({ length: K }, (_, i) => new Promise((res) => execFile('node', ['match.js', GAMES], { cwd: __dirname, env: Object.assign({}, process.env, { P_JSON: cfg, NP: process.env.NP || '3', SECS: process.env.SECS || '120', SEED: String(i) }), maxBuffer: 1e7 }, (e, out) => res(JSON.parse(out.trim().split('\n').pop())))))).then((rs) => {
  const avg = {}; keys.forEach((k) => { avg[k] = +(rs.reduce((a, r) => a + r[k], 0) / rs.length).toFixed(k === 'highAir' || k === 'supersonic' ? 3 : 2); });
  avg.ballZ = [0, 1, 2, 3].map((j) => +(rs.reduce((a, r) => a + r.ballZ[j], 0) / rs.length).toFixed(3));
  avg.speedShares = [0, 1, 2, 3, 4, 5].map((j) => +(rs.reduce((a, r) => a + r.speedShares[j], 0) / rs.length).toFixed(3));
  avg.goalsPer5min = +(avg.goalsPerGame * 300 / +(process.env.SECS || 120)).toFixed(1);
  console.log(cfg, JSON.stringify(avg));
});
