const fs = require('fs');
const segs = JSON.parse(fs.readFileSync(__dirname + '/../ballsegs.json'));
require('../../js/phys/rsweb.js')().then((M) => {
  const mesh = fs.readFileSync(process.argv[2] || __dirname + '/../arena_soccar.cmf'); const p = M._malloc(mesh.length); M.HEAPU8.set(mesh, p);
  M._rs_init(p, mesh.length); M._rs_new_arena(120);
  const st = () => { const q = M._rs_state() >> 2; return M.HEAPF32.subarray(q, q + 10); };
  const where = {}; let n = 0, bad = 0; const errs = [];
  for (const s of segs) {
    const [x, y, z] = s.p[0], [vx, vy, vz] = s.v0, w = s.w0.map((a) => a / 100);
    M._rs_set_ball(x, y, z, vx, vy, vz, w[0], w[1], w[2]);
    let tick = 0, first = null, e = 0;
    for (let fi = 1; fi < s.p.length; fi++) {
      const target = Math.round(s.t[fi] * 120); M._rs_step(target - tick); tick = target;
      const b = st(), q = s.p[fi]; e = Math.hypot(b[0] - q[0], b[1] - q[1], b[2] - q[2]);
      if (e > 80 && !first) first = s.p[fi - 1];
    }
    n++; errs.push(e);
    if (e > 150 && first) {
      bad++; const [ax, ay, az] = first.map(Math.abs);
      const k = az > 1700 ? 'ceiling' : ax + ay > 7600 ? 'corner' : ay > 4800 && ax < 1100 ? (az > 550 ? 'above goal / crossbar' : 'goal mouth / posts') : ay > 4800 ? 'back wall' : ax > 3800 ? 'side wall' : az < 200 ? 'floor' : 'air';
      const k2 = k + (az < 300 && (ax > 3700 || ay > 4700) ? ' (low: ramp)' : '');
      where[k2] = (where[k2] || 0) + 1;
    }
  }
  errs.sort((a, b) => a - b);
  console.log('segments', n, '| end error median', Math.round(errs[n >> 1]), '90%', Math.round(errs[Math.floor(n * 0.9)]), '| bad (>150 uu)', bad, JSON.stringify(where));
});
