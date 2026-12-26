/*
 * RLU - aerial and air-turn controllers ported to JavaScript from RLUtilities (MIT, (c) 2019 samuelpmish,
 * github.com/samuelpmish/RLUtilities): src/mechanics/reorient.cc and src/mechanics/aerial.cc.
 *
 * Orientation matrices are 3x3 arrays of rows; their columns are (forward, left, up) in RLUtilities' terms. RocketSim's
 * "right" vector is the same axis as RLUtilities' "left" (the game's frame is left-handed), so a car's matrix here is
 * built from (forward, right, up) as given by RLPhys. Controls come out in the game's input convention.
 */
(function (global) {
  'use strict';
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const len = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const clip = (v, a, b) => Math.max(a, Math.min(b, v));
  const sgn = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
  // matrices as rows
  const cols = (f, l, u) => [[f[0], l[0], u[0]], [f[1], l[1], u[1]], [f[2], l[2], u[2]]];
  const T3 = (M) => [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]];
  const MM = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const Mv = (A, v) => [dot(A[0], v), dot(A[1], v), dot(A[2], v)];
  const vM = (v, A) => [0, 1, 2].map((j) => v[0] * A[0][j] + v[1] * A[1][j] + v[2] * A[2][j]);
  const det = (A) => A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
  const inv = (A) => {
    const d = det(A) || 1e-9;
    return [
      [(A[1][1] * A[2][2] - A[1][2] * A[2][1]) / d, (A[0][2] * A[2][1] - A[0][1] * A[2][2]) / d, (A[0][1] * A[1][2] - A[0][2] * A[1][1]) / d],
      [(A[1][2] * A[2][0] - A[1][0] * A[2][2]) / d, (A[0][0] * A[2][2] - A[0][2] * A[2][0]) / d, (A[0][2] * A[1][0] - A[0][0] * A[1][2]) / d],
      [(A[1][0] * A[2][1] - A[1][1] * A[2][0]) / d, (A[0][1] * A[2][0] - A[0][0] * A[2][1]) / d, (A[0][0] * A[1][1] - A[0][1] * A[1][0]) / d],
    ];
  };
  const lookAt = (direction, up) => {
    const f = norm(direction); let l = cross(up, f);
    if (len(l) < 1e-3) l = cross([1, 0, 0], f); // looking straight up / down: any sideways reference will do
    l = norm(l); const u = cross(f, l); return cols(f, l, u);
  };
  const angleBetween = (a, b) => Math.acos(clip(dot(norm(a), norm(b)), -1, 1));
  function rotationToAxis(R) {
    const th = Math.acos(clip(0.5 * (R[0][0] + R[1][1] + R[2][2] - 1), -1, 1));
    const sc = Math.abs(th) < 1e-5 ? 0.5 + th * th / 12 : 0.5 * th / Math.sin(th);
    return [(R[2][1] - R[1][2]) * sc, (R[0][2] - R[2][0]) * sc, (R[1][0] - R[0][1]) * sc];
  }
  /** A car's orientation matrix from RLPhys's forward / right / up. */
  const carMat = (c) => cols(c.f, c.r, c.u);

  // ---------- Reorient (air turn) ----------
  const SCALE = 10.5, TQ = [-400 / SCALE, -130 / SCALE, 95 / SCALE], DMP = [-50 / SCALE, -30 / SCALE, -20 / SCALE];
  function Z(q) {
    const n = len(q);
    if (n < 0.2) return [
      [1 - (q[1] * q[1] + q[2] * q[2]) / 12, q[0] * q[1] / 12 + q[2] / 2, q[0] * q[2] / 12 - q[1] / 2],
      [q[1] * q[0] / 12 - q[2] / 2, 1 - (q[0] * q[0] + q[2] * q[2]) / 12, q[1] * q[2] / 12 + q[0] / 2],
      [q[2] * q[0] / 12 + q[1] / 2, q[2] * q[1] / 12 - q[0] / 2, 1 - (q[0] * q[0] + q[1] * q[1]) / 12]];
    const qq = n * n, c = 0.5 * n * Math.cos(0.5 * n) / Math.sin(0.5 * n);
    return [
      [(q[0] * q[0] + c * (q[1] * q[1] + q[2] * q[2])) / qq, (1 - c) * q[0] * q[1] / qq + q[2] / 2, (1 - c) * q[0] * q[2] / qq - q[1] / 2],
      [(1 - c) * q[1] * q[0] / qq - q[2] / 2, (q[1] * q[1] + c * (q[0] * q[0] + q[2] * q[2])) / qq, (1 - c) * q[1] * q[2] / qq + q[0] / 2],
      [(1 - c) * q[2] * q[0] / qq + q[1] / 2, (1 - c) * q[2] * q[1] / qq - q[0] / 2, (q[2] * q[2] + c * (q[0] * q[0] + q[1] * q[1])) / qq]];
  }
  function Gf(q, dq) {
    const T = TQ, D = DMP;
    const gr = -sgn(dq[0]) * (Math.abs(dq[0]) / D[0] + (T[0] / (D[0] * D[0])) * Math.log(T[0] / (T[0] + D[0] * Math.abs(dq[0]))));
    const gp = -sgn(dq[1]) * dq[1] * dq[1] / (2 * T[1]), gy = sgn(dq[2]) * dq[2] * dq[2] / (2 * T[2]);
    return [gr, gp, gy];
  }
  function solvePwl(y, v) {
    const mn = Math.min(v[0], v[1], v[2]), mx = Math.max(v[0], v[1], v[2]), cy = clip(y, mn, mx);
    if (Math.min(v[0], v[1]) <= cy && cy <= Math.max(v[0], v[1])) return Math.abs(v[1] - v[0]) > 1e-4 ? (cy - v[1]) / (v[1] - v[0]) : -0.5;
    return Math.abs(v[2] - v[1]) > 1e-4 ? (cy - v[1]) / (v[2] - v[1]) : 0.5;
  }
  /** One step of the air turn toward `target` (an orientation matrix); returns {roll, pitch, yaw, done}. */
  function reorient(c, target, state, dt) {
    const st = state || {};
    if (!st.alpha || st.alpha.some((x) => !Number.isFinite(x))) st.alpha = [0, 0, 0];
    let M = carMat(c), TT = T3(target);
    // a half turn is unstable for the axis maths: go through a quarter-turn waypoint (nose over the roof)
    const tf = [target[0][0], target[1][0], target[2][0]];
    if (dot(tf, c.f) < -0.85) { const wp = cols(c.u, c.r, mul(c.f, -1)); TT = T3(wp); } // a clean quarter pitch first
    const omega = Mv(TT, c.w), theta = MM(TT, M), omegaLocal = vM(omega, theta), phi = rotationToAxis(theta);
    if (len(phi) < 0.1 && len(omega) < 0.15) return { roll: 0, pitch: 0, yaw: 0, done: true };
    const Z0 = Z(phi), h = Math.max(0.03, 4 * dt);
    const f = (aLocal) => {
      const aw = Mv(theta, aLocal), op = add(omega, mul(aw, h));
      const pp = add(phi, mul(Mv(Z0, add(omega, mul(aw, 0.5 * h))), h)), dp = Mv(Z0, op), g = Gf(pp, dp);
      return [-pp[0] - g[0], -pp[1] - g[1], -pp[2] - g[2]];
    };
    let a = st.alpha;
    for (let it = 0; it < 5; it++) {
      const f0 = f(a), J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], eps = 0.001;
      for (let j = 0; j < 3; j++) { const ae = a.slice(); ae[j] += eps; const fj = f(ae); for (let i = 0; i < 3; i++) J[i][j] = (f0[i] - fj[i]) / eps + (i === j ? 1e-5 : 0); }
      const da = Mv(inv(J), f0); a = add(a, da);
      if (len(da) < 1) break;
    }
    st.alpha = a;
    const w = omegaLocal;
    const roll = solvePwl(a[0], [-TQ[0] + DMP[0] * w[0], DMP[0] * w[0], TQ[0] + DMP[0] * w[0]]);
    const pitch = solvePwl(a[1], [-TQ[1], DMP[1] * w[1], TQ[1]]);
    const yaw = solvePwl(a[2], [-TQ[2], DMP[2] * w[2], TQ[2]]);
    const ok = (x) => (Number.isFinite(x) ? clip(x, -1, 1) : 0);
    return { roll: ok(roll), pitch: ok(pitch), yaw: ok(yaw), done: false };
  }

  // ---------- Aerial ----------
  const JUMP_SPEED = 291.667, JUMP_ACCEL = 1458.333, JUMP_MAX = 0.2, BOOST_ACCEL = 1060, THROTTLE_ACCEL = 66.66667, G = [0, 0, -650];
  /**
   * One step of an aerial to `target` (a point) arriving `T` seconds from now. `A` keeps the state between steps
   * ({jumping, timer, doubleJump, ro}). Returns controller inputs.
   */
  function aerialStep(c, A, target, T, dt, up) {
    const out = { throttle: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, handbrake: false };
    let xf = add(add(c.p, mul(c.v, T)), mul(G, 0.5 * T * T));
    if (A.jumping) {
      const tau = JUMP_MAX - A.timer;
      if (A.timer === 0) xf = add(xf, mul(c.u, JUMP_SPEED * T));
      xf = add(xf, mul(c.u, JUMP_ACCEL * tau * (T - 0.5 * tau)));
      if (A.doubleJump) xf = add(xf, mul(c.u, JUMP_SPEED * (T - tau)));
      // the take-off: jump held for 0.2 s, released, second jump at 0.25 s
      A.timer += dt;
      out.jump = A.timer <= 0.2 || (A.doubleJump && A.timer >= 0.25 && A.timer < 0.3);
      if ((A.doubleJump && A.timer >= 0.3) || (!A.doubleJump && A.timer > 0.2)) A.jumping = false;
    }
    const dx = sub(target, xf), dir = norm(dx);
    const tgtM = len(dx) > 50 ? lookAt(dx, up || [0, 0, 1]) : lookAt(sub(target, c.p), up || [0, 0, 1]);
    const r = reorient(c, tgtM, A.ro || (A.ro = {}), dt);
    if (out.jump && A.timer > 0.2) { out.roll = 0; out.pitch = 0; out.yaw = 0; } else { out.roll = r.roll; out.pitch = r.pitch; out.yaw = r.yaw; }
    if (angleBetween(c.f, dir) < 0.3) {
      const dv = dot(dx, c.f) / Math.max(T, 0.016);
      if (dv > 2 * BOOST_ACCEL * dt) { out.boost = true; out.throttle = 0; }
      else out.throttle = clip(dv / (2 * THROTTLE_ACCEL * dt), -1, 1);
    }
    return out;
  }
  /** Can this car get to `target` in `T` seconds by flying (RLUtilities' viability estimate, turn time approximated)? */
  const CFG = { turnK: 1, maxRatio: 0.9, wallTurnK: 0.4, wallMaxRatio: 0.97 };
  function aerialViable(c, target, T, boostAvail) {
    let xf = add(add(c.p, mul(c.v, T)), mul(G, 0.5 * T * T)), vf = add(c.v, mul(G, T));
    if (c.onGround) {
      vf = add(vf, mul(c.u, 2 * JUMP_SPEED + JUMP_ACCEL * JUMP_MAX));
      xf = add(xf, mul(c.u, JUMP_SPEED * (2 * T - JUMP_MAX) + JUMP_ACCEL * (T * JUMP_MAX - 0.5 * JUMP_MAX * JUMP_MAX)));
    }
    const dx = sub(target, xf), f = norm(dx), phi = angleBetween(f, c.f);
    const onWall = c.onGround && c.u[2] < 0.7, turnT = (0.25 + phi * 0.32) * (onWall ? CFG.wallTurnK : CFG.turnK); // ~ time for an air turn of phi radians (RLUtilities simulates this)
    const tau1 = turnT * clip(1 - 0.3 / Math.max(phi, 1e-3), 0, 1);
    if (T - tau1 <= 0.05) return null;
    const req = 2 * len(dx) / ((T - tau1) * (T - tau1)), ratio = req / BOOST_ACCEL;
    const tau2 = T - (T - tau1) * Math.sqrt(1 - clip(ratio, 0, 1));
    const vEst = add(vf, mul(f, BOOST_ACCEL * (tau2 - tau1))), boostEst = (tau2 - tau1) * 33.3;
    if (len(vEst) < 0.9 * 2300 && boostEst < 0.95 * boostAvail && Math.abs(ratio) < (onWall ? CFG.wallMaxRatio : CFG.maxRatio)) return { boost: boostEst, ratio, vz: vEst[2], vEst };
    return null;
  }

  global.RLU = { reorient, aerialStep, aerialViable, lookAt, carMat, CFG };
})(typeof window !== 'undefined' ? window : globalThis);
