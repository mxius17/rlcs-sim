/*
 * Makes the recordings for the goal library (js/phys/physpitch.js, GoalBank): goals that take a long search. Every one is played in the physics engine by the
 * bots, against a keeper and a defender who try to stop it. The search goes in stages - the way of carrying the ball, the first reset, the second, the finish -
 * and goes on from the state after a stage that worked. A state is only taken while the flip is unused (or just won back), so nothing is given for free.
 *   node physics/tools/goalbank.js <seconds> <seed> <out.jsonl> [mode]     mode: mix | full | ceil | wall | pop | match
 */
const R0 = require('path').join(__dirname, '../../js/'), fs = require('fs'); globalThis.window = globalThis;
let rs = (+process.argv[3] || 1) * 7919 + 1; Math.random = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
['stats', 'engine', 'pitch'].forEach((f) => require(R0 + f + '.js')); globalThis.RocketSimWasm = require(R0 + 'phys/rsweb.js'); ['arena', 'rlphys', 'rlu', 'bots', 'physpitch'].forEach((f) => require(R0 + 'phys/' + f + '.js'));
const secs = +process.argv[2], out = process.argv[4], MODE = process.argv[5] || 'mix', Q = RLBots.P, was = Object.assign({}, Q), rnd = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)];
const N = 3, mk = (id) => ({ id, name: id, players: [0, 1, 2].map((i) => ({ name: id + i, rating: 90 })) }), A = mk('A'), B = mk('B');
const CARRY = ['snapcarry', 'knifecarry', 'invcarry', 'switchcarry', 'pendcarry', 'slowcarry', 'helicarry', 'tornado'], RST = ['plain', 'arsenalreset', 'overreset', 'barrelreset', 'twistreset', 'stallreset', 'heli', 'evample'], CH = ['maktuf', 'murie', 'shay', 'stallreset', 'cabbage', 'jakze', 'rapid', 'tko'];
const FIN = ['back', 'back', 'side', 'front', 'show:twister', 'show:helix', 'show:loop', 'show:carousel', 'show:hesi', 'tap', 'tap', 'tap', 'tr:airstall', 'tr:mustypop', 'own'], FORCE = ['forceAtt', 'forceRs', 'forceCh', 'forceTr', 'forceShow'];
/** How good a position is this to go on from? A high ball that is not falling, at a speed that can be followed, close, and in front of the goal. */
const worth = (S, i, kind) => { const c = S.cars[i], b = S.ball, d = Math.hypot(b.p[0] - c.p[0], b.p[1] - c.p[1], b.p[2] - c.p[2]), w = Math.hypot(b.v[0] - c.v[0], b.v[1] - c.v[1], b.v[2] - c.v[2]), left = 5120 - b.p[1], air = (b.v[2] + Math.sqrt(b.v[2] * b.v[2] + 1300 * Math.max(0, b.p[2] - 100))) / 650; return Math.min(air, 2.2) * 1.6 - 2.2 - Math.max(0, b.v[1] - 1750) / 250 - Math.max(0, 900 - b.v[1]) / 300 - Math.max(0, d - 220) / 150 - Math.max(0, w - 220) / 200 - Math.max(0, Math.abs(b.p[0] + b.v[0] * 1.2) - 900) / 900 + (kind === 'reset' ? -Math.max(0, 1500 - left) / 500 - Math.max(0, left - 5200) / 800 : c.boost / 100); };
const pool = [], st = {}, inc = (k) => { st[k] = (st[k] || 0) + 1; };
(async () => {
  RLPhysPitch.noMind = true; const P = new RLPhysPitch(null, A, B); while (!P.ready) await new Promise((r) => setTimeout(r, 5)); P.quiet = true; P.reelMax = 330; const phys = P.phys, t0 = Date.now(), seen = {};
  const save = (h) => { const e = h.event, c = e.facts.mech.slice().sort().join('+'); inc('goals'); if ((seen[c] = (seen[c] || 0) + 1) > 4) return; fs.appendFileSync(out, JSON.stringify({ mech: e.facts.mech, style: e.style, sp: e.speed, foes: e.facts.foes, reset: e.facts.reset || 0, at: e.facts.at, frames: h.reel.frames, pads: h.reel.pads }) + '\n'); };
  if (MODE === 'match') { Object.assign(Q, { aerInv: 0.6, crNew: 0.8, wallUp: 1 }); while (Date.now() - t0 < secs * 1000) { const g = RLPhysPitch.newGameRecord(A, B); P.reels = []; P.reelMax = 330; P.kickoff(); P.playOut(g, 0); P.reels.filter((x) => x.event.facts.foes && x.event.side === 'A' && x.reel.frames.length > 50 && (((/^(kuxir|groundpinch|ceilpinch)$/.test(x.event.style) || x.event.facts.mech.some((k) => /pinch|kuxir/.test(k))) && x.event.speed > 125) || x.event.style === 'psycho' || x.event.facts.mech.some((k) => /skim|psycho|fullfield/.test(k)) || (x.event.style === 'aerialredirect' && x.event.speed > 100) || (x.event.facts.reset && x.event.facts.mech.length > 1))).forEach(save); inc('matches'); } console.log(MODE, JSON.stringify(st)); return; }
  const cook = (v, more) => { Object.assign(Q, was, { shPlan: 0, shSwap: 99, shK: 0, capLast: 1058 }); FORCE.forEach((k) => { Q[k] = undefined; }); P.recipe(v, Q); Object.assign(Q, more || {}); };
  while (Date.now() - t0 < secs * 1000) {
    const from0 = MODE === 'mix' || MODE === 'tap' ? pick(['wall', 'wall', 'air', 'air', 'air', 'pop', 'ceil']) : MODE === 'full' ? pick(['wall', 'air', 'air']) : MODE, old = pool.length > 2 && Math.random() < 0.65 ? pick(pool.slice(-12)) : null, from = old ? old.from : from0, plan = { from, att: Math.random() < 0.55 ? pick(CARRY) : '', rs: pick(RST) }, want = pick([1, 1, 2, 2, 3]);
    P.free = false; P.seen = null; P.hunt = null; cook(plan); P.oneDay(); P.game = RLPhysPitch.newGameRecord(A, B); P.simT = 100; P.reels = []; let i = P.resetAttack('A'); while (old && i !== old.i) i = P.resetAttack('A'); const b = P.bots[i]; /* (old: a good run-up is used several times) */
    // real openings: with the ball on the roof, along the floor to the side wall and up it, or up the wall to the ceiling. y0: how far back
    const far = MODE === 'full', y0 = far ? rnd(-4500, -3700) : from === 'pop' ? rnd(-3600, -2000) : from === 'wall' ? rnd(-700, 1500) : rnd(-3300, -1200), sx = pick([1, -1]); let lead = null; b.wallAirT = b.ceilT = null; P.mlog = []; b.mechQ = []; b.wall = b.carry = b.aer = b.seq = null;
    const place = (o) => old || phys.setCar(i, Object.assign({ w: [0, 0, 0], boost: 100 }, o));
    if (old) { /* nothing to set up */ } else if (from === 'pop') {
      const x = rnd(-1500, 1500), h = Math.atan2(-x * 0.6, 5120 - y0), e = [Math.sin(h), Math.cos(h), 0], v = rnd(1000, 1400), n = Math.round(rnd(45, 110)); place({ p: [x, y0, 17], f: e, r: [-e[1], e[0], 0], u: [0, 0, 1], v: [e[0] * v, e[1] * v, 0] }); phys.setBall([x + e[0] * rnd(8, 30), y0 + e[1] * rnd(8, 30), 137], [e[0] * v, e[1] * v, 0], [0, 0, 0]);
      lead = { n, think: () => ({ throttle: 0.35, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, handbrake: false }), then: () => { b.seq = { kind: 'hoodpop', t: 0 }; b.did('groundpop'); } };
    } else if (from === 'wall') {
      const x = sx * rnd(2300, 3100), vx = rnd(650, 1150), vy = rnd(500, 1000), l = Math.hypot(vx, vy), e = [sx * vx / l, vy / l, 0], back = rnd(300, 560), v = l * rnd(1.05, 1.35); phys.setBall([x, y0, 93], [sx * vx, vy, rnd(0, 60)], [0, 0, 0]); place({ p: [x - e[0] * back, y0 - e[1] * back, 17], f: e, r: [-e[1], e[0], 0], u: [0, 0, 1], v: [e[0] * Math.min(v, 1700), e[1] * Math.min(v, 1700), 0] });
    } else if (from === 'air') { // the ball bounces up in front of him, he takes off and catches it in the air. (First without the ball: where does the take-off lead?)
      const x = rnd(-1900, 1900), h = Math.atan2(-x * 0.7, 5120 - y0), e = [Math.sin(h), Math.cos(h), 0], v = rnd(500, 1050), run = Math.round(rnd(2, 24)), up = rnd(1.1, 1.5), hold = rnd(16, 26), coast = rnd(0, 60); let n = run + Math.round(rnd(110, 200)); place({ p: [x, y0, 17], f: e, r: [-e[1], e[0], 0], u: [0, 0, 1], v: [e[0] * v, e[1] * v, 0] }); phys.setBall([0, -4900, 93], [0, 0, 0], [0, 0, 0]);
      let k0 = 0; const fly = (S) => { const c = S.cars[i], o = { throttle: 1, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, handbrake: false }, k = k0++; if (k < run) return o; o.jump = k < run + hold; b.S = S; if (k > run + 3) { b.aim(c, [e[0] * Math.cos(up), e[1] * Math.cos(up), Math.sin(up)], [0, 0, 1], o); o.boost = c.f[2] > 0.4 && k < n - coast; } o.jump = k < run + hold; return o; };
      const K0 = P.keep(phys.read(), b), was0 = b.think; phys.t0 = phys.read().tick; b.think = fly; let c = null; for (let k = 0; k <= n; k++) { P.simT += 1 / 120; P.tick(); c = (P.nextS || phys.read()).cars[i]; } P.back(K0, i); if (was0) b.think = was0; else delete b.think; k0 = 0;
      if (c.onGround) { inc('no way'); continue; } const T = n / 120; let hit = null; /* the pass is varied until his first touch puts the ball up in front of him, at his speed */
      for (let u = 0; u < 40 && !hit; u++) {
        const vz = rnd(-300, 350), dx = rnd(40, 190), dy = rnd(-20, 20), m = [c.p[0] + e[0] * dx - e[1] * dy, c.p[1] + e[1] * dx + e[0] * dy, c.p[2] + rnd(80, 200)], z0 = m[2] - vz * T - 325 * T * T, w = rnd(0.7, 1.02); if (z0 < 95 || z0 > 1300) continue;
        const ball = () => phys.setBall([m[0] - c.v[0] * w * T, m[1] - c.v[1] * w * T, z0], [c.v[0] * w, c.v[1] * w, vz + 650 * T], [0, 0, 0]); P.back(K0, i); ball(); b.think = fly; k0 = 0; inc('pass');
        for (let k = 0; k < n + 70; k++) { P.simT += 1 / 120; if (P.tick()) break; if (k < n - 25) continue; const S = P.nextS || phys.read(), q = S.cars[i], x = S.ball, d = Math.hypot(x.p[0] - q.p[0], x.p[1] - q.p[1], x.p[2] - q.p[2]); if (d > 420) break;
          if (q.hitTick > phys.t0 && d < 270 && x.p[2] - q.p[2] > 60 && x.p[2] > 450 && x.v[2] > 180 && x.v[1] > 600 && x.v[1] < 1700 && Math.hypot(x.v[0] - q.v[0], x.v[1] - q.v[1], x.v[2] - q.v[2]) < 260) { hit = { k: k + 1, ball }; break; } }
      }
      P.back(K0, i); if (was0) b.think = was0; else delete b.think; k0 = 0; if (!hit) { inc('no way'); continue; } hit.ball(); n = hit.k; inc('caught');
      lead = { n: n - 1, think: fly, then: () => {} };
    } // (from the ceiling: the start of js/phys/physpitch.js, resetAttack, with the wheels on it)
    if (from === 'ceil') b.did('ceiling'); P.sync(); P.reelBuf = []; P.lastHit = phys.read().cars.map((q) => q.hitTick);
    inc('starts');
    const idle = P.bots.map((x) => (Object.prototype.hasOwnProperty.call(x, 'think') ? x.think : null)), wake = (on) => P.bots.forEach((x, j) => { if (on) delete x.think; else if (idle[j]) x.think = idle[j]; });
    const go = [...(from === 'ceil' || old ? [] : [['open']]), ...(from === 'ceil' ? [['under'], ['sync']] : from === 'air' ? [] : [['near']]), ...(plan.att ? [['att', plan.att]] : []), ...Array(want).fill(['reset'])];
    if (old) { P.back(old.K, i); b.carry = null; } const n0w = (b.mechN && b.mechN.wallair) || 0, snaps = [P.keep(phys.read(), b)]; let lv = 0, budget = 0, first = true, resets = 0;
    const seqStart = null;
    while (lv < go.length && budget < 220) {
      const [kind, arg] = go[lv], K = snaps[lv], good = []; let ok = false, top = null;
      if (kind === 'open') { // (once: the start is the start)
        cook({}, { flipReset: 0, wallUp: 1, carryLook: 0, shotOn: 0, clFrom: 0, clLast: 0 }); wake(false); if (from === 'wall') { delete b.think; b.wall = { t0: phys.read().tick / 120, sx }; } let led = !lead, done = 0; const own = b.think;
        for (let k = 0; k < 560; k++) {
          if (lead && !led) { b.think = lead.think; if (k >= lead.n) { led = true; delete b.think; lead.then(); } }
          P.simT += 1 / 120; if (P.tick()) break; const S = P.nextS || phys.read(), c = S.cars[i], T = P.touches[P.touches.length - 1]; if ((T && T.side !== 'A') || c.demoed) break;
          if (from === 'wall' ? !b.wall && !(b.mechN && b.mechN.wallair > n0w) : S.ball.p[2] < 100 && k > 5) break;
          if (from === 'wall' ? b.mechN && b.mechN.wallair > n0w && !c.onGround && !b.seq : from === 'pop' ? led && !c.onGround && !b.seq && c.p[2] > 90 : led) { if (++done > 3) { ok = true; snaps[1] = P.keep(S, b); if (!pool.some((x) => x.at === st.starts)) pool.push({ from, i, at: st.starts, K: snaps[1] }); break; } }
        }
        delete b.think; if (!ok) break; lv++; inc('ok open ' + from); continue;
      } const nth = go.slice(0, lv).filter((x) => x[0] === 'reset').length;
      for (let t = 0; t < (kind === 'reset' ? 45 : 14) && good.length < (kind === 'reset' ? 3 : 5) && budget < 260; t++) {
        // (a reset is learned like the finish: the try whose wheels came closest to the ball again, with everything a little different)
        const lrn = kind === 'reset' && top && t > 5 && Math.random() < 0.7, sd = lrn ? top.sd : Math.floor(Math.random() * 2e9), jt = lrn ? top.jt.map((x) => x * rnd(0.86, 1.16)) : [1, 1, 1, 1, 1, 1], home = Math.floor(Math.random() * 2e9); let nearest = 1e4; rs = sd;
        budget++; const ch = kind === 'reset' && nth ? pick(CH) : null; cook(kind === 'reset' ? { rs: nth ? '' : pick([plan.rs, plan.rs, pick(RST)]), fin: ch ? 'ch:' + ch : '' } : { att: kind === 'att' ? arg : '' }, Object.assign({ cfF: was.cfF * (kind === 'up' ? rnd(-1, 0.9) : far ? rnd(-1, 0.9) : rnd(0.5, 1.4)), cfUpF: true || kind === 'up' ? rnd(-0.7, 0.45) : was.cfUpF * rnd(0.6, 2), cfMinZ: kind === 'under' ? rnd(-900, -200) : kind === 'sync' ? rnd(300, 900) : true || kind === 'up' ? rnd(820, 1010) : rnd(650, 1000), cfKd: was.cfKd * rnd(0.6, 1.5), cfPush: was.cfPush * rnd(0.6, 2.4), cfPushUp: was.cfPushUp * rnd(0.7, 1.5), cfZ: rnd(900, 1500) }, { shotOn: 0, clFrom: 0, clLast: 0, carrySlip: 9 }, kind === 'reset' ? { rsMinZ: rnd(300, 480) } : { flipReset: 0 }));
        if (!first) P.back(K, i); first = false; wake(nth > 0); if (seqStart && lv === 0) { b.seq = { kind: 'hoodpop', t: 0 }; b.carry = null; } else b.carry = Object.assign({ t: nth ? 1 : 0.2, plan: 'reset', shF: 1 }, nth ? { nm: 1 } : {}); if (kind === 'under') { // he lets himself drop past the ball, turning upright and nose up on the way (js/phys/bots.js aims, no boost until he is low enough)
          const tx = rnd(-0.3, 0.3), up = rnd(0.5, 1.2), late = rnd(40, 230); b.think = (S) => { const c = S.cars[i], o = { throttle: 1, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: S.ball.p[2] - c.p[2] > late, handbrake: false }, n = Math.hypot(tx, 1, up); b.S = S; b.aim(c, [tx / n, 1 / n, up / n], [0, 0, 1], o); return o; };
        } else if (from === 'ceil') delete b.think;
        ['cfF', 'cfUpF', 'cfKd', 'cfPush', 'cfPushUp', 'cfZ'].forEach((x, y) => { Q[x] *= jt[y]; }); const had = (b.mechN || {})[arg] || 0, n0 = K.n[i];
        for (let k = 0; k < (kind === 'reset' ? 400 : 330); k++) {
          P.simT += 1 / 120; if (P.tick()) break; const S = P.nextS || phys.read(), c = S.cars[i], bl = S.ball, d = Math.hypot(bl.p[0] - c.p[0], bl.p[1] - c.p[1], bl.p[2] - c.p[2]), q = P.rst[i], T = P.touches[P.touches.length - 1];
          if ((bl.p[2] < 112 && !(seqStart && lv === 0 && k < 40)) || d > (kind === 'reset' ? 460 : 650) || (T && T.side !== 'A') || (T && T.i !== i) || c.demoed || bl.p[1] > 4300) break; if (!b.carry && !b.seq && !(q && q.n > n0)) { b.aer = null; b.carry = { t: 0.2, plan: 'reset', shF: 1 }; }
          if (kind === 'reset' && k > 20) { const un = -((bl.p[0] - c.p[0]) * c.u[0] + (bl.p[1] - c.p[1]) * c.u[1] + (bl.p[2] - c.p[2]) * c.u[2]) / d; nearest = Math.min(nearest, Math.max(0, d - 135) + 130 * Math.max(0, 0.85 - un)); }
          const wr = Math.hypot(bl.v[0] - c.v[0], bl.v[1] - c.v[1], bl.v[2] - c.v[2]); if (kind === 'under' ? bl.p[2] > 850 && bl.p[2] - c.p[2] > 60 && d < 330 && c.f[2] > 0.2 && !c.hasFlipped : kind === 'sync' ? bl.p[2] > 520 && bl.p[2] - c.p[2] > 70 && d < 240 && wr < 330 && !c.hasFlipped : kind === 'near' ? bl.p[2] > (from === 'ceil' ? 900 : from === 'air' ? 620 : 420) && (from !== 'ceil' || bl.v[2] > -650) && bl.p[2] - c.p[2] > 70 && d < 215 && Math.hypot(bl.v[0] - c.v[0], bl.v[1] - c.v[1], bl.v[2] - c.v[2]) < (from === 'ceil' ? 520 : 330) && !c.hasFlipped : kind === 'up' ? bl.p[2] > 640 && bl.v[2] > -40 && d < 280 && Math.hypot(bl.v[0] - c.v[0], bl.v[1] - c.v[1], bl.v[2] - c.v[2]) < 420 && !c.hasFlipped : kind === 'y' ? bl.p[1] > arg && d < 330 && !c.hasFlipped : kind === 'att' ? ((b.mechN || {})[arg] || 0) > had && d < 380 && !c.hasFlipped : q && q.n > n0 && !q.f && S.tick > q.on) { const v = worth(S, i, kind); if (v > (kind === 'under' ? -6 : kind === 'reset' ? -5 : -1.5)) good.push([v, P.keep(S, b)]); nearest = -9; break; }
        }
        rs = home; if (!top || nearest < top.v) top = { v: nearest, sd, jt };
      }
      if (process.env.DBG && from === 'full' && lv > 1) { const q = (snaps[lv + 1] || K).S, c = q.cars[i]; console.log(kind, ok, 'boost', Math.round(c.boost), 'z', Math.round(q.ball.p[2]), 'y', Math.round(q.ball.p[1]), 'v', Math.round(q.ball.v[1]), Math.round(q.ball.v[2])); }
      if (good.length) { ok = true; snaps[lv + 1] = good.sort((x, y) => y[0] - x[0])[0][1]; }
      if (ok) { lv++; if (kind === 'reset') resets++; inc('ok ' + kind + (kind === 'reset' ? nth + 1 : '')); } else if (resets) break; else if (lv > 0 && Math.random() < 0.5) lv--; else break;
    }
    if (!resets) continue; const K = snaps[lv], left = 5120 - K.S.ball.p[1]; if (left < 900) continue; inc('finish off ' + resets); if (process.env.DBG) console.log('F', Math.round(left), 'z', Math.round(K.S.ball.p[2]), 'boost', Math.round(K.S.cars[i].boost), 'vy', Math.round(K.S.ball.v[1]), 'vz', Math.round(K.S.ball.v[2]), 'x', Math.round(K.S.ball.p[0])); let got = {}, cnt = 0, boards = 0; const keepHit = (h) => { const c2 = h.event.facts.mech.join('+'); if (!got[c2]) { got[c2] = 1; cnt++; save(h); } }, valid = (x) => x.event.side === 'A' && x.event.facts.reset && x.event.facts.foes && RLPhysPitch.hasReset(x.event) && x.event.facts.mech.length > 1;
    const toBoard = () => { let hit = null; for (const q of phys.predict(60, 4)) { if (q.p[1] > 5010) { hit = q; break; } if (q.p[2] < 110) break; } return hit && hit.p[2] > 700 && hit.p[2] < 1800 && Math.abs(hit.p[0]) < 1500 ? hit : null; };
    /* off the backboard and in: from the touch that sends it there. The flip is gone, so he may not jump again */
    const second = (K2) => { inc('to the board'); for (let u = 0; u < 26; u++) { cook({}, { fsFrom: 0, flipReset: 0, carryLook: 1 }); P.back(K2, i); P.rst[i] = { r: phys.read().tick, on: phys.read().tick, f: phys.read().tick, h: phys.read().tick, n: K2.n[i] }; b.gotReset = 0; wake(true); b.carry = null; const th = RLBots.Bot.prototype.think, wt = rnd(0, 0.5) * 120; let k = 0; b.think = function (S, pred, role, dt) { const c = S.cars[i]; if (k++ > wt && !this.aer && k % 5 === 0) { this.S = S; const a = this.planAerial(c, pred, S, 2.2, false, true); if (a) { a.jumping = false; a.finish = true; a.dribble = false; this.aer = a; } } const o = th.call(this, S, pred, 'attack', dt); o.jump = false; return o; };
        for (let q = 0; q < 400; q++) { P.simT += 1 / 120; const over = P.tick(), goal = P.game.events.find((e) => e.type === 'goal'); if (over || goal) { const h = (P.reels || []).find((x) => valid(x) && x.event.facts.mech.some((m) => /tap$/.test(m))); if (h) { inc('double tap'); keepHit(h); u = 99; } break; } const A3 = P.nextS || phys.read(), T = P.touches[P.touches.length - 1]; if ((T && T.side !== 'A') || A3.ball.p[2] < 100 || A3.cars[i].wheels > 2) break; }
        delete b.think; } };
    // (tries that nearly went in are played again from the same dice with the flip a little earlier or later and a little further round: best = the closest so far)
    let best = null, bad = 0;
    for (let t = 0; t < 130 && cnt < 7 && bad < 50; t++) {
      const again = best && t > 8 && Math.random() < 0.7, near = best && best.v < 1500 ? 0.5 : 1, dw = again ? best.dw + rnd(-0.09, 0.09) * near : 0, dg = again ? best.dg + rnd(-0.35, 0.35) * near : 0, sd = again ? best.sd : Math.floor(Math.random() * 2e9), home = Math.floor(Math.random() * 2e9); rs = sd; let val = 1e5;
      const done = () => { rs = home; if (!best || val < best.v) { best = { v: val, dw, dg, sd }; bad = 0; } else bad++; };
      const fin = Math.random() < (MODE === 'ceil' || MODE === 'tap' ? 0.55 : 0) ? 'tap' : pick(FIN), tap = fin === 'tap', show = fin.startsWith('show:') ? fin.slice(5) : null, own = /^(tr:|own)/.test(fin), wait = Math.max(0.03, rnd(0.04, 1.1) + dw), gx = rnd(-600, 600), ga = (Math.random() < 0.75 ? rnd(-0.8, 0.8) : rnd(-3.1, 3.1)) + dg, sk = pick([1, 0.8, 0.62, 0.5]), sdir = pick([1, -1]); cook({ fin: tap ? '' : fin }, own ? {} : { fsFrom: 0 }); P.back(K, i); wake(true); let fl = 0;
      for (let k = 0; k < 520; k++) {
        const S = P.nextS || phys.read(), c = S.cars[i], q = P.rst[i];
        const low = S.ball.p[2] < 380; /* (now or never) */ if (!own && !fl && (low || k > wait * (show ? 60 : 120))) {
          const f = c.f, l = Math.hypot(f[0], f[1]) || 1, F = [f[0] / l, f[1] / l], g = Math.atan2(5120 - S.ball.p[1], gx - S.ball.p[0]) + ga, W = [Math.cos(g), Math.sin(g)], fx = W[0] * F[0] + W[1] * F[1], rx = -W[0] * F[1] + W[1] * F[0];
          if (show) { fl = 1; b.carry = b.aer = null; b.seq = { kind: 'airshow', t: 0, way: show, k: /carousel|hesi/.test(show) ? 1 : sk, flip: 1, dir: sdir }; }
          else if (!low && /^(back|side|front)$/.test(fin) && fin !== (fx < -0.6 ? 'back' : Math.abs(rx) > 0.8 ? 'side' : 'front')) { if (k > 190) break; }
          else { fl = 1; b.carry = b.aer = null; b.seq = { kind: 'airflip', t: 0, fx, rx }; b.resetFlipT = S.tick / 120; b.resetN = b.airResets || 1; b.resetBack = fx < -0.6; b.resetSide = Math.abs(rx) > 0.8; if (b.resetSide) b.will('airside', 0.4); if (b.resetBack && b.resetSty !== 'arsenalreset') b.will('musty', 0.4); if (b.resetSty === 'arsenalreset') b.will('purple', 0.4); }
        }
        P.simT += 1 / 120; const over = P.tick(), goal = P.game.events.find((e) => e.type === 'goal');
        if (over || goal) { const h = (P.reels || []).find(valid); if (h) keepHit(h); break; }
        { const A5 = P.nextS || phys.read(), q5 = P.rst[i]; if (q5 && q5.f && !q5.h) { const c5 = A5.cars[i]; val = Math.min(val, 2e4 + Math.hypot(A5.ball.p[0] - c5.p[0], A5.ball.p[1] - c5.p[1], A5.ball.p[2] - c5.p[2]) * 10); } else if (q5 && q5.h && A5.tick - q5.h === 6) { let v5 = 1e4; for (const x of phys.predict(130, 4)) { if (x.p[1] > 5100) { v5 = Math.max(0, Math.abs(x.p[0]) - 800) + Math.max(0, x.p[2] - 550); break; } v5 = Math.min(v5, 3000 + 5100 - x.p[1]); } val = v5; } }
        { const A4 = P.nextS || phys.read(), q4 = P.rst[i]; if (boards < 2 && q4 && q4.h && A4.tick - q4.h === 8 && toBoard()) { boards++; second(P.keep(A4, b)); break; } }
        const A2 = P.nextS || phys.read(), T = P.touches[P.touches.length - 1], z = A2.ball.p[2]; if ((T && T.side !== 'A') || !q || z < 100 || (q.f && !q.h && A2.tick - q.f > 70) || (q.h && A2.tick - q.h > 14 && k % 6 === 0 && !P.pathIn('A') && !(tap && A2.tick - q.h < 330 && A2.ball.v[1] * (A2.tick - q.h < 160 ? 1 : 0) > -400))) break;
      }
      done();
    }
    if (process.env.DBG) console.log('  ->', cnt); if (!cnt) inc('no goal');
  }
  console.log(MODE, JSON.stringify(st));
})();
