/* RL Esports Simulator — UI */
(function () {
  'use strict';
  const E = window.RLEngine;
  const DATA = window.RL_DATA;
  const STORE_KEY = 'rlsim.v1';
  const $ = (sel, root) => (root || document).querySelector(sel);
  const app = $('#app');
  const modalRoot = $('#modalRoot');

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const REGIONS = DATA.regions;
  const QUICK_FILLS = {
    top: 'Top ranked', favs: 'Favourites first', random: 'Random teams', worlds: 'Worlds 2026 field', EU: 'European teams', NA: 'North American teams', SAM: 'South American teams',
    MENA: 'MENA teams', OCE: 'Oceanian teams', APAC: 'Asia-Pacific teams', SSA: 'Sub-Saharan African teams', underdogs: 'Underdogs',
  };
  const SPEEDS = [1, 2, 4, 8, 16, 32];

  /* ---------------- State ---------------- */
  const defaultSetup = () => ({
    format: 'major', size: 16, groupSize: 4, advance: 2, legs: 1, teams: [], managed: '', quickFill: 'top',
    simStyle: 'standard', goalLevel: 'normal', seriesBo: 'default', finalBo: 'default', matchType: 'full', thirdPlace: false, overrides: {},
  });
  let state = {
    view: 'setup', setup: defaultSetup(), customTeams: [], teamEdits: {}, T: null,
    settings: { theme: 'system', speed: 1, mode: 'extended', view: '3d', cam: 'auto', replays: true, speedV2: true },
    ui: { stageTab: null, filter: '', hideGroups: false, drawTab: 'groups', swapSel: null, browseRegion: 'all', browseQuery: '' },
  };
  let live = null; // live playback state (not persisted)
  let themeTouched = false;

  let saveWarned = false;
  /** Saving failed (storage full or blocked): say so once, so progress isn't lost silently. */
  function saveFailed() {
    if (saveWarned) return; saveWarned = true;
    setTimeout(() => toast('Could not save in this browser (storage full or blocked). Back up your data from Settings.', { label: 'Settings', fn: () => openSettings() }), 0);
  }
  /** Display preferences: reduced motion and text size. */
  function applyDisplay() {
    const st = state.settings, root = document.documentElement;
    const sysRM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.classList.toggle('rm', st.motion === 'reduced' || ((st.motion || 'system') === 'system' && sysRM));
    root.dataset.text = st.textSize || 'normal';
    const ac = accentHex(st);
    ['--vermilion', '--orange', '--mn-hl', '--orange-soft', '--hl', '--hl-2'].forEach((k) => root.style.removeProperty(k));
    if (ac.toLowerCase() !== ACCENTS.vermilion.c) { ['--vermilion', '--orange', '--mn-hl', '--hl'].forEach((k) => root.style.setProperty(k, ac)); root.style.setProperty('--hl-2', 'color-mix(in srgb, ' + ac + ' 72%, #fff)'); root.style.setProperty('--orange-soft', ac + '29'); }
    root.dataset.accent = ACCENTS[st.accent] ? st.accent : 'custom';
    if (window.RLPalette) window.RLPalette.apply(okColor(st.bg) ? st.bg : null);
  }
  const okColor = (h) => /^#[0-9a-f]{6}$/i.test(h || '');
  /** The accent in use: a preset, or any colour picked freely. */
  const accentHex = (st) => (st.accent === 'custom' && okColor(st.accentHex) ? st.accentHex : (ACCENTS[st.accent] || ACCENTS.vermilion).c);
  const BG_PRESETS = { navy: ['Navy', '#070d1f'], midnight: ['Midnight', '#06070b'], purple: ['Purple night', '#140a2a'], forest: ['Forest', '#06180f'], crimson: ['Crimson', '#1e070b'], ocean: ['Ocean', '#041a22'], slate: ['Slate', '#151a22'], coffee: ['Coffee', '#1a1209'] };
  /** Settings: live colour pickers for the accent and the background (bound each time the settings open). */
  function bindColourSync() {
    const st = state.settings, ac = $('#setAccentC'), bg = $('#setBgC');
    document.querySelectorAll('#modalRoot .acc-sw[data-action="set-accent"]').forEach((b) => { const on = st.accent === b.dataset.v || (!st.accent && b.dataset.v === 'vermilion'); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    document.querySelectorAll('#modalRoot .acc-sw[data-action="set-bg"]').forEach((b) => { const on = (st.bg || BG_PRESETS.navy[1]).toLowerCase() === b.dataset.c.toLowerCase(); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    const n = $('#bgNote'); if (n) { const p = window.RLPalette && okColor(st.bg) ? window.RLPalette.palette(st.bg) : null; n.textContent = p && p.toned ? 'Very light colours are toned down so white text stays readable.' : ''; }
    if (ac) ac.value = accentHex(st); if (bg) bg.value = okColor(st.bg) ? st.bg : BG_PRESETS.navy[1];
  }
  function bindColourPickers() {
    const st = state.settings, ac = $('#setAccentC'), bg = $('#setBgC');
    const sync = () => {
      document.querySelectorAll('#modalRoot .acc-sw[data-action="set-accent"]').forEach((b) => { const on = st.accent === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      document.querySelectorAll('#modalRoot .acc-sw[data-action="set-bg"]').forEach((b) => { const on = (st.bg || BG_PRESETS.navy[1]).toLowerCase() === b.dataset.c; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      const n = $('#bgNote'); if (n) { const p = window.RLPalette && okColor(st.bg) ? window.RLPalette.palette(st.bg) : null; n.textContent = p && p.toned ? 'Very light colours are toned down so white text stays readable.' : ''; }
      if (ac) ac.value = accentHex(st); if (bg) bg.value = okColor(st.bg) ? st.bg : BG_PRESETS.navy[1];
    };
    if (ac) { ac.addEventListener('input', () => { st.accent = 'custom'; st.accentHex = ac.value; applyDisplay(); sync(); }); ac.addEventListener('change', () => { save(); achUnlock('accent'); }); }
    if (bg) { bg.addEventListener('input', () => { st.bg = bg.value; applyDisplay(); sync(); }); bg.addEventListener('change', () => save()); }
    sync();
  }
  /** Accent colours for the whole site (Settings → Accent colour). */
  const ACCENTS = { vermilion: { n: 'Vermilion', c: '#f2542d' }, azure: { n: 'Azure', c: '#1f8bff' }, lime: { n: 'Lime', c: '#7cc61a' }, teal: { n: 'Teal', c: '#14b8a6' }, violet: { n: 'Violet', c: '#8b5cf6' }, pink: { n: 'Pink', c: '#ec4899' }, gold: { n: 'Gold', c: '#e0a100' } };
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      state.setup = Object.assign(defaultSetup(), s.setup || {});
      state.customTeams = s.customTeams || [];
      state.teamEdits = s.teamEdits || {};
      state.T = s.T || null; if (state.T && !state.T.uid) state.T.uid = Date.now().toString(36) + 'r'; // (its recordings go by this)
      state.settings = Object.assign(state.settings, s.settings || {});
      if (!state.settings.speedV2) { state.settings.speedV2 = true; if (state.settings.speed === 2) state.settings.speed = 1; } // live matches now play at real speed by default, like a broadcast
      if (s.view === 'tournament' && state.T) state.view = 'tournament';
    } catch (e) { /* ignore corrupt storage */ }
  }
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ setup: state.setup, customTeams: state.customTeams, teamEdits: state.teamEdits, T: state.arch ? state.arch.T : state.T, settings: state.settings, view: state.arch ? 'career' : state.view }));
    } catch (e) { saveFailed(); }
  }

  /* ---------------- Teams ---------------- */
  let teamCache = null;
  function allTeams() {
    if (teamCache) return teamCache;
    const d27 = (window.RL_DATA27 && window.RL_DATA27.teams) || [];
    const hist = ((window.RL_HIST && window.RL_HIST.seasons) || []).flatMap((se) => se.teams.map((t) => Object.assign({ season: se.key }, t)));
    const list = DATA.teams.map((t) => Object.assign({ season: '2026' }, t)).concat(d27.map((t) => Object.assign({ season: '2027' }, t)), hist, state.customTeams.map((t) => Object.assign({ custom: true, season: 'custom' }, t)));
    teamCache = list.map((t) => {
      const ed = state.teamEdits[t.id];
      const merged = Object.assign({}, t, ed ? { players: ed.players || t.players, name: ed.name || t.name, tag: ed.tag || t.tag, color: ed.color || t.color } : {});
      merged.players = merged.players.map((p) => Object.assign({}, p));
      merged.ovr = Math.round(E.teamStrength(merged));
      return merged;
    });
    return teamCache;
  }
  const teamMap = () => { const m = {}; allTeams().forEach((t) => (m[t.id] = t)); return m; };
  let tmap = null;
  /* ---------------- all-teams knockout: every current team, former club and sports club (js/world.js), kept so a bracket survives a reload ---------------- */
  const KO_KEY = 'rlsim.koPool';
  let koList = null, koCache = {};
  function koPool(rebuild) {
    if (koList && !rebuild) return koList;
    if (!rebuild) try { const raw = JSON.parse(localStorage.getItem(KO_KEY) || 'null'); if (raw && raw.v === 1 && Array.isArray(raw.teams) && raw.teams.length) koList = raw.teams; } catch (e) { /* rebuild */ }
    if ((!koList || rebuild) && window.RLWorld && window.RLWorld.allOrgTeams) {
      koList = window.RLWorld.allOrgTeams().map((t, i) => Object.assign({ id: 'ko:' + i }, t));
      try { localStorage.setItem(KO_KEY, JSON.stringify({ v: 1, teams: koList })); } catch (e) { /* storage full: it lives for this visit */ }
    }
    koCache = {};
    return koList || [];
  }
  function koTeam(id) {
    if (koCache[id]) return koCache[id];
    const t = koPool().find((x) => x.id === id); if (!t) return null;
    const o = Object.assign({ season: 'all', ko: true }, t, { players: t.players.map((p) => Object.assign({}, p)) });
    o.ovr = Math.round(E.teamStrength(o));
    return (koCache[id] = o);
  }
  const KO_SRC = { cur: 'current teams', former: 'former clubs', sport: 'sports clubs' };
  function koSummary() { const by = {}; koPool().forEach((t) => (by[t.src] = (by[t.src] || 0) + 1)); return Object.keys(KO_SRC).filter((k) => by[k]).map((k) => by[k] + ' ' + KO_SRC[k]).join(' · '); }
  function getTeam(id) { if (state.T && state.T.archived && state.T.snap[id]) return state.T.snap[id]; /* a past event: the teams as they were */ if (typeof id === 'string' && id.startsWith('ko:')) { const kt = koTeam(id); if (kt) return kt; } if (typeof id === 'string' && id.startsWith('dr:')) { const dt = draftTeam(id); if (dt) return dt; } if (typeof id === 'string' && /^xn:/.test(id)) { const nt = nationTeam(id); if (nt) return nt; } if (typeof id === 'string' && /^x[12]:/.test(id)) { const st = sideTeam(id); if (st) return st; } if (typeof id === 'string' && id.startsWith('c:') && window.RLCareer) { const ct = window.RLCareer.teamObj(id); if (ct) return ct; } if (!tmap) tmap = teamMap(); return tmap[id] || { id, name: 'Unknown', tag: '??', color: '#555', players: [{ name: 'P1', rating: 60 }, { name: 'P2', rating: 60 }, { name: 'P3', rating: 60 }], region: 'EU' }; }
  function invalidateTeams() { teamCache = null; tmap = null; sideCache = {}; natCache = {}; natPool = {}; }

  /* ---------------- national teams (Esports Nations Cup, FIFAe World Cup) ----------------
     "xn:<season>|<country>": the country's three best players across that season's rosters. */
  let natCache = {}, natPool = {};
  function nationPool(se) {
    if (natPool[se]) return natPool[se];
    const by = {}, seen = new Set();
    rankedTeams(se).filter((t) => !t.custom).forEach((t) => t.players.forEach((p) => {
      if (!p || !p.country || !p.name || seen.has(p.name) || !(window.RLFlags && window.RLFlags.url(p.flag))) return;
      seen.add(p.name); (by[p.country] = by[p.country] || []).push(Object.assign({ club: t.name }, p));
    }));
    Object.values(by).forEach((l) => l.sort((a, b) => b.rating - a.rating));
    return (natPool[se] = by);
  }
  function nationTeam(id) {
    if (natCache[id]) return natCache[id];
    const [se, country] = id.slice(3).split('|');
    const ps = (nationPool(se)[country] || []).slice(0, 3);
    if (ps.length < 3) return null;
    const h = Array.from(country).reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7);
    const o = { id, nation: true, name: country, tag: ps[0].flag, season: se, region: '', club: ps.map((p) => p.name).join(' · '), color: `hsl(${h % 360} 65% 45%)`,
      players: ps.map((p) => ({ name: p.name, country: p.country, flag: p.flag, rating: p.rating })) };
    o.ovr = Math.round(E.teamStrength(o));
    return (natCache[id] = o);
  }
  /** The host of a national-team event that season (rotating yearly, js/career.js). */
  const nationHostOf = (key, se) => (window.RLNationHost ? window.RLNationHost(key, parseInt(se, 10)) : { city: 'Riyadh', country: 'Saudi Arabia', nation: 'Saudi Arabia' });
  /** The strongest nations of a season (three players each), the host nation always in; sized to fit the groups. */
  function nationField(size, groupSize, se, hostNation) {
    const all = Object.keys(nationPool(se)).map((c) => 'xn:' + se + '|' + c).filter((id) => nationTeam(id)).sort((a, b) => nationTeam(b).ovr - nationTeam(a).ovr);
    let ids = all.slice(0, size);
    const host = 'xn:' + se + '|' + (hostNation || 'Saudi Arabia');
    if (all.includes(host) && !ids.includes(host)) ids = ids.slice(0, size - 1).concat(host);
    const n = [size, 32, 24, 16, 12, 8].find((x) => x <= ids.length && x % groupSize === 0) || 0;
    return ids.slice(0, n).sort((a, b) => nationTeam(b).ovr - nationTeam(a).ovr);
  }

  /* ---------------- 1v1 & 2v2 Championships ----------------
     RLCS format: online 1v1 and 2v2 Opens in North America, Europe, South America and MENA after the second Major;
     each regional winner qualifies for a four-entrant single-elimination World Championship at Worlds.
     Entrants are built from real rosters: "x1:<teamId>|<player>" is one player, "x2:<teamId>|<i>|<j>" a club duo and
     "x2:<teamA>|<i>+<teamB>|<j>" a duo of players from two clubs. */
  const SIDE_REGIONS = ['NA', 'EU', 'SAM', 'MENA'];
  const SIDE = { 1: { name: '1v1', full: '1v1 Championship', prize: '$85,000', unit: 'players' }, 2: { name: '2v2', full: '2v2 Championship', prize: '$170,000', unit: 'duos' } };
  let sideCache = {};
  function sideTeam(id) {
    if (sideCache[id]) return sideCache[id];
    const n = +id[1];
    if (!tmap) tmap = teamMap();
    if (id.includes('+')) { // a duo from two clubs
      const sides = id.slice(3).split('+').map((x) => x.split('|')), bs = sides.map(([tid]) => tmap[tid]);
      if (bs.some((x) => !x)) return null;
      const ps = sides.map(([, i], k) => bs[k].players[+i]).filter(Boolean);
      if (ps.length < 2) return null;
      const o = { id, side: n, mixed: true, club: bs.map((b) => b.tag || b.name).join(' / '), region: bs[0].region, season: bs[0].season, color: bs[0].color,
        name: ps.map((p) => p.name).join(' & '), tag: ps.map((p) => p.name[0]).join('').toUpperCase(),
        players: ps.map((p) => Object.assign({}, p, { rating: E.modeRating(p, n), r3: p.rating })) };
      o.ovr = Math.round(E.teamStrength(o));
      return (sideCache[id] = o);
    }
    const parts = id.slice(3).split('|');
    const base = tmap[parts[0]];
    if (!base) return null;
    const ps = parts.slice(1).map((i) => base.players[+i]).filter(Boolean);
    if (!ps.length) return null;
    const o = { id, side: n, club: base.name, region: base.region, season: base.season, color: base.color, logoKey: base.logoKey || base.name,
      name: ps.map((p) => p.name).join(' & '), tag: n === 1 ? (ps[0].name.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || base.tag) : base.tag,
      players: ps.map((p) => Object.assign({}, p, { rating: E.modeRating(p, n), r3: p.rating })) };
    o.ovr = Math.round(E.teamStrength(o));
    sideCache[id] = o;
    return o;
  }
  /** A region's 16 best players (1v1) or 16 best duos (the top two starters of each club, 2v2). */
  function sideField(n, reg, se) {
    const teams = rankedTeams(se).filter((t) => t.region === reg && !t.custom);
    const out = [], seen = new Set(), pool = [];
    teams.forEach((t) => {
      const st = t.players.slice(0, 3).map((p, i) => ({ p, i })).filter((x) => x.p && x.p.name && !/^stand-in/i.test(x.p.name));
      if (n === 1) st.forEach(({ p, i }) => { if (!seen.has(p.name)) { seen.add(p.name); out.push({ id: 'x1:' + t.id + '|' + i, r: E.modeRating(p, 1) }); } });
      else st.forEach(({ p, i }) => { if (!seen.has(p.name)) { seen.add(p.name); pool.push({ p, i, t }); } });
    });
    if (n === 2) {
      // duos: every starter teams up with the best free partner in the region; club-mates get a chemistry bonus and each
      // pairing a small per-season affinity, so most duos are club-mates but players from different clubs pair up too
      const h = (str) => { let x = 2166136261; for (let k = 0; k < str.length; k++) { x ^= str.charCodeAt(k); x = Math.imul(x, 16777619); } return (x >>> 0) / 4294967295; };
      const r2 = (x) => E.modeRating(x.p, 2), fit = (a, b) => r2(b) + (a.t === b.t ? 6 : 0) + h(se + [a.p.name, b.p.name].sort().join('.')) * 3;
      pool.sort((a, b) => r2(b) - r2(a));
      const used = new Set();
      pool.forEach((a) => {
        if (used.has(a)) return;
        const c = pool.filter((b) => b !== a && !used.has(b)); if (!c.length) return;
        const b = c.reduce((best, x) => (fit(a, x) > fit(a, best) ? x : best), c[0]);
        used.add(a); used.add(b);
        const id = a.t === b.t ? 'x2:' + a.t.id + '|' + [a.i, b.i].sort().join('|') : 'x2:' + a.t.id + '|' + a.i + '+' + b.t.id + '|' + b.i;
        out.push({ id, r: (r2(a) + r2(b)) / 2 });
      });
    }
    return out.sort((a, b) => b.r - a.r).slice(0, 16).map((x) => x.id);
  }
  const sideStore = (se, n) => { const S = (state.settings.side = state.settings.side || {}); S[se] = S[se] || {}; S[se][n] = S[se][n] || {}; return S[se][n]; };
  /** The four Worlds entrants: each region's Open winner, or the region's top seed (projected) if that Open is unplayed. */
  function sideWorlds(n, se) {
    const res = sideStore(se, n);
    return SIDE_REGIONS.map((r) => { const won = res[r] && getTeam(res[r]).name !== 'Unknown' ? res[r] : null; return { reg: r, id: won || sideField(n, r, se)[0], projected: !won }; }).filter((x) => x.id);
  }
  function openSide(n) {
    const M = SIDE[n], se = curSeason(), res = sideStore(se, n);
    const wf = sideWorlds(n, se);
    const th = themeOf('worlds-2026') || themeOf('career-worlds'), brand = themeOf('side-' + n + 'v' + n);
    const champ = res.W && getTeam(res.W);
    const row = (r) => {
      const ids = sideField(n, r, se), w = res[r] && getTeam(res[r]);
      return `<div class="side-row" style="${themeVars(themeOf('region-' + r.toLowerCase()))}"><span class="side-reg">${esc(r)}</span><div class="side-mid"><b>${esc(REGIONS[r])} ${M.name} Open</b><small>${w && w.name !== 'Unknown' ? '🏆 Won by <b>' + esc(w.name) + '</b>' : 'Top seeds: ' + ids.slice(0, 3).map((id) => esc(getTeam(id).name)).join(', ')}</small></div><button class="btn sm${w ? '' : ' primary'}" data-action="side-start" data-v="${n}|${r}" ${ids.length < 4 ? 'disabled' : ''}>${w ? 'Replay' : 'Play'} <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div>`;
    };
    openModal(`${brand ? `<div class="event-banner has-art" style="${themeVars(brand)};background-image:linear-gradient(180deg, rgba(11,18,38,0.05), rgba(11,18,38,0.45)),url(${brand.art});background-position:center" role="img" aria-label="${esc(brand.name)} key art"><span class="event-swatches"><i style="background:${brand.a}"></i><i style="background:${brand.b}"></i><i style="background:${brand.c}"></i></span></div>` : ''}${modalHead(M.full, 'RLCS format: regional Opens after Major 2. The four winners meet at Worlds.')}
      <div class="modal-body">
        <p class="help" style="margin-top:0">${seasonLabel(se)} rosters. Each Open is a 16-${n === 1 ? 'player' : 'duo'} single-elimination bracket (Bo5, Bo7 from the quarter-finals). ${n === 2 ? 'Every starter teams up with the best partner in the region: usually a club-mate, sometimes a player from another club. ' : ''}The winners of North America, Europe, South America and MENA qualify for the ${M.full.replace('Championship', 'World Championship')} (${M.prize}).</p>
        <div class="field-label" style="margin:12px 0 8px">Regional Opens</div>
        <div class="side-rows">${SIDE_REGIONS.map(row).join('')}</div>
        <div class="field-label" style="margin:16px 0 8px">World Championship · semi-finals and final (Bo7)</div>
        <div class="side-worlds" style="${themeVars(th)}">
          <div class="side-wf">${wf.map((x) => { const t = getTeam(x.id); return `<div class="team-chip">${badge(t)}<div class="meta"><div class="name">${esc(t.name)}</div><div class="sub">${esc(x.reg)} · ${x.projected ? 'projected' : 'qualified'} · OVR ${t.ovr} ${flagsOf(t)}</div></div></div>`; }).join('')}</div>
          ${champ && champ.name !== 'Unknown' ? `<p class="side-champ">🏆 ${esc(seasonLabel(se))} ${M.name} world champion${n === 2 ? 's' : ''}: <b>${esc(champ.name)}</b></p>` : ''}
          <button class="btn primary" data-action="side-start" data-v="${n}|W" ${wf.length < 4 ? 'disabled' : ''}>Play the World Championship <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button>
        </div>
      </div>
      <div class="modal-foot"><button class="btn" data-action="side-reset" data-v="${n}">Clear results</button><button class="btn" data-action="side-mode" data-v="${n === 1 ? 2 : 1}">${SIDE[n === 1 ? 2 : 1].full} <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div>`, { size: 'md', cls: brand ? 'event-themed' : '', style: themeVars(brand) });
  }
  function startSide(v) {
    const [nS, reg] = v.split('|'), n = +nS, se = curSeason(), M = SIDE[n];
    const W = reg === 'W';
    const teams = W ? sideWorlds(n, se).map((x) => x.id).sort((a, b) => getTeam(b).ovr - getTeam(a).ovr) : sideField(n, reg, se);
    const cfg = Object.assign(defaultSetup(), { format: 'knockout', size: W ? 4 : 16, teams, simStyle: state.setup.simStyle, goalLevel: state.setup.goalLevel });
    const title = W ? seasonLabel(se) + ' ' + M.name + ' World Championship' : seasonLabel(se) + ' · ' + REGIONS[reg] + ' ' + M.name + ' Open';
    // the Opens wear their mode's brand (no intro); the World Championships are part of Worlds Week
    const theme = W ? (themeOf('worlds-2026') ? 'worlds-2026' : 'career-worlds') : 'side-' + n + 'v' + n;
    closeModal();
    launch(cfg, title, { theme, side: { n, reg, season: se } });
  }
  function recordSide(T) {
    if (!T.side || T.side.builder || T.side.recorded || !T.finished || !T.champion) return;
    T.side.recorded = true;
    sideStore(T.side.season, T.side.n)[T.side.reg] = T.champion;
    save();
  }
  function sideHome() {
    const se = curSeason();
    return `<div class="side-grid">${[1, 2].map((n) => {
      const M = SIDE[n], res = sideStore(se, n), done = SIDE_REGIONS.filter((r) => res[r]).length;
      const champ = res.W && getTeam(res.W);
      const br = themeOf('side-' + n + 'v' + n);
      return `<button class="side-card" data-action="side-mode" data-v="${n}" style="${themeVars(br)}${br ? `;--art:url(${br.art})` : ''}"><span class="side-mono">${M.name}</span><span class="side-txt"><b>${M.full}</b><small>4 regional Opens <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg> World Championship · ${M.prize}</small>
        <span class="side-prog">${SIDE_REGIONS.map((r) => `<i class="${res[r] ? 'on' : ''}" title="${esc(REGIONS[r])}">${r}</i>`).join('')}<i class="w ${champ ? 'on' : ''}" title="World Championship">WC</i></span>
        <small>${champ && champ.name !== 'Unknown' ? '<svg class="ic ic-trophy" aria-hidden="true"><use href="#i-trophy"></use></svg> World champion' + (n === 2 ? 's' : '') + ': ' + esc(champ.name) : done + ' of 4 Opens played'}</small></span></button>`;
    }).join('')}</div>`;
  }
  const HAS27 = !!(window.RL_DATA27 && window.RL_DATA27.teams && window.RL_DATA27.teams.length);
  const HIST = (window.RL_HIST && window.RL_HIST.seasons) || [];
  /** Every roster season the app knows, newest first: 2027 (current), 2026, then the archive (2025 … 2021-22). */
  const SEASON_KEYS = (HAS27 ? ['2027'] : []).concat(['2026'], HIST.map((x) => x.key));
  const curSeason = () => { const v = state.settings.season; return SEASON_KEYS.includes(v) ? v : SEASON_KEYS[0]; };
  const seasonLabel = (s) => { const h = HIST.find((x) => x.key === s); return h ? h.label : 'RLCS ' + s; };
  function rankedTeams(season) { const se = season || curSeason(); return allTeams().filter((t) => t.season === se || t.custom).sort((a, b) => b.ovr - a.ovr || a.name.localeCompare(b.name)); }
  const seasonSeg = (action) => SEASON_KEYS.length > 1 ? `<label class="season-pick"><span>Season</span><select class="select" data-season-select="${action || 'set-season'}" aria-label="Roster season">${SEASON_KEYS.map((k) => `<option value="${k}" ${curSeason() === k ? 'selected' : ''}>${seasonLabel(k)}${k === '2027' ? ' · current' : ''}</option>`).join('')}</select></label>` : '';

  const LOGOS = window.RL_LOGOS || {};
  const badge = (t, cls) => {
    // national teams: the country's flag is the logo
    const flag = t && t.nation && window.RLFlags && window.RLFlags.url(t.tag);
    if (flag) return `<span class="badge logo nat ${cls || ''}" style="--c:${esc(t.color || '#2f8cff')}" title="${esc(t.name)}" aria-hidden="true"><img src="${flag}" alt="" decoding="async" /></span>`;
    const logo = t && (LOGOS[t.logoKey] || LOGOS[t.name]);
    if (logo) return `<span class="badge logo ${cls || ''}" style="--c:${esc(t.color || '#2f8cff')}" title="${esc(t.name)}" aria-hidden="true"><img src="${logo}" alt="" decoding="async" /></span>`;
    return `<span class="badge ${cls || ''}" style="--c:${esc(t.color || '#2f8cff')}" aria-hidden="true">${esc((t.tag || t.name || '?').slice(0, 4))}</span>`;
  };
  /** The three mode ratings of a player: 3v3 (main), 2v2 and 1v1. */
  const modeChips = (p) => { const r = [[3, p.rating], [2, E.modeRating(p, 2)], [1, E.modeRating(p, 1)]]; return `<span class="mode-chips">${r.map(([n, v]) => `<span class="mode-chip m${n} ${n !== 3 && v >= p.rating + 3 ? 'up' : n !== 3 && v <= p.rating - 4 ? 'down' : ''}" title="${n}v${n} rating"><i>${n}v${n}</i>${v}</span>`).join('')}</span>`; };
  window.RLModeChips = modeChips;
  const flagsOf = (t) => t.players.slice(0, 3).map((p) => p.flag || '').join('');
  /** "16 teams", or "16 players" / "4 duos" in the 1v1 and 2v2 Championships. */
  const entrants = (T) => { const ids = T.teams || [], nk = { s: ' players', d: ' duos', n: ' nations' }[(/^c:nl:([sdn]):/.exec(ids[0] || '') || [])[1]]; if (nk) return ids.length + nk; const side = T.side ? T.side.n : (/^(x1:|c:~1:)/.test(ids[0] || '') ? 1 : /^(x2:|c:~2:)/.test(ids[0] || '') ? 2 : 0); return ids.length + (side === 1 ? ' players' : side === 2 ? ' duos' : /^(c:~n:|xn:)/.test(ids[0] || '') ? ' nations' : ' teams'); };
  const teamName = (id) => (id === 'BYE' ? 'BYE' : getTeam(id).name);

  /* ---------------- Toast & Modal ---------------- */
  function toast(msg, action) {
    const root = $('#toastRoot');
    [...root.children].forEach((x) => { if (x.dataset.msg === msg) x.remove(); }); // the same message twice just restarts it
    while (root.children.length >= 3) root.firstChild.remove();
    const el = document.createElement('div');
    el.className = 'toast'; el.dataset.msg = msg; el.title = 'Click to dismiss';
    el.addEventListener('click', (e) => { if (!e.target.closest('button')) el.remove(); });
    el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}<i class="toast-t" aria-hidden="true" style="--t:${action ? 6 : 2.8}s"></i>`;
    if (action) el.querySelector('button').onclick = () => { action.fn(); el.remove(); };
    root.appendChild(el);
    setTimeout(() => el.remove(), action ? 6000 : 2800);
  }
  let modalOnClose = null;
  function openModal(html, opts) {
    opts = opts || {};
    const fresh = !modalRoot.querySelector('.modal'); // pop in only when a modal opens, not when it re-renders
    modalRoot.innerHTML = `<div class="modal-backdrop${fresh ? ' m-enter' : ''}" data-backdrop><div class="modal ${opts.size || ''} ${opts.cls || ''}" role="dialog" aria-modal="true" style="${opts.style || ''}">${html}</div></div>`;
    modalOnClose = opts.onClose || null;
    const first = modalRoot.querySelector('input, select, button:not(.close-x)');
    if (first && opts.focus !== false) first.focus({ preventScroll: true });
  }
  function closeModal() { oddsJob++; modalRoot.innerHTML = ''; const f = modalOnClose; modalOnClose = null; if (f) f(); }
  const modalHead = (title, sub) => `<div class="modal-head"><div><h2>${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="close-x" data-action="close-modal" aria-label="Close">×</button></div>`;

  /* ---------------- Setup helpers ---------------- */
  function setupValidSizes() {
    const v = E.validSizes(state.setup.format, state.setup);
    if (state.setup.preset !== 'mega' || state.setup.format !== 'knockout') return v;
    const n = koPool().length;
    return Array.from(new Set(v.concat([160, 192, 256, 320, 384, 512].filter((x) => x < n), n ? [n] : []))).sort((a, b) => a - b);
  }
  function snapSize() {
    const sizes = setupValidSizes();
    if (!sizes.includes(state.setup.size)) {
      const n = state.setup.size;
      state.setup.size = sizes.reduce((best, s) => (Math.abs(s - n) < Math.abs(best - n) ? s : best), sizes[0]);
    }
    if (state.setup.teams.length > state.setup.size) state.setup.teams = state.setup.teams.slice(0, state.setup.size);
    if (state.setup.managed && !state.setup.teams.includes(state.setup.managed)) state.setup.managed = '';
  }
  const usesGroups = () => ['groups', 'major'].includes(state.setup.format);
  function arrangeForFormat(ids) {
    const sorted = ids.slice().sort((a, b) => getTeam(b).ovr - getTeam(a).ovr);
    if (!usesGroups()) return sorted;
    const gs = state.setup.format === 'major' ? 4 : state.setup.groupSize;
    const G = Math.ceil(sorted.length / gs);
    const groups = Array.from({ length: G }, () => []);
    sorted.forEach((id, k) => { const row = Math.floor(k / G); const col = row % 2 === 0 ? k % G : G - 1 - (k % G); groups[col].push(id); });
    return groups.flat();
  }
  function autoFill(replace) {
    const s = state.setup;
    const kind = s.quickFill;
    let base = replace ? [] : s.teams.slice();
    const taken = new Set(base);
    let pool = (s.preset === 'mega' ? koPool().map((t) => koTeam(t.id)).filter(Boolean).sort((a, b) => b.ovr - a.ovr) : rankedTeams()).filter((t) => !taken.has(t.id));
    let order;
    if (kind === 'random') order = E.shuffle(pool);
    else if (kind === 'underdogs') order = pool.slice().reverse();
    else if (kind === 'worlds') order = pool.filter((t) => t.worlds).concat(pool.filter((t) => !t.worlds));
    else if (kind === 'favs') { const fs = new Set(favs().map((n) => String(n).toLowerCase())); order = pool.filter((t) => fs.has(String(t.name).toLowerCase())).concat(pool.filter((t) => !fs.has(String(t.name).toLowerCase()))); if (!fs.size) toast('No favourites yet: star teams on their page. Filled with the top ranked.'); }
    else if (REGIONS[kind]) order = pool.filter((t) => t.region === kind).concat(pool.filter((t) => t.region !== kind));
    else order = pool;
    const need = s.size - base.length;
    base = base.concat(order.slice(0, need).map((t) => t.id));
    s.teams = kind === 'random' ? base : arrangeForFormat(base);
    s.overrides = {};
    if (s.teams.length < s.size) toast('Not enough teams in the library — create a team to fill the rest.');
    persistRender();
  }

  /* ---------------- Render: Setup ---------------- */
  function previewTournament() {
    const s = state.setup;
    if (s.teams.length !== s.size) return null;
    try { const T = E.buildTournament(s, getTeam); E.refresh(T); return T; } catch (e) { console.error(e); return null; }
  }

  function renderSetup() {
    const s = state.setup;
    const F = E.FORMATS[s.format];
    const sizes = setupValidSizes();
    const full = s.teams.length === s.size;
    const T = state.T;
    const teamsSel = s.teams.map(getTeam);
    const avg = teamsSel.length ? Math.round(teamsSel.reduce((x, t) => x + t.ovr, 0) / teamsSel.length) : 0;
    const fav = teamsSel.slice().sort((a, b) => b.ovr - a.ovr)[0];
    const chaos = { realistic: ['Low', 'favourites usually win'], standard: ['Balanced', 'upsets can happen'], chaos: ['Maximum', 'anyone can win'] }[s.simStyle];
    const preview = full ? previewTournament() : null;
    const stageSummary = buildStageSummary(s, preview);

    app.innerHTML = `
      <div class="page-head" data-crumb="${esc(s.title || 'Custom tournament')}">
        <button class="btn sm" data-action="go-home"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> Main menu</button>
        <h1>${esc(s.title || 'Custom tournament')}</h1>
        <div class="head-actions">
          <button class="btn sm" data-action="save-preset" title="Download this setup as a preset file"><svg class="ic ic-download" aria-hidden="true"><use href="#i-download"></use></svg> Save preset</button>
          <button class="btn sm" data-action="import-preset" title="Load a preset file"><svg class="ic ic-upload" aria-hidden="true"><use href="#i-upload"></use></svg> Import preset</button>
          <span class="count-pill">${s.teams.length}/${s.size} teams</span>
          <button class="btn primary" data-action="start" ${full ? '' : 'disabled'}>Start tournament <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button>
        </div>
      </div>
      <div class="bento">
        ${T && !T.finished ? `<section class="tile c-12 resume-banner"><div><div class="tile-kicker">Resume tournament</div><strong>${esc(T.title || E.FORMATS[T.format].name)} · ${entrants(T)}</strong> <span class="muted">— ${Object.values(T.matches).filter((m) => m.result && !m.result.bye).length} series played</span></div><div class="toolbar"><button class="btn sm danger" data-action="discard-t">Delete saved tournament</button><button class="btn sm primary" data-action="resume">Resume <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div></section>` : ''}
        <section class="tile stat-tile accent-blue c-3"><span class="glyph">◎</span><div class="tile-kicker">Field size</div><div class="big">${s.size}</div><div class="sub">${s.teams.length === s.size ? 'all places filled' : (s.size - s.teams.length) + ' places left to fill'}</div></section>
        <section class="tile stat-tile accent-violet c-3"><span class="glyph">⌘</span><div class="tile-kicker">Format</div><div class="big" style="font-size:clamp(22px,2.4vw,30px)">${esc(F.name)}</div><div class="sub">${esc(stageSummary)}</div></section>
        <section class="tile stat-tile accent-orange c-3"><span class="glyph">⚡</span><div class="tile-kicker">Chaos meter</div><div class="big" style="font-size:clamp(24px,2.6vw,34px)">${chaos[0]}</div><div class="sub">${chaos[1]}</div></section>
        <section class="tile stat-tile c-3"><span class="glyph">★</span><div class="tile-kicker">Favourite</div>${fav ? `<div style="display:flex;align-items:center;gap:10px">${badge(fav)}<div class="big" style="font-size:clamp(18px,2vw,24px)">${esc(fav.name)}</div></div><div class="sub">OVR ${fav.ovr} · field average ${avg}</div>` : '<div class="big" style="font-size:24px">—</div><div class="sub">add teams to see the favourite</div>'}</section>

        <div class="stack col-setup c-3">
          ${renderSetupTile(sizes, F)}
        </div>
        <div class="stack col-main c-6">
          ${renderBracketTile(preview)}
          ${renderTeamsTile()}
        </div>
        <div class="stack col-adv c-3">
          ${renderAdvancedTile()}
        </div>
      </div>`;
  }

  function buildStageSummary(s, T) {
    switch (s.format) {
      case 'knockout': { const r = Math.ceil(Math.log2(Math.max(2, s.size))); return r + ' knockout rounds'; }
      case 'double': return 'upper + lower bracket';
      case 'swiss': return 'Swiss, then top ' + s.size / 2 + ' playoff';
      case 'groups': return s.size / s.groupSize + ' groups of ' + s.groupSize + ' · top ' + Math.min(s.advance, s.groupSize - 1) + ' advance';
      case 'major': return '4 groups · Final Eight playoffs';
      case 'league': return (s.legs === 2 ? 'double' : 'single') + ' round robin';
      case 'leaguePlayoffs': return 'season + top ' + (s.size >= 12 ? 8 : 4) + ' playoffs';
    }
    return '';
  }

  function renderSetupTile(sizes, F) {
    const s = state.setup;
    const teamsSel = s.teams.map(getTeam).sort((a, b) => a.name.localeCompare(b.name));
    return `<section class="tile">
      <div class="tile-head"><h2>Tournament setup</h2></div>
      <div class="field"><label for="selSize">Number of teams</label>
        <select class="select" id="selSize" data-bind="size">${sizes.map((n) => `<option value="${n}" ${n === s.size ? 'selected' : ''}>${n} teams</option>`).join('')}</select></div>
      <div class="field-label" style="margin-bottom:6px">Format</div>
      <div class="format-list" role="radiogroup" aria-label="Format">
        ${Object.entries(E.FORMATS).map(([k, f]) => `<div class="format-opt"><button class="format-btn ${k === s.format ? 'active' : ''}" role="radio" aria-checked="${k === s.format}" data-action="format" data-v="${k}"><span>${esc(f.name)}</span><small>${esc(f.short)}</small></button><button class="info-btn" data-action="format-info" data-v="${k}" aria-label="About ${esc(f.name)}">i</button></div>`).join('')}
      </div>
      ${s.format === 'groups' ? `<div class="form-grid" style="margin-top:12px">
        <div class="field"><label for="selGs">Teams per group</label><select class="select" id="selGs" data-bind="groupSize">${[3, 4, 5, 6, 8].map((n) => `<option value="${n}" ${n === s.groupSize ? 'selected' : ''}>${n} teams</option>`).join('')}</select></div>
        <div class="field"><label for="selAdv">Qualify per group</label><select class="select" id="selAdv" data-bind="advance">${[1, 2, 3, 4].filter((n) => n < s.groupSize).map((n) => `<option value="${n}" ${n === s.advance ? 'selected' : ''}>Top ${n}</option>`).join('')}</select></div></div>` : ''}
      ${s.format === 'league' || s.format === 'leaguePlayoffs' ? `<div class="field" style="margin-top:12px"><label for="selLegs">Fixtures</label><select class="select" id="selLegs" data-bind="legs"><option value="1" ${s.legs === 1 ? 'selected' : ''}>Play each team once</option><option value="2" ${s.legs === 2 ? 'selected' : ''}>Home and away (twice)</option></select></div>` : ''}
      <p class="format-desc">${esc(F.desc)}</p>
      <hr class="divider" />
      ${brandField()}
      <hr class="divider" />
      <div class="field"><label for="selManaged">Manage a team <span class="muted">(optional)</span></label>
        <select class="select" id="selManaged" data-bind="managed" ${teamsSel.length ? '' : 'disabled'}><option value="">Neutral · watch any match</option>${teamsSel.map((t) => `<option value="${esc(t.id)}" ${t.id === s.managed ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
        <p class="help">${teamsSel.length ? (s.managed ? 'You pick the playstyle for every series your team plays.' : 'Leave this neutral to watch any match.') : 'Add teams to choose one to manage.'}</p></div>
    </section>`;
  }

  /** Event branding for a custom tournament: any real RLCS event, career host city, Worlds or region palette. */
  function brandGroups() {
    const keys = Object.keys(THEMES);
    const by = (re) => keys.filter((k) => re.test(k));
    const seasonOrd = (k) => { const m = k.match(/(S?X|S\d+|\d{4}(?:-\d{2})?)/); if (!m) return 0; const v = m[1]; return v === 'SX' ? 10 : v[0] === 'S' ? +v.slice(1) : +v.slice(0, 4); };
    const real = by(/^(major-|worlds-|paris$|boston$|k27$)/).sort((a, b) => seasonOrd(b) - seasonOrd(a) || THEMES[a].name.localeCompare(THEMES[b].name));
    return [
      ['Your themes', keys.filter((k) => /^my-/.test(k)).sort((a, b) => THEMES[a].name.localeCompare(THEMES[b].name))],
      ['Your built tournaments', by(/^bt-/)],
      ['Official RLCS events', real.filter((k) => !/^worlds-/.test(k))],
      ['World Championships', ['career-worlds'].concat(real.filter((k) => /^worlds-/.test(k))).filter((k) => THEMES[k])],
      ['Host cities', by(/^host-/).sort((a, b) => THEMES[a].name.localeCompare(THEMES[b].name))],
      ['Esports World Cup & national teams', by(/^(ewc|enc|fifae)$/)],
      ['1v1 & 2v2 Championships', by(/^side-/)],
      ['Regions', by(/^region-/)],
    ].filter((g) => g[1].length);
  }
  const brandSw = (th) => `<span class="brand-sw" aria-hidden="true"><i style="background:${th.a}"></i><i style="background:${th.b}"></i><i style="background:${th.c}"></i></span>`;
  /** Display name; numbers events that share a name (Season X had eight regional events). */
  function brandName(k) {
    const th = THEMES[k]; if (!th) return '';
    const same = Object.keys(THEMES).filter((x) => THEMES[x].name === th.name);
    return same.length > 1 ? th.name + ' ' + (same.indexOf(k) + 1) : th.name;
  }
  function brandField() {
    const th = themeOf(state.setup.theme);
    return `<div class="field"><span class="field-label">Event branding</span>
      <button class="brand-btn" data-action="brand-open">${th ? brandSw(th) : '<span class="brand-sw none" aria-hidden="true"></span>'}<span><b>${esc(th ? brandName(state.setup.theme) : 'No branding')}</b><small>${th ? 'Change branding <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg>' : 'Pick a Major, Worlds or host city look <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg>'}</small></span></button>
      <p class="help">Colours the whole screen while the tournament runs${th && th.art ? ', with the event\'s key art' : ''}.</p></div>`;
  }
  function openBrand() {
    const cur = state.setup.theme || '';
    const opt = (k) => { const th = THEMES[k], nm = brandName(k); return `<button class="brand-opt${k === cur ? ' on' : ''}" data-action="brand-pick" data-v="${esc(k)}" data-name="${esc(nm.toLowerCase())}" title="${esc(nm)}" style="--e1:${th.a};--e2:${th.b};--e3:${th.c}">${brandSw(th)}<span><b>${esc(nm.replace(/^RLCS /, ''))}</b>${th.art ? '<small>Key art</small>' : ''}</span></button>`; };
    openModal(`${modalHead('Event branding', 'Pick the look of your tournament')}
      <div class="modal-body brand-body"><div class="brand-tools"><div class="search"><input class="input" id="brandQ" placeholder="Search events and cities" aria-label="Search brandings" /></div><button class="btn" data-action="brand-studio">${window.RLIcon('edit')} Create or edit themes</button></div>
        <button class="brand-opt none${cur ? '' : ' on'}" data-action="brand-pick" data-v="" data-name="no branding default">${'<span class="brand-sw none" aria-hidden="true"></span>'}<span><b>No branding</b><small>Site colours</small></span></button>
        ${brandGroups().map(([g, ks]) => `<section class="brand-group"><h3>${esc(g)} <span class="muted">${ks.length}</span></h3><div class="brand-grid">${ks.map(opt).join('')}</div></section>`).join('')}
      </div>`, { size: 'lg' });
    const q = document.getElementById('brandQ');
    if (q) { q.focus(); q.addEventListener('input', () => { const v = q.value.trim().toLowerCase(); document.querySelectorAll('.brand-body .brand-opt').forEach((b) => { b.hidden = !!v && !b.dataset.name.includes(v); }); document.querySelectorAll('.brand-group').forEach((g) => { g.hidden = !g.querySelector('.brand-opt:not([hidden])'); }); }); }
  }
  function renderBracketTile(T) {
    const s = state.setup;
    const title = usesGroups() || s.format === 'swiss' || s.format.startsWith('league') ? 'Groups & bracket' : 'Tournament bracket';
    let strip = '';
    if (T) {
      strip = '<div class="preview-strip">' + T.stages.map((st) => {
        if (st.type === 'groups') return `<div class="preview-round"><strong>${st.groups.length} groups</strong><span>${st.groups[0].teams.length} teams each · ${st.groups.reduce((x, g) => x + g.matchIds.length, 0)} series</span></div>`;
        if (st.type === 'league') return `<div class="preview-round"><strong>League</strong><span>${st.groups[0].matchIds.length} series</span></div>`;
        if (st.type === 'swiss') return `<div class="preview-round"><strong>Swiss</strong><span>${st.target} wins to qualify</span></div>`;
        return st.rounds.map((r) => `<div class="preview-round"><strong>${esc(r.name)}</strong><span>${r.ids.length} series · Bo${T.matches[r.ids[0]].bo}</span></div>`).join('');
      }).join('') + '</div>';
    } else strip = `<p class="help">Fill every place to preview the ${usesGroups() ? 'groups, ' : ''}fixtures and bracket.</p>`;
    const ov = Object.keys(s.overrides).length;
    return `<section class="tile">
      <div class="tile-head"><div><h2>${title}</h2><p>Arrange your teams and edit individual series.${ov ? ` <span class="ov-tag">${ov} edited</span>` : ''}</p></div><button class="btn sm" data-action="open-draw" ${T ? '' : 'disabled'}>Open draw <svg class="ic ic-external" aria-hidden="true"><use href="#i-external"></use></svg></button></div>
      ${strip}
    </section>`;
  }

  function renderTeamsTile() {
    const s = state.setup;
    const full = s.teams.length === s.size;
    const chips = s.teams.map((id, i) => {
      const t = getTeam(id);
      return `<div class="team-chip ${id === s.managed ? 'managed' : ''}"><span class="slot-no">${i + 1}</span>${badge(t)}<div class="meta"><div class="name">${esc(t.name)}</div><div class="sub">${esc(REGIONS[t.region] || t.region)} · OVR ${t.ovr} ${flagsOf(t)}</div></div><div class="chip-actions"><button data-action="edit-team" data-id="${esc(id)}" title="Edit ${esc(t.name)}" aria-label="Edit ${esc(t.name)}"><svg class="ic ic-edit" aria-hidden="true"><use href="#i-edit"></use></svg></button><button data-action="remove-team" data-id="${esc(id)}" title="Remove" aria-label="Remove ${esc(t.name)}">×</button></div></div>`;
    }).join('');
    const empties = Math.min(s.size - s.teams.length, 4);
    const emptyChips = s.teams.length ? Array.from({ length: empties }, () => '<button class="team-chip empty" data-action="browse">+ Add team</button>').join('') : '';
    return `<section class="tile">
      <div class="tile-head"><div><h2>Teams</h2><p>${s.teams.length} of ${s.size} selected</p></div><button class="btn sm" data-action="browse">+ Add teams</button></div>
      <div class="library-row">
        <div class="field" style="margin:0"><span class="field-label">Team library</span><button class="library-btn" data-action="browse"><span>${seasonLabel(curSeason())} teams · ${rankedTeams().length}</span><small>Browse <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></small></button></div>
        <div class="field" style="margin:0"><label for="selFill">Auto-fill with</label><select class="select" id="selFill" data-bind="quickFill">${Object.entries(QUICK_FILLS).map(([k, v]) => `<option value="${k}" ${k === s.quickFill ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      </div>
      <div class="action-row">
        <button class="btn sm" data-action="autofill">${full ? 'Refill teams' : 'Auto-fill'}</button>
        <button class="btn sm" data-action="randomise" ${s.teams.length > 1 ? '' : 'disabled'} title="Shuffle selected teams between slots and reset match overrides">Randomise</button>
        <button class="btn sm" data-action="create-team">+ Create team</button>
        <button class="btn sm danger" data-action="clear-teams" ${s.teams.length ? '' : 'disabled'}>Clear teams</button>
      </div>
      <hr class="divider" />
      ${s.teams.length ? `<div class="team-grid">${chips}${emptyChips}</div>` : `<div class="empty-state"><div class="plus-row"><span>+</span><span>+</span><span>+</span></div>Add your favourite teams or fill the tournament automatically.</div>`}
      <p class="help">${full ? 'All places filled. Your tournament is ready.' : `${s.size - s.teams.length} places left to fill.`}${full && s.teams.length ? ' Slot order sets the seeding' + (usesGroups() ? ' (groups fill A → B → …).' : '.') : ''}</p>
    </section>`;
  }

  function renderAdvancedTile() {
    const s = state.setup;
    const opt = (v, cur, label) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${label}</option>`;
    const hasKO = !['league'].includes(s.format);
    return `<section class="tile">
      <div class="tile-head"><h2>Advanced settings</h2></div>
      <div class="field"><label for="selMt">Match type</label><select class="select" id="selMt" data-bind="matchType">${opt('full', s.matchType, 'Full games (5:00 + overtime)')}${opt('ot', s.matchType, 'Sudden-death overtime only')}</select></div>
      <div class="field"><label for="selSs">Simulation style</label><select class="select" id="selSs" data-bind="simStyle">${Object.entries(E.SIM_STYLES).map(([k, v]) => opt(k, s.simStyle, v.name)).join('')}</select></div>
      <div class="field"><label for="selGl">Goal level</label><select class="select" id="selGl" data-bind="goalLevel">${Object.entries(E.GOAL_LEVELS).map(([k, v]) => opt(k, s.goalLevel, v.name)).join('')}</select></div>
      <div class="field"><label for="selBo">Series length</label><select class="select" id="selBo" data-bind="seriesBo">${opt('default', s.seriesBo, 'Format default')}${[1, 3, 5, 7].map((n) => opt(n, s.seriesBo, 'Best of ' + n)).join('')}</select></div>
      <div class="field"><label for="selFb">Final</label><select class="select" id="selFb" data-bind="finalBo" ${hasKO ? '' : 'disabled'}>${opt('default', s.finalBo, 'Format default')}${[3, 5, 7, 9].map((n) => opt(n, s.finalBo, 'Best of ' + n)).join('')}</select></div>
      <p class="help">Format default: Bo5 for groups, Swiss, league series and every knockout round before the quarter-finals; Bo7 from the quarter-finals on. Single-series edits from the draw take priority.</p>
      <label class="check" style="margin-top:12px"><input type="checkbox" data-bind="thirdPlace" ${s.thirdPlace ? 'checked' : ''} ${['knockout', 'groups', 'swiss', 'leaguePlayoffs'].includes(s.format) ? '' : 'disabled'} /> Third-place match</label>
      <hr class="divider" />
      <h3 style="font-size:15px">Edit teams</h3>
      <p class="help">Adjust team strength or customise the players in your tournament.</p>
      <div class="action-row"><button class="btn sm" data-action="team-ratings">Team ratings</button><button class="btn sm" data-action="edit-players">Edit players</button></div>
      <p class="help">Set individual results from <b>Edit match</b> in the draw popup.</p>
    </section>`;
  }

  /* ---------------- Modals: browse/create/edit teams ---------------- */
  function openBrowse() {
    const s = state.setup;
    const q = state.ui.browseQuery.toLowerCase();
    const reg = state.ui.browseRegion;
    const list = rankedTeams().filter((t) => (reg === 'all' || (reg === 'custom' ? t.custom : t.region === reg)) && (!q || t.name.toLowerCase().includes(q) || t.players.some((p) => p.name.toLowerCase().includes(q))));
    const sel = new Set(s.teams);
    openModal(`${modalHead('Team library', `${seasonLabel(curSeason())} rosters from Liquipedia · ${s.teams.length} of ${s.size} selected`)}
      <div class="modal-body">
        <div class="modal-toolbar">
          <div class="toolbar">${seasonSeg('browse-season')}<div class="search"><input class="input" id="browseQ" placeholder="Search teams or players" value="${esc(state.ui.browseQuery)}" aria-label="Search teams or players" /></div></div>
          <div class="seg" role="tablist">${[['all', 'All'], ...Object.keys(REGIONS).map((k) => [k, k]), ['custom', 'Custom']].map(([k, v]) => `<button class="${k === reg ? 'active' : ''}" data-action="browse-region" data-v="${k}" title="${esc(REGIONS[k] || v)}">${v}</button>`).join('')}</div>
        </div>
        <div class="browse-list">${list.map((t) => `<button class="browse-item ${sel.has(t.id) ? 'on' : ''}" data-action="toggle-team" data-id="${esc(t.id)}" aria-pressed="${sel.has(t.id)}">${badge(t)}<span class="meta"><b>${esc(t.name)}</b><small>${esc(t.players.slice(0, 3).map((p) => (p.flag || '') + ' ' + p.name).join(' · '))}</small></span><span class="rt">${t.ovr}</span><span class="tick">${sel.has(t.id) ? '<svg class="ic ic-check" aria-hidden="true"><use href="#i-check"></use></svg>' : ''}</span></button>`).join('') || '<p class="muted">No teams match.</p>'}</div>
      </div>
      <div class="modal-foot"><span class="count-pill" style="margin-right:auto">${s.teams.length}/${s.size}</span><button class="btn" data-action="create-team">+ Create team</button><button class="btn primary" data-action="close-modal">Done</button></div>`, { focus: false, onClose: render });
    const inp = $('#browseQ');
    if (inp) {
      inp.addEventListener('input', () => { state.ui.browseQuery = inp.value; const pos = inp.selectionStart; openBrowse(); const n = $('#browseQ'); n.focus(); n.setSelectionRange(pos, pos); });
    }
  }

  function toggleTeam(id) {
    const s = state.setup;
    const i = s.teams.indexOf(id);
    if (i >= 0) { s.teams.splice(i, 1); if (s.managed === id) s.managed = ''; }
    else {
      if (s.teams.length >= s.size) { toast('All ' + s.size + ' places are filled. Remove a team first.'); return; }
      s.teams.push(id);
    }
    s.overrides = {};
    save();
  }

  function openTeamEditor(id) {
    const t = id ? getTeam(id) : { id: '', name: '', tag: '', region: 'EU', color: '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'), players: [{ name: '', country: '', rating: 75 }, { name: '', country: '', rating: 75 }, { name: '', country: '', rating: 75 }] };
    const isCustom = !id || t.custom;
    const players = t.players.slice(0, 4);
    while (players.length < 3) players.push({ name: '', rating: 70 });
    openModal(`${modalHead(id ? 'Edit ' + t.name : 'Create team', id && !isCustom ? 'Changes apply on top of the Liquipedia roster and can be reset.' : 'Custom teams are saved in this browser.')}
      <form class="modal-body" id="teamForm">
        <div class="form-grid">
          <div class="field"><label for="tfName">Team name</label><input class="input" id="tfName" name="name" required maxlength="40" value="${esc(t.name)}" /></div>
          <div class="field"><label for="tfTag">Tag (2–4 letters)</label><input class="input" id="tfTag" name="tag" maxlength="4" value="${esc(t.tag)}" /></div>
          <div class="field"><label for="tfRegion">Region</label><select class="select" id="tfRegion" name="region" ${isCustom ? '' : 'disabled'}>${Object.entries(REGIONS).map(([k, v]) => `<option value="${k}" ${k === t.region ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
          <div class="field"><label for="tfColor">Colour</label><input class="input" type="color" id="tfColor" name="color" value="${esc(t.color)}" style="height:42px;padding:4px" /></div>
        </div>
        <div class="field-label" style="margin:4px 0 8px">Players (first three start · rating 40–99)</div>
        ${players.map((p, i) => `<div class="player-edit"><input class="input" name="pn${i}" placeholder="${i < 3 ? 'Player ' + (i + 1) : 'Substitute (optional)'}" value="${esc(p.name)}" ${i < 3 ? 'required' : ''} aria-label="Player ${i + 1} name" /><input class="input" name="pc${i}" placeholder="Country" value="${esc(p.country || '')}" aria-label="Player ${i + 1} country" /><input class="input" type="number" min="40" max="99" name="pr${i}" value="${p.rating || 70}" aria-label="Player ${i + 1} rating" /></div>`).join('')}
      </form>
      <div class="modal-foot">
        ${id && isCustom ? '<button class="btn danger" data-action="delete-custom" data-id="' + esc(id) + '" style="margin-right:auto">Delete team</button>' : ''}
        ${id && !isCustom && state.teamEdits[id] ? '<button class="btn" data-action="reset-team" data-id="' + esc(id) + '" style="margin-right:auto">Reset to Liquipedia roster</button>' : ''}
        <button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="save-team" data-id="${esc(id || '')}">${id ? 'Save changes' : 'Create team'}</button>
      </div>`, { size: 'md' });
  }

  function saveTeamForm(id) {
    const f = $('#teamForm');
    if (!f.reportValidity()) return;
    const fd = new FormData(f);
    const name = String(fd.get('name')).trim();
    const tag = (String(fd.get('tag') || '').trim() || name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3)).toUpperCase();
    const players = [];
    for (let i = 0; i < 4; i++) {
      const pn = String(fd.get('pn' + i) || '').trim();
      if (!pn) continue;
      const country = String(fd.get('pc' + i) || '').trim();
      players.push({ name: pn, country, flag: DATA.flagFor ? DATA.flagFor(country) : '', rating: E.clamp(parseInt(fd.get('pr' + i), 10) || 70, 40, 99) });
    }
    if (players.length < 3) { toast('A team needs three players.'); return; }
    const color = String(fd.get('color'));
    if (!id) {
      const nid = 'custom-' + Date.now().toString(36);
      state.customTeams.push({ id: nid, name, tag, region: String(fd.get('region')), color, players, custom: true });
      invalidateTeams();
      const s = state.setup;
      if (s.teams.length < s.size) s.teams.push(nid);
      toast(name + ' created' + (s.teams.includes(nid) ? ' and added.' : '.'));
    } else {
      const ct = state.customTeams.find((t) => t.id === id);
      if (ct) Object.assign(ct, { name, tag, region: String(fd.get('region')), color, players });
      else state.teamEdits[id] = { name, tag, color, players };
      invalidateTeams();
    }
    closeModal();
    persistRender();
  }

  function openRatings() {
    const ids = state.view === 'tournament' && state.T ? state.T.teams : state.setup.teams;
    if (!ids.length) { toast('Add teams first.'); return; }
    const list = ids.map(getTeam).sort((a, b) => b.ovr - a.ovr);
    openModal(`${modalHead('Team ratings', 'Team strength is the average of the three starters. Moving a slider shifts every player on that team.')}
      <div class="modal-body">${list.map((t) => `<div class="rating-row"><div style="display:flex;gap:8px;align-items:center;min-width:0">${badge(t, 'sm')}<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.name)}</span></div><input type="range" min="40" max="99" value="${t.ovr}" data-rate="${esc(t.id)}" aria-label="${esc(t.name)} rating" /><span class="v" id="rv-${esc(t.id)}">${t.ovr}</span></div>`).join('')}</div>
      <div class="modal-foot"><button class="btn" data-action="reset-ratings">Reset all</button><button class="btn primary" data-action="close-modal">Done</button></div>`, { size: 'md', onClose: render });
    modalRoot.querySelectorAll('input[data-rate]').forEach((inp) => {
      inp.addEventListener('input', () => { $('#rv-' + CSS.escape(inp.dataset.rate)).textContent = inp.value; });
      inp.addEventListener('change', () => setTeamRating(inp.dataset.rate, +inp.value));
    });
  }
  function setTeamRating(id, val) {
    const t = getTeam(id);
    const delta = val - E.teamStrength(t);
    const players = t.players.map((p, i) => Object.assign({}, p, { rating: E.clamp(Math.round(p.rating + (i < 3 ? delta : delta)), 40, 99) }));
    const ct = state.customTeams.find((x) => x.id === id);
    if (ct) ct.players = players; else state.teamEdits[id] = Object.assign({}, state.teamEdits[id] || {}, { players });
    invalidateTeams(); save();
  }

  function openPlayers(teamId) {
    const ids = state.view === 'tournament' && state.T ? state.T.teams : state.setup.teams;
    const pool = ids.length ? ids : rankedTeams().slice(0, 20).map((t) => t.id);
    const cur = teamId || pool[0];
    const t = getTeam(cur);
    openModal(`${modalHead('Edit players', 'Rename players, change nationality or tweak individual ratings.')}
      <div class="modal-body">
        <div class="field"><label for="epTeam">Team</label><select class="select" id="epTeam">${pool.map(getTeam).sort((a, b) => a.name.localeCompare(b.name)).map((x) => `<option value="${esc(x.id)}" ${x.id === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
        <form id="playersForm">${t.players.map((p, i) => `<div class="player-edit"><input class="input" name="pn${i}" value="${esc(p.name)}" aria-label="Player ${i + 1} name" required /><input class="input" name="pc${i}" value="${esc(p.country || '')}" placeholder="Country" aria-label="Player ${i + 1} country" /><input class="input" type="number" min="40" max="99" name="pr${i}" value="${p.rating}" aria-label="Player ${i + 1} rating" /></div>`).join('')}</form>
        <p class="help">${t.players.length > 3 ? 'Only the first three players start; others are listed as substitutes.' : ''}</p>
      </div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Close</button><button class="btn primary" data-action="save-players" data-id="${esc(cur)}">Save players</button></div>`, { size: 'md', onClose: render });
    $('#epTeam').addEventListener('change', (e) => openPlayers(e.target.value));
  }
  function savePlayers(id) {
    const f = $('#playersForm');
    if (!f.reportValidity()) return;
    const fd = new FormData(f);
    const t = getTeam(id);
    const players = t.players.map((p, i) => { const country = String(fd.get('pc' + i) || ''); return Object.assign({}, p, { name: String(fd.get('pn' + i)).trim() || p.name, country, flag: country === p.country ? p.flag : (DATA.flagFor ? DATA.flagFor(country) : p.flag), rating: E.clamp(parseInt(fd.get('pr' + i), 10) || p.rating, 40, 99) }); });
    const ct = state.customTeams.find((x) => x.id === id);
    if (ct) ct.players = players; else state.teamEdits[id] = Object.assign({}, state.teamEdits[id] || {}, { players });
    invalidateTeams(); save(); toast('Players saved for ' + t.name + '.');
  }

  /* ---------------- A player's stats (js/stats.js) ---------------- */
  let statsAt = null; // the player the window is about: { name, rating ..., team + i (a roster) or pid (the career) }
  function openStats(p) {
    statsAt = p; const RS = window.RLStats, can = p.team || p.pid;
    openModal(`${modalHead('Player stats', 'The overall is calculated from the stats; the groups that matter for the playstyle count most.')}<div class="modal-body">${RS.card(p, { sub: [p.sub, p.country].filter(Boolean).join(' · '), r2: E.modeRating(p, 2), r1: E.modeRating(p, 1) })}
      <p class="help">Nobody publishes numbers like these, so they are our own estimate of each player, set to their rating. In matches played out live they decide how well a player does something and how often they try it.</p></div>
      <div class="modal-foot">${can ? '<button class="btn" data-action="pstats-edit">Edit stats</button>' : ''}<button class="btn primary" data-action="close-modal">Done</button></div>`, { size: 'xl', cls: 'pst-modal' });
  }
  function openStatsEditor(p) {
    openModal(`${modalHead('Edit ' + esc(p.name), 'Move the stats: the overall is worked out as you go.')}<div class="modal-body">${window.RLStats.editor(p)}</div>
      <div class="modal-foot"><button class="btn" data-action="pstats-back">Back</button>${p.st || p.ps ? '<button class="btn" data-action="pstats-reset">Back to our estimate</button>' : ''}<button class="btn primary" data-action="pstats-save">Save stats</button></div>`, { size: 'xl', cls: 'pst-modal' });
    window.RLStats.bindEditor(document.querySelector('[data-pst-edit]'), p);
  }
  function saveStats(reset) {
    const p = statsAt, o = reset ? { ps: undefined, st: undefined, r0: undefined, rating: p.r0 || p.rating } : Object.assign(window.RLStats.read(document.querySelector('[data-pst-edit]')), { r0: p.r0 || p.rating }); // (r0: the rating before the first edit)
    if (p.pid) { if (!window.RLCareer.setStats(p.pid, o)) return; }
    else {
      const t = getTeam(p.team); if (!t) return; const players = t.players.map((x, i) => (i === p.i ? Object.assign({}, x, o) : x)), ct = state.customTeams.find((x) => x.id === p.team);
      if (ct) ct.players = players; else state.teamEdits[p.team] = Object.assign({}, state.teamEdits[p.team] || {}, { players }); invalidateTeams(); save();
    }
    render(); openStats(Object.assign({}, p, o)); toast(reset ? `${p.name} is back to our estimate.` : `${p.name} saved: ${o.rating} overall.`);
  }

  /* ---------------- Draw modal ---------------- */
  function openDraw() {
    const T = previewTournament();
    if (!T) return;
    const s = state.setup;
    const hasGroups = T.stages[0].groups && T.stages[0].type !== 'league';
    const tabs = [[hasGroups ? 'groups' : 'groups', hasGroups ? 'Groups' : 'Seeding'], ['matches', 'Matches'], ['bracket', 'Bracket']];
    if (!T.stages.some((st) => st.type === 'bracket')) tabs.pop();
    let tab = state.ui.drawTab;
    if (!tabs.some((x) => x[0] === tab)) tab = 'groups';
    let body = '';
    if (tab === 'groups') {
      const sel = state.ui.swapSel;
      const row = (id, i, n) => { const t = getTeam(id); return `<div class="group-row ${sel === i ? 'selected' : ''}" data-action="swap" data-i="${i}" role="button" tabindex="0"><span class="n">${n}</span>${badge(t, 'sm')}<span class="nm">${esc(t.name)}</span><span class="muted mono" style="font-size:12px">${t.ovr}</span></div>`; };
      if (hasGroups) {
        body = `<div class="groups-grid">${T.stages[0].groups.map((g, gi) => `<div class="group-card"><header>${esc(g.name)}<small>${g.teams.length} teams</small></header>${g.teams.map((id, k) => row(id, s.teams.indexOf(id), k + 1)).join('')}</div>`).join('')}</div>`;
      } else {
        body = `<div class="groups-grid"><div class="group-card"><header>Seeds<small>${s.teams.length} teams</small></header>${s.teams.map((id, i) => row(id, i, i + 1)).join('')}</div></div>`;
      }
      body = `<p class="help" style="margin:0 0 10px">Tap a team, then tap another to swap their places.${state.setup.format === 'swiss' ? ' Round 1 pairs seed 1 with seed ' + (s.size / 2 + 1) + ', and so on.' : ''}</p>` + body;
    } else if (tab === 'matches') {
      const stage = T.stages[0];
      const mids = T.order.filter((id) => T.matches[id].stage === stage.id);
      if (stage.groups) {
        body = stage.groups.map((g) => `<h4 class="b-section-title">${esc(g.name)}</h4><div class="fixtures-grid">${g.matchIds.map((mid) => fixtureCard(T, T.matches[mid], { draw: true })).join('')}</div>`).join('');
      } else {
        body = `<div class="fixtures-grid">${mids.slice(0, 64).map((mid) => fixtureCard(T, T.matches[mid], { draw: true })).join('')}</div>${stage.type === 'swiss' ? '<p class="help">Later Swiss rounds are drawn from results as the stage is played.</p>' : ''}`;
      }
    } else {
      body = T.stages.filter((st) => st.type === 'bracket').map((st) => bracketView(T, st, { draw: true })).join('');
    }
    openModal(`${modalHead('Groups & bracket', 'Arrange teams and plan your tournament.')}
      <div class="modal-body">
        <div class="modal-toolbar">
          <div class="tabs">${tabs.map(([k, v]) => `<button class="${k === tab ? 'active' : ''}" data-action="draw-tab" data-v="${k}">${v}</button>`).join('')}</div>
          <div class="toolbar"><span class="muted" style="font-size:13px">${s.teams.length} of ${s.size} teams selected</span><button class="btn sm" data-action="draw-seed">Seed by rating</button><button class="btn sm" data-action="draw-shuffle">Shuffle ${hasGroups ? 'groups' : 'seeds'}</button></div>
        </div>
        ${body}
      </div>`, { focus: false, onClose: render });
  }

  /* ---------------- Edit match ---------------- */
  function openEditMatch(mid, inTournament) {
    const T = inTournament ? state.T : previewTournament();
    const m = T.matches[mid];
    const ovStore = inTournament ? state.T.overrides : state.setup.overrides;
    const ov = ovStore[mid] || {};
    const la = m.a && m.a !== 'BYE' ? teamName(m.a) : E.sourceLabel(T, m.sa);
    const lb = m.b && m.b !== 'BYE' ? teamName(m.b) : E.sourceLabel(T, m.sb);
    const bo = ov.bo || m.bo;
    const need = Math.ceil(bo / 2);
    const scoreOpts = (w) => Array.from({ length: need }, (_, k) => k).map((k) => { const v = w === 'A' ? need + '-' + k : k + '-' + need; return `<option value="${v}" ${ov.winner === w && ((w === 'A' && +ov.sb === k) || (w === 'B' && +ov.sa === k)) ? 'selected' : ''}>${v}</option>`; }).join('');
    openModal(`${modalHead('Edit match', esc(m.label))}
      <div class="modal-body">
        <div class="scoreboard" style="margin-bottom:16px"><div class="sb-team blue"><span class="nm" style="font-size:18px">${esc(la)}</span></div><div class="sb-mid muted">vs</div><div class="sb-team orange"><span class="nm" style="font-size:18px">${esc(lb)}</span></div></div>
        <div class="field"><label for="emBo">Series length</label><select class="select" id="emBo">${[1, 3, 5, 7, 9].map((n) => `<option value="${n}" ${n === bo ? 'selected' : ''}>Best of ${n}</option>`).join('')}</select></div>
        <div class="field"><label for="emRule">Result</label><select class="select" id="emRule"><option value="">Normal rules · simulate</option><option value="A" ${ov.winner === 'A' ? 'selected' : ''}>${esc(la)} win</option><option value="B" ${ov.winner === 'B' ? 'selected' : ''}>${esc(lb)} win</option></select></div>
        <div class="field ${ov.winner ? '' : 'hidden'}" id="emScoreWrap"><label for="emScore">Series score</label><select class="select" id="emScore">${ov.winner ? scoreOpts(ov.winner) : ''}</select><p class="help">Game scores and scorers are still simulated around this result.</p></div>
      </div>
      <div class="modal-foot"><button class="btn" data-action="clear-override" data-id="${esc(mid)}" data-t="${inTournament ? 1 : 0}" style="margin-right:auto">Reset to normal rules</button><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="save-override" data-id="${esc(mid)}" data-t="${inTournament ? 1 : 0}">Save</button></div>`, {
      size: 'sm', onClose: inTournament ? render : () => openDraw(),
    });
    const upd = () => {
      const w = $('#emRule').value; const b = +$('#emBo').value; const nd = Math.ceil(b / 2);
      $('#emScoreWrap').classList.toggle('hidden', !w);
      if (w) $('#emScore').innerHTML = Array.from({ length: nd }, (_, k) => { const v = w === 'A' ? nd + '-' + k : k + '-' + nd; return `<option value="${v}">${v}</option>`; }).join('');
    };
    $('#emRule').addEventListener('change', upd);
    $('#emBo').addEventListener('change', upd);
  }
  function saveOverride(mid, inT) {
    const store = inT ? state.T.overrides : state.setup.overrides;
    const bo = +$('#emBo').value; const w = $('#emRule').value;
    const ov = {};
    const T = inT ? state.T : null;
    const defBo = inT ? T.matches[mid].bo : (previewTournament().matches[mid] || {}).bo;
    if (bo !== defBo || (store[mid] && store[mid].bo)) ov.bo = bo;
    if (w) { const [x, y] = $('#emScore').value.split('-').map(Number); ov.winner = w; ov.sa = x; ov.sb = y; }
    if (Object.keys(ov).length) store[mid] = ov; else delete store[mid];
    if (inT && ov.bo) T.matches[mid].bo = ov.bo;
    save(); closeModal();
  }

  /* ---------------- Fixture & bracket views ---------------- */
  function fixtureCard(T, m, opts) {
    opts = opts || {};
    const ov = T.overrides[m.id] || (opts.draw ? state.setup.overrides[m.id] : null);
    const line = (side) => {
      const id = side === 'a' ? m.a : m.b;
      const src = side === 'a' ? m.sa : m.sb;
      const known = id && id !== 'BYE';
      const t = known ? getTeam(id) : null;
      const sc = m.result && !m.result.bye ? (side === 'a' ? m.result.sa : m.result.sb) : '–';
      const cls = m.result ? (m.result.winner === id ? 'win' : 'lose') : '';
      return `<div class="fx-line ${cls}">${t ? badge(t, 'sm') : '<span class="badge sm">?</span>'}<span class="nm ${t ? '' : 'tbd'}">${t ? esc(t.name) : id === 'BYE' ? 'BYE' : esc(E.sourceLabel(T, src))}</span><span class="sc">${sc}</span></div>`;
    };
    const featured = state.T === T && T.featured === m.id;
    const mine = T.managed && (m.a === T.managed || m.b === T.managed);
    const status = m.result ? (m.result.bye ? 'Bye' : 'FT') : 'Bo' + m.bo;
    const tag = opts.draw ? (ov ? '<span class="ov-tag">Edited</span>' : '<span class="muted">Normal rules</span>') : (ov && !m.result ? '<span class="ov-tag">Edited</span>' : '');
    return `<div class="fx ${featured ? 'featured' : ''} ${mine ? 'mine' : ''}" ${opts.draw ? '' : `data-action="feature" data-id="${esc(m.id)}" role="button" tabindex="0"`}>
      <div class="fx-top"><span>${esc(m.label)}</span><span class="mono">${status}</span>${!opts.draw && state.T === T && canRewatch(m) ? `<button class="fx-rw" data-action="rewatch" data-id="${esc(m.id)}" aria-label="Rewatch this series" title="Rewatch this series"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg></button>` : ''}</div>
      ${line('a')}${line('b')}
      <div class="fx-top" style="align-items:center">${tag}${(opts.draw || (!m.result && state.T === T)) ? `<button class="btn xs" data-action="edit-match" data-id="${esc(m.id)}" data-t="${opts.draw ? 0 : 1}">Edit match</button>` : ''}</div>
    </div>`;
  }

  function bracketView(T, st, opts) {
    const sections = [['upper', 'Upper bracket'], ['lower', 'Lower bracket'], ['main', ''], ['third', ''], ['final', '']];
    let out = `<div class="b-section-title">${esc(st.name)}</div>`;
    const bySec = {};
    st.rounds.forEach((r) => (bySec[r.section] = bySec[r.section] || []).push(r));
    if (st.kind === 'double' || st.kind === 'final8') {
      const up = (bySec.upper || []).concat(st.kind === 'final8' ? (bySec.main || []) : []).concat(bySec.final || []);
      out += `<div class="b-section-title" style="margin-top:4px">Upper bracket</div><div class="bracket-scroll"><div class="bracket">${up.map((r) => bCol(T, r, opts)).join('')}</div></div>`;
      out += `<div class="b-section-title">Lower bracket</div><div class="bracket-scroll"><div class="bracket">${(bySec.lower || []).map((r) => bCol(T, r, opts)).join('')}</div></div>`;
    } else {
      const main = (bySec.main || []);
      out += `<div class="bracket-scroll"><div class="bracket">${main.map((r) => bCol(T, r, opts)).join('')}${bySec.third ? bCol(T, bySec.third[0], opts) : ''}</div></div>`;
    }
    return out;
  }
  const bCol = (T, r, opts) => `<div class="b-col"><h5>${esc(r.name)}</h5><div class="b-matches">${r.ids.map((id) => fixtureCard(T, T.matches[id], opts)).join('')}</div></div>`;

  /* ---------------- Tournament screen ---------------- */
  function featuredMatch(T) {
    if (T.featured && T.matches[T.featured]) {
      const m = T.matches[T.featured];
      if (m.result || E.isReady(m)) return m;
    }
    const ready = E.readyMatches(T);
    if (!ready.length) {
      const played = T.order.map((id) => T.matches[id]).filter((m) => m.result && !m.result.bye);
      return played[played.length - 1] || null;
    }
    const day = Math.min(...ready.map((m) => m.day));
    const pool = ready.filter((m) => m.day === day);
    const mine = T.managed && pool.find((m) => m.a === T.managed || m.b === T.managed);
    const mineAny = T.managed && ready.find((m) => m.a === T.managed || m.b === T.managed);
    return mine || pool[0] || mineAny;
  }

  function currentStage(T) {
    const pending = T.stages.find((st) => Object.values(T.matches).some((m) => m.stage === st.id && !m.result) || (st.type === 'swiss' && !st.done));
    return pending || T.stages[T.stages.length - 1];
  }

  function renderTournament() {
    // a career event: its intro, host draw or ceremony plays here too if it has not been shown yet (never over a live match)
    if (state.T && state.T.career && window.RLCareer && window.RLCareer.autoShows && !(live && live.playing)) setTimeout(() => { if (state.view === 'tournament' && !(live && live.playing)) window.RLCareer.autoShows(); }, 0);
    const T = state.T;
    E.refresh(T);
    const fm = featuredMatch(T);
    if (fm) T.featured = fm.id;
    const all = Object.values(T.matches).filter((m) => !(m.result && m.result.bye));
    const played = all.filter((m) => m.result).length;
    const total = all.length + (T.stages.some((s) => s.type === 'swiss' && !s.done) ? 8 : 0);
    const pct = Math.round((played / Math.max(1, total)) * 100);
    const cs = currentStage(T);
    if (!state.ui.stageTab || !T.stages.find((s) => s.id === state.ui.stageTab)) state.ui.stageTab = cs.id;
    const ready = E.readyMatches(T);
    const isLive = live && live.mid === (fm && fm.id);

    app.innerHTML = `
      <div class="page-head" data-crumb="${esc((T.career || T.archived ? 'Career  ›  ' : '') + (T.title || E.FORMATS[T.format].name))}">
        ${T.career || T.archived ? '<button class="btn sm" data-action="nav" data-v="career"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> Career</button>' : `<button class="btn sm" data-action="go-setup"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> ${(T.cfg && T.cfg.custom) || T.side || T.from === 'home' ? 'Main menu' : 'Back to settings'}</button>`}
        <h1>${themeOf(T.theme) && themeOf(T.theme).logo ? `<img class="ev-brand-logo" src="${themeOf(T.theme).logo}" alt="" />` : ''}${esc(T.title || E.FORMATS[T.format].name)} <span class="muted" style="font-size:.55em;font-family:var(--font)">· ${entrants(T)}</span></h1>
        <div class="head-actions">
          <div style="min-width:140px"><div class="progress" title="${pct}% complete"><i style="width:${pct}%"></i></div><div class="muted mono" style="font-size:11px;margin-top:4px">${played} series played · ${esc(cs.name)}</div></div>
          ${pkEligible(T) ? (T.pick ? `<span class="pk-chip" title="Your pick’em">🎯 ${esc(getTeam(T.pick.champ).tag || getTeam(T.pick.champ).name)} over ${esc(getTeam(T.pick.final).tag || getTeam(T.pick.final).name)}${played ? '' : ' <button class="pk-edit" data-action="pk-open" aria-label="Change picks">Edit</button>'}</span>` : !played ? '<button class="btn sm" data-action="pk-open">🎯 Pick’em</button>' : '') : ''}
          ${fnEligible(T) || (T.fantasy && T.fantasy.lock && !T.finished) ? (T.fantasy && T.fantasy.lock ? `<button class="pk-chip fn-chip" data-action="fn-open" title="Your fantasy lineup">🧩 Fantasy: ${T.fantasy.picks.length} picked</button>` : !played ? '<button class="btn sm" data-action="fn-open">🧩 Fantasy</button>' : '') : ''}
          ${T.finished && T.champion ? '<button class="btn sm" data-action="copy-results" title="Copy a short summary of the results">Copy results</button>' : ''}
          ${T.finished && T.champion && (!T.archived || T.topGoals) ? '<button class="btn sm" data-action="top-goals" title="The ten goals with the most difficult mechanics">Top 10 goals</button>' : ''}
          <button class="btn sm" data-action="ev-cars" title="See the car of every player at this event">Car decals</button>
          <button class="btn sm" data-action="sim-day" ${ready.length && !isLive ? '' : 'disabled'}>Simulate ${cs.type === 'bracket' ? 'round' : 'matchday'}</button>
          <button class="btn sm orange" data-action="sim-all" ${ready.length && !isLive ? '' : 'disabled'}>Simulate all</button>
        </div>
      </div>
      <div class="bento${isLive ? ' is-live' : ''}">
        <div class="stack col-stats c-3">
          ${statsTile(T, fm)}
          ${T.managed ? tacticsTile(T) : ''}
        </div>
        <div class="stack col-main col-match c-6">
          ${matchCentreTile(T, fm)}
          ${leadersTile(T)}
        </div>
        <div class="stack col-info c-3">
          ${miniStandingsTile(T, fm)}
          ${pulseTile(T)}
        </div>
        <section class="tile c-12">${stageTile(T)}</section>
      </div>`;
    if (isLive) mountLive(); else mountStrip(T, fm);
  }

  function statsTile(T, m) {
    if (!m) return `<section class="tile"><div class="tile-head"><h2>Stats</h2></div><p class="muted">No match selected</p></section>`;
    const A = getTeam(m.a), B = getTeam(m.b);
    let res = m.result && !m.result.bye ? m.result : null;
    let partial = false;
    if (live && live.mid === m.id) { res = liveAggregate(); partial = true; }
    if (!res) {
      return `<section class="tile"><div class="tile-head"><h2>Stats</h2><span class="pill">Preview</span></div>
        <div class="stat-bars">${statBar('Team rating', A.ovr, B.ovr)}${statBar('Best player', Math.max(...A.players.slice(0, 3).map((p) => p.rating)), Math.max(...B.players.slice(0, 3).map((p) => p.rating)))}</div>
        <hr class="divider" />${rosterTable(A, 'a')}${rosterTable(B, 'b')}</section>`;
    }
    const tot = (side, k) => res.games.reduce((s, g) => s + g.pstats.filter((p) => p.side === side).reduce((x, p) => x + p[k], 0), 0);
    const ga = res.goalsA, gb = res.goalsB, sha = tot('A', 'sh'), shb = tot('B', 'sh');
    const players = {};
    res.games.forEach((g) => g.pstats.forEach((p) => { const k = p.side + p.name; const o = players[k] || (players[k] = { name: p.name, side: p.side, g: 0, a: 0, sv: 0, sh: 0, score: 0 }); o.g += p.g; o.a += p.a; o.sv += p.sv; o.sh += p.sh; o.score += p.score; }));
    const rows = Object.values(players).sort((x, y) => (x.side > y.side ? 1 : x.side < y.side ? -1 : y.score - x.score));
    return `<section class="tile"><div class="tile-head"><h2>Stats</h2>${partial ? `<span class="pill good">${live.rewatch ? 'Rewatch' : 'Live'}</span>` : '<span class="pill">Series</span>'}</div>
      <div class="stat-bars">${statBar('Goals', ga, gb)}${statBar('Shots', sha, shb)}${statBar('Saves', tot('A', 'sv'), tot('B', 'sv'))}${statBar('Assists', tot('A', 'a'), tot('B', 'a'))}${statBar('Demos', tot('A', 'dm'), tot('B', 'dm'))}${statBar('Shooting %', sha ? Math.round((ga / sha) * 100) : 0, shb ? Math.round((gb / shb) * 100) : 0)}</div>
      <hr class="divider" />
      <div class="table-wrap"><table class="scorecard"><thead><tr><th>Player</th><th title="Score">Pts</th><th title="Goals">G</th><th title="Assists">A</th><th title="Saves">Sv</th><th title="Shots">Sh</th></tr></thead><tbody>
      ${rows.map((p) => `<tr class="team-${p.side === 'A' ? 'a' : 'b'}"><td>${esc(p.name)}</td><td>${p.score}</td><td>${p.g}</td><td>${p.a}</td><td>${p.sv}</td><td>${p.sh}</td></tr>`).join('')}</tbody></table></div></section>`;
  }
  function rosterTable(t, side) {
    return `<div class="tile-kicker" style="margin-top:8px">${esc(t.name)}</div><table class="scorecard"><tbody>${t.players.slice(0, 3).map((p) => `<tr class="team-${side}"><td>${p.flag || ''} ${esc(p.name)}</td><td>${p.rating}</td></tr>`).join('')}</tbody></table>`;
  }
  function statBar(label, a, b) {
    const s = a + b || 1;
    return `<div class="stat-bar"><div class="lbl"><span>${a}</span><span>${label}</span><span>${b}</span></div><div class="track"><i class="a" style="width:${(a / s) * 100}%"></i><i class="b" style="width:${(b / s) * 100}%"></i></div></div>`;
  }

  function tacticsTile(T) {
    const t = getTeam(T.managed);
    const out = T.eliminated[T.managed];
    return `<section class="tile"><div class="tile-head"><div><div class="tile-kicker">Your team</div><h2 style="display:flex;gap:8px;align-items:center">${badge(t, 'sm')} ${esc(t.name)}</h2></div>${out ? '<span class="pill bad">Eliminated</span>' : T.champion === T.managed ? '<span class="pill gold">Champions</span>' : '<span class="pill good">Alive</span>'}</div>
      <div class="field-label" style="margin-bottom:6px">Playstyle</div>
      <div class="seg" style="display:flex">${Object.entries(E.PLAYSTYLES).map(([k, p]) => `<button class="${T.playstyle === k ? 'active' : ''}" data-action="playstyle" data-v="${k}" title="${esc(p.desc)}" ${out ? 'disabled' : ''}>${p.name}</button>`).join('')}</div>
      <p class="help">${esc((E.PLAYSTYLES[T.playstyle] || E.PLAYSTYLES.balanced).desc)}</p></section>`;
  }

  function leadersTile(T) {
    const rows = Object.values(T.stats).filter((s) => s && s.name);
    if (!rows.length) return `<section class="tile"><div class="tile-head"><h2>Leaders</h2></div><p class="muted" style="font-size:13px">Top scorers, savers and MVP race appear once series are played.</p></section>`;
    const tab = state.ui.leaderTab || 'g';
    const key = { g: 'g', score: 'score', sv: 'sv', a: 'a' }[tab];
    const list = rows.slice().sort((x, y) => y[key] - x[key] || y.score - x.score).slice(0, 6);
    return `<section class="tile"><div class="tile-head"><h2>Leaders</h2></div>
      <div class="seg" style="margin-bottom:10px">${[['g', 'Goals'], ['score', 'MVP race'], ['sv', 'Saves'], ['a', 'Assists']].map(([k, v]) => `<button class="${k === tab ? 'active' : ''}" data-action="leader-tab" data-v="${k}">${v}</button>`).join('')}</div>
      <div class="leader-list">${list.map((p, i) => { const t = getTeam(p.team); return `<div class="leader"><span class="rk">${i + 1}</span>${badge(t, 'sm')}<span class="who"><b>${esc(p.name)}</b><small>${esc(t.name)} · ${p.gp} games</small></span><span class="val">${p[key]}</span></div>`; }).join('')}</div></section>`;
  }

  function pulseTile(T) {
    return `<section class="tile grow"><div class="tile-head"><div><div class="tile-kicker">Tournament pulse</div><h2>Live story</h2></div></div>
      <div class="pulse">${T.stories.length ? T.stories.slice(0, 40).map((s) => `<div class="story ${s.kind}"><small>${esc(s.when)}</small>${s.html}</div>`).join('') : '<p class="muted" style="font-size:13px">Results, upsets and eliminations will appear here.</p>'}</div></section>`;
  }

  function miniStandingsTile(T, m) {
    if (m && m.stage) {
      const st = T.stages.find((s) => s.id === m.stage);
      if (st.groups && m.group != null) {
        return `<section class="tile"><div class="tile-head"><h2>${esc(st.groups[m.group].name)}</h2></div>${groupTableHTML(T, st, m.group, true)}</section>`;
      }
      if (st.type === 'swiss') {
        return `<section class="tile"><div class="tile-head"><h2>Swiss standings</h2></div>${swissTableHTML(T, st, 8)}</section>`;
      }
    }
    // path for bracket: show series summary
    const alive = T.teams.filter((id) => !T.eliminated[id]);
    return `<section class="tile"><div class="tile-head"><h2>Still standing</h2><span class="pill">${alive.length}/${T.teams.length}</span></div><div class="leader-list">${alive.slice(0, 10).map((id) => { const t = getTeam(id); return `<div class="leader">${badge(t, 'sm')}<span class="who"><b>${esc(t.name)}</b><small>OVR ${t.ovr}</small></span></div>`; }).join('')}${alive.length > 10 ? `<p class="muted" style="font-size:12px;margin:4px 0 0">+${alive.length - 10} more</p>` : ''}</div></section>`;
  }

  function groupTableHTML(T, st, gi, compact) {
    const tbl = E.groupTable(T, st.id, gi);
    const adv = st.advance || 0;
    const f8 = T.format === 'major';
    return `<div class="table-wrap"><table class="st"><thead><tr><th>#</th><th class="l">Team</th><th>P</th>${compact ? '' : '<th>W</th><th>L</th>'}<th title="Game difference">GD</th>${compact ? '' : '<th title="Goal difference">+/-</th>'}<th title="Series wins">${compact ? 'W' : 'Pts'}</th></tr></thead><tbody>
      ${tbl.map((r, i) => { const t = getTeam(r.id); const q = f8 ? (i === 0 ? 'q' : i === 1 ? 'q2' : '') : i < adv ? 'q' : ''; const hl = T.managed === r.id || (state.ui.filter && t.name.toLowerCase().includes(state.ui.filter.toLowerCase())) ? 'hl' : ''; return `<tr class="${q} ${hl}"><td class="pos">${i + 1}</td><td class="l"><div class="tcell">${badge(t, 'sm')}<span>${esc(compact ? t.name : t.name)}</span></div></td><td>${r.p}</td>${compact ? '' : `<td>${r.w}</td><td>${r.l}</td>`}<td>${r.gd > 0 ? '+' : ''}${r.gd}</td>${compact ? '' : `<td>${r.goalD > 0 ? '+' : ''}${r.goalD}</td>`}<td><b>${compact ? r.w : r.w * 3}</b></td></tr>`; }).join('')}
    </tbody></table></div>`;
  }
  function swissTableHTML(T, st, limit) {
    const list = E.swissStandings(st);
    return `<div class="table-wrap"><table class="st"><thead><tr><th>#</th><th class="l">Team</th><th>W-L</th><th>GD</th><th></th></tr></thead><tbody>
      ${list.slice(0, limit || list.length).map((id, i) => { const r = st.records[id]; const t = getTeam(id); const status = r.w >= st.target ? '<span class="pill good">Q</span>' : r.l >= st.target ? '<span class="pill bad">OUT</span>' : ''; return `<tr class="${r.w >= st.target ? 'q' : r.l >= st.target ? 'out' : ''} ${T.managed === id ? 'hl' : ''}"><td class="pos">${i + 1}</td><td class="l"><div class="tcell">${badge(t, 'sm')}<span>${esc(t.name)}</span></div></td><td>${r.w}-${r.l}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td>${status}</td></tr>`; }).join('')}
    </tbody></table></div>`;
  }

  /* the team run card: when the filter narrows the field to one team, its whole tournament at a glance */
  function roundLabel(T, m) {
    const st = T.stages.find((x) => x.id === m.stage); if (!st) return '';
    const r = st.rounds && st.rounds.find((x) => x.ids.includes(m.id));
    return r ? r.name : st.name;
  }
  function favStripHTML(T) {
    const fs = new Set(favs().map((n) => String(n).toLowerCase()));
    if (!fs.size) return '';
    const mine = (T.teams || []).filter((id) => fs.has(String(getTeam(id).name).toLowerCase()));
    if (!mine.length) return '';
    return `<div class="fav-strip"><span class="fav-strip-h">★ Your teams</span>${mine.map((id) => { const t = getTeam(id), st = T.champion === id ? ['win', '🏆 Champions'] : (T.eliminated || {})[id] ? ['out', 'Out'] : ['in', 'Still in']; return `<button class="fav-chip" data-action="trun-pick" data-v="${esc(t.name)}">${badge(t)}<b>${esc(t.name)}</b><small class="trun-st ${st[0]}">${st[1]}</small></button>`; }).join('')}</div>`;
  }
  function teamRunHTML(T, filter) {
    if (!filter) return favStripHTML(T);
    const hits = (T.teams || []).filter((id) => getTeam(id).name.toLowerCase().includes(filter));
    const id = hits.length === 1 ? hits[0] : hits.find((x) => getTeam(x).name.toLowerCase() === filter);
    if (!id) return hits.length > 1 && hits.length <= 8 ? `<div class="trun-pick"><span class="muted">Which team?</span>${hits.map((x) => `<button class="pill" data-action="trun-pick" data-v="${esc(getTeam(x).name)}">${esc(getTeam(x).name)}</button>`).join('')}</div>` : '';
    const t = getTeam(id), ms = T.order.map((x) => T.matches[x]).filter((m) => m.a === id || m.b === id);
    const done = ms.filter((m) => m.result && !m.result.bye), next = ms.find((m) => !m.result && m.a && m.b && m.a !== 'BYE' && m.b !== 'BYE');
    const lost = done.find((m) => m.result.loser === id && (T.eliminated || {})[id]);
    const status = T.champion === id ? '<b class="trun-st win">🏆 Champions</b>' : (T.eliminated || {})[id] ? `<b class="trun-st out">Out${lost ? ` in the ${esc(roundLabel(T, lost))}` : ''}</b>` : '<b class="trun-st in">Still in</b>';
    const chips = done.map((m) => { const me = m.a === id, w = m.result.winner === id, opp = getTeam(me ? m.b : m.a); return `<button class="trun-c ${w ? 'w' : 'l'}" data-action="feature" data-id="${esc(m.id)}" title="${esc(roundLabel(T, m))}"><small>${esc(roundLabel(T, m))}</small><span>${w ? 'W' : 'L'} ${me ? m.result.sa : m.result.sb}–${me ? m.result.sb : m.result.sa}</span><em>${esc(opp.tag || opp.name)}</em></button>`; }).join('');
    const nx = next ? (() => { const opp = getTeam(next.a === id ? next.b : next.a); return `<button class="btn sm primary" data-action="feature" data-id="${esc(next.id)}">Next: ${esc(roundLabel(T, next))} vs ${esc(opp.name)}</button>`; })() : '';
    return `<div class="trun">${badge(t)}<div class="trun-h"><b>${esc(t.name)}</b>${status}<span class="muted">OVR ${t.ovr} · ${done.filter((m) => m.result.winner === id).length}–${done.filter((m) => m.result.winner !== id).length} in series</span></div>${nx}<div class="trun-list">${chips || '<span class="muted">No series played yet.</span>'}</div></div>`;
  }
  function stageTile(T) {
    const st = T.stages.find((s) => s.id === state.ui.stageTab);
    const filter = state.ui.filter.toLowerCase();
    const matchFilter = (m) => !filter || [m.a, m.b].some((id) => id && id !== 'BYE' && getTeam(id).name.toLowerCase().includes(filter));
    let head = `<div class="tile-head"><div class="tabs">${T.stages.map((s) => `<button class="${s.id === st.id ? 'active' : ''}" data-action="stage-tab" data-v="${s.id}">${esc(s.name)}</button>`).join('')}</div>
      <div class="toolbar"><div class="search"><input class="input" id="teamFilter" placeholder="Filter by team" value="${esc(state.ui.filter)}" aria-label="Filter by team" list="teamFilterList" autocomplete="off" /><datalist id="teamFilterList">${(T.teams || []).map((id) => `<option value="${esc(getTeam(id).name)}">`).join('')}</datalist></div>${st.groups && st.type !== 'league' ? `<button class="btn sm" data-action="toggle-groups">${state.ui.hideGroups ? 'Show groups' : 'Hide groups'}</button>` : ''}</div></div>`;
    head += teamRunHTML(T, filter);
    let body = '';
    if (st.type === 'groups' || st.type === 'league') {
      if (!state.ui.hideGroups) {
        body += st.type === 'league' ? `<div class="table-card">${groupTableHTML(T, st, 0)}</div>` : `<div class="tables-grid">${st.groups.map((g, gi) => `<div class="table-card"><h4>${esc(g.name)}</h4>${groupTableHTML(T, st, gi, true)}</div>`).join('')}</div>`;
      }
      const ms = T.order.map((id) => T.matches[id]).filter((m) => m.stage === st.id && matchFilter(m));
      const played = ms.filter((m) => m.result).length;
      const days = [...new Set(ms.map((m) => m.day))].sort((a, b) => a - b);
      body += `<div class="tile-head" style="margin-top:18px"><h3>${st.type === 'league' ? 'Fixtures' : 'Group fixtures'}</h3><span class="muted" style="font-size:13px">${played}/${ms.length} played</span></div>`;
      body += days.map((d) => `<div class="b-section-title">Matchday ${d + 1}</div><div class="fixtures-grid">${ms.filter((m) => m.day === d).map((m) => fixtureCard(T, m)).join('')}</div>`).join('');
    } else if (st.type === 'swiss') {
      body += `<div class="table-card">${swissTableHTML(T, st)}</div>`;
      body += st.rounds.slice().reverse().map((r) => `<div class="b-section-title">${esc(r.name)}</div><div class="fixtures-grid">${r.ids.map((id) => T.matches[id]).filter(matchFilter).map((m) => fixtureCard(T, m)).join('')}</div>`).join('');
    } else {
      if (filter) {
        const ms = T.order.map((id) => T.matches[id]).filter((m) => m.stage === st.id && matchFilter(m));
        body += `<div class="fixtures-grid">${ms.map((m) => fixtureCard(T, m)).join('') || '<p class="muted">No matches for this team in this stage.</p>'}</div>`;
      } else body += bracketView(T, st, {});
    }
    return head + body;
  }

  /* ---------------- Match centre & live playback ---------------- */
  function matchCentreTile(T, m) {
    if (!m) {
      return `<section class="tile mc"><div class="empty-state">No playable series right now.</div></section>`;
    }
    const isLive = live && live.mid === m.id, rw = isLive && live.rewatch;
    const A = rw ? live.teams.a : getTeam(m.a), B = rw ? live.teams.b : getTeam(m.b);
    const res = m.result && !m.result.bye ? m.result : null;
    const mode = state.settings.mode;
    const scoreA = isLive ? live.sa : res ? res.sa : 0, scoreB = isLive ? live.sb : res ? res.sb : 0;
    const pips = (isLive ? live.res.games.slice(0, live.gi + 1) : res ? res.games : []).map((g, i) => {
      const cur = isLive && i === live.gi;
      const done = !cur;
      const cls = cur ? 'live' : g.ga > g.gb ? 'a' : 'b';
      return `<span class="game-pip ${cls}">G${i + 1} ${done ? g.ga + '-' + g.gb + (g.ot ? ' OT' : '') : live.rewatch ? 'now' : 'live'}</span>`;
    }).join('');
    const mine = T.managed && (m.a === T.managed || m.b === T.managed);
    return `<section class="tile mc" id="matchCentre">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <span class="mc-label">${esc(m.label)} · Bo${m.bo}</span>
        ${window.RLStadiums ? `<button class="btn sm mc-maps" data-action="maps" data-v="${esc(mapSeason(T))}" title="This season's map rotation">Maps ${esc(String(mapSeason(T)))}</button>` : ''}
        <div class="seg" aria-label="Viewer mode">${[['commentary', 'Commentary only'], ['highlights', 'Highlights only'], ['extended', 'Extended']].map(([k, v]) => `<button class="${mode === k ? 'active' : ''}" data-action="view-mode" data-v="${k}">${v}</button>`).join('')}</div>
      </div>
      <div class="scoreboard">
        <div class="sb-team blue" style="--tc:${esc(A.color || '#2f8cff')}">${badge(A, 'lg')}<span class="nm">${esc(A.name)}</span><span class="rt">OVR ${A.ovr} ${flagsOf(A)}</span></div>
        <div class="sb-mid"><div class="sb-score"><span id="scA">${scoreA}</span><span class="dash">-</span><span id="scB">${scoreB}</span></div><div class="sb-sub" id="sbSub">${isLive ? (rw ? 'REWATCH · G' : 'GAME ') + (live.gi + 1) : res ? 'FINAL' : 'SERIES'}</div></div>
        <div class="sb-team orange" style="--tc:${esc(B.color || '#ff8a1f')}">${badge(B, 'lg')}<span class="nm">${esc(B.name)}</span><span class="rt">OVR ${B.ovr} ${flagsOf(B)}</span></div>
      </div>
      <div class="game-pips" id="pips">${pips}</div>
      ${isLive ? `
        <div class="live-bar"><span class="clock" id="clock">5:00</span><span class="mono muted" id="gameScore" style="font-size:13px"></span></div>
        <div class="commentary" id="commentary">Kick-off!</div>
        <div class="pitch-wrap ${mode === 'commentary' ? 'hidden' : ''} ${live.full ? 'fs-fill' : ''}" id="pitchWrap"><canvas id="pitch" width="1100" height="820" aria-label="Top-down live view of the pitch"></canvas><div class="pitch-overlay" id="pitchOverlay"></div>${window.RLScorebug ? window.RLScorebug.html({ esc, bo: m.bo, lines: window.RLScorebug.lines(T, m, E.FORMATS[T.format].name), A: Object.assign({ tag: bugTag(A), badge: badge(A), players: A.players.slice(0, 3).map((p) => p.name) }, styleTags(A)), B: Object.assign({ tag: bugTag(B), badge: badge(B), players: B.players.slice(0, 3).map((p) => p.name) }, styleTags(B)), tile: bugTile(T) }) : ''}${fsControls()}${rw ? rwTimeline(true) : ''}</div>
        ${rw ? rwTimeline() : ''}${mode === 'commentary' ? '' : viewBar()}
        <div class="live-bar">
          <button class="btn sm" data-action="live-pause">${live.playing ? 'Pause' : 'Resume'}</button>
          <div class="seg" aria-label="Playback speed">${SPEEDS.map((s) => `<button class="${live.speed === s ? 'active' : ''}" data-action="live-speed" data-v="${s}">${s}×</button>`).join('')}</div>
          ${rw ? `<div class="seg" aria-label="Game">${live.res.games.map((g, i) => `<button class="${i === live.gi ? 'active' : ''}" data-action="rw-game" data-v="${i}">G${i + 1}</button>`).join('')}</div><button class="btn sm" data-action="live-reveal">Stop rewatching</button>` : `<button class="btn sm" data-action="live-skip-game">Skip game</button>
          <button class="btn sm orange" data-action="live-reveal">Reveal result <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button>`}
        </div>
        <p class="live-keys" aria-hidden="true">${rw ? '<kbd>←</kbd> <kbd>→</kbd> 10 seconds · <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> goals · ' : ''}<kbd>Space</kbd> pause · <kbd>1</kbd>–<kbd>${SPEEDS.length}</kbd> speed · <kbd>N</kbd> skip game · <kbd>R</kbd> reveal · <kbd>?</kbd> all shortcuts</p>
        <div class="feed" id="feed"></div>`
      : res ? `
        <div class="result-line">${esc(getTeam(res.winner).name)} win ${Math.max(res.sa, res.sb)}-${Math.min(res.sa, res.sb)}${res.upset ? ' · <b style="color:var(--orange)">UPSET</b>' : ''}</div>
        ${gameSummary(res, A, B, m.bo)}
        <div class="live-bar">${canRewatch(m) ? `<button class="btn${E.readyMatches(T).length ? '' : ' primary'}" data-action="rewatch" data-id="${esc(m.id)}"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> Rewatch series</button>` : ''}${nextMatchButton(T)}</div>${canRewatch(m) ? `<p class="muted rw-note" id="rwNote">${esc(rwNote(m.result))}</p>` : ''}`
      : `
        <div class="result-line">${mine ? 'Your team is up next. Pick a playstyle, then play the series.' : 'Watch it live with commentary and a top-down pitch, or simulate instantly.'}</div>
        <div class="live-bar"><button class="btn primary" data-action="play-live" data-id="${esc(m.id)}"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> Play this series</button><button class="btn" data-action="sim-one" data-id="${esc(m.id)}">Quick sim</button></div>`}
      ${isLive ? '' : '<div class="evc" id="mcCars"></div>'}
    </section>`;
  }
  /** The event's own tile (its logo, or its name) where a broadcast puts its partner's. */
  const bugTile = (T) => { const th = themeOf(T.theme); if (!th) return null; if (th.logo) return { logo: th.logo }; const n = window.RLScorebug.eventName(T.title || th.name || '').split(' · ')[0].trim(), w = n.split(' '); return n ? { a: w.length > 1 ? w.slice(0, -1).join(' ') : n, b: w.length > 1 ? w[w.length - 1] : '' } : null; };
  /** The player the overlay is about: the ball cam's own, else whoever is on the ball - not swapped back and forth. */
  function overlayFocus() {
    const pt = live.pitch, v = live.view && use3d() ? live.view : null, b = pt.ball; if (!b) return null;
    if (v && v.focus && (state.settings.cam === 'ballcam')) return v.focus;
    const now = performance.now(), F = live.ovF, d = (k) => Math.hypot(k.x - b.x, k.y - b.y, (k.z || 0) - (b.z || 0)), near = pt.cars.filter((k) => !(k.dead > 0)).sort((x, y) => d(x) - d(y))[0];
    if (!near) return F ? F.k : null;
    if (!F || !pt.cars.includes(F.k) || (near !== F.k && ((now - F.at > 1400 && d(near) < d(F.k) * 0.7) || (F.k.dead > 0 && now - F.at > 600)))) live.ovF = { k: near, at: now };
    return live.ovF.k;
  }
  function tickOverlay(p, hide) {
    const ov = document.getElementById('matchOv'); if (!ov || !live.pitch || !live.pitch.cars) return;
    const m = state.T.matches[live.mid], of = (s) => live.pitch.cars.filter((k) => k.side === s), k = overlayFocus(); let on = null;
    if (k) { const tm = getTeam(k.side === 'A' ? m.a : m.b), i = of(k.side).indexOf(k), pl = tm.players.find((x) => x.name === k.name) || tm.players[i] || {}, P = window.RL_PHOTOS || {};
      on = { side: k.side, i, name: k.name, photo: P[pl.name + '|' + (pl.country || '')] || (state.T.career && window.RLCareer.photoByName ? window.RLCareer.photoByName(pl.name, pl.country) : null), badge: badge(tm), stats: p.pstats.find((x) => x.side === k.side && x.name === k.name), style: pl.name ? window.RLStats.styleName(pl) : '' }; }
    const b = (x) => ({ boost: x.boost, dead: x.dead > 0 });
    window.RLScorebug.players(ov, { A: of('A').map(b), B: of('B').map(b), on, hide });
  }
  const styleTags = (t) => { const ps = t.players.slice(0, 3); return { icons: ps.map((p) => window.RLStats.ICON[window.RLStats.of(p).style]), styles: ps.map((p) => window.RLStats.STYLES[window.RLStats.of(p).style].n) }; };
  const bugTag = (t) => String(t.tag && t.tag.length > 1 && t.tag.length <= 5 && !t.nation ? t.tag : String(t.name || '').replace(/^Team /, '').split(' ')[0]).slice(0, 9);
  /** The scoreboard over the pitch (js/scorebug.js): a goal counts once the ball is in, and replays have the picture to themselves. */
  function tickBug(g) {
    { const c = live.full && document.getElementById('fsCtl'); if (c && c.dataset.sig !== ctlSig()) { const on = c.classList.contains('on'); c.outerHTML = fsControls(); document.getElementById('fsCtl').classList.toggle('on', on); } }
    const el = document.getElementById('scoreBug'); if (!el || !g || !window.RLScorebug) return;
    const p = partialGame(g, live.t), late = live.flashSide && live.pitch && live.pitch.pendingGoal, ot = live.t > 300 || !!live.otAnnounced;
    window.RLScorebug.update(el, { ga: p.ga - (late && live.flashSide === 'A' ? 1 : 0), gb: p.gb - (late && live.flashSide === 'B' ? 1 : 0), sa: live.sa, sb: live.sb, ot,
      clock: ot ? fmtClock(Math.max(0, live.t - 300), true) : fmtClock(300 - live.t), hide: !!(live.view && use3d() && live.view.replaying()) });
    tickOverlay(p, !!(live.view && use3d() && live.view.replaying()));
  }
  /** 2D / 3D switch, camera and replays for the live viewer. */
  function viewBar() {
    const has3d = !!(window.RLPitch3D && window.RLPitch3D.supported());
    if (!has3d) return '';
    const v3 = state.settings.view !== '2d';
    const cams = window.RLPitch3D.CAMS;
    return `<div class="live-bar view-bar"><div class="seg" aria-label="View"><button class="${v3 ? '' : 'active'}" data-action="live-view" data-v="2d">2D</button><button class="${v3 ? 'active' : ''}" data-action="live-view" data-v="3d">3D</button></div>
      ${v3 ? `<div class="seg" aria-label="Camera">${cams.map(([k, l]) => `<button class="${(state.settings.cam || 'auto') === k ? 'active' : ''}" data-action="live-cam" data-v="${k}">${l}</button>`).join('')}</div>
      <button class="btn sm ${state.settings.replays !== false ? 'on' : ''}" data-action="live-replays" aria-pressed="${state.settings.replays !== false}">Goal replays: ${state.settings.replays !== false ? 'on' : 'off'}</button><button class="btn sm" data-action="decals">Decals</button>` : ''}
      ${window.RLPhysPitch && window.RLPhysPitch.available() && !(live && live.rewatch) ? `<button class="btn sm ${state.settings.physics !== false ? 'on' : ''}" data-action="live-physics" aria-pressed="${state.settings.physics !== false}" title="Real physics: the game is played out by bots on Rocket League's physics engine and decides the result. Scripted: the match engine decides and the pitch acts it out. Applies from the next series.">${live && live.phys ? 'Real physics' : 'Scripted play'} (next series: ${state.settings.physics !== false ? 'physics' : 'scripted'})</button>` : ''}
      <button class="btn sm" data-action="live-fullscreen" title="Full screen (F)">⛶ Full screen</button></div>`;
  }
  const use3d = () => state.settings.view !== '2d' && !!(window.RLPitch3D && window.RLPitch3D.supported()) && !(live && live.no3d);
  /** The live pitch on its own in full screen (the 3D view then fills the screen and draws the score itself). */
  function pitchFullscreen() { if (live) setFull(!live.full); }
  /* Full screen is the pitch filling the page (.fs-fill), so it works where the browser has no real full screen for page
     elements (every iPhone, embedded pages); real full screen is asked for on top, on the whole document, so it
     survives the page being redrawn. A phone held upright gets the match turned on its side (css). */
  const fsNow = () => document.fullscreenElement || document.webkitFullscreenElement;
  function setFull(on) {
    if (!live) return;
    live.full = !!on; syncFull();
    const d = document.documentElement, ask = d.requestFullscreen || d.webkitRequestFullscreen;
    if (on && !fsNow() && ask) {
      const turn = () => { try { const o = screen.orientation; if (o && o.lock && matchMedia('(pointer: coarse)').matches) o.lock('landscape').catch(() => {}); } catch (e) { /* not on this device */ } };
      try { const r = ask.call(d, { navigationUI: 'hide' }); live.fsReal = true; if (r && r.then) r.then(turn, () => { if (live) live.fsReal = false; }); else turn(); } catch (e) { live.fsReal = false; }
    }
    if (on) wakeCtl();
  }
  /** Full screen is as large as what can really be seen: less than the page where browser bars or a frame take some of it. */
  function sizeFull() {
    const h = document.documentElement; if (!h.classList.contains('fs-on')) { h.classList.remove('fs-turn'); return; }
    const V = window.visualViewport, far = Math.max(screen.width || 1e4, screen.height || 1e4), z = V && V.scale > 0 ? V.scale : 1;
    const W = Math.floor(Math.min(window.innerWidth, h.clientWidth || 1e4, V ? V.width * z + 1 : 1e4, far)), H = Math.floor(Math.min(window.innerHeight, V ? V.height * z + 1 : 1e4, far));
    h.style.setProperty('--fsw', W + 'px'); h.style.setProperty('--fsh', H + 'px'); h.classList.toggle('fs-turn', H > W && matchMedia('(pointer: coarse)').matches);
    if (live && live.view && live.view.wrap) live.view.resize();
  }
  { let t = 0; const again = () => { sizeFull(); clearTimeout(t); t = setTimeout(sizeFull, 350); }; ['resize', 'orientationchange'].forEach((ev) => window.addEventListener(ev, again)); if (window.visualViewport) window.visualViewport.addEventListener('resize', again); }
  /** The page follows live.full: after a redraw, and when the match is over or the pitch is gone. */
  function syncFull() {
    const w = document.getElementById('pitchWrap'), on = !!(live && live.full && w && !w.classList.contains('hidden')), h = document.documentElement;
    if (w) w.classList.toggle('fs-fill', on);
    if (h.classList.contains('fs-on') && !on && fsNow()) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* already out */ } }
    h.classList.toggle('fs-on', on); sizeFull();
    if (live && live.view && live.view.wrap === w && w) live.view.resize();
  }
  /** The buttons over a full-screen match: shown on a tap or a mouse move, gone again after a moment. */
  let ctlT = 0;
  function wakeCtl() { const c = document.getElementById('fsCtl'); if (!c) return; c.classList.add('on'); clearTimeout(ctlT); ctlT = setTimeout(() => { const x = document.getElementById('fsCtl'); if (x) x.classList.remove('on'); }, 3200); }
  const ctlSig = () => [live.playing, live.speed, state.settings.cam, use3d()].join();
  function fsControls() {
    const next = SPEEDS[(SPEEDS.indexOf(live.speed) + 1) % SPEEDS.length], cams = window.RLPitch3D ? window.RLPitch3D.CAMS.map((x) => x[0]) : [], cam = cams[(cams.indexOf(state.settings.cam || 'auto') + 1) % (cams.length || 1)];
    return `<div class="fs-ctl${live.full ? ' on' : ''}" id="fsCtl" data-sig="${ctlSig()}"><button data-action="fs-tap" data-v="live-pause" aria-label="${live.playing ? 'Pause' : 'Resume'}">${live.playing ? '❚❚' : '▶'}</button><button data-action="fs-tap" data-v="live-speed" data-to="${next}" aria-label="Speed: ${live.speed} times. Change">${live.speed}×</button>${use3d() && cam ? `<button data-action="fs-tap" data-v="live-cam" data-to="${cam}" aria-label="Next camera">Cam</button>` : ''}<button data-action="live-fullscreen" aria-label="Leave full screen">✕</button></div>`;
  }
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((ev) => document.addEventListener(ev, () => { if (!fsNow() && live && live.full && live.fsReal) { live.fsReal = false; live.full = false; syncFull(); } }));
  ['pointerdown', 'pointermove'].forEach((ev) => document.addEventListener(ev, (e) => { if (live && live.full && (ev === 'pointerdown' || e.pointerType === 'mouse')) wakeCtl(); }, { passive: true }));
  function nextMatchButton(T) {
    const r = E.readyMatches(T);
    if (T.archived) return '';
    if (!r.length) return T.champion ? `<button class="btn primary" data-action="show-champion"><svg class="ic ic-trophy" aria-hidden="true"><use href="#i-trophy"></use></svg> View champion</button>` : '';
    return `<button class="btn primary" data-action="feature-next">Next series <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button>`;
  }
  function gameSummary(res, A, B, bo) {
    return `<div class="feed" style="max-height:260px">${res.games.map((g, i) => {
      const goals = g.events.filter((e) => e.type === 'goal');
      return `<div class="ev"><span class="t">G${i + 1}</span><span><b>${g.ga}-${g.gb}${g.ot ? ' (OT ' + fmtClock(g.otTime, true) + ')' : ''}</b>${bo && stadiumOf(i, bo) ? ` <small class="g-place">${esc(stadiumOf(i, bo).name)}</small>` : ''} — ${goals.map((e) => `<span style="color:${e.side === 'A' ? 'var(--team-a)' : 'var(--team-b)'}">${esc(e.scorer)}</span>`).join(', ') || 'no goals'}</span></div>`;
    }).join('')}</div>`;
  }
  const fmtClock = (sec, ot) => { const s = Math.max(0, Math.round(sec)); return (ot ? '+' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  function startLive(mid) {
    const T = state.T;
    const m = T.matches[mid];
    if (!E.isReady(m)) return;
    stopLive();
    const res = E.simSeries(T, m, getTeam);
    // a watched series is played for real (RocketSim physics, bots on controller inputs) unless the result was set in the
    // match editor or the format is overtime-only; the engine's series is then only a fallback
    const phys = state.settings.physics !== false && window.RLPhysPitch && window.RLPhysPitch.available() && !(T.overrides[mid] && T.overrides[mid].winner) && T.settings.matchType !== 'ot';
    if (phys) res.games = [window.RLPhysPitch.newGameRecord(getTeam(m.a), getTeam(m.b))];
    live = { phys, mid, res, gi: 0, t: 0, sa: 0, sb: 0, playing: true, speed: state.settings.speed, ei: 0, last: 0, pauseUntil: performance.now() + 2000, cdStart: performance.now() + 300, cdEnd: performance.now() + 2000, kickAt: 0, pitch: null, needKick: false, goalFlash: 0, done: false, feed: [{ t: 0, txt: `Game 1 — kickoff${stadiumOf(0, m.bo) ? ' at ' + stadiumOf(0, m.bo).name : ''}!` }] };
    T.featured = mid;
    render();
  }
  /* the browser tab shows the live series score while a match plays, so it can be followed from another tab */
  let baseTitle = 'RL Esports Simulator', liveTitleTimer = null;
  function liveTitle() {
    clearInterval(liveTitleTimer); liveTitleTimer = null;
    if (!live || !state.T) return;
    const tick = () => { if (!live || !state.T) { clearInterval(liveTitleTimer); liveTitleTimer = null; document.title = baseTitle; return; } const m = state.T.matches[live.mid]; if (!m) return; const ta = getTeam(m.a) || {}, tb = getTeam(m.b) || {}; document.title = `● ${ta.tag || ta.name} ${live.sa}–${live.sb} ${tb.tag || tb.name} · ${baseTitle}`; };
    tick(); liveTitleTimer = setInterval(tick, 1000);
  }
  /* ---------------- rewatching a series (js/rewatch.js) ---------------- */
  const newUid = () => Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  const recKey = (T, mid) => (T.uid || (T.uid = newUid())) + '|' + mid;
  const canRewatch = (m) => !!(window.RLRewatch && m && m.result && !m.result.bye && m.result.games && m.result.games.length);
  /** Watch a finished series: exactly as it was when it had been watched live, else played out to the recorded result. */
  async function startRewatch(mid) {
    const T = state.T, m = T && T.matches[mid]; if (!canRewatch(m)) return;
    if (live) { toast('Finish or leave the series that is on first.'); return; }
    if (state.view !== 'tournament') go('tournament');
    const res = m.result, phys = state.settings.physics !== false && window.RLPhysPitch && window.RLPhysPitch.available();
    const rec = window.RLRewatch && window.RLPhysPitch ? await window.RLRewatch.find(recKey(T, mid), res) : null, exact = !!(rec && !rec.made); if (live || state.T !== T) return; // (a recording needs no physics to be shown)
    // the line-ups that played (a career club may have other players by now)
    const team = (id, side) => { const t = getTeam(id), ps = res.games[0].pstats.filter((p) => p.side === side); return Object.assign({}, t, { players: ps.map((p) => t.players.find((q) => q.name === p.name) || { name: p.name, rating: t.ovr || 80, flag: '' }) }); };
    const copy = (g) => Object.assign({}, g, { phys: false, want: g.events, events: g.events.filter((e) => exact || !phys || e.type === 'goal').map((e) => Object.assign({}, e)) });
    const at = performance.now(), place = stadiumOf(0, m.bo);
    live = { rewatch: true, exact, made: !exact && phys, script: rec && rec.script ? { say: Object.assign({}, rec.script.say), color: rec.script.color.slice() } : null, replaysScript: !!(rec && rec.script), teams: { a: team(m.a, 'A'), b: team(m.b, 'B') }, rec, phys: false, mid, res: Object.assign({}, res, { games: res.games.map(copy) }), gi: 0, t: 0, sa: 0, sb: 0, playing: true, speed: state.settings.speed, ei: 0, last: 0, pauseUntil: at + 2000, cdStart: at + 300, cdEnd: at + 2000, kickAt: 0, pitch: null, needKick: false, goalFlash: 0, done: false, feed: [{ t: 0, txt: `Rewatch · Game 1${place ? ' at ' + place.name : ''}` }] };
    T.featured = mid; render();
    const c = document.getElementById('matchCentre'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  /** Where the pictures of a rewatch come from, in a line. */
  const rwNote = (res) => { const k = window.RLRewatch.kind(res); return k === 'live' ? 'Recorded: the rewatch is the match exactly as you saw it.' : k === 'made' ? 'Simulated, and played out on the pitch before: the rewatch shows that same match.' : res.games.some((g) => g.phys) ? 'Watched live, but there is no recording of it here: the bots play it out to the same result.' : 'Simulated, so there are no pictures yet: the bots play out this exact match (score, scorers, assists, saves and demos), and from then on it stays that way.'; };
  /** Scenes made for a simulated series are kept, so that the match is the same from now on. */
  function keepMade() { const P = live && live.rewatch && live.pitch; if (!P || !P.made || !P.fresh) return; const T = state.T, key = recKey(T, live.mid), res = T.matches[live.mid].result, script = live.script; P.made(res, script).then((r) => { if (r) window.RLRewatch.store(key, r); }).catch(() => {}); }
  /* ---------------- the timeline of a rewatch: any moment of the series, with every goal marked ---------------- */
  const RW_LEAD = 7; // a goal is shown from its build-up on
  const gameEnd = (g) => (g.ot ? 300 + g.otTime : 300), clockAt = (t) => (t > 300 ? fmtClock(t - 300, true) : fmtClock(300 - t));
  const goalsOf = (g) => g.events.filter((e) => e.type === 'goal');
  /** where to start watching a goal: its build-up, but not before the kickoff that came before it */
  function goalLead(g, k) { const l = goalsOf(g), e = l[k], from = Math.max(k ? l[k - 1].t + 0.1 : 0, e.t > 300 ? 300 : 0); return Math.max(from, e.t - RW_LEAD); }
  /** To clock time t of game gi. o.scrub: the handle is being dragged (only the picture moves). */
  function rwSeek(gi, t, o) {
    if (!live || !live.rewatch || live.playingOut) return; const g = live.res.games[gi]; if (!g) return; const at = performance.now(), same = gi === live.gi, m = state.T.matches[live.mid], A = getTeam(m.a), B = getTeam(m.b), P = live.pitch;
    t = Math.max(0, Math.min(gameEnd(g) - 1, t)); if (t < 0.5 && !(o && o.scrub) && !same) { rewatchGame(gi); return; }
    const before = live.res.games.slice(0, gi), past = g.events.filter((e) => e.t <= t);
    Object.assign(live, { gi, t, ei: past.length, sa: before.filter((x) => x.ga > x.gb).length, sb: before.filter((x) => x.gb > x.ga).length, otAnnounced: !!g.ot && t >= 300, needKick: false, flashSide: null, goalFlash: 0, kickAt: 0, pauseUntil: at + 250, cdStart: 0, cdEnd: 0, comm: null, waitAt: 0 });
    if (P) { if (P.seek) P.seek(gi, t); else if (same) P.kickoff(); else P.newGame(); } if (live.view) live.view.cut();
    const ov = $('#pitchOverlay'); if (ov) ov.innerHTML = '';
    if (o && o.scrub && same) { live.scrubAt = performance.now(); tickTimeline(true); return; }
    rwFeed(past, A, B); if (same) { renderFeed(); statsThrottle = 0; refreshLiveStats(); tickTimeline(true); } else render();
    const c = $('#commentary'); if (c) c.textContent = past.length ? live.feed[0].txt : `Game ${gi + 1}, ${clockAt(t)} on the clock`;
  }
  /** the list of what has happened, as it would stand at this moment */
  function rwFeed(past, A, B) { live.feed = [{ t: 0, txt: `Rewatch · Game ${live.gi + 1}` }]; if (live.otAnnounced) past = past.concat([{ ot: true, t: 300 }]).sort((x, y) => x.t - y.t); past.forEach((e) => live.feed.unshift(e.ot && !e.type ? { t: 300, txt: 'OVERTIME! Next goal wins.' } : { t: e.t, txt: liveLine(e, A, B), goal: e.type === 'goal', side: e.side })); }
  /** back or on by s seconds, over the end of a game into the next one */
  function rwSkip(s) { if (!live || !live.rewatch) return; const G = live.res.games, end = gameEnd(G[live.gi]); let t = live.t + s, i = live.gi; if (t < 0 && i > 0 && live.t < 2) { i--; t = gameEnd(G[i]) + s; } else if (t >= end - 1 && i < G.length - 1) { i++; t = 0; } rwSeek(i, t); }
  /** to the goal before (-1) or after (1) */
  function rwGoal(d) {
    if (!live || !live.rewatch) return; const G = live.res.games, all = G.flatMap((g, i) => goalsOf(g).map((e, k) => [i, goalLead(g, k)])), now = (x) => (x[0] - live.gi) * 1e4 + x[1] - live.t;
    const x = d > 0 ? all.find((q) => now(q) > 0.5) : all.filter((q) => now(q) < -2).pop(); if (x) rwSeek(x[0], x[1]); else toast(d > 0 ? 'That was the last goal of the series.' : 'This is before the first goal of the series.');
  }
  function rwTimeline(fs) {
    const g = live.res.games[live.gi], end = gameEnd(g), l = goalsOf(g), pct = (t) => (t / end * 100).toFixed(2) + '%', ic = (n, f) => (window.RLIcon ? window.RLIcon(n) : f);
    const mark = (e, k) => `<button type="button" class="rwt-goal ${e.side === 'A' ? 'a' : 'b'}" style="left:${pct(e.t)}" data-action="rw-goal" data-v="${k}" aria-label="Goal ${k + 1}: ${esc(e.scorer)}, ${e.score[0]} to ${e.score[1]}, ${clockAt(e.t)} on the clock"><i></i><span><b>${esc(e.scorer)}</b> ${e.score[0]}-${e.score[1]} · ${clockAt(e.t)}</span></button>`;
    return `<div class="rwt${fs ? ' rwt-fs' : ''}" data-rwt role="group" aria-label="Timeline of game ${live.gi + 1}" style="--ta:${(window.RLTeamColors && window.RLTeamColors.A) || '#1f8bff'};--tb:${(window.RLTeamColors && window.RLTeamColors.B) || '#ff7a1a'}">
      <div class="rwt-top"><button type="button" class="btn sm" data-action="rw-prev" title="Previous goal (Shift + ←)">${ic('left', '‹')} Goal</button><button type="button" class="btn sm" data-action="rw-skip" data-v="-10" aria-label="Back 10 seconds" title="Back 10 seconds (←)">−10 s</button><b class="rwt-now" aria-live="off"></b><button type="button" class="btn sm" data-action="rw-skip" data-v="10" aria-label="On 10 seconds" title="On 10 seconds (→)">+10 s</button><button type="button" class="btn sm" data-action="rw-next" title="Next goal (Shift + →)">Goal ${ic('right', '›')}</button></div>
      <div class="rwt-track" role="slider" tabindex="0" aria-label="Moment of the game" aria-valuemin="0" aria-valuemax="${Math.round(end)}"><div class="rwt-bar"><span class="rwt-todo"></span><i class="rwt-fill"></i>${g.ot ? `<em class="rwt-ot" style="left:${pct(300)}" title="Overtime"></em>` : ''}</div>${l.map(mark).join('')}<i class="rwt-knob"></i><span class="rwt-tip" hidden></span></div>
      ${fs ? '' : `<div class="rwt-list">${l.map((e, k) => `<button type="button" class="${e.side === 'A' ? 'a' : 'b'}" data-action="rw-goal" data-v="${k}"><i></i>${clockAt(e.t)} <b>${esc(e.scorer)}</b> ${e.score[0]}-${e.score[1]}</button>`).join('') || '<span class="muted">No goals in this game.</span>'}</div>`}</div>`;
  }
  /** the handle, the clock and (for a simulated series) which parts are ready */
  function tickTimeline(force) {
    if (!live || !live.rewatch) return; const l = document.querySelectorAll('[data-rwt]'); if (!l.length) return; const g = live.res.games[live.gi]; if (!g) return; const end = gameEnd(g), x = (live.t / end * 100).toFixed(2) + '%', p = partialGame(g, live.t), txt = `${clockAt(live.t)} · ${p.ga}-${p.gb}`;
    const parts = live.made && live.pitch && live.pitch.parts ? live.pitch.parts(live.gi) : [], sig = parts.map((q) => +q[2]).join('');
    l.forEach((el) => {
      const tr = el.querySelector('.rwt-track'); el.querySelector('.rwt-fill').style.width = x; el.querySelector('.rwt-knob').style.left = x; const n = el.querySelector('.rwt-now'); if (n.textContent !== txt) { n.textContent = txt; tr.setAttribute('aria-valuenow', Math.round(live.t)); tr.setAttribute('aria-valuetext', txt); }
      if (el.dataset.sig !== sig) { el.dataset.sig = sig; el.querySelector('.rwt-todo').innerHTML = parts.filter((q) => !q[2]).map((q) => `<i style="left:${(q[0] / end * 100).toFixed(2)}%;width:${((Math.min(end, q[1]) - q[0]) / end * 100).toFixed(2)}%" title="Not prepared yet"></i>`).join(''); }
      if (force || el.dataset.t !== String(live.t | 0)) { el.dataset.t = live.t | 0; const all = goalsOf(g); el.querySelectorAll('.rwt-goal, .rwt-list button').forEach((b) => b.classList.toggle('past', all[+b.dataset.v].t <= live.t)); }
    });
  }
  { // dragging along the track (in a match turned on its side for a phone held upright, the track runs down the page)
    let drag = null; const at = (tr, e) => { const r = tr.getBoundingClientRect(), up = r.height > r.width; return Math.max(0, Math.min(1, up ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width)); };
    const tip = (tr, f) => { const s = tr.querySelector('.rwt-tip'), g = live && live.res.games[live.gi]; if (!s || !g) return; const t = f * gameEnd(g), p = partialGame(g, t); s.hidden = false; s.style.left = `clamp(44px, ${(f * 100).toFixed(2)}%, calc(100% - 44px))`; s.textContent = `${clockAt(t)} · ${p.ga}-${p.gb}`; };
    document.addEventListener('pointerdown', (e) => { const tr = e.target.closest && e.target.closest('.rwt-track'); if (!tr || !live || !live.rewatch || e.target.closest('.rwt-goal') || e.button) return; e.preventDefault(); drag = { tr, id: e.pointerId }; try { tr.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } live.scrub = true; live.scrubAt = performance.now(); const f = at(tr, e); tip(tr, f); rwSeek(live.gi, f * gameEnd(live.res.games[live.gi]), { scrub: true }); });
    document.addEventListener('pointermove', (e) => { if (drag && live && live.rewatch) { if (e.pointerId !== drag.id) return; const f = at(drag.tr, e); tip(drag.tr, f); rwSeek(live.gi, f * gameEnd(live.res.games[live.gi]), { scrub: true }); return; } const tr = e.pointerType === 'mouse' && e.target.closest && e.target.closest('.rwt-track'); document.querySelectorAll('.rwt-tip').forEach((s) => { if (!tr || !tr.contains(s) || e.target.closest('.rwt-goal')) s.hidden = true; }); if (tr && !e.target.closest('.rwt-goal')) tip(tr, at(tr, e)); }, { passive: true });
    ['pointerover', 'focusin'].forEach((ev) => document.addEventListener(ev, (e) => { const b = e.target.closest && e.target.closest('[data-action="rw-goal"]'); if (!b || !live || !live.rewatch || !live.pitch || !live.pitch.point) return; const g = live.res.games[live.gi], x = goalsOf(g)[+b.dataset.v]; if (x) live.pitch.point(live.gi, x.t - 0.1); })); // (its scene is prepared while the pointer is still on the way)
    ['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, (e) => { if (!drag || e.pointerId !== drag.id) return; drag.tr.querySelector('.rwt-tip').hidden = true; drag = null; if (!live) return; live.scrub = false; rwSeek(live.gi, live.t); }));
  }
  /** On to game i of the series being rewatched. */
  function rewatchGame(i) {
    if (!live || !live.rewatch || !live.res.games[i]) return; const at = performance.now(), before = live.res.games.slice(0, i);
    Object.assign(live, { gi: i, t: 0, ei: 0, sa: before.filter((g) => g.ga > g.gb).length, sb: before.filter((g) => g.gb > g.ga).length, otAnnounced: false, needKick: false, flashSide: null, playing: true, pauseUntil: at + 2000, cdStart: at + 300, cdEnd: at + 2000 });
    if (live.pitch) { if (live.pitch.toGame) live.pitch.toGame(i); else live.pitch.newGame(); } if (live.view) live.view.reset();
    live.feed.unshift({ t: 0, txt: `Rewatch · Game ${i + 1}` }); render();
  }
  /* Past career events, kept whole (teams as they were, every game's goals) so that their series can be watched later. */
  let archQ = Promise.resolve();
  function archiveEvent(T, meta) { // meta: { arch: the career's own id, season, step, region, title }
    if (!window.RLRewatch || !T || !T.matches) return; if (!T.uid) T.uid = newUid();
    try {
      const ids = new Set(T.teams || []); Object.values(T.matches).forEach((m) => [m.a, m.b].forEach((x) => x && x !== 'BYE' && ids.add(x)));
      const snap = {}; ids.forEach((id) => { const t = getTeam(id); if (t) snap[id] = Object.assign({}, t, { players: (t.players || []).slice(0, 4).map((p) => ({ name: p.name, rating: p.rating, flag: p.flag, country: p.country })) }); });
      const slim = (m) => (!m.result || !m.result.games ? m : Object.assign({}, m, { result: Object.assign({}, m.result, { games: m.result.games.map((g) => ({ phys: g.phys, ga: g.ga, gb: g.gb, ot: g.ot, otTime: g.otTime, pstats: g.pstats, events: g.events.filter((e) => e.type !== 'miss').map((e) => Object.assign({}, e, { facts: undefined, reelId: undefined })) })) }) }));
      const th = themeOf(meta.theme || T.theme); // (a host city's look belongs to its season: kept as it is now)
      const O = Object.assign({}, T, { title: meta.title, theme: th ? 'archived' : undefined, themeSnap: th || undefined, matches: Object.fromEntries(Object.entries(T.matches).map(([k, m]) => [k, slim(m)])), stories: [], reels: undefined, career: undefined, calDate: undefined, cfg: undefined, uid: T.uid, topDone: undefined, snap, archived: { season: meta.season, title: meta.title }, mapSeason: meta.season, championShown: true });
      const json = JSON.stringify(O), champ = snap[T.champion], key = [meta.arch, meta.season, String(meta.step).padStart(2, '0'), meta.region || '', newUid()].join('|'), idx = 'idx|' + meta.arch, D = window.RLRewatch.db;
      const row = { key, uid: T.uid, pal: !meta.region && th ? [th.a, th.b, th.c] : undefined, season: meta.season, step: meta.step, region: meta.region || '', title: meta.title, champion: champ ? champ.name : '', n: Object.values(T.matches).filter(canRewatch).length };
      archQ = archQ.then(async () => { await D.put('events', key, { json }); const l = ((await D.get('events', idx)) || []).concat(row), old = l.filter((x) => x.season < meta.season - 2); for (const x of old) { await D.del('events', x.key); if (x.uid) await D.del('events', 'top|' + x.uid); await D.del('events', 'season|' + meta.arch + '|' + x.season); } await D.put('events', idx, l.filter((x) => !old.includes(x))); }).catch(() => {}); seasonEvent(T, meta);
    } catch (e) { /* the career goes on without it */ }
  }
  /** The big RLCS events of the list (Majors, Kick-Off, Worlds, Esports World Cup) in their own colours: kept with the event, or by the host city in its title. */
  function archLook(x) {
    if (x.region || !/ Major$| Kick-Off$|World Championship|Esports World Cup/.test(x.title)) return null; const TH = window.RL_EVENT_THEMES || {}, t = ' ' + x.title.replace(/[·,]/g, ' ').replace(/\s+/g, ' ') + ' ', host = Object.values(TH).filter((h) => h && h.kind === 'host' && h.city && t.includes(' ' + h.city + ' ')).sort((p, q) => q.city.length - p.city.length)[0];
    const ewc = /Esports World Cup/.test(x.title) && TH.ewc, k = ewc || host, pal = k ? [k.a, k.b, k.c] : x.pal; if (!pal || pal.some((c) => !/^#[0-9a-f]{6}$/i.test(c || ''))) return null;
    // the darkest of the three goes behind the text, the city's main colour fills the rest, the third is the edge
    const lum = (h) => [1, 3, 5].reduce((n, q, z) => n + parseInt(h.substr(q, 2), 16) * [0.3, 0.59, 0.11][z], 0), dark = pal.slice().sort((p, q) => lum(p) - lum(q))[0], rest = pal.filter((c) => c !== dark); while (rest.length < 2) rest.push(rest[0] || dark); pal.splice(0, 3, rest[0], dark, rest[1]);
    return { style: `--a:${pal[0]};--b:${pal[1]};--c:${pal[2]}`, art: host && window.RLCutscene && window.RLCutscene.about ? `<svg class="rp-art" viewBox="230 0 1140 575" preserveAspectRatio="xMaxYMax meet" aria-hidden="true"><path d="${window.RLCutscene.about(host.city, host.country).path}"/></svg>` : '' };
  }
  async function openArchiveList(arch, season) {
    await archQ; const l = (await window.RLRewatch.db.get('events', 'idx|' + arch)) || [], seasons = [...new Set(l.map((x) => x.season))].sort((a, b) => b - a), se = seasons.includes(+season) ? +season : seasons[0];
    const rows = l.filter((x) => x.season === se).reverse();
    openModal(`${modalHead('Rewatch a series', 'Pick an event, then any of its series. The last three seasons are kept.')}
      <div class="modal-body">${seasons.length > 1 ? `<div class="seg rw-seasons" aria-label="Season">${seasons.map((s) => `<button class="${s === se ? 'active' : ''}" data-action="arch-list" data-id="${esc(arch)}" data-v="${s}">RLCS ${s}</button>`).join('')}</div>` : ''}
        <div class="rp-list">${rows.length ? rows.map((x) => { const k = archLook(x); return `<div class="rp-row${k ? ' rp-big' : ''}"${k ? ` style="${esc(k.style)}"` : ''}>${k ? k.art : ''}<span class="rp-ic" aria-hidden="true">🏆</span><div class="rp-t"><b>${esc(k ? x.title.replace('Kick-Off', 'Kick\u2011Off') : x.title)}</b><small>${x.champion ? 'Won by ' + esc(x.champion) + ' · ' : ''}${x.n} series</small></div><button class="btn sm" data-action="arch-open" data-v="${esc(x.key)}">Open</button></div>`; }).join('') : '<p class="muted">No finished events yet. Every event appears here once it is over, whether you watched it or not.</p>'}</div></div>
      <div class="modal-foot"><button class="btn primary" data-action="close-modal">Close</button></div>`, { size: 'sm' });
  }
  async function openArchived(key) {
    const r = await window.RLRewatch.db.get('events', key); if (!r || !r.json) { toast('This event is no longer stored.'); return; }
    if (live) { toast('Finish or leave the series that is on first.'); return; }
    const T = JSON.parse(r.json), tg = T.uid ? await window.RLRewatch.db.get('events', 'top|' + T.uid).catch(() => null) : null; if (tg && tg.l) { if (tg.l.some((x) => x.bk)) await loadBank(); T.topGoals = tg.l.filter((x) => !x.bk || bankReel(x.bk)); } closeModal(); if (!state.arch) state.arch = { T: state.T }; state.T = T; state.ui.stageTab = null; state.ui.filter = ''; go('tournament');
  }
  function stopLive() { keepMade(); if (live && live.pitch && live.pitch.close) live.pitch.close(); if (live && live.raf) cancelAnimationFrame(live.raf); if (live && live.view) { try { live.view.dispose(); } catch (e) { /* ignore */ } } live = null; }

  /** The season a tournament belongs to, for its map rotation: the career's, the event's, else the one most of its teams are from. */
  function mapSeason(T) {
    if (!T) return curSeason();
    if (T.career && T.career.season) return T.career.season;
    if (T.side && T.side.season) return T.side.season;
    if (!T.mapSeason) {
      const n = {}; ((T.cfg && T.cfg.teams) || Object.values(T.matches || {}).flatMap((m) => [m.a, m.b])).forEach((id) => { const t = id && getTeam(id); if (t && SEASON_KEYS.includes(t.season)) n[t.season] = (n[t.season] || 0) + 1; });
      T.mapSeason = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || curSeason();
    }
    return T.mapSeason;
  }
  /** The arena a game of the series is played in (js/stadiums.js): its season's rotation. */
  const fzStadium = () => { const l = mapLineup(curSeason()), m = l && l.maps && l.maps[Math.floor(Math.random() * l.maps.length)]; return m ? m.id || m : null; }; // (a freestyle run: any map of the season)
  const stadiumOf = (gi, bo, T) => (window.RLStadiums ? window.RLStadiums.forGame(gi, bo, mapSeason(T || state.T)) : null);
  const mapNames = (se) => window.RLStadiums.rotation(se).map((s) => esc(s.name)).join(', ');
  /** The map rotation of a season, with a look at every other season's. */
  const mapSeasons = (top) => { const all = SEASON_KEYS.slice().reverse(); for (let y = 2028; y <= top; y++) all.push(String(y)); return all; };
  /** A season's seven maps with what is new, for the film at its start (js/ceremony.js RLMapShow). */
  function mapLineup(season) {
    const RS = window.RLStadiums; if (!RS) return null; const all = mapSeasons(Math.max(2027, +season || 0)), i = all.indexOf(String(season)); if (i < 0) return null;
    const ch = i ? RS.changes(all[i], all[i - 1]) : { fresh: [], gone: [] }, seen = new Set(all.slice(0, i).flatMap((k) => RS.rotation(k).map((s) => s.id)));
    return { season: all[i], maps: RS.rotation(all[i]).map((s, k) => ({ id: s.id, name: s.name, mood: s.mood, tag: k < 5 && ch.fresh.includes(s) ? (seen.has(s.id) ? 'Back' : 'New') : '' })), gone: ch.gone.map((s) => s.name) };
  }
  function openMaps(season) {
    const RS = window.RLStadiums; if (!RS) return;
    const cs = window.RLCareer && window.RLCareer.summary ? window.RLCareer.summary() : null, top = Math.max(2027, +(cs && cs.season) || 0, +(state.T && state.T.career && state.T.career.season) || 0, +season || 0);
    const all = mapSeasons(top);
    const se = all.includes(String(season)) ? String(season) : String(all[all.length - 1]), i = all.indexOf(se), before = all[i - 1], ch = before ? RS.changes(se, before) : { fresh: [], gone: [] }, seen = new Set(all.slice(0, i).flatMap((k) => RS.rotation(k).map((s) => s.id)));
    openModal(`${modalHead('Map rotation', `${esc(seasonLabel(se))} · the same for every event of the season`)}
      <div class="modal-body maps">
        <div class="maps-nav"><button class="btn sm" data-action="maps" data-v="${esc(before || '')}" ${before ? '' : 'disabled'} aria-label="Season before">‹ ${before ? esc(seasonLabel(before)) : ''}</button><b>${esc(seasonLabel(se))}</b><button class="btn sm" data-action="maps" data-v="${esc(all[i + 1] || '')}" ${all[i + 1] ? '' : 'disabled'} aria-label="Next season">${all[i + 1] ? esc(seasonLabel(all[i + 1])) : ''} ›</button></div>
        <div class="maps-grid">${RS.rotation(se).map((s, k) => { const fresh = ch.fresh.includes(s), tag = k === 6 ? 'Always' : k === 5 ? 'Always' : fresh ? (seen.has(s.id) ? 'Back' : 'New') : ''; return `<figure class="map-card${k === 6 ? ' final' : ''}"><img src="img/maps/${s.id}.webp" alt="" loading="lazy" width="520" height="293"><figcaption><small>${k === 6 ? 'Deciding game' : `Game ${k + 1}`}</small><b>${esc(s.name)}</b><span>${esc(s.mood)}</span></figcaption>${tag ? `<em class="${tag.toLowerCase()}">${tag}</em>` : ''}</figure>`; }).join('')}</div>
        <p class="muted maps-note">${ch.gone.length ? `Out of rotation since ${esc(seasonLabel(before))}: ${ch.gone.map((s) => esc(s.name)).join(', ')}. ` : ''}The last game of a series that goes the distance is always at Champions Field, so a best of five plays games 1 to 4 and then the decider.</p>
      </div>`, { size: 'lg' });
  }
  /** The arena's name over the pitch as a game begins. */
  function stadiumCard(gi, bo) {
    const s = stadiumOf(gi, bo), ov = $('#pitchOverlay'); if (!s || !ov) return;
    ov.innerHTML = `<div class="stadium-card"><small>Game ${gi + 1}${gi === bo - 1 && bo > 1 ? ' · Decider' : ''}</small><b>${esc(s.name)}</b><span>${esc(s.mood)}</span></div>`;
  }
  function mountLive() {
    if (!live) return;
    const cv = $('#pitch');
    const mm = state.T.matches[live.mid];
    if (!live.pitch) { live.pitch = live.rewatch ? (live.exact || live.made ? new window.RLRewatch.Pitch(cv, live.teams.a, live.teams.b, live.res.games, live.rec) : new window.RLPitch(cv, live.teams.a, live.teams.b)) : live.phys ? new (window.RLAheadPitch || window.RLPhysPitch)(cv, getTeam(mm.a), getTeam(mm.b)) : new window.RLPitch(cv, getTeam(mm.a), getTeam(mm.b)); live.pitch.theme = themeOf(state.T.theme); live.pitch.when = decWhen(state.T); if (live.pitch.theme && state.T.title) live.pitch.theme = Object.assign({}, live.pitch.theme, { short: (state.T.title.match(/RLCS|EWC|Worlds|Major|Open|Cup|Coupe|Copa|Pokal|Feer|Kick-Off/i) || [''])[0].toUpperCase() || undefined }); }
    else live.pitch.attach(cv);
    if (live.phys && window.RLRewatch && !live.pitch.recording) window.RLRewatch.record(live.pitch); // for watching it again
    live.pitch.stadium = (stadiumOf(live.gi, mm.bo) || {}).id;
    if (live.cardGi !== live.gi && live.t === 0) { live.cardGi = live.gi; stadiumCard(live.gi, mm.bo); }
    // the 3D broadcast view draws the same simulation (one WebGL view per series, moved into the new page on re-render)
    const wrap = $('#pitchWrap');
    if (use3d() && wrap && state.settings.mode !== 'commentary') {
      if (!live.view) { try { live.view = new window.RLPitch3D(live.pitch, { cam: state.settings.cam, replays: state.settings.replays !== false }); } catch (e) { live.no3d = true; live.view = null; } }
      if (live.view) live.view.mount(wrap);
    } else if (live.view) live.view.unmount();
    if (wrap && !wrap.dataset.skip) { wrap.dataset.skip = '1'; wrap.addEventListener('click', () => { if (live && live.view && live.view.replaying()) { live.view.skipReplay(); const now = performance.now(); live.kickAt = Math.min(live.kickAt, now + 150); live.pauseUntil = Math.min(live.pauseUntil, live.kickAt + 2200 / Math.sqrt(live.speed)); } }); }
    syncFull(); if (live.full) wakeCtl();
    live.pitch.noMeters = true; ensurePhotos();
    if (live.view) live.view.noScore = true; // the page's scoreboard sits over the pitch, in full screen too
    if (window.RLScorebug) { window.RLScorebug.paint(document.getElementById('scoreBug'), window.RLTeamColors, live.pitch.theme); tickBug(live.res.games[live.gi]); }
    live.last = performance.now();
    renderFeed();
    if (live.raf) cancelAnimationFrame(live.raf);
    const gen = (live.gen = (live.gen || 0) + 1);
    const step = (now) => {
      if (!live || live.gen !== gen) return;
      const dt = Math.min(0.1, (now - live.last) / 1000);
      live.last = now;
      tickLive(dt, now);
      if (live && live.gen === gen) live.raf = requestAnimationFrame(step);
    };
    live.raf = requestAnimationFrame(step);
  }

  function liveAggregate() {
    const games = live.res.games.slice(0, live.gi).concat([partialGame(live.res.games[live.gi], live.t)]);
    return { games, goalsA: games.reduce((s, g) => s + g.ga, 0), goalsB: games.reduce((s, g) => s + g.gb, 0) };
  }
  function partialGame(g, t) {
    if (!g) return { ga: 0, gb: 0, pstats: [], events: [] };
    const evs = g.events.filter((e) => e.t <= t);
    const ps = {};
    g.pstats.forEach((p) => (ps[p.side + p.name] = { name: p.name, team: p.team, side: p.side, g: 0, a: 0, sv: 0, sh: 0, dm: 0, score: 0 }));
    evs.forEach((e) => {
      const S = (side, n) => ps[side + n];
      if (e.type === 'goal') { const s = S(e.side, e.scorer); if (s) { s.g++; s.sh++; s.score += 120; } if (e.assist) { const a = S(e.side, e.assist); if (a) { a.a++; a.score += 50; } } }
      if (e.type === 'save') { const o = e.side === 'A' ? 'B' : 'A'; const s = S(e.side, e.shooter); if (s) { s.sh++; s.score += 20; } const v = S(o, e.saver); if (v) { v.sv++; v.score += 50; } }
      if (e.type === 'miss' && e.blocked) { const s = S(e.side, e.shooter); if (s) { s.sh++; s.score += 20; } } // wide shots are not shots in RL stats
      if (e.type === 'demo') { const s = S(e.side, e.who); if (s) { s.dm++; s.score += 15; } }
    });
    const last = evs.filter((e) => e.type === 'goal').pop();
    return { ga: last ? last.score[0] : 0, gb: last ? last.score[1] : 0, pstats: Object.values(ps), events: evs };
  }

  function eventText(e, A, B) {
    const tn = (side) => (side === 'A' ? A.name : B.name);
    switch (e.type) {
      case 'goal': return `GOAL! ${e.scorer} scores for ${tn(e.side)}${e.assist ? ', assisted by ' + e.assist : ''} — ${e.speed} km/h${e.ot ? '. It ends in overtime!' : '.'}`;
      case 'save': return e.epic ? `EPIC SAVE! ${e.saver} robs ${e.shooter}!` : `${e.saver} saves ${e.shooter}'s shot.`;
      case 'miss': return e.blocked ? `${e.shooter} (${tn(e.side)}) is on target, but it's blocked and cleared.` : `${e.shooter} (${tn(e.side)}) fires wide.`;
      case 'demo': return `${e.who} demolishes ${e.victim}!`;
    }
    return '';
  }

  /** The commentary context for the game being shown (js/commentary.js), made fresh for each game. */
  function liveComm(A, B) {
    if (!window.RLComm) return null;
    if (!live.comm || live.comm.gi !== live.gi) { live.comm = window.RLComm.start(A, B); live.comm.gi = live.gi; live.comm.seed = recKey(state.T, live.mid) + live.gi; }
    return live.comm;
  }
  /** The call for a game event: the commentary's (varied, aware of the score and the game so far), else the plain line. */
  /** What the commentary says at a moment of the series: written down the first time, and the same words in a rewatch. */
  function scripted(kind, t, make) { const S = live.script || (live.script = { say: {}, color: [] }), k = live.gi + '|' + kind + '|' + t.toFixed(2), x = make(); return S.say[k] != null ? S.say[k] : (S.say[k] = x); }
  function liveLine(e, A, B) { return scripted(e.type + e.side, e.t, () => { const c = liveComm(A, B); return c ? window.RLComm.event(c, e) : eventText(e, A, B); }); }
  function showGoalFlash() {
    if (!live || !live.flashSide) return;
    goalBuzz(); const ov = $('#pitchOverlay'); if (ov) ov.innerHTML = `<div class="goal-flash ${live.flashSide === 'A' ? 'blue' : 'orange'}" style="--gfc:${(window.RLTeamColors && window.RLTeamColors[live.flashSide === 'A' ? 'A' : 'B']) || ''}">GOAL!</div>`;
    live.flashSide = null;
  }
  function tickLive(dt, now) {
    if (live.playingOut) return; // the rest is being played out at full speed (physPlayOut)
    const T = state.T, m = T.matches[live.mid];
    const A = getTeam(m.a), B = getTeam(m.b);
    const g = live.res.games[live.gi];
    if (!g) return;
    if (live.phys && live.pitch && live.pitch.failed) { live.phys = false; } // (the engine's result stands if physics can't run)
    if (g.phys && !g.ot && g.ga === g.gb && live.t >= 299.5) { g.ot = true; g.otTime = 1e6; } // tied at 0:00: overtime, next goal wins
    const endT = g.ot ? 300 + g.otTime : 300;
    const t0 = live.t;
    if (live.rewatch && live.pitch && live.pitch.work) { // the scenes are made ahead; a kickoff waits for its own
      if (!document.hidden && (!live.scrub || performance.now() - (live.scrubAt || 0) > 200)) live.pitch.work(live.t, live.speed);
      const wait = !live.needKick && live.pitch.waiting(live.t), ov = $('#pitchOverlay'), w = ov && ov.querySelector('.rw-wait');
      if (wait && live.pitch.scene && live.t > (live.pitch.scene() || { t0: 0 }).t0 + 0.4) { live.cdStart = live.cdEnd = 0; live.pauseUntil = now + 120; } // (into the middle of play: on at once)
      else if (wait) { live.cdStart = now + 250; live.cdEnd = live.pauseUntil = now + 1900; }
      if (ov && wait && !w && now - (live.waitAt || (live.waitAt = now)) > 900) ov.insertAdjacentHTML('beforeend', '<div class="rw-wait"><i></i><span></span></div>'); else if (!wait) { live.waitAt = 0; if (w) w.remove(); }
      if (wait && w) w.lastChild.textContent = live.pitch.progress && live.made ? `Preparing the scene · ${Math.round(live.pitch.progress() * 100)}%` : 'Loading the recording';
    }
    // 3D goal replays: the kickoff waits until the replay has played (the countdown keeps its length)
    if (live.needKick && live.view && use3d() && state.settings.mode !== 'commentary' && live.view.holdPlay() && now + 60 >= live.kickAt) { const cd = Math.max(900, live.pauseUntil - live.kickAt); live.kickAt = now + 60; live.pauseUntil = live.kickAt + cd; }
    if (live.flashSide && !(live.pitch && live.pitch.pendingGoal)) showGoalFlash(); // the shot that was still being played out is in
    // a goal still being played out (the shot is on its way in): the kickoff waits for the ball to go in
    if (live.needKick && live.pitch && live.pitch.pendingGoal && now + 60 >= live.kickAt) { const cd = Math.max(900, live.pauseUntil - live.kickAt); live.kickAt = now + 60; live.pauseUntil = live.kickAt + cd; }
    if (live.needKick && now >= live.kickAt) { live.needKick = false; if (live.pitch) live.pitch.kickoff(); live.cdStart = now; live.cdEnd = live.pauseUntil; const cm = liveComm(A, B), c = $('#commentary'); if (cm && c) c.textContent = scripted('kick', live.sa + live.sb + g.events.filter((e) => e.type === 'goal' && e.t <= live.t).length + (live.otAnnounced ? 0.5 : 0), () => window.RLComm.kickoff(cm, live.t)); }
    if (live.rewatch) while (live.ei < g.events.length && g.events[live.ei].t <= t0) live.ei++; // (saves of a scene made after a jump into it: already over)
    if (live.playing && now > live.pauseUntil && !live.scrub) {
      let rate = live.speed; // 1x = real time (a game lasts 5:00)
      if (state.settings.mode === 'highlights') {
        const next = g.events.find((e) => e.t > live.t && e.type !== 'demo');
        if (!next || next.t - live.t > 3) rate *= 6;
      }
      live.t = Math.min(endT, live.t + dt * rate);
      if (live.rewatch && live.pitch && live.pitch.limit) live.t = Math.min(live.t, Math.max(t0, live.pitch.limit(t0)));
      if (g.ot && !live.otAnnounced && t0 < 300) live.t = Math.min(live.t, 300); // the clock stops at 0:00 for overtime
      // consume events
      while (live.ei < g.events.length && g.events[live.ei].t <= live.t) {
        const e = g.events[live.ei++];
        const txt = liveLine(e, A, B);
        live.feed.unshift({ t: e.t, txt, goal: e.type === 'goal', side: e.side });
        const c = $('#commentary'); if (c) c.textContent = txt;
        if (e.type === 'goal') {
          live.goalFlash = now;
          live.flashSide = e.side; // the GOAL! banner shows when the ball actually goes in (see below)
          live.pauseUntil = now + 4200 / Math.sqrt(live.speed);
          live.kickAt = now + 2000 / Math.sqrt(live.speed);
          live.needKick = true;
          if (live.pitch) live.pitch.goal(e.side);
          if (!(live.pitch && live.pitch.pendingGoal)) showGoalFlash();
          if (live.view) live.view.onGoal(e, live.speed);
        }
        renderFeed();
        refreshLiveStats();
      }
      // colour in the quiet spells: the clock, the score, who is pinned back (not at high speed: lines would flash by)
      { const cm = liveComm(A, B);
        if (live.replaysScript) { if (live.speed <= 2) { const l = live.script.color.find((x) => x[0] === live.gi && x[1] > t0 && x[1] <= live.t), c = $('#commentary'); if (l && c) c.textContent = l[2]; } }
        else if (cm && live.speed <= 2 && window.RLComm.quiet(cm, live.t) > 7) { const line = window.RLComm.color(cm, live.t, live.pitch); const c = $('#commentary'); if (line) { if (!live.script) live.script = { say: {}, color: [] }; live.script.color.push([live.gi, live.t, line]); } if (line && c) c.textContent = line; } }
      if (live.t >= 300 && g.ot && !live.otAnnounced) {
        // tied at 0:00: play stops, then overtime starts with a fresh kickoff (as in Rocket League)
        live.otAnnounced = true;
        const c = $('#commentary'); if (c) c.textContent = 'Tied at zeroes on the clock — OVERTIME! Next goal wins.';
        live.feed.unshift({ t: 300, txt: 'OVERTIME! Next goal wins.' });
        const ov = $('#pitchOverlay'); if (ov) ov.innerHTML = '<div class="goal-flash ot">OVERTIME</div>';
        live.pauseUntil = now + 4200 / Math.sqrt(live.speed);
        live.kickAt = now + 2000 / Math.sqrt(live.speed);
        live.needKick = true;
        renderFeed();
      }
      if (live.t >= endT && now > live.pauseUntil) { endLiveGame(); return; }
    }
    if (live.pitch) {
      const frozen = !live.playing || now < live.pauseUntil || !!live.scrub;
      const gdt = live.t - t0;
      const simDt = frozen ? (live.playing ? dt * (live.pitch.pendingGoal ? Math.min(4, live.speed) : 0.6) : 0) : Math.max(0, gdt);
      if (frozen) live.pitch.update(live.t, live.playing ? dt * (live.pitch.pendingGoal ? Math.min(4, live.speed) : 0.6) : 0, g, true); // a goal still being played out runs at match speed
      else if (gdt > 0) live.pitch.update(live.t, gdt, g, false);
      if (g.phys && live.pitch.physics) live.t = Math.min(live.t, live.pitch.ready ? Math.max(live.pitch.simT, t0) : t0); // the game clock is the physics clock
      let cd = null;
      if (live.cdEnd && now >= live.cdStart) {
        if (now < live.cdEnd) cd = String(3 - Math.min(2, Math.floor(((now - live.cdStart) / Math.max(1, live.cdEnd - live.cdStart)) * 3)));
        else if (now < live.cdEnd + 450) cd = 'GO!';
      }
      if (state.settings.mode !== 'commentary') {
        if (live.view && live.view.lost) { live.no3d = true; try { live.view.dispose(); } catch (e) { /* ignore */ } live.view = null; toast('3D view stopped (graphics reset): showing the 2D pitch.'); render(); return; }
        if (live.view && use3d()) { const pg = partialGame(g, live.t); live.view.info = { A: A.tag || A.name, B: B.tag || B.name, sa: pg.ga, sb: pg.gb, clock: live.t > 300 ? fmtClock(live.t - 300, true) : fmtClock(300 - live.t) }; live.view.render(live.playing ? dt : 0, cd, simDt); }
        else live.pitch.render(live.playing ? dt : 0, cd);
      }
    }
    tickBug(g); tickTimeline();
    // clock
    const ck = $('#clock');
    if (ck) {
      const ot = live.t > 300;
      ck.textContent = ot ? fmtClock(live.t - 300, true) : fmtClock(300 - live.t);
      ck.classList.toggle('ot', ot);
      const p = partialGame(g, live.t);
      const gs = $('#gameScore'); if (gs) { const st = stadiumOf(live.gi, m.bo); gs.textContent = `Game ${live.gi + 1}: ${p.ga}-${p.gb}${st ? ' · ' + st.name : ''}`; }
    }
  }

  function endLiveGame() {
    keepMade();
    const g = live.res.games[live.gi];
    if (g.ga > g.gb) live.sa++; else live.sb++;
    live.gi++; live.t = 0; live.ei = 0; live.otAnnounced = false; live.needKick = false;
    if (live.pitch) live.pitch.newGame();
    if (live.view) live.view.reset();
    if (live.phys && physSeriesNext()) { finishLive(); return; }
    if (live.gi >= live.res.games.length) { finishLive(); return; }
    live.pauseUntil = performance.now() + 2600 / Math.sqrt(live.speed);
    live.cdStart = performance.now() + 500 / Math.sqrt(live.speed); live.cdEnd = live.pauseUntil;
    live.feed.unshift({ t: 0, txt: `Game ${live.gi + 1} — kickoff${stadiumOf(live.gi, state.T.matches[live.mid].bo) ? ' at ' + stadiumOf(live.gi, state.T.matches[live.mid].bo).name : ''}! Series ${live.sa}-${live.sb}` });
    render();
  }
  /** Physics series: true when it is decided (and the result is filled in), else the next game's record is ready. */
  /** The real build-up of the strongest physics goals: the tournament keeps the recordings of its best three
      (T.reels), for the goal of the tournament replay; each goal points to its recording by reelId. */
  const tricksOf = (e) => (e.facts && e.facts.mech ? e.facts.mech.length : 0);
  function harvestReels() {
    const P = live && live.pitch, T = state.T; if (!P || !P.reels || !P.reels.length || !T) return;
    T.reels = T.reels || {};
    P.reels.forEach(({ event: e, reel }) => {
      const v = (e.speed || 0) + (e.ot ? 45 : 0) + (STYLE_RARITY[e.style] || 0) + (!e.ot && e.t >= 285 ? 18 : 0) + (e.assist ? 0 : 6) + (gotOk(e) ? 500 : 0); // (what can be the goal of the tournament comes first)
      const id = 'r' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), d = gotOk(e) ? diffOf(e) : 0, R = T.reels;
      R[id] = { v, d, cut: 1, reel: packReel(cutReel(reel, reelLen(e))) }; e.reelId = id;
      // kept: the best three (goal of the tournament) and the ten most difficult (top 10 goals)
      const ids = Object.keys(R), best = ids.slice().sort((a, b) => R[b].v - R[a].v).slice(0, 3), hard = ids.filter((k) => R[k].d > 0).sort((a, b) => R[b].d - R[a].d || R[b].v - R[a].v).slice(0, 10);
      ids.forEach((k) => { if (best.includes(k)) return; if (!hard.includes(k)) delete R[k]; });
    });
    P.reels = [];
  }
  function physSeriesNext() {
    harvestReels();
    const m = state.T.matches[live.mid], need = Math.ceil(m.bo / 2), res = live.res;
    if (live.sa >= need || live.sb >= need) {
      res.games = res.games.slice(0, live.gi);
      res.sa = live.sa; res.sb = live.sb; res.winner = live.sa > live.sb ? m.a : m.b; res.loser = res.winner === m.a ? m.b : m.a;
      res.goalsA = res.games.reduce((a, g) => a + g.ga, 0); res.goalsB = res.games.reduce((a, g) => a + g.gb, 0);
      const ra = getTeam(m.a).ovr || 0, rb = getTeam(m.b).ovr || 0; res.upset = (ra - rb) * (res.winner === m.a ? -1 : 1) > 4;
      return true;
    }
    if (!res.games[live.gi] || !res.games[live.gi].phys) res.games[live.gi] = window.RLPhysPitch.newGameRecord(getTeam(m.a), getTeam(m.b));
    return false;
  }
  /**
   * Skip / reveal on a physics series: the rest is played out at full speed with nothing drawn - still real physics -
   * in slices between frames so the page stays responsive. `all`: the whole series; `then` runs when it is done.
   */
  function physPlayOut(all, then) {
    const P = live && live.pitch; if (!P || !P.ready) return false;
    const L0 = live, m = state.T.matches[live.mid], A = getTeam(m.a), B = getTeam(m.b);
    live.playingOut = true; live.playing = false;
    const say = (txt) => { const c = $('#commentary'); if (c) c.textContent = txt; };
    let g = live.res.games[live.gi]; P.playStart(g, live.t);
    const slice = () => {
      if (live !== L0) return; // left the match
      const t0 = performance.now();
      while (performance.now() - t0 < 30) {
        if (!P.playSome(240)) continue;
        // a game is over
        if (!all) {
          live.t = g.ot ? 300 + g.otTime : 300;
          const upto = g.events.filter((e) => e.t < live.t - 0.01).length;
          for (let i = live.ei; i < upto; i++) { const e = g.events[i]; live.feed.unshift({ t: e.t, txt: liveLine(e, A, B), goal: e.type === 'goal', side: e.side }); }
          live.ei = upto; live.playingOut = false; live.playing = true; live.pauseUntil = 0; renderFeed();
          if (then) then(); return;
        }
        if (g.ga > g.gb) live.sa++; else live.sb++;
        live.gi++; live.t = 0; live.ei = 0;
        if (physSeriesNext()) { live.playingOut = false; if (then) then(); return; }
        g = live.res.games[live.gi]; P.kickoff(); P.playStart(g, 0);
      }
      say(`Playing out the rest${all ? ' of the series' : ' of the game'} for real… game ${live.gi + 1}, ${Math.min(5, Math.floor(P.simT / 60))}:${String(Math.floor(P.simT % 60)).padStart(2, '0')} played, ${g.ga}-${g.gb}`);
      setTimeout(slice, 0);
    };
    setTimeout(slice, 0);
    return true;
  }
  function finishLive() {
    if (live && live.rewatch) { stopLive(); render(); return; } // the result stands as it was
    if (live && live.phys && !live.done && live.res.games[live.gi] && live.res.games[live.gi].phys) { if (live.playingOut) return; live.done = true; if (physPlayOut(true, finishLive)) return; live.phys = false; }
    const T = state.T; const mid = live.mid; const res = live.res;
    achUnlock('live'); if (live.phys) achUnlock('live3d');
    const segs = live.phys && live.pitch && live.pitch.recording, key = recKey(T, mid), script = live.script;
    stopLive();
    applyResult(T.matches[mid], res);
    if (segs) window.RLRewatch.keep(key, segs, res, script).then((ok) => { if (!ok) toast('This match could not be recorded (the browser gave no storage).'); else if (!live && state.T === T && state.view === 'tournament') { const n = document.getElementById('rwNote'); if (n) n.textContent = rwNote(res); } }).catch(() => {});
    render();
    afterResults();
  }
  function renderFeed() {
    const f = $('#feed'); if (!f || !live) return;
    f.innerHTML = live.feed.slice(0, 40).map((e) => `<div class="ev ${e.goal ? 'goal' : ''} ${e.side === 'B' ? 'b' : ''}"><span class="t">${e.t > 300 ? fmtClock(e.t - 300, true) : fmtClock(300 - e.t)}</span><span>${esc(e.txt)}</span></div>`).join('');
  }
  let statsThrottle = 0;
  function refreshLiveStats() {
    const now = performance.now();
    if (now - statsThrottle < 400) return; statsThrottle = now;
    const T = state.T, m = T.matches[live.mid];
    const holder = app.querySelector('.stack.c-3 > section.tile');
    if (holder) { const tmp = document.createElement('div'); tmp.innerHTML = statsTile(T, m); holder.replaceWith(tmp.firstElementChild); }
  }

  /* ---------------- Results & stories ---------------- */
  function applyResult(m, res) {
    const T = state.T;
    const W = getTeam(res.winner), L = getTeam(res.loser);
    E.commitResult(T, m, res);
    const score = Math.max(res.sa, res.sb) + '-' + Math.min(res.sa, res.sb);
    const when = m.label;
    if (res.upset) T.stories.unshift({ kind: 'upset', when, html: `<b>Upset!</b> ${esc(W.name)} (${W.ovr}) beat ${esc(L.name)} (${L.ovr}) ${score}.` });
    else if (m.id === T.featured || T.managed === W.id || T.managed === L.id) T.stories.unshift({ kind: '', when, html: `${esc(W.name)} beat ${esc(L.name)} ${score}.` });
    const ot = res.games.filter((g) => g.ot && g.otTime > 120);
    if (ot.length) T.stories.unshift({ kind: '', when, html: `Marathon overtime: ${esc(W.name)} vs ${esc(L.name)} went ${fmtClock(ot[0].otTime, true)} into OT.` });
    const outs = E.updateEliminations(T, m);
    outs.forEach((id) => { if (id !== T.champion) T.stories.unshift({ kind: 'out', when, html: `${esc(getTeam(id).name)} ${T.managed === id ? '— your team — ' : ''}are eliminated.` }); });
    if (T.champion && !T.championAnnounced && T.finished) {
      T.championAnnounced = true;
      T.stories.unshift({ kind: 'win', when: 'Champions', html: `🏆 <b>${esc(getTeam(T.champion).name)}</b> win the tournament!` });
    }
    T.stories = T.stories.slice(0, 120);
    if (T.featured === m.id) { /* keep showing result */ }
    save();
    return outs;
  }

  function afterResults() {
    const T = state.T;
    if (T.career && T.finished && !T.career.recorded) { window.RLCareer.recordFromT(T); save(); }
    if (T.side && T.finished) recordSide(T);
    if (T.managed && T.eliminated[T.managed] && !T.managedOutShown) { T.managedOutShown = true; save(); openTeamOut(); return; }
    if (T.finished) logFinished(T);
    if (T.finished && !T.championShown) { T.championShown = true; save(); openChampion(); }
  }

  function simMatches(list) {
    const T = state.T;
    list.forEach((m) => { if (E.isReady(m)) { const res = E.simSeries(T, m, getTeam); applyResult(m, res); } });
  }
  /* ---------------- undo a simulation: a snapshot of the tournament before the click, offered back in a toast ---------------- */
  let lastUndo = null, lastUndoT = 0;
  function simSnap() { const T = state.T; if (!T || T.career || T.side) return null; try { return { json: JSON.stringify(T), played: playedCount(T) }; } catch (e) { return null; } }
  function playedCount(T) { return Object.values(T.matches || {}).filter((m) => m.result && !m.result.bye).length; }
  function simUndo(u, label) {
    const T = state.T; if (!u || !T || T.finished) return; // a finished event is already in the history: no undo past the trophy
    const n = playedCount(T) - u.played; if (n <= 0) return;
    const undo = () => { lastUndo = null; stopLive(); closeModal(); state.T = JSON.parse(u.json); save(); render(); toast('Back to how it was.'); };
    lastUndo = undo; clearTimeout(lastUndoT); lastUndoT = setTimeout(() => { lastUndo = null; }, 30000);
    toast(`${label}: ${n} series (U to undo)`, { label: 'Undo', fn: undo });
  }
  function storageUse() {
    let total = 0; const parts = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), n = (k.length + (localStorage.getItem(k) || '').length) * 2; total += n; const g = /career|cslot/i.test(k) ? 'Career' : /koPool|cache|Cache/i.test(k) ? 'Caches' : k === STORE_KEY ? 'Tournaments and teams' : 'Other'; parts[g] = (parts[g] || 0) + n; } } catch (e) { /* blocked */ }
    return { total, parts };
  }
  const fmtKB = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  function storageMeter() {
    const { total, parts } = storageUse(), cap = 5 * 1048576, pct = Math.min(100, Math.round((total / cap) * 100));
    const bits = Object.entries(parts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${esc(k)} ${fmtKB(n)}`).join(' · ');
    return `<div class="stor"><div class="stor-bar${pct > 80 ? ' full' : ''}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Storage used"><i style="width:${Math.max(2, pct)}%"></i></div>
      <p class="help" style="margin:6px 0 8px">${fmtKB(total)} of about 5 MB used${bits ? ' · ' + bits : ''}.</p>${parts.Caches ? '<button type="button" class="btn sm" data-action="clear-caches">Clear caches</button> <span class="help">Rebuilt when needed; your saves are not touched.</span>' : ''}</div>`;
  }
  function simDay() {
    const T = state.T;
    const day = E.nextDay(T);
    if (day == null) return;
    const cs = E.readyMatches(T)[0].stage;
    simMatches(E.readyMatches(T).filter((m) => m.day === day && m.stage === cs));
    T.featured = null;
    render(); afterResults();
  }
  function simAll() {
    const T = state.T;
    let guard = 0;
    while (E.readyMatches(T).length && guard++ < 5000) {
      if (T.managed && T.eliminated[T.managed] && !T.managedOutShown) break;
      simMatches(E.readyMatches(T));
    }
    T.featured = null;
    render(); afterResults();
  }

  function openTeamOut() {
    const T = state.T; const t = getTeam(T.managed);
    openModal(`${modalHead('Your team are out', '')}<div class="modal-body" style="text-align:center">${badge(t, 'xl')}<h3 style="font-family:var(--display);font-size:26px;margin:12px 0 4px">${esc(t.name)}</h3><p class="muted">They have no remaining series in this tournament.</p></div>
      <div class="modal-foot">${T.career ? '<button class="btn" data-action="career-out-sim">Simulate the rest</button><button class="btn primary" data-action="continue-neutral">Keep watching</button>' : '<button class="btn" data-action="replay-team">Replay this team</button><button class="btn primary" data-action="continue-neutral">Continue neutrally</button>'}</div>`, { size: 'sm' });
  }

  /** How rare / spectacular each goal style is (a bonus when picking the goal of the tournament). */
  const STYLE_RARITY = { rotor: 39, somersault: 42, cartwheel: 37, scoop: 25, backhand: 33, slingshot: 28, moonwalk: 40, lasso: 37, vortex: 41, wiggle: 27, twister: 48, helix: 52, loop: 53, carousel: 49, hesi: 45, bank: 44, maktuf: 54, murie: 52, shay: 55, jakze: 52, rapid: 50, tko: 50, evample: 54, cabbage: 56, purple: 55, mustypop: 44, airstall: 43, pogo: 46, turtle: 54, ceilpinch: 42, helicarry: 38, snapcarry: 34, slowcarry: 31, pendcarry: 33, knifeaerial: 26, tornadoaerial: 28, switchaerial: 27, revmusty: 32, f45: 25, f135: 30, corkscrew: 34, spin90: 27, lean: 25, skid: 22, twisty: 27, patient: 28, fakeside: 27, topcorner: 20, counter: 14, buzzer: 30, tapin: 2, emptynet: 2, screamer: 26, tripletap: 50, psycho: 54, arsenalreset: 46, overreset: 44, barrelreset: 43, twistreset: 45, stallreset: 46, sidereset: 43, airmusty: 40, airside: 32, invcarry: 34, knifecarry: 33, switchcarry: 33, invaerial: 24, front: 20, snap: 21, mawkzy: 24, f90: 26, side: 23, hook: 25, dive: 23, jzr: 27, delaymusty: 34, musty180: 38, suffo: 34, f270: 36, classy: 37, tornadof: 36, windmill: 38, barrel: 35, bismillah: 38, dpop: 24, cornerread: 30, wallread: 28, ceilread: 34, slam: 26, invshot: 28, backwards: 30, postin: 18, barin: 20, bouncein: 14, lob: 22, giveandgo: 24, tictactoe: 30, fifty: 6, solorun: 28, rebound: 6, demoplay: 12, triplereset: 52, helireset: 45, tornado: 33, lateflick: 25, doublereset: 46, mustyreset: 44, wallair: 30, groundpinch: 30, ceiling: 42, flipreset: 38, musty: 32, breezi: 32, teampinch: 30, kuxir: 30, r180: 26, airdribble: 24, doubletap: 26, backboard: 24, airroll: 20,
    wallshot: 18, longrange: 18, cornerpinch: 16, aerialredirect: 14, aerial: 12, flick: 20, pinch: 10, doublejump: 8, onetimer: 8, chip: 8, bounce: 8, speedflip: 8, redirect: 6, kickoff: 6, halfvolley: 2, power: 0 };
  /* the mechanics seen in matches that were watched (js/phys/physpitch.js calls them), for the log on the Freestyle page */
  const mechSeen = (() => { try { return JSON.parse(localStorage.getItem('rlsim.mech') || '{}') || {}; } catch (e) { return {}; } })(); let mechT = 0;
  window.RLMechLog = (k) => { if (!mechSeen[k]) { const n = Object.keys(mechSeen).length + 1; if (n === 25 || n === 75 || n === 125) achUnlock('mech' + n); } mechSeen[k] = (mechSeen[k] || 0) + 1; if (!mechT) mechT = setTimeout(() => { mechT = 0; try { localStorage.setItem('rlsim.mech', JSON.stringify(mechSeen)); } catch (e) { /* storage full or blocked */ } }, 4000); };
  window.RLMechSeen = () => mechSeen;
  /** How often physics games produce each goal style (physics/validate/goalstyles.js: 42 games per mode, the styles
      js/phys/physpitch.js reads off what happened), solo goals and assisted goals apart. Kickoff goals are left out: a simulated goal's clock time is not a kickoff's. */
  const PHYS_STYLES = {
    1: { solo: [['flick', 18], ['power', 15], ['halfvolley', 13], ['aerial', 12], ['airdribble', 12], ['musty', 8], ['flipreset', 5], ['doubletap', 3], ['longrange', 3]] },
    2: { solo: [['halfvolley', 11], ['flick', 9], ['aerial', 8], ['airdribble', 8], ['flipreset', 6], ['musty', 4], ['power', 2], ['longrange', 1]],
      assist: [['backboard', 4], ['flipreset', 2], ['aerialredirect', 2], ['onetimer', 1], ['halfvolley', 2]] },
    3: { solo: [['aerial', 13], ['airdribble', 12], ['halfvolley', 9], ['flick', 6], ['flipreset', 5], ['helireset', 0.9], ['tornado', 0.5], ['r180', 0.7], ['lateflick', 0.6], ['counter', 2.4], ['screamer', 1], ['ceilpinch', 1.4], ['pogo', 0.4], ['cabbage', 0.5], ['maktuf', 0.4], ['twister', 0.7], ['carousel', 0.6], ['loop', 0.6], ['helix', 0.6], ['hesi', 0.7], ['bank', 0.2], ['rotor', 0.7], ['moonwalk', 0.7], ['wiggle', 0.6], ['cartwheel', 0.7], ['slingshot', 0.6], ['scoop', 0.8], ['somersault', 0.8], ['backhand', 0.6], ['vortex', 0.8], ['lasso', 0.5], ['murie', 0.4], ['jakze', 0.2], ['evample', 0.3], ['turtle', 0.2], ['purple', 0.2], ['mustypop', 0.6], ['airstall', 0.4], ['snapcarry', 0.6], ['slowcarry', 0.6], ['pendcarry', 0.5], ['helicarry', 0.3], ['knifeaerial', 0.6], ['tornadoaerial', 0.6], ['switchaerial', 0.4], ['spin90', 0.3], ['corkscrew', 0.2], ['revmusty', 0.2], ['f135', 0.2], ['topcorner', 0.6], ['emptynet', 0.4], ['tapin', 0.6], ['postin', 3], ['barin', 1.6], ['rebound', 2.4], ['fifty', 2], ['bouncein', 2], ['wallread', 1.4], ['cornerread', 1.2], ['ceilread', 1], ['slam', 1.4], ['lob', 1.5], ['solorun', 0.6], ['invaerial', 1.2], ['invcarry', 0.6], ['knifecarry', 0.4], ['switchcarry', 0.4], ['arsenalreset', 0.4], ['barrelreset', 0.3], ['twistreset', 0.3], ['stallreset', 0.3], ['mawkzy', 0.5], ['f90', 0.3], ['tornadof', 0.3], ['classy', 0.2], ['psycho', 0.2], ['tripletap', 0.1], ['backwards', 0.3], ['invshot', 0.4], ['triplereset', 0.1], ['doubletap', 4], ['power', 4], ['musty', 2], ['breezi', 1], ['airroll', 2], ['longrange', 1], ['ceiling', 1], ['kuxir', 4], ['groundpinch', 1], ['mustyreset', 1]],
      assist: [['aerialredirect', 7], ['giveandgo', 2.6], ['tictactoe', 0.6], ['postin', 1.4], ['fifty', 0.8], ['slam', 0.6], ['backboard', 8], ['halfvolley', 8], ['aerial', 4], ['redirect', 3], ['airdribble', 2], ['flipreset', 2], ['onetimer', 1], ['flick', 1], ['musty', 1]] },
  };
  /** A style for a goal that was simulated without being watched: drawn from what physics games really produce in
      that mode (assisted goals from the assisted mix), so the made-up styles are as common as the real ones. */
  function goalStyleFor(e, mode, who) {
    const RS = window.RLStats, pick = (w0) => { const w = RS && who ? w0.map(([k, q]) => [k, q * RS.goalKind(who, k)]) : w0; const tot = w.reduce((a, x) => a + x[1], 0); let r = Math.random() * tot; for (const [k, p] of w) { if ((r -= p) <= 0) return k; } return w[0][0]; };
    const M = PHYS_STYLES[mode] || PHYS_STYLES[3];
    return pick(e.assist && (M.assist || PHYS_STYLES[3].assist) || M.solo);
  }
  /* ---------------- top 10 goals of an event: by how difficult the mechanics in them are ----------------
     Every mechanic has a difficulty from 0 to 10. The hardest one in a goal counts in full, each one more counts for less (a second one half);
     speed only decides between equals. */
  const MECH_DIFF = { airdribble: 5, flipreset: 7, doubletap: 5.5, tripletap: 8.5, ceiling: 5.5, musty: 5, breezi: 5.5, kuxir: 6, ceilpinch: 7.5, groundpinch: 5, triplereset: 9.5, doublereset: 8.5, mustyreset: 8.5, turtle: 8.5, groundpop: 2.5, wallair: 5.5, flick: 3, bank: 5, tornado: 6, r180: 4.5, lateflick: 4, invaerial: 4, knifeaerial: 4, tornadoaerial: 4.5, switchaerial: 4.5, cornerread: 4, wallread: 3.5, ceilread: 4.5, fullfield: 8, wallskim: 5.5, ceilskim: 6.5, boardskim: 6, aerialredirect: 5, teampass: 3, boardpass: 5.5, steal: 4.5, kickoffgoal: 5 };
  const mechDiff = (k) => MECH_DIFF[k] != null ? MECH_DIFF[k] : Math.round((STYLE_RARITY[k] || 0) / 6 * 10) / 10, DIFF_W = [1, 0.5, 0.3, 0.2, 0.1];
  const isMech = (k) => !!(window.RLBots && (window.RLBots.MECH || {})[k]) || k in MECH_DIFF;
  const mechsOf = (e) => { const l = (e.facts && e.facts.mech) || e.combo || []; return l.length ? l : e.style && isMech(e.style) ? [e.style] : []; };
  const diffOf = (e) => Math.round((mechsOf(e).map(mechDiff).sort((a, b) => b - a).reduce((t, d, i) => t + d * (DIFF_W[i] || 0.1), 0) + 3 * Math.max(0, ((e.facts || {}).reset || 0) - 1)) * 10) / 10; // (every real flip reset after the first: 3 more)
  const mechName = (k) => ((window.RLPhysPitch && window.RLPhysPitch.MECH) || {})[k] || (((window.RLPitch && window.RLPitch.STYLES) || {})[k] || {}).label || k;
  /** A recording as text: every number of its frames in two bytes (about half of what it takes as JSON). */
  function packReel(q) {
    if (!q || q.z || !q.frames || !q.frames.length) return q; const w = q.frames[0].length, B = new Uint8Array(q.frames.length * w * 2); let i = 0;
    q.frames.forEach((f) => { for (let k = 0; k < w; k++) { const dir = k > 2 && (k - 3) % 10 > 2 && (k - 3) % 10 < 9, v = Math.round((f[k] || 0) * (dir ? 100 : 1)) + 32768; B[i++] = v & 255; B[i++] = (v >> 8) & 255; } });
    let t = ''; for (let j = 0; j < B.length; j += 8192) t += String.fromCharCode.apply(null, B.subarray(j, j + 8192)); return Object.assign({}, q, { frames: undefined, z: btoa(t), w });
  }
  function unpackReel(q) {
    if (!q || !q.z) return q; const t = atob(q.z), F = []; let i = 0;
    while (i < t.length) { const f = []; for (let k = 0; k < q.w; k++) { const v = t.charCodeAt(i) + t.charCodeAt(i + 1) * 256 - 32768, dir = k > 2 && (k - 3) % 10 > 2 && (k - 3) % 10 < 9; f.push(dir ? v / 100 : v); i += 2; } F.push(f); }
    const o = Object.assign({}, q, { frames: F }); delete o.z; delete o.w; return o;
  }
  /** Only the last n frames (the pads' clock moves with them). */
  /** How many pictures of a goal are kept: from a second and a half before its first move on, 6 seconds or more (30 a second). */
  const reelLen = (e) => { const at = (e.facts && e.facts.at) || []; return Math.max(180, Math.min(330, Math.round((Math.max(0, ...at) + 1.5) * 30))); };
  function cutReel(q, n) { const c = q.frames.length - n; if (c <= 0) return q; const t = c / (q.fps || 30); return Object.assign({}, q, { frames: q.frames.slice(c), pads: q.pads && q.pads.map((x) => [x[0], Math.max(0, Math.round((x[1] - t) * 10) / 10), x[1] < t ? Math.max(0, x[2] - (t - x[1])) : x[2]]) }); }
  /* ---------------- the goal library (js/phys/goalbank.js): hundreds of goals played in the physics engine, found with a long search - double and triple resets, from one end
     of the pitch to the other, off the ceiling, skims, double taps ... against a keeper and a defender. Loaded when it is needed. A goal nobody watched becomes one of
     them: the players of the match take the cars, the pitch is turned and mirrored as it has to be. */
  const LIB = 9; // (goes up when the library is made anew)
  let BANK = null, bankP = null;
  function loadBank() {
    if (bankP) return bankP; if (typeof DecompressionStream !== 'function') return (bankP = Promise.resolve(null));
    return (bankP = new Promise((res) => { if (window.RLGoalBank) return res(); const s = document.createElement('script'); s.src = 'js/phys/goalbank.js'; s.onload = () => res(); s.onerror = () => res(); document.head.appendChild(s); }).then(async () => {
      const t = window.RLGoalBank; if (!t) return null; window.RLGoalBank = null; const b = atob(t), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      const a = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = a[0] + a[1] * 256 + a[2] * 65536 + a[3] * 16777216, head = JSON.parse(new TextDecoder().decode(a.subarray(4, 4 + n)));
      let o = 4 + n; head.forEach((g, i) => { g.at = o; g.id = i; o += g.b; }); BANK = { head, a }; return BANK;
    }).catch(() => null));
  }
  /** The recording of a library goal: k = { i: its number, side, n: players a team, m: mirrored, names: of all cars, the scorer's own place first in line }. */
  function bankReel(k) {
    let g = BANK && BANK.head[k.i]; if (g && k.c && k.c !== g.m.join() + g.k) g = BANK.head.find((x) => x.m.join() + x.k === k.c); /* (the library has changed since) */ if (!g) return null; const a = BANK.a, F = Array.from({ length: g.n }, () => new Array(g.w)); let o = g.at;
    for (let c = 0; c < g.w; c++) { const q = (c - 3) % 10, dir = c > 2 && q > 2 && q < 9; let p = 0; for (let f = 0; f < g.n; f++) { let z = 0, s = 0, b; do { b = a[o++]; z += (b & 127) * 2 ** s; s += 7; } while (b > 127); p += z % 2 ? -(z + 1) / 2 : z / 2; F[f][c] = dir ? p / 100 : p; } }
    // whose cars: the scorer first, then those of his side; of the others the ones that were closest to the ball at the end (they are the ones he beat)
    const last = F[g.n - 1], away = (j) => Math.hypot(last[3 + j * 10] - last[0], last[4 + j * 10] - last[1]), at = [g.i].concat([0, 1, 2].filter((j) => j !== g.i)).slice(0, k.n), df = [3, 4, 5].sort((x, y) => away(x) - away(y)).slice(0, k.n);
    const mine = []; at.forEach((j, x) => { mine[x === 0 ? k.w : x <= k.w ? x - 1 : x] = j; }); if (k.pw != null && g.p != null && mine.includes(g.p)) { const z = mine.indexOf(g.p); [mine[z], mine[k.pw]] = [mine[k.pw], mine[z]]; } /* (the car that passed gets the name of the assist) */ const cars = k.side === 'A' ? mine.concat(df) : df.concat(mine), t = k.side === 'A' ? 1 : -1, m = k.m ? -t : t;
    const fr = F.map((f) => { const r = [f[0] * t, f[1] * m, f[2]]; cars.forEach((j) => { const q = 3 + j * 10; r.push(f[q] * t, f[q + 1] * m, f[q + 2], f[q + 3] * t, f[q + 4] * m, f[q + 5], f[q + 6] * t, f[q + 7] * m, f[q + 8], f[q + 9]); }); return r; });
    return { fps: 30, boost: true, n: cars.length, sides: cars.map((c, x) => (x < k.n ? 'A' : 'B')), names: k.names, frames: fr, pads: null };
  }
  const reelOf = (r) => (!r ? null : r.bk ? bankReel(r.bk) : unpackReel(r.reel));
  const BANK_KEY = 'rlsim.goalbank', bankUsed = (bg) => { try { return JSON.parse(localStorage.getItem(BANK_KEY + (bg ? '.bg' : '')) || '[]'); } catch (e) { return []; } };
  /** What kind of goal it is. A top 10 has as many kinds as there are. */
  const goalKind = (g) => { const h = (r) => g.m.some((k) => r.test(k)); if (g.p != null || g.q != null) return (g.m.find((k) => /^(kickoffgoal|steal|boardpass|teampass)$/.test(k)) || 'teampass') + (g.r ? ' reset' : ''); return g.r > 2 ? (h(/^psycho$/) ? 'psycho triple' : h(/^wallair$/) ? 'wall triple' : 'triple') : g.r > 1 && h(/^ceilread$/) && !h(/^(psycho|wallair|ceiling|airdribble)$/) ? 'ceiling double' : h(/^psycho$/) ? (g.r > 1 ? 'psycho double' : g.r ? 'psycho reset' : 'psycho') : g.r && h(/^ceilread$/) && !h(/^(wallair|ceiling|airdribble)$/) ? 'ceiling reset' : h(/kuxir|pinch$/) ? 'pinch' : g.r > 1 ? 'multi' : h(/skim$/) ? 'skim' : !g.r && h(/read$/) ? 'read' : h(/^(double|triple)tap$/) ? 'tap' : h(/^ceiling$/) ? 'ceiling' : h(/^groundpop$/) ? 'pop' : h(/^fullfield$/) ? 'full' : h(/carry$|^tornado$/) ? 'carry' : h(/^wallair$/) ? 'wall' : 'air'; };
  const OPENING = /^(wallair|airdribble|fullfield|ceiling|groundpop|teampass|aerialredirect|boardpass|steal|kickoffgoal)$/;
  /** How the attack came about: who or what the ball came from. No two or three of these a list. */
  const builtFrom = (g) => ['kickoffgoal', 'steal', 'boardpass', 'teampass', 'psycho', 'ceilread', 'ceiling', 'wallread', 'cornerread', 'wallair', 'groundpop', 'fullfield'].find((k) => g.m.includes(k)) || (g.z ? 'floor' : 'air');
  /**
   * n goals out of the library (N players a side), like a casting: first one goal of every kind, then a second one, and no mechanic more than twice, as long as that
   * works out. Goals of the last 13 events do not come again, older ones only when their kind would be missing otherwise. Goals without a reset: three of ten at the most; those out of whole matches only with everybody there (g.o: one player's own work).
   */
  /** Goals of the library that made a season's top 10 in the last two seasons: they sit out (otherwise every season's list would be the same ten). */
  const REST_KEY = 'rlsim.goalrest', resting = () => { try { return new Set(JSON.parse(localStorage.getItem(REST_KEY) || '{}').l || []); } catch (e) { return new Set(); } };
  function drawBank(n, seen, N, bg, can) { // can: how many goals of the event had a pass before them, and how many came right after a kick-off
 // (bg: for an event that is only simulated. It has a memory of its own)
    const cb = {}, left = Object.assign({ pass: 0, kick: 0 }, can), fits = (g) => (g.p == null && g.q == null ? 0 : N < 3 ? 1 : g.m.includes('kickoffgoal') ? left.kick < 1 : g.p != null && left.pass < 1); /* (with fewer players on the pitch somebody would be missing) */
    const byId = BANK.byId || (BANK.byId = BANK.head.slice()), used = bankUsed(bg), runs = new Set(used.slice(-50).map((id) => (byId[id] || {}).u)), /* (goals that start the same way: not again in the next five events) */ lately = {}, keep = Math.max(0, BANK.head.length - 40), old = new Set(used.slice(-Math.min(keep, 400))), late = new Set(used.slice(-Math.min(keep, 130))), out = [], cs = new Set(), kinds = {}, ms = Object.assign({}, seen); let plain = 0; const rest = resting();
    used.slice(-60).forEach((id) => ((byId[id] || {}).m || []).forEach((x) => { lately[x] = (lately[x] || 0) + 1; })); // (what the last six events were full of comes up less)
    BANK.head.forEach((g) => { if (!g.kd) { g.kd = goalKind(g); g.cb = builtFrom(g); } });
    while (out.length < n) {
      let top = null; for (let lv = 0; lv < 5 && !top; lv++) { // (level by level a little less strict)
        let tv = -1; BANK.head.forEach((g) => {
          if (fits(g) || (cb[g.cb] || 0) > 1 + (lv >> 1) || rest.has(g.m.join() + g.k) || (lv ? late : old).has(g.id) || out.includes(g) || (!g.r && (plain >= Math.ceil(n * (g.cb && /^(kickoffgoal|steal|boardpass|teampass)$/.test(g.cb) ? 0.4 : 0.3)) || (N < 3 && !g.o))) || (kinds[g.kd] || 0) > (lv > 3 ? 9 : lv >> 1)) return; const c = g.m.slice().sort().join(); if (cs.has(c) || out.some((x) => x.u === g.u) || (lv < 4 && runs.has(g.u)) || (lv < 4 && g.m.some((k) => !OPENING.test(k) && (ms[k] || 0) >= 2 + (lv & 1)))) return;
          const fresh = g.m.reduce((a, x) => a + (OPENING.test(x) ? 0.3 : 1) / (1 + 2.5 * (ms[x] || 0)) / (1 + 0.18 * (lately[x] || 0)), 0) / g.m.length, v = (0.3 + Math.random()) * (0.15 + fresh) * (g.d / 12) ** 1.5 * (g.p == null && g.q == null ? 1 : g.r ? 2.6 : 1.3); /* (goals with somebody else in them are few: they come up a bit more) */ if (v > tv) { tv = v; top = g; } });
      }
      if (!top) break; out.push(top); cb[top.cb] = (cb[top.cb] || 0) + 1; if (top.m.includes('kickoffgoal')) left.kick--; else if (top.p != null) left.pass--; if (!top.r) plain++; kinds[top.kd] = (kinds[top.kd] || 0) + 1; cs.add(top.m.slice().sort().join()); top.m.forEach((x) => { ms[x] = (ms[x] || 0) + 1; });
    }
    try { localStorage.setItem(BANK_KEY + (bg ? '.bg' : ''), JSON.stringify(used.concat(out.map((g) => g.id)).slice(-500))); } catch (e) { /* storage full or blocked */ } return out;
  }
  /** The goals nobody watched that make the list: each of them becomes a goal of the library. */
  function fillTop(T, bg) {
    if (!BANK || !T || !T.finished || T.topDone === 2 || T.archived) return false; const sd = sideOf(T), N = sd ? sd.mode : 3, L = [], seen = {}; let ok = 0;
    evGoals(T, (e, m) => { if (e.facts) { if (gotOk(e)) { ok++; mechsOf(e).forEach((k) => { seen[k] = (seen[k] || 0) + 1; }); } return; } if (!getTeam(e.side === 'A' ? m.a : m.b).players.slice(0, N).some((p) => p.name === e.scorer)) return; /* (a substitute: not in the picture) */ L.push({ e, m, v: Math.random() + (e.assist ? 0 : 3) + (e.ot ? 0.35 : 0) + (/final/i.test(m.roundName || m.label || '') ? 0.35 : 0) }); });
    // at most two goals a scorer. Which goal of the event becomes which of the library: a pass needs an assist, a goal straight from the kick-off one that came seconds after it
    const who = {}, all = L.sort((a, b) => b.v - a.v).filter((x) => { who[x.e.scorer] = (who[x.e.scorer] || 0) + 1; return who[x.e.scorer] <= 2; }), ko = new Set(), n9 = Math.max(5, 10 - ok);
    Object.values(T.matches).forEach((m) => ((m.result && m.result.games) || []).forEach((g) => { let t0 = 0; (g.events || []).filter((e) => e.type === 'goal').forEach((e) => { if (e.t - t0 < 11 && e.t > t0) ko.add(e); t0 = e.t; }); }));
    const mate = (x) => x.e.assist && getTeam(x.e.side === 'A' ? x.m.a : x.m.b).players.slice(0, N).some((p) => p.name === x.e.assist), can = { pass: Math.min(4, all.filter((x) => mate(x) && !ko.has(x.e)).length), kick: Math.min(1, all.filter((x) => ko.has(x.e) && mate(x)).length) };
    const goals = drawBank(Math.min(n9, all.length), seen, N, bg, can), taken = new Set(), need = (g) => (g.m.includes('kickoffgoal') ? 3 : g.p != null ? 2 : 0), pairs = [];
    goals.slice().sort((a, b) => need(b) - need(a)).forEach((g) => { const w = need(g), k = all.find((x) => !taken.has(x) && (w === 3 ? ko.has(x.e) && (g.p == null || mate(x)) : w === 2 ? mate(x) && !ko.has(x.e) : !x.e.assist)) || (w ? null : all.find((x) => !taken.has(x))); if (k) { taken.add(k); pairs.push([k, g]); } }); T.reels = T.reels || {};
    pairs.forEach(([{ e, m }, g], i) => {
      const A = getTeam(m.a), B = getTeam(m.b), ps = [A, B].map((t) => t.players.slice(0, N).map((p) => p.name)), n = Math.min(N, ps[0].length, ps[1].length), mine = ps[e.side === 'A' ? 0 : 1], w = mine.indexOf(e.scorer), pw = g.p != null ? mine.indexOf(e.assist) : -1; if (w < 0 || w >= n) return;
      Object.assign(e, { style: g.s, speed: g.k, facts: { mech: g.m.slice(), at: (g.a || []).slice(), foes: Math.min(g.f, n), reset: g.r } }); delete e.combo; const id = 'b' + Date.now().toString(36) + i; T.reels[id] = { v: 0, d: diffOf(e), cut: 1, bk: { i: g.id, c: g.m.join() + g.k, side: e.side, n, w, pw: pw >= 0 && pw < n ? pw : undefined, m: Math.random() < 0.5, names: ps[0].slice(0, n).concat(ps[1].slice(0, n)) } }; e.reelId = id;
    });
    T.topDone = 2; T.topLib = LIB; keepTop(T, bg); return true;
  }
  const evGoals = (T, f) => (T.order || []).forEach((id) => { const m = T.matches[id]; if (m && m.result && !m.result.bye && m.result.games) m.result.games.forEach((g, gi) => (g.events || []).forEach((e) => { if (e.type === 'goal') f(e, m, gi); })); });
  const canPlayOut = () => !!(window.RLPhysPitch && window.RLPhysPitch.available());
  /** The list: [{ n: scorer, a, d: difficulty, mech, sp, t, ot, side, score, m: match, gi, reelId }], the most difficult first. */
  function topGoals(T) {
    if (!T) return []; if (T.topGoals) return T.topGoals; const l = [], any = canPlayOut();
    evGoals(T, (e, m, gi) => { if (any ? !gotOk(e) : !/reset$|^(psycho|kuxir|groundpinch|ceilpinch|aerialredirect)$/.test(e.style)) return; /* (what a simulated goal looked like is not known until it has been played out) */ const d = diffOf(e); if (d > 0) l.push({ n: e.scorer, a: e.assist, d, mech: mechsOf(e), st: e.style, sp: e.speed, t: e.t, ot: e.ot, side: e.side, score: e.score, m: m.id, gi, reelId: e.reelId, foes: (e.facts || {}).foes, rs: (e.facts || {}).reset, at: (e.facts || {}).at }); });
    return l.sort((a, b) => b.d - a.d || b.sp - a.sp).slice(0, 10);
  }
  /** Goals that were only simulated: ten candidates are played out in the physics engine - the same teams, the same scorer - and become what happened there,
      with their recording. In slices, in the background; it waits while a replay is on and stops for a live match. */
  let topJob = null;
  function playOutTop(T) {
    if (T && T.finished && !T.archived && T.topDone === 2 && T.topLib !== LIB && T.reels) { // a list with goals of an older library (short clips, names that did not fit): those are drawn again
      const old = Object.keys(T.reels).filter((k) => T.reels[k].bk); if (old.length) { evGoals(T, (e) => { if (old.includes(e.reelId)) { delete e.facts; delete e.reelId; } }); old.forEach((k) => delete T.reels[k]); T.topDone = 0; } else T.topLib = LIB;
    }
    if (!T || !T.finished || T.topDone === 2 || T.archived || !canPlayOut()) return null; if (topJob && topJob.T === T && !topJob.dead) return topJob;
    if (fillTop(T)) { if (state.T === T) save(); return null; } if (!bankP || !bankP.done) { const W = topJob = { T, i: 0, n: 10, over: false, dead: false, wait: true, on: [] }; loadBank().then(() => { bankP.done = true; W.over = W.dead = true; const next = playOutTop(T); if (next) next.on = W.on; W.on.slice().forEach((f) => { try { f(); } catch (e) { /* the screen is gone */ } }); }); return W; }
    if (topJob) topJob.dead = true; const side = sideOf(T), mode = side ? side.mode : 3, L = [];
    evGoals(T, (e, m) => { if (e.facts) return; if (!e.style) e.style = goalStyleFor(e, mode, (getTeam(e.side === 'A' ? m.a : m.b) || { players: [] }).players.find((p) => p.name === e.scorer)); L.push({ e, m, v: (STYLE_RARITY[e.style] || 0) + e.speed * 0.3 + (e.assist ? 0 : 8) + (e.ot ? 10 : 0) }); });
    const J = topJob = { T, i: 0, k: 0, list: L.sort((a, b) => b.v - a.v).slice(0, 16), dead: false, on: [], seen: {} }; J.n = Math.min(10, J.list.length); // (some to spare: now and then none goes in)
    const tell = () => J.on.slice().forEach((f) => { try { f(J); } catch (e) { /* the screen is gone */ } });
    const end = () => { J.dead = J.over = true; T.topDone = 2; { const R = T.reels || {}, keep = new Set(topGoals(T).map((x) => x.reelId).concat(Object.keys(R).sort((x, y) => R[y].v - R[x].v).slice(0, 3))); Object.keys(R).forEach((k) => { if (!keep.has(k)) delete R[k]; }); } if (state.T === T) save(); keepTop(T); tell(); };
    let P = null, t0 = 0, top = null; const nextOne = () => { { const f = J.list[J.k].e.facts; if (f) { J.i++; f.mech.concat('=' + f.mech.slice().sort().join('+')).forEach((k) => { J.seen[k] = (J.seen[k] || 0) + 1; }); } } J.k++; P = top = null; tell(); };
    const step = () => {
      if (J.dead) return; if (state.T !== T) { J.dead = true; return; } if (J.i >= J.n || J.k >= J.list.length) return end();
      if (live || J.hold || document.querySelector('.cer-replay')) return setTimeout(step, 400); // (the engine is in use, or somebody is watching)
      const q = J.list[J.k]; if (q.e.facts) { nextOne(); return setTimeout(step, 0); } // (played out meanwhile: the goal of the tournament)
      try {
        if (!P) { P = new window.RLPhysPitch(null, getTeam(q.m.a), getTeam(q.m.b)); t0 = 0; }
        if (P.failed) return end(); if (!P.ready) return setTimeout(step, 30); if (!t0) t0 = Date.now(); P.quiet = true;
        const hit = P.trickGoal(q.e.side, 12, getTeam(q.m.a), getTeam(q.m.b), 2, { seen: J.seen }), age = Date.now() - t0; if (hit && (!top || diffOf(hit.event) > diffOf(top.event))) top = hit;
        if ((top && age > 1200) || age > 25000) {
          if (top) { const h = relabel(top, q.e), e = q.e, id = 'r' + Date.now().toString(36) + Math.floor(Math.random() * 1e4); Object.assign(e, { style: h.event.style, facts: h.event.facts, speed: h.event.speed }); delete e.combo; (T.reels = T.reels || {})[id] = { v: 0, d: diffOf(e), cut: 1, reel: packReel(cutReel(h.reel, reelLen(e))) }; e.reelId = id; }
          nextOne();
        }
      } catch (err) { nextOne(); }
      setTimeout(step, 0);
    };
    setTimeout(step, 50); return J;
  }
  /** A career event is archived when it ends: its top 10 goes with it, recordings included. */
  function keepTop(T, bg) { // bg: an event nobody had open. Its goals are kept as their place in the library, not as recordings (a season has dozens of events)
    if (!T.uid || (!T.career && !bg) || !window.RLRewatch) return; const l = topGoals(T).map((x) => { const r = x.reelId && T.reels ? T.reels[x.reelId] : null; return Object.assign({}, x, bg && r && r.bk ? { bk: r.bk } : { reel: r ? packReel(reelOf(r)) : null }); });
    if (l.length && bg) window.RLRewatch.db.put('events', 'top|' + T.uid, { l }).catch(() => {}); /* (at once: behind it in the queue there can be dozens of events) */ else if (l.length) archQ = archQ.then(() => window.RLRewatch.db.put('events', 'top|' + T.uid, { l })).catch(() => {});
  }
  /* ---------- the goals of a season (career) ----------
     After every event its top 10 goes up against the season's list: the ten with the highest difficulty stay, whichever event they are from and however many of them. Each is
     kept with everything its replay needs, so that the list is ready when the season ends. Left out: the same attack a second time (the recordings come from a library). */
  const seasonKey = (arch, se) => 'season|' + arch + '|' + se;
  const clipOf = (x, T) => { const r = x.bk ? { bk: x.bk } : x.reelId && T.reels ? T.reels[x.reelId] : null, g = r && r.bk && BANK ? BANK.head.find((q) => q.m.join() + q.k === r.bk.c) : null; return g ? 'run' + g.u : 'own' + (T.uid || '') + (x.reelId || x.n + x.t); };
  /** An event's ten, ready for the season's list (at once, while its teams are still what they were). */
  function seasonRows(T, meta) {
    return topGoals(T).map((x, i) => { const r = x.reelId && T.reels ? T.reels[x.reelId] : null, g = topGoal(T, i, true); if (!g || !(x.reel || r || x.bk)) return null; const slim = (t) => (t ? Object.assign({}, t, { players: (t.players || []).slice(0, 4).map((p) => ({ name: p.name, rating: p.rating, flag: p.flag, country: p.country })) }) : t); return { x: Object.assign({}, x, { reel: undefined, bk: undefined }), g: Object.assign(g, { A: slim(g.A), B: slim(g.B), reel: null }), d: x.d, sp: x.sp, ev: meta.title, uid: T.uid, clip: clipOf(x, T), c: ((r || x).bk || {}).c || '', from: () => x.reel || packReel(reelOf(r || { bk: x.bk })) }; }).filter(Boolean);
  }
  async function seasonAdd(rows, meta) {
    const D = window.RLRewatch.db, key = seasonKey(meta.arch, meta.season), S = (await D.get('events', key)) || { l: [], n: 0, done: [] }; if (!rows.length || S.done.includes(rows[0].uid)) return;
    const best = {}; S.l.concat(rows).sort((a, b) => b.d - a.d || b.sp - a.sp).forEach((q) => { if (!best[q.clip]) best[q.clip] = q; });
    S.l = Object.values(best).sort((a, b) => b.d - a.d || b.sp - a.sp).slice(0, 10).map((q) => { if (!q.from) return q; const reel = q.from(), o = Object.assign({}, q, { reel }); delete o.from; return reel ? o : null; }).filter(Boolean);
    S.n++; S.done.push(rows[0].uid); await D.put('events', key, S);
  }
  /** A finished event of a career: the top 10 is made now if nobody has looked at it yet, and its goals run for the season's list. */
  function seasonEvent(T, meta) {
    archQ = archQ.then(async () => {
      await seasonRest(meta); await loadBank(); if (bankP) bankP.done = true; if (T.finished && T.topDone !== 2 && BANK) fillTop(T, state.T !== T); const rows = seasonRows(T, meta); await seasonPast(meta); await seasonAdd(rows, meta);
    }).catch(() => {});
  }
  /** At the first event of a season: the goals of the last two lists get their rest. */
  async function seasonRest(meta) {
    const k = meta.arch + '|' + meta.season; try { if (JSON.parse(localStorage.getItem(REST_KEY) || '{}').k === k) return; } catch (e) { /* made anew */ }
    const l = []; for (const y of [1, 2]) { const S = await window.RLRewatch.db.get('events', seasonKey(meta.arch, meta.season - y)); ((S && S.l) || []).forEach((q) => q.c && l.push(q.c)); }
    try { localStorage.setItem(REST_KEY, JSON.stringify({ k, l })); } catch (e) { /* storage full or blocked */ }
  }
  /** A season that was under way before there was this list: the events that have their top 10 stored are added first. */
  async function seasonPast(meta) {
    const D = window.RLRewatch.db, key = seasonKey(meta.arch, meta.season); if (await D.get('events', key)) return; await D.put('events', key, { l: [], n: 0, done: [] });
    const l = ((await D.get('events', 'idx|' + meta.arch)) || []).filter((x) => x.season === meta.season && x.uid);
    for (const row of l) { const tg = await D.get('events', 'top|' + row.uid), r = tg && tg.l && (await D.get('events', row.key)); if (!r || !r.json) continue; const T = JSON.parse(r.json); T.topGoals = tg.l; T.uid = row.uid; await seasonAdd(seasonRows(T, { title: row.title }), meta); }
  }
  /** The list of a season: { l: the goals, n: events so far }, or null. */
  async function seasonTop(arch, se) { if (!arch || !window.RLRewatch) return null; await archQ; const S = await window.RLRewatch.db.get('events', seasonKey(arch, se)).catch(() => null); return S && S.l && S.l.length ? S : null; }
  const seasonGoal = (q) => Object.assign({}, q.g, { reel: unpackReel(q.reel), label: q.ev + ' · ' + q.g.label });
  function seasonRow(q, i, cer) {
    const x = q.x, t = (x.side === 'A' ? q.g.A : q.g.B) || {}, o = (x.side === 'A' ? q.g.B : q.g.A) || {}, p = (t.players || []).find((z) => z.name === x.n) || {};
    return `<button type="button" class="tg-r${i < 3 ? ' p' + (i + 1) : ''}" ${cer ? `data-i="${i}"` : `data-action="season-watch" data-v="${i}"`} aria-label="Watch goal ${i + 1}: ${esc(x.n)}"><i class="tg-n">${i + 1}</i><span class="tg-b">${badge(t, 'sm')}</span><span class="tg-w"><b>${p.flag ? esc(p.flag) + ' ' : ''}${esc(x.n)}</b><em>${window.RLPhysPitch.moves(x.mech, (k) => esc(mechName(k)))}</em><small class="tg-ev">${esc(q.ev.replace(/^RLCS \d{4} · /, ''))}</small><small>${esc(t.name || '')} vs ${esc(o.name || '')} · ${esc(q.g.label)} · ${x.sp} km/h${x.foes ? ` · past ${x.foes} defender${x.foes === 1 ? '' : 's'}` : ''}</small></span><span class="tg-d"><b>${x.d.toFixed(1)}</b><small>difficulty</small></span><span class="tg-p">${window.RLIcon('play')}</span></button>`;
  }
  /** For awards night (js/ceremony.js): the same as an event's list. */
  const seasonShow = (S, se) => ({ title: () => `Top ${S.l.length} goals of RLCS ${se}`, rows: () => S.l.map((q, i) => seasonRow(q, i, true)), goal: (i) => S.l[i] && seasonGoal(S.l[i]), busy: () => null });
  let seasonOn = null;
  async function openSeasonTop(arch, se) {
    const S = await seasonTop(arch, se); seasonOn = S ? { S, arch, se } : null; const over = window.RLCareer && window.RLCareer.seasonOver && window.RLCareer.seasonOver(se);
    openModal(`${modalHead(`Top ${S ? S.l.length : 10} goals of RLCS ${esc(se)}`, S ? `${over ? 'The most difficult goals of' : 'The most difficult goals so far, out of'} ${S.n} event${S.n === 1 ? '' : 's'}` : '')}
      <div class="modal-body">${S ? `<div class="tg-l">${S.l.map((q, i) => seasonRow(q, i)).join('')}</div><p class="help">Taken from the top 10 of every event of the season, by difficulty. An event can be in it more than once.</p>` : '<p class="muted">No event of this season has a top 10 yet. The list starts with the next event that is played.</p>'}</div>
      <div class="modal-foot"><button class="btn primary" data-action="close-modal">Close</button></div>`, { size: 'md', cls: 'tg-modal' });
  }
  function watchSeason(i) {
    const Z = seasonOn, q = Z && Z.S.l[i]; if (!q || !window.RLCeremony) return; const th = q.g.theme; closeModal();
    window.RLCeremony.replay(seasonGoal(q), { palette: th ? { a: th.a, b: th.b, c: th.c } : { a: '#d4a017', b: '#0b0f22', c: '#fcd34d' }, kicker: 'No. ' + (i + 1) + ' of the season' }, () => openSeasonTop(Z.arch, Z.se));
  }
  const topTitle = (T, n) => `Top ${n} goals${T.cfg && T.cfg.custom ? ' of the match' : ''}`;
  function topRow(T, x, i, cer) { // cer: in the ceremony, which plays them itself
    const m = T.matches[x.m] || {}, t = getTeam(x.side === 'A' ? m.a : m.b) || {}, o = getTeam(x.side === 'A' ? m.b : m.a) || {}, p = (t.players || []).find((q) => q.name === x.n) || {}, clock = x.ot ? fmtClock(x.t - 300, true) + ' OT' : fmtClock(300 - x.t) + ' left';
    const inner = `<i class="tg-n">${i + 1}</i><span class="tg-b">${badge(t, 'sm')}</span><span class="tg-w"><b>${p.flag ? esc(p.flag) + ' ' : ''}${esc(x.n)}</b><em>${window.RLPhysPitch.moves(x.mech, (k) => esc(mechName(k)))}</em><small>${esc(t.name || '')} vs ${esc(o.name || '')} · ${esc(m.label || m.roundName || 'Match')}, game ${x.gi + 1} · ${clock} · ${x.sp} km/h${x.foes ? ` · past ${x.foes} defender${x.foes === 1 ? '' : 's'}` : ''}</small></span><span class="tg-d"><b>${x.d.toFixed(1)}</b><small>difficulty</small></span>`;
    return `<button type="button" class="tg-r${i < 3 ? ' p' + (i + 1) : ''}" ${cer ? `data-i="${i}"` : `data-action="top-watch" data-v="${i}"`} aria-label="Watch goal ${i + 1}: ${esc(x.n)}">${inner}<span class="tg-p">${window.RLIcon('play')}</span></button>`;
  }
  const topWait = (J) => J && J.wait && !J.over ? '<p class="tg-wait" role="status">Getting the goals ready…</p>' : J && !J.over && J.n ? `<p class="tg-wait" role="status"><span class="tg-bar"><i style="width:${Math.round(J.i / J.n * 100)}%"></i></span>The goals nobody watched are being played out: ${J.i} of ${J.n}</p>` : '';
  /** The first three on the champions screen. */
  function topBox(T) {
    const J = playOutTop(T), l = topGoals(T); if (J && !J.over) return `<div class="tg-box"><h4>Top 10 goals</h4>${topWait(J)}</div>`; if (!l.length) return '';
    return `<div class="tg-box"><h4>${topTitle(T, l.length)}</h4>${l.slice(0, 3).map((x, i) => topRow(T, x, i)).join('')}${l.length > 3 ? `<button type="button" class="btn" data-action="top-goals">See all ${l.length}</button>` : ''}</div>`;
  }
  function topLive(T, id, html) { const J = topJob; if (J && J.T === T && !J.over) J.on = [() => { const x = document.getElementById(id); if (x && state.T === T) x.innerHTML = html(); }]; }
  const topList = (T) => { const l = topGoals(T), J = playOutTop(T); return topWait(J) + (l.length ? `<div class="tg-l">${l.map((x, i) => topRow(T, x, i)).join('')}</div>` : J && !J.over ? '' : '<p class="help">No goal of this event was special enough: it takes a flip reset, a psycho, a pinch or a great redirect, and somebody in goal to beat.</p>'); };
  function openTopGoals() {
    const T = state.T; if (!T || !T.finished) return;
    openModal(`${modalHead(topTitle(T, 10), esc(T.title || E.FORMATS[T.format].name) + ' · by how difficult the mechanics are')}
      <div class="modal-body"><div id="tgList">${topList(T)}</div><p class="help">Every mechanic has a difficulty from 0 to 10. The hardest one in a goal counts in full, the second one half, any more a little, and every flip reset after the first adds 3. Equal goals: the faster one is first. Only goals with a proper flip reset get in, or a psycho, a pinch, a skim, a fast redirect or a fast shot read off the wall, the corner or the ceiling, and never into an open goal.</p></div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Close</button>${T.champion && !T.archived ? '<button class="btn primary" data-action="top-back">Champions screen</button>' : ''}</div>`, { size: 'md', cls: 'tg-modal' });
    topLive(T, 'tgList', () => topList(T));
  }
  const teamNow = (id) => getTeam(id);
  /** What the ceremony needs to replay number i of the list. */
  function topGoal(T, i, bare) { // bare: without the recording
    const getTeam = (id) => (T.archived && T.snap && T.snap[id]) || teamNow(id), x = topGoals(T)[i]; if (!x) return null; const m = T.matches[x.m] || {}, th = themeOf(T.theme), R = bare ? null : x.reel ? unpackReel(x.reel) : x.bk ? bankReel(x.bk) : x.reelId && T.reels ? reelOf(T.reels[x.reelId]) : null;
    return { event: { type: 'goal', scorer: x.n, assist: x.a, side: x.side, speed: x.sp, score: x.score || [1, 1], t: x.t, ot: x.ot, style: x.st, facts: { mech: x.mech, at: x.at, foes: x.foes, reset: x.rs } }, A: getTeam(m.a), B: getTeam(m.b), theme: th, when: decWhen(T), reel: R, label: (m.label || m.roundName || 'Match') + ' · Game ' + (x.gi + 1), clock: x.ot ? fmtClock(x.t - 300, true) + ' OT' : fmtClock(300 - x.t) + ' left', stadium: (stadiumOf(x.gi, m.bo, T) || {}).id, diff: x.d };
  }
  function watchTop(i, back) {
    const T = state.T, g = topGoal(T, i), th = themeOf(T.theme), sd = sideOf(T); if (!g || !window.RLCeremony) return;
    const pal = th ? { a: th.a, b: th.b, c: th.c } : sd && window.RLSideIntro ? window.RLSideIntro.palette(sd.mode, sd.worlds) : null; closeModal();
    window.RLCeremony.replay(g, { palette: pal, kicker: 'No. ' + (i + 1) + ' of the top goals' }, () => { if (state.T === T) back(); });
  }
  /** Swap cars in a recording so that the car that scored (and the one that passed) carry the given names. */
  function relabel(hit, e) {
    const R = hit.reel, names = R.names.slice(), F = R.frames.map((f) => f.slice());
    const swap = (a, b) => { if (a === b || a < 0 || b < 0) return; F.forEach((f) => { for (let k = 0; k < 10; k++) { const o = 3 + a * 10 + k, q = 3 + b * 10 + k, x = f[o]; f[o] = f[q]; f[q] = x; } }); const n = names[a]; names[a] = names[b]; names[b] = n; };
    // names[] follows the data: move the scorer's data into the slot of the real scorer, then the passer's
    swap(R.names.indexOf(e.scorer), names.indexOf(hit.event.scorer));
    if (e.assist && hit.event.assist) swap(R.names.indexOf(e.assist), names.indexOf(hit.event.assist));
    return { event: Object.assign({}, hit.event, { scorer: e.scorer, assist: e.assist, score: e.score }), reel: Object.assign({}, R, { frames: F, names: R.names.slice() }) };
  }
  /** A goal that was only simulated has no recording: attacks of the two teams are played out in the physics engine (off
      screen, in slices) until that side scores with a flip reset and at least one more mechanic in one go. Returns that real goal
      - { event, reel } - or null if none came within the time allowed. Cancel with .cancel(). */
  function reenactGoal(G) {
    const e = G.event; let stop = false;
    const pr = new Promise((res) => {
      const RP = window.RLPhysPitch;
      if (!RP || !RP.available()) return res(null);
      let P; try { P = new RP(null, G.A, G.B); } catch (err) { return res(null); }
      const t0 = Date.now(), BUDGET = 60000;
      let top = null, t1 = 0;
      const step = () => {
        if (stop || P.failed || Date.now() - t0 > BUDGET) return res(null);
        if (!P.ready) return setTimeout(step, 40);
        try {
          // attacks by the same side until one goes in with two mechanics or more; the scorer is the clip's car in the
          // place of the player who really scored, so the replay is a real physics goal by the right name
          const hit = P.trickGoal(e.side, 24, G.A, G.B, 2, true), val = (h) => h.event.speed + (STYLE_RARITY[h.event.style] || 0) * 0.6 + h.reel.frames.length * 0.3;
          if (hit) { if (!t1) t1 = Date.now(); if (!top || val(hit) > val(top)) top = hit; }
          if (top && Date.now() - t1 > 700) return res(relabel(top, e)); // (there is time to look at a few and take the best)
        } catch (err) { return res(null); }
        setTimeout(step, 0);
      };
      step();
    });
    pr.cancel = () => { stop = true; };
    return pr;
  }
  /** Good enough for the top 10 and for the goal of the tournament? Never into an open goal: somebody has to be there to be beaten (facts.foes, counted at the last touch).
      And it takes a flip reset done properly - wheels on the ball, and the ball hit in with the flip that this gave back (facts.reset) - or something as special without
      one: a psycho, a fast redirect in the air, a read off the side wall or the corner, a pinch. */
  const SPECIAL = /^(fullfield|wallskim|ceilskim|boardskim|psycho|kuxir|groundpinch|ceilpinch|pinch|cornerpinch|teampinch)$/, FASTONE = /^(aerialredirect|wallread|cornerread|ceilread|boardpass|steal|kickoffgoal)$/;
  const gotOk = (e) => { const f = e.facts, m = ((f && f.mech) || []).concat(e.style || []); if (!f || !f.foes) return false; return (!!f.reset && window.RLPhysPitch.hasReset(e) && tricksOf(e) > 1) || m.some((k) => SPECIAL.test(k)) || (e.speed >= 95 && m.some((k) => FASTONE.test(k))); };
  /** Two in one, for a goal whose recording is still being made (or cannot be: no physics in this browser). */
  const COMBOS = [['airdribble', 'flipreset'], ['ceiling', 'flipreset'], ['wallair', 'flipreset']];
  /** Everything the ceremony shows: the MVP, the goal of the tournament and the champions. */
  /** 1v1 / 2v2 events (their theme is side-1v1, side-2v2 or a -wc World Championship edition). */
  const sideOf = (T) => {
    if (T.side) return { mode: +T.side.n, worlds: T.side.reg === 'W' };
    const m = /^(?:x|c:~)([12]):/.exec((T.teams || [])[0] || '');
    return m ? { mode: +m[1], worlds: /worlds/.test(T.theme || '') } : null;
  };
  /** Everything the ceremony (js/ceremony.js) stages: the final game by game, MVP and goal of the tournament (3v3),
      the champions and the road to the title, in the event's colours. */
  function ceremonyData(T) {
    const sd = sideOf(T), mode = sd ? sd.mode : 3;
    const th = themeOf(T.theme), single = !!(T.cfg && T.cfg.custom), id = T.champion;
    const t = getTeam(id), R = T.runnerUp && getTeam(T.runnerUp);
    const P = window.RL_PHOTOS || {};
    const photo = (p) => P[p.name + '|' + (p.country || '')] || (T.career && window.RLCareer && window.RLCareer.photoByName ? window.RLCareer.photoByName(p.name, p.country) : null);
    const rows = Object.values(T.stats).filter((x) => x && x.name);
    const stat = (name) => rows.find((x) => x.team === id && x.name === name) || {};
    const ent = (tm, mine) => ({ name: tm.name, club: tm.club || '', badge: badge(tm, 'lg'), players: tm.players.slice(0, 3).map((p) => Object.assign({ name: p.name, flag: p.flag || '', photo: photo(p) }, mine ? { g: stat(p.name).g || 0, a: stat(p.name).a || 0, sv: stat(p.name).sv || 0 } : {})) });
    const played = T.order.map((k) => T.matches[k]).filter((m) => m && m.result && !m.result.bye && m.result.games);
    const mine = played.filter((m) => m.a === id || m.b === id);
    const orient = (m) => { const A = m.a === id; return { w: A ? m.result.sa : m.result.sb, l: A ? m.result.sb : m.result.sa, games: m.result.games.map((g) => ({ w: A ? g.ga : g.gb, l: A ? g.gb : g.ga, ot: g.ot })) }; };
    // the final: the champion's last series, when it was against the runner-up in a bracket (or the only match)
    const last = mine[mine.length - 1];
    const stageOf = (m) => T.stages.find((x) => x.id === m.stage);
    const finalM = last && (single || (R && [last.a, last.b].includes(T.runnerUp) && stageOf(last) && stageOf(last).type === 'bracket')) ? last : null;
    const rec = { sw: 0, sl: 0, gw: 0, gl: 0 };
    const path = mine.map((m) => { const x = orient(m); if (x.w > x.l) rec.sw++; else rec.sl++; rec.gw += x.w; rec.gl += x.l; return { round: m.roundName || m.label || 'Match', opp: getTeam(m.a === id ? m.b : m.a).name, w: x.w, l: x.l }; });
    const fo = finalM && orient(finalM);
    const worlds = sd ? sd.worlds : /^(worlds-|career-worlds)/.test(T.theme || '');
    const pal = th ? { a: th.a, b: th.b, c: th.c } : sd && window.RLSideIntro ? window.RLSideIntro.palette(sd.mode, sd.worlds) : { a: t.color || '#1f8bff', b: '#121A2E', c: '#d4a017' };
    const out = { mode, worlds, single, palette: pal, art: mode === 3 && th && th.art ? th.art : null, kicker: T.title || E.FORMATS[T.format].name, title: T.title || E.FORMATS[T.format].name,
      champ: ent(t, true), runner: R ? ent(R, false) : null, final: fo ? { round: single ? 'Showmatch' : finalM.roundName || 'Grand Final', games: fo.games } : null, path, record: rec,
      labels: single ? { mvp: 'Match MVP', goal: 'Goal of the match' } : { mvp: 'Tournament MVP', goal: 'Goal of the tournament' },
      line: R && fo ? `Beat ${R.name} ${fo.w}–${fo.l}${single ? '' : ' in the ' + (finalM.roundName || 'final').toLowerCase()}` : '' };
    // goal of the tournament (every mode): fast shots, OT winners, late goals, the final
    // only a goal with a flip reset (and one mechanic more), a psycho or a redirect can win it: first those really played out that way; without one, a goal nobody watched (it is
    // played out for the ceremony, js/app.js reenactGoal); a watched goal without them only when there is nothing else (one match, all watched)
    let best = null;
    played.forEach((m) => {
      const ko = /final|semi|quarter|upper|lower|playoff|round of/i.test(m.roundName || m.label || '');
      m.result.games.forEach((g, gi) => {
        const goals = g.events.filter((e) => e.type === 'goal');
        goals.forEach((e, k) => {
          if (!e.style) e.style = goalStyleFor(e, mode, (getTeam(e.side === 'A' ? m.a : m.b) || { players: [] }).players.find((p) => p.name === e.scorer)); // goals not watched get the style they will be replayed with
          // a goal played out in the physics engine carries what really happened (e.facts, its real style); a goal only
          // simulated has a style made up for its replay, so that counts for less
          let v = e.speed + (e.ot ? 45 : 0) + (m === finalM ? 30 : ko ? 10 : 0) + (!e.ot && e.t >= 285 ? 18 : 0) + (e.assist ? 0 : 6) + (STYLE_RARITY[e.style] || 0) * (e.facts ? 1 : 0.5) + (e.reelId && T.reels && T.reels[e.reelId] ? 6 : 0) + Math.random() * 10;
          if (gi === m.result.games.length - 1 && k === goals.length - 1) v += 8;
          if (window.RLPhysPitch && window.RLPhysPitch.hasReset && window.RLPhysPitch.hasReset(e)) v += 60; const ok1 = gotOk(e), hard = ok1 ? diffOf(e) : 0; if (ok1) v += hard * 1000; /* the most difficult one: the first of the top 10 */ const tier = e.got && ok1 ? 9 : ok1 ? 3 : e.facts ? 0 : e.assist ? 1 : 2; if (!best || tier > best.tier || (tier === best.tier && v > best.v)) best = { v, e, m, gi, tier };
        });
      });
    });
    if (best) {
      const A = getTeam(best.m.a), B = getTeam(best.m.b), e = best.e; if (best.tier === 3) { e.got = 1; setTimeout(save, 0); } // (the same one when the ceremony is played again)
      if (best.tier === 1 || best.tier === 2) { const c = COMBOS[Math.floor(Math.random() * COMBOS.length)]; e.style = c[c.length - 1]; e.combo = c; } // (stands until the real one is there)
      out.goal = { event: e, A, B, theme: th, when: decWhen(T), reel: e.reelId && T.reels ? reelOf(T.reels[e.reelId]) : null, label: (best.m.label || best.m.roundName || 'Match') + ' · Game ' + (best.gi + 1), clock: e.ot ? fmtClock(e.t - 300, true) + ' OT' : fmtClock(300 - e.t) + ' left', stadium: (stadiumOf(best.gi, best.m.bo, T) || {}).id };
    }
    if (sd) {
      const M = sd.mode + 'v' + sd.mode, pl = sd.mode === 2 ? 's' : '';
      out.label = sd.worlds ? M + ' World Champion' + pl : (REGIONS[t.region] || t.region || '') + ' ' + M + ' Open champion' + pl;
      out.next = sd.worlds ? null : (sd.mode === 2 ? 'They qualify' : 'Qualified') + ' for the ' + M + ' World Championship.';
      out.line = '';
      return out;
    }
    const NAMED = { enc: 'Nations Cup champions', fifae: 'FIFAe World Cup champions', ewc: 'Esports World Cup champions' };
    out.label = single ? 'Winners' : worlds ? 'World Champions' : NAMED[T.theme] || 'Champions';
    // MVP: the champion's best player; goal of the tournament: fast shots, OT winners, late goals, the final
    const ms = rows.filter((x) => x.team === id).sort((a, b) => b.score - a.score)[0];
    if (ms) { const p = t.players.find((x) => x.name === ms.name) || {}; out.mvp = { name: ms.name, flag: p.flag || '', photo: photo(p.name ? p : { name: ms.name }), team: t.name, badge: badge(t, 'md'), stats: [['Goals', ms.g], ['Assists', ms.a], ['Saves', ms.sv], ['Score', ms.score]] }; }
    return out;
  }
  function playCeremony(T, done) {
    ensurePhotos();
    const go = async () => {
      await Promise.race([loadBank(), new Promise((r) => setTimeout(r, 6000))]); if (bankP && BANK) bankP.done = true; if (state.T !== T) return; if (fillTop(T)) save(); // (the goals of the library are there at once)
      const d = ceremonyData(T);
      // a goal of the tournament that was only simulated gets a real recording: the same goal played out in physics
      if (d.goal && !d.goal.reel && (gotOk(d.goal.event) || !d.goal.event.facts)) {
        const pr = reenactGoal(d.goal), e = d.goal.event;
        d.goal.cancel = pr.cancel;
        d.goal.pending = pr.then((hit) => {
          if (!hit) return null;
          Object.assign(e, { style: hit.event.style, facts: hit.event.facts, speed: hit.event.speed, got: 1 }); delete e.combo;
          const id = 'r' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
          (T.reels = T.reels || {})[id] = { v: 1e4, d: diffOf(e), reel: packReel(hit.reel) }; e.reelId = id; save();
          return hit;
        });
      }
      // the top 10: the goals nobody watched are played out meanwhile (after the goal of the tournament, one at a time)
      const J = playOutTop(T); if (J && d.goal && d.goal.pending) { J.hold = true; const go2 = () => { J.hold = false; }; d.goal.pending.then(go2, go2); }
      d.top = { title: () => topTitle(T, topGoals(T).length || 10), rows: () => topGoals(T).map((x, i) => topRow(T, x, i, true)), goal: (i) => topGoal(T, i), busy: () => (topJob && topJob.T === T && !topJob.over && !topJob.dead ? [topJob.i, topJob.n] : null) };
      window.RLCeremony.play(d, done);
    };
    if (window.RL_PHOTOS) return go();
    let n = 0; const iv = setInterval(() => { if (window.RL_PHOTOS || ++n > 15) { clearInterval(iv); go(); } }, 100);
  }
  /* ---------------- pick'em ----------------
     Before a tournament's first series you can predict the champion and the runner-up. Picks are scored when it ends
     (champion 3 points, runner-up 2, both finalists in either order +1) and kept in a running record (rlsim.pickem). */
  const PK_KEY = 'rlsim.pickem';
  function pkLoad() { try { const d = JSON.parse(localStorage.getItem(PK_KEY) || 'null'); if (d && Array.isArray(d.hist)) return d; } catch (e) { /* blocked */ } return { played: 0, champ: 0, final: 0, pts: 0, streak: 0, best: 0, hist: [] }; }
  function pkSave(d) { try { localStorage.setItem(PK_KEY, JSON.stringify(d)); } catch (e) { /* storage full or blocked */ } }
  const pkPlayed = (T) => T.order.some((id) => T.matches[id].result && !T.matches[id].result.bye);
  const pkEligible = (T) => T && !(T.cfg && T.cfg.custom) && (T.teams || []).length >= 4 && !T.finished;
  function openPick() {
    const T = state.T; if (!pkEligible(T)) return;
    if (pkPlayed(T)) { toast('Picks lock once the first series is played.'); return; }
    const ids = T.teams.slice().sort((a, b) => (getTeam(b).ovr || 0) - (getTeam(a).ovr || 0));
    const opt = (sel) => ids.map((id, i) => { const t = getTeam(id); return `<option value="${esc(id)}" ${id === sel ? 'selected' : ''}>${i + 1}. ${esc(t.name)} · ${t.ovr || '—'}</option>`; }).join('');
    const pk = T.pick || {}, rec = pkLoad();
    openModal(`${modalHead('Pick’em', esc(T.title || E.FORMATS[T.format].name) + ' · locks at the first series')}
      <div class="modal-body pk"><p class="help">Champion right: <b>3 points</b>. Runner-up right: <b>2</b>. Both finalists in either order: <b>+1</b>. The list is sorted by team rating.</p>
        <div class="field"><label for="pkC">Champion</label><select class="select" id="pkC">${opt(pk.champ || ids[0])}</select></div>
        <div class="field"><label for="pkR">Runner-up</label><select class="select" id="pkR">${opt(pk.final || ids[1])}</select></div>
        ${rec.played ? `<p class="help">Your record: ${rec.pts} points from ${rec.played} tournament${rec.played === 1 ? '' : 's'} · ${rec.champ} champion${rec.champ === 1 ? '' : 's'} called.</p>` : ''}</div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="pk-save">Lock in picks</button></div>`, { size: 'sm' });
  }
  function savePick() {
    const T = state.T; if (!pkEligible(T) || pkPlayed(T)) return;
    const c = $('#pkC').value, r = $('#pkR').value;
    if (c === r) { toast('Pick two different teams.'); return; }
    T.pick = { champ: c, final: r }; save(); closeModal(); render(); toast('Picks locked: ' + getTeam(c).name + ' over ' + getTeam(r).name + '.');
  }
  /** Score the picks once the tournament is over (once). Returns the result, or null. */
  function gradePick(T) {
    if (!T.pick || !T.finished) return null;
    if (T.pick.res) return T.pick.res;
    const cOk = T.pick.champ === T.champion, rOk = !!T.runnerUp && T.pick.final === T.runnerUp;
    const both = !!T.runnerUp && [T.champion, T.runnerUp].every((id) => id === T.pick.champ || id === T.pick.final);
    const pts = (cOk ? 3 : 0) + (rOk ? 2 : 0) + (both ? 1 : 0);
    const d = pkLoad();
    d.played++; d.pts += pts; if (cOk) d.champ++; if (rOk) d.final++;
    d.streak = cOk ? d.streak + 1 : 0; d.best = Math.max(d.best, d.streak);
    d.hist.unshift({ at: Date.now(), t: T.title || E.FORMATS[T.format].name, pc: getTeam(T.pick.champ).name, pr: getTeam(T.pick.final).name, c: getTeam(T.champion).name, r: T.runnerUp ? getTeam(T.runnerUp).name : '', pts });
    d.hist = d.hist.slice(0, 50); pkSave(d);
    if (cOk) achUnlock('pick1'); if (pts >= 6) achUnlock('pick6'); if (d.champ >= 5) achUnlock('pick5');
    T.pick.res = { cOk, rOk, both, pts }; save();
    return T.pick.res;
  }
  function openPickRecord() {
    const d = pkLoad(), pct = d.played ? Math.round((d.champ / d.played) * 100) : 0;
    openModal(`${modalHead('Pick’em record', d.played ? `${d.pts} points from ${d.played} tournament${d.played === 1 ? '' : 's'}` : 'No picks scored yet')}
      <div class="modal-body pk">${d.played ? `<div class="pk-stats"><div><small>Points</small><b>${d.pts}</b></div><div><small>Champions called</small><b>${d.champ} <span class="muted">(${pct}%)</span></b></div><div><small>Runners-up called</small><b>${d.final}</b></div><div><small>Best streak</small><b>${d.best}</b></div></div>
        <div class="table-wrap"><table class="st"><thead><tr><th class="l">Tournament</th><th class="l">Your pick</th><th class="l">Result</th><th>Pts</th></tr></thead><tbody>${d.hist.map((h) => `<tr><td class="l">${esc(h.t)}<br><small class="muted">${new Date(h.at).toLocaleDateString()}</small></td><td class="l">${esc(h.pc)} <span class="muted">over</span> ${esc(h.pr)}</td><td class="l">${h.pc === h.c ? '✅' : '❌'} ${esc(h.c)}${h.r ? ` <span class="muted">over</span> ${esc(h.r)}` : ''}</td><td><b>${h.pts}</b></td></tr>`).join('')}</tbody></table></div>`
        : '<p class="help">Start any tournament, then use the Pick’em button before the first series to predict the champion and runner-up.</p>'}</div>
      <div class="modal-foot"><button class="btn primary" data-action="close-modal">Close</button></div>`, { size: 'md' });
  }

  /* ---------------- all-star draft ----------------
     You and an AI rival take turns (snake order) picking players from every roster of a season, then play a series with
     the two drafted teams ("dr:you" / "dr:ai", resolved by getTeam). Saved in rlsim.draft. */
  const DR_KEY = 'rlsim.draft';
  let DR = (() => { try { return JSON.parse(localStorage.getItem(DR_KEY) || 'null'); } catch (e) { return null; } })();
  function drSave() { try { if (DR) localStorage.setItem(DR_KEY, JSON.stringify(DR)); else localStorage.removeItem(DR_KEY); } catch (e) { /* storage */ } }
  function draftTeam(id) {
    if (!DR) return null;
    const side = id === 'dr:you' ? 'you' : id === 'dr:ai' ? 'ai' : null; if (!side) return null;
    const ps = DR.picks[side].map((p) => Object.assign({}, p));
    while (ps.length < 3) ps.push({ name: 'Stand-in ' + (ps.length + 1), rating: 60 });
    const t = { id, name: side === 'you' ? DR.name : DR.aiName, tag: side === 'you' ? DR.tag : 'AI', color: side === 'you' ? accentHex(state.settings) : '#64748b', region: 'EU', players: ps, draft: true };
    t.ovr = Math.round(E.teamStrength(t));
    return t;
  }
  function drPool() {
    const seen = new Set(), out = [];
    rankedTeams(DR.season).filter((t) => !t.custom).forEach((t) => t.players.forEach((p) => { if (!p || !p.name) return; const k = p.name.toLowerCase(); if (seen.has(k)) return; seen.add(k); out.push({ name: p.name, country: p.country || '', flag: p.flag || '', rating: +p.rating || 60, club: t.name, region: t.region }); }));
    return out.sort((a, b) => b.rating - a.rating);
  }
  const drTaken = () => new Set(DR.picks.you.concat(DR.picks.ai).map((p) => p.name.toLowerCase()));
  const drTotal = () => DR.rounds * 2, drMade = () => DR.picks.you.length + DR.picks.ai.length;
  /** who picks at pick k (snake order) */
  const drWho = (k) => { const r = Math.floor(k / 2), first = k % 2 === 0; const a = DR.first, b = a === 'you' ? 'ai' : 'you'; return (r % 2 === 0) === first ? a : b; };
  function drAiPicks() {
    const out = [];
    while (drMade() < drTotal() && drWho(drMade()) === 'ai') {
      const taken = drTaken(), pool = drPool().filter((p) => !taken.has(p.name.toLowerCase())).slice(0, 12);
      if (!pool.length) break;
      const p = pool.map((x) => ({ x, k: x.rating + Math.random() * (DR.ai === 'chaos' ? 12 : 3) })).sort((a, b) => b.k - a.k)[0].x;
      DR.picks.ai.push(p); out.push(p.name);
    }
    return out;
  }
  function openDraft() {
    if (!DR) {
      const seasons = SEASON_KEYS.slice(0, 8);
      openModal(`${modalHead('All-star draft', 'You and an AI rival draft players from every roster, then play a series.')}
        <div class="modal-body dr"><div class="field"><label for="drName">Your team name</label><input class="input" id="drName" maxlength="24" value="My All-Stars" /></div>
          <div class="dr-row"><div class="field"><label for="drSeason">Player pool</label><select class="select" id="drSeason">${seasons.map((k) => `<option value="${esc(k)}" ${k === curSeason() ? 'selected' : ''}>RLCS ${esc(k)} rosters</option>`).join('')}</select></div>
          <div class="field"><label for="drRounds">Rounds</label><select class="select" id="drRounds"><option value="3">3 · starters only</option><option value="4">4 · with a substitute</option></select></div></div>
          <div class="dr-row"><div class="field"><label for="drFirst">First pick</label><select class="select" id="drFirst"><option value="you">You</option><option value="ai">AI rival</option><option value="coin">Coin toss</option></select></div>
          <div class="field"><label for="drAi">AI rival</label><select class="select" id="drAi"><option value="smart">Smart · takes the best player</option><option value="chaos">Chaotic · surprising picks</option></select></div></div>
          <p class="help">Snake order: whoever picks second in a round picks first in the next. Team rating comes from your three starters.</p></div>
        <div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="dr-start">Start the draft</button></div>`, { size: 'md' });
      return;
    }
    const done = drMade() >= drTotal(), you = draftTeam('dr:you'), ai = draftTeam('dr:ai');
    const roster = (t, side) => `<div class="dr-team${!done && drWho(drMade()) === side ? ' turn' : ''}" style="--tc:${t.color}"><div class="dr-th"><b>${esc(t.name)}</b><span>${DR.picks[side].length ? 'OVR ' + t.ovr : '—'}</span></div>${Array.from({ length: DR.rounds }, (_, i) => { const p = DR.picks[side][i]; return `<div class="dr-slot${p ? '' : ' empty'}"><small>${i < 3 ? 'Starter' : 'Sub'}</small>${p ? `<span>${esc(p.flag || '')} <b>${esc(p.name)}</b></span><em>${p.rating}</em>` : '<span class="muted">—</span>'}</div>`; }).join('')}</div>`;
    let body;
    if (done) {
      body = `<p class="dr-verdict">${you.ovr > ai.ovr ? `Your team is rated higher (${you.ovr} vs ${ai.ovr}). Now prove it.` : you.ovr < ai.ovr ? `The AI drafted the stronger team (${ai.ovr} vs ${you.ovr}). Time for an upset.` : `Dead even at ${you.ovr}. It comes down to the series.`}</p>`;
    } else {
      const taken = drTaken(), q = (state.ui.drQ || '').toLowerCase(), rg = state.ui.drReg || 'all';
      const list = drPool().filter((p) => !taken.has(p.name.toLowerCase()) && (rg === 'all' || p.region === rg) && (!q || p.name.toLowerCase().includes(q) || p.club.toLowerCase().includes(q))).slice(0, 40);
      const regs = ['all'].concat(Array.from(new Set(drPool().map((p) => p.region))).filter(Boolean));
      body = `<div class="dr-turn">Pick ${drMade() + 1} of ${drTotal()} · <b>your pick</b></div>
        <div class="dr-tools"><input class="input" id="drQ" placeholder="Search a player or club" value="${esc(state.ui.drQ || '')}" aria-label="Search players" /><div class="seg">${regs.map((r) => `<button class="${r === rg ? 'active' : ''}" data-action="dr-reg" data-v="${esc(r)}">${r === 'all' ? 'All' : esc(r)}</button>`).join('')}</div></div>
        <div class="dr-list">${list.map((p) => `<button class="dr-p" data-action="dr-pick" data-v="${esc(p.name)}"><span class="dr-r">${p.rating}</span><span class="dr-n">${esc(p.flag || '')} <b>${esc(p.name)}</b><small>${esc(p.club)} · ${esc(p.region || '')}</small></span><span class="dr-go">Draft</span></button>`).join('') || '<p class="muted">No player matches.</p>'}</div>`;
    }
    openModal(`${modalHead('All-star draft', `RLCS ${esc(DR.season)} pool · ${DR.rounds} rounds · ${done ? 'draft complete' : 'snake order'}`)}
      <div class="modal-body dr"><div class="dr-teams">${roster(you, 'you')}<span class="dr-vs">VS</span>${roster(ai, 'ai')}</div>${body}</div>
      <div class="modal-foot"><button class="btn danger" data-action="dr-reset" style="margin-right:auto">${done ? 'New draft' : 'Start over'}</button>${done ? '<button class="btn" data-action="dr-play" data-v="5">Play Bo5</button><button class="btn primary" data-action="dr-play" data-v="7">Play the Bo7</button>' : '<button class="btn" data-action="close-modal">Close</button>'}</div>`, { size: 'lg' });
    const qi = $('#drQ'); if (qi) { qi.addEventListener('input', () => { state.ui.drQ = qi.value; const pos = qi.selectionStart; openDraft(); const n = $('#drQ'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); }
  }
  function drStart() {
    const name = ($('#drName').value || '').trim().slice(0, 24) || 'My All-Stars';
    const first = $('#drFirst').value === 'coin' ? (Math.random() < 0.5 ? 'you' : 'ai') : $('#drFirst').value;
    DR = { season: $('#drSeason').value, rounds: +$('#drRounds').value === 4 ? 4 : 3, first, ai: $('#drAi').value, name, tag: name.split(/\s+/).map((w) => w[0] || '').join('').toUpperCase().slice(0, 4) || 'YOU', aiName: ['Rival All-Stars', 'Algorithm XI', 'The Machine', 'Bot Squad'][Math.floor(Math.random() * 4)], picks: { you: [], ai: [] } };
    state.ui.drQ = ''; state.ui.drReg = 'all';
    const ai = drAiPicks(); drSave(); invalidateTeams(); openDraft();
    toast((first === 'you' ? 'You have the first pick.' : 'The AI picks first') + (ai.length ? ': ' + ai.join(', ') + '.' : ''));
  }
  function drPick(name) {
    if (!DR || drMade() >= drTotal() || drWho(drMade()) !== 'you') return;
    const p = drPool().find((x) => x.name === name); if (!p || drTaken().has(p.name.toLowerCase())) return;
    DR.picks.you.push(p);
    const ai = drAiPicks(); drSave(); openDraft();
    toast('You drafted ' + p.name + '.' + (ai.length ? ' The AI took ' + ai.join(' and ') + '.' : ''));
    if (drMade() >= drTotal()) achUnlock('draft');
  }

  /* ---------------- daily challenge ----------------
     Each day a seeded eight-team knockout from the current rosters: pick the champion, then reveal the result. The
     field and the result are the same every time for that date (the simulation runs on a seeded random generator). */
  const DY_KEY = 'rlsim.daily';
  const dyToday = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dySeed = (date, k) => { let h = 2166136261 ^ (k || 0); for (const ch of 'rlsim|' + date) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function withSeed(seed, fn) { const orig = Math.random; Math.random = mulberry(seed); try { return fn(); } finally { Math.random = orig; } }
  function dyLoad() { try { const d = JSON.parse(localStorage.getItem(DY_KEY) || 'null'); if (d && d.days) return d; } catch (e) { /* blocked */ } return { days: {}, played: 0, wins: 0, streak: 0, best: 0, last: null }; }
  function dySave(d) { try { localStorage.setItem(DY_KEY, JSON.stringify(d)); } catch (e) { /* storage */ } }
  function dyField(date) {
    const se = SEASON_KEYS[0], pool = rankedTeams(se).filter((t) => !t.custom && t.players && t.players.length >= 3).slice(0, 48).map((t) => t.id);
    const rng = mulberry(dySeed(date, 1)), ids = pool.slice();
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    return ids.slice(0, 8).sort((a, b) => getTeam(b).ovr - getTeam(a).ovr);
  }
  function dyCfg(ids) { return Object.assign(defaultSetup(), { format: 'knockout', size: 8, teams: ids.slice(), seriesBo: 'default', finalBo: 'default', thirdPlace: false, simStyle: 'standard' }); }
  function dyRun(date) {
    const ids = dyField(date);
    return withSeed(dySeed(date, 2), () => {
      const T = E.buildTournament(dyCfg(ids), getTeam); E.refresh(T);
      for (let g = 0; g < 200; g++) { const r = E.readyMatches(T); if (!r.length) break; r.forEach((m) => { if (E.isReady(m)) E.commitResult(T, m, E.simSeries(T, m, getTeam)); }); E.refresh(T); }
      return T;
    });
  }
  function openDaily() {
    const date = dyToday(), d = dyLoad(), day = d.days[date], ids = dyField(date);
    const nm = (id) => getTeam(id).name;
    let body;
    if (!day || !day.champ) {
      const sel = state.ui.dyPick && ids.includes(state.ui.dyPick) ? state.ui.dyPick : null;
      body = `<p class="help">Eight teams, one knockout. Pick who lifts the trophy, then reveal today’s result. Everyone gets the same field and the same result today.</p>
        <div class="dy-grid">${ids.map((id, i) => { const t = getTeam(id); return `<button class="dy-t${sel === id ? ' on' : ''}" data-action="dy-pick" data-v="${esc(id)}" style="--tc:${esc(t.color || '#2f8cff')}"><span class="dy-seed">${i + 1}</span>${badge(t, 'sm')}<b>${esc(t.name)}</b><em>${t.ovr}</em></button>`; }).join('')}</div>`;
    } else {
      const T = dyRun(date), ms = T.order.map((id) => T.matches[id]).filter((m) => m.result && !m.result.bye);
      const byRound = {}; ms.forEach((m) => { (byRound[m.roundName || m.label || 'Match'] = byRound[m.roundName || m.label || 'Match'] || []).push(m); });
      body = `<div class="pk-res ${day.ok ? 'ok' : 'no'}"><b>${day.ok ? '🎯 You called it!' : '❌ Not today'}</b><span>You picked ${esc(nm(day.pick))} · champion <b>${esc(nm(day.champ))}</b></span></div>
        <div class="dy-rounds">${Object.entries(byRound).map(([r, xs]) => `<div><div class="tile-kicker">${esc(r)}</div>${xs.map((m) => { const wa = m.result.winner === m.a; return `<div class="dy-m"><span class="${wa ? 'w' : ''}">${esc(nm(m.a))}</span><b>${m.result.sa}-${m.result.sb}</b><span class="${wa ? '' : 'w'}">${esc(nm(m.b))}</span></div>`; }).join('')}</div>`).join('')}</div>
        <p class="help">A new challenge starts at midnight.</p>`;
    }
    const stats = `<div class="pk-stats"><div><small>Played</small><b>${d.played}</b></div><div><small>Called</small><b>${d.wins}</b></div><div><small>Day streak</small><b>${d.streak}</b></div><div><small>Best streak</small><b>${d.best}</b></div></div>`;
    openModal(`${modalHead('Daily challenge', new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }))}
      <div class="modal-body dy">${stats}${body}</div>
      <div class="modal-foot">${day && day.champ ? '<button class="btn" data-action="dy-play">Play it out yourself</button><button class="btn primary" data-action="close-modal">Done</button>' : `<button class="btn" data-action="close-modal">Later</button><button class="btn primary" data-action="dy-reveal" ${state.ui.dyPick && ids.includes(state.ui.dyPick) ? '' : 'disabled'}>Lock in and reveal</button>`}</div>`, { size: 'md' });
  }
  function dyReveal() {
    const date = dyToday(), d = dyLoad(); if (d.days[date] && d.days[date].champ) { openDaily(); return; }
    const pick = state.ui.dyPick; if (!pick || !dyField(date).includes(pick)) return;
    const T = dyRun(date), ok = T.champion === pick;
    const y = new Date(); y.setDate(y.getDate() - 1); const yk = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
    d.days[date] = { pick, champ: T.champion, ok }; d.played++; if (ok) d.wins++;
    d.streak = d.last === yk ? d.streak + 1 : 1; d.best = Math.max(d.best, d.streak); d.last = date;
    const keys = Object.keys(d.days).sort(); while (keys.length > 120) delete d.days[keys.shift()];
    dySave(d); achUnlock('daily'); if (ok) achUnlock('dailyok');
    openDaily();
  }

  /* ---------------- fantasy ----------------
     Before a tournament's first series, pick three starters under a 100-credit cap (price from rating). They score from
     their real tournament stats: goal 3, assist 2, save 1, plus a point per 100 score points and 5 each for the
     champions. At the end your total is set against the best lineup that fitted the cap. Record in rlsim.fantasy. */
  const FN_KEY = 'rlsim.fantasy', FN_CAP = 100;
  const fnPrice = (r) => Math.max(5, Math.round(((+r || 60) - 65) * 1.6));
  function fnLoad() { try { const d = JSON.parse(localStorage.getItem(FN_KEY) || 'null'); if (d && Array.isArray(d.hist)) return d; } catch (e) { /* blocked */ } return { played: 0, total: 0, best: 0, hist: [] }; }
  function fnSave(d) { try { localStorage.setItem(FN_KEY, JSON.stringify(d)); } catch (e) { /* storage */ } }
  const fnEligible = (T) => pkEligible(T) && !T.side && !/^(x[12]:|c:~[12]:)/.test((T.teams || [])[0] || '');
  /** every starter in the tournament: { key: team|name, name, team, rating, price } */
  function fnPool(T) {
    const out = [];
    T.teams.forEach((id) => { const t = getTeam(id); (t.players || []).slice(0, 3).forEach((p) => out.push({ key: id + '|' + p.name, name: p.name, flag: p.flag || '', team: id, club: t.name, rating: +p.rating || 60, price: fnPrice(p.rating) })); });
    return out.sort((a, b) => b.price - a.price || a.name.localeCompare(b.name));
  }
  function fnPoints(T, key) {
    const st = T.stats[key]; if (!st) return { pts: 0, g: 0, a: 0, sv: 0, champ: false };
    const champ = st.team === T.champion;
    return { pts: st.g * 3 + st.a * 2 + st.sv + Math.round(st.score / 100) + (champ ? 5 : 0), g: st.g, a: st.a, sv: st.sv, champ };
  }
  function openFantasy() {
    const T = state.T; if (!T || !fnEligible(T) && !(T.fantasy && T.fantasy.lock)) return;
    const pool = fnPool(T), pick = (T.fantasy && T.fantasy.picks) || [];
    state.ui.fnPick = pick.slice();
    const locked = !!(T.fantasy && T.fantasy.lock), played = pkPlayed(T);
    const chosen = pick.map((k) => pool.find((p) => p.key === k)).filter(Boolean), spent = chosen.reduce((a, p) => a + p.price, 0);
    const q = (state.ui.fnQ || '').toLowerCase();
    const fit = !!state.ui.fnFit, left = FN_CAP - spent;
    const list = pool.filter((p) => (!q || p.name.toLowerCase().includes(q) || p.club.toLowerCase().includes(q)) && (!fit || pick.includes(p.key) || p.price <= left)).slice(0, 200);
    const slot = (i) => { const p = chosen[i]; return `<div class="fn-slot${p ? '' : ' empty'}">${p ? `<b>${esc(p.flag)} ${esc(p.name)}</b><small>${esc(p.club)} · ${p.rating}</small><em>${p.price}</em>${locked ? '' : `<button class="fn-x" data-action="fn-toggle" data-v="${esc(p.key)}" aria-label="Remove ${esc(p.name)}">×</button>`}` : '<span class="muted">Empty slot</span>'}</div>`; };
    openModal(`${modalHead('Fantasy lineup', esc(T.title || E.FORMATS[T.format].name) + ` · ${FN_CAP} credits · ${locked ? 'locked in' : 'locks at the first series'}`)}
      <div class="modal-body fn"><div class="fn-head"><div class="fn-slots">${[0, 1, 2].map(slot).join('')}</div>
        <div class="fn-budget"><small>Credits left</small><b class="${spent > FN_CAP ? 'bad' : ''}">${FN_CAP - spent}</b><i><span style="width:${Math.min(100, spent)}%"></span></i></div></div>
        <p class="help">Goal 3 · assist 2 · save 1 · +1 per 100 score · +5 if they win the tournament. Starters only.</p>
        ${locked ? '' : `<div class="dr-tools"><input class="input" id="fnQ" placeholder="Search a player or team" value="${esc(state.ui.fnQ || '')}" aria-label="Search players" /><label class="sfx-switch"><input type="checkbox" data-action="fn-fit" ${fit ? 'checked' : ''} /> <span>Only players I can afford</span></label></div>
        <div class="dr-list fn-list">${list.map((p) => { const on = pick.includes(p.key), cant = !on && (pick.length >= 3 || spent + p.price > FN_CAP); return `<button class="dr-p${on ? ' on' : ''}" data-action="fn-toggle" data-v="${esc(p.key)}" ${cant ? 'disabled' : ''}><span class="dr-r">${p.price}</span><span class="dr-n"><b>${esc(p.flag)} ${esc(p.name)}</b><small>${esc(p.club)} · rating ${p.rating}</small></span><span class="dr-go">${on ? 'Remove' : 'Add'}</span></button>`; }).join('')}</div>`}</div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Close</button>${locked || played ? '' : `<button class="btn primary" data-action="fn-lock" ${chosen.length === 3 && spent <= FN_CAP ? '' : 'disabled'}>Lock lineup</button>`}</div>`, { size: 'lg' });
    const qi = $('#fnQ'); if (qi) qi.addEventListener('input', () => { state.ui.fnQ = qi.value; const pos = qi.selectionStart; openFantasy(); const n = $('#fnQ'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
  }
  function fnToggle(key) {
    const T = state.T; if (!T || (T.fantasy && T.fantasy.lock) || pkPlayed(T)) return;
    const pool = fnPool(T), p = pool.find((x) => x.key === key); if (!p) return;
    const pick = (state.ui.fnPick || []).slice(), i = pick.indexOf(key);
    if (i >= 0) pick.splice(i, 1);
    else { const spent = pick.map((k) => pool.find((x) => x.key === k)).filter(Boolean).reduce((a, x) => a + x.price, 0); if (pick.length >= 3 || spent + p.price > FN_CAP) { toast('That does not fit: 3 players and ' + FN_CAP + ' credits.'); return; } pick.push(key); }
    state.ui.fnPick = pick; T.fantasy = { picks: pick }; openFantasy();
  }
  function fnLock() {
    const T = state.T; if (!T || pkPlayed(T)) return;
    const pick = state.ui.fnPick || []; if (pick.length !== 3) return;
    T.fantasy = { picks: pick.slice(), lock: true }; save(); closeModal(); render(); toast('Fantasy lineup locked.');
  }
  /** Score the lineup once the tournament is over, against the best lineup under the cap. */
  function fnGrade(T) {
    if (!T.fantasy || !T.fantasy.lock || !T.finished) return null;
    if (T.fantasy.res) return T.fantasy.res;
    const pool = fnPool(T).map((p) => Object.assign(p, fnPoints(T, p.key)));
    const mine = T.fantasy.picks.map((k) => pool.find((p) => p.key === k)).filter(Boolean), pts = mine.reduce((a, p) => a + p.pts, 0);
    const top = pool.slice().sort((a, b) => b.pts - a.pts).slice(0, 40);
    let best = { pts: -1, set: [] };
    for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) for (let k = j + 1; k < top.length; k++) { const c = top[i].price + top[j].price + top[k].price; if (c > FN_CAP) continue; const v = top[i].pts + top[j].pts + top[k].pts; if (v > best.pts) best = { pts: v, set: [top[i], top[j], top[k]] }; }
    const res = { pts, best: best.pts, mine: mine.map((p) => ({ name: p.name, club: p.club, price: p.price, pts: p.pts, g: p.g, a: p.a, sv: p.sv, champ: p.champ })), perfect: best.set.map((p) => ({ name: p.name, club: p.club, price: p.price, pts: p.pts })) };
    T.fantasy.res = res; save();
    const d = fnLoad(); d.played++; d.total += pts; d.best = Math.max(d.best, pts); d.hist.unshift({ at: Date.now(), t: T.title || E.FORMATS[T.format].name, pts, best: best.pts }); d.hist = d.hist.slice(0, 50); fnSave(d);
    achUnlock('fantasy'); if (best.pts > 0 && pts >= best.pts * 0.8) achUnlock('fantasy80');
    return res;
  }
  function openFantasyResult() {
    const T = state.T, r = T && fnGrade(T); if (!r) return;
    const d = fnLoad(), row = (p) => `<tr><td class="l"><b>${esc(p.name)}</b><br><small class="muted">${esc(p.club)} · ${p.price} cr</small></td>${p.g != null ? `<td>${p.g}</td><td>${p.a}</td><td>${p.sv}</td><td>${p.champ ? '🏆' : '—'}</td>` : '<td colspan="4"></td>'}<td><b>${p.pts}</b></td></tr>`;
    openModal(`${modalHead('Fantasy result', `${r.pts} points · the best possible lineup scored ${r.best}`)}
      <div class="modal-body fn"><div class="pk-stats"><div><small>Your score</small><b>${r.pts}</b></div><div><small>Perfect lineup</small><b>${r.best}</b></div><div><small>Efficiency</small><b>${r.best > 0 ? Math.round((r.pts / r.best) * 100) : 0}%</b></div><div><small>Best ever</small><b>${d.best}</b></div></div>
        <div class="tile-kicker">Your lineup</div><div class="table-wrap"><table class="st"><thead><tr><th class="l">Player</th><th>G</th><th>A</th><th>SV</th><th>Won</th><th>Pts</th></tr></thead><tbody>${r.mine.map(row).join('')}</tbody></table></div>
        <div class="tile-kicker" style="margin-top:12px">Perfect lineup under ${FN_CAP} credits</div><div class="table-wrap"><table class="st"><tbody>${r.perfect.map(row).join('')}</tbody></table></div></div>
      <div class="modal-foot"><button class="btn primary" data-action="close-modal">Close</button></div>`, { size: 'md' });
  }

  /* ---------------- tournament recap ----------------
     A short newspaper-style report written from the finished tournament: the final, the champion's path, the
     favourite's fate, upsets, overtime drama and the standout players. */
  function recapHTML(T) {
    const nm = (id) => getTeam(id).name, ttl = T.title || E.FORMATS[T.format].name, C = T.champion, R = T.runnerUp;
    const all = T.order.map((id) => T.matches[id]).filter((m) => m.result && !m.result.bye);
    const mine = all.filter((m) => m.a === C || m.b === C), fin = mine[mine.length - 1];
    const sc = (m, id) => (m.a === id ? m.result.sa + '-' + m.result.sb : m.result.sb + '-' + m.result.sa);
    const wins = mine.filter((m) => m.result.winner === C).length;
    const gw = mine.reduce((a, m) => a + (m.a === C ? m.result.sa : m.result.sb), 0), gl = mine.reduce((a, m) => a + (m.a === C ? m.result.sb : m.result.sa), 0);
    const ranked = (T.teams || []).slice().sort((a, b) => (getTeam(b).ovr || 0) - (getTeam(a).ovr || 0)), fav = ranked[0], cRank = ranked.indexOf(C) + 1;
    const finSc = fin && R ? sc(fin, C) : '', [fw, fl] = finSc.split('-').map(Number), sweep = fin && fl === 0, close = fin && fw - fl === 1;
    const head = cRank > Math.max(2, ranked.length / 2) ? `${nm(C)} stun the field to win the ${ttl}` : sweep ? `${nm(C)} sweep their way to the ${ttl} title` : close ? `${nm(C)} survive a thriller to take the ${ttl}` : cRank === 1 ? `Favourites ${nm(C)} deliver at the ${ttl}` : `${nm(C)} are champions of the ${ttl}`;
    const paras = [];
    paras.push(fin && R ? `${nm(C)} beat ${nm(R)} ${finSc} in the ${(fin.label || fin.roundName || 'final').toLowerCase()} to lift the trophy, ${sweep ? 'without dropping a single game' : close ? 'needing every game to get there' : 'in control for most of the series'}.` : `${nm(C)} finished top of the ${ttl}.`);
    const beaten = mine.filter((m) => m.result.winner === C).map((m) => nm(m.a === C ? m.b : m.a));
    paras.push(`Their run: ${wins} series won${mine.length - wins ? ` and ${mine.length - wins} lost along the way` : ' without a defeat'}, ${gw} games to ${gl}.${beaten.length > 1 ? ` On the road to the title they got past ${beaten.slice(0, -1).join(', ')} and ${beaten[beaten.length - 1]}.` : ''}${cRank > 1 ? ` They came in as the ${E.ordinal(cRank)}-rated team of ${ranked.length}.` : ' They came in as the top-rated team and played like it.'}`);
    if (fav && fav !== C) {
      const out = all.filter((m) => (m.a === fav || m.b === fav) && m.result.loser === fav).pop();
      paras.push(out ? `The pre-tournament favourites ${nm(fav)} went out in the ${(out.roundName || out.label || 'bracket').toLowerCase()}, beaten ${sc(out, out.result.winner)} by ${nm(out.result.winner)}.` : `Favourites ${nm(fav)} could not convert their rating into the title.`);
    }
    const ups = all.filter((m) => m.result.upset), ot = all.reduce((a, m) => a + m.result.games.filter((g) => g.ot).length, 0), games = all.reduce((a, m) => a + m.result.games.length, 0);
    const big = ups.map((m) => ({ m, gap: (getTeam(m.result.loser).ovr || 0) - (getTeam(m.result.winner).ovr || 0) })).sort((a, b) => b.gap - a.gap)[0];
    paras.push(`${games} games were played across ${all.length} series${ot ? `, ${ot} of them decided in overtime` : ''}.${ups.length ? ` The bracket produced ${ups.length} upset${ups.length === 1 ? '' : 's'}${big ? `, the biggest when ${nm(big.m.result.winner)} knocked out ${nm(big.m.result.loser)} ${sc(big.m, big.m.result.winner)} despite ${/^(8|11|18)/.test(String(big.gap)) ? 'an' : 'a'} ${big.gap}-point rating gap` : ''}.` : ' The higher-rated team won almost every time.'}`);
    const rows = Object.values(T.stats || {}).filter((x) => x && x.name && x.gp);
    const mvp = rows.filter((x) => x.team === C).sort((a, b) => b.score - a.score)[0], tg = rows.slice().sort((a, b) => b.g - a.g)[0], sv = rows.slice().sort((a, b) => b.sv - a.sv)[0];
    if (mvp) paras.push(`${mvp.name} was the player of the tournament for ${nm(C)}: ${mvp.g} goals, ${mvp.a} assists and ${mvp.sv} saves in ${mvp.gp} games.${tg && tg.name !== mvp.name ? ` ${tg.name} (${nm(tg.team)}) finished as top scorer with ${tg.g} goals.` : ''}${sv && sv.sv ? ` ${sv.name} (${nm(sv.team)}) made the most saves, ${sv.sv}.` : ''}`);
    return { head, paras };
  }
  function openRecap() {
    const T = state.T; if (!T || !T.finished || !T.champion) return;
    const r = recapHTML(T), t = getTeam(T.champion);
    openModal(`${modalHead('Tournament recap', esc(T.title || E.FORMATS[T.format].name) + ' · ' + new Date().toLocaleDateString())}
      <div class="modal-body rc"><article class="rc-art" style="--tc:${esc(t.color || '#2f8cff')}"><div class="rc-kicker">Report</div><h3>${esc(r.head)}</h3>${r.paras.map((p, i) => `<p${i === 0 ? ' class="rc-lede"' : ''}>${esc(p)}</p>`).join('')}</article></div>
      <div class="modal-foot"><button class="btn" data-action="share-card">Download card</button><button class="btn primary" data-action="close-modal">Close</button></div>`, { size: 'md' });
  }

  /* ---------------- theme gallery ----------------
     Every theme in one place: the host cities (each with its palette and backdrop motif), events, leagues and cups.
     Clicking a card previews it on the whole page; it can then be used for a custom tournament. */
  const GAL_KINDS = [['all', 'All'], ['host', 'Host cities'], ['event', 'Events'], ['league', 'Leagues'], ['cup', 'Cups']];
  const galKind = (k, t) => (t.kind === 'host' || k.startsWith('host-') ? 'host' : k.startsWith('region-') ? 'league' : k.startsWith('cup-') ? 'cup' : 'event');
  function galList() {
    return Object.entries(THEMES).filter(([, t]) => t && t.a && t.b && t.c).map(([k, t]) => ({ k, t, kind: galKind(k, t) }));
  }
  /** a theme's preview tile: its colours, its backdrop motif (host cities) and its name */
  function galCard(x, cls) {
    const t = x.t, pat = t.motif && window.RLMotif ? window.RLMotif.css(t.motif) : '';
    const title = t.city || t.name, sub = t.kind === 'host' ? [t.country, t.region, t.major ? 'Majors' : '', t.worlds ? 'Worlds' : ''].filter(Boolean).join(' · ') : { event: 'Event', league: 'League', cup: 'Cup' }[x.kind] || '';
    const sk = t.kind === 'host' && t.motif && window.RLStyleKit ? window.RLStyleKit.of(t.motif) : null;
    return `<button class="gal-card${cls ? ' ' + cls : ''}${sk ? ` gk-c${sk[1]} gk-h${sk[2]}` : ''}${state.ui.galPick === x.k ? ' on' : ''}" data-action="gal-pick" data-v="${esc(x.k)}" style="--e1:${esc(t.a)};--e2:${esc(t.b)};--e3:${esc(t.c)};--e-on:${esc(t.on || '#fff')}${pat ? `;--pat:${esc(pat)}` : ''}" title="${esc(t.name)}">
      <span class="gal-prev"><b>${esc(title)}</b><span class="gal-sw"><i style="background:${esc(t.a)}"></i><i style="background:${esc(t.b)}"></i><i style="background:${esc(t.c)}"></i></span></span>
      <span class="gal-meta"><b>${esc(t.name)}</b><small>${esc(sub)}</small></span></button>`;
  }
  /** a host card with its intro button beside it (a button cannot hold another button) */
  const galItem = (x, cls) => {
    const nm = esc(x.t.city || x.t.name), on = state.ui.galListen === x.k;
    const intro = x.kind === 'host' && window.RLCutscene ? `<button class="gal-play" data-action="gal-intro" data-v="${esc(x.k)}" aria-label="Play the ${nm} intro">${window.RLIcon ? window.RLIcon('play') : '▶'} Intro</button>` : '';
    const music = window.RLBgm ? `<button class="gal-play gal-music${on ? ' on' : ''}" data-action="gal-listen" data-v="${esc(x.k)}" aria-pressed="${on}" aria-label="${on ? 'Stop' : 'Listen to'} the ${nm} background music">${on ? '■ Stop' : '♪ Music'}</button>` : '';
    return `<div class="gal-item${on ? ' listening' : ''}">${galCard(x, cls)}<span class="gal-btns">${intro}${music}</span></div>`;
  };
  /** play a host city's intro: the broadcast opener in its colours, then the city reveal, with a sample field */
  function playHostIntro(key) {
    const t = THEMES[key]; if (!t || !t.city || !window.RLCutscene) return;
    const field = rankedTeams(curSeason()).filter((x) => !x.custom).slice(0, 16).map((x) => ({ badge: badge(x, 'md'), name: x.name, short: x.tag || x.name, region: x.region }));
    const flag = (DATA.flagFor && DATA.flagFor(t.country)) || '';
    const kind = t.major ? 'Major' : t.worlds ? 'World Championship' : 'Major';
    window.RLCutscene.play({ city: t.city, country: t.country, flag, palette: t, worlds: !t.major && !!t.worlds, kicker: `Intro preview · ${t.city} ${kind}`, chip: 'Preview', field, note: `This is the intro ${t.city} gets when it hosts a ${kind} in career mode. The teams are a sample: the 16 best of the current season.` }, () => { if (state.view === 'gallery') render(); });
  }
  function renderGallery() {
    const ui = state.ui, all = galList(), kind = ui.galKind || 'all', reg = ui.galReg || 'all', q = (ui.galQ || '').trim().toLowerCase(), sort = ui.galSort || 'name';
    const hue = (hex) => { const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx === mn) return 400 + mx; const d = mx - mn; return (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60; };
    { const key = [kind, reg, q, sort].join('|'); if (ui.galKey !== key) { ui.galKey = key; ui.galN = 60; } }
    let list = all.filter((x) => (kind === 'all' || x.kind === kind) && (reg === 'all' || x.t.region === reg) && (!q || (x.t.name + ' ' + (x.t.country || '') + ' ' + (x.t.region || '')).toLowerCase().includes(q)));
    list.sort(sort === 'colour' ? (a, b) => hue(a.t.a) - hue(b.t.a) : sort === 'region' ? (a, b) => String(a.t.region || 'zz').localeCompare(String(b.t.region || 'zz')) || a.t.name.localeCompare(b.t.name) : (a, b) => a.t.name.localeCompare(b.t.name));
    const regs = ['all', 'EU', 'NA', 'SAM', 'MENA', 'APAC', 'OCE', 'SSA'];
    const cnt = (k) => all.filter((x) => k === 'all' || x.kind === k).length;
    const pick = ui.galPick && THEMES[ui.galPick] ? THEMES[ui.galPick] : null;
    app.innerHTML = `<div class="gal">
      <div class="page-head" data-crumb="Theme gallery"><button class="btn sm" data-action="nav" data-v="home">${window.RLIcon ? window.RLIcon('left') : ''} Main menu</button><h1>Theme gallery <span class="muted" style="font-size:.5em;font-family:var(--font)">· ${all.length} themes</span></h1><div class="head-actions"><button class="btn sm" data-action="nav" data-v="studio">${window.RLIcon ? window.RLIcon('edit') : ''} Make your own</button></div></div>
      ${ui.galListen && THEMES[ui.galListen] ? `<div class="gal-bar gal-now"><span>♪ Now playing: the <b>${esc(THEMES[ui.galListen].name)}</b> background music${window.RLSfx && !window.RLSfx.on ? ' · sound is muted (speaker button at the top)' : ''}</span><button class="btn sm" data-action="gal-listen" data-v="${esc(ui.galListen)}">Stop the music</button></div>` : ''}
      ${pick ? `<div class="gal-bar"><span>Previewing <b>${esc(pick.name)}</b> on the whole page</span>${pick.city && window.RLCutscene ? `<button class="btn sm" data-action="gal-intro" data-v="${esc(ui.galPick)}">${window.RLIcon ? window.RLIcon('play') : '▶'} Play the intro</button>` : ''}<button class="btn sm primary" data-action="gal-use" data-v="${esc(ui.galPick)}">Use for a custom tournament</button><button class="btn sm" data-action="gal-pick" data-v="">Stop preview</button></div>` : '<p class="help gal-help">Click a theme to preview it on the whole page. Every host city has its own colours and its own backdrop pattern.</p>'}
      <div class="gal-tools"><input class="input" id="galQ" placeholder="Search a city, country or event" value="${esc(ui.galQ || '')}" aria-label="Search themes" />
        <div class="seg" role="group" aria-label="Kind">${GAL_KINDS.map(([k, n]) => `<button class="${k === kind ? 'active' : ''}" data-action="gal-kind" data-v="${k}">${n} <small>${cnt(k)}</small></button>`).join('')}<button class="${kind === 'pl' ? 'active' : ''} gal-pl-tab" data-action="gal-kind" data-v="pl">♪ Playlists <small>${cnt('host') + 1}</small></button></div>
        <div class="seg" role="group" aria-label="Region">${regs.map((r) => `<button class="${r === reg ? 'active' : ''}" data-action="gal-reg" data-v="${r}">${r === 'all' ? 'All regions' : r}</button>`).join('')}</div>
        ${window.RLCutscene ? `<button class="btn sm" data-action="gal-intro" data-v="*random" title="A random host city's intro">${window.RLIcon ? window.RLIcon('play') : '▶'} Random intro</button>` : ''}<label class="bt-inline">Sort<select class="select" id="galSort">${[['name', 'Name'], ['region', 'Region'], ['colour', 'Colour']].map(([k, n]) => `<option value="${k}" ${k === sort ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      ${kind === 'pl' ? playlistsHTML(all, reg, q) : `<p class="muted gal-count">${list.length} theme${list.length === 1 ? '' : 's'}</p>
      <div class="gal-grid">${list.slice(0, ui.galN || 60).map((x) => galItem(x)).join('') || '<p class="muted">No theme matches.</p>'}</div>${list.length > (ui.galN || 60) ? `<button class="btn rk-more" data-action="gal-more">Show 60 more <small>(${list.length - (ui.galN || 60)} left)</small></button>` : ''}`}</div>`;
    const qi = $('#galQ'); if (qi) qi.addEventListener('input', () => { ui.galQ = qi.value; const pos = qi.selectionStart; render(); const n = $('#galQ'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
    const so = $('#galSort'); if (so) so.addEventListener('change', () => { ui.galSort = so.value; render(); });
  }
  /** The Playlists page of the theme gallery: every place's ten songs, each one playable. */
  function playlistsHTML(all, reg, q) {
    const B = window.RLBgm; if (!B || !B.playlistFor) return '<p class="muted">Music is not available.</p>';
    const order = { event: 0, league: 1, cup: 2, host: 3 };
    const places = [{ k: '*home', t: { name: 'Main Menu', a: '#ff8a1f', b: '#1a2a6c', c: '#f6f6f4' }, kind: 'menu' }]
      .concat(all.filter((x) => x.kind !== 'cup').sort((a, b) => order[a.kind] - order[b.kind] || a.t.name.localeCompare(b.t.name)))
      .filter((x) => (reg === 'all' || x.kind === 'menu' || x.t.region === reg) && (!q || (x.t.name + ' ' + (x.t.country || '')).toLowerCase().includes(q)));
    const shown = places.slice(0, state.ui.plN || 30), N = window.RLBgm.now ? window.RLBgm.now() : null, ctxId = window.RLBgm.context;
    const card = (x) => {
      const pl = B.playlistFor(x.k === '*home' ? { key: '', name: '' } : { key: x.k, name: x.t.name }), live = pl.id === ctxId && B.playing;
      return `<article class="pl-card${live ? ' live' : ''}" style="--e1:${esc(x.t.a)};--e2:${esc(x.t.b)};--e3:${esc(x.t.c)}">
        <header><span class="pl-dot"></span><div><b>${esc(x.k === '*home' ? 'Main Menu' : x.t.city || x.t.name)}</b><small>${esc(x.k === '*home' ? 'The title screen' : [x.t.country, x.t.region, { host: 'Host city', event: 'Event', league: 'League' }[x.kind]].filter(Boolean).join(' · '))}</small></div>${live ? '<em class="pl-live"><span class="bgm-eq"><b></b><b></b><b></b></span> Playing</em>' : ''}</header>
        <ol>${pl.list.map((s) => `<li><button class="pl-song${live && N && N.i === s.i ? ' on' : ''}" data-action="pl-play" data-v="${esc(x.k)}|${s.i}"><i>${s.i + 1}</i><span><b>${esc(s.name)}</b><small>${esc(s.form)} · ${esc(s.lead)} · ${s.bpm} BPM</small></span>${window.RLIcon ? window.RLIcon('play') : '▶'}</button></li>`).join('')}</ol></article>`;
    };
    return `<p class="muted gal-count">${places.length} playlists · ten songs each, all different: the theme plus nine songs in the place's own sound, from fourteen styles (festival, ballad, street, club, cinematic, lo-fi, duet, acoustic, jazz, synth-pop, island, march, ambient, rock)</p>
      <div class="pl-grid">${shown.map(card).join('') || '<p class="muted">No playlist matches.</p>'}</div>
      ${places.length > shown.length ? `<div class="pl-more"><button class="btn" data-action="pl-more">Show more playlists (${places.length - shown.length} left)</button></div>` : ''}`;
  }
  /** home page strip: a few host cities, a different set every day */
  function galStrip() {
    const hosts = galList().filter((x) => x.kind === 'host'); if (!hosts.length) return '';
    const d = new Date(), seed = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate();
    const pick = Array.from({ length: Math.min(6, hosts.length) }, (_, i) => hosts[(seed * 37 + i * Math.floor(hosts.length / 6 + 1)) % hosts.length]);
    return `<div class="gal-strip">${pick.map((x) => galItem(x, 'mini')).join('')}</div><div class="gal-more"><span class="muted">${galList().length} themes · ${hosts.length} host cities, each with its own colours and pattern</span><button class="btn sm primary" data-action="nav" data-v="gallery">Open the gallery</button></div>`;
  }

  /* ---------------- trophy room ----------------
     Every tournament you finish (not career events or single matches) is logged in rlsim.history, newest first. */
  const HX_KEY = 'rlsim.history';
  function hxLoad() { try { const d = JSON.parse(localStorage.getItem(HX_KEY) || 'null'); if (Array.isArray(d)) return d; } catch (e) { /* blocked */ } return []; }
  function hxSave(d) { try { localStorage.setItem(HX_KEY, JSON.stringify(d.slice(0, 300))); } catch (e) { /* storage full */ } }
  /** The champion's run: series played and won. */
  function champRun(T) { const ms = T.order.map((id) => T.matches[id]).filter((m) => m.result && !m.result.bye && (m.a === T.champion || m.b === T.champion)); return { ms, wins: ms.filter((m) => m.result.winner === T.champion).length }; }
  function logFinished(T) {
    if (!T || !T.finished || T.logged || T.career || (T.cfg && T.cfg.custom) || !T.champion) return;
    T.logged = true; save();
    const c = getTeam(T.champion), rows = Object.values(T.stats || {}).filter((x) => x && x.name);
    const mvp = rows.filter((x) => x.team === T.champion).sort((a, b) => b.score - a.score)[0];
    const sc = rows.slice().sort((a, b) => b.g - a.g).slice(0, 8).map((x) => [x.name, getTeam(x.team).name, x.g]);
    const { ms, wins } = champRun(T), ids = T.teams || [];
    const rank = ids.slice().sort((a, b) => (getTeam(b).ovr || 0) - (getTeam(a).ovr || 0)).indexOf(T.champion) + 1;
    const d = hxLoad();
    d.unshift({ at: Date.now(), t: T.title || E.FORMATS[T.format].name, f: T.format, n: ids.length, c: c.name, cc: c.color || '', r: T.runnerUp ? getTeam(T.runnerUp).name : '', mvp: mvp ? [mvp.name, getTeam(mvp.team).name] : null, sc, rank, w: wins, l: ms.length - wins, side: !!T.side || /^(x[12]:|c:~[12]:)/.test(ids[0] || '') });
    hxSave(d);
    // achievements from the finished event
    achUnlock('first');
    if (d.length >= 10) achUnlock('ten');
    if (d.length >= 25) achUnlock('twentyfive');
    if (ids.length >= 128) achUnlock('mega');
    if (T.format === 'league') achUnlock('league');
    if (d[0].side) achUnlock('side');
    if (rank > ids.length / 2 && ids.length >= 8) achUnlock('upset');
    if (ms.length >= 3 && wins === ms.length) achUnlock('flawless');
  }
  function openTrophyRoom() {
    const d = hxLoad(), fr = (window.RLFree && window.RLFree.peek() || {}).hist || [];
    const count = (f) => { const o = {}; d.forEach((x) => { const k = f(x); if (k) o[k] = (o[k] || 0) + 1; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
    const titles = count((x) => x.c), mvps = count((x) => x.mvp && x.mvp[0] + '|' + x.mvp[1]);
    const goals = {}; d.forEach((x) => (x.sc || []).forEach(([n, t, g]) => { const k = n + '|' + t; goals[k] = (goals[k] || 0) + g; }));
    const gl = Object.entries(goals).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const ups = d.filter((x) => x.n >= 8 && x.rank > x.n / 2).sort((a, b) => b.rank / b.n - a.rank / a.n)[0];
    const lead = (rows, fmt) => rows.length ? `<div class="leader-list">${rows.slice(0, 8).map(([k, v], i) => { const [a, b] = k.split('|'); return `<div class="leader"><span class="rk">${i + 1}</span><span class="who"><b>${esc(a)}</b>${b ? `<small>${esc(b)}</small>` : ''}</span><span class="val">${fmt(v)}</span></div>`; }).join('')}</div>` : '<p class="muted" style="font-size:13px">Nothing yet.</p>';
    openModal(`${modalHead('Trophy room', d.length ? `${d.length} tournament${d.length === 1 ? '' : 's'} finished in this browser` : 'Every tournament you finish is kept here')}
      <div class="modal-body tr-room">${d.length ? `
        <div class="pk-stats"><div><small>Tournaments</small><b>${d.length}</b></div><div><small>Different champions</small><b>${titles.length}</b></div><div><small>Most titles</small><b>${esc(titles[0][0])} · ${titles[0][1]}</b></div>${ups ? `<div><small>Biggest upset</small><b>${esc(ups.c)} <span class="muted">(${E.ordinal(ups.rank)} of ${ups.n})</span></b></div>` : ''}</div>
        <div class="tr-grid"><div><div class="tile-kicker">Most titles</div>${lead(titles, (v) => v + '🏆')}</div><div><div class="tile-kicker">Most MVP awards</div>${lead(mvps, (v) => v)}</div><div><div class="tile-kicker">Most goals</div>${lead(gl, (v) => v)}</div></div>
        <div class="tile-kicker" style="margin-top:14px">Recent tournaments</div>
        <div class="table-wrap"><table class="st"><thead><tr><th class="l">Tournament</th><th class="l">Champion</th><th class="l">Runner-up</th><th class="l">MVP</th><th>Run</th></tr></thead><tbody>${d.slice(0, 40).map((x) => `<tr><td class="l">${esc(x.t)}<br><small class="muted">${new Date(x.at).toLocaleDateString()} · ${x.n} ${x.side ? 'entrants' : 'teams'}</small></td><td class="l"><span class="tr-sw" style="--tc:${/^#[0-9a-f]{6}$/i.test(x.cc) ? x.cc : '#64748b'}"></span><b>${esc(x.c)}</b>${x.rank > x.n / 2 && x.n >= 8 ? ' <span class="tag-hot">Upset</span>' : ''}</td><td class="l">${esc(x.r || '—')}</td><td class="l">${x.mvp ? esc(x.mvp[0]) : '—'}</td><td>${x.w}-${x.l}</td></tr>`).join('')}</tbody></table></div>`
        : `<div class="tr-none"><div class="tr-shelf" aria-hidden="true"><i>🥈</i><i>🏆</i><i>🥉</i></div><b>The shelf is still empty</b><p>Finish any tournament outside career mode, watched or simulated, and its champion, MVP and top scorers stand here.</p><div class="gd-b"><button class="btn primary" data-action="gd-go" data-a="hub-path" data-v="rlcs27">RLCS 2027 events</button><button class="btn" data-action="dy-open">Daily challenge</button></div></div>`}${fr.length ? `<div class="tile-kicker" style="margin-top:14px">Freestyle tournaments</div><div class="leader-list">${fr.slice(0, 8).map((x) => `<div class="leader"><span class="rk">🎪</span><span class="who"><b>${x.f || ''} ${esc(x.w)}</b><small>${esc(x.n)}</small></span><span class="val">${x.b ? x.b.s.toFixed(1) : ''}</span></div>`).join('')}</div>` : ''}</div>
      <div class="modal-foot">${d.length ? '<button class="btn danger" data-action="hx-clear" style="margin-right:auto">Clear history</button>' : ''}<button class="btn" data-action="ach-open">Achievements</button><button class="btn primary" data-action="close-modal">Close</button></div>`, { size: 'lg' });
  }

  function confirmBox(title, sub, btn, fn) {
    openModal(`${modalHead(title, sub)}<div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" id="cbGo">${esc(btn)}</button></div>`, { size: 'sm' });
    const b = document.getElementById('cbGo'); if (b) b.onclick = () => { closeModal(); fn(); };
  }
  /* ---------------- achievements ----------------
     Site-wide badges (rlsim.ach: id -> unlock time), unlocked by what you do anywhere in the simulator. */
  const ACH = [
    ['first', '🏆', 'First champion', 'Finish a tournament.'],
    ['ten', '🎖️', 'Seasoned organiser', 'Finish 10 tournaments.'],
    ['twentyfive', '🏟️', 'Tournament addict', 'Finish 25 tournaments.'],
    ['mega', '🌐', 'Go big', 'Finish a tournament with 128 teams.'],
    ['league', '📅', 'The long haul', 'Finish a full league season.'],
    ['side', '🥇', 'Solo act', 'Finish a 1v1 or 2v2 tournament.'],
    ['upset', '🐴', 'Cinderella story', 'See a team from the bottom half of the field win it all.'],
    ['flawless', '💎', 'Flawless', 'See a champion win every series it played (3 or more).'],
    ['live', '📺', 'Front row seat', 'Watch a whole series live.'],
    ['live3d', '🚗', 'In the arena', 'Watch a whole series in the 3D physics view.'],
    ['pick1', '🎯', 'Called it', 'Get a Pick’em champion right.'],
    ['pick6', '🔮', 'Perfect prediction', 'Get both the champion and the runner-up right.'],
    ['pick5', '🧠', 'Oracle', 'Call 5 Pick’em champions.'],
    ['card', '🖼️', 'Poster maker', 'Download a champion card.'],
    ['accent', '🎨', 'Make it yours', 'Change the accent colour.'],
    ['world', '🌍', 'World builder', 'Create a custom world.'],
    ['career', '📋', 'In the dugout', 'Start a career.'],
    ['draft', '📝', 'Draft day', 'Finish an all-star draft.'],
    ['daily', '📆', 'Daily habit', 'Play a daily challenge.'],
    ['dailyok', '🗓️', 'Daily winner', 'Call a daily challenge champion.'],
    ['fantasy', '🧩', 'Fantasy manager', 'Score a fantasy lineup.'],
    ['fantasy80', '💯', 'Sharp eye', 'Score 80% of the perfect fantasy lineup.'],
    ['streak7', '🔥', 'A whole week', 'Play the daily challenge seven days in a row.'],
    ['mech25', '🎩', 'Trick spotter', 'See 25 different mechanics in matches.'],
    ['mech75', '🛞', 'Mechanic', 'See 75 different mechanics in matches.'],
    ['mech125', '🌪️', 'Seen it all', 'See 125 different mechanics in matches.'],
    ['free1', '🎪', 'On stage', 'Finish a freestyle tournament.'],
    ['freewin', '👑', 'Best goal', 'Win a freestyle tournament with your own freestyler.'],
    ['free90', '✨', 'Ninety plus', 'See a freestyle run worth 90 points or more.'],
  ];
  /** how far along the ones are that count something: [now, goal] */
  function achProg(id) { const n = hxLoad().length, m = Object.keys(mechSeen).length; const o = { first: [n, 1], ten: [n, 10], twentyfive: [n, 25], pick5: [pkLoad().champ, 5], streak7: [dyLoad().best || 0, 7], mech25: [m, 25], mech75: [m, 75], mech125: [m, 125] }[id]; return o ? [Math.min(o[0], o[1]), o[1]] : null; }
  const ACH_KEY = 'rlsim.ach';
  function achLoad() { try { const d = JSON.parse(localStorage.getItem(ACH_KEY) || 'null'); if (d && typeof d === 'object') return d; } catch (e) { /* blocked */ } return {}; }
  function achUnlock(id) {
    const a = ACH.find((x) => x[0] === id); if (!a) return;
    const d = achLoad(); if (d[id]) return;
    d[id] = Date.now(); try { localStorage.setItem(ACH_KEY, JSON.stringify(d)); } catch (e) { return; }
    setTimeout(() => toast(a[1] + ' Achievement unlocked: ' + a[2]), 400);
  }
  window.RLAch = achUnlock;
  function openAch() {
    ['mech25', 'mech75', 'mech125', 'streak7'].forEach((id) => { const p = achProg(id); if (p[0] >= p[1]) achUnlock(id); });
    const d = achLoad(), done = ACH.filter((a) => d[a[0]]).sort((a, b) => d[b[0]] - d[a[0]]), open = ACH.filter((a) => !d[a[0]]).map((a) => ({ a, p: achProg(a[0]) })).sort((x, y) => (y.p ? y.p[0] / y.p[1] : 0) - (x.p ? x.p[0] / x.p[1] : 0)), n = done.length;
    const card = ([id, ic2, t, s], p) => `<div class="ach${d[id] ? ' on' : ''}"><span class="ach-ic" aria-hidden="true">${ic2}</span><div><b>${esc(t)}</b><small>${esc(s)}</small>${d[id] ? `<em>${new Date(d[id]).toLocaleDateString()}</em>` : p ? `<span class="ach-p"><i><u style="width:${Math.round(100 * p[0] / p[1])}%"></u></i>${p[0]} of ${p[1]}</span>` : ''}</div></div>`;
    openModal(`${modalHead('Achievements', `${n} of ${ACH.length} unlocked`)}
      <div class="modal-body"><div class="ach-bar"><i style="width:${Math.round((n / ACH.length) * 100)}%"></i></div>
        ${n ? `<h3 class="ach-h">Unlocked</h3><div class="ach-grid">${done.map((a) => card(a)).join('')}</div>` : ''}<h3 class="ach-h">${n ? 'Still to get' : 'Start with one of these'}</h3><div class="ach-grid">${open.map((x) => card(x.a, x.p)).join('')}</div></div>
      <div class="modal-foot"><button class="btn" data-action="hx-open">Trophy room</button><button class="btn primary" data-action="close-modal">Close</button></div>`, { size: 'lg', focus: false });
  }

  /* ---------------- share card ----------------
     A 1200×630 PNG of the champion: title, team, players, record and awards, in the team's colours. */
  function shareCard() {
    const T = state.T; if (!T || !T.champion) return;
    const t = getTeam(T.champion), W = 1200, H = 630;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d'); if (!x) { toast('Images are not supported in this browser.'); return; }
    const col = /^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '#1f8bff';
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, col); g.addColorStop(0.55, '#0b1230'); g.addColorStop(1, '#050816');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.globalAlpha = 0.08; x.fillStyle = '#fff'; for (let i = -H; i < W; i += 46) { x.beginPath(); x.moveTo(i, H); x.lineTo(i + H, 0); x.lineTo(i + H + 18, 0); x.lineTo(i + 18, H); x.fill(); } x.globalAlpha = 1;
    const acc = getComputedStyle(document.documentElement).getPropertyValue('--vermilion').trim() || '#f2542d';
    x.fillStyle = acc; x.fillRect(0, H - 14, W, 14);
    const font = (w, sz, fam) => `${w} ${sz}px ${fam || '"Barlow Condensed", "Chakra Petch", "Inter", sans-serif'}`;
    const fit = (txt, w, sz, max) => { x.font = font(w, sz); while (x.measureText(txt).width > max && sz > 18) { sz -= 2; x.font = font(w, sz); } return sz; };
    x.fillStyle = 'rgba(255,255,255,.75)'; fit((T.title || E.FORMATS[T.format].name).toUpperCase(), 700, 34, W - 120); x.fillText((T.title || E.FORMATS[T.format].name).toUpperCase(), 60, 82);
    x.fillStyle = acc; x.font = font('italic 800', 30); x.fillText(T.cfg && T.cfg.custom ? 'MATCH WINNER' : 'CHAMPIONS', 60, 128);
    // crest
    x.beginPath(); x.arc(170, 300, 106, 0, Math.PI * 2); x.fillStyle = col; x.fill(); x.lineWidth = 8; x.strokeStyle = 'rgba(255,255,255,.85)'; x.stroke();
    x.fillStyle = '#fff'; const tag = String(t.tag || t.name.slice(0, 3)).toUpperCase().slice(0, 4); fit(tag, 800, 70, 170); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(tag, 170, 304); x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.fillStyle = '#fff'; const sz = fit(t.name.toUpperCase(), 'italic 800', 96, W - 400); x.fillText(t.name.toUpperCase(), 320, 300);
    x.fillStyle = 'rgba(255,255,255,.8)'; x.font = font(600, 30, '"Inter", sans-serif'); x.fillText((t.players || []).slice(0, 3).map((p) => p.name).join('  ·  '), 322, 300 + Math.max(40, sz * 0.5));
    const rows = Object.values(T.stats || {}).filter((s) => s && s.name), mvp = rows.filter((s) => s.team === T.champion).sort((a, b) => b.score - a.score)[0];
    const ms = T.order.map((id) => T.matches[id]).filter((m) => m.result && !m.result.bye && (m.a === T.champion || m.b === T.champion)), wins = ms.filter((m) => m.result.winner === T.champion).length;
    const fin = ms[ms.length - 1], ru = T.runnerUp ? getTeam(T.runnerUp) : null;
    const boxes = [['Record', `${wins}-${ms.length - wins} in series`], ru && fin ? ['Final', `${fin.result.winner === fin.a ? fin.result.sa + '-' + fin.result.sb : fin.result.sb + '-' + fin.result.sa} vs ${ru.name}`] : null, mvp ? ['MVP', `${mvp.name} · ${mvp.g} goals`] : null].filter(Boolean);
    boxes.forEach(([k, v], i) => { const bx = 60 + i * 370, by = 470; x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(bx, by, 350, 100); x.fillStyle = acc; x.fillRect(bx, by, 6, 100); x.fillStyle = 'rgba(255,255,255,.65)'; x.font = font(700, 22); x.fillText(k.toUpperCase(), bx + 22, by + 36); x.fillStyle = '#fff'; fit(v, 700, 32, 310); x.fillText(v, bx + 22, by + 76); });
    x.fillStyle = 'rgba(255,255,255,.55)'; x.font = font(600, 20, '"Inter", sans-serif'); x.textAlign = 'right'; x.fillText('RL Esports Simulator', W - 60, 82); x.textAlign = 'left';
    const name = ((T.title || 'tournament') + '-' + t.name).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() + '.png';
    const fallback = () => { const url = cv.toDataURL('image/png'); openModal(`${modalHead('Champion card', 'Right-click or long-press the image to save it.')}<div class="modal-body"><img class="share-img" src="${url}" alt="${esc(t.name)} champion card" /></div><div class="modal-foot"><button class="btn primary" data-action="close-modal">Close</button></div>`, { size: 'md' }); };
    try {
      cv.toBlob((b) => { if (!b) { fallback(); return; } const url = URL.createObjectURL(b), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); toast('Champion card saved as ' + name + '.'); achUnlock('card'); }, 'image/png');
    } catch (e) { fallback(); }
  }

  function openChampion(skipCeremony) {
    const T = state.T;
    if (!skipCeremony && !T.ceremonyShown && window.RLCeremony && state.settings.autoIntros !== false) { T.ceremonyShown = true; save(); closeModal(); playCeremony(T, () => { if (state.T === T) openChampion(true); }); return; }
    const t = getTeam(T.champion);
    const rows = Object.values(T.stats).filter((s) => s && s.name);
    const mvp = rows.filter((s) => s.team === T.champion).sort((a, b) => b.score - a.score)[0];
    const topG = rows.slice().sort((a, b) => b.g - a.g || b.score - a.score)[0];
    const topSv = rows.slice().sort((a, b) => b.sv - a.sv)[0];
    const ms = T.order.map((id) => T.matches[id]).filter((m) => m.result && !m.result.bye && (m.a === T.champion || m.b === T.champion));
    const wins = ms.filter((m) => m.result.winner === T.champion).length;
    const award = (lbl, p, val) => p ? `<div class="award"><small>${lbl}</small><b>${esc(p.name)}</b><span class="muted">${esc(getTeam(p.team).name)} · ${val}</span></div>` : '';
    openModal(`${modalHead(T.cfg && T.cfg.custom ? 'Match winner' : 'Champions', esc(T.title || E.FORMATS[T.format].name) + ' · ' + entrants(T))}
      <div class="modal-body"><div class="champion"><div class="trophy">🏆</div>${badge(t, 'xl')}<h3>${esc(t.name)}</h3><p class="muted">${t.players.slice(0, 3).map((p) => (p.flag || '') + ' ' + esc(p.name)).join(' · ')}</p><p>${wins} series wins from ${ms.length}${T.runnerUp ? ' · beat ' + esc(getTeam(T.runnerUp).name) + ' in the final' : ''}.</p></div>
        <div id="tgBox">${topBox(T)}</div>
        <div class="award-grid">${award('Tournament MVP', mvp, mvp && mvp.score + ' pts')}${award('Top scorer', topG, topG && topG.g + ' goals')}${award('Wall award', topSv, topSv && topSv.sv + ' saves')}</div>
        ${(() => { const r = fnGrade(T); return r ? `<div class="pk-res ${r.best > 0 && r.pts >= r.best * 0.8 ? 'ok' : ''} fn-res"><b>🧩 Fantasy: ${r.pts} pts</b><span>Perfect lineup ${r.best} · ${r.best > 0 ? Math.round((r.pts / r.best) * 100) : 0}% · top scorer of yours: ${esc(r.mine.slice().sort((a, b) => b.pts - a.pts)[0].name)}</span><button class="btn sm" data-action="fn-result">Details</button></div>` : ''; })()}
        ${(() => { const r = gradePick(T); if (!r) return ''; const rec = pkLoad(); return `<div class="pk-res ${r.cOk ? 'ok' : 'no'}"><b>${r.cOk ? '🎯 You called it!' : '❌ Pick’em miss'}</b><span>You picked ${esc(getTeam(T.pick.champ).name)} over ${esc(getTeam(T.pick.final).name)} · <b>${r.pts} point${r.pts === 1 ? '' : 's'}</b> · record ${rec.pts} pts from ${rec.played}</span><button class="btn sm" data-action="pk-record">Record</button></div>`; })()}</div>
      <div class="modal-foot"><button class="btn" data-action="recap-open">Read the recap</button><button class="btn" data-action="share-card">Download card</button><button class="btn" data-action="replay-ceremony"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> Replay ceremony</button><button class="btn" data-action="export-results">Save tournament</button><button class="btn" data-action="champ-fixtures">View team fixtures</button>${T.career ? '<button class="btn primary" data-action="nav" data-v="career">Back to career <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button>' : '<button class="btn primary" data-action="run-it-back">Run it back <svg class="ic ic-replay" aria-hidden="true"><use href="#i-replay"></use></svg></button>'}</div>`, { size: 'md' });
    topLive(T, 'tgBox', () => topBox(T));
  }

  /* ---------------- Settings & guide ---------------- */
  /** The speaker button in the top bar mirrors the sound setting. */
  function syncSfxBtn() {
    const b = document.getElementById('sfxBtn'); if (!b || !window.RLSfx) return;
    const on = window.RLSfx.on;
    document.querySelectorAll('.hub-sfx').forEach((x) => { x.innerHTML = window.RLIcon(on ? 'sound' : 'mute'); x.setAttribute('aria-label', on ? 'Sound effects on' : 'Sound effects off'); });
    b.innerHTML = window.RLIcon(on ? 'sound' : 'mute'); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', on ? 'Sound effects on' : 'Sound effects off'); b.title = on ? 'Sound effects: on' : 'Sound effects: off';
  }
  function openSettings() {
    const st = state.settings;
    openModal(`${modalHead('Settings', '')}
      <div class="modal-body">
        
        <div class="field"><label for="setSpeed">Default playback speed</label><select class="select" id="setSpeed">${SPEEDS.map((s) => `<option value="${s}" ${st.speed === s ? 'selected' : ''}>${s}×</option>`).join('')}</select></div>
        <div class="field"><label for="setMode">Default viewer</label><select class="select" id="setMode">${[['extended', 'Extended (pitch + commentary)'], ['highlights', 'Highlights only'], ['commentary', 'Commentary only']].map(([k, v]) => `<option value="${k}" ${st.mode === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="field"><label for="setSfx">Sound effects</label><div class="sfx-row"><label class="sfx-switch"><input type="checkbox" id="setSfx" ${window.RLSfx && window.RLSfx.on ? 'checked' : ''} /> <span>Enabled</span></label><input type="range" id="setVol" min="0" max="100" value="${Math.round((window.RLSfx ? window.RLSfx.volume : 0.55) * 100)}" aria-label="Sound effects volume" /></div></div>
        <div class="field"><label for="setMusic">Intro music</label><div class="sfx-row"><label class="sfx-switch"><input type="checkbox" id="setMusic" ${window.RLSfx && window.RLSfx.music ? 'checked' : ''} /> <span>Enabled</span></label><input type="range" id="setMVol" min="0" max="100" value="${Math.round((window.RLSfx ? window.RLSfx.musicVolume : 0.5) * 100)}" aria-label="Music volume" /></div><p class="help" style="margin:4px 0 0">Themed music for the Major, Esports World Cup and Worlds Week intros.</p></div>
        <div class="field"><label for="setBgm">Background music</label><div class="sfx-row"><label class="sfx-switch"><input type="checkbox" id="setBgm" ${window.RLSfx && window.RLSfx.bgm ? 'checked' : ''} /> <span>Enabled</span></label><input type="range" id="setBVol" min="0" max="100" value="${Math.round((window.RLSfx ? window.RLSfx.bgmVolume : 0.4) * 100)}" aria-label="Background music volume" /></div><p class="help" style="margin:4px 0 0">A chill loop while you browse. It pauses during intros and ceremonies.</p></div>
        <div class="field"><label for="setMotion">Animations</label><select class="select" id="setMotion">${[['system', 'Follow my device'], ['full', 'Full'], ['reduced', 'Reduced (no menu motion)']].map(([k, v]) => `<option value="${k}" ${(st.motion || 'system') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="field"><label>Text size</label><div class="seg" id="setText">${[['normal', 'Normal'], ['large', 'Large'], ['xl', 'Larger']].map(([k, v]) => `<button type="button" class="${(st.textSize || 'normal') === k ? 'active' : ''}" data-action="set-text" data-v="${k}">${v}</button>`).join('')}</div></div>
        <div class="field"><label for="setAccentC">Accent colour</label><div class="acc-row" role="radiogroup" aria-label="Accent colour">${Object.entries(ACCENTS).map(([k, a]) => `<button type="button" role="radio" aria-checked="${(st.accent || 'vermilion') === k}" class="acc-sw${(st.accent || 'vermilion') === k ? ' on' : ''}" style="--sw:${a.c}" data-action="set-accent" data-v="${k}" title="${a.n}"><i></i><span>${a.n}</span></button>`).join('')}<label class="acc-pick" title="Any colour"><input type="color" id="setAccentC" value="${accentHex(st)}" /><span>Any colour</span></label></div></div>
        <div class="field"><label for="setBgC">Background colour</label><div class="acc-row" role="radiogroup" aria-label="Background colour">${Object.entries(BG_PRESETS).map(([k, [n, c]]) => `<button type="button" role="radio" aria-checked="false" class="acc-sw bg-sw" style="--sw:${c}" data-action="set-bg" data-c="${c}" title="${n}"><i></i><span>${n}</span></button>`).join('')}<label class="acc-pick" title="Any colour"><input type="color" id="setBgC" value="${okColor(st.bg) ? st.bg : BG_PRESETS.navy[1]}" /><span>Any colour</span></label></div><p class="help" id="bgNote" style="margin:4px 0 0"></p>
          <button type="button" class="btn sm" data-action="reset-colours" style="margin-top:6px">Reset colours</button></div>
        <div class="field"><label for="setIntros">Intros and ceremonies</label><select class="select" id="setIntros">${[['full', 'Play the full intro'], ['short', 'Short: skip the broadcast opener, show the city'], ['off', 'Off: start them yourself']].map(([k, n]) => `<option value="${k}" ${(st.autoIntros === false ? 'off' : st.introLen || 'full') === k ? 'selected' : ''}>${n}</option>`).join('')}</select><p class="help" style="margin:4px 0 0">Off: Major intros and trophy ceremonies wait for you to start them (the Watch intro and Replay ceremony buttons).</p></div>
        ${window.RLDecals ? `<div class="field"><label>Car decals</label><div class="toolbar"><button type="button" class="btn" data-action="decals">Choose decals</button><span class="help" id="setDecalsNow">${esc(dcLine())}</span></div></div>` : ''}
        <div class="field"><label for="setWake">Phones and tablets</label><label class="sfx-switch"><input type="checkbox" id="setWake" ${st.wake !== false ? 'checked' : ''} /> <span>Keep the screen on during matches and intros</span></label><label class="sfx-switch"><input type="checkbox" id="setBuzz" ${st.buzz !== false ? 'checked' : ''} /> <span>Vibrate on goals</span></label></div>
        <div class="field"><label for="setConfirm">Live matches</label><label class="sfx-switch"><input type="checkbox" id="setConfirm" ${st.confirmLeave !== false ? 'checked' : ''} /> <span>Ask before leaving a series mid-game</span></label></div>
        <hr class="divider" />
        <p class="help">Data: ${esc(DATA.source)} · updated ${esc(DATA.updated)}.</p>
        <div class="field"><label>Storage on this device</label>${storageMeter()}</div>
        <div class="field"><label>Backup</label><p class="help" style="margin:0 0 8px">Everything in one file: tournaments, career, custom teams, roster edits and settings. Use it to move to another browser or keep a safe copy.</p><div class="toolbar"><button class="btn" data-action="backup-all">Back up all data</button><button class="btn" data-action="restore-all">Restore from backup</button></div></div>
        <button class="btn danger" data-action="reset-all">Reset all saved data</button>
      </div>
      <div class="modal-foot"><button class="btn primary" data-action="save-settings">Save</button></div>`, { size: 'sm' });
    bindColourPickers();
  }
  /* ---------------- Car decals: automatic (everybody has their own), or picked by hand ----------------
     state.settings.decals = { on, p: { "<player name, lower case>": "<decal name>" } }. Off by default; whoever has no pick
     keeps the automatic one. */
  const dcSet = () => state.settings.decals || (state.settings.decals = { on: false, p: {} });
  if (window.RLDecals) window.RLDecals.choice = (n) => { const d = state.settings.decals; if (!d || !d.on || !d.p) return null; const k = d.p[String(n || '').toLowerCase()]; if (k === '@team') return 'team'; const i = k ? window.RLDecals.index(k) : -1; return i < 0 ? null : i; };
  /* Everybody changes decals with every event. An era: in a career it begins with each step that is played (js/career.js counts them), outside of one every event
     is one of its own. It is kept with the event, so a match looks the same when it is watched again. */
  function decEra(T) {
    if (T && T.dec != null) return T.dec; const R = window.RLCareer; if (T && T.career && R && R.decalEra) { const e = R.decalEra(T.career); if (e != null) return e; }
    if (T) { let h = 7; for (const c of (T.title || '') + ((T.archived || {}).season || '')) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; } /* (an event from before there were eras) */
    const e = R && R.has && R.has() && R.decalEra ? R.decalEra() : null; return e != null ? e : state.settings.decEra || 0;
  }
  const decWhen = (T) => ({ era: decEra(T), host: themeOf(T.theme) }), decNow = () => decEra(live || state.view === 'tournament' ? state.T : null);
  let DC = null; const hostK = (t) => (t && t.city && Object.keys(THEMES).find((k) => THEMES[k].kind === 'host' && THEMES[k].city === t.city)) || '';
  /** Whose cars to offer first: the match that is on, the career squad, the team asked for, the starred teams. */
  function dcGroups(teamId) {
    const out = [], seen = new Set(), add = (label, t) => { if (!t || !t.players || !t.players.length || seen.has(t.name)) return; seen.add(t.name); out.push({ label, t, name: t.name, color: t.color, players: t.players.map((p) => p.name) }); };
    if (teamId) add('Team', allTeams().find((x) => x.id === teamId));
    if (live && live.pitch && live.pitch.teams) live.pitch.teams.forEach((t) => add('In this match', t));
    try { const c = window.RLCareer && window.RLCareer.has() && window.RLCareer.summary(); if (c && c.team && c.team.players) add('Your career team', c.team); } catch (e) { /* no career */ }
    favs().slice(0, 4).forEach((n) => add('Starred', teamByName(n))); if (out.length < 2) rankedTeams().slice(0, 3).forEach((t) => add('Top team', t)); return out;
  }
  function dcFind(q) {
    q = q.trim().toLowerCase(); if (q.length < 2) return null; const out = []; let n = 0; const seen = new Set();
    for (const t of rankedTeams().concat(allTeams())) { if (n > 30) break; const club = t.name.toLowerCase().includes(q), ps = t.players.filter((p) => (club || p.name.toLowerCase().includes(q)) && !seen.has(p.name.toLowerCase())); if (!ps.length) continue; ps.forEach((p) => seen.add(p.name.toLowerCase())); n += ps.length; out.push({ label: '', t, name: t.name, color: t.color, players: ps.map((p) => p.name) }); }
    return out;
  }
  function openDecals(teamId, name) {
    const D = window.RLDecals, V3 = window.RLPitch3D; if (!D) return; if (DC) dcClose(); const groups = dcGroups(teamId), first = groups[0];
    const th = live && live.pitch && live.pitch.theme || (state.view === 'career' && window.RLCareer && window.RLCareer.theme()) || (state.T && themeOf(state.T.theme)) || null, host = th && th.a ? th : null;
    DC = { groups, name: name || (first ? first.players[0] : 'Player'), color: first ? first.color : '#ffffff', side: 'A', host: !!host, theme: host, q: '', dq: '', big: null, io: null };
    { const g = groups.find((x) => x.players.includes(DC.name)); if (g) { DC.color = g.color; DC.t = g.t; } else if (first) DC.t = first.t; }
    openModal(`${modalHead('Car decals', 'About 60% of players drive a colour-changing decal, 20% one with fixed colours and 20% their team’s. Everybody changes with every event. Pick one yourself wherever you like, and it stays.')}
      <div class="modal-body dc"><div class="dc-l"><div class="seg dc-mode" role="group" aria-label="Decals"><button data-action="dc-mode" data-v="auto">Automatic</button><button data-action="dc-mode" data-v="mine">My picks</button></div>
          <p class="help dc-note" id="dcNote"></p>
          <div class="dc-stage"><canvas id="dcCar" aria-label="The car, drag to turn it"></canvas><div class="dc-cap"><b id="dcName"></b><span id="dcWhat"></span></div></div>
          <div class="dc-tools"><div class="seg" role="group" aria-label="Colours"><button data-action="dc-side" data-v="A">Side 1</button><button data-action="dc-side" data-v="B">Side 2</button></div>${host && !host.city ? `<button class="btn sm" data-action="dc-host" id="dcHost">${esc(host.name)} colours</button>` : ''}${cityPickHTML('dcC', host && host.city ? hostK(host) : '')}<button class="btn sm" data-action="dc-random">Surprise me</button><button class="btn sm" data-action="dc-reset" id="dcReset">Back to automatic</button></div>
          <label class="sr-only" for="dcQ">Find a player or club</label><input class="input" id="dcQ" placeholder="Find a player or club" autocomplete="off" /><div class="dc-people" id="dcPeople"></div></div>
        <div class="dc-r"><div class="dc-rh"><label class="sr-only" for="dcD">Find a decal</label><input class="input" id="dcD" placeholder="Find a decal" autocomplete="off" /><span id="dcN"></span></div><div class="seg dc-kinds" role="group" aria-label="Kind of decal">${[['all', 'All'], ['own', 'Colour-changing'], ['fixed', 'Fixed colours'], ['era', 'Time Travel']].map(([k, n]) => `<button type="button" class="${k === 'all' ? 'active' : ''}" aria-pressed="${k === 'all'}" data-dckind="${k}">${n}</button>`).join('')}</div><div class="dc-grid" id="dcGrid" role="listbox" aria-label="Decals"><button class="dc-card" role="option" data-action="dc-pick" data-v="team" data-n="team decal" id="dcTeam"><canvas width="8" height="5"></canvas><span>Team decal</span></button>${[...new Set([host ? D.cityDecal(host) : -1, D.choice(DC.name)].filter((i) => typeof i === 'number' && i >= D.CITY))].concat(D.LIST.slice(0, D.CITY).map((x, i) => i)).map((i) => [D.LIST[i], i]).map(([x, i]) => `<button class="dc-card" role="option" data-action="dc-pick" data-v="${i}" data-k="${D.isFixed(i) ? 'fixed' : 'own'}" data-n="${esc(x[0].toLowerCase())}"><canvas width="8" height="5"></canvas><span>${esc(x[0])}</span></button>`).join('')}</div></div></div>
      <div class="modal-foot"><button class="btn" data-action="dc-clear" id="dcClear" style="margin-right:auto">Remove all my picks</button><button class="btn primary" data-action="close-modal">Done</button></div>`, { cls: 'dc-modal', focus: false, onClose: dcClose });
    { const ev0 = host; cityPick('dcC', () => (DC && DC.host && DC.theme && DC.theme.city ? hostK(DC.theme) : ''), (k) => { if (!DC) return; DC.look = true; DC.theme = k ? THEMES[k] : ev0 && !ev0.city ? ev0 : null; DC.host = !!k; dcPaint(); dcThumbs(); }); DC.event = ev0; }
    $('#dcQ').addEventListener('input', (e) => { DC.q = e.target.value; dcPeople(); });
let dk = 'all'; const sift = () => { const q = $('#dcD').value.trim().toLowerCase(); let n = 0; document.querySelectorAll('.dc-card').forEach((c) => { const on = (!q || c.dataset.n.includes(q)) && (dk === 'all' || (dk === 'era' ? !!D.eraOf(+c.dataset.v) : c.dataset.k === dk)); c.hidden = !on; if (on && c.id !== 'dcTeam') n++; }); $('#dcN').textContent = q || dk !== 'all' ? n + ' found' : D.CITY + ' decals'; };
    $('#dcD').addEventListener('input', sift); document.querySelectorAll('[data-dckind]').forEach((b) => b.addEventListener('click', () => { dk = b.dataset.dckind; document.querySelectorAll('[data-dckind]').forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b); }); sift(); $('#dcGrid').scrollTop = 0; }));
    $('#dcN').textContent = D.CITY + ' decals'; const me = DC, cv = $('#dcCar');
    if (V3 && V3.supported()) {
      try {
        me.big = new V3.Garage(cv, { w: 420, h: 250 });
        const fit = () => { if (DC === me && me.big) { const w = cv.parentNode.clientWidth; if (w > 40) me.big.size(w, Math.round(w * (window.innerWidth <= 760 ? 0.46 : 0.58))); } }; me.fit = fit; window.addEventListener('resize', fit); fit();
        me.big.ready.then(() => { setTimeout(() => { if (DC === me) dcPaint(); }, 60); setTimeout(() => { if (DC === me) dcPaint(); }, 900); });
        let drag = null; cv.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } }); cv.addEventListener('pointermove', (e) => { if (!drag || !me.big) return; me.big.angle += (e.clientX - drag[0]) * 0.011; me.big.tilt = Math.max(0.08, Math.min(1.35, me.big.tilt + (e.clientY - drag[1]) * 0.007)); drag = [e.clientX, e.clientY]; me.big.draw(); }); ['pointerup', 'pointercancel'].forEach((k) => cv.addEventListener(k, () => { drag = null; }));
      } catch (e) { me.big = null; }
    }
    me.io = new IntersectionObserver((es) => { es.forEach((e) => { const c = e.target; c._seen = e.isIntersecting; if (c._seen) dcQueue(c); else { c._k = null; window.RLDecalPics.drop(c.firstElementChild); } }); }, { root: null, rootMargin: '160px' });
    document.querySelectorAll('.dc-card').forEach((c) => me.io.observe(c)); dcPeople(); dcPaint(); dcThumbs();
  }
  function dcClose() { const me = DC; DC = null; if (!me) return; if (me.io) me.io.disconnect(); if (me.fit) window.removeEventListener('resize', me.fit); if (me.big) me.big.dispose(); }
  /** the colours to show the car in: the match or host city's, else blue and orange */
  const dcCols = () => (DC.host && DC.theme && window.RLPitch.teamColors ? window.RLPitch.teamColors(DC.theme) : window.RLPitch.teamColors(null));
  const dcLook = (i) => ({ decal: i, side: DC.side, name: DC.name, team: DC.color, host: DC.host ? DC.theme : null, cols: dcCols() });
  const dcMine = (n) => window.RLDecals.choice(n);
  const dcTeamId = () => (DC.t ? window.RLDecals.team(DC.t, DC.side === 'B' ? 2 : 1) : null); // (side 1 shows home, side 2 away)
  const dcNow = () => { const D = window.RLDecals, i = dcMine(DC.name), t = dcTeamId(), e = decNow(), c = DC.event ? D.cityDecal(DC.event) : -1; return i === 'team' ? (t || D.auto(DC.name, e, c)) : i == null ? (t && D.uses(DC.name, e) ? t : D.auto(DC.name, e, c)) : i; };
  function dcPeople() {
    const found = dcFind(DC.q), g = found || DC.groups, box = $('#dcPeople'); if (!box) return;
    DC.shown = g; box.innerHTML = g.length ? g.map((t) => `<div class="dc-team" style="--tc:${esc(t.color || '#888')}"><small>${t.label ? `<i>${esc(t.label)}</i> ` : ''}${esc(t.name)}</small><div>${t.players.map((n) => `<button class="dc-pl${n === DC.name ? ' on' : ''}${dcMine(n) != null ? ' has' : ''}" data-action="dc-who" data-v="${esc(n)}" data-c="${esc(t.color || '')}" data-g="${g.indexOf(t)}">${esc(n)}</button>`).join('')}</div></div>`).join('') : '<p class="help">Nobody found.</p>';
  }
  function dcPaint() {
    if (!DC) return; const D = window.RLDecals, d = dcSet(), i = dcNow(), own = dcMine(DC.name) != null, cols = dcCols(), n = Object.keys(d.p).length;
    document.querySelectorAll('.dc-mode button').forEach((b) => { const on = (b.dataset.v === 'mine') === !!d.on; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    $('#dcNote').classList.toggle('give', DC.give != null); $('#dcNote').textContent = DC.give != null ? 'Tap the players who should drive ' + D.LIST[DC.give][0] + '.' : d.on ? 'Your picks are used. Everyone without one stays automatic.' : n ? 'All cars are automatic. Your ' + n + (n === 1 ? ' pick is' : ' picks are') + ' kept for later.' : 'All cars are automatic. Tap a decal to pick one yourself.';
    const isT = D.isTeam(i); $('#dcName').textContent = isT ? (DC.side === 'B' ? 'Team decal, away' : 'Team decal, home') : D.LIST[i][0]; if ($('#dcTeam')) $('#dcTeam').lastElementChild.textContent = DC.t ? 'Team decal: ' + (DC.t.club && DC.t.side ? DC.t.club : DC.t.name) : 'Team decal'; $('#dcWhat').textContent = DC.name + (own ? ' · your pick' : ' · automatic');
    document.querySelectorAll('.dc-card').forEach((c) => { const on = c.dataset.v === 'team' ? isT : +c.dataset.v === i; c.classList.toggle('on', on); c.setAttribute('aria-selected', on); });
    document.querySelectorAll('.dc-tools [data-action="dc-side"]').forEach((b) => { const on = b.dataset.v === DC.side; b.classList.toggle('active', on); b.style.setProperty('--sc', cols[b.dataset.v === 'A' ? 0 : 1]); });
    if ($('#dcHost')) { $('#dcHost').classList.toggle('on', DC.host); $('#dcHost').setAttribute('aria-pressed', DC.host); } $('#dcReset').disabled = !own; $('#dcClear').disabled = !n;
    const me = DC, show = () => { if (DC.big && DC.big.body) DC.big.show(dcLook(i)); else if (!DC.big) dcFlat($('#dcCar'), i, 640, 260); }; show(); D.wait([i]).then((late) => { if (late && DC === me && dcNow() === i) show(); });
  }
  /** without 3D: the side of the car as it is painted */
  function dcFlat(cv, i, w, h) { const c = dcCols(), L = dcLook(i), a = L.side === 'A' ? 0 : 1, pic = window.RLDecals.draw(i, c[a], L.team, window.RLDecals.number(L.name), c[1 - a], L.host, 512), k = 512 / 260; cv.width = w; cv.height = h; cv.getContext('2d').drawImage(pic, 30 * k, 3 * k, 200 * k, 104 * k, 0, 0, w, h); }
  /** the small pictures: only those in sight, a few at a time */
  function dcThumbs() { if (!DC) return; DC.key = [DC.name, DC.color, DC.side, DC.host && DC.theme ? DC.theme.name : '', DC.t ? DC.t.name : ''].join('|'); document.querySelectorAll('.dc-card').forEach((c) => { if (c._seen && c._k !== DC.key) dcQueue(c); }); }
  function dcQueue(c) { if (!DC || !c._seen || c.hidden || c._k === DC.key) return; c._k = DC.key; const i = c.dataset.v === 'team' ? dcTeamId() : +c.dataset.v; if (i != null) window.RLDecalPics.want(c.firstElementChild, Object.assign(dcLook(i), { w: 168, h: 104 })); }
  /** a change: saved, shown here, and on the cars of a match that is on */
  function dcChanged() { save(); dcPeople(); dcPaint(); if (live && live.view && live.view.relook) live.view.relook(); const l = document.getElementById('setDecalsNow'); if (l) l.textContent = dcLine(); }
  const dcLine = () => { const d = state.settings.decals; return d && d.on ? Object.keys(d.p).length + (Object.keys(d.p).length === 1 ? ' pick of your own' : ' picks of your own') + ', the rest automatic' : 'Automatic'; };
  function dcAction(a, v, el) {
    if (!DC) return; const d = dcSet(), D = window.RLDecals, key = DC.name.toLowerCase();
    if (a === 'dc-who' && DC.give != null) { d.on = true; d.p[v.toLowerCase()] = D.LIST[DC.give][0]; toast(`${v} now drives ${D.LIST[DC.give][0]}.`); }
    if (a !== 'dc-who' && a !== 'dc-side' && a !== 'dc-host') DC.give = null;
    if (a === 'dc-mode') { d.on = v === 'mine'; dcChanged(); }
    else if (a === 'dc-pick') { d.on = true; d.p[key] = v === 'team' ? '@team' : D.LIST[+v][0]; dcChanged(); }
    else if (a === 'dc-random') { d.on = true; d.p[key] = D.LIST[Math.floor(Math.random() * D.CITY)][0]; dcChanged(); const c = document.querySelector('.dc-card.on'); if (c) c.scrollIntoView({ block: 'nearest' }); }
    else if (a === 'dc-reset') { delete d.p[key]; if (!Object.keys(d.p).length) d.on = false; dcChanged(); }
    else if (a === 'dc-clear') { d.p = {}; d.on = false; dcChanged(); toast('All cars are automatic again.'); }
    else if (a === 'dc-who') { DC.name = v; DC.color = el.dataset.c || '#ffffff'; DC.t = ((DC.shown || DC.groups)[+el.dataset.g] || {}).t || DC.t; if (DC.give != null) dcChanged(); dcPeople(); dcPaint(); dcThumbs(); }
    else if (a === 'dc-side') { DC.side = v; dcPeople(); dcPaint(); dcThumbs(); }
    else if (a === 'dc-host') { DC.host = !DC.host; dcPaint(); dcThumbs(); }
  }
  /* ---------------- The cars at a tournament ----------------
     Who drives what at this event, to look at without watching a series: the six cars of the selected one, and every team's. */
  let EVC = [], evStrip = null;
  const evLook = (T, x) => { const th = themeOf(T.theme), host = th && th.a ? th : null; return { decal: x.i, side: x.side, name: x.name, team: x.t.color || '#ffffff', host, cols: window.RLPitch.teamColors(host) }; };
  const evPlayers = (t) => (t.players || []).slice(0, 3).map((p) => (typeof p === 'string' ? p : p.name)).filter(Boolean);
  function evDecal(x) { const D = window.RLDecals, i = x.i; if (D.isTeam(i)) return { n: ({ 1: 'Home', 2: 'Away', 3: 'Third' })[+(i.split('@')[1] || 1)] + ' decal', k: 'Team decal' }; return { n: D.LIST[i][0], k: i >= D.CITY ? 'Host city decal' : D.eraOf(i) ? 'Time Travel, ' + D.eraOf(i) : D.isFixed(i) ? 'Fixed colours' : 'Colour-changing' }; }
  const evCard = (x, n) => { const d = evDecal(x); return `<button class="evc-c" data-action="ev-car" data-v="${n}" aria-label="${esc(x.name + ', ' + d.n)}"><canvas width="8" height="5" aria-hidden="true"></canvas><b>${esc(x.name)}</b><small>${esc(d.n)}</small></button>`; };
  const evPic = (T, el, x) => window.RLDecalPics.want(el.querySelector('canvas'), Object.assign(evLook(T, x), { w: 196, h: 122, tilt: 0.5 }));
  /** the six cars of a series, as they will be on the pitch */
  function evMatch(T, m) { const l = [], ts = [getTeam(m.a), getTeam(m.b)]; ts.forEach((t, k) => evPlayers(t).forEach((name) => l.push({ name, t, side: k ? 'B' : 'A' }))); const ids = window.RLDecals.pick(l.map((x) => x.name), l.map((x) => ts[x.side === 'B' ? 1 : 0]), l.map((x) => x.side), decWhen(T)); l.forEach((x, k) => { x.i = ids[k]; }); return l; }
  function mountStrip(T, m) {
    const box = document.getElementById('mcCars'); if (!box || !m || !window.RLDecals || !window.RLDecalPics) return; const A = getTeam(m.a), B = getTeam(m.b), d = state.settings.decals, key = [T.uid, m.id, T.theme, decEra(T), evPlayers(A).join(), evPlayers(B).join(), d && d.on ? JSON.stringify(d.p) : ''].join('|');
    if (evStrip && evStrip.key === key) { EVC = evStrip.list; box.replaceWith(evStrip.el); return; }
    window.RLDecals.ready([A, B]).then(() => { if (!box.isConnected) return; const l = EVC = evMatch(T, m), side = (s, t) => `<div class="evc-side"><p>${badge(t, 'sm')}<span>${esc(t.name)}</span></p><div>${l.map((x, n) => (x.side === s ? evCard(x, n) : '')).join('')}</div></div>`;
      box.innerHTML = `<div class="evc-h"><h3>Cars in this series</h3><button class="btn sm" data-action="ev-cars">All teams’ cars</button></div><div class="evc-two">${side('A', A)}${side('B', B)}</div>`; evStrip = { key, el: box, list: l }; box.querySelectorAll('.evc-c').forEach((c) => evPic(T, c, l[+c.dataset.v])); });
  }
  /** every team's cars at this event */
  function openEventCars(T, side) {
    const D = window.RLDecals; if (!T || !D) return; let sd = side || 'A', io = null; const now = featuredMatch(T), first = [T.managed].concat(now ? [now.a, now.b] : []).filter(Boolean), ids = [...new Set(first.concat(Object.values(T.teams || {}).map((x) => (x && x.id != null ? x.id : x))))], teams = ids.map((id) => getTeam(id)).filter((t) => t && evPlayers(t).length), th = themeOf(T.theme);
    openModal(`${modalHead('Car decals', (T.title || E.FORMATS[T.format].name) + ' · ' + teams.length + ' teams')}<div class="modal-body evc-all"><div class="gal-tools"><input class="input" id="evQ" placeholder="Search a team or player" aria-label="Search a team or player" autocomplete="off" /><div class="seg" role="group" aria-label="Show them on"><button data-evs="A">Blue side</button><button data-evs="B">Orange side</button></div></div>${th && th.city ? `<p class="help" style="margin:0">Colour-changing decals are shown in ${esc(th.city)}’s colours, as in the matches here.</p>` : ''}<div class="evc-list" id="evL"></div></div>
      <div class="modal-foot"><button class="btn" data-action="decals" style="margin-right:auto">Choose decals per player</button><button class="btn primary" data-action="close-modal">Done</button></div>`, { cls: 'evc-modal', focus: false, onClose: () => { if (io) io.disconnect(); } });
    const paint = () => {
      if (io) io.disconnect(); const box = $('#evL'), q = $('#evQ').value.trim().toLowerCase(), l = teams.filter((t) => !q || (t.name + ' ' + (t.tag || '') + ' ' + evPlayers(t).join(' ')).toLowerCase().includes(q)); EVC = [];
      box.innerHTML = l.map((t, k) => `<section class="evc-t" data-k="${k}" style="--tc:${esc(t.color || '#888')}"><p>${badge(t, 'sm')}<span>${esc(t.name)}</span>${t.id === T.managed ? '<i>Your team</i>' : ''}</p><div></div></section>`).join('') || '<p class="muted">Nobody found.</p>';
      document.querySelectorAll('[data-evs]').forEach((b) => { const on = b.dataset.evs === sd; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
      io = new IntersectionObserver((es) => es.forEach((e) => { const c = e.target, t = l[+c.dataset.k]; if (!e.isIntersecting) { c.querySelectorAll('canvas').forEach((x) => window.RLDecalPics.drop(x)); return; }
        if (!c._l) { const ps = evPlayers(t), pick = D.pick(ps, ps.map(() => t), ps.map(() => sd), decWhen(T)); c._l = ps.map((name, k) => ({ name, t, side: sd, i: pick[k] })); const n = EVC.length; EVC = EVC.concat(c._l); c.lastElementChild.innerHTML = c._l.map((x, k) => evCard(x, n + k)).join(''); }
        c.querySelectorAll('.evc-c').forEach((b, k) => evPic(T, b, c._l[k])); }), { root: null, rootMargin: '250px' }); box.querySelectorAll('.evc-t').forEach((c) => io.observe(c));
    };
    let tm = 0; $('#evQ').addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { if ($('#evQ')) paint(); }, 160); }); document.querySelectorAll('[data-evs]').forEach((b) => b.addEventListener('click', () => { sd = b.dataset.evs; paint(); })); paint();
  }
  /** one of them, large, to turn around */
  function openEventCar(T, list, at) {
    const l = list.slice(), all = !!$('#evL'); let g = null, fit = null, gone = false, n = at;
    openModal(`<div id="evHd">${modalHead(l[at].name, l[at].t.name)}</div><div class="modal-body tdc-one"><div class="dc-stage"><canvas id="tdcCar" aria-label="The car, drag to turn it"></canvas></div><div class="tdc-facts"><div><small>Decal</small><b id="evN"></b></div><div><small>Kind</small><b id="evK"></b></div><div><small>Side</small><b id="evS"></b></div></div></div>
      <div class="modal-foot">${l.length > 1 ? '<button class="btn" data-evgo="-1">Previous</button><button class="btn" data-evgo="1" style="margin-right:auto">Next</button>' : ''}<button class="btn" data-action="ev-cars">All teams’ cars</button><button class="btn primary" data-action="close-modal">Done</button></div>`, { cls: 'tdc-modal', focus: false, onClose: () => { gone = true; if (fit) window.removeEventListener('resize', fit); if (g) bigDone(); } });
    const cv = $('#tdcCar'), show = () => { if (gone) return; const x = l[n], d = evDecal(x), L = evLook(T, x); if (g && g.body) g.show(L); else if (!g) tdcFlat(cv, x.i, L); const h = document.querySelector('#evHd h2, #evHd h3'); if (h) { h.textContent = x.name; if (h.nextElementSibling) h.nextElementSibling.textContent = x.t.name; } $('#evN').textContent = d.n; $('#evK').textContent = d.k; $('#evS').textContent = x.side === 'A' ? 'Blue side' : 'Orange side'; window.RLDecals.wait([x.i]).then((late) => { if (late && l[n] === x) show(); }); };
    try { g = bigCar(cv); if (g) { const st = $('.dc-stage'); fit = () => { const w = st.clientWidth; if (w > 40) g.size(w, Math.round(w * 0.56)); }; window.addEventListener('resize', fit); fit(); g.ready.then(() => { show(); setTimeout(() => { if (!gone) show(); }, 700); }); } } catch (e) { g = null; }
    show(); document.querySelectorAll('[data-evgo]').forEach((b) => b.addEventListener('click', () => { n = (n + +b.dataset.evgo + l.length) % l.length; show(); })); void all;
  }
  /* ---------------- Team decals: the gallery ----------------
     Every club the game knows, each with its own decal (js/pitch3d.js, RLDecals.team). */
  const TDC_KINDS = [['all', 'All'], ['now', 'RLCS 2027'], ['past', 'Former clubs'], ['fresh', 'New to Rocket League'], ['sport', 'Sports clubs'], ['nat', 'Nations'], ['new', 'Your and new clubs']];
  let TDC = null, tdcGen = [];
  const TDC_KITS = [[1, 'Home'], [2, 'Away'], [3, 'Third']];
  const TDC_TABS = [['team', 'Team decals', 'Home, away and third for every club'], ['own', 'All decals', 'Every design that is not a team’s'], ['fixed', 'Fixed-colour decals', 'Always look the same, no club needed'], ['era', 'Time Travel', 'A look for every era'], ['city', 'Host city decals', 'One for every city, with its own feel']];
  const TDC_REGS = [['all', 'All'], ['EU', 'Europe'], ['NA', 'North America'], ['SAM', 'South America'], ['MENA', 'Middle East & North Africa'], ['APAC', 'Asia-Pacific'], ['OCE', 'Oceania'], ['SSA', 'Sub-Saharan Africa']];
  const TDC_LEAD = { era: 'A theme that runs through the years: art deco from the 1920s, diners and atomic stars from the 1950s, big flowers from the 1960s, all the way to flying cars. In every era some take the colours of the match and some keep their own.', team: 'Every club has three decals of its own, like kits: home, away and third. Each has the club’s logo once, on the bonnet, over a calm pattern of its own, in the club’s colours at every event. The blue side drives home, the orange side away, and the third comes out when away looks too much like the opponent. About one player in five drives them.', own: 'Every design a player can have. Most take on the colours of the match: blue or orange, and the host city’s colours at its events. The others keep colours of their own.', fixed: 'Designs with colours of their own. They look the same on both sides and at every event, but belong to no club. Only the bumpers and sills show the side.', city: 'Every host city has a decal with colours of its own: one pattern with the feel of the place, like tracery for a cathedral city or tiles for a desert town, in the city’s colours. When an event is held there, some of the players drive it, and only then.' };
  /** the colours the presets are shown in: blue, orange, or a host city's */
  function tdcCols() { const m = state.ui.tdcLook === 'B' ? 'B' : 'A', th = state.ui.tdcCity && state.ui.tdcTab !== 'city' ? THEMES[state.ui.tdcCity] : null; return { side: m, host: th && th.a ? th : null, cols: window.RLPitch.teamColors(th && th.a ? th : null), m, city: th ? th.city || th.name : '' }; }
  /* The colours to preview in: the default ones, or those of a host city of your choice. A button that opens a list to search.
     wrap: the element with data-citypick; get(): the theme key now ('' = default); set(key). */
  let cityOnes = null; const cityAll = () => { const n = Object.keys(THEMES).length; if (!cityOnes || cityOnes.n !== n) { const plain = (x) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); cityOnes = Object.keys(THEMES).filter((k) => THEMES[k].kind === 'host' && THEMES[k].city).map((k) => ({ k, t: THEMES[k], q: plain(THEMES[k].city + ' ' + THEMES[k].country) })).sort((a, b) => a.t.city.localeCompare(b.t.city)); cityOnes.n = n; cityOnes.plain = plain; } return cityOnes; };
  const citySw = (t) => { const c = t ? [t.a, t.b, t.c] : ['#1f8bff', '#ff7a1a', '#1f8bff']; return `<i class="cpk-sw" style="background:linear-gradient(90deg,${c[0]} 0 ${t ? '34%' : '50%'},${c[1]} ${t ? '34% 67%' : '50%'}${t ? `,${c[2]} 67%` : ''})"></i>`; };
  const cityPickHTML = (id, key) => { const t = key && THEMES[key]; return `<div class="cpk" data-citypick="${id}"><button type="button" class="btn sm cpk-b" aria-haspopup="listbox" aria-expanded="false"><small>Colours</small>${citySw(t)}<b>${t ? esc(t.city) : 'Default'}</b></button></div>`; };
  function cityPick(id, get, set) {
    const w = document.querySelector(`[data-citypick="${id}"]`); if (!w) return; const b = w.querySelector('.cpk-b'); let box = null, list = [], at = 0;
    const shut = (back) => { if (!box) return; box.remove(); box = null; b.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', away, true); if (back) b.focus(); }, away = (e) => { if (!w.isConnected || !w.contains(e.target)) shut(); };
    const choose = (k) => { shut(true); const t = k && THEMES[k]; b.innerHTML = `<small>Colours</small>${citySw(t)}<b>${t ? esc(t.city) : 'Default'}</b>`; set(k); };
    const mark = () => { box.querySelectorAll('.cpk-o').forEach((o, i) => { o.classList.toggle('at', i === at); if (i === at) { o.scrollIntoView({ block: 'nearest' }); box.querySelector('input').setAttribute('aria-activedescendant', o.id); } }); };
    const fill = () => { const all = cityAll(), q = all.plain(box.querySelector('input').value.trim()), now = get() || '', hit = q ? all.filter((x) => x.q.includes(q)).sort((x, y) => y.q.startsWith(q) - x.q.startsWith(q)) : all; list = (q ? [] : [{ k: '', t: null }]).concat(hit.slice(0, 120)); at = q ? 0 : Math.max(0, list.findIndex((x) => x.k === now)); if (!q && now && !list.some((x) => x.k === now)) { const x = all.find((z) => z.k === now); if (x) { list.splice(1, 0, x); at = 1; } }
      box.querySelector('.cpk-l').innerHTML = list.map((x, i) => `<button type="button" tabindex="-1" role="option" id="${id}-o${i}" class="cpk-o" aria-selected="${x.k === now}" data-i="${i}">${citySw(x.t)}<span><b>${x.t ? esc(x.t.city) : 'Default'}</b><small>${x.t ? esc(x.t.country || '') : 'Blue and orange'}</small></span></button>`).join('') + (hit.length > 120 ? `<p class="cpk-m">${hit.length - 120} more. Type to find a city.</p>` : '') || '<p class="cpk-m">No city found.</p>'; mark(); };
    b.addEventListener('click', () => { if (box) { shut(true); return; } box = document.createElement('div'); box.className = 'cpk-p'; box.innerHTML = `<div class="cpk-h"><input class="input" type="text" role="combobox" aria-expanded="true" aria-controls="${id}-l" aria-label="Find a city or country" placeholder="Find a city or country" autocomplete="off" /><button type="button" class="btn sm cpk-r">Random</button></div><div class="cpk-l" role="listbox" id="${id}-l" aria-label="Host cities"></div>`; w.appendChild(box); b.setAttribute('aria-expanded', 'true');
      let lo = 10, hi = document.documentElement.clientWidth - 10; for (let n = w.parentElement; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).overflowX !== 'visible') { const q = n.getBoundingClientRect(); lo = Math.max(lo, q.left + 2); hi = Math.min(hi, q.left + n.clientWidth - 2); } /* (it stays inside the column it is in) */ const x0 = w.getBoundingClientRect().left, wd = Math.min(340, hi - lo); box.style.width = wd + 'px'; box.style.left = Math.max(lo, Math.min(x0, hi - wd)) - x0 + 'px'; const inp = box.querySelector('input'); fill(); if (box.getBoundingClientRect().bottom > window.innerHeight - 6) { box.classList.add('up'); if (box.getBoundingClientRect().top < 70) { box.classList.remove('up'); box.scrollIntoView({ block: 'nearest' }); } } if (!window.matchMedia('(pointer: coarse)').matches) inp.focus({ preventScroll: true }); document.addEventListener('pointerdown', away, true);
      inp.addEventListener('input', fill); box.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, Math.min(list.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); mark(); } else if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); if (list[at]) choose(list[at].k); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(true); } });
      box.querySelector('.cpk-l').addEventListener('click', (e) => { const o = e.target.closest('.cpk-o'); if (o) choose(list[+o.dataset.i].k); }); box.querySelector('.cpk-r').addEventListener('click', () => { const l = cityAll().filter((x) => x.k !== get()); if (l.length) choose(l[Math.floor(Math.random() * l.length)].k); }); });
  }
  /** who drives a preset this season (hand-made picks included) */
  let tdcWho = null;
  function tdcCityDrivers(i) { const D = window.RLDecals, e = decNow(), out = [], seen = new Set(); rankedTeams(HAS27 ? '2027' : '2026').forEach((t) => t.players.slice(0, 3).forEach((p) => { if (seen.has(p.name)) return; seen.add(p.name); const c = D.choice(p.name); if (c === i || (c == null && !D.uses(p.name, e) && D.auto(p.name, e, i) === i)) out.push(p.name + ' (' + t.name + ')'); })); return out; }
  function tdcDrivers(i) { if (i >= window.RLDecals.CITY) return tdcCityDrivers(i); const E0 = decNow(); const D = window.RLDecals; if (!tdcWho) { tdcWho = new Map(); const seen = new Set(); rankedTeams(HAS27 ? '2027' : '2026').forEach((t) => t.players.slice(0, 3).forEach((p) => { if (seen.has(p.name)) return; seen.add(p.name); const c = D.choice(p.name), k = c === 'team' ? null : c != null ? c : D.uses(p.name, E0) ? null : D.auto(p.name, E0); if (k != null) (tdcWho.get(k) || tdcWho.set(k, []).get(k)).push(p.name + ' (' + t.name + ')'); })); } return tdcWho.get(i) || []; }
  function tdcList() {
    const D = window.RLDecals, out = [], seen = new Set(), add = (kind, t, sub) => { if (!t || !t.name) return; const k = (t.nation ? 'n:' : '') + D.clubKey(t.logoKey && !/:/.test(t.logoKey) ? t.logoKey : t.name); if (seen.has(k)) return; seen.add(k); out.push({ kind, t, sub: sub || '' }); };
    const main = HAS27 ? '2027' : '2026', reg = (t) => REGIONS[t.region] || t.region || ''; let c = null; try { c = window.RLCareer && window.RLCareer.decalClubs && window.RLCareer.decalClubs(); } catch (e) { /* no career code */ }
    allTeams().filter((t) => t.season === main).sort((a, b) => b.ovr - a.ovr).forEach((t) => add('now', t, reg(t)));
    if (c) { c.past.forEach((t) => add('past', t, t.lastLabel || 'Former club')); c.sport.forEach((t) => add('sport', t, reg(t))); c.fresh.forEach((t) => add('fresh', t, reg(t))); }
    allTeams().filter((t) => !t.custom).forEach((t) => add('past', t, seasonLabel(t.season)));
    allTeams().filter((t) => t.custom).forEach((t) => add('new', t, 'Your team')); if (c) c.mine.forEach((t) => add('new', t, 'Your career'));
    try { (window.RLWorld ? window.RLWorld.list : []).forEach((w) => window.RLWorld.library(w.id).forEach((t) => add('new', t, w.name))); } catch (e) { /* no worlds */ }
    tdcGen.forEach((t) => add('new', t, 'Example of a new club'));
    const np = nationPool(main); Object.keys(np).sort().forEach((n) => { if (np[n].length >= 3) add('nat', { nation: true, name: n, tag: np[n][0].flag, players: np[n].slice(0, 3) }, 'National team'); });
    return out;
  }
  function tdcMake(n) { const R = Object.keys(REGIONS), L = window.RL_LOGOS; for (let i = 0; i < n && window.RLClubName; i++) { const x = window.RLClubName(R[Math.floor(Math.random() * R.length)]), color = ['#f43f5e', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#0ea5e9', '#6366f1', '#a855f7', '#ec4899'][Math.floor(Math.random() * 9)], key = x.name + ' (new)'; if (L[x.name]) continue; const t = { name: x.name, tag: x.tag, color, logoKey: 'new:' + key }; if (window.RLGen) L[t.logoKey] = window.RLGen.logo(x.name, color, x.tag, 0); tdcGen.unshift(t); } tdcGen.splice(36).forEach((t) => delete L[t.logoKey]); }
  function tdcStop() { const me = TDC; TDC = null; if (me && me.io) me.io.disconnect(); }
  /** The big car to turn around: one for all pop-ups, so that the next decal is there at once. cv: the canvas whose place it takes. */
  let BIG = null; function bigCar(cv) {
    const V3 = window.RLPitch3D; if (!V3 || !V3.supported()) return null; try { if (BIG) clearTimeout(BIG.off); else { const el = document.createElement('canvas'); BIG = { el, g: new V3.Garage(el, { w: 420, h: 250 }), off: 0 }; dragCar(el, BIG.g); } } catch (e) { BIG = null; return null; }
    const { el, g } = BIG; g.angle = 0.75; g.tilt = 0.42; el.id = cv.id; el.setAttribute('aria-label', cv.getAttribute('aria-label') || ''); cv.replaceWith(el); return g;
  }
  function bigDone() { const b = BIG; if (b) b.off = setTimeout(() => { if (BIG === b) { BIG = null; b.g.dispose(); } }, 45000); }
  function renderTeamDecals() {
    tdcStop(); tdcWho = null; const ui = state.ui, tab = ui.tdcTab || 'team', kind = ui.tdcKind || 'all', reg = ui.tdcReg || 'all', era = ui.tdcEra || 'all', q = (ui.tdcQ || '').trim().toLowerCase(), D = window.RLDecals; let all = [], list;
    if (tab === 'team') { if (!tdcGen.length) tdcMake(12); all = tdcList(); list = all.filter((x) => (kind === 'all' || x.kind === kind) && (!q || (x.t.name + ' ' + (x.t.tag || '')).toLowerCase().includes(q))); }
    else if (tab === 'city') { const lm = window.RLCutscene ? window.RLCutscene.about : () => ({}); all = [...D.towns().values()].map((x) => ({ i: x.i, n: x.t.city, t2: x.t, sub: x.t.country })).sort((a, b) => a.n.localeCompare(b.n)); list = all.filter((x) => (reg === 'all' || x.t2.region === reg) && (!q || (x.n + ' ' + x.sub + ' ' + ((lm(x.n) || {}).lm || '')).toLowerCase().includes(q))); }
    else if (tab === 'era') { all = D.LIST.slice(0, D.CITY).map((x, i) => ({ i, n: x[0], era: D.eraOf(i) })).filter((x) => x.era).sort((a, b) => D.eras.indexOf(a.era) - D.eras.indexOf(b.era)); list = all.filter((x) => (era === 'all' || x.era === era) && (!q || (x.n + ' ' + x.era).toLowerCase().includes(q))); }
    else list = D.LIST.slice(0, D.CITY).map((x, i) => ({ i, n: x[0] })).filter((x) => (tab === 'own' || D.isFixed(x.i)) && (!q || x.n.toLowerCase().includes(q)));
    { const key = ['d', tab, kind, reg, era, q].join('|'); if (ui.galKey !== key) { ui.galKey = key; ui.galN = 60; } }
    const L = tdcCols(), nOwn = D.CITY, nFix = D.CITY - D.OWN, sub = { own: nOwn, fixed: nFix, era: D.LIST.reduce((n, x, i) => n + (D.eraOf(i) ? 1 : 0), 0), city: D.towns().size };
    app.innerHTML = `<div class="gal tdc"><div class="page-head" data-crumb="Decal gallery"><button class="btn sm" data-action="nav" data-v="home">${window.RLIcon ? window.RLIcon('left') : ''} Main menu</button><h1>Decal gallery</h1><div class="head-actions"><button class="btn sm" data-action="decals">Choose decals per player</button></div></div>
      <div class="tdc-tabs" role="tablist" aria-label="Kind of decal">${TDC_TABS.map(([k, n, d]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-action="tdc-tab" data-v="${k}"><b>${n}${sub[k] ? ` <i>${sub[k]}</i>` : ''}</b><small>${d}</small></button>`).join('')}</div>
      <p class="tdc-lead">${TDC_LEAD[tab]}</p>
      <div class="gal-tools"><input class="input" id="tdcQ" placeholder="${tab === 'team' ? 'Search a club' : tab === 'city' ? 'Search a city, country or landmark' : 'Search a decal'}" value="${esc(ui.tdcQ || '')}" aria-label="${tab === 'team' ? 'Search a club' : tab === 'city' ? 'Search a city, country or landmark' : 'Search a decal'}" />
        ${tab === 'team' ? `<div class="seg" role="group" aria-label="Kind of club">${TDC_KINDS.map(([k, n]) => `<button class="${k === kind ? 'active' : ''}" aria-pressed="${k === kind}" data-action="tdc-kind" data-v="${k}">${n} <small>${all.filter((x) => k === 'all' || x.kind === k).length}</small></button>`).join('')}</div>`
          : (tab === 'city' ? `<div class="seg" role="group" aria-label="Region">${TDC_REGS.map(([k, n]) => `<button class="${k === reg ? 'active' : ''}" aria-pressed="${k === reg}" data-action="tdc-reg" data-v="${k}">${n} <small>${all.filter((x) => k === 'all' || x.t2.region === k).length}</small></button>`).join('')}</div>` : tab === 'era' ? `<div class="seg" role="group" aria-label="Era">${['all'].concat(D.eras).map((k) => `<button class="${k === era ? 'active' : ''}" aria-pressed="${k === era}" data-action="tdc-era" data-v="${k}">${k === 'all' ? 'All' : k}</button>`).join('')}</div>` : '') + `<div class="seg" role="group" aria-label="Show them in">${[['A', 'Blue side'], ['B', 'Orange side']].map(([k, n]) => `<button class="${k === L.m ? 'active' : ''}" aria-pressed="${k === L.m}" data-action="tdc-look" data-v="${k}">${n}</button>`).join('')}</div>` + (tab === 'city' ? '' : cityPickHTML('tdcC1', ui.tdcCity))}</div>
      <div class="tdc-bar"><p class="muted gal-count">${tab === 'team' ? `${list.length} club${list.length === 1 ? '' : 's'}, ${list.length * 3} team decals` : `${list.length} ${tab === 'city' ? (list.length === 1 ? 'city' : 'cities') : list.length === 1 ? 'decal' : 'decals'}`}</p>${tab === 'team' ? `<div class="seg" role="group" aria-label="Which decal">${TDC_KITS.map(([k, n]) => `<button class="${k === (ui.tdcKit || 1) ? 'active' : ''}" aria-pressed="${k === (ui.tdcKit || 1)}" data-action="tdc-kit" data-v="${k}">${n}</button>`).join('')}</div>` : ''}${tab === 'team' && kind === 'new' ? '<button class="btn sm" data-action="tdc-more">Create 12 more clubs</button>' : ''}</div>
      <div class="tdc-grid">${list.slice(0, ui.galN || 60).map((x, i) => `<button class="tdc-card" data-action="tdc-open" data-v="${i}"><canvas width="8" height="5" aria-hidden="true"></canvas><span class="tdc-n">${x.t ? `${badge(x.t, 'sm')}<span><b>${esc(x.t.name)}</b><small>${esc(x.sub)}</small></span>` : `<span><b>${esc(x.n)}</b>${tab === 'city' ? `<small>${esc(x.sub || '')}</small>` : tab === 'own' || tab === 'era' ? `<small>${x.era ? x.era + ' · ' : ''}${D.isFixed(x.i) ? 'Fixed colours' : 'Colour-changing'}</small>` : ''}</span>`}</span></button>`).join('') || `<p class="muted">No ${tab === 'team' ? 'club' : tab === 'city' ? 'city' : 'decal'} matches.</p>`}</div>${list.length > (ui.galN || 60) ? `<button class="btn rk-more" data-action="gal-more">Show 60 more <small>(${list.length - (ui.galN || 60)} left)</small></button>` : ''}</div>`;
    const me = TDC = { list, io: null }, qi = $('#tdcQ'), cards = document.querySelectorAll('.tdc-card');
    if (tab !== 'team' && tab !== 'city') cityPick('tdcC1', () => ui.tdcCity, (k) => { ui.tdcCity = k || null; save(); if (TDC === me) cards.forEach((c) => { if (c._seen) tdcPic(c); }); }); qi.addEventListener('input', () => { ui.tdcQ = qi.value; clearTimeout(ui.tdcT); ui.tdcT = setTimeout(() => { if (state.view !== 'teamdecals') return; const pos = qi.selectionStart; renderTeamDecals(); const n = $('#tdcQ'); n.focus(); n.setSelectionRange(pos, pos); }, 180); });
    me.io = new IntersectionObserver((es) => es.forEach((e) => { const c = e.target; c._seen = e.isIntersecting; if (c._seen) tdcPic(c); else window.RLDecalPics.drop(c.firstElementChild); }), { rootMargin: '500px' }); // (pictures far out of sight are let go: there are hundreds)
    cards.forEach((c) => me.io.observe(c));
  }
  /** a card's picture, drawn in the background (js/pitch3d.js, RLDecalPics) */
  function tdcPic(c) { const D = window.RLDecals, it = TDC && TDC.list[+c.dataset.v]; if (!it) return; const kn = state.ui.tdcKit || 1; window.RLDecalPics.want(c.firstElementChild, Object.assign({ decal: it.t ? D.team(it.t, kn) : it.i, name: 'x', team: '#ffffff', w: 236, h: 150, tilt: 0.6 }, it.t ? { side: kn === 1 ? 'A' : 'B', cols: ['#1f8bff', '#ff7a1a'], host: null } : (({ side, cols, host }) => ({ side, cols, host }))(tdcCols()))); }
  function tdcFlat(cv, id, l) { const c = (l && l.cols) || ['#1f8bff', '#ff7a1a'], a = l && l.side === 'B' ? 1 : 0, pic = window.RLDecals.draw(id, c[a], '#ffffff', 45, c[1 - a], l && l.host, 512), k = 512 / 260; cv.width = 400; cv.height = 208; cv.getContext('2d').drawImage(pic, 30 * k, 3 * k, 200 * k, 104 * k, 0, 0, 400, 208); }
  /** One club's decal, large, to turn around. */
  function openTeamDecal(t, list, at) {
    const D = window.RLDecals; let kn = state.ui.tdcKit || 1, id = D.team(t, kn); if (!id) return; let side = kn === 1 ? 'A' : 'B', g = null, fit = null, gone = false; const cols = ['#1f8bff', '#ff7a1a'], ps = (t.players || []).map((p) => (typeof p === 'string' ? p : p && p.name)).filter(Boolean).slice(0, 4), use = ps.filter((n) => { const c = D.choice && D.choice(n); return c === 'team' || (c == null && D.uses(n, decNow())); });
    openModal(`${modalHead(t.name, 'Team decals')}<div class="modal-body tdc-one"><div class="seg tdc-kits" role="group" aria-label="Which decal">${TDC_KITS.map(([k, n]) => `<button data-tdkit="${k}">${n}</button>`).join('')}</div><div class="dc-stage"><canvas id="tdcCar" aria-label="The car, drag to turn it"></canvas></div>
      <div class="tdc-facts"><div><small>Pattern</small><b id="tdcP"></b></div><div><small>Club colours</small><span class="tdc-sw" id="tdcC"></span></div><div><small>Who drives it</small><b>${use.length ? esc(use.join(', ')) : ps.length ? 'Nobody in this squad right now' : 'No squad yet'}</b></div></div>
      <p class="help" id="tdcWhen" style="margin:0"></p></div>
      <div class="modal-foot">${list && list.length > 1 ? `<button class="btn" data-action="tdc-open" data-v="${(at + list.length - 1) % list.length}">Previous</button><button class="btn" data-action="tdc-open" data-v="${(at + 1) % list.length}" style="margin-right:auto">Next</button>` : '<button class="btn" data-action="tdc-tab" data-v="team" data-go="1" style="margin-right:auto">All team decals</button>'}<button class="btn primary" data-action="close-modal">Done</button></div>`, { cls: 'tdc-modal', focus: false, onClose: () => { gone = true; if (fit) window.removeEventListener('resize', fit); if (g) bigDone(); } });
    const cv = $('#tdcCar'), show = () => { if (gone) return; if (g && g.body) g.show({ decal: id, side, name: t.name, team: '#ffffff', cols }); else if (!g) tdcFlat(cv, id); }, facts = () => { const I = D.teamInfo(id); if ($('#tdcP')) { $('#tdcP').textContent = I.pattern; $('#tdcC').innerHTML = [...new Set(I.cols)].map((c) => `<i style="background:${c}"></i>`).join(''); $('#tdcWhen').textContent = ['Driven on the blue side.', 'Driven on the orange side.', 'Comes out on the orange side when the away decal looks too much like the opponent’s car.'][kn - 1] + ' Only the bumpers and sills take the side’s colour.'; document.querySelectorAll('[data-tdkit]').forEach((b) => { const on = +b.dataset.tdkit === kn; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); }); } };
    try { if (window.RLPitch3D && window.RLPitch3D.supported()) { g = bigCar(cv); if (!g) throw 0; const st = $('.dc-stage'); fit = () => { const w = st.clientWidth; if (w > 40) g.size(w, Math.round(w * 0.56)); }; window.addEventListener('resize', fit); fit(); g.ready.then(() => { show(); setTimeout(() => { if (!gone) show(); }, 700); }); } } catch (e) { g = null; }
    D.wait([id]).then(() => { if (!gone) { facts(); show(); } });
    document.querySelectorAll('[data-tdkit]').forEach((b) => b.addEventListener('click', () => { kn = +b.dataset.tdkit; id = D.team(t, kn); side = kn === 1 ? 'A' : 'B'; facts(); show(); }));
  }
  /** One preset, large: colour-changing or with colours of its own. */
  function openPreset(x, list, at) {
    const D = window.RLDecals, i = x.i, fix = D.isFixed(i), who = tdcDrivers(i), town = i >= D.CITY ? D.LIST[i][4].city : null, I = (town && window.RLCutscene && window.RLCutscene.about(town)) || {}; let g = null, fit = null, gone = false; const L0 = tdcCols(); let m = L0.m, host = town ? null : L0.host, ck = host ? state.ui.tdcCity : '';
    openModal(`${modalHead(x.n, town ? 'Host city decal' + (x.sub ? ' · ' + x.sub : '') : (D.eraOf(i) ? 'Time Travel, ' + D.eraOf(i) + ' · ' : '') + (fix ? 'Fixed-colour decal' : 'Colour-changing decal'))}<div class="modal-body tdc-one"><div class="dc-stage"><canvas id="tdcCar" aria-label="The car, drag to turn it"></canvas></div>
      <div class="seg" role="group" aria-label="Show it in"><button data-tdside="A">Blue side</button><button data-tdside="B">Orange side</button></div>${town ? '' : cityPickHTML('tdcC2', ck)}<p class="help" id="tdcIn" style="margin:0"></p>
      <div class="tdc-facts${I.lm ? '' : ' one'}">${I.lm ? `<div><small>Best known for</small><b>${esc(I.lm)}</b></div><div><small>Known as</small><b>${esc(I.nick || town)}</b></div>` : ''}<div><small>${town ? 'Who would drive it at an event there' : 'Who drives it right now'}</small><b>${who.length ? esc(who.slice(0, 4).join(', ')) + (who.length > 4 ? ` and ${who.length - 4} more` : '') : 'Nobody right now'}</b></div></div></div>
      <div class="modal-foot">${list.length > 1 ? `<button class="btn" data-action="tdc-open" data-v="${(at + list.length - 1) % list.length}">Previous</button><button class="btn" data-action="tdc-open" data-v="${(at + 1) % list.length}" style="margin-right:auto">Next</button>` : ''}<button class="btn" data-action="tdc-give" data-v="${i}">Give it to a player</button><button class="btn primary" data-action="close-modal">Done</button></div>`, { cls: 'tdc-modal', focus: false, onClose: () => { gone = true; if (fit) window.removeEventListener('resize', fit); if (g) bigDone(); } });
    const cv = $('#tdcCar'), show = () => { if (gone) return; const cols = window.RLPitch.teamColors(host), look = { decal: i, side: m, name: 'x', team: '#ffffff', host, cols }; if (g && g.body) g.show(look); else if (!g) tdcFlat(cv, i, look); const p = $('#tdcIn'); if (p) p.textContent = (host ? `At an event in ${host.city || host.name}. ` : '') + (fix ? 'The design never changes, only the bumpers and sills take the side’s colour.' : host ? 'The whole decal takes the city’s colours.' : 'At a host city’s event it takes the city’s colours.'); document.querySelectorAll('[data-tdside]').forEach((b) => { const on = b.dataset.tdside === m; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); }); };
    try { if (window.RLPitch3D && window.RLPitch3D.supported()) { g = bigCar(cv); if (!g) throw 0; const st = $('.dc-stage'); fit = () => { const w = st.clientWidth; if (w > 40) g.size(w, Math.round(w * 0.56)); }; window.addEventListener('resize', fit); fit(); g.ready.then(() => { show(); setTimeout(() => { if (!gone) show(); }, 700); }); } } catch (e) { g = null; }
    show(); document.querySelectorAll('[data-tdside]').forEach((b) => b.addEventListener('click', () => { m = b.dataset.tdside; show(); })); cityPick('tdcC2', () => ck, (k) => { ck = k || ''; const th = k ? THEMES[k] : null; host = th && th.a ? th : null; show(); });
  }
  /** turn the car in a garage canvas with a finger or the mouse */
  function dragCar(cv, g) { let drag = null; cv.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } }); cv.addEventListener('pointermove', (e) => { if (!drag) return; g.angle += (e.clientX - drag[0]) * 0.011; g.tilt = Math.max(0.08, Math.min(1.35, g.tilt + (e.clientY - drag[1]) * 0.007)); drag = [e.clientX, e.clientY]; g.draw(); }); ['pointerup', 'pointercancel'].forEach((k) => cv.addEventListener(k, () => { drag = null; })); }
  const SHORTCUTS = [
    ['Anywhere', [['Ctrl + K', 'Jump to a team, event or page'], ['?', 'Show this help'], ['/', 'Search this page'], ['M', 'Sound effects on / off'], ['Alt + H', 'Main menu'], ['Esc', 'Close a pop-up']]],
    ['Main menu', [['← →', 'Move between sections and tiles'], ['⏎', 'Open'], ['Esc', 'Back a level'], ['/', 'Search competitions']]],
    ['Live series', [['F', 'Fullscreen'], ['Space', 'Pause / resume'], ['1 – ' + SPEEDS.length, 'Playback speed'], ['[ ]', 'Slower / faster'], ['← →', 'Rewatch: 10 seconds back / on'], ['Shift + ← →', 'Rewatch: goal before / after'], ['N', 'Skip this game'], ['R', 'Reveal the result'], ['V', '2D / 3D view'], ['C', 'Next camera (3D)']]],
    ['Intros & ceremonies', [['Space / → / ⏎', 'Next'], ['Esc', 'Skip'], ['F', 'Fullscreen']]],
    ['Tournaments', [['S', 'Simulate the round / matchday'], ['Shift + S', 'Simulate everything'], ['U', 'Undo the last simulation (30 s)'], ['/', 'Find a team: its run and next match']]],
    ['Career', [['N', 'Next step (simulate / close window)'], ['Q E', 'Previous / next tab'], ['1 – 6', 'Hub tiles']]],
  ];
  const shortcutsHTML = () => `<div class="kb-grid">${SHORTCUTS.map(([h, rows]) => `<div class="kb-sec"><b>${esc(h)}</b>${rows.map(([k, d]) => `<div class="kb-row"><span>${k.split(' ').map((x, _, all) => (all.length > 1 && ['+', '/', '–'].includes(x) ? `<i>${esc(x)}</i>` : `<kbd>${esc(x)}</kbd>`)).join('')}</span><em>${esc(d)}</em></div>`).join('')}</div>`).join('')}</div>`;
  function openShortcuts() { openModal(`${modalHead('Keyboard shortcuts', 'Press ? any time to bring this back.')}<div class="modal-body">${shortcutsHTML()}</div>`, { size: 'md' }); }
  const GUIDE = [
    ['🏆', 'Tournaments', ['Take a ready one (RLCS 2027, RLCS 2026, any past season) or build your own: format, size, teams, draw and series length.', 'Before it starts you can swap teams in the draw or manage one of them. <b>Edit match</b> forces a result.', 'Watch a series, simulate a single one, a whole round or everything. The last simulation can be undone for 30 seconds.'], [['nav', 'setup', 'Build a tournament']]],
    ['📺', 'Watching a match', ['Matches are really played: cars, ball and boost follow the game’s physics, and the players decide what to do. Nothing is scripted.', 'Choose 3D or the view from above, change the camera and the speed, or skip to the end. A simulated series can be played out afterwards as a rewatch with the same score.', 'What the players pull off is named over the car and collected in the mechanics log on the Freestyle page.'], []],
    ['📋', 'Career', ['<b>Run a club</b>: transfers, contracts, tactics, academy, a board with goals. <b>Player career</b>: start at 17 and get signed. <b>Grassroots</b> and <b>Organisation</b> begin further down. <b>Just watch</b> follows a season without any duties.', 'The season runs through Opens, League Play, Majors and the World Championship, with cups for the bubble teams, 1v1 and 2v2, and the freestyle tour.', 'Up to eight careers are kept side by side.'], [['home-career-new', '', 'New career'], ['career-saves', '', 'Career saves']]],
    ['🎪', 'Freestyle', ['One car, one ball, the best goal wins. Five judges give up to 100 points for difficulty, execution, style, originality and the shot.', 'In the trick lab you put a run together from more than 100 tricks. The harder it is, the more it is worth, and the more often it goes wrong.'], [['nav', 'freestyle', 'Open Freestyle']]],
    ['⭐', 'Teams and ratings', ['A team’s rating is the average of its three starters. Ratings are our own estimates from real results, and every one can be changed: open a team and choose <b>Edit team</b>.', 'Players also have ratings for 1v1 and 2v2, nine groups of stats and a playing style that shows in matches.'], [['nav', 'teams', 'Teams & players']]],
    ['🎨', 'Make it yours', ['Design a tournament with your own logo and teams, a theme with its own colours, intro and music, or a whole world with new teams in every region.', 'More than 1,000 host cities have their own look, and there are decals for every club and city.'], [['nav', 'builder', 'Tournament builder'], ['nav', 'studio', 'Theme studio'], ['nav', 'world', 'Custom worlds']]],
    ['💾', 'Saving', ['Everything is saved in this browser on its own. Clearing the browser’s data deletes it, and other devices do not see it.', 'Setups, themes and worlds can be exported as a file and imported somewhere else.'], []],
  ];
  function openGuide() {
    openModal(`${modalHead('How it works', 'Tap a topic. You cannot break anything.')}
      <div class="modal-body gd"><div class="gd-go"><button class="btn primary" data-action="gd-go" data-a="nav" data-v="setup">Tournament</button><button class="btn" data-action="gd-go" data-a="home-career-new" data-v="">Career</button><button class="btn" data-action="gd-go" data-a="nav" data-v="freestyle">Freestyle</button></div>
        ${GUIDE.map(([i, t, l, b], k) => `<details${k ? '' : ' open'}><summary><span aria-hidden="true">${i}</span><b>${t}</b></summary><ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul>${b.length ? `<div class="gd-b">${b.map(([a, v, n]) => `<button class="btn sm" data-action="gd-go" data-a="${a}" data-v="${v}">${esc(n)}</button>`).join('')}</div>` : ''}</details>`).join('')}
        <details class="gd-keys"><summary><span aria-hidden="true">⌨️</span><b>Keyboard shortcuts</b></summary>${shortcutsHTML()}</details></div>`, { size: 'md', focus: false });
  }

  /* ---------------- Export / import ---------------- */
  function download(name, obj) {
    const json = JSON.stringify(obj, null, 2);
    const preset = obj.kind === 'rlsim-preset';
    openModal(`${modalHead(preset ? 'Save preset' : 'Save tournament', preset ? 'Copy this text and keep it somewhere safe. Paste it into Import preset to load this setup again.' : 'Copy the full results, series scores and player stats as JSON.')}
      <div class="modal-body"><textarea class="input mono" id="jsonOut" readonly rows="14" style="width:100%;font-size:12px;resize:vertical" aria-label="${esc(name)}">${esc(json)}</textarea></div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Close</button><button class="btn" data-action="dl-json" data-v="${esc(name)}">Download file</button><button class="btn primary" data-action="copy-json">Copy</button></div>`, { size: 'md', focus: false });
  }
  function applyPreset(p) {
    if (!p || p.kind !== 'rlsim-preset') throw new Error('not a preset');
    state.setup = Object.assign(defaultSetup(), p.setup || {});
    (p.customTeams || []).forEach((ct) => { if (!state.customTeams.find((x) => x.id === ct.id)) state.customTeams.push(ct); });
    state.teamEdits = Object.assign({}, state.teamEdits, p.teamEdits || {});
    invalidateTeams();
    const known = new Set(allTeams().map((t) => t.id));
    state.setup.teams = state.setup.teams.filter((id) => known.has(id));
    snapSize(); persistRender(); toast('Preset imported.');
  }
  function importPreset() {
    openModal(`${modalHead('Import preset', 'Paste preset text, or choose a preset file.')}
      <div class="modal-body"><textarea class="input mono" id="jsonIn" rows="10" style="width:100%;font-size:12px;resize:vertical" placeholder='{"kind":"rlsim-preset", ...}' aria-label="Preset text"></textarea>
      <div class="field" style="margin-top:12px"><label for="presetFile">Or load a file</label><input class="input" type="file" id="presetFile" accept="application/json,.json" /></div></div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="paste-import">Import</button></div>`, { size: 'md' });
    $('#presetFile').addEventListener('change', (e) => {
      const f = e.target.files[0]; if (!f) return;
      f.text().then((txt) => { try { applyPreset(JSON.parse(txt)); closeModal(); } catch (err) { toast('That file is not a valid preset.'); } });
    });
  }

  /* ---------------- Home ---------------- */
  const REGION_COLORS = { EU: '#3b6cf6', NA: '#e0662b', SAM: '#1f9d55', MENA: '#c79a1c', OCE: '#0f9bb5', APAC: '#d43f6a', SSA: '#8b5cf6' };
  const EVENT_FIELDS = {
    paris: ['Team Vitality', 'Gentle Mates', 'Ninjas in Pyjamas', 'Karmine Corp', 'Manchester City Esports', 'NRG', 'Spacestation Gaming', 'Shopify Rebellion', 'FUT Esports', 'MIBR', 'FURIA', 'Twisted Minds', 'R8 Esports', 'Wildcard', 'TSM', 'Five Fears'],
    boston: ['Karmine Corp', 'Gentle Mates', 'Team Vitality', 'Ninjas in Pyjamas', 'Geekay Esports', 'NRG', 'Shopify Rebellion', 'Virtus.pro', 'Spacestation Gaming', 'FURIA', 'MIBR', 'Team Falcons', 'Twisted Minds', 'PWR', 'TSM', 'Five Fears'],
  };
  function idsByNames(names) { const byName = {}; allTeams().filter((t) => t.season === '2026').forEach((t) => (byName[t.name.toLowerCase()] = t.id)); return names.map((n) => byName[n.toLowerCase()]).filter(Boolean); }
  function fillTo(ids, n, pool) {
    const out = ids.slice(0, n); const have = new Set(out);
    (pool || rankedTeams()).forEach((t) => { if (out.length < n && !have.has(t.id)) { out.push(t.id); have.add(t.id); } });
    return out;
  }
  /* Event branding (from each event's official logo on Liquipedia): primary / secondary / accent + logo */
  const THEMES = window.RL_EVENT_THEMES || {};
  /** true when a colour is light enough to need dark text on it */
  const lightHex = (hex) => { if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return false; const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] > 0.45; };
  const themeOf = (key) => state.T && state.T.archived && key && key === state.T.theme ? state.T.themeSnap : (key && THEMES[key]) || null;
  const themeVars = (th) => (th ? `--c:${th.a};--e1:${th.a};--e2:${th.b};--e3:${th.c};--e-on:${th.on || '#fff'};--mn-hl:${lightHex(th.c) ? th.a : th.c}` : '');
  function compTile(c) {
    const th = themeOf(c.theme);
    return `<button class="comp-tile${th ? ' themed' : ''}" data-action="comp" data-v="${c.id}" style="${th ? themeVars(th) : '--c:' + c.color}"><span class="comp-ico">${esc(c.mono)}</span><span class="comp-txt"><b>${esc(c.name)}</b><small>${esc(c.sub)}</small></span></button>`;
  }
  function competitions() {
    const ev = DATA.events;
    const list = [
      { id: 'worlds', theme: 'worlds-2026', mono: 'WC', color: '#d4a017', name: 'RLCS World Championship', sub: '2026 · 20 teams', info: ev[0], format: 'groups', groupSize: 5, advance: 2, size: 20, teams: () => allTeams().filter((t) => t.worlds && t.season === '2026').map((t) => t.id), fmtText: '4 groups of 5, top two into an eight-team knockout (Bo7).' },
      { id: 'paris', theme: 'paris', mono: 'PM', color: '#3b6cf6', name: 'Paris Major', sub: '2026 · 16 teams', info: ev[1], format: 'major', size: 16, teams: () => idsByNames(EVENT_FIELDS.paris), fmtText: 'Four groups of four (Bo5), then the Final Eight playoffs (Bo7).' },
      { id: 'boston', theme: 'boston', mono: 'BM', color: '#b91c1c', name: 'Boston Major', sub: '2026 · 16 teams', info: ev[2], format: 'major', size: 16, teams: () => idsByNames(EVENT_FIELDS.boston), fmtText: 'Four groups of four (Bo5), then the Final Eight playoffs (Bo7).' },
    ];
    // Esports World Cup: the 16 best clubs of the season (Major regional slots), outside the RLCS
    const EWC_SLOTS = { EU: 5, NA: 4, SAM: 2, MENA: 2, OCE: 1, APAC: 1, SSA: 1 };
    list.push({ id: 'ewc', theme: 'ewc', mono: 'EWC', color: '#18E08A', name: 'Esports World Cup', sub: 'Riyadh · 16 clubs · $1,010,000', format: 'groups', groupSize: 4, advance: 2, size: 16,
      info: { where: 'Riyadh, Saudi Arabia', date: 'August (club event, outside the RLCS)', winner: 'Karmine Corp (2025)', runnerUp: 'Geekay Esports (2025)' },
      teams: () => { let ids = []; Object.entries(EWC_SLOTS).forEach(([k, n]) => (ids = ids.concat(rankedTeams('2026').filter((t) => t.region === k).slice(0, n).map((t) => t.id)))); return ids; },
      fmtText: 'Four groups of four (the real event plays them double elimination; simulated here as a round robin), the top two of each group into an eight-team knockout (Bo7).' });
    // national-team events, built from the newest rosters
    const nse = SEASON_KEYS[0];
    const hE = nationHostOf('enc', nse), hF = nationHostOf('fifae', nse);
    const enc = nationField(48, 4, nse, hE.nation), fifae = nationField(16, 8, nse, hF.nation);
    list.push({ id: 'enc', nations: true, season: nse, theme: 'enc', mono: 'ENC', color: '#2148FF', name: 'Esports Nations Cup', sub: hE.city + ' · ' + enc.length + ' nations · $1,320,000', format: 'groups', groupSize: 4, advance: 2, size: enc.length, teams: () => enc,
      info27: { where: hE.city + ', ' + hE.country, date: 'November (48 nations in the real 2026 event, in Riyadh; the host rotates every year)', prize: '$1,320,000', status: 'National teams: each country\'s three best players' },
      fmtText: 'Groups of four (Bo5), the top two of each group into the knockout. Every nation sends its three best players from the current rosters; the host nation, ' + hE.nation + ', is always in.' });
    list.push({ id: 'fifae', nations: true, season: nse, theme: 'fifae', mono: 'FWC', color: '#00A3E0', name: 'FIFAe World Cup', sub: hF.city + ' · ' + fifae.length + ' nations · won by France (2025)', format: 'groups', groupSize: 8, advance: 4, size: fifae.length, teams: () => fifae,
      info: { where: hF.city + ', ' + hF.country, date: 'December (2024 and 2025 in Riyadh; the host rotates every year)', winner: 'France (2025) · Saudi Arabia (2024)', runnerUp: '—' },
      fmtText: 'Two groups of eight, the top four of each into an eight-nation knockout (Bo7). The real event plays each group pair twice in best-of-2 matches; simulated here as one Bo5 series.' });
    list.forEach((c) => (c.season = c.season || '2026'));
    list.forEach((c) => { const th = themeOf(c.theme); if (th) c.color = th.a; });
    if (HAS27) list.unshift(...competitions27());
    HIST.forEach((se) => se.events.forEach((e, i) => {
      const byName = {}; se.teams.forEach((t) => (byName[t.name] = 'h' + se.key + '-' + t.id.replace(/^h[^-]*-/, '')));
      const ids = e.teams.map((n) => { const t = se.teams.find((x) => x.name === n); return t && t.id; }).filter(Boolean);
      list.push({ id: 'arch-' + se.key + '-' + i, season: se.key, theme: e.worlds ? 'worlds-' + se.key : 'major-' + se.key + '-' + i, mono: e.worlds ? 'WC' : 'M' + (i + 1), color: e.worlds ? '#F2542D' : '#1F8BFF', name: e.name, sub: se.label.replace(/^RLCS /, '') + ' · ' + e.size + ' teams · won by ' + (e.winner || 'TBD'),
        info: { where: e.where, date: e.date, winner: e.winner || '—', runnerUp: e.runnerUp || '—' }, format: e.format, groupSize: e.groupSize, advance: e.advance, size: e.size, teams: () => ids, fmtText: e.fmtText });
    }));
    Object.entries(REGIONS).forEach(([k, v]) => list.push({ id: 'open-' + k, theme: 'region-' + k.toLowerCase(), mono: k, color: REGION_COLORS[k], name: v + ' Open', sub: '2026 · regional open · 16 teams', season: '2026', region: k, format: 'swiss', size: 16, teams: () => rankedTeams('2026').filter((t) => t.region === k).map((t) => t.id), fmtText: '16-team Swiss stage (3 wins to qualify, 3 losses out), then an eight-team playoff.' }));
    return list;
  }
  /* RLCS 2027 Club Championship events (rosters as of today; TBD slots filled by the best-rated eligible teams) */
  function competitions27() {
    const D = window.RL_DATA27;
    const byName = {}; rankedTeams('2027').forEach((t) => { if (!t.custom) byName[t.name] = t; });
    const ids = (names) => names.map((n) => byName[n]).filter(Boolean).map((t) => t.id);
    const r27 = rankedTeams('2027').filter((t) => !t.custom);
    const ko = D.events.find((e) => e.id === 'k27');
    const koIds = ids(ko.teams);
    const euQ = r27.find((t) => t.region === 'EU' && !t.partner && !koIds.includes(t.id));
    const koField = euQ ? koIds.concat(euQ.id) : koIds;
    const list = [{
      id: 'k27', theme: 'k27', season: '2027', mono: 'KO', color: '#e11d48', name: 'Club Championship Kick-Off', sub: 'London · 9–13 Dec 2026 · 24 teams', format: 'double', size: 24,
      teams: () => koField, info27: { where: ko.where, date: ko.date, prize: ko.prize, status: 'Upcoming' }, projected: euQ ? [euQ.name + ' fills the Europe Kick-Off Open spot (qualifier ends 22 Nov)'] : [],
      fmtText: '24 teams, double elimination. The top 8 seeds get a bye to Upper Round 2. The winner\'s region earns an extra Club Finale spot.',
    }];
    D.events.filter((e) => e.id.startsWith('ko-')).forEach((e) => {
      const field = ids(e.teams).sort((a, b) => getTeam(b).ovr - getTeam(a).ovr).slice(0, 16);
      list.push({ id: e.id, theme: 'region-' + e.region.toLowerCase(), season: '2027', region: e.region, mono: e.region, color: REGION_COLORS[e.region], name: 'Kick-Off Open · ' + REGIONS[e.region], sub: e.qualified ? 'Finished · ' + e.qualified + ' qualified' : 'Live · 13–22 Nov 2026', format: 'swiss8', size: 16,
        teams: () => field, info27: { where: 'Online · ' + REGIONS[e.region], date: e.region === 'EU' ? '2026-11-13 – 2026-11-22' : '2026-11-06 – 2026-11-15', status: e.qualified ? 'Finished — ' + e.qualified + ' won the Kick-Off spot' : 'In progress — top 64 decided, playoffs on 20–22 Nov' },
        fmtText: 'The real Open runs double elimination → 32-team Swiss → GSL groups → AFL Final Eight. Simulated here from the top 16 of the top-64 field: 16-team Swiss, then the Final Eight.' });
    });
    const LEAGUE_SIZE = { EU: 12, NA: 12, SAM: 8, MENA: 8, OCE: 8, APAC: 8, SSA: 8 };
    Object.entries(LEAGUE_SIZE).forEach(([k, n]) => {
      const partners = r27.filter((t) => t.region === k && t.partner).map((t) => t.id);
      const rest = r27.filter((t) => t.region === k && !t.partner).slice(0, n - partners.length);
      list.push({ id: 'cl-' + k, theme: 'region-' + k.toLowerCase(), season: '2027', region: k, mono: k, color: REGION_COLORS[k], name: 'Club League · ' + REGIONS[k], sub: '2027 · ' + n + ' teams · ' + partners.length + ' partners', format: 'league', size: n,
        teams: () => partners.concat(rest.map((t) => t.id)), info27: { where: REGIONS[k], date: '2027 (dates TBA)', status: 'Upcoming — Club League qualifiers not yet played' },
        projected: [rest.length + ' qualifier spot' + (rest.length === 1 ? '' : 's') + ' filled by the best-rated non-partner teams'],
        fmtText: 'Regional league play: partners plus Club League qualifiers. The top teams reach the Club Finale (EU 4, NA 4, MENA 2, SAM 2, OCE/APAC/SSA 1). Simulated as a single round robin.' });
    });
    const SLOTS = { EU: 4, NA: 4, MENA: 2, SAM: 2, OCE: 1, APAC: 1, SSA: 1 };
    let fin = [];
    Object.entries(SLOTS).forEach(([k, n]) => (fin = fin.concat(r27.filter((t) => t.region === k).slice(0, n).map((t) => t.id))));
    const extra = r27.find((t) => !fin.includes(t.id));
    if (extra) fin.push(extra.id);
    list.push({ id: 'cf27', season: '2027', mono: 'CF', color: '#d4a017', name: 'Club Finale', sub: '2027 · 16 teams · $500,500', format: 'swiss8', size: 16, teams: () => fin,
      info27: { where: 'Venue TBA', date: '2027 (dates TBA)', prize: '$500,500', status: 'Upcoming — field decided by the Club Leagues' },
      projected: ['Projected field: the top-rated teams in each region by the slot split, plus the Kick-Off slot'],
      fmtText: '16-team Swiss stage (Bo5), then the AFL Final Eight (Bo7). Slots: EU 4, NA 4, MENA 2, SAM 2, OCE 1, APAC 1, SSA 1, plus one for the Kick-Off winner\'s region.' });
    return list;
  }
  function presetSetup(c) {
    const se = c.season || '2026';
    const ids = fillTo(c.teams(), c.size, c.region ? rankedTeams(se).filter((t) => t.region === c.region).concat(rankedTeams(se)) : rankedTeams(se));
    const s = Object.assign(defaultSetup(), { format: c.format, size: c.size, groupSize: c.groupSize || 4, advance: c.advance || 2, legs: c.legs || 1, quickFill: c.region || 'top', simStyle: state.setup.simStyle, goalLevel: state.setup.goalLevel });
    state.setup = s;
    s.teams = ['swiss', 'swiss8', 'knockout', 'double'].includes(c.format) ? ids.slice().sort((a, b) => getTeam(b).ovr - getTeam(a).ovr) : arrangeForFormat(ids);
    s.title = c.name;
    s.theme = c.theme || null;
  }
  // where each page was scrolled to, so Back lands where you left it
  const scrollMem = {};
  const scrollKey = () => state.view + (state.view === 'team' ? '/' + (state.ui.teamId || '') : '');
  function rememberScroll() { scrollMem[scrollKey()] = window.scrollY; }
  /** True while a series is being watched and has not finished: leaving would throw the live view away. */
  const liveBusy = () => !!(live && !live.rewatch && !live.done && state.settings.confirmLeave !== false);
  function confirmLeaveLive(then) {
    openModal(`${modalHead('Leave the live series?', 'The series is still being played. If you leave now it stops and is not counted.')}<div class="modal-foot"><button class="btn" data-action="close-modal">Keep watching</button><button class="btn danger" id="leaveLive">Leave</button></div>`, { size: 'sm' });
    $('#leaveLive').onclick = () => { closeModal(); stopLive(); then(); };
  }
  function go(view, opts) {
    opts = opts || {};
    if (!opts.force && liveBusy() && view !== state.view) { confirmLeaveLive(() => go(view, Object.assign({}, opts, { force: true }))); return; }
    stopLive();
    const from = state.view;
    rememberScroll();
    // like a game: coming back home from another page lands on the title screen, the last section highlighted
    if (view === 'home' && from !== 'home' && !opts.keepPath) { const hp = hubPath(); if (hp.length) { state.ui.menuSel = hp[0]; state.ui.homePath = []; } }
    state.view = view;
    const h = view === 'home' ? '' : view === 'setup' ? '#custom-tournament' : view === 'team' ? '#team/' + encodeURIComponent(state.ui.teamId || '') : '#' + view;
    // a real history entry per page, so the browser / phone Back button goes back a page instead of leaving the site
    try { if (location.hash !== h) history[from !== view && !opts.replace ? 'pushState' : 'replaceState'](null, '', h || location.pathname + location.search); } catch (e) { /* sandboxed history */ }
    persistRender();
    window.scrollTo({ top: 0 });
    // a short fade as a new page comes in (opacity only, so fixed bars inside the page stay put)
    if (from !== view) { app.classList.remove('view-in'); void app.offsetWidth; app.classList.add('view-in'); }
  }

  /* ---------- home: a console-style menu. Bottom tabs → sub-menu tiles → deeper tiles, all on one stage ---------- */
  const HUB_CUP = `<svg viewBox="0 0 200 300" class="hub-fig-svg" aria-hidden="true"><defs><linearGradient id="hubGold" x1="0" x2="1"><stop offset="0" stop-color="#7a5a14"/><stop offset=".35" stop-color="#ffe9a8"/><stop offset=".6" stop-color="#f2c14e"/><stop offset="1" stop-color="#6b4a10"/></linearGradient></defs>
    <path d="M44 34 H156 L150 92 Q144 150 100 166 Q56 150 50 92Z" fill="url(#hubGold)"/><path d="M50 50 Q14 52 20 88 Q26 116 58 120" fill="none" stroke="#d9a93a" stroke-width="9" stroke-linecap="round"/><path d="M150 50 Q186 52 180 88 Q174 116 142 120" fill="none" stroke="#d9a93a" stroke-width="9" stroke-linecap="round"/>
    <path d="M90 164 H110 L114 214 H86Z" fill="url(#hubGold)"/><path d="M62 214 H138 L146 246 H54Z" fill="url(#hubGold)"/><rect x="44" y="246" width="112" height="34" rx="3" fill="#0b1230"/><rect x="44" y="254" width="112" height="6" fill="var(--hc)"/>
    <path d="M100 62 l9 18 20 3 -14 14 3 20 -18 -9 -18 9 3 -20 -14 -14 20 -3z" fill="#fff6d8" opacity=".55"/><path d="M60 40 Q66 110 96 150" fill="none" stroke="#fff" stroke-width="5" opacity=".35" stroke-linecap="round"/></svg>`;
  const HUB_CAR = `<svg viewBox="0 0 300 150" class="hub-fig-svg car" aria-hidden="true"><path d="M20 98 L14 74 L40 74 L48 92Z" fill="var(--hc)"/><path d="M8 112 L14 92 L58 86 L112 80 L150 50 L214 46 L254 78 L290 86 L296 104 L288 118Z" fill="#101a3d" stroke="var(--hc)" stroke-width="4" stroke-linejoin="round"/><path d="M158 57 L210 54 L238 78 L146 80Z" fill="#9fc3ff" opacity=".55"/><path d="M18 104 H290" stroke="var(--hc)" stroke-width="4"/><circle cx="74" cy="118" r="22" fill="#05070f" stroke="#2a3142" stroke-width="4"/><circle cx="238" cy="118" r="22" fill="#05070f" stroke="#2a3142" stroke-width="4"/><circle cx="74" cy="118" r="8" fill="var(--hc)"/><circle cx="238" cy="118" r="8" fill="var(--hc)"/></svg>`;
  const HUB_TABS = ['career', 'rlcs27', 'rlcs26', 'side', 'regions', 'nations', 'archive', 'more', 'teams', 'settings'];
  /** The tab row is split into labelled groups, so it reads at a glance. */
  const HUB_GROUPS = [['Your game', ['career']], ['Competitions', ['rlcs27', 'rlcs26', 'side', 'regions', 'nations', 'archive']], ['Tools', ['more', 'teams', 'settings']]];
  const HUB_KIND = { career: 'option', rlcs27: 'event', rlcs26: 'event', side: 'championship', regions: 'league', nations: 'cup', archive: 'season', more: 'mode', teams: 'ranking', settings: 'option' };
  const HUB_OVERVIEW = {
    career: 'Pick a club and run it through seasons of Opens, Majors and Worlds, with transfers, contracts and player development. Or continue the career you started.',
    rlcs27: 'The current season: the Club Championship Kick-Off in London, the regional Kick-Off Opens, the Club League and the Club Finale.',
    rlcs26: 'Play 2026 again with the real fields: the World Championship, the Paris and Boston Majors, the Esports World Cup and every regional Open.',
  };
  const HUB_BLURB = { career: 'Run your own club', rlcs27: 'Current season', rlcs26: 'Last season, real results', side: 'Solo & duo titles', regions: 'Regional leagues', nations: 'National teams', archive: 'Past seasons', more: 'Build your own', teams: 'Rosters & ratings', settings: 'Options & help' };
  /** Sub-menu sections: which heading a tile sits under. */
  function hubGroupOf(x) {
    if (x.g) return x.g;
    const n = x.t || '', sub = x.s || '';
    if (/Kick-Off Open/i.test(n)) return 'Kick-Off Opens';
    if (/Club League/i.test(n)) return 'Club League';
    if (/regional open/i.test(sub) || / Open$/.test(n)) return 'Regional Opens';
    return 'Events';
  }
  let hubTimer = null, hubSlide = 0;
  const hubTabsOn = () => HUB_TABS.filter((k) => k !== 'rlcs27' || HAS27).filter((k) => k !== 'archive' || HIST.length);
  function hubTab() {
    let t = state.ui.homeTab;
    if (!t) { try { t = localStorage.getItem('rlsim.homeTab'); } catch (e) { t = null; } }
    return hubTabsOn().includes(t) ? t : (HAS27 ? 'rlcs27' : 'rlcs26');
  }
  function setHubTab(t) { state.ui.homeTab = t; try { localStorage.setItem('rlsim.homeTab', t); } catch (e) { /* private mode */ } }
  /** Where the menu is: [] = the top level (tabs + feature), [tab] = a sub-menu, [tab, key] = one level deeper. */
  const hubPath = () => state.ui.homePath || (state.ui.homePath = []);
  /** Carousel: show another section (at the top level its deck; inside a sub-menu, that section's sub-menu). */
  function hubSel(k, dir) {
    if (hubPath().length) { hubGo([k]); return; }
    const prev = hubTab(); setHubTab(k); state.ui.hubDir = dir || (hubTabsOn().indexOf(k) < hubTabsOn().indexOf(prev) ? -1 : 1);
    renderHome();
    const d = app.querySelector('#hubDeck'); if (d) d.classList.add(state.ui.hubDir < 0 ? 'in-l' : 'in-r');
    const c = app.querySelector(dir ? `.hc-arrow.${dir < 0 ? 'l' : 'r'}` : `#hubTab-${k}`); if (c) c.focus({ preventScroll: true });
    if (window.RLSfx) window.RLSfx.play('hover');
  }
  function hubGo(path) { state.ui.homePath = path; state.ui.compQuery = ''; if (path[0]) setHubTab(path[0]); renderHome(); const f = app.querySelector('.hx-grid .hx-tile'); if (f && path.length) f.focus({ preventScroll: true }); window.scrollTo(0, 0); }

  /** Everything the menu shows, built fresh on each render. */
  function hubModel() {
    const T = state.T, comps = competitions();
    const worlds = allTeams().filter((t) => t.worlds && t.season === '2026').sort((a, b) => parseInt(a.worlds, 10) - parseInt(b.worlds, 10) || b.ovr - a.ovr);
    const regionCounts = {}; rankedTeams().forEach((t) => (regionCounts[t.region] = (regionCounts[t.region] || 0) + 1));
    const live = T && !T.finished, played = T ? Object.values(T.matches).filter((m) => m.result && !m.result.bye).length : 0;
    window.RLCareer.ensure();
    const has = window.RLCareer.has(), cs = window.RLCareer.summary(), nSaves = window.RLCareer.saves().length;
    const ko = HAS27 ? comps.find((c) => c.id === 'k27') : null;
    const koTeams = ko ? ko.teams().map(getTeam).sort((a, b) => b.ovr - a.ovr) : [];
    const days = Math.max(0, Math.ceil((new Date('2026-12-09T00:00:00Z') - new Date()) / 86400000));
    const nat = comps.filter((c) => c.nations);
    const natTeams = allTeams().filter((t) => t.nation).sort((a, b) => b.ovr - a.ovr).slice(0, 12);
    const board = (title, list, six) => `<div class="feat-board hub-board" aria-hidden="true"><div class="feat-board-head"><span>${title}</span><span class="mono">OVR</span></div><div class="feat-grid${six ? ' feat-grid-6' : ''}">${list.map((t) => `<div class="fb-cell" title="${esc(t.name)}">${badge(t, 'sm')}<span>${esc(t.tag)}</span><i>${t.ovr}</i></div>`).join('')}</div></div>`;
    const strip = (list) => `<span class="mt-badges">${list.slice(0, 8).map((t) => badge(t, 'sm')).join('')}</span>`;
    // a competition as a menu tile
    const ct = (c, extra) => { const th = themeOf(c.theme); return Object.assign({ t: c.name, s: c.sub, m: c.mono, c: th ? th.a : c.color, th, a: 'comp', v: c.id }, extra || {}); };
    const rest = (season, skip) => comps.filter((c) => c.season === season && !c.nations && !skip.includes(c.id)).map((c) => ct(c));
    const se = curSeason();
    const sideTile = (n) => {
      const M = SIDE[n], res = sideStore(se, n), done = SIDE_REGIONS.filter((r) => res[r]).length, champ = res.W && getTeam(res.W), br = themeOf('side-' + n + 'v' + n);
      return { t: M.full, s: `4 regional Opens, then the World Championship · ${M.prize} · ${champ && champ.name !== 'Unknown' ? window.RLIcon('trophy') + ' ' + esc(champ.name) : done + ' of 4 Opens played'}`, m: M.name, c: br ? br.a : n === 1 ? '#22d3ee' : '#ff8a1f', th: br, a: 'side-mode', v: String(n), big: true };
    };
    const TABS = {
      career: { label: 'Career', icon: '★', c: '#f2b632', fig: HUB_CAR, eyebrow: 'Career mode', title: has ? 'Your career' : 'Run an RLCS organisation',
        text: cs ? `${esc(cs.team.name)} · ${esc(cs.lg || 'RLCS')} ${cs.season} · ${esc(cs.step)}` : 'Seasons, Opens, Majors, Worlds, transfers, contracts and player development. Manage a club or follow it all as a neutral viewer.',
        art: cs && cs.team ? `<div class="hub-art-badge">${badge(cs.team, 'xl')}</div>` : `<div class="hub-art-mono">GM</div>`,
        tiles: () => [
          { t: 'Continue career', s: cs ? `${esc(cs.team.name)} · ${esc(cs.lg || 'RLCS')} ${cs.season} · ${esc(cs.step)}${window.RLCareer.unread() ? ` · <b class="hc-unread">${Math.min(99, window.RLCareer.unread())} unread</b>` : ''}` : 'No career to continue yet', ic: 'play', c: '#f2b632', a: 'nav', v: 'career', big: true, dis: !has, art: cs && cs.team ? `<span class="mt-hero">${badge(cs.team, 'xl')}</span>` : '' },
          { t: 'Start new career', s: has ? 'Starts in a new save slot. Your current career stays saved.' : 'Pick a club, or follow the season as a neutral viewer.', m: '+', c: '#d97706', a: 'home-career-new', v: '' },
          { t: 'Player career', s: 'Create your own pro and play a whole career as one player.', ic: 'person', c: '#22c55e', a: 'home-pro-new', v: '' },
          { t: 'Career saves', s: nSaves ? `${nSaves} of ${window.RLCareer.maxSaves} slots used · load, switch or delete` : 'Every career you start gets its own save slot.', ic: 'save', c: '#a78bfa', a: 'career-saves', v: '', dis: !nSaves },
          live ? { t: 'Resume tournament', s: `${esc(T.title || E.FORMATS[T.format].name)} · ${entrants(T)} · ${played} series played`, m: 'LIVE', c: '#22c55e', a: 'resume', v: '' }
            : { t: 'New tournament', s: 'Tournaments you start are saved on this device so you can pick them up later.', m: 'NEW', c: '#2f8cff', a: 'nav', v: 'setup' },
          { t: 'Teams & rankings', s: 'Every roster, rating and region.', m: 'TOP', c: '#60a5fa', a: 'nav', v: 'teams' },
        ] },
      rlcs27: { sections: true, label: 'RLCS 2027', icon: '27', c: '#e11d48', fig: HUB_CUP, eyebrow: 'Copper Box Arena, London · 9–13 Dec 2026', title: 'Club Championship <em>Kick-Off</em>',
        text: `24 teams · double elimination · $300,000<br>${days > 0 ? '<b>' + days + ' days away</b> · ' : ''}20 partner teams + 4 Open qualifiers`,
        art: board('Kick-Off field', koTeams, true), head: HAS27 ? `Current season · rosters as of ${esc(window.RL_DATA27.asOf)}` : '',
        tiles: () => ko ? [ct(ko, { big: true, s: `London · 9–13 Dec 2026 · 24 teams · $300,000${days > 0 ? ' · ' + days + ' days away' : ''}`, art: strip(koTeams) }),
          { t: 'Europe Kick-Off Open', s: 'Live · playoffs 20–22 Nov · last Kick-Off spot', m: 'EU', c: '#2A5BD7', a: 'comp', v: 'ko-EU', feat: true },
          { t: 'Club Finale', s: '2027 · 16 teams · $500,500', m: 'CF', c: '#d4a017', a: 'comp', v: 'cf27', feat: true }].concat(rest('2027', ['k27', 'ko-EU', 'cf27'])) : [] },
      rlcs26: { sections: true, label: 'RLCS 2026', icon: '26', c: '#d4a017', fig: HUB_CUP, eyebrow: 'Fort Worth · Sep 2026', title: 'RLCS World <em>Championship</em>',
        text: `20 teams · <span class="chip">Real 2026 field</span><br>Won by <b>${esc(DATA.events[0].winner)}</b> over ${esc(DATA.events[0].runnerUp)}`,
        art: board('Worlds field', worlds), head: 'Real 2026 fields and results',
        tiles: () => [ct(comps.find((c) => c.id === 'worlds'), { big: true, s: `Fort Worth · Sep 2026 · 20 teams · won by ${esc(DATA.events[0].winner)}`, art: strip(worlds) }),
          ct(comps.find((c) => c.id === 'paris'), { s: `May 2026 · won by ${esc(DATA.events[1].winner)}`, feat: true }),
          ct(comps.find((c) => c.id === 'boston'), { s: `Feb 2026 · won by ${esc(DATA.events[2].winner)}`, feat: true })].concat(rest('2026', ['worlds', 'paris', 'boston'])) },
      side: { label: '1v1 & 2v2', icon: '1·2', c: '#22d3ee', fig: HUB_CUP, eyebrow: 'Side championships', title: '1v1 &amp; 2v2 <em>Championships</em>',
        text: 'Four regional Opens each, then a World Championship. The best duellists and duos in the world.', art: `<div class="hub-art-duo"><b>1v1</b><b>2v2</b></div>`,
        head: seasonLabel(se) + ' rosters', tiles: () => [sideTile(1), sideTile(2)] },
      regions: { label: 'Regions', icon: '◎', c: '#34d399', fig: HUB_CUP, eyebrow: seasonLabel(se) + ' rosters', title: 'Regional <em>leagues</em>',
        text: 'Seven regions, a full league season and playoffs each. Pick a region and play out its season.',
        art: `<div class="hub-art-regions">${Object.keys(REGIONS).map((k) => `<span style="--c:${REGION_COLORS[k]}">${k}<i>${regionCounts[k] || 0}</i></span>`).join('')}</div>`,
        tool: seasonSeg(), head: 'League + playoffs',
        tiles: () => Object.entries(REGIONS).map(([k, v]) => { const th = themeOf('region-' + k.toLowerCase()); return { t: v, s: `${regionCounts[k] || 0} teams · ${seasonLabel(se)} · league + playoffs`, m: k, c: th ? th.a : REGION_COLORS[k], th, a: 'region-league', v: k, big: k === 'EU' }; }) },
      nations: { label: 'Nations', icon: '⚑', c: '#60a5fa', fig: HUB_CUP, eyebrow: 'National teams', title: 'Nations <em>cups</em>',
        text: `Each country's three best players · ${esc(seasonLabel(SEASON_KEYS[0]))} rosters. The Esports Nations Cup and the FIFAe World Cup rotate their host cities every year.`,
        art: `<div class="hub-art-flags">${natTeams.map((t) => badge(t, 'md')).join('')}</div>`, head: `Each country's three best players · ${esc(seasonLabel(SEASON_KEYS[0]))} rosters`,
        tiles: () => nat.map((c, i) => ct(c, { big: i === 0, art: i === 0 ? strip(natTeams) : '' })) },
      archive: { label: 'Archive', icon: '⟲', c: '#a78bfa', fig: HUB_CUP, eyebrow: 'Season archive', title: 'Replay <em>history</em>',
        text: 'Every season from RLCS Season 1 to 2025: real fields and rosters. Pick a season, then an event, and simulate it again.',
        art: `<div class="hub-art-seasons">${HIST.map((x) => `<span>${esc(x.key)}</span>`).join('')}</div>`, head: 'Pick a season',
        tiles: () => HIST.map((x, i) => ({ t: x.label, s: ((n) => `${n} event${n === 1 ? '' : 's'}`)(comps.filter((c) => c.season === x.key).length), m: x.key, c: ['#a78bfa', '#818cf8', '#c084fc', '#7c3aed'][i % 4], a: 'hub-open', v: x.key, big: i === 0, more: true })),
        sub: (key) => { const s2 = HIST.find((x) => x.key === key); if (!s2) return null; state.ui.archive = key;
          return { title: s2.label, head: `Real fields and rosters from ${s2.key === 'S9' ? 'the regional championships (the Season 9 Finals were cancelled because of COVID-19)' : s2.key === 'SX' ? 'the online regional Majors of each split and the regional Championships (RLCS X had no LAN events)' : /^S\d$/.test(s2.key) ? 'the season Finals (the World Championship of its day)' : 'every Major and the World Championship'}. Pick one to simulate it again.`,
            tiles: comps.filter((c) => c.season === key).map((c, i) => ct(c, { big: i === 0 })) }; } },
      teams: { label: 'Teams', icon: '#', c: '#38bdf8', fig: HUB_CUP, eyebrow: seasonLabel(se) + ' rosters', title: 'Teams <em>&amp; rankings</em>',
        text: 'Every roster and rating, ranked. Open a team to see its players, edit it, or build your own.',
        art: `<div class="hub-art-flags">${rankedTeams().slice(0, 12).map((t) => badge(t, 'md')).join('')}</div>`, head: 'Rankings by region', tool: seasonSeg(),
        tiles: () => [{ t: 'All teams', s: `${rankedTeams().length} teams · ${seasonLabel(se)}`, m: 'ALL', c: '#38bdf8', a: 'hub-teams', v: 'all', big: true, art: strip(rankedTeams()) }]
          .concat(Object.entries(REGIONS).map(([k, v]) => ({ t: v, s: `${regionCounts[k] || 0} teams`, m: k, c: REGION_COLORS[k], a: 'hub-teams', v: k }))) },
      settings: { label: 'Settings', icon: '⚙', c: '#94a3b8', fig: HUB_CAR, eyebrow: 'Options & help', title: 'Settings <em>&amp; help</em>',
        text: 'Simulation speed and style, sound effects, intro music and background music, light or dark theme. Plus how the simulator works and where the data comes from.',
        art: `<div class="hub-art-modes"><span>Speed</span><span>Sound</span><span>Music</span><span>Theme</span></div>`, head: 'Options, help and credits',
        tiles: () => [
          { t: 'Settings', s: 'Speed, simulation style, sound, music and theme.', m: 'OPT', c: '#64748b', a: 'open-settings', v: '', big: true },
          { t: 'Car decals', s: '1,500 looks for the cars. Automatic, or pick your own.', m: 'CAR', c: '#ec4899', a: 'decals', v: '' },
          { t: 'Sound effects', s: window.RLSfx && window.RLSfx.on ? 'On · click to mute' : 'Off · click to turn on', m: window.RLSfx && window.RLSfx.on ? 'ON' : 'OFF', c: '#0ea5e9', a: 'sfx-toggle', v: '' },
          { t: 'How it works', s: 'Ratings, formats and how series are simulated.', m: '?', c: '#6366f1', a: 'open-guide', v: '' },
          { t: 'Data: Liquipedia', s: 'Rosters and event data (CC-BY-SA 3.0).', m: 'LP', c: '#475569', href: 'https://liquipedia.net/rocketleague/Main_Page' },
          { t: 'Flags: Twemoji', s: 'Flag images (CC-BY 4.0).', m: 'FL', c: '#475569', href: 'https://github.com/jdecked/twemoji' },
        ] },
      more: { label: 'More modes', icon: '+', c: '#8b5cf6', fig: HUB_CAR, eyebrow: 'Simulators', title: 'More <em>modes</em>',
        text: 'Build your own tournament, play one series, run a knockout with every club there is or a full league season.',
        art: `<div class="hub-art-modes"><span>Bracket</span><span>Bo7</span><span>All</span><span>League</span></div>`, head: 'Simulators and help',
        tiles: () => [
          { t: 'Custom tournament', s: 'Build the field and control the format.', m: 'CT', c: '#2f8cff', a: 'nav', v: 'setup', big: true },
          { t: 'Custom match', s: 'Play one series between any two teams.', m: 'Bo7', c: '#ff8a1f', a: 'custom-match', v: '' },
          { t: 'All-teams knockout', s: 'Every current team, former club and sports club in one bracket.', m: 'ALL', c: '#8b5cf6', a: 'mega', v: '' },
          { t: 'Build a league', s: 'Pick a field and play a full round-robin season.', m: 'LG', c: '#14b8a6', a: 'build-league', v: '' },
          { t: 'Career mode', s: 'Seasons, transfers, Majors and Worlds.', m: 'GM', c: '#d4a017', a: 'nav', v: 'career' },
          live ? { t: 'Resume tournament', s: `${esc(T.title || E.FORMATS[T.format].name)} · ${played} series played`, m: 'LIVE', c: '#22c55e', a: 'resume', v: '' } : null,
          { t: 'How it works', s: 'About the simulator, ratings and formats.', m: '?', c: '#64748b', a: 'open-guide', v: '' },
          { t: 'Team rankings', s: 'Every team, rated.', m: 'TOP', c: '#60a5fa', a: 'nav', v: 'teams' },
          (() => { const d = dyLoad(), day = d.days[dyToday()]; return { t: 'Daily challenge', s: day && day.champ ? (day.ok ? '🎯 Called today’s champion' : 'Played today · back tomorrow') + (d.streak > 1 ? ` · ${d.streak}-day streak` : '') : 'A new eight-team bracket every day. Pick the champion.', m: 'DAY', c: '#06b6d4', a: 'dy-open', v: '', big: !(day && day.champ) }; })(),
          { t: 'All-star draft', s: DR ? (drMade() >= drTotal() ? 'Draft complete: play the series' : `Draft in progress · pick ${drMade() + 1} of ${drTotal()}`) : 'Draft players from every roster against an AI rival, then play.', m: 'DFT', c: '#f97316', a: 'dr-open', v: '' },
          (() => { const d = hxLoad(); return { t: 'Trophy room', s: d.length ? `${d.length} tournament${d.length === 1 ? '' : 's'} finished · your champions, MVPs and scorers` : 'Every tournament you finish, kept here.', m: '🏆', c: '#eab308', a: 'hx-open', v: '' }; })(),
          (() => { const d = achLoad(), n = ACH.filter((x) => d[x[0]]).length; return { t: 'Achievements', s: `${n} of ${ACH.length} unlocked`, m: '🎖️', c: '#a855f7', a: 'ach-open', v: '' }; })(),
          (() => { const d = pkLoad(); return { t: 'Pick’em record', s: d.played ? `${d.pts} points · ${d.champ} of ${d.played} champions called` : 'Predict champions before a tournament starts.', m: '🎯', c: '#f43f5e', a: 'pk-record', v: '' }; })(),
          { t: 'Data: Liquipedia', s: 'Rosters and event data (CC-BY-SA 3.0).', m: 'LP', c: '#475569', href: 'https://liquipedia.net/rocketleague/Main_Page' },
        ].filter(Boolean) },
    };
    const promos = [
      live ? { t: 'Resume tournament', s: `${esc(T.title || E.FORMATS[T.format].name)} · ${played} series played`, a: 'resume', v: '', art: `<b class="pc-mono">LIVE</b>` }
        : { t: 'New tournament', s: 'Build the field, pick the format and simulate every series. Tournaments are saved on this device.', a: 'nav', v: 'setup', art: `<b class="pc-mono">NEW</b>` },
      ko ? { t: 'Kick-Off · London', s: days > 0 ? `${days} days to go. 24 teams, $300,000.` : '24 teams, $300,000.', a: 'comp', v: 'k27', art: `<div class="pc-badges">${koTeams.slice(0, 6).map((t) => badge(t, 'md')).join('')}</div>` } : null,
      HAS27 ? { t: 'Europe Kick-Off Open', s: 'Live · playoffs 20–22 Nov · the last Kick-Off spot.', a: 'comp', v: 'ko-EU', art: `<b class="pc-mono">EU</b>` } : null,
      { t: 'World Champions', s: `${esc(DATA.events[0].winner)} won Worlds 2026 in Fort Worth.`, a: 'comp', v: 'worlds', art: `<div class="pc-badges">${worlds.slice(0, 6).map((t) => badge(t, 'md')).join('')}</div>` },
      { t: has ? 'Your career' : 'Career mode', s: cs ? `${esc(cs.team.name)} · ${esc(cs.step)}` : 'Run an RLCS organisation through Opens, Majors and Worlds.', a: has ? 'nav' : 'home-career-new', v: has ? 'career' : '', art: cs && cs.team ? `<div class="pc-badges one">${badge(cs.team, 'xl')}</div>` : `<b class="pc-mono">GM</b>` },
    ].filter(Boolean);
    return { TABS, promos, comps, ct, x: { T, live, played, has, cs, nSaves, ko, koTeams, days, worlds, regionCounts, nat, natTeams, se } };
  }

  /** One menu tile (FIFA-style: italic title, a big mono watermark, optional event art). */
  function menuTile(x, i) {
    const art = x.th && x.th.art ? `background-image:linear-gradient(180deg, rgba(5,8,22,.05) 25%, rgba(5,8,22,.88)),url(${x.th.art})` : '';
    const attrs = x.href ? `href="${x.href}" target="_blank" rel="noopener"` : `type="button" data-action="${x.a}" data-v="${esc(x.v || '')}"${x.dis ? ' disabled' : ''}`;
    const tag = x.href ? 'a' : 'button';
    return `<${tag} class="mt${x.big ? ' big' : ''}${art ? ' has-art' : ''}${x.more ? ' more' : ''}" ${attrs} style="--c:${x.c || '#2f8cff'};--i:${i};${art}">
      <i class="mt-mono" aria-hidden="true">${esc(x.m || '')}</i>${x.art || ''}
      <span class="mt-txt"><b>${esc(x.t).replace(/&amp;(amp;)?/g, '&amp;')}</b>${x.s ? `<small>${x.s}</small>` : ''}</span>${x.more ? '<span class="mt-go" aria-hidden="true">›</span>' : ''}</${tag}>`;
  }

  /** Tiles under headings ("Featured", "Regional Opens"…) when a sub-menu holds several kinds of thing. */
  function hubSections(tiles, sections) {
    if (!tiles.length) return '<div class="hub-grid"><p class="hub-empty">Nothing here yet.</p></div>';
    if (!sections) return `<div class="hub-grid">${tiles.map(menuTile).join('')}</div>`;
    const order = [], by = {};
    tiles.forEach((x) => { const g = x.big || x.feat ? 'Featured' : hubGroupOf(x); if (!by[g]) { by[g] = []; order.push(g); } by[g].push(x); });
    if (order.length < 2) return `<div class="hub-grid">${tiles.map(menuTile).join('')}</div>`;
    let i = 0;
    return order.map((g) => `<section class="mg"><h2 class="mg-h">${esc(g)} <span>${by[g].length}</span></h2><div class="hub-grid">${by[g].map((x) => menuTile(x, i++)).join('')}</div></section>`).join('');
  }
  /** A 256teams-style card tile: rounded gradient card, an icon square on the left, title and count beside it. */
  function hxTile(x) {
    const th = x.th, c1 = th ? th.a : x.c || '#2f6fec', c2 = th ? th.b : '#0b1a44';
    const attrs = x.href ? `href="${x.href}" target="_blank" rel="noopener"` : `type="button" data-action="${x.a}" data-v="${esc(x.v || '')}"${x.dis ? ' disabled' : ''}`;
    const tag = x.href ? 'a' : 'button';
    const art = th && th.art ? `;--art:url(${th.art})` : '';
    const mono = String(x.m || ''), ico = x.logo || (x.ic ? window.RLIcon(x.ic) : `<b${mono.length > 4 ? ' class="sm"' : mono.length > 3 ? ' class="md"' : ''}>${esc(mono)}</b>`);
    return `<${tag} class="hx-tile${art ? ' has-art' : ''}${x.big ? ' wide' : ''}" ${attrs} style="--c1:${c1};--c2:${c2}${art}">
      <span class="hx-ico">${ico}</span><span class="hx-tt"><b>${esc(x.t).replace(/&amp;(amp;)?/g, '&amp;')}</b>${x.s ? `<small>${x.s}</small>` : ''}</span></${tag}>`;
  }
  const hxSec = (title, body, tools) => `<section class="hx-sec"><div class="hx-sh"><h2>${title}</h2>${tools || ''}</div>${body}</section>`;

  /* ---------------- the main menu: a game-style title screen ----------------
     A big vertical menu on the left (mouse, touch or arrow keys + Enter), a live preview of the highlighted
     item on the right, status chips at the top and button hints along the bottom. Each item opens the
     existing sub-menu for that section. */
  /** Backdrop photos per menu section ([file, focus]); a sub-menu uses its section's photo. */
  const GM_BG = {
    career: ['img/menu/career.webp', 'center 25%'], continue: ['img/menu/falcons-hype.webp', 'center 30%'],
    rlcs27: ['img/menu/rlcs27.webp', 'center 45%'], rlcs26: ['img/menu/rlcs26.webp', 'center 30%'],
    more: ['img/menu/more.webp', 'center 35%'], side: ['img/menu/side.webp', 'center 35%'],
    regions: ['img/menu/regions.webp', 'center 30%'], nations: ['img/menu/nations.webp', 'center 40%'],
    archive: ['img/menu/archive.webp', 'center 45%'], teams: ['img/menu/teams.webp', 'center 20%'],
    gallery: ['img/menu/gallery.webp', 'center 40%'], freestyle: ['img/menu/gallery.webp', 'center 40%'], teamdecals: ['img/menu/gallery.webp', 'center 40%'], settings: ['img/menu/settings.webp', 'center 45%'],
    // entries inside a sub-menu ("section:value") and deeper pages ("archive:2024") with a photo of their own
    'rlcs26:worlds': ['img/menu/walkout-worlds.webp', 'center 55%'], 'rlcs26:boston': ['img/menu/boston.webp', 'center 35%'], 'rlcs26:paris': ['img/menu/hug.webp', 'center 25%'],
    'archive:2025': ['img/menu/medal-kiss.webp', 'center 30%'], 'archive:2024': ['img/menu/g2-desk.webp', 'center 30%'],
    'archive:2022-23': ['img/menu/spring-major.webp', 'center 35%'], 'archive:2021-22': ['img/menu/walkout-2022.webp', 'center 40%'],
    'regions:EU': ['img/menu/nations.webp', 'center 40%'], 'regions:NA': ['img/menu/g2-stage.webp', 'center 35%'], 'regions:MENA': ['img/menu/falcons-hype.webp', 'center 30%'],
    'teams:EU': ['img/menu/interview.webp', 'center 25%'], 'teams:NA': ['img/menu/spacestation.webp', 'center 30%'], 'teams:MENA': ['img/menu/falcons-hype.webp', 'center 30%'],
  };
  // the older seasons alternate between the classic trophy lift and the classic walkout
  ['SX', 'S9', 'S8', 'S7', 'S6', 'S5', 'S4', 'S3', 'S2', 'S1'].forEach((k, i) => { GM_BG['archive:' + k] = i % 2 ? ['img/menu/walkout-classic.webp', 'center 40%'] : ['img/menu/classic-trophy.webp', 'center 30%']; });
  // the champions' own trophy lifts: Renault Vitality (Season 8), Dignitas (Season 6)
  GM_BG['archive:S8'] = ['img/menu/vitality-trophy.webp', 'center 35%']; GM_BG['archive:S6'] = ['img/menu/dignitas-trophy.webp', 'center 30%'];
  /** Cross-fade the backdrop to a section's photo once it has loaded (a newer request wins). */
  function gmPhoto(root, key) {
    const box = root && root.querySelector('.gm-photos'); if (!box) return;
    const b = GM_BG[key], last = box.lastElementChild;
    if (last && last.dataset.src === (b ? b[0] : '')) return;
    if (!b) { box.querySelectorAll('.gm-photo').forEach((x) => x.classList.remove('show')); return; }
    const d = document.createElement('div'); d.className = 'gm-photo'; d.dataset.src = b[0];
    d.style.backgroundImage = `url(${b[0]})`; d.style.backgroundPosition = b[1];
    box.appendChild(d);
    const img = new Image();
    img.onload = () => {
      if (box.lastElementChild !== d) { d.remove(); return; }
      requestAnimationFrame(() => d.classList.add('show'));
      setTimeout(() => { if (d.isConnected) while (d.previousElementSibling) d.previousElementSibling.remove(); }, 700); // only the older photos under it
    };
    img.src = b[0];
  }
  /** the small version of a backdrop, for the phone layout's photo tiles */
  // absolute addresses: a url() held in a CSS variable resolves against the stylesheet, not the page
  const gmAbs = (src) => { try { return new URL(src, document.baseURI).href; } catch (e) { return src; } };
  const gmThumb = (key) => (GM_BG[key] ? gmAbs(GM_BG[key][0].replace('img/menu/', 'img/menu/t/')) : null);
  let gmPreloaded = false;
  function gmPreload() {
    if (gmPreloaded || !matchMedia('(hover: hover)').matches) return; gmPreloaded = true;
    const go = () => [...new Set(Object.keys(GM_BG).filter((k) => !k.includes(':')).map((k) => GM_BG[k][0]))].forEach((src) => { const i = new Image(); i.src = src; });
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 3000 }); else setTimeout(go, 1500);
  }
  let gmItems = [], gmKey = '';
  /** the highlighted item of the menu on screen: the main menu's, or one per sub-menu */
  const gmGet = () => (gmKey ? (state.ui.gmSel || {})[gmKey] : state.ui.menuSel);
  const gmSet = (k) => { if (gmKey) (state.ui.gmSel = state.ui.gmSel || {})[gmKey] = k; else state.ui.menuSel = k; };
  function gmSelect(k, sound) {
    const it = gmItems.find((x) => x.k === k); if (!it) return;
    const was = gmGet(); gmSet(k);
    const root = app.querySelector('.gm'); if (!root) return;
    root.querySelectorAll('.gm-item').forEach((b) => { const on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'true' : 'false'); });
    root.style.setProperty('--gc', it.c);
    gmPhoto(root, it.bg || k);
    const pv = root.querySelector('.gm-prev');
    if (pv && (was !== k || !pv.dataset.k)) { pv.dataset.k = k; pv.innerHTML = it.prev(); pv.classList.remove('in'); void pv.offsetWidth; pv.classList.add('in'); if (it.after) it.after(pv); }
    const wm = root.querySelector('.gm-wm'); if (wm && !gmKey) wm.textContent = it.wm || it.t;
    if (sound && was !== k && window.RLSfx && window.RLSfx.on) window.RLSfx.play('hover');
  }
  function gmOpen(k) {
    const it = gmItems.find((x) => x.k === k); if (!it || it.dis) return;
    const b = app.querySelector(`.gm-item[data-k="${CSS.escape(k)}"]`); if (b) b.click();
  }
  function renderMenu() {
    const { TABS, comps, x: M } = hubModel();
    const { T, live, played, has, cs, ko, koTeams, days, worlds, nat } = M;
    const ic = (n) => window.RLIcon(n);
    const tabPrev = (key, extra) => () => { const F = TABS[key]; const tiles = F.tiles().filter((x) => !x.dis).slice(0, 4);
      return `<div class="gm-p-head"><span class="gm-p-eye">${F.eyebrow || ''}</span><h2>${F.title}</h2><p>${F.text}</p></div>
        ${extra ? extra() : `<div class="gm-p-art">${F.art || ''}</div>`}
        <div class="gm-p-tiles">${tiles.map((x) => `<${x.href ? 'a' : 'button'} class="gm-pt" ${x.href ? `href="${x.href}" target="_blank" rel="noopener"` : `type="button" data-action="${x.a}" data-v="${esc(x.v || '')}"`} style="--c:${x.c || '#2f8cff'}"><i>${x.ic ? ic(x.ic) : esc(String(x.m || '').slice(0, 4))}</i><b>${esc(x.t).replace(/&amp;(amp;)?/g, '&amp;')}</b></${x.href ? 'a' : 'button'}>`).join('')}</div>`; };
    const oddsPrev = (id, label) => () => `<div class="gm-p-odds"><div class="gm-p-odds-h"><b>${ic('target')} Who will win the ${esc(label)}?</b><button class="gm-mini" data-action="comp-odds" data-v="${id}">Full odds ${ic('right')}</button></div><div class="wo-q gm-q" data-wo="${id}"></div></div>`;
    const oddsAfter = (pv) => { const q = pv.querySelector('.gm-q'); if (!q) return; const c = competitions().find((x) => x.id === q.dataset.wo); if (!c) return; const keep = state.setup; presetSetup(c); const cfg = JSON.parse(JSON.stringify(state.setup)); state.setup = keep; quickOdds(q, 'home:' + c.id, cfg, { top: 4, n: 150 }); };
    const items = [];
    if (has || live) items.push({ k: 'continue', t: 'Continue', wm: 'Continue', c: '#22c55e', a: has ? 'nav' : 'resume', v: has ? 'career' : '',
      s: has ? `${esc(cs.team.name)} · ${esc(cs.lg || 'RLCS')} ${cs.season}` : esc(T.title || 'Tournament') + ` · ${played} series`,
      prev: () => `<div class="gm-p-head"><span class="gm-p-eye">${has ? 'Your career' : 'Tournament in progress'}</span><h2>${has ? esc(cs.team.name) : esc(T.title || 'Tournament')}</h2><p>${has ? `${esc(cs.lg || 'RLCS')} ${cs.season} · ${esc(cs.step)}` : `${played} series played · saved on this device`}</p></div>
        <div class="gm-p-cont">${has && cs.team.id ? badge(cs.team, 'xl') : `<span class="gm-big-ic">${ic('play')}</span>`}${has && cs.steps ? `<div class="gm-prog"><small>Season progress</small><i><em style="width:${Math.round(100 * cs.stepNo / Math.max(1, cs.steps - 1))}%"></em></i><b>${Math.round(100 * cs.stepNo / Math.max(1, cs.steps - 1))}%</b></div>` : ''}</div>
        <div class="gm-p-tiles">${live && has ? `<button class="gm-pt" data-action="resume" style="--c:#22c55e"><i>${ic('play')}</i><b>Resume tournament</b></button>` : ''}<button class="gm-pt" data-action="career-saves" style="--c:#a78bfa"><i>${ic('save')}</i><b>Career saves</b></button></div>` });
    const ways = () => `<div class="gm-ways">${[['eye', '#22c55e', 'Just watch', 'Follow the real season as a neutral viewer.', 'home-career-new'], ['office', '#f59e0b', 'Run a club', 'Transfers, contracts, tactics and a board.', 'home-career-new'], ['person', '#8b5cf6', 'Be a pro', 'Create a 17-year-old player and rise.', 'home-pro-new']].map(([i, c, t, d, a]) => `<button class="gm-way" type="button" data-action="${a}" style="--wc:${c}"><span>${ic(i)}</span><b>${t}</b><small>${d}</small></button>`).join('')}</div>`;
    items.push({ k: 'career', t: 'Career', id: 'hubTab-career', c: TABS.career.c, a: 'hub-path', v: 'career', s: 'Manage a club, play as a pro or just watch', badge: window.RLCareer.unread() ? Math.min(99, window.RLCareer.unread()) : 0, prev: tabPrev('career', ways) });
    if (TABS.rlcs27 && HAS27) items.push({ k: 'rlcs27', t: 'RLCS 2027', c: TABS.rlcs27.c, a: 'hub-path', v: 'rlcs27', s: ko ? `London Kick-Off${days > 0 ? ' · ' + days + ' days' : ' · now'}` : 'The current season', tag: 'Live', prev: tabPrev('rlcs27', ko ? oddsPrev('k27', 'Kick-Off') : null), after: ko ? oddsAfter : null });
    items.push({ k: 'rlcs26', t: 'RLCS 2026', c: TABS.rlcs26.c, a: 'hub-path', v: 'rlcs26', s: 'Worlds, Majors and every Open', prev: tabPrev('rlcs26', oddsPrev('worlds', 'World Championship')), after: oddsAfter });
    items.push({ k: 'more', t: 'Quick play', wm: 'Play', c: TABS.more.c, a: 'hub-path', v: 'more', s: 'Custom events, all-teams knockout, daily challenge', prev: tabPrev('more') });
    items.push({ k: 'side', t: '1v1 & 2v2', wm: '1v1 2v2', c: TABS.side.c, a: 'hub-path', v: 'side', s: 'Solo and duo championships', prev: tabPrev('side') });
    if (window.RLFree) items.push({ k: 'freestyle', t: 'Freestyle', wm: 'Freestyle', c: '#a78bfa', a: 'nav', v: 'freestyle', s: 'Only the best goal counts',
      prev: () => `<div class="gm-p-head"><span class="gm-p-eye">One car, one ball</span><h2>Freestyle <em>tournaments</em></h2><p>Flip resets, ceiling shots, mustys: two freestylers, five judges, and the better goal goes through. Watch, or choose every trick yourself.</p></div><div class="gal-more"><button class="btn sm primary" data-action="nav" data-v="freestyle">Open Freestyle</button></div>` });
    items.push({ k: 'regions', t: 'Regions', c: TABS.regions.c, a: 'hub-path', v: 'regions', s: 'A league season in every region', prev: tabPrev('regions') });
    if (nat.length) items.push({ k: 'nations', t: 'Nations', c: TABS.nations.c, a: 'hub-path', v: 'nations', s: 'National-team cups', prev: tabPrev('nations') });
    if (HIST.length) items.push({ k: 'archive', t: 'Archive', c: TABS.archive.c, a: 'hub-path', v: 'archive', s: 'Replay Season 1 to 2025', prev: tabPrev('archive') });
    items.push({ k: 'teams', t: 'Teams', c: TABS.teams.c, a: 'hub-path', v: 'teams', s: 'Rosters, ratings and rankings', prev: tabPrev('teams') });
    items.push({ k: 'gallery', t: 'Theme gallery', wm: 'Themes', c: '#f472b6', a: 'nav', v: 'gallery', s: '1,066 themes, intros and music',
      prev: () => `<div class="gm-p-head"><span class="gm-p-eye">Host cities and events</span><h2>Theme <em>gallery</em></h2><p>Every host city and event has its own colours, pattern, intro and music. Watch any intro or listen to its theme.</p></div>${galStrip()}` });
    if (window.RLDecals) items.push({ k: 'teamdecals', t: 'Decal gallery', wm: 'Decals', c: '#22d3ee', a: 'nav', v: 'teamdecals', s: 'Team, colour-changing, fixed-colour and host city decals',
      prev: () => `<div class="gm-p-head"><span class="gm-p-eye">Cars</span><h2>Decal <em>gallery</em></h2><p>Three team decals for every club, 850 decals that take the colours of the match, 650 that always look the same, and one for each of the 1,000 host cities.</p></div><div class="gal-more"><button class="btn sm primary" data-action="nav" data-v="teamdecals">Open the gallery</button></div>` });
    items.push({ k: 'settings', t: 'Settings', c: TABS.settings.c, a: 'hub-path', v: 'settings', s: 'Speed, sound, music, help', prev: tabPrev('settings') });
    gmItems = items; gmKey = '';
    let sel = state.ui.menuSel; if (!items.some((x) => x.k === sel)) sel = items[0].k;
    const cur = items.find((x) => x.k === sel);
    // status chips: what you have collected so far
    const trophies = hxLoad().length, ad = achLoad(), achN = ACH.filter((x) => ad[x[0]]).length, dy = dyLoad();
    const chip = (i, b, l, a, v) => `<button class="gm-chip" data-action="${a}" data-v="${v || ''}"><span>${i}</span><b>${b}</b><small>${l}</small></button>`;
    const tick = [HAS27 ? `RLCS 2027 · London Kick-Off ${days > 0 ? 'in ' + days + ' days' : 'is live'}` : 'RLCS 2026', `World champions: ${DATA.events[0].winner}`, 'New: title odds for every event', `${rankedTeams().length} teams · 7 regions`, '1,000 host cities', 'Career: Last Chance Qualifier and Club Championship formats'];
    const menu = items.map((x, i) => `<button class="gm-item${x.k === sel ? ' on' : ''}" type="button" data-k="${x.k}" data-action="${x.a}" data-v="${esc(x.v || '')}"${x.id ? ` id="${x.id}"` : ''} style="--ic:${x.c};--i:${i}${gmThumb(x.k) ? `;--bgimg:url(${gmThumb(x.k)})` : ''}" aria-current="${x.k === sel}"><span class="gm-item-t">${esc(x.t)}${x.tag ? `<em>${x.tag}</em>` : ''}${x.badge ? `<i class="hx-badge">${x.badge}</i>` : ''}</span><small>${x.s}</small></button>`).join('');
    app.innerHTML = `<div class="home gm" style="--gc:${cur.c}">
      <div class="gm-bg" aria-hidden="true"><div class="gm-photos"></div><i class="gm-shade"></i><i class="gm-glow"></i><i class="gm-lines"></i><span class="gm-wm">${esc(cur.wm || cur.t)}</span></div>
      <header class="gm-top">
        <div class="gm-logo"><span class="brand-mark">RL</span><span><b>Esports</b><strong>Simulator</strong></span></div>
        <div class="gm-chips">${chip('🏆', trophies, 'Trophies', 'hx-open')}${chip('🎖️', achN + '/' + ACH.length, 'Achievements', 'ach-open')}${chip('🔥', dy.streak || 0, 'Daily streak', 'dy-open')}</div>
        <div class="gm-icons"><button class="gm-ib" data-action="jump" title="Quick jump (Ctrl+K)" aria-label="Quick jump">${ic('search')}</button><button class="gm-ib" data-action="open-guide" title="How it works" aria-label="How it works">?</button><button class="gm-ib hub-sfx" data-action="sfx-toggle" title="Sound effects" aria-label="Sound effects">${ic(window.RLSfx && !window.RLSfx.on ? 'mute' : 'sound')}</button><button class="gm-ib" data-action="open-settings" title="Settings" aria-label="Settings">${ic('gear')}</button></div>
      </header>
      <main class="gm-main">
        <nav class="gm-menu" aria-label="Main menu">${menu}</nav>
      </main>
      <footer class="gm-foot">
        <div class="gm-hints"><span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span><span><kbd>Enter</kbd> Select</span><span><kbd>Esc</kbd> Back</span><span><kbd>Ctrl</kbd><kbd>K</kbd> Search</span></div>
        <div class="gm-tick" aria-hidden="true"><div>${[0, 1].map(() => `<span>${tick.map((x) => esc(x)).join('<i>◆</i>')}<i>◆</i></span>`).join('')}</div></div>
        <p class="gm-cred">Unofficial fan simulator · Data: <a href="https://liquipedia.net/rocketleague/Main_Page" target="_blank" rel="noopener">Liquipedia</a> (CC-BY-SA 3.0) · Flags: <a href="https://github.com/jdecked/twemoji" target="_blank" rel="noopener">Twemoji</a> (CC-BY 4.0) · ${esc(dataStamp())}</p>
      </footer></div>`;
    const root = app.querySelector('.gm');
    gmPhoto(root, sel); gmPreload();
    root.querySelectorAll('.gm-item').forEach((b) => { b.addEventListener('mouseenter', () => { if (matchMedia('(hover: hover)').matches) gmSelect(b.dataset.k, true); }); b.addEventListener('focus', () => gmSelect(b.dataset.k, true)); });
  }
  /* ---- sub-menus in the same title-screen look: the section's entries on the left, a preview on the right ---- */
  function gmCompPrev(id) {
    const c = competitions().find((x) => x.id === id); if (!c) return '';
    const th = themeOf(c.theme), se = c.season || '2026', ic = (n) => window.RLIcon(n);
    const ids = fillTo(c.teams(), c.size, c.region ? rankedTeams(se).filter((t) => t.region === c.region).concat(rankedTeams(se)) : rankedTeams(se));
    const teams = ids.map(getTeam).filter(Boolean).sort((a, b) => b.ovr - a.ovr);
    const eye = c.info27 ? `${c.info27.where} · ${c.info27.status}` : c.info ? `Real result · won by ${c.info.winner}` : seasonLabel(se);
    return `${th && th.art ? `<div class="gm-p-ban" style="background-image:linear-gradient(180deg, transparent 30%, rgba(6,9,26,.9)),url(${th.art});background-position:${th.pos || 'center'}"></div>` : ''}
      <div class="gm-p-head"><span class="gm-p-eye">${esc(eye)}</span><h2>${esc(c.name)}</h2><p>${esc(c.fmtText || '')}</p></div>
      <div class="gm-field"><small>Field · ${teams.length} ${c.nations ? 'nations' : 'teams'}</small><div>${teams.slice(0, 12).map((t) => `<span title="${esc(t.name)}">${badge(t, 'sm')}<b>${esc(t.tag || t.name)}</b><i>${t.ovr}</i></span>`).join('')}${teams.length > 12 ? `<em>+${teams.length - 12}</em>` : ''}</div></div>
      <div class="gm-p-odds"><div class="gm-p-odds-h"><b>${ic('target')} Favourites</b><button class="gm-mini" data-action="comp-odds" data-v="${esc(id)}">Full odds ${ic('right')}</button></div><div class="wo-q gm-q" data-wo="${esc(id)}"></div></div>
      <div class="gm-acts"><button class="gm-btn pri" data-action="comp-start" data-v="${esc(id)}">${ic('play')} Start tournament</button><button class="gm-btn" data-action="comp-customise" data-v="${esc(id)}">Customise</button><button class="gm-btn" data-action="comp" data-v="${esc(id)}">Field &amp; details</button></div>`;
  }
  function gmCompAfter(pv) {
    const q = pv.querySelector('.gm-q'); if (!q) return;
    const k = pv.dataset.k;
    setTimeout(() => { // only once the highlight has rested on it, so scrolling through a list stays light
      if (!q.isConnected || pv.dataset.k !== k) return;
      const c = competitions().find((x) => x.id === q.dataset.wo); if (!c) return;
      const keep = state.setup; presetSetup(c); const cfg = JSON.parse(JSON.stringify(state.setup)); state.setup = keep;
      quickOdds(q, 'home:' + c.id, cfg, { top: 4, n: c.size > 24 ? 80 : 150 });
    }, 260);
  }
  /** the panel beside (on a phone: under) a short sub-menu: who is good at this right now */
  const HUB_MORE = {
    side: () => { const se = SEASON_KEYS[0], top = (n) => [].concat(...SIDE_REGIONS.map((r) => sideField(n, r, se))).map(sideTeam).filter(Boolean).sort((a, b) => b.ovr - a.ovr).slice(0, 6);
      const open = (n) => { const S = sideStore(se, n); return `<div class="gx-opens">${SIDE_REGIONS.map((r) => { const w = S[r] && sideTeam(S[r]); return `<span class="${w ? 'ok' : ''}"><small>${r}</small><b>${w ? esc(w.name) : 'Not played'}</b></span>`; }).join('')}</div>`; };
      return [1, 2].map((n) => `<section class="gx"><header><h2>${n === 1 ? 'Best in 1v1' : 'Best duos'}</h2><small>by ${n}v${n} rating</small></header><ol>${top(n).map((t, i) => `<li><em>${i + 1}</em>${badge(t, 'sm')}<span><b>${esc(t.name)}</b><small>${esc(t.club || '')} · ${t.region}</small></span><strong>${t.ovr}</strong></li>`).join('')}</ol><h3>${n}v${n} Opens this season</h3>${open(n)}</section>`).join(''); },
    nations: () => { const c = competitions().filter((x) => x.nations), ids = [...new Set([].concat(...c.map((x) => x.teams())))], l = ids.map(getTeam).filter(Boolean).sort((a, b) => b.ovr - a.ovr), seen = new Set(), u = l.filter((t) => !seen.has(t.name) && seen.add(t.name)).slice(0, 12);
      return `<section class="gx"><header><h2>Strongest nations</h2><small>their three best players</small></header><ol>${u.map((t, i) => `<li><em>${i + 1}</em>${badge(t, 'sm')}<span><b>${esc(t.name)}</b><small>${t.players.slice(0, 3).map((p) => esc(p.name)).join(', ')}</small></span><strong>${t.ovr}</strong></li>`).join('')}</ol></section>`; },
    regions: () => `<section class="gx"><header><h2>Strongest regions</h2><small>average of the eight best teams</small></header><ol>${regionPower().map((x, i) => `<li><em>${i + 1}</em><i class="gx-dot" style="background:${REGION_COLORS[x.k] || '#3b82f6'}"></i><span><b>${esc(REGIONS[x.k])}</b><small>Best team: ${esc(x.best.name)}, ${x.best.ovr}</small></span><strong>${x.v.toFixed(1)}</strong></li>`).join('')}</ol><button class="gm-btn" data-action="rank-open" data-v="regions">Compare the regions ${window.RLIcon('right')}</button></section>`,
    teams: () => `<section class="gx"><header><h2>Best players</h2><small>${esc(seasonLabel(SEASON_KEYS[0]))}</small></header><ol>${rankedPlayers(3, SEASON_KEYS[0]).slice(0, 8).map((x, i) => `<li><em>${i + 1}</em>${badge(x.t, 'sm')}<span><b>${x.p.flag || ''} ${esc(x.p.name)}</b><small>${esc(x.t.name)}</small></span><strong>${x.r}</strong></li>`).join('')}</ol><button class="gm-btn" data-action="rank-open" data-v="players">All players ${window.RLIcon('right')}</button></section>`,
  };
  function renderSub(path) {
    const { TABS, comps } = hubModel();
    const F = TABS[path[0]]; if (!F) { state.ui.homePath = []; renderMenu(); return; }
    const deep = path[1] && F.sub ? F.sub(path[1]) : null;
    const title = deep ? deep.title : F.label, head = deep ? deep.head : F.head || '', tiles = (deep ? deep.tiles : F.tiles()).filter(Boolean);
    const ic = (n) => window.RLIcon(n), col = F.c || '#2f8cff';
    const pageBg = deep && GM_BG[path[0] + ':' + path[1]] ? path[0] + ':' + path[1] : path[0];
    const teamList = (list) => `<div class="gm-tl">${list.slice(0, 8).map((t, i) => `<span><i>${i + 1}</i>${badge(t, 'sm')}<b>${esc(t.name)}</b><em>${t.ovr}</em></span>`).join('')}</div>`;
    const items = tiles.map((x, i) => {
      const k = x.a === 'comp' ? 'c:' + x.v : 'i' + i, nm = esc(x.t).replace(/&amp;(amp;)?/g, '&amp;');
      let prev;
      if (x.a === 'comp' && comps.some((c) => c.id === x.v)) prev = () => gmCompPrev(x.v);
      else prev = () => {
        let extra = '';
        if (x.a === 'hub-open') { const ev = comps.filter((c) => c.season === x.v); extra = `<div class="gm-evl"><small>${ev.length} event${ev.length === 1 ? '' : 's'}</small>${ev.map((c) => `<span style="--c:${(themeOf(c.theme) || {}).a || c.color}"><i>${esc(c.mono || '')}</i>${esc(c.name)}</span>`).join('')}</div>`; }
        else if (x.a === 'region-league') extra = teamList(rankedTeams().filter((t) => t.region === x.v));
        else if (x.a === 'hub-teams') extra = teamList(x.v === 'all' ? rankedTeams() : rankedTeams().filter((t) => t.region === x.v));
        else if (x.art) extra = `<div class="gm-p-art">${x.art}</div>`;
        const tag = x.href ? 'a' : 'button', attrs = x.href ? `href="${x.href}" target="_blank" rel="noopener"` : `type="button" data-action="${x.a}" data-v="${esc(x.v || '')}"${x.dis ? ' disabled' : ''}`;
        return `<div class="gm-p-head"><span class="gm-p-eye">${esc(F.label)}${deep ? ' · ' + esc(title) : ''}</span><h2>${nm}</h2>${x.s ? `<p>${x.s}</p>` : ''}</div>
          <div class="gm-gen" style="--c:${x.c || col}"><span>${x.ic ? ic(x.ic) : esc(String(x.m || '').slice(0, 5))}</span></div>${extra}
          <div class="gm-acts"><${tag} class="gm-btn pri" ${attrs}>${x.more ? 'Open' : x.href ? 'Visit' : 'Select'} ${ic('right')}</${tag}></div>`;
      };
      const own = path[0] + ':' + x.v;
      return { k, own: GM_BG[own] ? own : null, bg: GM_BG[own] ? own : pageBg, t: x.t, s: x.s || '', c: (x.th && x.th.a) || x.c || col, a: x.a, v: x.v, href: x.href, dis: x.dis, g: F.sections && !deep ? (x.big || x.feat ? 'Featured' : hubGroupOf(x)) : null, prev, after: x.a === 'comp' ? gmCompAfter : null };
    });
    gmItems = items; gmKey = path.join('|');
    let sel = gmGet(); if (!items.some((x) => x.k === sel && !x.dis)) sel = (items.find((x) => !x.dis) || items[0] || {}).k;
    if (sel) gmSet(sel);
    const cur = items.find((x) => x.k === sel);
    const crumbs = ['Main menu', F.label].concat(deep ? [deep.title] : []);
    let lastG = null, gi = 0;
    const menu = items.map((x, i) => {
      const grp = x.g && x.g !== lastG ? `<div class="gm-grp">${esc(x.g)}</div>` : ''; if (x.g) lastG = x.g;
      const tag = x.href ? 'a' : 'button', attrs = x.href ? `href="${x.href}" target="_blank" rel="noopener"` : x.dis ? 'type="button" aria-disabled="true"' : `type="button" data-action="${x.a}" data-v="${esc(x.v || '')}"`;
      return `${grp}<${tag} class="gm-item sm${x.k === sel ? ' on' : ''}${x.dis ? ' dis' : ''}" data-k="${esc(x.k)}" ${attrs} style="--ic:${x.c};--i:${Math.min(gi++, 14)}${x.own ? `;--bgimg:url(${gmThumb(x.own)})` : ''}" aria-current="${x.k === sel}"><span class="gm-item-t">${esc(x.t).replace(/&amp;(amp;)?/g, '&amp;')}</span><small>${x.s}</small></${tag}>`;
    }).join('');
    app.innerHTML = `<div class="home gm gm-in" style="--gc:${cur ? cur.c : col}${GM_BG[pageBg] ? `;--hero:url(${gmAbs(GM_BG[pageBg][0])})` : ''}">
      <div class="gm-bg" aria-hidden="true"><div class="gm-photos"></div><i class="gm-shade"></i><i class="gm-glow"></i><i class="gm-lines"></i><span class="gm-wm">${esc(F.label.replace(/&amp;/g, '&'))}</span></div>
      <header class="gm-top">
        <button class="gm-logo" data-action="hub-crumb" data-v="0" aria-label="Main menu"><span class="brand-mark">RL</span><span><b>Esports</b><strong>Simulator</strong></span></button>
        <nav class="gm-crumbs" aria-label="Where you are">${crumbs.map((c, i) => i < crumbs.length - 1 ? `<button data-action="hub-crumb" data-v="${i}">${esc(c).replace(/&amp;(amp;)?/g, '&amp;')}</button><i>›</i>` : `<b>${esc(c).replace(/&amp;(amp;)?/g, '&amp;')}</b>`).join('')}</nav>
        <div class="gm-icons">${!deep && F.tool ? `<span class="gm-tool">${F.tool}</span>` : ''}<button class="gm-ib" data-action="jump" title="Quick jump (Ctrl+K)" aria-label="Quick jump">${ic('search')}</button><button class="gm-ib hub-sfx" data-action="sfx-toggle" title="Sound effects" aria-label="Sound effects">${ic(window.RLSfx && !window.RLSfx.on ? 'mute' : 'sound')}</button><button class="gm-ib" data-action="open-settings" title="Settings" aria-label="Settings">${ic('gear')}</button></div>
      </header>
      <main class="gm-main">
        <div class="gm-side"><div class="gm-sub-h"><button class="gm-back" data-action="hub-back">${ic('left')} Back <kbd>Esc</kbd></button><h1>${esc(title).replace(/&amp;(amp;)?/g, '&amp;')}</h1>${head ? `<p>${head}</p>` : ''}</div>
          <nav class="gm-menu gm-list" aria-label="${esc(title)}">${menu || '<p class="gm-empty">Nothing here yet.</p>'}</nav></div>${!deep && HUB_MORE[path[0]] ? `<div class="gm-extra">${HUB_MORE[path[0]]()}</div>` : ''}
      </main>
      <footer class="gm-foot"><div class="gm-hints"><span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span><span><kbd>Enter</kbd> Select</span><span><kbd>Esc</kbd> Back</span><span><kbd>Ctrl</kbd><kbd>K</kbd> Search</span></div><p class="gm-cred">Data: <a href="https://liquipedia.net/rocketleague/Main_Page" target="_blank" rel="noopener">Liquipedia</a> (CC-BY-SA 3.0) · Flags: <a href="https://github.com/jdecked/twemoji" target="_blank" rel="noopener">Twemoji</a> (CC-BY 4.0)</p></footer></div>`;
    const root = app.querySelector('.gm');
    gmPhoto(root, cur ? cur.bg : pageBg);
    root.querySelectorAll('.gm-item').forEach((b) => { b.addEventListener('mouseenter', () => { if (matchMedia('(hover: hover)').matches) gmSelect(b.dataset.k, true); }); b.addEventListener('focus', () => gmSelect(b.dataset.k, true)); });
    const on = root.querySelector('.gm-item.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
  // main menu keys: arrows move the highlight, Enter opens it
  document.addEventListener('keydown', (ev) => {
    if (state.view !== 'home' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (!app.querySelector('.gm') || document.querySelector('.modal-backdrop, .cut')) return;
    const t = ev.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    const i = gmItems.findIndex((x) => x.k === gmGet());
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      const n = gmItems[(Math.max(0, i) + (ev.key === 'ArrowDown' ? 1 : gmItems.length - 1)) % gmItems.length];
      const b = app.querySelector(`.gm-item[data-k="${CSS.escape(n.k)}"]`); if (b) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); } else gmSelect(n.k, true);
    } else if (ev.key === 'Enter' && !(t && t.closest && t.closest('button, a') && !t.classList.contains('gm-item'))) {
      ev.preventDefault(); gmOpen(gmGet() || (gmItems[0] && gmItems[0].k));
    }
  });
  function renderHome() {
    const { TABS, comps, ct, x: M } = hubModel();
    const q = (state.ui.compQuery || '').toLowerCase();
    const tabs = hubTabsOn();
    let path = hubPath().slice();
    if (path[0] && !tabs.includes(path[0])) path = [];
    clearInterval(hubTimer);
    if (!path.length) { renderMenu(); return; }
    renderSub(path); return;
    const ic = (n) => window.RLIcon(n);
    const pill = (label, act, v, on, id) => `<button class="hx-pill${on ? ' on' : ''}"${id ? ` id="${id}"` : ''} data-action="${act}" data-v="${v}">${label}${v === 'career' && window.RLCareer.unread() ? `<i class="hx-badge" title="Unread career news">${Math.min(99, window.RLCareer.unread())}</i>` : ''}</button>`;
    const top = `<header class="hx-top">
        <button class="hx-brand" data-action="hub-crumb" data-v="0" aria-label="RL Esports Simulator: main menu"><span class="brand-mark">RL</span><span class="brand-text"><strong>ESPORTS</strong><small>SIMULATOR</small></span></button>
        <div class="hx-icons">
          <button class="hx-ib" data-action="jump" title="Quick jump (Ctrl+K)" aria-label="Quick jump">${ic('search')}</button>
          <button class="hx-ib" data-action="open-guide" title="How it works" aria-label="How it works">?</button>
          <button class="hx-ib hub-sfx" data-action="sfx-toggle" title="Sound effects" aria-label="Sound effects">${ic(window.RLSfx && !window.RLSfx.on ? 'mute' : 'sound')}</button>
          <button class="hx-ib" data-action="nav" data-v="teams" title="Team rankings" aria-label="Team rankings">${ic('trophy')}</button>
          <button class="hx-ib" data-action="open-settings" title="Settings" aria-label="Settings">${ic('gear')}</button>
        </div>
      </header>
      <nav class="hx-pills" aria-label="Main">${pill('Simulators', 'hub-crumb', '0', !path.length)}${pill('Career', 'hub-tab', 'career', path[0] === 'career', 'hubTab-career')}${pill('Teams', 'nav', 'teams', false)}</nav>`;
    const foot = `<footer class="hx-foot"><div><b>RL Esports Simulator</b><p>An unofficial Rocket League esports simulator built for entertainment.</p></div>
      <p class="hx-credits">Data: <a href="https://liquipedia.net/rocketleague/Main_Page" target="_blank" rel="noopener">Liquipedia</a> (CC-BY-SA 3.0) · Flags: <a href="https://github.com/jdecked/twemoji" target="_blank" rel="noopener">Twemoji</a> (CC-BY 4.0)<br>${esc(dataStamp())}</p></footer>`;
    let body;
    if (path.length) {
      // a sub-menu (Career, an archive season…) in the same page style
      const F = TABS[path[0]];
      const deep = path[1] && F.sub ? F.sub(path[1]) : null;
      const title = deep ? deep.title : F.label, head = deep ? deep.head : F.head || '', tiles = deep ? deep.tiles : F.tiles();
      const crumbs = deep ? ['Home', F.label, deep.title] : ['Home', F.label];
      body = `<div class="hx-subhead"><div><span class="hx-crumbs">${crumbs.map((c, i) => i < crumbs.length - 1 ? `<button data-action="hub-crumb" data-v="${i}">${esc(c)}</button>` : `<b>${esc(c)}</b>`).join('<i>›</i>')}</span><h1>${esc(title)}</h1>${head ? `<p>${head}</p>` : ''}</div>
        <div class="hx-subr">${!deep && F.tool ? F.tool : ''}<button class="hx-btn" data-action="hub-back">${ic('left')} Back</button></div></div>
        <div class="hx-grid">${tiles.length ? tiles.map(hxTile).join('') : '<p class="hx-empty">Nothing here yet.</p>'}</div>`;
    } else {
      const { T, live, played, has, cs, nSaves, ko, koTeams, days, worlds, regionCounts, nat, se } = M;
      // resume bar
      const resume = live ? { t: 'Resume tournament', s: `${esc(T.title || E.FORMATS[T.format].name)} · ${played} series played. Saved on this device.`, a: 'resume', v: '' }
        : has ? { t: 'Continue your career', s: `${esc(cs.team.name)} · ${esc(cs.lg || 'RLCS')} ${cs.season} · ${esc(cs.step)}`, a: 'nav', v: 'career' }
        : { t: 'Resume tournaments', s: 'Tournaments and careers you start are saved on this device.', a: 'career-saves', v: '', dis: !nSaves };
      const resumeBar = `<div class="hx-resume"><div><b>${resume.t}</b><small>${resume.s}</small></div><button class="hx-btn" data-action="${resume.a}" data-v="${resume.v}"${resume.dis ? ' disabled' : ''}>${live || has ? 'Open' : 'View'} ${ic('right')}</button></div>`;
      // your club and career
      const card = (o) => `<button class="hx-card ${o.k}" type="button" data-action="${o.a}" data-v="${o.v || ''}">${o.tag ? `<span class="hx-tag">${o.tag}</span>` : ''}${o.art ? `<span class="hx-card-art">${o.art}</span>` : ''}<span class="hx-card-txt"><b>${o.t}</b><small>${o.s}</small></span><span class="hx-card-go">${ic('right')}</span></button>`;
      const cards = [
        has ? { k: 'k1', t: 'Continue career', s: `${esc(cs.team.name)} · ${esc(cs.lg || 'RLCS')} ${cs.season} · ${esc(cs.step)}`, a: 'nav', v: 'career', art: cs.team.id ? badge(cs.team, 'xl') : `<i class="hx-big-ic">${ic('eye')}</i>` }
          : { k: 'k1', t: 'Follow a season', s: 'Watch every Open, Major and Worlds as a neutral viewer, with news and social reactions.', a: 'home-career-new', art: `<i class="hx-big-ic">${ic('eye')}</i>` },
        { k: 'k2', t: 'Player Career', s: 'Create your own pro, earn a starting spot and build a whole career.', a: 'home-pro-new', tag: 'New' },
        { k: 'k3', t: 'Club Manager Career', s: 'Run an RLCS organisation: transfers, contracts, tactics, Majors and Worlds.', a: 'home-career-new', tag: has ? 'New save' : '' },
      ];
      const bar = (o) => `<div class="hx-prog"><span class="hx-prog-ic">${o.ic}</span><div class="hx-prog-b"><div class="hx-prog-h"><b>${o.t}</b><span>${o.r}</span></div><small>${o.s}</small><i><em style="width:${Math.max(2, Math.min(100, o.p))}%"></em></i></div></div>`;
      const kStart = new Date('2026-09-15T00:00:00Z'), kDay = new Date('2026-12-09T00:00:00Z');
      const kp = Math.round(100 * (Date.now() - kStart) / (kDay - kStart));
      const progs = [
        ko ? bar({ ic: ic('calendar'), t: 'RLCS 2027 Kick-Off', r: days > 0 ? `${days} days to go` : 'Underway', s: 'Copper Box Arena, London · 9–13 Dec', p: days > 0 ? kp : 100 })
          : bar({ ic: ic('trophy'), t: 'World Champions', r: esc(DATA.events[0].winner), s: 'RLCS 2026 · Fort Worth', p: 100 }),
        has && cs.steps ? bar({ ic: ic('play'), t: `Career · ${esc(cs.lg || 'RLCS')} ${cs.season}`, r: `${Math.round(100 * cs.stepNo / (cs.steps - 1))}% done`, s: esc(cs.step), p: 100 * cs.stepNo / (cs.steps - 1) })
          : live ? bar({ ic: ic('play'), t: esc(T.title || 'Tournament'), r: `${played} series`, s: 'Tournament in progress', p: 50 })
          : bar({ ic: ic('users'), t: 'Rosters', r: `${rankedTeams().length} teams`, s: `${esc(seasonLabel(se))} · every region`, p: 100 }),
      ];
      // featured
      const board = (list) => `<div class="hx-board"><div class="hx-board-h"><span>Kick-Off field</span><span>OVR</span></div><div class="hx-board-g">${list.slice(0, 12).map((t) => `<div class="hx-bc" title="${esc(t.name)}">${badge(t, 'sm')}<b>${esc(t.tag)}</b><i>${t.ovr}</i></div>`).join('')}</div></div>`;
      const fsmall = (id, t, s, extra) => { const c = comps.find((z) => z.id === id); if (!c) return ''; const th = themeOf(c.theme);
        return `<button class="hx-fs${th && th.art ? ' has-art' : ''}" type="button" data-action="comp" data-v="${id}" style="--c1:${th ? th.a : c.color};--c2:${th ? th.b : '#0b1a44'}${th && th.art ? `;--art:url(${th.art})` : ''}"><b>${t}</b><small>${s}</small>${extra || ''}<span class="hx-card-go">${ic('right')}</span></button>`; };
      const wc = comps.find((z) => z.id === 'worlds');
      const featured = ko
        ? `<div class="hx-feat"><button class="hx-fbig" type="button" data-action="comp" data-v="k27"><div class="hx-fbig-t"><h3>London<br><em>Kick-Off</em></h3><small>24 clubs · $300,000</small><span class="hx-chip">${days > 0 ? days + ' days away' : 'Now'}</span></div>${board(koTeams)}</button>
            <div class="hx-fside">${fsmall('worlds', 'Worlds 2026', `20 teams · won by ${esc(DATA.events[0].winner)}`)}${HAS27 && comps.find((z) => z.id === 'ko-EU') ? fsmall('ko-EU', 'Europe Kick-Off Open', 'Live · last Kick-Off spot') : fsmall('paris', 'Paris Major', `won by ${esc(DATA.events[1].winner)}`)}</div></div>`
        : `<div class="hx-feat"><button class="hx-fbig" type="button" data-action="comp" data-v="worlds"><div class="hx-fbig-t"><h3>World<br><em>Championship</em></h3><small>Fort Worth · 20 teams</small><span class="hx-chip">Real 2026 field</span></div>${board(worlds)}</button>
            <div class="hx-fside">${fsmall('paris', 'Paris Major', `won by ${esc(DATA.events[1].winner)}`)}${fsmall('boston', 'Boston Major', `won by ${esc(DATA.events[2].winner)}`)}</div></div>`;
      void wc;
      // who will win: live title odds for the headline event, worked out in the background after the page draws
      const oddsId = ko ? 'k27' : 'worlds', oddsComp = comps.find((z) => z.id === oddsId);
      const oddsBox = oddsComp ? `<div class="wo-box"><div class="wo-txt"><span class="wo-kick">📊 Title odds</span><h3>Every event, simulated before you play it</h3><p>Open any competition and press <b>Who wins this?</b>: the simulator plays it hundreds of times with the real match engine and shows each team’s chance.</p>
          <div class="wo-acts"><button class="hx-btn" data-action="comp-odds" data-v="${oddsId}">${esc(oddsComp.name)} odds ${ic('right')}</button>${oddsId !== 'worlds' && comps.find((z) => z.id === 'worlds') ? `<button class="hx-btn sm" data-action="comp-odds" data-v="worlds">Worlds 2026 odds</button>` : ''}</div></div>
          <div class="wo-live"><div class="wo-live-h"><b>${esc(oddsComp.name)}</b><small>favourites right now</small></div><div class="wo-q" data-wo="${oddsId}"></div></div></div>` : '';
      // competitions
      const groups = [HAS27 ? ['2027', 'RLCS 2027'] : null, ['2026', 'RLCS 2026'], nat.length ? ['nat', 'Nations'] : null].filter(Boolean);
      let g = state.ui.hxComp; if (!groups.some((z) => z[0] === g)) g = groups[0][0];
      const all = !!state.ui.hxAll;
      let list = q ? comps.filter((c) => (c.name + ' ' + c.sub).toLowerCase().includes(q)) : g === 'nat' ? nat : comps.filter((c) => c.season === g && !c.nations);
      const total = list.length; if (!q && !all) list = list.slice(0, 12);
      const toggle = (on, label) => `<button class="hx-tog${on ? ' on' : ''}" data-action="hx-all" aria-pressed="${on}"><i></i>${label}</button>`;
      const seg = `<div class="hx-seg" role="tablist">${groups.map(([k, l]) => `<button class="${k === g && !q ? 'on' : ''}" data-action="hx-comp" data-v="${k}" role="tab" aria-selected="${k === g}">${l}</button>`).join('')}</div>`;
      const compBody = `<div class="hx-grid">${list.map((c) => hxTile(ct(c))).join('') || '<p class="hx-empty">No competitions match.</p>'}</div>${!q && !all && total > 12 ? `<button class="hx-more" data-action="hx-all">Show all ${total} ${ic('chev-right')}</button>` : ''}`;
      const compTools = `${toggle(all, 'Show all')}${seg}<div class="hx-search"><input class="input" id="compQuery" placeholder="Search competitions…" value="${esc(state.ui.compQuery || '')}" aria-label="Search competitions" /></div>`;
      // leagues (regions), championships, archive
      const regionTiles = Object.entries(REGIONS).map(([k, v]) => { const th = themeOf('region-' + k.toLowerCase()); return hxTile({ t: v, s: `${regionCounts[k] || 0} teams · league + playoffs`, m: k, c: th ? th.a : REGION_COLORS[k], th: th ? Object.assign({}, th, { art: '' }) : null, a: 'region-league', v: k }); });
      const sideTiles = TABS.side.tiles().map((t) => hxTile(Object.assign({}, t, { big: false, th: t.th ? Object.assign({}, t.th, { art: '' }) : null })));
      const archTiles = HIST.map((h, i) => hxTile({ t: h.label, s: (() => { const n = comps.filter((c) => c.season === h.key).length; return `${n} event${n === 1 ? '' : 's'}`; })(), m: h.key, c: ['#7c3aed', '#6366f1', '#a855f7', '#4f46e5'][i % 4], a: 'hub-path', v: 'archive|' + h.key }));
      // more simulators
      const sim = (t, s, a, v, extra) => `<button class="hx-sim" type="button" data-action="${a}" data-v="${v || ''}">${extra || ''}<b>${t}</b><small>${s}</small></button>`;
      const sims = [
        sim('All-teams knockout', 'Every current team, former club and sports club in one bracket.', 'mega', '', '<span class="hx-sim-n">ALL</span>'),
        sim('Custom tournament', 'Build the field and control the format.', 'custom-tourn'),
        sim('Custom match', 'One series between any two teams.', 'custom-match'),
        sim('Build a league', 'Pick a field and play a full round-robin season.', 'build-league'),
        sim('Head to head', 'Compare two teams with simulated odds.', 'h2h'),
        sim('Custom world', 'A whole scene of generated teams for a career mode of your own.', 'nav', 'world', '<span class="hx-sim-n">🌍</span>'),
        sim('Tournament builder', 'Your own branding, self-made teams and generated players.', 'nav', 'builder', `<span class="hx-sim-n">${ic('trophy')}</span>`),
        sim('Theme studio', 'Your own themes, host cities, intros and music.', 'nav', 'studio', `<span class="hx-sim-n">${ic('edit')}</span>`),
        live ? sim('Resume tournament', `${played} series played`, 'resume') : null,
      ].filter(Boolean).join('');
      body = `${resumeBar}
        ${hxSec('Your club and career', `<div class="hx-cards">${cards.map(card).join('')}</div><div class="hx-progs">${progs.join('')}</div>`)}
        ${hxSec('Featured', featured)}
        ${hxSec('Who will win?', oddsBox)}
        ${hxSec('Competitions', compBody, compTools)}
        ${hxSec('Leagues', `<div class="hx-grid">${regionTiles.join('')}</div>`, seasonSeg())}
        ${hxSec('1v1 &amp; 2v2', `<div class="hx-grid two">${sideTiles.join('')}</div>`)}
        ${HIST.length ? hxSec('Archive', `<div class="hx-grid compact">${archTiles.join('')}</div>`) : ''}
        ${hxSec('Theme gallery', galStrip())}
        ${hxSec('More simulators', `<div class="hx-sims">${sims}<div class="hx-soon"><b>Online mode</b><small>Coming soon</small></div></div>`)}
        <div class="hx-about"><b>About the simulator</b><div><button class="hx-btn sm" data-action="open-guide">How it works</button><button class="hx-btn sm" data-action="jump">Quick jump</button><button class="hx-btn sm" data-action="nav" data-v="studio">Theme studio</button><button class="hx-btn sm" data-action="open-settings">Settings</button></div></div>`;
    }
    app.innerHTML = `<div class="home hx gm-sub" style="--gc:${(TABS[path[0]] || {}).c || '#2f8cff'}">${top}<div class="hx-wrap${path.length ? ' sub' : ''}">${body}</div>${foot}</div>`;
    const cq = $('#compQuery');
    const wo = app.querySelector('.wo-q');
    if (wo) { const c = competitions().find((x) => x.id === wo.dataset.wo); if (c) { const keep = state.setup; presetSetup(c); const cfg = JSON.parse(JSON.stringify(state.setup)); state.setup = keep; quickOdds(wo, 'home:' + c.id, cfg, { top: 5, n: 150 }); } }
    if (cq) cq.addEventListener('input', () => { state.ui.compQuery = cq.value; const pos = cq.selectionStart; renderHome(); const n = $('#compQuery'); n.focus(); n.setSelectionRange(pos, pos); });
  }
  // keyboard: "/" jumps to the search, Esc / Backspace go back a level (like a console's back button)
  document.addEventListener('keydown', (ev) => {
    if (state.view !== 'home' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (document.querySelector('.modal-backdrop, .cut')) return;
    const t = ev.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (ev.key === '/' && !typing) { const q = document.getElementById('compQuery'); if (q) { ev.preventDefault(); q.focus(); } return; }
    if (ev.key === 'Escape' || (ev.key === 'Backspace' && !typing)) {
      if (state.ui.compQuery) { ev.preventDefault(); state.ui.compQuery = ''; renderHome(); return; }
      if (hubPath().length && !(typing && ev.key === 'Backspace')) { ev.preventDefault(); const p = hubPath().slice(0, -1); hubGo(p); if (!p.length) { const b = document.getElementById('hubTab-' + hubTab()); if (b) b.focus(); } }
    }
  });
  function dataStamp() { return 'Rosters: ' + (HAS27 ? 'RLCS 2027 (as of ' + window.RL_DATA27.asOf + ') · ' : '') + 'RLCS 2026: ' + DATA.updated + (HIST.length ? ' · archive: RLCS ' + HIST.map((x) => x.key).reverse().join(', ') : ''); }

  function openComp(id) {
    const c = competitions().find((x) => x.id === id);
    if (!c) return;
    const se = c.season || '2026';
    const ids = fillTo(c.teams(), c.size, c.region ? rankedTeams(se).filter((t) => t.region === c.region).concat(rankedTeams(se)) : rankedTeams(se));
    const teams = ids.map(getTeam).sort((a, b) => b.ovr - a.ovr);
    const info = c.info, i27 = c.info27;
    const th = themeOf(c.theme);
    openModal(`${th ? `<div class="event-banner${th.art ? ' has-art' : ''}" style="${themeVars(th)}${th.art ? `;background-image:linear-gradient(180deg, rgba(11,18,38,0.05), rgba(11,18,38,0.55)),url(${th.art});background-position:${th.pos || 'center'}${th.fit === 'h' ? `;background-size:cover,auto 100%;background-repeat:no-repeat;background-color:${th.edge}` : ''}` : ''}" ${th.art ? `role="img" aria-label="${esc(th.name)} key art"` : ''}><span class="event-swatches"><i style="background:${th.a}"></i><i style="background:${th.b}"></i><i style="background:${th.c}"></i></span></div>` : ''}${modalHead(c.name, esc(i27 ? (c.nations ? 'National teams · ' : 'RLCS 2027 · ') + i27.where + ' · ' + i27.date : info ? info.where + ' · ' + info.date : E.FORMATS[c.format].name + ' · top-rated ' + REGIONS[c.region] + ' teams (2026)'))}
      <div class="modal-body">
        <button class="od-cta" type="button" data-action="comp-odds" data-v="${c.id}"><span class="od-cta-ic">📊</span><span class="od-cta-t"><b>Who wins this?</b><small>Play it ${c.size > 24 ? 160 : 300} times in a few seconds and see every team’s title odds.</small></span><span class="od-cta-go">Title odds ${window.RLIcon('right')}</span></button>
        ${info ? `<div class="kv"><span>Real champion</span><b>${esc(info.winner)}</b></div><div class="kv"><span>Runner-up</span><span>${esc(info.runnerUp)}</span></div>` : ''}
        ${i27 ? `<div class="kv"><span>Status</span><b>${esc(i27.status)}</b></div>${i27.prize ? `<div class="kv"><span>Prize pool</span><span>${esc(i27.prize)}</span></div>` : ''}` : ''}
        ${c.projected && c.projected.length ? `<div class="kv"><span>Projected</span><span class="muted">${esc(c.projected.join('; '))}</span></div>` : ''}
        <div class="kv"><span>Format</span><span>${esc(c.fmtText)}</span></div>
        ${window.RLStadiums ? `<div class="kv"><span>Maps</span><span>${mapNames(se)} <button class="link-btn" data-action="maps" data-v="${esc(se)}">View</button></span></div>` : ''}
        <div class="field-label" style="margin:14px 0 8px">Field · ${teams.length} ${c.nations ? 'nations' : 'teams'} (${se === '2027' ? 'RLCS 2027 rosters as of ' + esc(window.RL_DATA27.asOf) : seasonLabel(se) + ' rosters'})</div>
        <div class="team-grid">${teams.map((t) => `<div class="team-chip">${badge(t)}<div class="meta"><div class="name">${esc(t.name)}</div><div class="sub">OVR ${t.ovr} ${flagsOf(t)}</div></div></div>`).join('')}</div>
      </div>
      <div class="modal-foot"><button class="btn" data-action="comp-customise" data-v="${c.id}">Customise</button><button class="btn primary" data-action="comp-start" data-v="${c.id}">Start tournament <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div>`, { size: 'md', cls: th ? 'event-themed' : '', style: themeVars(th) });
  }

  function openCustomMatch() {
    const list = rankedTeams();
    const opts = (sel) => list.map((t) => `<option value="${esc(t.id)}" ${t.id === sel ? 'selected' : ''}>${esc(t.name)} · ${t.ovr}</option>`).join('');
    openModal(`${modalHead('Custom match', 'Create one series with your own teams.')}
      <div class="modal-body">
        <div class="form-grid">
          <div class="field"><label for="cmA">Blue team</label><select class="select" id="cmA">${opts(list[0].id)}</select></div>
          <div class="field"><label for="cmB">Orange team</label><select class="select" id="cmB">${opts(list[1].id)}</select></div>
          <div class="field"><label for="cmBo">Series length</label><select class="select" id="cmBo">${[1, 3, 5, 7, 9].map((n) => `<option value="${n}" ${n === 7 ? 'selected' : ''}>Best of ${n}</option>`).join('')}</select></div>
          <div class="field"><label for="cmSim">Simulation style</label><select class="select" id="cmSim">${Object.entries(E.SIM_STYLES).map(([k, v]) => `<option value="${k}" ${k === 'standard' ? 'selected' : ''}>${v.name}</option>`).join('')}</select></div>
        </div>
      </div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="custom-match-start">Play match <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div>`, { size: 'sm' });
  }

  function launch(cfg, title, extra) {
    const goNow = () => {
      stopLive();
      const T = E.buildTournament(cfg, getTeam);
      T.cfg = JSON.parse(JSON.stringify(cfg));
      T.title = title || null; T.dec = extra && extra.career ? decEra(extra) : (state.settings.decEra = (state.settings.decEra || 0) + 1); // (another event, other decals)
      T.from = state.view === 'home' ? 'home' : state.view === 'setup' ? 'setup' : null; // where Back goes
      if (extra) Object.assign(T, extra);
      if (cfg.custom) { const m = T.matches[T.order[0]]; m.label = 'Showmatch'; m.roundName = 'Showmatch'; T.stages[0].name = 'Showmatch'; T.stages[0].rounds[0].name = 'Showmatch'; }
      E.refresh(T);
      state.arch = null; T.uid = newUid(); state.T = T; state.ui.stageTab = null; state.ui.filter = '';
      go('tournament');
      // a theme from the Theme studio can bring its own intro
      if (T.theme && window.RLStudio && window.RLStudio.introOn(T.theme) && state.settings.autoIntros !== false && !cfg.custom) {
        const ids = (cfg.teams || []).slice().map(getTeam).filter(Boolean).sort((x, y) => y.ovr - x.ovr);
        window.RLStudio.playIntro(T.theme, { kicker: title || '', field: ids.slice(0, 24).map((t) => ({ badge: badge(t, 'md'), name: t.name, short: t.tag || t.name, region: t.region })), note: `${ids.length} teams · ${E.FORMATS[T.format] ? E.FORMATS[T.format].name : ''}` });
      }
    };
    if (state.T && !state.T.finished) {
      openModal(`${modalHead('Replace saved tournament?', 'You have a tournament in progress. Starting a new one deletes it.')}<div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="confirmStart">Start new tournament</button></div>`, { size: 'sm' });
      $('#confirmStart').onclick = () => { closeModal(); goNow(); };
    } else { closeModal(); goNow(); }
  }

  /* ---------------- team page ---------------- */
  const orgKey = (t) => (t.logoKey || t.name || '').toLowerCase().replace(/\b(team|esports?|e-sports|gaming|club|esport)\b/g, '').replace(/[^a-z0-9]/g, '') || (t.name || '').toLowerCase();
  let photosState = 0; // 0 not loaded, 1 loading, 2 ready
  function ensurePhotos() {
    if (photosState) return;
    if (window.RL_PHOTOS) { photosState = 2; return; }
    photosState = 1;
    const sc = document.createElement('script'); sc.src = 'js/photos.js'; sc.async = true;
    sc.onload = () => { photosState = 2; if (state.view === 'team') render(); };
    sc.onerror = () => { photosState = 2; window.RL_PHOTOS = window.RL_PHOTOS || {}; if (state.view === 'team') render(); };
    document.head.appendChild(sc);
  }
  function seasonRefDate(se) {
    if (se === '2027') return '2026-11-20';
    if (se === '2026') return '2026-09-01';
    const h = HIST.find((x) => x.key === se);
    const d = h && h.events.map((e) => (e.date || '').slice(0, 10)).filter(Boolean).sort()[0];
    return d || null;
  }
  function ageAt(born, ref) {
    if (!born || !ref) return null;
    const [by, bm, bd] = born.split('-').map(Number), [ry, rm, rd] = ref.split('-').map(Number);
    let a = ry - by; if (bm && (rm < bm || (rm === bm && bd && rd < bd))) a--;
    return { age: a, approx: !bm };
  }
  function teamResults(group) {
    const ids = new Set(group.map((t) => t.id));
    const out = [];
    competitions().forEach((c) => {
      if (!c.info && !c.info27) return; // only real events (regional opens/leagues are generated fields)
      let field; try { field = c.teams(); } catch (e) { return; }
      const mine = group.find((t) => field.includes(t.id));
      if (!mine) return;
      const w = c.info && c.info.winner, r = c.info && c.info.runnerUp;
      const nk = (n) => (n || '').toLowerCase();
      let res = c.info27 ? 'Upcoming' : nk(w) === nk(mine.name) ? 'Champion' : nk(r) === nk(mine.name) ? 'Runner-up' : 'Participant';
      if (c.id === 'worlds' && mine.worlds) res = mine.worlds === '1st' ? 'Champion' : mine.worlds === '2nd' ? 'Runner-up' : mine.worlds + ' place';
      out.push({ c, team: mine, res, date: (c.info && c.info.date) || (c.info27 && c.info27.date) || '' });
    });
    return out.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }
  /* ---------- head to head: compare two teams and simulate the matchup ---------- */
  /* ---------------- title odds ----------------
     Play a whole event many times in the background, with the same engine as the real thing, and count
     who wins it and who reaches the final. Runs in small slices so the page stays responsive. */
  let oddsJob = 0, quickJob = 0;
  function oddsRun(cfg, n, onStep, done, quick) {
    const job = quick ? ++quickJob : ++oddsJob, alive = () => (quick ? job === quickJob : job === oddsJob), tally = {}; cfg.teams.forEach((id) => (tally[id] = { w: 0, f: 0 }));
    let i = 0;
    const one = () => {
      const T = E.buildTournament(cfg, getTeam); E.refresh(T);
      let g = 0;
      while (g++ < 5000) { const r = E.readyMatches(T); if (!r.length) break; r.forEach((m) => { if (E.isReady(m)) E.commitResult(T, m, E.simSeries(T, m, getTeam)); }); }
      if (T.champion && tally[T.champion]) { tally[T.champion].w++; tally[T.champion].f++; }
      if (T.runnerUp && tally[T.runnerUp]) tally[T.runnerUp].f++;
    };
    const tick = () => {
      if (!alive()) return; // a newer run (or a closed window) replaced this one
      const t0 = performance.now();
      try { while (i < n && performance.now() - t0 < 35) { one(); i++; } } catch (e) { console.error(e); done(tally, i); return; }
      onStep(i / n);
      if (i < n) setTimeout(tick, 0); else done(tally, i);
    };
    setTimeout(tick, 30);
  }
  const pctTxt = (x) => (x >= 0.995 ? '99%+' : x > 0 && x < 0.005 ? '<1%' : Math.round(x * 100) + '%');
  /**
   * The odds window. cfg: a tournament config (format, size, teams…). opt: { title, sub, mark (a team id to
   * highlight), n, then (an extra footer button: [label, action, value]) }.
   */
  function openOdds(cfg, opt) {
    opt = opt || {};
    const n = opt.n || (cfg.size > 24 ? 160 : 300);
    const head = modalHead(opt.title || 'Title odds', opt.sub || `Each team’s chance to win, from ${n} simulated runs of the whole event.`);
    openModal(`${head}<div class="modal-body od-body"><div class="od-prog"><i style="width:0%"></i></div><p class="od-wait muted">Playing the event ${n} times…</p></div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Close</button>${opt.then ? `<button class="btn primary" data-action="${opt.then[1]}" data-v="${esc(opt.then[2] || '')}">${esc(opt.then[0])}</button>` : ''}</div>`, { size: 'md', cls: 'od-modal' });
    const bar = document.querySelector('.od-prog i');
    oddsRun(cfg, n, (f) => { if (bar) bar.style.width = Math.round(f * 100) + '%'; }, (tally, runs) => {
      const body = document.querySelector('.od-body'); if (!body || !runs) return;
      const rows = Object.entries(tally).map(([id, x]) => ({ id, t: getTeam(id), w: x.w / runs, f: x.f / runs })).filter((r) => r.t).sort((a, b) => b.w - a.w || b.f - a.f || b.t.ovr - a.t.ovr);
      const top = rows[0], mx = Math.max(0.01, top.w), me = opt.mark && rows.find((r) => r.id === opt.mark);
      const fav = rows.slice(0, 3).reduce((a, r) => a + r.w, 0);
      const field = rows.length - rows.filter((r) => r.w > 0).length;
      const meLine = opt.mark ? (me ? `<div class="od-me"><span>${badge(me.t, 'sm')}<b>${esc(me.t.name)}</b></span><span><small>Win it</small><b>${pctTxt(me.w)}</b></span><span><small>Reach the final</small><b>${pctTxt(me.f)}</b></span><span><small>Rank</small><b>${rows.indexOf(me) + 1} / ${rows.length}</b></span></div>` : `<p class="od-note">Your club is not in this event.</p>`) : '';
      const row = (r, i) => `<div class="od-row${r.id === opt.mark ? ' me' : ''}"><i>${i + 1}</i>${badge(r.t, 'sm')}<span class="od-name"><b>${esc(r.t.name)}</b><small>${r.t.ovr} OVR · final ${pctTxt(r.f)}</small></span><span class="od-bar"><em style="width:${Math.max(r.w ? 2 : 0, Math.round((r.w / mx) * 100))}%;background:${esc(r.t.color || '#4f8cff')}"></em></span><b class="od-pct">${pctTxt(r.w)}</b></div>`;
      const shown = rows.slice(0, 12), rest = rows.slice(12);
      body.innerHTML = `${meLine}<div class="od-sum"><div><small>Favourite</small><b>${esc(top.t.name)}</b><span>${pctTxt(top.w)}</span></div><div><small>Top three together</small><b>${pctTxt(fav)}</b><span>of all titles</span></div><div><small>Never won it</small><b>${field}</b><span>of ${rows.length} teams</span></div></div>
        <div class="od-list">${shown.map(row).join('')}</div>${rest.length ? `<details class="od-more"><summary>The other ${rest.length} teams</summary><div class="od-list">${rest.map((r, i) => row(r, i + 12)).join('')}</div></details>` : ''}
        <p class="od-note">${runs} runs with the simulator’s own match engine: ratings, form and the format all count, so an upset is always possible.</p>`;
    });
  }
  /** Inline odds for a card: a short run in the background (cached per key), then the top three and one marked team. */
  const quickCache = {};
  function quickOdds(el, key, cfg, opt) {
    opt = opt || {};
    const paint = (c) => {
      if (!el.isConnected) return;
      const mx = Math.max(0.01, c.rows[0] ? c.rows[0].w : 0.01), me = opt.mark && c.rows.find((r) => r.id === opt.mark);
      const line = (r, i) => { const t = getTeam(r.id); return t ? `<div class="qo-row${r.id === opt.mark ? ' me' : ''}"><i>${i + 1}</i>${badge(t, 'sm')}<b>${esc(t.name)}</b><span class="qo-bar"><em style="width:${Math.max(3, Math.round((r.w / mx) * 100))}%;background:${esc(t.color || '#4f8cff')}"></em></span><strong>${pctTxt(r.w)}</strong></div>` : ''; };
      const top = c.rows.slice(0, opt.top || 3);
      el.innerHTML = `${opt.mark ? (me ? `<div class="qo-me"><span><small>Your chance to win</small><b>${pctTxt(me.w)}</b></span><span><small>Reach the final</small><b>${pctTxt(me.f)}</b></span><span><small>Rank</small><b>${c.rows.indexOf(me) + 1}/${c.rows.length}</b></span></div>` : '<p class="qo-out">Your club is not in this event.</p>') : ''}${top.map(line).join('')}${me && c.rows.indexOf(me) >= top.length ? line(me, c.rows.indexOf(me)) : ''}`;
      el.classList.add('ready');
    };
    if (quickCache[key]) { paint(quickCache[key]); return; }
    el.innerHTML = '<div class="qo-wait"><i></i><span>Simulating…</span></div>';
    oddsRun(cfg, opt.n || 120, (f) => { const b = el.querySelector('.qo-wait i'); if (b) b.style.width = Math.round(f * 100) + '%'; }, (tally, runs) => {
      if (!runs) return;
      const rows = Object.entries(tally).map(([id, x]) => ({ id, w: x.w / runs, f: x.f / runs, o: (getTeam(id) || {}).ovr || 0 })).sort((a, b) => b.w - a.w || b.f - a.f || b.o - a.o);
      quickCache[key] = { rows, runs }; paint(quickCache[key]);
    }, true);
  }
  window.RLOdds = { open: openOdds, quick: quickOdds };

  /* ---------------- now playing: the background-music playlist control ----------------
     A small pill (bottom right) while background music plays: the place, the track and its number, previous and
     next. Clicking it opens the place's whole playlist. */
  const bgmIc = (n) => (window.RLIcon ? window.RLIcon(n) : '');
  function openPlaylist() {
    const B = window.RLBgm; if (!B) return;
    const draw = () => {
      const N = B.now();
      return `${modalHead('Playlist · ' + N.place, 'Ten songs for this place, all in its own sound. One plays after the other; pick any to jump to it.')}
        <div class="modal-body pl-body">${N.list.map((t) => `<button class="pl-row${t.i === N.i ? ' on' : ''}" data-pl="${t.i}"><i>${t.i === N.i && N.playing ? '<span class="bgm-eq"><b></b><b></b><b></b></span>' : t.i + 1}</i><span><b>${esc(N.place)} · ${esc(t.name)}</b><small>${t.bpm} BPM${t.i === 0 ? ' · the original theme' : ''}</small></span>${t.i === N.i ? '<em>Now playing</em>' : bgmIc('play')}</button>`).join('')}
          <p class="muted pl-note">Every host city and event has its own ten songs: open another one and its playlist plays.</p></div>
        <div class="modal-foot"><button class="btn" data-action="open-settings">Music settings</button><button class="btn primary" data-action="close-modal">Done</button></div>`;
    };
    openModal(draw(), { size: 'sm', cls: 'pl-modal' });
    const bind = () => modalRoot.querySelectorAll('[data-pl]').forEach((b) => b.addEventListener('click', () => { B.select(+b.dataset.pl); setTimeout(() => { const m = modalRoot.querySelector('.modal'); if (m) { m.innerHTML = draw(); bind(); } }, 60); }));
    bind();
  }
  (function bgmChip() {
    const el = document.createElement('div');
    el.className = 'bgm-chip'; el.hidden = true; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Background music');
    el.innerHTML = `<button class="bgm-np" data-bgm="list" title="Open the playlist"><span class="bgm-eq"><b></b><b></b><b></b></span><span class="bgm-t"><small></small><b></b></span><em></em></button><button class="bgm-btn prev" data-bgm="prev" title="Previous track" aria-label="Previous track">${bgmIc('ff')}</button><button class="bgm-btn" data-bgm="next" title="Next track" aria-label="Next track">${bgmIc('ff')}</button>`;
    document.body.appendChild(el);
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-bgm]'); if (!b || !window.RLBgm) return; const k = b.dataset.bgm; if (k === 'next') window.RLBgm.next(); else if (k === 'prev') window.RLBgm.prev(); else openPlaylist(); setTimeout(paint, 80); });
    // phones and tablets: a small equaliser button in the page's own icon row instead of the floating pill
    const mini = document.createElement('button');
    mini.type = 'button'; mini.className = 'bgm-mini'; mini.title = 'Now playing: open the playlist'; mini.setAttribute('aria-label', 'Music: open the playlist');
    mini.innerHTML = '<span class="bgm-eq"><b></b><b></b><b></b></span>';
    mini.addEventListener('click', () => { const b = el.querySelector('.bgm-np'); if (b) b.click(); });
    const narrow = window.matchMedia('(max-width: 820px)');
    function dock(on) {
      // also on the pages before a career: their Start and Next buttons are where the pill would lie
      const start = state.view === 'career' && window.RLCareer && !window.RLCareer.has(); document.body.classList.toggle('bgm-docked', start);
      if (!on || !(narrow.matches || start)) { if (mini.parentNode) mini.remove(); return; }
      const bar = [...document.querySelectorAll('.gm-icons, .hx-icons, .topbar-actions')].find((x) => x.offsetParent !== null && !x.closest('.cut, .modal-root'));
      if (!bar) { if (mini.parentNode !== document.body) { mini.classList.add('float'); document.body.appendChild(mini); } return; }
      mini.classList.remove('float');
      if (mini.parentNode !== bar || bar.firstElementChild !== mini) bar.insertBefore(mini, bar.firstElementChild);
    }
    let last = '';
    function paint() {
      const B = window.RLBgm, on = !!(B && B.playing);
      el.hidden = !on; document.body.classList.toggle('bgm-on', on);
      dock(on);
      if (on) mini.title = 'Now playing: ' + B.now().name + ' · open the playlist';
      if (!on) return;
      const N = B.now(), key = N.place + N.i;
      if (key === last) return; last = key;
      el.querySelector('.bgm-t small').textContent = 'Now playing · ' + N.place;
      el.querySelector('.bgm-t b').textContent = N.name;
      el.querySelector('.bgm-np em').textContent = (N.i + 1) + '/' + N.n;
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    }
    setInterval(paint, 700);
    const app0 = document.getElementById('app'); if (app0 && window.MutationObserver) new MutationObserver(() => dock(!el.hidden)).observe(app0, { childList: true });
    narrow.addEventListener && narrow.addEventListener('change', () => dock(!el.hidden));
  })();

  /** Simulated odds: n best-of-7 series plus single games, with the same engine as every event. */
  function h2hSim(a, b, n) {
    const T = { settings: { simStyle: 'standard', goalLevel: 'normal' }, overrides: {}, managed: null, playstyle: 'balanced' };
    let wa = 0, games = 0, ga = 0, gs = 0, goalsA = 0, goalsB = 0;
    const lines = {};
    for (let i = 0; i < n; i++) {
      const r = E.simSeries(T, { id: 'h2h', a, b, bo: 7 }, getTeam);
      if (r.winner === a) wa++;
      const k = r.winner === a ? r.sa + '-' + r.sb : r.sb + '-' + r.sa; lines[(r.winner === a ? 'A' : 'B') + k] = (lines[(r.winner === a ? 'A' : 'B') + k] || 0) + 1;
      games += r.sa + r.sb; ga += r.sa; gs += r.sa + r.sb;
      goalsA += r.goalsA; goalsB += r.goalsB;
    }
    return { seriesA: wa / n, gameA: gs ? ga / gs : 0.5, avgGames: games / n, lines, goalsA: goalsA / Math.max(1, games), goalsB: goalsB / Math.max(1, games) };
  }
  function openH2H(aId, bId) {
    const list = rankedTeams().filter((t) => !t.custom);
    if (list.length < 2) return;
    const ui = state.ui;
    ui.h2hA = aId || ui.h2hA || list[0].id; ui.h2hB = bId || ui.h2hB || list[1].id;
    if (!list.some((t) => t.id === ui.h2hA)) ui.h2hA = list[0].id;
    if (!list.some((t) => t.id === ui.h2hB) || ui.h2hB === ui.h2hA) ui.h2hB = list.find((t) => t.id !== ui.h2hA).id;
    const A = getTeam(ui.h2hA), B = getTeam(ui.h2hB);
    const R = h2hSim(A.id, B.id, 300);
    const pct = (x) => Math.round(x * 100);
    const opt = (sel) => list.map((t) => `<option value="${esc(t.id)}" ${t.id === sel ? 'selected' : ''}>${esc(t.name)} · ${t.ovr}</option>`).join('');
    const side = (t, cls) => {
      const ps = t.players.slice(0, 4);
      const best = ps.slice(0, 3).slice().sort((x, y) => y.rating - x.rating)[0];
      return `<div class="h2h-team ${cls}" style="--tc:${esc(t.color || '#1F8BFF')}">${badge(t, 'lg')}<b>${esc(t.name)}</b><small>${esc(REGIONS[t.region] || t.region || '')} · OVR ${t.ovr}</small>
        <ul>${ps.map((p, i) => `<li class="${i >= 3 ? 'sub' : ''}${best && p === best ? ' star' : ''}"><span>${esc(p.flag || '')} ${esc(p.name)}${i >= 3 ? ' <i>sub</i>' : ''}</span><b>${p.rating}</b></li>`).join('')}</ul></div>`;
    };
    const order = ['4-0', '4-1', '4-2', '4-3'];
    const maxL = Math.max(1, ...Object.values(R.lines));
    const bar = (k, who) => { const v = R.lines[who + k] || 0; return `<div class="h2h-line ${who === 'A' ? 'a' : 'b'}"><span>${who === 'A' ? esc(A.tag || A.name) : esc(B.tag || B.name)} ${k}</span><i style="--w:${(v / maxL) * 100}%"></i><b>${pct(v / 300)}%</b></div>`; };
    const stA = A.players.slice(0, 3), stB = B.players.slice(0, 3);
    const edges = [
      ['Best player', Math.max(...stA.map((p) => p.rating)), Math.max(...stB.map((p) => p.rating))],
      ['Weakest starter', Math.min(...stA.map((p) => p.rating)), Math.min(...stB.map((p) => p.rating))],
      ['Team strength', Math.round(E.teamStrength(A)), Math.round(E.teamStrength(B))],
      ['Goals per game (sim)', R.goalsA.toFixed(2), R.goalsB.toFixed(2)],
    ];
    openModal(`<div class="modal-head"><h2>Head to head</h2><button class="close-x" data-action="close-modal" aria-label="Close">×</button></div>
      <div class="modal-body h2h">
        <div class="h2h-pick"><select class="input" id="h2hA" aria-label="First team">${opt(ui.h2hA)}</select><button class="btn sm" data-action="h2h-swap" title="Swap teams" aria-label="Swap teams">${window.RLIcon('swap')}</button><select class="input" id="h2hB" aria-label="Second team">${opt(ui.h2hB)}</select></div>
        <div class="h2h-grid">${side(A, 'l')}
          <div class="h2h-mid">
            <small>Best of 7 · 300 simulations</small>
            <div class="h2h-odds"><b style="color:${esc(A.color || '#1F8BFF')}">${pct(R.seriesA)}%</b><span>vs</span><b style="color:${esc(B.color || '#f2542d')}">${100 - pct(R.seriesA)}%</b></div>
            <div class="h2h-meter" style="--a:${pct(R.seriesA)}%;--ca:${esc(A.color || '#1F8BFF')};--cb:${esc(B.color || '#f2542d')}"><i></i></div>
            <p class="help">Single game: ${pct(R.gameA)}% · ${100 - pct(R.gameA)}% · ${R.avgGames.toFixed(1)} games per series on average</p>
            <div class="h2h-edges">${edges.map(([l, x, y]) => `<div><span class="${+x > +y ? 'win' : ''}">${x}</span><small>${l}</small><span class="${+y > +x ? 'win' : ''}">${y}</span></div>`).join('')}</div>
            <div class="tile-kicker" style="margin-top:10px">Most likely results</div>
            <div class="h2h-lines">${order.map((k) => bar(k, 'A')).join('')}${order.map((k) => bar(k, 'B')).join('')}</div>
          </div>
        ${side(B, 'r')}</div>
      </div>
      <div class="modal-foot"><button class="btn" data-action="h2h-run">${window.RLIcon('replay')} Simulate again</button><button class="btn primary" data-action="h2h-play">${window.RLIcon('play')} Play this matchup</button></div>`, { size: 'wide', cls: 'h2h-modal', focus: false });
    ['h2hA', 'h2hB'].forEach((id) => { const el = document.getElementById(id); if (el) el.addEventListener('change', () => { ui[id] = el.value; openH2H(); }); });
  }

  function renderTeamPage() {
    const t = allTeams().find((x) => x.id === state.ui.teamId);
    if (!t) { state.view = 'teams'; renderTeamsPage(); return; }
    ensurePhotos();
    noteRecent(t.name);
    const P = window.RL_PHOTOS || {}, PAGES = window.RL_PLAYER_PAGES || {}, B = window.RL_BIRTHS || {};
    const se = t.season || curSeason();
    const seasonTeams = rankedTeams(se).filter((x) => !x.custom);
    const rank = seasonTeams.findIndex((x) => x.id === t.id) + 1;
    const regRank = seasonTeams.filter((x) => x.region === t.region).findIndex((x) => x.id === t.id) + 1;
    const group = allTeams().filter((x) => !x.custom && orgKey(x) === orgKey(t));
    const results = teamResults(group);
    const titles = results.filter((r) => r.res === 'Champion').length;
    const ref = seasonRefDate(se);
    const players = t.players.map((p, i) => {
      const key = p.name + '|' + (p.country || '');
      const ag = ageAt(B[key], ref);
      return { p, i, key, photo: P[key], page: PAGES[key], age: ag };
    });
    const ages = players.map((x) => x.age && x.age.age).filter((a) => a != null);
    const best = players.slice().sort((a, b) => b.p.rating - a.p.rating)[0];
    const otherSeasons = group.filter((x) => x.id !== t.id).sort((a, b) => SEASON_KEYS.indexOf(a.season) - SEASON_KEYS.indexOf(b.season));
    const initials = (n) => esc(n.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?');
    const resPill = (r) => `<span class="pill ${r === 'Champion' ? 'gold' : r === 'Runner-up' ? 'good' : ''}">${r === 'Champion' ? '🏆 ' : ''}${esc(r)}</span>`;
    app.innerHTML = `
      <div class="tp" style="--tc:${esc(t.color || '#1F8BFF')}">
        <div class="tp-hero">
          <button class="btn sm" data-action="nav" data-v="teams"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> Team rankings</button>
          <div class="tp-id">
            ${badge(t, 'xl')}
            <div class="tp-name">
              <span class="tp-eyebrow">${esc(seasonLabel(se))} · ${esc(REGIONS[t.region] || t.region)}</span>
              <h1>${esc(t.name)}</h1>
              <div class="tp-tags"><button type="button" class="tp-fav${isFav(t.name) ? ' on' : ''}" data-action="fav-team" data-v="${esc(t.name)}" aria-pressed="${isFav(t.name)}" title="${isFav(t.name) ? 'Remove from your favourites' : 'Add to your favourites: they come first in Quick jump and get a star in the rankings'}">${isFav(t.name) ? '★ Favourite' : '☆ Add to favourites'}</button>${window.RLDecals ? `<button type="button" class="tp-fav" data-action="decals" data-v="${esc(t.id)}" title="Choose the look of this team's cars">Car decals</button><button type="button" class="tp-fav" data-action="tdc-team" data-v="${esc(t.id)}" title="This club's home, away and third decal">Team decals</button>` : ''}<span class="region-tag">${esc(t.region)}</span><span class="pill">${esc(t.tag || '')}</span>${titles ? `<span class="pill gold" title="Real titles at the events in the simulator">🏆 ${titles} title${titles === 1 ? '' : 's'}</span>` : ''}</div>
            </div>
            <div class="tp-ovr"><b>${t.ovr}</b><small>Team rating</small></div>
          </div>
          <div class="tp-stats">
            <div><small>Rank</small><b>#${rank || '—'}</b><span>of ${seasonTeams.length} in ${esc(seasonLabel(se))}</span></div>
            <div><small>${esc(t.region)} rank</small><b>#${regRank || '—'}</b><span>${esc(REGIONS[t.region] || '')}</span></div>
            <div><small>Best player</small><b>${best ? esc(best.p.name) : '—'}</b><span>${best ? best.p.rating + ' rating' : ''}</span></div>
            <div><small>Average age</small><b>${ages.length ? (ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1) : '—'}</b><span>${ages.length ? 'in ' + esc(seasonLabel(se)) : 'birth dates unknown'}</span></div>
          </div>
        </div>
        <section class="tp-sec"><div class="tp-sec-head"><h2>Roster</h2><span class="toolbar"><button class="btn sm" data-action="h2h" data-id="${esc(t.id)}">${window.RLIcon('swap')} Compare</button><button class="btn sm" data-action="edit-team" data-id="${esc(t.id)}">Edit team</button></span></div>
          <div class="tp-roster">${players.map(({ p, i, photo, page, age }) => `
            <article class="tp-player ${i >= 3 ? 'sub' : ''}">
              <div class="tp-photo"><span class="tp-initials" aria-hidden="true">${initials(p.name)}</span>${photo ? `<img src="${esc(photo)}" alt="${esc(p.name)}" loading="lazy" decoding="async" onerror="this.remove()">` : ''}<span class="tp-rating">${p.rating}</span></div>
              <div class="tp-pinfo"><b>${esc(p.name)}</b><small>${p.flag || ''} ${esc(p.country || 'Unknown')}</small>
                <small>${i >= 3 ? 'Substitute' : 'Starter'}${age ? ' · ' + (age.approx ? '~' : '') + age.age + ' years old' : ''}</small>
                ${modeChips(p)}
                <button type="button" class="pst-open" ${window.RLStats.attr(p, { sub: t.name + ' · ' + seasonLabel(se), team: t.id, i, age: age ? age.age : undefined })}><b>${window.RLStats.styleName(p)}</b><span>All stats ${window.RLIcon('right')}</span></button>
                ${page ? `<a class="tp-lp" href="https://liquipedia.net/rocketleague/${encodeURIComponent(page.replace(/ /g, '_'))}" target="_blank" rel="noopener">Liquipedia ↗</a>` : ''}</div>
              <div class="tp-bar"><i style="width:${Math.max(4, Math.min(100, (p.rating - 50) * 2))}%"></i></div>
            </article>`).join('')}</div>
          ${photosState === 1 ? '<p class="help">Loading player photos…</p>' : players.some((x) => !x.photo) ? '<p class="help">Photos are from Liquipedia where a player page has one.</p>' : ''}
        </section>
        <div class="tp-grid">
          <section class="tp-sec"><div class="tp-sec-head"><h2>Results</h2><span class="count-pill">${results.length} event${results.length === 1 ? '' : 's'}</span></div>
            ${results.length ? `<div class="tp-results">${results.map((r) => `<button class="tp-result" data-action="comp" data-v="${esc(r.c.id)}"><span class="tp-rdate">${/^\d{4}-\d{2}/.test(r.date || '') ? esc(r.date.slice(0, 7)) : 'TBA'}</span><span class="tp-rname"><b>${esc(r.c.name)}</b><small>${esc(seasonLabel(r.c.season || '2026'))}${r.team.name !== t.name ? ' · as ' + esc(r.team.name) : ''}</small></span>${resPill(r.res)}</button>`).join('')}</div>` : '<p class="muted">No real events for this team in the simulator.</p>'}
          </section>
          <section class="tp-sec"><div class="tp-sec-head"><h2>Other seasons</h2><span class="count-pill">${otherSeasons.length}</span></div>
            ${otherSeasons.length ? `<div class="tp-seasons">${otherSeasons.map((x) => `<button class="tp-season" data-action="team-page" data-id="${esc(x.id)}">${badge(x, 'sm')}<span><b>${esc(seasonLabel(x.season))}</b><small>${esc(x.players.slice(0, 3).map((q) => q.name).join(' · '))}</small></span><span class="tp-sovr">${x.ovr}</span></button>`).join('')}</div>` : '<p class="muted">This roster only appears in one season in the simulator.</p>'}
          </section>
        </div>
      </div>`;
  }

  /** every starter of a season once, with the team; mode 3, 2 or 1 */
  const rankRows = (l, n, mk) => l.slice(0, n).map(mk).join('');
  const starters = (t) => t.players.slice(0, 3).filter((p) => p && p.name && !/^stand-in/i.test(p.name));
  function rankedPlayers(mode, se) { const seen = new Set(), out = []; rankedTeams(se).forEach((t) => starters(t).forEach((p, i) => { if (seen.has(p.name)) return; seen.add(p.name); out.push({ p, t, i, r: mode === 3 ? p.rating : E.modeRating(p, mode) }); })); return out.sort((a, b) => b.r - a.r || a.p.name.localeCompare(b.p.name)); }
  /** how strong the regions are: the average of their eight best teams */
  function regionPower(se) { const l = rankedTeams(se); return Object.keys(REGIONS).map((k) => { const ts = l.filter((t) => t.region === k), top = ts.slice(0, 8); return { k, n: ts.length, best: ts[0], v: top.length ? top.reduce((a, t) => a + t.ovr, 0) / top.length : 0 }; }).filter((x) => x.n).sort((a, b) => b.v - a.v); }
  const ovrBar = (v) => `<span class="rk-ovr"><b>${Math.round(v)}</b><i><u style="width:${Math.max(4, Math.min(100, (v - 50) * 2))}%"></u></i></span>`;
  const playerBtn = ({ p, t, i }, cls, html) => `<button type="button" class="${cls}" ${window.RLStats.attr(p, { sub: t.name + ' · ' + seasonLabel(t.season || curSeason()), team: t.id, i })}>${html}</button>`;
  function renderTeamsPage() {
    const ui = state.ui, tab = ui.rankTab || 'teams', q = (ui.rankQuery || '').toLowerCase(), reg = ui.rankRegion || 'all', mode = ui.rankMode || 3, all = rankedTeams(), key = [tab, q, reg, mode, curSeason()].join('|'); if (ui.rankKey !== key) { ui.rankKey = key; ui.rankN = 40; } const N = ui.rankN;
    const more = (l) => (l.length - (q ? 0 : 3) > N ? `<button class="btn rk-more" data-action="rank-more">Show 40 more <small>(${l.length - N - (q ? 0 : 3)} left)</small></button>` : ''), none = (w) => `<p class="muted rk-none">No ${w} match${w === 'player' ? 'es' : ''}.</p>`;
    const regs = `<div class="seg rk-regs" role="group" aria-label="Region">${[['all', 'All'], ...Object.keys(REGIONS).map((k) => [k, k])].map(([k, v]) => `<button class="${k === reg ? 'active' : ''}" aria-pressed="${k === reg}" data-action="rank-region" data-v="${k}" title="${esc(REGIONS[k] || 'All regions')}">${v}</button>`).join('')}</div>`;
    let body = '', count = '';
    if (tab === 'players') {
      const l = rankedPlayers(mode).map((x, i) => Object.assign({ rank: i + 1 }, x)).filter((x) => (reg === 'all' || x.t.region === reg) && (!q || (x.p.name + ' ' + x.t.name + ' ' + (x.p.country || '')).toLowerCase().includes(q))); count = `${l.length} players`;
      body = `<div class="seg rk-mode" role="group" aria-label="Mode">${[[3, '3v3'], [2, '2v2'], [1, '1v1']].map(([k, n]) => `<button class="${k === mode ? 'active' : ''}" aria-pressed="${k === mode}" data-action="rank-mode" data-v="${k}">${n}</button>`).join('')}</div>
        ${!q && l.length > 2 ? `<div class="rk-pod">${l.slice(0, 3).map((x) => playerBtn(x, 'rk-p', `<em>${x.rank}</em><span class="rk-face">${badge(x.t, 'lg')}</span><b>${x.p.flag || ''} ${esc(x.p.name)}</b><small>${esc(x.t.name)}</small><strong>${Math.round(x.r)}</strong><small>${window.RLStats.styleName(x.p)}</small>`)).join('')}</div>` : ''}
        <div class="rk-list">${rankRows(!q && l.length > 2 ? l.slice(3) : l, N, (x) => playerBtn(x, 'rk-row', `<em>${x.rank}</em>${badge(x.t, 'sm')}<span><b>${x.p.flag || ''} ${esc(x.p.name)}</b><small>${esc(x.t.name)} · ${x.t.region} · ${window.RLStats.styleName(x.p)}</small></span>${ovrBar(x.r)}`)) || none('player')}</div>${more(l)}`;
    } else if (tab === 'regions') {
      const l = regionPower(), pl = rankedPlayers(3); count = `${l.length} regions`;
      body = `<p class="help rk-src">Strength is the average rating of a region’s eight best teams.</p><div class="rk-regions">${l.map((x, i) => { const bp = pl.find((y) => y.t.region === x.k); return `<article style="--rc:${REGION_COLORS[x.k] || '#3b82f6'}"><header><em>${i + 1}</em><h3>${esc(REGIONS[x.k])}</h3>${ovrBar(x.v)}</header><div class="rk-rt">${all.filter((t) => t.region === x.k).slice(0, 4).map((t) => `<button data-action="team-page" data-id="${esc(t.id)}">${badge(t, 'sm')}<b>${esc(t.name)}</b><i>${t.ovr}</i></button>`).join('')}</div><footer><small>Best player: <b>${bp ? esc(bp.p.name) + ', ' + bp.p.rating : '—'}</b></small><button class="btn sm" data-action="rank-region" data-v="${x.k}" data-tab="teams">All ${x.n} teams</button><button class="btn sm primary" data-action="region-league" data-v="${x.k}">Play its league</button></footer></article>`; }).join('')}</div>`;
    } else {
      const l = all.map((t, i) => Object.assign({ rank: i + 1 }, t)).filter((t) => (reg === 'all' || t.region === reg) && (!q || t.name.toLowerCase().includes(q) || t.players.some((p) => p.name.toLowerCase().includes(q)))); count = `${l.length} teams`; const ros = (t) => starters(t).map((p) => esc(p.name)).join(', ');
      body = `${!q && l.length > 2 ? `<div class="rk-pod">${l.slice(0, 3).map((t) => `<button type="button" class="rk-p" data-action="team-page" data-id="${esc(t.id)}" style="--tc:${/^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '#3b82f6'}"><em>${t.rank}</em><span class="rk-face">${badge(t, 'lg')}</span><b>${esc(t.name)}</b><small>${ros(t)}</small><strong>${t.ovr}</strong><small>${t.region}</small></button>`).join('')}</div>` : ''}
        <div class="rk-list">${rankRows(!q && l.length > 2 ? l.slice(3) : l, N, (t) => `<button type="button" class="rk-row" data-action="team-page" data-id="${esc(t.id)}"><em>${t.rank}</em>${badge(t, 'sm')}<span><b>${isFav(t.name) ? '<i class="fav-star" title="Favourite">★</i>' : ''}${esc(t.name)}</b><small>${t.region} · ${ros(t)}</small></span>${t.worlds ? `<span class="pill ${t.worlds === '1st' ? 'gold' : ''}" title="World Championship">${esc(t.worlds)}</span>` : ''}${ovrBar(t.ovr)}</button>`) || none('teams')}</div>${more(l)}`;
    }
    const se = curSeason(), src = se === '2027' ? 'Rosters as of ' + esc((window.RL_DATA27 || {}).asOf || '') + '. ' : HIST.some((x) => x.key === se) ? 'Rosters from that season\'s ' + (/^S\d$/.test(se) ? 'Finals' : se === 'S9' ? 'regional championships' : se === 'SX' ? 'regional Majors and Championships' : 'Majors and World Championship') + '. ' : '';
    app.innerHTML = `<div class="rk"><div class="page-head" data-crumb="Teams  ›  Team rankings"><button class="btn sm" data-action="nav" data-v="home"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> Main menu</button><h1>Teams &amp; players</h1><div class="head-actions">${seasonSeg()}<button class="btn sm" data-action="h2h">${window.RLIcon('swap')} Compare teams</button></div></div>
      <div class="fz-tabs rk-tabs" role="tablist">${[['teams', 'Teams'], ['players', 'Players'], ['regions', 'Regions']].map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-action="rank-tab" data-v="${k}">${n}</button>`).join('')}</div>
      ${tab === 'regions' ? '' : `<div class="rk-tools"><div class="search"><input class="input" id="rankQ" placeholder="${tab === 'players' ? 'Search a player, team or country' : 'Search teams or players'}" value="${esc(ui.rankQuery || '')}" aria-label="Search" /></div>${regs}</div>`}
      <p class="help rk-src">${count} · ${seasonLabel(se)}. ${src}Ratings are estimates from ${se === '2027' || se === '2026' ? '2026' : 'that season\'s'} results.</p>${body}</div>`;
    const rq = $('#rankQ');
    if (rq) rq.addEventListener('input', () => { ui.rankQuery = rq.value; const pos = rq.selectionStart; renderTeamsPage(); const n = $('#rankQ'); n.focus(); n.setSelectionRange(pos, pos); });
  }

  /* ---------------- Render root ---------------- */
  let lastPageKey = null;
  function render() {
    tdcStop(); queueMicrotask(syncFull); // (leaves full screen when the match is over or the page has moved on)
    if (state.view === 'tournament' && !state.T) state.view = 'home';
    const th = state.view === 'tournament' && state.T ? themeOf(state.T.theme) : null;
    // whole-screen event palette: tournament theme, or the career hub's upcoming event
    const pth = th || (state.view === 'setup' ? themeOf(state.setup.theme) : null) || (state.view === 'gallery' && state.ui.galPick ? themeOf(state.ui.galPick) : null) || (state.view === 'studio' && window.RLStudio ? themeOf(window.RLStudio.selected) : null) || (state.view === 'builder' && window.RLBuilder ? themeOf(window.RLBuilder.themeKey) : null) || (state.view === 'career' && window.RLCareer && window.RLCareer.theme ? window.RLCareer.theme() : null);
    // background music for where we are (js/bgm.js): the event's own track, or the house loop
    if (window.RLBgm) {
      const bk = state.view === 'gallery' && (state.ui.galListen || state.ui.galPick) ? state.ui.galListen || state.ui.galPick : state.view === 'tournament' && state.T ? state.T.theme : state.view === 'setup' ? state.setup.theme : state.view === 'studio' && window.RLStudio ? window.RLStudio.selected : state.view === 'career' && window.RLCareer && window.RLCareer.themeKey ? window.RLCareer.themeKey() : null;
      const bth = themeOf(bk);
      window.RLBgm.setContext({ key: bk || '', name: (bth && bth.name) || (state.view === 'tournament' && state.T ? state.T.title || '' : '') });
    }
    if (state.arch && state.view !== 'tournament') { state.T = state.arch.T; state.arch = null; } // back from a past event
    const root = document.documentElement;
    { const tt = state.view === 'tournament' && state.T ? (state.T.title || E.FORMATS[state.T.format].name) : state.view === 'career' ? 'Career' : state.view === 'studio' ? 'Theme studio' : state.view === 'freestyle' ? 'Freestyle' : state.view === 'gallery' ? 'Theme gallery' : state.view === 'teamdecals' ? 'Decal gallery' : state.view === 'builder' ? 'Tournament builder' : state.view === 'world' ? 'Custom worlds' : state.view === 'setup' ? 'Custom tournament' : state.view === 'teams' ? 'Teams' : state.view === 'team' ? (getTeam(state.ui.teamId || '').name || 'Team') : '';
      baseTitle = tt ? tt + ' · RL Esports Simulator' : 'RL Esports Simulator';
      const un = state.view === 'career' && window.RLCareer && window.RLCareer.unread ? window.RLCareer.unread() : 0;
      document.title = (un ? `(${Math.min(99, un)}) ` : '') + baseTitle; liveTitle(); }
    root.classList.toggle('menu-home', state.view === 'home'); // the home menu carries its own top bar, tabs and credits
    root.dataset.view = state.view; // menu-styled pages (tournament, career) hook their look on this
    root.classList.toggle('ev', !!pth);
    root.classList.toggle('ev-art', !!(pth && pth.art));
    ['--e1', '--e2', '--e3', '--e-on'].forEach((k, i) => (pth ? root.style.setProperty(k, [pth.a, pth.b, pth.c, pth.on || '#fff'][i]) : root.style.removeProperty(k)));
    if (pth) root.style.setProperty('--e3-on', lightHex(pth.c) ? '#0b1022' : '#fff'); else root.style.removeProperty('--e3-on');
    // strict event palettes: the menu's highlight colour becomes the event's own (its accent, or its main colour when the accent is too pale)
    if (pth) root.style.setProperty('--mn-hl', lightHex(pth.c) ? pth.a : pth.c); else if (accentHex(state.settings).toLowerCase() !== ACCENTS.vermilion.c) root.style.setProperty('--mn-hl', accentHex(state.settings)); else root.style.removeProperty('--mn-hl');
    if (pth && pth.art) root.style.setProperty('--ev-art', `url(${pth.art})`); else root.style.removeProperty('--ev-art');
    { const mp = pth && pth.motif && window.RLMotif ? window.RLMotif.css(pth.motif) : null; if (mp) root.style.setProperty('--ev-pat', mp); else root.style.removeProperty('--ev-pat'); root.classList.toggle('ev-pat', !!mp); }
    // the host city's own style kit (panels, corners, headings, accents, backdrop lighting)
    { const want = pth && pth.motif && window.RLStyleKit ? window.RLStyleKit.classes(pth.motif) : [];
      [...root.classList].filter((c) => /^sk-[pcham]\d$/.test(c) && !want.includes(c)).forEach((c) => root.classList.remove(c)); want.forEach((c) => root.classList.add(c)); }
    app.classList.toggle('event-theme', !!th);
    app.classList.toggle('has-art', !!(th && th.art));
    if (th && th.art) { app.style.setProperty('--e-art', `url(${th.art})`); app.style.setProperty('--e-pos', th.pos || 'center'); } else { app.style.removeProperty('--e-art'); app.style.removeProperty('--e-pos'); }
    ['--e1', '--e2', '--e3', '--e-on'].forEach((k, i) => (th ? app.style.setProperty(k, [th.a, th.b, th.c, th.on || '#fff'][i]) : app.style.removeProperty(k)));
    document.querySelectorAll('.topnav [data-v]').forEach((b) => b.classList.toggle('active', b.dataset.v === (state.view === 'teams' || state.view === 'team' ? 'teams' : state.view === 'career' ? 'career' : 'home')));
    if (state.view === 'tournament') renderTournament();
    else if (state.view === 'setup') renderSetup();
    else if (state.view === 'teams') renderTeamsPage();
    else if (state.view === 'team') renderTeamPage();
    else if (state.view === 'career') window.RLCareer.render(app);
    else if (state.view === 'studio' && window.RLStudio) window.RLStudio.render(app);
    else if (state.view === 'builder' && window.RLBuilder) window.RLBuilder.render(app);
    else if (state.view === 'world' && window.RLWorld) window.RLWorld.render(app);
    else if (state.view === 'gallery') renderGallery();
    else if (state.view === 'freestyle' && window.RLFree) window.RLFree.page(app, { render, toast, stadium: fzStadium });
    else if (state.view === 'teamdecals' && window.RLDecals) renderTeamDecals();
    else { state.view = 'home'; renderHome(); }
    // page entrance animation: only when the page (or tournament / stage tab / archive season) changes.
    // Worked out after rendering (views pick defaults such as the stage tab while they render); the class is
    // applied before the browser paints, so the new content still animates in.
    const pageKey = [state.view, state.view === 'team' ? state.ui.teamId : '', state.view === 'tournament' && state.T ? (state.T.title || '') + (state.T.teams || []).length : '', state.ui.stageTab || '', state.ui.archive || '', state.ui.browseSeason || ''].join('|');
    app.classList.toggle('pg-enter', pageKey !== lastPageKey);
    lastPageKey = pageKey;
  }
  function persistRender() { save(); render(); }

  function startTournament() {
    const s = state.setup;
    if (s.teams.length !== s.size) return;
    launch(s, s.title || null, s.theme ? { theme: s.theme } : null);
  }

  /* ---------------- Events ---------------- */
  document.addEventListener('click', (ev) => {
    if (ev.target.matches('[data-backdrop]')) { closeModal(); return; }
    const el = ev.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const a = el.dataset.action, v = el.dataset.v, id = el.dataset.id;
    const s = state.setup;
    if (a.startsWith('sd-') && window.RLStudio && window.RLStudio.onAction(a, v, el)) return;
    if (a.startsWith('bt-') && window.RLBuilder && window.RLBuilder.onAction(a, v, el)) return;
    if (a === 'wd-new') achUnlock('world');
    if (a === 'career-viewer' || a === 'career-pick' || a === 'career-orggo' || a === 'pro-start') setTimeout(() => { try { if (Object.keys(localStorage).some((k) => /^rlsim\.career\.v1/.test(k))) achUnlock('career'); } catch (e) { /* storage */ } }, 300);
    if (a.startsWith('wd-') && window.RLWorld && window.RLWorld.onAction(a, v, el)) return;
    if (a.startsWith('fz-') && window.RLFree && window.RLFree.onAction(a, el)) return;
    if ((a.startsWith('career-') || a.startsWith('mk-') || a.startsWith('th-') || a.startsWith('x-') || a.startsWith('pro-') || a.startsWith('nr-')) && a !== 'career-out-sim' && window.RLCareer.onAction(a, el)) return;
    switch (a) {
      case 'career-out-sim': { closeModal(); const T = state.T; T.managedOutShown = true; T.championShown = true; window.RLCareer.simRest(T); save(); go('career'); break; }
      case 'close-modal': closeModal(); break;
      case 'go-setup': ev.preventDefault(); go(state.T && /^bt-/.test(state.T.theme || '') ? 'builder' : state.T && ((state.T.cfg && state.T.cfg.custom) || state.T.side || state.T.from === 'home') ? 'home' : 'setup'); break;
      case 'go-home': ev.preventDefault(); state.ui.homePath = []; go('home'); break;
      case 'nav': ev.preventDefault(); closeModal(); go(v); break;
      case 'resume': go('tournament'); break;
      case 'comp': openComp(v); break;
      case 'hub-tab': hubGo([v]); break;
      case 'hub-sel': hubSel(v); break;
      case 'hub-step': { const ts = hubTabsOn(), i = Math.max(0, ts.indexOf(hubPath()[0] || hubTab())); hubSel(ts[(i + (+v) + ts.length) % ts.length], +v); break; }
      case 'hub-open': hubGo([hubPath()[0] || hubTab(), v]); break;
      case 'hub-path': hubGo(v.split('|')); break;
      case 'hx-comp': state.ui.hxComp = v; state.ui.compQuery = ''; renderHome(); break;
      case 'hx-all': state.ui.hxAll = !state.ui.hxAll; renderHome(); break;
      case 'hub-back': hubGo(hubPath().slice(0, -1)); break;
      case 'hub-crumb': hubGo(hubPath().slice(0, +v)); break;
      case 'hub-teams': state.ui.rankRegion = v; go('teams'); break;
      case 'hub-clear': state.ui.compQuery = ''; renderHome(); break;
      case 'comp-customise': { const c = competitions().find((x) => x.id === v); presetSetup(c); closeModal(); go('setup'); break; }
      case 'comp-odds': { const c = competitions().find((x) => x.id === v); if (!c) break; const keep = state.setup; presetSetup(c); const cfg = JSON.parse(JSON.stringify(state.setup)); state.setup = keep; openOdds(cfg, { title: 'Title odds · ' + c.name, then: ['Start tournament', 'comp-start', c.id] }); break; }
      case 'comp-start': { const c = competitions().find((x) => x.id === v); presetSetup(c); launch(state.setup, c.name, c.theme ? { theme: c.theme } : null); break; }
      case 'region-league': {
        const ids = rankedTeams().filter((t) => t.region === v).slice(0, 10).map((t) => t.id);
        state.setup = Object.assign(defaultSetup(), { format: 'leaguePlayoffs', size: 10, quickFill: v, teams: ids, title: REGIONS[v] + ' League', theme: 'region-' + v.toLowerCase() });
        go('setup'); toast(REGIONS[v] + ' League loaded — adjust anything, then start.'); break;
      }
      case 'custom-tourn': if (state.setup && state.setup.preset) state.setup = defaultSetup(); go('setup'); break; // (a preset left behind - 128-team knockout, a league - is not a custom tournament: start fresh)
      case 'mega': {
        const pool = koPool(v === 'reroll').map((t) => koTeam(t.id)).filter(Boolean).sort((a, b) => b.ovr - a.ovr);
        if (!pool.length) { toast('The team list is still loading. Try again in a moment.'); break; }
        state.setup = Object.assign(defaultSetup(), { format: 'knockout', size: pool.length, quickFill: 'top', title: 'All-teams knockout', preset: 'mega' });
        state.setup.teams = pool.map((t) => t.id); go('setup');
        if (v === 'reroll') toast('New squads dealt for every club without a current roster.');
        break;
      }
      case 'build-league': state.setup = Object.assign(defaultSetup(), { format: 'league', size: 10, legs: 2, quickFill: 'top', title: null, preset: 'league' }); go('setup'); toast('Pick a field with Add teams or Auto-fill, then start the season.'); break;
      case 'custom-match': openCustomMatch(); break;
      case 'h2h': openH2H(el.dataset.id || null, null); break;
      case 'h2h-swap': { const a = state.ui.h2hA; state.ui.h2hA = state.ui.h2hB; state.ui.h2hB = a; openH2H(); break; }
      case 'h2h-run': openH2H(); break;
      case 'h2h-play': { const A = state.ui.h2hA, B = state.ui.h2hB; closeModal(); launch(Object.assign(defaultSetup(), { format: 'knockout', size: 2, teams: [A, B], seriesBo: 7, finalBo: 7, custom: true }), 'Head to head'); break; }
      case 'side-mode': openSide(+v); break;
      case 'side-start': startSide(v); break;
      case 'side-reset': { const S = state.settings.side || {}; if (S[curSeason()]) delete S[curSeason()][v]; save(); openSide(+v); render(); break; }
      case 'custom-match-start': {
        const A = $('#cmA').value, B = $('#cmB').value;
        if (A === B) { toast('Pick two different teams.'); break; }
        const bo = +$('#cmBo').value;
        launch(Object.assign(defaultSetup(), { format: 'knockout', size: 2, teams: [A, B], seriesBo: bo, finalBo: bo, simStyle: $('#cmSim').value, custom: true }), 'Custom match');
        break;
      }
      case 'rank-region': state.ui.rankRegion = v; if (el.dataset.tab) { state.ui.rankTab = el.dataset.tab; window.scrollTo(0, 0); } render(); break;
      case 'rank-tab': state.ui.rankTab = v; state.ui.rankQuery = ''; render(); break; case 'rank-mode': state.ui.rankMode = +v; render(); break; case 'rank-more': { const y = window.scrollY; state.ui.rankN += 40; render(); window.scrollTo(0, y); break; }
      case 'gal-more': { const y = window.scrollY; state.ui.galN = (state.ui.galN || 60) + 60; render(); window.scrollTo(0, y); break; }
      case 'set-season': state.settings.season = v; save(); render(); break;
      case 'archive': state.ui.archive = v; render(); break;
      case 'browse-season': state.settings.season = v; save(); openBrowse(); break;
      case 'discard-t': stopLive(); state.T = null; persistRender(); toast('Saved tournament deleted.'); break;
      case 'format': s.title = null; s.format = v; if (v === 'major') s.size = 16; snapSize(); s.overrides = {}; if (s.teams.length) s.teams = s.quickFill === 'random' ? s.teams : arrangeForFormat(s.teams); persistRender(); break;
      case 'brand-open': openBrand(); break;
      case 'brand-pick': s.theme = v || null; closeModal(); persistRender(); break;
      case 'brand-studio': closeModal(); if (window.RLStudio && s.theme) window.RLStudio.selected = s.theme; go('studio'); break;
      case 'home-career-new': { state.ui.csStart = null;
        if (!window.RLCareer.has()) { go('career'); break; }
        // the current career stays in its slot; the new one gets an empty slot
        if (window.RLCareer.newSave()) { go('career'); toast('Your previous career is saved. Switch back any time from Career saves.'); }
        else { window.RLCareer.openSaves(); toast(`All ${window.RLCareer.maxSaves} save slots are in use. Delete one to start another career.`); }
        break;
      }
      case 'home-pro-new': { state.ui.csStart = null;
        state.ui.proNew = true; state.ui.proForm = null;
        if (window.RLCareer.has() && !window.RLCareer.newSave()) { state.ui.proNew = false; window.RLCareer.openSaves(); toast(`All ${window.RLCareer.maxSaves} save slots are in use. Delete one to start another career.`); break; }
        go('career'); break;
      }
      case 'home-career-new-ok': window.RLCareer.end(); closeModal(); toast('Career ended. Choose how to start your new one.'); go('career'); break;
      case 'top-goals': openTopGoals(); break;
      case 'season-watch': watchSeason(+v); break;
      case 'top-back': openChampion(true); break;
      case 'top-watch': { const box = !!el.closest('#tgBox'); watchTop(+v, box ? () => openChampion(true) : openTopGoals); break; }
      case 'replay-ceremony': closeModal(); if (state.T && state.T.champion) playCeremony(state.T, () => openChampion(true)); break;
      case 'format-info': { const f = E.FORMATS[v]; openModal(`${modalHead(f.name, f.short)}<div class="modal-body"><p>${esc(f.desc)}</p><p class="help">Field sizes: ${E.validSizes(v, s).join(', ')} teams.</p></div><div class="modal-foot"><button class="btn primary" data-action="format" data-v="${v}" onclick="">Use this format</button></div>`, { size: 'sm' }); break; }
      case 'browse': openBrowse(); break;
      case 'browse-region': state.ui.browseRegion = v; openBrowse(); break;
      case 'toggle-team': toggleTeam(id); openBrowse(); break;
      case 'remove-team': toggleTeam(id); render(); break;
      case 'autofill': autoFill(s.teams.length === s.size); break;
      case 'randomise': s.teams = E.shuffle(s.teams); s.overrides = {}; persistRender(); break;
      case 'clear-teams': { const prev = { teams: s.teams.slice(), managed: s.managed, overrides: s.overrides }; s.teams = []; s.managed = ''; s.overrides = {}; persistRender(); toast('Teams cleared.', { label: 'Undo', fn: () => { Object.assign(s, prev); persistRender(); } }); break; }
      case 'create-team': openTeamEditor(null); break;
      case 'edit-team': openTeamEditor(id); break;
      case 'maps': openMaps(v); break;
      case 'team-page': state.ui.teamId = id; go('team'); break;
      case 'save-team': saveTeamForm(id || null); break;
      case 'delete-custom': state.customTeams = state.customTeams.filter((t) => t.id !== id); s.teams = s.teams.filter((x) => x !== id); invalidateTeams(); closeModal(); persistRender(); break;
      case 'reset-team': delete state.teamEdits[id]; invalidateTeams(); closeModal(); persistRender(); break;
      case 'team-ratings': openRatings(); break;
      case 'reset-ratings': { const ids = state.view === 'tournament' && state.T ? state.T.teams : s.teams; ids.forEach((x) => { if (state.teamEdits[x]) delete state.teamEdits[x].players; }); invalidateTeams(); save(); openRatings(); break; }
      case 'edit-players': openPlayers(); break;
      case 'save-players': savePlayers(id); break;
      case 'pstats': openStats(JSON.parse(el.dataset.p)); break;
      case 'pstats-edit': openStatsEditor(statsAt); break;
      case 'pstats-back': openStats(statsAt); break;
      case 'pstats-save': saveStats(); break;
      case 'pstats-reset': saveStats(true); break;
      case 'open-draw': state.ui.swapSel = null; openDraw(); break;
      case 'draw-tab': state.ui.drawTab = v; openDraw(); break;
      case 'draw-shuffle': s.teams = E.shuffle(s.teams); s.overrides = {}; save(); openDraw(); break;
      case 'draw-seed': s.teams = arrangeForFormat(s.teams); s.overrides = {}; save(); openDraw(); break;
      case 'swap': {
        const i = +el.dataset.i;
        if (state.ui.swapSel == null) state.ui.swapSel = i;
        else { const j = state.ui.swapSel; [s.teams[i], s.teams[j]] = [s.teams[j], s.teams[i]]; state.ui.swapSel = null; s.overrides = {}; save(); }
        openDraw(); break;
      }
      case 'edit-match': ev.stopPropagation(); openEditMatch(id, el.dataset.t === '1'); break;
      case 'save-override': saveOverride(id, el.dataset.t === '1'); break;
      case 'clear-override': { const store = el.dataset.t === '1' ? state.T.overrides : s.overrides; delete store[id]; save(); closeModal(); break; }
      case 'save-preset': download('rl-tournament-preset.json', { kind: 'rlsim-preset', v: 1, setup: s, customTeams: state.customTeams.filter((t) => s.teams.includes(t.id)), teamEdits: state.teamEdits }); break;
      case 'import-preset': importPreset(); break;
      case 'start': startTournament(); break;
      // tournament
      case 'feature': if (live) { toast('Finish or reveal the live series first.'); break; } state.T.featured = id; render(); document.getElementById('matchCentre')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); break;
      case 'feature-next': state.T.featured = null; render(); break;
      case 'play-live': startLive(id); break;
      case 'sim-one': { const u = simSnap(); const m = state.T.matches[id]; simMatches([m]); render(); afterResults(); simUndo(u, 'Series simulated'); break; }
      case 'sim-day': { const u = simSnap(); simDay(); simUndo(u, 'Round simulated'); break; }
      case 'sim-all': { const u = simSnap(); simAll(); simUndo(u, 'Everything simulated'); break; }
      case 'live-pause': if (live) { live.playing = !live.playing; el.textContent = live.playing ? 'Pause' : 'Resume'; } break;
      case 'live-speed': if (live) { live.speed = +v; state.settings.speed = +v; save(); el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === el)); } break;
      case 'live-view': state.settings.view = v === '2d' ? '2d' : '3d'; save(); if (live) { live.no3d = false; } render(); break;
      case 'live-cam': state.settings.cam = v; save(); if (live && live.view) live.view.setCam(v); el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === el)); break;
      case 'live-physics': state.settings.physics = state.settings.physics === false; save(); render(); break;
      case 'live-replays': state.settings.replays = state.settings.replays === false; save(); if (live && live.view) live.view.setReplays(state.settings.replays); el.classList.toggle('on', state.settings.replays); el.setAttribute('aria-pressed', String(state.settings.replays)); el.textContent = 'Goal replays: ' + (state.settings.replays ? 'on' : 'off'); break;
      case 'live-fullscreen': pitchFullscreen(); break;
      case 'fs-tap': { const b = document.querySelector(`#matchCentre .live-bar [data-action="${v}"]${el.dataset.to ? `[data-v="${el.dataset.to}"]` : ''}`); if (b) b.click(); wakeCtl(); break; }
      case 'rewatch': startRewatch(id); break;
      case 'rw-game': rewatchGame(+v); break;
      case 'rw-skip': rwSkip(+v); break;
      case 'rw-prev': rwGoal(-1); break;
      case 'rw-next': rwGoal(1); break;
      case 'rw-goal': if (live && live.rewatch && goalsOf(live.res.games[live.gi])[+v]) rwSeek(live.gi, goalLead(live.res.games[live.gi], +v)); break;
      case 'arch-open': openArchived(v); break;
      case 'arch-list': openArchiveList(id, v); break;
      case 'live-skip-game': if (live && live.rewatch) { endLiveGame(); break; } if (live) { const g = live.res.games[live.gi]; if (!live.playingOut && live.ei >= g.events.length && live.t >= (g.ot ? 300 + g.otTime : 300) - 0.02 && (g.ot || g.ga !== g.gb)) { live.pauseUntil = 0; live.needKick = false; live.playing = true; break; } /* already decided: only its celebration is left */ if (live.phys && g.phys) { if (!live.playingOut) physPlayOut(false); break; } live.t = g.ot ? 300 + g.otTime : 300; live.pauseUntil = 0; live.playing = true; } break;
      case 'live-reveal': if (live) finishLive(); break;
      case 'view-mode': state.settings.mode = v; save(); render(); break;
      case 'playstyle': state.T.playstyle = v; save(); render(); break;
      case 'leader-tab': state.ui.leaderTab = v; render(); break;
      case 'stage-tab': state.ui.stageTab = v; render(); break;
      case 'trun-pick': state.ui.filter = v; render(); break;
      case 'toggle-groups': state.ui.hideGroups = !state.ui.hideGroups; render(); break;
      case 'show-champion': openChampion(); break;
      case 'replay-team': { const T0 = state.T; const cfg = Object.assign({}, T0.cfg || s, { managed: T0.cfg ? T0.cfg.managed : T0.managed }); closeModal(); state.T = null; launch(cfg, T0.title); break; }
      case 'continue-neutral': state.T.managed = null; closeModal(); save(); render(); afterResults(); break;
      case 'run-it-back': { const T0 = state.T; closeModal(); state.T = null; const ex = {}; if (T0.theme) ex.theme = T0.theme; if (T0.side) ex.side = { n: T0.side.n, reg: T0.side.reg, season: T0.side.season }; launch(T0.cfg || s, T0.title, ex); break; }
      case 'champ-fixtures': { closeModal(); state.ui.filter = getTeam(state.T.champion).name; state.ui.stageTab = state.T.stages[0].id; render(); break; }
      case 'export-results': {
        const T = state.T;
        download('rl-tournament-results.json', { champion: teamName(T.champion), runnerUp: T.runnerUp && teamName(T.runnerUp), format: E.FORMATS[T.format].name, series: T.order.map((mid) => T.matches[mid]).filter((m) => m.result && !m.result.bye).map((m) => ({ stage: m.label, a: teamName(m.a), b: teamName(m.b), score: m.result.sa + '-' + m.result.sb, games: m.result.games.map((g) => g.ga + '-' + g.gb + (g.ot ? ' OT' : '')) })), players: Object.values(T.stats).filter((p) => p && p.name).map((p) => Object.assign({}, p, { team: teamName(p.team) })) });
        break;
      }
      case 'open-settings': openSettings(); break;
      case 'decals': openDecals(v || null); break;
      case 'tdc-kind': state.ui.tdcKind = v; render(); break;
      case 'tdc-reg': state.ui.tdcReg = v; render(); break;
      case 'tdc-kit': state.ui.tdcKit = +v; render(); break;
      case 'tdc-more': tdcMake(12); render(); break;
      case 'tdc-open': if (TDC && TDC.list[+v]) { const l = TDC.list; closeModal(); if (l[+v].t) openTeamDecal(l[+v].t, l, +v); else openPreset(l[+v], l, +v); } break;
      case 'tdc-tab': if (el.dataset.go) { state.ui.tdcTab = v; closeModal(); go('teamdecals'); break; } state.ui.tdcTab = v; state.ui.tdcQ = ''; render(); break;
      case 'tdc-look': state.ui.tdcLook = v; render(); break;
      case 'tdc-era': state.ui.tdcEra = v; render(); break;
      case 'ev-cars': openEventCars(state.T); break;
      case 'ev-car': if (EVC[+v]) openEventCar(state.T, EVC, +v); break;
      case 'tdc-give': closeModal(); openDecals(); if (DC) { DC.give = +v; dcPaint(); } break;
      case 'tdc-team': { const t = allTeams().find((x) => x.id === v); if (t) openTeamDecal(t); break; }
      case 'dc-mode': case 'dc-pick': case 'dc-random': case 'dc-reset': case 'dc-clear': case 'dc-who': case 'dc-side': case 'dc-host': dcAction(a, v, el); break;
      case 'save-settings': state.settings.speed = +$('#setSpeed').value; state.settings.mode = $('#setMode').value; if ($('#setMotion')) state.settings.motion = $('#setMotion').value; if ($('#setIntros')) { const v = $('#setIntros').value; state.settings.autoIntros = v !== 'off'; state.settings.introLen = v === 'off' ? (state.settings.introLen || 'full') : v; applyIntroPrefs(); } if ($('#setWake')) state.settings.wake = $('#setWake').checked; if ($('#setBuzz')) state.settings.buzz = $('#setBuzz').checked; if ($('#setConfirm')) state.settings.confirmLeave = $('#setConfirm').checked; if (window.RLSfx && $('#setSfx')) window.RLSfx.set({ on: $('#setSfx').checked, vol: +$('#setVol').value / 100, music: $('#setMusic').checked, mvol: +$('#setMVol').value / 100, bgm: $('#setBgm').checked, bvol: +$('#setBVol').value / 100 }); syncSfxBtn(); applyDisplay(); closeModal(); persistRender(); break;
      case 'sfx-toggle': if (window.RLSfx) { window.RLSfx.toggle(); syncSfxBtn(); toast(window.RLSfx.on ? 'Sound effects on' : 'Sound effects off'); if (state.view === 'home') renderHome(); } break;
      case 'jump': openJump(); break;
      case 'fav-team': { const f = favs(), i = f.indexOf(v); if (i >= 0) f.splice(i, 1); else f.unshift(v); save(); toast(i >= 0 ? v + ' removed from your favourites.' : '★ ' + v + ' added to your favourites. Find them first in Quick jump (Ctrl+K).'); render(); break; }
      case 'whats-new': closeModal(); openWhatsNew(); break;
      case 'set-bg': { const c = el.dataset.c; if (okColor(c)) { state.settings.bg = c.toLowerCase() === BG_PRESETS.navy[1] ? null : c; applyDisplay(); save(); bindColourSync(); } break; }
      case 'reset-colours': state.settings.accent = 'vermilion'; state.settings.accentHex = null; state.settings.bg = null; applyDisplay(); save(); bindColourSync(); toast('Colours reset.'); break;
      case 'set-accent': if (ACCENTS[v]) { state.settings.accent = v; el.parentElement.querySelectorAll('.acc-sw').forEach((b) => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); applyDisplay(); save(); bindColourSync(); if (v !== 'vermilion') achUnlock('accent'); } break;
      case 'hx-open': openTrophyRoom(); break;
      case 'gal-pick': if (state.view !== 'gallery') { state.ui.galPick = v || null; go('gallery'); window.scrollTo({ top: 0 }); break; } state.ui.galPick = v && v !== state.ui.galPick ? v : null; render(); break;
      case 'gal-kind': state.ui.galKind = v; state.ui.plN = 30; render(); break;
      case 'pl-more': state.ui.plN = (state.ui.plN || 30) + 30; render(); break;
      case 'pl-play': {
        const [k, i] = String(v).split('|');
        if (window.RLSfx && !window.RLSfx.bgm) { window.RLSfx.set({ bgm: true }); toast('Background music turned on (Settings → Background music).'); }
        state.ui.galListen = k; render();
        if (window.RLBgm) { window.RLBgm.select(+i || 0); setTimeout(() => { if (state.view === 'gallery' && state.ui.galKind === 'pl') render(); }, 120); }
        break;
      }
      case 'gal-listen': {
        const was = state.ui.galListen; state.ui.galListen = v && v !== was ? v : null;
        if (state.ui.galListen && window.RLSfx && !window.RLSfx.bgm) { window.RLSfx.set({ bgm: true }); toast('Background music turned on (Settings → Background music).'); }
        if (state.view !== 'gallery') { go('gallery'); window.scrollTo({ top: 0 }); } else render();
        break;
      }
      case 'gal-intro': { let k = v; if (k === '*random') { const hs = galList().filter((x) => x.kind === 'host'); k = hs.length ? hs[Math.floor(Math.random() * hs.length)].k : null; } if (k) playHostIntro(k); break; }
      case 'gal-reg': state.ui.galReg = v; render(); break;
      case 'gal-use': if (THEMES[v]) { state.setup.theme = v; state.ui.galPick = null; save(); go('setup'); toast((THEMES[v].name || 'Theme') + ' set for your custom tournament.'); } break;
      case 'dr-open': openDraft(); break;
      case 'fn-open': openFantasy(); break;
      case 'fn-toggle': fnToggle(v); break;
      case 'fn-lock': fnLock(); break;
      case 'fn-fit': state.ui.fnFit = !state.ui.fnFit; openFantasy(); break;
      case 'fn-result': openFantasyResult(); break;
      case 'recap-open': openRecap(); break;
      case 'dr-start': drStart(); break;
      case 'dr-pick': drPick(v); break;
      case 'dr-reg': state.ui.drReg = v; openDraft(); break;
      case 'dr-reset': DR = null; drSave(); invalidateTeams(); openDraft(); break;
      case 'dr-play': if (DR && drMade() >= drTotal()) { closeModal(); invalidateTeams(); const bo = +v === 5 ? 5 : 7; launch(Object.assign(defaultSetup(), { format: 'knockout', size: 2, teams: ['dr:you', 'dr:ai'], seriesBo: bo, finalBo: bo, simStyle: 'standard', custom: true }), 'All-Star Draft'); } break;
      case 'dy-open': openDaily(); break;
      case 'dy-pick': state.ui.dyPick = v; openDaily(); break;
      case 'dy-reveal': dyReveal(); break;
      case 'dy-play': { const ids = dyField(dyToday()); closeModal(); launch(dyCfg(ids), 'Daily challenge · ' + new Date().toLocaleDateString()); break; }
      case 'ach-open': openAch(); break;
      case 'hx-clear': confirmBox('Clear your tournament history?', 'The trophy room is emptied. Achievements stay unlocked.', 'Clear', () => { hxSave([]); openTrophyRoom(); }); break;
      case 'pk-open': openPick(); break;
      case 'pk-save': savePick(); break;
      case 'pk-record': openPickRecord(); break;
      case 'share-card': shareCard(); break;
      case 'set-text': state.settings.textSize = v; el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === el)); applyDisplay(); save(); break;
      case 'backup-all': {
        const data = {};
        try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('rlsim')) data[k] = localStorage.getItem(k); } } catch (e) { toast('Storage is blocked in this browser.'); break; }
        const d = new Date(), stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        download('rl-sim-backup-' + stamp + '.json', { kind: 'rlsim-backup', v: 1, savedAt: d.toISOString(), data });
        break;
      }
      case 'restore-all':
        openModal(`${modalHead('Restore from backup', 'Choose a backup file, or paste its text. This replaces everything saved in this browser.')}
          <div class="modal-body"><div class="field"><label for="bkFile">Backup file</label><input class="input" type="file" id="bkFile" accept="application/json,.json" /></div><textarea class="input mono" id="bkText" rows="6" style="width:100%;font-size:12px" placeholder='{"kind":"rlsim-backup", ...}' aria-label="Backup text"></textarea></div>
          <div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" data-action="restore-go">Replace my data</button></div>`, { size: 'md' });
        $('#bkFile').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) f.text().then((t) => { $('#bkText').value = t; }); });
        break;
      case 'restore-go': {
        let b; try { b = JSON.parse($('#bkText').value); } catch (e) { b = null; }
        if (!b || b.kind !== 'rlsim-backup' || !b.data || typeof b.data !== 'object') { toast('That is not a simulator backup file.'); break; }
        stopLive();
        try {
          Object.keys(localStorage).filter((k) => k.startsWith('rlsim')).forEach((k) => localStorage.removeItem(k));
          Object.entries(b.data).forEach(([k, val]) => { if (k.startsWith('rlsim') && typeof val === 'string') localStorage.setItem(k, val); });
        } catch (e) { toast('Could not write to storage in this browser.'); break; }
        location.hash = ''; location.reload();
        break;
      }
      case 'reset-all':
        openModal(`${modalHead('Reset all saved data?', 'This deletes your setup, custom teams, roster edits and saved tournament in this browser.')}<div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" data-action="reset-confirm">Delete everything</button></div>`, { size: 'sm' });
        break;
      case 'reset-confirm': stopLive(); try { localStorage.removeItem(STORE_KEY); } catch (e) { /* storage blocked */ } location.reload(); break;
      case 'dl-json': {
        try { const url = URL.createObjectURL(new Blob([$('#jsonOut').value], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = v || 'rl-sim.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); toast('Download started.'); } catch (e) { toast('Downloads are blocked here. Use Copy instead.'); }
        break;
      }
      case 'clear-caches': {
        const keep = state.T && (state.T.teams || []).some((id) => String(id).startsWith('ko:'));
        try { Object.keys(localStorage).filter((k) => /koPool|cache|Cache/i.test(k)).forEach((k) => { if (!(keep && k === KO_KEY)) localStorage.removeItem(k); }); } catch (e) { /* blocked */ }
        if (!keep) { koList = null; koCache = {}; }
        toast(keep ? 'Caches cleared (the all-teams knockout in progress keeps its field).' : 'Caches cleared.');
        const m = document.querySelector('.stor'); if (m) m.outerHTML = storageMeter();
        break;
      }
      case 'copy-results': {
        const T = state.T; if (!T || !T.champion) break;
        const nm = (id) => (getTeam(id) || {}).name || '?', { ms } = champRun(T), fin = ms[ms.length - 1];
        const rows = Object.values(T.stats || {}).filter((x) => x && x.name), mvp = rows.filter((x) => x.team === T.champion).sort((a, b) => b.score - a.score)[0], top = rows.slice().sort((a, b) => b.g - a.g)[0];
        const lines = [`🏆 ${T.title || E.FORMATS[T.format].name} (${entrants(T)})`, `Champions: ${nm(T.champion)}`];
        if (fin && fin.result) { const opp = fin.a === T.champion ? fin.b : fin.a, w = fin.a === T.champion ? fin.result.sa : fin.result.sb, l = fin.a === T.champion ? fin.result.sb : fin.result.sa; lines.push(`Final: ${nm(T.champion)} ${w}–${l} ${nm(opp)}`); }
        if (mvp) lines.push(`MVP: ${mvp.name}`); if (top && top.g) lines.push(`Top scorer: ${top.name} (${top.g} goals)`);
        lines.push('Simulated in RL Esports Simulator');
        const txt = lines.join('\n');
        try { navigator.clipboard.writeText(txt).then(() => toast('Results copied.'), () => toast('Copying was blocked by the browser.')); } catch (e) { toast('Copying was blocked by the browser.'); }
        break;
      }
      case 'copy-json': {
        const ta = $('#jsonOut');
        const done = () => toast('Copied to clipboard.');
        const fallback = () => { ta.focus(); ta.select(); toast('Press Ctrl/Cmd+C to copy.'); };
        try { navigator.clipboard.writeText(ta.value).then(done, fallback); } catch (e) { fallback(); }
        break;
      }
      case 'paste-import': {
        try { applyPreset(JSON.parse($('#jsonIn').value)); closeModal(); } catch (e) { toast('That text is not a valid preset.'); }
        break;
      }
      case 'gd-go': { closeModal(); const x = document.createElement('button'); x.dataset.action = el.dataset.a; if (v) x.dataset.v = v; document.body.appendChild(x); x.click(); x.remove(); break; }
      case 'rank-open': state.ui.rankTab = v; state.ui.rankRegion = 'all'; go('teams'); break;
      case 'open-guide': openGuide(); break;
    }
    if (a === 'format' && modalRoot.innerHTML) closeModal();
  });

  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset && el.dataset.careerRoll) { state.ui.roll = el.value; render(); return; }
    if (el.dataset && el.dataset.seasonSelect) {
      state.settings.season = el.value; save();
      if (el.dataset.seasonSelect === 'browse-season') openBrowse(); else render();
      return;
    }
    const k = el.dataset && el.dataset.bind;
    if (!k) return;
    const s = state.setup;
    if (el.type === 'checkbox') s[k] = el.checked;
    else if (['size', 'groupSize', 'advance', 'legs'].includes(k)) s[k] = +el.value;
    else s[k] = el.value;
    if (k === 'groupSize') { snapSize(); s.advance = Math.min(s.advance, s.groupSize - 1); if (s.teams.length) s.teams = arrangeForFormat(s.teams); }
    if (['size', 'format', 'groupSize', 'legs'].includes(k) && !(k === 'size' && s.preset === 'mega')) s.title = null;
    if (k === 'size') { if (s.teams.length > s.size) toast('Removed ' + (s.teams.length - s.size) + ' team(s) to fit the new field.'); snapSize(); }
    if (['size', 'groupSize', 'advance', 'legs', 'seriesBo', 'finalBo', 'thirdPlace'].includes(k)) s.overrides = {};
    persistRender();
  });

  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'teamFilter') {
      state.ui.filter = ev.target.value;
      const pos = ev.target.selectionStart;
      render();
      const n = $('#teamFilter'); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
    }
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && modalRoot.innerHTML) { closeModal(); return; }
    if (ev.key === 'Escape' && live && live.full) { setFull(false); return; }
    const tg = ev.target, typing = tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName));
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'k' || ev.key === 'K')) { ev.preventDefault(); if (!document.querySelector('.cut, .side-cer')) openJump(); return; }
    // F: fullscreen for the live viewer and the ceremonies / intros
    if ((ev.key === 'f' || ev.key === 'F') && !typing && !ev.ctrlKey && !ev.metaKey && !ev.altKey && (document.querySelector('.cut, .side-cer') || (live && document.getElementById('matchCentre')))) {
      ev.preventDefault();
      if (live && document.getElementById('pitchWrap') && !document.querySelector('.cut, .side-cer')) { pitchFullscreen(); return; }
      try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) { toast('Fullscreen is not available here.'); }
      return;
    }
    const covered = !!document.querySelector('.cut, .side-cer');
    if (!typing && !covered && !ev.ctrlKey && !ev.metaKey) {
      if (ev.altKey && (ev.key === 'h' || ev.key === 'H' || ev.code === 'KeyH')) { ev.preventDefault(); closeModal(); go('home'); return; }
      if (!ev.altKey && !modalRoot.innerHTML) {
        if (ev.key === '?') { ev.preventDefault(); openShortcuts(); return; }
        if (ev.key === '/' && state.view !== 'home') { const box = [...app.querySelectorAll('input[type=search], input[id$="Q"], input[id*="Filter"], input[id*="Query"], .search input')].find((x) => x.offsetParent); if (box) { ev.preventDefault(); box.focus(); box.select(); return; } }
        if (ev.key === 'm' || ev.key === 'M') { const b = document.getElementById('sfxBtn'); if (b) b.click(); return; }
        if (state.view === 'tournament' && state.T && !live && (ev.key === 's' || ev.key === 'S')) { const b = document.querySelector(`[data-action="${ev.shiftKey ? 'sim-all' : 'sim-day'}"]:not([disabled])`); if (b) { ev.preventDefault(); b.click(); } return; }
        if (state.view === 'tournament' && (ev.key === 'u' || ev.key === 'U') && lastUndo) { ev.preventDefault(); const f = lastUndo; lastUndo = null; f(); return; }
        // live series controls
        if (live && !live.done && document.getElementById('matchCentre')) {
          const q = (a, v) => document.querySelector(`#matchCentre [data-action="${a}"]${v != null ? `[data-v="${v}"]` : ''}`);
          let b = null;
          if (ev.key === ' ' && !tg.closest('button, a, [role=button]')) b = q('live-pause');
          else if (/^[1-9]$/.test(ev.key) && SPEEDS[+ev.key - 1]) b = q('live-speed', SPEEDS[+ev.key - 1]);
          else if (live.rewatch && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) { const d = ev.key === 'ArrowRight' ? 1 : -1; ev.preventDefault(); if (ev.shiftKey) rwGoal(d); else rwSkip(d * 10); return; }
          else if (ev.key === '[' || ev.key === ']') { const i = SPEEDS.indexOf(live.speed), j = Math.max(0, Math.min(SPEEDS.length - 1, i + (ev.key === ']' ? 1 : -1))); if (j !== i) b = q('live-speed', SPEEDS[j]); }
          else if (ev.key === 'n' || ev.key === 'N') b = q('live-skip-game');
          else if (ev.key === 'r' || ev.key === 'R') b = q('live-reveal');
          else if (ev.key === 'v' || ev.key === 'V') b = q('live-view', state.settings.view === '2d' ? '3d' : '2d');
          else if ((ev.key === 'c' || ev.key === 'C') && window.RLPitch3D) { const cams = window.RLPitch3D.CAMS.map((x) => x[0]), i = cams.indexOf(state.settings.cam || 'auto'); b = q('live-cam', cams[(i + 1) % cams.length]); }
          if (b) { ev.preventDefault(); b.click(); return; }
        }
      }
    }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('[role=button][data-action]')) { ev.preventDefault(); ev.target.click(); }
  });

  // back to top: a small button once a long page has been scrolled a good way down
  {
    const tb = document.createElement('button');
    tb.type = 'button'; tb.className = 'to-top'; tb.setAttribute('aria-label', 'Back to top'); tb.title = 'Back to top'; tb.innerHTML = window.RLIcon('up');
    tb.addEventListener('click', () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    document.body.appendChild(tb);
    let tick = 0;
    window.addEventListener('scroll', () => { if (tick) return; tick = requestAnimationFrame(() => { tick = 0; tb.classList.toggle('on', state.view !== 'home' && window.scrollY > window.innerHeight * 1.2); }); }, { passive: true });
  }

  // a live series pauses while the tab is in the background, so you don't miss the goals
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (live && live.playing) { live.playing = false; live.autoPaused = true; const b = document.querySelector('[data-action="live-pause"]'); if (b) b.textContent = 'Resume'; } }
    else if (live && live.autoPaused) { live.autoPaused = false; toast('Paused while you were away.', { label: 'Resume', fn: () => { const b = document.querySelector('[data-action="live-pause"]'); if (b && live && !live.playing) b.click(); } }); }
  });

  /* ---------------- Quiet polish: fading edges on side-scrolling strips, a scroll line on long pages ---------------- */
  const SCROLLERS = '.table-wrap, .fc-tabs, .archive-seg, .seg, .th-tabs, .gal-tabs, .hub-tabs, .cut-days, .tabs';
  function edgeFade(el) {
    const max = el.scrollWidth - el.clientWidth;
    el.classList.toggle('fx-l', max > 4 && el.scrollLeft > 4);
    el.classList.toggle('fx-r', max > 4 && el.scrollLeft < max - 4);
  }
  function edgeFadeAll() { document.querySelectorAll(SCROLLERS).forEach(edgeFade); }
  document.addEventListener('scroll', (e) => { const el = e.target; if (el && el.matches && el.matches(SCROLLERS)) edgeFade(el); }, true);
  window.addEventListener('resize', () => requestAnimationFrame(edgeFadeAll));
  { const a0 = document.getElementById('app'); if (a0 && window.MutationObserver) { let q = 0; new MutationObserver(() => { if (q) return; q = requestAnimationFrame(() => { q = 0; edgeFadeAll(); }); }).observe(a0, { childList: true, subtree: true }); } }
  { const bar = document.createElement('div'); bar.className = 'scroll-line'; bar.setAttribute('aria-hidden', 'true'); document.body.appendChild(bar);
    let hideT = 0, raf = 0;
    window.addEventListener('scroll', () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max < window.innerHeight * 0.6) { bar.classList.remove('on'); return; } // short pages: no line
      bar.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / max))})`; bar.classList.add('on');
      clearTimeout(hideT); hideT = setTimeout(() => bar.classList.remove('on'), 900); }); }, { passive: true }); }

  /* ---------------- Quality of life: favourites, recently viewed, intro length, screen on, goal buzz, what's new ---------------- */
  function favs() { return (state.settings.favs = Array.isArray(state.settings.favs) ? state.settings.favs : []); }
  function isFav(name) { return favs().includes(name); }
  function noteRecent(name) {
    const r = (state.settings.recent = Array.isArray(state.settings.recent) ? state.settings.recent : []);
    if (r[0] === name) return; const i = r.indexOf(name); if (i >= 0) r.splice(i, 1); r.unshift(name); r.length = Math.min(r.length, 8); save();
  }
  const teamByName = (name) => rankedTeams().find((x) => x.name === name) || allTeams().find((x) => x.name === name);
  function applyIntroPrefs() { window.RLIntroPrefs = { short: state.settings.autoIntros !== false && state.settings.introLen === 'short' }; }
  // keep the screen on while a match plays or an intro runs (phones dim and lock otherwise)
  let wakeLock = null;
  function syncWake() {
    const want = state.settings.wake !== false && !document.hidden && !!((live && live.playing) || document.documentElement.classList.contains('cer-open'));
    if (want && !wakeLock && navigator.wakeLock && navigator.wakeLock.request) { wakeLock = 'pending'; navigator.wakeLock.request('screen').then((l) => { wakeLock = l; l.addEventListener('release', () => { if (wakeLock === l) wakeLock = null; }); }, () => { wakeLock = null; }); }
    else if (!want && wakeLock && wakeLock !== 'pending') { const l = wakeLock; wakeLock = null; l.release().catch(() => {}); }
  }
  setInterval(syncWake, 1500); document.addEventListener('visibilitychange', syncWake);
  function goalBuzz() { if (state.settings.buzz !== false && navigator.vibrate && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) { try { navigator.vibrate([40, 40, 90]); } catch (e) { /* not allowed */ } } }
  const WHATS_NEW = { v: '2027-01-18a', items: [
    ['🤝', 'Goals made by the team', 'The top 10 of a 3v3 event is no longer all solo runs: a teammate’s pass is met in the air, some of them with a flip reset, or it comes off the opponent’s backboard. The player who passed is the one with the assist.'],
    ['✂️', 'Interceptions and kick-off goals', 'An opponent’s ball is picked out of the air and sent back into the net, and some goals come straight from the kick-off. In the replay you see who hit the ball first, and the name of the move lights up at that moment.'],
    ['🧱', 'Triple resets from a wall carry', 'The ball is carried up the side wall and taken off it into the air, and then come three flip resets in a row: flip reset, twist reset, and a flip or barrel reset. Five different goals, two of them finished with a musty flick.'],
    ['🎯', 'Top 10 goals of the season', 'In career mode, awards night now ends with the ten most difficult goals of the whole season, taken from the top 10 of every event. An event can be in it more than once, and every goal can be watched. You also find the list in the season review and, while the season is on, under Replays.'],
    ['🔁', 'More triple resets without a psycho', 'Three flip resets in one attack without a psycho now come from five different run-ups instead of two, one of them off the side wall, with new finishes such as the loop and the carousel. They can now be in the same top 10 as a triple with a psycho.'],
    ['📼', 'Every event has its top 10', 'Career events you only simulated have their top 10 goals too now: open them under Replays.'],
    ['🌪️', 'More triple resets, more ways to get there', 'Three flip resets in one attack now come from twice as many run-ups, and not only after a psycho: the ball can also come up off the floor. Maktuf and Murie resets are new, and mechanics that were missing in your last events come up first.'],
    ['🌀', 'Triple flip resets', 'Three real flip resets in one attack, each one clearly away from the ball in between, and then the finish. Double resets now come off the backboard, the ceiling and the wall, with every kind of finish.'],
    ['🤯', 'Psychos into flip resets', 'A shot comes off a player’s own backboard, he meets it at the halfway line with his wheels and finishes with the flip he just won. There are resets off the ceiling and more real double resets too, and the hardest goals come up more often.'],
    ['🖼️', 'Goal replays show the whole picture', 'The goal of the tournament and the top 10 replays now have the same shape as a live match and always fit on the screen, so the player is never cut off.'],
    ['🌈', 'Ten goals, ten kinds', 'A top 10 is now put together like a casting: a psycho, a pinch, a skim, a ball read off the wall or the ceiling, a ceiling shot, a pop off the roof, a run over the whole pitch and more. No mechanic takes over the list any more. Lists you already have are drawn again.'],
    ['🎬', 'Top 10 goals: the whole move, and names that fit', 'The clips now start with the run-up: up the wall, along the ceiling or the take-off from the ground. A mechanic is only named when it can be seen in the replay, and it lights up at the moment it happens. Lists you already have get new goals.'],
    ['🎨', 'More variety in the goals you watch', 'Players look ahead: they go for a flick, a flip or a turn in mid-air when they see it going in. And a watched match is played a few seconds ahead, so a plain goal can be played again until the same team scores a better one. Who scores and how often stays the same.'],
    ['📚', 'The library of goals has grown', 'More ceiling shots, double taps, skims and pinches, and many more combinations for the top 10.'],
    ['🤯', 'A library of outrageous goals', 'Double and triple flip resets, from one end of the pitch to the other, ceiling shots into a reset, skims, double taps: hundreds of goals played in the physics engine against a defended goal. The top 10 and the goal of the tournament come from there when nobody watched the match. Every goal in a list is different, and there is no waiting any more.'],
    ['🧤', 'Top goals have to beat somebody', 'Every goal of the top 10 and the goal of the tournament now needs a proper flip reset: wheels on the ball, then hit in with that flip. Only a psycho, a pinch, a fast redirect or a wall read gets in without one. Open goals never count: there is always a defender to beat.'],
    ['🎥', 'Goal replays: ball cam or crowd cam', 'The goal of the tournament and the top 10 are shown with the cameras of a match, and you can switch between the two. The goal of the tournament now always has a flip reset in it, unless it is a psycho or a redirect. In the ceremony you can pick any goal of the top 10 and watch it.'],
    ['🔟', 'Top 10 goals of every event', 'When an event ends, its ten goals with the most difficult mechanics are counted down in the ceremony. The list is also on the champions screen and the tournament page, with a replay of every goal. Goals nobody watched are played out for it. Freestyle tournaments and past career events have one too.'],
    ['🎯', 'Creative shots find the net', 'Players wait for the ball to settle before the flip, aim for the gap the defenders leave, and keep the big flicks for when they are lined up in front of goal. The spin of the car now counts in a flick, as in the real game.'],
    ['🎩', 'More creative shots again', 'Players flick when an opponent closes in or just before the ball slides off, carry it faster toward goal, and try a turn in mid-air when a flip reset does not come. The physics stay the same.'],
    ['🚀', 'Matches fly like the real game', 'In the air a car is never pushed harder than its own boost can push it. Air dribbles, flip resets and flicks are flown for real: players put height first, feather the boost, and a reset needs the wheels squarely on the ball. So they fail sometimes, and one that works means something.'],
    ['🚗', 'Dribbles without glue', 'The ball on the roof is no longer held there. Players drive under it to keep it, and touches send it off at a speed the hit can explain.'],
    ['🗂️', 'Career: Office and Teams in order', 'The Office has five tabs with your key figures always on top. On a phone the Teams page shows clubs as short rows with their players: tap one to open it. Nothing was removed.'],
    ['⭐', 'Teams, players and regions', 'The Teams page has a ranking of every player in 3v3, 2v2 and 1v1, the strength of the regions, and lists you can read on a phone.'],
    ['🎖️', 'Trophy room and achievements', 'See how far along you are, seven new achievements for mechanics, freestyle and the daily challenge, and your freestyle winners on the shelf.'],
    ['📖', 'How it works, rewritten', 'Short topics on tournaments, matches, career, freestyle, ratings and saving, each with a button that takes you there.'],
    ['🧰', 'Templates to start from', 'The tournament builder and the theme studio begin with ready designs you can change. 1v1 & 2v2, Nations, Regions and Teams show who is strongest right now.'],
    ['📈', 'The creative shots come more often', 'About four times as often in matches as before. In an air dribble players keep looking for the moment, and a turn in mid-air can end in a boost into the ball when the flip is gone.'],
    ['🌪️', '16 new shots, in freestyle and in real matches', 'Rotor, somersault, cartwheel, scoop, backhand, slingshot, moonwalk, lasso, vortex and wiggle flicks. In mid-air after a flip reset: twister, helix, loop, carousel and hesitation shots. And the bank shot off the side wall. Pick them in the trick builder.'],
    ['🛞', 'Flip resets fixed', 'Right after a reset players often hopped off the ball instead of flipping. Now they let it go first, and the flip goes through it.'],
    ['🎪', 'Freestyle: 95 tricks instead of 42', 'What players do in real matches, freestylers can do now too: every flick from 180 to corkscrew, Murie, Shay, rapid and TKO, corner and ceiling reads, new aerials, speed flip and wavedash starts, and goals off the post or the bar. Pick them in the trick builder.'],
    ['🎨', 'Freestylers with a character', 'Reset machines, spinners, flick artists, tricksters: everybody has a style of their own and would rather not show the same trick twice in a tournament. Runs fly different lines and get different cameras.'],
    ['🏅', 'The goal of the tournament needs two mechanics', 'Only a goal with at least two mechanics in one go can win it now, like an air dribble into a flip reset. The ceremony names all of them. In freestyle tournaments every run needs two real tricks as well.'],
    ['🎪', 'Freestyle, made new', 'The picture now has nearly the whole screen: the tricks stand in a line under it and light up as they are done, and the judges score below the car instead of over it. The page has four tabs instead of one long column, and you build a run step by step.'],
    ['🎯', 'Cleaner mechanics in matches', 'The ball is held on the roof until the flip, the classic musty, Breezi and diagonal flick are rebuilt, a flick is called off when the ball got away, and a move is only called out when it really hits the ball.'],
    ['💥', '50 more mechanics, and all of them in real matches', 'Maktuf, Murie, Shay, Jakze, Evample, cabbage muncher, pogo, turtle reset, ceiling pinch, purple shot, air stalls, musty pops, ten more flicks, four more ways to fly an air dribble: what used to be for freestylers only now happens in normal 1v1, 2v2 and 3v3 matches, with real inputs in the real physics.'],
    ['🔁', 'Reads, passes and saves by name', 'Psychos, reads off walls, corners and ceiling, crosses, long balls, passes off the backboard, double saves, flying saves and top-corner saves are called as they happen. The mechanics log now has more than 120 entries.'],
    ['🔥', '50 new mechanics in real matches', '18 new flicks, five new ways into a flip reset, upside-down and knife-edge air dribbles, wavedashes to every side, and 18 kinds of goals and three kinds of saves the match now recognises. The bots do them with real inputs in the real physics, and the move is written over the player as it happens.'],
    ['📒', 'Mechanics log', 'The Freestyle page lists every mechanic a match can show and how often you have seen each one in the matches you watched. Every player has three favourite flicks.'],
    ['🎪', 'Ten more freestyle tricks', 'Upside-down and knife-edge dribbles, barrel, front-over, twist and stall resets, and the classy, barrel, Suffo and Bismillah finishes.'],
    ['🌀', '32 freestyle tricks', 'Up from 13, taken from what freestylers really do: psycho, pogo, turtle reset, Kuxir pinch, maktuf, Jakze and Evample resets, cabbage muncher, windmill, triple tap, ceiling pinch, purple shot and more. Each one looks different in 3D, and every freestyler has tricks they are known for.'],
    ['⚡', 'New mechanics in 3v3 matches', '180 flicks, late flicks, heli resets, triple resets and tornado air dribbles now happen in normal matches too, in the real physics. They stay rare, and players with a freestyler playstyle try them more often.'],
    ['🎪', 'Freestylers and freestyle tournaments', 'Two freestylers, one ball, five judges: only the best goal counts. Watch every run in 3D or build it yourself from flip resets, stalls, tornado spins, mustys and more. On the main menu under Freestyle.'],
    ['🤸', 'A freestyle tour in the career', 'Five stops a season, up to the Freestyle World Championship. Sign a freestyler in the transfer hub, choose their tricks and win prize money for your club. They are all mechanics and never play normal matches.'],
    ['🚀', 'Breakout years', 'Between the World Championship and the first Major, bubble players can now explode by 20 rating points or more. Usually it is one a year, in some years nobody, and now and then a whole generation. The season review and the history mark those seasons and show who it was.'],
    ['🔭', 'Scout the bubble in the RLCS career', 'The transfer hub has a “Bubble scene” tab with teams from all 16 leagues below the RLCS, Rival Rush included. Sign their players for a small compensation, and spot the next star before the others do.'],
    ['🌍', 'Bubble World Cup and World Championship', 'Nine new tournaments a year in the grassroots career: Winter Cup, Rookie Rumble for under-18s, Bubble Masters, Duo Dash (2v2), Bubble World Cup with 32 teams from all leagues, Solo Showdown (1v1), Talents Nations Cup, Chaos Night and the Bubble World Championship.'],
    ['🌱', 'Less RLCS in the grassroots career', 'Your own league, tournaments, news and history now fill the menu. The RLCS has moved to one link next to your former talents.'],
    ['🔎', 'Talent market in the grassroots career', 'A market of its own with only bubble players and newcomers: free players, talents from other league teams, and players without an RLCS club. You see who is close to RLCS level, what they expect from you and whether they would join.'],
    ['🌱', 'Grassroots career', 'Manage a team below the RLCS: in Rival Rush with its real teams, in one of 13 other national and regional leagues, or in the bubble leagues of Europe and North America. Take over a team or start your own project from nothing.'],
    ['🚀', 'Bring talents to the big stage', 'No transfer fees and no stars: hold tryouts, let teenagers play, put one in the spotlight. When RLCS clubs call, you decide. Whoever moves up really plays in the RLCS, and you can follow them.'],
    ['🔄', 'New decals at every event', 'In a career, players now turn up with another decal at every event: each Open, Major, cup and World Championship, not only at the big ones. The ones you picked by hand stay.'],
    ['🎨', '200 more decals', '100 that change colour with the match and 100 with colours of their own: braids, seals, rolling hills, nested stars, trumpets, snowflakes, chess, bats, breakfast and more. There are 1,500 now.'],
    ['🕰️', 'Time Travel: a new decal theme', '100 decals from the 1920s to the future: art deco, diners, big flowers, disco, neon grids, tracksuits, flip phones and flying cars. They have a tab of their own in the decal gallery, with a filter for each era.'],
    ['🚗', 'See the cars at a tournament', 'The tournament page now shows the six cars of the selected series without watching it, and “Car decals” shows the car of every player at the event. Also in career mode.'],
    ['⚡', 'A smoother decal gallery', 'The pictures are now drawn in the background and kept, so scrolling, searching and changing colours no longer hold up the page.'],
    ['🎨', '100 more decals', 'Another 50 colour-changing and 50 with colours of their own. With Time Travel that makes 1,300.'],
    ['🎨', '200 new decals', '100 that change colour with the match and 100 with colours of their own, all plain and bold: folded ribbons, moon phases, rainbows, bunting, paw trails, sharks, pancakes, crowns and many more. There are 1,100 now.'],
    ['📍', 'See decals in any city’s colours', 'In the decal gallery and the decal picker you can now choose which host city’s colours to preview: the default ones, or any of the 1,000 cities.'],
    ['🧼', 'Cleaner decals everywhere', 'The 550 colour-changing and the 350 fixed-colour decals are simpler now too: a clear pattern or a few larger things, and none of the small print around them.'],
    ['✨', 'Cleaner team decals', 'Every team decal now has the logo just once, on the bonnet, over one calm pattern in the club’s colours. Home, away and third are still different for every club.'],
    ['🔄', 'New decals with every Major', 'Players now change their decal with every Major and every other big event. In a career that also goes for Kick-Off, the Esports World Cup and Worlds. The ones you picked by hand stay.'],
    ['🏙️', 'A decal for every host city', 'All 1,000 host cities have a decal of their own: one clean pattern with the feel of the place, in the city’s colours. Some players drive it when an event is held there. See them all in the decal gallery.'],
    ['🔍', 'More detail on the newest decals', 'The 500 newest decals got outlines, shading, small print, borders along the edges and corner ornaments.'],
    ['🦆', '500 new decals', '250 that change colour with the match and 250 with colours of their own: rubber ducks, sushi, dinosaurs, cassettes, pinstripes, tie-dye, race tracks, knitwear, fireworks and many more. There are 900 now, all in the decal gallery.'],
    ['⚡', 'Skipping loads much faster', 'Jumping around in the rewatch of a simulated match now takes about half as long to load, with the same goals, saves and demos.'],
    ['⏩', 'Jump anywhere in a rewatch', 'Rewatched matches have a timeline with every goal on it. Drag to any moment, skip 10 seconds, or go from goal to goal.'],
    ['🛡️', 'Choose any club’s logo in custom worlds', 'Open a team in the world editor and tap its logo: design it piece by piece, upload your own picture, or take one of over 400 existing logos.'],
    ['🖌️', '100 more colour-changing decals', 'Art deco fans, race liveries, spray fades, constellations, feathers, quilted paint, chrome, dice and more, all in the colours of the match or the host city.'],
    ['🎲', 'Who drives which decal', '60% of players now drive a colour-changing decal, 20% one with fixed colours and 20% their team’s.'],
    ['👕', 'Home, away and third decals', 'Every club now has three team decals, like kits. The blue side drives home, the orange side away, and the third comes out when away looks too much like the opponent.'],
    ['🍩', 'Fifty more fixed-colour decals', 'Now a hundred: ball pits, doughnuts, feathers, chrome, dice, quilted leather, jellyfish, a black hole and many more.'],
    ['🧊', 'Decals that look three-dimensional', 'Shapes with thickness and shadows, carved and rounded patterns, optical-illusion surfaces and logos that stand off the car. The cars themselves are as smooth as before.'],
    ['✨', 'Even more detail on every decal', 'Racing strips, vents, pinstripe scrolls, stencils and more on top of each design, stripes around the wheel arches, bevelled patterns, and paint that catches the light.'],
    ['🎨', 'Fixed-colour decals and a decal gallery', 'Fifty new decals with colours of their own, from Andromeda to Palm Beach: the same at every event, and no club needed. The gallery now shows team decals, colour-changing and fixed-colour decals.'],
    ['🔍', 'More detailed decals', 'All 200 decals and every team decal got finer materials, shading, edges, panel lines and markings. Personal decals carry the player’s name and number, team decals a big faint logo and the club’s name.'],
    ['🚗', 'Team decals', 'Every club has its own car decal: its logo over a pattern nobody else has, in colours that never change. Some players drive it in matches, and there is a gallery with all of them.'],
    ['🎭', 'Playstyles you can see', 'Every playstyle now plays much more its own game, has its own sign next to the name, and the match calls out signature moves over the car: flip reset, big save, flick, demo and more.'],
    ['📈', 'Every player has stats and a playstyle', '27 stats in six groups, from finishing and flip resets to saves and rotation. The overall is calculated from them, and in live matches finishers, anchors, dribblers or freestylers really play differently. Open a team page, the transfer hub or your squad to see and edit them.'],
    ['🌍', 'More rules for custom worlds', 'The world editor now also sets your starting budget, breakout talents, how busy the transfer market is, and whether clubs join and leave.'],
    ['🗓️', 'Format and settings after the club', 'With the real rosters, the season format and the advanced settings now have a page each after you choose your club. In a custom world you start right away, because the world already has them.'],
    ['📋', 'New club picker for careers', 'All clubs in a list on the left, the chosen one with squad, budget, expectations and the Start button right beside it. Other ways to start a career are tabs at the top; on phones, tap a club to open it.'],
    ['📊', 'Live scoreboards in the stadiums', 'The screens in every arena show the real score and clock. Fans hold up a giant banner of their team, do the wave, and paper rains in the scorer\'s colours after a goal - plus many more small scenes around every pitch.'],
    ['🐉', 'Every stadium has its own life', 'A dragon over Forbidden Temple, a steam train through Deadeye Canyon, a whale outside Aquadome, a driving train in Neo Tokyo, balloons, tractors, shuttles - and fire and fireworks after goals at Champions Field.'],
    ['🏟️', 'Better-looking stadiums', 'All 16 arenas have real rows of fans who jump at goals, waving flags, railings, banners, stewards and photographers, drifting clouds, proper mountains and grass you can see up close.'],
    ['🖌️', 'Pick your own decals', 'Cars stay automatic unless you want to choose: open Car decals in the settings, on a team page or during a match, and give any player any of the 200 decals.'],
    ['🌆', '200 decals, in the host city\'s colours', 'Another 100 decals, and at a host city\'s event every one of them is painted in the city\'s own palette. Some even carry its name.'],
    ['🎨', '100 car decals', 'Every player now drives a car with a look of their own: 100 decals from flames and tiger stripes to circuit boards and shark teeth, always in the team\'s side colour, with their own trim and rims.'],
    ['🎯', 'Smarter passes and longer wall dribbles', 'Before a pass, the bots now work out who gets to the ball first and whether somebody can cut it out. Touches high by the side wall turn into real air dribbles, some with five touches and more.'],
    ['🪂', 'Wall air dribbles, ground pinches and musty resets', 'The bots take the ball off the wall into an air dribble, dive onto it to pinch it against the floor, and finish flip resets with a backflip. The last man also gets back in goal sooner.'],
    ['🧤', 'Better goalkeeping', 'Keepers wait where the ball will cross the line, steer their jumps and dives, and block firmly. When one player goes out, another covers the goal, and nobody races into their own net any more.'],
    ['🌊', 'Wave dashes, dribble pops and planned double taps', 'The bots land with a wave dash to keep their speed, pop the ball off the roof into an air dribble, and play it off the backboard to finish it themselves when the direct shot is closed.'],
    ['💥', 'Kuxir pinches and better ceiling shots', 'The bots squeeze the ball against the side wall and fire it at goal at up to 200 km/h. Ceiling shots now end with a well-timed flip and go in more often.'],
    ['🎮', 'More mechanics', 'Air rolls on the way to the ball, Breezi flicks and double flip resets, and ceiling shots now come up in most matches. The goal banner names each one.'],
    ['🌀', 'Ceiling shots and planned passes', 'The bots can take the ball up the wall, drive onto the ceiling, drop and flip into the shot (rare, so keep your eyes open). Near the goal they now look for a pass first, and a teammate starts the run before the ball is played.'],
    ['🤯', 'Goals that drop jaws', 'The bots now dribble on the roof and flick (even musty flicks), finish flip resets, score double taps, play passes off the backboard and give and go. The goal banner says what kind of goal it was.'],
    ['🏟️', 'The season opens with its maps', 'Every career season now starts with a short film of its map rotation: what is new, what is back, and who takes a season off. Watch it again under Replays.'],
    ['🏷️', 'Player names that belong in the RLCS', 'New players now get tags built like the real ones: short, a bit bent, regional, with few numbers.'],
    ['🌍', 'Host draws with a show', 'Dribbles, a ball with opinions, now hosts every host draw. Twelve different shows take turns: a race, a shootout, a claw machine, a scratch card, a bracket and more.'],
    ['⏪', 'Rewatch any series', 'Every finished series has a Rewatch button. A match you watched live comes back exactly as it was, down to the last touch; a simulated one is played out to its result. In career, Replays opens every event of the last three seasons.'],
    ['🗺️', 'Map rotations', 'Every season has its own rotation out of 16 stadiums, with new and returning maps each year. Neo Tokyo is always game 6 and Champions Field always decides. Open it with the Maps button of a series.'],
    ['🏟️', 'A stadium for every game', 'Each game of a live series is played in the next stadium of the season\'s rotation.'],
    ['📺', 'Full match overlay', 'Live matches look like the broadcast: scoreboard, every player\'s boost, a card with photo and live stats for the player on the ball, and a boost dial, in the host city\'s colours.'],
    ['🧠', 'Smarter bots', 'Players only go up, jump or flip when they can really reach the ball, leave it when an opponent is there first, and one goes while the others cover.'],
    ['📱', 'Full screen on phones', 'Full screen now works on every phone. Held upright, the match turns sideways to fill the screen.'],
    ['★', 'Favourites everywhere', 'Your starred teams get a strip in every tournament they play, a Favourites first auto-fill, and Quick jump (Ctrl+K) finds any team in the current tournament.'],
    ['🔎', 'Follow a team', 'Type a team in a tournament\'s filter box: a card shows its run, every result and a button to its next match.'],
    ['⌨️', 'Tournament keys', 'S simulates the round, Shift+S everything, U undoes the last simulation. Press ? for all keys.'],
    ['↩️', 'Undo a simulation', 'Simulated a round, a series or everything by mistake? The toast that follows has an Undo button.'],
    ['📋', 'Copy results', 'A finished tournament has a Copy results button: champion, final score, MVP and top scorer, ready to paste.'],
    ['🔴', 'Score in the tab', 'While a match plays live, the browser tab shows the series score; in career it shows your unread news.'],
    ['💾', 'Storage meter', 'Settings shows how much space your saves use, with a button to clear caches.'],
    ['🌐', 'All-teams knockout', 'Quick play: every current team, former club and sports club in one bracket.'],
    ['🏢', 'Career', 'Facilities, club trends and a to-do card in career mode.'],
    ['★', 'Favourite teams', 'Star a team on its page: favourites come first in Quick jump (Ctrl+K) and get a star in the rankings.'],
    ['⏱', 'Recently viewed', 'Quick jump lists the teams you looked at last, so you can get back to them in two keys.'],
    ['🎬', 'Intro length', 'Settings → Intros: full, short (just the city) or off.'],
    ['📱', 'Phones', 'Intros run smoother and look cleaner, the screen stays on during matches, and goals give a short buzz.'],
    ['🎨', 'Host colours', 'In a host city’s event both teams, the goals and the pitch wear that city’s colours.'],
    ['🌆', 'Every intro its own', '1,000 host cities with their own landmark, welcome, sky, structure, moments and opener shots.'],
  ] };
  function openWhatsNew() {
    state.settings.seenNew = WHATS_NEW.v; save();
    openModal(`${modalHead('What’s new', 'The latest changes to the simulator')}<div class="modal-body"><div class="wn-list">${WHATS_NEW.items.map(([i, t, d]) => `<div class="wn-it"><span class="wn-ic" aria-hidden="true">${i}</span><div><b>${esc(t)}</b><p>${esc(d)}</p></div></div>`).join('')}</div></div><div class="modal-foot"><button class="btn primary" data-action="close-modal">Got it</button></div>`, { size: 'sm' });
  }

  /* ---------------- Quick jump (Ctrl/Cmd + K): go anywhere by typing ---------------- */
  function jumpItems() {
    const items = [];
    const add = (k, label, sub, run, w) => items.push({ k, label, sub, run, w: w || 0, hay: (label + ' ' + sub + ' ' + k + (/world championship/i.test(label) ? ' worlds wc' : '') + (/esports world cup/i.test(label) ? ' ewc' : '') + (/settings/i.test(label) ? ' options preferences' : '')).toLowerCase() });
    // your favourite teams, then the ones you looked at last: shown when nothing is typed
    favs().forEach((n) => { const t = teamByName(n); if (t) items.push({ k: 'Starred', label: n, sub: (REGIONS[t.region] || t.region || '') + ' · OVR ' + t.ovr, run: () => { state.ui.teamId = t.id; go('team'); }, only: true, hay: '' }); });
    (state.settings.recent || []).filter((n) => !isFav(n)).slice(0, 5).forEach((n) => { const t = teamByName(n); if (t) items.push({ k: 'Recent', label: n, sub: 'Viewed recently · ' + (REGIONS[t.region] || t.region || ''), run: () => { state.ui.teamId = t.id; go('team'); }, only: true, hay: '' }); });
    add('Page', 'What’s new', 'The latest changes', () => openWhatsNew());
    add('Page', 'Main menu', 'Home', () => { state.ui.homePath = []; go('home'); });
    add('Page', 'Career', 'Your club or neutral viewer', () => go('career'));
    if (window.RLCareer.has()) [['central', 'Central'], ['season', 'Season'], ['squad', 'Squad'], ['tactics', 'Tactics'], ['transfers', 'Transfers'], ['teams', 'Teams'], ['office', 'Office'], ['history', 'History']].forEach(([k, l]) => add('Career', 'Career · ' + l, 'Career tab', () => { state.ui.ctab = k; go('career'); }));
    if (window.RLCareer.has()) [['news', 'News'], ['social', 'Social'], ['standings', 'Standings'], ['schedule', 'Season schedule']].forEach(([k, l]) => add('Career', 'Career · ' + l, 'Season view', () => { state.ui.ctab = 'season'; state.ui.cview = k; go('career'); }));
    add('Page', 'Teams & rankings', 'Every roster and rating', () => go('teams'));
    add('Page', 'Pick’em record', 'Your tournament predictions', () => openPickRecord());
    add('Page', 'Trophy room', 'Every tournament you finished', () => openTrophyRoom());
    if (window.RLDecals) TDC_TABS.forEach(([k, n, d]) => add('Page', n, 'Decal gallery · ' + d, () => { state.ui.tdcTab = k; state.ui.tdcQ = ''; go('teamdecals'); }));
    if (window.RLFree) add('Page', 'Freestyle', 'Freestyle tournaments and the trick lab', () => go('freestyle'));
    add('Page', 'Theme gallery', 'Every host city and event theme', () => go('gallery'));
    add('Page', 'Daily challenge', 'Today’s eight-team bracket', () => openDaily());
    add('Page', 'All-star draft', 'Draft against an AI rival', () => openDraft());
    add('Page', 'Achievements', 'Badges across the simulator', () => openAch());
    add('Page', 'Custom tournament', 'Build your own event', () => go('setup'));
    add('Page', 'Theme studio', 'Themes, host cities, intros and music', () => go('studio'));
    add('Page', 'Custom worlds', 'Generated teams in every region, for your own career mode', () => go('world'));
    add('Page', 'Tournament builder', 'Your own tournament: branding, teams and players', () => go('builder'));
    if (state.T) add('Page', 'Resume tournament', state.T.title || E.FORMATS[state.T.format].name, () => go('tournament'));
    if (state.T && !state.T.career) { const T = state.T, tt = T.title || E.FORMATS[T.format].name; (T.teams || []).forEach((id) => { const t = getTeam(id); if (!t || !t.name) return; const st = T.champion === id ? 'Champions' : (T.eliminated || {})[id] ? 'Out' : 'Still in'; add('In this tournament', t.name, `${tt} · ${st} · OVR ${t.ovr}`, () => { state.ui.filter = t.name; go('tournament'); setTimeout(() => { const c = document.querySelector('.trun'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 80); }, state.view === 'tournament' ? 60 : 0); }); }
    add('Action', 'Settings', 'Speed, sound, display, backup', () => openSettings());
    if (window.RLDecals) add('Action', 'Car decals', 'Automatic, or pick your own', () => openDecals());
    add('Action', 'Compare teams', 'Head to head odds for any two teams', () => openH2H());
    add('Action', 'Keyboard shortcuts', 'All the keys', () => openShortcuts());
    add('Action', 'How it works', 'Guide', () => openGuide());
    add('Action', 'Career saves', 'Load, switch or delete careers', () => window.RLCareer.openSaves());
    add('Action', 'Back up all data', 'Download a backup file', () => { const b = document.createElement('button'); b.dataset.action = 'backup-all'; document.body.appendChild(b); b.click(); b.remove(); });
    add('Action', window.RLSfx && window.RLSfx.on ? 'Mute sound effects' : 'Unmute sound effects', 'Sound', () => { const b = document.getElementById('sfxBtn'); if (b) b.click(); });
    competitions().forEach((c) => add('Event', c.name, c.sub ? String(c.sub).replace(/<[^>]+>/g, '') : '', () => { go('home'); openComp(c.id); }));
    const seen = new Set();
    ['2027', '2026'].forEach((se) => rankedTeams(se).forEach((t) => { if (seen.has(t.name)) return; seen.add(t.name); add('Team', t.name, (REGIONS[t.region] || t.region || '') + ' · OVR ' + t.ovr + ' · ' + (t.season === '2027' ? 'RLCS 2027' : 'RLCS 2026'), () => { state.ui.teamId = t.id; go('team'); }, Math.max(0, t.ovr - 60)); }));
    return items;
  }
  function openJump() {
    const items = jumpItems();
    let sel = 0, shown = [];
    openModal(`<div class="jump"><div class="jump-in"><span aria-hidden="true">⌕</span><input class="input" id="jumpQ" placeholder="Jump to a team, event, page or action…" autocomplete="off" aria-label="Jump to" /><kbd>Esc</kbd></div><div class="jump-list" id="jumpList" role="listbox"></div><p class="jump-foot"><kbd>↑</kbd><kbd>↓</kbd> choose · <kbd>⏎</kbd> go · <kbd>Ctrl</kbd>+<kbd>K</kbd> any time</p></div>`, { size: 'md', cls: 'jump-modal' });
    const q = $('#jumpQ'), list = $('#jumpList');
    const draw = () => {
      const t = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      // rank: whole words that start with what you typed, the full phrase, then strength (big teams first)
      const qs = t.join(' ');
      const score = (x) => { const l = x.label.toLowerCase(), words = l.split(/[^a-z0-9]+/); return (l === qs ? 200 : 0) + (l.startsWith(qs) ? 15 : 0) + t.filter((w) => words.some((y) => y.startsWith(w))).length * 30 + (l.includes(qs) ? 20 : 0) + (x.k === 'Page' || x.k === 'Career' ? 12 : 0) + x.w; };
      shown = (t.length ? items.filter((x) => !x.only && t.every((w) => x.hay.includes(w))).map((x) => [x, score(x)]).sort((a, b) => b[1] - a[1]).map((x) => x[0]) : items.filter((x) => x.k !== 'Team')).slice(0, 40);
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      list.innerHTML = shown.map((x, i) => `<button type="button" role="option" aria-selected="${i === sel}" class="jump-it${i === sel ? ' on' : ''}" data-i="${i}"><i class="jk jk-${x.k.toLowerCase()}">${esc(x.k)}</i><b>${esc(x.label)}</b><small>${esc(x.sub || '')}</small></button>`).join('') || '<p class="muted jump-none">Nothing matches.</p>';
      const on = list.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const run = (i) => { const x = shown[i]; if (!x) return; closeModal(); x.run(); };
    q.addEventListener('input', () => { sel = 0; draw(); });
    q.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); draw(); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
      else if (ev.key === 'Enter') { ev.preventDefault(); run(sel); }
    });
    list.addEventListener('click', (ev) => { const b = ev.target.closest('.jump-it'); if (b) run(+b.dataset.i); });
    draw(); q.focus();
  }

  /* ---------------- Boot ---------------- */
  load();
  { // drop saved team ids that no longer exist (e.g. after a roster data refresh)
    const known = new Set(allTeams().map((t) => t.id));
    state.setup.teams = (state.setup.teams || []).filter((id) => known.has(id));
    if (state.setup.managed && !known.has(state.setup.managed)) state.setup.managed = '';
  }
  syncSfxBtn();
  applyDisplay();
  applyIntroPrefs();
  if (state.settings.seenNew !== WHATS_NEW.v) setTimeout(() => { if (state.settings.seenNew === WHATS_NEW.v) return; state.settings.seenNew = WHATS_NEW.v; save(); toast('New: passes, interceptions and kick-off goals in the top 10.', { label: 'What’s new', fn: () => openWhatsNew() }); }, 2500);
  if (window.matchMedia) { const mq = window.matchMedia('(prefers-reduced-motion: reduce)'); if (mq.addEventListener) mq.addEventListener('change', applyDisplay); }
  if (window.RLStudio) {
    window.RLStudio.attach({ toast, badge, download, render: () => render(), topTeams: (n) => rankedTeams().slice(0, n),
      confirm: (title, sub, btn, fn) => { openModal(`${modalHead(title, sub)}<div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" id="sdConfirm">${esc(btn)}</button></div>`, { size: 'sm' }); $('#sdConfirm').onclick = () => { closeModal(); fn(); }; },
      useTheme: (k) => { state.setup.theme = k; toast('Branding set for your custom tournament'); go('setup'); } });
    window.RLStudio.apply();
  }
  if (window.RLBuilder) {
    window.RLBuilder.attach({ state, E, esc, badge, toast, openModal, closeModal, modalHead, render: () => render(), go, getTeam, invalidateTeams,
      libraryNames: () => allTeams().map((t) => String(t.name).toLowerCase()),
      confirm: (title, sub, btn, fn) => { openModal(`${modalHead(title, sub)}<div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" id="btConfirm">${esc(btn)}</button></div>`, { size: 'sm' }); $('#btConfirm').onclick = fn; },
      startBuilt: (cfg, toSetup, extra) => { state.setup = Object.assign(defaultSetup(), cfg); save(); if (toSetup) { go('setup'); return; } if (extra) launch(state.setup, cfg.title, Object.assign({ theme: cfg.theme }, extra)); else startTournament(); } });
  }
  if (window.RLWorld) {
    window.RLWorld.attach({ E, esc, badge, toast, openModal, closeModal, modalHead, render: () => render(), go,
      realTeams: () => rankedTeams(HAS27 ? '2027' : '2026').filter((t) => !t.custom),
      /** organisations from earlier seasons that are not in the current one, newest appearance first */
      formerTeams: () => { const cur = new Set(rankedTeams(SEASON_KEYS[0]).map((t) => t.name.toLowerCase())), seen = new Set(), out = []; SEASON_KEYS.slice(1).forEach((se) => rankedTeams(se).filter((t) => !t.custom).forEach((t) => { const k = t.name.toLowerCase(); if (cur.has(k) || seen.has(k)) return; seen.add(k); out.push(Object.assign({ last: se }, t)); })); return out; },
      libraryNames: () => allTeams().map((t) => String(t.name).toLowerCase()),
      confirm: (title, sub, btn, fn) => { openModal(`${modalHead(title, sub)}<div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" id="wdConfirm">${esc(btn)}</button></div>`, { size: 'sm' }); $('#wdConfirm').onclick = fn; },
      startCareer: (id) => { state.ui.csStart = null; state.ui.cworld = id; state.ui.cmode = null; state.ui.cpick = null; go('career'); window.scrollTo({ top: 0 }); } });
  }
  window.RLCareer.init({
    E, state, esc, badge, toast, openModal, closeModal, modalHead, launch, go, render: () => render(), getTeam,
    // career calendar: build an event in the background, save it, and play one of its matches live
    prepare: (cfg, title, extra) => { stopLive(); const T = E.buildTournament(cfg, getTeam); T.cfg = JSON.parse(JSON.stringify(cfg)); T.title = title || null; if (extra) Object.assign(T, extra); T.dec = decEra(T); E.refresh(T); T.uid = newUid(); state.arch = null; state.T = T; state.ui.stageTab = null; save(); return T; },
    saveApp: () => save(),
    playLive: (mid) => { go('tournament'); startLive(mid); },
    archive: archiveEvent, openArchive: openArchiveList, openSeasonTop, seasonTop: async (arch, se) => { const S = await seasonTop(arch, se); return S ? seasonShow(S, se) : null; }, mapLineup, fzStadium,
    regions: REGIONS, libraryTeams: () => rankedTeams(HAS27 ? '2027' : '2026').filter((t) => !t.custom).map((t) => Object.assign({}, t)),
  });
  if (state.T) { try { E.refresh(state.T); } catch (e) { state.T = null; state.view = 'setup'; } }
  let hadStore = false;
  try { hadStore = !!localStorage.getItem(STORE_KEY); } catch (e) { /* storage blocked */ }
  if (!state.setup.teams.length && !hadStore) {
    // first visit: pre-fill with the Worlds field for a quick start
    state.setup.quickFill = 'top';
    autoFill(false);
  }
  $('#dataStamp').textContent = dataStamp();
  const fromHash = () => { const h = (location.hash || '').replace('#', ''); if (h.startsWith('team/')) { state.ui.teamId = decodeURIComponent(h.slice(5)); return 'team'; } return h === 'gallery' ? 'gallery' : h === 'freestyle' ? 'freestyle' : h === 'teamdecals' ? 'teamdecals' : h === 'studio' ? 'studio' : h === 'builder' ? 'builder' : h === 'world' ? 'world' : h === 'custom-tournament' ? 'setup' : h === 'tournament' && state.T ? 'tournament' : h === 'teams' ? 'teams' : h === 'career' ? 'career' : 'home'; };
  state.view = fromHash();
  const onHist = () => { const prevKey = scrollKey(), y0 = window.scrollY; const v = fromHash(); if (v === state.view && v !== 'team') return; scrollMem[prevKey] = y0; stopLive(); closeModal(); state.view = v; render(); const y = scrollMem[scrollKey()] || 0; window.scrollTo({ top: 0 }); if (y) requestAnimationFrame(() => window.scrollTo({ top: y })); };
  window.addEventListener('hashchange', onHist);
  window.addEventListener('popstate', onHist);
  render();
})();
