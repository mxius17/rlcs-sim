/*
 * RLRewatch - watching a finished series (again). The result is fixed: score, scorers, assists and the time of every
 * goal are the ones of the record. How it looks on the pitch comes from one of two places:
 *   - a series that was watched live was recorded: every step of the physics (120 a second) as it was, and what the
 *     commentary said. The rewatch shows those same steps, nothing is worked out again
 *   - for any other series the bots play it out now, on the real physics, one scene at a time from kickoff to goal. A scene
 *     has to end with a goal at the recorded moment, so when one falls too early (or not at all) the play is taken back a
 *     few seconds and goes on differently. Field and players are then turned so that the right player scores; the clock of
 *     a scene runs a touch faster or slower to land on the exact second. Scenes are made ahead while the match is watched.
 */
(function (global) {
  'use strict';
  const TICK = 1 / 120, HEAD = 7, CAR = 15;
  const Base = global.RLPitch, Phys = () => global.RLPhysPitch;

  /* ================= storage (IndexedDB; this visit only where the browser has none) ================= */
  const mem = {}; let dbp = null;
  const db = () => (dbp = dbp || new Promise((res) => { try { const r = global.indexedDB.open('rlsim-rewatch', 1); r.onupgradeneeded = () => { r.result.createObjectStore('rec'); r.result.createObjectStore('events'); }; r.onsuccess = () => res(r.result); r.onerror = r.onblocked = () => res(null); } catch (e) { res(null); } }));
  const tx = (store, mode, f) => db().then((d) => new Promise((res) => { if (!d) return res(f(null)); try { const t = d.transaction(store, mode), o = t.objectStore(store), q = f(o); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => res(undefined); } catch (e) { res(undefined); } }));
  const put = (store, key, v) => tx(store, 'readwrite', (o) => { if (!o) { mem[store + key] = v; return null; } return o.put(v, key); });
  const get = (store, key) => tx(store, 'readonly', (o) => (o ? o.get(key) : { result: mem[store + key] })).then((v) => (v && 'result' in v && !v.games && !v.json ? v.result : v));
  const del = (store, key) => tx(store, 'readwrite', (o) => { if (!o) { delete mem[store + key]; return null; } return o.delete(key); });
  const keys = (store) => tx(store, 'readonly', (o) => (o ? o.getAllKeys() : { result: Object.keys(mem).filter((k) => k.startsWith(store)).map((k) => k.slice(store.length)) })).then((v) => (Array.isArray(v) ? v : (v && v.result) || []));

  /* ================= recording ================= */
  /*
   * One row per physics step, whole numbers: ball x y z, its velocity (x4), the last car to touch it (+1), then per car
   * x y z, velocity (x4), forward and up (x10000), boost, time to respawn (x100) and flags (boosting 1, demoed 2, on the
   * ground 4, on a wall 8, has a flip 16). In the app's axes.
   */
  const i16 = (x) => Math.max(-32768, Math.min(32767, Math.round(x)));
  function Tape(cars) { this.w = HEAD + cars * CAR; this.n = 0; this.a = new Int16Array(this.w * 1200); }
  Tape.prototype.push = function (S, touch) {
    const w = this.w; if ((this.n + 1) * w > this.a.length) { const b = new Int16Array(this.a.length * 2); b.set(this.a); this.a = b; }
    const a = this.a; let o = this.n++ * w; const b = S.ball;
    a[o] = i16(b.p[1] * 4); a[o + 1] = i16(b.p[0] * 4); a[o + 2] = i16(b.p[2] * 4); a[o + 3] = i16(b.v[1] * 4); a[o + 4] = i16(b.v[0] * 4); a[o + 5] = i16(b.v[2] * 4); a[o + 6] = touch + 1; o += HEAD;
    for (const c of S.cars) {
      a[o] = i16(c.p[1] * 4); a[o + 1] = i16(c.p[0] * 4); a[o + 2] = i16(c.p[2] * 4); a[o + 3] = i16(c.v[1] * 4); a[o + 4] = i16(c.v[0] * 4); a[o + 5] = i16(c.v[2] * 4);
      a[o + 6] = i16(c.f[1] * 1e4); a[o + 7] = i16(c.f[0] * 1e4); a[o + 8] = i16(c.f[2] * 1e4); a[o + 9] = i16(c.u[1] * 1e4); a[o + 10] = i16(c.u[0] * 1e4); a[o + 11] = i16(c.u[2] * 1e4);
      a[o + 12] = i16(c.boost * 100); a[o + 13] = c.demoed ? i16(Math.max(0.05, c.respawn) * 100) : 0;
      a[o + 14] = (c.boosting && !c.demoed ? 1 : 0) + (c.demoed ? 2 : 0) + (c.onGround ? 4 : 0) + (c.onGround && Math.abs(c.u[2]) < 0.7 ? 8 : 0) + (!c.hasFlipped && !c.onGround && !c.hasDoubleJumped ? 16 : 0); o += CAR;
    }
  };
  Tape.prototype.done = function () { return this.a.slice(0, this.n * this.w); };
  /** The pads taken since the last step: [pad, seconds into the scene, cooldown]. */
  const padEdges = (P, A, S, t) => { if (!P.padMap || !A.pads) return; const was = S.up; S.up = P.padMap.map((j, i) => { const q = A.pads[j], left = !q || q.active ? 0 : q.cooldown; if (left > 0 && (!was || !was[i] || left > was[i] + 0.02)) S.pads.push([i, t, left]); return left; }); }; // (also one taken again the moment it came back)
  /** Calls f(state after the step) for every step a physics pitch makes, and before(state) ahead of it. */
  const watch = (P, before, f) => { const tick = P.tick; P.tick = function () { before(this); const goal = tick.call(this); f(this, this.nextS, goal); return goal; }; };
  const touchOf = (P) => (P.lastTouch ? P.cars.indexOf(P.lastTouch) : -1);
  /** Records everything a live physics pitch plays, scene by scene (a scene runs from a kickoff to the next). */
  function record(P) {
    const segs = []; let cur = null; const kick = P.kickoff;
    const close = () => { if (cur && !cur.z) { const c = cur; c.n = c.tape.n; c.w = c.tape.w; c.z = squeeze(c.tape.done(), c.w).then((z) => { c.data = z; c.tape = null; }); } cur = null; };
    P.kickoff = function () { close(); return kick.apply(this, arguments); };
    watch(P, (p) => { if (!cur || cur.game !== p.game) { close(); cur = { game: p.game, t0: p.simT - TICK, t1: 0, tape: new Tape(p.cars.length), pads: [], goal: false }; const S = p.nextS || p.phys.read(); cur.tape.push(S, touchOf(p)); padEdges(p, S, cur, 0); segs.push(cur); } },
      (p, A, goal) => { cur.tape.push(A, touchOf(p)); padEdges(p, A, cur, p.simT - cur.t0); cur.t1 = p.simT; if (goal) cur.goal = true; });
    segs.close = close; P.recording = segs;
  }
  /* Smaller, without losing anything: what each number differs from a straight line through the two before it, then gzip. */
  const pipe = (bytes, stream) => new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
  async function squeeze(d, w) {
    const n = d.length / w, out = new Uint8Array(d.length * 2); let p = 0;
    for (let c = 0; c < w; c++) { let a = 0, b = 0; for (let i = 0, o = c; i < n; i++, o += w) { const x = d[o], e = (x - 2 * a + b) << 16 >> 16, z = (e << 1) ^ (e >> 31); out[p] = z & 255; out[p + n] = (z >> 8) & 255; p++; b = a; a = x; } p += n; }
    if (typeof CompressionStream !== 'function') return { raw: d.buffer };
    return { gz: await pipe(out, new CompressionStream('gzip')) };
  }
  async function unsqueeze(z, w) {
    if (z.raw) return new Int16Array(z.raw);
    const b = new Uint8Array(await pipe(z.gz, new DecompressionStream('gzip'))), d = new Int16Array(b.length / 2), n = d.length / w; let p = 0;
    for (let c = 0; c < w; c++) { let a = 0, q = 0; for (let i = 0, o = c; i < n; i++, o += w) { const v = b[p] | (b[p + n] << 8), e = (v >>> 1) ^ -(v & 1), x = (e + 2 * a - q) << 16 >> 16; p++; d[o] = x; q = a; a = x; } p += n; }
    return d;
  }
  const size = (r) => r.games.reduce((x, g) => x + g.reduce((y, s) => y + (s ? (s.data.gz || s.data.raw).byteLength : 0), 0), 0);
  const sign = (res) => res.sa + '-' + res.sb + '|' + res.games.map((g) => g.events.filter((e) => e.type === 'goal').map((e) => e.side + Math.round(e.t * 10)).join('')).join('/');
  let queue = Promise.resolve();
  const kinds = {}; // what is kept, by result: 'live' (recorded) or 'made'
  queue = get('rec', 'idx').then(async (idx) => { idx = idx || {}; for (const k of await keys('rec')) { if (k === 'idx' || idx[k]) continue; const x = await get('rec', k); if (x && x.sig) idx[k] = { at: x.at || 0, sig: x.sig, made: !!x.made, bytes: x.v === 2 ? size(x) : 4e6 }; } Object.values(idx).forEach((x) => { if (kinds[x.sig] !== 'live') kinds[x.sig] = x.made ? 'made' : 'live'; }); if (Object.keys(idx).length) await put('rec', 'idx', idx); }).catch(() => {});
  /** How much recordings may take: a third of what the browser offers, 1.5 GB at most (hundreds of series). */
  const room = async () => { try { const e = await global.navigator.storage.estimate(); return Math.min(1.5e9, Math.max(60e6, e.quota / 3)); } catch (e) { return 200e6; } };
  function store(key, rec) {
    return (queue = queue.then(async () => {
      if ((await put('rec', key, rec)) === undefined) return false;
      const idx = (await get('rec', 'idx')) || {}, max = await room(); idx[key] = { at: rec.at, sig: rec.sig, made: !!rec.made, bytes: size(rec) };
      let sum = Object.values(idx).reduce((a, x) => a + x.bytes, 0); // full: scenes made for simulated series go first, then the oldest
      for (const [k, x] of Object.entries(idx).sort((a, b) => (b[1].made - a[1].made) || a[1].at - b[1].at)) { if (sum <= max || k === key) continue; await del('rec', k); sum -= x.bytes; delete idx[k]; }
      await put('rec', 'idx', idx); if (kinds[rec.sig] !== 'live') kinds[rec.sig] = rec.made ? 'made' : 'live'; return true;
    }).catch(() => false));
  }
  /** Keeps the recording of a series just finished: key = which series it was; script: the commentary as it was. */
  async function keep(key, segs, res, script) {
    if (!segs || !segs.length) return false; segs.close(); await Promise.all(segs.map((x) => x.z));
    const games = res.games.map((g) => segs.filter((x) => x.game === g).map((x) => ({ t0: x.t0, t1: x.t1, goal: x.goal, w: x.w, n: x.n, data: x.data, pads: x.pads })));
    if (games.some((x) => !x.length)) return false; // not the whole of it
    return store(key, { v: 2, at: Date.now(), sig: sign(res), script: script || null, games });
  }
  /** The recording of a series: by its key, or (the tournament lost its own mark) by the same goals at the same times. */
  async function find(key, res) {
    try {
      await queue; const sig = sign(res), ok = (x) => x && x.sig === sig && x.games; let x = await get('rec', key); if (ok(x)) return upgrade(x);
      if (res.goalsA + res.goalsB < 2) return null;
      const idx = (await get('rec', 'idx')) || {}, mid = key.slice(key.indexOf('|'));
      for (const k of await keys('rec')) { if (k === 'idx' || k === key || !k.endsWith(mid) || (idx[k] && idx[k].sig !== sig)) continue; x = await get('rec', k); if (ok(x)) return upgrade(x); }
    } catch (e) { /* no storage */ } return null;
  }
  /** Recordings of the first version (30 rows a second, ten numbers a car) in today's format. */
  function upgrade(x) {
    if (x.v === 2) return x;
    const games = x.games.map((g) => g.map((s) => {
      const cars = (s.w - 3) / 10, W = HEAD + cars * CAR, n = (s.n - 1) * 4 + 1, d = new Int16Array(n * W);
      for (let i = 0; i < n; i++) {
        const a = Math.min(s.n - 1, i >> 2) * s.w, b = Math.min(s.n - 1, (i >> 2) + 1) * s.w, w = (i & 3) / 4, L = (k) => s.d[a + k] + (s.d[b + k] - s.d[a + k]) * w, V = (k) => (s.d[b + k] - s.d[a + k]) * 30; let o = i * W;
        for (let k = 0; k < 3; k++) { d[o + k] = i16(L(k) * 4); d[o + 3 + k] = i16(V(k) * 4); }
        o += HEAD; for (let c = 0, q = 3; c < cars; c++, q += 10, o += CAR) {
          const jump = Math.abs(V(q)) + Math.abs(V(q + 1)) > 9000, fl = s.d[a + q + 9], uz = L(q + 8) / 100, z = L(q + 2);
          for (let k = 0; k < 3; k++) { d[o + k] = i16((jump ? s.d[a + q + k] : L(q + k)) * 4); d[o + 3 + k] = jump ? 0 : i16(V(q + k) * 4); }
          for (let k = 0; k < 6; k++) d[o + 6 + k] = i16(L(q + 3 + k) * 100);
          const wall = Math.abs(uz) < 0.7 && (Math.abs(L(q + 1)) > 3900 || Math.abs(L(q)) > 4950); d[o + 12] = i16((fl >> 2) * 100); d[o + 13] = fl & 2 ? 50 : 0; d[o + 14] = (fl & 3) + (z < 45 || wall ? 4 : 0) + (wall ? 8 : 0);
        }
      }
      return { t0: s.t0, t1: s.t0 + (n - 1) * TICK, w: W, n, data: { raw: d.buffer }, pads: s.pads };
    }));
    return { v: 2, at: x.at, sig: x.sig, script: null, games };
  }

  /* ================= making a scene ================= */
  /** One hidden physics match that plays scenes to order. */
  function Maker(A, B) { const P = (this.P = new (Phys())(null, A, B)); watch(P, (p) => { const J = this.job; if (J && !J.done && !J.d.n) J.d.push(p.nextS || p.phys.read(), touchOf(p)); }, (p, S) => this.step(p, S)); this.na = Math.min(3, A.players.length); this.job = null; }
  /** need: { d: seconds, goal: { side, scorer, assist } or null } */
  Maker.prototype.start = function (need) {
    const P = this.P; this.job = { need, d: new Tape(P.cars.length), pads: [], snaps: [], t: 0, tries: 0, back: 0, done: false };
    P.game = { ga: 0, gb: 0, ot: false, otTime: 0, events: [], pstats: [], phys: true }; P.simT = 0; P.kickoff(); P.lastTouch = null;
  };
  Maker.prototype.step = function (P, S) { const J = this.job; if (!J || J.done) return; J.d.push(S, touchOf(P)); padEdges(P, S, J, P.simT); if (J.d.n % 60 === 0 && P.simT > 3 && !S.cars.some((c) => c.demoed)) J.snaps.push({ t: P.simT, n: J.d.n, S, touch: P.lastTouch, g: [P.game.ga, P.game.gb] }); };
  /** Takes the play back at least `sec` seconds and lets it go on differently. False when it can't (then: from the kickoff). */
  Maker.prototype.rewind = function (to) {
    const P = this.P, J = this.job; let s = null; while (J.snaps.length && (s = J.snaps.pop()).t > to) s = null;
    J.tries++;
    if (!s) { const n = J.need, k = J.tries; this.start(n); this.job.tries = k; return; }
    J.d.n = s.n; P.lastTouch = s.touch; J.pads = J.pads.filter((x) => x[1] <= s.t); J.up = null;
    const q = (x) => x + (Math.random() - 0.5) * 24; // (a hair's breadth on the ball is enough for another course of events)
    s.S.cars.forEach((c, i) => P.phys.setCar(i, { p: c.p, f: c.f, r: c.r, u: c.u, v: c.v, w: c.w, boost: c.boost })); P.phys.setBall(s.S.ball.p, [q(s.S.ball.v[0]), q(s.S.ball.v[1]), s.S.ball.v[2]]); P.phys.goal();
    P.simT = s.t; P.game.events = P.game.events.filter((e) => e.t <= s.t && e.type !== 'goal'); [P.game.ga, P.game.gb] = s.g; P.touches = P.touches.filter((x) => x.t <= s.t); P.pendingShot = null; P.hidden = false; P.inGoal = 0; P.nextS = null; P.path = null; P.roles = null; P.kickoffPhase = false;
    P.bots.forEach((b) => { b.seq = null; b.aer = null; b.carry = null; b.posT = null; }); P.lastHit = P.phys.read().cars.map((c) => c.hitTick);
    const up = P.phys.read().pads; if (P.padMap && up) J.up = P.padMap.map((j) => (!up[j] || up[j].active ? 0 : up[j].cooldown));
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
        const L = j.d.a, at = (j.d.n - 1) * j.d.w; if ((j.d.n < 2 || Math.abs(L[at]) < 4850 * 4 || Math.abs(L[at + 1]) > 4000) && j.tries < 60) { this.rewind(Math.max(0, T - 1)); continue; } // the last picture has to show the ball at the goal
        if (own && j.tries < 30) { this.rewind(T - 3); continue; }
        if (fits && (pass || j.tries >= (N.rush ? 4 : 12))) return this.finish(e);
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
    const P = this.P, J = this.job; J.done = true;
    J.scene = { w: J.d.w, n: J.d.n, d: J.d.done(), pads: J.pads, len: (J.d.n - 1) * TICK, events: P.game.events.filter((x) => x.type !== 'goal'), goal: e, tries: J.tries, simmed: P.simT };
    return true;
  };

  /* ================= the player ================= */
  /**
   * Stands in for RLPitch: the same fields and calls, moved by scenes. games: copies of the record's games (the player puts
   * the saves and demos of the scenes it makes into them); rec: the recording, or null to have the scenes made.
   */
  function RewatchPitch(canvas, A, B, games, rec) { // (rec: may lack scenes when a simulated series was left halfway: those are made)
    this.rec = rec;
    Base.call(this, canvas, A, B); this.physics = true; this.ready = true; this.simT = 0; this.games = games; this.gi = 0; this.si = 0;
    const n = this.cars.length; this.na = this.cars.filter((k) => k.side === 'A').length; this.straight = this.cars.map((_, i) => i);
    this.far = this.pads ? this.pads.map((p) => this.pads.findIndex((q) => Math.abs(q.x + p.x) < 5 && Math.abs(q.y + p.y) < 5)) : [];
    this.plan = games.map((g, i) => {
      if (rec && !rec.made) return rec.games[i].map((s, j, l) => ({ t0: Math.max(0, s.t0), from: s.t0, t1: s.goal ? s.t1 : j < l.length - 1 ? Math.max(s.t1, l[j + 1].t0) : 1e9, cut: !!s.goal, box: s, map: this.straight, m: 1, rate: 1, off: 0, hold: 0 }));
      const out = [], goals = g.events.filter((e) => e.type === 'goal'); let t = 0;
      goals.forEach((e) => { if (e.t > 300 && t < 300) { out.push({ t0: t, t1: 300, goal: null }); t = 300; } out.push({ t0: t, t1: e.t, goal: e }); t = e.t; });
      if (t < 300) out.push({ t0: t, t1: 300, goal: null });
      if (rec) rec.games[i].forEach((s, j) => { if (!s || !out[j]) return; const { fix, evs } = s; Object.assign(out[j], fix, { box: s, evs }); if (out[j].goal) Object.assign(out[j].goal, s.look); g.events.push(...evs); }), g.events.sort((a, b) => a.t - b.t); // as it was made the first time
      return out;
    });
    this.maker = (rec && !rec.made) || !n ? null : new Maker(A, B); this.load(); this.show(0);
  }
  RewatchPitch.prototype = Object.create(Base.prototype); RewatchPitch.prototype.constructor = RewatchPitch;
  const RP = RewatchPitch.prototype;
  RP.scene = function () { const p = this.plan[this.gi]; return p && p[Math.min(this.si, p.length - 1)]; };
  /** Unpacks the recorded scenes of the game on now and the next (and lets go of the others). */
  RP.load = function () { if (!Array.isArray(this.plan)) return; this.plan.forEach((p, i) => p.forEach((s) => { const b = s.box; if (!b) return; if (i !== this.gi && i !== this.gi + 1) { s.seg = null; return; } if (s.seg || s.opening) return; s.opening = true; unsqueeze(b.data, b.w).then((d) => { s.opening = false; s.seg = { w: b.w, n: b.n, d, pads: b.pads }; if (s === this.scene() && this.simT <= s.t0) this.show(s.t0); }); })); };
  /** The scenes made so far, to be kept: the same ones are shown the next time. */
  RP.made = async function (res, script) {
    if (!this.maker || !this.fresh) return null; const games = [];
    for (const p of this.plan) { const l = []; for (const s of p) { if (s.box) { l.push(s.box); continue; } if (!s.seg) { l.push(null); continue; } l.push({ w: s.seg.w, n: s.seg.n, data: await squeeze(s.seg.d, s.seg.w), pads: s.seg.pads, fix: { m: s.m, map: s.map, rate: s.rate, off: s.off, hold: s.hold }, evs: s.evs || [], look: s.goal && { speed: s.goal.speed, style: s.goal.style, facts: s.goal.facts } }); } games.push(l); }
    return { v: 2, made: true, at: Date.now(), sig: sign(res), script: script || null, games };
  };
  /** How far the clock may run: up to the scene that is still being made (or, in one without a goal, as far as it has got). */
  RP.limit = function (t) { const s = this.scene(); if (s && s.seg && (s.cut || s.goal)) return s.t1; if (s && s.box && !s.seg) return s.t0; if (!s || s.seg) { const p = this.plan[this.gi], q = p && p[this.si + 1]; return q && !q.seg && s && !s.goal && s.t1 <= 300 ? s.t1 : 1e9; } return s.live ? Math.max(s.t0, Math.min(s.t1, s.t0 + this.maker.P.simT - 11)) : s.t0; };
  RP.waiting = function (t) { const s = this.scene(); return !!s && t >= this.limit(t) - 0.001 && !(this.scene() || {}).seg; };
  /** Makes the coming scenes, a few milliseconds a frame: more while one is waited for. soon: seconds until the next is due. */
  RP.work = function (t, speed) {
    const K = this.maker; if (!K || K.P.failed) return;
    let gi = this.gi, si = this.si, need = null, due = 0;
    for (; gi < this.plan.length && !need; gi++, si = 0) for (; si < this.plan[gi].length; si++) if (!this.plan[gi][si].seg && !this.plan[gi][si].box) { need = this.plan[gi][si]; due = gi === this.gi ? need.t0 - t : 60; break; }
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
    evs.forEach((e) => { if (e.type === 'goal' || e.t <= s.told || e.t > upTo) return; const at = s.t0 + (s.hold || 0) + (e.t - (s.off || 0)) / (s.rate || 1); if (at <= t + 0.05 || at >= s.t1 - 0.05 || e.t < (s.off || 0)) return; const x = Object.assign({}, e, { t: at, side: flip(e.side) }); if (at > 300) x.ot = true; ['shooter', 'saver', 'who', 'victim'].forEach((k) => { if (x[k]) x[k] = who(x[k]); }); g.events.push(x); (s.evs = s.evs || []).push(x); });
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
    s.live = false; this.tell(s, c.events, 1e9, t); s.seg = { w: c.w, n: c.n, d: c.d, pads: c.pads }; this.fresh = true;
  };
  /** The picture at clock time t of the scene on now: of a recording, the very step that was on then. */
  RP.show = function (t) {
    const s = this.scene(); if (!s) return; let seg = s.seg; if (!seg) { const J = this.maker && this.maker.job; if (!s.live || !J || J.of !== s || J.d.n < 2) return; seg = { w: J.d.w, n: J.d.n, d: J.d.a, pads: J.pads }; }
    const exact = s.from != null, local = Math.max(0, exact ? t - s.from : (t - s.t0 - (s.hold || 0)) * (s.rate || 1) + (s.off || 0)), x = Math.min(seg.n - 1, exact ? Math.round(local / TICK) : local / TICK), i = Math.floor(x), w = x - i, D = seg.d, a = i * seg.w, b = Math.min(seg.n - 1, i + 1) * seg.w, m = s.m || 1, map = s.map || this.straight, L = w ? (k) => D[a + k] + (D[b + k] - D[a + k]) * w : (k) => D[a + k];
    const B = this.ball; this.step = i; B.x = L(0) * m / 4; B.y = L(1) * m / 4; B.z = L(2) / 4; B.vx = L(3) * m / 4; B.vy = L(4) * m / 4; B.vz = L(5) / 4;
    const lt = D[a + 6] - 1; this.lastTouch = lt < 0 ? null : this.cars[map.indexOf(lt)];
    this.cars.forEach((k, j) => {
      const o = HEAD + map[j] * CAR, warp = w && Math.abs(D[b + o] - D[a + o]) + Math.abs(D[b + o + 1] - D[a + o + 1]) > 800, e = warp ? (q) => D[a + q] : L, fl = D[a + o + 14];
      k.x = e(o) * m / 4; k.y = e(o + 1) * m / 4; k.z = e(o + 2) / 4; const vx = e(o + 3) / 4, vy = e(o + 4) / 4; k.v = Math.hypot(vx, vy); k.vz = e(o + 5) / 4;
      const f = [e(o + 6) * m / 1e4, e(o + 7) * m / 1e4, e(o + 8) / 1e4], u = [e(o + 9) * m / 1e4, e(o + 10) * m / 1e4, e(o + 11) / 1e4]; k.hd = Math.atan2(f[1], f[0]); k.rot = { f, u };
      k.boost = D[a + o + 12] / 100; k.dead = D[a + o + 13] / 100; k.boosting = !!(fl & 1); k.air = !(fl & 4); k.wall = !!(fl & 8); k.hasFlip = !!(fl & 16); k.roll = 0; k.flip = null; k.nose = null;
    });
    if (this.pads) { this.pads.forEach((p) => { p.t = 0; }); seg.pads.forEach(([i2, at, cd]) => { const j = m === 1 ? i2 : this.far[i2], left = at <= local + 1e-6 ? cd - (local - at) : 0; if (left > 0 && this.pads[j]) this.pads[j].t = Math.max(0.01, left); }); }
  };
  RP.update = function (t, dt, game, frozen) { this.simT = t; if (!frozen && !this.hidden) this.show(t); else if (!this.hidden) this.show(Math.max(t, (this.scene() || { t0: 0 }).t0)); };
  RP.kickoff = function () { const s = this.scene(), p = this.plan[this.gi]; if (s && this.simT >= s.t1 - 0.2 && this.si < p.length - 1) this.si++; this.hidden = false; this.show((this.scene() || { t0: 0 }).t0); };
  RP.toGame = function (i) { this.gi = i; this.si = 0; this.simT = 0; this.hidden = false; this.load(); this.show(0); };
  RP.newGame = function () { this.toGame(Math.min(this.gi + 1, this.plan.length - 1)); };
  RP.coast = function () {};
  RP.goal = function (side) { const s = this.scene(); if (s && s.seg) this.show(s.t1); /* (at high speed the picture may be a moment behind: the ball is in now) */ return Phys().prototype.goal.call(this, side); };

  global.RLRewatch = { kind: (res) => kinds[sign(res)] || null, record, keep, find, Maker, Pitch: RewatchPitch, store, db: { put, get, del, keys }, _: { TICK, HEAD, CAR, squeeze, unsqueeze, upgrade, Tape } };
})(typeof window !== 'undefined' ? window : globalThis);
