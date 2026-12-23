/* More arenas for the map rotation (js/stadiums.js has the builder and the rotation itself). Own designs from simple shapes. */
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
    ['far', 'near'].forEach((s) => { for (let k = -2; k <= 1; k++) { const M = b.at(s, k * 14.6 + 4, 16.7, 15.3); b.box(s, 'lit', 14, 3.2, 2.3, '#c9ced2', M, 0, 1.8, 0); b.box(s, 'glow', 12.6, 1.1, 0.1, '#ffe9b4', M, 0, 2.3, 1.2); b.box(s, 'lit', 14, 0.5, 2.4, '#c23b34', M, 0, 0.9, 0); } });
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
    const mesa = (a, q, r, h) => { const x = Math.cos(a) * q, z = Math.sin(a) * q; [[0.36, 1, 0.92, '#b5532f'], [0.3, 0.9, 0.86, '#d17a48'], [0.24, 0.85, 0.8, '#a84a2c'], [0.1, 0.79, 0.76, '#dc8f58']].reduce((y, [f, r0, r1, c]) => { b.cyl('all', 'lit', r * r1, r * r0, h * f, 9, c, null, x, y + (h * f) / 2, z); return y + h * f; }, 0); };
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
