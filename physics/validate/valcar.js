// RocketSim's car vs what the replays show (dodge spin and float, dodge speed gain, air roll)
const fs = require('fs');
require('../../js/phys/rsweb.js')().then((M) => {
  const mesh = fs.readFileSync(__dirname + '/../arena_soccar.cmf'); const p = M._malloc(mesh.length); M.HEAPU8.set(mesh, p);
  M._rs_init(p, mesh.length); M._rs_new_arena(120); M._rs_add_car(0); M._rs_kickoff(1);
  const cp = M._malloc(80); const setCar = (a) => { M.HEAPF32.set(a, cp >> 2); M._rs_set_car(0, cp); };
  const st = () => { const q = M._rs_state() >> 2; return Array.from(M.HEAPF32.subarray(q + 16, q + 16 + 40)); };
  const ctl = (o) => M._rs_controls(0, o.t || 0, o.s || 0, o.p || 0, o.y || 0, o.r || 0, o.j ? 1 : 0, o.b ? 1 : 0, 0);
  for (const v0 of [0, 800, 1300, 1800, 2200]) {
    M._rs_set_ball(0, 0, 93, 0, 0, -1, 0, 0, 0);
    setCar([0, -2000, 17, 0, 1, 0, -1, 0, 0, 0, 0, 1, 0, v0, 0, 0, 0, 0, 100]); for (let i = 0; i < 30; i++) { ctl({ t: v0 ? 1 : 0 }); M._rs_step(1); }
    // jump, release, dodge forward (as players do: tap jump, tap again with the stick forward)
    const w = [], vz = []; let s = st(); const h0 = Math.hypot(s[12], s[13]); let h6 = 0;
    for (let i = 0; i < 170; i++) { ctl({ t: 1, j: i < 4 || (i >= 12 && i < 15), p: i >= 12 ? -1 : 0 }); M._rs_step(1); s = st(); if (i >= 12 && (i - 12) % 4 === 0) { w.push(Math.hypot(s[15], s[16], s[17]).toFixed(2)); vz.push(Math.round(s[14])); } if (i === 12 + 24) h6 = Math.hypot(s[12], s[13]); }
    if (v0 === 1300) { console.log('dodge |w| per 1/30 s:', w.slice(0, 40).join(' ')); console.log('vz per 1/30 s:', vz.slice(0, 16).join(' ')); }
    console.log('start speed', Math.round(h0), '-> speed gain 0.2 s into the dodge', Math.round(h6 - h0));
  }
  // air roll rate
  setCar([0, 0, 1000, 0, 1, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 100]); let mx = 0;
  for (let i = 0; i < 120; i++) { ctl({ r: 1 }); M._rs_step(1); const s = st(); mx = Math.max(mx, Math.hypot(s[15], s[16], s[17])); }
  console.log('air roll max |w|', mx.toFixed(2));
});
