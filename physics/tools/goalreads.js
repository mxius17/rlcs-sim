/**
 * Goals off the walls: the ball comes off the player's own backboard (a psycho), a side wall, a corner or the ceiling, he takes off and meets it in the air.
 * Found by trying, like physics/tools/goalbank.js, and written in the same format.
 *   node physics/tools/goalreads.js <seconds> <seed> <out.jsonl>
 * 1. A take-off is flown once without a ball: where is he after so many ticks? (The same everywhere on the pitch, whichever way he looks.)
 * 2. A ball is sent against a surface and its flight read ahead. He starts where that take-off leads to the ball.
 * 3. Many tries from there: a little earlier or later, to the side, the flip another way. The one that came closest is changed a little and played again.
 */
const fs = require('fs'), R0 = require('path').join(__dirname, '../../js/'); globalThis.window = globalThis; globalThis.performance = globalThis.performance || require('perf_hooks').performance;
let rs = (+process.argv[3] || 1) * 7919 + 1; Math.random = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
['stats', 'engine', 'pitch'].forEach((f) => require(R0 + f + '.js')); globalThis.RocketSimWasm = require(R0 + 'phys/rsweb.js'); ['arena', 'rlphys', 'rlu', 'bots', 'physpitch'].forEach((f) => require(R0 + 'phys/' + f + '.js'));
const secs = +process.argv[2], out = process.argv[4], rnd = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)], st = {}, inc = (k) => { st[k] = (st[k] || 0) + 1; }, seen = {}, had = {};
const mk = (id) => ({ id, name: id, players: [0, 1, 2].map((i) => ({ name: id + i, rating: 90 })) }), A = mk('A'), B = mk('B'), N = 540;
const KINDS = ['psycho', 'wallread', 'cornerread', 'ceilread'], LOOKS = ['', '', 'tornadoaerial', 'invaerial', 'knifeaerial', 'switchaerial'];
/** What there has been less of comes up more. */
const rare = (l) => { const w = l.map((x) => 1 / (1 + (had[x] || 0))); let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < l.length; i++) if ((r -= w[i]) <= 0) return l[i]; return l[0]; };
(async () => {
  RLPhysPitch.noMind = true; const P = new RLPhysPitch(null, A, B); while (!P.ready) await new Promise((r) => setTimeout(r, 5)); P.quiet = true; P.reelMax = 330; const phys = P.phys, t0 = Date.now(), none = () => ({ throttle: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, handbrake: false });
  /** The flight: along the ground, the jump, nose up at that angle, with the boost; the body turned as the look says. h: which way. */
  const pilot = (b, i, f, h, look, flip) => { let k = -1; const e = [Math.cos(h), Math.sin(h), 0], s = [-e[1], e[0], 0]; return (S) => {
    const c = S.cars[i], o = none(); k++; o.throttle = 1; if (k < f.run) { o.boost = c.v[0] * e[0] + c.v[1] * e[1] < f.v - 300; if (c.v[0] * e[0] + c.v[1] * e[1] > f.v) o.throttle = 0.02; return o; } o.jump = k < f.run + f.hold; const a = k - f.run; if (a < 3) return o;
    if (flip && k >= flip.at && k < flip.at + 6) { o.jump = k < flip.at + 5 && k > flip.at; const F = [c.f[0], c.f[1]], l = Math.hypot(...F) || 1, W = [Math.cos(flip.g), Math.sin(flip.g)]; o.pitch = -(W[0] * F[0] + W[1] * F[1]) / l; o.yaw = (-W[0] * F[1] + W[1] * F[0]) / l; if (k === flip.at) { o.jump = false; o.pitch = o.yaw = 0; } return o; } if (flip && k >= flip.at + 6) return o;
    const D = [e[0] * Math.cos(f.up), e[1] * Math.cos(f.up), Math.sin(f.up)], U0 = [-e[0] * Math.sin(f.up), -e[1] * Math.sin(f.up), Math.cos(f.up)], q = look === 'tornadoaerial' ? Math.max(0, a - 12) * 0.045 * f.turn : look === 'invaerial' ? Math.PI : look === 'knifeaerial' ? f.turn * Math.PI / 2 : look === 'switchaerial' ? (Math.floor(Math.max(0, a - 8) / 42) % 2 ? -1 : 1) * f.turn * 1.9 : 0, U = U0.map((x, y) => x * Math.cos(q) + s[y] * Math.sin(q));
    b.S = S; b.aim(c, D, U, o); o.jump = k < f.run + f.hold; o.boost = c.f[0] * D[0] + c.f[1] * D[1] + c.f[2] * D[2] > 0.8; return o; }; };
  P.game = RLPhysPitch.newGameRecord(A, B); P.oneDay(); let i = P.resetAttack('A'), b = P.bots[i]; const flights = [];
  const flightOf = () => { // where a take-off leads, seen from its start: [forward, left, up] and the speeds, tick by tick
    if (flights.length > 25 && Math.random() < 0.9) return pick(flights); const f = { run: Math.round(rnd(170, 340)), v: rnd(350, 1500), hold: Math.round(rnd(12, 26)), up: rnd(0.55, 1.35), turn: pick([1, -1]), path: [] }, look = '';
    P.back(K0, i); phys.setCar(i, { p: [0, -3500, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, f.v, 0], w: [0, 0, 0], boost: 100 }); phys.setBall([3500, -4500, 93], [0, 0, 0], [0, 0, 0]); P.bots.forEach((x, j) => { x.think = none; if (j !== i) { const c = K0.S.cars[j]; phys.setCar(j, Object.assign({}, c, { v: [0, 0, 0] })); } }); b.think = pilot(b, i, f, Math.PI / 2, look, null);
    for (let k = 0; k < N; k++) { P.simT += 1 / 120; P.tick(); const c = (P.nextS || phys.read()).cars[i]; f.path.push([c.p[1] + 3500, -c.p[0], c.p[2], c.v[1], -c.v[0], c.v[2]]); } flights.push(f); return f; };
  let K0 = P.keep(phys.read(), b), age = 0;
  const throwOf = (kind) => { const sx = pick([1, -1]); return kind === 'psycho' ? [[rnd(-1500, 1500), rnd(-3500, -500), rnd(200, 1300)], [rnd(-400, 400), -rnd(1500, 3300), rnd(200, 950)]] : kind === 'wallread' ? [[sx * rnd(0, 2800), rnd(-1500, 2600), rnd(150, 900)], [sx * rnd(1400, 3200), rnd(-300, 1500), rnd(300, 1100)]] : kind === 'cornerread' ? [[sx * rnd(500, 3000), rnd(-500, 2600), rnd(150, 1000)], [sx * rnd(900, 2300), rnd(1300, 2900), rnd(200, 1000)]] : [[rnd(-2500, 2500), rnd(-1500, 2200), rnd(200, 900)], [rnd(-900, 900), rnd(-300, 1200), rnd(1500, 2400)]]; };
  const bounceOf = (kind, a, q) => (kind === 'psycho' ? a.p[1] < -4900 && a.v[1] < 0 && q.v[1] > 0 && a.p[2] > 660 : kind === 'wallread' ? Math.abs(a.p[0]) > 3900 && a.v[0] * q.v[0] < 0 && Math.abs(a.p[1]) < 3800 : kind === 'ceilread' ? a.p[2] > 1900 && a.v[2] > 0 && q.v[2] < 0 : Math.abs(a.p[0]) + Math.abs(a.p[1]) > 7850 && Math.abs(a.p[0]) > 2700 && Math.abs(a.p[1]) > 3900 && Math.hypot(a.v[0] - q.v[0], a.v[1] - q.v[1]) > 500);
  const save = (h, kind) => { const e = h.event, c = e.facts.mech.slice().sort().join('+'); e.facts.mech.forEach((k) => { had[k] = (had[k] || 0) + 1; }); inc('goals ' + kind); if ((seen[c] = (seen[c] || 0) + 1) > 6) return; fs.appendFileSync(out, JSON.stringify({ i, o: 1, mech: e.facts.mech, style: e.style, sp: e.speed, foes: e.facts.foes, reset: e.facts.reset || 0, at: e.facts.at, frames: h.reel.frames, pads: h.reel.pads }) + '\n'); };
  while (Date.now() - t0 < secs * 1000) {
    if (age++ > 40) { age = 0; P.bots.forEach((x) => { delete x.think; }); P.oneDay(); P.game = RLPhysPitch.newGameRecord(A, B); P.simT = 100; P.reels = []; i = P.resetAttack('A'); b = P.bots[i]; P.mlog = []; b.mechQ = []; P.touches = []; P.skims = []; P.flight = {}; K0 = P.keep(phys.read(), b); K0.n = K0.n.map(() => 0); K0.flight = { y0: null }; }
    const foe = P.cars.findIndex((x) => x.side === 'B'), kind = rare(KINDS), look = rare(LOOKS); let set = null, f = flightOf();
    for (let u = 0; u < (kind === 'psycho' ? 300 : 80) && !set; u++) {
      const [p, v0] = throwOf(kind), sl = rnd(0.55, 1), v = [v0[0] * sl, v0[1] * sl, v0[2]]; phys.setBall(p, v, [0, 0, 0]); const W = phys.predict(330, 2); let tb = -1; for (let k = 1; k < W.length; k++) if (bounceOf(kind, W[k - 1], W[k])) { tb = k; break; } if (tb < 0) continue;
      for (let y9 = 0; y9 < 60 && !set; y9++) { f = flights.length > 25 ? pick(flights) : f; // (one ball, many ways to get to it)
      const th = tb + Math.round(rnd(12, kind === 'psycho' ? 130 : 85)); if (th >= W.length) continue; let floor = false; for (let k = tb; k <= th; k++) if (W[k].p[2] < 100) floor = true; const x = W[th]; if (floor || x.p[2] < 420 || x.p[2] > 1750 || x.p[1] > 3700 || (kind === 'psycho' && x.p[1] < -4700)) continue;
      const zc = x.p[2] - rnd(-10, 70), k = f.path.findIndex((q, y) => y > f.run + 20 && q[2] >= zc); if (k < 0) continue; const s0 = th * 2 - k; if (s0 < 2 || tb * 2 < s0 + 6 || k < 270) continue; /* (a run-up to look at) */ const S0 = W[Math.floor(s0 / 2) - 1] || { p, v };
      const h = Math.atan2(5120 - x.p[1], rnd(-500, 500) - x.p[0]) + rnd(-0.35, 0.35), e = [Math.cos(h), Math.sin(h)], q = f.path[k], sp = [x.p[0] - e[0] * (q[0] + 95) + e[1] * q[1], x.p[1] - e[1] * (q[0] + 95) - e[0] * q[1]]; if (Math.abs(sp[0]) > 3700 || Math.abs(sp[1]) > 4900 || Math.abs(sp[0]) + Math.abs(sp[1]) > 7600) continue;
      set = { ball: S0, sp, h, e, k }; }
    }
    if (!set) { inc('no way ' + kind); continue; } inc('set ' + kind); let best = null, bad = 0, cnt = 0; const got = {};
    for (let t = 0; t < 110 && cnt < 4 && bad < 40; t++) {
      const again = best && t > 10 && Math.random() < 0.8, small = best && best.v < 1500 ? 0.4 : 1, j = again ? best.j.map((x, y) => x + rnd(-1, 1) * [35, 35, 6, 0.4, 6][y] * small) : [rnd(-60, 60), rnd(-60, 60), rnd(-10, 10), (Math.random() < 0.7 ? rnd(-0.6, 0.6) : rnd(-3.1, 3.1)), rnd(3, 34)], flip = (again ? best.flip : Math.random() < 0.8) ? { at: Math.round(set.k + j[2] - j[4]), g: Math.atan2(5120 - set.ball.p[1], -set.ball.p[0]) + j[3] } : null; let val = 1e5, hit = 0, back = 1;
      P.bots.forEach((x) => { delete x.think; }); P.back(K0, i); P.bots.forEach((x, y) => { x.carry = null; if (y !== i) x.think = none; }); P.touches = []; P.mlog = []; P.skims = []; P.rst = []; P.bounces = []; P.flight = {}; P.readAt = null; b.gotReset = b.airResets = 0; b.mechQ = []; P.reelBuf = []; P.lastTouch = null;
      const e = set.e, off = j[2] * 0; phys.setCar(i, { p: [set.sp[0] + e[0] * j[0] - e[1] * j[1], set.sp[1] + e[1] * j[0] + e[0] * j[1], 17], f: [e[0], e[1], 0], r: [-e[1], e[0], 0], u: [0, 0, 1], v: [e[0] * f.v, e[1] * f.v, 0], w: [0, 0, 0], boost: 100 }); phys.setBall(set.ball.p, set.ball.v, [0, 0, 0]); P.sync(); if (kind === 'psycho') P.touches.push({ i: foe, side: 'B', t: P.simT - 0.02, z: 100, ground: true, wall: false, bx: set.ball.p[0], by: set.ball.p[1], bz: set.ball.p[2], uz: 1, face: -1, vz: 0, tick: phys.read().tick, foes: 0 }); /* (a shot of the others that missed) */ P.lastHit = phys.read().cars.map((q) => q.hitTick);
      const ts = phys.read().tick, t1 = P.simT; b.think = pilot(b, i, f, set.h, look, flip);
      for (let k = 0; k < 1050; k++) {
        P.simT += 1 / 120; const over = P.tick(), goal = P.game.events.find((x) => x.type === 'goal'); if (over || goal) { const h = (P.reels || []).find((x) => x.event.side === 'A' && x.event.facts.foes && x.event.facts.mech.some((m) => m === 'psycho' || (/read$/.test(m) && x.event.speed >= 95))); if (goal) inc(h ? 'in' : 'in, but not that'); if (h) { val = 0; const c = h.event.facts.mech.join('+'); if (!got[c]) { got[c] = 1; cnt++; save(h, kind); } } break; }
        if (flip && k === flip.at) { const c = (P.nextS || phys.read()).cars[i], l = Math.hypot(c.f[0], c.f[1]) || 1; back = (Math.cos(flip.g) * c.f[0] + Math.sin(flip.g) * c.f[1]) / l; }
        const S = P.nextS || phys.read(), c = S.cars[i], x = S.ball, T = P.touches[P.touches.length - 1]; if (T && T.side !== 'A' && T.t > t1) break;
        if (!hit) { val = Math.min(val, 2e4 + Math.hypot(x.p[0] - c.p[0], x.p[1] - c.p[1], x.p[2] - c.p[2]) * 10); if (k === set.k - 110) P.bots.forEach((y, z) => { if (z !== i) delete y.think; }); /* (the defenders see it coming) */ if (c.hitTick > ts + 2) { hit = k; if (look) b.did(look); if (flip && k > flip.at + 1 && c.hasFlipped) { if (k < flip.at + 60 && back < -0.6) b.did('airmusty'); } } else if (k > set.k + 40) break; }
        else if (k === hit + 5) { let v = 1e4; for (const y of phys.predict(330, 2)) { if (y.p[1] > 5100) { v = Math.max(0, Math.abs(y.p[0]) - 800) + Math.max(0, y.p[2] - 550); break; } v = Math.min(v, 3000 + 5100 - y.p[1]); } val = v; if (v > 60) break; }
        else if (hit && k === hit + 40) delete b.think;
      }
      if (!best || val < best.v) { best = { v: val, j, flip: !!flip }; bad = 0; } else bad++;
    }
    P.bots.forEach((x) => { delete x.think; }); inc('best ' + (best.v < 100 ? 'on target' : best.v < 3000 ? 'near' : best.v < 2e4 ? 'touched' : 'missed'));
  }
  console.log(JSON.stringify(st));
})();
