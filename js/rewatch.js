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
  let Base = global.RLPitch; const Phys = () => global.RLPhysPitch;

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
  if (global.document) queue = get('rec', 'idx').then(async (idx) => { idx = idx || {}; for (const k of await keys('rec')) { if (k === 'idx' || idx[k]) continue; const x = await get('rec', k); if (x && x.sig) idx[k] = { at: x.at || 0, sig: x.sig, made: !!x.made, bytes: x.v === 2 ? size(x) : 4e6 }; } Object.values(idx).forEach((x) => { if (kinds[x.sig] !== 'live') kinds[x.sig] = x.made ? 'made' : 'live'; }); if (Object.keys(idx).length) await put('rec', 'idx', idx); }).catch(() => {});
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
  /**
   * One hidden physics match that plays scenes to order. An order: { d: seconds, goal: { side, scorer, assist } or null,
   * list: [{ type: 'save'|'demo', t, a: shooter | who, b: saver | victim }] } - players as numbers in the match's line-up.
   * The scene has to contain those saves and demos, by those players, close to those times, no others, and that goal.
   * Which bot is which player is decided by what happens: `maps` holds the line-ups that still fit (bot of each player,
   * the field turned round or not). Whatever does not fit is taken back a few seconds and played differently.
   */
  function Maker(A, B) {
    const P = (this.P = new (Phys())(null, A, B)), self = this; P.pathHold = 96; P.quiet = P.calm = true; // (nobody watches while it is made)
    watch(P, (p) => { const J = this.job; if (J && !J.done && !J.d.n) J.d.push(p.nextS || p.phys.read(), touchOf(p)); }, (p, S) => this.step(p, S));
    this.job = null; const na = P.cars.filter((k) => k.side === 'A').length, nb = P.cars.length - na, perms = (l) => (l.length < 2 ? [l] : l.flatMap((x, i) => perms(l.filter((_, k) => k !== i)).map((r) => [x, ...r])));
    const a = perms([...Array(na).keys()]), b = perms([...Array(nb).keys()].map((x) => x + na)); this.all = [];
    a.forEach((x) => b.forEach((y) => { this.all.push({ m: 1, map: [...x, ...y] }); if (na === nb) this.all.push({ m: -1, map: [...y, ...x] }); }));
    this.na = na; this.bots = () => { // the bots take orders: demos only when asked, and no keeper when the ball has to go in
      if (this.told || !P.bots) return; this.told = true; const proto = global.RLBots.Bot.prototype;
      P.bots.forEach((q) => { q.demoHunt = function (S, c, role, out) { return this.hunt ? proto.demoHunt.call(this, S, c, role, out) : false; };
        q.think = function (S, pred, role, dt) { const J = self.job; if (this.hunt && !this.seq && !this.aer && !this.carry) { const o = { throttle: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, handbrake: false }; if (proto.demoHunt.call(this, S, S.cars[this.i], role, o)) return o; } if (J && J.open === (this.i < na ? 'A' : 'B') && (role === 'save' || role === 'guard' || (J.shadow && role === 'attack'))) role = 'support'; else if (J && J.jobs) role = self.cast(this, role); return proto.think.call(this, S, pred, role, dt); }; });
    };
  }
  /** The player a save, shot or goal is meant for gets that job from the teammate who has it (when near enough to do it). */
  Maker.prototype.cast = function (b, role) {
    const P = this.P, J = this.job, S = P.nextS, team = b.i < this.na ? 0 : 1, w = J.jobs[team]; if (!w || !S || P.kickoffPhase) return role;
    const B = S.ball.p, dist = (i) => Math.hypot(S.cars[i].p[0] - B[0], S.cars[i].p[1] - B[1]), swap = (i, kind) => {
      if (i == null || S.cars[i].demoed) return null; const has = P.bots.find((q) => (q.i < this.na ? 0 : 1) === team && P.roles.get(q) === kind); if (!has || has.i === i || has.aer || has.seq || dist(i) > dist(has.i) + (kind === 'save' ? 1500 : 1500)) return null;
      if (b.i === i) { if (kind === 'save') b.savePath = has.savePath; return kind; } return b === has ? P.roles.get(P.bots[i]) || 'support' : null; };
    return swap(w.save, 'save') || swap(w.attack, 'attack') || role;
  };
  /** Whose turn it is: the next save on the list (its keeper and shooter), or else the scorer. */
  Maker.prototype.plan = function () {
    const J = this.job, T = this.P.simT, G = J.need.goal, M = J.maps[Math.floor(T / 4) % J.maps.length], w = [{}, {}], x = J.items.find((q) => q.type === 'save' && q.got == null && !q.dead && T > q.t - 22), side = (i) => (i < this.na ? 0 : 1);
    if (x) { const a = M.map[x.a], b = M.map[x.b]; w[side(a)].attack = a; w[side(b)].save = b; } else if (G && T > J.need.d * 0.86 - 9) { const a = M.map[G.a], b = G.b < 0 ? -1 : M.map[G.b], l = this.P.touches[this.P.touches.length - 1]; w[side(a)].attack = b >= 0 && !(l && l.i === b && T - l.t < 4) ? b : a; } // (a passer first, then the scorer)
    J.jobs = w;
  };
  Maker.prototype.start = function (need, was) {
    const P = this.P; this.bots(); this.job = { need, d: new Tape(P.cars.length), pads: [], snaps: [], tries: was ? was.tries : 0, goals: was ? was.goals : 0, deep: 0, far: 0, seen: 0, maps: this.all, extra: 0, open: null, done: false,
      items: (need.list || []).map((x, k) => Object.assign({ got: null, n: was ? was.items[k].n : 0, dead: was ? was.items[k].dead : false }, x)), of: was && was.of, spent: was ? was.spent : 0 };
    P.game = { ga: 0, gb: 0, ot: false, otTime: 0, events: [], pstats: [], phys: true }; P.simT = 0; P.kickoff(); P.lastTouch = null; if (P.bots) P.bots.forEach((b) => { b.hunt = null; b.carry = null; });
  };
  Maker.prototype.step = function (P, S) { const J = this.job; if (!J || J.done) return; J.d.push(S, touchOf(P)); padEdges(P, S, J, P.simT); if (J.d.n % 60 === 0 && P.simT > 3 && !S.cars.some((c) => c.demoed)) J.snaps.push({ t: P.simT, n: J.d.n, S, touch: P.lastTouch, g: [P.game.ga, P.game.gb], maps: J.maps, got: J.items.map((x) => x.got) }); };
  /** Takes the play back to `to` seconds (or a little earlier) and lets it go on differently; from the kickoff if need be. */
  Maker.prototype.rewind = function (to) {
    const P = this.P, J = this.job; let s = null;
    // what is already in place stays (now and then it goes further back all the same)
    if (J.tries % 12) { const t = Math.max(0, ...J.items.map((x) => (x.got == null ? 0 : x.got + (x.type === 'demo' ? 3.6 : 0.6)))); if (t > to && J.snaps.some((q) => q.t >= t - 0.1 && q.t <= Math.max(t + 0.6, P.simT - 1.2))) to = t + 0.55; }
    while (J.snaps.length && (s = J.snaps.pop()).t > to) s = null;
    J.tries++; J.open = null;
    if (!s) { this.start(J.need, J); return; }
    this.restore(s);
  };
  /** The match as it was at a snapshot of this scene. */
  Maker.prototype.restore = function (s) {
    const P = this.P, J = this.job;
    J.d.n = s.n; P.lastTouch = s.touch; J.pads = J.pads.filter((x) => x[1] <= s.t); J.up = null; J.maps = s.maps; J.wait = J.until = 0; J.items.forEach((x, i) => { x.got = s.got[i]; });
    const q = (x) => x + (Math.random() - 0.5) * 24; // (a hair's breadth on the ball is enough for another course of events)
    s.S.cars.forEach((c, i) => P.phys.setCar(i, { p: c.p, f: c.f, r: c.r, u: c.u, v: c.v, w: c.w, boost: c.boost })); P.phys.setBall(s.S.ball.p, [q(s.S.ball.v[0]), q(s.S.ball.v[1]), s.S.ball.v[2]]); P.phys.goal();
    P.simT = s.t; P.game.events = P.game.events.filter((e) => e.t <= s.t && e.type !== 'goal'); J.seen = P.game.events.length; [P.game.ga, P.game.gb] = s.g; P.touches = P.touches.filter((x) => x.t <= s.t); P.pendingShot = null; P.hidden = false; P.inGoal = 0; P.nextS = null; P.path = null; P.roles = null; P.kickoffPhase = false;
    P.bots.forEach((b) => { b.seq = null; b.aer = null; b.carry = null; b.posT = null; b.hunt = null; b.drib = null; b.ceil = b.wall = b.pin = b.pinchT = b.tapT = b.hoodT = b.wallAirT = b.gpinchT = b.savePath = b.kplan = b.gdOn = null; b.rollAt = null; b.rolled = b.airResets = 0; b.runTo = b.lastPl = b.pl = null; b.passAim = b.ceilT = null; b.gaveT = b.passT = b.flickT = b.resetFlipT = null; b.lastBy = null; }); P.lastHit = P.phys.read().cars.map((c) => c.hitTick); P.cars.forEach((k) => { k._wasDemoed = false; });
    const up = P.phys.read().pads; if (P.padMap && up) J.up = P.padMap.map((j) => (!up[j] || up[j].active ? 0 : up[j].cooldown));
  };
  /** What this thread has so far, for others to go on from; and going on from what another one has. */
  Maker.prototype.solid = function () { // (up to when it is settled: every save and demo due by then in place, and not yet at the goal, where each thread tries its own way)
    const J = this.job, l = J.snaps.length && J.snaps[J.snaps.length - 1].t; if (!l) return 0; return Math.max(0, Math.min(l, J.need.goal ? J.need.d * 0.86 - 5 : J.need.d, ...J.items.map((x) => (x.got != null || x.dead ? 1e9 : x.t - 3))));
  };
  Maker.prototype.give = function () {
    const P = this.P, J = this.job, upto = J && !J.done ? this.solid() + 0.01 : 0, l = J && J.snaps.filter((q) => q.t <= upto), s = l && l[l.length - 1]; if (!s) return null; const no = (k) => P.cars.indexOf(k);
    return { t: s.t, tape: J.d.a.slice(0, s.n * J.d.w), pads: J.pads.filter((x) => x[1] <= s.t), snaps: l.slice(-70).map((q) => Object.assign({}, q, { touch: no(q.touch), S: { ball: q.S.ball, cars: q.S.cars } })), items: J.items.map((x, i) => [s.got[i], x.n, x.dead, x.hit]), touches: P.touches.filter((x) => x.t <= s.t), events: P.game.events.filter((e) => e.t <= s.t && e.type !== 'goal'), tries: J.tries, extra: J.extra };
  };
  Maker.prototype.adopt = function (ck) {
    const P = this.P, J = this.job; J.d.a = new Int16Array(Math.max(ck.tape.length * 2, J.d.w * 1200)); J.d.a.set(ck.tape); J.pads = ck.pads; J.tries = ck.tries; J.extra = ck.extra; J.snaps = ck.snaps.map((q) => Object.assign(q, { touch: q.touch < 0 ? null : P.cars[q.touch] }));
    ck.items.forEach(([got, n, dead, hit], i) => Object.assign(J.items[i], { got, n, dead, hit })); P.touches = ck.touches; P.game.events = ck.events; this.restore(J.snaps.pop()); J.far = P.simT;
  };
  const span = (x) => 8 + Math.min(8, x.n * 0.3); // how long after its time a save or demo is waited for (before it, any moment will do)
  Maker.prototype.bot = function (name, side) { return this.P.cars.findIndex((k) => k.name === name && k.side === side); };
  /** A save or demo has happened: is it one of the list? Then the line-ups that fit it stay. */
  Maker.prototype.fits = function (e) {
    const J = this.job, o = e.side === 'A' ? 'B' : 'A', a = this.bot(e.type === 'save' ? e.shooter : e.who, e.side), b = this.bot(e.type === 'save' ? e.saver : e.victim, o); let best = null;
    J.items.forEach((x) => { if (x.got != null || x.dead || x.type !== e.type || (best && Math.abs(best.x.t - e.t) <= Math.abs(x.t - e.t))) return; const l = J.maps.filter((M) => M.map[x.a] === a && (x.type === 'demo' || M.map[x.b] === b)); if (l.length) best = { x, l }; });
    // the right keeper, but the shot is somebody else's: taken only after many tries (then it is told as it was)
    if (!best && e.type === 'save') J.items.forEach((x) => { if (best || x.got != null || x.dead || x.type !== 'save' || x.n < 30) return; const l = J.maps.filter((M) => M.map[x.b] === b && (M.map[x.a] < this.na) === (a < this.na)); if (l.length) best = { x, l, by: a }; });
    if (!best) return false; best.x.got = e.t; best.x.hit = best.by != null ? best.by : e.type === 'demo' ? b : null; J.maps = best.l; return true;
  };
  /** How well car i is lined up for a demo on car j (smaller is better; 0: not at all). */
  Maker.prototype.line = function (S, i, j) {
    const c = S.cars[i], q = S.cars[j]; if (c.team === q.team || c.demoed || q.demoed || !c.onGround || c.u[2] < 0.9 || q.p[2] > 60) return 0; const v = [q.p[0] - c.p[0], q.p[1] - c.p[1]], d = Math.hypot(v[0], v[1]), sp = Math.hypot(c.v[0], c.v[1]);
    const ang = Math.abs(Math.atan2(v[0] * c.r[0] + v[1] * c.r[1], v[0] * c.f[0] + v[1] * c.f[1])); return d < 300 || d > 3500 || ang > 0.9 || (c.boost < 20 && sp < 1900) ? 0 : d * (1 + ang) + (2300 - sp) * 0.6;
  };
  /** A demo is due: a bot that may be the player goes for an opponent within reach. */
  Maker.prototype.order = function () {
    const P = this.P, J = this.job, S = P.nextS; if (!S || P.bots.some((b) => b.hunt)) return; const can = [];
    J.items.forEach((x) => { if (x.type !== 'demo' || x.got != null || x.dead || P.simT < x.t - 6) return; const tried = new Set();
      J.maps.forEach((M) => { const i = M.map[x.a]; if (tried.has(i)) return; tried.add(i); S.cars.forEach((q, j) => { const w = this.line(S, i, j); if (w) can.push({ i, j, w }); }); }); });
    if (!can.length) return; can.sort((x, y) => x.w - y.w); const p = can[Math.floor(Math.random() * Math.min(2, can.length))]; P.bots[p.i].hunt = { j: p.j, at: S.tick / 120 };
  };
  /** A demolition that the record does not have: the car about to cause it loses a touch of speed just before, and it stays a bump. */
  Maker.prototype.spare = function () {
    const P = this.P, J = this.job, S = P.nextS; if (!S) return; let due = null;
    for (let i = 0; i < S.cars.length; i++) {
      const c = S.cars[i], v2 = c.v[0] * c.v[0] + c.v[1] * c.v[1] + c.v[2] * c.v[2]; if (c.demoed || v2 < 4.4e6 || P.bots[i].hunt) continue;
      for (let j = 0; j < S.cars.length; j++) {
        const q = S.cars[j]; if (q.team === c.team || q.demoed) continue; const x = q.p[0] - c.p[0], y = q.p[1] - c.p[1], z = q.p[2] - c.p[2], d2 = x * x + y * y + z * z; if (d2 > 4.2e5) continue;
        const a = c.v[0] - q.v[0], b = c.v[1] - q.v[1], e = c.v[2] - q.v[2], near = x * a + y * b + z * e; if (near <= 0) continue; const t = Math.min(0.13, near / (a * a + b * b + e * e + 1)), X = x - a * t, Y = y - b * t, Z = z - e * t; if (X * X + Y * Y + Z * Z > 44000) continue; // (they will not touch)
        if (!due) due = J.items.filter((k) => k.type === 'demo' && k.got == null && !k.dead && P.simT > k.t - 8); if (due.some((k) => J.maps.some((M) => M.map[k.a] === i))) continue;
        const f = 2070 / Math.sqrt(v2); P.phys.setCar(i, { p: c.p, f: c.f, r: c.r, u: c.u, v: [c.v[0] * f, c.v[1] * f, c.v[2] * f], w: c.w, boost: c.boost }); P.nextS = null; return;
      }
    }
  };
  /** The one that is wanted: a hunter already on his way at an opponent, close and nearly straight, does not miss by a hand's breadth. */
  Maker.prototype.press = function () {
    const P = this.P, S = P.nextS; if (!S || !P.bots) return; for (const b of P.bots) {
      if (!b.hunt) continue; const i = b.i, c = S.cars[i], q = S.cars[b.hunt.j]; if (!q || c.demoed || q.demoed || !c.onGround || c.u[2] < 0.95 || q.p[2] > 60) continue; const x = q.p[0] - c.p[0], y = q.p[1] - c.p[1], d = Math.sqrt(x * x + y * y), sp = Math.sqrt(c.v[0] * c.v[0] + c.v[1] * c.v[1]); if (d > 1100 || d < 60 || sp < 1650) continue;
      const t = d / 2250, X = x + q.v[0] * t, Y = y + q.v[1] * t, L = Math.sqrt(X * X + Y * Y) || 1, dt = (X * c.v[0] + Y * c.v[1]) / (L * sp), side = (c.v[0] * Y - c.v[1] * X) / (L * sp); if (dt < 0.9 || (Math.abs(side) < 0.02 && sp > 2230)) continue;
      const a = Math.max(-0.02, Math.min(0.02, side)), n = Math.min(2280, sp + 14), k = n / sp, C = Math.cos(a), Z = Math.sin(a), turn = (v) => [v[0] * C - v[1] * Z, v[0] * Z + v[1] * C, v[2]]; // (a degree and 14 uu/s a step)
      P.phys.setCar(i, { p: c.p, f: turn(c.f), r: turn(c.r), u: turn(c.u), v: [(c.v[0] * C - c.v[1] * Z) * k, (c.v[0] * Z + c.v[1] * C) * k, c.v[2]], w: c.w, boost: c.boost }); P.nextS = null; return;
    }
  };
  /** Does the ball as it is now end up in a goal? (1: the one at +y, -1: the other, 0: no) */
  const bound = (phys, n) => { for (const q of phys.predict(n || 62, 8)) if (Math.abs(q.p[1]) > 5200 && Math.abs(q.p[0]) < 893 && q.p[2] < 643) return Math.sign(q.p[1]); return 0; };
  /**
   * A player has just hit the ball: the hit may be turned a few degrees. A shot that the record has (the goal that is due,
   * a shot for a save) goes on target; one that it does not have goes just wide.
   */
  Maker.prototype.nudge = function () {
    const P = this.P, J = this.job, ts = P.touches, h = ts[ts.length - 1]; if (!h || h.t !== P.simT || J.hitT === h.t) return; J.hitT = h.t;
    const phys = P.phys, S = P.nextS || phys.read(), b = S.ball, v = b.v, sp = Math.hypot(v[0], v[1], v[2]), i = h.i, dir = i < this.na ? 1 : -1, G = J.need.goal, T = P.simT, W = b.w || [0, 0, 0];
    const set = (u) => phys.setBall(b.p, u, W), keep = () => { P.nextS = null; P.path = null; P.pred = null; }; let wish = false;
    const x = J.items.find((q) => q.type === 'save' && q.got == null && !q.dead && T > q.t - 25 && J.maps.some((M) => M.map[q.a] === i));
    if (x) wish = true;
    else if (G && T > J.need.d * 0.86 - 1 && !J.items.some((q) => q.got == null && !q.dead)) {
      let mate = -1; for (let j = ts.length - 2; j >= 0; j--) { if (ts[j].side !== h.side) break; if (ts[j].i !== i && T - ts[j].t < 4.5) { mate = ts[j].i; break; } } // who would get the assist
      wish = J.maps.some((M) => M.map[G.a] === i && (G.b < 0 ? mate < 0 : M.map[G.b] === mate));
    }
    const at = bound(phys);
    // the pass before the goal: the touch goes a little more to where the scorer will be
    if (!wish && G && G.b >= 0 && T > J.need.d * 0.86 - 6 && !J.items.some((q) => q.got == null && !q.dead)) {
      const M = J.maps.find((m) => m.map[G.b] === i); if (M && sp > 500) {
        const c = S.cars[M.map[G.a]], hs = Math.hypot(v[0], v[1]) || 1, t = Math.min(2, Math.hypot(c.p[0] - b.p[0], c.p[1] - b.p[1]) / Math.max(900, hs)), dx = c.p[0] + c.v[0] * t * 0.8 - b.p[0], dy = c.p[1] + c.v[1] * t * 0.8 + dir * 350 - b.p[1], L = Math.hypot(dx, dy) || 1, dot = (dx * v[0] + dy * v[1]) / (L * hs);
        if (dot > 0.8) { set([dx / L * hs, dy / L * hs, v[2]]); if (!bound(phys)) { keep(); P.pendingShot = null; return; } set(v); }
      }
    }
    if (wish && at !== dir && b.p[1] * dir > -1500 && sp > 700) {
      // many ways to put it there; for a goal those come first that go past the defenders furthest (the open corner), for a save the ones at the keeper
      const l = [], kp = x && S.cars[(J.maps.find((M) => M.map[x.a] === i) || J.maps[0]).map[x.b]], foes = S.cars.filter((c) => c.team !== S.cars[i].team && !c.demoed);
      for (let k = 0; k < 60 && l.length < 26; k++) {
        const tx = kp && Math.random() < 0.7 ? Math.max(-750, Math.min(750, kp.p[0] + (Math.random() - 0.5) * 500)) : (Math.random() * 2 - 1) * 740, tz = 110 + Math.random() * 420, q = Math.min(4200, Math.max(1500, sp) * (1 + Math.random() * 0.15)), dx = tx - b.p[0], dy = dir * 5200 - b.p[1], L = Math.hypot(dx, dy), t = L / q; if (dy * dir < 300) break;
        const low = b.p[2] < 130 && Math.abs(v[2]) < 250, u = [dx / t, dy / t, low ? v[2] : (tz - b.p[2] + 325 * t * t) / t], ul = Math.hypot(u[0], u[1], u[2]); if ((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (ul * sp) < 0.88) continue;
        let room = 9999; if (!kp) for (const c of foes) for (const w of [0.3, 0.55, 0.8, 1]) { const T1 = t * w, z = b.p[2] + u[2] * T1 - 325 * T1 * T1, m = Math.min(T1, 0.8); room = Math.min(room, Math.hypot(b.p[0] + u[0] * T1 - c.p[0] - c.v[0] * m, b.p[1] + u[1] * T1 - c.p[1] - c.v[1] * m, (Math.max(93, z) - c.p[2]) * 0.8) - 420 * Math.max(0, T1 - 0.45)); }
        l.push([kp ? Math.random() : room, u]);
      }
      l.sort((p1, p2) => p2[0] - p1[0]);
      for (const [, u] of l.slice(0, 7)) { set(u); if (bound(phys) === dir) { if (J.from && T - J.from.t < 8) { J.from.luck = Math.min(1, (J.from.luck || 0) + 0.3); J.from = null; } keep(); P.pendingShot = { i, side: h.side, t: T }; return; } }
      set(v); return;
    }
    if (at && !(wish && at === dir)) { // not in the record: wide, or over
      for (let k = 1; k <= 12; k++) for (const g of [1, -1]) { const a = g * k * 0.035, c = Math.cos(a), z = Math.sin(a); set([v[0] * c - v[1] * z, v[0] * z + v[1] * c, v[2]]); if (!bound(phys)) { keep(); P.pendingShot = null; return; } }
      set(v);
    }
  };
  /** A promising moment between two times to go on from: the player (in one of the line-ups left) at the ball, his team attacking. */
  Maker.prototype.spot = function (from, to, player) {
    const J = this.job, l = [], bots = [...new Set(J.maps.map((M) => M.map[player]))];
    for (const s of J.snaps) { if (s.t < from || s.t > to) continue; const b = s.S.ball; let v = -9; for (const i of bots) { const dir = i < this.na ? 1 : -1, c = s.S.cars[i]; v = Math.max(v, b.p[1] * dir / 4000 + Math.max(-1, Math.min(1, b.v[1] * dir / 2000)) * 0.7 - Math.hypot(c.p[0] - b.p[0], c.p[1] - b.p[1]) / 2000 + c.boost / 300 - s.S.cars.reduce((n, q) => n + (q.team !== c.team && !q.demoed && q.p[1] * dir > b.p[1] * dir + 200 ? 0.16 : 0), 0)); } l.push({ t: s.t, v: v + (s.luck || 0), s }); }
    if (!l.length) return null; l.sort((a, b) => b.v - a.v); const q = l[Math.floor(Math.random() * Math.min(4, l.length))]; J.from = q.s; q.s.luck = (q.s.luck || 0) - 0.12; return q.t + 0.01; // (each try from there makes the next a little less likely, a chance it led to more so)
  };
  /** An attack taken up at time `since` has come to nothing: the others have had the ball for a while, or it is far from their goal. */
  Maker.prototype.lost = function (since, G) {
    const P = this.P, J = this.job, t = P.simT - since; if (t < 2.2 || J.d.n % 24 > 1) return false; const b = P.nextS && P.nextS.ball, l = P.touches[P.touches.length - 1]; if (!b) return false;
    if (t > 2.6 && !P.touches.some((x) => x.t > since && J.maps.some((M) => (M.map[G.a] < this.na) === (x.i < this.na)))) return true; // (nobody of his team has got to it)
    return !J.maps.some((M) => { const dir = M.map[G.a] < this.na ? 1 : -1, mine = l && (l.i < this.na) === (dir > 0), y = b.p[1] * dir, v = b.v[1] * dir; return mine ? y > (t > 3.6 ? 600 : -1500) || v > 400 : y > 2600 && v > -300; });
  };
  /** The same for a demo: he has an opponent lined up. */
  Maker.prototype.chance = function (from, to, player) {
    const l = [], bots = [...new Set(this.job.maps.map((M) => M.map[player]))]; for (const s of this.job.snaps) { if (s.t < from || s.t > to) continue; let v = 0; for (const i of bots) s.S.cars.forEach((q, j) => { const w = this.line(s.S, i, j); if (w && (!v || w < v)) v = w; }); if (v) l.push({ t: s.t, v }); }
    if (!l.length) return null; l.sort((a, b) => a.v - b.v); return l[Math.floor(Math.random() * Math.min(5, l.length))].t + 0.01;
  };
  /** Works on the scene for up to ms milliseconds; true when it is finished (this.job.scene). */
  Maker.prototype.work = function (ms) {
    const P = this.P; if (!this.job || this.job.done) return true; if (!P.ready) return false; this.bots();
    const from = performance.now(), N = this.job.need, G = N.goal, short = N.d < 12, lo = N.d * 0.86, hi = N.d * 1.18 + 1;
    const out = (r) => { this.job.spent += performance.now() - from; return r; };
    do {
      const J = this.job, hard = J.goals; let goal = false;
      if (J.spent + performance.now() - from > 60000) J.items.forEach((x) => { if (x.got == null) x.dead = true; }); // (a minute of trying: without it, then)
      if (P.simT > J.far + 0.5) { J.far = P.simT; J.deep = 0; }
      J.shadow = hard > 8 && Math.floor(hard * 2) % 2 > 0; // (only when it has not worked for long: every other try they hold off and cover instead of challenging)
      if (G && hard > 1 && P.simT > lo - 4) J.open = J.maps.length && J.maps.every((M) => M.m === J.maps[0].m) ? ((G.side === 'A') === (J.maps[0].m === 1) ? 'B' : 'A') : hard % 2 ? 'A' : 'B'; // the other side's keeper is caught out
      for (let i = 0; i < 24 && !goal; i++) { P.simT += TICK; this.spare(); this.press(); goal = P.tick(); if (!goal) this.nudge(); if (!G && P.simT >= N.d) break; if (P.game.events.length > J.seen + (goal ? 1 : 0)) break; }
      // what has just happened
      this.plan(); let bad = null; while (!bad && J.seen < P.game.events.length) { const e = P.game.events[J.seen++]; if (e.type !== 'goal' && !this.fits(e)) bad = e; }
      if (bad) { if (J.deep < 40) { J.deep++; this.rewind(P.simT - 1.2 - Math.min(6, J.deep * 0.4)); this.job.deep = J.deep; this.job.far = J.far; continue; } J.extra++; bad.extra = true; J.deep = 0; }
      const late = J.items.find((x) => x.got == null && !x.dead && (P.simT > x.t + span(x) && !(J.wait > P.simT) || (J.wait && x === J.on && (P.simT > J.wait || (x.type === 'save' && this.lost(J.wait - 6, x)))) || goal || (!G && P.simT >= N.d)));
      if (late && !(goal && !G)) { if (++late.n > 450) { late.dead = true; } else { const lo2 = Math.max(3, Math.min(late.t - 7, P.simT - 5)), h = !(late.n % 6) ? null : late.type === 'save' ? this.spot(lo2, P.simT - 1, late.a) : this.chance(lo2, P.simT - 1, late.a); if (h != null) { this.rewind(h); this.job.wait = h + (late.type === 'save' ? 6 : 3); this.job.on = this.job.items[J.items.indexOf(late)]; continue; } this.rewind(Math.min(P.simT - 3, Math.max(late.t - 4, P.simT - span(late) - 2) - Math.random() * 3)); continue; } }
      if (!G) { if (goal) { J.deep++; this.rewind(P.simT - 2.5 - Math.min(6, J.deep * 0.5)); this.job.deep = J.deep; this.job.far = J.far; continue; } if (P.simT >= N.d) return out(this.finish(null)); if (J.d.n % 12 < 24) this.order(); continue; }
      if (goal) {
        const T = P.simT, e = P.game.events[P.game.events.length - 1], a = this.bot(e.scorer, e.side), b = e.assist ? this.bot(e.assist, e.side) : -1, L = J.d.a, at = (J.d.n - 1) * J.d.w; J.goals++;
        const inNet = Math.abs(L[at]) > 4850 * 4 && Math.abs(L[at + 1]) < 4000; // the last picture has to show the ball at the goal
        const tired = J.goals > 180 || J.spent > 30000, who = a < 0 ? [] : J.maps.filter((M) => M.map[G.a] === a && (G.b < 0 ? b < 0 : M.map[G.b] === b)), lax = who.length || !tired || a < 0 ? who : J.maps.filter((M) => M.map[G.a] === a);
        const time = T >= lo && (T <= hi || (short && J.goals > 14));
        if (inNet && lax.length && time) { J.maps = lax; J.pass = who.length > 0; return out(this.finish(e)); }
        if (inNet && (J.goals > 500 || J.spent > 75000) && a >= 0 && T >= lo * 0.8) { const l = this.all.filter((M) => M.map[G.a] === a); J.maps = l.length ? l : J.maps; J.wrong = true; return out(this.finish(e)); } // (never seen to be needed)
        this.rewind(T < lo ? T - 2 - Math.min(8, J.goals * 0.3) * Math.random() : Math.max(lo - 3 - Math.random() * 4, T - 2.5 - Math.random() * 5)); continue;
      }
      // (a try gets ten seconds - counted from when the last save or demo is in place)
      const due = J.items.some((x) => x.got == null && !x.dead), end = due ? hi : Math.min(hi, Math.max(lo, ...J.items.map((x) => (x.got == null ? 0 : x.got + 1))) + 10);
      if (P.simT > end + (short && J.goals > 14 ? 60 : 0) || (!due && J.until && P.simT > lo && (P.simT > J.until || this.lost(J.until - 6, G)))) {
        J.goals += 0.5; const h = J.goals % 4 ? this.spot(lo - 6, Math.min(hi, P.simT) - 1, G.b >= 0 && J.goals % 3 < 2 ? G.b : G.a) : null, until = h == null ? 0 : h + 6;
        this.rewind(h == null ? lo - 2 - Math.random() * 6 : h); this.job.until = until; continue;
      } // nobody scored in time: again from shortly before
      this.order();
    } while (performance.now() - from < ms);
    return out(false);
  };
  Maker.prototype.finish = function (e) {
    const P = this.P, J = this.job; J.done = true; J.open = null; const M = J.maps[0];
    J.scene = { w: J.d.w, n: J.d.n, d: J.d.done(), pads: J.pads, len: (J.d.n - 1) * TICK, m: M.m, map: M.map.slice(), goal: e, tries: J.tries, spent: J.spent, got: J.items.map((x) => (x.dead ? null : x.got)), hit: J.items.map((x) => x.hit) };
    return true;
  };

  /* Scenes are made in background threads (this file again, as a worker); in the page itself where that is not possible. */
  const HERE = global.document && global.document.currentScript && global.document.currentScript.src;
  if (typeof WorkerGlobalScope !== 'undefined' && global instanceof WorkerGlobalScope) {
    let K = null, on = 0; global.onmessage = ({ data: q }) => {
      if (q.decals) { // (the small pictures of cars are made in a thread too: js/pitch3d.js, RLDecalPics)
        try { global.window = global; global.RLBase = q.decals.base; global.devicePixelRatio = q.decals.dpr; global.document = { createElement: () => new OffscreenCanvas(8, 8) }; global.importScripts('vendor/three.min.js', 'vendor/three-gltf.js', 'pitch3d.js'); global.RLDecalShop.open(); } catch (e) { global.postMessage({ failed: String(e) }); } return;
      }
      if (q.hello) { try { global.window = global; global.importScripts('phys/rsweb.js', 'phys/arena.js', 'phys/rlphys.js', 'phys/rlu.js', 'phys/bots.js', 'pitch.js', 'phys/physpitch.js'); global.RLPhysPitch.noMind = true; boot(q); } catch (e) { global.postMessage({ failed: String(e) }); } return; }
      if (q.give) { if (on === q.id && K && K.job && K.job.id === q.id) { const ck = K.give(); if (ck) global.postMessage({ id: q.id, ck }, [ck.tape.buffer]); } return; }
      on = q.id; if (!q.need) return; let ck = q.ck; const id = q.id, go = () => {
        if (on !== id) return; if (K.P.failed) { global.postMessage({ failed: 'physics' }); return; }
        if (!K.P.ready) { setTimeout(go, 20); return; } if (!K.job || K.job.id !== id) { K.start(q.need); if (ck) { K.adopt(ck); ck = null; } K.job.id = id; }
        const done = K.work(80); K.job.id = id; if (!done) { global.postMessage({ id, far: K.job.far / q.need.d, at: K.solid() }); setTimeout(go, 0); return; }
        const c = K.job.scene; global.postMessage({ id, scene: c }, [c.d.buffer]);
      }; go();
    };
    function boot(q) { Base = global.RLPitch; K = new Maker(q.A, q.B); global.postMessage({ ready: true }); }
  }
  /** A few threads that make scenes: ask(slot, need), each answers with onscene(slot, scene) or, when none can run, onfail(). */
  function Crew(A, B, onscene, onfail) {
    const nav = global.navigator || {}, cores = nav.hardwareConcurrency || 4, big = (nav.deviceMemory || 8) >= 8 && !(global.matchMedia && global.matchMedia('(pointer: coarse)').matches), n = Math.max(1, Math.min(big ? 7 : 4, cores - 1)), // (one core stays free for the page)
      slim = (t) => ({ name: t.name, id: t.id, color: t.color, players: t.players.slice(0, 3).map((p) => ({ name: p.name, rating: p.rating })) }); let ids = 0;
    this.slots = [...Array(n)].map(() => { const s = { ok: false, scene: null, id: 0, far: 0, at: 0 }; s.w = new Worker(HERE); s.w.onerror = () => onfail(); s.w.onmessage = ({ data: q }) => { if (q.failed) onfail(q.failed); else if (q.ready) s.ok = true; else if (q.id === s.id && s.scene) { if (q.scene) { const x = s.scene; s.scene = null; onscene(x, q.scene); } else if (q.ck) this.share(s, q.ck); else { s.far = q.far; s.at = q.at; this.level(s); } } }; s.w.postMessage({ hello: true, A: slim(A), B: slim(B) }); return s; });
    this.ask = (s, scene, need) => { s.scene = scene; s.need = need; s.far = s.at = 0; s.since = performance.now(); s.id = ++ids; s.w.postMessage({ id: s.id, need }); };
    /* Several threads on one scene: whoever falls behind goes on from where the one furthest ahead is, each its own way from there. */
    const behind = (s, t) => this.slots.filter((x) => x !== s && x.scene === s.scene && x.at < t - 3.5 && performance.now() - x.since > 350);
    this.level = (s) => { if (s.asked && performance.now() - s.asked < 500) return; if (s.at > 5 && behind(s, s.at).length) { s.asked = performance.now(); s.w.postMessage({ id: s.id, give: true }); } };
    this.share = (s, ck) => { behind(s, ck.t).forEach((x) => { x.id = ++ids; x.at = ck.t; x.since = performance.now(); x.w.postMessage({ id: x.id, need: x.need, ck }); }); };
    this.drop = (s) => { if (s.scene) { s.scene = null; s.id = ++ids; s.w.postMessage({ id: s.id }); } };
    this.close = () => this.slots.forEach((s) => s.w.terminate());
  }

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
    const no = (name, side) => this.cars.findIndex((k) => k.name === name && k.side === side), other = (x) => (x === 'A' ? 'B' : 'A');
    /** The saves and demos of a game for the scenes: as recorded, or (only the box score is left) spread over the game. */
    const wants = (g) => {
      let l = (g.want || []).filter((e) => e.type === 'save' || e.type === 'demo').map((e) => Object.assign({}, e));
      if (!l.length) { const end = g.ot ? 300 + g.otTime : 300, sh = {}; let k = 0; const at = () => ((k++ * 0.618034 + 0.23 + (g.ga * 0.17 + g.gb * 0.31)) % 1) * (end - 16) + 8; g.pstats.forEach((p) => { sh[p.side + p.name] = p.sh - p.g; });
        g.pstats.forEach((p) => { const o = g.pstats.filter((q) => q.side !== p.side); for (let i = 0; i < p.sv; i++) { const f = o.slice().sort((x, y) => sh[y.side + y.name] - sh[x.side + x.name])[0]; sh[f.side + f.name]--; l.push({ t: at(), type: 'save', side: f.side, shooter: f.name, saver: p.name }); } for (let i = 0; i < p.dm; i++) l.push({ t: at(), type: 'demo', side: p.side, who: p.name, victim: o[(i + k) % o.length].name }); }); }
      l.forEach((e) => { e.a = no(e.type === 'save' ? e.shooter : e.who, e.side); e.b = no(e.type === 'save' ? e.saver : e.victim, other(e.side)); }); return l.filter((e) => e.a >= 0 && e.b >= 0).sort((x, y) => x.t - y.t);
    };
    this.plan = games.map((g, i) => {
      if (rec && !rec.made) return rec.games[i].map((s, j, l) => ({ t0: Math.max(0, s.t0), from: s.t0, t1: s.goal ? s.t1 : j < l.length - 1 ? Math.max(s.t1, l[j + 1].t0) : 1e9, cut: !!s.goal, box: s, map: this.straight, m: 1, rate: 1, off: 0, hold: 0 }));
      const out = [], goals = g.events.filter((e) => e.type === 'goal'); let t = 0;
      goals.forEach((e) => { if (e.t > 300 && t < 300) { out.push({ t0: t, t1: 300, goal: null }); t = 300; } out.push({ t0: t, t1: e.t, goal: e }); t = e.t; });
      if (t < 300) out.push({ t0: t, t1: 300, goal: null });
      // each save and demo to its scene (not into one of a few seconds: then to the nearest longer one)
      const roomy = out.filter((x) => x.t1 - x.t0 >= 14); out.forEach((x) => { x.list = []; });
wants(g).forEach((e) => { // (a scene takes one for every 14 seconds it lasts, then the next nearest has room)
        const l = roomy.length ? roomy : out, far = (p) => Math.max(p.t0 - e.t, e.t - p.t1, 0) + Math.max(0, (p.list.length + 1) * 14 - (p.t1 - p.t0)) * 12, x = l.slice().sort((p, q) => far(p) - far(q))[0]; x.list.push({ type: e.type, t: e.t, a: e.a, b: e.b, e }); });
      out.forEach((x) => { const d = x.t1 - x.t0, from = Math.min(12, d / 3), step = Math.max(0, d - from - 6) / x.list.length; x.list.sort((p, q) => p.t - q.t).forEach((q, k) => { q.t = Math.max(from + k * step, Math.min(from + (k + 1) * step, q.t - x.t0)); }); }); // well apart
      if (rec) rec.games[i].forEach((s, j) => { if (!s || !out[j]) return; const { fix, evs } = s; Object.assign(out[j], fix, { box: s, evs }); if (out[j].goal) Object.assign(out[j].goal, s.look); g.events.push(...evs); }), g.events.sort((a, b) => a.t - b.t); // as it was made the first time
      return out;
    });
    this.maker = this.crew = null; this.makes = !(rec && !rec.made) && n > 0;
    if (this.makes) { const alone = () => { if (this.crew) { this.crew.close(); this.crew = null; } if (!this.maker && !this.shut) this.maker = new Maker(A, B); }; try { if (!HERE || typeof Worker !== 'function') throw 0; this.crew = new Crew(A, B, (s, c) => { this.crew.slots.forEach((x) => { if (x.scene === s) this.crew.drop(x); }); this.take(s, c); }, alone); } catch (e) { alone(); } }
    this.load(); this.show(0);
  }
  if (Base) RewatchPitch.prototype = Object.create(Base.prototype); RewatchPitch.prototype.constructor = RewatchPitch;
  const RP = RewatchPitch.prototype;
  RP.scene = function () { const p = this.plan[this.gi]; return p && p[Math.min(this.si, p.length - 1)]; };
  /** Unpacks the recorded scenes of the game on now and the next (and lets go of the others). */
  RP.load = function () { if (!Array.isArray(this.plan)) return; this.plan.forEach((p, i) => p.forEach((s) => { const b = s.box; if (!b) return; if (i !== this.gi && i !== this.gi + 1) { s.seg = null; return; } if (s.seg || s.opening) return; s.opening = true; unsqueeze(b.data, b.w).then((d) => { s.opening = false; s.seg = { w: b.w, n: b.n, d, pads: b.pads }; if (s === this.scene()) this.show(Math.max(this.simT, s.t0)); }); })); };
  RP.close = function () { this.shut = true; if (this.crew) this.crew.close(); this.crew = this.maker = null; };
  /** The scenes made so far, to be kept: the same ones are shown the next time. */
  RP.made = async function (res, script) {
    if (!this.fresh) return null; await Promise.all([].concat(...this.plan).map((s) => s.packing)); const games = this.plan.map((p) => p.map((s) => s.box || null));
    return { v: 2, made: true, at: Date.now(), sig: sign(res), script: script || null, games };
  };
  /** How far the clock may run: up to the scene that is still being made (or, in one without a goal, as far as it has got). */
  RP.limit = function (t) { const s = this.scene(); if (s && s.seg && (s.cut || s.goal)) return s.t1; if (s && s.box && !s.seg) return s.t0; if (!s || s.seg) { const p = this.plan[this.gi], q = p && p[this.si + 1]; return q && !q.seg && s && !s.goal && s.t1 <= 300 ? s.t1 : 1e9; } return s.t0; };
  RP.waiting = function (t) { const s = this.scene(); return !!s && t >= this.limit(t) - 0.001 && !(this.scene() || {}).seg; };
  const orderOf = (R, s) => { const g = s.goal, no = (name) => R.cars.findIndex((k) => k.name === name && k.side === g.side); return { d: s.t1 - s.t0, goal: g && { side: g.side, a: no(g.scorer), b: g.assist ? no(g.assist) : -1 }, list: s.list.map((x) => ({ type: x.type, t: x.t, a: x.a, b: x.b })) }; };
  /** Has the coming scenes made. A scene that is waited for is tried by every thread at once: the first one ready is it. */
  RP.work = function (t, speed) {
    if (!this.makes) return; const want = [], cur = this.scene();
    for (let gi = this.gi; gi < this.plan.length; gi++) for (let si = gi === this.gi ? this.si : 0; si < this.plan[gi].length; si++) { const s = this.plan[gi][si]; if (!s.seg && !s.box) { s.game = this.games[gi]; want.push(s); } }
    if (!want.length) return; const now = want[0] === cur; if (!now && this.hint && want.includes(this.hint)) { want.splice(want.indexOf(this.hint), 1); want.unshift(this.hint); }
    if (this.crew) {
      const S = this.crew.slots, on = (s) => S.filter((x) => x.scene === s).length; if (now) S.forEach((x) => { if (x.scene && x.scene !== cur) this.crew.drop(x); });
      S.forEach((x) => { if (!x.ok || x.scene) return; const s = now ? cur : (want[0] === this.hint ? this.hint : want.find((q) => !on(q))) || (want[0].t0 - t < 40 * Math.max(1, speed || 1) || want.length < 3 ? want.slice().sort((a, b) => on(a) - on(b))[0] : null); if (s) this.crew.ask(x, s, orderOf(this, s)); }); return;
    }
    const K = this.maker, s = want[0]; if (!K || K.P.failed) return; if (!K.job || K.mine !== s) { if (!K.P.ready) return; K.start(orderOf(this, s)); K.mine = s; }
    if (K.work(now ? 55 : 12)) this.take(s, K.job.scene);
  };
  /** How far the scene that is waited for has got, 0 to 1. */
  RP.progress = function () { const s = this.scene(); if (!s) return 0; const f = this.crew ? Math.max(0, ...this.crew.slots.filter((x) => x.scene === s).map((x) => x.far)) : this.maker && this.maker.mine === s && this.maker.job ? this.maker.job.far / this.maker.job.need.d : 0; return (s.best = Math.max(s.best || 0, Math.min(0.99, f))); };
  /** The saves and demos of a scene go into the game's events, at the moment they happen on the pitch. */
  RP.tell = function (s, got, hit) {
    s.evs = []; s.list.forEach((x, i) => { if (got[i] == null) return; const at = Math.min(s.t1 - 0.05, s.t0 + s.hold + (got[i] - s.off) / s.rate); if (at < s.t0) return; const e = Object.assign({}, x.e, { t: at }); delete e.a; delete e.b; if (hit[i] != null) e[e.type === 'demo' ? 'victim' : 'shooter'] = this.cars[s.map.indexOf(hit[i])].name; if (at > 300) e.ot = true; s.game.events.push(e); s.evs.push(e); });
    s.game.events.sort((a, b) => a.t - b.t);
  };
  RP.take = function (s, c) {
    if (s.seg || s.box) return;
    const d = s.t1 - s.t0; s.m = c.m; s.map = c.map; s.off = 0; s.hold = 0; s.rate = 1;
    if (s.goal && c.goal) {
      if (c.len > d * 1.3) s.off = c.len - d * 1.15; // much too long: it starts in the middle of play
      s.rate = (c.len - s.off) / d; if (s.rate < 0.82) { s.hold = d - (c.len - s.off) / 0.82; s.rate = 0.82; }
      ['speed', 'style', 'facts'].forEach((k) => { if (c.goal[k] != null) s.goal[k] = c.goal[k]; });
    }
    this.tell(s, c.got, c.hit); s.seg = { w: c.w, n: c.n, d: c.d, pads: c.pads }; this.fresh = true;
    s.packing = squeeze(c.d, c.w).then((data) => { s.box = { w: c.w, n: c.n, data, pads: c.pads, fix: { m: s.m, map: s.map, rate: s.rate, off: s.off, hold: s.hold }, evs: s.evs, look: s.goal && { speed: s.goal.speed, style: s.goal.style, facts: s.goal.facts } }; this.load(); });
  };
  /** The picture at clock time t of the scene on now: of a recording, the very step that was on then. */
  RP.show = function (t) {
    const s = this.scene(); if (!s) return; const seg = s.seg; if (!seg) return;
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
  /** To any moment: game i at clock time t. The scene that holds it is on next (when it is still to be made, the clock waits for it there). */
  RP.seek = function (i, t) {
    const p = this.plan[i]; if (!p || !p.length) return; const other = i !== this.gi; this.gi = i; this.si = 0; while (this.si < p.length - 1 && t >= p[this.si + 1].t0 - 1e-6 && t >= p[this.si].t1 - 0.05) this.si++;
    this.simT = t; this.hidden = false; this.inGoal = 0; this.pendingGoal = null; this.fx = []; this.shake = 0; if (other || !(this.scene() || {}).seg) this.load(); this.show(t);
  };
  /** The user points at a moment: whoever is free prepares it, and those busy with something not needed soon come over. */
  RP.point = function (i, t) {
    const p = this.plan[i], s = p && p.find((x) => t < x.t1) ; if (!s || s === this.hint) return; this.hint = s; if (s.seg || s.box || !this.crew) return; const cur = this.scene();
    const S = this.crew.slots.filter((x) => x.scene && x.scene !== s && x.scene !== cur).sort((a, b) => a.far - b.far); S.slice(0, Math.max(1, S.length - 1)).forEach((x) => { if (x.far < 0.6) this.crew.drop(x); });
  };
  /** Which parts of the game on now are there already: [from, to, ready]. */
  RP.parts = function (i) { return (this.plan[i] || []).map((s) => [s.t0, s.t1, !!(s.seg || s.box)]); };
  RP.newGame = function () { this.toGame(Math.min(this.gi + 1, this.plan.length - 1)); };
  RP.coast = function () {};
  RP.goal = function (side) { const s = this.scene(); if (s && s.seg) this.show(s.t1); /* (at high speed the picture may be a moment behind: the ball is in now) */ return Phys().prototype.goal.call(this, side); };

  global.RLRewatch = { kind: (res) => kinds[sign(res)] || null, record, keep, find, Maker, Pitch: RewatchPitch, store, db: { put, get, del, keys }, _: { TICK, HEAD, CAR, squeeze, unsqueeze, upgrade, Tape } };
})(typeof window !== 'undefined' ? window : globalThis);
