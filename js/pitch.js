/* RL Esports Simulator — top-down 2D match renderer.
 *
 * Geometry, speeds and handling use Rocket League's own numbers (unreal units, uu):
 *   field 10240 x 8192 with cut corners, goals 1786 wide / 642 high / 880 deep, ceiling 2044,
 *   ball radius 93, gravity 650 uu/s², car top speed 1410 (2300 supersonic on boost),
 *   boost 33.3/s, big pads 100 (10 s respawn), small pads 12 (4 s respawn), RLCS kickoff spawns.
 * Team A (blue) defends -x, Team B (orange) defends +x.
 *
 * The match engine has already decided every goal, shot, save and demo. This file stages them:
 * a "director" builds each one up (carry, pass/centre, shot) so it lands at its exact game time,
 * while the rest of the time the cars play free-form: first man challenges, second man supports,
 * third man sits back, players rotate out after a touch and collect boost.
 */
(function (global) {
  'use strict';
  const L = 5120, W = 4096, GW = 893, GH = 642, GD = 880, C = 1152, BR = 93, CEIL = 2044, G = 650;
  const K = L + W - C; // corner cut line |x| + |y| = K
  /** Contact as it is drawn: the gap (uu) between the ball and the car's box, both at their on-screen sizes (the Octane
      hitbox 118 x 84 x 36 at 1.4x, its centre 14 uu ahead of the car's origin; the ball's 93 uu radius at 1.15x). The car is
      turned by its heading and nose pitch, and rolled onto the wall when it rides one. <= 0 means they touch. */
  const CV = 1.4, BV = 1.15, HX = 59 * CV, HY = 42 * CV, HZ = 18 * CV, OFFX = 13.9 * CV, RB = 93 * BV;
  /* The Soccar cross-section at every wall: flat floor, a quarter pipe of radius RAMP (256 uu in RL), then the flat wall.
     A car on a surface is placed by its arc length p along that profile (p < 0 out on the floor, 0 the foot of the ramp,
     RAMP*pi/2 the top of the ramp, beyond it up the wall). */
  const RAMP = 256, QP = RAMP * Math.PI / 2;
  function arcOfHeight(hh) { hh = Math.max(0, hh); return hh <= RAMP ? hh * (QP / RAMP) : QP + hh - RAMP; } // a wall car's height, read as distance travelled up the curve (even pace, no kink)
  function profileAt(p) {
    if (p <= 0) return { d: RAMP - p, h: 0, s: 0, c: 1 };
    if (p < QP) { const a = p / RAMP, s = Math.sin(a), c = Math.cos(a); return { d: RAMP - RAMP * s, h: RAMP - RAMP * c, s, c }; }
    return { d: 0, h: RAMP + p - QP, s: 1, c: 0 };
  }
  /** Where a car sits on the arena surface and which way its roof points: {x, y, z} of the hitbox centre at a drawn size
      `scale` and the surface normal {nx, ny, nz}. Side-wall rides follow the curved ramp continuously from the floor to
      the wall (no hinge); a car on the ground near any wall (side, back or corner) rides up the foot of its ramp. Airborne
      cars return null (their pose is their own). */
  function surfaceOf(k, scale) {
    const sc = scale || 1, ride = 17 * sc;
    if (k.wall) {
      const wy = Math.sign(k.y) || 1, d = W - Math.abs(k.y);
      const q = profileAt((RAMP - d) + arcOfHeight(k.z - 17));
      return { x: k.x, y: wy * (W - q.d - q.s * ride), z: q.h + q.c * ride, nx: 0, ny: -wy * q.s, nz: q.c, a: Math.asin(q.s) };
    }
    // the nearest wall plane (inward normal) whose ramp the car is over
    let best = null;
    const ax = Math.abs(k.x), ay = Math.abs(k.y), sx = Math.sign(k.x) || 1, sy = Math.sign(k.y) || 1;
    const cand = [[0, -sy, W - ay], [-sx * Math.SQRT1_2, -sy * Math.SQRT1_2, (K - ax - ay) * Math.SQRT1_2]];
    cand.push([-sx, 0, L - ax + Math.max(0, GW + RAMP - ay)]); // the back wall beside the goal: its ramp runs out at the posts (none across the mouth)
    for (const [nx, ny, d] of cand) if (d < RAMP && (!best || d < best[2])) best = [nx, ny, d];
    if (!best) return null;
    const q = profileAt(RAMP - best[2]);
    const dd = best[2] - q.d; // move the contact point from the car's footprint onto the curve
    const g = { x: k.x - best[0] * (dd + q.s * ride), y: k.y - best[1] * (dd + q.s * ride), z: q.h + q.c * ride, nx: best[0] * q.s, ny: best[1] * q.s, nz: q.c, a: Math.asin(q.s) };
    const zr = k.z + 17 * (sc - 1);
    if (zr <= g.z + 1 && !k.flip && !k.air) return g;
    // just off the ramp (a jump from it, a landing on it): eased between the ramp pose and the free pose, never a pop
    const t = clamp((zr - g.z) / 90, 0, 1);
    if (t >= 1) return null;
    const u = 1 - t, nz = g.nz * u + t, nx = g.nx * u, ny = g.ny * u, nl = Math.hypot(nx, ny, nz);
    return { x: g.x * u + k.x * t, y: g.y * u + k.y * t, z: Math.max(zr, g.z), nx: nx / nl, ny: ny / nl, nz: nz / nl, a: Math.acos(clamp(nz / nl, -1, 1)) };
  }
  /** A car joining the side wall from where it is drawn now (pt, at size CV): set its wall height (and if need be its
      distance from the wall) so the wall pose starts at the nearest point of the curve. Returns how far that point is. */
  function joinWall(k, pt) {
    const wy = Math.sign(k.y) || 1, rideV = 17 * CV, Rc = RAMP; // centre path: the profile offset inward by the ride height
    const e = W - Math.abs(pt.y), hz = pt.z;
    const a = Math.atan2(Math.max(0, Rc - e), Math.max(0, Rc - hz));
    let pS = e >= Rc && hz <= Rc ? Rc - e : hz >= Rc && e <= Rc ? QP + hz - Rc : Rc * Math.min(Math.PI / 2, a);
    const d = W - Math.abs(k.y), rest = pS - (RAMP - d);
    if (rest < 0) { k.y = wy * (W - (RAMP - pS)); k.z = 17; } else k.z = 17 + (rest <= QP ? rest * RAMP / QP : RAMP + rest - QP);
    const sp = surfaceOf(k, CV); return Math.hypot(sp.x - pt.x, sp.y - pt.y, sp.z - pt.z) - 0 * rideV;
  }
  /** Put a car onto the side wall if it is drawn right at the curve (else it stays where it is). */
  function tryWall(k) {
    if (k.wall) return true;
    const pt = surfaceOf(k, CV) || { x: k.x, y: k.y, z: k.z + 17 * (CV - 1) }, q = Object.assign({}, k, { wall: true });
    if (joinWall(q, pt) > 30) return false;
    k.y = q.y; k.z = q.z; k.wall = true; k.air = false; k.vz = 0; k._joined = true; return true;
  }
  /** How far a car has turned onto the side wall (0 floor .. 1 on the wall). */
  function wallBlendOf(k) { const sp = k.wall ? surfaceOf(k, 1) : null; return sp ? sp.a / (Math.PI / 2) : 0; }
  /* The car's attitude exactly as the 3D view draws it (pitch3d applyState, without its easing): surface tilt, heading,
     nose pitch / air roll, and the dodge rotations. Returns the hitbox centre (at drawn size) and forward / left / up. */
  const m3mul = (A, B) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));
  const RX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
  const RY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
  const RZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
  const RAX = (x, y, z, a) => { const c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]]; };
  /* How far a dodge has turned the car (rad) t seconds in: replays (1,878 dodges) - it spins at the 5.5 rad/s cap for
     ~0.67 s, then the spin dies away (median |w| per 1/30 s below); a full flip is ~1.3 s, finished on landing. */
  const DODGE_W = [1.18, 1.48, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.32, 4.76, 4.35, 3.92, 3.55, 3.26, 2.97, 2.72, 2.52, 2.42, 2.38, 2.37, 2.3, 2.16, 1.93, 1.72, 1.7, 1.73];
  const DODGE_A = DODGE_W.reduce((a, w) => (a.push(a[a.length - 1] + w / 30), a), [0]).map((x) => x - DODGE_W[0] / 30 - DODGE_W[1] / 30 * 0.5);
  function dodgeAngle(t) {
    const f = t * 30 + 1.5; // the replays' first two frames are the jump before the flip
    if (f >= DODGE_A.length - 1) return Math.min(2 * Math.PI, DODGE_A[DODGE_A.length - 1] + 1.7 * (f - DODGE_A.length + 1) / 30);
    const i = Math.floor(f), u = f - i; return Math.max(0, DODGE_A[i] + (DODGE_A[i + 1] - DODGE_A[i]) * u);
  }
  function flipAngles(k) { // (yaw add, pitch, roll, axis rotation) of a dodge in progress, as drawn
    const fl = k.flip; if (!fl) return null;
    const fp = clamp(fl.t / fl.dur, 0, 1), q = dodgeAngle(fl.t) / (2 * Math.PI);
    const o = { yaw: k.hd, p: 0, r: 0, ax: null };
    if (fl.kind === 'front') o.p = -2 * Math.PI * q; else if (fl.kind === 'back') o.p = 2 * Math.PI * q; else if (fl.kind === 'side') o.r = 2 * Math.PI * q * fl.side;
    else if (fl.kind === 'diag' || fl.kind === 'speed') { const l = Math.hypot(0.75, 1); o.ax = [fl.side * 0.75 / l, 0, 1 / l, -2 * Math.PI * q * (fl.kind === 'speed' ? 0.85 : 1)]; }
    else if (fl.kind === 'wave') o.p = -0.35 * Math.sin(Math.PI * fp); else if (fl.kind === 'spin') { o.yaw += 4 * Math.PI * fp; o.r = 2 * Math.PI * fp; }
    else if (fl.kind === 'r180') { const a = fp < 0.45 ? fp / 0.45 : fp > 0.7 ? 1 - (fp - 0.7) / 0.3 : 1; o.yaw += Math.PI * a; o.r = fp > 0.4 && fp < 0.75 ? 2 * Math.PI * (fp - 0.4) / 0.35 : 0; }
    else if (fl.kind === 'half') { const a = Math.min(1, fp / 0.65); o.yaw = fl.hd0 + Math.PI * a; o.p = Math.PI * Math.sin(Math.PI * Math.min(1, fp / 0.5)) * 0.55; }
    return o;
  }
  function carFrame(k) {
    let yaw = k.hd, p = 0, r = 0, ax = null;
    const fa = flipAngles(k);
    // the attitude the car holds in the air (nose, air roll); a dodge rotates from there (it never snaps level first)
    if (k.z > 22 && !k.wall) { r = k.roll || 0; if (k.tornado) yaw += k.spin || 0; p = k.nose != null ? k.nose : clamp(Math.atan2(k.vz || 0, Math.max(300, k.v)), -0.9, 1.1) * (k.boosting ? 1 : 0.6); }
    if (fa) { yaw = fa.yaw + (yaw - k.hd); p += fa.p; r += fa.r; ax = fa.ax; }
    const sp = surfaceOf(k, CV);
    // three.js axes (x, y up, z = sim y): M = surface * yaw * tilt('XZY': Rx(roll) Rz(pitch)) * dodge axis
    let M = m3mul(RY(-yaw), m3mul(RX(r), RZ(p)));
    if (ax) M = m3mul(M, RAX(ax[0], ax[1], ax[2], ax[3]));
    if (sp && sp.a > 0.002) { // minimal rotation from up (0,1,0) to the normal (nx, nz, ny)
      const nx = sp.nx, ny = sp.nz, nz = sp.ny, kx = nz, kz = -nx, kl = Math.hypot(kx, kz), ang = Math.acos(clamp(ny, -1, 1));
      if (kl > 1e-6) M = m3mul(RAX(kx / kl, 0, kz / kl, ang), M);
    }
    const col = (j) => [M[0][j], M[2][j], M[1][j]]; // back to sim axes
    const f = col(0), u = col(1), l = col(2);
    const P = sp ? [sp.x, sp.y, sp.z] : [k.x, k.y, k.z + 17 * (CV - 1)];
    return { c: [P[0] + f[0] * OFFX, P[1] + f[1] * OFFX, P[2] + f[2] * OFFX], f, u, l };
  }
  function contactGap(k, b) {
    const bz0 = b.z + 93 * (BV - 1) * clamp(1 - (b.z - 93) / 400, 0, 1), F = carFrame(k);
    const rx0 = b.x - F.c[0], ry0 = b.y - F.c[1], rz0 = bz0 - F.c[2];
    const fx = rx0 * F.f[0] + ry0 * F.f[1] + rz0 * F.f[2], sx = rx0 * F.l[0] + ry0 * F.l[1] + rz0 * F.l[2], ux = rx0 * F.u[0] + ry0 * F.u[1] + rz0 * F.u[2];
    const dx = Math.max(0, Math.abs(fx) - HX), dy = Math.max(0, Math.abs(sx) - HY), dz = Math.max(0, Math.abs(ux) - HZ);
    const out = Math.hypot(dx, dy, dz);
    return out > 0 ? out - RB : -RB;
  }
  /** The contact normal as drawn: from the nearest point of the car's box to the ball's centre (world axes). */
  function contactNormal(k, b) {
    const F = carFrame(k), bz0 = b.z + 93 * (BV - 1) * clamp(1 - (b.z - 93) / 400, 0, 1);
    const r = [b.x - F.c[0], b.y - F.c[1], bz0 - F.c[2]];
    const lf = r[0] * F.f[0] + r[1] * F.f[1] + r[2] * F.f[2], ls = r[0] * F.l[0] + r[1] * F.l[1] + r[2] * F.l[2], lu = r[0] * F.u[0] + r[1] * F.u[1] + r[2] * F.u[2];
    let a = lf - clamp(lf, -HX, HX), c = ls - clamp(ls, -HY, HY), d = lu - clamp(lu, -HZ, HZ);
    if (Math.hypot(a, c, d) < 1e-3) { // centre inside the box: out through the nearest face
      const ex = [HX - Math.abs(lf), HY - Math.abs(ls), HZ - Math.abs(lu)], i = ex.indexOf(Math.min(...ex));
      a = i === 0 ? sgn(lf) || 1 : 0; c = i === 1 ? sgn(ls) || 1 : 0; d = i === 2 ? sgn(lu) || 1 : 0;
    }
    const n = [a * F.f[0] + c * F.l[0] + d * F.u[0], a * F.f[1] + c * F.l[1] + d * F.u[1], a * F.f[2] + c * F.l[2] + d * F.u[2]], nl = Math.hypot(...n) || 1;
    return [n[0] / nl, n[1] / nl, n[2] / nl];
  }
  /** Rocket League's car-ball hit (RocketSim, MIT: github.com/ZealanL/RocketSim). (1) The collision: car 180 vs ball 30,
      restitution 0, friction 2.0 - the ball takes on the car's velocity at the contact along the contact normal (drawn
      box), and friction drags it along. (2) Psyonix's extra impulse on a new touch: along the line from the car's
      centre to the ball, its height scaled by 0.35 and 35% of its forward part removed, sized by the closing speed
      (x0.65 up to 500 uu/s, 0.55 at 2300, 0.30 at 4600). */
  const HIT_CURVE = [[0, 0.65], [500, 0.65], [2300, 0.55], [4600, 0.30]];
  function hitScale(v) { for (let i = 1; i < HIT_CURVE.length; i++) if (v <= HIT_CURVE[i][0]) { const [a, fa] = HIT_CURVE[i - 1], [c, fc] = HIT_CURVE[i]; return fa + (fc - fa) * (v - a) / (c - a); } return 0.30; }
  function carVel(k) {
    return [(k.avx != null ? k.avx : Math.cos(k.md != null ? k.md : k.hd) * k.v), (k.avy != null ? k.avy : Math.sin(k.md != null ? k.md : k.hd) * k.v), k.z > 20 ? k.vz || 0 : 0];
  }
  function rlHit(k, b, v0, extra) {
    const n = contactNormal(k, b), F = carFrame(k), cv = carVel(k);
    // the contact point moves with the car's spin too (a dodge swings the nose through the ball at up to 5.5 rad/s)
    let sw = [0, 0, 0];
    if (k.flip && (k.flip.kind === 'front' || k.flip.kind === 'diag' || k.flip.kind === 'back') && k.flip.t < 1.3) { const w = DODGE_W[clamp(Math.floor(k.flip.t * 30 + 1.5), 0, DODGE_W.length - 1)], m = (k.flip.kind === 'back' ? 1 : -1) * w * HX; sw = [F.u[0] * m, F.u[1] * m, F.u[2] * m]; } // the nose comes down (front) or up (back) at w * its lever
    const rv = [v0[0] - cv[0] - sw[0], v0[1] - cv[1] - sw[1], v0[2] - cv[2] - sw[2]], vn = rv[0] * n[0] + rv[1] * n[1] + rv[2] * n[2];
    const MR = 180 / 210;
    let vx = v0[0], vy = v0[1], vz = v0[2];
    if (vn < 0) {
      const jn = -vn * MR; vx += n[0] * jn; vy += n[1] * jn; vz += n[2] * jn;
      const tx = rv[0] - vn * n[0], ty = rv[1] - vn * n[1], tz = rv[2] - vn * n[2], tl = Math.hypot(tx, ty, tz);
      if (tl > 1) { const jt = Math.min(tl * MR, 2.0 * jn); vx -= tx / tl * jt; vy -= ty / tl * jt; vz -= tz / tl * jt; }
    }
    if (extra) {
      const rel = [v0[0] - cv[0], v0[1] - cv[1], v0[2] - cv[2]], rs = Math.min(Math.hypot(...rel), 4600);
      const o = [F.c[0] - F.f[0] * OFFX, F.c[1] - F.f[1] * OFFX, F.c[2] - F.f[2] * OFFX]; // the car's origin (its centre of mass)
      let hx = b.x - o[0], hy = b.y - o[1], hz = (b.z - o[2]) * 0.35; let hl = Math.hypot(hx, hy, hz) || 1; hx /= hl; hy /= hl; hz /= hl;
      const fd = (hx * F.f[0] + hy * F.f[1] + hz * F.f[2]) * (1 - 0.65); hx -= F.f[0] * fd; hy -= F.f[1] * fd; hz -= F.f[2] * fd; hl = Math.hypot(hx, hy, hz) || 1;
      const add = rs * hitScale(rs); vx += hx / hl * add; vy += hy / hl * add; vz += hz / hl * add;
    }
    if (b.z < BR + 20 && vz < 0) vz = -vz * 0.6; // against the floor
    const sp = Math.hypot(vx, vy, vz); if (sp > 6000) { vx *= 6000 / sp; vy *= 6000 / sp; vz *= 6000 / sp; }
    b.vx = vx; b.vy = vy; b.vz = vz;
  }
  function contactGapOld(k, b) {
    const bz = b.z + 93 * (BV - 1) * clamp(1 - (b.z - 93) / 400, 0, 1);
    const sp = surfaceOf(k, CV); // on a ramp or wall: the car's box sits on the curve, roof along the surface normal
    const cx = sp ? sp.x : k.x, cy = sp ? sp.y : k.y, cz = sp ? sp.z : k.z + 17 * (CV - 1);
    const rx = b.x - cx, ry = b.y - cy, rz = bz - cz;
    const ch = Math.cos(k.hd), sh = Math.sin(k.hd);
    let fx, sx, ux; // car frame: forward, side, up
    if (sp && sp.a > 0.01) {
      // the heading turned onto the surface by the minimal rotation from straight up to the normal (as the 3D view does)
      const nx = sp.nx, ny = sp.ny, nz = sp.nz, h0 = 1 / (1 + nz); // Rodrigues for up -> n
      const rot = (vx, vy, vz) => { const kx = -ny, ky = nx, dot = 0; const cr = [ky * vz, -kx * vz, kx * vy - ky * vx]; const kd = kx * vx + ky * vy; return [vx * nz + cr[0] + kx * kd * h0, vy * nz + cr[1] + ky * kd * h0, vz * nz + cr[2] + dot]; };
      const F = rot(ch, sh, 0), S = rot(-sh, ch, 0);
      fx = rx * F[0] + ry * F[1] + rz * F[2]; sx = rx * S[0] + ry * S[1] + rz * S[2]; ux = rx * nx + ry * ny + rz * nz;
    } else {
      fx = rx * ch + ry * sh; sx = -rx * sh + ry * ch; ux = rz;
      if (k.nose != null && k.z > 30) { const cp = Math.cos(k.nose), sn = Math.sin(k.nose); const f2 = fx * cp + ux * sn, u2 = -fx * sn + ux * cp; fx = f2; ux = u2; }
    }
    fx -= OFFX;
    const dx = Math.max(0, Math.abs(fx) - HX), dy = Math.max(0, Math.abs(sx) - HY), dz = Math.max(0, Math.abs(ux) - HZ);
    const out = Math.hypot(dx, dy, dz);
    return out > 0 ? out - RB : -RB; // inside the box: deep overlap
  }
  /** Goal styles: how the shot is staged (kind / variant / flags) and its on-screen name. */
  const STYLES = {
    power: { kind: 'power', label: 'Power shot' }, halfvolley: { kind: 'power', label: 'Half-volley' },
    bounce: { kind: 'power', hood: true, flick: null, label: 'Bounce dribble' }, flick: { kind: 'power', hood: true, flick: null, label: 'Flick' },
    musty: { kind: 'power', hood: true, flick: 'musty', label: 'Musty flick' }, r180: { kind: 'power', hood: true, flick: 'r180', label: '180 flick' },
    breezi: { kind: 'power', hood: true, flick: 'breezi', label: 'Breezi flick' },
    wallshot: { kind: 'power', variant: 'wallshot', label: 'Wall shot' }, longrange: { kind: 'power', variant: 'longrange', label: 'Long-range rocket' },
    aerial: { kind: 'power', variant: 'aerial', label: 'Aerial shot' }, airroll: { kind: 'power', variant: 'airroll', label: 'Air roll shot' },
    doublejump: { kind: 'power', variant: 'doublejump', label: 'Double-jump touch' }, speedflip: { kind: 'power', variant: 'speedflip', label: 'Speed-flip shot' },
    chip: { kind: 'chip', label: 'Chip' }, pinch: { kind: 'pinch', label: 'Pinch' }, cornerpinch: { kind: 'pinch', variant: 'cornerpinch', label: 'Corner pinch' },
    kuxir: { kind: 'pinch', kuxir: true, label: 'Kuxir pinch' }, doubletap: { kind: 'doubletap', label: 'Double tap' }, backboard: { kind: 'redirect', pass: true, label: 'Backboard pass' },
    redirect: { kind: 'redirect', pass: true, label: 'Redirect' }, aerialredirect: { kind: 'redirect', pass: true, label: 'Aerial redirect' },
    onetimer: { kind: 'pass', pass: true, label: 'One-timer' }, teampinch: { kind: 'teampinch', pass: true, label: 'Team pinch' },
    airdribble: { kind: 'airdribble', label: 'Air dribble' }, flipreset: { kind: 'airdribble', reset: true, label: 'Flip reset' }, doublereset: { kind: 'airdribble', reset: true, label: 'Double flip reset' }, mustyreset: { kind: 'airdribble', reset: true, label: 'Musty flip reset' }, wallair: { kind: 'airdribble', label: 'Wall air dribble' }, groundpinch: { kind: 'pinch', label: 'Ground pinch' },
    helireset: { kind: 'airdribble', reset: true, label: 'Heli reset' }, triplereset: { kind: 'airdribble', reset: true, label: 'Triple flip reset' }, tornado: { kind: 'airdribble', label: 'Tornado air dribble' }, lateflick: { kind: 'power', hood: true, flick: null, label: 'Late flick' },
    ceiling: { kind: 'airdribble', ceiling: true, label: 'Ceiling shot' }, kickoff: { kind: 'power', label: 'Kickoff goal' },
  };
  function styleOf(c, b, P) {
    if (c.flick && c.onHood) return c.flick;
    if (c.mate) return 'teampinch';
    if (c.kuxir) return 'kuxir';
    if (c.ceil) return 'ceiling';
    if (c.kind === 'airdribble') return c.didReset ? 'flipreset' : 'airdribble';
    if (c.variant) return c.variant;
    if (c.kind === 'pinch') return 'pinch';
    if (c.kind === 'doubletap') return 'doubletap';
    if (c.kind === 'chip') return 'chip';
    if (c.kind === 'redirect' && c.passed) return c.spotZ > 250 ? 'aerialredirect' : 'redirect';
    if (c.kind === 'pass' && c.passed) return 'onetimer';
    if ((c.kind === 'redirect' || c.kind === 'pass') && b.z > 300) return b.z > 600 ? 'aerial' : 'doublejump'; // the pass never came: named by how it was actually hit
    if (P && P.kickT < 6 && c.e && c.e.type === 'goal') return 'kickoff';
    if (c.hood) return c.onHood ? 'flick' : 'bounce';
    return c.spotZ > 200 ? 'halfvolley' : 'power';
  }
  const TOUCH = 195; // contact distance: ball radius + half a car, as drawn (cars and ball are shown a little larger than life)
  const VW = 1100, VH = 820;
  const S = Math.min((VW - 40) / (2 * (L + GD)), (VH - 96) / (2 * W));
  // Team colours: Azure Blue / Vermilion Orange by default; inside a themed event (a host city) the two teams wear
  // the host's own colours instead. Set whenever a pitch gets its theme (see the theme setter below).
  const DEF_A = '#1f8bff', DEF_B = '#f2542d';
  let BLUE = DEF_A, ORANGE = DEF_B;
  const rgbOf = (h) => { const m = String(h || '').trim().match(/^#?([0-9a-f]{6})$/i); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const hexOf = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const lumOf = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  const mixW = (c, k) => c.map((v) => v + (255 - v) * k);
  const dist = (p, q) => Math.sqrt((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
  /** Two car colours from a host city's palette {a, b, c}: clearly different and bright enough to see on the pitch. */
  function teamColors(th) {
    const a0 = th && rgbOf(th.a); if (!a0) return [DEF_A, DEF_B];
    const lift = (c) => (lumOf(c) < 0.16 ? mixW(c, 0.45) : lumOf(c) < 0.26 ? mixW(c, 0.22) : c);
    const sat = (c) => { const mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; };
    const pool = [th.a, th.c, th.b].map(rgbOf).filter(Boolean).map(lift);
    // the host's main colour leads, unless it is grey or near-white and the palette has a real colour
    let A = pool[0];
    if (sat(A) < 0.18) A = pool.find((c) => sat(c) >= 0.35) || A;
    const rest = pool.filter((c) => c !== A).concat([mixW(A, 0.75), [255 - A[0], 255 - A[1], 255 - A[2]]]);
    const B = rest.find((c) => dist(c, A) > 120 && (sat(c) >= 0.3 || lumOf(c) > 0.8)) || rest.find((c) => dist(c, A) > 120) || [255 - A[0], 255 - A[1], 255 - A[2]];
    return [hexOf(A), hexOf(B)];
  }
  function applyTeamColors(th) { [BLUE, ORANGE] = teamColors(th); global.RLTeamColors = { A: BLUE, B: ORANGE }; }
  // RLCS kickoff spawns for blue (orange mirrors): diagonals, off-centres, back centre
  const SPAWNS = [[-2560, -2048], [-2560, 2048], [-3840, -256], [-3840, 256], [-4608, 0]];
  const SMALL_PADS = [[0, -4240], [-1792, -4184], [1792, -4184], [-940, -3308], [940, -3308], [0, -2816], [-3584, -2484], [3584, -2484], [-1788, -2300], [1788, -2300], [-2048, -1036], [0, -1024], [2048, -1036], [-1024, 0], [1024, 0], [-2048, 1036], [0, 1024], [2048, 1036], [-1788, 2300], [1788, 2300], [-3584, 2484], [3584, 2484], [0, 2816], [-940, 3310], [940, 3308], [-1792, 4184], [1792, 4184], [0, 4240]].map(([x, y]) => [y, x]);
  const BIG_PADS = [[0, -3584], [0, 3584], [-4096, -3072], [-4096, 3072], [4096, -3072], [4096, 3072]];
  // turning curvature by speed (RL's steering table): tighter at low speed
  const CURV = [[0, 0.0069], [500, 0.00398], [1000, 0.00235], [1500, 0.001375], [1750, 0.0011], [2300, 0.00088]];

  const rnd = (a, b) => a + Math.random() * (b - a);
  const len = (x, y) => Math.hypot(x, y);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const sgn = (v) => (v < 0 ? -1 : 1);
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const d3 = (b, p) => Math.hypot(p[0] - b.x, p[1] - b.y, (p[2] == null ? b.z : p[2]) - b.z);
  function curvature(v) {
    for (let i = 1; i < CURV.length; i++) if (v <= CURV[i][0]) { const [a, ca] = CURV[i - 1], [b, cb] = CURV[i]; return ca + ((v - a) / (b - a)) * (cb - ca); }
    return CURV[CURV.length - 1][1];
  }
  const throttleAccel = (v) => (v < 1400 ? 1600 - v * (1440 / 1400) : v < 1410 ? 160 : 0);
  /* Rocket League values (RocketSim, MIT, github.com/ZealanL/RocketSim, RLConst.h): jumps, boost, air control */
  const JUMP_IMPULSE = 875 / 3, JUMP_HOLD_ACCEL = 4375 / 3, JUMP_HOLD_TIME = 0.2, BOOST_GROUND = 2975 / 3, BOOST_AIR = 3175 / 3, BOOST_USE = 100 / 3;
  const BALL_DRAG = 0.03, BALL_BOUNCE = 0.6; // RLConst BALL_DRAG / BALL_RESTITUTION (ramp radius RAMP above)
  /** The arena's surfaces around a sphere at (x, y, z) of radius r: floor, ceiling, side and back walls, the 45° corner
      walls, and the curved ramps joining walls to floor and ceiling. Returns the deepest contact {nx, ny, nz, pen} or null.
      The goal mouth counts as solid for free play (an unstaged ball is blocked on the line; goals are staged). */
  function arenaContact(x, y, z, r) {
    let best = null;
    const take = (nx, ny, nz, pen) => { if (pen > 0 && (!best || pen > best.pen)) best = { nx, ny, nz, pen }; };
    take(0, 0, 1, r - z); // floor
    take(0, 0, -1, z - (CEIL - r)); // ceiling
    // the nearest wall plane (inward normal, distance from it)
    const walls = [[0, -1, W - y], [0, 1, W + y], [-1, 0, L - x], [1, 0, L + x], [-Math.SQRT1_2, -Math.SQRT1_2, (K - x - y) * Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2, (K + x - y) * Math.SQRT1_2], [-Math.SQRT1_2, Math.SQRT1_2, (K - x + y) * Math.SQRT1_2], [Math.SQRT1_2, Math.SQRT1_2, (K + x + y) * Math.SQRT1_2]];
    for (const [nx, ny, d] of walls) {
      if (d > RAMP + r) continue;
      if (d < r) take(nx, ny, 0, r - d); // flat wall
      // curved ramps: the ball must stay at least r inside each quarter circle of radius RAMP
      [[RAMP, 1], [CEIL - RAMP, -1]].forEach(([zc, up]) => {
        if (d >= RAMP || (up > 0 ? z >= zc : z <= zc)) return;
        const dx = RAMP - d, dz = z - zc, rho = Math.hypot(dx, dz);
        if (rho > RAMP - r && rho > 1e-6) { const pen = rho - (RAMP - r); take((nx * dx) / rho, (ny * dx) / rho, -dz / rho, pen); }
      });
    }
    return best;
  }
  const AIR_YAW_RATE = 2.2;
  const ROLL_RATE = 5.5; // replays: air rotation runs at the 5.5 rad/s cap // air roll, rad/s (RL caps any spin at 5.5) // air control turns far slower than tyres (torque 400 against damping 50, capped at 5.5 rad/s overall)

  function Pitch(canvas, teamA, teamB) {
    this.attach(canvas);
    this.teams = [teamA, teamB];
    this.cars = [];
    [teamA, teamB].forEach((team, ti) => {
      team.players.slice(0, 3).forEach((p, i) => {
        this.cars.push({ side: ti ? 'B' : 'A', s: ti ? -1 : 1, i, name: p.name, x: 0, y: 0, z: 17, vz: 0, hd: 0, v: 0, boost: 33, boosting: false, dead: 0, cd: 0, rotT: 0, dribbles: 0, air: false });
      });
    });
    this.ball = { x: 0, y: 0, z: BR, vx: 0, vy: 0, vz: 0, trail: [] };
    this.pads = SMALL_PADS.map(([x, y]) => ({ x, y, big: false, t: 0 })).concat(BIG_PADS.map(([x, y]) => ({ x, y, big: true, t: 0 })));
    this.fx = [];
    this.newGame();
  }

  Pitch.prototype.attach = function (canvas) {
    this.cv = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1) || 1;
    canvas.width = VW * dpr; canvas.height = VH * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  Pitch.prototype.newGame = function () {
    this.handled = new Set();
    this.fx = [];
    this.pads.forEach((p) => (p.t = 0));
    this.cars.forEach((c) => (c.boost = 33));
    this.kickoff();
  };

  /** Line both teams up on random mirrored RLCS spawns. */
  Pitch.prototype.kickoff = function () {
    const b = this.ball;
    Object.assign(b, { x: 0, y: 0, z: BR, vx: 0, vy: 0, vz: 0, trail: [] });
    this.hidden = false; this.inGoal = 0; this.pendingGoal = null; this.cur = null; this.flight = null; this.lastTouch = null; this.kicked = false;
    const pick = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, 3).sort((p, q) => p - q);
    // the car on the nearest spawn takes the kickoff ("left goes" on double diagonals)
    this.cars.forEach((c) => {
      const sp = SPAWNS[pick[c.i]];
      const m = c.side === 'A' ? 1 : -1;
      Object.assign(c, { x: sp[0] * m, y: sp[1] * m, z: 17, vz: 0, v: 0, dead: 0, cd: 0, rotT: 0, dribbles: 0, air: false, boost: 33, boosting: false, kick: null, flip: null, flipCd: 0, wall: false, kickFlip: false, hasFlip: false, roll: 0, rollDir: 0 });
      c.hd = Math.atan2(-c.y, -c.x);
    });
    ['A', 'B'].forEach((side) => {
      const team = this.cars.filter((k) => k.side === side).sort((p, q) => len(p.x, p.y) - len(q.x, q.y) || p.y - q.y);
      if (!team.length) return; // (a freestyle run: one car alone)
      team[0].kick = 'go';
      if (team.length === 2) team[1].kick = 'boost';
      else if (team[1]) { team[1].kick = 'cheat'; if (team[2]) team[2].kick = 'boost'; }
    });
    this.kickT = 0;
  };

  /* ================= simulation ================= */
  Pitch.prototype.update = function (t, dt, game, frozen) {
    this.game = game; this.lastT = t;
    if (dt <= 0) return;
    const n = Math.min(240, Math.ceil(dt / (1 / 90)));
    const h = dt / n;
    for (let k = 0; k < n; k++) {
      let tt = t - dt + h * (k + 1);
      // a goal whose shot is still being played: the celebration pause doesn't freeze it - the play runs on (on its own
      // clock) until the ball really goes in, instead of the ball being dropped into the net
      const playOn = frozen && this.pendingGoal && !this.inGoal && !this.hidden;
      if (frozen && !playOn) { this.coast(h); continue; }
      if (playOn) { this.pendClock = (this.pendClock == null ? t : this.pendClock) + h; tt = this.pendClock; } else this.pendClock = null;
      this.kickT += h;
      const before = this.cars.map((c) => ({ x: c.x, y: c.y, z: c.z, hd: c.hd, wall: !!c.wall, air: !!c.air, flip: c.flip }));
      if (this.pendingGoal) { this.pendingT += h; const fg = this.flight && this.flight.e.type === 'goal', b0 = this.ball, enRoute = fg && (sgn(b0.vx) === (this.pendingGoal === 'A' ? 1 : -1) || Math.abs(b0.x) >= L - BR - 6); if (this.inGoal || this.pendingT > (enRoute ? 7 : (this.cur && this.cur.e.type === 'goal' && this.cur.phase !== 'flight') ? (this.restaged ? 5.5 : 4.5) : 1.5)) this.explode(this.pendingGoal); } // a struck goal still on its way gets there itself
      this.direct(tt, game, h);
      this.stepCars(h, tt);
      this.limitMotion(before, h);
      this.stepBall(h);
      this.carBallCollide();
      this.stepPads(h);
    }
  };

  /** The last word on car motion: whatever the AI, the director or a contact correction asked for, no car is ever drawn
      moving faster than RL's 2300 uu/s cap or turning faster than a car can (flips excepted). Kickoff resets and respawns
      are the only jumps. This is what keeps the 3D view free of pops and teleports. */
  Pitch.prototype.limitMotion = function (before, h) {
    this.limitMotion0(before, h);
    this.cars.forEach((c, i) => {
      if (c.dead > 0) return;
      // never lands on the roof: close to the ground a rolled car finishes its roll onto the wheels in time
      if (!c.flip && !c.wall && c.roll) {
        const r = c.roll, rem = Math.round(r / (2 * Math.PI)) * 2 * Math.PI - r, tl = c.z <= 20 ? 0 : (c.z - 17) / Math.max(250, -(c.vz || 0), c.hz || 0);
        if (Math.abs(rem) > 1e-3 && tl < 0.5) { const rate = Math.max(ROLL_RATE, Math.min(14, Math.abs(rem) / Math.max(0.07, tl))); c.roll = r + clamp(rem, -rate * h, rate * h); }
        if (c.z <= 20) { c.roll = 0; c.rollDir = 0; } // on its wheels on the ground (the 3D view eases the last of the turn)
      }
      // never through the arena: a car in the air (however it is flown) stays inside the walls
      if (!c.wall) {
        const lim = W - 17 * CV - 10; if (Math.abs(c.y) > lim) { c.y = sgn(c.y) * lim; if (c.avy != null && sgn(c.avy) === sgn(c.y)) c.avy = 0; }
        const inMouth = Math.abs(c.y) < GW - 60 && c.z < GH - 40, limX = inMouth ? L + GD - 80 : L - 17 * CV - 10;
        if (Math.abs(c.x) > limX) { c.x = sgn(c.x) * limX; if (c.avx != null && sgn(c.avx) === sgn(c.x)) c.avx = 0; }
        const kc = (Math.abs(c.x) + Math.abs(c.y) - (K - 17 * CV * Math.SQRT2 - 10)); if (kc > 0 && !inMouth) { c.x -= sgn(c.x) * kc / 2; c.y -= sgn(c.y) * kc / 2; }
        if (c.z > CEIL - 40) c.z = CEIL - 40;
      }
      // no hovering: a car held up in the air (not falling the way gravity makes it) is on boost, or it drops
      const vzm = (c.z - before[i].z) / h, pv = c._pvz == null ? vzm : c._pvz; c._pvz = vzm;
      c._acc = (c._acc == null ? -G : c._acc) + ((vzm - pv) / h - (c._acc == null ? -G : c._acc)) * Math.min(1, 8 * h);
      const held = c.z > 60 && !c.wall && !c.flip && Math.abs(vzm) < 200 && c._acc > -0.45 * G;
      c._hold = held ? (c._hold || 0) + h : 0;
      if (c._fall) {
        // out of boost and held up: from here it can only fall (whatever flies it may bring it down sooner, never up)
        const f = c._fall;
        if (c.wall || c.z <= 20 || (c.boosting && c.boost > 0)) c._fall = null;
        else { f.vz -= G * h; f.z += f.vz * h; if (c.z > f.z) c.z = Math.max(17, f.z); else { f.z = c.z; f.vz = Math.min(f.vz, vzm); } }
      } else if (c._hold > 0.2 && !c.boosting) {
        if (c.boost > 0) { c.boosting = true; c.boost = Math.max(0, c.boost - BOOST_USE * h); if (c.nose == null || c.nose < 0.3) c.nose = clamp((c.nose || 0) + 2.5 * h, -1, 0.5); }
        else c._fall = { z: c.z, vz: Math.min(0, vzm) };
      }
    });
    this.hardSeparate();
  };
  /** The last word on car spacing: after every move and clamp, no two cars overlap as drawn. The pair is pushed apart
      along the line between them (a car held by a wall or the floor stays and the other one moves). */
  Pitch.prototype.hardSeparate = function () {
    const MIN = 150, live = this.cars.filter((c) => !(c.dead > 0));
    const at = (c) => surfaceOf(c, CV) || { x: c.x, y: c.y, z: c.z + 17 * (CV - 1) };
    const room = (c, dx, dy, dz) => { // how far a car can still move that way before a wall / floor stops it
      if (c.wall) return 1;
      const lim = W - 17 * CV - 10; let r = 1;
      if (dy && Math.abs(c.y + dy) > lim) r = Math.min(r, Math.max(0, (lim - Math.abs(c.y)) / Math.abs(dy)));
      if (dz < 0 && c.z + dz < 17) r = Math.min(r, Math.max(0, (c.z - 17) / -dz));
      return r;
    };
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
        const p = live[i], q = live[j], P = at(p), Q = at(q);
        let dx = Q.x - P.x, dy = Q.y - P.y, dz = Q.z - P.z; const d = Math.hypot(dx, dy, dz);
        if (d >= MIN) continue;
        if (d < 1) { dx = Math.cos(p.hd + 1.57); dy = Math.sin(p.hd + 1.57); dz = 0; } else { dx /= d; dy /= d; dz /= d; }
        const need = MIN - d + 0.5;
        // each takes half, unless it is up against something - then the other takes the rest
        const rp = room(p, -dx * need / 2, -dy * need / 2, -dz * need / 2), rq = room(q, dx * need / 2, dy * need / 2, dz * need / 2);
        let wp = rp * 0.5, wq = rq * 0.5; if (wp + wq < 1) { if (rp >= 1) wp = 1 - wq; else if (rq >= 1) wq = 1 - wp; }
        const mv = (c, sg, w) => {
          const m = need * w * sg;
          if (c.wall) { c.x += dx * m; c.y = clamp(c.y + dy * m, -(W - 17), W - 17); c.z = Math.max(17, c.z + dz * m); }
          else { c.x += dx * m; c.y += dy * m; if (c.z > 18 || dz * sg > 0) c.z = Math.max(17, c.z + dz * m); }
          if (c.avx != null) { const vin = (c.avx * dx + c.avy * dy) * sg; if (vin < 0) { c.avx -= vin * dx * sg; c.avy -= vin * dy * sg; } }
          if (!c.wall && c.z <= 20) { const into = (Math.cos(c.hd) * dx + Math.sin(c.hd) * dy) * sg; if (into < -0.3) c.v *= 0.97; }
        };
        mv(p, -1, wp); mv(q, 1, wq); moved = true;
      }
      if (!moved) break;
    }
  };
  Pitch.prototype.limitMotion0 = function (before, h) {
    const maxD = 2300 * h + 0.5, maxTurn = 7 * h;
    this.cars.forEach((c, i) => {
      if (c.dead > 0 || c._tele) { c._tele = false; return; }
      const B = before[i], x0 = B.x, y0 = B.y, z0 = B.z, h0 = B.hd;
      const raw = (q) => ({ x: q.x, y: q.y, z: q.z + 17 * (CV - 1) });
      const pb = surfaceOf(B, CV);
      if (B.wall && !c.wall && pb) {
        // leaving the wall (a jump, a wall aerial, a drop): the car takes off from where it really sits on the curve,
        // still turned the way the wall had it, so the drawn car carries straight on (no slide back, no snap upright)
        const r0 = raw(B), bx = pb.x, by = pb.y, bz = pb.z - 17 * (CV - 1); // its real spot, in free-flight terms
        let mx = c.x - x0, my = c.y - y0, mz = c.z - z0; const md = Math.hypot(mx, my, mz); if (md > maxD) { mx *= maxD / md; my *= maxD / md; mz *= maxD / md; }
        c.x = bx + mx; c.y = by + my; c.z = Math.max(17, bz + mz); void r0;
        if (pb.a > 0.05 && !c.flip && c.z > 40) { const wy = Math.sign(B.y) || 1; c.roll = -wy * Math.cos(c.hd) * pb.a; c.nose = pb.a * Math.sin(c.hd) * wy; }
        return;
      }
      let joined = false;
      if (c._joined) { c._joined = false; joined = true; }
      else if (c.wall && !B.wall) {
        // joining the wall: start the wall pose where the car is drawn now; from too far out in the air it isn't on it yet
        const P0 = pb || raw(B), keep = { x: c.x, y: c.y, z: c.z };
        if (joinWall(c, P0) > 30) { Object.assign(c, keep); c.wall = false; c.air = c.z > 17; }
        else joined = true; // already placed on the curve next to where it was drawn
      }
      let posed = joined;
      if ((c.wall || B.wall) && !joined) {
        // on the curve: limit how far the car moves as drawn (the ramp maps height and distance onto one arc)
        const P0 = pb || raw(B), at = (f) => { const q = { x: x0 + (c.x - x0) * f, y: y0 + (c.y - y0) * f, z: z0 + (c.z - z0) * f, wall: c.wall, air: c.air, flip: c.flip }; return surfaceOf(q, CV) || raw(q); };
        const dist = (f) => { const q = at(f); return Math.hypot(q.x - P0.x, q.y - P0.y, q.z - P0.z); };
        posed = true;
        if (dist(1) > maxD) { let lo = 0, hi = 1; for (let it = 0; it < 12; it++) { const m = (lo + hi) / 2; if (dist(m) > maxD) hi = m; else lo = m; } c.x = x0 + (c.x - x0) * lo; c.y = y0 + (c.y - y0) * lo; c.z = Math.max(17, z0 + (c.z - z0) * lo); }
      }
      const dx = c.x - x0, dy = c.y - y0, dz = c.z - z0, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > maxD && !posed) { const f = maxD / d; c.x = x0 + dx * f; c.y = y0 + dy * f; c.z = Math.max(17, z0 + dz * f); }
      if (!c.flip) { const dh = wrap(c.hd - h0); if (Math.abs(dh) > maxTurn) c.hd = wrap(h0 + Math.sign(dh) * maxTurn); }
    });
  };

  /** Cars are solid: a car that overlaps the ball (as drawn) pushes it out and the ball bounces off it, like RL's
      car-ball collision. Scripted flights (a struck shot or pass in the air) are left alone. */
  Pitch.prototype.carBallCollide = function () {
    const b = this.ball;
    if (this.hidden || this.inGoal) return;
    const scripted = this.flight || (this.cur && this.cur.phase === 'air');
    for (const k of this.cars) {
      if (k.dead > 0) continue;
      if (scripted) {
        // the ball is on a scripted path (a struck shot, a pass, an air dribble): it can't be pushed, so a car in its
        // way is moved off it instead (and loses its speed into the ball) - it never passes through the ball
        if (this.cur && this.cur.phase === 'air' && k === this.cur.shooter) continue;
        const g = contactGap(k, b); if (g > -6) continue;
        const sp = surfaceOf(k, CV) || { x: k.x, y: k.y, z: k.z + 17 * (CV - 1) };
        let nx = sp.x - b.x, ny = sp.y - b.y, nz = k.wall ? 0 : sp.z - b.z; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        const push = Math.min(-g - 4, 60);
        k.x += nx * push; k.y += ny * push; if (k.z > 20 && !k.wall) k.z = Math.max(17, k.z + nz * push);
        if (k.avx != null) { const vin = k.avx * nx + k.avy * ny; if (vin < 0) { k.avx -= vin * nx; k.avy -= vin * ny; } }
        if (k.z > 20 && (k.vz || 0) * nz < 0) k.vz = 0;
        continue;
      }
      const g = contactGap(k, b);
      if (g > -6) continue;
      let [nx, ny, nz] = contactNormal(k, b); // out from the face of the car it touches (as drawn)
      const push = Math.min(-g - 4, 40);
      b.x += nx * push; b.y += ny * push; b.z = Math.max(BR, b.z + nz * push);
      // RL's collision (restitution 0, friction 2.0, car 6x the ball's mass); Psyonix's extra push only on a new touch
      const cvv = carVel(k), vn = (b.vx - cvv[0]) * nx + (b.vy - cvv[1]) * ny + (b.vz - cvv[2]) * nz;
      if (vn < 0) { const fresh = !(k.cd > 0); rlHit(k, b, [b.vx, b.vy, b.vz], fresh); if (fresh) k.cd = Math.max(k.cd || 0, 0.15); this.lastTouch = k; }
    }
  };

  /** During goal celebrations: everything glides to a stop. */
  Pitch.prototype.coast = function (h) {
    if (this.pendingGoal) {
      this.pendingT += h; this.stepBall(h);
      if (this.inGoal || this.pendingT > 1.5) this.explode(this.pendingGoal);
    }
    this.cars.forEach((k) => {
      k.v *= Math.max(0, 1 - 2 * h);
      k.x = clamp(k.x + Math.cos(k.hd) * k.v * h, -L + 80, L - 80); k.y = clamp(k.y + Math.sin(k.hd) * k.v * h, -W + 80, W - 80);
      if (k.z > 17) { k.vz -= G * h; k.z = Math.max(17, k.z + k.vz * h); }
      k.boosting = false;
    });
  };

  Pitch.prototype.carFor = function (side, name) {
    return this.cars.find((c) => c.side === side && c.name === name) || this.cars.find((c) => c.side === side && !c.dead) || this.cars.find((c) => c.side === side);
  };

  /* ---------- ballistic helper: hit the ball from where it is to (x,y,z) in T seconds ---------- */
  function launch(b, x, y, z, T) {
    // never faster than RL's 6000 uu/s ball cap: a hit that can't get there in time takes longer (no streaking ball)
    for (let i = 0; i < 6; i++) {
      b.vx = (x - b.x) / T; b.vy = (y - b.y) / T; b.vz = (z - b.z + 0.5 * G * T * T) / T;
      const sp = Math.hypot(b.vx, b.vy, b.vz); if (sp <= 5900) break; T *= sp / 5800;
    }
    return T;
  }
  /** Where the ball will be over the next seconds (gravity, drag, floor bounces and the side/back walls). */
  function predictBall(b, horizon, dt) {
    const out = []; let x = b.x, y = b.y, z = b.z, vx = b.vx, vy = b.vy, vz = b.vz;
    for (let t = dt; t <= horizon + 1e-6; t += dt) {
      const d = 1 - 0.03 * dt; vx *= d; vy *= d; vz = vz * d - G * dt;
      x += vx * dt; y += vy * dt; z += vz * dt;
      if (z < BR) { z = BR; vz = vz < -140 ? -vz * 0.6 : 0; }
      if (Math.abs(y) > W - BR) { y = sgn(y) * (W - BR); vy = -vy * 0.6; }
      if (Math.abs(x) > L - BR) { x = sgn(x) * (L - BR); vx = -vx * 0.6; }
      out.push([t, x, y, z]);
    }
    return out;
  }
  /** The first point on the ball's path a car can get to in time (pros read the bounce and meet it early). */
  /** A pro's fast aerial (jump, hold, double jump, boost): ~1000 uu up in about a second. */
  function climbTime(z) { const h = Math.max(0, z - 100); return 1.15 * (0.12 + (-580 + Math.sqrt(580 * 580 + 1400 * h)) / 700); } // replays: take-off to 800 uu in ~1.2-1.4 s
  function intercept(k, path) {
    const reach = Math.max(k.v, 1300) * 0.4 + 900 + Math.min(1, k.boost / 30) * 700; // average speed over the run (pros arrive at 1.8-2.3k), with and without boost
    for (const [t, x, y, z] of path) {
      if (z > 1600) continue;
      const d = Math.max(0, Math.hypot(x - k.x, y - k.y) - 140);
      const climb = z > 200 ? climbTime(z) : z > 130 ? 0.25 : 0; // jump + boost to that height
      if (Math.max(d / reach, climb) + (z > 200 ? 0.05 : 0) <= t) return { t, x, y, z };
    }
    const last = path[path.length - 1];
    return { t: last[0], x: last[1], y: last[2], z: last[3] };
  }
  /** How long a pro's touch takes to reach (tx, ty, tz): the ball leaves faster than the car arrives (RL hits add
      ~600-1300 uu/s on top of the car's speed), never as a slow lob, and high targets need a little more time. */
  function proT(b, k, tx, ty, tz) {
    const sp = clamp(Math.max(600, k.v) * 0.95 + rnd(350, 1000), 1400, 3400); // controlled pro touches: most free hits leave at 1.5-3k uu/s
    return clamp(Math.max(len(tx - b.x, ty - b.y) / sp, 0.3 + Math.max(0, tz - b.z) / 2600), 0.3, 1.9);
  }
  /** Keep free-play balls under ~1300 uu: RLCS play is mostly low and mid-height. */
  function capLift(b) { const vmax = Math.sqrt(Math.max(0, 2 * G * (1700 - b.z))); if (b.vz > vmax) b.vz = vmax; } // RLCS play lives in the air: free balls go up to ~1750 uu // replays: the ball is above the crossbar ~37% of live play

  /* ================= director: stage the engine's events ================= */
  Pitch.prototype.direct = function (t, game, h) {
    h = h || 1 / 90;
    const evs = game.events;
    // demos: the attacker boosts into the victim
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (e.type !== 'demo' || this.handled.has(i)) continue;
      if (e.t - t > 2.2) break;
      const atk = this.carFor(e.side, e.who), vic = this.carFor(e.side === 'A' ? 'B' : 'A', e.victim);
      if (t >= e.t) {
        this.handled.add(i); atk.demoOn = null;
        if (!vic.dead && !atk.dead) {
          vic.dead = 3; vic.hasFlip = false; // RL respawn time
          this.burst(vic.x, vic.y, vic.side === 'A' ? BLUE : ORANGE, 30); this.ring(vic.x, vic.y, '#ffffff', 900);
        }
      } else if (!atk.dead && !vic.dead && !this.isActor(atk)) {
        atk.demoOn = vic;
        this.hurry(atk, vic.x, vic.y, null, e.t - t, h, 150);
      }
    }
    if (this.cur && this.cur.done) this.cur = null;
    // the goal being played out lost its play (the shot was never struck): play it again from here, once
    if (this.pendingGoal && !this.cur && !this.flight && !this.inGoal && !this.hidden && !this.restaged) { this.restaged = 1; this.stageGoalNow(this.pendingGoal, t); }
    if (!this.cur && !this.pendingGoal) { // (a goal still going in keeps the ball: nothing new is played until it is in)
      for (let i = 0; i < evs.length; i++) {
        const e = evs[i];
        if (this.handled.has(i) || e.type === 'demo') continue;
        if (e.t < t - 0.05) { this.handled.add(i); continue; }
        if (e.t - t > 5.5) break;
        this.handled.add(i);
        this.stage(e, t);
        break;
      }
    }
    const c = this.cur;
    if (!c) return;
    const b = this.ball;
    this.marks(c, t, h);
    // look ahead: whoever takes the next shot starts closing in on the play while this one finishes
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (this.handled.has(i) || e.type === 'demo' || e.t < t) continue;
      if (e.t - t > 4) break;
      const nk = this.carFor(e.side, e.shooter || e.scorer);
      if (nk && !this.isActor(nk) && nk.dead <= 0) { const sx = e.side === 'A' ? 1 : -1; this.hurry(nk, clamp(b.x - sx * 700, -L + 600, L - 600), clamp(b.y, -W + 600, W - 600), null, Math.max(0.6, e.t - t - 0.8), h, 900); }
      break;
    }
    if (c.phase === 'carry') {
      // carry the ball to where the play is made (a dribble down the wing or into the slot)
      const [ox, oy] = c.carryTo;
      const remain = Math.max(0.15, c.tPass - t);
      const d = len(ox - b.x, oy - b.y);
      const sp = Math.min(1900, d / remain + 200);
      const [ux, uy] = norm(ox - b.x, oy - b.y);
      const carrier = c.passer || c.shooter;
      // the ball is only steered while the carrier is actually on it (no ghost pushes): otherwise it rolls freely
      // and the carrier catches up with it
      const onBall = carrier && !(carrier.dead > 0) && contactGap(carrier, b) < 22;
      if (onBall) { const n = contactNormal(carrier, b), al = n[0] * ux + n[1] * uy; if (al > 0.55) { const k = 0.05 * al; b.vx += (ux * sp - b.vx) * k; b.vy += (uy * sp - b.vy) * k; } } // pushed only where the car is behind it (its contact line points that way)
      if (c.hood && onBall && len(carrier.x - b.x, carrier.y - b.y) < 260) {
        // ball balanced on the hood: it rides at roof height until the flick
        b.z += (carrier.z + 122 - b.z) * 0.12; b.vz = 0; c.onHood = true; // resting on the roof as drawn
      } else if (onBall && b.z <= BR + 6 && Math.random() < 0.6) b.vz = rnd(380, 620); // pop dribble: the carrier keeps it bouncing
      // a solo aerial / double-jump / half-volley finish: the carrier pops it up off the dribble (a real touch) so it is
      // at shooting height when the shot is due, then goes up after it
      if (!c.passer && !c.airDrib && c.spotZ > 300 && !c.popUp && onBall && b.z < 260) {
        const vz0 = Math.sqrt(2 * G * Math.max(0, c.spotZ - b.z)), tUpB = vz0 / G;
        if (t >= c.tShot - tUpB) { b.vz = vz0; c.popUp = true; this.lastTouch = carrier; this.ring(b.x, b.y, 'rgba(255,255,255,0.5)', 200); }
      }
      const liftReady = c.shooter && contactGap(c.shooter, b) < 12;
      if (c.airDrib && t >= c.tLift && t < c.tShot && liftReady) {
        c.phase = 'air'; c.a0 = [b.x, b.y, Math.max(b.z, BR)]; c.aT0 = t; c.taps = 0; c.glue = 1; // in contact already: it rides the car from the first step
        const k0 = c.shooter; if (k0 && !k0.dead) { k0.flip = null; this.ring(b.x, b.y, 'rgba(255,255,255,0.6)', 300); k0.avx = b.vx || Math.cos(k0.hd) * k0.v; k0.avy = b.vy || Math.sin(k0.hd) * k0.v; k0.vz = Math.max(k0.vz || 0, 330); k0.air = true; k0.z = Math.max(k0.z, 18); this.takeoff && this.takeoff(k0); } // jump up with the ball
      } else if (t >= c.tPass) {
        const hitter = c.passer || c.shooter;
        // the hit waits for the car to actually be on the ball, up to a deadline that still lets the ball arrive in time
        const dl = c.kind === 'doubletap' ? c.tBB - Math.max(0.3, d3(b, c.bb) / 5000) : c.passer ? c.tShot - Math.max(0.45, d3(b, [c.spot[0], c.spot[1], c.spotZ]) / 4500) : 0;
        // the pass is only played by a car on the ball; if nobody gets there by the deadline the pass is dropped and
        // the shooter plays it directly (no ghost passes)
        const touching = (k) => k && !(k.dead > 0) && contactGap(k, b) < 22;
        let ready = touching(hitter);
        if (!ready && t >= dl) {
          const mate = this.cars.find((m) => m.side === c.e.side && m !== hitter && touching(m));
          if (mate && c.passer && mate !== c.shooter) { c.passer = mate; ready = true; }
          else if (t >= dl + 0.25 || !c.passer) { c.passer = null; if (c.kind === 'doubletap') c.kind = 'power'; c.phase = 'shoot'; }
        }
        if (!ready) { /* still on the way */ }
        else if (c.kind === 'doubletap') {
          launch(b, c.bb[0], c.bb[1], c.bb[2], Math.max(0.3, c.tBB - t));
          this.strike(c.shooter, b);
          c.phase = 'bb'; this.flight = c;
        } else if (c.passer) {
          // centre / pass into the shooting spot
          launch(b, c.spot[0], c.spot[1], c.spotZ, Math.max(0.45, c.tShot - t));
          this.strike(hitter, b);
          c.phase = 'pass'; this.flight = c; c.passed = true;
        } else {
          c.phase = 'shoot';
        }
      }
    }
    if (c.phase === 'air' && c.ceil) this.ceilingPlay(c, t, h);
    if (c.phase === 'air' && !c.ceil) {
      // ball and car fly the path together: the car stays just under and behind the ball, tapping it along
      const D = Math.max(0.3, c.tShot - c.aT0), u = clamp((t - c.aT0) / D, 0, 1);
      const e3 = (q) => q * q * (3 - 2 * q);
      const [x0, y0, z0] = c.a0, [x1, y1] = c.spot, z1 = c.spotZ;
      const nTaps = Math.max(2, Math.round(D / 0.42));
      const CZ = CEIL - 150;
      const pos = c.ceil
        // up the wall with the ball, across the ceiling, drop off and meet it in the air
        ? (q) => [x0 + (x1 - x0) * q, q < 0.38 ? y0 : y0 + (y1 - y0) * e3((q - 0.38) / 0.62),
          q < 0.38 ? z0 + (CZ - z0) * Math.sin((q / 0.38) * Math.PI / 2) : CZ + (z1 - CZ) * Math.pow((q - 0.38) / 0.62, 1.6)]
        : (q, smooth) => [x0 + (x1 - x0) * q, y0 + (y1 - y0) * e3(q), z0 + (z1 - z0) * Math.sin(Math.min(1, q * 1.35) * Math.PI / 2) + (smooth ? 0 : 40 * Math.abs(Math.sin(q * nTaps * Math.PI)))]; // the ball pops off the roof on each tap; the car flies the smooth line
      const kA = c.shooter;
      // the ball follows the dribble only while the car is on it; if the car falls behind the ball flies freely and
      // the path is redrawn from where the ball is once the car catches up (no ghost taps). Lost for good: it ends.
      const gap = kA && !(kA.dead > 0) ? contactGap(kA, b) : 1e9;
      if (c.ceil && gap > 40 && u > 0.03) { c.lag = (c.lag || 0) + h; c.free = true; if (c.lag > 0.55 || c.tShot - t < 0.35) { c.phase = 'shoot'; c.lostAir = true; } } // a ground-up air dribble carries the ball on the car: only the ceiling play can lose it
      else if (c.free) { c.free = false; c.lag = 0; c.a0 = [b.x, b.y, b.z]; c.aT0 = t; }
    }
    if (c.phase === 'air' && c.free && !c.ceil) { // ball in free flight for a moment: gravity only; the car keeps chasing it
      b.vz -= 0; // (stepBall applies gravity and drag)
      const k = c.shooter;
      if (k && !(k.dead > 0)) { const FA = carFrame(k), NOF = OFFX + HX + RB * 0.55, NUP = HZ + RB * 0.83 + 2; const gx = b.x - (b.vx || 0) * 0.04 - FA.f[0] * NOF - FA.u[0] * NUP, gy = b.y - (b.vy || 0) * 0.04 - FA.f[1] * NOF - FA.u[1] * NUP, gz = Math.max(17, b.z - FA.f[2] * NOF - FA.u[2] * NUP - 17 * (CV - 1)); /* chasing it to get the nose back under it */ if (k.avx == null) { k.avx = Math.cos(k.hd) * k.v; k.avy = Math.sin(k.hd) * k.v; } const dvx = (gx - k.x) * 6 + b.vx - k.avx, dvy = (gy - k.y) * 6 + b.vy - k.avy, dvz = (gz - k.z) * 6 + b.vz - (k.vz || 0); const dm = Math.hypot(dvx, dvy, dvz), am = 3400 * h, f = dm > am ? am / dm : 1; k.avx += dvx * f; k.avy += dvy * f; k.vz = (k.vz || 0) + dvz * f; const vt = Math.hypot(k.avx, k.avy, k.vz); if (vt > 2300) { const g2 = 2300 / vt; k.avx *= g2; k.avy *= g2; k.vz *= g2; } k.x += k.avx * h; k.y += k.avy * h; k.z = Math.max(17, k.z + k.vz * h); k.air = true; k.wall = false; k.pinned = true; k.adrib = true; k.boosting = k.boost > 0; k.boost = Math.max(0, k.boost - BOOST_USE * h); k.hd = wrap(k.hd + clamp(wrap(Math.atan2(k.avy, k.avx) - k.hd), -2.5 * h, 2.5 * h)); }
    }
    if (c.phase === 'air' && !c.free && !c.ceil) {
      const D = Math.max(0.3, c.tShot - c.aT0), u0 = clamp((t - c.aT0) / D, 0, 1), EZ = (q) => q * q * (1.6 - 0.6 * q), u = EZ(u0); // starts gently so the car can stay on it
      const e3 = (q) => q * q * (3 - 2 * q);
      const [x0, y0, z0] = c.a0, [x1, y1] = c.spot, z1 = c.spotZ;
      const nTaps = Math.max(2, Math.round(D / 0.42));
      const CZ = CEIL - 150;
      const pos = c.ceil
        ? (q) => [x0 + (x1 - x0) * q, q < 0.38 ? y0 : y0 + (y1 - y0) * e3((q - 0.38) / 0.62),
          q < 0.38 ? z0 + (CZ - z0) * Math.sin((q / 0.38) * Math.PI / 2) : CZ + (z1 - CZ) * Math.pow((q - 0.38) / 0.62, 1.6)]
        : (q, smooth) => [x0 + (x1 - x0) * q, y0 + (y1 - y0) * e3(q), z0 + (z1 - z0) * Math.sin(Math.min(1, q * 1.35) * Math.PI / 2) + (smooth ? 0 : 40 * Math.abs(Math.sin(q * nTaps * Math.PI)))];
      const p0 = pos(u), p1 = pos(EZ(Math.min(1, u0 + 0.01)));
      if (c.ceil) { // the ceiling play keeps its scripted line
        b.x = p0[0]; b.y = p0[1]; b.z = Math.max(BR, p0[2]);
        b.vx = (p1[0] - p0[0]) / (0.01 * D); b.vy = (p1[1] - p0[1]) / (0.01 * D); b.vz = (p1[2] - p0[2]) / (0.01 * D) + G / 90;
      }
      const tap = Math.floor(u * nTaps);
      if (tap > c.taps && !c.ceil) { c.taps = tap; this.ring(b.x, b.y, 'rgba(255,255,255,0.45)', 160); }
      const k = c.shooter;
      if (k && !k.dead && !k.pinned) {
        const wallRide = c.ceil && u < 0.38; // ceiling shot: ride up the wall under the ball
        // the car flies the smooth line under the ball (the ball's tap bounces happen on its roof, the car never bobs)
        const s0 = c.ceil ? p0 : pos(u, true), s1 = c.ceil ? p1 : pos(EZ(Math.min(1, u0 + 0.01)), true);
        const svx = (s1[0] - s0[0]) / (0.01 * D), svy = (s1[1] - s0[1]) / (0.01 * D), svz = (s1[2] - s0[2]) / (0.01 * D);
        const [ux, uy] = norm(svx || c.s, svy);
        // the ball rides on the nose (front edge of the roof, as drawn): the car flies the line behind and below it by
        // exactly that offset in its own frame
        const FA = carFrame(k), NOF = OFFX + HX + RB * 0.55, NUP = HZ + RB * 0.83 + 2;
        const gx = c.ceil ? s0[0] - ux * 45 : s0[0] - FA.f[0] * NOF - FA.u[0] * NUP, gy = wallRide ? c.a0[1] - sgn(c.a0[1]) * 60 : c.ceil ? s0[1] - uy * 45 : s0[1] - FA.f[1] * NOF - FA.u[1] * NUP, gz = Math.max(17, c.ceil ? s0[2] - (wallRide ? 160 : 118) : s0[2] - FA.f[2] * NOF - FA.u[2] * NUP - 17 * (CV - 1));
        // fly there like a boosting car: steer the velocity toward (path velocity + a pull onto the line), with a real
        // acceleration limit, so there is never a jolt (no position snapping)
        if (k.avx == null) { k.avx = Math.cos(k.hd) * k.v; k.avy = Math.sin(k.hd) * k.v; k.vz = k.vz || 0; }
        k.adrib = true;
        const dvx = svx + (gx - k.x) * 8 - k.avx, dvy = svy + (gy - k.y) * 8 - k.avy, dvz = svz + (gz - k.z) * 8 - k.vz;
        const dm = Math.hypot(dvx, dvy, dvz), amax = (c.ceil ? 3400 : 2200) * h, fa = dm > amax ? amax / dm : 1; // boost + jump: a car's own pace
        k.avx += dvx * fa; k.avy += dvy * fa; k.vz += dvz * fa;
        const vt = Math.hypot(k.avx, k.avy, k.vz); if (vt > 2300) { const g2 = 2300 / vt; k.avx *= g2; k.avy *= g2; k.vz *= g2; }
        k.x += k.avx * h; k.y += k.avy * h; k.z = Math.max(17, k.z + k.vz * h); k.air = true; k.wall = false;
        const hv = Math.hypot(svx, svy);
        k.hd = wrap(k.hd + clamp(wrap(Math.atan2(uy, ux) - k.hd), -2.5 * h, 2.5 * h)); // air control, not a snap
        if (!wallRide) { const want = clamp(Math.atan2(svz, Math.max(300, hv)) + 0.42, -0.1, 1.15); k.nose = k.nose == null ? want : k.nose + clamp(want - k.nose, -3 * h, 3 * h); } // nose up, ball on the nose
        k.v = hv; k.boosting = true; k.boost = Math.max(0, k.boost - 20 / 90); k.pinned = true; k.flip = null;
        if (c.ceil) {
          // on the wall the car rides at the ball's height; on the ceiling it's upside down; dropping off gives a flip
          if (u < 0.38) k.boosting = u > 0.15;
          const onCeil = u > 0.3 && u < 0.55;
          k.rollDir = 0; k.roll = onCeil ? Math.PI : u >= 0.55 ? Math.PI * Math.max(0, 1 - (u - 0.55) / 0.12) : 0;
          if (u >= 0.55 && !c.didCeil) { c.didCeil = true; k.hasFlip = true; this.fx.push({ k: 'txt', car: k, text: 'CEILING', life: 0, max: 1, delay: 0 }); }
        }
        if (!c.reset && !c.ceil) { k.rollDir = 0; k.roll = 0.55 * Math.sin(u * Math.PI * 3.2); } // air dribble: small air-roll touches to steer the ball
        if (c.reset) {
          // flip reset: roll wheels-up into the ball, all four wheels touch it, roll back upright holding the flip
          const ru = c.resetU, w = u < ru - 0.18 ? 0 : u < ru ? (u - (ru - 0.18)) / 0.18 : u < ru + 0.14 ? 1 - (u - ru) / 0.14 : 0;
          k.rollDir = 0; k.roll = Math.PI * (w * w * (3 - 2 * w));
          if (u >= ru && !c.didReset) { c.didReset = true; this.flipReset(k); }
        }
        const gA = c.ceil ? 0 : contactGap(k, b);
        if (!c.ceil && gA > 60) { c.phase = 'shoot'; c.lostAir = true; } // safety: never carry a ball the car isn't on
        else if (!c.ceil && gA < 35) { // only while it is on the car (else it flies free for a moment and the car catches it up)
          // the car carries the ball: it rides on the roof/nose (contact as drawn), popping up a little on each tap,
          // and moves exactly with the car (in RL the car pushes the ball, so it can never outrun it)
          const nz = k.nose || 0, cn = Math.cos(nz), sn = Math.sin(nz), ch = Math.cos(k.hd), sh = Math.sin(k.hd);
          let up = [-sn * ch, -sn * sh, cn], fw = [cn * ch, cn * sh, sn], cx0 = k.x, cy0 = k.y, cz0 = k.z + 17 * (CV - 1);
          const spA = surfaceOf(k, CV); // just off a ramp the car is drawn on the curve: carry from there (as the contact test sees it)
          if (spA && spA.a > 0.01) { up = [spA.nx, spA.ny, spA.nz]; const dn = ch * spA.nx + sh * spA.ny, fl2 = Math.hypot(ch - dn * spA.nx, sh - dn * spA.ny, -dn * spA.nz) || 1; fw = [(ch - dn * spA.nx) / fl2, (sh - dn * spA.ny) / fl2, -dn * spA.nz / fl2]; cx0 = spA.x; cy0 = spA.y; cz0 = spA.z; }
          const rr = HZ + RB * 0.83 + 2 + 16 * Math.abs(Math.sin(u * nTaps * Math.PI)), ff = OFFX + HX + RB * 0.55; // on the nose (front of the roof), as RL air dribbles are carried: pushed along the nose-roof edge
          const tx = cx0 + up[0] * rr + fw[0] * ff, ty = cy0 + up[1] * rr + fw[1] * ff, tz = cz0 + up[2] * rr + fw[2] * ff;
          c.glue = Math.min(1, (c.glue || 0) + 5 * h); const gb = c.glue >= 1 ? 1 : Math.min(1, 14 * h); // settles onto the roof in ~0.2 s, then rides it
          // give the ball the velocity that puts it there in this step (the ball step then moves it; no double move)
          const dr = Math.max(0, 1 - BALL_DRAG * h);
          let gx = (tx - b.x) * gb, gy = (ty - b.y) * gb, gz = (Math.max(BR, tz) - b.z) * gb; const gl = Math.hypot(gx, gy, gz), gm = 3200 * h; // never faster than a hit ball (no jump onto the roof)
          if (gl > gm) { gx *= gm / gl; gy *= gm / gl; gz *= gm / gl; }
          b.vx = (gx / h) / dr; b.vy = (gy / h) / dr; b.vz = (gz / h + G * h) / dr;
        }
      }
      if (t >= c.tShot) c.phase = 'shoot';
    }
    if (c.phase === 'bb' && (d3(b, c.bb) < 140 || t >= c.tBB + 0.5) && (Math.abs(b.x) > L - BR - 150 || b.z > CEIL - BR - 150 || Math.abs(b.y) > W - BR - 150 || t >= c.tBB + 0.5)) { // rebounds when it actually reaches the backboard
      // off the backboard and back out to where the second touch is made
      launch(b, c.spot[0], c.spot[1], c.spotZ, Math.max(0.3, c.tShot - t));
      this.ring(b.x, b.y, 'rgba(255,255,255,0.7)', 380); this.flight = c;
      c.phase = 'rebound';
    }
    if ((c.phase === 'pass' || c.phase === 'rebound' || c.phase === 'bb') && c.spotZ > 250) {
      // aerial to meet it: take off in time, boost up the line of the shot
      const k = c.shooter, tUp = clamp(c.spotZ / 750, 0.5, 1.35), rem = c.tShot - t;
      if (k && !k.dead && rem < tUp) {
        if (!c.up) c.up = [k.x, k.y, k.z];
        const q = clamp(1 - rem / tUp, 0, 1);
        const [ux, uy] = norm(c.target[0] - c.spot[0], c.target[1] - c.spot[1]);
        const ex = c.spot[0] - ux * 195, ey = c.spot[1] - uy * 195, ez = Math.max(17, c.spotZ - 35); // drawn car meets the ball (box contact)
        const nx = c.up[0] + (ex - c.up[0]) * q, ny = c.up[1] + (ey - c.up[1]) * q, nz = c.up[2] + (ez - c.up[2]) * (q * (2 - q));
        k.hd = Math.atan2(ny - k.y, nx - k.x) || k.hd;
        // follow the take-off path, but never faster than a boosting car can fly
        const md = Math.hypot(nx - k.x, ny - k.y, nz - k.z), mx = 2300 * h, f = md > mx ? mx / md : 1;
        k.roll = (k.roll || 0) + (k.rollDir || 1) * ROLL_RATE * 0.7 * h; // air roll on the way up
        k.x += (nx - k.x) * f; k.y += (ny - k.y) * f; k.z += (nz - k.z) * f;
        k.vz = 0; k.air = true; k.wall = false; k.flip = null; k.boosting = true; k.boost = Math.max(0, k.boost - 25 / 90); k.v = 1400; k.pinned = true;
      }
    }
    if ((c.phase === 'pass' || c.phase === 'rebound') && t >= c.tShot) { c.phase = 'shoot'; this.flight = null; }
    const lined = (k) => { if (!k || k.dead > 0) return false; if (contactGap(k, b) > 22) return false; const n = contactNormal(k, b), [tx, ty] = norm(c.target[0] - b.x, c.target[1] - b.y); return n[0] * tx + n[1] * ty > 0.6; }; // on the ball, and touching it on the side facing away from the shot (the ball leaves along the contact line) // on the ball and lined up behind it (replays: ~15 deg off the contact line)
    if (c.phase === 'shoot' && !(c.kind === 'airdribble' && !c.lostAir && c.aT0 != null && !c.ceil) && t >= this.shotDeadline(c)) {
      // past the deadline with nobody on the ball: a save/miss is simply not played (the ball carries on); a goal gets a
      // little extra time for real contact (the goal waits for the ball to cross) - never a ghost hit
      const anyOn = this.cars.some((m) => !(m.dead > 0) && contactGap(m, b) < 25);
      if (!anyOn && !lined(c.shooter)) {
        if (c.e.type !== 'goal') { this.cur = null; this.flight = null; return; }
        if (t < this.shotDeadline(c) + 2.6 || this.pendingGoal) c.wait = true; else c.wait = false; // a goal being played out waits for real contact
        if (c.wait) {
          // whoever of that side gets to the ball first takes the shot: the nearest teammate goes for it too
          const [wx, wy] = norm(c.target[0] - b.x, c.target[1] - b.y);
          const helpers = this.cars.filter((m) => m.side === c.e.side && !(m.dead > 0) && m !== c.shooter).sort((p1, p2) => Math.hypot(p1.x - b.x, p1.y - b.y) - Math.hypot(p2.x - b.x, p2.y - b.y));
          if (helpers[0]) this.hurry(helpers[0], b.x - wx * 185, b.y - wy * 185, b.z > 220 ? b.z - 30 : null, 0.3, h, 15, true);
          if (this.pendingGoal && c.shooter && !(c.shooter.dead > 0)) { // and the shooter goes straight to it (off the wall, with the boost to fly up to it)
            const k = c.shooter; if (k.wall) { k.wall = false; k.air = k.z > 17; } if (b.z > 220 && k.boost < 25) { k.boost = 25; k._fall = null; }
            this.hurry(k, b.x - wx * 185, b.y - wy * 185, b.z > 220 ? b.z - 30 : null, 0.3, h, 15, true);
          }
          const on = this.cars.find((m) => m.side === c.e.side && !(m.dead > 0) && lined(m));
          if (on) { c.shooter = on; c.wait = false; }
        }
      } else c.wait = false;
    }
    // a struck shot off the ground is a dodge into the ball: the flip starts a moment before contact, so the nose comes
    // down through the ball as it is hit (as in RL), instead of the car flipping after the ball has gone
    if (c.phase === 'shoot' && !c.preDodge && c.shooter && !(c.shooter.dead > 0) && c.kind !== 'airdribble' && !c.shooter.flip && !c.shooter.wall && c.shooter.z <= 20 && b.z < 300 && (c.shooter.flipCd || 0) <= 0) {
      const k = c.shooter, g = contactGap(k, b), hb = len(b.x - k.x, b.y - k.y);
      if (g < 90 && g > 15 && hb < 330) { const [tx, ty] = norm(c.target[0] - b.x, c.target[1] - b.y), side = sgn(wrap(Math.atan2(ty, tx) - k.hd)) || 1; this.dodge(k, Math.abs(wrap(Math.atan2(ty, tx) - k.hd)) < 0.3 ? 'front' : 'diag', side); c.preDodge = true; }
    }
    if (c.phase === 'shoot' && !c.wait && ((c.kind === 'airdribble' && !c.lostAir && c.aT0 != null && !c.ceil) || (lined(c.shooter) && (!c.mate || this.near(c.mate))) || t >= this.shotDeadline(c))) {
      // a struck shot never crawls: at least ~65 km/h (it simply arrives a touch early if the ball is already close)
      // at the deadline the named shooter may not be there: the teammate who is on the ball takes it (never a ghost hit)
      if (!lined(c.shooter) && (c.kind !== 'airdribble' || c.lostAir || c.aT0 == null || c.ceil)) {
        const mate = this.cars.filter((m) => m.side === c.e.side && !(m.dead > 0)).sort((p1, p2) => Math.hypot(p1.x - b.x, p1.y - b.y, p1.z - b.z) - Math.hypot(p2.x - b.x, p2.y - b.y, p2.z - b.z))[0];
        if (mate && mate !== c.shooter && contactGap(mate, b) < 25) c.shooter = mate;
        else if (!lined(c.shooter)) { // nobody from that side is there: a defender on the ball deflects it (a real deflection)
          const opp = this.cars.filter((m) => m.side !== c.e.side && !(m.dead > 0) && contactGap(m, b) < 25)[0];
          if (opp) c.deflector = opp;
        }
      }
      { const sd = d3(b, c.target); launch(b, c.target[0], c.target[1], c.target[2], Math.max(sd / 6000, clamp(sd / 1800, 0.12, Math.max(0.12, c.e.t - t)))); } // 65–215 km/h
      if (c.deflector) { this.strike(c.deflector, b); this.lastTouch = c.shooter; c.deflector = null; this.fx.push({ k: 'txt', x: b.x, y: b.y, z: b.z, text: 'DEFLECTION', life: 0, max: 1.2, delay: 0 }); } else
      this.strike(c.shooter, b);
      if (c.onHood && !c.passer) this.burst(b.x, b.y, 'rgba(255,255,255,0.7)', 6); // the flick
      const sk = c.shooter;
      if (c.flick && sk && !sk.dead && c.onHood) {
        // flick variants: musty (backflip off the hood), 180 (turn around and flick), breezi (spinning flick)
        sk.flip = { kind: c.flick === 'musty' ? 'back' : c.flick === 'r180' ? 'r180' : 'spin', t: 0, dur: c.flick === 'breezi' ? 0.75 : 0.6, side: sgn(rnd(-1, 1)), hd0: sk.hd };
        this.burst(b.x, b.y, '#ffffff', 12);
      }
      if (c.mate && !c.mate.dead) {
        // team pinch: both teammates hit it at the same instant
        this.strike(c.mate, b); this.burst(b.x, b.y, '#ffffff', 26); this.ring(b.x, b.y, '#ffffff', 1100); this.shake = Math.max(this.shake || 0, 0.25);
      }
      if (c.kuxir) { this.burst(b.x, b.y, '#ffffff', 30); this.ring(b.x, b.y, c.e.side === 'A' ? BLUE : ORANGE, 1200); this.shake = Math.max(this.shake || 0, 0.25); }
      if (sk && sk.hasFlip && !sk.dead) {
        // the reset is used: a dodge in mid-air straight into the ball
        sk.hasFlip = false; sk.flip = { kind: this.flipKind(sk, b), t: 0, dur: 0.5, side: this.flipSide(sk, b), hd0: sk.hd };
        this.burst(b.x, b.y, '#ffffff', 16); this.ring(b.x, b.y, c.e.side === 'A' ? BLUE : ORANGE, 700);
      }
      const kmhNow = Math.round(Math.hypot(b.vx, b.vy, b.vz) * 0.036);
      const fl0 = c.flick && c.onHood ? { musty: 'Musty flick', r180: '180 flick', breezi: 'Breezi flick' }[c.flick] : null;
      const openNet = c.e.type === 'goal' && !this.cars.some((q) => q.side !== c.e.side && !(q.dead > 0) && Math.hypot(q.x - c.s * L, q.y) < 1700 && c.s * q.x > c.s * b.x - 200);
      const styleKey = styleOf(c, b, this);
      const label = STYLES[styleKey] ? STYLES[styleKey].label : 'Shot';
      if (c.e && c.e.type === 'goal' && !c.e.style) c.e.style = styleKey; // the goal remembers how it was scored (replays, goal of the tournament)
      if (openNet && c.e.type === 'goal') c.e.openNet = true;
      if (c.variant === 'speedflip' && sk && sk.flip) sk.flip.kind = 'speed';
      if (c.kind === 'pinch') { this.burst(b.x, b.y, '#ffffff', 22); this.ring(b.x, b.y, '#ffffff', 900); this.shake = Math.max(this.shake || 0, 0.18); }
      if (c.kind === 'redirect' || c.kind === 'doubletap') this.burst(b.x, b.y, c.e.side === 'A' ? BLUE : ORANGE, 10);
      this.fx.push({ k: 'txt', x: b.x, y: b.y, z: b.z, text: label.toUpperCase() + ' · ' + kmhNow + ' KM/H', life: 0, max: 1.6, delay: 0 });
      this.ring(b.x, b.y, 'rgba(255,255,255,0.9)', 420);
      c.phase = 'flight';
      this.flight = c;
    }
    const svK = c.saver, svNear = !!svK && !(svK.dead > 0) && contactGap(svK, b) < 30;
    const saveNow = c.phase === 'flight' && c.e.type === 'save' && svNear && (c.e.t - t < 0.6 || (c.s * b.x > L - 300 && Math.abs(b.y) < GW + 200)); // the keeper is on it: the save happens at contact
    if (c.phase === 'flight' && (t >= c.e.t || saveNow)) {
      if (c.e.type === 'save' && svNear) {
        const sv = c.saver;
        b.vx = -b.vx * rnd(0.25, 0.45); b.vy = b.vy * 0.3 + rnd(-1400, 1400); b.vz = rnd(300, 800);
        if (sv && !sv.dead) { sv.vz = Math.max(sv.vz, 300); sv.air = sv.z > 20 || sv.air; sv.v = 600; sv.rotT = 1.5; }
        this.ring(b.x, b.y, '#ffffff', 600); this.burst(b.x, b.y, '#ffffff', 12);
        this.lastTouch = sv;
      }
      this.flight = null;
      c.done = true; // goals keep flying into the net; misses carry on into the post/backboard
      if (c.e.type === 'goal') this.flight = c;
    }
  };

  /** Get a car to (x, y[, z]) within tLeft seconds. If its own driving won't make it, it is flown there on
   *  a hard boost (visibly, never faster than a car can go: 2300 uu/s): cars move continuously and never jump across the pitch. */
  Pitch.prototype.hurry = function (k, x, y, z, tLeft, h, slack, force) {
    if (!k || k.dead > 0 || k.pinned) return false; // one move per step
    const dx = x - k.x, dy = y - k.y, dz = z == null ? 0 : z - k.z, d = Math.hypot(dx, dy, dz);
    if (d <= (slack || 120)) return false;
    const need = d / Math.max(0.08, tLeft);
    const facing = Math.abs(wrap(Math.atan2(dy, dx) - k.hd)) < 0.5;
    if (!force && need < 1100 && (facing || tLeft > 1.2)) return false; // its own driving gets there
    const sp = clamp(Math.max(need * 1.05, k.v), 1400, 2300), step = Math.min(d, sp * h); // never faster than a car can go
    k.x += (dx / d) * step; k.y += (dy / d) * step; k.z = Math.max(17, k.z + (dz / d) * step);
    if (z == null && k.z > 17 && !k.wall) { k.hz = Math.min((k.hz || 0) + G * h, 1400); k.z = Math.max(17, k.z - k.hz * h); if (k.z <= 17) k.hz = 0; } else k.hz = 0; // no height asked: it comes down under gravity (never hovers)
    k.hd = wrap(k.hd + clamp(wrap(Math.atan2(dy, dx) - k.hd), -9 * h, 9 * h));
    k.v = sp; k.boosting = k.boost > 0; k.boost = Math.max(0, k.boost - 33.3 * h); k.pinned = true; if (k.flip && k.flip.kind === 'wave') k.flip = null; // a dodge in progress finishes its turn
    if (k.z > 22) {
      k.air = true; k.vz = 0;
      // holding height in the air is only possible on boost, nose up (a boost hover); without boost it drops
      if (z != null && Math.abs(dz) < 0.35 * d + 20 && k.z > 60) { if (k.boost > 0) { k.boosting = true; k.nose = 0.55; } else { k.hz = Math.min((k.hz || 0) + G * h, 1400); k.z = Math.max(17, k.z - k.hz * h); } }
    }
    return true;
  };

  /** Keep the play's actors on schedule: carrier on the ball, shooter at the shooting spot, keeper on the line. */
  Pitch.prototype.marks = function (c, t, h) {
    const b = this.ball;
    const carrier = c.passer || c.shooter;
    if (c.phase === 'carry' && carrier) {
      const [ux, uy] = norm(b.vx || c.s, b.vy);
      const gx = b.x - ux * 175, gy = b.y - uy * 175, gd = len(gx - carrier.x, gy - carrier.y); // nose on the ball (box contact as drawn)
      if (gd < 1000) this.hurry(carrier, gx, gy, null, gd / (len(b.vx, b.vy) + 2.5 * gd + 1), h, 60, true); // on the ball: stay on it
      else this.hurry(carrier, gx, gy, null, Math.max(0.35, (c.tPass - t) * 0.5), h, 260);
    }
    if (c.passer && (c.phase === 'carry' || c.phase === 'pass') && !(c.spotZ > 250 && c.tShot - t < clamp(c.spotZ / 750, 0.5, 1.35)))
      this.hurry(c.shooter, c.spot[0] - c.s * 220, c.spot[1], null, c.tShot - t, h, 260);
    if ((c.phase === 'bb' || c.phase === 'rebound') && c.tShot - t > clamp(c.spotZ / 750, 0.5, 1.35))
      this.hurry(c.shooter, c.spot[0] - c.s * 400, c.spot[1], null, c.tShot - t - 0.4, h, 300);
    if (c.mate && !c.mate.dead && (c.phase === 'shoot' || c.tShot - t < 1.4)) {
      const [vx, vy] = norm(c.target[0] - b.x, c.target[1] - b.y);
      this.hurry(c.mate, b.x - vx * 170 - vy * 140, b.y - vy * 170 + vx * 140, null, Math.max(0.1, (c.phase === 'shoot' ? this.shotDeadline(c) : c.tShot) - t), h, 100, true);
    }
    if (c.phase === 'shoot' && (c.kind !== 'airdribble' || c.ceil || c.lostAir)) {
      // line up behind the ball on the shot line and drive through it at speed (a real shot is a fast car meeting the ball)
      const [ux, uy] = norm(c.target[0] - b.x, c.target[1] - b.y), sh = c.shooter;
      const behind = sh ? (b.x - sh.x) * ux + (b.y - sh.y) * uy : 0; if (behind > 250) c.linedUp = true; else if (behind < 60) c.linedUp = false; const off = c.linedUp ? 185 : 420; // lined up behind it: the drawn nose onto the ball (hysteresis: no back-and-forth)
      if (this.hurry(sh, b.x - ux * off, b.y - uy * off, b.z > 220 ? b.z - 30 : null, Math.max(0.1, this.shotDeadline(c) - t), h, 15, true) && sh) {
        sh.v = Math.max(sh.v, 1700);
        if (c.variant === 'airroll' && sh.z > 60) { sh.rollDir = sh.rollDir || (Math.random() < 0.5 ? 1 : -1); sh.roll = (sh.roll || 0) + sh.rollDir * ROLL_RATE * h; } // directional air roll into the shot
        if (c.variant === 'wallshot' && Math.abs(sh.y) > W - 900 && sh.z > 40) { sh.wall = true; sh.air = false; } // takes it off the side wall
      }
    }
    const sv = c.saver;
    if (sv && !sv.dead && c.e.type === 'save') {
      // be where the shot arrives, a car length off the line, at its height
      const tz = c.target[2] > 200 ? c.target[2] - 60 : 17;
      this.hurry(sv, c.target[0] - c.s * 180, c.target[1], c.phase === 'flight' && c.e.t - t < 0.6 ? tz : null, c.e.t - t, h, 220);
    }
  };

  /** The ceiling shot, by real contact all the way: (A) the car drives up the side wall carrying the ball on its nose,
      (B) near the top it pops the ball off the wall toward the shooting spot (a real touch; the ball then flies under
      physics), carries on onto the ceiling upside down (that gives it its flip back), and (C) drops, rolls upright and
      flies to where the ball will really be; the shot itself waits for contact like any other. */
  Pitch.prototype.ceilingPlay = function (c, t, h) {
    const b = this.ball, k = c.shooter;
    if (!k || k.dead > 0) { c.phase = 'shoot'; c.lostAir = true; return; }
    const D = Math.max(0.6, c.tShot - c.aT0), u = clamp((t - c.aT0) / D, 0, 1), e3 = (q) => q * q * (3 - 2 * q);
    const side = c.wallSide || (c.wallSide = sgn(c.a0[1]) || 1);
    const UA = 0.42, UB = 0.62;
    // fly the car toward (gx, gy, gz) like a boosting car: velocity steered with an acceleration limit (no snapping)
    const fly = (gx, gy, gz, amax, gain) => {
      if (k.avx == null) { k.avx = Math.cos(k.hd) * k.v; k.avy = Math.sin(k.hd) * k.v; }
      k.vz = k.vz || 0;
      const dvx = (gx - k.x) * gain - k.avx, dvy = (gy - k.y) * gain - k.avy, dvz = (gz - k.z) * gain - k.vz;
      const dm = Math.hypot(dvx, dvy, dvz), am = amax * h, f = dm > am ? am / dm : 1;
      k.avx += dvx * f; k.avy += dvy * f; k.vz += dvz * f;
      const vt = Math.hypot(k.avx, k.avy, k.vz); if (vt > 2300) { const g2 = 2300 / vt; k.avx *= g2; k.avy *= g2; k.vz *= g2; }
      k.x += k.avx * h; k.y += k.avy * h; k.z = clamp(k.z + k.vz * h, 17, CEIL - 40);
      k.v = Math.hypot(k.avx, k.avy); k.pinned = true; k.adrib = true; k.flip = null; k.boosting = k.boost > 0; k.boost = Math.max(0, k.boost - BOOST_USE * 0.6 * h);
    };
    const toward = (ang, rate) => { k.hd = wrap(k.hd + clamp(wrap(ang - k.hd), -rate * h, rate * h)); };
    const st = c.cst || (c.cst = 'wall');
    const left = c.tShot - t;
    if (st === 'wall') {
      // (A) drive up the wall carrying the ball on the nose, at wall-driving pace, until high enough for the pop
      const gx = k.x + c.s * 600, gy = side * (W - RAMP), gz = Math.min(1500, k.z + 800);
      fly(gx, gy, gz, 4600, 3.2);
      if (!k.wall && Math.abs(k.y) > W - 900) tryWall(k); k.air = !k.wall; k.roll = 0; k.rollDir = 0; k.nose = null; // onto the wall only where it meets the curve
      toward(c.s > 0 ? 0 : Math.PI, 2.5);
      const sp = surfaceOf(k, CV) || { x: k.x, y: k.y, z: k.z + 17 * (CV - 1), ny: 0, nz: 1, a: 0 }; // the car as it sits on the ramp / wall
      const rr = HZ + RB + 2, ff = OFFX + 25, fz = Math.sin(k.hd) * sp.ny * -side; // the nose's climb up the curve
      const tx = sp.x + Math.cos(k.hd) * ff, ty = sp.y + Math.sin(k.hd) * ff * sp.nz + sp.ny * rr, tz = sp.z + fz * ff + sp.nz * rr;
      const dr = Math.max(0, 1 - BALL_DRAG * h);
      b.vx = ((tx - b.x) / h) / dr; b.vy = ((ty - b.y) / h) / dr; b.vz = ((Math.max(BR, tz) - b.z) / h + G * h) / dr;
      if (k.z >= 1150 || left < 1.3) {
        // (B) the pop: a real touch off the wall. With time for the ceiling: a soft pop that hangs under it;
        // without: straight out toward the shooting spot and the car chases it like any aerial
        if (left >= 1.3) { b.vx = (k.avx || 0) * 0.6; b.vy = -side * 450; b.vz = 380; c.cst = 'ceil'; c.cT = t; }
        else { launch(b, c.spot[0], c.spot[1], c.spotZ, Math.max(0.5, left)); capLift(b); c.cst = 'drop'; c.lostAir = true; }
        this.lastTouch = k; this.ring(b.x, b.y, 'rgba(255,255,255,0.6)', 260);
      }
      return;
    }
    if (st === 'ceil') {
      // onto the ceiling, upside down, above where the ball is drifting
      const q = Math.min(1, (t - c.cT) / 0.35);
      fly(b.x + (b.vx || 0) * 0.3, b.y + (b.vy || 0) * 0.3, CEIL - 40, 4200, 4);
      k.wall = false; k.air = true; k.roll = Math.PI * e3(q); k.rollDir = 0; k.nose = null;
      if (k.z > CEIL - 120 && !c.didCeil) { c.didCeil = true; k.hasFlip = true; this.fx.push({ k: 'txt', car: k, text: 'CEILING', life: 0, max: 1, delay: 0 }); }
      if ((c.didCeil && t - c.cT > 0.45) || left < 1.0) { c.cst = 'drop'; c.dT = t; }
      return;
    }
    // (C) drop off, roll upright and fly onto the ball where it will be; the shot is made at contact
    const q = Math.min(1, (t - (c.dT || t)) / 0.35);
    const look = clamp(Math.hypot(b.x - k.x, b.y - k.y, b.z - k.z) / 1400, 0.1, 0.9);
    const P = predictBall(b, look + 0.05, 0.05), pt = P[Math.min(P.length - 1, Math.max(0, Math.round(look / 0.05) - 1))] || [0, b.x, b.y, b.z];
    const [dx, dy] = norm(c.target[0] - pt[1], c.target[1] - pt[2]);
    fly(pt[1] - dx * 150, pt[2] - dy * 150, Math.max(17, pt[3] - 30), 2800, 4);
    k.wall = false; k.air = true; k.roll = Math.PI * (1 - e3(q)); k.rollDir = 0;
    toward(Math.atan2(pt[2] - k.y, pt[1] - k.x), 3.5);
    k.nose = clamp(Math.atan2(k.vz || 0, Math.max(300, k.v)), -0.8, 0.9);
    if (contactGap(k, b) < 15 || left < 0) c.phase = 'shoot'; // contact: the shot goes now (or the shot is due: it waits for contact)
  };

  Pitch.prototype.near = function (k) { const b = this.ball; return !!k && k.dead <= 0 && Math.hypot(k.x - b.x, k.y - b.y, k.z + 40 - b.z) < 330; };
  /** Latest moment a shot can still be struck and reach its target at a believable speed (≤ ~215 km/h). */
  Pitch.prototype.shotDeadline = function (c) { return c.e.t - Math.max(0.25, d3(this.ball, c.target) / 6000); };

  Pitch.prototype.isActor = function (k) { const c = this.cur; return !!c && (k === c.shooter || k === c.passer || k === c.saver); };

  /** A car strikes the ball: put it on the ball for the hit, facing where the ball goes. */
  Pitch.prototype.strike = function (k, b) {
    if (!k || k.dead) return;
    const [hx, hy] = norm(b.vx, b.vy);
    k.v = Math.max(k.v, 1500);
    if (b.z > 260 && k.z > 40) { k.vz = 200; k.air = true; }
    k.rotT = rnd(2.5, 3.8); k.cd = 0.8; k.dribbles = 0;
    if (k.z < 40) this.dodge(k, this.flipKind(k, b), this.flipSide(k, b));
    this.lastTouch = k;
  };

  /** Leaving the ground: dust puff, a little stretch, maybe an air roll, and a second-jump puff on aerials. */
  Pitch.prototype.takeoff = function (k) {
    k.jumpT = 0.16; k.roll = 0;
    const r = Math.random();
    k.rollDir = r < 0.1 ? 0 : (r < 0.55 ? 1 : -1) * rnd(0.55, 1); // pros air roll (directional) on nearly every aerial
    k.tornado = !k.pinned && k.vz > 600 && Math.random() < 0.008; k.spin = 0;
    this.fx.push({ k: 'ring', x: k.x, y: k.y, z: 0, color: 'rgba(255,255,255,0.45)', r: 300, life: 0, max: 0.4, delay: 0 });
    if (k.vz > 700 || k.pinned) k.dj = 0.14;
  };

  /** All four wheels on the ball in mid-air: the car gets its flip back. */
  Pitch.prototype.flipReset = function (k) {
    k.hasFlip = true;
    this.fx.push({ k: 'wh', car: k, life: 0, max: 0.55, delay: 0 });
    this.fx.push({ k: 'txt', car: k, text: 'FLIP RESET', life: 0, max: 1.3, delay: 0 });
    this.ring(k.x, k.y, '#ffffff', 420);
  };

  /** Front flip when the ball goes where the car points, side/diagonal flip when it goes off at an angle. */
  Pitch.prototype.flipKind = function (k, b) { const a = Math.abs(wrap(Math.atan2(b.vy, b.vx) - k.hd)); return a < 0.35 ? 'front' : a < 1.1 ? 'diag' : 'side'; };
  Pitch.prototype.flipSide = function (k, b) { return sgn(wrap(Math.atan2(b.vy, b.vx) - k.hd)); };

  /** Dodges: front/diagonal/side flips (+500 uu/s), speed flips and half-flips (180° turn-around). */
  Pitch.prototype.dodge = function (k, kind, side) {
    if (k.flip || k.dead > 0 || k.wall) return;
    const dur = kind === 'half' ? 0.85 : kind === 'speed' ? 0.75 : kind === 'wave' ? 0.28 : 1.35; // RL (replays): 5.5 rad/s for ~0.67 s, then the spin dies away; ~1.3 s for the whole flip
    if (kind === 'wave') this.fx.push({ k: 'ring', x: k.x, y: k.y, z: 0, color: 'rgba(255,255,255,0.5)', r: 260, life: 0, max: 0.35, delay: 0 });
    k.flip = { kind, t: 0, dur, side: side || (Math.random() < 0.5 ? -1 : 1), hd0: k.hd };
    if (kind !== 'wave' && k.z <= 18) { k.vz = Math.max(k.vz || 0, 340); k.z = 18.5; k.air = true; } // a real dodge: jump, then flip (lands ~1 s later)
    k.flipCd = kind === 'half' ? 1.2 : kind === 'wave' ? 0.05 : 1.6;
    if (kind === 'half') { k.hd = wrap(k.hd + Math.PI); k.v = 350; }
    else k.v = Math.min(2300, k.v + (kind === 'speed' ? 600 : kind === 'side' ? 380 : kind === 'wave' ? 480 : 500));
  };

  /** Both first men arrive together: the ball squirts out of the 50/50 and both cars bounce off. */
  Pitch.prototype.fifty = function (a, o) {
    const b = this.ball;
    // the ball is squeezed between the two cars: each pushes it along its own contact line (as drawn), and what is left
    // squirts out the side or pops up - whoever hits it harder wins the 50/50
    [a, o].forEach((k) => { this.dodge(k, 'front'); });
    let vx = b.vx * 0.3, vy = b.vy * 0.3, vz = b.vz * 0.3;
    [a, o].forEach((k) => {
      const n = contactNormal(k, b), ks = Math.max(400, k.v) * rnd(0.8, 1.2);
      vx += n[0] * ks; vy += n[1] * ks; vz += n[2] * ks;
    });
    const h = Math.hypot(vx, vy); if (h < 400) { const [px, py] = norm(-(o.y - a.y), o.x - a.x), sg = Math.random() < 0.5 ? 1 : -1; vx += px * sg * rnd(400, 900); vy += py * sg * rnd(400, 900); }
    b.vx = vx; b.vy = vy; b.vz = Math.max(vz, 0) + rnd(250, 700); capLift(b);
    [a, o].forEach((k) => { k.v = rnd(150, 450); k.cd = 0.6; k.rotT = rnd(0.6, 1.6); k.dribbles = 0; });
    this.ring(b.x, b.y, '#ffffff', 700); this.burst(b.x, b.y, '#ffffff', 10);
    this.lastTouch = Math.random() < 0.5 ? a : o;
  };

  Pitch.prototype.stage = function (e, t) {
    const s = e.side === 'A' ? 1 : -1; // attacking direction
    const b = this.ball;
    const kmh = e.speed || rnd(80, 120);
    let v = clamp(kmh / 0.036, 1900, 5000);
    const avail = e.t - t;
    const alive = (k, side) => (k && k.dead <= 0 ? k : this.cars.filter((q) => q.side === side && q.dead <= 0).sort((p, q) => len(p.x - b.x, p.y - b.y) - len(q.x - b.x, q.y - b.y))[0] || k);
    const shooter = alive(this.carFor(e.side, e.shooter || e.scorer), e.side);
    const mates = this.cars.filter((k) => k.side === e.side && k !== shooter);
    let passer = null;
    if (e.assist) passer = this.carFor(e.side, e.assist);
    else if (Math.random() < 0.4) passer = mates[Math.floor(Math.random() * mates.length)];
    if (passer && passer.dead > 0) passer = null;
    if (passer === shooter) passer = null;
    // outcome target
    let target;
    if (e.type === 'goal') target = [s * (L + BR + 120), rnd(-GW * 0.78, GW * 0.78), rnd(BR, GH - 140)];
    else if (e.type === 'save') target = [s * (L - 240), rnd(-GW * 0.75, GW * 0.75), rnd(BR, GH - 160)]; // met in front of the line, never behind it
    else if (Math.random() < 0.5) target = [s * (L - BR), rnd(-GW, GW), rnd(GH + 150, GH + 600)]; // off the backboard
    else target = [s * (L - BR), sgn(rnd(-1, 1)) * rnd(GW + 120, GW + 900), rnd(BR, 500)]; // wide of the post
    // how the shot is made
    // rare mechanics: a ceiling shot is a long wall-to-ceiling air play
    // a goal that already has a style (watched before, or picked for the goal of the tournament) is played that way
    const ST = e.style ? STYLES[e.style] : null;
    if (ST && ST.pass && !passer) passer = mates.filter((k) => k.dead <= 0)[0] || null;
    if (ST && !ST.pass && ST.kind !== 'teampinch') passer = null;
    const ceiling = ST ? !!ST.ceiling : Math.random() < 0.16;
    const airDur = ceiling ? rnd(3.1, 3.7) : rnd(1.3, 2.4); // a real ceiling shot takes ~3-3.5 s
    let kind, variant = ST ? ST.variant || null : null;
    const r = Math.random();
    if (ST) kind = ST.kind;
    else if ((!passer || (!e.assist && Math.random() < 0.5)) && avail > airDur + 1.2 && Math.random() < (e.type === 'goal' ? 0.75 : 0.62)) { kind = 'airdribble'; passer = null; }
    else if (passer) kind = r < 0.03 && avail > 2.5 ? 'teampinch' : r < 0.66 ? 'redirect' : 'pass';
    else {
      // solo finishes: pinches, double taps, chips and a wide range of struck shots
      kind = r < 0.11 ? 'pinch' : r < 0.29 ? 'doubletap' : r < 0.36 ? 'chip' : 'power';
      if (kind === 'pinch' && Math.random() < 0.35) variant = 'cornerpinch';
      if (kind === 'power') { const r2 = Math.random(); variant = r2 < 0.08 ? 'wallshot' : r2 < 0.14 ? 'longrange' : r2 < 0.44 ? 'aerial' : r2 < 0.62 ? 'airroll' : r2 < 0.76 ? 'doublejump' : r2 < 0.81 ? 'speedflip' : null; }
    }
    const wing = sgn(b.y || rnd(-1, 1));
    let spot = [s * rnd(L - 3000, L - 1300), rnd(-1500, 1500)], spotZ = BR;
    let kuxir = false, mate = null;
    if (kind === 'teampinch') { mate = passer; passer = null; kind = 'pass'; v = rnd(5200, 6000); spot = [s * rnd(L - 3200, L - 1800), rnd(-1500, 1500)]; } // two teammates hit it at once
    if (kind === 'pinch') { kuxir = ST ? !!ST.kuxir : Math.random() < 0.15; spot = [s * rnd(L - 2700, L - 1300), wing * (W - BR - 20)]; spotZ = kuxir ? rnd(250, 450) : rnd(BR, 260); v = kuxir ? rnd(5400, 6000) : rnd(4400, 5600); }
    else if (kind === 'doubletap') { spot = [s * rnd(L - 1500, L - 950), rnd(-650, 650)]; spotZ = rnd(450, 1000); v = clamp(v, 2600, 4600); }
    else if (kind === 'redirect') { spot = [s * rnd(L - 2200, L - 1000), rnd(-1200, 1200)]; spotZ = rnd(420, 1250); v = clamp(v * 1.1, 2700, 5200); }
    else if (kind === 'chip') { spot = [s * rnd(L - 3700, L - 2500), rnd(-1800, 1800)]; v = rnd(1500, 2100); if (e.type !== 'shot') target[2] = Math.max(target[2], rnd(380, GH - 120)); }
    else if (kind === 'airdribble') spotZ = rnd(500, 1250);
    else if (kind === 'power' && !variant && (ST ? ST.variant === undefined && e.style === 'halfvolley' : Math.random() < 0.45)) spotZ = rnd(260, 560); // half-volley
    if (variant === 'wallshot') { spot = [s * rnd(L - 2700, L - 1300), wing * (W - 320)]; spotZ = rnd(380, 820); }
    else if (variant === 'longrange') { spot = [s * rnd(-800, 1300), rnd(-2000, 2000)]; spotZ = Math.random() < 0.5 ? BR : rnd(200, 420); v = rnd(4800, 5900); }
    else if (variant === 'aerial' || variant === 'airroll') { spot = [s * rnd(L - 2600, L - 1100), rnd(-1300, 1300)]; spotZ = rnd(620, 1200); }
    else if (variant === 'doublejump') spotZ = rnd(380, 560);
    else if (variant === 'speedflip') { spotZ = BR; v = Math.max(v, 4300); }
    else if (variant === 'cornerpinch') { spot = [s * rnd(L - 1400, L - 800), wing * (W - BR - 20)]; spotZ = rnd(BR, 220); v = rnd(4600, 5800); }
    const defSide = e.side === 'A' ? 'B' : 'A';
    const saver = e.type === 'save' ? alive(this.carFor(defSide, e.saver), defSide) : null;
    let shooterV = shooter; // the car that is shown taking the shot
    let flightT, tShot, tPass, tBB, bb, carryTo, wall;
    const build = () => {
      flightT = len(target[0] - spot[0], target[1] - spot[1]) / v;
      // not enough time to build the play: fall back to a quick shot / rebound
      if ((passer && avail < flightT + 1.6) || (kind === 'doubletap' && avail < flightT + 2.4)) { passer = null; if (kind !== 'airdribble') { kind = 'power'; spotZ = Math.min(spotZ, 480); } }
      if (kind === 'airdribble' && avail < flightT + airDur + 0.6) { kind = 'power'; spotZ = BR; }
      tShot = e.t - flightT;
      tPass = passer ? tShot - rnd(0.9, 1.4) : tShot; tBB = 0; bb = null;
      if (kind === 'doubletap') {
        // first hit onto the backboard, it comes back off the wall, second touch redirects it in
        tBB = tShot - rnd(0.55, 0.8); tPass = tBB - rnd(0.7, 0.95);
        bb = [s * (L - BR - 5), clamp(spot[1] * 1.3 + rnd(-300, 300), -1500, 1500), rnd(GH + 180, GH + 650)];
      }
      carryTo = passer ? [s * rnd(L - 3200, L - 1600), wing * rnd(2300, 3300)] : spot;
      if (kind === 'doubletap') carryTo = [s * rnd(L - 3300, L - 2400), rnd(-1200, 1200)];
      wall = false;
      if (kind === 'airdribble') {
        wall = Math.random() < 0.4;
        const back = airDur * rnd(1000, 1250);
        carryTo = wall ? [s * clamp(spot[0] * s - back * 0.8, -L + 1500, L - 1600), sgn(spot[1] || b.y || 1) * (W - 260)]
          : [s * clamp(spot[0] * s - back, -L + 1500, L - 1600), clamp(spot[1] * 0.6 + rnd(-500, 500), -2600, 2600)];
      }
      // when the ball's first toucher must be on it, and where the ball is heading meanwhile
      const tFirst = (kind === 'airdribble' ? tShot - airDur : tPass) - t;
      return tFirst;
    };
    // can the cars actually get there? (a boosting car covers ~2600 uu/s with turns; the ball also comes toward them)
    const REACH = 2600;
    const tTo = (k, x, y) => (k ? len(k.x - x, k.y - y) / REACH : 99);
    const nearest = (ex) => mates.concat([shooter]).filter((k) => k.dead <= 0 && !ex.includes(k)).sort((p, q) => tTo(p, b.x, b.y) - tTo(q, b.x, b.y))[0];
    let tFirst = build();
    const first = () => passer || shooterV;
    if (tTo(first(), b.x, b.y) > tFirst + 0.15) {
      if (passer) {
        const n = nearest([shooterV]);
        if (n && tTo(n, b.x, b.y) <= tFirst + 0.15) passer = n; else { passer = null; kind = 'power'; spotZ = Math.min(spotZ, 480); }
      } else {
        const n = nearest([shooterV]);
        if (n && tTo(n, b.x, b.y) <= tFirst + 0.6 && avail > 2.2) { passer = n; kind = 'pass'; spotZ = BR; } // a teammate on the ball sets the shooter up
      }
      tFirst = build();
      if (tTo(first(), b.x, b.y) > tFirst + 0.15) { const n = nearest([]); if (n) { if (passer && n !== shooterV) passer = n; else { shooterV = n; passer = null; } } tFirst = build(); }
    }
    // the receiver of a pass must reach the shooting spot: bring the spot to them if needed
    if (passer && tTo(shooterV, spot[0], spot[1]) > tShot - t - 0.2) {
      spot = [clamp(shooterV.x + s * 700, -L + 900, L - 900), clamp(shooterV.y * 0.85, -W + 900, W - 900)];
      tFirst = build();
      if (passer && tTo(passer, b.x, b.y) > tFirst + 0.3) passer = null, kind = 'power', build();
    }
    const hood = (kind === 'power' || kind === 'chip') && !variant && tShot - t > 1.6 && (ST ? !!ST.hood : Math.random() < 0.35);
    const isCeil = kind === 'airdribble' && ceiling; // played by real contact: see ceilingPlay
    if (isCeil) { wall = true; carryTo = [s * clamp(spot[0] * s - 2200, -L + 1500, L - 2600), wing * (W - 260)]; }
    const reset = kind === 'airdribble' && !isCeil && airDur > 1.3 && (ST ? !!ST.reset : Math.random() < 0.3);
    // flick off a hood dribble: mostly a plain flick, now and then a musty / 180 / breezi
    const fr = Math.random();
    const flick = hood ? (ST && ST.flick !== undefined ? ST.flick : fr < 0.12 ? 'musty' : fr < 0.22 ? 'r180' : fr < 0.32 ? 'breezi' : null) : null;
    if (mate && mate.dead > 0) mate = null;
    this.cur = { e, s, kind, variant, spot, spotZ, target, shooter: shooterV, passer, saver, tShot, tPass, tBB, bb, carryTo, phase: tShot - t < 0.25 ? 'shoot' : 'carry', hood, airDrib: kind === 'airdribble', airDur, wall, tLift: tShot - airDur, reset, resetU: rnd(0.4, 0.6), ceil: isCeil, flick, kuxir, mate };
  };

  /* ================= free play: where each car wants to be ================= */
  Pitch.prototype.plan = function (t) {
    const b = this.ball, c = this.cur;
    const out = new Map();
    const reach = (k) => {
      // time-ish to the ball, punishing cars on the wrong side of it and cars rotating out
      const s = k.s;
      return len(b.x - k.x, b.y - k.y) / 1500 + (s * (k.x - b.x) > 200 ? 1.1 : 0) + (k.rotT > 0 ? 3 : 0) + (k.dead > 0 ? 9 : 0);
    };
    const first = {};
    ['A', 'B'].forEach((side) => {
      const team = this.cars.filter((k) => k.side === side);
      const order = team.slice().sort((p, q) => reach(p) - reach(q));
      // hysteresis: keep the current first man unless a teammate is clearly better placed
      const prev = this['first' + side];
      let f = order[0];
      if (prev && !prev.dead && prev.rotT <= 0 && reach(prev) < reach(f) + 0.35) f = prev;
      this['first' + side] = f;
      first[side] = { f, order, r: reach(f) };
    });
    ['A', 'B'].forEach((side) => {
      const s = side === 'A' ? 1 : -1;
      const own = -s * L, opp = s * L;
      const F = first[side], O = first[side === 'A' ? 'B' : 'A'];
      const depth = s * b.x; // >0: ball in the opponent half
      const atk = c && c.e.side === side, def = c && c.e.side !== side;
      const f = F.f;
      // challenge, or shadow (stay goal-side) when the opponent will clearly get there first
      const team1 = F.order.length === 1;
      const oF = O.f, oD = oF ? Math.hypot(oF.x - b.x, oF.y - b.y) : 1e9, fD = Math.hypot(f.x - b.x, f.y - b.y), fGoalSide = s * (f.x - b.x) < -150;
      if (team1 && !atk && s * (f.x - b.x) > 400 && oD < 1500 && depth < L / 2) {
        // 1v1: beaten to the ball and caught ahead of it - nobody else is back, so recover to the back post (no chasing)
        const bp = -sgn(b.y || 1), tx2 = own + s * 650, ty2 = bp * 650;
        out.set(f, { x: tx2, y: ty2, boost: len(tx2 - f.x, ty2 - f.y) > 900, role: 3, hold: true });
      } else if (!def && !atk && fGoalSide && oD < 650 && fD < 1500 && fD > 200) {
        // challenge on the touch: the attacker is about to play it, the goal-side defender steps in (the 50/50)
        out.set(f, { x: b.x, y: b.y, boost: true, role: 1 });
      } else if (!def && (atk || F.r < O.r + 0.8 || depth > 1500)) {
        // meet the ball where it can first be reached on its path
        if (!this._path || this._pathT !== t) { this._path = predictBall(b, 2.6, 0.1); this._pathT = t; }
        const ic = (f.icpt = intercept(f, this._path));
        const px = clamp(ic.x, -L + 200, L - 200), py = clamp(ic.y, -W + 200, W - 200);
        const [ax, ay] = norm(opp - px, -py * 0.5);
        const behind = s * (f.x - px) < -120;
        out.set(f, behind ? { x: px + ax * 300, y: py + ay * 300, boost: len(px - f.x, py - f.y) > 900 || depth < 0, role: 1 }
          : { x: px - ax * 700 + -ay * 500 * sgn(f.y - py), y: py - ay * 700 + ax * 500 * sgn(f.y - py), boost: true, role: 1 });
      } else {
        const [gx, gy] = norm(own - b.x, -b.y);
        const sd = team1 ? 950 : 1000; // shadow close enough to challenge the moment the attacker touches it (50/50s, like real play)
        out.set(f, { x: b.x + gx * sd, y: b.y + gy * sd, boost: len(b.x + gx * sd - f.x, b.y + gy * sd - f.y) > 1800, role: 1 });
      }
      const rest = F.order.filter((k) => k !== f && !(k.dead > 0));
      // rotation in RLCS: one challenges, one supports, one is always goal-side. The last man is whoever is nearest
      // our own net (not whoever is slowest to the ball), and nobody leaves the net empty while the ball is in our half
      const goalSide = (k) => s * (k.x - b.x) < -400; // between the ball and our net
      const byDepth = rest.slice().sort((p1, p2) => s * p1.x - s * p2.x);
      const last = byDepth[0], sup = byDepth.length > 1 ? byDepth[1] : null;
      const danger = depth < -L / 6 || (s * b.vx < -700 && depth < L / 3); // ball in our end, or coming at us fast // ball in our end, or coming at us fast
      const netX = own + s * 520, netY = clamp(b.y * 0.4, -GW + 150, GW - 150);
      const toNet = (k, role) => {
        // holding the net: with low boost and no shot coming, refill from the small pads around the goal
        const hot = depth < -L / 2 || (s * b.vx < -1200 && depth < 0);
        if (k.boost < 55 && !hot && s * (k.x - own) < 1500) {
          const p = this.pads.filter((q) => !q.big && q.t <= 0 && len(q.x - netX, q.y - netY) < 1500).sort((p1, p2) => len(p1.x - k.x, p1.y - k.y) - len(p2.x - k.x, p2.y - k.y))[0];
          if (p) { out.set(k, { x: p.x, y: p.y, boost: false, role }); return; }
        }
        out.set(k, { x: netX, y: netY, boost: len(netX - k.x, netY - k.y) > 600 && k.boost > 8, role, hold: true });
      };
      rest.forEach((k) => {
        const covered = rest.some((m) => m !== k && goalSide(m) && (m.rotT <= 0 || s * (m.x - own) < 2500));
        if (k.rotT > 0) {
          // rotate out: back post, through the boost on the way, unless the net needs it now
          if (danger && !covered) { toNet(k, 4); return; }
          const far = -sgn(b.y || 1);
          const pad = this.pads.find((p) => p.big && p.t <= 0 && s * p.x < 0 && sgn(p.y) === far);
          if (k.boost < 60 && pad && (covered || !danger)) out.set(k, { x: pad.x, y: pad.y, boost: false, role: 4 }); // the back-post corner boost is on the way home
          else { const tx = clamp(Math.min(s * b.x - 3000, L - 1300) * s, -L + 900, L - 900), ty = far * (Math.abs(tx - k.x) > 1200 ? W - 240 : 2400); /* long rotations run along the side wall */ out.set(k, { x: tx, y: ty, boost: k.boost > 20 && len(tx - k.x, ty - k.y) > 1000, role: 4 }); }
          return;
        }
        const netHeld = last && s * (last.x - own) < 1600;
        if (k.boost < (k === last ? 30 : 60) && (k !== last || (depth > 0 && covered)) && !(danger && !netHeld)) { // the last man never leaves the net for boost
          const pads = this.pads.filter((p) => p.big && p.t <= 0 && s * (p.x - k.x) < 800 && (danger ? s * p.x < 0 : true));
          if (pads.length) { const p = pads.sort((p1, p2) => len(p1.x - k.x, p1.y - k.y) - len(p2.x - k.x, p2.y - k.y))[0]; out.set(k, { x: p.x, y: p.y, boost: false, role: 5 }); return; }
        }
        if (k === sup) {
          // second man: ready for the next touch, goal-side of the ball and across from the challenger
          const sx = depth > 0 ? b.x - s * 1900 : b.x - s * 2300;
          const tx = clamp(sx, -L + 1100, L - 1500);
          // on offense the support holds the far-side wall (wide for the pass and the wall play, as top teams do);
          // in our half it tucks in between the ball and the net
          const far2 = -sgn(b.y || f.y || 1), wide = clamp((depth + 600) / 1800, 0, 1);
          const tIn = -b.y * 0.45 + (f.y - b.y) * -0.3, ty = clamp(tIn + (far2 * (W - 260) - tIn) * wide, -(W - 260), W - 260);
          out.set(k, { x: tx, y: ty, boost: k.boost > 15 && len(tx - k.x, ty - k.y) > 650, role: 2 });
        } else {
          // last man: in the net when the ball is in our end, otherwise deep between the ball and the net
          if (danger) { toNet(k, 3); return; }
          let tx = b.x - s * (depth < L / 3 ? 4700 : 4200);
          if (s * (tx - own) < 800) tx = own + s * 800;
          const ty = clamp(b.y * 0.3, -1500, 1500);
          out.set(k, { x: clamp(tx, -L + 600, L - 600), y: ty, boost: k.boost > 25 && len(tx - k.x, ty - k.y) > 1000, role: 3 });
        }
      });
      // nobody goal-side (all caught upfield): the deepest player turns back for the net at once
      if (!def && rest.length && !rest.some(goalSide) && !goalSide(f)) { const back = byDepth[0]; if (back && back.rotT <= 0 && depth < L / 3) toNet(back, 3); }
    });
    // directed plays override the free-play plan
    if (c) {
      const b2 = this.ball;
      const sh = c.shooter, ps = c.passer, sv = c.saver;
      if (c.phase === 'carry') {
        const carrier = ps || sh;
        const [ux, uy] = norm(b2.vx || c.s, b2.vy);
        const off = c.onHood ? 30 : 200; // under the ball when it sits on the hood
        out.set(carrier, { x: b2.x - ux * off, y: b2.y - uy * off, boost: true, role: 1, carry: true });
        if (ps) out.set(sh, { x: c.spot[0] - c.s * 900, y: c.spot[1] * 0.7, boost: true, role: 2 });
      } else if (c.phase === 'pass' || c.phase === 'bb' || c.phase === 'rebound') {
        out.set(sh, { x: c.spot[0] - c.s * 220, y: c.spot[1], boost: true, role: 1, arriveBy: c.tShot });
      }
      if (sv && !sv.dead && c.e.type === 'save') {
        const own = c.s * L;
        const gy = clamp(c.phase === 'flight' ? b2.y + (b2.vy / (Math.abs(b2.vx) || 1)) * Math.abs(own - b2.x) : b2.y * 0.25, -GW + 100, GW - 100);
        out.set(sv, { x: own - c.s * 250, y: gy, boost: true, role: 6 });
      }
      // the defending team's challenger steps up and gets beaten
      const dside = c.e.side === 'A' ? 'B' : 'A';
      const dfirst = this['first' + dside];
      if (dfirst && dfirst !== sv && c.phase !== 'flight') {
        const carrier = c.phase === 'carry' ? (ps || sh) : sh;
        out.set(dfirst, { x: carrier.x + c.s * 500, y: carrier.y + (carrier.y > 0 ? -300 : 300), boost: true, role: 1 });
      }
    }
    // kickoff routes
    if (this.kickT < 2.5) {
      this.cars.forEach((k) => {
        if (k.kick === 'go' && this.kickT < 2.5 && !this.kicked) out.set(k, { x: 0, y: 0, boost: true, role: 1 });
        else if (k.kick === 'cheat' && this.kickT < 2.5) out.set(k, { x: -k.s * 2000, y: k.y * 0.3, boost: true, role: 2 });
        else if (k.kick === 'boost' && this.kickT < 2.5) { const p = this.pads.find((p) => p.big && sgn(p.x) === -k.s && sgn(p.y) === sgn(k.y || 1)); if (p) out.set(k, { x: p.x, y: p.y, boost: true, role: 5 }); }
      });
    }
    return out;
  };

  /* ---------- car physics: throttle, boost, RL turning radius, powerslides ---------- */
  Pitch.prototype.drive = function (k, tg, h) {
    let tx = tg ? tg.x : k.x + Math.cos(k.hd) * 400, ty = tg ? tg.y : k.y + Math.sin(k.hd) * 400;
    if (k.demoOn && !k.demoOn.dead) { tx = k.demoOn.x; ty = k.demoOn.y; tg = { boost: true }; }
    // long runs down the side of the field go up onto the side wall, as players do (they keep speed and see the play)
    if (tg && !tg.carry && !tg.arriveBy && tg.role !== 1 && k.z <= 20 && Math.abs(k.y) > W - 1300 && Math.abs(tx - k.x) > 1600 && sgn(ty) === sgn(k.y) && Math.abs(ty) > W - 2600 && k.v > 700) ty = sgn(k.y) * (W - 150);
    // pros route through small pads: a ready pad roughly on the way (a small detour) is driven over
    if (tg && !tg.carry && !tg.arriveBy && k.z <= 20 && !k.wall && k.boost < 88) {
      const dt0 = len(tx - k.x, ty - k.y), a0 = Math.atan2(ty - k.y, tx - k.x), tol = tg.role === 1 ? 0.3 : 0.6;
      if (dt0 > 450) {
        let best = null, bd = 1e9;
        for (const p of this.pads) {
          if (p.t > 0 || (p.big && (k.boost > 70 || tg.role === 1))) continue;
          const dp = len(p.x - k.x, p.y - k.y);
          if (dp < 60 || dp > Math.min(p.big ? 1500 : 1200, dt0 + 200) || dp >= bd) continue;
          if (Math.abs(wrap(Math.atan2(p.y - k.y, p.x - k.x) - a0)) < (p.big ? 0.75 : tol)) { best = p; bd = p.big ? dp * 0.5 : dp; }
        }
        if (best) { tx = best.x; ty = best.y; tg = Object.assign({}, tg, { viaPad: true }); }
      }
    }
    // the last metres to the ball: the nose goes onto it (replays: ~53% of touches are made with the front of the car,
    // and players dodge into it ~40% of the time, the nose coming down through the ball)
    const bl = this.ball;
    if (tg && tg.role === 1 && !tg.carry && k.z <= 20 && !k.wall && !k.flip) {
      const hb = len(bl.x - k.x, bl.y - k.y), tA = hb / Math.max(900, k.v + 300);
      const ax = bl.x + bl.vx * tA, ay = bl.y + bl.vy * tA, aErr = Math.abs(wrap(Math.atan2(ay - k.y, ax - k.x) - k.hd));
      if (hb < 700 && bl.z < 320 && aErr < 1.7) {
        // through the middle of the ball, a touch toward where the player wants it to go
        const [gx, gy] = norm(tx - ax, ty - ay), w = clamp((hb - 150) / 550, 0, 1);
        tx = ax - gx * 60 * w; ty = ay - gy * 60 * w;
        const closing = (Math.cos(k.hd) * k.v - bl.vx) * (bl.x - k.x) / Math.max(1, hb) + (Math.sin(k.hd) * k.v - bl.vy) * (bl.y - k.y) / Math.max(1, hb);
        if (!k.dodgeBall && hb < 330 && hb > 170 && closing > 700 && aErr < 0.5 && k.flipCd <= 0 && bl.z < 330 && Math.random() < (bl.z > 200 ? 0.85 : 0.5)) { k.dodgeBall = true; this.dodge(k, aErr < 0.2 ? 'front' : 'diag', sgn(wrap(Math.atan2(ay - k.y, ax - k.x) - k.hd)) || 1); }
      }
      if (hb > 900) k.dodgeBall = false;
    }
    const dx = tx - k.x, dy = ty - k.y, d = len(dx, dy);
    const err = wrap(Math.atan2(dy, dx) - k.hd);
    let want = 1410;
    const canBoost = tg && k.boost > 0 && (tg.boost || (k.boost > 12 && len(tx - k.x, ty - k.y) > 500 && tg.role !== 5)); // RLCS players boost freely to get into position (~440 boost/min)
    if (canBoost) want = tg.role === 1 || tg.carry || tg.arriveBy || (d > 1800 && k.boost > 30) ? 2300 : 2200; // short rotations feather boost just under supersonic; long ones with boost to spare go supersonic, like pros
    if (!tg) want = 0;
    if (d < 700 && !(tg && (tg.carry || tg.viaPad))) want = Math.min(want, tg && tg.hold ? d * 1.6 + 150 : d * 2.2 + (tg && tg.role === 1 ? 1100 : 750)); // RLCS: slow (<1400) only ~44% of the time - positions are taken on the move // pros arrive at speed and keep moving (and drive straight over pads)
    if (tg && tg.carry) want = Math.min(want, len(this.ball.vx, this.ball.vy) + 250);
    if (Math.abs(err) > 1.25 && d < 2600) want = Math.min(want, 650 + d * 0.15);
    // dodges: half-flip to turn around, speed-flip on the kickoff, front flips for speed on long runs without boost
    if (!k.flip && k.z <= 18 && !k.air && !k.wall && k.flipCd <= 0 && tg) {
      const bd = len(this.ball.x - k.x, this.ball.y - k.y);
      if (k.kick === 'go' && !k.kickFlip && bd < 1900 && k.v > 1000) { k.kickFlip = true; this.dodge(k, 'speed', sgn(k.y || 1)); }
      else if (Math.abs(err) > 2.5 && k.v < 800 && d > 1100) this.dodge(k, 'half');
      else if (!tg.carry && d > 1500 && Math.abs(err) < 0.2 && k.v > 500 && k.v < 1300 && Math.random() < h * 0.01) { this.dodge(k, 'wave'); if (Math.random() < 0.3) k.zap = 2; } // wavedash (sometimes a zap dash chain)
      else if (!tg.carry && d > 1500 && Math.abs(err) < 0.25 && k.v > 900 && k.v < 2150 && !(canBoost && k.boost > 55) && Math.random() < h * 2.2) this.dodge(k, Math.random() < 0.8 ? 'front' : 'diag', sgn(rnd(-1, 1))); // flips for speed on long runs
    }
    const fl = k.flip, locked = fl && (fl.kind !== 'half' || fl.t < 0.45);
    const airborne = k.z > 30 && !k.wall;
    // steering (tyres on the ground; air control when airborne)
    const slide = !airborne && Math.abs(err) > 1.0 && k.v > 500;
    const maxW = airborne ? AIR_YAW_RATE : Math.max(k.v, 380) * curvature(k.v) * (slide ? 1.7 : 1);
    const w = clamp(err * 5, -maxW, maxW);
    if (!locked && !(airborne && k.aer)) k.hd = wrap(k.hd + w * h);
    k.slide = slide && !fl;
    if (airborne) { // in the air the car keeps its momentum: turning the nose changes nothing until it boosts
      if (k.avx == null) { const md = k.md != null ? k.md : k.hd; k.avx = Math.cos(md) * k.v; k.avy = Math.sin(md) * k.v; }
      if (!k.aer) k.boosting = false;
      k.x += k.avx * h; k.y += k.avy * h;
      k.v = Math.hypot(k.avx, k.avy); k.md = Math.atan2(k.avy, k.avx);
      k.x = clamp(k.x, -L + 80, L - 80); k.y = clamp(k.y, -W + 40, W - 40);
      const m2 = Math.abs(k.x) + Math.abs(k.y);
      if (m2 > K - 100) { const ex = (m2 - (K - 100)) / 2; k.x -= sgn(k.x) * ex; k.y -= sgn(k.y) * ex; }
      return;
    }
    // speed
    const aligned = Math.abs(err) < 0.45;
    k.boosting = false;
    if (k.v < want - 20) {
      let a = throttleAccel(k.v);
      if (canBoost && aligned && (want > 1410 || k.v < 1300)) { a += BOOST_GROUND; k.boosting = true; k.boost = Math.max(0, k.boost - BOOST_USE * h); }
      if (k.v >= 1410 && !k.boosting) a = 0;
      k.v = Math.min(k.v + a * h, k.boosting ? 2300 : Math.max(k.v, 1410));
    } else {
      const over = k.v - want;
      // holding throttle above 1410 keeps the speed (flip and supersonic momentum carries); otherwise coast/brake
      const dec = want >= 1410 || fl ? 40 : over > 400 ? 3500 : 525;
      k.v = Math.max(0, k.v - dec * h * (slide ? 1.3 : 1));
    }
    if (slide) k.v *= 1 - 0.25 * h;
    // the car travels where its tyres take it: the travel direction catches up with the nose (fast with grip, slowly in a powerslide)
    if (k.md == null || Math.abs(wrap(k.md - k.hd)) > 1.7) k.md = k.hd;
    const grip = slide ? 2.6 : fl ? 6 : 11;
    k.md = wrap(k.md + wrap(k.hd - k.md) * Math.min(1, grip * h));
    k.x += Math.cos(k.md) * k.v * h; k.y += Math.sin(k.md) * k.v * h;
    if (fl && (fl.kind === 'side' || fl.kind === 'diag' || fl.kind === 'speed')) {
      // side and diagonal dodges carry the car sideways as it rolls over
      const lat = (fl.kind === 'side' ? 650 : 300) * (1 - fl.t / fl.dur) * fl.side;
      k.x += -Math.sin(k.hd) * lat * h; k.y += Math.cos(k.hd) * lat * h;
    }
    // stay on the field (cars ride the walls in RL; here they skim along them)
    k.x = clamp(k.x, -L + 80, L - 80); k.y = clamp(k.y, -W + 40, W - 40);
    const m = Math.abs(k.x) + Math.abs(k.y);
    if (m > K - 100) { const ex = (m - (K - 100)) / 2; k.x -= sgn(k.x) * ex; k.y -= sgn(k.y) * ex; }
  };

  Pitch.prototype.stepCars = function (h, t) {
    const plan = (this.lastPlan = this.plan(t));
    const b = this.ball;
    this.cars.forEach((k) => {
      k.cd = Math.max(0, k.cd - h); k.rotT = Math.max(0, k.rotT - h);
      if (k.dead > 0) {
        k.dead -= h;
        if (k.dead <= 0) { // respawn behind own goal, facing upfield, with 33 boost
          const s = k.s;
          Object.assign(k, { x: -s * (L - 600), y: (k.i - 1) * 1200, z: 17, vz: 0, v: 500, hd: s > 0 ? 0 : Math.PI, boost: 33, rotT: 0, dead: 0, _tele: true, avx: null, avy: null, aer: null, flip: null, wall: false });
          this.ring(k.x, k.y, k.side === 'A' ? BLUE : ORANGE, 400);
        }
        return;
      }
      k.flipCd = Math.max(0, (k.flipCd || 0) - h);
      if (k.flip) {
        const fk = k.flip.kind, full = fk === 'front' || fk === 'back' || fk === 'side' || fk === 'diag';
        // RL's dodge holds the car up: its vertical speed is damped to ~0 for the flip (replays: ~-15 uu/s from 0.2 to 0.65 s)
        if (full && k.z > 20 && !k.pinned && k.flip.t > 0.12 && k.flip.t < 0.65) k.vz = (k.vz || 0) + (-15 - (k.vz || 0)) * Math.min(1, 14 * h) + G * h;
        if (full && k.flip.t > 0.5 && k.z <= 17.5 && !k.air) k.flip.t = k.flip.dur; // landed: the wheels finish the turn
      }
      if (k.flip) { k.flip.t += h; if (k.flip.t >= k.flip.dur) { const was = k.flip.kind; k.flip = null; if (was === 'wave' && k.zap > 0 && k.z <= 18) { k.zap--; k.flipCd = 0; this.dodge(k, 'wave'); } } }
      const tg = plan.get(k);
      // airborne body language: takeoff (jump + second jump), air roll, landing on the wheels
      const up = k.z > 22;
      if (up && !k.wasUp && !k.wall) this.takeoff(k);
      if (!up && k.wasUp) { if (!k.wall) k.landT = 0.18; k.roll = 0; k.hasFlip = false; k.airTouches = 0; }
      k.wasUp = up;
      k.jumpT = Math.max(0, (k.jumpT || 0) - h); k.landT = Math.max(0, (k.landT || 0) - h);
      if (k.dj > 0) { k.dj -= h; if (k.dj <= 0) this.fx.push({ k: 'ring', x: k.x, y: k.y, z: k.z, color: 'rgba(255,255,255,0.6)', r: 240, life: 0, max: 0.35, delay: 0 }); }
      if (up && k.tornado) k.spin = (k.spin || 0) + 13 * h; else if (!up) { k.tornado = false; k.spin = 0; }
      if (up && !k.flip && !k.wall) {
        const r0 = k.roll || 0;
        // recovery: once falling (and not going for the ball) roll back onto the wheels at air-roll speed, early, not at the last moment
        if (k.vz < 0 && !k.pinned && !k.aer) { const tgtR = Math.round(r0 / (2 * Math.PI)) * 2 * Math.PI; k.roll = r0 + clamp(tgtR - r0, -ROLL_RATE * h, ROLL_RATE * h); if (Math.abs(tgtR - k.roll) < 0.05) k.rollDir = 0; }
        else k.roll = r0 + (k.rollDir || 0) * ROLL_RATE * h;
      }
      if (up && !k.aer && !k.flip && !k.wall && !k.pinned && k.z > 60 && k.avx != null) {
        // recovery (all modes): get back into the play as fast as a pro does
        const tx = tg ? tg.x : k.x, ty = tg ? tg.y : k.y, [rx, ry] = norm(tx - k.x, ty - k.y);
        // land on the side wall when it is right there, and drive down it
        if (Math.abs(k.y) > W - 48 && k.z > 140 && k.z < 1500 && sgn(k.avy) === sgn(k.y)) { k.wall = true; k.air = false; k.vz = 0; k.avx = k.avy = null; k.nose = null; k.recovered = (k.recovered || 0) + 1; }
        // fast recovery: from up high with boost to spare, boost back down toward the play instead of floating down
        else if (k.z > 260 && k.vz < 150 && k.boost > 18 && !(tg && tg.role === 1 && this.ball.z > k.z - 200)) {
          k.avx += rx * 520 * h; k.avy += ry * 520 * h; k.vz -= 700 * h;
          const tot = Math.hypot(k.avx, k.avy, k.vz); if (tot > 2300) { const f = 2300 / tot; k.avx *= f; k.avy *= f; k.vz *= f; }
          k.boosting = true; k.boost = Math.max(0, k.boost - BOOST_USE * h);
          k.nose = clamp((k.nose == null ? 0 : k.nose) + clamp(-0.55 - (k.nose || 0), -3 * h, 3 * h), -0.9, 0.9); // nose tipped down along the boost
        } else if (k.nose != null && !k.aer) k.nose += clamp(0 - k.nose, -2.5 * h, 2.5 * h); // level out to land on the wheels
        if (k.vz < -350 && k.z < 120 && !k.wavePending && k.boost < 85 && Math.random() < 0.004) { k.flipCd = 0; k.wavePending = true; } // now and then a wavedash out of the landing (decided once per fall: ~20%)
      }
      if (k.pinned) { k.pinned = false; if (k.adrib) k.adrib = false; else k.avx = k.avy = null; return; } // flown by the director (an air dribble keeps its momentum)
      this.drive(k, tg, h);
      const role1 = tg && tg.role === 1;
      // wall rides: the first man follows a ball up the side wall
      const onWall = (role1 || (tg && tg.role === 2)) && !k.flip && !k.aer && Math.abs(k.y) > W - 800 && Math.abs(b.y) > W - 1300 && sgn(b.y) === sgn(k.y) && b.z > 220 && !this.flight;
      // wall driving (replays: players spend ~11% of their time on the walls): a car running along a side wall at speed,
      // heading for a point on that side, rides up onto it and cruises there; it climbs and comes back down smoothly
      const alongWall = Math.abs(Math.cos(k.hd)) > 0.6 && k.v > 700;
      const tgSide = tg && Math.abs(tg.y) > W - 1700 && sgn(tg.y) === sgn(k.y) && Math.abs(tg.x - k.x) > 900;
      const holdWall = tg && tg.role === 2 && Math.abs(tg.y) > W - 600 && sgn(tg.y) === sgn(k.y) && k.v > 250; // the support holding the far-side wall
      const cruise = !onWall && !k.flip && !k.aer && !k.air && Math.abs(k.y) > W - 650 && ((alongWall && (tgSide || (tg && tg.role === 4) || k.wallKeep > 0)) || holdWall) && !tg?.carry;
      if (cruise && !k.wall) k.wallKeep = rnd(0.8, 2.2); // stays up for a while once it has gone up
      k.wallKeep = Math.max(0, (k.wallKeep || 0) - h); k.fromWall = Math.max(0, (k.fromWall || 0) - h);
      if (onWall) { k.wall = true; k.air = false; k.vz = 0; const zt = Math.min(b.z - 40, 1700); k.z += clamp((zt - k.z) * 2.5 * h, -1100 * h, 1300 * h); k.z = Math.max(17, k.z); k.y += sgn(k.y) * Math.min(800 * h, Math.max(0, W - RAMP - Math.abs(k.y))); }
      else if (cruise) { k.wall = true; k.air = false; k.vz = 0; const zt = clamp((holdWall && k.v < 900 ? 260 : 180 + (k.v - 800) * 0.35) + 120 * Math.sin(k.i * 1.7 + k.x * 0.001), 150, 720); k.z += clamp((zt - k.z) * 2 * h, -900 * h, 900 * h); k.y += sgn(k.y) * Math.min(700 * h, Math.max(0, W - RAMP - Math.abs(k.y))); } // glides onto the wall
      else if (k.wall) {
        // off the wall: drive down it (never just fall off), unless it is high and leaving for the ball
        k.z -= Math.min(1000 * h, k.z - 17);
        if (k.z <= 18) { k.z = 17; k.wall = false; }
      }
      // aerials: jump (impulse + 0.2 s hold), second jump, then boost along the nose toward where the ball will be
      if (k.aer) {
        const A = k.aer; A.t += h;
        if (!A.j1) { A.j1 = true; k.vz = Math.max(0, k.vz) + JUMP_IMPULSE; k.z = Math.max(k.z, 18); k.air = true; }
        if (A.t < JUMP_HOLD_TIME) k.vz += JUMP_HOLD_ACCEL * h;
        if (A.dj && !A.j2 && A.t >= JUMP_HOLD_TIME + 0.04) { A.j2 = true; k.vz += JUMP_IMPULSE; k.dj = 0.01; }
        if (A.boost && A.t > 0.05 && A.t < A.T + 0.2) {
          if (k.avx == null) { const md = k.md != null ? k.md : k.hd; k.avx = Math.cos(md) * k.v; k.avy = Math.sin(md) * k.v; }
          // where the ball will be when we get there, and the thrust that puts the car there at that moment;
          // if that needs more than a boosting car has, meet it a little later (re-planned every step)
          // the earliest meeting time that a boosting car can actually make (else the least impossible one)
          const need = (q) => { const bxp = b.x + b.vx * q, byp = b.y + b.vy * q, bzp = Math.max(BR, b.z + b.vz * q - 0.5 * G * q * q); return [(2 * (bxp - k.x - k.avx * q)) / (q * q), (2 * (byp - k.y - k.avy * q)) / (q * q), (2 * (bzp - 35 - k.z - k.vz * q)) / (q * q) + G]; };
          let tr = 0, best = Infinity;
          for (let q = 0.12; q <= 1.6; q += 0.04) { const a3 = need(q), m3 = Math.hypot(a3[0], a3[1], a3[2]); if (m3 <= BOOST_AIR) { tr = q; break; } if (m3 < best) { best = m3; tr = q; } }
          const [ax, ay, az] = need(tr);
          A.T = A.t + tr;
          const desH = Math.atan2(ay, ax), am = Math.hypot(ax, ay, az) || 1;
          // air control: yaw toward the thrust while pitching the nose in the car's own vertical plane right away
          // (a pro taking off at speed tilts the nose up and boosts at once rather than turning around first)
          // RL air control is torque, not a snap: the car's spin builds up (pitch ~12.5, yaw ~9.1 rad/s^2, RocketSim),
          // is capped at 5.5 rad/s, and is braked by air damping as it lines up, so rotations ease in and out
          const dh = wrap(desH - k.hd);
          const wyD = clamp(dh * 5, -5.5, 5.5); k.wYaw = (k.wYaw || 0) + clamp(wyD - (k.wYaw || 0), -9.1 * 1.4 * h, 9.1 * 1.4 * h);
          k.hd = wrap(k.hd + k.wYaw * h);
          const fwd = ax * Math.cos(k.hd) + ay * Math.sin(k.hd);
          const desP = clamp(Math.atan2(az, fwd), -0.7, 2.3); // past vertical = leaning back to bleed speed
          const n0 = k.nose == null ? 0 : k.nose;
          const wpD = clamp((desP - n0) * 6, -5.5, 5.5); k.wPitch = (k.wPitch || 0) + clamp(wpD - (k.wPitch || 0), -12.5 * 1.4 * h, 12.5 * 1.4 * h);
          k.nose = n0 + k.wPitch * h;
          const cn0 = Math.cos(k.nose), ux = cn0 * Math.cos(k.hd), uy = cn0 * Math.sin(k.hd), uz = Math.sin(k.nose);
          const dotT = (ux * ax + uy * ay + uz * az) / am;
          // boost is held, not flickered: it starts once the nose is on the line and stays on until it is clearly off
          // (and at least a tenth of a second, like a player's tap)
          k.aBoostT = Math.max(0, (k.aBoostT || 0) - h);
          const lined = k.boosting ? dotT > 0.45 || k.aBoostT > 0 : dotT > 0.72;
          if (lined && !k.boosting) k.aBoostT = 0.1;
          if (lined && k.boost > 0 && am > 220) {
            const cn = Math.cos(k.nose);
            k.avx += BOOST_AIR * cn * Math.cos(k.hd) * h; k.avy += BOOST_AIR * cn * Math.sin(k.hd) * h; k.vz += BOOST_AIR * Math.sin(k.nose) * h;
            const tot = Math.hypot(k.avx, k.avy, k.vz); if (tot > 2300) { const f = 2300 / tot; k.avx *= f; k.avy *= f; k.vz *= f; } // RL caps total speed at 2300
            k.boosting = true; k.boost = Math.max(0, k.boost - BOOST_USE * h);
          } else k.boosting = false;
        } else if (A.t > A.T) k.nose = null;
        // final approach: the small corrections a pro makes in the last moments so the touch is clean
        const cd0 = Math.hypot(b.x - k.x, b.y - k.y, b.z - (k.z + 40));
        const spA = Math.max(Math.hypot(k.avx || 0, k.avy || 0, k.vz || 0), 1100), tg = clamp(cd0 / spA, 0, 1.2); // aim where the ball will be on arrival
        const cdx = b.x + b.vx * tg - k.x, cdy = b.y + b.vy * tg - k.y, cdz = Math.max(BR, b.z + b.vz * tg - 0.5 * G * tg * tg) - (k.z + 40), cd3 = Math.hypot(cdx, cdy, cdz);
        if (A.t > 0.15 && cd0 < 1400 && cd3 > 140 && !this.flight && k.avx != null) { // steer the velocity at the meeting point (air roll + boost feathering), never slide the car
          // only what a boosting car can do, roughly: the correction is capped near boost-strength acceleration
          const sp = spA;
          let ex = (cdx / cd3) * sp - k.avx, ey = (cdy / cd3) * sp - k.avy, ez = (cdz / cd3) * sp - k.vz;
          const em = Math.hypot(ex, ey, ez), amax = (k.boost > 0 ? 2400 : 250) * h; // boost (1058) plus air-roll/dodge-cancel finesse; nothing like the old pull
          if (em > amax) { ex *= amax / em; ey *= amax / em; ez *= amax / em; }
          if (k.boost > 0 && (em > 150 || ez > 0.4 * G * h)) { k.boosting = true; k.boost = Math.max(0, k.boost - BOOST_USE * h * 0.5); } // holding height against gravity takes boost (the flame shows)
          k.avx += ex; k.avy += ey; k.vz += ez;
          const tot = Math.hypot(k.avx, k.avy, k.vz); if (tot > 2300) { const g = 2300 / tot; k.avx *= g; k.avy *= g; k.vz *= g; }
        }
        // the last bit is closed with a dodge into the ball, as players do: +500 uu/s toward it, only within 1.25 s of the
        // jump and only if the second jump hasn't been spent on a double jump (or a flip reset is held)
        if (!A.dodged && !k.flip && k.avx != null && cd0 < 430 && cd0 > TOUCH - 5 && ((!A.dj && A.t < 1.25) || k.hasFlip) && !this.flight) {
          A.dodged = true; if (k.hasFlip) k.hasFlip = false;
          const [dx2, dy2] = norm(cdx, cdy);
          k.avx += dx2 * 500; k.avy += dy2 * 500; k.vz = k.vz * 0.35 + clamp(cdz, -200, 260); // RL damps the vertical speed during a dodge
          const tot = Math.hypot(k.avx, k.avy, k.vz); if (tot > 2300) { const f = 2300 / tot; k.avx *= f; k.avy *= f; k.vz *= f; }
          const rel = wrap(Math.atan2(dy2, dx2) - k.hd);
          k.flip = { kind: Math.abs(rel) < 0.5 ? 'front' : Math.abs(rel) > 2.4 ? 'back' : 'diag', t: 0, dur: 0.65, side: rel > 0 ? 1 : -1, hd0: k.hd };
          k.flipCd = 1.2;
        }
        if (A.t > A.T + 0.6 || (k.z <= 17.5 && A.t > 0.3)) { k.aer = null; k.nose = null; k.wYaw = k.wPitch = 0; }
      }
      // gravity
      if (!k.wall && (k.z > 17 || k.air)) {
        k.vz -= G * h; k.z += k.vz * h;
        if (k.z > CEIL - 40) { k.z = CEIL - 40; k.vz = Math.min(0, k.vz); } // ceiling
        if (k.z <= 17) {
          // landing: wheels first and keep the momentum (wavedash-style recovery)
          if (k.avx != null) { const fw = k.avx * Math.cos(k.hd) + k.avy * Math.sin(k.hd), hs = Math.hypot(k.avx, k.avy); k.v = Math.max(0, fw, hs * 0.6); k.md = Math.atan2(k.avy, k.avx); k.avx = k.avy = null; } // it slides on along its old line, losing part of its speed (replays: 0.74-0.86 of it 0.2 s later)
          if (k.vz < -450) { this.burst(k.x, k.y, 'rgba(255,255,255,0.45)', 5); if (!k.flip && k.boost < 70 && Math.random() < 0.2) { k.flipCd = 0; k.wavePending = true; } } // a hard landing keeps only the speed along the car (replays: ~0.75-0.85 of it); sometimes a wavedash out of it
          k.z = 17; k.vz = 0; k.air = false; if (!k.aer) k.nose = null;
          if (k.wavePending) { k.wavePending = false; this.dodge(k, 'wave'); }
        }
      }
      const hd = len(b.x - k.x, b.y - k.y);
      k.airCd = Math.max(0, (k.airCd || 0) - h);
      const follow = tg && (tg.role === 2 || (tg.role === 3 && b.z > 900)) && b.z > 340 && hd < (b.z > 800 ? 2600 : 1400) && b.vz < 400 && Math.random() < h * (b.z > 800 ? 10 : 5); // support players follow up on balls close by
      const towardMe = b.vy * sgn(k.y) > 250 && b.z > 380; // a centre or pass coming across toward this wall
      if (k.wall && !k.aer && b.z > 420 && (hd < 1600 || (towardMe && hd < 2800 && tg && (tg.role === 1 || tg.role === 2))) && k.airCd <= 0 && k.boost > 15) { k.wall = false; k.air = true; k.fromWall = 2; k.aer = { t: 0, T: clamp(hd / 1400, 0.35, 1), tz: Math.min(CEIL - 150, b.z + b.vz * 0.4), dj: true, boost: true }; k.airCd = rnd(0.6, 1.4); this.fx.push({ k: 'ring', x: k.x, y: k.y, z: k.z, color: 'rgba(255,255,255,0.55)', r: 260, life: 0, max: 0.35, delay: 0 }); if (Math.random() < 0.35) this.fx.push({ k: 'txt', car: k, text: 'WALL AERIAL', life: 0, max: 1.1, delay: 0 }); } // jump off the wall into an aerial
      if ((role1 || follow || (tg && tg.role === 2 && b.z > 500 && k.boost > 30)) && (!this.flight || !this.isActor(k)) && !(this.cur && this.cur.phase !== 'flight' && !this.isActor(k)) && !k.aer && b.z > 150 && b.z < 1950 && b.vz < 900 && hd < (b.z > 700 ? 4200 : 2800) && /* replays: ~2 aerials per player-minute, supports included */ k.z < 40 && k.airCd <= 0 && k.cd <= 0) {
        // go up for it: a jump touch for a bouncing ball, a full aerial (two jumps and boost) for a high one
        const ic = role1 && k.icpt && k.icpt.t < 1.8 && k.icpt.z > 150 ? k.icpt : null;
        const tUp = ic ? clamp(ic.t, 0.3, 1.7) : clamp(hd / Math.max(900, k.v), 0.3, 1.7);
        const tz = ic ? Math.min(CEIL - 150, ic.z) : Math.max(120, Math.min(CEIL - 150, b.z + b.vz * tUp - 0.5 * G * tUp * tUp));
        // timing: leave the ground only when the meeting is about as far away as the climb takes (early take-offs whiff)
        const climbT = tz > 200 ? climbTime(tz) : 0.25;
        const early = tUp > climbT + 0.28;
        const far = early || (role1 && !ic) || Math.hypot((ic ? ic.x : b.x) - k.x, (ic ? ic.y : b.y) - k.y) > tUp * Math.max(tz > 700 ? 1900 : 1300, k.v + 700) + 250; // not yet / can't get there (a fast aerial covers ~2000 uu/s toward a high ball)
        const high = tz > 380;
        if (!far && (!high || k.boost > 12)) { k.aer = { t: 0, T: tUp, tz, dj: tz > 300, boost: high }; k.airCd = rnd(0.5, 1.4); }
      }
    });
    // spacing: cars bump rather than overlap
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) {
      const p = this.cars[i], q = this.cars[j];
      if (p.dead > 0 || q.dead > 0) continue;
      // measured between the cars as drawn (on the ramp / wall / in the air), so they never pass through each other
      const P = surfaceOf(p, CV) || { x: p.x, y: p.y, z: p.z }, Q = surfaceOf(q, CV) || { x: q.x, y: q.y, z: q.z };
      let dx = Q.x - P.x, dy = Q.y - P.y, dz = Q.z - P.z; const d = Math.hypot(dx, dy, dz), MIN = 175;
      if (d >= MIN) continue;
      if (d < 1) { dx = Math.cos(p.hd + 1.57); dy = Math.sin(p.hd + 1.57); dz = 0; } else { dx /= d; dy /= d; dz /= d; }
      const push = (MIN - d) / 2;
      [[p, -1], [q, 1]].forEach(([k, sg]) => {
        if (k.wall) { k.x += sg * dx * push; k.y = clamp(k.y + sg * dy * push, -(W - RAMP), W - RAMP); k.z = Math.max(17, k.z + sg * dz * push); } // along the wall face (and out on the floor part of the curve)
        else { k.x += sg * dx * push; k.y += sg * dy * push; if (k.z > 20) k.z = Math.max(17, k.z + sg * dz * push); }
        // a bump: the speed into the other car is lost
        if (!k.wall && k.z <= 20) { const into = (Math.cos(k.hd) * dx + Math.sin(k.hd) * dy) * -sg; if (into > 0.3) k.v *= 1 - 0.5 * into * Math.min(1, push / 40); }
        else if (!k.wall && k.avx != null) { const vin = (k.avx * dx + k.avy * dy + (k.vz || 0) * dz) * sg; if (vin < 0) { k.avx -= vin * dx * sg; k.avy -= vin * dy * sg; k.vz = (k.vz || 0) - vin * dz * sg; } } // in the air: they bounce off, no flying through each other
      });
    }
    if (this.cur && this.cur.phase !== 'flight') return; // the director owns the ball during a build-up
    if (this.flight || this.inGoal || this.hidden || this.pendingGoal) return; // (a goal going in is not touched again)
    // free-play touches
    this.cars.forEach((k) => {
      if (k.dead > 0 || k.cd > 0) return;
      if (contactGap(k, b) > 10) return; // touching as drawn (box against ball)
      if (this.cur || this.kickT < 3) { this.touch(k, plan.get(k)); return; }
      const o = this.cars.find((q) => q.side !== k.side && q.dead <= 0 && q.cd <= 0 && len(b.x - q.x, b.y - q.y) < TOUCH + 520 && Math.abs(b.z - q.z) < 300 && Math.cos(Math.atan2(b.y - q.y, b.x - q.x) - q.hd) > 0.5 && q.v > 600);
      if (o && Math.random() < 0.85) this.fifty(k, o);
      else this.touch(k, plan.get(k));
    });
  };

  /** What a player does with a free touch, by where it happens. */
  /** A touch obeys the contact: the ball leaves within ~55 degrees of the line from the car through the ball
      (RL pushes the ball away from where the car meets it), never back over the car. Speed is kept. */
  Pitch.prototype.touch = function (k, tg) {
    const b = this.ball;
    this._preTouchV = [b.vx, b.vy, b.vz];
    this.touchRaw(k, tg); // what the player wanted from it (direction and pace)
    if (this.kickT < 3) return;
    const sp = Math.hypot(b.vx, b.vy, b.vz); if (sp < 1) return;
    // where it really goes: away from the point where it meets the car as drawn (flips included) - replays: the ball
    // leaves within ~17 deg of that contact line - so a nose touch sends it where the nose points and a side touch
    // knocks it sideways. The player's aim bends it a little.
    const v0 = this._preTouchV || [b.vx, b.vy, b.vz];
    rlHit(k, b, v0, true);
  };
  Pitch.prototype.touchRaw = function (k, tg) {
    const b = this.ball, s = k.s;
    const depth = s * b.x;
    const carSp = Math.max(600, k.v);
    let tx, ty, tz, T;
    const r = Math.random();
    if (this.kickT < 3 && len(b.x, b.y) < 300) {
      // kickoff 50/50: the ball pops loose
      const a = rnd(-Math.PI, Math.PI);
      b.vx = Math.cos(a) * rnd(500, 1300); b.vy = Math.sin(a) * rnd(500, 1300); b.vz = rnd(200, 550);
      this.kicked = true;
      this.cars.forEach((c) => { if (c.kick === 'go') { c.cd = 0.6; c.rotT = rnd(1, 2); } c.kick = null; });
      this.ring(b.x, b.y, '#ffffff', 600);
      this.lastTouch = k;
      return;
    }
    if (k.z > 140) {
      // a touch made in the air
      k.airTouches = (k.airTouches || 0) + 1;
      const ra = Math.random();
      if (k.aer && k.boost > 12 && k.airTouches < 5 && ra < (k.fromWall > 0 ? 0.7 : 0.45) && depth < L - 1300) { // off the wall it is often carried: the wall-to-air dribble
        // air dribble: nudge it ahead and up, keep flying under it
        const sp = Math.max(1100, k.v + 180), [ux, uy] = norm(Math.cos(k.hd) + s * 0.45, Math.sin(k.hd));
        b.vx = ux * sp; b.vy = uy * sp; b.vz = rnd(220, 420);
        k.aer.T = k.aer.t + rnd(0.45, 0.75); k.aer.tz = b.z + 110; k.aer.boost = true;
        k.cd = 0.28; this.lastTouch = k; this.ring(b.x, b.y, 'rgba(255,255,255,0.4)', 160);
        if (k.airTouches === 2) this.fx.push({ k: 'txt', car: k, text: 'AIR DRIBBLE', life: 0, max: 1.2, delay: 0 });
        return;
      }
      const keeperIn = this.cars.some((q) => q.s === -s && !(q.dead > 0) && Math.hypot(q.x - s * L, q.y) < 1800); // free play never fires at an open net it cannot score (the match engine owns the goals): it sets up instead
      if (depth > L / 5 && ra < 0.85) { tx = s * (L - BR); ty = rnd(-1600, 1600); tz = ra < 0.4 && keeperIn ? rnd(BR + 40, GH + 250) : rnd(GH + 120, 1300); T = rnd(0.45, 0.8); } // aerial shot: driven down at the goal mouth or up at the backboard / corner
      else if (depth > -L / 3) { const mate = this.cars.filter((m) => m.side === k.side && m !== k && !m.dead).sort((p, q) => s * q.x - s * p.x)[0]; tx = mate ? clamp(mate.x + s * 1500, -L + 600, L - 600) : s * L * 0.6; ty = mate ? clamp(mate.y * 0.6, -3000, 3000) : rnd(-2500, 2500); tz = Math.random() < 0.35 ? rnd(BR + 20, 400) : rnd(500, 1300); T = rnd(0.9, 1.4); } // aerial pass: mostly knocked down into space, sometimes kept up for a teammate
      else { tx = s * rnd(L * 0.1, L * 0.7); ty = rnd(-3400, 3400); tz = rnd(450, 1450); T = rnd(1.1, 1.6); } // aerial clear
      launch(b, tx, ty, tz, proT(b, k, tx, ty, tz)); capLift(b);
      if (!k.flip && Math.random() < 0.55) { k.flip = { kind: this.flipKind(k, b), t: 0, dur: 1.35, side: this.flipSide(k, b), hd0: k.hd }; this.burst(b.x, b.y, '#ffffff', 8); } // flip into it
      k.cd = 0.7; k.rotT = rnd(1.6, 2.8); k.dribbles = 0; this.lastTouch = k;
      if (k.aer) { const stay = k.boost > 25 && k.z > 500; k.aer.T = k.aer.t + (stay ? rnd(0.5, 0.95) : rnd(0.25, 0.5)); k.aer.tz = k.z + (stay ? rnd(120, 360) : rnd(60, 220)); k.aer.boost = k.boost > 15; } // keep flying: follow the ball up for a second touch, or recover
      this.ring(b.x, b.y, 'rgba(255,255,255,0.5)', 260);
      return;
    }
    if (depth < -L / 3) {
      // own third: clear it high toward the opponent's corner
      tx = s * rnd(L * 0.25, L * 0.85); ty = sgn(b.y || rnd(-1, 1)) * rnd(2200, 3600); tz = r < 0.4 ? rnd(140, 420) : rnd(500, 1450); T = rnd(1.2, 1.8); // mostly low, hard clears along the floor/side wall
    } else if (depth < L / 3) {
      if (k.dribbles >= 2 && b.z < 260 && Math.random() < 0.55) {
        // flick off the dribble toward goal
        launch(b, s * rnd(L - 1600, L - 400), rnd(-1400, 1400), rnd(250, 750), rnd(0.8, 1.2)); capLift(b);
        this.dodge(k, 'diag', sgn(rnd(-1, 1))); k.cd = 0.9; k.rotT = rnd(2, 3); k.dribbles = 0; this.lastTouch = k;
        this.burst(b.x, b.y, 'rgba(255,255,255,0.7)', 6);
        return;
      }
      if (r < 0.16 && k.dribbles < 3 && b.z < 200) {
        // dribble: soft touch ahead, stay on it
        const [ux, uy] = norm(Math.cos(k.hd) + s * 0.3, Math.sin(k.hd));
        b.vx = ux * (carSp + 250); b.vy = uy * (carSp + 250); b.vz = rnd(0, 250);
        k.cd = 0.35; k.dribbles++; this.lastTouch = k;
        return;
      }
      if (r < 0.8) {
        // pass into space ahead of a teammate
        const mate = this.cars.filter((m) => m.side === k.side && m !== k && !m.dead).sort((p, q) => s * q.x - s * p.x)[0];
        tx = mate ? clamp(mate.x + s * 1400, -L + 600, L - 600) : s * L * 0.5; ty = mate ? clamp(mate.y * 0.7, -3000, 3000) : rnd(-2500, 2500); tz = r < 0.4 ? rnd(110, 380) : rnd(450, 1250); T = rnd(1, 1.6); // ground passes
        if (mate && mate.wall && Math.random() < 0.6) { tx = clamp(mate.x + s * 700, -L + 600, L - 600); ty = clamp(mate.y * 0.82, -(W - 500), W - 500); tz = rnd(550, 1150); } // up to the teammate holding the wall: they meet it off the wall, some up for an aerial
      } else { tx = s * rnd(L * 0.5, L * 0.9); ty = sgn(rnd(-1, 1)) * rnd(1500, 3600); tz = rnd(150, 900); T = rnd(1.1, 1.8); }
    } else {
      if (Math.abs(b.y) > 2300 && depth > L - 2400 && r < 0.3) {
        // pinched against the corner/side wall: it shoots out across the face of goal
        launch(b, s * rnd(L - 2400, L - 900), -sgn(b.y) * rnd(0, 1600), rnd(150, 650), rnd(0.4, 0.6)); capLift(b);
        k.cd = 0.9; k.rotT = rnd(2.2, 3.4); k.dribbles = 0; this.lastTouch = k;
        this.burst(b.x, b.y, '#ffffff', 14); this.ring(b.x, b.y, '#ffffff', 600);
        return;
      }
      if (r < 0.5) { tx = s * rnd(L - 2200, L - 1200); ty = rnd(-1000, 1000); tz = r < 0.25 ? rnd(130, 420) : rnd(450, 1100); T = rnd(0.9, 1.4); } // centre: low across the box or up for an aerial
      else if (r < 0.8) { tx = s * (L - BR); ty = rnd(-GW, GW); tz = rnd(GH + 200, GH + 700); T = rnd(0.7, 1.1); } // backboard read
      else { tx = s * rnd(L * 0.4, L * 0.75); ty = sgn(b.y || 1) * rnd(2600, 3600); tz = rnd(150, 600); T = rnd(0.8, 1.3); } // reset to the corner, off the wall
    }
    launch(b, tx, ty, tz, proT(b, k, tx, ty, tz));
    if (b.vz < 100) b.vz = rnd(100, 260); // hits lift the ball a little
    capLift(b);
    const spd = len(b.vx, b.vy);
    if (spd > 4200) { b.vx *= 4200 / spd; b.vy *= 4200 / spd; }
    k.cd = 0.9; k.rotT = rnd(2.2, 3.4); k.dribbles = 0;
    if (k.z < 40 && b.z < 260 && Math.random() < 0.75) this.dodge(k, this.flipKind(k, b), this.flipSide(k, b));
    this.lastTouch = k;
    this.ring(b.x, b.y, 'rgba(255,255,255,0.3)', 200);
  };

  /* ---------- the goal line: only the match engine scores ----------
     A free ball heading into the net that is not a goal is kept out the way it happens in a real game: a defender
     close enough makes the save, otherwise it clips the post. (Before, it bounced off an invisible wall on the line.) */
  Pitch.prototype.guardGoal = function (b) {
    const gx = sgn(b.x), toward = b.vx * gx;
    if (this.pendingGoal && gx === (this.pendingGoal === 'A' ? 1 : -1)) return; // the goal that is going in
    if (toward <= 200 || Math.abs(b.x) < L - 900 || Math.abs(b.x) > L) return;
    const tc = (L - Math.abs(b.x)) / toward;
    if (tc > 0.45) return;
    const yc = b.y + b.vy * tc, zc = b.z + b.vz * tc - 0.5 * G * tc * tc;
    if (Math.abs(yc) > GW + BR * 0.2 || zc > GH + BR * 0.2) return; // wide or over: the real frame and walls handle it
    const def = this.cars.filter((k) => k.s === -gx && !(k.dead > 0)).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
    if (def && Math.hypot(def.x - gx * (L - 150), def.y - yc) < 900 + 2000 * tc) {
      // the save: the defender in the net (or arriving) gets a piece of it and parries it away
      if (def.z < 20 && zc > 200) { def.vz = Math.max(def.vz || 0, 520); def.air = true; } // jumps for it
      def.rotT = 1.5; def.cd = 0.5;
      b.vx = -b.vx * rnd(0.3, 0.5); b.vy = b.vy * 0.3 + rnd(-1300, 1300); b.vz = rnd(300, 750);
      this.lastTouch = def; this.ring(b.x, b.y, '#ffffff', 600); this.burst(b.x, b.y, '#ffffff', 12);
      this.fx.push({ k: 'txt', car: def, text: 'SAVE', life: 0, max: 1.1, delay: 0 });
    } else {
      // off the post: re-aim the last part of its path at the nearer upright
      const side = sgn(yc) || 1;
      b.vy = (side * (GW + BR * 0.35) - b.y) / tc;
      this.ring(gx * L, side * GW, '#ffffff', 500);
      this.fx.push({ k: 'txt', x: gx * L, y: side * GW, z: Math.max(BR, zc), text: 'OFF THE POST', life: 0, max: 1.2, delay: 0 });
    }
  };

  /* ---------- ball physics ---------- */
  Pitch.prototype.stepBall = function (h) {
    const b = this.ball;
    if (this.hidden) return;
    const fl = this.flight;
    b.vz -= G * h;
    b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    if (this.inGoal) { // settles in the net
      const s = this.inGoal;
      b.vx *= Math.max(0, 1 - 3 * h); b.vy *= Math.max(0, 1 - 3 * h);
      b.x = clamp(Math.abs(b.x), L + BR, L + GD - BR) * s; b.y = clamp(b.y, -GW + BR, GW - BR);
      if (b.z < BR) { b.z = BR; b.vz = -b.vz * 0.5; }
      b.z = Math.min(b.z, GH - BR);
      return;
    }
    if (fl && fl.e.type === 'goal' && !this.inGoal && (sgn(b.vx) === sgn(b.x) || Math.abs(b.x) >= L - BR - 6)) {
      // a goal that would cross the line outside the posts curls in on its way: its velocity turns toward the mouth
      // (same speed, never past RL's 6000 cap), so it never goes through the back wall and never jumps sideways
      const lim = GW - BR - 15, tx = Math.max(0.05, (L - BR - Math.abs(b.x)) / Math.max(300, Math.abs(b.vx))), yAt = b.y + b.vy * tx, ex = Math.abs(yAt) - lim;
      if (ex > 0 && Math.abs(b.x) > L - 2500 && Math.abs(b.x) < L - BR - 5) {
        const sp = Math.hypot(b.vx, b.vy), dvy = -sgn(yAt) * Math.min(ex / tx, 2500 * h * 60); b.vy += dvy * Math.min(1, 4 * h);
        const sp2 = Math.hypot(b.vx, b.vy); if (sp2 > 0) { b.vx *= sp / sp2; b.vy *= sp / sp2; }
      }
      // at the back wall beside the goal it runs along the wall into the mouth (never into the wall)
      if (Math.abs(b.x) >= L - BR - 5 && Math.abs(b.y) > lim && Math.abs(b.x) < L + 20) {
        const sp = Math.max(1500, Math.hypot(b.vx, b.vy)); b.x = sgn(b.x) * (L - BR - 5); b.vy = -sgn(b.y) * Math.min(sp, 5500); b.vx = 0;
      } else if (Math.abs(b.x) >= L - BR - 6 && Math.abs(b.y) <= lim && Math.abs(b.vx) < 900) b.vx = sgn(b.x) * 1500; // in it goes
    }
    if (fl && Math.abs(b.x) > L - BR - 40 && !this.inGoal && fl.e.type !== 'goal') {
      if (Math.abs(b.x) > L - BR && (Math.abs(b.y) > GW - BR || b.z > GH - BR)) { b.x = sgn(b.x) * (L - BR); if (sgn(b.vx) === sgn(b.x)) b.vx = -b.vx * 0.6; }
    }
    if (fl && fl.e.type === 'goal') {
      if (Math.abs(b.x) > L + BR && Math.abs(b.y) < GW) { this.inGoal = sgn(b.x); }
      if (b.z < BR) { b.z = BR; b.vz = Math.abs(b.vz) * 0.4; }
      return;
    }
    if (fl) {
      // scripted shot or pass: it follows its arc; only the floor applies
      if (b.z < BR) { b.z = BR; b.vz = Math.abs(b.vz) * 0.5; }
      if (fl.phase === 'flight' && fl.done) this.flight = null;
      return;
    }
    // Rocket League ball (RocketSim RLConst): 3% air drag on the whole velocity, max 6000 uu/s, bounce factor 0.6,
    // surface friction; the arena's curved ramps (floor to wall and wall to ceiling) let it roll up and over the walls
    this.guardGoal(b);
    // the goal being played out: a loose ball going into that net goes in (the mouth only stops other balls)
    if (this.pendingGoal) { const ps = this.pendingGoal === 'A' ? 1 : -1; if (b.x * ps > L - BR && Math.abs(b.y) < GW - BR && b.z < GH - BR) { this.inGoal = ps; return; } }
    const dr = Math.max(0, 1 - BALL_DRAG * h);
    b.vx *= dr; b.vy *= dr; b.vz *= dr;
    const sp3 = Math.hypot(b.vx, b.vy, b.vz);
    if (sp3 > 6000) { const f = 6000 / sp3; b.vx *= f; b.vy *= f; b.vz *= f; }
    for (let it = 0; it < 2; it++) {
      const c = arenaContact(b.x, b.y, b.z, BR);
      if (!c) break;
      b.x += c.nx * c.pen; b.y += c.ny * c.pen; b.z += c.nz * c.pen;
      const vn = b.vx * c.nx + b.vy * c.ny + b.vz * c.nz;
      if (vn < 0) {
        const e = -vn < 140 ? 0 : BALL_BOUNCE; // slow contacts roll instead of bouncing
        b.vx -= (1 + e) * vn * c.nx; b.vy -= (1 + e) * vn * c.ny; b.vz -= (1 + e) * vn * c.nz;
        // friction on the surface: a hard bounce loses a little tangential speed, rolling barely any
        const keep = -vn > 300 ? 0.88 : 0.9985;
        const vn2 = b.vx * c.nx + b.vy * c.ny + b.vz * c.nz;
        b.vx = c.nx * vn2 + (b.vx - c.nx * vn2) * keep; b.vy = c.ny * vn2 + (b.vy - c.ny * vn2) * keep; b.vz = c.nz * vn2 + (b.vz - c.nz * vn2) * keep;
      }
    }
    if (b.z < BR) { b.z = BR; if (b.vz < 0) b.vz = 0; }
  };

  Pitch.prototype.stepPads = function (h) {
    this.pads.forEach((p) => {
      if (p.t > 0) { p.t -= h; return; }
      for (const k of this.cars) {
        if (k.dead > 0 || k.z > 60 || k.boost >= 100) continue;
        if (len(k.x - p.x, k.y - p.y) < (p.big ? 208 : 144)) { k.boost = Math.min(100, k.boost + (p.big ? 100 : 12)); p.t = p.big ? 10 : 4; break; }
      }
    });
  };

  /** Called by the app when a goal event is shown: the ball explodes in the net. */
  Pitch.prototype.goal = function (side) {
    const s = side === 'A' ? 1 : -1;
    const b = this.ball;
    // the shot is still on its way in: let it finish its flight and explode when it crosses the line
    if (!this.inGoal && this.flight && this.flight.e.type === 'goal' && this.flight.e.side === side && sgn(b.vx) === s && !this.hidden) { this.pendingGoal = side; this.pendingT = 0; this.restaged = 0; return; }
    // the scoring play hasn't been struck yet (its shooter is still getting there): the goal waits for the real shot
    if (!this.inGoal && this.cur && this.cur.e.type === 'goal' && this.cur.e.side === side && this.cur.phase !== 'flight' && !this.hidden) { this.pendingGoal = side; this.pendingT = 0; this.restaged = 0; return; }
    // the goal came before its play was set up (right after a kickoff, or while another play was running): play it now,
    // quickly, from where the ball is - it still goes in for real
    if (!this.inGoal && !this.hidden && this.stageGoalNow(side, this.lastT)) { this.pendingGoal = side; this.pendingT = 0; this.pendClock = null; this.restaged = 0; return; }
    this.explode(side);
  };
  /** Stage the side's latest goal right now (1.7 s to play it from where the ball is). */
  Pitch.prototype.stageGoalNow = function (side, t) {
    if (!this.game || t == null) return false;
    const evs = this.game.events; let gi = -1;
    for (let i = 0; i < evs.length; i++) if (evs[i].type === 'goal' && evs[i].side === side && evs[i].t <= (this.lastT || t) + 0.1) gi = i;
    if (gi < 0) return false;
    this.handled.add(gi); this.flight = null; this.cur = null;
    this.stage(Object.assign({}, evs[gi], { t: t + 1.7 }), t);
    return !!this.cur;
  };

  Pitch.prototype.explode = function (side) {
    const s = side === 'A' ? 1 : -1;
    const b = this.ball;
    this.pendingGoal = null;
    if (!this.inGoal) { b.x = s * (L + BR + 60); b.y = clamp(b.y, -GW + BR, GW - BR); }
    const col = side === 'A' ? BLUE : ORANGE;
    for (let i = 0; i < 3; i++) this.ring(b.x, b.y, col, 1800 + i * 1000, i * 0.1);
    this.burst(b.x, b.y, col, 70); this.burst(b.x, b.y, '#ffffff', 25);
    // the explosion knocks nearby cars away
    this.cars.forEach((k) => { const d = len(k.x - b.x, k.y - b.y); if (d < 2200) { k.md = Math.atan2(k.y - b.y, k.x - b.x); if (d < 1400) { k.avx = Math.cos(k.md) * (1800 * (1 - d / 2200) + 300); k.avy = Math.sin(k.md) * (1800 * (1 - d / 2200) + 300); } else k.avx = k.avy = null; k.v = 1800 * (1 - d / 2200) + 300; /* pushed away along its travel direction, the car itself doesn't spin round */ if (d < 1400) { k.vz = 500; k.z = Math.max(k.z, 18); k.air = true; } } });
    this.hidden = true; this.flight = null; this.cur = null; this.inGoal = s;
    this.shake = 0.5;
  };

  /* ---------- effects (real time) ---------- */
  Pitch.prototype.ring = function (x, y, color, r, delay) { this.fx.push({ k: 'ring', x, y, color, r, life: 0, max: 0.7, delay: delay || 0 }); };
  Pitch.prototype.burst = function (x, y, color, n) {
    for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), v = rnd(400, 3000); this.fx.push({ k: 'p', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color, life: 0, max: rnd(0.5, 1.2) }); }
  };

  /* ================= rendering ================= */
  const CY = 40 + W * S; // field centre (leaves room for the boost HUD underneath)
  const X = (x) => VW / 2 + x * S, Y = (y) => CY + y * S;
  const LIFT = 0.32; // screen offset per uu of height (light 3/4 view so aerials read)

  function fieldPath(ctx) {
    const pts = [[-L + C, -W], [L - C, -W], [L, -W + C], [L, -GW], [L + GD, -GW], [L + GD, GW], [L, GW], [L, W - C], [L - C, W], [-L + C, W], [-L, W - C], [-L, GW], [-L - GD, GW], [-L - GD, -GW], [-L, -GW], [-L, -W + C]];
    ctx.beginPath();
    pts.forEach(([x, y], k) => (k ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
    ctx.closePath();
  }

  Pitch.prototype.render = function (dtReal, countdown) {
    const ctx = this.ctx;
    if (!ctx) return;
    this._dt = dtReal;
    ctx.save();
    ctx.clearRect(0, 0, VW, VH);
    if (this.shake > 0) { this.shake -= dtReal; const m = this.shake * 10; ctx.translate(rnd(-m, m), rnd(-m, m)); }
    const th = this.theme, place = this.stadium && global.RLStadiums ? global.RLStadiums.get(this.stadium).flat : null; // the game's arena (js/stadiums.js)
    ctx.fillStyle = place ? place.bg : '#121A2E'; ctx.fillRect(-20, -20, VW + 40, VH + 40); // Midnight Ink
    if (th) { // event branding: the arena glows in the event's colours
      const gl = ctx.createRadialGradient(VW / 2, CY, 120, VW / 2, CY, VW * 0.62);
      gl.addColorStop(0, 'rgba(0,0,0,0)'); gl.addColorStop(1, rgba(th.a, 0.22)); ctx.fillStyle = gl; ctx.fillRect(0, 0, VW, VH);
    }
    // turf with mowing stripes and team-tinted halves
    ctx.save(); fieldPath(ctx); ctx.clip();
    // pitch: Midnight Ink, lifted slightly, with Azure (blue half) and Vermilion (orange half) tints
    if (place) { ctx.globalAlpha = 0.62; ctx.fillStyle = place.turf; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; }
    ctx.fillStyle = 'rgba(255,255,255,0.035)'; ctx.fillRect(0, 0, VW, VH);
    const g = ctx.createLinearGradient(X(-L), 0, X(L), 0);
    g.addColorStop(0, 'rgba(31,139,255,0.20)'); g.addColorStop(0.45, 'rgba(31,139,255,0.03)'); g.addColorStop(0.55, 'rgba(242,84,45,0.03)'); g.addColorStop(1, 'rgba(242,84,45,0.20)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    for (let k = -5; k < 5; k++) if (k % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.02)'; ctx.fillRect(X(k * 1024), 0, 1024 * S, VH); }
    ctx.fillStyle = 'rgba(31,139,255,0.32)'; ctx.fillRect(X(-L - GD), Y(-GW), GD * S, 2 * GW * S);
    ctx.fillStyle = 'rgba(242,84,45,0.32)'; ctx.fillRect(X(L), Y(-GW), GD * S, 2 * GW * S);
    ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 1;
    for (let k = 1; k < 7; k++) [-1, 1].forEach((s) => { ctx.beginPath(); ctx.moveTo(X(s * (L + (GD * k) / 7)), Y(-GW)); ctx.lineTo(X(s * (L + (GD * k) / 7)), Y(GW)); ctx.stroke(); });
    for (let k = -3; k <= 3; k++) [-1, 1].forEach((s) => { ctx.beginPath(); ctx.moveTo(X(s * L), Y((GW * k) / 4)); ctx.lineTo(X(s * (L + GD)), Y((GW * k) / 4)); ctx.stroke(); });
    ctx.restore();
    // markings
    ctx.strokeStyle = th ? rgba(th.b, 0.55) : 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(X(0), Y(-W)); ctx.lineTo(X(0), Y(W)); ctx.stroke();
    ctx.beginPath(); ctx.arc(X(0), Y(0), 1000 * S, 0, Math.PI * 2); ctx.stroke();
    if (th) { ctx.strokeStyle = rgba(th.c, 0.5); ctx.beginPath(); ctx.arc(X(0), Y(0), 1000 * S - 5, 0, Math.PI * 2); ctx.stroke(); }
    [-1, 1].forEach((s) => {
      ctx.strokeStyle = s < 0 ? 'rgba(31,139,255,0.45)' : 'rgba(242,84,45,0.45)';
      ctx.beginPath(); ctx.moveTo(X(s * L), Y(-1800)); ctx.lineTo(X(s * (L - 1300)), Y(-1800)); ctx.lineTo(X(s * (L - 1300)), Y(1800)); ctx.lineTo(X(s * L), Y(1800)); ctx.stroke();
    });
    // boost pads (dim while respawning)
    this.pads.forEach((p) => {
      const on = p.t <= 0;
      if (p.big) {
        ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 11, 0, Math.PI * 2); ctx.fillStyle = on ? 'rgba(242,84,45,0.25)' : 'rgba(255,255,255,0.04)'; ctx.fill();
        ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 6.5, 0, Math.PI * 2); ctx.fillStyle = on ? '#F2542D' : 'rgba(255,255,255,0.12)'; ctx.fill();
      } else { ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 3.6, 0, Math.PI * 2); ctx.fillStyle = on ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.1)'; ctx.fill(); }
    });
    fieldPath(ctx); ctx.strokeStyle = th ? rgba(th.a, 0.95) : 'rgba(210,225,255,0.75)'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeStyle = BLUE; ctx.beginPath(); ctx.moveTo(X(-L), Y(-GW)); ctx.lineTo(X(-L), Y(GW)); ctx.stroke();
    ctx.strokeStyle = ORANGE; ctx.beginPath(); ctx.moveTo(X(L), Y(-GW)); ctx.lineTo(X(L), Y(GW)); ctx.stroke();

    const b = this.ball;
    // shadows first
    this.cars.forEach((k) => { if (k.dead > 0) return; const hz = Math.max(0, k.z - 17), q = 1 - Math.min(0.55, hz / 1400); ctx.beginPath(); ctx.ellipse(X(k.x), Y(k.y) + 2, 13 * q, 9 * q, k.hd, 0, Math.PI * 2); ctx.fillStyle = `rgba(0,0,0,${0.32 * (1 - Math.min(0.6, hz / 1500))})`; ctx.fill(); });
    if (!this.hidden) { ctx.beginPath(); ctx.ellipse(X(b.x), Y(b.y) + 2, 11 * (1 - Math.min(0.4, b.z / 4000)), 8 * (1 - Math.min(0.4, b.z / 4000)), 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill(); }
    // draw order by height so aerials sit on top
    const items = this.cars.filter((k) => k.dead <= 0).map((k) => ({ k, z: k.z }));
    if (!this.hidden) items.push({ ball: true, z: b.z });
    items.sort((p, q) => p.z - q.z).forEach((it) => (it.ball ? this.drawBall(ctx) : this.drawCar(ctx, it.k)));
    // effects
    this.fx = this.fx.filter((f) => {
      if (f.delay > 0) { f.delay -= dtReal; return true; }
      f.life += dtReal;
      const p = f.life / f.max;
      if (p >= 1) return false;
      if (f.k === 'txt') {
        ctx.font = '700 12px "Inter Tight", Inter, sans-serif'; ctx.textAlign = 'center';
        const fc = f.car;
        const tx = clamp(fc ? X(fc.x) : X(f.x), 90, VW - 90);
        const ty = clamp(fc ? Y(fc.y) - (fc.z - 17) * S * LIFT - 32 * (1 + Math.min(0.6, (fc.z - 17) / 1600)) - p * 8 : Y(f.y) - (f.z - BR) * S * LIFT - 22 - p * 14, 20, VH - 70);
        ctx.globalAlpha = p < 0.75 ? 1 : (1 - p) * 4;
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(f.text, tx + 1, ty + 1); ctx.fillStyle = '#ffffff'; ctx.fillText(f.text, tx, ty);
        ctx.globalAlpha = 1;
      } else if (f.k === 'wh') {
        // the four wheels light up where they touched the ball
        const fc = f.car, wsc = 1 + Math.min(0.6, (fc.z - 17) / 1600);
        ctx.save(); ctx.translate(X(fc.x), Y(fc.y) - (fc.z - 17) * S * LIFT); ctx.rotate(fc.hd); ctx.scale(wsc, wsc);
        [[-8, -9], [-8, 9], [9, -9], [9, 9]].forEach(([wx, wy]) => {
          ctx.beginPath(); ctx.arc(wx, wy, 2.5 + 4 * p, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - p)})`; ctx.fill();
          ctx.beginPath(); ctx.arc(wx, wy, 2.2, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 1 - p; ctx.fill(); ctx.globalAlpha = 1;
        });
        ctx.restore();
      } else if (f.k === 'skid') {
        ctx.fillStyle = `rgba(255,255,255,${0.14 * (1 - p)})`; ctx.fillRect(X(f.x) - 1.5, Y(f.y) - 1.5, 3, 3);
      } else if (f.k === 'ring') {
        ctx.beginPath(); ctx.arc(X(f.x), Y(f.y) - (f.z || 0) * S * LIFT, f.r * S * p + 4, 0, Math.PI * 2);
        ctx.strokeStyle = f.color; ctx.globalAlpha = 1 - p; ctx.lineWidth = 4 * (1 - p) + 1; ctx.stroke(); ctx.globalAlpha = 1;
      } else {
        f.x += f.vx * dtReal; f.y += f.vy * dtReal; f.vx *= 0.93; f.vy *= 0.93;
        ctx.beginPath(); ctx.arc(X(f.x), Y(f.y) - (f.z || 0) * S * LIFT, 3.4 * (1 - p) + 1, 0, Math.PI * 2);
        ctx.fillStyle = f.color; ctx.globalAlpha = 1 - p; ctx.fill(); ctx.globalAlpha = 1;
      }
      return true;
    });
    if (!this.noMeters) this.drawHud(ctx); // (a live match shows them in its overlay, js/scorebug.js)
    if (countdown) {
      ctx.font = '700 84px "Inter Tight", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText(countdown, VW / 2 + 3, CY + 3);
      ctx.fillStyle = '#ffffff'; ctx.fillText(countdown, VW / 2, CY);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
  };

  Pitch.prototype.drawBall = function (ctx) {
    const b = this.ball;
    const sc = 1 + Math.min(0.9, (b.z - BR) / 1500);
    const px = X(b.x), py = Y(b.y) - (b.z - BR) * S * LIFT;
    b.trail.push([px, py]); if (b.trail.length > 12) b.trail.shift();
    if (len(b.vx, b.vy) > 1800 && b.trail.length > 2) {
      ctx.lineCap = 'round';
      for (let i = 1; i < b.trail.length; i++) {
        ctx.strokeStyle = `rgba(255,255,255,${(i / b.trail.length) * 0.32})`; ctx.lineWidth = (i / b.trail.length) * 11 * sc;
        ctx.beginPath(); ctx.moveTo(b.trail[i - 1][0], b.trail[i - 1][1]); ctx.lineTo(b.trail[i][0], b.trail[i][1]); ctx.stroke();
      }
    }
    const r = 10.5 * sc;
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2);
    const bg = ctx.createRadialGradient(px - r * 0.3, py - r * 0.35, 1, px, py, r);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, 'rgba(255,255,255,0.72)'); ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = 'rgba(18,26,46,0.75)'; ctx.lineWidth = 1.4; ctx.stroke();
    // panel lines so it reads as the RL ball
    ctx.strokeStyle = 'rgba(18,26,46,0.3)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(px, py, r * 0.45, 0, Math.PI * 2); ctx.stroke();
  };

  Pitch.prototype.drawCar = function (ctx, k) {
    const col = k.side === 'A' ? BLUE : ORANGE;
    const fl = k.flip, fp = fl ? fl.t / fl.dur : 0;
    const hop = fl ? Math.sin(Math.PI * fp) * (fl.kind === 'half' || fl.kind === 'back' ? 70 : fl.kind === 'wave' ? 14 : 55) : 0;
    const lift = (k.z - 17 + hop) * S * LIFT;
    const sc = 1 + Math.min(0.6, (k.z - 17) / 1600);
    const px = X(k.x), py = Y(k.y) - lift;
    const c = Math.cos(k.hd), s = Math.sin(k.hd);
    if (k.hasFlip) {
      // holding a reset flip: a pulsing ring of the four wheel lights
      const pu = 0.55 + 0.45 * Math.sin(performance.now() / 90);
      ctx.beginPath(); ctx.arc(px, py, 19 * sc, 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.4 * pu})`; ctx.lineWidth = 2; ctx.stroke();
      for (let q = 0; q < 4; q++) { const a = k.hd + Math.PI / 4 + (q * Math.PI) / 2; ctx.beginPath(); ctx.arc(px + Math.cos(a) * 19 * sc, py + Math.sin(a) * 19 * sc, 2.4, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); }
    }
    if (k.wall) { ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, Y(k.y)); ctx.stroke(); }
    // supersonic trail / boost flame
    if (k.v > 2200) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
      [-5, 5].forEach((o) => { ctx.beginPath(); ctx.moveTo(px - c * 14 - s * o, py - s * 14 + c * o); ctx.lineTo(px - c * 46 - s * o, py - s * 46 + c * o); ctx.stroke(); });
    }
    if (k.boosting) {
      for (let j = 0; j < 5; j++) {
        const d = 15 + j * 6 + rnd(0, 3);
        ctx.beginPath(); ctx.arc(px - c * d * sc, py - s * d * sc, (5 - j * 0.8) * sc, 0, Math.PI * 2);
        ctx.fillStyle = j < 2 ? 'rgba(255,255,255,0.85)' : 'rgba(242,84,45,0.6)'; ctx.fill();
      }
    }
    if (this._dt > 0) {
      if (k.slide && k.z < 30) [-1, 1].forEach((o) => this.fx.push({ k: 'skid', x: k.x - c * 110 - s * 70 * o, y: k.y - s * 110 + c * 70 * o, life: 0, max: 0.8, delay: 0 })); // tyre marks
      if (k.boosting && k.z > 40) this.fx.push({ k: 'p', x: k.x - c * 130, y: k.y - s * 130, z: k.z - 17, vx: -c * 260 + rnd(-60, 60), vy: -s * 260 + rnd(-60, 60), color: 'rgba(242,84,45,0.85)', life: 0, max: 0.4, delay: 0 }); // boost trail hangs in the air
    }
    // flip rotation seen from above: the body foreshortens (and shows its dark underside) as it rolls
    let ang = k.hd, fx = 1, fy = 1, under = false;
    if (fl) {
      const rot = Math.cos(2 * Math.PI * Math.min(1, fp * 1.15));
      if (fl.kind === 'front') fx = rot;
      else if (fl.kind === 'side') fy = rot;
      else if (fl.kind === 'diag' || fl.kind === 'speed') { fx = 0.5 + 0.5 * rot; fy = rot; ang += fl.side * 0.35 * Math.sin(Math.PI * fp); }
      else if (fl.kind === 'back') { fx = Math.cos(2 * Math.PI * Math.min(1, fp * 1.15)); ang += 0.25 * fl.side * Math.sin(Math.PI * fp); } // musty: backflip off the hood
      else if (fl.kind === 'wave') { fx = 1.12 - 0.2 * Math.sin(Math.PI * fp); fy = 0.95; }
      else if (fl.kind === 'spin') { ang += 4 * Math.PI * fp; fy = Math.cos(2 * Math.PI * fp); }
      else if (fl.kind === 'r180') { const q = fp < 0.45 ? fp / 0.45 : fp > 0.7 ? 1 - (fp - 0.7) / 0.3 : 1; ang += Math.PI * (q * q * (3 - 2 * q)); fx = fp > 0.4 && fp < 0.75 ? Math.cos(2 * Math.PI * (fp - 0.4) / 0.35) : 1; }
      else if (fl.kind === 'half') { const q = Math.min(1, fp / 0.65); ang = fl.hd0 + Math.PI * (q * q * (3 - 2 * q)); fx = q < 0.5 ? Math.cos(Math.PI * q) : 1; }
    } else if (k.z > 22 && !k.wall) {
      fy = Math.cos(k.roll || 0); // air roll
      if (k.tornado) { ang += k.spin; fy = Math.cos(k.spin * 0.5); } // tornado spin
      if (k.vz > 150 || k.boosting) fx = 0.82; // nose up while climbing
    }
    under = fx < 0 || fy < 0; fx = Math.max(0.28, Math.abs(fx)); fy = Math.max(0.3, Math.abs(fy));
    if (k.jumpT > 0) { fx *= 1.08; fy *= 0.9; } // stretch on takeoff
    if (k.landT > 0) { const q = k.landT / 0.18; fx *= 1 - 0.1 * q; fy *= 1 + 0.14 * q; } // squash on landing
    ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.scale(sc * fx, sc * fy);
    const WH = [[-11, -10.5], [-11, 7], [6, -10.5], [6, 7]];
    const wheels = (inset, colr) => { ctx.fillStyle = colr; WH.forEach(([wx, wy]) => { rr(ctx, wx, wy + (wy < 0 ? inset : -inset), 6.5, 3.5, 1.2); ctx.fill(); }); };
    if (!under) wheels(0, '#0b1020');
    ctx.fillStyle = col; rr(ctx, -14, -8.5, 29, 17, 5); ctx.fill();
    if (under) { ctx.fillStyle = 'rgba(18,26,46,0.55)'; rr(ctx, -14, -8.5, 29, 17, 5); ctx.fill(); wheels(3, 'rgba(11,16,32,0.95)'); ctx.restore(); ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.scale(sc * fx, sc * fy); ctx.globalAlpha = 0; }
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(ctx, -12, -6.5, 10, 13, 3); ctx.fill();
    ctx.fillStyle = 'rgba(18,26,46,0.9)'; rr(ctx, 1, -6, 8, 12, 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(12, -6.5, 2.5, 3.5); ctx.fillRect(12, 3, 2.5, 3.5);
    ctx.restore();
    ctx.font = '600 11px Inter, system-ui, sans-serif'; ctx.textAlign = 'center';
    const ly = clamp(py - 15 * sc, 12, VH - 60), lx = clamp(px, 40, VW - 40);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(k.name, lx + 1, ly + 1);
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fillText(k.name, lx, ly);
  };

  /** Broadcast-style boost meters along the bottom. */
  Pitch.prototype.drawHud = function (ctx) {
    const y0 = VH - 34;
    ['A', 'B'].forEach((side) => {
      const team = this.cars.filter((k) => k.side === side);
      team.forEach((k, i) => {
        const w = 160, gap = 12;
        const x0 = side === 'A' ? 24 + i * (w + gap) : VW - 24 - (3 - i) * (w + gap) + gap;
        ctx.fillStyle = 'rgba(255,255,255,0.06)'; rr(ctx, x0, y0, w, 26, 6); ctx.fill();
        ctx.font = '600 11px Inter, system-ui, sans-serif'; ctx.textAlign = 'left';
        ctx.fillStyle = k.dead > 0 ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.9)';
        ctx.fillText(k.name.length > 13 ? k.name.slice(0, 12) + '…' : k.name, x0 + 8, y0 + 12);
        ctx.textAlign = 'right'; ctx.font = '700 11px "Inter Tight", Inter, sans-serif';
        ctx.fillText(k.dead > 0 ? 'DEMO' : String(Math.round(k.boost)), x0 + w - 8, y0 + 12);
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x0 + 8, y0 + 17, w - 16, 4);
        ctx.fillStyle = side === 'A' ? BLUE : ORANGE; ctx.fillRect(x0 + 8, y0 + 17, ((w - 16) * k.boost) / 100, 4);
      });
    });
  };

  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  Pitch.VW = VW; Pitch.VH = VH;
  global.RLPitch = Pitch;
  global.RLPitch.contactGap = contactGap;
  global.RLPitch.STYLES = STYLES;
  global.RLPitch.wallBlendOf = wallBlendOf;
  global.RLPitch.surfaceOf = surfaceOf;
  global.RLPitch.carFrame = carFrame;
  global.RLPitch.dodgeAngle = dodgeAngle;
  global.RLPitch.contactNormal = contactNormal;
  Object.defineProperty(Pitch.prototype, 'theme', { configurable: true, get() { return this._theme || null; }, set(v) { this._theme = v || null; applyTeamColors(this._theme); } });
  Pitch.teamColors = teamColors;
  global.RLPitch.RAMP = RAMP;
})(window);
