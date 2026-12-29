/* RL Esports Simulator — Theme studio.
 *
 * Create your own event themes and host cities, or edit any built-in one: a name, three brand colours and
 * optional key art; for host cities the country, region and whether they host Majors, Worlds or both; an intro
 * (landmark, nickname, welcome line, sky and weather, camera move, title animation); the intro anthem's musical
 * style and the background music. Saved in this browser (localStorage "rlsim.studio", part of the full backup).
 *
 * The rest of the site reads it through window.RLStudio:
 *   apply()            writes the themes into window.RL_EVENT_THEMES (built-ins keep their original to reset to)
 *   hosts()            custom host cities, for the career's host rotation (js/career.js)
 *   scene(city)        intro and music settings for a city / intro name (js/cutscene.js, js/music.js, js/bgm.js)
 *   bgmFor(key)        the background-music choice for a theme key (js/bgm.js)
 *   introOn(key), playIntro(key, o)   the intro of a custom tournament that wears the theme (js/app.js)
 */
(function (global) {
  'use strict';
  const KEY = 'rlsim.studio';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hostKey = (city) => 'host-' + city.toLowerCase().replace(/[^a-z]+/g, '-'); // the same as js/career.js
  const onColor = (hex) => { if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '#fff'; const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] > 0.45 ? '#0b1022' : '#fff'; };
  const ic = (n) => (global.RLIcon ? global.RLIcon(n) : '');

  /* ---------- options ---------- */
  const REGIONS = { EU: 'Europe', NA: 'North America', SAM: 'South America', MENA: 'Middle East & North Africa', OCE: 'Oceania', APAC: 'Asia-Pacific', SSA: 'Sub-Saharan Africa' };
  const LANDMARKS = { skyline: 'Skyscrapers', needle: 'TV tower', spike: 'Supertall tower', twin: 'Twin towers', ball: 'Tower with a sphere', pagoda: 'Pagoda tower', eiffel: 'Iron lattice tower', bridge: 'Suspension bridge', opera: 'Opera house shells', mountain: 'Mountains', pyramid: 'Pyramids', colosseum: 'Amphitheatre', temple: 'Columned temple', mosque: 'Domed mosque', minaret: 'Minaret', castle: 'Castle', spire: 'Cathedral spires', onion: 'Onion domes', gate: 'Triumphal gate', gables: 'Canal houses', palms: 'Palm-lined beach', wheel: 'Big wheel', stupa: 'Temple stupa', ship: 'Skyline with a deck on top', ring: 'Tower with an arch', obelisk: 'Obelisk', wave: 'Wave-shaped arena', palace: 'Palace', cactus: 'Desert and cacti' };
  const MOODS = { auto: 'Automatic (from the city)', golden: 'Golden hour, clear sky', neon: 'Neon night in the rain', fireworks: 'Night with fireworks', storm: 'Thunderstorm', fog: 'Misty morning', snow: 'Snowfall', aurora: 'Northern lights', desert: 'Desert sunset and sand', tropic: 'Tropical sunrise', blossom: 'Blossom in the wind' };
  const OPENS = { auto: 'Automatic', bands: 'Colour bands', iris: 'Iris', pan: 'Pan across the city', drone: 'Drone flight', zoom: 'Zoom in', shutter: 'Shutter' };
  const TITLES = { auto: 'Automatic', rise: 'Letters rise', stamp: 'Stamp', type: 'Typewriter', wave: 'Wave', split: 'Split', neon: 'Neon sign' };
  const STYLE_LABEL = {
    edo: 'Japan · shakuhachi & koto', naniwa: 'Japan · shamisen festival', korea: 'Korea · daegeum & gayageum', samul: 'Korea · samul nori drums', china: 'China · erhu & guzheng', canton: 'China · lion dance', taiwan: 'Taiwan · dizi & guzheng',
    thai: 'Thailand · khlui & ranat', gamelan: 'Indonesia · gamelan', malay: 'Malaysia · serunai & gambus', kulintang: 'Philippines · kulintang', vietnam: 'Vietnam · dan bau', lioncity: 'Singapore · erhu & suling',
    bollywood: 'India · sitar & shehnai', khaleeji: 'Gulf · oud & qanun', ardah: 'Saudi · ardah drums', egypt: 'Egypt · ney & qanun', levant: 'Levant · mijwiz & oud', gnawa: 'Morocco · gnawa', maghreb: 'North Africa · kamanja',
    turkey: 'Türkiye · ney & clarinet', greek: 'Greece · bouzouki', hungary: 'Hungary · violin & cimbalom', romania: 'Romania · panpipes', flamenco: 'Spain · flamenco', rumba: 'Spain · rumba', valencia: 'Spain · dolçaina', fado: 'Portugal · fado',
    italy: 'Italy · mandolin & accordion', opera: 'Italy · opera', musette: 'France · musette accordion', provence: 'France · Provençal fife', auvergne: 'France · hurdy-gurdy', belgium: 'Belgium · brass & accordion',
    bavaria: 'Bavaria · oompah brass', techno: 'Berlin techno', hanse: 'North Germany · sea shanty', karneval: 'Carnival brass', vienna: 'Vienna · waltz', alpine: 'Alps · alphorn', dutch: 'Netherlands · street organ', chopin: 'Poland · piano & violin', goral: 'Poland · highland fiddle', bohemia: 'Czechia · polka',
    hardstyle: 'Hardstyle', synthwave: 'Synthwave', dance: 'EDM', salsa: 'Salsa', reggaeton: 'Reggaeton', british: 'Britain · brass band', metal: 'Metal', scottish: 'Scotland · bagpipes', irish: 'Ireland · uilleann pipes', celticpunk: 'Celtic punk',
    danish: 'Denmark · folk fiddle', swedish: 'Sweden · nyckelharpa', norway: 'Norway · Hardanger fiddle', finland: 'Finland · kantele', country: 'Country', bluegrass: 'Bluegrass', western: 'Western whistle', trap: 'Trap', boombap: 'Boom bap', blues: 'Blues', philly: 'Philly soul', grunge: 'Grunge', rock: 'Stadium rock', orchestral: 'Film orchestra',
    quebec: 'Québec · fiddle & accordion', indiefolk: 'Indie folk', urban: 'R&B', mariachi: 'Mexico · mariachi', norteno: 'Mexico · norteño', cumbia: 'Colombia · cumbia', afroperu: 'Peru · Afro-Peruvian', andes: 'Andes · quena & panpipes', cueca: 'Chile · cueca',
    samba: 'Brazil · samba', bossa: 'Brazil · bossa nova', caipira: 'Brazil · viola caipira', tango: 'Argentina · tango', candombe: 'Uruguay · candombe', afrobeat: 'Nigeria · Afrobeat', highlife: 'Ghana · highlife', benga: 'Kenya · benga', amapiano: 'South Africa · amapiano', maskandi: 'South Africa · maskandi', goema: 'Cape Town · goema',
    aussie: 'Australia · rock', pubrock: 'Australia · pub rock', aotearoa: 'New Zealand · kōauau', worlds: 'Worlds · cinematic orchestra',
  };
  const TRACKS = { home: 'Chill house (main menu)', major: 'Major groove', worlds: 'Worlds · orchestral', ewc: 'Esports World Cup · desert bass', enc: 'Nations Cup · world groove', fifae: 'FIFAe · stadium house', 'region-eu': 'Europe · French house', 'region-na': 'North America · synthwave', 'region-sam': 'South America · bossa', 'region-mena': 'MENA · oud & maqsum', 'region-oce': 'Oceania · ukulele & steel pan', 'region-apac': 'Asia-Pacific · lo-fi koto', 'region-ssa': 'Africa · amapiano', duel: '1v1 · dark techno', doubles: '2v2 · future bass' };
  const COUNTRIES = ['Argentina', 'Australia', 'Austria', 'Belgium', 'Brazil', 'Canada', 'Chile', 'China', 'Colombia', 'Czechia', 'Denmark', 'Ecuador', 'Egypt', 'England', 'Finland', 'France', 'Germany', 'Ghana', 'Greece', 'Hong Kong', 'Hungary', 'India', 'Indonesia', 'Ireland', 'Italy', 'Japan', 'Jordan', 'Kenya', 'Kuwait', 'Malaysia', 'Mexico', 'Morocco', 'Netherlands', 'New Zealand', 'Nigeria', 'Norway', 'Oman', 'Peru', 'Philippines', 'Poland', 'Portugal', 'Qatar', 'Romania', 'Saudi Arabia', 'Scotland', 'Singapore', 'South Africa', 'South Korea', 'Spain', 'Sweden', 'Switzerland', 'Taiwan', 'Thailand', 'Tunisia', 'Türkiye', 'United Arab Emirates', 'United Kingdom', 'United States', 'Uruguay', 'Vietnam', 'Wales'];

  /* ---------- data ---------- */
  function load() { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && d.themes && typeof d.themes === 'object') return d; } catch (e) { /* blocked or broken */ } return { v: 1, themes: {} }; }
  let D = load();
  let K = null; // the app's helpers (attach)
  const orig = {}; // built-in themes as shipped, before any edit (null = the key did not exist)
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(D)); return true; } catch (e) { if (K) K.toast('Could not save: this browser’s storage is full. Try a smaller key art image.'); return false; }
  }
  const TH = () => (global.RL_EVENT_THEMES = global.RL_EVENT_THEMES || {});
  /** Write every studio theme into the site's theme list (built-ins: only what you changed). */
  function apply() {
    const T = TH();
    Object.keys(orig).forEach((k) => { if (orig[k] === null) delete T[k]; else T[k] = Object.assign({}, orig[k]); });
    Object.keys(D.themes).forEach((k) => {
      const s = D.themes[k];
      if (!(k in orig)) orig[k] = T[k] ? Object.assign({}, T[k]) : null;
      const t = T[k] ? Object.assign({}, T[k]) : { name: s.name || 'Untitled', a: '#2f6fec', b: '#0b1a44', c: '#ffffff' };
      ['name', 'a', 'b', 'c'].forEach((f) => { if (s[f]) t[f] = s[f]; });
      if (s.art) t.art = s.art; else if (s.noArt) delete t.art;
      if (s.a || !t.on) t.on = onColor(t.a);
      t.studio = true;
      T[k] = t;
    });
    try { document.dispatchEvent(new CustomEvent('rlstudio:change')); } catch (e) { /* old browser */ }
  }
  const isCustom = (k) => !!(D.themes[k] && D.themes[k].custom);
  const builtIn = (k) => (k in orig ? orig[k] : TH()[k]) || null;
  /** The city (intro name) a theme stands for. */
  function cityOf(k) {
    const s = D.themes[k] || {};
    if (s.host && s.host.city) return s.host.city;
    if (s.intro && s.intro.city) return s.intro.city;
    const b = builtIn(k);
    if (/^host-/.test(k) && b) return b.name.split(',')[0].trim();
    return (s.name || (b && b.name) || '').trim();
  }
  function countryOf(k) {
    const s = D.themes[k] || {};
    if (s.host && s.host.country) return s.host.country;
    if (s.intro && s.intro.country) return s.intro.country;
    const b = builtIn(k);
    return /^host-/.test(k) && b ? b.name.split(',').slice(1).join(',').trim() : '';
  }
  /** Intro and music settings for a city or intro name, if the studio has any. */
  function scene(city) {
    if (!city) return null;
    for (const k of Object.keys(D.themes)) {
      const s = D.themes[k];
      if (!(s.intro || s.anthem || s.bgm)) continue;
      if (cityOf(k) === city) return Object.assign({ key: k, country: countryOf(k) }, s.intro || {}, { anthem: s.anthem || '', bgm: s.bgm || '' });
    }
    return null;
  }
  /** Background music for a theme key: { track } or { style, seed } or { intro: city } — or null for the default. */
  function bgmFor(key) {
    const s = key && D.themes[key];
    if (!s || !s.bgm || s.bgm === 'auto') return null;
    if (s.bgm === 'intro') return { intro: cityOf(key), country: countryOf(key) };
    if (s.bgm.startsWith('track:')) return { track: s.bgm.slice(6) };
    if (s.bgm.startsWith('style:')) return { style: s.bgm.slice(6), seed: cityOf(key) || key };
    return null;
  }
  /** Custom host cities for the career rotation. */
  function hosts() {
    const T = TH();
    return Object.keys(D.themes).filter((k) => D.themes[k].custom && D.themes[k].host && D.themes[k].host.city).map((k) => {
      const s = D.themes[k], t = T[k] || s;
      return { key: k, city: s.host.city, country: s.host.country || '', region: s.host.region || 'EU', use: s.host.use || 'major', soon: !!s.host.soon, a: t.a, b: t.b, c: t.c };
    });
  }
  const introOn = (k) => !!(D.themes[k] && D.themes[k].intro && D.themes[k].intro.on);

  /* ---------- the intro ---------- */
  function playIntro(k, o) {
    if (!global.RLCutscene) return;
    o = o || {};
    const t = TH()[k] || {}, s = D.themes[k] || {}, city = cityOf(k) || t.name || 'Your event', country = countryOf(k);
    const flag = country && global.RL_DATA && global.RL_DATA.flagFor ? global.RL_DATA.flagFor(country === 'United Kingdom' ? 'England' : country) : '';
    global.RLCutscene.play({ city, country, flag, palette: { a: t.a || '#2f6fec', b: t.b || '#0b1a44', c: t.c || '#ffffff' }, kicker: (s.intro && s.intro.kicker) || o.kicker || t.name || city, chip: o.chip || null, field: o.field || [], note: o.note || '' }, o.done);
  }

  /* ---------- page ---------- */
  const ui = { sel: null, list: 'mine', q: '' };
  const listKeys = () => {
    const T = TH(), q = ui.q.toLowerCase();
    let keys = Object.keys(T).filter((k) => T[k] && T[k].a);
    if (ui.list === 'mine') keys = keys.filter((k) => isCustom(k) || D.themes[k]);
    else if (ui.list === 'hosts') keys = keys.filter((k) => /^host-/.test(k));
    else keys = keys.filter((k) => !/^host-/.test(k) && !isCustom(k));
    if (q) keys = keys.filter((k) => (T[k].name || '').toLowerCase().includes(q));
    return keys.sort((a, b) => (isCustom(b) - isCustom(a)) || (T[a].name || '').localeCompare(T[b].name || ''));
  };
  const sw = (t) => `<span class="sd-sw" aria-hidden="true"><i style="background:${t.a}"></i><i style="background:${t.b}"></i><i style="background:${t.c}"></i></span>`;
  const opts = (map, cur) => Object.entries(map).map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');
  function styleOpts(cur, withAuto) {
    const fam = {};
    const M = global.RLMusic && global.RLMusic.STYLE ? global.RLMusic.STYLE : {};
    Object.keys(STYLE_LABEL).filter((k) => !Object.keys(M).length || M[k]).forEach((k) => { const f = (M[k] && M[k].fam) || 'other'; (fam[f] = fam[f] || []).push(k); });
    const FN = { japan: 'Japan', eastasia: 'East Asia', sea: 'South-East Asia', india: 'India', arab: 'Arab world', balkan: 'Eastern Mediterranean & Balkans', spain: 'Iberia', italy: 'Italy', musette: 'France & Belgium', brass: 'Central Europe', dance: 'Electronic & Latin dance', british: 'Britain', scottish: 'Scotland', irish: 'Ireland', nordic: 'Nordics', usa: 'United States', canada: 'Canada', mariachi: 'Mexico', andes: 'Andes & Colombia', brazil: 'Brazil', tango: 'Río de la Plata', africa: 'Africa', oceania: 'Oceania', worlds: 'Orchestral', other: 'Other' };
    return (withAuto ? `<option value=""${!cur ? ' selected' : ''}>${esc(withAuto)}</option>` : '') + Object.keys(fam).map((f) => `<optgroup label="${esc(FN[f] || f)}">${fam[f].map((k) => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(STYLE_LABEL[k])}</option>`).join('')}</optgroup>`).join('');
  }
  function bgmOpts(cur) {
    cur = cur || 'auto';
    return `<option value="auto"${cur === 'auto' ? ' selected' : ''}>Automatic (the site’s choice)</option><option value="intro"${cur === 'intro' ? ' selected' : ''}>A relaxed take on the intro music</option>
      <optgroup label="Site tracks">${Object.entries(TRACKS).map(([v, l]) => `<option value="track:${v}"${cur === 'track:' + v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>
      <optgroup label="Any musical style">${Object.entries(STYLE_LABEL).filter(([v]) => v !== 'worlds').map(([v, l]) => `<option value="style:${v}"${cur === 'style:' + v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>`;
  }
  function editorHTML(k) {
    const T = TH(), t = T[k], s = D.themes[k] || {}, custom = isCustom(k), host = /^host-/.test(k), b = builtIn(k);
    const I = s.intro || {}, H = s.host || {};
    const auto = global.RLCutscene && global.RLCutscene.styleFor ? global.RLCutscene.styleFor(cityOf(k)) : {};
    const city = cityOf(k), country = countryOf(k);
    const autoStyle = global.RLMusic && global.RLMusic.styleOf ? global.RLMusic.styleOf(city, country) : '';
    const edited = !custom && D.themes[k];
    return `<div class="sd-prev" style="--e1:${t.a};--e2:${t.b};--e3:${t.c};--eon:${t.on || '#fff'}${t.art ? `;--art:url(${t.art})` : ''}">
        <div class="sd-banner${t.art ? ' art' : ''}"><small>${custom ? (host ? 'Your host city' : 'Your theme') : host ? 'Host city' : 'Built-in theme'}${edited ? ' · edited' : ''}</small><b>${esc(t.name)}</b>${sw(t)}</div>
        <div class="sd-sample"><span class="sd-chip">Grand final</span><span class="sd-btn">Start tournament</span><span class="sd-score"><i>3</i><i>2</i></span></div>
      </div>
      <section class="sd-sec"><h3>${ic('edit')} Branding</h3>
        <div class="sd-row"><label class="field sd-grow"><span class="field-label">Name</span><input class="input" data-f="name" value="${esc(s.name || t.name)}" maxlength="60" /></label></div>
        <div class="sd-colors">${[['a', 'Main colour'], ['b', 'Dark colour'], ['c', 'Highlight']].map(([f, l]) => `<label class="sd-color"><input type="color" data-f="${f}" value="${esc(t[f])}" /><span><b>${l}</b><small class="mono">${esc(String(t[f]).toUpperCase())}</small></span></label>`).join('')}
          <button class="btn sm" data-action="sd-shuffle" type="button">${ic('replay')} Shuffle colours</button></div>
        <div class="sd-row"><div class="field sd-grow"><span class="field-label">Key art <span class="muted">(optional, shown behind the event)</span></span>
          <div class="sd-art">${t.art ? `<img src="${t.art}" alt="" />` : '<span class="muted">No key art</span>'}<label class="btn sm">${ic('upload')} Upload image<input type="file" accept="image/*" id="sdArt" hidden /></label>${t.art ? '<button class="btn sm" data-action="sd-art-del" type="button">Remove</button>' : ''}</div></div></div>
      </section>
      ${custom && host ? `<section class="sd-sec"><h3>${ic('home')} Host city</h3>
        <div class="sd-grid2"><label class="field"><span class="field-label">City</span><input class="input" data-f="host.city" value="${esc(H.city || '')}" maxlength="40" /></label>
          <label class="field"><span class="field-label">Country</span><input class="input" data-f="host.country" list="sdCountries" value="${esc(H.country || '')}" maxlength="40" /></label>
          <label class="field"><span class="field-label">Region</span><select class="select" data-f="host.region">${opts(REGIONS, H.region || 'EU')}</select></label>
          <label class="field"><span class="field-label">In the career it hosts</span><select class="select" data-f="host.use">${opts({ major: 'Majors', worlds: 'World Championships', both: 'Majors and Worlds', none: 'Nothing (custom tournaments only)' }, H.use || 'major')}</select></label></div>
        <label class="sd-check"><input type="checkbox" data-f="host.soon"${H.soon ? ' checked' : ''} /> Host as soon as possible <span class="muted">(next time a career draws its hosts, at the start of a season)</span></label>
      </section>` : ''}
      <section class="sd-sec"><h3>${ic('play')} Intro</h3>
        ${custom && !host ? `<label class="sd-check"><input type="checkbox" data-f="intro.on"${I.on ? ' checked' : ''} /> Play this intro when a tournament with this theme starts</label>` : `<p class="help">${host ? 'Plays before every Major or Worlds this city hosts in a career.' : 'Plays wherever this event already has an intro.'}${custom ? '' : ' Leave a field on Automatic to keep the original.'}</p>`}
        <div class="sd-grid2">
          ${custom && !host ? `<label class="field"><span class="field-label">Big title (city or event name)</span><input class="input" data-f="intro.city" value="${esc(I.city || '')}" placeholder="${esc(t.name)}" maxlength="40" /></label>
          <label class="field"><span class="field-label">Country (flag and welcome language)</span><input class="input" data-f="intro.country" list="sdCountries" value="${esc(I.country || '')}" maxlength="40" /></label>` : ''}
          <label class="field"><span class="field-label">Line above the title</span><input class="input" data-f="intro.kicker" value="${esc(I.kicker || '')}" placeholder="${esc(t.name)}" maxlength="70" /></label>
          <label class="field"><span class="field-label">Welcome line</span><input class="input" data-f="intro.hello" value="${esc(I.hello || '')}" placeholder="Automatic (in the country’s language)" maxlength="40" /></label>
          <label class="field"><span class="field-label">Landmark</span><select class="select" data-f="intro.lm"><option value="">Automatic</option>${opts(LANDMARKS, I.lm || '')}</select></label>
          <label class="field"><span class="field-label">Landmark name</span><input class="input" data-f="intro.lmName" value="${esc(I.lmName || '')}" placeholder="e.g. The Grand Arena" maxlength="50" /></label>
          <label class="field"><span class="field-label">Nickname</span><input class="input" data-f="intro.nick" value="${esc(I.nick || '')}" placeholder="e.g. The city that never sleeps" maxlength="50" /></label>
          <label class="field"><span class="field-label">Sky and weather</span><select class="select" data-f="intro.mood">${opts(Object.assign({}, MOODS, { auto: `Automatic${auto.mood ? ' (' + MOODS[auto.mood].toLowerCase() + ')' : ''}` }), I.mood || 'auto')}</select></label>
          <label class="field"><span class="field-label">Camera</span><select class="select" data-f="intro.open">${opts(OPENS, I.open || 'auto')}</select></label>
          <label class="field"><span class="field-label">Title animation</span><select class="select" data-f="intro.title">${opts(TITLES, I.title || 'auto')}</select></label>
        </div>
        <button class="btn primary" data-action="sd-play" type="button">${ic('play')} Preview intro</button>
      </section>
      <section class="sd-sec"><h3>${ic('sound')} Sound</h3>
        <div class="sd-grid2">
          <label class="field"><span class="field-label">Intro music</span><select class="select" data-f="anthem">${styleOpts(s.anthem || '', `Automatic${autoStyle && STYLE_LABEL[autoStyle] ? ' (' + STYLE_LABEL[autoStyle] + ')' : ''}`)}</select>
            <span class="sd-acts"><button class="btn sm" data-action="sd-anthem" type="button">${ic('play')} Listen</button><button class="btn sm" data-action="sd-stop" type="button">Stop</button></span></label>
          <label class="field"><span class="field-label">Background music</span><select class="select" data-f="bgm">${bgmOpts(s.bgm)}</select>
            <span class="sd-acts"><button class="btn sm" data-action="sd-bgm" type="button">${ic('play')} Listen</button></span><small class="help">Plays while tournaments with this theme run${host ? ' and while this city hosts in a career' : ''}. It also plays on this page while you edit.</small></label>
        </div>
      </section>
      <div class="sd-foot">${custom ? `<button class="btn danger" data-action="sd-del" type="button">Delete ${host ? 'city' : 'theme'}</button>` : edited ? '<button class="btn" data-action="sd-reset" type="button">Reset to original</button>' : ''}
        <button class="btn" data-action="sd-dup" type="button">${ic('edit')} Duplicate as a new theme</button>
        <button class="btn primary" data-action="sd-use" type="button">${ic('trophy')} Use in a custom tournament</button></div>`;
  }
  function render(app) {
    const T = TH();
    const keys = listKeys();
    if (!ui.sel || !T[ui.sel]) ui.sel = keys[0] || null;
    const nMine = Object.keys(D.themes).length;
    app.innerHTML = `<div class="page-head" data-crumb="Main menu  ›  Theme studio"><button class="btn sm" data-action="nav" data-v="home">${ic('left')} Main menu</button><h1>Theme studio</h1>
        <div class="head-actions"><button class="btn primary" data-action="sd-new" data-v="theme">+ New theme</button><button class="btn" data-action="sd-new" data-v="host">+ New host city</button><button class="btn" data-action="sd-export">${ic('download')} Export</button><button class="btn" data-action="sd-import">${ic('upload')} Import</button></div></div>
      <div class="sd">
        <aside class="tile sd-side">
          <div class="seg sd-tabs">${[['mine', `Yours${nMine ? ' · ' + nMine : ''}`], ['hosts', 'Host cities'], ['events', 'Events']].map(([v, l]) => `<button class="${ui.list === v ? 'active' : ''}" data-action="sd-list" data-v="${v}">${l}</button>`).join('')}</div>
          <div class="search"><input class="input" id="sdQ" placeholder="Search themes" value="${esc(ui.q)}" aria-label="Search themes" /></div>
          <div class="sd-list">${keys.length ? keys.map((k) => `<button class="sd-item${k === ui.sel ? ' on' : ''}" data-action="sd-pick" data-v="${esc(k)}">${sw(T[k])}<span><b>${esc(T[k].name)}</b><small>${isCustom(k) ? (/^host-/.test(k) ? 'Your host city' : 'Your theme') : D.themes[k] ? 'Edited' : /^host-/.test(k) ? 'Host city' : 'Built-in'}</small></span></button>`).join('') : `<p class="muted sd-empty">${ui.list === 'mine' ? 'Nothing yet. Create a theme or a host city, or open any built-in one and change it.' : 'No themes match.'}</p>`}</div>
        </aside>
        <section class="tile sd-main">${ui.sel ? editorHTML(ui.sel) : '<h3 class="tpl-h">Start with an idea</h3><p class="help">Pick one, then change its colours, picture, intro and music.</p><div class="tpl sdi">' + IDEAS.map((x, i) => `<button type="button" data-action="sd-new" data-v="${i}" style="--a:${x[1]};--b:${x[2]};--c:${x[3]}"><i></i><span><b>${x[0]}</b></span></button>`).join('') + '</div>'}</section>
      </div>
      <datalist id="sdCountries">${COUNTRIES.map((c) => `<option value="${esc(c)}"></option>`).join('')}</datalist>`;
    bind(app);
  }
  let saveT = null;
  const rerender = () => { if (K) K.render(); };
  function setField(k, f, v) {
    const s = (D.themes[k] = D.themes[k] || {});
    const [a, b] = f.split('.');
    if (b) { s[a] = s[a] || {}; if (v === '' || v === false || v === 'auto') delete s[a][b]; else s[a][b] = v; if (!Object.keys(s[a]).length && a !== 'host') delete s[a]; }
    else if (v === '' || v === 'auto') delete s[a]; else s[a] = v;
    if (!s.custom && !Object.keys(s).length) delete D.themes[k];
  }
  function bind(app) {
    const q = app.querySelector('#sdQ');
    if (q) q.addEventListener('input', () => { ui.q = q.value; const p = q.selectionStart; rerender(); const n = document.getElementById('sdQ'); if (n) { n.focus(); n.setSelectionRange(p, p); } });
    const k = ui.sel; if (!k) return;
    app.querySelectorAll('.sd-main [data-f]').forEach((el) => {
      const f = el.dataset.f, live = el.type === 'color' || el.tagName === 'INPUT' && el.type !== 'checkbox';
      const commit = (redraw) => {
        let v = el.type === 'checkbox' ? el.checked : el.value;
        if (typeof v === 'string') v = v.trim();
        if (f === 'name' && !v) return;
        if (f === 'host.city' && v) { if (!renameHost(k, v)) { el.value = D.themes[k].host.city; return; } return; }
        setField(k, f, v);
        apply(); persist();
        if (redraw) rerender(); else paintPreview(app, k);
      };
      if (live) { el.addEventListener('input', () => { clearTimeout(saveT); saveT = setTimeout(() => commit(false), el.type === 'color' ? 60 : 350); }); el.addEventListener('change', () => commit(true)); }
      else el.addEventListener('change', () => commit(true));
    });
    const art = app.querySelector('#sdArt');
    if (art) art.addEventListener('change', () => { const f = art.files && art.files[0]; if (f) readArt(f, (url) => { const s = (D.themes[k] = D.themes[k] || {}); s.art = url; delete s.noArt; apply(); if (persist()) K.toast('Key art added'); rerender(); }); });
  }
  /** Colours change live without redrawing the form. */
  function paintPreview(app, k) {
    const t = TH()[k], p = app.querySelector('.sd-prev'); if (!p || !t) return;
    p.style.setProperty('--e1', t.a); p.style.setProperty('--e2', t.b); p.style.setProperty('--e3', t.c); p.style.setProperty('--eon', t.on || '#fff');
    p.querySelector('.sd-banner b').textContent = t.name;
    p.querySelectorAll('.sd-sw i').forEach((i, n) => (i.style.background = [t.a, t.b, t.c][n]));
    const it = app.querySelector(`.sd-item[data-v="${CSS.escape(k)}"]`); if (it) { it.querySelectorAll('.sd-sw i').forEach((i, n) => (i.style.background = [t.a, t.b, t.c][n])); it.querySelector('b').textContent = t.name; }
    app.querySelectorAll('.sd-color').forEach((l) => { const i = l.querySelector('input'); l.querySelector('small').textContent = i.value.toUpperCase(); });
  }
  /** A host city's key follows its name (career reads host-<city>), so renaming moves the theme. */
  function renameHost(k, city) {
    const nk = hostKey(city);
    if (nk === k) { D.themes[k].host.city = city; apply(); persist(); rerender(); return true; }
    if (TH()[nk]) { K.toast('There is already a host city called ' + city + '.'); return false; }
    const s = D.themes[k]; delete D.themes[k]; s.host.city = city; if (!s.nameSet) s.name = city + (s.host.country ? ', ' + s.host.country : '');
    D.themes[nk] = s; ui.sel = nk; apply(); persist(); rerender(); return true;
  }
  /** Key art: scaled down to 1280 px wide and stored as JPEG (localStorage is small). */
  function readArt(file, done) {
    const r = new FileReader();
    r.onload = () => { const img = new Image(); img.onload = () => { const sc = Math.min(1, 1280 / img.width), c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', 0.8)); }; img.onerror = () => K.toast('That image could not be read.'); img.src = r.result; };
    r.readAsDataURL(file);
  }
  const hsl = (h, s, l) => { s /= 100; l /= 100; const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
  function shuffle() { const h = Math.floor(Math.random() * 360), s = 60 + Math.random() * 30; return { a: hsl(h, s, 48 + Math.random() * 10), b: hsl((h + 200 + Math.random() * 40) % 360, 55, 10 + Math.random() * 8), c: Math.random() < 0.35 ? '#ffffff' : hsl((h + 150 + Math.random() * 60) % 360, 90, 62) }; }
  const IDEAS = [['Neon Harbour', '#06B6D4', '#0B1026', '#F472B6'], ['Desert Royale', '#D97706', '#2A1408', '#FDE68A'], ['Northern Lights', '#22C55E', '#0B1B3A', '#A78BFA'], ['Cherry Final', '#E11D48', '#2B0A18', '#FDF2F8'], ['Deep Sea', '#2563EB', '#031525', '#5EEAD4'], ['Championship Gold', '#CA8A04', '#111111', '#FFF7D6'], ['Volcano', '#EA580C', '#1A0A0A', '#FACC15'], ['Violet Arena', '#7C3AED', '#160B2E', '#38BDF8']];
  function newTheme(kind) {
    const pal = shuffle(), idea = /^\d+$/.test(kind || '') ? IDEAS[+kind] : null; if (idea) { pal.a = idea[1]; pal.b = idea[2]; pal.c = idea[3]; }
    if (kind === 'host') {
      let n = 1, city = 'New City'; while (TH()[hostKey(city)]) city = 'New City ' + ++n;
      const k = hostKey(city);
      D.themes[k] = Object.assign({ custom: true, name: city, host: { city, country: '', region: 'EU', use: 'major', soon: true }, bgm: 'intro' }, pal);
      ui.sel = k; ui.list = 'mine';
    } else {
      let n = 1; while (TH()['my-' + n] || D.themes['my-' + n]) n++;
      const k = 'my-' + n;
      D.themes[k] = Object.assign({ custom: true, name: idea ? idea[0] : 'My event ' + n, intro: { on: true }, bgm: 'intro' }, pal);
      ui.sel = k; ui.list = 'mine';
    }
    apply(); persist(); rerender();
    setTimeout(() => { const i = document.querySelector(kind === 'host' ? '[data-f="host.city"]' : '[data-f="name"]'); if (i) { i.focus(); i.select(); } }, 30);
  }
  function sampleField() {
    const list = K && K.topTeams ? K.topTeams(16) : [];
    return list.map((t) => ({ badge: K.badge(t, 'md'), name: t.name, short: t.tag || t.name, region: t.region }));
  }
  function onAction(a, v, el) {
    const k = ui.sel, T = TH();
    switch (a) {
      case 'sd-list': ui.list = v; ui.sel = null; rerender(); return true;
      case 'sd-pick': ui.sel = v; rerender(); { const m = document.querySelector('.sd-main'); if (m && global.innerWidth < 900) m.scrollIntoView({ behavior: 'smooth' }); } return true;
      case 'sd-new': newTheme(v); return true;
      case 'sd-shuffle': Object.assign((D.themes[k] = D.themes[k] || {}), shuffle()); apply(); persist(); rerender(); return true;
      case 'sd-art-del': { const s = (D.themes[k] = D.themes[k] || {}); delete s.art; if (builtIn(k) && builtIn(k).art) s.noArt = true; apply(); persist(); rerender(); return true; }
      case 'sd-play': playIntro(k, { field: sampleField(), note: 'Preview with the 16 best teams.', kicker: T[k].name }); return true;
      case 'sd-anthem': { if (!global.RLMusic) return true; if (global.RLSfx && !global.RLSfx.music) K.toast('Intro music is off in Settings, so this preview is silent.'); global.RLMusic.start({ city: cityOf(k) || T[k].name, country: countryOf(k) }); return true; }
      case 'sd-stop': if (global.RLMusic) global.RLMusic.stop(); return true;
      case 'sd-bgm': if (global.RLSfx && !global.RLSfx.bgm) { global.RLSfx.set({ bgm: true }); K.toast('Background music turned on'); } if (global.RLMusic) global.RLMusic.stop(); if (global.RLBgm) { global.RLBgm.setContext({ key: '', name: '' }); global.RLBgm.setContext({ key: k, name: T[k].name }); } return true;
      case 'sd-reset': delete D.themes[k]; apply(); persist(); K.toast('Back to the original'); rerender(); return true;
      case 'sd-del': {
        const nm = T[k].name;
        K.confirm(`Delete “${nm}”?`, 'Tournaments and careers that use it fall back to the site colours.', 'Delete', () => { delete D.themes[k]; ui.sel = null; apply(); persist(); K.toast('Deleted ' + nm); rerender(); });
        return true;
      }
      case 'sd-dup': {
        const t = T[k], s = D.themes[k] || {}; let n = 1; while (T['my-' + n] || D.themes['my-' + n]) n++;
        const nk = 'my-' + n;
        D.themes[nk] = { custom: true, name: t.name + ' (copy)', a: t.a, b: t.b, c: t.c, intro: Object.assign({ on: true, city: cityOf(k), country: countryOf(k) }, s.intro || {}), anthem: s.anthem || (global.RLMusic && global.RLMusic.styleOf ? global.RLMusic.styleOf(cityOf(k), countryOf(k)) : ''), bgm: s.bgm || 'intro' };
        if (t.art) D.themes[nk].art = t.art;
        ui.sel = nk; ui.list = 'mine'; apply(); if (persist()) K.toast('Copied as ' + D.themes[nk].name); rerender(); return true;
      }
      case 'sd-use': K.useTheme(k); return true;
      case 'sd-export': {
        const n = Object.keys(D.themes).length; if (!n) { K.toast('Nothing to export yet.'); return true; }
        K.download('rl-sim-themes.json', { kind: 'rlsim-themes', v: 1, themes: D.themes }); return true;
      }
      case 'sd-import': {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
        inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => {
          let d = null; try { d = JSON.parse(r.result); } catch (e) { d = null; }
          if (!d || d.kind !== 'rlsim-themes' || !d.themes || typeof d.themes !== 'object') { K.toast('That is not a theme file.'); return; }
          let n = 0; Object.keys(d.themes).forEach((x) => { const s = d.themes[x]; if (s && typeof s === 'object' && /^[a-z0-9-]+$/.test(x)) { D.themes[x] = s; n++; } });
          apply(); persist(); ui.list = 'mine'; K.toast(`Imported ${n} theme${n === 1 ? '' : 's'}`); rerender(); }; r.readAsText(f); };
        inp.click(); return true;
      }
    }
    return false;
  }
  function attach(api) { K = api; }

  global.RLStudio = { attach, apply, render, onAction, hosts, scene, bgmFor, introOn, playIntro, cityOf, countryOf, get selected() { return ui.sel; }, set selected(k) { ui.sel = k; }, get count() { return Object.keys(D.themes).length; } };
})(window);
