/*
 * RLPhys - Rocket League physics for watched games: RocketSim (MIT, github.com/ZealanL/RocketSim) compiled to
 * WebAssembly (js/phys/rsweb.js), in our own Soccar arena (js/phys/arena.js, fitted to replay ball paths).
 * Cars move only through controller inputs. Coordinates are the game's: x across the field (+-4096), y along it
 * (+-5120; blue defends -y), z up. Each car has forward / right / up vectors (RL's frame is left-handed).
 */
(function (global) {
  'use strict';
  const CF = 40; // floats per car in the state buffer (see physics/rsweb.cpp)

  function Phys(M) { this.M = M; this.cars = []; this.cp = M._malloc(4 * 20); }

  /** Load the engine and the arena once; resolves to a Phys. */
  Phys.load = function () { return Phys._loading || (Phys._loading = Phys.fresh()); };
  /** A second arena of its own, in which the players try things out in their heads (js/phys/bots.js, imagine). */
  Phys.spare = function () { return Phys._spare || (Phys._spare = Phys.fresh()); };
  Phys.fresh = function () {
    const make = global.RocketSimWasm;
    if (typeof make !== 'function') return Promise.reject(new Error('physics engine script not loaded'));
    return make().then((M) => {
      const b64 = global.RS_ARENA_B64;
      const bin = typeof atob === 'function' ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : Uint8Array.from(Buffer.from(b64, 'base64'));
      const p = M._malloc(bin.length); M.HEAPU8.set(bin, p);
      M._rs_init(p, bin.length);
      return new Phys(M);
    });
  };

  /** A new match: nBlue + nOrange Octanes, 120 ticks per second, at a kickoff. */
  Phys.prototype.newMatch = function (nBlue, nOrange, seed) {
    const M = this.M; M._rs_new_arena(120); this.cars = [];
    for (let i = 0; i < nBlue; i++) this.cars.push({ team: 0, i: M._rs_add_car(0) });
    for (let i = 0; i < nOrange; i++) this.cars.push({ team: 1, i: M._rs_add_car(1) });
    this.kickoff(seed);
  };
  Phys.prototype.kickoff = function (seed) { this.M._rs_kickoff(seed == null ? -1 : seed); };
  Phys.prototype.step = function (n) { this.M._rs_step(n || 1); };
  /** Which team just scored (0 blue, 1 orange), or -1. */
  Phys.prototype.goal = function () { return this.M._rs_goal(); };
  Phys.prototype.control = function (i, c) {
    this.M._rs_controls(i, c.throttle || 0, c.steer || 0, c.pitch || 0, c.yaw || 0, c.roll || 0, c.jump ? 1 : 0, c.boost ? 1 : 0, c.handbrake ? 1 : 0);
  };
  const v3 = (a, o) => [a[o], a[o + 1], a[o + 2]];
  /** The whole state, as plain objects (fresh arrays each call). */
  Phys.prototype.read = function () {
    const M = this.M, q = M._rs_state() >> 2, H = M.HEAPF32;
    const S = { tick: H[q + 9], pads: null, ball: { p: v3(H, q), v: v3(H, q + 3), w: v3(H, q + 6) }, cars: [] };
    this.cars.forEach((c, k) => {
      const o = q + 16 + k * CF;
      S.cars.push({
        team: c.team, p: v3(H, o), f: v3(H, o + 3), r: v3(H, o + 6), u: v3(H, o + 9), v: v3(H, o + 12), w: v3(H, o + 15),
        boost: H[o + 18], onGround: H[o + 19] > 0.5, hasJumped: H[o + 20] > 0.5, hasDoubleJumped: H[o + 21] > 0.5, hasFlipped: H[o + 22] > 0.5,
        isFlipping: H[o + 23] > 0.5, flipTime: H[o + 24], isJumping: H[o + 25] > 0.5, jumpTime: H[o + 26], boosting: H[o + 27] > 0.5,
        supersonic: H[o + 28] > 0.5, demoed: H[o + 29] > 0.5, respawn: H[o + 30], handbrake: H[o + 31], hitTick: H[o + 32], airTime: H[o + 33], wheels: H[o + 34],
      });
    });
    S.pads = this.pads();
    return S;
  };
  /** Boost pads: [{p, big, active, cooldown}]. */
  Phys.prototype.pads = function () {
    const M = this.M, q = M._rs_pads() >> 2, H = M.HEAPF32, n = H[q], out = [];
    const at = this.padAt && this.padAt.length === n ? this.padAt : (this.padAt = [...Array(n)].map((_, i) => v3(H, q + 1 + i * 6))); // (they do not move)
    for (let i = 0; i < n; i++) { const o = q + 1 + i * 6; out.push({ p: at[i], big: H[o + 3] > 0.5, active: H[o + 4] > 0.5, cooldown: H[o + 5] }); }
    return out;
  };
  /** Ball prediction: n samples every `stride` ticks, as [{p, v, t}] (t in seconds from now). */
  Phys.prototype.predict = function (n, stride) {
    const M = this.M, q = M._rs_predict(n, stride) >> 2, H = M.HEAPF32, out = [];
    for (let i = 0; i < n; i++) out.push({ p: v3(H, q + i * 6), v: v3(H, q + i * 6 + 3), t: ((i + 1) * stride) / 120 });
    return out;
  };
  /** Place a car (pos, forward, right, up, vel, angvel, boost) or the ball. */
  Phys.prototype.setCar = function (k, s) {
    const M = this.M, a = [].concat(s.p, s.f, s.r, s.u, s.v || [0, 0, 0], s.w || [0, 0, 0], [s.boost == null ? 33 : s.boost]);
    M.HEAPF32.set(a, this.cp >> 2); M._rs_set_car(this.cars[k].i, this.cp);
  };
  /**
   * Before cars are put into the air: the engine keeps "has jumped, has flipped" when a car is placed, so one that has used its flip would have none in the
   * new place either. Those cars stand on the ground for a moment first, out of everybody's way. (Place the cars and the ball after this.)
   */
  Phys.prototype.fresh = function () {
    const S = this.read(), l = S.cars.map((c, k) => (!c.demoed && (c.hasFlipped || c.hasJumped || c.hasDoubleJumped || c.isJumping) ? k : -1)).filter((k) => k >= 0); if (!l.length) return;
    this.setBall([0, 0, 1700], [0, 0, 0]); S.cars.forEach((c, k) => { if (!c.demoed) this.setCar(k, { p: [-2500 + k * 900, -3600, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], boost: c.boost }); this.control(k, {}); });
    this.step(4);
  };
  Phys.prototype.setBall = function (p, v, w) { const W = w || [0, 0, 0], V = v || [0, 0, -1]; this.M._rs_set_ball(p[0], p[1], p[2], V[0], V[1], V[2], W[0], W[1], W[2]); };

  global.RLPhys = Phys;
})(typeof window !== 'undefined' ? window : globalThis);
