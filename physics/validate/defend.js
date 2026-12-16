// defence on the in-game physics pitch: goals, shots on target, saves; and how each goal happened
global.window = globalThis;
require('../../js/engine.js'); require('../../js/pitch.js');
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js'); require('../../js/phys/physpitch.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const NP = +(process.env.NP || 3), GAMES = +(process.argv[2] || 3), SECS = +(process.env.SECS || 300);
const mk = (id) => ({ id, name: id, players: Array.from({ length: NP }, (_, i) => ({ name: id + i, rating: 88 })) });
const A = mk('A'), B = mk('B'), P = new RLPhysPitch(null, A, B);
const len = (a) => Math.hypot(...a);
const wait = () => new Promise((r) => { const f = () => (P.ready ? r() : setTimeout(f, 20)); f(); });
wait().then(() => {
  const R = { goals: 0, shots: 0, saves: 0, demos: 0, how: {} };
  // log the situation when each shot on target starts (pendingShot appears)
  const ot = P.tick.bind(P);
  P.tick = function () {
    const had = this.pendingShot, r = ot();
    if (this.pendingShot && this.pendingShot !== had) {
      const S = this.nextS, side = this.pendingShot.side, dir = side === 'A' ? 1 : -1;
      const defs = S.cars.filter((c, i) => this.cars[i].side !== side), bp = S.ball.p;
      const goal = [0, dir * 5120, 0];
      const goalSide = defs.filter((c) => dir * (c.p[1] - bp[1]) > 0); // between ball and the goal (along the field)
      const nearGoal = defs.filter((c) => len([c.p[0] - goal[0], c.p[1] - goal[1], 0]) < 1500);
      this.pendingShot.info = { dist: Math.round(len([bp[0] - goal[0], bp[1] - goal[1], 0])), speed: Math.round(len(S.ball.v)), goalSide: goalSide.length, nearGoal: nearGoal.length, high: bp[2] > 300 };
      this.lastShotInfo = this.pendingShot.info;
    }
    return r;
  };
  const oScore = P.scoreGoal.bind(P);
  P.scoreGoal = function (side, Astate) {
    const inf = this.lastShotInfo || {};
    const k = (inf.dist == null ? 'no shot logged' : (inf.dist < 2000 ? 'close' : inf.dist < 4500 ? 'mid' : 'long') + ' ' + (inf.speed > 2500 ? 'fast' : 'slow') + (inf.high ? ' air' : '') + ' | defenders goal-side ' + inf.goalSide + ', in goal area ' + inf.nearGoal);
    R.how[k] = (R.how[k] || 0) + 1; this.lastShotInfo = null;
    return oScore(side, Astate);
  };
  for (let g = 0; g < GAMES; g++) {
    const gr = RLPhysPitch.newGameRecord(A, B); P.kickoff(); P.playStart(gr, 300 - SECS); while (!P.playSome(1e9)) { /* */ }
    gr.events.forEach((e) => { if (e.type === 'goal') R.goals++; if (e.type === 'save') R.saves++; if (e.type === 'demo') R.demos++; });
    R.shots += gr.pstats.reduce((a, p) => a + p.sh, 0);
  }
  const per = (n) => +(n / GAMES * 300 / SECS).toFixed(1);
  console.log(JSON.stringify({ NP, games: GAMES, goalsPer5min: per(R.goals), shotsOnTargetPer5min: per(R.shots), savesPer5min: per(R.saves), savePct: Math.round(100 * R.saves / Math.max(1, R.saves + R.goals)), demosPer5min: per(R.demos) }));
  if (process.env.HOW) for (const [k, v] of Object.entries(R.how).sort((a, b) => b[1] - a[1])) console.log(String(v).padStart(3), k);
});
