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
      bots.forEach((b) => phys.control(b.i, b.think(S, pred, roles.get(b), TICK)));
      phys.step(1); simT += TICK;
      const A = phys.read();
      A.cars.forEach((c, i) => {
        const side = c.team;
        if (c.hitTick >= 0 && c.hitTick !== lastHit[i]) {
          const fresh = c.hitTick - lastHit[i] > 12; lastHit[i] = c.hitTick;
          if (fresh) {
            kickoff = false; touches.push({ i, side, t: simT }); if (touches.length > 40) touches.shift();
            const ps = pendingShot;
            if (ps && ps.side !== side && simT - ps.t < 3.5) { st.sh[ps.side]++; st.sv[side]++; pendingShot = null; }
            else if (ps && ps.side === side) pendingShot = null;
            const dir = side === 0 ? 1 : -1, pr = phys.predict(80, 4);
            if (pr.some((q) => dir * q.p[1] > GOAL_Y + BR * 0.5 && Math.abs(q.p[0]) < 893 && q.p[2] < 643)) pendingShot = { i, side, t: simT };
          }
        }
        if (c.demoed && !wasDemo[i]) st.dm[1 - side]++;
        wasDemo[i] = c.demoed;
      });
      const scored = phys.goal();
      if (scored >= 0) {
        const side = scored;
        let si = -1; for (let j = touches.length - 1; j >= 0; j--) if (touches[j].side === side && simT - touches[j].t < 12) { si = j; break; }
        if (si > 0) for (let j = si - 1; j >= 0; j--) { if (touches[j].side !== side) break; if (touches[j].i !== touches[si].i && touches[si].t - touches[j].t < 5) { st.as[side]++; break; } }
        if (side === 0) st.ga++; else st.gb++; st.sh[side]++; st.goalsAt.push(Math.round(simT));
        if (simT > 300) { st.ot = true; st.otTime = Math.round(simT - 300); }
        pendingShot = null; touches = []; phys.kickoff(tickN); kickoff = true; roles = null; predRaw = null;
        lastHit = phys.read().cars.map((c) => c.hitTick);
      }
      if (simT >= 300 && st.ga === st.gb) st.ot = true;
    }
    console.log(JSON.stringify(Object.assign({ NP, RA, RB }, st)));
  }
});
