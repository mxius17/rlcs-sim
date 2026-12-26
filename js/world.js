/* RL Esports Simulator — Custom worlds for career mode.
 *
 * A world is a whole Rocket League scene made of generated teams, region by region, every one of them editable:
 * team name, tag, colour and logo, and each player's name, nation, rating, age and potential. Add as many teams to a
 * region as you like (each region needs 16 for its Opens). Start a career in a world and it replaces the real RLCS
 * rosters; real organisations (former and current RLCS clubs, and orgs new to Rocket League) can still enter and
 * return during the career, as in the normal career mode.
 * A world can also use the real players: every real RLCS player is dealt onto the generated teams (best players to the
 * strongest teams); a region gets enough teams for all of them, and teams beyond that get generated players.
 * Saved in this browser (localStorage "rlsim.worlds", part of the full backup).
 *
 * The app attaches with { E, esc, badge, toast, openModal, closeModal, modalHead, render, go, confirm, startCareer, libraryNames }.
 * career.js reads a world with RLWorld.library(id) (teams in the library format) and RLWorld.get(id).
 */
(function (global) {
  'use strict';
  const KEY = 'rlsim.worlds';
  let K = null;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n) => (global.RLIcon ? global.RLIcon(n) : '');
  const rnd = (a, b) => a + Math.random() * (b - a), ri = (a, b) => Math.floor(rnd(a, b + 1)), pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const okHex = (h) => /^#[0-9a-f]{6}$/i.test(h || '');
  const hsl = (h, s, l) => { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); };

  const REGIONS = { EU: 'Europe', NA: 'North America', SAM: 'South America', MENA: 'Middle East & North Africa', OCE: 'Oceania', APAC: 'Asia-Pacific', SSA: 'Sub-Saharan Africa' };
  const RK = Object.keys(REGIONS);
  const MIN = 16; // a region's Opens need 16 teams
  const DEF_N = { EU: 32, NA: 28, SAM: 20, MENA: 20, OCE: 16, APAC: 16, SSA: 16 };
  const DEF_TOP = { EU: 93, NA: 91, SAM: 88, MENA: 90, OCE: 85, APAC: 85, SSA: 81 };
  const ADJ = ['Crimson', 'Nova', 'Frost', 'Iron', 'Solar', 'Shadow', 'Atomic', 'Velvet', 'Electric', 'Lunar', 'Royal', 'Rapid', 'Golden', 'Neon', 'Wild', 'Silent', 'Turbo', 'Arctic', 'Phantom', 'Blazing', 'Cosmic', 'Scarlet', 'Storm', 'Emerald', 'Midnight', 'Copper', 'Hyper', 'Obsidian', 'Polar', 'Thunder', 'Savage', 'Mystic', 'Static', 'Velocity', 'Onyx', 'Azure', 'Ember', 'Granite', 'Rogue', 'Prime'];
  const NOUN = ['Wolves', 'Comets', 'Ravens', 'Titans', 'Vipers', 'Dragons', 'Owls', 'Foxes', 'Sharks', 'Rockets', 'Knights', 'Hornets', 'Lynx', 'Cobras', 'Raptors', 'Orcas', 'Jaguars', 'Bandits', 'Stallions', 'Panthers', 'Mantis', 'Bison', 'Griffins', 'Pythons', 'Yetis', 'Kraken', 'Hawks', 'Rhinos', 'Spartans', 'Coyotes', 'Pirates', 'Wardens', 'Monarchs', 'Outlaws', 'Rebels', 'Sentinels', 'Vandals', 'Wizards', 'Nomads', 'Squad'];
  const SUFFIX = ['', '', '', '', ' Esports', ' Gaming', ' RL', ' Club'];

  /* ---------------- data ---------------- */
  function load() { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && Array.isArray(d.list)) return d; } catch (e) { /* blocked */ } return { v: 1, list: [], cur: null }; }
  let D = load();
  const ui = { reg: 'EU' };
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(D)); return true; } catch (e) { if (K) K.toast('Could not save: this browser’s storage is full.'); return false; } }
  const get = (id) => D.list.find((w) => w.id === id) || null;
  const cur = () => get(D.cur);

  /* ---------------- generation ---------------- */
  function countriesFor(region) { const R = global.RLGen && global.RLGen.countries; return (R && R[region]) || ['England', 'France', 'Germany', 'Spain']; }
  function allNames(w) { const n = new Set(), p = new Set(); RK.forEach((r) => (w.regions[r] || []).forEach((t) => { n.add(t.name.toLowerCase()); t.players.forEach((x) => p.add(String(x.name).toLowerCase())); })); return { n, p }; }
  /* World styles: how talent is spread when a region is generated. */
  const STYLES = {
    balanced: { n: 'Balanced', i: '⚖️', d: 'A natural ladder from a few title contenders down to the amateurs.' },
    super: { n: 'Superteam era', i: '👑', d: 'One or two stacked teams per region, then a big gap to the chasing pack.' },
    parity: { n: 'Parity', i: '🤝', d: 'Ratings bunched tightly together: any team can win any series.' },
    young: { n: 'Young guns', i: '🌱', d: 'A scene of teenagers: lower ratings today, huge potential for the seasons ahead.' },
    wild: { n: 'Wild card', i: '🎲', d: 'Random region strengths: Oceania or Sub-Saharan Africa may be the best region in the world.' },
  };
  const styleOf = (w) => (w && STYLES[w.style] ? w.style : 'balanced');
  /** rating of the i-th of n teams in a region whose best team is about `top` */
  function ladder(style, top, i, n) {
    const q = i / Math.max(1, n - 1);
    if (style === 'super') return i === 0 ? top + 2 : i === 1 ? top - 3 : (top - 8) - (top - 8 - 60) * q;
    if (style === 'parity') return top - 1 - 9 * q;
    if (style === 'young') return top - 4 - (top - 4 - 58) * q;
    return top - (top - 62) * q;
  }
  function genPlayer(region, rating, avoid, young) {
    const country = pick(countriesFor(region)), age = young ? ri(16, 20) : ri(17, 27);
    const name = global.RLGen ? global.RLGen.name(country, region, avoid) : 'Player' + ri(100, 999);
    avoid.add(name.toLowerCase());
    return { name, country, rating: clamp(Math.round(rating), 40, 99), age, pot: clamp(Math.round(rating + Math.max(0, 23 - age) * rnd(0.6, 1.8) * (young ? 1.5 : 1) + rnd(0, 3)), Math.round(rating), 99) };
  }
  function genTeam(w, region, level) {
    const { n, p } = allNames(w), lib = K ? new Set(K.libraryNames()) : new Set();
    let name = '', tag = '';
    if (global.RLClubName) { const taken = new Set([...n, ...lib]), cores = new Set([...n].map(global.RLClubName.core)); ({ name, tag } = global.RLClubName.unique(region, taken, cores)); }
    else { for (let k = 0; k < 80 && (!name || n.has(name.toLowerCase()) || lib.has(name.toLowerCase())); k++) name = pick(ADJ) + ' ' + pick(NOUN) + pick(SUFFIX); tag = name.split(' ').map((x) => x[0]).join('').toUpperCase().slice(0, 4); }
    const t = { id: Math.random().toString(36).slice(2, 9), name, tag, color: hsl(ri(0, 359), ri(60, 85), ri(40, 56)), seed: ri(1, 9999), players: [] };
    t.players = [0, 1, 2, 3].map((i) => genPlayer(region, level + rnd(-3, 3) - (i === 3 ? 4 : 0), p, styleOf(w) === 'young'));
    return t;
  }
  /** a region's teams from its top level down to about 62 */
  function genRegion(w, region, n, top) {
    w.regions[region] = [];
    for (let i = 0; i < n; i++) w.regions[region].push(genTeam(w, region, ladder(styleOf(w), top, i, n) + rnd(-1.5, 1.5)));
    w.top[region] = top;
  }
  /* ---------------- real players ---------------- */
  // A "real players" world: generated teams, but every real RLCS player is dealt onto them, the best players to the
  // strongest teams (with some shuffle). When a region has more teams than real players can fill, the rest are generated.
  let poolCache = null;
  /** every real player once (a player listed on two rosters counts for the first), by region */
  function realPools() {
    if (poolCache) return poolCache;
    const by = {}, seen = new Set(), teams = {};
    RK.forEach((r) => { by[r] = []; teams[r] = 0; });
    (K && K.realTeams ? K.realTeams() : []).forEach((t) => {
      if (!by[t.region]) return; teams[t.region]++;
      (t.players || []).forEach((p) => {
        const k = String(p.name).toLowerCase(); if (seen.has(k)) return; seen.add(k);
        by[t.region].push({ name: p.name, country: p.country, rating: clamp(Math.round(+p.rating || 70), 40, 99), real: true });
      });
    });
    return (poolCache = { by, teams, names: seen });
  }
  const realPool = (region) => realPools().by[region].map((x) => Object.assign({}, x));
  /** generated players who share a name with anyone else in the world get a new name */
  function fixDupes(w) {
    const seen = new Set(), real = realPools().names;
    RK.forEach((r) => (w.regions[r] || []).forEach((t) => t.players.forEach((x) => { if (x.real) seen.add(String(x.name).toLowerCase()); })));
    RK.forEach((r) => (w.regions[r] || []).forEach((t) => { t.players = t.players.map((x) => { const k = String(x.name).toLowerCase(); if (x.real) return x; if (seen.has(k) || real.has(k)) { const avoid = new Set([...seen, ...real]), g = genPlayer(r, x.rating, avoid); g.age = x.age; g.pot = x.pot; seen.add(g.name.toLowerCase()); return g; } seen.add(k); return x; }); }));
  }
  /** real players of a region who are not on any team of this world yet, best first */
  function unusedReal(w, region) {
    const { p } = allNames(w);
    return realPool(region).filter((x) => !p.has(x.name.toLowerCase())).sort((a, b) => b.rating - a.rating);
  }
  const jitterSort = (list) => list.map((x) => ({ x, k: x.rating + rnd(-4, 4) })).sort((a, b) => b.k - a.k).map((o) => o.x);
  /** deal the region's real players onto its teams: starters first, strongest teams first, then one substitute each */
  function dealRegion(w, region) {
    const teams = (w.regions[region] || []).slice().sort((a, b) => ovrOf(b) - ovrOf(a));
    const pool = jitterSort(realPool(region)), n = teams.length;
    const slots = teams.map(() => []);
    let i = 0;
    for (; i < pool.length && i < 3 * n; i++) slots[Math.floor(i / 3)].push(pool[i]);
    for (let k = 0; i < pool.length && k < n; i++, k++) slots[k].push(pool[i]);
    const avoid = new Set();
    pool.forEach((x) => avoid.add(x.name.toLowerCase()));
    RK.forEach((r) => r !== region && (w.regions[r] || []).forEach((t) => t.players.forEach((x) => avoid.add(String(x.name).toLowerCase()))));
    teams.forEach((t, k) => {
      const got = slots[k], lv = got.length ? got.reduce((s, x) => s + x.rating, 0) / got.length : ovrOf(t);
      const rest = t.players.filter((x) => !x.real && !avoid.has(String(x.name).toLowerCase()));
      while (got.length < 4) { const g = rest.shift(); if (g) { avoid.add(String(g.name).toLowerCase()); got.push(g); } else got.push(genPlayer(region, lv + rnd(-3, 3) - (got.length === 3 ? 4 : 0), avoid)); }
      t.players = got.slice(0, 4);
    });
    return Math.max(0, pool.length - 4 * n); // real players left without a team
  }
  /** deal every region; with fill, first add teams until a region has as many as the real scene (so every real player gets one) */
  function dealAll(w, fill) {
    let left = 0;
    RK.forEach((r) => {
      const list = (w.regions[r] = w.regions[r] || []), need = fill ? Math.max(MIN, Math.ceil(realPools().by[r].length / 3)) : 0;
      if (list.length < need) { const lo = list.length ? Math.min(...list.map(ovrOf)) : 70, n0 = list.length; for (let i = n0; i < need; i++) list.push(genTeam(w, r, clamp(lo - (i - n0) / 5 + rnd(-2, 2), 55, 95))); }
      left += dealRegion(w, r);
    });
    fixDupes(w);
    return left;
  }
  /* ---------------- organisation worlds ----------------
     A world built from real organisations: the current RLCS teams, organisations that played Rocket League before,
     and sports clubs, region by region (strongest current teams first, then former organisations, newest first, then
     sports clubs by size). Generated teams fill a region up to its size. With real players, current teams keep their
     rosters and every other current player of the region is dealt onto the remaining teams, best to the biggest
     organisations; when the real players run out, the rest are generated. */
  const SIZES = { std: { n: 'Standard', d: 'EU 32 · NA 28 · SAM/MENA 20 · OCE/APAC/SSA 16', f: (r) => DEF_N[r] }, large: { n: 'Large', d: 'Twice the standard field', f: (r) => DEF_N[r] * 2 }, all: { n: 'Everyone', d: 'Every organisation you picked', f: () => 999 } };
  const SPORT_LV = [0, 66, 70, 74, 78, 81];
  const hasLogo = (name) => !!(global.RL_LOGOS && global.RL_LOGOS[name]);
  function orgTeam(src, o, region) {
    const t = { id: Math.random().toString(36).slice(2, 9), name: o.name, tag: String(o.tag || o.name.slice(0, 3)).toUpperCase().slice(0, 4), color: okHex(o.color) ? o.color : hsl(ri(0, 359), 70, 48), seed: ri(1, 9999), players: [], src, realLogo: hasLogo(o.name) };
    if (o.players) t.base = o.players.slice(0, 4).map((p) => ({ name: p.name, country: p.country, rating: clamp(Math.round(+p.rating || 70), 40, 99) }));
    t.level = t.base && t.base.length ? t.base.slice(0, 3).reduce((a, p) => a + p.rating, 0) / Math.min(3, t.base.length) : src === 'sport' ? SPORT_LV[o.tier || 2] + rnd(-2, 2) : 72;
    return t;
  }
  /** pick each region's organisations; returns { region: [team, ...] } with players still empty */
  function pickOrgs(w, o) {
    const cur = o.cur && K && K.realTeams ? K.realTeams() : [], former = o.former && K && K.formerTeams ? K.formerTeams() : [], sport = o.sport ? (global.RL_SPORT_CLUBS || []).map(([name, tag, color, region, tier]) => ({ name, tag, color, region, tier })) : [];
    const out = {}, used = new Set();
    RK.forEach((r) => {
      const n = (SIZES[o.size] || SIZES.std).f(r), list = [];
      // o.shuffle: a random draw from each kind instead of strongest / newest / biggest first
      const mix = (xs) => { const a = xs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const src = o.shuffle ? { cur: mix(cur), former: mix(former), sport: mix(sport) } : { cur: cur.slice().sort((a, b) => b.ovr - a.ovr), former, sport: sport.slice().sort((a, b) => b.tier - a.tier) };
      const take = (k, xs, cap) => { let got = 0; xs.forEach((x) => { if (list.length >= n || got >= cap || x.region !== r) return; const nk = x.name.toLowerCase(); if (used.has(nk)) return; used.add(nk); list.push(orgTeam(k, x, r)); got++; }); };
      // a mix when several kinds are picked: about half current teams, a third former organisations, the rest sports
      // clubs; places a kind cannot fill pass on to the others
      const on = ['cur', 'former', 'sport'].filter((k) => o[k]), W = { cur: 0.5, former: 0.3, sport: 0.2 }, tw = on.reduce((a, k) => a + W[k], 0);
      if (n < 999) on.forEach((k) => take(k, src[k], Math.round((n * W[k]) / tw)));
      on.forEach((k) => take(k, src[k], 999));
      out[r] = list;
    });
    return out;
  }
  /** (re)fill every organisation team with players: real (current rosters, then the region's other current players) or generated */
  function staffOrgs(w, real, mode) {
    if (real && (mode || w.realMode) === 'shuffle') { shuffleReal(w); return; }
    const avoid = new Set(), pools = {};
    if (real) RK.forEach((r) => { const onCur = new Set(); (w.regions[r] || []).forEach((t) => { if (t.src === 'cur' && t.base) t.base.forEach((p) => onCur.add(p.name.toLowerCase())); }); pools[r] = jitterSort(realPool(r).filter((p) => !onCur.has(p.name.toLowerCase()))); });
    RK.forEach((r) => (w.regions[r] || []).forEach((t) => { if (real && t.src === 'cur' && t.base) t.base.forEach((p) => avoid.add(p.name.toLowerCase())); }));
    RK.forEach((r) => {
      const teams = (w.regions[r] || []).slice().sort((a, b) => (a.src === 'cur' ? 0 : 1) - (b.src === 'cur' ? 0 : 1) || (b.level || 0) - (a.level || 0));
      teams.forEach((t) => {
        if (!t.src) return; // a team added by hand keeps its players
        const lv = t.level || 72, ps = [];
        if (real && t.src === 'cur' && t.base) t.base.forEach((p) => ps.push(Object.assign({ real: true }, p)));
        else if (real) { const pool = pools[r] || []; while (ps.length < 4 && pool.length) { const p = pool.shift(); if (avoid.has(p.name.toLowerCase())) continue; avoid.add(p.name.toLowerCase()); ps.push(p); } }
        while (ps.length < 4) ps.push(genPlayer(r, lv + rnd(-3, 3) - (ps.length === 3 ? 4 : 0), avoid));
        t.players = ps;
      });
    });
    fixDupes(w);
  }
  /** Shuffle mode: the region's real players, whatever organisation they play for in reality (picked or not), are
      chosen by rating with some luck to fill the places and dealt across its organisations in random order (three
      starters each, then a substitute).
      Only real players are shuffled in; places they cannot fill get generated players. */
  function shuffleReal(w) {
    const avoid = new Set();
    RK.forEach((r) => {
      const teams = (w.regions[r] || []).filter((t) => t.src); // teams added by hand keep their players
      // who plays: the best fit the places, with some luck (a real player from any organisation, picked or not);
      // where they play: fully random
      const pool = realPool(r).map((x) => ({ x, k: x.rating + rnd(-6, 6) })).sort((a, b) => b.k - a.k).slice(0, 4 * teams.length).map((o) => o.x);
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      const slots = teams.map(() => []); let i = 0;
      for (; i < pool.length && i < 3 * teams.length; i++) slots[i % teams.length].push(Object.assign({ real: true }, pool[i]));
      for (let k = 0; i < pool.length && k < teams.length; i++, k++) slots[k].push(Object.assign({ real: true }, pool[i]));
      pool.forEach((x) => avoid.add(x.name.toLowerCase()));
      teams.forEach((t, k) => {
        const ps = slots[k], lv = ps.length ? ps.reduce((a, x) => a + x.rating, 0) / ps.length : t.level || 72;
        while (ps.length < 4) ps.push(genPlayer(r, lv + rnd(-3, 3) - (ps.length === 3 ? 4 : 0), avoid));
        t.players = ps;
      });
    });
    fixDupes(w);
  }
  /** (re)build every region's organisations: picked by o (kinds, size, shuffle), generated teams fill the rest */
  function buildOrgRegions(w, o) {
    const picked = pickOrgs(w, o);
    RK.forEach((r) => {
      const keep = (w.regions[r] || []).filter((t) => !t.src); // teams added by hand stay
      w.regions[r] = picked[r].concat(keep);
      const n = Math.max(MIN, (SIZES[o.size] || SIZES.std).f(r) === 999 ? w.regions[r].length : (SIZES[o.size] || SIZES.std).f(r));
      const lo = picked[r].length ? Math.min(...picked[r].map((t) => t.level || 70)) : DEF_TOP[r], n0 = w.regions[r].length;
      for (let i = n0; i < n; i++) { const g = genTeam(w, r, clamp(lo - 1 - (i - n0) * 0.4 + rnd(-2, 2), 55, 95)); g.src = 'gen'; g.level = ovrOf(g); w.regions[r].push(g); }
      w.top[r] = Math.max(...w.regions[r].map((t) => Math.round(t.level || ovrOf(t))));
    });
  }
  function newOrgWorld(real, o) {
    const w = { id: 'w' + Date.now().toString(36), name: 'Organisations world ' + (D.list.length + 1), regions: {}, top: {}, created: Date.now(), real: !!real, style: 'balanced', realMode: o.pshuffle ? 'shuffle' : 'keep', orgs: { cur: !!o.cur, former: !!o.former, sport: !!o.sport, size: o.size, shuffle: !!o.shuffle } };
    buildOrgRegions(w, o);
    staffOrgs(w, real);
    D.list.unshift(w); D.cur = w.id; ui.reg = 'EU';
    persist(); registerLogos(w);
    return w;
  }
  function newWorld(real, style) {
    const w = { id: 'w' + Date.now().toString(36), name: (real ? 'Real-player world ' : 'My world ') + (D.list.length + 1), regions: {}, top: {}, created: Date.now(), real: !!real, style: STYLES[style] ? style : 'balanced' };
    const tops = {}; RK.forEach((r) => { tops[r] = w.style === 'wild' ? ri(80, 95) : DEF_TOP[r]; });
    RK.forEach((r) => genRegion(w, r, real ? Math.max(MIN, Math.ceil(realPools().by[r].length / 3)) : DEF_N[r], tops[r]));
    if (real) dealAll(w, true);
    D.list.unshift(w); D.cur = w.id; ui.reg = 'EU';
    persist(); registerLogos(w);
    return w;
  }

  /* ---------------- for career.js ---------------- */
  const flagOf = (c) => (global.RL_DATA && global.RL_DATA.flagFor && global.RL_DATA.flagFor(c)) || '';
  const tid = (w, t) => w.id + '-' + t.id;
  /** the world's teams in the app's library format (career mode starts from these) */
  function library(id) {
    const w = get(id); if (!w) return [];
    registerLogos(w);
    const out = [];
    RK.forEach((r) => (w.regions[r] || []).forEach((t) => {
      const players = t.players.map((p) => ({ name: p.name, country: p.country, flag: flagOf(p.country), rating: clamp(+p.rating || 70, 40, 99), age: p.age || undefined, pot: p.pot || undefined }));
      const ovr = Math.round(players.slice(0, 3).reduce((s, p) => s + p.rating, 0) / Math.max(1, Math.min(3, players.length)));
      out.push({ id: tid(w, t), name: t.name, tag: t.tag, region: r, color: t.color, logoGen: !t.realLogo && !t.logo, logoSeed: t.seed, logoRef: (t.logo && t.logo.ref) || undefined, logoOwn: t.logo && t.logo.d ? { d: t.logo.d, color: t.logo.color } : undefined, logoKey: t.logo ? 'world:' + tid(w, t) : undefined, players, ovr, season: 'world' });
    }));
    return out;
  }
  function registerLogos(w) {
    const L = (global.RL_LOGOS = global.RL_LOGOS || {});
    if (!global.RLGen) return;
    RK.forEach((r) => (w.regions[r] || []).forEach((t) => { if (t.logo) { // chosen by hand: under this team's own key, so a real club's logo is never replaced
      const src = t.logo.ref ? global.RLGen.realLogo(t.logo.ref) : global.RLGen.logo(t.name, t.logo.color || t.color, t.tag, 0, t.logo.d); if (src) { L['world:' + tid(w, t)] = src; if (!global.RLGen.realLogo(t.name)) L[t.name] = src; return; } }
      if (t.realLogo && L[t.name]) { L['world:' + tid(w, t)] = L[t.name]; return; } L['world:' + tid(w, t)] = L[t.name] = global.RLGen.logo(t.name, t.color, t.tag, t.seed); }));
  }
  const ready = (w) => RK.every((r) => (w.regions[r] || []).length >= MIN);
  const ovrOf = (t) => Math.round(t.players.slice(0, 3).reduce((s, p) => s + (+p.rating || 0), 0) / 3);

  /* ---------------- world rules ----------------
     Per-world settings a career in the world starts with (career.js reads them with RLWorld.rules(id)). */
  const RULE_DEF = { year: 2027, prize: 1, dev: 1, retire: 0, budget: 1, talent: 1, market: 1, scene: true, slots: 'rlcs', shifts: true, splits: [{ opens: 3, major: true }, { opens: 3, major: true }], kickoff: true, ewc: 'pre', nations: 'post', side: true, cups: true, lcq: true, lpTeams: 10, lpLegs: 1, lpPlayoffs: false };
  const SEASON_KEYS = ['splits', 'kickoff', 'ewc', 'nations', 'side', 'cups', 'lcq', 'lpTeams', 'lpLegs', 'lpPlayoffs'];
  const LP_KEYS = ['lpTeams', 'lpLegs', 'lpPlayoffs'];
  const MAX_LEAGUES = 10;
  const MAX_STEPS = 330; // a career moves day by day through one year: every step needs at least one day of its own
  const MAX_OPENS = 40, MAX_SPLITS = 40;
  const RULE_OPTS = {
    year: { n: 'First season', o: Array.from({ length: 21 }, (_, i) => [2020 + i, String(2020 + i)]) },
    prize: { n: 'Prize money', o: [[0.25, '× 0.25 · grassroots'], [0.5, '× 0.5'], [1, '× 1 · RLCS'], [2, '× 2'], [5, '× 5 · mega money']] },
    dev: { n: 'Player development', o: [[0.6, 'Slow'], [1, 'Normal'], [1.5, 'Fast'], [2.2, 'Very fast']] },
    retire: { n: 'Retirement', o: [[-3, 'Early (from 26)'], [0, 'Normal (from 29)'], [3, 'Late (from 32)'], [8, 'Very late (from 37)']] },
    budget: { n: 'Your starting budget', o: [[0.5, 'Tight · half'], [1, 'Normal'], [2, 'Rich · double'], [5, 'Loaded · five times']] },
    talent: { n: 'Breakout talents', o: [[0.4, 'Rare'], [1, 'Normal'], [2, 'Frequent']] },
    market: { n: 'Transfer market', o: [[0.5, 'Quiet'], [1, 'Normal'], [1.6, 'Busy']] },
    scene: { n: 'Clubs joining and leaving', o: [[true, 'Yes'], [false, 'No: the same clubs stay']] },
    slots: { n: 'Major & Worlds slots', o: [['rlcs', 'RLCS (EU 5, NA 4, SAM 2, MENA 2 …)'], ['equal', 'Equal regions'], ['big2', 'Big two (EU and NA)'], ['strength', 'By region strength']] },
    shifts: { n: 'Slots shift with results', o: [[true, 'Yes'], [false, 'No: fixed for good']] },
    kickoff: { n: 'Kick-Off', o: [[true, 'Yes · season opener'], [false, 'No Kick-Off']] },
    ewc: { n: 'Esports World Cup', o: [['pre', 'Before Worlds · RLCS'], ['off', 'Not held']], after: true },
    nations: { n: 'National-team events', o: [['pre', 'Before Worlds'], ['post', 'Off-season · RLCS'], ['off', 'Not held']], after: true },
    side: { n: '1v1 & 2v2 Championships', o: [[true, 'Yes'], [false, 'Not held']] },
    cups: { n: 'Off-season club cups', o: [[true, 'Yes'], [false, 'Not held']] },
    lcq: { n: 'Last Chance Qualifier', o: [[true, 'Yes · the last Worlds spot per region'], [false, 'Not held · points decide every spot']] },
    lpTeams: { n: 'League Play: teams per region', o: [[8, '8 teams'], [10, '10 teams'], [12, '12 teams'], [16, '16 teams']] },
    lpLegs: { n: 'League Play: rounds', o: [[1, 'Single round robin'], [2, 'Double round robin (home and away)']] },
    lpPlayoffs: { n: 'League Play: playoffs', o: [[false, 'The table decides'], [true, 'Top 8 playoffs after the table']] },
  };
  /* ---------------- season structure ----------------
     The rules above build the season's steps (in career.js's SCHEDULE format) and their calendar dates.
     With the RLCS defaults the career keeps its own fixed calendar; anything else uses this. */
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const isDefaultSeason = (r) => !r.order && SEASON_KEYS.every((k) => same(r[k], RULE_DEF[k]));
  /** a rule's options; "after split N" ones follow the world's own splits */
  const optsOf = (k, r) => (RULE_OPTS[k].after ? (r.splits || []).map((x, i) => ['s' + (i + 1), 'After split ' + (i + 1) + (x.major ? ' (its Major)' : '')]).concat(RULE_OPTS[k].o) : RULE_OPTS[k].o);
  /** clean splits: a list of { opens 0-40, major } (1-40 of them) */
  function cleanSplits(v) {
    if (!Array.isArray(v) || !v.length) return null;
    return v.slice(0, MAX_SPLITS).map((x) => { const o = { opens: Math.max(0, Math.min(MAX_OPENS, parseInt(x && x.opens, 10) || 0)), major: !!(x && x.major) }; const lg = Math.max(0, Math.min(MAX_LEAGUES, parseInt(x && x.league, 10) || 0)); if (lg) o.league = lg; return o; });
  }
  /* ---------------- free event order ----------------
     rules.order lists the season's events between the pre-season window (always first) and the review (always last).
     Opens, Majors and transfer windows can repeat; a Major closes its split, so the Opens after it belong to the next.
     The other events happen once at most, and every season has exactly one World Championship. */
  const EV = {
    open: { n: 'Regional Open', multi: true, t: 'open' }, league: { n: 'League Play', multi: true, t: 'open' }, major: { n: 'Major', multi: true, t: 'major' }, window: { n: 'Transfer window', multi: true, t: 'window' },
    ko: { n: 'Kick-Off', t: 'kickoff' }, ewc: { n: 'Esports World Cup', t: 'ewc' }, enc: { n: 'Esports Nations Cup', t: 'nation' }, fifae: { n: 'FIFAe World Cup', t: 'nation' },
    d1: { n: '1v1 Opens', t: 'side' }, d2: { n: '2v2 Opens', t: 'side' }, wd1: { n: '1v1 World Championship', t: 'sidew' }, wd2: { n: '2v2 World Championship', t: 'sidew' },
    lcq: { n: 'Last Chance Qualifier', t: 'lcq' }, w: { n: 'World Championship', t: 'worlds', must: true }, cups: { n: 'Off-season cups', t: 'cup' }, fs1: { n: 'Feer 1v1 Showmatch', t: 'show' }, fs2: { n: 'Feer 1v1 Invitational', t: 'show' },
  };
  function cleanOrder(v) {
    if (!Array.isArray(v)) return null;
    const seen = new Set(), out = [];
    v.forEach((x) => { if (!EV[x] || out.length >= MAX_STEPS - 2) return; if (!EV[x].multi) { if (seen.has(x)) return; seen.add(x); } out.push(x); });
    if (!seen.has('w')) out.push('w');
    return out;
  }
  /** the event tokens of a season built from splits, so "Arrange freely" starts from what the editor showed */
  const toOrder = (steps) => steps.filter((x) => x.key !== 'pre' && x.key !== 'review').map((x) => (x.type === 'open' ? (x.fmt === 'league' ? 'league' : 'open') : x.type === 'major' ? 'major' : x.type === 'window' ? 'window' : x.key));
  /** a League Play stage: a regional event like an Open (points, qualification), played as a round-robin league */
  const lpStep = (n, split) => ({ key: 'lp' + n, type: 'open', fmt: 'league', name: 'League Play ' + n, short: 'League ' + n, split });
  function buildFromOrder(order) {
    const out = [{ key: 'pre', type: 'window', name: 'Pre-season transfer window', short: 'Window' }];
    let split = 1, o = 0, mj = 0, win = 0, lp = 0;
    order.forEach((x) => {
      if (x === 'league') { lp++; out.push(lpStep(lp, split)); }
      else if (x === 'open') { o++; out.push({ key: 'o' + o, type: 'open', name: 'Open ' + o, short: 'Open ' + o, split }); }
      else if (x === 'major') { mj++; out.push({ key: 'm' + split, type: 'major', name: 'Major ' + mj, short: 'Major ' + mj, split }); split++; }
      else if (x === 'window') { win++; out.push({ key: win === 1 ? 'mid' : 'win' + win, type: 'window', name: win === 1 ? 'Mid-season transfer window' : 'Transfer window ' + (win + 1), short: 'Window' }); }
      else if (x === 'ko') out.push({ key: 'ko', type: 'kickoff', name: 'Kick-Off', short: 'Kick-Off', split });
      else if (x === 'ewc') out.push({ key: 'ewc', type: 'ewc', name: 'Esports World Cup', short: 'EWC' });
      else if (x === 'enc') out.push({ key: 'enc', type: 'nation', name: 'Esports Nations Cup', short: 'Nations Cup' });
      else if (x === 'fifae') out.push({ key: 'fifae', type: 'nation', name: 'FIFAe World Cup', short: 'FIFAe WC' });
      else if (x === 'd1' || x === 'd2') out.push({ key: x, type: 'side', mode: +x[1], name: x[1] + 'v' + x[1] + ' Opens', short: x[1] + 'v' + x[1] + ' Opens' });
      else if (x === 'wd1' || x === 'wd2') out.push({ key: x, type: 'sidew', mode: +x[2], name: x[2] + 'v' + x[2] + ' World Championship', short: 'Worlds ' + x[2] + 'v' + x[2] });
      else if (x === 'lcq') out.push({ key: 'lcq', type: 'lcq', name: 'Last Chance Qualifier', short: 'LCQ' });
      else if (x === 'w') out.push({ key: 'w', type: 'worlds', name: 'World Championship', short: 'Worlds' });
      else if (x === 'cups') out.push({ key: 'cups', type: 'cup', name: 'Off-season cups', short: 'Cups' });
      else if (x === 'fs1') out.push({ key: 'fs1', type: 'show', mode: 1, n: 2, name: 'Feer 1v1 Showmatch', short: 'Feer Show' });
      else if (x === 'fs2') out.push({ key: 'fs2', type: 'show', mode: 1, n: 8, name: 'Feer 1v1 Invitational', short: 'Feer 1v1' });
    });
    out.forEach((st, i) => { if (st.type === 'open') st.lastOpen = !out.slice(i + 1).some((x) => x.type === 'open' && x.split === st.split); });
    out.push({ key: 'review', type: 'review', name: 'Season review', short: 'Review' });
    return out;
  }
  function buildSeason(r) {
    const ord = cleanOrder(r.order);
    if (ord) { const out = buildFromOrder(ord); return Object.assign({ steps: out }, makeCal(out)); }
    const SP = cleanSplits(r.splits) || RULE_DEF.splits, M = SP.length, out = [], add = (o) => out.push(Object.assign({ short: o.name }, o));
    const ewcAt = r.ewc === 'off' ? null : r.ewc === 'pre' || +r.ewc.slice(1) > M ? 'pre' : r.ewc;
    const natAt = r.nations === 'off' ? null : /^s\d+$/.test(r.nations) && +r.nations.slice(1) > M ? 'pre' : r.nations;
    const nations = () => { add({ key: 'enc', type: 'nation', name: 'Esports Nations Cup', short: 'Nations Cup' }); add({ key: 'fifae', type: 'nation', name: 'FIFAe World Cup', short: 'FIFAe WC' }); };
    const ewc = () => add({ key: 'ewc', type: 'ewc', name: 'Esports World Cup', short: 'EWC' });
    add({ key: 'pre', type: 'window', name: 'Pre-season transfer window', short: 'Window' });
    if (r.kickoff) add({ key: 'ko', type: 'kickoff', name: 'Kick-Off', split: 1, short: 'Kick-Off' });
    let o = 0, mj = 0, lp = 0;
    for (let sp = 1; sp <= M; sp++) {
      const K = SP[sp - 1].opens, LG = SP[sp - 1].league || 0;
      if (sp > 1) add({ key: sp === 2 ? 'mid' : 'mid' + sp, type: 'window', name: sp === 2 ? 'Mid-season transfer window' : 'Split ' + sp + ' transfer window', short: 'Window' });
      if (sp === 2) add({ key: 'fs1', type: 'show', mode: 1, n: 2, name: 'Feer 1v1 Showmatch', short: 'Feer Show' });
      for (let i = 1; i <= LG; i++) { lp++; add(Object.assign(lpStep(lp, sp), { lastOpen: !K && i === LG })); }
      for (let i = 1; i <= K; i++) { o++; add({ key: 'o' + o, type: 'open', name: 'Open ' + o, split: sp, lastOpen: i === K }); }
      if (SP[sp - 1].major) { mj++; add({ key: 'm' + sp, type: 'major', name: 'Major ' + mj, short: 'Major ' + mj, split: sp }); }
      if (M === 1) add({ key: 'fs1', type: 'show', mode: 1, n: 2, name: 'Feer 1v1 Showmatch', short: 'Feer Show' });
      if (ewcAt === 's' + sp) ewc();
      if (natAt === 's' + sp) nations();
    }
    if (r.side) { add({ key: 'd1', type: 'side', mode: 1, name: '1v1 Opens' }); add({ key: 'd2', type: 'side', mode: 2, name: '2v2 Opens' }); }
    if (ewcAt === 'pre') ewc();
    if (natAt === 'pre') nations();
    if (r.lcq) add({ key: 'lcq', type: 'lcq', name: 'Last Chance Qualifier', short: 'LCQ' });
    if (r.side) { add({ key: 'wd1', type: 'sidew', mode: 1, name: '1v1 World Championship', short: 'Worlds 1v1' }); add({ key: 'wd2', type: 'sidew', mode: 2, name: '2v2 World Championship', short: 'Worlds 2v2' }); }
    add({ key: 'w', type: 'worlds', name: 'World Championship', short: 'Worlds' });
    if (r.cups) add({ key: 'cups', type: 'cup', name: 'Off-season cups', short: 'Cups' });
    add({ key: 'fs2', type: 'show', mode: 1, n: 8, name: 'Feer 1v1 Invitational', short: 'Feer 1v1' });
    if (natAt === 'post') nations();
    add({ key: 'review', type: 'review', name: 'Season review', short: 'Review' });
    return Object.assign({ steps: out }, makeCal(out));
  }
  function makeCal(out) {
    // dates: 1 December (season - 1) to 30 November. Every step keeps at least one day of its own; when the season is
    // crowded the events get shorter (down to a day each) before the gaps between them disappear.
    const LEN = { window: 10, kickoff: 5, open: 4, major: 4, show: 1, side: 3, ewc: 4, sidew: 1, worlds: 4, cup: 4, nation: 4, lcq: 3, review: 3 };
    const base = (st) => (st.key === 'pre' ? 8 : st.key === 'fs2' ? 2 : st.fmt === 'league' ? 21 : LEN[st.type] || 3);
    const main = out.filter((st) => st.type !== 'review'), DAYS = 362; // the review sits on the last three days
    const lens = main.map(base);
    while (lens.reduce((a, b) => a + b, 0) > DAYS && lens.some((x) => x > 1)) { const mx = Math.max(...lens); lens.forEach((x, i) => { if (x === mx && x > 1) lens[i]--; }); }
    const tight = (i) => i > 0 && (main[i].type === 'sidew' || main[i].type === 'worlds') && main[i - 1].type === 'sidew'; // Worlds week runs back to back
    const busy = lens.reduce((a, b) => a + b, 0), gaps = main.filter((_, i) => i > 0 && !tight(i)).length;
    const gapF = Math.max(0, (DAYS - busy) / Math.max(1, gaps)); let acc = 0;
    const md = (d) => { const x = new Date(Date.UTC(2001, 11, 1) + d * 86400000); return [x.getUTCMonth() + 1, x.getUTCDate()]; };
    const cal = {}; let day = 0;
    main.forEach((st, i) => { if (i > 0 && !tight(i)) { day += Math.floor(acc + gapF) - Math.floor(acc); acc += gapF; } const end = Math.min(DAYS - 1, day + lens[i] - 1); cal[st.key] = [md(Math.min(day, DAYS - 1)), md(end)]; day = end + 1; });
    cal.review = [md(362), md(364)];
    return { cal, fits: busy <= DAYS && out.length <= MAX_STEPS };
  }
  const SLOT_PRESETS = {
    rlcs: { major: { EU: 5, NA: 4, SAM: 2, MENA: 2, OCE: 1, APAC: 1, SSA: 1 }, worlds: { EU: 6, NA: 5, SAM: 3, MENA: 3, OCE: 1, APAC: 1, SSA: 1 } },
    equal: { major: { EU: 3, NA: 3, SAM: 2, MENA: 2, OCE: 2, APAC: 2, SSA: 2 }, worlds: { EU: 4, NA: 4, SAM: 3, MENA: 3, OCE: 2, APAC: 2, SSA: 2 } },
    big2: { major: { EU: 6, NA: 5, SAM: 1, MENA: 1, OCE: 1, APAC: 1, SSA: 1 }, worlds: { EU: 7, NA: 6, SAM: 2, MENA: 2, OCE: 1, APAC: 1, SSA: 1 } },
  };
  function rulesOf(w) {
    const src = (w && w.rules) || {}, r = Object.assign({}, RULE_DEF, src);
    // worlds from before free splits stored { majors, opens }
    if (!src.splits && (src.majors || src.opens)) r.splits = Array.from({ length: Math.max(1, +src.majors || 2) }, () => ({ opens: +src.opens || 3, major: true }));
    r.splits = cleanSplits(r.splits) || RULE_DEF.splits.map((x) => Object.assign({}, x));
    delete r.majors; delete r.opens;
    if (r.order) { r.order = cleanOrder(r.order); if (!r.order) delete r.order; }
    Object.keys(RULE_OPTS).forEach((k) => { if (!optsOf(k, r).some(([v]) => v === r[k])) r[k] = RULE_DEF[k]; });
    return r;
  }
  /** n slots over the regions by weight (largest remainder), at least one each */
  function share(n, wt) {
    const tot = RK.reduce((s, r) => s + wt[r], 0), out = {}, rem = [];
    let left = n - RK.length;
    RK.forEach((r) => { const x = (left * wt[r]) / tot; out[r] = 1 + Math.floor(x); rem.push([r, x - Math.floor(x)]); });
    let used = RK.reduce((s, r) => s + out[r], 0);
    rem.sort((a, b) => b[1] - a[1]).forEach(([r]) => { if (used < n) { out[r]++; used++; } });
    return out;
  }
  function regionPower(w) { const o = {}; RK.forEach((r) => { const xs = (w.regions[r] || []).map(ovrOf).sort((a, b) => b - a).slice(0, 8); const v = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 60; o[r] = Math.pow(Math.max(1, v - 62), 2); }); return o; }
  /** the qualification slots a career in this world starts with */
  function slotsFor(w) {
    const r = rulesOf(w);
    if (r.slots === 'strength') { const wt = regionPower(w); return { major: share(16, wt), worlds: share(20, wt) }; }
    const p = SLOT_PRESETS[r.slots] || SLOT_PRESETS.rlcs; return { major: Object.assign({}, p.major), worlds: Object.assign({}, p.worlds) };
  }
  const EV_COL = { window: '#64748b', kickoff: '#8b5cf6', open: '#3b82f6', major: '#eab308', show: '#a855f7', side: '#14b8a6', ewc: '#10b981', lcq: '#0ea5e9', sidew: '#14b8a6', worlds: '#ef4444', cup: '#f97316', nation: '#ec4899', review: '#94a3b8' };
  const M3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  /** The free-order editor: every event as a row to drag or move, remove, or add to. */
  function orderHTML(r) {
    const b = buildSeason(r), st = b.steps, have = new Set(r.order);
    const warn = [];
    if (have.has('wd1') && (!have.has('d1') || r.order.indexOf('wd1') < r.order.indexOf('d1'))) warn.push('The 1v1 World Championship has no 1v1 Opens before it: the four best 1v1 players play it instead.');
    if (have.has('wd2') && (!have.has('d2') || r.order.indexOf('wd2') < r.order.indexOf('d2'))) warn.push('The 2v2 World Championship has no 2v2 Opens before it: the four best duos play it instead.');
    if (have.has('lcq') && r.order.indexOf('lcq') > r.order.indexOf('w')) warn.push('The Last Chance Qualifier comes after the World Championship: it is played, but no longer gives a Worlds spot.');
    if (!have.has('major')) warn.push('No Majors: the World Championship field comes from Opens points and team strength alone.');
    const opts = Object.entries(EV).filter(([k, e]) => e.multi || !have.has(k)).map(([k, e]) => `<option value="${k}">${esc(e.n)}</option>`).join('');
    const row = (s2, i) => { const fixed = i === 0 || i === st.length - 1, j = i - 1, d = b.cal[s2.key][0];
      return `<div class="wd-ord${fixed ? ' fixed' : ''}" ${fixed ? '' : `draggable="true" data-ord="${j}"`} style="--sc:${EV_COL[s2.type] || '#64748b'}"><span class="wd-grip" aria-hidden="true">${fixed ? '' : '⋮⋮'}</span><b>${esc(s2.name)}</b><small>${d[1]} ${M3[d[0] - 1]}${s2.split && (s2.type === 'open' || s2.type === 'major') ? ' · split ' + s2.split : ''}${fixed ? ' · fixed' : ''}</small>${fixed ? '' : `<span class="wd-ord-b"><button type="button" class="btn sm" data-action="wd-ord-move" data-v="${j}:-1" aria-label="Move ${esc(s2.name)} earlier" ${j === 0 ? 'disabled' : ''}>↑</button><button type="button" class="btn sm" data-action="wd-ord-move" data-v="${j}:1" aria-label="Move ${esc(s2.name)} later" ${j === r.order.length - 1 ? 'disabled' : ''}>↓</button><button type="button" class="btn sm" data-action="wd-ord-del" data-v="${j}" aria-label="Remove ${esc(s2.name)}" ${s2.type === 'worlds' ? 'disabled title="Every season has a World Championship"' : ''}>×</button></span>`}</div>`; };
    return `<div class="wd-order"><div class="bt-acts"><label class="bt-inline">Add<select class="select" id="wdAddEv">${opts}</select></label><label class="bt-inline">at<select class="select" id="wdAddAt"><option value="end">the end</option>${st.slice(0, -1).map((x, i) => `<option value="${i}">after ${esc(x.name)}</option>`).join('')}</select></label><button type="button" class="btn sm primary" data-action="wd-ord-add">Add event</button><button type="button" class="btn sm" data-action="wd-order-off" style="margin-left:auto">Back to splits</button></div>
      ${warn.map((x) => `<p class="help wd-warn">${esc(x)}</p>`).join('')}
      <p class="help" style="margin:4px 0 6px">Drag events or use the arrows. A Major closes its split: the Opens after it count towards the next one.</p>
      <div class="wd-ord-list">${st.map(row).join('')}</div></div>`;
  }
  /** Change the event order, refusing a season that does not fit in one year. */
  function setOrder(w, fn) {
    const r = rulesOf(w), od = (r.order || []).slice(); fn(od);
    const clean = cleanOrder(od), b = buildSeason(Object.assign({}, r, { order: clean }));
    if (!b.fits) { K.toast(`That is ${b.steps.length} steps: a season fits ${MAX_STEPS} at most, one day each.`); K.render(); return; }
    w.rules = Object.assign({}, w.rules || {}, { order: clean }); done();
  }
  /* ---------------- season presets ----------------
     One click fills the season structure; everything stays editable afterwards. The "maximum" presets are worked out
     against the one-year limit (buildSeason(...).fits), so they always fit. */
  const SP = (n, opens, major) => Array.from({ length: n }, () => ({ opens, major: major !== false }));
  const ALL_ON = { kickoff: true, side: true, cups: true };
  /** fill the year with Opens: whole splits of MAX_OPENS while they fit, then the last split as full as it can be */
  function fillOpens(base) {
    const fits = (sp) => buildSeason(Object.assign({}, RULE_DEF, base, { splits: sp })).fits;
    const sp = [];
    while (sp.length < MAX_SPLITS && fits(sp.concat({ opens: MAX_OPENS, major: true }))) sp.push({ opens: MAX_OPENS, major: true });
    if (sp.length < MAX_SPLITS) { let k = MAX_OPENS - 1; while (k > 0 && !fits(sp.concat({ opens: k, major: true }))) k--; if (k > 0) sp.push({ opens: k, major: true }); }
    return sp.length ? sp : SP(1, 1);
  }
  /** the most Opens per split (same for every split) that still fits, for n splits */
  function maxOpens(n, base) { let best = 0; for (let k = 1; k <= MAX_OPENS; k++) { if (buildSeason(Object.assign({}, RULE_DEF, base, { splits: SP(n, k) })).fits) best = k; else break; } return best; }
  const PRESETS = [
    { k: 'rlcs', n: 'RLCS', d: 'The real season: Kick-Off, two splits of three Opens and a Major, the EWC before Worlds.', make: () => ({ splits: RULE_DEF.splits.map((x) => Object.assign({}, x)), kickoff: true, ewc: 'pre', nations: 'post', side: true, cups: true }) },
    { k: 'maxmajors', n: 'Maximum Majors', d: 'As many Majors as a season can hold: 40 splits, each one Open and a Major.', make: () => Object.assign({ splits: SP(MAX_SPLITS, 1), ewc: 'pre', nations: 'post' }, ALL_ON) },
    { k: 'maxopens', n: 'Maximum Opens', d: 'As many regional Opens as fit into one year: splits of up to 40 Opens, each closed by a Major.', make: () => { const base = Object.assign({ ewc: 'pre', nations: 'post' }, ALL_ON); return Object.assign({ splits: fillOpens(base) }, base); } },
    { k: 'majorsonly', n: 'Majors only', d: 'No Opens at all: six Majors seeded by team strength, then Worlds.', make: () => ({ splits: SP(6, 0), kickoff: true, ewc: 'pre', nations: 'post', side: false, cups: true }) },
    { k: 'marathon', n: 'Marathon', d: 'Five splits of four Opens and a Major, with every event on the calendar.', make: () => Object.assign({ splits: SP(5, 4), ewc: 's3', nations: 'post' }, ALL_ON) },
    { k: 'regional', n: 'Regional league', d: 'A long run of regional Opens and one Major at the end; no international side events.', make: () => ({ splits: [{ opens: 6, major: false }, { opens: 6, major: false }, { opens: 6, major: true }], kickoff: false, ewc: 'off', nations: 'off', side: true, cups: true }) },
    { k: 'international', n: 'International', d: 'Three splits of two Opens and a Major, the EWC after Major 1 and the nations events after Major 2.', make: () => Object.assign({ splits: SP(3, 2), ewc: 's1', nations: 's2' }, ALL_ON) },
    { k: 'sprint', n: 'Sprint', d: 'A short season: three Opens, one Major and Worlds, nothing else.', make: () => ({ splits: SP(1, 3), kickoff: false, ewc: 'off', nations: 'off', side: false, cups: false, lcq: false }) },
    { k: 'threesplits', n: 'Three splits', d: 'The 2021–23 era: three splits of three Opens and a Major, no Kick-Off, no EWC.', make: () => ({ splits: SP(3, 3), kickoff: false, ewc: 'off', nations: 'post', side: true, cups: true }) },
    { k: 'grandslam', n: 'Grand Slam', d: 'Four Majors like tennis: two Opens before each, the EWC after Major 2, the nations events after Major 4.', make: () => Object.assign({ splits: SP(4, 2), ewc: 's2', nations: 's4' }, ALL_ON) },
    { k: 'worldtour', n: 'World Tour', d: 'Ten stops around the world: one Open and a Major each, the EWC halfway.', make: () => Object.assign({ splits: SP(10, 1), ewc: 's5', nations: 'post' }, ALL_ON) },
    { k: 'quickfire', n: 'Quick-fire', d: 'Four short splits of one Open and a Major; no 1v1/2v2, no cups.', make: () => ({ splits: SP(4, 1), kickoff: true, ewc: 'pre', nations: 'post', side: false, cups: false }) },
    { k: 'longsplits', n: 'Long splits', d: 'Two long splits of ten Opens each, every one closed by a Major.', make: () => Object.assign({ splits: SP(2, 10), ewc: 'pre', nations: 'post' }, ALL_ON) },
    { k: 'nationsyear', n: 'Nations year', d: 'The RLCS splits with the EWC after Major 1 and the Nations Cup and FIFAe World Cup right before Worlds.', make: () => Object.assign({ splits: SP(2, 3), ewc: 's1', nations: 'pre' }, ALL_ON) },
    { k: 'leagueplay', n: 'League Play (S1–S9)', d: 'Classic RLCS: one double round-robin League Play per region with top-8 playoffs, then Worlds. Nothing else.', make: () => ({ splits: [{ opens: 0, major: false, league: 1 }], kickoff: false, ewc: 'off', nations: 'off', side: false, cups: false, lpTeams: 8, lpLegs: 2, lpPlayoffs: true }) },
    { k: 'leaguemajors', n: 'League + Majors', d: 'Two splits: League Play, then an Open and a Major. Every other event on.', make: () => Object.assign({ splits: SP(2, 1).map((x) => Object.assign(x, { league: 1 })), ewc: 'pre', nations: 'post', lpTeams: 10, lpLegs: 1, lpPlayoffs: false }, ALL_ON) },
    { k: 'leagueseason', n: 'League season', d: 'Two splits of home-and-away League Play with 12 teams, each closed by a Major.', make: () => Object.assign({ splits: SP(2, 0).map((x) => Object.assign(x, { league: 1 })), ewc: 'pre', nations: 'post', lpTeams: 12, lpLegs: 2, lpPlayoffs: false }, ALL_ON) },
    { k: 'superleague', n: 'Super League', d: 'Three splits: a 16-team League Play with playoffs, two Opens and a Major each.', make: () => Object.assign({ splits: SP(3, 2).map((x) => Object.assign(x, { league: 1 })), ewc: 's2', nations: 'post', lpTeams: 16, lpLegs: 1, lpPlayoffs: true }, ALL_ON) },
    { k: 'clubchamp', n: 'Club Championship (2027)', d: 'The new format: the Club Championship Kick-Off, a 12-team Club League per region, the Club Finale (the Major), then a Last Chance Qualifier for Worlds.', make: () => Object.assign({ splits: [{ opens: 0, major: true, league: 1 }], ewc: 'pre', nations: 'post', lcq: true, lpTeams: 12, lpLegs: 1, lpPlayoffs: false }, ALL_ON) },
    { k: 'clubhalves', n: 'Club Championship · two halves', d: 'Two Club Leagues, each closed by a Club Finale, with the Kick-Off first and the LCQ before Worlds.', make: () => Object.assign({ splits: SP(2, 0).map((x) => Object.assign(x, { league: 1 })), ewc: 'pre', nations: 'post', lcq: true, lpTeams: 10, lpLegs: 1, lpPlayoffs: false }, ALL_ON) },
    { k: 'clubopens', n: 'Club Championship + Opens', d: 'Club League, then two regional Opens and a Club Finale in each of two splits; the LCQ hands out the last Worlds places.', make: () => Object.assign({ splits: SP(2, 2).map((x) => Object.assign(x, { league: 1 })), ewc: 'pre', nations: 'post', lcq: true, lpTeams: 12, lpLegs: 1, lpPlayoffs: false }, ALL_ON) },
    { k: 'clubplayoffs', n: 'Club Championship · playoffs', d: 'Home-and-away Club League with top-8 playoffs, then the Club Finale and the LCQ. A long league year.', make: () => Object.assign({ splits: [{ opens: 0, major: true, league: 1 }], ewc: 'pre', nations: 'post', lcq: true, lpTeams: 12, lpLegs: 2, lpPlayoffs: true }, ALL_ON) },
    { k: 'clubtour', n: 'Club Championship · Majors tour', d: 'The Kick-Off, a Club League, then three Club Finales with an Open before each, and the LCQ.', make: () => Object.assign({ splits: [{ opens: 0, major: true, league: 1 }, { opens: 1, major: true }, { opens: 1, major: true }], ewc: 's2', nations: 'post', lcq: true, lpTeams: 10, lpLegs: 1, lpPlayoffs: false }, ALL_ON) },
    { k: 'clubcalendar', n: 'Club Championship calendar', d: 'Free order: Kick-Off, Club League and Club Finale, the 1v1/2v2 and EWC block, the LCQ, then Worlds and the off-season.', make: () => ({ order: ['ko', 'league', 'major', 'window', 'fs1', 'league', 'major', 'd1', 'd2', 'ewc', 'lcq', 'wd1', 'wd2', 'w', 'cups', 'fs2', 'enc', 'fifae'] }) },
    { k: 'worldsopener', n: 'Worlds opener', d: 'Free order: the World Championship opens the year, then two splits, the EWC and the off-season.', make: () => Object.assign({ order: ['ko', 'w', 'window', 'open', 'open', 'open', 'major', 'window', 'fs1', 'open', 'open', 'open', 'major', 'd1', 'd2', 'wd1', 'wd2', 'ewc', 'cups', 'fs2', 'enc', 'fifae'] }, ALL_ON) },
    { k: 'festival', n: 'Summer festival', d: 'Free order: Split 1, then every international event in one midsummer block, then Split 2 and Worlds.', make: () => Object.assign({ order: ['ko', 'open', 'open', 'open', 'major', 'window', 'd1', 'd2', 'wd1', 'wd2', 'ewc', 'enc', 'fifae', 'cups', 'fs1', 'window', 'open', 'open', 'open', 'major', 'w', 'fs2'] }, ALL_ON) },
  ];
  let presetCache = null;
  function presetList() {
    if (presetCache) return presetCache;
    presetCache = PRESETS.map((p) => { const patch = p.make(), b = buildSeason(Object.assign({}, RULE_DEF, patch)); return Object.assign({}, p, { patch, leagues: b.steps.filter((x) => x.fmt === 'league').length, opens: b.steps.filter((x) => x.type === 'open' && x.fmt !== 'league').length, majors: b.steps.filter((x) => x.type === 'major').length, steps: b.steps.length, fits: b.fits }); });
    return presetCache;
  }
  /** the preset the world's season matches, if any */
  const presetOf = (r) => presetList().find((p) => (p.patch.order ? same(r.order, cleanOrder(p.patch.order)) : !r.order && SEASON_KEYS.every((k) => same(r[k], Object.assign({}, RULE_DEF, p.patch)[k])))) || null;
  function presetsHTML(r) {
    const cur = presetOf(r);
    return `<div class="wd-presets"><span class="wd-mode-l">Presets</span><div class="wd-preset-grid">${presetList().map((p) => `<button type="button" class="wd-preset${cur && cur.k === p.k ? ' on' : ''}" data-action="wd-preset" data-v="${p.k}" aria-pressed="${!!(cur && cur.k === p.k)}" title="${esc(p.d)}"><b>${esc(p.n)}</b><small>${esc(p.d)}</small><em>${p.leagues ? p.leagues + ' League Play · ' : ''}${p.opens} Opens · ${p.majors} Major${p.majors === 1 ? '' : 's'} · ${p.steps} steps${p.patch.order ? ' · free order' : ''}</em></button>`).join('')}</div></div>`;
  }
  /** Change the splits, refusing a season that no longer fits in one year. */
  function setSplits(w, fn) {
    const r = rulesOf(w), sp = r.splits.map((x) => Object.assign({}, x)); fn(sp);
    const nx = Object.assign({}, r, { splits: cleanSplits(sp) || r.splits }), b = buildSeason(nx);
    if (!b.fits) { K.toast(`That is ${b.steps.length} steps: a season fits ${MAX_STEPS} at most, one day each. Remove some Opens or splits.`); K.render(); return; }
    // "after split N" choices that no longer exist fall back to their defaults
    ['ewc', 'nations'].forEach((k) => { if (/^s\d+$/.test(nx[k]) && +nx[k].slice(1) > nx.splits.length) nx[k] = RULE_DEF[k]; });
    w.rules = Object.assign({}, w.rules || {}, { splits: nx.splits, ewc: nx.ewc, nations: nx.nations }); delete w.rules.majors; delete w.rules.opens;
    done();
  }
  function rulesHTML(w) {
    const r = rulesOf(w), sl = slotsFor(w), changed = Object.keys(RULE_DEF).filter((k) => !same(r[k], RULE_DEF[k])).length + (r.order ? 1 : 0);
    const sel = (k) => `<label class="wd-rule"><span>${RULE_OPTS[k].n}</span><select class="select" data-wd-rule="${k}">${optsOf(k, r).map(([v, l]) => `<option value="${esc(String(v))}" ${v === r[k] ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
    return `<details class="wd-ov wd-rules"${ui.rules ? ' open' : ''} data-wd-rules><summary><b>World rules</b><span class="muted">${changed ? changed + ' changed from RLCS · ' : 'RLCS defaults · '}first season ${r.year} · prize money × ${r.prize}</span></summary>
      <div class="wd-rules-body"><p class="help">Careers started in this world use these rules. Careers already running keep the rules they started with.</p>
        <div class="wd-rule-grid">${Object.keys(RULE_OPTS).filter((k) => !SEASON_KEYS.includes(k)).map(sel).join('')}</div>
        <div class="tile-kicker" style="margin-top:14px">Season structure</div>
        ${presetsHTML(r)}
        ${r.order ? orderHTML(r) : `<div class="bt-acts" style="margin:4px 0 8px"><button type="button" class="btn sm" data-action="wd-order-on">Arrange freely</button><span class="help" style="margin:0">Put every event exactly where you want it.</span></div>
        <div class="wd-splits">${r.splits.map((x, i) => `<div class="wd-split"><b>Split ${i + 1}</b>
            <span class="wd-num"><button type="button" class="btn sm" data-action="wd-split-opens" data-v="${i}:-1" aria-label="One Open fewer in split ${i + 1}" ${x.opens ? '' : 'disabled'}>−</button><input class="input" type="number" min="0" max="${MAX_OPENS}" value="${x.opens}" data-wd-split="${i}" aria-label="Opens in split ${i + 1}" /><button type="button" class="btn sm" data-action="wd-split-opens" data-v="${i}:1" aria-label="One more Open in split ${i + 1}">+</button><small>Open${x.opens === 1 ? '' : 's'}</small></span>
            <span class="wd-num"><button type="button" class="btn sm" data-action="wd-split-lp" data-v="${i}:-1" aria-label="One League Play stage fewer in split ${i + 1}" ${x.league ? '' : 'disabled'}>−</button><input class="input" type="number" min="0" max="${MAX_LEAGUES}" value="${x.league || 0}" data-wd-split-lp="${i}" aria-label="League Play stages in split ${i + 1}" /><button type="button" class="btn sm" data-action="wd-split-lp" data-v="${i}:1" aria-label="One more League Play stage in split ${i + 1}">+</button><small>League Play</small></span>
            <label class="sfx-switch"><input type="checkbox" data-wd-split-major="${i}" ${x.major ? 'checked' : ''} /> <span>Ends with a Major</span></label>
            ${r.splits.length > 1 ? `<button type="button" class="wd-split-x" data-action="wd-split-del" data-v="${i}" aria-label="Remove split ${i + 1}">×</button>` : ''}</div>`).join('')}
          <div class="bt-acts"><button type="button" class="btn sm" data-action="wd-split-add">+ Add a split</button><button type="button" class="btn sm" data-action="wd-split-all" data-v="1">All splits +1 Open</button><button type="button" class="btn sm" data-action="wd-split-all" data-v="-1">All splits −1 Open</button></div></div>
        <div class="wd-rule-grid">${SEASON_KEYS.filter((k) => k !== 'splits' && !LP_KEYS.includes(k)).map(sel).join('')}</div>`}
        <div class="tile-kicker" style="margin-top:12px">League Play</div>
        <p class="help" style="margin:2px 0 6px">Regional round-robin leagues, like RLCS Seasons 1–9: every team plays every other, the table hands out circuit points. Add them per split above${r.order ? ' or as events in the free order' : ''}.</p>
        <div class="wd-rule-grid">${LP_KEYS.map(sel).join('')}</div>
        ${(() => { const b = buildSeason(r), C2 = { window: '#64748b', kickoff: '#8b5cf6', open: '#3b82f6', major: '#eab308', show: '#a855f7', side: '#14b8a6', ewc: '#10b981', lcq: '#0ea5e9', sidew: '#14b8a6', worlds: '#ef4444', cup: '#f97316', nation: '#ec4899', review: '#94a3b8' };
          const M2 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          const nM = b.steps.filter((x) => x.type === 'major').length;
          const nLp = b.steps.filter((x) => x.fmt === 'league').length;
          return `<div class="wd-season"><small>${(() => { const n = new Set(b.steps.filter((x) => x.split && (x.type === 'open' || x.type === 'major')).map((x) => x.split)).size; return n + ' split' + (n === 1 ? '' : 's'); })()} · ${b.steps.filter((x) => x.type === 'open' && x.fmt !== 'league').length} Opens${nLp ? ` and ${nLp} League Play stage${nLp === 1 ? '' : 's'}` : ''} per region · ${nM} Major${nM === 1 ? '' : 's'} · ${b.steps.length} of ${MAX_STEPS} steps${isDefaultSeason(r) ? ' · the RLCS calendar' : ''}${b.steps.length > 120 ? ' · events shortened to fit the year' : ''}</small><ol>${b.steps.map((x) => `<li style="--sc:${C2[x.type] || '#64748b'}"><b>${esc(x.short || x.name)}</b><small>${b.cal[x.key][0][1]} ${M2[b.cal[x.key][0][0] - 1]}</small></li>`).join('')}</ol></div>`; })()}
        <div class="wd-slots"><div><small>Major slots (16)</small>${RK.map((k) => `<span>${k} <b>${sl.major[k]}</b></span>`).join('')}</div><div><small>Worlds slots (20)</small>${RK.map((k) => `<span>${k} <b>${sl.worlds[k]}</b></span>`).join('')}</div></div>
        <div class="bt-acts"><button class="btn sm" data-action="wd-rules-reset" ${changed ? '' : 'disabled'}>Reset to RLCS rules</button></div></div></details>`;
  }

  /* ---------------- import ---------------- */
  /** A world from a shared file, checked and cleaned: only known fields, sane values, fresh ids. */
  function cleanWorld(x) {
    if (!x || typeof x !== 'object' || !x.regions || typeof x.regions !== 'object') return null;
    const str = (v, n, d) => { const t = String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, '').trim().slice(0, n); return t || d; };
    const num = (v, a, b, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? clamp(n, a, b) : d; };
    const w = { id: 'w' + Date.now().toString(36), name: str(x.name, 40, 'Imported world'), regions: {}, top: {}, created: Date.now(), real: !!x.real, style: STYLES[x.style] ? x.style : 'balanced' };
    let teams = 0;
    RK.forEach((r) => {
      w.top[r] = num(x.top && x.top[r], 60, 99, DEF_TOP[r]);
      w.regions[r] = (Array.isArray(x.regions[r]) ? x.regions[r] : []).slice(0, 80).map((t) => {
        if (!t || !Array.isArray(t.players)) return null;
        const players = t.players.slice(0, 4).map((p) => { if (!p) return null; const rating = num(p.rating, 40, 99, 70), o = { name: str(p.name, 16, 'Player'), country: str(p.country, 40, 'England'), rating, age: num(p.age, 15, 40, 21), pot: num(p.pot, rating, 99, rating) }; if (p.real) o.real = true; return o; }).filter(Boolean);
        if (players.length < 3) return null;
        teams++;
        const name = str(t.name, 32, 'Team');
        return { id: Math.random().toString(36).slice(2, 9), name, tag: str(t.tag, 4, name.slice(0, 3)).toUpperCase(), color: okHex(t.color) ? t.color : hsl(ri(0, 359), 70, 48), seed: num(t.seed, 1, 9999, ri(1, 9999)), players, logo: (global.RLGen && global.RLGen.cleanLogo(t.logo)) || undefined, realLogo: !!t.realLogo && hasLogo(name) || undefined };
      }).filter(Boolean);
    });
    if (x.rules && typeof x.rules === 'object') { const rr = {}; const sp = cleanSplits(x.rules.splits); if (sp) rr.splits = sp; const od = cleanOrder(x.rules.order); if (od) rr.order = od; Object.keys(RULE_OPTS).forEach((k) => { const v = x.rules[k]; if (optsOf(k, rr.splits ? rr : RULE_DEF).some(([o]) => o === v)) rr[k] = v; }); w.rules = rr; }
    return teams ? w : null;
  }

  /* ---------------- overview and search ---------------- */
  function overviewHTML(w) {
    const all = [], teams = [];
    RK.forEach((r) => (w.regions[r] || []).forEach((t, i) => { teams.push({ t, r, i, o: ovrOf(t) }); t.players.forEach((p, k) => all.push({ p, t, r, i, start: k < 3 })); }));
    if (!teams.length) return '';
    const str = RK.map((r) => { const xs = (w.regions[r] || []).map(ovrOf).sort((a, b) => b - a).slice(0, 8); return [r, xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0, (w.regions[r] || []).length]; }).sort((a, b) => b[1] - a[1]);
    const lo = Math.min(...str.map((x) => x[1])) - 4, hi = Math.max(...str.map((x) => x[1]));
    const topT = teams.sort((a, b) => b.o - a.o).slice(0, 8), topP = all.slice().sort((a, b) => b.p.rating - a.p.rating).slice(0, 8);
    const wk = all.filter((x) => (x.p.age || 30) <= 20 && (x.p.pot || 0) >= 88).sort((a, b) => b.p.pot - a.p.pot);
    const nat = {}; all.forEach((x) => { nat[x.p.country] = (nat[x.p.country] || 0) + 1; });
    const nats = Object.entries(nat).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const ages = all.filter((x) => x.p.age).map((x) => x.p.age), avgAge = ages.length ? (ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1) : '—';
    const flag = (c) => flagOf(c);
    const go = (x) => `data-action="wd-find" data-v="${x.r}:${x.i}"`;
    return `<details class="wd-ov"${ui.ov ? ' open' : ''} data-wd-ov><summary><b>World overview</b><span class="muted">${teams.length} teams · ${all.length} players · avg age ${avgAge} · ${esc(STYLES[styleOf(w)].i + ' ' + STYLES[styleOf(w)].n)}</span></summary>
      <div class="wd-ov-grid">
        <div><div class="tile-kicker">Region strength <small class="muted">(top 8 average)</small></div>${str.map(([r, v, n]) => `<button class="wd-bar" data-action="wd-reg" data-v="${r}"><span>${r}</span><i style="--w:${Math.max(4, ((v - lo) / Math.max(1, hi - lo)) * 100).toFixed(0)}%"></i><b>${v.toFixed(1)}</b><small>${n}</small></button>`).join('')}</div>
        <div><div class="tile-kicker">Best teams</div>${topT.map((x, k) => `<button class="wd-li" ${go(x)}><span class="wd-rank">${k + 1}</span><span class="wd-sw" style="--tc:${x.t.color}"></span><b>${esc(x.t.name)}</b><small>${x.r}</small><em>${x.o}</em></button>`).join('')}</div>
        <div><div class="tile-kicker">Best players</div>${topP.map((x, k) => `<button class="wd-li" ${go(x)}><span class="wd-rank">${k + 1}</span>${flag(x.p.country)}<b>${esc(x.p.name)}</b><small>${esc(x.t.name)}</small><em>${x.p.rating}</em></button>`).join('')}</div>
        <div><div class="tile-kicker">Wonderkids <small class="muted">(20 or under, potential 88+)</small></div>${wk.length ? wk.slice(0, 8).map((x) => `<button class="wd-li" ${go(x)}>${flag(x.p.country)}<b>${esc(x.p.name)}</b><small>${x.p.age} · ${esc(x.t.name)}</small><em>${x.p.rating}→${x.p.pot}</em></button>`).join('') : '<p class="muted" style="font-size:13px">None yet. Raise a young player’s potential in the team editor.</p>'}
          <div class="tile-kicker" style="margin-top:10px">Nations</div><div class="wd-nats">${nats.map(([c, n]) => `<span>${flag(c)} ${esc(c)} <b>${n}</b></span>`).join('')}</div></div>
      </div></details>`;
  }
  function searchHTML(w) {
    const q = (ui.q || '').trim().toLowerCase();
    let res = '';
    if (q.length >= 2) {
      const hits = [];
      RK.forEach((r) => (w.regions[r] || []).forEach((t, i) => { if (t.name.toLowerCase().includes(q) || String(t.tag).toLowerCase() === q) hits.push({ r, i, t, p: null }); t.players.forEach((p) => { if (String(p.name).toLowerCase().includes(q)) hits.push({ r, i, t, p }); }); }));
      res = `<div class="wd-hits">${hits.slice(0, 12).map((x) => `<button class="wd-li" data-action="wd-find" data-v="${x.r}:${x.i}">${x.p ? flagOf(x.p.country) + `<b>${esc(x.p.name)}</b><small>${esc(x.t.name)} · ${x.r}</small><em>${x.p.rating}</em>` : `<span class="wd-sw" style="--tc:${x.t.color}"></span><b>${esc(x.t.name)}</b><small>team · ${x.r}</small><em>${ovrOf(x.t)}</em>`}</button>`).join('') || '<p class="muted" style="font-size:13px">No team or player matches.</p>'}${hits.length > 12 ? `<p class="help">${hits.length - 12} more: type more of the name.</p>` : ''}</div>`;
    }
    return `<div class="wd-search"><input class="input" id="wdQ" placeholder="Find a team or player anywhere in this world" value="${esc(ui.q || '')}" aria-label="Find a team or player" />${res}</div>`;
  }

  /* ---------------- view ---------------- */
  function render(app) {
    const w = cur();
    const head = `<div class="page-head" data-crumb="Custom worlds"><button class="btn sm" data-action="nav" data-v="home">${ic('left')} Main menu</button><h1>Custom worlds</h1><div class="head-actions"><button class="btn sm" data-action="wd-import">Import world</button><button class="btn sm primary" data-action="wd-newpick">${ic('edit')} New world</button></div></div>`;
    const chips = D.list.length ? `<div class="bt-saved">${D.list.map((x) => { const n = RK.reduce((s, r) => s + (x.regions[r] || []).length, 0); return `<button class="bt-chip${w && x.id === w.id ? ' on' : ''}" data-action="wd-open" data-v="${x.id}" style="--a:#3b82f6;--b:#0b1226"><span class="wd-globe" aria-hidden="true">🌍</span><span><b>${esc(x.name)}</b><small>${n} teams · ${x.real ? 'real players' : 'generated players'}</small></span></button>`; }).join('')}</div>` : '';
    if (!w) {
      app.innerHTML = `<div class="bt wd">${head}${chips}<div class="bt-empty"><span class="wd-big" aria-hidden="true">🌍</span><h2>Build your own Rocket League world</h2><p>Every region filled with generated teams and players, and every one of them yours to change: names, tags, colours, logos, nations, ratings, ages and potential. Add as many teams as you like, then start a career in it. Real organisations can still join and return during the career.</p><div class="bt-acts wd-newbtns"><button class="btn primary" data-action="wd-new">${ic('edit')} Generated players</button><button class="btn primary" data-action="wd-new" data-v="real">${ic('edit')} Real players</button></div><p class="help">With real players, every real RLCS player is dealt onto the generated teams. Add more teams than they can fill and the rest get generated players.</p></div></div>`;
      return;
    }
    const reg = RK.includes(ui.reg) ? ui.reg : 'EU', teams = w.regions[reg] || [];
    const tabs = `<div class="seg wd-regs" role="tablist">${RK.map((r) => { const n = (w.regions[r] || []).length; return `<button role="tab" aria-selected="${r === reg}" class="${r === reg ? 'active' : ''}${n < MIN ? ' low' : ''}" data-action="wd-reg" data-v="${r}">${r} <small>${n}</small></button>`; }).join('')}</div>`;
    const short = RK.filter((r) => (w.regions[r] || []).length < MIN);
    const sorted = teams.map((t, i) => ({ t, i })).sort((a, b) => ovrOf(b.t) - ovrOf(a.t));
    app.innerHTML = `<div class="bt wd">${head}${chips}
      <div class="wd-top"><label class="wd-name">World name<input class="input" id="wdName" maxlength="40" value="${esc(w.name)}" /></label>
        <div class="bt-acts"><button class="btn primary" data-action="wd-career" ${short.length ? 'disabled' : ''}>${ic('right')} Start a career in this world</button><button class="btn" data-action="wd-dup">Duplicate</button><button class="btn" data-action="wd-export">Export</button><button class="btn danger" data-action="wd-delete">Delete world</button></div>
        ${short.length ? `<p class="co-bad wd-warn">Every region needs at least ${MIN} teams for its Opens. Too few in: ${short.map((r) => `${r} (${(w.regions[r] || []).length})`).join(', ')}.</p>` : `<p class="help wd-warn">${RK.reduce((s, r) => s + (w.regions[r] || []).length, 0)} teams across 7 regions. Real organisations (former and current RLCS clubs, and orgs new to Rocket League) can still enter and return during the career.</p>`}</div>
      <div class="wd-mode"><span class="wd-mode-l">Players</span><div class="seg" role="group" aria-label="Players"><button class="${w.real ? '' : 'active'}" aria-pressed="${!w.real}" data-action="wd-real" data-v="0">Generated</button><button class="${w.real ? 'active' : ''}" aria-pressed="${!!w.real}" data-action="wd-real" data-v="1">Real players</button></div>
        ${w.real ? (() => { const all = RK.reduce((s, r) => s + realPool(r).length, 0), left = RK.reduce((s, r) => s + unusedReal(w, r).length, 0); return `<span class="help">${all - left} of ${all} real players are on teams${left ? ` · ${left} without a team (add teams to place them)` : ''}. Teams beyond them get generated players.</span>${w.orgs ? '' : `<button class="btn sm" data-action="wd-redeal">${ic('replay')} Re-deal real players</button>`}`; })() : `<span class="help">Every player is generated. Switch to real players to deal the real RLCS players onto these teams.</span>`}</div>
      ${w.orgs ? `<div class="wd-mode wd-orgbar"><span class="wd-mode-l">Organisations</span>
        <button class="btn sm" data-action="wd-orgshuffle">${ic('replay')} Reshuffle organisations</button>
        ${w.real ? `<div class="seg" role="group" aria-label="Real players"><button class="${w.realMode === 'shuffle' ? '' : 'active'}" aria-pressed="${w.realMode !== 'shuffle'}" data-action="wd-pmode" data-v="keep">Today's rosters</button><button class="${w.realMode === 'shuffle' ? 'active' : ''}" aria-pressed="${w.realMode === 'shuffle'}" data-action="wd-pmode" data-v="shuffle">Shuffled</button></div>${w.realMode === 'shuffle' ? `<button class="btn sm" data-action="wd-pmode" data-v="again">${ic('replay')} Shuffle again</button>` : ''}` : ''}
        <span class="help">${w.orgs.shuffle ? 'A random draw of organisations.' : 'The strongest current teams, the newest former organisations and the biggest sports clubs.'}${w.real ? (w.realMode === 'shuffle' ? ' Every real player of a region, also from organisations that are not in this world, is shuffled across its organisations.' : ' Current teams keep their real rosters; the region\'s other real players join the other organisations.') : ''}</span></div>` : ''}
      ${rulesHTML(w)}${overviewHTML(w)}${searchHTML(w)}
      ${tabs}
      <section class="co-step wd-region"><h3>${esc(REGIONS[reg])} <span class="muted bt-opt">${teams.length} teams · click a team to edit it</span></h3>
        <div class="bt-acts"><button class="btn sm primary" data-action="wd-add">+ Add team</button><button class="btn sm" data-action="wd-add" data-v="5">+ Add 5</button>
          <label class="bt-inline">Best team rating<select class="select" id="wdTop">${(() => { const tv = w.top[reg] || DEF_TOP[reg]; return Array.from(new Set([70, 74, 78, 80, 82, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 98, tv])).sort((x, y) => x - y).map((n) => `<option value="${n}" ${n === tv ? 'selected' : ''}>${n}</option>`).join(''); })()}</select></label>
          <button class="btn sm" data-action="wd-regen">${ic('replay')} Regenerate ${esc(reg)}</button></div>
        <div class="bt-teams wd-teams">${sorted.map(({ t, i }, k) => `<button class="bt-team" data-action="wd-team" data-v="${i}" style="--tc:${t.color}"><span class="wd-rank">${k + 1}</span>${K.badge({ name: t.name, tag: t.tag, color: t.color, logoKey: 'world:' + tid(w, t) }, 'md')}<span><b>${esc(t.name)}</b><small>${esc(t.tag)} · OVR ${ovrOf(t)}${t.src && t.src !== 'gen' ? ` · <i class="wd-src s-${t.src}">${{ cur: 'Current', former: 'Former', sport: 'Sports club' }[t.src]}</i>` : ''}</small><em>${t.players.slice(0, 3).map((p) => esc(p.name)).join(' · ')}</em>${w.real ? (() => { const n = t.players.filter((p) => p.real).length; return `<i class="wd-realn${n ? '' : ' gen'}">${n ? n + ' real' : 'generated'}</i>`; })() : ''}</span></button>`).join('')}</div>
      </section></div>`;
    const nm = app.querySelector('#wdName'); if (nm) nm.addEventListener('change', () => { w.name = nm.value.trim().slice(0, 40) || w.name; done(); });
    const rd = app.querySelector('[data-wd-rules]'); if (rd) rd.addEventListener('toggle', () => { ui.rules = rd.open; });
    app.querySelectorAll('[data-wd-rule]').forEach((el) => el.addEventListener('change', () => {
      const k = el.dataset.wdRule, o = RULE_OPTS[k] && optsOf(k, rulesOf(w)).find(([v]) => String(v) === el.value); if (!o) return;
      w.rules = Object.assign({}, w.rules || {}, { [k]: o[0] }); done(); K.toast(RULE_OPTS[k].n + ': ' + o[1] + '.');
    }));
    let dragFrom = null;
    app.querySelectorAll('[data-ord]').forEach((el) => {
      el.addEventListener('dragstart', (e) => { dragFrom = +el.dataset.ord; el.classList.add('drag'); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragFrom)); } catch (x) { /* old browsers */ } });
      el.addEventListener('dragend', () => el.classList.remove('drag'));
      el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
      el.addEventListener('dragleave', () => el.classList.remove('over'));
      el.addEventListener('drop', (e) => { e.preventDefault(); const to = +el.dataset.ord; if (dragFrom == null || to === dragFrom) return; const from = dragFrom; dragFrom = null; setOrder(w, (od) => { const [x] = od.splice(from, 1); od.splice(to, 0, x); }); });
    });
    app.querySelectorAll('[data-wd-split]').forEach((el) => el.addEventListener('change', () => { const i = +el.dataset.wdSplit; setSplits(w, (sp) => { sp[i].opens = Math.max(0, Math.min(MAX_OPENS, parseInt(el.value, 10) || 0)); }); }));
    app.querySelectorAll('[data-wd-split-lp]').forEach((el) => el.addEventListener('change', () => { const i = +el.dataset.wdSplitLp; setSplits(w, (sp) => { sp[i].league = Math.max(0, Math.min(MAX_LEAGUES, parseInt(el.value, 10) || 0)); }); }));
    app.querySelectorAll('[data-wd-split-major]').forEach((el) => el.addEventListener('change', () => { const i = +el.dataset.wdSplitMajor; setSplits(w, (sp) => { sp[i].major = el.checked; }); }));
    const ov = app.querySelector('[data-wd-ov]'); if (ov) ov.addEventListener('toggle', () => { ui.ov = ov.open; });
    const qi = app.querySelector('#wdQ'); if (qi) qi.addEventListener('input', () => { ui.q = qi.value; const pos = qi.selectionStart; K.render(); const n = document.getElementById('wdQ'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
    const tp = app.querySelector('#wdTop'); if (tp) tp.addEventListener('change', () => { w.top[reg] = +tp.value; done(); });
  }
  let rt = 0;
  function done() { persist(); const w = cur(); if (w) registerLogos(w); clearTimeout(rt); rt = setTimeout(() => K.render(), 0); }

  /* ---------------- team editor ---------------- */
  function openTeam(i) {
    const w = cur(), reg = ui.reg, t = w && (w.regions[reg] || [])[i]; if (!t) return;
    const all = Object.keys((global.RL_DATA && global.RL_DATA.flags) || {}).filter((c) => /^[A-Z]/.test(c)).sort((x, y) => x.localeCompare(y));
    const opts = (c) => all.map((x) => `<option value="${esc(x)}" ${x === c ? 'selected' : ''}>${esc(x)}</option>`).join('');
    K.openModal(`${K.modalHead('Edit team', esc(REGIONS[reg]) + ' · everything is yours to change. The first three players start.')}
      <form class="modal-body bt-tform" id="wdTeamForm">
        <div class="bt-thead"><button type="button" class="bt-tlogo wd-logobtn" data-action="wd-tlogopick" data-v="${i}" aria-label="Choose the logo" title="Choose the logo">${K.badge({ name: t.name, tag: t.tag, color: t.color, logoKey: 'world:' + tid(w, t) }, 'lg')}</button><div class="bt-row3">
          <label>Team name<input class="input" name="name" maxlength="32" value="${esc(t.name)}" required /></label>
          <label>Tag<input class="input" name="tag" maxlength="4" value="${esc(t.tag)}" /></label>
          <label>Colour<input type="color" class="input" name="color" value="${t.color}" style="height:40px;padding:3px" /></label></div></div>
        <div class="bt-acts"><button type="button" class="btn sm" data-action="wd-tlogopick" data-v="${i}">${ic('edit')} Choose logo</button><button type="button" class="btn sm" data-action="wd-tlogo" data-v="${i}">${ic('replay')} Random logo</button><button type="button" class="btn sm" data-action="wd-tplayers" data-v="${i}">${ic('replay')} New players</button>
          <label class="bt-inline">Region<select class="select" name="region">${RK.map((k) => `<option value="${k}" ${k === reg ? 'selected' : ''}>${REGIONS[k]}</option>`).join('')}</select></label></div>
        <div class="wd-phead" aria-hidden="true"><span></span><span>Name</span><span>Nation</span><span>Rating</span><span>Age</span><span>Potential</span></div>
        <div class="bt-players">${t.players.map((p, k) => `<div class="bt-prow wd-prow"><small>${k < 3 ? 'Starter ' + (k + 1) : 'Substitute'}${p.real ? ' · <b class="wd-real">Real</b>' : ''}</small><input class="input" name="pn${k}" maxlength="16" value="${esc(p.name)}" aria-label="Player ${k + 1} name" required /><select class="select" name="pc${k}" aria-label="Nation">${opts(p.country)}</select><label class="wd-n"><small>Rating</small><input class="input bt-rate" type="number" name="pr${k}" min="40" max="99" value="${p.rating}" aria-label="Rating" /></label><label class="wd-n"><small>Age</small><input class="input bt-rate" type="number" name="pa${k}" min="15" max="40" value="${p.age || ''}" placeholder="${p.real ? 'real' : '21'}" aria-label="Age" /></label><label class="wd-n"><small>Potential</small><input class="input bt-rate" type="number" name="pp${k}" min="40" max="99" value="${p.pot || ''}" placeholder="auto" aria-label="Potential" /></label></div>`).join('')}</div>
      </form>
      <div class="modal-foot"><button class="btn danger" data-action="wd-tdel" data-v="${i}" style="margin-right:auto">Delete team</button><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="wd-tsave" data-v="${i}">Save team</button></div>`, { size: 'lg' });
  }
  /** read the editor; returns the region the team should move to (or null) */
  function readTeam(t) {
    const f = document.getElementById('wdTeamForm'); if (!f) return null;
    if (!f.reportValidity()) return false;
    const fd = new FormData(f);
    t.name = String(fd.get('name')).trim().slice(0, 32) || t.name;
    t.tag = String(fd.get('tag') || '').replace(/[^\p{L}\p{N}]/gu, '').toUpperCase().slice(0, 4) || t.name.split(/\s+/).map((x) => x[0]).join('').toUpperCase().slice(0, 4);
    if (okHex(String(fd.get('color')))) t.color = String(fd.get('color'));
    t.players = t.players.map((p, k) => {
      const rating = clamp(parseInt(fd.get('pr' + k), 10) || p.rating, 40, 99), age = parseInt(fd.get('pa' + k), 10), pot = parseInt(fd.get('pp' + k), 10);
      const o = { name: String(fd.get('pn' + k) || p.name).trim().slice(0, 16) || p.name, country: String(fd.get('pc' + k) || p.country), rating, age: age ? clamp(age, 15, 40) : p.real ? undefined : p.age || 21, pot: pot ? clamp(pot, rating, 99) : p.real ? undefined : clamp(p.pot || rating, rating, 99) };
      if (p.real) o.real = true;
      return o;
    });
    return String(fd.get('region') || ui.reg);
  }

  /* ---------------- actions ---------------- */
  function onAction(a, v) {
    if (!a.startsWith('wd-')) return false;
    const w = cur(), reg = ui.reg;
    switch (a) {
      case 'wd-newpick': ui.style = ui.style || 'balanced'; ui.tm = ui.tm || 'gen'; ui.orgs = ui.orgs || { cur: true, former: true, sport: true, size: 'std' }; K.openModal(`${K.modalHead('New world', 'Pick the teams, then who plays for them. Everything stays editable.')}<div class="modal-body wd-style"><span class="wd-mode-l">Teams</span><div class="seg wd-tm" role="radiogroup" aria-label="Teams"><button role="radio" aria-checked="${ui.tm === 'gen'}" class="${ui.tm === 'gen' ? 'active' : ''}" data-action="wd-tm" data-v="gen">Generated teams</button><button role="radio" aria-checked="${ui.tm === 'org'}" class="${ui.tm === 'org' ? 'active' : ''}" data-action="wd-tm" data-v="org">Real organisations</button></div>
          <div class="wd-orgs"${ui.tm === 'org' ? '' : ' hidden'}>${[['cur', 'Current RLCS teams', 'Every team of this season, strongest first'], ['former', 'Former Rocket League organisations', 'Organisations from earlier seasons, most recent first'], ['sport', 'Sports clubs', 'Football, NFL, NHL and MLB clubs entering Rocket League']].map(([k, n, d]) => `<label class="wd-org"><input type="checkbox" data-wd-org="${k}" ${ui.orgs[k] ? 'checked' : ''} /><span><b>${n}</b><small>${d}</small></span></label>`).join('')}
            <div class="wd-orgopts"><label class="wd-org"><input type="checkbox" data-wd-org="shuffle" ${ui.orgs.shuffle ? 'checked' : ''} /><span><b>Shuffle the organisations</b><small>A random draw from each kind instead of the strongest, newest and biggest first: a different world every time</small></span></label>
              <label class="wd-org"><input type="checkbox" data-wd-org="pshuffle" ${ui.orgs.pshuffle ? 'checked' : ''} /><span><b>Shuffle the real players</b><small>With real players: every real player, also from organisations that are not in the world, is shuffled across all its organisations instead of keeping today's rosters</small></span></label></div>
            <label class="bt-inline">Teams per region<select class="select" id="wdOrgSize">${Object.entries(SIZES).map(([k, x]) => `<option value="${k}" ${ui.orgs.size === k ? 'selected' : ''}>${x.n} · ${x.d}</option>`).join('')}</select></label>
            <p class="help" style="margin:6px 0 0">With several kinds picked, each region gets about half current teams, a third former organisations and the rest sports clubs; generated teams fill any places left. With real players, current teams keep their rosters and the region's other current players are dealt onto the other organisations. When the real players run out, the rest are generated.</p></div></div>
          <div class="modal-body wd-style wd-gen-only"${ui.tm === 'org' ? ' hidden' : ''}><span class="wd-mode-l">Style</span><div class="wd-styles" role="radiogroup" aria-label="World style">${Object.entries(STYLES).map(([k, x]) => `<button role="radio" aria-checked="${k === ui.style}" class="wd-sty${k === ui.style ? ' on' : ''}" data-action="wd-style" data-v="${k}"><span aria-hidden="true">${x.i}</span><b>${x.n}</b><small>${x.d}</small></button>`).join('')}</div></div><div class="modal-body wd-pick"><button class="bt-chip" data-action="wd-new" style="--a:#3b82f6;--b:#0b1226"><span class="wd-globe" aria-hidden="true">🎲</span><span><b>Generated players</b><small>Every player is made up: names, nations, ratings, ages.</small></span></button><button class="bt-chip" data-action="wd-new" data-v="real" style="--a:#f59e0b;--b:#2a1606"><span class="wd-globe" aria-hidden="true">⭐</span><span><b>Real players</b><small>Every real RLCS player is dealt onto the generated teams, the best to the strongest. More teams than they can fill get generated players.</small></span></button></div>`, { size: 'sm' }); return true;
      case 'wd-new': {
        if (ui.tm === 'org') {
          const o = Object.assign({}, ui.orgs); document.querySelectorAll('[data-wd-org]').forEach((el) => { o[el.dataset.wdOrg] = el.checked; }); const sz = document.getElementById('wdOrgSize'); if (sz) o.size = sz.value; ui.orgs = o;
          if (!o.cur && !o.former && !o.sport) { K.toast('Pick at least one kind of organisation.'); return true; }
          K.closeModal(); const nw = newOrgWorld(v === 'real', o); K.render(); window.scrollTo({ top: 0 });
          const cnt = (src) => RK.reduce((a, r) => a + nw.regions[r].filter((t) => t.src === src).length, 0), rp = RK.reduce((a, r) => a + nw.regions[r].reduce((b, t) => b + t.players.filter((p) => p.real).length, 0), 0);
          K.toast(`${cnt('cur')} current, ${cnt('former')} former, ${cnt('sport')} sports clubs, ${cnt('gen')} generated${v === 'real' ? ` · ${rp} real players` : ''}.`); return true;
        }
        K.closeModal(); newWorld(v === 'real', ui.style); K.render(); window.scrollTo({ top: 0 }); K.toast(STYLES[ui.style || 'balanced'].n + ' world created.'); return true;
      }
      case 'wd-tm': ui.tm = v === 'org' ? 'org' : 'gen'; document.querySelectorAll('#modalRoot .wd-tm button').forEach((b) => { const on = b.dataset.v === ui.tm; b.classList.toggle('active', on); b.setAttribute('aria-checked', on); }); { const og = document.querySelector('#modalRoot .wd-orgs'), gn = document.querySelector('#modalRoot .wd-gen-only'); if (og) og.hidden = ui.tm !== 'org'; if (gn) gn.hidden = ui.tm === 'org'; } return true;
      case 'wd-style': if (STYLES[v]) { ui.style = v; document.querySelectorAll('#modalRoot .wd-sty').forEach((b) => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); } return true;
      case 'wd-rules-reset': w.rules = {}; done(); K.toast('Back to the RLCS rules.'); return true;
      case 'wd-preset': { const p = presetList().find((x) => x.k === v); if (!p) return true;
        if (!p.fits) { K.toast(p.n + ' does not fit into one year.'); return true; }
        const r2 = Object.assign({}, w.rules || {}, JSON.parse(JSON.stringify(p.patch))); if (!p.patch.order) delete r2.order; else r2.order = cleanOrder(p.patch.order); delete r2.majors; delete r2.opens; w.rules = r2; done();
        K.toast(`${p.n}: ${p.opens} Opens, ${p.majors} Major${p.majors === 1 ? '' : 's'}, ${p.steps} steps. Everything stays editable.`); return true; }
      case 'wd-order-on': { const r = rulesOf(w); w.rules = Object.assign({}, w.rules || {}, { order: toOrder(buildSeason(r).steps) }); done(); K.toast('Now arrange every event freely.'); return true; }
      case 'wd-order-off': { const r2 = Object.assign({}, w.rules || {}); delete r2.order; w.rules = r2; done(); K.toast('Back to the split editor.'); return true; }
      case 'wd-ord-move': { const [i, d] = String(v).split(':').map(Number); setOrder(w, (od) => { const j = i + d; if (j < 0 || j >= od.length) return; [od[i], od[j]] = [od[j], od[i]]; }); return true; }
      case 'wd-ord-del': setOrder(w, (od) => { if (od[+v] !== 'w') od.splice(+v, 1); }); return true;
      case 'wd-ord-add': { const t = (document.getElementById('wdAddEv') || {}).value, at = (document.getElementById('wdAddAt') || {}).value; if (!EV[t]) return true;
        setOrder(w, (od) => { const pos = at === 'end' ? od.length : Math.max(0, Math.min(od.length, +at)); od.splice(pos, 0, t); }); K.toast(EV[t].n + ' added.'); return true; }
      case 'wd-split-add': setSplits(w, (sp) => { if (sp.length >= MAX_SPLITS) { K.toast('At most ' + MAX_SPLITS + ' splits.'); return; } const last = sp[sp.length - 1] || { opens: 3, major: true }; sp.push({ opens: last.opens, major: last.major }); }); return true;
      case 'wd-split-del': setSplits(w, (sp) => { if (sp.length > 1) sp.splice(+v, 1); }); return true;
      case 'wd-split-lp': { const [i, d] = String(v).split(':').map(Number); setSplits(w, (sp) => { if (sp[i]) sp[i].league = Math.max(0, Math.min(MAX_LEAGUES, (sp[i].league || 0) + d)); }); return true; }
      case 'wd-split-opens': { const [i, d] = String(v).split(':').map(Number); setSplits(w, (sp) => { if (sp[i]) sp[i].opens = Math.max(0, Math.min(MAX_OPENS, sp[i].opens + d)); }); return true; }
      case 'wd-split-all': setSplits(w, (sp) => sp.forEach((x) => { x.opens = Math.max(0, Math.min(MAX_OPENS, x.opens + (+v))); })); return true;
      case 'wd-dup': { const c = JSON.parse(JSON.stringify(w)); c.id = 'w' + Date.now().toString(36); c.name = (w.name + ' (copy)').slice(0, 40); c.created = Date.now(); RK.forEach((r) => (c.regions[r] || []).forEach((t) => { t.id = Math.random().toString(36).slice(2, 9); })); D.list.unshift(c); D.cur = c.id; persist(); registerLogos(c); K.render(); K.toast('Copied: you are now editing ' + c.name + '.'); return true; }
      case 'wd-export': { const fn = String(w.name).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'world';
        const out = { kind: 'rlsim-world', v: 1, world: { name: w.name, real: !!w.real, style: styleOf(w), rules: rulesOf(w), top: w.top, regions: w.regions } };
        K.openModal(`${K.modalHead('Export ' + w.name, 'Share this world: download the file or copy the text, then use Import world on any copy of the simulator.')}<div class="modal-body"><textarea class="input mono" id="jsonOut" rows="8" style="width:100%;font-size:12px" readonly>${esc(JSON.stringify(out))}</textarea></div><div class="modal-foot"><button class="btn" data-action="copy-json">Copy</button><button class="btn primary" data-action="dl-json" data-v="${esc(fn)}.rlworld.json">Download file</button></div>`, { size: 'md' });
        return true; }
      case 'wd-import': K.openModal(`${K.modalHead('Import a world', 'Choose a world file someone shared, or paste its text. It is added next to your other worlds.')}<div class="modal-body"><div class="field"><label for="wdImpFile">World file</label><input class="input" type="file" id="wdImpFile" accept="application/json,.json" /></div><textarea class="input mono" id="wdImpText" rows="6" style="width:100%;font-size:12px" placeholder='{"kind":"rlsim-world", ...}'></textarea></div><div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="wd-import-go">Import</button></div>`, { size: 'md' });
        { const f = document.getElementById('wdImpFile'); if (f) f.addEventListener('change', (e) => { const x = e.target.files[0]; if (x) x.text().then((t) => { const ta = document.getElementById('wdImpText'); if (ta) ta.value = t; }); }); }
        return true;
      case 'wd-import-go': { let b; try { b = JSON.parse((document.getElementById('wdImpText') || {}).value || ''); } catch (e) { b = null; }
        const nw = b && b.kind === 'rlsim-world' ? cleanWorld(b.world) : null;
        if (!nw) { K.toast('That is not a world file.'); return true; }
        D.list.unshift(nw); D.cur = nw.id; ui.reg = 'EU'; persist(); registerLogos(nw); K.closeModal(); K.render(); K.toast(nw.name + ' imported: ' + RK.reduce((n, r) => n + nw.regions[r].length, 0) + ' teams.'); return true; }
      case 'wd-find': { const [r, i] = String(v).split(':'); if (RK.includes(r) && w.regions[r] && w.regions[r][+i]) { ui.reg = r; ui.q = ''; K.render(); openTeam(+i); } return true; }
      case 'wd-open': D.cur = v; persist(); K.render(); return true;
      case 'wd-reg': ui.reg = v; K.render(); return true;
      case 'wd-add': { const n = +v || 1, list = (w.regions[reg] = w.regions[reg] || []), lo = Math.min(...list.map(ovrOf).concat([70])); let real = 0;
        for (let k = 0; k < n; k++) {
          const t = genTeam(w, reg, clamp(lo + rnd(-2, 4), 55, 95));
          if (w.real) { const left = unusedReal(w, reg).slice(0, 4); left.forEach((x, j) => { t.players[j] = x; }); real += left.length; }
          list.push(t);
        }
        done(); K.toast((n === 1 ? 'Team added' : n + ' teams added') + (w.real ? (real ? ' with ' + real + ' real player' + (real === 1 ? '' : 's') + ' who had no team.' : ' with generated players: every real player already has a team.') : n === 1 ? ': click it to edit.' : '.')); return true; }
      case 'wd-regen': K.confirm('Regenerate ' + REGIONS[reg] + '?', 'Every team and player in ' + REGIONS[reg] + ' is replaced by new generated ones (' + Math.max(MIN, (w.regions[reg] || []).length) + ' teams, best rated about ' + (w.top[reg] || DEF_TOP[reg]) + ').', 'Regenerate', () => { genRegion(w, reg, Math.max(MIN, (w.regions[reg] || []).length), w.top[reg] || DEF_TOP[reg]); if (w.real) { dealRegion(w, reg); fixDupes(w); } K.closeModal(); done(); }); return true;
      case 'wd-real': {
        const on = v === '1'; if (!!w.real === on) return true;
        if (w.orgs) { K.confirm(on ? 'Use the real players?' : 'Use generated players only?', on ? (w.realMode === 'shuffle' ? 'Every real player of each region, also from organisations that are not in this world, is shuffled across its organisations. Your player edits are replaced.' : 'Current teams get their real rosters back and every other current player is dealt onto the other organisations, best to the biggest. Your player edits are replaced.') : 'Every organisation gets generated players of about its level. Your player edits are replaced.', on ? 'Use real players' : 'Use generated players', () => { w.real = on; staffOrgs(w, on); K.closeModal(); done(); }); return true; }
        if (on) K.confirm('Use the real players?', 'Every real RLCS player is dealt onto this world’s teams, the best to the strongest teams. Regions with fewer teams than the real scene get new teams so every real player has one. Teams they can’t fill keep generated players. Existing team names, tags and logos stay as they are.', 'Deal real players', () => { w.real = true; const left = dealAll(w, true); K.closeModal(); done(); K.toast(left ? left + ' real players have no team yet: add teams to place them.' : 'Real players dealt onto the teams.'); });
        else K.confirm('Use generated players only?', 'Every real player is replaced by a generated player of about the same level.', 'Use generated players', () => { w.real = false; const { p } = allNames(w); RK.forEach((r) => (w.regions[r] || []).forEach((t) => { t.players = t.players.map((x, k) => x.real ? genPlayer(r, x.rating + rnd(-2, 2), p) : x); })); K.closeModal(); done(); });
        return true;
      }
      case 'wd-orgshuffle': if (!w || !w.orgs) return true; K.confirm('Reshuffle the organisations?', 'Every region gets a new random draw of organisations (' + ['cur', 'former', 'sport'].filter((k) => w.orgs[k]).map((k) => ({ cur: 'current teams', former: 'former organisations', sport: 'sports clubs' })[k]).join(', ') + '), with ' + (w.real ? (w.realMode === 'shuffle' ? 'the real players shuffled across them' : 'real players') : 'generated players') + '. Teams you added by hand stay. Your edits to the other teams are replaced.', 'Reshuffle', () => { w.orgs.shuffle = true; buildOrgRegions(w, w.orgs); staffOrgs(w, w.real); persist(); registerLogos(w); K.closeModal(); done(); const n = RK.reduce((a, r) => a + w.regions[r].filter((t) => t.src && t.src !== 'gen').length, 0); K.toast(n + ' organisations drawn.'); }); return true;
      case 'wd-pmode': {
        if (!w || !w.orgs || !w.real) return true;
        const mode = v === 'keep' ? 'keep' : 'shuffle';
        if (v !== 'again' && w.realMode === mode) return true;
        K.confirm(mode === 'shuffle' ? (v === 'again' ? 'Shuffle the real players again?' : 'Shuffle the real players?') : 'Back to today\'s rosters?', mode === 'shuffle' ? 'Every real player of each region, also from organisations that are not in this world, is dealt across its organisations in random order. Only real players are shuffled in; places left over get generated players. Your player edits are replaced.' : 'Current teams get their real rosters back and the region\'s other real players join the other organisations, best to the biggest. Your player edits are replaced.', mode === 'shuffle' ? 'Shuffle' : 'Use today\'s rosters', () => { w.realMode = mode; staffOrgs(w, true, mode); persist(); K.closeModal(); done(); });
        return true;
      }
      case 'wd-redeal': K.confirm('Re-deal the real players?', 'Every region’s real players are shuffled onto its teams again, the best to the strongest teams. Your edits to real players are reset; generated players on full teams may be replaced.', 'Re-deal', () => { const left = dealAll(w); K.closeModal(); done(); K.toast('Real players re-dealt' + (left ? ': ' + left + ' have no team.' : '.')); }); return true;
      case 'wd-team': openTeam(+v); return true;
      case 'wd-tlogo': { const t = w.regions[reg][+v]; if (readTeam(t) === false) return true; if (global.RLGen.realLogo(t.name)) t.logo = { d: Object.assign(global.RLGen.randomLogo(), { nm: t.name }), color: t.color }; else { delete t.logo; t.realLogo = false; t.seed = ri(1, 9999); } persist(); registerLogos(w); openTeam(+v); K.render(); return true; }
      case 'wd-tlogopick': { const t = w.regions[reg][+v]; if (!t || readTeam(t) === false) return true; persist(); registerLogos(w);
        global.RLGen.studio({ name: t.name, tag: t.tag, color: t.color, logo: t.logo, real: global.RLGen.realLogo(t.name) ? t.name : null, now: K.badge({ name: t.name, tag: t.tag, color: t.color, logoKey: 'world:' + tid(w, t) }, 'xl'),
          save(l, col) { const was = t.logo; if (l) t.logo = l; else { delete t.logo; t.realLogo = true; } if (col) t.color = col; if (!persist()) { if (was) t.logo = was; else delete t.logo; } registerLogos(w); }, back() { K.render(); openTeam(+v); } }); return true; }
      case 'wd-tplayers': { const t = w.regions[reg][+v]; if (readTeam(t) === false) return true; const { p } = allNames(w); t.players.forEach((x) => p.delete(String(x.name).toLowerCase())); const lv = ovrOf(t); t.players = [0, 1, 2, 3].map((k) => genPlayer(reg, lv + rnd(-3, 3) - (k === 3 ? 4 : 0), p)); persist(); openTeam(+v); K.render(); return true; }
      case 'wd-tsave': {
        const list = w.regions[reg], t = list[+v], to = readTeam(t); if (to === false) return true;
        if (to && to !== reg && RK.includes(to)) { list.splice(+v, 1); (w.regions[to] = w.regions[to] || []).push(t); K.toast(t.name + ' moved to ' + REGIONS[to] + '.'); } else K.toast(t.name + ' saved.');
        K.closeModal(); done(); return true;
      }
      case 'wd-tdel': { const t = w.regions[reg][+v]; K.confirm('Delete ' + t.name + '?', 'The team and its players are removed from this world.', 'Delete', () => { w.regions[reg].splice(+v, 1); K.closeModal(); done(); }); return true; }
      case 'wd-career': if (!ready(w)) { K.toast('Every region needs at least ' + MIN + ' teams.'); return true; } K.startCareer(w.id); return true;
      case 'wd-delete': K.confirm('Delete ' + w.name + '?', 'The world and all its teams are removed from this browser. Careers already started in it keep their own copy.', 'Delete', () => { D.list = D.list.filter((x) => x.id !== w.id); D.cur = D.list[0] ? D.list[0].id : null; persist(); K.closeModal(); K.render(); }); return true;
    }
    return false;
  }

  function attach(api) { K = api; D.list.forEach(registerLogos); }
  /** Every organisation the scene knows (current teams, former RLCS clubs, sports clubs), staffed with real players
      where there are any and generated ones after that; for the all-teams knockout in Quick play. */
  function allOrgTeams(o) {
    o = Object.assign({ cur: true, former: true, sport: true }, o || {});
    const w = { regions: {} };
    w.regions = pickOrgs(w, { cur: o.cur, former: o.former, sport: o.sport, size: 'all' });
    staffOrgs(w, true, 'keep');
    const out = [];
    RK.forEach((r) => (w.regions[r] || []).forEach((t) => out.push({ name: t.name, tag: t.tag, color: t.color, region: r, src: t.src, realLogo: t.realLogo, players: t.players.slice(0, 4).map((p) => ({ name: p.name, country: p.country || '', rating: p.rating })) })));
    return out;
  }
  const isReal = (id) => { const w = get(id); return !!(w && w.real); };
  const rules = (id) => { const w = get(id); if (!w) return null; const r = rulesOf(w); return Object.assign(r, { slotsM: slotsFor(w).major, slotsW: slotsFor(w).worlds, sched: isDefaultSeason(r) ? null : buildSeason(r) }); };
  /** the season presets for careers with the real rosters (no custom world): their list, and one preset's built season */
  const presets = () => presetList().map((p) => ({ k: p.k, n: p.n, d: p.d, leagues: p.leagues, opens: p.opens, majors: p.majors, steps: p.steps, free: !!p.patch.order, std: isDefaultSeason(Object.assign({}, RULE_DEF, p.patch)) }));
  function presetSeason(k) {
    const p = presetList().find((x) => x.k === k); if (!p) return null;
    const r = Object.assign({}, RULE_DEF, p.patch); if (r.order) r.order = cleanOrder(r.order);
    return { k: p.k, n: p.n, std: isDefaultSeason(r), lpTeams: r.lpTeams, lpLegs: r.lpLegs, lpPlayoffs: r.lpPlayoffs, sched: buildSeason(r) };
  }
  global.RLWorld = { attach, allOrgTeams, render, onAction, library, get, ready, isReal, rules, buildSeason, isDefaultSeason, presets, presetSeason, RULE_DEF, REGIONS, MIN, get list() { return D.list.map((w) => ({ id: w.id, name: w.name })); } };
})(window);
