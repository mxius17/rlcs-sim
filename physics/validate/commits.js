// decisions in full 3v3 physics games: every commitment to the ball (a flip, a jump shot, an aerial) and how it ended -
// touched it, someone else got there first, or a clean miss - plus own goals and what the scorer-against was doing.
// usage: node commits.js games   (SEED, P_JSON); sums with commits.sh
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
let rs = 1234567 + (+process.env.SEED || 0) * 7919; Math.random = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const G = +(process.argv[2] || 2), TICKS = 120 * (+process.env.SECS || 300), GOAL_Y = 5120, len = (a) => Math.hypot(a[0], a[1], a[2]), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
RLPhys.load().then((phys) => {
  const Q = { games: 0, secs: 0, goals: 0, own: 0, ownMade: 0, ownBy: {}, touches: 0, shots: 0, back: 0, backBy: {}, airTouch: 0, drib2: 0, drib3: 0, drib5: 0, airSecs: 0, highSecs: 0, C: {} };
  const rec = (k, how) => { const o = Q.C[k] || (Q.C[k] = { n: 0, hit: 0, beaten: 0, miss: 0 }); o.n++; o[how]++; };
  for (let g = 0; g < G; g++) {
    phys.newMatch(3, 3, 900 + g + (+process.env.SEED || 0) * 50); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90)); Q.games++;
    let kickoff = true, pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick), lastT = null;
    const com = bots.map(() => null), run = bots.map(() => 0);
    for (let tick = 0; tick < TICKS; tick++) {
      const S = phys.read(); S.kickoffPhase = kickoff; if (tick % 12 === 0) pred = phys.predict(160, 3);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120))); RLBots.airAssist(phys, bots, S, 1 / 120);
      bots.forEach((b, k) => {
        const kind = b.aer || (b.carry && com[k] && com[k].kind === 'aerial') ? 'aerial' : b.carry ? null : b.seq && !b.seq.speed && /^(dodge|jumpshot)$/.test(b.seq.kind) && !kickoff ? b.seq.kind : null, c = com[k];
        if (kind && !c) com[k] = { kind, t: tick, hit: false, beaten: false, near: len(sub(S.ball.p, S.cars[k].p)), role: roles.get(b), T: b.aer ? b.aer.arrive - S.tick / 120 : 0, soft: !!(b.aer && b.aer.dribble), boost: S.cars[k].boost, gnd: S.cars[k].onGround, z: S.ball.p[2], minD: 1e9 };
        else if (c && kind) c.minD = Math.min(c.minD, len(sub(S.ball.p, S.cars[k].p)));
        else if (c && !kind && (tick - c.t > 30)) { if (process.env.DETAIL && c.kind === 'aerial') console.error('D ' + JSON.stringify([c.hit ? 'hit' : c.beaten ? 'beaten' : 'miss', +c.T.toFixed(2), c.boost | 0, c.gnd ? 1 : 0, Math.min(3000, c.minD | 0), +((tick - c.t) / 120).toFixed(2), c.role, S.cars[k].boost | 0, c.near | 0])); if (c.kind === 'aerial' || c.near < 900) rec(c.kind + (c.role === 'save' ? ' (save)' : ''), c.hit ? 'hit' : c.beaten ? 'beaten' : 'miss'); com[k] = null; }
      });
      const mode = bots.map((b) => (b.aer ? 'aerial' : b.carry ? 'carry' : b.seq ? b.seq.kind : b.dbg || '?'));
      phys.step(1);
      const gl = phys.goal();
      if (gl >= 0) { Q.goals++; if (lastT && lastT.team !== gl) { Q.own++; if (!lastT.anyway) { Q.ownMade++; const k = lastT.role + ':' + lastT.mode; Q.ownBy[k] = (Q.ownBy[k] || 0) + 1; } } phys.kickoff(tick); kickoff = true; lastT = null; com.fill(null); bots.forEach((b) => { b.seq = null; b.aer = null; b.carry = null; }); continue; }
      const A = phys.read(); Q.secs += 1 / 120; if (A.ball.p[2] > 300) Q.highSecs += 1 / 120;
      A.cars.forEach((c, k) => { if (bots[k].aer || bots[k].carry) Q.airSecs += 1 / 120; if (c.onGround || c.p[2] < 60) run[k] = 0; });
      A.cars.forEach((c, k) => {
        if (!(c.hitTick >= 0 && c.hitTick - last[k] > 6)) return;
        last[k] = c.hitTick; kickoff = false; Q.touches++; if (!A.cars[k].onGround && A.cars[k].p[2] > 150) { Q.airTouch++; run[k]++; if (run[k] === 2) Q.drib2++; if (run[k] === 3) Q.drib3++; if (run[k] === 5) Q.drib5++; }
        com.forEach((o, j) => { if (o) { if (j === k) o.hit = true; else if (!o.hit) o.beaten = true; } });
        const s = c.team ? -1 : 1, pb = S.ball, v = A.ball.v, p = A.ball.p, into = (P, V, sg) => { if (sg * V[1] < 200) return false; const t = (sg * GOAL_Y - P[1]) / V[1]; if (t < 0 || t > 2.5) return false; const x = P[0] + V[0] * t, z = P[2] + V[2] * t - 325 * t * t; return Math.abs(x) < 893 && z < 642 && z > -400; };
        lastT = { team: c.team, mode: mode[k], role: roles.get(bots[k]), anyway: into(pb.p, pb.v, -s) || pred.some((q) => q.t < 3 && -s * q.p[1] > GOAL_Y - 30 && Math.abs(q.p[0]) < 893 && q.p[2] < 642) };
        if (into(p, v, s)) Q.shots++; if (into(p, v, -s) && !lastT.anyway) { Q.back++; const w = lastT.role + ':' + lastT.mode; Q.backBy[w] = (Q.backBy[w] || 0) + 1; if (process.env.WHERE) console.error('B', w, 'ball', p.map(Math.round).join(), 'was', pb.v.map(Math.round).join(), 'now', v.map(Math.round).join(), 'car', S.cars[k].p.map(Math.round).join(), 'v', S.cars[k].v.map(Math.round).join(), 'team', c.team); }
      });
    }
  }
  console.log(JSON.stringify(Q));
});
