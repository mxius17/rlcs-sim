// shooting bench: ball in the attacking half, car behind it somewhere. After the bot's first touch the car lets go and the
// ball flies on for 3 s with nobody in goal: did that touch score? usage: node shoot.js [n] (SEED, P_JSON, LIST, TRACE env)
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
let seed = +(process.env.SEED || 5); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const N = +(process.argv[2] || 40), TRACE = +(process.env.TRACE ?? -1);
RLPhys.load().then((phys) => {
  let touched = 0, goals = 0; const VF = [], VN = []; const MISS = {}, ERR = { flip: [], noflip: [] }, VZ = []; const V = [], T = [], byZone = {};
  for (let i = 0; i < N; i++) {
    phys.newMatch(1, 0, 1);
    const bp = [(rnd() * 2 - 1) * 3000, 800 + rnd() * 3400, 93], bang = rnd() * 6.28, bs = rnd() * 500;
    const d = 700 + rnd() * 1800, a = -Math.PI / 2 + (rnd() * 2 - 1) * 1.7, cp = [bp[0] + Math.cos(a) * d, bp[1] + Math.sin(a) * d, 17];
    cp[0] = Math.max(-3800, Math.min(3800, cp[0])); cp[1] = Math.max(-4800, Math.min(4800, cp[1]));
    const h = Math.atan2(bp[1] - cp[1], bp[0] - cp[0]) + (rnd() * 2 - 1) * 1.2, f = [Math.cos(h), Math.sin(h), 0], cs = rnd() * 1500;
    phys.setCar(0, { p: cp, f, r: [-f[1], f[0], 0], u: [0, 0, 1], v: [f[0] * cs, f[1] * cs, 0], boost: 50 });
    phys.setBall(bp, [Math.cos(bang) * bs, Math.sin(bang) * bs, -1]);
    if (process.env.CROSS) {
      // a centre: the ball comes across the front of the goal from a corner, the car meets it from the top of the box
      // (CROSS=2: some of them lofted)
      const sx = rnd() < 0.5 ? -1 : 1, cb = [sx * (2000 + rnd() * 1500), 3600 + rnd() * 1100, 93];
      const aimP = [-sx * rnd() * 800, 2900 + rnd() * 1300], dv = [aimP[0] - cb[0], aimP[1] - cb[1]], dl = Math.hypot(dv[0], dv[1]), spd = 900 + rnd() * 800;
      bp[0] = cb[0]; bp[1] = cb[1];
      const lob = +process.env.CROSS > 1 ? rnd() * 700 : 0;
      phys.setBall(cb, [dv[0] / dl * spd, dv[1] / dl * spd, lob]);
      const cc = [-sx * rnd() * 1800, 1200 + rnd() * 1600, 17], hh = Math.PI / 2 + (rnd() * 2 - 1) * 0.6, ff = [Math.cos(hh), Math.sin(hh), 0], vs = rnd() * 1400;
      phys.setCar(0, { p: cc, f: ff, r: [-ff[1], ff[0], 0], u: [0, 0, 1], v: [ff[0] * vs, ff[1] * vs, 0], boost: 50 });
    }
    const zone = (Math.abs(bp[0]) > 1800 ? 'wide' : 'central') + (bp[1] > 3000 ? '-close' : '-far');
    const z = byZone[zone] || (byZone[zone] = [0, 0, 0]); z[0]++;
    const b = new Bot(0, 0, 92), h0 = phys.read().cars[0].hitTick; let hit = false, scored = false;
    for (let t = 0; t < 120 * 4; t++) {
      const S = phys.read(), pred = phys.predict(140, 3), o = b.think(S, pred, 'attack', 1 / 120);
      if (i === TRACE && t % 12 === 0) { const c = S.cars[0]; console.log((t / 120).toFixed(2), b.seq ? b.seq.kind : b.dbg, 'car', c.p.map(Math.round).join(','), 'spd', Math.round(Math.hypot(...c.v)), 'ball', S.ball.p.map(Math.round).join(','), 'shot', b.dbgShot && b.dbgShot.map((x) => x.toFixed(2)).join(','), 'ctl t', o.throttle.toFixed(2), 's', o.steer.toFixed(2), 'b', o.boost); }
      phys.control(0, o); phys.step(1);
      if (phys.read().cars[0].hitTick !== h0) { hit = true; T.push(t / 120); break; }
    }
    if (hit) {
      touched++; z[1]++; phys.control(0, {});
      const flipping = phys.read().cars[0].isFlipping, aim = b.dbgShot;
      const cv0 = Math.hypot(...phys.read().cars[0].v); for (let k = 0; k < 6; k++) phys.step(1); const bv = phys.read().ball.v; V.push(Math.hypot(...bv)); VZ.push(bv[2]); (flipping ? VF : VN).push([Math.hypot(...bv), cv0]);
      if (aim) { const e = Math.atan2(aim[0] * bv[1] - aim[1] * bv[0], aim[0] * bv[0] + aim[1] * bv[1]) * 57.3; ERR[flipping ? 'flip' : 'noflip'].push(e); }
      let kind = 'short / never reached the line', ex = 0;
      for (let k = 0; k < 360; k++) { phys.step(1); if (phys.goal() >= 0) { scored = true; break; } const B = phys.read().ball; if (B.p[1] > 4900 && kind.startsWith('short')) { ex = B.p[0]; kind = Math.abs(B.p[0]) > 880 ? 'wide' : B.p[2] > 600 ? 'over' : 'saved by post/bar?'; } }
      if (!scored) { MISS[kind] = (MISS[kind] || 0) + 1; if (process.env.LIST) { const B = phys.read().ball; console.log('   miss', kind, Math.round(ex), 'ball now', B.p.map(Math.round).join(','), 'v', B.v.map(Math.round).join(','), 'aim', aim && aim.map((x) => x.toFixed(2)).join(','), 'flip', flipping, 'vAfter', bv.map(Math.round).join(',')); } }
      if (scored) { goals++; z[2]++; }
    }
    if (process.env.LIST) console.log('case', i, zone, hit ? (scored ? 'GOAL' : 'no goal') : 'no touch');
  }
  const pc = (a, q) => { a = a.slice().sort((x, y) => x - y); return Math.round(a[Math.floor(q * (a.length - 1))] * 100) / 100; };
  console.log(`touched ${touched}/${N} | scored with the first touch ${goals}/${N} (${(goals / Math.max(1, touched) * 100).toFixed(0)}% of touches) | time to touch 50% ${pc(T, 0.5)} | ball speed 50% ${Math.round(pc(V, 0.5))} | by zone [n, touched, goals] ${JSON.stringify(byZone)} | misses ${JSON.stringify(MISS)}`);
  for (const k of ['flip', 'noflip']) { const a = ERR[k].map(Math.abs); console.log(`  aim error (deg) ${k}: n ${a.length} |err| 50/75/90 ${[0.5, 0.75, 0.9].map((q) => Math.round(pc(a, q)))} mean signed ${Math.round(ERR[k].reduce((x, y) => x + y, 0) / Math.max(1, a.length))}`); }
  for (const [k, a] of [['flip', VF], ['no flip', VN]]) { const r = a.map(([b, c]) => b / Math.max(1, c)); console.log(`  ${k}: n ${a.length} ball speed 50% ${Math.round(pc(a.map((x) => x[0]), 0.5))} car speed 50% ${Math.round(pc(a.map((x) => x[1]), 0.5))} ratio 50% ${pc(r, 0.5)}`); }
  console.log('  ball vz after 25/50/75', [0.25, 0.5, 0.75].map((q) => Math.round(pc(VZ, q))));
});
