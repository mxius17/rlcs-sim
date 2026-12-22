// full physics games the way the app plays them (js/phys/physpitch.js): 5 minutes, overtime to the next goal; scores and
// box-score stats. usage: node physgames.js NP ratingA ratingB games [seed]  -> one JSON line per game
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot, teamRoles } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const [NP, RA, RB, G, SEED] = process.argv.slice(2).map(Number);
const len = (a) => Math.hypot(a[0], a[1], a[2]), TICK = 1 / 120, GOAL_Y = 5120, BR = 92.75, OT_MAX = 300;
// ratings within a team spread a little around the team average, as real rosters do
const spread = [3, -1, -2];
RLPhys.load().then((phys) => {
  for (let g = 0; g < (G || 1); g++) {
    phys.newMatch(NP, NP, (SEED || 1) * 1000 + g);
    const bots = phys.cars.map((c, i) => new Bot(i, c.team, (c.team ? RB : RA) + spread[c.team ? i - NP : i]));
    const SL = [];
    const st = { ga: 0, gb: 0, ot: false, otTime: 0, sh: [0, 0], sv: [0, 0], as: [0, 0], dm: [0, 0], goalsAt: [] };
    let simT = 0, tickN = 0, predRaw = null, predTick = 0, pred, roles, kickoff = true, pendingShot = null, touches = [];
    let lastHit = phys.read().cars.map((c) => c.hitTick), wasDemo = phys.read().cars.map(() => false);
    const end = () => (simT >= 300 && st.ga !== st.gb) || simT >= 300 + OT_MAX;
    while (!end()) {
      const S = phys.read(); tickN++;
      if (!predRaw || tickN - predTick >= 12) { predRaw = phys.predict(160, 3); predTick = tickN; pred = predRaw; }
      else { const age = (tickN - predTick) * TICK; pred = predRaw.filter((q) => q.t > age + 1e-4).map((q) => ({ p: q.p, v: q.v, t: q.t - age })); }
      if (!roles || tickN % 6 === 0 || kickoff) roles = new Map([...teamRoles(S, pred, bots, 0, kickoff), ...teamRoles(S, pred, bots, 1, kickoff)]);
      S.kickoffPhase = kickoff;
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), TICK))); RLBots.airAssist(phys, bots, S, TICK);
      phys.step(1); simT += TICK;
      const A = phys.read();
      A.cars.forEach((c, i) => {
        const side = c.team;
        if (c.hitTick >= 0 && c.hitTick !== lastHit[i]) {
          const fresh = c.hitTick - lastHit[i] > 12; lastHit[i] = c.hitTick;
          if (fresh) {
            { // air play: touches on a high ball, and air duels (the other team touched it high within 1 s before)
              const AP = st.ap = st.ap || { high: 0, carAir: 0, duel: 0 }; const hi = A.ball.p[2] > 300;
              if (hi) { AP.high++; if (!c.onGround) AP.carAir++; const prev = touches[touches.length - 1]; if (prev && prev.side !== side && simT - prev.t < 1 && prev.z > 250) AP.duel++; }
            }
            kickoff = false; touches.push({ i, side, t: simT, v: len(A.ball.v), z: A.ball.p[2], carV: len(c.v), flip: c.isFlipping, air: !c.onGround, defs: A.cars.map((q, j) => [q, j]).filter(([q]) => q.team !== side).map(([q, j]) => ({ r: roles && roles.get(bots[j]), d: Math.round(Math.hypot(q.p[0], q.p[1] - (side === 0 ? 1 : -1) * GOAL_Y)), dm: q.demoed, seq: bots[j].seq && bots[j].seq.kind, dbg: bots[j].dbg })) }); if (touches.length > 40) touches.shift();
            // as js/phys/physpitch.js: a save is a touch on a ball going into the toucher's goal, a shot a touch sending it in
            const dir = side === 0 ? 1 : -1, ps = pendingShot;
            const goingIn = pred && pred.some((q) => -dir * q.p[1] > GOAL_Y + BR * 0.5 && Math.abs(q.p[0]) < 893 && q.p[2] < 643);
            if (goingIn) {
              let si = ps && ps.side !== side && simT - ps.t < 8 ? ps.i : -1;
              if (si < 0) for (let j = touches.length - 2; j >= 0; j--) if (touches[j].side !== side && simT - touches[j].t < 8) { si = touches[j].i; break; }
              if (si >= 0) { if (!(ps && ps.i === si)) st.sh[1 - side]++; st.sv[side]++; }
              if (ps && ps.side !== side && !ps.out) ps.out = 'saved';
              pendingShot = null;
            }
            const pr = phys.predict(150, 4);
            const isShot = pr.some((q) => dir * q.p[1] > GOAL_Y + BR * 0.5 && Math.abs(q.p[0]) < 893 && q.p[2] < 643);
            { // where attacking touches happen and what they turn into (TZ)
              const toGoal = Math.round(dir * (dir * GOAL_Y - A.ball.p[1])), zone = toGoal < 2500 ? 'z0-2500' : toGoal < 5000 ? 'z2500-5000' : toGoal < 7500 ? 'z5000-7500' : 'own';
              const k = zone + ':' + (bots[i].seq ? bots[i].seq.kind : bots[i].aer ? 'aer' : String(bots[i].dbg || '-').replace(/\+.*/, '')) + ':' + (roles && roles.get(bots[i]));
              const T = st.tz = st.tz || {}; const e = T[k] = T[k] || [0, 0]; e[0]++; if (isShot) e[1]++;
              const away = Math.round(len(A.ball.v) && dir * A.ball.v[1] / len(A.ball.v) * 100) / 100; // ball heading toward their goal (1) or back (-1)
              const Z = st.tzd = st.tzd || {}; const zz = Z[zone] = Z[zone] || { n: 0, shot: 0, fwd: 0, back: 0, side: 0 }; zz.n++; if (isShot) zz.shot++; else if (away > 0.5) zz.fwd++; else if (away < -0.3) zz.back++; else zz.side++;
              if (!isShot) { const wrong = dir * (c.p[1] - A.ball.p[1]) > 0; zz.wrong = (zz.wrong || 0) + (wrong ? 1 : 0); const ang = Math.abs(Math.atan2(A.ball.p[0] - c.p[0], dir * (A.ball.p[1] - c.p[1]))) * 57.3; zz.angBig = (zz.angBig || 0) + (!wrong && ang > 45 ? 1 : 0); zz.air = (zz.air || 0) + (c.onGround ? 0 : 1); }
            }
            if (isShot) {
              if (!(pendingShot && pendingShot.i === i)) st.sh[side]++;
              if (pendingShot && !pendingShot.out) pendingShot.out = 'retouched';
              pendingShot = { i, side, t: simT, d: Math.round(Math.hypot(A.ball.p[0], A.ball.p[1] - dir * GOAL_Y)), v: Math.round(len(A.ball.v)), z: Math.round(A.ball.p[2]), defs: A.cars.map((q, j) => [q, j]).filter(([q]) => q.team !== side).map(([q, j]) => ({ role: roles && roles.get(bots[j]), dGoal: Math.round(Math.hypot(q.p[0], q.p[1] - dir * GOAL_Y)), goalSide: dir * (q.p[1] - A.ball.p[1]) > 0, boost: Math.round(q.boost), dbg: bots[j].dbg, seq: bots[j].seq && bots[j].seq.kind })) }; SL.push(pendingShot);
            }
          }
        }
        if (c.demoed && !wasDemo[i]) st.dm[1 - side]++;
        wasDemo[i] = c.demoed;
      });
      if (process.env.SHOTLOG && pendingShot && pendingShot.d > 3000 && !pendingShot.out && tickN % 30 === 0) {
        const dd = pendingShot.side === 0 ? 1 : -1; (pendingShot.tr = pendingShot.tr || []).push(`${(simT - pendingShot.t).toFixed(2)}s ball ${A.ball.p.map(Math.round).join(',')} ` + A.cars.map((q, j) => [q, j]).filter(([q]) => q.team !== pendingShot.side).map(([q, j]) => `${roles && roles.get(bots[j])}/${bots[j].seq ? bots[j].seq.kind : bots[j].aer ? 'aer' : bots[j].dbg} @${q.p.map(Math.round).join(',')} toOwnGoal ${Math.round(Math.hypot(q.p[0], q.p[1] - dd * GOAL_Y))}`).join(' | '));
      }
      const scored = phys.goal();
      if (scored >= 0) {
        const side = scored;
        let si = -1; for (let j = touches.length - 1; j >= 0; j--) if (touches[j].side === side && simT - touches[j].t < 12) { si = j; break; }
        if (si > 0) for (let j = si - 1; j >= 0; j--) { if (touches[j].side !== side) break; if (touches[j].i !== touches[si].i && touches[si].t - touches[j].t < 5) { st.as[side]++; break; } }
        // why a goal has no assist: the teammate touch before the scorer's (if any), how long before, and whether an opponent touched in between
        if (si >= 0) {
          const A2 = st.asx = st.asx || { goals: 0, credited: 0, solo: 0, late: 0, broken: 0, brokenLate: 0, dts: [] };
          A2.goals++; let opp = false, mate = null;
          for (let j = si - 1; j >= 0 && touches[si].t - touches[j].t < 12; j--) { if (touches[j].side !== side) { opp = true; continue; } if (touches[j].i !== touches[si].i) { mate = touches[j]; break; } }
          if (!mate) A2.solo++;
          else { const dt = touches[si].t - mate.t; A2.dts.push(+dt.toFixed(2) * (opp ? -1 : 1));
            if (!opp && dt < 5) A2.credited++; else if (!opp) A2.late++; else if (dt < 5) A2.broken++; else A2.brokenLate++; }
        }
        if (pendingShot && pendingShot.side === side && !pendingShot.out) pendingShot.out = 'goal'; if (side === 0) st.ga++; else st.gb++; if (!(pendingShot && touches.length && pendingShot.i === touches[si >= 0 ? si : touches.length - 1].i)) st.sh[side]++; st.goalsAt.push(Math.round(simT)); (st.kmh = st.kmh || []).push(Math.round(len(A.ball.v) * 0.036)); { const T = si >= 0 ? touches[si] : null; if (process.env.SLOWLOG && T && simT - T.t > 2) { const D = A.cars.map((q, j) => [q, j]).filter(([q]) => q.team !== side).map(([q, j]) => `${roles && roles.get(bots[j])}/${bots[j].seq ? bots[j].seq.kind : bots[j].aer ? 'aer' : bots[j].dbg} d${Math.round(Math.hypot(q.p[0], q.p[1] - (side === 0 ? 1 : -1) * GOAL_Y))}${q.demoed ? ' DEMO' : ''}`); console.error(`slow goal ${(simT - T.t).toFixed(1)}s ${Math.round(len(A.ball.v) * 0.036)}kmh | at touch: ${T.defs.map((x) => `${x.r}/${x.seq || x.dbg} d${x.d}${x.dm ? ' DEMO' : ''}`).join(', ')} | at goal: ${D.join(', ')}`); }
        (st.gt = st.gt || []).push(T ? { kmhTouch: Math.round(T.v * 0.036), dt: +(simT - T.t).toFixed(2), carV: Math.round(T.carV), flip: T.flip, air: T.air, z: Math.round(T.z) } : null); }
        if (simT > 300) { st.ot = true; st.otTime = Math.round(simT - 300); }
        pendingShot = null; touches = []; phys.kickoff(tickN); kickoff = true; roles = null; predRaw = null;
        lastHit = phys.read().cars.map((c) => c.hitTick);
      }
      if (simT >= 300 && st.ga === st.gb) st.ot = true;
    }
    if (process.env.SHOTLOG) st.shots = SL;
    console.log(JSON.stringify(Object.assign({ NP, RA, RB }, st)));
  }
});
