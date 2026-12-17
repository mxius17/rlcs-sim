// goal styles as physics games produce them (js/phys/physpitch.js goalStyle), split by solo / assisted.
// usage: node goalstyles.js NP games rating
global.window = globalThis;
require('../../js/engine.js'); require('../../js/pitch.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js'); require('../../js/phys/physpitch.js');
const [NP, G, R] = process.argv.slice(2).map(Number);
const mk = (id) => ({ id, name: id, players: [0, 1, 2].slice(0, NP).map((i) => ({ name: id + i, rating: R || 88 })) });
const A = mk('A'), B = mk('B'), P = new RLPhysPitch(null, A, B);
const wait = () => new Promise((r) => { const f = () => (P.ready ? r() : setTimeout(f, 20)); f(); });
wait().then(() => {
  const c = { solo: {}, assist: {} }; let n = 0, t0 = Date.now();
  for (let k = 0; k < G; k++) {
    const g = RLPhysPitch.newGameRecord(A, B); P.kickoff(); P.playOut(g, 0);
    g.events.filter((e) => e.type === 'goal').forEach((e) => { const s = e.assist ? c.assist : c.solo; s[e.style] = (s[e.style] || 0) + 1; n++; });
  }
  console.log(JSON.stringify({ NP, G, goals: n, ms: Date.now() - t0, c }));
});
