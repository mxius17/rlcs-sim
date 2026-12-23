/*
 * RLStadiums - the arenas a series is played in, one per game (each season has its own rotation, more arenas in
 * js/stadiums2.js), and what stands around the pitch in each: sky, light,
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
      soft: new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
    };
    this.rs = 7; // the same arena looks the same every time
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
    Object.keys(this.buf).forEach((key) => { const [side, kind] = key.split('|'), B = this.buf[key], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(B.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(B.c, 3)); if (this.mats[kind].map) g.setAttribute('uv', new T.Float32BufferAttribute(B.uv, 2)); const m = new T.Mesh(g, this.mats[kind]); if (kind === 'soft') m.renderOrder = 2; this.sides[side].add(m); });
    this.buf = {};
  };

  /* ================= shared pieces ================= */
  /** The sky all round. o: { top, mid, low, ground, sun: [across 0-1, height 0-1, size, colour], clouds, stars, cloudCol } */
  BP.sky = function (o) {
    const T = this.T, self = this, tx = this.H.canvasTex(T, 1024, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, o.top); gr.addColorStop(0.3, o.mid); gr.addColorStop(0.5, o.low); gr.addColorStop(0.56, o.ground || o.low); gr.addColorStop(1, o.ground || o.low); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < (o.stars || 0); i++) { g.fillStyle = `rgba(255,255,255,${self.r(0.2, 0.9).toFixed(2)})`; const s = self.r(0.6, 1.7); g.fillRect(self.r(0, w), Math.pow(self.r(0, 1), 1.3) * h * 0.46, s, s); }
      if (o.sun) { const [u, v, s, c] = o.sun, x = u * w, y = (0.5 - v * 0.5) * h, q = g.createRadialGradient(x, y, 0, x, y, s * 6); q.addColorStop(0, c); q.addColorStop(0.16, c); q.addColorStop(0.2, c.replace(/[\d.]+\)$/, '0.42)')); q.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(x - s * 6, y - s * 6, s * 12, s * 12); }
      for (let i = 0; i < (o.clouds || 0); i++) { const x = self.r(0, w), y = h * self.r(0.27, 0.47), s = self.r(16, 44); for (let k = 0; k < 9; k++) { const a = x + self.r(-1.7, 1.7) * s, b = y + self.r(-0.22, 0.16) * s, r = s * self.r(0.35, 0.8), q = g.createRadialGradient(a, b, 0, a, b, r); q.addColorStop(0, (o.cloudCol || 'rgba(255,255,255,A)').replace('A', '0.32')); q.addColorStop(1, (o.cloudCol || 'rgba(255,255,255,A)').replace('A', '0')); g.fillStyle = q; g.save(); g.translate(0, b * 0.45); g.scale(1, 0.55); g.fillRect(a - r, b - r, r * 2, r * 2); g.restore(); } }
    });
    const m = new T.Mesh(new T.SphereGeometry(440, 40, 20), new T.MeshBasicMaterial({ map: tx, side: T.BackSide, fog: false, depthWrite: false })); m.renderOrder = -5; this.group.add(m);
  };
  BP.ground = function (col, y, size) { const T = this.T, m = new T.Mesh(new T.PlaneGeometry(size || 760, size || 760), new T.MeshLambertMaterial({ color: new T.Color(col).convertSRGBToLinear(), polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 })); m.rotation.x = -Math.PI / 2; m.position.y = y == null ? -1 : y; this.group.add(m); };
  /** The event's LED boards right behind the glass. */
  BP.boards = function (off, y1, y2) { if (!this.mats.board) this.mat('board', this.H.boards()); this.ring('board', off, y1, off + 0.4, y2, '#ffffff', { rep: 42 }); };
  /** The people in the seats. seat: the colour of the rows; day: 0 (night, dark clothes, phone lights) to 1 (daylight). */
  BP.crowd = function (seat, day) {
    const self = this, H = this.H, th = H.theme, fans = [H.BLUE, H.ORANGE, H.BLUE, H.ORANGE, '#f1f3f6', '#f3c93a'].concat(th ? [th.a, th.c || th.a] : []), plain = day > 0.5 ? ['#4a5a78', '#8b5a4a', '#d9d4c8', '#3f6f5a', '#6d6f7c', '#a9b7c8'] : ['#2c3448', '#433846', '#3a4452', '#54505e'];
    this.crowdCol = '#ffffff';
    this.mat('crowd', H.canvasTex(this.T, 1024, 256, (g, w, h) => {
      g.fillStyle = seat; g.fillRect(0, 0, w, h);
      for (let q = 0; q < 14; q++) { const y = (q * h) / 14, rh = h / 14; g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, y, w, rh * 0.3); g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, y + rh * 0.86, w, rh * 0.14);
        for (let x = self.r(0, 6); x < w; x += self.r(8.5, 12.5)) { if (self.r(0, 1) < 0.1) continue; const c = self.r(0, 1) < 0.55 ? self.pick(fans) : self.pick(plain), up = self.r(0, 1) < 0.16 ? 3 : 0; g.globalAlpha = 0.4 + 0.55 * day + self.r(-0.06, 0.06); g.fillStyle = c; g.fillRect(x, y + rh * 0.48 - up, 7.5, rh * 0.5 + up); if (up) { g.fillRect(x - 1.5, y + rh * 0.12, 2, 8); g.fillRect(x + 7, y + rh * 0.12, 2, 8); } g.fillStyle = self.pick(['#e0b896', '#c08c66', '#8d5f42', '#f0cfb0']); g.fillRect(x + 1.8, y + rh * 0.18 - up, 4.2, 5.4); } }
      g.globalAlpha = 1; for (let i = 0; i < (1 - day) * 130; i++) { g.fillStyle = '#ffffff'; g.globalAlpha = self.r(0.5, 1); g.fillRect(self.r(0, w), self.r(0, h), 2.4, 2.4); } g.globalAlpha = 1;
      for (let i = 0; i < 4; i++) { const x = (i + 0.5) * 256; g.fillStyle = 'rgba(0,0,0,0.30)'; g.fillRect(x, 0, 13, h); } // the stairs
    }));
  };
  /** A tier of seats full of people. */
  BP.tier = function (o1, y1, o2, y2, sides, col) { this.ring('crowd', o1, y1, o2, y2, col || this.crowdCol, { rep: 62, sides, v1: Math.min(1, Math.hypot(o2 - o1, y2 - y1) / 17) }); };
  /** The arena's own name on a panel. */
  BP.sign = function (kind, text, bg, fg, w, h, font) {
    this.mat(kind, this.H.canvasTex(this.T, 1024, Math.round((1024 * h) / w), (g, cw, ch) => { g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = ch * 0.62; do { g.font = `${font || '800 italic'} ${Math.round(s)}px "Barlow Condensed", "Inter Tight", Impact, sans-serif`; s *= 0.94; } while (g.measureText(text).width > cw * 0.9 && s > 8); g.fillText(text, cw / 2, ch / 2 + ch * 0.03); }));
  };
  BP.tree = function (side, M, x, z, s, leaf, trunk) { this.cyl(side, 'lit', 0.16 * s, 0.26 * s, 2.4 * s, 5, trunk || '#5a4030', M, x, 1.2 * s, z); [[0, 3, 0, 1.4], [0.9, 2.6, 0.3, 1], [-0.8, 2.7, -0.3, 1.05]].forEach(([a, b, c, r], i) => this.ball(side, 'lit', r * s, Array.isArray(leaf) ? leaf[i % leaf.length] : leaf, M, x + a * s, b * s, z + c * s, 0.8)); };
  BP.palm = function (side, M, x, z, s) { this.cyl(side, 'lit', 0.14 * s, 0.24 * s, 5 * s, 5, '#7a5c3c', M, x, 2.5 * s, z); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; this.box(side, 'lit', 2.5 * s, 0.07 * s, 0.55 * s, i % 2 ? '#3d7a3a' : '#4f8f45', M, x + Math.cos(a) * 1.05 * s, 4.85 * s, z + Math.sin(a) * 1.05 * s, 0, -a, -0.42); } };
  /** A curved, upswept roof (w x d at the eaves, h high). */
  BP.roof = function (side, w, d, h, curl, col, M, x, y, z, top) {
    const T = this.T, R = 6, S = 6, pos = [], pt = (k, u, t) => { const q = 1 - t * (1 - (top || 0.12)), lift = curl * Math.pow(Math.abs(u), 4) * Math.pow(1 - t, 2), hy = h * Math.pow(t, 1.45) + lift, a = (w / 2) * q, b = (d / 2) * q; return k === 0 ? [u * a, hy, b] : k === 1 ? [a, hy, -u * b] : k === 2 ? [-u * a, hy, -b] : [-a, hy, u * b]; };
    for (let k = 0; k < 4; k++) for (let r = 0; r < R; r++) for (let s = 0; s < S; s++) { const u0 = -1 + (2 * s) / S, u1 = -1 + (2 * (s + 1)) / S, t0 = r / R, t1 = (r + 1) / R; pos.push(...pt(k, u0, t0), ...pt(k, u1, t0), ...pt(k, u1, t1), ...pt(k, u0, t0), ...pt(k, u1, t1), ...pt(k, u0, t1)); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); this.add(side, 'lit', g, col, M, x, y, z);
  };
  BP.arch = function (side, kind, r, tube, col, M, x, y, z, sy) { const g = new this.T.TorusGeometry(r, tube, 5, 14, Math.PI); if (sy) g.scale(1, sy, 1); this.add(side, kind, g, col, M, x, y, z); };
  /** Mountains, hills or towers far off, all round. */
  BP.peaks = function (n, r0, r1, h0, h1, col, y) { for (let i = 0; i < n; i++) { const a = ((i + this.r(-0.3, 0.3)) / n) * Math.PI * 2, R = this.r(r0, r1), h = this.r(h0, h1); this.cyl('all', 'lit', 0, h * this.r(0.75, 1.15), h, 6, typeof col === 'function' ? col : this.pick([].concat(col)), null, Math.cos(a) * R, (y || -2) + h / 2, Math.sin(a) * R, 0, this.r(0, 3), 0); } };
  BP.beam = function (x, y, z, len, r, col, tx, tz, sp) { // a searchlight in the sky, slowly sweeping
    const T = this.T, g = new T.CylinderGeometry(r, r * 0.12, len, 12, 1, true); g.translate(0, len / 2, 0); const c = new T.Color(col), P = g.attributes.position, a = []; for (let i = 0; i < P.count; i++) { const f = 1 - P.getY(i) / len; a.push(c.r * f, c.g * f, c.b * f); } g.setAttribute('color', new T.Float32BufferAttribute(a, 3));
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); m.position.set(x, y, z); m.rotation.set(tx, 0, tz); this.group.add(m);
    this.anim.push((t) => { m.rotation.x = tx + Math.sin(t * sp) * 0.16; m.rotation.z = tz + Math.cos(t * sp * 0.8) * 0.2; });
  };
  /** Windows, some of them lit. */
  BP.windows = function (kind, wall, lights, share, o) {
    const self = this, O = o || {}; this.mat(kind, this.H.canvasTex(this.T, 256, 256, (g, w, h) => { g.fillStyle = wall; g.fillRect(0, 0, w, h); const nx = O.nx || 8, ny = O.ny || 12, cw = w / nx, ch = h / ny; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const on = self.r(0, 1) < share; g.fillStyle = on ? self.pick(lights) : O.off || 'rgba(255,255,255,0.05)'; g.globalAlpha = on ? self.r(0.45, 1) : 1; g.fillRect(i * cw + cw * 0.18, j * ch + ch * 0.22, cw * (O.wide || 0.64), ch * 0.54); } g.globalAlpha = 1; }));
  };

  /* ================= the seven arenas ================= */
  const BUILD = {};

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
    b.ring('lit', 15.4, 23.6, 19, 23.6, '#2c2457'); b.ring('glow', 15.3, 23.2, 15.3, 24, '#28e0ff'); b.ring('glow', 15.6, 24.6, 15.6, 25.8, (i) => (i % 9 < 3 ? '#fff1c9' : '#2c2457')); b.around(17.4, 21, (s, M) => b.box(s, 'lit', 1, 18, 1, '#2c2457', M, 0, 14.4, 0)); // the train line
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
    const st = byId(id), b = new Builder(H); BUILD[st.id](b); b.done();
    return { id: st.id, group: b.group, look: b.look, turf: b.turf,
      see(p) { b.sides.near.visible = p.z < HZ + 2.5 && !(p.y > 24 && p.z > 16); /* (nor over a high camera's shoulder) */ b.sides.far.visible = p.z > -HZ - 2.5; b.sides.blue.visible = p.x > -HX + 0.5; b.sides.orange.visible = p.x < HX - 0.5; },
      tick(t) { b.anim.forEach((f) => f(t)); },
      dispose() { b.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); } };
  }
  /** Another arena: its card (as in LIST) and the function that builds it. */
  const add = (card, fn) => { LIST.push(card); BUILD[card.id] = fn; };
  global.RLStadiums = { list: LIST, get: byId, forGame, rotation, changes, add, build, mow };
})(typeof window !== 'undefined' ? window : globalThis);
