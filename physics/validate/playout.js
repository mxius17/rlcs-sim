global.window = globalThis;
require('../../js/engine.js'); require('../../js/pitch.js');
require('../../js/phys/rsweb.js'); require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js'); require('../../js/phys/physpitch.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
const mk = (id) => ({ id, name: id, players: [0, 1, 2].map((i) => ({ name: id + i, rating: 88 })) });
const A = mk('A'), B = mk('B'), P = new RLPhysPitch(null, A, B);
const wait = () => new Promise((r) => { const f = () => (P.ready ? r() : setTimeout(f, 20)); f(); });
wait().then(() => {
  for (let k = 0; k < 2; k++) {
    const g = RLPhysPitch.newGameRecord(A, B), t0 = Date.now(); P.kickoff(); P.playOut(g, 0);
    console.log('game', g.ga + '-' + g.gb, g.ot ? 'OT ' + g.otTime.toFixed(1) : '', 'events', g.events.length, JSON.stringify(g.events.reduce((a, e) => (a[e.type] = (a[e.type] || 0) + 1, a), {})), 'took', Date.now() - t0, 'ms');
  }
});
