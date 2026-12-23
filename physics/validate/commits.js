// decisions in full 3v3 physics games: every commitment to the ball (a flip, a jump shot, an aerial) and how it ended -
// touched it, someone else got there first, or a clean miss - plus own goals and what the scorer-against was doing.
// usage: node commits.js games   (SEED, P_JSON); sums with commits.sh
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; let PM = {}; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
let rs = 1234567 + (+process.env.SEED || 0) * 7919; Math.random = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const G = +(process.argv[2] || 2), TICKS = 120 * (+process.env.SECS || 300), GOAL_Y = 5120, len = (a) => Math.hypot(a[0], a[1], a[2]), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const into = (P, V, sg) => { if (sg * V[1] < 200) return false; const t = (sg * GOAL_Y - P[1]) / V[1]; if (t < 0 || t > 2.5) return false; const x = P[0] + V[0] * t, z = P[2] + V[2] * t - 325 * t * t; return Math.abs(x) < 893 && z < 642 && z > -400; };
RLPhys.load().then((phys) => {
  const Q = { games: 0, secs: 0, goals: 0, own: 0, ownMade: 0, ownBy: {}, touches: 0, shots: 0, back: 0, backBy: {}, airTouch: 0, drib2: 0, drib3: 0, drib5: 0, airSecs: 0, dr: 0, drShot: 0, drGoal: 0, drKept: 0, drLost: 0, drGain: 0, aerHit: 0, aerShot: 0, aerGoal: 0, airGoals: 0, noBoostHigh: 0, high1: 0, carryEnd: {}, zone: {}, highSecs: 0, C: {} };
  const rec = (k, how) => { const o = Q.C[k] || (Q.C[k] = { n: 0, hit: 0, beaten: 0, miss: 0 }); o.n++; o[how]++; };
  for (let g = 0; g < G; g++) {
    PM = {}; phys.newMatch(3, 3, 900 + g + (+process.env.SEED || 0) * 50); const bots = phys.cars.map((c, k) => new Bot(k, c.team, 90)); Q.games++;
    let kickoff = true, pred = phys.predict(160, 3), last = phys.read().cars.map((c) => c.hitTick), lastT = null;
    const com = bots.map(() => null), run = bots.map(() => 0); let D = null; const late = []; let wasCarry = bots.map(() => null);
    for (let tick = 0; tick < TICKS; tick++) {
      const S = phys.read(); S.kickoffPhase = kickoff; pred = RLBots.readPath(phys, S, PM);
      const roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), 1 / 120))); RLBots.airAssist(phys, bots, S, 1 / 120);
      bots.forEach((b, k) => {
        const kind = b.aer || (b.carry && com[k] && com[k].kind === 'aerial') ? 'aerial' : b.carry ? null : b.seq && !b.seq.speed && /^(dodge|jumpshot)$/.test(b.seq.kind) && !kickoff ? b.seq.kind : null, c = com[k];
        if (kind && !c) com[k] = { kind, t: tick, hit: false, beaten: false, near: len(sub(S.ball.p, S.cars[k].p)), role: roles.get(b), T: b.aer ? b.aer.arrive - S.tick / 120 : 0, soft: !!(b.aer && b.aer.dribble), boost: S.cars[k].boost, gnd: S.cars[k].onGround, z: S.ball.p[2], minD: 1e9 };
        else if (c && kind) c.minD = Math.min(c.minD, len(sub(S.ball.p, S.cars[k].p)));
        else if (c && !kind && (tick - c.t > 30)) { if (process.env.DETAIL && c.kind === 'aerial') console.error('D ' + JSON.stringify([c.hit ? 'hit' : c.beaten ? 'beaten' : 'miss', +c.T.toFixed(2), c.boost | 0, c.gnd ? 1 : 0, Math.min(3000, c.minD | 0), +((tick - c.t) / 120).toFixed(2), c.role, S.cars[k].boost | 0, c.near | 0])); if (c.kind === 'aerial' || c.near < 900) rec(c.kind + (c.role === 'save' ? ' (save)' : ''), c.hit ? 'hit' : c.beaten ? 'beaten' : 'miss'); com[k] = null; }
      });
      bots.forEach((b, k) => { if (wasCarry[k] && !b.carry) { const c = S.cars[k], w = wasCarry[k], d = len(sub(S.ball.p, c.p)), why = b.aer && b.aer.finish ? 'strike' : c.onGround ? 'landed' : c.boost < 3 ? 'no boost' : d > 500 ? 'ball away' : w.t > 6 ? 'time' : 'other'; Q.carryEnd[why] = (Q.carryEnd[why] || 0) + 1; } if (wasCarry[k] && !b.carry && process.env.LAND) { const w = wasCarry[k], c = S.cars[k]; console.error('L ' + JSON.stringify([c.onGround ? 'landed' : b.aer ? 'strike' : 'other', +(w.t).toFixed(2), Math.round(c.boost), Math.round(len(sub(S.ball.p, c.p))), w.z0, w.d0, w.b0, w.vz0, w.up, w.th])); } const c1 = S.cars[k], w0 = wasCarry[k]; wasCarry[k] = b.carry ? { t: b.carry.t, z0: w0 ? w0.z0 : Math.round(c1.p[2]), d0: w0 ? w0.d0 : Math.round(len(sub(S.ball.p, c1.p))), b0: w0 ? w0.b0 : Math.round(c1.boost), vz0: w0 ? w0.vz0 : Math.round(c1.v[2]), up: w0 ? w0.up : Math.round(c1.f[2] * 100), th: Math.max(w0 ? w0.th : 0, Math.round(c1.p[2])) } : null; });
      if (S.ball.p[2] > 300 && !kickoff) [0, 1].forEach((tm) => { const f = bots.find((b) => b.team === tm && roles.get(b) === 'attack'); if (f) { Q.high1++; if (S.cars[f.i].boost < 12 && S.cars[f.i].onGround) Q.noBoostHigh++; } });
      while (late.length && tick - late[0].t >= 5) { const q = late.shift(), on = into(S.ball.p, S.ball.v, q.s); if (on && !q.was) Q.shots++; if (q.r >= 1) { if (process.env.NEAR && q.gd < 4500) console.error('N ' + JSON.stringify({ on, ...q, D: 0, opp: Math.min(...S.cars.filter((c, j) => c.team !== S.cars[q.k].team).map((c) => len(sub(c.p, S.ball.p)) | 0)), role: roles.get(bots[q.k]) })); const z = q.gd < 2500 ? 'near' : q.gd < 4500 ? 'mid' : q.gd < 6500 ? 'own mid' : 'deep'; const o = Q.zone[z] || (Q.zone[z] = [0, 0]); o[0]++; if (on) o[1]++; if (on && q.r === 1) Q.aerShot++; if (on && q.r >= 2 && q.D && !q.D.shot) { q.D.shot = true; Q.drShot++; } } }
      const mode = bots.map((b) => (b.aer ? 'aerial' : b.carry ? 'carry' : b.seq ? b.seq.kind : b.dbg || '?'));
      phys.step(1);
      const gl = phys.goal();
      if (gl >= 0) { if (D && D.team === gl && tick - D.t < 420) { if (D.n >= 2) Q.drGoal++; Q.airGoals++; } D = null; Q.goals++; if (lastT && lastT.team !== gl) { Q.own++; if (!lastT.anyway) { Q.ownMade++; const k = lastT.role + ':' + lastT.mode; Q.ownBy[k] = (Q.ownBy[k] || 0) + 1; } } phys.kickoff(tick); kickoff = true; lastT = null; com.fill(null); late.length = 0; bots.forEach((b) => { b.seq = null; b.aer = null; b.carry = null; }); continue; }
      const A = phys.read(); Q.secs += 1 / 120; if (A.ball.p[2] > 300) Q.highSecs += 1 / 120;
      A.cars.forEach((c, k) => { if (bots[k].aer || bots[k].carry) Q.airSecs += 1 / 120; if (c.onGround || c.p[2] < 60) run[k] = 0; });
      A.cars.forEach((c, k) => {
        if (!(c.hitTick >= 0 && c.hitTick - last[k] > 6)) return;
        last[k] = c.hitTick; kickoff = false; Q.touches++; if (!A.cars[k].onGround && A.cars[k].p[2] > 150) { Q.airTouch++; run[k]++; if (run[k] === 2) Q.drib2++; if (run[k] === 3) Q.drib3++; if (run[k] === 5) Q.drib5++; }
        com.forEach((o, j) => { if (o) { if (j === k) o.hit = true; else if (!o.hit) o.beaten = true; } });
        const s = c.team ? -1 : 1, pb = S.ball, v = A.ball.v, p = A.ball.p;
        lastT = { team: c.team, mode: mode[k], role: roles.get(bots[k]), anyway: into(pb.p, pb.v, -s) || pred.some((q) => q.t < 3 && -s * q.p[1] > GOAL_Y - 30 && Math.abs(q.p[0]) < 893 && q.p[2] < 642) };
        const shot = false; late.push({ t: tick, k, s, r: run[k], D: null, gd: GOAL_Y - s * pb.p[1], mode: mode[k], was: into(pb.p, pb.v, s), x: Math.abs(pb.p[0]), z: pb.p[2], soft: !!(bots[k].aer && bots[k].aer.dribble), fin: !!(bots[k].aer && bots[k].aer.finish), plan: bots[k].aer && bots[k].aer.plan ? bots[k].aer.plan.cost : null, saved: bots[k].aer && bots[k].aer.save, ph: (() => { const c = S.cars[k], h = RLBots.planHit([pb.p[0], s * pb.p[1], pb.p[2]], [pb.v[0], s * pb.v[1], pb.v[2]], [c.v[0] - pb.v[0], s * (c.v[1] - pb.v[1]), c.v[2] - pb.v[2]], 1); if (!h) return null; const n = sub(pb.p, c.p), l = len(n); return [h.cost, Math.round(57.3 * Math.acos(Math.max(-1, Math.min(1, (n[0] * h.dir[0] + s * n[1] * h.dir[1] + n[2] * h.dir[2]) / l))))]; })() });
        if (run[k] >= 1) { if (!D || D.k !== k || run[k] === 1) { D = { k, team: c.team, n: 0, y0: s * pb.p[1], t: tick, shot: false }; } D.n = run[k]; D.t = tick; D.y = s * p[1];
          if (run[k] === 1) { Q.aerHit++; if (shot) Q.aerShot++; } if (run[k] === 2) Q.dr++; if (shot && run[k] >= 2 && !D.shot) { D.shot = true; Q.drShot++; } }
        else if (D) { if (D.n >= 2) { Q.drGain += s * pb.p[1] * (c.team === D.team ? 1 : -1) - D.y0; if (c.team === D.team) Q.drKept++; else Q.drLost++; } if (tick - D.t > 240 || c.team !== D.team) D = null; }
        late[late.length - 1].D = D; if (into(p, v, -s) && !lastT.anyway) { Q.back++; const w = lastT.role + ':' + lastT.mode; Q.backBy[w] = (Q.backBy[w] || 0) + 1; if (process.env.WHERE) console.error('B', w, 'ball', p.map(Math.round).join(), 'was', pb.v.map(Math.round).join(), 'now', v.map(Math.round).join(), 'car', S.cars[k].p.map(Math.round).join(), 'v', S.cars[k].v.map(Math.round).join(), 'team', c.team); }
      });
    }
  }
  console.log(JSON.stringify(Q));
});
