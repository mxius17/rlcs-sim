// ball physics vs real replays: start from a replay frame, simulate, compare the path (no car near the ball)
const fs = require('fs');
const segs = JSON.parse(fs.readFileSync(__dirname + '/../ballsegs.json'));
require('../../js/phys/rsweb.js')().then((M) => {
  const mesh = fs.readFileSync(__dirname + '/../arena_soccar.cmf'); const p = M._malloc(mesh.length); M.HEAPU8.set(mesh, p);
  M._rs_init(p, mesh.length); M._rs_new_arena(120);
  const st = () => { const q = M._rs_state() >> 2; return M.HEAPF32.subarray(q, q + 10); };
  const E = { air: [[], [], []], bounce: [[], [], []], wall: [[], [], []] }, marks = [15, 30, 44];
  for (const s of segs) {
    const [x, y, z] = s.p[0], [vx, vy, vz] = s.v0, w = s.w0.map((a) => a / 100);
    M._rs_set_ball(x, y, z, vx, vy, vz, w[0], w[1], w[2]);
    let tick = 0, minZ = 1e9, nearWall = false;
    s.p.forEach((q) => { minZ = Math.min(minZ, q[2]); if (Math.abs(q[0]) > 3800 || Math.abs(q[1]) > 4800 || q[2] > 1850 || Math.abs(q[0]) + Math.abs(q[1]) > 7700) nearWall = true; });
    const kind = nearWall ? 'wall' : minZ < 140 ? 'bounce' : 'air';
    marks.forEach((fi, mi) => {
      const target = Math.round(s.t[fi] * 120); M._rs_step(target - tick); tick = target;
      const b = st(), q = s.p[fi]; E[kind][mi].push(Math.hypot(b[0] - q[0], b[1] - q[1], b[2] - q[2]));
    });
  }
  const med = (a) => { a = a.slice().sort((u, v) => u - v); return a.length ? Math.round(a[Math.floor(a.length / 2)]) : '-'; };
  const p90 = (a) => { a = a.slice().sort((u, v) => u - v); return a.length ? Math.round(a[Math.floor(a.length * 0.9)]) : '-'; };
  for (const k of Object.keys(E)) console.log(k.padEnd(7), 'n', E[k][0].length, '| error after 0.5 s / 1.0 s / 1.47 s (median, 90%):', marks.map((_, i) => med(E[k][i]) + ', ' + p90(E[k][i])).join(' | '));
});
