/*
 * RLStats - what a player is good at: 27 stats in six groups (speed, shooting, passing, mechanics, defending, game sense),
 * and a playstyle. The overall rating is worked out from them: the average of the six groups, with the ones that matter
 * most for the playstyle counting more. The 1v1 and 2v2 ratings come from the same stats with other weights.
 *
 * There is no public source that measures players like this, so the stats are our own estimates: every player's profile is
 * laid out from the name (always the same one; for well-known pros the playstyle is set by hand in KNOWN) and set to the
 * level where the overall comes out at the rating in the data. Stats set by hand (p.st) win over that; the rating is then
 * calculated from them. Nothing is stored for the others, so careers and old saves need no change.
 *
 * Used by: js/engine.js (who scores, assists, saves; attack against defence), js/phys/bots.js (what a player tries and how
 * well he does it), js/app.js and js/career.js (the stats page).
 */
(function (global) {
  'use strict';
  const CATS = [
    { k: 'spd', n: 'Speed', st: [['spe', 'Top speed'], ['rec', 'Recoveries'], ['bst', 'Boost control'], ['kic', 'Kickoffs']] },
    { k: 'sho', n: 'Shooting', st: [['fin', 'Finishing'], ['pow', 'Shot power'], ['tap', 'Double taps'], ['red', 'Redirects']] },
    { k: 'pas', n: 'Passing', st: [['vis', 'Vision'], ['pac', 'Pass accuracy'], ['cen', 'Centres'], ['tch', 'First touch']] },
    { k: 'mec', n: 'Mechanics', st: [['aer', 'Aerials'], ['drb', 'Dribbling'], ['flk', 'Flicks'], ['adr', 'Air dribbles'], ['rst', 'Flip resets'], ['wal', 'Wall & ceiling']] },
    { k: 'def', n: 'Defending', st: [['sav', 'Saves'], ['sha', 'Shadowing'], ['chl', 'Challenges'], ['clr', 'Clears']] },
    { k: 'sen', n: 'Game sense', st: [['rot', 'Rotation'], ['rea', 'Reactions'], ['cmp', 'Composure'], ['agg', 'Aggression']] },
  ];
  const KEYS = CATS.flatMap((c) => c.st.map((s) => s[0])), NAME = Object.fromEntries(CATS.flatMap((c) => c.st)), CAT = Object.fromEntries(CATS.flatMap((c) => c.st.map((s) => [s[0], c.k])));
  /** Playstyles: what stands out (points against the player's own level) and which groups count most in the overall. */
  const STYLES = {
    striker: { n: 'Finisher', d: 'First to the chance and clinical with it. Tracks back less.', key: ['sho'], o: { fin: 9, pow: 8, tap: 5, red: 6, aer: 2, sav: -7, sha: -7, clr: -4, rot: -5, vis: -4, agg: 3 } },
    playmaker: { n: 'Playmaker', d: 'Sees the pass early and makes the others better.', key: ['pas', 'sen'], o: { vis: 10, pac: 9, cen: 8, tch: 6, rot: 4, cmp: 3, fin: -4, pow: -5, rst: -7, adr: -6, agg: -5 } },
    anchor: { n: 'Anchor', d: 'Last man back. Reads the danger and rarely gives anything away.', key: ['def', 'sen'], o: { sav: 6, sha: 9, clr: 7, chl: 4, rot: 9, cmp: 5, bst: 5, rst: -9, adr: -8, flk: -5, tap: -6, red: -4, agg: -7 } },
    keeper: { n: 'Shot-stopper', d: 'Makes the save nobody expects.', key: ['def'], o: { sav: 12, rea: 9, clr: 7, sha: 3, cmp: 3, fin: -7, tap: -7, adr: -6, flk: -5, vis: -2, agg: -4 } },
    freestyler: { n: 'Freestyler', d: 'Flip resets, ceiling shots, air dribbles: the harder the better.', key: ['mec', 'sho'], o: { rst: 13, adr: 10, wal: 9, aer: 6, tap: 5, flk: 3, sha: -8, rot: -8, clr: -5, chl: -4, pac: -4, cmp: -2 } },
    aerial: { n: 'Aerial ace', d: 'Lives in the air: redirects, double taps, high balls.', key: ['mec', 'sho'], o: { aer: 12, red: 9, tap: 9, adr: 5, pow: 3, drb: -9, flk: -8, sha: -5, chl: -3, tch: -2 } },
    dribbler: { n: 'Dribbler', d: 'Ball on the roof, then the flick. Hard to take off them.', key: ['mec'], o: { drb: 13, flk: 12, tch: 7, cmp: 4, chl: 3, red: -7, spe: -5, vis: -4, tap: -4, aer: -3, rst: -2 } },
    speedster: { n: 'Speedster', d: 'Always first. Presses, recovers and arrives again.', key: ['spd'], o: { spe: 11, rec: 9, kic: 7, bst: 4, chl: 4, red: 3, drb: -7, flk: -6, cmp: -5, pac: -4, wal: -2 } },
    enforcer: { n: 'Enforcer', d: 'Makes space with demos and wins the fifty-fifties.', key: ['def', 'spd'], o: { agg: 17, chl: 10, spe: 5, clr: 4, pow: 4, rst: -9, adr: -8, flk: -5, vis: -4, tap: -4 } },
    freestyle: { n: 'Freestyle specialist', d: 'Nothing but mechanics. Lives for the perfect goal, not for the scoreboard.', key: ['mec'], only: 'mec', o: { rst: 26, adr: 25, wal: 25, flk: 24, aer: 23, drb: 19, tap: 14, fin: -4, red: -6, sha: -26, rot: -30, clr: -24, chl: -22, sav: -26, pac: -20, vis: -18, cen: -18, kic: -14, agg: -14 } },
    complete: { n: 'All-rounder', d: 'No weakness: does whatever the play needs.', key: [], o: {} },
  };
  const SK = Object.keys(STYLES);
  /** A sign for each playstyle, and its signature moves: what the match calls out when he does it (js/phys/physpitch.js tells). */
  const ICON = { striker: '🎯', playmaker: '🧠', anchor: '⚓', keeper: '🧤', freestyler: '🤸', aerial: '🚀', dribbler: '🎩', speedster: '⚡', enforcer: '💥', freestyle: '🎪', complete: '⭐' };
  const SIG = {
    striker: { shot: 'Shot', goal: 'Finish', volley: 'First time' }, playmaker: { pass: 'Pass', assist: 'Assist' }, anchor: { save: 'Save', clear: 'Clear' }, keeper: { save: 'Big save' },
    freestyler: { reset: 'Flip reset', carry: 'Air dribble', ceiling: 'Ceiling shot', wall: 'Off the wall' }, aerial: { aerial: 'Aerial', redirect: 'Redirect', dtap: 'Double tap' }, dribbler: { roof: 'Ball on the roof', flick: 'Flick' },
    speedster: { rush: 'Full speed', kick: 'First to it' }, enforcer: { demo: 'Demo', hunt: 'On the hunt' }, complete: { shot: 'Shot', save: 'Save', assist: 'Assist' }, freestyle: { reset: 'Flip reset', carry: 'Air dribble', ceiling: 'Ceiling shot', wall: 'Off the wall' },
  };
  /** How often each playstyle comes up among players nobody has set by hand. */
  const MIX = [['striker', 15], ['playmaker', 14], ['anchor', 13], ['keeper', 8], ['freestyler', 9], ['aerial', 10], ['dribbler', 9], ['speedster', 9], ['enforcer', 6], ['complete', 7]];
  /** Well-known pros: our own view of how they play. */
  const KNOWN = {};
  Object.entries({
    striker: 'firstkiller seikoo sypical trk511 archie extra beastmode chronic arsenal jstn gimmick crr rw9 metsanauris torment scrubkilla',
    playmaker: 'm0nkeym00n alpha54 lostt turbopolsa rise drufinho garrettg percy smw joreuz ajg swiftt reyyn',
    anchor: 'vatira exotiik kaydop violentpanda caard kiileerrz lj motta squishymuffinz rizzo noly tahz marc_by_8',
    keeper: 'justin fairypeak kronovi oaly caiotg1 chicago ferra kuxir97 deevo',
    freestyler: 'zen dralii joyo aztral yanxnz nwpo osm rizex45 nass juicy',
    aerial: 'oski daniel mtzr radosin tox itachi stizzy',
    dribbler: 'atomic mist flakes retals okhalid creamz diaz atow ayyjayy',
    speedster: 'apparentlyjack majicbear hockser reysbull jknaps comm amphis fibérr',
    enforcer: 'speed itsnotmexd sad wahvey allushin',
    complete: 'gyro ahmad kash sosa dorito',
  }).forEach(([s, l]) => l.split(' ').forEach((n) => { KNOWN[norm(n)] = s; }));
  function norm(n) { return String(n || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16; return (h >>> 0) / 4294967296; }

  function styleOf(p) {
    if (p && p.ps && STYLES[p.ps]) return p.ps;
    const k = norm(p && p.name); if (KNOWN[k]) return KNOWN[k];
    let r = hash(k + '|ps') * MIX.reduce((a, x) => a + x[1], 0); for (const [s, w] of MIX) if ((r -= w) <= 0) return s; return 'complete';
  }
  const inner = (k) => (k === 'agg' ? 0.35 : 1); // (aggression is a manner of playing more than a quality)
  const catsOf = (v) => { const o = {}; CATS.forEach((c) => { let s = 0, w = 0; c.st.forEach(([k]) => { const q = inner(k); s += v[k] * q; w += q; }); o[c.k] = s / w; }); return o; };
  const weight = (style, c, even) => (STYLES[style].only && !even ? (c === STYLES[style].only ? 1 : 0) : even || !STYLES[style].key.length ? 1 : STYLES[style].key.includes(c) ? 3 : 0.75);
  /** The overall from the stats: this is the calculation. even: every group counts the same (your own pro in a player career). */
  function overall(v, style, even) { const c = catsOf(v); let s = 0, w = 0; CATS.forEach(({ k }) => { const q = weight(style, k, even); s += c[k] * q; w += q; }); return s / w; }

  /** The profile before it is set to a level: playstyle, the player's own hand, age. */
  function profile(p, style) {
    const n = norm(p.name), S = STYLES[style].o, o = {}, cn = {}; CATS.forEach((c) => { cn[c.k] = (hash(n + '|' + c.k) - 0.5) * 4; });
    const age = +p.age || 0, d = age ? clamp(age - 21, -5, 12) : 0; // legs go first, reading the game comes with the years
    KEYS.forEach((k) => {
      let x = (S[k] || 0) * (1.05 + 0.5 * hash(n + '*' + k)) + cn[CAT[k]] + (hash(n + '|' + k) + hash(n + '/' + k) - 1) * (S[k] ? 3.5 : 5.5);
      if (d) x += CAT[k] === 'mec' || CAT[k] === 'spd' ? -0.45 * d : CAT[k] === 'sen' ? 0.6 * d : CAT[k] === 'def' || CAT[k] === 'pas' ? 0.2 * d : 0;
      o[k] = x;
    });
    return o;
  }
  /** Lifts or lowers a set of stats until f(stats) is the target. Nothing goes above 99, so the rest makes up for it. */
  function level(raw, target, f) {
    let lo = -140, hi = 200, v = null; const at = (s) => { const o = {}; KEYS.forEach((k) => { o[k] = clamp(raw[k] + s, 20, 99); }); return o; };
    for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; v = at(m); if (f(v) < target) lo = m; else hi = m; }
    return at((lo + hi) / 2);
  }

  let cache = new Map();
  /** A player's stats: { v: the 27, cat: the six groups, ovr, style, S (the playstyle), flat (plain average) }. */
  function of(p) {
    if (!p) p = { name: '', rating: 70 };
    const r = clamp(+p.rating || 70, 20, 99), key = p.name + '|' + r + '|' + (p.age || '') + '|' + (p.ps || '') + (p.st ? JSON.stringify(p.st) : '') + (p.cat ? JSON.stringify(p.cat) : ''); let x = cache.get(key); if (x) return x;
    const style = styleOf(p); let v, own = null;
    if (p.cat) { // your own pro: the groups are what you trained, the stats lie around them
      const raw = profile({ name: p.name }, style); v = {}; CATS.forEach((c) => { let m = 0, w = 0; c.st.forEach(([k]) => { m += raw[k] * inner(k); w += inner(k); }); m /= w; c.st.forEach(([k]) => { v[k] = clamp((+p.cat[c.k] || r) + (raw[k] - m) * 0.7, 20, 99); }); });
      if (p.live) v = level(v, r, (q) => overall(q, style, true));
    } else {
      const f = (q) => overall(q, style);
      if (p.st) { const raw = {}; KEYS.forEach((k) => { raw[k] = clamp(+p.st[k] || r, 20, 99); }); v = Math.abs(Math.round(f(raw)) - r) < 0.5 ? raw : level(raw, r, f); } // (form or growth since they were set moves all of them)
      else { const raw = profile(p, style), m = KEYS.reduce((a, k) => a + raw[k], 0) / KEYS.length; own = {}; KEYS.forEach((k) => { own[k] = raw[k] - m; }); v = level(raw, r, f); }
    }
    KEYS.forEach((k) => { v[k] = Math.round(v[k]); });
    const cat = catsOf(v); x = { v, cat, own, style, S: STYLES[style], even: !!p.cat, ovr: r, flat: KEYS.reduce((a, k) => a + v[k], 0) / KEYS.length };
    if (cache.size > 12000) cache = new Map(); cache.set(key, x); return x;
  }

  /* ---- other game modes: the same player, other things count ---- */
  const MODE_W = { 1: { spd: 1.2, sho: 1.5, pas: 0.1, mec: 2.2, def: 1.5, sen: 0.8 }, 2: { spd: 1.2, sho: 1.3, pas: 0.9, mec: 1.4, def: 1.2, sen: 1 } };
  const MODE_K = { 1: { drb: 6, flk: 5, kic: 2, sha: 3, sav: 2, cmp: 2, vis: 0, cen: 0, red: -2 }, 2: { chl: 2, bst: 1, vis: 1 } };
  /** 1v1 or 2v2 rating of a player. */
  function mode(p, n) {
    const s = of(p), W = MODE_W[n], K = MODE_K[n]; let a = 0, w = 0; CATS.forEach(({ k }) => { a += s.cat[k] * W[k]; w += W[k]; });
    let b = a / w - s.flat; Object.entries(K).forEach(([k, q]) => { b += (s.v[k] - s.flat) * q * 0.02; });
    return clamp(Math.round(s.ovr + b * (n === 1 ? 1.35 : 4) - (n === 1 ? 0.2 : 0.4)), 35, 99);
  }

  /* ---- a team: how good it is going forward and at the back, against its own level ---- */
  function team(t) {
    const ps = ((t && t.players) || []).slice(0, 3); if (!ps.length) return { atk: 0, def: 0 }; let a = 0, d = 0;
    ps.forEach((p) => { const s = of(p), c = s.cat; a += c.sho * 0.38 + c.mec * 0.27 + c.pas * 0.2 + c.spd * 0.15 - s.flat; d += c.def * 0.55 + c.sen * 0.27 + c.spd * 0.18 - s.flat; });
    return { atk: a / ps.length, def: d / ps.length };
  }
  /** How much a player is the one to do something (a goal, an assist, a save, a demo), for picking who did it. */
  const DO = { goal: { fin: 4, pow: 1, red: 1, tap: 1, aer: 1, spe: 1 }, shot: { fin: 1, pow: 2, aer: 1, spe: 1 }, assist: { vis: 3, pac: 2, cen: 2, tch: 1 }, save: { sav: 4, sha: 1, rea: 1 }, demo: { agg: 1 } };
  const DO_POW = { goal: 4.5, shot: 3.5, assist: 5, save: 5, demo: 6 };
  function share(p, what) { const s = of(p), D = DO[what]; let a = 0, w = 0; Object.entries(D).forEach(([k, q]) => { a += s.v[k] * q; w += q; }); return Math.pow(Math.max(30, a / w) / 80, DO_POW[what]); }

  /* ---- for the bots of the watched games ---- */
  /** v: the stats as skills 0-1 (70 -> 0, 99 -> 1, like the rating), q: how much he goes for something, 1 = like anyone. */
  function bot(p) {
    const s = of(p), sk = {}, q = {}; KEYS.forEach((k) => { const d = s.v[k] - s.flat; sk[k] = clamp((s.ovr + d * 0.85 - 70) / 29, 0, 1); q[k] = clamp(1 + (s.own ? s.own[k] : d) / 8.5, 0.06, 2.6); }); // (what they like to do shows even where everything is near 99)
    const c = s.cat; return { style: s.style, sk, q, up: clamp((s.own ? (g => g.sho * 0.45 + g.mec * 0.3 + g.spd * 0.25 + g.pas * 0.35 - g.def * 0.6 - g.sen * 0.4)(catsOf(s.own)) : c.sho * 0.45 + c.mec * 0.3 + c.spd * 0.25 - c.def * 0.6 - c.sen * 0.4) / 7.5 + Math.max(0, q.agg - 1.5) * 0.6, -1, 1) }; // (an enforcer hunts up the pitch)
  }
  /** How likely a goal of a kind is his, for goals of games nobody watched. */
  const GOAL_KEY = { airdribble: 'adr', flipreset: 'rst', helireset: 'rst', triplereset: 'rst', tornado: 'adr', r180: 'flk', lateflick: 'flk', reset: 'rst', doubletap: 'tap', redirect: 'red', aerialredirect: 'red', aerial: 'aer', flick: 'flk', musty: 'flk', dribble: 'drb', power: 'pow', longrange: 'pow', ceiling: 'wal', kuxir: 'wal', pinch: 'wal', backboard: 'tap', halfvolley: 'fin', solo: 'drb', kickoff: 'kic', airroll: 'aer' };
  function goalKind(p, kind) { const k = GOAL_KEY[kind]; if (!p || !k) return 1; const s = of(p); return Math.pow(clamp(1 + (s.own ? s.own[k] : s.v[k] - s.flat) / 13, 0.2, 2.3), 1.4); }

  /* ================= the stats page ================= */
  const E0 = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tone = (v) => (v >= 85 ? 'a' : v >= 75 ? 'b' : v >= 62 ? 'c' : 'd');
  const gauge = (v) => { const L = 125.66, on = (L * clamp(v, 0, 100)) / 100; return `<svg viewBox="0 0 100 56" aria-hidden="true"><path d="M10 50 A40 40 0 0 1 90 50"/><path class="on" d="M10 50 A40 40 0 0 1 90 50" stroke-dasharray="${on.toFixed(1)} 200"/></svg>`; };
  /** The six dials with their stats. */
  function dials(p) {
    const s = of(p);
    return `<div class="pst-g">${CATS.map((c) => { const cv = Math.round(s.cat[c.k]), key = !s.even && s.S.key.includes(c.k); return `<section class="pst-c t-${tone(cv)}"><h3>${c.n}${key ? '<i title="Counts most in the overall">key</i>' : ''}</h3><div class="pst-d">${gauge(cv)}<b>${cv}</b></div><ul>${c.st.map(([k, n]) => { const v = s.v[k], up = v - s.flat; return `<li class="t-${tone(v)}"><span>${n}</span><b>${v}</b>${up >= 7 ? `<em title="${Math.round(up)} above their own average">+${Math.round(up)}</em>` : '<em></em>'}<u><i style="width:${v}%"></i></u></li>`; }).join('')}</ul></section>`; }).join('')}</div>`;
  }
  /** The whole page. o: { sub, badge, r2, r1 } */
  function card(p, o) {
    const s = of(p), O = o || {}, bar = (n, v) => `<div class="pst-m"><span>${n}</span><u><i style="width:${v}%"></i></u><b>${v}</b></div>`;
    const top = KEYS.slice().sort((a, b) => s.v[b] - s.v[a]).slice(0, 3).map((k) => NAME[k]), low = KEYS.filter((k) => k !== 'agg').sort((a, b) => s.v[a] - s.v[b])[0];
    return `<div class="pst"><header>${O.badge || ''}<div class="pst-who"><b>${p.flag || ''} ${E0(p.name)}</b><small>${E0(O.sub || '')}</small></div><div class="pst-o"><b>${s.ovr}</b><small>Overall</small></div>
        <div class="pst-style"><b>${ICON[s.style]} ${s.S.n}</b><small>${s.S.d}</small></div><div class="pst-ms">${bar('3v3', s.ovr)}${bar('2v2', O.r2)}${bar('1v1', O.r1)}</div></header>
      <p class="pst-sum">Best at <b>${top.join(', ')}</b>. Weakest: <b>${NAME[low]}</b>.</p>${dials(p)}</div>`;
  }
  /** Attributes for a button that opens the page for this player (data-action="pstats", handled in js/app.js). x: { sub, team, i, pid } */
  function attr(p, x) { const o = {}; ['name', 'flag', 'country', 'rating', 'age', 'ps', 'st', 'cat', 'r1', 'r2', 'r0'].forEach((k) => { if (p[k] != null) o[k] = p[k]; }); return `data-action="pstats" data-p="${E0(JSON.stringify(Object.assign(o, x)))}"`; }
  /** The six groups as small figures. */
  const mini = (p) => { const s = of(p); return `<span class="pst-mini">${CATS.map((c) => { const v = Math.round(s.cat[c.k]); return `<span class="t-${tone(v)}" title="${c.n}"><i>${c.n === 'Game sense' ? 'Sense' : c.n}</i><b>${v}</b></span>`; }).join('')}</span>`; };
  const styleName = (p) => { const k = of(p).style; return ICON[k] + ' ' + STYLES[k].n; };
  /** Sliders for every stat. read(root) gives { ps, st, rating }. */
  function editor(p) {
    const s = of(p);
    return `<div class="pst-e" data-pst-edit><div class="pst-et"><label>Playstyle<select class="select" data-pst-style>${SK.map((k) => `<option value="${k}" ${k === s.style ? 'selected' : ''}>${STYLES[k].n}</option>`).join('')}</select></label><p>${''}<span data-pst-desc>${s.S.d}</span></p><div class="pst-o"><b data-pst-ovr>${s.ovr}</b><small>Overall</small></div></div>
      <div class="pst-eg">${CATS.map((c) => `<fieldset><legend>${c.n} <b data-pst-cat="${c.k}">${Math.round(s.cat[c.k])}</b></legend>${c.st.map(([k, n]) => `<label><span>${n}</span><input type="range" min="20" max="99" value="${s.v[k]}" data-pst="${k}" /><b>${s.v[k]}</b></label>`).join('')}</fieldset>`).join('')}</div></div>`;
  }
  function read(root) { const st = {}; root.querySelectorAll('[data-pst]').forEach((i) => { st[i.dataset.pst] = +i.value; }); const ps = root.querySelector('[data-pst-style]').value; return { ps, st, rating: clamp(Math.round(overall(st, ps)), 40, 99) }; }
  /** p: the player being edited: choosing another playstyle lays the stats out anew at the same level. */
  function bindEditor(root, p) {
    const paint = () => { const r = read(root), c = catsOf(r.st); root.querySelector('[data-pst-ovr]').textContent = r.rating; root.querySelector('[data-pst-desc]').textContent = STYLES[r.ps].d; CATS.forEach((x) => { root.querySelector(`[data-pst-cat="${x.k}"]`).textContent = Math.round(c[x.k]); }); root.querySelectorAll('[data-pst]').forEach((i) => { i.nextElementSibling.textContent = i.value; }); };
    root.addEventListener('input', (e) => { if (e.target.matches('[data-pst]')) paint(); });
    root.querySelector('[data-pst-style]').addEventListener('change', (e) => { const n = of({ name: p.name, age: p.age, rating: read(root).rating, ps: e.target.value }); root.querySelectorAll('[data-pst]').forEach((i) => { i.value = n.v[i.dataset.pst]; }); paint(); });
  }

  global.RLStats = { CATS, KEYS, NAME, STYLES, ICON, SIG, KNOWN, of, styleOf, overall, mode, team, share, bot, goalKind, card, dials, attr, mini, styleName, editor, read, bindEditor };
})(typeof window !== 'undefined' ? window : globalThis);
