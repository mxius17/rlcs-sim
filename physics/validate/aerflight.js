// one car, match-like high balls: every aerial it decides on, planned vs flown. usage: node aerflight.js N [trace index]
global.window = globalThis; globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
['arena', 'rlphys', 'rlu', 'bots'].forEach((f) => require('../../js/phys/' + f + '.js'));
const { Bot } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
let rs = 99 + (+process.env.SEED || 0) * 7919; const rnd = Math.random = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const N = +process.argv[2] || 100, TR = process.argv[3] == null ? -1 : +process.argv[3], len = (a) => Math.hypot(...a), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
RLPhys.load().then((phys) => {
  let went = 0, hit = 0; const soft = { n: 0, hit: 0 }, str = { n: 0, hit: 0 }, miss = [];
  phys.newMatch(1, 0, 1);
  for (let i = 0; i < N; i++) {
    const by = -3500 + rnd() * 6500, bx = (rnd() * 2 - 1) * 2500, a = rnd() * 6.28, sp = rnd() * 1400, off = (rnd() - 0.5) * 1.4, d = 700 + rnd() * 2200;
    phys.setBall([bx, by, 200 + rnd() * 700], [Math.cos(a) * sp, Math.sin(a) * sp, 200 + rnd() * 1000]);
    const h = off * 0.5, cp = [bx - Math.sin(off) * d, by - Math.cos(off) * d, 17]; cp[0] = Math.max(-3800, Math.min(3800, cp[0])); cp[1] = Math.max(-4900, cp[1]);
    const v = 700 + rnd() * 1300; phys.setCar(0, { p: cp, f: [Math.sin(h), Math.cos(h), 0], r: [-Math.cos(h), Math.sin(h), 0], u: [0, 0, 1], v: [Math.sin(h) * v, Math.cos(h) * v, 0], boost: 30 + rnd() * 70 });
    const b = new Bot(0, 0, 90); const h0 = phys.read().cars[0].hitTick; let st = null, done = false, raw = null, at = 0, minD = 1e9, log = [];
    for (let t = 0; t < 120 * 5 && !done; t++) {
      const S = phys.read(); if (t % 12 === 0) { raw = phys.predict(160, 3); at = t; } const age = (t - at) / 120, pred = age ? raw.filter((q) => q.t > age + 1e-4).map((q) => ({ p: q.p, v: q.v, t: q.t - age })) : raw, o = b.think(S, pred, 'attack', 1 / 120), c = S.cars[0];
      if (b.aer && !st) { st = { t, T: b.aer.arrive - S.tick / 120, soft: null, boost: c.boost }; went++; }
      if (st) { const D = len(sub(S.ball.p, c.p)); minD = Math.min(minD, D); if (b.aer && st.soft == null) st.soft = !!b.aer.dribble;
        if (i === TR && t % 10 === 0) console.log((t / 120).toFixed(2), b.aer ? 'aer T' + (b.aer.tRem || 0).toFixed(2) + ' need ' + ((b.aer.needN || 0) | 0) : b.carry ? 'carry' : b.seq ? b.seq.kind : b.dbg, 'car', c.p.map(Math.round).join(), 'v', c.v.map(Math.round).join(), 'f', c.f.map((x) => x.toFixed(2)).join(), 'ball', S.ball.p.map(Math.round).join(), 'D', D | 0, 'b', c.boost | 0, 'B' + (o.boost ? 1 : 0), 'hp', b.aer && b.aer.hp ? b.aer.hp.map(Math.round).join() : ''); }
      phys.control(0, o); RLBots.airAssist(phys, [b], S, 1 / 120); phys.step(1); const c2 = phys.read().cars[0];
      if (st && c2.hitTick !== h0) { hit++; (st.soft ? soft : str).hit++; done = true; }
      if (st && !b.aer && !b.carry && c2.onGround && t - st.t > 40) done = true;
      if (!st && c2.hitTick !== h0) done = true;
    }
    if (st) { (st.soft ? soft : str).n++; if (phys.read().cars[0].hitTick === h0) miss.push(`#${i} T${st.T.toFixed(1)} b${st.boost | 0} min${minD | 0}${st.soft ? ' soft' : ''}`); }
  }
  console.log(`went ${went}/${N} hit ${hit} (${Math.round(100 * hit / went)}%) | dribble starts ${soft.hit}/${soft.n} | strikes ${str.hit}/${str.n}`); if (process.env.LIST) console.log(miss.join('\n'));
});
