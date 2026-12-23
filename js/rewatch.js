/*
 * RLRewatch - watching a finished series (again). The result is fixed: score, scorers, assists and the time of every
 * goal are the ones of the record. How it looks on the pitch comes from one of two places:
 *   - a series that was watched live was recorded (30 pictures a second, kept in the browser): it plays exactly as it was
 *   - for any other series the bots play it out now, on the real physics, one scene at a time from kickoff to goal. A scene
 *     has to end with a goal at the recorded moment, so when one falls too early (or not at all) the play is taken back a
 *     few seconds and goes on differently. Field and players are then turned so that the right player scores; the clock of
 *     a scene runs a touch faster or slower to land on the exact second. Scenes are made ahead while the match is watched.
 */
(function (global) {
  'use strict';
  const FPS = 30, TICK = 1 / 120, BLOCK = 10;
  const Base = global.RLPitch, Phys = () => global.RLPhysPitch;

  /* ================= storage (IndexedDB; this visit only where the browser has none) ================= */
  const mem = {}; let dbp = null;
  const db = () => (dbp = dbp || new Promise((res) => { try { const r = global.indexedDB.open('rlsim-rewatch', 1); r.onupgradeneeded = () => { r.result.createObjectStore('rec'); r.result.createObjectStore('events'); }; r.onsuccess = () => res(r.result); r.onerror = r.onblocked = () => res(null); } catch (e) { res(null); } }));
  const tx = (store, mode, f) => db().then((d) => new Promise((res) => { if (!d) return res(f(null)); try { const t = d.transaction(store, mode), o = t.objectStore(store), q = f(o); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => res(undefined); } catch (e) { res(undefined); } }));
  const put = (store, key, v) => tx(store, 'readwrite', (o) => { if (!o) { mem[store + key] = v; return null; } return o.put(v, key); });
  const get = (store, key) => tx(store, 'readonly', (o) => (o ? o.get(key) : { result: mem[store + key] })).then((v) => (v && v.result !== undefined && !v.games && !v.json ? v.result : v));
  const del = (store, key) => tx(store, 'readwrite', (o) => { if (!o) { delete mem[store + key]; return null; } return o.delete(key); });
  const keys = (store) => tx(store, 'readonly', (o) => (o ? o.getAllKeys() : { result: Object.keys(mem).filter((k) => k.startsWith(store)).map((k) => k.slice(store.length)) })).then((v) => (Array.isArray(v) ? v : (v && v.result) || []));

  /* ================= recording ================= */
  const KEEP = 10; // recordings kept (about a megabyte a game)
  const pack = (out, fr) => { for (let i = 0; i < 3; i++) out.push(fr[i]); for (let o = 3; o < fr.length; o += BLOCK) { out.push(fr[o], fr[o + 1], fr[o + 2]); for (let i = 3; i < 9; i++) out.push(Math.round(fr[o + i] * 100)); out.push(fr[o + 9]); } };
  /** The pads taken since the last picture: [pad, seconds into the scene, cooldown]. */
  const padEdges = (P, A, S, t) => { if (!P.padMap || !A.pads) return; const was = S.up; S.up = P.padMap.map((j, i) => { const q = A.pads[j], up = !q || q.active; if (!up && (!was || was[i] !== false)) S.pads.push([i, Math.round(t * 10) / 10, Math.round(q.cooldown * 10) / 10]); return up; }); };
  /** Records everything a live physics pitch plays, scene by scene (a scene runs from a kickoff to the next). */
  function record(P) {
    const segs = []; let cur = null; const kick = P.kickoff;
    P.kickoff = function () { cur = null; return kick.apply(this, arguments); };
    P.onFrame = (fr, A) => { if (!cur || cur.game !== P.game) { cur = { game: P.game, t0: P.simT - 1 / FPS, w: fr.length, d: [], pads: [] }; segs.push(cur); } pack(cur.d, fr); padEdges(P, A, cur, P.simT - cur.t0); };
    P.recording = segs;
  }
  const sign = (res) => res.sa + '-' + res.sb + '|' + res.games.map((g) => g.events.filter((e) => e.type === 'goal').map((e) => e.side + Math.round(e.t * 10)).join('')).join('/');
  /** Keeps the recording of a series just finished: key = which series it was. */
  function keep(key, segs, res) {
    if (!segs || !segs.length) return Promise.resolve();
    const games = res.games.map((g) => segs.filter((s) => s.game === g && s.d.length > s.w * 5).map((s) => ({ t0: s.t0, w: s.w, n: s.d.length / s.w, d: Int16Array.from(s.d), pads: s.pads })));
    if (games.some((x) => !x.length)) return Promise.resolve(); // not the whole of it
    return put('rec', key, { at: Date.now(), sig: sign(res), games }).then(() => keys('rec')).then(async (ks) => { if (ks.length <= KEEP) return; const l = []; for (const k of ks) { const r = await get('rec', k); l.push([k, (r && r.at) || 0]); } l.sort((a, b) => b[1] - a[1]); for (const [k] of l.slice(KEEP)) await del('rec', k); });
  }
  const find = (key, res) => get('rec', key).then((r) => (r && r.sig === sign(res) ? r : null)).catch(() => null);

  /* ================= making a scene ================= */
  /** One hidden physics match that plays scenes to order. */
  function Maker(A, B) { this.P = new (Phys())(null, A, B); this.na = Math.min(3, A.players.length); this.job = null; }
  /** need: { d: seconds, goal: { side, scorer, assist } or null } */
  Maker.prototype.start = function (need) {
    const P = this.P, J = (this.job = { need, d: [], pads: [], snaps: [], t: 0, tries: 0, back: 0, done: false, w: 3 + P.cars.length * BLOCK, deep: 3 });
    P.game = { ga: 0, gb: 0, ot: false, otTime: 0, events: [], pstats: [], phys: true }; P.simT = 0; P.kickoff();
    P.onFrame = (fr, A) => { pack(J.d, fr); padEdges(P, A, J, P.simT); if (J.d.length / J.w % 15 === 0 && !A.cars.some((c) => c.demoed) && P.simT > 3) { J.snaps.push({ t: P.simT, n: J.d.length, S: A, g: [P.game.ga, P.game.gb] }); } };
  };
  /** Takes the play back at least `sec` seconds and lets it go on differently. False when it can't (then: from the kickoff). */
  Maker.prototype.rewind = function (to) {
    const P = this.P, J = this.job; let s = null; while (J.snaps.length && (s = J.snaps.pop()).t > to) s = null;
    J.tries++;
    if (!s) { const n = J.need, k = J.tries; this.start(n); this.job.tries = k; return; }
    J.d.length = s.n; J.pads = J.pads.filter((x) => x[1] <= s.t); J.up = null;
    const q = (x) => x + (Math.random() - 0.5) * 24; // (a hair's breadth on the ball is enough for another course of events)
    s.S.cars.forEach((c, i) => P.phys.setCar(i, { p: c.p, f: c.f, r: c.r, u: c.u, v: c.v, w: c.w, boost: c.boost })); P.phys.setBall(s.S.ball.p, [q(s.S.ball.v[0]), q(s.S.ball.v[1]), s.S.ball.v[2]]); P.phys.goal();
    P.simT = s.t; P.game.events = P.game.events.filter((e) => e.t <= s.t && e.type !== 'goal'); [P.game.ga, P.game.gb] = s.g; P.touches = P.touches.filter((x) => x.t <= s.t); P.pendingShot = null; P.hidden = false; P.inGoal = 0; P.nextS = null; P.path = null; P.roles = null; P.kickoffPhase = false;
    P.bots.forEach((b) => { b.seq = null; b.aer = null; b.carry = null; b.posT = null; }); P.lastHit = P.phys.read().cars.map((c) => c.hitTick);
    const up = P.phys.read().pads; if (P.padMap && up) J.up = P.padMap.map((j) => !up[j] || up[j].active);
  };
  /** Works on the scene for up to ms milliseconds; true when it is finished (this.job.scene). */
  Maker.prototype.work = function (ms) {
    const P = this.P, J = this.job; if (!J || J.done) return true; if (!P.ready) return false;
    const end = performance.now() + ms, N = J.need, lo = N.d * (N.rush ? 0.8 : 0.88), hi = N.d * (N.rush ? 1.24 : 1.16) + 1; // (rush: it is being waited for)
    do {
      const j = this.job; let goal = false;
      for (let i = 0; i < 24 && !goal; i++) { P.simT += TICK; goal = P.tick(); if (!N.goal && P.simT >= N.d) break; if (N.goal && P.simT > hi && j.tries < 14) break; }
      if (!N.goal) { if (goal) { this.rewind(P.simT - 2.5 - Math.min(5, this.job.tries * 0.5)); continue; } if (P.simT >= N.d) return this.finish(null); continue; }
      if (goal) {
        const e = P.game.events.filter((x) => x.type === 'goal').pop(), T = P.simT, a = e && P.cars.findIndex((k) => k.name === e.scorer && k.side === e.side);
        const fits = T >= lo && T <= hi, own = a < 0 || !e, pass = !!(e && e.assist) === !!N.goal.assist;
        const at = j.d.length - j.w; if ((at < 0 || Math.abs(j.d[at]) < 4850 || Math.abs(j.d[at + 1]) > 1000) && j.tries < 60) { this.rewind(Math.max(0, T - 1)); continue; } // the last picture has to show the ball at the goal
        if (own && j.tries < 30) { this.rewind(T - 3); continue; }
        if (fits && (pass || j.tries >= (N.rush ? 2 : 5))) return this.finish(e);
        if (j.tries >= (N.d < 14 ? 16 : 26) && T >= lo * 0.75) return this.finish(e); // near enough (a short scene may start a little into the play)
        if (T < lo) { this.rewind(Math.max(0, T - 2.5 - Math.min(6, j.tries * 0.4))); continue; }
        this.rewind(lo - 1 - (j.tries % 4)); continue;
      }
      if (P.simT > hi && j.tries < 14) this.rewind(Math.max(3, lo - 2 - (j.tries % 5) * 1.5)); // nobody scored in time: again from shortly before
      else if (P.simT > N.d * 1.16 + 90) { this.start(N); this.job.tries = 6; }
    } while (performance.now() < end);
    return false;
  };
  Maker.prototype.finish = function (e) {
    const P = this.P, J = this.job; J.done = true; P.onFrame = null;
    J.scene = { w: J.w, n: J.d.length / J.w, d: Int16Array.from(J.d), pads: J.pads, len: J.d.length / J.w / FPS, events: P.game.events.filter((x) => x.type !== 'goal'), goal: e, tries: J.tries, simmed: P.simT };
    return true;
  };

  /* ================= the player ================= */
  /**
   * Stands in for RLPitch: the same fields and calls, moved by scenes. games: copies of the record's games (the player puts
   * the saves and demos of the scenes it makes into them); rec: the recording, or null to have the scenes made.
   */
  function RewatchPitch(canvas, A, B, games, rec) {
    Base.call(this, canvas, A, B); this.physics = true; this.ready = true; this.simT = 0; this.games = games; this.gi = 0; this.si = 0;
    const n = this.cars.length; this.na = this.cars.filter((k) => k.side === 'A').length; this.straight = this.cars.map((_, i) => i);
    this.far = this.pads ? this.pads.map((p) => this.pads.findIndex((q) => Math.abs(q.x + p.x) < 5 && Math.abs(q.y + p.y) < 5)) : [];
    this.plan = games.map((g, i) => {
      if (rec) return rec.games[i].map((s, j, l) => ({ t0: Math.max(0, s.t0), t1: l[j + 1] ? Math.max(0, l[j + 1].t0) : 1e9, seg: s, map: this.straight, m: 1, rate: 1, off: 0, hold: 0 }));
      const out = [], goals = g.events.filter((e) => e.type === 'goal'); let t = 0;
      goals.forEach((e) => { if (e.t > 300 && t < 300) { out.push({ t0: t, t1: 300, goal: null }); t = 300; } out.push({ t0: t, t1: e.t, goal: e }); t = e.t; });
      if (t < 300) out.push({ t0: t, t1: 300, goal: null }); return out;
    });
    this.maker = rec || !n ? null : new Maker(A, B); this.show(0);
  }
  RewatchPitch.prototype = Object.create(Base.prototype); RewatchPitch.prototype.constructor = RewatchPitch;
  const RP = RewatchPitch.prototype;
  RP.scene = function () { const p = this.plan[this.gi]; return p && p[Math.min(this.si, p.length - 1)]; };
  /** How far the clock may run: up to the scene that is still being made (or, in one without a goal, as far as it has got). */
  RP.limit = function (t) { const s = this.scene(); if (!s || s.seg) { const p = this.plan[this.gi], q = p && p[this.si + 1]; return q && !q.seg && s && !s.goal && s.t1 <= 300 ? s.t1 : 1e9; } return s.live ? Math.max(s.t0, Math.min(s.t1, s.t0 + this.maker.P.simT - 11)) : s.t0; };
  RP.waiting = function (t) { return t >= this.limit(t) - 0.001 && !(this.scene() || {}).seg; };
  /** Makes the coming scenes, a few milliseconds a frame: more while one is waited for. soon: seconds until the next is due. */
  RP.work = function (t, speed) {
    const K = this.maker; if (!K || K.P.failed) return;
    let gi = this.gi, si = this.si, need = null, due = 0;
    for (; gi < this.plan.length && !need; gi++, si = 0) for (; si < this.plan[gi].length; si++) if (!this.plan[gi][si].seg) { need = this.plan[gi][si]; due = gi === this.gi ? need.t0 - t : 60; break; }
    if (!need) return; const now = need === this.scene(), J = K.job;
    if (!J || J.of !== need) {
      const g = need.goal; K.start({ d: need.t1 - need.t0, rush: now, goal: g && { side: g.side, scorer: g.scorer, assist: g.assist } }); K.job.of = need; need.game = this.games[this.plan.findIndex((p) => p.includes(need))]; need.live = !g; need.told = 0;
    } else J.need.rush = J.need.rush || now;
    const of = need, done = K.work(now && !need.goal && K.P.simT > 14 ? 20 : now ? 55 : due / Math.max(1, speed || 1) < 25 ? 9 : 5);
    if (K.job && K.job.of !== of) K.job.of = of; // (it began again from the kickoff)
    if (of.live) this.tell(of, K.P.game.events, K.P.simT - 11, t); // a scene without a goal is shown while it is made: its events as they are settled
    if (done && K.job.scene) this.take(of, K.job.scene, t);
  };
  /** A scene's own saves and demos go into the game's record, by the names of the players shown. */
  RP.tell = function (s, evs, upTo, t) {
    const g = s.game, map = s.map || this.straight, inv = map.map((_, i) => map.indexOf(i)), who = (name) => { const i = this.maker.P.cars.findIndex((k) => k.name === name); return i < 0 ? name : this.cars[inv[i]].name; }, flip = (x) => (s.m === -1 ? (x === 'A' ? 'B' : 'A') : x);
    evs.forEach((e) => { if (e.type === 'goal' || e.t <= s.told || e.t > upTo) return; const at = s.t0 + (s.hold || 0) + (e.t - (s.off || 0)) / (s.rate || 1); if (at <= t + 0.05 || at >= s.t1 - 0.05 || e.t < (s.off || 0)) return; const x = Object.assign({}, e, { t: at, side: flip(e.side) }); if (at > 300) x.ot = true; ['shooter', 'saver', 'who', 'victim'].forEach((k) => { if (x[k]) x[k] = who(x[k]); }); g.events.push(x); });
    s.told = Math.max(s.told || 0, upTo); g.events.sort((a, b) => a.t - b.t);
  };
  RP.take = function (s, c, t) {
    const d = s.t1 - s.t0, na = this.na, n = this.cars.length; s.m = 1; s.map = this.straight.slice(); s.off = 0; s.hold = 0; s.rate = 1;
    if (s.goal && c.goal) {
      s.m = c.goal.side === s.goal.side ? 1 : -1; if (s.m === -1) s.map = s.map.map((i) => (i < na ? i + na : i - na)); // the field turned round: the other team scores
      const at = (name, side) => this.cars.findIndex((k) => k.name === name && k.side === side), src = (name) => this.maker.P.cars.findIndex((k) => k.name === name && k.side === c.goal.side), swap = (to, from) => { const i = s.map.indexOf(from); if (to < 0 || from < 0 || i < 0) return; const x = s.map[to]; s.map[to] = from; s.map[i] = x; };
      swap(at(s.goal.scorer, s.goal.side), src(c.goal.scorer)); if (s.goal.assist && c.goal.assist) swap(at(s.goal.assist, s.goal.side), src(c.goal.assist));
      if (c.len > d * 1.3) s.off = c.len - d * 1.15; // much too long: it starts in the middle of play
      s.rate = (c.len - s.off) / d; if (s.rate < 0.82) { s.hold = d - (c.len - s.off) / 0.82; s.rate = 0.82; }
      ['speed', 'style', 'facts'].forEach((k) => { if (c.goal[k] != null) s.goal[k] = c.goal[k]; });
    }
    s.live = false; this.tell(s, c.events, 1e9, t); s.seg = { w: c.w, n: c.n, d: c.d, pads: c.pads };
  };
  /** The picture at clock time t of the scene on now. */
  RP.show = function (t) {
    const s = this.scene(); if (!s) return; let seg = s.seg; if (!seg) { const J = this.maker && this.maker.job; if (!s.live || !J || J.of !== s || J.d.length < J.w * 2) return; seg = { w: J.w, n: J.d.length / J.w, d: J.d, pads: J.pads }; }
    const local = Math.max(0, (t - s.t0 - (s.hold || 0)) * (s.rate || 1) + (s.off || 0)), x = Math.max(0, Math.min(seg.n - 1.001, local * FPS)), i = Math.floor(x), w = x - i, D = seg.d, a = i * seg.w, b = Math.min(seg.n - 1, i + 1) * seg.w, m = s.m || 1, map = s.map || this.straight, L = (k) => D[a + k] + (D[b + k] - D[a + k]) * w, V = (k) => (D[b + k] - D[a + k]) * FPS;
    const B = this.ball, was = [B.vx, B.vy, B.vz]; B.x = L(0) * m; B.y = L(1) * m; B.z = L(2); B.vx = V(0) * m; B.vy = V(1) * m; B.vz = V(2);
    const unit = (p, q, r) => { const l = Math.hypot(p, q, r) || 1; return [p / l, q / l, r / l]; }; let near = null, nd = 330;
    this.cars.forEach((k, j) => {
      const o = 3 + map[j] * BLOCK, f = unit(L(o + 3) * m, L(o + 4) * m, L(o + 5)), u = unit(L(o + 6) * m, L(o + 7) * m, L(o + 8)), fl = D[a + o + 9], ba = fl >> 2, bb = D[b + o + 9] >> 2, warp = Math.abs(D[b + o] - D[a + o]) > 400;
      const e = warp ? (q) => D[a + q] : L; k.x = e(o) * m; k.y = e(o + 1) * m; k.z = e(o + 2); k.v = warp ? 0 : Math.hypot(V(o), V(o + 1)); k.vz = warp ? 0 : V(o + 2); k.hd = Math.atan2(f[1], f[0]);
      k.boosting = !!(fl & 1); k.dead = fl & 2 ? 0.5 : 0; k.boost = Math.round(ba + (bb - ba) * w); k.rot = { f, u }; k.roll = 0; k.flip = null; k.nose = null; k.wall = Math.abs(u[2]) < 0.7 && (Math.abs(k.y) > 3900 || Math.abs(k.x) > 4950); k.air = k.z > 45 && !k.wall; k.hasFlip = false;
      const d = Math.hypot(k.x - B.x, k.y - B.y, k.z - B.z); if (d < nd && !k.dead) { nd = d; near = k; }
    });
    if (near && Math.hypot(B.vx - was[0], B.vy - was[1], B.vz - was[2]) > 160) this.lastTouch = near;
    if (this.pads) this.pads.forEach((p, i) => { p.t = 0; }), seg.pads.forEach(([i, at, cd]) => { const j = m === 1 ? i : this.far[i], left = at <= local ? cd - (local - at) : 0; if (left > 0 && this.pads[j]) this.pads[j].t = Math.max(this.pads[j].t, left); });
  };
  RP.update = function (t, dt, game, frozen) { this.simT = t; if (!frozen && !this.hidden) this.show(t); else if (!this.hidden) this.show(Math.max(t, (this.scene() || { t0: 0 }).t0)); };
  RP.kickoff = function () { const s = this.scene(), p = this.plan[this.gi]; if (s && this.simT >= s.t1 - 0.2 && this.si < p.length - 1) this.si++; this.hidden = false; this.show((this.scene() || { t0: 0 }).t0); };
  RP.toGame = function (i) { this.gi = i; this.si = 0; this.simT = 0; this.hidden = false; this.show(0); };
  RP.newGame = function () { this.toGame(Math.min(this.gi + 1, this.plan.length - 1)); };
  RP.coast = function () {};
  RP.goal = function (side) { const s = this.scene(); if (s && s.seg) this.show(s.t1); /* (at high speed the picture may be a moment behind: the ball is in now) */ return Phys().prototype.goal.call(this, side); };

  global.RLRewatch = { record, keep, find, Maker, Pitch: RewatchPitch, db: { put, get, del, keys }, _: { FPS, BLOCK } };
})(typeof window !== 'undefined' ? window : globalThis);
