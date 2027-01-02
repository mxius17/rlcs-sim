/*
 * RLPhysPitch - a watched game played for real: RocketSim physics (js/phys/rlphys.js) with bots that use controller
 * inputs only (js/phys/bots.js). It stands in for RLPitch (same fields and methods the app and the 3D view use), but
 * nothing is scripted: the physics decides every touch, shot, save, demo and goal, and they are written into the
 * game record (`game.events`, `game.pstats`, `game.ga/gb`) as they happen, in the match engine's format.
 *
 * Axes: RocketSim has x across the field and y along it; the app draws x along and y across. So ours = (rs.y, rs.x, z).
 */
(function (global) {
  'use strict';
  const Base = global.RLPitch;
  const BR = 92.75, GOAL_Y = 5120, TICK = 1 / 120;
  const KMH = 0.036; // uu/s -> km/h
  const toOurs = (v) => [v[1], v[0], v[2]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);

  function PhysPitch(canvas, teamA, teamB) {
    Base.call(this, canvas, teamA, teamB);
    this.physics = true;
    this.ready = false; this.failed = false;
    this.simT = 0; this.kickT = 0; this.kickoffPhase = true;
    this.touches = []; this.pendingShot = null;
    this.game = null;
    this.ratings = [teamA, teamB].map((t) => t.players.slice(0, 3).map((p) => p.rating || 80));
    this.made = [teamA, teamB].map((t) => t.players.slice(0, 3).map((p) => (global.RLStats ? global.RLStats.bot(p) : undefined))); // what each of them is good at
    if (global.RLStats) { const at = { A: 0, B: 0 }; this.cars.forEach((k) => { const m = this.made[k.side === 'A' ? 0 : 1][at[k.side]++]; if (m) k.icon = global.RLStats.ICON[m.style]; }); } // (the sign beside the name, js/pitch3d.js)
    const self = this;
    global.RLPhys.load().then((phys) => {
      self.phys = phys;
      const nA = self.cars.filter((k) => k.side === 'A').length, nB = self.cars.length - nA;
      phys.newMatch(nA, nB, (Math.random() * 1e9) | 0);
      self.bots = phys.cars.map((c, i) => new global.RLBots.Bot(i, c.team, (c.team ? self.ratings[1][i - nA] : self.ratings[0][i]) || 80, c.team ? self.made[1][i - nA] : self.made[0][i])); self.bots.forEach((b, i) => { b.name = (self.cars[i] || {}).name || ''; });
      self.lastHit = phys.read().cars.map((c) => c.hitTick);
      self.ready = true; self.sync();
      if (!PhysPitch.noMind && global.RLPhys.spare) global.RLPhys.spare().then((ph) => { self.mind = { phys: ph, seen: {} }; ph.newMatch(1, 2, 1); self.mind.ready = true; self.bots.forEach((b) => { b.mind = self.mind; }); }, () => { /* they do without */ });
    }, () => { self.failed = true; });
  }
  PhysPitch.prototype = Object.create(Base.prototype);
  PhysPitch.prototype.constructor = PhysPitch;

  /** Copy the physics state into the fields the 3D view and the 2D drawing read. */
  PhysPitch.prototype.sync = function () {
    const S = this.S = this.phys.read();
    const b = this.ball, bp = toOurs(S.ball.p), bv = toOurs(S.ball.v);
    b.x = bp[0]; b.y = bp[1]; b.z = bp[2]; b.vx = bv[0]; b.vy = bv[1]; b.vz = bv[2];
    S.cars.forEach((c, i) => {
      const k = this.cars[i], p = toOurs(c.p), v = toOurs(c.v), f = toOurs(c.f), u = toOurs(c.u);
      k.x = p[0]; k.y = p[1]; k.z = p[2]; k.vz = v[2];
      k.hd = Math.atan2(f[1], f[0]); k.v = Math.hypot(v[0], v[1]);
      k.boost = c.boost; k.boosting = c.boosting && !c.demoed; k.dead = c.demoed ? Math.max(0.05, c.respawn) : 0;
      k.air = !c.onGround; k.wall = c.onGround && Math.abs(u[2]) < 0.7; k.roll = 0; k.flip = null; k.nose = null;
      k.rot = { f, u }; // the true orientation: the 3D view uses it as it is
      k.hasFlip = !c.hasFlipped && !c.onGround && !c.hasDoubleJumped;
    });
    if (this.pads && S.pads) {
      // the pad layout is the same as RLPitch's; match each to the engine's pad by position
      if (!this.padMap) this.padMap = this.pads.map((p) => { let bi = 0, bd = 1e9; S.pads.forEach((q, j) => { const qq = toOurs(q.p), d = Math.hypot(qq[0] - p.x, qq[1] - p.y); if (d < bd) { bd = d; bi = j; } }); return bi; });
      this.pads.forEach((p, i) => { const q = S.pads[this.padMap[i]]; p.t = q && !q.active ? Math.max(0.01, q.cooldown) : 0; });
    }
  };

  /** Advance the game to time t (seconds of game clock). Frozen: hold everything (goal celebration, countdown). */
  PhysPitch.prototype.update = function (t, dt, game, frozen) {
    if (game && game.phys) this.game = game;
    if (!this.ready) return;
    if (frozen || this.hidden) { this.simT = t; return; }
    const ticks = Math.max(0, Math.min(this.maxTicks || 480, Math.round((t - this.simT) / TICK)));
    for (let n = 0; n < ticks; n++) { this.simT += TICK; if (this.tick()) break; } // (if it can't keep up, the app's clock waits for it)
    this.sync();
  };
  /** A signature move (js/stats.js, RLStats.SIG): kept on the car for a moment, the views write it over his name. */
  PhysPitch.prototype.sign = function (i, kind) {
    const b = this.bots && this.bots[i], st = b && b.sk.style, T = st && global.RLStats && global.RLStats.SIG[st], k = this.cars[i]; if (!T || !T[kind]) return;
    if (k.sig && this.simT - k.sig.t < 1.2 && this.simT >= k.sig.t && !/save|demo|goal|reset|flick/.test(kind)) return;
    k.sig = { text: T[kind], t: this.simT, icon: global.RLStats.ICON[st] }; const N = this.sigN = this.sigN || {}; N[st + ':' + kind] = (N[st + ':' + kind] || 0) + 1;
  };
  /** Goals and saves that are recognised by what ball and cars did, and everything the bots do by name (RLBots.MECH): one list for the calls and the log. */
  const GOALS = { tripletap: 'Triple tap', psycho: 'Psycho', cornerread: 'Corner read', wallread: 'Side wall read', ceilread: 'Ceiling read', slam: 'Slam', invshot: 'Upside-down shot', backwards: 'No-look goal', postin: 'Off the post and in', barin: 'Off the bar and in', bouncein: 'Bounce shot', lob: 'Lob', giveandgo: 'Give and go', tictactoe: 'Tic-tac-toe goal', fifty: 'Fifty-fifty goal', solorun: 'Solo run', rebound: 'Rebound', demoplay: 'Demo and score', topcorner: 'Top corner', counter: 'Counter-attack', buzzer: 'Buzzer beater', tapin: 'Tap-in', emptynet: 'Empty net', screamer: 'Screamer', fullfield: 'Full-field air dribble', wallskim: 'Side wall skim', ceilskim: 'Ceiling skim', boardskim: 'Backboard skim' }, PASSES = { cross: 'Cross', longball: 'Long ball', backpass: 'Back pass', airpass: 'Air pass', boardpass: 'Pass off the backboard', wallpass: 'Pass off the wall', bumppass: 'Quick one-touch pass', fiftywin: 'Fifty-fifty won' }, SAVES = { boardsave: 'Backboard save', linesave: 'Goal-line save', invsave: 'Upside-down save', doublesave: 'Double save', flyingsave: 'Flying save', flipsave: 'Flip save', cornersave: 'Top-corner save' }, CALM = { halfflip: 1, speedflip: 1, wavedash: 1, fastaerial: 1, bumppass: 1, roofdribble: 1 };
  const MECH = Object.assign({}, (global.RLBots || {}).MECH, GOALS, SAVES, PASSES, { teampass: 'Pass in the air', boardpass: 'Pass off the backboard', steal: 'Interception', kickoffgoal: 'Kick-off goal' }); /* (the last ones: how a goal of the library came about) */
  if (global.RLPitch && global.RLPitch.STYLES) Object.keys(MECH).forEach((k) => { if (!global.RLPitch.STYLES[k] && !SAVES[k] && !PASSES[k] && !/dash$|^halfflip$|^speedflip$|^fastaerial$/.test(k)) global.RLPitch.STYLES[k] = Object.assign({ label: MECH[k] }, (global.RLBots.FL || {})[k] ? { kind: 'power', hood: true, flick: null } : /reset$/.test(k) ? { kind: 'airdribble', reset: true } : /carry$/.test(k) ? { kind: 'airdribble' } : { kind: 'power' }); });
  /**
   * The mechanics in one goal: what the scorer did with the ball between the last touch of the other side and the goal, in order. Only real
   * tricks count (no speed flips, no "counter-attack"), and the same thing is not counted twice under two names.
   */
  const CARRY = /^(wallair|tornado|(inv|knife|switch|heli|snap|slow|pend)carry)$/, RST = /reset$|^(maktuf|murie|shay|jakze|rapid|tko|evample|cabbage)$/, TRICK = /^(fullfield|wallskim|ceilskim|boardskim|twister|helix|loop|carousel|hesi|bank|airdribble|groundpop|kuxir|ceiling|ceilpinch|groundpinch|pogo|turtle|purple|mustypop|airstall|airmusty|airside|musty|breezi|r180|lateflick|flick|doubletap|tripletap|psycho|cornerread|ceilread|wallread|invaerial|knifeaerial|tornadoaerial|switchaerial)$/;
  const isTrick = (k) => TRICK.test(k) || CARRY.test(k) || RST.test(k) || !!((global.RLBots || {}).FL || {})[k];
  PhysPitch.prototype.combo = function (i, style, side) { return this.story(i, style, side).map((x) => x.k); };
  /**
   * What happened, in order: [{ k: the mechanic, t: when }]. Only what can be seen in the recording counts: the resets are the ones that were counted by the
   * wheels on the ball (resetWatch), the flip at the end is the one that hit the ball, and everything else has to pass a look at the footage (seen).
   */
  PhysPitch.prototype.story = function (i, style, side) {
    const foe = this.touches.filter((x) => x.side !== side).pop(), now = this.simT, F = this.reelBuf || [], span = (F.length - 1) / 30, from = Math.max(now - span, foe ? foe.t : 0), b = this.bots[i], q = (this.rst || [])[i], T = this.touches.filter((x) => x.i === i).pop(), hit = T ? T.t : now;
    let l = (this.mlog || []).filter((x) => x[0] === i && x[2] >= from).map((x) => ({ k: x[1], t: x[2] })).concat(((b && b.mechQ) || []).map((k) => ({ k, t: hit })), style ? [{ k: style, t: hit }] : []);
    l = [].concat(...l.map((x) => (x.k === 'mustyreset' ? [{ k: 'musty', t: x.t }] : x.k === 'sidereset' ? [{ k: 'airside', t: x.t }] : [x]))).filter((x) => isTrick(x.k) && !RST.test(x.k)); const resets = q && q.h ? (q.log || []).filter((x) => x.t >= from - 0.05).map((x) => this.seen1(F, i, x, now, [])).filter(Boolean) : [];
    if (resets.length) { l = l.filter((x) => !/^(musty|airside|airmusty|purple)$/.test(x.k)); const w = q.way, last = resets[resets.length - 1]; resets.forEach((x) => l.push({ k: x.k, t: x.t, fl: x.fl })); const show = l.some((x) => SHOWS.test(x.k) && x.t > last.t); if (w && !show) { const k = last.k === 'arsenalreset' ? 'purple' : w.fx < -0.6 ? 'musty' : Math.abs(w.rx) > 0.8 ? 'airside' : null; if (k) l.push({ k, t: q.ht || hit }); } }
    { const Y = this.flight, W = this.skims || []; if (Y && Y.n >= 3 && Y.i === i && Math.abs(Y.y1 - Y.y0) > 7300) l.push({ k: 'fullfield', t: Math.max(from, now - 5) }); W.forEach((w) => { if (w.t > from && now - w.t < 4) l.push({ k: w.k, t: w.t }); }); }
    l.sort((x, y) => x.t - y.t); const once = {}; l = l.filter((x) => (RST.test(x.k) ? true : !once[x.k] && (once[x.k] = 1)));
    l = l.map((x) => (RST.test(x.k) ? x : this.seen1(F, i, x, now, l))).filter(Boolean); const has = (f) => l.some((x) => f(x.k));
    if (has((k) => k === 'fullfield' || CARRY.test(k))) l = l.filter((x) => x.k !== 'airdribble'); if (has((k) => k === 'tripletap')) l = l.filter((x) => x.k !== 'doubletap'); if (has((k) => k === 'airmusty')) l = l.filter((x) => x.k !== 'musty');
    return l;
  };
  const SHOWS = /^(twister|helix|loop|carousel|hesi)$/;
  /** One look at the footage F (30 pictures a second, the last one is now): is move x of car i really to be seen? Returns it (a reset that looks different: as what it is) or null. */
  PhysPitch.prototype.seen1 = function (F, i, x, now, all) {
    const N = F.length, at = Math.round(N - 1 - (now - x.t) * 30); if (N < 8 || at < 0) return null; const o = 3 + i * 10, G = (n) => F[Math.max(0, Math.min(N - 1, n))], car = (n) => { const f = G(n); return { p: [f[o], f[o + 1], f[o + 2]], f: [f[o + 3], f[o + 4], f[o + 5]], u: [f[o + 6], f[o + 7], f[o + 8]], b: [f[0], f[1], f[2]] }; };
    const some = (a, b, f) => { for (let n = Math.max(0, a); n <= Math.min(N - 1, b); n++) if (f(car(n))) return true; return false; }, dist = (c) => Math.hypot(c.b[0] - c.p[0], c.b[1] - c.p[1], c.b[2] - c.p[2]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    // how far it turned between two pictures: round the nose (roll), over the side axis (pitch), flat (yaw)
    const turn = (a, b) => { let ro = 0, pi = 0, ya = 0, up = 0; for (let n = Math.max(1, a + 1); n <= Math.min(N - 1, b); n++) { const c = car(n - 1), d = car(n), r1 = X(c.f, c.u), r2 = X(d.f, d.u), w = [0, 1, 2].map((k) => (X(c.f, d.f)[k] + X(c.u, d.u)[k] + X(r1, r2)[k]) / 2); ro += Math.abs(dot(w, d.f)); pi += Math.abs(dot(w, r2)); up += dot(w, r2); /* (nose up +, nose down -) */ ya += Math.abs(dot(w, d.u)); } return { ro, pi, ya, up }; };
    const count = (a, b, f) => { let n = 0; for (let k = Math.max(0, a); k <= Math.min(N - 1, b); k++) if (f(car(k))) n++; return n; }, k = x.k, first = all.find((y) => RST.test(y.k) && y.t > x.t), end = first ? Math.round(N - 1 - (now - first.t) * 30) : N - 1, near = (c) => dist(c) < 330 && c.p[2] > 130, ok = (v) => (v ? { k, t: x.t } : null);
    if (k === 'wallair') return ok(some(at - 12, at + 6, (c) => Math.abs(c.p[1]) > 3930 && c.p[2] > 200)); if (k === 'ceiling') return ok(some(at - 20, at + 50, (c) => c.p[2] > 1950)); if (k === 'groundpop') return ok(some(at - 12, at + 8, (c) => c.p[2] < 45 && c.b[2] > c.p[2] + 80 && dist(c) < 260));
    if (k === 'airdribble') return ok(count(at - 45, end, near) >= 24); if (k === 'fullfield') return ok(true);
    if (CARRY.test(k)) {
      const a = at - 22, z = Math.min(end, at + 75), T = turn(a, z), air = count(a, z, near); if (air < 20) return null;
      return ok(k === 'tornado' ? T.ro > 9 : k === 'slowcarry' ? T.ro > 5 : k === 'snapcarry' ? T.ro > 4.2 : k === 'switchcarry' ? T.ro > 5 : k === 'pendcarry' ? T.ro > 4 : k === 'helicarry' ? T.ya > 4 : k === 'invcarry' ? count(a, z, (c) => near(c) && c.u[2] < -0.55) >= 14 : k === 'knifecarry' ? count(a, z, (c) => near(c) && Math.abs(c.u[2]) < 0.5) >= 14 : true);
    }
    if (RST.test(k)) {
      if (!some(at - 3, at + 3, (c) => { const d = dist(c); return d < 165 && -dot([c.b[0] - c.p[0], c.b[1] - c.p[1], c.b[2] - c.p[2]], c.u) > d * 0.7; })) return null; const T = turn(at - 22, at), c = car(at);
      if (/^(stallreset|maktuf|murie|shay|jakze|rapid|tko|cabbage)$/.test(k) && x.fl > x.t - 1.5) return { k, t: x.t, fl: x.fl }; // (what he did with his flip on the way: known from his inputs)
      // everything else is called what it looks like: from above onto the ball, nose to the sky, round and round flat, over and round at once, round the long axis, over the nose; or the plain one
      const n = c.b[2] < c.p[2] - 60 ? 'evample' : c.f[2] > 0.6 ? 'arsenalreset' : T.ya > 3 ? 'helireset' : T.ro > 1.2 && T.pi > 1.2 ? 'twistreset' : T.ro > 1.6 ? 'barrelreset' : T.up < -1.5 ? 'overreset' : 'flipreset'; return { k: n, t: x.t, fl: x.fl };
    }
    if (SHOWS.test(k)) { const r = all.filter((y) => RST.test(y.k) && y.t <= x.t).pop(), a = r ? Math.round(N - 1 - (now - r.t) * 30) : at - 45, T = turn(Math.max(a, at - 55), at); return ok(k === 'twister' ? T.ro > 3.6 : k === 'loop' ? T.pi > 3.3 : k === 'carousel' ? T.ya > 2 : k === 'helix' ? T.ro > 2.6 && T.ya + T.pi > 1.6 : at - a >= 14); }
    if (k === 'pogo') return ok(some(at - 20, at + 4, (c) => c.p[2] < 130)); if (/^(inv|knife|tornado|switch)aerial$/.test(k)) { const T = turn(at - 40, at + 25), a = at - 40, z = at + 25; return ok(k === 'invaerial' ? count(a, z, (c) => c.p[2] > 130 && c.u[2] < -0.5) >= 9 : k === 'knifeaerial' ? count(a, z, (c) => c.p[2] > 130 && Math.abs(c.u[2]) < 0.5) >= 9 : T.ro > 3.6); }
    return ok(true);
  };
  PhysPitch.prototype.call = function (i, key) { { const L = this.mlog = this.mlog || []; L.push([i, key, this.simT]); if (L.length > 60) L.shift(); } const k = this.cars[i], b = this.bots[i], st = b && b.sk.style, N = this.mechN = this.mechN || {}; N[key] = (N[key] || 0) + 1; if (!this.quiet && !this.skipping && this.cv && global.RLMechLog) global.RLMechLog(key); if (k && !this.quiet && !CALM[key] && !(PASSES[key] && k.sig && this.simT - k.sig.t < 1.5 && this.simT >= k.sig.t)) k.sig = { text: MECH[key] || key, t: this.simT, icon: (global.RLStats && st && global.RLStats.ICON[st]) || '' }; };
  /** Flip resets as they really happened, whoever did them and whatever they are called: in the air, at least three wheels on the ball (r), then, without having
   *  landed, the flip that this gave back (f), then the ball hit with that flip (h). Ticks; kept until the car is back on the floor or a wall. */
  /** Was he really away from the ball since that reset: well off it, or off it and turned over on the way? Only then can there be a second one. */
  PhysPitch.apart = (q) => (q.far || 0) > 195 || ((q.far || 0) > 160 && q.turn < 0.4);
  PhysPitch.prototype.resetWatch = function (A) {
    const L = this.rst = this.rst || [], W = this.flown = this.flown || [], b = A.ball.p;
    A.cars.forEach((c, i) => {
      if (c.hasFlipped && !(W[i] && W[i].on)) { const o = (this.bots[i] && this.bots[i].lastOut) || {}; W[i] = { on: true, t: this.simT, fx: -(o.pitch || 0), rx: o.yaw || 0 }; } else if (!c.hasFlipped && W[i]) W[i].on = false;
      const d = [b[0] - c.p[0], b[1] - c.p[1], b[2] - c.p[2]], n = Math.hypot(d[0], d[1], d[2]), under = -(d[0] * c.u[0] + d[1] * c.u[1] + d[2] * c.u[2]) / (n || 1), on = c.wheels >= 3 && n < 150 && under > 0.8 && b[2] > 260; let q = L[i];
      if (c.demoed || (c.wheels >= 3 && !on && n > 170)) { L[i] = null; return; }
      const name = () => { const B = this.bots[i]; q.log[q.log.length - 1].k = (B && B.gotReset && B.resetSty) || 'flipreset'; };
      if (on) { if (q && q.f && !(PhysPitch.apart(q) && A.tick - q.on > 36)) { q.f = q.h = 0; q.far = 0; q.turn = 1; } /* (off the ball for a blink only: to everybody watching that is the same reset) */ if (!q || q.f) q = L[i] = { r: A.tick, n: (q ? q.n : 0) + 1, log: ((q && q.log) || []).concat({ k: 'flipreset', t: this.simT, fl: W[i] ? W[i].t : -9 }) }; q.on = A.tick; return; }
      if (!q) return; q.far = Math.max(q.far || 0, n); q.turn = Math.min(q.turn == null ? 1 : q.turn, under); if (!q.f && !q.kept && A.tick - q.on < 8 && q.log.length) name(); if (!q.f && c.hasFlipped && A.tick - q.on > 2) { q.f = A.tick; q.way = W[i]; } if (q.f && !q.h && c.hitTick >= q.f && c.hitTick - q.f < 72) { q.h = c.hitTick; q.ht = this.simT; }
    });
  };
  /** The ball's flight: where it left the floor, whose touches since; and where it brushed along a wall, the ceiling or the backboard (a flat angle, at speed). */
  PhysPitch.prototype.flightWatch = function (A) {
    const p = A.ball.p, v = A.ball.v, c = A.cars.findIndex((q) => q.hitTick >= A.tick - 1); let F = this.flight; if (!F || p[2] < 104) { this.flight = { y0: p[1], y1: p[1], n: 0, i: -1, at: 0 }; if (p[2] < 104) this.skims = []; return; }
    F.y1 = p[1]; if (c >= 0 && A.tick - F.at > 14) { F.n = F.i === c || F.i < 0 ? F.n + 1 : 1; if (F.i >= 0 && F.i !== c) F.y0 = p[1]; F.i = c; F.at = A.tick; }
    const sp = Math.hypot(v[0], v[1], v[2]); if (sp < 1100 || p[2] < 160) return; const L = this.skims = this.skims || [], add = (k) => { const l = L[L.length - 1]; if (!l || l.k !== k || this.simT - l.t > 0.6) L.push({ k, t: this.simT }); };
    if (Math.abs(p[0]) > 3996 && Math.abs(v[0]) < sp * 0.26 && Math.abs(p[1]) < 3900) add('wallskim'); else if (p[2] > 1944 && Math.abs(v[2]) < sp * 0.26) add('ceilskim'); else if (Math.abs(p[1]) > 5018 && p[2] > 760 && Math.abs(v[1]) < sp * 0.26) add('boardskim');
  };
  /** How many of the other side can still do something about a shot from where the ball is: goal-side of it, and in front of the goal or near the line of the shot. */
  PhysPitch.prototype.guards = function (A, side) {
    const g = side === 'A' ? 1 : -1, b = A.ball.p, gy = GOAL_Y * g; let n = 0;
    A.cars.forEach((c, i) => { if (this.cars[i].side === side || c.demoed) return; const y = (c.p[1] - b[1]) * g; if (y < -100) return; const w = Math.max(0, Math.min(1, y / Math.max(1, (gy - b[1]) * g))), line = Math.abs(c.p[0] - b[0] * (1 - w)); if (line < 700 || (Math.abs(c.p[0]) < 1100 && Math.abs(gy - c.p[1]) < 1300)) n++; });
    return n;
  };
  /** What the ball bounces off (not the cars): the last twenty, for the goal's name. */
  /** Reads and passes, by name, at the touch that completes them. */
  PhysPitch.prototype.playCall = function (i, k, c, A) {
    const ts = this.touches, T = ts[ts.length - 1], B = this.bounces || [], g = k.side === 'A' ? 1 : -1; let j = ts.length - 2; const prev = ts[j]; if (!prev) return; const since = B.filter((x) => x.t > prev.t && x.t < T.t && T.t - x.t < 3), last = since[since.length - 1], air = !c.onGround && T.bz > 260, fwd = g * A.ball.v[1];
    if (air && last && last.k !== 'floor' && last.k !== 'post' && last.k !== 'bar') { const own = last.k === 'board' && last.y * g < 0; if (own) { if (fwd > 1000 && T.bz > 350) this.call(i, 'psycho'); } else if (fwd > 900 && T.bz > 430) { const n = { corner: 'cornerread', wall: 'wallread', ceil: 'ceilread' }[last.k]; if (n) { this.call(i, n); this.readAt = this.simT; } else if (last.k === 'board' && prev.i === i) { this.taps = this.tapBy === i && this.simT - this.tapAt < 4 ? this.taps + 1 : 1; this.tapBy = i; this.tapAt = this.simT; this.call(i, this.taps >= 2 ? 'tripletap' : 'doubletap'); } } }
    if (prev.side !== k.side) { if (T.t - prev.t < 0.16 && this.simT - (this.ffAt || -9) > 1) { this.ffAt = this.simT; const w = fwd > 900 ? i : -fwd > 900 ? prev.i : -1; if (w >= 0) this.call(w, 'fiftywin'); } return; }
    if (prev.i === i || T.t - prev.t > 4) return; const d = Math.hypot(T.bx - prev.bx, T.by - prev.by), has = (q) => since.some((x) => x.k === q); if (d < 500) return;
    const key = has('board') && T.by * g > 3000 ? 'boardpass' : has('wall') || has('corner') ? 'wallpass' : Math.abs(prev.bx) > 2300 && Math.abs(T.bx) < 1300 && T.by * g > 2400 ? 'cross' : g * (prev.by - T.by) > 1100 ? 'backpass' : d > 4300 ? 'longball' : prev.z > 280 && T.z > 280 ? 'airpass' : T.t - prev.t < 0.75 ? 'bumppass' : null; if (key) this.call(prev.i, key);
  };
  PhysPitch.prototype.bounceLog = function (A) {
    const p = A.ball.p, v = A.ball.v, o = this._bv, L = this.bounces = this.bounces || []; this._bv = v.slice(); this.apex = this.lastTouch !== this._ap ? p[2] : Math.max(this.apex || 0, p[2]); this._ap = this.lastTouch; if (!o || A.cars.some((c) => c.hitTick >= 0 && A.tick - c.hitTick < 4)) return; const d = [v[0] - o[0], v[1] - o[1], v[2] - o[2]], q = Math.hypot(d[0], d[1], d[2]); if (q < 260) return;
    const ax = Math.abs(p[0]), ay = Math.abs(p[1]); let k = null; if (ay > 4960 && Math.abs(ax - 893) < 150 && p[2] < 700) k = 'post'; else if (ay > 4960 && ax < 900 && Math.abs(p[2] - 643) < 140) k = 'bar'; else if (ay > 4900 && Math.abs(d[1]) > 200 && p[2] > 250) k = 'board'; else if (ax + ay > 7700 && Math.abs(d[0]) > 120 && Math.abs(d[1]) > 120) k = 'corner'; else if (ax > 3900 && Math.abs(d[0]) > 200) k = 'wall'; else if (p[2] > 1900) k = 'ceil'; else if (p[2] < 150) k = 'floor'; if (k) { L.push({ k, t: this.simT, y: p[1], z: p[2] }); if (L.length > 20) L.shift(); }
  };
  /** What the bots have started since the last look. */
  PhysPitch.prototype.signs = function (A) {
    this.bots.forEach((b, i) => {
      const w = b._w || (b._w = {}), c = A.cars[i], see = (key, v, kind) => { if (v && !w[key]) this.sign(i, kind); w[key] = v; }, up = (key, v, kind) => { if ((v || 0) > (w[key] || 0)) this.sign(i, kind); w[key] = v || 0; };
      up('flicks', b.flicks, 'flick'); up('resets', b.resetShots, 'reset'); up('ceils', b.ceils, 'ceiling'); up('walls', b.wallAirs, 'wall');
      see('carry', !!b.carry && !c.onGround && c.p[2] > 350, 'carry'); see('roof', !!(b.drib && b.drib.on), 'roof'); see('hunt', !!b.hunt, 'hunt'); see('dtap', b.tapT != null && A.tick / 120 - b.tapT < 0.3, 'dtap');
      see('aerial', !!b.aer && !c.onGround && c.p[2] > 420, 'aerial'); see('rush', c.onGround && len(c.v) > 2230 && !this.kickoffPhase, 'rush');
      see('pass', b.gaveT != null && A.tick / 120 - b.gaveT < 0.2, 'pass'); see('clear', !!b.defending && c.hitTick >= 0 && A.tick - c.hitTick < 6 && (b.sign * A.ball.v[1]) > 1500 && b.sign * A.ball.p[1] < -1800, 'clear');
    });
  };
  /** One physics tick: the bots decide, the world steps, then touches / shots / saves / demos / goals are read. */
  PhysPitch.prototype.tick = function () {
    const phys = this.phys, S = this.nextS || phys.read();
    this.tickN = (this.tickN || 0) + 1;
    // the ball's path: simulated 10 times a second, re-timed in between (it is the costly part)
    this.pred = global.RLBots.readPath(phys, S, this.path || (this.path = {}), this.pathHold);
    // the team plan is redone 20 times a second (players don't change their minds faster than that)
    if (!this.roles || this.tickN % 6 === 0 || this.kickoffPhase) this.roles = new Map([...global.RLBots.teamRoles(S, this.pred, this.bots, 0, this.kickoffPhase), ...global.RLBots.teamRoles(S, this.pred, this.bots, 1, this.kickoffPhase)]);
    const roles = this.roles;
    S.kickoffPhase = this.kickoffPhase;
    // a bot that hits an error resets its plan and coasts for the tick: the match never stalls on one bad decision
    this.bots.forEach((b) => { let o; // (scenes made ahead: a player simply driving, away from the ball, decides 60 times a second instead of 120, one far from the play 30 times)
      if (this.calm && !this.kickoffPhase && b.lastOut && (this.tickN + b.i) % 4) { const c = S.cars[b.i], q = roles.get(b), d = S.ball.p; if (b.calmRole === q && c.onGround && !c.demoed && c.u[2] > 0.95 && !b.seq && !b.aer && !b.carry && !b.ceil && !b.wall && !b.pin && !b.drib && !b.hunt && !b.runTo && !b.lastOut.jump && (Math.abs(c.p[0] - d[0]) + Math.abs(c.p[1] - d[1]) > ((this.tickN + b.i) % 2 ? 1500 : q === 'support' || q === 'back' ? 2600 : 1e9))) { phys.control(b.i, b.lastOut); return; } }
      b.calmRole = roles.get(b); try { o = b.think(S, this.pred, roles.get(b), TICK); } catch (e) { b.seq = null; b.aer = null; b.carry = null; o = { throttle: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, handbrake: false }; if (!this.botErr) { this.botErr = 1; console.warn('bot error', e); } } phys.control(b.i, o); });
    try { global.RLBots.airAssist(phys, this.bots, S, TICK); } catch (e) { /* the air control help is optional */ } // (js/phys/bots.js)
    phys.step(1);
    let A = this.nextS = phys.read();
    const help = global.RLBots.touchHelp && global.RLBots.touchHelp(phys, this.bots, A, this.kickoffPhase); if (help) { A = this.nextS = phys.read(); this.path = null; this.lastHelp = Object.assign(help, { t: this.simT }); } // (js/phys/bots.js: the finer touch)
    this.kickT += TICK; if (this.tickN % 4 === 0 && !this.quiet) this.signs(A);
    A.cars.forEach((c, i) => { const w = this._dj = this._dj || []; if (c.hasDoubleJumped && !w[i] && c.airTime < 0.5 && c.boosting) this.call(i, 'fastaerial'); w[i] = c.hasDoubleJumped; }); this.bots.forEach((b, i) => { if (b.mechQ && b.mechQ.length) { b.mechQ.forEach((q) => this.call(i, q)); b.mechQ.length = 0; } }); this.bounceLog(A);
    this.resetWatch(A); this.flightWatch(A);
    // touches (and the shot / save they make)
    A.cars.forEach((c, i) => {
      if (c.hitTick >= 0 && c.hitTick !== this.lastHit[i]) {
        const fresh = c.hitTick - this.lastHit[i] > 12; this.lastHit[i] = c.hitTick;
        if (!fresh) return;
        this.kickoffPhase = false;
        const k = this.cars[i]; this.lastTouch = k;
        const bpo = toOurs(A.ball.p);
        this.touches.push({ i, side: k.side, t: this.simT, z: c.p[2], ground: c.onGround, wall: c.onGround && Math.abs(c.u[2]) < 0.7, bx: bpo[0], by: bpo[1], bz: bpo[2], uz: c.u[2], face: c.f[1] * (k.side === 'A' ? 1 : -1), vz: A.ball.v[2], tick: A.tick, foes: this.guards(A, k.side) });
        if (this.touches.length > 40) this.touches.shift();
        try { this.playCall(i, k, c, A); } catch (e) { /* only a name */ }
        // Rocket League's rules: a SAVE is a touch on a ball that was going into the toucher's own goal (the shot goes to
        // the last opponent who touched it); a SHOT is a touch that sends the ball on its way into the other goal
        const dir = k.side === 'A' ? 1 : -1, ps = this.pendingShot;
        const goingIn = this.pred && this.pred.some((q) => -dir * q.p[1] > GOAL_Y + BR * 0.5 && Math.abs(q.p[0]) < 893 && q.p[2] < 643);
        if (goingIn) {
          let si = ps && ps.side !== k.side && this.simT - ps.t < 8 ? ps.i : -1;
          if (si < 0) { for (let j = this.touches.length - 2; j >= 0; j--) if (this.touches[j].side !== k.side && this.simT - this.touches[j].t < 8) { si = this.touches[j].i; break; } }
          if (si >= 0) {
            if (!(ps && ps.i === si)) this.stat(si, 'sh', 1, 20);
            { const twice = this.lastSave && this.lastSave.i === i && this.simT - this.lastSave.t < 2.5 && this.simT - this.lastSave.t > 0.2, kind = twice ? 'doublesave' : A.ball.p[2] > 720 ? 'boardsave' : c.p[2] > 430 && !c.onGround ? 'flyingsave' : Math.abs(A.ball.p[0]) > 620 && A.ball.p[2] > 380 ? 'cornersave' : c.isFlipping ? 'flipsave' : c.u[2] < -0.72 && c.p[2] > 60 ? 'invsave' : Math.abs(A.ball.p[1]) > 5010 ? 'linesave' : null; if (kind) this.call(i, kind); else this.sign(i, 'save'); } this.lastSave = { t: this.simT, side: k.side, i }; this.event({ type: 'save', side: this.cars[si].side, shooter: this.cars[si].name, saver: k.name, epic: len(A.ball.v) > 2600 }); this.stat(i, 'sv', 1, 50);
          }
          this.pendingShot = null;
        }
        // on target? (the ball's path enters the other team's goal within ~5 s)
        const pr = phys.predict(150, 4);
        if (pr.some((q) => dir * q.p[1] > GOAL_Y + BR * 0.5 && Math.abs(q.p[0]) < 893 && q.p[2] < 643)) {
          if (!(this.pendingShot && this.pendingShot.i === i)) { this.stat(i, 'sh', 1, 20); this.sign(i, this.touches.length > 1 && this.simT - this.touches[this.touches.length - 2].t < 1.6 && this.touches[this.touches.length - 2].side === k.side && this.touches[this.touches.length - 2].i !== i ? (c.onGround ? 'volley' : 'redirect') : 'shot'); }
          this.pendingShot = { i, side: k.side, t: this.simT };
        }
      }
      // demos
      const k = this.cars[i];
      if (c.demoed && !k._wasDemoed) {
        const opp = A.cars.map((q, j) => [j, q]).filter(([j, q]) => this.cars[j].side !== k.side && !q.demoed).sort((x, y) => len([x[1].p[0] - c.p[0], x[1].p[1] - c.p[1], 0]) - len([y[1].p[0] - c.p[0], y[1].p[1] - c.p[1], 0]))[0];
        if (opp) { this.sign(opp[0], 'demo'); this.lastDemo = { t: this.simT, side: this.cars[opp[0]].side }; this.event({ type: 'demo', side: this.cars[opp[0]].side, who: this.cars[opp[0]].name, victim: k.name }); this.stat(opp[0], 'dm', 1, 15); }
      }
      k._wasDemoed = c.demoed;
    });
    // the replay buffer: ball and cars 30 times a second, the last 7 s (what the goal of the tournament replays)
    if (this.tickN % 4 === 0) {
      const r2 = (x) => Math.round(x * 100) / 100, bp = toOurs(A.ball.p), fr = [Math.round(bp[0]), Math.round(bp[1]), Math.round(bp[2])];
      A.cars.forEach((c) => { const p = toOurs(c.p), f = toOurs(c.f), u = toOurs(c.u); fr.push(Math.round(p[0]), Math.round(p[1]), Math.round(p[2]), r2(f[0]), r2(f[1]), r2(f[2]), r2(u[0]), r2(u[1]), r2(u[2]), (c.boosting && !c.demoed ? 1 : 0) + (c.demoed ? 2 : 0) + 4 * Math.round(c.boost)); }); // flags: boosting 1, demoed 2, boost amount x4
      (this.reelBuf = this.reelBuf || []).push(fr); if (this.reelBuf.length > (this.reelMax || 330)) this.reelBuf.shift();
      // the pads: each time one is taken (frame number, our pad index, its cooldown); at a recording's first frame,
      // every pad that is down already. A replay works out each pad's timer from these.
      this.reelN = (this.reelN || 0) + 1;
      if (this.padMap && A.pads) {
        const first = this.reelBuf.length === 1, prev = this.padUp || [];
        if (first) this.padEv = [];
        this.padUp = this.padMap.map((j, i) => { const q = A.pads[j], up = !q || q.active; if (!up && (first || prev[i] !== false)) this.padEv.push([this.reelN, i, Math.round(q.cooldown * 10) / 10]); return up; });
        if (this.padEv.length > 80) this.padEv = this.padEv.filter((x) => x[0] + x[2] * 30 > this.reelN - (this.reelMax || 330));
      }
    }
    if (Math.abs(A.ball.p[1]) > GOAL_Y - BR - 25 && A.ball.p[2] > 680) this.boardT = this.simT; // on the backboard
    // goals
    const scored = phys.goal();
    if (scored >= 0) { this.scoreGoal(scored === 0 ? 'A' : 'B', A); return true; }
    return false;
  };
  PhysPitch.prototype.stat = function (i, key, n, pts) {
    const g = this.game; if (!g) return;
    const k = this.cars[i], p = g.pstats.find((q) => q.name === k.name && q.side === k.side);
    if (p) { p[key] += n; p.score += pts || 0; }
  };
  PhysPitch.prototype.event = function (e) {
    const g = this.game; if (!g) return;
    e.t = Math.max(this.simT, (g.events.length ? g.events[g.events.length - 1].t : 0));
    if (this.simT > 300) e.ot = true;
    g.events.push(e);
  };
  /** A goal: credited like RL - the scoring team's last touch scores; a teammate's touch just before it assists. */
  PhysPitch.prototype.scoreGoal = function (side, A) {
    const g = this.game, ts = this.touches;
    let si = -1; for (let j = ts.length - 1; j >= 0; j--) if (ts[j].side === side && this.simT - ts[j].t < 12) { si = j; break; }
    const scorerIdx = si >= 0 ? ts[si].i : (ts.length ? ts[ts.length - 1].i : this.cars.findIndex((k) => k.side === side));
    let assistIdx = -1;
    if (si > 0) for (let j = si - 1; j >= 0; j--) { if (ts[j].side !== side) break; if (ts[j].i !== scorerIdx && ts[si].t - ts[j].t < 5) { assistIdx = ts[j].i; break; } }
    if (g) {
      if (side === 'A') g.ga++; else g.gb++;
      if (this.mind) ((this.mlog || []).filter((x) => x[2] > this.simT - 7).map((x) => x[1])).forEach((k) => { this.mind.seen[k] = (this.mind.seen[k] || 0) + 1; });
      const st = this.goalStyle(side, si, assistIdx), last = si >= 0 ? ts[si] : null, rw = (this.rst || [])[scorerIdx]; if (last) { st.facts.foes = last.foes; const at = this.phys.read().tick; if (rw && rw.h && at - rw.h < 420) st.facts.reset = rw.n; if (/^(double|triple)reset$/.test(st.style) && !(rw && rw.n > 1)) st.style = 'flipreset'; } { const l = this.story(scorerIdx, st.style, side); st.facts.mech = l.map((x) => x.k); st.facts.at = l.map((x) => Math.round((this.simT - x.t) * 100) / 100); }
      this.event({ type: 'goal', side, scorer: this.cars[scorerIdx].name, assist: assistIdx >= 0 ? this.cars[assistIdx].name : undefined, score: [g.ga, g.gb], speed: Math.round(len(A.ball.v) * KMH), style: st.style, facts: st.facts });
      // the last seconds as they happened, for the goal of the tournament (the app keeps only the best few)
      const ge = g.events[g.events.length - 1];
      if (this.reelBuf && this.reelBuf.length > 30) (this.reels = this.reels || []).push({ event: ge, reel: { fps: 30, boost: true, n: this.cars.length, sides: this.cars.map((k) => k.side), names: this.cars.map((k) => k.name), frames: this.reelBuf.slice(), pads: this.padReel() } });
      this.stat(scorerIdx, 'g', 1, 100); if (!(this.pendingShot && this.pendingShot.i === scorerIdx)) this.stat(scorerIdx, 'sh', 1, 20); if (assistIdx >= 0) this.stat(assistIdx, 'a', 1, 50);
      if (g.ot) g.otTime = Math.max(0.01, this.simT - 300);
    }
    this.pendingShot = null; this.touches = [];
    this.hidden = true; this.inGoal = side === 'A' ? 1 : -1;
  };
  /** The pad pickups that matter to the recording now in the buffer: [our pad index, seconds from its start, cooldown]. */
  PhysPitch.prototype.padReel = function () {
    if (!this.padEv) return null;
    const start = this.reelN - this.reelBuf.length + 1;
    return this.padEv.filter((x) => x[0] + x[2] * 30 > start).map((x) => [x[1], Math.round((x[0] - start) / 3) / 10, x[2]]);
  };
  /** What kind of goal it was, from what actually happened (the names are the highlight styles of js/pitch.js). */
  PhysPitch.prototype.goalStyle = function (side, si, assistIdx) {
    const ts = this.touches, T = si >= 0 ? ts[si] : null;
    if (!T) return { style: 'power', facts: {} };
    const goalX = side === 'A' ? 5120 : -5120, dist = Math.round(Math.hypot(T.bx - goalX, T.by));
    let chain = 0; for (let j = si; j >= 0 && ts[j].i === T.i && !ts[j].ground && (j === si || ts[j + 1].t - ts[j].t < 2.5); j--) chain++;
    const pass = assistIdx >= 0 ? ts.slice(0, si).reverse().find((x) => x.i === assistIdx) : null;
    const facts = { dist, carZ: Math.round(T.z), ballZ: Math.round(T.bz), chain, wall: !!T.wall, kickoff: this.kickT < 6 };
    let style = 'power'; const bot = this.bots[T.i], ago = (t) => t != null && this.phys.read().tick / 120 - t < 3.2, own = ts.slice(0, si).reverse().find((x) => x.i === T.i || (pass && x === pass));
    // off the backboard and in: his own (a double tap), or a teammate's
    const board = this.boardT != null && this.boardT < T.t && T.t - this.boardT < 2.2 && own && own.t < this.boardT && !T.ground;
    const flAt = bot && Math.max(bot.flickT == null ? -1 : bot.flickT, bot.flickS == null ? -1 : bot.flickS);
    if (bot && flAt >= 0 && ago(flAt) && T.t < this.simT - (this.phys.read().tick / 120 - flAt) + 0.35) style = bot.flickKind || 'flick';
    else if (bot && ago(bot.pinchT) && T.t < this.simT - (this.phys.read().tick / 120 - bot.pinchT) + 0.35) style = 'kuxir';
    else if (bot && ago(bot.gpinchT) && T.t < this.simT - (this.phys.read().tick / 120 - bot.gpinchT) + 0.35) style = 'groundpinch';
    else if (bot && bot.ceilT != null && this.phys.read().tick / 120 - bot.ceilT < 4 && !T.ground && T.bz > 280) style = 'ceiling';
    else if (board) style = own.i === T.i ? 'doubletap' : 'backboard';
    else if (bot && ago(bot.resetFlipT) && T.bz > 280) style = bot.resetN > 2 ? 'triplereset' : bot.resetN > 1 ? 'doublereset' : bot.resetSide ? 'sidereset' : bot.resetSty && bot.resetSty !== 'helireset' ? bot.resetSty : bot.resetHeli ? 'helireset' : bot.resetBack ? 'mustyreset' : 'flipreset';
    else if (bot && bot.airFl && ago(bot.airFlT) && !T.ground && T.t < this.simT - (this.phys.read().tick / 120 - bot.airFlT) + 0.4) style = bot.airFl;
    else if (bot && bot.attK && ago(bot.attAt) && !T.ground && T.bz > 280 && (bot.attK === 'invaerial' || chain >= 2)) style = bot.attK;
    else if (chain >= 2 && Math.max(...ts.slice(si - chain + 1, si + 1).map((x) => x.bz)) > 330) style = bot && bot.wallAirT != null && this.phys.read().tick / 120 - bot.wallAirT < 6 ? 'wallair' : bot && ago(bot.rollAt) && bot.rolled > 8.5 ? 'tornado' : 'airdribble';
    else if (this.kickT < 6) style = 'kickoff';
    else if (T.wall && T.z > 200) style = 'wallshot';
    else if (T.z > 300 && !(pass && !pass.ground) && bot && ago(bot.rollAt) && T.t < this.simT - (this.phys.read().tick / 120 - bot.rollAt) + 1.2 && bot.rolled > 5.5) style = 'airroll'; // (most of a full turn on the way to it)
    else if (T.z > 300) style = pass && !pass.ground ? 'aerialredirect' : 'aerial';
    else if (dist > 5500) style = 'longrange';
    else if (pass && pass.ground !== false && T.ground) style = 'onetimer';
    else if (!T.ground && T.z > 60) style = 'halfvolley';
    else if (pass) style = 'redirect';
    if (bot && bot.lastM && !T.ground && this.phys.read().tick / 120 - bot.lastM.t < 3 && !/flick|musty$|breezi|kuxir|groundpinch/.test(style) && !(global.RLBots.FL || {})[style]) { facts.was = style; style = bot.lastM.k; } // (what he did up there on the way names it)
    // the plain ones get the name of what made them special
    if (/^(power|aerial|halfvolley|redirect|onetimer|longrange|aerialredirect|airroll|wallshot|airdribble|doubletap|backboard)$/.test(style)) {
      const g = side === 'A' ? 1 : -1, B = this.bounces || [], prev = ts[si - 1], since = prev && prev.side === side ? prev.t : T.t - 1.5, mid = B.filter((x) => x.t > since && x.t < T.t && T.t - x.t < 2.6), after = B.filter((x) => x.t > T.t), has = (l, k) => l.some((x) => x.k === k), air = !T.ground && T.bz > 230, mineT = []; for (let j = si; j >= 0 && ts[j].side === side; j--) mineT.unshift(ts[j]);
      const boards = B.filter((x) => x.k === 'board' && x.y * g > 0 && T.t - x.t < 6), taps = boards.filter((x) => mineT.some((q) => q.i === T.i && q.t < x.t) && x.t < T.t).length, own2 = B.find((x) => x.k === 'board' && x.y * g < 0 && T.t - x.t < 6), who = mineT.map((x) => x.i).filter((x, j, l) => !j || l[j - 1] !== x), run = (() => { let n = 0, t0 = T.t; for (let j = si; j >= 0 && ts[j].i === T.i; j--) { n++; t0 = ts[j].t; } return n >= 5 && T.t - t0 > 3.5; })(), foe = ts.some((x) => x.side !== side && Math.abs(x.t - T.t) < 0.13);
      const sp = taps >= 2 && air ? 'tripletap' : own2 && mineT.some((q) => q.t < own2.t) && air ? 'psycho' : has(mid, 'corner') && air ? 'cornerread' : has(mid, 'ceil') && air ? 'ceilread' : has(mid, 'wall') && air && style !== 'doubletap' && style !== 'backboard' ? 'wallread' : T.bz > 720 && T.vz < -500 ? 'slam' : T.uz < -0.55 && T.z > 120 ? 'invshot' : has(after, 'post') ? 'postin' : has(after, 'bar') ? 'barin' : null;
      const sp2 = /^(doubletap|backboard|airdribble|airroll|wallshot)$/.test(style) ? null : foe ? 'fifty' : T.face < -0.75 ? 'backwards' : this.lastDemo && this.lastDemo.side === side && this.simT - this.lastDemo.t < 4 ? 'demoplay' : this.lastSave && this.lastSave.side !== side && T.t - this.lastSave.t < 1.8 && T.t >= this.lastSave.t ? 'rebound' : new Set(who.slice(-3)).size === 3 && T.t - mineT[Math.max(0, mineT.length - 3)].t < 6 ? 'tictactoe' : who.length >= 3 && who[who.length - 1] === who[who.length - 3] && T.t - mineT[Math.max(0, mineT.length - 3)].t < 5 ? 'giveandgo' : run ? 'solorun' : (this.apex || 0) > 1000 && dist > 2600 ? 'lob' : after.some((x) => x.k === 'floor') && T.bz > 260 ? 'bouncein' : (() => { const A = this.phys.read(), p = A.ball.p, own = ts.slice(0, si).some((x) => x.side === side && T.t - x.t < 5.5 && x.by * g < -2300), foes = A.cars.filter((c, j) => this.cars[j].side !== side); if (this.simT > 293 && this.simT <= 300.5) return 'buzzer'; if (len(A.ball.v) * KMH > 124) return 'screamer'; if (dist > 1800 && foes.every((c) => c.p[1] * g < 2600 || c.demoed)) return 'emptynet'; if (own) return 'counter'; if (Math.abs(p[0]) > 560 && p[2] > 400) return 'topcorner'; return dist < 1150 && T.ground ? 'tapin' : null; })();
      if (sp || sp2) { facts.was = style; style = sp || sp2; if (!(/read$|^tripletap$/.test(style) && this.simT - (this.readAt || this.tapAt || -9) < 4) && style !== 'psycho') this.call(T.i, style); }
    }
    return { style, facts };
  };
  /** The app's goal call (the event above has been shown): the explosion. */
  PhysPitch.prototype.goal = function (side) {
    const s = side === 'A' ? 1 : -1, b = this.ball, col = side === 'A' ? '#3b82f6' : '#f97316';
    for (let i = 0; i < 3; i++) this.ring(b.x || s * 5200, b.y || 0, col, 1800 + i * 1000, i * 0.1);
    this.burst(b.x || s * 5200, b.y || 0, col, 70); this.burst(b.x || s * 5200, b.y || 0, '#ffffff', 25);
    this.shake = 0.5; this.hidden = true;
  };
  PhysPitch.prototype.kickoff = function () {
    if (!this.ready) return;
    this.phys.kickoff((Math.random() * 1e9) | 0);
    this.bots.forEach((b) => { b.seq = null; b.aer = null; b.posT = null; b.carry = null; b.drib = null; b.ceil = b.wall = b.pin = b.pinchT = b.tapT = b.hoodT = b.wallAirT = b.gpinchT = b.savePath = b.kplan = b.gdOn = null; b.rollAt = null; b.rolled = b.airResets = 0; b.runTo = b.lastPl = b.pl = null; b.passAim = b.ceilT = null; b.gaveT = b.passT = b.flickT = b.flickS = b.resetFlipT = b.airFl = b.airFlT = b.attK = b.attAt = b.lastM = b.chT = b.pg = b.pend = null; b.resetSty = null; b.resetSide = false; b.mechQ = []; b.lastBy = null; }); this.boardT = null;
    this.hidden = false; this.inGoal = 0; this.kickoffPhase = true; this.kickT = 0; this.pendingShot = null; this.touches = []; this.bounces = []; this._bv = null; this.lastSave = this.lastDemo = null; this.taps = 0; this.tapBy = -1; this.readAt = this.tapAt = this.ffAt = null; this._dj = []; this.rst = []; this.flown = []; this.flight = null; this.skims = []; this.reelBuf = []; this.mlog = []; this.pred = null; this.path = null; this.nextS = null; this.roles = null; // (a recording starts at its kickoff)
    this.lastHit = this.phys.read().cars.map((c) => c.hitTick);
    this.sync();
  };
  PhysPitch.prototype.newGame = function () { this.kickoff(); };
  /**
   * An attack that is already under way: one player with the ball (in the air, on the roof or going up the wall) in his own half or around
   * halfway, his team behind him, the others on their way back. For the replay of a goal that was only simulated (js/app.js reenactGoal):
   * from here on everything is played out for real, and it takes a moment instead of whole games.
   */
  PhysPitch.prototype.attack = function (side) {
    if (!this.ready) return -1; this.kickoff(); this.kickoffPhase = false; this.kickT = 9;
    const phys = this.phys, R = (a, b) => a + Math.random() * (b - a), mine = this.cars.map((k, i) => i).filter((i) => this.cars[i].side === side), foes = this.cars.map((k, i) => i).filter((i) => this.cars[i].side !== side), i = mine[Math.floor(Math.random() * mine.length)], g = this.bots[i].sign, way = Math.random();
    const y = -g * R(200, 2600), x = R(-1700, 1700), h = Math.atan2(-x * 0.8, 5120 * g - y), d = [Math.sin(h), Math.cos(h), 0], r = [-d[1], d[0], 0], flat = (j, X, Y, v, bo) => { const a = Math.atan2(R(-900, 900) - X, 5120 * g - Y), f = [Math.sin(a), Math.cos(a), 0]; phys.setCar(j, { p: [X, Y, 17], f, r: [-f[1], f[0], 0], u: [0, 0, 1], v: [f[0] * v, f[1] * v, 0], boost: Math.round(bo == null ? R(25, 80) : R(0, bo)) }); };
    this.airStart = way < 0.6; if (this.airStart) { const z = R(420, 950), sp = R(1050, 1300), v = [d[0] * sp, d[1] * sp, R(150, 380)], q = 0.7071; phys.setCar(i, { p: [x, y, z], f: [d[0] * q, d[1] * q, q], r, u: [-d[0] * q, -d[1] * q, q], v, boost: 100 }); phys.setBall([x + d[0] * 90, y + d[1] * 90, z + 110], v); }
    else { const v = [d[0] * 1350, d[1] * 1350, 0]; phys.setCar(i, { p: [x, y, 17], f: d, r, u: [0, 0, 1], v, boost: 100 }); phys.setBall([x + d[0] * 14, y + d[1] * 14, 140], v); }
    mine.filter((j) => j !== i).forEach((j, n) => flat(j, R(-2500, 2500), y - g * R(900, 1500) * (n + 1) < -4900 || y - g * R(900, 1500) * (n + 1) > 4900 ? -g * 4700 : y - g * 1100 * (n + 1), 1100));
    foes.forEach((j, n) => flat(j, (Math.random() < 0.5 ? -1 : 1) * R(1300, 3300), y - g * (n ? 400 + R(200, 800) * n : R(-900, 500)), n ? 1100 : 900, 12)); // (caught upfield, with little boost left)
    this.reelBuf = []; this.nextS = null; this.lastHit = phys.read().cars.map((c) => c.hitTick); this.sync(); return i;
  };
  /** The start for a goal with a flip reset: up in the air with the ball around halfway and at speed. It takes about two seconds until the wheels are on
   *  the ball; the others just drive until then (they would not get there anyway, and it saves most of the work). The attacker has a very good day. */
  PhysPitch.prototype.resetAttack = function (side) {
    const i = this.attack(side), b = this.bots[i], g = b.sign, phys = this.phys, R = (a, c) => a + Math.random() * (c - a), y = g * ((this.plan || {}).att ? R(-2900, -300) : R(-400, 1500)), x = R(-1300, 1300), z = R(450, 1300), h = Math.atan2(-x * 0.8, 5120 * g - y), d = [Math.sin(h), Math.cos(h), 0], n = R(30, 80) / 57.3, c = Math.cos(n), s = Math.sin(n), sp = R(1200, 1500), v = [d[0] * sp, d[1] * sp, R(0, 400)], F = R(10, 100), D = R(60, 130);
    phys.setCar(i, { p: [x, y, z], f: [d[0] * c, d[1] * c, s], r: [-d[1], d[0], 0], u: [-d[0] * s, -d[1] * s, c], v, boost: 100 }); phys.setBall([x + d[0] * D, y + d[1] * D, z + R(95, 150)], [v[0] + d[0] * F, v[1] + d[1] * F, v[2] + R(50, 170)]);
    const V = this.plan || {}, sx = Math.random() < 0.5 ? -1 : 1; b.wallAirT = b.ceilT = null;
    if (V.from === 'wall') { // just off the side wall, the ball on the inside
      const X = sx * R(3300, 3650), Y = g * R(-2600, -200), Z = R(700, 1300), q = Math.atan2(-X * 0.9, 5120 * g - Y), e = [Math.sin(q), Math.cos(q), 0], sp2 = R(1150, 1450), v2 = [e[0] * sp2, e[1] * sp2, R(150, 420)], c2 = Math.cos(0.8), s2 = Math.sin(0.8);
      phys.setCar(i, { p: [X, Y, Z], f: [e[0] * c2, e[1] * c2, s2], r: [-e[1], e[0], 0], u: [-e[0] * s2, -e[1] * s2, c2], v: v2, boost: 100 }); phys.setBall([X + e[0] * R(70, 120), Y + e[1] * R(70, 120), Z + R(95, 140)], [v2[0] + e[0] * 50, v2[1] + e[1] * 50, v2[2] + R(40, 150)]); b.did('wallair');
    } else if (V.from === 'ceil') { // letting go of the ceiling, upside down, the ball below
      const X = R(-1500, 1500), Y = g * R(-3000, -900), q = Math.atan2(-X * 0.8, 5120 * g - Y), e = [Math.sin(q), Math.cos(q), 0], sp2 = R(1000, 1350), v2 = [e[0] * sp2, e[1] * sp2, R(-520, -300)], D2 = R(140, 230);
      phys.setCar(i, { p: [X, Y, 1990], f: e, r: [e[1], -e[0], 0], u: [0, 0, -1], v: v2, boost: 100 }); phys.setBall([X + e[0] * D2, Y + e[1] * D2, R(1420, 1660)], [v2[0] * R(0.95, 1.03), v2[1] * R(0.95, 1.03), R(280, 620)]); b.did('ceiling');
    } else if (V.from === 'pop') { // the ball on the roof, on the ground: popped up, and after it
      const X = R(-1200, 1200), Y = g * R(-3800, -1500), q = Math.atan2(-X * 0.8, 5120 * g - Y), e = [Math.sin(q), Math.cos(q), 0], sp2 = R(1100, 1450);
      phys.setCar(i, { p: [X, Y, 17], f: e, r: [-e[1], e[0], 0], u: [0, 0, 1], v: [e[0] * sp2, e[1] * sp2, 0], boost: 100 }); phys.setBall([X + e[0] * R(10, 40), Y + e[1] * R(10, 40), 138], [e[0] * sp2, e[1] * sp2, 0]); b.carry = null; b.seq = { kind: 'hoodpop', t: 0 }; b.did('groundpop');
    }
    // one of the others is in goal, one is on the way back between the ball and the goal, one was left behind
    const idle = (t) => () => ({ throttle: t, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, handbrake: false }); let m = 0, o = 0;
    this.cars.forEach((k, j) => {
      if (j === i) return; const put = (X, Y, f, V, bo) => phys.setCar(j, { p: [X, Math.max(-4950, Math.min(4950, Y)), 17], f: [0, f, 0], r: [-f, 0, 0], u: [0, 0, 1], v: [0, V * f, 0], boost: bo });
      if (k.side === side) { put(R(-2800, 2800), y - g * 1400 * ++m, g, 1000, 10); this.bots[j].think = idle(0.7); return; }
      o++; if (o === 1) { put(R(-350, 350), g * R(4650, 4950), -g, 0, Math.round(R(20, 60))); this.bots[j].think = idle(0); } else if (o === 2) { put(R(-1500, 1500), y + g * R(1500, 2400), g, R(800, 1100), Math.round(R(0, 40))); this.bots[j].think = idle(0.6); } else { put(R(-2800, 2800), y - g * R(0, 900), g, 1000, 10); this.bots[j].think = idle(0.7); }
    });
    this.day = { b, sk: b.sk }; b.sk = Object.assign({}, b.sk, { k: Object.assign({}, b.sk.k, { rst: 1, adr: 1, aer: 1, fin: 1 }), q: Object.assign({}, b.sk.q, { rst: 1.6, adr: 1.3, aer: 1.3 }) });
    this.airStart = true; this.reelBuf = []; this.nextS = null; this.lastHit = phys.read().cars.map((q) => q.hitTick); this.sync(); return i;
  };
  /** ... and everybody is himself again. */
  PhysPitch.prototype.oneDay = function () { if (this.day) { this.day.b.sk = this.day.sk; this.day = null; } if (this.bots) this.bots.forEach((b) => { delete b.think; }); };
  /** Is there a flip reset (of any kind) in this goal? */
  PhysPitch.hasReset = (e) => !!e && ((e.facts && e.facts.mech) || e.combo || []).concat(e.style || []).some((k) => RST.test(k));
  /** Try attacks (a few at a time: call again until it returns something): a goal by that side with two mechanics or more (or as many as min), with its recording. */
  PhysPitch.prototype.trickGoal = function (side, ms, tA, tB, min, reset) { // reset: with a flip reset in it, against a goal with somebody in it. true, a recipe ({ from, att, rs, fin }), or { seen } - what there has been already, to do something else
    if (!reset) return this.tryAttacks(side, ms, tA, tB, min); const Q = global.RLBots.P, was = Object.assign({}, Q), base = Object.assign({}, was, { shPlan: 0, shSwap: 99, shK: 0, capLast: 1058 }); // (he is after the reset, not some other shot)
    this.cook = (v) => { Object.assign(Q, base, { forceAtt: undefined, forceRs: undefined, forceCh: undefined, forceTr: undefined, forceShow: undefined }); this.recipe(v, Q); }; const free = reset === true || reset.seen; this.seen = (free && reset.seen) || null; this.free = !!free; if (!free) this.cook(reset); else if (this.plan) this.cook(this.plan);
    this.skipping = true; try { return this.resetGoal(side, ms, tA, tB); } finally { this.skipping = false; Object.keys(was).concat('forceAtt', 'forceRs', 'forceCh', 'forceTr', 'forceShow').forEach((k) => { Q[k] = was[k]; }); }
  };
  /**
   * A goal off a flip reset, in two steps. First attacks until one gets all the way to the reset: wheels on the ball, for real. Then the finish from there, again and
   * again: when he uses the flip he won and which way, while the keeper and the defender do what they can. Only a goal that was hit in with that flip, past somebody
   * who was there to stop it, is returned.
   */
  /**
   * How a goal is to be made: v = { from: 'air' | 'wall' | 'ceil' | 'pop', att: a way of carrying the ball, rs: a kind of reset, fin: the finish }.
   * It says what the attacker tries. What the goal is called comes from what happened.
   */
  PhysPitch.prototype.recipe = function (v, Q) {
    this.plan = v = v || {}; const f = v.fin || '', ch = f.startsWith('ch:') ? f.slice(3) : null;
    if (v.att) { if (v.att === 'tornado') { Q.airRoll = 99; Q.tornado = 99; Q.crNew = 0; } else Q.forceAtt = v.att; } else Q.crNew = 0;
    if (v.rs === 'heli') Q.heli = 99; else if (v.rs) { Q.heli = 0; if (v.rs === 'plain') Q.rsNew = 0; else Q.forceRs = v.rs; }
    if (ch) { Q.rsChain = 99; if (ch === 'cabbage') { Q.forceCh = 'stallreset'; Q.cabK = 99; } else Q.forceCh = ch; } else Q.rsChain = 0; if (f.startsWith('tr:')) Q.forceTr = f.slice(3); else if (f !== 'own') Q.muK = Q.stK = 0;
  };
  /** Something out of a hat: [what, weight, the name it goes by]. What has been seen already comes up less. */
  PhysPitch.prototype.draw = function (l) { const n = this.seen || {}, w = l.map((x) => x[1] / (1 + 3 * (n[x[2] || x[0]] || 0))); let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let k = 0; k < l.length; k++) if ((r -= w[k]) <= 0) return l[k][0]; return l[0][0]; };
  const FROM = [['', 6, '-'], ['wall', 3, 'wallair'], ['ceil', 1.5, 'ceiling'], ['pop', 1.5, 'groundpop']], CARRIES = [['', 9, '-'], ['snapcarry', 2], ['knifecarry', 2], ['invcarry', 2], ['switchcarry', 1.5], ['pendcarry', 1.5], ['slowcarry', 1.5], ['helicarry', 1], ['tornado', 1]],
    RESETS = [['plain', 2, 'flipreset'], ['arsenalreset', 2], ['overreset', 2], ['barrelreset', 2], ['twistreset', 2], ['stallreset', 2], ['heli', 2, 'helireset'], ['evample', 1]],
    FINS = [['back', 3, 'musty'], ['side', 2, 'airside'], ['front', 1, '-'], ['show:twister', 3, 'twister'], ['show:helix', 3, 'helix'], ['show:loop', 3, 'loop'], ['show:carousel', 3, 'carousel'], ['show:hesi', 2, 'hesi'], ['ch:maktuf', 2, 'maktuf'], ['ch:murie', 2, 'murie'], ['ch:shay', 2, 'shay'], ['ch:stallreset', 1, 'stallreset'], ['ch:cabbage', 1, 'cabbage'], ['ch:jakze', 1, 'jakze'], ['ch:tko', 1, 'tko'], ['ch:rapid', 1, 'rapid'], ['tr:airstall', 1.5, 'airstall'], ['tr:mustypop', 1.5, 'mustypop'], ['own', 1, '-']];
  PhysPitch.prototype.resetGoal = function (side, ms, tA, tB) {
    const end = Date.now() + ms, phys = this.phys, H = this.hunt && this.hunt.side === side ? this.hunt : (this.hunt = { side, st: 0, ms: 0 }), t00 = Date.now(), R = (a, b) => a + Math.random() * (b - a); this.trial = this.trial || {};
    while (Date.now() < end) {
      if (H.st === 0) { if (this.free) { const from = this.draw(FROM); this.cook({ from, att: from ? '' : this.draw(CARRIES), rs: this.draw(RESETS), fin: '' }); } H.deep = 0; this.oneDay(); this.game = PhysPitch.newGameRecord(tA, tB); this.simT = 100; this.reels = []; H.i = this.resetAttack(side); H.n = 0; H.st = 1; { const V = this.plan, N = this.bots[H.i].mechN || {}; H.had = V.att ? N[V.att] || 0 : 0; } }
      const b = this.bots[H.i];
      if (H.st === 1) { // up to the reset
        for (let k = 0; k < 60 && H.st === 1; k++) {
          const V = this.plan, Q = global.RLBots.P; if (V.from === 'pop' ? H.n === 60 : H.n < 7) { if (V.from !== 'pop' || !b.carry) b.carry = { t: 0, plan: 'reset' }; b.aer = b.seq = null; } H.n++; this.simT += TICK;
          Q.flipReset = V.att && !(b.mechN && b.mechN[V.att] > H.had) && H.n < 260 ? 0 : 1; // (first the way of carrying it, then the reset)
          if (this.tick() || H.n > (V.att || V.from ? 440 : 300) || (this.touches.length && this.touches[this.touches.length - 1].side !== side)) { H.st = 0; break; }
          const q = (this.rst || [])[H.i], S = this.nextS || phys.read(), d = (5120 * b.sign - S.ball.p[1]) * b.sign;
          if (q && !q.f && S.tick > q.on) { if (d < 1500 || d > 6200) { H.st = 0; break; } this.bots.forEach((x) => { delete x.think; }); H.snap = this.keep(S, b); H.m = 0; H.st = 2; }
        }
      } else if (H.st === 2) { // a finish
        if (H.m++ > 26) { H.st = 0; continue; } if (this.free) this.cook(Object.assign({}, this.plan, { fin: this.draw(H.deep ? FINS.slice(0, 8) : FINS) })); this.back(H.snap, H.i); H.n = 0; H.wait = R(0.04, 1.1); { const f = this.plan.fin || ''; H.own = /^(ch|tr):|^own$/.test(f) || (!f && Math.random() < 0.3); H.show = f.startsWith('show:') ? f.slice(5) : null; H.way = /^(back|side|front)$/.test(f) ? f : null; } H.fl = 0; H.st = 3;
      } else {
        const P = global.RLBots.P, was = P.fsFrom; let over = false;
        for (let k = 0; k < 60 && H.st === 3; k++) {
          const S = this.nextS || phys.read(), c = S.cars[H.i], q = (this.rst || [])[H.i]; H.n++;
          if (H.show && !H.fl && H.n > H.wait * 60) { H.fl = H.n; b.carry = b.aer = null; b.seq = { kind: 'airshow', t: 0, way: H.show, k: H.show === 'carousel' || H.show === 'hesi' ? 1 : [1, 0.8, 0.62, 0.5][Math.floor(Math.random() * 4)], flip: 1, dir: Math.random() < 0.5 ? 1 : -1 }; }
          else if (!H.own && !H.fl && H.n > H.wait * 120) { // the flip: mostly toward the goal, with the ball somewhere near that way
            const f = c.f, l = Math.hypot(f[0], f[1]) || 1, F = [f[0] / l, f[1] / l], g = Math.atan2(5120 * b.sign - S.ball.p[1], R(-500, 500) - S.ball.p[0]) + (Math.random() < 0.7 ? R(-0.7, 0.7) : R(-3.1, 3.1)), W = [Math.cos(g), Math.sin(g)], fx = W[0] * F[0] + W[1] * F[1], rx = -W[0] * F[1] + W[1] * F[0];
            if (H.way && H.way !== (fx < -0.6 ? 'back' : Math.abs(rx) > 0.8 ? 'side' : 'front')) { if (H.n > 190) { H.st = 2; break; } } else {
            H.fl = H.n; b.carry = b.aer = null; b.seq = { kind: 'airflip', t: 0, fx, rx }; b.resetFlipT = S.tick / 120; b.resetN = b.airResets || 1; b.resetBack = fx < -0.6; b.resetSide = Math.abs(rx) > 0.8; if (b.resetSide) b.will('airside', 0.4); if (b.resetBack && b.resetSty !== 'arsenalreset') b.will('musty', 0.4); if (b.resetSty === 'arsenalreset') b.will('purple', 0.4); }
          }
          this.simT += TICK; P.fsFrom = H.own ? was : 0; try { over = this.tick(); } finally { P.fsFrom = was; }
          const goal = this.game.events.find((e) => e.type === 'goal');
          if (over || goal) { const hit = (this.reels || []).find((x) => x.event.side === side && x.event.facts.reset && x.event.facts.foes && PhysPitch.hasReset(x.event) && x.event.facts.mech.length > 1); if (hit && !this.fresh(hit.event, H.ms || 0)) { H.st = Math.random() < 0.3 ? 0 : 2; break; } if (hit) { H.ms = 0; H.st = 0; this.oneDay(); return hit; } H.st = 2; break; }
          { const A2 = this.nextS || phys.read(); if (q && q.n > H.snap.n[H.i] && !q.f && A2.tick > q.on && H.deep < 2) { H.snap = this.keep(A2, b); H.m = 0; H.deep++; H.st = 2; if (!this.free) this.plan = Object.assign({}, this.plan, { got: this.plan.fin, fin: '' }); break; } } // (another reset: from here on that is where the finish starts)
          const A = this.nextS || phys.read(), T = this.touches[this.touches.length - 1]; // no use going on: the ball lost, the flip gone past it, or a shot that is not on
          if ((T && T.side !== side) || H.n > 420 || !q || (q.f && !q.h && A.tick - q.f > 70) || (q.h && A.tick - q.h > 14 && H.n % 6 === 0 && !this.pathIn(side))) H.st = 2;
        }
      }
    }
    H.ms += Date.now() - t00;
    return null;
  };
  /** Is it something else than what there has been? The longer it takes, the less he insists. */
  PhysPitch.prototype.fresh = function (e, ms) {
    if (!this.free) return this.asked(e); if (!this.seen) return true; const m = e.facts.mech.filter((k) => k !== 'airdribble'), all = e.facts.mech.slice().sort().join('+');
    return m.some((k) => !this.seen[k]) || (ms > 2500 && !this.seen['=' + all]) || ms > 7000;
  };
  /** Did the recipe come off? */
  PhysPitch.prototype.asked = function (e) {
    const v = this.plan || {}, m = e.facts.mech, has = (k) => m.includes(k) || e.style === k, f = (v.fin || v.got || '').split(':'); if (v.from && !has({ wall: 'wallair', ceil: 'ceiling', pop: 'groundpop' }[v.from])) return false; if (v.att && !has(v.att)) return false;
    return !v.fin || f[0] === 'own' || f[0] === 'front' || (f[0] === 'back' ? has('musty') || has('purple') || has('mustyreset') : f[0] === 'side' ? has('airside') || has('sidereset') : has(f[1]));
  };
  /** Is the ball on its way into the goal that this side attacks? */
  PhysPitch.prototype.pathIn = function (side) { const g = side === 'A' ? 1 : -1; return this.phys.predict(75, 4).some((q) => g * q.p[1] > GOAL_Y + 40 && Math.abs(q.p[0]) < 893 && q.p[2] < 643); };
  /** The moment, to come back to ... */
  PhysPitch.prototype.keep = function (S, b) { return { S, simT: this.simT, reel: this.reelBuf.slice(), reelN: this.reelN, tickN: this.tickN, padEv: (this.padEv || []).slice(), padUp: (this.padUp || []).slice(), touches: this.touches.slice(), mlog: (this.mlog || []).concat(((b && b.mechQ) || []).map((k) => [this.bots.indexOf(b), k, this.simT])), flight: Object.assign({}, this.flight), skims: (this.skims || []).slice(), n: this.cars.map((k, j) => ((this.rst || [])[j] || {}).n || 0), wallAirT: b.wallAirT, log: this.cars.map((k, j) => (((this.rst || [])[j] || {}).log || []).map((x) => Object.assign({}, x))), sty: b.resetSty, heli: b.resetHeli }; };
  /** ... and back. A car that is put into the air has its flip: just what the reset gave him. */
  PhysPitch.prototype.back = function (K, i) {
    const phys = this.phys; phys.goal(); phys.fresh(); K.S.cars.forEach((c, j) => phys.setCar(j, { p: c.p, f: c.f, r: c.r, u: c.u, v: c.v, w: c.w, boost: c.boost })); phys.setBall(K.S.ball.p, K.S.ball.v, K.S.ball.w);
    this.simT = K.simT; this.reelBuf = K.reel.slice(); this.reelN = K.reelN; this.tickN = K.tickN; this.padEv = K.padEv.slice(); this.padUp = K.padUp.slice(); this.touches = K.touches.slice(); this.mlog = K.mlog.slice(); this.game.events = []; this.game.ga = this.game.gb = 0; this.reels = [];
    this.bots.forEach((b, j) => { b.seq = b.aer = b.drib = b.ceil = b.wall = b.pin = b.hunt = b.runTo = b.savePath = b.kplan = b.gdOn = b.pend = b.airFl = b.airFlT = b.flickT = b.flickS = b.resetFlipT = b.lastM = null; b.carry = j === i ? { t: 1, nm: 1, plan: 'reset', shF: 1 } : null; b.past = []; b.pred = null; b.mechQ = []; });
    const A = phys.read(), t = A.tick; this.flight = K.flight.y0 == null ? null : Object.assign({}, K.flight, { at: t }); this.skims = K.skims.slice(); this.rst = K.n.map((n, j) => (j === i && n ? { kept: 1, r: t, on: t, n, log: K.log[j].map((x) => Object.assign({}, x)) } : null)); this.flown = []; { const b = this.bots[i]; b.gotReset = K.n[i] ? t : 0; b.airResets = K.n[i]; b.resetSty = K.sty; b.resetHeli = K.heli; b.chT = null; b.pp = b.ch = null; } this.hidden = false; this.inGoal = 0; this.pendingShot = null; this.path = null; this.roles = null; this.pred = null; this.nextS = null; this.lastHit = A.cars.map((c) => c.hitTick); this.lastSave = this.lastDemo = null; this.sync();
  };
  PhysPitch.prototype.tryAttacks = function (side, ms, tA, tB, min) {
    const end = Date.now() + ms, T = this.trial = this.trial || { n: 0, left: 0 };
    while (Date.now() < end) {
      if (T.left <= 0) { this.game = PhysPitch.newGameRecord(tA, tB); this.simT = 100; this.reels = []; this.oneDay(); T.i = this.attack(side); T.k0 = this.phys.read().tick; T.left = 120 * 8; T.n++; }
      for (let k = 0; k < 60 && T.left > 0; k++) {
        T.left--; this.simT += TICK; const b = this.bots[T.i]; if (this.airStart && T.left > 120 * 8 - 7) { b.carry = { t: 0 }; b.aer = b.seq = null; } this.skipping = true; let over; try { over = this.tick(); } finally { this.skipping = false; }
        if (over || this.game.events.some((e) => e.type === 'goal')) { this.oneDay(); const hit = (this.reels || []).find((x) => x.event.side === side &&  x.event.facts && x.event.facts.mech.length >= (min || 2) && x.reel.frames.length > (min === 1 ? 45 : 84)); T.left = 0; this.reels = []; if (hit) return hit; }
        else if (T.left < 120 * 7.4 && this.touches.length && this.touches[this.touches.length - 1].side !== side) T.left = 0; // lost the ball
        else { const S = this.nextS || this.phys.read(), c = S.cars[T.i]; if (T.left < 120 * 5.8 && S.tick - Math.max(c.hitTick, T.k0 || 0) > 260) T.left = 0; } // or let it go
      }
    }
    return null;
  };
  PhysPitch.prototype.coast = function () {};

  /**
   * Play the rest of a game at full speed with nothing drawn (skip game / reveal result): returns when the game is over
   * (5:00, or the overtime goal). The events land in the game record as usual.
   */
  PhysPitch.prototype.playOut = function (game, fromT) { this.playStart(game, fromT); while (!this.playSome(1e9)) { /* all at once */ } return true; };
  /** The same in slices (so the page stays responsive): playStart once, then playSome(ticks) until it returns true. */
  PhysPitch.prototype.playStart = function (game, fromT) {
    if (!this.ready) return false;
    this.game = game; this.simT = fromT; if (this.hidden) this.kickoff();
    return true;
  };
  PhysPitch.prototype.playSome = function (maxTicks) { this.skipping = true; try { return this.playOn(maxTicks); } finally { this.skipping = false; } }; // (nobody is watching: not for the log)
  PhysPitch.prototype.playOn = function (maxTicks) {
    const game = this.game;
    if (game.ot && game.otTime < 1e5) { this.sync(); return true; } // overtime already won (skipped during the celebration): it is over
    for (let n = 0; n < maxTicks; n++) {
      if (this.simT >= 300 && !game.ot && game.ga === game.gb) { game.ot = true; game.otTime = 1e6; }
      if (this.simT >= 300 && !game.ot) { this.sync(); return true; }
      this.simT += TICK;
      if (this.tick()) { if (game.ot) { if (game.otTime > 1e5) game.otTime = Math.max(0.01, this.simT - 300); this.sync(); return true; } this.kickoff(); }
    }
    return false;
  };

  /** A fresh game record for a physics game, in the engine's format. */
  PhysPitch.newGameRecord = function (teamA, teamB) {
    const ps = [];
    [[teamA, 'A'], [teamB, 'B']].forEach(([t, side]) => t.players.slice(0, 3).forEach((p) => ps.push({ name: p.name, team: t.id, side, g: 0, a: 0, sv: 0, sh: 0, dm: 0, score: 0 })));
    return { ga: 0, gb: 0, ot: false, otTime: 0, events: [], pstats: ps, phys: true };
  };
  /** Can this browser run it? */
  PhysPitch.available = function () { return typeof WebAssembly === 'object' && typeof global.RocketSimWasm === 'function' && !!global.RLPhys && !!global.RLBots; };

  /**
   * RLAheadPitch - a watched physics game, played a few seconds ahead of what is shown. To the app it is a RLPhysPitch like any other (the same fields and functions);
   * inside another one runs in front and what it does waits in line. That leaves time to do something about a goal before anybody has seen it: a plain one is taken
   * back a few seconds and played again, for real, a number of times. When the same side scores a special one, that is what happens; otherwise it stays as it was.
   * So who scores and how often is not touched, only how.
   */
  const LEAD = 1440, SNAP = 20, DARE = { mindFl: 99, mindAir: 99, mindRs: 99, mindLate: 99, mindNear: 420, mindMany: 8, carryShare: 1, aerInv: 0.8, crNew: 0.9, rsNew: 1, wallUp: 1, dbPop: 0.7 }, /* (what the players are like when a goal is played again: they look at every chance they get, and dare) */ RUN = 0, AGAIN = 1, OVER = 2;
  function AheadPitch(canvas, teamA, teamB) {
    Base.call(this, canvas, teamA, teamB);
    this.physics = true; this.ready = false; this.failed = false; this.simT = 0; this.touches = []; this.game = null; this.kickoffPhase = true; this.kickT = 0; this.bots = null; this.seg = 0; this.shown = 0; this.reels = [];
    this.P = new PhysPitch(null, teamA, teamB); this.P.quiet = false; this.own = [teamA, teamB]; this.seen = {}; this.tried = 0; this.better = 0; const self = this; this.phys = { read: () => self.nextS || self.P.phys.read() };
    if (global.RLStats) this.P.cars.forEach((k, i) => { this.cars[i].icon = k.icon; });
  }
  AheadPitch.prototype = Object.create(PhysPitch.prototype); AheadPitch.prototype.constructor = AheadPitch;
  Object.defineProperty(AheadPitch.prototype, 'ready', { get() { if (this.P && this.P.ready && !this.F) { this.bots = this.P.bots; this.restart(); this.nextS = this.F[0] ? this.F[0].S : null; this.sync(); } return !!(this.P && this.P.ready); }, set() { /* (it is ready when the one inside is) */ } });
  Object.defineProperty(AheadPitch.prototype, 'failed', { get() { return !!(this.P && this.P.failed); }, set() { /* the same */ } });
  /** A game from its first kickoff. */
  AheadPitch.prototype.restart = function () {
    const P = this.P; P.game = PhysPitch.newGameRecord(this.own[0], this.own[1]); P.reels = []; P.simT = 0; P.kickoff(); this.F = []; this.at = 0; this.snaps = []; this.st = RUN; this.now = 0; this.seg = 0; this.hidden = false; this.inGoal = 0; this.fresh = true; this.nextS = null; this.simT = 0; this.go(1);
  };
  /** The line: frames F, of which the first is number `at` since the game began. One tick more of the game in front. */
  AheadPitch.prototype.one = function (into) {
    const P = this.P, G = P.game, ev = G.events.length, ml = (P.mlog || []).length ? P.mlog[P.mlog.length - 1] : null; P.simT += TICK; const goal = P.tick(), S = P.nextS || P.phys.read();
    const f = { S, t: P.simT, g: this.now, k: P.lastTouch ? P.cars.indexOf(P.lastTouch) : -1, goal, ph: P.kickoffPhase, sig: P.cars.map((k) => k.sig) }; if (G.events.length > ev) { f.ev = G.events.slice(ev); f.sc = [G.ga, G.gb]; } if (G.events.length > ev || this.dirty !== this.sum(G)) { this.dirty = this.sum(G); f.ps = G.pstats.map((p) => Object.assign({}, p)); }
    if (goal && P.reels.length) f.reel = P.reels[P.reels.length - 1]; if (P.mlog && P.mlog.length && P.mlog[P.mlog.length - 1] !== ml) f.ml = P.mlog.slice(P.mlog.indexOf(ml) + 1).map((x) => x[1]); into.push(f); return f;
  };
  AheadPitch.prototype.sum = (G) => { let n = 0; for (const p of G.pstats) n += p.score + p.sh * 7 + p.sv * 13 + p.dm * 17 + p.g * 19 + p.a * 23; return n; };
  /** Plays on in front: n ticks at least, then as long as there is time (ms) and the line is not full. */
  AheadPitch.prototype.go = function (n, ms) { const Q = global.RLBots.P; const mo = Q.mindOn; if (this.skipping) Q.mindOn = 0; try { this.ahead(n, ms, Q); } finally { this.dare(false, Q); Q.mindOn = mo; } };
  AheadPitch.prototype.dare = function (on, Q) { if (on === !!this.dares) return; if (on) { this.dares = {}; for (const k in DARE) { this.dares[k] = Q[k]; Q[k] = DARE[k]; } } else { for (const k in this.dares) Q[k] = this.dares[k]; this.dares = null; } };
  AheadPitch.prototype.ahead = function (n, ms, Q) {
    const end = Date.now() + (ms || 0); let k = 0; if (!this.F || !this.P.ready) return;
    while (this.st !== OVER && (k < n || (ms && Date.now() < end && (this.st === AGAIN || this.F.length < LEAD)))) {
      k++; this.dare(this.st === AGAIN, Q); if (this.st === AGAIN) { this.retry(n > 0 && k <= n); continue; }
      const P = this.P, G = P.game, f = this.one(this.F), c = f.S.cars;
      if (!this.skipping && this.F.length % SNAP === 0 && !f.goal && !f.ph && !c.some((q) => q.demoed || (!q.onGround && (q.hasFlipped || q.hasDoubleJumped)))) this.snaps.push(this.mark(this.at + this.F.length));
      if (f.goal) { const e = f.ev[f.ev.length - 1]; if (!this.plain(e, true) || !this.goBack(e, n > 0 && !ms)) this.settled(f); }
      else if (P.simT >= 300 - TICK / 2 && !G.ot) { if (G.ga === G.gb) { G.ot = true; G.otTime = 1e6; this.next(); } else this.st = OVER; }
    }
  };
  /** The goal stands: on from the next kickoff, or the game is over. */
  AheadPitch.prototype.settled = function (f) { const G = this.P.game, e = f.ev[f.ev.length - 1]; this.plain(e, false); if (G.ot) this.st = OVER; else { this.st = RUN; this.next(); } };
  AheadPitch.prototype.next = function () { this.snaps = []; this.now++; this.P.kickoff(); };
  /** Nothing special about this goal? What was special once in this match is less so the next time. count off: it stands, remember it. */
  AheadPitch.prototype.plain = function (e, ask) {
    const m = (e.facts.mech || []).filter((k) => k !== 'airdribble' || !this.seen.airdribble); if (!ask) { (e.facts.mech || []).forEach((k) => { this.seen[k] = (this.seen[k] || 0) + 1; }); return false; }
    return !e.facts.foes || !m.some((k) => !this.seen[k]);
  };
  AheadPitch.prototype.mark = function (n) { const P = this.P, G = P.game; return { n, evs: G.events.slice(), S: P.nextS || P.phys.read(), t: P.simT, ga: G.ga, gb: G.gb, ev: G.events.length, ps: G.pstats.map((p) => Object.assign({}, p)), touches: P.touches.slice(), last: P.lastTouch, reel: P.reelBuf.slice(), reelN: P.reelN, tickN: P.tickN, padEv: (P.padEv || []).slice(), padUp: (P.padUp || []).slice(), mlog: (P.mlog || []).slice(), rn: P.reels.length, ot: G.ot }; };
  /** Takes it back, if there is something in line that has not been shown yet. */
  AheadPitch.prototype.goBack = function (e, hurry) {
    if (hurry || this.skipping || AheadPitch.off) return false; const P = this.P, l = this.snaps.filter((q) => q.n > this.at + 100 && e.t - q.t > 0.9 && e.t - q.t < 8); if (!l.length) return false;
    this.job = { e, l, hot: [], n: 0, was: this.F, mark: this.mark(0), ev: P.game.events.slice(), hidden: P.hidden, inGoal: P.inGoal, T: null, reels: P.reels.slice() }; this.st = AGAIN; return true;
  };
  /** One tick of trying again. */
  AheadPitch.prototype.retry = function (now) {
    const J = this.job, P = this.P, G = P.game;
    if (!J.T) { // another try, from a moment that is still to come
      J.l = J.l.filter((q) => q.n > this.at + 100); J.hot = J.hot.filter((q) => q.base > this.at + 100 && q.left > 0); if (!J.l.length || J.n >= AheadPitch.TRIES || now) return this.keepIt();
      const q = J.hot.length && Math.random() < 0.7 ? J.hot[Math.floor(Math.random() * J.hot.length)] : J.l[Math.floor(Math.random() * J.l.length)]; if (q.left) q.left--; J.n++; this.tried++; J.q = q; J.T = []; this.rewindTo(q, J.ev);
    }
    const f0 = this.one(J.T), at = J.T.length;
    if (at % 12 === 0 && at > 20 && !f0.goal && J.hot.length < 8 && !f0.S.cars.some((c) => c.demoed || (!c.onGround && (c.hasFlipped || c.hasDoubleJumped)))) { // something is on: other ways to go on from here are worth more than starting over
      const b = P.bots.find((x) => P.cars[x.i].side === J.e.side && ((x.drib && x.drib.on) || (x.carry && x.carry.t > 0.25) || x.gotReset)), y = f0.S.ball.p[1] * (J.e.side === 'A' ? 1 : -1);
      if (b && y > -1500 && (b.gotReset || !J.hot.some((q) => q.by === b.i && q.of === J.n))) { const m = this.mark(0); m.base = J.q.base || J.q.n; m.pre = (J.q.pre || []).concat(J.T); m.by = b.i; m.of = J.n; m.left = b.gotReset ? 12 : 7; m.keep = { i: b.i, carry: b.carry && { t: b.carry.t, nm: b.carry.nm, plan: 'reset', shF: 1 }, drib: b.drib && Object.assign({}, b.drib), air: b.airResets, rst: b.gotReset && P.rst[b.i] ? 1 : 0, n: P.rst[b.i] ? P.rst[b.i].n : 0, log: P.rst[b.i] ? (P.rst[b.i].log || []).map((x) => Object.assign({}, x)) : [], sty: b.resetSty }; J.hot.push(m); }
    }
    const f = f0, e = f.goal ? f.ev[f.ev.length - 1] : null, last = P.touches[P.touches.length - 1];
    if (e && e.side === J.e.side && !this.plain(e, true)) { this.F = J.was.slice(0, (J.q.base || J.q.n) - this.at).concat(J.q.pre || [], J.T); this.better++; this.job = null; this.st = RUN; this.settled(f); return; }
    if (f.goal || P.simT > J.e.t + 3 || P.simT > (G.ot ? 1e9 : 299.9) || (last && last.side !== J.e.side && P.simT - J.q.t > 1.2 && f.S.ball.v[1] * (J.e.side === 'A' ? 1 : -1) < -300)) J.T = null;
  };
  /** None of them was better: it was as it was. */
  AheadPitch.prototype.keepIt = function () {
    const J = this.job, P = this.P, G = P.game, K = J.mark; G.events = J.ev; G.ga = K.ga; G.gb = K.gb; K.ps.forEach((p, i) => Object.assign(G.pstats[i], p)); P.simT = K.t; P.reels = J.reels; P.touches = K.touches; this.F = J.was.slice(J.was.length - (J.end || J.was.length)); this.job = null; this.st = RUN; this.settled(J.was[J.was.length - 1]);
  };
  AheadPitch.prototype.rewindTo = function (q, ev) {
    const P = this.P, G = P.game, phys = P.phys; phys.goal(); phys.fresh(); q.S.cars.forEach((c, j) => phys.setCar(j, { p: c.p, f: c.f, r: c.r, u: c.u, v: c.v, w: c.w, boost: c.boost })); phys.setBall(q.S.ball.p, q.S.ball.v, q.S.ball.w);
    G.events = q.pre ? q.evs.slice() : ev.slice(0, q.ev); G.ga = q.ga; G.gb = q.gb; q.ps.forEach((p, i) => Object.assign(G.pstats[i], p)); P.simT = q.t; P.touches = q.touches.slice(); P.lastTouch = q.last; P.reelBuf = q.reel.slice(); P.reelN = q.reelN; P.tickN = q.tickN; P.padEv = q.padEv.slice(); P.padUp = q.padUp.slice(); P.mlog = q.mlog.slice(); P.reels = P.reels.slice(0, q.rn);
    P.hidden = false; P.inGoal = 0; P.kickoffPhase = false; P.pendingShot = null; P.nextS = null; P.path = null; P.roles = null; P.pred = null; P.bounces = []; P._bv = null; P.rst = []; P.flown = []; P.flight = null; P.skims = []; P._dj = [];
    P.bots.forEach((b) => { b.seq = b.aer = b.carry = b.posT = b.hunt = b.drib = null; b.ceil = b.wall = b.pin = b.pinchT = b.tapT = b.hoodT = b.wallAirT = b.gpinchT = b.savePath = b.kplan = b.gdOn = null; b.rollAt = null; b.rolled = b.airResets = 0; b.gotReset = 0; b.runTo = b.lastPl = b.pl = null; b.passAim = b.ceilT = null; b.gaveT = b.passT = b.flickT = b.flickS = b.resetFlipT = b.airFl = b.airFlT = b.lastM = b.pend = b.chT = b.pg = null; b.lastBy = null; b.mechQ = []; b.past = []; b.wantDrib = undefined; });
    P.lastHit = phys.read().cars.map((c) => c.hitTick); P.cars.forEach((k) => { k._wasDemoed = false; });
    if (q.keep) { const b = P.bots[q.keep.i], t = phys.read().tick; if (q.keep.carry) b.carry = Object.assign({}, q.keep.carry); if (q.keep.drib) { b.drib = Object.assign({}, q.keep.drib, { on: t / 120 - 0.3, at: t / 120, saw: 0 }); b.wantDrib = true; } if (q.keep.rst) { b.gotReset = t; b.airResets = q.keep.air; b.resetSty = q.keep.sty; P.rst[b.i] = { r: t, on: t, n: q.keep.n, log: q.keep.log.map((x) => Object.assign({}, x)) }; } } // (he goes on with what he was doing)
  };
  /* ---- the side that is shown ---- */
  /** A tick of what is shown: the next one in line (js/rewatch.js records these). True: a goal. */
  AheadPitch.prototype.tick = function () {
    if (this.st === AGAIN && (!this.F.length || this.job.l.every((q) => q.n <= this.at + 60))) this.keepIt(); // (it is about to be shown: no more trying)
    if (!this.F.length) this.go(1); let f = this.F[0]; if (!f || f.g !== this.seg) return false; this.F.shift(); this.at++; if (this.job) this.job.was = this.F; this.fresh = false;
    this.nextS = f.S; this.simT = f.t; this.kickoffPhase = f.ph; if (f.k >= 0) this.lastTouch = this.cars[f.k]; f.sig.forEach((x, i) => { this.cars[i].sig = x; }); const g = this.game;
    if (g) { if (f.ev) { f.ev.forEach((e) => g.events.push(e)); [g.ga, g.gb] = f.sc; } if (f.ps) f.ps.forEach((p) => { const q = g.pstats.find((x) => x.name === p.name && x.side === p.side); if (q) Object.assign(q, { g: p.g, a: p.a, sv: p.sv, sh: p.sh, dm: p.dm, score: p.score }); }); if (f.goal && g.ot) g.otTime = Math.max(0.01, f.t - 300); }
    if (f.ml && global.RLMechLog && !this.skipping && this.cv) f.ml.forEach((k) => global.RLMechLog(k)); if (f.reel) this.reels.push(f.reel);
    if (f.goal) { this.hidden = true; this.inGoal = f.ev[f.ev.length - 1].side === 'A' ? 1 : -1; } return !!f.goal;
  };
  AheadPitch.prototype.sync = function () { if (this.nextS || (this.P && this.P.ready)) PhysPitch.prototype.sync.call(this); };
  AheadPitch.prototype.update = function (t, dt, game, frozen) {
    if (!this.ready) return; if (game && game.phys) this.setGame(game); { const w = performance.now(), since = Math.min(100, w - (this.wall || w)); this.wall = w; this.go(0, Math.max(5, Math.min(34, since * (frozen ? 0.5 : 0.4)))); } // (a good third of the time there is, however fast the pictures come) if (frozen || this.hidden) { this.simT = t; return; }
    const n = Math.max(0, Math.min(this.maxTicks || 480, Math.round((t - this.simT) / TICK))); for (let k = 0; k < n; k++) if (this.tick()) break; this.sync();
  };
  AheadPitch.prototype.setGame = function (g) { if (g === this.game) return; this.game = g; if (!this.fresh || !this.F) this.restart(); };
  AheadPitch.prototype.kickoff = function () {
    if (!this.ready) return; if (this.fresh && !this.hidden) { this.nextS = this.F[0] && this.F[0].S; this.sync(); return; } // (not a tick shown yet: this is that kickoff)
    if (this.st === AGAIN) this.keepIt(); while (this.F.length && this.F[0].g === this.seg) { this.F.shift(); this.at++; } this.seg++; this.hidden = false; this.inGoal = 0; if (!this.F.length) this.go(1); if (this.F[0] && this.F[0].g === this.seg) { this.nextS = this.F[0].S; this.sync(); }
  };
  AheadPitch.prototype.newGame = function () { if (this.ready) { this.game = null; this.restart(); this.nextS = this.F[0].S; this.sync(); } };
  AheadPitch.prototype.playStart = function (game, fromT) { if (!this.ready) return false; this.setGame(game); this.simT = fromT; if (this.hidden) this.kickoff(); return true; };
  AheadPitch.prototype.playSome = function (maxTicks) { this.skipping = true; this.P.skipping = true; try { return this.playOn(maxTicks); } finally { this.skipping = false; this.P.skipping = false; } };
  AheadPitch.prototype.playOn = function (maxTicks) {
    const g = this.game; if (this.st === AGAIN) this.keepIt(); if (g.ot && g.otTime < 1e5) { this.sync(); return true; }
    for (let n = 0; n < maxTicks; n++) {
      if (this.simT >= 300 - TICK / 2 && !g.ot) { if (g.ga !== g.gb) { this.sync(); return true; } g.ot = true; g.otTime = 1e6; this.kickoff(); }
      if (this.tick()) { if (g.ot) { this.sync(); return true; } this.kickoff(); } else if (!this.F.length && this.st === OVER) { this.sync(); return true; }
    }
    return false;
  };
  AheadPitch.TRIES = 70; global.RLAheadPitch = AheadPitch;

  /** Moves as one text: a move that comes twice is named once, with how often (Flip reset x2). */
  PhysPitch.moves = (l, name) => l.filter((k, i) => l.indexOf(k) === i).map((k) => { const n = l.filter((x) => x === k).length; return name(k) + (n > 1 ? ' ×' + n : ''); }).join(' + ');
  PhysPitch.MECH = MECH; PhysPitch.PASSES = PASSES; PhysPitch.GOALS = GOALS; PhysPitch.SAVES = SAVES;
  global.RLPhysPitch = PhysPitch;

  /**
   * RLReelPitch - plays back a recorded physics goal (the frames RLPhysPitch keeps): the same fields as RLPitch for the
   * 3D view, moved by the recording instead of a simulation. update(t) shows the moment t seconds into the clip.
   */
  function ReelPitch(canvas, teamA, teamB, reel) {
    Base.call(this, canvas, teamA, teamB);
    this.physics = true; this.reel = reel; this.duration = (reel.frames.length - 1) / reel.fps;
    this.show(0);
  }
  ReelPitch.prototype = Object.create(Base.prototype);
  ReelPitch.prototype.constructor = ReelPitch;
  ReelPitch.prototype.show = function (t) {
    const R = this.reel, F = R.frames, x = Math.max(0, Math.min(F.length - 1, t * R.fps)), i = Math.min(F.length - 2, Math.floor(x)), w = x - i, a = F[i], b = F[i + 1] || a;
    const L = (k) => a[k] + (b[k] - a[k]) * w, nv = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const ball = this.ball, dt = 1 / R.fps;
    ball.vx = (b[0] - a[0]) / dt; ball.vy = (b[1] - a[1]) / dt; ball.vz = (b[2] - a[2]) / dt; ball.x = L(0); ball.y = L(1); ball.z = L(2);
    this.cars.forEach((k, j) => {
      if (j >= R.n) return;
      const o = 3 + j * 10, f = nv([L(o + 3), L(o + 4), L(o + 5)]), u = nv([L(o + 6), L(o + 7), L(o + 8)]);
      const vx = (b[o] - a[o]) / dt, vy = (b[o + 1] - a[o + 1]) / dt;
      k.x = L(o); k.y = L(o + 1); k.z = L(o + 2); k.vz = (b[o + 2] - a[o + 2]) / dt; k.v = Math.hypot(vx, vy); k.hd = Math.atan2(f[1], f[0]);
      const flags = a[o + 9]; k.boosting = !!(flags & 1); if (R.boost) { const ba = a[o + 9] >> 2, bb = b[o + 9] >> 2; k.boost = Math.round(ba + (bb - ba) * w); } // the amount rides in the flags (older recordings have none) k.dead = flags & 2 ? 1 : 0; k.air = k.z > 40; k.wall = Math.abs(u[2]) < 0.7 && !k.air;
      k.rot = { f, u }; k.roll = 0; k.flip = null; k.nose = null;
    });
  };
  ReelPitch.prototype.update = function (t) {
    this.simT = t; this.show(t);
    // the pads as they were: each one's latest pickup so far and the cooldown left (older recordings have none)
    const P = this.reel.pads;
    if (P && this.pads) this.pads.forEach((p, i) => { let left = 0; P.forEach((x) => { if (x[0] === i && x[1] <= t) left = Math.max(0, x[2] - (t - x[1])); }); p.t = left > 0 ? Math.max(0.01, left) : 0; });
  };
  global.RLReelPitch = ReelPitch;
})(typeof window !== 'undefined' ? window : globalThis);
