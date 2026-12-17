// mechanics execution suite: half-flip, recoveries, front flip, aerial accuracy. usage: node mech.js [part] (P_JSON env)
global.window = globalThis;
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js');
const { Bot } = RLBots; if (process.env.P_JSON) Object.assign(RLBots.P, JSON.parse(process.env.P_JSON));
const len = (a) => Math.hypot(a[0], a[1], a[2]), deg = (x) => Math.round(x * 57.3);
let seed = 17; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const part = process.argv[2] || 'all';
RLPhys.load().then((phys) => {
  const blank = () => ({ throttle: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, handbrake: false });
  // ---- half-flip: from rest and from backing up; turned within 15 deg, on the ground, speed 1.0 / 1.5 s in
  if (part === 'all' || part === 'half') {
    const rows = [];
    for (const [v0, roll] of [[0, 1], [80, 1], [-300, 1], [-600, -1], [-900, 1]]) {
      phys.newMatch(1, 0, 1); phys.setCar(0, { p: [0, 0, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, v0, 0], boost: 50 });
      const b = new Bot(0, 0, 92); b.startSeq('halfflip', { roll }); let tDone = null, s10 = 0, s15 = 0, landUp = null;
      for (let t = 1; t <= 180; t++) {
        const S = phys.read(), o = blank(); if (b.seq) b.runSeq(S.cars[0], 1 / 120, o); else { o.throttle = 1; o.boost = true; }
        phys.control(0, o); phys.step(1); const c = phys.read().cars[0];
        if (tDone === null && c.onGround && t > 30 && c.f[1] < -0.966 && c.u[2] > 0.95) tDone = t / 120;
        if (landUp === null && c.onGround && t > 30) landUp = deg(Math.acos(Math.max(-1, Math.min(1, c.u[2]))));
        if (t === 120) s10 = -c.v[1]; if (t === 180) s15 = -c.v[1];
      }
      rows.push(`v0 ${v0} roll ${roll}: turned+landed ${tDone ? tDone.toFixed(2) + ' s' : 'NO'} | tilt at landing ${landUp}deg | speed back 1.0s ${Math.round(s10)} 1.5s ${Math.round(s15)}`);
    }
    console.log('HALF-FLIP (pro: ~0.9-1.1 s, ~1100+ by 1.5 s)\n  ' + rows.join('\n  '));
  }
  // ---- recoveries: thrown up tumbling; wheels-down landings, mean tilt, speed kept
  if (part === 'all' || part === 'rec') {
    let good = 0, n = 0; const tilts = [];
    for (let k = 0; k < 24; k++) {
      phys.newMatch(1, 0, 1);
      const a = rnd() * 6.28, b2 = rnd() * 6.28, f = [Math.cos(a) * Math.cos(b2), Math.sin(a) * Math.cos(b2), Math.sin(b2)];
      let u = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]; const fu = u[0] * f[0] + u[1] * f[1] + u[2] * f[2]; u = u.map((x, i) => x - fu * f[i]); const ul = len(u); u = u.map((x) => x / ul);
      const r = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]];
      phys.setCar(0, { p: [(rnd() - 0.5) * 3000, (rnd() - 0.5) * 4000, 300 + rnd() * 500], f, r: r.map((x) => -x), u, v: [(rnd() - 0.5) * 1600, (rnd() - 0.5) * 1600, 200 + rnd() * 400], w: [(rnd() - 0.5) * 8, (rnd() - 0.5) * 8, (rnd() - 0.5) * 8], boost: 0 });
      phys.setBall([0, 4500, 93], [0, 0, -1]);
      const bot = new Bot(0, 0, 92); let landed = null;
      for (let t = 0; t < 360 && landed === null; t++) {
        const S = phys.read(), pred = phys.predict(60, 3); phys.control(0, bot.think(S, pred, 'support', 1 / 120)); phys.step(1);
        const c = phys.read().cars[0]; if (c.onGround && t > 10) landed = deg(Math.acos(Math.max(-1, Math.min(1, c.u[2]))));
      }
      n++; if (landed !== null) { tilts.push(landed); if (landed < 20) good++; }
    }
    console.log(`RECOVERY: wheels-down landings ${good}/${n} | tilt at touchdown median ${tilts.sort((x, y) => x - y)[tilts.length >> 1]}deg`);
  }
  // ---- front flip: speed gain and heading kept
  if (part === 'all' || part === 'flip') {
    const rows = [];
    for (const v0 of [500, 1000, 1500]) {
      phys.newMatch(1, 0, 1); phys.setCar(0, { p: [0, -3000, 17], f: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1], v: [0, v0, 0], boost: 0 });
      const b = new Bot(0, 0, 92); b.startSeq('dodge', { fx: 1, rx: 0 }); let vmax = 0, land = null;
      for (let t = 1; t <= 180; t++) { const S = phys.read(), o = blank(); if (b.seq) b.runSeq(S.cars[0], 1 / 120, o); else o.throttle = 1; phys.control(0, o); phys.step(1); const c = phys.read().cars[0]; vmax = Math.max(vmax, len(c.v)); if (land === null && c.onGround && t > 30) land = { t: t / 120, up: deg(Math.acos(Math.min(1, c.u[2]))), v: Math.round(len(c.v)) }; }
      rows.push(`v0 ${v0}: peak ${Math.round(vmax)} (+${Math.round(vmax - v0)}) | lands ${land ? land.t.toFixed(2) + 's tilt ' + land.up + 'deg speed ' + land.v : 'NO'}`);
    }
    console.log('FRONT FLIP (game: +500 forward, lands ~1.1-1.3 s)\n  ' + rows.join('\n  '));
  }
});
