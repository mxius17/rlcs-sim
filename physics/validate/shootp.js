// pooled shooting bench: 4 seeds in parallel; usage: node shootp.js '<P_JSON>' [n per seed]
const { execFile } = require('child_process');
const cfg = process.argv[2] || '{}', n = process.argv[3] || '60';
Promise.all([5, 8, 13, 21].map((sd) => new Promise((res) => execFile('node', ['shoot.js', n], { cwd: __dirname, env: Object.assign({}, process.env, { P_JSON: cfg, SEED: String(sd) }), maxBuffer: 1e7 }, (e, out) => res(out))))).then((outs) => {
  let t = 0, g = 0, N = 0; const miss = {}, fe = [], ne = [];
  for (const o of outs) {
    const m = o.match(/touched (\d+)\/(\d+) \| scored with the first touch (\d+)/); t += +m[1]; N += +m[2]; g += +m[3];
    const ms = JSON.parse(o.match(/misses (\{.*\})/)[1]); for (const k in ms) miss[k] = (miss[k] || 0) + ms[k];
    const f = o.match(/flip: n (\d+) \|err\| 50\/75\/90 (\d+)/), nf = o.match(/noflip: n (\d+) \|err\| 50\/75\/90 (\d+)/);
    if (f) fe.push([+f[1], +f[2]]); if (nf) ne.push([+nf[1], +nf[2]]);
  }
  const wm = (a) => { const n = a.reduce((x, y) => x + y[0], 0); return `n ${n} median err ~${Math.round(a.reduce((x, y) => x + y[0] * y[1], 0) / Math.max(1, n))}`; };
  console.log(cfg, `touched ${t}/${N} goals ${g} (${(g / N * 100).toFixed(1)}% of cases, ${(g / t * 100).toFixed(1)}% of touches) | flip ${wm(fe)} | no flip ${wm(ne)} | misses ${JSON.stringify(miss)}`);
});
