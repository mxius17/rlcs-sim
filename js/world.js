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
  function genPlayer(region, rating, avoid) {
    const country = pick(countriesFor(region)), age = ri(17, 27);
    const name = global.RLGen ? global.RLGen.name(country, region, avoid) : 'Player' + ri(100, 999);
    avoid.add(name.toLowerCase());
    return { name, country, rating: clamp(Math.round(rating), 40, 99), age, pot: clamp(Math.round(rating + Math.max(0, 23 - age) * rnd(0.6, 1.8) + rnd(0, 3)), Math.round(rating), 99) };
  }
  function genTeam(w, region, level) {
    const { n, p } = allNames(w), lib = K ? new Set(K.libraryNames()) : new Set();
    let name = '', tag = '';
    if (global.RLClubName) { const taken = new Set([...n, ...lib]), cores = new Set([...n].map(global.RLClubName.core)); ({ name, tag } = global.RLClubName.unique(region, taken, cores)); }
    else { for (let k = 0; k < 80 && (!name || n.has(name.toLowerCase()) || lib.has(name.toLowerCase())); k++) name = pick(ADJ) + ' ' + pick(NOUN) + pick(SUFFIX); tag = name.split(' ').map((x) => x[0]).join('').toUpperCase().slice(0, 4); }
    const t = { id: Math.random().toString(36).slice(2, 9), name, tag, color: hsl(ri(0, 359), ri(60, 85), ri(40, 56)), seed: ri(1, 9999), players: [] };
    t.players = [0, 1, 2, 3].map((i) => genPlayer(region, level + rnd(-3, 3) - (i === 3 ? 4 : 0), p));
    return t;
  }
  /** a region's teams from its top level down to about 62 */
  function genRegion(w, region, n, top) {
    w.regions[region] = [];
    for (let i = 0; i < n; i++) w.regions[region].push(genTeam(w, region, top - ((top - 62) * i) / Math.max(1, n - 1) + rnd(-1.5, 1.5)));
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
  function newWorld(real) {
    const w = { id: 'w' + Date.now().toString(36), name: (real ? 'Real-player world ' : 'My world ') + (D.list.length + 1), regions: {}, top: {}, created: Date.now(), real: !!real };
    RK.forEach((r) => genRegion(w, r, real ? Math.max(MIN, Math.ceil(realPools().by[r].length / 3)) : DEF_N[r], DEF_TOP[r]));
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
      out.push({ id: tid(w, t), name: t.name, tag: t.tag, region: r, color: t.color, logoGen: true, logoSeed: t.seed, players, ovr, season: 'world' });
    }));
    return out;
  }
  function registerLogos(w) {
    const L = (global.RL_LOGOS = global.RL_LOGOS || {});
    if (!global.RLGen) return;
    RK.forEach((r) => (w.regions[r] || []).forEach((t) => { L['world:' + tid(w, t)] = L[t.name] = global.RLGen.logo(t.name, t.color, t.tag, t.seed); }));
  }
  const ready = (w) => RK.every((r) => (w.regions[r] || []).length >= MIN);
  const ovrOf = (t) => Math.round(t.players.slice(0, 3).reduce((s, p) => s + (+p.rating || 0), 0) / 3);

  /* ---------------- view ---------------- */
  function render(app) {
    const w = cur();
    const head = `<div class="page-head" data-crumb="Custom worlds"><button class="btn sm" data-action="nav" data-v="home">${ic('left')} Main menu</button><h1>Custom worlds</h1><div class="head-actions"><button class="btn sm primary" data-action="wd-newpick">${ic('edit')} New world</button></div></div>`;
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
        <div class="bt-acts"><button class="btn primary" data-action="wd-career" ${short.length ? 'disabled' : ''}>${ic('right')} Start a career in this world</button><button class="btn danger" data-action="wd-delete">Delete world</button></div>
        ${short.length ? `<p class="co-bad wd-warn">Every region needs at least ${MIN} teams for its Opens. Too few in: ${short.map((r) => `${r} (${(w.regions[r] || []).length})`).join(', ')}.</p>` : `<p class="help wd-warn">${RK.reduce((s, r) => s + (w.regions[r] || []).length, 0)} teams across 7 regions. Real organisations (former and current RLCS clubs, and orgs new to Rocket League) can still enter and return during the career.</p>`}</div>
      <div class="wd-mode"><span class="wd-mode-l">Players</span><div class="seg" role="group" aria-label="Players"><button class="${w.real ? '' : 'active'}" aria-pressed="${!w.real}" data-action="wd-real" data-v="0">Generated</button><button class="${w.real ? 'active' : ''}" aria-pressed="${!!w.real}" data-action="wd-real" data-v="1">Real players</button></div>
        ${w.real ? (() => { const all = RK.reduce((s, r) => s + realPool(r).length, 0), left = RK.reduce((s, r) => s + unusedReal(w, r).length, 0); return `<span class="help">${all - left} of ${all} real players are on teams${left ? ` · ${left} without a team (add teams to place them)` : ''}. Teams beyond them get generated players.</span><button class="btn sm" data-action="wd-redeal">${ic('replay')} Re-deal real players</button>`; })() : `<span class="help">Every player is generated. Switch to real players to deal the real RLCS players onto these teams.</span>`}</div>
      ${tabs}
      <section class="co-step wd-region"><h3>${esc(REGIONS[reg])} <span class="muted bt-opt">${teams.length} teams · click a team to edit it</span></h3>
        <div class="bt-acts"><button class="btn sm primary" data-action="wd-add">+ Add team</button><button class="btn sm" data-action="wd-add" data-v="5">+ Add 5</button>
          <label class="bt-inline">Best team rating<select class="select" id="wdTop">${(() => { const tv = w.top[reg] || DEF_TOP[reg]; return Array.from(new Set([70, 74, 78, 80, 82, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 98, tv])).sort((x, y) => x - y).map((n) => `<option value="${n}" ${n === tv ? 'selected' : ''}>${n}</option>`).join(''); })()}</select></label>
          <button class="btn sm" data-action="wd-regen">${ic('replay')} Regenerate ${esc(reg)}</button></div>
        <div class="bt-teams wd-teams">${sorted.map(({ t, i }, k) => `<button class="bt-team" data-action="wd-team" data-v="${i}" style="--tc:${t.color}"><span class="wd-rank">${k + 1}</span>${K.badge({ name: t.name, tag: t.tag, color: t.color, logoKey: 'world:' + tid(w, t) }, 'md')}<span><b>${esc(t.name)}</b><small>${esc(t.tag)} · OVR ${ovrOf(t)}</small><em>${t.players.slice(0, 3).map((p) => esc(p.name)).join(' · ')}</em>${w.real ? (() => { const n = t.players.filter((p) => p.real).length; return `<i class="wd-realn${n ? '' : ' gen'}">${n ? n + ' real' : 'generated'}</i>`; })() : ''}</span></button>`).join('')}</div>
      </section></div>`;
    const nm = app.querySelector('#wdName'); if (nm) nm.addEventListener('change', () => { w.name = nm.value.trim().slice(0, 40) || w.name; done(); });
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
        <div class="bt-thead"><span class="bt-tlogo">${K.badge({ name: t.name, tag: t.tag, color: t.color, logoKey: 'world:' + tid(w, t) }, 'lg')}</span><div class="bt-row3">
          <label>Team name<input class="input" name="name" maxlength="32" value="${esc(t.name)}" required /></label>
          <label>Tag<input class="input" name="tag" maxlength="4" value="${esc(t.tag)}" /></label>
          <label>Colour<input type="color" class="input" name="color" value="${t.color}" style="height:40px;padding:3px" /></label></div></div>
        <div class="bt-acts"><button type="button" class="btn sm" data-action="wd-tlogo" data-v="${i}">${ic('replay')} New logo</button><button type="button" class="btn sm" data-action="wd-tplayers" data-v="${i}">${ic('replay')} New players</button>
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
      case 'wd-newpick': K.openModal(`${K.modalHead('New world', 'Generated teams in every region, all of them editable. Who plays for them?')}<div class="modal-body wd-pick"><button class="bt-chip" data-action="wd-new" style="--a:#3b82f6;--b:#0b1226"><span class="wd-globe" aria-hidden="true">🎲</span><span><b>Generated players</b><small>Every player is made up: names, nations, ratings, ages.</small></span></button><button class="bt-chip" data-action="wd-new" data-v="real" style="--a:#f59e0b;--b:#2a1606"><span class="wd-globe" aria-hidden="true">⭐</span><span><b>Real players</b><small>Every real RLCS player is dealt onto the generated teams, the best to the strongest. More teams than they can fill get generated players.</small></span></button></div>`, { size: 'sm' }); return true;
      case 'wd-new': K.closeModal(); newWorld(v === 'real'); K.render(); window.scrollTo({ top: 0 }); return true;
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
        if (on) K.confirm('Use the real players?', 'Every real RLCS player is dealt onto this world’s teams, the best to the strongest teams. Regions with fewer teams than the real scene get new teams so every real player has one. Teams they can’t fill keep generated players. Existing team names, tags and logos stay as they are.', 'Deal real players', () => { w.real = true; const left = dealAll(w, true); K.closeModal(); done(); K.toast(left ? left + ' real players have no team yet: add teams to place them.' : 'Real players dealt onto the teams.'); });
        else K.confirm('Use generated players only?', 'Every real player is replaced by a generated player of about the same level.', 'Use generated players', () => { w.real = false; const { p } = allNames(w); RK.forEach((r) => (w.regions[r] || []).forEach((t) => { t.players = t.players.map((x, k) => x.real ? genPlayer(r, x.rating + rnd(-2, 2), p) : x); })); K.closeModal(); done(); });
        return true;
      }
      case 'wd-redeal': K.confirm('Re-deal the real players?', 'Every region’s real players are shuffled onto its teams again, the best to the strongest teams. Your edits to real players are reset; generated players on full teams may be replaced.', 'Re-deal', () => { const left = dealAll(w); K.closeModal(); done(); K.toast('Real players re-dealt' + (left ? ': ' + left + ' have no team.' : '.')); }); return true;
      case 'wd-team': openTeam(+v); return true;
      case 'wd-tlogo': { const t = w.regions[reg][+v]; if (readTeam(t) === false) return true; t.seed = ri(1, 9999); persist(); registerLogos(w); openTeam(+v); K.render(); return true; }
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
  const isReal = (id) => { const w = get(id); return !!(w && w.real); };
  global.RLWorld = { attach, render, onAction, library, get, ready, isReal, REGIONS, MIN, get list() { return D.list.map((w) => ({ id: w.id, name: w.name })); } };
})(window);
