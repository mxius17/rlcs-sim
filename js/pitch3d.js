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
/* ================= the decals: 1,500 looks for the one car model =================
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
  /* ================= the next five hundred: 70 more patterns and a box of drawn things =================
     Colours are looked up in C as everywhere else: roles (base, light, acc ...) in the decals that follow the match, real colours in the fixed ones. */
  const cl = (C, o, i) => C[o.c[((i % o.c.length) + o.c.length) % o.c.length]], hubs = (v) => (v.top ? [[158, v.mid, 38], [66, v.mid, 38]] : [[97, 36, 27]]), rows = (v, h, f) => { let j = 0; const n = Math.ceil(v.mid / h) + 1; for (let y = v.top ? v.mid - n * h : -h; y < v.H + h; y += h) f(y, j++); };
  const smooth = (g, p, c, w, shut) => { g.beginPath(); p.forEach((a, i) => { const b = p[(i + 1) % p.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!i) g.moveTo(shut ? m[0] : a[0], shut ? m[1] : a[1]); else if (i < p.length - 1 || shut) g.quadraticCurveTo(a[0], a[1], m[0], m[1]); else g.lineTo(a[0], a[1]); }); if (shut) { const a = p[0], b = p[1]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); g.closePath(); } g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(); };
  const ngon = (x, y, r, n, a) => [...Array(n)].map((_, i) => [x + Math.cos(a + i * TAU / n) * r, y + Math.sin(a + i * TAU / n) * r]);
  /** the cells round a set of points, as polygons */
  const cellsOf = (P, x0, y0, x1, y1) => P.map((p, i) => { let q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; P.map((b, j) => [Math.hypot(b[0] - p[0], b[1] - p[1]), j]).sort((a, b) => a[0] - b[0]).slice(1, 15).forEach(([, j]) => { const b = P[j], nx = b[0] - p[0], ny = b[1] - p[1], m = (b[0] * b[0] + b[1] * b[1] - p[0] * p[0] - p[1] * p[1]) / 2, s = (z) => z[0] * nx + z[1] * ny - m, r = []; q.forEach((a, k) => { const d = q[(k + 1) % q.length], u = s(a), w = s(d); if (u <= 0) r.push(a); if ((u < 0) !== (w < 0)) { const t = u / (u - w); r.push([a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t]); } }); q = r; }); return q; });
  Object.assign(K, {
    girih(g, v, C, o) { const s = o.r, n = o.n || 8; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y) => { star(g, x, y, s * 0.62, cl(C, o, 0), n, o.k || 0.72, 0); star(g, x, y, s * 0.4, cl(C, o, 1), n, o.k || 0.72, 0); star(g, x, y, s * 0.2, cl(C, o, 2), n, o.k || 0.72, 0); star(g, x + s / 2, y + s / 2, s * 0.26, cl(C, o, 1), 4, 0.55, 0); disc(g, x + s / 2, y + s / 2, s * 0.08, cl(C, o, 2)); }); },
    asanoha(g, v, C, o) { const s = o.r, h = s * 0.866; let i = 0; rows(v, h, (y, j) => { for (let x = L - s; x < E + s; x += s) { const X = x + (j % 2) * s / 2; [[[X, y], [X + s, y], [X + s / 2, y + h]], [[X + s, y], [X + s * 1.5, y + h], [X + s / 2, y + h]]].forEach((t) => { const m = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3]; if (o.fill && i++ % 3 === 0) poly(g, t, cl(C, o, 1)); line(g, t.concat([t[0]]), cl(C, o, 0), o.w); t.forEach((q) => line(g, [m, q], cl(C, o, 0), o.w)); }); } }); },
    basket(g, v, C, o) { const s = o.r, n = o.n || 3, w = s / n; for (let i = 0, x = L; x < E; i++, x += s) rows(v, s, (y, j) => { for (let q = 0; q < n; q++) { const c = cl(C, o, (i + j) % 2 ? 0 : 1); if ((i + j) % 2) box(g, x + 0.4, y + q * w + 0.4, s - 0.8, w - 0.8, c); else box(g, x + q * w + 0.4, y + 0.4, w - 0.8, s - 0.8, c); } }); },
    chain(g, v, C, o) { const r = o.r, f = (y, d) => { for (let i = 0, x = L + d; x < E; i++, x += r * 1.45) { g.save(); g.translate(x, y); g.beginPath(); if (i % 2) { g.moveTo(-r * 0.85, 0); g.lineTo(r * 0.85, 0); } else g.ellipse(0, 0, r, r * 0.62, 0, 0, TAU); g.lineCap = 'round'; g.strokeStyle = cl(C, o, 1); g.lineWidth = r * 0.42; g.stroke(); g.strokeStyle = cl(C, o, 0); g.lineWidth = r * 0.27; g.stroke(); g.restore(); } }; if (o.n === 1) f(v.top ? v.mid : 40, 0); else for (let i = 0; i < o.n; i++) f((i + 0.5) * v.H / o.n, (i % 2) * r); },
    fence(g, v, C, o) { const s = o.r, a = v.H + 40; for (let x = L - a; x < E + a; x += s) { [[1, 0], [-1, 1]].forEach(([d, k]) => { const p = []; for (let t = 0; t <= a; t += s / 8) { const z = Math.sin(t / s * TAU * 1.414) * s * 0.07; p.push([x + d * t + z, -20 + t + d * z]); } line(g, p, cl(C, o, k), o.w, 'round'); }); } },
    barb(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const y0 = (i + 0.5) * v.H / o.n, a = 2 + R() * 4, p = R() * 6, f = (x) => y0 + Math.sin(x * 0.045 + p) * a; [0, Math.PI].forEach((d) => { const l = []; for (let x = L; x <= E; x += 2) l.push([x, f(x) + Math.sin(x * 0.8 + d) * 0.9]); line(g, l, cl(C, o, 0), 1.1, 'round'); }); for (let x = L + R() * 14; x < E; x += o.r) { const y = f(x); [[-5, -5, 5, 5], [-5.5, 4, 5.5, -4]].forEach((q) => line(g, [[x + q[0], y + q[1]], [x + q[2], y + q[3]]], cl(C, o, 1), 1.3)); disc(g, x, y, 1.9, cl(C, o, 0)); } } },
    cubes(g, v, C, o, R) { const s = o.r, h = s * 0.866; rows(v, s * 1.5, (y, j) => { for (let x = L - h; x < E + h; x += h * 2) { const X = x + (j % 2) * h; if (o.skip && R() < o.skip) continue; poly(g, [[X, y], [X + h, y - s / 2], [X, y - s], [X - h, y - s / 2]], cl(C, o, 0)); poly(g, [[X, y], [X - h, y - s / 2], [X - h, y + s / 2], [X, y + s]], cl(C, o, 1)); poly(g, [[X, y], [X + h, y - s / 2], [X + h, y + s / 2], [X, y + s]], cl(C, o, 2)); } }); },
    phyllo(g, v, C, o) { hubs(v).forEach(([x, y], q) => { if (q && !o.two) return; const X = v.top && !o.two ? 118 : x; for (let i = 1; i < o.n; i++) { const a = i * 2.39996, d = o.s * Math.sqrt(i), r = o.r * (o.in ? 1.3 - d / 160 : 0.35 + d / 130); if (o.petal) { g.save(); g.translate(X + Math.cos(a) * d, y + Math.sin(a) * d); g.rotate(a); g.beginPath(); g.ellipse(0, 0, r * 1.7, r * 0.8, 0, 0, TAU); g.fillStyle = cl(C, o, Math.floor(i / 13)); g.fill(); g.restore(); } else disc(g, X + Math.cos(a) * d, y + Math.sin(a) * d, r, cl(C, o, o.arm ? i % o.arm : Math.floor(i / 34))); } }); },
    flow(g, v, C, o, R) { const p = R() * 9, q = R() * 9; for (let i = 0; i < o.n; i++) { let x = L + R() * 260, y = R() * v.H; const l = [[x, y]]; for (let k = 0; k < o.l; k++) { const a = Math.sin(x * 0.018 * (o.f || 1) + p) * 1.5 + Math.cos(y * 0.045 * (o.f || 1) + q) * 1.3; x += Math.cos(a) * 4; y += Math.sin(a) * 4; l.push([x, y]); } line(g, l, cl(C, o, i), o.w * (0.5 + R() * 0.8), 'round'); } },
    ripple(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = R() * W, y = R() * v.H, m = o.r * (0.5 + R() * 0.8), n = o.k || 5; for (let q = 1; q <= n; q++) { g.beginPath(); g.ellipse(x, y, m * q / n, m * q / n * 0.72, 0, 0, TAU); g.strokeStyle = cl(C, o, i); g.lineWidth = o.w * (1.25 - q / n); g.stroke(); } disc(g, x, y, o.w, cl(C, o, i + 1)); } },
    sierp(g, v, C, o) { const f = (a, b, c, n, k) => { if (!n) { poly(g, [a, b, c], cl(C, o, k)); return; } const m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], x = m(a, b), y = m(b, c), z = m(a, c); f(a, x, z, n - 1, k); f(x, b, y, n - 1, k + 1); f(z, y, c, n - 1, k + 2); }; const s = o.r, h = s * 0.866; for (let i = 0, x = L; x < E; x += s / 2, i++) if (v.top) { const y = v.mid + (i % 2 ? 1 : -1) * h * 0; f([x, v.mid], [x + s, v.mid], [x + s / 2, v.mid + (i % 2 ? h : h)], o.n, i); f([x, v.mid], [x + s, v.mid], [x + s / 2, v.mid - h], o.n, i); if (y) i++; x += s / 2; } else { f([x, HS + 1], [x + s, HS + 1], [x + s / 2, HS + 1 - h], o.n, i); x += s / 2; } },
    hilbert(g, v, C, o) { const n = 1 << o.n, s = o.r, at = (d) => { let x = 0, y = 0, t = d; for (let q = 1; q < n; q *= 2) { const a = 1 & (t / 2), b = 1 & (t ^ a); if (!b) { if (a) { x = q - 1 - x; y = q - 1 - y; } [x, y] = [y, x]; } x += q * a; y += q * b; t = Math.floor(t / 4); } return [x, y]; }, l = n * s; for (let j = 0, y0 = v.top ? v.mid - l : 0; y0 < v.H; y0 += l) for (let x0 = L; x0 < E; x0 += l, j++) { const p = []; for (let d = 0; d < n * n; d++) { const q = at(d); p.push([x0 + q[0] * s + s / 2, y0 + q[1] * s + s / 2]); } line(g, p, cl(C, o, j), o.w, 'square'); } },
    cells(g, v, C, o, R) { const P = []; for (let i = 0; i < o.n * 3 && P.length < o.n; i++) { const x = L + R() * 260, y = R() * (v.H + 20) - 10; if (!P.some((q) => Math.hypot(q[0] - x, q[1] - y) < (o.min || 9))) P.push([x, y]); } cellsOf(P, L - 10, -20, E + 10, v.H + 20).forEach((q, i) => { const c = P[i], k = R(), z = q.map((a) => { const d = Math.hypot(a[0] - c[0], a[1] - c[1]) || 1, t = Math.max(0.1, 1 - o.gap / d); return [c[0] + (a[0] - c[0]) * t, c[1] + (a[1] - c[1]) * t]; }); if (z.length < 3 || (o.fade && k > clamp01((o.fade > 0 ? c[0] : 200 - c[0]) / 150))) return; const f = (p, col) => { if (!o.round) { poly(g, p, col); return; } g.beginPath(); p.forEach((a, n) => { const b = p[(n + 1) % p.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!n) { const e = p[p.length - 1]; g.moveTo((e[0] + a[0]) / 2, (e[1] + a[1]) / 2); } g.quadraticCurveTo(a[0], a[1], m[0], m[1]); }); g.closePath(); g.fillStyle = col; g.fill(); }; f(z, cl(C, o, Math.floor(k * 97))); if (o.in) f(z.map((a) => [c[0] + (a[0] - c[0]) * o.in, c[1] + (a[1] - c[1]) * o.in]), cl(C, o, Math.floor(k * 97) + 1)); }); },
    bars(g, v, C, o, R) { const T = rng(o.s || 4); for (let x = L, i = 0; x < E; i++) { const w = 0.8 + T() * T() * o.r, n = 1 + T() * o.r * 0.5; if (!o.part || (v.top ? Math.abs(x - 78) < 38 || x > 138 : x > 55 && x < 145)) box(g, x, o.low ? v.H * (0.1 + T() * 0.5) : -3, w, v.H + 6, cl(C, o, i)); x += w + n; } },
    qr(g, v, C, o, R) { const s = o.r; for (let x = L; x < E; x += s) for (let y = 0; y < v.H; y += s) if (R() < 0.46) box(g, x, y, s + 0.15, s + 0.15, cl(C, o, 0)); (v.top ? [[142, 12], [142, 78], [48, 12], [48, 78], [96, 45]] : [[70, 6], [112, 6], [70, 34]]).forEach(([x, y]) => { box(g, x - s, y - s, s * 9, s * 9, C.base); box(g, x, y, s * 7, s * 7, cl(C, o, 0)); box(g, x + s, y + s, s * 5, s * 5, C.base); box(g, x + s * 2, y + s * 2, s * 3, s * 3, cl(C, o, 1)); }); },
    sashiko(g, v, C, o) { const s = o.r; g.setLineDash([s * 0.16, s * 0.1]); for (let x = L; x < E + s; x += s) rows(v, s, (y) => ring(g, x, y, s * 0.707, cl(C, o, 0), o.w)); g.setLineDash([]); if (o.c[1]) for (let x = L; x < E + s; x += s) rows(v, s, (y) => star(g, x, y, s * 0.16, cl(C, o, 1), 4, 0.4, 0)); },
    damask(g, v, C, o) { const s = o.r; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s * 1.7, (y0) => { const y = y0 + (i % 2) * s * 0.85; g.save(); g.translate(x, y); if (v.top) g.rotate(Math.PI / 2); g.scale(s / 20, s / 20); const F = (p, c) => { g.fillStyle = c; g.fill(new global.Path2D(p)); }, a = cl(C, o, 0), b = cl(C, o, 1); F('M0 -15C6 -9 9 -3 5 2C10 0 12 5 8 8C5 10 2 8 2 5L0 15L-2 5C-2 8 -5 10 -8 8C-12 5 -10 0 -5 2C-9 -3 -6 -9 0 -15Z', a); F('M0 -11C3 -7 4 -3 0 2C-4 -3 -3 -7 0 -11Z', b); F('M-15 -4C-10 -9 -8 -4 -12 -2ZM15 -4C10 -9 8 -4 12 -2Z', a); disc(g, 0, 12, 1.6, a); disc(g, 7, 5, 1.2, b); disc(g, -7, 5, 1.2, b); g.restore(); }); },
    paisley(g, v, C, o, R) { places(v, R, o.n, o.r, o.gap == null ? 0 : o.gap).forEach(([x, y, r], i) => { g.save(); g.translate(x, y); g.rotate(R() * TAU); g.scale((i % 2 ? 1 : -1) * r / 10, r / 10); const F = (k) => { g.beginPath(); g.moveTo(3 * k, -11 * k); g.bezierCurveTo(-4 * k, -10 * k, -9 * k, -2 * k, -7 * k, 4 * k); g.bezierCurveTo(-5 * k, 11 * k, 6 * k, 11 * k, 7 * k, 3 * k); g.bezierCurveTo(8 * k, -4 * k, -2 * k, -4 * k, 3 * k, -11 * k); g.closePath(); }; F(1); g.fillStyle = cl(C, o, i); g.fill(); g.strokeStyle = cl(C, o, i + 1); g.lineWidth = 0.9; F(0.78); g.stroke(); F(0.48); g.fillStyle = cl(C, o, i + 1); g.fill(); disc(g, 0, 3, 1.7, cl(C, o, i + 2)); for (let a = 0.4; a < 4.6; a += 0.5) disc(g, Math.cos(a) * 9.2, 2.4 + Math.sin(a) * 8.6, 0.75, cl(C, o, i + 1)); g.restore(); }); },
    terrazzo(g, v, C, o, R) { places(v, R, o.n, o.r, -1).forEach(([x, y, r], i) => { const n = 4 + Math.floor(R() * 3), a = R() * TAU; poly(g, [...Array(n)].map((_, q) => { const t = a + (q + R() * 0.6) * TAU / n, d = r * (0.6 + R() * 0.5); return [x + Math.cos(t) * d, y + Math.sin(t) * d]; }), cl(C, o, i)); }); },
    gingham(g, v, C, o) { const s = o.r, c = cl(C, o, 0); for (let x = L; x < E; x += s * 2) box(g, x, -3, s, v.H + 6, alpha(c, 0.5)); rows(v, s * 2, (y) => box(g, L, y, W + 60, s, alpha(c, 0.5))); if (o.c[1]) for (let x = L; x < E; x += s * 2) rows(v, s * 2, (y) => line(g, [[x + 1, y + 1], [x + s - 1, y + s - 1]], cl(C, o, 1), 1)); },
    film(g, v, C, o) { const h = o.r, f = (y, a) => { g.save(); g.translate(100, y); g.rotate(a); box(g, -170, -h / 2, 340, h, cl(C, o, 0)); for (let x = -168; x < 170; x += h * 0.24) { box(g, x, -h * 0.45, h * 0.12, h * 0.11, cl(C, o, 1)); box(g, x, h * 0.34, h * 0.12, h * 0.11, cl(C, o, 1)); } for (let x = -168, i = 0; x < 170; x += h * 0.96, i++) box(g, x, -h * 0.27, h * 0.86, h * 0.54, cl(C, o, 2 + i % Math.max(1, o.c.length - 2))); g.restore(); }; if (v.top) { f(v.mid - 26, o.a || 0); f(v.mid + 26, -(o.a || 0)); } else f(37, (o.a || 0) * 0.6); },
    piano(g, v, C, o) { const w = o.r, f = (y, h, d) => { box(g, L, y, W + 60, h, cl(C, o, 0)); for (let i = 0, x = L; x < E; i++, x += w) { line(g, [[x, y], [x, y + h]], cl(C, o, 1), 0.8); if ([1, 2, 4, 5, 6].includes(i % 7)) box(g, x - w * 0.3, d > 0 ? y : y + h * 0.4, w * 0.6, h * 0.6, cl(C, o, 1)); } }; if (v.top) { f(3, 30, 1); f(HT - 33, 30, -1); box(g, L, 35, W + 60, 2, cl(C, o, 2)); box(g, L, HT - 37, W + 60, 2, cl(C, o, 2)); } else { f(26, 32, 1); box(g, L, 22, W + 60, 2.4, cl(C, o, 2)); } },
    music(g, v, C, o, R) { const n = o.n; for (let j = 0; j < n; j++) { const y0 = (j + 0.5) * v.H / n, f = (x) => y0 + Math.sin(x * 0.03 + j * 2) * (o.a || 5); for (let q = -2; q <= 2; q++) { const p = []; for (let x = L; x <= E; x += 4) p.push([x, f(x) + q * o.r * 0.5]); line(g, p, cl(C, o, 0), 0.7); } for (let x = L + 8 + R() * 8; x < E; x += o.r * (1.5 + R() * 1.6)) { const y = f(x) + (Math.floor(R() * 5) - 2) * o.r * 0.5, u = R() < 0.5 ? -1 : 1; g.beginPath(); g.ellipse(x, y, o.r * 0.42, o.r * 0.3, -0.35, 0, TAU); g.fillStyle = cl(C, o, 1); g.fill(); line(g, [[x - u * o.r * 0.36, y], [x - u * o.r * 0.36, y + u * o.r * 1.9]], cl(C, o, 1), 0.9); if (R() < 0.4) line(g, [[x - u * o.r * 0.36, y + u * o.r * 1.9], [x - u * o.r * 0.36 + o.r * 0.8, y + u * o.r * 1.3]], cl(C, o, 1), 1.4); } } },
    circuitmap(g, v, C, o) { const T = rng(o.s || 1), f = (x, y, r, q) => { const p = [...Array(11)].map((_, i) => { const a = i / 11 * TAU, d = r * (0.5 + T() * 0.62); return [x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d * q]; }); smooth(g, p, cl(C, o, 0), o.w + 2.6, true); g.setLineDash([3, 3]); smooth(g, p, cl(C, o, 2), o.w + 2.6, true); g.setLineDash([]); smooth(g, p, cl(C, o, 1), o.w, true); const a = p[0], b = p[1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; for (let i = -2; i < 2; i++) box(g, m[0] - 1.6, m[1] + i * o.w / 4, 1.6, o.w / 4, i % 2 ? '#ffffff' : '#0b0e15'); }; if (v.top) { f(156, v.mid, 30, 1.25); f(62, v.mid, 36, 1.1); } else f(97, 34, 40, 0.62); },
    kerb(g, v, C, o) { const s = o.r, h = o.w, f = (F) => { for (let x = L, i = 0; x < E; x += s, i++) poly(g, [[x, F(x)], [x + s, F(x + s)], [x + s, F(x + s) + h], [x, F(x) + h]], cl(C, o, i)); }; if (v.top) { f((x) => 10 + 9 * Math.sin(x * 0.03)); f((x) => HT - 10 - h - 9 * Math.sin(x * 0.03)); if (o.mid) f(() => v.mid - h / 2); } else f((x) => 43 + 7 * Math.sin(x * 0.028)); },
    tread(g, v, C, o) { const f = (y, a, w) => { g.save(); g.translate(100, y); g.rotate(a); for (let x = -170; x < 170; x += w * 0.42) { const c = cl(C, o, 0); [-1, 1].forEach((k) => { poly(g, [[x, k * w * 0.06], [x + w * 0.24, k * w * 0.06], [x + w * 0.06, k * w * 0.32], [x - w * 0.18, k * w * 0.32]], c); box(g, x - w * 0.2, k > 0 ? w * 0.37 : -w * 0.5, w * 0.27, w * 0.13, c); }); } g.restore(); }; if (v.top) { if (o.x) { f(v.mid, 0.42, o.r); f(v.mid, -0.42, o.r); } else { f(v.mid - 27, 0, o.r); f(v.mid + 27, 0, o.r); } } else f(37, o.x ? -0.2 : 0, o.r); },
    metro(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { let x = L, y = (i + 0.5) * v.H / o.n; const p = [[x, y]], st = []; while (x < E) { x += 14 + R() * 30; p.push([x, y]); st.push([x - 7, y]); const d = (R() < 0.5 ? -1 : 1) * (6 + R() * 16); if (y + d > 4 && y + d < v.H - 4) { x += Math.abs(d); y += d; p.push([x, y]); } } line(g, p, cl(C, o, i), o.w, 'round'); st.forEach(([a, b], q) => { disc(g, a, b, o.w * 0.95, o.dot ? C[o.dot] : C.white); if (q % 3 === 0) ring(g, a, b, o.w * 1.05, C.black, 0.9); }); } },
    parquet(g, v, C, o) { const w = o.r, h = o.r * 0.38; for (let i = 0, x = L; x < E; i++, x += w) for (let y = -w, j = 0; y < v.H + w; y += h, j++) { const d = i % 2 ? w * 0.6 : 0, e = i % 2 ? 0 : w * 0.6; poly(g, [[x + 0.35, y + d], [x + w - 0.35, y + e], [x + w - 0.35, y + e + h - 0.7], [x + 0.35, y + d + h - 0.7]], cl(C, o, i % 2 ? j : j * 2 + 1)); } },
    patches(g, v, C, o) { const r = o.r, dx = r * 1.5, dy = r * 1.732; for (let i = 0, x = L; x < E + r; i++, x += dx) rows(v, dy, (y0, j) => { const y = y0 + (i % 2) * dy / 2, five = (((i - (j - ((i - (i & 1)) >> 1))) % 3) + 3) % 3 === 0; if (five) poly(g, ngon(x, y, r * 0.66, 5, 0.3), cl(C, o, 0)); line(g, ngon(x, y, r, 6, 0).concat([ngon(x, y, r, 6, 0)[0]]), cl(C, o, 1), o.w); if (five && o.c[2]) disc(g, x, y, r * 0.2, cl(C, o, 2)); }); },
    trellis(g, v, C, o, R) { const s = o.r; for (let x = L - v.H; x < E + v.H; x += s) { line(g, [[x, -3], [x + v.H + 6, v.H + 3]], cl(C, o, 0), o.w); line(g, [[x + v.H + 6, -3], [x, v.H + 3]], cl(C, o, 0), o.w); } for (let i = 0; i < o.n; i++) { const x = R() * W, y = R() * v.H, a = R() * TAU; for (let q = 0; q < 3; q++) { g.save(); g.translate(x, y); g.rotate(a + q * 2.1); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.25, -s * 0.24, s * 0.6, 0); g.quadraticCurveTo(s * 0.25, s * 0.24, 0, 0); g.fillStyle = cl(C, o, 1); g.fill(); g.restore(); } if (i % 2) for (let q = 0; q < 5; q++) disc(g, x + Math.cos(q * 1.26) * s * 0.13, y + Math.sin(q * 1.26) * s * 0.13, s * 0.11, cl(C, o, 2)); } },
    crack(g, v, C, o, R) { const x0 = o.rear ? -4 : v.top ? 190 : 185, y0 = v.H * 0.5, d0 = o.rear ? 0 : Math.PI, f = (x, y, a, l, w, k) => { const p = [[x, y]]; for (let i = 0; i < l; i++) { a += (R() - 0.5) * 1.05; x += Math.cos(a) * 7; y += Math.sin(a) * 7; p.push([x, y]); if (k < 2 && R() < 0.2) f(x, y, a + (R() < 0.5 ? -0.8 : 0.8), l * 0.55, w * 0.6, k + 1); } p.forEach((q, i) => { if (i) line(g, [p[i - 1], q], cl(C, o, 0), w * (1 - i / p.length * 0.75), 'round'); }); if (o.c[1]) p.forEach((q, i) => { if (i) line(g, [p[i - 1], q], cl(C, o, 1), w * 0.34 * (1 - i / p.length * 0.6), 'round'); }); }; for (let i = 0; i < o.n; i++) f(x0, y0, d0 + (i - (o.n - 1) / 2) * 0.55, o.l || 24, o.w, 0); },
    bauhaus(g, v, C, o, R) { const s = o.r; for (let x = L; x < E; x += s) rows(v, s, (y) => { const a = cl(C, o, Math.floor(R() * 9)), b = cl(C, o, Math.floor(R() * 9) + 1), k = Math.floor(R() * 7), q = Math.floor(R() * 4); g.save(); g.translate(x + s / 2, y + s / 2); g.rotate(q * TAU / 4); g.beginPath(); g.rect(-s / 2, -s / 2, s, s); g.clip(); const h = s / 2; if (k < 2) { g.beginPath(); g.moveTo(-h, -h); g.arc(-h, -h, s, 0, TAU / 4); g.closePath(); g.fillStyle = a; g.fill(); if (k) { g.beginPath(); g.moveTo(-h, -h); g.arc(-h, -h, h, 0, TAU / 4); g.closePath(); g.fillStyle = b; g.fill(); } } else if (k === 2) { disc(g, 0, 0, h * 0.86, a); disc(g, 0, 0, h * 0.4, b); } else if (k === 3) { disc(g, 0, -h, h, a); disc(g, 0, h, h, b); } else if (k === 4) poly(g, [[-h, -h], [h, h], [-h, h]], a); else if (k === 5) { for (let i = 0; i < 3; i++) box(g, -h, -h + i * s / 3, s, s / 6, a); } else { box(g, -h, -h, s, s, a); disc(g, 0, 0, h * 0.5, b); } g.restore(); }); },
    mondrian(g, v, C, o, R) { const f = (x, y, w, h, n) => { if (n && (w > o.r || h > o.r)) { const t = 0.3 + R() * 0.4; if (w > h * 1.1) { f(x, y, w * t, h, n - 1); f(x + w * t, y, w * (1 - t), h, n - 1); } else { f(x, y, w, h * t, n - 1); f(x, y + h * t, w, h * (1 - t), n - 1); } return; } if (R() < o.k) box(g, x, y, w, h, cl(C, o, 1 + Math.floor(R() * (o.c.length - 1)))); g.strokeStyle = cl(C, o, 0); g.lineWidth = o.w; g.strokeRect(x, y, w, h); }; f(L, -4, W + 60, v.H + 8, o.n); },
    bulge(g, v, C, o) { const s = o.r, B = v.top ? [[160, v.mid, 40], [64, v.mid, 42]] : [[97, 34, 44], [20, 40, 26], [178, 34, 26]], w = (x, y) => { for (const [a, b, r] of B) { const dx = x - a, dy = y - b, d = Math.hypot(dx, dy) / r; if (d < 1) { const k = o.pinch ? Math.pow(d, 0.6) : Math.pow(d, -0.45 * (1 - d)) * 1; const m = o.pinch ? k * 0.85 + 0.15 : Math.min(k, 2.6); return [a + dx * m * (o.pinch ? 1 : 1 - 0.0 * d), b + dy * m]; } } return [x, y]; }; for (let i = 0, x = L; x < E; i++, x += s) rows(v, s, (y, j) => { if ((i + j) % 2) return; const p = [], n = 4; for (let q = 0; q < n; q++) p.push(w(x + s * q / n, y)); for (let q = 0; q < n; q++) p.push(w(x + s, y + s * q / n)); for (let q = 0; q < n; q++) p.push(w(x + s - s * q / n, y + s)); for (let q = 0; q < n; q++) p.push(w(x, y + s - s * q / n)); if (o.dot) { const m = w(x + s / 2, y + s / 2), e = w(x, y + s / 2); disc(g, m[0], m[1], Math.hypot(m[0] - e[0], m[1] - e[1]) * 0.86, cl(C, o, i)); } else poly(g, p, cl(C, o, i)); }); },
    sine(g, v, C, o) { const s = o.r, f = (y, x) => { let z = 0; (o.b || [[60, 0.5, 20], [150, 0.4, 18]]).forEach(([a, b, h]) => { z += h * Math.exp(-((x - a) ** 2) / 700) * Math.exp(-((y - b * v.H) ** 2) / 900) * (y > b * v.H ? 1 : -1); }); return y + z + (o.a || 0) * Math.sin(x * 0.06 + y * 0.02); }; let i = 0; for (let y = -s * 6; y < v.H + s * 6; y += s, i++) { if (i % 2) continue; const p = [], q = []; for (let x = L; x <= E; x += 3) { p.push([x, f(y, x)]); q.unshift([x, f(y + s, x)]); } poly(g, p.concat(q), cl(C, o, i / 2)); } },
    nest(g, v, C, o) { const f = (x, y, r) => { for (let i = 0; i < o.k; i++) { const p = ngon(x, y, r * Math.pow(o.z || 0.86, i), o.n, i * (o.a || 0.12) + (o.n === 4 ? 0.785 : -1.57)); if (o.line) line(g, p.concat([p[0], p[1]]), cl(C, o, i), o.w || 1.4); else poly(g, p, cl(C, o, i)); } }; if (o.grid) { const s = o.r * 1.45; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y) => f(x, y + (i % 2) * s / 2, o.r)); } else hubs(v).forEach(([x, y, r]) => f(x, y, r * (o.r || 1.6))); },
    knit(g, v, C, o, R) { const w = o.r, h = w * 0.8, P = { fair: ['0010100', '0101010', '1010101', '0101010', '0010100', '0000000'], snow: ['1001001', '0101010', '0011100', '1111111', '0011100', '0101010', '1001001', '0000000'], tree: ['00010000', '11111110', '01111100', '00111000', '01111100', '00111000', '00010000', '00000000'], heart: ['00010000', '00111000', '01111100', '11111110', '11111110', '01101100', '00000000', '00000000'], bars: ['1', '1', '0', '2', '0'], plain: ['1'] }[o.p || 'fair'], up = v.top; for (let i = 0; i * w < (up ? v.H : 260) + w; i++) for (let j = 0; j * h < (up ? 270 : v.H + 8); j++) { const b = P[up ? j % P.length : P.length - 1 - j % P.length], k = +b[i % b.length]; if (!k && !o.all) continue; const c = cl(C, o, k ? k - 1 : o.c.length - 1), X = i * w, Y = j * h, q = [[-w / 2, -h * 0.75], [0, 0], [w / 2, -h * 0.75]]; const t = (a) => (up ? [L + Y + a[1] + h, X + a[0]] : [L + X + a[0], Y + a[1]]); line(g, q.map(t), c, w * 0.4, 'round'); } },
    granny(g, v, C, o) { const s = o.r; for (let i = 0, x = L + s / 2; x < E + s; i++, x += s) rows(v, s, (y0, j) => { const y = y0 + s / 2; for (let k = 4; k > 0; k--) { const h = s * 0.49 * k / 4, c = cl(C, o, i + j + k); box(g, x - h, y - h, h * 2, h * 2, c); const n = k * 2 + 1; for (let q = 0; q < n; q++) { const t = -h + (q + 0.5) * h * 2 / n; [[t, -h], [t, h], [-h, t], [h, t]].forEach(([a, b]) => disc(g, x + a * 0.96, y + b * 0.96, h / n * 0.92, c)); } } disc(g, x, y, s * 0.05, cl(C, o, i + j)); }); },
    sequin(g, v, C, o) { const r = o.r; for (let i = 0, x = E + r; x > L - r; i++, x -= r * 0.92) rows(v, r * 1.7, (y0) => { const y = y0 + (i % 2) * r * 0.85, u = clamp01((x - L) / 250 + 0.08 * Math.sin(i * 1.7 + y * 0.4)) * (o.c.length - 1), a = Math.floor(u), c = mix(C[o.c[a]], C[o.c[Math.min(o.c.length - 1, a + 1)]], u - a), q = g.createLinearGradient(x - r, y + r, x + r, y - r), h = (hash(i + ':' + Math.round(y)) % 100) / 100; disc(g, x - 0.5, y + 0.6, r, 'rgba(4,6,12,.35)'); q.addColorStop(0, mix(c, '#05070c', 0.35)); q.addColorStop(0.4 + h * 0.2, c); q.addColorStop(0.55 + h * 0.2, mix(c, '#ffffff', 0.25 + h * 0.6)); q.addColorStop(1, c); disc(g, x, y, r, q); disc(g, x + r * 0.5, y, r * 0.12, 'rgba(4,6,12,.55)'); }); },
    studs(g, v, C, o, R) { const s = o.r, z = s * (o.k || 0.43); for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y0) => { const y = y0 + (o.off ? (i % 2) * s / 2 : 0); if (o.fade && R() > (o.fade > 0 ? x / 140 : (190 - x) / 140)) return; const c = cl(C, o, 0), P = [[x - z, y], [x, y - z], [x + z, y], [x, y + z]]; if (o.dome) { const f = g.createRadialGradient(x + z * 0.3, y - z * 0.35, z * 0.1, x, y, z); f.addColorStop(0, mix(c, '#ffffff', 0.7)); f.addColorStop(0.5, c); f.addColorStop(1, mix(c, '#05070c', 0.5)); disc(g, x, y, z, f); } else { [['#ffffff', 0.55], ['#ffffff', 0.2], ['#05070c', 0.18], ['#05070c', 0.42]].forEach(([k, a], q) => poly(g, [[x, y], P[(q + 1) % 4], P[(q + 2) % 4]], mix(c, k, a))); } }); },
    floorplate(g, v, C, o) { const s = o.r; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y, j) => { g.save(); g.translate(x + s / 2, y + s / 2); g.rotate((i + j) % 2 ? 0.785 : -0.785); (o.n === 1 ? [0] : [-0.26, 0, 0.26]).forEach((d) => { g.beginPath(); g.ellipse(0, d * s, s * 0.42, s * 0.085 * (o.n === 1 ? 1.6 : 1), 0, 0, TAU); g.fillStyle = cl(C, o, i + j); g.fill(); }); g.restore(); }); },
    drops(g, v, C, o, R) { places(v, R, o.n, o.r, 0.4).forEach(([x, y, z], i) => { const r = z * (i % 4 ? 0.45 + R() * 0.3 : 1), c = cl(C, o, i), f = g.createLinearGradient(x + r, y - r, x - r, y + r); f.addColorStop(0, mix(c, '#05070c', 0.35)); f.addColorStop(0.6, c); f.addColorStop(1, mix(c, '#ffffff', 0.75)); lift(g, v, 1.1, () => { g.beginPath(); g.ellipse(x, y, r, r * (0.8 + R() * 0.25), R() * 3, 0, TAU); g.fillStyle = f; g.fill(); }); g.beginPath(); g.ellipse(x + r * 0.35, y - r * 0.38, r * 0.24, r * 0.14, -0.7, 0, TAU); g.fillStyle = 'rgba(255,255,255,.95)'; g.fill(); }); },
    trees(g, v, C, o, R) { const f = (x, y, a, l, w, n) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; line(g, [[x, y], [X, Y]], cl(C, o, 0), w, 'round'); if (!n) { if (o.c[1]) disc(g, X, Y, o.leaf || 2, cl(C, o, 1 + Math.floor(R() * (o.c.length - 1)))); return; } const k = R() < 0.25 ? 3 : 2; for (let i = 0; i < k; i++) f(X, Y, a + (i - (k - 1) / 2) * (0.75 + R() * 0.5) + (R() - 0.5) * 0.3, l * (0.68 + R() * 0.16), w * 0.68, n - 1); }; for (let i = 0; i < o.n; i++) { const x = (i + 0.5) * W / o.n + (R() - 0.5) * 9; if (v.top) { f(x, -2, 1.57, o.r, o.w, o.k || 4); f(x + W / o.n / 2, HT + 2, -1.57, o.r, o.w, o.k || 4); } else f(x, HS + 2, -1.57, o.r, o.w, o.k || 4); } },
    waveform(g, v, C, o) { const T = rng(o.s || 2), m = v.top ? v.mid : 35, h = v.top ? 44 : 25; for (let i = 0, x = L; x < E; i++, x += o.r) { const e = 0.12 + 0.88 * Math.abs(Math.sin(i * 0.13 + (o.s || 0)) * Math.sin(i * 0.41)) * (0.55 + T() * 0.45), z = h * e; if (o.round) line(g, [[x, m - z], [x, m + z]], cl(C, o, Math.floor(i / (o.run || 1))), o.r * 0.55, 'round'); else { box(g, x, m - z, o.r * 0.7, z * 0.94, cl(C, o, 0)); box(g, x, m + z * 0.06, o.r * 0.7, z * 0.8, cl(C, o, 1)); } } },
    runes(g, v, C, o, R) { const s = o.r; for (let i = 0, x = L + s; x < E; i++, x += s * (v.top ? 1.7 : 1.25)) rows(v, s * (v.top ? 1.25 : 1.7), (y) => { if (o.few && R() < o.few) return; const P = [[-0.35, -0.6], [0.35, -0.6], [-0.35, 0], [0.35, 0], [-0.35, 0.6], [0.35, 0.6], [0, -0.3], [0, 0.3]], n = 2 + Math.floor(R() * 2), q = [[-0.35, -0.6], [-0.35, 0.6]], at = (a) => (v.top ? [x + a[1] * s, y + a[0] * s] : [x + a[0] * s, y + a[1] * s]), c = cl(C, o, Math.floor(R() * 9)); line(g, q.map(at), c, o.w, 'round'); let a = P[Math.floor(R() * 8)]; for (let k = 0; k < n; k++) { const b = P[Math.floor(R() * 8)]; line(g, [at(a), at(b)], c, o.w, 'round'); a = b; } if (R() < 0.2) disc(g, ...at([0.5, 0]), o.w * 0.8, c); }); },
    pinstripe(g, v, C, o) { twin(g, v, (q, H) => { const Z = H / 52, f = (x, s, m) => { const c = (p, k, w) => { q.beginPath(); p.forEach((a, i) => { const b = a.map((z, n) => (n % 2 ? H - z * Z * s : x + m * z * s)); i ? q.bezierCurveTo(...b) : q.moveTo(...b); }); q.strokeStyle = cl(C, o, k); q.lineWidth = w; q.lineCap = 'round'; q.stroke(); }; c([[0, 2], [20, 2, 34, 14, 26, 26], [20, 36, 6, 30, 12, 20]], 0, o.w); c([[-4, 6], [14, 8, 30, 22, 18, 38], [10, 46, -4, 40, 2, 32]], 1, o.w * 0.8); c([[4, 0], [30, 2, 52, 6, 74, 2]], 0, o.w * 0.9); c([[22, 12], [36, 16, 50, 24, 48, 36], [46, 42, 38, 40, 40, 34]], 1, o.w * 0.7); c([[-10, 0], [-6, 18, -10, 34, -2, 46]], 0, o.w * 0.7); [[12, 20], [2, 32], [40, 34]].forEach(([a, b]) => disc(q, x + m * a * s, H - b * Z * s, o.w * 1.1, cl(C, o, 2))); }; f(92, 1, 1); f(92, 1, -1); f(182, 0.62, -1); f(6, 0.62, 1); }); },
    laurel(g, v, C, o) { const f = (x, y, r, rot) => { g.save(); g.translate(x, y); g.rotate(rot); [-1, 1].forEach((m) => { for (let i = 0; i < 11; i++) { const a = Math.PI / 2 + m * (0.35 + i * 0.23), X = Math.cos(a) * r, Y = Math.sin(a) * r; [-1, 1].forEach((k) => { g.save(); g.translate(X, Y); g.rotate(a + m * (Math.PI / 2 + k * 0.62)); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.16, -r * 0.13, r * 0.36, 0); g.quadraticCurveTo(r * 0.16, r * 0.13, 0, 0); g.fillStyle = cl(C, o, i); g.fill(); g.restore(); }); } g.beginPath(); g.arc(0, 0, r, m > 0 ? Math.PI / 2 : Math.PI / 2 - 2.9, m > 0 ? Math.PI / 2 + 2.9 : Math.PI / 2); g.strokeStyle = cl(C, o, 0); g.lineWidth = r * 0.05; g.stroke(); }); if (o.m) thing(g, C, o.m, 0, 0, r * 0.52, 0, [o.mc || 'white', 'acc', 'black'], o.fx); else star(g, 0, 0, r * 0.5, cl(C, o, 1), 5, 0.42, -Math.PI / 2); g.restore(); }; hubs(v).forEach(([x, y, r]) => f(x, y, r * (v.top ? 0.92 : 0.9), v.top ? Math.PI / 2 : 0)); },
    tiedye(g, v, C, o, R) { hubs(v).concat(v.top ? [[112, 0, 26], [112, HT, 26], [8, v.mid, 22]] : [[14, 10, 24], [186, 50, 24]]).forEach(([x, y, r], h) => { const n = o.n || 24, J = [...Array(n)].map(() => 0.75 + R() * 0.5); for (let k = 9; k > 0; k--) { g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * TAU + (o.tw || 0) * k * 0.12, d = r * (o.r || 1.5) * k / 9 * J[i % n]; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fillStyle = cl(C, o, k + h); g.fill(); } }); },
    streets(g, v, C, o, R) { g.save(); g.translate(100, v.H / 2); g.rotate(o.a || 0.3); const s = o.r; for (let x = -190; x < 190; x += s * (0.8 + R() * 0.5)) { line(g, [[x, -130], [x, 130]], cl(C, o, 0), R() < 0.25 ? o.w * 2 : o.w); } for (let y = -130; y < 130; y += s * (0.7 + R() * 0.5)) line(g, [[-190, y], [190, y]], cl(C, o, 0), R() < 0.25 ? o.w * 2 : o.w); for (let i = 0; i < 9; i++) { const x = -110 + R() * 220, y = -60 + R() * 120; box(g, x, y, s * (0.8 + R()), s * (0.6 + R() * 0.8), cl(C, o, 1)); } smooth(g, [[-190, 60], [-90, 20], [-20, 45], [60, -10], [120, 15], [190, -40]], cl(C, o, 2), o.w * 4.5); for (let i = 0; i < 5; i++) { const x = -90 + R() * 180, y = -40 + R() * 80; disc(g, x, y - 3, 2.6, cl(C, o, 3)); poly(g, [[x - 2.2, y - 1.8], [x + 2.2, y - 1.8], [x, y + 3]], cl(C, o, 3)); } g.restore(); },
    globe(g, v, C, o) { hubs(v).forEach(([x, y, r0]) => { const r = r0 * 0.98; g.save(); g.translate(x, y); g.rotate(-0.35); disc(g, 0, 0, r, cl(C, o, 0)); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip(); [[-0.5, -0.5, 0.42], [-0.3, 0.1, 0.24], [-0.2, 0.55, 0.3], [0.42, -0.35, 0.5], [0.55, 0.3, 0.3], [0.1, -0.72, 0.2]].forEach(([a, b, k], i) => blob(g, rng(i * 7 + (o.s || 3)), a * r, b * r, k * r, cl(C, o, 1), 0.45)); for (let i = 1; i < 5; i++) { g.beginPath(); g.ellipse(0, 0, r * i / 5, r, 0, 0, TAU); g.strokeStyle = cl(C, o, 2); g.lineWidth = 0.7; g.stroke(); } for (let i = -3; i < 4; i++) line(g, [[-r, i * r / 4], [r, i * r / 4]], cl(C, o, 2), 0.7); g.restore(); ring(g, x, y, r * 1.12, cl(C, o, 1), 1.4); }); },
    atoms(g, v, C, o, R) { const f = (x, y, r) => { const a0 = R() * 3; for (let k = 0; k < 3; k++) { g.save(); g.translate(x, y); g.rotate(a0 + k * Math.PI / 3); g.beginPath(); g.ellipse(0, 0, r, r * 0.36, 0, 0, TAU); g.strokeStyle = cl(C, o, 0); g.lineWidth = o.w; g.stroke(); const t = R() * TAU; disc(g, Math.cos(t) * r, Math.sin(t) * r * 0.36, o.w * 1.7, cl(C, o, 1)); g.restore(); } disc(g, x, y, r * 0.19, cl(C, o, 2)); }; if (o.one) hubs(v).forEach(([x, y, r]) => f(x, y, r)); else places(v, R, o.n, o.r, 1).forEach(([x, y, r]) => f(x, y, r)); },
    molecule(g, v, C, o, R) { const r = o.r, dx = r * 1.5, dy = r * 1.732, seen = []; for (let i = 0, x = L; x < E; i++, x += dx) rows(v, dy, (y0) => { if (R() > o.k) return; const y = y0 + (i % 2) * dy / 2, p = ngon(x, y, r, 6, 0); line(g, p.concat([p[0]]), cl(C, o, 0), o.w); line(g, ngon(x, y, r * 0.74, 6, 0).slice(0, 2), cl(C, o, 0), o.w * 0.7); line(g, ngon(x, y, r * 0.74, 6, 0).slice(2, 4), cl(C, o, 0), o.w * 0.7); if (R() < 0.6) { const a = Math.floor(R() * 6) * TAU / 6; line(g, [[x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(a) * r * 1.6, y + Math.sin(a) * r * 1.6]], cl(C, o, 0), o.w); seen.push([x + Math.cos(a) * r * 1.6, y + Math.sin(a) * r * 1.6]); } p.forEach((q) => { if (R() < 0.35) seen.push(q); }); }); seen.forEach(([x, y], i) => { disc(g, x, y, o.w * 2, cl(C, o, 1 + i % (o.c.length - 1))); }); },
    sprite(g, v, C, o, R) { const M = { sword: ['......aa', '.....aba', '....aba.', 'c..aba..', 'ccaba...', '.cca....', 'dcccc...', 'dd..cc..'], potion: ['..cccc..', '...dd...', '...aa...', '..a..a..', '.abbbba.', 'abbbbbba', 'abbwbbba', '.aaaaaa.'], heart: ['.dd..dd.', 'daaddaad', 'dawaaaad', 'daaaaaad', 'daaaaabd', '.daaabd.', '..dabd..', '...dd...'], shroom: ['..dddd..', '.daabad.', 'dbaaaabd', 'daabbaad', 'ddddddd.', '.dwdwd..', '.dwwwd..', '..ddd...'], key: ['..aaa...', '.a...a..', '.a...a..', '..aaa...', '...a....', '...aa...', '...a....', '...aa...'], ghost: ['..aaaa..', '.aaaaaa.', 'adwaadwa', 'awwaawwa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'a.aa.aa.'], ship: ['...aa...', '...aa...', '..abba..', '..abba..', 'a.aaaa.a', 'aaaaaaaa', 'aacaacaa', '..c..c..'], dude: ['..aaaa..', '..abab..', '..aaaa..', '.cccccc.', 'c.cccc.c', '..cccc..', '..d..d..', '.dd..dd.'], cat: ['a.....a.', 'aa...aa.', 'aaaaaaa.', 'abaaaba.', 'aaacaaa.', '.aaaaa..', '.aaaaaa.', '.a.a.a.a'], gem: ['..aaaa..', '.awbbba.', 'awbbbbba', 'aabbbbaa', '.aabbaa.', '..abba..', '...aa...', '........'], coin: ['..dddd..', '.daaaad.', 'daabbaad', 'dabaaabd', 'dabaaabd', 'daabbaad', '.daaaad.', '..dddd..'], bomb: ['.....w..', '....d.w.', '...d....', '.dddd...', 'dawdddd.', 'dwddddd.', 'dddddddd', '.dddddd.'] }, l = [].concat(o.m), s = o.r / 8, f = (m, x, y) => M[m].forEach((q, j) => [...q].forEach((k, i) => { if (k === '.') return; const c = k === 'w' ? '#ffffff' : C[o.c[{ a: 0, b: 1, c: 2, d: 3 }[k] % o.c.length]], a = (i - 4) * s, b = (j - 4) * s; if (v.top) box(g, x - b - s, y + a, s + 0.12, s + 0.12, c); else box(g, x + a, y + b, s + 0.12, s + 0.12, c); })); if (o.one) hubs(v).forEach(([x, y, r]) => { const z = s; void z; const S2 = r * 1.75 / 8; M[l[0]].forEach((q, j) => [...q].forEach((k, i) => { if (k === '.') return; const c = k === 'w' ? '#ffffff' : C[o.c[{ a: 0, b: 1, c: 2, d: 3 }[k] % o.c.length]], a = (i - 4) * S2, b = (j - 4) * S2; if (v.top) box(g, x - b - S2, y + a, S2 + 0.12, S2 + 0.12, c); else box(g, x + a, y + b, S2 + 0.12, S2 + 0.12, c); })); }); else for (let i = 0, x = L + o.r; x < E; i++, x += o.r * 1.45) rows(v, o.r * 1.45, (y, j) => f(l[(i * 2 + j) % l.length], x, y + (i % 2) * o.r * 0.72)); },
    tentacle(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const m = (i + 0.5) / o.n, y0 = v.H * m, up = m < 0.5 ? -1 : 1, l = 150 + R() * 60, a = 7 + R() * 9, p = R() * 6, at = (t) => { const x = -26 + t * l * (1 - 0.22 * Math.max(0, t - 0.75) * 4), y = y0 + Math.sin(t * 5 + p) * a * (0.3 + t) - up * Math.pow(t, 3) * 9; return [x, y]; }; const w = (t) => o.w * (1 - t) + 0.8; for (let t = 0; t < 1; t += 0.012) { const q = at(t); disc(g, q[0], q[1], w(t), cl(C, o, 0)); } for (let t = 0.02; t < 0.93; t += 0.028 + 0.012 * (1 - t)) { const q = at(t); disc(g, q[0], q[1] + w(t) * 0.45 * up, w(t) * 0.34, cl(C, o, 1)); disc(g, q[0], q[1] + w(t) * 0.45 * up, w(t) * 0.16, cl(C, o, 2)); } } },
    vines(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const y0 = (i + 0.5) * v.H / o.n, p = R() * 6, a = v.H / o.n * 0.3, f = (x) => y0 + Math.sin(x * 0.05 + p) * a, l = []; for (let x = L; x <= E; x += 4) l.push([x, f(x)]); line(g, l, cl(C, o, 0), o.w); for (let x = L, k = 0; x < E; x += o.r * 0.9, k++) { const y = f(x), s = k % 2 ? 1 : -1, b = Math.atan(Math.cos(x * 0.05 + p) * a * 0.05) + s * 0.95; g.save(); g.translate(x, y); g.rotate(b); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(o.r * 0.3, -o.r * 0.42, o.r * 0.85, -o.r * 0.3, o.r * 1.1, 0); g.bezierCurveTo(o.r * 0.85, o.r * 0.3, o.r * 0.3, o.r * 0.42, 0, 0); g.fillStyle = cl(C, o, 1); g.fill(); line(g, [[1, 0], [o.r * 0.9, 0]], cl(C, o, 0), 0.6); g.restore(); if (o.c[2] && k % 3 === 0) [[0, 0], [2.6, 1.4], [0.6, 3]].forEach(([q, z]) => disc(g, x + q * o.r * 0.1, y - s * (o.r * 0.55 + z), o.r * 0.17, cl(C, o, 2))); } } },
    lace(g, v, C, o) { const s = o.r, c = cl(C, o, 0), f = (y, d) => { box(g, L, d > 0 ? y - 4 : y - s * 0.3, W + 60, s * 0.3 + 4, c); for (let x = L; x < E + s; x += s) { disc(g, x, y + d * s * 0.3, s * 0.56, c); for (let q = 0; q < 5; q++) { const a = q * Math.PI / 4; disc(g, x + Math.cos(a) * s * 0.36, y + d * (s * 0.3 + Math.sin(a) * s * 0.36), s * 0.075, cl(C, o, 1)); } star(g, x, y + d * s * 0.3, s * 0.2, cl(C, o, 1), 6, 0.5, 0); disc(g, x + s / 2, y + d * s * 0.05, s * 0.07, cl(C, o, 1)); } }; if (v.top) { f(o.in ? v.mid + 12 : 2, 1); f(o.in ? v.mid - 12 : HT - 2, -1); if (o.in) box(g, L, v.mid - 12, W + 60, 24, c); } else f(o.in ? 40 : 2, 1); },
    fireworks(g, v, C, o, R) { places(v, R, o.n, o.r, -4).forEach(([x, y, r], i) => { const n = 12 + Math.floor(R() * 8), a0 = R(); for (let q = 0; q < n; q++) { const a = a0 + q * TAU / n, c = cl(C, o, i + (o.duo ? q % 2 : 0)), l = r * (0.85 + R() * 0.3); line(g, [[x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2], [x + Math.cos(a) * l * 0.72, y + Math.sin(a) * l * 0.72]], c, r * 0.075, 'round'); disc(g, x + Math.cos(a) * l * 0.88, y + Math.sin(a) * l * 0.88, r * 0.1, c); disc(g, x + Math.cos(a + 0.12) * l, y + Math.sin(a + 0.12) * l, r * 0.035, c); } disc(g, x, y, r * 0.09, cl(C, o, i + 1)); }); },
    steps(g, v, C, o) { const d = o.r, w = d * 1.7, h = d * 0.62, band = d * 1.5, f = (q, H) => { for (let k = 0; k * band < H + 270 / w * h + band; k++) { const p = [[L, H + 9]]; let y = k * band - band * 0.6; for (let x = L; x < E; x += w) { p.push([x, y], [x + w, y]); y -= h; } p.push([E + w, H + 9]); poly(q, p, cl(C, o, k)); } }; twin(g, v, f); },
    ziggurat(g, v, C, o) { const s = o.r, n = 5; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s * 1.15, (y0) => { const y = y0 + (i % 2) * s * 0.575; for (let k = 0; k < 3; k++) { const m = n - k * 2; for (let j = -(m >> 1); j <= m >> 1; j++) { const h = (m - Math.abs(j) * 2) * s * 0.15, w = s * 0.15; if (h > 0) box(g, x + j * w * 1 - w / 2, y - h / 2 * 1.6, w + 0.1, h * 1.6, cl(C, o, k)); } } }); },
    warpdots(g, v, C, o) { const s = o.r, B = o.b || [[150, 0.3, 40], [50, 0.7, 46]]; for (let i = 0, x = L; x < E; i++, x += s * 0.87) rows(v, s, (y0) => { const y = y0 + (i % 2) * s / 2; let k = o.k || 0.16; B.forEach(([a, b, r]) => { k += Math.exp(-((x - a) ** 2 + (y - b * v.H) ** 2) / (r * r)); }); disc(g, x, y, Math.min(1, k) * s * 0.56, cl(C, o, k > 0.62 ? 1 : 0)); }); },
    crosses(g, v, C, o) { const s = o.r; for (let i = -40; i < 60; i++) for (let j = -40; j < 40; j++) { const x = L + (i * 2 + j) * s * 1, y = v.H / 2 + (j * 2 - i) * s * 1; if (x < L - s * 2 || x > E + s * 2 || y < -s * 2 || y > v.H + s * 2) continue; const c = cl(C, o, i + j * 2); if (o.skip && (i * 7 + j * 3) % 5 === 0) continue; box(g, x - s * 1.4, y - s * 0.44, s * 2.8, s * 0.88, c); box(g, x - s * 0.44, y - s * 1.4, s * 0.88, s * 2.8, c); } },
    tape(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const x = R() * W, y = R() * v.H, a = (R() - 0.5) * 2.2, h = o.r * (0.8 + R() * 0.4); g.save(); g.translate(x, y); g.rotate(a); const c = cl(C, o, i * 2), d = cl(C, o, i * 2 + 1); g.shadowColor = 'rgba(4,6,12,.5)'; g.shadowBlur = 6; box(g, -190, -h / 2, 380, h, c); g.shadowColor = 'transparent'; if (i % 3 === 0) for (let q = -190; q < 190; q += h) poly(g, [[q, h / 2], [q + h * 0.5, h / 2], [q + h, -h / 2], [q + h * 0.5, -h / 2]], d); else if (i % 3 === 1) { box(g, -190, -h * 0.34, 380, h * 0.1, d); box(g, -190, h * 0.24, 380, h * 0.1, d); for (let q = -190; q < 190; q += h) disc(g, q, 0, h * 0.13, d); } else for (let q = -190; q < 190; q += h * 0.8) { poly(g, [[q, -h * 0.25], [q + h * 0.4, 0], [q, h * 0.25]], d); } g.restore(); } },
    burst(g, v, C, o) { hubs(v).forEach(([x, y], q) => { if (v.top && q) return; const X = v.top ? 112 : x, n = o.n; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, w = o.wave ? 14 : 1, p = [[X, y]]; for (let k = 0; k <= w; k++) { const d = 230 * k / w, z = o.wave ? Math.sin(k * 0.9) * 0.09 : 0; p.push([X + Math.cos(a + z) * d, y + Math.sin(a + z) * d]); } for (let k = w; k >= 0; k--) { const d = 230 * k / w, z = o.wave ? Math.sin(k * 0.9) * 0.09 : 0; p.push([X + Math.cos(b + z) * d, y + Math.sin(b + z) * d]); } const c = o.c[i % o.c.length]; if (c !== 'none') poly(g, p, C[c]); } if (o.hub) { disc(g, X, y, v.top ? 24 : 17, C[o.hub]); ring(g, X, y, v.top ? 28 : 20.5, C[o.hub], 1.6); } }); },
    teeth(g, v, C, o) { const f = (y, d, k, s) => { const p = [[L, y - d * 200]]; for (let x = L; x <= E; x += s) p.push([x, y], [x + s / 2, y + d * s * (o.h || 1)]); p.push([E, y - d * 200]); poly(g, p, cl(C, o, k)); }; const n = o.c.length; for (let k = 0; k < n; k++) { const s = o.r; if (v.top) { f(k * 0 + (n - k - 1) * s * 0.8 - 2, 1, k, s); f(HT + 2 - (n - k - 1) * s * 0.8, -1, k, s); } else if (o.jaw) { f((n - k - 1) * s * 0.7 + 4, 1, k, s); f(HS - (n - k - 1) * s * 0.7, -1, k, s); } else f(HS + 3 - (n - k - 1) * s * 0.85, -1, k, s); } },
    flock(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const u = Math.pow(R(), 0.8), x = 200 - u * 215, y = v.H * (0.5 + 0.22 * Math.sin(u * 6)) + (R() - 0.5) * v.H * (0.3 + u * 0.7), s = o.r * (0.45 + R() * 0.8) * (1 - u * 0.35), a = R() * 0.5; g.beginPath(); g.moveTo(x - s, y - s * (0.5 + a)); g.quadraticCurveTo(x - s * 0.4, y - s * 0.55, x, y); g.quadraticCurveTo(x + s * 0.4, y - s * 0.55, x + s, y - s * (0.5 - a * 0.5)); g.quadraticCurveTo(x + s * 0.35, y - s * 0.28, x, y + s * 0.34); g.quadraticCurveTo(x - s * 0.35, y - s * 0.28, x - s, y - s * (0.5 + a)); g.closePath(); g.fillStyle = cl(C, o, i); g.fill(); } },
    loops(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const y = (i + 0.5) * v.H / o.n, p = []; for (let t = -4; t < 60; t += 0.18) p.push([L + t * o.r * 0.72 / 1 + Math.sin(t * 1.5) * o.r * 1.05, y - Math.cos(t * 1.5) * o.r * 0.8 + Math.sin(t * 0.2 + i) * 2]); line(g, p, cl(C, o, i), o.w, 'round'); } },
    scribble(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { let a = R() * TAU, x = R() * W, y = R() * v.H; const p = [[x, y]]; for (let k = 0; k < o.l; k++) { a += 0.5 + (R() - 0.35) * 1.5; const s = o.r * (0.5 + R()); x += Math.cos(a) * s + 1.2; y += Math.sin(a) * s; if (y < 0 || y > v.H) y = clamp01(y / v.H) * v.H; if (x > E) x = L; p.push([x, y]); if (x === L) { smooth(g, p.splice(0, p.length - 1), cl(C, o, i), o.w); } } smooth(g, p, cl(C, o, i), o.w); } },
    weave(g, v, C, o) { const s = o.r, w = s * 0.82; for (let pass = 0; pass < 2; pass++) for (let i = 0, x = L; x < E; i++, x += s) rows(v, s, (y, j) => { const over = (i + j * (o.tw ? 1 : 1)) % (o.tw || 2) < (o.tw ? o.tw / 2 : 1); if (!pass) { box(g, x, y + (s - w) / 2, s, w, mix(cl(C, o, 0), '#05070c', over ? 0 : 0.3)); } else if (!over) { box(g, x + (s - w) / 2, y - 0.2, w, s + 0.4, cl(C, o, 1)); box(g, x + (s - w) / 2, y - 0.2, w * 0.16, s + 0.4, mix(cl(C, o, 1), '#ffffff', 0.3)); } }); },
    zipper(g, v, C, o) { const f = (y, w) => { box(g, L, y - w, W + 60, w * 2, cl(C, o, 1)); for (let x = L, i = 0; x < 142; x += w * 0.42, i++) box(g, x, y - (i % 2 ? w * 0.62 : w * 0.1), w * 0.28, w * 0.72, cl(C, o, 0)); [-1, 1].forEach((k) => { const p = [], q = []; for (let x = 142; x <= E; x += 6) { p.push([x, y + k * (x - 142) * 0.34]); } q.push([E, y]); poly(g, [[142, y]].concat(p, [[E, y]]), cl(C, o, 2)); for (let x = 144; x < E; x += w * 0.6) box(g, x, y + k * (x - 142) * 0.34 - w * 0.3, w * 0.34, w * 0.6, cl(C, o, 0)); }); poly(g, [[132, y - w * 0.9], [150, y - w * 0.55], [150, y + w * 0.55], [132, y + w * 0.9]], cl(C, o, 0)); line(g, [[134, y], [112, y + w * 0.4]], cl(C, o, 0), w * 0.55, 'round'); disc(g, 113, y + w * 0.38, w * 0.2, cl(C, o, 1)); }; f(v.top ? v.mid : 36, v.top ? 9 : 7); },
    ladder(g, v, C, o) { const f = (y, w) => { line(g, [[L, y - w], [E, y - w]], cl(C, o, 0), o.w); line(g, [[L, y + w], [E, y + w]], cl(C, o, 0), o.w); for (let x = L; x < E; x += o.r) box(g, x, y - w * 1.35, o.r * 0.42, w * 2.7, cl(C, o, 1)); line(g, [[L, y - w], [E, y - w]], cl(C, o, 0), o.w); line(g, [[L, y + w], [E, y + w]], cl(C, o, 0), o.w); }; if (v.top) { f(v.mid - 28, 11); f(v.mid + 28, 11); } else f(40, 11); },
    portals(g, v, C, o, R) { places(v, R, o.n, o.r, 1).forEach(([x, y, r], i) => { for (let k = 6; k > 0; k--) { const n = 26, p = []; for (let q = 0; q < n; q++) { const a = q / n * TAU, d = r * k / 6 * (1 + 0.1 * Math.sin(a * 5 + k * 1.3 + i)); p.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86]); } poly(g, p, cl(C, o, k + i)); } disc(g, x, y, r * 0.1, cl(C, o, i)); }); },
    skyrows(g, v, C, o, R) { rows(v, o.r * 1.25, (y, j) => { for (let x = L - R() * 20; x < E;) { const w = o.r * (0.7 + R() * 0.6), h = o.r, c = cl(C, o, Math.floor(R() * o.c.length)); poly(g, [[x, y + h], [x, y + h * 0.42], [x + w / 2, y], [x + w, y + h * 0.42], [x + w, y + h]], c); box(g, x + w * 0.36, y + h * 0.62, w * 0.28, h * 0.38, cl(C, o, Math.floor(R() * 9) + 1)); box(g, x + w * 0.16, y + h * 0.46, w * 0.16, h * 0.16, o.win ? C[o.win] : C.white); box(g, x + w * 0.68, y + h * 0.46, w * 0.16, h * 0.16, o.win ? C[o.win] : C.white); x += w + 0.8; } }); },
    /** drawn things: scattered, in rows, in a line, or one big one. m: which, r: size, t: how far they may be turned */
    put(g, v, C, o, R) { if (o.two) { (v.top ? [[66, 13, 0], [66, HT - 13, 1], [152, 13, 1], [152, HT - 13, 0]] : [[15, 15, 0], [183, 17, 1]]).forEach(([x, y, i]) => thing(g, C, o.m[i], x, y, o.r * (v.top ? 0.85 : 1), v.top ? Math.PI / 2 : 0, o.c, true)); return; } const l = [].concat(o.m), p = o.c || null, t = o.t == null ? 0.35 : o.t, base = v.top ? Math.PI / 2 : 0, f = (i, x, y, r, a) => { const c = p ? p.slice() : null, alt = o.v && o.v[i % o.v.length]; thing(g, C, l[i % l.length], x, y, r, base + a, c, o.fx, alt, v.calm); };
      if (o.one) hubs(v).forEach(([x, y, r], i) => f(i, x, y, r * (o.r || 1), o.a || 0)); else if (o.row) { rows(v, o.r * (o.gy || 2.3), (y, j) => { for (let x = L + (j % 2) * o.r * 1.15, i = 0; x < E + o.r; x += o.r * (o.gx || 2.3), i++) f(i + j, x, y, o.r, (R() - 0.5) * t * 2 + (o.a || 0)); }); } else if (o.line) { (v.top ? [v.mid - 30, v.mid + 30] : [o.y || 38]).forEach((y) => { for (let x = L + o.r, i = 0; x < E + o.r; x += o.r * (o.gx || 2.4), i++) f(i, x, y, o.r, (R() - 0.5) * t * 2 + (o.a || 0)); }); } else places(v, R, o.n, o.r, o.gap == null ? 0.5 : o.gap).forEach(([x, y, r], i) => f(i, x, y, r, (R() - 0.5) * t * 2 + (o.a || 0))); },
  });
  /* The drawn things, in a square from -10 to 10. One part after the other: F fill, S line (with its width), C disc, E ellipse; colours: a main, b second,
     d detail, w white, k black. The three real colours stand in front (for the decals with colours of their own). */
  const THINGS = {
    duck: 'facc15 f97316 111827|Ea -1 3 8 5.4|Fa M-8 1L-11 -4L-4 0Z|Ca 4.5 -4 4.4|Fb M8 -5L12 -3.4L8 -2Z|Cd 5.6 -5.2 .8|Sb.8 M-4 3Q-1 7 3 3',
    fish: '38bdf8 fbbf24 111827|Fa M10 0C6 -6 -2 -6 -6 0C-2 6 6 6 10 0Z|Fb M-5 0L-11 -5L-9 0L-11 5Z|Fb M1 -4L-3 -8L5 -4.4Z|Cw 6 -1 1.4|Cd 6.3 -1 .7|Sb.7 M2 -3Q0 0 2 3',
    cactus: '22c55e f472b6 14532d|Sa5 M0 9L0 -6|Sa3 M0 3L-6 3L-6 -2M0 0L6 0L6 -5|Cb 0 -9 1.8|Cb -6 -4 1.2|Sd.6 M0 7L0 -6M-6 2L-6 -1M6 -1L6 -4',
    pineapple: 'eab308 16a34a a16207|Ea 0 3 5 7|Fb M0 -3L-5 -10L-2 -7L0 -11L2 -7L5 -10Z|Sd.6 M-4 -1L4 6M-5 3L2 9M4 -1L-4 6M5 3L-2 9',
    strawberry: 'ef4444 22c55e fef08a|Fa M0 10C-8 4 -8 -5 0 -4C8 -5 8 4 0 10Z|Fb M0 -8L2 -5L6 -6L3 -2L0 -3L-3 -2L-6 -6L-2 -5Z|Cd -3 1 .7|Cd 3 1 .7|Cd 0 4 .7|Cd 0 0 .7|Cd -2 5 .5|Cd 3 4 .5',
    cherry: 'dc2626 16a34a 7f1d1d|Sb1 M-4 4Q-2 -5 3 -9Q4 -3 5 5|Ca -4.5 5 4.4|Ca 5 6 4|Fb M3 -9Q8 -11 10 -7Q6 -5 3 -9Z|Cw -3 3.4 .9|Cw 6.3 4.6 .8',
    banana: 'fde047 713f12 ca8a04|Fa M-8 -6C-6 5 4 9 10 4C10 7 4 11 -3 8C-10 5 -11 -2 -8 -6Z|Fb M-9 -9L-7 -9L-7 -5L-9 -5Z|Sd.7 M-7 -2C-5 5 2 9 8 6',
    apple: 'ef4444 22c55e 78350f|Fa M0 -4C-4 -8 -10 -4 -8 3C-6 10 -2 10 0 8.6C2 10 6 10 8 3C10 -4 4 -8 0 -4Z|Sd1.2 M0 -4Q0 -8 2 -10|Fb M2 -7Q6 -11 9 -8Q6 -5 2 -7Z|Ew -4.5 -1 1 2 .4',
    avocado: '4d7c0f bef264 78350f|Fa M0 -10C4 -10 4 -4 6 0C9 6 5 10 0 10C-5 10 -9 6 -6 0C-4 -4 -4 -10 0 -10Z|Fb M0 -8C2.5 -8 2.6 -3 4.4 .6C6.6 5.4 4 8.4 0 8.4C-4 8.4 -6.6 5.4 -4.4 .6C-2.6 -3 -2.5 -8 0 -8Z|Cd 0 3.6 3|Cw 1 2.6 .7',
    egg: 'ffffff facc15 f59e0b|Fa M-1 -8C5 -10 7 -4 9 0C11 6 4 8 0 7C-6 10 -11 5 -9 0C-10 -6 -5 -6 -1 -8Z|Cb 0 0 3.8|Cw 1.2 -1.2 .9',
    burger: 'd97706 22c55e 7c2d12|Fa M-9 -1C-9 -9 9 -9 9 -1Z|Fb M-10 0Q-7 3 -5 0Q-2 3 0 0Q3 3 5 0Q8 3 10 0L10 2L-10 2Z|Fd M-9 2L9 2L9 5L-9 5Z|Fa M-9 6L9 6Q9 9 6 9L-6 9Q-9 9 -9 6Z|Cw -4 -5 .6|Cw 0 -6 .6|Cw 4 -5 .6',
    fries: 'facc15 dc2626 ffffff|Fa M-6 -8L-4 -9L-3 2L-6 2ZM-3 -10L-1 -10L-1 2L-3 2ZM0 -8L2 -9L2 2L0 2ZM3 -10L5 -9L4 2L2 2ZM6 -7L8 -6L6 2L4 2Z|Fb M-7 0Q0 4 7 0L5 10L-5 10Z|Cd 0 6 1.7',
    hotdog: 'dc2626 fbbf24 facc15|Eb 0 1 10 5|Sa5 M-8 -1L8 -1|Sd1.2 M-8 -1Q-6 -4 -4 -1Q-2 2 0 -1Q2 -4 4 -1Q6 2 8 -1',
    taco: 'fbbf24 22c55e dc2626|Fb M-9 1Q-8 -8 -5 -5Q-3 -10 0 -7Q3 -10 5 -5Q9 -7 9 1Z|Cd -4 -5 1.6|Cd 3 -6 1.6|Fa M-10 6C-10 -7 10 -7 10 6Z|Cd -3 1 .6|Cd 2 3 .6',
    sushi: 'f8fafc fb7185 111827|Fa M-9 2Q-9 -2 -5 -2L5 -2Q9 -2 9 2Q9 7 5 7L-5 7Q-9 7 -9 2Z|Fb M-10 -1Q-8 -7 0 -7Q8 -7 10 -1Q0 2 -10 -1Z|Fd M-2 -7L2 -7L2 7L-2 7Z|Sw.7 M-7 -4L-5 -1M6 -5L8 -2',
    maki: '111827 f8fafc fb7185|Ca 0 0 9|Cb 0 0 7|Cd -1 -1 2.6|Cd 2 1.6 1.8',
    icecream: 'f9a8d4 d97706 7c2d12|Fb M-5 1L5 1L0 11Z|Ca 0 -3 6|Ca -4 0 2|Ca 4 0 2|Sd.6 M-3 2L2 7M3 2L-2 7|Cw 2 -6 1.2|Cd -2 -4 .7|Cd 1 -2 .7',
    popsicle: 'fb7185 fde68a ffffff|Fb M-1.4 5L1.4 5L1.4 11L-1.4 11Z|Fa M-5 6L-5 -5Q-5 -10 0 -10Q5 -10 5 -5L5 6Z|Sd1 M-2 -5L-2 3M2 -5L2 3',
    cupcake: 'f9a8d4 0ea5e9 dc2626|Fb M-7 1L7 1L5 10L-5 10Z|Fa M-9 1Q-9 -4 -5 -4Q-5 -8 0 -8Q5 -8 5 -4Q9 -4 9 1Z|Cd 0 -8.6 2|Sw.7 M-3 2L-2 9M0 2L0 9M3 2L2 9',
    lollipop: 'f43f5e ffffff 94a3b8|Sd1.4 M0 2L0 11|Ca 0 -3 6.6|Sb1.4 M0 -3C2 -4 2 -7 -1 -7C-5 -7 -5 0 0 1C5 1 6 -4 4 -7',
    sweet: 'f43f5e fde047 ffffff|Fb M-5 0L-11 -5L-10 0L-11 5ZM5 0L11 -5L10 0L11 5Z|Ea 0 0 6 4.8|Sd1.1 M-3 -4Q-1 0 -3 4M1 -4.6Q3 0 1 4.6',
    popcorn: 'fef9c3 ef4444 ffffff|Ca -4 -5 3|Ca 0 -7 3.2|Ca 4 -5 3|Ca -1 -3 3|Ca 3 -2 2.6|Fb M-7 -2L7 -2L5 10L-5 10Z|Fd M-4 -2L-2 -2L-1.6 10L-3 10ZM2 -2L4 -2L3 10L1.6 10Z',
    mushroom: 'ef4444 fef3c7 ffffff|Fb M-3 0L3 0Q3 6 4 9L-4 9Q-3 6 -3 0Z|Fa M-10 1C-10 -11 10 -11 10 1Q0 4 -10 1Z|Cd -4 -4 2|Cd 3 -5 1.6|Cd 6 -1 1.2|Cd -1 -1 1.1',
    pumpkin: 'f97316 15803d 1c1917|Ea -5 1 5 7|Ea 5 1 5 7|Ea 0 1 5 7.6|Sb2 M0 -6Q0 -9 3 -10|Fd M-5 -2L-2 0L-6 1ZM5 -2L2 0L6 1Z|Fd M-6 3L-3 4L-1 3L1 4L3 3L6 3Q3 8 0 7Q-3 8 -6 3Z',
    carrot: 'f97316 22c55e c2410c|Fb M0 -5L-5 -11L0 -8L4 -11L1 -5Z|Fa M-4 -5Q0 -8 4 -5Q3 4 0 11Q-3 4 -4 -5Z|Sd.8 M-3 -2L0 -2M3 1L0 1M-2 4L0 4',
    chili: 'dc2626 16a34a ffffff|Fa M-4 -6C6 -8 9 2 9 10C4 2 -4 2 -4 -6Z|Fb M-6 -6Q-3 -9 0 -7L-3 -4Z|Sb1.3 M-4 -7Q-6 -9 -8 -9|Sd.8 M3 -4Q6 -1 7 3',
    corn: 'facc15 65a30d ca8a04|Ea 0 -2 4.4 8.6|Sd.6 M-4 -5L4 -5M-4.4 -2L4.4 -2M-4 1L4 1M-1.6 -10L-1.6 4M1.6 -10L1.6 4|Fb M0 11C-9 8 -8 0 -6 -3Q-5 5 0 11ZM0 11C9 8 8 0 6 -3Q5 5 0 11Z',
    cookie: 'c98545 5b2e12 a16207|Ca 0 0 9|Cb -3 -3 1.7|Cb 3 -4 1.3|Cb 4 2 1.8|Cb -2 4 1.5|Cb -5 1 1|Cb 0 0 1.1',
    pretzel: 'b45309 ffffff 78350f|Sa2.6 M-3 8C6 4 9 -8 3 -7C-1 -6 -2 0 4 8M3 8C-6 4 -9 -8 -3 -7C1 -6 2 0 -4 8|Cb -6 -2 .6|Cb 6 -2 .6|Cb 0 3 .6|Cb 3 -5 .6|Cb -3 -5 .6',
    coffee: 'ffffff 78350f 94a3b8|Sa1.8 M6 -1Q11 -1 10 3Q9 6 5 5|Fa M-8 -3L7 -3Q7 8 0 8Q-8 8 -8 -3Z|Eb -.5 -3 7 1.8|Sd1 M-4 -6Q-6 -8 -4 -10M0 -6Q-2 -8 0 -10M4 -6Q2 -8 4 -10',
    soda: 'ef4444 ffffff 94a3b8|Fa M-5 -7L5 -7L6 -5L6 7L5 10L-5 10L-6 7L-6 -5Z|Fd M-5 -7L5 -7L4 -9L-4 -9Z|Fb M-6 4Q0 -5 6 -2L6 2Q0 0 -6 7Z',
    bee: 'facc15 1c1917 e0f2fe|Ed -2 -6 3 5 -.4|Ed 3 -6 3 5 .4|Ea 0 1 8 5|Fb M-3 -4L-.5 -4L-.5 6L-3 6ZM2 -4L4.5 -3.4L4.5 5.4L2 6Z|Cb 7 -1 1|Fb M-8 0L-11 1L-8 2Z',
    ladybug: 'dc2626 111827 ffffff|Cb 0 -6 4|Ca 0 1 8|Sb1 M0 -7L0 9|Cb -4 -1 1.6|Cb 4 -1 1.6|Cb -3 4 1.6|Cb 3 4 1.6|Cd -1.8 -7.4 .8|Cd 1.8 -7.4 .8',
    spider: '1c1917 dc2626 ffffff|Sa1 M-3 -1L-8 -6L-10 -2M-3 1L-9 0L-11 5M-3 2L-7 6L-8 10M3 -1L8 -6L10 -2M3 1L9 0L11 5M3 2L7 6L8 10|Ea 0 3 4.6 5|Ca 0 -4 3|Fb M0 1L2 3.4L0 6L-2 3.4Z|Cd -1.2 -5 .7|Cd 1.2 -5 .7',
    snail: 'f59e0b 84cc16 78350f|Fb M-9 9Q-9 5 0 5L6 4Q5 -2 7 -4Q11 -3 9 3Q9 9 5 9Z|Ca -1 0 7|Sd1.4 M-1 0C1 -1 0 -4 -2 -3C-6 -1 -3 5 1 4C6 2 4 -6 -2 -6|Sb1 M7 -4L6 -8M8 -4L10 -8',
    frog: '22c55e bbf7d0 111827|Ca -5 -5 3.6|Ca 5 -5 3.6|Ea 0 2 9.4 7|Eb 0 5 6 3.4|Cw -5 -5.6 2.2|Cw 5 -5.6 2.2|Cd -5 -5.6 1.1|Cd 5 -5.6 1.1|Sd1 M-6 1Q0 6 6 1',
    turtle: '15803d a3e635 14532d|Eb 9 0 2.8 2.2|Eb -5 -7 2 3 .6|Eb 5 -7 2 3 -.6|Eb -5 7 2 3 -.6|Eb 5 7 2 3 .6|Ea 0 0 8 7|Sd1 M-3 -4L3 -4L5 0L3 4L-3 4L-5 0ZM-5 0L-8 0M5 0L8 0M-3 -4L-4 -6M3 -4L4 -6M-3 4L-4 6M3 4L4 6',
    penguin: '1e293b ffffff f97316|Ea 0 0 6.6 9.6|Eb 0 2 4.4 6.6|Ca 0 -5 4.6|Cb -1.8 -5.4 1.4|Cb 1.8 -5.4 1.4|Ck -1.6 -5.4 .6|Ck 1.6 -5.4 .6|Fd M-1.4 -3.8L1.4 -3.8L0 -2Z|Fd M-4 9L0 9L-2 11ZM4 9L0 9L2 11Z',
    cat: '475569 fda4af facc15|Fa M-8 -2L-8 -10L-3 -6L3 -6L8 -10L8 -2Z|Ea 0 0 8.6 7.4|Ed -3.4 -1 1.8 2|Ed 3.4 -1 1.8 2|Ek -3.4 -1 .5 1.7|Ek 3.4 -1 .5 1.7|Fb M-1.2 2L1.2 2L0 3.4Z|Sw.5 M-3 3L-10 2M-3 4L-10 6M3 3L10 2M3 4L10 6',
    dog: 'b45309 fde8c8 1c1917|Fa M-7 -7Q-12 -2 -9 5L-6 2ZM7 -7Q12 -2 9 5L6 2Z|Ea 0 0 7.4 8.4|Eb 0 4 4.6 4|Cd 0 2 1.7|Cd -3 -2.6 1.1|Cd 3 -2.6 1.1|Sd.8 M0 3L0 5Q-2 7 -3 5M0 5Q2 7 3 5',
    panda: 'ffffff 1c1917 1c1917|Cb -6.4 -6.6 3.2|Cb 6.4 -6.6 3.2|Ea 0 0 9 8.2|Eb -3.6 -.6 2.3 2.9 .5|Eb 3.6 -.6 2.3 2.9 -.5|Cw -3.2 -1 .8|Cw 3.2 -1 .8|Eb 0 3 1.6 1.1|Sb.7 M-2 5Q0 6.6 2 5',
    fox: 'f97316 ffffff 1c1917|Fa M-9 -10L-3 -6L3 -6L9 -10L9 0L0 10L-9 0Z|Fb M-9 0L-3 1L0 10ZM9 0L3 1L0 10Z|Cd 0 8.4 1.5|Cd -3.6 -1.4 1.1|Cd 3.6 -1.4 1.1|Fd M-8 -8L-5 -6L-8 -4ZM8 -8L5 -6L8 -4Z',
    bear: '92400e fde8c8 1c1917|Ca -6.4 -6.4 3|Ca 6.4 -6.4 3|Cb -6.4 -6.4 1.4|Cb 6.4 -6.4 1.4|Ca 0 0 8.6|Eb 0 3.4 4 3.2|Ed 0 2 1.6 1.1|Cd -3.2 -1.6 1|Cd 3.2 -1.6 1',
    owl: '7c3aed fde68a f97316|Fa M-8 -9L-3 -7L3 -7L8 -9Q9 0 7 6Q4 11 0 11Q-4 11 -7 6Q-9 0 -8 -9Z|Cb -3.4 -2.6 3.1|Cb 3.4 -2.6 3.1|Ck -3.4 -2.6 1.4|Ck 3.4 -2.6 1.4|Fd M-1.3 -1L1.3 -1L0 2Z|Sb.7 M-4 5L-2 7L0 5L2 7L4 5M-3 8L-1 10L1 8L3 10',
    parrot: 'dc2626 2563eb facc15|Ea 0 -2 5 7|Fb M4 -3Q9 2 4 11Q3 4 1 1Z|Fd M-2 5L2 5L0 13Z|Ca -1 -7 3.8|Fk M-4 -8Q-8 -6 -5 -3Q-3 -5 -3 -7Z|Cw -1.6 -8 1.2|Ck -1.8 -8 .6',
    crab: 'ef4444 fecaca 1c1917|Sa1.4 M-6 3L-10 6M-5 5L-8 10M6 3L10 6M5 5L8 10M-6 0L-9 -4M6 0L9 -4|Ea 0 2 7.4 5|Fa M-9 -4Q-13 -9 -8 -10L-8 -7L-5 -9Q-5 -4 -9 -4ZM9 -4Q13 -9 8 -10L8 -7L5 -9Q5 -4 9 -4Z|Cd -2.4 0 1|Cd 2.4 0 1|Sb.8 M-3 4Q0 6 3 4',
    octopus: 'a855f7 f5d0fe 1c1917|Sa2 M-5 3Q-11 5 -9 10M-3 4Q-6 9 -4 11M3 4Q6 9 4 11M5 3Q11 5 9 10M0 4L0 11|Fa M-7 3C-10 -11 10 -11 7 3Q0 7 -7 3Z|Cw -2.6 -2 1.8|Cw 2.6 -2 1.8|Cd -2.4 -2 .9|Cd 2.4 -2 .9|Cb -5 0 .8|Cb 5 0 .8|Cb 0 -7 .9',
    starfish: 'fb923c fed7aa 9a3412|Fa M0 -10Q2 -3 3 -3Q9 -4 10 -3Q5 1 4.6 2Q7 8 6 9Q1 5 0 5Q-1 5 -6 9Q-7 8 -4.6 2Q-5 1 -10 -3Q-9 -4 -3 -3Q-2 -3 0 -10Z|Cb 0 -6 .8|Cb 0 -3 .8|Cb 5 -2 .8|Cb -5 -2 .8|Cb 4 6 .8|Cb -4 6 .8|Cb 0 0 1.2',
    shell: 'fda4af ffe4e6 be185d|Fa M0 9C-12 3 -10 -9 0 -9C10 -9 12 3 0 9Z|Fa M-4 7L4 7L3 10L-3 10Z|Sd.8 M0 8L0 -8M0 8L-5 -7M0 8L5 -7M0 8L-8 -2M0 8L8 -2',
    whale: '2563eb bfdbfe 111827|Fa M-10 -5Q-7 -6 -6 -2C-2 -9 10 -7 10 2C10 8 -4 9 -7 1Q-11 0 -10 -5Z|Fb M10 3C8 8 -2 8 -5 3Q2 6 10 3Z|Cd 6 0 .8|Sb1.1 M3 -7Q3 -10 0 -10M3 -7Q3 -10 6 -10',
    dino: '65a30d facc15 1c1917|Fa M10 -6Q10 -10 5 -10Q1 -10 1 -5Q1 0 -4 1Q-8 2 -11 -2Q-10 7 -4 7L-4 10L-1 10L-1 7L2 7L2 10L5 10Q4 4 5 -3L10 -3Z|Fb M0 -8L-3 -7L0 -5ZM-1 -4L-4 -3L-1 -1ZM-4 0L-7 -1L-6 2Z|Cd 6 -7.4 .8',
    ufo: '94a3b8 67e8f9 facc15|Fb M-5 -1C-5 -9 5 -9 5 -1Z|Ea 0 1 10 3.6|Cd -6 1 1|Cd -2 2.4 1|Cd 2 2.4 1|Cd 6 1 1|Fb M-4 5L4 5L7 11L-7 11Z',
    alien: '4ade80 111827 bbf7d0|Fa M0 11C-10 4 -10 -10 0 -10C10 -10 10 4 0 11Z|Eb -3.6 -1 2 3.4 -.5|Eb 3.6 -1 2 3.4 .5|Cw -3 -2.4 .7|Cw 4 -2.4 .7|Sb.7 M-1.6 6.4L1.6 6.4',
    astronaut: 'f1f5f9 0ea5e9 f97316|Fa M-6 4Q0 1 6 4L8 11L-8 11Z|Ca 0 -3 7.4|Eb 0 -3 5.4 4.4|Ew 2 -4.6 1.5 .8 -.5|Fd M-3 7L3 7L3 9L-3 9Z|Fd M7 -4L9 -4L9 0L7 0ZM-7 -4L-9 -4L-9 0L-7 0Z',
    robot: '94a3b8 22d3ee ef4444|Sa1 M0 -7L0 -10|Cd 0 -10 1.3|Fa M-8 -7L8 -7L8 5L-8 5Z|Fk M-6 -4L6 -4L6 1L-6 1Z|Cb -3 -1.5 1.7|Cb 3 -1.5 1.7|Fd M-4 2.6L4 2.6L4 3.8L-4 3.8Z|Fa M-5 6L5 6L6 11L-6 11Z|Fa M-10 -3L-8.6 -3L-8.6 1L-10 1ZM10 -3L8.6 -3L8.6 1L10 1Z',
    moon: 'fde68a f59e0b 1e1b4b|Fa M3 -10A10 10 0 1 0 9 6A8.4 8.4 0 0 1 3 -10Z|Cb -4 0 1.5|Cb -2 5 1|Cb -3 -4 .8',
    sun: 'facc15 f97316 7c2d12|Fb M0 -11L2 -7L6 -9L6 -5L10 -5L8 -1L11 1L7 3L9 7L5 6L4 10L0 8L-4 10L-5 6L-9 7L-7 3L-11 1L-8 -1L-10 -5L-6 -5L-6 -9L-2 -7Z|Ca 0 0 6|Cd -2 -1 .8|Cd 2 -1 .8|Sd.8 M-2.6 1.6Q0 4 2.6 1.6',
    umbrella: 'ef4444 ffffff 1c1917|Sd1.2 M0 -9L0 8Q0 11 3 10Q4 9 4 8|Fa M-10 0C-10 -11 10 -11 10 0Q7 -2 5 0Q2.5 -2 0 0Q-2.5 -2 -5 0Q-7 -2 -10 0Z|Fb M-5 0Q-3 -9 0 -8.4Q3 -9 5 0Q2.5 -2 0 0Q-2.5 -2 -5 0Z',
    balloon: 'ef4444 facc15 78350f|Fa M0 5C-10 -1 -8 -11 0 -11C8 -11 10 -1 0 5Z|Fb M0 5C-4 -1 -3 -11 0 -11C3 -11 4 -1 0 5Z|Sd.6 M-3 3L-2 7M3 3L2 7|Fd M-2.4 7L2.4 7L2 10.6L-2 10.6Z',
    kite: 'a855f7 facc15 ef4444|Fa M0 -10L7 -2L0 6L-7 -2Z|Fb M0 -10L7 -2L0 -2ZM0 6L-7 -2L0 -2Z|Sd.9 M0 6Q4 8 1 9Q-3 10 1 12|Fd M-1 8L3 7L2 10Z',
    sailboat: 'ffffff ef4444 78350f|Fa M0 -10L0 4L-8 4Z|Fb M1.4 -7L8 4L1.4 4Z|Fd M-9 5L9 5L6 10L-6 10Z',
    racecar: 'ef4444 ffffff 111827|Fa M-10 -1L-7 -1L-7 -4L-4 -4L-2 -2L3 -2L10 2L10 4L-10 4Z|Cd -6 4 3|Cd 5.4 4 3|Cb -6 4 1.2|Cb 5.4 4 1.2|Fd M-3 -2L0 -5L2 -2Z|Cb -.6 1 1.5',
    bus: 'facc15 bae6fd 1c1917|Fa M-10 -6L8 -6Q10 -6 10 -2L10 5L-10 5Z|Fb M-8 -4L-5 -4L-5 0L-8 0ZM-3.6 -4L-.6 -4L-.6 0L-3.6 0ZM.8 -4L3.8 -4L3.8 0L.8 0ZM5.4 -4L8.4 -4L9 0L5.4 0Z|Cd -5.4 5 2.3|Cd 5.4 5 2.3|Cw -5.4 5 .9|Cw 5.4 5 .9',
    cone: 'f97316 ffffff c2410c|Fa M-2 -10L2 -10L6 7L-6 7Z|Fb M-3 -5L3 -5L4 -1L-4 -1ZM-5 3L5 3L5.4 5L-5.4 5Z|Fd M-9 7L9 7L9 10L-9 10Z',
    wrench: 'cbd5e1 64748b ef4444|Sa3.4 M-5 6L5 -4|Fa M3 -11Q-1 -6 3 -2Q8 2 11 -3L7 -4L6 -7Z|Ca -6 7 3.6|Cb -6 7 1.6|Sd1.2 M-2 3L2 -1',
    wheel: '1c1917 cbd5e1 ef4444|Ca 0 0 10|Cb 0 0 6.4|Fk M0 -6L1.6 -2L-1.6 -2ZM5.7 -1.8L2.4 .8L1.4 -2.2ZM3.5 4.8L0 2.6L2.6 .8ZM-3.5 4.8L-2.6 .8L0 2.6ZM-5.7 -1.8L-1.4 -2.2L-2.4 .8Z|Cd 0 0 1.4|Sb.6 M-8.4 -1A8.4 8.4 0 0 1 -1 -8.4',
    helmet: 'dc2626 ffffff 111827|Fa M-9 6C-12 -10 8 -12 10 0L10 3L2 4L2 8L-5 9Z|Fd M10 -2Q4 -5 0 -1L1 3L10 2.6Z|Fb M-9 -1Q-3 -9 6 -7L4 -9Q-6 -11 -9 -1Z|Sb1 M4 -1L8 -1.4',
    trophy: 'facc15 78350f fef08a|Sa1.6 M-5 -7Q-10 -7 -9 -3Q-8 0 -4 0M5 -7Q10 -7 9 -3Q8 0 4 0|Fa M-6 -10L6 -10Q6 2 0 4Q-6 2 -6 -10Z|Fa M-1.4 3L1.4 3L2 7L-2 7Z|Fb M-5 7L5 7L6 10.6L-6 10.6Z|Ed -3 -6 .9 3',
    medal: 'facc15 2563eb a16207|Fb M-7 -11L-2 -11L2 0L-2 1ZM7 -11L2 -11L-2 0L2 1Z|Ca 0 4 6.4|Sd1 M0 -.4L1.3 2.6L4.4 2.8L2 4.8L2.8 8L0 6.2L-2.8 8L-2 4.8L-4.4 2.8L-1.3 2.6Z',
    whistle: 'ef4444 111827 cbd5e1|Ca -3 2 6.4|Fa M-3 -4.4L10 -4.4L10 .6L2 2Z|Cb -3 2 2.6|Sd1.2 M-6 -5Q-8 -10 -3 -10|Fb M4 -4.4L6 -4.4L6 -2L4 -2Z',
    stopwatch: 'f8fafc ef4444 1c1917|Fd M-2 -11L2 -11L2 -8L-2 -8Z|Cd 0 1 9|Ca 0 1 7.4|Sb1.3 M0 1L3.4 -3|Sd.9 M0 -5L0 -4M0 6L0 7M-6 1L-5 1M6 1L5 1|Cb 0 1 1.1',
    football: 'f8fafc 1c1917 94a3b8|Ca 0 0 9.4|Fb M0 -3.6L3.4 -1L2 3L-2 3L-3.4 -1Z|Fb M0 -9.4L-3 -8.4L0 -6.6L3 -8.4ZM8.8 -3L9 1.4L6.6 -.6L7 -4.6ZM5.8 7.4L2.4 9L3.4 6L6.8 5.4ZM-5.8 7.4L-2.4 9L-3.4 6L-6.8 5.4ZM-8.8 -3L-9 1.4L-6.6 -.6L-7 -4.6Z|Sb.7 M0 -3.6L0 -6.6M3.4 -1L6.6 -.6M2 3L3.4 6M-2 3L-3.4 6M-3.4 -1L-6.6 -.6',
    basketball: 'ea7a26 1c1917 c2410c|Ca 0 0 9.4|Sb1 M-9.4 0L9.4 0M0 -9.4L0 9.4M-6.6 -6.6Q-1.4 0 -6.6 6.6M6.6 -6.6Q1.4 0 6.6 6.6',
    tennis: 'd9f99d ffffff 65a30d|Ca 0 0 9|Sb1.4 M-7 -5.6Q-1 0 -7 5.6M7 -5.6Q1 0 7 5.6',
    baseball: 'f8fafc dc2626 cbd5e1|Ca 0 0 9|Sb.9 M-6.4 -6.4Q-2 0 -6.4 6.4M6.4 -6.4Q2 0 6.4 6.4M-5.6 -3L-3 -3.6M-5 0L-2.6 0M-5.6 3L-3 3.6M5.6 -3L3 -3.6M5 0L2.6 0M5.6 3L3 3.6',
    pin: 'f8fafc dc2626 94a3b8|Fa M0 -11C4 -11 3 -5 2 -2C6 2 5 8 3 11L-3 11C-5 8 -6 2 -2 -2C-3 -5 -4 -11 0 -11Z|Sb1.2 M-2.2 -4L2.2 -4M-2 -2.2L2 -2.2',
    pad: '334155 22d3ee f43f5e|Fa M-6 -5L6 -5Q10 -4 11 4Q11 8 8 7L4 3L-4 3L-8 7Q-11 8 -11 4Q-10 -4 -6 -5Z|Fb M-7 -2.6L-5.4 -2.6L-5.4 -4L-4 -4L-4 -2.6L-2.4 -2.6L-2.4 -1.2L-4 -1.2L-4 .2L-5.4 .2L-5.4 -1.2L-7 -1.2Z|Cd 4 -3.4 1|Cd 6.4 -2 1|Cd 4 -.4 1',
    joystick: 'ef4444 1c1917 facc15|Fb M-9 3L9 3L10 10L-10 10Z|Sb2 M-2 4L-4 -5|Ca -4.4 -7 3.6|Cd 4 6 1.4|Cd 7 6.6 1.2|Cw -3.4 -8 .8',
    cassette: '1e293b f472b6 f8fafc|Fa M-10 -7L10 -7L10 7L-10 7Z|Fb M-8 -5L8 -5L8 3L-8 3Z|Cd -4 -.6 2.4|Cd 4 -.6 2.4|Ca -4 -.6 1|Ca 4 -.6 1|Fa M-1.6 -2L1.6 -2L1.6 1L-1.6 1Z|Fd M-6 7L-5 4.4L5 4.4L6 7Z',
    boombox: '334155 f59e0b cbd5e1|Sa1.4 M-6 -6L-6 -9L6 -9L6 -6|Fa M-11 -6L11 -6L11 8L-11 8Z|Cd -6 2 4|Cd 6 2 4|Cb -6 2 2|Cb 6 2 2|Fb M-1.8 -1L1.8 -1L1.8 5L-1.8 5Z|Fd M-9 -5L9 -5L9 -3.4L-9 -3.4Z',
    headphones: 'ec4899 1c1917 fbcfe8|Sb2 M-8 3C-9 -12 9 -12 8 3|Fa M-10.6 1L-6 0L-5 8L-9.6 9ZM10.6 1L6 0L5 8L9.6 9Z|Fd M-6 1L-4.4 1L-3.6 7.4L-5 7.6ZM6 1L4.4 1L3.6 7.4L5 7.6Z',
    guitar: 'dc2626 78350f f8fafc|Sb2 M1 0L9 -9|Fb M8 -11L11 -8L9 -7L7 -9Z|Fa M3 -2Q6 2 3 4Q4 9 -2 10Q-10 11 -9 3Q-8 -3 -3 -2Q-1 -5 3 -2Z|Cd -1.6 2.4 1.9|Sd.6 M-5 6L8 -8',
    mic: '94a3b8 1c1917 ef4444|Fb M1 1L4 -2L-6 11L-9 8Z|Ca 4.4 -4.6 5.4|Sb.6 M.6 -8L8 -1M-.6 -5L4.8 .6M4 -10L10 -4.6M8 -8.6L1 -1.4|Cd -3 5 .9',
    camera: '1c1917 94a3b8 38bdf8|Fa M-10 -5L-5 -5L-3 -8L3 -8L5 -5L10 -5L10 7L-10 7Z|Cb 0 1 4.8|Cd 0 1 3|Cw 1 0 .9|Cw 7.4 -2.8 .9',
    bulb: 'fde047 94a3b8 f97316|Fa M0 -11C9 -11 9 -2 4 3L4 5L-4 5L-4 3C-9 -2 -9 -11 0 -11Z|Fb M-3.4 6L3.4 6L2.4 11L-2.4 11Z|Sd.9 M-2 4L-3 -2L0 0L3 -2L2 4',
    key: 'facc15 a16207 fef08a|Sa2.2 M-3 0L10 0M6 0L6 4M9 0L9 4|Ca -6 0 4.8|Cb -6 0 2.2',
    sword: 'e2e8f0 b45309 facc15|Fa M0 -12L2 -9L1.6 4L-1.6 4L-2 -9Z|Fd M-6 4L6 4L6 5.8L-6 5.8Z|Fb M-1.2 6L1.2 6L1.2 10L-1.2 10Z|Cd 0 11 1.5',
    shield: '2563eb f8fafc facc15|Fd M0 -11L9 -8Q9 6 0 11Q-9 6 -9 -8Z|Fa M0 -9L7.4 -6.6Q7.4 5 0 9Q-7.4 5 -7.4 -6.6Z|Fb M-1.4 -8.4L1.4 -8.4L1.4 8L-1.4 8ZM-7.3 -3L7.3 -3L7 -.2L-7 -.2Z',
    bomb: '1c1917 f97316 facc15|Ca -1 2 8|Fa M2 -8L6 -5L4 -3L0 -6Z|Sb1.1 M4 -7Q6 -11 9 -8|Fd M9 -11L9.8 -8.8L12 -8L9.8 -7.2L9 -5L8.2 -7.2L6 -8L8.2 -8.8Z|Ew -4 -1 1.2 2 .6',
    magnet: 'ef4444 cbd5e1 991b1b|Sa5 M-6 -4L-6 1C-6 9 6 9 6 1L6 -4|Fb M-8.6 -9L-3.4 -9L-3.4 -5L-8.6 -5ZM8.6 -9L3.4 -9L3.4 -5L8.6 -5Z',
    hourglass: '78350f fde68a fef9c3|Fd M-5 -8L5 -8Q5 -2 .8 0Q5 2 5 8L-5 8Q-5 2 -.8 0Q-5 -2 -5 -8Z|Fb M-3.6 -4L3.6 -4Q2.4 -1.4 0 0Q-2.4 -1.4 -3.6 -4ZM-4.4 8Q0 2 4.4 8Z|Fa M-7 -10.6L7 -10.6L7 -8L-7 -8ZM-7 8L7 8L7 10.6L-7 10.6Z',
    flask: 'cffafe a3e635 64748b|Fa M-2.4 -10L2.4 -10L2.4 -3L9 9L-9 9L-2.4 -3Z|Fb M-4.6 2L4.6 2L8 8.2L-8 8.2Z|Fd M-3.6 -11L3.6 -11L3.6 -9.4L-3.6 -9.4Z|Cw -2 5 1.1|Cw 2.4 4 .8|Cw .6 6.6 .7',
    pencil: 'facc15 fde8c8 f472b6|Fa M-2.6 -7L2.6 -7L2.6 5L-2.6 5Z|Fb M-2.6 5L2.6 5L0 11Z|Fk M-.9 9L.9 9L0 11Z|Fd M-2.6 -10L2.6 -10L2.6 -7L-2.6 -7Z',
    palette: 'd6a06a ef4444 2563eb|Fa M1 -9C11 -8 12 6 4 6C0 6 3 10 -1 10C-13 10 -12 -10 1 -9Z|Cb -2 -5.4 1.8|Cd 4 -4.6 1.8|Cw -6 -1.6 1.8|Ck -5.6 4 1.6|Cb 7 0 1.5',
    gift: 'ef4444 facc15 b91c1c|Fa M-8 -2L8 -2L8 10L-8 10Z|Fd M-9 -5L9 -5L9 -1L-9 -1Z|Fb M-1.6 -5L1.6 -5L1.6 10L-1.6 10Z|Sb1.7 M0 -5C-8 -6 -6 -12 0 -5C6 -12 8 -6 0 -5',
    xmas: '15803d facc15 ef4444|Fk M-1.4 7L1.4 7L1.4 11L-1.4 11Z|Fa M0 -9L5 -3L3 -3L7 2L4.6 2L9 8L-9 8L-4.6 2L-7 2L-3 -3L-5 -3Z|Fb M0 -12L.9 -9.6L3 -9.4L1.4 -8L2 -6L0 -7.2L-2 -6L-1.4 -8L-3 -9.4L-.9 -9.6Z|Cd -2 -2 1|Cd 2 1 1|Cb -3 4 1|Cd 4 6 1|Cb -.4 6 .9',
    snowman: 'f8fafc ef4444 f97316|Ca 0 5 6|Ca 0 -3.6 4.4|Fk M-5 -7L5 -7L5 -8L3 -8L3 -12L-3 -12L-3 -8L-5 -8Z|Ck -1.5 -4.4 .7|Ck 1.5 -4.4 .7|Fd M0 -3.4L5 -2.4L0 -2Z|Sb1.7 M-3.6 -.2Q0 1.6 3.6 -.2L4.4 4|Ck 0 4 .7|Ck 0 7 .7',
    cane: 'f8fafc ef4444 dc2626|Sa3.4 M4 10L4 -4C4 -11 -6 -11 -6 -4|Sb3.4 M4 8L4 6M4 3L4 1M4 -2L4 -4M2 -7.8L1 -8.6M-2.6 -8.6L-4 -7.6M-6 -5.4L-6 -4',
    bell: 'facc15 b45309 fef08a|Fa M0 -10C7 -10 6 0 9 6L-9 6C-6 0 -7 -10 0 -10Z|Cb 0 8 2.2|Fb M-9.4 5L9.4 5L9.4 7L-9.4 7Z|Ed -3 -4 .9 3.4 .2',
    tulip: 'ec4899 16a34a f9a8d4|Sb1.4 M0 0L0 11|Fb M0 9Q-8 7 -8 0Q-2 2 0 9ZM0 9Q8 7 8 0Q2 2 0 9Z|Fa M-5 -10L-2 -6L0 -11L2 -6L5 -10Q7 1 0 2Q-7 1 -5 -10Z|Fd M0 -11Q3 -4 0 1Q-3 -4 0 -11Z',
    sunflower: 'facc15 78350f f59e0b|Fd M0 -11L2 -6L6 -9L6 -4L11 -3L7 0L10 4L5 4L5 9L1 6L-2 10L-3 5L-8 7L-6 2L-11 0L-7 -3L-9 -7L-4 -6L-4 -10Z|Fa M0 -9L1.8 -5L5 -7L4.8 -3L9 -2L5.6 .6L8 4L4 3.6L3.6 7L.8 4.8L-2 8L-2.6 4L-6.6 5L-5 1L-9 0L-5.6 -2.4L-7 -6L-3 -5L-3 -8Z|Cb 0 -.6 4|Cd -1 -1.6 .6|Cd 1.2 -.4 .6|Cd -.6 1 .6',
    rose: 'e11d48 15803d 9f1239|Sb1.3 M0 2L0 11|Fb M0 8Q5 4 7 7Q4 10 0 8Z|Ca 0 -3 6.6|Sd1.1 M0 -3C2 -4 1 -6 -1 -5.6C-4 -5 -3 0 0 0C4 0 5 -6 1 -8M-6 -3Q-4 3 2 2.6',
    clover: '16a34a 15803d bbf7d0|Sb1.2 M0 1Q1 7 4 10|Fa M0 0C-3 -4 -8 -5 -8 -8C-8 -11 -2 -11 0 -7C2 -11 8 -11 8 -8C8 -5 3 -4 0 0Z|Fa M0 0C-4 -3 -5 -8 -8 -8C-12 -7 -11 -1 -7 0C-11 2 -10 8 -7 8C-4 8 -3 3 0 0C3 3 4 8 7 8C10 8 11 2 7 0C11 -1 12 -7 8 -8C5 -8 4 -3 0 0Z|Sd.6 M0 0L-5 -5M0 0L5 -5M0 0L-5 5M0 0L5 5',
    maple: 'dc2626 f97316 7f1d1d|Sd1 M0 3L0 11|Fa M0 -11L2.4 -6L6 -8L5 -3L10 -4L8 0L9.6 2L4 5L4.6 7L0 6L-4.6 7L-4 5L-9.6 2L-8 0L-10 -4L-5 -3L-6 -8L-2.4 -6Z|Sb.7 M0 5L0 -7M0 3L-6 -1M0 3L6 -1',
    acorn: 'b45309 78350f d97706|Fa M-6 -1L6 -1Q6 6 0 10Q-6 6 -6 -1Z|Fb M-8 0Q-8 -7 0 -7Q8 -7 8 0Z|Sb1.4 M0 -7Q0 -10 2 -11|Sd.7 M-3 1Q-3 5 -1 7',
    tent: 'f97316 fde68a 7c2d12|Fa M0 -8L11 9L-11 9Z|Fd M0 -8L4 9L-4 9Z|Fb M0 -2L2 9L-2 9Z|Sd1 M0 -8L-2 -11M0 -8L2 -11',
    campfire: 'f97316 fde047 78350f|Fa M0 -11C2 -6 8 -3 6 4Q4 8 0 8Q-4 8 -6 4C-7 0 -3 -1 -3 -5Q0 -4 0 -11Z|Fb M0 -3Q4 1 3 5Q2 7 0 7Q-3 7 -3 4Q-3 1 0 -3Z|Sd2.4 M-8 10L8 6M8 10L-8 6',
    lantern: 'dc2626 facc15 7f1d1d|Fb M-4 -9L4 -9L4 -7L-4 -7ZM-4 5L4 5L4 7L-4 7Z|Ea 0 -1 8.6 6.2|Sd.8 M0 -7L0 5M-4 -6.4Q-6 -1 -4 4.4M4 -6.4Q6 -1 4 4.4|Sb1 M0 -9L0 -11M0 7L0 11M-1.6 7L-1.6 10M1.6 7L1.6 10',
    lighthouse: 'f8fafc ef4444 fde047|Fa M-3 -5L3 -5L5 10L-5 10Z|Fb M-3.4 -2L3.4 -2L3.9 2L-3.9 2ZM-4.4 5L4.4 5L4.8 8.6L-4.8 8.6Z|Fd M-2.6 -8.6L2.6 -8.6L2.6 -5L-2.6 -5Z|Fb M-3.4 -8.6L0 -11.6L3.4 -8.6Z|Sd1 M4 -7L10 -9M4 -6.6L10 -5M-4 -7L-10 -9M-4 -6.6L-10 -5',
    castle: '94a3b8 475569 ef4444|Fa M-10 -4L-8.6 -4L-8.6 -6L-7 -6L-7 -4L-5.6 -4L-5.6 -6L-4 -6L-4 -1L4 -1L4 -6L5.6 -6L5.6 -4L7 -4L7 -6L8.6 -6L8.6 -4L10 -4L10 10L-10 10Z|Fb M-2.6 10L-2.6 5Q0 1 2.6 5L2.6 10Z|Fb M-7.6 -1L-6 -1L-6 2L-7.6 2ZM7.6 -1L6 -1L6 2L7.6 2Z|Sb.7 M-7 -6L-7 -11M7 -6L7 -11|Fd M-7 -11L-3 -9.6L-7 -8.2ZM7 -11L11 -9.6L7 -8.2Z',
    pyramid: 'eab308 a16207 fde68a|Fa M0 -9L-11 9L3 9Z|Fb M0 -9L3 9L11 9Z|Sd.7 M-3 -4L.6 -4M-5 0L1.4 0M-8 4L2 4',
    moai: '78716c 57534e a8a29e|Fa M-5 -10L5 -10L6 -2L5 2L6 6L4 11L-5 11L-6 4L-5 0Z|Fb M-5.4 -5.6L6 -5.6L5.6 -3L2 -3L3 3L-1.4 3L-1 -3L-5.2 -3Z|Fb M-2.6 5.4L4 5.4L4 6.8L-2.6 6.8Z|Sd.8 M-4.4 -9L4 -9',
    totem: 'b45309 14b8a6 facc15|Fa M-5 -11L5 -11L5 11L-5 11Z|Fb M-9 -9L-5 -7L-5 -4L-10 -5ZM9 -9L5 -7L5 -4L10 -5Z|Fd M-4 -9L-1 -8L-4 -6ZM4 -9L1 -8L4 -6Z|Fb M-3 -4.6L3 -4.6L0 -2.6Z|Cb -2.4 1 1.4|Cb 2.4 1 1.4|Fd M-3.6 4L3.6 4L3.6 5.4L-3.6 5.4Z|Fb M-3 8L3 8L3 9.4L-3 9.4Z|Sk.6 M-5 -1.6L5 -1.6M-5 6.6L5 6.6',
    mask: 'f8fafc dc2626 1c1917|Fa M-8 -8Q0 -12 8 -8Q10 4 0 11Q-10 4 -8 -8Z|Fd M-6 -3Q-3 -6 -1 -2Q-4 -1 -6 -3ZM6 -3Q3 -6 1 -2Q4 -1 6 -3Z|Sb1.2 M-6 -6L-1.4 -5M6 -6L1.4 -5|Fb M-3.4 4Q0 2.6 3.4 4Q0 8 -3.4 4Z|Fb M-7 1L-4 2L-7 4ZM7 1L4 2L7 4Z',
    fan: 'ef4444 facc15 78350f|Fa M0 9L-11 -3A13 13 0 0 1 11 -3Z|Sb.8 M0 9L-7 -6M0 9L-3 -8M0 9L3 -8M0 9L7 -6|Fd M0 9L-3.6 5A5 5 0 0 1 3.6 5Z|Cb 0 9 1.3',
    doll: 'dc2626 fde8c8 facc15|Fa M0 -11C5 -11 5 -5 4 -3C9 0 8 8 5 11L-5 11C-8 8 -9 0 -4 -3C-5 -5 -5 -11 0 -11Z|Cb 0 -6 2.9|Fd M-3 -7Q0 -10.6 3 -7Q0 -8 -3 -7Z|Ck -1 -6 .5|Ck 1 -6 .5|Cd 0 4 3.4|Ca 0 4 1.4',
    tooth: 'f8fafc cbd5e1 fb7185|Fa M-8 -6Q-6 -11 0 -8Q6 -11 8 -6Q9 0 6 3Q5 11 3 10Q1.6 9 0 3Q-1.6 9 -3 10Q-5 11 -6 3Q-9 0 -8 -6Z|Sb1 M-5 -6Q-3 -8 0 -6',
    bone: 'f8fafc cbd5e1 94a3b8|Sa3.4 M-6 0L6 0|Ca -7.4 -2.4 3|Ca -7.4 2.4 3|Ca 7.4 -2.4 3|Ca 7.4 2.4 3|Sb.7 M-5 1L5 1',
    sneaker: 'ef4444 ffffff 1c1917|Fa M-9 -6L-3 -6L2 -1Q9 0 10 4L-10 4Z|Fb M-10 4L10 4L10 7L-10 7Z|Sb1 M-3 -4L0 -6M-1 -2L2 -4M1 0L4 -2|Fd M-9 -6L-5 -6L-7 2L-9 2Z|Sb1.4 M-4 2Q2 3 6 1',
    shades: '111827 f472b6 fde047|Fa M-11 -4L11 -4L10 3Q6 6 2 2L1 -1L-1 -1L-2 2Q-6 6 -10 3Z|Fb M-9 -2L-2.4 -2L-3.4 2Q-6 4 -8.4 2ZM9 -2L2.4 -2L3.4 2Q6 4 8.4 2Z|Sw.8 M-7.6 0L-5.6 2M4 0L6 2',
    tophat: '1c1917 dc2626 44403c|Fa M-6 -10L6 -10L5 5L-5 5Z|Fb M-5.3 0L5.3 0L5 4L-5 4Z|Ea 0 6 10.4 2.6|Sd.8 M-3 -8L-2.6 -2',
    sock: 'dc2626 ffffff 15803d|Fa M-5 -7L3 -7L3 2L9 6Q10 10 5 10L-4 6Q-5 4 -5 0Z|Fb M-6 -11L4 -11L4 -7L-6 -7Z|Fd M-5 -3L3 -3L3 -1L-5 -1Z|Fb M7 5Q10 7 8 9.6L5 9.8Z',
    planetr: 'f59e0b fde68a b45309|Sb1.4 M-11 4Q-6 6 6 -1Q12 -5 9 -6|Ca 0 0 6.6|Sd1.1 M-5.6 -3Q0 -1 5.6 -3.4M-6.4 1Q0 3 6.4 0|Sb1.6 M-11 4Q-8 7 5 1Q12 -3 10 -6',
    satellite: '94a3b8 2563eb f97316|Fa M-3 -3L3 -3L3 3L-3 3Z|Fb M-11 -3L-4.4 -3L-4.4 3L-11 3ZM11 -3L4.4 -3L4.4 3L11 3Z|Sw.5 M-7.6 -3L-7.6 3M7.6 -3L7.6 3M-11 0L-4.4 0M11 0L4.4 0|Sa1 M0 3L0 6|Fd M-4 6Q0 11 4 6Z',
    ram: 'e7e5e4 78716c 1c1917|Fa M-4 -7L4 -7L5 2L2 10L-2 10L-5 2Z|Sb2.6 M-3 -7C-12 -12 -13 3 -7 2C-4 1 -6 -3 -8 -2M3 -7C12 -12 13 3 7 2C4 1 6 -3 8 -2|Cd -2.4 -1 .9|Cd 2.4 -1 .9|Sd.8 M-1.4 7L0 8L1.4 7',
    bull: '7f1d1d f5f5f4 facc15|Fb M-6 -6Q-12 -6 -11 -12Q-8 -8 -4 -8ZM6 -6Q12 -6 11 -12Q8 -8 4 -8Z|Fa M-6 -8L6 -8L7 -3L4 4L4 9L-4 9L-4 4L-7 -3Z|Ck -3 -2 1|Ck 3 -2 1|Sd1 M-1.6 7Q0 11 1.6 7|Ck -2 6 .6|Ck 2 6 .6',
    cobra: '65a30d fde68a dc2626|Fa M0 -10C10 -9 9 1 4 4Q3 7 8 8L8 11L-6 11Q-9 7 -4 4C-9 1 -10 -9 0 -10Z|Fb M-2 -4L2 -4L2.6 4L-2.6 4Z|Sa.8 M-2 -1L2 -1M-2.2 1.6L2.2 1.6|Ck -2 -7 .8|Ck 2 -7 .8|Sd.8 M0 -5L0 -2.4L-1 -1.2M0 -2.4L1 -1.2',
    rubik: '1c1917 ef4444 22c55e|Fa M-9 -9L9 -9L9 9L-9 9Z|Fb M-8 -8L-3.4 -8L-3.4 -3.4L-8 -3.4ZM3.4 -2.3L8 -2.3L8 2.3L3.4 2.3ZM-2.3 3.4L2.3 3.4L2.3 8L-2.3 8Z|Fd M-2.3 -8L2.3 -8L2.3 -3.4L-2.3 -3.4ZM-8 3.4L-3.4 3.4L-3.4 8L-8 8Z|Fw M3.4 -8L8 -8L8 -3.4L3.4 -3.4ZM-2.3 -2.3L2.3 -2.3L2.3 2.3L-2.3 2.3Z|Fb M3.4 3.4L8 3.4L8 8L3.4 8Z|Fd M-8 -2.3L-3.4 -2.3L-3.4 2.3L-8 2.3Z',
    rocketb: 'f8fafc ef4444 38bdf8|Fb M-4 2L-8 8L-3 7ZM4 2L8 8L3 7Z|Fa M0 -12C6 -7 5 2 3 8L-3 8C-5 2 -6 -7 0 -12Z|Cb 0 -3 2.4|Cd 0 -3 1.5|Fd M-2 8.4L2 8.4L0 12Z',
    anvil: '475569 94a3b8 f97316|Fa M-11 -6L9 -6L9 -2L4 0L3 5L7 9L-7 9L-3 5L-4 0Q-9 -1 -11 -6Z|Sb1 M-8 -4.6L8 -4.6|Fd M5 -11L6 -8.6L8.4 -9L6.4 -7.4Z',
    axe: 'cbd5e1 92400e 64748b|Sb2 M-6 10L3 -7|Fa M1 -10Q8 -11 11 -3Q6 -4 4 -1L-1 -4Z|Sd.8 M9 -5Q7 -9 3 -9',
    horseshoe: '94a3b8 1e293b cbd5e1|Sa4 M-6 9C-12 -4 -6 -9 0 -9C6 -9 12 -4 6 9|Cb -7.6 2 .8|Cb 7.6 2 .8|Cb -6.6 -4 .8|Cb 6.6 -4 .8|Cb 0 -8.6 .8',
    boot: '92400e facc15 57270a|Fa M-5 -10L3 -10L3 2Q10 3 10 7L-6 7Q-4 0 -5 -10Z|Fd M-6 7L10 7L10 9L0 9L-1 10L-6 10Z|Sb1 M-3 -6Q-1 -8 1 -6Q0 -2 -1 -1Q-3 -2 -3 -6',
    melonslice: 'ef4460 22c55e 1c1917|Fb M-10 -3A10.4 10.4 0 0 0 10 -3Z|Fw M-8.8 -3A9 9 0 0 0 8.8 -3Z|Fa M-7.8 -3A8 8 0 0 0 7.8 -3Z|Cd -3 -1 .7|Cd 3 -1 .7|Cd 0 1.6 .7|Cd -4 1.4 .6|Cd 4 1.4 .6',
    lemon: 'facc15 fef9c3 16a34a|Fa M-11 1Q-8 -1 -7 -4Q0 -10 7 -4Q8 -1 11 1Q8 3 7 5Q0 11 -7 5Q-8 3 -11 1Z|Fd M7 -5Q9 -10 3 -10Q3 -6 7 -5Z|Eb -3 -2 1.4 2.6 .7',
    grapes: '7c3aed 16a34a c4b5fd|Fb M0 -7L-6 -11L0 -10L6 -11Z|Ca -6 -4 3|Ca 0 -4 3|Ca 6 -4 3|Ca -3 1 3|Ca 3 1 3|Ca 0 6 3|Cd -7 -5 .8|Cd -1 -5 .8|Cd 5 -5 .8|Cd -4 0 .8|Cd 2 0 .8|Cd -1 5 .8',
    pear: 'a3c644 78350f 65a30d|Sb1.4 M0 -8L1 -11|Fa M0 -9C4 -9 3 -3 5 0C9 5 6 10 0 10C-6 10 -9 5 -5 0C-3 -3 -4 -9 0 -9Z|Fd M1 -9Q6 -12 7 -8Q3 -7 1 -9Z|Ew -3 4 1.2 2.4 .3',
    kiwi: '65a30d 7c4a21 fef9c3|Cb 0 0 9.4|Ca 0 0 8|Cd 0 0 2.6|Ck 0 -4.6 .7|Ck 4.4 -1.4 .7|Ck 2.7 3.8 .7|Ck -2.7 3.8 .7|Ck -4.4 -1.4 .7',
    eggplant: '6d28d9 16a34a c4b5fd|Fa M2 -6C8 -4 9 5 3 9C-3 12 -9 8 -8 3C-7 -1 -2 -1 0 -5Z|Fb M-2 -4L1 -9L3 -8L6 -5L3 -5L2 -2L1 -5Z|Ed -4 4 1 2.6 .5',
    broccoli: '16a34a a3e635 15803d|Fb M-2.6 0L2.6 0L2 10L-2 10Z|Ca -5 -2 4|Ca 5 -2 4|Ca 0 -6 4.8|Ca 0 0 4|Cd -5 -3 1|Cd 1 -7 1|Cd 5 -3 1',
    cheese: 'fbbf24 f59e0b fde68a|Fa M-10 2L8 -8Q11 -4 10 2Z|Fb M-10 2L10 2L10 9L-10 9Z|Cd 3 -2 1.5|Cd -5 5.6 1.4|Cd 2 6 1.8|Cd 7 5 1',
    pancakes: 'd9a05b a16207 fde047|Eb 0 7 9.6 3|Ea 0 5.6 9.4 3|Eb 0 3 9 3|Ea 0 1.6 8.8 3|Eb 0 -1 8.6 3|Ea 0 -2.4 8.4 3|Fd M-3 -5L3 -5L3 -2L-3 -2Z|Fb M4 -2Q7 0 6 5Q4.6 6 4.4 3Q4 0 2 -1Z',
    bubbletea: 'e7c9a5 f472b6 3f2412|Sb1.4 M1 -5L4 -12|Fa M-6 -5L6 -5L4 10L-4 10Z|Fb M-7 -7L7 -7L7 -4.6L-7 -4.6Z|Cd -2 7.6 1.2|Cd 1 8 1.2|Cd 2.6 5.4 1.2|Cd -.6 5 1.2|Cd -3 4.6 1.1',
    croissant: 'd98e3a a4571a f3c27a|Fa M-10 6C-12 -4 -5 -8 0 -8C5 -8 12 -4 10 6C8 7 6 4 5 2C3 -1 -3 -1 -5 2C-6 4 -8 7 -10 6Z|Sb.9 M-4 -7L-3 0M4 -7L3 0M-9 -2L-5 2M9 -2L5 2|Sd.8 M-1 -6L1 -6',
    chocbar: '5b2e12 dc2626 7c4a21|Fa M-6 -10L6 -10L6 2L-6 2Z|Fd M-5 -9L-.6 -9L-.6 -5L-5 -5ZM.6 -9L5 -9L5 -5L.6 -5ZM-5 -4L-.6 -4L-.6 0L-5 0ZM.6 -4L5 -4L5 0L.6 0Z|Fb M-7 1L7 1L7 10L-7 10Z|Sw1 M-4 5.6L4 5.6',
    gingerbread: 'b4692a ffffff ef4444|Ca 0 -6 4.2|Sa4 M-7 -1L7 -1M0 0L-4 9M0 0L4 9|Fa M-3.4 -3L3.4 -3L3.4 5L-3.4 5Z|Cb -1.4 -6.6 .6|Cb 1.4 -6.6 .6|Sb.7 M-1.6 -4.6Q0 -3.4 1.6 -4.6|Cd 0 -.6 .8|Cd 0 2 .8',
    rabbit: 'e7e5e4 fda4af 1c1917|Ea -3.4 -8 2 5 -.1|Ea 3.4 -8 2 5 .1|Eb -3.4 -8 .9 3.6 -.1|Eb 3.4 -8 .9 3.6 .1|Ea 0 2 7 6.6|Cd -2.6 1 .9|Cd 2.6 1 .9|Fb M-1 3L1 3L0 4.4Z|Fw M-1.2 6L1.2 6L1.2 9L-1.2 9Z',
    pig: 'f9a8d4 f472b6 831843|Fa M-8 -9L-3 -7L-7 -3ZM8 -9L3 -7L7 -3Z|Ca 0 0 8.6|Eb 0 2.4 4 3|Cd -1.4 2.4 .8|Cd 1.4 2.4 .8|Cd -3.4 -2 .9|Cd 3.4 -2 .9',
    sheep: 'f5f5f4 44403c fef3c7|Ca -5 0 4|Ca 5 0 4|Ca -3 -5 4|Ca 3 -5 4|Ca -3 4 4|Ca 3 4 4|Ca 0 0 5|Eb 0 1 3.6 4.8|Eb -4.6 -1 2 1 .4|Eb 4.6 -1 2 1 -.4|Cd -1.3 0 .7|Cd 1.3 0 .7',
    koala: '94a3b8 e2e8f0 1e293b|Ca -7 -4 4|Ca 7 -4 4|Cb -7 -4 2|Cb 7 -4 2|Ea 0 1 7.4 7.6|Ed 0 2 1.8 2.8|Cd -3 -1 .9|Cd 3 -1 .9',
    elephant: '7c8ba1 cbd5e1 1e293b|Ea -7 -2 4.6 6|Ea 7 -2 4.6 6|Eb -7 -2 2.6 4|Eb 7 -2 2.6 4|Ea 0 -2 5.6 6.6|Sa3.4 M0 2Q0 9 4 9|Cd -2.4 -3 .9|Cd 2.4 -3 .9',
    lion: 'd97706 fbbf24 451a03|Fa M0 -11L3 -8L7 -9L8 -5L11 -2L9 2L10 6L6 7L3 10L0 9L-3 10L-6 7L-10 6L-9 2L-11 -2L-8 -5L-7 -9L-3 -8Z|Cb 0 0 6.4|Cd -2.4 -1.4 .9|Cd 2.4 -1.4 .9|Fd M-1.4 1.4L1.4 1.4L0 3Z|Sd.7 M0 3Q-1.4 5 -3 4M0 3Q1.4 5 3 4',
    sharkfin: '475569 cbd5e1 1e293b|Fa M-10 3C-6 -5 4 -6 10 0C7 5 -4 6 -10 3Z|Fa M-1 -4L2 -11L5 -3Z|Fa M-9 3L-13 -3L-11 3L-13 8Z|Fb M10 0C6 4 -2 5 -6 3.6Q2 3 10 0Z|Cd 6 -1 .7|Sd.6 M2 -2L2 1M3.4 -2L3.4 1',
    swan: 'ffffff f97316 1c1917|Fa M-10 2Q-4 -2 1 1Q4 1 3 -4Q2 -10 6 -10Q9 -10 8 -6Q6 -8 6 -5Q8 3 4 7L-6 7Q-10 6 -10 2Z|Fb M8 -9L12 -6L8 -6Z|Cd 7 -8.4 .6|Sd.5 M-7 3Q-2 1 1 4',
    flamingo: 'f472b6 fbcfe8 1c1917|Sa1.4 M1 -5Q-3 -11 3 -11Q6 -11 5 -7|Fd M5 -9L7 -5L4 -6Z|Ea -1 -1 6 4|Eb -3 -1 3.4 2|Sa.9 M0 3L0 11M-2 3L-1 7L3 7',
    toucan: '1c1917 f97316 fde047|Ea -3 2 5 7.6|Cd -2 -4 3.6|Fb M0 -7Q9 -8 11 -1Q6 -3 0 -2Z|Cw -1.6 -5 1.2|Ck -1.6 -5 .6|Fa M-6 8L-4 13L0 8Z',
    butterflyb: '3b82f6 1e1b4b fde047|Fa M0 -1C-3 -10 -11 -9 -10 -3C-9 1 -3 1 0 0C3 1 9 1 10 -3C11 -9 3 -10 0 -1ZM0 0C-4 0 -8 3 -6 7C-4 10 -1 5 0 1C1 5 4 10 6 7C8 3 4 0 0 0Z|Cd -6 -4 1.4|Cd 6 -4 1.4|Sb1.3 M0 -3L0 5|Sb.6 M0 -3L-2 -8M0 -3L2 -8',
    dragonfly: '14b8a6 a5f3fc 0f766e|Eb -6 -3 5.6 1.8 .2|Eb 6 -3 5.6 1.8 -.2|Eb -5 1 5 1.6 -.2|Eb 5 1 5 1.6 .2|Sa1.8 M0 -4L0 10|Ca 0 -6 2.2|Cd -1 -6.6 .9|Cd 1 -6.6 .9',
    hedgehog: '78350f fde8c8 1c1917|Fa M-10 5L-9 1L-10 -2L-7 -3L-7 -6L-4 -6L-2 -9L0 -6L3 -7L4 -4L6 5Z|Fb M2 -1Q8 -1 11 4Q9 6 2 5.6Z|Cd 11 3.8 .9|Cd 6 1.4 .8|Fb M-6 5L-4 5L-4 7L-6 7ZM2 5L4 5L4 7L2 7Z',
    skateboard: 'ef4444 1c1917 facc15|Fa M-11 -3Q-9 0 -7 0L7 0Q9 0 11 -3L12 -1Q10 3 7 3L-7 3Q-10 3 -12 -1Z|Cb -6 5.4 2.2|Cb 6 5.4 2.2|Cd -6 5.4 .8|Cd 6 5.4 .8',
    surfboard: 'fb923c ffffff 0ea5e9|Fa M0 -12C5 -6 5 6 2 11L-2 11C-5 6 -5 -6 0 -12Z|Sb.8 M0 -11L0 10|Fd M-4 0L4 0L4 2.4L-4 2.4Z|Fd M-3.8 4L3.8 4L3.6 5L-3.6 5Z',
    rollerskate: 'ec4899 ffffff facc15|Fa M-6 -10L1 -10L1 -2Q9 -1 9 4L-6 4Z|Fb M-7 4L10 4L10 5.6L-7 5.6Z|Cd -4 8 2.2|Cd 6 8 2.2|Sb.9 M-2 -7L1 -7M-2 -4L1 -4|Fb M-6 -10L1 -10L1 -8.6L-6 -8.6Z',
    dart: 'dc2626 f8fafc 1c1917|Cd 0 0 10|Cb 0 0 8.6|Fd M0 0L-3.3 -8L3.3 -8ZM0 0L-3.3 8L3.3 8ZM0 0L8 -3.3L8 3.3ZM0 0L-8 -3.3L-8 3.3Z|Sa.9 M-5 0A5 5 0 1 0 5 0A5 5 0 1 0 -5 0|Ca 0 0 1.8',
    glove: 'dc2626 ffffff 7f1d1d|Fa M-5 4C-9 2 -9 -9 0 -10C8 -11 10 -5 8 0L5 4Z|Fa M-6 -1Q-11 -2 -9 -6Q-6 -7 -4 -4Z|Fb M-5 4L5 4L5 9L-5 9Z|Sd.9 M-5 -4Q-2 -2 0 -4|Sd1 M-5 6.4L5 6.4',
    bike: '1c1917 ef4444 94a3b8|Sa1.4 M-10 4A4.4 4.4 0 1 0 -1.2 4A4.4 4.4 0 1 0 -10 4M1.2 4A4.4 4.4 0 1 0 10 4A4.4 4.4 0 1 0 1.2 4|Sb1.3 M-5.6 4L-3 -3L4 -3L0 4ZM4 -3L5.6 4M4 -3L3.4 -6L6 -7M-3 -3L-3.6 -5|Sd1.2 M-5.4 -5L-1.8 -5',
    helicopter: 'f59e0b bae6fd 1c1917|Sd1.1 M-9 -8L11 -8M1 -8L1 -4|Fa M-6 1Q-6 -4 1 -4Q8 -4 8 2Q8 5 3 5L-2 5Q-6 5 -6 1Z|Fa M-6 -1L-12 -2L-12 -5L-10.6 -5L-10 -3L-6 -3Z|Fb M2 -3Q7 -3 7 1L2 1Z|Sd.9 M-3 8L6 8M-1 5L-1 8M4 5L4 8',
    submarine: 'facc15 38bdf8 a16207|Fd M-1 -9L3 -9L3 -7L1 -7L1 -3L-1 -3Z|Fa M-4 -4L3 -4L4 -1L-5 -1Z|Ea 0 3 10 5|Fd M-10 0L-12 -2L-12 8L-10 6Z|Cb -4 3 1.7|Cb 0 3 1.7|Cb 4 3 1.7',
    loco: '1e293b dc2626 facc15|Fa M-10 -8L-3 -8L-3 -2L6 -2L6 5L-10 5Z|Fb M3 -8L6 -8L6 -2L3 -2Z|Fd M-8 -6L-5 -6L-5 -3L-8 -3Z|Fb M6 5L11 5L7 1Z|Cb -7 6.4 2.6|Cb -1 7 2|Cb 4 7 2|Cd -7 6.4 .9',
    tractor: '16a34a 1c1917 facc15|Fa M-7 -8L1 -8L2 -2L9 -2L9 4L-7 4Z|Fw M-5.6 -6.6L0 -6.6L.6 -2L-5.6 -2Z|Cb -5 5 5|Cb 7 7 3|Cd -5 5 2.2|Cd 7 7 1.2|Fb M5 -7L6.4 -7L6.4 -2L5 -2Z',
    trafficlight: '1c1917 ef4444 22c55e|Fa M-5 -11L5 -11L5 11L-5 11Z|Cb 0 -6.6 2.8|Cw 0 0 2.8|Cd 0 6.6 2.8',
    stopsign: 'dc2626 ffffff 94a3b8|Fd M-1 4L1 4L1 12L-1 12Z|Fb M-4.4 -11L4.4 -11L9.4 -6L9.4 2L4.4 7L-4.4 7L-9.4 2L-9.4 -6Z|Fa M-3.9 -9.8L3.9 -9.8L8.2 -5.5L8.2 1.5L3.9 5.8L-3.9 5.8L-8.2 1.5L-8.2 -5.5Z|Fb M-6 -3.4L6 -3.4L6 -.6L-6 -.6Z',
    telescope: '1e3a8a facc15 94a3b8|Sd1.3 M0 2L-5 11M0 2L5 11M0 2L0 11|Fa M-9 2L-7 -2L8 -9L11 -3L-6 4Z|Fb M7 -10L9 -10.6L12.4 -3.6L10.6 -2.6Z|Cd 0 1.6 1.6',
    compassb: 'facc15 f8fafc ef4444|Ca 0 0 10|Cb 0 0 8|Fd M0 -6.6L2 0L-2 0Z|Fk M0 6.6L2 0L-2 0Z|Ca 0 0 1',
    crownb: 'facc15 dc2626 38bdf8|Fa M-10 6L-10 -6L-5 0L0 -9L5 0L10 -6L10 6Z|Fa M-10 7L10 7L10 9.6L-10 9.6Z|Cb 0 3 1.6|Cd -5.6 3 1.2|Cd 5.6 3 1.2|Cb -10 -7 1.3|Cb 10 -7 1.3|Cd 0 -9.6 1.3',
    sofa: 'f97316 c2410c 451a03|Fa M-8 -5Q-8 -8 -5 -8L5 -8Q8 -8 8 -5L8 1L-8 1Z|Fa M-11 -1Q-11 -4 -8 -3L-7 2L7 2L8 -3Q11 -4 11 -1L10 6L-10 6Z|Fb M-7 1L-.3 1L-.3 4L-7 4ZM.3 1L7 1L7 4L.3 4Z|Fd M-8 6L-6 6L-7 9ZM8 6L6 6L7 9Z',
    lamp: 'fbbf24 57534e fef3c7|Fa M-4 -10L4 -10L8 0L-8 0Z|Sb1.4 M0 0L0 8|Fb M-5 8L5 8L5 10L-5 10Z|Fd M-5 1L5 1L2 3L-2 3Z',
    parachute: 'ef4444 ffffff 44403c|Fa M-11 -1C-10 -13 10 -13 11 -1Q8 -3 5.6 -1Q3 -3 0 -1Q-3 -3 -5.6 -1Q-8 -3 -11 -1Z|Fb M-5.6 -1Q-4 -9 0 -10Q4 -9 5.6 -1Q3 -3 0 -1Q-3 -3 -5.6 -1Z|Sd.6 M-11 -1L0 7M11 -1L0 7M-5.6 -1L0 7M5.6 -1L0 7|Fd M-2 6L2 6L2 10L-2 10Z',
    paperboat: 'f8fafc cbd5e1 94a3b8|Fb M0 -8L6 2L-6 2Z|Fa M0 -8L0 2L-6 2Z|Fa M-11 1L11 1L6 8L-6 8Z|Fb M0 1L6 8L-6 8Z',
    crane: 'ef4444 fca5a5 991b1b|Fa M-1 2L-11 -8L1 -2Z|Fb M0 0L9 -10L4 3Z|Fd M-2 3L4 3L1 8Z|Fa M2 2L11 -2L12 1L4 5Z|Fb M-1 3L-9 8L0 7Z',
    yoyo: '8b5cf6 fde047 1c1917|Sd.7 M0 -4Q3 -8 0 -12|Ca 0 2 8|Cb 0 2 5|Ca 0 2 2.4|Sw.8 M-5.4 -1.6A6.4 6.4 0 0 1 -1 -4.3',
    teddy: 'b4692a fde8c8 1c1917|Ca -5 -9 2.6|Ca 5 -9 2.6|Ca 0 -5 5.6|Ea 0 5 5.6 5.4|Ca -6.4 2 2.4|Ca 6.4 2 2.4|Ca -4 9.6 2.6|Ca 4 9.6 2.6|Eb 0 -3.6 2.4 1.9|Eb 0 5 3.2 3.2|Cd 0 -4.2 .8|Cd -2 -6.2 .7|Cd 2 -6.2 .7',
    raincloud: 'cbd5e1 38bdf8 94a3b8|Ca -5 -2 4|Ca 0 -5 5|Ca 5 -2 4|Fa M-6 -2L6 -2L6 2L-6 2Z|Sb1.6 M-5 5L-6.4 9M0 5L-1.4 9M5 5L3.6 9',
    rainbowt: 'ef4444 facc15 3b82f6|Sa3 M-9 6A9 9 0 0 1 9 6|Sb3 M-6 6A6 6 0 0 1 6 6|Sd3 M-3 6A3 3 0 0 1 3 6|Cw -8 7 2.6|Cw -5 7.6 2|Cw 8 7 2.6|Cw 5 7.6 2',
    volcanob: '7c2d12 f97316 facc15|Fa M-3 -5L3 -5L11 9L-11 9Z|Fb M-3 -5L3 -5L4.6 -2L3 1L1.6 -1L0 4L-1.6 -1L-3 0L-4.6 -2Z|Sb1.6 M0 -6L0 -11M-2 -6L-5 -10M2 -6L5 -10|Cd -6 -11 .8|Cd 6 -11 .8',
    island: 'fde68a 16a34a 78350f|Fa M-10 7Q0 0 10 7Z|Sd1.6 M0 5Q-1 0 2 -4|Fb M2 -4Q-4 -10 -7 -4Q-3 -6 2 -4Q0 -11 7 -10Q4 -7 2 -4Q9 -7 10 -1Q6 -5 2 -4Z|Cd 1 -3.4 .9|Cd 3 -3 .9',
    bolt3: 'facc15 f97316 ffffff|Fb M3 -11L-6 2L0 2L-3 12L8 -2L2 -2L6 -11Z|Fa M2 -11L-7 1L-1 1L-4 11L7 -3L1 -3L5 -11Z',
    floppy: '1e293b e2e8f0 38bdf8|Fa M-9 -9L6 -9L9 -6L9 9L-9 9Z|Fb M-5 -9L5 -9L5 -3L-5 -3Z|Fa M1.6 -8L3.6 -8L3.6 -4L1.6 -4Z|Fd M-6 1L6 1L6 9L-6 9Z|Sw.8 M-4 3.6L4 3.6M-4 6L4 6',
    tv: '78350f 67e8f9 facc15|Sd1 M0 -7L-4 -12M0 -7L4 -12|Fa M-10 -7L10 -7L10 7L-10 7Z|Fb M-8 -5L4 -5L4 5L-8 5Z|Cd 7 -3 1.2|Cd 7 1 1.2|Fa M-7 7L-5 7L-6 10ZM7 7L5 7L6 10Z',
    battery: '22c55e 1c1917 bbf7d0|Fb M-9 -5L8 -5L8 5L-9 5Z|Fb M8 -2L10.6 -2L10.6 2L8 2Z|Fa M-7.6 -3.6L-3.4 -3.6L-3.4 3.6L-7.6 3.6ZM-2.6 -3.6L1.6 -3.6L1.6 3.6L-2.6 3.6Z|Fd M2.4 -3.6L6.6 -3.6L6.6 3.6L2.4 3.6Z',
    cursor: 'ffffff 1c1917 38bdf8|Fb M-6 -11L9 3L2 3.6L6 11L2 12.6L-1.6 5L-6 9.4Z|Fa M-4.6 -7.6L5.4 1.8L-.2 2.2L3.6 10L2.4 10.4L-1.4 2.8L-4.6 6Z',
    foot: 'a16207 ca8a04 78350f|Ea 0 3 3.4 6|Ea 0 -3 4.4 4.4|Ca -4 -8 1.4|Ca -1.4 -9.4 1.5|Ca 1.4 -9.4 1.4|Ca 3.8 -8.2 1.2',
    pawprint: '78350f a16207 451a03|Ea 0 4 5 4.2|Ea -6 -2 1.9 2.8 -.4|Ea -2.2 -6 2 3|Ea 2.2 -6 2 3|Ea 6 -2 1.9 2.8 .4',
    wizardhat: '4c1d95 facc15 7c3aed|Fa M2 -12Q0 -6 6 6L-6 6Q-3 -4 2 -12Z|Ed 0 7 10.6 2.6|Fb M-5.6 3L5.2 3L6 6L-6 6Z|Cb 0 -2 .9|Cb 2 1 .7|Cb 1.4 -6 .7',
    piratehat: '1c1917 f8fafc facc15|Fa M-11 5Q-9 -3 -6 -4Q-3 -10 0 -10Q3 -10 6 -4Q9 -3 11 5Q0 0 -11 5Z|Cb 0 -4.6 2.4|Fb M-1.4 -3L1.4 -3L1.4 -1L-1.4 -1Z|Sb1 M-4 1L4 -1M4 1L-4 -1|Sd.9 M-11 5Q0 0 11 5',
    mapt: 'e7d3a8 dc2626 a16207|Fa M-10 -8L-3 -6L3 -8L10 -6L10 8L3 6L-3 8L-10 6Z|Sd.6 M-3 -6L-3 8M3 -8L3 6|Sd1 M-7 3L-5 1M-4 -1L-1 -2M1 -1L3 1|Sb1.5 M5 0L8 3M8 0L5 3',
    gramoph: '1c1917 facc15 78350f|Fd M-9 6L7 6L8 11L-10 11Z|Fa M-7 4L5 4L5 6L-7 6Z|Sb1.6 M4 5Q9 2 5 -1Q3 -3 1 -4|Fb M3 -2L0 -5Q-4 -4 -11 -8Q-7 -12 -2 -13Q2 -9 3 -2Z|Ed -6.6 -10.4 5 2 -.5',
    cocktail: 'cffafe f43f5e 16a34a|Fa M-8 -7L8 -7L0 2Z|Fb M-5.6 -4.4L5.6 -4.4L0 1.6Z|Sa1 M0 1L0 9|Fa M-4.6 8.6L4.6 8.6L4.6 10L-4.6 10Z|Sd.8 M-3 -9L5 -3|Cd 2 -5.4 1.6',
    fedora: '44403c dc2626 292524|Fa M-6 2Q-6 -8 -2 -8Q0 -6 2 -8Q6 -8 6 2Z|Fb M-6.2 -1L6.2 -1L6.2 2L-6.2 2Z|Ea 0 3 11 2.6',
    milkshake: 'fbcfe8 ef4444 f8fafc|Sb1.3 M2 -6L5 -13|Fa M-6 -3L6 -3L4 10L-4 10Z|Cd -3 -4.4 3|Cd 3 -4.4 3|Cd 0 -6.6 3|Cb 0 -10 1.5|Fd M-5 0L5 0L4.7 2L-4.7 2Z',
    jukebox: 'dc2626 facc15 7f1d1d|Fa M-8 10L-8 -3A8 8 0 0 1 8 -3L8 10Z|Fb M-6 -1L-6 -3A6 6 0 0 1 6 -3L6 -1Z|Fd M-6 1L6 1L6 8L-6 8Z|Sb1 M-4 1L-4 8M-1.4 1L-1.4 8M1.4 1L1.4 8M4 1L4 8',
    rotary: 'ef4444 f8fafc 7f1d1d|Fa M-10 -7Q0 -12 10 -7L10 -3L6 -3L5 -6L-5 -6L-6 -3L-10 -3Z|Fa M-7 -4L7 -4L9 8L-9 8Z|Cb 0 2 4.4|Cd 0 2 1.4|Cd 0 -.8 .6|Cd 2.4 .6 .6|Cd 2.4 3.4 .6|Cd 0 4.8 .6|Cd -2.4 3.4 .6|Cd -2.4 .6 .6',
    lavalamp: 'f43f5e 6b7280 fde047|Fd M-3.4 -9L3.4 -9L6 5L-6 5Z|Ca -1 -5.6 1.5|Ca 1.4 -1.8 1.9|Ea -1 2.6 3.4 2|Fb M-3 -12L3 -12L3.6 -9L-3.6 -9Z|Fb M-6 5L6 5L3 8L6 12L-6 12L-3 8Z',
    discoball: 'cbd5e1 f0abfc 67e8f9|Sk.6 M0 -8L0 -13|Ca 0 0 8.6|Fb M-6 -3L-2.4 -3L-2.4 .6L-6 .6ZM1.4 1.6L5 1.6L5 5L1.4 5ZM1.4 -6.4L4.6 -6.4L4.6 -3.6L1.4 -3.6Z|Fd M-2 -3L1 -3L1 .6L-2 .6ZM-5.6 1.6L-2.4 1.6L-2.4 5L-5.6 5ZM5.4 -3L8 -3L8 .6L5.4 .6Z|Sw.4 M-8 -3L8 -3M-8.6 1L8.6 1M-7 5L7 5M-2.2 -8.4L-2.2 8.4M1.2 -8.4L1.2 8.4M5.2 -7L5.2 7M-6 -6L-6 6',
    vhs: '1c1917 f8fafc ef4444|Fa M-11 -6.6L11 -6.6L11 6.6L-11 6.6Z|Fb M-8.6 -4.4L8.6 -4.4L8.6 1L-8.6 1Z|Ck -4.6 -1.6 2|Ck 4.6 -1.6 2|Cw -4.6 -1.6 .8|Cw 4.6 -1.6 .8|Fd M-8.6 2.4L8.6 2.4L8.6 4L-8.6 4Z',
    handheld: 'c4b5a0 7f9c3a 7f1d5b|Fa M-6.6 -11L6.6 -11L6.6 8Q6.6 11 3.6 11L-6.6 11Z|Fk M-5.2 -9.4L5.2 -9.4L5.2 -1.6L-5.2 -1.6Z|Fb M-3.4 -8L3.4 -8L3.4 -3L-3.4 -3Z|Fk M-4.6 2.4L-3 2.4L-3 .8L-1.4 .8L-1.4 2.4L.2 2.4L.2 4L-1.4 4L-1.4 5.6L-3 5.6L-3 4L-4.6 4Z|Cd 2.6 4 1.1|Cd 5 2.6 1.1',
    disc2: 'cbd5e1 67e8f9 f0abfc|Ca 0 0 10|Fb M0 0L9 -4A10 10 0 0 1 9.8 2Z|Fd M0 0L-9 4A10 10 0 0 1 -9.8 -2Z|Fw M0 0L3 9.4A10 10 0 0 1 -1 9.9Z|Cw 0 0 3.4|Ck 0 0 1.4',
    flipphone: 'ec4899 1e293b f8fafc|Fa M-4.6 -11L4.6 -11L4.6 -1L-4.6 -1Z|Fb M-3.2 -9.4L3.2 -9.4L3.2 -3L-3.2 -3Z|Fa M-5 -.4L5 -.4L4.6 10.4L-4.6 10.4Z|Fd M-3 1.4L-1 1.4L-1 3L-3 3ZM1 1.4L3 1.4L3 3L1 3ZM-3 4.2L-1 4.2L-1 5.8L-3 5.8ZM1 4.2L3 4.2L3 5.8L1 5.8ZM-3 7L-1 7L-1 8.6L-3 8.6ZM1 7L3 7L3 8.6L1 8.6Z',
    dialup: 'd6d3d1 38bdf8 57534e|Fa M-9 -9L9 -9L9 5L-9 5Z|Fb M-7 -7L7 -7L7 3L-7 3Z|Fd M-3 5L3 5L4 8L-4 8Z|Fa M-10 8L10 8L11 11L-11 11Z|Sw.9 M-4 -4L0 -4M-4 -2L3 -2M-4 0L1 0',
    drone: '334155 22d3ee f43f5e|Sa1.6 M-7 -5L7 5M7 -5L-7 5|Eb -7 -6 4.4 1.2|Eb 7 -6 4.4 1.2|Eb -7 4.6 4.4 1.2|Eb 7 4.6 4.4 1.2|Ea 0 0 4.4 3.4|Cd 0 1 1.4',
    raygun: 'f43f5e facc15 1e1b4b|Fa M-8 -5Q0 -9 4 -4L4 1Q-2 3 -8 0Z|Fa M-6 0L-2 1L-4 10L-8 9Z|Sb1.4 M5 -6L5 3M7.6 -5L7.6 2M10 -4L10 1|Fd M4 -2.6L12 -2.2L12 -.6L4 -.4Z|Cb -3 -3 1.4',
    jetpack: 'cbd5e1 ef4444 f97316|Fa M-8 -7Q-5 -12 -2 -7L-2 5L-8 5ZM8 -7Q5 -12 2 -7L2 5L8 5Z|Fb M-2 -4L2 -4L2 2L-2 2Z|Fd M-7 5L-3 5L-5 12ZM7 5L3 5L5 12Z',
    hovercar: '22d3ee cffafe a855f7|Fb M-4 -2Q-2 -8 3 -7Q6 -6 7 -2Z|Fa M-11 -1Q-6 -4 0 -3L8 -2Q12 0 10 3L-9 3Q-12 2 -11 -1Z|Sd1.4 M-8 6L-3 6M3 6L8 6',
    capsule: 'f1f5f9 0ea5e9 f97316|Fa M-3 -10L3 -10L8 5L-8 5Z|Cb 0 -2 2.6|Fd M-9 5L9 5L7 8L-7 8Z|Sd1 M-4 8L-5 12M0 8L0 12M4 8L5 12',
    garlic: 'fafaf9 d6d3d1 a8a29e|Fa M-1 -11L1 -11Q1 -6 5 -3Q10 1 7 7Q3 11 0 9Q-3 11 -7 7Q-10 1 -5 -3Q-1 -6 -1 -11Z|Sb.9 M0 -6Q-4 1 -1 8.6M0 -6Q4 1 1 8.6',
    radish: 'f43f5e 16a34a fecdd3|Fb M0 -4Q-8 -7 -5 -12Q-1 -9 0 -5Q1 -9 5 -12Q8 -7 0 -4Z|Fa M0 -5C7 -5 8 3 2 6L0 12L-2 6C-8 3 -7 -5 0 -5Z|Ed -3 -1 1.1 2.2 .3',
    peas: '22c55e 86efac 15803d|Fa M-11 -5Q-2 -7 5 0Q10 5 10 9Q0 9 -5 4Q-10 0 -11 -5Z|Cb -5.6 -1.6 2|Cb -1.4 1 2.2|Cb 3 4 2.2|Sd.8 M-11 -5L-13 -8',
    onigiri: 'f8fafc 1c1917 fb7185|Fa M0 -10Q3 -10 5 -6L10 5Q11 9 7 9L-7 9Q-11 9 -10 5L-5 -6Q-3 -10 0 -10Z|Fb M-4 1L4 1L4 9L-4 9Z|Cd 0 -3 1.3',
    ramen: 'dc2626 fde68a f8fafc|Fa M-10 -1L10 -1Q9 9 3 9L-3 9Q-9 9 -10 -1Z|Eb 0 -1.4 9.4 2.8|Cd -4 -2 2.2|Sw1 M3 -3L10 -11M5 -2.4L12 -9.6|Fw M-9 2L9 2L8.6 3.6L-8.6 3.6Z',
    dumpling: 'fef3c7 d6b98a 92400e|Fa M-10 5Q-10 -6 0 -7Q10 -6 10 5Q0 9 -10 5Z|Sb1 M-7 -1Q-6 -4 -4 -4M-3 -4.6Q-2 -6 0 -5.4M2 -5Q4 -5 5 -3M6 -2.4Q8 -1 8 1|Cd -3 2 .8|Cd 3 2 .8|Sd.8 M-1.4 3.6Q0 5 1.4 3.6',
    stingray: '475569 94a3b8 f8fafc|Fa M0 -9Q4 -5 12 -1Q6 3 2 5L0 12L-2 5Q-6 3 -12 -1Q-4 -5 0 -9Z|Cb -3 -1 1|Cb 3 -1 1|Cb 0 2 1|Cd -2 -5.4 .8|Cd 2 -5.4 .8',
    seahorse: 'fb923c fde68a 9a3412|Sa3.6 M-1 -7Q4 -3 1 1Q-4 5 0 9Q4 11 4 8Q3.6 6.4 2 7|Ca -1 -8 3.4|Sa2 M-3 -7.4L-8.6 -6|Fb M3 -4L7 -2L4 1Z|Sb1 M-1 -12L0 -10M2.4 -11L1.6 -9.6|Cd -1.8 -8.6 .8',
    raccoon: '78716c 292524 e7e5e4|Ca -6 -7 2.8|Ca 6 -7 2.8|Ea 0 0 9 7.6|Eb -4 -.6 3.6 2.4 .3|Eb 4 -.6 3.6 2.4 -.3|Cw -3.4 -1 .9|Cw 3.4 -1 .9|Ed 0 4 3.4 2.4|Cb 0 3 1.2',
    moose: '78350f d6a06a 1c1917|Fb M-4 -5L-12 -10L-11 -5L-13 -4L-8 -2L-4 -3ZM4 -5L12 -10L11 -5L13 -4L8 -2L4 -3Z|Fa M-4 -7L4 -7L5 2Q6 10 0 10Q-6 10 -5 2Z|Cd -2 -2 .8|Cd 2 -2 .8|Cd -1.6 7 .8|Cd 1.6 7 .8',
    beetle: '0ea5e9 0c4a6e fde047|Sb1 M-6 -2L-11 -5M-7 2L-12 2M-6 6L-10 9M6 -2L11 -5M7 2L12 2M6 6L10 9|Cb 0 -7 3|Ea 0 2 7 8|Sb.9 M0 -5L0 10|Cd -3 0 1|Cd 3 0 1|Cd -3 5 1|Cd 3 5 1',
    antb: '7f1d1d 450a0a fca5a5|Sb.9 M-1 0L-5 -4L-9 -3M-1 1L-6 3L-9 7M1 0L5 -4L9 -3M1 1L6 3L9 7M-1 -8L-4 -12M1 -8L4 -12|Ca 0 -6 3|Ca 0 0 2.4|Ea 0 7 3.6 4.6|Cd -1 -7 .6|Cd 1 -7 .6',
    golf: 'f8fafc cbd5e1 ef4444|Ca -1 2 7|Cb -3 0 .9|Cb 0 -1 .9|Cb 2 1.6 .9|Cb -3 4 .9|Cb 0 5 .9|Cb -1 2 .9|Sb.9 M7 9L7 -11|Fd M7 -11L12 -8L7 -5Z',
    paddle: 'dc2626 b45309 f8fafc|Fb M2 3L5 0L11 8L8 11Z|Ca -2 -3 7.4|Sb.9 M1.6 3L4.4 .2|Cd 8 -7 2',
    shuttle: 'f8fafc 94a3b8 ef4444|Fa M-7 -10L7 -10L3 4L-3 4Z|Sb.7 M-3.4 -10L-1.4 4M0 -10L0 4M3.4 -10L1.4 4M-5.8 -5L5.8 -5M-4.4 0L4.4 0|Fd M-3.4 4L3.4 4Q3.4 9 0 9Q-3.4 9 -3.4 4Z',
    bow: '92400e facc15 ef4444|Sa1.6 M-3 -11Q8 0 -3 11|Sw.6 M-3 -11L-6 0L-3 11|Sb1 M-6 0L10 0|Fd M10 -2L13 0L10 2ZM-6 -1.6L-9 -1.6L-7 0L-9 1.6L-6 1.6Z',
    pushpin: 'ef4444 b91c1c cbd5e1|Sd1.2 M0 4L0 12|Fa M-4 -11L4 -11L3 -8L3 -2L6 3L-6 3L-3 -2L-3 -8Z|Fb M-6 3L6 3L6 4.6L-6 4.6Z',
    clip: '38bdf8 0ea5e9 0369a1|Sa1.7 M-3 6L-3 -6Q-3 -10 1 -10Q5 -10 5 -6L5 5Q5 10 0 10Q-6 10 -6 5L-6 -4',
    forkspoon: 'cbd5e1 94a3b8 64748b|Sa1.8 M-5 0L-5 11M5 0L5 11|Fa M-8 -11L-7 -11L-6.6 -5L-5.6 -5L-5.4 -11L-4.6 -11L-4.4 -5L-3.4 -5L-3 -11L-2 -11L-2.4 -2Q-5 2 -7.6 -2Z|Ea 5 -6 3 5',
    teacup: 'f8fafc 3b82f6 78350f|Sa1.6 M7 -2Q12 -2 11 2Q10 5 6 4|Fa M-8 -4L8 -4Q8 5 2 6L-2 6Q-8 5 -8 -4Z|Ed 0 -4 7 1.6|Eb 0 8 9 1.8|Cb -3 1 1.1|Cb 0 2 1.1|Cb 3 1 1.1',
    snowglobe: 'e0f2fe 78350f 16a34a|Ca 0 -2 8.6|Fw M-7.4 2A8.6 8.6 0 0 0 7.4 2Z|Fd M0 -8L4 0L2 0L5 4L-5 4L-2 0L-4 0Z|Fb M-7 6L7 6L8 10.6L-8 10.6Z|Cw -5 -4 .7|Cw 5 -5 .7|Cw -3 -7 .7|Cw 6 0 .7',
    matches: 'fde8c8 dc2626 1e3a8a|Sa1.6 M-4 9L-4 -7M0 9L0 -9M4 9L4 -7|Eb -4 -8 1.4 2|Eb 0 -10 1.4 2|Eb 4 -8 1.4 2|Fd M-8 2L8 2L8 11L-8 11Z|Fw M-6 5L6 5L6 8L-6 8Z',
    trumpet: 'facc15 b45309 ef4444|Sa1.8 M-11 0L6 0|Fa M5 -1Q9 -2 11 -6L11 6Q9 2 5 1Z|Sa1.4 M-5 0Q-8 6 -3 6L3 6Q6 5 4 0|Sb1.3 M-3 -4L-3 1M0 -4L0 1M3 -4L3 1',
    drumb: 'ef4444 f8fafc facc15|Fa M-9 -3L9 -3L9 7Q0 11 -9 7Z|Eb 0 -3 9 3|Sd1 M-8 -1L-4 7L0 0L4 7L8 -1|Sb1.3 M-10 -11L-2 -4M10 -11L2 -4',
    violin: 'b45309 1c1917 fde68a|Fa M0 -4Q5 -5 5 -1Q3 1 5 3Q8 10 0 11Q-8 10 -5 3Q-3 1 -5 -1Q-5 -5 0 -4Z|Fb M-1 -12L1 -12L1 4L-1 4Z|Fd M-2.4 6L2.4 6L2.4 7.2L-2.4 7.2Z|Sb.8 M-3 2L-2.4 5M3 2L2.4 5',
    maracas: 'f97316 facc15 16a34a|Sb2 M0 0L0 11|Ea 0 -5 5.6 7|Fd M-5.4 -6.6L5.4 -6.6L5.4 -4L-5.4 -4Z|Cb 0 -9 1|Cb -2 -1.6 1|Cb 2 -1.6 1',
    hammer: '94a3b8 b45309 64748b|Fb M-1.6 -4L1.6 -4L2 12L-2 12Z|Fa M-6 -10L6 -10L9 -8L9 -4L5 -5L-6 -4Z|Fd M-9 -11L-6 -11L-6 -3L-9 -3Z',
    saw: 'cbd5e1 dc2626 f8fafc|Fa M-4 -4L12 -2L12 2L10 3L8.6 1.6L7 3L5.4 1.6L4 3.4L2.4 2L1 3.8L-1 2.4L-4 4Z|Fb M-12 -5L-4 -5L-4 6L-9 6Q-12 2 -12 -5Z|Cd -8 0 2',
    bucket: '3b82f6 1d4ed8 cbd5e1|Sd1.3 M-7 -5Q0 -15 7 -5|Fa M-8 -5L8 -5L6 10L-6 10Z|Eb 0 -5 8 2.2',
    wateringcan: '22c55e 15803d facc15|Sb1.6 M4 -5Q12 -4 7 5|Fa M-4 -5L6 -5L7 9L-5 9Z|Fa M-4 4L-11 -5L-9 -6.4L-3 0Z|Fd M-13 -4L-8 -9L-7.4 -7.4L-12 -3Z',
    sled: 'dc2626 b45309 fde68a|Sb1.6 M-10 8L8 8Q12 7 10 3|Sb1.3 M-6 8L-6 2M4 8L4 2|Fa M-9 -1L8 -1L8 2.4L-9 2.4Z|Fd M-9 -1L8 -1L8 0L-9 0Z',
    iceskate: 'f8fafc 94a3b8 38bdf8|Fa M-5 -10L2 -10L3 -2L9 1Q11 3 10 5L-6 5Z|Sb1.4 M-8 9L8 9Q12 9 11 7M-4 5L-4 9M6 5L6 9|Sd1 M-1 -7L2 -7M-1 -4L2.6 -4M0 -1L4 -1',
    flake: 'e0f2fe 7dd3fc ffffff|Sa1.5 M0 -11L0 11M-9.5 -5.5L9.5 5.5M-9.5 5.5L9.5 -5.5|Sa1.1 M-3 -9L0 -6L3 -9M-3 9L0 6L3 9M-9 -1.6L-5 -3L-6.4 -7M9 1.6L5 3L6.4 7M-9 1.6L-5 3L-6.4 7M9 -1.6L5 -3L6.4 -7|Cb 0 0 1.6',
    knight: 'f8fafc 1c1917 94a3b8|Fa M-5 7L-4 0L-9 0Q-10 -4 -4 -7L-3 -11L0 -8Q8 -6 6 7Z|Fa M-7 7L8 7L8 11L-7 11Z|Cb -2 -4 1|Sd1 M2 -6Q5 -2 4 6',
    pawn: '1c1917 57534e a8a29e|Ca 0 -7 4|Fa M-4 -3L4 -3L3 0L5 7L-5 7L-3 0Z|Fa M-7 7L7 7L7 11L-7 11Z|Cd -1.4 -8.4 1',
    domino: 'f8fafc 1c1917 ef4444|Fa M-6 -11L6 -11L6 11L-6 11Z|Sb.9 M-5 0L5 0|Cb -3 -8 1.2|Cb 3 -3 1.2|Cb 0 -5.5 1.2|Cb -3 3 1.2|Cb 3 3 1.2|Cb -3 8 1.2|Cb 3 8 1.2',
    spade: '1c1917 f8fafc ef4444|Fb M-8 -11L8 -11L8 11L-8 11Z|Fa M0 -6Q7 0 5 3Q3 5 .8 3L2 6L-2 6L-.8 3Q-3 5 -5 3Q-7 0 0 -6Z|Fd M-6.6 -9.6L-4.4 -9.6L-4.4 -7L-6.6 -7ZM6.6 9.6L4.4 9.6L4.4 7L6.6 7Z',
    kiwib: '78350f fbbf24 1c1917|Sb1 M-1 7L-2 11M3 7L3 11|Ea 2 2 8 6.4|Ca -6 -4 3.6|Fa M-8 -2L-3 2L0 -4L-5 -6Z|Fb M-9 -4L-15 0L-8.4 -2Z|Ck -6.6 -5 .7',
    giraffe: 'fbbf24 92400e 1c1917|Sb1 M-1 -9L-1 -13M2 -9L2 -13|Fa M-5 -7Q-1 -11 4 -8L5 11L-1 11L-2 -2L-8 -2Q-9 -5 -5 -7Z|Cb 2 -3 1.4|Cb 3 2 1.5|Cb 1 6 1.5|Ck -3 -6 .8|Cb -7 -3.4 .5',
    crocodile: '16a34a 166534 f8fafc|Fa M-13 1L-4 0Q-3 -4 0 -3Q8 -3 14 4Q8 4 6 5L6 8L3 8L2 5L-3 5L-3 8L-6 8L-6 4L-13 4Z|Fd M-12 1L-11 -.6L-10 .8L-9 -.8L-8 .6Z|Fb M2 -3L3 -5L4 -2.6L6 -4L7 -1.4L9 -2L10 1Z|Ck -2 -1.6 .7',
    gecko: '84cc16 facc15 365314|Sa1.6 M-3 -3L-8 -6M3 -3L8 -6M-3 3L-8 6M3 3L8 6|Fa M0 -11Q4 -9 3 -5L3 4Q3 7 5 12Q-1 11 -3 4L-3 -5Q-4 -9 0 -11Z|Cb 0 -4 1|Cb 0 0 1|Cb 0 4 1|Ck -1.6 -8 .7|Ck 1.6 -8 .7',
    batb: '3b2a55 6d28d9 facc15|Fa M0 -4Q4 -8 13 -6Q10 -2 11 3Q7 0 5 4Q2 2 0 6Q-2 2 -5 4Q-7 0 -11 3Q-10 -2 -13 -6Q-4 -8 0 -4Z|Fa M-3 -4L-3 -9L-1 -6L1 -6L3 -9L3 -4L2 1L-2 1Z|Cd -1.2 -3.6 .7|Cd 1.2 -3.6 .7',
    mouse: '94a3b8 f9a8d4 1c1917|Sb1 M8 4Q14 4 13 -3|Ea 1 3 8 5|Ca -5 -4 3.4|Cb -5 -4 1.8|Ck -5 1 .8|Cb -8 4 1',
    squirrel: 'b45309 fde68a 78350f|Fd M3 8Q13 8 11 -3Q10 -10 4 -8Q8 -4 4 1Z|Ea -1 4 4.6 6|Ca -4 -4 3.8|Fa M-7.4 -5L-6.8 -10.6L-4.4 -7.4ZM-3.6 -7.4L-1.2 -10.6L-.6 -5Z|Eb -2 5 2.2 4|Ck -5 -4.4 .7',
    lobster: 'dc2626 991b1b fca5a5|Sa1.4 M-3 -2L-7 -5M3 -2L7 -5|Fa M-7 -4Q-12 -6 -9 -12L-7 -8L-5 -11Q-3 -6 -7 -4ZM7 -4Q12 -6 9 -12L7 -8L5 -11Q3 -6 7 -4Z|Ea 0 0 3.6 6|Fa M-3 5L3 5L2 9L5 12L-5 12L-2 9Z|Sb.8 M-3 2L3 2M-3 4.6L3 4.6|Ck -1.2 -4 .6|Ck 1.2 -4 .6',
    jellyb: 'c084fc f0abfc f8fafc|Sb1.2 M-5 1Q-7 5 -4 8Q-3 10 -5 12M0 1Q-2 5 1 8Q2 10 0 12M5 1Q3 5 6 8Q7 10 5 12|Fa M-8 1Q-8 -10 0 -10Q8 -10 8 1Q6 3 4 1Q2 3 0 1Q-2 3 -4 1Q-6 3 -8 1Z|Ed -3 -5 1.8 2.6 .4',
    clownfish: 'f97316 f8fafc 1c1917|Fa M7 0L13 -6L12 0L13 6Z|Ea -1 0 9 5.6|Fb M-4 -5.2L-1.6 -5.6L-1.6 5.6L-4 5.2ZM3 -5L5 -4.2L5 4.2L3 5Z|Ck -7 -1 .9',
    waffle: 'd97706 fbbf24 fef3c7|Ca 0 0 10|Sb1.2 M-9 -4L9 -4M-10 0L10 0M-9 4L9 4M-4 -9L-4 9M0 -10L0 10M4 -9L4 9|Fd M-2.4 -2.4L2.4 -2.4L2.4 2.4L-2.4 2.4Z',
    toaster: '38bdf8 f8fafc b45309|Fd M-6 -10Q-6 -12 -3 -12L3 -12Q6 -12 6 -10L6 -3L-6 -3Z|Fa M-10 -2Q-10 -5 -7 -5L7 -5Q10 -5 10 -2L10 8L-10 8Z|Fb M-7 -2L7 -2L7 0L-7 0Z|Cb 6 4 1.4|Fb M-8 8L-5 8L-5 10L-8 10ZM8 8L5 8L5 10L8 10Z',
    kettle: 'ef4444 1c1917 fecaca|Sb1.6 M-5 -6Q0 -14 5 -6|Fa M-6 -6L6 -6Q9 0 8 9L-8 9Q-9 0 -6 -6Z|Fa M7 -1L13 -6L13 -3L8 4Z|Cb 0 -7 1.2|Ed -4 0 1.2 3 .2',
    fryingpan: '1c1917 f8fafc facc15|Fa M5 5L8 3L13 10L10 12Z|Ca -2 -2 9|Cb -3 -2 5|Eb 0 0 4 3|Cd -3 -2.4 2.2',
    ketchup: 'dc2626 f8fafc 16a34a|Fd M-1.4 -13L1.4 -13L2 -9L-2 -9Z|Fa M-2 -9L2 -9L5 -5L5 11L-5 11L-5 -5Z|Fb M-5 -1L5 -1L5 6L-5 6Z|Ca 0 2.6 2',
    piece: 'd97706 dc2626 fde68a|Fb M-9 -3L9 -3L0 5Z|Fa M-10 -6Q0 -10 10 -6L9 -3L-9 -3Z|Fa M-9 -3L0 5L9 -3L9 1L0 10L-9 1Z|Sd.9 M-5 -6L-4 -4M0 -7L0 -4.6M5 -6L4 -4',
    bacon: 'dc2626 fecaca 991b1b|Fa M-12 -4Q-8 -8 -4 -4Q0 0 4 -4Q8 -8 12 -4L12 4Q8 0 4 4Q0 8 -4 4Q-8 0 -12 4Z|Sb1.7 M-12 -1Q-8 -5 -4 -1Q0 3 4 -1Q8 -5 12 -1|Sd.8 M-12 2Q-8 -2 -4 2Q0 6 4 2Q8 -2 12 2',
    peach: 'fb923c 16a34a f43f5e|Fb M1 -8Q5 -13 10 -9Q6 -5 1 -7Z|Ca -2 1 8|Ca 3 1 7.4|Sd1.1 M0 -7Q4 0 0 8|Sb1.2 M0 -7L1 -11',
    mailbox: '3b82f6 1d4ed8 ef4444|Fb M-1.6 4L1.6 4L1.6 12L-1.6 12Z|Fa M-10 4L-10 -3Q-10 -8 -5 -8L6 -8Q10 -8 10 -3L10 4Z|Fb M-10 4L-10 -3Q-10 -8 -6 -8Q-2 -8 -2 -3L-2 4Z|Fd M4 -4L6 -4L6 -13L11 -13L11 -10L6 -10Z',
    envelope: 'f8fafc cbd5e1 ef4444|Fa M-11 -7L11 -7L11 7L-11 7Z|Sb1.1 M-11 -7L0 2L11 -7M-11 7L-3 -.6M11 7L3 -.6|Cd 0 2 2',
    ticket: 'facc15 b45309 dc2626|Fa M-12 -6L12 -6L12 -2A2 2 0 0 0 12 2L12 6L-12 6L-12 2A2 2 0 0 0 -12 -2Z|Sb.9 M5 -5L5 -3M5 -1L5 1M5 3L5 5|Fd M-3 -4L-1.8 -1.4L1 -1.2L-1.2 .6L-.4 3.4L-3 1.8L-5.6 3.4L-4.8 .6L-7 -1.2L-4.2 -1.4Z',
    clapper: '1c1917 f8fafc 64748b|Fa M-10 -3L10 -3L10 9L-10 9Z|Fb M-10 -5L9 -11L10 -8L-9 -2Z|Fa M-7 -6L-4 -7L-2 -4.4L-5 -3.4ZM-1 -7.8L2 -8.8L4 -6.2L1 -5.2ZM5 -9.6L8 -10.6L9.4 -8L7 -7.2Z|Sb.9 M-7 1L7 1M-7 5L2 5',
    turbine: 'f8fafc cbd5e1 38bdf8|Fb M-1 -2L1 -2L1.8 12L-1.8 12Z|Fa M0 -4L-2 -13L1 -13ZM1 -2L10 2L8 4.6ZM-1 -2L-8 4.6L-10 2Z|Cd 0 -3 1.6',
    barn: 'dc2626 f8fafc 7f1d1d|Fa M-9 10L-9 -2L-6 -8L0 -11L6 -8L9 -2L9 10Z|Fd M-4 10L-4 1L4 1L4 10Z|Sb1.1 M-4 1L4 10M4 1L-4 10M-4 1L4 1L4 10L-4 10Z|Fb M-2 -6L2 -6L2 -3L-2 -3Z',
    ferris: '7c3aed facc15 f43f5e|Sb1.2 M0 0L-6 12M0 0L6 12|Sa1.2 M0 -9A9 9 0 1 0 .1 -9M0 -9L0 9M-9 0L9 0M-6.4 -6.4L6.4 6.4M6.4 -6.4L-6.4 6.4|Cd 0 -9 1.8|Cd 0 9 1.8|Cb 9 0 1.8|Cb -9 0 1.8|Cd 6.4 -6.4 1.8|Cd -6.4 6.4 1.8|Cb -6.4 -6.4 1.8|Cb 6.4 6.4 1.8',
    featherb: '0ea5e9 0369a1 f8fafc|Fa M7 -12Q10 -2 2 5L-3 7Q-8 0 0 -7Z|Sd1 M5 -9L-7 12|Sb.8 M4 -4L8 -4M1 0L6 1M0 -3L-1 -6',
    candle: 'f8fafc fb923c cbd5e1|Fb M0 -13Q4 -8 0 -5Q-4 -8 0 -13Z|Fa M-3 -4L3 -4L3 8L-3 8Z|Fd M-3 -4L-1 -4L-1 1Q-2 2.4 -3 1Z|Fd M-7 8L7 8L6 11L-6 11Z',
    chefhat: 'f8fafc cbd5e1 ef4444|Fa M-6 2Q-12 0 -9 -6Q-6 -9 -4 -7Q0 -13 4 -7Q6 -9 9 -6Q12 0 6 2L6 9L-6 9Z|Fd M-6 5L6 5L6 7L-6 7Z|Sb.9 M-3 -2L-3 3M0 -3L0 3M3 -2L3 3',
    glassesb: '1c1917 38bdf8 f8fafc|Sa1.5 M-2.6 -1Q0 -3 2.6 -1M-11 -2L-13 -5M11 -2L13 -5|Ca -6.6 0 5|Ca 6.6 0 5|Cb -6.6 0 3.4|Cb 6.6 0 3.4|Sd.8 M-8 1L-6 -1.6M5 1L7 -1.6',
    scissors: 'ef4444 cbd5e1 991b1b|Fb M-1 1L5 -12L7 -11L2 3ZM1 1L-5 -12L-7 -11L-2 3Z|Sa1.8 M-1 2Q-9 2 -8 8Q-5 12 -2 8ZM1 2Q9 2 8 8Q5 12 2 8Z|Cd 0 1 .9',
    buttonb: 'f43f5e be123c fecdd3|Ca 0 0 9.6|Cb 0 0 7.4|Ca 0 0 6.6|Cb -2.2 -2.2 1.3|Cb 2.2 -2.2 1.3|Cb -2.2 2.2 1.3|Cb 2.2 2.2 1.3|Sd.8 M-7 -5Q-4 -8.4 0 -8.6',
    yarn: 'a855f7 7e22ce e9d5ff|Sa1.2 M6 6Q12 10 13 4|Ca 0 0 9|Sb1 M-8 -3Q0 -8 7 -5M-9 1Q0 -5 9 -1M-7 5Q-1 0 8 3|Sd1 M-4 -8Q-7 0 -3 8M0 -9Q-3 0 1 9',
    mitten: 'dc2626 f8fafc 991b1b|Fa M-5 5L-6 -5Q-5 -11 0 -11Q5 -11 5 -4Q9 -6 10 -2Q9 2 5 5Z|Fb M-6 5L6 5L6 10L-6 10Z|Sd1 M-4 -3L-2 -5L0 -3L2 -5L4 -3',
  };
  const parts = new Map(); /** one of them, at x, y, r in size, turned by a. p: its colours by role (null: its own), alt: another main colour */
  const sprites = [], sprite = (n, z) => { const c = sprites[n] || (sprites[n] = document.createElement('canvas')); if (c.width !== z) c.width = c.height = z; const q = c.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.clearRect(0, 0, z, z); return [c, q]; };
  function parted(g, T, K2, ink) {
    g.lineJoin = 'round'; g.lineCap = 'round'; T.l.forEach((s) => { const c = K2[s.c]; if (s.t === 'S') { g.strokeStyle = c; g.lineWidth = s.w; g.stroke(s.p); return; } if (s.t !== 'F') { g.beginPath(); if (s.t === 'C') g.arc(s.n[0], s.n[1], s.n[2], 0, TAU); else g.ellipse(s.n[0], s.n[1], s.n[2], s.n[3], s.n[4] || 0, 0, TAU); }
      g.fillStyle = c; if (s.t === 'F') g.fill(s.p); else g.fill(); if (ink) { g.strokeStyle = mix(c, lumi(c) < 0.07 ? '#ffffff' : '#05070c', 0.42); g.lineWidth = 0.34; if (s.t === 'F') g.stroke(s.p); else g.stroke(); } });
  }
  function thing(g, C, name, x, y, r, a, p, real, alt, flat) {
    let T = parts.get(name); if (!T) { const l = THINGS[name].split('|'); T = { own: l[0].split(' ').map((c) => '#' + c), l: l.slice(1).map((s) => { const m = /^([FSCE])([abdwk])([\d.]*)\s*(.*)$/.exec(s), t = m[1]; return t === 'F' || t === 'S' ? { t, c: m[2], w: +m[3] || 1, p: new global.Path2D(m[4]) } : { t, c: m[2], n: (m[3] + ' ' + m[4]).trim().split(' ').map(Number) }; }) }; parts.set(name, T); }
    const q = p ? [0, 1, 2].map((i) => C[p[i % p.length]]) : T.own, K2 = { a: alt ? C[alt] || alt : q[0], b: q[1], d: q[2], w: p && !real ? C.white : '#ffffff', k: p && !real ? C.black : '#0b0e15' };
    if (!flat) { // drawn on its own first: ink lines between the parts, light from the front above, a gloss and an outline like a sticker's
      const m = g.getTransform(), k = Math.hypot(m.a, m.b) || 1, Z = Math.max(24, Math.min(520, Math.ceil(r * 2.9 * k))), [c, q0] = sprite(0, Z), [e, z] = sprite(1, Z), u = Z / (r * 2.9), md = lumi(K2.a) > 0.5; q0.save(); q0.translate(Z / 2, Z / 2); q0.scale(u, u); q0.rotate(a); q0.scale(r / 10, r / 10); parted(q0, T, K2, true);
      q0.restore(); q0.globalCompositeOperation = 'source-atop'; const f = q0.createLinearGradient(Z * 0.78, Z * 0.2, Z * 0.22, Z * 0.8); f.addColorStop(0, 'rgba(255,255,255,.42)'); f.addColorStop(0.42, 'rgba(255,255,255,0)'); f.addColorStop(0.6, 'rgba(6,8,20,0)'); f.addColorStop(1, 'rgba(6,8,20,.46)'); q0.fillStyle = f; q0.fillRect(0, 0, Z, Z);
      q0.fillStyle = 'rgba(255,255,255,.2)'; q0.beginPath(); q0.ellipse(Z * 0.66, Z * 0.3, Z * 0.3, Z * 0.16, -0.7, 0, TAU); q0.fill(); q0.fillStyle = 'rgba(6,8,20,.16)'; for (let i = 0; i < 26; i++) { const t = i * 2.39996, d = Math.sqrt(i / 26) * Z * 0.4; q0.fillRect(Z / 2 + Math.cos(t) * d, Z / 2 + Math.sin(t) * d, Math.max(1, Z * 0.012), Math.max(1, Z * 0.012)); }
      z.drawImage(c, 0, 0); z.globalCompositeOperation = 'source-in'; z.fillStyle = md ? '#10131d' : '#f7f8fb'; z.fillRect(0, 0, Z, Z); const S2 = r * 2.9, o1 = Math.min(0.62, 0.16 + r * 0.03); g.save(); for (let i = 0; i < 8; i++) { const t = i * TAU / 8; g.drawImage(e, x - S2 / 2 + Math.cos(t) * o1, y - S2 / 2 + Math.sin(t) * o1, S2, S2); } g.drawImage(c, x - S2 / 2, y - S2 / 2, S2, S2); g.restore(); return;
    }
    g.save(); g.translate(x, y); g.rotate(a); g.scale(r / 10, r / 10); parted(g, T, K2); g.restore(); return;
  }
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
  /* ---- 36 plain, bold patterns more ---- */
  const rub = (g, f) => { g.save(); g.globalCompositeOperation = 'destination-out'; f(); g.restore(); };
  Object.assign(K, {
    hoops(g, v, C, o) { let x = o.x == null ? 6 : o.x; for (let i = 0; i < o.n; i++) { const w = o.w * Math.pow(o.g || 1.25, i); box(g, x, -4, w, v.H + 8, cl(C, o, i)); x += w + (o.gap || 5) * Math.pow(o.gg || 1, i); } },
    wavecut(g, v, C, o) { twin(g, v, (q, H) => { o.c.forEach((_, i) => { const p = [[L, H + 5]]; for (let x = L; x <= E; x += 3) p.push([x, H * ((o.y || 0.5) + i * (o.gap || 0.14)) + Math.sin(x * (o.f || 0.05) + i * (o.ph || 0)) * (o.a || 5)]); p.push([E, H + 5]); poly(q, p, cl(C, o, i)); }); }); },
    zigcut(g, v, C, o) { twin(g, v, (q, H) => { o.c.forEach((_, i) => { const p = [[L, H + 5]], y = H * ((o.y || 0.45) + i * (o.gap || 0.16)); for (let x = L; x <= E + o.r; x += o.r) p.push([x, y + (o.a || o.r * 0.6)], [x + o.r / 2, y]); p.push([E + 9, H + 5]); poly(q, p, cl(C, o, i)); }); }); },
    polka(g, v, C, o) { const s = o.r * 4.2; for (let i = 0, x = L; x < E + s; i++, x += s * 0.5) rows(v, s, (y, j) => { const u = o.grow ? 0.35 + 0.85 * clamp01((o.grow > 0 ? x : 190 - x) / 190) : 1; disc(g, x, y + (i % 2) * s / 2, o.r * u * (o.alt && i % 2 ? o.alt : 1), cl(C, o, i + (o.c.length > 2 ? j : 0))); }); },
    moons(g, v, C, o) { const r = o.r, f = (y) => { for (let i = 0, x = 6; x < 205; i++, x += r * 2.5) { const p = (i % 8) / 8, lit = p <= 0.5 ? 1 : -1, w = Math.cos(p * TAU) * r; if (p) { g.beginPath(); g.arc(x, y, r, -Math.PI / 2, Math.PI / 2, lit < 0); g.ellipse(x, y, Math.abs(w), r, 0, Math.PI / 2, -Math.PI / 2, (w > 0) === (lit > 0)); g.closePath(); g.fillStyle = cl(C, o, 0); g.fill(); } if (o.c[1]) ring(g, x, y, r * 1.14, cl(C, o, 1), 0.7); } }; if (v.top) [-r * 1.5, r * 1.5].forEach((d) => f(v.mid + d * (o.two ? 2 : 1))); else f(36); },
    arcs(g, v, C, o) { const n = o.c.length, f = (x, y, r, a) => { for (let i = 0; i < n; i++) { g.beginPath(); g.arc(x, y, r * (1 - i / n * 0.78), a, a + Math.PI); g.strokeStyle = cl(C, o, i); g.lineWidth = r * 0.62 / n * (o.w || 1); g.stroke(); } }; if (o.one) { if (v.top) { f(136, v.mid, 40, -Math.PI / 2); f(48, v.mid, 40, -Math.PI / 2); } else f(97, 55, 42, Math.PI); return; } const s = o.r * 2.15; for (let i = 0, x = L; x < E + s; i++, x += v.top ? s * 0.62 : s) rows(v, v.top ? s : s * 0.62, (y, j) => f(x + (v.top ? 0 : (j % 2) * s / 2), y + (v.top ? (i % 2) * s / 2 : 0), o.r, v.top ? -Math.PI / 2 : Math.PI)); },
    fold(g, v, C, o) { const s = o.r, h = o.h || s * 0.8, f = (y) => { for (let i = 0, x = L; x < E; i++, x += s) { const u = i % 2; poly(g, [[x, y + (u ? h : 0)], [x + s, y + (u ? 0 : h)], [x + s, y + (u ? 0 : h) + o.w], [x, y + (u ? h : 0) + o.w]], cl(C, o, u)); } }; if (v.top) (o.n === 1 ? [v.mid - h / 2 - o.w / 2] : [10, HT - 10 - h - o.w]).forEach(f); else { f(o.n === 1 ? 26 : 32); } },
    links(g, v, C, o) { const r = o.r, f = (y) => { for (let i = 0, x = L; x < E + r; i++, x += r * 1.3) { rub(g, () => ring(g, x, y, r, '#000', o.w + 2.4)); ring(g, x, y, r, cl(C, o, i), o.w); } }; if (v.top) (o.n === 1 ? [v.mid] : [v.mid - r * 1.5, v.mid + r * 1.5]).forEach(f); else f(36); },
    ridge(g, v, C, o) { twin(g, v, (q, H) => { for (let k = 0; k < o.n; k++) { const T = rng((o.s || 1) + k * 5), p = []; for (let x = L; x <= E + 12; x += o.r) p.push([x + T() * o.r * 0.4, H * (0.16 + k / o.n * 0.84) + (p.length % 2 ? -1 : 1) * (3 + T() * (o.a || 8))]); line(q, p, cl(C, o, k), o.w, 'round'); } }); },
    bigarrow(g, v, C, o) { const f = (x, y, s, c) => poly(g, [[x + 46 * s, y], [x + 8 * s, y - 27 * s], [x + 8 * s, y - 11 * s], [x - 90 * s, y - 11 * s], [x - 90 * s, y + 11 * s], [x + 8 * s, y + 11 * s], [x + 8 * s, y + 27 * s]], c), y = v.top ? v.mid : 32, z = v.top ? 1.5 : 1; if (o.c[1]) f(118 + (o.d || 6), y, z * 1.1, cl(C, o, 1)); f(118, y, z * 0.92, cl(C, o, 0)); },
    saltire(g, v, C, o) { const x = v.top ? 118 : 97, y = v.H / 2, w = o.w, t = v.top ? 1 : 0.72; [[1, 1], [1, -1]].forEach(([a, b]) => { if (o.c[1]) line(g, [[x - a * 220, y - b * 220 * t], [x + a * 220, y + b * 220 * t]], cl(C, o, 1), w * 1.7); }); [[1, 1], [1, -1]].forEach(([a, b]) => line(g, [[x - a * 220, y - b * 220 * t], [x + a * 220, y + b * 220 * t]], cl(C, o, 0), w)); },
    eclipse(g, v, C, o) { hubs(v).forEach(([x, y, r0]) => { const r = r0 * (o.r || 0.95); disc(g, x, y, r, cl(C, o, 0)); rub(g, () => disc(g, x + r * (o.d || 0.36), y - r * (o.d || 0.36) * 0.6, r * (o.k || 0.84), '#000')); if (o.c[1]) disc(g, x + r * (o.d || 0.36), y - r * (o.d || 0.36) * 0.6, r * (o.in || 0.3), cl(C, o, 1)); }); },
    prism(g, v, C, o) { const x = v.top ? 92 : 84, y = v.top ? v.mid : 34, r = v.top ? 24 : 17, n = o.c.length - 1; line(g, [[L, y + r * 0.9], [x - r * 0.4, y + r * 0.1]], cl(C, o, 0), 2); for (let i = 0; i < n; i++) { const a = (i / n - 0.5) * (v.top ? 74 : 46), b = ((i + 1) / n - 0.5) * (v.top ? 74 : 46); poly(g, [[x + r * 0.35, y + (i / n - 0.5) * r * 0.5], [E, y + a], [E, y + b + 0.2], [x + r * 0.35, y + ((i + 1) / n - 0.5) * r * 0.5]], cl(C, o, i + 1)); } const p = ngon(x, y + r * 0.12, r, 3, -Math.PI / 2); rub(g, () => poly(g, p, '#000')); line(g, p.concat([p[0], p[1]]), cl(C, o, 0), 2.6); },
    pills(g, v, C, o, R) { const s = o.r * 2.1; for (let i = 0, x = L - 20; x < E + 20; i++, x += s) { let y = -R() * 40; while (y < v.H + 10) { const l = o.r * (1.5 + R() * 4); const k = o.k == null ? 0.5 : o.k; if (R() < (o.fill || 0.75)) line(g, [[x + y * k, y], [x + (y + l) * k, y + l]], cl(C, o, Math.floor(R() * 9)), o.r, 'round'); y += l + o.r * 2.2; } } },
    labyr(g, v, C, o) { hubs(v).forEach(([x, y, r]) => { const T = rng(o.s || 2); for (let i = 0; i < o.n; i++) { const q = r * (1.15 - i / o.n), a = T() * TAU; g.beginPath(); g.arc(x, y, q, a, a + TAU * (0.72 + T() * 0.18)); g.strokeStyle = cl(C, o, i); g.lineWidth = o.w; g.lineCap = 'round'; g.stroke(); } disc(g, x, y, o.w * 0.8, cl(C, o, 1)); }); },
    pinwheel(g, v, C, o) { const s = o.r; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y, j) => { if (o.alt && (i + j) % 2) return; const c = [x + s / 2, y + s / 2], h = s / 2; [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]].forEach(([a, b, d, e], q) => { const A = [x + a * s, y + b * s], B = [(x + a * s + x + d * s) / 2, (y + b * s + y + e * s) / 2]; poly(g, [c, A, B], cl(C, o, q)); }); void h; }); },
    bowtie(g, v, C, o) { const s = o.r; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y, j) => { const c = cl(C, o, i + j); if ((i + j) % 2) { poly(g, [[x, y], [x + s, y], [x + s / 2, y + s / 2]], c); poly(g, [[x, y + s], [x + s, y + s], [x + s / 2, y + s / 2]], c); } else { poly(g, [[x, y], [x, y + s], [x + s / 2, y + s / 2]], c); poly(g, [[x + s, y], [x + s, y + s], [x + s / 2, y + s / 2]], c); } }); },
    tears(g, v, C, o) { const s = o.r * 2.3; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y0, j) => { const y = y0 + (i % 2) * s / 2, u = (i + j) % 2 ? 1 : -1; g.beginPath(); g.moveTo(x + u * o.r * 1.25, y); g.bezierCurveTo(x + u * o.r * 0.4, y - o.r * 0.25, x, y - o.r * 0.8, x - u * o.r * 0.45, y - o.r * 0.7); g.arc(x - u * o.r * 0.45, y, o.r * 0.7, u > 0 ? -Math.PI / 2 : -Math.PI / 2, Math.PI / 2, u > 0); g.bezierCurveTo(x, y + o.r * 0.8, x + u * o.r * 0.4, y + o.r * 0.25, x + u * o.r * 1.25, y); g.fillStyle = cl(C, o, i + j); g.fill(); }); },
    torn(g, v, C, o) { const T = rng(o.s || 5), n = v.H / 3, e = [...Array(Math.ceil(n) + 4)].map((_, i) => (o.x || 96) + (T() - 0.5) * 9 + Math.sin(i * 0.5) * 5), f = (d, c, m) => { const p = [[m ? E : L, -6]]; e.forEach((x, i) => p.push([x + d, -6 + i * 3.4])); p.push([m ? E : L, v.H + 8]); poly(g, p, c); }; f(o.front ? -(o.w || 6) : o.w || 6, cl(C, o, 1), o.front); f(0, cl(C, o, 0), o.front); },
    cloudbank(g, v, C, o) { twin(g, v, (q, H) => { o.c.forEach((_, k) => { const T = rng((o.s || 3) + k), y = H * ((o.y || 0.5) + k * 0.2), c = cl(C, o, k); for (let x = L; x < E;) { const r = o.r * (0.6 + T() * 0.7); disc(q, x, y + o.r * 0.7, r, c); x += r * 1.15; } box(q, L, y + o.r * 0.7, W + 60, H, c); }); }); },
    grass(g, v, C, o, R) { twin(g, v, (q, H) => { const T = rng(o.s || 4); for (let i = 0; i < o.n; i++) { const x = L + i / o.n * 262 + T() * 3, h = H * (o.h || 0.5) * (0.45 + T() * 0.6), b = (T() - 0.4) * h * 0.7, w = o.w * (0.7 + T() * 0.6); q.beginPath(); q.moveTo(x - w, H + 3); q.quadraticCurveTo(x - w * 0.4 + b * 0.2, H - h * 0.6, x + b, H - h); q.quadraticCurveTo(x + w * 0.8 + b * 0.2, H - h * 0.5, x + w, H + 3); q.closePath(); q.fillStyle = cl(C, o, i); q.fill(); } }); },
    graph(g, v, C, o, R) { const s = o.r; for (let x = L; x < E; x += s) line(g, [[x, -4], [x, v.H + 4]], cl(C, o, 0), o.w || 0.7); rows(v, s, (y) => { line(g, [[L, y], [E, y]], cl(C, o, 0), o.w || 0.7); for (let x = L; x < E; x += s) if (R() < (o.k || 0.12)) box(g, x, y, s, s, cl(C, o, 1 + Math.floor(R() * (o.c.length - 1)))); }); },
    diamonds(g, v, C, o) { const s = o.r, f = (y) => { for (let x = L; x < E + s * 2; x += s * 2 + (o.gap || 0)) for (let i = 0; i < o.c.length; i++) { const q = s * (1 - i / o.c.length); poly(g, [[x - q, y], [x, y - q * (o.h || 1)], [x + q, y], [x, y + q * (o.h || 1)]], cl(C, o, i)); } }; if (v.top) (o.n === 2 ? [v.mid - 28, v.mid + 28] : [v.mid]).forEach(f); else f(35); },
    pitchlines(g, v, C, o) { const c = cl(C, o, 0), w = o.w, R4 = (x, y, a, b) => { g.strokeStyle = c; g.lineWidth = w; g.strokeRect(x, y, a, b); }; if (o.c[1]) for (let i = 0, x = L; x < E; i++, x += 20) if (i % 2) box(g, x, -4, 20, v.H + 8, cl(C, o, 1)); if (v.top) { R4(8, 9, 184, HT - 18); line(g, [[100, 9], [100, HT - 9]], c, w); ring(g, 100, v.mid, 19, c, w); R4(8, v.mid - 24, 28, 48); R4(164, v.mid - 24, 28, 48); R4(8, v.mid - 11, 11, 22); R4(181, v.mid - 11, 11, 22); disc(g, 146, v.mid, w, c); disc(g, 54, v.mid, w, c); } else { line(g, [[97, -4], [97, HS + 4]], c, w); ring(g, 97, 32, 18, c, w); disc(g, 97, 32, w * 1.2, c); line(g, [[L, 58], [E, 58]], c, w); } },
    signal(g, v, C, o) { const s = o.r * 2.4; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y0) => { const y = y0 + (i % 2) * s / 2, a = o.a == null ? -Math.PI / 4 : o.a; disc(g, x, y, o.r * 0.13, cl(C, o, 1)); [0.4, 0.7, 1].forEach((k) => { g.beginPath(); g.arc(x, y, o.r * k, a - 0.75, a + 0.75); g.strokeStyle = cl(C, o, 0); g.lineWidth = o.r * 0.14; g.lineCap = 'round'; g.stroke(); }); }); },
    tracks(g, v, C, o) { const f = (y0, ph) => { for (let i = 0, x = L; x < E; i++, x += o.r * 1.35) { const q = (z) => y0 + Math.sin(z * 0.028 + ph) * (o.w || 7), a = Math.atan(q(x + 1) - q(x)); thing(g, C, o.m, x, q(x) + (i % 2 ? 1 : -1) * o.r * 0.62, o.r, a + Math.PI / 2, o.c, o.fx, null, true); } }; if (v.top) { f(v.mid - 24, 0); f(v.mid + 24, 2); } else f(34, 1); },
    bigspiral(g, v, C, o) { hubs(v).forEach(([x, y, r]) => { const p = []; for (let t = 0; t < o.n * TAU; t += 0.12) { const q = t / (o.n * TAU) * r * (o.r || 1.25); p.push([x + Math.cos(t) * q, y + Math.sin(t) * q]); } line(g, p, cl(C, o, 0), o.w, 'round'); }); },
    strings(g, v, C, o) { twin(g, v, (q, H) => { const n = o.n; for (let i = 0; i <= n; i++) { const t = i / n; line(q, [[L + 250 * t, H + 2], [E - 4, H * (1 - t) - 2]], cl(C, o, 0), o.w); if (o.c[1]) line(q, [[L + 4, H * t], [L + 250 * t, -2]], cl(C, o, 1), o.w); } }); },
    blinds(g, v, C, o) { twin(g, v, (q, H) => { let y = 0; for (let i = 0; y < H + 3; i++) { const w = o.r * (0.25 + i / o.n * 1.1); box(q, L, y, W + 60, w, cl(C, o, i)); y += w + o.r * (0.9 - i / o.n * 0.6); } }); },
    orbits(g, v, C, o) { hubs(v).forEach(([x, y, r]) => { for (let i = 0; i < o.n; i++) { g.save(); g.translate(x, y); g.rotate(i * Math.PI / o.n); g.beginPath(); g.ellipse(0, 0, r * 1.18, r * (o.k || 0.42), 0, 0, TAU); g.strokeStyle = cl(C, o, i); g.lineWidth = o.w; g.stroke(); g.restore(); } }); },
    scallops(g, v, C, o) { twin(g, v, (q, H) => { const s = o.r; for (let k = o.c.length - 1; k >= 0; k--) { const y = k * s * 0.8 + s * 0.2, c = cl(C, o, k); box(q, L, -5, W + 60, y + 5, c); for (let x = L + (k % 2) * s; x < E + s; x += s * 2) disc(q, x, y, s, c); } }); },
    tally(g, v, C, o, R) { const s = o.r; for (let i = 0, x = L; x < E; i++, x += s * 2.1) rows(v, s * 1.7, (y0) => { const y = y0 + (i % 2) * s * 0.5, c = cl(C, o, i); for (let q = 0; q < 4; q++) line(g, [[x + q * s * 0.36, y], [x + q * s * 0.36 + (R() - 0.5) * 1.2, y + s]], c, o.w, 'round'); line(g, [[x - s * 0.24, y + s * 0.82], [x + s * 1.32, y + s * 0.18]], cl(C, o, i + 1), o.w, 'round'); }); },
    plusfade(g, v, C, o) { const s = o.r * 2.2; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y0) => { const y = y0 + (i % 2) * s / 2, u = clamp01((o.rear ? 200 - x : x + 5) / 185) * o.r; if (u < 0.6) return; box(g, x - u, y - u * 0.3, u * 2, u * 0.6, cl(C, o, i)); box(g, x - u * 0.3, y - u, u * 0.6, u * 2, cl(C, o, i)); }); },
    slats(g, v, C, o) { let x = o.x || -30; for (let i = 0; i < o.n; i++) { const w = o.w * (1 - i / o.n * 0.9); K.slabs(g, v, C, { b: [[x, w, o.c[i % o.c.length], o.d == null ? 30 : o.d]] }); x += o.w * 1.25; } },
    targets(g, v, C, o) { const s = o.r * 2.25; for (let i = 0, x = L; x < E + s; i++, x += s * 0.88) rows(v, s, (y) => { const n = o.c.length; for (let k = 0; k < n; k++) disc(g, x, y + (i % 2) * s / 2, o.r * (1 - k / n), cl(C, o, k)); }); },
    pennants(g, v, C, o) { const s = o.r, f = (y0) => { const q = (x) => y0 + 4 * Math.cos((x % 66) / 66 * TAU); for (let i = 0, x = L; x < E; i++, x += s * 1.12) poly(g, [[x, q(x)], [x + s, q(x + s)], [x + s / 2, q(x + s / 2) + s * 1.2]], cl(C, o, i)); const p = []; for (let x = L; x < E; x += 3) p.push([x, q(x)]); line(g, p, cl(C, o, 0), 0.8); }; if (v.top) [14, 44, 74].forEach(f); else [10, 34].forEach(f); },
  });
  /* ---- Time Travel (a look for every era, from the 1920s to the future), and ten more plain patterns ---- */
  Object.assign(K, {
    setback(g, v, C, o) { twin(g, v, (q, H) => { const s = o.r; for (let i = 0, x = L; x < E + s; i++, x += s * 1.15) { const T = [1, 0.62, 0.84][i % 3]; for (let k = 0; k < 4; k++) { const w = s * (1 - k * 0.24), h = H * T * (0.34 + k * 0.17); box(q, x + (s - w) / 2, H - h, w, h + 3, cl(C, o, k)); } line(q, [[x + s / 2, H - H * T * 0.85], [x + s / 2, H - H * T * 0.99]], cl(C, o, 0), 1); } }); },
    fanburst(g, v, C, o) { twin(g, v, (q, H) => { const n = o.n; [[o.x == null ? 100 : o.x, H + 2]].concat(o.two ? [[-10, H + 2], [210, H + 2]] : []).forEach(([x, y]) => { for (let i = 0; i < n; i++) { const a = Math.PI + (i + 0.12) / n * Math.PI, b = Math.PI + (i + 0.88) / n * Math.PI, r = H * (o.r || 0.95) * (i % 2 ? 1 : 0.82); poly(q, [[x, y], [x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r], [x + Math.cos(b) * r * 1.5, y + Math.sin(b) * r]], cl(C, o, i)); } q.beginPath(); q.ellipse(x, y, H * 0.3, H * 0.2, 0, Math.PI, 0); q.fillStyle = cl(C, o, o.c.length - 1); q.fill(); }); }); },
    boomerang(g, v, C, o, R) { places(v, R, o.n, o.r, 1).forEach(([x, y, r], i) => { g.save(); g.translate(x, y); g.rotate(R() * TAU); g.beginPath(); g.moveTo(-r * 0.95, -r * 0.6); g.quadraticCurveTo(0, r * 1.05, r * 0.95, -r * 0.6); g.strokeStyle = cl(C, o, i); g.lineWidth = r * 0.46; g.lineCap = 'round'; g.stroke(); g.restore(); }); },
    sputnik(g, v, C, o, R) { places(v, R, o.n, o.r, 1.5).forEach(([x, y, r], i) => { const a0 = R() * TAU; for (let q = 0; q < 8; q++) { const a = a0 + q * TAU / 8, l = r * (q % 2 ? 0.68 : 1); line(g, [[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], cl(C, o, i), r * 0.09, 'round'); disc(g, x + Math.cos(a) * l, y + Math.sin(a) * l, r * 0.14, cl(C, o, i + 1)); } disc(g, x, y, r * 0.2, cl(C, o, i)); }); },
    tailfin(g, v, C, o) { twin(g, v, (q, H) => { const y = v.top ? H * 0.42 : H * 0.5; poly(q, [[L, y - H * 0.3], [20, y - H * 0.16], [170, y + H * 0.02], [20, y + H * 0.14], [L, y + H * 0.22]], cl(C, o, 0)); if (o.c[1]) poly(q, [[L, y - H * 0.16], [18, y - H * 0.08], [120, y + H * 0.01], [18, y + H * 0.06], [L, y + H * 0.1]], cl(C, o, 1)); line(q, [[170, y + H * 0.02], [E, y + H * 0.04]], cl(C, o, 0), 1.2); }); },
    daisies(g, v, C, o, R) { const f = (x, y, r, i) => { const n = o.p || 8, a0 = R(); for (let q = 0; q < n; q++) { g.save(); g.translate(x, y); g.rotate(a0 + q * TAU / n); g.beginPath(); g.ellipse(r * 0.6, 0, r * 0.42, r * 0.24, 0, 0, TAU); g.fillStyle = cl(C, o, 1 + i % (o.c.length - 1)); g.fill(); g.restore(); } disc(g, x, y, r * 0.3, cl(C, o, 0)); }; if (o.one) hubs(v).forEach(([x, y, r], i) => f(x, y, r * 1.15, i)); else places(v, R, o.n, o.r, 0.5).forEach(([x, y, r], i) => f(x, y, r, i)); },
    supergraphic(g, v, C, o) { twin(g, v, (q, H) => { const n = o.c.length, w = o.w; for (let i = 0; i < n; i++) { const d = i * w, y0 = H * 0.92 - d, x1 = 92 + d, r = 16 + d, y2 = H * 0.18 - (n * w) / 2 + d + w; q.beginPath(); q.moveTo(L, y0); q.lineTo(x1 - r, y0); q.quadraticCurveTo(x1, y0, x1 + 4, Math.max(y2 + 8, y0 - r)); q.quadraticCurveTo(x1 + 8, y2, x1 + r + 8, y2); q.lineTo(E, y2); q.strokeStyle = cl(C, o, i); q.lineWidth = w + 0.3; q.lineJoin = 'round'; q.stroke(); } }); },
    capsules(g, v, C, o) { const w = o.r * 1.9, h = o.r; for (let i = 0, x = L; x < E + w; i++, x += w * 1.12) rows(v, h * 1.14, (y0, j) => { const y = y0 + (i % 2) * h * 0.57, f = (k, c) => { g.beginPath(); const a = x + (1 - k) * w / 2, b = y + (1 - k) * h / 2 * 1.2, W1 = w - (1 - k) * w, H1 = h - (1 - k) * h * 1.2, r = H1 / 2; g.moveTo(a + r, b); g.lineTo(a + W1 - r, b); g.arc(a + W1 - r, b + r, r, -Math.PI / 2, Math.PI / 2); g.lineTo(a + r, b + H1); g.arc(a + r, b + r, r, Math.PI / 2, Math.PI * 1.5); g.closePath(); g.fillStyle = c; g.fill(); }; f(1, cl(C, o, 0)); f(0.72, cl(C, o, 1)); if (o.c[2]) f(0.4, cl(C, o, 2)); }); },
    gridland(g, v, C, o) { twin(g, v, (q, H) => { const y0 = H * (o.y || 0.42); for (let i = 0; i < 9; i++) { const y = y0 + Math.pow(i / 8, 1.8) * (H - y0 + 4); line(q, [[L, y], [E, y]], cl(C, o, 0), o.w); } for (let i = -16; i <= 16; i++) line(q, [[100 + i * 9, y0], [100 + i * 30, H + 4]], cl(C, o, 0), o.w); if (o.c[1]) { q.beginPath(); q.arc(100, y0, H * 0.34, Math.PI, 0); q.closePath(); q.fillStyle = cl(C, o, 1); q.fill(); } }); },
    tapes(g, v, C, o) { const n = o.c.length, f = (y, d) => o.c.forEach((_, i) => { const h = o.w; poly(g, [[L, y + d * i * h], [150 - i * 9, y + d * i * h], [150 - i * 9 - h * 1.1, y + d * (i + 1) * h], [L, y + d * (i + 1) * h]], cl(C, o, i)); }); if (v.top) { f(v.mid - n * o.w - 3, 1); f(v.mid + n * o.w + 3, -1); } else f(24, 1); },
    shell(g, v, C, o) { const T = rng(o.s || 1), x = [L, 34 + T() * 10, 92 + T() * 14, 150 + T() * 12, E], d = v.top ? 0 : 1; x.slice(0, -1).forEach((a, i) => { const b = x[i + 1], s = 14 * (i % 2 ? 1 : -1), H = v.H, m = H * (0.42 + T() * 0.2); if (v.top) { box(g, a, -4, b - a + 0.3, H + 8, cl(C, o, i)); poly(g, [[a, v.mid - m * 0.5], [b, v.mid - m * 0.5 - s], [b, v.mid + m * 0.5 + s], [a, v.mid + m * 0.5]], cl(C, o, i + 1)); } else { box(g, a, -4, b - a + 0.3, H + 8, cl(C, o, i)); poly(g, [[a, m], [b, m - s], [b, H + 4], [a, H + 4]], cl(C, o, i + 1)); } void d; }); },
    squiggle(g, v, C, o, R) { places(v, R, o.n, o.r, 2).forEach(([x, y, r], i) => { g.save(); g.translate(x, y); g.rotate((R() - 0.5) * 1.6); const p = []; for (let q = -3; q <= 3; q++) p.push([q * r * 0.36, q % 2 ? -r * 0.34 : r * 0.34]); line(g, p, cl(C, o, i), r * 0.22, 'round'); g.restore(); }); },
    orbs(g, v, C, o, R) { places(v, R, o.n, o.r, 1).forEach(([x, y, r], i) => { const c = cl(C, o, i); disc(g, x, y, r, c); g.beginPath(); g.ellipse(x, y - r * 0.42, r * 0.68, r * 0.42, 0, 0, TAU); g.fillStyle = mix(c, '#ffffff', 0.5); g.fill(); g.beginPath(); g.arc(x, y, r * 0.8, 0.5, Math.PI - 0.5); g.strokeStyle = mix(c, '#ffffff', 0.32); g.lineWidth = r * 0.1; g.stroke(); }); },
    twinkle(g, v, C, o, R) { places(v, R, o.n, o.r, 1).forEach(([x, y, r], i) => { const c = cl(C, o, i); g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x + r * 0.12, y - r * 0.12, x + r * (o.w || 0.8), y); g.quadraticCurveTo(x + r * 0.12, y + r * 0.12, x, y + r); g.quadraticCurveTo(x - r * 0.12, y + r * 0.12, x - r * (o.w || 0.8), y); g.quadraticCurveTo(x - r * 0.12, y - r * 0.12, x, y - r); g.fillStyle = c; g.fill(); if (o.ring && i % 2 === 0) { g.save(); g.translate(x, y); g.rotate(-0.5); g.beginPath(); g.ellipse(0, 0, r * 0.95, r * 0.3, 0, 0, TAU); g.strokeStyle = cl(C, o, i + 1); g.lineWidth = r * 0.08; g.stroke(); g.restore(); } }); },
    hyperlane(g, v, C, o, R) { for (let i = 0; i < o.n; i++) { const y = (i + 0.5) * v.H / o.n + (R() - 0.5) * 3, x = R() * 240 - 60, l = 30 + R() * R() * 150, w = o.w * (0.5 + R()); line(g, [[x, y], [x + l, y]], cl(C, o, Math.floor(R() * 9)), w, 'round'); if (R() < 0.6) disc(g, x + l + w * 2.4, y, w * 0.8, cl(C, o, Math.floor(R() * 9))); } },
    forcefield(g, v, C, o) { hubs(v).forEach(([x, y, r0]) => { const r = r0 * 1.2, s = r / 4.4; for (let i = -7; i <= 7; i++) for (let j = -8; j <= 8; j++) { const X = i * s * 1.5, Y = (j + (i & 1) / 2) * s * 1.732, d = Math.hypot(X, Y) / r; if (d > 1) continue; const p = ngon(x + X, y + Y, s * 0.92 * (1.05 - d * 0.35), 6, 0); if (d > 0.7) poly(g, p, cl(C, o, 0)); else line(g, p.concat([p[0], p[1]]), cl(C, o, d > 0.4 ? 0 : 1), 1); } }); },
    // the ten plain ones
    tilt(g, v, C, o) { const s = o.r * 1.9; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y, j) => { const a = (i + j) * (o.a || 0.35), h = o.r * 0.62; poly(g, ngon(x + s / 2, y + s / 2, h * 1.414, 4, a + 0.785), cl(C, o, i + j)); }); },
    halfmoons(g, v, C, o) { const s = o.r * 2.15; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y, j) => { const a = ((i * (o.k || 1) + j) % 4) * Math.PI / 2; g.beginPath(); g.arc(x + s / 2, y + s / 2, o.r, a, a + Math.PI); g.closePath(); g.fillStyle = cl(C, o, i + j); g.fill(); }); },
    leaftile(g, v, C, o) { const s = o.r; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y, j) => { const u = (i + j) % 2, a = u ? [x, y + s] : [x, y], b = u ? [x + s, y] : [x + s, y + s], c1 = u ? [x, y] : [x + s, y], c2 = u ? [x + s, y + s] : [x, y + s]; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(c1[0], c1[1], b[0], b[1]); g.quadraticCurveTo(c2[0], c2[1], a[0], a[1]); g.fillStyle = cl(C, o, i + (o.c.length > 2 ? j : 0)); g.fill(); }); },
    ovals(g, v, C, o) { const f = (y) => { for (let i = 0, x = L; x < E + o.r; i++, x += o.r * 1.25) { g.beginPath(); g.ellipse(x, y, o.r * 0.95, o.r * (o.h || 1.4), 0, 0, TAU); g.fillStyle = alpha(cl(C, o, i), 0.72); g.fill(); } }; if (v.top) [v.mid - 28, v.mid + 28].forEach(f); else f(35); },
    ticks(g, v, C, o, R) { const s = o.r * 1.5; for (let i = 0, x = L; x < E; i++, x += s) rows(v, s, (y, j) => { const a = o.turn ? (x + y) * 0.03 : (i + j) % 2 ? 0.785 : -0.785, h = o.r * 0.5; line(g, [[x - Math.cos(a) * h, y - Math.sin(a) * h], [x + Math.cos(a) * h, y + Math.sin(a) * h]], cl(C, o, i + j), o.w, 'round'); }); },
    corners(g, v, C, o) { twin(g, v, (q, H) => { [[o.front ? E - 24 : L + 24, H]].concat(o.two ? [[o.front ? L + 24 : E - 24, 0]] : []).forEach(([x, y]) => { for (let i = 0; i < o.n; i++) ring(q, x, y, o.r * (i + 1), cl(C, o, i), o.w); }); }); },
    battle(g, v, C, o) { const s = o.r, f = (y, d, k) => { const p = []; for (let i = 0, x = L; x < E + s; i++, x += s) { const h = i % 2 ? 0 : d; p.push([x, y + h], [x + s, y + h]); } line(g, p, cl(C, o, k), o.w); }; const n = o.n; for (let i = 0; i < n; i++) f((i + 0.35) * v.H / n, v.H / n * 0.5, i); },
    beads(g, v, C, o) { const n = o.n; for (let j = 0; j < n; j++) { const y0 = (j + 0.5) * v.H / n, f = (x) => y0 + Math.sin(x * 0.035 + j * 1.7) * (o.a == null ? 5 : o.a), p = []; for (let x = L; x <= E; x += 4) p.push([x, f(x)]); line(g, p, cl(C, o, 0), 0.9); for (let i = 0, x = L; x < E; i++, x += o.r * 2.1) disc(g, x, f(x), o.r * (i % 3 ? 0.62 : 1), cl(C, o, i + 1)); } },
    frames(g, v, C, o) { hubs(v).forEach(([x, y, r]) => { for (let i = 0; i < o.n; i++) { const w = r * (1.35 - i * 1.2 / o.n), h = r * (1.02 - i * 0.9 / o.n); g.save(); g.translate(x, y); g.rotate(o.a ? i * o.a : 0); g.strokeStyle = cl(C, o, i); g.lineWidth = o.w; g.lineJoin = 'miter'; g.strokeRect(-w, -h, w * 2, h * 2); g.restore(); } }); },
    wedge(g, v, C, o) { twin(g, v, (q, H) => { const n = o.n; for (let i = 0; i < n; i++) poly(q, [[L, H * (i + 0.12) / n], [o.x || 180, H * (o.y || 0.5) + (i - n / 2) * 0.6], [L, H * (i + 0.8) / n]], cl(C, o, i)); }); },
  });
  /* ---- 25 more plain patterns ---- */
  Object.assign(K, {
    sash(g, v, C, o) { const w = o.w, x = o.x, f = (d, W1, c) => poly(g, [[x + d, v.H + 4], [x + d + W1, v.H + 4], [x + d + W1 + v.H * 0.8, -4], [x + d + v.H * 0.8, -4]], c); (o.two ? [0, w * 2.2] : [0]).forEach((d) => { f(d, w, cl(C, o, 0)); if (o.c[1]) { f(d - w * 0.34, w * 0.18, cl(C, o, 1)); f(d + w * 1.16, w * 0.18, cl(C, o, 1)); } }); },
    stairs(g, v, C, o) { twin(g, v, (q, H) => { const n = o.n, s = 250 / n; for (let k = o.c.length - 1; k >= 0; k--) for (let i = 0; i < n; i++) { const h = H * (0.1 + 0.8 * (o.back ? 1 - i / n : i / n)) + k * (o.g || 7); box(q, L + i * s, H - h, s + 0.3, h + 4, cl(C, o, k)); } }); },
    braid(g, v, C, o) { const n = o.c.length, f = (y) => { const a = o.r, w = o.w, P = (k, x) => y + Math.sin(x * 0.05 * (o.f || 1) + k * TAU / n) * a, st = 4; for (let x = L; x < E; x += st) { [...Array(n).keys()].sort((p, q) => Math.cos(x * 0.05 * (o.f || 1) + p * TAU / n) - Math.cos(x * 0.05 * (o.f || 1) + q * TAU / n)).forEach((k) => line(g, [[x - 0.6, P(k, x - 0.6)], [x + st + 0.6, P(k, x + st + 0.6)]], cl(C, o, k), w)); } }; if (v.top) (o.two ? [v.mid - 30, v.mid + 30] : [v.mid]).forEach(f); else f(33); },
    trirow(g, v, C, o) { const f = (y, d) => { let x = L, s = o.r * 0.4, i = 0; while (x < E) { poly(g, [[x, y], [x + s * 1.5, y], [x + s * 0.75, y - d * s * 1.4]], cl(C, o, i++)); x += s * 1.6; s *= 1 + (o.k || 0.16); } }; if (v.top) { f(v.mid - 4, 1); f(v.mid + 4, -1); } else f(60, 1); },
    glasses(g, v, C, o) { const s = o.r; for (let i = 0, x = L; x < E + s; i++, x += s * 1.25) rows(v, s * 1.5, (y, j) => { const c = cl(C, o, i + j), h = s * 0.68; poly(g, [[x, y], [x + s, y], [x + s * 0.5, y + h]], c); poly(g, [[x, y + h * 2], [x + s, y + h * 2], [x + s * 0.5, y + h]], o.c.length > 1 ? cl(C, o, i + j + 1) : c); }); },
    commas(g, v, C, o) { const s = o.r * 2.3; for (let i = 0, x = L; x < E + s; i++, x += s) rows(v, s, (y, j) => { const X = x + s / 2, Y = y + s / 2, r = o.r, u = (i + j) % 2 ? 1 : -1; g.beginPath(); g.arc(X, Y, r * 0.5, 0, TAU); g.fillStyle = cl(C, o, i + j); g.fill(); g.beginPath(); g.moveTo(X + u * r * 0.5, Y); g.quadraticCurveTo(X + u * r * 0.7, Y + r, X - u * r * 0.35, Y + r * 1.15); g.quadraticCurveTo(X + u * r * 0.25, Y + r * 0.7, X, Y + r * 0.4); g.closePath(); g.fill(); }); },
    ruler(g, v, C, o) { twin(g, v, (q, H) => { const s = o.r; for (let i = 0, x = L; x < E; i++, x += s) { const h = H * (i % 10 === 0 ? 0.62 : i % 5 === 0 ? 0.44 : 0.24); box(q, x, H - h, o.w, h + 4, cl(C, o, i % 10 === 0 ? 1 : 0)); } }); },
    rosette(g, v, C, o) { hubs(v).forEach(([x, y, r]) => { const n = o.n; for (let i = 0; i < n; i++) { const a = i * TAU / n; ring(g, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.55, cl(C, o, i), o.w); } }); },
    pebbles(g, v, C, o, R) { places(v, R, o.n, o.r, 1).forEach(([x, y, r], i) => { const n = 5 + i % 3, a0 = R() * TAU, p = []; for (let q = 0; q < n; q++) { const a = a0 + q * TAU / n, d = r * (0.72 + R() * 0.34); p.push([x + Math.cos(a) * d * 1.15, y + Math.sin(a) * d * 0.86]); } g.beginPath(); p.forEach((_, q) => { const A = p[q], B = p[(q + 1) % n], m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; if (!q) { const Z = p[n - 1]; g.moveTo((A[0] + Z[0]) / 2, (A[1] + Z[1]) / 2); } g.quadraticCurveTo(A[0], A[1], m[0], m[1]); }); g.closePath(); g.fillStyle = cl(C, o, i); g.fill(); }); },
    dominoes(g, v, C, o) { twin(g, v, (q, H) => { let x = L; const n = o.n; for (let i = 0; i < n; i++) { const w = 250 / n, t = i / n, a = (1 - t) * 26; poly(q, [[x + a, H * 0.14], [x + a + w * 0.44, H * 0.14], [x + w * 0.44, H + 4], [x, H + 4]], cl(C, o, i)); x += w; } }); },
    roadway(g, v, C, o) { twin(g, v, (q, H) => { const y = H * (v.top ? 0.98 : 0.62), h = o.r; for (let x = L; x < E; x += h * 3.6) box(q, x, y - h * 0.16, h * 2, h * 0.32, cl(C, o, 0)); box(q, L, y - h * 1.5, 262, h * 0.22, cl(C, o, 1)); if (!v.top) box(q, L, y + h * 1.3, 262, h * 0.22, cl(C, o, 1)); }); },
    seal(g, v, C, o) { hubs(v).forEach(([x, y, r]) => { const n = o.n, R2 = r * 1.05; g.beginPath(); for (let i = 0; i <= n * 8; i++) { const a = i / (n * 8) * TAU, d = R2 * (1 + 0.09 * Math.cos(a * n)); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fillStyle = cl(C, o, 0); g.fill(); ring(g, x, y, r * 0.78, cl(C, o, 1), o.w); if (o.star) star(g, x, y, r * 0.56, cl(C, o, 1), 5, 0.45, -Math.PI / 2); else disc(g, x, y, r * 0.4, cl(C, o, 1)); }); },
    hillsides(g, v, C, o) { twin(g, v, (q, H) => { const n = o.c.length, T = rng(o.s || 1); for (let i = 0; i < n; i++) { const p0 = T() * 6, f = 0.018 + T() * 0.016, y = H * (0.34 + i * 0.6 / n), a = H * (0.13 - i * 0.012); q.beginPath(); q.moveTo(L, H + 4); for (let x = L; x <= E; x += 4) q.lineTo(x, y + Math.sin(x * f + p0) * a); q.lineTo(E, H + 4); q.closePath(); q.fillStyle = cl(C, o, i); q.fill(); } }); },
    skewcheck(g, v, C, o) { const s = o.r; for (let i = 0, x = L; x < (o.to || 150); i++, x += s) rows(v, s, (y, j) => { if ((i + j) % 2) return; const k = 1 - Math.max(0, (x - L) / ((o.to || 150) - L)), z = s * (0.35 + 0.65 * k), d = (s - z) / 2; poly(g, [[x + d + z * 0.35, y + d], [x + d + z * 1.35, y + d], [x + d + z, y + d + z], [x + d, y + d + z]], cl(C, o, i)); }); },
    loopline(g, v, C, o) { const f = (y, k) => { const p = [], r = o.r; for (let t = -4; t < 60; t += 0.16) p.push([L + t * r * 0.62 + Math.sin(t) * r * 1.1, y - Math.cos(t) * r * 0.9]); line(g, p, cl(C, o, k), o.w, 'round'); }; if (v.top) (o.two ? [v.mid - 28, v.mid + 28] : [v.mid]).forEach(f); else f(33, 0); },
    nestars(g, v, C, o) { hubs(v).forEach(([x, y, r]) => { for (let i = 0; i < o.n; i++) star(g, x, y, r * 1.3 * (1 - i / o.n), cl(C, o, i), o.p || 5, o.k || 0.5, -Math.PI / 2); }); },
    nesthearts(g, v, C, o) { hubs(v).forEach(([x, y, r]) => { for (let i = 0; i < o.n; i++) { const s = r * 1.1 * (1 - i / o.n); g.save(); g.translate(x, y); if (v.top) g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, s * 0.95); g.bezierCurveTo(-s * 1.5, 0, -s * 0.9, -s * 1.15, 0, -s * 0.45); g.bezierCurveTo(s * 0.9, -s * 1.15, s * 1.5, 0, 0, s * 0.95); g.fillStyle = cl(C, o, i); g.fill(); g.restore(); } }); },
    eyelets(g, v, C, o) { const s = o.r * 2.6; for (let i = 0, x = L; x < E + s; i++, x += s * 0.86) rows(v, s, (y, j) => { const Y = y + (i % 2) * s / 2 + s / 2, X = x + s / 2; if ((i + j) % 3) ring(g, X, Y, o.r * 0.72, cl(C, o, 0), o.r * 0.3); else disc(g, X, Y, o.r * 0.86, cl(C, o, 1)); }); },
    kelp(g, v, C, o, R) { places(v, R, o.n, o.r, 1).forEach(([x, y, r], i) => { g.save(); g.translate(x, y); g.rotate(R() * TAU); g.fillStyle = cl(C, o, i); const m = 4; g.beginPath(); g.ellipse(0, 0, r * 0.16, r, 0, 0, TAU); g.fill(); for (let k = 0; k < m; k++) [-1, 1].forEach((d) => { const Y = -r * 0.62 + k * r * 0.42; g.beginPath(); g.ellipse(d * r * 0.36, Y, r * 0.4, r * 0.15, d * -0.5, 0, TAU); g.fill(); }); g.restore(); }); },
    slantbrick(g, v, C, o) { const h = o.r, w = h * (o.k || 3); rows(v, h * 1.22, (y, j) => { for (let i = 0, x = L - (j % 2) * w * 0.55; x < E; i++, x += w * 1.12) poly(g, [[x + h * 0.6, y], [x + h * 0.6 + w, y], [x + w, y + h], [x, y + h]], cl(C, o, i + j * 2)); }); },
    esses(g, v, C, o) { const s = o.r * 2; for (let i = 0, x = L; x < E + s; i++, x += s * 1.1) rows(v, s * 1.5, (y, j) => { g.beginPath(); const X = x + s / 2, Y = y + s * 0.75, r = s * 0.27; g.arc(X, Y - r, r, -0.4, Math.PI / 2, true); g.arc(X, Y + r, r, -Math.PI / 2, Math.PI - 0.4); g.strokeStyle = cl(C, o, i + j); g.lineWidth = o.w; g.lineCap = 'round'; g.stroke(); }); },
    halfsplit(g, v, C, o) { const x = o.x || 100, H = v.H; if (v.top) { poly(g, [[L, -4], [x, -4], [x, H / 2], [L, H / 2]], cl(C, o, 0)); poly(g, [[x, H / 2], [E, H / 2], [E, H + 4], [x, H + 4]], cl(C, o, 0)); if (o.c[1]) { box(g, x - 1.5, -4, 3, H + 8, cl(C, o, 1)); box(g, L, H / 2 - 1.5, 262, 3, cl(C, o, 1)); } } else { box(g, v.mir ? x : L, -4, v.mir ? E - x : x - L, H + 8, cl(C, o, 0)); if (o.c[1]) box(g, x - 1.5, -4, 3, H + 8, cl(C, o, 1)); } },
    archway(g, v, C, o) { twin(g, v, (q, H) => { const w = o.r * 2, n = o.c.length; for (let x = L; x < E + w; x += w * 1.18) for (let k = 0; k < n; k++) { const r = o.r * (1 - k / n); q.beginPath(); q.moveTo(x + o.r - r, H + 4); q.lineTo(x + o.r - r, H * 0.62); q.arc(x + o.r, H * 0.62, r, Math.PI, 0); q.lineTo(x + o.r + r, H + 4); q.closePath(); q.fillStyle = cl(C, o, k); q.fill(); } }); },
    comb(g, v, C, o) { twin(g, v, (q, H) => { const s = o.r; for (let i = 0, x = L; x < E; i++, x += s) { const h = H * (0.3 + 0.55 * Math.abs(Math.sin(i * (o.f || 0.3)))); q.beginPath(); q.moveTo(x, H + 4); q.lineTo(x, H - h + s * 0.3); q.arc(x + s * 0.3, H - h + s * 0.3, s * 0.3, Math.PI, 0); q.lineTo(x + s * 0.6, H + 4); q.closePath(); q.fillStyle = cl(C, o, i); q.fill(); } }); },
    windowpanes(g, v, C, o) { const s = o.r; for (let i = 0, x = L; x < E + s; i++, x += s * 1.16) rows(v, s * 1.16, (y, j) => { const k = (i * 3 + j * 5) % 4; if (k === 3 && o.gap) return; box(g, x, y, s, s, cl(C, o, 0)); const q = s * 0.4, c = cl(C, o, 1); if (k % 2) { box(g, x + s * 0.08, y + s * 0.08, q, q, c); box(g, x + s * 0.52, y + s * 0.52, q, q, c); } else { box(g, x + s * 0.52, y + s * 0.08, q, q, c); box(g, x + s * 0.08, y + s * 0.52, q, q, c); } }); },
  });
  /* ---- the next 250 that follow the match and the next 250 with colours of their own. One to a line: name;finish;[body colours;accent;]pattern options;pattern options
     Options: a number, a word, or a list (a,b,c; x/y/z for lists of lists). Colours: roles, or in the fixed ones also hex without the #. ---- */
  const ONE_C = new Set('halftone tiger checker web maze hound carbon drip claws cow scales shark skull number rays'.split(' ')), INKS = new Set('c v hub dot win mc eye mouth sun leaf mid line'.split(' '));
  const readLayer = (t, fx) => { const [kind, ...l] = t.split(' '), o = fx && (kind === 'put' || kind === 'laurel') ? { fx: 1 } : {}, ink = (x) => (fx && /^([0-9a-f]{3}|[0-9a-f]{6})$/.test(x) && x !== 'acc' ? '#' + x : x), val = (x, col) => (col ? ink(x) : x !== '' && !isNaN(x) ? +x : x); l.forEach((p) => { const i = p.indexOf('='), k = p.slice(0, i), x = p.slice(i + 1), col = INKS.has(k) && !(k === 'line' && x === '1') && !(kind === 'put' && k === 'mid'); o[k] = k === 'b' ? x.split(',').map((q) => q.split('/').map((z, n) => (n === 2 ? (/^\d{1,2}$/.test(z) ? +z : ink(z)) : val(z)))) : (k === 'c' && !ONE_C.has(kind)) || k === 'v' || k === 'is' || (k === 'm' && x.includes(',')) ? x.split(',').map((z) => val(z, col)) : val(x, col); }); return [kind, o]; };
  `Alhambra;c;girih r=30 c=white,dark,acc
Lattice Window;m;girih r=20 n=6 k=0.58 c=dark,light,white
Hemp Leaf;p;asanoha r=17 w=1.2 c=white
Kimono Lining;m;asanoha r=26 w=1.5 fill=1 c=dark,light
Picnic Basket;m;basket r=16 n=3 c=light,dark
Wicker Chair;m;basket r=11 n=2 c=pale,deep
Crate Slats;m;basket r=31 n=5 c=deep,dark;hazard r=10 mid=1 c=acc,black
Anchor Chain;c;chain n=1 r=17 c=white,black
Chain Gang;m;chain n=5 r=9 c=light,black
Chain-Link;m;fence r=13 w=1.5 c=white,light
Cage Match;m;splat n=9 r=11 c=acc,dark;fence r=17 w=2.2 c=black,black
Barbed;m;barb n=4 r=24 c=black,white
Do Not Cross;m;tape n=5 r=11 c=acc,black,white,black
Tumbling Blocks;m;cubes r=13 c=light,dark,black
Isometric;c;cubes r=20 c=white,light,deep
Loose Cubes;p;cubes r=10 skip=0.55 c=pale,acc,dark
Seed Head;p;phyllo n=560 s=5.2 r=2.6 c=white,light,acc
Dahlia;p;phyllo n=420 s=6.4 r=4.6 petal=1 c=dark,light,white
Pinwheel Seeds;g;phyllo n=520 s=5.4 r=2.9 arm=13 c=white,dark,acc,light
Magnetic Field;m;flow n=150 l=26 w=1.2 c=white,light
Current Affairs;p;flow n=60 l=52 w=3.4 c=dark,light,white,deep
Wind Tunnel;c;flow n=110 l=40 w=1.6 f=0.5 c=white,acc,dark
First Raindrops;p;ripple n=16 r=26 w=1.7 c=white,light
Echo Chamber;m;ripple n=5 r=70 k=11 w=2 c=dark,white
Sierpinski;m;sierp r=52 n=3 c=white,light,dark
Triangle Offence;c;sierp r=104 n=4 c=white,acc
Space Filler;m;hilbert n=4 r=6.5 w=2.4 c=white
Labyrinthine;c;hilbert n=5 r=4.2 w=1.6 c=dark
Reticulated;m;cells n=62 min=14 gap=2 round=1 c=dark,deep
Crazy Paving;m;cells n=70 min=12 gap=1.2 c=light,dark,deep,pale
Shattered Visor;c;cells n=130 min=6 gap=0.7 fade=1 c=white,pale,acc
Pebble Beach;p;cells n=90 min=11 gap=1.4 round=1 in=0.55 c=pale,light,white
Scan Me;m;qr r=3.6 c=black,acc
Checkout;g;bars r=5 part=1 c=white
Barcode Battle;m;bars r=9 s=7 c=black,white
Backyard Knitwork;m;knit r=6 p=fair c=white,acc
Snowflake Jumper;m;knit r=6.6 p=snow c=white
Forest Jumper;m;knit r=6 p=tree c=dark
Sweetheart Knit;m;knit r=5.6 p=heart c=white,acc
Football Scarf;m;knit r=7 p=bars all=1 c=white,acc,dark
Boro Stitch;m;sashiko r=13 w=1.1 c=white,acc
Overlapping Hoops;p;sashiko r=24 w=2 c=light
Palace Wallpaper;p;damask r=23 c=dark,light
Velvet Curtain;m;damask r=34 c=deep,acc
Bandana;m;paisley n=30 r=12 c=white,black,light
Silk Scarf;p;paisley n=14 r=21 c=light,dark,white
Terrazzo Floor;g;terrazzo n=80 r=8 c=white,dark,light,acc
Pressed Chips;m;terrazzo n=34 r=15 c=dark,black,light
Tablecloth;m;gingham r=9 c=white
Lumberjack;m;gingham r=15 c=black,black
Now Showing;m;film r=25 c=black,white,light
Double Feature;c;film r=17 a=0.16 c=dark,pale,acc,light
Grand Piano;c;piano r=11 c=white,black,acc
Sheet Music;m;music n=3 r=6 c=light,white
Symphony;p;music n=2 r=10 a=9 c=dark,white
Track Walk;m;circuitmap s=4 w=6 c=white,black,acc
Hot Lap;c;circuitmap s=11 w=3.4 c=acc,white,black
Apex Kerbs;g;kerb r=11 w=11 c=white,black
Chicane;c;kerb r=16 w=8 mid=1 c=acc,white
Rubber Laid;m;tread r=30 c=black
Off Road;m;tread x=1 r=36 c=dark
Underground;g;metro n=6 w=3 c=white,acc,dark,light
Night Bus;m;metro n=10 w=1.8 dot=acc c=light,pale
Fishbone Floor;m;parquet r=19 c=dark,deep,light
Dance Hall;c;parquet r=11 c=light,pale
Classic Match Ball;g;patches r=15 w=1.4 c=black,white
Big Kickabout;g;patches r=26 w=2 c=white,dark,acc
Garden Trellis;m;trellis r=24 n=26 w=2 c=pale,dark,white
Ivy League;p;trellis r=15 n=54 w=1.2 c=dark,light,acc
Impact Fracture;m;crack n=7 w=4.4 c=black
Cracked Ice;c;crack n=11 w=2.4 c=white
Workshop Primary;m;bauhaus r=21 c=white,dark,acc,light
Quarter Turn;g;bauhaus r=13 c=light,dark
Composition;g;mondrian r=30 n=6 k=0.42 w=2.6 c=black,white,acc,light
City Blocks;m;mondrian r=14 n=8 k=0.5 w=1.2 c=deep,light,dark
Fisheye;m;bulge r=8 c=dark
Lens Test;c;bulge r=9 dot=1 c=white,light
Pinch Point;m;bulge r=8 pinch=1 c=black
Hill And Hollow;m;sine r=4.4 c=white
Heat Haze;p;sine r=6 a=6 b=120/0.5/30 c=dark,light
Contour Racer;c;sine r=3.2 a=3 b=40/0.3/16,110/0.6/18,170/0.4/14 c=white,acc
Down The Rabbit Hole;m;nest n=4 k=16 a=0.16 z=0.86 r=2 c=dark,light
Hex Tunnel;c;nest n=6 k=14 a=0.09 z=0.84 r=2 c=black,base,white
Woven Triangles;m;nest n=3 k=9 a=0.2 line=1 w=1.3 grid=1 r=22 c=white,dark
Tilted Tiles;g;nest n=4 k=4 a=0.3 z=0.68 grid=1 r=16 c=dark,light,white
Granny Square;m;granny r=34 c=white,acc,dark,light
Crochet Night;m;granny r=22 c=dark,light,deep
Sequin Dress;c;sequin r=6.5 c=dark,base,light,white
Sea Glitter;c;sequin r=10 c=deep,dark,acc
Studded Jacket;c;studs r=11 fade=-1 c=light
Pyramid Studs;m;studs r=16 k=0.5 c=dark
Rivet Row;c;studs r=9 k=0.3 dome=1 off=1 c=white
Tread Plate;c;floorplate r=13 n=1 c=light,white
Fire Engine;c;floorplate r=20 c=light,pale;slabs b=90/14/white,110/6/acc
Morning Dew;p;drops n=90 r=7 c=light,pale
Winter Trees;m;trees n=6 r=15 w=3.4 c=black
Cherry Orchard;p;trees n=5 r=14 w=3 leaf=2.6 c=dark,white,acc
Playback;m;waveform r=4.4 s=3 c=white,light
Voice Note;g;waveform r=6 round=1 run=6 s=8 c=white,acc
Elder Runes;m;runes r=9 w=1.6 c=white,light
Pinstriper;c;pinstripe w=1.5 c=white,acc,white
Hot Rod Scroll;g;pinstripe w=2.6 c=black,light,acc
Podium Finish;c;laurel c=white,light
Man Of The Match;c;laurel m=football c=acc,white
Speed Laurels;p;laurel m=wheel mc=black c=dark,light
Summer Camp;m;tiedye n=22 c=white,light,acc,base
Batik;m;tiedye n=40 tw=1 c=dark,light,deep,base
Street Plan;m;streets r=19 w=1.2 c=white,dark,light,acc
World Tour;p;globe c=light,dark,white
Dark Side Atlas;m;globe s=9 c=deep,light,acc
Atomic Age;c;atoms one=1 w=2.2 c=white,acc,white
Particle Lab;m;atoms n=20 r=16 w=1 c=light,white,acc
Caffeine;m;molecule r=11 k=0.55 w=1.4 c=white,acc,light
Pixel Hearts;g;sprite m=heart r=17 c=acc,light,white,black
Final Boss;m;sprite m=sword,potion,bomb r=19 c=white,acc,light,black
Pixel Pets;m;sprite m=cat r=25 c=white,black,acc
Kraken;m;tentacle n=5 w=7 c=dark,light,white
Something Below;p;tentacle n=3 w=12 c=black,acc,light
Creepers;m;vines n=4 r=13 w=1.6 c=dark,dark,acc
Grape Harvest;p;vines n=2 r=22 w=2.4 c=light,light,white
Doily;p;lace r=15 c=white,base
Lace Runner;m;lace r=12 in=1 c=black,light
New Year;p;fireworks n=13 r=22 c=white,acc,light
Finale;c;fireworks n=34 r=13 duo=1 c=white,light,acc
Stairway;m;steps r=14 c=light,dark,white,deep
Temple Steps;m;ziggurat r=27 c=dark,light,white
Pyramid Scheme;m;ziggurat r=17 c=light,deep,acc
Pop Dots;g;warpdots r=8 c=dark,white
Loudspeaker;m;warpdots r=5.4 k=0.1 b=97/0.5/34,170/0.5/20,20/0.5/20 c=light,acc
First Aid;g;crosses r=6 c=light,dark
Plus Minus;m;crosses r=8.5 skip=1 c=white,dark,light
Sun Dial;g;burst n=24 hub=white c=light,none
Whirl Rays;p;burst n=18 wave=1 c=dark,light
Big Announcement;m;burst n=20 hub=acc c=black,none,white,none
Mountain Teeth;m;teeth r=13 c=white,light,dark
Bear Trap;c;teeth r=17 jaw=1 c=white
Murmuration;m;flock n=90 r=6 c=black
Migration;p;flock n=26 r=13 c=white,pale
Phone Cord;g;loops n=4 r=11 w=2.4 c=white,light
Lasso;m;loops n=2 r=21 w=3.6 c=white,black
Tangled Wool;p;scribble n=2 l=300 r=6 w=1.5 c=light,white
Canvas Weave;m;weave r=8 c=dark,light
Ribbon Weave;c;weave r=17 c=light,dark
Denim Twill;m;weave r=6 tw=4 c=deep,light
Zipped Up;c;zipper c=white,black,dark
Quick Release;m;zipper c=acc,dark,light
Branch Line;m;ladder r=9 w=2.2 c=white,dark
Sleepers;c;ladder r=14 w=3 c=black,light
Portal Storm;p;portals n=12 r=19 c=black,light,dark,white
Row Houses;m;skyrows r=17 c=light,dark,deep
Village Green;p;skyrows r=25 win=acc c=white,light,dark
Rubber Ducks;g;put m=duck n=26 r=11 c=white,acc,black
Aquarium;p;put m=fish n=30 r=9 t=0.3 c=light,white,black
Cactus Garden;m;put m=cactus n=22 r=12 c=dark,acc,light
Pineapple Express;g;put m=pineapple row=1 r=11 c=light,dark,white
Strawberry Fields;g;put m=strawberry n=34 r=9 t=2 c=white,dark,acc
Cherry On Top;g;put m=cherry row=1 r=9 c=acc,dark,white
Going Bananas;m;put m=banana n=28 r=11 t=3 c=white,black,light
Greasy Spoon;m;put m=burger,fries,soda row=1 r=10 c=white,light,dark
Sushi Belt;m;put m=sushi,maki line=1 r=12 t=0 c=white,acc,black
Scoop Of The Day;p;put m=icecream n=24 r=12 c=white,dark,acc
Bakery Window;m;put m=pretzel n=20 r=13 t=1 c=light,white,dark
Movie Night;g;put m=popcorn one=1 c=white,acc,light
Toadstool;m;put m=mushroom n=24 r=12 c=acc,white,white
Trick Or Treat;m;put m=pumpkin n=20 r=13 c=light,dark,black
Espresso Bar;m;put m=coffee row=1 r=11 c=white,dark,light
Beekeeper;m;hex r=11 line=1 c=light,dark;put m=bee n=11 r=11 t=1 c=white,black,pale
Ladybird;g;put m=ladybug n=30 r=9 t=3 c=light,black,white
Itsy Bitsy;m;web n=14 max=190 c=light;put m=spider n=5 r=15 t=3 c=black,acc,white
Slow Down;m;put m=snail line=1 r=17 t=0 c=light,white,dark
Pond Life;g;put m=frog n=16 r=14 c=light,pale,black
Shell Company;m;put m=turtle n=14 r=16 t=3 c=dark,light,black
Penguin Parade;g;put m=penguin line=1 r=15 t=0.1 gx=1.8 c=black,white,acc
Nine Lives;m;put m=cat row=1 r=11 c=black,light,acc
Good Dog;g;put m=dog n=18 r=13 c=light,white,black
Panda Crossing;g;put m=panda one=1 c=white,black,black
Fox Hunt;m;put m=fox n=18 r=13 t=0.2 c=light,white,black
Bear Market;m;put m=bear one=1 c=dark,light,black
Night Owls;p;put m=owl row=1 r=12 t=0 c=dark,white,acc
Feathered Friends;g;put m=parrot n=16 r=14 c=light,dark,acc
Pinch Of Crab;g;put m=crab n=16 r=14 t=1 c=white,light,black
Eight Arms;p;put m=octopus one=1 c=light,white,black
Stranded Stars;p;put m=starfish n=26 r=12 t=3 c=light,white,dark
Shell Shock;p;put m=shell n=26 r=11 t=2 c=white,pale,dark
Whale Watching;p;waves c=deep,dark,light;put m=whale n=5 r=17 gap=6 t=0.3 c=white,light,black
Jurassic Parking;m;put m=dino n=16 r=15 c=dark,acc,white
First Contact;m;stars c=white,light;put m=ufo n=9 r=16 c=light,white,acc
Little Green Men;m;put m=alien row=1 r=12 t=0.1 c=light,black,pale
Space Walk;p;galaxy planet=1 c=light,acc;put m=astronaut n=7 r=16 t=2 c=white,light,acc
Tin Robots;c;put m=robot row=1 r=11 t=0 c=white,acc,dark
Umbrella Street;p;put m=umbrella n=24 r=13 t=1 c=white,light,black
Balloon Fiesta;p;clouds n=14 r=13 c=light,pale;put m=balloon n=12 r=15 t=0.1 c=white,acc,dark
Kite Season;g;put m=kite n=17 r=14 t=1 c=white,acc,light
Regatta;g;put m=sailboat line=1 r=16 t=0.1 c=white,acc,dark
Vintage Grand Prix;c;put m=racecar line=1 r=18 t=0 gx=2.2 c=white,acc,black
Rush Hour;m;put m=bus row=1 r=11 t=0 c=light,white,black
Cone Zone;m;put m=cone n=24 r=12 t=2 c=acc,white,dark
Grease Monkey;m;put m=wrench n=22 r=13 t=3 c=light,dark,acc
Spare Tyres;m;put m=wheel n=20 r=14 c=black,light,white
Helmet Rack;c;put m=helmet row=1 r=12 t=0 c=white,acc,black
Trophy Room;c;put m=trophy row=1 r=12 t=0 c=white,dark,light
Silverware;c;put m=trophy,medal n=20 r=13 t=0.8 c=light,acc,white
Referee;m;stripes n=5 w=5 gap=6 c=black,white;put m=whistle n=8 r=14 t=1 gap=5 c=acc,black,white
Added Time;m;put m=stopwatch n=18 r=14 c=white,acc,black
Hat-Trick Hero;g;put m=football one=1 c=white,black,light
Court Side;g;put m=basketball n=20 r=13 c=light,black,dark
Break Point;m;put m=tennis n=34 r=9 c=white,base,light
Perfect Strike;g;put m=pin row=1 r=12 t=0.2 c=white,acc,light
Button Masher;m;put m=pad n=22 r=12 t=1.4 c=black,acc,white
Insert Coin;m;put m=joystick row=1 r=12 t=0 c=acc,black,white
Mixtape;g;put m=cassette n=20 r=13 t=0.9 c=black,light,white
Boombox Summer;m;put m=boombox one=1 c=black,acc,white
Silent Disco;p;put m=headphones n=18 r=14 t=1 c=white,black,light
Air Guitar;c;bolt c=light,pale;put m=guitar n=9 r=17 t=2 c=white,black,acc
Open Mic;m;put m=mic n=20 r=13 t=2 c=light,black,acc
Paparazzi;m;put m=camera n=18 r=13 t=0.7 c=black,light,white
Bright Idea;g;put m=bulb row=1 r=11 t=0.2 c=white,light,acc
Sword And Shield;c;put m=sword,shield row=1 r=12 t=0.1 c=white,dark,acc
Short Fuse;m;put m=bomb n=18 r=14 t=0.8 c=black,acc,white
Opposites Attract;g;put m=magnet n=20 r=13 t=3 c=acc,white,dark
Stoppage Time;m;put m=hourglass row=1 r=12 t=0 c=dark,white,light
Mad Science;p;put m=flask n=20 r=13 t=0.5 c=white,acc,dark
Art Class;m;put m=palette,pencil n=20 r=13 t=2 c=white,acc,dark
Birthday Boost;g;put m=gift n=20 r=13 t=0.5 c=white,acc,light
Snow Day;p;put m=snowman row=1 r=12 t=0.1 c=white,acc,acc
Ring The Bells;c;put m=bell n=20 r=12 t=0.8 c=light,white,pale
Tulip Fields;p;put m=tulip row=1 r=12 t=0.2 gy=2.2 c=white,dark,light
English Roses;p;put m=rose n=24 r=12 t=2 c=light,dark,white
Four Leaf;p;put m=clover n=30 r=10 t=3 c=light,dark,white
Maple Country;m;put m=maple n=22 r=13 t=3 c=white,light,acc
Base Camp;m;put m=tent n=20 r=13 t=0.2 c=light,white,black
Lantern Festival;p;put m=lantern row=1 r=12 t=0.1 c=light,white,acc
Keeper Of The Light;g;put m=lighthouse line=1 r=17 t=0 gx=1.7 c=white,dark,acc
Fortress;m;put m=castle line=1 r=17 t=0 gx=2.05 c=light,dark,acc
Easter Island;m;put m=moai row=1 r=12 t=0 gx=2 c=light,deep,pale
Totem Pole;m;put m=totem line=1 r=16 t=0 gx=1.7 c=light,dark,acc
Kabuki;m;put m=mask one=1 c=white,acc,black
Paper Fans;p;put m=fan n=22 r=14 t=3 c=white,light,dark
Fresh Kicks;g;put m=sneaker n=20 r=13 t=0.6 c=light,white,black
Showtime Hats;c;put m=tophat n=20 r=12 t=1 c=black,acc,dark
Junkyard Dog;m;plates r=22 k=0.25 c=dark,light;put m=bone n=12 r=13 t=3 gap=2 c=white,light,pale
Snake Charmer;m;leopard snake=1 r=11 c=dark,light;put m=cobra one=1 r=0.85 c=light,white,acc
Seeing Red;m;tribal c=dark,deep;put m=bull one=1 c=black,white,acc
Battering Ram;c;bricks r=9 k=0.3 c=dark,deep;put m=ram one=1 c=white,dark,black
Launch Day;p;clouds n=11 r=14 c=light,pale;put m=rocketb n=7 r=17 a=1.57 t=0.3 gap=4 c=white,acc,dark
Lucky Horseshoe;c;put m=horseshoe n=22 r=12 t=3 c=white,dark,light
Blacksmith;m;speed n=60 w=1.6 c=acc,light;put m=anvil n=9 r=15 t=0.3 gap=4 c=black,light,white
Timber;m;put m=axe n=22 r=13 t=3 c=white,dark,light
Rodeo;m;loops n=2 r=22 w=2 c=dark,dark;put m=boot n=11 r=14 t=0.4 gap=3 c=light,white,black
Signal Lost;m;put m=satellite n=16 r=15 t=3 c=white,dark,acc`.split('\n').forEach((t) => { const [n, fin, ...l] = t.split(';'); THIRD.push([n, l.map((x) => readLayer(x)), fin]); });
  `Countdown;g;hoops n=7 w=5 g=1.3 gap=6 c=white
Red Shift;c;hoops n=9 w=14 g=0.8 gap=4 x=-20 c=dark,deep,acc
Shoreline;p;wavecut y=0.5 gap=0.16 a=5 c=light,white,dark
Tidal Split;m;wavecut y=0.42 gap=0.3 a=9 f=0.03 c=dark,deep
Saw Blade;m;zigcut r=22 y=0.42 a=12 c=dark
Crown Edge;c;zigcut r=34 y=0.3 gap=0.24 a=18 c=light,white,acc
Polka;g;polka r=5 c=white
Growing Pains;g;polka r=9 grow=1 c=light,dark
Dots And Dashes;m;polka r=6.5 alt=0.45 c=dark,white
Moon Phases;m;moons r=13 c=white
Full Moon Club;p;moons r=9 two=1 c=pale,light
Double Rainbow;g;arcs one=1 c=white,light,acc,dark
Little Arches;m;arcs r=13 c=light,dark,white
Ribbon Fold;c;fold r=26 w=17 c=light,dark
Paper Chain;g;fold r=15 w=8 n=1 c=white,acc
Ring Road;c;links r=15 w=4 n=1 c=white,light
Magic Rings;c;links r=11 w=3 c=dark,acc,light
Ridge Walk;m;ridge n=6 r=14 w=1.6 c=white
Signal Range;p;ridge n=4 r=22 w=3 a=12 s=6 c=light,dark
One Way;g;bigarrow c=white
Turn Here;m;bigarrow d=-14 c=dark,light
Crossed Out;m;saltire w=13 c=dark
Highland Cross;g;saltire w=9 c=white,deep
Eclipse;c;eclipse c=black
Crescent Moon;p;eclipse d=0.3 k=0.8 in=0.22 c=white,acc
Prism;c;prism c=white,light,pale,acc,dark,deep
Pill Rain;g;pills r=5 c=white,light,dark
Monsoon;m;pills r=3 k=0.2 c=light
Broken Circles;c;labyr n=6 w=3 c=white,acc
White Noise;m;labyr n=9 w=1.8 s=7 c=dark,light
Pinwheels;g;pinwheel r=26 c=light,dark
Windmill Quilt;m;pinwheel r=17 alt=1 c=white,acc,light,dark
Bow Ties;c;bowtie r=20 c=dark,light
Jester's Floor;m;bowtie r=32 c=light,base,white
Teardrops;p;tears r=9 c=white,light
Tadpoles;m;tears r=6 c=dark
Torn Poster;m;torn c=dark,white
Ripped Front;m;torn front=1 x=120 w=5 c=light,acc
Cloud Bank;p;cloudbank r=13 c=light,white
Tall Grass;m;grass n=60 w=3 h=0.6 c=dark,deep,light
Reeds;p;grass n=26 w=4 h=0.95 s=8 c=light,dark
Graph Paper;m;graph r=12 k=0.1 c=light,white,acc
Big Diamonds;c;diamonds r=26 c=white,base,light
Diamond Lane;g;diamonds r=14 n=2 gap=5 h=0.8 c=dark,acc
Pitch Markings;g;pitchlines w=1.8 c=white,light
Full Bars;m;signal r=13 c=white,acc
Barefoot;m;tracks m=foot r=7.5 c=dark,light,deep
Paw Trail;g;tracks m=pawprint r=6 w=10 c=white,light,white
Going In Circles;g;bigspiral n=5 w=4 c=white
String Art;c;strings n=22 w=0.9 c=white,light
Venetian Blinds;m;blinds r=9 n=6 c=dark
Electron Path;c;orbits n=4 w=2 c=white,light
Scalloped;g;scallops r=11 c=white,light
Theatre Drape;c;scallops r=19 c=deep,dark,light
Day Count;m;tally r=12 w=1.5 c=white,acc
Plus One;g;plusfade r=6.5 c=white
Fading Out;m;plusfade r=9 rear=1 c=dark,light
Slatted;c;slats n=8 w=20 c=dark
Motion Blur;g;slats n=11 w=13 x=-10 d=46 c=white,light
Archery;g;targets r=14 c=white,acc,dark
Bunting;g;pennants r=11 c=white,acc,light
Melon Slices;g;put m=melonslice n=22 r=12 t=1.5 c=acc,white,black
Lemon Grove;g;put m=lemon n=24 r=11 t=2 c=white,light,dark
Vineyard Hills;p;put m=grapes row=1 r=11 t=0.2 c=light,dark,white
Pear Shaped;m;put m=pear n=22 r=12 t=0.6 c=light,dark,acc
Cut The Cheese;g;put m=cheese n=20 r=12 t=1 c=white,light,dark
Stack Of Pancakes;g;put m=pancakes row=1 r=12 t=0 c=light,dark,white
Bubble Tea;p;put m=bubbletea row=1 r=12 t=0.2 c=white,acc,black
Fresh Croissants;m;put m=croissant n=20 r=13 t=1.5 c=white,dark,light
Gingerbread Crew;g;put m=gingerbread row=1 r=12 t=0.1 c=dark,white,acc
Down The Burrow;g;put m=rabbit n=18 r=13 t=0.3 c=white,light,black
This Little Piggy;g;put m=pig one=1 c=light,white,dark
Counting Sheep;m;put m=sheep row=1 r=12 t=0.1 c=white,dark,pale
Koala Nap;m;put m=koala n=16 r=14 t=0.3 c=light,white,black
Big Ears;m;put m=elephant one=1 c=light,white,black
Pride;c;put m=lion n=15 r=15 t=0.2 c=light,white,black
Shark Week;m;put m=sharkfin n=14 r=16 t=0.4 c=dark,white,black
Swan Lake;p;put m=swan line=1 r=16 t=0.1 c=white,acc,black
One Leg Up;p;put m=flamingo row=1 r=13 t=0.1 c=light,white,black
Butterfly Net;p;put m=butterflyb n=18 r=14 t=2 c=white,black,acc
Dragonfly Pond;p;put m=dragonfly n=18 r=14 t=2.4 c=dark,white,acc
Kickflip;m;put m=skateboard n=18 r=14 t=2 c=white,black,acc
Longboard;g;put m=surfboard row=1 r=13 t=0.2 gx=1.4 c=white,light,acc
Roller Rink;g;put m=rollerskate n=18 r=13 t=0.5 c=white,light,acc
Bullseye Night;c;put m=dart one=1 c=acc,white,black
Knockout;m;put m=glove n=18 r=14 t=0.8 c=acc,white,dark
Bike Lane;m;put m=bike line=1 r=16 t=0 c=white,acc,light
Chopper;m;put m=helicopter n=15 r=15 t=0.3 c=dark,light,white
Periscope;p;put m=submarine n=14 r=15 t=0.3 c=white,light,dark
Little Engine;c;put m=loco line=1 r=16 t=0 gx=2.2 c=dark,acc,white
Harvest Time;m;put m=tractor row=1 r=12 t=0 c=light,dark,white
Red Light;m;put m=trafficlight row=1 r=11 t=0 gx=1.8 c=black,acc,white
True North;c;put m=compassb one=1 c=dark,white,acc
Royalty;c;put m=crownb row=1 r=12 t=0 c=white,acc,dark
Couch Session;m;put m=sofa row=1 r=12 t=0 c=light,dark,black
Drop Zone;g;put m=parachute n=16 r=15 t=0.4 c=white,acc,dark
Paper Boats;p;put m=paperboat row=1 r=12 t=0.2 c=white,light,dark
Thousand Cranes;p;put m=crane n=20 r=14 t=1 c=white,light,dark
Walk The Dog;g;put m=yoyo n=18 r=12 t=0.4 c=acc,white,dark
Save File;m;put m=floppy n=20 r=12 t=0.5 c=dark,white,acc`.split('\n').forEach((t) => { const [n, fin, ...l] = t.split(';'); THIRD.push([n, l.map((x) => readLayer(x)), fin]); }); // (the next hundred)
  `Speakeasy;c;fanburst n=9 r=0.95 c=dark,acc,white
Skyscraper;m;setback r=26 c=dark,deep,black,acc
Grand Ballroom;c;fanburst n=7 r=0.7 two=1 c=white,light,acc
Gatsby Lines;c;frames n=6 w=2 c=white,acc
Jazz Age;g;put m=gramoph n=16 r=14 t=0.3 c=dark,acc,white
Private Eye;m;put m=fedora row=1 r=12 t=0.1 c=dark,acc,black
Atomic Diner;g;sputnik n=14 r=16 c=white,acc
Boomerang Bar;p;boomerang n=18 r=13 c=white,acc,dark
Tailfins;c;tailfin c=white,acc
Drive-In;g;put m=milkshake n=18 r=13 t=0.3 c=light,acc,white
Jukebox Hero;c;put m=jukebox row=1 r=13 t=0 c=dark,acc,white
Cocktail Hour;p;put m=cocktail n=18 r=13 t=0.4 c=light,acc,white
Flower Child;g;daisies n=16 r=17 c=acc,white
One Big Daisy;g;daisies one=1 p=12 c=acc,white
Mod Capsules;m;capsules r=21 c=white,dark,acc
Party Line;m;put m=rotary n=16 r=14 t=0.4 c=white,acc,dark
Go-Go Boots;g;halfmoons r=15 k=2 c=white,dark
Shift Dress;m;corners n=4 r=17 w=8 two=1 c=white,dark
Roller Boogie;g;supergraphic w=6 c=white,acc,dark
Brown Van;m;supergraphic w=9 c=dark,light
Wallpaper ’74;m;capsules r=15 c=dark,light
Saturday Night;c;put m=discoball n=15 r=15 t=0.2 c=light,white,acc
Hot Wax;p;put m=lavalamp row=1 r=13 t=0.1 c=dark,acc,white
Shag Pile;m;ovals r=17 h=1.5 c=dark,light,white
Conversation Pit;m;frames n=5 w=5 c=dark,light
Neon Grid;c;gridland w=1.1 c=white
Chrome Sunset;c;gridland w=1 y=0.5 c=light,acc
Mixtape Edge;g;tapes w=5 c=white,acc,dark
Aerobics;g;squiggle n=20 r=13 c=white,acc,dark
Boombox Zigzag;m;battle r=9 n=4 w=3 c=white,acc
Be Kind Rewind;m;put m=vhs n=18 r=14 t=0.5 c=dark,white,acc
Dial Tone;g;ticks r=9 w=3 c=white,acc
Shell Suit;m;shell s=3 c=white,dark,acc,light
Windbreaker;m;shell s=8 c=dark,light,white
Pocket Game;m;put m=handheld n=16 r=14 t=0.5 c=white,light,dark
Roller Blind;g;tilt r=13 a=0.5 c=white,dark,acc
Slap Bracelet;g;squiggle n=9 r=26 c=acc,white
Loading Page;m;put m=dialup row=1 r=13 t=0 c=light,white,dark
Bubblegum Web;p;orbs n=16 r=15 c=light,acc,dark
Butterfly Clip;p;twinkle n=20 r=15 c=white,light
Orbit Chat;p;twinkle n=13 r=20 ring=1 c=white,acc
Ringtone;g;put m=flipphone n=17 r=14 t=0.5 c=light,dark,white
Burned Copy;c;put m=disc2 n=15 r=15 t=1 c=white,light,acc
Screensaver;p;orbs n=7 r=26 c=dark,light
Hyperlane;c;hyperlane n=16 w=2 c=white,acc,light
Force Field;c;forcefield c=white,acc
Airlock;m;corners n=3 r=22 w=11 front=1 c=dark,light
Flying Commute;p;put m=hovercar line=1 r=17 t=0 c=light,white,acc
Drone Show;m;put m=drone n=16 r=14 t=0.4 c=dark,acc,white
Splashdown;g;put m=capsule n=15 r=15 t=0.8 c=white,dark,acc
Wonky Tiles;m;tilt r=16 a=0.8 c=dark
Loose Bricks;g;tilt r=10 a=0.26 c=white,light
Split Circles;c;halfmoons r=12 c=white,acc
Sliced Moons;m;halfmoons r=19 k=3 c=dark,light
Leaf Tile;p;leaftile r=17 c=light,white
Olive Press;m;leaftile r=25 c=dark
Chain Of Ovals;p;ovals r=24 h=0.9 c=white,light
Overlap;c;ovals r=11 h=2.6 c=white,dark
Grain;m;ticks r=7 w=1.6 turn=1 c=white
Iron Filings;m;ticks r=10 w=2.4 turn=1 c=dark,light
Ripple Corner;p;corners n=8 r=9 w=3 c=white
Radar Corner;c;corners n=6 r=13 w=2 front=1 two=1 c=white,acc
Castle Top;m;battle r=14 n=2 w=5 c=dark
Circuit Steps;c;battle r=6 n=6 w=1.6 c=white,light
Pearl Strings;p;beads n=5 r=3.4 c=light,white,acc
Abacus;m;beads n=4 r=5 a=0 c=dark,white,acc
Tunnel View;c;frames n=7 w=2.6 a=0.12 c=white,light
Twisted Frame;m;frames n=4 w=5 a=0.3 c=dark,acc
Tail Wedge;g;wedge n=3 x=190 c=white,acc,dark
Speed Fan;c;wedge n=7 x=150 y=0.2 c=white,light
Vampire's Bane;m;put m=garlic n=20 r=13 t=0.6 c=white,light,dark
Radish Patch;g;put m=radish n=20 r=13 t=0.6 c=acc,dark,white
Pea Pod;g;put m=peas n=20 r=14 t=1.4 c=light,white,dark
Rice Triangle;m;put m=onigiri row=1 r=11 t=0.1 c=white,dark,acc
Noodle Shop;g;put m=ramen row=1 r=13 t=0 c=dark,acc,white
Dumpling Day;m;put m=dumpling n=18 r=13 t=0.3 c=white,light,dark
Stingray Bay;p;put m=stingray n=15 r=15 t=1 c=dark,light,white
Seahorse Reef;p;put m=seahorse row=1 r=13 t=0.1 c=white,light,dark
Trash Panda;m;put m=raccoon one=1 c=light,dark,white
Moose Crossing;m;put m=moose n=15 r=15 t=0.1 c=dark,light,white
Beetle Drive;c;put m=beetle row=1 r=12 t=0 c=light,dark,white
Ant Line;m;put m=antb line=1 r=13 t=0 gx=1.8 c=dark,black,white
Hole In One;g;put m=golf n=17 r=14 t=0.2 c=white,light,acc
Table Tennis;g;put m=paddle n=18 r=14 t=1 c=dark,acc,white
Drop Shot;g;put m=shuttle n=19 r=13 t=0.9 c=white,light,acc
Archer's Line;m;put m=bow line=1 r=16 t=0 c=white,light,acc
Notice Board;m;put m=pushpin n=20 r=13 t=0.6 c=acc,dark,white
Paper Clips;m;put m=clip n=26 r=12 t=2 c=white,light,acc
Table For Two;m;put m=forkspoon row=1 r=13 t=0 c=white,light,dark
Afternoon Tea;p;put m=teacup n=17 r=14 t=0.3 c=white,acc,dark
Shaken Globe;p;put m=snowglobe n=15 r=14 t=0.3 c=white,dark,acc
Matchbox;m;put m=matches n=18 r=13 t=0.6 c=white,acc,dark
Blast Pack;c;put m=jetpack one=1 c=light,dark,acc
Pew Pew;g;put m=raygun n=17 r=14 t=0.4 c=dark,acc,white
Sugar Rush;g;orbs n=26 r=9 c=white,acc,light
Night Shift;m;twinkle n=9 r=26 w=0.5 c=dark,light
Slipstream Lines;p;hyperlane n=9 w=4 c=light,white
Honeycomb Shield;m;forcefield c=dark,light
Starburst Stack;c;sputnik n=8 r=24 c=light,white
Skyline Steps;p;setback r=38 c=light,dark,light,white`.split('\n').forEach((t) => { const [n, fin, ...l] = t.split(';'); THIRD.push([n, l.map((x) => readLayer(x)), fin]); }); // (Time Travel, and fifty plain ones)
  `Beauty Queen;g;sash w=22 x=40 c=white,acc
Double Sash;c;sash w=12 x=20 two=1 c=dark,light
Climbing;m;stairs n=9 c=dark,light
Down The Steps;g;stairs n=16 back=1 g=9 c=white,acc,dark
Plaited;c;braid r=11 w=6 c=white,light,dark
Two Strands;m;braid r=8 w=4 f=1.6 two=1 c=white,acc
Growing Teeth;m;trirow r=14 k=0.2 c=dark,light
Bunting Edge;g;trirow r=26 k=0.05 c=white,acc
Hourglasses;m;glasses r=20 c=white,dark
Sand Clock;p;glasses r=32 c=light
Comma Club;g;commas r=10 c=white
Quote Unquote;m;commas r=16 c=dark,acc
Measured;m;ruler r=5 w=1.6 c=white,acc
Slide Rule;c;ruler r=9 w=3.4 c=dark,white
Loop Flower;c;rosette n=9 w=1.6 c=white,acc
Three Hoops;g;rosette n=3 w=5 c=white,light,acc
River Stones;m;pebbles n=26 r=13 c=light,dark,white
Boulders;m;pebbles n=9 r=26 c=dark,deep
Domino Effect;g;dominoes n=11 c=white,dark
Leaning Books;m;dominoes n=17 c=dark,light,acc
Lane Markings;m;roadway r=12 c=white,acc
Long Road Home;c;roadway r=20 c=acc,dark
Wax Seal;c;seal n=14 w=2.4 c=acc,white
Best In Show;g;seal n=22 w=1.6 star=1 c=white,acc
Rolling Hills;p;hillsides s=3 c=light,white,dark
Valley Mist;m;hillsides s=9 c=pale,light,deep
Checkered Tail;g;skewcheck r=12 to=150 c=white
Shaken Checks;m;skewcheck r=19 to=220 c=dark,light
Loop The Loop;g;loopline r=14 w=3 c=white
Telephone Cord;m;loopline r=8 w=2 two=1 c=dark,acc
Star In A Star;g;nestars n=5 c=white,dark,acc,dark,white
Six Pointer;c;nestars n=4 p=6 k=0.6 c=light,dark
Heart Echo;g;nesthearts n=5 c=white,acc
Quiet Heart;m;nesthearts n=2 c=dark,light
Eyelets;m;eyelets r=8 c=white,acc
Washers;c;eyelets r=13 c=dark,light
Paper Cuts;p;kelp n=15 r=18 c=white,light,acc
Seaweed Lunch;m;kelp n=26 r=11 c=dark
Speed Bricks;g;slantbrick r=9 k=3 c=white,light
Slipping Tiles;m;slantbrick r=16 k=1.6 c=dark,deep,light
Esses;c;esses r=11 w=3 c=white
Snake Bends;m;esses r=18 w=6 c=dark,acc
Quartered;g;halfsplit x=100 c=white
Harlequin Split;m;halfsplit x=78 c=dark,acc
Arcade Walk;m;archway r=13 c=white,dark
Little Tunnels;c;archway r=24 c=light,dark,white,dark
Sound Bars;c;comb r=8 f=0.35 c=white,acc
Pan Pipes;m;comb r=15 f=0.2 c=dark,light
Window Panes;m;windowpanes r=17 c=light,dark
Woven Blocks;c;windowpanes r=11 gap=1 c=white,dark
Brass Section;c;put m=trumpet n=17 r=14 t=0.6 c=white,light,acc
Drum Roll;g;put m=drumb row=1 r=13 t=0 c=acc,white,dark
Second Fiddle;m;put m=violin row=1 r=13 t=0.2 c=dark,white,light
Shake It;g;put m=maracas n=19 r=13 t=0.7 c=acc,dark,white
Nailed It;m;put m=hammer n=18 r=14 t=1 c=white,dark,acc
Handsaw;m;put m=saw n=16 r=15 t=0.5 c=white,acc,dark
Bucket List;m;put m=bucket row=1 r=12 t=0.1 c=light,dark,white
Green Fingers;p;put m=wateringcan n=16 r=14 t=0.3 c=white,light,acc
Sled Run;g;put m=sled line=1 r=16 t=0 c=white,dark,acc
Figure Skating;p;put m=iceskate n=17 r=14 t=0.4 c=white,dark,acc
Snow Day Off;p;put m=flake n=20 r=13 t=1 c=white,light,white
Knight Moves;c;put m=knight one=1 c=white,dark,light
Pawn Storm;c;put m=pawn row=1 r=12 t=0 c=dark,light,white
Double Six;m;put m=domino n=20 r=12 t=1.2 c=white,dark,acc
Ace Up The Sleeve;c;put m=spade n=17 r=14 t=0.7 c=dark,white,acc
Flightless;m;put m=kiwib line=1 r=15 t=0 c=dark,acc,white
Tall Friend;g;put m=giraffe row=1 r=14 t=0 c=light,dark,black
See You Later;m;put m=crocodile line=1 r=17 t=0 gx=2.6 c=dark,light,white
Wall Climber;p;put m=gecko n=18 r=14 t=3 c=light,dark,white
Bat Cave;m;put m=batb n=17 r=15 t=0.4 c=dark,light,acc
House Mouse;m;put m=mouse n=17 r=14 t=0.2 c=light,white,black
Nut Hoarder;m;put m=squirrel row=1 r=13 t=0 c=dark,white,light
Lobster Pot;g;put m=lobster n=16 r=15 t=1 c=acc,dark,white
Slow Drift;p;put m=jellyb n=15 r=15 t=0.4 c=white,light,acc
Anemone;p;put m=clownfish row=1 r=13 t=0.1 c=dark,white,black
Waffle Iron;g;put m=waffle n=20 r=13 t=1 c=light,dark,white
Pop Up Toast;g;put m=toaster n=16 r=14 t=0.2 c=white,dark,acc
Kettle's On;m;put m=kettle row=1 r=13 t=0 c=acc,dark,white
Sunny Side;m;put m=fryingpan n=17 r=14 t=0.5 c=dark,white,acc
Squeeze Bottle;g;put m=ketchup row=1 r=13 t=0 c=acc,white,dark
Cherry Pie;m;put m=piece n=18 r=14 t=0.5 c=light,acc,white
Crispy Bacon;m;put m=bacon n=18 r=14 t=1.2 c=dark,white,light
Peachy;p;put m=peach n=21 r=13 t=0.5 c=light,dark,acc
Post Is Here;m;put m=mailbox row=1 r=13 t=0 c=dark,light,acc
Airmail;g;put m=envelope n=18 r=14 t=0.6 c=white,light,acc
Admit One;g;put m=ticket n=19 r=14 t=0.7 c=acc,dark,white
Take Two;c;put m=clapper n=17 r=14 t=0.3 c=dark,white,light
Wind Farm;p;put m=turbine row=1 r=14 t=0 c=white,light,acc
Barn Dance;m;put m=barn row=1 r=13 t=0 c=dark,white,light
Big Wheel;g;put m=ferris one=1 c=white,acc,light
Light As A Feather;p;put m=featherb n=20 r=14 t=2 c=white,light,acc
Candlelight;c;put m=candle row=1 r=12 t=0 c=white,acc,light
Yes Chef;m;put m=chefhat n=18 r=13 t=0.4 c=white,light,acc
Four Eyes;m;put m=glassesb row=1 r=13 t=0 c=dark,white,light
Snip Snip;m;put m=scissors n=18 r=14 t=1.4 c=acc,white,dark
Button Box;g;put m=buttonb n=24 r=11 t=1 c=white,light,dark
Ball Of Wool;p;put m=yarn n=18 r=13 t=1 c=light,dark,white
Lost Mitten;m;put m=mitten n=19 r=13 t=0.6 c=white,acc,dark
Lone Bat;c;put m=batb one=1 c=black,dark,acc
Snow Crystal;c;put m=flake one=1 c=white,light,white`.split('\n').forEach((t) => { const [n, fin, ...l] = t.split(';'); THIRD.push([n, l.map((x) => readLayer(x)), fin]); }); // (a hundred more)
  `Moorish Court;c;0c4a6e 0e7490 0c4a6e;fbbf24;girih r=30 c=f8fafc,0ea5e9,fbbf24
Ruby Mosaic;c;4c0519 881337 4c0519;fcd34d;girih r=19 n=12 k=0.8 c=e11d48,fcd34d,ffffff
Indigo Dye;m;172554 1e3a8a 172554;f8fafc;asanoha r=15 w=1.1 fill=1 c=f8fafc,3b5bb5
Matcha;p;4d7c0f 65a30d a3c65c;fefce8;asanoha r=24 w=1.6 fill=1 c=f7fee7,3f6212
Beach Bag;m;fde8c8 f5d6a0 fde8c8;f43f5e;basket r=18 n=3 c=e8b86d,c98a3c;hazard r=9 mid=1 c=f43f5e,ffffff
Gold Chains;c;0b0e15 1c1917 0b0e15;facc15;chain n=4 r=12 c=facc15,713f12
Prison Break;m;f97316 fb923c f97316;1c1917;fence r=15 w=2 c=57534e,78716c;barb n=2 r=26 c=1c1917,1c1917
Crime Scene;m;1e293b 334155 1e293b;facc15;tape n=6 r=11 c=facc15,111827,facc15,111827
Pyramid Cubes;g;312e81 4338ca 312e81;fde047;cubes r=15 c=fde047,ec4899,7c3aed
Sugar Cubes;p;fbcfe8 fce7f3 e0f2fe;f472b6;cubes r=12 c=ffffff,f9a8d4,a5f3fc
Block Party;g;065f46 059669 065f46;fbbf24;cubes r=19 skip=0.3 c=fde68a,f97316,dc2626
Sunflower Spiral;p;14532d 166534 14532d;facc15;phyllo n=520 s=5.4 r=4.4 petal=1 c=78350f,f59e0b,facc15,fef08a
Galaxy Seeds;p;0b0722 1a0b3d 0b0722;22d3ee;phyllo n=560 s=5.2 r=3.6 arm=21 c=22d3ee,e879f9,fde047,818cf8
Neon Current;m;09090b 18181b 09090b;22d3ee;flow n=120 l=34 w=1.6 c=22d3ee,a3e635,e879f9
Starry Strokes;m;1e3a8a 1d4ed8 1e40af;fde047;flow n=190 l=16 w=3 c=60a5fa,fde047,93c5fd,1e3a8a,bfdbfe
Koi Ripples;p;115e59 0f766e 115e59;fb923c;ripple n=13 r=30 w=1.2 c=99f6e4,ffffff;koi n=6 r=1.1 c=ffffff,f97316,dc2626
Radio Tower;m;fef3c7 fde68a fef3c7;dc2626;ripple n=4 r=90 k=13 w=2.4 c=dc2626,1f2937
Fractal Gold;c;1c1917 292524 1c1917;fbbf24;sierp r=52 n=3 c=fbbf24,d97706,fef3c7
Aztec Fractal;m;7f1d1d 991b1b 7f1d1d;2dd4bf;sierp r=78 n=4 c=2dd4bf,fbbf24
Motherboard;c;14532d 15803d 14532d;fde047;hilbert n=4 r=6 w=1.8 c=86efac;circuit n=14 w=1.6 open=1 c=fde047,fbbf24
Magenta Maze;g;701a75 a21caf 701a75;fde047;hilbert n=5 r=4.4 w=1.7 c=f5d0fe,fde047
Savannah Spots;m;fde8b8 f6d58c fde8b8;78350f;cells n=66 min=14 gap=1.8 round=1 c=a4561c,8a4413,b96a2a
Riverbed;p;0f3b46 155e75 0f3b46;f8fafc;cells n=96 min=11 gap=1.5 round=1 in=0.5 c=94a3b8,cbd5e1,64748b,e2e8f0,a8a29e
Volcanic Glass;c;0a0a0a 1c1917 450a0a;f97316;cells n=120 min=8 gap=1 c=1c1917,292524,0c0a09,3f1d12
Turtle Shell;p;365314 4d7c0f 365314;fde047;cells n=34 min=22 gap=2.2 in=0.6 c=65a30d,3f6212,84cc16
Sale Ends Sunday;g;ffffff f8fafc ffffff;ef4444;bars r=6 part=1 c=111827;tape n=3 r=12 c=ef4444,ffffff
Secret Message;m;f8fafc ffffff f8fafc;2563eb;qr r=3.6 c=111827,2563eb
Nordic Red;m;991b1b b91c1c 991b1b;ffffff;knit r=6 p=snow c=ffffff,ffffff
Ugly Jumper;m;14532d 166534 14532d;ef4444;knit r=6.4 p=tree all=1 c=ef4444,facc15,14532d
Grandma's Mittens;m;fbcfe8 fce7f3 fbcfe8;be185d;knit r=5.6 p=heart c=be185d
Retro Scarf;m;1d4ed8 1d4ed8 1d4ed8;facc15;knit r=7 p=bars all=1 c=facc15,ef4444,1d4ed8
Fisherman's Net;m;164e63 0e7490 164e63;fde68a;sashiko r=16 w=1.4 c=fde68a,fb7185
Gilded Damask;p;3b0764 4c1d95 3b0764;fcd34d;damask r=26 c=fcd34d,3b0764
Emerald Salon;c;022c22 064e3b 022c22;a7f3d0;damask r=18 c=10b981,a7f3d0
Desert Bandana;m;b91c1c dc2626 b91c1c;fef3c7;paisley n=34 r=11 c=fef3c7,1c1917,fbbf24
Psychedelic Paisley;g;6d28d9 7c3aed db2777;a3e635;paisley n=20 r=17 c=f97316,a3e635,f0abfc,fde047
Terrazzo Bianco;g;f5f5f4 fafaf9 f5f5f4;ea580c;terrazzo n=95 r=7 c=ea580c,0f766e,fbbf24,57534e
Terrazzo Rosa;g;fda4af fecdd3 fda4af;881337;terrazzo n=60 r=11 c=881337,ffffff,fb7185,fde68a
Picnic Blanket;m;ffffff ffffff ffffff;dc2626;gingham r=10 c=dc2626
Buttermilk;m;fef9c3 fef08a fef9c3;2563eb;gingham r=14 c=2563eb,ffffff
Technicolour Reel;m;7f1d1d b91c1c 7f1d1d;fde047;film r=26 c=0b0e15,f8fafc,fde047,22d3ee,f472b6
Noir;m;18181b 27272a 18181b;e4e4e7;film r=18 a=0.14 c=09090b,a1a1aa,52525b,d4d4d8
Synth Keys;c;1e1b4b 312e81 1e1b4b;22d3ee;piano r=12 c=f8fafc,111827,f472b6
Gramophone;c;451a03 78350f 451a03;fbbf24;music n=3 r=6 c=d97706,fde68a
Lullaby;p;1e1b4b 3730a3 1e1b4b;fde68a;stars c=fde68a,a5b4fc;music n=2 r=8 a=8 c=818cf8,ffffff
Raceway Park;g;15803d 16a34a 15803d;ffffff;circuitmap s=6 w=7 c=ffffff,374151,ef4444
Night Race;m;0b1020 111a33 0b1020;facc15;circuitmap s=15 w=4 c=facc15,38bdf8,ec4899
Red White Kerbs;g;374151 4b5563 374151;ef4444;kerb r=12 w=12 c=ef4444,ffffff
Green Hell;g;14532d 166534 14532d;facc15;kerb r=15 w=9 mid=1 c=facc15,1d4ed8
Mud Tracks;m;a16207 ca8a04 a16207;451a03;splat n=24 r=8 c=78350f,5b3a12;tread r=32 c=451a03
Red Planet Rover;m;9a3412 c2410c 9a3412;fed7aa;cow n=10 r=9 c=7c2d12;tread x=1 r=30 c=5c1d0a
Subway Map;g;f8fafc ffffff f8fafc;ef4444;metro n=7 w=3 c=ef4444,2563eb,16a34a,f59e0b,9333ea
Last Train Home;m;0f172a 1e293b 0f172a;facc15;metro n=8 w=2.2 dot=facc15 c=38bdf8,f472b6,4ade80
Walnut Floor;c;3b2314 53331d 3b2314;d6a06a;parquet r=18 c=6b4226,7d5030,5a371f,8a5a37
Birch Hall;c;ead7b7 f3e6cd ead7b7;b45309;parquet r=12 c=f3e6cd,e2c99e,d8ba88
Street Football;m;4b5563 6b7280 4b5563;ffffff;bricks r=9 k=0.2 c=9a3412,b45309;patches r=22 w=1.8 c=1c1917,f8fafc
Golden Ball;c;a16207 d4a017 facc15;1c1917;patches r=17 w=1.4 c=713f12,fef08a
Rose Garden;p;fef3c7 fefce8 fef3c7;e11d48;trellis r=24 n=30 w=1.8 c=d6d3d1,15803d,e11d48
Wisteria;p;4c1d95 6d28d9 a78bfa;d8b4fe;trellis r=17 n=54 w=1.1 c=5b21b6,86efac,e9d5ff
Kintsugi Teal;c;134e4a 0f766e 134e4a;facc15;crack n=7 w=3 l=30 c=a16207,facc15
Hot Core;m;1c1917 292524 1c1917;fb923c;crack n=6 w=6.5 rear=1 l=30 c=dc2626,fde047
Frozen Lake;p;0ea5e9 7dd3fc e0f2fe;ffffff;crack n=10 w=2.6 c=ffffff,ffffff
Dessau;m;fef3c7 fffbeb fef3c7;dc2626;bauhaus r=21 c=dc2626,1d4ed8,facc15,111827
Mid-Century;m;115e59 0f766e 115e59;f59e0b;bauhaus r=26 c=f59e0b,fef3c7,ea580c,134e4a
Memphis Blocks;g;fbcfe8 f9a8d4 fbcfe8;111827;bauhaus r=14 c=22d3ee,fde047,111827,ffffff
Gallery Wall;g;f8fafc ffffff f8fafc;dc2626;mondrian r=32 n=6 k=0.5 w=3 c=0b0e15,dc2626,1d4ed8,facc15
Stained Panes;p;0c4a6e 075985 0c4a6e;fde68a;mondrian r=17 n=8 k=0.8 w=1.6 c=0b1220,22d3ee,f59e0b,f43f5e,a3e635
Op Black;m;f8fafc ffffff f8fafc;0b0e15;bulge r=8 c=0b0e15
Op Sunset;g;f97316 fb7185 a21caf;fef08a;bulge r=9 dot=1 c=fef08a,fdba74
Vertigo;m;ea580c f97316 ea580c;0b0e15;bulge r=7.5 pinch=1 c=0b0e15
Zebra Waves;m;ffffff ffffff ffffff;0b0e15;sine r=4.6 a=8 b=55/0.5/8,150/0.45/8 c=0b0e15
Citrus Waves;g;facc15 fde047 facc15;ea580c;sine r=6 a=7 b=110/0.45/26 c=ea580c,65a30d
Violet Relief;c;2e1065 4c1d95 2e1065;f0abfc;sine r=3 a=2 b=40/0.4/18,100/0.6/16,165/0.4/18 c=c084fc,f0abfc,818cf8
Wormhole;c;020617 0f172a 020617;22d3ee;nest n=4 k=18 a=0.14 z=0.87 r=2.1 c=1d4ed8,020617,22d3ee,020617
Lemon Lime Twist;g;84cc16 bef264 fde047;166534;nest n=5 k=13 a=0.18 z=0.84 r=2 c=166534,bef264,facc15
Paper Pinwheels;g;fef3c7 fff7ed fef3c7;f43f5e;nest n=4 k=5 a=0.35 z=0.68 grid=1 r=19 c=f43f5e,ffffff,0ea5e9,facc15
Seventies Sofa;m;78350f 92400e 78350f;f59e0b;granny r=36 c=f59e0b,7c2d12,65a30d,fef3c7
Candy Crochet;m;f9a8d4 fbcfe8 f9a8d4;7c3aed;granny r=24 c=ffffff,7c3aed,34d399,fb7185
Mermaid Tail;c;0f766e 14b8a6 7c3aed;f0abfc;sequin r=8 c=115e59,14b8a6,818cf8,c026d3
Red Carpet;c;7f1d1d b91c1c 7f1d1d;fecaca;sequin r=5.5 c=7f1d1d,dc2626,f87171
Disco Pants;c;a16207 eab308 fef08a;ffffff;sequin r=10 c=713f12,eab308,fef08a,f59e0b
Punk Vest;m;0b0e15 18181b 0b0e15;ef4444;studs r=12 c=cbd5e1;tag t=PUNK c=ffffff,ef4444
Pastel Studs;g;c4b5fd ddd6fe a5f3fc;ffffff;studs r=15 k=0.5 c=f9a8d4
Deep Dive;c;ca8a04 eab308 ca8a04;1e3a8a;studs r=10 k=0.27 dome=1 off=1 c=fde047;slabs b=40/8/1e3a8a,140/8/1e3a8a
Loading Bay;c;64748b 94a3b8 64748b;facc15;floorplate r=14 c=cbd5e1,b6c2d0;hazard r=10 c=facc15,111827
Copper Plate;c;7c2d12 b4532a d97745;fde8d0;floorplate r=18 n=1 c=f0a878,e38b57
Rainforest Rain;p;064e3b 047857 064e3b;a7f3d0;leaves n=24 r=26 c=065f46,059669,10b981;drops n=40 r=8 c=6ee7b7,a7f3d0
Fizzy Orange;g;ea580c fb923c fdba74;ffffff;drops n=90 r=8 c=fdba74,ffedd5,f97316
Mercury Rain;c;1f2937 374151 1f2937;e5e7eb;drops n=56 r=11 c=9ca3af,d1d5db
Haunted Forest;m;581c87 9333ea f97316;0b0e15;trees n=7 r=15 w=3.6 c=0b0e15
Blossom Avenue;p;bae6fd e0f2fe fce7f3;be185d;trees n=5 r=14 w=3 leaf=3 c=5b3a29,f9a8d4,f472b6,ffffff
Autumn Canopy;m;fde68a fef3c7 fde68a;b91c1c;trees n=6 r=14 w=3 leaf=3.4 c=451a03,dc2626,f97316,facc15
Equaliser Sunrise;g;1e1b4b 3b0764 1e1b4b;fde047;waveform r=5 round=1 run=9 s=5 c=f43f5e,f97316,facc15,a3e635,22d3ee
Deep Bass;m;09090b 111827 09090b;a3e635;waveform r=3.6 s=9 c=a3e635,3f6212
Viking Stone;m;57534e 78716c 57534e;e7e5e4;runes r=10 w=1.8 c=d6d3d1,a8a29e
Arcane Tome;p;2e1065 3b0764 2e1065;fde047;runes r=8 w=1.3 c=fde047,c084fc;nest n=7 k=3 line=1 w=1.6 r=1 a=0.45 z=0.8 c=fde047
Kustom Kulture;c;0b0e15 111827 0b0e15;f8fafc;pinstripe w=1.8 c=f8fafc,ef4444,facc15
Teal Lowrider;c;0f766e 14b8a6 0f766e;fde68a;pinstripe w=2.2 c=fde68a,ffffff,f472b6
Roman Triumph;c;7f1d1d 991b1b 7f1d1d;fbbf24;laurel m=helmet mc=fbbf24 c=fbbf24,fde68a
Champions Wreath;c;1e3a8a 1d4ed8 1e3a8a;fcd34d;laurel m=trophy c=22c55e,16a34a
Woodstock;m;facc15 fb923c ec4899;ffffff;tiedye n=26 c=7c3aed,ec4899,fb923c,facc15,22c55e,0ea5e9
Indigo Shibori;m;e0e7ff eef2ff e0e7ff;312e81;tiedye n=44 tw=1 c=312e81,a5b4fc,4338ca,eef2ff
Acid Wash;m;1e3a5f 3b6ea5 1e3a5f;f8fafc;tiedye n=16 r=1.8 c=e0f2fe,7aa7d4,3b6ea5
Night Navigator;m;0f172a 1e293b 0f172a;f43f5e;streets r=18 w=1.2 c=475569,14532d,1d4ed8,f43f5e
Paper Map;m;fef3c7 fef9e7 fef3c7;dc2626;streets r=16 w=1.1 a=-0.4 c=f59e0b,a7d8a0,7dd3fc,dc2626
Blue Marble;p;020617 0b1437 020617;38bdf8;globe c=1d4ed8,22c55e,93c5fd
Old World Atlas;m;d6b98a e7d3a8 d6b98a;7c2d12;globe s=8 c=8fb8b0,b98a4b,5b3a1c
Cold Fusion;c;0c4a6e 0284c7 0c4a6e;fde047;atoms one=1 w=2.4 c=e0f2fe,fde047,f43f5e
Chemistry Set;g;fef9c3 fefce8 fef9c3;16a34a;molecule r=12 k=0.55 w=1.7 c=334155,ef4444,3b82f6,16a34a
Neon Compound;m;0b0e15 14141f 0b0e15;f0abfc;molecule r=15 k=0.62 w=1.6 c=67e8f9,f0abfc,a3e635
Eight-Bit Quest;m;166534 15803d 166534;fde047;sprite m=sword,shroom,key r=20 c=e2e8f0,ef4444,fde047,111827
Extra Lives;g;0f172a 1e293b 0f172a;ef4444;sprite m=heart one=1 c=ef4444,991b1b,ffffff,000001
Haunted Cellar;m;1a1025 2a1a3d 1a1025;a3e635;bricks r=10 k=0.4 c=3b2a52,241533;sprite m=ghost r=20 c=e2e8f0,1a1025,a3e635,1a1025
Gem Quest;c;3b0764 581c87 3b0764;67e8f9;sprite m=gem,coin r=16 c=22d3ee,a5f3fc,ffffff,a16207
Release The Kraken;p;0c4a6e 0369a1 0c4a6e;f472b6;bubbles n=26 r=7 line=1 c=7dd3fc,bae6fd;tentacle n=5 w=8 c=9d174d,f9a8d4,be185d
Purple Peril;m;a3e635 bef264 a3e635;581c87;tentacle n=4 w=10 c=6b21a8,d8b4fe,581c87
Vineyard;p;fef3c7 fefce8 fef3c7;6b21a8;vines n=3 r=17 w=1.8 c=65421f,65a30d,7e22ce
Holly;g;991b1b b91c1c 991b1b;ffffff;vines n=4 r=13 w=1.5 c=14532d,16a34a,fef2f2
Wedding Lace;p;a78bfa c4b5fd a78bfa;ffffff;lace r=15 c=ffffff,cbd5e1
Black Lace;m;9f1239 e11d48 9f1239;0b0e15;lace r=13 in=1 c=0b0e15,fb7185
Fourth Quarter Fireworks;p;0b1026 172554 0b1026;ffffff;fireworks n=16 r=21 c=ef4444,ffffff,3b82f6,facc15
Neon Dandelions;p;14121f 1f1b33 14121f;a3e635;fireworks n=36 r=13 duo=1 c=f0abfc,67e8f9,a3e635
Rainbow Steps;g;38bdf8 7dd3fc 38bdf8;facc15;steps r=12 c=ef4444,f97316,facc15,22c55e,3b82f6,8b5cf6
Rice Terraces;m;4d7c0f 65a30d 4d7c0f;fef08a;steps r=9 k=2 c=84cc16,3f6212,bef264,4d7c0f
Mesa Dusk;m;7c2d12 9a3412 7c2d12;2dd4bf;ziggurat r=28 c=fbbf24,0f766e,fef3c7
Mayan Jade;c;022c22 065f46 022c22;fbbf24;ziggurat r=18 c=34d399,fbbf24,064e3b
Comic Dots;g;22d3ee 67e8f9 22d3ee;ef4444;warpdots r=7 c=0891b2,ef4444
Traffic Dots;m;0b0e15 1c1917 0b0e15;22c55e;warpdots r=9 k=0.3 b=97/0.5/30,40/0.5/26,160/0.5/30 c=facc15,22c55e
Swiss Cross;g;dc2626 ef4444 dc2626;ffffff;crosses r=9 skip=1 c=ffffff,b91c1c
Jigsaw Crosses;g;0e7490 06b6d4 0e7490;fde047;crosses r=7 c=fde047,fb7185,ffffff,0e7490
Showtime Rays;c;312e81 4338ca 312e81;fbbf24;burst n=26 hub=fbbf24 c=fbbf24,none,f472b6,none
Carnival Tent;g;ffffff ffffff ffffff;0ea5e9;burst n=22 hub=facc15 c=ef4444,none,0ea5e9,none
Hypno Lolly;g;f472b6 f9a8d4 f472b6;ffffff;burst n=20 wave=1 c=ffffff,db2777,fde047,db2777
Deep Sea Jaws;c;082f49 0c4a6e 082f49;ef4444;teeth r=16 jaw=1 c=f8fafc;eyes pair=1 slit=1 c=fde047,ef4444
Papercut Ocean;m;e0f2fe bae6fd e0f2fe;0369a1;teeth r=12 h=0.6 c=0c4a6e,0369a1,0ea5e9,7dd3fc
Starling Sunset;p;7c2d12 ea580c fbbf24;0b0e15;flock n=110 r=5.5 c=0b0e15
Seagulls;g;0ea5e9 38bdf8 bae6fd;ffffff;clouds n=12 r=12 c=e0f2fe,f0f9ff;flock n=24 r=12 c=ffffff,64748b
Telephone Line;g;fde047 fef08a fde047;dc2626;loops n=4 r=12 w=2.8 c=dc2626,1d4ed8
Neon Lasso;m;0b0e15 1a1025 0b0e15;f0abfc;loops n=3 r=16 w=2.2 c=f0abfc,22d3ee,a3e635
Crayon Box;m;fffbeb ffffff fffbeb;ef4444;scribble n=6 l=90 r=9 w=2.6 c=ef4444,3b82f6,22c55e,f59e0b,a855f7
Spaghetti;g;b91c1c dc2626 b91c1c;fde68a;scribble n=3 l=260 r=7 w=2 c=fde68a,fcd34d;balls n=9 r=9 gap=8 c=7c2d12
Straw Hat;m;d9b36c ebcb8b d9b36c;dc2626;weave r=7 c=caa054,f3dca6;slabs b=70/16/dc2626
Harlequin Weave;g;be123c e11d48 be123c;22d3ee;weave r=19 c=22d3ee,fde047
Blue Jeans;m;1e3a5f 2f5d8f 1e3a5f;f59e0b;weave r=5.6 tw=4 c=2a527f,5b8bbd;stitch n=7 c=1e3a5f,f59e0b,2f5d8f
Biker Zip;c;0b0e15 1c1c22 0b0e15;ef4444;zipper c=d4d4d8,27272a,b91c1c
Sleeping Bag;m;ea580c f97316 ea580c;1e3a8a;zipper c=fde68a,1e3a8a,7dd3fc
Steam Railway;m;365314 4d7c0f 365314;fbbf24;ladder r=10 w=2.4 c=d6d3d1,5b3a1c
Coaster;g;38bdf8 7dd3fc fbcfe8;ef4444;ladder r=13 w=3 c=ef4444,facc15
Toxic Pools;p;1a2e05 365314 1a2e05;bef264;portals n=14 r=19 c=bef264,365314,84cc16,1a2e05
Tide Pools;p;fef3c7 fde68a fef3c7;0891b2;portals n=20 r=15 c=0e7490,67e8f9,fef3c7,22d3ee
Canal Houses;g;7dd3fc bae6fd 7dd3fc;b91c1c;skyrows r=21 win=fef9c3 c=b91c1c,1d4ed8,f59e0b,15803d,f8fafc
Midnight Village;p;0f172a 1e1b4b 0f172a;fde047;skyrows r=16 win=fde047 c=312e81,1e293b,3b0764
Bath Time;g;38bdf8 7dd3fc bae6fd;facc15;bubbles n=34 r=10 line=1 c=ffffff,e0f2fe;put m=duck n=16 r=14 t=0.3 gap=1
Coral Reef;p;0369a1 0ea5e9 0369a1;fb923c;trees n=6 r=10 w=5 leaf=3 k=3 c=fb7185,fda4af;put m=fish n=14 r=10 gap=3 v=facc15,f97316,f0abfc,ffffff
Desert Bloom;m;fdba74 fed7aa fdba74;15803d;put m=cactus n=22 r=13 t=0.2
Pina Colada;g;fef9c3 fefce8 fef9c3;eab308;put m=pineapple row=1 r=12 t=0.3
Strawberry Milk;g;fbcfe8 fce7f3 fbcfe8;ef4444;drip d=0.35 c=ffffff;put m=strawberry n=18 r=12 t=1.4 gap=2
Cherry Soda;g;fecdd3 ffe4e6 fecdd3;dc2626;bubbles n=40 r=6 line=1 c=fb7185,ffffff;put m=cherry n=16 r=13 gap=2
Banana Split;g;7dd3fc bae6fd 7dd3fc;facc15;put m=banana n=26 r=13 t=3
Orchard;g;bbf7d0 dcfce7 bbf7d0;dc2626;put m=apple row=1 r=11 t=0.4 v=ef4444,84cc16,facc15
Avocado Toast;g;fde8c8 fef3c7 fde8c8;4d7c0f;put m=avocado n=24 r=12 t=3
Full English;g;1d4ed8 3b82f6 1d4ed8;facc15;checker r=8 c=60a5fa;put m=egg n=14 r=14 t=3 gap=1.5
Drive-Through;g;dc2626 ef4444 dc2626;facc15;put m=burger,fries,soda row=1 r=12 t=0.2
Hot Dog Stand;g;facc15 fde047 facc15;dc2626;stripes n=5 w=9 gap=9 c=ffffff;put m=hotdog n=13 r=15 t=0.8 gap=2
Taco Tuesday;m;0f766e 14b8a6 0f766e;f97316;put m=taco,chili n=22 r=13 t=1
Omakase;m;1c1917 292524 1c1917;fb7185;waves fish=1 r=13 c=3f3a36,292524;put m=sushi,maki n=17 r=13 t=0.6 gap=2
Gelato Cart;p;a7f3d0 d1fae5 a7f3d0;fb7185;put m=icecream row=1 r=12 t=0.2 v=f9a8d4,a5f3fc,fde68a,86efac
Ice Lollies;g;67e8f9 a5f3fc 67e8f9;f43f5e;put m=popsicle n=24 r=12 t=0.8 v=fb7185,facc15,a855f7,22c55e
Cupcake Parade;p;c4b5fd ddd6fe c4b5fd;f472b6;put m=cupcake row=1 r=12 t=0.1 v=f9a8d4,ffffff,a7f3d0
Sweet Tooth;g;fef9c3 ffffff fce7f3;f43f5e;put m=sweet,lollipop n=30 r=11 t=3 v=f43f5e,22d3ee,a855f7,84cc16
Premiere Popcorn;g;1e1b4b 312e81 1e1b4b;facc15;stars c=facc15,818cf8;put m=popcorn n=11 r=16 t=0.4 gap=3
Fairy Ring;p;14532d 166534 14532d;ef4444;leaves n=26 r=12 c=15803d,166534;put m=mushroom n=18 r=13 t=0.4 v=ef4444,d97706,a855f7
Pumpkin Patch;m;3b0764 581c87 3b0764;f97316;put m=pumpkin n=20 r=14 t=0.3
Rabbit Food;g;7c4a21 92602f 7c4a21;f97316;put m=carrot row=1 r=12 t=0.2 gx=1.6
Scoville;m;1c1917 292524 1c1917;ef4444;flames n=5 len=80 s=3 c=7c2d12,b45309,f59e0b;put m=chili n=16 r=14 t=3 gap=1
Harvest Moon Corn;m;0c4a6e 075985 0c4a6e;facc15;put m=corn n=24 r=13 t=0.5
Cookie Jar;g;bfdbfe dbeafe bfdbfe;78350f;put m=cookie n=30 r=11 t=3
Oktoberfest;g;ffffff ffffff ffffff;0284c7;argyle r=16 c=38bdf8,ffffff,ffffff;put m=pretzel n=11 r=16 t=0.7 gap=2
Barista;m;d6b08a e7c9a5 d6b08a;78350f;put m=coffee n=18 r=13 t=0.3 v=ffffff,ef4444,14b8a6
Beehive;g;f59e0b fbbf24 f59e0b;1c1917;hex r=12 c=d97706,fcd34d;put m=bee n=11 r=13 t=1 gap=4
Picnic Bugs;g;65a30d 84cc16 65a30d;dc2626;leaves n=24 r=18 c=4d7c0f,a3e635;put m=ladybug n=16 r=11 t=3 gap=2
Arachnophobia;m;581c87 6b21a8 581c87;ef4444;web n=16 max=210 rear=1 c=c4b5fd;put m=spider n=7 r=16 t=3 gap=4
Garden Race;g;a3e635 bef264 a3e635;f59e0b;put m=snail row=1 r=12 t=0 v=f59e0b,ec4899,38bdf8
Lily Pads;g;0f766e 14b8a6 0f766e;fbcfe8;cow n=16 r=13 c=166534;put m=frog n=11 r=14 t=0.6 gap=2
Sea Turtles;p;0891b2 22d3ee a5f3fc;fde68a;waterlight c=ffffff,cffafe;put m=turtle n=9 r=19 t=3 gap=4
Penguin Colony;p;7dd3fc e0f2fe ffffff;f97316;put m=penguin row=1 r=13 t=0.1 gx=1.7
Cat Cafe;g;fecdd3 ffe4e6 fecdd3;475569;put m=cat n=20 r=13 t=0.3 v=475569,f59e0b,f8fafc,1c1917
Dog Park;g;4ade80 86efac 4ade80;b45309;put m=dog,bone,tennis n=22 r=12 t=0.7
Bamboo Lunch;g;bbf7d0 dcfce7 bbf7d0;1c1917;bamboo n=13 c=4d7c0f,65a30d,3f6212;put m=panda n=9 r=16 t=0.3 gap=3
Woodland Friends;m;365314 4d7c0f 365314;f97316;put m=fox,bear,owl row=1 r=12 t=0.1
Hoot Hoot;p;0f172a 1e1b4b 0f172a;fde68a;stars c=fde68a,818cf8;put m=owl n=11 r=15 t=0.2 gap=3
Parrot Bay;g;15803d 22c55e 15803d;dc2626;leaves n=18 r=30 palm=1 c=166534,16a34a;put m=parrot n=10 r=17 t=0.3 gap=3 v=dc2626,2563eb,facc15
Crab Rave;p;7c3aed db2777 f97316;fde047;put m=crab n=16 r=15 t=0.8
Ink Cloud;p;1e1b4b 4c1d95 1e1b4b;f0abfc;splat n=12 r=13 c=7c3aed,c026d3;put m=octopus n=10 r=16 t=0.5 gap=3 v=f0abfc,67e8f9,fda4af
Seashore;p;fde68a fef3c7 fde68a;fb923c;put m=shell,starfish n=30 r=11 t=3 v=fda4af,fb923c,c4b5fd,ffffff
Blue Whale;p;0c4a6e 0369a1 0c4a6e;bfdbfe;put m=whale one=1
Dino Nuggets;g;fdba74 fed7aa fdba74;65a30d;put m=dino n=18 r=14 t=0.5 v=65a30d,0ea5e9,a855f7,ef4444
Abduction;p;0b1026 1e1b4b 0b1026;a3e635;nebula n=8 stars=90 a=0.35 c=4c1d95,14532d;put m=ufo n=8 r=18 t=0.4 gap=4
Area 51;m;14532d 166534 14532d;4ade80;digital r=6 f=0.09 s=2 c=166534,15803d,052e16;put m=alien n=13 r=13 t=0.3 gap=2
Zero Gravity;p;020617 0f172a 020617;f97316;nebula n=10 stars=150 a=0.35 c=1d4ed8,7c3aed;put m=astronaut,planetr,satellite n=12 r=16 t=3 gap=3
Toy Robots;g;fde047 fef08a fde047;ef4444;put m=robot n=18 r=13 t=0.2 v=94a3b8,38bdf8,fb7185
Goodnight Sky;p;1e1b4b 312e81 4c1d95;fde68a;clouds n=11 r=13 c=4338ca,5b52c9;put m=moon n=8 r=14 t=0.4 gap=5
Heatwave;g;0ea5e9 38bdf8 0ea5e9;facc15;put m=sun n=18 r=15 t=1
Singing In The Rain;p;475569 64748b 475569;ef4444;rain n=160 r=12 k=0.3 w=0.9 c=cbd5e1,94a3b8;put m=umbrella n=13 r=16 t=0.7 gap=2 v=ef4444,facc15,22c55e,3b82f6
Up And Away;p;7dd3fc bae6fd fef3c7;ef4444;clouds n=16 r=14 c=ffffff,f0f9ff;put m=balloon n=12 r=17 t=0.1 gap=2 v=ef4444,8b5cf6,22c55e,f97316
Harbour Day;g;0369a1 0284c7 0369a1;ef4444;waves c=1e3a8a,1d4ed8,60a5fa;put m=sailboat line=1 r=15 t=0.1 y=26
Gentlemen Racers;c;14532d 166534 14532d;fef3c7;put m=racecar row=1 r=14 t=0 gx=2.4 v=ef4444,facc15,38bdf8,f8fafc
School Run;g;93c5fd bfdbfe 93c5fd;facc15;put m=bus,bus,cone n=18 r=14 t=0.2
Pit Crew;m;1f2937 374151 1f2937;ef4444;plates r=22 k=0.2 c=4b5563,9ca3af;put m=wrench,wheel n=18 r=14 t=3 gap=1
Winners' Circle;c;7f1d1d b91c1c 7f1d1d;facc15;confetti n=80 r=4 c=facc15,ffffff;put m=trophy n=13 r=16 t=0.3 gap=2
Sunday League;g;16a34a 22c55e 16a34a;ffffff;slabs b=20/18/15803d/0,60/18/15803d/0,100/18/15803d/0,140/18/15803d/0,180/18/15803d/0;put m=football n=16 r=13 t=3 gap=2
Slam Dunk;g;1e3a8a 1d4ed8 1e3a8a;ea7a26;put m=basketball one=1
Sports Bag;g;0f766e 0d9488 0f766e;d9f99d;put m=football,basketball,tennis,baseball n=30 r=11 t=3 gap=0.6
Bowling Alley;c;c98a4b deb07a c98a4b;dc2626;parquet r=30 c=d9a566,cf9552;put m=pin n=16 r=15 t=0.5 gap=1
Player Two;m;4c1d95 6d28d9 4c1d95;22d3ee;put m=pad,joystick row=1 r=13 t=0.2
Side A;g;f97316 fb923c fbbf24;1e293b;put m=cassette row=1 r=13 t=0.1 gy=1.9 v=1e293b,dc2626,0f766e
Block Rocking;m;fde047 facc15 fde047;ec4899;bricks r=9 k=0.4 c=eab308,fef08a;put m=boombox n=10 r=17 t=0.4 gap=2 v=334155,ec4899,2563eb
Rock Legends;c;0b0e15 18181b 0b0e15;ef4444;put m=guitar n=15 r=17 t=1.6 gap=0 v=dc2626,facc15,38bdf8,f8fafc
Lights Camera;g;fbbf24 fcd34d fbbf24;1c1917;put m=camera,bulb n=20 r=13 t=0.6
Knight School;c;1e3a8a 2563eb 1e3a8a;facc15;put m=shield,sword row=1 r=13 t=0.1 v=2563eb,e2e8f0,dc2626,e2e8f0
Handle With Care;m;ef4444 f87171 ef4444;1c1917;put m=bomb n=20 r=14 t=1
Potion Shop;p;3b0764 4c1d95 3b0764;a3e635;put m=flask n=18 r=14 t=0.4 gap=1
Studio Mess;m;f5f5f4 fafaf9 f5f5f4;ef4444;splat n=16 r=9 c=ef4444,2563eb,facc15;put m=palette,pencil n=15 r=14 t=3 gap=2
Under The Tree;g;14532d 15803d 14532d;facc15;put m=gift,xmas,cane n=24 r=13 t=0.4
Sleigh Ride;p;1e40af 3b82f6 93c5fd;ffffff;confetti n=60 r=3 c=ffffff,e0f2fe;put m=snowman n=13 r=16 t=0.2 gap=2
Dutch Spring;p;7dd3fc bae6fd 7dd3fc;ec4899;put m=tulip row=1 r=13 t=0.1 gx=1.5 v=ec4899,facc15,ef4444,ffffff,a855f7
Sunflower Field;g;38bdf8 7dd3fc 38bdf8;facc15;put m=sunflower n=24 r=14 t=3
Valentine;p;fda4af fecdd3 fda4af;e11d48;icons i=heart r=6 c=fb7185,ffffff;put m=rose n=13 r=16 t=1 gap=2
Paddy's Day;p;14532d 166534 14532d;facc15;put m=clover,horseshoe n=28 r=12 t=3 gap=0
Squirrel Season;m;854d0e a16207 854d0e;fde68a;put m=acorn,maple n=30 r=11 t=3
Campout;m;1e293b 334155 14532d;f97316;ranges s=9 h=18 c=14532d,052e16;put m=tent,campfire n=11 r=15 t=0.1 gap=3
Red Lanterns;p;450a0a 7f1d1d 450a0a;facc15;clouds n=10 r=13 swirl=1 c=991b1b,facc15;put m=lantern n=12 r=16 t=0.2 gap=2
Lost Temple;m;365314 4d7c0f 365314;eab308;leaves n=16 r=28 palm=1 c=3f6212,65a30d;put m=pyramid,moai n=10 r=17 t=0.1 gap=3
Nesting Dolls;p;fef3c7 fffbeb fef3c7;dc2626;put m=doll line=1 r=17 t=0 gx=1.6 v=dc2626,2563eb,16a34a,f59e0b
Kabuki Theatre;m;0b0e15 1c1917 0b0e15;dc2626;stripes n=9 w=6 gap=6 c=14532d,9a3412;put m=mask n=9 r=18 t=0.2 gap=3
Dentist Visit;g;67e8f9 a5f3fc 67e8f9;ffffff;put m=tooth n=26 r=12 t=0.6
Sneakerhead;g;f0abfc f5d0fe f0abfc;1c1917;put m=sneaker row=1 r=13 t=0.1 v=ef4444,22c55e,3b82f6,facc15
Beach Shades;g;fb923c fda4af fde68a;111827;put m=shades n=24 r=13 t=0.8 v=111827,7c3aed,dc2626
Laundry Day;g;bae6fd e0f2fe bae6fd;dc2626;loops n=2 r=5 w=0.8 c=64748b;put m=sock n=24 r=12 t=0.4 v=dc2626,7c3aed,16a34a,f59e0b
Speedcuber;g;f8fafc ffffff f8fafc;ef4444;put m=rubik row=1 r=12 t=0.3
Moonshot;p;020617 0f172a 1e1b4b;ef4444;nebula n=9 stars=130 a=0.3 c=1d4ed8,be185d;put m=rocketb n=9 r=18 a=0.9 t=0.4 gap=3
Magic Show;c;4c0519 881337 4c0519;facc15;put m=tophat n=11 r=15 gap=3 t=0.6;stars c=facc15,ffffff
Deep Reef Crabs;p;134e4a 115e59 134e4a;ef4444;lava n=40 w=5 c=0f766e,14b8a6;put m=crab,shell,starfish n=17 r=13 t=1 gap=2
Viper Pit;p;fde68a facc15 fde68a;dc2626;leopard snake=1 r=12 c=92400e,fef3c7;put m=cobra n=9 r=16 t=0.3 gap=3
Rodeo Drive;m;fcd34d f59e0b fcd34d;7c2d12;loops n=2 r=24 w=2.4 c=78350f,92400e;put m=boot,horseshoe n=13 r=15 t=0.4 gap=2
El Toro;m;fbbf24 f59e0b fbbf24;7f1d1d;burst n=22 c=fde68a,none;put m=bull one=1
Highland Ram;m;14532d 166534 14532d;e7e5e4;plaid r=20 c=1e3a8a,facc15;put m=ram n=9 r=17 t=0.2 gap=3
Ticking Clock;c;1e293b 334155 1e293b;fde68a;gears n=14 r=15 c=475569,64748b;put m=stopwatch,hourglass n=11 r=15 t=0.4 gap=3
Lighthouse Bay;g;0c4a6e 0369a1 7dd3fc;ef4444;waves c=1e3a8a,2563eb,93c5fd;put m=lighthouse n=8 r=18 t=0.1 gap=4
Kite Festival;g;0284c7 38bdf8 0284c7;a855f7;clouds n=12 r=12 c=ffffff,e0f2fe;put m=kite n=13 r=15 t=0.8 gap=2 v=a855f7,ef4444,22c55e,f97316`.split('\n').forEach((t) => { const [n, fin, bg, acc, ...l] = t.split(';'); FIXED.push([n, l.map((x) => readLayer(x, true)), fin, bg.split(' ').map((c) => '#' + c), '#' + acc]); });
  `Three Bars;g;0f172a 1e293b 0f172a;facc15;hoops n=6 w=6 g=1.3 gap=6 c=facc15,f97316,ef4444
Bay Lines;c;fef3c7 fffbeb fef3c7;0f766e;hoops n=8 w=16 g=0.78 gap=4 x=-20 c=0f766e,14b8a6,fb7185
Beach Break;p;fde8c8 fef3c7 fde8c8;0ea5e9;wavecut y=0.42 gap=0.17 a=5 c=7dd3fc,0ea5e9,0369a1
Groovy Waves;g;4c0519 881337 4c0519;fb923c;wavecut y=0.35 gap=0.24 a=10 f=0.035 ph=1.4 c=e11d48,fb923c,fde047
Matterhorn;m;7dd3fc bae6fd 7dd3fc;ffffff;zigcut r=40 y=0.28 gap=0.26 a=20 c=ffffff,64748b,334155
Picket Line;g;16a34a 22c55e 16a34a;ffffff;zigcut r=18 y=0.45 a=11 c=ffffff
Picnic Dress;g;b91c1c dc2626 b91c1c;ffffff;polka r=6 c=ffffff
Confetti Dots;g;fafaf9 ffffff fafaf9;ec4899;polka r=8 alt=0.6 c=ec4899,0ea5e9,facc15
Ladder Of Moons;p;0f172a 1e1b4b 0f172a;fde68a;moons r=13 c=fde68a,6366f1
Over The Rainbow;g;7dd3fc bae6fd 7dd3fc;ffffff;arcs one=1 c=ef4444,f97316,facc15,22c55e,3b82f6,8b5cf6
Seventies Arches;m;f5ecd7 f5ecd7 f5ecd7;c2410c;arcs r=17 c=7c2d12,ea580c,fbbf24
Origami Band;c;1e3a8a 1d4ed8 1e3a8a;fb7185;fold r=28 w=18 c=fb7185,be123c
Zigzag Ribbon;g;fce7f3 fdf2f8 fce7f3;7c3aed;fold r=16 w=9 n=1 c=7c3aed,c4b5fd
Candy Rings;g;fdf2f8 fff7fb fdf2f8;f472b6;links r=16 w=4 n=1 c=f472b6,a78bfa,67e8f9
Copper Rings;c;022c22 064e3b 022c22;f0a878;links r=11 w=3 c=f0a878,b4532a
Night Hike;m;0b1220 111c33 0b1220;34d399;ridge n=6 r=13 w=1.6 c=34d399,22d3ee
Desert Ridge;m;7c2d12 b4532a f59e0b;fde68a;ridge n=4 r=22 w=3 a=12 s=9 c=fde68a,451a03
Detour;m;f59e0b fbbf24 f59e0b;1c1917;bigarrow c=1c1917
Skip Ahead;g;312e81 4338ca 312e81;22d3ee;bigarrow d=-14 c=22d3ee,f472b6
Danger Cross;m;facc15 fde047 facc15;0b0e15;saltire w=14 c=0b0e15
Total Eclipse;c;f97316 fb923c fbbf24;0b0e15;eclipse c=0b0e15,fff7cc d=0.12 k=0.9 in=0.06
Honey Moon;p;1e1b4b 312e81 1e1b4b;fbbf24;eclipse d=0.3 k=0.8 in=0.2 c=fbbf24,f472b6
Split Light;m;0f766e 14857b 0f766e;fef3c7;prism c=fef3c7,fb923c,fde047,fb7185
Pharmacy;g;ecfeff ffffff ecfeff;0891b2;pills r=6 c=ef4444,0891b2,fbbf24
Meteorite;m;0c0a1f 1a1440 0c0a1f;f472b6;pills r=3.4 k=0.8 c=f472b6,818cf8,22d3ee
Sonar;p;042f2e 134e4a 042f2e;5eead4;labyr n=6 w=3 c=5eead4,facc15
Broken Record;g;fdba74 fed7aa fdba74;7c2d12;labyr n=9 w=2 s=7 c=7c2d12,ea580c
Toy Windmills;g;bae6fd e0f2fe bae6fd;ef4444;pinwheel r=26 alt=1 c=ef4444,facc15,22c55e,3b82f6
Barn Quilt;m;fef3c7 fffbeb fef3c7;b91c1c;pinwheel r=20 c=b91c1c,1e3a8a
Butterfly Tiles;c;115e59 0f766e 115e59;fde68a;bowtie r=22 c=fde68a,0f766e
Circus Floor;g;f43f5e fb7185 f43f5e;ffffff;bowtie r=30 c=ffffff,f43f5e,facc15
Melted Crayons;p;a7f3d0 d1fae5 a7f3d0;7c3aed;tears r=10 c=7c3aed,f472b6,fb923c
Black Tears;m;e2e8f0 f1f5f9 e2e8f0;0b0e15;tears r=6.5 c=0b0e15
Billboard;m;0ea5e9 38bdf8 0ea5e9;fde047;torn c=fde047,ffffff
Ripped Denim;m;1e3a5f 2f5d8f 1e3a5f;e2e8f0;torn front=1 x=116 w=6 c=93b4d8,f1f5f9
Cloud Nine;p;60a5fa 93c5fd 60a5fa;ffffff;cloudbank r=14 c=dbeafe,ffffff
Pink Clouds;p;7c3aed db2777 fb923c;fbcfe8;cloudbank r=11 s=8 c=f9a8d4,fce7f3
Savannah Grass;m;f59e0b fbbf24 fde68a;78350f;grass n=60 w=3 h=0.6 c=78350f,a16207,451a03
Seagrass;p;0e7490 0891b2 67e8f9;064e3b;grass n=30 w=4 h=0.9 s=8 c=064e3b,059669,34d399
Maths Class;m;f8fafc ffffff f8fafc;2563eb;graph r=11 k=0.12 c=93c5fd,ef4444,2563eb
Harlequin Lane;c;4a044e 701a75 4a044e;fbbf24;diamonds r=26 c=fbbf24,4a044e,f0abfc
Casino Runner;g;14532d 166534 14532d;ef4444;diamonds r=14 n=2 gap=6 h=0.8 c=ef4444,ffffff
Centre Circle;g;15803d 16a34a 15803d;ffffff;pitchlines w=1.8 c=ffffff,166534
Hardwood;c;d9a566 e8bc80 d9a566;1e3a8a;pitchlines w=2.6 c=1e3a8a
Broadcasting;m;111827 1f2937 111827;22d3ee;signal r=14 c=22d3ee,f43f5e
Muddy Paws;g;fef3c7 fffbeb fef3c7;78350f;tracks m=pawprint r=6.5 w=10
Beach Walk;p;fde68a fcd9a0 fde68a;b45309;tracks m=foot r=8 c=c98a3c,b5772d,a16207
Hypno Red;g;fef2f2 ffffff fef2f2;dc2626;bigspiral n=5 w=5 c=dc2626
Violin Strings;c;3b0a0a 5b1414 3b0a0a;e9c46a;strings n=22 w=0.9 c=e9c46a,f8e3a6
Sunset Blinds;m;f97316 fb7185 c026d3;1e1b4b;blinds r=10 n=6 c=1e1b4b
Science Fair;g;e0f2fe f0f9ff e0f2fe;7c3aed;orbits n=4 w=2.2 c=7c3aed,06b6d4,f43f5e,f59e0b
Ice Cream Parlour;g;fef3c7 fffbeb fef3c7;fb7185;scallops r=12 c=fb7185,a7f3d0
Opera Night;c;3f0a14 5f0f1f 3f0a14;fbbf24;scallops r=18 c=7f1d1d,b91c1c,fbbf24
Prison Wall;m;78716c 8a837d 78716c;f5f5f4;tally r=12 w=1.5 c=f5f5f4
Get Well Soon;g;ffffff ffffff ffffff;ef4444;plusfade r=7 c=ef4444
Static Shock;m;18181b 27272a 18181b;a3e635;plusfade r=9 rear=1 c=a3e635,facc15
Afterburner;c;0b0e15 171a24 0b0e15;f97316;slats n=9 w=18 c=ef4444,f97316,facc15
Tricolore Speed;g;f8fafc ffffff f8fafc;16a34a;slats n=11 w=13 x=-10 d=46 c=16a34a,dc2626
Go-Go Dots;g;fef3c7 fffbeb fef3c7;ea580c;targets r=16 c=ea580c,fde68a,0f766e
Street Party;g;38bdf8 7dd3fc 38bdf8;facc15;pennants r=11 c=ef4444,facc15,22c55e,ffffff
Summer Slice;g;a7f3d0 d1fae5 a7f3d0;ef4460;put m=melonslice n=22 r=12 t=1.5
Amalfi Lemons;g;1d4ed8 3b82f6 1d4ed8;facc15;put m=lemon n=24 r=12 t=2
Fruit Bowl;g;fef3c7 fffbeb fef3c7;7c3aed;put m=grapes,pear,kiwi,lemon n=26 r=12 t=0.8
Farmers Market;m;fde8c8 fdf0dc fde8c8;6d28d9;put m=eggplant,broccoli,cheese n=24 r=12 t=0.6
Brunch;g;93c5fd bfdbfe 93c5fd;d9a05b;put m=pancakes row=1 r=13 t=0
Boba Run;p;c4b5fd ddd6fe c4b5fd;f472b6;put m=bubbletea n=20 r=13 t=0.4 v=e7c9a5,f9a8d4,a7f3d0
Boulangerie;m;1e3a8a 27489c 1e3a8a;d98e3a;put m=croissant n=20 r=13 t=1.5
Chocolate Box;c;fde8d0 fdf1e3 fde8d0;5b2e12;put m=chocbar row=1 r=12 t=0.2
Gingerbread Village;g;b91c1c dc2626 b91c1c;b4692a;put m=gingerbread n=20 r=13 t=0.5
Bunny Hill;p;86efac bbf7d0 86efac;e7e5e4;put m=rabbit row=1 r=13 t=0.1 v=e7e5e4,b4692a,57534e
Mud Bath;m;7c4a21 92602f 7c4a21;f9a8d4;put m=pig n=17 r=14 t=0.4
Farmyard;g;4ade80 86efac 4ade80;f9a8d4;put m=pig,sheep,rabbit row=1 r=13 t=0.1
Black Sheep;m;65a30d 84cc16 65a30d;f5f5f4;put m=sheep n=18 r=13 t=0.2 v=f5f5f4,f5f5f4,f5f5f4,292524
Eucalyptus;p;a7c4a0 c5dcbf a7c4a0;94a3b8;put m=koala one=1
Safari Park;m;eab308 fbbf24 eab308;7c8ba1;put m=lion,elephant n=16 r=15 t=0.2
Open Water;p;0369a1 0ea5e9 0369a1;475569;put m=sharkfin n=14 r=17 t=0.4
Ballet;p;1e3a8a 2747a8 1e3a8a;ffffff;put m=swan n=14 r=16 t=0.2
Miami Birds;g;67e8f9 a5f3fc 67e8f9;f472b6;put m=flamingo,toucan n=17 r=15 t=0.2
Monarchs;p;fef9c3 fefce8 fef9c3;f97316;put m=butterflyb n=18 r=14 t=2 v=f97316,3b82f6,a855f7
Pond Skaters;p;166534 15803d 166534;14b8a6;put m=dragonfly n=17 r=15 t=2.4 v=14b8a6,f43f5e,facc15
Spiky Friends;m;bbf7d0 dcfce7 bbf7d0;78350f;put m=hedgehog n=18 r=14 t=0.2
Skate Park;m;64748b 94a3b8 64748b;ef4444;put m=skateboard n=17 r=15 t=2 v=ef4444,22c55e,8b5cf6
Surf Shop;g;5eead4 99f6e4 5eead4;fb923c;put m=surfboard row=1 r=14 t=0.1 gx=1.4 v=fb923c,f43f5e,3b82f6,facc15
Roller Derby;g;4c1d95 6d28d9 4c1d95;ec4899;put m=rollerskate row=1 r=13 t=0.2
One Hundred And Eighty;c;14532d 166534 14532d;dc2626;put m=dart n=13 r=16 t=0.2
Title Fight;g;1d4ed8 2563eb 1d4ed8;dc2626;put m=glove one=1
Tour De Fields;g;fde047 fef08a fde047;1c1917;put m=bike n=15 r=15 t=0.2
Air Rescue;g;38bdf8 7dd3fc 38bdf8;f59e0b;put m=helicopter n=14 r=16 t=0.3 v=f59e0b,ef4444,22c55e
Deep Blue Subs;p;0e7490 0891b2 0e7490;facc15;put m=submarine n=14 r=16 t=0.3
Model Railway;m;4d7c0f 65a30d 4d7c0f;dc2626;put m=loco row=1 r=13 t=0 v=1e293b,1d4ed8,166534
City Traffic;m;cbd5e1 e2e8f0 cbd5e1;ef4444;put m=trafficlight,stopsign row=1 r=12 t=0
Treasure Hunt;c;7c4a21 92602f 7c4a21;facc15;put m=compassb,mapt n=18 r=14 t=0.6
Crown Jewels;c;581c87 6b21a8 581c87;facc15;put m=crownb n=18 r=14 t=0.4
Living Room;m;0f766e 14857b 0f766e;f97316;put m=sofa,lamp,tv row=1 r=13 t=0
Toy Box;g;fda4af fecdd3 fda4af;8b5cf6;put m=teddy,yoyo,paperboat n=20 r=13 t=0.4
Hidden Island;p;0891b2 22d3ee 0891b2;16a34a;put m=island,volcanob n=14 r=16 t=0.1
Abracadabra;c;312e81 3730a3 312e81;facc15;put m=wizardhat n=17 r=14 t=0.4
Buccaneers;m;7f1d1d 991b1b 7f1d1d;1c1917;put m=piratehat,mapt n=17 r=14 t=0.3
Weather Forecast;g;e0f2fe f0f9ff e0f2fe;38bdf8;put m=raincloud,rainbowt,bolt3 n=20 r=13 t=0.2
Desktop;m;0f766e 0d9488 0f766e;ffffff;put m=cursor,floppy,battery n=22 r=12 t=0.2`.split('\n').forEach((t) => { const [n, fin, bg, acc, ...l] = t.split(';'); FIXED.push([n, l.map((x) => readLayer(x, true)), fin, bg.split(' ').map((c) => '#' + c), '#' + acc]); }); // (the next hundred)
  `Midnight Hotel;c;0d1b2a 16293d 0d1b2a;d4af37;setback r=26 c=d4af37,1f3a55,d4af37,f4e4a6
Emerald Lounge;c;022c22 064e3b 022c22;d4af37;fanburst n=9 r=0.95 c=d4af37,0f766e,f4e4a6
Flapper;g;1a1a1f 26262e 1a1a1f;f4e4a6;fanburst n=7 r=0.7 two=1 c=f4e4a6,c08497,d4af37
Elevator Doors;c;3b0a1e 5b1230 3b0a1e;e0b36a;frames n=6 w=2 c=e0b36a,f6d9a8
Phonograph;m;f0e2c8 f7ecd6 f0e2c8;7c2d12;put m=gramoph n=16 r=14 t=0.3
Gumshoe;m;8a7a63 a08f76 8a7a63;1c1917;put m=fedora n=17 r=14 t=0.4
Googie Sign;g;7fd8d0 a5e6e0 7fd8d0;f26d5b;sputnik n=14 r=16 c=f26d5b,fdf6e3,ffc94d
Kidney Table;m;fdf6e3 fffaf0 fdf6e3;2a9d8f;boomerang n=18 r=13 c=2a9d8f,f4a261,264653
Pink Convertible;c;f7a8b8 fbc4cf f7a8b8;ffffff;tailfin c=ffffff,9ca3af
Milk Bar;g;8fd3e8 b4e3f1 8fd3e8;ef4444;put m=milkshake row=1 r=13 t=0
Tiki Hour;p;0f766e 128a80 0f766e;f43f5e;put m=cocktail n=18 r=13 t=0.4
Rock Around;c;fde68a fef0b0 fde68a;dc2626;put m=jukebox n=15 r=14 t=0.2
Peace Van;g;f59e0b fbbf24 f59e0b;ffffff;daisies n=15 r=18 c=facc15,ffffff,f472b6,fb7185
Daisy Dress;g;ec4899 f472b6 ec4899;facc15;daisies one=1 p=12 c=facc15,ffffff
Space Lounge;m;f5f5f4 ffffff f5f5f4;ea580c;capsules r=21 c=ea580c,fdba74,f5f5f4
Hotline;m;facc15 fde047 facc15;ef4444;put m=rotary n=16 r=14 t=0.4
Checkmate Mini;g;fafafa ffffff fafafa;0b0e15;halfmoons r=15 k=2 c=0b0e15
Swinging City;g;f8fafc ffffff f8fafc;2563eb;corners n=4 r=17 w=8 two=1 c=2563eb,dc2626
Camper Van;m;f3e3c3 f9eed8 f3e3c3;c2410c;supergraphic w=6 c=7c2d12,c2410c,f59e0b
Rainbow Rink;g;312e81 4338ca 312e81;f472b6;supergraphic w=5 c=ef4444,f59e0b,22c55e,38bdf8
Grandma's Kitchen;m;b45309 c8641a b45309;fde68a;capsules r=15 c=fde68a,7c2d12
Mirror Ball;c;1e1033 2d1a4d 1e1033;f0abfc;put m=discoball n=15 r=15 t=0.2
Blobby;p;1e1b4b 312e81 1e1b4b;f43f5e;put m=lavalamp n=16 r=14 t=0.2 v=f43f5e,22c55e,f59e0b
Avocado Suite;m;6b7a2a 7f9135 6b7a2a;f3e3c3;ovals r=17 h=1.5 c=f3e3c3,c2410c,f59e0b
Sunken Lounge;m;7c2d12 9a3a18 7c2d12;f59e0b;frames n=5 w=5 c=f59e0b,ea580c,fde68a
Night Highway;c;12062b 2a0f57 12062b;f472b6;gridland w=1.1 c=f472b6,fb923c
Digital Desert;c;031a2b 06304d 031a2b;22d3ee;gridland w=1 y=0.55 c=22d3ee
Hi-Fi;g;f1ede4 f8f5ee f1ede4;dc2626;tapes w=5 c=dc2626,f59e0b,1d4ed8
Jazzercise;g;a7f3d0 cffafe a7f3d0;ec4899;squiggle n=20 r=13 c=ec4899,7c3aed,facc15
Power Suit;m;1d4ed8 3b6df0 1d4ed8;facc15;battle r=9 n=4 w=3 c=facc15,f472b6
Video Night;m;7c3aed 8f55f0 7c3aed;ef4444;put m=vhs n=18 r=14 t=0.5
Arcade Rug;m;171033 21184a 171033;22d3ee;ticks r=10 w=3.4 c=22d3ee,f472b6,facc15
Tracksuit Turquoise;m;14b8a6 2cc9b8 14b8a6;7c3aed;shell s=3 c=14b8a6,7c3aed,f8fafc,f472b6
Ski Jacket;m;1e293b 2b3a52 1e293b;facc15;shell s=8 c=1e293b,ef4444,facc15,0ea5e9
Link Cable;m;7c3aed 9462f5 7c3aed;c4b5a0;put m=handheld n=16 r=14 t=0.5 v=c4b5a0,ef4444,facc15,22c55e
Kids Channel;g;f97316 fb8b3c f97316;ffffff;tilt r=13 a=0.5 c=22c55e,ffffff,7c3aed
Curly Straw;g;fef9c3 fffbe0 fef9c3;22c55e;squiggle n=9 r=26 c=22c55e,ec4899,0ea5e9
You Are Online;m;0e7490 1189a8 0e7490;d6d3d1;put m=dialup n=17 r=14 t=0.1
Aqua Buttons;p;e0f2fe f0f9ff e0f2fe;0ea5e9;orbs n=16 r=15 c=0ea5e9,22c55e,f97316
Lip Gloss;p;f9a8d4 fbcfe8 f9a8d4;ffffff;twinkle n=20 r=15 c=ffffff,ec4899
Planet Chat;c;1e1b4b 2f2a78 1e1b4b;a5b4fc;twinkle n=13 r=20 ring=1 c=e0e7ff,f0abfc
Text Me Back;g;bae6fd dbf1fe bae6fd;ec4899;put m=flipphone n=17 r=14 t=0.5 v=ec4899,cbd5e1,22c55e
Mix CD;c;a855f7 bb78fa a855f7;67e8f9;put m=disc2 n=15 r=15 t=1
Jelly Case;p;a3e635 bef264 a3e635;0ea5e9;orbs n=7 r=26 c=0ea5e9,f472b6
Warp Lane;c;050816 0b1230 050816;22d3ee;hyperlane n=16 w=2 c=22d3ee,a855f7,f8fafc
Shield Generator;c;0b1f2a 123344 0b1f2a;34d399;forcefield c=34d399,a7f3d0
Docking Bay;m;d6dae2 e6e9ef d6dae2;f97316;corners n=3 r=22 w=11 front=1 c=f97316,334155
Rush Hour 2090;p;4c1d95 7c3aed db2777;67e8f9;put m=hovercar n=15 r=16 t=0.1 v=22d3ee,fde047,fb7185
Delivery Drones;m;f1f5f9 ffffff f1f5f9;334155;put m=drone n=16 r=14 t=0.4 v=334155,0ea5e9
Re-Entry;g;0c4a6e 0a6394 0c4a6e;f97316;put m=capsule n=15 r=15 t=0.8
Loose Tiles;m;1f2937 2b3a4f 1f2937;fbbf24;tilt r=16 a=0.8 c=fbbf24
Pastel Drop;g;fff1f2 fff8f8 fff1f2;a78bfa;tilt r=10 a=0.26 c=a78bfa,fda4af,7dd3fc
Orange Slices;g;fff7ed ffffff fff7ed;f97316;halfmoons r=12 c=f97316,fdba74
Night And Day;m;1e293b 27364d 1e293b;fde68a;halfmoons r=19 k=3 c=fde68a,64748b
Lemon Leaf;p;ecfccb f5fde0 ecfccb;65a30d;leaftile r=17 c=65a30d,bef264,facc15
Coffee Beans;m;d6b98a e2cba4 d6b98a;5b3416;leaftile r=24 c=5b3416
Two Of A Kind;p;fef3c7 fffbeb fef3c7;0891b2;ovals r=24 h=0.9 c=0891b2,f472b6
Cello Wrap;c;f8fafc ffffff f8fafc;6366f1;ovals r=11 h=2.6 c=6366f1,14b8a6,f59e0b
Wind Map;m;0f2a3d 173c56 0f2a3d;7dd3fc;ticks r=7 w=1.6 turn=1 c=7dd3fc,e0f2fe
Magnet;m;f1f5f9 ffffff f1f5f9;dc2626;ticks r=10 w=2.6 turn=1 c=dc2626,334155
Pond Ripple;p;0e7490 1189a8 0e7490;cffafe;corners n=8 r=9 w=3 c=cffafe
Transmitter;c;111827 1b2536 111827;a3e635;corners n=6 r=13 w=2 front=1 two=1 c=a3e635,22d3ee
Drawbridge;m;a8a29e bab4b0 a8a29e;44403c;battle r=14 n=2 w=6 c=44403c
Green Board;c;14532d 1a6a3a 14532d;fcd34d;battle r=6 n=6 w=1.6 c=fcd34d
Friendship Beads;p;fdf2f8 fff8fc fdf2f8;ec4899;beads n=5 r=3.4 c=d4d4d8,ec4899,22c55e,facc15,3b82f6
Counting Frame;m;d9a566 e4b67c d9a566;dc2626;beads n=4 r=5 a=0 c=78350f,dc2626,1d4ed8,16a34a
Rabbit Hole;c;fae8ff fdf4ff fae8ff;86198f;frames n=7 w=2.6 a=0.12 c=86198f,d946ef
Picture Frames;m;7f1d1d 951f1f 7f1d1d;fbbf24;frames n=4 w=5 a=0.3 c=fbbf24,fef3c7
Rally Tail;g;f8fafc ffffff f8fafc;dc2626;wedge n=3 x=190 c=dc2626,1e3a8a,facc15
Peacock Tail;c;042f2e 0b4a48 042f2e;2dd4bf;wedge n=7 x=150 y=0.2 c=2dd4bf,3b82f6,a3e635
Garlic Bread;m;b45309 c8641a b45309;fafaf9;put m=garlic n=20 r=13 t=0.6
Root Vegetables;g;d9f99d e6fcc0 d9f99d;f43f5e;put m=radish,garlic,peas n=22 r=13 t=0.8
Pea Soup;m;fef9c3 fffbe0 fef9c3;22c55e;put m=peas n=20 r=14 t=1.4
Bento Box;g;fb7185 fc93a2 fb7185;f8fafc;put m=onigiri n=18 r=13 t=0.4
Noodle Bar;m;1c1917 2b2624 1c1917;dc2626;put m=ramen n=16 r=14 t=0.1
Steamer Basket;m;0f766e 128a80 0f766e;fef3c7;put m=dumpling row=1 r=12 t=0.1
Manta Glide;p;38bdf8 7dd3fc 38bdf8;475569;put m=stingray n=15 r=15 t=1
Aquarium Shop;p;1e40af 2753d4 1e40af;fb923c;put m=seahorse,stingray n=17 r=14 t=0.3 v=fb923c,facc15,f472b6
Bin Night;m;4d7c0f 5f9614 4d7c0f;78716c;put m=raccoon n=16 r=14 t=0.2
Northern Woods;m;c7d2c4 dbe3d9 c7d2c4;78350f;put m=moose one=1
Bug Collection;c;fef3c7 fffbeb fef3c7;0ea5e9;put m=beetle row=1 r=12 t=0 v=0ea5e9,16a34a,dc2626,7c3aed
Picnic Thieves;m;fecaca fee2e2 fecaca;7f1d1d;put m=antb n=20 r=12 t=2
Country Club;g;15803d 1a964a 15803d;ffffff;put m=golf n=17 r=14 t=0.2
Ping Pong;g;1d4ed8 2f62ea 1d4ed8;dc2626;put m=paddle n=18 r=14 t=1 v=dc2626,1c1917
Feather Shot;g;f0abfc f5c8fd f0abfc;f8fafc;put m=shuttle row=1 r=13 t=0.1
Sherwood;m;166534 1b7a40 166534;facc15;put m=bow n=15 r=15 t=0.3
Cork Board;m;c99a62 d6ac79 c99a62;ef4444;put m=pushpin n=21 r=13 t=0.6 v=ef4444,3b82f6,facc15,22c55e
Office Hours;m;f8fafc ffffff f8fafc;38bdf8;put m=clip,pushpin n=24 r=12 t=1.6 v=38bdf8,f472b6,facc15
Cutlery Drawer;m;be123c d11a48 be123c;e2e8f0;put m=forkspoon n=20 r=14 t=1
Tea For Three;p;fbcfe8 fde2f0 fbcfe8;3b82f6;put m=teacup row=1 r=13 t=0
Souvenir Shop;p;1e3a8a 2747a8 1e3a8a;e0f2fe;put m=snowglobe row=1 r=13 t=0
Strike A Match;m;1c1917 2b2624 1c1917;dc2626;put m=matches row=1 r=12 t=0.1
Rocket Belt;c;f97316 fb8b3c f97316;cbd5e1;put m=jetpack n=15 r=15 t=0.4
B-Movie;g;65a30d 7cbd14 65a30d;f43f5e;put m=raygun n=17 r=14 t=0.4
Gumball;g;fef2f2 ffffff fef2f2;ef4444;orbs n=26 r=9 c=ef4444,3b82f6,facc15,22c55e
Polar Star;m;0c2340 12335c 0c2340;e2e8f0;twinkle n=9 r=26 w=0.5 c=e2e8f0,7dd3fc
Sunset Express;p;f97316 fb7185 a855f7;fff7ed;hyperlane n=9 w=4 c=fff7ed,fde68a
Beehive Shield;m;fbbf24 fcd34d fbbf24;78350f;forcefield c=78350f,b45309
Dandelion;p;4ade80 7ee7a4 4ade80;ffffff;sputnik n=8 r=24 c=ffffff,f0fdf4
Paper City;p;fecdd3 ffe0e4 fecdd3;be123c;setback r=38 c=fda4af,fb7185,f43f5e,be123c`.split('\n').forEach((t) => { const [n, fin, bg, acc, ...l] = t.split(';'); FIXED.push([n, l.map((x) => readLayer(x, true)), fin, bg.split(' ').map((c) => '#' + c), '#' + acc]); }); // (Time Travel, and fifty plain ones)
  `Pageant;g;fdf2f8 fff8fc fdf2f8;be185d;sash w=22 x=40 c=be185d,fbbf24
Racing Teal;c;042f2e 0a4744 042f2e;2dd4bf;sash w=12 x=20 two=1 c=2dd4bf,f8fafc
Bar Chart;m;f1f5f9 ffffff f1f5f9;2563eb;stairs n=9 c=2563eb,93c5fd
Terraced Fields;p;bae6fd dbf1fe bae6fd;15803d;stairs n=16 back=1 g=9 c=15803d,65a30d,bef264
Braided Loaf;m;7c2d12 93370f 7c2d12;fbbf24;braid r=11 w=6 c=fbbf24,f59e0b,fde68a
Double Helix Pink;c;1e1b4b 2b2768 1e1b4b;f472b6;braid r=8 w=4 f=1.6 two=1 c=f472b6,22d3ee
Shark Smile;m;0c4a6e 0f6190 0c4a6e;f8fafc;trirow r=14 k=0.2 c=f8fafc
Circus Trim;g;fef3c7 fffbeb fef3c7;dc2626;trirow r=26 k=0.05 c=dc2626,1d4ed8,facc15
Egg Timer;m;0f766e 128a80 0f766e;fde68a;glasses r=20 c=fde68a,f97316
Butterfly Board;p;f5d0fe fae5ff f5d0fe;a21caf;glasses r=32 c=a21caf,f0abfc
Tadpole Pond;p;a7f3d0 d1fae5 a7f3d0;065f46;commas r=10 c=065f46
Paisley Lite;m;7f1d1d 951f1f 7f1d1d;fde68a;commas r=16 c=fde68a,fb923c
Tape Measure;m;facc15 fde047 facc15;1c1917;ruler r=5 w=1.6 c=1c1917,dc2626
Thermometer;g;f8fafc ffffff f8fafc;ef4444;ruler r=9 w=3.4 c=38bdf8,ef4444
Guilded;c;14213d 1e3059 14213d;fca311;rosette n=9 w=1.6 c=fca311,ffe0a3
Venn;g;ffffff ffffff ffffff;ef4444;rosette n=3 w=6 c=ef4444,3b82f6,facc15
Gravel Bank;m;64748b 7b8aa0 64748b;e2e8f0;pebbles n=26 r=13 c=e2e8f0,cbd5e1,94a3b8,d6c7b0
Moon Rocks;m;3f3f46 52525b 3f3f46;e4e4e7;pebbles n=9 r=26 c=d4d4d8,a1a1aa
Chain Reaction;g;0ea5e9 38b6f1 0ea5e9;f8fafc;dominoes n=11 c=f8fafc,0c4a6e
Bookshelf;m;5b3416 6e411d 5b3416;ef4444;dominoes n=17 c=b91c1c,1d4ed8,15803d,d97706,e7d8b5
Tarmac;m;27272a 343438 27272a;facc15;roadway r=12 c=f8fafc,facc15
Desert Road;m;d9a566 e8bc80 d9a566;1c1917;roadway r=20 c=1c1917,7c2d12
Royal Decree;c;f3e3c3 f9eed8 f3e3c3;b91c1c;seal n=14 w=2.4 c=b91c1c,f3a4a4
Blue Ribbon;g;fefce8 fffef5 fefce8;1d4ed8;seal n=22 w=1.6 star=1 c=1d4ed8,f8fafc
Tuscany;p;fdba74 fed7aa fdba74;65a30d;hillsides s=3 c=a3b18a,65a30d,3f6212
Violet Dusk;p;312e81 7c3aed fb7185;1e1b4b;hillsides s=9 c=6d28d9,4c1d95,1e1b4b
Pit Exit;g;dc2626 ef4444 dc2626;f8fafc;skewcheck r=12 to=150 c=f8fafc
Loose Chessboard;m;d6b98a e2cba4 d6b98a;3f2410;skewcheck r=19 to=220 c=3f2410
Stunt Plane;g;0ea5e9 38bdf8 7dd3fc;f8fafc;loopline r=14 w=3 c=f8fafc
Curly Cable;m;facc15 fde047 facc15;1c1917;loopline r=8 w=2 two=1 c=1c1917,dc2626
Star Echo;g;172554 1e3a8a 172554;facc15;nestars n=5 c=facc15,1e3a8a,f8fafc,1e3a8a,ef4444
Mint Star;c;ecfdf5 f5fffa ecfdf5;059669;nestars n=4 p=6 k=0.6 c=059669,a7f3d0
Love Tunnel;g;fecdd3 ffe4e8 fecdd3;e11d48;nesthearts n=5 c=e11d48,fecdd3,fb7185,fecdd3,be123c
Heart Of Coal;m;1c1917 2b2624 1c1917;ef4444;nesthearts n=2 c=44403c,ef4444
Belt Holes;m;78350f 8c4015 78350f;fbbf24;eyelets r=8 c=fbbf24,451a03
Mint Rings;p;f0fdfa ffffff f0fdfa;14b8a6;eyelets r=13 c=14b8a6,f472b6
Matinee;g;fef3c7 fffbeb fef3c7;1d4ed8;kelp n=15 r=18 c=1d4ed8,f97316,16a34a
Rock Pool;p;155e75 1a7690 155e75;5eead4;kelp n=26 r=11 c=5eead4,2dd4bf
Express Parcel;g;b45309 cd6410 b45309;fef3c7;slantbrick r=9 k=3 c=fef3c7,fcd34d
Berry Blocks;m;4c0519 6b0a26 4c0519;fb7185;slantbrick r=16 k=1.6 c=fb7185,be123c,881337
Seahorse Tail;c;0c4a6e 0e5f8d 0c4a6e;7dd3fc;esses r=11 w=3 c=7dd3fc
Coral Snake Bends;m;1c1917 2b2624 1c1917;ef4444;esses r=18 w=6 c=ef4444,facc15
Two Tone Mint;g;a7f3d0 bdf7dd a7f3d0;111827;halfsplit x=100 c=111827
Plum And Peach;m;fdba74 fdc88f fdba74;6b21a8;halfsplit x=78 c=6b21a8,fff7ed
Cloister;m;e7d8b5 f0e5ca e7d8b5;57534e;archway r=13 c=a8926a,57534e
Rainbow Doors;g;fff7ed ffffff fff7ed;ef4444;archway r=24 c=ef4444,f59e0b,22c55e,3b82f6
Equal Loudness;c;0b0e15 171a24 0b0e15;22c55e;comb r=8 f=0.35 c=22c55e,facc15
Felt Tips;g;fef9c3 fffbe0 fef9c3;ef4444;comb r=15 f=0.2 c=ef4444,f97316,22c55e,3b82f6,8b5cf6
Office Block;m;334155 40506a 334155;fde68a;windowpanes r=17 c=1e293b,fde68a
Quilted Navy;c;f8fafc ffffff f8fafc;1e3a8a;windowpanes r=11 gap=1 c=1e3a8a,bfdbfe
Big Band;c;4c0519 6b0a26 4c0519;facc15;put m=trumpet n=17 r=14 t=0.6
Marching Band;g;1d4ed8 2f62ea 1d4ed8;ef4444;put m=drumb,trumpet n=18 r=14 t=0.3
Orchestra Pit;c;14532d 1a6a3a 14532d;b45309;put m=violin n=17 r=14 t=0.6
Mariachi;g;0f766e 128a80 0f766e;f97316;put m=maracas,trumpet n=19 r=13 t=0.6 v=f97316,ec4899,facc15
Toolshed;m;fde68a fef0b0 fde68a;94a3b8;put m=hammer,saw n=17 r=14 t=0.7
Lumber Yard;m;15803d 1a964a 15803d;cbd5e1;put m=saw line=1 r=16 t=0
Mop Up;g;fef9c3 fffbe0 fef9c3;3b82f6;put m=bucket n=18 r=14 t=0.4 v=3b82f6,ef4444,22c55e
Garden Centre;p;fbcfe8 fde2f0 fbcfe8;22c55e;put m=wateringcan,bucket n=17 r=14 t=0.2 v=22c55e,f97316,3b82f6
Toboggan;g;e0f2fe f0f9ff e0f2fe;dc2626;put m=sled n=16 r=15 t=0.4
Ice Rink;p;38bdf8 7dd3fc 38bdf8;f8fafc;put m=iceskate,flake n=18 r=14 t=0.3
Blizzard;p;1e3a8a 2747a8 1e3a8a;e0f2fe;put m=flake n=24 r=12 t=1
Grandmaster;c;7c2d12 93370f 7c2d12;f8fafc;put m=knight,pawn row=1 r=13 t=0
Endgame;m;d6b98a e2cba4 d6b98a;1c1917;put m=pawn n=20 r=13 t=0.3 v=1c1917,f8fafc
Bones Night;m;7f1d1d 951f1f 7f1d1d;f8fafc;put m=domino n=20 r=13 t=1.2
Card Sharp;c;166534 1b7a40 166534;f8fafc;put m=spade row=1 r=13 t=0.1
Kiwi Crossing;m;84cc16 9adb35 84cc16;78350f;put m=kiwib n=17 r=14 t=0.1
Treetops;g;7dd3fc a5e0fd 7dd3fc;fbbf24;put m=giraffe one=1
Swamp Things;m;a16207 b8750d a16207;16a34a;put m=crocodile n=15 r=16 t=0.2
Tropic Wall;p;fb923c fdab66 fb923c;84cc16;put m=gecko n=18 r=14 t=3 v=84cc16,06b6d4,ec4899
Dusk Bats;m;f59e0b fbbf24 f59e0b;3b2a55;put m=batb n=17 r=15 t=0.4
Cheese Chase;g;60a5fa 86bcfc 60a5fa;94a3b8;put m=mouse,cheese n=19 r=13 t=0.2
Park Bench;m;bef264 d3f78f bef264;b45309;put m=squirrel n=17 r=14 t=0.2
Harbour Dinner;p;1e3a5f 274b7a 1e3a5f;dc2626;put m=lobster,lemon n=18 r=14 t=0.7
Midnight Zone;p;0c0a1f 171338 0c0a1f;c084fc;put m=jellyb n=15 r=15 t=0.4 v=c084fc,22d3ee,f472b6
Reef Family;p;0ea5e9 22b8f5 0ea5e9;f97316;put m=clownfish n=18 r=14 t=0.3
Belgian Morning;g;fda4af fecdd3 fda4af;d97706;put m=waffle,strawberry n=21 r=13 t=0.7
Breakfast Bar;g;fef08a fef7bd fef08a;38bdf8;put m=toaster,kettle,fryingpan n=17 r=14 t=0.1
Tea Break;m;bfdbfe d6e8ff bfdbfe;ef4444;put m=kettle,teacup row=1 r=13 t=0
Fry Up;m;ef4444 f36666 ef4444;1c1917;put m=fryingpan,bacon n=18 r=14 t=0.6
Condiments;g;fafaf9 ffffff fafaf9;dc2626;put m=ketchup row=1 r=13 t=0 v=dc2626,facc15,16a34a
Bake Sale;m;5eead4 8df0e0 5eead4;d97706;put m=piece n=18 r=14 t=0.5
Streaky;m;fef3c7 fffbeb fef3c7;dc2626;put m=bacon line=1 r=15 t=0
Peach Fuzz;p;fff1e6 fff8f2 fff1e6;fb923c;put m=peach n=21 r=13 t=0.5
Post Office;m;fca5a5 fdc0c0 fca5a5;3b82f6;put m=mailbox,envelope n=18 r=14 t=0.2
Love Letters;p;be185d d1246d be185d;f8fafc;put m=envelope n=18 r=14 t=0.6
Raffle Night;g;4c1d95 6026b5 4c1d95;facc15;put m=ticket n=19 r=14 t=0.7 v=facc15,f472b6,67e8f9
Film Set;c;facc15 fddc4d facc15;1c1917;put m=clapper,ticket n=18 r=14 t=0.4
Clean Energy;p;4ade80 7ee7a4 4ade80;f8fafc;put m=turbine n=16 r=15 t=0.1
Countryside;m;86efac abf5c6 86efac;dc2626;put m=barn,tractor row=1 r=13 t=0
Funfair;g;1e1b4b 2b2768 1e1b4b;7c3aed;put m=ferris n=14 r=16 t=0.1 v=7c3aed,06b6d4,ec4899
Three Feathers;p;fefce8 fffef5 fefce8;0ea5e9;put m=featherb n=20 r=14 t=2 v=0ea5e9,16a34a,f43f5e
Power Cut;c;1c1917 2b2624 1c1917;f8fafc;put m=candle,matches n=17 r=13 t=0.2
Kitchen Brigade;m;dc2626 e84848 dc2626;f8fafc;put m=chefhat,fryingpan n=18 r=13 t=0.3
Reading Glasses;m;e7d8b5 f0e5ca e7d8b5;1c1917;put m=glassesb n=19 r=13 t=0.4 v=1c1917,b91c1c,1d4ed8
Sewing Kit;g;ccfbf1 e3fdf8 ccfbf1;ef4444;put m=scissors,buttonb,yarn n=22 r=12 t=0.9 v=f43f5e,a855f7,0ea5e9
Winter Woollens;p;1d4ed8 2f62ea 1d4ed8;dc2626;put m=mitten,yarn n=19 r=13 t=0.5
Night Flight;c;c4b5fd ddd6fe c4b5fd;6d28d9;put m=batb one=1
Ice Lolly Van;g;a5f3fc c9f8fd a5f3fc;0ea5e9;put m=popsicle,icecream,waffle n=20 r=13 t=0.5
Board Games;g;fecaca fde0e0 fecaca;1d4ed8;put m=knight,domino,spade,pawn n=20 r=13 t=0.6
Winter Market;m;14532d 1a6a3a 14532d;facc15;put m=candle,mitten,flake n=20 r=13 t=0.3`.split('\n').forEach((t) => { const [n, fin, bg, acc, ...l] = t.split(';'); FIXED.push([n, l.map((x) => readLayer(x, true)), fin, bg.split(' ').map((c) => '#' + c), '#' + acc]); }); // (a hundred more)
  const thingsIn = (l) => { const m = [].concat(...l.filter((x) => x[0] === 'put').map((x) => x[1].m)); return m.length ? m : null; };
  THIRD.forEach(([n, layers, fin], i) => LIST.push([n, layers[layers.length - 1][0], layers[layers.length - 1][1], fin, { own: 1, layers, nu: i > 99, things: thingsIn(layers) }]));
  const OWN = LIST.length, fixedEntry = ([n, layers, fin, bg, acc], i) => { const mid = bg[1], up = lumi(mid) < 0.3 ? '#ffffff' : '#0b0e15'; return [n, layers[layers.length - 1][0], layers[layers.length - 1][1], fin, { layers, bg, nu: !(i < 100), things: thingsIn(layers), C: new Proxy({ base: mid, acc, white: lumi(mid) < 0.5 ? '#f8fafc' : mix(mid, '#0b0e15', 0.8), black: lumi(mid) < 0.5 && !layers.some((x) => x[0] === 'number') ? mix(mid, '#ffffff', 0.55) : '#0b0e15', light: mix(mid, up, 0.22), pale: mix(mid, up, 0.4), dark: mix(mid, '#0b0e15', 0.4), deep: mix(mid, '#0b0e15', 0.6) }, { get: (t, k) => t[k] || (typeof k === 'string' && k[0] === '#' ? k : undefined) }) }]; }; FIXED.forEach((x, i) => LIST.push(fixedEntry(x, i)));
  const CITY = LIST.length; // (from here on: the host cities)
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
  const FINE = new Set('halftone digital code rain speed topo maze circuit stitch web carbon radar hound checker confetti print herring glitch quatre hazard plaid bricks lowpoly orbit galaxy candy split pixels meander equal mosaic gems dragon marble qr bars hilbert asanoha sashiko gingham knit streets molecule runes floorplate weave sequin warpdots crosses scribble terrazzo fence music granny basket parquet cubes mondrian bulge flow barb skyrows bauhaus drops'.split(' '));
  const BIG = new Set('number pow tag skull compass mandala rings flagband laurel globe burst circuitmap phyllo tiedye'.split(' ')); // (something large on the door already: the name goes on the sill)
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
    const nu = v.nu, [m, n] = sheet(1, w, h); n.drawImage(c, 0, 0); n.globalCompositeOperation = 'source-in'; n.fillStyle = '#05070c'; n.fillRect(0, 0, w, h);
    // on the shapes themselves: their material, and the light along the car
    q.save(); q.globalCompositeOperation = 'source-atop'; q.scale(k, k); q.translate(PAD, 3); if (!v.plain) { material(q, v, o.grain, '#05070c', 0.12, k); material(q, v, o.grain2, '#ffffff', 0.12, k); }
    const s = q.createLinearGradient(-10, 0, 205, 0); s.addColorStop(0, 'rgba(5,7,12,.3)'); s.addColorStop(0.45, 'rgba(5,7,12,0)'); s.addColorStop(0.72, 'rgba(255,255,255,.12)'); s.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = s; q.fillRect(L, -3, W + 60, v.H + 6); q.restore();
    if (fine && !nu) { g.save(); g.globalAlpha = 0.34; put(m, LX * 1.3, LY * 1.3); g.restore(); put(c, 0, 0); return; }
    const [e, x] = sheet(2, w, h); x.fillStyle = '#05070c'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-out'; x.drawImage(m, 0, 0); // (everything that is not the shape)
    const inner = (col, dx, dy, blur, times) => { q.save(); q.globalCompositeOperation = 'source-atop'; q.shadowColor = col; q.shadowBlur = blur * k; q.shadowOffsetX = w * 2 + dx * k; q.shadowOffsetY = dy * k; for (let i = 0; i < (times || 1); i++) q.drawImage(e, -w * 2, 0); q.restore(); };
    if (v.calm) { inner('rgba(255,255,255,.34)', LX * 0.4, LY * 0.4, 0.3); g.save(); g.globalAlpha = 0.3; put(m, LX * 0.9, LY * 0.9); g.restore(); put(c, 0, 0); return; }
    // (the newest: every tile of a fine pattern has an edge that catches the light ...)
    if (fine) { inner('rgba(255,255,255,.62)', LX * 0.5, LY * 0.5, 0.28); inner('rgba(5,7,12,.5)', -LX * 0.6, -LY * 0.6, 0.4); g.save(); g.globalAlpha = 0.45; put(m, LX * 1.1, LY * 1.1); g.restore(); put(c, 0, 0); return; }
    if (mode === 'carved') { // the edge towards the light throws its shadow into the hole, the far edge catches the light
      inner('rgba(5,7,12,.85)', LX * D * 1.15, LY * D * 1.15, D * 0.9); inner('rgba(5,7,12,.5)', 0, 0, D * 1.6);
      n.fillStyle = '#ffffff'; n.fillRect(0, 0, w, h); g.save(); g.globalAlpha = 0.5; put(m, LX * 0.75, LY * 0.75); g.restore(); n.fillStyle = mix(C.base, '#05070c', 0.7); n.fillRect(0, 0, w, h); g.save(); g.globalAlpha = 0.75; put(m, -LX * 0.45, -LY * 0.45); g.restore(); put(c, 0, 0); return;
    }
    // the shadow: wide and soft far away, tight and dark where it touches
    g.save(); g.shadowColor = `rgba(4,6,12,${dk ? 0.62 : 0.85})`; g.shadowBlur = D * 1.5 * k; g.shadowOffsetX = LX * D * 1.9 * k; g.shadowOffsetY = LY * D * 1.9 * k; put(m, LX * D * 0.6, LY * D * 0.6); g.restore();
    // (... and every shape a keyline round it)
    if (nu && kind !== 'put' && kind !== 'trim') { const [b, a] = sheet(4, w, h); a.drawImage(m, 0, 0); a.globalCompositeOperation = 'source-in'; a.fillStyle = dist(C.acc, C.base) > 90 ? C.acc : dk ? '#0b0e15' : '#f7f8fb'; a.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) put(b, Math.cos(i * TAU / 8) * 0.95, Math.sin(i * TAU / 8) * 0.95); for (let i = 0; i < 8; i++) put(m, Math.cos(i * TAU / 8) * 0.42, Math.sin(i * TAU / 8) * 0.42); }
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
     Always built the same way: the club's logo once, on the bonnet, over a calm pattern only this club has, and one accent. The pattern,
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
  // a team's decal is kept clean: one calm pattern. (Whose pattern was too busy for that has another one from these.)
  const CALM = new Set('chevrons hex scales waves blocks wings rays split rings arrows helix truchet herring argyle meander vortex candy speed ribbon peaks zigzag lowpoly stripes plaid tiger claws topo peacock asanoha cubes sine nest parquet weave flow cells steps patches fence basket ripple teeth crosses kerb crack ziggurat cables tread flames'.split(' ')), CLEAN = LIST.slice(0, 550).map((x, i) => i).filter((i) => CALM.has(LIST[i][1]) && !OUT.has(LIST[i][0]) && (i < OLD || (LIST[i][4].layers.length === 1 && i >= OLD + 100)));
  // ... and the calm patterns drawn for the host cities, in the club's colours
  let clean = null; const CLEAN_NAMES = { arcade: 'Arches', tracery: 'Tracery', cables: 'Cables', facade: 'Windows', merlon: 'Battlements', columns: 'Columns', stacks: 'Containers', terraces: 'Terraces' };
  const cleanOnes = () => { if (clean) return clean; clean = CLEAN.map((j) => LIST[j]); const seen = new Set(); Object.values(FEEL).concat(Object.values(OWNWAY)).forEach((l) => l.forEach((x) => { const [kind, o] = readLayer(x); if (seen.has(x) || !K[kind] || REAL.has(kind) || /^(icons|lava|cow|leopard)$/.test(kind)) return; seen.add(x); clean.push([CLEAN_NAMES[kind] || (LIST.find((q) => q[1] === kind) || [kind[0].toUpperCase() + kind.slice(1)])[0], kind, o]); })); return clean; };
  // clubs that would come out too much like another one draw their lot again
  const AGAIN = new Map('cold:1,mdmryn:1,flamengo:1,abyssal:1,vortex:1,innersircle:2,dos:1,joseadores:1,go:1,badway:1,senbeistrikers:2,ruthlessunity:1,eighty6:1,langice:1,jamescheese:1,jesusstatuebuff:1,biggerdawgs:2,btf:1,eintrachtfrankfurt:1,shadow:1,kaizerchiefs:1,wedontknow:1,rhhs:1,mockitapes:2,whispersinthedark:1,heyitsmeitsjoshyv:3,envy:1,borussiadortmund:1,g2:1,ala7lam:1,cortapa:2,zzn:1,rajacasablanca:1,smpr:1,eunited:1,select:1,sepalmeiras:1,greenbaypackers:2,lagalaxy:1,fcbarcelona:1,g1:1,projectone:1,kru:1,jogadoresdejogos:1,wip:1,galaxyracer:2,tln:2,strictlybusiness:1,orangutan:1,complexity:1,9z:1,inarizaki:1,pcsstride:1,immortals:1,radosincorp:1,luminosity:1,synesthesia:1,unreal:1,slbenfica:1,krakenseas:1,pxr:1,mousesports:1,3kebablovers:1,knights:2,fokus:1,yarb1008dratwalgnh:1,tsubasa:1,kashimaantlers:1,nutorious:1,xset:1,t1:1,kye:1,sulistas:1,losangelesdodgers:1,chippychips:1,sentinels:1,zxchisfabsolutelyfalss:1,realmadrid:1,heroic:1,oddik:1,bostonredsox:1,psg:1,connaissanceelitedelaballe:1,palehorse:1,reciprocity:1,bleed:1'.split(',').map((x) => { const i = x.lastIndexOf(':'); return [x.slice(0, i), x.slice(i + 1)]; }));
  /** Everything about a club's decal that comes from its name. */
  function design(key, not) {
    const R = rng(hash('team decal:' + key + (AGAIN.get(key.replace(/\|kit \d$/, '')) || ''))), at = (a) => a[Math.floor(R() * a.length)], w = (not ? [] : WORDS).filter((x) => x[0].test(key)).flatMap((x) => x[1].split(',')).map((n) => LIST.findIndex((x) => x[0] === n)).filter((i) => i >= 0), i0 = w.length ? at(w) : -1, q0 = cleanOnes().filter((x) => !not || !not.includes(x[1])), src = i0 >= 0 && CALM.has(LIST[i0][1]) ? LIST[i0] : q0[Math.floor(R() * q0.length)], o = Object.assign({}, src[2]);
    const z = 0.8 + R() * 0.55; ['r', 'w', 'step'].forEach((k) => { if (typeof o[k] === 'number') o[k] *= z; }); if (typeof o.n === 'number') o.n = Math.max(2, Math.round(o.n * (0.8 + R() * 0.5))); if (typeof o.s === 'number') o.s = src[1] === 'halftone' ? o.s * z : Math.floor(R() * 9999);
    const roll = R(), cut = Math.floor(R() * 6), trim = Math.floor(R() * TRIMS.length), way = roll < 0.66 ? 'main' : roll < 0.88 ? 'dark' : 'light', seed = Math.floor(R() * 1e9), slant = -34 + R() * 68, swap = R() < 0.4;
    return { kind: src[1], name: src[0], o, cut, trim, way, seed, slant, swap, edge: 84 + R() * 34, fin: at(['g', 'g', 'm', 'c', 'p']), sx: 1.12 + R() * 0.3, dx: (R() - 0.5) * 24 };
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
  /** The same, quietly: the pattern in tones close to the car's, so that only the accent and the logo speak up. */
  const hush = (E, C) => { const k = E.way === 'main' || (!E.way && E.d.way === 'main') ? 0.42 : 0.6, q = (c) => mix(C.base, c, k), o = {}; ['acc', 'white', 'black', 'light', 'pale', 'dark', 'deep'].forEach((r) => { o[r] = /light|dark|deep|pale/.test(r) ? mix(C.base, C[r], 0.8) : q(C[r]); if (dist(o[r], C.base) < 34) o[r] = mix(C.base, lumi(C.base) > 0.4 ? INK : SNOW, 0.2); }); o.base = C.base; return o; };
  /** What a logo is made of: its main colour and the one that goes with it. */
  function tones(img, want) {
    const N = 44, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, bin = new Map(); let sum = 0, lum = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 150) continue; const k = (d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | d[i + 2] >> 5, b = bin.get(k) || bin.set(k, [0, 0, 0, 0]).get(k); b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2]; sum++; lum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; }
    const l = [...bin.values()].map((b) => ({ n: b[0] / sum, c: '#' + [1, 2, 3].map((k) => Math.round(b[k] / b[0]).toString(16).padStart(2, '0')).join('') })).filter((x) => x.n > 0.025);
    const near = want && l.filter((x) => dist(x.c, want) < 95).sort((a, b) => b.n - a.n)[0], main = near || l.slice().sort((a, b) => b.n * (0.06 + chroma(b.c)) - a.n * (0.06 + chroma(a.c)))[0]; if (!main) return null;
    const two = l.filter((x) => dist(x.c, main.c) > 105).sort((a, b) => b.n * (0.35 + chroma(b.c)) - a.n * (0.35 + chroma(a.c)))[0]; return { main: main.c, two: two && two.c, lum: lum / sum, flat: l.filter((x) => dist(x.c, main.c) > 75).reduce((n, x) => n + x.n, 0) < 0.1 };
  }
  /** a club without a logo: its short name instead */
  function letters(E) {
    const N = 512, m = 42, cv = document.createElement('canvas'), s = String(E.name && E.name.length < 5 ? E.name : E.tag || E.name || '?').slice(0, 5).toUpperCase(); cv.width = cv.height = N; const a = cv.getContext('2d'); a.font = '900 italic 240px "Barlow Condensed", Impact, sans-serif'; const q = Math.min(1.6, (N - m * 2.6) / a.measureText(s).width); a.translate(N / 2, N / 2); a.scale(q, q); a.textAlign = 'center'; a.textBaseline = 'middle'; a.fillStyle = E.own || E.main; a.fillText(s, 0, 6); return cv;
  }
  /** A club for the picture thread (see RLDecalPics below): what was found out about it, and its logo. There, unpack makes the same club of it. */
  async function pack(id) {
    const E = TEAM.get(id), H = E.home ? TEAM.get(E.home) : E; await H.wait; const q = { id: H.id, key: H.key, name: H.name, tag: H.tag, main: H.main, two: H.two, lum: H.lum, flat: H.flat, own: H.own, way: H.way };
    if (H.img) { const w = H.img.naturalWidth || 256, h = H.img.naturalHeight || 256, k = Math.min(1, 512 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(H.img, 0, 0, c.width, c.height); q.img = await createImageBitmap(c); } else q.art = await createImageBitmap(letters(H));
    return { team: q, kit: E.kit || 1 };
  }
  function unpack(q, kit) { if (TEAM.size > 60) TEAM.clear(); TEAM.set(q.id, Object.assign({ img: null }, q, { d: design(q.key), done: true, wait: Promise.resolve() })); return kit > 1 ? kitId(q.id, kit) : q.id; }
  /** The logo as a sticker: with an edge around it, so it stands out on any pattern. */
  function sticker(E) {
    if (!E.own) E.own = E.main;
    const N = 512, m = 42, cv = document.createElement('canvas'), art = document.createElement('canvas'); cv.width = cv.height = art.width = art.height = N; const a = art.getContext('2d'), g = cv.getContext('2d'); let lum = E.lum;
    if (E.img) { const w = E.img.naturalWidth || E.img.width || 1, h = E.img.naturalHeight || E.img.height || 1, k = (N - m * 2) / Math.max(w, h); a.imageSmoothingQuality = 'high'; a.drawImage(E.img, N / 2 - w * k / 2, N / 2 - h * k / 2, w * k, h * k); }
    else { E.flat = true; a.drawImage(E.art || letters(E), 0, 0); lum = lumi(E.own); }
    const under = teamColours(E).base; if (E.flat && dist(E.own, under) < 90) { a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-in'; a.fillStyle = lumi(under) > 0.42 ? INK : SNOW; a.fillRect(0, 0, N, N); lum = lumi(under) > 0.42 ? 0 : 1; } // a one-colour logo on a car of that colour: in black or white
    const sil = document.createElement('canvas'); sil.width = sil.height = N; const q = sil.getContext('2d'); q.drawImage(art, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = lum > 0.42 ? INK : SNOW; q.fillRect(0, 0, N, N);
    for (let i = 0; i < 24; i++) g.drawImage(sil, Math.cos(i / 24 * TAU) * 14, Math.sin(i / 24 * TAU) * 14);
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
    TEAM.set(kid, { id: kid, home: id, kit: n, key: H.key, name: H.name, tag: H.tag, src: H.src, d: design(H.key + '|kit ' + n, not), main: H.main, two: null, lum: 0.5, img: null, done: H.done && !H.src && !H.art, wait: H.wait }); return kid;
  }
  /** the home decal's final colourway (a pattern that leaves too little of the club's colour goes on a car in that colour) */
  function settle(E) { if (E.done && !E.way) { E.way = E.d.way; if (E.way !== 'main' && lumi(E.main) > 0.035 && (lumi(E.main) < 0.86 || chroma(E.main) >= 0.3) && colourShare(E.id) < 0.4) { E.way = 'main'; E.sticker = null; } } }
  function dress(E) {
    const H = TEAM.get(E.home); if (E.set || !H.done) return; E.set = true; settle(H); Object.assign(E, { img: H.img, art: H.art, lum: H.lum, flat: H.flat, own: H.own || H.main, done: true, main: H.main, two: H.two });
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
  ].concat([[1, 0], [2, 1], [3, 2], [5, 0], [6, 0], [7, 0], [8, 0], [9, 0], [11, 0], [12, 0], [1, 1], [2, 2]].map(([k, q]) => (g, v, C) => K.sweep(g, v, C, { k, x: [18, 66, 100][q], c: ['acc', 'white'] })));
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
    const D = E1.d, C = teamColours(E1), cv = px ? scratch || (scratch = document.createElement('canvas')) : document.createElement('canvas'), Z = px || SIZE, k = Z / (W + PAD * 2), o2 = Object.assign(build(hash('built:' + E1.key + (E1.kit || ''))), { stack: D.o }), S = bare ? null : E1.sticker || (E1.done ? E1.sticker = sticker(E1) : null); cv.width = cv.height = Z; const g = cv.getContext('2d'); g.fillStyle = C.base; g.fillRect(0, 0, Z, Z);
    [[0, true, false], [HT + 6, false, false], [HT + HS + 12, false, true]].forEach(([y, top, mir]) => {
      const H = top ? HT : HS, v = { top, mir, H, mid: HT / 2, num: 1, city: '', calm: true }; g.save(); g.scale(k, k); g.translate(PAD, y + 3); g.beginPath(); g.rect(L, -2.5, W + PAD * 2, H + 5); g.clip();
      if (bare === 'plain') { g.save(); cutTo(g, v, D); g.translate(100 + D.dx, 0); g.scale(D.sx, 1); g.translate(-100, 0); K[D.kind](g, v, hush(E1, C), D.o, rng(D.seed + (top ? 1 : 2))); g.restore(); g.save(); TRIMS[D.trim](g, v, C); g.restore(); g.restore(); return; } // (only to count the colours)
      const f0 = g.createLinearGradient(-5, 0, 205, 0), Q = hush(E1, C); f0.addColorStop(0, mix(C.base, '#05070c', 0.16)); f0.addColorStop(0.55, C.base); f0.addColorStop(1, mix(C.base, '#ffffff', 0.05)); g.fillStyle = f0; g.fillRect(L, -3, W + 60, H + 6);
      lay(g, v, Q, k, D.kind, (q, C) => { cutTo(q, v, D); q.translate(100 + D.dx, 0); q.scale(D.sx, 1); q.translate(-100, 0); K[D.kind](q, v, C, D.o, rng(D.seed + (top ? 1 : 2))); }, o2);
      if (D.cut > 1) { g.save(); g.lineJoin = 'miter'; cutTo(g, v, D, true); g.strokeStyle = C.acc; g.lineWidth = 1.6; g.stroke(); g.restore(); }
      lay(g, v, C, k, 'trim', (q) => TRIMS[D.trim](q, v, C), Object.assign({}, o2, { mode: 'cut' }));
      if (S && top) [[157, HT / 2, 38]].forEach(([x, q, r]) => { const f = g.createRadialGradient(x, q, r * 0.35, x, q, r); f.addColorStop(0, alpha(C.base, 0.92)); f.addColorStop(1, alpha(C.base, 0)); g.fillStyle = f; g.fillRect(x - r, q - r, r * 2, r * 2); }); // (calm behind the logo)
      if (S && top) [[157, HT / 2, 53]].forEach(([x, q, w]) => { /* the logo: once, on the bonnet */ g.save(); g.translate(x, q); g.scale(1, -1); g.rotate(-Math.PI / 2); g.imageSmoothingQuality = 'high'; g.shadowColor = 'rgba(4,6,12,.6)'; g.shadowBlur = 2.6 * k; g.shadowOffsetX = LX * 3 * k; g.shadowOffsetY = LY * 3 * k; g.drawImage(S, -w / 2, -w / 2, w, w); g.restore(); });
      g.restore();
    });
    if (px) return cv; if (cache.size > 12) cache.delete(cache.keys().next().value); cache.set(key, cv); return cv;
  }
  /* ---- more detail for the newest: small print in the gaps, borders along the edges, ornaments in the corners. A: { m: the drawn things it shows, low: its lettering sits on the sill } ---- */
  const FILL = [
    (g, x, y, s, c) => { disc(g, x, y, s * 0.34, c); ring(g, x, y, s * 0.72, c, s * 0.13); }, (g, x, y, s, c) => star(g, x, y, s, c, 4, 0.24, 0), (g, x, y, s, c) => { line(g, [[x - s * 0.7, y], [x + s * 0.7, y]], c, s * 0.26); line(g, [[x, y - s * 0.7], [x, y + s * 0.7]], c, s * 0.26); },
    (g, x, y, s, c) => { for (let i = -1; i < 2; i++) line(g, [[x - s, y + i * s * 0.5], [x + s * (0.4 + (i + 1) * 0.3), y + i * s * 0.5]], c, s * 0.18, 'round'); }, (g, x, y, s, c) => line(g, [[x - s, y], [x - s * 0.5, y - s * 0.5], [x, y], [x + s * 0.5, y - s * 0.5], [x + s, y]], c, s * 0.22, 'round'), (g, x, y, s, c) => { const p = ngon(x, y, s * 0.8, 6, 0); line(g, p.concat([p[0], p[1]]), c, s * 0.18); disc(g, x, y, s * 0.2, c); },
    (g, x, y, s, c) => { [[-0.6, -0.4], [0.5, -0.6], [0, 0.1], [-0.5, 0.6], [0.7, 0.5]].forEach(([a, b], i) => disc(g, x + a * s, y + b * s, s * (0.14 + (i % 3) * 0.07), c)); }, (g, x, y, s, c) => { [0.4, 0.75, 1.1].forEach((r) => { g.beginPath(); g.arc(x - s * 0.5, y + s * 0.5, r * s, -1.5, 0); g.strokeStyle = c; g.lineWidth = s * 0.17; g.stroke(); }); }, (g, x, y, s, c) => { poly(g, [[x, y - s * 0.8], [x + s * 0.55, y], [x, y + s * 0.8], [x - s * 0.55, y]], c); },
    (g, x, y, s, c) => { for (let i = 0; i < 8; i++) { const a = i * TAU / 8; line(g, [[x + Math.cos(a) * s * 0.4, y + Math.sin(a) * s * 0.4], [x + Math.cos(a) * s * 0.9, y + Math.sin(a) * s * 0.9]], c, s * 0.15, 'round'); } }, (g, x, y, s, c) => { for (let i = 0; i < 9; i++) disc(g, x + (i % 3 - 1) * s * 0.55, y + (Math.floor(i / 3) - 1) * s * 0.55, s * 0.13, c); }, (g, x, y, s, c) => { poly(g, [[x - s * 0.7, y - s * 0.6], [x + s * 0.1, y], [x - s * 0.7, y + s * 0.6], [x - s * 0.3, y]], c); poly(g, [[x, y - s * 0.6], [x + s * 0.8, y], [x, y + s * 0.6], [x + s * 0.4, y]], c); },
  ];
  // borders, h high: a ground line above and below, and in between ...
  const BANDS = [
    (g, x, y, h, i, a, b) => box(g, x, y + (i % 2) * h / 2, h * 0.5, h / 2, a), (g, x, y, h, i, a) => poly(g, [[x, y + h], [x + h * 0.4, y], [x + h * 0.8, y + h]], a), (g, x, y, h, i, a, b) => { disc(g, x + h * 0.4, y + h / 2, h * 0.3, a); disc(g, x + h * 0.4, y + h / 2, h * 0.13, b); }, (g, x, y, h, i, a) => poly(g, [[x, y + h], [x + h * 0.4, y + h], [x + h * 0.9, y], [x + h * 0.5, y]], a),
    (g, x, y, h, i, a, b) => { poly(g, [[x, y + h / 2], [x + h * 0.4, y + h * 0.1], [x + h * 0.8, y + h / 2], [x + h * 0.4, y + h * 0.9]], i % 2 ? a : b); }, (g, x, y, h, i, a, b) => star(g, x + h * 0.45, y + h / 2, h * 0.42, i % 2 ? a : b, 5, 0.45, -Math.PI / 2), (g, x, y, h, i, a) => { box(g, x, y + h * 0.15, h * 0.12, h * 0.7, a); box(g, x + h * 0.22, y + h * 0.15, h * (i % 3 ? 0.08 : 0.26), h * 0.7, a); }, (g, x, y, h, i, a, b) => { g.beginPath(); g.arc(x + h * 0.45, y + h, h * 0.42, Math.PI, 0); g.fillStyle = i % 2 ? a : b; g.fill(); },
    (g, x, y, h, i, a) => line(g, [[x, y + h * 0.8], [x + h * 0.22, y + h * 0.2], [x + h * 0.44, y + h * 0.8], [x + h * 0.66, y + h * 0.2], [x + h * 0.88, y + h * 0.8]], a, h * 0.13), (g, x, y, h, i, a, b) => { line(g, [[x + h * 0.1, y + h * 0.5], [x + h * 0.6, y + h * 0.5]], a, h * 0.26, 'round'); disc(g, x + h * 0.82, y + h / 2, h * 0.1, b); }, (g, x, y, h, i, a, b) => { ring(g, x + h * 0.45, y + h / 2, h * 0.36, i % 2 ? a : b, h * 0.13); }, (g, x, y, h, i, a, b) => { poly(g, [[x, y + h * 0.1], [x + h * 0.45, y + h * 0.1], [x + h * 0.7, y + h / 2], [x + h * 0.45, y + h * 0.9], [x, y + h * 0.9], [x + h * 0.25, y + h / 2]], i % 2 ? a : b); },
  ];
  const ORNA = [
    (g, c, a) => { for (let i = 0; i < 5; i++) line(g, [[0, i * 2.1], [17 - i * 2.6, i * 2.1]], i % 2 ? a : c, 0.7); }, (g, c, a) => { [5, 8, 11].forEach((r, i) => { g.beginPath(); g.arc(0, 0, r, 0, Math.PI / 2); g.strokeStyle = i === 1 ? a : c; g.lineWidth = i === 1 ? 1.3 : 0.6; g.stroke(); }); disc(g, 2, 2, 1.1, a); }, (g, c, a) => { line(g, [[0, 9], [0, 0], [15, 0]], c, 0.9); line(g, [[2.2, 7], [2.2, 2.2], [12, 2.2]], a, 0.6); box(g, 4.4, 4.4, 2, 2, a); }, (g, c, a) => { for (let i = 0; i < 6; i++) for (let j = 0; j < 6 - i; j++) disc(g, i * 2.3, j * 2.3, 0.75 - i * 0.07, (i + j) % 3 ? c : a); },
    (g, c, a) => { for (let i = 0; i < 4; i++) poly(g, [[i * 3.6, 0], [i * 3.6 + 1.9, 0], [i * 3.6 - 3, 6], [i * 3.6 - 4.9, 6]], i % 2 ? a : c); }, (g, c, a) => { g.beginPath(); g.moveTo(0, 9); g.bezierCurveTo(1, 2, 6, 0, 15, 0); g.moveTo(0, 6); g.bezierCurveTo(3, 5, 5, 3, 5, 0); g.strokeStyle = c; g.lineWidth = 0.8; g.stroke(); disc(g, 15, 0, 1.1, a); disc(g, 0, 9.6, 1.1, a); disc(g, 5.4, 4.6, 0.9, a); }, (g, c, a) => { [0, 3.4, 6.8].forEach((x, i) => poly(g, [[x, 0], [x + 2.2, 0], [x + 4.6, 3], [x + 2.2, 6], [x, 6], [x + 2.4, 3]], i === 1 ? a : c)); }, (g, c, a) => { line(g, [[0, 0], [16, 0]], c, 0.7); for (let i = 0; i < 9; i++) line(g, [[i * 2, 0], [i * 2, i % 4 ? 1.8 : 3.6]], i % 4 ? c : a, 0.6); },
  ];
  /** under the artwork: the small print */
  function gaps(g, v, C, seed, A) {
    const R = rng(seed ^ (v.top ? 77 : 33)), f = FILL[seed % FILL.length], own = A.m && seed % 3, up = lumi(C.base) < 0.45, c1 = alpha(mix(C.base, up ? '#ffffff' : '#05070c', 0.75), 0.42), c2 = alpha(C.acc, 0.5), s0 = 2 + (seed >>> 5) % 3 * 0.45, step = 13 + (seed >>> 8) % 4;
    let i = 0; for (let x = L + 4; x < E; x += step, i++) for (let y = (i % 2) * step * 0.4 + 3, j = 0; y < v.H; y += step * 0.8, j++) { const X = x + (R() - 0.5) * 5, Y = y + (R() - 0.5) * 4, k = (i * 3 + j) % 5; if (own && k === 1) { g.save(); g.globalAlpha *= 0.55; thing(g, C, A.m[(i + j) % A.m.length], X, Y, s0 * 1.25, (v.top ? Math.PI / 2 : 0) + (R() - 0.5), [c1, c1, c1], true, c1, 1); g.restore(); } else if (k === 3) f(g, X, Y, s0 * 0.8, c2); else f(g, X, Y, s0 * (0.7 + R() * 0.5), c1); }
  }
  /** over it: the borders and the corners */
  function edging(g, v, C, seed, A) {
    const q = seed >>> 3, ink = dist(C.white, C.base) > dist(C.black, C.base) ? C.white : C.black, dk = mix(C.base, '#05070c', lumi(C.base) > 0.12 ? 0.72 : 0.2), pl = lumi(dk) > 0.3 ? '#0b0e15' : '#f4f7fb', acc = dist(C.acc, dk) > 90 ? C.acc : pl, F = BANDS[q % BANDS.length], h = 4.2, m = A.m && (q >>> 5) % 3 === 0, band = (y, x0, x1) => { box(g, x0, y - 1, x1 - x0, h + 2, dk); box(g, x0, y - 1, x1 - x0, 0.6, acc); box(g, x0, y + h + 0.4, x1 - x0, 0.6, acc); g.save(); g.beginPath(); g.rect(x0, y, x1 - x0, h); g.clip(); for (let x = Math.floor(x0 / (h * 0.92)) * h * 0.92, i = Math.round(x / (h * 0.92)) + 999; x < x1; x += h * 0.92, i++) { if (m && i % 3 === 0) thing(g, C, A.m[Math.floor(i / 3) % A.m.length], x + h * 0.45, y + h / 2, h * 0.5, v.top ? Math.PI / 2 : 0, A.p || null, A.fx, null, 1); else F(g, x, y, h * 0.96, i, acc, pl); } g.restore(); };
    const at = (x, y, a, b) => { g.save(); g.translate(x, y); g.scale(a, b); ORNA[(q >>> 7) % ORNA.length](g, ink, dist(C.acc, C.base) > 80 ? C.acc : ink); g.restore(); };
    if (v.top) { band(1.6, L, E); g.save(); g.translate(0, HT); g.scale(1, -1); band(1.6, L, E); g.restore(); at(196, 12, -1, 1); at(196, HT - 12, -1, -1); at(6, 12, 1, 1); at(6, HT - 12, 1, -1); } else { if (A.low) { band(57.6, L, 66); band(57.6, 128, E); } else band(57.6, L, E); at(194, 6, -1, 1); at(3, 6, 1, 1); }
  }
  /* ================= the host cities: a decal with colours of its own for every one of them =================
     Simple on purpose: one pattern with the feel of the place, in the city's own colours, laid over the car in one of a few ways, and one plain
     accent. No landmark, no lettering. The best known cities have a pattern picked for them, the others take it from what they are known for
     (js/introdata.js: a cathedral town gets tracery, a harbour town cables or containers, a desert town tiles or dunes). They stand behind all others in LIST. */
  const TOWN = new Map(), PAINTED = {};
  /** keeps what is drawn on g on part of the car only: m 1 the tail, 2 the nose, 3 the edges, 4 the middle, 5 both ends, 6 the cabin, 7 cut off behind the doors */
  function fadeTo(g, v, m) {
    if (!m) return;
      g.save(); g.shadowColor = 'transparent'; g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; const G = (l, x0, y0, x1, y1) => { const f = g.createLinearGradient(x0, y0, x1, y1); l.forEach(([p, a]) => f.addColorStop(p, `rgba(0,0,0,${a || 0.2})`)); g.fillStyle = f; g.fillRect(L - 2, -6, W + 64, v.H + 12); };
      if (m === 1) G([[0, 1], [0.35, 1], [0.75, 0]], 0, 0, 200, 0); else if (m === 2) G([[0.25, 0], [0.65, 1], [1, 1]], 0, 0, 200, 0); else if (m === 3) { if (v.top) G([[0, 1], [0.32, 0], [0.68, 0], [1, 1]], 0, 0, 0, HT); else G([[0.3, 0], [0.62, 1], [1, 1]], 0, 0, 0, HS); } else if (m === 4) { if (v.top) G([[0, 0], [0.3, 1], [0.7, 1], [1, 0]], 0, 0, 0, HT); else G([[0, 1], [0.35, 1], [0.8, 0]], 0, 0, 0, HS); }
      else if (m === 5) G([[0.05, 1], [0.3, 0], [0.62, 0], [0.9, 1]], 0, 0, 200, 0); else if (m === 6) G([[0.12, 0], [0.38, 1], [0.6, 1], [0.86, 0]], 0, 0, 200, 0); else { g.beginPath(); if (v.top) { g.moveTo(L - 2, -6); g.lineTo(118, -6); g.lineTo(88, HT / 2); g.lineTo(118, HT + 6); g.lineTo(L - 2, HT + 6); } else { g.moveTo(L - 2, -6); g.lineTo(118, -6); g.lineTo(84, HS + 6); g.lineTo(L - 2, HS + 6); } g.closePath(); g.fillStyle = '#000'; g.fill(); } g.restore();
  }
  Object.assign(K, {
    arcade(g, v, C, o) { const w = o.r, h = w * (o.h || 1.5), t = w * 0.12; rows(v, h, (y, j) => { for (let x = L + (o.off ? (j % 2) * w / 2 : 0), i = 0; x < E; x += w, i++) { [[0, 0], [t, 1]].slice(0, o.c[1] ? 2 : 1).forEach(([d, k]) => { const a = x + 1 + d, b = x + w - 1 - d, m = (a + b) / 2, s = y + h * 0.42; g.beginPath(); g.moveTo(a, y + h - 1.4); g.lineTo(a, s); if (o.point) { g.quadraticCurveTo(a, y + h * 0.2, m, y + 1.4 + d); g.quadraticCurveTo(b, y + h * 0.2, b, s); } else g.arc(m, s, (b - a) / 2, Math.PI, 0); g.lineTo(b, y + h - 1.4); g.closePath(); g.fillStyle = cl(C, o, k); g.fill(); }); } }); },
    tracery(g, v, C, o) { const w = o.r, c = cl(C, o, 0), l = o.w || 1.4; rows(v, w * 1.6, (y, j) => { for (let x = L + (j % 2) * w / 2; x < E + w; x += w) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(x, y + w * 1.6); g.lineTo(x, y + w * 0.8); g.quadraticCurveTo(x, y + w * 0.25, x + w / 2, y); g.quadraticCurveTo(x + w, y + w * 0.25, x + w, y + w * 0.8); g.stroke(); [0, 1, 2].forEach((q) => { const a = q * TAU / 3 - 1.57; ring(g, x + w / 2 + Math.cos(a) * w * 0.12, y + w * 0.55 + Math.sin(a) * w * 0.12, w * 0.12, c, l * 0.7); }); line(g, [[x + w / 2, y + w * 0.82], [x + w / 2, y + w * 1.6]], c, l * 0.7); } }); },
    cables(g, v, C, o) { const n = o.n || 13, f = (x, y0, y1, s) => { for (let i = 0; i < n; i++) { const t = (i + 1) / n; [-1, 1].forEach((k) => line(g, [[x, y0 + (y1 - y0) * i / n * 0.6], [x + k * s * t, y1]], cl(C, o, 0), o.w)); } box(g, x - 1.6, Math.min(y0, y1), 3.2, Math.abs(y1 - y0), cl(C, o, 1)); }; const s = o.r; if (v.top) [40, 150].forEach((x) => { f(x, v.mid, -3, s); f(x, v.mid, HT + 3, s); }); else { [40, 150].forEach((x) => f(x, 2, 54, s)); box(g, L, 54, W + 60, 2.4, cl(C, o, 1)); } },
    facade(g, v, C, o, R) { const s = o.r, w = s * (o.k || 0.62), h = s * (o.h || 0.62); for (let x = L; x < E; x += s) rows(v, s, (y) => { const q = R(); if (q < (o.few || 0)) return; box(g, x + (s - w) / 2, y + (s - h) / 2, w, h, cl(C, o, q > 0.86 && o.c[1] ? 1 : 0)); }); },
    merlon(g, v, C, o) { const s = o.r, h = s * 1.25; rows(v, h * 1.5, (y, j) => { const c = cl(C, o, j); box(g, L, y + h * 0.5, W + 60, h * 0.62, c); for (let x = L + (j % 2) * s; x < E; x += s * 2) box(g, x, y, s, h * 0.55, c); }); },
    columns(g, v, C, o) { const s = o.r; for (let x = L, i = 0; x < E; x += s, i++) { const w = s * 0.62; box(g, x, -3, w, v.H + 6, cl(C, o, 0)); [0.2, 0.42, 0.64].forEach((q) => box(g, x + w * q, -3, w * 0.1, v.H + 6, cl(C, o, 1))); } },
    stacks(g, v, C, o, R) { const h = o.r; rows(v, h, (y) => { for (let x = L - R() * 20; x < E;) { const w = h * (R() < 0.6 ? 2.3 : 1.15), c = cl(C, o, Math.floor(R() * 9)); if (R() > (o.few || 0.15)) { box(g, x, y + 0.5, w - 1, h - 1, c); for (let q = x + 1.6; q < x + w - 2; q += 1.9) box(g, q, y + 1.6, 0.5, h - 3.2, mix(c, '#05070c', 0.22)); } x += w; } }); },
    terraces(g, v, C, o, R) { const p = R() * 6; twin(g, v, (q, H) => { for (let i = 0; i < o.n; i++) { const P = [[L, H + 3]], y0 = H * (0.08 + i / o.n * 0.9); for (let x = L; x <= E; x += 3) P.push([x, y0 + Math.sin(x * 0.028 + p + i * 0.45) * (o.a || 6) + Math.sin(x * 0.071 + i) * 1.8]); P.push([E, H + 3]); poly(q, P, cl(C, o, i)); } }); },
    /** the city's pattern, shown on part of the car only */
    vibe(g, v, C, o, R) {
      K[o.kind](g, v, C, REAL.has(o.kind) ? inTones(o.o, C) : o.o, R); fadeTo(g, v, o.mask);
    },
    /** one plain accent */
    sweep(g, v, C, o) {
      const a = C[o.c[0]], b = C[o.c[1]], k = o.k, sl = (x, w, c, d) => K.slabs(g, v, C, { b: [[x, w, c, d == null ? 26 : d]] }), A = o.c[0], B = o.c[1], both = (f) => { f(1); if (v.top) { g.save(); g.translate(0, HT); g.scale(1, -1); f(-1); g.restore(); } };
      if (k === 1) sl(o.x, 13, A); else if (k === 2) { sl(o.x, 9, A); sl(o.x + 14, 3, B); } else if (k === 3) { sl(o.x, 3, A); sl(o.x + 7, 3, A); sl(o.x + 14, 3, A); } else if (k === 4) { if (v.top) { box(g, L, v.mid - 11, W + 60, 8, a); box(g, L, v.mid + 3, W + 60, 8, a); } else box(g, L, 57, W + 60, 3, a); } else if (k === 5) { if (v.top) { box(g, L, v.mid - 7, W + 60, 14, a); box(g, L, v.mid - 10, W + 60, 1.2, b); box(g, L, v.mid + 8.8, W + 60, 1.2, b); } else { box(g, L, 56, W + 60, 6, a); box(g, L, 53.4, W + 60, 1.2, b); } }
      else if (k === 6) K.livery(g, v, C, { b: [[0.9, 0.3, 0.14, 0.05, A]] }); else if (k === 7) K.livery(g, v, C, { b: [[0.2, 0.85, 0.16, 0.07, A], [0.36, 0.96, 0.03, 0.02, B]] }); else if (k === 8) both(() => { const y = v.top ? 9 : 30; line(g, [[L, y], [58, y], [70, y - 6], [E, y - 6]], a, 2.6); }); else if (k === 9) { if (v.top) poly(g, [[E, -4], [170, -4], [146, v.mid], [170, HT + 4], [E, HT + 4]], a); else poly(g, [[E, -4], [170, -4], [152, HS + 4], [E, HS + 4]], a); }
      else if (k === 10) { if (v.top) poly(g, [[L, -4], [26, -4], [44, v.mid], [26, HT + 4], [L, HT + 4]], a); else poly(g, [[L, -4], [30, -4], [10, HS + 4], [L, HS + 4]], a); } else if (k === 11) both(() => { const H = v.top ? HT / 2 : HS; poly(g, v.top ? [[L, -4], [E, -4], [E, 7], [120, 10], [L, 17]] : [[L, H + 4], [L, 40], [110, 52], [E, 48], [E, H + 4]], a); }); else if (k === 12) { const p = []; for (let x = L; x <= E; x += 4) p.push(x); [0, 6, 12].forEach((d) => both(() => line(g, p.map((x) => [x, (v.top ? 13 : 44) + d * 0.8 + Math.sin(x * 0.035) * 5]), d === 6 ? b : a, 2.2))); }
    },
  });
  const byKey = (s) => { const m = {}; s.trim().split('\n').forEach((x) => { const i = x.indexOf(':'), v = x.slice(i + 1).trim().split(' ; '); x.slice(0, i).split(',').forEach((k) => { m[k.trim()] = v; }); }); return m; };
  // colours by role: light (towards the city's other colour), pale, deep, dark, acc (its highlight)
  const FEEL = byKey(`
mountain: peaks r=26 s=4 c=light,deep ; terraces n=6 a=7 c=light,deep,base ; topo n=6 c=light,deep ; lowpoly r=22 k=0.5 c=light,deep
castle: merlon r=11 c=light,deep ; bricks r=10 k=0.35 c=light,deep ; argyle r=18 c=light,deep,pale ; patches r=16 w=1.4 c=deep,light
spire: tracery r=17 w=1.5 c=light ; arcade r=14 point=1 c=light,deep ; lowpoly r=17 k=0.6 c=light,deep,pale ; tracery r=26 w=2 c=light
palace: damask r=26 c=light,deep ; quatre r=17 c=light,base ; parquet r=19 c=light,deep,base ; arcade r=15 h=1.7 c=light,deep
bridge: cables r=60 w=1.1 c=light,pale ; waves c=deep,light,base ; cables r=44 n=9 w=1.6 c=light,light ; ripple n=9 r=30 w=1.6 c=light,deep
skyline: facade r=9 c=light,acc few=0.25 ; facade r=7 k=0.7 h=0.4 c=light,pale few=0.35 ; streets r=19 w=1.3 c=light,deep,deep,light ; mondrian r=24 n=6 k=0.4 w=1.4 c=light,deep,light
palms: leaves n=14 r=36 palm=1 c=light,deep ; waves c=light,deep,base ; sine r=6 a=5 c=light ; leaves n=22 r=24 palm=1 c=deep,light
dome: waves fish=1 r=16 c=light,deep ; arcade r=18 h=1.1 off=1 c=light,deep ; quatre r=19 c=light,base ; girih r=30 c=light,deep,pale
lighthouse: chevrons n=8 step=28 w=12 k=0.5 c=light,deep ; waves c=light,deep,base ; ripple n=5 r=56 k=7 w=2 c=light,light ; stripes n=7 w=8 gap=7 c=light
needle: ripple n=3 r=90 k=11 w=2.2 c=light,light ; rays n=22 c=light ; facade r=8 k=0.5 h=0.8 c=light,acc few=0.4 ; metro n=5 w=2.4 dot=pale c=light,deep
clock: gears n=9 r=20 c=light,deep ; plaid r=22 c=light,pale ; tracery r=20 w=1.6 c=light ; bricks r=9 k=0.4 c=light,deep
volcano: lava n=42 w=5 c=light,deep ; topo n=7 c=light,deep ; terraces n=7 a=9 c=deep,light,base ; cells n=48 min=16 gap=1.6 c=light,deep
cranes: stacks r=10 c=light,deep,pale ; plates r=24 k=0.4 c=light,deep ; stacks r=14 few=0.35 c=light,deep ; ladder r=12 w=2 c=light,deep
stadium: patches r=20 w=1.6 c=light,pale ; stripes n=9 w=7 gap=5 c=light,deep ; hex r=13 c=light,deep ; chevrons n=10 step=22 w=10 k=0.7 c=light,deep
statue: columns r=15 c=light,deep ; meander r=3.4 c=light,deep ; rays n=26 c=light ; arcade r=15 c=light,deep
kasbah: ziggurat r=26 c=light,deep,base ; girih r=24 n=8 c=light,deep,pale ; merlon r=9 c=light,deep ; arcade r=16 point=1 c=deep,light
savanna: cells n=54 min=15 gap=2 round=1 c=light,deep ; tiger n=12 w=8 bend=9 s=5 c=light ; aztec r=10 c=light,deep,base ; flock n=34 r=9 c=light
wave: sine r=5 a=6 c=light ; ribbon b=0.2/0.18/16/light/1,0.6/0.2/12/deep/3 ; flow n=70 l=44 w=3 f=0.5 c=light,deep ; waves c=light,deep,base
gate: columns r=17 c=light,deep ; blocks k=0.5 vee=1 b=20/14/light,60/14/deep,100/14/light,140/14/deep ; arcade r=20 h=1.3 c=light,deep ; bauhaus r=22 c=light,deep
minaret: girih r=26 n=12 k=0.8 c=light,deep,pale ; girih r=20 n=6 k=0.58 c=light,deep,base ; arcade r=14 point=1 off=1 c=light,deep ; quatre r=15 c=light,base
tiered: asanoha r=22 w=1.5 c=light ; waves fish=1 r=13 c=light,deep ; meander r=3 c=light,deep ; bamboo n=13 c=light,deep,pale
gables: skyrows r=18 win=pale c=light,deep ; bricks r=9 k=0.5 c=light,deep ; skyrows r=26 win=base c=deep,light ; ripple n=12 r=24 w=1.5 c=light,deep
temple: meander r=3.6 c=light,deep ; columns r=13 c=light,deep ; asanoha r=18 w=1.2 c=light ; mandala n=16 c=light,deep
mosque: girih r=28 c=light,deep,pale ; girih r=18 n=12 k=0.8 c=light,deep,base ; arcade r=17 point=1 c=light,deep ; asanoha r=26 w=1.7 c=light
stupa: mandala n=12 c=light,deep ; phyllo n=430 s=6 r=4 petal=1 c=light,deep,base ; zigzag r=11 a=11 gap=12 w=4 c=light,none,deep ; quatre r=16 c=light,base
arch: arcade r=20 h=1.4 c=light,deep ; sashiko r=22 w=2 c=light ; waves fish=1 r=18 c=light,deep ; columns r=18 c=light,deep
waterfall: rain n=150 r=26 k=0.1 w=2 c=light,deep ; drip d=0.55 c=light ; flow n=80 l=40 w=2.6 c=light,deep ; ripple n=12 r=24 w=1.7 c=light,deep
spike: chevrons n=12 step=17 w=7 k=1 c=light,deep ; facade r=6.5 k=0.5 h=0.75 c=light,acc few=0.3 ; girih r=22 n=6 k=0.58 c=light,deep,base ; lowpoly r=16 k=0.6 c=light,deep,pale
obelisk: columns r=16 c=light,deep ; rays n=20 c=light ; parquet r=16 c=light,deep ; steps r=14 c=light,deep,base
dunes: terraces n=8 a=8 c=light,deep,base ; sine r=7 a=7 c=light ; marble w=8 f=0.7 c=base,light,base,deep ; topo n=5 c=light,deep
colosseum: arcade r=13 h=1.35 c=light,deep ; terrazzo n=60 r=9 c=light,deep ; meander r=3.2 c=light,deep ; bricks r=11 k=0.4 c=light,deep
arcbridge,aqueduct: arcade r=24 h=1.15 c=light,deep ; cables r=56 w=1.3 c=light,light ; ripple n=9 r=30 w=1.7 c=light,deep
ball: warpdots r=9 c=light,pale ; ripple n=3 r=80 k=9 w=2.4 c=light,light ; facade r=8 c=light,acc few=0.3
onion: candy r=16 k=0.55 bend=14 c=light,base ; damask r=30 c=light,deep ; argyle r=17 c=light,deep,pale
pyramid: steps r=15 c=light,deep,base ; cubes r=17 c=light,deep,base ; ziggurat r=28 c=light,deep,base
opera: waves fish=1 r=20 c=light,deep ; ribbon b=0.15/0.14/20/light/2,0.55/0.16/18/deep/2.6 ; terraces n=5 a=10 c=light,deep,base
wheel: rays n=30 c=light ; metro n=6 w=3 dot=pale c=light,deep ; plaid r=24 c=light,pale
cactus: zigzag r=13 a=13 gap=14 w=5 c=light,none,deep ; aztec r=11 c=light,deep,base ; terraces n=7 a=7 c=light,deep,base
twin: girih r=24 n=8 c=light,deep,pale ; facade r=8 k=0.7 h=0.35 c=light,pale few=0.2 ; chevrons n=10 step=20 w=9 k=0.8 c=light,deep
gopuram: ziggurat r=20 c=light,deep,pale ; mandala n=18 c=light,deep ; steps r=11 c=light,deep,base
catenary: sashiko r=26 w=2.2 c=light ; sine r=7 a=8 c=light ; arcade r=22 point=1 c=light,deep
torii,pagoda: asanoha r=20 w=1.4 c=light ; waves fish=1 r=15 c=light,deep ; petals n=16 r=10 p=5 mid=deep c=light,pale
windmill: candy r=20 k=0.5 bend=0 c=light,base ; petals n=18 r=10 p=6 mid=deep c=light,pale ; quatre r=17 c=light,base
ring,eiffel: tracery r=18 w=1.4 c=light ; fence r=16 w=1.8 c=light,light ; girih r=22 c=light,deep,pale
ship: stacks r=13 c=light,deep ; terraces n=5 a=9 c=light,deep,base
kiln: bricks r=11 k=0.5 c=light,deep ; quilt r=14 c=base,light`);
  // the best known: what they really look like
  const OWNWAY = byKey(`
Paris: fence r=17 w=1.6 c=light,light
Tokyo: facade r=7 k=0.75 h=0.45 c=light,acc few=0.45
London: metro n=6 w=3 dot=pale c=light,acc,deep
New York: streets r=15 w=1.4 a=0.08 c=light,deep,deep,light
Los Angeles: sine r=8 a=9 c=light
Miami: deco r=20 c=base,light,deep
Las Vegas: rays n=28 c=light
San Francisco: cables r=62 w=1.3 c=light,light
Chicago: facade r=9 k=0.55 h=0.75 c=light,pale few=0.2
Boston: bricks r=9 k=0.5 c=light,deep
Seattle: rain n=140 r=22 k=0.35 w=1.3 c=light,deep
New Orleans: curls n=24 r=15 w=2 c=light
Dallas: stars c=light,deep
Austin: waveform r=5 s=4 round=1 run=99 c=light,light
Nashville: stripes n=6 w=1.4 gap=9 c=light
Detroit: gears n=9 r=21 c=light,deep
Honolulu: leaves n=16 r=30 palm=1 c=light,deep
Toronto: facade r=8 k=0.45 h=0.8 c=light,acc few=0.35
Montréal: steps r=13 c=light,deep,base
Vancouver: peaks r=24 s=6 c=light,deep
Mexico City: aztec r=10 c=light,deep,base
Rio de Janeiro: sine r=7 a=10 c=light
São Paulo: mondrian r=20 n=7 k=0.5 w=1.2 c=light,deep,light
Buenos Aires: curls n=20 r=17 w=2.2 c=light
Bogotá: terraces n=7 a=7 c=light,deep,base
Santiago: lowpoly r=22 k=0.55 c=light,deep
Lima: ziggurat r=24 c=light,deep,base
Barcelona: cells n=80 min=11 gap=1.3 c=light,pale,deep
Madrid: parquet r=18 c=light,deep
Seville: quatre r=17 c=light,base
Granada: girih r=26 c=light,deep,pale
Bilbao: ribbon b=0.12/0.16/18/light/1.4,0.5/0.18/16/deep/2.2,0.8/0.1/9/pale/0.6
Lisbon: quatre r=20 c=light,base
Porto: arcade r=22 h=1.1 c=light,deep
Rome: arcade r=16 h=1.35 c=light,deep
Milan: tracery r=16 w=1.5 c=light
Venice: ripple n=11 r=30 w=1.8 c=light,deep
Florence: argyle r=19 c=light,deep,pale
Naples: checker r=8 c=light
Berlin: bauhaus r=24 c=light,deep
Hamburg: stacks r=12 c=light,deep
Munich: argyle r=15 c=light,deep,light
Cologne: tracery r=20 w=1.8 c=light
Amsterdam: skyrows r=20 win=pale c=light,deep
Rotterdam: cubes r=20 c=light,deep,base
Copenhagen: skyrows r=24 win=base c=light,deep
Stockholm: camo n=9 r=20 c=light,deep
Oslo: lowpoly r=26 k=0.5 c=light,pale
Helsinki: petals n=12 r=17 p=6 mid=deep c=light,deep
Reykjavík: columns r=9 c=light,deep
Edinburgh: plaid r=24 c=light,pale
Glasgow: bauhaus r=17 c=light,deep
Manchester: hex r=14 line=1 c=light,deep
Liverpool: waveform r=6 s=2 c=light,deep
Birmingham: truchet r=20 w=6 c=light,deep
Dublin: plait w=6 a=9 f=0.07 c=light,deep,light
Brussels: deco r=17 c=light,base,deep
Zurich: peaks r=28 s=9 c=light,deep
Vienna: curls n=22 r=15 w=1.8 c=light
Prague: patches r=18 w=1.6 c=light,light
Budapest: waves fish=1 r=14 c=light,deep
Warsaw: zigzag r=14 a=12 gap=15 w=5 c=light,none,deep
Kraków: dragon r=14 line=deep c=base,light,base
Athens: meander r=4 c=light,deep
Istanbul: girih r=30 n=8 c=light,deep,pale
Marrakech: girih r=22 n=12 k=0.8 c=light,deep,base
Cairo: steps r=17 c=light,deep,base
Dubai: girih r=24 n=6 k=0.58 c=light,deep,base
Riyadh: ziggurat r=22 c=light,deep,base
Doha: waves c=light,deep,base
Cape Town: terraces n=6 a=8 c=light,deep,base
Johannesburg: aztec r=9 c=light,deep,base
Nairobi: cells n=50 min=16 gap=2 round=1 c=light,deep
Lagos: warpdots r=9 k=0.3 c=light,pale
Mumbai: paisley n=20 r=16 c=light,deep,pale
New Delhi: mandala n=20 c=light,deep
Bangkok: scales r=15 c=light
Singapore: leaves n=20 r=26 c=light,deep
Kuala Lumpur: girih r=20 n=8 c=light,deep,base
Jakarta: damask r=24 c=light,deep
Bali: terraces n=9 a=6 c=light,deep,base
Hong Kong: facade r=6 k=0.6 h=0.6 c=light,acc few=0.25
Shanghai: ripple n=3 r=90 k=10 w=2.4 c=light,light
Beijing: meander r=3.2 c=light,deep
Seoul: maze r=10 w=2 square=1 c=light
Kyoto: petals n=18 r=11 p=5 mid=deep c=light,pale
Osaka: waves fish=1 r=17 c=light,deep
Sapporo: icons i=snow r=11 c=light
Sydney: waves fish=1 r=22 c=light,deep
Melbourne: bauhaus r=19 c=light,deep
Auckland: ripple n=10 r=28 w=1.8 c=light,deep
Wellington: flow n=90 l=40 w=2.4 c=light,deep`);
  /** makes sure every host city there is now (your own from the Theme studio included) has its decal */
  function towns() {
    const T = global.RL_EVENT_THEMES, A = global.RLCutscene && global.RLCutscene.about; if (!T || !A) return; const used = new Set();
    for (const k in T) { const t = T[k]; if (t.kind !== 'host' || !t.city) continue; const old = TOWN.get(t.city), sig = t.a + t.b + t.c; used.add(t.city); if (old && old.sig === sig) continue; const x = town(t, A(t.city) || {}); if (old) LIST[old.i] = x; TOWN.set(t.city, { i: old ? old.i : LIST.push(x) - 1, sig, t }); }
    for (const k of [...TOWN.keys()]) if (!used.has(k)) TOWN.delete(k); // (a city of your own that is gone again)
  }
  function town(t, I) {
    const n = t.city, h = hash('host city:' + n), h2 = hash('its decal:' + n), at = (l, q) => l[(q >>> 0) % l.length], { a, b, c } = t, calm = /^(Japan|South Korea|China|Taiwan|Hong Kong|Philippines|Singapore|Malaysia|Vietnam|Indonesia|Myanmar)$/.test(t.country);
    // the body in one of its two main colours, running gently into the other; the pattern in between them; the highlight for the accent only
    const mid = h % 3 === 0 && dist(b, '#000000') > 60 ? b : a, oth = mid === a ? b : a, bg = [[mix(mid, oth, 0.55), mid, mid], [mid, mid, mix(mid, oth, 0.55)], [mix(mid, '#05070c', 0.22), mid, mix(mid, '#ffffff', 0.1)], [mix(mid, oth, 0.3), mid, mix(mid, oth, 0.3)]][(h >>> 4) % 4];
    const step = (to, d) => { for (let k = 0.3; k <= 1; k += 0.08) { const q = mix(mid, to, k); if (dist(q, mid) >= d) return q; } return null; }, up = lumi(mid) < 0.5, light = step(oth, 92) || step(up ? '#ffffff' : '#05070c', 92), deep = step(lumi(mid) > 0.12 ? '#05070c' : '#ffffff', 60) || mix(mid, '#ffffff', 0.2), pale = step(up ? '#ffffff' : '#05070c', 120) || '#ffffff', hue = dist(c, mid) > 95 ? c : pale;
    let l = (OWNWAY[n] || FEEL[I.kind] || FEEL.skyline).filter((x) => K[x.split(' ')[0]] && !(calm && /^(rays|burst)/.test(x))); if (!l.length) l = FEEL.dome; const [kind, o] = readLayer(at(l, h >>> 7), true), z = OWNWAY[n] ? 1 : [0.82, 0.92, 1, 1.12, 1.26, 1.4][(h2 >>> 3) % 6];
    if (typeof o.r === 'number' && !/^(cables|meander)$/.test(kind)) o.r *= z; if (/^(peaks|tiger|waveform)$/.test(kind)) o.s = 1 + (h2 >>> 9) % 90; if (kind === 'candy') o.c = ['light', 'base'];
    const solo = /^(mandala|cables|rays|phyllo|terraces|marble|waves|peaks|flock|argyle|ribbon|leaves|stacks|tiger|merlon)$/.test(kind), mask = solo ? 0 : at(OWNWAY[n] ? [0, 0, 1, 2, 7] : [0, 0, 1, 2, 3, 4, 5, 6, 7], h2 >>> 12), xs = [22, 62, 128], c1 = rgb(mid), c2 = rgb(hue), near = (p, q, d) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < d; let k = 0, xi = 0; // (two cities in much the same colours never get the same accent, nor the same pattern laid on the same way)
    for (let i = 0; i < 39; i++) { const q = ((h2 >>> 16) + i) % 19; k = q < 13 ? q : 1 + (q - 13) % 3; xi = ((h >>> 14) + (q < 13 ? 0 : q < 16 ? 1 : 2)) % 3; const key = k > 0 && k < 4 ? k + ':' + xi : k; if (!(PAINTED[key] || (PAINTED[key] = [])).some((z) => z.n !== n && near(z.c1, c1, 100) && (near(z.c2, c2, 170) || z.kind === kind))) { PAINTED[key].push({ n, c1, c2, kind }); break; } }
    const x = fixedEntry([n + ' Edition', [['vibe', { kind, o, mask }], ['sweep', { k, x: xs[xi], c: ['acc', 'pale'] }]], at(['g', 'c', 'p', 'm'], h >>> 17), bg, hue]); Object.assign(x[4], { city: n, nu: false, things: null }); Object.assign(x[4].C, { light, deep, pale, dark: mix(mid, '#05070c', 0.5) }); return x;
  }
  /** the decal of the city an event is in (host: its look), or -1 */
  const cityDecal = (host) => { if (!host) return -1; towns(); if (host.city) { const q = TOWN.get(host.city); return q ? q.i : -1; } const n = cityOf(host); for (const [k, q] of TOWN) if (k.toUpperCase() === n) return q.i; return -1; };
  /** options with every real colour in them moved towards the paint; k 1: as they are */
  const pale = (o, base, k) => { if (k === 1) return o; const t = (x) => (typeof x === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(x) ? mix(base, x.length === 4 ? '#' + [...x.slice(1)].map((z) => z + z).join('') : x, k) : x), q = {}; Object.keys(o).forEach((n) => { q[n] = Array.isArray(o[n]) ? o[n].map((x) => (Array.isArray(x) ? x.map(t) : t(x))) : t(o[n]); }); return q; };
  /** a decal with colours of its own: the picture in layers, over a body that changes colour from tail to nose */
  function drawFixed(i, num, px, name) {
    const key = ['F', i, num, name || ''].join('|'); if (!px && cache.has(key)) return cache.get(key);
    const F = LIST[i][4], C = F.C, cv = px ? scratch || (scratch = document.createElement('canvas')) : document.createElement('canvas'), Z = px || SIZE, k = Z / (W + PAD * 2), H0 = hash('detail:' + LIST[i][0]), o2 = build(H0), who = [name ? `${num} ${String(name).toUpperCase()}` : `NO. ${num}`, `FX-${String(i - OWN + 1).padStart(2, '0')}`]; cv.width = cv.height = Z; const g = cv.getContext('2d'); g.fillStyle = C.base; g.fillRect(0, 0, Z, Z);
    [[0, true, false], [HT + 6, false, false], [HT + HS + 12, false, true]].forEach(([y, top, mir]) => {
      const H = top ? HT : HS, v = { top, mir, H, mid: HT / 2, num, city: 'RLCS', k, nu: F.nu, calm: !!F.city }, low = F.layers.some(([kind, o]) => BIG.has(kind) || /^(sunset|spiral|record|cityname)$/.test(kind) || o.one), A = { m: F.things, low, fx: true }; g.save(); g.scale(k, k); g.translate(PAD, y + 3); g.beginPath(); g.rect(L, -2.5, W + PAD * 2, H + 5); g.clip(); const f = g.createLinearGradient(-5, 0, 205, 0); F.bg.forEach((c, j) => f.addColorStop(j / (F.bg.length - 1), c)); g.fillStyle = f; g.fillRect(L, -3, W + 60, H + 6);
      if (!F.city) { // kept simple: the artwork in its own colours, at most one thing behind it (paler), and the driver's name
        v.calm = v.plain = true; v.nu = false; const l = F.layers.slice(-2); l.forEach(([kind, o0], n) => { const back = n < l.length - 1, o = pale(larger(kind, o0), C.base, back ? (SOFT.has(kind) ? 0.85 : 0.76) : kind === 'put' || LOUDLY.has(kind) || SOFT.has(kind) ? 1 : 0.95), R = rng(hash(LIST[i][0] + kind + n) + (top ? 1 : 2)); if (SOFT.has(kind)) { g.save(); K[kind](g, v, C, o, R); g.restore(); } else lay(g, v, C, k, kind, (q, C2) => K[kind](q, v, C2, o, R), Object.assign({}, o2, { stack: o })); });
        if (!top) { const up = lumi(C.base) < 0.45; label(g, v, who[0], 97, 53.5, 3.6, up ? '#f8fafc' : '#0b0e15', 54, false, up ? '#0b0e15' : '#f8fafc'); } g.restore(); return;
      }
      F.layers.forEach(([kind, o], n) => { const j = F.city || i - OWN + 200, R = rng(hash(kind + j + n) + (top ? 1 : 2)); if (SOFT.has(kind)) { g.save(); K[kind](g, v, C, o, R); g.restore(); } else lay(g, v, C, k, kind, (q, C) => K[kind](q, v, C, o, rng(hash(kind + j + n) + (top ? 1 : 2))), Object.assign({ stack: o }, o2)); });
      if (F.nu) edging(g, v, C, H0, A); if (F.city) { if (!top) label(g, v, who[0], 97, 53.5, 3.4, C.pale, 54, false, mix(C.base, '#05070c', 0.6)); } else finishing(g, v, C, H0, who, false, low); g.restore();
    });
    if (px) return cv; if (cache.size > 12) cache.delete(cache.keys().next().value); cache.set(key, cv); return cv;
  }
  /* Who drives what, and when. Time runs in eras: a new one begins with every event (js/app.js counts them), and in each everybody has another
     decal. Which kind it is goes round in five: once the team's, once one with fixed colours, three times a colour-changing one - so at any time
     20 % drive the team's, 20 % a fixed one and 60 % one that follows the match, and nobody has the same decal twice in a row. */
  const turn = (n, era) => (hash('drives:' + String(n || '').toLowerCase()) + (era | 0)) % 5, uses = (n, era) => turn(n, era) === 0;
  const cache = new Map();
  const SIZE = global.matchMedia && (global.matchMedia('(max-width: 900px)').matches || global.matchMedia('(pointer: coarse)').matches) ? 1024 : 1536; // (sharper where there is memory for it)
  /** The name a city decal carries: the host's, else the league's. */
  const cityOf = (h) => { const n = h && (h.city || String(h.name || '').replace(/,.*$/, '').replace(/\b(RLCS|20\d\d|Major|World Championship|Worlds|Winter|Spring|Fall|Kick-Off|Club|Open|League|Cup|Esports|FIFAe|Nations?)\b/gi, '').trim()) || ''; return (n.length > 2 && n.length < 17 ? n : 'RLCS').toUpperCase(); };
  /* The colour-changing decals are kept simple: the pattern in quiet tones of the car's own colour, one plain accent, and nothing else. Those with the
     same kind of pattern are laid on in different ways, with different accents, so that no two look alike. */
  const LOUDLY = new Set('slabs livery swoosh stripes chevrons blocks flames shark wings split number retro face skull tag pow flagband sunset record pinstripe laurel kerb film piano tape zipper ladder burst steps circuitmap globe hazard armour mandala compass guilloche rings eyes claws bolt rays web crack teeth tentacle phyllo helix pulse rope waveform cables spiral planets lace meander plait tread ribbon vortex drip'.split(' ')), FEW = new Set('stars splat camo blobs bubbles confetti petals leaves memphis constel comet koi curls sketch shards cow gears bloom jelly balls donuts coins dice citrus terrazzo paisley drops scribble spray stitch orbit atoms fireworks portals ripple flock molecule neon tetro'.split(' '));
  let plan = null; const planOf = (i) => { if (!plan) { const seen = {}, had = new Set(); plan = LIST.slice(0, OWN).map((x, j) => { if (j >= 550) return { k: 0, x: 0, c: ['acc', 'white'], mask: 0, tone: 0, bold: true, back: 0.28 }; /* (the newest are plain and bold by themselves) */ const n = seen[x[1]] = (seen[x[1]] == null ? hash('laid on:' + x[1]) % 104 : seen[x[1]] + 1), one = x[2] && (x[2].one || x[2].big || x[2].target), two = x[4] && x[4].layers.length > 1, known = had.has(x[1]), still = two || one || x[1] === 'put' || x[1] === 'icons' || LOUDLY.has(x[1]); had.add(x[1]); return { back: known && x[1] !== 'put' && x[1] !== 'icons' ? 0.55 : 0.28, k: still || n % 3 === 1 ? 0 : 1 + (n * 5) % 12, x: (n >> 1) % 3, c: [['acc', 'white'], ['white', 'acc'], ['black', 'acc'], ['acc', 'black'], ['white', 'white'], ['dark', 'light']][(n * 5 + (n >> 2)) % 6], mask: still ? 0 : [0, 1, 0, 2, 7, 0, 5, 4][(n * 3 + (n >> 3)) % 8], tone: n % 4 }; }); } return plan[i]; };
  /** its options, with fewer and larger pieces */
  const larger = (kd, o) => { const q = Object.assign({}, o); if (FEW.has(kd) && typeof q.n === 'number' && q.n > 6) { q.n = Math.max(5, Math.round(q.n * 0.6)); if (typeof q.r === 'number' && !/^(constel|coins)$/.test(kd)) q.r *= 1.25; } else if (kd === 'put' && !q.one) { if (typeof q.n === 'number' && q.n > 6) q.n = Math.max(6, Math.round(q.n * 0.62)); if (!q.line) q.r *= 1.22; if (q.row) { q.gx = (q.gx || 2.3) * 1.18; q.gy = (q.gy || 2.3) * 1.12; } } else if (typeof q.r === 'number' && !/^(qr|code|cables|sierp|web|record)$/.test(kd)) q.r *= 1.18; return q; };
  /** The palette of this car, quieter: k how far each tone may go from the paint. */
  const quiet = (C, k, min) => { const o = { base: C.base }; ['acc', 'white', 'black', 'light', 'pale', 'dark', 'deep'].forEach((r) => { let c = mix(C.base, C[r], /light|dark|deep/.test(r) ? Math.min(1, k * 1.7) : k); if (dist(c, C.base) < min) c = mix(C.base, lumi(C.base) > 0.4 ? '#05070c' : '#ffffff', min / 255); o[r] = c; }); return new Proxy(o, { get: (t, r) => t[r] || (typeof r === 'string' && r[0] === '#' ? r : undefined) }); };
  /** The unrolled picture of decal i for a car: base (side) and team colours, and the player's number. */
  let scratch = null;
  function draw(i, base, team, num, other, host, px, name) {
    if (isTeam(i)) return drawTeam(i, px); if (isFixed(i)) return drawFixed(i, num, px, name);
    const city = cityOf(host), key = [i, base, team, num, other, host ? [host.a, host.b, host.c, city] : '', name || ''].join('|'); if (!px && cache.has(key)) return cache.get(key);
    const [, kind, o] = LIST[i], C = palette(base, team, other, host), cv = px ? scratch || (scratch = document.createElement('canvas')) : document.createElement('canvas'), Z = px || SIZE, k = Z / (W + PAD * 2), H0 = hash('detail:' + LIST[i][0]), o2 = Object.assign(build(H0), { stack: o }), who = [name ? `${num} ${String(name).toUpperCase()}` : `NO. ${num}`, `RL-${String(i + 1).padStart(3, '0')}`]; cv.width = Z; cv.height = Z; const g = cv.getContext('2d'); g.fillStyle = C.base; g.fillRect(0, 0, Z, Z);
    const X = LIST[i][4], P = planOf(i), list = X ? X.layers : [[kind, o]], main = list[list.length - 1][0], tone = quiet(C, main === 'put' || P.bold || LOUDLY.has(main) || o.one ? 0.86 : [0.46, 0.6, 0.52, 0.7][P.tone], 40), faint = quiet(C, P.back, P.back > 0.4 ? 60 : 30);
    [[0, true, false], [HT + 6, false, false], [HT + HS + 12, false, true]].forEach(([y, top, mir]) => {
      const H = top ? HT : HS, v = { top, mir, H, mid: HT / 2, num, city, k, calm: true, plain: true }; g.save(); g.scale(k, k); g.translate(PAD, y + 3); g.beginPath(); g.rect(L, -2.5, W + PAD * 2, H + 5); g.clip(); const f = g.createLinearGradient(-5, 0, 205, 0); f.addColorStop(0, mix(C.base, '#05070c', 0.17)); f.addColorStop(0.55, C.base); f.addColorStop(1, mix(C.base, '#ffffff', 0.06)); g.fillStyle = f; g.fillRect(L, -3, W + 60, H + 6);
      list.slice(-2).forEach(([kd, a0], n, l) => { const Q = n < l.length - 1 ? faint : tone, a = larger(kd, a0), seed = (X ? hash(LIST[i][0] + kd + n) : hash(kind + i)) + (top ? 1 : 2), go = (q, C2) => K[kd](q, v, C2, REAL.has(kd) ? inTones(a, C2) : a, rng(seed)); if (SOFT.has(kd) && !P.mask) { g.save(); go(g, Q); g.restore(); } else lay(g, v, Q, k, kd, (q, C2) => { q.save(); go(q, C2); q.restore(); fadeTo(q, v, P.mask); }, Object.assign({}, o2, { stack: a })); });
      if (P.k) lay(g, v, C, k, 'trim', (q, C2) => K.sweep(q, v, C2, { k: P.k, x: [20, 64, 128][P.x], c: P.c }), o2);
      if (!top && who[0]) label(g, v, who[0], 97, 53.5, 3.6, dist(C.white, C.base) > dist(C.black, C.base) ? C.white : C.black, 54, false, dist(C.white, C.base) > dist(C.black, C.base) ? C.black : C.white);
      g.restore(); });
    if (px) return cv; if (cache.size > 12) cache.delete(cache.keys().next().value); cache.set(key, cv); return cv;
  }
  /** Where a point of the paint is in that picture. n: the triangle's normal, p: 0..1 along (forward), across, up. */
  const uv = (side, x, w, h) => { const y = side === 'top' ? w * HT + 3 : (side === 'mir' ? HT + HS + 12 : HT + 6) + 3 + (1 - h) * HS; return [(PAD + x * W) / (W + PAD * 2), y * (1024 / (W + PAD * 2)) / 1024]; };
  /** Every player has a decal of their own (by name); two in one match never share one. */
  function pick(names, teams, sides, when) {
    const era = when && when.era | 0, town = when ? cityDecal(when.host) : -1, club = (k) => { const t = teams && teams[k]; return t ? matchKit(t, sides && sides[k] === 'B', sides && teams.find((x, j) => x && sides[j] !== sides[k])) : null; }, mine = names.map((n, k) => { const f = global.RLDecals.choice, c = f && f(n); return c === 'team' ? club(k) : c == null || !LIST[c] ? null : c; }), used = new Set(mine.filter((c) => c != null)); // (decals chosen by hand first, see js/app.js)
    return names.map((n, k) => { if (mine[k] != null) return mine[k]; const t = uses(n, era) ? club(k) : null; if (t) return t; let i = auto(n, era, town); if (i >= CITY && used.has(i)) i = auto(n, era); while (used.has(i)) i = i >= CITY ? OWN : isFixed(i) ? OWN + (i - OWN + 7) % (CITY - OWN) : (i + 37) % OWN; used.add(i); return i; });
  }
  /** Resolves when the logos of these decals are loaded; true if there was something to wait for. */
  /** Resolves when the logos of these clubs are loaded. */
  const ready = (l) => Promise.all(l.map((t) => team(t)).filter(Boolean).map((i) => TEAM.get(i).wait));
  const wait = (l) => { const w = l.filter((i) => isTeam(i) && !(TEAM.get(TEAM.get(i).home) || TEAM.get(i)).done).map((i) => TEAM.get(i).wait); return Promise.all(w).then(() => w.length > 0); };
  /** a player's own decal; a quarter of those not in the team decal have one with fixed colours, 20 % of all players (the first 50 keep their drivers) */
  /** a player's decal in an era; town: the decal of the city the event is in, which half of those on a fixed one then drive */
  const auto = (n, era, town) => {
    const q = String(n || '').toLowerCase(), e = era | 0, fix = (x) => turn(q, x) === 1, raw = (x) => { const h = hash('decal:' + q + ':' + x + (fix(x) ? ' fixed' : '')) >>> 5, z = hash('newest:' + q + ':' + x) >>> 6, z2 = hash('era:' + q + ':' + x) >>> 6, z3 = hash('fourth:' + q + ':' + x) >>> 6; // (each new hundred gets its share, and whoever has one of the others keeps it)
       const at = (lo, n0) => (z3 % (n0 + 300) < 100 ? lo + n0 + 200 + h % 100 : z2 % (n0 + 200) < 100 ? lo + n0 + 100 + h % 100 : z % (n0 + 100) < 100 ? lo + n0 + h % 100 : lo + h % n0); return fix(x) ? at(OWN, 350) : at(0, 550); };
    if (town >= CITY && fix(e) && hash('at home:' + q + ':' + e) >>> 9 & 1) return town;
    const i = raw(e), last = raw(e - 1); return i === last ? (i + 1) % OWN : i;
  };
  const FINISH = { g: [0.2, 0.32], m: [0.05, 0.72], c: [0.62, 0.2], p: [0.38, 0.24] }, RIMS = ['#ffffff', '#ffffff', '#3a3f4a', '#ffd98a', null, '#9fb4cc'];
  // the Time Travel theme: which decals belong to which era
  const ERAS = {'1920s': 'Speakeasy|Skyscraper|Grand Ballroom|Gatsby Lines|Jazz Age|Private Eye|Midnight Hotel|Emerald Lounge|Flapper|Elevator Doors|Phonograph|Gumshoe', '1950s': 'Atomic Diner|Boomerang Bar|Tailfins|Drive-In|Jukebox Hero|Cocktail Hour|Googie Sign|Kidney Table|Pink Convertible|Milk Bar|Tiki Hour|Rock Around', '1960s': 'Flower Child|One Big Daisy|Mod Capsules|Party Line|Go-Go Boots|Shift Dress|Peace Van|Daisy Dress|Space Lounge|Hotline|Checkmate Mini|Swinging City', '1970s': "Roller Boogie|Brown Van|Wallpaper ’74|Saturday Night|Hot Wax|Shag Pile|Conversation Pit|Camper Van|Rainbow Rink|Grandma's Kitchen|Mirror Ball|Blobby|Avocado Suite|Sunken Lounge", '1980s': 'Neon Grid|Chrome Sunset|Mixtape Edge|Aerobics|Boombox Zigzag|Be Kind Rewind|Dial Tone|Night Highway|Digital Desert|Hi-Fi|Jazzercise|Power Suit|Video Night|Arcade Rug', '1990s': 'Shell Suit|Windbreaker|Pocket Game|Roller Blind|Slap Bracelet|Loading Page|Tracksuit Turquoise|Ski Jacket|Link Cable|Kids Channel|Curly Straw|You Are Online', '2000s': 'Bubblegum Web|Butterfly Clip|Orbit Chat|Ringtone|Burned Copy|Screensaver|Aqua Buttons|Lip Gloss|Planet Chat|Text Me Back|Mix CD|Jelly Case', 'Future': 'Hyperlane|Force Field|Airlock|Flying Commute|Drone Show|Splashdown|Warp Lane|Shield Generator|Docking Bay|Rush Hour 2090|Delivery Drones|Re-Entry'}, eraOf = new Map(); Object.keys(ERAS).forEach((e) => ERAS[e].split('|').forEach((n) => eraOf.set(n, e)));
  const api = global.RLDecals = { pack, unpack, eras: Object.keys(ERAS), eraOf: (i) => (LIST[i] && eraOf.get(LIST[i][0])) || '', ready, matchKit, loaded: (id) => { const E = TEAM.get(id); return !!(E.home ? TEAM.get(E.home) : E).done; }, OWN, isFixed, team, uses, wait, isTeam, brands: null, teamInfo: (id) => { const E = TEAM.get(id); if (E.home) dress(E); else settle(E); const C = teamColours(E); return { kit: E.kit || 1, base: C.base, name: E.name, key: E.key, pattern: E.d.name, design: E.d, cols: [C.base, C.white, C.acc, C.black], main: E.main }; }, bare: (id, px) => drawTeam(id, px, true), colourShare, clubKey, LIST, draw, uv, pick, auto, choice: null, index: (name) => { if (/ Edition$/.test(name)) towns(); return LIST.findIndex((x) => x[0] === name); }, CITY, towns: () => { towns(); return TOWN; }, cityDecal, number: (n) => 1 + hash('no:' + n) % 99, finish: (i) => FINISH[isTeam(i) ? TEAM.get(i).d.fin : LIST[i][3] || 'g'], trim: (i, base, team, other, host) => { if (isTeam(i) || isFixed(i)) return base; /* (the bumpers and sills keep the side's colour) */ const C = palette(base, team, other, host); return C[['black', 'white', 'dark', 'acc', 'light', 'black'][hash('trim:' + LIST[i][0]) % 6]]; }, accent: (base, team, other, host) => palette(base, team, other, host).acc, rim: (n, acc) => { const r = RIMS[hash('rim:' + n) % RIMS.length]; return r || acc; }, UNFOLD: HS / W, thumb: SIZE > 1024 ? 640 : 512 };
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
  const FENNEC = { base: (global.RLBase || '') + 'models/fennec/', late: [], state: 'idle', scene: null, waiters: [], mats: {}, tex: null, fit: null };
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
          const tl = new T.TextureLoader(), tx = (f, srgb) => { let t; if (global.RLBase) { /* (in a thread there are no images, only bitmaps) */ t = new T.Texture(); FENNEC.late.push(fetch(FENNEC.base + f).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((b) => { t.image = b; t.needsUpdate = true; }).catch(() => {})); } else t = tl.load(FENNEC.base + f); t.flipY = false; if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; };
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
    const looks = global.RLDecals ? global.RLDecals.pick(this.pitch.cars.map((k) => k.name), this.pitch.cars.map((k) => teams[k.side === 'A' ? 0 : 1]), this.pitch.cars.map((k) => k.side), this.pitch.when) : [];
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
    const D = global.RLDecals; if (!D || !this.carViews) return; const now = D.pick(this.carViews.map((cv) => cv.k.name), this.carViews.map((cv) => cv.team), this.carViews.map((cv) => cv.k.side), this.pitch.when);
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
  Garage.prototype.show = function (L) {
    if (!this.body) return; const out = carLook(this.T, { decal: L.decal, k: { side: L.side, name: L.name } }, { color: L.team }, L.host || null, L.cols, this.px), M = this.mats; if (!out) return;
    if (!M) { this.mats = out; setLook(this.body, out); } else { /* the same paint, a new picture on it (new materials would mean new shaders, which takes far longer than the drawing) */
      const a = M['Fennec - Body'], b = out['Fennec - Body'], old = a.map; a.map = a.emissiveMap = a.roughnessMap = a.bumpMap = b.map; a.metalness = b.metalness; a.roughness = b.roughness; if (old) old.dispose();
      M.Paint.color.copy(out.Paint.color); M.Paint.emissive.copy(out.Paint.emissive); M['Alpha Rim'].color.copy(out['Alpha Rim'].color); }
    this.draw();
  };
  Garage.prototype.size2 = function (w, h) { if (this.w2 !== w + 'x' + h) { this.w2 = w + 'x' + h; this.size(w, h); } };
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
    if (this.shape) return this.shape; // (given from outside: js/ceremony.js, a frame that also has to fit in height)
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
    if (I && !I.done && !this.replay && !this.pitch.free && this.cam.mode === 'auto') {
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
    const mode = this.replay ? 'replay' : this.pitch.free ? 'free' : this.cam.mode === 'auto' ? 'broadcast' : this.cam.mode;
    const G = this.goalInfo;
    if (mode === 'free') { // a freestyle run (js/solo1v1.js): close to car and ball, from the open side, swinging round slowly; wider when the shot goes away
      const F = this.pitch.free, sd = F.dir || 1, k = S.cars[F.i || 0], kx = k.x * SC, ky = k.y * SC, kz = k.z * SC, tt = this.pitch.simT || 0, away = Math.hypot(bx - kx, by - ky, bz - kz), late = tt > F.tF, far = late ? 0 : clamp((away - 11) / 22, 0, 1), w = late ? clamp((tt - F.tF) * 1.4, 0, 0.72) : 0.42 + 0.12 * far; // (far: ball and car a long way apart, like off the own backboard: both have to be in the picture)
      if (this.freeS == null || Math.abs(ky) > 26) this.freeS = ky > 0 ? -1 : 1; const mx = lerp(kx, bx, w), my = lerp(ky, by, w), mz = lerp(kz, bz, w), nar = clamp(1.6 / (this.camera.aspect || 1.7), 1, 1.72);
      const cv0 = [[0.66, 0.1, 0.55], [0.8, 0.09, 0.4], [0.5, 0.3, 0.5], [0.38, 0.12, 0.45], [0.62, 0.05, 0.3]][F.cam || 0]; /* (every run gets one of five: from the side, from behind, swinging round, from ahead, low) */ const A = Math.PI * (lerp(cv0[0], 0.24, late ? 0 : clamp((sd * (kx - bx) - 5) / 9, 0, 1)) + cv0[1] * Math.sin(tt * cv0[2])), R = clamp(5.6 + away * 0.72, 6.4, 21 + 14 * far) * nar; pos.set(clamp(mx + sd * Math.cos(A) * R, -(L - 250) * SC, (L - 250) * SC), clamp(mz * (F.cam === 4 ? 0.5 : 0.74) + (F.cam === 4 ? 0.5 : 1.4), 1.2, 17.5), clamp(my + this.freeS * Math.sin(A) * R, -W * SC + 2.5, W * SC - 2.5));
      look.set(mx + 0.6 * sd, Math.max(0.7, mz), my); fov = 50 + 20 * far; kPos = late ? 2.2 : 3.6; kLook = 8;
    } else if (mode === 'replay') {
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
      if (P.star != null && P.cars[P.star]) { this.focus = P.cars[P.star]; this.focusT = this.real; } // (a goal's replay: the scorer, all the way)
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
      if (k.dead > 0 || !cv.root.visible || this.pitch.free || (this.cam.mode === 'ballcam' && this.pitch.star != null && this.pitch.cars[this.pitch.star] === k)) return; // (seen from behind the scorer his name would lie on the ball)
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
         x0 = 24 - (1 - slide) * 420, name = String(e.scorer || '').toUpperCase(), kind = global.RLPitch && global.RLPitch.STYLES && (((global.RLPhysPitch || {}).MECH || {})[e.style] || ({ helireset: 1, triplereset: 1, tornado: 1, lateflick: 1, r180: 1, flipreset: 1, doublereset: 1, mustyreset: 1, wallair: 1, groundpinch: 1, breezi: 1, airroll: 1, kuxir: 1, flick: 1, musty: 1, doubletap: 1, backboard: 1, airdribble: 1, aerialredirect: 1, ceiling: 1, wallshot: 1 })[e.style]) ? global.RLPitch.STYLES[e.style].label : '', sub = [kind, e.assist ? 'Assist ' + e.assist : kind ? '' : 'Solo goal', e.speed ? e.speed + ' km/h' : ''].filter(Boolean).join('  ·  ');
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

  View3D.fennec = { load: loadFennec, make: makeFennec, look: carLook, sync: syncTeamColors, wait: () => FENNEC.late, failed: () => FENNEC.state === 'failed' }; // (the decal sheet)
  View3D.buildCar = buildCar; View3D.DESIGNS = DESIGNS; // for the car preview
  View3D.CAMS = [['auto', 'Auto'], ['broadcast', 'Broadcast'], ['ballcam', 'Ball cam'], ['overhead', 'Overhead']];
  global.RLPitch3D = View3D;
})(window);

/* ================= small pictures of cars (window.RLDecalPics) =================
   The galleries, the picker and the tournament page show hundreds of cars. They are drawn in a background thread (js/rewatch.js starts
   it, this file runs in it), so the page itself stays smooth; finished ones are kept there, so they are back at once. Where a browser
   cannot do that, they are drawn in the page, one per frame. want(canvas, look): draw it there; drop(canvas): it is out of sight. */
(function (global) {
  'use strict';
  const slim = (t) => (t ? { kind: t.kind, name: t.name, a: t.a, b: t.b, c: t.c, city: t.city, country: t.country } : null);
  if (typeof WorkerGlobalScope !== 'undefined' && global instanceof WorkerGlobalScope) { // in the thread
    const D = global.RLDecals, V3 = global.RLPitch3D, kept = new Map(); let G = null, size = '', line = Promise.resolve(); const say = (q, l) => global.postMessage(q, l || []);
    const make = async (q) => {
      if (q.themes) { const A = q.about; global.RL_EVENT_THEMES = q.themes; global.RLCutscene = { about: (c) => ({ kind: A[c] }) }; }
      const old = kept.get(q.key); if (old) { const b = await createImageBitmap(old); say({ id: q.id, b }, [b]); return; } if (!q.look) { say({ id: q.id, again: true }); return; }
      const L = q.look, z = L.w + 'x' + L.h, i = q.team ? D.unpack(q.team, q.kit) : q.town ? D.index(q.town) : q.i; if (z !== size) { size = z; G.size(L.w, L.h); } G.px = q.px; G.tilt = L.tilt || 0.42; G.show(Object.assign({}, L, { decal: i }));
      const store = G.canvas.convertToBlob({ type: 'image/webp', quality: 0.92 }), b = G.canvas.transferToImageBitmap(); say({ id: q.id, b }, [b]);
      try { if (kept.size > 3000) { kept.clear(); say({ forget: true }); } kept.set(q.key, await store); say({ keep: q.key }); } catch (e) { /* then it is drawn again next time */ }
    };
    global.RLDecalShop = { open: () => { G = new V3.Garage(new OffscreenCanvas(236, 150), { w: 236, h: 150, still: true, px: 512 }); const w = setInterval(() => { if (V3.fennec.failed()) { clearInterval(w); say({ failed: 'model' }); } }, 250); G.ready.then(() => { clearInterval(w); return Promise.all(V3.fennec.wait()); }).then(() => { say({ ready: true }); }, (e) => say({ failed: String(e) })); global.onmessage = ({ data: q }) => { line = line.then(() => make(q)).catch((e) => say({ id: q.id, error: String(e) })); }; } };
    return;
  }
  let W = null, st = 0, busy = 0, nid = 1, sent = '', L = null, raf = 0, rest = 0, slips = 0; const Q = [], seen = { t: 0, y: 0, v: 0 }, out = new Map(), known = new Set(); // st: 0 not started, 1 starting, 2 there, 3 has to be done in the page
  const paint = (cv, s) => { cv.width = s.width; cv.height = s.height; cv.getContext('2d').drawImage(s, 0, 0); };
  function off(why) { if (W) { W.terminate(); W = null; } st = why; busy = 0; known.clear(); sent = ''; out.forEach((x) => { if (x.cv._key === x.key && !Q.includes(x.cv)) Q.push(x.cv); }); out.clear(); if (why === 3) go(); }
  function start() {
    st = 1; const src = (global.document.querySelector('script[src*="rewatch.js"]') || {}).src; try { if (!src || typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function' || !OffscreenCanvas.prototype.transferToImageBitmap || !new OffscreenCanvas(8, 8).getContext('webgl2')) throw 0; W = new Worker(src); } catch (e) { off(3); return; }
    const me = W, late = setTimeout(() => { if (W === me && st === 1) off(3); }, 20000); W.onerror = () => { if (W === me) off(3); };
    W.onmessage = ({ data: q }) => {
      if (W !== me) return; if (q.failed) { off(3); return; } if (q.ready) { clearTimeout(late); st = 2; go(); return; } if (q.keep) { known.add(q.keep); return; } if (q.forget) { known.clear(); return; }
      const x = out.get(q.id); if (!x) return; out.delete(q.id); busy--; const on = x.cv._key === x.key && x.cv.isConnected; if (q.b) { if (on) paint(x.cv, q.b); q.b.close(); } else { known.delete(x.key); if (on && !Q.includes(x.cv)) Q.push(x.cv); if (q.error && ++slips > 3) { off(3); return; } } go();
    };
    W.postMessage({ hello: true, decals: { base: new URL('.', global.document.baseURI).href, dpr: Math.min(2, global.devicePixelRatio || 1) } });
  }
  const themes = () => { const T = global.RL_EVENT_THEMES || {}, l = Object.keys(T).filter((k) => T[k].kind === 'host' && T[k].city), sig = l.length + '|' + l.slice(-40).map((k) => T[k].city + T[k].a + T[k].b + T[k].c).join(); return { T, l, sig }; };
  async function order(cv) {
    const key = cv._key, s = cv._look, D = global.RLDecals, id = nid++, x = { cv, key }, m = { id, key }; busy++; out.set(id, x);
    try {
      if (!known.has(key)) { const d = s.decal; m.px = D.thumb; m.look = Object.assign({}, s, { host: slim(s.host), decal: 0 });
        if (D.isTeam(d)) { const p = await D.pack(d); m.team = p.team; m.kit = p.kit; } else if (d >= D.CITY) { const { T, l, sig } = themes(); m.town = D.LIST[d][0]; if (sig !== sent) { sent = sig; m.themes = {}; m.about = {}; l.forEach((k) => { m.themes[k] = slim(T[k]); m.about[T[k].city] = (global.RLCutscene.about(T[k].city) || {}).kind; }); } } else m.i = d; }
      if (!out.has(id)) return; W.postMessage(m, m.team ? [m.team.img, m.team.art].filter(Boolean) : []);
    } catch (e) { if (out.delete(id)) { busy--; if (++slips > 3) off(3); else go(); } }
  }
  /** the next one: whatever is nearest to the middle of the screen */
  function next() {
    for (let i = Q.length - 1; i >= 0; i--) if (!Q[i]._key || !Q[i].isConnected) Q.splice(i, 1); if (Q.length < 2) return Q.shift(); const H = global.innerHeight, t = performance.now(), y = global.scrollY || 0; let b = 0, bd = 1e9;
    if (t - seen.t > 60) { seen.v = t - seen.t < 900 ? (y - seen.y) / (t - seen.t) : 0; seen.y = y; seen.t = t; } const ahead = seen.v * 450; // (while scrolling: what will be in the middle by the time it is drawn)
    for (let i = 0; i < Q.length; i++) { const r = Q[i].getBoundingClientRect(), m = (r.top + r.bottom) / 2 - ahead, d = Math.max(0, Math.abs(m - H / 2) - H / 2) * 4 + (seen.v ? Math.abs(m - H / 2) : r.top) * 0.5 + r.left * 0.05; if (d < bd) { bd = d; b = i; } } return Q.splice(b, 1)[0];
  }
  function go() {
    clearTimeout(rest); rest = setTimeout(() => { if (!Q.length && !busy) { if (W) off(0); if (L) { L.dispose(); L = null; } } }, 120000); if (!Q.length) return; if (st === 0) start();
    if (st === 2) { while (busy < 2 && Q.length) { const cv = next(); if (cv) order(cv); } } else if (st === 3 && !raf) raf = global.requestAnimationFrame(step);
  }
  function step() { // in the page itself
    raf = 0; const V3 = global.RLPitch3D, D = global.RLDecals; const cv = next(); if (!cv) return; const s = cv._look, key = cv._key;
    const draw = () => { if (cv._key !== key) return; if (L && L.body) { L.size2(s.w, s.h); L.tilt = s.tilt || 0.42; L.show(s); paint(cv, L.canvas); } else { const c = s.cols || ['#1f8bff', '#ff7a1a'], a = s.side === 'B' ? 1 : 0, pic = D.draw(s.decal, c[a], s.team || '#ffffff', D.number(s.name), c[1 - a], s.host, 512), k = 512 / 260; cv.width = 400; cv.height = 208; cv.getContext('2d').drawImage(pic, 30 * k, 3 * k, 200 * k, 104 * k, 0, 0, 400, 208); } };
    if (V3 && V3.supported() && !L) { try { L = new V3.Garage(global.document.createElement('canvas'), { w: s.w, h: s.h, still: true, px: D.thumb }); } catch (e) { L = null; } } const ok = L && !L.body ? new Promise((r) => { /* (without the model: the flat picture) */ const w = setInterval(() => { if (V3.fennec.failed()) { clearInterval(w); r(); } }, 150); L.ready.then(() => { clearInterval(w); setTimeout(r, 120); }); }) : null;
    Promise.all([ok, D.wait([s.decal])]).then(() => { draw(); if (Q.length && !raf) raf = global.requestAnimationFrame(step); });
  }
  global.RLDecalPics = {
    want(cv, s) { const D = global.RLDecals, h = s.host, key = [D.isTeam(s.decal) ? s.decal : D.LIST[s.decal][0], s.side, s.name || '', s.team || '', h ? h.name + h.a + h.b + h.c : '', (s.cols || []).join(), s.w + 'x' + s.h].join('|'); if (cv._key === key) return; cv._key = key; cv._look = s; if (!Q.includes(cv)) Q.push(cv); go(); },
    drop(cv) { const i = Q.indexOf(cv); if (i >= 0) Q.splice(i, 1); if (cv._key) { cv._key = null; cv.width = 8; cv.height = 5; } },
    mode: () => ['idle', 'starting', 'thread', 'page'][st], here: () => off(3),
  };
})(typeof window !== 'undefined' ? window : globalThis);
