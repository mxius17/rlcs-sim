/* RL Esports Simulator — background music: a chill but hype loop for wherever you are.
 *
 * Synthesised with the same instruments as the host-city anthems (js/music.js), on its own bus in js/sfx.js
 * (Settings: Background music on/off and volume). It fades out whenever an intro or a ceremony is on screen
 * (and while an anthem plays) so the two never overlap, and picks up where it left off afterwards.
 *
 * Every context has its own track (js/app.js tells it where you are with RLBgm.setContext):
 *   - every Major host city: a laid-back take on the city's own music, with its regional instruments
 *     (a koto arpeggio and shakuhachi hook in Tokyo, oud and qanun in Riyadh, cavaquinho and samba in Rio …),
 *     composed from its own seed, so it is never the intro anthem itself;
 *   - Worlds Week (orchestral and cinematic), the Esports World Cup (desert future-bass with qanun and oud),
 *     the Esports Nations Cup (a world-music groove), the FIFAe World Cup (stadium house with a whistle hook);
 *   - the regional Opens (Europe: French-touch house, North America: synthwave, South America: bossa nova,
 *     MENA: oud over a maqsum beat, Oceania: ukulele and steel pan, Asia-Pacific: lo-fi koto, Sub-Saharan
 *     Africa: amapiano), the 1v1 Opens (a dark, tense duel techno) and the 2v2 Opens (bouncy future bass);
 *   - everywhere else: the house loop.
 * Each track runs in 32-bar cycles (intro, groove, lift with the hook, a break that builds back in); every
 * cycle moves to a new key, progression and hook. Switching context crossfades to the new track, and each
 * track remembers where it was.
 *
 * Playlists: every place has ten songs. Song 1 is its theme above. Songs 2–10 are different pieces in the same
 * vibe: the place draws nine of fourteen song forms (festival, ballad, street, club, cinematic, lo-fi, duet,
 * acoustic, jazz, synth-pop, island, march, ambient, rock), each with its own arrangement, chord rhythm and way of writing melodies, played on instruments,
 * scales and rhythms from the place's own musical style and its sister styles (js/music.js STYLE families).
 * Leads, keys, progressions, melodies and titles all come from the place's seed, so every host city, every
 * event and the main menu have playlists of their own. A song plays two cycles (64 bars), then the next one
 * crossfades in; RLBgm.next/prev/select skip around, RLBgm.playlistFor lists any place's songs.
 */
(function (global) {
  'use strict';
  const PROG_MAJ = [[0, 5, 3, 4], [0, 4, 5, 3], [5, 3, 0, 4], [0, 3, 0, 4], [0, 1, 0, 4]];
  const PROG_MIN = [[0, 5, 2, 6], [0, 6, 5, 4], [0, 3, 0, 6], [5, 6, 0, 0], [0, 6, 3, 4]];
  const MINORISH = /minor|dorian|harmonic|hijaz|phryg|minpenta|insen|hungarian|doubleharm|bhairav|pelog|blues/;
  // chimes, mallets and synths sit an octave up; plucked and bowed strings play where the chords are
  const UP = ['bell', 'kalimba', 'carillon', 'ranat', 'kulintang', 'bonang', 'gender', 'epiano', 'synth', 'pluck', 'saw', 'steelpan', 'marimba', 'balafon', 'celesta'];
  /* the tracks: tempo, modes, and which instrument plays the pad, arpeggio, hook (and its answer), bass and drums */
  const T = {
    home: { bpm: 100, scales: ['minor', 'dorian', 'major', 'lydian'], keys: [52, 59], arp: 'pluck', hook: 'bell', hook2: 'epiano', bass: 'sub808', bassPat: 'lofi', drums: 'lofi' },
    major: { bpm: 104, scales: ['major', 'mixo', 'dorian'], keys: [53, 60], arp: 'epiano', hook: 'synth', hook2: 'bell', bass: 'synbass', bassPat: 'eighth', drums: 'lofi' },
    worlds: { bpm: 86, scales: ['minor', 'major', 'dorian'], keys: [53, 60], pad: 'strings', arp: 'piano', hook: 'brass', hook2: 'violin', bass: 'bass', bassPat: 'half', drums: 'epic', drumLvl: 0.45, choir: true, pump: false, verb: 3.0 },
    ewc: { bpm: 104, scales: ['hijaz', 'phrygdom', 'harmonic'], keys: [57, 62], arp: 'qanun', hook: 'saw', hook2: 'oud', bass: 'sub808', bassPat: 'trap', drums: 'khaleeji', drumLvl: 0.6 },
    enc: { bpm: 108, scales: ['major', 'mixo', 'penta'], keys: [55, 62], arp: 'kalimba', hook: 'steelpan', hook2: 'marimba', bass: 'ebass', bassPat: 'tresillo', drums: 'highlife', drumLvl: 0.6 },
    fifae: { bpm: 122, scales: ['major', 'dorian'], keys: [55, 62], arp: 'piano', hook: 'whistle', hook2: 'synth', bass: 'synbass', bassPat: 'eighth', drums: 'four', drumLvl: 0.55, crowd: true },
    'region-eu': { bpm: 118, scales: ['minor', 'dorian'], keys: [53, 60], arp: 'epiano', hook: 'synth', hook2: 'bell', bass: 'synbass', bassPat: 'eighth', drums: 'disco', drumLvl: 0.6 },
    'region-na': { bpm: 100, scales: ['minor', 'dorian'], keys: [52, 59], arp: 'synth', hook: 'saw', hook2: 'gtrlead', bass: 'synbass', bassPat: 'eighth', drums: 'synthwave', drumLvl: 0.6, verb: 2.8 },
    'region-sam': { bpm: 96, scales: ['dorian', 'major', 'lydian'], keys: [52, 59], arp: 'guitar', hook: 'flute', hook2: 'piano', bass: 'upright', bassPat: 'tresillo', drums: 'bossa', drumLvl: 0.7 },
    'region-mena': { bpm: 98, scales: ['hijaz', 'phrygdom'], keys: [57, 62], arp: 'oud', hook: 'ney', hook2: 'kamanja', bass: 'sub808', bassPat: 'trap', drums: 'maqsum', drumLvl: 0.6 },
    'region-oce': { bpm: 104, scales: ['major', 'mixo'], keys: [55, 62], arp: 'ukulele', hook: 'steelpan', hook2: 'whistle', bass: 'ebass', bassPat: 'half', drums: 'aussie', drumLvl: 0.6 },
    'region-apac': { bpm: 84, scales: ['penta', 'yo', 'minpenta'], keys: [57, 64], arp: 'koto', hook: 'dizi', hook2: 'bell', bass: 'sub808', bassPat: 'lofi', drums: 'lofi' },
    'region-ssa': { bpm: 112, scales: ['minor', 'dorian'], keys: [53, 60], arp: 'kalimba', hook: 'epiano', hook2: 'sax', bass: 'logdrum', bassPat: 'log', drums: 'amapiano', drumLvl: 0.7 },
    duel: { bpm: 124, scales: ['phrygian', 'minor'], keys: [50, 57], arp: 'synth', hook: 'bell', hook2: 'saw', bass: 'synbass', bassPat: 'pulse', drums: 'techno', drumLvl: 0.4, acid: true },
    doubles: { bpm: 112, scales: ['major', 'lydian'], keys: [55, 62], arp: 'pluck', hook: 'synth', hook2: 'kalimba', bass: 'synbass', bassPat: 'eighth', drums: 'four', drumLvl: 0.5 },
  };
  /* per-track levels (measured offline) so every track plays at about the same loudness */
  const LEVEL = { 'afrobeat': 1.21, 'afroperu': 0.93, 'alpine': 1.49, 'amapiano': 0.76, 'andes': 0.89, 'aotearoa': 0.86, 'ardah': 0.86, 'aussie': 0.89, 'auvergne': 0.88, 'bavaria': 1.47, 'belgium': 1.51, 'benga': 1.13, 'bluegrass': 1.52, 'blues': 1.47, 'bohemia': 1.39, 'bollywood': 0.91, 'boombap': 1.45, 'bossa': 1.73, 'british': 0.93, 'caipira': 0.94, 'candombe': 0.87, 'canton': 0.97, 'celticpunk': 0.92, 'china': 0.94, 'chopin': 0.95, 'country': 1.57, 'cueca': 0.9, 'cumbia': 0.92, 'dance': 1.24, 'danish': 0.97, 'doubles': 1.3, 'duel': 1.12, 'dutch': 1.43, 'edo': 0.76, 'egypt': 0.93, 'enc': 1.37, 'ewc': 0.7, 'fado': 1.69, 'fifae': 1.07, 'finland': 0.93, 'flamenco': 0.97, 'gamelan': 0.88, 'gnawa': 1.12, 'goema': 1.43, 'goral': 0.98, 'greek': 1.0, 'grunge': 0.96, 'hanse': 1.0, 'hardstyle': 0.82, 'highlife': 1.49, 'home': 0.94, 'hungary': 1.48, 'indiefolk': 0.95, 'irish': 0.88, 'italy': 0.97, 'karneval': 1.4, 'khaleeji': 0.88, 'korea': 0.84, 'kulintang': 1.0, 'levant': 0.83, 'lioncity': 0.93, 'maghreb': 0.97, 'major': 1.09, 'malay': 0.96, 'mariachi': 1.58, 'maskandi': 1.06, 'metal': 1.0, 'musette': 1.5, 'naniwa': 0.74, 'norteno': 1.34, 'norway': 0.91, 'opera': 0.98, 'orchestral': 0.93, 'philly': 1.04, 'provence': 0.91, 'pubrock': 1.01, 'quebec': 1.02, 'reggaeton': 0.69, 'region-apac': 0.96, 'region-eu': 1.14, 'region-mena': 0.73, 'region-na': 1.3, 'region-oce': 1.51, 'region-sam': 1.4, 'region-ssa': 0.68, 'rock': 1.08, 'romania': 1.44, 'rumba': 1.03, 'salsa': 1.06, 'samba': 0.88, 'samul': 0.87, 'scottish': 0.83, 'swedish': 0.94, 'synthwave': 1.45, 'taiwan': 0.85, 'tango': 1.59, 'techno': 0.96, 'thai': 0.9, 'trap': 0.72, 'urban': 0.69, 'valencia': 1.05, 'vienna': 0.96, 'vietnam': 0.86, 'western': 0.95, 'worlds': 0.74 };
  function seeded(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
  const pickOf = (r, a) => a[Math.floor(r() * a.length) % a.length];

  /** A host city's track: its anthem style's instruments and rhythm, laid back and composed from its own seed. */
  function cityTrack(city, country, style) {
    const M = global.RLMusic, P = M.compose(city, country, false, style), sty = P.sty, A = P.arr;
    const leads = sty.leads.filter((l) => l !== 'vuvuzela');
    return {
      bpm: Math.max(70, Math.min(124, Math.round(P.bpm * 0.92))), S: P.S, scales: sty.scales, keys: sty.key, prog: sty.prog,
      arp: A.ost === 'acid' ? 'synth' : A.ost === 'cello' ? A.ci : A.ost, hook: leads[(leads.indexOf(P.lead) + 1) % leads.length] || P.lead, hook2: leads.length > 1 ? P.lead : A.ci !== A.ost ? A.ci : P.lead,
      bass: A.bass, bassPat: A.bassPat === 'none' ? 'long' : A.bassPat, drums: P.drums, drumLvl: 0.5, style: P.style,
      drone: sty.comp.includes('pipedrone') ? 'pipedrone' : sty.comp.includes('tanpura') ? 'tanpura' : null, didge: !!sty.didge,
    };
  }
  /* where are we? context { key: theme key, name: theme name } → a track id and its settings */
  let ctxNow = { id: 'home' };
  function resolve(c) {
    const key = (c && c.key) || '', name = (c && c.name) || '';
    // the Theme studio's choice for this theme comes first
    const sb = global.RLStudio && global.RLStudio.bgmFor(key);
    if (sb && sb.track && T[sb.track]) return { id: sb.track };
    if (sb && sb.style) return { id: 'style:' + sb.style + ':' + sb.seed, city: sb.seed, country: '', style: sb.style };
    if (sb && sb.intro) return { id: 'city:' + sb.intro, city: sb.intro, country: sb.country || '' };
    if (/^side-1v1/.test(key)) return { id: 'duel' };
    if (/^side-2v2/.test(key)) return { id: 'doubles' };
    if (key === 'ewc' || key === 'enc' || key === 'fifae') return { id: key };
    if (/worlds/.test(key)) return { id: 'worlds' };
    if (/^region-/.test(key) && T[key]) return { id: key };
    // a host city: the career host themes ("City, Country") or a real Major named after its city
    const TH = global.RL_EVENT_THEMES || {}, cities = global.RLCutscene && global.RLCutscene.cities ? global.RLCutscene.cities() : [];
    let city = /^host-/.test(key) && name ? name.split(',')[0].trim() : null;
    if (!city) city = cities.filter((x) => name.includes(x)).sort((a, b) => b.length - a.length)[0] || null;
    if (city) {
      const hk = 'host-' + city.toLowerCase().replace(/[^a-z]+/g, '-'), hn = (TH[hk] && TH[hk].name) || '';
      let country = hn.split(',').slice(1).join(',').trim();
      if (city === 'Edinburgh') country = 'Scotland';
      return { id: 'city:' + city, city, country };
    }
    if (/major|^paris$|^boston$/i.test(key)) return { id: 'major' };
    // any other event or theme: the house loop as its theme, and a playlist of its own in the main menu's sound
    if (key && key !== '*home' && !/^host-/.test(key)) return { id: 'ev:' + key, name: name || key, home: true };
    return { id: 'home' };
  }
  const trackOf = (r) => (r.city ? cityTrack(r.city, r.country, r.style) : T[r.id] || T.home);

  /* ---------- playlists: ten songs per place ---------- */
  const bpmIn = (x) => Math.max(58, Math.min(128, Math.round(x)));
  let PL_BARS = 64; // a song plays two 32-bar cycles, then the next one crossfades in
  const SONGS = 10; // the theme plus nine songs
  const NAMES = { home: 'Main Menu', major: 'Majors', worlds: 'Worlds Week', ewc: 'Esports World Cup', enc: 'Esports Nations Cup', fifae: 'FIFAe World Cup', 'region-eu': 'Europe', 'region-na': 'North America', 'region-sam': 'South America', 'region-mena': 'Middle East & North Africa', 'region-oce': 'Oceania', 'region-apac': 'Asia-Pacific', 'region-ssa': 'Sub-Saharan Africa', duel: '1v1 Championship', doubles: '2v2 Championship' };
  const placeOf = (r) => (r.city ? r.city : NAMES[r.id] || (r.home && r.name) || 'Main Menu');
  /* the musical styles a place's songs draw on (js/music.js STYLE names); a host city uses its own style and its family */
  const CTX_STYLES = {
    home: ['synthwave', 'urban', 'dance', 'boombap', 'bossa', 'indiefolk'], major: ['dance', 'synthwave', 'urban', 'rock'], worlds: ['worlds', 'orchestral', 'opera'],
    ewc: ['khaleeji', 'ardah', 'egypt'], enc: ['afrobeat', 'samba', 'highlife', 'salsa', 'cumbia'], fifae: ['dance', 'reggaeton', 'samba', 'urban'],
    'region-eu': ['dance', 'techno', 'musette', 'british', 'swedish', 'italy'], 'region-na': ['synthwave', 'urban', 'boombap', 'rock', 'country', 'philly'],
    'region-sam': ['bossa', 'samba', 'cumbia', 'tango', 'andes'], 'region-mena': ['khaleeji', 'egypt', 'levant', 'gnawa', 'maghreb'],
    'region-oce': ['aussie', 'pubrock', 'aotearoa', 'indiefolk'], 'region-apac': ['edo', 'korea', 'china', 'gamelan', 'thai'],
    'region-ssa': ['amapiano', 'afrobeat', 'highlife', 'benga', 'maskandi'], duel: ['techno', 'hardstyle', 'trap', 'metal'], doubles: ['dance', 'synthwave', 'reggaeton'],
  };
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  function shuffled(r, a) { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)) % (i + 1); [x[i], x[j]] = [x[j], x[i]]; } return x; }
  /** the instruments, scales and rhythms a place's songs may use */
  function paletteOf(r) {
    const M = global.RLMusic, ST = (M && M.STYLE) || {};
    let names;
    if (r.city || r.style) {
      const own = r.style && ST[r.style] ? r.style : M ? M.styleOf(r.city, r.country) : 'rock';
      const fam = ST[own] ? ST[own].fam : null;
      names = [own].concat(Object.keys(ST).filter((k) => k !== own && fam && ST[k].fam === fam).slice(0, 4));
    } else names = CTX_STYLES[r.home ? 'home' : r.id] || CTX_STYLES.home;
    const sts = names.map((n) => ST[n]).filter(Boolean), main = sts[0] || {};
    const all = (f) => uniq(sts.flatMap((x) => x[f] || []));
    const p = {
      main, six8: !!main.six8, key: main.key || [55, 62], bpm: main.bpm || [92, 108],
      leads: all('leads').filter((l) => l !== 'vuvuzela'), ost: all('ost'), ci: all('ci'), bass: all('bass'), bassPat: all('bassPat').filter((b) => b !== 'none'),
      scales: all('scales'), drums: uniq(sts.filter((x) => !x.six8).flatMap((x) => x.drums || [])).filter((d) => d !== 'none'),
    };
    if (r.id === 'home' || r.home) { p.leads = uniq(['bell', 'epiano', 'kalimba', 'flute', 'sax', 'gtrlead', 'synth'].concat(p.leads)); p.ost = uniq(['pluck', 'epiano', 'marimba', 'guitar'].concat(p.ost)); }
    ['leads', 'ost', 'ci'].forEach((k) => { if (!p[k].length) p[k] = ['epiano', 'pluck', 'bell']; });
    if (!p.bass.length) p.bass = ['bass']; if (!p.bassPat.length) p.bassPat = ['long', 'half']; if (!p.scales.length) p.scales = ['minor', 'major']; if (!p.drums.length) p.drums = ['four'];
    return p;
  }
  /* the eight song forms: how the chords, the melody, the bass and the drums are played */
  const FORMS = {
    festival: { chord: 'stab', ost: true, lead: 'phrase', bass: 'pattern', drums: 'native', drumLvl: 0.6, hr: 1, bpm: (p) => p.bpm[1] + 4 },
    ballad: { chord: 'broken', pad: 'strings', lead: 'long', bass: 'long', drums: 'native', drumLvl: 0.22, drumSecs: [2], hr: 2, bpm: (p) => p.bpm[0] * 0.78 },
    street: { chord: 'chop', lead: 'sparse', bass: '808', drums: ['boombap', 'trap'], drumLvl: 0.6, perc: 0.22, hr: 2, bpm: () => 88 },
    club: { chord: 'pad', pump: true, lead: 'riff', bass: 'offbeat', drums: ['four', 'disco', 'techno'], drumLvl: 0.55, perc: 0.2, hr: 1, sweep: true, bpm: () => 122 },
    cinematic: { chord: 'pad', pad: 'strings', choir: true, ost: true, lead: 'long', bass: 'half', drums: ['epic'], drumLvl: 0.45, hr: 2, bpm: () => 84 },
    lofi: { chord: 'soft', lead: 'phrase', density: 0.6, bass: '808', drums: ['lofi'], drumLvl: 0.7, perc: 0.15, hr: 2, swing: true, bpm: () => 80 },
    duet: { chord: 'arp', lead: 'duet', bass: 'pattern', drums: 'native', drumLvl: 0.45, hr: 1, bpm: (p) => (p.bpm[0] + p.bpm[1]) / 2 },
    acoustic: { chord: 'strum', lead: 'phrase', bass: 'walk', drums: 'native', drumLvl: 0.3, hr: 1, bpm: (p) => p.bpm[0] * 0.95 },
    jazz: { chord: 'soft', lead: 'phrase', bass: 'walk', drums: ['blues', 'bossa'], drumLvl: 0.35, perc: 0.12, hr: 2, swing: true, bpm: () => 96 },
    synthpop: { chord: 'arp', pad: 'pad', lead: 'riff', bass: 'eighth', drums: ['synthwave', 'disco'], drumLvl: 0.5, perc: 0.15, hr: 1, sweep: true, bpm: () => 108 },
    island: { chord: 'skank', lead: 'phrase', bass: 'half', drums: ['dembow', 'cumbia'], drumLvl: 0.5, perc: 0.2, hr: 2, bpm: () => 92 },
    march: { chord: 'stab', lead: 'phrase', bass: 'oompah', drums: ['march', 'anthem'], drumLvl: 0.45, hr: 1, bpm: () => 112 },
    ambient: { chord: 'broken', pad: 'pad', lead: 'long', density: 0.5, bass: 'long', drums: 'native', drumLvl: 0, drumSecs: [], hr: 2, bpm: () => 66 },
    rock: { chord: 'power', lead: 'riff', bass: 'eighth', drums: ['rock', 'heavy'], drumLvl: 0.5, perc: 0.12, hr: 1, bpm: () => 120 },
  };
  const FORM_NAMES = Object.keys(FORMS);
  const ADJ = ['Golden', 'Midnight', 'Electric', 'Velvet', 'Northern', 'Crimson', 'Silver', 'Lucky', 'Wild', 'Blue', 'Endless', 'Hidden', 'Neon', 'Quiet', 'Burning', 'Paper', 'Distant', 'Open', 'Sunlit', 'Rolling'];
  const NOUN = {
    festival: ['Parade', 'Carnival', 'Streets', 'Lanterns', 'Market Day', 'Fireworks', 'Bloom'], ballad: ['Harbour Lights', 'Letters', 'Quiet Hours', 'Old Town', 'Rain', 'Homecoming', 'Tides'],
    street: ['Block Party', 'Concrete', 'Late Train', 'Corner Store', 'Underpass', 'Rooftops', 'Alleyway'], club: ['Pulse', 'Afterhours', 'Strobe', 'Overdrive', 'Boost', 'Skyline', 'Voltage'],
    cinematic: ['Arrival', 'Glory', 'Ascension', 'Crown', 'Legacy', 'The Final', 'Horizon'], lofi: ['Coffee', 'Study Break', 'Sunday', 'Window Seat', 'Daydream', 'Static', 'Postcards'],
    duet: ['Two Voices', 'Conversation', 'Echoes', 'Crossing', 'Mirror', 'Dialogue', 'Reply'], acoustic: ['Campfire', 'Front Porch', 'Road Trip', 'Old Friends', 'Sunset', 'Wanderer', 'Long Way Home'],
    jazz: ['Blue Note', 'Late Set', 'Smoke Room', 'Moonlight Club', 'Brass Hour', 'Speakeasy', 'Cool Down'], synthpop: ['Polaroid', 'Arcade', 'Heartbeat', 'City Lights', 'Satellite', 'Neon Love', 'Replay'],
    island: ['Lagoon', 'Palm Shade', 'Tidewater', 'Easy Breeze', 'Coral', 'Shoreline', 'Sunsplash'], march: ['Grand Entrance', 'Banners', 'Victory Lap', 'Champions Walk', 'Fanfare', 'Parade Ground', 'Honour Guard'],
    ambient: ['Drift', 'Afterglow', 'Still Water', 'Fog', 'Night Air', 'Slow Orbit', 'Dawn'], rock: ['Thunder Road', 'Amplified', 'Full Throttle', 'Loud Crowd', 'Breakaway', 'Riot', 'Highway'],
  };
  const FORM_LABEL = { festival: 'Festival', ballad: 'Ballad', street: 'Street', club: 'Club', cinematic: 'Cinematic', lofi: 'Lo-fi', duet: 'Duet', acoustic: 'Acoustic', jazz: 'Jazz', synthpop: 'Synth-pop', island: 'Island', march: 'March', ambient: 'Ambient', rock: 'Rock' };
  /** song i of a place's playlist (0 = its theme): form, instruments, key, scale, tempo and title */
  function songOf(r, i) {
    if (!i) return { tid: r.id, theme: true, name: placeOf(r) + ' Theme', form: 'theme', label: 'Theme', tr: trackOf(r) };
    const rr = seeded(r.id + '|playlist'), forms = shuffled(rr, FORM_NAMES).slice(0, SONGS - 1), form = forms[i - 1], F = FORMS[form];
    const p = paletteOf(r), sr = seeded(r.id + '|song|' + i + '|' + form);
    // leads: the place's other instruments first, so the songs do not all sound like the theme's lead
    const themeLead = (trackOf(r) || {}).hook, pool = uniq(p.leads.filter((l) => l !== themeLead).concat(p.leads.length < 6 ? p.ost.concat(p.ci).filter((l) => l !== themeLead) : []));
    const leads = shuffled(seeded(r.id + '|leads'), pool.length ? pool : p.leads), chords = shuffled(seeded(r.id + '|chords'), uniq(p.ci.concat(p.ost)));
    const lead = leads[(i - 1) % leads.length], lead2 = leads[i % leads.length] !== lead ? leads[i % leads.length] : pickOf(sr, p.leads);
    const drums = F.drums === 'native' ? pickOf(sr, p.drums) : pickOf(sr, F.drums);
    const name = sr() < 0.35 ? pickOf(sr, NOUN[form]) : pickOf(sr, ADJ) + ' ' + pickOf(sr, NOUN[form]);
    return {
      tid: r.id + '#' + i + form, form, label: FORM_LABEL[form], name,
      tr: { song: true, form, F, bpm: bpmIn(F.bpm(p)), S: 16, keys: p.key, scales: p.scales, scale: pickOf(sr, p.scales), lead, lead2, chordInst: chords[(i - 1) % chords.length], ostInst: pickOf(sr, p.ost),
        bass: pickOf(sr, p.bass), bassPat: pickOf(sr, p.bassPat), drums, perc: F.perc ? pickOf(sr, p.drums) : null, drumLvl: F.drumLvl, verb: form === 'ballad' || form === 'cinematic' ? 3 : 2.2, pump: !!F.pump, style: p.main && Object.keys((global.RLMusic || {}).STYLE || {}).find((k) => global.RLMusic.STYLE[k] === p.main) },
    };
  }
  const plIdx = {}; // each place's current song

  /* ---------- playing a track ---------- */
  const pos = {}; // each track's bar, so it picks up where it left off
  let cur = null;
  function start() {
    const A = global.RLSfx && global.RLSfx.bgmAudio && global.RLSfx.bgmAudio();
    if (!A || !global.RLMusic || !global.RLMusic.kit) return;
    const M = global.RLMusic, { ctx, out, noise } = A, R = ctxNow, pi = plIdx[R.id] || 0, V = songOf(R, pi), tr = V.tr;
    const S = tr.S || 16, st = S === 16 ? 60 / tr.bpm / 4 : 60 / tr.bpm / 3, L = st * S;
    const lvl = LEVEL[tr.style || R.id] || LEVEL[R.id] || 1;
    // master: fade in, a low-pass that opens in the lift sections; pads and arps duck on every beat (side-chain)
    const bus = ctx.createGain(); bus.gain.setValueAtTime(0.0001, ctx.currentTime); bus.gain.exponentialRampToValueAtTime(lvl, ctx.currentTime + 2.5);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.Q.value = 0.5; lp.connect(bus); bus.connect(out);
    const pump = ctx.createGain(); pump.connect(lp);
    const dg = ctx.createGain(); dg.gain.value = tr.drumLvl || 1; dg.connect(lp);
    try {
      const n = Math.floor(ctx.sampleRate * (tr.verb || 2.2)), ir = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.5); }
      const conv = ctx.createConvolver(); conv.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.28; conv.connect(wet); wet.connect(lp);
      pump.connect(conv);
    } catch (e) { /* no convolver */ }
    const I = M.kit(ctx, lp, noise), Pk = M.kit(ctx, pump, noise), D = M.kit(ctx, dg, noise);
    const id = V.tid, st0 = pos[id] || { bar: 0 }, bar0 = st0.bar;
    pos[id] = st0;
    // a cycle: key, mode, progression and hook, all from the track's seed and the cycle number
    const cycleOf = (cy) => {
      const r = seeded(id + '|bgm|' + cy), mode = pickOf(r, tr.scales), sc = M.SC[mode];
      const key = tr.keys[0] + Math.floor(r() * (tr.keys[1] - tr.keys[0] + 1));
      const prog = tr.prog === 'static' ? [0, 0, pickOf(r, [0, 6, 1]), 0] : pickOf(r, MINORISH.test(mode) ? PROG_MIN : PROG_MAJ);
      const RH = S === 16 ? [[0, 3, 6, 10, 12], [0, 2, 6, 8, 12, 14], [0, 4, 7, 10], [2, 6, 8, 11, 14], [0, 6, 8, 12]] : [[0, 3, 6, 9], [0, 2, 3, 6, 9], [0, 4, 6], [2, 3, 6, 8, 9]];
      const rh = pickOf(r, RH);
      let d = 4 + Math.floor(r() * 3);
      const hook = [0, 1, 2, 3].map(() => rh.map((k) => { d = Math.max(2, Math.min(9, d + pickOf(r, [-2, -1, 1, 2, 0, 3, -3]))); return [k, d]; }));
      const note = (x) => key + sc[((x % 7) + 7) % 7] + 12 * Math.floor(x / 7);
      return { key, prog, hook, note };
    };
    let cy = cycleOf(Math.floor(st0.bar / 32));
    const arpUp = UP.includes(tr.arp) ? 12 : 0, hookUp = UP.includes(tr.hook) ? 12 : 0, hook2Up = UP.includes(tr.hook2) ? 12 : 0;
    let next = ctx.currentTime + 0.1;
    const playBar = (t) => {
      const bar = st0.bar, sec = Math.floor((bar % 32) / 8), bi = bar % 8;
      if (bar % 32 === 0) cy = cycleOf(bar / 32);
      const { note, prog, hook, key } = cy, dgg = prog[bi % 4];
      const ch = [note(dgg), note(dgg + 2), note(dgg + 4), note(dgg + 6)];
      const drums = sec === 1 || sec === 2 || (sec === 3 && bi >= 4);
      const q = S / 4;
      if (tr.pump !== false) for (let b = 0; b < 4; b++) { const at = t + b * q * st; pump.gain.setValueAtTime(drums ? 0.4 : 0.85, at); pump.gain.linearRampToValueAtTime(1, at + st * q * 0.65); }
      lp.frequency.setTargetAtTime(sec === 2 ? 5200 : sec === 0 ? 2200 : sec === 3 && bi < 4 ? 1600 : 3000, t, 1.2);
      // pads (and the style's drone), then the arpeggio on the track's own instrument
      Pk[tr.pad || 'pad'](ch.slice(0, tr.pad === 'strings' ? 3 : 4), t, L * 0.98, sec === 0 || sec === 3 ? 2.4 : 1.7, 1400);
      if (tr.choir && sec === 2) Pk.choir(ch.slice(0, 3).map((m) => m + 12), t, L, 1);
      if (tr.drone === 'pipedrone' && bi % 2 === 0) Pk.pipedrone(key, t, L * 2, 0.7);
      if (tr.drone === 'tanpura') Pk.tanpura(key, t, L, 0.8);
      if (tr.didge && bi % 2 === 0) Pk.didge(key - 24, t, L * 2, 0.6);
      if (tr.acid && sec !== 0) { for (let k = 0; k < S; k++) if ((k * 5) % 7 !== 3) Pk.acid(ch[0] - 12 + [0, 12, 0, 7, 0, 12, 3, 0][k % 8], t + k * st, st * 0.9, 0.5); }
      if (sec !== 3 || bi >= 2) { const arp = [0, 2, 1, 3, 2, 1, 3, 2]; for (let k = 0; k < S; k += 2) if (sec || k % q === 0) Pk[tr.arp](ch[arp[(k / 2) % 8]] + arpUp, t + k * st, st * 2, sec === 0 ? 0.8 : 0.7); }
      // bass and drums
      if (drums) {
        if (tr.bassPat === 'lofi') [0, 7, 10].forEach((k, i) => I.sub808(ch[0] - 12 - (ch[0] - 12 > 50 ? 12 : 0), t + k * st, st * (i ? 2 : 4), 0.55));
        else M.BASS[tr.bassPat](I, tr.bass, ch[0], t, L, st, S);
        if (tr.drums === 'lofi') {
          const sw = st * 0.18;
          for (let k = 0; k < S; k++) {
            const at = t + k * st + (k % 2 ? sw : 0);
            if (k === 0 || k === S / 2 || (k === S - 5 && bi % 2)) D.kick(at, 0.75);
            if (k === q || k === 3 * q) { D.clap(at, 0.55); D.snap(at, 0.3); }
            if (k % 2 === 0) D.hat(at, sec === 2 ? 0.55 : 0.4, sec === 2 && k % 4 === 2);
            else if (sec === 2) D.shaker(at, 0.6);
          }
        } else for (let k = 0; k < S; k++) M.DRUMS[tr.drums](D, k, t + k * st, S, bar, (bar % 8), key, st);
        if (tr.crowd && sec === 2 && bi % 4 === 0) I.revcym(t, L * 0.9, 0.4); // the stadium swell
      } else if (sec === 0) for (let k = 2; k < S; k += 4) I.shaker(t + k * st, 0.5);
      // the hook in the lift (answered by the second voice), and a taste of it at the end of the groove
      if (sec === 2) { const h2 = bi >= 4, inst = h2 ? tr.hook2 : tr.hook; hook[bi % 4].forEach(([k, d]) => Pk[inst](note(d) + (h2 ? hook2Up : hookUp), t + k * st, st * 2, 0.7)); }
      if (sec === 1 && bi >= 6) hook[bi % 4].slice(0, 3).forEach(([k, d]) => Pk[tr.hook2](note(d) + hook2Up, t + k * st, st * 2, 0.5));
      if (sec === 3 && bi === 6) I.riser(t, L * 2, 0.45, key);
      if (sec === 3 && bi === 7) I.revcym(t + L * 0.5, L * 0.5, 0.5);
      if (bar % 32 === 8 || bar % 32 === 16) I.crash(t, 0.3);
      st0.bar++;
      if (st0.bar - bar0 >= PL_BARS && cur) cur.done = true; // the end of this track: on to the next one
    };
    // ---- a playlist song: its form decides how chords, melody, bass and drums are played ----
    const songBar = (() => {
      if (!tr.song) return null;
      const F = tr.F, pg = ctx.createGain(); pg.gain.value = tr.perc ? F.perc : 0; pg.connect(lp);
      const P2 = M.kit(ctx, pg, noise), sc = M.SC[tr.scale] || M.SC.minor, n = sc.length;
      const up = (inst) => (UP.includes(inst) ? 12 : 0);
      const cyc = (cyN) => {
        const r = seeded(id + '|cycle|' + cyN), key = tr.keys[0] + Math.floor(r() * (tr.keys[1] - tr.keys[0] + 1));
        const minor = MINORISH.test(tr.scale), prog = pickOf(r, minor ? PROG_MIN : PROG_MAJ);
        const note = (d) => key + sc[((d % n) + n) % n] + 12 * Math.floor(d / n);
        // melodies: two 8-bar phrases (A for the groove, B for the lift), written the way the form wants
        const RH = { phrase: [[0, 4, 8, 12], [0, 3, 6, 8, 12], [0, 2, 4, 8, 10, 12], [0, 6, 8, 12, 14], [0, 4, 6, 8]], long: [[0], [0, 8], [0, 12], [0, 6, 8]], sparse: [[0, 3, 6], [], [2, 6, 10], [], [0, 6], [8, 11, 14]], riff: [[0, 3, 6, 10, 12], [0, 2, 6, 8, 11, 14]] };
        const write = (kind, seed) => {
          const w = seeded(id + '|mel|' + cyN + '|' + seed); let deg = pickOf(w, [0, 2, 4]) + n;
          const bars = [];
          for (let b = 0; b < 8; b++) {
            let rh = kind === 'riff' ? RH.riff[b % 2] : kind === 'sparse' ? RH.sparse[b % RH.sparse.length] : pickOf(w, RH[kind === 'duet' ? 'phrase' : kind] || RH.phrase);
            if (F.density && w() > F.density) rh = rh.filter((_, j) => j % 2 === 0);
            if (kind === 'riff' && b >= 2) { bars.push(bars[b % 2].map(([k, d, l]) => [k, d + (b >= 4 ? 2 : 0) * (b % 4 >= 2 ? 1 : 0), l])); continue; }
            const cd = prog[Math.floor(b / F.hr) % 4];
            bars.push(rh.map((k, j) => {
              if (k === 0 || k === 8) { const tones = [0, 2, 4].map((x) => cd + x).flatMap((x) => [x, x + n, x - n]); deg = tones.reduce((a2, c) => (Math.abs(c - deg) < Math.abs(a2 - deg) ? c : a2), tones[0]); }
              else deg += pickOf(w, [-2, -1, -1, 1, 1, 2, -3, 3]);
              deg = Math.max(n - 2, Math.min(2 * n + 3, deg));
              const nk = rh[j + 1] != null ? rh[j + 1] : 16;
              return [k, deg, Math.max(1, Math.min(nk - k, kind === 'long' ? 16 : 6))];
            }));
          }
          return bars;
        };
        const kind = F.lead === 'duet' ? 'phrase' : F.lead;
        return { key, prog, note, A: write(kind, 'A'), B: write(kind, 'B') };
      };
      let cy2 = cyc(Math.floor(st0.bar / 32));
      const STAB = [[0, 6, 10], [0, 3, 8, 11], [2, 6, 10, 14], [0, 4, 8, 12]], stab = pickOf(seeded(id + '|stab'), STAB);
      const OSTP = [[0, 2, 4, 6, 8, 10, 12, 14], [0, 3, 6, 8, 11, 14], [0, 2, 3, 6, 8, 10, 11, 14]], ostp = pickOf(seeded(id + '|ost'), OSTP);
      return (t) => {
        const bar = st0.bar, sec = Math.floor((bar % 32) / 8), bi = bar % 8, q = 4;
        if (bar % 32 === 0) cy2 = cyc(bar / 32);
        const { note, prog, key } = cy2, cd = prog[Math.floor(bi / F.hr) % 4];
        const ch = [note(cd), note(cd + 2), note(cd + 4), note(cd + 6)];
        const full = sec === 1 || sec === 2 || (sec === 3 && bi >= 4);
        const drumsOn = F.drumSecs ? F.drumSecs.includes(sec) : full;
        if (tr.pump) for (let b2 = 0; b2 < 4; b2++) { const at = t + b2 * q * st; pump.gain.setValueAtTime(drumsOn ? 0.35 : 0.85, at); pump.gain.linearRampToValueAtTime(1, at + st * q * 0.7); }
        lp.frequency.setTargetAtTime(F.sweep ? (sec === 0 ? 900 + bi * 300 : sec === 3 && bi < 4 ? 1200 : 6000) : sec === 2 ? 5000 : sec === 0 ? 2400 : 3400, t, F.sweep ? 0.6 : 1.2);
        // chords
        const ci = tr.chordInst, cu = up(ci);
        if (F.chord === 'pad' || F.pad) Pk[F.pad || 'pad'](ch.slice(0, F.pad === 'strings' ? 3 : 4), t, L * 0.98, sec === 0 ? 2.2 : 1.6, 1500);
        if (F.chord === 'stab' && sec) stab.forEach((k) => ch.slice(0, 3).forEach((m) => Pk[ci](m + cu, t + k * st, st * 1.6, 0.45)));
        if (F.chord === 'chop') [0, 3, 7, 10, 14].forEach((k, j) => { if ((bar + j) % 3) Pk[ci](ch[j % 3] + cu, t + k * st, st * 2, 0.55); });
        if (F.chord === 'broken') for (let k = 0; k < 16; k += 2) Pk[ci](ch[[0, 1, 2, 1, 3, 2, 1, 2][k / 2]] + cu, t + k * st, st * 3, 0.5);
        if (F.chord === 'arp') for (let k = 0; k < 16; k++) if (sec || k % 4 === 0) Pk[ci](ch[[0, 2, 1, 3][k % 4]] + cu + (k >= 8 ? 12 : 0), t + k * st, st * 1.5, 0.42);
        if (F.chord === 'strum') [0, 4, 6, 10, 12, 14].forEach((k, j) => (j % 2 ? ch.slice(0, 3).reverse() : ch.slice(0, 3)).forEach((m, x) => Pk[ci](m + cu, t + k * st + x * 0.014, st * 2.5, j % 2 ? 0.32 : 0.45)));
        if (F.chord === 'skank' && sec) [4, 12].forEach((k) => ch.slice(0, 3).forEach((m, x) => Pk[ci](m + cu, t + k * st + x * 0.008, st * 1.2, 0.48)));
        if (F.chord === 'power' && sec) for (let k = 0; k < 16; k += 2) [ch[0], ch[0] + 7].forEach((m) => Pk[ci](m + cu - (cu ? 12 : 0), t + k * st, st * 1.8, k % 4 ? 0.34 : 0.46));
        if (F.chord === 'soft') { ch.forEach((m, x) => Pk[ci](m + cu, t + x * 0.03, L * 0.9, 0.35)); if (bi % 2) ch.slice(1).forEach((m, x) => Pk[ci](m + cu, t + 10 * st + x * 0.03, st * 5, 0.25)); }
        if (F.choir && sec === 2) Pk.choir(ch.slice(0, 3).map((m) => m + 12), t, L, 1);
        if (F.ost && sec) ostp.forEach((k, j) => Pk[tr.ostInst](ch[[0, 2, 1, 2][j % 4]] + up(tr.ostInst), t + k * st, st * 1.5, 0.38));
        // melody: phrase A in the groove, B in the lift, a duet trades every two bars
        if (sec === 1 || sec === 2) {
          const mel = (sec === 1 ? cy2.A : cy2.B)[bi], two = F.lead === 'duet' && Math.floor(bi / 2) % 2 === 1;
          const inst = two ? tr.lead2 : sec === 2 && F.lead !== 'duet' && bi >= 4 ? tr.lead2 : tr.lead;
          mel.forEach(([k, d, l]) => Pk[inst](note(d) + up(inst), t + k * st, st * l, F.lead === 'long' ? 0.62 : 0.66));
        }
        // bass
        if (full) {
          if (F.bass === '808') [0, 7, 10].forEach((k, j) => I.sub808(ch[0] - 12 - (ch[0] - 12 > 50 ? 12 : 0), t + k * st, st * (j ? 2 : 4), 0.55));
          else if (F.bass === 'offbeat') for (let b2 = 0; b2 < 4; b2++) I[tr.bass](ch[0] - 12, t + (b2 * 4 + 2) * st, st * 1.6, 0.7);
          else { const pat = F.bass === 'pattern' ? tr.bassPat : F.bass; (M.BASS[pat] || M.BASS.long)(I, tr.bass, ch[0], t, L, st, 16); }
        }
        // drums (plus the place's own percussion, quietly, under the modern forms)
        if (drumsOn) {
          if (tr.drums === 'lofi') {
            const sw = st * 0.2;
            for (let k = 0; k < 16; k++) { const at = t + k * st + (k % 2 ? sw : 0); if (k === 0 || k === 8 || (k === 11 && bi % 2)) D.kick(at, 0.75); if (k === 4 || k === 12) { D.clap(at, 0.5); D.snap(at, 0.3); } if (k % 2 === 0) D.hat(at, 0.4, false); }
          } else for (let k = 0; k < 16; k++) M.DRUMS[tr.drums](D, k, t + k * st, 16, bar, bi, key, st);
          if (tr.perc && M.DRUMS[tr.perc]) for (let k = 0; k < 16; k++) M.DRUMS[tr.perc](P2, k, t + k * st, 16, bar, bi, key, st);
        } else if (sec === 0 && F.drums !== 'native') for (let k = 2; k < 16; k += 4) I.shaker(t + k * st, 0.45);
        if (sec === 3 && bi === 6) I.riser(t, L * 2, 0.4, key);
        if (bar % 32 === 8 || bar % 32 === 16) I.crash(t, 0.28);
        st0.bar++;
        if (st0.bar - bar0 >= PL_BARS && cur) cur.done = true;
      };
    })();
    const timer = setInterval(() => {
      if (!cur || cur.timer !== timer) return;
      if (cur.done) { skip(1); return; }
      while (next < ctx.currentTime + 0.5) { try { (songBar || playBar)(next); } catch (e) { if (global.__bgmErr) global.__bgmErr.push(String((e && e.stack) || e)); st0.bar++; } next += L; }
    }, 80);
    cur = { timer, bus, ctx, id: R.id, tid: id, i: pi };
  }
  function stop(fade) {
    if (!cur) return;
    const { timer, bus, ctx } = cur; cur = null;
    clearInterval(timer);
    const f = fade == null ? 1.2 : fade, now = ctx.currentTime;
    try { bus.gain.cancelScheduledValues(now); bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now); bus.gain.exponentialRampToValueAtTime(0.0001, now + f); } catch (e) { /* closed */ }
    setTimeout(() => { try { bus.disconnect(); } catch (e) { /* gone */ } }, f * 1000 + 400);
  }
  /** Should the background music play right now? Not during intros, ceremonies or anthems, nor in a hidden tab. */
  function wanted() {
    if (document.hidden) return false;
    if (document.documentElement.classList.contains('cer-open')) return false; // intros and ceremonies
    if (global.RLMusic && global.RLMusic.playing) return false;
    return !!(global.RLSfx && global.RLSfx.on && global.RLSfx.bgm);
  }
  function sync() {
    const w = wanted();
    if (w && cur && cur.id !== ctxNow.id) stop(1.5); // a new place: crossfade to its track
    if (w && !cur) start();
    else if (!w && cur) stop(document.documentElement.classList.contains('cer-open') || (global.RLMusic && global.RLMusic.playing) ? 0.5 : 1.2);
  }
  /** Move through the current place's playlist (d = +1 next, -1 previous), crossfading. */
  function skip(d) {
    const n = SONGS, k = ctxNow.id;
    plIdx[k] = (((plIdx[k] || 0) + d) % n + n) % n;
    if (cur) stop(2.2);
    if (wanted()) start();
  }
  function select(i) { const k = ctxNow.id; plIdx[k] = Math.max(0, Math.min(SONGS - 1, i | 0)); if (cur) stop(1.5); if (wanted()) start(); }
  /** What is playing: the place, its playlist and the current track. */
  const listOf = (r) => Array.from({ length: SONGS }, (_, j) => { const S2 = songOf(r, j); return { i: j, name: S2.name, form: S2.label, lead: S2.tr.lead || S2.tr.hook || '', bpm: S2.tr.bpm }; });
  function now() {
    const i = plIdx[ctxNow.id] || 0, place = placeOf(ctxNow), list = listOf(ctxNow);
    return { place, i, n: SONGS, name: list[i].name, form: list[i].form, playing: !!cur, list };
  }
  /** any place's playlist without playing it: { place, list } for { key, name } */
  function playlistFor(c) { const r = resolve(c); return { id: r.id, place: placeOf(r), current: plIdx[r.id] || 0, list: listOf(r) }; }
  /** Where the player is: { key: event theme key, name: its name } (js/app.js calls this on every render). */
  function setContext(c) { const r = resolve(c); if (r.id !== ctxNow.id) { ctxNow = r; sync(); } }
  setInterval(sync, 300);
  document.addEventListener('visibilitychange', sync);
  global.RLBgm = { sync, start, stop, setContext, resolve, trackOf, next: () => skip(1), prev: () => skip(-1), select, now, playlistFor, songOf, FORMS, _bars(n) { PL_BARS = n; }, TRACKS: T, LEVEL, _pos: pos, get context() { return ctxNow.id; }, get playing() { return !!cur; }, get track() { return cur && cur.id; } };
})(window);
