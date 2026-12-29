/* RL Esports Simulator — Tournament builder.
 *
 * Build a whole tournament from scratch: your own branding (name, colours, event logo, optional key art), a field of
 * self-made teams (generated names, logos and colours, all editable) with generated players you can rename, give a
 * nation and rate, then pick a format and play it like any other tournament.
 * Saved in this browser (localStorage "rlsim.builder", part of the full backup).
 *
 * The app attaches with { state, E, esc, badge, toast, openModal, closeModal, modalHead, render, go, startBuilt, getTeam }.
 * Built events register as theme "bt-<id>" and their teams as custom teams "bt-<id>-<team>" when they start.
 */
(function (global) {
  'use strict';
  const KEY = 'rlsim.builder';
  let K = null; // app helpers
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n) => (global.RLIcon ? global.RLIcon(n) : '');
  const rnd = (a, b) => a + Math.random() * (b - a), ri = (a, b) => Math.floor(rnd(a, b + 1)), pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const okHex = (h) => /^#[0-9a-f]{6}$/i.test(h || '');
  const lum = (h) => { if (!okHex(h)) return 0.5; const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const onColor = (h) => (lum(h) > 0.55 ? '#0b1022' : '#ffffff');
  const hsl = (h, s, l) => { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); };

  const REGIONS = { EU: 'Europe', NA: 'North America', SAM: 'South America', MENA: 'Middle East & North Africa', OCE: 'Oceania', APAC: 'Asia-Pacific', SSA: 'Sub-Saharan Africa' };
  const ADJ = ['Crimson', 'Nova', 'Frost', 'Iron', 'Solar', 'Shadow', 'Atomic', 'Velvet', 'Electric', 'Lunar', 'Royal', 'Rapid', 'Golden', 'Neon', 'Wild', 'Silent', 'Turbo', 'Arctic', 'Phantom', 'Blazing', 'Cosmic', 'Scarlet', 'Storm', 'Emerald', 'Midnight', 'Copper', 'Hyper', 'Obsidian', 'Polar', 'Thunder'];
  const NOUN = ['Wolves', 'Comets', 'Ravens', 'Titans', 'Vipers', 'Dragons', 'Owls', 'Foxes', 'Sharks', 'Rockets', 'Knights', 'Hornets', 'Lynx', 'Cobras', 'Raptors', 'Orcas', 'Jaguars', 'Bandits', 'Stallions', 'Panthers', 'Mantis', 'Bison', 'Griffins', 'Pythons', 'Yetis', 'Kraken', 'Hawks', 'Rhinos', 'Spartans', 'Coyotes'];
  const EV_WORDS = ['Invitational', 'Masters', 'Cup', 'Showdown', 'Championship', 'Clash', 'Series', 'Open', 'Classic', 'Trophy'];
  const EV_PRE = ['Aurora', 'Summit', 'Velocity', 'Skyline', 'Overdrive', 'Apex', 'Horizon', 'Nitro', 'Boost', 'Afterburner', 'Supersonic', 'Kickoff'];
  const PALETTES = [['#E11D48', '#111827', '#FBBF24'], ['#2563EB', '#0B1226', '#F59E0B'], ['#10B981', '#052E2B', '#D9F99D'], ['#7C3AED', '#1E1B4B', '#F472B6'], ['#F97316', '#1C1917', '#FDE68A'], ['#0EA5E9', '#082F49', '#F8FAFC'], ['#DC2626', '#1E3A8A', '#F8FAFC'], ['#CA8A04', '#18181B', '#FAFAF9'], ['#DB2777', '#0F172A', '#22D3EE'], ['#16A34A', '#0A0A0A', '#FACC15']];
  const SHAPES = {
    shield: 'M60 6 L108 22 L108 62 C108 92 86 110 60 118 C34 110 12 92 12 62 L12 22 Z',
    hex: 'M60 4 L110 32 L110 88 L60 116 L10 88 L10 32 Z',
    circle: 'M60 6 A54 54 0 1 1 59.9 6 Z',
    diamond: 'M60 4 L116 60 L60 116 L4 60 Z',
    crest: 'M20 8 H100 L112 30 L100 112 L60 100 L20 112 L8 30 Z',
    star: 'M60 4 L74 42 L116 44 L83 70 L95 112 L60 88 L25 112 L37 70 L4 44 L46 42 Z',
  };
  const EMBLEMS = {
    trophy: '<path d="M44 30h32v10c0 12-7 21-16 23-9-2-16-11-16-23z"/><path d="M40 32h-8c0 10 5 15 12 16M80 32h8c0 10-5 15-12 16" fill="none" stroke="currentColor" stroke-width="4"/><rect x="56" y="62" width="8" height="10"/><rect x="46" y="72" width="28" height="6" rx="2"/>',
    star: '<path d="M60 26l9 19 21 3-15 14 4 21-19-10-19 10 4-21-15-14 21-3z"/>',
    bolt: '<path d="M66 22L40 64h16l-6 32 30-44H64z"/>',
    crown: '<path d="M34 76L30 40l16 14 14-24 14 24 16-14-4 36z"/><rect x="34" y="78" width="52" height="7" rx="2"/>',
    flame: '<path d="M60 22c4 14 22 22 22 42a22 22 0 0 1-44 0c0-10 6-16 10-22 2 8 6 10 8 10-2-12 0-22 4-30z"/>',
    ball: '<circle cx="60" cy="54" r="24" fill="none" stroke="currentColor" stroke-width="5"/><path d="M42 40l36 28M78 40L42 68" stroke="currentColor" stroke-width="4"/>',
    none: '',
  };

  /* ---------------- data ---------------- */
  function load() { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && Array.isArray(d.list)) return d; } catch (e) { /* blocked */ } return { v: 1, list: [], cur: null }; }
  let D = load();
  const ui = { step: 0 };
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(D)); return true; } catch (e) { if (K) K.toast('Could not save: storage is full. Try a smaller key art image.'); return false; } }
  const cur = () => D.list.find((b) => b.id === D.cur) || null;
  const themeKey = (b) => 'bt-' + b.id;
  const teamId = (b, t) => 'bt-' + b.id + '-' + t.id;
  const logoKey = (b, t) => 'bt-logo-' + b.id + '-' + t.id;

  /* ---------------- generators ---------------- */
  const STRENGTH = { pro: ['Pro', 'Top-level teams, rated about 80–92', 80, 92], semi: ['Semi-pro', 'Rated about 68–80', 68, 80], amateur: ['Amateur', 'Rated about 55–70', 55, 70], mixed: ['Mixed', 'From amateurs to stars, 55–94', 55, 94] };
  function countriesFor(region) { const R = global.RLGen && global.RLGen.countries; return (R && R[region]) || ['England', 'France', 'Germany', 'Spain', 'United States', 'Brazil']; }
  function genPlayerName(country, region, avoid) {
    const n = global.RLGen ? global.RLGen.name(country, region, avoid) : 'Player' + ri(10, 99);
    avoid.add(n.toLowerCase());
    return n;
  }
  function usedNames(b) { const s = new Set(); (b.teams || []).forEach((t) => t.players.forEach((p) => s.add(String(p.name).toLowerCase()))); return s; }
  function genPlayers(b, t, level) {
    const avoid = usedNames(b);
    t.players.forEach((p) => avoid.delete(String(p.name).toLowerCase()));
    return [0, 1, 2, 3].map((i) => { const country = pick(countriesFor(t.region)); return { name: genPlayerName(country, t.region, avoid), country, rating: clamp(Math.round(level + rnd(-3, 3) - (i === 3 ? 4 : 0)), 40, 99) }; });
  }
  function teamLevel(b, i, n) {
    const [, , lo, hi] = STRENGTH[b.strength] || STRENGTH.pro;
    return b.strength === 'mixed' ? rnd(lo, hi) : hi - ((hi - lo) * i) / Math.max(1, n - 1) + rnd(-2, 2);
  }
  function genTeam(b, i, n) {
    const taken = new Set((b.teams || []).map((t) => t.name.toLowerCase()));
    const lib = K ? new Set(K.libraryNames()) : new Set();
    const region = b.region === 'mixed' ? pick(Object.keys(REGIONS)) : b.region || 'EU';
    let name = '', tag = '';
    if (global.RLClubName) { const all = new Set([...taken, ...lib]), cores = new Set([...taken].map(global.RLClubName.core)); ({ name, tag } = global.RLClubName.unique(region, all, cores)); }
    else { for (let k = 0; k < 60 && (!name || taken.has(name.toLowerCase()) || lib.has(name.toLowerCase())); k++) name = pick(ADJ) + ' ' + pick(NOUN); tag = name.split(' ').map((w) => w[0]).join('').toUpperCase(); }
    const t = { id: Math.random().toString(36).slice(2, 8), name, tag, color: hsl(Math.round((i * 360) / Math.max(1, n) + rnd(-12, 12) + 360) % 360, ri(62, 82), ri(42, 56)), region, seed: ri(1, 999), players: [] };
    t.players = genPlayers(b, t, teamLevel(b, i, n));
    return t;
  }
  /** Ready tournaments to begin with: name, short name, colours, badge and what kind of field. */
  const TEMPLATES = [
    { n: 'Friday Night Knockout', abbr: 'FNK', pal: ['#7C3AED', '#1E1B4B', '#F472B6'], shape: 0, emblem: 1, size: 8, strength: 'pro', format: 'knockout', t: '8 pro teams, one night, straight knockout' },
    { n: 'Rookie Cup', abbr: 'RC', pal: ['#10B981', '#052E2B', '#D9F99D'], shape: 1, emblem: 2, size: 16, strength: 'amateur', format: 'groups', t: '16 amateur teams in groups' },
    { n: 'Kings of Europe', abbr: 'KOE', pal: ['#CA8A04', '#18181B', '#FAFAF9'], shape: 2, emblem: 0, size: 16, strength: 'pro', region: 'EU', format: 'double', t: '16 European teams, two lives each' },
    { n: 'Open Qualifier', abbr: 'OQ', pal: ['#0EA5E9', '#082F49', '#F8FAFC'], shape: 3, emblem: 3, size: 32, strength: 'mixed', format: 'swiss', t: '32 teams from amateurs to stars' },
    { n: 'Solo Showdown', abbr: 'SOLO', pal: ['#F97316', '#1C1917', '#FDE68A'], shape: 1, emblem: 4, size: 16, strength: 'pro', mode: 1, format: 'knockout', t: '16 players, 1v1' },
    { n: 'Duo Derby', abbr: 'DUO', pal: ['#DB2777', '#0F172A', '#22D3EE'], shape: 0, emblem: 5, size: 8, strength: 'semi', mode: 2, format: 'knockout', t: '8 duos, 2v2' },
  ];
  const tplBrand = (t) => { const sh = Object.keys(SHAPES), em = Object.keys(EMBLEMS).filter((k) => k !== 'none'); return { name: t.n, abbr: t.abbr, a: t.pal[0], b: t.pal[1], c: t.pal[2], shape: sh[t.shape % sh.length], emblem: em[t.emblem % em.length], art: null }; };
  function newBuild(tpl) {
    const pal = pick(PALETTES);
    const name = pick(EV_PRE) + ' ' + pick(EV_WORDS);
    const b = { id: Date.now().toString(36), brand: { name, abbr: name.split(' ').map((w) => w[0]).join('').toUpperCase(), a: pal[0], b: pal[1], c: pal[2], shape: pick(Object.keys(SHAPES)), emblem: pick(Object.keys(EMBLEMS).filter((k) => k !== 'none')), art: null }, size: 8, strength: 'pro', region: 'mixed', format: 'knockout', teams: [], created: Date.now() };
    if (tpl) { b.brand = tplBrand(tpl); ['size', 'strength', 'region', 'mode', 'format'].forEach((k) => { if (tpl[k]) b[k] = tpl[k]; }); if (!formatsFor(b.size).includes(b.format)) b.format = 'knockout'; }
    for (let i = 0; i < b.size; i++) b.teams.push(genTeam(b, i, b.size));
    D.list.unshift(b); D.cur = b.id; ui.step = 0;
    persist(); register();
    return b;
  }

  /* ---------------- event logo ---------------- */
  function eventLogo(br, size) {
    const s = size || 120, sh = SHAPES[br.shape] || SHAPES.shield, em = EMBLEMS[br.emblem] != null ? EMBLEMS[br.emblem] : EMBLEMS.trophy;
    const txt = String(br.abbr || '').replace(/[<>&"]/g, '').slice(0, 5);
    const fs = txt.length >= 5 ? 17 : txt.length === 4 ? 20 : txt.length === 3 ? 24 : 30;
    const ink = onColor(br.a);
    const body = `<path d="${sh}" fill="${br.b}"/><path d="${sh}" fill="${br.a}" transform="translate(60 60) scale(.86) translate(-60 -60)"/><path d="${sh}" fill="none" stroke="${br.c}" stroke-width="3" transform="translate(60 60) scale(.86) translate(-60 -60)"/>`
      + (em ? `<g fill="${br.c}" color="${br.c}" transform="translate(60 ${txt ? 46 : 60}) scale(${txt ? 0.62 : 0.85}) translate(-60 -56)">${em}</g>` : '')
      + (txt ? `<text x="60" y="${em ? 92 : 70}" text-anchor="middle" font-family="Barlow Condensed, Impact, Arial Narrow, sans-serif" font-weight="800" font-style="italic" font-size="${em ? fs : fs + 10}" fill="${ink}">${txt}</text>` : '');
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${s}" height="${s}">${body}</svg>`);
  }

  /* ---------------- registration: themes, logos, custom teams ---------------- */
  function teamLogo(b, t) { return global.RLGen ? global.RLGen.logo(t.name, t.color, t.tag, t.seed) : null; }
  function register() {
    const TH = (global.RL_EVENT_THEMES = global.RL_EVENT_THEMES || {}), L = (global.RL_LOGOS = global.RL_LOGOS || {});
    Object.keys(TH).filter((k) => /^bt-/.test(k) && !D.list.some((b) => themeKey(b) === k)).forEach((k) => delete TH[k]);
    D.list.forEach((b) => {
      const br = b.brand;
      TH[themeKey(b)] = { name: br.name, a: br.a, b: br.b, c: br.c, on: onColor(br.a), art: br.art || undefined, pos: br.pos || 'center', logo: eventLogo(br), builder: true };
      b.teams.forEach((t) => { const lg = global.RLGen ? global.RLGen.logo(entName(b, t), t.color, entTag(b, t), t.seed) : null; if (lg) L[logoKey(b, t)] = lg; });
    });
  }
  /** The build's teams as the app's custom teams (kept in sync, so a saved tournament still finds them after a reload). */
  function syncTeams(b) {
    const st = K.state;
    st.customTeams = st.customTeams.filter((x) => !(x.builder === b.id && !b.teams.some((t) => teamId(b, t) === x.id)));
    b.teams.forEach((t) => {
      const row = { id: teamId(b, t), name: entName(b, t), tag: entTag(b, t), region: t.region, color: t.color, logoKey: logoKey(b, t), custom: true, builder: b.id, side: modeOf(b) === 3 ? undefined : modeOf(b),
        players: (modeOf(b) === 3 ? t.players : used(b, t)).map((p) => ({ name: p.name, country: p.country, flag: (global.RL_DATA && global.RL_DATA.flagFor && global.RL_DATA.flagFor(p.country)) || '', rating: clamp(+p.rating || 70, 40, 99) })) };
      const i = st.customTeams.findIndex((x) => x.id === row.id);
      if (i >= 0) st.customTeams[i] = row; else st.customTeams.push(row);
    });
    K.invalidateTeams();
  }

  /* ---------------- formats ---------------- */
  function formatsFor(n) {
    const F = K.E.FORMATS;
    return Object.keys(F).filter((k) => { try { return (K.E.validSizes ? K.E.validSizes(k, { groupSize: groupSizeFor(n), advance: 2 }) : F[k].sizes || []).includes(n); } catch (e) { return (F[k].sizes || []).includes(n); } });
  }
  const groupSizeFor = (n) => (n % 4 === 0 ? 4 : n % 3 === 0 ? 3 : n % 5 === 0 ? 5 : 4);
  const SIZES = [4, 6, 8, 12, 16, 20, 24, 32];
  function resize(b, n) {
    n = clamp(n, 4, 32);
    while (b.teams.length < n) b.teams.push(genTeam(b, b.teams.length, n));
    if (b.teams.length > n) b.teams = b.teams.slice(0, n);
    b.size = n;
    if (!formatsFor(n).includes(b.format)) b.format = formatsFor(n)[0] || 'knockout';
  }

  /* ---------------- views ---------------- */
  const STEPS = ['Branding', 'Teams', 'Format & start'];
  function render(app) {
    const b = cur();
    const head = `<div class="page-head" data-crumb="Tournament builder"><button class="btn sm" data-action="nav" data-v="home">${ic('left')} Main menu</button><h1>Tournament builder</h1><div class="head-actions"><button class="btn sm primary" data-action="bt-new">${ic('edit')} New tournament</button></div></div>`;
    const saved = D.list.length ? `<div class="bt-saved">${D.list.map((x) => `<button class="bt-chip${b && x.id === b.id ? ' on' : ''}" data-action="bt-open" data-v="${x.id}" style="--a:${x.brand.a};--b:${x.brand.b}"><img src="${eventLogo(x.brand, 40)}" alt="" /><span><b>${esc(x.brand.name)}</b><small>${modeOf(x) === 3 ? '' : modeOf(x) + 'v' + modeOf(x) + ' · '}${x.teams.length} ${unit(x, x.teams.length)} · ${esc(K.E.FORMATS[x.format] ? K.E.FORMATS[x.format].name : '')}</small></span></button>`).join('')}</div>` : '';
    if (!b) {
      app.innerHTML = `<div class="bt">${head}${saved}<h2 class="tpl-h">Start with a template</h2><div class="tpl">${TEMPLATES.map((t, i) => `<button type="button" data-action="bt-new" data-v="${i}" style="--a:${t.pal[0]};--b:${t.pal[1]};--c:${t.pal[2]}"><img src="${eventLogo(tplBrand(t), 72)}" alt="" /><span><b>${esc(t.n)}</b><small>${esc(t.t)}</small></span></button>`).join('')}</div><div class="bt-empty"><h2>Or from nothing</h2><p>Your own branding and a field of self-made teams with generated players you can rename, give a nation and rate. Then pick a format and play it.</p><button class="btn primary" data-action="bt-new">${ic('edit')} Start building</button></div></div>`;
      return;
    }
    const at = clamp(ui.step, 0, STEPS.length - 1), br = b.brand;
    const stepper = `<ol class="cw-steps bt-steps" aria-label="Builder steps">${STEPS.map((l, i) => `<li><button class="${i === at ? 'on' : i < at ? 'done' : ''}" data-action="bt-step" data-v="${i}" ${i === at ? 'aria-current="step"' : ''}><i>${i < at ? '✓' : i + 1}</i><span>${l}</span></button></li>`).join('')}</ol>`;
    const preview = `<aside class="bt-prev" style="--a:${br.a};--b:${br.b};--c:${br.c};--on:${onColor(br.a)}${br.art ? `;--art:url(${br.art})` : ''}">
        <div class="bt-banner${br.art ? ' art' : ''}"><img class="bt-evlogo" src="${eventLogo(br, 120)}" alt="Event logo" /><div><small>${modeOf(b)}v${modeOf(b)} · ${b.teams.length} ${unit(b, b.teams.length)} · ${esc(K.E.FORMATS[b.format] ? K.E.FORMATS[b.format].name : '')}</small><b id="btPrevName">${esc(br.name || 'Your tournament')}</b></div></div>
        <div class="bt-swatches"><span style="background:${br.a}"></span><span style="background:${br.b}"></span><span style="background:${br.c}"></span></div>
        <div class="bt-mini">${b.teams.slice(0, 12).map((t) => K.badge({ name: entName(b, t), tag: entTag(b, t), color: t.color, logoKey: logoKey(b, t) }, 'sm')).join('')}${b.teams.length > 12 ? `<span class="muted">+${b.teams.length - 12}</span>` : ''}</div>
      </aside>`;
    let page = '';
    if (at === 0) {
      page = `<div class="co-step"><h3><i>1</i> Name</h3><div class="bt-row2"><label>Tournament name<input class="input" id="btName" maxlength="40" value="${esc(br.name)}" /></label><label>Short name<input class="input" id="btAbbr" maxlength="5" value="${esc(br.abbr)}" /></label></div></div>
        <div class="co-step"><h3><i>2</i> Colours</h3>
          <div class="bt-pals">${PALETTES.map((p, i) => `<button class="bt-pal${p[0] === br.a && p[1] === br.b && p[2] === br.c ? ' on' : ''}" data-action="bt-pal" data-v="${i}" aria-label="Palette ${i + 1}">${p.map((c) => `<i style="background:${c}"></i>`).join('')}</button>`).join('')}</div>
          <div class="bt-cols"><label>Primary<input type="color" class="bt-col" data-k="a" value="${br.a}" /></label><label>Secondary<input type="color" class="bt-col" data-k="b" value="${br.b}" /></label><label>Accent<input type="color" class="bt-col" data-k="c" value="${br.c}" /></label></div></div>
        <div class="co-step"><h3><i>3</i> Event logo</h3>
          <small class="muted">Shape</small><div class="co-opts">${Object.keys(SHAPES).map((k) => `<button class="co-opt${br.shape === k ? ' on' : ''}" data-action="bt-brand" data-k="shape" data-v="${k}" title="${k}"><img src="${eventLogo(Object.assign({}, br, { shape: k, emblem: 'none', abbr: '' }), 40)}" alt="${k}" /></button>`).join('')}</div>
          <small class="muted">Emblem</small><div class="co-opts">${Object.keys(EMBLEMS).map((k) => `<button class="co-opt${br.emblem === k ? ' on' : ''}" data-action="bt-brand" data-k="emblem" data-v="${k}" title="${k}">${k === 'none' ? '<b>Aa</b>' : `<img src="${eventLogo(Object.assign({}, br, { emblem: k, abbr: '' }), 40)}" alt="${k}" />`}</button>`).join('')}</div></div>
        <div class="co-step"><h3><i>4</i> Key art <span class="muted bt-opt">optional</span></h3><div class="co-upr"><label class="btn sm co-upbtn">${ic('upload')} ${br.art ? 'Replace image' : 'Upload image'}<input type="file" id="btArt" accept="image/png,image/jpeg,image/webp" /></label>${br.art ? '<button class="btn sm" data-action="bt-brand" data-k="noart">Remove image</button>' : ''}<span class="muted">A wide picture for the banner behind the tournament.</span></div></div>`;
    } else if (at === 1) {
      const m = modeOf(b);
      page = `<div class="co-step"><h3><i>1</i> Mode</h3><div class="seg bt-mode" role="radiogroup" aria-label="Mode">${[[3, '3v3 · teams'], [2, '2v2 · duos'], [1, '1v1 · players']].map(([k, l]) => `<button role="radio" aria-checked="${k === m}" class="${k === m ? 'active' : ''}" data-action="bt-mode" data-v="${k}">${l}</button>`).join('')}</div>
          <small class="muted">${m === 3 ? 'Clubs of three starters and a substitute.' : m === 2 ? 'Two players per entrant, under a duo name and logo of your choice.' : 'Every entrant is one player, with their own colour and logo.'}</small></div>
        <div class="co-step"><h3><i>2</i> Field</h3>
          <div class="bt-row3"><label>${m === 3 ? 'Teams' : m === 2 ? 'Duos' : 'Players'}<select class="select" id="btSize">${SIZES.map((n) => `<option value="${n}" ${n === b.size ? 'selected' : ''}>${n} ${unit(b, n)}</option>`).join('')}</select></label>
          <label>Strength<select class="select" id="btStrength">${Object.entries(STRENGTH).map(([k, v]) => `<option value="${k}" ${k === b.strength ? 'selected' : ''}>${v[0]} · ${v[1]}</option>`).join('')}</select></label>
          <label>Players from<select class="select" id="btRegion"><option value="mixed" ${b.region === 'mixed' ? 'selected' : ''}>All regions</option>${Object.entries(REGIONS).map(([k, v]) => `<option value="${k}" ${b.region === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
          <div class="bt-acts"><button class="btn sm" data-action="bt-regen" data-v="all">${ic('replay')} New ${unit(b, 2)}</button><button class="btn sm" data-action="bt-regen" data-v="players">${ic('replay')} New players only</button><span class="muted">Strength and region apply when you generate.</span></div></div>
        <div class="co-step"><h3><i>3</i> ${m === 3 ? 'Teams' : m === 2 ? 'Duos' : 'Players'} <span class="muted bt-opt">click to edit</span></h3><div class="bt-teams">${b.teams.map((t, i) => { const ovr = Math.round(avg(t, b)), p0 = t.players[0];
            return `<button class="bt-team" data-action="bt-team" data-v="${i}" style="--tc:${t.color}">${K.badge({ name: entName(b, t), tag: entTag(b, t), color: t.color, logoKey: logoKey(b, t) }, 'md')}<span><b>${esc(entName(b, t))}</b><small>${m === 1 ? `${esc(p0.country)} · rating ${p0.rating}` : `${esc(t.tag)} · ${esc(t.region)} · OVR ${ovr}`}</small>${m === 1 ? '' : `<em>${used(b, t).map((p) => esc(p.name)).join(m === 2 ? ' & ' : ' · ')}</em>`}</span></button>`; }).join('')}</div></div>`;
    } else {
      const fs = formatsFor(b.size), F = K.E.FORMATS;
      page = `<div class="co-step"><h3><i>1</i> Format</h3><div class="bt-formats">${fs.map((k) => `<button class="bt-fmt${k === b.format ? ' on' : ''}" data-action="bt-format" data-v="${k}"><b>${esc(F[k].name)}</b><small>${esc(F[k].short || '')}</small><em>${esc(F[k].desc || '')}</em></button>`).join('')}</div></div>
        <div class="co-step"><h3><i>2</i> Ready</h3><p class="help">${esc(br.name)} · ${modeOf(b)}v${modeOf(b)} · ${b.teams.length} ${unit(b, b.teams.length)} · ${esc(F[b.format] ? F[b.format].name : '')}. Strongest: ${b.teams.slice().sort((x, y) => avg(y, b) - avg(x, b)).slice(0, 3).map((t) => esc(entName(b, t)) + ' (' + Math.round(avg(t, b)) + ')').join(', ')}.</p>
          <div class="bt-acts"><button class="btn primary" data-action="bt-start">${ic('right')} Start ${esc(br.name)}</button>${modeOf(b) === 3 ? '<button class="btn" data-action="bt-setup">Fine-tune in custom setup</button>' : ''}<button class="btn danger" data-action="bt-delete">Delete this tournament</button></div></div>`;
    }
    const nav = `<div class="cw-nav">${at > 0 ? `<button class="btn" data-action="bt-step" data-v="${at - 1}">${ic('left')} Back</button>` : '<span></span>'}<span></span>${at < STEPS.length - 1 ? `<button class="btn primary cw-next" data-action="bt-step" data-v="${at + 1}">Next: ${STEPS[at + 1]} ${ic('right')}</button>` : ''}</div>`;
    app.innerHTML = `<div class="bt cw">${head}${saved}<div class="co-card cw-card bt-card">${preview}<div class="co-setup cw-main">${stepper}<div class="cw-page" data-step="${at}">${page}</div>${nav}</div></div></div>`;
    bind(app, b);
  }
  const modeOf = (b) => (b.mode === 1 || b.mode === 2 ? b.mode : 3);
  const used = (b, t) => t.players.slice(0, modeOf(b) === 3 ? 3 : modeOf(b));
  const avg = (t, b) => { const ps = b ? used(b, t) : t.players.slice(0, 3); return ps.reduce((s, p) => s + (+p.rating || 0), 0) / Math.max(1, ps.length); };
  /** what an entrant is called: the club for 3v3, the duo's name for 2v2, the player for 1v1 */
  const entName = (b, t) => (modeOf(b) === 1 ? t.players[0].name : t.name);
  const entTag = (b, t) => (modeOf(b) === 1 ? String(t.players[0].name).replace(/[^\p{L}\p{N}]/gu, '').slice(0, 4).toUpperCase() || t.tag : t.tag);
  const UNIT = { 3: ['team', 'teams'], 2: ['duo', 'duos'], 1: ['player', 'players'] };
  const unit = (b, n) => UNIT[modeOf(b)][n === 1 ? 0 : 1];
  function bind(app, b) {
    const br = b.brand, $ = (s) => app.querySelector(s);
    const nm = $('#btName'); if (nm) { nm.addEventListener('input', () => { const p = $('#btPrevName'); if (p) p.textContent = nm.value || 'Your tournament'; }); nm.addEventListener('change', () => { br.name = nm.value.trim().slice(0, 40) || 'My tournament'; done(); }); }
    const ab = $('#btAbbr'); if (ab) ab.addEventListener('change', () => { br.abbr = ab.value.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase().slice(0, 5); done(); });
    app.querySelectorAll('.bt-col').forEach((inp) => inp.addEventListener('change', () => { br[inp.dataset.k] = inp.value; done(); }));
    const art = $('#btArt'); if (art) art.addEventListener('change', () => { const f = art.files && art.files[0]; if (f) readArt(f, (url) => { br.art = url; done(); }); });
    const sz = $('#btSize'); if (sz) sz.addEventListener('change', () => { resize(b, +sz.value); done(); });
    const stg = $('#btStrength'); if (stg) stg.addEventListener('change', () => { b.strength = stg.value; done(); });
    const rg = $('#btRegion'); if (rg) rg.addEventListener('change', () => { b.region = rg.value; done(); });
  }
  function readArt(file, cb) {
    if (!/^image\//.test(file.type)) { K.toast('That file is not an image.'); return; }
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const w = Math.min(1280, img.width), h = Math.round((img.height * w) / img.width), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url); cb(c.toDataURL('image/webp', 0.78)); };
    img.onerror = () => K.toast('Could not read that image.');
    img.src = url;
  }
  let rt = 0;
  /** save, then re-render on the next tick (a change event can fire while the page is being re-rendered: blur) */
  function done() { persist(); register(); clearTimeout(rt); rt = setTimeout(() => K.render(), 0); }

  /* ---------------- team editor ---------------- */
  function openTeam(i) {
    const b = cur(), t = b && b.teams[i]; if (!t) return;
    const all = Object.keys((global.RL_DATA && global.RL_DATA.flags) || {}).filter((c) => /^[A-Z]/.test(c)).sort((x, y) => x.localeCompare(y));
    const opts = (c) => all.map((x) => `<option value="${esc(x)}" ${x === c ? 'selected' : ''}>${esc(x)}</option>`).join('');
    const m = modeOf(b), ps = m === 3 ? t.players : t.players.slice(0, m);
    K.openModal(`${K.modalHead(m === 1 ? 'Edit player' : m === 2 ? 'Edit duo' : 'Edit team', m === 1 ? 'Name, nation, rating (40–99), colour and logo.' : m === 2 ? 'The duo’s name, tag, colour and logo, and its two players (ratings 40–99).' : 'Everything here is yours to change. Ratings run from 40 to 99; the first three players start.')}
      <form class="modal-body bt-tform" id="btTeamForm">
        <div class="bt-thead"><span class="bt-tlogo">${K.badge({ name: entName(b, t), tag: entTag(b, t), color: t.color, logoKey: logoKey(b, t) }, 'lg')}</span><div class="bt-row3">
          ${m === 1 ? `<input type="hidden" name="name" value="${esc(t.name)}" /><input type="hidden" name="tag" value="${esc(t.tag)}" />` : `<label>${m === 2 ? 'Duo name' : 'Team name'}<input class="input" name="name" maxlength="32" value="${esc(t.name)}" required /></label>
          <label>Tag<input class="input" name="tag" maxlength="4" value="${esc(t.tag)}" /></label>`}
          <label>Colour<input type="color" class="input" name="color" value="${t.color}" style="height:40px;padding:3px" /></label></div></div>
        <div class="bt-acts"><button type="button" class="btn sm" data-action="bt-tlogo" data-v="${i}">${ic('replay')} New logo</button><button type="button" class="btn sm" data-action="bt-tplayers" data-v="${i}">${ic('replay')} ${m === 1 ? 'New player' : 'New players'}</button>
          <label class="bt-inline">Region<select class="select" name="region">${Object.entries(REGIONS).map(([k, v]) => `<option value="${k}" ${k === t.region ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
        <div class="bt-players">${ps.map((p, k) => `<div class="bt-prow"><small>${m === 1 ? 'Player' : m === 2 ? 'Player ' + (k + 1) : k < 3 ? 'Starter ' + (k + 1) : 'Substitute'}</small><input class="input" name="pn${k}" maxlength="16" value="${esc(p.name)}" aria-label="Player ${k + 1} name" required /><select class="select" name="pc${k}" aria-label="Nation">${opts(p.country)}</select><input class="input bt-rate" type="number" name="pr${k}" min="40" max="99" value="${p.rating}" aria-label="Rating" /></div>`).join('')}</div>
      </form>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="bt-tsave" data-v="${i}">Save team</button></div>`, { size: 'md' });
  }
  function readTeamForm(t) {
    const f = document.getElementById('btTeamForm'); if (!f) return false;
    if (!f.reportValidity()) return false;
    const fd = new FormData(f);
    t.name = String(fd.get('name')).trim().slice(0, 32) || t.name;
    t.tag = (String(fd.get('tag') || '').replace(/[^\p{L}\p{N}]/gu, '').toUpperCase().slice(0, 4)) || t.name.split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 4);
    if (okHex(String(fd.get('color')))) t.color = String(fd.get('color'));
    t.region = String(fd.get('region') || t.region);
    t.players = t.players.map((p, k) => (fd.get('pn' + k) == null ? p : { name: String(fd.get('pn' + k) || p.name).trim().slice(0, 16) || p.name, country: String(fd.get('pc' + k) || p.country), rating: clamp(parseInt(fd.get('pr' + k), 10) || p.rating, 40, 99) }));
    if (modeOf(cur()) === 1) t.tag = entTag(cur(), t);
    return true;
  }

  /* ---------------- actions ---------------- */
  function onAction(a, v, el) {
    if (!a.startsWith('bt-')) return false;
    let b = cur();
    switch (a) {
      case 'bt-new': newBuild(v !== '' && v != null ? TEMPLATES[+v] : null); K.render(); window.scrollTo({ top: 0 }); return true;
      case 'bt-open': D.cur = v; ui.step = 0; persist(); K.render(); return true;
      case 'bt-step': ui.step = +v || 0; K.render(); window.scrollTo({ top: 0 }); return true;
      case 'bt-pal': { const p = PALETTES[+v]; if (b && p) { b.brand.a = p[0]; b.brand.b = p[1]; b.brand.c = p[2]; done(); } return true; }
      case 'bt-brand': if (!b) return true; if (el.dataset.k === 'noart') b.brand.art = null; else b.brand[el.dataset.k] = v; done(); return true;
      case 'bt-regen': if (!b) return true;
        if (v === 'all') { b.teams = []; for (let i = 0; i < b.size; i++) b.teams.push(genTeam(b, i, b.size)); }
        else b.teams.forEach((t, i) => { if (b.region !== 'mixed') t.region = b.region; t.players = genPlayers(b, t, teamLevel(b, i, b.teams.length)); });
        done(); return true;
      case 'bt-team': openTeam(+v); return true;
      case 'bt-tlogo': { const t = b.teams[+v]; readTeamForm(t); t.seed = ri(1, 9999); persist(); register(); openTeam(+v); K.render(); return true; }
      case 'bt-tplayers': { const t = b.teams[+v]; readTeamForm(t); t.players = genPlayers(b, t, avg(t)); persist(); openTeam(+v); K.render(); return true; }
      case 'bt-tsave': { const t = b.teams[+v]; if (!readTeamForm(t)) return true; K.closeModal(); done(); K.toast(entName(b, t) + ' saved.'); return true; }
      case 'bt-format': b.format = v; done(); return true;
      case 'bt-mode': b.mode = +v === 1 || +v === 2 ? +v : 3; done(); return true;
      case 'bt-start': case 'bt-setup': {
        syncTeams(b); register();
        const n = b.teams.length, cfg = { format: b.format, size: n, groupSize: groupSizeFor(n), advance: 2, teams: b.teams.map((t) => teamId(b, t)), title: b.brand.name, theme: themeKey(b) };
        persist(); K.startBuilt(cfg, a === 'bt-setup' && modeOf(b) === 3, modeOf(b) === 3 ? null : { side: { n: modeOf(b), builder: true } });
        return true;
      }
      case 'bt-delete': K.confirm('Delete ' + b.brand.name + '?', 'The tournament, its branding and its teams are removed from this browser.', 'Delete', () => {
        K.state.customTeams = K.state.customTeams.filter((x) => x.builder !== b.id); K.invalidateTeams();
        D.list = D.list.filter((x) => x.id !== b.id); D.cur = D.list[0] ? D.list[0].id : null; persist(); register(); K.closeModal(); K.render(); });
        return true;
    }
    return false;
  }

  function attach(api) { K = api; register(); }
  global.RLBuilder = { attach, render, onAction, register, get count() { return D.list.length; }, get themeKey() { const b = cur(); return b ? themeKey(b) : null; }, eventLogo };
})(window);
