// the quick engine (js/engine.js) against physics games (physgames.js output): same matchups, same statistics.
// usage: node enginecmp.js <dir with physics .jsonl> [engine games per matchup]
global.window = globalThis;
require('../../js/engine.js');
const fs = require('fs'), path = require('path'), E = window.RLEngine;
const dir = process.argv[2], NE = +(process.argv[3] || 4000);
if (process.env.ENGP) { const o = JSON.parse(process.env.ENGP); for (const k of ['GOAL_SHAPE', 'MODE_GOALS', 'RLCS']) if (o[k]) Object.assign(E[k], o[k]); if (o.normal) E.GOAL_LEVELS.normal.g = o.normal; }
const stats = (games) => {
  const n = games.length, tot = games.reduce((s, g) => s + g.ga + g.gb, 0);
  const S = (f) => games.reduce((s, g) => s + f(g), 0);
  return {
    n, goals: +(tot / n).toFixed(2), winA: +(S((g) => g.ga > g.gb) / n).toFixed(3), ot: +(S((g) => g.ot) / n).toFixed(3),
    shutout: +(S((g) => g.ga === 0 || g.gb === 0) / n).toFixed(3), oneGoal: +(S((g) => Math.abs(g.ga - g.gb) === 1) / n).toFixed(3),
    shotsPerTeam: +(S((g) => g.sh[0] + g.sh[1]) / n / 2).toFixed(2), savesPerTeam: +(S((g) => g.sv[0] + g.sv[1]) / n / 2).toFixed(2),
    assistPerGoal: +(S((g) => g.as[0] + g.as[1]) / Math.max(1, tot)).toFixed(2), demos: +(S((g) => g.dm[0] + g.dm[1]) / n).toFixed(2),
    otTime: +(S((g) => (g.ot ? g.otTime : 0)) / Math.max(1, S((g) => g.ot))).toFixed(0),
  };
};
// physics
const groups = {};
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'))) for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean)) { const g = JSON.parse(l); const k = `${g.NP}v${g.NP} ${g.RA}-${g.RB}`; (groups[k] = groups[k] || []).push(g); }
// engine
const spread = [3, -1, -2];
const team = (id, r, np) => ({ id, name: id, players: Array.from({ length: np }, (_, i) => ({ name: id + i, rating: r + spread[i] })) });
const engine = (np, ra, rb, settings) => {
  const T = { settings: Object.assign({ simStyle: 'standard', goalLevel: 'normal', matchType: 'full' }, settings || {}), overrides: {}, managed: null };
  const A = team('A', ra, np), B = team('B', rb, np), out = [];
  for (let i = 0; i < NE; i++) {
    const r = E.simSeries(T, { id: 'm', a: 'A', b: 'B', bo: 1 }, (id) => (id === 'A' ? A : B)), g = r.games[0];
    const c = (side, type) => g.events.filter((e) => e.type === type && e.side === side).length;
    const sh = (s) => c(s, 'goal') + c(s, 'save') + g.events.filter((e) => e.type === 'miss' && e.side === s && e.blocked).length;
    out.push({ ga: g.ga, gb: g.gb, ot: g.ot, otTime: g.otTime, sh: [sh('A'), sh('B')], sv: [c('B', 'save'), c('A', 'save')], as: [g.events.filter((e) => e.type === 'goal' && e.side === 'A' && e.assist).length, g.events.filter((e) => e.type === 'goal' && e.side === 'B' && e.assist).length], dm: [c('A', 'demo'), c('B', 'demo')] });
  }
  return out;
};
for (const k of Object.keys(groups).sort()) {
  const [m, rr] = k.split(' '), np = +m[0], [ra, rb] = rr.split('-').map(Number);
  console.log(k.padEnd(12), 'PHYS  ', JSON.stringify(stats(groups[k])));
  console.log(''.padEnd(12), 'ENGINE', JSON.stringify(stats(engine(np, ra, rb, process.env.ENG ? JSON.parse(process.env.ENG) : null))));
}
