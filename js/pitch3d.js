/* RL Esports Simulator — 3D broadcast view of a live match (three.js, js/vendor/three.min.js).
 *
 * It draws the same simulation as the 2D top-down pitch (js/pitch.js): the cars, ball, boost pads and effects come
 * from that Pitch object, so both views always show the same play. This file only adds the look:
 *   - a Rocket League-style arena at the game's real size (10240 x 8192 uu field, cut corners, 2044 uu ceiling,
 *     goals 1786 wide / 642 high / 880 deep), with turf, lines, glass walls, team-coloured light strips and stands
 *   - Octane-shaped cars in team colours (with the team's own colour as an accent), turning wheels, boost flames,
 *     supersonic streaks, flips, air rolls, wall rides and demolitions
 *   - the ball with its panel texture, spin and speed trail; boost pads that go dark while they respawn
 *   - cameras: an automatic broadcast director, a side-on broadcast camera, ball cam behind the player on the ball,
 *     and a high tactical camera; goal replays in slow motion from a chase and a goal-line camera
 *   - a 2D layer on top for player names, boost meters, the kickoff countdown and the replay banner
 * Coordinates: the simulation uses unreal units with z up; three.js uses y up. 1 uu = 0.01 three.js units.
 */
/* ================= the decals: 200 looks for the one car model =================
   Drawn on a canvas: the car from above and from both sides, unrolled (200 units long, 104 wide, 66 high), then laid onto the
   paint. The body keeps its side's colour; the pattern uses lighter and darker shades of it, white, black
   and the team's own colour (acc). At a host city's event the whole pattern is in the city's colours: its third colour is the
   accent, its deep tone stands in for black and its light tone for white, and some designs carry its name. */
(function (global) {
  'use strict';
  const W = 200, HT = 104, HS = 66, PAD = 30, TAU = Math.PI * 2;
  const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = (s) => { let a = s | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const rgb = (h) => { const n = parseInt(String(h).replace('#', ''), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mix = (a, b, k) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  const dist = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const lumi = (c) => { const p = rgb(c); return (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255; };
  const palette = (base, team, other, host) => {
    const bad = (c) => dist(c, base) < 110 || (other && dist(c, other) < 130), h = host && host.a ? [host.c, host.a, host.b].filter((c) => /^#[0-9a-f]{6}$/i.test(c || '')) : [];
    // the accent: a colour of the city that neither side drives in (brightened if it has to be), else the team's own
    let acc = h.length ? h.concat(h.map((c) => mix(c, '#ffffff', 0.45)), h.map((c) => mix(c, '#ffffff', 0.72))).find((c) => !bad(c) && lumi(c) > 0.2) || '#ffffff' : team || '#ffffff'; if (bad(acc)) acc = ['#ffd21f', '#ffffff', '#101624', '#e11d48', '#22c1e6', '#7c3aed'].find((c) => !bad(c)) || '#101624';
    const deep = h.slice().sort((a, b) => lumi(a) - lumi(b))[0], ink = deep ? mix(deep, '#05070c', lumi(deep) > 0.3 ? 0.8 : lumi(deep) > 0.12 ? 0.6 : 0.25) : '#0b0e15', pale = h.length ? mix(h.slice().sort((a, b) => lumi(b) - lumi(a))[0], '#ffffff', 0.84) : '#f4f7fb', d = deep ? mix(ink, base, 0.22) : mix(base, '#05070c', 0.62);
    // every tone has to stand out from the car it is on and must not look like the other side's car
    const fit = (list, near) => list.find((c) => dist(c, base) >= near && (!other || dist(c, other) >= 85)) || list.slice().sort((a, b) => (other ? Math.min(dist(b, base) * 1.4, dist(b, other)) - Math.min(dist(a, base) * 1.4, dist(a, other)) : 0))[0], up = (k) => mix(base, '#ffffff', k), down = (k) => mix(base, ink, k);
    return { base, acc,
      dark: fit([d, down(0.72), down(0.5), up(0.5)], 60), deep: fit([deep ? down(0.4) : mix(base, '#05070c', 0.36), down(0.28), up(0.3)], 34),
      light: fit([h.length ? mix(mix(base, acc, 0.35), '#ffffff', 0.42) : up(0.5), up(0.5), up(0.32), down(0.25), down(0.42)], 34), pale: fit([h.length ? mix(mix(base, acc, 0.3), '#ffffff', 0.74) : up(0.8), up(0.72), up(0.42), down(0.42), down(0.6)], 55),
      white: fit([pale, up(0.86), up(0.55), acc, down(0.75)], 80), black: fit([ink, '#0b0e15', down(0.8), down(0.6), up(0.6)], 80) };
  };
  // ---- small drawing helpers. v: { top, H, mid, mir } (mir: this side is seen mirrored - only lettering cares)
  const poly = (g, pts, c) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = c; g.fill(); };
  const line = (g, pts, c, w, cap) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.strokeStyle = c; g.lineWidth = w; g.lineCap = cap || 'butt'; g.lineJoin = 'round'; g.stroke(); };
  const disc = (g, x, y, r, c) => { g.beginPath(); g.arc(x, y, Math.max(0.01, r), 0, TAU); g.fillStyle = c; g.fill(); };
  const ring = (g, x, y, r, c, w) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
  const box = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const fade = (g, x0, x1, a, b) => { const q = g.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
  const alpha = (c, a) => { const p = rgb(c); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; };
  const star = (g, x, y, r, c, n, k, rot) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = (rot || 0) + i * Math.PI / n, q = i % 2 ? r * k : r; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } poly(g, p, c); };
  const blob = (g, R, x, y, r, c, rough) => { const n = 11, p = []; for (let i = 0; i < n; i++) { const q = r * (1 - rough + R() * rough * 2), a = i / n * TAU; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q * 0.75]); } g.beginPath(); for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; i ? g.quadraticCurveTo(a[0], a[1], m[0], m[1]) : g.moveTo((p[n - 1][0] + a[0]) / 2, (p[n - 1][1] + a[1]) / 2) || g.quadraticCurveTo(a[0], a[1], m[0], m[1]); } g.closePath(); g.fillStyle = c; g.fill(); };
  const text = (g, v, s, x, y, h, c, c2) => { g.save(); g.translate(x, y); if (v.top) { g.scale(1, -1); g.rotate(-Math.PI / 2); } else if (v.mir) g.scale(-1, 1); /* (the roof picture is seen from below) */ g.font = `italic 900 ${h}px "Arial Black", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (c2) { g.strokeStyle = c2; g.lineWidth = h * 0.16; g.lineJoin = 'round'; g.strokeText(s, 0, 0); } g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); };
  // both halves of the roof the same: draw the upper half, then mirrored below the middle line
  const twin = (g, v, f) => { if (!v.top) { f(g, HS); return; } g.save(); g.beginPath(); g.rect(-PAD, -4, W + PAD * 2, HT / 2 + 4); g.clip(); f(g, HT / 2); g.restore(); g.save(); g.translate(0, HT); g.scale(1, -1); g.beginPath(); g.rect(-PAD, -4, W + PAD * 2, HT / 2 + 4); g.clip(); f(g, HT / 2); g.restore(); };
  const L = -PAD, E = W + PAD;
  /* ---- the 50 patterns: (g, v, C, o, R) ---- */
  /** draw something that throws a soft shadow (light from the front, above) */
  const lift = (g, v, h, f) => { const k = v.k || 4; g.save(); g.shadowColor = 'rgba(4,6,12,.6)'; g.shadowBlur = h * 1.3 * k; g.shadowOffsetX = -0.74 * h * k; g.shadowOffsetY = 0.67 * h * k; f(); g.restore(); };
  /** places for n round things of radius r that do not cover each other much; steady, from R */
  const places = (v, R, n, r, gap) => { const l = []; for (let i = 0; i < n; i++) { let b = null, bd = -1e9; for (let t = 0; t < 14; t++) { const x = R() * 210 - 5, y = R() * v.H, z = r * (0.75 + R() * 0.5), d = l.reduce((m, o) => Math.min(m, Math.hypot(o[0] - x, o[1] - y) - o[2] - z), 99); if (d > bd) { bd = d; b = [x, y, z]; } } if (bd > (gap == null ? -r * 0.25 : gap)) l.push(b); } return l; };
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const K = {
    // ---- the third hundred
    deco(g, v, C, o) { const r = o.r; for (let j = -1, y = 0; y < v.H + r * 2; j++, y += r * 0.5) for (let x = L + (j % 2 ? r : 0); x < E + r; x += r * 2) { disc(g, x, y, r, C[o.c[0]]); for (let i = 0; i < 9; i++) { const a = Math.PI + i * Math.PI / 8; line(g, [[x, y], [x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94]], C[o.c[1]], 0.6); } ring(g, x, y, r * 0.95, C[o.c[1]], 1); disc(g, x, y, r * 0.34, C[o.c[2]]); ring(g, x, y, r * 0.34, C[o.c[1]], 0.6); } },
    zigzag(g, v, C, o) { const a = o.a, f = (y, k) => { const p = []; for (let x = L, i = 0; x <= E + o.r; x += o.r, i++) p.push([x, y + (i % 2 ? a : 0)]); line(g, p, C[k], o.w); }; const y0 = v.top ? v.mid - Math.ceil(v.mid / (o.gap * o.c.length)) * o.gap * o.c.length : -a; for (let y = y0 - a / 2, i = 0; y < v.H + a; y += o.gap, i++) { const k = o.c[i % o.c.length]; if (k !== 'none') f(y, k); } },
    memphis(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = R() * W, y = R() * v.H, a = R() * TAU, r = o.r * (0.7 + R() * 0.6), c = C[o.c[i % o.c.length]]; g.save(); g.translate(x, y); g.rotate(a); const k = i % 6; if (k === 0) { g.beginPath(); for (let q = 0; q <= 24; q++) g[q ? 'lineTo' : 'moveTo'](-r * 1.5 + q * r * 0.125, Math.sin(q * 0.9) * r * 0.32); g.strokeStyle = c; g.lineWidth = r * 0.24; g.lineCap = g.lineJoin = 'round'; g.stroke(); } else if (k === 1) ring(g, 0, 0, r * 0.7, c, r * 0.26); else if (k === 2) line(g, [[-r * 1.2, 0], [-r * 0.6, -r * 0.6], [0, 0], [r * 0.6, -r * 0.6], [r * 1.2, 0]], c, r * 0.26); else if (k === 3) poly(g, [[0, -r * 0.8], [r * 0.8, r * 0.6], [-r * 0.8, r * 0.6]], c); else if (k === 4) { g.beginPath(); g.arc(0, 0, r * 0.8, 0, Math.PI); g.closePath(); g.fillStyle = c; g.fill(); } else for (let q = 0; q < 9; q++) disc(g, (q % 3 - 1) * r * 0.55, (Math.floor(q / 3) - 1) * r * 0.55, r * 0.15, c); g.restore(); } },
    guilloche(g, v, C, o) { const f = (x, y, r) => { for (let q = 0; q < o.c.length; q++) { g.beginPath(); const n = o.n + q * 2; for (let i = 0; i <= 360; i++) { const t = i / 360 * TAU * o.t, z = r * (0.62 + 0.38 * Math.cos(t * n / o.t)) * (1 - q * 0.18); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(t) * z, y + Math.sin(t) * z); } g.closePath(); g.strokeStyle = C[o.c[q]]; g.lineWidth = o.w || 0.9; g.stroke(); } }; if (v.top) { f(154, v.mid, 46); f(66, v.mid, 40); } else { f(97, 36, 36); f(38, 24, 22); f(160, 24, 22); } },
    slabs(g, v, C, o) { o.b.forEach(([x, w, k, d]) => { const D = d == null ? 34 : d; if (v.top) { poly(g, [[x + D, -4], [x + D + w, -4], [x + w, v.mid], [x + D + w, v.H + 4], [x + D, v.H + 4], [x, v.mid]], C[k]); } else poly(g, [[x + D, -4], [x + D + w, -4], [x + w - D * 0.35, v.H + 4], [x - D * 0.35, v.H + 4]], C[k]); }); },
    livery(g, v, C, o) { o.b.forEach(([a, b, w0, w1, k, ph]) => { const f = (x) => { const u = clamp01((x + 10) / 215), e = u * u * (3 - 2 * u); return a + (b - a) * e + Math.sin(u * 5 + (ph || 0)) * 0.05; }, wd = (x) => { const u = clamp01((x + 10) / 215); return w0 + (w1 - w0) * u; }, draw1 = (m) => { const H = v.top ? HT / 2 : HS, y = (z) => (m > 0 ? z * H : v.H - z * H), p = [], q = []; for (let x = L; x <= E; x += 4) { p.push([x, y(f(x) - wd(x) / 2)]); q.unshift([x, y(f(x) + wd(x) / 2)]); } poly(g, p.concat(q), C[k]); }; draw1(1); if (v.top) draw1(-1); }); },
    sketch(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = R() * W, y = R() * v.H, a = R() < 0.5 ? 0.75 : -0.75, l = o.r * (0.6 + R() * 0.8), n = 5 + Math.floor(R() * 5), c = C[o.c[i % o.c.length]]; for (let q = 0; q < n; q++) { const X = x + Math.cos(a + 1.57) * q * o.gap, Y = y + Math.sin(a + 1.57) * q * o.gap, z = l * (0.8 + R() * 0.4); line(g, [[X - Math.cos(a) * z / 2, Y - Math.sin(a) * z / 2], [X + (R() - 0.5) * 2, Y + (R() - 0.5) * 2], [X + Math.cos(a) * z / 2, Y + Math.sin(a) * z / 2]], c, 0.5 + R() * 0.5, 'round'); } } },
    spray(g, v, C, o, R) { const c = o.c, front = !o.rear; c.forEach((k, j) => { for (let i = 0; i < o.n; i++) { const u = Math.pow(R(), 1.7 - j * 0.3), x = front ? E - PAD + 6 - u * (o.len - j * 24) : u * (o.len - j * 24) - 8, y = R() * (v.H + 6) - 3, t = clamp01(u * 1.1); disc(g, x, y, (1 - t) * o.r * (0.4 + R()) + 0.2, C[k]); } }); },
    constel(g, v, C, o, R) { const p = []; for (let i = 0; i < o.n; i++) p.push([R() * W, R() * v.H, 1.1 + R() * 1.9]); p.forEach((a, i) => { const q = p.map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1]), j]).filter((x) => x[1] > i && x[0] < o.r).sort((x, y) => x[0] - y[0]).slice(0, 2); q.forEach(([, j]) => line(g, [a, p[j]], C[o.c[1]], 0.8)); }); p.forEach(([x, y, r], i) => { if (i % 4 === 0) star(g, x, y, r * 2.4, C[o.c[0]], 4, 0.28, 0.4); else disc(g, x, y, r, C[o.c[0]]); }); },
    plait(g, v, C, o) { const w = o.w, m = v.top ? [v.mid - 30, v.mid, v.mid + 30] : [20, 46]; m.forEach((y) => { for (let n = 0; n < 2; n++) for (let q = 0; q < 3; q++) { const f = (x) => y + Math.sin(x * o.f + q * TAU / 3) * o.a, z = (x) => Math.cos(x * o.f + q * TAU / 3); for (let x = L; x < E; x += 3) { if ((z(x) > 0 ? 1 : 0) !== n) continue; line(g, [[x - 0.6, f(x - 0.6)], [x + 3.6, f(x + 3.6)]], C.black, w + 1.6); } for (let x = L; x < E; x += 3) { if ((z(x) > 0 ? 1 : 0) !== n) continue; line(g, [[x - 0.6, f(x - 0.6)], [x + 3.6, f(x + 3.6)]], C[o.c[q % o.c.length]], w); } } }); },
    trispan(g, v, C, o, R) { const s = o.r, h = s * 0.866; for (let j = 0, y = -h; y < v.H + h; j++, y += h) for (let i = 0, x = L - s; x < E + s; i++, x += s / 2) { const up = (i + j) % 2, u = o.front ? clamp01((x - 20) / 180) : o.rear ? clamp01((190 - x) / 180) : 0.6; if (R() > u * (o.k || 1)) continue; const z = 0.9; poly(g, up ? [[x + s / 2 * (1 - z), y + h * z], [x + s / 2, y + h * (1 - z)], [x + s / 2 + s / 2 * z, y + h * z]] : [[x + s / 2 * (1 - z), y + h * (1 - z)], [x + s / 2 + s / 2 * z, y + h * (1 - z)], [x + s / 2, y + h * z]], C[o.c[Math.floor(R() * o.c.length)]]); } },
    curls(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = R() * W, y = R() * v.H, r = o.r * (0.6 + R() * 0.7), a = R() * TAU, d = R() < 0.5 ? 1 : -1, p = []; for (let t = 0; t < 30; t++) { const q = r * Math.pow(0.9, t); p.push([x + Math.cos(a + d * t * 0.34) * q, y + Math.sin(a + d * t * 0.34) * q]); } const tx = x + Math.cos(a - d * 0.5) * r * 1.7, ty = y + Math.sin(a - d * 0.5) * r * 1.7; for (let t = 0; t < p.length - 1; t++) line(g, [p[t], p[t + 1]], C[o.c[i % o.c.length]], o.w * (1 - t / 34) + 0.5, 'round'); g.beginPath(); g.moveTo(p[0][0], p[0][1]); g.quadraticCurveTo(x + Math.cos(a - d * 0.3) * r * 1.35, y + Math.sin(a - d * 0.3) * r * 1.35, tx, ty); g.strokeStyle = C[o.c[i % o.c.length]]; g.lineWidth = o.w; g.lineCap = 'round'; g.stroke(); } },
    // ---- for the decals with colours of their own (o.c holds real colours)
    balls(g, v, C, o, R) { places(v, R, o.n, o.r, o.gap).forEach(([x, y, r], i) => { const c = o.c[i % o.c.length], f = g.createRadialGradient(x + r * 0.35, y - r * 0.4, r * 0.05, x, y, r); f.addColorStop(0, mix(c, '#ffffff', 0.75)); f.addColorStop(0.35, c); f.addColorStop(0.82, mix(c, '#05070c', 0.42)); f.addColorStop(1, mix(c, '#ffffff', 0.12)); lift(g, v, 2.6, () => disc(g, x, y, r, f)); g.save(); g.translate(x + r * 0.34, y - r * 0.46); g.rotate(0.6); g.beginPath(); g.ellipse(0, 0, r * 0.28, r * 0.13, 0, 0, TAU); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill(); g.restore(); if (o.pool) { g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); disc(g, x, y, r * 0.46, 'rgba(255,255,255,.9)'); g.restore(); g.fillStyle = '#0b0e15'; g.font = `900 ${r * 0.62}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(x, y); if (v.top) { g.scale(1, -1); g.rotate(-Math.PI / 2); } else if (v.mir) g.scale(-1, 1); g.fillText(String(i % 15 + 1), 0, 0); g.restore(); } }); },
    donuts(g, v, C, o, R) { places(v, R, o.n, o.r).forEach(([x, y, r], i) => { const c = o.c[i % o.c.length], ringOf = (q, w, k) => { g.beginPath(); g.arc(x, y, q, 0, TAU); g.strokeStyle = k; g.lineWidth = w; g.stroke(); }; lift(g, v, 2.8, () => ringOf(r * 0.68, r * 0.64, '#c98545')); g.beginPath(); for (let a = 0; a <= 40; a++) { const t = a / 40 * TAU, q = r * (0.93 + 0.045 * Math.sin(t * 7 + i)); g[a ? 'lineTo' : 'moveTo'](x + Math.cos(t) * q, y + Math.sin(t) * q); } for (let a = 40; a >= 0; a--) { const t = a / 40 * TAU, q = r * (0.42 + 0.03 * Math.sin(t * 5 + i)); g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } g.closePath(); g.fillStyle = c; g.fill('evenodd'); g.save(); g.clip('evenodd'); const f = g.createLinearGradient(x + r, y - r, x - r, y + r); f.addColorStop(0, 'rgba(255,255,255,.6)'); f.addColorStop(0.4, 'rgba(255,255,255,0)'); f.addColorStop(1, 'rgba(5,7,12,.4)'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); for (let q = 0; q < 16; q++) { const t = R() * TAU, d = r * (0.52 + R() * 0.32), a = R() * TAU, X = x + Math.cos(t) * d, Y = y + Math.sin(t) * d; line(g, [[X - 0.3, Y + 0.35], [X - 0.3 + Math.cos(a) * r * 0.12, Y + 0.35 + Math.sin(a) * r * 0.12]], 'rgba(5,7,12,.35)', r * 0.075, 'round'); line(g, [[X, Y], [X + Math.cos(a) * r * 0.12, Y + Math.sin(a) * r * 0.12]], ['#ffffff', '#fde047', '#22d3ee', '#ef4444', '#22c55e'][q % 5], r * 0.07, 'round'); } }); },
    feathers(g, v, C, o) { const r = o.r, rows = []; for (let i = 0, x = L - r; x < E + r; i++, x += r * 0.78) rows.push([i, x]); rows.forEach(([i, x]) => { for (let y = (v.top ? v.mid - r * 6 : -r) + (i % 2) * r * 0.36; y < v.H + r; y += r * 0.72) { const u = clamp01((x - L) / 250 + 0.05 * Math.sin(y * 0.4 + i)) * (o.c.length - 1), a = Math.floor(u), c = mix(o.c[a], o.c[Math.min(o.c.length - 1, a + 1)], u - a); g.beginPath(); g.moveTo(x + r * 0.9, y); g.quadraticCurveTo(x + r * 0.3, y - r * 0.55, x - r * 0.6, y - r * 0.2); g.quadraticCurveTo(x - r * 0.85, y, x - r * 0.6, y + r * 0.2); g.quadraticCurveTo(x + r * 0.3, y + r * 0.55, x + r * 0.9, y); g.closePath(); g.save(); g.translate(-0.9, 0.9); g.fillStyle = 'rgba(4,6,12,.45)'; g.fill(); g.restore(); const f = g.createLinearGradient(0, y - r * 0.4, 0, y + r * 0.4); f.addColorStop(0, mix(c, '#ffffff', 0.34)); f.addColorStop(0.5, c); f.addColorStop(1, mix(c, '#05070c', 0.4)); g.fillStyle = f; g.fill(); line(g, [[x + r * 0.8, y], [x - r * 0.6, y]], alpha('#ffffff', 0.55), 0.45); for (let q = 0; q < 5; q++) { const X = x - r * 0.45 + q * r * 0.24; line(g, [[X + r * 0.16, y], [X, y - r * 0.2]], 'rgba(5,7,12,.28)', 0.35); line(g, [[X + r * 0.16, y], [X, y + r * 0.2]], 'rgba(5,7,12,.28)', 0.35); } } }); },
    wood(g, v, C, o, R) { const h = o.r; for (let j = 0, y = v.top ? v.mid - h * 5 : 0; y < v.H; j++, y += h) { for (let x = L - R() * 70; x < E;) { const w = 62 + R() * 50, c = mix(o.c[Math.floor(R() * o.c.length)], '#05070c', R() * 0.16); box(g, x, y, w, h, c); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const kx = x + w * (0.2 + R() * 0.6), ky = y + h * (0.3 + R() * 0.4), knot = R() < 0.4; for (let q = 0; q < 9; q++) { const yy = y + (q + 0.5) * h / 9, p = []; for (let X = x; X <= x + w; X += 5) { const d = knot ? Math.exp(-Math.pow((X - kx) / 9, 2)) * (yy < ky ? -1 : 1) * 2.6 : 0; p.push([X, yy + Math.sin(X * 0.05 + q + j) * 0.7 + d]); } line(g, p, 'rgba(40,18,4,.32)', 0.5); } if (knot) { disc(g, kx, ky, 1.7, 'rgba(50,22,6,.7)'); ring(g, kx, ky, 2.7, 'rgba(50,22,6,.45)', 0.5); } g.restore(); box(g, x, y, w, 0.7, 'rgba(255,235,200,.5)'); box(g, x + w - 0.6, y, 0.6, h, 'rgba(255,235,200,.35)'); box(g, x, y + h - 1, w, 1, 'rgba(10,4,0,.6)'); box(g, x, y, 0.9, h, 'rgba(10,4,0,.65)'); [[x + 3.4, y + 2.6], [x + w - 3.4, y + 2.6], [x + 3.4, y + h - 2.8], [x + w - 3.4, y + h - 2.8]].forEach(([a, b]) => { disc(g, a - 0.3, b + 0.3, 0.95, 'rgba(10,4,0,.7)'); disc(g, a, b, 0.75, '#9aa3ad'); disc(g, a + 0.2, b - 0.2, 0.3, '#ffffff'); }); x += w; } } },
    chrome(g, v, C, o, R) { const p = R() * 6; for (let x = L; x < E; x += 1.5) { const d = 9 * Math.sin(x * 0.045 + p) + 5 * Math.sin(x * 0.11 - p) + 2 * Math.sin(x * 0.23), m = v.H * 0.5 + d, f = g.createLinearGradient(0, m - v.H * 0.75, 0, m + v.H * 0.75); [0, 0.2, 0.38, 0.485, 0.5, 0.58, 0.76, 1].forEach((q, i) => f.addColorStop(q, o.c[i % o.c.length])); g.fillStyle = f; g.fillRect(x, -3, 1.8, v.H + 6); } for (let i = 0; i < 9; i++) { const x = R() * W, y = R() * v.H; star(g, x, y, 4 + R() * 4, 'rgba(255,255,255,.95)', 4, 0.12, 0); disc(g, x, y, 1, '#ffffff'); } },
    record(g, v, C, o) { (v.top ? [[152, v.mid, 40, 0], [62, v.mid, 36, 1]] : [[97, 38, 25, 0], [44, 24, 15, 1], [152, 22, 15, 2]]).forEach(([x, y, r, i]) => { lift(g, v, 3.2, () => disc(g, x, y, r, '#0b0c10')); for (let q = r * 0.4; q < r * 0.96; q += 1.3) ring(g, x, y, q, 'rgba(255,255,255,.1)', 0.4); if (g.createConicGradient) { const f = g.createConicGradient(0.6, x, y); [[0, 0], [0.08, 0.42], [0.16, 0], [0.5, 0], [0.58, 0.42], [0.66, 0], [1, 0]].forEach(([a, b]) => f.addColorStop(a, `rgba(255,255,255,${b})`)); disc(g, x, y, r * 0.96, f); } const c = o.c[i % o.c.length]; disc(g, x, y, r * 0.34, c); ring(g, x, y, r * 0.29, alpha('#ffffff', 0.6), 0.5); disc(g, x, y, r * 0.05, '#0b0c10'); }); },
    pizza(g, v, C, o, R) { for (let i = 0; i < 60; i++) blob(g, R, R() * W, R() * v.H, 5 + R() * 8, ['#fbd66a', '#f7c144', '#fde9a0', '#f1a93a'][i % 4], 0.35); places(v, R, 26, 7.5, -1).forEach(([x, y, r]) => { const f = g.createRadialGradient(x + r * 0.2, y - r * 0.2, r * 0.2, x, y, r); f.addColorStop(0, '#d9442f'); f.addColorStop(0.8, '#b7261c'); f.addColorStop(1, '#7d140f'); lift(g, v, 1.5, () => disc(g, x, y, r, f)); ring(g, x, y, r * 0.9, 'rgba(255,190,150,.45)', 0.5); for (let q = 0; q < 6; q++) disc(g, x + (R() - 0.5) * r * 1.2, y + (R() - 0.5) * r * 1.2, r * 0.09, 'rgba(255,214,180,.75)'); }); for (let i = 0; i < 24; i++) { const x = R() * W, y = R() * v.H, a = R() * TAU; lift(g, v, 1, () => { g.save(); g.translate(x, y); g.rotate(a); if (i % 3) { g.beginPath(); g.ellipse(0, 0, 4.4, 1.9, 0, 0, TAU); g.fillStyle = '#2f8f3a'; g.fill(); } else ring(g, 0, 0, 2.2, '#22252c', 1.5); g.restore(); }); } },
    melon(g, v, C, o, R) { if (v.top || !o.cut) for (let j = 0, y = -4; y < v.H + 14; j++, y += 13) { const p = [], q = []; for (let x = L; x <= E; x += 3) { const z = 3.4 + 2.2 * Math.sin(x * 0.35 + j) + 1.6 * Math.sin(x * 0.9 + j * 2); p.push([x, y - z]); q.unshift([x, y + z]); } poly(g, p.concat(q), '#14532d'); line(g, p, 'rgba(190,242,140,.5)', 0.5); } if (!v.top) { const e = (x) => 22 + 5 * Math.sin(x * 0.045), P = (d) => { const p = [[L, HS + 5]]; for (let x = L; x <= E; x += 4) p.push([x, e(x) + d]); p.push([E, HS + 5]); return p; }; lift(g, v, 2.4, () => poly(g, P(0), '#d9f99d')); poly(g, P(3.2), '#fecdd3'); poly(g, P(5), '#ef4460'); for (let i = 0; i < 46; i++) { const x = R() * W, y = e(x) + 11 + R() * 30, a = R() * 1.2 - 0.6; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(-0.3, 0.4, 1.1, 1.8, 0, 0, TAU); g.fillStyle = 'rgba(110,8,24,.6)'; g.fill(); g.beginPath(); g.ellipse(0, 0, 1, 1.7, 0, 0, TAU); g.fillStyle = '#1c1210'; g.fill(); disc(g, 0.25, -0.6, 0.32, 'rgba(255,255,255,.8)'); g.restore(); } } },
    citrus(g, v, C, o, R) { places(v, R, o.n, o.r, -2).forEach(([x, y, r], i) => { const c = o.c[i % o.c.length], a0 = R() * TAU; lift(g, v, 2.4, () => disc(g, x, y, r, c)); disc(g, x, y, r * 0.88, mix(c, '#ffffff', 0.82)); for (let q = 0; q < 9; q++) { const a = a0 + q * TAU / 9, b = a + TAU / 9 - 0.1, m = (a + b) / 2, f = g.createRadialGradient(x, y, r * 0.1, x, y, r * 0.8); f.addColorStop(0, mix(c, '#ffffff', 0.45)); f.addColorStop(1, c); g.beginPath(); g.moveTo(x + Math.cos(m) * r * 0.1, y + Math.sin(m) * r * 0.1); g.lineTo(x + Math.cos(a) * r * 0.76, y + Math.sin(a) * r * 0.76); g.arc(x, y, r * 0.79, a, b); g.closePath(); g.fillStyle = f; g.fill(); line(g, [[x + Math.cos(m) * r * 0.35, y + Math.sin(m) * r * 0.35], [x + Math.cos(m) * r * 0.62, y + Math.sin(m) * r * 0.62]], 'rgba(255,255,255,.55)', 0.6, 'round'); } g.beginPath(); g.arc(x, y, r * 0.95, -1.4, 0.2); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = r * 0.06; g.stroke(); }); },
    quilt(g, v, C, o) { const s = o.r; for (let i = 0, x = L; x < E + s; i++, x += s) for (let y = (v.top ? v.mid - s * 6 : -s) + (i % 2) * s; y < v.H + s * 2; y += s * 2) { const f = g.createRadialGradient(x + s * 0.25, y - s * 0.3, s * 0.05, x, y, s * 1.02); f.addColorStop(0, mix(o.c[0], '#ffffff', 0.4)); f.addColorStop(0.4, o.c[0]); f.addColorStop(1, mix(o.c[0], '#05070c', 0.62)); poly(g, [[x - s, y], [x, y - s], [x + s, y], [x, y + s]], f); } g.setLineDash([1.5, 1]); for (let x = L - v.H - s * 14; x < E + v.H; x += s * 2) { const y0 = v.top ? v.mid - s * 6 : -s, a = v.H + s * 9; line(g, [[x, y0], [x + a, y0 + a]], alpha(o.c[1], 0.65), 0.4); line(g, [[x + s * 14, y0], [x + s * 14 - a, y0 + a]], alpha(o.c[1], 0.65), 0.4); } g.setLineDash([]); for (let i = 0, x = L; x < E + s; i++, x += s) for (let y = (v.top ? v.mid - s * 6 : -s) + ((i + 1) % 2) * s; y < v.H + s * 2; y += s * 2) { disc(g, x - 0.5, y + 0.5, 1.5, 'rgba(4,6,12,.6)'); const f = g.createRadialGradient(x + 0.4, y - 0.5, 0.1, x, y, 1.3); f.addColorStop(0, '#ffffff'); f.addColorStop(0.5, o.c[1]); f.addColorStop(1, mix(o.c[1], '#05070c', 0.5)); disc(g, x, y, 1.3, f); } },
    dice(g, v, C, o, R) { places(v, R, o.n, o.r * 1.1, 0.5).forEach(([x, y, z], i) => { const s = z * 0.95, h = s * 0.866, c = o.c[i % o.c.length], P = [[[x, y], [x + h, y - s / 2], [x, y - s], [x - h, y - s / 2]], [[x, y], [x - h, y - s / 2], [x - h, y + s / 2], [x, y + s]], [[x, y], [x + h, y - s / 2], [x + h, y + s / 2], [x, y + s]]]; lift(g, v, 3, () => poly(g, [[x, y - s], [x + h, y - s / 2], [x + h, y + s / 2], [x, y + s], [x - h, y + s / 2], [x - h, y - s / 2]], c)); P.forEach((f, q) => { poly(g, f, mix(c, q === 0 ? '#ffffff' : '#05070c', [0.3, 0.34, 0.06][q])); line(g, f.concat([f[0]]), 'rgba(255,255,255,.28)', 0.4); const n = [1 + Math.floor(R() * 6), 1 + Math.floor(R() * 6), 1 + Math.floor(R() * 6)][q], S2 = { 1: [[0.5, 0.5]], 2: [[0.25, 0.25], [0.75, 0.75]], 3: [[0.22, 0.22], [0.5, 0.5], [0.78, 0.78]], 4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]], 5: [[0.22, 0.22], [0.78, 0.22], [0.5, 0.5], [0.22, 0.78], [0.78, 0.78]], 6: [[0.25, 0.2], [0.25, 0.5], [0.25, 0.8], [0.75, 0.2], [0.75, 0.5], [0.75, 0.8]] }[n]; S2.forEach(([a, b]) => { const X = f[0][0] + (f[1][0] - f[0][0]) * a + (f[3][0] - f[0][0]) * b, Y = f[0][1] + (f[1][1] - f[0][1]) * a + (f[3][1] - f[0][1]) * b; disc(g, X, Y, s * 0.1, lumi(c) > 0.4 ? '#0b0e15' : '#ffffff'); }); }); }); },
    coins(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = R() * 210 - 5, y = R() * v.H, r = o.r * (0.8 + R() * 0.4), c = o.c[i % o.c.length], q = 0.62 + R() * 0.38, a = R() * TAU; lift(g, v, 1.6, () => { g.save(); g.translate(x, y); g.rotate(a); g.scale(1, q); disc(g, 0, 0, r, mix(c, '#05070c', 0.45)); g.restore(); }); g.save(); g.translate(x + 0.5, y - 0.6); g.rotate(a); g.scale(1, q); disc(g, 0, 0, r, c); ring(g, 0, 0, r * 0.82, mix(c, '#05070c', 0.35), 0.7); ring(g, 0, 0, r * 0.9, mix(c, '#ffffff', 0.55), 0.5); star(g, 0, 0, r * 0.52, mix(c, '#05070c', 0.32), 5, 0.42, 0); g.restore(); g.beginPath(); g.arc(x + 0.5, y - 0.6, r * 0.8, -1.5, -0.2); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 0.8; g.stroke(); } },
    jelly(g, v, C, o, R) { places(v, R, o.n, o.r, 3).forEach(([x, y, r], i) => { const c = o.c[i % o.c.length], h = g.createRadialGradient(x, y, r * 0.2, x, y, r * 2.2); h.addColorStop(0, alpha(c, 0.5)); h.addColorStop(1, alpha(c, 0)); g.fillStyle = h; g.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4); g.save(); g.translate(x, y); if (v.top) g.rotate(Math.PI / 2 + 0.2); for (let q = 0; q < 7; q++) { const X = -r * 0.75 + q * r * 0.25; g.beginPath(); g.moveTo(X, 0); g.bezierCurveTo(X + 3, r * 0.7, X - 3, r * 1.2, X + 2 * Math.sin(q + i), r * (1.5 + 0.5 * Math.sin(q * 2.1))); g.strokeStyle = alpha(q % 2 ? '#ffffff' : c, 0.7); g.lineWidth = q % 3 ? 0.6 : 1.4; g.stroke(); } g.beginPath(); g.moveTo(-r, 0); g.bezierCurveTo(-r, -r * 1.35, r, -r * 1.35, r, 0); for (let q = 0; q < 6; q++) g.quadraticCurveTo(r - (q + 0.5) * r / 3, r * 0.22, r - (q + 1) * r / 3, 0); g.closePath(); const f = g.createRadialGradient(r * 0.3, -r * 0.6, r * 0.05, 0, -r * 0.3, r * 1.1); f.addColorStop(0, 'rgba(255,255,255,.95)'); f.addColorStop(0.3, alpha(mix(c, '#ffffff', 0.4), 0.85)); f.addColorStop(1, alpha(c, 0.6)); g.fillStyle = f; g.fill(); g.strokeStyle = alpha('#ffffff', 0.7); g.lineWidth = 0.5; g.stroke(); g.restore(); }); },
    spiral(g, v, C, o, R) { (v.top ? [[154, v.mid, 46], [66, v.mid, 40]] : [[97, 35, 40], [40, 22, 20]]).forEach(([x, y, r]) => { for (let i = 0; i < 620; i++) { const t = Math.pow(R(), 0.7), arm = i % 3, a = arm * TAU / 3 + t * 5.4 + (R() - 0.5) * 0.7 * (1.2 - t), d = t * r, c = o.c[Math.min(o.c.length - 1, Math.floor(t * o.c.length))]; disc(g, x + Math.cos(a) * d * 1.35, y + Math.sin(a) * d * 0.72, 0.3 + R() * 1.5 * (1 - t * 0.6), alpha(R() < 0.15 ? '#ffffff' : c, 0.35 + R() * 0.55)); } const f = g.createRadialGradient(x, y, 0, x, y, r * 0.4); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.25, alpha(o.c[0], 0.85)); f.addColorStop(1, alpha(o.c[0], 0)); g.save(); g.translate(x, y); g.scale(1.35, 0.72); g.translate(-x, -y); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); if (o.hole) { const q = r * 0.3, h = g.createRadialGradient(x, y, q * 0.7, x, y, q * 1.7); h.addColorStop(0, '#000000'); h.addColorStop(0.28, '#fff3d6'); h.addColorStop(0.45, alpha(o.c[1], 0.9)); h.addColorStop(1, alpha(o.c[0], 0)); g.fillStyle = h; g.fillRect(x - q * 1.7, y - q * 1.7, q * 3.4, q * 3.4); disc(g, x, y, q * 0.86, '#020205'); g.save(); g.translate(x, y); g.scale(1, 0.24); g.beginPath(); g.arc(0, 0, q * 1.7, 0, Math.PI); g.strokeStyle = alpha('#ffe9c2', 0.95); g.lineWidth = q * 0.34; g.stroke(); g.restore(); } }); },
    blueprint(g, v, C, o) { for (let x = L, i = 0; x < E; x += 4, i++) line(g, [[x, -4], [x, v.H + 4]], alpha('#ffffff', i % 5 ? 0.1 : 0.26), 0.3); for (let y = 0, i = 0; y < v.H; y += 4, i++) line(g, [[L, y], [E, y]], alpha('#ffffff', i % 5 ? 0.1 : 0.26), 0.3); const a = 'rgba(255,255,255,.9)', arrow = (x, y, d) => poly(g, [[x, y], [x - d * 3, y - 1.1], [x - d * 3, y + 1.1]], a), dim = (x0, x1, y, t) => { line(g, [[x0, y], [x1, y]], a, 0.45); arrow(x0, y, -1); arrow(x1, y, 1); line(g, [[x0, y - 3], [x0, y + 3]], a, 0.4); line(g, [[x1, y - 3], [x1, y + 3]], a, 0.4); label(g, v, t, (x0 + x1) / 2, y - 3, 3.4, a, 40, false); }; if (v.top) { [[152, 26], [66, 22]].forEach(([x, r]) => { ring(g, x, v.mid, r, a, 0.8); ring(g, x, v.mid, r * 0.7, a, 0.4); g.setLineDash([3, 1.5, 0.8, 1.5]); line(g, [[x - r * 1.3, v.mid], [x + r * 1.3, v.mid]], a, 0.4); line(g, [[x, v.mid - r * 1.3], [x, v.mid + r * 1.3]], a, 0.4); g.setLineDash([]); for (let q = 0; q < 6; q++) ring(g, x + Math.cos(q * TAU / 6) * r * 0.85, v.mid + Math.sin(q * TAU / 6) * r * 0.85, 1.8, a, 0.5); }); dim(126, 178, 14, '118.0'); dim(42, 96, 90, '84.2'); } else { [[28, 50], [155, 50]].forEach(([x, y]) => { ring(g, x, y, 25, a, 0.7); g.setLineDash([3, 1.5, 0.8, 1.5]); line(g, [[x - 30, y], [x + 30, y]], a, 0.4); line(g, [[x, y - 34], [x, y + 10]], a, 0.4); g.setLineDash([]); }); dim(62, 122, 31, '60.6'); dim(28, 155, 12, '127.0'); for (let q = 0; q < 14; q++) line(g, [[64 + q * 4, 58], [68 + q * 4, 50]], a, 0.35); } },
    nebula(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = L + R() * 260, y = R() * v.H, r = 16 + R() * 40, f = g.createRadialGradient(x, y, 0, x, y, r), c = o.c[i % o.c.length]; f.addColorStop(0, alpha(c, o.a || 0.6)); f.addColorStop(0.5, alpha(c, 0.22)); f.addColorStop(1, alpha(c, 0)); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); } for (let i = 0; i < (o.stars || 0); i++) { const x = R() * W, y = R() * v.H, r = 0.2 + R() * R() * 0.9; disc(g, x, y, r, alpha('#ffffff', 0.5 + R() * 0.5)); if (r > 0.8) { line(g, [[x - 3, y], [x + 3, y]], alpha('#ffffff', 0.7), 0.3); line(g, [[x, y - 3], [x, y + 3]], alpha('#ffffff', 0.7), 0.3); } } },
    planets(g, v, C, o, R) { const P = (x, y, r, c, ringed) => { const tilt = -0.4, band = (from) => { g.save(); g.translate(x, y); g.rotate(tilt); g.scale(1, 0.28); [[1.75, 0.28, 0.75], [1.42, 0.16, 0.45]].forEach(([q, w, a]) => { g.beginPath(); g.arc(0, 0, r * q, from, from + Math.PI); g.strokeStyle = alpha(mix(c, '#ffffff', 0.55), a); g.lineWidth = r * w; g.stroke(); }); g.restore(); }; if (ringed) band(Math.PI); const h = g.createRadialGradient(x, y, r * 0.9, x, y, r * 1.5); h.addColorStop(0, alpha(c, 0.5)); h.addColorStop(1, alpha(c, 0)); g.fillStyle = h; g.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3); g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); box(g, x - r, y - r, r * 2, r * 2, c); for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(x, y - r + r * 2 * (i + 0.5) / 7, r * 1.2, r * (0.05 + R() * 0.1), tilt, 0, TAU); g.fillStyle = alpha(i % 2 ? '#ffffff' : '#05070c', 0.2); g.fill(); } const f = g.createRadialGradient(x + r * 0.45, y - r * 0.45, r * 0.1, x + r * 0.1, y - r * 0.1, r * 1.25); f.addColorStop(0, 'rgba(255,255,255,.75)'); f.addColorStop(0.35, 'rgba(255,255,255,0)'); f.addColorStop(0.65, 'rgba(3,4,14,.45)'); f.addColorStop(1, 'rgba(3,4,14,.92)'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); if (ringed) band(0); }; (v.top ? [[156, 40, 21, 0, 1], [178, 78, 7, 1], [62, 66, 15, 2], [44, 28, 6, 1]] : [[142, 27, 11, 0, 1], [50, 24, 9, 2], [120, 50, 5, 1]]).forEach(([x, y, r, c, q]) => P(x, y, r, o.c[c % o.c.length], q)); },
    aurora(g, v, C, o, R) { twin(g, v, (q, H) => { const T = rng(o.s || 3); o.c.forEach((c, k) => { const p = T() * 6, a = 6 + T() * 7, y0 = H * (0.5 + k * 0.5 / o.c.length); for (let x = L; x < E; x += 2.5) { const b = y0 + Math.sin(x * 0.035 + p) * a + Math.sin(x * 0.09 + p * 2) * 3, h = H * (0.45 + 0.25 * Math.sin(x * 0.13 + p)), f = q.createLinearGradient(0, b - h, 0, b); f.addColorStop(0, alpha(c, 0)); f.addColorStop(0.75, alpha(c, 0.5 + 0.2 * Math.sin(x * 0.4 + p))); f.addColorStop(1, alpha(c, 0)); q.fillStyle = f; q.fillRect(x, b - h, 2.7, h); } }); }); },
    sunset(g, v, C, o) { const x = v.top ? 156 : 97, y = v.top ? v.mid : 36, r = v.top ? 36 : 27, f = v.top ? g.createLinearGradient(x + r, 0, x - r, 0) : g.createLinearGradient(0, y - r, 0, y + r); f.addColorStop(0, o.c[0]); f.addColorStop(1, o.c[1]); g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.fillStyle = f; const n = 9; for (let i = 0; i < n; i++) { const a = -r + i * 2 * r / n, h = 2 * r / n * (1 - i / n * 0.72); if (v.top) g.fillRect(x - a - h, y - r, h, r * 2); else g.fillRect(x - r, y + a, r * 2, h); } g.restore();
      const palm = (px, py, z, m) => { g.save(); g.translate(px, py); g.scale(z * m, z); line(g, [[0, 0], [2, -9], [5, -18], [9, -26]], o.c[2], 1.7, 'round'); for (let i = 0; i < 8; i++) { const a = -2.9 + i * 0.82, l = 11 + (i % 3) * 2; g.beginPath(); g.moveTo(9, -26); g.quadraticCurveTo(9 + Math.cos(a) * l * 0.6, -31 + Math.sin(a) * l * 0.6, 9 + Math.cos(a) * l, -23 + Math.sin(a) * l * 0.7); g.quadraticCurveTo(9 + Math.cos(a) * l * 0.5, -26 + Math.sin(a) * l * 0.5, 9, -26); g.fillStyle = o.c[2]; g.fill(); } g.restore(); }; if (o.palm && !v.top) { palm(16, 58, 1.25, 1); palm(62, 60, 1.05, -1); palm(128, 58, 1.2, 1); palm(186, 54, 0.9, -1); } if (!v.top) box(g, L, 52, W + 60, 20, o.c[2]); },
    ranges(g, v, C, o) { if (o.sky && v.top) return; /* (the roof is all sky) */ twin(g, v, (q, H) => { o.c.forEach((c, k) => { const T = rng((o.s || 1) + k * 7), n = o.c.length, base = H * (0.32 + 0.6 * k / n), p = [[L, H + 5]]; for (let x = L; x <= E + 10;) { p.push([x, base - 4 - T() * (o.h || 22) * (1 - k / n * 0.5)]); x += 7 + T() * 9; p.push([x, base + T() * 7]); x += 6 + T() * 8; } p.push([E + 12, H + 5]); poly(q, p, c); if (o.snow && k === 0) for (let i = 1; i < p.length - 2; i += 2) poly(q, [[p[i][0], p[i][1]], [p[i][0] + 3.4, p[i][1] + 5], [p[i][0] + 1, p[i][1] + 4], [p[i][0] - 1, p[i][1] + 6], [p[i][0] - 3.2, p[i][1] + 5]], '#ffffff'); }); }); },
    marble(g, v, C, o, R) { const n = Math.ceil((v.H + 70) / o.w), a = 9 + R() * 6, p = R() * 6; for (let i = 0; i < n; i++) { const f = (x) => -35 + i * o.w + a * Math.sin(x * 0.034 * (o.f || 1) + i * 0.17 + p) + 6 * Math.sin(x * 0.083 * (o.f || 1) - i * 0.31 + p * 2) + 2 * Math.sin(x * 0.2 + i), q = []; for (let x = L; x <= E; x += 3) q.push([x, f(x)]); g.beginPath(); q.forEach((z, j) => (j ? g.lineTo(z[0], z[1]) : g.moveTo(z[0], z[1]))); g.lineTo(E, v.H + 80); g.lineTo(L, v.H + 80); g.closePath(); g.fillStyle = o.c[(i * (o.k || 1)) % o.c.length]; g.shadowColor = 'rgba(4,6,12,.62)'; g.shadowBlur = 2.2 * (v.k || 4); g.shadowOffsetY = -1 * (v.k || 4); g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = 0.4; g.stroke(); if (o.line) { g.strokeStyle = o.line; g.lineWidth = 0.7; g.stroke(); } } },
    gems(g, v, C, o, R) { const s = o.r, P = {}, at = (i, j) => P[i + ',' + j] || (P[i + ',' + j] = [L + i * s + (R() - 0.5) * s * 0.75, j * s + (R() - 0.5) * s * 0.75]), nx = Math.ceil(270 / s) + 1, ny = Math.ceil(v.H / s) + 1; for (let i = 0; i < nx; i++) for (let j = -1; j < ny; j++) [[at(i, j), at(i + 1, j), at(i, j + 1)], [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]].forEach((t) => { const u = clamp01((t[0][0] - L) / 250 + (R() - 0.5) * (o.mix || 0.3)) * (o.c.length - 1), a = Math.floor(u), c = mix(mix(o.c[a], o.c[Math.min(o.c.length - 1, a + 1)], u - a), R() < 0.5 ? '#ffffff' : '#05070c', R() * 0.26); poly(g, t, c); line(g, t.concat([t[0]]), o.line || c, o.line ? o.lw || 1.2 : 0.3); }); },
    holo(g, v, C, o, R) { const f = g.createLinearGradient(L, 0, E, v.H * 0.8), n = 13; for (let i = 0; i <= n; i++) f.addColorStop(i / n, o.c[i % o.c.length]); g.fillStyle = f; g.fillRect(L, -3, W + 60, v.H + 6); for (let i = 0; i < 26; i++) { const x = L + R() * 260, w = 1 + R() * 9, d = 26 + R() * 14; poly(g, [[x, -4], [x + w, -4], [x + w - d, v.H + 4], [x - d, v.H + 4]], alpha(R() < 0.7 ? '#ffffff' : '#101624', 0.08 + R() * 0.2)); } },
    dragon(g, v, C, o) { const r = o.r; for (let i = 0, x = E; x > L - r; i++, x -= r * 0.86) for (let y = (v.top ? v.mid - r * 8 : -r) + (i % 2) * r / 2; y < v.H + r; y += r) { const u = clamp01((x - L) / 250 + 0.09 * Math.sin(i * 2.1 + y * 0.5)) * (o.c.length - 1), a = Math.floor(u), c = mix(o.c[a], o.c[Math.min(o.c.length - 1, a + 1)], u - a); g.beginPath(); g.moveTo(x + r * 0.7, y - r / 2); g.quadraticCurveTo(x - r * 0.5, y - r * 0.5, x - r * 0.75, y); g.quadraticCurveTo(x - r * 0.5, y + r * 0.5, x + r * 0.7, y + r / 2); g.closePath(); g.save(); g.translate(-r * 0.16, r * 0.14); g.fillStyle = 'rgba(4,5,10,.5)'; g.fill(); g.restore(); const F2 = g.createLinearGradient(x + r * 0.7, y - r / 2, x - r * 0.7, y + r / 2); F2.addColorStop(0, mix(c, '#05070c', 0.5)); F2.addColorStop(0.4, c); F2.addColorStop(0.72, mix(c, '#ffffff', 0.3)); F2.addColorStop(1, mix(c, '#05070c', 0.25)); g.fillStyle = F2; g.fill(); g.strokeStyle = o.line; g.lineWidth = 0.7; g.stroke(); line(g, [[x + r * 0.2, y - r * 0.18], [x - r * 0.35, y - r * 0.1]], alpha('#ffffff', 0.42), 0.8, 'round'); } },
    mosaic(g, v, C, o, R) { const s = o.r; for (let x = L; x < E; x += s) for (let y = 0; y < v.H; y += s) { const u = clamp01((x - L) / 250 + (R() - 0.5) * (o.mix || 0.4)) * (o.c.length - 1), a = Math.floor(u); if (o.skip && R() < o.skip) continue; const c = mix(o.c[a], o.c[Math.min(o.c.length - 1, a + 1)], o.hard ? Math.round(u - a) : u - a), z = s - (o.gap || 0), e = z * 0.17; box(g, x, y, z, z, c); poly(g, [[x, y], [x + z, y], [x + z - e, y + e], [x + e, y + e]], mix(c, '#ffffff', 0.4)); poly(g, [[x + z, y], [x + z, y + z], [x + z - e, y + z - e], [x + z - e, y + e]], mix(c, '#ffffff', 0.18)); poly(g, [[x, y + z], [x + z, y + z], [x + z - e, y + z - e], [x + e, y + z - e]], mix(c, '#05070c', 0.42)); poly(g, [[x, y], [x, y + z], [x + e, y + z - e], [x + e, y + e]], mix(c, '#05070c', 0.26)); } },
    neon(g, v, C, o, R) { const glow = (p, c) => [[7, 0.12], [4, 0.24], [2, 0.75]].forEach(([w, a]) => line(g, p, alpha(c, a), w, 'round')), core = (p) => line(g, p, '#ffffff', 0.7, 'round'), put = (p, c) => { const d = p.map((z) => [z[0] - 3.4, z[1] + 3.1]); line(g, d, 'rgba(3,4,10,.55)', 2.6, 'round'); line(g, d, alpha(c, 0.2), 6, 'round'); glow(p, c); core(p); }; /* (the tubes float over the paint: a shadow, and their glow on it) */ for (let i = 0; i < o.n; i++) { const c = o.c[i % o.c.length]; let x = R() * W, y = R() * v.H; if (o.bolt) { const p = [[x, y]], d = R() * TAU; for (let k = 0; k < 9; k++) { x += Math.cos(d + (R() - 0.5) * 2) * 9; y += Math.sin(d + (R() - 0.5) * 2) * 6; p.push([x, y]); if (R() < 0.35) { const e = d + (R() < 0.5 ? 1 : -1), b = [[x, y], [x + Math.cos(e) * 6, y + Math.sin(e) * 6], [x + Math.cos(e + 0.4) * 12, y + Math.sin(e + 0.4) * 12]]; line(g, b, alpha(c, 0.7), 1.1, 'round'); } } put(p, c); } else if (o.tri) { const r = 6 + R() * 13, a = R() * TAU; put([0, 1, 2, 3].map((k) => [x + Math.cos(a + k * TAU / 3) * r, y + Math.sin(a + k * TAU / 3) * r]), c); } else { const p = [[x, y]]; for (let k = 0; k < 4; k++) { const l = 8 + R() * 20, a = Math.round(R() * 8) * Math.PI / 4; x += Math.cos(a) * l; y += Math.sin(a) * l; p.push([x, y]); } put(p, c); } } },
    swoosh(g, v, C, o) { const w = o.w; o.c.forEach((c, i) => { const k = i - o.c.length / 2, p = []; for (let x = L; x <= E; x += 4) { const u = clamp01((x - 40) / 110), e = u * u * (3 - 2 * u); p.push([x, v.top ? 0 : (o.up ? 48 - 30 * e : 20 + 30 * e) + k * w]); } if (v.top) { [-1, 1].forEach((m) => line(g, p.map(([x]) => { const u = clamp01((x - 30) / 130), e = u * u * (3 - 2 * u); return [x, v.mid + m * (40 - 26 * e + k * w * 0.9)]; }), c, w * 0.92)); } else line(g, p, c, w + 0.2); }); },
    bloom(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = R() * W, y = R() * v.H, r = o.r * (0.6 + R() * 0.7), a = R() * TAU, c = o.c[i % o.c.length], n = 5 + (i % 3); [-1, 1].forEach((k) => { g.save(); g.translate(x, y); g.rotate(a + k * 0.7); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.8, -r * 0.7, r * 1.75, 0); g.quadraticCurveTo(r * 0.8, r * 0.7, 0, 0); g.fillStyle = o.leaf; g.fill(); line(g, [[r * 0.3, 0], [r * 1.5, 0]], alpha('#ffffff', 0.35), 0.5); g.restore(); }); for (let q = 2; q > 0; q--) for (let k = 0; k < n; k++) { g.save(); g.translate(x, y); g.rotate(a + k * TAU / n + q * 0.4); g.beginPath(); g.ellipse(r * 0.42 * q, 0, r * 0.42 * q, r * 0.3 * q, 0, 0, TAU); g.fillStyle = q === 2 ? c : mix(c, '#ffffff', 0.42); g.fill(); g.strokeStyle = mix(c, '#05070c', 0.45); g.lineWidth = 0.4; g.stroke(); g.restore(); } disc(g, x, y, r * 0.2, o.mid || '#ffe066'); } },
    waterlight(g, v, C, o, R) { const n = 46, p = []; for (let i = 0; i < n; i++) p.push([L + R() * 260, R() * v.H]); p.forEach((a, i) => { const q = p.map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1]), j]).filter((x) => x[1] !== i).sort((x, y) => x[0] - y[0]).slice(0, 3); q.forEach(([d, j]) => { const b = p[j], m = [(a[0] + b[0]) / 2 + (R() - 0.5) * d * 0.5, (a[1] + b[1]) / 2 + (R() - 0.5) * d * 0.5]; g.beginPath(); g.moveTo(a[0] - 3, a[1] + 2.7); g.quadraticCurveTo(m[0] - 3, m[1] + 2.7, b[0] - 3, b[1] + 2.7); g.strokeStyle = 'rgba(2,30,50,.2)'; g.lineWidth = 2.6; g.stroke(); [[5, 0.12], [2.4, 0.3], [0.9, 0.85]].forEach(([w, t]) => { g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(m[0], m[1], b[0], b[1]); g.strokeStyle = alpha(o.c[i % o.c.length], t); g.lineWidth = w; g.lineCap = 'round'; g.stroke(); }); }); }); },
    stripes(g, v, C, o) { if (v.top) { const n = o.n, t = n * o.w + (n - 1) * o.gap; for (let i = 0; i < n; i++) box(g, L, v.mid + (o.off || 0) - t / 2 + i * (o.w + o.gap), W + 60, o.w, C[o.c[i % o.c.length]]); } else { box(g, L, 50, W + 60, 5, C[o.c[0]]); box(g, L, 57, W + 60, 2, C[o.c[o.c.length - 1]]); } },
    flames(g, v, C, o, R) { twin(g, v, (q, H) => { for (const [k, c] of [[1, o.c[0]], [0.72, o.c[1]], [0.44, o.c[2]]]) { q.beginPath(); q.moveTo(E, -6); q.lineTo(E, H + 6); const n = o.n, T = rng(o.s); for (let i = n; i > 0; i--) { const y1 = H * i / n, y0 = H * (i - 1) / n, len = (o.len + T() * 55) * k, tip = E - PAD - len, y = (y0 + y1) / 2 - 5; q.lineTo(E - 45 * k, y1); q.bezierCurveTo(E - 70 * k, y1 - 2, tip + 40, y + 9, tip, y); q.bezierCurveTo(tip + 38, y + 1, E - 80 * k, y - 1, E - 52 * k, y0 + 3); } q.closePath(); q.fillStyle = C[c]; q.fill(); } }); },
    chevrons(g, v, C, o) { for (let i = 0; i < o.n; i++) { const x = 185 - i * o.step, w = o.w * (o.grow ? 1 - i / o.n * 0.75 : 1), c = C[o.c[i % o.c.length]], d = v.top ? HT / 2 * o.k : HS * o.k; if (v.top) poly(g, [[x, v.mid], [x - d, -2], [x - d - w, -2], [x - w, v.mid], [x - d - w, HT + 2], [x - d, HT + 2]], c); else poly(g, [[x, HS / 2], [x - d / 2, -2], [x - d / 2 - w, -2], [x - w, HS / 2], [x - d / 2 - w, HS + 2], [x - d / 2, HS + 2]], c); } },
    camo(g, v, C, o, R) { for (const c of o.c) for (let i = 0; i < o.n; i++) blob(g, R, L + R() * (W + 60), R() * v.H, o.r * (0.6 + R() * 0.8), C[c], 0.4); },
    digital(g, v, C, o, R) { const s = o.r; for (let x = L; x < E; x += s) for (let y = 0; y < v.H; y += s) { const n = Math.sin(x * o.f + o.s) + Math.sin(y * o.f * 1.4 + x * 0.03) + Math.sin((x + y) * o.f * 0.6) + R() * 1.1; if (n > 1.35) box(g, x, y, s + 0.3, s + 0.3, C[o.c[0]]); else if (n > 0.75) box(g, x, y, s + 0.3, s + 0.3, C[o.c[1]]); else if (n < -1.1) box(g, x, y, s + 0.3, s + 0.3, C[o.c[2]]); } },
    hex(g, v, C, o, R) { const r = o.r, dx = r * 1.5, dy = r * 1.732; for (let i = 0, x = L; x < E; i++, x += dx) for (let y = (i % 2) * dy / 2; y < v.H + dy; y += dy) { const k = o.rear ? 1 - (x + 10) / 190 : (x - 20) / 180, p = []; for (let a = 0; a < 6; a++) p.push([x + Math.cos(a * TAU / 6) * r * 0.9, y + Math.sin(a * TAU / 6) * r * 0.9]); if (o.line) { if (R() < k * 1.5) line(g, p.concat([p[0], p[1]]), C[o.c[0]], 1.3); if (R() < k * 0.35) poly(g, p, C[o.c[1]]); } else if (R() < k * 1.3) poly(g, p, C[o.c[(R() * o.c.length) | 0]]); } },
    bolt(g, v, C, o, R) { const B = (x, y, s, c, h) => poly(g, [[x + 50 * s, y - 13 * h], [x - 6 * s, y + 1 * h], [x + 9 * s, y + 3 * h], [x - 52 * s, y + 15 * h], [x + 14 * s, y - 2 * h], [x - 2 * s, y - 4 * h]], c); if (o.big) { const y = v.top ? v.mid : 34, s = v.top ? 1.75 : 1.55, h = v.top ? 2.5 : 1.9; B(105, y, s * 1.07, C[o.c[1]], h * 1.35); B(105, y, s, C[o.c[0]], h); } else for (let i = 0; i < 9; i++) { const x = 5 + i * 25, y = v.H * (0.2 + (i * 0.37 % 0.65)); B(x, y, 0.5, C[o.c[i % 2]], 0.85); } },
    circuit(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { let x = R() * W, y = R() * v.H; const p = [[x, y]]; for (let k = 0; k < 4; k++) { const d = 8 + R() * 22; if (k % 2) { const s = R() < 0.5 ? -1 : 1, e = 5 + R() * 9; x += e; y += e * s; } else x += d; p.push([x, y]); } const c = C[o.c[i % o.c.length]]; line(g, p, c, o.w); disc(g, p[0][0], p[0][1], o.w * 1.7, c); if (o.open) { disc(g, x, y, o.w * 2.2, c); disc(g, x, y, o.w * 1.1, C.base); } else box(g, x - 2, y - 2, 4, 4, c); } },
    halftone(g, v, C, o) { const s = o.s; for (let i = 0, x = L; x < E; i++, x += s * 0.866) for (let y = (i % 2) * s / 2; y < v.H + s; y += s) { const k = o.mid ? 1 - Math.abs(y - v.H / 2) / (v.H * 0.55) : o.rear ? 1 - x / 150 : (x - 60) / 140; if (k > 0.05) disc(g, x, y, Math.min(1.05, k) * s * 0.62, C[o.c]); } },
    tiger(g, v, C, o, R) { twin(g, v, (q, H) => { const T = rng(o.s); for (let i = 0; i < o.n; i++) { const x = 4 + i * (W / o.n) + T() * 5, d = H * (0.45 + T() * 0.45), w = o.w * (0.7 + T() * 0.6), up = !v.top && i % 2, y0 = up ? H + 3 : -3, y1 = up ? H - d : d, b = o.bend * (T() < 0.5 ? 1 : 0.5); q.beginPath(); q.moveTo(x - w, y0); q.quadraticCurveTo(x - w * 0.2 - b, (y0 + y1) / 2, x - b * 0.4, y1); q.quadraticCurveTo(x + w * 0.7 - b, (y0 + y1) / 2, x + w, y0); q.closePath(); q.fillStyle = C[o.c]; q.fill(); } }); },
    waves(g, v, C, o) { if (o.fish) { const r = o.r; for (let j = -1, y = 0; y < v.H + r * 2; j++, y += r * 0.5) for (let x = L + (j % 2 ? r : 0); x < E; x += r * 2) { disc(g, x, y, r, C.base); ring(g, x, y, r * 0.92, C[o.c[0]], 1.4); ring(g, x, y, r * 0.6, C[o.c[1]], 1.3); ring(g, x, y, r * 0.3, C[o.c[0]], 1.2); } return; } for (let i = 0; i < o.c.length; i++) { const y0 = v.top ? HT : HS, h = v.top ? 26 : 17, f = (yy, s) => { g.beginPath(); g.moveTo(L, yy); for (let x = L; x <= E; x += 3) g.lineTo(x, yy + s * (h * (o.c.length - i) * 0.55 + Math.sin(x * 0.075 + i * 1.9) * 5.5)); g.lineTo(E, yy); g.closePath(); g.fillStyle = C[o.c[i]]; g.fill(); }; f(y0 + 1, -1); if (v.top) f(-1, 1); } },
    splat(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = R() * W, y = R() * v.H, r = o.r * (0.5 + R()), c = C[o.c[i % o.c.length]]; blob(g, R, x, y, r, c, 0.35); for (let k = 0; k < 9; k++) { const a = R() * TAU, d = r * (1.1 + R() * 1.3); disc(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, r * (0.05 + R() * 0.15), c); } } },
    lowpoly(g, v, C, o, R) { const s = o.r, P = {}, at = (i, j) => P[i + ',' + j] || (P[i + ',' + j] = [L + i * s + (R() - 0.5) * s * 0.7, j * s + (R() - 0.5) * s * 0.7]); for (let i = -1; i * s < W + 60; i++) for (let j = -1; j * s < v.H + s; j++) for (const t of [[[i, j], [i + 1, j], [i, j + 1]], [[i + 1, j], [i + 1, j + 1], [i, j + 1]]]) { const k = R(); poly(g, t.map((q) => at(q[0], q[1])), k < o.k ? C[o.c[(R() * o.c.length) | 0]] : mix(C.base, k < 0.75 ? '#05070c' : '#ffffff', R() * 0.3)); } },
    checker(g, v, C, o, R) { const s = o.r; for (let i = 0, x = L; x < E; i++, x += s) for (let j = 0, y = v.top ? v.mid - s * 5 : 0; y < v.H; j++, y += s) { if ((i + j) % 2) continue; const k = v.top ? Math.max((x - 128) / 40, (92 - x) / 50) : (118 - x) / 55; if (o.band) { if (v.top ? Math.abs(y + s / 2 - v.mid) < s * 2 : y > HS - s * 4) box(g, x, y, s, s, C[o.c]); } else if (R() < k) box(g, x, y, s, s, C[o.c]); } },
    number(g, v, C, o) { const n = String(v.num); if (o.disc) { const x = v.top ? 160 : 96, y = v.top ? v.mid : 38, r = v.top ? 22 : 18; disc(g, x, y, r + 2.5, C.black); disc(g, x, y, r, C.white); text(g, v, n, x, y + 1, r * 1.2, C.black); box(g, L, v.top ? v.mid - 4 : 58, x - r - 2 - L, 8, C[o.c]); } else { text(g, v, n, v.top ? 66 : 100, v.top ? v.mid : 38, v.top ? 52 : 44, C.white, C[o.c]); if (v.top) text(g, v, n, 160, v.mid, 40, C.white, C[o.c]); box(g, L, v.H - 7, W + 60, 9, C[o.c]); if (v.top) box(g, L, -2, W + 60, 9, C[o.c]); } },
    stars(g, v, C, o, R) { if (o.one) { star(g, v.top ? 158 : 92, v.top ? v.mid : 38, v.top ? 31 : 23, C[o.c[0]], 5, 0.42, v.top ? 0 : -Math.PI / 2); star(g, v.top ? 158 : 92, v.top ? v.mid : 38, v.top ? 20 : 15, C[o.c[1]], 5, 0.42, v.top ? 0 : -Math.PI / 2); box(g, L, v.top ? v.mid - 9 : 50, 118, 6, C[o.c[0]]); if (v.top) box(g, L, v.mid + 3, 118, 6, C[o.c[0]]); return; } for (let i = 0; i < 36; i++) star(g, R() * W, R() * v.H, 3 + R() * 7, C[o.c[i % o.c.length]], 5, 0.42, R() * 6); },
    galaxy(g, v, C, o, R) { box(g, L, -3, o.half ? 125 : 150, v.H + 6, fade(g, o.half ? 60 : 80, o.half ? 94 : 120, C.black, alpha(C.black, 0))); for (let i = 0; i < 16; i++) { const x = R() * 85, y = R() * v.H, r = 9 + R() * 18, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, alpha(C[o.c[i % 2]], 0.5)); q.addColorStop(1, alpha(C[o.c[i % 2]], 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); } for (let i = 0; i < 110; i++) disc(g, L + R() * 135, R() * v.H, 0.3 + R() * 0.9, '#fff'); if (o.planet) { const x = v.top ? 45 : 50, y = v.top ? v.mid : 32; disc(g, x, y, 15, C[o.c[0]]); g.save(); g.translate(x, y); g.rotate(-0.35); g.scale(1, 0.28); ring(g, 0, 0, 25, C.white, 3.5); g.restore(); } },
    drip(g, v, C, o, R) { const f = (y0, s, H) => { g.beginPath(); g.moveTo(L, y0); let x = L; while (x < E) { const w = 6 + R() * 8, d = H * (o.d * 0.4 + R() * o.d); g.lineTo(x, y0 + s * H * 0.12); g.lineTo(x, y0 + s * d); g.arc(x + w / 2, y0 + s * d, w / 2, Math.PI, 0, s > 0); g.lineTo(x + w, y0 + s * H * 0.12); x += w + 2.5 + R() * 6; } g.lineTo(E, y0); g.closePath(); g.fillStyle = C[o.c]; g.fill(); }; if (v.top) { if (o.inner) { box(g, L, v.mid - 16, W + 60, 32, C[o.c]); f(v.mid - 14, -1, 45); f(v.mid + 14, 1, 45); } else { f(-1, 1, 45); f(HT + 1, -1, 45); } } else f(-1, 1, HS); },
    blocks(g, v, C, o) { o.b.forEach(([x, w, c]) => { const k = o.k * v.H; if (v.top && o.vee) poly(g, [[x + k / 2, v.mid], [x, -2], [x + w, -2], [x + w + k / 2, v.mid], [x + w, HT + 2], [x, HT + 2]], C[c]); else poly(g, [[x + k, -2], [x + w + k, -2], [x + w, v.H + 2], [x, v.H + 2]], C[c]); }); },
    scales(g, v, C, o) { const r = o.r; for (let i = 0, x = E; x > L - r; i++, x -= r * 0.8) for (let y = (i % 2) * r; y < v.H + r; y += r * 2) { const k = Math.max(0, Math.min(1, (o.rear ? 175 - x : x - 10) / 150)); g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x - r * 1.1, y - r * 0.8, x - r * 1.45, y); g.quadraticCurveTo(x - r * 1.1, y + r * 0.8, x, y + r); g.closePath(); g.fillStyle = mix(C.base, C[o.c], k * (0.55 + (i % 3) * 0.16)); g.fill(); g.strokeStyle = C.dark; g.lineWidth = 0.9; g.stroke(); } },
    shark(g, v, C, o) { if (v.top) { const m = v.mid; box(g, L, m - 15, 122, 30, C[o.c]); poly(g, [[132, m - 13], [156, m], [132, m + 13]], C[o.c]); const jaw = (dx, c) => { g.beginPath(); g.moveTo(E, -4); g.lineTo(166 + dx, -4); g.quadraticCurveTo(196 + dx, m, 166 + dx, HT + 4); g.lineTo(E, HT + 4); g.closePath(); g.fillStyle = c; g.fill(); }; jaw(0, o.mouth); for (let k = 0; k < 11; k++) { const y = 2 + k * 9.4, x = 166 + 15 * (1 - ((y + 3 - m) / 56) ** 2); poly(g, [[x, y], [x, y + 8.6], [x + 13, y + 4.3]], C.white); } [-1, 1].forEach((q) => { disc(g, 150, m + q * 33, 7.5, C.white); disc(g, 152, m + q * 33, 4, C.black); line(g, [[139, m + q * 25], [161, m + q * 28.5]], C.black, 3.4); }); return; } [0, 1, 2].forEach((k) => line(g, [[112 - k * 8, 24], [105 - k * 8, 50]], C[o.c], 3.2, 'round')); poly(g, [[L, 54], [150, 54], [130, 70], [L, 70]], C[o.c]); poly(g, [[150, 40], [205, 30], [205, 58], [166, 56]], o.mouth); for (let k = 0; k < 6; k++) poly(g, [[153 + k * 8.4, 39.6 - k * 1.5], [161 + k * 8.4, 38 - k * 1.5], [158 + k * 8.4, 48 - k]], C.white); },
    skull(g, v, C, o) { const S = (x, y, s, r) => { g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s); g.beginPath(); g.ellipse(0, -4, 17, 15, 0, 0, TAU); g.fillStyle = C[o.c]; g.fill(); box(g, -9, 6, 18, 11, C[o.c]); [-1, 1].forEach((k) => { g.beginPath(); g.ellipse(k * 7, -3, 4.8, 5.4, k * 0.3, 0, TAU); g.fillStyle = C[o.eye]; g.fill(); }); poly(g, [[0, 3], [-2.6, 8], [2.6, 8]], C[o.eye]); [-4.5, 0, 4.5].forEach((k) => box(g, k - 0.7, 11, 1.4, 6, C[o.eye])); if (o.bones) { g.globalCompositeOperation = 'destination-over'; } g.restore(); }; if (o.many) { for (let i = 0; i < 7; i++) for (let j = 0; j < (v.top ? 3 : 2); j++) S(14 + i * 30 + (j % 2) * 15, 17 + j * 34, 0.62, v.top ? Math.PI / 2 : 0); } else if (v.top) { line(g, [[134, 20], [186, HT - 20]], C[o.c], 6, 'round'); line(g, [[186, 20], [134, HT - 20]], C[o.c], 6, 'round'); S(160, v.mid, 1.35, Math.PI / 2); S(66, v.mid, 1.6, Math.PI / 2); } else { S(92, 36, 1.25, 0); box(g, L, 60, W + 60, 8, C.black); } },
    wings(g, v, C, o) { twin(g, v, (q, H) => { for (let i = 0; i < o.n; i++) { const y = v.top ? 4 + i * (H - 6) / o.n : 14 + i * 44 / o.n, len = (v.top ? 130 : 150) * (1 - i / o.n * 0.62), x = 148 - i * 2; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x - len * 0.5, y - 9, x - len, y - 3 + i); q.quadraticCurveTo(x - len * 0.55, y + 7, x, y + 6.5); q.closePath(); q.fillStyle = C[o.c[i % o.c.length]]; q.fill(); } }); },
    tribal(g, v, C, o) { twin(g, v, (q, H) => { for (let i = 0; i < 4; i++) { const x = 185 - i * 46, s = H / 52; const h = (a, b, c, d, e, f) => { q.beginPath(); q.moveTo(x + a, b * s); q.bezierCurveTo(x + c, d * s, x + e, f * s, x - 50, (i % 2 ? 40 : 12) * s); q.bezierCurveTo(x + e + 8, (f + 9) * s, x + c + 3, (d + 11) * s, x + a, b * s); q.fillStyle = C[o.c[i % o.c.length]]; q.fill(); }; h(8, 27, -12, 2, -30, 34); h(2, 34, -20, 58, -28, 16); poly(q, [[x - 12, 20 * s], [x - 34, 6 * s], [x - 20, 26 * s]], C[o.c[i % o.c.length]]); } }); },
    glitch(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const y = R() * v.H, x = R() * W - 20, w = 14 + R() * 60, h = 1.2 + R() * 4.5; box(g, x - 4, y, w, h, C[o.c[0]]); box(g, x + 4, y + h * 0.3, w, h * 0.8, C[o.c[1]]); if (i % 3 === 0) box(g, x + 1, y + 0.4, w, h * 0.7, C.white); } },
    pixels(g, v, C, o, R) { const s = o.r; for (let x = L; x < E; x += s) for (let y = 0; y < v.H; y += s) { const k = o.front ? (x - 60) / 130 : (130 - x) / 130; if (R() < k * k * 1.3 + (k > 0.8 ? 1 : 0)) box(g, x, y, s + 0.2, s + 0.2, C[o.c[(R() * o.c.length) | 0]]); } },
    rings(g, v, C, o) { const pts = o.target ? [[v.top ? 130 : 95, v.H / 2 + (v.top ? 0 : 4)]] : [[20, 0], [85, v.H], [150, 0], [215, v.H]]; pts.forEach(([x, y]) => { for (let r = o.max, i = 0; r > 2; r -= o.w * 2, i++) ring(g, x, y, r, C[o.c[i % o.c.length]], o.w); }); if (o.target) disc(g, pts[0][0], pts[0][1], o.w * 1.1, C[o.c[0]]); },
    rays(g, v, C, o) { const x = o.rear ? -10 : 208, y = v.top ? v.mid : o.rear ? 60 : 44, n = o.n; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 0.5) / n * TAU; poly(g, [[x, y], [x + Math.cos(a) * 330, y + Math.sin(a) * 330], [x + Math.cos(b) * 330, y + Math.sin(b) * 330]], C[o.c]); } if (o.sun) { disc(g, x, y, 32, C[o.sun]); } },
    retro(g, v, C, o) { const x0 = 78; if (v.top) { for (let i = -7; i <= 7; i++) line(g, [[x0, v.mid + i * 4], [L, v.mid + i * 17]], C[o.c[0]], 1.4); for (let i = 0; i < 7; i++) { const x = x0 - Math.pow(i / 6, 1.7) * 104; line(g, [[x, -2], [x, HT + 2]], C[o.c[0]], 1.4); } g.save(); g.beginPath(); g.rect(x0, 0, 90, HT); g.clip(); disc(g, x0, v.mid, 40, C[o.c[1]]); for (let i = 0; i < 6; i++) box(g, x0 + 2 + i * 6.5, 0, 3.6 - i * 0.5, HT, C.base); g.restore(); return; } for (let y = 40, i = 0; y < 70; y += 3 + i * 1.8, i++) line(g, [[L, y], [E, y]], C[o.c[0]], 1.3); for (let i = -9; i <= 9; i++) line(g, [[100 + i * 9, 40], [100 + i * 24, 68]], C[o.c[0]], 1.3); g.save(); g.beginPath(); g.rect(0, 0, W, 40); g.clip(); disc(g, 100, 40, 24, C[o.c[1]]); for (let i = 0; i < 4; i++) box(g, 70, 36 - i * 5, 60, 2.2 - i * 0.4, C.base); g.restore(); },
    web(g, v, C, o) { const x = o.rear ? 12 : 190, y = v.top ? v.mid : 6, n = o.n, P = []; for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.12; P.push(a); line(g, [[x, y], [x + Math.cos(a) * 260, y + Math.sin(a) * 260]], C[o.c], 1.3); } for (let r = 13; r < o.max; r += 13 + r * 0.05) for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], m = (a + (b < a ? b + TAU : b)) / 2; g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.quadraticCurveTo(x + Math.cos(m) * r * 0.82, y + Math.sin(m) * r * 0.82, x + Math.cos(b) * r, y + Math.sin(b) * r); g.strokeStyle = C[o.c]; g.lineWidth = 1.2; g.stroke(); } },
    plaid(g, v, C, o) { const s = o.r; for (let x = L; x < E; x += s) { box(g, x, -2, s * 0.42, v.H + 4, alpha(C[o.c[0]], 0.5)); box(g, x + s * 0.7, -2, 1.5, v.H + 4, C[o.c[1]]); } for (let y = v.top ? v.mid - s * 4 : 0; y < v.H; y += s) { box(g, L, y, W + 60, s * 0.42, alpha(C[o.c[0]], 0.5)); box(g, L, y + s * 0.7, W + 60, 1.5, C[o.c[1]]); } },
    topo(g, v, C, o, R) { const c = [0, 1, 2, 3, 4].map(() => [R() * W, R() * v.H, 20 + R() * 30, 0.7 + R() * 0.6]), f = (x, y) => c.reduce((s, q) => s + q[3] * Math.exp(-((x - q[0]) ** 2 + (y - q[1]) ** 2) / (q[2] * q[2])), 0), s = 1.6; for (let x = L; x < E; x += s) for (let y = 0; y < v.H; y += s) { const a = f(x, y) * o.n, i = Math.floor(a), e = Math.floor(f(x + s, y) * o.n) !== i || Math.floor(f(x, y + s) * o.n) !== i; if (e) box(g, x, y, s + 0.2, s + 0.2, C[o.c[0]]); else if (o.fill && i % 2) box(g, x, y, s + 0.2, s + 0.2, C[o.c[1]]); } },
    brush(g, v, C, o, R) { o.c.forEach((c, k) => { const y0 = v.H * (0.28 + k * 0.42), x0 = 8 + k * 26; for (let i = 0; i < 46; i++) { const y = y0 + (i / 46 - 0.5) * v.H * 0.36, a = x0 + R() * 24, b = 200 - k * 22 - R() * 50; line(g, [[a, y + 6], [(a + b) / 2, y - 3], [b, y - 9]], C[c], 0.5 + R() * 1.4); } }); },
    split(g, v, C, o) { if (o.side) { if (v.top) box(g, L, v.mid, W + 60, HT, C[o.c[0]]); else if (v.mir) box(g, L, -2, W + 60, HS + 4, C[o.c[0]]); if (v.top) box(g, L, v.mid - 1.5, W + 60, 3, C[o.c[1]]); } else { const x = 78; poly(g, v.top ? [[L, -2], [x, -2], [x + 26, v.mid], [x, HT + 2], [L, HT + 2]] : [[L, -2], [x, -2], [x - 26, HS + 2], [L, HS + 2]], C[o.c[0]]); line(g, v.top ? [[x, -2], [x + 26, v.mid], [x, HT + 2]] : [[x, -2], [x - 26, HS + 2]], C[o.c[1]], 4); } },
    shards(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const front = o.front, x = front ? 200 - R() * 60 : R() * 40, y = R() * v.H, len = 30 + R() * 75, a = (front ? Math.PI : 0) + (R() - 0.5) * 0.9, w = 3 + R() * 9, dx = Math.cos(a), dy = Math.sin(a), t = [x + dx * len, y + dy * len]; const p = [[x - dy * w, y + dx * w], t, [x + dy * w, y - dx * w], [x - dx * len * 0.3, y - dy * len * 0.3]]; poly(g, p, C[o.c[i % o.c.length]]); line(g, [p[3], t], C.white, 0.6); } },
    petals(g, v, C, o, R) { const F = (x, y, r, c) => { for (let i = 0; i < o.p; i++) { const a = i / o.p * TAU + r; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.6, r * (o.thin ? 0.2 : 0.4), a, 0, TAU); g.fillStyle = c; g.fill(); } disc(g, x, y, r * 0.24, C[o.mid]); }; if (o.branch) line(g, [[-20, v.H * 0.85], [50, v.H * 0.6], [105, v.H * 0.68], [170, v.H * 0.3], [215, v.H * 0.35]], C.dark, 3.5, 'round'); for (let i = 0; i < o.n; i++) F(R() * W, R() * v.H, o.r * (0.55 + R() * 0.7), C[o.c[i % o.c.length]]); },
    arrows(g, v, C, o) { const s = o.r; for (let i = 0, x = -10; x < 205; i++, x += s * 1.9) for (let j = 0, y = v.top ? v.mid - s * 3.9 : s * 0.4; y < v.H; j++, y += s * 1.3) { const X = x + (j % 2) * s, c = C[o.c[(i + j) % o.c.length]]; if (o.solid) poly(g, [[X, y], [X + s, y + s / 2], [X, y + s]], c); else poly(g, [[X, y], [X + s * 0.45, y], [X + s, y + s / 2], [X + s * 0.45, y + s], [X, y + s], [X + s * 0.55, y + s / 2]], c); } },
    hazard(g, v, C, o) { const f = (y, h) => { g.save(); g.beginPath(); g.rect(L, y, W + 60, h); g.clip(); box(g, L, y, W + 60, h, C[o.c[0]]); for (let x = L - 20; x < E + 20; x += o.r * 2) poly(g, [[x, y + h], [x + o.r, y + h], [x + o.r + h * 0.8, y], [x + h * 0.8, y]], C[o.c[1]]); g.restore(); }; if (v.top) { if (o.mid) f(v.mid - 11, 22); else { f(4, 13); f(HT - 17, 13); } } else f(o.mid ? 47 : 28, 14); },
    icons(g, v, C, o, R) { const s = o.r; const pickI = (i, y) => ({ heart: (q) => { q.beginPath(); q.moveTo(0, 0.9); q.bezierCurveTo(-1.5, -0.2, -0.8, -1.2, 0, -0.45); q.bezierCurveTo(0.8, -1.2, 1.5, -0.2, 0, 0.9); q.fill(); }, crown: (q) => { q.beginPath(); [[-1, 0.7], [-1, -0.5], [-0.45, 0.05], [0, -0.9], [0.45, 0.05], [1, -0.5], [1, 0.7]].forEach((p, i) => (i ? q.lineTo(p[0], p[1]) : q.moveTo(p[0], p[1]))); q.fill(); }, paw: (q) => { q.beginPath(); q.ellipse(0, 0.4, 0.6, 0.5, 0, 0, TAU); q.fill(); [[-0.75, -0.1], [-0.28, -0.6], [0.28, -0.6], [0.75, -0.1]].forEach((p) => { q.beginPath(); q.ellipse(p[0], p[1], 0.2, 0.3, 0, 0, TAU); q.fill(); }); }, snow: (q) => { for (let i = 0; i < 6; i++) { q.save(); q.rotate(i * TAU / 6); q.fillRect(-0.08, -1, 0.16, 1); q.fillRect(-0.32, -0.75, 0.64, 0.13); q.restore(); } },
      spade: (q) => { q.beginPath(); q.moveTo(0, -1); q.bezierCurveTo(0.3, -0.5, 1.1, -0.1, 0.8, 0.4); q.bezierCurveTo(0.6, 0.7, 0.2, 0.6, 0.1, 0.35); q.lineTo(0.3, 0.95); q.lineTo(-0.3, 0.95); q.lineTo(-0.1, 0.35); q.bezierCurveTo(-0.2, 0.6, -0.6, 0.7, -0.8, 0.4); q.bezierCurveTo(-1.1, -0.1, -0.3, -0.5, 0, -1); q.fill(); },
      club: (q) => { [[0, -0.5], [-0.5, 0.15], [0.5, 0.15]].forEach((p) => { q.beginPath(); q.arc(p[0], p[1], 0.42, 0, TAU); q.fill(); }); q.beginPath(); q.moveTo(0, 0); q.lineTo(0.3, 0.95); q.lineTo(-0.3, 0.95); q.fill(); },
      diamond: (q) => { q.beginPath(); q.moveTo(0, -1); q.lineTo(0.68, 0); q.lineTo(0, 1); q.lineTo(-0.68, 0); q.fill(); },
      note: (q) => { q.beginPath(); q.ellipse(-0.5, 0.65, 0.36, 0.27, -0.3, 0, TAU); q.ellipse(0.5, 0.45, 0.36, 0.27, -0.3, 0, TAU); q.fill(); q.fillRect(-0.28, -0.75, 0.16, 1.4); q.fillRect(0.72, -0.95, 0.16, 1.4); q.beginPath(); q.moveTo(-0.28, -0.75); q.lineTo(0.88, -0.95); q.lineTo(0.88, -0.6); q.lineTo(-0.28, -0.4); q.fill(); },
      rocket: (q) => { q.beginPath(); q.moveTo(0, -1); q.bezierCurveTo(0.6, -0.5, 0.45, 0.2, 0.35, 0.5); q.lineTo(0.75, 0.9); q.lineTo(0.2, 0.7); q.lineTo(0, 1.05); q.lineTo(-0.2, 0.7); q.lineTo(-0.75, 0.9); q.lineTo(-0.35, 0.5); q.bezierCurveTo(-0.45, 0.2, -0.6, -0.5, 0, -1); q.fill(); q.fillStyle = C.base; q.beginPath(); q.arc(0, -0.2, 0.18, 0, TAU); q.fill(); },
      plane: (q) => { q.beginPath(); q.moveTo(0, -1); q.lineTo(0.85, 0.8); q.lineTo(0.12, 0.45); q.lineTo(0, 0.95); q.lineTo(-0.12, 0.45); q.lineTo(-0.85, 0.8); q.fill(); },
      butterfly: (q) => { [-1, 1].forEach((k) => { q.beginPath(); q.ellipse(k * 0.5, -0.35, 0.55, 0.42, k * -0.6, 0, TAU); q.fill(); q.beginPath(); q.ellipse(k * 0.38, 0.42, 0.38, 0.34, k * 0.5, 0, TAU); q.fill(); }); q.fillRect(-0.07, -0.6, 0.14, 1.3); },
      bat: (q) => { q.beginPath(); q.moveTo(0, -0.35); q.lineTo(0.16, -0.6); q.lineTo(0.24, -0.3); q.quadraticCurveTo(0.7, -0.65, 1.2, -0.35); q.quadraticCurveTo(0.95, 0, 0.95, 0.3); q.quadraticCurveTo(0.6, 0.05, 0.42, 0.35); q.quadraticCurveTo(0.2, 0.2, 0, 0.6); q.quadraticCurveTo(-0.2, 0.2, -0.42, 0.35); q.quadraticCurveTo(-0.6, 0.05, -0.95, 0.3); q.quadraticCurveTo(-0.95, 0, -1.2, -0.35); q.quadraticCurveTo(-0.7, -0.65, -0.24, -0.3); q.lineTo(-0.16, -0.6); q.fill(); },
      ghost: (q) => { q.beginPath(); q.arc(0, -0.2, 0.7, Math.PI, 0); q.lineTo(0.7, 0.9); q.lineTo(0.35, 0.6); q.lineTo(0, 0.9); q.lineTo(-0.35, 0.6); q.lineTo(-0.7, 0.9); q.fill(); q.fillStyle = C.black; [-0.27, 0.27].forEach((k) => { q.beginPath(); q.ellipse(k, -0.2, 0.13, 0.2, 0, 0, TAU); q.fill(); }); },
      gem: (q) => { q.beginPath(); q.moveTo(-0.55, -0.65); q.lineTo(0.55, -0.65); q.lineTo(1, -0.15); q.lineTo(0, 0.95); q.lineTo(-1, -0.15); q.fill(); q.strokeStyle = C.base; q.lineWidth = 0.09; q.beginPath(); q.moveTo(-1, -0.15); q.lineTo(1, -0.15); q.moveTo(-0.4, -0.15); q.lineTo(0, 0.9); q.lineTo(0.4, -0.15); q.lineTo(0, -0.62); q.lineTo(-0.4, -0.15); q.stroke(); },
      anchor: (q) => { q.lineWidth = 0.2; q.strokeStyle = q.fillStyle; q.beginPath(); q.arc(0, -0.72, 0.2, 0, TAU); q.moveTo(0, -0.5); q.lineTo(0, 0.85); q.moveTo(-0.4, -0.25); q.lineTo(0.4, -0.25); q.moveTo(-0.8, 0.25); q.quadraticCurveTo(-0.6, 0.85, 0, 0.85); q.quadraticCurveTo(0.6, 0.85, 0.8, 0.25); q.stroke(); },
      drop: (q) => { q.beginPath(); q.moveTo(0, -1); q.bezierCurveTo(0.25, -0.4, 0.68, 0, 0.68, 0.36); q.arc(0, 0.36, 0.68, 0, Math.PI); q.bezierCurveTo(-0.68, 0, -0.25, -0.4, 0, -1); q.fill(); },
      ball: (q) => { q.beginPath(); q.arc(0, 0, 0.9, 0, TAU); q.fill(); q.fillStyle = C.base; for (let i = 0; i < 6; i++) { const a = i * TAU / 6; q.beginPath(); q.arc(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.15, 0, TAU); q.fill(); } q.beginPath(); q.arc(0, 0, 0.24, 0, TAU); q.fill(); },
    })[o.is ? o.is[(i * 2 + Math.round(y / (s * 3))) % o.is.length] : o.i]; for (let i = 0, x = 6; x < 205; i++, x += s * 2.6) for (let y = v.top ? v.mid - s * 4.5 + (i % 2) * s * 1.5 : s + (i % 2) * s * 1.5; y < v.H + s; y += s * 3) { g.save(); g.translate(x, y); if (v.top) g.rotate(Math.PI / 2); g.rotate((R() - 0.5) * 0.5); g.scale(s, s); g.fillStyle = C[o.c[i % o.c.length]]; pickI(i, y)(g); g.restore(); } },
    claws(g, v, C, o) { const f = (x, y, s, n) => { for (let i = 0; i < n; i++) { const X = x + i * 15 * s, w = 3.4 * s; poly(g, [[X + 26 * s, y - 34 * s], [X + 10 * s + w, y], [X - 14 * s, y + 34 * s], [X + 10 * s - w, y - 2]], C[o.c]); if (o.edge) line(g, [[X + 26 * s, y - 34 * s], [X + 10 * s + w, y], [X - 14 * s, y + 34 * s]], C[o.edge], 1.1); } }; if (o.two) { f(20, v.H / 2, v.top ? 1.1 : 0.85, 3); f(120, v.H / 2, v.top ? 1.1 : 0.85, 3); } else f(48, v.H / 2, v.top ? 1.6 : 1.05, 5); },
    equal(g, v, C, o, R) { const s = o.r; twin(g, v, (q, H) => { const T = rng(o.s); for (let i = 0, x = -10; x < 210; i++, x += s * 1.3) { const h = (0.25 + 0.55 * Math.abs(Math.sin(i * 0.55 + o.s)) * (0.6 + T() * 0.5)) * H; if (o.led) for (let y = 0; y < h; y += 4.2) box(q, x, v.top ? H - y - 3.4 : H - y - 3.4, s, 3.1, C[o.c[y > h * 0.66 ? 1 : 0]]); else box(q, x, H - h, s, h + 2, C[o.c[i % 2]]); } }); },
    bricks(g, v, C, o, R) { const w = o.r * 2.1, h = o.r; for (let j = 0, y = v.top ? v.mid - h * 7 : 0; y < v.H; j++, y += h) for (let x = L - (j % 2) * w / 2; x < E; x += w) { const c = R() < o.k ? C[o.c[(R() * o.c.length) | 0]] : mix(C.base, '#05070c', R() * 0.22); box(g, x + 0.6, y + 0.6, w - 1.2, h - 1.2, c); } if (o.gap) { g.globalCompositeOperation = 'destination-over'; box(g, L, -4, W + 60, v.H + 8, C[o.gap]); g.globalCompositeOperation = 'source-over'; } },
    helix(g, v, C, o) { const m = v.top ? v.mid : 36, a = o.a * (v.top ? 1 : 0.72), f = 0.052 * o.f; for (let x = L; x < E; x += 5.2) { const s = Math.sin(x * f) * a; if (o.rungs) line(g, [[x, m + s], [x, m - s]], C[o.c[2]], 1.6); } for (const k of [1, -1]) { const p = []; for (let x = L; x <= E; x += 2) p.push([x, m + k * Math.sin(x * f) * a]); line(g, p, C[o.c[k > 0 ? 0 : 1]], o.w, 'round'); } if (!o.rungs) { const p = []; for (let x = L; x <= E; x += 2) p.push([x, m + Math.sin(x * f + 1.57) * a * 0.8]); line(g, p, C[o.c[2]], o.w * 0.7); } },
    carbon(g, v, C, o) { const x0 = o.roof ? 40 : 122, x1 = o.roof ? 118 : E; g.save(); g.beginPath(); if (v.top) g.rect(x0, o.roof ? -2 : 14, x1 - x0, o.roof ? HT + 4 : HT - 28); else g.rect(L, 46, W + 60, 24); g.clip(); box(g, L, -2, W + 60, v.H + 4, '#14171e'); for (let i = 0, x = L; x < E; i++, x += 3) for (let j = 0, y = 0; y < v.H; j++, y += 3) if ((i + j) % 4 < 2) box(g, x, y, 3, 3, (i + j) % 4 ? '#2b313d' : '#222731'); g.restore(); if (v.top) { if (o.roof) { box(g, x0 - 3, -2, 3, HT + 4, C[o.c]); box(g, x1, -2, 3, HT + 4, C[o.c]); } else line(g, [[E, 14], [x0, 14], [x0, HT - 14], [E, HT - 14]], C[o.c], 2.6); } else box(g, L, 44, W + 60, 2.4, C[o.c]); },
    orbit(g, v, C, o, R) { const n = o.n; for (let i = 0; i < n; i++) { const x = 20 + i * (170 / n) + R() * 8, y = v.H * (0.25 + R() * 0.5), r = 6 + R() * 7; g.save(); g.translate(x, y); g.rotate(R() * 3); g.scale(1, 0.42); ring(g, 0, 0, r * 2.1, C[o.c[1]], 1.8); ring(g, 0, 0, r * 2.8, C[o.c[1]], 0.9); g.restore(); disc(g, x, y, r, C[o.c[0]]); disc(g, x + r * 0.35, y + r * 0.2, r * 0.72, mix(C[o.c[0]], '#05070c', 0.25)); } },
    peaks(g, v, C, o, R) { twin(g, v, (q, H) => { o.c.forEach((c, k) => { const T = rng(o.s + k), p = [[L, H + 2]]; for (let x = L; x <= E; x += o.r) p.push([x + T() * o.r * 0.5, H - H * (0.72 - k * 0.24) * (0.45 + T() * 0.75)], [x + o.r * 0.5, H - H * (0.72 - k * 0.24) * 0.32]); p.push([E, H + 2]); poly(q, p, C[c]); }); }); },
    city(g, v, C, o, R) { twin(g, v, (q, H) => { const T = rng(o.s); for (let x = L; x < E;) { const w = 7 + T() * 11, h = H * (0.28 + T() * 0.5); box(q, x, H - h, w, h + 2, C[o.c[0]]); if (T() < 0.3) box(q, x + w / 2 - 0.5, H - h - 6, 1, 6, C[o.c[0]]); for (let a = x + 1.6; a < x + w - 2; a += 3.2) for (let b = H - h + 2.4; b < H - 1; b += 4) if (T() < 0.55) box(q, a, b, 1.7, 2, C[o.c[1]]); x += w + 1; } }); },
    bubbles(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = R() * W, y = R() * v.H, r = 2.5 + R() * R() * o.r; if (o.line) { ring(g, x, y, r, C[o.c[i % o.c.length]], 1.4); g.beginPath(); g.arc(x, y, r * 0.68, 3.6, 4.6); g.strokeStyle = C.white; g.lineWidth = 1.2; g.stroke(); } else { disc(g, x, y, r, alpha(C[o.c[i % o.c.length]], 0.75)); disc(g, x - r * 0.3, y - r * 0.3, r * 0.22, C.white); } } },
    leopard(g, v, C, o, R) { const s = o.r; for (let x = 0; x < W + 10; x += s * 2.1) for (let y = 2; y < v.H + s; y += s * 1.8) { const X = x + (R() - 0.5) * s, Y = y + (R() - 0.5) * s, r = s * (0.55 + R() * 0.25), a = R() * 6; if (o.snake) { poly(g, [[X - r * 1.25, Y], [X, Y - r], [X + r * 1.25, Y], [X, Y + r]], C[o.c[0]]); poly(g, [[X - r * 0.6, Y], [X, Y - r * 0.45], [X + r * 0.6, Y], [X, Y + r * 0.45]], C[o.c[1]]); } else { blob(g, R, X, Y, r * 0.8, C[o.c[1]], 0.2); [0, 2.2, 4.1].forEach((d) => { g.beginPath(); g.arc(X, Y, r, a + d, a + d + 1.3); g.strokeStyle = C[o.c[0]]; g.lineWidth = s * 0.27; g.lineCap = 'round'; g.stroke(); }); } } },
    cow(g, v, C, o, R) { for (let i = 0; i < o.n; i++) blob(g, R, 10 + i * (190 / o.n) + R() * 12, v.H * (i % 2 ? 0.24 : 0.78) + R() * 8, o.r * (0.7 + R() * 0.6), C[o.c], 0.32); },
    // ---- the second hundred
    gears(g, v, C, o, R) { const G = (x, y, r, c) => { const n = Math.round(r * 0.7) + 5, p = []; for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * TAU, q = i % 4 < 2 ? r : r * 0.82; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } poly(g, p, c); disc(g, x, y, r * 0.5, C.base); disc(g, x, y, r * 0.2, c); }; for (let i = 0; i < o.n; i++) G(8 + i * (190 / o.n) + R() * 8, v.H * (i % 2 ? 0.22 : 0.76), o.r * (0.6 + R() * 0.65), C[o.c[i % o.c.length]]); },
    plates(g, v, C, o, R) { const s = o.r; for (let i = 0, x = L; x < E; i++, x += s) for (let y = v.top ? v.mid - s * 2 : 0; y < v.H; y += s) { box(g, x + 0.8, y + 0.8, s - 1.6, s - 1.6, R() < o.k ? C[o.c[0]] : mix(C.base, '#05070c', 0.1 + R() * 0.2)); [[3, 3], [s - 3, 3], [3, s - 3], [s - 3, s - 3]].forEach((q) => disc(g, x + q[0], y + q[1], 1.1, C[o.c[1]])); } },
    stitch(g, v, C, o, R) { const P = (x, y, w, h, c) => { box(g, x, y, w, h, c); g.setLineDash([3.4, 2.2]); g.strokeStyle = C[o.c[1]]; g.lineWidth = 1; g.strokeRect(x + 2, y + 2, w - 4, h - 4); g.setLineDash([]); }; for (let i = 0; i < o.n; i++) P(R() * 180 - 5, R() * (v.H - 14), 18 + R() * 30, 14 + R() * 20, C[o.c[0]] === C.base ? C.base : i % 3 ? C[o.c[0]] : C[o.c[2]]); },
    pow(g, v, C, o) { const x = v.top ? 158 : 95, y = v.top ? v.mid : 38, r = v.top ? 34 : 27, s = 7; for (let i = 0, a = L; a < E; i++, a += s * 0.87) for (let b = (i % 2) * s / 2; b < v.H; b += s) disc(g, a, b, 1.7, C[o.c[2]]); star(g, x, y, r + 5, C.black, 12, 0.66, 0.1); star(g, x, y, r, C[o.c[0]], 12, 0.66, 0.1); text(g, v, o.t, x, y, r * 0.72, C[o.c[1]], C.black); if (v.top) { star(g, 62, y, 34, C.black, 12, 0.66, 0.3); star(g, 62, y, 30, C[o.c[0]], 12, 0.66, 0.3); text(g, v, o.t, 62, y, 22, C[o.c[1]], C.black); } },
    tag(g, v, C, o, R) { const t = (o.t === '@' ? v.city : o.t).replace(/ /g, '\u2002'), L1 = Math.max(3, t.length); if (o.rep) { const h = o.r; for (let j = 0, y = v.top ? v.mid - h * 3.4 : h * 0.6; y < v.H + h; j++, y += h * 1.12) for (let x = L - (j % 2) * h * L1 * 0.35; x < E; x += h * L1 * 0.78 + h * 0.6) { g.save(); g.translate(x, y); if (v.top) g.scale(1, -1); else if (v.mir) g.scale(-1, 1); g.font = `italic 900 ${h}px "Arial Black", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = C[o.c[j % o.c.length]]; g.fillText(t, 0, 0); g.restore(); } return; } const hs = 82 / (L1 * 0.74), ht = 82 / (L1 * 0.74); if (v.top) { box(g, 138, -2, 40, HT + 4, C[o.c[1]]); text(g, v, t, 158, v.mid, Math.min(30, ht), C[o.c[0]]); box(g, 44, -2, 44, HT + 4, C[o.c[1]]); text(g, v, t, 66, v.mid, Math.min(34, ht), C[o.c[0]]); } else { box(g, L, 28, W + 60, 30, C[o.c[1]]); text(g, v, t, 96, 43.5, Math.min(26, hs), C[o.c[0]]); box(g, L, 60, W + 60, 2.5, C[o.c[0]]); } },
    code(g, v, C, o, R) { g.font = `700 ${o.r}px "Courier New", monospace`; g.textBaseline = 'top'; g.textAlign = 'left'; const w = o.r * 0.68; for (let x = L; x < E; x += w) { const st = R() * v.H * 1.4 - v.H * 0.4, n = 3 + R() * 9; for (let k = 0, y = st; k < n; k++, y += o.r * 0.92) { g.fillStyle = k > n - 2 ? C[o.c[1]] : alpha(C[o.c[0]], 0.25 + 0.75 * k / n); g.save(); g.translate(x + w / 2, y); if (v.top) g.scale(1, -1); else if (v.mir) g.scale(-1, 1); g.fillText(o.t[(R() * o.t.length) | 0], -w / 2, v.top ? -o.r : 0); g.restore(); } } },
    maze(g, v, C, o, R) { const s = o.r; g.lineCap = 'round'; for (let x = L; x < E; x += s) for (let y = v.top ? v.mid - s * 9 : 0; y < v.H; y += s) R() < 0.5 ? line(g, o.square ? [[x, y], [x + s, y]] : [[x, y], [x + s, y + s]], C[o.c], o.w, 'round') : line(g, o.square ? [[x, y], [x, y + s]] : [[x + s, y], [x, y + s]], C[o.c], o.w, 'round'); },
    truchet(g, v, C, o, R) { const s = o.r; for (let x = L; x < E; x += s) for (let y = 0; y < v.H + s; y += s) { const f = R() < 0.5; for (const [c, w] of [[o.c[0], o.w], [o.c[1], o.w * 0.36]]) { g.strokeStyle = C[c]; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); if (f) { g.arc(x, y, s / 2, 0, TAU / 4); g.moveTo(x + s / 2, y + s); g.arc(x + s, y + s, s / 2, Math.PI, Math.PI * 1.5); } else { g.arc(x + s, y, s / 2, TAU / 4, Math.PI); g.moveTo(x + s / 2, y + s); g.arc(x, y + s, s / 2, 0, -TAU / 4, true); } g.stroke(); } } },
    herring(g, v, C, o) { const w = o.r, h = o.r * 3, k = 0.7071; g.save(); g.translate(W / 2, v.H / 2); g.rotate(Math.PI / 4); for (let i = -16; i < 16; i++) for (let j = -12; j < 12; j++) { const X = i * w + j * h, Y = i * w - j * h * 0; if ((i + j) % 2 === 0) box(g, X, Y - j * h, h - 0.9, w - 0.9, C[o.c[0]]); else box(g, X, Y - j * h, w - 0.9, h - 0.9, C[o.c[1]]); } g.restore(); },
    hound(g, v, C, o) { const s = o.r, q = s / 4; for (let x = L; x < E; x += s) for (let y = v.top ? v.mid - s * 5 : 0; y < v.H; y += s) { box(g, x, y, s / 2, s / 2, C[o.c]); poly(g, [[x + s / 2, y], [x + s / 2 + q, y], [x + s / 2, y + q]], C[o.c]); poly(g, [[x + s, y], [x + s, y + q], [x + s / 2 + q, y + s / 2], [x + s / 2, y + s / 2]], C[o.c]); poly(g, [[x, y + s / 2], [x + q, y + s / 2], [x, y + s / 2 + q]], C[o.c]); poly(g, [[x + s / 2, y + s / 2], [x + s / 2, y + s / 2 + q], [x + q, y + s], [x, y + s]], C[o.c]); } },
    argyle(g, v, C, o) { const a = o.r, b = o.r * 1.4; for (let i = 0, x = L; x < E + a; i++, x += a) for (let y = (i % 2) * b + (v.top ? v.mid - b * 4 : 0); y < v.H + b; y += b * 2) poly(g, [[x - a, y], [x, y - b], [x + a, y], [x, y + b]], C[o.c[(i >> 1) % 2]]); for (let x = L - 200; x < E + 200; x += a * 2) { const m = v.top ? v.mid - b * 4 : 0; g.setLineDash([3, 2]); line(g, [[x, m], [x + a * 8, m + b * 8]], C[o.c[2]], 0.9); line(g, [[x, m], [x - a * 8, m + b * 8]], C[o.c[2]], 0.9); g.setLineDash([]); } },
    quatre(g, v, C, o) { const s = o.r; for (let i = 0, x = L; x < E; i++, x += s) for (let y = (i % 2) * s + (v.top ? v.mid - s * 6 : 0); y < v.H + s; y += s * 2) { [[0, -0.45], [0.45, 0], [0, 0.45], [-0.45, 0]].forEach((q) => { g.beginPath(); g.arc(x + q[0] * s, y + q[1] * s, s * 0.46, 0, TAU); g.fillStyle = C[o.c[0]]; g.fill(); }); [[0, -0.45], [0.45, 0], [0, 0.45], [-0.45, 0]].forEach((q) => disc(g, x + q[0] * s, y + q[1] * s, s * 0.31, C[o.c[1]])); disc(g, x, y, s * 0.2, C[o.c[0]]); } },
    meander(g, v, C, o) { const u = o.r, f = (y, d) => { for (let x = L; x < E; x += u * 7) line(g, [[0, 0], [0, 5], [5, 5], [5, 2], [3, 2], [3, 3.2], [2, 3.2], [2, 1], [6, 1], [6, 6], [7, 6]].map((q) => [x + q[0] * u, y + d * (q[1] * u - 3 * u)]), C[o.c[0]], u * 0.62, 'square'); line(g, [[L, y - 4.2 * u], [E, y - 4.2 * u]], C[o.c[1]], u * 0.6); line(g, [[L, y + 4.2 * u], [E, y + 4.2 * u]], C[o.c[1]], u * 0.6); }; if (v.top) { f(o.two ? 19 : v.mid, 1); if (o.two) f(HT - 19, -1); } else f(42, 1); },
    aztec(g, v, C, o) { const s = o.r; for (let k = 0, y = v.top ? v.mid - s * 6 : -2; y < v.H + s; k++, y += s * 3) for (let i = 0, x = L; x < E; i++, x += s * 4) { for (let q = 0; q < 3; q++) box(g, x + q * s * 0.65, y + q * s * 0.6, s * 4 - q * s * 1.3 - 1, s * 0.6, C[o.c[(k + q) % o.c.length]]); poly(g, [[x + s * 1.2, y + s * 2.1], [x + s * 2, y + s * 1.8], [x + s * 2.8, y + s * 2.1], [x + s * 2, y + s * 2.6]], C[o.c[(k + 1) % o.c.length]]); } },
    mandala(g, v, C, o) { const f = (x, y, r) => { for (let k = 4; k > 0; k--) { const n = o.n, q = r * k / 4; for (let i = 0; i < n; i++) { const a = (i + (k % 2) / 2) / n * TAU; g.save(); g.translate(x + Math.cos(a) * q * 0.7, y + Math.sin(a) * q * 0.7); g.rotate(a); g.beginPath(); g.ellipse(0, 0, q * 0.32, q * 0.17, 0, 0, TAU); g.fillStyle = C[o.c[k % o.c.length]]; g.fill(); g.restore(); } ring(g, x, y, q * 0.42, C[o.c[(k + 1) % o.c.length]], 1); } disc(g, x, y, r * 0.09, C[o.c[0]]); }; if (v.top) { f(160, v.mid, 31); f(64, v.mid, 37); } else { f(95, 37, 25); f(12, 24, 19); } },
    bamboo(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = 6 + i * (195 / o.n) + R() * 6, w = 4 + R() * 5; for (let y = -4 - R() * 12; y < v.H; y += 22) { box(g, x, y, w, 20.6, C[o.c[i % 2]]); box(g, x - 0.8, y + 19.4, w + 1.6, 2, C[o.c[2]]); } for (let k = 0; k < 3; k++) { const y = R() * v.H, a = R() < 0.5 ? 1 : -1; g.beginPath(); g.moveTo(x + w / 2, y); g.quadraticCurveTo(x + a * 10, y - 7, x + a * 21, y - 1); g.quadraticCurveTo(x + a * 10, y + 1, x + w / 2, y); g.fillStyle = C[o.c[1]]; g.fill(); } } },
    clouds(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = R() * W, y = R() * v.H, r = o.r * (0.6 + R() * 0.7); if (o.swirl) { for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + k * r * 0.95, y + (k % 2) * r * 0.25, r * (0.75 - k * 0.12), 0, TAU); g.fillStyle = C[o.c[0]]; g.fill(); g.beginPath(); for (let a = 0; a < 11; a += 0.4) g.lineTo(x + k * r * 0.95 + Math.cos(a) * a * r * 0.056, y + (k % 2) * r * 0.25 + Math.sin(a) * a * r * 0.056); g.strokeStyle = C[o.c[1]]; g.lineWidth = 1.3; g.stroke(); } } else { [[-0.9, 0.1, 0.5], [-0.3, -0.25, 0.65], [0.4, -0.12, 0.6], [1, 0.15, 0.42]].forEach((q) => disc(g, x + q[0] * r, y + q[1] * r, q[2] * r, C[o.c[i % o.c.length]])); box(g, x - r * 1.05, y + r * 0.1, r * 2.2, r * 0.44, C[o.c[i % o.c.length]]); } } },
    rain(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = L + R() * 260, y = R() * v.H, l = o.r * (0.4 + R()); line(g, [[x, y], [x - l * o.k, y + l]], C[o.c[i % o.c.length]], 0.8 + R() * o.w, 'round'); } },
    lava(g, v, C, o, R) { const c = []; for (let i = 0; i < o.n; i++) c.push([L + R() * 260, R() * (v.H + 10) - 5]); const s = 1.6; for (let x = L; x < E; x += s) for (let y = 0; y < v.H; y += s) { let a = 1e9, b = 1e9; for (const q of c) { const d = Math.hypot(x - q[0], y - q[1]); if (d < a) { b = a; a = d; } else if (d < b) b = d; } const e = b - a; if (e < o.w) box(g, x, y, s + 0.2, s + 0.2, C[o.c[e < o.w * 0.4 ? 0 : 1]]); else if (o.fill && x < o.fill) box(g, x, y, s + 0.2, s + 0.2, C[o.c[2]]); } },
    vortex(g, v, C, o) { const x = v.top ? 118 : 95, y = v.H / 2, n = o.n; for (let i = 0; i < n; i++) { g.beginPath(); for (let k = 0; k <= 40; k++) { const r = 4 + k * k * 0.12, a = i / n * TAU + k * o.k; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } for (let k = 40; k >= 0; k--) { const r = 4 + k * k * 0.12, a = (i + 0.5) / n * TAU + k * o.k; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fillStyle = C[o.c[i % o.c.length]]; g.fill(); } },
    comet(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = 40 + R() * 160, y = 6 + R() * (v.H - 12), r = o.r * (0.5 + R() * 0.8), l = r * (8 + R() * 8); for (const [k, c] of [[1, o.c[0]], [0.62, o.c[1]]]) { g.beginPath(); g.moveTo(x - l * k, y - r * 0.3); g.lineTo(x, y - r * k); g.arc(x, y, r * k, -TAU / 4, TAU / 4); g.closePath(); g.fillStyle = C[c]; g.fill(); } disc(g, x + r * 0.15, y, r * 0.36, C.white); } },
    radar(g, v, C, o) { const x = v.top ? 118 : 95, y = v.H / 2; for (let r = 12; r < 240; r += 14) ring(g, x, y, r, C[o.c[0]], 1.1); line(g, [[L, y], [E, y]], C[o.c[0]], 1.1); line(g, [[x, -2], [x, v.H + 2]], C[o.c[0]], 1.1); g.beginPath(); g.moveTo(x, y); g.arc(x, y, 230, -0.75, -0.2); g.closePath(); g.fillStyle = alpha(C[o.c[1]], 0.7); g.fill(); g.beginPath(); g.moveTo(x, y); g.arc(x, y, 230, 2.4, 2.95); g.closePath(); g.fill(); [[40, 0.3], [62, 0.75], [150, 0.25], [176, 0.7], [20, 0.66]].forEach((q) => { disc(g, q[0], q[1] * v.H, 3.4, C[o.c[2]]); ring(g, q[0], q[1] * v.H, 6, C[o.c[2]], 1); }); },
    pulse(g, v, C, o) { const f = (y, k, c, w) => { const p = [[L, y]]; for (let x = -10; x < E; x += o.r) p.push([x, y], [x + o.r * 0.18, y - 5 * k], [x + o.r * 0.28, y + 3 * k], [x + o.r * 0.38, y - 24 * k], [x + o.r * 0.5, y + 17 * k], [x + o.r * 0.6, y], [x + o.r * 0.75, y - 6 * k], [x + o.r * 0.84, y]); line(g, p, c, w, 'round'); }; const y = v.top ? v.mid : 40, k = v.top ? 1.25 : 0.9; if (o.grid) { for (let x = L; x < E; x += 9) line(g, [[x, -2], [x, v.H + 2]], C.deep, 0.7); for (let a = 0; a < v.H; a += 9) line(g, [[L, a], [E, a]], C.deep, 0.7); } f(y, k, C[o.c[1]], o.w * 2.1); f(y, k, C[o.c[0]], o.w); },
    invaders(g, v, C, o, R) { const M = [['00100000100', '00010001000', '00111111100', '01101110110', '11111111111', '10111111101', '10100000101', '00011011000'], ['00011000', '00111100', '01111110', '11011011', '11111111', '00100100', '01011010', '10100101'], ['0000110000', '0111111110', '1111111111', '1110011001', '1111111111', '0001101100', '0011010110', '1100000011']], s = o.r, w = s * 11 + s * 4; for (let j = 0, y = v.top ? v.mid - s * 26 : s * 2; y < v.H; j++, y += s * 12) for (let i = 0, x = L + (j % 2) * w / 2; x < E; i++, x += w) M[(i + j) % 3].forEach((row, a) => [...row].forEach((q, b) => { if (q === '1') box(g, x + b * s, y + a * s, s + 0.1, s + 0.1, C[o.c[(i + j) % o.c.length]]); })); },
    tetro(g, v, C, o, R) { const s = o.r, B = [[[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 1], [1, 1], [1, 0], [2, 0]], [[0, 0], [0, 1], [1, 1], [2, 1]]]; for (let x = L; x < E; x += s * 4) for (let y = v.top ? v.mid - s * 6 : 0; y < v.H; y += s * 2) { const k = (150 - x) / 150; if (R() > (o.all ? 0.72 : k)) continue; const b = B[(R() * 6) | 0], c = C[o.c[(R() * o.c.length) | 0]]; b.forEach((q) => { box(g, x + q[0] * s, y + q[1] * s, s - 0.6, s - 0.6, c); box(g, x + q[0] * s + 1, y + q[1] * s + 1, s - 2.6, 1.3, alpha('#ffffff', 0.45)); }); } },
    compass(g, v, C, o) { const f = (x, y, r) => { ring(g, x, y, r, C[o.c[0]], 1.6); ring(g, x, y, r * 0.86, C[o.c[0]], 0.8); for (let i = 0; i < 8; i++) { const a = i * TAU / 8, l = i % 2 ? r * 0.6 : r * 1.12, b = a + 0.36, d = a - 0.36, m = r * 0.24; poly(g, [[x, y], [x + Math.cos(b) * m, y + Math.sin(b) * m], [x + Math.cos(a) * l, y + Math.sin(a) * l]], C[o.c[0]]); poly(g, [[x, y], [x + Math.cos(d) * m, y + Math.sin(d) * m], [x + Math.cos(a) * l, y + Math.sin(a) * l]], C[o.c[1]]); } }; if (v.top) { f(160, v.mid, 27); f(64, v.mid, 36); } else { f(95, 37, 22); } line(g, [[L, v.H * 0.1], [E, v.H * 0.9]], C[o.c[1]], 0.8); line(g, [[L, v.H * 0.9], [E, v.H * 0.1]], C[o.c[1]], 0.8); },
    rope(g, v, C, o) { const f = (y, w) => { line(g, [[L, y], [E, y]], C[o.c[1]], w + 2.4); line(g, [[L, y], [E, y]], C[o.c[0]], w); for (let x = L; x < E; x += w * 0.8) line(g, [[x, y + w / 2], [x + w * 0.7, y - w / 2]], C[o.c[1]], 1.3); }; if (v.top) (o.n === 3 ? [16, v.mid, HT - 16] : [v.mid - 15, v.mid + 15]).forEach((y) => f(y, o.w)); else { f(30, o.w); if (o.n === 3) f(52, o.w * 0.8); } },
    candy(g, v, C, o) { const n = o.n; for (let i = 0, x = L - v.H; x < E; i++, x += o.r) { const c = o.c[i % o.c.length]; if (c === 'base') continue; g.beginPath(); g.moveTo(x, v.H + 2); g.bezierCurveTo(x + v.H * 0.3, v.H * 0.6, x + v.H * 0.5 + o.bend, v.H * 0.4, x + v.H, -2); g.lineTo(x + v.H + o.r * o.k, -2); g.bezierCurveTo(x + v.H * 0.5 + o.bend + o.r * o.k, v.H * 0.4, x + v.H * 0.3 + o.r * o.k, v.H * 0.6, x + o.r * o.k, v.H + 2); g.closePath(); g.fillStyle = C[c]; g.fill(); } },
    print(g, v, C, o, R) { const f = (x, y, k, a) => { g.save(); g.translate(x, y); g.rotate(a); for (let i = 1; i < 12; i++) { g.beginPath(); g.ellipse(0, i * k * 0.25, i * k * 0.8, i * k * 1.1, 0, Math.PI * (0.95 - (i % 3) * 0.06), TAU + 0.15 * (i % 4)); g.strokeStyle = C[o.c[i % o.c.length]]; g.lineWidth = k * 0.42; g.lineCap = 'round'; g.stroke(); } g.restore(); }; if (o.one) { f(v.top ? 105 : 95, v.H * 0.52, v.top ? 6.5 : 4.6, v.top ? Math.PI / 2 : 0); } else for (let i = 0; i < 9; i++) f(R() * W, R() * v.H, 1.6 + R() * 1.3, R() * 6); },
    jigsaw(g, v, C, o, R) { const s = o.r; for (let i = 0, x = L; x < E; i++, x += s) for (let j = 0, y = v.top ? v.mid - s * 3 : 0; y < v.H; j++, y += s) { if (R() < o.k) box(g, x, y, s, s, C[o.c[(R() * o.c.length) | 0]]); } const T = rng(o.s || 3); for (let x = L; x < E; x += s) for (let y = v.top ? v.mid - s * 3 : 0; y < v.H; y += s) { const e = T() < 0.5 ? 1 : -1, n = T() < 0.5 ? 1 : -1; g.strokeStyle = C[o.line]; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 0.38, y); g.arc(x + s * 0.5, y - e * s * 0.13, s * 0.15, e > 0 ? 2.4 : -2.4, e > 0 ? 0.74 : -0.74, e < 0); g.lineTo(x + s, y); g.stroke(); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + s * 0.38); g.arc(x - n * s * 0.13, y + s * 0.5, s * 0.15, n > 0 ? -0.83 : Math.PI + 0.83, n > 0 ? 0.83 : Math.PI - 0.83, n > 0); g.lineTo(x, y + s); g.stroke(); } },
    speed(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const y = R() * v.H, x = 200 - R() * 90, l = 30 + R() * 130, h = 0.5 + R() * o.w; poly(g, [[x, y], [x, y + h], [x - l, y + h / 2]], C[o.c[i % o.c.length]]); } },
    ribbon(g, v, C, o) { o.b.forEach(([a, b, w, c, ph]) => { const f = (x) => v.H * (a + b * Math.sin(x * 0.026 + ph)); g.beginPath(); g.moveTo(L, f(L)); for (let x = L; x <= E; x += 4) g.lineTo(x, f(x)); for (let x = E; x >= L; x -= 4) g.lineTo(x, f(x) + w * (0.35 + 0.65 * Math.abs(Math.sin(x * 0.013 + ph)))); g.closePath(); g.fillStyle = C[c]; g.fill(); }); },
    eyes(g, v, C, o, R) { const Y = (x, y, r, a) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(-r * 1.35, 0); g.quadraticCurveTo(0, -r * 1.35, r * 1.35, 0); g.quadraticCurveTo(0, r * 1.35, -r * 1.35, 0); g.fillStyle = C[o.c[0]]; g.fill(); g.strokeStyle = C.black; g.lineWidth = r * 0.14; g.stroke(); disc(g, 0, 0, r * 0.55, C[o.c[1]]); if (o.slit) { g.beginPath(); g.ellipse(0, 0, r * 0.15, r * 0.52, 0, 0, TAU); g.fillStyle = C.black; g.fill(); } else disc(g, 0, 0, r * 0.28, C.black); disc(g, r * 0.18, -r * 0.2, r * 0.11, '#fff'); g.restore(); }; if (o.pair) { if (v.top) { Y(158, v.mid - 25, 17, 0.45); Y(158, v.mid + 25, 17, -0.45); Y(60, v.mid, 24, Math.PI / 2); } else Y(95, 38, 20, 0); } else for (let i = 0; i < o.n; i++) Y(6 + i * (190 / o.n), v.H * (0.18 + (i * 0.618 % 1) * 0.68), 5 + R() * 6, R() * 3); },
    face(g, v, C, o) { if (!v.top) { box(g, L, 50, W + 60, 20, C[o.c[0]]); [0, 1, 2].forEach((k) => (o.cat ? line(g, [[160, 32 + k * 5], [125, 26 + k * 8]], C[o.c[0]], 1.8, 'round') : poly(g, [[60 + k * 24, 50], [84 + k * 24, 50], [72 + k * 24, 34]], C[o.c[0]]))); return; } const m = v.mid; [-1, 1].forEach((k) => { if (o.cat) { poly(g, [[132, m + k * 12], [132, m + k * 44], [116, m + k * 40]], C[o.c[0]]); g.beginPath(); g.ellipse(158, m + k * 23, 9, 12, 0, 0, TAU); g.fillStyle = C[o.c[1]]; g.fill(); g.beginPath(); g.ellipse(158, m + k * 23, 8, 3, 0, 0, TAU); g.fillStyle = C.black; g.fill(); [0, 1, 2].forEach((q) => line(g, [[178 + q * 3, m + k * 14], [172 + q * 8, m + k * 46]], C[o.c[0]], 1.6, 'round')); } else { poly(g, [[146, m + k * 8], [150, m + k * 42], [166, m + k * 30]], C[o.c[1]]); disc(g, 156, m + k * 27, 4, C.black); poly(g, [[118, m + k * 14], [136, m + k * 20], [112, m + k * 34]], C[o.c[0]]); } }); if (o.cat) { poly(g, [[176, m - 6], [176, m + 6], [184, m]], C.black); box(g, 40, m - 20, 60, 5, C[o.c[0]]); box(g, 36, m - 3, 68, 6, C[o.c[0]]); box(g, 40, m + 15, 60, 5, C[o.c[0]]); } else { g.beginPath(); g.ellipse(190, m, 14, 42, 0, 0, TAU); g.fillStyle = C.black; g.fill(); for (let k = -3; k <= 3; k++) { poly(g, [[177 + Math.abs(k) * 1.5, m + k * 10 - 4.4], [177 + Math.abs(k) * 1.5, m + k * 10 + 4.4], [188, m + k * 10]], C.white); } for (let k = 0; k < 6; k++) poly(g, [[96 - k * 18, m - 9], [96 - k * 18, m + 9], [80 - k * 18, m]], C[o.c[0]]); } },
    koi(g, v, C, o, R) { const F = (x, y, s, a, c) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.beginPath(); g.moveTo(16, 0); g.bezierCurveTo(10, -9, -8, -7, -14, 0); g.bezierCurveTo(-8, 7, 10, 9, 16, 0); g.fillStyle = C[o.c[0]]; g.fill(); g.beginPath(); g.moveTo(-12, 0); g.quadraticCurveTo(-20, -4, -25, -10); g.quadraticCurveTo(-21, 0, -25, 10); g.quadraticCurveTo(-20, 4, -12, 0); g.fill(); [-1, 1].forEach((k) => { g.beginPath(); g.moveTo(5, k * 5); g.quadraticCurveTo(1, k * 13, -5, k * 13); g.quadraticCurveTo(-1, k * 8, -1, k * 5); g.fill(); }); g.beginPath(); g.ellipse(3, -1.5, 5, 3.4, 0.4, 0, TAU); g.ellipse(-6, 1.4, 3.6, 2.4, 0, 0, TAU); g.fillStyle = C[c]; g.fill(); [-1, 1].forEach((k) => disc(g, 11.5, k * 2.6, 0.9, C.black)); g.restore(); }; for (let i = 0; i < 5; i++) for (let r = 5; r < 26; r += 7) ring(g, (i * 47 + 12) % 210, v.H * ((i * 0.37 + 0.2) % 1), r, C.deep, 1); for (let i = 0; i < o.n; i++) F(18 + i * (190 / o.n), v.H * (i % 2 ? 0.3 : 0.7), o.r * (0.85 + R() * 0.4), (R() - 0.5) * 2 + (i % 3 ? 0 : Math.PI), o.c[1 + (i % 2)]); },
    leaves(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = R() * W, y = R() * v.H, a = R() * TAU, l = o.r * (0.7 + R() * 0.7), c = C[o.c[i % o.c.length]]; g.save(); g.translate(x, y); g.rotate(a); if (o.palm) { for (let k = 0; k < 9; k++) { const q = l * k / 9; [-1, 1].forEach((d) => { g.beginPath(); g.moveTo(q, 0); g.quadraticCurveTo(q + l * 0.25, d * l * 0.18, q + l * 0.32, d * l * (0.42 - Math.abs(k - 4) * 0.05)); g.quadraticCurveTo(q + l * 0.12, d * l * 0.16, q - 1, 0); g.fillStyle = c; g.fill(); }); } line(g, [[0, 0], [l * 1.1, 0]], c, 1.4); } else { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -l * 0.42, l, 0); g.quadraticCurveTo(l * 0.5, l * 0.42, 0, 0); g.fillStyle = c; g.fill(); line(g, [[0, 0], [l * 0.9, 0]], C.base, 1.1); for (let k = 1; k < 5; k++) [-1, 1].forEach((d) => line(g, [[l * k / 6, 0], [l * k / 6 + l * 0.14, d * l * 0.13]], C.base, 0.8)); } g.restore(); } },
    confetti(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { g.save(); g.translate(R() * W, R() * v.H); g.rotate(R() * 6); const c = C[o.c[i % o.c.length]], s = o.r * (0.6 + R() * 0.7); if (i % 3 === 0) disc(g, 0, 0, s * 0.45, c); else if (i % 3 === 1) box(g, -s, -s * 0.28, s * 2, s * 0.56, c); else { g.beginPath(); for (let k = 0; k <= 10; k++) g.lineTo(k * s * 0.35, Math.sin(k * 1.2) * s * 0.4); g.strokeStyle = c; g.lineWidth = s * 0.3; g.stroke(); } g.restore(); } },
    peacock(g, v, C, o) { const s = o.r; for (let i = 0, x = L; x < E + s; i++, x += s * 1.15) for (let y = (i % 2) * s * 0.75 + (v.top ? v.mid - s * 4.5 : 0); y < v.H + s; y += s * 1.5) { g.save(); g.translate(x, y); g.beginPath(); g.ellipse(-s * 0.2, 0, s * 0.85, s * 0.66, 0, 0, TAU); g.fillStyle = C[o.c[0]]; g.fill(); g.beginPath(); g.ellipse(0, 0, s * 0.55, s * 0.46, 0, 0, TAU); g.fillStyle = C[o.c[1]]; g.fill(); g.beginPath(); g.ellipse(s * 0.1, 0, s * 0.35, s * 0.3, 0, 0, TAU); g.fillStyle = C[o.c[2]]; g.fill(); disc(g, s * 0.18, 0, s * 0.14, C[o.c[1]]); g.restore(); } },
    armour(g, v, C, o) { const f = (p, c) => { poly(g, p, c); line(g, p.concat([p[0]]), C[o.c[2]], 1.4); }; if (v.top) { const m = v.mid; f([[206, m - 14], [134, m - 26], [122, m], [134, m + 26], [206, m + 14]], C[o.c[0]]); [-1, 1].forEach((k) => { f([[200, m + k * 20], [138, m + k * 32], [134, m + k * 54], [200, m + k * 54]], C[o.c[1]]); f([[88, m + k * 4], [30, m + k * 8], [18, m + k * 30], [84, m + k * 34]], C[o.c[k > 0 ? 0 : 0]]); f([[10, m + k * 5], [-28, m + k * 8], [-28, m + k * 44], [6, m + k * 36]], C[o.c[1]]); }); } else { f([[150, 24], [112, 22], [100, 58], [142, 62]], C[o.c[0]]); f([[94, 22], [58, 22], [50, 60], [84, 60]], C[o.c[1]]); f([[200, 28], [164, 26], [172, 44], [200, 48]], C[o.c[1]]); f([[40, 18], [0, 20], [4, 36], [38, 34]], C[o.c[0]]); } },
    flagband(g, v, C, o) { const c = o.c; if (v.top) { c.forEach((q, i) => box(g, o.x + i * o.w, -2, o.w + 0.2, HT + 4, C[q])); if (o.x2 != null) c.forEach((q, i) => box(g, o.x2 + i * o.w, -2, o.w + 0.2, HT + 4, C[q])); } else { c.forEach((q, i) => poly(g, [[o.x + i * o.w + 12, -2], [o.x + (i + 1) * o.w + 12, -2], [o.x + (i + 1) * o.w - 12, HS + 2], [o.x + i * o.w - 12, HS + 2]], C[q])); } if (o.star) star(g, v.top ? 160 : 100, v.top ? v.mid : 38, v.top ? 20 : 15, C[o.star], 5, 0.42, v.top ? 0 : -Math.PI / 2); },
  };
  /* ---- the 100: [name, pattern, options, finish] (finish: g gloss, m matte, c chrome-like, p pearl) ---- */
  const S = (s) => s.split(' ');
  const LIST = [
    ['Double Lane', 'stripes', { n: 2, w: 11, gap: 5, c: S('white') }], ['Off Centre', 'stripes', { n: 3, w: 7, gap: 2.5, off: 21, c: S('black acc white') }, 'm'],
    ['Hot Start', 'flames', { n: 3, len: 85, s: 3, c: S('black acc white') }], ['Cold Burn', 'flames', { n: 4, len: 55, s: 11, c: S('pale light white') }, 'p'],
    ['Push Up', 'chevrons', { n: 5, step: 36, w: 14, k: 0.8, c: S('white dark') }], ['Fast Lane', 'chevrons', { n: 9, step: 21, w: 12, k: 0.55, grow: 1, c: S('acc') }, 'm'],
    ['Undergrowth', 'camo', { n: 13, r: 15, c: S('deep dark light') }, 'm'], ['Big Cover', 'camo', { n: 4, r: 24, c: S('black white') }, 'm'],
    ['Low Res', 'digital', { r: 5, f: 0.06, s: 1, c: S('black deep light') }, 'm'], ['Snowfield', 'digital', { r: 8, f: 0.045, s: 4, c: S('white pale dark') }, 'm'],
    ['Hive', 'hex', { r: 8, c: S('dark black deep') }], ['Honey Trail', 'hex', { r: 11, line: 1, rear: 1, c: S('acc white') }],
    ['Overcharge', 'bolt', { big: 1, c: S('white black') }], ['Storm Front', 'bolt', { c: S('acc black') }],
    ['Mainboard', 'circuit', { n: 34, w: 1.5, c: S('pale') }], ['Neon Wire', 'circuit', { n: 20, w: 2.6, open: 1, c: S('acc black') }, 'c'],
    ['Print Shop', 'halftone', { s: 9, c: 'white' }], ['Dark Matter', 'halftone', { s: 6.5, rear: 1, c: 'black' }],
    ['Tigershift', 'tiger', { n: 9, w: 7, bend: 9, s: 5, c: 'black' }], ['Zebra Run', 'tiger', { n: 16, w: 4.2, bend: 3, s: 21, c: 'white' }],
    ['High Tide', 'waves', { c: S('deep dark white') }], ['Old Sea', 'waves', { fish: 1, r: 15, c: S('white light') }, 'p'],
    ['Paintball', 'splat', { n: 11, r: 11, c: S('acc white black') }], ['Ink Test', 'splat', { n: 5, r: 23, c: S('black') }, 'm'],
    ['Facet', 'lowpoly', { r: 21, k: 0.12, c: S('white') }, 'c'], ['Splinter Field', 'lowpoly', { r: 13, k: 0.3, c: S('black acc') }],
    ['Chequered', 'checker', { r: 8, c: 'white' }], ['Final Lap', 'checker', { r: 9, band: 1, c: 'black' }],
    ['Race Number', 'number', { disc: 1, c: 'white' }], ['Big Digits', 'number', { c: 'black' }, 'm'],
    ['Captain Star', 'stars', { one: 1, c: S('white black') }], ['Star Shower', 'stars', { c: S('acc white') }],
    ['Deep Space', 'galaxy', { c: S('acc light') }], ['Ringed Planet', 'galaxy', { half: 1, planet: 1, c: S('light acc') }],
    ['Fresh Paint', 'drip', { d: 0.62, c: 'white' }], ['Meltdown', 'drip', { d: 0.8, inner: 1, c: 'black' }],
    ['Cut Through', 'blocks', { k: 0.55, b: [[18, 26, 'black'], [48, 9, 'white'], [120, 16, 'black']] }], ['Arrowhead', 'blocks', { k: 0.9, vee: 1, b: [[-30, 34, 'acc'], [12, 12, 'white'], [95, 22, 'dark']] }],
    ['Dragonhide', 'scales', { r: 9, c: 'black' }], ['Mermaid', 'scales', { r: 13, rear: 1, c: 'white' }, 'p'],
    ['Great White', 'shark', { c: 'white', mouth: '#a3151f' }], ['Night Hunter', 'shark', { c: 'black', mouth: '#0b0e15' }, 'm'],
    ['Bonehead', 'skull', { c: 'white', eye: 'black' }], ['Little Pirates', 'skull', { many: 1, c: 'black', eye: 'light' }, 'm'],
    ['Featherweight', 'wings', { n: 6, c: S('white pale') }], ['Black Falcon', 'wings', { n: 9, c: S('black acc') }],
    ['Hooked', 'tribal', { c: S('black') }], ['Warpaint', 'tribal', { c: S('white acc') }, 'm'],
    ['Lost Signal', 'glitch', { n: 40, c: S('black acc') }], ['Packet Loss', 'glitch', { n: 90, c: S('dark pale') }],
    ['Falling Apart', 'pixels', { r: 6, c: S('black dark') }], ['Loading', 'pixels', { r: 9, front: 1, c: S('white pale') }],
    ['Bullseye', 'rings', { target: 1, max: 46, w: 7, c: S('white black') }], ['Ripple', 'rings', { max: 60, w: 3.4, c: S('light dark') }, 'c'],
    ['Sunrise', 'rays', { n: 16, c: 'light', sun: 'white' }], ['Spotlight', 'rays', { n: 26, rear: 1, c: 'dark' }],
    ['Night Drive', 'retro', { c: S('acc white') }], ['Arcade 86', 'retro', { c: S('black acc') }, 'p'],
    ['Spinneret', 'web', { n: 14, max: 210, c: 'white' }], ['Caught', 'web', { n: 10, max: 150, rear: 1, c: 'black' }, 'm'],
    ['Highland', 'plaid', { r: 24, c: S('dark white') }, 'm'], ['Picnic', 'plaid', { r: 15, c: S('white black') }, 'm'],
    ['Summit', 'topo', { n: 7, c: S('white') }], ['Lowlands', 'topo', { n: 5, fill: 1, c: S('black deep') }, 'm'],
    ['One Stroke', 'brush', { c: S('white') }, 'm'], ['Two Coats', 'brush', { c: S('black acc') }, 'm'],
    ['Half and Half', 'split', { side: 1, c: S('white black') }], ['Tail Dip', 'split', { c: S('black white') }],
    ['Ice Pick', 'shards', { n: 20, front: 1, c: S('pale light white') }, 'c'], ['Broken Glass', 'shards', { n: 26, c: S('black dark') }, 'c'],
    ['Cherry Blossom', 'petals', { n: 24, r: 8, p: 5, branch: 1, mid: 'acc', c: S('white pale') }, 'p'], ['Daisy Chain', 'petals', { n: 13, r: 13, p: 10, thin: 1, mid: 'acc', c: S('white') }],
    ['This Way', 'arrows', { r: 17, c: S('white dark') }], ['Fast Forward', 'arrows', { r: 10, solid: 1, c: S('black acc') }, 'm'],
    ['Hazard', 'hazard', { r: 9, c: S('black acc') }], ['Roadworks', 'hazard', { r: 12, mid: 1, c: S('white black') }, 'm'],
    ['Heartbeat', 'icons', { i: 'heart', r: 7, c: S('white') }], ['Royal', 'icons', { i: 'crown', r: 8.5, c: S('acc white') }, 'p'],
    ['Good Boy', 'icons', { i: 'paw', r: 8, c: S('black') }], ['First Snow', 'icons', { i: 'snow', r: 7.5, c: S('white pale') }],
    ['Clawed', 'claws', { c: 'black', edge: 'white' }], ['Double Swipe', 'claws', { two: 1, c: 'white' }],
    ['Bass Drop', 'equal', { r: 7, led: 1, s: 2, c: S('white acc') }], ['Waveform', 'equal', { r: 4, s: 7, c: S('black dark') }],
    ['Brickyard', 'bricks', { r: 9, k: 0.16, c: S('white'), gap: 'dark' }, 'm'], ['Toy Wall', 'bricks', { r: 14, k: 0.45, c: S('acc white black') }],
    ['Double Helix', 'helix', { a: 26, f: 1, w: 4, rungs: 1, c: S('white acc pale') }], ['Braided', 'helix', { a: 34, f: 0.72, w: 8, c: S('black white dark') }],
    ['Carbon Hood', 'carbon', { c: 'acc' }], ['Carbon Roof', 'carbon', { roof: 1, c: 'white' }],
    ['Solar System', 'orbit', { n: 5, c: S('acc white') }, 'p'],
    ['Ridge Line', 'peaks', { r: 34, s: 4, c: S('light dark black') }], ['Sawtooth', 'peaks', { r: 13, s: 9, c: S('white black') }, 'm'],
    ['Downtown', 'city', { s: 6, c: S('black acc') }],
    ['Soda', 'bubbles', { n: 60, r: 13, line: 1, c: S('white pale') }], ['Lava Lamp', 'bubbles', { n: 26, r: 23, c: S('acc light') }, 'p'],
    ['Milk Run', 'cow', { n: 8, r: 19, c: 'white' }, 'm'], ['Dalmatian', 'cow', { n: 26, r: 7, c: 'black' }],
    ['Leopard', 'leopard', { r: 10, c: S('black light') }], ['Diamondback', 'leopard', { r: 13, snake: 1, c: S('dark acc') }],
    // ---- the second hundred
    ['City Limits', 'tag', { t: '@', c: S('white black') }], ['Home Crowd', 'tag', { t: '@', rep: 1, r: 19, c: S('light deep') }, 'm'], ['On Tour', 'tag', { t: '@', c: S('black acc') }], ['City Print', 'tag', { t: '@', rep: 1, r: 11, c: S('white') }, 'm'],
    ['Tricolour', 'flagband', { x: 40, w: 13, c: S('black white acc') }], ['Host Flag', 'flagband', { x: -30, w: 24, c: S('acc white'), star: 'acc' }], ['Two Bands', 'flagband', { x: 20, x2: 140, w: 8, c: S('white acc white') }, 'm'], ['Delegation', 'flagband', { x: 58, w: 10, c: S('dark acc dark white'), star: 'white' }, 'p'],
    ['Clockwork', 'gears', { n: 9, r: 19, c: S('dark light') }, 'c'], ['Loose Screws', 'gears', { n: 16, r: 12, c: S('black acc') }, 'm'],
    ['Riveted', 'plates', { r: 26, k: 0.1, c: S('light pale') }, 'c'], ['Tank Crew', 'plates', { r: 17, k: 0.3, c: S('black light') }, 'm'],
    ['Patchwork', 'stitch', { n: 13, c: S('deep white acc') }, 'm'], ['Hand Me Down', 'stitch', { n: 8, c: S('white black light') }, 'm'],
    ['Comic Hit', 'pow', { t: 'POW', c: S('white acc deep') }], ['Game Over', 'pow', { t: 'GG', c: S('acc white light') }],
    ['Good Game', 'tag', { t: 'GG', rep: 1, r: 24, c: S('dark light') }], ['What A Save', 'tag', { t: 'WHAT A SAVE!', c: S('white black') }], ['No Boost', 'tag', { t: 'NO BOOST', rep: 1, r: 13, c: S('black') }, 'm'], ['Full Send', 'tag', { t: 'SEND IT', c: S('acc black') }],
    ['Binary', 'code', { r: 9, t: '01', c: S('pale white') }], ['Source Code', 'code', { r: 13, t: '{}<>;=/*#', c: S('black acc') }, 'm'],
    ['Labyrinth', 'maze', { r: 12, w: 2.4, c: 'white' }], ['Way Out', 'maze', { r: 9, w: 2.2, square: 1, c: 'black' }, 'm'],
    ['Knotwork', 'truchet', { r: 21, w: 8, c: S('dark light') }], ['Loose Loops', 'truchet', { r: 32, w: 11, c: S('white acc') }, 'p'],
    ['Parquet', 'herring', { r: 7.5, c: S('deep light') }, 'm'], ['Tweed', 'hound', { r: 13, c: 'black' }, 'm'], ['Big Tooth', 'hound', { r: 25, c: 'white' }],
    ['Golf Club', 'argyle', { r: 17, c: S('deep base white') }, 'm'], ['Jester', 'argyle', { r: 26, c: S('black base acc') }],
    ['Riad', 'quatre', { r: 15, c: S('white base') }], ['Stained Glass', 'quatre', { r: 21, c: S('black base') }, 'c'],
    ['Marathon', 'meander', { r: 3.6, two: 1, c: S('white white') }], ['Column', 'meander', { r: 5.6, c: S('black acc') }, 'm'],
    ['Sun Temple', 'aztec', { r: 8.5, c: S('black light acc') }, 'm'], ['Blanket', 'aztec', { r: 12, c: S('white dark') }, 'm'],
    ['Mandala', 'mandala', { n: 14, c: S('white deep') }, 'p'], ['Night Bloom', 'mandala', { n: 9, c: S('black acc dark') }],
    ['Bamboo Grove', 'bamboo', { n: 12, c: S('light deep dark') }], ['Panda Lunch', 'bamboo', { n: 7, c: S('white black dark') }, 'm'],
    ['Clear Sky', 'clouds', { n: 13, r: 13, c: S('white pale') }], ['Thunderhead', 'clouds', { n: 11, r: 15, swirl: 1, c: S('white dark') }],
    ['Downpour', 'rain', { n: 190, r: 15, k: 0.4, w: 1.1, c: S('pale dark') }], ['Star Rain', 'rain', { n: 60, r: 34, k: 1.6, w: 2.4, c: S('white acc') }],
    ['Molten', 'lava', { n: 46, w: 2.6, fill: 105, c: S('acc light black') }], ['Dry Lake', 'lava', { n: 70, w: 2, c: S('dark deep') }, 'm'], ['Giraffe', 'lava', { n: 60, w: 4.4, c: S('white pale') }, 'm'],
    ['Whirlpool', 'vortex', { n: 7, k: 0.075, c: S('light deep') }], ['Hypnotic', 'vortex', { n: 11, k: 0.12, c: S('black') }],
    ['Meteor Shower', 'comet', { n: 15, r: 5, c: S('light white') }], ['Fireball', 'comet', { n: 6, r: 11, c: S('black acc') }],
    ['Radar Lock', 'radar', { c: S('light pale white') }], ['Submarine', 'radar', { c: S('dark black acc') }, 'm'],
    ['Flatline', 'pulse', { r: 64, w: 3, c: S('white black') }], ['Monitor', 'pulse', { r: 42, w: 2, grid: 1, c: S('acc dark') }],
    ['High Score', 'invaders', { r: 2.2, c: S('white') }], ['Boss Level', 'invaders', { r: 4, c: S('black acc') }, 'm'],
    ['Stacked', 'tetro', { r: 9, c: S('acc white dark') }], ['Falling Blocks', 'tetro', { r: 13, all: 1, c: S('light black') }, 'm'],
    ['Explorer', 'compass', { c: S('white dark') }], ['Old Map', 'compass', { c: S('black light') }, 'm'],
    ['Moored', 'rope', { n: 3, w: 6, c: S('white black') }], ['Tug Of War', 'rope', { n: 2, w: 12, c: S('acc dark') }, 'm'],
    ['Candy Cane', 'candy', { r: 13, k: 1, bend: 14, c: S('white base') }], ['Barber Shop', 'candy', { r: 15, k: 1, bend: -8, c: S('black base white base') }],
    ['Fingerprint', 'print', { one: 1, c: S('white') }], ['Evidence', 'print', { c: S('black dark') }, 'm'],
    ['Missing Piece', 'jigsaw', { r: 23, k: 0.16, line: 'white', c: S('white') }], ['Puzzled', 'jigsaw', { r: 29, k: 0.5, line: 'black', c: S('light deep acc') }, 'm'],
    ['Warp Speed', 'speed', { n: 95, w: 2, c: S('white pale') }], ['Tunnel Vision', 'speed', { n: 48, w: 5, c: S('black acc') }],
    ['Silk Ribbon', 'ribbon', { b: [[0.3, 0.2, 24, 'white', 0], [0.55, 0.16, 15, 'light', 1.6]] }, 'p'], ['Slipstream', 'ribbon', { b: [[0.12, 0.12, 18, 'black', 0.6], [0.42, 0.2, 9, 'acc', 0.9], [0.62, 0.14, 26, 'black', 2.2]] }],
    ['Watching You', 'eyes', { pair: 1, slit: 1, c: S('white acc') }], ['Thousand Eyes', 'eyes', { n: 19, c: S('white dark') }, 'm'],
    ['Alley Cat', 'face', { cat: 1, c: S('black white') }], ['Gremlin', 'face', { c: S('black acc') }, 'm'],
    ['Koi Pond', 'koi', { n: 6, r: 1.25, c: S('white acc black') }, 'p'], ['Goldfish', 'koi', { n: 11, r: 0.75, c: S('acc white white') }],
    ['Jungle', 'leaves', { n: 14, r: 36, palm: 1, c: S('dark deep light') }, 'm'], ['Autumn', 'leaves', { n: 26, r: 20, c: S('white acc dark') }],
    ['Trophy Lift', 'confetti', { n: 110, r: 4.5, c: S('white acc light') }], ['Piñata', 'confetti', { n: 46, r: 8.5, c: S('black white acc') }, 'm'],
    ['Peacock', 'peacock', { r: 16, c: S('deep base black') }, 'p'], ['Showbird', 'peacock', { r: 27, c: S('base white dark') }],
    ['Plated', 'armour', { c: S('light deep dark') }, 'c'], ['Exosuit', 'armour', { c: S('black dark acc') }, 'm'],
    ['House Rules', 'icons', { is: S('heart spade diamond club'), r: 8, c: S('white black') }], ['Playlist', 'icons', { i: 'note', r: 8.5, c: S('black') }], ['Lift Off', 'icons', { i: 'rocket', r: 10, c: S('white acc') }], ['Paper Planes', 'icons', { i: 'plane', r: 9, c: S('white pale') }],
    ['Butterfly House', 'icons', { i: 'butterfly', r: 9, c: S('black acc') }, 'p'], ['Belfry', 'icons', { i: 'bat', r: 10, c: S('black') }, 'm'], ['Haunted', 'icons', { i: 'ghost', r: 8.5, c: S('white') }],
    ['Jackpot', 'icons', { i: 'gem', r: 8.5, c: S('acc white') }, 'c'], ['Shore Leave', 'icons', { i: 'anchor', r: 9, c: S('white dark') }, 'm'], ['Leaky Tap', 'icons', { i: 'drop', r: 7, c: S('dark light') }, 'p'], ['Match Ball', 'icons', { i: 'ball', r: 10, c: S('white black') }], ['Host Skyline', 'city', { s: 15, c: S('dark acc') }],
  ];
  /* ---- decals with colours of their own: the same on either side and at every event. [name, layers, finish, [body colours front to back... from the tail], accent] ---- */
  const FIXED = [
    ['Andromeda', [['nebula', { n: 26, stars: 130, c: S('#7c3aed #db2777 #2563eb #22d3ee') }], ['planets', { c: S('#f59e0b #22d3ee #e879f9') }]], 'p', S('#0b0722 #1a0b3d #0a1230'), '#f0abfc'],
    ['Supernova', [['nebula', { n: 24, stars: 90, a: 0.75, c: S('#f97316 #facc15 #ef4444 #7c2d12') }], ['speed', { n: 70, w: 1.8, c: S('#fff3c4 #fb923c') }]], 'p', S('#12060a #3b0d0d #7a1f0a'), '#fde047'],
    ['Northern Lights', [['nebula', { n: 5, stars: 120, a: 0.3, c: S('#1e3a8a') }], ['aurora', { s: 4, c: S('#34d399 #22d3ee #a78bfa') }], ['ranges', { s: 3, h: 14, sky: 1, c: S('#0b1f33 #050d18') }]], 'p', S('#050a1c #0a1f3a #0b2b45'), '#6ee7b7'],
    ['Polar Night', [['aurora', { s: 9, c: S('#38bdf8 #818cf8 #e879f9 #38bdf8') }], ['ranges', { s: 8, h: 26, sky: 1, snow: 1, c: S('#5b7fae #2d4a75 #16294a') }]], 'm', S('#0a1030 #131c4d #1b2a66'), '#e0f2fe'],
    ['Outrun', [['retro', { c: S('#f0abfc #22d3ee') }], ['sunset', { c: S('#fde047 #ec4899 #1a0633') }]], 'c', S('#1a0633 #4c0f6b #c2267f'), '#22d3ee'],
    ['Palm Beach', [['sunset', { palm: 1, c: S('#fff1a8 #ff6b3d #1c1033') }]], 'g', S('#5b21b6 #e0457b #ff9a4d'), '#ffe08a'],
    ['Lagoon', [['waterlight', { c: S('#e0fbff #a5f3fc') }], ['koi', { n: 6, r: 1.15, c: S('#ffffff #f97316 #1f2937') }]], 'p', S('#0e7490 #0891b2 #22d3ee'), '#fb923c'],
    ['Swimming Pool', [['checker', { r: 7, c: '#38c8ea' }], ['waterlight', { c: S('#ffffff #d5fbff') }]], 'g', S('#22b8dc #4cd4ee #8beaf7'), '#ff5a5f'],
    ['Magma', [['lava', { n: 60, w: 5, c: S('#7f1d1d #dc2626') }], ['lava', { n: 60, w: 2, c: S('#ff7a18 #ffd21f') }]], 'm', S('#120a0a #1c0f0d #2a120c'), '#ff7a18'],
    ['Dragon Fire', [['dragon', { r: 12, line: '#2a0505', c: S('#3b0a0a #b91c1c #f97316 #fde047') }]], 'c', S('#3b0a0a #b91c1c #f97316'), '#fde047'],
    ['Sea Serpent', [['dragon', { r: 10, line: '#04202b', c: S('#1e1b4b #0e7490 #2dd4bf #d9f99d') }]], 'c', S('#1e1b4b #0e7490 #2dd4bf'), '#fef08a'],
    ['Rainbow Trout', [['dragon', { r: 7, line: '#475569', c: S('#94a3b8 #f9a8d4 #fde68a #86efac #93c5fd') }]], 'c', S('#94a3b8 #f9a8d4 #93c5fd'), '#ffffff'],
    ['Oil Slick', [['marble', { w: 5.5, c: S('#1e1b4b #7e22ce #db2777 #f59e0b #10b981 #0ea5e9') }]], 'c', S('#111827 #1e1b4b #111827'), '#a78bfa'],
    ['Lollipop', [['marble', { w: 9, f: 1.4, line: '#ffffff', c: S('#ff4d8d #ffd23f #3bceac #4d96ff #ff8c42') }]], 'g', S('#ff4d8d #ffd23f #3bceac'), '#ffffff'],
    ['Agate', [['marble', { w: 6, line: '#e8c98f', c: S('#0f766e #115e59 #134e4a #2dd4bf #ccfbf1 #0d9488') }]], 'c', S('#0f766e #115e59 #134e4a'), '#e8c98f'],
    ['Carrara Gold', [['lava', { n: 24, w: 3.4, c: S('#cbd5e1 #dbe3ec') }], ['lava', { n: 20, w: 1.4, c: S('#c9962e #e9c46a') }]], 'c', S('#f1f3f6 #fbfbfc #e9edf2'), '#d4a531'],
    ['Black Marble', [['lava', { n: 26, w: 3, c: S('#2b2f3a #3a3f4d') }], ['lava', { n: 22, w: 1.3, c: S('#d4a531 #f5d98b') }]], 'c', S('#0b0c10 #15171e #0b0c10'), '#d4a531'],
    ['Crystal Cave', [['gems', { r: 17, c: S('#312e81 #7c3aed #c084fc #67e8f9') }]], 'c', S('#312e81 #7c3aed #67e8f9'), '#e9d5ff'],
    ['Ember Glass', [['gems', { r: 19, line: '#1a0b08', c: S('#7f1d1d #dc2626 #f97316 #fbbf24') }]], 'c', S('#7f1d1d #dc2626 #fbbf24'), '#fde68a'],
    ['Cathedral', [['gems', { r: 23, mix: 1.6, line: '#0c0f16', lw: 2.2, c: S('#dc2626 #f59e0b #16a34a #2563eb #7c3aed') }]], 'p', S('#1e293b #0f172a #1e293b'), '#facc15'],
    ['Kaleidoscope', [['gems', { r: 12, mix: 1.1, c: S('#06b6d4 #ec4899 #facc15 #22c55e #8b5cf6') }]], 'g', S('#06b6d4 #ec4899 #facc15'), '#ffffff'],
    ['Hologram', [['holo', { c: S('#a5f3fc #c4b5fd #fbcfe8 #fef9c3 #bbf7d0') }], ['hex', { r: 9, line: 1, c: S('#ffffff #ffffff #ffffff') }]], 'c', S('#c4b5fd #fbcfe8 #a5f3fc'), '#ffffff'],
    ['Dark Prism', [['holo', { c: S('#0f172a #4c1d95 #0e7490 #9d174d #1e3a8a') }], ['shards', { n: 16, front: 1, c: S('#22d3ee #f472b6 #a78bfa') }]], 'c', S('#0f172a #4c1d95 #0e7490'), '#67e8f9'],
    ['Pixel Sunrise', [['mosaic', { r: 6, c: S('#312e81 #be185d #fb7185 #fdba74 #fef3c7') }]], 'm', S('#312e81 #be185d #fdba74'), '#fef3c7'],
    ['Block Forest', [['mosaic', { r: 9, mix: 0.9, hard: 1, c: S('#14532d #166534 #22c55e #4d7c0f #713f12') }], ['tetro', { r: 9, c: S('#86efac #a16207 #fde047') }]], 'm', S('#14532d #166534 #22c55e'), '#fde047'],
    ['Confetti Cannon', [['mosaic', { r: 5, gap: 1.2, skip: 0.55, mix: 2, hard: 1, c: S('#ef4444 #f59e0b #22c55e #3b82f6 #a855f7') }]], 'g', S('#ffffff #f8fafc #ffffff'), '#ef4444'],
    ['Neon District', [['city', { s: 7, c: S('#1e1b4b #f472b6') }], ['neon', { n: 15, c: S('#f472b6 #22d3ee #a3e635') }]], 'p', S('#0b0a1f #160f33 #0b0a1f'), '#22d3ee'],
    ['Tesla Coil', [['nebula', { n: 10, a: 0.5, c: S('#1d4ed8 #6d28d9') }], ['neon', { n: 13, bolt: 1, c: S('#60a5fa #a78bfa #67e8f9') }]], 'p', S('#080b1e #101a45 #0b1030'), '#93c5fd'],
    ['Laser Tag', [['neon', { n: 26, tri: 1, c: S('#ef4444 #22c55e #facc15') }]], 'm', S('#0a0a0f #12121c #0a0a0f'), '#22c55e'],
    ['Seventies', [['swoosh', { w: 7, up: 1, c: S('#7c2d12 #c2410c #f59e0b #fde68a') }]], 'g', S('#f5ecd7 #f5ecd7 #f5ecd7'), '#c2410c'],
    ['Surf Van', [['swoosh', { w: 6, c: S('#0f766e #14b8a6 #fcd34d #fb7185') }], ['petals', { n: 9, r: 10, p: 5, mid: '#fb7185', c: S('#ffffff #fef3c7') }]], 'g', S('#fdf6e3 #fdf6e3 #a7f3d0'), '#fb7185'],
    ['Le Mans Blue', [['swoosh', { w: 9, up: 1, c: S('#ffffff #ff6a13 #ffffff') }], ['number', { disc: 1, c: 'white' }]], 'g', S('#5bb4dc #2f86bd #5bb4dc'), '#ff6a13'],
    ['Hawaiian Shirt', [['bloom', { n: 26, r: 9, leaf: '#15803d', c: S('#ef4444 #f97316 #ec4899 #ffffff') }]], 'm', S('#0369a1 #0284c7 #0ea5e9'), '#fde047'],
    ['Midnight Garden', [['bloom', { n: 30, r: 8, leaf: '#1f6f54', c: S('#c084fc #f9a8d4 #93c5fd') }]], 'm', S('#0c1220 #111a30 #0c1220'), '#f9a8d4'],
    ['Spring Meadow', [['leaves', { n: 30, r: 13, c: S('#65a30d #4d7c0f #a3e635') }], ['bloom', { n: 18, r: 6.5, leaf: '#4d7c0f', c: S('#fde047 #ffffff #f472b6') }]], 'g', S('#bbf7d0 #d9f99d #bbf7d0'), '#f472b6'],
    ['Street Mural', [['splat', { n: 16, r: 15, c: S('#f43f5e #facc15 #22d3ee #a855f7') }], ['drip', { d: 0.55, c: '#111827' }], ['tag', { t: 'FLIP', c: S('#ffffff #f43f5e') }]], 'm', S('#e5e7eb #f8fafc #e5e7eb'), '#22d3ee'],
    ['Wet Paint', [['splat', { n: 26, r: 17, c: S('#ef4444 #3b82f6 #facc15 #22c55e #ffffff') }]], 'g', S('#111827 #1f2937 #111827'), '#facc15'],
    ['Phoenix', [['flames', { n: 5, len: 130, s: 8, c: S('#b91c1c #f97316 #fde047') }], ['wings', { n: 7, c: S('#fbbf24 #ef4444') }]], 'p', S('#2a0a12 #5b0f1a #7f1d1d'), '#fde047'],
    ['Ghost Fire', [['flames', { n: 4, len: 120, s: 5, c: S('#1e40af #0ea5e9 #cffafe') }], ['skull', { many: 1, c: '#cffafe', eye: '#0b1220' }]], 'p', S('#070b16 #0b1430 #0b1220'), '#67e8f9'],
    ['Great Swell', [['waves', { c: S('#1e3a8a #2563eb #f8fafc') }], ['rings', { target: 1, max: 14, w: 14, c: S('#dc2626 #dc2626') }]], 'm', S('#f3e7cf #f3e7cf #ecd9b4'), '#dc2626'],
    ['Alpine', [['ranges', { s: 5, h: 30, snow: 1, c: S('#7c93b5 #46648c #1f5f4a #123c30') }]], 'm', S('#7dc4ee #a9dbf5 #d8f0fb'), '#ef4444'],
    ['Canyon', [['ranges', { s: 12, h: 18, c: S('#e07a4b #c2512f #8f3422 #54201a') }]], 'm', S('#f7b267 #f9c784 #fde2b0'), '#2dd4bf'],
    ['Jungle Cat', [['leaves', { n: 22, r: 30, palm: 1, c: S('#14532d #166534 #15803d') }], ['leopard', { r: 13, c: S('#1c1917 #f59e0b') }]], 'm', S('#0f2e1c #14532d #0f2e1c'), '#f59e0b'],
    ['Tiger Eye', [['tiger', { n: 13, w: 8, bend: 9, s: 5, c: '#1c0f05' }]], 'c', S('#7c3a06 #d97706 #fbbf24'), '#fff3c4'],
    ['Peacock Throne', [['peacock', { r: 19, c: S('#1d4ed8 #10b981 #0b1a3a') }]], 'p', S('#0b3b46 #0f766e #1d4ed8'), '#facc15'],
    ['Bubblegum', [['bubbles', { n: 60, r: 14, line: 1, c: S('#ffffff #fbcfe8') }], ['bubbles', { n: 20, r: 11, c: S('#f472b6 #67e8f9') }]], 'p', S('#f9a8d4 #fbcfe8 #a5f3fc'), '#ec4899'],
    ['Candy Shop', [['candy', { r: 12, k: 1, bend: 12, c: S('#f43f5e #ffffff #22d3ee #ffffff #facc15 #ffffff') }]], 'g', S('#ffffff #ffffff #ffffff'), '#f43f5e'],
    ['Royal Flush', [['mandala', { n: 14, c: S('#d4a531 #7f1d1d') }], ['icons', { is: S('heart spade diamond club'), r: 6.5, c: S('#f5d98b #d4a531') }]], 'c', S('#4a0a14 #7f1d1d #4a0a14'), '#f5d98b'],
    ['Gold Reserve', [['aztec', { r: 8.5, c: S('#8a5a0b #fff0b8 #b7791f') }]], 'c', S('#b7791f #eab308 #fde68a'), '#1c1917'],
    ['Desert Storm', [['camo', { n: 14, r: 17, c: S('#a16207 #78350f #e7cfa0') }], ['stars', { one: 1, c: S('#ffffff #78350f') }]], 'm', S('#d6b26e #e2c48a #d6b26e'), '#78350f'],
  ];
  // the second fifty
  FIXED.push(
    ['Ball Pit', [['balls', { n: 70, r: 9, c: S('#ef4444 #f59e0b #22c55e #3b82f6 #ec4899') }]], 'c', S('#1d4ed8 #2563eb #1d4ed8'), '#facc15'],
    ['Pool Hall', [['balls', { n: 30, r: 10.5, gap: 1, pool: 1, c: S('#facc15 #1d4ed8 #dc2626 #6d28d9 #ea580c #15803d #7f1d1d') }]], 'g', S('#0f5132 #146c43 #0f5132'), '#facc15'],
    ['Pearl Diver', [['waterlight', { c: S('#c7fbff #ffffff') }], ['balls', { n: 34, r: 6.5, gap: 1, c: S('#f8fafc #fce7f3 #e0f2fe') }]], 'p', S('#0c4a6e #0e7490 #155e75'), '#fce7f3'],
    ['Donut Shop', [['donuts', { n: 34, r: 13, c: S('#f9a8d4 #7c4a2a #fde68a #a5f3fc') }]], 'g', S('#fef3c7 #fde8d0 #fbcfe8'), '#ec4899'],
    ['Midnight Snack', [['donuts', { n: 26, r: 15, c: S('#a855f7 #22d3ee #f43f5e') }]], 'g', S('#1e1b4b #312e81 #1e1b4b'), '#f0abfc'],
    ['Macaw', [['feathers', { r: 13, c: S('#1d4ed8 #0ea5e9 #22c55e #facc15 #ef4444') }]], 'p', S('#1d4ed8 #22c55e #ef4444'), '#facc15'],
    ['Snow Owl', [['feathers', { r: 12, c: S('#64748b #cbd5e1 #f8fafc #ffffff') }]], 'm', S('#64748b #cbd5e1 #f8fafc'), '#f59e0b'],
    ['Raven', [['feathers', { r: 14, c: S('#0b0d14 #1e1b4b #0f3b46 #0b0d14') }]], 'c', S('#0b0d14 #14172b #0b0d14'), '#67e8f9'],
    ['Flamingo', [['feathers', { r: 12, c: S('#be185d #ec4899 #f9a8d4 #ffe4e6') }]], 'p', S('#be185d #ec4899 #f9a8d4'), '#1f2937'],
    ['Tree House', [['wood', { r: 13, c: S('#a8703a #b98046 #96602f') }], ['leaves', { n: 14, r: 13, c: S('#4d7c0f #65a30d') }]], 'm', S('#96602f #a8703a #b98046'), '#a3e635'],
    ['Skate Deck', [['wood', { r: 21, c: S('#e8c48a #ddb06c') }], ['swoosh', { w: 5, up: 1, c: S('#111827 #ef4444 #111827') }]], 'g', S('#ddb06c #e8c48a #ddb06c'), '#ef4444'],
    ['Pirate Ship', [['wood', { r: 11, c: S('#5a3a22 #6b4528 #4a2e1a') }], ['skull', { many: 1, c: '#f5ecd7', eye: '#1c1210' }]], 'm', S('#4a2e1a #5a3a22 #4a2e1a'), '#f5ecd7'],
    ['Liquid Chrome', [['chrome', { c: S('#ffffff #aebccb #e8eef4 #6b7a8c #1f2937 #7d8da0 #dfe7ee #ffffff') }]], 'c', S('#94a3b8 #cbd5e1 #94a3b8'), '#ffffff'],
    ['Molten Gold', [['chrome', { c: S('#fffbe0 #eab308 #fde68a #a16207 #451a03 #b7791f #fcd34d #fff7cc') }]], 'c', S('#a16207 #eab308 #fcd34d'), '#fff7cc'],
    ['Rose Chrome', [['chrome', { c: S('#fff1f2 #fb7185 #fecdd3 #be185d #4c0519 #db2777 #fda4af #ffffff') }]], 'c', S('#be185d #fb7185 #fecdd3'), '#ffffff'],
    ['Mirage', [['chrome', { c: S('#cffafe #22d3ee #a78bfa #6d28d9 #1e1b4b #2563eb #67e8f9 #ecfeff') }]], 'c', S('#6d28d9 #2563eb #22d3ee'), '#ecfeff'],
    ['Record Store', [['swoosh', { w: 6, c: S('#f97316 #facc15 #14b8a6') }], ['record', { c: S('#ef4444 #facc15 #14b8a6') }]], 'g', S('#fef3c7 #fdf6e3 #fef3c7'), '#ef4444'],
    ['Disco', [['mosaic', { r: 6, gap: 0.6, mix: 2, c: S('#e2e8f0 #94a3b8 #f0abfc #67e8f9 #f8fafc') }], ['neon', { n: 7, c: S('#f0abfc #67e8f9') }]], 'c', S('#64748b #94a3b8 #cbd5e1'), '#f0abfc'],
    ['Pepperoni', [['pizza', {}]], 'g', S('#f7c144 #fbd66a #f1a93a'), '#b7261c'],
    ['Watermelon', [['melon', { cut: 1 }]], 'g', S('#22c55e #4ade80 #22c55e'), '#ef4460'],
    ['Citrus Punch', [['citrus', { n: 34, r: 14, c: S('#f97316 #facc15 #84cc16 #fb7185') }]], 'g', S('#fff7ed #fef9c3 #ecfccb'), '#f97316'],
    ['Blood Orange', [['citrus', { n: 26, r: 17, c: S('#dc2626 #ea580c') }]], 'g', S('#450a0a #7f1d1d #9a3412'), '#fdba74'],
    ['Lounge', [['quilt', { r: 11, c: S('#7f1d1d #e9c46a') }]], 'c', S('#5b1414 #7f1d1d #5b1414'), '#e9c46a'],
    ['Limousine', [['quilt', { r: 9, c: S('#1c1f27 #cbd5e1') }]], 'c', S('#111318 #1c1f27 #111318'), '#cbd5e1'],
    ['Bouncy Castle', [['quilt', { r: 15, c: S('#38bdf8 #facc15') }], ['stars', { c: S('#facc15 #ffffff #f472b6') }]], 'g', S('#0ea5e9 #38bdf8 #0ea5e9'), '#facc15'],
    ['High Roller', [['dice', { n: 34, r: 10, c: S('#dc2626 #f8fafc #111827') }]], 'c', S('#0f5132 #146c43 #0f5132'), '#dc2626'],
    ['Lucky Dip', [['dice', { n: 28, r: 12, c: S('#22d3ee #f472b6 #facc15 #a78bfa') }]], 'g', S('#312e81 #4338ca #312e81'), '#facc15'],
    ['Treasure Chest', [['coins', { n: 150, r: 8, c: S('#eab308 #facc15 #d4a531') }], ['balls', { n: 12, r: 5, gap: 2, c: S('#dc2626 #2563eb #16a34a') }]], 'c', S('#713f12 #a16207 #713f12'), '#dc2626'],
    ['Piggy Bank', [['coins', { n: 30, r: 9, c: S('#facc15 #e2e8f0') }]], 'g', S('#f472b6 #f9a8d4 #f472b6'), '#facc15'],
    ['Jellyfish Bloom', [['jelly', { n: 13, r: 11, c: S('#f0abfc #67e8f9 #fda4af') }]], 'p', S('#0b1437 #14245c #0b3b5c'), '#67e8f9'],
    ['Milky Way', [['nebula', { n: 14, stars: 150, a: 0.4, c: S('#4338ca #7c3aed #0e7490') }], ['spiral', { c: S('#fff3c4 #fdba74 #f472b6 #818cf8 #38bdf8') }]], 'p', S('#06071a #0d0f33 #06071a'), '#fdba74'],
    ['Black Hole', [['nebula', { n: 10, stars: 140, a: 0.3, c: S('#7c2d12 #451a03') }], ['spiral', { hole: 1, c: S('#f97316 #fdba74 #f97316 #9a3412') }]], 'p', S('#050308 #0d0710 #050308'), '#fdba74'],
    ['Blueprint', [['blueprint', {}]], 'm', S('#122a78 #17338f #122a78'), '#ffffff'],
    ['Green Screen', [['blueprint', {}], ['code', { r: 9, t: '01', c: S('#86efac #4ade80') }]], 'm', S('#052e16 #064e27 #052e16'), '#4ade80'],
    ['Thunderstorm', [['clouds', { n: 16, r: 17, c: S('#27344a #34445e') }], ['neon', { n: 9, bolt: 1, c: S('#fef08a #e0f2fe') }], ['rain', { n: 90, r: 13, k: 0.4, w: 0.8, c: S('#cbd5e1 #93c5fd') }]], 'm', S('#0f172a #1b2638 #0f172a'), '#fef08a'],
    ['Cotton Candy', [['clouds', { n: 24, r: 15, c: S('#ffffff #fbcfe8 #e0f2fe') }]], 'p', S('#a5f3fc #c4b5fd #fbcfe8'), '#f472b6'],
    ['Sakura Night', [['nebula', { n: 5, stars: 60, a: 0.3, c: S('#4c1d95 #831843') }], ['petals', { n: 30, r: 9, p: 5, branch: 1, mid: '#be185d', c: S('#fbcfe8 #f9a8d4') }]], 'p', S('#150a24 #24103a #3b1240'), '#f9a8d4'],
    ['Autumn Walk', [['leaves', { n: 40, r: 19, c: S('#dc2626 #f59e0b #9a3412 #facc15') }]], 'm', S('#7c2d12 #b45309 #7c2d12'), '#facc15'],
    ['Honey Pot', [['hex', { r: 10, c: S('#f59e0b #d97706 #fbbf24') }], ['drip', { d: 0.6, c: '#fcd34d' }]], 'c', S('#b45309 #d97706 #f59e0b'), '#1c1917'],
    ['Chocolate Fondue', [['confetti', { n: 70, r: 4, c: S('#f472b6 #67e8f9 #fde047') }], ['drip', { d: 0.5, c: '#4a2412' }]], 'c', S('#fbe3c8 #fdeedd #fbe3c8'), '#4a2412'],
    ['Clownfish', [['tiger', { n: 7, w: 15, bend: 14, s: 5, c: '#ffffff' }], ['waterlight', { c: S('#fff1d6 #ffffff') }]], 'g', S('#ea580c #f97316 #fb923c'), '#111827'],
    ['Poison Frog', [['cow', { n: 24, r: 11, c: '#0b0e15' }]], 'c', S('#0284c7 #22d3ee #a3e635'), '#facc15'],
    ['Coral Snake', [['candy', { r: 11, k: 1, bend: 6, c: S('#dc2626 #111827 #fde047 #111827') }]], 'c', S('#dc2626 #111827 #dc2626'), '#fde047'],
    ['Old Tartan', [['plaid', { r: 22, c: S('#14532d #facc15') }]], 'm', S('#991b1b #b91c1c #991b1b'), '#facc15'],
    ['Riviera Tiles', [['quatre', { r: 15, c: S('#1d4ed8 #facc15') }]], 'c', S('#f8fafc #eff6ff #f8fafc'), '#1d4ed8'],
    ['Woven Sunset', [['aztec', { r: 9, c: S('#f97316 #1f2937 #14b8a6') }]], 'm', S('#fbbf24 #fde68a #fb7185'), '#14b8a6'],
    ['Arcade Night', [['invaders', { r: 2.6, c: S('#22d3ee #f472b6 #a3e635') }], ['neon', { n: 5, tri: 1, c: S('#f472b6 #facc15') }]], 'm', S('#0a0a1a #14102e #0a0a1a'), '#a3e635'],
    ['Clock Tower', [['gears', { n: 16, r: 19, c: S('#b7791f #78716c #d4a531') }]], 'c', S('#292524 #44403c #292524'), '#d4a531'],
    ['Deep Sea Diver', [['nebula', { n: 10, a: 0.4, c: S('#0e7490 #155e75') }], ['bubbles', { n: 46, r: 8, line: 1, c: S('#a5f3fc #ffffff') }], ['koi', { n: 5, r: 1.1, c: S('#fbbf24 #fb7185 #111827') }]], 'p', S('#042f3d #075985 #0891b2'), '#fbbf24'],
    ['Festival', [['rays', { n: 18, c: '#7c3aed', sun: '#facc15' }], ['confetti', { n: 90, r: 5.5, c: S('#facc15 #22d3ee #f472b6 #a3e635') }]], 'g', S('#4c1d95 #6d28d9 #be185d'), '#facc15'],
  );
  const OLD = LIST.length;
  /* ---- the third hundred: in layers, but in the colours of the match like the first two. [name, layers, finish] ---- */
  const THIRD = [
    ['Grand Hotel', [['deco', { r: 15, c: S('dark light acc') }]], 'c'], ['Ballroom', [['deco', { r: 23, c: S('base white deep') }]], 'p'], ['Cinema Palace', [['deco', { r: 11, c: S('deep light acc') }], ['slabs', { b: [[150, 16, 'black'], [172, 6, 'acc']] }]], 'c'],
    ['Heart Monitor', [['zigzag', { r: 12, a: 13, gap: 13, w: 3.4, c: S('white none dark') }]]], ['Alpine Knit', [['zigzag', { r: 7, a: 7, gap: 9, w: 2.6, c: S('white acc none black') }], ['icons', { i: 'snow', r: 7, c: S('white') }]], 'm'], ['Seismograph', [['zigzag', { r: 5, a: 16, gap: 30, w: 1.6, c: S('black white') }]], 'm'],
    ['Saved By The Bell', [['memphis', { n: 44, r: 8, c: S('white acc black light') }]], 'm'], ['Bus Seat', [['memphis', { n: 90, r: 4.6, c: S('acc light black') }], ['confetti', { n: 40, r: 3, c: S('white pale') }]], 'm'], ['Jazz Cup', [['brush', { c: S('white acc') }], ['curls', { n: 9, r: 9, w: 1.6, c: S('dark') }]]],
    ['Banknote', [['guilloche', { n: 14, t: 1, w: 0.8, c: S('white pale acc') }]], 'p'], ['Spirograph', [['guilloche', { n: 9, t: 1, w: 1.5, c: S('acc white black') }]]], ['Royal Seal', [['guilloche', { n: 22, t: 1, w: 1.1, c: S('black dark') }], ['stars', { one: 1, c: S('white black') }]], 'c'],
    ['Pit Lane', [['slabs', { b: [[30, 28, 'black'], [66, 7, 'acc'], [128, 34, 'white'], [168, 7, 'acc']] }]]], ['Pole Position', [['slabs', { b: [[96, 60, 'white', 60], [158, 8, 'acc', 60], [80, 6, 'black', 60]] }], ['checker', { r: 5, band: 1, c: 'black' }]]], ['Qualifying', [['halftone', { s: 7, c: 'dark' }], ['slabs', { b: [[52, 12, 'white', 20], [72, 12, 'acc', 20], [92, 12, 'white', 20]] }]], 'm'],
    ['Works Team', [['livery', { b: [[0.95, 0.25, 0.5, 0.18, 'white'], [0.72, 0.12, 0.08, 0.05, 'acc']] }]], 'c'], ['Night Stint', [['livery', { b: [[0.1, 0.85, 0.7, 0.3, 'black'], [0.5, 1, 0.07, 0.04, 'acc'], [0.6, 1.08, 0.03, 0.03, 'white']] }]], 'm'], ['Privateer', [['livery', { b: [[1, 0.5, 0.36, 0.5, 'deep'], [0.78, 0.2, 0.1, 0.06, 'white'], [0.66, 0.1, 0.05, 0.04, 'light']] }], ['number', { disc: 1, c: 'white' }]]],
    ['Sketchbook', [['sketch', { n: 70, r: 15, gap: 1.7, c: S('black dark') }]], 'm'], ['Chalkboard', [['sketch', { n: 34, r: 20, gap: 2.2, c: S('white pale') }], ['icons', { is: S('ball rocket crown'), r: 8.5, c: S('white') }]], 'm'], ['Etching', [['sketch', { n: 120, r: 9, gap: 1.2, c: S('white acc') }]], 'c'],
    ['Rattle Can', [['spray', { n: 460, len: 170, r: 2.6, c: S('black acc') }]], 'm'], ['Dust Trail', [['spray', { rear: 1, n: 520, len: 180, r: 2.4, c: S('white light') }]], 'm'], ['Colour Run', [['spray', { n: 380, len: 190, r: 3.2, c: S('white acc') }], ['splat', { n: 7, r: 9, c: S('acc white') }]]],
    ['Zodiac', [['constel', { n: 40, r: 38, c: S('white white') }]], 'p'], ['Star Chart', [['radar', { c: S('dark light acc') }], ['constel', { n: 30, r: 42, c: S('white acc') }]], 'p'],
    ['Three Strand', [['plait', { w: 7, a: 9, f: 0.075, c: S('white light acc') }]]], ['Viking Braid', [['plait', { w: 5, a: 7, f: 0.11, c: S('dark acc light') }]], 'm'], ['Challah', [['plait', { w: 9, a: 11, f: 0.06, c: S('base light white') }]], 'p'],
    ['Pixel Prism', [['trispan', { r: 15, front: 1, c: S('white acc light') }]]], ['Shattered Tail', [['trispan', { r: 11, rear: 1, c: S('black dark acc') }]], 'm'], ['Origami Rain', [['trispan', { r: 21, k: 0.7, c: S('pale white dark') }]], 'p'],
    ['Ironwork', [['curls', { n: 34, r: 13, w: 2.4, c: S('black') }]], 'm'], ['Tide Pool', [['curls', { n: 46, r: 9, w: 1.7, c: S('white light acc') }], ['bubbles', { n: 20, r: 6, line: 1, c: S('pale') }]], 'p'], ['Moustache', [['curls', { n: 15, r: 20, w: 4, c: S('white black') }]]],
    // the shaped, shaded artwork in the colours of the match
    ['Plumage', [['feathers', { r: 13, c: S('deep dark base light') }]], 'p'], ['Songbird', [['feathers', { r: 10, c: S('dark base light') }], ['curls', { n: 6, r: 10, w: 1.6, c: S('acc') }]], 'p'], ['Firebird', [['feathers', { r: 16, c: S('black deep base light base') }], ['claws', { c: 'acc', edge: 'white' }]], 'c'],
    ['Bubble Wrap', [['balls', { n: 80, r: 8, c: S('base light') }]], 'c'], ['Marbles', [['balls', { n: 34, r: 10, gap: 1, c: S('white acc dark light') }]], 'c'], ['Cannonballs', [['balls', { n: 26, r: 12, gap: 1, c: S('black deep') }]], 'm'], ['Cue Ball', [['balls', { n: 24, r: 11, gap: 2, pool: 1, c: S('light black acc dark') }]]],
    ['Chesterfield', [['quilt', { r: 11, c: S('base white') }]], 'c'], ['Night Club', [['quilt', { r: 9, c: S('deep acc') }]], 'c'], ['Air Mattress', [['quilt', { r: 17, c: S('light white') }]], 'g'], ['Padded Cell', [['quilt', { r: 13, c: S('dark light') }], ['slabs', { b: [[140, 14, 'white'], [160, 5, 'acc']] }]], 'm'],
    ['Mercury', [['chrome', { c: S('white light pale base deep dark light white') }]], 'c'], ['Dark Chrome', [['chrome', { c: S('light deep dark black black deep base light') }]], 'c'], ['Candy Paint', [['chrome', { c: S('pale base light base dark base light pale') }]], 'c'], ['Oil And Water', [['chrome', { c: S('white acc light base deep base acc pale') }], ['bubbles', { n: 26, r: 7, line: 1, c: S('white') }]], 'c'],
    ['House Dice', [['dice', { n: 30, r: 11, c: S('white light') }]]], ['Loaded Dice', [['dice', { n: 34, r: 10, c: S('black acc') }]], 'm'], ['Building Blocks', [['dice', { n: 24, r: 13, c: S('dark light pale') }]]],
    ['Loose Change', [['coins', { n: 46, r: 9, c: S('white light') }]], 'c'], ['Token Machine', [['coins', { n: 120, r: 7.5, c: S('acc light base') }]], 'c'],
    ['Silt', [['marble', { w: 6, c: S('base light base dark deep dark') }]], 'p'], ['Raspberry Ripple', [['marble', { w: 10, f: 0.8, c: S('base white base light') }]], 'g'], ['Tree Rings', [['marble', { w: 4, f: 0.6, c: S('dark base') }]], 'm'], ['Strata', [['marble', { w: 7.5, c: S('black deep dark base light base') }]], 'm'], ['Zen Garden', [['marble', { w: 5, f: 0.7, line: 'white', c: S('light base') }]], 'm'],
    ['Cut Gem', [['gems', { r: 18, c: S('deep base light white') }]], 'c'], ['Obsidian Edge', [['gems', { r: 21, line: 'black', c: S('black deep dark base') }]], 'c'], ['Leadlight', [['gems', { r: 24, mix: 1.4, line: 'black', lw: 2, c: S('light base dark white') }]], 'p'], ['Glacier', [['gems', { r: 13, c: S('deep base base light pale') }]], 'c'],
    ['Wyrmling', [['dragon', { r: 11, line: 'black', c: S('deep dark base light') }]], 'c'], ['Armadillo', [['dragon', { r: 16, line: 'black', c: S('dark base') }]], 'm'], ['Carp', [['dragon', { r: 9, line: 'deep', c: S('base light white') }]], 'p'],
    ['Pixel Fade', [['mosaic', { r: 7, c: S('black deep base light') }]], 'm'], ['Bathroom Tiles', [['mosaic', { r: 9, gap: 0.8, mix: 1.4, c: S('light base dark') }]], 'c'], ['Loading Screen', [['mosaic', { r: 6, gap: 1, skip: 0.5, mix: 1.6, hard: 1, c: S('white acc black') }]], 'm'], ['Dance Floor', [['mosaic', { r: 13, gap: 0.8, mix: 2, hard: 1, c: S('dark base light base deep') }]], 'c'],
    ['Live Wire', [['neon', { n: 16, c: S('white acc') }]], 'm'], ['Ball Lightning', [['nebula', { n: 9, a: 0.5, c: S('white deep') }], ['neon', { n: 11, bolt: 1, c: S('white light') }]], 'p'], ['Vector Game', [['retro', { c: S('dark light') }], ['neon', { n: 14, tri: 1, c: S('acc white') }]], 'm'],
    ['Seaside Motel', [['swoosh', { w: 7, up: 1, c: S('deep dark light white') }]]], ['Track Suit', [['swoosh', { w: 5, c: S('white base white base white') }]], 'm'], ['Highway Patrol', [['swoosh', { w: 11, up: 1, c: S('black white acc') }], ['stars', { one: 1, c: S('white black') }]]],
    ['Halcyon', [['aurora', { s: 5, c: S('white acc light') }]], 'p'], ['Smoke Machine', [['nebula', { n: 22, a: 0.55, c: S('white deep dark') }]], 'm'], ['Stardust', [['nebula', { n: 12, stars: 160, a: 0.5, c: S('deep acc black') }]], 'p'], ['Exoplanet', [['nebula', { n: 14, stars: 110, a: 0.6, c: S('black deep') }], ['planets', { c: S('light acc white') }]], 'p'], ['Whirl Galaxy', [['nebula', { n: 14, stars: 120, a: 0.6, c: S('black deep') }], ['spiral', { c: S('white pale light acc') }]], 'p'],
    ['Foothills', [['ranges', { s: 6, h: 24, snow: 1, c: S('light dark deep') }]], 'm'], ['Paper Mountains', [['ranges', { s: 14, h: 17, c: S('pale light dark deep black') }]], 'm'], ['Sunset Boulevard', [['sunset', { c: S('white acc deep') }]], 'g'], ['Beach House', [['sunset', { palm: 1, c: S('pale light black') }]], 'g'],
    ['Foil Wrap', [['holo', { c: S('light base pale base dark') }]], 'c'], ['Vinyl Collector', [['swoosh', { w: 6, c: S('white light dark') }], ['record', { c: S('acc white light') }]]], ['Fruit Slices', [['citrus', { n: 30, r: 13, c: S('light acc dark') }]]], ['Tropical Bloom', [['bloom', { n: 28, r: 8.5, leaf: 'deep', mid: 'acc', c: S('white pale light') }]], 'p'], ['Night Bloomers', [['bloom', { n: 22, r: 11, leaf: 'dark', mid: 'white', c: S('acc deep') }]], 'm'], ['Poolside', [['checker', { r: 7, c: 'light' }], ['waterlight', { c: S('white pale') }]]], ['Moon Jelly', [['nebula', { n: 8, a: 0.5, c: S('deep black') }], ['jelly', { n: 12, r: 11, c: S('white acc light') }]], 'p'],
    // two patterns, one on the other
    ['Spider Rose', [['petals', { n: 20, r: 9, p: 6, mid: 'acc', c: S('dark deep') }], ['web', { n: 14, max: 200, c: 'white' }]], 'm'], ['Tiger Stripe Camo', [['camo', { n: 9, r: 18, c: S('dark light') }], ['tiger', { n: 13, w: 5, bend: 8, s: 12, c: 'black' }]], 'm'], ['Storm Rider', [['clouds', { n: 11, r: 15, swirl: 1, c: S('dark light') }], ['bolt', { c: S('acc white') }]]], ['Honey Badger', [['hex', { r: 10, c: S('dark deep black') }], ['claws', { two: 1, c: 'white' }]], 'm'],
    ['Racing Shark', [['speed', { n: 60, w: 2, c: S('light dark') }], ['shark', { c: 'white', mouth: '#a3151f' }]]], ['Punk Tartan', [['plaid', { r: 20, c: S('dark black') }], ['skull', { many: 1, c: 'white', eye: 'black' }]], 'm'], ['Factory Floor', [['plates', { r: 24, k: 0.1, c: S('light pale') }], ['hazard', { r: 9, c: S('black acc') }]], 'm'],
  ];
  THIRD.forEach(([n, layers, fin]) => LIST.push([n, layers[layers.length - 1][0], layers[layers.length - 1][1], fin, { own: 1, layers }]));
  const OWN = LIST.length; FIXED.forEach(([n, layers, fin, bg, acc]) => { const mid = bg[1], up = lumi(mid) < 0.3 ? '#ffffff' : '#0b0e15'; LIST.push([n, layers[layers.length - 1][0], layers[layers.length - 1][1], fin, { layers, bg, C: new Proxy({ base: mid, acc, white: lumi(mid) < 0.5 ? '#f8fafc' : mix(mid, '#0b0e15', 0.8), black: lumi(mid) < 0.5 && !layers.some((x) => x[0] === 'number') ? mix(mid, '#ffffff', 0.55) : '#0b0e15', light: mix(mid, up, 0.22), pale: mix(mid, up, 0.4), dark: mix(mid, '#0b0e15', 0.4), deep: mix(mid, '#0b0e15', 0.6) }, { get: (t, k) => t[k] || (typeof k === 'string' && k[0] === '#' ? k : undefined) }) }]); });
  // artwork written for real colours: here its colours are named by their role (base, light, acc ...), so it follows the match
  const REAL = new Set('nebula aurora sunset ranges marble gems holo dragon mosaic neon swoosh bloom waterlight planets balls donuts feathers wood chrome record citrus quilt dice coins jelly spiral'.split(' ')), inTones = (o, C) => { const q = Object.assign({}, o), t = (x) => C[x] || x; ['c', 'leaf', 'mid', 'line'].forEach((k) => { if (Array.isArray(q[k])) q[k] = q[k].map(t); else if (typeof q[k] === 'string') q[k] = t(q[k]); }); return q; };
  const isFixed = (i) => typeof i === 'number' && i >= OWN, SOFT = new Set('nebula aurora holo neon waterlight planets balls donuts feathers wood chrome record pizza melon citrus quilt dice coins jelly spiral blueprint'.split(' '));
  /* ---- the detail every decal gets: a material under the paint, shading, edges and a shadow on the pattern, and small markings ---- */
  const TILE = { // small tiles that repeat: [size in units, draw(g, size)]
    weave: [4, (g, s) => { g.fillRect(0, 0, s / 2, s / 2 - 0.3); g.fillRect(s / 2, s / 2, s / 2, s / 2 - 0.3); }],
    hexes: [6.93, (g, s) => { const a = s / 1.732 / 2 * 1; g.lineWidth = 0.45; for (const [x, y] of [[s / 2, 0], [s / 2, s], [0, s / 2], [s, s / 2]]) { g.beginPath(); for (let i = 0; i <= 6; i++) g.lineTo(x + Math.sin(i * TAU / 6) * a * 1.5, y + Math.cos(i * TAU / 6) * a * 1.5); g.stroke(); } }],
    hatch: [3, (g, s) => { g.lineWidth = 0.7; [-1, 0, 1].forEach((i) => { g.beginPath(); g.moveTo(i * s - 1, s + 1); g.lineTo((i + 1) * s + 1, -1); g.stroke(); }); }],
    dots: [3.4, (g, s) => { [[s / 4, s / 4], [s * 0.75, s * 0.75]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 0.55, 0, TAU); g.fill(); }); }],
    chevs: [5, (g, s) => { g.lineWidth = 0.6; [0, 2.5, 5].forEach((x) => { g.beginPath(); g.moveTo(x - 1.6, 0); g.lineTo(x, s / 2); g.lineTo(x - 1.6, s); g.stroke(); }); }],
    tris: [7, (g, s) => { g.lineWidth = 0.45; g.beginPath(); g.moveTo(0, 0); g.lineTo(s, 0); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.moveTo(0, 0); g.lineTo(s / 2, s); g.lineTo(s, 0); g.moveTo(0, s); g.lineTo(s / 2, 0); g.lineTo(s, s); g.stroke(); }],
    brushed: [26, (g, s) => { const R = rng(7); for (let i = 0; i < 46; i++) { const y = R() * s, x = R() * s, l = 5 + R() * 14; [x, x - s].forEach((q) => g.fillRect(q, y, l, 0.24 + R() * 0.25)); } }],
    plus: [6, (g, s) => { g.fillRect(s / 2 - 0.9, s / 2 - 0.2, 1.8, 0.4); g.fillRect(s / 2 - 0.2, s / 2 - 0.9, 0.4, 1.8); }],
    wires: [18, (g, s) => { g.lineWidth = 0.5; [[0, 4, 6, 4, 9, 7, 18, 7], [0, 13, 4, 13, 8, 9, 13, 9, 17, 13, 18, 13]].forEach((p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }); [[6, 4], [13, 9]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 0.8, 0, TAU); g.fill(); }); }],
    scale: [6, (g, s) => { g.lineWidth = 0.45; [[0, 0], [s, 0], [s / 2, s / 2], [0, s], [s, s]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, s / 2, 0, Math.PI); g.stroke(); }); }],
  }, TILES = Object.keys(TILE), tiles = new Map();
  /** fills the face with a fine texture in one colour */
  function material(g, v, name, c, a, k) {
    const [s, f] = TILE[name], px = Math.max(4, Math.round(s * k)), key = name + c + px; let t = tiles.get(key);
    if (!t) { t = document.createElement('canvas'); t.width = t.height = px; const q = t.getContext('2d'); q.scale(px / s, px / s); q.fillStyle = q.strokeStyle = c; f(q, s); if (tiles.size > 60) tiles.clear(); tiles.set(key, t); }
    const p = g.createPattern(t, 'repeat'); if (p.setTransform && global.DOMMatrix) p.setTransform(new global.DOMMatrix([s / px, 0, 0, s / px, 0, 0])); g.save(); g.globalAlpha *= a; g.fillStyle = p; g.fillRect(L, -3, W + PAD * 2, v.H + 6); g.restore();
  }
  // patterns too fine for an edge around every bit of them
  const FINE = new Set('halftone digital code rain speed topo maze circuit stitch web carbon radar hound checker confetti print herring glitch quatre hazard plaid bricks lowpoly orbit galaxy candy split pixels meander equal mosaic gems dragon marble'.split(' '));
  const BIG = new Set('number pow tag skull compass mandala rings flagband'.split(' ')); // (something large on the door already: the name goes on the sill)
  const sheets = []; function sheet(n, w, h) { const c = sheets[n] || (sheets[n] = document.createElement('canvas')); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h); return [c, g]; }
  /* The light comes from the front, above: every shadow falls back and down (in the roof picture: back and across), whatever the layer. */
  const LX = -0.74, LY = 0.67;
  // patterns made of one shape per colour: each colour becomes a sheet of its own, one on top of the other
  const STACK = new Set('flames camo peaks ranges waves brush ribbon'.split(' '));
  function lay(g, v, C, k, kind, f, o) {
    const src = o.stack, roles = STACK.has(kind) && src && !src.fish ? [...new Set(src.b ? src.b.map((x) => x[3]) : Array.isArray(src.c) ? src.c : [])] : [];
    if (roles.length < 2) { sheetDown(g, v, C, k, kind, (q) => f(q, C), o, 1); return; }
    roles.forEach((r) => sheetDown(g, v, C, k, kind, (q) => f(q, new Proxy({}, { get: (t, key) => (key === r ? C[r] : roles.includes(key) ? 'rgba(0,0,0,0)' : C[key]) })), Object.assign({}, o, { mode: 'cut' }), 0.8));
  }
  /** One pattern as a thing with thickness: 'cut' stands off the car like a thick cut-out, 'carved' is let into it, 'puffy' is rounded. g is in units. */
  function sheetDown(g, v, C, k, kind, f, o, z) {
    v.k = k; const w = Math.ceil((W + PAD * 2) * k), h = Math.ceil((v.H + 6) * k), [c, q] = sheet(0, w, h), put = (im, dx, dy) => g.drawImage(im, L + dx, -3 + dy, w / k, h / k), fine = FINE.has(kind), mode = fine ? 'flat' : o.mode || 'cut', D = (fine ? 0.5 : o.depth || 2) * z * (kind === 'trim' ? 0.55 : 1), dk = lumi(C.base) > 0.22; q.save(); q.scale(k, k); q.translate(PAD, 3); f(q); q.restore();
    const [m, n] = sheet(1, w, h); n.drawImage(c, 0, 0); n.globalCompositeOperation = 'source-in'; n.fillStyle = '#05070c'; n.fillRect(0, 0, w, h);
    // on the shapes themselves: their material, and the light along the car
    q.save(); q.globalCompositeOperation = 'source-atop'; q.scale(k, k); q.translate(PAD, 3); material(q, v, o.grain, '#05070c', 0.12, k); material(q, v, o.grain2, '#ffffff', 0.12, k);
    const s = q.createLinearGradient(-10, 0, 205, 0); s.addColorStop(0, 'rgba(5,7,12,.3)'); s.addColorStop(0.45, 'rgba(5,7,12,0)'); s.addColorStop(0.72, 'rgba(255,255,255,.12)'); s.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = s; q.fillRect(L, -3, W + 60, v.H + 6); q.restore();
    if (fine) { g.save(); g.globalAlpha = 0.34; put(m, LX * 1.3, LY * 1.3); g.restore(); put(c, 0, 0); return; }
    const [e, x] = sheet(2, w, h); x.fillStyle = '#05070c'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-out'; x.drawImage(m, 0, 0); // (everything that is not the shape)
    const inner = (col, dx, dy, blur, times) => { q.save(); q.globalCompositeOperation = 'source-atop'; q.shadowColor = col; q.shadowBlur = blur * k; q.shadowOffsetX = w * 2 + dx * k; q.shadowOffsetY = dy * k; for (let i = 0; i < (times || 1); i++) q.drawImage(e, -w * 2, 0); q.restore(); };
    if (mode === 'carved') { // the edge towards the light throws its shadow into the hole, the far edge catches the light
      inner('rgba(5,7,12,.85)', LX * D * 1.15, LY * D * 1.15, D * 0.9); inner('rgba(5,7,12,.5)', 0, 0, D * 1.6);
      n.fillStyle = '#ffffff'; n.fillRect(0, 0, w, h); g.save(); g.globalAlpha = 0.5; put(m, LX * 0.75, LY * 0.75); g.restore(); n.fillStyle = mix(C.base, '#05070c', 0.7); n.fillRect(0, 0, w, h); g.save(); g.globalAlpha = 0.75; put(m, -LX * 0.45, -LY * 0.45); g.restore(); put(c, 0, 0); return;
    }
    // the shadow: wide and soft far away, tight and dark where it touches
    g.save(); g.shadowColor = `rgba(4,6,12,${dk ? 0.62 : 0.85})`; g.shadowBlur = D * 1.5 * k; g.shadowOffsetX = LX * D * 1.9 * k; g.shadowOffsetY = LY * D * 1.9 * k; put(m, LX * D * 0.6, LY * D * 0.6); g.restore();
    // the side of the cut-out: the shape's own colours, darker, from the back to the front
    const [t, y] = sheet(3, w, h); y.drawImage(c, 0, 0); y.globalCompositeOperation = 'source-atop'; y.fillStyle = 'rgba(5,7,14,.6)'; y.fillRect(0, 0, w, h); const N = Math.max(2, Math.min(9, Math.ceil(D * k / 1.6)));
    for (let i = N; i > 0; i--) { if (i === N - 1) { y.fillStyle = 'rgba(255,255,255,.1)'; y.fillRect(0, 0, w, h); } put(t, LX * D * i / N, LY * D * i / N); }
    if (mode === 'puffy') { inner('rgba(5,7,12,.7)', -LX * D * 0.9, -LY * D * 0.9, D * 2.4); inner('rgba(255,255,255,.8)', LX * D * 0.8, LY * D * 0.8, D * 1.7); } else { inner('rgba(255,255,255,.75)', LX * 0.75, LY * 0.75, 0.5); inner('rgba(5,7,12,.34)', -LX * 1.2, -LY * 1.2, D * 1.6); }
    put(c, 0, 0);
  }
  /* ---- surfaces that look three-dimensional, painted in shades of the car's own colour. (g, v, t) with t: { hi, up, mid, dn, lo } ---- */
  const ILLUSION = {
    cubes(g, v, t, s) { const h = s * 0.866; for (let j = 0, y = -s * 1.5; y < v.H + s * 2; j++, y += s * 1.5) for (let x = L + (j % 2 ? h : 0); x < E + h; x += h * 2) { poly(g, [[x, y], [x + h, y - s / 2], [x, y - s], [x - h, y - s / 2]], t.hi); poly(g, [[x, y], [x - h, y - s / 2], [x - h, y + s / 2], [x, y + s]], t.dn); poly(g, [[x, y], [x + h, y - s / 2], [x + h, y + s / 2], [x, y + s]], t.up); } },
    studs(g, v, t, s) { for (let x = L; x < E; x += s) for (let y = v.top ? v.mid - s * 7 : -2; y < v.H + s; y += s) { const a = 0.24 * s, X = x + s, Y = y + s; poly(g, [[x, y], [X, y], [X - a, y + a], [x + a, y + a]], t.hi); poly(g, [[X, y], [X, Y], [X - a, Y - a], [X - a, y + a]], t.up); poly(g, [[x, Y], [X, Y], [X - a, Y - a], [x + a, Y - a]], t.dn); poly(g, [[x, y], [x, Y], [x + a, Y - a], [x + a, y + a]], t.lo); box(g, x + a, y + a, s - a * 2, s - a * 2, t.mid); } },
    folds(g, v, t, s) { for (let i = 0, x = L - v.H; x < E + v.H; i++, x += s) { const f = g.createLinearGradient(x, 0, x + s * 0.9, s * 0.42); f.addColorStop(0, t.lo); f.addColorStop(0.12, t.dn); f.addColorStop(0.75, t.up); f.addColorStop(1, t.hi); poly(g, [[x, -4], [x + s + 0.2, -4], [x + s + 0.2 - v.H * 0.45, v.H + 4], [x - v.H * 0.45, v.H + 4]], f); } },
    spheres(g, v, t, s) { for (let j = 0, y = s / 2; y < v.H + s; j++, y += s * 0.87) for (let x = L + (j % 2 ? s / 2 : 0); x < E; x += s) { const r = s * 0.47, f = g.createRadialGradient(x + r * 0.35, y - r * 0.4, r * 0.05, x, y, r); f.addColorStop(0, t.hi); f.addColorStop(0.45, t.up); f.addColorStop(0.85, t.dn); f.addColorStop(1, t.lo); disc(g, x + LX * r * 0.35, y + LY * r * 0.35, r, t.lo); disc(g, x, y, r, f); } },
    tubes(g, v, t, s) { for (let y = v.top ? v.mid - s * 6.5 : -s * 0.3; y < v.H; y += s) { const f = g.createLinearGradient(0, y, 0, y + s); f.addColorStop(0, t.dn); f.addColorStop(0.3, t.hi); f.addColorStop(0.62, t.mid); f.addColorStop(1, t.lo); box(g, L, y, W + 60, s + 0.2, f); } },
    weave(g, v, t, s) { const b = s * 0.86, u = (x, y, W2, H2, along) => { const f = along ? g.createLinearGradient(x, 0, x + W2, 0) : g.createLinearGradient(0, y, 0, y + H2); f.addColorStop(0, t.lo); f.addColorStop(0.3, along ? t.up : t.mid); f.addColorStop(0.5, along ? t.hi : t.up); f.addColorStop(0.7, along ? t.up : t.mid); f.addColorStop(1, t.lo); box(g, x, y, W2, H2, f); }; for (let i = 0, x = L; x < E; i++, x += s) for (let j = 0, y = v.top ? v.mid - s * 8 : -2; y < v.H + s; j++, y += s) if ((i + j) % 2) u(x - s * 0.35, y + (s - b) / 2, s * 1.7, b, true); else u(x + (s - b) / 2, y - s * 0.35, b, s * 1.7, false); },
    bulge(g, v, t, s) { const cs = v.top ? [[150, v.mid, 40], [62, v.mid, 36]] : [[42, 26, 30], [140, 24, 30], [95, 44, 22]]; const at = (x, y) => { let X = x, Y = y; cs.forEach(([a, b, r]) => { const d = Math.hypot(x - a, y - b) / r; if (d < 1) { const m = 1 + 0.62 * (1 - d) * (1 - d) * (d + 0.6); X = a + (X - a) * m; Y = b + (Y - b) * m; } }); return [X, Y]; }; for (let i = 0, x = L; x < E; i++, x += s) for (let j = 0, y = -s * 2; y < v.H + s; j++, y += s) if ((i + j) % 2) poly(g, [at(x, y), at(x + s / 2, y), at(x + s, y), at(x + s, y + s / 2), at(x + s, y + s), at(x + s / 2, y + s), at(x, y + s), at(x, y + s / 2)], t.dn); cs.forEach(([a, b, r]) => { const f = g.createRadialGradient(a + r * 0.3, b - r * 0.34, r * 0.04, a, b, r); f.addColorStop(0, alpha(t.hi, 0.9)); f.addColorStop(0.45, alpha(t.up, 0.25)); f.addColorStop(0.8, alpha(t.lo, 0.35)); f.addColorStop(1, alpha(t.lo, 0)); g.fillStyle = f; g.fillRect(a - r, b - r, r * 2, r * 2); }); },
    tunnel(g, v, t, s) { const x = v.top ? 118 : 96, y = v.top ? v.mid : 30, n = 15; for (let i = n; i > 0; i--) { const r = 3.2 * Math.pow(1.29, i), a = i * 0.14, u = Math.min(1, i / 10), p = [0, 1, 2, 3].map((q) => [x + Math.cos(a + q * Math.PI / 2) * r * 1.35, y + Math.sin(a + q * Math.PI / 2) * r]), shade = [t.hi, t.dn, t.lo, t.up]; for (let q = 0; q < 4; q++) poly(g, [p[q], p[(q + 1) % 4], [x, y]], mix(t.lo, mix(shade[q], t.mid, 0.35), 0.25 + 0.75 * u)); for (let q = 0; q < 4; q++) line(g, [p[q], p[(q + 1) % 4]], q < 2 ? alpha(t.lo, 0.8) : alpha(t.hi, 0.7), 0.6); } },
    plates(g, v, t, s) { const h = s * 0.866; for (let j = 0, y = 0; y < v.H + s * 2; j++, y += s * 1.5) for (let x = L + (j % 2 ? h : 0); x < E + h; x += h * 2) { const P = (r) => [0, 1, 2, 3, 4, 5].map((i) => [x + Math.sin(i * TAU / 6) * r, y - Math.cos(i * TAU / 6) * r]), o = P(s * 0.97), q = P(s * 0.74), cs = [t.hi, t.up, t.dn, t.lo, t.lo, t.dn]; for (let i = 0; i < 6; i++) poly(g, [o[i], o[(i + 1) % 6], q[(i + 1) % 6], q[i]], cs[i]); poly(g, q, t.mid); } },
    steps(g, v, t, s) { for (let j = 0, y = v.top ? v.mid - s * 8 : -s; y < v.H + s; j++, y += s) for (let x = L - s * 2 + (j % 4) * s * 0.75; x < E + s; x += s * 3) { poly(g, [[x, y], [x + s * 1.5, y], [x + s * 1.5, y + s], [x, y + s]], t.up); poly(g, [[x + s * 1.5, y], [x + s * 3, y], [x + s * 3, y + s], [x + s * 1.5, y + s]], t.dn); const f = g.createLinearGradient(x + s * 1.5, 0, x + s * 2.3, 0); f.addColorStop(0, alpha(t.lo, 0.95)); f.addColorStop(1, alpha(t.lo, 0)); box(g, x + s * 1.5, y, s * 0.8, s, f); box(g, x, y, s * 1.5, s * 0.14, t.hi); box(g, x, y + s * 0.88, s * 3, s * 0.12, t.lo); } },
  }, ILL = [['cubes', 7], ['studs', 10], ['folds', 13], ['spheres', 9], ['tubes', 8], ['weave', 9], ['bulge', 6], ['tunnel', 9], ['plates', 7.5], ['steps', 7]];
  /** lays one of them over the bare paint */
  function illusion(g, v, C, n, a) { const [name, s] = ILL[n % ILL.length], dk = lumi(C.base) > 0.12, t = dk ? { hi: mix(C.base, '#ffffff', 0.38), up: mix(C.base, '#ffffff', 0.15), mid: C.base, dn: mix(C.base, '#05070c', 0.24), lo: mix(C.base, '#05070c', 0.46) } : { hi: mix(C.base, '#ffffff', 0.34), up: mix(C.base, '#ffffff', 0.2), mid: mix(C.base, '#ffffff', 0.1), dn: mix(C.base, '#05070c', 0.2), lo: mix(C.base, '#05070c', 0.55) }; g.save(); g.globalAlpha = a; ILLUSION[name](g, v, t, s * (0.9 + (n >>> 5) % 4 * 0.1)); g.restore(); }
  /** how a design is built: how thick its shapes are and whether they stand out, are carved or are rounded */
  const build = (h) => ({ grain: TILES[h % TILES.length], grain2: TILES[(h >>> 8) % TILES.length], depth: 1.7 + ((h >>> 12) % 5) * 0.35, mode: ['cut', 'cut', 'cut', 'carved', 'puffy'][(h >>> 17) % 5], ill: h >>> 3 });
  /** the paint under the pattern: its own material, darker towards the back and the sills */
  function ground(g, v, C, k, o) {
    const dk = lumi(C.base) > 0.12; material(g, v, o.grain, dk ? mix(C.base, '#05070c', 0.5) : mix(C.base, '#ffffff', 0.4), 0.4, k);
    let s = g.createLinearGradient(-10, 0, 150, 0); s.addColorStop(0, alpha(mix(C.base, '#05070c', 0.75), dk ? 0.5 : 0.35)); s.addColorStop(1, alpha(C.base, 0)); g.fillStyle = s; g.fillRect(L, -3, W + 60, v.H + 6);
    if (!v.top) { s = g.createLinearGradient(0, 30, 0, HS); s.addColorStop(0, alpha(C.base, 0)); s.addColorStop(1, alpha(mix(C.base, '#05070c', 0.8), 0.42)); g.fillStyle = s; g.fillRect(L, 30, W + 60, HS - 27); }
  }
  // the small markings: bars, arrows, a target, a warning sign ... each in a 10 x 10 field around 0, 0
  const MARK = [
    (g, c) => { let x = -5; [1, 0.4, 0.7, 1.4, 0.4, 0.9, 0.4, 1.2].forEach((w, i) => { box(g, x, -2.4, w, 4.8, c); x += w + 0.55 + (i % 2) * 0.2; }); }, (g, c) => { [-4, -1, 2].forEach((x) => poly(g, [[x, -2.6], [x + 1.5, -2.6], [x + 3.6, 0], [x + 1.5, 2.6], [x, 2.6], [x + 2.1, 0]], c)); },
    (g, c) => { ring(g, 0, 0, 2.6, c, 0.6); disc(g, 0, 0, 0.8, c); [[-4.4, 0, -1.6, 0], [1.6, 0, 4.4, 0], [0, -4.4, 0, -1.6], [0, 1.6, 0, 4.4]].forEach((p) => line(g, [[p[0], p[1]], [p[2], p[3]]], c, 0.6)); }, (g, c) => { g.save(); line(g, [[0, -3.2], [3.6, 3], [-3.6, 3], [0, -3.2], [3.6, 3]], c, 0.8); box(g, -0.4, -1, 0.8, 2.2, c); disc(g, 0, 2.05, 0.45, c); g.restore(); },
    (g, c) => { for (let i = 0; i < 5; i++) poly(g, [[-4.6 + i * 2, 2.2], [-3.6 + i * 2, 2.2], [-1.8 + i * 2, -2.2], [-2.8 + i * 2, -2.2]], c); }, (g, c) => { for (let i = -2; i < 3; i++) for (let j = -1; j < 2; j++) { box(g, i * 2 - 0.65, j * 2 - 0.17, 1.3, 0.34, c); box(g, i * 2 - 0.17, j * 2 - 0.65, 0.34, 1.3, c); } },
    (g, c) => { [-3.4, 0, 3.4].forEach((x) => star(g, x, 0, 1.7, c, 5, 0.42, -Math.PI / 2)); }, (g, c) => { box(g, -5, -2.4, 10, 0.6, c); box(g, -5, -0.9, 7, 0.6, c); box(g, -5, 0.6, 8.6, 0.6, c); box(g, -5, 2.1, 4, 0.6, c); disc(g, 3.7, 2.4, 0.7, c); },
  ];
  /** small text along the car, as wide as max at most */
  const label = (g, v, s, x, y, h, c, max, rot, edge) => { g.save(); g.translate(x, y); if (v.top) { g.scale(1, -1); if (rot) g.rotate(-Math.PI / 2); } else if (v.mir) g.scale(-1, 1); g.font = `italic 900 ${h}px "Arial Black", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(s).width; if (w > max) g.scale(max / w, max / w); g.lineJoin = 'round'; g.lineWidth = h * (h < 6 ? 0.14 : 0.24); g.strokeStyle = lumi(c) > 0.4 ? '#0b0e15' : '#f8fafc'; g.strokeText(s, 0, 0); g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); };
  /* ---- the graphics kits: every design wears one of these over its pattern. (g, v, c) with c: { ink, acc, soft, deep, R } - clear of the doors and the logos ---- */
  const both = (g, v, f) => { f(g, 1); g.save(); g.translate(0, HT); g.scale(1, -1); f(g, -1); g.restore(); }; // both halves of the roof picture (y 0 = the edge)
  const curve = (g, p, c, w) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 6) g.bezierCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]); g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); };
  const KITS = [
    (g, v, c) => { // race: chequered strips and slashes
      if (v.top) both(g, v, (q) => { for (let i = 0; i < 15; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) box(q, 126 + i * 3.4, 5 + j * 3.4 + i * 0.28, 3.4, 3.4, c.ink); [[42, 5], [49, 3], [54.5, 1.6]].forEach(([x, w]) => poly(q, [[x, 7], [x + w, 7], [x + w + 7, 19], [x + 7, 19]], c.acc)); });
      else { for (let i = 0; i < 20; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) box(g, 58 + i * 3, 51 + j * 2.6, 3, 2.6, i < 14 ? c.ink : c.acc); [[134, 5, c.acc], [141.5, 3, c.ink], [147, 1.6, c.acc]].forEach(([x, w, k]) => poly(g, [[x + 6, 16], [x + w + 6, 16], [x + w, 30], [x, 30]], k)); } },
    (g, v, c) => { // tech: traces, brackets and a data block
      const br = (q, x, y, w, h) => [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]].forEach(([a, b, i, j]) => line(q, [[x + a + i * 5, y + b], [x + a, y + b], [x + a, y + b + j * 4]], c.acc, 0.9)), tr = (q, x, y, d) => { [0, 2.4, 4.8].forEach((o, i) => { line(q, [[x, y + o], [x + 12 + i * 3, y + o], [x + 17 + i * 3, y + o + d * 5], [x + 34 - i * 4, y + o + d * 5]], i === 1 ? c.acc : c.ink, 0.7); disc(q, x + 34 - i * 4, y + o + d * 5, 1, i === 1 ? c.acc : c.ink); }); };
      if (v.top) both(g, v, (q) => { tr(q, 128, 6, 1); br(q, 42, 9, 50, 34); for (let i = 0; i < 6; i++) box(q, 168 + (i % 3) * 3, 20 + (i > 2 ? 3 : 0), 2, 2, i % 2 ? c.acc : c.ink); }); else { br(g, 66, 26.5, 60, 19.5); tr(g, 132, 14, 1); for (let i = 0; i < 9; i++) box(g, 40 + (i % 3) * 2.6, 14 + Math.floor(i / 3) * 2.6, 1.8, 1.8, i % 2 ? c.acc : c.ink); } },
    (g, v, c) => { // street: stickers, spray and scribbles
      const spray = (q, x, y, r, k) => { for (let i = 0; i < 46; i++) { const a = c.R() * TAU, d = r * Math.sqrt(c.R()); disc(q, x + Math.cos(a) * d, y + Math.sin(a) * d, 0.25 + c.R() * 0.6, k); } }, stk = (q, x, y, k) => { q.save(); q.translate(x, y); q.rotate((c.R() - 0.5) * 0.8); if (k === 0) { disc(q, 0, 0, 4.4, c.ink); disc(q, 0, 0, 3.7, c.acc); star(q, 0, 0, 2.6, c.ink, 5, 0.42, -1.57); } else if (k === 1) { box(q, -5.4, -2.8, 10.8, 5.6, c.ink); box(q, -4.8, -2.2, 9.6, 4.4, c.deep); for (let i = 0; i < 4; i++) box(q, -3.9 + i * 2.1, -1.1, 1.3, 2.2, c.ink); } else { poly(q, [[0, -4.4], [4.6, 3.4], [-4.6, 3.4]], c.ink); poly(q, [[0, -2.7], [3.1, 2.5], [-3.1, 2.5]], c.acc); } q.restore(); }, crown = (q, x, y) => line(q, [[x - 5, y + 3], [x - 5.6, y - 3], [x - 2.4, y], [x, y - 4], [x + 2.4, y], [x + 5.6, y - 3], [x + 5, y + 3], [x - 5, y + 3]], c.ink, 1, 'round');
      if (v.top) both(g, v, (q, m) => { spray(q, 134, 12, 9, c.acc); stk(q, 146, 12, m > 0 ? 0 : 1); stk(q, 160, 14, m > 0 ? 2 : 0); crown(q, 176, 21); spray(q, 48, 12, 7, c.ink); stk(q, 58, 11, m > 0 ? 1 : 2); }); else { spray(g, 140, 22, 9, c.acc); stk(g, 146, 21, 0); stk(g, 51, 18, 2); crown(g, 133, 17); line(g, [[64, 49], [70, 46.5], [74, 50], [81, 46.5], [86, 50], [94, 47], [100, 50], [112, 47.5]], c.acc, 1.2, 'round'); } },
    (g, v, c) => { // stencil: tallies, warnings and recognition stripes
      if (v.top) both(g, v, (q) => { [0, 1, 2].forEach((i) => box(q, 40 + i * 6, -3, 3.6, 25, i % 2 ? c.ink : c.acc)); for (let i = 0; i < 5; i++) box(q, 130 + i * 2.6, 9, 1, 6, c.ink); line(q, [[128.4, 14.4], [142.6, 9.6]], c.ink, 1); label(q, v, 'NO STEP', 153, 15, 3.6, c.ink, 30, false, c.deep); line(q, [[142, 18.4], [165, 19.8]], c.ink, 0.6); });
      else { [0, 1, 2].forEach((i) => box(g, 128 + i * 4.4, -3, 2.6, 26, i % 2 ? c.ink : c.acc)); for (let i = 0; i < 5; i++) box(g, 40 + i * 2.4, 15, 1, 5.4, c.ink); line(g, [[38.6, 19.6], [51.6, 15.6]], c.ink, 1); poly(g, [[66, 45], [70, 51], [62, 51]], c.acc); label(g, v, 'JACK', 78, 48.6, 3.2, c.ink, 20, false, c.deep); } },
    (g, v, c) => { // retro: a triple coachline along the whole car
      if (v.top) both(g, v, (q) => [[0, 1.8, c.acc], [3, 1, c.ink], [5.2, 0.5, c.ink]].forEach(([o, w, k]) => { curve(q, [L, 6 + o, 40, 6 + o, 70, 7 + o, 104, 9 + o, 134, 11 + o, 160, 14 + o, 178, 22 + o, 186, 26 + o, 192, 34 + o, 194, 46 + o], k, w); }));
      else [[0, 1.8, c.acc], [3, 1, c.ink], [5.2, 0.5, c.ink]].forEach(([o, w, k]) => curve(g, [L, 12 + o, 30, 12 + o, 48, 14 + o, 62, 22 + o * 0.8, 78, 26 + o * 0.5, 112, 25 + o * 0.5, 126, 21 + o * 0.7, 150, 14 + o, 180, 15 + o, 206, 20 + o], k, w)); },
    (g, v, c) => { // aero: louvres and gills
      const lou = (q, x, y, n, w, h, d) => { for (let i = 0; i < n; i++) { const X = x + i * d; poly(q, [[X, y], [X + w, y], [X + w - 2.4, y + h], [X - 2.4, y + h]], c.deep); line(q, [[X + w, y], [X + w - 2.4, y + h]], c.ink, 0.55); } };
      if (v.top) both(g, v, (q) => { lou(q, 134, 9, 6, 3.4, 11, 5.4); lou(q, 44, 8, 4, 2.6, 8, 4.4); line(q, [[126, 23], [172, 27]], c.acc, 1.3); line(q, [[130, 25.4], [168, 28.6]], c.acc, 0.6); }); else { lou(g, 133, 15, 5, 2.4, 13, 4); lou(g, 40, 13, 4, 2, 8, 3.6); line(g, [[62, 48.8], [118, 48.8], [123, 45.5]], c.acc, 1.3); [0, 1, 2].forEach((i) => poly(g, [[70 + i * 6, 50.6], [73 + i * 6, 50.6], [75.4 + i * 6, 53], [73 + i * 6, 55.4], [70 + i * 6, 55.4], [72.4 + i * 6, 53]], c.ink)); } },
    (g, v, c) => { // scrolls: hand-painted pinstriping
      const scr = (q, x, y, z, m) => { q.save(); q.translate(x, y); q.scale(z * m, z); [[c.acc, 1.1, 0], [c.ink, 0.6, 1.6]].forEach(([k, w, o]) => { curve(q, [-20, 6 - o, -10, -4 - o, 2, -7 - o, 9, -2 - o, 14, 2 - o, 10, 7 - o, 6, 4 - o, 3, 2 - o, 6, -1 - o, 8, 1 - o], k, w); curve(q, [-8, -1 - o, 0, 5 - o, 10, 10 - o, 22, 5 + o, 27, 2 + o, 25, -3 + o, 21, -1 + o], k, w); }); [[-21, 6], [21, -1.4], [0, -8.6]].forEach(([a, b]) => { disc(q, a, b, 1.1, c.acc); }); poly(q, [[24, 7], [27, 5], [30, 7], [27, 9]], c.ink); q.restore(); };
      if (v.top) both(g, v, (q) => { scr(q, 150, 15, 0.95, 1); scr(q, 60, 13, 0.8, -1); }); else { scr(g, 145, 19, 0.62, 1); scr(g, 50, 17, 0.5, -1); curve(g, [66, 50, 80, 46.6, 94, 53, 108, 49, 112, 47.6, 116, 47.6, 120, 50], c.acc, 0.9); curve(g, [66, 51.6, 80, 48.2, 94, 54.6, 108, 50.6, 112, 49.2, 116, 49.2, 120, 51.6], c.ink, 0.5); } },
    (g, v, c) => { // hi-vis: hatched bands at the nose, the tail and the sills
      const hz = (q, x, y, w, h, d) => { q.save(); q.beginPath(); q.rect(x, y, w, h); q.clip(); box(q, x, y, w, h, c.deep); for (let i = -h; i < w + h; i += d * 2) poly(q, [[x + i, y + h], [x + i + d, y + h], [x + i + d + h, y], [x + i + h, y]], c.acc); q.restore(); line(q, [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], c.ink, 0.6); };
      if (v.top) both(g, v, (q) => { hz(q, 128, 6, 44, 5.4, 4); hz(q, 40, 6, 24, 5, 3.4); [0, 1, 2].forEach((i) => poly(q, [[132 + i * 6, 15], [135 + i * 6, 15], [138 + i * 6, 18.5], [135 + i * 6, 22], [132 + i * 6, 22], [135 + i * 6, 18.5]], c.ink)); }); else { hz(g, 62, 50, 58, 4.4, 3.2); hz(g, 132, 14, 24, 4, 3); hz(g, 38, 13, 14, 4, 3); } },
  ];
  /** The stripes round the wheel arches, and the design's kit. */
  function kit(g, v, C, seed) {
    const R = rng(seed + 11), dk = lumi(C.base) > 0.22, ink = dist(C.white, C.base) > dist(C.black, C.base) ? C.white : C.black, acc = dist(C.acc, C.base) > 70 && dist(C.acc, ink) > 60 ? C.acc : [C.pale, C.deep, C.dark, C.light].slice().sort((a, b) => dist(b, C.base) - dist(a, C.base))[0], c = { ink, acc, soft: alpha(mix(C.base, dk ? '#05070c' : '#ffffff', 0.8), 0.5), deep: mix(C.base, '#05070c', dk ? 0.72 : 0.5), R };
    if (!v.top) [[28, 50], [155, 50]].forEach(([x, y]) => { [[26.5, 1.5, acc], [28.8, 0.6, ink]].forEach(([r, w, k]) => { g.beginPath(); g.arc(x, y, r, Math.PI * 1.03, Math.PI * 1.97); g.strokeStyle = k; g.lineWidth = w; g.stroke(); }); for (let i = 0; i < 9; i++) { const a = Math.PI * (1.12 + i * 0.095); disc(g, x + Math.cos(a) * 31, y + Math.sin(a) * 31, 0.5, c.soft); } });
    g.save(); g.shadowColor = 'rgba(4,6,12,.55)'; g.shadowBlur = 5; g.shadowOffsetX = -3; g.shadowOffsetY = 3; KITS[(seed >>> 6) % KITS.length](g, v, c); g.restore();
  }
  /** the last layer: panel lines, rivets, markings, and whose car it is */
  function finishing(g, v, C, seed, words, team, low) {
    kit(g, v, C, seed);
    const R = rng(seed), ink = dist(C.white, C.base) > dist(C.black, C.base) ? C.white : C.black, soft = alpha(mix(C.base, lumi(C.base) > 0.22 ? '#05070c' : '#ffffff', 0.8), 0.5), at = (x, y, z, i, c, a) => { g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(z * (v.mir ? -1 : 1), z); MARK[i % MARK.length](g, c); g.restore(); }, a = Math.floor(R() * 8), b = a + 1 + Math.floor(R() * 7);
    if (v.top) {
      const m = HT / 2, d = 30 + R() * 8; [-1, 1].forEach((q) => { line(g, [[128, m + q * d], [176, m + q * (d - 7)], [196, m + q * (d - 13)]], soft, 0.7); line(g, [[131, m + q * (d + 2.2)], [176, m + q * (d - 4.6)]], ink, 0.45); line(g, [[40, m + q * 34], [102, m + q * 31]], soft, 0.7); [40, 71, 102].forEach((x) => disc(g, x, m + q * (34 - (x - 40) * 0.048), 0.8, soft)); [134, 172].forEach((x) => disc(g, x, m + q * (d + 5), 0.8, soft)); });
      at(182, m + 23, 0.75, a, ink, 0.85); at(182, m - 23, 0.75, b, ink, 0.85); at(37, m + 26, 0.7, b, ink, 0.8); at(37, m - 26, 0.7, a, ink, 0.8);
      if (words[1] && !team) label(g, v, words[1], 91, m, 5, ink, 46, true, ink === C.white ? C.black : C.white);
    } else {
      line(g, [[63, 8], [60, 34], [64, 52]], soft, 0.6); line(g, [[128, 24], [130, 40], [126, 52]], soft, 0.6); line(g, [[58, 27.5], [140, 24.5], [184, 27]], soft, 0.6); line(g, [[58, 29], [140, 26], [170, 28]], ink, 0.35); [66, 92, 124].forEach((x) => disc(g, x, 50.5, 0.65, soft));
      at(137, 34, 0.75, a, ink, 0.85); at(50, 27, 0.7, b, ink, 0.8); if (words[0]) label(g, v, words[0], team ? 97 : 97, team || low ? 60 : 38, team || low ? 4.4 : 7, ink, 54, false, ink === C.white ? C.black : C.white);
    }
  }
  /* ---- team decals: one for every club there is, or ever will be -----
     Always built the same way: the club's logo on the roof, the bonnet and both sides, over a pattern only this club has. The pattern,
     its cut, its trim and its colourway come from the club's name, the colours from the logo. Never from the side or the event. */
  const TEAM = new Map(), INK = '#0d1017', SNOW = '#f5f7fb', logoOf = (t) => { const F = t.nation && global.RLFlags && global.RLFlags.url(t.tag), G = global.RL_LOGOS || {}; return F || G[t.logoKey] || G[t.side ? t.club : t.name] || null; };
  const chroma = (c) => { const p = rgb(c); return (Math.max(...p) - Math.min(...p)) / 255; };
  const clubKey = (n) => { const a = String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s*\([^)]*team\)$/, ''), b = a.replace(/\b(team|esports?|e-sports|gaming|club)\b/g, '').replace(/[^\p{L}\p{N}]/gu, ''); return b || a.trim(); };
  // the known clubs' colours (for logos in black and white): one per club, whatever season's data it comes from
  let brand = null; const brandOf = (k) => { if (!brand) { brand = new Map(); const put = (n, c) => { const q = clubKey(n); if (/^#[0-9a-f]{6}$/i.test(c || '') && !/^#1f8bff$/i.test(c) && !brand.has(q)) brand.set(q, c); }; (api.brands || []).forEach((x) => put(x[0], x[2])); [global.RL_DATA27, global.RL_DATA].concat((global.RL_HIST || {}).seasons || []).forEach((d) => ((d && d.teams) || []).forEach((t) => put(t.logoKey || t.name, t.color))); } return brand.get(k); };
  // real clubs whose own colours are better known than what can be read from a small logo: main, second (w: on a white car)
  const KIT = new Map(`Real Madrid febe10 1e3a8a w;Bayern Munich dc052d 0066b2;Manchester United da291c fbe122;Liverpool FC c8102e 00b2a9;Chelsea FC 034694 dba111;Arsenal FC ef0107 f5f7fb;Tottenham Hotspur 132257 132257 w;Newcastle United 1a1c22 f5f7fb w;Juventus 111318 f5f7fb w;Inter Milan 0068a8 0d1017;AC Milan fb090b 0d1017;SSC Napoli 12a0d7 f5f7fb;Borussia Dortmund fde100 0d1017;Atlético Madrid cb3524 f5f7fb;Athletic Club ee2523 f5f7fb;SL Benfica e83030 f5f7fb;Feyenoord e2001a 0d1017;Celtic FC 018749 f5f7fb;Olympique Lyonnais 1e40af da291c w;LA Galaxy 00245d ffd200;Inter Miami CF f7b5cd 0d1017;Los Angeles FC c39e6d 0d1017;Seattle Sounders 5d9741 005595;Atlanta United 80000a a19060;Club América fbe122 1b2a6b;Tigres UANL fcb514 0055a4;Chivas Guadalajara cd1f2d 1b2a6b w;CF Monterrey 1e3a8a f5f7fb;Kansas City Chiefs e31837 ffb81c;Green Bay Packers 203731 ffb612;San Francisco 49ers aa0000 b3995d;New England Patriots 002244 c60c30;Pittsburgh Steelers ffb612 0d1017;New York Yankees 0c2340 f5f7fb;Los Angeles Dodgers 005a9c f5f7fb;Chicago Cubs 0e3386 cc3433;Boston Red Sox bd3039 0c2340;Toronto Maple Leafs 00205b f5f7fb;Montréal Canadiens af1e2d 192168;Edmonton Oilers ff4c00 041e42;Boca Juniors 0a3a82 fcd116;SE Palmeiras 006437 f5f7fb;Colo-Colo 111318 111318 w;Club Nacional 1e3a8a d71920 w;Atlético Nacional 00843d f5f7fb;Millonarios 1d4ed8 f5f7fb;Universitario 8f1d2c e2c9a0;Alianza Lima 1e3a8a f5f7fb;Al Ahly d71920 d4a531;Zamalek d71920 d71920 w;Al Hilal 1d4ed8 f5f7fb;Al Nassr fde047 1d4ed8;Al Ittihad fbbf24 0d1017;Wydad AC dc2626 f5f7fb;Raja Casablanca 16a34a f5f7fb;Melbourne Victory 0b2a5b f5f7fb;Sydney FC 38bdf8 0b2a5b;Western Sydney Wanderers dc2626 0d1017;Wellington Phoenix fbbf24 0d1017;Jeonbuk Hyundai Motors 16a34a fbbf24;Kaizer Chiefs fbbf24 0d1017;Orlando Pirates 111318 f5f7fb w;Mamelodi Sundowns facc15 1d4ed8;FC Barcelona a50044 004d98;PSG Esports 0a2a5e da291c;Galatasaray Esports a90432 fdb912;Flamengo Esports c8102e 0d1017;Team Vitality f5e000 0d1017;Natus Vincere ffe500 0d1017;Fnatic ff5900 0d1017;G2 Esports ee3d23 0d1017;Manchester City Esports 6cabdd 1c2c5b;Wolves Esports fdb913 0d1017;OpTic Gaming 9bc93c 0d1017;Team Liquid 0a2240 7cc4ff;Cloud9 00aeef f5f7fb;Spacestation Gaming f8b620 0d1017;Dignitas ffd21f 0d1017;NRG f43f1f 0d1017`.split(';').map((x) => { const m = x.match(/^(.*?) ([0-9a-f]{6}) ([0-9a-f]{6})( w)?$/); return [clubKey(m[1]), { main: '#' + m[2], two: '#' + m[3], way: m[4] ? 'light' : null }]; }));
  // words in a name that ask for a pattern
  const WORDS = [[/dragon|wyvern|drake/, 'Dragonhide,Plated'], [/shark|orca|whale/, 'Great White,Night Hunter,High Tide'], [/lion|tiger|panther|puma|jaguar|bengal|leopard|cougar/, 'Clawed,Double Swipe,Tigershift,Leopard'], [/wolf|wolves|bear|raptor|hound|fox/, 'Clawed,Double Swipe'], [/falcon|eagle|raven|hawk|owl|bird|duck|phoenix|wing/, 'Featherweight,Black Falcon'], [/fire|flame|ember|blaze|inferno/, 'Hot Start,Cold Burn,Molten'], [/storm|thunder|bolt|lightning|volt|charge/, 'Overcharge,Storm Front,Thunderhead'], [/pirate|skull|buccaneer|raider|bandit/, 'Little Pirates'], [/star|cosmic|nova|galaxy|astral|comet|meteor/, 'Star Shower,Meteor Shower,Star Rain,Deep Space'], [/ice|frost|frozen|polar|snow|avalanche|winter/, 'Ice Pick,First Snow'], [/king|royal|monarch|crown|knight/, 'Royal'], [/rocket/, 'Lift Off'], [/ninja|samurai|ronin|blade/, 'Falling Apart,Broken Glass'], [/wave|tide|ocean|sea|river/, 'High Tide,Old Sea,Slipstream'], [/panda/, 'Panda Lunch'], [/bee|hornet|wasp/, 'Hive,Honey Trail'], [/spider|web/, 'Spinneret,Caught'], [/koi|fish/, 'Koi Pond'], [/ghost|phantom|spirit/, 'Haunted'], [/pixel|arcade|retro/, 'Low Res,Falling Blocks']];
  const LOUD = new Set('number pow tag flagband face eyes skull shark mandala print code'.split(' ')), OUT = new Set(['Captain Star', 'Bullseye', 'Pirates', 'Ringed Planet']), POOL = LIST.slice(0, OLD).map((x, i) => i).filter((i) => !LOUD.has(LIST[i][1]) && !OUT.has(LIST[i][0]));
  /** Everything about a club's decal that comes from its name. */
  function design(key, not) {
    const R = rng(hash('team decal:' + key)), at = (a) => a[Math.floor(R() * a.length)], w = (not ? [] : WORDS).filter((x) => x[0].test(key)).flatMap((x) => x[1].split(',')).map((n) => LIST.findIndex((x) => x[0] === n)).filter((i) => i >= 0), i = w.length ? at(w) : at(not ? POOL.filter((j) => !not.includes(LIST[j][1])) : POOL), src = LIST[i], o = Object.assign({}, src[2]);
    const z = 0.8 + R() * 0.55; ['r', 'w', 'step'].forEach((k) => { if (typeof o[k] === 'number') o[k] *= z; }); if (typeof o.n === 'number') o.n = Math.max(2, Math.round(o.n * (0.8 + R() * 0.5))); if (typeof o.s === 'number') o.s = src[1] === 'halftone' ? o.s * z : Math.floor(R() * 9999);
    const roll = R(), cut = Math.floor(R() * 6), trim = Math.floor(R() * 12), way = roll < 0.66 ? 'main' : roll < 0.88 ? 'dark' : 'light', seed = Math.floor(R() * 1e9), slant = -34 + R() * 68, swap = R() < 0.4;
    return { i, kind: src[1], name: src[0], o, cut, trim, way, seed, slant, swap, edge: 84 + R() * 34, fin: at(['g', 'g', 'm', 'c', 'p']), sx: 1.12 + R() * 0.3, dx: (R() - 0.5) * 24 };
  }
  function teamColours(E) { // the club's own palette, in the same roles the patterns use
    const D = E.d, main = E.main, two = E.two, ok = (c, b, n) => dist(c, b) >= n, far = (b, l) => l.find((c) => c && ok(c, b, 105)) || (lumi(b) > 0.4 ? INK : SNOW); let way = E.way || D.way; if (lumi(main) < 0.035) way = E.way || 'dark'; else if (lumi(main) > 0.86 && chroma(main) < 0.3 && !E.way) way = D.seed % 2 ? 'light' : 'dark';
    // every tone is one of the club's colours, or a shade of one: black and white only where nothing else can be read
    let C; const T2 = two && chroma(two) > 0.2 ? two : null;
    if (way === 'main') { const b = main, dk = mix(b, INK, 0.74), lt = mix(b, SNOW, 0.86); C = { base: b, acc: far(b, [two, lt, dk]), white: far(b, D.swap ? [T2, lt, dk] : [lt, T2, dk]), black: far(b, D.swap ? [dk, T2, lt] : [T2, dk, lt]), light: mix(b, SNOW, 0.34), pale: mix(b, SNOW, 0.66), dark: mix(b, INK, 0.38), deep: mix(b, INK, 0.6) }; if (lumi(b) < 0.12) { C.dark = mix(b, SNOW, 0.2); C.deep = mix(b, SNOW, 0.12); } }
    else if (way === 'dark') { const m = lumi(main) < 0.12 ? mix(main, SNOW, 0.3) : main, b = mix(INK, main, 0.16); C = { base: b, acc: far(b, [T2, mix(m, SNOW, 0.6), SNOW]), white: m, black: far(b, [D.swap ? T2 : null, mix(m, SNOW, 0.35), SNOW]), light: mix(b, m, 0.8), pale: mix(m, SNOW, 0.35), dark: mix(b, m, 0.55), deep: mix(b, m, 0.36) }; }
    else { const m = lumi(main) > 0.7 ? mix(main, INK, 0.3) : main, b = mix(SNOW, main, 0.1); C = { base: b, acc: far(b, [T2, mix(m, INK, 0.45), INK]), white: m, black: far(b, [D.swap ? T2 : null, mix(m, INK, 0.3), INK]), light: mix(b, m, 0.55), pale: mix(b, m, 0.32), dark: mix(m, INK, 0.2), deep: mix(m, INK, 0.42) }; }
    return C;
  }
  /** What a logo is made of: its main colour and the one that goes with it. */
  function tones(img, want) {
    const N = 44, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, bin = new Map(); let sum = 0, lum = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 150) continue; const k = (d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | d[i + 2] >> 5, b = bin.get(k) || bin.set(k, [0, 0, 0, 0]).get(k); b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2]; sum++; lum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; }
    const l = [...bin.values()].map((b) => ({ n: b[0] / sum, c: '#' + [1, 2, 3].map((k) => Math.round(b[k] / b[0]).toString(16).padStart(2, '0')).join('') })).filter((x) => x.n > 0.025);
    const near = want && l.filter((x) => dist(x.c, want) < 95).sort((a, b) => b.n - a.n)[0], main = near || l.slice().sort((a, b) => b.n * (0.06 + chroma(b.c)) - a.n * (0.06 + chroma(a.c)))[0]; if (!main) return null;
    const two = l.filter((x) => dist(x.c, main.c) > 105).sort((a, b) => b.n * (0.35 + chroma(b.c)) - a.n * (0.35 + chroma(a.c)))[0]; return { main: main.c, two: two && two.c, lum: lum / sum, flat: l.filter((x) => dist(x.c, main.c) > 75).reduce((n, x) => n + x.n, 0) < 0.1 };
  }
  /** The logo as a sticker: with an edge around it, so it stands out on any pattern. */
  function sticker(E) {
    if (!E.own) E.own = E.main;
    const N = 512, m = 42, cv = document.createElement('canvas'), art = document.createElement('canvas'); cv.width = cv.height = art.width = art.height = N; const a = art.getContext('2d'), g = cv.getContext('2d'); let lum = E.lum;
    if (E.img) { const w = E.img.naturalWidth || 1, h = E.img.naturalHeight || 1, k = (N - m * 2) / Math.max(w, h); a.imageSmoothingQuality = 'high'; a.drawImage(E.img, N / 2 - w * k / 2, N / 2 - h * k / 2, w * k, h * k); }
    else { const s = String(E.name && E.name.length < 5 ? E.name : E.tag || E.name || '?').slice(0, 5).toUpperCase(); E.flat = true; a.font = '900 italic 240px "Barlow Condensed", Impact, sans-serif'; const q = Math.min(1.6, (N - m * 2.6) / a.measureText(s).width); a.translate(N / 2, N / 2); a.scale(q, q); a.textAlign = 'center'; a.textBaseline = 'middle'; a.fillStyle = E.own; a.fillText(s, 0, 6); lum = lumi(E.own); }
    const under = teamColours(E).base; if (E.flat && dist(E.own, under) < 90) { a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-in'; a.fillStyle = lumi(under) > 0.42 ? INK : SNOW; a.fillRect(0, 0, N, N); lum = lumi(under) > 0.42 ? 0 : 1; } // a one-colour logo on a car of that colour: in black or white
    const sil = document.createElement('canvas'); sil.width = sil.height = N; const q = sil.getContext('2d'); q.drawImage(art, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = lum > 0.42 ? INK : SNOW; q.fillRect(0, 0, N, N);
    for (let i = 0; i < 24; i++) g.drawImage(sil, Math.cos(i / 24 * TAU) * 14, Math.sin(i / 24 * TAU) * 14);
    if (!/^nation /.test(E.key)) { const T2 = 64, z = document.createElement('canvas'); z.width = z.height = T2; const y = z.getContext('2d', { willReadFrequently: true }); y.drawImage(art, 0, 0, T2, T2); const d = y.getImageData(0, 0, T2, T2).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) n++; if (n / (T2 * T2) < 0.48) { q.fillStyle = lumi(under) > 0.3 ? mix(under, INK, 0.75) : mix(under, SNOW, 0.8); q.fillRect(0, 0, N, N); E.ghost = sil; } } // (the big faint logo; a full shape would only be a blot)
    const block = document.createElement('canvas'); block.width = block.height = N; const u = block.getContext('2d'); u.drawImage(cv, 0, 0); const face = document.createElement('canvas'); face.width = face.height = N; const z = face.getContext('2d'); z.drawImage(cv, 0, 0); z.drawImage(art, 0, 0); // (the badge: its edge in the logo's darker shade, then the face with a lit rim)
    u.globalCompositeOperation = 'source-in'; u.fillStyle = lum > 0.42 ? mix(under, '#ffffff', 0.32) : mix(E.own, INK, 0.55); u.fillRect(0, 0, N, N); g.clearRect(0, 0, N, N); for (let i = 17; i > 0; i--) { if (i === 5) { u.fillStyle = lum > 0.42 ? mix(under, '#ffffff', 0.55) : mix(E.own, INK, 0.3); u.fillRect(0, 0, N, N); } g.drawImage(block, -i * 0.72, i); }
    z.globalCompositeOperation = 'source-atop'; const sh = z.createLinearGradient(N, 0, 0, N); sh.addColorStop(0, 'rgba(255,255,255,.3)'); sh.addColorStop(0.42, 'rgba(255,255,255,.04)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(5,7,12,.24)'); z.fillStyle = sh; z.fillRect(0, 0, N, N); g.drawImage(face, 0, 0); return cv;
  }
  /** The decal of a club: an id that works wherever a decal's number does. t: { name, logoKey, tag, color, nation, side, club }. */
  function team(t, n) { const id = homeId(t); return id && n > 1 ? kitId(id, n) : id; }
  /* The three decals of a club. 1 home: the one above. 2 away and 3 third: patterns of their own, on a body in another of the club's
     colours, so the three are easy to tell apart. They are worked out once the logo is there. */
  function kitId(id, n) {
    const kid = id + '@' + n; if (TEAM.has(kid)) return kid; const H = TEAM.get(id), not = [H.d.kind]; if (n === 3) not.push(TEAM.get(kitId(id, 2)).d.kind);
    TEAM.set(kid, { id: kid, home: id, kit: n, key: H.key, name: H.name, tag: H.tag, src: H.src, d: design(H.key + '|kit ' + n, not), main: H.main, two: null, lum: 0.5, img: null, done: H.done && !H.src, wait: H.wait }); return kid;
  }
  /** the home decal's final colourway (a pattern that leaves too little of the club's colour goes on a car in that colour) */
  function settle(E) { if (E.done && !E.way) { E.way = E.d.way; if (E.way !== 'main' && lumi(E.main) > 0.035 && (lumi(E.main) < 0.86 || chroma(E.main) >= 0.3) && colourShare(E.id) < 0.4) { E.way = 'main'; E.sticker = null; } } }
  function dress(E) {
    const H = TEAM.get(E.home); if (E.set || !H.done) return; E.set = true; settle(H); Object.assign(E, { img: H.img, lum: H.lum, flat: H.flat, own: H.own || H.main, done: true, main: H.main, two: H.two });
    const m = H.main, t = H.two && chroma(H.two) > 0.25 ? H.two : null, grey = chroma(m) < 0.14, used = [teamColours(H).base]; if (E.kit === 3) { const A = TEAM.get(kitId(E.home, 2)); dress(A); used.push(teamColours(A).base); }
    const opts = [['light', m, H.two], ['dark', m, H.two], t && ['main', t, m], ['main', m, H.two], ['main', mix(m, grey ? '#8a94a6' : SNOW, 0.5), m], ['main', mix(m, INK, 0.5), H.two || m]].filter(Boolean), order = E.kit === 2 ? (E.d.seed % 3 ? [0, 1] : [1, 0]) : [], rank = opts.map((o, i) => { const base = teamColours({ d: E.d, main: o[1], two: o[2], way: o[0] }).base, gap = Math.min(...used.map((u) => dist(u, base))); return { o, gap, w: (gap > 105 ? 1000 : gap) + (E.kit === 2 ? (order[0] === i ? 40 : order[1] === i ? 30 : 10 - i) : o[1] === t ? 60 : 20 - i) }; }).sort((a, b) => b.w - a.w)[0].o;
    E.way = rank[0]; E.main = rank[1]; E.two = rank[2]; if (E.way !== 'main' && E.d.cut > 1 && colourShare(E.id) < 0.3) E.d.cut = 0;
  }
  /** Which one a team drives: home on the blue side, away on the orange side - or the third, if away looks too much like the other team's car. */
  function matchKit(t, away, foe) {
    if (!away) return team(t, 1); const a = team(t, 2), f = foe && team(foe, 1); if (!a || !f || !TEAM.get(f).done || !TEAM.get(TEAM.get(a).home).done) return a;
    const b = team(t, 3), col = (id) => { const E = TEAM.get(id); if (E.home) dress(E); else settle(E); return teamColours(E).base; }, x = col(f), da = dist(col(a), x), db = dist(col(b), x); return da < 120 && db > da ? b : a;
  }
  function homeId(t) {
    if (!t || t.mixed || !(t.name || t.club)) return null; const src = logoOf(t), own = t.side ? t.club : t.name, lk = t.logoKey && !/:/.test(t.logoKey) ? t.logoKey : own, key = (t.nation ? 'nation ' : '') + clubKey(lk), id = 'T:' + key + '#' + hash(src || t.tag || '').toString(36); if (TEAM.has(id)) return id;
    const known = brandOf(key), col = known || (/^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '#3b82f6'), E = { id, key, name: own, tag: t.tag, src, d: design(key), main: col, two: null, lum: 0.5, img: null, done: false }; TEAM.set(id, E);
    if (!src) { E.done = true; E.wait = Promise.resolve(); return id; }
    E.wait = new Promise((ok) => { const im = new Image(); im.onload = () => { try { E.img = im; const c = tones(im, chroma(col) > 0.2 ? known : null); if (c) { E.lum = c.lum; E.flat = c.flat; if (chroma(c.main) > 0.14 || (!known && chroma(col) < 0.14)) { E.main = c.main; E.two = c.two; } else E.two = c.main; } } catch (e) { /* its own colour then */ } const kit = KIT.get(key); if (kit) { E.main = kit.main; E.two = kit.two; if (kit.way) E.way = kit.way; } E.done = true; ok(); }; im.onerror = () => { E.done = true; ok(); }; im.src = src; }); return id;
  }
  const isTeam = (i) => typeof i === 'string', TRIMS = [
    () => {}, (g, v, C) => { if (v.top) [-6, 2].forEach((d) => box(g, L, v.mid + d, W + 60, 4, C.acc)); else box(g, L, 55, W + 60, 4, C.acc); },
    (g, v, C) => { if (v.top) poly(g, [[E, -4], [178, -4], [190, HT / 2], [178, HT + 4], [E, HT + 4]], C.acc); else poly(g, [[E, -4], [182, -4], [172, HS + 4], [E, HS + 4]], C.acc); },
    (g, v, C) => { if (v.top) box(g, L, -4, 46, HT + 8, C.black); else poly(g, [[L, -4], [28, -4], [10, HS + 4], [L, HS + 4]], C.black); },
    (g, v, C) => { if (v.top) { box(g, L, -4, W + 60, 11, C.black); box(g, L, HT - 7, W + 60, 11, C.black); } else { box(g, L, 49, W + 60, 20, C.black); box(g, L, 46, W + 60, 2, C.acc); } },
    (g, v, C) => { [[36, 9, C.acc], [50, 4, C.white]].forEach(([x, w, c]) => poly(g, [[x + 16, -4], [x + 16 + w, -4], [x + w - 8, v.H + 4], [x - 8, v.H + 4]], c)); },
    (g, v, C) => { if (v.top) [9, HT - 11].forEach((y) => box(g, L, y, W + 60, 2, C.white)); else { box(g, L, 13, W + 60, 1.6, C.white); box(g, L, 52, W + 60, 1.6, C.white); } },
    (g, v, C) => { if (v.top) { poly(g, [[120, -4], [146, -4], [92, HT + 4], [66, HT + 4]], C.acc); } else poly(g, [[150, -4], [168, -4], [140, HS + 4], [122, HS + 4]], C.acc); },
    (g, v, C) => { [0, 1, 2].forEach((i) => { const x = 196 - i * 10; if (v.top) line(g, [[x - 26, -4], [x, HT / 2], [x - 26, HT + 4]], C.acc, 4); else line(g, [[x - 8, -4], [x - 22, HS + 4]], C.acc, 4); }); },
    (g, v, C) => { for (let x = L; x < E; x += 9) if (v.top) { box(g, x, 5, 5, 3, C.acc); box(g, x, HT - 8, 5, 3, C.acc); } else box(g, x, 54, 5, 3, C.acc); },
    (g, v, C) => { if (v.top) { poly(g, [[L, HT / 2 - 20], [60, HT / 2 - 5], [60, HT / 2 + 5], [L, HT / 2 + 20]], C.white); } else poly(g, [[L, 60], [110, 52], [E, 60], [E, HS + 4], [L, HS + 4]], C.white); },
    (g, v, C) => { if (v.top) { box(g, 24, -4, 5, HT + 8, C.acc); box(g, 176, -4, 5, HT + 8, C.acc); } else { box(g, 24, -4, 5, HS + 8, C.acc); box(g, 176, -4, 5, HS + 8, C.acc); } },
  ];
  /** where the pattern goes: everywhere, or only part of the car (the rest stays plain) */
  function cutTo(g, v, D, just) {
    const x = D.edge, s = D.slant, H = v.H; g.beginPath();
    if (D.cut === 2) { g.moveTo(L, -5); g.lineTo(x + s, -5); if (v.top) { g.lineTo(x, H / 2); g.lineTo(x + s, H + 5); } else g.lineTo(x, H + 5); g.lineTo(L, H + 5); }
    else if (D.cut === 3) { g.moveTo(E, -5); g.lineTo(x + s, -5); if (v.top) { g.lineTo(x, H / 2); g.lineTo(x + s, H + 5); } else g.lineTo(x, H + 5); g.lineTo(E, H + 5); }
    else if (D.cut === 4 && v.top) { g.rect(L, -5, W + 60, 31); g.rect(L, H - 26, W + 60, 31); }
    else if (D.cut === 5) { g.moveTo(L, -5); g.lineTo(x - 26 + s, -5); g.lineTo(x - 26, H + 5); g.lineTo(L, H + 5); g.closePath(); g.moveTo(E, -5); g.lineTo(x + 44 + s, -5); g.lineTo(x + 44, H + 5); g.lineTo(E, H + 5); }
    else g.rect(L, -5, W + 60, H + 10);
    g.closePath(); if (!just) g.clip();
  }
  /** How much of the car (roof and one side) wears the club's colours. */
  function colourShare(id) {
    const E1 = TEAM.get(id), Z = 128, g = document.createElement('canvas'); g.width = g.height = Z; const q = g.getContext('2d', { willReadFrequently: true }); q.drawImage(drawTeam(id, 512, 'plain'), 0, 0, Z, Z); const k = Z / (W + PAD * 2), d = q.getImageData(Math.round(PAD * k), 3, Math.round(W * k), Math.round((HT + HS) * k)).data, hue = (r, g2, b) => { const mx = Math.max(r, g2, b), c = mx - Math.min(r, g2, b); return c < 28 ? null : (mx === r ? ((g2 - b) / c + 6) % 6 : mx === g2 ? (b - r) / c + 2 : (r - g2) / c + 4) * 60; };
    const own = [E1.main, E1.two].filter(Boolean).map((c) => hue(...rgb(c))).filter((h) => h != null); if (!own.length) return 1; let n = 0, all = 0; for (let i = 0; i < d.length; i += 4) { all++; const h = hue(d[i], d[i + 1], d[i + 2]); if (h != null && own.some((o) => { const x = Math.abs(o - h); return Math.min(x, 360 - x) < 22; })) n++; } return n / all;
  }
  function drawTeam(id, px, bare) {
    const E1 = TEAM.get(id); if (bare !== 'plain') { if (E1.home) dress(E1); else settle(E1); }
    const key = id + (E1.done ? '' : '~') + (bare ? '!' + bare : ''); if (!px && cache.has(key)) return cache.get(key);
    const D = E1.d, C = teamColours(E1), cv = px ? scratch || (scratch = document.createElement('canvas')) : document.createElement('canvas'), Z = px || SIZE, k = Z / (W + PAD * 2), o2 = Object.assign(build(hash('built:' + E1.key + (E1.kit || ''))), { stack: D.o }), who = [String(E1.name || '').toUpperCase(), String(E1.tag || E1.name || '').slice(0, 5).toUpperCase()], S = bare ? null : E1.sticker || (E1.done ? E1.sticker = sticker(E1) : null); cv.width = cv.height = Z; const g = cv.getContext('2d'); g.fillStyle = C.base; g.fillRect(0, 0, Z, Z);
    [[0, true, false], [HT + 6, false, false], [HT + HS + 12, false, true]].forEach(([y, top, mir]) => {
      const H = top ? HT : HS, v = { top, mir, H, mid: HT / 2, num: 1, city: '' }; g.save(); g.scale(k, k); g.translate(PAD, y + 3); g.beginPath(); g.rect(L, -2.5, W + PAD * 2, H + 5); g.clip();
      if (bare === 'plain') { g.save(); cutTo(g, v, D); g.translate(100 + D.dx, 0); g.scale(D.sx, 1); g.translate(-100, 0); K[D.kind](g, v, C, D.o, rng(D.seed + (top ? 1 : 2))); g.restore(); g.save(); TRIMS[D.trim](g, v, C); g.restore(); g.restore(); return; } // (only to count the colours)
      ground(g, v, C, k, o2); illusion(g, v, C, o2.ill, D.cut > 1 || !FINE.has(D.kind) ? 0.7 : 0.42); // (the plain part: a quiet second pattern in the paint's own tone)
      const G = !bare && E1.ghost; if (G) (top ? [[150, HT / 2, 118], [42, HT / 2, 92]] : [[44, 34, 84], [160, 34, 70]]).forEach(([x, q, w]) => { g.save(); g.globalAlpha = 0.2; g.translate(x, q); if (top) { g.scale(1, -1); g.rotate(-Math.PI / 2); } else if (mir) g.scale(-1, 1); g.rotate(-0.16); g.drawImage(G, -w / 2, -w / 2, w, w); g.restore(); });
      lay(g, v, C, k, D.kind, (q, C) => { cutTo(q, v, D); q.translate(100 + D.dx, 0); q.scale(D.sx, 1); q.translate(-100, 0); K[D.kind](q, v, C, D.o, rng(D.seed + (top ? 1 : 2))); }, o2);
      if (D.cut > 1) { g.save(); g.lineJoin = 'miter'; cutTo(g, v, D, true); g.strokeStyle = C.acc; g.lineWidth = 2.6; g.stroke(); g.strokeStyle = dist(C.white, C.acc) > 90 ? C.white : C.black; g.lineWidth = 0.7; g.stroke(); g.restore(); }
      lay(g, v, C, k, 'trim', (q) => TRIMS[D.trim](q, v, C), Object.assign({}, o2, { mode: 'cut' })); finishing(g, v, C, D.seed, bare ? [] : who, true);
      if (S) (top ? [[158, HT / 2, 30], [70, HT / 2, 35]] : [[98, 35, 17]]).forEach(([x, q, r]) => { const f = g.createRadialGradient(x, q, r * 0.35, x, q, r); f.addColorStop(0, alpha(C.base, 0.75)); f.addColorStop(1, alpha(C.base, 0)); g.fillStyle = f; g.fillRect(x - r, q - r, r * 2, r * 2); }); // (calm behind the logo)
      if (S) (top ? [[158, HT / 2, 48], [70, HT / 2, 57]] : [[98, 35, 27]]).forEach(([x, q, w]) => { g.save(); g.translate(x, q); if (top) { g.scale(1, -1); g.rotate(-Math.PI / 2); } else if (mir) g.scale(-1, 1); g.imageSmoothingQuality = 'high'; g.shadowColor = 'rgba(4,6,12,.6)'; g.shadowBlur = 2.6 * k; g.shadowOffsetX = LX * 3 * k; g.shadowOffsetY = LY * 3 * k; g.drawImage(S, -w / 2, -w / 2, w, w); g.restore(); });
      g.restore();
    });
    if (px) return cv; if (cache.size > 12) cache.delete(cache.keys().next().value); cache.set(key, cv); return cv;
  }
  /** a decal with colours of its own: the picture in layers, over a body that changes colour from tail to nose */
  function drawFixed(i, num, px, name) {
    const key = ['F', i, num, name || ''].join('|'); if (!px && cache.has(key)) return cache.get(key);
    const F = LIST[i][4], C = F.C, cv = px ? scratch || (scratch = document.createElement('canvas')) : document.createElement('canvas'), Z = px || SIZE, k = Z / (W + PAD * 2), H0 = hash('detail:' + LIST[i][0]), o2 = build(H0), who = [name ? `${num} ${String(name).toUpperCase()}` : `NO. ${num}`, `FX-${String(i - OWN + 1).padStart(2, '0')}`]; cv.width = cv.height = Z; const g = cv.getContext('2d'); g.fillStyle = C.base; g.fillRect(0, 0, Z, Z);
    [[0, true, false], [HT + 6, false, false], [HT + HS + 12, false, true]].forEach(([y, top, mir]) => {
      const H = top ? HT : HS, v = { top, mir, H, mid: HT / 2, num, city: 'RLCS', k }; g.save(); g.scale(k, k); g.translate(PAD, y + 3); g.beginPath(); g.rect(L, -2.5, W + PAD * 2, H + 5); g.clip(); const f = g.createLinearGradient(-5, 0, 205, 0); F.bg.forEach((c, j) => f.addColorStop(j / (F.bg.length - 1), c)); g.fillStyle = f; g.fillRect(L, -3, W + 60, H + 6); material(g, v, o2.grain, lumi(C.base) > 0.12 ? '#05070c' : '#ffffff', 0.1, k); if (!SOFT.has(F.layers[0][0]) && !F.layers.some((x) => /sunset|ranges|marble|gems|dragon|mosaic/.test(x[0]))) illusion(g, v, C, o2.ill, 0.3);
      F.layers.forEach(([kind, o], n) => { const j = i - OWN + 200, R = rng(hash(kind + j + n) + (top ? 1 : 2)); if (SOFT.has(kind)) { g.save(); K[kind](g, v, C, o, R); g.restore(); } else lay(g, v, C, k, kind, (q, C) => K[kind](q, v, C, o, rng(hash(kind + j + n) + (top ? 1 : 2))), Object.assign({ stack: o }, o2)); });
      finishing(g, v, C, H0, who, false, F.layers.some(([kind, o]) => BIG.has(kind) || /^(sunset|spiral|record)$/.test(kind) || o.one)); g.restore();
    });
    if (px) return cv; if (cache.size > 12) cache.delete(cache.keys().next().value); cache.set(key, cv); return cv;
  }
  const uses = (n) => hash('drives the team decal:' + String(n || '').toLowerCase()) % 100 < 20; // who drives it: 20 % of the players (the rest: 60 % colour-changing, 20 % fixed colours, see auto)
  const cache = new Map();
  const SIZE = global.matchMedia && (global.matchMedia('(max-width: 900px)').matches || global.matchMedia('(pointer: coarse)').matches) ? 1024 : 1536; // (sharper where there is memory for it)
  /** The name a city decal carries: the host's, else the league's. */
  const cityOf = (h) => { const n = h && (h.city || String(h.name || '').replace(/,.*$/, '').replace(/\b(RLCS|20\d\d|Major|World Championship|Worlds|Winter|Spring|Fall|Kick-Off|Club|Open|League|Cup|Esports|FIFAe|Nations?)\b/gi, '').trim()) || ''; return (n.length > 2 && n.length < 17 ? n : 'RLCS').toUpperCase(); };
  /** The unrolled picture of decal i for a car: base (side) and team colours, and the player's number. */
  let scratch = null;
  function draw(i, base, team, num, other, host, px, name) {
    if (isTeam(i)) return drawTeam(i, px); if (isFixed(i)) return drawFixed(i, num, px, name);
    const city = cityOf(host), key = [i, base, team, num, other, host ? [host.a, host.b, host.c, city] : '', name || ''].join('|'); if (!px && cache.has(key)) return cache.get(key);
    const [, kind, o] = LIST[i], C = palette(base, team, other, host), cv = px ? scratch || (scratch = document.createElement('canvas')) : document.createElement('canvas'), Z = px || SIZE, k = Z / (W + PAD * 2), H0 = hash('detail:' + LIST[i][0]), o2 = Object.assign(build(H0), { stack: o }), who = [name ? `${num} ${String(name).toUpperCase()}` : `NO. ${num}`, `RL-${String(i + 1).padStart(3, '0')}`]; cv.width = Z; cv.height = Z; const g = cv.getContext('2d'); g.fillStyle = C.base; g.fillRect(0, 0, Z, Z);
    [[0, true, false], [HT + 6, false, false], [HT + HS + 12, false, true]].forEach(([y, top, mir]) => { const H = top ? HT : HS; g.save(); g.scale(k, k); g.translate(PAD, y + 3); g.beginPath(); g.rect(L, -2.5, W + PAD * 2, H + 5); g.clip(); const v = { top, mir, H, mid: HT / 2, num, city }; ground(g, v, C, k, o2); if (!LIST[i][4] || !LIST[i][4].layers.some((x) => /sunset|ranges|marble|gems|dragon|mosaic|feathers|quilt|chrome|holo|nebula|aurora/.test(x[0]))) illusion(g, v, C, o2.ill, FINE.has(kind) ? 0.42 : 0.72); const X = LIST[i][4], list = X ? X.layers : null; if (!list) lay(g, v, C, k, kind, (q, C) => K[kind](q, v, C, o, rng(hash(kind + i) + (top ? 1 : 2))), o2);
      else { v.k = k; list.forEach(([kd, a], n) => { const f = REAL.has(kd) ? inTones(a, C) : a, seed = hash(LIST[i][0] + kd + n) + (top ? 1 : 2); if (SOFT.has(kd)) { g.save(); K[kd](g, v, C, f, rng(seed)); g.restore(); } else lay(g, v, C, k, kd, (q, C) => K[kd](q, v, C, REAL.has(kd) ? inTones(a, C) : a, rng(seed)), Object.assign({}, o2, { stack: a })); }); }
      finishing(g, v, C, H0, who, false, list ? list.some(([kd, a]) => BIG.has(kd) || /^(sunset|spiral|record|guilloche)$/.test(kd) || a.one) : BIG.has(kind) || o.one || o.pair); g.restore(); });
    if (px) return cv; if (cache.size > 12) cache.delete(cache.keys().next().value); cache.set(key, cv); return cv;
  }
  /** Where a point of the paint is in that picture. n: the triangle's normal, p: 0..1 along (forward), across, up. */
  const uv = (side, x, w, h) => { const y = side === 'top' ? w * HT + 3 : (side === 'mir' ? HT + HS + 12 : HT + 6) + 3 + (1 - h) * HS; return [(PAD + x * W) / (W + PAD * 2), y * (1024 / (W + PAD * 2)) / 1024]; };
  /** Every player has a decal of their own (by name); two in one match never share one. */
  function pick(names, teams, sides) {
    const club = (k) => { const t = teams && teams[k]; return t ? matchKit(t, sides && sides[k] === 'B', sides && teams.find((x, j) => x && sides[j] !== sides[k])) : null; }, mine = names.map((n, k) => { const f = global.RLDecals.choice, c = f && f(n); return c === 'team' ? club(k) : c == null || !LIST[c] ? null : c; }), used = new Set(mine.filter((c) => c != null)); // (decals chosen by hand first, see js/app.js)
    return names.map((n, k) => { if (mine[k] != null) return mine[k]; const t = uses(n) ? club(k) : null; if (t) return t; let i = auto(n); while (used.has(i)) i = isFixed(i) ? OWN + (i - OWN + 7) % (LIST.length - OWN) : (i + 37) % OWN; used.add(i); return i; });
  }
  /** Resolves when the logos of these decals are loaded; true if there was something to wait for. */
  /** Resolves when the logos of these clubs are loaded. */
  const ready = (l) => Promise.all(l.map((t) => team(t)).filter(Boolean).map((i) => TEAM.get(i).wait));
  const wait = (l) => { const w = l.filter((i) => isTeam(i) && !(TEAM.get(TEAM.get(i).home) || TEAM.get(i)).done).map((i) => TEAM.get(i).wait); return Promise.all(w).then(() => w.length > 0); };
  /** a player's own decal; a quarter of those not in the team decal have one with fixed colours, 20 % of all players (the first 50 keep their drivers) */
  const auto = (n) => { const q = String(n || '').toLowerCase(), h = hash('fixed colours:' + q); return h % 100 < 13 ? OWN + (h >>> 8) % 50 : h % 100 < 25 ? OWN + 50 + (h >>> 8) % (LIST.length - OWN - 50) : hash('new decals:' + q) % 3 ? hash('decal:' + q) % OLD : OLD + hash('decal:' + q) % (OWN - OLD); }; // (two in three keep one of the first 200)
  const FINISH = { g: [0.2, 0.32], m: [0.05, 0.72], c: [0.62, 0.2], p: [0.38, 0.24] }, RIMS = ['#ffffff', '#ffffff', '#3a3f4a', '#ffd98a', null, '#9fb4cc'];
  const api = global.RLDecals = { ready, matchKit, loaded: (id) => { const E = TEAM.get(id); return !!(E.home ? TEAM.get(E.home) : E).done; }, OWN, isFixed, team, uses, wait, isTeam, brands: null, teamInfo: (id) => { const E = TEAM.get(id); if (E.home) dress(E); else settle(E); const C = teamColours(E); return { kit: E.kit || 1, base: C.base, name: E.name, key: E.key, pattern: E.d.name, design: E.d, cols: [C.base, C.white, C.acc, C.black], main: E.main }; }, bare: (id, px) => drawTeam(id, px, true), colourShare, clubKey, LIST, draw, uv, pick, auto, choice: null, index: (name) => LIST.findIndex((x) => x[0] === name), number: (n) => 1 + hash('no:' + n) % 99, finish: (i) => FINISH[isTeam(i) ? TEAM.get(i).d.fin : LIST[i][3] || 'g'], trim: (i, base, team, other, host) => { if (isTeam(i) || isFixed(i)) return base; /* (the bumpers and sills keep the side's colour) */ const C = palette(base, team, other, host); return C[['black', 'white', 'dark', 'acc', 'light', 'black'][hash('trim:' + LIST[i][0]) % 6]]; }, accent: (base, team, other, host) => palette(base, team, other, host).acc, rim: (n, acc) => { const r = RIMS[hash('rim:' + n) % RIMS.length]; return r || acc; }, UNFOLD: HS / W, thumb: SIZE > 1024 ? 640 : 512 };
})(typeof window !== 'undefined' ? window : globalThis);
(function (global) {
  'use strict';
  const L = 5120, W = 4096, GW = 893, GH = 642, GD = 880, C = 1152, BR = 93, CEIL = 2048;
  const SC = 0.01;
  /* The arena's shape, the same one the physics engine plays on (physics/tools/arenamesh.py): the corners cut at 1152
     and rounded (radius 950, seen from above) where they meet the side and back walls. The wall outline at floor level,
     one end of the field per quadrant, in field coordinates (x along the field, y across), from the middle of a side
     wall round the corner to a goal post. */
  const RV = 950;
  function fillet(p0, v, p1, r, n) {
    const d1 = [v[0] - p0[0], v[1] - p0[1]], l1 = Math.hypot(d1[0], d1[1]), u1 = [d1[0] / l1, d1[1] / l1];
    const d2 = [p1[0] - v[0], p1[1] - v[1]], l2 = Math.hypot(d2[0], d2[1]), u2 = [d2[0] / l2, d2[1] / l2];
    const turn = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]))), t = r * Math.tan(turn / 2);
    const a = [v[0] - u1[0] * t, v[1] - u1[1] * t], b = [v[0] + u2[0] * t, v[1] + u2[1] * t], out = [];
    for (let i = 0; i <= n; i++) { const q = i / n; out.push([(1 - q) * (1 - q) * a[0] + 2 * q * (1 - q) * v[0] + q * q * b[0], (1 - q) * (1 - q) * a[1] + 2 * q * (1 - q) * v[1] + q * q * b[1]]); }
    return out;
  }
  /** One quadrant's wall outline (field coordinates): sx = which end (+1 orange), sy = which side. */
  function wallRun(sx, sy) {
    const P = [[0, sy * W], [sx * (L - C), sy * W], [sx * L, sy * (W - C)], [sx * L, sy * GW]];
    return [P[0]].concat(fillet(P[0], P[1], P[2], RV, 8), fillet(P[1], P[2], P[3], RV, 8), [P[3]]);
  }
  /** The physics engine's own arena mesh (js/phys/arena.js: ramps, corners, back walls, goals), decoded, or null. */
  function physMesh() {
    const b64 = global.RS_ARENA_B64; if (!b64) return null;
    try {
      const bin = atob(b64), buf = new ArrayBuffer(bin.length), u8 = new Uint8Array(buf);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const dv = new DataView(buf), nT = dv.getInt32(0, true), nV = dv.getInt32(4, true);
      return { tris: new Int32Array(buf, 8, nT * 3), verts: new Float32Array(buf, 8 + nT * 12, nV * 3) }; // verts: RocketSim axes (x across, y along, z up) in uu/50
    } catch (e) { return null; }
  }
  const VW = 1100, VH = 820;
  let CAR_VIS = 1.4, BALL_VIS = 1.15; // cars and ball a little larger than life so they read on a broadcast shot (true size for real physics, where contact must look exact)
  // team colours: blue and orange, or the host city's own two colours when the event has one (js/pitch.js sets RLTeamColors)
  let BLUE = '#1f8bff', ORANGE = '#f2542d';
  const syncTeamColors = () => { const t = global.RLTeamColors; BLUE = (t && t.A) || '#1f8bff'; ORANGE = (t && t.B) || '#f2542d'; };
  const REPLAY_PRE = 3.1, REPLAY_POST = 0.45; // seconds of play before / after the goal in a replay

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const lerpAng = (a, b, t) => a + wrap(b - a) * t;
  const ease = (q) => q * q * (3 - 2 * q);
  const sgn = (v) => (v < 0 ? -1 : 1);

  /** '#rrggbb', '#rgb', 'rgb(...)' or 'rgba(...)' → [r, g, b, a] in 0..1 */
  function parseColor(s) {
    if (Array.isArray(s)) return s;
    s = String(s || '#ffffff').trim();
    let m = s.match(/^#([0-9a-f]{3})$/i);
    if (m) { const h = m[1]; return [parseInt(h[0] + h[0], 16) / 255, parseInt(h[1] + h[1], 16) / 255, parseInt(h[2] + h[2], 16) / 255, 1]; }
    m = s.match(/^#([0-9a-f]{6})$/i);
    if (m) { const n = parseInt(m[1], 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1]; }
    m = s.match(/rgba?\(([^)]+)\)/i);
    if (m) { const p = m[1].split(',').map((x) => parseFloat(x)); return [p[0] / 255, p[1] / 255, p[2] / 255, p[3] == null ? 1 : p[3]]; }
    return [1, 1, 1, 1];
  }
  const hexNum = (s) => { const c = parseColor(s); return (Math.round(c[0] * 255) << 16) | (Math.round(c[1] * 255) << 8) | Math.round(c[2] * 255); };

  let support = null;
  /** Can this browser draw the 3D view? (WebGL and three.js both available) */
  function supported() {
    if (support != null) return support;
    try {
      const c = document.createElement('canvas');
      support = !!(global.THREE && (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { support = false; }
    return support;
  }

  /* ================= textures (drawn once on canvases) ================= */
  function canvasTex(T, w, h, draw, opt) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const tx = new T.CanvasTexture(cv);
    tx.encoding = T.sRGBEncoding;
    tx.anisotropy = 4;
    if (opt && opt.repeat) { tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(opt.repeat[0], opt.repeat[1]); }
    return tx;
  }
  /** The turf: mowing stripes, team-tinted halves, white lines, goal boxes, centre circle (in the event's colours). */
  const rgbaOf = (hex, a) => { const n = parseInt(String(hex).replace('#', ''), 16) || 0; return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
  function turfTexture(T, theme, turf) {
    const FL = L + GD;
    return canvasTex(T, 2048, Math.round((2048 * W) / FL), (g, w, h) => {
      const X = (x) => ((x + FL) / (2 * FL)) * w, Y = (y) => ((y + W) / (2 * W)) * h, S = w / (2 * FL);
      g.fillStyle = (turf && turf.base) || '#2b6a34'; g.fillRect(0, 0, w, h);
      if (turf && global.RLStadiums) global.RLStadiums.mow(g, turf.cut, w, h, X, Y, S); // each arena has its own cut
      else for (let k = -6; k < 6; k++) { g.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'; g.fillRect(X(k * 853), 0, 853 * S, h); }
      // team ends: each half glows in its team's colour (blue and orange, or the host city's two colours)
      const tint = g.createLinearGradient(X(-L), 0, X(L), 0);
      tint.addColorStop(0, rgbaOf(BLUE, 0.42)); tint.addColorStop(0.3, rgbaOf(BLUE, 0)); tint.addColorStop(0.7, rgbaOf(ORANGE, 0)); tint.addColorStop(1, rgbaOf(ORANGE, 0.42));
      g.fillStyle = tint; g.fillRect(0, 0, w, h);
      // goal floors, in the team colours
      g.fillStyle = rgbaOf(BLUE, 0.7); g.fillRect(X(-L - GD), Y(-GW), GD * S, 2 * GW * S);
      g.fillStyle = rgbaOf(ORANGE, 0.7); g.fillRect(X(L), Y(-GW), GD * S, 2 * GW * S);
      // a little grain so it reads as turf up close
      for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.strokeStyle = 'rgba(255,255,255,0.78)'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(X(0), Y(-W)); g.lineTo(X(0), Y(W)); g.stroke();
      g.beginPath(); g.arc(X(0), Y(0), 1000 * S, 0, Math.PI * 2); g.stroke();
      if (theme) { g.strokeStyle = theme.c || theme.a; g.lineWidth = 9; g.beginPath(); g.arc(X(0), Y(0), 1000 * S - 12, 0, Math.PI * 2); g.stroke(); }
      g.lineWidth = 5;
      [-1, 1].forEach((s) => {
        g.strokeStyle = rgbaOf(s < 0 ? BLUE : ORANGE, 0.9);
        g.beginPath(); g.moveTo(X(s * L), Y(-1800)); g.lineTo(X(s * (L - 1300)), Y(-1800)); g.lineTo(X(s * (L - 1300)), Y(1800)); g.lineTo(X(s * L), Y(1800)); g.stroke();
        g.beginPath(); g.arc(X(s * (L - 1300)), Y(0), 380 * S, s < 0 ? -Math.PI / 2 : Math.PI / 2, s < 0 ? Math.PI / 2 : Math.PI * 1.5); g.stroke();
      });
      // centre spot and the event / league mark in the circle
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(X(0), Y(0), 7, 0, Math.PI * 2); g.fill();
      g.save(); g.translate(X(0), Y(0)); g.rotate(-Math.PI / 2);
      g.font = '900 italic 110px "Barlow Condensed", "Inter Tight", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = theme ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.14)'; g.fillText(theme && theme.short ? theme.short : 'RLCS', 0, 0);
      g.restore();
    });
  }
  /** Ball: silver panels with dark seams and a lit equator band, like Rocket League's ball. */
  function ballTexture(T) {
    return canvasTex(T, 1024, 512, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#d9dee8'); bg.addColorStop(0.5, '#eef1f6'); bg.addColorStop(1, '#c9cfda');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      // hexagon panels
      const r = 34, dx = r * Math.sqrt(3), dy = r * 1.5;
      g.strokeStyle = 'rgba(40,48,66,0.55)'; g.lineWidth = 3;
      for (let row = -1; row * dy < h + r; row++) for (let col = -1; col * dx < w + dx; col++) {
        const cx = col * dx + (row % 2 ? dx / 2 : 0), cy = row * dy;
        g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.closePath(); g.stroke();
        if ((row * 7 + col * 3) % 5 === 0) { g.fillStyle = 'rgba(120,130,150,0.25)'; g.fill(); }
      }
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(0, h / 2 - 7, w, 14);
      g.fillStyle = 'rgba(80,190,255,0.55)'; g.fillRect(0, h / 2 - 3, w, 6);
    });
  }
  /** Goal net: a fine grid. */
  function netTexture(T, col) {
    return canvasTex(T, 256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = col; g.lineWidth = 3;
      for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
    }, { repeat: [6, 3] });
  }
  /** LED boards around the field: the event or league name on its colours. */
  function boardTexture(T, theme, label) {
    const a = theme ? theme.a : '#1f5bff', b = theme ? theme.b : '#0b1226', c = theme ? theme.c || '#ffffff' : '#ffffff';
    return canvasTex(T, 1024, 64, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, b); gr.addColorStop(0.5, a); gr.addColorStop(1, b);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.font = '900 italic 40px "Barlow Condensed", "Inter Tight", Impact, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = c;
      const txt = String(label || 'ROCKET LEAGUE CHAMPIONSHIP SERIES').toUpperCase();
      for (let x = 10; x < w; x += g.measureText(txt).width + 60) g.fillText(txt, x, h / 2 + 2);
    }, { repeat: [10, 1] });
  }

  /* ================= car model ================= */
  /** An Octane-like car built in uu (forward +x, up +y, right +z), wheels on y = 0. */
  /* ================= cars ================= */
  /* Car classes at Rocket League's real sizes (hitbox length/width/height, hitbox offset, wheel radii and positions, from
     RocketSim, MIT, github.com/ZealanL/RocketSim). Units are uu; x forward, y up, z right; the car's origin sits 17 uu
     above the floor (its rest height). Each class gets an original body design at those proportions. "pick" is how
     often a player gets it, roughly like RLCS (Octane-hitbox cars dominate, then Dominus, Hybrid, Breakout, Merc). */
  const CLASSES = {
    octane: { hb: [120.507, 86.6994, 38.6591], off: [13.8757, 20.755], fw: [51.25, 25.9, 12.5], bw: [-33.75, 29.5, 15] },
    dominus: { hb: [130.427, 85.7799, 33.8], off: [9, 15.75], fw: [50.3, 31.1, 12], bw: [-34.75, 33, 13.5] },
    hybrid: { hb: [129.519, 84.6879, 36.6591], off: [13.8757, 20.755], fw: [51.25, 25.9, 12.5], bw: [-34, 29.5, 15] },
    breakout: { hb: [133.992, 83.021, 32.8], off: [12.5, 11.75], fw: [51.5, 26.67, 13.5], bw: [-35.75, 35, 15] },
    merc: { hb: [123.22, 79.2103, 44.1591], off: [11.3757, 21.505], fw: [51.25, 25.9, 15], bw: [-33.75, 29.5, 15] },
  };
  /* body designs: loft stations [x, half width, bottom, top, squareness] for the body and the cabin (glass), plus extras */
  const DESIGNS = [
    { id: 'octane', cls: 'octane', pick: 46,
      body: [[-47, 34, 15, 41, 3], [-43, 41, 13, 46, 3.2], [-25, 43, 12, 46, 3.2], [8, 43, 12, 44, 3.2], [38, 42, 12, 38, 3], [58, 38, 13, 31, 2.8], [70, 31, 14, 25, 2.5], [75, 22, 16, 21, 2.2]],
      cabin: [[-37, 29, 44, 47, 3], [-28, 32, 45, 59, 3], [-2, 32, 45, 60, 3], [17, 30, 42, 47, 2.8], [26, 25, 39, 40, 2.4]],
      wing: { x: -44, y: 50, w: 70, d: 9, h: 2.5 }, nozzles: [[-47, 28, -9], [-47, 28, 9]] },
    { id: 'fennec', cls: 'octane', pick: 28,
      body: [[-47, 41, 13, 47, 7], [-42, 43, 12, 48, 7], [20, 43, 12, 45, 7], [56, 42, 12, 40, 6], [71, 40, 13, 35, 6], [75, 37, 15, 31, 5]],
      cabin: [[-42, 36, 46, 47, 7], [-37, 38, 46, 61, 7], [10, 38, 45, 61, 7], [28, 35, 40, 45, 6]],
      wing: { x: -44, y: 62, w: 66, d: 7, h: 2 }, nozzles: [[-47, 26, 0]] },
    { id: 'dominus', cls: 'dominus', pick: 12,
      body: [[-57, 38, 11, 34, 3.4], [-50, 42, 10, 38, 3.4], [-10, 43, 9, 36, 3.4], [32, 42, 9, 32, 3.2], [60, 39, 10, 25, 2.8], [74, 33, 12, 19, 2.4]],
      cabin: [[-42, 30, 35, 37, 3], [-32, 32, 36, 49, 3], [-2, 31, 35, 50, 3], [16, 28, 32, 35, 2.6]],
      wing: { x: -53, y: 44, w: 80, d: 11, h: 3 }, nozzles: [[-57, 24, -14], [-57, 24, 14]] },
    { id: 'hybrid', cls: 'hybrid', pick: 6,
      body: [[-51, 37, 13, 41, 3.2], [-43, 41, 12, 45, 3.2], [0, 42, 11, 42, 3.2], [40, 40, 11, 35, 3], [66, 35, 12, 26, 2.6], [78, 26, 14, 20, 2.2]],
      cabin: [[-36, 30, 41, 44, 3], [-26, 32, 42, 57, 3], [4, 31, 41, 57, 3], [22, 27, 37, 40, 2.6]],
      wing: { x: -48, y: 50, w: 74, d: 9, h: 2.5 }, nozzles: [[-51, 27, -10], [-51, 27, 10]] },
    { id: 'breakout', cls: 'breakout', pick: 5,
      body: [[-55, 39, 12, 38, 3.2], [-46, 42, 11, 41, 3.2], [-10, 41, 10, 37, 3.2], [30, 37, 10, 29, 3], [60, 30, 11, 21, 2.6], [79, 18, 12, 14, 2.2]],
      cabin: [[-36, 27, 36, 38, 3], [-24, 29, 36, 47, 3], [4, 27, 33, 43, 3], [20, 21, 29, 31, 2.6]],
      wing: { x: -52, y: 47, w: 78, d: 12, h: 3 }, nozzles: [[-55, 24, -12], [-55, 24, 12]] },
    { id: 'merc', cls: 'merc', pick: 3,
      body: [[-50, 36, 14, 52, 7], [-43, 39, 13, 56, 7], [40, 39, 13, 52, 7], [64, 37, 14, 42, 6], [73, 34, 16, 34, 5]],
      cabin: [[-39, 33, 54, 55, 7], [-32, 35, 54, 63, 7], [22, 35, 52, 63, 7], [38, 32, 46, 50, 6]],
      wing: null, nozzles: [[-50, 30, -12], [-50, 30, 12]] },
  ];
  const PICK_TOTAL = DESIGNS.reduce((s, d) => s + d.pick, 0);
  function nameHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  /** the design a player drives (fixed by their name, weighted like RLCS car usage) */
  function designFor(name) { let r = nameHash(String(name || '')) % PICK_TOTAL; for (const d of DESIGNS) { r -= d.pick; if (r < 0) return d; } return DESIGNS[0]; }
  /** A smooth body through cross-sections (superellipses) at each station; closed at both ends. */
  function loftGeo(T, st, seg) {
    seg = seg || 20;
    const pos = [], idx = [];
    st.forEach(([x, hw, yb, yt, n]) => {
      const yc = (yb + yt) / 2, hh = Math.max(0.5, (yt - yb) / 2), e = 2 / n;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        pos.push(x, yc + hh * Math.sign(s) * Math.pow(Math.abs(s), e), hw * Math.sign(c) * Math.pow(Math.abs(c), e));
      }
    });
    for (let k = 0; k < st.length - 1; k++) for (let i = 0; i < seg; i++) {
      const a = k * seg + i, b = k * seg + ((i + 1) % seg), c = (k + 1) * seg + i, d = (k + 1) * seg + ((i + 1) % seg);
      idx.push(a, c, b, b, c, d);
    }
    // end caps (fans from each end's centre)
    [[0, true], [st.length - 1, false]].forEach(([k, first]) => {
      const [x, , yb, yt] = st[k], ci = pos.length / 3; pos.push(x, (yb + yt) / 2, 0);
      for (let i = 0; i < seg; i++) { const a = k * seg + i, b = k * seg + ((i + 1) % seg); if (first) idx.push(ci, b, a); else idx.push(ci, a, b); }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  /** A car built from its design and class: body, glass cabin, team-colour accents, wing, lights, wheels, boost. */
  function buildCar(T, bodyHex, accentHex, D) {
    D = D || DESIGNS[0];
    const K = CLASSES[D.cls];
    const g = new T.Group();
    const body = new T.MeshStandardMaterial({ color: bodyHex, metalness: 0.18, roughness: 0.34, envMapIntensity: 1, emissive: bodyHex, emissiveIntensity: 0.2 });
    const dark = new T.MeshStandardMaterial({ color: 0x0c111d, metalness: 0.4, roughness: 0.55 });
    const glass = new T.MeshStandardMaterial({ color: 0x0d1628, metalness: 0.95, roughness: 0.08, emissive: 0x0a1a33, emissiveIntensity: 0.4 });
    const accent = new T.MeshStandardMaterial({ color: accentHex, metalness: 0.35, roughness: 0.35, emissive: accentHex, emissiveIntensity: 0.3 });
    const mesh = (geo, mat) => { const m = new T.Mesh(geo, mat); m.castShadow = true; return m; };
    g.add(mesh(loftGeo(T, D.body, 24), body));
    // cabin: dark glass all round, under a roof in the body colour (windows read as a band, like a real car)
    g.add(mesh(loftGeo(T, D.cabin.map(([x, hw, yb, yt, n]) => [x, hw, yb, yt - Math.min(4, (yt - yb) * 0.3), n]), 20), glass));
    const rf = D.cabin.slice(1, -1).map(([x, hw, yb, yt, n]) => [x, hw - 1.5, yt - 5, yt, n + 1]);
    if (rf.length >= 2) { const f = D.cabin[0], l = D.cabin[D.cabin.length - 1]; rf.unshift([f[0] + 4, f[1] - 3, f[3] - 2, f[3], f[4] + 1]); rf.push([l[0] - 4, l[1] - 3, l[3] - 2, l[3], l[4] + 1]); g.add(mesh(loftGeo(T, rf, 20), body)); }
    // underbody (dark) so the car reads from low cameras
    const ub = D.body.map(([x, hw, yb]) => [x, hw - 3, yb - 1, yb + 4, 4]); g.add(mesh(loftGeo(T, ub, 12), dark));
    // team-colour stripes: one over the roof and hood, one along each side
    const top = D.body.reduce((m, s) => Math.max(m, s[3]), 0), cabTop = D.cabin.reduce((m, s) => Math.max(m, s[3]), 0);
    const roof = mesh(new T.BoxGeometry(34, 1.6, 9), accent); roof.position.set((D.cabin[1][0] + D.cabin[2][0]) / 2, cabTop + 0.4, 0); g.add(roof);
    const hoodS = D.body.filter((s) => s[0] > D.cabin[D.cabin.length - 1][0]);
    if (hoodS.length >= 2) { const a = hoodS[0], b = hoodS[hoodS.length - 1]; const hs = mesh(new T.BoxGeometry(Math.max(8, b[0] - a[0]), 1.2, 8), accent); hs.position.set((a[0] + b[0]) / 2, (a[3] + b[3]) / 2 + 0.5, 0); hs.rotation.z = -Math.atan2(a[3] - b[3], b[0] - a[0]); g.add(hs); }
    const mid = D.body[Math.floor(D.body.length / 2)];
    [-1, 1].forEach((sd) => { const sk = mesh(new T.BoxGeometry(K.hb[0] * 0.62, 3.5, 1.5), accent); sk.position.set(K.off[0] - 6, (mid[2] + mid[3]) / 2 - 2, sd * (mid[1] + 0.4)); g.add(sk); });
    // wing
    if (D.wing) {
      const W = D.wing, wing = mesh(new T.BoxGeometry(W.d, W.h, W.w), accent); wing.position.set(W.x, W.y, 0); g.add(wing);
      [-1, 1].forEach((sd) => { const post = mesh(new T.BoxGeometry(3, Math.max(3, W.y - top + 4), 2.5), dark); post.position.set(W.x + 1, W.y - Math.max(3, W.y - top + 4) / 2, sd * W.w * 0.32); g.add(post); });
      [-1, 1].forEach((sd) => { const fin = mesh(new T.BoxGeometry(W.d + 2, 7, 1.2), body); fin.position.set(W.x, W.y + 1, sd * W.w / 2); g.add(fin); });
    }
    // lights
    const nose = D.body[D.body.length - 1], tail = D.body[0];
    const hl = new T.MeshBasicMaterial({ color: 0xf4f8ff });
    [-1, 1].forEach((sd) => { const l = new T.Mesh(new T.BoxGeometry(2, 3, Math.max(5, nose[1] * 0.35)), hl); l.position.set(nose[0] - 3, (nose[2] + nose[3]) / 2 + 2, sd * nose[1] * 0.55); g.add(l); });
    const tl = new T.MeshBasicMaterial({ color: 0xff2b3d });
    [-1, 1].forEach((sd) => { const l = new T.Mesh(new T.BoxGeometry(2, 3.5, tail[1] * 0.5), tl); l.position.set(tail[0] - 0.5, tail[3] - 6, sd * tail[1] * 0.55); g.add(l); });
    // wheels (real radii and positions); tyres sit a little proud of the body like the real cars
    const tyre = new T.MeshStandardMaterial({ color: 0x0b0d12, metalness: 0.05, roughness: 0.9 });
    const rimM = new T.MeshStandardMaterial({ color: 0xd3d9e3, metalness: 0.85, roughness: 0.25, emissive: accentHex, emissiveIntensity: 0.15 });
    const wheels = [];
    [[K.fw, true], [K.bw, false]].forEach(([wv, front]) => [-1, 1].forEach((sd) => {
      const [x, zOff, r] = wv, wd = front ? 11 : 13;
      const holder = new T.Group(); holder.position.set(x, r, sd * (zOff + 9));
      const wg = new T.Group();
      const t = new T.Mesh(new T.CylinderGeometry(r, r, wd, 22), tyre); t.rotation.x = Math.PI / 2; t.castShadow = true; wg.add(t);
      const hub = new T.Mesh(new T.CylinderGeometry(r * 0.62, r * 0.62, wd + 0.6, 18), rimM); hub.rotation.x = Math.PI / 2; wg.add(hub);
      for (let k = 0; k < 5; k++) { const sp = new T.Mesh(new T.BoxGeometry(r * 1.05, 1.8, 1.2), dark); sp.position.z = sd * (wd / 2 + 0.4); sp.rotation.z = (k * Math.PI * 2) / 5; wg.add(sp); }
      holder.add(wg); g.add(holder); wheels.push({ g: wg, holder, r, front });
    }));
    // boost nozzle(s) and flame
    const flame = new T.Group();
    const outerM = new T.MeshBasicMaterial({ color: bodyHex, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    const innerM = new T.MeshBasicMaterial({ color: 0xfff2c4, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    let outer = null, inner = null;
    D.nozzles.forEach(([x, y, z]) => {
      const noz = new T.Mesh(new T.CylinderGeometry(5.5, 7, 7, 14), dark); noz.rotation.z = Math.PI / 2; noz.position.set(x - 1, y, z); g.add(noz);
      const o = new T.Mesh(new T.ConeGeometry(8, 64, 14, 1, true), outerM), i2 = new T.Mesh(new T.ConeGeometry(4, 36, 12, 1, true), innerM);
      [o, i2].forEach((m, j) => { m.rotation.z = Math.PI / 2; m.position.set(x - 4 - (j ? 18 : 32), y, z); flame.add(m); });
      outer = outer || o; inner = inner || i2;
    });
    flame.visible = false; g.add(flame);
    const resetMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false });
    const resets = wheels.map((w) => { const s = new T.Mesh(new T.SphereGeometry(w.r * 0.75, 10, 8), resetMat); s.position.copy(w.holder.position); s.visible = false; g.add(s); return s; });
    const back = Math.min(...D.nozzles.map((n) => n[0]));
    return { model: g, wheels, flame, outer, inner, resets, body, back, design: D.id };
  }

  /* ================= the Fennec model (models/fennec: converted from the FBX you supplied) =================
     Every car uses it once it has loaded (the procedural car shows until then, or if it cannot load). The paint is in
     the side's colour (blue / orange); rims, chassis and tyres keep their textures. Sized to the Octane hitbox length. */
  /** Load one of our glTF JSON models without any data: fetches (the hosted page's security policy blocks them):
      read the JSON, decode its single embedded buffer here, drop the embedded images (we use our own materials and
      textures), and hand the loader an in-memory GLB. */
  function loadModel(T, url, onLoad, onError) {
    const fail = (e) => { try { onError && onError(e); } catch (x) { /* ignore */ } };
    fetch(url).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }).then((j) => {
      const uri = j.buffers && j.buffers[0] && j.buffers[0].uri;
      const bin = uri ? Uint8Array.from(atob(uri.slice(uri.indexOf(',') + 1)), (c) => c.charCodeAt(0)) : new Uint8Array(0);
      if (j.buffers && j.buffers[0]) delete j.buffers[0].uri;
      delete j.images; delete j.textures; delete j.samplers;
      (j.materials || []).forEach((m) => { const pb = m.pbrMetallicRoughness; if (pb) { delete pb.baseColorTexture; delete pb.metallicRoughnessTexture; } delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; });
      const js = new TextEncoder().encode(JSON.stringify(j));
      const jl = (js.length + 3) & ~3, bl = (bin.length + 3) & ~3, total = 12 + 8 + jl + 8 + bl;
      const glb = new ArrayBuffer(total), dv = new DataView(glb), u8 = new Uint8Array(glb);
      dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
      dv.setUint32(12, jl, true); dv.setUint32(16, 0x4e4f534a, true); u8.fill(0x20, 20, 20 + jl); u8.set(js, 20);
      dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004e4942, true); u8.set(bin, 28 + jl);
      new T.GLTFLoader().parse(glb, url.replace(/[^/]*$/, ''), onLoad, fail);
    }).catch(fail);
  }
  const FENNEC = { base: 'models/fennec/', state: 'idle', scene: null, waiters: [], mats: {}, tex: null, fit: null };
  function loadFennec(T, done) {
    if (FENNEC.state === 'ready') { Promise.resolve().then(done); return; } // already loaded (a later game or series): still answer after the view is built
    FENNEC.waiters.push(done);
    if (FENNEC.state !== 'idle') return;
    if (!T.GLTFLoader) { FENNEC.state = 'failed'; return; }
    FENNEC.state = 'loading';
    try {
      loadModel(T, FENNEC.base + 'fennec.json', (gltf) => {
        try {
          const sc = gltf.scene; sc.updateMatrixWorld(true);
          const box = new T.Box3().setFromObject(sc), size = box.getSize(new T.Vector3()), ctr = box.getCenter(new T.Vector3());
          const s = 118 / size.x; // the Fennec is an Octane-hitbox car: ~118 uu long
          FENNEC.fit = { s, x: 13.88 - ctr.x * s, y: -box.min.y * s, z: -ctr.z * s, len: size.x * s, hgt: size.y * s, wid: size.z * s };
          const tl = new T.TextureLoader(), tx = (f, srgb) => { const t = tl.load(FENNEC.base + f); t.flipY = false; if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; };
          FENNEC.tex = { rim: tx('rim_d.webp', true), rimN: tx('rim_n.webp'), chassis: tx('chassis_d.webp', true), chassisN: tx('chassis_n.webp'), treadN: tx('tread_n.webp'), shadow: tx('shadow.webp') };
          FENNEC.tex.shadow.flipY = true;
          unrollPaint(T, sc); FENNEC.scene = sc; FENNEC.state = 'ready';
          FENNEC.waiters.splice(0).forEach((f) => { try { f(); } catch (e) { /* a view may be gone */ } });
        } catch (e) { FENNEC.state = 'failed'; }
      }, (e) => { FENNEC.state = 'failed'; if (global.console) console.warn('Fennec model did not load', e); });
    } catch (e) { FENNEC.state = 'failed'; }
  }
  /** The body panels laid flat for the decals: every triangle belongs to the roof, one of the sides, or - at the ends - hangs down from
      the roof picture, so the pattern runs on over the bumpers. */
  function unrollPaint(T, sc) {
    const D = global.RLDecals; if (!D) return; sc.traverse((o) => {
      if (!o.isMesh || !o.material || o.material.name !== 'Fennec - Body') return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), P = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(P.count * 2); g.computeBoundingBox();
      const b = g.boundingBox, sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z;
      for (let i = 0; i < P.count; i += 3) {
        const nx = (N.getX(i) + N.getX(i + 1) + N.getX(i + 2)) / 3, ny = (N.getY(i) + N.getY(i + 1) + N.getY(i + 2)) / 3, nz = (N.getZ(i) + N.getZ(i + 1) + N.getZ(i + 2)) / 3, ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), end = ax > ay * 1.1 && ax > az * 1.25, side = !end && ay > az * 1.15;
        for (let k = i; k < i + 3; k++) { const y = P.getY(k), h = (P.getZ(k) - b.min.z) / sz; let x = (P.getX(k) - b.min.x) / sx; if (end) x = nx > 0 ? Math.min(1.14, 0.93 + (1 - h) * 0.3) : Math.max(-0.14, 0.08 - (1 - h) * 0.3); const q = D.uv(side ? (ny > 0 ? 'mir' : 'side') : 'top', x, (y - b.min.y) / sy, h); uv[k * 2] = q[0]; uv[k * 2 + 1] = q[1]; }
      }
      g.setAttribute('uv', new T.BufferAttribute(uv, 2)); o.geometry = g;
    });
  }
  /** Body, trim and rims of one car: its player's decal in the side's colour. */
  const RELIEF = 0.012;
  function carLook(T, cv, team, host, cols, px) {
    if (global.RLDecals) cv.plain = global.RLDecals.isTeam(cv.decal) && !global.RLDecals.loaded(cv.decal); // (drawn before its logo was there)
    const D = global.RLDecals; if (!D || cv.decal == null) return null; const two = cols || [BLUE, ORANGE], base = two[cv.k.side === 'A' ? 0 : 1], other = two[cv.k.side === 'A' ? 1 : 0], name = cv.k.name || '', f = D.finish(cv.decal), acc = team && team.color || '#ffffff';
    const t = new T.CanvasTexture(D.draw(cv.decal, base, acc, D.number(name), other, host, px, name === 'x' ? '' : name)); t.flipY = false; t.anisotropy = 8; t.encoding = T.sRGBEncoding; const tr = new T.Color(D.trim(cv.decal, base, acc, other, host)).convertSRGBToLinear();
    const out = { 'Fennec - Body': new T.MeshStandardMaterial({ map: t, metalness: f[0], roughness: Math.min(1, f[1] * 1.55), emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.16, roughnessMap: t, bumpMap: t, bumpScale: RELIEF }), Paint: new T.MeshStandardMaterial({ color: tr, metalness: 0.3, roughness: 0.35, emissive: tr, emissiveIntensity: 0.12 }), 'Alpha Rim': new T.MeshStandardMaterial({ map: FENNEC.tex.rim, normalMap: FENNEC.tex.rimN, color: new T.Color(D.rim(name, D.accent(base, acc, other, host))), metalness: 0.85, roughness: 0.28 }) }; Object.values(out).forEach((m) => { m.userData.own = true; }); return out;
  }
  /** materials for one side: paint and body trim in the side's colour, the rest from the model's textures */
  function fennecMats(T, side) {
    if (FENNEC.mats[side]) { // cached: repaint in this match's team colour (host colours change from event to event)
      const m = FENNEC.mats[side], c = new T.Color(side === 'A' ? BLUE : ORANGE);
      m['Paint'].color.copy(c); m['Paint'].emissive && m['Paint'].emissive.copy(c); m['Fennec - Body'].color.copy(c.clone().multiplyScalar(0.32));
      return m;
    }
    const col = new T.Color(side === 'A' ? BLUE : ORANGE), tx = FENNEC.tex;
    const trim = col.clone().multiplyScalar(0.32);
    return (FENNEC.mats[side] = {
      'Paint': new T.MeshStandardMaterial({ color: col, metalness: 0.2, roughness: 0.32, emissive: col, emissiveIntensity: 0.22 }),
      'Fennec - Body': new T.MeshStandardMaterial({ color: trim, metalness: 0.45, roughness: 0.4 }),
      'Fennec Chassis': new T.MeshStandardMaterial({ map: tx.chassis, normalMap: tx.chassisN, metalness: 0.35, roughness: 0.6 }),
      'Alpha Rim': new T.MeshStandardMaterial({ map: tx.rim, normalMap: tx.rimN, metalness: 0.85, roughness: 0.28 }),
      'Dieci Tread': new T.MeshStandardMaterial({ color: 0x15171c, normalMap: tx.treadN, metalness: 0.05, roughness: 0.88 }),
      'Headlights': new T.MeshBasicMaterial({ color: 0xf6f9ff }),
      'Window': new T.MeshStandardMaterial({ color: 0x0b1422, metalness: 0.95, roughness: 0.08, emissive: 0x081426, emissiveIntensity: 0.35 }),
    });
  }
  /** A lighter copy of a geometry: corners that fall into the same small cell become one (cells: how many along its longest side). */
  function thin(T, geo, cells) {
    const g = geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, ix = g.index, n = ix ? ix.count : P.count; g.computeBoundingBox(); const b = g.boundingBox, s = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / cells, rep = new Map(), out = [];
    const id = (i) => { const k = Math.round(P.getX(i) / s) + ',' + Math.round(P.getY(i) / s) + ',' + Math.round(P.getZ(i) / s) + ',' + (Math.abs(N.getX(i)) > 0.7 ? 1 : Math.abs(N.getY(i)) > 0.7 ? 2 : 3) + (U ? ',' + Math.round(U.getY(i) * 3) : ''); let v = rep.get(k); if (v == null) { v = i; rep.set(k, v); } return v; };
    for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map((k) => id(ix ? ix.getX(i + k) : i + k)); if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) out.push(t); }
    const q = new T.BufferGeometry(), a = new Float32Array(out.length * 9), m = new Float32Array(out.length * 9), u = new Float32Array(out.length * 6);
    out.forEach((t, i) => t.forEach((v, k) => { const o = i * 9 + k * 3, w = i * 6 + k * 2; a[o] = P.getX(v); a[o + 1] = P.getY(v); a[o + 2] = P.getZ(v); m[o] = N.getX(v); m[o + 1] = N.getY(v); m[o + 2] = N.getZ(v); if (U) { u[w] = U.getX(v); u[w + 1] = U.getY(v); } }));
    q.setAttribute('position', new T.BufferAttribute(a, 3)); q.setAttribute('normal', new T.BufferAttribute(m, 3)); q.setAttribute('uv', new T.BufferAttribute(u, 2)); return q;
  }
  /** The light car: one mesh per material (the wheels do not turn), and all of it in one for the shadow. Made once. */
  function lightFennec(T) {
    if (FENNEC.lo) return FENNEC.lo; const by = new Map(); FENNEC.scene.updateMatrixWorld(true);
    FENNEC.scene.traverse((o) => { if (!o.isMesh) return; const nm = o.material && o.material.name, w = /^Alpha - /.test((o.parent && o.parent.name || '') + (o.name || '')) || /Rim|Tread/.test(nm), g = thin(T, o.geometry, /Rim/.test(nm) ? 8 : w ? 10 : /Chassis/.test(nm) ? 18 : 34); g.applyMatrix4(o.matrixWorld); (by.get(nm) || by.set(nm, []).get(nm)).push(g); });
    const parts = [...by].map(([nm, l]) => [nm, joinGeo(T, l)]); FENNEC.lo = { parts, all: joinGeo(T, parts.map((x) => x[1])) }; FENNEC.lo.all.deleteAttribute('uv'); FENNEC.lo.all.deleteAttribute('normal'); return FENNEC.lo;
  }
  /** a Fennec for one car, in uu (forward +x, wheels on y = 0): the model, its wheels (spin + steer) and their centres */
  function makeFennec(T, side, look) {
    const F = FENNEC.fit, m = Object.assign({}, fennecMats(T, side), look || {});
    const car = FENNEC.scene.clone(true);
    car.traverse((o) => { if (o.isMesh) { const nm = o.material && o.material.name; o.userData.part = nm; o.material = m[nm] || m.Paint; o.castShadow = false; } });
    car.updateMatrixWorld(true);
    const wheels = [];
    car.traverse((o) => { if (/^Alpha - (FR|FL|BR|BL)/.test(o.name || '')) wheels.push(o); });
    const wrapG = new T.Group();
    wrapG.scale.setScalar(F.s); wrapG.position.set(F.x, F.y, F.z); wrapG.add(car);
    const out = wheels.map((w) => {
      const box = new T.Box3().setFromObject(w), c = box.getCenter(new T.Vector3()), sz = box.getSize(new T.Vector3());
      const steer = new T.Group(); steer.position.copy(c); car.add(steer);
      const spin = new T.Group(); steer.add(spin);
      car.updateMatrixWorld(true); spin.attach(w);
      return { g: spin, holder: steer, r: (sz.y / 2) * F.s, front: /F[RL]/.test(w.name), centre: new T.Vector3(c.x * F.s + F.x, c.y * F.s + F.y, c.z * F.s + F.z) };
    });
    // far away and in its shadow: the light version
    const L0 = lightFennec(T), lo = new T.Group(); L0.parts.forEach(([nm, g]) => { const q = new T.Mesh(g, m[nm] || m.Paint); q.userData.part = nm; lo.add(q); }); lo.visible = false; wrapG.add(lo);
    const sh = new T.Mesh(L0.all, FENNEC.shade || (FENNEC.shade = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }))); sh.castShadow = true; sh.userData.shade = true; wrapG.add(sh);
    return { group: wrapG, wheels: out, hi: car, lo };
  }
  /** another look for a car that is already there; the old pictures are let go */
  function setLook(group, look) { const old = new Set(); group.traverse((o) => { const p = o.isMesh && o.userData.part; if (p && look[p]) { if (o.material !== look[p]) old.add(o.material); o.material = look[p]; } }); old.forEach((m) => { if (m.userData.own) { if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); } }); }
  /** swap a car view's procedural body for the Fennec (keeps the flame, reset lights and team accents logic) */
  function fitFennec(T, cv, sceneRef) {
    const car = cv.car, model = car.model;
    const f = makeFennec(T, cv.k.side, carLook(T, cv, cv.team, cv.host));
    model.children.slice().forEach((ch) => { if (ch !== car.flame && !car.resets.includes(ch)) ch.visible = false; });
    model.add(f.group); cv.body = f.group; cv.hi = f.hi; cv.lo = f.lo;
    car.wheels = f.wheels;
    car.resets.forEach((r, i) => { const w = f.wheels[i]; if (w) r.position.copy(w.centre); });
    car.fennec = true;
    // soft ground shadow from the model's own texture, flat on the floor under the car
    if (FENNEC.tex && FENNEC.tex.shadow && !cv.blob) {
      const F = FENNEC.fit, bl = new T.Mesh(new T.PlaneGeometry(F.len * 1.25 * SC * CAR_VIS, F.wid * 1.5 * SC * CAR_VIS), new T.MeshBasicMaterial({ color: 0x000000, alphaMap: FENNEC.tex.shadow, transparent: true, opacity: 0.55, depthWrite: false }));
      bl.rotation.x = -Math.PI / 2; bl.renderOrder = 1; sceneRef.add(bl); cv.blob = bl;
    }
  }

  /* ================= particles (one additive point cloud) ================= */
  const PMAX = 3500;
  function Particles(T) {
    this.n = 0; this.density = 1;
    this.pos = new Float32Array(PMAX * 3); this.col = new Float32Array(PMAX * 4); this.size = new Float32Array(PMAX);
    this.p = []; // live particles
    const geo = new T.BufferGeometry();
    this.aPos = new T.BufferAttribute(this.pos, 3); this.aCol = new T.BufferAttribute(this.col, 4); this.aSize = new T.BufferAttribute(this.size, 1);
    [this.aPos, this.aCol, this.aSize].forEach((a) => a.setUsage(T.DynamicDrawUsage));
    geo.setAttribute('position', this.aPos); geo.setAttribute('rgba', this.aCol); geo.setAttribute('size', this.aSize);
    geo.setDrawRange(0, 0);
    this.mat = new T.ShaderMaterial({
      uniforms: { uScale: { value: 400 } },
      vertexShader: 'attribute float size; attribute vec4 rgba; varying vec4 vC; uniform float uScale; void main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(size * uScale / -mv.z, 1.0, 160.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec4 vC; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard; float a = vC.a * smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC.rgb, a); }',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    });
    this.pts = new T.Points(geo, this.mat); this.pts.frustumCulled = false;
    this.geo = geo;
  }
  /** add one particle; x/y/z in three units, velocities per second */
  Particles.prototype.add = function (x, y, z, vx, vy, vz, rgba, size, life, opt) {
    if (this.density < 1 && Math.random() > this.density) return; // lower quality: fewer particles
    if (this.p.length >= PMAX) this.p.shift();
    this.p.push({ x, y, z, vx, vy, vz, c: rgba, s: size, s1: opt && opt.s1 != null ? opt.s1 : size * 0.2, life: 0, max: life, gr: opt && opt.gr != null ? opt.gr : 0, drag: opt && opt.drag != null ? opt.drag : 1.5 });
  };
  Particles.prototype.step = function (dt) {
    const out = [];
    let n = 0;
    for (const q of this.p) {
      q.life += dt; if (q.life >= q.max) continue;
      const dr = Math.max(0, 1 - q.drag * dt);
      q.vx *= dr; q.vz *= dr; q.vy = q.vy * dr - q.gr * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.y < 0.02) { q.y = 0.02; q.vy = Math.abs(q.vy) * 0.3; }
      out.push(q);
      const f = q.life / q.max, a = q.c[3] * (f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85);
      this.pos[n * 3] = q.x; this.pos[n * 3 + 1] = q.y; this.pos[n * 3 + 2] = q.z;
      this.col[n * 4] = q.c[0]; this.col[n * 4 + 1] = q.c[1]; this.col[n * 4 + 2] = q.c[2]; this.col[n * 4 + 3] = Math.max(0, a);
      this.size[n] = lerp(q.s, q.s1, f);
      n++;
    }
    this.p = out; this.n = n;
    this.geo.setDrawRange(0, n);
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = true;
  };

  /* ================= the view ================= */
  function View3D(pitch, opts) {
    syncTeamColors();
    CAR_VIS = pitch && pitch.physics ? 1 : 1.4; BALL_VIS = pitch && pitch.physics ? 1 : 1.15;
    const T = global.THREE;
    if (!T) throw new Error('three.js missing');
    this.T = T; this.pitch = pitch; this.opts = opts || {};
    this.cam = { mode: this.opts.cam || 'auto', replays: this.opts.replays !== false };
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pitch3d';
    this.canvas.setAttribute('aria-label', '3D broadcast view of the match');
    this.renderer = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputEncoding = T.sRGBEncoding;
    this.renderer.toneMapping = T.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    // quality: phones and small screens start lighter; adapt() moves it with the measured frame rate
    const small = Math.min(global.innerWidth || 1200, global.innerHeight || 900) < 600 || (global.matchMedia && global.matchMedia('(pointer: coarse)').matches);
    this.qual = { maxDpr: small ? 1.5 : 2, dprCap: small ? 1.5 : 2, shadows: true, parts: small ? 0.7 : 1, checked: 0, raised: 0, small };
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = small ? T.PCFShadowMap : T.PCFSoftShadowMap;
    this.visible = true;
    this.canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); this.lost = true; }, false);
    if (global.IntersectionObserver) { this.io = new IntersectionObserver((es) => es.forEach((e) => (this.visible = e.isIntersecting)), { threshold: 0.02 }); this.io.observe(this.canvas); }
    this.hud = document.createElement('canvas'); this.hud.className = 'pitch3d-hud';
    this.hctx = this.hud.getContext('2d');
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(40, VW / VH, 0.3, 700);
    this.camPos = new T.Vector3(0, 30, 95); this.camLook = new T.Vector3(0, 0, 0); this.fov = 40;
    this.tmp = new T.Vector3(); this.tmp2 = new T.Vector3(); this.q = new T.Quaternion(); this.e = new T.Euler();
    this.clock = 0; this.real = 0; this.snaps = []; this.replay = null; this.goalInfo = null; this.focus = null; this.focusT = 0; this.shake = 0;
    this.build();
    this.setupPost();
    this.resize();
    View3D.last = this; // the live view (for debugging from the console)
    this.intro = { start: null }; // a flyover during the first countdown of each game
  }
  View3D.supported = supported; View3D.Garage = Garage;

  /** Bloom (three.js UnrealBloomPass) plus a final pass that does the tone mapping and sRGB output. */
  View3D.prototype.setupPost = function () {
    const T = this.T;
    this.composer = null;
    if (!T.EffectComposer || !T.UnrealBloomPass || !T.RenderPass || !T.ShaderPass) return;
    try {
      const c = new T.EffectComposer(this.renderer);
      c.addPass(new T.RenderPass(this.scene, this.camera));
      this.bloom = new T.UnrealBloomPass(new T.Vector2(VW, 600), this.env ? this.env.look.bloom : 0.55, 0.45, 0.82);
      c.addPass(this.bloom);
      const out = new T.ShaderPass({
        uniforms: { tDiffuse: { value: null }, exposure: { value: 1.05 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D tDiffuse; uniform float exposure; varying vec2 vUv;'
          + 'vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }'
          + 'void main(){ vec4 t = texture2D(tDiffuse, vUv); gl_FragColor = vec4(srgb(clamp(t.rgb, 0.0, 1.0)), 1.0); }', // three r128 materials tone-map already; this pass only does sRGB
      });
      c.addPass(out);
      this.composer = c; this.qual.bloom = true;
    } catch (e) { this.composer = null; }
  };
  View3D.prototype.build = function () {
    const T = this.T, sc = this.scene, th = this.pitch.theme || null;
    sc.background = new T.Color(0x04060c);
    sc.fog = new T.Fog(0x04060c, 150, 420);
    // light: a high key light (shadows fall right under the cars and ball), sky fill, team glow at each end
    this.hemi = new T.HemisphereLight(0xcfe0ff, 0x1a2230, 0.75); sc.add(this.hemi);
    const key = this.key = new T.DirectionalLight(0xffffff, 1.15);
    key.position.set(8, 90, 18); key.target.position.set(0, 0, 0);
    key.castShadow = true; key.shadow.mapSize.set(this.qual.small ? 1024 : 2048, this.qual.small ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -62, right: 62, top: 46, bottom: -46, near: 10, far: 160 });
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
    sc.add(key); sc.add(key.target);
    [[-1, BLUE], [1, ORANGE]].forEach(([s, col]) => { const pl = new T.PointLight(hexNum(col), 1.5, 80, 2); pl.position.set(s * (L - 300) * SC, 8, 0); sc.add(pl); });
    if (th) { const tl = new T.PointLight(hexNum(th.a), 0.6, 120, 2); tl.position.set(0, 18, 0); sc.add(tl); }
    this.flash = new T.PointLight(0xffffff, 0, 60, 2); sc.add(this.flash); this.flashT = 0; // goal explosions
    this.buildArena(th);
    this.setStadium(this.pitch.stadium);
    this.buildPads();
    this.buildBall();
    this.loadBallModel();
    this.buildCars();
    this.parts = new Particles(T); sc.add(this.parts.pts);
    // expanding rings on the floor (touches, takeoffs, goal blasts)
    this.rings = [];
    const rg = new T.RingGeometry(0.94, 1, 56); rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 28; i++) { const m = new T.Mesh(rg, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); m.visible = false; sc.add(m); this.rings.push({ m, life: 0, max: 1, r: 1, delay: 0, on: false }); }
  };

  /** several geometries as one (positions, normals and uvs) */
  function joinGeo(T, list) {
    const g = new T.BufferGeometry(); [['position', 3], ['normal', 3], ['uv', 2]].forEach(([k, n]) => { if (!list.every((q) => q.attributes[k])) return; let len = 0; list.forEach((q) => { len += q.attributes[k].count * n; }); const a = new Float32Array(len); let o = 0; list.forEach((q) => { const A = q.attributes[k]; if (A.array.length === A.count * n && !A.isInterleavedBufferAttribute) a.set(A.array, o); else for (let i = 0; i < A.count; i++) { a[o + i * n] = A.getX(i); a[o + i * n + 1] = A.getY(i); if (n > 2) a[o + i * n + 2] = A.getZ(i); } o += A.count * n; }); g.setAttribute(k, new T.BufferAttribute(a, n)); }); return g;
  }
  View3D.prototype.buildArena = function (th) {
    const T = this.T, sc = this.scene;
    // floor: field outline with the goal boxes, turf texture mapped from field coordinates
    // the floor inside the real (rounded-corner) outline, with the goal boxes
    const raw = [].concat(wallRun(1, -1), [[L + GD, -GW], [L + GD, GW]], wallRun(1, 1).reverse(), wallRun(-1, 1), [[-L - GD, GW], [-L - GD, -GW]], wallRun(-1, -1).reverse());
    // (the runs meet end to end at the halfway line and the loop closes on its start: repeated points leave the
    // triangulation with a missing strip, so drop them)
    const pts = raw.filter((q, i) => { const r = raw[(i + raw.length - 1) % raw.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1; });
    const shape = new T.Shape(); pts.forEach(([x, y], i) => (i ? shape.lineTo(x * SC, -y * SC) : shape.moveTo(x * SC, -y * SC)));
    const fg = new T.ShapeGeometry(shape); fg.rotateX(-Math.PI / 2);
    const pa = fg.attributes.position, uv = fg.attributes.uv, FL = (L + GD) * SC;
    for (let i = 0; i < pa.count; i++) uv.setXY(i, (pa.getX(i) + FL) / (2 * FL), 1 - (pa.getZ(i) + W * SC) / (2 * W * SC));
    uv.needsUpdate = true;
    const floor = this.floor = new T.Mesh(fg, new T.MeshStandardMaterial({ map: global.RLStadiums ? null : turfTexture(T, th), roughness: 0.92, metalness: 0 }));
    // blades of grass: a small tile laid over the turf picture, seen up close and gone with distance
    const blades = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { const x = Math.random() * w, y = Math.random() * h, l = 5 + Math.random() * 11, v = Math.random() < 0.5 ? 255 : 0; g.strokeStyle = `rgba(${v},${v},${v * 0.8},${0.1 + Math.random() * 0.2})`; g.lineWidth = 0.8 + Math.random(); for (const [a, b] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { if (x + a < -14 || x + a > w + 14 || y + b < -16 || y + b > h + 16) continue; g.beginPath(); g.moveTo(x + a, y + b); g.lineTo(x + a + (Math.random() - 0.5) * 5, y + b - l); g.stroke(); } } }, { repeat: [1, 1] }); blades.wrapS = blades.wrapT = T.RepeatWrapping; blades.encoding = T.LinearEncoding; blades.anisotropy = 1;
    floor.material.extensions = { derivatives: true }; floor.material.onBeforeCompile = (sh) => { sh.uniforms.uB = { value: blades }; sh.fragmentShader = 'uniform sampler2D uB;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 q = vUv * vec2(74.0, 50.0); float a = texture2D(uB, q).r - 0.5, b = texture2D(uB, q * 0.23 + 0.31).r - 0.5; diffuseColor.rgb *= 1.0 + a * 0.62 * (1.0 - smoothstep(0.02, 0.5, fwidth(q.x))) + b * 0.42; }'); };
    floor.receiveShadow = true; sc.add(floor);
    // glass walls, with an opening for each goal mouth
    const wallMat = new T.MeshStandardMaterial({ color: 0xa9c2ec, transparent: true, opacity: 0.07, roughness: 0.1, metalness: 0.2, side: T.FrontSide, depthWrite: false });
    // a hexagon panel pattern glowing faintly on the walls, blue on the blue half and orange on the orange half
    const hexTex = canvasTex(T, 256, 222, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
      const r = 64, dx = r * 1.5, dy = r * Math.sqrt(3) / 2;
      for (let col = -1; col < 4; col++) for (let row = -1; row < 4; row++) {
        const cx = col * dx, cy = row * 2 * dy + (col % 2 ? dy : 0);
        g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.closePath(); g.stroke();
      }
    }, { repeat: [1, 1] });
    const hexMat = (col) => new T.MeshBasicMaterial({ map: hexTex, color: hexNum(col), transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false, side: T.FrontSide });
    const hexA = hexMat(BLUE), hexB = hexMat(ORANGE);
    // everything that does not move is gathered into one mesh per material: a few pictures to draw instead of hundreds
    const heap = new Map(), gather = (mat, geo, m) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) g.applyMatrix4(m); (heap.get(mat) || heap.set(mat, []).get(mat)).push(g); };
    const pour = () => { const out = new Map(); heap.forEach((list, mat) => { const m = new T.Mesh(joinGeo(T, list), mat); sc.add(m); out.set(mat, m); }); heap.clear(); return out; };
    const panel = (x1, y1, x2, y2, z1, z2) => {
      // face the inside of the arena: wind the quad so its normal points toward the centre
      const nx = -(y2 - y1), ny = x2 - x1;
      if (nx * -(x1 + x2) + ny * -(y1 + y2) < 0) { [x1, x2] = [x2, x1]; [y1, y2] = [y2, y1]; }
      const geo = new T.BufferGeometry();
      const v = [x1, z1, y1, x2, z1, y2, x2, z2, y2, x1, z1, y1, x2, z2, y2, x1, z2, y1].map((n) => n * SC);
      const L2 = Math.hypot(x2 - x1, y2 - y1) / 700, h1 = z1 / 700, h2 = z2 / 700; // one hex tile every ~700 uu
      geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute([0, h1, L2, h1, L2, h2, 0, h1, L2, h2, 0, h2], 2));
      geo.computeVertexNormals();
      gather(wallMat, geo); gather((x1 + x2) / 2 < 0 ? hexA : hexB, geo);
    };
    // the curved ramps between the floor and the walls (quarter pipes) and under the ceiling: drawn from the physics
    // engine's own arena mesh, so the ball and the cars roll on exactly the surface that is shown
    const R = 256, rampMat = new T.MeshStandardMaterial({ color: 0x1c3d25, roughness: 0.9, metalness: 0, side: T.FrontSide });
    const ceilMat = new T.MeshStandardMaterial({ color: 0xa9c2ec, transparent: true, opacity: 0.1, roughness: 0.1, metalness: 0.2, side: T.FrontSide, depthWrite: false });
    const PM = physMesh();
    if (PM) {
      const lo = [], hi = [], v = PM.verts, U = 50 * SC;
      for (let i = 0; i < PM.tris.length; i += 3) {
        const ids = [PM.tris[i], PM.tris[i + 1], PM.tris[i + 2]]; // (the axes swap below mirrors the winding: the faces then point into the arena)
        const zs = ids.map((k) => v[k * 3 + 2] * 50), ys = ids.map((k) => Math.abs(v[k * 3 + 1] * 50));
        if (Math.max(...ys) > L + 2) continue; // the goals: drawn as frames and nets below
        const tri = ids.map((k) => [v[k * 3 + 1] * U, v[k * 3 + 2] * U, v[k * 3] * U]); // three.js: (along, up, across)
        if (Math.max(...zs) <= R + 4) lo.push(...tri.flat()); else if (Math.min(...zs) >= CEIL - 516) hi.push(...tri.flat());
      }
      [[lo, rampMat, true], [hi, ceilMat, false]].forEach(([arr, mat, shade]) => {
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(arr, 3)); geo.computeVertexNormals();
        if (shade) {
          // the floor ramps shaded so the curve reads: grass at the foot, rising to the team colour of that half at the top
          const cB = new T.Color(hexNum(BLUE)), cO = new T.Color(hexNum(ORANGE)), cc = new T.Color(), ca = new T.Float32BufferAttribute(new Float32Array(arr.length), 3); geo.setAttribute('color', ca);
          this.rampTint = (grass) => { const g0 = new T.Color(grass); for (let i = 0; i < arr.length; i += 3) { const t = Math.min(1, arr[i + 1] / (R * SC)); cc.copy(g0).lerp(arr[i] < 0 ? cB : cO, 0.1 + 0.5 * Math.pow(t, 0.9)).multiplyScalar(0.62); ca.setXYZ(i / 3, cc.r, cc.g, cc.b); } ca.needsUpdate = true; };
          this.rampTint(0x24502c);
          mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: T.FrontSide });
          // height lines across the ramp (every 64 uu): where each triangle crosses that height
          const seg = [];
          [64, 128, 192].forEach((h) => { const y = h * SC;
            for (let i = 0; i < arr.length; i += 9) {
              const P3 = [0, 1, 2].map((k) => [arr[i + k * 3], arr[i + k * 3 + 1], arr[i + k * 3 + 2]]), pts = [];
              for (let k = 0; k < 3; k++) { const a = P3[k], b = P3[(k + 1) % 3]; if ((a[1] - y) * (b[1] - y) < 0) { const f = (y - a[1]) / (b[1] - a[1]); pts.push(a[0] + (b[0] - a[0]) * f, y + 0.01, a[2] + (b[2] - a[2]) * f); } }
              if (pts.length === 6) seg.push(...pts);
            } });
          const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(seg, 3));
          sc.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })));
        }
        const m = new T.Mesh(geo, mat); m.receiveShadow = shade; sc.add(m);
      });
    }
    // the walls: the side walls, then round each rounded corner and along the back wall to the goal post, full height
    const runs = [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([sx, sy]) => wallRun(sx, sy));
    runs.forEach((r) => { for (let i = 0; i < r.length - 1; i++) panel(r[i][0], r[i][1], r[i + 1][0], r[i + 1][1], 0, CEIL); });
    [-1, 1].forEach((s) => panel(s * L, GW, s * L, -GW, GH, CEIL)); // above the goal mouths
    if (!PM) { // (without the physics mesh: the classic straight-cut ramps)
      const ramp = (x1, y1, x2, y2, top) => {
        let nx = -(y2 - y1), ny = x2 - x1; const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
        if (nx * -(x1 + x2) + ny * -(y1 + y2) < 0) { nx = -nx; ny = -ny; }
        const N = 12, pos = [], idx = [];
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * Math.PI / 2, d = R * (1 - Math.sin(a)), z = top ? CEIL - R * (1 - Math.cos(a)) : R * (1 - Math.cos(a));
          [[x1, y1], [x2, y2]].forEach(([x, y]) => pos.push((x + nx * d) * SC, z * SC, (y + ny * d) * SC));
          if (i) { const b = (i - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
        }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
        if ((geo.attributes.normal.getY(0) < 0) !== !!top) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } geo.setIndex(idx); geo.computeVertexNormals(); }
        const m = new T.Mesh(geo, top ? ceilMat : rampMat); m.receiveShadow = !top; sc.add(m);
      };
      runs.forEach((r) => { for (let i = 0; i < r.length - 1; i++) { ramp(r[i][0], r[i][1], r[i + 1][0], r[i + 1][1]); ramp(r[i][0], r[i][1], r[i + 1][0], r[i + 1][1], true); } });
    }
    // light strips: along the top of the floor ramp (blue half / orange half), under the ceiling and part way up
    const stripMats = {}, strip = (x1, y1, x2, y2, z, h, col, op) => {
      const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy);
      const o = op == null ? 0.9 : op, key = hexNum(col) + '|' + o; let mat = stripMats[key];
      if (!mat) { mat = stripMats[key] = new T.MeshBasicMaterial({ color: hexNum(col), transparent: true, opacity: o }); (this.strips = this.strips || []).push({ m: { material: mat }, col: mat.color.getHex(), op: o }); }
      gather(mat, new T.BoxGeometry(l * SC, h * SC, 0.12), new T.Matrix4().makeRotationY(-Math.atan2(dy, dx)).setPosition(((x1 + x2) / 2) * SC, z * SC, ((y1 + y2) / 2) * SC));
    };
    runs.forEach((r) => { for (let i = 0; i < r.length - 1; i++) { const [x1, y1] = r[i], [x2, y2] = r[i + 1], col = x1 + x2 < 0 ? BLUE : ORANGE; strip(x1, y1, x2, y2, R, 26, col, 0.95); strip(x1, y1, x2, y2, CEIL - 512, 14, th ? th.a : '#9fb4e0', 0.55); strip(x1, y1, x2, y2, 640, 8, col, 0.35); } });
    // goals: frame, glowing mouth, nets
    [[-1, BLUE], [1, ORANGE]].forEach(([s, col]) => {
      const c = hexNum(col);
      const frame = new T.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.6, roughness: 0.25, emissive: c, emissiveIntensity: 0.35 });
      [-1, 1].forEach((e) => { const post = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, GH * SC, 12), frame); post.position.set(s * L * SC, (GH / 2) * SC, e * GW * SC); post.castShadow = true; sc.add(post); });
      const bar = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 2 * GW * SC, 12), frame); bar.rotation.x = Math.PI / 2; bar.position.set(s * L * SC, GH * SC, 0); sc.add(bar);
      const net = new T.MeshBasicMaterial({ map: netTexture(T, col === BLUE ? 'rgba(140,200,255,0.55)' : 'rgba(255,180,150,0.55)'), transparent: true, side: T.DoubleSide, depthWrite: false });
      const back = new T.Mesh(new T.PlaneGeometry(2 * GW * SC, GH * SC), net); back.rotation.y = Math.PI / 2; back.position.set(s * (L + GD) * SC, (GH / 2) * SC, 0); sc.add(back);
      const roof = new T.Mesh(new T.PlaneGeometry(GD * SC, 2 * GW * SC), net); roof.rotation.x = Math.PI / 2; roof.position.set(s * (L + GD / 2) * SC, GH * SC, 0); sc.add(roof);
      [-1, 1].forEach((e) => { const side = new T.Mesh(new T.PlaneGeometry(GD * SC, GH * SC), net); side.position.set(s * (L + GD / 2) * SC, (GH / 2) * SC, e * GW * SC); sc.add(side); });
      const glow = new T.Mesh(new T.PlaneGeometry(2 * GW * SC, GH * SC), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.08, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      glow.rotation.y = Math.PI / 2; glow.position.set(s * (L + 2) * SC, (GH / 2) * SC, 0); sc.add(glow);
      this['goalGlow' + (s < 0 ? 'A' : 'B')] = glow;
      strip(s * L, -GW, s * L, GW, GH + 30, 20, col, 1);
    });
    pour();
  };

  /** What stands round the pitch: the arena of this game (js/stadiums.js) - sky, light, turf and buildings. Called again when
   *  the series moves on to the next one. */
  View3D.prototype.setStadium = function (id) {
    const T = this.T, sc = this.scene, th = this.pitch.theme || null, RS = global.RLStadiums; this.stadiumId = id || null;
    if (!RS) return;
    if (this.env) { sc.remove(this.env.group); this.env.dispose(); this.env = null; }
    const env = this.env = RS.build(id, { T, canvasTex, theme: th, BLUE, ORANGE, small: this.qual.small, teams: this.pitch.teams,
      boards: () => boardTexture(T, th, th && th.name ? th.name : 'Rocket League Championship Series') });
    sc.add(env.group);
    const K = env.look; sc.background.setHex(K.fog[0]).convertSRGBToLinear(); sc.fog.color.copy(sc.background); sc.fog.near = K.fog[1]; sc.fog.far = K.fog[2];
    this.hemi.color.setHex(K.hemi[0]); this.hemi.groundColor.setHex(K.hemi[1]); this.hemi.intensity = K.hemi[2]; this.key.color.setHex(K.key[0]); this.key.intensity = K.key[1];
    if (this.bloom) this.bloom.strength = K.bloom;
    const old = this.floor.material.map; this.floor.material.map = turfTexture(T, th, env.turf); this.floor.material.needsUpdate = true; if (old) old.dispose();
    if (this.rampTint) this.rampTint(env.turf.ramp);
  };

  View3D.prototype.buildPads = function () {
    const T = this.T;
    const bases = []; let baseM = null;
    this.padMeshes = this.pitch.pads.map((p) => {
      const g = new T.Group(); g.position.set(p.x * SC, 0, p.y * SC);
      const baseMat = new T.MeshStandardMaterial({ color: 0x1a2030, metalness: 0.5, roughness: 0.5 });
      const base = new T.Mesh(new T.CylinderGeometry(p.big ? 1.25 : 0.8, p.big ? 1.4 : 0.9, 0.12, 20), baseMat); base.position.set(p.x * SC, 0.06, p.y * SC); base.updateMatrix(); bases.push(base.geometry.toNonIndexed().applyMatrix4(base.matrix)); baseM = baseM || baseMat;
      let orb = null;
      if (p.big) {
        orb = new T.Mesh(new T.SphereGeometry(0.5, 18, 14), new T.MeshStandardMaterial({ color: 0xff8a2a, emissive: 0xff6a10, emissiveIntensity: 1.6, roughness: 0.4 }));
        orb.position.y = 1.0; g.add(orb);
        const halo = new T.Mesh(new T.SphereGeometry(0.85, 16, 12), new T.MeshBasicMaterial({ color: 0xff7a20, transparent: true, opacity: 0.18, blending: T.AdditiveBlending, depthWrite: false }));
        orb.add(halo);
      }
      const disc = new T.Mesh(new T.RingGeometry(p.big ? 0.75 : 0.32, p.big ? 1.1 : 0.62, 24), new T.MeshBasicMaterial({ color: p.big ? 0xff7a20 : 0xffb347, transparent: true, opacity: 0.8, depthWrite: false }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.13; g.add(disc);
      this.scene.add(g);
      return { p, g, orb, disc };
    });
    if (bases.length) { const m = new T.Mesh(joinGeo(T, bases), baseM); m.receiveShadow = true; this.scene.add(m); }
  };

  View3D.prototype.buildBall = function () {
    const T = this.T;
    const m = new T.Mesh(new T.SphereGeometry(BR * SC * BALL_VIS, 40, 28), new T.MeshStandardMaterial({ map: ballTexture(T), metalness: 0.35, roughness: 0.38, emissive: 0x3a4a66, emissiveIntensity: 0.18 }));
    m.castShadow = true;
    this.scene.add(m);
    this.ballMesh = m;
    // under-ball marker: a soft ring on the floor so the ball's height reads in any camera
    const mk = new T.Mesh(new T.RingGeometry(0.75, 1, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false }));
    mk.rotation.x = -Math.PI / 2; this.scene.add(mk); this.ballMark = mk;
    this.trail = [];
  };

  /** The ball model and texture you sent (models/ball), sized to the ball; the plain sphere stays until it loads. */
  View3D.prototype.loadBallModel = function () {
    const T = this.T; if (!T.GLTFLoader) return;
    try {
      loadModel(T, 'models/ball/ball.json', (gltf) => {
        if (this.disposed) return;
        try {
          const m = gltf.scene, box = new T.Box3().setFromObject(m), sz = box.getSize(new T.Vector3()), ctr = box.getCenter(new T.Vector3());
          const r = Math.max(sz.x, sz.y, sz.z) / 2, k = (BR * SC * BALL_VIS) / r;
          const tex = new T.TextureLoader().load('models/ball/ball_d.webp'); tex.flipY = false; tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.encoding = T.sRGBEncoding; tex.anisotropy = 4; // the model's UVs sit one tile up (v 1..2)
          const main = new T.MeshStandardMaterial({ map: tex, metalness: 0.3, roughness: 0.42, emissive: 0x1fd6a8, emissiveIntensity: 0 });
          const glow = new T.MeshBasicMaterial({ color: 0x29f0c0 });
          m.traverse((o) => { if (o.isMesh) { o.material = o.material && o.material.name === 'Mat.4' ? glow : main; o.castShadow = true; } });
          const g = new T.Group(); g.add(m); m.position.set(-ctr.x, -ctr.y, -ctr.z); g.scale.setScalar(k);
          this.ballMesh.material.visible = false; this.ballMesh.add(g); this.ballMat = main;
        } catch (e) { /* keep the sphere */ }
      });
    } catch (e) { /* keep the sphere */ }
  };
  View3D.prototype.buildCars = function () {
    const T = this.T;
    const teams = this.pitch.teams || [];
    loadFennec(T, () => { if (this.disposed || !this.carViews) return; const l = this.carViews.slice(), next = () => { if (this.disposed || !l.length) return; try { fitFennec(T, l.shift(), this.scene); } catch (e) { /* keep the procedural car */ } setTimeout(next, 16); }; next(); }); // (one car at a time, so the page keeps moving)
    const looks = global.RLDecals ? global.RLDecals.pick(this.pitch.cars.map((k) => k.name), this.pitch.cars.map((k) => teams[k.side === 'A' ? 0 : 1]), this.pitch.cars.map((k) => k.side)) : [];
    if (global.RLDecals) global.RLDecals.ready(teams).then(() => { if (!this.disposed && this.carViews) this.relook(true); }); // (once both logos are there: home, away or third)
    this.carViews = this.pitch.cars.map((k, ci) => {
      const team = teams[k.side === 'A' ? 0 : 1] || {};
      const bodyHex = hexNum(k.side === 'A' ? BLUE : ORANGE);
      let acc = team.color ? hexNum(team.color) : 0xffffff;
      if (Math.abs(acc - bodyHex) < 0x101010) acc = 0xffffff;
      const car = buildCar(T, bodyHex, acc, DESIGNS[1]); // the Fennec-style body until the Fennec model has loaded
      const root = new T.Group(), yaw = new T.Group(), tilt = new T.Group();
      car.model.scale.setScalar(SC * CAR_VIS);
      car.model.position.y = -17 * SC * CAR_VIS; // pivot at the hitbox centre (17 uu above the floor)
      tilt.add(car.model); yaw.add(tilt); root.add(yaw);
      this.scene.add(root);
      return { k, team, host: this.pitch.theme || null, decal: looks[ci], root, yaw, tilt, car, spin: 0, lastX: k.x, lastY: k.y, wasDead: false, wallBlend: 0 };
    });
  };

  /** The decals were changed (js/app.js, the picker): repaint the cars that are on the pitch. */
  View3D.prototype.relook = function (again) {
    const D = global.RLDecals; if (!D || !this.carViews) return; const now = D.pick(this.carViews.map((cv) => cv.k.name), this.carViews.map((cv) => cv.team), this.carViews.map((cv) => cv.k.side));
    D.wait(now).then((late) => { if (late && !this.disposed && this.carViews) this.carViews.forEach((cv, i) => { if (D.isTeam(cv.decal) && cv.body) try { setLook(cv.body, carLook(this.T, cv, cv.team, cv.host)); } catch (e) { /* keep the old one */ } }); });
    this.carViews.forEach((cv, i) => { if (cv.decal === now[i] && !(again && cv.plain && D.isTeam(now[i]))) return; cv.decal = now[i]; if (cv.body) { try { setLook(cv.body, carLook(this.T, cv, cv.team, cv.host)); } catch (e) { /* keep the old one */ } } });
  };

  /* ---------- the garage: one car on its own, for the decal picker ---------- */
  function Garage(canvas, opts) {
    const T = global.THREE, o = opts || {}; this.T = T; this.canvas = canvas; this.angle = o.angle == null ? 0.75 : o.angle; this.tilt = 0.42; this.px = o.px || 0; this.body = null; this.want = null;
    this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!o.still }); this.r.outputEncoding = T.sRGBEncoding; this.r.toneMapping = T.ACESFilmicToneMapping; this.r.toneMappingExposure = 0.92;
    this.sc = new T.Scene(); this.sc.add(new T.HemisphereLight(0xffffff, 0x4a5470, 0.85)); const d = new T.DirectionalLight(0xffffff, 1.05); d.position.set(80, 160, 120); this.sc.add(d); const b = new T.DirectionalLight(0xbcd0ff, 0.35); b.position.set(-90, 60, -110); this.sc.add(b);
    this.cam = new T.PerspectiveCamera(28, 1.6, 1, 2000); this.size(o.w || 320, o.h || 200);
    this.ready = new Promise((ok) => loadFennec(T, () => { if (this.gone) return; this.body = makeFennec(T, 'A').group; this.sc.add(this.body); ok(); }));
  }
  Garage.prototype.size = function (w, h) { this.r.setPixelRatio(Math.min(2, global.devicePixelRatio || 1)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.draw(); };
  Garage.prototype.draw = function () { if (this.gone || !this.body) return; const a = this.angle, t = this.tilt, R = 218 * Math.max(1, 1.5 / this.cam.aspect); this.cam.position.set(14 + Math.cos(a) * Math.cos(t) * R, 16 + Math.sin(t) * R, Math.sin(a) * Math.cos(t) * R); this.cam.lookAt(14, 16, 0); this.r.render(this.sc, this.cam); };
  /** look: { decal, side, name, team (colour), host (theme), cols: [A, B] } */
  Garage.prototype.show = function (L) { if (!this.body) return; setLook(this.body, carLook(this.T, { decal: L.decal, k: { side: L.side, name: L.name } }, { color: L.team }, L.host || null, L.cols, this.px)); this.draw(); };
  Garage.prototype.dispose = function () { this.gone = true; try { this.r.dispose(); this.r.forceContextLoss(); } catch (e) { /* ignore */ } };

  /* ---------- mounting into the page ---------- */
  View3D.prototype.mount = function (wrap) {
    if (!wrap) return;
    this.wrap = wrap;
    const ref = wrap.querySelector('.pitch-overlay');
    if (this.canvas.parentNode !== wrap) wrap.insertBefore(this.canvas, ref || null);
    if (this.hud.parentNode !== wrap) wrap.insertBefore(this.hud, ref || null);
    wrap.classList.add('is-3d');
    this.resize();
  };
  View3D.prototype.unmount = function () {
    if (this.wrap) this.wrap.classList.remove('is-3d');
    [this.canvas, this.hud].forEach((c) => c.parentNode && c.parentNode.removeChild(c));
    this.wrap = null;
  };
  /** The view's shape follows the space it has: full screen fills the screen, wide pages get a 16:9 broadcast frame,
      tablets 16:10 and phones a taller 4:3 so the field is not a thin strip. */
  View3D.prototype.aspectFor = function (w) {
    const fs = this.wrap && this.wrap.classList.contains('fs-fill'); // full screen (js/app.js setFull)
    if (fs) return Math.max(0.6, this.wrap.clientWidth / Math.max(1, this.wrap.clientHeight));
    return w >= 900 ? 16 / 9 : w >= 560 ? 16 / 10 : 4 / 3;
  };
  View3D.prototype.resize = function (force) {
    const w = Math.max(280, (this.wrap && this.wrap.clientWidth) || VW), asp = this.aspectFor(w), h = Math.round(w / asp);
    const dpr = Math.min(this.qual.dprCap, global.devicePixelRatio || 1);
    if (!force && w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr; this.vh = Math.round(VW / asp); // the 2D layer is drawn 1100 wide and as tall as the shape needs
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(dpr); this.composer.setSize(w, h); }
    this.canvas.style.height = h + 'px'; this.hud.style.height = h + 'px'; // (the overlay may stand under the picture)
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const hd = Math.min(2, global.devicePixelRatio || 1);
    this.hud.width = VW * hd; this.hud.height = this.vh * hd; this.hctx.setTransform(hd, 0, 0, hd, 0, 0);
    this.parts.mat.uniforms.uScale.value = (h * dpr) / (2 * Math.tan((this.fov * Math.PI) / 360));
  };
  /** Keep the frame rate up: watch how long frames take and lower (or raise again) resolution, shadows and particles. */
  View3D.prototype.adapt = function () {
    const now = performance.now(), Q = this.qual;
    if (this.lastFrame) { const ft = Math.min(250, now - this.lastFrame); Q.ft = Q.ft ? Q.ft * 0.95 + ft * 0.05 : ft; }
    this.lastFrame = now;
    if (!Q.ft || now - Q.checked < 2500) return;
    Q.checked = now;
    const fps = 1000 / Q.ft;
    if (fps < 32) {
      if (Q.bloom) Q.bloom = false;
      else if (Q.dprCap > 1.01) Q.dprCap = Math.max(1, Q.dprCap - 0.5);
      else if (Q.shadows) this.setShadows(false);
      else if (Q.dprCap > 0.66) Q.dprCap = Math.max(0.66, Q.dprCap - 0.17);
      Q.parts = Math.max(0.35, Q.parts - 0.25);
    } else if (fps > 56 && now - Q.raised > 6000) {
      Q.raised = now;
      if (Q.dprCap < 1) Q.dprCap = Math.min(1, Q.dprCap + 0.17);
      else if (!Q.shadows && !Q.noShadows) this.setShadows(true);
      else if (Q.dprCap < Q.maxDpr) Q.dprCap = Math.min(Q.maxDpr, Q.dprCap + 0.5);
      else if (this.composer && !Q.bloom) Q.bloom = true;
      Q.parts = Math.min(1, Q.parts + 0.25);
    }
  };
  View3D.prototype.setShadows = function (on) {
    this.qual.shadows = on; this.renderer.shadowMap.enabled = on;
    this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
  };
  View3D.prototype.dispose = function () {
    this.disposed = true;
    this.unmount();
    if (this.io) this.io.disconnect();
    try { this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); }); } catch (e) { /* best effort */ }
    try { this.renderer.dispose(); this.renderer.forceContextLoss(); } catch (e) { /* ignore */ }
  };
  View3D.prototype.setCam = function (mode) { this.cam.mode = mode; this.focus = null; };
  View3D.prototype.setReplays = function (on) { this.cam.replays = !!on; if (!on) this.replay = null; };

  /* ---------- goals and replays ---------- */
  /** How much longer the app should hold play after a goal for the replay (ms), by playback speed. */
  View3D.prototype.replayMs = function (speed) {
    if (!this.cam.replays || speed > 4) return 0;
    return Math.round(((REPLAY_PRE + REPLAY_POST) / this.replayRate(speed)) * 1000 + 500);
  };
  View3D.prototype.replayRate = function (speed) { return 0.62 * Math.sqrt(Math.max(1, speed || 1)); };
  /** The app tells us a goal happened (the event, with scorer and assist). */
  View3D.prototype.onGoal = function (e, speed) {
    this.goalInfo = { e, side: e.side, at: performance.now() / 1000, speed: speed || 1, boom: null };
    this.shake = 0.6;
  };
  View3D.prototype.replaying = function () { return !!this.replay; };
  /** Should the app hold the kickoff? (a goal replay is still to come or running) */
  View3D.prototype.holdPlay = function () { const G = this.goalInfo; return !!(G && !G.done && this.cam.replays && G.speed <= 4 && this.wrap); };
  View3D.prototype.skipReplay = function () { this.replay = null; if (this.goalInfo) this.goalInfo.done = true; };
  /** A new game or kickoff: forget the replay buffer. */
  View3D.prototype.reset = function () { this.snaps = []; this.replay = null; this.goalInfo = null; this.trail = []; this.focus = null; this.intro = { start: null }; };

  /** The match jumps to another moment: nothing of before is kept, and no fly-in. */
  View3D.prototype.cut = function () { this.snaps = []; this.replay = null; this.goalInfo = null; this.trail = []; this.focus = null; this.shake = 0; };

  View3D.prototype.snapshot = function () {
    const P = this.pitch, b = P.ball;
    return {
      t: this.clock, hidden: !!P.hidden,
      ball: { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz },
      cars: P.cars.map((k) => ({ rot: k.rot ? { f: k.rot.f.slice(), u: k.rot.u.slice() } : null, x: k.x, y: k.y, z: k.z, hd: k.hd, v: k.v, vz: k.vz || 0, boosting: k.boosting, dead: k.dead, wall: k.wall, air: k.air, roll: k.roll || 0, spin: k.spin || 0, tornado: k.tornado, jumpT: k.jumpT || 0, landT: k.landT || 0, hasFlip: k.hasFlip, boost: k.boost, nose: k.nose, flip: k.flip ? { kind: k.flip.kind, t: k.flip.t, dur: k.flip.dur, side: k.flip.side, hd0: k.flip.hd0 } : null })),
    };
  };
  /** The state at buffer time t (interpolated between snapshots). */
  View3D.prototype.sampleAt = function (t) {
    const S = this.snaps;
    if (!S.length) return null;
    let i = 1; while (i < S.length && S[i].t < t) i++;
    if (i >= S.length) return S[S.length - 1];
    const a = S[i - 1], c = S[i], f = clamp((t - a.t) / Math.max(1e-6, c.t - a.t), 0, 1);
    const mix = (p, q) => lerp(p, q, f);
    return {
      t, hidden: f < 0.5 ? a.hidden : c.hidden,
      ball: { x: mix(a.ball.x, c.ball.x), y: mix(a.ball.y, c.ball.y), z: mix(a.ball.z, c.ball.z), vx: c.ball.vx, vy: c.ball.vy, vz: c.ball.vz },
      cars: a.cars.map((p, j) => { const q = c.cars[j]; const rot = p.rot && q.rot ? { f: [0, 1, 2].map((i) => mix(p.rot.f[i], q.rot.f[i])), u: [0, 1, 2].map((i) => mix(p.rot.u[i], q.rot.u[i])) } : (f < 0.5 ? p : q).rot; return Object.assign({}, f < 0.5 ? p : q, { rot, x: mix(p.x, q.x), y: mix(p.y, q.y), z: mix(p.z, q.z), hd: lerpAng(p.hd, q.hd, f), roll: mix(p.roll, q.roll), spin: mix(p.spin, q.spin), nose: p.nose != null && q.nose != null ? mix(p.nose, q.nose) : (f < 0.5 ? p.nose : q.nose), flip: p.flip && q.flip && p.flip.kind === q.flip.kind ? Object.assign({}, q.flip, { t: mix(p.flip.t, q.flip.t) }) : (f < 0.5 ? p.flip : q.flip) }); }),
    };
  };

  /* ---------- effects from the simulation ---------- */
  View3D.prototype.ring = function (x, y, z, col, r, max, delay) {
    const R = this.rings.find((q) => !q.on) || this.rings.reduce((p, q) => (q.life / q.max > p.life / p.max ? q : p));
    const c = parseColor(col);
    Object.assign(R, { on: true, life: 0, max: max || 0.7, r: Math.max(0.5, r * SC), delay: delay || 0, x: x * SC, y: Math.max(0.05, z * SC), z: y * SC, a: c[3] });
    R.m.material.color.setRGB(c[0], c[1], c[2]);
  };
  /** Take the 2D pitch's effect queue (bursts, rings, labels) and play it in 3D. */
  View3D.prototype.pullFx = function () {
    const P = this.pitch;
    if (!P.fx || !P.fx.length) return;
    P.fx.forEach((f) => {
      if (f.k === 'p') {
        const c = parseColor(f.color), z = f.z || 0;
        this.parts.add(f.x * SC, Math.max(0.2, z * SC + 0.3), f.y * SC, f.vx * SC * 0.8, rnd(2, 9), f.vy * SC * 0.8, [c[0], c[1], c[2], 0.95], rnd(0.35, 0.7), f.max || 0.8, { gr: 14, drag: 2.2 });
      } else if (f.k === 'ring') this.ring(f.x, f.y, f.z || 0, f.color, f.r, f.max, f.delay);
      else if (f.k === 'txt') (this.texts = this.texts || []).push({ car: f.car, text: f.text, life: 0, max: f.max || 1.2 });
      else if (f.k === 'wh') { const cv = this.carViews.find((v) => v.k === f.car); if (cv) cv.wheelFlash = 0.55; }
    });
    P.fx = [];
  };

  /* ---------- per frame ---------- */
  /** dtReal: seconds since the last frame; countdown: '3', '2', '1', 'GO!' or null; simDt: game seconds simulated this frame */
  View3D.prototype.render = function (dtReal, countdown, simDt) {
    const dt = clamp(dtReal || 0, 0, 0.1);
    this.real = performance.now() / 1000; // goal and replay timing follow the wall clock (frames can be slow)
    this.resize();
    const P = this.pitch;
    if ((P.stadium || null) !== this.stadiumId) this.setStadium(P.stadium); // the next game of the series: the next arena
    // record the replay buffer (game time) while play is live
    const sd = Math.max(0, simDt || 0);
    if (!this.replay) {
      this.clock += sd;
      const last = this.snaps[this.snaps.length - 1];
      if (sd > 0 && (!last || this.clock - last.t >= 1 / 60)) { this.snaps.push(this.snapshot()); while (this.snaps.length && this.snaps[0].t < this.clock - 7) this.snaps.shift(); }
    }
    // goal timeline: hold on the explosion, then the replay
    const G = this.goalInfo;
    if (G && !G.done) {
      if (!G.boom && P.hidden) { G.boom = this.real; G.clock = this.clock; this.goalBoom(G); }
      if (G.boom && !this.replay && this.cam.replays && G.speed <= 4 && this.real - G.boom > 1.8 && this.snaps.length > 10) {
        const from = Math.max(this.snaps[0].t, G.clock - REPLAY_PRE), to = Math.min(this.clock, G.clock + REPLAY_POST);
        this.replay = { t: from, from, to, start: this.real, rate: this.replayRate(G.speed), side: G.side, e: G.e, boomed: false };
        this.trail = [];
      }
      if (!G.boom && this.real - G.at > 7) G.done = true; // the ball never exploded on screen
      if (G.boom && !this.replay && this.real - G.boom > 1.5 && this.snaps.length <= 10) G.done = true; // nothing recorded to replay
      if (G.boom && !this.replay && (this.real - G.boom > 14 || (!P.hidden && this.real - G.boom > 0.5) || (!(this.cam.replays && G.speed <= 4) && this.real - G.boom > 2.6))) G.done = true; // kickoff reset, or no replay to show
    }
    let state = null;
    if (this.replay) {
      const R = this.replay;
      R.t = R.from + (this.real - R.start) * R.rate;
      if (R.t >= R.to) { this.replay = null; if (G) G.done = true; this.trail = []; }
      else state = this.sampleAt(R.t);
      if (state && state.hidden && !R.boomed) { R.boomed = true; this.boomAt(state.ball, R.side); this.flash.color.setHex(hexNum(R.side === 'A' ? BLUE : ORANGE)); this.flash.position.set(state.ball.x * SC, 4, state.ball.y * SC); this.flashT = 1; }
    }
    if (!state) state = { live: true, hidden: P.hidden, ball: P.ball, cars: P.cars };
    this.pullFx();
    this.applyState(state, dt);
    this.parts.density = this.qual.parts;
    this.parts.step(dt);
    this.stepRings(dt);
    this.flashT = Math.max(0, this.flashT - dt * 0.9); this.flash.intensity = this.flashT * this.flashT * 6;
    this.countdown = countdown;
    this.direct(state, dt);
    { const cp = this.camera.position, far = (this.qual.small ? 11 : 17) * 50 / Math.max(20, this.camera.fov); this.carViews.forEach((cv) => { if (!cv.lo) return; const d = cp.distanceTo(cv.root.position), on = d > far * (cv.lo.visible ? 0.9 : 1.05); if (on !== cv.lo.visible) { cv.lo.visible = on; cv.hi.visible = !on; } }); }
    if (this.env) { this.env.see(this.camera.position); if (!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches)) this.env.tick(this.real, this.goalCard && this.real - this.goalCard.at < 6 && this.real >= this.goalCard.at ? 1 - Math.max(0, this.real - this.goalCard.at - 3.5) / 2.5 : 0, this.goalCard && this.goalCard.side); this.env.score(this.info); }
    if (!this.visible || this.lost) return; // scrolled away (or the GPU dropped us): keep the logic, skip the drawing
    this.adapt();
    if (this.composer && this.qual.bloom) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    this.pulseStrips();
    this.drawHud(state, countdown, dt);
  };

  /** The goal explosion in the net (team colours, sparks, rings and a camera kick). */
  View3D.prototype.goalBoom = function (G) {
    // the burst itself arrives through the simulation's effects (explode); here: a flash of light in the scorer's colour
    this.shake = Math.max(this.shake, 0.7);
    const b = this.pitch.ball, col = hexNum(G.side === 'A' ? BLUE : ORANGE);
    this.flash.color.setHex(col); this.flash.position.set(b.x * SC, 4, b.y * SC); this.flashT = 1;
    // the scorer's card on screen, the arena's light strips pulsing in the scorer's colour, streamers out of the goal mouth
    this.goalCard = { at: this.real, e: G.e || {}, side: G.side };
    const s = G.side === 'A' ? 1 : -1, c3 = parseColor(G.side === 'A' ? BLUE : ORANGE);
    for (let i = 0; i < 160; i++) {
      const y = rnd(-GW, GW), up = rnd(14, 30), out = -s * rnd(2, 9), white = i % 3 === 0;
      this.parts.add(s * L * SC, rnd(0.4, GH * SC), y * SC, out, up, rnd(-4, 4), white ? [1, 1, 1, 1] : [c3[0], c3[1], c3[2], 1], rnd(0.18, 0.36), rnd(1.4, 2.4));
    }
  };
  /** The arena's light strips pulse in the scoring team's colour for a moment after a goal, then go back. */
  View3D.prototype.pulseStrips = function () {
    const C = this.goalCard, on = C && this.real - C.at < 2.4;
    if (!this.strips) return;
    if (on) {
      const p = this.real - C.at, k = (0.55 + 0.45 * Math.sin(p * 14)) * (p < 1.8 ? 1 : (2.4 - p) / 0.6), col = hexNum(C.side === 'A' ? BLUE : ORANGE);
      this.strips.forEach((S) => { S.m.material.color.setHex(col); S.m.material.opacity = Math.min(1, S.op * 0.4 + k); });
      this.stripsLit = true;
    } else if (this.stripsLit) { this.strips.forEach((S) => { S.m.material.color.setHex(S.col); S.m.material.opacity = S.op; }); this.stripsLit = false; }
  };
  View3D.prototype.boomAt = function (b, side) {
    const col = parseColor(side === 'A' ? BLUE : ORANGE);
    for (let i = 0; i < 110; i++) { const a = rnd(0, Math.PI * 2), u = rnd(-0.2, 1), v = rnd(8, 34); this.parts.add(b.x * SC, Math.max(0.6, b.z * SC), b.y * SC, Math.cos(a) * v * Math.sqrt(1 - u * u), u * v + 4, Math.sin(a) * v * Math.sqrt(1 - u * u), i % 4 ? [col[0], col[1], col[2], 1] : [1, 1, 1, 1], rnd(0.5, 1.1), rnd(0.6, 1.4), { gr: 9, drag: 1.6 }); }
    for (let i = 0; i < 3; i++) this.ring(b.x, b.y, 0, side === 'A' ? BLUE : ORANGE, 1800 + i * 1000, 0.8, i * 0.1);
    this.shake = Math.max(this.shake, 0.6);
  };

  View3D.prototype.stepRings = function (dt) {
    this.rings.forEach((R) => {
      if (!R.on) return;
      if (R.delay > 0) { R.delay -= dt; R.m.visible = false; return; }
      R.life += dt; const p = R.life / R.max;
      if (p >= 1) { R.on = false; R.m.visible = false; return; }
      R.m.visible = true; R.m.position.set(R.x, R.y, R.z);
      const s = R.r * (0.15 + 0.85 * (1 - Math.pow(1 - p, 2))); R.m.scale.set(s, 1, s);
      R.m.material.opacity = (1 - p) * 0.6 * (R.a == null ? 1 : R.a);
    });
  };

  /** Put cars, ball and pads where the state says, and animate wheels, flames, flips and trails. */
  View3D.prototype.applyState = function (S, dt) {
    const T = this.T;
    // ball
    const b = S.ball, bm = this.ballMesh, vis = !S.hidden;
    bm.visible = vis; this.ballMark.visible = vis;
    if (vis) {
      const lift = Math.max(0, BR * (BALL_VIS - 1)); // the bigger ball should still sit on the floor
      bm.position.set(b.x * SC, (b.z + lift * clamp(1 - (b.z - BR) / 400, 0, 1)) * SC, b.y * SC);
      const vh = Math.hypot(b.vx, b.vy);
      if (vh > 1) { this.tmp.set(b.vy, 0, -b.vx).normalize(); this.q.setFromAxisAngle(this.tmp, Math.min(6, vh / (BR * BALL_VIS)) * dt * (S.live ? 1 : this.replay ? this.replay.rate : 1)); bm.quaternion.premultiply(this.q); } // rolling, but never faster than RL's 6 rad/s
      this.ballMark.position.set(b.x * SC, 0.04, b.y * SC);
      // a hit: the ball's velocity jumps → sparks, a quick swell and a pop of light
      const pv = this.prevBallV;
      if (pv && dt > 0 && !S.hidden) {
        const jump = Math.hypot(b.vx - pv[0], b.vy - pv[1], b.vz - pv[2]);
        if (jump > 900) {
          const n = Math.min(26, 6 + jump / 150);
          for (let i = 0; i < n; i++) this.parts.add(bm.position.x, bm.position.y, bm.position.z, rnd(-9, 9), rnd(-2, 9), rnd(-9, 9), jump > 2500 ? [1, 0.85, 0.5, 1] : [0.85, 0.93, 1, 0.9], rnd(0.18, 0.35), rnd(0.25, 0.5), { gr: 10, drag: 3 });
          this.ballPop = Math.min(1, jump / 3000);
        }
      }
      this.prevBallV = [b.vx, b.vy, b.vz];
      this.ballPop = Math.max(0, (this.ballPop || 0) - dt * 4);
      bm.scale.setScalar(1 + this.ballPop * 0.12);
      bm.material.emissiveIntensity = 0.18 + this.ballPop * 1.2;
      if (this.ballMat) this.ballMat.emissiveIntensity = this.ballPop * 0.22; // the panel lights flash on a hit
      const hgt = (b.z - BR) / 1500; this.ballMark.scale.setScalar(1.1 + hgt * 1.6); this.ballMark.material.opacity = clamp(0.32 - hgt * 0.18, 0.08, 0.32);
      // speed trail: points left behind a fast ball
      const sp = Math.hypot(b.vx, b.vy, b.vz);
      if (sp > 2000 && dt > 0) { const c = sp > 3500 ? [1, 0.85, 0.55, 0.55] : [0.8, 0.9, 1, 0.4]; for (let i = 0; i < 2; i++) this.parts.add(bm.position.x + rnd(-0.2, 0.2), bm.position.y + rnd(-0.2, 0.2), bm.position.z + rnd(-0.2, 0.2), 0, 0, 0, c, BR * SC * BALL_VIS * 1.5, 0.35, { s1: 0.1, drag: 0 }); }
    }
    // cars
    this.carViews.forEach((cv, i) => {
      const k = S.cars[i] || cv.k, car = cv.car;
      const dead = k.dead > 0;
      if (dead && !cv.wasDead && S.live) this.demoBoom(cv);
      if (!dead && cv.wasDead) cv.revived = true; // respawn: draw it where it is, no easing
      cv.wasDead = dead;
      cv.root.visible = !dead;
      if (cv.blob) { cv.blob.visible = !dead; if (!dead) { cv.blob.position.set(k.x * SC, 0.05, k.y * SC); cv.blob.rotation.z = -k.hd; cv.blob.material.opacity = 0.55 * clamp(1 - ((k.z || 17) - 17) / 650, 0.12, 1); } }
      if (dead) return;
      const fl = k.flip, fp = fl ? clamp(fl.t / fl.dur, 0, 1) : 0;
      const hop = fl && (k.z || 17) <= 18.6 ? Math.sin(Math.PI * fp) * (fl.kind === 'wave' ? 14 : 30) : 0; // dodges now really jump; only ground moves (wavedash) get a visual hop
      // on the ground, a ramp or a wall: the car sits on the arena's real curve (the same pose the sim's contact test uses),
      // roof along the surface normal, so it rolls smoothly up the quarter pipe instead of hinging onto the wall
      const sp = global.RLPitch && global.RLPitch.surfaceOf ? global.RLPitch.surfaceOf(k, CAR_VIS) : null;
      cv.wallBlend = sp ? sp.a / (Math.PI / 2) : 0;
      const px = sp ? sp.x : k.x, py = sp ? sp.y : k.y, pz = (sp ? sp.z : k.z + 17 * (CAR_VIS - 1)) + hop;
      cv.root.position.set(px * SC, pz * SC, py * SC);
      if (bm.visible) { // a car is never drawn inside the ball (ball radius + about half a car)
        const dx = cv.root.position.x - bm.position.x, dy = cv.root.position.y - bm.position.y, dz = cv.root.position.z - bm.position.z, dd = Math.hypot(dx, dy, dz), mn = (BR * BALL_VIS + 34 * CAR_VIS) * SC;
        if (dd < mn && dd > 1e-4) { const f = (mn - dd) / dd; cv.root.position.x += dx * f; cv.root.position.y = Math.max(cv.root.position.y + dy * f, (17 * CAR_VIS) * SC * 0.6); cv.root.position.z += dz * f; }
      }
      // heading and body rotation
      let yaw = k.hd, pitchA = 0, rollA = 0, axis = null, axAng = 0;
      // the car's attitude in the air (nose, air roll); a dodge rotates from there, so it never snaps level first
      if (k.z > 22 && !k.wall) {
        rollA = k.roll || 0;
        if (k.tornado) yaw += k.spin || 0;
        pitchA = k.nose != null ? k.nose : clamp(Math.atan2(k.vz || 0, Math.max(300, k.v)), -0.9, 1.1) * (k.boosting ? 1 : 0.6); // aerials: the nose points where the boost pushes
      }
      if (fl) {
        const q = global.RLPitch && global.RLPitch.dodgeAngle ? global.RLPitch.dodgeAngle(fl.t) / (2 * Math.PI) : fp; // the measured RL spin: 5.5 rad/s for ~0.67 s, then dying away
        if (fl.kind === 'front') pitchA += -2 * Math.PI * q;
        else if (fl.kind === 'back') pitchA += 2 * Math.PI * q;
        else if (fl.kind === 'side') rollA += 2 * Math.PI * q * fl.side;
        else if (fl.kind === 'diag' || fl.kind === 'speed') { axis = this.tmp2.set(fl.side * 0.75, 0, 1).normalize(); axAng = -2 * Math.PI * q * (fl.kind === 'speed' ? 0.85 : 1); }
        else if (fl.kind === 'wave') pitchA += -0.35 * Math.sin(Math.PI * fp);
        else if (fl.kind === 'spin') { yaw += 4 * Math.PI * fp; rollA += 2 * Math.PI * fp; }
        else if (fl.kind === 'r180') { const qq = fp < 0.45 ? fp / 0.45 : fp > 0.7 ? 1 - (fp - 0.7) / 0.3 : 1; yaw += Math.PI * qq; rollA += fp > 0.4 && fp < 0.75 ? 2 * Math.PI * (fp - 0.4) / 0.35 : 0; }
        else if (fl.kind === 'half') { const qq = Math.min(1, fp / 0.65); yaw = fl.hd0 + Math.PI * qq; pitchA += Math.PI * Math.sin(Math.PI * Math.min(1, fp / 0.5)) * 0.55; }
      }
      // the surface's tilt is applied outermost (minimal rotation from straight up to the normal): driving toward the wall
      // turns into climbing it, driving along it into riding it, with no flip of sign at any heading
      if (sp && sp.a > 0.002) this.tmp.set(sp.nx, sp.nz, sp.ny); else this.tmp.set(0, 1, 0);
      const surfQ = cv.surfQ || (cv.surfQ = new T.Quaternion());
      surfQ.setFromUnitVectors(this.upV || (this.upV = new T.Vector3(0, 1, 0)), this.tmp);
      // body lean: roll out of turns, dip under braking, a little suspension bob on the ground
      const ground = !fl && k.z <= 22 && cv.wallBlend < 0.05 && !k.wall;
      const yr = dt > 0 && cv.lastHd != null ? wrap(k.hd - cv.lastHd) / dt : 0; cv.lastHd = k.hd;
      const dv = dt > 0 && cv.lastV != null ? (k.v - cv.lastV) / dt : 0; cv.lastV = k.v;
      cv.lean = damp(cv.lean || 0, ground ? clamp(-yr * (k.v || 0) * 0.00005, -0.12, 0.12) : 0, 8, dt);
      cv.dip = damp(cv.dip || 0, ground ? clamp(-dv * 0.00004, -0.06, 0.06) : 0, 6, dt);
      if (ground) { rollA += cv.lean; pitchA += cv.dip; cv.root.position.y += Math.sin(this.real * 17 + i) * 0.006 * clamp((k.v || 0) / 1400, 0, 1); }
      // motion smoothing: any move faster than a car can really go (state switches, contact corrections) is absorbed
      // into an offset that eases out over a few frames; normal driving is drawn exactly where the car is, no lag
      const rp = cv.root.position, prevT = cv.tgt || (cv.tgt = rp.clone()), off = cv.off || (cv.off = new this.T.Vector3());
      const ddx = rp.x - prevT.x, ddy = rp.y - prevT.y, ddz = rp.z - prevT.z, dd = Math.hypot(ddx, ddy, ddz);
      const snap = dd > 1500 * SC || cv.revived || dt <= 0 && dd > 0.5;
      if (snap) off.set(0, 0, 0);
      else { const allow = (2450 * dt + 4) * SC; if (dd > allow) { const ex = 1 - allow / dd; off.x -= ddx * ex; off.y -= ddy * ex; off.z -= ddz * ex; } }
      prevT.copy(rp);
      if (dt > 0) off.multiplyScalar(Math.exp(-14 * dt));
      if (off.lengthSq() > (1400 * SC) ** 2) off.setLength(1400 * SC);
      rp.add(off);
      rp.y = Math.max(rp.y, 4 * SC);
      // hard guarantee: between two frames the drawn car never moves further than a car can (kickoff/respawn excepted)
      if (cv.drawn && !snap && dt > 0) {
        const mx = (2450 * dt + 4) * SC, jx = rp.x - cv.drawn.x, jy = rp.y - cv.drawn.y, jz = rp.z - cv.drawn.z, jd = Math.hypot(jx, jy, jz);
        if (jd > mx) { const f = mx / jd; rp.set(cv.drawn.x + jx * f, cv.drawn.y + jy * f, cv.drawn.z + jz * f); off.set(rp.x - prevT.x, rp.y - prevT.y, rp.z - prevT.z); }
      }
      if (cv.drawn) cv.drawn.copy(rp); else cv.drawn = rp.clone();
      // orientation: blend toward the pose quickly (crisp flips) so branch changes (ground/air, end of a flip, the
      // aerial nose, the wall ramp) never snap the car
      cv.yaw.rotation.set(0, -yaw, 0);
      this.e.set(rollA, 0, pitchA, 'XZY'); cv.tilt.quaternion.setFromEuler(this.e);
      if (axis) { this.q.setFromAxisAngle(axis, axAng); cv.tilt.quaternion.multiply(this.q); }
      if (cv.qYaw && !snap && dt > 0) {
        // ease toward the pose, never faster than a car can spin (a dodge peaks near 16 rad/s; ordinary moves far less)
        const kr = 1 - Math.exp(-(fl ? 30 : 18) * dt), cap = (fl ? 17 : 12) * dt;
        const toward = (cur, tgt) => { const a = cur.angleTo(tgt); if (a > 1e-5) cur.rotateTowards(tgt, Math.min(a * kr + 0.002, cap)); };
        toward(cv.qYaw, cv.yaw.quaternion); cv.yaw.quaternion.copy(cv.qYaw);
        toward(cv.qRoot || (cv.qRoot = surfQ.clone()), surfQ); cv.root.quaternion.copy(cv.qRoot);
        toward(cv.qTilt, cv.tilt.quaternion); cv.tilt.quaternion.copy(cv.qTilt);
      } else { cv.qYaw = cv.yaw.quaternion.clone(); cv.qTilt = cv.tilt.quaternion.clone(); cv.qRoot = surfQ.clone(); cv.root.quaternion.copy(surfQ); }
      cv.revived = false;
      if (k.rot) {
        // real physics: the car is exactly where the engine has it, turned exactly as it is (no easing, no pose rules)
        const F = this.tmp.set(k.rot.f[0], k.rot.f[2], k.rot.f[1]).normalize(), U = this.tmp2.set(k.rot.u[0], k.rot.u[2], k.rot.u[1]).normalize();
        const Sd = (this.tmp3 || (this.tmp3 = new T.Vector3())).crossVectors(F, U).normalize(), Uo = (this.tmp4 || (this.tmp4 = new T.Vector3())).crossVectors(Sd, F);
        (this.m4 || (this.m4 = new T.Matrix4())).makeBasis(F, Uo, Sd);
        cv.root.quaternion.setFromRotationMatrix(this.m4);
        cv.yaw.quaternion.identity(); cv.tilt.quaternion.identity(); cv.qYaw = cv.qRoot = cv.qTilt = null;
        cv.root.position.set(k.x * SC, k.z * SC, k.y * SC); if (cv.drawn) cv.drawn.copy(cv.root.position);
      }
      // squash and stretch on takeoff / landing
      let sx = 1, sy = 1;
      if (k.jumpT > 0) { sx = 1.06; sy = 0.92; }
      if (k.landT > 0) { const q = k.landT / 0.18; sx = 1 + 0.05 * q; sy = 1 - 0.1 * q; }
      cv.tilt.scale.set(sx, sy, 1);
      // wheels turn with the distance travelled
      const moved = Math.hypot(k.x - cv.lastX, k.y - cv.lastY); cv.lastX = k.x; cv.lastY = k.y;
      if (moved < 600) cv.spin -= moved / 14;
      cv.steer = damp(cv.steer || 0, ground ? clamp(-yr * 0.16, -0.45, 0.45) : 0, 12, dt);
      car.wheels.forEach((w) => { w.g.rotation.z = cv.spin * (13 / w.r); if (w.front) w.holder.rotation.y = cv.steer; });
      // boost flame (flickers), supersonic streak
      const boosting = !!k.boosting;
      car.flame.visible = boosting;
      if (boosting) { const f = rnd(0.8, 1.2); car.flame.scale.set(f * (k.v > 2200 ? 1.35 : 1), rnd(0.9, 1.1), rnd(0.9, 1.1)); }
      if (dt > 0) {
        const fwx = Math.cos(yaw), fwz = Math.sin(yaw);
        const bk = (-(car.back || -50) + 6) * SC * CAR_VIS, bx = cv.root.position.x - fwx * bk, bz = cv.root.position.z - fwz * bk, by = cv.root.position.y + 0.1;
        if (boosting) for (let j = 0; j < 2; j++) this.parts.add(bx + rnd(-0.12, 0.12), by + rnd(-0.1, 0.12), bz + rnd(-0.12, 0.12), -fwx * rnd(5, 9) + rnd(-1, 1), rnd(-0.5, 1.2), -fwz * rnd(5, 9) + rnd(-1, 1), j ? [1, 0.55, 0.15, 0.85] : [1, 0.9, 0.6, 0.9], rnd(0.45, 0.75), rnd(0.25, 0.45), { s1: 0.08, drag: 2.5 });
        if (k.v > 2200) this.parts.add(bx, by + 0.15, bz, -fwx * 2, 0, -fwz * 2, [0.85, 0.95, 1, 0.5], 0.35, 0.45, { s1: 0.05, drag: 0.5 });
        if (k.slide && k.z < 30 && Math.random() < 0.6) this.parts.add(bx, 0.15, bz, rnd(-1, 1), rnd(0.5, 1.5), rnd(-1, 1), [0.75, 0.8, 0.7, 0.25], 0.8, 0.6, { s1: 1.6, drag: 2 });
      }
      // flip reset: the four wheel lights stay on while the car holds its flip
      cv.wheelFlash = Math.max(0, (cv.wheelFlash || 0) - dt);
      const lit = k.hasFlip || cv.wheelFlash > 0;
      car.resets.forEach((r) => { r.visible = lit; r.material.opacity = k.hasFlip ? 0.55 + 0.4 * Math.sin(this.real * 14) : cv.wheelFlash / 0.55; });
    });
    // boost pads: lit when ready, dark while respawning; big orbs bob and spin
    this.padMeshes.forEach((pm) => {
      const on = pm.p.t <= 0;
      if (pm.orb) { pm.orb.visible = on; pm.orb.position.y = 1.0 + Math.sin(this.real * 2 + pm.p.x) * 0.12; }
      pm.disc.material.opacity = on ? (pm.p.big ? 0.8 : 0.55) : 0.1;
    });
    // goal mouths pulse after a goal
    const G = this.goalInfo, pulse = G && G.boom && !G.done ? 0.25 + 0.2 * Math.sin(this.real * 10) : 0.08;
    if (this.goalGlowA) this.goalGlowA.material.opacity = G && G.side === 'B' ? pulse : 0.08;
    if (this.goalGlowB) this.goalGlowB.material.opacity = G && G.side === 'A' ? pulse : 0.08;
  };

  View3D.prototype.demoBoom = function (cv) {
    const p = cv.root.position, col = parseColor(cv.k.side === 'A' ? BLUE : ORANGE);
    for (let i = 0; i < 70; i++) { const a = rnd(0, Math.PI * 2), u = rnd(-0.1, 1), v = rnd(4, 18); this.parts.add(p.x, p.y + 0.4, p.z, Math.cos(a) * v * Math.sqrt(1 - u * u), u * v + 3, Math.sin(a) * v * Math.sqrt(1 - u * u), i % 3 === 0 ? [1, 0.9, 0.6, 1] : [col[0], col[1], col[2], 1], rnd(0.5, 1), rnd(0.5, 1.1), { gr: 12, drag: 1.8 }); }
    for (let i = 0; i < 18; i++) this.parts.add(p.x + rnd(-0.6, 0.6), p.y + rnd(0, 0.8), p.z + rnd(-0.6, 0.6), rnd(-1, 1), rnd(1, 3), rnd(-1, 1), [0.45, 0.45, 0.5, 0.35], 1.6, rnd(1, 1.8), { s1: 3.5, drag: 1 });
    this.ring(cv.k.x, cv.k.y, 0, '#ffffff', 900, 0.6);
    this.shake = Math.max(this.shake, 0.25);
  };

  /* ---------- cameras ---------- */
  View3D.prototype.direct = function (S, dt) {
    const b = S.ball, bx = b.x * SC, by = b.y * SC, bz = b.z * SC;
    let pos = this.tmp.set(0, 0, 0), look = this.tmp2.set(0, 0, 0), fov = 40, kPos = 2.4, kLook = 4;
    // flyover during the first countdown of a game: from high behind the blue goal round to the broadcast position
    const I = this.intro;
    if (I && !I.done && !this.replay && this.cam.mode === 'auto') {
      if (this.countdown && I.start == null) I.start = this.real;
      if (I.start != null) {
        const p = clamp((this.real - I.start) / 2.6, 0, 1), q = ease(p), a = lerp(-Math.PI * 0.95, -Math.PI * 0.5, q);
        const R = lerp(95, 62, q);
        this.camPos.set(Math.cos(a) * R * 0.95, lerp(42, 24, q), -Math.sin(a) * R + lerp(0, 10, q));
        this.camLook.set(0, lerp(4, 1, q), 0);
        this.fov = lerp(50, 40, q);
        this.lastMode = 'intro';
        if (p >= 1 || !this.countdown) { I.done = true; this.lastMode = 'broadcast'; } // hand over smoothly to the broadcast camera
        this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
        if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
        return;
      }
    }
    const mode = this.replay ? 'replay' : this.cam.mode === 'auto' ? 'broadcast' : this.cam.mode;
    const G = this.goalInfo;
    if (mode === 'replay') {
      const R = this.replay, p = (R.t - R.from) / Math.max(0.1, R.to - R.from), s = R.side === 'A' ? 1 : -1;
      if (p < 0.55) {
        // chase cam behind the ball, toward the goal it is going into
        const sp = Math.hypot(b.vx, b.vy) || 1, dx = b.vx / sp, dy = b.vy / sp;
        pos.set(bx - dx * 9 - s * 3, Math.max(2.5, bz + 3.2), by - dy * 9);
        look.set(bx + s * 6, Math.max(0.8, bz * 0.8), by);
        fov = 52; kPos = 5; kLook = 8;
      } else {
        // goal-line camera inside the net, looking back out at the shot
        pos.set(s * (L + GD - 120) * SC, 3.2, (by > 0 ? -1 : 1) * 2.5);
        look.set(bx, Math.max(0.8, bz), by);
        fov = 58; kPos = 30; kLook = 9;
      }
    } else if (mode === 'ballcam') {
      // behind the player on the ball (the last to touch it, or the closest), looking at the ball
      const P = this.pitch;
      if (!this.focus || this.real - this.focusT > 2.5 || this.focus.dead > 0) {
        const near = P.cars.filter((k) => !(k.dead > 0)).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
        const pickK = P.lastTouch && !(P.lastTouch.dead > 0) && Math.hypot(P.lastTouch.x - b.x, P.lastTouch.y - b.y) < 2600 ? P.lastTouch : near;
        if (pickK !== this.focus) { this.focus = pickK; this.focusT = this.real; }
      }
      const k = this.focus;
      if (k) {
        const kx = k.x * SC, ky = k.y * SC, kz = k.z * SC;
        let dx = bx - kx, dy = by - ky; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
        pos.set(kx - dx * 6.2, kz + 2.3, ky - dy * 6.2);
        pos.x = clamp(pos.x, -(L + GD) * SC + 1, (L + GD) * SC - 1); pos.z = clamp(pos.z, -W * SC + 1, W * SC - 1);
        look.set(bx, Math.max(0.6, bz * 0.85), by);
        fov = 62; kPos = 6; kLook = 10;
      }
    } else if (mode === 'overhead') {
      pos.set(bx * 0.55, 66, by * 0.35 + 30);
      look.set(bx * 0.7, 0, by * 0.55);
      fov = 44; kPos = 2; kLook = 3;
    } else {
      // broadcast: high on the near side, sliding with the ball, zooming in on chances near goal
      const att = Math.abs(bx) / (L * SC); // 0 at centre, 1 at the back wall
      const close = clamp((att - 0.55) / 0.45, 0, 1) * (this.cam.mode === 'auto' ? 1 : 0.6);
      if ((this.camera.aspect || 1.7) < 0.95 && !(this.cam.mode === 'auto' && G && G.boom && !G.done)) {
        // portrait (a phone held upright, full screen): look down the length of the field from behind the blue goal
        pos.set(-(L + GD) * SC - 20 + bx * 0.55, 46 + bz * 0.2, by * 0.35);
        look.set(bx * 0.75 + 8, 0, by * 0.55);
        fov = 62;
      } else {
      const nar = clamp(1.7 / (this.camera.aspect || 1.7), 1, 1.35); // narrow screens: step back so the field still fits
      // inside the near wall (never out behind the glass, looking in over the ramp): it slides across with the ball,
      // keeping it a steady way off, and climbs when the ball comes near its side so the view looks down onto the play
      // a ball close to its side: it moves along the wall (toward the middle) rather than up, so it keeps the same angle
      const want = lerp(38, 31, close) * nar, zIn = W * SC - 3, zc = Math.min(zIn, by + want), gap = zc - by;
      const slide = gap < want ? Math.sqrt(want * want - gap * gap) * -(Math.sign(bx) || 1) : 0;
      const hgt = lerp(17, 14, close) * (0.9 + 0.1 * nar);
      pos.set(clamp(bx * 0.9 + slide, -(L - C - 400) * SC, (L - C - 400) * SC), hgt + bz * 0.3, zc); // (clear of the corner glass)
      look.set(bx * 0.97, Math.max(1, bz * 0.55 + 1) + 3 * (1 - close * 0.5) * clamp(1 - bz / 9, 0, 1), by * 0.85); // (a little above the play, so the arena is in the picture)
      fov = lerp(42, 37, close);
      }
      if (this.cam.mode === 'auto' && G && G.boom && !G.done && !this.replay) { // celebration: push in on the goal that was scored
        const s = G.side === 'A' ? 1 : -1;
        pos.set(s * (L - 1900) * SC, 15, 34); look.set(s * L * SC, 2, 0); fov = 46; kPos = 1.6;
      }
    }
    // smooth the move (cuts in the replay snap)
    const cut = this.lastMode !== mode;
    this.lastMode = mode;
    if (cut) { this.camPos.copy(pos); this.camLook.copy(look); this.fov = fov; }
    else {
      this.camPos.set(damp(this.camPos.x, pos.x, kPos, dt), damp(this.camPos.y, pos.y, kPos, dt), damp(this.camPos.z, pos.z, kPos, dt));
      this.camLook.set(damp(this.camLook.x, look.x, kLook, dt), damp(this.camLook.y, look.y, kLook, dt), damp(this.camLook.z, look.z, kLook, dt));
      this.fov = damp(this.fov, fov, 2.5, dt);
    }
    // shake from goals and demos (the simulation's own shake too)
    const P = this.pitch;
    if (P.shake > 0) { this.shake = Math.max(this.shake, P.shake); P.shake = 0; }
    this.shake = Math.max(0, this.shake - dt);
    const reduce = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const m = reduce ? 0 : this.shake * this.shake * 1.6;
    this.camera.position.set(this.camPos.x + rnd(-m, m), this.camPos.y + rnd(-m, m), this.camPos.z + rnd(-m, m));
    this.camera.lookAt(this.camLook);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); this.parts.mat.uniforms.uScale.value = (this.h * Math.min(2, global.devicePixelRatio || 1)) / (2 * Math.tan((this.fov * Math.PI) / 360)); }
  };

  /* ---------- the 2D layer: names, boost, labels, countdown, replay banner ---------- */
  View3D.prototype.screenOf = function (x, y, z) {
    const v = this.tmp.set(x, y, z).project(this.camera);
    if (v.z > 1 || v.z < -1) return null;
    return [((v.x + 1) / 2) * VW, ((1 - v.y) / 2) * this.vh];
  };
  View3D.prototype.drawHud = function (S, countdown, dt) {
    const g = this.hctx;
    const VH = this.vh || 820; // this frame's 2D layer height
    g.clearRect(0, 0, VW, VH);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const K = clamp(760 / (this.w || VW), 1, 2.4); // bigger text on small screens (the layer is drawn at 1100 px wide)
    // player names over the cars
    this.carViews.forEach((cv, i) => {
      const k = S.cars[i] || cv.k;
      if (k.dead > 0 || !cv.root.visible) return;
      const p = cv.root.position, s = this.screenOf(p.x, p.y + 1.4, p.z);
      if (!s) return;
      const name = cv.k.name.length > 14 ? cv.k.name.slice(0, 13) + '…' : cv.k.name;
      g.font = `700 ${Math.round(12 * K)}px Inter, system-ui, sans-serif`;
      const w = g.measureText(name).width + 14 * K, x = clamp(s[0], w / 2 + 4, VW - w / 2 - 4), y = clamp(s[1], 18 * K, VH - 70);
      if (this.noScore) { // broadcast: a tag in the team's colour with the sign of his playstyle in front (the boost is in the overlay)
        const RS = global.RLStats, icon = cv.k.icon || '', sg = S.live && cv.k.sig, now = this.pitch.simT, on = sg && now >= sg.t && now - sg.t < 1.5 ? 1 - Math.max(0, now - sg.t - 1.1) / 0.4 : 0;
        const col = cv.k.side === 'A' ? BLUE : ORANGE, W = w + (icon ? 17 : 13) * K, x1 = clamp(s[0], W / 2 + 4, VW - W / 2 - 4) - W / 2, n = parseInt(col.slice(1), 16), dark = 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 165;
        g.globalAlpha = 0.92; g.fillStyle = col; rr(g, x1, y - 14 * K, W, 18 * K, 4 * K); g.fill(); g.globalAlpha = 1;
        g.fillStyle = dark ? '#0c0e14' : '#fff';
        if (icon) { g.save(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x1 + 11 * K, y - 5 * K, 7.6 * K, 0, 7); g.fill(); g.font = `${Math.round(10.5 * K)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`; g.fillStyle = '#10141f'; g.fillText(icon, x1 + 11 * K, y - 1.3 * K); g.restore(); } else { g.beginPath(); g.arc(x1 + 9.5 * K, y - 5 * K, 4 * K, 0, 7); g.fill(); }
        g.textAlign = 'left'; g.fillText(name, x1 + (icon ? 21 : 17) * K, y - 0.8 * K); g.textAlign = 'center';
        if (on > 0 && RS) { // his signature move, over the name
          const tx = sg.text.toUpperCase(), up = 21 * K + 5 * K * Math.min(1, (now - sg.t) * 6); g.save(); g.globalAlpha = on; g.font = `italic 800 ${Math.round(15 * K)}px "Barlow Condensed", "Inter Tight", Inter, sans-serif`; const tw = g.measureText(tx).width + 16 * K, xc = clamp(x1 + W / 2, tw / 2 + 4, VW - tw / 2 - 4), yt = Math.max(20 * K, y - up);
          g.fillStyle = '#fff'; rr(g, xc - tw / 2, yt - 15 * K, tw, 20 * K, 4 * K); g.fill(); g.fillStyle = '#10141f'; g.fillText(tx, xc, yt); g.fillStyle = col; g.fillRect(xc - tw / 2 + 4 * K, yt + 3.4 * K, tw - 8 * K, 2 * K); g.restore();
        }
        return;
      }
      g.fillStyle = 'rgba(8,12,24,0.72)'; rr(g, x - w / 2, y - 15 * K, w, 19 * K, 6 * K); g.fill();
      g.strokeStyle = cv.k.side === 'A' ? BLUE : ORANGE; g.lineWidth = 1.6 * K; rr(g, x - w / 2, y - 15 * K, w, 19 * K, 6 * K); g.stroke(); // the team colour round each name
      g.fillStyle = cv.k.side === 'A' ? BLUE : ORANGE; g.fillRect(x - w / 2 + 3 * K, y + K, (w - 6 * K) * clamp((k.boost == null ? cv.k.boost : k.boost) / 100, 0, 1), 2.5 * K);
      g.fillStyle = '#fff'; g.fillText(name, x, y - K);
    });
    // floating labels (flip resets and the like)
    this.texts = (this.texts || []).filter((t) => {
      t.life += dt; const p = t.life / t.max; if (p >= 1) return false;
      const cv = this.carViews.find((v) => v.k === t.car); if (!cv) return false;
      const pp = cv.root.position, s = this.screenOf(pp.x, pp.y + 2.2, pp.z); if (!s) return true;
      g.globalAlpha = p < 0.75 ? 1 : (1 - p) * 4;
      g.font = '800 italic 15px "Inter Tight", Inter, sans-serif';
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillText(t.text, s[0] + 1, s[1] - p * 14 + 1); g.fillStyle = '#ffffff'; g.fillText(t.text, s[0], s[1] - p * 14);
      g.globalAlpha = 1;
      return true;
    });
    // boost meters along the bottom (shared with the 2D view)
    if (this.pitch.drawHud && !this.pitch.noMeters && K < 1.5) { g.save(); g.translate(0, VH - 820); this.pitch.drawHud(g); g.restore(); } // on phones the names carry the boost bars instead
    // full screen: the score and clock (the page's scoreboard is hidden behind the full-screen pitch)
    const I = this.info;
    if (I && !this.noScore && this.wrap && this.wrap.classList.contains('fs-fill')) {
      g.save(); g.translate(VW / 2, 0); g.scale(K, K); g.translate(-VW / 2, 0);
      const bw = 300, x0 = VW / 2 - bw / 2;
      g.fillStyle = 'rgba(8,12,24,0.82)'; rr(g, x0, 12, bw, 40, 8); g.fill();
      g.fillStyle = BLUE; rr(g, x0, 12, 108, 40, 8); g.fill(); g.fillStyle = ORANGE; rr(g, x0 + bw - 108, 12, 108, 40, 8); g.fill();
      g.font = '800 15px Inter, system-ui, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center';
      g.fillText(String(I.A || '').slice(0, 10), x0 + 54, 37); g.fillText(String(I.B || '').slice(0, 10), x0 + bw - 54, 37);
      g.font = '900 20px "Inter Tight", Inter, sans-serif'; g.fillText(I.sa + ' - ' + I.sb, VW / 2, 34);
      g.font = '700 11px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText(I.clock || '', VW / 2, 48);
      g.restore();
    }
    // the scorer's card: slides in after the goal, until the replay takes over
    const GC = this.goalCard;
    if (GC && !this.replay && this.real - GC.at < 2.6) {
      const p = this.real - GC.at, e = GC.e, col = GC.side === 'A' ? BLUE : ORANGE, slide = Math.min(1, p / 0.25), fade = p > 2.3 ? (2.6 - p) / 0.3 : 1;
      g.save(); g.globalAlpha = fade; g.scale(K, K);
      const y0 = (VH / K) - (this.noScore && (this.w || VW) > 560 ? 330 : 150), // (above the player card)
         x0 = 24 - (1 - slide) * 420, name = String(e.scorer || '').toUpperCase(), kind = global.RLPitch && global.RLPitch.STYLES && ({ flipreset: 1, doublereset: 1, mustyreset: 1, wallair: 1, groundpinch: 1, breezi: 1, airroll: 1, kuxir: 1, flick: 1, musty: 1, doubletap: 1, backboard: 1, airdribble: 1, aerialredirect: 1, ceiling: 1, wallshot: 1 })[e.style] ? global.RLPitch.STYLES[e.style].label : '', sub = [kind, e.assist ? 'Assist ' + e.assist : kind ? '' : 'Solo goal', e.speed ? e.speed + ' km/h' : ''].filter(Boolean).join('  ·  ');
      g.font = '900 italic 40px "Barlow Condensed", "Inter Tight", Impact, sans-serif'; const nw = g.measureText(name).width;
      g.font = '700 14px Inter, system-ui, sans-serif'; const sw = g.measureText(sub).width, w = Math.max(nw, sw) + 150;
      g.fillStyle = 'rgba(8,12,24,0.86)'; g.fillRect(x0, y0, w, 76);
      g.fillStyle = col; g.fillRect(x0, y0, 112, 76);
      g.fillStyle = '#ff8a1f'; g.fillRect(x0, y0 + 76, w, 4);
      g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '900 italic 34px "Barlow Condensed", "Inter Tight", Impact, sans-serif'; g.fillText('GOAL!', x0 + 56, y0 + 50);
      g.textAlign = 'left'; g.font = '900 italic 40px "Barlow Condensed", "Inter Tight", Impact, sans-serif'; g.fillText(name, x0 + 128, y0 + 42);
      g.font = '700 14px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(235,242,255,0.85)'; g.fillText(sub, x0 + 130, y0 + 64);
      g.restore(); g.textAlign = 'center';
    }
    // replay banner
    if (this.replay) {
      const R = this.replay, e = R.e || {}, col = R.side === 'A' ? BLUE : ORANGE;
      g.save(); g.translate(VW / 2, 0); g.scale(K, K); g.translate(-VW / 2, 0);
      const line = [e.scorer ? e.scorer : '', e.assist ? 'assist ' + e.assist : '', e.speed ? e.speed + ' km/h' : ''].filter(Boolean).join(' · ');
      g.font = '700 13px Inter, system-ui, sans-serif';
      const lw = line ? g.measureText(line).width + 22 : 0, total = 104 + (line ? lw + 6 : 0), x0 = VW / 2 - total / 2;
      g.fillStyle = col; rr(g, x0, 16, 104, 30, 6); g.fill();
      g.font = '900 italic 18px "Barlow Condensed", "Inter Tight", Impact, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('REPLAY', x0 + 52, 38);
      if (line) { g.font = '700 13px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(8,12,24,0.8)'; rr(g, x0 + 110, 16, lw, 30, 6); g.fill(); g.fillStyle = '#fff'; g.fillText(line, x0 + 110 + lw / 2, 36); }
      g.font = '600 11px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,0.7)'; g.textAlign = 'center'; g.fillText('Click the pitch to skip', VW / 2, 62);
      // letterbox bars for the slow-motion look
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, VW, 8); g.fillRect(0, VH - 52, VW, 8);
      g.restore();
    }
    if (countdown) {
      g.font = '900 italic 96px "Barlow Condensed", "Inter Tight", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillText(countdown, VW / 2 + 3, VH / 2 - 37);
      g.fillStyle = '#ffffff'; g.fillText(countdown, VW / 2, VH / 2 - 40);
      g.textBaseline = 'alphabetic';
    }
  };
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  View3D.fennec = { load: loadFennec, make: makeFennec, look: carLook, sync: syncTeamColors }; // (the decal sheet)
  View3D.buildCar = buildCar; View3D.DESIGNS = DESIGNS; // for the car preview
  View3D.CAMS = [['auto', 'Auto'], ['broadcast', 'Broadcast'], ['ballcam', 'Ball cam'], ['overhead', 'Overhead']];
  global.RLPitch3D = View3D;
})(window);
