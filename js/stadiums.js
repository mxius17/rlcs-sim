/*
 * RLStadiums - the arenas a series is played in, one per game (each season has its own rotation, more arenas in
 * the second part of this file), and what stands around the pitch in each: sky, light,
 * turf, stands and buildings. All of it is drawn from simple shapes when a game starts (own designs after the places'
 * names, no game files). The pitch, walls, ramps and goals are the same everywhere - the physics plays on them - and
 * team colours, boards and the centre circle still follow the event (js/pitch3d.js).
 *
 * To keep it light on phones every side of an arena is merged into a handful of meshes (one per material). The sides
 * are separate so that the one the camera looks in through can be left out of the picture.
 */
(function (global) {
  'use strict';
  const LIST = [
    { id: 'mannfield', name: 'Mannfield Stadium', mood: 'Afternoon', flat: { bg: '#16324d', turf: '#2c7a3a' } },
    { id: 'temple', name: 'Forbidden Temple', mood: 'Sunset', flat: { bg: '#3a1719', turf: '#4b6b2c' } },
    { id: 'futura', name: 'Futura Garden', mood: 'Morning', flat: { bg: '#17454a', turf: '#2f8a4c' } },
    { id: 'utopia', name: 'Utopia Coliseum', mood: 'Dawn', flat: { bg: '#2a2b55', turf: '#2b7a5a' } },
    { id: 'sovereign', name: 'Sovereign Heights', mood: 'Golden hour', flat: { bg: '#3d2a1b', turf: '#37702f' } },
    { id: 'neotokyo', name: 'Neo Tokyo', mood: 'Night', flat: { bg: '#1c0f3a', turf: '#1c4a4a' } },
    { id: 'champions', name: 'Champions Field', mood: 'Night', flat: { bg: '#0d1430', turf: '#256a34' } },
  ];
  const byId = (id) => LIST.find((s) => s.id === id) || LIST.find((s) => s.id === 'champions');

  /* ================= the map rotation =================
   * One rotation per season: five arenas for games 1 to 5 that change from season to season, then always Neo Tokyo as
   * game 6 and Champions Field as the deciding game. The rotation of 2027 is given; from there every season on (and back)
   * swaps two or three arenas - those that have been in longest go first, those away longest come in first - and nothing
   * that has just left comes straight back. Worked out from the season alone, so it is the same wherever it is asked for. */
  const BASE = { year: 2027, maps: ['mannfield', 'temple', 'futura', 'utopia', 'sovereign'] }, SIXTH = 'neotokyo', DECIDER = 'champions';
  const OLD = { '2022-23': -4, '2021-22': -5, SX: -6, S9: -7, S8: -8, S7: -9, S6: -10, S5: -11, S4: -12, S3: -13, S2: -14, S1: -15 };
  /** A season key ('2027', 2031, '2022-23', 'S7') as seasons away from 2027. */
  const seasonNo = (key) => { const k = String(key == null ? BASE.year : key); if (OLD[k] != null) return OLD[k]; const y = parseInt(k, 10); return Number.isFinite(y) ? Math.max(-400, Math.min(400, y - BASE.year)) : 0; };
  const roll = (n, k) => { let x = Math.imul((n + 1009) * 7919 + k * 104729, 0x9E3779B1); x ^= x >>> 15; x = Math.imul(x, 0x85EBCA6B); x ^= x >>> 13; return (x >>> 0) / 4294967296; };
  const chain = {};
  function stateAt(n) {
    if (chain[n]) return chain[n];
    if (n === 0) return (chain[0] = { maps: BASE.maps.slice(), since: Object.fromEntries(BASE.maps.map((id) => [id, 0])), left: {} });
    const dir = Math.sign(n); let k = n; while (!chain[k] && k !== 0) k -= dir; stateAt(k);
    for (k += dir; ; k += dir) {
      const was = chain[k - dir], a = Math.abs(k), maps = was.maps.slice(), since = Object.assign({}, was.since), left = Object.assign({}, was.left);
      const swaps = roll(k, 0) < 0.55 ? 2 : 3, rest = LIST.map((s) => s.id).filter((id) => id !== SIXTH && id !== DECIDER && !maps.includes(id));
      const out = was.maps.slice().sort((x, y) => (a - since[y]) + roll(k, was.maps.indexOf(y) + 20) * 1.5 - (a - since[x]) - roll(k, was.maps.indexOf(x) + 20) * 1.5).slice(0, swaps);
      const away = (id) => (left[id] == null ? 40 : a - left[id]), fresh = rest.filter((id) => away(id) > 1);
      const come = fresh.sort((x, y) => away(y) + roll(k, y.length * 31 + y.charCodeAt(1)) * 4 - away(x) - roll(k, x.length * 31 + x.charCodeAt(1)) * 4).slice(0, swaps);
      out.slice(0, come.length).forEach((id, i) => { maps[maps.indexOf(id)] = come[i]; left[id] = a; delete since[id]; since[come[i]] = a; });
      if (roll(k, 9) < 0.5) { const i = Math.floor(roll(k, 10) * 5), j = Math.floor(roll(k, 11) * 5); [maps[i], maps[j]] = [maps[j], maps[i]]; } // two of them change places now and then
      chain[k] = { maps, since, left }; if (k === n) return chain[n];
    }
  }
  /** A season's rotation: the seven arenas, in game order. */
  function rotation(season) { return stateAt(seasonNo(season)).maps.concat(SIXTH, DECIDER).map(byId); }
  /** What a season changed against the one before: { fresh: [arenas in], gone: [arenas out] }. */
  function changes(season, before) { const a = rotation(season), b = before != null ? rotation(before) : stateAt(seasonNo(season) - 1).maps.map(byId); return { fresh: a.filter((x) => !b.includes(x) && x.id !== SIXTH && x.id !== DECIDER), gone: b.filter((x) => !a.includes(x)) }; }
  /** The arena of game gi (from 0) in a best-of-bo of that season: the rotation in order, the deciding game always at Champions Field. */
  function forGame(gi, bo, season) { const R = rotation(season); return gi >= (bo || 1) - 1 ? R[6] : R[gi % 6]; }

  /* ================= the builder ================= */
  const HX = 60, HZ = 41; // the pitch with its goals, half length and half width (1 = 100 uu)
  const SIDES = ['far', 'near', 'blue', 'orange'];

  function Builder(H) {
    const T = this.T = H.T; this.H = H; this.buf = {}; this.group = new T.Group(); this.sides = {}; this.anim = []; this.tex = [];
    SIDES.concat('all').forEach((s) => { this.sides[s] = new T.Group(); this.group.add(this.sides[s]); });
    this.mats = {
      lit: new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
      glow: new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
      soft: new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false, side: T.FrontSide }),
    };
    // a glow: strongest in the middle, gone at its edge
    this.mats.soft.onBeforeCompile = (sh) => { sh.vertexShader = 'varying vec3 vGn; varying vec3 vGv;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvGn = normalMatrix * normal; vGv = -mvPosition.xyz;'); sh.fragmentShader = 'varying vec3 vGn; varying vec3 vGv;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float q = abs(dot(normalize(vGn), normalize(vGv))); diffuseColor.a *= q * q; }'); };
    this.rs = 7; // the same arena looks the same every time
    this.tiers = []; this.movers = []; this.uni = { t: { value: 0 }, hype: { value: 0 } }; this.hype = 0;
  }
  const BP = Builder.prototype;
  BP.r = function (a, b) { this.rs = (this.rs * 16807) % 2147483647; return a + (this.rs / 2147483647) * (b - a); };
  BP.pick = function (a) { return a[Math.floor(this.r(0, a.length - 0.001))]; };
  /** A place on a side: u along it, dist out from the wall, y up; local +z then faces the pitch. */
  BP.at = function (side, u, dist, y, turn) {
    const T = this.T, m = new T.Matrix4(), a = { far: 0, near: Math.PI, blue: Math.PI / 2, orange: -Math.PI / 2 }[side] || 0;
    m.makeRotationY(a + (turn || 0));
    const p = side === 'far' ? [u, -(HZ + dist)] : side === 'near' ? [-u, HZ + dist] : side === 'blue' ? [-(HX + dist), -u] : side === 'orange' ? [HX + dist, u] : [u, dist];
    m.setPosition(p[0], y || 0, p[1]); return m;
  };
  /** Adds a geometry: moved by local (x, y, z, rotation) inside the frame M, in one colour (or a function of height). */
  BP.add = function (side, kind, geo, col, M, x, y, z, rx, ry, rz) {
    const T = this.T, key = side + '|' + kind, B = this.buf[key] || (this.buf[key] = { p: [], n: [], c: [], uv: [] });
    const g = geo.index ? geo.toNonIndexed() : geo, m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)); m.setPosition(x || 0, y || 0, z || 0); if (M) m.premultiply(M);
    const nm = new T.Matrix3().getNormalMatrix(m), v = new T.Vector3(), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, c = new T.Color();
    if (typeof col !== 'function') c.set(col).convertSRGBToLinear();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (typeof col === 'function') c.set(col(v)).convertSRGBToLinear(); v.applyMatrix4(m); B.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); B.n.push(v.x, v.y, v.z); B.c.push(c.r, c.g, c.b);
      if (U) B.uv.push(U.getX(i), U.getY(i)); else B.uv.push(0, 0);
    }
  };
  BP.box = function (side, kind, w, h, d, col, M, x, y, z, rx, ry, rz) { this.add(side, kind, new this.T.BoxGeometry(w, h, d), col, M, x, y, z, rx, ry, rz); };
  BP.cyl = function (side, kind, rt, rb, h, seg, col, M, x, y, z, rx, ry, rz) { this.add(side, kind, new this.T.CylinderGeometry(rt, rb, h, seg), col, M, x, y, z, rx, ry, rz); };
  BP.ball = function (side, kind, r, col, M, x, y, z, sy) { const g = new this.T.SphereGeometry(r, 8, 5); if (sy) g.scale(1, sy, 1); this.add(side, kind, g, col, M, x, y, z); };
  /** A tower with a window pattern on it (kind = a textured material), the pattern to scale. */
  BP.tower = function (side, kind, w, h, d, col, M, x, y, z, cell) {
    const g = new this.T.BoxGeometry(w, h, d), U = g.attributes.uv, N = g.attributes.normal, k = cell || 16, o = Math.floor(this.r(0, 8)) / 8;
    for (let i = 0; i < U.count; i++) { const side0 = Math.abs(N.getX(i)) > 0.5 ? d : w; if (Math.abs(N.getY(i)) > 0.5) U.setXY(i, 0.001, 0.001); else U.setXY(i, o + (U.getX(i) * side0) / k, o + (U.getY(i) * h) / k); }
    this.add(side, kind, g, col, M, x, y + h / 2, z);
    if (h > 24) { // the roof: a parapet, machine rooms, a tank or a mast (worked out from the size, so nothing else moves)
      const q = (n) => Math.abs(Math.sin(w * 12.9 + h * 7.7 + n * 3.1)), dk = '#' + new this.T.Color(col).multiplyScalar(0.55).getHexString(), Y = y + h;
      this.box(side, 'lit', w + 0.7, 0.8, d + 0.7, dk, M, x, Y + 0.1, z); this.box(side, 'lit', w * (0.25 + 0.2 * q(1)), 2 + 2 * q(2), d * 0.4, dk, M, x + w * 0.2 * (q(3) - 0.5), Y + 1.4, z);
      if (q(4) > 0.55) this.cyl(side, 'lit', 0.08, 0.22, 7 + 6 * q(5), 4, '#4a5060', M, x - w * 0.28, Y + 4, z); else if (q(4) > 0.25) this.cyl(side, 'lit', w * 0.1, w * 0.1, 3, 8, dk, M, x - w * 0.27, Y + 1.9, z + d * 0.15);
    }
  };
  /** The rounded outline of the pitch, off metres outside the walls: [x, z, outward normal x, z, length so far]. */
  function outline(off) {
    const hx = HX + off, hz = HZ + off, r = Math.min(hz - 2, 16 + off * 0.8), out = [];
    [[1, -1], [1, 1], [-1, 1], [-1, -1]].forEach(([sx, sz], q) => {
      const a0 = -Math.PI / 2 + (q * Math.PI) / 2;
      for (let i = 0; i <= 6; i++) { const a = a0 + (i / 6) * (Math.PI / 2); out.push([sx * (hx - r) + Math.cos(a) * r, sz * (hz - r) + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
      const n = out[out.length - 1], next = [[1, 1], [-1, 1], [-1, -1], [1, -1]][q], b = a0 + Math.PI / 2; // the straight to the next corner
      const e = [next[0] * (hx - r) + Math.cos(b) * r, next[1] * (hz - r) + Math.sin(b) * r];
      for (let i = 1; i < 8; i++) out.push([n[0] + ((e[0] - n[0]) * i) / 8, n[1] + ((e[1] - n[1]) * i) / 8, n[2], n[3]]);
    });
    out.push(out[0].slice()); let len = 0; out.forEach((p, i) => { if (i) len += Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]); p[4] = len; });
    return out;
  }
  const sideOf = (nx, nz) => (Math.abs(nx) > 0.75 ? (nx > 0 ? 'orange' : 'blue') : nz > 0 ? 'near' : 'far');
  /** A band all the way round, from off1 out / y1 up to off2 / y2. o: { rep: texture length, v0, v1, sides, skip } */
  BP.ring = function (kind, off1, y1, off2, y2, col, o) {
    const T = this.T, a = outline(off1), b = outline(off2), O = o || {}, rep = O.rep || 40, C = new T.Color();
    for (let i = 0; i < a.length - 1; i++) {
      const s = sideOf(a[i][2] + a[i + 1][2], a[i][3] + a[i + 1][3]); if (O.sides && !O.sides.includes(s)) continue; if (O.skip && O.skip(i)) continue;
      const key = s + '|' + kind, B = this.buf[key] || (this.buf[key] = { p: [], n: [], c: [], uv: [] });
      const q = [[a[i], y1, 0], [a[i + 1], y1, 0], [b[i + 1], y2, 1], [a[i], y1, 0], [b[i + 1], y2, 1], [b[i], y2, 1]];
      const d1 = off2 - off1, d2 = y2 - y1, l = Math.hypot(d1, d2) || 1; C.set(typeof col === 'function' ? col(i, a[i]) : col).convertSRGBToLinear();
      q.forEach(([p, y, t]) => { B.p.push(p[0], y, p[1]); B.n.push((-p[2] * d2) / l, Math.abs(d1) / l, (-p[3] * d2) / l); B.c.push(C.r, C.g, C.b); B.uv.push((p === a[i] || p === b[i] ? a[i][4] : a[i + 1][4]) / rep, t ? (O.v1 == null ? 1 : O.v1) : O.v0 || 0); });
    }
  };
  /** Something repeated round the pitch, every `step` metres at off: f(side, frame, index). */
  BP.around = function (off, step, f, y) {
    const o = outline(off), total = o[o.length - 1][4], n = Math.round(total / step); let k = 0;
    for (let i = 0; i < n; i++) {
      const at = (i / n) * total; while (k < o.length - 2 && o[k + 1][4] < at) k++;
      const a = o[k], b = o[k + 1], t = (at - a[4]) / Math.max(1e-6, b[4] - a[4]), nx = a[2] + (b[2] - a[2]) * t, nz = a[3] + (b[3] - a[3]) * t;
      const m = new this.T.Matrix4().makeRotationY(Math.atan2(-nx, -nz)); m.setPosition(a[0] + (b[0] - a[0]) * t, y || 0, a[1] + (b[1] - a[1]) * t); f(sideOf(nx, nz), m, i);
    }
  };
  /** A material with a picture on it. */
  BP.mat = function (kind, tex, o) { const T = this.T; this.tex.push(tex); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(1, 1); this.mats[kind] = new (o && o.lit ? T.MeshLambertMaterial : T.MeshBasicMaterial)(Object.assign({ map: tex, vertexColors: true, side: T.DoubleSide }, o && o.p)); };
  BP.done = function () {
    const T = this.T;
    Object.keys(this.buf).forEach((key) => { const [side, kind] = key.split('|'), B = this.buf[key], g = new T.BufferGeometry();
      if (side.slice(0, 2) !== 'mv' && (kind === 'lit' || (this.mats[kind].isMeshLambertMaterial && kind !== 'crowd'))) for (let i = 0; i < B.p.length; i += 9) { // shade: darker near the ground and under things, every face a touch different
        const q = Math.abs(Math.sin(B.p[i] * 12.99 + B.p[i + 1] * 78.2 + B.p[i + 2] * 37.7)); for (let k = i; k < i + 9; k += 3) { const y = B.p[k + 1], a = Math.min(1, Math.max(0, (y + 0.5) / 7)), f = (0.68 + 0.32 * a * (2 - a)) * (B.n[k + 1] < -0.25 ? 0.6 : 1) * (0.965 + 0.07 * q); B.c[k] *= f; B.c[k + 1] *= f; B.c[k + 2] *= f; } } g.setAttribute('position', new T.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(B.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(B.c, 3)); if (this.mats[kind].map) g.setAttribute('uv', new T.Float32BufferAttribute(B.uv, 2)); const m = new T.Mesh(g, this.mats[kind]); if (kind === 'soft') m.renderOrder = 2; this.sides[side].add(m); });
    this.buf = {};
  };

  /* ================= shared pieces ================= */
  /** The sky all round. o: { top, mid, low, ground, sun: [across 0-1, height 0-1, size, colour], clouds, stars, cloudCol } */
  BP.sky = function (o) {
    const T = this.T, self = this, W = this.H.small ? 1024 : 2048, tx = this.H.canvasTex(T, W, W / 2, (g, w, h) => {
      const K = w / 1024, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, o.top); gr.addColorStop(0.3, o.mid); gr.addColorStop(0.5, o.low); gr.addColorStop(0.56, o.ground || o.low); gr.addColorStop(1, o.ground || o.low); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < (o.stars || 0) * 1.6; i++) { const c = self.pick(['255,255,255', '255,255,255', '200,220,255', '255,226,200']), s = Math.pow(self.r(0, 1), 5) * 1.7 * K + 0.6 * K, x = self.r(0, w), y = Math.pow(self.r(0, 1), 1.3) * h * 0.46; g.fillStyle = `rgba(${c},${self.r(0.25, 0.95).toFixed(2)})`; g.beginPath(); g.arc(x, y, s * 0.6, 0, 7); g.fill(); }
      if (o.stars > 300) for (let i = 0; i < 260; i++) { const x = self.r(0, w), y = h * (0.2 + 0.1 * Math.sin((x / w) * 6.283 + 1)) + self.r(-1, 1) * self.r(0, 1) * h * 0.09, r = self.r(8, 30) * K, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(170,190,255,0.05)'); q.addColorStop(1, 'rgba(170,190,255,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); } // the milky way
      let sx = 0, sy = 0; if (o.sun) { const [u, v, s0, c] = o.sun, s = s0 * K; sx = u * w; sy = (0.5 - v * 0.5) * h; [[11, '0.16)'], [6, '0.34)']].forEach(([k, a]) => { const q = g.createRadialGradient(sx, sy, 0, sx, sy, s * k); q.addColorStop(0, c.replace(/[\d.]+\)$/, a)); q.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(sx - s * k, sy - s * k, s * k * 2, s * k * 2); }); g.fillStyle = c; g.beginPath(); g.arc(sx, sy, s, 0, 7); g.fill(); }
      if (o.clouds) this.clouds(g, w, h, o, sx / w, o.sun ? 1 : 0);
      const hz = g.createLinearGradient(0, h * 0.4, 0, h * 0.53); hz.addColorStop(0, 'rgba(0,0,0,0)'); hz.addColorStop(1, o.low); g.globalAlpha = 0.55; g.fillStyle = hz; g.fillRect(0, h * 0.4, w, h * 0.13); g.globalAlpha = 1; // haze over the horizon
    });
    const m = new T.Mesh(new T.SphereGeometry(440, 40, 20), new T.MeshBasicMaterial({ map: tx, side: T.BackSide, fog: false, depthWrite: false })); m.renderOrder = -5; this.group.add(m); this.skyMesh = m;
    if (o.clouds) this.anim.push((t) => { m.rotation.y = t * 0.0011; }); // the clouds drift
  };
  /** Clouds from layered noise (wrapping round the sky), lit from the side of the sun, flatter toward the horizon. */
  BP.clouds = function (g, w, h, o, su) {
    const W = this.H.small ? 256 : 512, Hh = W / 4, cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const q = cv.getContext('2d'), im = q.createImageData(W, Hh), D = im.data, seed = this.r(0, 1000), N = 64;
    const tab = new Float32Array(N * N); { let z = Math.floor(seed * 1000) + 1; for (let i = 0; i < N * N; i++) { z = (z * 16807) % 2147483647; tab[i] = z / 2147483647; } }
    const noise = (x, y, px) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a0 = ((xi % px) + px) % px, a = a0 & (N - 1), b = ((a0 + 1) % px) & (N - 1), c = (yi & (N - 1)) * N, d = ((yi + 1) & (N - 1)) * N; return (tab[c + a] * (1 - u) + tab[c + b] * u) * (1 - v) + (tab[d + a] * (1 - u) + tab[d + b] * u) * v; };
    const f = (i, j) => { const p = 0.35 + 0.65 * (1 - j / Hh), y = (j / Hh) * 3.6 / p; let s = 0, a = 0.52, px = 16, x = (i / W) * 16, yy = y; for (let k = 0; k < 5; k++) { s += a * noise(x, yy + k * 17, px); x *= 2; yy *= 2; px *= 2; a *= 0.5; } return s; };
    const m = /rgba\((\d+),(\d+),(\d+)/.exec(o.cloudCol || 'rgba(255,255,255,A)'), C = [+m[1], +m[2], +m[3]], lo = 0.62 - Math.min(0.2, o.clouds * 0.0055), F = new Float32Array(W * Hh); for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) F[j * W + i] = f(i, j);
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const v = F[j * W + i], a = Math.max(0, Math.min(1, (v - lo) / 0.17)), sd = i / W < su ? 3 : -3, l = Math.max(-1, Math.min(1, (v - F[Math.max(0, j - 3) * W + (i + sd + W) % W]) * 9)), k = j * W * 4 + i * 4, b = 0.86 + 0.16 * l - 0.2 * Math.max(0, a - 0.55), edge = Math.min(1, j / (Hh * 0.18)) * Math.min(1, (Hh - j) / (Hh * 0.16)); D[k] = Math.min(255, C[0] * b); D[k + 1] = Math.min(255, C[1] * b); D[k + 2] = Math.min(255, C[2] * (b + 0.02)); D[k + 3] = a * a * (3 - 2 * a) * 235 * edge; }
    q.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, W, Hh, 0, h * 0.06, w, h * 0.42);
  };
  BP.ground = function (col, y, size) { const T = this.T, m = new T.Mesh(new T.PlaneGeometry(size || 760, size || 760), new T.MeshLambertMaterial({ color: new T.Color(col).convertSRGBToLinear(), polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 })); m.rotation.x = -Math.PI / 2; m.position.y = y == null ? -1 : y; this.group.add(m); };
  /** The event's LED boards right behind the glass. */
  BP.boards = function (off, y1, y2) { this.hasBoards = true; if (!this.mats.board) { this.mat('board', this.H.boards()); const m = this.mats.board; this.anim.push((t) => { m.map.offset.x = -((t * 0.012) % 1); }); } this.ring('board', off, y1, off + 0.4, y2, '#ffffff', { rep: 42 }); };
  /** The people in the seats. seat: the colour of the rows; day: 0 (night, dark clothes, phone lights) to 1 (daylight).
   *  A picture of 16 rows with 128 people each: 12 rows seen from the front, 4 from above (heads and shoulders, for the step
   *  between the rows). Everybody moves a little on his own, and jumps when b.hype goes up (a goal); at night phones flash. */
  BP.crowd = function (seat, day) {
    const self = this, H = this.H, T = this.T, th = H.theme, fans = [H.BLUE, H.ORANGE, H.BLUE, H.ORANGE, '#f1f3f6', '#f3c93a'].concat(th ? [th.a, th.c || th.a] : []), plain = ['#4a5a78', '#8b5a4a', '#d9d4c8', '#3f6f5a', '#6d6f7c', '#a9b7c8', '#22262f', '#7b2f3a'], skin = ['#e8c09c', '#c78f68', '#8d5f42', '#f2d3b6', '#5f3d2a'], hair = ['#2a1c14', '#15110f', '#6b4526', '#c79a55', '#8a8a8e', '#3a2a20'];
    this.crowdCol = '#ffffff'; const small = H.small, dim = 0.68 + 0.44 * day, mixc = (c, k) => { const n = parseInt(c.slice(1), 16), f = (v) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, '0'); return '#' + f(n >> 16 & 255) + f(n >> 8 & 255) + f(n & 255); };
    this.mat('crowd', H.canvasTex(T, small ? 1024 : 2048, small ? 512 : 1024, (g, w, h) => {
      const cw = w / 128, rh = h / 16; g.scale(cw / 16, rh / 64); // (a person: 16 x 64 units)
      const hx = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#888888'), S = hx(seat);
      for (let q = 0; q < 16; q++) { const y0 = (15 - q) * 64, top = q >= 12; g.fillStyle = mixc(S, top ? 0.74 : 0.9); g.fillRect(0, y0, 2048, 64); if (!top) { g.fillStyle = mixc(S, 0.6); g.fillRect(0, y0, 2048, 9); }
        for (let i = 0; i < 128; i++) { const x = i * 16, stair = i % 32 === 0 || i % 32 === 1; if (stair) { g.fillStyle = mixc('#a9adb4', dim * (top ? 0.75 : 0.5)); g.fillRect(x, y0, 16, 64); continue; }
          if (self.r(0, 1) < 0.07) { g.fillStyle = mixc(S, top ? 0.8 : 1); g.fillRect(x + 2, y0 + 26, 12, 34); continue; } // an empty seat
          const c = mixc(hx(self.r(0, 1) < 0.56 ? self.pick(fans) : self.pick(plain)), dim * self.r(0.82, 1.06)), sk = mixc(self.pick(skin), dim), hr = mixc(self.pick(hair), dim), k = self.r(0, 1);
          if (top) { g.fillStyle = c; g.beginPath(); g.ellipse(x + 8, y0 + 34, 7.6, 17, 0, 0, 7); g.fill(); g.fillStyle = hr; g.beginPath(); g.ellipse(x + 8, y0 + 32, 4, 11, 0, 0, 7); g.fill(); continue; }
          g.fillStyle = c; g.beginPath(); g.moveTo(x + 1, y0 + 64); g.lineTo(x + 1.4, y0 + 38); g.quadraticCurveTo(x + 2, y0 + 31, x + 8, y0 + 30); g.quadraticCurveTo(x + 14, y0 + 31, x + 14.6, y0 + 38); g.lineTo(x + 15, y0 + 64); g.fill(); // the shoulders
          g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + 11.5, y0 + 34, 3, 30); g.fillStyle = sk; g.fillRect(x + 6.4, y0 + 26, 3.2, 6); g.beginPath(); g.ellipse(x + 8, y0 + 20.5, 3.7, 8.6, 0, 0, 7); g.fill(); g.fillStyle = hr; g.beginPath(); g.ellipse(x + 8, y0 + 15.5, 3.9, 6, 0, Math.PI, 7 + 2.4); g.fill();
          if (k < 0.14) { g.strokeStyle = sk; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x + 2.4, y0 + 36); g.lineTo(x + 1.6, y0 + 13); g.moveTo(x + 13.6, y0 + 36); g.lineTo(x + 14.4, y0 + 13); g.stroke(); } // arms up
          else if (k < 0.3) { g.fillStyle = mixc(hx(self.pick(fans)), dim * 1.05); g.fillRect(x + 3, y0 + 31, 10, 6); g.fillRect(x + 9, y0 + 36, 3, 15); } // a scarf
          else if (k < 0.38) { g.fillStyle = mixc(hx(self.pick(fans)), dim); g.beginPath(); g.ellipse(x + 8, y0 + 14, 4.4, 5, 0, Math.PI, 7 + 2.4); g.fill(); g.fillRect(x + 3, y0 + 13, 6, 2.6); } // a cap
        } }
    }));
    const m = this.mats.crowd, U = this.uni; m.extensions = { derivatives: true }; m.onBeforeCompile = (sh) => { sh.uniforms.uT = U.t; sh.uniforms.uH = U.hype; sh.uniforms.uN = { value: 1 - day };
      sh.fragmentShader = 'uniform float uT; uniform float uH; uniform float uN;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        vec2 cq = vUv; float cc = floor(cq.x * 128.0), bb = floor(fract(cq.y) * 16.0), ph = fract(sin(cc * 12.9898 + bb * 78.233) * 43758.5453), fl = 0.0;
        if (bb < 11.5) { float f = fract(cq.y * 16.0), near = 1.0 - smoothstep(0.35, 1.1, fwidth(vUv.x * 128.0)), amp = (0.035 + uH * 0.3 * step(0.25, ph)) * near; f = clamp(f - amp * abs(sin(uT * (1.6 + ph * 2.4 + uH * 4.0) + ph * 6.283)), 0.01, 0.99); cq.y = (bb + f) / 16.0;
          float s1 = fract(sin((cc + floor(vUv.x) * 128.0) * 3.17 + floor(cq.y * 16.0 + floor(vUv.y)) * 9.71 + floor(uT * 5.0 + ph * 9.0) * 1.37) * 9371.3); fl = step(0.9993 - uH * 0.004, s1) * (0.35 + uN); if (fl > 0.0) { vec2 o = vec2(fract(vUv.x * 128.0) - 0.5, (f - 0.62) * 1.25); fl *= smoothstep(0.3, 0.04, length(o)) * 1.8; } }
        vec4 texelColor = mapTexelToLinear(texture2D(map, cq)); diffuseColor *= texelColor; diffuseColor.rgb += vec3(fl);`); };
  };
  /** A tier of seats full of people: real steps, a row of people on each. */
  BP.tier = function (o1, y1, o2, y2, sides, col) {
    const T = this.T, len = Math.hypot(o2 - o1, y2 - y1), n = Math.max(3, Math.min(this.H.small ? 9 : 17, Math.round(len / (this.H.small ? 1.9 : 1.12)))), base = new T.Color(col || this.crowdCol), k = this.nTier = (this.nTier || 0) + 5, hx = (f) => '#' + base.clone().multiplyScalar(f).getHexString();
    for (let i = 0; i < n; i++) {
      const a = o1 + ((o2 - o1) * i) / n, b = o1 + ((o2 - o1) * (i + 1)) / n, y = y1 + ((y2 - y1) * i) / n, h = (y2 - y1) / n, v = (i * 5 + k) % 12, t = 12 + ((i + k) % 4), lit = 0.86 + 0.14 * (i / n), rep = 61 * Math.max(1, Math.min(1.7, h / 0.68));
      this.ring('crowd', a, y, a, y + h, hx(lit), { rep, sides, v0: (v + 0.02) / 16, v1: (v + 0.98) / 16 }); this.ring('crowd', a, y + h, b, y + h, hx(lit * 0.86), { rep, sides, v0: (t + 0.02) / 16, v1: (t + 0.98) / 16 });
    }
    this.tiers.push({ o1, y1, o2, y2, sides });
  };
  /** The arena's own name on a panel. */
  BP.sign = function (kind, text, bg, fg, w, h, font) {
    this.mat(kind, this.H.canvasTex(this.T, 1024, Math.round((1024 * h) / w), (g, cw, ch) => { g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = ch * 0.62; do { g.font = `${font || '800 italic'} ${Math.round(s)}px "Barlow Condensed", "Inter Tight", Impact, sans-serif`; s *= 0.94; } while (g.measureText(text).width > cw * 0.9 && s > 8); g.fillText(text, cw / 2, ch / 2 + ch * 0.03); }));
  };
  BP.tree = function (side, M, x, z, s, leaf, trunk) { this.cyl(side, 'lit', 0.16 * s, 0.26 * s, 2.4 * s, 5, trunk || '#5a4030', M, x, 1.2 * s, z); [[0, 3.15, 0, 1.35], [0.95, 2.6, 0.3, 1], [-0.85, 2.7, -0.35, 1.05], [0.1, 2.45, 0.85, 0.85]].forEach(([a, b, c, r], i) => { const T = this.T, g = new T.IcosahedronGeometry(r * s, 1), P = g.attributes.position, base = Array.isArray(leaf) ? leaf[i % leaf.length] : leaf, q = new T.Color(), R = r * s;
    for (let k = 0; k < P.count; k++) { const f = 1 + 0.13 * Math.sin(P.getX(k) * 7.3 / R + P.getY(k) * 5.1 / R + i * 2 + x) + 0.07 * Math.sin(P.getZ(k) * 11 / R); P.setXYZ(k, P.getX(k) * f, P.getY(k) * f * 0.84, P.getZ(k) * f); } g.computeVertexNormals();
    this.add(side, 'lit', g, (v) => { q.set(base).multiplyScalar(0.7 + 0.36 * Math.max(0, Math.min(1, (v.y / R + 0.9) / 1.7))); return '#' + q.getHexString(); }, M, x + a * s, b * s, z + c * s); }); };
  BP.palm = function (side, M, x, z, s) { this.cyl(side, 'lit', 0.14 * s, 0.24 * s, 5 * s, 5, '#7a5c3c', M, x, 2.5 * s, z); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; this.box(side, 'lit', 2.5 * s, 0.07 * s, 0.55 * s, i % 2 ? '#3d7a3a' : '#4f8f45', M, x + Math.cos(a) * 1.05 * s, 4.85 * s, z + Math.sin(a) * 1.05 * s, 0, -a, -0.42); } };
  /** A curved, upswept roof (w x d at the eaves, h high). */
  BP.roof = function (side, w, d, h, curl, col, M, x, y, z, top) {
    const T = this.T, R = 6, S = 6, pos = [], pt = (k, u, t) => { const q = 1 - t * (1 - (top || 0.12)), lift = curl * Math.pow(Math.abs(u), 4) * Math.pow(1 - t, 2), hy = h * Math.pow(t, 1.45) + lift, a = (w / 2) * q, b = (d / 2) * q; return k === 0 ? [u * a, hy, b] : k === 1 ? [a, hy, -u * b] : k === 2 ? [-u * a, hy, -b] : [-a, hy, u * b]; };
    for (let k = 0; k < 4; k++) for (let r = 0; r < R; r++) for (let s = 0; s < S; s++) { const u0 = -1 + (2 * s) / S, u1 = -1 + (2 * (s + 1)) / S, t0 = r / R, t1 = (r + 1) / R; pos.push(...pt(k, u0, t0), ...pt(k, u1, t0), ...pt(k, u1, t1), ...pt(k, u0, t0), ...pt(k, u1, t1), ...pt(k, u0, t1)); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); this.add(side, 'lit', g, col, M, x, y, z);
  };
  BP.arch = function (side, kind, r, tube, col, M, x, y, z, sy) { const g = new this.T.TorusGeometry(r, tube, 5, 14, Math.PI); if (sy) g.scale(1, sy, 1); this.add(side, kind, g, col, M, x, y, z); };
  /** Mountains or hills far off, all round: two ridges with slopes and valleys, hazier toward the back (snow: white tops from there). */
  BP.peaks = function (n, r0, r1, h0, h1, col, y) {
    const T = this.T, C = typeof col === 'function' ? [col({ y: 0 }), col({ y: 99 })] : [].concat(col), y0 = y || -2, S = this.H.small ? 96 : 176, V = 6, C0 = new T.Color(), HZ0 = new T.Color(this.look ? this.look.fog[0] : 0x889099), tmp = new T.Color(), ph = this.r(0, 99);
    const wave = (a, k) => { let s = 0; for (let q = 1; q < 6; q++) s += Math.pow(1 - Math.abs(Math.sin(a * n * 0.16 * q * k + ph * q * 1.7 + k * 5)), 1.6) / q; return s / 2.28; };
    [[r1, 1, 0.42], [(r0 + r1) / 2.05, 0.62, 0.12]].forEach(([R0, k, haze], layer) => { const pos = [], cl = [], P = [];
      for (let i = 0; i <= S; i++) { const a = ((i % S) / S) * Math.PI * 2, top = (h0 + (h1 - h0) * Math.min(1, wave(Math.round(i % S) / S * 6.283, layer + 1.3))) * k, row = []; for (let j = 0; j <= V; j++) { const t = j / V, jag = j && j < V ? Math.sin(a * 41 + j * 2.4 + ph) * 0.05 + Math.sin(a * 97 + j * 5.1) * 0.035 : 0, R = R0 - (1 - t) * h1 * 0.95 * k + Math.sin(a * 23 + j * 1.9) * 5 * (1 - t); row.push([Math.cos(a) * R, y0 + top * Math.max(0, Math.pow(t, 1.18) + jag * t), Math.sin(a) * R, t, a, j]); } P.push(row); }
      const face = (A, B, D) => { const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } const li = 0.72 + 0.42 * Math.max(-0.7, (nx * 0.5 + ny * 0.62 + nz * 0.42) / l), t = (A[3] + B[3] + D[3]) / 3; C0.set(C[C.length > 1 && t > 0.52 ? (typeof col === 'function' ? 1 : (A[5] + Math.floor(A[4] * 9)) % C.length) : 0]).convertSRGBToLinear().multiplyScalar(li); tmp.copy(HZ0).convertSRGBToLinear(); C0.lerp(tmp, haze + (1 - t) * 0.22); [A, B, D].forEach((q) => { pos.push(q[0], q[1], q[2]); cl.push(C0.r, C0.g, C0.b); }); };
      for (let i = 0; i < S; i++) for (let j = 0; j < V; j++) { const a = P[i][j], b = P[i + 1][j], c = P[i + 1][j + 1], d = P[i][j + 1]; if ((i + j) % 2) { face(a, b, c); face(a, c, d); } else { face(a, b, d); face(b, c, d); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false })); m.renderOrder = -4 + layer; this.group.add(m); });
  };
  BP.beam = function (x, y, z, len, r, col, tx, tz, sp) { // a searchlight in the sky, slowly sweeping: bright in the middle, soft at its edges
    const T = this.T, g = new T.CylinderGeometry(r, r * 0.12, len, 18, 1, true); g.translate(0, len / 2, 0);
    const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.FrontSide, uniforms: { uC: { value: new T.Color(col) } }, vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vU; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; vU = position.y / ' + len.toFixed(1) + '; gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying float vU; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uC, 0.42 * pow(f, 2.2) * pow(max(0.0, 1.0 - vU), 1.4)); }' })); m.position.set(x, y, z); m.rotation.set(tx, 0, tz); this.group.add(m);
    this.anim.push((t) => { m.rotation.x = tx + Math.sin(t * sp) * 0.16; m.rotation.z = tz + Math.cos(t * sp * 0.8) * 0.2; });
  };
  /** Windows, some of them lit. */
  BP.windows = function (kind, wall, lights, share, o) {
    const self = this, O = o || {}; this.mat(kind, this.H.canvasTex(this.T, this.H.small ? 256 : 512, this.H.small ? 256 : 512, (g, w, h) => { g.fillStyle = wall; g.fillRect(0, 0, w, h); const nx = O.nx || 8, ny = O.ny || 12, cw = w / nx, ch = h / ny; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const on = self.r(0, 1) < share; g.fillStyle = on ? self.pick(lights) : O.off || 'rgba(255,255,255,0.05)'; g.globalAlpha = on ? self.r(0.45, 1) : 1; const X = i * cw + cw * 0.18, Y = j * ch + ch * 0.22, a = cw * (O.wide || 0.64), b = ch * 0.54; g.fillRect(X, Y, a, b); g.globalAlpha = on ? 0.3 : 0.5; const q = g.createLinearGradient(0, Y, 0, Y + b); q.addColorStop(0, on ? 'rgba(255,255,255,0.7)' : 'rgba(170,200,240,0.28)'); q.addColorStop(1, 'rgba(0,0,0,0.45)'); g.fillStyle = q; g.fillRect(X, Y, a, b); g.globalAlpha = 0.35; g.fillStyle = '#000'; g.fillRect(X + a / 2 - 0.6, Y, 1.2, b); g.globalAlpha = 0.22; g.fillStyle = '#fff'; g.fillRect(i * cw, j * ch + ch * 0.9, cw, 1.4); g.fillStyle = '#000'; g.fillRect(i * cw, j * ch + ch * 0.96, cw, 1.4); } g.globalAlpha = 1; }));
  };

  /** A person standing: about 1.1 high. */
  BP.person = function (side, M, x, y, z, top, legs, skin, turn) { this.box(side, 'lit', 0.3, 0.5, 0.2, legs, M, x, y + 0.25, z, 0, turn || 0, 0); this.box(side, 'lit', 0.42, 0.46, 0.25, top, M, x, y + 0.72, z, 0, turn || 0, 0); this.box(side, 'lit', 0.21, 0.24, 0.21, skin, M, x, y + 1.08, z, 0, turn || 0, 0); };
  /** What every ground has: railings, stewards and photographers behind the glass, dark ways into the stands, team banners, big
   *  flags waving in the crowd, and something in the air (mood). */
  BP.life = function (id) {
    const T = this.T, H = this.H, small = H.small, look = this.look, team = (s, m) => { const x = m.elements[12]; return x < 0 ? H.BLUE : H.ORANGE; }, SK = ['#e8c09c', '#c78f68', '#8d5f42', '#5f3d2a'];
    if (this.hasBoards) {
      this.around(1.7, small ? 9 : 5.4, (s, M, i) => { const k = this.r(0, 1); if (k < 0.42) this.person(s, M, 0, 0, 0, '#f2a01f', '#20242e', this.pick(SK), Math.PI); /* a steward watching the stands */ else if (k < 0.74) { this.person(s, M, 0, -0.28, 0.1, '#2b3140', '#1a1d25', this.pick(SK)); this.box(s, 'lit', 0.22, 0.18, 0.42, '#12141a', M, 0.05, 0.78, 0.42); this.cyl(s, 'lit', 0.09, 0.09, 0.4, 7, '#d8dde6', M, 0.05, 0.78, 0.75, Math.PI / 2); } else if (k < 0.86) { this.box(s, 'lit', 0.5, 0.42, 0.75, '#1b1e27', M, 0, 1.25, 0); this.cyl(s, 'lit', 0.15, 0.18, 0.45, 8, '#3a4152', M, 0, 1.25, 0.55, Math.PI / 2); [[-0.3, 0.2], [0.3, 0.2], [0, -0.35]].forEach(([a, c]) => this.cyl(s, 'lit', 0.03, 0.03, 1.15, 4, '#555d70', M, a * 0.7, 0.55, c * 0.7)); this.person(s, M, 0.1, 0, -0.7, '#384058', '#1a1d25', this.pick(SK)); } });
      this.ring('lit', 0.55, 0.02, 3.35, 0.02, '#4b505c', { rep: 6 });
    }
    this.tiers.forEach((t, q) => { const up = (t.y2 - t.y1) / (t.o2 - t.o1), rail = q === 0 ? '#c9d1de' : '#dfe5ee';
      this.ring('lit', t.o1 - 0.05, t.y1 + 0.92, t.o1 - 0.05, t.y1 + 1.0, rail, { sides: t.sides }); this.ring('lit', t.o1 - 0.05, t.y1 + 0.5, t.o1 - 0.05, t.y1 + 0.55, rail, { sides: t.sides });
      this.around(t.o1 - 0.05, small ? 5.2 : 2.6, (s, M) => { if (t.sides && !t.sides.includes(s)) return; this.box(s, 'lit', 0.06, 1, 0.06, rail, M, 0, 0.5, 0); }, t.y1);
      if (t.o2 - t.o1 > 4.5) this.around(t.o1 + (t.o2 - t.o1) * 0.4, 22, (s, M, i) => { if (t.sides && !t.sides.includes(s)) return; const y = t.y1 + (t.o2 - t.o1) * 0.4 * up; this.box(s, 'lit', 3, 0.26, 1.9, '#8f97a6', M, 0, y + 2.05, 0.55); this.box(s, 'lit', 0.26, 2.1, 1.9, '#7b8392', M, -1.4, y + 0.95, 0.55); this.box(s, 'lit', 0.26, 2.1, 1.9, '#7b8392', M, 1.4, y + 0.95, 0.55); this.box(s, 'glow', 2.6, 1.95, 0.1, '#0b0e15', M, 0, y + 0.95, 0.9); this.box(s, 'glow', 2.2, 0.12, 0.12, look.bloom > 0.4 ? '#ffe9b8' : '#cfd8e6', M, 0, y + 1.8, 1.0); });
      if (q < 2) this.around(t.o1 - 0.09, small ? 24 : 15, (s, M, i) => { if (t.sides && !t.sides.includes(s)) return; const c = team(s, M); this.box(s, 'lit', 4.6, 0.84, 0.05, i % 3 === 2 ? '#f1f4f8' : c, M, 0, 0.44, 0.08); this.box(s, 'lit', 4.6, 0.13, 0.06, i % 3 === 2 ? c : '#f1f4f8', M, 0, 0.44, 0.09); }, t.y1); });
    if (this.tiers.length) this.flags(small ? 8 : 18);
    const M = { mannfield: ['dust', '#ffffff'], temple: ['petal', '#ffc2d4'], futura: ['petal', '#ffd9ea'], utopia: ['dust', '#ffe9d8'], sovereign: ['dust', '#ffd98a'], neotokyo: ['ember', '#ff7fd8'], champions: ['dust', '#bcd0ff'], dfh: ['rain', '#c9dce8'], urban: ['dust', '#ffcf9a'], beckwith: ['petal', '#e8913a'], aquadome: ['bubble', '#c9fbff'], salty: ['dust', '#fff6dc'], starbase: ['ember', '#8fd8ff'], deadeye: ['dust', '#f0c08a'], farmstead: ['dust', '#fff2b0'], estadio: ['petal', '#ff9ad0'] }[id];
    if (M) this.mood(M[0], M[1], small ? 90 : 240);
  };
  /** Big flags in the crowd, in the team's colours, waving (one mesh, moved on the graphics card). */
  BP.flags = function (n) {
    const T = this.T, H = this.H, pos = [], col = [], wv = [], C = new T.Color(), t = this.tiers[0], o = outline(t.o1 + (t.o2 - t.o1) * 0.55), tot = o[o.length - 1][4], y = t.y1 + (t.y2 - t.y1) * 0.55, quad = (P, c) => { C.set(c).convertSRGBToLinear(); [0, 1, 2, 0, 2, 3].forEach((k) => { pos.push(P[k][0], P[k][1], P[k][2]); wv.push(P[k][3], P[k][4]); col.push(C.r, C.g, C.b); }); };
    for (let i = 0; i < n; i++) { const at = ((i + this.r(0.15, 0.85)) / n) * tot; let k = 0; while (k < o.length - 2 && o[k + 1][4] < at) k++; const a = o[k], b = o[k + 1], f = (at - a[4]) / Math.max(1e-6, b[4] - a[4]), x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, tx = -a[3], tz = a[2], w = 3, h = 1.9, ph = this.r(0, 6.28), base = y + 1.1, c = x < 0 ? H.BLUE : H.ORANGE, kind = i % 3;
      quad([[x, y, z, 0, ph], [x + tx * 0.09, y, z + tz * 0.09, 0, ph], [x + tx * 0.09, base + h, z + tz * 0.09, 0, ph], [x, base + h, z, 0, ph]], '#d8dde6');
      const N = 7; for (let j = 0; j < N; j++) for (let q = 0; q < 3; q++) { const u0 = j / N, u1 = (j + 1) / N, v0 = q / 3, v1 = (q + 1) / 3, P = (u, v) => [x + tx * w * u, base + h * v, z + tz * w * u, u, ph]; quad([P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], kind === 0 ? (q === 1 ? '#f4f6fa' : c) : kind === 1 ? ((j + q) % 2 ? c : '#f4f6fa') : c); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('wv', new T.Float32BufferAttribute(wv, 2));
    const m = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), U = this.uni; m.onBeforeCompile = (s) => { s.uniforms.uT = U.t; s.uniforms.uH = U.hype; s.vertexShader = 'attribute vec2 wv; uniform float uT; uniform float uH; varying float vS;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat w1 = sin(uT * (3.2 + uH * 3.0) + wv.y - wv.x * 5.0) * wv.x; transformed.y += w1 * 0.28 + sin(uT * 1.3 + wv.y) * wv.x * 0.35; transformed.x += w1 * 0.42; transformed.z += w1 * 0.42; vS = 0.82 + 0.26 * cos(uT * (3.2 + uH * 3.0) + wv.y - wv.x * 5.0) * step(0.01, wv.x);'); s.fragmentShader = 'varying float vS;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vS;'); };
    const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; this.group.add(mesh);
  };
  /** Something drifting in the air: 'petal', 'dust', 'bubble', 'ember' or 'rain' - one cloud of points, moved on the graphics card. */
  BP.mood = function (kind, colour, n) {
    const T = this.T, pos = [], C = new T.Color(colour), rain = kind === 'rain'; if (rain) n *= 2.4; for (let i = 0; i < n; i++) pos.push(this.r(-66, 66), this.r(0, 30), this.r(-47, 47));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); const up = kind === 'bubble' ? 1.5 : kind === 'ember' ? 0.7 : kind === 'dust' ? 0.12 : rain ? -26 : -0.95, U = this.uni;
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: kind === 'petal' ? T.NormalBlending : T.AdditiveBlending, uniforms: { uT: U.t, uC: { value: C }, uP: { value: Math.min(2, global.devicePixelRatio || 1) } },
      vertexShader: `uniform float uT; uniform float uP; varying float vA; varying float vR; void main(){ float h = fract(sin(dot(position.xz, vec2(12.98, 78.23))) * 43758.5); vec3 p = position; p.y = mod(p.y + uT * (${up.toFixed(2)}) * (0.6 + h * 0.8), 30.0); p.x += sin(uT * (0.3 + h * 0.5) + h * 40.0) * ${rain ? '0.0' : '2.2'}; p.z += cos(uT * (0.25 + h * 0.4) + h * 70.0) * ${rain ? '0.0' : '1.8'}; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float d = -mv.z; gl_PointSize = clamp(${kind === 'petal' ? '150.0' : kind === 'bubble' ? '130.0' : rain ? '210.0' : '64.0'} * (0.5 + h) * uP / d, 1.0, ${rain ? '26.0' : '15.0'} * uP); vR = uT * (1.0 + h * 2.0) + h * 30.0; vA = smoothstep(0.0, 3.0, p.y) * smoothstep(30.0, 25.0, p.y) * smoothstep(2.0, 6.0, d) * ${kind === 'petal' ? '0.85' : kind === 'dust' ? '(0.22 + 0.2 * sin(uT * 1.4 + h * 50.0))' : kind === 'ember' ? '(0.55 + 0.35 * sin(uT * 3.0 + h * 50.0))' : rain ? '0.2' : '0.42'}; }`,
      fragmentShader: `uniform vec3 uC; varying float vA; varying float vR; void main(){ vec2 q = gl_PointCoord - 0.5; ${kind === 'petal' ? 'float c = cos(vR), s = sin(vR); q = mat2(c, -s, s, c) * q; q.y *= 1.0 + 1.6 * abs(sin(vR * 0.7)); float a = smoothstep(0.42, 0.34, length(q * vec2(1.0, 1.7)));' : kind === 'bubble' ? 'float l = length(q); float a = smoothstep(0.5, 0.44, l) * (0.22 + smoothstep(0.3, 0.46, l)) + smoothstep(0.12, 0.0, length(q - vec2(0.15, -0.17)));' : rain ? 'float a = smoothstep(0.045, 0.0, abs(q.x)) * smoothstep(0.5, 0.2, abs(q.y));' : 'float a = smoothstep(0.5, 0.0, length(q));'} if (a * vA < 0.01) discard; gl_FragColor = vec4(uC, a * vA); }` });
    const pts = new T.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 3; this.group.add(pts);
  };

  /* ---- things that move: each is one small group, moved as a whole ---- */
  /** draw(side): build it round the origin with box, cyl ... on that side; step(group, seconds, hype 0-1): put it in its place. */
  BP.mover = function (draw, step) { const k = 'mv' + this.movers.length, G = this.sides[k] = new this.T.Group(); this.group.add(G); this.movers.push(G); draw(k); this.anim.push((t, h) => step(G, t, h || 0)); return G; };
  /** Something travelling on the outline of the pitch, off metres out: it faces along +x. gap: metres behind the first one. */
  BP.onTrack = function (off, y, speed, gap, draw) { const o = outline(off), L = o[o.length - 1][4]; return this.mover(draw, (G, t) => { const d = (((t * speed - gap) % L) + L) % L; let lo = 0, hi = o.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (o[m][4] <= d) lo = m; else hi = m; } const a = o[lo], b = o[hi], f = (d - a[4]) / Math.max(1e-6, b[4] - a[4]), nx = a[2] + (b[2] - a[2]) * f, nz = a[3] + (b[3] - a[3]) * f; G.position.set(a[0] + (b[0] - a[0]) * f, y, a[1] + (b[1] - a[1]) * f); G.rotation.y = Math.atan2(-nx, -nz) + (speed < 0 ? 0 : Math.PI); }); };
  /** Something circling: radius rx, rz, height y, one round in `round` seconds (minus: the other way), start a0. Faces along +x. */
  BP.circling = function (rx, rz, y, round, a0, draw, o) { const O = o || {}, w = 6.2832 / round; return this.mover(draw, (G, t) => { const a = a0 + t * w, k = w > 0 ? 1 : -1; G.position.set((O.x || 0) + Math.cos(a) * rx, y + Math.sin(t * (O.bob || 0.5) + a0) * (O.lift || 1), (O.z || 0) + Math.sin(a) * rz); G.rotation.set(0, Math.atan2(-Math.cos(a) * rz * k, -Math.sin(a) * rx * k), 0); if (O.bank) G.rotation.x = O.bank * k; if (O.each) O.each(G, t); }); };
  /** Hot-air balloons, slowly rising and sinking. */
  BP.balloon = function (x, y, z, R, cols, ph) { this.mover((s) => { const T = this.T, g = new T.SphereGeometry(R, 16, 12), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const v = P.getY(i) / R; if (v < 0) { const k = 1 + v * 0.55 * (v < -0.6 ? 1.12 : 0.85); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); P.setY(i, P.getY(i) * 1.28); } } const ng = g.toNonIndexed(); ng.computeVertexNormals(); let n = 0, c = ''; const Q = ng.attributes.position;
      this.add(s, 'lit', ng, () => { if (n % 3 === 0) { const mx = (Q.getX(n) + Q.getX(n + 1) + Q.getX(n + 2)) / 3, mz = (Q.getZ(n) + Q.getZ(n + 1) + Q.getZ(n + 2)) / 3, my = (Q.getY(n) + Q.getY(n + 1) + Q.getY(n + 2)) / 3; c = Math.abs(my) < R * 0.14 ? '#ffffff' : cols[Math.floor(((Math.atan2(mz, mx) + 3.1416) / 6.2832) * 16) % cols.length]; } n++; return c; }, null);
      this.box(s, 'lit', R * 0.34, R * 0.26, R * 0.34, '#7a5232', null, 0, -R * 1.72, 0); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => this.box(s, 'lit', 0.08, R * 0.5, 0.08, '#e8dcc4', null, a * R * 0.15, -R * 1.42, b * R * 0.15)); }, (G, t) => { G.position.set(x + Math.sin(t * 0.05 + ph) * 7, y + Math.sin(t * 0.13 + ph) * 3, z); G.rotation.y = t * 0.04 + ph; }); };
  /** A big wheel, turning. face: the way it stands (radians). */
  BP.bigWheel = function (x, y, z, R, face, cols, ground) { const T = this.T, foot = new T.Matrix4().makeRotationY(face).setPosition(x, 0, z); [-1, 1].forEach((e) => this.cyl('all', 'lit', 0.35, 0.6, y - ground + 1, 5, '#dfe5ec', foot, e * R * 0.24, (y + ground) / 2, -1.6, 0, 0, e * 0.24 * R / (y - ground) * 2));
    this.mover((s) => { [R, R * 0.86].forEach((q) => this.add(s, 'lit', new T.TorusGeometry(q, 0.28, 5, 36), '#eef2f7')); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; if (i % 2) this.box(s, 'lit', R, 0.16, 0.16, '#cfd6e0', null, Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0, 0, 0, a); this.ball(s, 'lit', R * 0.085, cols[i % cols.length], null, Math.cos(a) * R * 1.06, Math.sin(a) * R * 1.06, 0.8); this.box(s, 'glow', 0.6, 0.6, 0.3, '#fff0c0', null, Math.cos(a + 0.2) * R, Math.sin(a + 0.2) * R, 0.4); } this.cyl(s, 'lit', R * 0.1, R * 0.1, 1.6, 10, cols[0], null, 0, 0, 0, Math.PI / 2); }, (G, t) => { G.position.set(x, y, z); G.rotation.set(0, face, t * 0.09, 'YXZ'); }); };
  /** Birds: a loose flock flapping round the sky (one mesh). o: { x, z, r, y, size, round, wild } */
  BP.flock = function (n, col, o) {
    const T = this.T, pos = [], a = []; for (let i = 0; i < n; i++) { const p = [this.r(0, o.wild ? 6.28 : 1.1), o.r * this.r(0.75, 1.2), o.y + this.r(-4, 4), this.r(0, 6.28)], S = o.size * this.r(0.8, 1.15); [-1, 1].forEach((e) => [[0.5, 0, 0], [-0.35, 0, 0], [-0.1, 0, e * 1.25], [0.5, 0, 0], [-0.1, 0, e * 1.25], [0.12, 0, e * 1.2]].forEach((v) => { pos.push(v[0] * S, v[1], v[2] * S); a.push(...p); })); [[0.75, 0, 0], [-0.7, 0, 0.16], [-0.7, 0, -0.16]].forEach((v) => { pos.push(v[0] * S, 0.02, v[2] * S); a.push(...p); }); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aP', new T.Float32BufferAttribute(a, 4));
    const m = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uT: this.uni.t, uC: { value: new T.Color(col).convertSRGBToLinear() } }, vertexShader: `attribute vec4 aP; uniform float uT; varying float vL; void main(){ float a = aP.x + uT * ${(6.2832 / (o.round || 40)).toFixed(4)}, r = aP.y; float glide = smoothstep(-0.2, 0.5, sin(uT * 0.7 + aP.w)); float w = sin(uT * (6.0 + sin(aP.w) * 1.5) + aP.w) * mix(0.15, 1.0, glide); vec3 p = position; p.y += abs(p.z) * w * 0.7; float c = cos(a), s = sin(a); vec3 q = vec3(-s * p.x - c * p.z, p.y, c * p.x - s * p.z); q += vec3(c * r + ${(o.x || 0).toFixed(1)}, aP.z + sin(uT * 0.4 + aP.w) * 1.8, s * r + ${(o.z || 0).toFixed(1)}); vL = 0.82 + 0.25 * w * sign(position.z); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }`, fragmentShader: 'uniform vec3 uC; varying float vL; void main(){ gl_FragColor = vec4(uC * vL, 1.0); }' })); m.frustumCulled = false; this.group.add(m);
  };
  /** Fireworks over the ground after a goal; idle: how many of them also go up without one (0-1). One cloud of points. */
  BP.fireworks = function (cols, idle) {
    const T = this.T, small = this.H.small, S = small ? 7 : 12, N = small ? 46 : 80, pos = [], a = [], c = [], C = new T.Color(); for (let k = 0; k < S; k++) for (let i = 0; i < N; i++) { const u = this.r(-1, 1), f = this.r(0, 6.2832), q = Math.sqrt(1 - u * u), R = this.r(0.82, 1); pos.push(q * Math.cos(f) * R, u * R, q * Math.sin(f) * R); a.push(k, i / N); C.set(cols[(k + (i % 5 === 0 ? 1 : 0)) % cols.length]).convertSRGBToLinear(); c.push(C.r, C.g, C.b); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new T.Float32BufferAttribute(a, 2)); g.setAttribute('aC', new T.Float32BufferAttribute(c, 3));
    const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: this.uni.t, uH: this.uni.hype, uP: { value: Math.min(2, global.devicePixelRatio || 1) } }, vertexShader: `attribute vec2 aK; attribute vec3 aC; uniform float uT; uniform float uH; uniform float uP; varying vec4 vC; float h(float n){ return fract(sin(n * 91.7) * 4375.85); } void main(){ float per = 2.6 + aK.x * 0.23, q = uT / per + aK.x * 0.37, n = floor(q), t = fract(q) * per, id = n * 7.0 + aK.x; float on = max(step(h(id + 3.0), ${(idle || 0).toFixed(2)}), smoothstep(0.05, 0.3, uH)); float a = h(id) * 6.2832, e = 1.0 - exp(-2.6 * t); vec3 p = vec3(cos(a) * (95.0 + 30.0 * h(id + 1.0)), 58.0 + 34.0 * h(id + 2.0), sin(a) * (80.0 + 30.0 * h(id + 1.0))) + position * e * (13.0 + 9.0 * h(id + 4.0)); p.y -= t * t * 2.2; vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(620.0 / -mv.z, 3.0, 11.0) * uP; vC = vec4(aC, on * smoothstep(2.1, 0.5, t) * (0.75 + 0.25 * sin(uT * 30.0 + aK.y * 90.0))); if (vC.a < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`, fragmentShader: 'varying vec4 vC; void main(){ float l = length(gl_PointCoord - 0.5); gl_FragColor = vec4(mix(vC.rgb * 1.9 + 0.12, vec3(1.0), smoothstep(0.22, 0.0, l) * 0.7), vC.a * smoothstep(0.5, 0.08, l)); }' })); m.frustumCulled = false; m.renderOrder = 2; this.group.add(m);
  };
  /** An airship with the event's name on its side. */
  BP.airship = function (rx, rz, y, round, a0, col, fin, words) { if (words && !this.mats.ship) this.sign('ship', words, col, '#ffffff', 16, 3.4); this.circling(rx, rz, y, round, a0, (s) => { const T = this.T, g = new T.SphereGeometry(4.6, 18, 12); g.scale(2.7, 1, 1); this.add(s, 'lit', g, col); [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach(([, a, b]) => this.box(s, 'lit', 4, a ? 3.6 : 0.25, a ? 0.25 : 3.6, fin, null, -10.6, a * 3.2, b * 3.2)); this.box(s, 'lit', 6, 1.6, 1.8, '#39404e', null, 0.6, -5, 0); this.box(s, 'glow', 5, 0.6, 1.9, '#ffe9b0', null, 0.8, -4.9, 0); if (words) [-1, 1].forEach((e) => this.add(s, 'ship', new T.PlaneGeometry(15, 3.2), '#ffffff', null, 0, 0.2, e * 4.75, 0, e < 0 ? Math.PI : 0)); }, { lift: 1.5, bob: 0.3 }); };
  /** Shapes from straight strokes in the air: bunting or bulbs hanging between two points. f(x, y, z, i) for every bulb. */
  BP.string = function (A, B, n, sag, f) { for (let i = 0; i <= n; i++) { const t = i / n; f(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - sag * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t, i); } };

  /* ================= the seven arenas ================= */
  const BUILD = {}, EXTRA = {}; // (EXTRA: what only this arena has - see the end of this file)

  /* Mannfield: a big open-air football ground on a clear afternoon - two tiers, a white roof on masts, flags. */
  BUILD.mannfield = (b) => {
    b.look = { fog: [0xa9c9e6, 170, 620], hemi: [0xdcecff, 0x54674a, 0.95], key: [0xfff3da, 1.3], bloom: 0.28 };
    b.turf = { base: '#226a2c', ramp: 0x245c2c, cut: 'bands' };
    b.sky({ top: '#2f74bd', mid: '#5fa3dc', low: '#b4d3ea', ground: '#7f9a86', sun: [0.62, 0.55, 15, 'rgba(255,248,222,1)'], clouds: 26 });
    b.ground('#5d7f52'); b.crowd('#3b6ea8', 1); b.boards(3.4, 0.2, 2.8);
    b.ring('lit', 0.6, 0, 3.4, 0, '#8d949c'); b.ring('lit', 3.8, 2.8, 5, 2.8, '#c9ced6');
    b.tier(5, 3, 17, 10.4); b.ring('lit', 17, 10.4, 17, 15.6, '#e4e8ed'); b.ring('glow', 16.8, 13.2, 16.8, 14.8, '#7fa9cf'); b.ring('lit', 16.7, 10.4, 16.7, 11.1, '#c8313a');
    b.around(16.6, 9.4, (s, M, i) => { b.box(s, 'lit', 0.45, 5.2, 0.5, '#ffffff', M, 0, 13, 0.1); if (i % 2) b.box(s, 'lit', 3, 2.1, 0.12, ['#c8313a', '#f1f3f5', '#2458a8', '#f0c23a'][(i >> 1) % 4], M, 4.7, 11.9, 0.35); });
    b.tier(17, 15.6, 42, 35); b.ring('lit', 42, 35, 42, 43, '#cfd5dd'); b.ring('lit', 42, 0, 42, 35, '#aab2bd');
    b.ring('lit', 15, 41.2, 46, 44.5, '#dde3ea'); b.ring('lit', 15, 40, 15, 41.4, '#ffffff'); b.ring('glow', 15.2, 39.7, 15.8, 39.7, '#fdf6dd');
    b.around(46, 17, (s, M, i) => { b.cyl(s, 'lit', 0.45, 0.75, 60, 6, '#e8ecf1', M, 0, 30, 0); [[-1, 1], [1, 1]].forEach(([q]) => b.box(s, 'lit', 0.16, 0.16, 34, '#e8ecf1', M, q * 3, 50.5, 15, 0.5, -q * 0.18, 0)); b.box(s, 'lit', 0.1, 3, 5, ['#c8313a', '#f1f3f5', '#2458a8'][i % 3], M, 0, 60.5, 2.7); });
    b.sign('name', 'MANNFIELD', '#123a66', '#ffffff', 34, 3.6); ['far', 'near'].forEach((s) => b.add(s, 'name', new b.T.PlaneGeometry(34, 3.6), '#ffffff', b.at(s, 0, 16.2, 12.9)));
    b.peaks(26, 230, 330, 16, 44, ['#6f9a7c', '#7ba588', '#86ac97']);
  };

  /* Forbidden Temple: red halls with gold, upswept roofs round a stone court, lanterns, mountains in the evening haze. */
  BUILD.temple = (b) => {
    b.look = { fog: [0xe0936a, 120, 460], hemi: [0xffd9b0, 0x5b3a34, 0.9], key: [0xffd2a0, 1.15], bloom: 0.42 };
    b.turf = { base: '#3f641f', ramp: 0x3f5c22, cut: 'rings' };
    b.sky({ top: '#3b2a5c', mid: '#b2566a', low: '#f3a765', ground: '#8a4f4a', sun: [0.75, 0.13, 26, 'rgba(255,226,160,1)'], clouds: 20, cloudCol: 'rgba(255,190,150,A)' });
    b.ground('#6b5648'); b.crowd('#5b2a26', 0.55); b.boards(3.4, 0.2, 2.5);
    b.ring('lit', 0.6, 0, 3.4, 0, '#8b7f74'); b.tier(4.6, 2.6, 11, 5.6); b.ring('lit', 3.8, 2.5, 4.6, 2.6, '#b8a894');
    b.ring('lit', 11, 5.6, 36, 5.6, '#a79885'); b.ring('lit', 36, 0, 36, 13, '#8e2a24'); b.ring('lit', 35.2, 13, 38, 14.4, '#c98a2b'); // the terrace and the palace wall
    b.around(11.8, 4.6, (s, M) => { b.box(s, 'lit', 0.45, 1.6, 0.45, '#e6d9c5', M, 0, 6.4, 0); b.box(s, 'lit', 4.6, 0.26, 0.28, '#e6d9c5', M, 2.3, 6.9, 0); });
    const red = '#a72c22', gold = '#d79a2e', roof = '#c47a22', dark = '#5e1f1c';
    const hall = (s, u, dist, w, d, tiers, k) => { const M = b.at(s, u, dist, 5.6); let y = 0, W = w, D = d; b.box(s, 'lit', W * 1.16, 1.6 * k, D * 1.2, '#b9ab97', M, 0, 0.8 * k, 0); y = 1.6 * k;
      for (let t = 0; t < tiers; t++) { const h = (t ? 3.4 : 6) * k; b.box(s, 'lit', W * 0.86, h, D * 0.8, t % 2 ? '#8f2620' : red, M, 0, y + h / 2, 0); const n = Math.max(3, Math.round(W / (3.4 * k)));
        for (let i = 0; i <= n; i++) b.cyl(s, 'lit', 0.32 * k, 0.32 * k, h, 6, '#c2382b', M, -W / 2 + (W * i) / n * 0.98 + W * 0.01, y + h / 2, D / 2 * 0.96);
        for (let i = 0; i < n; i++) b.box(s, 'glow', (W / n) * 0.46, h * 0.5, 0.12, '#ffb552', M, -W / 2 + (W * (i + 0.5)) / n, y + h * 0.46, D * 0.4 + 0.1);
        y += h; b.box(s, 'lit', W * 1.02, 0.5 * k, D * 1.02, gold, M, 0, y, 0); b.roof(s, W * 1.34, D * 1.5, 4.6 * k, 2 * k, roof, M, 0, y + 0.1, 0, t === tiers - 1 ? 0.3 : 0.62); y += (t === tiers - 1 ? 4.6 : 2.5) * k; W *= 0.76; D *= 0.76; }
      b.box(s, 'lit', W * 0.62, 0.8 * k, 0.8 * k, gold, M, 0, y, 0); [-1, 1].forEach((e) => b.box(s, 'lit', 0.6 * k, 1.8 * k, 0.7 * k, gold, M, e * W * 0.31, y + 0.5 * k, 0, 0, 0, -e * 0.4)); };
    ['far', 'near'].forEach((s) => { hall(s, 0, 27, 42, 14, 3, 1.05); hall(s, -45, 23.5, 21, 10, 2, 0.92); hall(s, 45, 23.5, 21, 10, 2, 0.92); });
    ['blue', 'orange'].forEach((s) => { hall(s, 0, 24, 28, 12, 2, 1); hall(s, -34, 25, 9, 9, 5, 0.9); hall(s, 34, 25, 9, 9, 5, 0.9); });
    b.around(12.6, 9, (s, M, i) => { b.box(s, 'lit', 0.16, 5.6, 0.16, dark, M, 0, 8, 0); b.ball(s, 'glow', 0.72, i % 2 ? '#ff5a30' : '#ffa93f', M, 0, 10.4, 0, 1.2); b.ball(s, 'soft', 1.7, '#ff7a3a', M, 0, 10.4, 0); });
    ['far', 'near'].forEach((s) => [-27, 27, -62, 62].forEach((u) => { const M = b.at(s, u, 18, 5.6); b.tree(s, M, 0, 0, 1.9, ['#e58aa0', '#f0a3b2', '#d97690'], '#4a2f28'); }));
    b.peaks(30, 190, 300, 45, 120, (v) => (v.y > 22 ? '#d8a79c' : '#7b5670'));
  };

  /* Futura Garden: white terraces grown over with green, glass domes, tree towers and falling water, a bright morning. */
  BUILD.futura = (b) => {
    b.look = { fog: [0xa9dadb, 190, 680], hemi: [0xe2f8ff, 0x3f7a52, 0.86], key: [0xfffbea, 1.2], bloom: 0.3 };
    b.turf = { base: '#1f7040', ramp: 0x22663c, cut: 'hex' };
    b.sky({ top: '#2b8fb8', mid: '#74c6d6', low: '#d3efe4', ground: '#7fb594', sun: [0.4, 0.42, 14, 'rgba(255,253,232,1)'], clouds: 20 });
    b.ground('#5da376'); b.crowd('#cfdedd', 1); b.boards(3.4, 0.2, 2.6);
    const white = '#c3d3d3', leaf = ['#3f9a55', '#58b067', '#2f8449'];
    b.ring('lit', 0.6, 0, 3.4, 0, white); b.tier(4.4, 2.8, 10, 5.2); b.ring('lit', 3.8, 2.6, 4.4, 2.8, white);
    [[10, 5.4, 16], [16, 9.6, 23], [23, 14.6, 31]].forEach(([o, y, e], k) => { b.ring('lit', o, y, e, y + 0.2, k ? '#57ad68' : '#4aa15c'); b.ring('lit', o, y - 1.6, o, y + 0.9, white); b.ring('lit', e, y, e, y + 5, k === 1 ? '#7fb8ae' : '#9cc4bd'); b.ring('glow', o - 0.1, y - 0.9, o - 0.1, y - 0.55, '#7ff0dd');
      b.around(o + 3, 4.4, (s, M, i) => { const S = b.r(0.55, 1.1); b.ball(s, 'lit', 1.5 * S, b.pick(leaf), M, b.r(-1, 1), y + 1, b.r(-1.6, 1.6), 0.75); if (i % 4 === k) b.tree(s, b.moved(M, 0, y, -0.6), 0, 0, 1.15, i % 3 ? ['#f3a8c4', '#ee8fb3', '#f7c0d4'] : leaf); }); });
    b.around(27.5, 21, (s, M) => { b.box(s, 'glow', 3.4, 5.2, 0.3, '#8fdbe6', M, 0, 12.1, 4.9 + 6.6); b.box(s, 'glow', 3.4, 4.6, 0.3, '#a9e8ef', M, 0, 7.4, 11.5 + 6); b.box(s, 'soft', 4.8, 1.5, 2, '#ffffff', M, 0, 10.2, 12.4); b.box(s, 'soft', 4.8, 1.3, 2, '#ffffff', M, 0, 5.8, 18.2); }); // falling water
    const superTree = (s, u, dist, h) => { b.ball(s, 'lit', h * 0.1, '#58b067', b.at(s, u, dist, 0), 0, h * 0.97, 0, 0.5); const M = b.at(s, u, dist, 0), r = h * 0.24; b.cyl(s, 'lit', h * 0.035, h * 0.075, h, 10, '#eef3f3', M, 0, h / 2, 0); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; b.cyl(s, 'lit', 0.16, 0.16, r * 1.5, 4, '#e9f1ef', M, Math.cos(a) * r * 0.55, h * 0.93, Math.sin(a) * r * 0.55, Math.sin(a) * 0.95, 0, -Math.cos(a) * 0.95); b.cyl(s, 'lit', 0.09, 0.09, h * 0.66, 4, '#58b067', M, Math.cos(a) * h * 0.062, h * 0.42, Math.sin(a) * h * 0.062); }
      b.add(s, 'lit', new b.T.TorusGeometry(r, 0.5, 5, 28), '#4fa765', M, 0, h * 0.93 + r * 0.44, 0, Math.PI / 2); b.add(s, 'glow', new b.T.TorusGeometry(r * 0.62, 0.22, 4, 24), '#7ff0dd', M, 0, h * 0.93 + r * 0.1, 0, Math.PI / 2); };
    ['far', 'near'].forEach((s) => { [[-58, 50, 52], [-31, 58, 66], [0, 62, 58], [32, 57, 70], [60, 49, 50]].forEach((q) => superTree(s, q[0], q[1], q[2])); });
    ['blue', 'orange'].forEach((s) => { [[-34, 46, 54], [0, 52, 66], [34, 46, 54]].forEach((q) => superTree(s, q[0], q[1], q[2])); });
    const dome = (s, u, dist, r) => { const M = b.at(s, u, dist, 0), g = new b.T.SphereGeometry(r, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2); b.add(s, 'lit', g, '#8fcdd4', M, 0, 0, 0); for (let i = 0; i < 6; i++) b.arch(s, 'lit', r * 1.01, 0.28, '#f0f5f5', M, 0, 0, 0); for (let i = 1; i < 6; i++) b.add(s, 'lit', new b.T.TorusGeometry(r * 1.005, 0.22, 4, 26, Math.PI), '#f0f5f5', M, 0, 0, 0, 0, (i * Math.PI) / 6, 0); };
    ['far', 'near'].forEach((s) => { dome(s, -45, 78, 30); dome(s, 46, 80, 32); }); ['blue', 'orange'].forEach((s) => dome(s, 0, 88, 34));
    b.peaks(24, 250, 340, 24, 62, ['#7fb99a', '#8cc4aa', '#79b1a0']);
  };

  /* Utopia Coliseum: a white stone coliseum, three storeys of arches over still water, at first light. */
  BUILD.utopia = (b) => {
    b.look = { fog: [0xc3a5cf, 150, 520], hemi: [0xe6dcff, 0x5b5f86, 0.92], key: [0xffe3d2, 1.1], bloom: 0.38 };
    b.turf = { base: '#1f6849', ramp: 0x235c46, cut: 'diamonds' };
    b.sky({ top: '#2c3a80', mid: '#8779bd', low: '#f4bfae', ground: '#8d7fae', sun: [0.75, 0.09, 20, 'rgba(255,236,208,1)'], clouds: 16, stars: 130, cloudCol: 'rgba(255,206,208,A)' });
    b.ground('#5a74a8'); b.crowd('#8f86a6', 0.7); b.boards(3.4, 0.2, 2.6);
    const st = '#ddd3da', sh = '#b9adc0', wat = '#5fb6d8';
    b.ring('lit', 0.6, 0, 3.4, 0, st); b.ring('glow', 4, 2.4, 9, 2.4, wat); b.ring('lit', 3.8, 0, 3.9, 2.9, st); b.ring('lit', 9, 2.2, 9.6, 3.4, st); // the water court
    b.tier(9.6, 3.4, 16, 6.6); b.ring('lit', 16, 6.6, 21, 6.6, st);
    const D = 19; [[6.6, 11.6, 9], [18.8, 11, 8], [30.4, 9.5, 6.8]].forEach(([y, h, w], k) => {
      b.ring('lit', D - 0.4, y + h, D + 5, y + h, st); b.ring('lit', D - 0.6, y + h - 1.1, D - 0.6, y + h + 0.3, '#efe7ea'); b.ring('lit', D + 4.6, y, D + 4.6, y + h, ['#7d6f9c', '#8a7dab', '#a498bf'][k]);
      b.around(D, 9.2, (s, M) => { b.box(s, 'lit', 1.7, h, 2.4, st, M, 4.6, y + h / 2, 0); b.box(s, 'lit', 2.2, 0.6, 2.9, '#efe7ea', M, 4.6, y + h * 0.6, 0); b.arch(s, 'lit', 3.65, 0.72, '#efe7ea', M, 0, y + h * 0.58, 0.4, 0.92); b.box(s, 'glow', 5.6, 0.25, 0.3, k ? '#ffd9a8' : '#a8e6ff', M, 0, y + 0.3, -3); }); });
    b.ring('lit', D - 1, 40, D + 6, 41.8, '#efe7ea'); b.around(D + 1.5, 13.8, (s, M, i) => { b.cyl(s, 'lit', 0.5, 0.7, 5, 6, st, M, 0, 44.2, 0); b.ball(s, 'glow', 0.95, i % 2 ? '#ffe2b8' : '#bfeaff', M, 0, 47.4, 0); });
    ['far', 'near', 'blue', 'orange'].forEach((s) => { const M = b.at(s, 0, D - 1.5, 0), W = 15; [-1, 1].forEach((e) => b.box(s, 'lit', 4.4, 52, 6, '#efe7ea', M, e * W, 26, 0)); b.arch(s, 'lit', W, 2.2, '#efe7ea', M, 0, 44, 0, 0.9); b.box(s, 'lit', W * 2 + 8, 3, 7, st, M, 0, 60, 0); b.roof(s, W * 2 + 12, 9, 7, 0, '#efe7ea', M, 0, 61.5, 0, 0.02); b.add(s, 'soft', new b.T.CircleGeometry(W - 1, 20), '#ffd9b0', M, 0, 38, -1); b.box(s, 'lit', W * 2 - 4, 13, 0.6, '#4b4478', M, 0, 13, 0.4); b.box(s, 'lit', W * 2 - 4, 0.8, 1.2, '#d2a95a', M, 0, 19.6, 0.8); for (let i = -2; i <= 2; i++) { b.box(s, 'lit', 0.5, 12, 0.5, '#d2a95a', M, i * 5, 13, 1); if (i < 2) b.box(s, 'glow', 2.6, 7.6, 0.2, '#ffdfa8', M, i * 5 + 2.5, 12, 0.9); } [-1, 1].forEach((e) => { b.box(s, 'lit', 2.6, 9, 0.25, e < 0 ? b.H.BLUE : b.H.ORANGE, M, e * W, 13.4, 3.2); b.box(s, 'lit', 4.9, 1, 6.6, '#d2a95a', M, e * W, 18.8, 0); }); }); // the four gates
    ['far', 'near'].forEach((s) => [-52, 52].forEach((u) => { const M = b.at(s, u, 62, 0); b.cyl(s, 'lit', 5, 6, 84, 14, st, M, 0, 42, 0); b.cyl(s, 'lit', 7, 7, 2.4, 14, '#efe7ea', M, 0, 84, 0); b.ball(s, 'lit', 6, '#c9b6d8', M, 0, 85, 0, 1.1); }));
    b.peaks(24, 240, 330, 30, 84, ['#8d84b8', '#9a8fc0', '#a798c2']);
  };

  /* Sovereign Heights: a court on top of the tallest tower, gold and marble, the city far below in the evening sun. */
  BUILD.sovereign = (b) => {
    b.look = { fog: [0xeab07c, 150, 470], hemi: [0xffe6c4, 0x6b4a3a, 0.92], key: [0xffdcae, 1.2], bloom: 0.42 };
    b.turf = { base: '#2a6126', ramp: 0x2b5727, cut: 'diag' };
    b.sky({ top: '#3a4a86', mid: '#c08a86', low: '#ffc98a', ground: '#c98a63', sun: [0.75, 0.1, 30, 'rgba(255,240,200,1)'], clouds: 14, cloudCol: 'rgba(255,214,170,A)' });
    b.ground('#b98360', -95); b.crowd('#6d4a35', 0.7); b.boards(3.4, 0.2, 2.6);
    const marble = '#e3d6c2', gold = '#d2a144', navy = '#26314f';
    b.ring('lit', 0.6, 0, 3.4, 0, marble); b.ring('lit', 3.8, 2.6, 5, 2.8, marble); b.tier(5, 2.8, 11, 5.8); b.ring('lit', 11, 5.8, 23, 5.8, marble); b.ring('lit', 23, 5.8, 23, -24, '#9d8468'); b.ring('lit', 23, 5.8, 23, 7, gold); b.ring('glow', 11.3, 5.95, 12, 5.95, '#ffe0a0');
    b.windows('win', '#a58064', ['#fff0c4', '#ffe2a0', '#ffd17a'], 0.34, { off: 'rgba(58,42,58,0.62)' });
    // the lattice: gold ribs that arch up round the court, open to the view
    b.around(15, 15.5, (s, M) => { for (let k = 0; k < 9; k++) { const a0 = (k / 9) * 1.35, a1 = ((k + 1) / 9) * 1.35, R = 34, p = (a) => [5.8 + Math.sin(a) * R, -(1 - Math.cos(a)) * R * -0.55]; const [y0, z0] = p(a0), [y1, z1] = p(a1), l = Math.hypot(y1 - y0, z1 - z0); b.box(s, 'lit', 0.9 - k * 0.05, l * 1.04, 0.7, k % 3 === 2 ? '#f0c566' : gold, M, 0, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, y1 - y0)); } });
    [[25.2, 3.4], [33.2, 8]].forEach(([y, d]) => b.ring('lit', 15 + d, y, 15 + d + 0.1, y + 0.7, '#f0c566'));
    b.around(18.6, 8.6, (s, M, i) => { if (i % 2) b.palm(s, b.moved(M, 0, 5.8, 0), 0, 0, 1.45); else { b.box(s, 'lit', 2, 1.4, 2, marble, M, 0, 6.5, 0); b.box(s, 'lit', 2.2, 0.25, 2.2, gold, M, 0, 7.2, 0); b.ball(s, 'glow', 0.7, '#ffd48a', M, 0, 8, 0); } });
    const deco = (s, u, dist, w, h, y) => { const M = b.at(s, u, dist, y), c = b.pick(['#d9b98f', '#c9a785', '#b99b86', '#e0c39a']); let W = w, Y = 0; [0.55, 0.25, 0.14].forEach((f, k) => { b.tower(s, 'win', W, h * f, W, c, M, 0, Y, 0, 18); Y += h * f; b.box(s, 'lit', W * 1.08, 0.9, W * 1.08, gold, M, 0, Y, 0); W *= 0.72; }); b.cyl(s, 'lit', 0.1, W * 0.4, h * 0.2, 6, gold, M, 0, Y + h * 0.1, 0); };
    ['far', 'near'].forEach((s) => { [[-95, 80, 22, 120], [-62, 110, 26, 150], [-34, 74, 18, 112], [2, 130, 30, 178], [36, 82, 20, 122], [66, 104, 24, 158], [98, 78, 22, 116]].forEach((q) => deco(s, q[0], q[1], q[2], q[3], -95)); });
    ['blue', 'orange'].forEach((s) => { [[-60, 70, 20, 118], [-28, 100, 26, 160], [6, 76, 18, 114], [38, 108, 26, 148], [68, 72, 20, 122]].forEach((q) => deco(s, q[0], q[1], q[2], q[3], -95)); });
    for (let i = 0; i < 90; i++) { const a = b.r(0, Math.PI * 2), R = b.r(170, 330), h = b.r(30, 105), w = b.r(12, 26); b.tower('all', 'win', w, h, w, b.pick(['#c79a7c', '#b98c78', '#d3a988']), null, Math.cos(a) * R, -95, Math.sin(a) * R, 18); }
    b.sign('name', 'SOVEREIGN HEIGHTS', navy, '#f0c566', 30, 2.8); ['far', 'near'].forEach((s) => b.add(s, 'name', new b.T.PlaneGeometry(30, 2.8), '#ffffff', b.at(s, 0, 13, 9)));
  };

  /* Neo Tokyo: a court between neon towers in the rain-dark night - signs, sky bridges, a train line of light. */
  BUILD.neotokyo = (b) => {
    b.look = { fog: [0x2a1450, 90, 380], hemi: [0xb9a8ff, 0x1a1236, 0.72], key: [0xd8ccff, 1.02], bloom: 0.62 };
    b.turf = { base: '#1a4a48', ramp: 0x1a4244, cut: 'grid' };
    b.sky({ top: '#07051a', mid: '#1c0f45', low: '#5a2378', ground: '#1a0d33', stars: 60, clouds: 14, cloudCol: 'rgba(210,90,220,A)', sun: [0.7, 0.5, 11, 'rgba(255,214,240,1)'] });
    b.ground('#120a26'); b.crowd('#2a1f4c', 0.2); b.boards(3.4, 0.2, 2.8);
    b.ring('lit', 0.6, 0, 3.4, 0, '#2a2350'); b.tier(4.4, 2.8, 10, 5.4); b.ring('lit', 3.8, 2.6, 4.4, 2.8, '#3a3168'); b.ring('glow', 10, 5.4, 10.2, 5.9, (i) => (i % 2 ? '#ff3fa4' : '#28e0ff')); b.ring('lit', 10, 5.4, 26, 5.4, '#241c48');
    b.windows('win', '#15102e', ['#ffd27a', '#8fe9ff', '#ff9ad5', '#c9b6ff'], 0.36, { nx: 10, ny: 14, off: 'rgba(130,110,220,0.14)' });
    b.mat('neon', b.H.canvasTex(b.T, 512, 512, (g, w, h) => { const S = [['ネオ', '#ff3fa4'], ['東京', '#28e0ff'], ['夜', '#ffd23f'], ['ROCKET', '#7dff9a'], ['ラーメン', '#ff7a3f'], ['未来', '#b58cff'], ['GOAL', '#28e0ff'], ['ブースト', '#ff3fa4']]; g.fillStyle = '#0a0618'; g.fillRect(0, 0, w, h); S.forEach(([t, c], i) => { const x = (i % 4) * 128, y = Math.floor(i / 4) * 256; g.save(); g.beginPath(); g.rect(x, y, 128, 256); g.clip(); g.fillStyle = '#140a2c'; g.fillRect(x + 4, y + 4, 120, 248); g.strokeStyle = c; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, 110, 238); g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; const L = [...t], s = Math.min(82, 216 / L.length); g.font = `900 ${Math.round(s)}px "Noto Sans JP", "Hiragino Sans", "Yu Gothic", "Barlow Condensed", sans-serif`; L.forEach((q, k) => g.fillText(q, x + 64, y + 128 + (k - (L.length - 1) / 2) * s * 1.02)); g.restore(); }); }));
    const neon = (s, M, x, y, z, w, h, i, ry) => { const g = new b.T.PlaneGeometry(w, h), U = g.attributes.uv; for (let k = 0; k < U.count; k++) U.setXY(k, ((i % 4) + 0.02 + U.getX(k) * 0.96) / 4, 1 - (Math.floor((i % 8) / 4) + 1 - (0.01 + U.getY(k) * 0.98)) / 2); b.add(s, 'neon', g, '#ffffff', M, x, y, z, 0, ry || 0, 0); };
    const cols = ['#ff3fa4', '#28e0ff', '#b58cff', '#ffd23f', '#7dff9a']; let n = 0;
    const row = (s, half, dist, h0, h1) => { for (let u = -half; u <= half;) { const w = b.r(12, 21), h = b.r(h0, h1), d = b.r(12, 18), M = b.at(s, u + w / 2, dist + d / 2 + b.r(0, 6), 0), c = b.pick(['#8f86d8', '#7a6fc4', '#a79be6']), e = b.pick(cols); b.tower(s, 'win', w, h, d, c, M, 0, 0, 0, 15);
      [-1, 1].forEach((q) => b.box(s, 'glow', 0.3, h, 0.3, e, M, (q * w) / 2, h / 2, d / 2)); b.box(s, 'glow', w, 0.45, 0.3, e, M, 0, h, d / 2); if (dist < 40) { b.box(s, 'glow', w * 0.8, 2.6, 0.3, b.pick(['#ffe3b0', '#bff2ff', '#ffc4e6']), M, 0, 6.9, d / 2 + 0.2); b.box(s, 'glow', w * 0.9, 0.5, 1.6, e, M, 0, 8.7, d / 2 + 0.6); neon(s, M, b.r(-w * 0.28, w * 0.28), 13.2, d / 2 + 0.9, 3.9, 7.8, n); if (h > 34) neon(s, M, b.r(-w * 0.25, w * 0.25), b.r(24, h * 0.8), d / 2 + 0.7, 5.6, 11.2, n + 5); n += 3; if (b.r(0, 1) < 0.6) neon(s, M, w / 2 + 0.1, b.r(12, 17), d / 2 + 2.6, 4.4, 8.8, n + 1, Math.PI / 2); } if (b.r(0, 1) < 0.5) { b.cyl(s, 'lit', 0.12, 0.3, 12, 4, '#6f63a0', M, 0, h + 6, 0); b.ball(s, 'glow', 0.4, '#ff4a4a', M, 0, h + 12, 0); } u += w + b.r(1.5, 5); } };
    ['far', 'near'].forEach((s) => { row(s, 84, 20, 30, 66); row(s, 120, 58, 62, 120); }); ['blue', 'orange'].forEach((s) => { row(s, 64, 20, 28, 60); row(s, 100, 56, 58, 112); });
    ['far', 'near'].forEach((s) => { const M = b.at(s, 0, 13, 0), c = '#d8362f'; [-1, 1].forEach((e) => { b.cyl(s, 'lit', 0.8, 1, 14, 10, c, M, e * 10, 12.4, 0, 0, 0, e * 0.03); b.cyl(s, 'glow', 1.06, 1.06, 0.4, 10, '#ff8a5c', M, e * 10, 7, 0); }); b.box(s, 'lit', 25, 1.1, 1.6, c, M, 0, 15.6, 0); b.box(s, 'lit', 30, 1.2, 2, '#2a1c3a', M, 0, 20.4, 0); b.box(s, 'lit', 28.5, 1, 1.7, c, M, 0, 19.3, 0); b.box(s, 'glow', 28.5, 0.26, 0.2, '#ff8a5c', M, 0, 18.7, 0.95); neon(s, M, 0, 17.5, 0.95, 1.5, 2.8, 1); }); // the great gate
    b.ring('lit', 15.4, 23.6, 19, 23.6, '#2c2457'); b.ring('glow', 15.3, 23.2, 15.3, 24, '#28e0ff'); b.around(17.4, 21, (s, M) => b.box(s, 'lit', 1, 18, 1, '#2c2457', M, 0, 14.4, 0)); // the train line
    for (let i = 0; i < 60; i++) { const a = b.r(0, Math.PI * 2), R = b.r(170, 300), h = b.r(70, 190), w = b.r(14, 30); b.tower('all', 'win', w, h, w, b.pick(['#5a4fa0', '#4a3f8c', '#6a5cb4']), null, Math.cos(a) * R, -1, Math.sin(a) * R, 18); }
  };

  /* Champions Field: the final's arena - three full tiers, a ring of light, the big screens, searchlights in the night. */
  BUILD.champions = (b) => {
    const H = b.H;
    b.look = { fog: [0x070b1c, 150, 460], hemi: [0xcfe0ff, 0x1a2230, 0.78], key: [0xffffff, 1.15], bloom: 0.55 };
    b.turf = { base: '#2b6a34', ramp: 0x24502c, cut: 'bands' };
    b.sky({ top: '#03050f', mid: '#0a1233', low: '#1d2c66', ground: '#0a0f24', stars: 420 });
    b.ground('#070a14'); b.crowd('#111a33', 0.3); b.boards(3.4, 0.2, 2.8);
    const steel = '#39435f', half = (i, p) => (p[0] < 0 ? H.BLUE : H.ORANGE), ev = H.theme ? H.theme.a : '#6f8cff';
    b.ring('lit', 0.6, 0, 3.4, 0, '#2a3350'); b.ring('lit', 3.8, 2.8, 5, 2.8, steel); b.tier(5, 3, 15, 8.8); b.ring('glow', 15, 8.8, 15, 10.2, half); b.ring('lit', 15, 10.2, 15, 12.2, steel); b.around(14.8, 7.8, (s, M, i) => b.box(s, 'glow', i % 2 ? 1.5 : 3.6, 0.7, 0.1, '#f4f7ff', M, 0, 9.5, 0.1));
    b.tier(14, 12.2, 35, 30); b.ring('glow', 35, 30, 35, 31.3, ev); b.ring('lit', 35, 31.3, 35, 33, steel); b.tier(33.5, 33, 49, 48); b.ring('lit', 49, 48, 49, 56, '#1b2238');
    b.ring('lit', 24, 53.5, 52, 57, '#232c47'); b.ring('glow', 24, 52.6, 24, 53.6, half); b.ring('glow', 25, 53.2, 27.4, 53.4, '#e9f0ff', { skip: (i) => i % 2 });
    b.around(24.5, 9, (s, M) => { b.box(s, 'lit', 0.5, 0.5, 26, steel, M, 0, 55.4, -13, 0.12); b.box(s, 'lit', 0.35, 4, 0.35, steel, M, 0, 54.6, 0); });
    b.around(26, 15, (s, M) => { b.box(s, 'glow', 3.4, 1, 0.5, '#f4f7ff', M, 0, 51.6, 1, -0.6); });
    // the screens over each side: the event on them
    b.mat('screen', H.canvasTex(b.T, 1024, 512, (g, w, h) => { const t = H.theme, a = t ? t.a : '#1b4dff', c = t ? t.b : '#0b1230', q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, c); q.addColorStop(0.5, a); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, h * 0.68, w, h * 0.32); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; const put = (x, y, s) => { do { g.font = `900 italic ${Math.round(s)}px "Barlow Condensed", "Inter Tight", Impact, sans-serif`; s *= 0.94; } while (g.measureText(x).width > w * 0.88 && s > 10); g.fillText(x, w / 2, y); }; put(String((t && t.short) || 'RLCS').toUpperCase(), h * 0.36, 230); put('CHAMPIONS FIELD', h * 0.84, 92); }));
    [['far', 34, 17], ['near', 34, 17], ['blue', 28, 14], ['orange', 28, 14]].forEach(([s, w, h]) => { const M = b.at(s, 0, 27, 0); b.box(s, 'lit', w + 1.6, h + 1.6, 1.4, '#10152a', M, 0, 41, -0.9, 0.1); b.add(s, 'screen', new b.T.PlaneGeometry(w, h), '#c9cfdd', M, 0, 41, 0, 0.1); [-1, 1].forEach((e) => b.box(s, 'lit', 0.6, 8, 0.6, steel, M, (e * w) / 3, 52, -1)); });
    [[-80, -88, -0.3, 0.35], [80, -88, -0.3, -0.35], [-105, 40, 0.2, 0.5], [105, 40, 0.2, -0.5]].forEach(([x, z, rx, rz], i) => b.beam(x, 52, z, 170, 11, i % 2 ? H.ORANGE : H.BLUE, rx, rz, 0.22 + i * 0.05));
    for (let i = 0; i < 50; i++) { const a = b.r(0, Math.PI * 2), R = b.r(200, 320), h = b.r(20, 70), w = b.r(12, 26); b.box('all', 'lit', w, h, w, '#141b33', null, Math.cos(a) * R, h / 2 - 1, Math.sin(a) * R); }
  };
  BP.moved = function (M, x, y, z) { return M.clone().multiply(new this.T.Matrix4().makeTranslation(x, y, z)); };

  /* the mowing pattern, painted on the turf texture. X, Y: field units to pixels; S: pixels per unit */
  function mow(g, cut, w, h, X, Y, S) {
    const A = 'rgba(255,255,255,0.06)', B = 'rgba(0,0,0,0.08)';
    if (cut === 'rings') { for (let k = 14; k > 0; k--) { g.fillStyle = k % 2 ? A : B; g.beginPath(); g.arc(X(0), Y(0), k * 520 * S, 0, Math.PI * 2); g.arc(X(0), Y(0), (k - 1) * 520 * S, 0, Math.PI * 2, true); g.fillStyle = k % 2 ? A : B; g.fill(); } return; }
    if (cut === 'diamonds' || cut === 'diag') { g.save(); g.translate(w / 2, h / 2); [Math.PI / 4].concat(cut === 'diamonds' ? [-Math.PI / 4] : []).forEach((a) => { g.save(); g.rotate(a); for (let k = -16; k < 16; k++) { g.fillStyle = k % 2 ? A : B; g.fillRect(k * 620 * S, -w, 620 * S, 2 * w); } g.restore(); }); g.restore(); return; }
    if (cut === 'grid') { for (let i = -8; i < 8; i++) for (let j = -5; j < 5; j++) { g.fillStyle = (i + j) % 2 ? A : B; g.fillRect(X(i * 853), Y(j * 853), 853 * S, 853 * S); } g.strokeStyle = 'rgba(90,240,230,0.13)'; g.lineWidth = 3; for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(X(i * 853), 0); g.lineTo(X(i * 853), h); g.moveTo(0, Y(i * 853)); g.lineTo(w, Y(i * 853)); g.stroke(); } return; }
    if (cut === 'hex') { const r = 520 * S, dx = r * 1.5, dy = (r * Math.sqrt(3)) / 2; for (let c = -1; c * dx < w + r; c++) for (let q = -1; q * 2 * dy < h + 2 * dy; q++) { const x = c * dx, y = q * 2 * dy + (c % 2 ? dy : 0); g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fillStyle = [A, B, 'rgba(255,255,255,0.02)'][(((c - (q - (c - (c & 1)) / 2)) % 3) + 3) % 3]; g.fill(); } return; }
    for (let k = -6; k < 6; k++) { g.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'; g.fillRect(X(k * 853), 0, 853 * S, h); }
  }

  /** Builds an arena's surroundings. H: { T, canvasTex, crowd(), boards(), BLUE, ORANGE, theme }. Returns { group, look, turf,
   *  see(camera position), tick(seconds), dispose() }. */
  function build(id, H) {
    const st = byId(id), b = new Builder(H); BUILD[st.id](b); if (EXTRA[st.id]) EXTRA[st.id](b); b.life(st.id); b.done(); b.anim.forEach((f) => f(0, 0)); /* (everything in its place, also where motion is turned off) */
    return { id: st.id, group: b.group, look: b.look, turf: b.turf,
      see(p) { b.sides.near.visible = p.z < HZ + 2.5 && !(p.y > 24 && p.z > 16); /* (nor over a high camera's shoulder) */ b.sides.far.visible = p.z > -HZ - 2.5; b.sides.blue.visible = p.x > -HX + 0.5; b.sides.orange.visible = p.x < HX - 0.5;
        for (const G of b.movers) { const q = G.position; G.visible = !((q.z > HZ && !b.sides.near.visible) || (q.z < -HZ && !b.sides.far.visible) || (q.x < -HX && !b.sides.blue.visible) || (q.x > HX && !b.sides.orange.visible)); } },
      tick(t, hype) { b.uni.t.value = t % 3600; b.uni.hype.value += ((hype || 0) - b.uni.hype.value) * 0.09; b.anim.forEach((f) => f(t, b.uni.hype.value)); },
      dispose() { b.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); } };
  }
  /** Another arena: its card (as in LIST) and the function that builds it. */
  const add = (card, fn) => { LIST.push(card); BUILD[card.id] = fn; };
  global.RLStadiums = { list: LIST, get: byId, forGame, rotation, changes, add, build, mow, EXTRA };
})(typeof window !== 'undefined' ? window : globalThis);

/* More arenas for the map rotation (the builder and the rotation itself are above). Own designs from simple shapes. */
(function (global) {
  'use strict';
  const R = global.RLStadiums; if (!R) return;
  const ALL = ['far', 'near', 'blue', 'orange'], half = (s) => (s === 'far' || s === 'near' ? 84 : 62);
  /** Things side by side along a side: f(frame, width, index), each w0-w1 wide with a gap. */
  const row = (b, s, dist, w0, w1, gap, f, y) => { let i = 0; for (let u = -half(s); u < half(s);) { const w = b.r(w0, w1); f(b.at(s, u + w / 2, dist, y || 0), w, i++); u += w + gap; } };
  const stands = (b, kerb, off, y) => { b.boards(3.4, 0.2, 2.6); b.ring('lit', 0.6, 0, 3.4, 0, kerb); b.ring('lit', 3.8, 2.6, 4.6, 2.8, kerb); b.tier(4.6, 2.8, off, y); };

  /* DFH Stadium: a modern ground of dark steel and green glass under a stormy evening sky. */
  R.add({ id: 'dfh', name: 'DFH Stadium', mood: 'Stormy evening', flat: { bg: '#142c30', turf: '#2a7040' } }, (b) => {
    b.look = { fog: [0x6f8796, 170, 560], hemi: [0xc9dde6, 0x33463f, 0.86], key: [0xe9f4ff, 1.12], bloom: 0.45 };
    b.turf = { base: '#1d5f31', ramp: 0x1f5530, cut: 'diamonds' };
    b.sky({ top: '#26384a', mid: '#4f6777', low: '#9fb2b8', ground: '#4e6260', clouds: 46, cloudCol: 'rgba(38,52,66,A)' });
    b.ground('#41584f'); b.crowd('#16423d', 0.6); stands(b, '#46545c', 15, 8.6);
    const steel = '#36444c', lime = '#4be08a';
    b.ring('lit', 15, 8.6, 15, 13.4, steel); b.ring('glow', 14.8, 9.2, 14.8, 9.9, lime); b.around(14.8, 6.2, (s, M) => { b.box(s, 'lit', 4.9, 2.2, 0.2, '#7fb7ad', M, 0, 11.6, 0.1); b.box(s, 'lit', 0.4, 4.8, 0.7, '#c4d0d3', M, 3.1, 11, 0.2); });
    b.tier(14, 13.4, 35, 29); b.ring('lit', 35, 29, 35, 38, '#5d8f86'); b.ring('lit', 13, 37, 40, 41, '#2b373e'); b.ring('glow', 13, 36.4, 13, 37.1, lime);
    b.around(38, 11, (s, M, i) => { b.box(s, 'lit', 1.1, 44, 1.6, '#c4d0d3', M, 0, 22, 0, 0.12); b.box(s, 'lit', 0.8, 0.8, 27, '#c4d0d3', M, 0, 41.6, 12, 0.14); if (i % 2) b.box(s, 'glow', 0.35, 0.35, 24, lime, M, 0, 40.6, 12, 0.14); });
    b.sign('name', 'DFH STADIUM', '#0f3d33', '#d7ffe6', 30, 3.4); ['far', 'near'].forEach((s) => b.add(s, 'name', new b.T.PlaneGeometry(30, 3.4), '#ffffff', b.at(s, 0, 14.2, 11.4)));
    b.peaks(22, 230, 330, 14, 40, ['#5f7a78', '#6b8683']);
  });

  /* Urban Central: a court in the middle of the old town at dusk - brick blocks, water towers, a train on its viaduct. */
  R.add({ id: 'urban', name: 'Urban Central', mood: 'Dusk', flat: { bg: '#3a2430', turf: '#356b36' } }, (b) => {
    b.look = { fog: [0xb98a86, 110, 430], hemi: [0xffdcc8, 0x4a3b48, 0.86], key: [0xffd9b4, 1.1], bloom: 0.42 };
    b.turf = { base: '#2a5f2a', ramp: 0x2c582a, cut: 'bands' };
    b.sky({ top: '#33406e', mid: '#96708f', low: '#f0a878', ground: '#6a4f5c', sun: [0.25, 0.1, 18, 'rgba(255,226,180,1)'], clouds: 24, cloudCol: 'rgba(255,190,160,A)' });
    b.ground('#5d5560'); b.crowd('#4a3640', 0.6); stands(b, '#8d8790', 10, 5.4); b.ring('lit', 10, 5.4, 20, 5.4, '#77717c');
    const brick = ['#9b4a36', '#7e3d34', '#b0654a', '#8a5a4c', '#a88468'], glass = ['#ffd58a', '#ffe7b8', '#9fc4dd'];
    b.windows('win', '#8f8f8f', glass, 0.45, { nx: 6, ny: 6, off: 'rgba(28,30,46,0.85)', wide: 0.5 });
    ALL.forEach((s) => { row(b, s, 21, 10, 17, 1.2, (M, w, i) => { const h = b.r(17, 30), d = 13, c = b.pick(brick); b.tower(s, 'win', w, h, d, c, M, 0, 5.4, -d / 2 + 3, 15); b.box(s, 'lit', w + 0.8, 0.9, d + 0.8, '#d9c7b0', M, 0, h + 5.6, -d / 2 + 3); b.box(s, 'glow', w * 0.78, 2, 0.2, b.pick(['#ffd58a', '#ffcf9a', '#bfe2f2']), M, 0, 7.2, 3.15); b.box(s, 'lit', w * 0.86, 0.3, 2, ['#c23b34', '#2d7a5a', '#2c5f9e', '#d9a033'][i % 4], M, 0, 9, 4, 0.35);
        if (i % 2) for (let k = 0; k < 4; k++) { b.box(s, 'lit', 3.4, 0.2, 1.4, '#2d2a33', M, w * 0.22, 11 + k * 3.6, 3.9); b.box(s, 'lit', 0.2, 4, 0.2, '#2d2a33', M, w * 0.22 - 1.2 + (k % 2) * 2.4, 12.8 + k * 3.6, 4, 0, 0, k % 2 ? 0.6 : -0.6); }
        else { b.cyl(s, 'lit', 2, 2, 3.6, 10, '#7a5138', M, w * 0.12, h + 10.6, -3); b.cyl(s, 'lit', 0, 2.3, 1.6, 10, '#4a3a34', M, w * 0.12, h + 13.2, -3); [-1, 1].forEach((e) => b.box(s, 'lit', 0.25, 3, 0.25, '#3a3036', M, w * 0.12 + e * 1.3, h + 7.4, -3)); } });
      row(b, s, 48, 14, 24, 3, (M, w) => b.tower(s, 'win', w, b.r(34, 62), 16, b.pick(['#8c7480', '#a08890', '#76687c']), M, 0, 0, 0, 18)); });
    b.around(12, 13, (s, M) => { b.box(s, 'lit', 0.22, 5, 0.22, '#2d2a33', M, 0, 7.9, 0); b.ball(s, 'glow', 0.5, '#ffe2a6', M, 0, 10.6, 0); b.ball(s, 'soft', 1.5, '#ffb86a', M, 0, 10.6, 0); });
    b.ring('lit', 15.5, 15.2, 18, 15.2, '#4d5f66'); b.ring('lit', 15.4, 14.4, 15.4, 15.8, '#6c838b'); b.around(16.8, 14, (s, M) => { b.box(s, 'lit', 0.8, 10, 0.8, '#4d5f66', M, 0, 10.2, 0); }); // the viaduct
    for (let k = 0; k < 4; k++) b.onTrack(16.7, 15.3, 11, k * 14.7, (s) => { b.box(s, 'lit', 14, 3.2, 2.3, '#c9ced2', null, 0, 1.8, 0); [-1, 1].forEach((e) => { for (let i = 0; i < 5; i++) b.box(s, 'glow', 2, 1.1, 0.1, '#ffe9b4', null, -5.4 + i * 2.7, 2.3, e * 1.18); }); b.box(s, 'lit', 14.05, 0.5, 2.4, '#c23b34', null, 0, 0.9, 0); b.box(s, 'lit', 12, 0.4, 1.7, '#8f969c', null, 0, 3.5, 0); if (!k) b.box(s, 'glow', 0.1, 0.5, 1.7, '#fff6d8', null, 7.05, 1.1, 0); });
  });

  /* Beckwith Park: a pitch among old trees, lamps along the paths, a glass house and a bandstand, blue evening light. */
  R.add({ id: 'beckwith', name: 'Beckwith Park', mood: 'Blue hour', flat: { bg: '#152a3e', turf: '#2f6b3a' } }, (b) => {
    b.look = { fog: [0x5f82a0, 90, 380], hemi: [0xb9d4f0, 0x2c4636, 0.8], key: [0xdcecff, 1.02], bloom: 0.48 };
    b.turf = { base: '#1f5a31', ramp: 0x1f5130, cut: 'rings' };
    b.sky({ top: '#132444', mid: '#3a5f8c', low: '#9fb9cc', ground: '#38564f', stars: 90, clouds: 18, cloudCol: 'rgba(190,210,235,A)', sun: [0.68, 0.45, 12, 'rgba(244,247,255,1)'] });
    b.ground('#3c6a45'); b.crowd('#2f4a3c', 0.5); stands(b, '#8a938c', 9.6, 5); b.ring('lit', 9.6, 5, 13, 5, '#a9a08c'); b.ring('lit', 13, 5, 60, 11, '#3f7a45'); b.ring('lit', 60, 11, 60, -1, '#3f7a45');
    const leaf = [['#3f7a3c', '#4d8c45', '#356a36'], ['#c98a35', '#d9a044', '#b87430'], ['#5a9148', '#6aa352', '#4a7f3e'], ['#b5533a', '#c76a48', '#a04632']];
    b.around(12.8, 3.2, (s, M) => { b.box(s, 'lit', 0.14, 1.7, 0.14, '#1f2a2c', M, 0, 5.8, 0); b.box(s, 'lit', 3.2, 0.12, 0.12, '#1f2a2c', M, 1.6, 6.5, 0); });
    b.around(11.4, 10.5, (s, M) => { b.box(s, 'lit', 0.2, 4.6, 0.2, '#1f2a2c', M, 0, 7.2, 0); b.box(s, 'glow', 0.7, 0.95, 0.7, '#ffe6b0', M, 0, 9.8, 0); b.cyl(s, 'lit', 0, 0.7, 0.6, 4, '#1f2a2c', M, 0, 10.6, 0); b.ball(s, 'soft', 2, '#ffc070', M, 0, 9.8, 0); });
    [[17.5, 6.4, 1.7, 5.7], [25, 7.4, 2.3, 7], [35, 8.6, 2.9, 8.2]].forEach(([o, st, sc, y], k) => b.around(o, st, (s, M, i) => { const N = b.moved(M, b.r(-1.4, 1.4), y - 0.2, b.r(-1.6, 1.6)); if (i % 7 === 3) { b.cyl(s, 'lit', 0, 1.7 * sc, 5.2 * sc, 7, '#2c5a40', N, 0, 3.4 * sc, 0); b.cyl(s, 'lit', 0.2 * sc, 0.25 * sc, 1.4 * sc, 5, '#4a3a2e', N, 0, 0.6 * sc, 0); } else b.tree(s, N, 0, 0, sc * b.r(0.85, 1.15), leaf[(i * 5 + k) % 4]); }));
    ['far', 'near'].forEach((s) => { const M = b.at(s, 0, 21, 5.4); b.cyl(s, 'lit', 5.4, 5.8, 1, 8, '#d9d2c0', M, 0, 0.5, 0); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.cyl(s, 'lit', 0.2, 0.2, 5, 6, '#f0ebdd', M, Math.cos(a) * 4.8, 3.5, Math.sin(a) * 4.8); } b.cyl(s, 'lit', 0.4, 6.2, 3, 8, '#3f7d78', M, 0, 7.5, 0); b.cyl(s, 'glow', 4.4, 4.4, 0.2, 8, '#ffdc9a', M, 0, 5.9, 0); }); // the bandstand
    ['blue', 'orange'].forEach((s) => { const M = b.at(s, 0, 25, 6); b.windows('gw', '#9fd2d6', ['#fff3c9', '#d9f5f2'], 0.6, { nx: 12, ny: 5, wide: 0.86, off: 'rgba(60,110,120,0.5)' }); b.tower(s, 'gw', 34, 7, 10, '#ffffff', M, 0, 0, 0, 14); b.arch(s, 'lit', 6.5, 0.5, '#eef3ee', M, 0, 7, 5.2, 0.9); b.add(s, 'lit', new b.T.CylinderGeometry(5.2, 5.2, 34, 14, 1, true, 0, Math.PI), '#a9d6d8', M, 0, 7, 0, 0, 0, Math.PI / 2); });
    for (let i = 0; i < 40; i++) { const a = b.r(0, 6.28), Q = b.r(200, 300), h = b.r(24, 66); b.box('all', 'lit', b.r(10, 22), h, 14, '#54708c', null, Math.cos(a) * Q, h / 2, Math.sin(a) * Q); }
  });

  /* Aquadome: under the sea in a glass dome - coral gardens, shoals of fish, light falling from the surface. */
  R.add({ id: 'aquadome', name: 'Aquadome', mood: 'Under the sea', flat: { bg: '#052f4a', turf: '#1c6b66' } }, (b) => {
    b.look = { fog: [0x0f6a8c, 80, 330], hemi: [0xa8ecff, 0x0c3f58, 0.86], key: [0xd4fbff, 1.04], bloom: 0.55 };
    b.turf = { base: '#19604f', ramp: 0x195648, cut: 'hex' };
    b.sky({ top: '#5fd6e6', mid: '#1b8fb0', low: '#0f5f86', ground: '#083b5a' });
    b.ground('#2b7a86'); b.crowd('#14506a', 0.45); stands(b, '#5fa3b0', 10, 5.4); b.ring('lit', 10, 5.4, 13, 5.4, '#7fc0c9'); b.ring('glow', 12.8, 5.5, 13.2, 5.9, '#6ff3ff'); b.ring('lit', 13, 5.4, 70, 3, '#c9b98a');
    const coral = ['#ff7a6b', '#ff9e5a', '#e85fa0', '#b06ee0', '#ffd06b', '#46d6b8'];
    [[17, 3.4, 1], [24, 4.4, 1.5], [33, 6, 2.2]].forEach(([o, st, k]) => b.around(o, st, (s, M, i) => { const N = b.moved(M, b.r(-1, 1), 4.8, b.r(-2, 2)), c = b.pick(coral), t = i % 4; if (t === 0) for (let j = 0; j < 6; j++) { const a = b.r(-0.6, 0.6), h = b.r(2, 4.6) * k; b.cyl(s, 'lit', 0.16 * k, 0.32 * k, h, 5, c, N, a * 2 * k, h / 2, b.r(-0.8, 0.8), 0, 0, -a); } else if (t === 1) { b.ball(s, 'lit', b.r(1.2, 2.1) * k, c, N, 0, 0.8, 0, 0.7); } else if (t === 2) for (let j = 0; j < 4; j++) { const h = b.r(5, 10) * k; b.box(s, 'lit', 0.45 * k, h, 0.12, b.pick(['#2f9a62', '#3fb36f', '#257a58']), N, j * 0.9 - 1.4, h / 2, b.r(-0.5, 0.5), 0, b.r(0, 3), b.r(-0.12, 0.12)); } else { const g = new b.T.CylinderGeometry(2.2 * k, 0.4 * k, 1.8 * k, 9, 1, true); b.add(s, 'lit', g, c, N, 0, 0.9 * k, 0); b.ball(s, 'glow', 0.5 * k, '#c8fff6', N, 0, 1.5 * k, 0); } }));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI, g = new b.T.TorusGeometry(1, 0.008, 4, 40, Math.PI); g.scale(82, 62, 82); b.add('all', 'lit', g, '#bfe9ee', null, 0, 3, 0, 0, a, 0); } // the ribs of the dome
    [[0.62, 40], [0.9, 21]].forEach(([k, y]) => { const g = new b.T.TorusGeometry(82 * Math.sqrt(1 - Math.pow((y) / 62, 2)), 0.6, 4, 60); b.add('all', 'lit', g, '#bfe9ee', null, 0, y + 3, 0, Math.PI / 2); });
    const fish = (n, c, r0, y0) => { const T = b.T, G = new T.Group(), g = new T.ConeGeometry(0.55, 2.4, 5), m = new T.MeshLambertMaterial({ color: new T.Color(c).convertSRGBToLinear() }); g.rotateZ(-Math.PI / 2); g.scale(1, 1, 0.45); for (let i = 0; i < n; i++) { const a = b.r(0, 0.9), q = new T.Mesh(g, m); q.position.set(Math.cos(a) * (r0 + b.r(-5, 5)), y0 + b.r(-3, 3), Math.sin(a) * (r0 + b.r(-5, 5)) * 0.86); q.rotation.y = -a + Math.PI / 2; G.add(q); } b.group.add(G); const o = b.r(0, 6.3); G.rotation.y = o; return G; };
    [[9, '#ffc857', 86, 17, 0.05], [9, '#ff7a6b', 92, 24, -0.04], [8, '#d6f4ff', 98, 13, 0.035]].forEach(([n, c, q, y, sp]) => { const G = fish(n, c, q, y), o = G.rotation.y; if (sp > 0) G.children.forEach((x) => (x.rotation.y += Math.PI)); b.anim.push((t) => { G.rotation.y = o + t * sp; }); });
    b.around(27, 34, (s, M) => { const N = b.moved(M, 0, b.r(17, 26), 0); b.add(s, 'glow', new b.T.SphereGeometry(2.4, 10, 5, 0, 6.3, 0, 1.6), '#d99cff', N); for (let j = 0; j < 5; j++) b.box(s, 'lit', 0.12, 5, 0.12, '#e7c6ff', N, j - 2, -2.5, 0, 0.1 * (j - 2)); b.ball(s, 'soft', 4, '#b06ee0', N, 0, 0, 0); });
    b.peaks(26, 130, 230, 18, 58, ['#1d6a80', '#247a8c', '#185a72'], 0);
    for (let i = 0; i < 7; i++) b.beam(b.r(-90, 90), 90, b.r(-110, -40), 96, 16, '#4fb8c8', Math.PI + b.r(-0.2, 0.2), b.r(-0.3, 0.3), 0.1);
  });

  /* Salty Shores: right on the beach - striped huts, palms, sails on a turquoise sea, a lighthouse, high noon. */
  R.add({ id: 'salty', name: 'Salty Shores', mood: 'High noon', flat: { bg: '#1f6f8c', turf: '#3c8a45' } }, (b) => {
    b.look = { fog: [0xb7e2ec, 190, 640], hemi: [0xe4f6ff, 0x8a7a58, 0.9], key: [0xfff6df, 1.26], bloom: 0.28 };
    b.turf = { base: '#2a7236', ramp: 0x2b6633, cut: 'bands' };
    b.sky({ top: '#1f7fc4', mid: '#5cb8e4', low: '#c4ebf2', ground: '#2fa3b8', sun: [0.72, 0.62, 16, 'rgba(255,252,235,1)'], clouds: 22 });
    b.ground('#25a0b8', -1.6); b.crowd('#e6d3a4', 1); stands(b, '#d9c79c', 9.6, 5); b.ring('lit', 9.6, 5, 27, 4.6, '#e9d5a2'); b.ring('lit', 27, 4.6, 46, -1.4, '#dcc48c'); b.ring('lit', 43.5, -1.1, 48, -1.35, '#e8fbfb');
    const paint = ['#e8564a', '#2f8fd0', '#f2b43a', '#38ad86', '#ee8fb0'];
    b.around(14.5, 8.2, (s, M, i) => { const N = b.moved(M, 0, 4.8, b.r(-0.6, 0.6)), c = paint[i % 5]; if (i % 3 === 1) { b.palm(s, N, 0, 0, b.r(1.5, 2)); return; } for (let k = 0; k < 6; k++) b.box(s, 'lit', 0.8, 4.2, 4, k % 2 ? '#f7f4ea' : c, N, -2 + k * 0.8, 2.1, 0); b.box(s, 'lit', 1.6, 2.8, 0.2, '#5a4634', N, 0, 1.4, 2.05); [-1, 1].forEach((e) => b.box(s, 'lit', 3.4, 0.3, 4.9, c, N, e * 1.35, 5.2, 0, 0, 0, -e * 0.62)); });
    b.around(12, 6.6, (s, M, i) => { const N = b.moved(M, 0, 4.9, 0), c = paint[(i * 3) % 5]; b.cyl(s, 'lit', 0.07, 0.07, 3, 4, '#f4f1e6', N, 0, 1.5, 0); b.cyl(s, 'lit', 0.05, 1.9, 0.9, 8, c, N, 0, 3.2, 0); });
    b.around(23, 12, (s, M) => b.palm(s, b.moved(M, 0, 4.6, 0), 0, 0, b.r(2, 2.7)));
    ALL.forEach((s) => row(b, s, 64, 3, 5, 22, (M, w, i) => { const N = b.moved(M, 0, 0, -b.r(0, 26)); b.box(s, 'lit', 8, 1.6, 2.6, '#f4f1e6', N, 0, -0.4, 0); b.box(s, 'lit', 0.2, 13, 0.2, '#7a5c3c', N, 0, 6, 0); const g = new b.T.BufferGeometry(); g.setAttribute('position', new b.T.Float32BufferAttribute([0.3, 1.4, 0, 5, 1.4, 0, 0.3, 12, 0, -0.3, 1.4, 0, -0.3, 10.5, 0, -3.6, 1.4, 0], 3)); g.computeVertexNormals(); b.add(s, 'glow', g, i % 2 ? '#e9eef0' : '#f0b8a8', N); }));
    ['far', 'near'].forEach((s) => { const M = b.at(s, s === 'far' ? 52 : -52, 40, 0); b.cyl(s, 'lit', 9, 12, 5, 9, '#8f8778', M, 0, 0, 0); for (let k = 0; k < 6; k++) b.cyl(s, 'lit', 2.9 - k * 0.16, 3.06 - k * 0.16, 4.6, 12, k % 2 ? '#f7f4ea' : '#d8433a', M, 0, 4.6 + k * 4.6, 0); b.cyl(s, 'glow', 1.6, 1.6, 2.4, 10, '#fff2b8', M, 0, 31, 0); b.cyl(s, 'lit', 0, 2.3, 2.2, 10, '#d8433a', M, 0, 33.4, 0); });
    b.peaks(9, 210, 300, 24, 62, ['#5f9f8a', '#6fae98', '#7fbaa8'], -3);
  });

  /* Starbase ARC: the landing deck of a station in orbit - a ringed planet over the rim, cyan light, endless stars. */
  R.add({ id: 'starbase', name: 'Starbase ARC', mood: 'In orbit', flat: { bg: '#090d22', turf: '#1f5a5c' } }, (b) => {
    b.look = { fog: [0x0a0f26, 190, 700], hemi: [0xbfd8ff, 0x1d2a48, 0.78], key: [0xf2f6ff, 1.16], bloom: 0.58 };
    b.turf = { base: '#1c5450', ramp: 0x1c4c4a, cut: 'grid' };
    b.sky({ top: '#02030a', mid: '#070a1e', low: '#141a44', ground: '#05060f', stars: 1100, clouds: 16, cloudCol: 'rgba(120,80,220,A)' });
    b.crowd('#18233f', 0.35); const hull = '#aeb9cc', dark = '#48546f', cy = '#5ff0ff', am = '#ffb45a';
    stands(b, dark, 10, 5.4); b.ring('lit', 10, 5.4, 24, 5.4, '#66738f'); b.ring('lit', 24, 5.4, 30, -14, dark); b.ring('lit', 30, -14, 0, -20, '#2a3350'); b.ring('glow', 10.2, 5.5, 10.7, 5.5, cy); b.ring('glow', 23.8, 5.5, 24, 6.3, am);
    b.around(13, 7.4, (s, M, i) => { const N = b.moved(M, 0, 5.4, -1); b.box(s, 'lit', 6, 4.6, 5, i % 3 ? hull : dark, N, 0, 2.3, 0); b.box(s, 'lit', 6.4, 0.6, 5.4, '#d6deea', N, 0, 4.8, 0); b.box(s, 'glow', 4.4, 0.5, 0.1, i % 4 === 1 ? am : cy, N, 0, 3.3, 2.56); b.box(s, 'lit', 1.6, 2, 0.2, '#2a3350', N, 0, 1.2, 2.55); if (i % 2) { b.cyl(s, 'lit', 1.3, 1.3, 3.4, 9, hull, N, 1, 6.6, -0.6); b.ball(s, 'lit', 1.3, '#8fa8c8', N, 1, 8.3, -0.6, 0.7); } else { b.box(s, 'lit', 0.2, 6, 0.2, '#d6deea', N, -1.6, 8, 0); b.ball(s, 'glow', 0.3, '#ff5a5a', N, -1.6, 11.1, 0); } });
    b.around(20, 33, (s, M) => { const N = b.moved(M, 0, 5.4, 0); for (let k = 0; k < 7; k++) { const a = k * 0.2, z = Math.sin(a) * 30, y = 3 + (1 - Math.cos(a)) * 0 + k * 6; b.box(s, 'lit', 1.6 - k * 0.12, 6.6, 1.8, k % 2 ? hull : '#cfd8e6', N, 0, y, -8 + Math.pow(k, 1.7) * 0.9, 0.12 * k); } b.box(s, 'glow', 0.5, 38, 0.2, cy, N, 0, 20, -5.4, 0.16); }); // the arms over the deck
    ['far', 'near'].forEach((s) => [-46, 46].forEach((u) => { const M = b.at(s, u, 44, -10); b.cyl(s, 'lit', 5, 7, 40, 12, hull, M, 0, 20, 0); for (let k = 0; k < 4; k++) b.cyl(s, 'glow', 5.9 - k * 0.45, 5.9 - k * 0.45, 0.6, 12, k % 2 ? am : cy, M, 0, 10 + k * 9, 0); b.ball(s, 'lit', 7, '#cfd8e6', M, 0, 43, 0, 0.6); [-1, 1].forEach((e) => { b.box(s, 'lit', 22, 0.3, 8, '#24408f', M, e * 19, 30, 0, 0.5); b.box(s, 'lit', 9, 0.6, 0.6, hull, M, e * 7, 30, 0); }); }));
    { const T = b.T, tex = b.H.canvasTex(T, 512, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); ['#d9925c', '#f0c088', '#b8683f', '#e8ae78', '#8f4a38', '#dc9a68'].forEach((c, i) => q.addColorStop(i / 5, c)); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${b.r(0, 1) < 0.5 ? '255,235,205' : '90,40,30'},0.12)`; g.fillRect(0, b.r(0, h), w, b.r(1, 7)); } }), m = new T.Mesh(new T.SphereGeometry(62, 36, 22), new T.MeshLambertMaterial({ map: tex, fog: false })), P = new T.Group(); P.add(m);
      [[74, 88, '#e8c9a0', 0.55], [91, 104, '#b98f6c', 0.4]].forEach(([a, c, k, o]) => { const q = new T.Mesh(new T.RingGeometry(a, c, 60), new T.MeshBasicMaterial({ color: new T.Color(k).convertSRGBToLinear(), side: T.DoubleSide, transparent: true, opacity: o, fog: false, depthWrite: false })); q.rotation.x = 1.35; q.rotation.y = 0.25; P.add(q); }); P.position.set(-70, 58, -330); b.group.add(P); b.anim.push((t) => { m.rotation.y = t * 0.01; }); }
  });

  /* Deadeye Canyon: a frontier town between red mesas - wooden fronts, a water tower, cactus, low sun. */
  R.add({ id: 'deadeye', name: 'Deadeye Canyon', mood: 'Desert sun', flat: { bg: '#5a2c1c', turf: '#6b7a34' } }, (b) => {
    b.look = { fog: [0xeab88a, 150, 520], hemi: [0xffe6c8, 0x8a4f34, 0.92], key: [0xffe4b8, 1.24], bloom: 0.32 };
    b.turf = { base: '#5c6b28', ramp: 0x586026, cut: 'diag' };
    b.sky({ top: '#3f86b8', mid: '#93b9c4', low: '#f6d3a0', ground: '#c07a4c', sun: [0.3, 0.28, 18, 'rgba(255,244,212,1)'], clouds: 9 });
    b.ground('#bd7446'); b.crowd('#8a5a3a', 0.9); stands(b, '#a8835e', 10, 5.4); b.ring('lit', 10, 5.4, 62, 4.6, '#cc8450'); b.ring('lit', 62, 4.6, 64, -1, '#cc8450');
    const wood = ['#8a5a38', '#a06a40', '#74492e', '#b07c50', '#6f7f7a', '#a8493a'], NAMES = ['SALOON', 'BANK', 'SHERIFF', 'HOTEL', 'STORE', 'STABLES', 'TELEGRAPH', 'BARBER'];
    b.mat('names', b.H.canvasTex(b.T, 1024, 512, (g, w, h) => NAMES.forEach((t, i) => { const x = (i % 2) * 512, y = Math.floor(i / 2) * 128; g.fillStyle = ['#3a2418', '#f0e0bd'][i % 2]; g.fillRect(x, y, 512, 128); g.strokeStyle = '#b8863a'; g.lineWidth = 10; g.strokeRect(x + 8, y + 8, 496, 112); g.fillStyle = ['#f2d79a', '#5a2f1c'][i % 2]; g.font = '900 78px "Rye", Rockwell, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 256, y + 68); })));
    let n = 0; const sign = (s, M, w, y, z) => { const g = new b.T.PlaneGeometry(w, w / 4), U = g.attributes.uv, i = n++ % 8; for (let k = 0; k < 4; k++) U.setXY(k, ((i % 2) + U.getX(k)) / 2, 1 - (Math.floor(i / 2) + 1 - U.getY(k)) / 4); b.add(s, 'names', g, '#ffffff', M, 0, y, z); };
    ALL.forEach((s) => row(b, s, 18, 8, 13, 1.6, (M, w, i) => { const h = b.r(7, 11), c = wood[(i * 5) % 6], N = b.moved(M, 0, 5, 0); b.box(s, 'lit', w, h, 9, c, N, 0, h / 2, -3); b.box(s, 'lit', w + 0.6, 4, 0.5, c, N, 0, h + 1, 1.6); b.box(s, 'lit', w + 1, 0.5, 0.9, '#e6d0a4', N, 0, h + 3.1, 1.6); if (i % 2) b.box(s, 'lit', w * 0.5, 1.6, 0.5, c, N, 0, h + 3.8, 1.6); sign(s, N, w * 0.72, h + 0.9, 1.92);
      b.box(s, 'lit', w + 0.6, 0.25, 3.4, '#5e3c26', N, 0, 4.4, 3.2, 0.12); [-1, 0, 1].forEach((e) => b.box(s, 'lit', 0.3, 4.4, 0.3, '#e6d0a4', N, e * w * 0.46, 2.2, 4.7)); [-1, 1].forEach((e) => { b.box(s, 'glow', 1.6, 1.9, 0.1, '#ffdf9a', N, e * w * 0.28, 2.6, 1.56); if (h > 8.4) b.box(s, 'lit', 1.5, 2, 0.1, '#3a2a22', N, e * w * 0.26, 6.6, 1.56); }); b.box(s, 'lit', 1.7, 3, 0.12, '#3a2418', N, 0, 1.5, 1.57); }));
    b.around(12.6, 13, (s, M, i) => { const N = b.moved(M, 0, 5.2, 0); if (i % 2) { b.cyl(s, 'lit', 0.5, 0.55, 4.6, 7, '#4f8a4a', N, 0, 2.3, 0); [[-1, 1.8], [1, 2.6]].forEach(([e, y]) => { b.cyl(s, 'lit', 0.32, 0.32, 1.3, 6, '#4f8a4a', N, e * 0.8, y, 0, 0, 0, Math.PI / 2); b.cyl(s, 'lit', 0.32, 0.32, 1.7, 6, '#4f8a4a', N, e * 1.4, y + 0.8, 0); }); } else { b.cyl(s, 'lit', 0.8, 0.8, 1.8, 9, '#7a4a2a', N, 0, 0.9, 0); b.cyl(s, 'lit', 0.8, 0.8, 1.8, 9, '#8f5a34', N, 1.8, 0.9, 0.2); } });
    ['far', 'near'].forEach((s) => { const M = b.at(s, 38, 32, 4.6); b.cyl(s, 'lit', 4.6, 4.6, 8, 14, '#8a5a38', M, 0, 19, 0); b.cyl(s, 'lit', 0, 5.2, 3.4, 14, '#5e3c26', M, 0, 24.7, 0); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => b.box(s, 'lit', 0.6, 15.4, 0.6, '#74492e', M, x * 3.2, 7.7, z * 3.2)); });
    const LAYER = ['#8f3f26', '#b5532f', '#c96a3c', '#a84a2c', '#d98a55', '#b5532f', '#dc8f58', '#c4673a', '#e0a06a', '#a84a2c'], rock = new b.T.Color();
    const mesa = (a, q, r, h) => { // a table mountain: scree at the foot, then worn layers one on the other
      const N = b.H.small ? 14 : 24, K = 11, ph = a * 7, R = (i, k) => { const t = k / K, w = (i / N) * 6.283, foot = t < 0.3 ? (0.3 - t) * 1.5 : 0; return r * (0.8 + foot + 0.09 * Math.sin(w * 3 + ph) + 0.055 * Math.sin(w * 7 + ph * 2) + 0.035 * Math.sin(w * 13 + k) + (k % 2 ? 0.035 : 0)); }, pos = [], at = (i, k) => { const w = (i / N) * 6.283, d = R(i % N, k); return [Math.cos(w) * d, (h * k) / K, Math.sin(w) * d]; };
      for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) { const A = at(i, k), B = at(i + 1, k), C = at(i + 1, k + 1), D = at(i, k + 1); pos.push(...A, ...C, ...B, ...A, ...D, ...C); if (k === K - 1) pos.push(...D, 0, h + 0.6, 0, ...C); }
      const g = new b.T.BufferGeometry(); g.setAttribute('position', new b.T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); let n = 0, c = ''; b.add('all', 'lit', g, () => { if (n % 3 === 0) { const y = (pos[n * 3 + 1] + pos[n * 3 + 4] + pos[n * 3 + 7]) / 3; rock.set(LAYER[Math.min(9, Math.floor((y / h) * 10))]).multiplyScalar(0.92 + 0.14 * Math.abs(Math.sin(n * 1.7))); c = '#' + rock.getHexString(); } n++; return c; }, null, Math.cos(a) * q, 0, Math.sin(a) * q); };
    for (let i = 0; i < 22; i++) mesa((i / 22) * 6.283 + b.r(-0.1, 0.1), b.r(120, 230), b.r(12, 30), b.r(34, 82));
  });

  /* Farmstead: golden fields on a summer day - red barns, silos, turning windmills, hay. */
  R.add({ id: 'farmstead', name: 'Farmstead', mood: 'Summer day', flat: { bg: '#4d5a24', turf: '#3f8a3a' } }, (b) => {
    b.look = { fog: [0xd2e2d8, 180, 620], hemi: [0xeaf6ff, 0x8a7a3a, 0.95], key: [0xfff3cf, 1.26], bloom: 0.28 };
    b.turf = { base: '#2f7028', ramp: 0x2f6429, cut: 'bands' };
    b.sky({ top: '#3f8fd2', mid: '#86c0e6', low: '#dfeedd', ground: '#a9a14e', sun: [0.35, 0.5, 15, 'rgba(255,250,224,1)'], clouds: 34 });
    b.ground('#c2a648'); b.crowd('#8a6a42', 1); stands(b, '#a98d64', 9.4, 5); b.ring('lit', 9.4, 5, 15, 5, '#6f9a45'); b.ring('lit', 15, 5, 40, 5.4, '#d9b84e'); b.ring('lit', 40, 5.4, 66, 6.2, '#8fae4a'); b.ring('lit', 66, 6.2, 66, -1, '#8fae4a');
    b.around(11, 4, (s, M) => { b.box(s, 'lit', 0.35, 2.2, 0.35, '#f2ece0', M, 0, 6, 0); b.box(s, 'lit', 4, 0.3, 0.15, '#f2ece0', M, 2, 6.7, 0); b.box(s, 'lit', 4, 0.3, 0.15, '#f2ece0', M, 2, 5.9, 0); });
    [16.5, 18.5, 20.5].forEach((o, k) => b.around(o, 2.1, (s, M, i) => { const h = b.r(2, 3); b.cyl(s, 'lit', 0.02, 0.42, h, 4, (i + k) % 3 ? '#c9d05a' : '#a9b848', M, b.r(-0.4, 0.4), 5 + h / 2, 0); }));
    const barn = (s, u, dist, w, k) => { const M = b.at(s, u, dist, 5.2), red = '#b5362c', wh = '#f4efe4', h = 7 * k; b.box(s, 'lit', w, h, 14 * k, red, M, 0, h / 2, 0); for (let i = 0; i < 9; i++) b.box(s, 'lit', 0.12, h, 0.1, '#8f2a24', M, -w / 2 + (w * (i + 0.5)) / 9, h / 2, 7.05 * k);
      const g = new b.T.BufferGeometry(), W = w / 2, z = 7 * k, H = h; g.setAttribute('position', new b.T.Float32BufferAttribute([-W, H, z, W, H, z, W * 0.62, H + 4 * k, z, -W, H, z, W * 0.62, H + 4 * k, z, -W * 0.62, H + 4 * k, z, -W * 0.62, H + 4 * k, z, W * 0.62, H + 4 * k, z, 0, H + 6 * k, z], 3)); g.computeVertexNormals(); b.add(s, 'lit', g, red, M);
      [-1, 1].forEach((e) => { b.box(s, 'lit', Math.hypot(W * 0.38, 4 * k) + 0.8, 0.5, 15 * k, '#5b6470', M, e * W * 0.81, H + 2 * k, 0, 0, 0, -e * Math.atan2(4 * k, W * 0.38)); b.box(s, 'lit', Math.hypot(W * 0.62, 2 * k) + 0.5, 0.5, 15 * k, '#6b7480', M, e * W * 0.31, H + 5 * k, 0, 0, 0, -e * Math.atan2(2 * k, W * 0.62)); });
      b.box(s, 'lit', w * 0.42, h * 0.72, 0.2, wh, M, 0, h * 0.36, 7.1 * k); b.box(s, 'lit', w * 0.37, h * 0.64, 0.2, '#9c2f27', M, 0, h * 0.35, 7.2 * k); [-1, 1].forEach((e) => b.box(s, 'lit', 0.35, h * 0.8, 0.1, wh, M, 0, h * 0.36, 7.35 * k, 0, 0, e * 0.6)); b.box(s, 'lit', 2.4 * k, 2 * k, 0.2, wh, M, 0, H + 1.9 * k, 7.1 * k); b.box(s, 'lit', 1.9 * k, 1.5 * k, 0.2, '#3a2a22', M, 0, H + 1.9 * k, 7.2 * k); };
    const silo = (s, u, dist, h) => { const M = b.at(s, u, dist, 5.2); b.cyl(s, 'lit', 3, 3, h, 14, '#cfd6da', M, 0, h / 2, 0); for (let k = 1; k < 5; k++) b.cyl(s, 'lit', 3.08, 3.08, 0.3, 14, '#9aa5ac', M, 0, (h * k) / 5, 0); b.ball(s, 'lit', 3, '#a9343a', M, 0, h, 0, 0.7); };
    const mill = (s, u, dist, h) => { const M = b.at(s, u, dist, 5.2), T = b.T, G = new T.Group(); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => b.box(s, 'lit', 0.25, h, 0.25, '#e4e8ea', M, x * 1.1, h / 2, z * 1.1, -z * 0.09, 0, x * 0.09)); const m = new T.MeshLambertMaterial({ color: 0xb8c4cc, side: T.DoubleSide }), g = new T.BoxGeometry(0.9, 3.4, 0.1); g.translate(0, 2.4, 0); for (let i = 0; i < 10; i++) { const q = new T.Mesh(g, m); q.rotation.z = (i / 10) * Math.PI * 2; q.rotation.y = 0.25; G.add(q); } const H = new T.Group(); H.applyMatrix4(b.moved(M, 0, h + 0.4, 1.6)); H.add(G); b.sides[s].add(H); const sp = b.r(0.6, 1.1); b.anim.push((t) => { G.rotation.z = t * sp; }); };
    ['far', 'near'].forEach((s) => { barn(s, -20, 30, 20, 1.15); silo(s, -5.5, 29, 15); silo(s, 1.4, 31, 18); barn(s, 45, 32, 15, 0.95); mill(s, 20, 24, 15); mill(s, -54, 26, 17); }); ['blue', 'orange'].forEach((s) => { barn(s, 14, 28, 18, 1.05); silo(s, -0.5, 28, 16); mill(s, -22, 24, 16); });
    b.around(26, 11, (s, M, i) => { if (i % 3 === 1) return; const N = b.moved(M, b.r(-2, 2), 5.3, b.r(-3, 3)); b.cyl(s, 'lit', 1.5, 1.5, 2.4, 12, '#e2c35c', N, 0, 1.5, 0, Math.PI / 2, 0, b.r(-0.5, 0.5)); });
    b.around(52, 11, (s, M) => b.tree(s, b.moved(M, b.r(-3, 3), 5.6, b.r(-4, 4)), 0, 0, b.r(2, 3), ['#4f8a3c', '#5f9c46', '#437a36']));
    b.peaks(26, 200, 320, 14, 40, ['#8fae62', '#9cba74', '#a9c48a'], -4);
  });

  /* Estadio Vida: a fiesta at night - painted stands, strings of paper flags, marigold arches, candles and fireworks colours. */
  R.add({ id: 'estadio', name: 'Estadio Vida', mood: 'Fiesta night', flat: { bg: '#341248', turf: '#2c6a4c' } }, (b) => {
    b.look = { fog: [0x3a1558, 140, 460], hemi: [0xffd2ea, 0x3a1f52, 0.86], key: [0xffe6d2, 1.08], bloom: 0.5 };
    b.turf = { base: '#215f3a', ramp: 0x215338, cut: 'diamonds' };
    b.sky({ top: '#0d0a2c', mid: '#3a1660', low: '#b0407c', ground: '#2a1040', stars: 380, clouds: 8, cloudCol: 'rgba(255,120,190,A)', sun: [0.28, 0.4, 12, 'rgba(255,240,214,1)'] });
    b.ground('#2c163c'); b.crowd('#5a1f5c', 0.55); stands(b, '#e0567a', 12, 6.8);
    const hot = ['#ff4f8b', '#ffb02e', '#19c4b4', '#8f5bff', '#ff6b3d', '#4fc3ff'], gold = '#ffb02e';
    b.ring('lit', 12, 6.8, 12, 12.6, (i) => ['#e0457c', '#f0932b', '#16a99b', '#7b4be0'][Math.floor(i / 2) % 4]); b.ring('lit', 11.8, 12.2, 11.8, 13, gold); b.ring('lit', 12, 12.6, 16, 12.6, '#8a3f7c');
    b.around(11.7, 7.8, (s, M, i) => { b.arch(s, 'lit', 2.3, 0.3, gold, M, 0, 8.8, 0.2); b.box(s, 'glow', 3.2, 2.6, 0.1, ['#ffd58a', '#ffc2dd', '#b9fff2'][i % 3], M, 0, 8.2, 0.12); b.ball(s, 'lit', 0.55, ['#ff8f1f', '#ff5aa0'][i % 2], M, 0, 11.4, 0.4); [-1, 1].forEach((e) => b.ball(s, 'lit', 0.45, '#ff8f1f', M, e * 2.3, 9.4, 0.4)); });
    b.tier(15, 12.6, 34, 27.6); b.ring('glow', 34, 27.6, 34, 28.6, (i) => hot[i % 6]); b.ring('lit', 34, 28.6, 34, 34, '#5a2468');
    // paper flags on strings, two rows of them
    [[10.6, 17.6, 1.25], [18, 24, 1.5]].forEach(([o, y, k], q) => b.around(o, 1.9 * k, (s, M, i) => { const sag = Math.pow(((i % 10) - 4.5) / 4.5, 2) * 2.2; b.box(s, 'glow', 1.35 * k, 1.15 * k, 0.05, hot[(i + q) % 6], M, 0, y + sag - 2, 0); b.box(s, 'lit', 1.95 * k, 0.07, 0.07, '#f4e6d0', M, 0, y + sag - 2 + 0.62 * k, 0); if (i % 10 === 0) b.cyl(s, 'lit', 0.16, 0.2, y - 6, 5, '#d9a06a', M, 0, 6 + (y - 6) / 2, 0); }));
    // a painted church front with towers on the long sides, sugar skulls at the ends
    ['far', 'near'].forEach((s) => { const M = b.at(s, 0, 13.5, 6), pk = '#f06a9a', cr = '#ffe3b8'; b.box(s, 'lit', 22, 17, 5, pk, M, 0, 8.5, -1); [-1, 1].forEach((e) => { b.box(s, 'lit', 6, 25, 6, '#19b3a6', M, e * 13, 12.5, 0); b.box(s, 'lit', 6.8, 0.9, 6.8, cr, M, e * 13, 25, 0); b.arch(s, 'glow', 1.5, 0.35, '#ffd58a', M, e * 13, 20, 3.1); b.box(s, 'glow', 2.4, 3.4, 0.1, '#ffd58a', M, e * 13, 18.4, 3.06); b.cyl(s, 'lit', 0.2, 3.4, 5, 8, gold, M, e * 13, 28, 0); }); b.arch(s, 'lit', 4.2, 0.7, cr, M, 0, 6, 1.7); b.box(s, 'glow', 6.8, 6, 0.1, '#ffb45a', M, 0, 3.4, 1.56); b.add(s, 'glow', new b.T.CircleGeometry(2.3, 12), '#8fe9ff', M, 0, 14, 1.6); b.add(s, 'lit', new b.T.TorusGeometry(2.6, 0.45, 5, 16), cr, M, 0, 14, 1.6); b.arch(s, 'lit', 6, 1, cr, M, 0, 17, 0.8, 0.8); });
    ['blue', 'orange'].forEach((s) => { const M = b.at(s, 0, 14, 8), w = '#f7f0e4', k = 5.4; b.ball(s, 'lit', k, w, M, 0, 7.5, 0, 0.95); b.box(s, 'lit', k * 1.15, 3, k, w, M, 0, 2.4, 1.4); [-1, 1].forEach((e) => { b.add(s, 'lit', new b.T.CircleGeometry(1.5, 12), '#2a1040', M, e * 2.05, 7.4, k * 0.98); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; b.ball(s, 'lit', 0.42, i % 2 ? '#ff4f8b' : '#19c4b4', M, e * 2.05 + Math.cos(a) * 1.75, 7.4 + Math.sin(a) * 1.75, k * 0.95); } b.ball(s, 'glow', 0.5, '#ffb02e', M, e * 2.05, 7.4, k); }); b.cyl(s, 'lit', 0, 0.7, 1.1, 4, '#2a1040', M, 0, 5, k * 0.96); for (let i = 0; i < 7; i++) b.box(s, 'lit', 0.12, 1.7, 0.1, '#2a1040', M, -2.1 + i * 0.7, 2.6, 4.2); for (let i = 0; i < 9; i++) { const a = 0.35 + (i / 8) * 2.44; b.ball(s, 'lit', 1.15, ['#ff8f1f', '#ff4f8b', '#ffd23f'][i % 3], M, Math.cos(a) * 5, 8.4 + Math.sin(a) * 4.6, 1.6); } });
    b.peaks(24, 220, 320, 26, 74, ['#4a2068', '#582a78', '#3f1a5c']);
    [[-90, -80, '#ff4f8b'], [90, -80, '#19c4b4'], [-105, 45, '#ffb02e'], [105, 45, '#8f5bff']].forEach(([x, z, c], i) => b.beam(x, 26, z, 170, 10, c, z < 0 ? -0.25 : 0.2, x < 0 ? 0.4 : -0.4, 0.2 + i * 0.04));
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* What only one arena has: landmarks and things that move. Fixed parts join the meshes the arena already has, so they cost next to
 * nothing to draw; each moving thing is one small group. */
(function (global) {
  'use strict';
  const R = global.RLStadiums; if (!R) return; const X = R.EXTRA, LONG = ['far', 'near'], ENDS = ['blue', 'orange'], SK = ['#e8c09c', '#c78f68', '#8d5f42', '#5f3d2a'];
  const words = (b) => (b.H.theme && b.H.theme.name) || 'RLCS';
  /** A video screen on two legs in the corners of the ground (what: a material with a picture). */
  const cornerScreens = (b, dist, y, w, h, what, frame) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([x, z]) => { const M = new b.T.Matrix4().makeRotationY(Math.atan2(-x * 60, -z * 41)).setPosition(x * (52 + dist * 0.72), 0, z * (33 + dist * 0.72)), s = z > 0 ? 'near' : 'far'; b.box(s, 'lit', w + 1.2, h + 1.2, 1, frame, M, 0, y, -0.6); b.add(s, what, new b.T.PlaneGeometry(w, h), '#ffffff', M, 0, y, 0); [-1, 1].forEach((e) => b.box(s, 'lit', 0.7, 9, 0.7, frame, M, e * w * 0.32, y - h / 2 - 4, -0.7)); });
  /** The camera on wires over the pitch. */
  const wireCam = (b, y, top) => { const T = b.T, C = [[-54, top, -36], [54, top, -36], [-54, top, 36], [54, top, 36]], g = new T.BufferGeometry(), P = new Float32Array(24); g.setAttribute('position', new T.BufferAttribute(P, 3)); const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x9aa4b4, transparent: true, opacity: 0.55 })); l.frustumCulled = false; b.group.add(l);
    b.mover((s) => { b.box(s, 'lit', 1.5, 0.35, 1.5, '#20242e'); b.ball(s, 'lit', 0.55, '#30364a', null, 0, -0.6, 0); b.cyl(s, 'lit', 0.2, 0.26, 0.5, 8, '#0c0e14', null, 0, -0.8, 0.45, 1.1); b.box(s, 'glow', 0.16, 0.16, 0.1, '#ff3b30', null, 0.5, -0.05, 0.78); }, (G, t) => { G.position.set(Math.sin(t * 0.11) * 34, y + Math.sin(t * 0.23) * 1.2, Math.sin(t * 0.17 + 1) * 17); G.rotation.y = t * 0.1; C.forEach((c, i) => { P.set(c, i * 6); P[i * 6 + 3] = G.position.x; P[i * 6 + 4] = G.position.y + 0.2; P[i * 6 + 5] = G.position.z; }); g.attributes.position.needsUpdate = true; }); };
  const cow = (b, s, M, x, y, z, a, col) => { b.box(s, 'lit', 2.2, 1.1, 0.95, col, M, x, y + 1.3, z, 0, a); [[-0.8, -0.3], [0.8, -0.3], [-0.8, 0.3], [0.8, 0.3]].forEach(([p, q]) => b.box(s, 'lit', 0.24, 0.9, 0.24, '#2c2620', M, x + Math.cos(a) * p + Math.sin(a) * q, y + 0.4, z - Math.sin(a) * p + Math.cos(a) * q)); b.box(s, 'lit', 0.75, 0.65, 0.6, '#f3ece0', M, x + Math.cos(a) * 1.4, y + 1.75, z - Math.sin(a) * 1.4, 0, a); b.box(s, 'lit', 0.9, 0.6, 1, '#2a2523', M, x + Math.cos(a) * 0.3, y + 1.5, z - Math.sin(a) * 0.3, 0, a); };

  /* Mannfield: the airship over the ground, a flock of pigeons, screens in the corners, the wire camera, lamps on the masts. */
  X.mannfield = (b) => {
    b.airship(120, 105, 74, 260, 0.9, '#1f4f8f', '#f1f3f5', words(b)); b.flock(16, '#5d6672', { r: 60, y: 52, size: 1.1, round: 46 });
    b.sign('cs', 'MATCHDAY', '#c8313a', '#ffffff', 13, 6); cornerScreens(b, 22, 22, 13, 6, 'cs', '#e8ecf1'); wireCam(b, 27, 39);
    b.around(45.2, 34, (s, M) => { b.box(s, 'lit', 7, 4.4, 0.5, '#e8ecf1', M, 0, 56, 1, 0.35); for (let i = 0; i < 8; i++) b.box(s, 'glow', 1.1, 1.1, 0.2, '#fffbe6', M, -2.6 + (i % 4) * 1.75, 55 + Math.floor(i / 4) * 1.9, 1.5, 0.35); });
  };
  /* Forbidden Temple: a dragon in the evening sky, guardian lions, fire bowls, stone gates in the corners, sky lanterns. */
  X.temple = (b) => {
    const gold = '#e0a83c', red = '#b5302a', T = b.T;
    const SEG = 11; for (let k = 0; k < SEG; k++) b.mover((s) => { const q = 2.1 - Math.abs(k - 2.5) * 0.16; if (!k) { b.box(s, 'lit', 4.2, 2.3, 2.6, red, null, 0.6, 0, 0); b.box(s, 'lit', 2.6, 1, 2, gold, null, 3, -0.5, 0); [-1, 1].forEach((e) => { b.ball(s, 'glow', 0.5, '#fff0a8', null, 1.9, 1.1, e * 1); b.cyl(s, 'lit', 0.05, 0.4, 3.4, 5, gold, null, -0.8, 2, e * 0.9, 0, 0, 0.8); b.box(s, 'lit', 4.6, 0.12, 0.12, gold, null, 3.4, -0.2, e * 1.7, 0, e * 0.5, 0); }); } else { b.cyl(s, 'lit', Math.max(0.3, q * 0.94), Math.max(0.35, q), 4.6, 9, k % 2 ? red : '#c8412f', null, 0, 0, 0, 0, 0, Math.PI / 2); b.cyl(s, 'lit', 0.05, 0.9, 1.7, 4, gold, null, 0, q + 0.5, 0); if (k === SEG - 1) b.box(s, 'lit', 4, 2.4, 0.2, gold, null, -3, 0, 0); else if (k === 3 || k === 7) [-1, 1].forEach((e) => b.box(s, 'lit', 0.7, 2.3, 0.7, gold, null, 0, -q - 0.4, e * 1.2, e * 0.4)); } },
      (G, t) => { const p = (u) => { const a = u * 0.075; return [Math.cos(a) * 96, 48 + Math.sin(u * 0.62) * 5.5, Math.sin(a) * 78]; }, u = t - k * 0.56, A = p(u), B = p(u + 0.12), dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2]; G.position.set(A[0], A[1], A[2]); G.rotation.set(0, Math.atan2(-dz, dx), Math.atan2(dy, Math.hypot(dx, dz)), 'YXZ'); });
    LONG.concat(ENDS).forEach((s) => [-1, 1].forEach((e) => { const N = b.moved(b.at(s, e * (LONG.includes(s) ? 25 : 18), 14.6, 0), 0, 5.6, 0), st = '#c9bda8'; b.box(s, 'lit', 3, 1.4, 3, '#94897a', N, 0, 0.7, 0); b.box(s, 'lit', 1.7, 2.4, 1.9, st, N, 0, 2.5, -0.3, 0.25); b.ball(s, 'lit', 1.25, '#b8ab94', N, 0, 4, 0.5); b.box(s, 'lit', 0.9, 0.7, 0.7, st, N, 0, 3.8, 1.5); [-1, 1].forEach((q) => b.box(s, 'lit', 0.55, 1.7, 0.6, st, N, q * 0.6, 2.2, 0.9)); // a lion
      const F = b.moved(b.at(s, e * (LONG.includes(s) ? 35 : 25), 13.4, 0), 0, 5.6, 0); b.cyl(s, 'lit', 1.3, 0.7, 1.1, 8, '#6b4a2a', F, 0, 2, 0); b.cyl(s, 'lit', 0.3, 0.8, 1.6, 6, '#6b4a2a', F, 0, 0.8, 0); b.cyl(s, 'glow', 0, 0.9, 2, 6, '#ff9a3a', F, 0, 3.4, 0); b.cyl(s, 'glow', 0, 0.45, 1.3, 5, '#ffe08a', F, 0, 3, 0); b.ball(s, 'soft', 2.4, '#ff8a3a', F, 0, 3.3, 0); }));
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([x, z]) => { const M = new T.Matrix4().makeRotationY(Math.atan2(-x, -z)).setPosition(x * 65, 5.6, z * 47), s = z > 0 ? 'near' : 'far'; [-6, -2.6, 2.6, 6].forEach((u) => b.box(s, 'lit', 0.9, 9, 0.9, '#d6cab4', M, u, 4.5, 0)); b.box(s, 'lit', 15, 1.2, 1.2, red, M, 0, 8.6, 0); b.box(s, 'lit', 6, 1, 1.2, red, M, 0, 10.6, 0); b.roof(s, 9, 3.4, 1.8, 0.9, '#c47a22', M, 0, 11, 0, 0.4); [-5.2, 5.2].forEach((u) => b.roof(s, 6.4, 3, 1.4, 0.7, '#c47a22', M, u, 9.2, 0, 0.4)); });
    for (let q = 0; q < 3; q++) { const P = []; for (let i = 0; i < 9; i++) P.push([b.r(-95, 95), b.r(0, 34), (b.r(0, 1) < 0.5 ? -1 : 1) * b.r(62, 100)]); b.mover((s) => P.forEach(([x, y, z]) => { b.cyl(s, 'glow', 0.9, 0.7, 1.7, 7, '#ffb45a', null, x, y, z); b.ball(s, 'soft', 2, '#ff8a3a', null, x, y, z); }), (G, t) => G.position.set(Math.sin(t * 0.1 + q) * 4, 26 + Math.sin(t * 0.07 + q * 2.1) * 10, 0)); }
  };
  /* Futura Garden: glass pods on a rail over the terraces, floating gardens, white birds, sky bridges between the tree towers. */
  X.futura = (b) => {
    b.ring('lit', 13.6, 17, 14.4, 17, '#e9f3f2'); b.ring('glow', 13.5, 16.7, 13.5, 17.1, '#7ff0dd'); b.around(14, 22, (s, M) => b.cyl(s, 'lit', 0.25, 0.5, 12, 6, '#dfeceb', M, 0, 11, 0));
    for (let k = 0; k < 5; k++) b.onTrack(14, 17.2, 7, k * 48, (s) => { const g = new b.T.SphereGeometry(1.7, 12, 8); g.scale(1.9, 1, 0.9); b.add(s, 'lit', g, (v) => (v.y > 0.1 ? '#9fe3ea' : '#f4f9f9'), null, 0, 1.7, 0); b.box(s, 'glow', 4.6, 0.16, 3.2, '#7ff0dd', null, 0, 1.55, 0); });
    [[-104, 50, -96, 9], [70, 52, -98, 11], [96, 40, 60, 8], [-74, 50, 92, 10]].forEach(([x, y, z, q], i) => b.mover((s) => { b.cyl(s, 'lit', q, q * 0.9, 1.2, 12, '#62b56d', null, 0, 0, 0); b.cyl(s, 'lit', q * 0.9, 0, q * 1.1, 9, '#b9a88e', null, 0, -q * 0.55 - 0.6, 0); for (let j = 0; j < 5; j++) { const a = j * 1.26 + i, M = new b.T.Matrix4().makeTranslation(Math.cos(a) * q * 0.6, 0.5, Math.sin(a) * q * 0.6); b.tree(s, M, 0, 0, 1.3, j % 2 ? ['#f3a8c4', '#ee8fb3'] : ['#3f9a55', '#58b067']); } b.box(s, 'glow', 1.6, q * 1.7, 0.2, '#a9e8ef', null, 0, -q * 0.85, q * 0.92); }, (G, t) => { G.position.set(x, y + Math.sin(t * 0.25 + i * 1.7) * 2, z); G.rotation.y = i + t * 0.02; }));
    b.flock(14, '#ffffff', { r: 66, y: 34, size: 1, round: 52 });
    LONG.forEach((s) => [[-44, 24, 52], [16, 30, 60], [46, 27, 53]].forEach(([u, y, d]) => { const M = b.at(s, u, d, 0); b.box(s, 'lit', 29, 0.7, 2.4, '#f1f7f7', M, 0, y, 0); b.box(s, 'lit', 29, 1.4, 0.15, '#a4dde2', M, 0, y + 1.1, 1.2); b.box(s, 'glow', 29, 0.16, 0.2, '#7ff0dd', M, 0, y - 0.4, 1.2); }));
  };
  /* Utopia Coliseum: statues on the lower arches, long banners, doves, balloons in the first light, boats on the water court. */
  X.utopia = (b) => {
    const st = '#efe7ea', T = b.T;
    b.around(17.6, 18.4, (s, M, i) => { const N = b.moved(M, 0, 6.6, 0); b.box(s, 'lit', 1.8, 1.5, 1.8, '#cfc3d2', N, 0, 0.75, 0); b.cyl(s, 'lit', 0.5, 0.85, 2.6, 8, st, N, 0, 2.8, 0); b.box(s, 'lit', 1.3, 0.9, 0.7, st, N, 0, 4.3, 0); b.ball(s, 'lit', 0.42, st, N, 0, 5.2, 0); if (i % 2) { b.box(s, 'lit', 0.25, 1.7, 0.25, st, N, 0.75, 5.2, 0.2, 0, 0, -0.3); b.ball(s, 'glow', 0.4, '#ffd9a8', N, 1.05, 6.2, 0.2); } else { b.cyl(s, 'lit', 0.06, 0.06, 4.6, 5, '#d8b25a', N, 0.95, 3.8, 0.3); b.cyl(s, 'lit', 0.7, 0.7, 0.14, 10, '#d8b25a', N, -0.8, 3.4, 0.4, Math.PI / 2); } });
    b.around(18.2, 27.6, (s, M, i) => { const x = M.elements[12], c = x < 0 ? b.H.BLUE : b.H.ORANGE; b.box(s, 'lit', 2.6, 11.5, 0.15, c, M, 4.6, 23.2, 0.6); b.box(s, 'lit', 1.7, 11.5, 0.17, '#f7f1f3', M, 4.6, 23.2, 0.61, 0, 0, 0); b.box(s, 'lit', 1.2, 10.8, 0.2, c, M, 4.6, 23.4, 0.62); b.box(s, 'lit', 3.2, 0.3, 0.4, '#d8b25a', M, 4.6, 29, 0.7); });
    b.flock(20, '#ffffff', { r: 48, y: 36, size: 0.95, round: 38 });
    b.balloon(-70, 74, -120, 10, ['#f4bfae', '#8779bd', '#f7f1f3', '#d98fae'], 0); b.balloon(66, 84, -140, 12, ['#7fb8e6', '#f7f1f3', '#5a6fc0', '#f7f1f3'], 2); b.balloon(135, 76, 40, 11, ['#f2c879', '#e88f7a', '#f7f1f3', '#c98ac0'], 4);
    for (let k = 0; k < 4; k++) b.onTrack(6.6, 2.4, 1.6, k * 62, (s) => { b.box(s, 'lit', 5, 0.5, 1.1, '#6a4a5e', null, 0, 0.35, 0); [-1, 1].forEach((e) => b.box(s, 'lit', 1.3, 0.4, 0.8, '#d8b25a', null, e * 2.9, 0.75, 0, 0, 0, e * 0.55)); b.person(s, null, -1.6, 0.6, 0, '#f1f3f6', '#2b3a6a', SK[k]); b.box(s, 'lit', 0.08, 3, 0.08, '#d8b25a', null, -1.3, 1.8, 0.5, 0.2); b.ball(s, 'glow', 0.24, '#ffd9a8', null, 2.6, 1.3, 0); });
  };
  /* Sovereign Heights: a helicopter, an airship, golden eagles, fountains, red lights on the towers. */
  X.sovereign = (b) => {
    const gold = '#e0b04a', T = b.T, heli = (rx, rz, y, round, a0, c) => { let G2; b.circling(rx, rz, y, round, a0, (s) => { const g = new T.SphereGeometry(1.7, 12, 8); g.scale(1.6, 1, 1); b.add(s, 'lit', g, (v) => (v.x > 1 && v.y > -0.3 ? '#1d2636' : c)); b.box(s, 'lit', 6, 0.5, 0.5, c, null, -5, 0.4, 0); b.box(s, 'lit', 1, 2, 0.2, gold, null, -7.8, 1.2, 0); [-1, 1].forEach((e) => b.box(s, 'lit', 4.2, 0.14, 0.14, '#39404e', null, 0.2, -2, e * 1.1)); b.cyl(s, 'lit', 0.16, 0.16, 1, 5, '#39404e', null, 0, 2, 0); b.box(s, 'glow', 0.4, 0.4, 0.4, '#ff4a3a', null, -7.8, 2.4, 0); }, { bank: 0.16, each: (G) => { G2 = G; } }); b.mover((s) => { b.box(s, 'lit', 11, 0.07, 0.42, '#2a3040'); b.box(s, 'lit', 0.42, 0.07, 11, '#2a3040'); }, (Q, t) => { if (G2) Q.position.set(G2.position.x, G2.position.y + 2.5, G2.position.z); Q.rotation.y = t * 19; }); };
    heli(74, 62, 40, 58, 0.4, '#26314f'); heli(118, 100, 58, -94, 3, '#8f2f2a'); b.airship(150, 128, 82, 320, 2.2, '#a5452f', '#e9c46a', words(b));
    b.around(21.4, 24, (s, M) => { const N = b.moved(M, 0, 5.8, 0); b.box(s, 'lit', 2.4, 3, 2.4, '#e3d6c2', N, 0, 1.5, 0); b.box(s, 'lit', 1.2, 2.4, 1.1, gold, N, 0, 4.2, 0, 0.15); b.ball(s, 'lit', 0.62, gold, N, 0, 5.8, 0.4); b.cyl(s, 'lit', 0, 0.2, 0.6, 5, '#c98f2c', N, 0, 5.7, 1.1, 1.5); [-1, 1].forEach((e) => { for (let k = 0; k < 3; k++) b.box(s, 'lit', 2.8 - k * 0.6, 0.7, 0.2, k % 2 ? '#c98f2c' : gold, N, e * (1.7 - k * 0.2), 5.6 - k * 0.7, -0.2, 0, e * 0.25, e * 0.75); }); });
    LONG.forEach((s) => [-33, 33].forEach((u) => { const N = b.moved(b.at(s, u, 15.4, 0), 0, 5.8, 0); b.cyl(s, 'lit', 3, 3.2, 0.9, 16, '#e3d6c2', N, 0, 0.45, 0); b.cyl(s, 'glow', 2.7, 2.7, 0.1, 16, '#8fd4e4', N, 0, 0.92, 0); b.cyl(s, 'lit', 0.3, 0.6, 2.2, 8, gold, N, 0, 1.9, 0); b.cyl(s, 'lit', 1.3, 0.3, 0.5, 12, gold, N, 0, 3, 0); for (let k = 0; k < 9; k++) { const a = k * 0.698; b.box(s, 'soft', 0.35, 2.3, 0.35, '#dff6ff', N, Math.cos(a) * 1.7, 2.1, Math.sin(a) * 1.7, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); } b.cyl(s, 'soft', 0.15, 0.5, 3.6, 6, '#dff6ff', N, 0, 5, 0); }));
    { const P = []; [['far', 1], ['near', 1], ['blue', 0], ['orange', 0]].forEach(([s, l]) => (l ? [[-95, 80, 120], [-62, 110, 150], [-34, 74, 112], [2, 130, 178], [36, 82, 122], [66, 104, 158], [98, 78, 116]] : [[-60, 70, 118], [-28, 100, 160], [6, 76, 114], [38, 108, 148], [68, 72, 122]]).forEach(([u, d, h]) => { const q = b.at(s, u, d, 0).elements; P.push([q[12], h * 1.145 - 95, q[14]]); })); // on the tips of the towers
      b.mover((s) => P.forEach(([x, y, z]) => b.ball(s, 'glow', 0.8, '#ff5a42', null, x, y, z)), (G, t) => { const k = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.9)); G.children.forEach((m) => { if (!m.userData.own) { m.material = m.material.clone(); m.material.transparent = true; m.userData.own = 1; } m.material.opacity = k; }); }); }
  };
  /* Neo Tokyo: the train really drives, flying cars in lanes between the towers, a glowing koi over the court, big holograms. */
  X.neotokyo = (b) => {
    const T = b.T, C = ['#ff3fa4', '#28e0ff', '#ffd23f', '#b58cff', '#7dff9a'];
    for (let k = 0; k < 5; k++) b.onTrack(17.2, 23.8, 24, k * 12.4, (s) => { b.box(s, 'glow', 11.8, 2.7, 2.6, '#1f1a44', null, 0, 1.7, 0); [-1, 1].forEach((e) => { b.box(s, 'glow', 11, 1.05, 0.1, '#d8f6ff', null, 0, 2.05, e * 1.32); b.box(s, 'glow', 11.8, 0.22, 0.1, k % 2 ? C[0] : C[1], null, 0, 0.9, e * 1.33); }); if (!k) { b.box(s, 'glow', 2.4, 1.6, 2.2, '#3a3168', null, 6.4, 1.2, 0, 0, 0, -0.3); b.box(s, 'glow', 0.1, 0.4, 2, '#ffffff', null, 7.6, 1, 0); } if (k === 4) b.box(s, 'glow', 0.1, 0.4, 2.2, C[0], null, -5.95, 1, 0); });
    [[98, 82, 44, 62], [106, 90, 52, -78], [140, 120, 66, 100], [92, 76, 36, -56]].forEach(([rx, rz, y, round], q) => { const P = []; for (let i = 0; i < (b.H.small ? 9 : 18); i++) P.push([(i / 18) * 6.28 * (b.H.small ? 2 : 1) + b.r(-0.1, 0.1), b.r(-3, 3), b.r(-1.5, 1.5)]); b.mover((s) => P.forEach(([a, dr, dy]) => { const M = new T.Matrix4().makeRotationY(Math.atan2(-Math.cos(a) * rz, -Math.sin(a) * rx) + (round < 0 ? Math.PI : 0)).setPosition(Math.cos(a) * (rx + dr), dy, Math.sin(a) * (rx + dr)); b.box(s, 'glow', 2.6, 0.7, 1.3, '#2b2450', M); b.box(s, 'glow', 0.2, 0.35, 1.2, '#f4fbff', M, 1.35, 0, 0); b.box(s, 'glow', 0.2, 0.35, 1.2, C[0], M, -1.35, 0, 0); b.box(s, 'glow', 2, 0.1, 1.5, C[(q + 1) % 5], M, 0, -0.4, 0); }), (G, t) => { G.position.set(0, y, 0); G.rotation.y = (-t * 6.2832) / round; }); });
    b.circling(62, 46, 37, -70, 1, (s) => { const col = ['#ff6a3f', '#ffffff', '#ff8f5a', '#ffe0cc']; for (let k = 0; k < 9; k++) { const q = Math.sin(((k + 1.4) / 10.5) * 3.14) * 2.3; b.add(s, 'soft', new T.SphereGeometry(q, 9, 6), col[k % 4], null, 6 - k * 1.7, 0, Math.sin(k * 0.55) * 1.1); b.add(s, 'glow', new T.TorusGeometry(q, 0.07, 3, 14), col[k % 4], null, 6 - k * 1.7, 0, Math.sin(k * 0.55) * 1.1, 0, Math.PI / 2, 0); } [-1, 1].forEach((e) => { b.box(s, 'soft', 5, 0.15, 2.6, '#ff8f5a', null, -10, 0, e * 1.5, 0, e * 0.45, 0); b.box(s, 'soft', 2.4, 0.15, 3.4, '#ff8f5a', null, 3, -0.6, e * 3, 0, e * 0.6, 0); b.ball(s, 'glow', 0.35, '#ffffff', null, 7, 0.7, e * 0.9); }); }, { lift: 3 });
    ENDS.forEach((s, i) => { const M = b.at(s, 0, 33, 0); [0, 1, 2].forEach((k) => b.add(s, 'glow', new T.TorusGeometry(8 + k * 1.3, 0.16, 4, 44), C[(i + k) % 5], M, 0, 40, 0)); for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283; b.box(s, 'glow', 0.3, k % 3 ? 0.9 : 2, 0.3, '#ffffff', M, Math.cos(a) * 12.4, 40 + Math.sin(a) * 12.4, 0, 0, 0, a - 1.571); } b.ball(s, 'soft', 6.5, C[(i + 1) % 5], M, 0, 40, 0); });
  };
  /* Champions Field: the screen cube under the roof, columns of fire and fireworks after a goal, the cup in lights, the wire camera. */
  X.champions = (b) => {
    const T = b.T, steel = '#2a3350', H = b.H, M0 = new T.Matrix4();
    [[0, 0], [Math.PI / 2, 1], [Math.PI, 0], [-Math.PI / 2, 1]].forEach(([a, e]) => { const M = new T.Matrix4().makeRotationY(a); b.add('all', 'screen', new T.PlaneGeometry(e ? 11 : 17, 7.4), '#c9cfdd', M, 0, 44, e ? 8.8 : 5.8, 0.12); });
    b.box('all', 'lit', 17, 7.6, 11, '#10152a', null, 0, 44.4, 0); b.add('all', 'screen', new T.PlaneGeometry(15, 9), '#aeb5c6', null, 0, 40.5, 0, Math.PI / 2); b.box('all', 'glow', 18.4, 0.5, 12.6, '#e9f0ff', null, 0, 48.6, 0); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => { b.cyl('all', 'lit', 0.12, 0.12, 40, 4, steel, null, x * 25, 52.2, z * 15, 0, Math.atan2(-z * 15, x * 25), Math.PI / 2 - 0.1); });
    [38.6, 39.6].forEach((y, i) => b.add('all', 'glow', new T.TorusGeometry(9.4 - i, 0.22, 4, 40), i ? H.ORANGE : H.BLUE, M0, 0, y, 0, Math.PI / 2));
    const fire = []; b.around(2, 21, (s, M) => fire.push(M.clone())); b.around(2, 21, (s, M) => { b.cyl(s, 'lit', 0.5, 0.6, 0.7, 8, '#1a1f2c', M, 0, 0.35, 0); });
    b.mover((s) => fire.forEach((M) => { b.cyl(s, 'glow', 0, 0.75, 8, 7, '#ff8a2a', M, 0, 4, 0); b.cyl(s, 'glow', 0, 0.42, 5.4, 6, '#fff0b0', M, 0, 2.9, 0.1); b.cyl(s, 'soft', 0.3, 1.7, 10, 8, '#ff6a1a', M, 0, 5, 0); }), (G, t, h) => { const k = h > 0.12 ? Math.min(1, (h - 0.12) * 2) : 0; G.position.y = k ? 0.6 : -40; G.scale.y = Math.max(0.001, k * (0.82 + 0.18 * Math.sin(t * 17) * Math.sin(t * 11))); });
    b.fireworks([H.BLUE, H.ORANGE, '#ffffff', '#ffd76a'], 0); wireCam(b, 29, 50);
    LONG.forEach((s) => [-46, 46].forEach((u) => { const N = b.moved(b.at(s, u, 24.5, 0), 0, 39, 0), g = '#ffd76a'; b.cyl(s, 'glow', 2.6, 1, 4, 14, g, N, 0, 3, 0); b.cyl(s, 'glow', 0.4, 0.5, 2.2, 8, '#d9a93a', N, 0, 0, 0); b.cyl(s, 'glow', 1.4, 1.9, 0.8, 14, '#b98a2a', N, 0, -1.4, 0); [-1, 1].forEach((e) => b.add(s, 'glow', new T.TorusGeometry(1.3, 0.2, 4, 14), g, N, e * 2.7, 3.3, 0)); b.ball(s, 'soft', 6.5, '#c07a14', N, 0, 2, 0); }));
  };
  /* DFH Stadium: wet light from the roof lamps, banners under the roof, screens in the corners, the wire camera, far lightning. */
  X.dfh = (b) => {
    const T = b.T, lime = '#4be08a'; b.sign('cs', 'DFH', '#0f3d33', '#4be08a', 12, 6.4); cornerScreens(b, 21, 24, 12, 6.4, 'cs', '#2b373e'); wireCam(b, 27, 35);
    b.around(16, 17, (s, M, i) => { b.box(s, 'lit', 4.4, 0.6, 1.4, '#1d262b', M, 0, 35.9, 0); b.box(s, 'glow', 4, 0.2, 1.1, '#eafff4', M, 0, 35.5, 0); b.add(s, 'soft', new T.CylinderGeometry(1.6, 6.2, 22, 12, 1, true), '#1c3a30', M, 0, 24.6, 2, -0.22); if (i % 2) { const c = M.elements[12] < 0 ? b.H.BLUE : b.H.ORANGE; b.box(s, 'lit', 3.4, 7, 0.12, '#102a26', M, 8.5, 32.4, 0); b.box(s, 'lit', 2.6, 6.2, 0.16, c, M, 8.5, 32.5, 0); b.box(s, 'lit', 1.2, 1.2, 0.2, '#f1f4f8', M, 8.5, 33, 0, 0, 0, 0.785); } });
    b.around(13.6, 24, (s, M) => { b.box(s, 'glow', 7, 0.12, 0.12, lime, M, 0, 13, 0.4); [-3.4, 3.4].forEach((e) => b.box(s, 'glow', 0.12, 3, 0.12, lime, M, e, 11.5, 0.4)); });
    const c0 = new T.Color(1, 1, 1); b.anim.push((t) => { const q = t % 17, k = q < 0.9 ? Math.sin((q / 0.9) * Math.PI) * 0.55 : 0; if (b.skyMesh) b.skyMesh.material.color.copy(c0).multiplyScalar(1 + k); }); // sheet lightning, soft and rare
  };
  /* Urban Central: washing lines, painted signs, steam from the roofs, pigeons, taxis in the street. */
  X.urban = (b) => {
    const T = b.T, C = ['#e85a4a', '#f2d24a', '#5fb0d8', '#f4f1ea', '#7cc47f', '#d98fc0'];
    ['far', 'near', 'blue', 'orange'].forEach((s) => { const L = LONG.includes(s) ? 66 : 44; for (let u = -L; u < L - 14; u += 26) { const M = b.at(s, u, 17.8, 0), y = b.r(19, 23); b.string([0, y, 0], [15, y + b.r(-1, 1), 0], 11, 1.1, (x, q, z, i) => { b.box(s, 'lit', 1.5, 0.05, 0.05, '#efe7dc', M, x, q, z); if (i % 4 !== 3) b.box(s, 'lit', b.r(0.7, 1.1), b.r(1, 1.7), 0.06, b.pick(C), M, x, q - 0.8, z); }); } });
    const names = [['DINER', '#c23b34', '#ffe9b4'], ['HOTEL', '#1d3a5f', '#8fe0ff'], ['JAZZ', '#3a1f4a', '#ffb0e0'], ['CAFÉ', '#1f4a38', '#d8ffd0']]; names.forEach(([t, bg, fg], i) => { b.sign('sg' + i, t, bg, fg, 8, 2.8); const s = ['far', 'blue', 'near', 'orange'][i]; [-1, 1].forEach((e) => { const N = b.at(s, e * (LONG.includes(s) ? 41 : 27), 17.4, 12.6); b.box(s, 'lit', 8.6, 3.3, 0.3, '#2d2a33', N, 0, 0, -0.2); b.add(s, 'sg' + i, new T.PlaneGeometry(8, 2.8), '#ffffff', N); }); });
    for (let k = 0; k < 3; k++) { const P = []; for (let i = 0; i < 7; i++) { const a = b.r(0, 6.28); P.push([Math.cos(a) * b.r(92, 104), b.r(30, 40), Math.sin(a) * b.r(74, 86)]); } b.mover((s) => P.forEach(([x, y, z]) => [0, 1, 2].forEach((j) => b.ball(s, 'soft', 1.3 + j * 0.8, '#8f7a84', null, x + j * 0.9, y + j * 2.2, z))), (G, t) => { const f = (t * 0.12 + k / 3) % 1; G.position.set(f * 4, f * 6, 0); G.scale.y = 1 + f * 0.05; }); }
    for (let k = 0; k < 5; k++) b.onTrack(14.2, 5.5, k % 2 ? -6 : 7, k * 53, (s) => { const c = k % 3 ? '#f2b92e' : '#c9ced2'; b.box(s, 'lit', 4, 0.9, 1.8, c, null, 0, 0.8, 0); b.box(s, 'lit', 2.2, 0.8, 1.6, '#2a3040', null, -0.2, 1.6, 0); b.box(s, 'glow', 0.1, 0.3, 1.5, '#fff6d8', null, 2.02, 0.85, 0); b.box(s, 'glow', 0.1, 0.3, 1.5, '#ff4a3a', null, -2.02, 0.85, 0); b.box(s, 'glow', 0.7, 0.3, 0.5, '#ffe9a0', null, -0.2, 2.15, 0); });
    b.flock(22, '#4a4552', { r: 54, y: 32, size: 0.85, round: 34 });
  };
  /* Beckwith Park: a lit big wheel, balloons, strings of bulbs along the paths, fireflies, ducks' pond with rowing boats. */
  X.beckwith = (b) => {
    b.bigWheel(108, 40, -62, 27, -1.05, ['#e8564a', '#f2b43a', '#5fb0d8', '#7cc47f'], 6); b.balloon(-92, 66, -92, 10, ['#e8564a', '#f7f1e6', '#f2b43a', '#f7f1e6'], 1); b.balloon(-50, 82, -130, 9, ['#3f7fc0', '#9fd2e6', '#f7f1e6', '#3f7fc0'], 3); b.balloon(-120, 70, 60, 10, ['#7a4fa8', '#e07ab0', '#f2b43a', '#7a4fa8'], 5);
    b.around(11.4, 10.5, (s, M, i) => { b.string([0, 9.2, 0], [10.4, 9.2, 0], 9, 1.2, (x, y, z, k) => { if (k && k < 9) b.box(s, 'glow', 0.24, 0.3, 0.24, ['#ffe2a0', '#ffb0a0', '#a8e4ff'][k % 3], M, x, y, z); }); });
    const P = []; for (let i = 0; i < 34; i++) { const a = b.r(0, 6.28); P.push([Math.cos(a) * b.r(78, 92), b.r(7, 12), Math.sin(a) * b.r(58, 72)]); } [0, 1].forEach((q) => b.mover((s) => P.forEach(([x, y, z], i) => { if (i % 2 === q) { b.box(s, 'glow', 0.2, 0.2, 0.2, '#e8ff9a', null, x, y, z); b.ball(s, 'soft', 0.6, '#c8f06a', null, x, y, z); } }), (G, t) => G.position.set(Math.sin(t * 0.4 + q * 2) * 1.6, Math.sin(t * 0.7 + q) * 0.8, Math.cos(t * 0.33 + q) * 1.4)));
    LONG.forEach((s) => [-40, 40].forEach((u) => { const M = b.at(s, u, 22, 6.35); b.cyl(s, 'lit', 9, 9, 0.2, 20, '#b8b09a', M, 0, 0, 0); b.cyl(s, 'glow', 8.4, 8.4, 0.2, 20, '#4f86ae', M, 0, 0.1, 0); [[-3, 1], [2.5, -2]].forEach(([x, z], i) => { b.box(s, 'lit', 3, 0.6, 1.2, i ? '#b5533a' : '#f0ebdd', M, x, 0.5, z, 0, i + 0.4); b.person(s, M, x, 0.4, z, '#d9a044', '#2a3040', SK[i]); }); for (let k = 0; k < 4; k++) { b.ball(s, 'lit', 0.45, '#f4f1e6', M, 5 - k * 0.9, 0.4, 3 + k * 0.4, 0.7); b.ball(s, 'lit', 0.22, '#3f7a4a', M, 5.4 - k * 0.9, 0.8, 3 + k * 0.4); } }));
  };
  /* Aquadome: a whale outside the glass, a submarine, a sunken ship, sea turtles, treasure. */
  X.aquadome = (b) => {
    const T = b.T, blob = (s, rx, ry, rz, c, x, y, z) => { const g = new T.SphereGeometry(1, 16, 10); g.scale(rx, ry, rz); b.add(s, 'lit', g, c, null, x, y, z); };
    const whale = (rx, rz, y, round, a0, k) => b.circling(rx, rz, y, round, a0, (s) => { blob(s, 11 * k, 3.7 * k, 3.7 * k, (v) => (v.y < -0.12 ? '#b9d3dc' : '#2f5f7e'), 0, 0, 0); b.cyl(s, 'lit', 0.7 * k, 2.6 * k, 8 * k, 8, '#2f5f7e', null, -11 * k, 0.6 * k, 0, 0, 0, Math.PI / 2 - 0.12); [-1, 1].forEach((e) => { b.box(s, 'lit', 2.4 * k, 0.4 * k, 4.4 * k, '#28536f', null, -15.4 * k, 1.1 * k, e * 1.9 * k, 0, e * 0.5, 0); b.box(s, 'lit', 2 * k, 0.4 * k, 5 * k, '#28536f', null, 3 * k, -1.8 * k, e * 5 * k, e * 0.35, e * 0.5, 0); b.ball(s, 'lit', 0.35 * k, '#0c1a24', null, 8 * k, 0.1, e * 2.35 * k); }); }, { lift: 4, bob: 0.22, each: (G, t) => { G.rotation.z = Math.sin(t * 0.22 + 1.5) * 0.08; } });
    whale(112, 104, 34, 130, 3.6, 1.15); whale(124, 116, 27, 130, 3.25, 0.5);
    b.circling(100, 92, 20, -105, 0.5, (s) => { blob(s, 5.4, 1.9, 1.9, (v) => (v.y > 0.35 ? '#ffd23f' : '#f0a92a'), 0, 0, 0); b.cyl(s, 'lit', 0.9, 1.1, 1.8, 10, '#f0a92a', null, 0.4, 2.4, 0); b.box(s, 'lit', 0.2, 1.8, 0.2, '#c9d1de', null, 0.4, 4, 0); [-2, 0, 2].forEach((x) => [-1, 1].forEach((e) => b.cyl(s, 'glow', 0.5, 0.5, 0.14, 10, '#dffbff', null, x, 0.3, e * 1.84, Math.PI / 2))); b.box(s, 'lit', 0.3, 3, 0.5, '#8a5a2a', null, -5.6, 0, 0, 0.6); b.box(s, 'lit', 0.3, 0.5, 3, '#8a5a2a', null, -5.6, 0, 0, 0.6); b.add(s, 'soft', new T.CylinderGeometry(0.5, 4, 18, 10, 1, true), '#dffbff', null, 14, -1, 0, 0, 0, Math.PI / 2 - 0.06); }, { lift: 1.5 });
    [0, 1, 2].forEach((k) => b.circling(76 + k * 4, 58 + k * 4, 16 + k * 3, k % 2 ? -70 : 84, k * 2.1, (s) => { blob(s, 1.7, 0.7, 1.4, (v) => (v.y > 0 ? '#5f7f3a' : '#d9cf9a'), 0, 0, 0); b.ball(s, 'lit', 0.45, '#8aa85a', null, 1.9, 0.1, 0); [-1, 1].forEach((e) => { b.box(s, 'lit', 0.7, 0.15, 1.9, '#8aa85a', null, 0.9, 0, e * 1.8, e * 0.25, e * 0.5, 0); b.box(s, 'lit', 0.5, 0.15, 0.9, '#8aa85a', null, -1.3, 0, e * 1.1, 0, -e * 0.5, 0); }); }, { lift: 1.6 }));
    { const s = 'far', M = b.at(s, -44, 40, 5); M.multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(0.05, 0.35, 0.2))); const w = '#5b4636', w2 = '#473629'; for (let i = 0; i < 11; i++) { const x = -13 + i * 2.6, k = Math.sin(((i + 1.4) / 12.6) * 3.14); [-1, 1].forEach((e) => { if ((i * 7 + e) % 5 !== 1) b.box(s, 'lit', 2.6, 6.4 * k + 1, 0.5, i % 2 ? w : w2, M, x, 3, e * 3.6 * k, e * 0.3); }); } b.box(s, 'lit', 24, 0.4, 5, w2, M, 0, 4.6, 0); b.box(s, 'lit', 6, 4, 5.6, w, M, -11, 6.6, 0); b.box(s, 'glow', 3.4, 0.9, 5.7, '#7fe6d0', M, -11, 7, 0); [[-3, 17, 0.1], [6, 12, -0.18]].forEach(([x, h, a]) => { b.cyl(s, 'lit', 0.3, 0.5, h, 6, w, M, x, 4 + h / 2, 0, 0, 0, a); b.box(s, 'lit', 0.3, 0.3, 9, w, M, x, 3 + h * 0.75, 0); b.box(s, 'lit', 0.1, 5, 6, '#a8b8a0', M, x + 0.3, h * 0.75, 0.8, 0, 0, a); }); b.box(s, 'lit', 9, 0.4, 0.4, w, M, 16, 7, 0, 0, 0, 0.35); }
    ENDS.forEach((s) => { const N = b.at(s, 20, 15.4, 5.4); b.box(s, 'lit', 3, 1.4, 1.8, '#7a4a26', N, 0, 0.7, 0); b.box(s, 'lit', 3, 1.5, 0.3, '#8f5a30', N, 0, 2.1, -1, -0.35); b.box(s, 'glow', 2.6, 0.3, 1.4, '#ffd76a', N, 0, 1.5, 0); for (let k = 0; k < 6; k++) b.ball(s, 'glow', 0.24, '#ffe9a0', N, -1 + k * 0.42, 1.75, (k % 2) * 0.5); });
  };
  /* Salty Shores: a pier with a big wheel, a plane towing a banner, a cruise ship, gulls, surfboards, sandcastles. */
  X.salty = (b) => {
    const T = b.T, C = ['#e8564a', '#2f8fd0', '#f2b43a', '#38ad86'];
    { const s = 'far', M = b.at(s, -46, 66, 0); b.box(s, 'lit', 46, 0.8, 15, '#b98f62', M, 0, 4.4, 0); for (let i = 0; i < 8; i++) [-6, 6].forEach((z) => b.cyl(s, 'lit', 0.4, 0.4, 8, 5, '#7a5c3c', M, -21 + i * 6, 0.6, z)); [[14, 0], [19, 2], [9, 1]].forEach(([x, k]) => { b.box(s, 'lit', 4, 3.2, 4, '#f7f4ea', M, x, 6.4, 1); b.cyl(s, 'lit', 0, 3.2, 2, 4, C[k], M, x, 9, 1, 0, 0.785); }); }
    b.bigWheel(-54, 24, -107, 17, 0, C, 5);
    b.circling(118, 100, 52, -62, 1, (s) => { const g = new T.SphereGeometry(1.2, 10, 8); g.scale(3.2, 1, 1); b.add(s, 'lit', g, '#e8564a'); b.box(s, 'lit', 2, 0.2, 11, '#f7f4ea', null, 0.8, 0.9, 0); b.box(s, 'lit', 2, 0.2, 9, '#f7f4ea', null, 0.8, -0.9, 0); b.box(s, 'lit', 1.2, 1.7, 0.2, '#f7f4ea', null, -3.5, 0.9, 0); b.box(s, 'lit', 0.15, 3.2, 0.4, '#39404e', null, 4, 0, 0); b.box(s, 'lit', 8, 0.05, 0.05, '#ffffff', null, -8, 0, 0); b.sign('tow', words(b), '#ffffff', '#c23b34', 26, 4); b.mats.tow.side = T.FrontSide; [-1, 1].forEach((e) => b.add(s, 'tow', new T.PlaneGeometry(26, 4), '#ffffff', null, -25, 0, e * 0.4, 0, e < 0 ? Math.PI : 0)); }, { bank: -0.05 });
    b.circling(235, 215, -1.4, 900, 4.3, (s) => { b.box(s, 'lit', 62, 7, 11, '#f4f7fa', null, 0, 3, 0); b.box(s, 'lit', 62.4, 2, 11.3, '#1f4f8f', null, 0, 0.8, 0); [0, 1, 2].forEach((k) => { b.box(s, 'lit', 48 - k * 8, 2.6, 9.5 - k, '#ffffff', null, -2, 7.8 + k * 2.8, 0); b.box(s, 'glow', 46 - k * 8, 0.8, 9.7 - k, '#7fb8d8', null, -2, 7.9 + k * 2.8, 0); }); [-8, 2].forEach((x) => b.cyl(s, 'lit', 1.5, 1.9, 6, 10, '#e8564a', null, x, 18, 0)); }, { lift: 0.3 });
    b.flock(14, '#fbfdff', { r: 62, y: 30, size: 1.1, round: 44, wild: true });
    b.around(11, 17, (s, M, i) => { const N = b.moved(M, 0, 4.9, 0); if (i % 2) [0, 1, 2].forEach((k) => { const g = new T.SphereGeometry(1, 10, 6); g.scale(0.42, 1.7, 0.1); b.add(s, 'lit', g, (v) => (Math.abs(v.x) < 0.12 ? '#f7f4ea' : C[(i + k) % 4]), N, k * 1.1, 1.6, 0, -0.15, 0, 0.06 * (k - 1)); }); else { const c = '#e2c07a'; b.box(s, 'lit', 2.6, 0.9, 2, c, N, 0, 0.45, 0); [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]].forEach(([x, z]) => { b.cyl(s, 'lit', 0.42, 0.5, 1.7, 8, '#ecd092', N, x, 0.85, z); b.cyl(s, 'lit', 0, 0.5, 0.7, 8, c, N, x, 2, z); }); b.box(s, 'lit', 0.05, 1.2, 0.05, '#7a5c3c', N, 0, 1.4, 0); b.box(s, 'lit', 0.6, 0.35, 0.05, C[i % 4], N, 0.3, 1.85, 0); } });
  };
  /* Starbase ARC: a turning ring station, shuttles coming and going, a belt of rocks, floating astronauts, dishes that search. */
  X.starbase = (b) => {
    const T = b.T, hull = '#c3cddd', cy = '#5ff0ff', am = '#ffb45a';
    b.mover((s) => { b.add(s, 'lit', new T.TorusGeometry(26, 2.6, 8, 40), hull); b.add(s, 'glow', new T.TorusGeometry(26, 0.5, 4, 40), cy, null, 0, 0, 2.5); [0, 1, 2, 3].forEach((k) => { const a = (k * Math.PI) / 2; b.box(s, 'lit', 24, 1.6, 1.6, '#8793a8', null, Math.cos(a) * 13, Math.sin(a) * 13, 0, 0, 0, a); b.box(s, 'lit', 6, 5, 6, '#e3e9f2', null, Math.cos(a) * 26, Math.sin(a) * 26, 0, 0, 0, a); b.box(s, 'glow', 3, 1, 6.2, am, null, Math.cos(a) * 26, Math.sin(a) * 26, 0, 0, 0, a); }); b.cyl(s, 'lit', 4.6, 4.6, 15, 12, '#e3e9f2', null, 0, 0, 0, Math.PI / 2); b.cyl(s, 'glow', 3, 3, 0.4, 12, cy, null, 0, 0, 7.7, Math.PI / 2); }, (G, t) => { G.position.set(132, 74, -130); G.rotation.set(-0.35, -0.8, t * 0.06, 'YXZ'); });
    [[92, 78, 34, 58, 0], [128, 112, 52, -84, 2.4], [80, 66, 27, -70, 4.4]].forEach(([rx, rz, y, w, a0]) => b.circling(rx, rz, y, w, a0, (s) => { b.box(s, 'lit', 7, 1.7, 2.4, '#e3e9f2'); b.cyl(s, 'lit', 0.3, 1.4, 3, 6, '#e3e9f2', null, 4.8, 0, 0, 0, 0, -Math.PI / 2); b.box(s, 'glow', 1.5, 0.5, 2, '#1c3f66', null, 3.4, 0.9, 0); [-1, 1].forEach((e) => { b.box(s, 'lit', 3.4, 0.25, 3, '#48546f', null, -1.8, 0, e * 2.4, 0, e * 0.4, 0); b.cyl(s, 'glow', 0.55, 0.4, 0.4, 8, cy, null, -3.7, 0, e * 0.7, 0, 0, Math.PI / 2); b.cyl(s, 'soft', 0.5, 0, 5, 8, cy, null, -6.2, 0, e * 0.7, 0, 0, Math.PI / 2); b.box(s, 'glow', 0.3, 0.3, 0.3, e < 0 ? '#ff5a4a' : '#6aff8a', null, -2.4, 0.2, e * 3.9); }); }, { bank: 0.2, lift: 2 }));
    const rock = [], n = b.H.small ? 40 : 90; for (let i = 0; i < n; i++) rock.push([b.r(0, 6.283), b.r(190, 240), b.r(-14, 16), b.r(0.8, 4.4)]); b.mover((s) => rock.forEach(([a, q, y, k], i) => { const g = new T.IcosahedronGeometry(k, 0); g.scale(1, 0.72, 0.85); g.rotateY(i); b.add(s, 'lit', g, i % 3 ? '#7f7686' : '#94867c', null, Math.cos(a) * q, y, Math.sin(a) * q); }), (G, t) => { G.position.y = 26; G.rotation.set(0.16, t * 0.008, 0); });
    [[-34, 25, -52, 0], [40, 29, -56, 2], [-20, 27, 54, 4]].forEach(([x, y, z, p]) => b.mover((s) => { b.box(s, 'lit', 1, 1.2, 0.7, '#f4f7fb'); b.ball(s, 'lit', 0.55, '#f4f7fb', null, 0, 1.05, 0); b.box(s, 'glow', 0.7, 0.42, 0.1, '#ffb45a', null, 0, 1.08, 0.5); b.box(s, 'lit', 0.85, 1.1, 0.45, '#aeb9cc', null, 0, 0.1, -0.55); [-1, 1].forEach((e) => { b.box(s, 'lit', 0.34, 1.1, 0.34, '#e3e9f2', null, e * 0.8, 0.2, 0.15, 0, 0, e * 0.8); b.box(s, 'lit', 0.38, 1.2, 0.38, '#e3e9f2', null, e * 0.32, -1.1, 0.1, 0.25 * e, 0, e * 0.1); }); }, (G, t) => { G.position.set(x + Math.sin(t * 0.12 + p) * 5, y + Math.sin(t * 0.2 + p) * 1.6, z); G.rotation.set(Math.sin(t * 0.17 + p) * 0.4, t * 0.1 + p, Math.sin(t * 0.13) * 0.4); G.scale.setScalar(1.7); }));
    [['far', 26], ['far', -20], ['near', 22], ['near', -26]].forEach(([s, u], i) => { const M = b.at(s, u, 20, 0), q = M.elements; b.cyl(s, 'lit', 0.5, 0.9, 8, 7, '#8793a8', M, 0, 9.4, 0); b.mover((k) => { const g = new T.SphereGeometry(3.6, 16, 6, 0, 6.2832, 0, 1.05); b.add(k, 'lit', g, '#dfe6f0', null, 0, -3, 0); b.cyl(k, 'lit', 0.1, 0.1, 3.4, 4, '#48546f', null, 0, -1.2, 0); b.ball(k, 'glow', 0.35, am, null, 0, -3, 0); }, (G, t) => { G.position.set(q[12], 14.4, q[14]); G.rotation.set(Math.PI * 0.72, Math.sin(t * 0.18 + i) * 1.1 + i, 0, 'YXZ'); }); });
  };
  /* Deadeye Canyon: a steam train through town, tumbleweeds, vultures, pumpjacks, a stagecoach. */
  X.deadeye = (b) => {
    const T = b.T, iron = '#2f2b2e', red = '#8f2f24';
    b.ring('lit', 32, 20.9, 32.3, 20.9, '#8a8482'); b.ring('lit', 34, 20.9, 34.3, 20.9, '#8a8482'); b.around(33.1, 1.9, (s, M) => b.box(s, 'lit', 0.5, 0.2, 3.9, '#5e3c26', M, 0, 20.75, 0)); b.ring('lit', 31, 19.6, 31, 20.6, '#6b4630'); b.ring('lit', 31, 20.6, 35.2, 20.6, '#5e3c26'); b.around(31.4, 6.5, (s, M) => { b.box(s, 'lit', 0.6, 15, 0.6, '#6b4630', M, 0, 12.4, 0); [9.5, 15].forEach((y, k) => b.box(s, 'lit', 8, 0.35, 0.35, '#5e3c26', M, 3.2, y + 1.5, 0, 0, 0, k ? 0.7 : -0.7)); });
    const W = (s, x, r0) => [-1, 1].forEach((e) => b.cyl(s, 'lit', r0, r0, 0.3, 12, red, null, x, r0, e * 1.35, Math.PI / 2));
    b.onTrack(33.1, 20.9, 9, 0, (s) => { b.cyl(s, 'lit', 1.5, 1.5, 7, 12, iron, null, 1.6, 2.9, 0, 0, 0, Math.PI / 2); b.box(s, 'lit', 3.4, 4, 3, red, null, -3.4, 3.2, 0); b.box(s, 'lit', 4, 0.35, 3.6, iron, null, -3.4, 5.4, 0); b.cyl(s, 'lit', 1, 0.45, 2.2, 10, iron, null, 4, 5.2, 0); b.ball(s, 'lit', 0.7, '#d9a441', null, 1.4, 4.5, 0); b.box(s, 'lit', 2, 1.4, 2.4, '#b5452f', null, 6, 1, 0, 0, 0, -0.5); b.cyl(s, 'glow', 0.5, 0.5, 0.4, 8, '#fff0b8', null, 5.4, 4.2, 0, 0, 0, Math.PI / 2); W(s, 3.6, 0.8); W(s, 1.2, 1.15); W(s, -1.4, 1.15); W(s, -4.2, 0.8); });
    for (let k = 1; k < 5; k++) b.onTrack(33.1, 20.9, 9, 1.5 + k * 10.6, (s) => { b.box(s, 'lit', 9.4, k === 1 ? 2 : 3.6, 3, k === 1 ? '#3f3a3c' : k % 2 ? '#c9a24a' : '#3f6a5a', null, 0, k === 1 ? 2 : 2.8, 0); if (k > 1) { b.box(s, 'lit', 10, 0.4, 3.5, '#4a342a', null, 0, 4.8, 0); [-1, 1].forEach((e) => { for (let i = 0; i < 4; i++) b.box(s, 'glow', 1.3, 1.2, 0.1, '#ffdf9a', null, -3.4 + i * 2.27, 3.3, e * 1.54); }); } else b.box(s, 'lit', 8.6, 0.8, 2.4, '#1c1a1c', null, 0, 3.1, 0); W(s, -3, 0.75); W(s, 3, 0.75); });
    for (let k = 0; k < 4; k++) b.onTrack(33.1, 27.6, 9, 2 + k * 4, (s) => { [0, 1, 2].forEach((j) => b.ball(s, 'soft', 1.4 + k * 0.7 + j * 0.3, '#8c7f72', null, 3 - j * 1.7, k * 1.3 + j * 0.5, 0)); });
    [0, 1, 2, 3].forEach((k) => b.mover((s) => { [0, 1, 2, 3].forEach((j) => b.add(s, 'lit', new T.TorusGeometry(0.95 - j * 0.12, 0.07, 3, 11), j % 2 ? '#a07a44' : '#c29a5c', null, 0, 0, 0, j * 0.9, j * 0.7, 0)); }, (G, t) => { const z = k % 2 ? 1 : -1, u = ((t * (4 + k * 0.6) + k * 47) % 170) - 85; G.position.set(u, 6.4 + Math.abs(Math.sin(t * 1.9 + k)) * 1.1, z * (41 + 14.6 + (k > 1 ? 1.4 : 0))); G.rotation.z = -t * 4; }));
    b.flock(6, '#2b2320', { x: 40, z: -96, r: 26, y: 62, size: 2.6, round: 30, wild: true });
    LONG.forEach((s) => [-62, 0].forEach((u, i) => { const M = b.at(s, u, 52, 0), q = M.elements; [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([x, z]) => b.box(s, 'lit', 0.45, 12, 0.45, '#5a4238', M, x * 1.7, 10.4, z * 1.4, z * 0.1, 0, x * 0.13)); b.mover((k) => { b.box(k, 'lit', 15, 0.9, 1, red); b.box(k, 'lit', 1.8, 3.6, 1.2, iron, null, 7.6, -0.7, 0); b.box(k, 'lit', 2.4, 2, 1.6, iron, null, -6.8, -0.6, 0); }, (G, t) => { G.position.set(q[12], 16.7, q[14]); G.rotation.set(0, s === 'near' ? Math.PI : 0, Math.sin(t * 1.1 + i * 2) * 0.24, 'YXZ'); }); }));
    ENDS.forEach((s) => { const N = b.at(s, 0, 15.6, 5.2); b.box(s, 'lit', 4, 2.6, 2.4, red, N, 0, 2.6, 0); b.box(s, 'lit', 4.4, 0.3, 2.8, '#e6d0a4', N, 0, 4, 0); b.box(s, 'lit', 1.2, 1, 0.1, '#3a2418', N, 0, 3, 1.22); [[-1.6, 1.2], [1.6, 1]].forEach(([x, q]) => [-1, 1].forEach((e) => b.add(s, 'lit', new T.TorusGeometry(q, 0.13, 4, 14), '#d9b46a', N, x, q, e * 1.35))); [4.2, 6.6].forEach((x) => { b.box(s, 'lit', 2, 1, 0.8, '#6b4028', N, x, 1.9, 0); b.box(s, 'lit', 0.6, 1.4, 0.5, '#6b4028', N, x + 1.1, 2.7, 0, 0, 0, -0.5); [-0.7, 0.7].forEach((e) => b.box(s, 'lit', 0.22, 1.5, 0.6, '#4a2a1a', N, x + e, 0.75, 0)); }); });
  };
  /* Farmstead: a tractor on its round, cows and sheep, sunflowers, a scarecrow, a crop duster, balloons. */
  X.farmstead = (b) => {
    const T = b.T;
    b.onTrack(14.4, 5.1, 4.2, 0, (s) => { b.box(s, 'lit', 3.4, 1.3, 1.5, '#2f8a3a', null, 1, 2, 0); b.box(s, 'lit', 1.9, 1.9, 2, '#24506a', null, -1.2, 3.1, 0); b.box(s, 'lit', 2.3, 0.25, 2.3, '#2f8a3a', null, -1.2, 4.1, 0); b.cyl(s, 'lit', 0.12, 0.12, 1.6, 5, '#2a2a2e', null, 1.8, 3.3, 0.4); [-1, 1].forEach((e) => { b.cyl(s, 'lit', 1.45, 1.45, 0.7, 14, '#22252b', null, -1.3, 1.45, e * 1.35, Math.PI / 2); b.cyl(s, 'lit', 0.7, 0.7, 0.75, 10, '#f2c53a', null, -1.3, 1.45, e * 1.35, Math.PI / 2); b.cyl(s, 'lit', 0.85, 0.85, 0.5, 12, '#22252b', null, 2.2, 0.85, e * 1, Math.PI / 2); b.cyl(s, 'lit', 0.4, 0.4, 0.55, 8, '#f2c53a', null, 2.2, 0.85, e * 1, Math.PI / 2); }); });
    b.onTrack(14.4, 5.1, 4.2, 6.4, (s) => { b.box(s, 'lit', 5, 0.4, 2.6, '#a9343a', null, 0, 1.4, 0); [[-1.2, 0], [1.2, 0], [0, 1]].forEach(([x, k]) => b.cyl(s, 'lit', 1.05, 1.05, 2.3, 11, '#e2c35c', null, x, 2.6 + k * 1.8, 0, Math.PI / 2)); [-1, 1].forEach((e) => b.cyl(s, 'lit', 0.7, 0.7, 0.4, 10, '#22252b', null, -0.6, 0.7, e * 1.5, Math.PI / 2)); });
    b.around(12, 6.6, (s, M, i) => { const N = b.moved(M, b.r(-2, 2), 5, b.r(-0.1, 0.4)); if (i % 4 === 0) cow(b, s, N, 0, 0, 0, b.r(-0.3, 0.3) + (i % 8 ? 0 : 3.1), i % 3 ? '#f3ece0' : '#9a6240'); else if (i % 4 === 2) [0, 1].forEach((k) => { b.ball(s, 'lit', 0.8, '#f6f2ea', N, k * 2, 1.1, k * 0.4, 0.8); b.box(s, 'lit', 0.45, 0.45, 0.4, '#3a3230', N, k * 2 + 0.85, 1.3, k * 0.4); [-0.35, 0.35].forEach((e) => b.box(s, 'lit', 0.16, 0.6, 0.4, '#3a3230', N, k * 2 + e, 0.3, k * 0.4)); }); });
    b.around(16.3, 1.7, (s, M, i) => { if (i % 22 > 9) return; const h = b.r(2.2, 3); b.box(s, 'lit', 0.12, h, 0.12, '#5f8a36', M, 0, 5 + h / 2, 0); b.cyl(s, 'lit', 0.7, 0.7, 0.12, 9, '#f7c52e', M, 0, 5 + h, 0.1, 1.35); b.cyl(s, 'lit', 0.32, 0.32, 0.16, 8, '#5a3a1e', M, 0, 5 + h, 0.16, 1.35); });
    LONG.forEach((s) => { const N = b.at(s, 32, 17.4, 5.2); b.box(s, 'lit', 0.25, 5, 0.25, '#7a5c3c', N, 0, 2.5, 0); b.box(s, 'lit', 4.2, 0.55, 0.5, '#c23b34', N, 0, 3.7, 0); b.box(s, 'lit', 1.3, 1.9, 0.7, '#3f5f8f', N, 0, 3, 0); b.ball(s, 'lit', 0.6, '#e8cf8a', N, 0, 4.9, 0); b.cyl(s, 'lit', 0.9, 0.9, 0.12, 10, '#8a6a34', N, 0, 5.3, 0); b.cyl(s, 'lit', 0.35, 0.5, 0.7, 8, '#8a6a34', N, 0, 5.65, 0); });
    b.circling(112, 96, 44, 48, 2, (s) => { const g = new T.SphereGeometry(1.2, 10, 8); g.scale(3, 1, 1); b.add(s, 'lit', g, '#f2c53a'); [1.5, -0.6].forEach((y) => b.box(s, 'lit', 1.9, 0.2, 11, '#c23b34', null, 0.8, y, 0)); [-1, 1].forEach((e) => b.box(s, 'lit', 0.15, 2.1, 0.15, '#39404e', null, 0.8, 0.45, e * 4)); b.box(s, 'lit', 1.2, 1.6, 0.2, '#c23b34', null, -3.2, 0.9, 0); b.box(s, 'lit', 0.15, 3.2, 0.4, '#39404e', null, 3.8, 0, 0); [0, 1, 2, 3].forEach((k) => b.ball(s, 'soft', 1 + k * 0.6, '#ffffff', null, -7 - k * 4, -0.6 - k * 0.5, 0)); }, { bank: 0.18 });
    b.balloon(-84, 66, -110, 10, ['#e8564a', '#f2c53a', '#f7f1e6', '#3f8fd2'], 0.5); b.balloon(120, 74, 74, 11, ['#38ad86', '#f7f1e6', '#f2b43a', '#f7f1e6'], 2.6); b.flock(12, '#3a3230', { r: 70, y: 36, size: 0.9, round: 50 });
  };
  /* Estadio Vida: fireworks, bands on the balcony, a carousel light wheel, candles, floating marigolds. */
  X.estadio = (b) => {
    const T = b.T, hot = ['#ff4f8b', '#ffb02e', '#19c4b4', '#8f5bff', '#ff6b3d', '#4fc3ff']; b.fireworks(hot, 0.3);
    LONG.forEach((s) => [-32, 32].forEach((u) => { const N = b.at(s, u, 11, 13.1); b.box(s, 'lit', 13, 0.5, 3.6, '#8a3f7c', N, 0, -0.2, 0); b.box(s, 'lit', 13, 0.9, 0.14, '#ffb02e', N, 0, 0.5, 1.8); for (let k = 0; k < 5; k++) { const x = -5 + k * 2.5; b.person(s, N, x, 0.05, 0, k % 2 ? '#1c1a26' : '#f4f1ea', '#1c1a26', SK[k % 4]); b.cyl(s, 'lit', 0.85, 0.85, 0.1, 12, hot[k], N, x, 1.26, 0); b.cyl(s, 'lit', 0.2, 0.34, 0.4, 8, hot[k], N, x, 1.45, 0); if (k % 2) { b.ball(s, 'lit', 0.32, '#b5652c', N, x, 0.72, 0.3, 1.1); b.box(s, 'lit', 0.9, 0.1, 0.1, '#5a3218', N, x + 0.55, 0.85, 0.32, 0, 0, 0.3); } else b.cyl(s, 'glow', 0.16, 0.04, 0.8, 7, '#ffd76a', N, x, 1, 0.55, Math.PI / 2); } }));
    b.around(10.9, 2.6, (s, M, i) => { const h = 0.5 + (i % 3) * 0.25; b.cyl(s, 'lit', 0.16, 0.18, h, 6, '#fff3dc', M, 0, 6.6 + h / 2, 0.3); b.cyl(s, 'glow', 0, 0.12, 0.36, 5, '#ffc45a', M, 0, 6.8 + h, 0.3); if (i % 4 === 0) b.ball(s, 'lit', 0.42, '#ff8f1f', M, 1.2, 6.9, 0.3, 0.7); });
    b.bigWheel(-106, 44, -82, 26, 0.92, hot, 4);
    for (let q = 0; q < 3; q++) { const P = []; for (let i = 0; i < 8; i++) P.push([b.r(-70, 70), b.r(0, 16), (b.r(0, 1) < 0.5 ? -1 : 1) * b.r(46, 60)]); b.mover((s) => P.forEach(([x, y, z], i) => { b.cyl(s, 'glow', 0.75, 0.55, 1.4, 7, hot[(i + q) % 6], null, x, y, z); b.ball(s, 'soft', 1.5, hot[(i + q) % 6], null, x, y, z); }), (G, t) => G.position.set(Math.sin(t * 0.13 + q) * 3, 30 + Math.sin(t * 0.09 + q * 2) * 7, 0)); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
