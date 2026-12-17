// how long the goal of the tournament re-run (js/app.js reenactGoal) takes to find a goal by the same scorer the same way
global.window = globalThis;
require('../../js/engine.js'); require('../../js/pitch.js');
globalThis.RocketSimWasm = require('../../js/phys/rsweb.js');
require('../../js/phys/arena.js'); require('../../js/phys/rlphys.js'); require('../../js/phys/rlu.js'); require('../../js/phys/bots.js'); require('../../js/phys/physpitch.js');
const NP = +process.argv[2], N = +process.argv[3] || 10;
const mk = (id, r) => ({ id, name: id, players: [0, 1, 2].slice(0, NP).map((i) => ({ name: id + i, rating: r })) });
const A = mk('A', 88), B = mk('B', 86), P = new RLPhysPitch(null, A, B);
const wait = () => new Promise((r) => { const f = () => (P.ready ? r() : setTimeout(f, 20)); f(); });
wait().then(() => {
  const out = [];
  for (let k = 0; k < N; k++) {
    const side = Math.random() < 0.5 ? 'A' : 'B', T = side === 'A' ? A : B, sc = T.players[Math.floor(Math.random() * NP)].name;
    const mates = T.players.map((p) => p.name).filter((n) => n !== sc), assist = NP > 1 && Math.random() < 0.4 ? mates[Math.floor(Math.random() * mates.length)] : '';
    const t0 = Date.now(); let game = null, hit = null, simT = 0;
    while (!hit && Date.now() - t0 < 60000) {
      if (!game) { game = RLPhysPitch.newGameRecord(A, B); P.hidden = true; P.playStart(game, 0); }
      const over = P.playSome(48);
      hit = (P.reels || []).find((x) => x.event.side === side && !!x.event.assist === !!assist); P.reels = [];
      if (over) game = null;
    }
    out.push({ ms: Date.now() - t0, found: !!hit, assist: !!assist, style: hit && hit.event.style, frames: hit && hit.reel.frames.length });
  }
  const ms = out.map((o) => o.ms).sort((a, b) => a - b);
  console.log(NP + 'v' + NP, 'found', out.filter((o) => o.found).length + '/' + N, 'median', ms[N >> 1], 'p90', ms[Math.floor(N * 0.9)], 'max', ms[N - 1], JSON.stringify(out.map((o) => [o.ms, o.assist ? 'a' : 's', o.style, o.frames])));
});
