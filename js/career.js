/* RL Esports Simulator — Career mode.
 * You run one organisation through RLCS-style seasons:
 *   Pre-season window → Opens 1-3 → Major 1 → Mid-season window → Opens 4-6 → Major 2 → World Championship → Season review.
 * Every region plays every Open; circuit points decide Major and Worlds slots; events pay prize money.
 * Rosters, ratings, ages, contracts and budgets live in the career save (separate from the library).
 */
(function (global) {
  'use strict';
  const KEY0 = 'rlsim.career.v1';
  /* ---- save slots: each career lives under its own key; slot 1 keeps the original key so older saves carry over ---- */
  const SLOTS_KEY = 'rlsim.career.slots', MAX_SLOTS = 8;
  const slotKey = (id) => (id === '1' ? KEY0 : KEY0 + '.s' + id);
  let KEY = KEY0;
  /** { active: '1', list: { id: { name, tag, color, logo, viewer, season, step, at } } } */
  let slots = { active: '1', list: {} };
  function loadSlots() {
    try { const raw = localStorage.getItem(SLOTS_KEY); if (raw) slots = Object.assign({ active: '1', list: {} }, JSON.parse(raw)); } catch (e) { /* storage blocked */ }
    // a save from before slots existed: register it as slot 1
    try { if (!slots.list['1'] && localStorage.getItem(KEY0)) slots.list['1'] = { name: 'Career', at: Date.now() }; } catch (e) { /* storage blocked */ }
    if (!slots.active) slots.active = '1';
    KEY = slotKey(slots.active);
  }
  function saveSlots() { try { localStorage.setItem(SLOTS_KEY, JSON.stringify(slots)); } catch (e) { /* storage full */ } }
  /** What the save list shows for the loaded career. */
  function slotMeta() {
    const nl = RT() && RT().me(), t = C.user ? teamObj(C.user) : nl || null;
    return { name: t ? t.name : C.pro && C.players[C.pro.pid] ? C.players[C.pro.pid].name + ' (player)' : 'Neutral viewer', tag: t ? t.tag : 'GM', color: t ? t.color : '#8b5cf6', tid: C.user || '', viewer: !C.user && !nl, reg: C.vreg || '', season: C.season, lg: nl ? RT().ev().n : undefined, step: nl ? RT().now() : SCH()[C.step] ? SCH()[C.step].name : '', trophies: (C.trophies || []).length, at: Date.now() };
  }
  let api, E, C = null, teamCache = {}, cacheVer = 0;

  const REGIONS = ['EU', 'NA', 'SAM', 'MENA', 'OCE', 'APAC', 'SSA'];
  /** Career extras (js/careerx.js): personalities, tactics, negotiations, awards, Hall of Fame, records, social, scouting, power shifts. */
  const X = () => (global.RLCareerX && C && C.x ? global.RLCareerX : null);
  /** Player career (js/procareer.js): active while your created player is still playing. */
  const P = () => (global.RLPro && C && C.pro && !C.pro.retired ? global.RLPro : null);
  const PA = () => (global.RLPro && C && C.pro ? global.RLPro : null);
  /** The grassroots career (js/procareer.js, RLRoots): a team in a national or bubble league, below the RLCS. */
  const RT = () => (global.RLRoots && C && C.nl && !C.nl.past ? global.RLRoots : null);
  const MAJOR_SLOTS = { EU: 5, NA: 4, SAM: 2, MENA: 2, OCE: 1, APAC: 1, SSA: 1 };
  const WORLDS_SLOTS = { EU: 6, NA: 5, SAM: 3, MENA: 3, OCE: 1, APAC: 1, SSA: 1 };
  // regional power shifts can move slots between regions (C.x.slotsM / C.x.slotsW)
  /* Club Championship Kick-Off: the season opener (a drawn host city every season), 24 clubs from all seven regions,
     double elimination with the top eight seeds starting in Upper Round 2. $300,000 and Split 1 points. */
  const KO_SLOTS = { EU: 7, NA: 6, SAM: 3, MENA: 3, OCE: 2, APAC: 2, SSA: 1 };
  const KO_CITY = 'London'; // fallback only: every season's Kick-Off host is drawn from KO_VENUES
  /* Kick-Off hosts and their arenas: the season opener moves between big indoor venues worldwide. */
  const KO_VENUES = { 'London': 'Copper Box Arena', 'Paris': 'Accor Arena', 'Berlin': 'Uber Arena', 'Copenhagen': 'Royal Arena', 'Stockholm': 'Avicii Arena', 'Amsterdam': 'Ziggo Dome', 'Madrid': 'WiZink Center', 'Lisbon': 'MEO Arena', 'Cologne': 'LANXESS arena', 'Katowice': 'Spodek', 'Los Angeles': 'Crypto.com Arena', 'New York': 'Madison Square Garden', 'Toronto': 'Scotiabank Arena', 'Dallas': 'American Airlines Center', 'Mexico City': 'Arena CDMX', 'Buenos Aires': 'Movistar Arena', 'Sydney': 'Qudos Bank Arena', 'Tokyo': 'Ariake Arena', 'Seoul': 'KSPO Dome', 'Singapore': 'Singapore Indoor Stadium', 'Dubai': 'Coca-Cola Arena', 'Johannesburg': 'Ticketpro Dome' };
  const KO_POOL = Object.keys(KO_VENUES);
  const slotM = () => (C && C.x && C.x.slotsM) || MAJOR_SLOTS;
  const slotW = () => (C && C.x && C.x.slotsW) || WORLDS_SLOTS;
  const CITIES = ['Copenhagen', 'Sydney', 'Riyadh', 'Los Angeles', 'London', 'Rio de Janeiro', 'Berlin', 'Tokyo', 'Dallas', 'Madrid', 'Toronto', 'Stockholm', 'Seoul', 'Mexico City',
    'Paris', 'São Paulo', 'Singapore', 'Amsterdam', 'Dubai', 'New York', 'Buenos Aires', 'Melbourne', 'Barcelona', 'Johannesburg', 'Chicago', 'Lisbon', 'Doha', 'Bangkok',
    'Milan', 'Montréal', 'Istanbul', 'Auckland', 'Warsaw', 'Santiago', 'Atlanta', 'Rotterdam', 'Cairo', 'Hong Kong', 'Vienna', 'Seattle', 'Abu Dhabi', 'Bogotá',
    'Birmingham', 'Prague', 'Manila', 'Casablanca', 'Orlando', 'Lima', 'Vancouver', 'Cape Town', 'Raleigh', 'Jakarta', 'Munich', 'Lyon',
    'Oslo', 'Helsinki', 'Dublin', 'Edinburgh', 'Brussels', 'Zurich', 'Budapest', 'Athens', 'Rome', 'Marseille', 'Hamburg', 'Cologne', 'Kraków', 'Bucharest', 'Valencia', 'Porto', 'Katowice', 'Miami', 'Austin', 'Denver', 'Phoenix', 'San Francisco', 'Nashville', 'Philadelphia', 'Houston', 'Calgary', 'Guadalajara', 'Monterrey', 'Medellín', 'Montevideo', 'Belo Horizonte', 'Quito', 'Jeddah', 'Kuwait City', 'Muscat', 'Amman', 'Marrakech', 'Tunis', 'Osaka', 'Busan', 'Shanghai', 'Taipei', 'Kuala Lumpur', 'Ho Chi Minh City', 'Mumbai', 'Brisbane', 'Perth', 'Wellington', 'Lagos', 'Nairobi', 'Accra', 'Durban'];
  const OLD_MAJOR_N = 54, OLD_WORLDS_N = 16; // pool sizes before random hosts (older saves keep their current season)
  const WORLDS_CITIES = ['Fort Worth', 'Paris', 'Lyon', 'Boston', 'Riyadh', 'London', 'Sydney', 'Las Vegas', 'Copenhagen', 'Tokyo', 'São Paulo', 'Dubai', 'New York', 'Berlin', 'Singapore', 'Toronto', 'Rome', 'Shanghai', 'Miami', 'Osaka', 'Jeddah', 'Melbourne'];
  /* Host-city palettes for career Majors and Worlds: flag / city colours of the host.
     a = main colour, b = deep second colour, c = highlight; on = text on a. */
  const HOST_PAL = {
    'Copenhagen': ['Denmark', '#E86A33', '#12355B', '#F4C430'], 'Sydney': ['Australia', '#00B4D8', '#03045E', '#F6A623'],
    'Riyadh': ['Saudi Arabia', '#00703C', '#4A3418', '#C9A227'], 'Los Angeles': ['United States', '#7B2CBF', '#F26B21', '#FDB927'],
    'London': ['United Kingdom', '#DA291C', '#0B1D51', '#FFFFFF'], 'Rio de Janeiro': ['Brazil', '#00C08B', '#0B5394', '#FFDF00'],
    'Berlin': ['Germany', '#4D5359', '#111111', '#FFCE00'], 'Tokyo': ['Japan', '#E6007E', '#1B1F5E', '#FFFFFF'],
    'Dallas': ['United States', '#BF5700', '#002244', '#C0C5CE'], 'Madrid': ['Spain', '#8E1B2E', '#1E5631', '#F1BF00'],
    'Toronto': ['Canada', '#134A8E', '#0B0B0B', '#E8291C'], 'Stockholm': ['Sweden', '#FECC00', '#00395F', '#FFFFFF'],
    'Seoul': ['South Korea', '#00A3A1', '#2B1A4F', '#F25C78'], 'Mexico City': ['Mexico', '#E4007C', '#006847', '#F2D16B'],
    'Fort Worth': ['United States', '#1747A6', '#BF0A30', '#C0C5CE'], 'Paris': ['France', '#2B3A8C', '#6B1E3A', '#E5C07B'],
    'Lyon': ['France', '#1F2A6B', '#D6001C', '#F5F5F5'], 'Boston': ['United States', '#1A4E9C', '#C8102E', '#D4B483'],
    'Las Vegas': ['United States', '#E10098', '#1C0F45', '#FFD100'],
    'Oslo': ['Norway', '#8ECAE6', '#023047', '#FB8500'], // fjord ice, Scream sunset
    'Helsinki': ['Finland', '#2F5D50', '#0B2440', '#9FC9E8'], // Nordic pine, Baltic night, frost
    'Dublin': ['Ireland', '#5BBA6F', '#2B2118', '#E8C547'], // shamrock, stout, harp gold
    'Edinburgh': ['United Kingdom', '#5B4A8B', '#1C1F33', '#B7A4D6'], // heather purple, castle stone night
    'Brussels': ['Belgium', '#FDDA24', '#5C3A21', '#EF3340'], // Belgian yellow, chocolate, red
    'Zurich': ['Switzerland', '#E4E8EE', '#0E3A5B', '#DA291C'], // alpine snow, lake blue, Swiss red
    'Budapest': ['Hungary', '#477050', '#7B1E1E', '#E5C07B'], // Hungarian green, paprika, Danube gold
    'Athens': ['Greece', '#0D5EAF', '#3F4A2F', '#F2F2F2'], // Aegean blue, marble, olive gold
    'Rome': ['Italy', '#8B1E2D', '#C49A2C', '#F4E3C3'], // imperial red, gold, travertine
    'Marseille': ['France', '#2FAEE0', '#0B2A4A', '#FFFFFF'], // Calanques sky blue, deep sea
    'Hamburg': ['Germany', '#3A3F44', '#7A0A0A', '#E30613'], // harbour grey, brick red
    'Cologne': ['Germany', '#B6A68C', '#2B2B2B', '#E30613'], // cathedral sandstone, carnival red
    'Kraków': ['Poland', '#3F7D20', '#4B2E83', '#C9A227'], // Wawel dragon green, royal purple, gold
    'Bucharest': ['Romania', '#002B7F', '#FCD116', '#CE1126'], // Romanian blue, yellow, red
    'Valencia': ['Spain', '#FF7F11', '#0B5563', '#FFE66D'], // orange groves, Mediterranean teal
    'Porto': ['Portugal', '#6D1A36', '#0F4C5C', '#F2C14E'], // port wine, Douro teal
    'Katowice': ['Poland', '#1B1B1B', '#4A4A4A', '#F7B500'], // coal black, esports gold
    'Miami': ['United States', '#FF6EC7', '#00B2CA', '#FDF5BF'], // Art Deco pink, ocean teal
    'Austin': ['United States', '#BF5700', '#4D2600', '#F2E1C1'], // burnt orange, live-music brown
    'Denver': ['United States', '#FB4F14', '#0B3D2E', '#A5ACAF'], // Rocky sunset, pine
    'Phoenix': ['United States', '#8C2D19', '#5F259F', '#F9AD1B'], // red rock, purple dusk
    'San Francisco': ['United States', '#C0362C', '#6C8EAD', '#F2A900'], // Golden Gate red, fog
    'Nashville': ['United States', '#4B92DB', '#C8102E', '#FFB81C'], // guitar blue, red, gold
    'Philadelphia': ['United States', '#004C54', '#A5ACAF', '#FFFFFF'], // midnight green, silver
    'Houston': ['United States', '#03202F', '#A71930', '#B4C2CC'], // space navy, red
    'Calgary': ['Canada', '#C8102E', '#F1BE48', '#111111'], // Stampede red, gold
    'Guadalajara': ['Mexico', '#4A8C7A', '#C8102E', '#FFD100'], // agave, mariachi red
    'Monterrey': ['Mexico', '#5C677D', '#1D2B4F', '#FF6B35'], // steel city, dusk, forge orange
    'Medellín': ['Colombia', '#43B02A', '#00205B', '#FFCD00'], // eternal spring green
    'Montevideo': ['Uruguay', '#74C69D', '#0B1C3D', '#FCD116'], // Rambla green, Río de la Plata night, sun of May
    'Belo Horizonte': ['Brazil', '#7C4DFF', '#1A1A2E', '#FFD54F'], // Pampulha modernist purple
    'Quito': ['Ecuador', '#FFD100', '#034EA2', '#ED1C24'], // Ecuador yellow, Andes blue
    'Jeddah': ['Saudi Arabia', '#0B4F6C', '#C9B37E', '#00C2D1'], // deep Red Sea, coral sand, reef
    'Kuwait City': ['Kuwait', '#2E86AB', '#0B0B0B', '#CE1126'], // Kuwait Towers blue
    'Muscat': ['Oman', '#A51931', '#3B2A1A', '#00843D'], // Omani red, white forts
    'Amman': ['Jordan', '#B5523B', '#3D405B', '#F2CC8F'], // Petra rose-red, dusk
    'Marrakech': ['Morocco', '#C1440E', '#2E5E4E', '#F2C14E'], // red city ochre, garden green
    'Tunis': ['Tunisia', '#0077B6', '#7A1F2B', '#F5F5F5'], // Sidi Bou Said blue and white
    'Osaka': ['Japan', '#F08300', '#3A0CA3', '#FFD60A'], // Dotonbori neon orange and violet
    'Busan': ['South Korea', '#E63946', '#0096C7', '#F1FAEE'], // lantern red, Haeundae sea
    'Shanghai': ['China', '#7209B7', '#F72585', '#4CC9F0'], // Pudong neon purple and pink
    'Taipei': ['Taiwan', '#F25F5C', '#0B1E3F', '#00A6A6'], // night-market coral, jade
    'Kuala Lumpur': ['Malaysia', '#5E60CE', '#0B0B2B', '#C0C0C0'], // Petronas steel, night
    'Ho Chi Minh City': ['Vietnam', '#FFD700', '#DA251D', '#2B2B2B'], // gold star on red
    'Mumbai': ['India', '#FF9933', '#138808', '#000080'], // saffron, green, chakra blue
    'Brisbane': ['Australia', '#8E7CC3', '#3C1642', '#FFC72C'], // jacaranda purple
    'Perth': ['Australia', '#FF9F1C', '#0B3954', '#2EC4B6'], // sunset orange, Indian Ocean
    'Wellington': ['New Zealand', '#2B2B2B', '#00A9CE', '#FFFFFF'], // All Black, harbour blue
    'Lagos': ['Nigeria', '#D81E5B', '#008751', '#FFFFFF'], // Lekki sunset magenta, Naija green
    'Nairobi': ['Kenya', '#BB0000', '#006600', '#000000'], // Kenyan red, green, black
    'Accra': ['Ghana', '#FCD116', '#006B3F', '#CE1126'], // Black Star gold, green, red
    'Durban': ['South Africa', '#00A19A', '#F7B538', '#1A1A1A'], // Indian Ocean teal, sun
    'São Paulo': ['Brazil', '#2D3047', '#9E1B32', '#FFDF00'], 'Singapore': ['Singapore', '#B5179E', '#3A0CA3', '#FFFFFF'],
    'Amsterdam': ['Netherlands', '#FF8200', '#1A1A1A', '#E4002B'], 'Dubai': ['United Arab Emirates', '#D4AF37', '#3A1C5D', '#FFFFFF'],
    'New York': ['United States', '#F7B500', '#1B1B1B', '#E4002B'], 'Buenos Aires': ['Argentina', '#74ACDF', '#5A1A2B', '#F6B40E'],
    'Melbourne': ['Australia', '#1B2A49', '#0B6E6E', '#FFCD00'], 'Barcelona': ['Spain', '#A50044', '#004D98', '#EDBB00'],
    'Johannesburg': ['South Africa', '#E09F1F', '#007749', '#FFFFFF'], 'Chicago': ['United States', '#41B6E6', '#8B0A1A', '#FFFFFF'],
    'Lisbon': ['Portugal', '#1F5AA6', '#0E2A47', '#F4B400'], 'Doha': ['Qatar', '#8A1538', '#6B5B3E', '#E6D3A3'],
    'Bangkok': ['Thailand', '#F28C28', '#0B5D3B', '#F4C430'], 'Milan': ['Italy', '#00876C', '#111111', '#E3C16F'],
    'Montréal': ['Canada', '#003DA5', '#8B0000', '#FFFFFF'], 'Istanbul': ['Türkiye', '#30D5C8', '#8B0A1A', '#FFFFFF'],
    'Auckland': ['New Zealand', '#2E7D32', '#111111', '#C0C0C0'], 'Warsaw': ['Poland', '#DC143C', '#2B2B2B', '#F2C14E'],
    'Santiago': ['Chile', '#B87333', '#0039A6', '#FFFFFF'], 'Atlanta': ['United States', '#F4A6B7', '#0B1F3A', '#EAAA00'],
    'Rotterdam': ['Netherlands', '#00A651', '#FF6A13', '#FFFFFF'], 'Cairo': ['Egypt', '#C2A060', '#0B3C5D', '#CE1126'],
    'Hong Kong': ['Hong Kong', '#D4145A', '#0B3D3D', '#FFFFFF'], 'Vienna': ['Austria', '#6A4C93', '#9E1B2F', '#E8C547'],
    'Seattle': ['United States', '#69BE28', '#002244', '#A5ACAF'], 'Abu Dhabi': ['United Arab Emirates', '#00838F', '#8C6A3B', '#F5F0E6'],
    'Bogotá': ['Colombia', '#FCD116', '#8B0A1A', '#003893'], 'Birmingham': ['United Kingdom', '#9AA4AE', '#7A1F2B', '#87CEEB'],
    'Prague': ['Czechia', '#8D5B4C', '#11457E', '#F2E8CF'], 'Manila': ['Philippines', '#F15A24', '#0038A8', '#FCD116'],
    'Casablanca': ['Morocco', '#6050DC', '#006233', '#F5F0E6'], 'Orlando': ['United States', '#5B2C83', '#00A3AD', '#FDB927'],
    'Lima': ['Peru', '#4B1D52', '#D91023', '#F2C14E'], 'Vancouver': ['Canada', '#00843D', '#0B2E4F', '#FF0000'],
    'Cape Town': ['South Africa', '#D9488C', '#2F3B2F', '#FFB81C'], 'Raleigh': ['United States', '#CC0000', '#1A1A1A', '#FFFFFF'],
    'Jakarta': ['Indonesia', '#6F4E37', '#CE1126', '#FFD700'], 'Munich': ['Germany', '#0098D4', '#1A1A1A', '#F2B705'],
  };
  /* Region palettes for the regional Opens (career + Simulators page): colours each region is known for. */
  const REGION_PAL = {
    EU: ['Europe', '#2A5BD7', '#0B1F66', '#FFCC00'],          // EU flag blue + gold stars
    NA: ['North America', '#C8102E', '#1C3F94', '#FFFFFF'],   // red, white and blue (US / Canada)
    SAM: ['South America', '#009C3B', '#2E6DB4', '#FFDF00'],  // Brazil green & yellow, Argentine sky blue
    MENA: ['Middle East & North Africa', '#0F8A5F', '#6B4423', '#D4A017'], // green, desert sand, gold
    OCE: ['Oceania', '#0097A7', '#003F5C', '#FFCD00'],        // Pacific teal, deep ocean, Aussie gold
    APAC: ['Asia-Pacific', '#D7263D', '#4A1A6B', '#F5B700'],  // red & gold, lacquer purple
    SSA: ['Sub-Saharan Africa', '#E87722', '#006B3F', '#FCD116'], // sunset orange, green, Pan-African gold
  };
  const regionKey = (r) => 'region-' + r.toLowerCase();
  const CITY_REGION = { 'Copenhagen': 'EU', 'London': 'EU', 'Berlin': 'EU', 'Madrid': 'EU', 'Stockholm': 'EU', 'Paris': 'EU', 'Amsterdam': 'EU', 'Barcelona': 'EU', 'Lisbon': 'EU', 'Milan': 'EU', 'Istanbul': 'EU', 'Warsaw': 'EU', 'Rotterdam': 'EU', 'Vienna': 'EU', 'Birmingham': 'EU', 'Prague': 'EU', 'Munich': 'EU', 'Lyon': 'EU', 'Oslo': 'EU', 'Helsinki': 'EU', 'Dublin': 'EU', 'Edinburgh': 'EU', 'Brussels': 'EU', 'Zurich': 'EU', 'Budapest': 'EU', 'Athens': 'EU', 'Rome': 'EU', 'Marseille': 'EU', 'Hamburg': 'EU', 'Cologne': 'EU', 'Kraków': 'EU', 'Bucharest': 'EU', 'Valencia': 'EU', 'Porto': 'EU', 'Katowice': 'EU', 'Los Angeles': 'NA', 'Dallas': 'NA', 'Toronto': 'NA', 'Mexico City': 'NA', 'New York': 'NA', 'Chicago': 'NA', 'Montréal': 'NA', 'Atlanta': 'NA', 'Seattle': 'NA', 'Orlando': 'NA', 'Vancouver': 'NA', 'Raleigh': 'NA', 'Fort Worth': 'NA', 'Boston': 'NA', 'Las Vegas': 'NA', 'Miami': 'NA', 'Austin': 'NA', 'Denver': 'NA', 'Phoenix': 'NA', 'San Francisco': 'NA', 'Nashville': 'NA', 'Philadelphia': 'NA', 'Houston': 'NA', 'Calgary': 'NA', 'Guadalajara': 'NA', 'Monterrey': 'NA', 'Rio de Janeiro': 'SAM', 'São Paulo': 'SAM', 'Buenos Aires': 'SAM', 'Santiago': 'SAM', 'Bogotá': 'SAM', 'Lima': 'SAM', 'Medellín': 'SAM', 'Montevideo': 'SAM', 'Belo Horizonte': 'SAM', 'Quito': 'SAM', 'Riyadh': 'MENA', 'Dubai': 'MENA', 'Doha': 'MENA', 'Cairo': 'MENA', 'Abu Dhabi': 'MENA', 'Casablanca': 'MENA', 'Jeddah': 'MENA', 'Kuwait City': 'MENA', 'Muscat': 'MENA', 'Amman': 'MENA', 'Marrakech': 'MENA', 'Tunis': 'MENA', 'Tokyo': 'APAC', 'Seoul': 'APAC', 'Singapore': 'APAC', 'Bangkok': 'APAC', 'Hong Kong': 'APAC', 'Manila': 'APAC', 'Jakarta': 'APAC', 'Osaka': 'APAC', 'Busan': 'APAC', 'Shanghai': 'APAC', 'Taipei': 'APAC', 'Kuala Lumpur': 'APAC', 'Ho Chi Minh City': 'APAC', 'Mumbai': 'APAC', 'Sydney': 'OCE', 'Melbourne': 'OCE', 'Auckland': 'OCE', 'Brisbane': 'OCE', 'Perth': 'OCE', 'Wellington': 'OCE', 'Johannesburg': 'SSA', 'Cape Town': 'SSA', 'Lagos': 'SSA', 'Nairobi': 'SSA', 'Accra': 'SSA', 'Durban': 'SSA' };
  /** Text colour for buttons filled with an event colour: dark on light colours (snow, yellows), white otherwise. */
  const onColor = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] > 0.45 ? '#0b1022' : '#fff'; };
  const hostKey = (city) => 'host-' + city.toLowerCase().replace(/[^a-z]+/g, '-');
  /* Host cities made in the Theme studio (js/studio.js) join the rotation: their palette, region and whether
     they host Majors, Worlds or both. Re-synced whenever the studio changes, so a deleted city leaves again. */
  const STUDIO_ADDED = { cities: [], worlds: [], pal: [] };
  function syncStudioHosts() {
    const S = window.RLStudio; if (!S) return;
    STUDIO_ADDED.cities.forEach((c) => { const i = CITIES.indexOf(c); if (i >= 0) CITIES.splice(i, 1); });
    STUDIO_ADDED.worlds.forEach((c) => { const i = WORLDS_CITIES.indexOf(c); if (i >= 0) WORLDS_CITIES.splice(i, 1); });
    STUDIO_ADDED.pal.forEach((c) => { delete HOST_PAL[c]; delete CITY_REGION[c]; });
    STUDIO_ADDED.cities = []; STUDIO_ADDED.worlds = []; STUDIO_ADDED.pal = [];
    S.hosts().forEach((h) => {
      if (!HOST_PAL[h.city]) { HOST_PAL[h.city] = [h.country, h.a, h.b, h.c]; CITY_REGION[h.city] = h.region; STUDIO_ADDED.pal.push(h.city); }
      if ((h.use === 'major' || h.use === 'both') && !CITIES.includes(h.city)) { CITIES.push(h.city); STUDIO_ADDED.cities.push(h.city); }
      if ((h.use === 'worlds' || h.use === 'both') && !WORLDS_CITIES.includes(h.city)) { WORLDS_CITIES.push(h.city); STUDIO_ADDED.worlds.push(h.city); }
    });
  }
  /** Studio cities marked "host as soon as possible" that this career has not had yet. */
  const studioSoon = (kind) => (window.RLStudio ? window.RLStudio.hosts() : []).filter((h) => h.soon && (kind === 'w' ? h.use === 'worlds' || h.use === 'both' : h.use === 'major' || h.use === 'both') && !Object.values(C.hosts || {}).some((x) => x && (x.m1 === h.city || x.m2 === h.city || x.w === h.city))).map((h) => h.city);
  /* More Major hosts (js/hostcities.js): new cities join the rotation, and a few existing palettes are nudged so no
     two host cities look alike. Every host city also gets its own backdrop motif (RLMotif). */
  (function addMoreHosts() {
    (global.RL_MORE_HOSTS || []).forEach(([city, country, region, a, b, c]) => { if (!HOST_PAL[city]) { HOST_PAL[city] = [country, a, b, c]; CITY_REGION[city] = region; } if (!CITIES.includes(city)) CITIES.push(city); });
    Object.entries(global.RL_HOST_FIX || {}).forEach(([city, v]) => { if (HOST_PAL[city] && Array.isArray(v) && v.length === 3) HOST_PAL[city] = [HOST_PAL[city][0]].concat(v); });
    if (global.RLMotif) global.RLMotif.init(Object.keys(HOST_PAL));
    if (global.RLStyleKit) global.RLStyleKit.init(Object.keys(HOST_PAL));
  })();
  (function registerHostThemes() {
    const T = (window.RL_EVENT_THEMES = window.RL_EVENT_THEMES || {});
    Object.keys(HOST_PAL).forEach((city) => { const [country, a, b, c] = HOST_PAL[city]; T[hostKey(city)] = { name: city + ', ' + country, a, b, c, on: onColor(a), motif: city, kind: 'host', city, country, region: CITY_REGION[city] || '', major: CITIES.includes(city), worlds: WORLDS_CITIES.includes(city) }; });
    T['enc'] = { name: 'Esports Nations Cup', a: '#2148FF', b: '#080C26', c: '#F2C14E', on: '#fff' };
    T['fifae'] = { name: 'FIFAe World Cup', a: '#00A3E0', b: '#06142B', c: '#FFFFFF', on: '#04121f' };
    T['kickoff'] = { name: 'RLCS Kick-Off', a: '#E11D48', b: '#0B0B16', c: '#FFFFFF', on: '#fff' }; // the season opener in London
    T['ewc'] = { name: 'Esports World Cup', a: '#18E08A', b: '#0A0A0C', c: '#FFFFFF', on: '#03140c' }; // EWC look: black and white with a green accent
    T['career-worlds'] = { name: 'RLCS World Championship', a: '#1F5BFF', b: '#050505', c: '#D4A017', on: '#fff' }; // Worlds branding: blue, gold, black
    Object.keys(REGION_PAL).forEach((r) => { const [name, a, b, c] = REGION_PAL[r]; T[regionKey(r)] = { name, a, b, c, on: onColor(a) }; });
  })();
  syncStudioHosts();
  document.addEventListener('rlstudio:change', syncStudioHosts);
  const SCHEDULE = [
    { key: 'pre', type: 'window', name: 'Pre-season transfer window', short: 'Window' },
    { key: 'ko', type: 'kickoff', name: 'Kick-Off', split: 1, short: 'Kick-Off' },
    { key: 'o1', type: 'open', name: 'Open 1', split: 1, short: 'Open 1' },
    { key: 'o2', type: 'open', name: 'Open 2', split: 1, short: 'Open 2' },
    { key: 'o3', type: 'open', name: 'Open 3', split: 1, short: 'Open 3' },
    { key: 'm1', type: 'major', name: 'Major 1', split: 1, short: 'Major 1' },
    { key: 'mid', type: 'window', name: 'Mid-season transfer window', short: 'Window' },
    { key: 'fs1', type: 'show', mode: 1, n: 2, name: 'Feer 1v1 Showmatch', short: 'Feer Show' },
    { key: 'o4', type: 'open', name: 'Open 4', split: 2, short: 'Open 4' },
    { key: 'o5', type: 'open', name: 'Open 5', split: 2, short: 'Open 5' },
    { key: 'o6', type: 'open', name: 'Open 6', split: 2, short: 'Open 6' },
    { key: 'm2', type: 'major', name: 'Major 2', split: 2, short: 'Major 2' },
    { key: 'd1', type: 'side', mode: 1, name: '1v1 Opens', short: '1v1 Opens' },
    { key: 'd2', type: 'side', mode: 2, name: '2v2 Opens', short: '2v2 Opens' },
    { key: 'ewc', type: 'ewc', name: 'Esports World Cup', short: 'EWC' },
    { key: 'lcq', type: 'lcq', name: 'Last Chance Qualifier', short: 'LCQ' },
    { key: 'wd1', type: 'sidew', mode: 1, name: '1v1 World Championship', short: 'Worlds 1v1' },
    { key: 'wd2', type: 'sidew', mode: 2, name: '2v2 World Championship', short: 'Worlds 2v2' },
    { key: 'w', type: 'worlds', name: 'World Championship', short: 'Worlds' },
    { key: 'cups', type: 'cup', name: 'Off-season cups', short: 'Cups' },
    { key: 'fs2', type: 'show', mode: 1, n: 8, name: 'Feer 1v1 Invitational', short: 'Feer 1v1' },
    { key: 'enc', type: 'nation', name: 'Esports Nations Cup', short: 'Nations Cup' },
    { key: 'fifae', type: 'nation', name: 'FIFAe World Cup', short: 'FIFAe WC' },
    { key: 'review', type: 'review', name: 'Season review', short: 'Review' },
  ];
  /** The season's steps: a custom world's own structure (C.sched), else the RLCS calendar above. */
  const newEra = (x) => !/^(window|review)$/.test(x.type); // (transfer windows and the review are steps of the calendar as well)
  const SCH = () => (C && C.sched) || SCHEDULE;
  /** Number of splits (Majors) this season, at least 2 so older code paths keep their s1/s2 points. */
  const nSplits = () => Math.max(2, ...SCH().map((x) => x.split || 0));
  const freshPts = () => { const o = { season: 0 }; for (let i = 1; i <= nSplits(); i++) o['s' + i] = 0; return o; };
  /** The split the season is in at step i (the last split seen up to it), as a points key. */
  const splitKeyAt = (i) => { const xs = SCH().slice(0, i + 1).filter((x) => x.split); return 's' + (xs.length ? xs[xs.length - 1].split : 1); };
  /* 1v1 & 2v2 Championships (RLCS format): Opens in four regions after Major 2; each winner plays a four-entrant
     single-elimination World Championship during Worlds week ($85,000 for 1v1, $170,000 for 2v2). */
  const SIDE_REGIONS = ['NA', 'EU', 'SAM', 'MENA'];
  const SIDE_PRIZE = {
    side: { 1: [6000, 3000, 1500, 1500, 750, 750, 750, 750], 2: [10000, 5000, 2500, 2500, 1250, 1250, 1250, 1250] },
    sidew: { 1: [40000, 20000, 12500, 12500], 2: [80000, 40000, 25000, 25000] },
  };
  /* Esports World Cup (Riyadh, August): a 16-team club event outside the RLCS — prize money, no RLCS points.
     $1,010,000 like EWC 2025 (Karmine Corp beat Geekay Esports for $400,000). */
  const EWC_CITY = 'Riyadh';
  /* National-team events in the off-season after Worlds. Players represent their country:
     each nation sends its three best active players. No club prize money and no RLCS points — national pride.
     Esports Nations Cup (November): 48 nations like ENC 2026, $1,320,000. FIFAe World Cup (December): 16 nations in
     two groups of eight, then a Bo7 knockout, like the 2024 (Saudi Arabia) and 2025 (France) editions, $250,000. */
  /* Their hosts rotate every year (the first entries are the real editions: the ENC 2026 and the FIFAe World Cups of
     2024 and 2025 were in Riyadh); the host nation is always in the field. Shared with the website (js/app.js). */
  const NATION_HOSTS = {
    enc: { from: 2026, cities: ['Riyadh', 'Paris', 'Los Angeles', 'Berlin', 'São Paulo', 'London', 'Madrid', 'Tokyo', 'Sydney', 'Mexico City', 'Copenhagen', 'Toronto'] },
    fifae: { from: 2024, cities: ['Riyadh', 'Riyadh', 'Paris', 'Dallas', 'Rio de Janeiro', 'Amsterdam', 'Buenos Aires', 'Stockholm', 'Lisbon', 'Melbourne', 'Cologne', 'Casablanca'] },
  };
  /** The host of a national-team event in a given year: { city, country (as on the host palette), nation (the team) }. */
  function nationHost(key, year) {
    const H = NATION_HOSTS[key], n = H.cities.length, i = ((((+year || H.from) - H.from) % n) + n) % n, city = H.cities[i];
    const country = (HOST_PAL[city] || [''])[0];
    return { city, country, nation: country === 'United Kingdom' ? (city === 'Edinburgh' ? 'Scotland' : 'England') : country };
  }
  global.RLNationHost = nationHost;
  const NATION_EVENTS = {
    enc: { name: 'Esports Nations Cup', size: 48, groupSize: 4, advance: 2, prize: '$1,320,000', fmt: '48 nations · twelve groups of four, then a 24-nation knockout' },
    fifae: { name: 'FIFAe World Cup', size: 16, groupSize: 8, advance: 4, prize: '$250,000', fmt: '16 nations · two groups of eight, then an eight-nation knockout (Bo7)' },
  };
  const NATION_COL = { France: '#2B54D6', Spain: '#C8102E', Germany: '#1A1A1A', England: '#CF142B', 'United Kingdom': '#012169', Netherlands: '#F36C21', Belgium: '#E30613', Denmark: '#C8102E', Sweden: '#006AA7', Norway: '#BA0C2F', Finland: '#1A4FA0', Poland: '#DC143C', Italy: '#008C45', Portugal: '#046A38', Switzerland: '#D52B1E', Austria: '#ED2939', Scotland: '#005EB8', Wales: '#00AB39', Ireland: '#169B62',
    'United States': '#3C3B6E', Canada: '#D80621', Mexico: '#006847', Brazil: '#009C3B', Argentina: '#6CACE4', Chile: '#D52B1E', Colombia: '#FCD116', Peru: '#D91023', Uruguay: '#0038A8', 'Saudi Arabia': '#006C35', Morocco: '#C1272D', Egypt: '#CE1126', 'United Arab Emirates': '#00732F', Qatar: '#8A1538', Kuwait: '#007A3D', Jordan: '#007A3D', Tunisia: '#E70013', Algeria: '#006633',
    Australia: '#00008B', 'New Zealand': '#00247D', Japan: '#BC002D', 'South Korea': '#003478', China: '#DE2910', 'South Africa': '#007A4D' };
  /* ---------------- off-season cups ----------------
     In October, between Worlds and the national-team events, countries and regions hold their own club cups, like the
     Coupe de France or North America's The Chalked Rank: a knockout, a little prize money, no RLCS points.
     Invitationals take a region's best clubs; national cups take every club whose starting three are mostly
     (two of three) from that country; regional cups take the rest of a region. Each club plays one cup at most. */
  const CUPS = [
    { id: 'chalk', name: 'The Chalked Rank', region: 'NA', inv: true, size: 8, top: 30000, a: '#F4F1EA', b: '#121212', c: '#E11D48', blurb: 'Chalked Cast’s North American invitational for the eight best NA clubs' },
    { id: 'cdf', name: 'Coupe de France', region: 'EU', countries: ['France', 'Réunion', 'Martinique', 'Guadeloupe', 'French Guiana', 'Monaco'], size: 16, top: 25000, a: '#2B54D6', b: '#0A1430', c: '#ED2939', blurb: 'France’s cup for every club with a French starting three' },
    { id: 'uki', name: 'UK & Ireland Cup', region: 'EU', countries: ['England', 'Scotland', 'Wales', 'Northern Ireland', 'Ireland', 'United Kingdom'], size: 16, top: 20000, a: '#C8102E', b: '#0B1A3B', c: '#FFFFFF', blurb: 'British and Irish clubs settle who rules the isles' },
    { id: 'dach', name: 'DACH Pokal', region: 'EU', countries: ['Germany', 'Austria', 'Switzerland', 'Liechtenstein'], size: 8, top: 15000, a: '#FFCE00', b: '#1A1A1A', c: '#DD0000', blurb: 'The cup of Germany, Austria and Switzerland' },
    { id: 'iber', name: 'Copa Ibérica', region: 'EU', countries: ['Spain', 'Portugal', 'Andorra'], size: 8, top: 15000, a: '#C60B1E', b: '#2A0A0A', c: '#FFC400', blurb: 'Spanish and Portuguese clubs fight for the peninsula' },
    { id: 'nord', name: 'Nordic Cup', region: 'EU', countries: ['Denmark', 'Sweden', 'Norway', 'Finland', 'Iceland', 'Faroe Islands'], size: 8, top: 12000, a: '#5BA4E6', b: '#0A1B2E', c: '#FFFFFF', blurb: 'Denmark, Sweden, Norway, Finland and Iceland' },
    { id: 'bnl', name: 'Benelux Cup', region: 'EU', countries: ['Netherlands', 'Belgium', 'Luxembourg'], size: 8, top: 10000, a: '#F36C21', b: '#1B0F08', c: '#FFFFFF', blurb: 'Dutch, Belgian and Luxembourgish clubs' },
    { id: 'cee', name: 'CEE Cup', region: 'EU', countries: ['Poland', 'Czechia', 'Slovakia', 'Hungary', 'Romania', 'Croatia', 'Serbia', 'Slovenia', 'Bulgaria', 'Ukraine', 'Lithuania', 'Latvia', 'Estonia', 'Belarus', 'Bosnia and Herzegovina', 'Greece', 'Turkey'], size: 8, top: 10000, a: '#DC143C', b: '#140A14', c: '#FFFFFF', blurb: 'Central and Eastern Europe’s clubs' },
    { id: 'usa', name: 'US Fall Cup', region: 'NA', countries: ['United States'], size: 16, top: 15000, a: '#3C3B6E', b: '#0A0A1E', c: '#B22234', blurb: 'American clubs outside the Chalked Rank' },
    { id: 'can', name: 'Canada Cup', region: 'NA', countries: ['Canada'], size: 8, top: 10000, a: '#D80621', b: '#1E0507', c: '#FFFFFF', blurb: 'Canada’s clubs play for the maple leaf' },
    { id: 'mex', name: 'Copa México', region: 'NA', countries: ['Mexico', 'Puerto Rico', 'Guatemala', 'Costa Rica', 'Honduras', 'El Salvador', 'Panama', 'Dominican Republic'], size: 8, top: 8000, a: '#006847', b: '#081A10', c: '#CE1126', blurb: 'Mexico, Central America and the Caribbean' },
    { id: 'bra', name: 'Copa do Brasil', region: 'SAM', countries: ['Brazil'], size: 16, top: 20000, a: '#009C3B', b: '#04190C', c: '#FFDF00', blurb: 'Brazil’s cup for every Brazilian club' },
    { id: 'sur', name: 'Copa del Sur', region: 'SAM', countries: ['Argentina', 'Chile', 'Uruguay', 'Paraguay', 'Bolivia'], size: 16, top: 12000, a: '#6CACE4', b: '#08142A', c: '#FFFFFF', blurb: 'Argentina, Chile, Uruguay, Paraguay and Bolivia' },
    { id: 'and', name: 'Copa Andina', region: 'SAM', countries: ['Peru', 'Colombia', 'Ecuador', 'Venezuela'], size: 8, top: 8000, a: '#FCD116', b: '#1A1405', c: '#D91023', blurb: 'The Andean nations: Peru, Colombia, Ecuador and Venezuela' },
    { id: 'ksa', name: 'Saudi Cup', region: 'MENA', countries: ['Saudi Arabia'], size: 16, top: 30000, a: '#006C35', b: '#03150B', c: '#FFFFFF', blurb: 'Saudi Arabia’s clubs, the deepest scene in MENA' },
    { id: 'gulf', name: 'Gulf Cup', region: 'MENA', countries: ['Kuwait', 'United Arab Emirates', 'Qatar', 'Bahrain', 'Oman'], size: 8, top: 15000, a: '#8A1538', b: '#160509', c: '#FFFFFF', blurb: 'Kuwait, the Emirates, Qatar, Bahrain and Oman' },
    { id: 'naf', name: 'North Africa Cup', region: 'MENA', countries: ['Morocco', 'Algeria', 'Tunisia', 'Egypt', 'Libya'], size: 8, top: 10000, a: '#C1272D', b: '#1A0607', c: '#006233', blurb: 'Morocco, Algeria, Tunisia, Egypt and Libya' },
    { id: 'lev', name: 'Levant Cup', region: 'MENA', countries: ['Jordan', 'Lebanon', 'Iraq', 'Syria', 'Palestine', 'Yemen', 'Israel'], size: 8, top: 8000, a: '#007A3D', b: '#06140C', c: '#FFFFFF', blurb: 'Jordan, Iraq, Lebanon and their neighbours' },
    { id: 'jpn', name: 'Japan Cup', region: 'APAC', countries: ['Japan'], size: 8, top: 12000, a: '#BC002D', b: '#1A0508', c: '#FFFFFF', blurb: 'Japan’s clubs' },
    { id: 'apac', name: 'APAC Autumn Cup', region: 'APAC', size: 8, top: 8000, a: '#00A8A8', b: '#041818', c: '#FFD23F', blurb: 'Every other Asia-Pacific club' },
    { id: 'oce', name: 'OCE Spring Cup', region: 'OCE', size: 8, top: 10000, a: '#00843D', b: '#03150A', c: '#FFCD00', blurb: 'Oceania’s spring invitational, from Perth to Auckland' },
    { id: 'ssa', name: 'SSA Champions Cup', region: 'SSA', size: 8, top: 8000, a: '#007A4D', b: '#04140D', c: '#FFB612', blurb: 'Sub-Saharan Africa’s club cup' },
  ];
  /* ---------------- Feer's 1v1 events ----------------
     Feer runs 1v1 showmatches and invitationals outside the RLCS. In April a Bo7 showmatch puts the world's best 1v1
     player against the best 1v1-only specialist (or, if a specialist is on top, the best club player); in October his
     invitational brings the six best 1v1 players in the world together with two of his picks from the specialists, players
     who live for 1v1 and are often nowhere near a 3v3 roster. Prize money goes to the player's club. */
  const FEER_PRIZE = { fs1: [10000, 4000], fs2: [12000, 6000, 3000, 3000, 1500, 1500, 1500, 1500] };
  const r1Of = (p) => E.modeRating(p, 1) + formBoost(p);
  function feerPool() {
    const seen = new Set(), out = [];
    Object.keys(C.teams).forEach((cid) => C.teams[cid].roster.slice(0, 3).forEach((pid) => { const p = C.players[pid]; if (p && !p.retired && !seen.has(p.id)) { seen.add(p.id); out.push(p); } }));
    soloList().forEach((p) => { if (!p.retired && !seen.has(p.id)) { seen.add(p.id); out.push(p); } });
    return out.sort((a, b) => r1Of(b) - r1Of(a));
  }
  /** the field of a Feer event: 1v1 entrant ids, best first */
  function feerField(st) {
    const all = feerPool(), spec = all.filter((p) => p.solo), clubs = all.filter((p) => !p.solo);
    let ps;
    if (st.n === 2) ps = all[0] && all[0].solo ? [all[0], clubs[0]] : [all[0], spec[0]];
    else { ps = all.slice(0, st.n - 2); spec.filter((p) => !ps.includes(p)).slice(0, 2).forEach((p) => ps.push(p)); all.filter((p) => !ps.includes(p)).slice(0, st.n - ps.length).forEach((p) => ps.push(p)); }
    return ps.filter(Boolean).map((p) => 'c:~1:' + p.id);
  }
  (function registerFeerTheme() { const T = (window.RL_EVENT_THEMES = window.RL_EVENT_THEMES || {}); T.feer = { name: 'Feer 1v1', a: '#8B5CF6', b: '#0B0716', c: '#22D3EE', on: '#fff' }; })();
  const cupById = (id) => CUPS.find((c) => c.id === id) || null;
  (function registerCupThemes() { const T = (window.RL_EVENT_THEMES = window.RL_EVENT_THEMES || {}); CUPS.forEach((c) => { T['cup-' + c.id] = { name: c.name, a: c.a, b: c.b, c: c.c, on: onColor(c.a) }; }); })();
  /** A club's nationality: the country of at least two of its three starters (or null). */
  function clubCountry(cid) {
    const cnt = {}; (C.teams[cid].roster || []).slice(0, 3).forEach((id) => { const p = C.players[id]; if (p && p.country) cnt[p.country] = (cnt[p.country] || 0) + 1; });
    return Object.keys(cnt).find((k) => cnt[k] >= 2) || null;
  }
  /** Every cup's field this season, invitationals first; a cup needs four clubs. Cached per step. */
  let cupCache = null;
  function cupFields() {
    const key = C.season + '|' + C.step + '|' + Object.keys(C.teams).length;
    if (cupCache && cupCache.key === key && cupCache.C === C) return cupCache.f;
    const used = new Set(), f = {};
    const order = CUPS.filter((c) => c.inv).concat(CUPS.filter((c) => !c.inv && c.countries), CUPS.filter((c) => !c.inv && !c.countries));
    order.forEach((c) => {
      const ids = Object.keys(C.teams).filter((cid) => C.teams[cid].region === c.region && !used.has(cid) && (C.teams[cid].roster || []).length >= 3 && (!c.countries || c.countries.includes(clubCountry(cid)))).sort((a, b) => ovr(b) - ovr(a));
      const n = [16, 8, 4].find((x) => x <= c.size && x <= ids.length) || 0;
      if (!n) return;
      f[c.id] = ids.slice(0, n); f[c.id].forEach((cid) => used.add(cid));
    });
    cupCache = { key, C, f };
    return f;
  }
  const cupsHeld = () => CUPS.filter((c) => cupFields()[c.id]);
  /** The cup a club plays in (your club by default), or null. */
  const cupOf = (cid) => { const f = cupFields(); return CUPS.find((c) => f[c.id] && f[c.id].includes(cid)) || null; };
  /** The cup the hub follows: your club's, else the biggest one in your home region. */
  const cupBig = () => cupsHeld().filter((c) => c.region === homeReg()).sort((a, b) => b.top - a.top)[0] || null;
  /* A neutral viewer picks which cups to watch (C.cupWatch, default: the biggest in the home region). Watched cups are
     played one after another; C.cupDone lists the ones already finished this off-season, the rest are simulated at the end. */
  const cupDone = () => (C.cupDone && C.cupDone.season === C.season ? C.cupDone.ids : []);
  function cupWatch() {
    if (!V()) { const c = cupOf(C.user) || cupBig(); return c ? [c] : []; }
    if (!C.cupWatch) { const b = cupBig(); return b ? [b] : []; }
    return cupsHeld().filter((c) => C.cupWatch.includes(c.id));
  }
  /** The cup the hub follows: your club's, else the next watched cup not played yet. */
  const cupHome = () => (!V() && cupOf(C.user)) || cupWatch().find((c) => !cupDone().includes(c.id)) || (V() ? null : cupBig());
  const cupPrizes = (c, n) => Array.from({ length: n }, (_, i) => Math.round(c.top * (i === 0 ? 1 : i === 1 ? 0.5 : i < 4 ? 0.25 : i < 8 ? 0.1 : 0.05) / 100) * 100);
  const cupPool = (c) => Math.round(cupPrizes(c, (cupFields()[c.id] || []).length).reduce((a, b) => a + b, 0) * prizeScale());
  const POINTS = {
    open: [12, 10, 8, 8, 6, 6, 6, 6, 3, 3, 3, 3, 1, 1, 1, 1],
    major: [30, 24, 18, 18, 12, 12, 8, 8, 5, 5, 5, 5, 3, 3, 3, 3],
    kickoff: [20, 16, 12, 12, 9, 9, 7, 7, 5, 5, 5, 5, 3, 3, 3, 3, 1, 1, 1, 1, 1, 1, 1, 1],
  };
  const PRIZE = {
    lcq: [25000, 12000, 6000, 6000, 2500, 2500, 2500, 2500],
    open: [30000, 18000, 10000, 10000, 5000, 5000, 5000, 5000, 1500, 1500, 1500, 1500, 500, 500, 500, 500],
    major: [150000, 80000, 50000, 50000, 30000, 30000, 20000, 20000, 10000, 10000, 10000, 10000, 5000, 5000, 5000, 5000],
    kickoff: [100000, 50000, 30000, 30000, 15000, 15000, 10000, 10000, 5000, 5000, 5000, 5000, 2500, 2500, 2500, 2500, 1250, 1250, 1250, 1250, 1250, 1250, 1250, 1250],
    ewc: [400000, 180000, 80000, 80000, 35000, 35000, 35000, 35000, 20000, 20000, 20000, 20000, 12500, 12500, 12500, 12500],
    worlds: [300000, 153000, 99000, 99000, 84000, 84000, 66000, 66000, 37500, 37500, 37500, 37500, 17250, 17250, 17250, 17250, 9000, 9000, 6000, 6000],
  };
  /* ---------------- club economy ----------------
     Every organisation has a size tier. It sets the starting budget and the sponsorship paid each season,
     so a grassroots team cannot buy the world's best after one good year. Orgs keep only part of the prize
     money (most goes to the players), stars are priced steeply and only want to join bigger organisations.
     A club moves up a tier only after sustained success (and drops after poor seasons). */
  const TIERS = [null,
    { name: 'Grassroots', start: 35000, sponsor: 58000 },
    { name: 'Challenger', start: 90000, sponsor: 105000 },
    { name: 'Established', start: 220000, sponsor: 175000 },
    { name: 'Major', start: 550000, sponsor: 330000 },
    { name: 'Elite', start: 1000000, sponsor: 520000 },
  ];
  /** World rules (custom worlds): prize money scale, development speed, retirement age shift. */
  const prizeScale = () => (C && C.rules && +C.rules.prize) || 1;
  const devScale = () => (C && C.rules && +C.rules.dev) || 1;
  const retireShift = () => (C && C.rules && +C.rules.retire) || 0;
  const PRIZE_SHARE = 0.2; // the organisation's cut of prize money (Hard)
  /* Difficulty only changes your own club: start budget, sponsorship, prize share, how forgiving the board is,
     how much stars ask from a smaller org, and how quickly the club grows. Hard is the original balance. */
  const DIFF = {
    relaxed: { name: 'Relaxed', blurb: 'More money, a patient board, stars more open to smaller clubs.', start: 1.6, sponsor: 1.5, prize: 0.35, boardBoth: 22, boardOne: 8, boardNone: -10, gap: 0.35, growEasy: true, growNeed: 1 },
    normal: { name: 'Normal', blurb: 'A fair challenge: small clubs build up over a few seasons.', start: 1.25, sponsor: 1.3, prize: 0.3, boardBoth: 20, boardOne: 6, boardNone: -15, gap: 0.6, growEasy: true, growNeed: 2 },
    hard: { name: 'Hard', blurb: 'Tight budgets, a strict board and stars who only want big orgs.', start: 1, sponsor: 1, prize: PRIZE_SHARE, boardBoth: 20, boardOne: 2, boardNone: -25, gap: 0.9, growEasy: false, growNeed: 2 },
  };
  /* ---- advanced career settings (chosen before a career starts, kept for the next one) ---- */
  const ADV_KEY = 'rlsim.careerAdv';
  const ADV = [
    { k: 'prize', name: 'Prize money', help: 'How much events pay out.', opts: [[0.5, 'Low'], [1, 'Normal'], [1.5, 'High'], [2.5, 'Huge']] },
    { k: 'budget', name: 'Your starting budget', help: 'The money your club starts with (on top of the difficulty).', opts: [[0.5, 'Tight'], [1, 'Normal'], [2, 'Rich'], [5, 'Loaded']] },
    { k: 'dev', name: 'Player development', help: 'How fast players improve and decline.', opts: [[0.7, 'Slow'], [1, 'Normal'], [1.4, 'Fast'], [2, 'Very fast']] },
    { k: 'retire', name: 'Retirements', help: 'When players hang up their boost.', opts: [[-2, 'Earlier'], [0, 'Normal'], [3, 'Later'], [8, 'Much later']] },
    { k: 'talent', name: 'Breakout talents', help: 'How often a player suddenly becomes the talk of the scene.', opts: [[0.4, 'Rare'], [1, 'Normal'], [2, 'Frequent']] },
    { k: 'market', name: 'Transfer market', help: 'How busy the other clubs are in the windows.', opts: [[0.5, 'Quiet'], [1, 'Normal'], [1.6, 'Busy']] },
    { k: 'scene', name: 'Clubs joining and leaving', help: 'Organisations entering Rocket League, returning or disbanding.', opts: [[1, 'On'], [0, 'Off']] },
    { k: 'shifts', name: 'Regional power shifts', help: 'Major and Worlds slots moving between regions as they get stronger or weaker.', opts: [[1, 'On'], [0, 'Off']] },
  ];
  const ADV_DEF = Object.fromEntries(ADV.map((a) => [a.k, a.opts.find((o) => o[1] === 'Normal' || o[1] === 'On')[0]]));
  function advGet() { try { return Object.assign({}, ADV_DEF, JSON.parse(localStorage.getItem(ADV_KEY) || '{}')); } catch (e) { return Object.assign({}, ADV_DEF); } }
  function advSet(o) { try { localStorage.setItem(ADV_KEY, JSON.stringify(o)); } catch (e) { /* storage full or blocked */ } }
  const advChanged = (o) => ADV.filter((a) => o[a.k] !== ADV_DEF[a.k]);
  const advK = (k) => (C && C.adv && C.adv[k] != null ? +C.adv[k] : 1);
  const narrow = () => window.matchMedia && window.matchMedia('(max-width: 760px)').matches;
  const diff = () => DIFF[(C && C.diff) || 'normal'] || DIFF.normal;
  const ELITE_ORGS = ['Team Vitality', 'Team Falcons', 'Karmine Corp', 'NRG', 'FaZe Clan', 'FURIA', 'Gen.G Mobil1 Racing', 'Manchester City Esports', 'Team Heretics', 'Ninjas in Pyjamas', 'MIBR', 'Virtus.pro', 'Twisted Minds', 'Shopify Rebellion', 'Spacestation Gaming', 'Gentle Mates', 'G2 Esports', 'G2 Stride', 'Team BDS', 'Team Liquid', 'OG', 'TSM', 'Complexity Gaming', '100 Thieves', 'Dignitas', 'Moist Esports', 'Guild Esports'];
  const ESTABLISHED_ORGS = ['Geekay Esports', 'Ikkaku', 'BIG', 'Five Fears', 'R8 Esports', 'M80', 'Elevate', 'Kaydop Corp', 'Team Secret', 'Luminosity Gaming', 'Version1', 'Oxygen Esports', 'Rule One', 'Team Singularity', 'Endpoint', 'Sandrock Gaming', 'Team Bliss', 'KRÜ Esports', 'Dplus', 'Detonator', 'PCS Stride', 'NOT', 'DNZ', 'WLT Gaming', 'Ninjas Bros', 'Team Evo'];
  function orgTier(name, partner, strength) {
    if (ELITE_ORGS.includes(name)) return 5;
    if (partner) return 4;
    if (ESTABLISHED_ORGS.includes(name)) return 3;
    return strength >= 83 ? 3 : strength >= 74 ? 2 : 1;
  }
  const tierOf = (cid) => (C.teams[cid] && C.teams[cid].tier) || 2;
  const tierName = (n) => TIERS[n].name;
  const aTier = (n) => (/^[AEIOU]/.test(TIERS[n].name) ? 'an ' : 'a ') + TIERS[n].name; // 'an Elite', 'a Major'
  const startBudget = (tier, strength) => Math.round((TIERS[tier].start * (0.9 + Math.max(0, Math.min(1, (strength - 70) / 25)) * 0.2)) / 1000) * 1000;
  /** Lowest tier a player will join without a big overpay. */
  const minTierFor = (p) => (p.rating >= 92 ? 4 : p.rating >= 88 ? 3 : p.rating >= 82 ? 2 : 1);
  /* Rookie nationalities, weighted roughly like the real scenes (a country listed twice is twice as likely). */
  const ROOKIE_COUNTRIES = {
    EU: ['France', 'France', 'France', 'Spain', 'Spain', 'England', 'England', 'Germany', 'Germany', 'Netherlands', 'Netherlands', 'Belgium', 'Denmark', 'Poland', 'Portugal', 'Italy', 'Sweden', 'Norway', 'Finland', 'Switzerland', 'Austria', 'Czechia', 'Ukraine', 'Turkey', 'Scotland', 'Wales', 'Ireland', 'Greece', 'Romania', 'Croatia', 'Serbia', 'Hungary', 'Lithuania', 'Estonia', 'Slovakia', 'Bulgaria'],
    NA: ['United States', 'United States', 'United States', 'United States', 'Canada', 'Canada', 'Mexico', 'Puerto Rico', 'Costa Rica', 'Guatemala'],
    SAM: ['Brazil', 'Brazil', 'Brazil', 'Brazil', 'Argentina', 'Argentina', 'Chile', 'Chile', 'Uruguay', 'Peru', 'Colombia', 'Paraguay', 'Ecuador', 'Bolivia', 'Venezuela'],
    MENA: ['Saudi Arabia', 'Saudi Arabia', 'Saudi Arabia', 'Morocco', 'Morocco', 'Kuwait', 'Egypt', 'United Arab Emirates', 'Qatar', 'Bahrain', 'Oman', 'Jordan', 'Tunisia', 'Algeria', 'Lebanon', 'Iraq'],
    OCE: ['Australia', 'Australia', 'Australia', 'Australia', 'New Zealand', 'New Zealand', 'Fiji'],
    APAC: ['Japan', 'Japan', 'Japan', 'South Korea', 'South Korea', 'Thailand', 'Singapore', 'Malaysia', 'Philippines', 'Indonesia', 'Vietnam', 'China', 'Taiwan', 'Hong Kong', 'India'],
    SSA: ['South Africa', 'South Africa', 'South Africa', 'Namibia', 'Kenya', 'Nigeria', 'Zimbabwe', 'Botswana', 'Mauritius'],
  };
  const SYL1 = ['Ze', 'Ka', 'Vo', 'Ry', 'Ni', 'Lu', 'Ax', 'Bre', 'Ce', 'Da', 'Fi', 'Jo', 'Ky', 'Mi', 'No', 'Py', 'Sa', 'Ty', 'Va', 'Xe', 'Ko', 'Ar', 'El', 'Gu', 'Ha', 'Ji', 'Re', 'Sk', 'Tr', 'Wy'];
  const SYL2 = ['r', 'n', 'l', 'x', 'z', 'k', 'v', 'th', 'sh', '', 'dr', 'mm', 'ss'];
  const SYL3 = ['o', 'a', 'ix', 'en', 'ar', 'us', 'yn', 'ie', 'eo', 'an', 'ex', 'y', 'i', 'el', 'ox'];

  const rnd = (a, b) => a + Math.random() * (b - a);
  const ri = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
  /* ---------- real ages (birth dates from Liquipedia player pages, js/births.js) ---------- */
  const SNAP = { y: 2026, m: 11, d: 18 }; // ages are as of the 2027 season start (data snapshot)
  function bornOf(name, country) { const B = global.RL_BIRTHS || {}; return B[name + '|' + (country || '')] || null; }
  function ageFromBorn(born) {
    const [y, m, d] = born.split('-').map((x) => parseInt(x, 10));
    if (!y) return null;
    if (!m) return SNAP.y - y; // year only: best estimate
    return SNAP.y - y - (m > SNAP.m || (m === SNAP.m && (d || 1) > SNAP.d) ? 1 : 0);
  }
  /** "22" for real or generated players, "~22" when the age is an estimate (no birth date on Liquipedia) */
  const ageLabel = (p) => (p.ageKnown === false ? '~' : '') + p.age;
  const money = (n) => (n < 0 ? '-' : '') + '$' + (Math.abs(n) >= 1e6 ? (Math.abs(n) / 1e6).toFixed(2) + 'M' : Math.abs(n) >= 1000 ? Math.round(Math.abs(n) / 1000) + 'k' : Math.round(Math.abs(n)));
  const salaryFor = (r) => Math.max(5000, Math.round((Math.pow(Math.max(0, r - 55), 2) * 60) / 1000) * 1000);
  function valueFor(p) {
    const ageF = p.age <= 20 ? 1.35 : p.age <= 23 ? 1.15 : p.age <= 26 ? 1 : p.age <= 28 ? 0.8 : 0.55;
    const base = 9000 * Math.exp(0.14 * (p.rating - 60)); // ~$75k at 75, ~$300k at 85, ~$1M+ at 94
    const formF = 1 + clamp(p.form || 0, -5, 5) * 0.03; // hot players cost more
    return Math.max(2000, Math.round(((base * ageF + Math.max(0, p.pot - p.rating) * 6000) * formF) / 1000) * 1000);
  }

  /* ---------------- dynamic ratings: form and performances ----------------
     After every event each player's showing (score per game against what their rating predicts, plus how their team
     placed against its seeding) feeds their form (-5..+5). Form lifts or drops their match-day rating by up to 2.5;
     a run of strong or weak events moves the real rating, one point at a time. */
  const formBoost = (p) => Math.round((p.form || 0) * 5) / 10;
  const liveRating = (p) => clamp(Math.round(p.rating + formBoost(p)), 45, 99);
  function formState(p) {
    const f = p.form || 0;
    return f >= 3 ? ['On fire', 'fire', '🔥'] : f >= 1.2 ? ['In form', 'up', '▲'] : f <= -3 ? ['Slumping', 'cold', '❄'] : f <= -1.2 ? ['Out of form', 'down', '▼'] : ['Steady', 'flat', '•'];
  }
  const formTitle = (p) => { const f = p.form || 0; return `Form ${f > 0 ? '+' : ''}${f.toFixed(1)} · match-day rating ${liveRating(p)}`; };
  function formChip(p) { const [l, c, i] = formState(p); return `<span class="fm fm-${c}" title="${formTitle(p)}"><i aria-hidden="true">${i}</i>${l}</span>`; }
  /** a small arrow next to a rating when a player is clearly in or out of form */
  function formDot(p) { const [l, c, i] = formState(p); return c === 'flat' ? '' : `<i class="fm-dot fm-${c}" title="${l} · ${formTitle(p)}" aria-label="${l}">${i}</i>`; }
  /** rating change since the season started */
  function seasonTrend(p) { const d = p.rating - (p.rs != null ? p.rs : p.rating); return d ? `<span class="rt ${d > 0 ? 'up' : 'down'}" title="${d > 0 ? '+' : ''}${d} this season (started at ${p.rs})">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</span>` : ''; }
  /** last events: rating line with form colours */
  function ratingHistory(p) {
    const h = (p.rh || []).slice(-10); if (h.length < 2) return '';
    const lo = Math.min(...h.map((x) => x.r)) - 1, hi = Math.max(...h.map((x) => x.r)) + 1, W = 220, H = 46;
    const X = (i) => 6 + (i * (W - 12)) / (h.length - 1), Y = (r) => H - 6 - ((r - lo) / Math.max(1, hi - lo)) * (H - 14);
    const line = h.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(x.r).toFixed(1)}`).join('');
    const dots = h.map((x, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(x.r).toFixed(1)}" r="3.2" class="rh-${x.f >= 1.2 ? 'up' : x.f <= -1.2 ? 'down' : 'flat'}"><title>${esc(x.e)}: ${x.r} (form ${x.f > 0 ? '+' : ''}${x.f})</title></circle>`).join('');
    return `<div class="rh"><small>Rating over the last ${h.length} events</small><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Rating history: ${h.map((x) => x.r).join(', ')}"><path d="${line}" fill="none"/>${dots}</svg><span class="rh-ends"><span>${h[0].r}</span><span>${h[h.length - 1].r}</span></span></div>`;
  }
  /** Update form and ratings from one finished event. */
  function ratePerformances(T, list, title) {
    const rows = [];
    Object.values(T.stats || {}).forEach((s) => {
      if (!s || !s.name || !s.gp || !C.teams[s.team]) return;
      const pid = C.teams[s.team].roster.find((x) => C.players[x] && C.players[x].name === s.name);
      if (pid) rows.push({ p: C.players[pid], spg: s.score / s.gp, gp: s.gp, team: s.team });
    });
    if (rows.length < 6) return;
    const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, sd = (a, m) => Math.sqrt(avg(a.map((x) => (x - m) * (x - m)))) || 1;
    const sp = rows.map((r) => r.spg), rt = rows.map((r) => r.p.rating), ms = avg(sp), ss = sd(sp, ms), mr = avg(rt), sr = sd(rt, mr);
    const seed = {}, place = {};
    list.slice().sort((a, b) => ovr(b.id) - ovr(a.id)).forEach((x, i) => (seed[x.id] = i + 1));
    list.forEach((x) => (place[x.id] = x.place));
    const n = list.length, mine = [], played = new Set();
    rows.forEach((r) => {
      const p = r.p; played.add(p.id);
      if (p.rs == null) p.rs = p.rating;
      const z = (r.spg - ms) / ss, expZ = 0.6 * (p.rating - mr) / sr;
      const tp = seed[r.team] && place[r.team] ? clamp(((seed[r.team] - place[r.team]) / Math.max(4, n)) * 2, -1, 1) : 0;
      const perf = clamp(0.7 * (z - expZ) + 0.8 * tp, -2.5, 2.5) * Math.min(1, r.gp / 5);
      p.form = Math.round(clamp((p.form || 0) * 0.55 + perf * 1.4, -5, 5) * 10) / 10;
      p.rAcc = (p.rAcc || 0) + perf * 0.45;
      const was = p.rating;
      while (p.rAcc >= 1 && p.rating < 99) { p.rating++; p.rAcc -= 1; }
      while (p.rAcc <= -1 && p.rating > 45) { p.rating--; p.rAcc += 1; }
      p.rAcc = Math.round(clamp(p.rAcc, -0.99, 0.99) * 100) / 100;
      if (p.rating > p.pot) p.pot = p.rating;
      (p.rh = p.rh || []).push({ e: title, r: p.rating, f: p.form }); if (p.rh.length > 14) p.rh.shift();
      if (p.team === C.user && (p.rating !== was || Math.abs(p.form) >= 3)) mine.push({ p, was });
    });
    // squad players who sat the event out cool off
    list.forEach((x) => { const t = C.teams[x.id]; if (t) t.roster.forEach((pid) => { const p = C.players[pid]; if (p && !played.has(pid) && p.form) p.form = Math.round(p.form * 7) / 10; }); });
    if (mine.length && !V()) news('info', `<b>Ratings after the ${esc(title)}:</b> ${mine.map(({ p, was }) => `${esc(p.name)} ${p.rating > was ? `<span class="rt up">▲ ${was} → ${p.rating}</span>` : p.rating < was ? `<span class="rt down">▼ ${was} → ${p.rating}</span>` : p.rating} (${formState(p)[0].toLowerCase()})`).join(', ')}.`);
    bump();
  }

  /* ---------------- persistence ---------------- */
  function load() { loadSlots(); try { const raw = localStorage.getItem(KEY); C = raw ? JSON.parse(raw) : null; } catch (e) { C = null; } fixAges(); fixEconomy(); fixHosts(); fixSchedule(); fixScheduleEwc(); fixScheduleNations(); fixScheduleKickoff(); fixScheduleCups(); fixScheduleFeer(); fixScheduleLcq(); if (C && !C.academyV1) { fixAcademy(); save(); } registerGenLogos(); if (C) { calSync(); if (fixOrphans()) save(); if (fixRoll()) save(); if (fixSolo()) { soloMarket(); save(); } } bump(); if (C && global.RLCareerX) { const fresh = !C.x; C.x = C.x || {}; global.RLCareerX.migrate(); if (fresh) save(); } if (C) { try { slots.list[slots.active] = Object.assign(slotMeta(), { at: (slots.list[slots.active] || {}).at || Date.now() }); saveSlots(); } catch (e) { /* meta is best effort */ } } }
  /** Saves from before the 1v1/2v2 Championships: Worlds and the review moved four steps later. */
  function fixSchedule() {
    if (!C || C.schedV2) return;
    if (C.step >= 10) {
      C.step += 4;
      const T = api && api.state && api.state.T;
      if (T && T.career && T.career.season === C.season && T.career.step >= 10) T.career.step += 4;
    }
    C.schedV2 = true; save();
  }
  /** Saves from before the Esports World Cup: Worlds Week and the review moved one step later. */
  function fixScheduleEwc() {
    if (!C || C.schedV3) return;
    if (C.step >= 12) {
      C.step += 1;
      const T = api && api.state && api.state.T;
      if (T && T.career && T.career.season === C.season && T.career.step >= 12) T.career.step += 1;
    }
    C.schedV3 = true; save();
  }
  /** Saves from before the national-team events: the season review moved two steps later. */
  function fixScheduleNations() {
    if (!C || C.schedV4) return;
    if (C.step >= 16) {
      C.step += 2;
      const T = api && api.state && api.state.T;
      if (T && T.career && T.career.season === C.season && T.career.step >= 16) T.career.step += 2;
    }
    C.schedV4 = true; save();
  }
  /** Saves from before the Kick-Off: every step after the pre-season window moved one step later. */
  function fixScheduleKickoff() {
    if (!C || C.schedV5) return;
    if (C.step >= 1) {
      C.step += 1;
      const T = api && api.state && api.state.T;
      if (T && T.career && T.career.season === C.season && T.career.step >= 1) T.career.step += 1;
    }
    C.schedV5 = true; save();
  }
  /** Saves from before the off-season cups: every step after Worlds moved one step later. */
  function fixScheduleCups() {
    if (!C || C.schedV6) return;
    const at = SCHED_V7.filter((x) => !FEER_KEYS.includes(x.key)).findIndex((x) => x.key === 'cups');
    if (C.step >= at) {
      C.step += 1;
      const T = api && api.state && api.state.T;
      if (T && T.career && T.career.season === C.season && T.career.step >= at) T.career.step += 1;
    }
    C.schedV6 = true; save();
  }
  /** The RLCS calendar before the Last Chance Qualifier (older migrations count steps on this one). */
  const SCHED_V7 = SCHEDULE.filter((x) => x.key !== 'lcq');
  /** Saves from before the Last Chance Qualifier: every step from Worlds Week on moved one step later. */
  function fixScheduleLcq() {
    if (!C || C.schedV8) return;
    if (!C.sched) {
      const at = SCHED_V7.findIndex((x) => x.key === 'wd1');
      const T = api && api.state && api.state.T;
      if (T && T.career && T.career.season === C.season && T.career.step >= at && T.career.step === C.step) T.career.step += 1;
      if (C.step >= at) C.step += 1;
    }
    C.schedV8 = true; save();
  }
  /** Saves from before Feer's 1v1 events: the steps keep their meaning, the two Feer steps slot in between. */
  const FEER_KEYS = ['fs1', 'fs2'];
  function fixScheduleFeer() {
    if (!C || C.schedV7) return;
    const old = SCHED_V7.filter((x) => !FEER_KEYS.includes(x.key)), to = (i) => (old[i] ? SCHED_V7.indexOf(old[i]) : i + 2);
    const T = api && api.state && api.state.T;
    if (T && T.career && T.career.season === C.season && T.career.step === C.step) T.career.step = to(T.career.step);
    C.step = to(C.step);
    C.schedV7 = true; save();
  }
  function fixHosts() {
    if (!C || C.hostsV2) return;
    C.hosts = C.hosts || {};
    C.hosts[C.season] = { m1: CITIES[(C.season * 2) % OLD_MAJOR_N], m2: CITIES[(C.season * 2 + 1) % OLD_MAJOR_N], w: WORLDS_CITIES[C.season % OLD_WORLDS_N] };
    C.usedHosts = [C.hosts[C.season].m1, C.hosts[C.season].m2];
    C.hostsV2 = true; save();
  }
  /** Saves from before club tiers: give every club its tier and rebalance budgets (the user keeps at most 1.5x their tier's start). */
  function fixEconomy() {
    if (!C || C.econV2) return;
    const lib = {}; (api.libraryTeams() || []).forEach((t) => (lib['c:' + t.id] = t));
    Object.values(C.teams).forEach((t) => {
      const L = lib[t.id]; const str = L ? E.teamStrength(L) : 75;
      t.tier = orgTier(t.name, !!(L && L.partner), str);
      const sb = startBudget(t.tier, str);
      t.budget = t.id === C.user ? Math.min(t.budget, Math.round(sb * 1.5 / 1000) * 1000) : sb;
    });
    C.econV2 = true; C.rep = 0;
    news('career', `Club finances were rebalanced: <b>${esc(userTeam().name)}</b> is ${aTier(tierOf(C.user))} organisation. Sponsorship now depends on club size, and the org keeps ${PRIZE_SHARE * 100}% of prize money.`);
    save();
  }
  /** Older saves used generated ages: replace them with real ones, rolled forward by the seasons already played. */
  function fixAges() {
    if (!C || C.agesV2) return;
    const lib = new Set((((global.RL_DATA || {}).teams) || []).concat(((global.RL_DATA27 || {}).teams) || []).flatMap((t) => t.players.map((p) => p.name + '|' + (p.country || ''))));
    Object.values(C.players).forEach((p) => {
      const born = bornOf(p.name, p.country);
      const a = born ? ageFromBorn(born) : null;
      if (a != null) { p.age = a + (C.season - 2027); p.born = born; p.ageKnown = true; }
      else if (lib.has(p.name + '|' + (p.country || ''))) p.ageKnown = false;
    });
    C.agesV2 = true;
    save();
  }
  let saveWarned = false;
  function save() {
    try { if (C) { try { slots.list[slots.active] = slotMeta(); } catch (e) { /* meta is best effort */ } } else delete slots.list[slots.active]; saveSlots(); } catch (e) { /* ignore */ }
    try { if (C) localStorage.setItem(KEY, JSON.stringify(C)); else localStorage.removeItem(KEY); } catch (e) { if (!saveWarned && api && api.toast) { saveWarned = true; setTimeout(() => api.toast('Your career could not be saved (browser storage is full or blocked). Back up from Settings.'), 0); } } }
  function bump() { cacheVer++; teamCache = {}; }

  /* ---------------- teams & players ---------------- */
  /* 1v1 / 2v2 entrants: "c:~1:<pid>" is one player, "c:~2:<pid>.<pid>" a duo (both from the same club). */
  const isSide = (id) => typeof id === 'string' && id.startsWith('c:~');
  const sidePids = (id) => id.slice(5).split('.');
  const sideClub = (id) => { const p = C.players[sidePids(id)[0]]; return p ? p.team || p.soloClub || null : null; };
  /** every club behind a 1v1/2v2 entrant (a 2v2 duo can pair players from two clubs) */
  const sideClubs = (id) => Array.from(new Set(sidePids(id).map((pid) => C.players[pid]).filter(Boolean).map((p) => p.team || p.soloClub).filter(Boolean)));
  const sideHas = (id, cid) => isSide(id) && sideClubs(id).includes(cid);
  function sideObj(id) {
    if (teamCache[id]) return teamCache[id];
    const ps = sidePids(id).map((pid) => C.players[pid]).filter(Boolean);
    if (!ps.length) return null;
    const clubs = sideClubs(id).map((cid) => C.teams[cid]).filter(Boolean), mixed = clubs.length > 1;
    const club = mixed ? null : clubs[0] || null;
    const obj = { id, side: +id[3], mixed, logoKey: club ? club.logoKey || club.name : undefined, name: ps.map((p) => p.name).join(' & '), tag: club ? club.tag : mixed ? ps.map((p) => p.name[0]).join('').toUpperCase() : ps[0].name.slice(0, 4).toUpperCase(), region: club ? club.region : mixed ? clubs[0].region : ps[0].region, color: club ? club.color : mixed ? clubs[0].color : '#556', club: club ? club.name : mixed ? clubs.map((t) => t.tag || t.name).join(' / ') : 'Free agent',
      players: ps.map((p) => Object.assign({ name: p.name, country: p.country, flag: p.flag, rating: clamp(Math.round(E.modeRating(p, +id[3]) + formBoost(p)), 45, 99), r3: p.rating, pid: p.id }, statBits(p))), career: true };
    obj.ovr = Math.round(E.teamStrength(obj));
    teamCache[id] = obj;
    return obj;
  }
  const entName = (id) => (C.teams[id] ? C.teams[id].tag || C.teams[id].name : isSide(id) && sideObj(id) ? sideObj(id).name : '?');
  /* National teams: "c:~n:<country>" — the country's three best active players. */
  const isNation = (id) => typeof id === 'string' && id.startsWith('c:~n:');
  const nationPlayers = (country) => Object.values(C.players).filter((p) => p.country === country && !p.retired && p.team).sort((a, b) => b.rating - a.rating).slice(0, 3);
  function nationObj(id) {
    if (teamCache[id]) return teamCache[id];
    const country = id.slice(5), ps = nationPlayers(country);
    if (!ps.length) return null;
    const flag = ps[0].flag || (global.RL_DATA.flagFor ? global.RL_DATA.flagFor(country) : '') || '';
    const obj = { id, nation: true, name: country, tag: flag || country.slice(0, 3).toUpperCase(), color: NATION_COL[country] || '#' + Math.floor(hash(country) * 0xffffff).toString(16).padStart(6, '0'), region: ps[0].region || C.teams[ps[0].team].region, club: ps.map((p) => p.name).join(' · '),
      players: ps.map((p) => Object.assign({ name: p.name, country: p.country, flag: p.flag, rating: liveRating(p), base: p.rating, pid: p.id }, statBits(p))), career: true };
    while (obj.players.length < 3) obj.players.push({ name: 'Stand-in ' + (obj.players.length + 1), rating: 60, flag });
    obj.ovr = Math.round(E.teamStrength(obj));
    teamCache[id] = obj;
    return obj;
  }
  function teamObj(cid) {
    if (C && C.nl && global.RLRoots && global.RLRoots.isId(cid)) return global.RLRoots.teamObj(cid);
    if (C && isNation(cid)) return nationObj(cid);
    if (C && isSide(cid)) return sideObj(cid);
    if (!C || !C.teams[cid]) return null;
    if (teamCache[cid]) return teamCache[cid];
    const t = C.teams[cid];
    const players = t.roster.map((pid) => C.players[pid]).filter(Boolean).map((p) => Object.assign({ name: p.name, country: p.country, flag: p.flag, rating: liveRating(p), base: p.rating, pid: p.id }, statBits(p)));
    while (players.length < 3) players.push({ name: 'Stand-in ' + (players.length + 1), rating: 55, flag: '' });
    const obj = { id: cid, name: t.name, tag: t.tag, region: t.region, color: t.color, logoKey: t.logoKey, players, career: true };
    obj.ovr = Math.round(E.teamStrength(obj));
    teamCache[cid] = obj;
    return obj;
  }
  const ovr = (cid) => (teamObj(cid) ? teamObj(cid).ovr : 0);
  /** What makes a player's stats (js/stats.js) besides name and rating. */
  const statBits = (p) => { const o = { age: p.age }; if (p.ps) o.ps = p.ps; if (p.st) o.st = p.st; if (p.cat) { o.cat = p.cat; o.live = true; } return o; };
  const statAttr = (p, sub) => global.RLStats.attr(p, { sub, pid: p.cat ? undefined : p.id });
  const userTeam = () => C.teams[C.user];
  /** Neutral viewer: a career with no club of your own. You follow one region for the Opens and standings. */
  const V = () => !!(C && C.viewer);
  const homeReg = () => (V() ? C.vreg || 'EU' : userTeam().region);
  const regionTeams = (reg) => Object.keys(C.teams).filter((id) => C.teams[id].region === reg);
  const step = () => SCH()[C.step];
  const isWindow = () => step().type === 'window';

  /* ---------- gamer tags ----------
     Several styles, like real scene names: plain words ("Frost"), compounds ("NightOwl"), words with numbers
     or a trailing dot ("nova7", "kaze."), clipped first names from the player's culture ("Raysn", "Haru"),
     and the old syllable style. Names used in earlier careers on this device are avoided for a while. */
  const TAG_WORDS = ('frost blaze nova comet echo pixel vortex drift zephyr ember onyx rogue viper falcon raven lynx fox wolf otter panda koala mango cobalt neon atlas orbit lunar solar storm thunder rain mist ash cinder spark flare glitch byte cipher vector quantum prism nimbus aero turbo nitro jet rocket boost apex zenith pulse rift shade ghost spectre phantom wraith ronin samurai ninja kaiju titan golem goblin sprite pixie jinx hex rune myth fable saga quest hero vandal bandit outlaw maverick rebel wildcard joker ace king duke baron knight squire rook pawn bishop crown jewel ruby jade amber opal pearl topaz flint granite basalt quartz cactus maple cedar willow aspen birch pine oak ivy fern lotus orchid tulip daisy clover sage basil pepper ginger cocoa mocha latte espresso waffle pancake noodle ramen sushi taco nacho churro biscuit cookie muffin donut pretzel bagel crumb toast jelly honey sugar caramel candy mint lemon lime cherry berry plum peach melon kiwi papaya coconut banana apple acorn pebble boulder canyon summit ridge valley delta tundra savanna dune oasis harbor anchor compass sextant voyager drifter nomad pilgrim ranger scout sniper archer lancer gunner pilot captain major sergeant cadet rookie veteran legend icon idol oracle prophet wizard warlock druid shaman monk sensei master chef baker tailor smith miner digger skater surfer gamer glider rider racer runner sprinter jumper diver swimmer climber hunter keeper striker winger sweeper anchor pivot hook spin twist flip loop dash zoom zap bolt volt watt ohm amp lumen photon proton neutron atom ion mercury venus mars jupiter saturn neptune pluto vega sirius rigel orion draco hydra cetus lyra nyx eos helios kronos ares hermes apollo athena loki odin thor freya fenrir yeti sasquatch kraken siren selkie banshee pixel').split(' ');
  const TAG_PRE = ['x', 'mr', 'lil', 'its', 'not', 'dr', 'sir', 'el', 'le', 'yo', 'just'];
  const TAG_SUF = ['y', 'ie', 'z', 'zz', 'x', 'o', 'io', 'ey', 'ix'];
  const FIRST = {
    fr: 'lucas hugo theo nathan enzo louis jules gabriel arthur leo raphael noah adam maxime antoine baptiste quentin clement mathis romain axel kylian yanis bastien florian'.split(' '),
    es: 'pablo hugo alvaro diego mario javier sergio adrian daniel marcos ivan raul alejandro carlos jorge ruben iker unai pol nil oriol'.split(' '),
    de: 'lukas finn jonas leon felix paul niklas tim jan moritz max tobias lennard malte timo fabian kai nils ole'.split(' '),
    en: 'jack harry oliver charlie george alfie archie freddie jake liam connor callum kieran ryan owen ethan josh ben sam tom alex'.split(' '),
    nl: 'daan sem bram luuk jesse milan thijs ruben stijn niels joep gijs koen wout'.split(' '),
    nordic: 'emil oskar elias william liam axel isak magnus sindre jonas viktor anton rasmus mikkel'.split(' '),
    pl: 'jakub kacper szymon filip mateusz bartek wiktor igor oskar dawid kamil'.split(' '),
    it: 'leonardo francesco lorenzo mattia tommaso riccardo edoardo giulio pietro marco'.split(' '),
    pt: 'joao rodrigo tiago diogo goncalo duarte afonso tomas martim rafael'.split(' '),
    us: 'jayden mason logan ethan aiden caleb hunter tyler austin brandon colton chase blake dylan landon carter bryce gavin trevor'.split(' '),
    mx: 'santiago mateo emiliano diego leonardo sebastian rodrigo alonso emilio angel'.split(' '),
    br: 'gabriel arthur davi bernardo heitor theo miguel enzo pedro joao lucas guilherme rafael vinicius caio thiago felipe matheus kaique'.split(' '),
    ar: 'mateo benjamin bautista thiago santino joaquin lautaro tomas valentin franco agustin nicolas'.split(' '),
    arab: 'faisal rayan abdullah omar khalid saud nawaf turki yazeed fahad hamad salman majed ziad yousef karim anas bader meshal amir'.split(' '),
    maghreb: 'yassine amine mehdi ayoub hamza ilyas anas karim nassim walid sofiane'.split(' '),
    jp: 'haruto sota yuto riku hinata kaito ren minato yuma hayato kenta daiki takumi ryo shun'.split(' '),
    kr: 'minjun seojun doyun jiho junwoo hyunwoo jihun taeyang seungmin dohyun'.split(' '),
    sea: 'arif farhan danish haziq nattapong kittisak somchai minh khoa duc rizky bayu andre paolo marco'.split(' '),
    cn: 'hao yu jun wei ming lei kai chen bo tian'.split(' '),
    oce: 'cooper hudson lachlan jack riley mitchell harrison flynn beau archer tane nikau'.split(' '),
    ssa: 'thabo sipho lwazi kagiso tumelo neo musa jabu kwame tendai chinedu tunde themba'.split(' '),
  };
  const CULTURE = { France: 'fr', Belgium: 'fr', Switzerland: 'fr', Spain: 'es', England: 'en', Scotland: 'en', Wales: 'en', Ireland: 'en', Germany: 'de', Austria: 'de', Netherlands: 'nl', Denmark: 'nordic', Sweden: 'nordic', Norway: 'nordic', Finland: 'nordic', Estonia: 'nordic', Poland: 'pl', Czechia: 'pl', Slovakia: 'pl', Ukraine: 'pl', Lithuania: 'pl', Italy: 'it', Portugal: 'pt', 'United States': 'us', Canada: 'us', 'Puerto Rico': 'mx', Mexico: 'mx', 'Costa Rica': 'mx', Guatemala: 'mx', Brazil: 'br', Argentina: 'ar', Chile: 'ar', Uruguay: 'ar', Peru: 'ar', Colombia: 'ar', Paraguay: 'ar', Ecuador: 'ar', Bolivia: 'ar', Venezuela: 'ar', Morocco: 'maghreb', Algeria: 'maghreb', Tunisia: 'maghreb', Japan: 'jp', 'South Korea': 'kr', China: 'cn', Taiwan: 'cn', 'Hong Kong': 'cn', Australia: 'oce', 'New Zealand': 'oce', Fiji: 'oce' };
  const cultureOf = (country, region) => CULTURE[country] || { MENA: 'arab', APAC: 'sea', SSA: 'ssa', EU: 'en', NA: 'us', SAM: 'br', OCE: 'oce' }[region] || 'en';
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  /** Clip a first name the way players do: "Raphael" → "Raph", "Rayan" → "Raysn"-style twists, doubled letters, "-y" endings. */
  function clipName(n) {
    const r = Math.random();
    if (r < 0.3) return n.slice(0, ri(3, Math.max(3, Math.min(5, n.length))));
    if (r < 0.5) return n.slice(0, ri(3, 4)) + pick(['y', 'z', 'x', 'o', 'ie', 'i']);
    if (r < 0.65) return n.replace(/[aeiou](?=[^aeiou]*$)/, '') || n;
    if (r < 0.8) return n.split('').reverse().join('').slice(0, ri(3, 6));
    return n;
  }
  /** keep letters (accents too), digits and the few symbols real tags use: . _ - µ and single spaces */
  const cleanTag = (n) => String(n).replace(/[^\p{L}\p{N}._\- µ]/gu, '').replace(/\s+/g, ' ').replace(/^[\s._-]+|[\s_-]+$/g, '');
  function styleCase(n) {
    const r = Math.random();
    if (/[^\x00-\x7f]|[\s_-]|^xX|Xx$|[A-Z]{2,}$/.test(n) && r < 0.75) return n; // accents, spaces, joins, xXwrapsXx and roman numerals keep their look
    if (/[a-z][A-Z]/.test(n) && r < 0.5) return n; // keep camel case sometimes: IceFox, lilMango
    if (r < 0.45) return n.toLowerCase();
    if (r < 0.95 || n.length > 5) return cap(n.toLowerCase());
    return n.toUpperCase();
  }
  const shortWord = () => { let w; do { w = pick(TAG_WORDS); } while (w.length > 5); return w; };
  function rawTag(country, region) {
    if (global.RLPlayerName) { const c = cultureOf(country, region); return global.RLPlayerName.raw(c, FIRST[c], region); } // (js/playernames.js: a finished tag, case and all)
    const r = Math.random();
    if (r < 0.3) return cap(pick(TAG_WORDS)); // Frost
    if (r < 0.36) return cap(shortWord()) + cap(shortWord()); // short compounds: IceFox
    if (r < 0.48) return (Math.random() < 0.5 ? shortWord() : pick(TAG_WORDS)) + (Math.random() < 0.55 ? ri(1, 99) : pick(TAG_SUF)); // nova7 / frosty
    if (r < 0.52) return pick(TAG_PRE) + cap(shortWord()); // xFrost, lilNova
    if (r < 0.85) return clipName(pick(FIRST[cultureOf(country, region)])); // clipped first name
    return pick(SYL1) + pick(SYL2) + pick(SYL3); // syllable style
  }
  let usedNames = null;
  const USED_KEY = 'rlsim.usedNames';
  function usedSet() {
    if (usedNames) return usedNames;
    try { usedNames = new Set(JSON.parse(localStorage.getItem(USED_KEY) || '[]')); } catch (e) { usedNames = new Set(); }
    return usedNames;
  }
  function rememberName(n) {
    const u = usedSet(); u.add(n.toLowerCase());
    if (u.size % 25 === 0 || u.size < 25) { try { localStorage.setItem(USED_KEY, JSON.stringify(Array.from(u).slice(-5000))); } catch (e) { /* storage full */ } }
  }
  function newName(country, region) {
    const bare = (x) => x.toLowerCase().replace(/[.\s_-]+/g, ''), taken = new Set(Object.values(C.players).map((p) => bare(p.name))); // ("nova" and "nova." are one name)
    const used = usedSet();
    for (let i = 0; i < 80; i++) {
      let n = global.RLPlayerName ? cleanTag(rawTag(country, region)) : cleanTag(styleCase(rawTag(country, region)));
      if (!global.RLPlayerName && Math.random() < 0.05 && !/[.\s_-]/.test(n)) n += '.';
      if (n.length < 3 || n.length > 12) continue;
      const k = n.toLowerCase();
      if (taken.has(bare(n)) || (i < 60 && used.has(k))) continue; // a fresh name, also across this device's earlier careers
      rememberName(n);
      return n;
    }
    return 'Rookie' + ri(100, 999);
  }
  /** Development curve: early bloomers peak young and fade sooner, late bloomers keep growing into their mid-20s. */
  const pickCurve = () => { const r = Math.random(); return r < 0.22 ? 'early' : r < 0.78 ? 'normal' : 'late'; };
  function addPlayer(p) {
    const id = 'p' + (C.nextPid++);
    const full = Object.assign({ id, team: null, contract: ri(1, 3), stats: { gp: 0, g: 0, a: 0, sv: 0, score: 0 }, form: 0 }, p);
    full.salary = full.salary || salaryFor(full.rating);
    C.players[id] = full;
    return id;
  }
  function makeRookie(region) {
    const country = pick(ROOKIE_COUNTRIES[region]);
    const age = ri(16, 20);
    const rating = ri(58, 74);
    return addPlayer({ name: newName(country, region), country, flag: global.RL_DATA.flagFor(country), region, age, rating, pot: clamp(rating + ri(6, 22), rating, 97), curve: pickCurve() });
  }

  /* ---------------- youth academies ----------------
     Clubs from Established up run an academy (you always have one). Prospects join at 15–16, develop
     faster than normal players and graduate at 18–19. A talent balance keeps the number of stars steady:
     each season it compares current and upcoming stars with the 2027 level and adds more "wonderkids"
     to the intake when the pipeline runs low, so the top level never thins out over a long career. */
  const AC_COST = [0, 0, 60000, 130000, 240000, 380000]; // cost to reach each level
  const AC_UPKEEP = 6000; // per level, per season
  const acTier = (cid) => (cid === C.user ? C.acLevel || 1 : Math.max(1, tierOf(cid) - 1)); // AI: Established 2, Major 3, Elite 4
  const acCap = (cid) => (cid === C.user ? 2 + Math.floor((C.acLevel || 1) / 2) : tierOf(cid) >= 4 ? 3 : 2);
  /** Each career rolls how good every academy is, so different clubs produce the stars in each save. */
  const acRep = (cid) => { C.acRep = C.acRep || {}; if (C.acRep[cid] == null) C.acRep[cid] = Math.round(rnd(0.45, 1.8) * 100) / 100; return C.acRep[cid]; };
  const hasAcademy = (cid) => cid === C.user || tierOf(cid) >= 3;
  /** The star count of the real 2027 scene, used as the long-run target. */
  function talentOf(lib) {
    const r = []; (lib || []).forEach((t) => t.players.slice(0, 4).forEach((p) => r.push(p.rating)));
    return { n90: r.filter((x) => x >= 90).length, n88: r.filter((x) => x >= 88).length, n85: r.filter((x) => x >= 85).length };
  }
  function talentBase() { return C && C.talent0 ? C.talent0 : talentOf(api.libraryTeams()); }
  function makeProspect(cid, elite) {
    const reg = C.teams[cid] ? C.teams[cid].region : cid;
    const country = pick(ROOKIE_COUNTRIES[reg]);
    const q = C.teams[cid] ? acTier(cid) : 2;
    const pot = elite ? ri(89, 97) : clamp(ri(70, 80 + q * 2) + (Math.random() < 0.05 ? ri(4, 8) : 0), 68, 93); // the odd hidden gem
    const rating = elite ? ri(64, 75) : ri(54, 64 + q);
    const id = addPlayer({ name: newName(country, reg), curve: pickCurve(), country, flag: global.RL_DATA.flagFor(country), region: reg, age: ri(15, 16), rating, pot, contract: 0, salary: 0, academy: C.teams[cid] ? cid : null, wonder: elite || undefined, intake: C.season });
    if (C.teams[cid]) (C.academy[cid] = C.academy[cid] || []).push(id);
    return id;
  }
  function leaveAcademy(pid) {
    const p = C.players[pid]; if (!p || !p.academy) return;
    if (C.academy[p.academy]) C.academy[p.academy] = C.academy[p.academy].filter((x) => x !== pid);
    p.academy = null;
  }
  /** Stars now (older ones count less) and the pipeline of likely future stars aged 21 or under. */
  function talentSupply() {
    let now = 0, pipe = 0;
    Object.values(C.players).forEach((p) => {
      if (!(p.team || p.academy || C.fa.includes(p.id))) return;
      if (p.rating >= 88) now += p.age <= 26 ? 1 : p.age <= 28 ? 0.6 : 0.25;
      else if (p.age <= 21 && (p.wonder || (p.rating >= 80 && p.pot >= 90))) pipe += 1;
    });
    return { now, pipe };
  }
  /** Season end: academy development, graduations, then the new intake. */
  function academySeason(lines) {
    C.academy = C.academy || {};
    // extra development for academy players (on top of the normal growth)
    Object.keys(C.academy).forEach((cid) => (C.academy[cid] || []).forEach((pid) => {
      const p = C.players[pid]; if (!p) return;
      const d = rnd(1.5, 3.5) + (acTier(cid) - 2) * 0.5 + (cid === C.user ? 0 : (acRep(cid) - 1) * 0.8);
      p.rating = clamp(Math.round(Math.min(p.pot, p.rating + d)), 45, 99);
    }));
    // graduations
    Object.keys(C.academy).forEach((cid) => {
      if (!C.teams[cid]) { delete C.academy[cid]; return; }
      (C.academy[cid] || []).slice().forEach((pid) => {
        const p = C.players[pid]; if (!p) { leaveAcademy(pid); return; }
        if (cid === C.user) {
          if (p.age >= 19) { leaveAcademy(pid); C.fa.push(pid); lines.push(`${esc(p.name)} (${p.rating}) left your academy as a free agent.`); news('academy', `<b>${esc(p.name)}</b> (${p.rating}) leaves the ${esc(C.teams[cid].name)} academy without a pro contract.`); }
          return;
        }
        if (p.age < 18 && p.rating < 82) return;
        const tm = C.teams[cid];
        const weakest = tm.roster.map((id) => C.players[id]).sort((a, b) => a.rating - b.rating)[0];
        if (tm.roster.length < 4 && p.rating >= 72 || weakest && p.rating >= weakest.rating + 1) {
          leaveAcademy(pid);
          if (tm.roster.length >= 4 && weakest) { removeFromTeam(weakest.id); C.fa.push(weakest.id); }
          joinTeam(pid, cid, salaryFor(p.rating), ri(2, 3));
          if (p.rating >= 80 || p.wonder) news('academy', `${p.wonder ? '<span class="tag-hot">Wonderkid</span> ' : ''}<b>${esc(p.name)}</b> (${p.rating}, age ${p.age}) graduates from the academy into the <b>${esc(tm.name)}</b> roster.`, { pid, to: cid });
        } else if (p.age >= 19) { leaveAcademy(pid); C.fa.push(pid); }
      });
    });
    // intake: fill every academy, plus extra wonderkids when the star pipeline runs low
    const base = C.base || (C.base = talentBase());
    const sup = talentSupply();
    // a steady flow (stars last about five or six seasons at the top), corrected for the pipeline and today's stars
    const elite = clamp(Math.round(base.n88 / 6 + (base.n88 * 0.8 - sup.pipe) * 0.3 + (base.n88 - sup.now) * 0.25), 2, 14);
    const clubs = Object.keys(C.teams).filter(hasAcademy);
    clubs.forEach((cid) => { while ((C.academy[cid] || []).length < acCap(cid)) makeProspect(cid, false); });
    const wonders = [];
    for (let i = 0; i < elite; i++) {
      // bigger academies find more of them; a quarter come through unattached and can be signed by anyone
      if (Math.random() < 0.25) { const id = makeProspect(pick(REGIONS), true); C.players[id].age = ri(16, 17); C.fa.push(id); wonders.push(C.players[id]); continue; }
      const w = clubs.map((cid) => (cid === C.user ? 1 + (C.acLevel || 1) * 0.8 : [0, 0, 0, 1, 2, 3.2][tierOf(cid)] * acRep(cid) * acRep(cid)));
      let x = Math.random() * w.reduce((a, b) => a + b, 0), k = 0;
      while (k < clubs.length - 1 && x > w[k]) { x -= w[k]; k++; }
      wonders.push(C.players[makeProspect(clubs[k], true)]);
    }
    const mine = wonders.filter((p) => p.academy === C.user);
    if (C.user) mine.forEach((p) => news('academy', `<span class="tag-hot">Wonderkid</span> Your academy signs <b>${esc(p.name)}</b> (${p.age}), scouts see a future star.`, { pid: p.id }));
    const free = wonders.filter((p) => !p.academy);
    if (free.length) news('academy', `${free.length === 1 ? 'An unattached wonderkid is' : free.length + ' unattached wonderkids are'} on the market: ${free.map((p) => `<b>${esc(p.name)}</b> (${p.age}, ${esc(p.region)})`).join(', ')}. Check the free agents.`, { pid: free[0].id });
    if (mine.length) lines.push(`Wonderkid intake: ${mine.map((p) => esc(p.name)).join(', ')}.`);
    C.ys = { elite, now: Math.round(sup.now), pipe: sup.pipe, target: base.n88 };
  }
  function fixAcademy() {
    if (!C || C.academyV1) return;
    C.academy = {}; C.base = talentBase();
    C.acLevel = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 3 }[tierOf(C.user)] || 1;
    Object.keys(C.teams).filter(hasAcademy).forEach((cid) => { for (let i = 0; i < acCap(cid); i++) { const id = makeProspect(cid, false); C.players[id].age = ri(15, 17); } });
    C.academyV1 = true;
  }
  /** Scouted potential: a range that narrows as your academy level rises. */
  function potRange(p) {
    const w = Math.max(0, 6 - (C.acLevel || 1)) * 2, lo = clamp(p.pot - Math.floor(w * hash(p.id + 'pr')), 50, 99);
    return w ? lo + '–' + Math.min(99, lo + w) : String(p.pot);
  }

  /* ---------------- custom worlds (js/world.js): a career with generated teams instead of the real rosters ---------------- */
  /** the world of the running career, or the one picked on the start screen */
  const worldId = () => (C ? C.world || null : api.state.ui.cworld && global.RLWorld && global.RLWorld.get(api.state.ui.cworld) ? api.state.ui.cworld : null);
  const libTeams = () => { const w = worldId(); return w && !C && global.RLWorld ? global.RLWorld.library(w) : api.libraryTeams(); };
  function worldCard() {
    const W = global.RLWorld; if (!W) return '';
    const w = worldId() && W.get(worldId());
    if (w) return `<div class="cs-viewer cs-world on"><span class="vw-eye" aria-hidden="true">🌍</span><div class="cs-viewer-t"><b>Custom world: ${esc(w.name)}</b><small>${w.real ? 'This career uses your own generated teams, with the real RLCS players dealt onto them (and generated players where they run out).' : 'This career uses your own generated teams and players instead of the real RLCS rosters.'}${worldAdv(w.id).scene ? ' Real organisations can still join and return along the way.' : ' The clubs stay the same: nobody joins or leaves.'}</small></div><div class="cs-viewer-r"><button class="btn" data-action="nav" data-v="world">${global.RLIcon ? global.RLIcon('edit') : ''} Edit world</button><button class="btn" data-action="career-world-off">Use the real RLCS rosters</button></div></div>`;
    const list = W.list.filter((x) => W.ready(W.get(x.id)));
    return `<div class="cs-viewer cs-world"><span class="vw-eye" aria-hidden="true">🌍</span><div class="cs-viewer-t"><b>Play in a custom world</b><small>A whole scene of generated teams in every region, every team and player customisable. Build one, then start any kind of career in it.</small></div><div class="cs-viewer-r">${list.length ? `<div class="seg">${list.slice(0, 4).map((x) => `<button data-action="career-world-on" data-v="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>` : ''}<button class="btn" data-action="nav" data-v="world">${list.length ? 'Manage worlds' : 'Create a world'} ${global.RLIcon ? global.RLIcon('right') : ''}</button></div></div>`;
  }

  /** Real-roster careers can use any season preset from the world editor (a custom world brings its own season instead). */
  const seasonPick = () => { const k = api.state.ui.cseason, W = global.RLWorld; return k && k !== 'rlcs' && W && W.presets && W.presets().some((p) => p.k === k && !p.std) ? k : null; };
  /* A career with the real rosters: after the club (or player, organisation, viewer) come two pages, the season format and the
   * advanced settings. A custom world has both in its editor, so there the career starts straight away. */
  const SETUP = ['Season format', 'Advanced settings'];
  /** Start button pressed: shows the two pages first and returns true; false when the career may start. who: { name, sub, badge, go } */
  function setupFirst(a, el, who) {
    const d = (el && el.dataset) || {}, ui = api.state.ui; if (worldId() || d.final) return false;
    ui.csStart = Object.assign({ a, id: d.id || '', v: d.v || '' }, who); ui.csStep = 0; api.render(); window.scrollTo({ top: 0 }); return true;
  }
  function renderSetup(app) {
    const ui = api.state.ui, S = ui.csStart, at = ui.csStep ? 1 : 0, W = global.RLWorld, I = (n) => (global.RLIcon ? global.RLIcon(n) : ''), cur = seasonPick() || 'rlcs', P = W && W.presets ? W.presets() : [], sel = P.find((p) => (p.std ? 'rlcs' : p.k) === cur), A = advGet(), ch = advChanged(A);
    const facts = (p) => `${p.leagues ? p.leagues + ' League Play · ' : ''}${p.opens} Opens · ${p.majors} Major${p.majors === 1 ? '' : 's'} · ${p.steps} steps${p.free ? ' · free order' : ''}`;
    const format = () => `<p class="pks-lead">Every season of this career follows the format you pick, with the real RLCS teams and players. The draws, points, qualification and Worlds work as usual.</p>
      <div class="pks-formats" role="radiogroup" aria-label="Season format">${P.map((p) => { const k = p.std ? 'rlcs' : p.k, on = k === cur; return `<button type="button" role="radio" aria-checked="${on}" class="${on ? 'on' : ''}" data-action="career-season" data-v="${esc(k)}"><b>${p.std ? 'RLCS 2027' : esc(p.n)}</b><small>${p.std ? 'The real calendar: Kick-Off, two splits of three Opens and a Major, the EWC, the Last Chance Qualifier and Worlds.' : esc(p.d)}</small><em>${facts(p)}</em></button>`; }).join('')}</div>`;
    const advanced = () => `<div class="pks-lead pks-advtop"><p>Leave everything on normal for the standard game. Your choices are kept for later careers too.</p>${ch.length ? '<button class="btn sm" data-action="career-adv-reset">Reset to normal</button>' : ''}</div>
      <div class="pks-adv">${ADV.filter((a) => a.k !== 'budget' || !/viewer|pro-|nr-/.test(S.a)).map((a) => `<div class="${A[a.k] !== ADV_DEF[a.k] ? 'chg' : ''}"><div><b id="adv-${a.k}">${esc(a.name)}</b><small>${esc(a.help)}</small></div><div class="seg" role="radiogroup" aria-labelledby="adv-${a.k}">${a.opts.map(([v, n]) => `<button type="button" role="radio" aria-checked="${A[a.k] === v}" class="${A[a.k] === v ? 'active' : ''}" data-action="career-advset" data-k="${a.k}" data-v="${v}">${esc(n)}</button>`).join('')}</div></div>`).join('')}</div>`;
    const arrow = '<svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg>', sums = [sel && !sel.std ? sel.n : 'RLCS 2027', ch.length ? `${ch.length} changed` : 'All normal'];
    app.innerHTML = `<div class="pkc pks ${ui.csSeen === S && ui.csAt === at ? '' : 'pkc-enter'}">
        <div class="pkc-head"><button class="btn sm" data-action="career-setup" data-v="${at - 1}"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> Back</button><h1>${SETUP[at]}</h1></div>
        <div class="pks-top"><div class="pks-who">${S.badge}<span><b>${esc(S.name)}</b><small>${esc(S.sub || '')}</small></span><button class="btn sm" data-action="career-setup" data-v="-1">Change</button></div>
          <ol class="pks-steps" aria-label="Setup steps">${SETUP.map((n, k) => `<li><button class="${k === at ? 'on' : k < at ? 'done' : ''}"${k === at ? ' aria-current="step"' : ''} data-action="career-setup" data-v="${k}"><i>${k < at ? I('check') || '✓' : k + 1}</i><span><b>${n}</b><small>${esc(sums[k])}</small></span></button></li>`).join('')}</ol></div>
        <section class="pks-page">${at ? advanced() : format()}</section>
        <div class="pks-foot"><button class="btn" data-action="career-setup" data-v="${at - 1}"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> Back</button>${at ? `<button class="btn primary pkc-go" data-action="${esc(S.a)}" data-id="${esc(S.id)}" data-v="${esc(S.v)}" data-final="1"><span>${esc(S.go)}</span> ${arrow}</button>` : `<button class="btn primary pkc-go" data-action="career-setup" data-v="1"><span>Next: ${SETUP[1]}</span> ${arrow}</button>`}</div>
      </div>`;
    ui.csSeen = S; ui.csAt = at;
  }

  /** What a custom world sets of the advanced settings. (Prize money, development, retirements and slot shifts come with its rules.) */
  function worldAdv(wid) { const R = (wid && global.RLWorld && global.RLWorld.rules && global.RLWorld.rules(wid)) || {}; return Object.assign({}, ADV_DEF, { budget: +R.budget || 1, talent: +R.talent || 1, market: +R.market || 1, scene: R.scene === false ? 0 : 1 }); }
  const worldBudget = () => (worldId() ? worldAdv(worldId()).budget : 1);

  /* ---------------- new career ---------------- */
  function newCareer(teamId, level, vreg, org) {
    const wid = worldId(), lib = libTeams(); api.state.ui.csStart = null;
    C = { v: 1, viewer: (!teamId && !org) || undefined, vreg: teamId || org ? undefined : vreg || 'EU', diff: DIFF[level] ? level : 'normal', agesV2: true, econV2: true, hostsV2: true, schedV2: true, schedV3: true, schedV4: true, schedV5: true, schedV6: true, schedV7: true, schedV8: true, rep: 0, season: 2027, step: 0, user: teamId ? 'c:' + teamId : null, teams: {}, players: {}, nextPid: 1, points: {}, results: {}, news: [], history: [], trophies: [], fa: [], seasonFin: { prize: 0, sponsor: 0, salaries: 0, transfers: 0 }, objectives: [], board: 60, stepNews: [], roll: {} };
    lib.forEach((t) => {
      const cid = 'c:' + t.id;
      const roster = t.players.slice(0, 4).map((p, i) => {
        const born = bornOf(p.name, p.country);
        const known = born ? ageFromBorn(born) : null;
        const age = p.age != null ? clamp(+p.age, 15, 40) : known != null ? known : 17 + Math.floor(hash(t.id + p.name) * 10);
        const pot = p.pot != null ? clamp(+p.pot, p.rating, 99) : clamp(p.rating + Math.max(0, 23 - age) * (1 + hash(p.name) * 1.4), p.rating, 97);
        return addPlayer({ curve: pickCurve(), name: p.name, country: p.country, flag: p.flag, region: t.region, age, born: born || undefined, ageKnown: known != null || p.age != null, rating: p.rating, pot: Math.round(pot), team: cid, contract: 1 + Math.floor(hash(p.name + 'c') * 3), sub: i >= 3, ps: p.ps, st: p.st });
      });
      const base = E.teamStrength(t);
      const tier = orgTier(t.name, !!t.partner, base);
      C.teams[cid] = { id: cid, name: t.name, tag: t.tag, region: t.region, color: t.color, roster, tier, budget: startBudget(tier, base) };
      if (t.logoRef) C.teams[cid].logoKey = t.logoRef; else if (t.logoOwn) { Object.assign(C.teams[cid], { logoCustom: t.logoOwn.d, logoColor: t.logoOwn.color, logoKey: 'custom:' + cid, logoWorld: t.logoOwn }); applyCustomLogo(C.teams[cid]); }
      if (t.logoGen) { C.teams[cid].logoGen = true; C.teams[cid].logoSeed = t.logoSeed; }
      if (teamId && cid === 'c:' + teamId) C.teams[cid].budget = Math.round((C.teams[cid].budget * diff().start) / 1000) * 1000;
    });
    if (wid && global.RLWorld.rules) { const R = global.RLWorld.rules(wid); if (R) { C.rules = { year: R.year, prize: R.prize, dev: R.dev, retire: R.retire, shifts: R.shifts, slots: R.slots, slotsM: R.slotsM, slotsW: R.slotsW, lpTeams: R.lpTeams, lpLegs: R.lpLegs, lpPlayoffs: R.lpPlayoffs }; C.season = R.year; if (R.sched) { C.sched = R.sched.steps; C.cal = R.sched.cal; } } }
    const sk = !wid && seasonPick(), SP = sk && global.RLWorld.presetSeason(sk);
    if (SP && SP.sched && SP.sched.fits) { C.rules = { preset: SP.k, presetName: SP.n, lpTeams: SP.lpTeams, lpLegs: SP.lpLegs, lpPlayoffs: SP.lpPlayoffs }; C.sched = SP.sched.steps; C.cal = SP.sched.cal; }
    if (wid) { C.world = wid; C.worldName = (global.RLWorld.get(wid) || {}).name || 'Custom world'; C.soloReal = !(global.RLWorld.isReal && global.RLWorld.isReal(wid)); C.talent0 = talentOf(lib); } // a custom world: its own star level; real 1v1 specialists only in a real-player world
    REGIONS.forEach((r) => { for (let i = 0; i < 6; i++) C.fa.push(makeRookie(r)); });
    seasonHosts(C.season);
    fixAcademy();
    resetPoints();
    bump();
    if (org) startAsOrg(org);
    { // advanced settings picked before the start (a custom world has its own, in the world editor)
      const A = wid ? worldAdv(wid) : advGet(); C.adv = A;
      if (advChanged(A).length) {
        C.rules = C.rules || {};
        if (A.prize !== 1) C.rules.prize = (+C.rules.prize || 1) * A.prize;
        if (A.dev !== 1) C.rules.dev = (+C.rules.dev || 1) * A.dev;
        if (A.retire) C.rules.retire = (+C.rules.retire || 0) + A.retire;
        if (!A.shifts) C.rules.shifts = false;
        if (!A.scene) C.noScene = true;
        if (A.budget !== 1 && !V() && C.user && C.teams[C.user]) C.teams[C.user].budget = Math.round((C.teams[C.user].budget * A.budget) / 1000) * 1000;
      }
    }
    C.startSeason = C.season; C.date = (C.season - 1) + '-12-01';
    setObjectives();
    news('career', V() ? `You follow the ${C.season} RLCS season as a neutral viewer, with ${esc(api.regions[C.vreg])} as your home region.` : `You take charge of <b>${esc(userTeam().name)}</b> for the ${C.season} RLCS season.`);
    if (global.RLCareerX) { C.x = {}; global.RLCareerX.onNew(); }
    if (C.rules && C.rules.slotsM) { C.x = C.x || {}; C.x.slotsM = Object.assign({}, C.rules.slotsM); C.x.slotsW = Object.assign({}, C.rules.slotsW); }
    sceneChanges('start');
    fixOrphans();
    fixSolo(); soloMarket();
    bubCare();
    save();
  }
  /** Your own organisation enters the circuit: a new club in the region you chose, with a squad of the level you chose. */
  function startAsOrg(org) {
    const L = ORG_LEVELS[org.level] || ORG_LEVELS.build;
    const o = Object.assign({}, org, { amb: L.amb, level: org.level in ORG_LEVELS ? org.level : 'build', user: true });
    if (o.region !== org.home && org.home && !o.sport) o.prevRegion = org.home; // a sports club far from home did not "play" there before
    if (!o.sport) delete o.home;
    sceneAt = 'start';
    const cid = enterOrg(o);
    C.user = cid;
    const t = C.teams[cid];
    t.userOrg = { level: o.level, kind: o.kind };
    if (o.level === 'grass') t.budget = Math.round(t.budget * 0.7 / 1000) * 1000;
    t.budget = Math.round((t.budget * diff().start) / 1000) * 1000;
    bump();
  }
  function resetPoints() { C.points = {}; Object.keys(C.teams).forEach((id) => (C.points[id] = freshPts())); C.results = {}; C.seasonFin = { prize: 0, sponsor: 0, salaries: 0, transfers: 0 }; Object.values(C.players).forEach((p) => (p.stats = { gp: 0, g: 0, a: 0, sv: 0, score: 0 })); }
  const esc = (s) => api.esc(s);
  function news(kind, html, meta) {
    if (RT() && !(meta && meta.nl)) return; // (a grassroots career has its own news: what the RLCS clubs do is not in this inbox)
    if (C.newsN == null) { C.newsN = C.news.length; C.newsRead = C.news.length; }
    C.news.unshift(Object.assign({ kind, html, when: RT() && C.date ? fmtDate(C.date, true) : C.season + ' · ' + step().short }, meta ? { meta } : {})); C.news = C.news.slice(0, 150); C.newsN++;
  }
  /** Stories added since the inbox was last opened (older saves start fully read). */
  function unreadCount() {
    if (C.newsN == null) { C.newsN = C.news.length; C.newsRead = C.news.length; }
    return Math.max(0, Math.min(C.news.length, C.newsN - (C.newsRead || 0)));
  }

  /* ---------------- player photos + avatars (photos shared with the team pages) ---------------- */
  let photoReq = false;
  function photoOf(p) {
    const P = global.RL_PHOTOS;
    if (!P) {
      if (!photoReq) { photoReq = true; const sc = document.createElement('script'); sc.src = 'js/photos.js'; sc.async = true; sc.onload = () => { if (api.state.view === 'career' && C) api.render(); }; document.head.appendChild(sc); }
      return null;
    }
    const real = P[p.name + '|' + (p.country || '')];
    if (real) return real;
    return null; // no real photo: the initials show instead
  }
  const initialsOf = (n) => (String(n).replace(/[^A-Za-z0-9]/g, '').slice(0, 2) || '?').toUpperCase();
  function avatar(p, cls) { const ph = photoOf(p); return `<span class="pav ${cls || ''}"><span>${esc(initialsOf(p.name))}</span>${ph ? `<img src="${esc(ph)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}</span>`; }

  function regionRankOfUser() {
    if (V()) return 0;
    const reg = userTeam().region;
    return regionTeams(reg).sort((a, b) => ovr(b) - ovr(a)).indexOf(C.user) + 1;
  }
  function setObjectives() {
    if (V()) { C.objectives = []; return; }
    const r = regionRankOfUser();
    const reg = userTeam().region;
    const big = reg === 'EU' || reg === 'NA';
    let obj;
    if (r <= (big ? 2 : 1)) obj = [{ k: 'worlds_top4', t: 'Finish top 4 at Worlds' }, { k: 'win_event', t: 'Win an Open or a Major' }];
    else if (r <= (big ? 5 : 2)) obj = [{ k: 'worlds', t: 'Qualify for the World Championship' }, (SCH().filter((x) => x.type === 'major').length >= 2 ? { k: 'majors2', t: SCH().filter((x) => x.type === 'major').length === 2 ? 'Qualify for both Majors' : 'Qualify for two Majors' } : { k: 'major1', t: 'Qualify for the Major' })];
    else if (r <= (big ? 10 : 5)) obj = [{ k: 'major1', t: 'Qualify for at least one Major' }, { k: 'open_top4', t: 'Reach an Open top 4' }];
    else obj = [{ k: 'open_top8', t: 'Reach an Open top 8' }, { k: 'region_top12', t: 'Finish top 12 in ' + api.regions[reg] + ' points' }];
    C.objectives = obj;
  }

  /* ---------------- standings & fields ---------------- */
  function standings(reg, key) {
    return regionTeams(reg).sort((a, b) => (((C.points[b] || {})[key] || 0) - ((C.points[a] || {})[key] || 0)) || (ovr(b) - ovr(a)));
  }
  function snake(ids, groupSize) {
    const G = ids.length / groupSize;
    const groups = Array.from({ length: G }, () => []);
    ids.forEach((id, k) => { const row = Math.floor(k / G); const col = row % 2 === 0 ? k % G : G - 1 - (k % G); groups[col].push(id); });
    return groups.flat();
  }
  function quickSeries(a, b, bo) {
    const T = { settings: { simStyle: 'standard', goalLevel: 'normal' }, overrides: {}, managed: null, playstyle: 'balanced' };
    return E.simSeries(T, { id: 'q', a, b, bo: bo || 5 }, api.getTeam);
  }
  /** Open field: top 12 by split points (then rating) + 4 from a knockout qualifier. */
  function openField(reg, splitKey) {
    const st = standings(reg, splitKey === 's1' && C.step <= 1 ? 'season' : splitKey);
    const direct = st.slice(0, 12);
    let pool = st.slice(12, 28);
    const log = [];
    while (pool.length > 4) {
      const excess = pool.length - 4;
      const n = Math.min(Math.floor(pool.length / 2), excess);
      const keep = pool.slice(0, pool.length - 2 * n);
      const playing = pool.slice(pool.length - 2 * n);
      const winners = [];
      for (let i = 0; i < n; i++) { const a = playing[i], b = playing[playing.length - 1 - i]; const r = quickSeries(a, b, 5); winners.push(r.winner); log.push([a, b, r.winner]); }
      pool = keep.concat(winners);
    }
    return { field: direct.concat(pool), qualifier: log };
  }
  function majorField(splitKey) {
    let ids = [];
    REGIONS.forEach((r) => (ids = ids.concat(standings(r, splitKey).slice(0, slotM()[r]))));
    return ids.sort((a, b) => (C.points[b][splitKey] - C.points[a][splitKey]) || ovr(b) - ovr(a));
  }
  /* ---------------- Worlds qualification with a Last Chance Qualifier ----------------
     When the season has an LCQ, a region with two or more Worlds places sends its top (places - 1) by season points
     straight to Worlds and the LCQ winner takes the last place. The direct qualifiers are locked in once (C.wq),
     when the LCQ field is set, so a club can never be both qualified and in the LCQ (ties on points are broken by
     team rating, and ratings move after every event). */
  const lcqStep = () => SCH().find((x) => x.type === 'lcq') || null;
  function worldsDirect() {
    const ls = lcqStep();
    if (C.wq && C.wq.season === C.season) return C.wq.direct;
    const direct = {};
    REGIONS.forEach((r) => { const n = slotW()[r] || 0; direct[r] = standings(r, 'season').slice(0, ls && n >= 2 ? n - 1 : n); });
    // lock them in once the LCQ is here (or past): later rating changes cannot reorder the direct places
    if (ls && C.step >= SCH().indexOf(ls)) C.wq = { season: C.season, direct };
    return direct;
  }
  /** the clubs a region sends to its Last Chance Qualifier: up to eight just below the direct places */
  function lcqEntrants(r) {
    const n = slotW()[r] || 0; if (n < 2 || !lcqStep()) return [];
    const direct = worldsDirect()[r] || [];
    return standings(r, 'season').filter((id) => !direct.includes(id) && (C.teams[id].roster || []).length >= 3).slice(0, 8);
  }
  function worldsField() {
    let ids = [];
    const lk = lcqStep(), lr = lk && C.results[lk.key], direct = worldsDirect();
    REGIONS.forEach((r) => {
      const n = slotW()[r] || 0, top = direct[r] || [], w = lr && lr[r] && lr[r].champion;
      if (lk && n >= 2) {
        // the LCQ winner; if the LCQ was not played (a small region), the best club outside the direct places
        const last = w && C.teams[w] && !top.includes(w) ? w : standings(r, 'season').find((x) => !top.includes(x));
        ids = ids.concat(top, last ? [last] : []);
      } else ids = ids.concat(standings(r, 'season').slice(0, n));
    });
    return [...new Set(ids)].sort((a, b) => (C.points[b].season - C.points[a].season) || ovr(b) - ovr(a));
  }
  /* ---------------- 1v1 specialists ----------------
     Players outside 3v3 RLCS who only play 1v1. They never join a 3v3 roster; a club can sign one as its 1v1 player
     (prize money goes to the club). Each 1v1 region keeps a pool of them; retirements are replaced each season. */
  const SOLO_N = { EU: 8, NA: 7, SAM: 5, MENA: 5 };
  /** the region's n-th best 1v1 rating among club starters: specialists are rated by where they rank */
  function soloRankRating(region, n) {
    const r = regionTeams(region).flatMap((cid) => C.teams[cid].roster.slice(0, 3)).map((pid) => C.players[pid]).filter(Boolean).map((p) => E.modeRating(p, 1)).sort((a, b) => b - a);
    return r.length ? r[Math.min(r.length - 1, Math.max(0, n - 1))] : 80;
  }
  const soloList = () => (C && C.solo || []).map((id) => C.players[id]).filter(Boolean);
  const soloOf = (cid) => soloList().find((p) => p.soloClub === cid) || null;
  const soloSalary = (p) => Math.max(5000, Math.round((salaryFor(E.modeRating(p, 1)) * 0.45) / 1000) * 1000);
  const soloFee = (p) => (p.soloClub ? Math.round((soloSalary(p) * 1.6) / 1000) * 1000 : 0);
  function makeSolo(region, r1) {
    const country = pick(ROOKIE_COUNTRIES[region]), age = ri(17, 27), rating = clamp(r1 - ri(7, 14), 55, 90);
    return addPlayer({ curve: pickCurve(), name: newName(country, region), country, flag: global.RL_DATA.flagFor(country), region, age, rating, pot: clamp(rating + Math.max(0, 23 - age) * ri(0, 2) + ri(0, 3), rating, 95), r1, r2: clamp(r1 - ri(2, 5), 45, 99), solo: true, contract: 0, salary: 0 });
  }
  /** Keep every 1v1 region's specialist pool full (new careers, old saves, after retirements). */
  function fixSolo() {
    if (!C) return false;
    let ch = false;
    const before = (C.solo || []).length;
    C.solo = (C.solo || []).filter((id) => C.players[id] && C.players[id].solo && !C.players[id].team);
    if (C.solo.length !== before) ch = true;
    soloList().forEach((p) => { if (p.r2 == null && p.r1 != null) { p.r2 = clamp(p.r1 - ri(2, 5), 45, 99); ch = true; } }); // specialists are good 2v2 players too
    // real 1v1 players who are not on a 3v3 roster (js/solo1v1.js, from the RLCS 2026 1v1 Opens on Liquipedia), once per career
    if (!C.soloReal) {
      C.soloReal = true; ch = true;
      const taken = new Set(Object.values(C.players).map((p) => p.name.toLowerCase()));
      (global.RL_SOLO || []).forEach((x) => {
        if (taken.has(x.name.toLowerCase()) || !SIDE_REGIONS.includes(x.region)) return;
        const born = bornOf(x.name, x.country), known = born ? ageFromBorn(born) : null, age = known != null ? known : ri(18, 25);
        const r1 = clamp(soloRankRating(x.region, x.best || 30) + ri(-1, 1), 60, 97), rating = clamp(r1 - ri(6, 12), 55, 90);
        C.solo.push(addPlayer({ curve: pickCurve(), name: x.name, country: x.country, flag: global.RL_DATA.flagFor(x.country) || '', region: x.region, age, born: born || undefined, ageKnown: known != null, rating, pot: clamp(rating + Math.max(0, 23 - age) * ri(0, 2) + ri(0, 3), rating, 95), r1, r2: clamp(r1 - ri(2, 5), 45, 99), solo: true, real: true, contract: 0, salary: 0 }));
      });
    }
    SIDE_REGIONS.forEach((r) => { const have = soloList().filter((p) => p.region === r).length; for (let i = have; i < SOLO_N[r]; i++) { C.solo.push(makeSolo(r, clamp(soloRankRating(r, ri(6, 40)) + ri(-1, 1), 60, 97))); ch = true; } });
    return ch;
  }
  /** Clubs sign unattached specialists as their 1v1 players (season start). */
  function soloMarket() {
    soloList().forEach((p) => { if (p.soloClub && !C.teams[p.soloClub]) p.soloClub = null; });
    soloList().filter((p) => !p.soloClub).forEach((p) => {
      if (Math.random() > 0.55) return;
      const clubs = regionTeams(p.region).filter((cid) => cid !== C.user && (C.teams[cid].tier || 1) >= 2 && !soloOf(cid)).sort((a, b) => ovr(b) - ovr(a)).slice(0, 14);
      if (!clubs.length) return;
      const cid = pick(clubs); p.soloClub = cid; p.salary = soloSalary(p); p.contract = ri(1, 2);
      if (p.r1 >= 86) minorMove(`<b>${esc(p.name)}</b> (1v1 ${p.r1}) signs as the 1v1 player of ${esc(C.teams[cid].name)}.`);
    });
  }
  /** Season start: 1v1 contracts run down, then the pool and the market refresh. */
  function soloSeason() {
    soloList().forEach((p) => { if (!p.soloClub) return; p.contract = (p.contract || 1) - 1; if (p.contract <= 0) { if (p.soloClub === C.user && !V()) news('transfer', `<b>${esc(p.name)}</b>'s 1v1 contract ends: they leave ${esc(userTeam().name)}.`); p.soloClub = null; } });
    fixSolo(); soloMarket();
  }
  /** 2v2 duos for a season: every starter looks for the best partner in the region. Teammates get a chemistry bonus and
   *  each pairing a small per-season affinity, so most duos are club-mates but strong players from different clubs team up too.
   *  Your own players can be given a fixed partner (C.duoPick). */
  function duoPairs(reg) {
    const pool = regionTeams(reg).flatMap((cid) => C.teams[cid].roster.slice(0, 3)).map((pid) => C.players[pid]).filter(Boolean)
      .concat(soloList().filter((p) => p.region === reg)) // 1v1 specialists play 2v2 too
      .sort((a, b) => E.modeRating(b, 2) - E.modeRating(a, 2));
    const used = new Set(), pairs = [];
    const clubOf = (p) => p.team || p.soloClub || null;
    const fit = (p, q) => E.modeRating(q, 2) + (clubOf(p) && clubOf(p) === clubOf(q) ? 6 : 0) + hash(C.season + [p.id, q.id].sort().join('.')) * 3;
    // your chosen duos first
    Object.entries(C.duoPick || {}).forEach(([a, b]) => { const p = C.players[a], q = C.players[b]; if (p && q && (p.team === C.user || p.soloClub === C.user) && !used.has(p.id) && !used.has(q.id) && pool.includes(p) && pool.includes(q)) { pairs.push([p, q]); used.add(p.id); used.add(q.id); } });
    pool.forEach((p) => {
      if (used.has(p.id)) return;
      // a player picked by you (the "pick partner" side) is never stolen by another club
      const cands = pool.filter((q) => q !== p && !used.has(q.id) && !((q.team === C.user || q.soloClub === C.user) && C.duoPick && C.duoPick[q.id] && C.duoPick[q.id] !== p.id));
      if (!cands.length) return;
      const q = cands.reduce((best, x) => (fit(p, x) > fit(p, best) ? x : best), cands[0]);
      pairs.push([p, q]); used.add(p.id); used.add(q.id);
    });
    return pairs;
  }
  /* ---------------- edit any team or player (career mode) ---------------- */
  const NATIONS = () => Object.keys((global.RL_DATA && global.RL_DATA.flags) || {}).filter((c) => /^[A-Z]/.test(c)).sort((x, y) => x.localeCompare(y));
  function openEditTeam(cid) {
    const t = C.teams[cid]; if (!t) return;
    api.openModal(`${api.modalHead('Edit ' + esc(t.name), 'Change the club’s name, tag, colour and logo. Players are edited one by one: click a player, then Edit player.')}
      <form class="modal-body bt-tform" id="ceTeam">
        <div class="bt-thead"><span class="bt-tlogo">${api.badge(teamObj(cid), 'lg')}</span><div class="bt-row3">
          <label>Name<input class="input" name="name" maxlength="32" value="${esc(t.name)}" required /></label>
          <label>Tag<input class="input" name="tag" maxlength="4" value="${esc(t.tag || '')}" /></label>
          <label>Colour<input type="color" class="input" name="color" value="${/^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '#3b82f6'}" style="height:40px;padding:3px" /></label></div></div>
        <div class="bt-acts"><button type="button" class="btn sm" data-action="career-edit-logo" data-id="${esc(cid)}">${global.RLIcon ? global.RLIcon('replay') : ''} New generated logo</button>${cid === C.user ? '<span class="muted">For your own club, Office › Edit logo has the full logo designer.</span>' : ''}</div>
        <div class="ce-roster">${t.roster.map((pid) => C.players[pid]).filter(Boolean).map((p) => `<button type="button" class="duo-opt" data-action="career-edit-player" data-id="${p.id}">${avatar(p, 'sm')}<span><b>${p.flag || ''} ${esc(p.name)}</b><small>${p.rating} · age ${p.age} · edit</small></span></button>`).join('')}</div>
      </form>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="career-edit-team-save" data-id="${esc(cid)}">Save team</button></div>`, { size: 'md' });
  }
  function readEditTeam(cid) {
    const f = document.getElementById('ceTeam'), t = C.teams[cid]; if (!f || !t) return false;
    if (!f.reportValidity()) return false;
    const fd = new FormData(f), name = String(fd.get('name')).trim().slice(0, 32) || t.name;
    if (name !== t.name) { if (Object.values(C.teams).some((x) => x !== t && x.name.toLowerCase() === name.toLowerCase())) { api.toast('Another club already uses that name.'); return false; } t.formerly = (t.formerly || []).concat(t.name).slice(-6); if (!t.logoKey && !t.logoGen && !t.logoCustom && (global.RL_LOGOS || {})[t.name]) t.logoKey = t.name; /* a real logo stays with the renamed club */ t.name = name; }
    t.tag = String(fd.get('tag') || '').replace(/[^\p{L}\p{N}.]/gu, '').toUpperCase().slice(0, 4) || t.tag;
    const col = String(fd.get('color')); if (/^#[0-9a-f]{6}$/i.test(col)) t.color = col;
    return true;
  }
  /** redraw a club's generated logo (after a new seed, name, tag or colour) */
  function refreshGenLogo(t) {
    if (!t.logoGen) return;
    const L = global.RL_LOGOS = global.RL_LOGOS || {}, nm = t.logoName || t.name;
    delete L[nm]; GEN_SET.delete(nm);
    registerLogo({ name: nm, logoGen: true, color: t.logoColor || t.color, tag: t.tag, kind: t.sceneKind, logoSeed: t.logoSeed, logoOpt: t.logoOpt });
  }
  function openEditPlayer(pid) {
    const p = C.players[pid]; if (!p) return;
    const opt = NATIONS().map((c) => `<option value="${esc(c)}" ${c === p.country ? 'selected' : ''}>${esc(c)}</option>`).join('');
    const r2 = E.modeRating(p, 2), r1 = E.modeRating(p, 1);
    api.openModal(`${api.modalHead('Edit ' + esc(p.name), 'Every detail of the player. Ratings run from 40 to 99; potential is the rating they can grow to.')}
      <form class="modal-body" id="cePlayer"><div class="ce-grid">
        <label>Name<input class="input" name="name" maxlength="16" value="${esc(p.name)}" required /></label>
        <label>Nation<select class="select" name="country">${opt}</select></label>
        <label>Resident in<select class="select" name="region">${REGIONS.map((r) => `<option value="${r}" ${r === p.region ? 'selected' : ''}>${esc(api.regions[r])}</option>`).join('')}</select></label>
        <label>Age<input class="input" type="number" name="age" min="15" max="40" value="${p.age}" /></label>
        <label>3v3 rating<input class="input" type="number" name="rating" min="40" max="99" value="${p.rating}" /></label>
        <label>Potential<input class="input" type="number" name="pot" min="40" max="99" value="${p.pot}" /></label>
        <label>2v2 rating<input class="input" type="number" name="r2" min="40" max="99" value="${r2}" /></label>
        <label>1v1 rating<input class="input" type="number" name="r1" min="40" max="99" value="${r1}" /></label>
      </div><p class="help">Residency counts for the 2/3 rule: a club plays where at least two of its three starters live.</p></form>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="career-edit-player-save" data-id="${p.id}">Save player</button></div>`, { size: 'md' });
  }
  function saveEditPlayer(pid) {
    const f = document.getElementById('cePlayer'), p = C.players[pid]; if (!f || !p) return false;
    if (!f.reportValidity()) return false;
    const fd = new FormData(f), num = (k, lo, hi, d) => clamp(parseInt(fd.get(k), 10) || d, lo, hi);
    const name = String(fd.get('name')).trim().slice(0, 16) || p.name;
    if (name.toLowerCase() !== p.name.toLowerCase() && Object.values(C.players).some((x) => x !== p && x.name.toLowerCase() === name.toLowerCase())) { api.toast('Another player already has that name.'); return false; }
    const r2was = E.modeRating(p, 2), r1was = E.modeRating(p, 1);
    p.name = name; p.country = String(fd.get('country') || p.country); p.flag = (global.RL_DATA.flagFor && global.RL_DATA.flagFor(p.country)) || p.flag;
    if (REGIONS.includes(String(fd.get('region')))) p.region = String(fd.get('region'));
    p.age = num('age', 15, 40, p.age); p.ageKnown = true; delete p.born;
    p.rating = num('rating', 40, 99, p.rating); p.pot = Math.max(p.rating, num('pot', 40, 99, p.pot));
    const r2 = num('r2', 40, 99, r2was), r1 = num('r1', 40, 99, r1was);
    if (r2 !== r2was || p.r2 != null) p.r2 = r2; if (r1 !== r1was || p.r1 != null) p.r1 = r1;
    if (p.rs == null) p.rs = p.rating;
    return true;
  }
  /** Pick the 2v2 partner of one of your starters: a teammate or any starter in your region. */
  function openDuo(focus) {
    const me = userTeam(), reg = me.region, mine = me.roster.slice(0, 3).map((pid) => C.players[pid]).filter(Boolean).concat(soloOf(C.user) && soloOf(C.user).region === reg ? [soloOf(C.user)] : []);
    if (!mine.length) return;
    const a = C.players[focus] && mine.includes(C.players[focus]) ? C.players[focus] : mine[0];
    const pairs = duoPairs(reg), cur = (pairs.find(([x, y]) => x === a || y === a) || []).find((x) => x !== a);
    const ours = (x) => x.team === C.user || x.soloClub === C.user;
    const byR2 = (x, y) => E.modeRating(y, 2) - E.modeRating(x, 2);
    const pool = regionTeams(reg).flatMap((cid) => C.teams[cid].roster.slice(0, 3)).map((pid) => C.players[pid]).filter((q) => q && q !== a).sort((x, y) => ours(y) - ours(x) || byR2(x, y)).slice(0, 14)
      .concat(soloList().filter((x) => x.region === reg && x !== a).sort(byR2).slice(0, 6));
    const clubTxt = (q) => (q.solo ? (C.teams[q.soloClub] ? esc(C.teams[q.soloClub].name) + ' · 1v1 specialist' : 'Unsigned 1v1 specialist') : esc(C.teams[q.team].name));
    const pick = C.duoPick && C.duoPick[a.id];
    api.openModal(`${api.modalHead('2v2 partners', 'Each of your starters (and your 1v1 specialist) can team up with a club-mate, a starter from another club or a 1v1 specialist in ' + esc(reg) + '. Prize money is split between the clubs.')}
      <div class="modal-body"><div class="seg duo-who">${mine.map((p) => `<button class="${p === a ? 'active' : ''}" data-action="career-duo-who" data-id="${p.id}">${esc(p.name)}${p.solo ? ' (1v1)' : ''} · 2v2 ${E.modeRating(p, 2)}</button>`).join('')}</div>
      <p class="help">Now: <b>${cur ? esc(cur.name) + (ours(cur) ? ' (your club)' : ' (' + clubTxt(cur) + ')') : 'no partner'}</b>${pick ? ' · your pick' : ' · picked automatically'}</p>
      <div class="duo-list"><button class="duo-opt${pick ? '' : ' on'}" data-action="career-duo-set" data-id="${a.id}" data-v=""><b>Automatic</b><small>Best partner available</small></button>${pool.map((q) => `<button class="duo-opt${pick === q.id ? ' on' : ''}" data-action="career-duo-set" data-id="${a.id}" data-v="${q.id}">${q.team || C.teams[q.soloClub] ? api.badge(teamObj(q.team || q.soloClub), 'sm') : '<span class="duo-solo">1v1</span>'}<span><b>${q.flag || ''} ${esc(q.name)}</b><small>${clubTxt(q)} · 2v2 ${E.modeRating(q, 2)} · duo ${Math.round((E.modeRating(a, 2) + E.modeRating(q, 2)) / 2)}</small></span></button>`).join('')}</div></div>
      <div class="modal-foot"><button class="btn primary" data-action="close-modal">Done</button></div>`, { size: 'md' });
  }
  /** A region's best 16 players (1v1, specialists included) or duos (the two best starters of each club, 2v2). */
  function sideField(n, reg) {
    const out = [];
    regionTeams(reg).forEach((cid) => {
      const st = C.teams[cid].roster.slice(0, 3).map((pid) => C.players[pid]).filter(Boolean);
      if (n === 1) st.forEach((p) => out.push({ id: 'c:~1:' + p.id, r: E.modeRating(p, 1) }));
    });
    if (n === 2) duoPairs(reg).forEach(([a, b]) => out.push({ id: 'c:~2:' + a.id + '.' + b.id, r: (E.modeRating(a, 2) + E.modeRating(b, 2)) / 2 }));
    if (n === 1) soloList().filter((p) => p.region === reg).forEach((p) => out.push({ id: 'c:~1:' + p.id, r: E.modeRating(p, 1) }));
    return out.sort((a, b) => b.r - a.r).slice(0, 16).map((x) => x.id);
  }
  /** The World Championship field: each region's Open winner (that Open's top seed if it was never played). */
  function sideWorldsField(n) {
    const res = C.results['d' + n] || {};
    return SIDE_REGIONS.map((r) => (res[r] && sideObj(res[r].champion) ? res[r].champion : sideField(n, r)[0])).filter(Boolean).sort((a, b) => ovr(b) - ovr(a));
  }
  const sideSize = (n) => [16, 12, 8, 6, 4].find((x) => x <= n) || 0;
  const sideHome = () => (SIDE_REGIONS.includes(homeReg()) ? homeReg() : null);
  /** Kick-Off field: each region's strongest clubs as the season starts (KO_SLOTS), seeded by strength. */
  function kickoffField() {
    let ids = [];
    REGIONS.forEach((r) => (ids = ids.concat(standings(r, 'season').slice(0, KO_SLOTS[r]))));
    return ids.sort((a, b) => ovr(b) - ovr(a));
  }
  /** EWC field: the 16 best clubs of the season by RLCS points, with the Major regional slots. */
  function ewcField() {
    let ids = [];
    REGIONS.forEach((r) => (ids = ids.concat(standings(r, 'season').slice(0, slotM()[r]))));
    return ids.sort((a, b) => (C.points[b].season - C.points[a].season) || ovr(b) - ovr(a));
  }
  /** The national teams of an event: the strongest nations (three players each), the host nation always in. */
  function nationField(key) {
    const ev = NATION_EVENTS[key];
    const countries = {};
    // only real countries with a flag (some generated players carry a region such as "North America" instead)
    Object.values(C.players).forEach((p) => { if (p.team && p.country && (p.flag || (global.RL_DATA.flagFor && global.RL_DATA.flagFor(p.country)))) countries[p.country] = 1; });
    const list = Object.keys(countries).map((c) => 'c:~n:' + c).filter((id) => nationObj(id) && nationPlayers(id.slice(5)).length >= 3).sort((a, b) => ovr(b) - ovr(a));
    let ids = list.slice(0, ev.size);
    const host = 'c:~n:' + nationHost(key, C.season).nation;
    if (list.includes(host) && !ids.includes(host)) ids = ids.slice(0, ev.size - 1).concat(host);
    const n = [ev.size, 32, 24, 16, 12, 8].find((x) => x <= ids.length && x % ev.groupSize === 0) || 0;
    return ids.slice(0, n).sort((a, b) => ovr(b) - ovr(a));
  }
  function eventCfg(st, region) {
    const base = { simStyle: 'standard', goalLevel: 'normal', seriesBo: 'default', finalBo: 'default', matchType: 'full', thirdPlace: false, overrides: {}, legs: 1 };
    if (st.type === 'nl') return { cfg: RT() ? RT().cfg(st.key) : Object.assign(base, { format: 'league', size: 0, teams: [] }), qualifier: [] };
    if (st.type === 'open' && st.fmt === 'league') {
      // League Play: the region's strongest clubs by season points (then strength) play a round-robin league
      const R = C.rules || {}, want = +R.lpTeams || 10, pool = standings(region, 'season').filter((id) => (C.teams[id].roster || []).length >= 3);
      const sizes = (E.FORMATS[R.lpPlayoffs ? 'leaguePlayoffs' : 'league'] || E.FORMATS.league).sizes, n = sizes.filter((x) => x <= Math.min(want, pool.length)).pop() || 0;
      return { cfg: Object.assign(base, { format: R.lpPlayoffs ? 'leaguePlayoffs' : 'league', size: n, teams: pool.slice(0, n), legs: +R.lpLegs === 2 ? 2 : 1 }), qualifier: [] };
    }
    if (st.type === 'lcq') {
      // Last Chance Qualifier: the clubs just below the region's direct Worlds places fight for its last spot
      const pool = lcqEntrants(region);
      const n = pool.length >= 2 ? E.FORMATS.knockout.sizes.filter((x) => x <= pool.length).pop() || 0 : 0;
      return { cfg: Object.assign(base, { format: 'knockout', size: n, teams: pool.slice(0, n) }), qualifier: [] };
    }
    if (st.type === 'open') {
      const f = openField(region, 's' + st.split);
      if (f.field.length >= 16) return { cfg: Object.assign(base, { format: 'swiss', size: 16, teams: f.field.slice(0, 16) }), qualifier: f.qualifier };
      // a small region (custom worlds) that cannot fill the 16-team Swiss stage plays a knockout of its best teams
      const n = E.FORMATS.knockout.sizes.filter((x) => x <= f.field.length).pop() || 0;
      return { cfg: Object.assign(base, { format: 'knockout', size: n, teams: f.field.slice(0, n) }), qualifier: f.qualifier };
    }
    if (st.type === 'major') { const ids = majorField('s' + st.split); return { cfg: Object.assign(base, { format: 'major', size: 16, teams: snake(ids, 4) }) }; }
    if (st.type === 'nation') { const ev = NATION_EVENTS[st.key], ids = nationField(st.key); return { cfg: Object.assign(base, { format: 'groups', size: ids.length, groupSize: ev.groupSize, advance: ev.advance, teams: snake(ids, ev.groupSize) }) }; }
    if (st.type === 'kickoff') { const ids = kickoffField(); return { cfg: Object.assign(base, { format: 'double', size: ids.length, teams: ids }) }; }
    if (st.type === 'ewc') return { cfg: Object.assign(base, { format: 'groups', size: 16, groupSize: 4, advance: 2, teams: snake(ewcField(), 4) }) };
    if (st.type === 'show') { const ids = feerField(st); return { cfg: Object.assign(base, { format: 'knockout', size: ids.length, teams: ids }), qualifier: [] }; }
    if (st.type === 'cup') { const ids = (region && cupFields()[region]) || []; return { cfg: Object.assign(base, { format: 'knockout', size: ids.length, teams: ids.slice() }), qualifier: [] }; }
    if (st.type === 'side' || st.type === 'sidew') { const ids = st.type === 'side' ? sideField(st.mode, region) : sideWorldsField(st.mode); const n = sideSize(ids.length); return { cfg: Object.assign(base, { format: 'knockout', size: n, teams: ids.slice(0, n) }), qualifier: [] }; }
    const ids = worldsField(); return { cfg: Object.assign(base, { format: 'groups', size: 20, groupSize: 5, advance: 2, teams: snake(ids, 5) }) };
  }
  function eventTitle(st, region) {
    if (st.type === 'nl') return RT() ? RT().title(st.key) : st.name;
    if (st.type === 'open') return 'RLCS ' + C.season + ' · ' + api.regions[region] + ' ' + st.name;
    if (st.type === 'lcq') return 'RLCS ' + C.season + ' · ' + api.regions[region] + ' Last Chance Qualifier';
    if (st.type === 'major') return 'RLCS ' + C.season + ' · ' + (shownHost(st) ? majorCity(st) + ' Major' : st.name);
    if (st.type === 'kickoff') return 'RLCS ' + C.season + ' · ' + (shownHost(st) ? koCity() + ' ' : '') + 'Kick-Off';
    if (st.type === 'ewc') return 'Esports World Cup ' + C.season + ' · ' + EWC_CITY;
    if (st.type === 'nation') return NATION_EVENTS[st.key].name + ' ' + C.season + ' · ' + nationHost(st.key, C.season).city;
    if (st.type === 'show') return st.name + ' ' + C.season;
    if (st.type === 'cup') return (cupById(region) || { name: 'Off-season cup' }).name + ' ' + C.season;
    if (st.type === 'side') return 'RLCS ' + C.season + ' · ' + api.regions[region] + ' ' + (st.mode === 1 ? '1v1' : '2v2') + ' Open';
    if (st.type === 'sidew') return 'RLCS ' + C.season + ' ' + st.name + (shownHost(st) ? ' · ' + worldsCity() : '');
    return 'RLCS ' + C.season + ' World Championship' + (shownHost(st) ? ' · ' + worldsCity() : '');
  }
  /** Hosts are drawn at random for each career and season: the two Majors on different continents, and a city
      only returns once most of the pool has hosted. Saved, so a season's hosts never change once announced. */
  function seasonHosts(season) {
    C.hosts = C.hosts || {};
    if (C.hosts[season]) { // older saves had no Kick-Off host (or a fixed London): draw one unless that Kick-Off is already played
      const h = C.hosts[season], played = season < C.season || (season === C.season && C.step > sIdx('ko'));
      if (!h.koDrawn && !played) { const lk = C.hosts[season - 1] && C.hosts[season - 1].ko; h.ko = pick(KO_POOL.filter((c) => c !== lk && c !== h.ko && c !== h.m1 && c !== h.m2 && c !== h.w)); h.koDrawn = true; C.cutSeen = (C.cutSeen || []).filter((x) => x !== 'draw|' + season + '|ko'); }
      if (!h.ko) h.ko = KO_CITY;
      return h;
    }
    let used = (C.usedHosts || []).filter((c) => CITIES.includes(c));
    if (CITIES.length - used.length < 12) used = [];
    const pool = CITIES.filter((c) => !used.includes(c));
    const soonM = studioSoon('m').filter((c) => CITIES.includes(c)), soonW = studioSoon('w');
    const m1 = soonM[0] || pick(pool);
    const m2 = (soonM[1] && CITY_REGION[soonM[1]] !== CITY_REGION[m1] ? soonM[1] : null) || pick(pool.filter((c) => c !== m1 && CITY_REGION[c] !== CITY_REGION[m1])) || pick(pool.filter((c) => c !== m1));
    const lastW = C.hosts[season - 1] && C.hosts[season - 1].w;
    const w = soonW.find((c) => c !== m1 && c !== m2) || pick(WORLDS_CITIES.filter((c) => c !== lastW && c !== m1 && c !== m2));
    C.usedHosts = used.concat([m1, m2]);
    const lastK = C.hosts[season - 1] && C.hosts[season - 1].ko;
    const ko = pick(KO_POOL.filter((c) => c !== lastK && c !== m1 && c !== m2 && c !== w));
    C.hosts[season] = { m1, m2, w, ko, koDrawn: true };
    return C.hosts[season];
  }
  /** A Major's host: Majors 1 and 2 come from the season draw; any further Major (custom worlds) takes a city that
      is not hosting anything else this season and, while the pool lasts, has not hosted recently. */
  const majorCity = (st) => {
    const H = seasonHosts(C.season), k = 'm' + (st.split || 1);
    if (!H[k]) {
      const taken = Object.values(H), recent = C.usedHosts || [];
      const fresh = CITIES.filter((c) => !taken.includes(c) && !recent.includes(c));
      H[k] = pick(fresh.length ? fresh : CITIES.filter((c) => !taken.includes(c))) || pick(CITIES);
      C.usedHosts = recent.concat(H[k]);
    }
    return H[k];
  };
  const worldsCity = () => seasonHosts(C.season).w;
  const koCity = () => seasonHosts(C.season).ko || KO_CITY;
  /* Each host stays secret until its own draw: the Kick-Off's at the start of the season, a Major's before the
     Opens of its split, Worlds' after Major 2 and the 1v1 / 2v2 Opens. (The EWC is always in Riyadh.) */
  const DRAWS0 = { ko: { at: 'pre', ev: 'ko', name: 'Club Championship Kick-Off' }, m1: { at: 'o1', ev: 'm1', name: 'Major 1' }, m2: { at: 'o4', ev: 'm2', name: 'Major 2' }, w: { at: 'ewc', ev: 'w', name: 'World Championship' } };
  /** Host draws for this season's structure: a Major's before the first Open of its split, Worlds' after the last Major. */
  function drawsFor() {
    if (!C || !C.sched) return DRAWS0;
    const S = C.sched, d = {};
    if (S.some((x) => x.key === 'ko')) d.ko = { at: 'pre', ev: 'ko', name: 'Club Championship Kick-Off' };
    S.filter((x) => x.type === 'major').forEach((m) => { const first = S.find((x) => x.type === 'open' && x.split === m.split); d['m' + m.split] = { at: first ? first.key : m.key, ev: m.key, name: m.name }; });
    // Worlds' host is drawn right after the last Major before it (or with the pre-season when no Major comes first)
    const wi = S.findIndex((x) => x.type === 'worlds'), lastM = S.slice(0, Math.max(0, wi)).map((x) => x.type).lastIndexOf('major');
    const wAt = lastM >= 0 ? S[lastM + 1] : S[0];
    d.w = { at: wAt && wi >= 0 && S.indexOf(wAt) <= wi ? wAt.key : 'pre', ev: 'w', name: 'World Championship' };
    return d;
  }
  const sIdx = (key) => SCH().findIndex((x) => x.key === key);
  const drawSlotOf = (st) => (st.type === 'kickoff' ? 'ko' : st.type === 'major' ? 'm' + (st.split || 1) : st.type === 'worlds' || st.type === 'sidew' ? 'w' : null);
  const drawnSlot = (slot) => !slot || !C || C.step >= sIdx(drawsFor()[slot].at);
  const shownHost = (st) => drawnSlot(drawSlotOf(st));
  /** The draw that belongs to the current step (from its draw until just before the event), if any. */
  const drawNow = () => { if (!C) return null; const k = Object.keys(drawsFor()).find((d) => C.step >= sIdx(drawsFor()[d].at) && C.step < sIdx(drawsFor()[d].ev)); return k || null; };
  const hostCity = (st) => (!shownHost(st) ? null : st.type === 'major' ? majorCity(st) : st.type === 'kickoff' ? koCity() : st.type === 'ewc' ? EWC_CITY : st.type === 'nation' ? nationHost(st.key, C.season).city : st.type === 'worlds' || st.type === 'sidew' ? worldsCity() : null);
  const themeKeyFor = (st) => { if (st.type === 'nl') return RT() ? RT().themeKey(st.key) : null; if (st.type === 'open' || st.type === 'lcq') return C && (V() || userTeam()) ? regionKey(homeReg()) : null; if (st.type === 'side') return 'side-' + st.mode + 'v' + st.mode; if (st.type === 'ewc') return 'ewc'; if (st.type === 'show') return 'feer'; if (st.type === 'kickoff') return 'kickoff'; if (st.type === 'nation') return st.key; if (st.type === 'worlds' || st.type === 'sidew') return 'career-worlds'; const c = hostCity(st); return c && HOST_PAL[c] ? hostKey(c) : null; };
  const hostTheme = (st) => { const k = themeKeyFor(st); return k ? window.RL_EVENT_THEMES[k] || null : null; };
  const hostVars = (th) => (th ? `--e1:${th.a};--e2:${th.b};--e3:${th.c};--e-on:${th.on}` : '');

  /* ---------------- results ---------------- */
  function placements(T) {
    const score = {};
    T.teams.forEach((id) => (score[id] = 0));
    const first = T.stages[0];
    if (first.type === 'swiss') first.teams.forEach((id) => { const r = first.records[id]; score[id] = r.w * 10 - r.l * 3 + r.gd * 0.1; });
    else if (first.groups) first.groups.forEach((g, gi) => E.groupTable(T, first.id, gi).forEach((row, pos) => (score[row.id] = (10 - pos) * 10 + row.w * 2 + row.gd * 0.1)));
    const br = T.stages.filter((s) => s.type === 'bracket').pop();
    if (br) {
      const ms = Object.values(T.matches).filter((m) => m.stage === br.id && m.result);
      const lastLoss = {};
      ms.forEach((m) => {
        if (m.result.bye) return;
        [m.a, m.b].forEach((id) => { if (id && id !== 'BYE' && score[id] < 1000) score[id] = 1000; });
        const l = m.result.loser;
        lastLoss[l] = Math.max(lastLoss[l] == null ? -1 : lastLoss[l], m.day + (m.section === 'third' ? 0.5 : 0));
      });
      Object.keys(lastLoss).forEach((id) => (score[id] = 1000 + lastLoss[id] * 10));
      if (T.champion) score[T.champion] = 99999;
    }
    const ids = T.teams.slice().sort((a, b) => score[b] - score[a]);
    return ids.map((id) => ({ id, place: 1 + ids.filter((x) => score[x] > score[id]).length }));
  }
  function placeLabel(place, list) {
    const same = list.filter((x) => x.place === place).length;
    return same > 1 ? place + '-' + (place + same - 1) : E.ordinal(place);
  }
  function simInstant(cfg, stType) {
    const T = E.buildTournament(cfg, api.getTeam);
    if (stType && X() && !V() && cfg.teams.includes(C.user)) { T.managed = C.user; Object.assign(T, X().tacticFor(stType)); }
    E.refresh(T);
    let guard = 0;
    while (guard++ < 5000) {
      const r = E.readyMatches(T);
      if (!r.length) break;
      r.forEach((m) => { if (E.isReady(m)) E.commitResult(T, m, E.simSeries(T, m, api.getTeam)); });
    }
    return T;
  }
  /** Keeps a finished event so that its series can be watched later (Replays › Rewatch a series). */
  const archive = (T, st, region, title) => { if (!api.archive || (RT() && st.type !== 'nl')) return; if (!C.arch) C.arch = Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); api.archive(T, { arch: C.arch, season: C.season, step: C.step, region, title, theme: T.theme || (st.type === 'cup' ? 'cup-' + region : region ? 'region-' + String(region).toLowerCase() : themeKeyFor(st) || st.key) }); };
  /** Apply a finished event: points, prize money, player stats, news. */
  function applyEvent(T, st, region, title) {
    archive(T, st, region, title);
    recordH2H(T, title);
    const list = placements(T);
    const kind = st.type;
    const pts = POINTS[kind === 'worlds' || kind === 'ewc' ? 'major' : kind] || [];
    list.forEach(({ id, place }) => {
      const t = C.teams[id];
      if (!t) return;
      const prize = Math.round(((st.prizes || PRIZE[kind] || [])[place - 1] || 0) * prizeScale() * (id === C.user ? diff().prize : PRIZE_SHARE));
      t.budget += prize;
      if (id === C.user) C.seasonFin.prize += prize;
      if (kind !== 'worlds' && kind !== 'ewc' && kind !== 'cup' && kind !== 'lcq') {
        const p = pts[place - 1] || 0;
        C.points[id]['s' + st.split] = (C.points[id]['s' + st.split] || 0) + p; C.points[id].season += p;
      }
    });
    // player stats
    Object.values(T.stats).forEach((s) => {
      if (!s || !s.name || !C.teams[s.team]) return;
      const pid = C.teams[s.team].roster.find((x) => C.players[x] && C.players[x].name === s.name);
      if (!pid) return;
      const ps = C.players[pid].stats;
      ps.gp += s.gp; ps.g += s.g; ps.a += s.a; ps.sv += s.sv; ps.score += s.score;
    });
    ratePerformances(T, list, title);
    const champ = T.champion;
    const me = list.find((x) => x.id === C.user);
    const entry = { title, champion: champ, runnerUp: T.runnerUp, top: list.slice(0, 8), me: me ? { place: me.place, label: placeLabel(me.place, list) } : null };
    if (kind === 'open' || kind === 'cup' || kind === 'lcq') { C.results[st.key] = C.results[st.key] || {}; C.results[st.key][region] = entry; }
    else C.results[st.key] = entry;
    rollEvent(st, region, entry);
    try { fansAfterEvent(list, kind); pressVerdict(st, me, champ, list); } catch (e) { /* best effort */ }
    if (!champ || !C.teams[champ]) { /* an event that could not be completed: nothing to celebrate */ }
    else if (C.user && champ === C.user) { if (rivalId() && T.runnerUp === rivalId()) clubEvent('⚔️', `Beat rivals <b>${esc(C.teams[rivalId()].name)}</b> in the ${esc(title)} final`); C.trophies.push({ season: C.season, title }); news('trophy', `🏆 <b>${esc(userTeam().name)}</b> win the ${esc(title)}!`, { ev: st.key, region, champ, place: 1 }); }
    else if (kind === 'cup' ? me || (cupById(region) || {}).region === homeReg() : (kind !== 'open' && kind !== 'lcq') || region === homeReg()) news('result', `<b>${esc(C.teams[champ].name)}</b> win the ${esc(title)}${me ? ` · you finished <b>${placeLabel(me.place, list)}</b>` : ''}.`, { ev: st.key, region, champ, mine: me ? placeLabel(me.place, list) : null });
    if (X()) X().onEvent(T, st, region, title, list);
    if (RT()) RT().onEvent(T, st, region, title, list);
    if (P()) { const pt = C.players[C.pro.pid].team, row = pt && list.find((x) => x.id === pt); P().onEvent(T, st, region, title, list, row ? (PRIZE[kind] || [])[row.place - 1] || 0 : 0); }
  }

  /** Finished 1v1/2v2 event: prize money to each player's club, results, news and trophies. No 3v3 points or stats. */
  function applySide(T, st, region, title) {
    archive(T, st, region, title);
    const list = placements(T);
    const prizes = FEER_PRIZE[st.key] || SIDE_PRIZE[st.type][st.mode];
    list.forEach(({ id, place }) => {
      const cs = sideClubs(id).filter((cid) => C.teams[cid]);
      cs.forEach((cid) => {
        const t = C.teams[cid], prize = Math.round(((prizes[place - 1] || 0) / cs.length) * prizeScale() * (cid === C.user ? diff().prize : PRIZE_SHARE));
        t.budget += prize;
        if (cid === C.user) C.seasonFin.prize += prize;
      });
    });
    if (st.mode === 1) {
      const n = list.length, seed = {};
      list.slice().sort((a, b) => ovr(b.id) - ovr(a.id)).forEach((x, i) => (seed[x.id] = i + 1));
      list.forEach(({ id, place }) => {
        const p = C.players[sidePids(id)[0]]; if (!p || !p.solo) return;
        const perf = clamp(((seed[id] - place) / Math.max(4, n)) * 2.5, -1.5, 1.5);
        p.form = Math.round(clamp((p.form || 0) * 0.55 + perf * 1.2, -5, 5) * 10) / 10;
        p.r1Acc = (p.r1Acc || 0) + perf * 0.6;
        while (p.r1Acc >= 1) { p.r1 = Math.min(99, p.r1 + 1); p.r1Acc -= 1; }
        while (p.r1Acc <= -1) { p.r1 = Math.max(45, p.r1 - 1); p.r1Acc += 1; }
        p.r1Acc = Math.round(p.r1Acc * 100) / 100;
      });
      bump();
    }
    const champ = T.champion, co = sideObj(champ);
    const me = V() ? null : list.find((x) => sideHas(x.id, C.user));
    const entry = { title, champion: champ, champName: co ? co.name : '?', champClub: sideHas(champ, C.user) ? C.user : sideClub(champ), runnerUp: T.runnerUp, top: list.slice(0, 8), me: me ? { place: me.place, label: placeLabel(me.place, list), name: entName(me.id) } : null, side: st.mode };
    if (st.type === 'side') { C.results[st.key] = C.results[st.key] || {}; C.results[st.key][region] = entry; } else C.results[st.key] = entry;
    rollEvent(st, region, entry);
    const clubName = co && co.mixed ? sideClubs(champ).map((cid) => C.teams[cid].name).join(' / ') : C.teams[entry.champClub] ? C.teams[entry.champClub].name : 'free agent';
    if (!V() && entry.champClub === C.user) { C.trophies.push({ season: C.season, title: title + ' · ' + entry.champName }); news('trophy', `🏆 <b>${esc(entry.champName)}</b> ${st.mode === 1 ? 'wins' : 'win'} the ${esc(title)} for ${esc(userTeam().name)}!`, { ev: st.key, region, champ: C.user, place: 1 }); }
    else if (st.type === 'sidew' || st.type === 'show' || region === sideHome()) news('result', `<b>${esc(entry.champName)}</b> (${esc(clubName)}) ${st.mode === 1 ? 'wins' : 'win'} the ${esc(title)}${st.type === 'side' ? ` and ${st.mode === 1 ? 'qualifies' : 'qualify'} for the World Championship` : ''}${entry.me ? ` · ${esc(entry.me.name)} finished <b>${entry.me.label}</b>` : ''}.`, { ev: st.key, region, champ: entry.champClub, mine: entry.me ? entry.me.label : null });
    if (X()) { const ps = (id) => (id ? sidePids(id).map((pid) => C.players[pid]).filter(Boolean) : []); X().onSide(T, st, region, title, { champ: ps(champ), runner: ps(T.runnerUp), mine: entry.me, mode: st.mode, world: st.type === 'sidew' }); }
    if (P()) P().onSide(T, st, region, title, list);
  }
  /** A national-team event: results, news, your players on international duty. No club money, no RLCS points. */
  function applyNation(T, st, title) {
    archive(T, st, null, title);
    const list = placements(T);
    const champ = T.champion, co = nationObj(champ);
    const mine = V() ? [] : userTeam().roster.map((pid) => C.players[pid]).filter((p) => p && list.some((x) => x.id === 'c:~n:' + p.country && nationPlayers(p.country).some((q) => q.id === p.id)));
    const placeOf = (country) => { const x = list.find((y) => y.id === 'c:~n:' + country); return x ? placeLabel(x.place, list) : '—'; };
    C.results[st.key] = { title, champion: champ, champName: co ? co.name : champ.slice(5), flag: co ? co.tag : '', runnerUp: T.runnerUp, top: list.slice(0, 8), me: null, duty: mine.map((p) => ({ name: p.name, country: p.country, place: placeOf(p.country) })) };
    rollEvent(st, null, C.results[st.key]);
    mine.forEach((p) => { if (p.country === (co && co.name)) { p.intl = (p.intl || []).concat(title); } });
    const won = mine.filter((p) => co && p.country === co.name);
    news(won.length ? 'trophy' : 'result', `${co ? esc(co.tag) + ' ' : ''}<b>${esc(co ? co.name : '')}</b> win the ${esc(title)}${T.runnerUp && nationObj(T.runnerUp) ? `, beating ${esc(nationObj(T.runnerUp).name)} in the final` : ''}.${won.length ? ` Your ${won.map((p) => esc(p.name)).join(' and ')} ${won.length === 1 ? 'is a' : 'are'} national champion${won.length === 1 ? '' : 's'}!` : mine.length ? ` Your players on duty: ${mine.map((p) => esc(p.name) + ' (' + esc(p.country) + ', ' + placeOf(p.country) + ')').join(', ')}.` : ''}`, { ev: st.key, champ: null });
    if (X()) { const ro = T.runnerUp ? nationObj(T.runnerUp) : null; X().onNation(T, st, title, { champ: co ? co.name : '', champFlag: co ? co.tag : '', runner: ro ? ro.name : '', runnerFlag: ro ? ro.tag : '', champPs: co ? nationPlayers(co.name) : [], mine, won }); }
    if (P()) P().onNation(T, st, title, list);
  }
  /* ---------------- roll of honour ----------------
     C.results is cleared every season, so each finished event also leaves a line in C.roll[competition]:
     { s: season, e: edition label, w: winner, wid: club id, r: runner-up, c: club(s) behind a 1v1/2v2 winner, f: flag }.
     Names are stored as they were that day, so renamed or folded clubs keep their old honours. */
  function rollComp(st, region) {
    const t = st.type;
    if (t === 'open') return (st.fmt === 'league' ? 'league:' : 'open:') + region;
    if (t === 'cup') return 'cup:' + region;
    if (t === 'lcq') return 'lcq:' + region;
    if (t === 'side') return 'side' + st.mode + ':' + region;
    if (t === 'sidew') return 'sidew' + st.mode;
    if (t === 'show') return 'feer:' + st.key;
    if (t === 'nation') return 'nat:' + st.key;
    return t; // kickoff, major, ewc, worlds
  }
  const rollLabel = (title) => String(title || '').replace(/^RLCS \d{4}\s*·?\s*/, '').replace(/\s\d{4}(\s·|$)/, '$1').trim();
  function rollRow(st, region, entry) {
    if (!entry || !entry.champion) return null;
    const club = (id) => (C.teams[id] ? C.teams[id].name : null);
    if (st.type === 'nation') { const ro = entry.runnerUp ? nationObj(entry.runnerUp) : null; return { e: rollLabel(entry.title), w: entry.champName, f: entry.flag || '', r: ro ? ro.name : '', rf: ro ? ro.tag : '' }; }
    if (entry.side || st.type === 'show') {
      const co = sideObj(entry.champion), ro = entry.runnerUp ? sideObj(entry.runnerUp) : null;
      const cl = co && co.mixed ? sideClubs(entry.champion).map(club).filter(Boolean).join(' / ') : club(entry.champClub) || (co && co.club) || '';
      return { e: rollLabel(entry.title), w: entry.champName, wid: entry.champClub || null, c: cl, r: ro ? ro.name : '' };
    }
    return { e: rollLabel(entry.title), w: club(entry.champion) || '?', wid: entry.champion, r: club(entry.runnerUp) || '' };
  }
  function rollEvent(st, region, entry) {
    try {
      const row = rollRow(st, region, entry); if (!row) return;
      const L = ((C.roll = C.roll || {})[rollComp(st, region)] = C.roll[rollComp(st, region)] || []);
      if (L.some((x) => x.s === C.season && x.e === row.e)) return;
      L.unshift(Object.assign({ s: C.season }, row));
      rollStreakNews(st, region, L);
    } catch (e) { /* the roll of honour is best effort */ }
  }
  /** Saves from before the roll of honour: rebuild what we can from the season history and this season's results. */
  function fixRoll() {
    if (!C || C.roll) return false;
    C.roll = {};
    const add = (comp, row) => { if (row.w && row.w !== '—') (C.roll[comp] = C.roll[comp] || []).push(row); };
    C.history.slice().reverse().forEach((h) => {
      if (!h || !h.season) return;
      add('worlds', { s: h.season, e: 'World Championship' + (h.wc ? ' · ' + h.wc : ''), w: h.champion, r: h.runnerUp && h.runnerUp !== '—' ? h.runnerUp : '' });
      add('kickoff', { s: h.season, e: 'Kick-Off', w: h.ko });
      add('major', { s: h.season, e: (h.m1c || 'Major 1') + (h.m1c ? ' Major' : ''), w: h.m1 });
      add('major', { s: h.season, e: (h.m2c || 'Major 2') + (h.m2c ? ' Major' : ''), w: h.m2 });
      add('ewc', { s: h.season, e: 'Esports World Cup', w: h.ewc });
      add('sidew1', { s: h.season, e: '1v1 World Championship', w: h.d1 });
      add('sidew2', { s: h.season, e: '2v2 World Championship', w: h.d2 });
      [['enc', h.enc], ['fifae', h.fifae]].forEach(([k, v]) => { if (!v || v === '—') return; const m = String(v).match(/^(\S+)\s(.+)$/), flagged = m && !/[A-Za-z]/.test(m[1]); add('nat:' + k, { s: h.season, e: NATION_EVENTS[k].name, w: flagged ? m[2] : v, f: flagged ? m[1] : '' }); });
    });
    Object.keys(C.roll).forEach((k) => C.roll[k].reverse()); // newest first
    SCH().forEach((st) => {
      const r = C.results[st.key]; if (!r) return;
      if (r.title) rollEvent(st, null, r);
      else Object.keys(r).forEach((reg) => rollEvent(st, reg, r[reg]));
    });
    return true;
  }
  /** Every competition in the roll, grouped for the picker: [group, [[id, name], ...]]. */
  function rollGroups() {
    const R = C.roll || {}, has = (id) => R[id] && R[id].length, reg = (k) => api.regions[k] || k;
    const g = [
      ['RLCS', [['worlds', 'World Championship'], ['major', 'Majors'], ['kickoff', 'Kick-Off']].concat(REGIONS.map((k) => ['open:' + k, reg(k) + ' Opens']), REGIONS.map((k) => ['league:' + k, reg(k) + ' League Play']), REGIONS.map((k) => ['lcq:' + k, reg(k) + ' Last Chance Qualifier']))],
      ['1v1 and 2v2', [['sidew1', '1v1 World Championship'], ['sidew2', '2v2 World Championship']].concat(SIDE_REGIONS.map((k) => ['side1:' + k, reg(k) + ' 1v1 Open']), SIDE_REGIONS.map((k) => ['side2:' + k, reg(k) + ' 2v2 Open']), [['feer:fs1', 'Feer 1v1 Showmatch'], ['feer:fs2', 'Feer 1v1 Invitational']])],
      ['Club events', [['ewc', 'Esports World Cup']]],
      ['Off-season cups', CUPS.map((c) => ['cup:' + c.id, c.name + ' · ' + c.region])],
      ['National teams', Object.keys(NATION_EVENTS).map((k) => ['nat:' + k, NATION_EVENTS[k].name])],
    ];
    const named = new Set(g.flatMap(([, xs]) => xs.map(([id]) => id)));
    const odd = Object.keys(R).filter((id) => has(id) && !named.has(id)); // e.g. a Feer event added later
    if (odd.length) g.push(['Other', odd.map((id) => [id, id])]);
    return g.map(([n, xs]) => [n, xs.filter(([id]) => has(id))]).filter(([, xs]) => xs.length);
  }
  /** History tab: pick a competition, see every winner and the most successful names in it. */
  function rollHTML() {
    const groups = rollGroups(), all = groups.flatMap(([, xs]) => xs);
    if (!all.length) return `<section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Roll of honour</h3><p class="muted" style="font-size:13px">Every competition's winners are listed here once its first event is played.</p></div></section>`;
    const ui = api.state.ui, sel = all.some(([id]) => id === ui.roll) ? ui.roll : all[0][0], name = all.find(([id]) => id === sel)[1];
    const L = C.roll[sel], side = /^side|^feer/.test(sel), nat = /^nat:/.test(sel), mine = !V() && C.user && C.teams[C.user] ? C.teams[C.user].name : null;
    const cnt = {};
    L.forEach((x) => { const k = x.w; const c = (cnt[k] = cnt[k] || { n: 0, last: x.s, f: x.f || '', c: x.c || '' }); c.n++; c.last = Math.max(c.last, x.s); });
    const best = Object.entries(cnt).sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last).slice(0, 6);
    const seasons = new Set(L.map((x) => x.s)).size;
    const isMe = (x) => mine && (x.wid === C.user || (!x.wid && x.w === mine));
    const rows = L.map((x) => `<tr class="${isMe(x) ? 'hl' : ''}"><td class="l"><b>${x.s}</b></td><td class="l">${esc(x.e || '')}</td><td class="l">🏆 ${x.f ? esc(x.f) + ' ' : ''}${x.wid && C.teams[x.wid] && !side ? `<button class="pd-link" data-action="career-club" data-id="${esc(x.wid)}">${esc(x.w)}</button>` : `<b>${esc(x.w)}</b>`}${side && x.c ? ` <span class="muted">· ${esc(x.c)}</span>` : ''}</td><td class="l">${x.rf ? esc(x.rf) + ' ' : ''}${esc(x.r || '—')}</td></tr>`).join('');
    const pick = `<label class="rl-pick"><span class="tile-kicker">Competition</span><select class="select" data-career-roll="1" aria-label="Competition">${groups.map(([g, xs]) => `<optgroup label="${esc(g)}">${xs.map(([id, n]) => `<option value="${esc(id)}" ${id === sel ? 'selected' : ''}>${esc(n)} (${C.roll[id].length})</option>`).join('')}</optgroup>`).join('')}</select></label>`;
    const lead = best[0];
    return `<section class="fc-panel rl-roll"><div class="fc-panel-body"><div class="rl-top"><div><h3 class="fc-h">Roll of honour</h3><p class="help">Every winner of every competition in this career. Pick one to see its full history.</p></div>${pick}</div>
      <div class="rl-hero"><div><small>${esc(name)}</small><b>${L.length} edition${L.length === 1 ? '' : 's'} · ${seasons} season${seasons === 1 ? '' : 's'}</b></div>${lead ? `<div><small>Most ${nat ? 'titles' : 'wins'}</small><b>${lead[1].f ? esc(lead[1].f) + ' ' : ''}${esc(lead[0])} · ${lead[1].n}</b></div>` : ''}<div><small>Holder</small><b>${L[0].f ? esc(L[0].f) + ' ' : ''}${esc(L[0].w)}${rollStreak(L) >= 2 ? ` · ${rollStreak(L)} in a row` : ''}</b></div>${(() => { let bi = 0, bn = 0; for (let i = 0; i < L.length; i++) { if (i && L[i].w === L[i - 1].w) continue; const n = rollStreak(L, i); if (n > bn) { bn = n; bi = i; } } return bn >= 2 ? `<div><small>Longest run</small><b>${esc(L[bi].w)} · ${bn} straight</b></div>` : ''; })()}</div>
      <div class="fc-grid2 rl-grid"><div class="table-wrap"><table class="st"><thead><tr><th class="l">Season</th><th class="l">Event</th><th class="l">Winner</th><th class="l">Runner-up</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div><div class="tile-kicker">Most successful</div><div class="leader-list">${best.map(([n, c], i) => `<div class="leader"><span class="rk">${i + 1}</span><span class="who"><b>${c.f ? esc(c.f) + ' ' : ''}${esc(n)}</b><small>${side && c.c ? esc(c.c) + ' · ' : ''}last won ${c.last}</small></span><span class="val">${c.n}</span></div>`).join('')}</div>
        ${mine ? clubHonours(mine) : ''}</div></div></div></section>`;
  }
  /** A club's honours from the roll of honour: [[competition, wins, seasons]], 3v3 titles first. */
  function honoursOf(cid, name) {
    const out = [];
    rollGroups().forEach(([, xs]) => xs.forEach(([id, n]) => { const w = C.roll[id].filter((x) => x.wid === cid || (!x.wid && x.w === name) || (x.c && x.c.split(' / ').includes(name))); if (w.length) out.push([n, w.length, w.map((x) => x.s), /^(side|feer|nat)/.test(id)]); }));
    return out;
  }
  const honoursRows = (out) => out.map(([n, k, ss]) => `<div class="kv"><span>${esc(n)}</span><b>${k}× <small class="muted">${[...new Set(ss)].sort().join(', ')}</small></b></div>`).join('');
  /** Your club's honours, counted from the roll of honour. */
  function clubHonours(mine) {
    const out = honoursOf(C.user, mine);
    return `<div class="tile-kicker" style="margin-top:14px">${esc(mine)} honours</div>${out.length ? honoursRows(out) : '<p class="muted" style="font-size:13px">No titles yet.</p>'}`;
  }
  /** The run a competition's holder is on: how many editions in a row the same name has won. */
  const rollStreak = (L, i) => { let n = 0; i = i || 0; while (L[i + n] && L[i + n].w === L[i].w) n++; return n; };
  /** Dynasties: news when a club wins the same competition three or more times running, or ends such a run. */
  function rollStreakNews(st, region, L) {
    const n = rollStreak(L), prev = L[1] && L[1].w !== L[0].w ? rollStreak(L, 1) : 0;
    const global3 = ['worlds', 'major', 'kickoff', 'ewc', 'sidew', 'nation', 'show'].includes(st.type);
    const local = st.type === 'open' || st.type === 'lcq' ? region === homeReg() : st.type === 'side' ? region === sideHome() : st.type === 'cup' ? (cupById(region) || {}).region === homeReg() : false;
    const mine = !V() && L[0].wid === C.user;
    if (!global3 && !local && !mine) return;
    const cid = rollComp(st, region), named = rollGroups().flatMap(([, xs]) => xs).find(([x]) => x === cid);
    const comp = (named ? named[1] : rollLabel(L[0].e)).replace(/\s·\s[A-Z]+$/, '');
    const covered = ['open', 'major', 'worlds', 'kickoff', 'ewc'].includes(st.type); // js/careerx.js already reports these runs
    if (n >= 3 && !covered) news(mine ? 'trophy' : 'result', `👑 <b>${esc(L[0].w)}</b> win the ${esc(comp)} for the ${E.ordinal(n)} time in a row. ${n >= 5 ? 'A full-blown dynasty.' : n === 3 ? 'A hat-trick of titles.' : 'Nobody can stop them.'}`, { ev: st.key });
    else if (prev >= 3) news('result', `💥 <b>${esc(L[0].w)}</b> end ${esc(L[1].w)}’s run of ${prev} straight ${esc(comp)} titles.`, { ev: st.key });
  }

  /* ---------------- fans ----------------
     Every club has a fan base (C.fans[id]) that grows with results and titles and drifts down after flops.
     Your fans buy merchandise: income at the season review. */
  const FAN_BASE = [0, 25000, 80000, 250000, 700000, 1800000];
  function fansOf(cid) {
    C.fans = C.fans || {};
    if (C.fans[cid] == null) { const t = C.teams[cid]; if (!t) return 0; C.fans[cid] = Math.round(FAN_BASE[tierOf(cid)] * clamp(0.75 + (ovr(cid) - 75) / 40, 0.4, 1.5) * rnd(0.85, 1.15) / 100) * 100; }
    return C.fans[cid];
  }
  const fmtFans = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n));
  function fansAfterEvent(list, kind) {
    const big = ['major', 'worlds', 'ewc', 'kickoff'].includes(kind), n = list.length;
    list.forEach(({ id, place }) => {
      if (!C.teams[id]) return;
      const f = fansOf(id);
      const g = place === 1 ? (kind === 'worlds' ? 0.22 : big ? 0.1 : kind === 'cup' ? 0.03 : 0.04) : place === 2 ? (big ? 0.04 : 0.015) : place <= Math.max(4, n / 4) ? (big ? 0.015 : 0.005) : place > n * 0.75 ? -0.012 : 0;
      const gg = g > 0 && id === C.user ? g * (1 + 0.15 * facLv('studio')) : g;
      C.fans[id] = Math.max(2000, Math.round(f * (1 + gg * rnd(0.8, 1.2)) / 100) * 100);
    });
  }
  const merchRate = () => 0.03;

  /* ---------------- press conferences ----------------
     Before the Kick-Off, the Majors, the EWC and Worlds your manager faces the press. The answer moves the squad's
     morale and the fans; bold words are judged against the result (C.press[key] = { a, rival }). */
  const PRESS_TYPES = ['kickoff', 'major', 'ewc', 'worlds'];
  const pressKey = () => C.season + '|' + C.step;
  function pressOpen() {
    const st = step();
    return !V() && !P() && C.user && C.teams[C.user] && PRESS_TYPES.includes(st.type) && !(C.press && C.press[pressKey()]);
  }
  function pressQ() {
    const st = step(), rid = rivalId(), rv = rid && C.teams[rid] ? C.teams[rid].name : null, me = userTeam(), title = eventTitle(st, homeReg());
    const fav = (C.pred && C.pred.season === C.season && C.pred.champ === C.user);
    const q = fav ? `The pundits picked ${me.name} to win Worlds this season. Does that pressure get to the squad before the ${title}?`
      : st.type === 'worlds' ? `${me.name} are at the World Championship. What does success look like this week?`
      : rv ? `${rv} say they are the team to beat at the ${title}. Your response?`
      : `What are ${me.name} expecting from the ${title}?`;
    const A = [
      ['bold', 'We are here to win it.', 'Morale up, fans love it. Miss the top four and the board will remember.'],
      ['humble', 'One series at a time. We respect every team here.', 'A small boost and a calmer board.'],
      rv ? ['rival', `Ask ${rv} how their last final went.`, 'Fans go wild and hotheads fire up; the calm ones wince. Losing to them will hurt.'] : ['praise', 'Talk to my players: they are the best in the world.', 'A big morale lift for the squad.'],
    ];
    return { q, A, rv, rid };
  }
  function openPress() {
    if (!pressOpen()) return;
    const { q, A } = pressQ();
    api.openModal(`${api.modalHead('Press conference', esc(eventTitle(step(), homeReg())))}
      <div class="modal-body pc"><div class="pc-q"><span class="pc-mic" aria-hidden="true">🎙️</span><p>“${esc(q)}”</p></div>
        <div class="pc-list">${A.map(([k, t, d]) => `<button class="pc-a" data-action="career-press" data-v="${k}"><b>“${esc(t)}”</b><small>${esc(d)}</small></button>`).join('')}</div></div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Skip the press</button></div>`, { size: 'sm' });
  }
  function answerPress(a) {
    if (!pressOpen()) return;
    const { A, rid } = pressQ(), ans = A.find((x) => x[0] === a); if (!ans) return;
    const ro = userTeam().roster.map((id) => C.players[id]).filter(Boolean);
    const mood = (p, d) => { p.morale = clamp((p.morale == null ? 65 : p.morale) + d, 0, 100); };
    const fanUp = (r) => { C.fans[C.user] = Math.round(fansOf(C.user) * (1 + r) / 100) * 100; };
    if (a === 'bold') { ro.forEach((p) => mood(p, p.pers === 'quiet' ? 1 : 5)); fanUp(0.02); }
    else if (a === 'humble') { ro.forEach((p) => mood(p, 2)); C.board = clamp(C.board + 1, 0, 100); }
    else if (a === 'rival') { ro.forEach((p) => mood(p, p.pers === 'hothead' || p.pers === 'ambitious' ? 7 : p.pers === 'professional' || p.pers === 'quiet' ? -2 : 3)); fanUp(0.04); }
    else { ro.forEach((p) => mood(p, 6)); }
    (C.press = C.press || {})[pressKey()] = { a, rival: a === 'rival' ? rid : null };
    news('interview', `🎙️ The ${esc(userTeam().name)} manager before the ${esc(eventTitle(step(), homeReg()))}: “${esc(ans[1])}”`);
    if (X() && X().post) { try { X().post({ n: 'RL Esports News', h: 'rlesportsnews', c: '#f97316', v: true }, `${userTeam().name} manager: “${ans[1]}” 👀`); } catch (e) { /* social is optional */ } }
    api.closeModal(); save(); api.render(); api.toast('Answer given. The squad heard it.');
  }
  /** After the event: bold words and rival jibes come back around. */
  function pressVerdict(st, me, champ, list) {
    const pr = C.press && C.press[pressKey()]; if (!pr || pr.done || V() || !C.user) return;
    pr.done = true;
    const ro = userTeam().roster.map((id) => C.players[id]).filter(Boolean), mood = (d) => ro.forEach((p) => { p.morale = clamp((p.morale == null ? 65 : p.morale) + d, 0, 100); });
    const place = me ? me.place : 99;
    if (pr.a === 'bold') {
      if (place <= 2) { C.board = clamp(C.board + 4, 0, 100); C.fans[C.user] = Math.round(fansOf(C.user) * 1.03 / 100) * 100; news('career', `The manager promised a title run and ${esc(userTeam().name)} delivered. The board is impressed.`); }
      else if (place > 4) { C.board = clamp(C.board - 4, 0, 100); mood(-3); news('career', `“We are here to win it.” ${esc(userTeam().name)} went out ${me ? 'in ' + placeLabel(place, list) : 'early'}, and the press have not forgotten the quote.`); }
    } else if (pr.a === 'rival' && pr.rival && C.teams[pr.rival]) {
      const rv = list.find((x) => x.id === pr.rival), rn = C.teams[pr.rival].name;
      if (rv && me && rv.place < me.place) { mood(-6); news('career', `${esc(rn)} finished above ${esc(userTeam().name)} after the pre-event jibe. Their players made sure to mention it.`); }
      else if (rv && me && me.place < rv.place) { mood(3); C.fans[C.user] = Math.round(fansOf(C.user) * 1.02 / 100) * 100; news('career', `${esc(userTeam().name)} backed up the talk and finished above ${esc(rn)}.`); }
    }
  }

  /* ---------------- bootcamps ----------------
     In a transfer window or before a Major or Worlds you can send the squad to a bootcamp: it costs money and sharpens
     form (p.form, which feeds the live rating). The elite camp abroad can leave a player jet-lagged. */
  const CAMPS = {
    home: { n: 'Home bootcamp', d: 'A week of scrims at the team house.', cost: 10000, form: 0.8, mood: 2 },
    eu: { n: 'Training camp abroad', d: 'Two weeks in a gaming house, scrims against top European teams.', cost: 30000, form: 1.5, mood: 4 },
    elite: { n: 'Elite camp', d: 'Performance coaches, sports science and scrims with the world’s best. One player may struggle with jet lag.', cost: 75000, form: 2.4, mood: 5, risk: 0.3 },
  };
  const CAMP_TIER = [0, 0.4, 0.7, 1, 1.4, 1.9];
  const campCost = (k) => Math.round(CAMPS[k].cost * CAMP_TIER[tierOf(C.user)] / 1000) * 1000;
  const campOpen = () => !V() && !P() && C.user && C.teams[C.user] && ['window', 'major', 'worlds'].includes(step().type) && !(C.camp && C.camp[pressKey()]);
  function openCamp() {
    if (!campOpen()) return;
    const me = userTeam();
    api.openModal(`${api.modalHead('Bootcamp', `Budget ${money(me.budget)} · form lasts a few events and fades`)}
      <div class="modal-body pc"><div class="pc-list">${Object.entries(CAMPS).map(([k, c]) => { const cost = campCost(k), ok = me.budget >= cost; return `<button class="pc-a" data-action="career-camp" data-v="${k}" ${ok ? '' : 'disabled'}><b>${esc(c.n)} · ${money(cost)}</b><small>${esc(c.d)} Form +${c.form} for the starters${c.risk ? ', ' + Math.round(c.risk * 100) + '% jet-lag risk' : ''}.${ok ? '' : ' Not enough budget.'}</small></button>`; }).join('')}</div></div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Not now</button></div>`, { size: 'sm' });
  }
  function doCamp(k) {
    const c = CAMPS[k], me = userTeam(), cost = c && campCost(k);
    if (!c || !campOpen() || me.budget < cost) return;
    me.budget -= cost; C.seasonFin.camps = (C.seasonFin.camps || 0) + cost;
    const ro = me.roster.map((id) => C.players[id]).filter(Boolean), starters = ro.slice(0, 3);
    starters.forEach((p) => { p.form = clamp(Math.round(((p.form || 0) + c.form) * 10) / 10, -5, 5); });
    ro.forEach((p) => { p.morale = clamp((p.morale == null ? 65 : p.morale) + c.mood, 0, 100); });
    let lag = null;
    if (c.risk && Math.random() < c.risk) { lag = starters[ri(0, starters.length - 1)]; if (lag) lag.form = clamp(Math.round((lag.form - c.form - 1) * 10) / 10, -5, 5); }
    (C.camp = C.camp || {})[pressKey()] = k;
    bump();
    news('career', `🏕️ ${esc(me.name)} head to a ${esc(c.n.toLowerCase())} (${money(cost)}). ${starters.map((p) => esc(p.name)).join(', ')} come back sharper.${lag ? ` ${esc(lag.name)} struggled with jet lag and looks off the pace.` : ''}`);
    api.closeModal(); save(); api.render(); api.toast(lag ? 'Camp done, but ' + lag.name + ' is jet-lagged.' : 'Camp done: the starters are in form.');
  }
  /** The manager's optional actions for this step, shown under the next-event panel. */
  /* ---------------- forecast and season preview ----------------
     Forecast: the next club event played a few hundred times with the match engine (window.RLOdds in app.js).
     Season preview: favourites, players to watch and your outlook before a season starts. */
  const myClub = () => (P() ? C.players[C.pro.pid].team || null : V() ? null : C.user);
  function forecastEv() {
    const st = step();
    if (!['open', 'lcq', 'kickoff', 'major', 'ewc', 'worlds', 'cup'].includes(st.type)) return null;
    const cup = st.type === 'cup' ? cupOf(myClub() || '') || null : null;
    if (st.type === 'cup' && !cup) return null;
    const reg = cup ? cup.id : homeReg(), ev = eventCfg(st, reg);
    return ev && ev.cfg && ev.cfg.size >= 2 && ev.cfg.teams.length === ev.cfg.size ? { cfg: ev.cfg, title: eventTitle(st, reg) } : null;
  }
  function openForecast() {
    const f = forecastEv(); if (!f || !global.RLOdds) { api.toast('No forecast for this step.'); return; }
    global.RLOdds.open(Object.assign({}, f.cfg, { managed: null }), { title: 'Forecast · ' + f.title, mark: myClub(), sub: 'Who is likely to win, from hundreds of simulated runs of this event with today’s rosters and form.' });
  }
  function openPreview() {
    const all = Object.values(C.teams).filter((t) => (t.roster || []).length >= 3).map((t) => teamObj(t.id)).filter(Boolean).sort((a, b) => b.ovr - a.ovr);
    const tb = (t) => api.badge(t, 'sm');
    const power = all.slice(0, 8).map((t, i) => `<div class="sp-row"><i>${i + 1}</i>${tb(t)}<b>${esc(t.name)}</b><small>${esc(t.region)}</small><em>${t.ovr}</em></div>`).join('');
    const regs = REGIONS.map((r) => { const xs = all.filter((t) => t.region === r); if (!xs.length) return ''; return `<div class="sp-reg"><small>${esc(api.regions[r])}</small><span>${tb(xs[0])}<b>${esc(xs[0].name)}</b><em>${xs[0].ovr}</em></span>${xs[1] ? `<span class="ch">${tb(xs[1])}<b>${esc(xs[1].name)}</b><em>${xs[1].ovr}</em></span>` : ''}</div>`; }).join('');
    const pl = Object.values(C.players).filter((p) => p.team && C.teams[p.team] && !p.sub);
    const nm = (p) => `${p.flag ? p.flag + ' ' : ''}${esc(p.name)}`;
    const stars = pl.slice().sort((a, b) => b.rating - a.rating).slice(0, 5).map((p) => `<div class="sp-row"><b>${nm(p)}</b><small>${esc(C.teams[p.team].name)}</small><em>${p.rating}</em></div>`).join('');
    const brk = pl.filter((p) => p.age <= 21 && p.rating >= 64 && p.pot > p.rating).sort((a, b) => (b.pot - b.rating) - (a.pot - a.rating) || b.rating - a.rating).slice(0, 5).map((p) => `<div class="sp-row"><b>${nm(p)}</b><small>${p.age} · ${esc(C.teams[p.team].name)}</small><em>${p.rating}<i>→${p.pot}</i></em></div>`).join('');
    const mc = myClub(), me = mc && C.teams[mc] ? teamObj(mc) : null;
    const meRank = me ? all.filter((t) => t.region === me.region).indexOf(all.find((t) => t.id === me.id)) + 1 : 0;
    const fmt = (C.rules && C.rules.presetName) || (C.world ? C.worldName : 'RLCS calendar');
    const nEv = SCH().filter((x) => ['open', 'major', 'kickoff', 'ewc', 'worlds', 'lcq', 'nation', 'cup', 'side', 'sidew', 'show'].includes(x.type)).length;
    const mine = me ? `<div class="sp-me">${tb(me)}<div><small>${P() ? 'Your club' : 'Your club'}</small><b>${esc(me.name)}</b><span>${me.ovr} OVR · ${E.ordinal(meRank)} strongest in ${esc(api.regions[me.region])}</span></div>${!P() && C.objectives && C.objectives.length ? `<ul>${C.objectives.map((o) => `<li>${esc(o.t)}</li>`).join('')}</ul>` : ''}</div>` : '';
    api.openModal(`${api.modalHead('Season preview · RLCS ' + C.season, esc(fmt) + ' · ' + nEv + ' events · ' + all.length + ' clubs')}
      <div class="modal-body sp-body">${mine}
        <div class="sp-grid"><section><h3>Power ranking</h3>${power}</section><section><h3>Stars</h3>${stars}<h3 class="sp-h2">Breakout picks</h3>${brk || '<p class="muted">No young risers this year.</p>'}</section></div>
        <section><h3>Favourite and challenger in every region</h3><div class="sp-regs">${regs}</div></section></div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Close</button>${SCH().some((x) => x.type === 'worlds') ? '<button class="btn primary" data-action="career-preview-odds">Projected Worlds odds</button>' : ''}</div>`, { size: 'lg', cls: 'sp-modal' });
  }
  function previewOdds() {
    const w = SCH().find((x) => x.type === 'worlds'); if (!w || !global.RLOdds) return;
    const ev = eventCfg(w);
    if (!ev.cfg.size) return;
    global.RLOdds.open(Object.assign({}, ev.cfg, { managed: null }), { title: 'Projected Worlds odds · ' + C.season, mark: myClub(), sub: 'If Worlds were played with today’s standings and rosters. Transfers, form and the season will change it.' });
  }
  /** The forecast card (your chances, worked out in the background) and the season preview card. */
  function forecastHTML() {
    const f = forecastEv(), early = C.step <= 1;
    const prev = `<button class="fc-prev${early ? ' hot' : ''}" data-action="career-preview-season"><span class="fc-prev-ic">📰</span><span><b>${early ? 'Season preview is out' : 'Season preview'}</b><small>${early ? 'Favourites, stars, breakout picks and your outlook for ' + C.season : 'Power ranking, stars and projected Worlds odds'}</small></span>${global.RLIcon ? global.RLIcon('right') : '›'}</button>`;
    if (!f || !global.RLOdds) return `<div class="fc-fore">${prev}</div>`;
    const key = ['career', C.season, C.step, f.title, f.cfg.teams.join(',')].join('|');
    setTimeout(() => { const el = document.querySelector('.fc-fq'); if (el && el.dataset.k === key) global.RLOdds.quick(el, key, Object.assign({}, f.cfg, { managed: null }), { mark: myClub(), n: 120 }); }, 30);
    return `<div class="fc-fore"><div class="fc-fc"><div class="fc-fc-h"><span>📊 Forecast</span><button class="fc-fc-all" data-action="career-forecast">Full forecast ${global.RLIcon ? global.RLIcon('right') : '›'}</button></div><small class="fc-fc-t">${esc(f.title.replace(/^RLCS \d{4} · /, ''))}</small><div class="fc-fq" data-k="${esc(key)}"></div></div>${prev}</div>`;
  }
  function clubActionsHTML() {
    if (V() || P() || !C.user) return '';
    const b = [];
    if (pressOpen()) b.push(`<button class="btn sm" data-action="career-press-open">🎙️ Press conference</button>`);
    else if (C.press && C.press[pressKey()]) b.push(`<span class="ca-done">🎙️ Press done</span>`);
    if (campOpen()) b.push(`<button class="btn sm" data-action="career-camp-open">🏕️ Bootcamp</button>`);
    else if (C.camp && C.camp[pressKey()]) b.push(`<span class="ca-done">🏕️ ${esc(CAMPS[C.camp[pressKey()]].n)}</span>`);
    return b.length ? `<div class="ca-row"><small>Club actions</small>${b.join('')}</div>` : '';
  }


  /* ---------------- club facilities: one-off builds with a running cost, each with a lasting effect ---------------- */
  const FAC = {
    train: { n: 'Training ground', ico: '🏋️', d: 'Young players in your squad (23 and under) improve faster.', fx: (l) => `+${l * 10}% development` },
    studio: { n: 'Content studio', ico: '🎥', d: 'Your club grows its fanbase faster and sells more merchandise.', fx: (l) => `+${l * 15}% fan growth · +${l * 10}% merch` },
    lounge: { n: 'Player lounge', ico: '🛋️', d: 'Players settle at a happier mood and are slower to ask to leave.', fx: (l) => `mood settles at ${65 + l * 5}` },
  };
  const FAC_COST = [150000, 350000, 700000], FAC_UPKEEP = 40000;
  const facLv = (k) => (C && C.fac && C.fac[k]) || 0;
  const facOn = () => C && C.user && !V() && !P();
  const facUpkeep = () => Object.keys(FAC).reduce((s, k) => s + facLv(k) * FAC_UPKEEP, 0);
  function facilitiesHTML() {
    if (!facOn()) return '';
    const me = userTeam();
    const cards = Object.entries(FAC).map(([k, f]) => {
      const l = facLv(k), max = l >= FAC_COST.length, cost = max ? 0 : FAC_COST[l], ok = me.budget >= cost;
      return `<div class="fac-card${l ? ' built' : ''}"><div class="fac-top"><span class="fac-ico" aria-hidden="true">${f.ico}</span><div><b>${esc(f.n)}</b><div class="fac-pips" role="img" aria-label="Level ${l} of 3">${[1, 2, 3].map((i) => `<i class="${i <= l ? 'on' : ''}"></i>`).join('')}</div></div></div>
        <p>${esc(f.d)}</p><div class="fac-fx">${l ? esc(f.fx(l)) : 'Not built yet'}${max ? '' : `<small>next: ${esc(f.fx(l + 1))}</small>`}</div>
        ${max ? '<span class="fac-max">Fully built</span>' : `<button class="btn sm${ok ? ' primary' : ''}" data-action="career-fac" data-v="${k}" ${ok ? '' : 'disabled'}>${l ? 'Upgrade' : 'Build'} · ${money(cost)}</button>`}</div>`;
    }).join('');
    const up = facUpkeep();
    return `<section class="fc-panel fac"><div class="fc-panel-body"><h3 class="fc-h">Facilities <span class="pill">${up ? money(up) + ' upkeep / season' : 'none built'}</span></h3>
      <p class="muted fac-note">Each level costs ${money(FAC_UPKEEP)} a season to run, paid with salaries at the end of the season.</p><div class="fac-grid">${cards}</div></div></section>`;
  }
  function buildFac(k) {
    const me = userTeam(), l = facLv(k);
    if (!facOn() || !FAC[k] || l >= FAC_COST.length || me.budget < FAC_COST[l]) return;
    me.budget -= FAC_COST[l]; C.fac = C.fac || {}; C.fac[k] = l + 1;
    C.seasonFin.facilities = (C.seasonFin.facilities || 0) + FAC_COST[l];
    news('career', `${FAC[k].ico} <b>${esc(me.name)}</b> ${l ? 'upgraded the' : 'opened a new'} <b>${esc(FAC[k].n.toLowerCase())}</b> (level ${l + 1}).`);
    save(); api.toast && api.toast(`${FAC[k].n} level ${l + 1} ready`); api.render();
  }

  /* ---------------- club trends: one snapshot per calendar step ---------------- */
  function snapTrend() {
    if (!facOn() || !C.teams[C.user]) return;
    const me = userTeam(), reg = me.region, rank = standings(reg, 'season').indexOf(C.user) + 1;
    C.trend = C.trend || [];
    const last = C.trend[C.trend.length - 1], row = { s: C.season, k: C.step, b: me.budget, o: ovr(C.user), f: fansOf(C.user), r: rank || null };
    if (last && last.s === row.s && last.k === row.k) C.trend[C.trend.length - 1] = row; else C.trend.push(row);
    if (C.trend.length > 160) C.trend.splice(0, C.trend.length - 160);
  }
  function spark(rows, key, o) {
    const pts = rows.map((r, i) => [i, r[key]]).filter((p) => p[1] != null);
    if (pts.length < 2) return '<div class="tr-empty">Builds up as the season goes on</div>';
    const W = 240, H = 64, pad = 4, vs = pts.map((p) => p[1]);
    let lo = Math.min(...vs), hi = Math.max(...vs); if (hi === lo) { hi += 1; lo -= 1; }
    const n = rows.length - 1 || 1, x = (i) => pad + (i / n) * (W - pad * 2), y = (v) => (o.inv ? pad + ((v - lo) / (hi - lo)) * (H - pad * 2) : H - pad - ((v - lo) / (hi - lo)) * (H - pad * 2));
    const line = pts.map((p, j) => (j ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join(' ');
    const area = `${line} L${x(pts[pts.length - 1][0]).toFixed(1)} ${H} L${x(pts[0][0]).toFixed(1)} ${H} Z`;
    const seasons = rows.map((r, i) => (i && r.s !== rows[i - 1].s ? `<line class="tr-sep" x1="${x(i)}" x2="${x(i)}" y1="0" y2="${H}"/>` : '')).join('');
    const hits = pts.map((p) => { const r = rows[p[0]]; return `<g class="tr-pt"><rect x="${(x(p[0]) - W / n / 2).toFixed(1)}" y="0" width="${Math.max(4, W / n).toFixed(1)}" height="${H}"/><circle cx="${x(p[0]).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="4"/><title>${r.s} · ${esc(o.fmt(p[1]))}</title></g>`; }).join('');
    const lp = pts[pts.length - 1];
    return `<svg class="tr-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(o.label)} over time">${seasons}<path class="tr-area" d="${area}"/><path class="tr-line" d="${line}"/><circle class="tr-end" cx="${x(lp[0]).toFixed(1)}" cy="${y(lp[1]).toFixed(1)}" r="3.5"/>${hits}</svg>`;
  }
  function trendsHTML() {
    if (!facOn()) return '';
    snapTrend();
    const rows = C.trend || [], first = rows[0] || {}, last = rows[rows.length - 1] || {};
    const M = [['b', 'Budget', money, false], ['o', 'Squad rating', (v) => String(v), false], ['f', 'Fans', fmtFans, false], ['r', 'Region rank', (v) => '#' + v, true]];
    const tiles = M.map(([k, l, fmt, inv]) => {
      const a = first[k], b = last[k], d = a != null && b != null ? b - a : 0, good = inv ? d < 0 : d > 0, bad = inv ? d > 0 : d < 0;
      const delta = d ? `<span class="tr-d ${good ? 'up' : bad ? 'down' : ''}">${good ? '▲' : '▼'} ${esc(k === 'r' ? String(Math.abs(d)) + ' places' : k === 'b' ? money(Math.abs(d)) : k === 'f' ? fmtFans(Math.abs(d)) : String(Math.abs(d)))}</span>` : '<span class="tr-d">no change</span>';
      return `<div class="tr-tile"><small>${esc(l)}</small><b>${b != null ? esc(fmt(b)) : '–'}</b>${delta}${spark(rows, k, { inv, fmt, label: l })}</div>`;
    }).join('');
    const since = rows.length ? `since ${first.s === last.s ? 'the start of ' + first.s : first.s}` : '';
    const table = `<details class="tr-table"><summary>Show as a table</summary><div class="table-wrap"><table class="st"><thead><tr><th class="l">Season</th><th>Budget</th><th>Rating</th><th>Fans</th><th>Rank</th></tr></thead><tbody>${rows.slice(-24).reverse().map((r) => `<tr><td class="l">${r.s}</td><td>${money(r.b)}</td><td>${r.o}</td><td>${fmtFans(r.f)}</td><td>${r.r ? '#' + r.r : '–'}</td></tr>`).join('')}</tbody></table></div></details>`;
    return `<section class="fc-panel tr"><div class="fc-panel-body"><h3 class="fc-h">Club trends <span class="pill">${esc(since)}</span></h3><div class="tr-grid">${tiles}</div>${table}</div></section>`;
  }

  /* ---------------- to-do: what needs the manager's attention right now ---------------- */
  function todoHTML() {
    if (!facOn() || !C.teams[C.user]) return '';
    const me = userTeam(), ro = me.roster.map((id) => C.players[id]).filter(Boolean), T = [];
    const add = (ico, t, act, v, tone) => T.push(`<button class="td-i ${tone || ''}" data-action="${act}"${v ? ` data-v="${v}"` : ''}><span aria-hidden="true">${ico}</span><span>${t}</span><svg class="ic" aria-hidden="true"><use href="#i-right"></use></svg></button>`);
    if (ro.length < 3) add('🚨', `Only <b>${ro.length}</b> players: sign ${3 - ro.length} more`, 'career-tab', 'transfers', 'hot');
    if (me.budget < 0) add('💸', `Budget is <b>${money(me.budget)}</b>`, 'career-tab', 'office', 'hot');
    const out = ro.filter((p) => p.wantsOut);
    if (out.length) add('😤', `<b>${esc(out[0].name)}</b>${out.length > 1 ? ` and ${out.length - 1} more` : ''} want${out.length > 1 ? '' : 's'} to leave`, 'career-tab', 'squad', 'hot');
    const low = ro.filter((p) => !p.wantsOut && p.morale != null && p.morale < 40);
    if (low.length) add('😟', `<b>${low.length}</b> unhappy player${low.length > 1 ? 's' : ''}`, 'career-tab', X() ? 'tactics' : 'squad', 'warn');
    const exp = ro.filter((p) => p.contract <= 1);
    if (exp.length) add('📝', `<b>${exp.length}</b> contract${exp.length > 1 ? 's' : ''} ending this season`, 'career-tab', 'squad', 'warn');
    if (pressOpen()) add('🎙️', 'Press conference waiting', 'career-press-open');
    if (campOpen()) add('🏕️', 'Bootcamp available before the event', 'career-camp-open');
    if (isWindow()) add('🔁', 'Transfer window is open', 'career-tab', 'transfers');
    const u = unreadCount(); if (u) add('📰', `<b>${u}</b> unread news`, 'career-view', 'news');
    const cheap = Object.keys(FAC).find((k) => facLv(k) < FAC_COST.length && me.budget - FAC_COST[facLv(k)] > 400000);
    if (cheap && T.length < 6) add(FAC[cheap].ico, `You can afford the <b>${esc(FAC[cheap].n.toLowerCase())}</b>`, 'career-of', 'money');
    if (!T.length) return `<div class="td td-ok"><span aria-hidden="true">✅</span> Nothing needs your attention. Ready for the next step.</div>`;
    return `<section class="td" aria-label="To do"><div class="td-h"><b>To do</b><span class="pill">${T.length}</span></div><div class="td-list">${T.join('')}</div></section>`;
  }

  /* ---------------- club season log and club profiles ---------------- */
  /** End of season: one line per club in C.seasonLog[id] — region rank, points, Worlds finish, 3v3 titles. */
  function logClubSeason() {
    C.seasonLog = C.seasonLog || {};
    const wTop = (C.results.w && C.results.w.top) || [];
    const titles = {};
    Object.entries(C.roll || {}).forEach(([k, rows]) => { if (/^(side|feer|nat)/.test(k)) return; rows.forEach((x) => { if (x.s === C.season && x.wid) titles[x.wid] = (titles[x.wid] || 0) + 1; }); });
    REGIONS.forEach((r) => standings(r, 'season').forEach((id, i, all) => {
      const L = (C.seasonLog[id] = C.seasonLog[id] || []);
      if (L[0] && L[0].s === C.season) return;
      const w = wTop.find((x) => x.id === id);
      L.unshift({ s: C.season, rr: i + 1, of: all.length, pts: (C.points[id] || {}).season || 0, w: w ? placeLabel(w.place, wTop) : '', t: titles[id] || 0, ovr: ovr(id) });
      if (L.length > 40) L.length = 40;
    }));
  }
  function openClub(id) {
    const tm = C.teams[id]; if (!tm) return;
    const to = teamObj(id), L = (C.seasonLog || {})[id] || [], hon = honoursOf(id, tm.name);
    const ps = tm.roster.map((pid) => C.players[pid]).filter(Boolean);
    const t3 = hon.filter((x) => !x[3]).reduce((a, x) => a + x[1], 0), side = hon.filter((x) => x[3]).reduce((a, x) => a + x[1], 0);
    const wc = (C.roll && C.roll.worlds || []).filter((x) => x.wid === id || (!x.wid && x.w === tm.name)).length;
    const rank = standings(tm.region, 'season').indexOf(id) + 1, pts = (C.points[id] || {}).season || 0;
    const best = L.length ? Math.min(...L.map((x) => x.rr)) : 0;
    const h = !V() && id !== C.user && C.h2h && C.h2h[id];
    const rival = !V() && rivalId() === id;
    const runs = Object.entries(C.roll || {}).map(([k, rows]) => [k, rows]).filter(([, rows]) => rows[0] && (rows[0].wid === id || rows[0].w === tm.name)).map(([k, rows]) => [rollGroups().flatMap(([, xs]) => xs).find(([x]) => x === k), rollStreak(rows)]).filter(([c, n]) => c && n >= 2);
    const stat = (l, v) => `<div><small>${l}</small><b>${v}</b></div>`;
    const logRows = [`<tr class="hl"><td class="l"><b>${C.season}</b> <span class="muted">now</span></td><td>${rank ? E.ordinal(rank) : '—'}</td><td>${pts}</td><td>—</td><td>—</td><td>${ovr(id)}</td></tr>`].concat(L.map((x) => `<tr><td class="l"><b>${x.s}</b></td><td>${E.ordinal(x.rr)}${x.rr === 1 ? ' 🥇' : ''}</td><td>${x.pts}</td><td>${x.w ? (x.w === '1st' ? '🏆 Champions' : esc(x.w)) : '—'}</td><td>${x.t || '—'}</td><td>${x.ovr || '—'}</td></tr>`)).join('');
    api.openModal(`${api.modalHead(tm.name, `${esc(api.regions[tm.region] || tm.region)} · ${esc(tierName(tierOf(id)))} · OVR ${to.ovr}${rival ? ' · ⚔️ your rivals' : ''}`)}
      <div class="modal-body cp">
        <div class="cp-head" style="--tc:${tm.color || '#1F8BFF'}">${api.badge(to, 'xl')}<div class="fc-stats cp-stats">${stat('3v3 titles', t3)}${stat('World titles', wc)}${stat('1v1/2v2 titles', side)}${stat('Fans', fmtFans(fansOf(id)))}${stat('Best region finish', best ? E.ordinal(Math.min(best, rank || 99)) : rank ? E.ordinal(rank) : '—')}</div></div>
        ${runs.length ? `<p class="cp-runs">${runs.map(([c, n]) => `👑 ${n} straight <b>${esc(c[1])}</b>`).join(' · ')}</p>` : ''}
        <div class="fc-grid2 cp-grid"><div><div class="tile-kicker">Honours</div>${hon.length ? honoursRows(hon) : '<p class="muted" style="font-size:13px">No titles in this career yet.</p>'}
          ${h ? `<div class="tile-kicker" style="margin-top:14px">Against ${esc(userTeam().name)}</div><div class="kv"><span>Series</span><b>${h.l}–${h.w} <small class="muted">(their wins first)</small></b></div><div class="kv"><span>Games</span><b>${h.gl}–${h.gw}</b></div>` : ''}</div>
          <div><div class="tile-kicker">Squad</div>${ps.map((p, i) => `<div class="kv"><span>${p.flag || ''} ${esc(p.name)} <small class="muted">${i < 3 ? 'starter' : 'sub'} · ${ageLabel(p)}</small></span><b>${p.rating}</b></div>`).join('') || '<p class="muted">No players.</p>'}</div></div>
        <div class="tile-kicker" style="margin-top:14px">Season by season</div>
        <div class="table-wrap"><table class="st"><thead><tr><th class="l">Season</th><th>Region</th><th>Points</th><th>Worlds</th><th>Titles</th><th>OVR</th></tr></thead><tbody>${logRows}</tbody></table></div>
        ${L.length ? '' : '<p class="help">Finishes are logged at the end of each season.</p>'}
      </div>
      <div class="modal-foot"><button class="btn primary" data-action="close-modal">Close</button></div>`, { size: 'md' });
  }

  /* ---------------- pre-season predictions ----------------
     At the start of every season the pundits name a world champion, an MVP, a breakout player and each region's top three
     (team rating with a little noise, so they are often wrong). The season review marks every call. */
  function makePredictions() {
    const ok = (id) => C.teams[id] && C.teams[id].roster.length >= 3;
    const score = {}; Object.keys(C.teams).filter(ok).forEach((id) => (score[id] = ovr(id) + rnd(-2.5, 2.5)));
    const by = (a, b) => score[b] - score[a];
    const regions = {}; REGIONS.forEach((r) => { regions[r] = regionTeams(r).filter(ok).sort(by).slice(0, 3); });
    const champ = Object.keys(score).sort(by)[0];
    const live = Object.values(C.players).filter((p) => p.team && !p.retired && !p.solo);
    const pk = {}; live.forEach((p) => (pk[p.id] = p.rating + rnd(0, 2.5)));
    const mvp = live.slice().sort((a, b) => pk[b.id] - pk[a.id])[0];
    const yk = {}; live.forEach((p) => (yk[p.id] = (p.age <= 20 ? 1 : -99) + ((p.pot || p.rating) - p.rating) * 0.8 + p.rating * 0.25 + rnd(0, 2)));
    const young = live.slice().sort((a, b) => yk[b.id] - yk[a.id])[0];
    let me = 0;
    if (!V() && C.user && C.teams[C.user]) { const rr = regionTeams(C.teams[C.user].region).filter((id) => ok(id) || id === C.user); score[C.user] = score[C.user] || ovr(C.user); me = rr.sort(by).indexOf(C.user) + 1; }
    C.pred = { season: C.season, champ, regions, mvp: mvp ? { id: mvp.id, name: mvp.name } : null, young: young ? { id: young.id, name: young.name, r: young.rating } : null, me, reg: !V() && C.user ? C.teams[C.user].region : null };
  }
  /** Season review: mark every call and report how the pundits did. */
  function gradePredictions(mvp) {
    const P0 = C.pred; if (!P0 || P0.season !== C.season || P0.graded) return;
    const g = { champ: !!(C.results.w && C.results.w.champion === P0.champ), regions: {} };
    REGIONS.forEach((r) => { const act = standings(r, 'season').slice(0, 3); g.regions[r] = { win: act[0] === (P0.regions[r] || [])[0], hits: (P0.regions[r] || []).filter((id) => act.includes(id)).length, act }; });
    g.mvp = !!(mvp && P0.mvp && mvp.id === P0.mvp.id); g.mvpName = mvp ? mvp.name : '';
    const yp = P0.young && C.players[P0.young.id]; g.youngGain = yp ? yp.rating - P0.young.r : 0; g.young = g.youngGain >= 3;
    if (P0.me && C.user && C.teams[C.user]) g.meAct = standings(C.teams[C.user].region, 'season').indexOf(C.user) + 1;
    const calls = [g.champ, g.mvp, g.young].concat(REGIONS.map((r) => g.regions[r].win)), right = calls.filter(Boolean).length;
    g.right = right; g.total = calls.length; P0.graded = g;
    const meTxt = g.meAct ? (g.meAct < P0.me ? ` They had ${esc(userTeam().name)} ${E.ordinal(P0.me)} in ${esc(api.regions[P0.reg])}: you finished <b>${E.ordinal(g.meAct)}</b> and proved them wrong.` : g.meAct > P0.me ? ` They had ${esc(userTeam().name)} ${E.ordinal(P0.me)}; you finished ${E.ordinal(g.meAct)}.` : ` They called your ${E.ordinal(g.meAct)} place exactly.`) : '';
    news('info', `🎙️ The pundits got <b>${right} of ${g.total}</b> pre-season calls right${g.champ ? ', including the world champion' : ''}.${meTxt}`);
  }
  function predHTML() {
    const P0 = C.pred; if (!P0 || P0.season !== C.season) return '';
    const g = P0.graded, nm = (id) => (C.teams[id] ? C.teams[id].name : '—');
    const mark = (ok) => (g ? `<i class="pd-mk ${ok ? 'ok' : 'no'}" aria-label="${ok ? 'right' : 'wrong'}">${ok ? '✓' : '✗'}</i>` : '');
    const club = (id) => C.teams[id] ? `<button class="pd-club" data-action="career-club" data-id="${esc(id)}">${api.badge(teamObj(id), 'sm')}<span>${esc(nm(id))}</span></button>` : '—';
    const hr = homeReg(), regs = [hr].concat(REGIONS.filter((r) => r !== hr));
    const regCard = (r) => `<div class="pd-reg"><small>${esc(api.regions[r])}${g ? ` · ${g.regions[r].hits}/3` : ''}</small><ol>${(P0.regions[r] || []).map((id, i) => `<li>${club(id)}${i === 0 ? mark(g && g.regions[r].win) : ''}</li>`).join('')}</ol>${g ? `<span class="muted pd-act">Actual: ${g.regions[r].act.map((id) => esc(nm(id))).join(', ')}</span>` : ''}</div>`;
    return `<section class="fc-panel pd"><div class="fc-panel-body"><h3 class="fc-h">🎙️ Pundits’ predictions ${C.season}${g ? ` <span class="pill">${g.right}/${g.total} right</span>` : ''}</h3>
      <p class="help">${g ? 'The season is over: here is how the pre-season calls held up.' : 'Made before a ball was kicked. Marked at the season review.'}</p>
      <div class="pd-top">
        <div class="pd-pick"><small>World champion</small>${club(P0.champ)}${mark(g && g.champ)}${g && !g.champ && C.results.w ? `<span class="muted pd-act">Won by ${esc(nm(C.results.w.champion))}</span>` : ''}</div>
        <div class="pd-pick"><small>Season MVP</small><b>${esc(P0.mvp ? P0.mvp.name : '—')}</b>${mark(g && g.mvp)}${g && !g.mvp && g.mvpName ? `<span class="muted pd-act">It was ${esc(g.mvpName)}</span>` : ''}</div>
        <div class="pd-pick"><small>Breakout player</small><b>${esc(P0.young ? P0.young.name : '—')}</b>${mark(g && g.young)}${P0.young ? `<span class="muted pd-act">${P0.young.r}${g ? ' → ' + (P0.young.r + g.youngGain) : ' rating now'}</span>` : ''}</div>
        ${P0.me ? `<div class="pd-pick"><small>${esc(userTeam().name)}</small><b>${E.ordinal(P0.me)} in ${esc(P0.reg)}</b>${g && g.meAct ? `<span class="muted pd-act">Finished ${E.ordinal(g.meAct)}</span>` : ''}</div>` : ''}
      </div>
      <div class="pd-regs">${regs.slice(0, 2).map(regCard).join('')}</div>
      <details class="cup-more"><summary>Other regions</summary><div class="pd-regs">${regs.slice(2).map(regCard).join('')}</div></details>
    </div></section>`;
  }
  function runStep(userT) {
    const st = step();
    if (st.type === 'nl') { if (RT()) RT().run(st, userT, (c) => simInstant(c), archive); advance(); return; }
    const myReg = homeReg();
    if (st.type === 'nation') {
      const title = eventTitle(st), ev = eventCfg(st);
      if (userT) applyNation(userT, st, title);
      else if (ev.cfg.size) applyNation(simInstant(ev.cfg), st, title);
      advance(); return;
    }
    if (st.type === 'cup') {
      const mine = userT ? cupById(userT.career.cup) || cupHome() : null, cs = (c) => Object.assign({}, st, { prizes: cupPrizes(c, cupFields()[c.id].length) });
      if (V() && userT && mine) {
        // one watched cup finished: record it, and stay on this step while other watched cups are still to come
        applyEvent(userT, cs(mine), mine.id, eventTitle(st, mine.id));
        C.cupDone = { season: C.season, ids: cupDone().concat(mine.id) };
        if (cupHome()) return;
      }
      const done = V() ? cupDone() : [];
      cupsHeld().forEach((c) => { if (done.includes(c.id)) return; const title = eventTitle(st, c.id); if (userT && mine && c.id === mine.id) applyEvent(userT, cs(c), c.id, title); else applyEvent(simInstant(eventCfg(st, c.id).cfg, st.type), cs(c), c.id, title); });
      delete C.cupDone;
      if (!V() && !cupOf(C.user)) news('info', `${esc(userTeam().name)} had no off-season cup to play: ${clubCountry(C.user) ? 'there is none for their country' : 'their starting three have no shared nationality'} and they missed their region’s invitationals.`);
      advance(); return;
    }
    if (st.type === 'side') {
      SIDE_REGIONS.forEach((r) => { const title = eventTitle(st, r); if (r === myReg && userT) applySide(userT, st, r, title); else { const ev = eventCfg(st, r); if (ev.cfg.size) applySide(simInstant(ev.cfg), st, r, title); } });
      advance(); return;
    }
    if (st.type === 'sidew' || st.type === 'show') {
      const title = eventTitle(st);
      if (userT) applySide(userT, st, null, title);
      else { const ev = eventCfg(st); if (ev.cfg.size) { if (!V() && !ev.cfg.teams.some((id) => sideHas(id, C.user))) news('info', `No ${esc(userTeam().name)} player${st.mode === 2 ? 's' : ''} at the ${esc(title)}.`); applySide(simInstant(ev.cfg), st, null, title); } }
      advance(); return;
    }
    if (st.type === 'open' || st.type === 'lcq') {
      REGIONS.forEach((r) => {
        const title = eventTitle(st, r);
        if (r === myReg && userT) { applyEvent(userT, st, r, title); return; }
        const ev = eventCfg(st, r);
        if (r === myReg && st.type === 'open') noteQualifier(ev, title);
        if (r === myReg && st.type === 'lcq' && !V() && ev.cfg.size && !ev.cfg.teams.includes(C.user)) news('info', `${esc(userTeam().name)} are not in the ${esc(title)}.`);
        if (!ev.cfg.size) return; // a region without enough clubs (custom worlds) skips this event
        applyEvent(simInstant(ev.cfg, st.type), st, r, title);
      });
    } else {
      const title = eventTitle(st);
      if (userT) applyEvent(userT, st, null, title);
      else { const ev = eventCfg(st); if (!V() && !ev.cfg.teams.includes(C.user)) news('info', `${esc(userTeam().name)} did not qualify for the ${esc(title)}.`); applyEvent(simInstant(ev.cfg, st.type), st, null, title); }
    }
    advance();
  }
  function noteQualifier(ev, title) {
    if (V()) return;
    const q = ev.qualifier.find((x) => x[0] === C.user || x[1] === C.user);
    if (!q) return;
    if (ev.cfg.teams.includes(C.user)) news('info', `${esc(userTeam().name)} came through the qualifier for the ${esc(title)}.`);
    else news('info', `${esc(userTeam().name)} were knocked out of the ${esc(title)} qualifier by ${esc(C.teams[q[2]].name)}.`);
  }

  function advance() {
    const was = step().type; C.step++;
    if (C.step >= SCH().length) C.step = SCH().length - 1;
    fsStep(); bubCare(); if (was === 'worlds') planBoom(); else boomStep();
    calSync(); delete C.calPending; snapTrend();
    Object.keys(drawsFor()).forEach((d) => { if (sIdx(drawsFor()[d].at) === C.step) { const city = d === 'ko' ? koCity() : seasonHosts(C.season)[d], c = (HOST_PAL[city] || [''])[0]; news('info', `Host draw: the RLCS ${C.season} ${drawsFor()[d].name} goes to <b>${esc(city)}</b>${c ? ', ' + esc(c) : ''}${d === 'ko' && KO_VENUES[city] ? ' (' + esc(KO_VENUES[city]) + ')' : ''}.`); } });
    if (step().key === 'mid') sceneChanges('mid');
    if (X()) X().onStep();
    if (P()) P().onStep();
    if (RT()) RT().onStep();
    bump(); save();
  }

  /* ---------------- transfers ---------------- */
  function askingSalary(p, cid) {
    let s = salaryFor(p.rating);
    if (cid && p.team && ovr(cid) < ovr(p.team) - 4) s *= 1.25;
    return Math.round(s / 1000) * 1000;
  }
  function freeRosterSpot(cid) { return C.teams[cid].roster.length < 4; }
  function removeFromTeam(pid) {
    const p = C.players[pid];
    if (p.team && C.teams[p.team]) C.teams[p.team].roster = C.teams[p.team].roster.filter((x) => x !== pid);
    p.team = null;
  }
  function joinTeam(pid, cid, salary, years) {
    removeFromTeam(pid);
    C.fa = C.fa.filter((x) => x !== pid);
    const p = C.players[pid];
    p.team = cid; p.salary = salary; p.contract = years; p.joined = C.season;
    C.teams[cid].roster.push(pid);
    if (p.bub) bubLeft(p, cid);
  }
  /** AI team needs at least three players: sign the best affordable free agent from its region (or anywhere). */
  function aiFill(cid) {
    const t = C.teams[cid];
    while (t.roster.length < 3) {
      const pool = C.fa.map((id) => C.players[id]).sort((a, b) => (b.region === t.region) - (a.region === t.region) || b.rating - a.rating);
      const p = pool[0] || C.players[makeRookie(t.region)];
      joinTeam(p.id, cid, salaryFor(p.rating), ri(1, 2));
    }
  }
  /* ---------------- freestylers ----------------
     A scene of its own (js/solo1v1.js, RLFree): players with p.fs, listed in C.fs.ids. All they have is mechanics, so they never play 3v3, 1v1 or 2v2. A club can sign
     one (p.fsClub); they enter the freestyle tour for it: five stops a season, with points, the last one the World Championship for the best 16. A stop is open at one step
     of the calendar; whoever moves on without looking gets it simulated. C.fs: { ids, ev (the tournament now), key, done, pts, res, log }. */
  const FSX = () => (C && !RT() && global.RLFree) || null, FS_TOUR = [['f1', 'Freestyle Open', 0.1, 32, 'std', '#22d3ee', '#07141c', '#fde047', 60], ['f2', 'Ceiling Classic', 0.28, 16, 'ceil', '#a78bfa', '#0f0a20', '#f472b6', 60], ['f3', 'Reset Royale', 0.45, 16, 'reset', '#fb7185', '#1b0a10', '#fde68a', 60], ['f4', 'One Shot Showdown', 0.62, 16, 'one', '#f97316', '#170c05', '#ffffff', 60], ['fw', 'Freestyle World Championship', 0.84, 16, 'std', '#facc15', '#0c0b06', '#ffffff', 200]];
  const FS_PTS = { 1: 25, 2: 18, 3: 12, 5: 8, 9: 4 }, FS_CASH = { 1: 1, 2: 0.5, 3: 0.25, 5: 0.1 }, FS_CITIES = ['Tokyo', 'Los Angeles', 'Berlin', 'São Paulo', 'Paris', 'Dubai', 'Seoul', 'Barcelona', 'Amsterdam', 'Melbourne', 'New York', 'Lisbon', 'Copenhagen', 'Toronto', 'London', 'Osaka'];
  const fsList = () => ((C && C.fs && C.fs.ids) || []).map((id) => C.players[id]).filter(Boolean), fsOf = (cid) => fsList().find((p) => p.fsClub === cid) || null, fsAt = (t) => Math.max(1, Math.round(t[2] * (SCH().length - 1))), fsName = (t) => t[1] + ' ' + C.season, fsCity = (t) => FS_CITIES[hash('fs' + t[0] + C.season + (C.fs ? C.fs.seed : 0)) * FS_CITIES.length | 0] || FS_CITIES[0];
  const fsSalary = (p) => Math.max(5000, Math.round(salaryFor(p.rating) * 0.3 / 1000) * 1000), fsFee = (p) => (p.fsClub ? Math.round(fsSalary(p) * 1.8 / 1000) * 1000 : 0);
  function makeFs(o) { const reg = pick(REGIONS), c = o ? '' : pick(ROOKIE_COUNTRIES[reg] || ROOKIE_COUNTRIES.EU), age = o ? ri(21, 27) : ri(15, 23), r = o ? o[1] : ri(72, 91); return addPlayer({ curve: pickCurve(), name: o ? o[0] : newName(c, reg), country: c, flag: c ? global.RL_DATA.flagFor(c) || '' : '', region: o ? '' : reg, age, ageKnown: !o, rating: r, pot: clamp(r + ri(1, Math.max(3, 24 - age)), r, 98), fs: true, ps: 'freestyle', real: o ? true : undefined, contract: 0, salary: 0 }); }
  /** is the scene there, is the list full, does the current stop exist? */
  function fsCare() {
    const F = FSX(); if (!F) return; if (!C.fs) { const have = new Set(Object.values(C.players).map((p) => p.name.toLowerCase())); C.fs = { ids: [], seed: ri(1, 1e6), done: [], pts: {}, res: [], log: [] }; F.REAL.forEach((x) => { if (!have.has(x[0].toLowerCase())) C.fs.ids.push(makeFs(x)); }); fsFill(); fsMarket(); }
    C.fs.ids = C.fs.ids.filter((id) => C.players[id] && !C.players[id].team); fsFill();
    const t = FS_TOUR.find((x) => fsAt(x) === C.step); if (t && !C.fs.ev && !C.fs.done.includes(t[0])) fsOpen(t);
  }
  const fsFill = () => { while (C.fs.ids.length < 40) C.fs.ids.push(makeFs()); };
  /** unattached freestylers find clubs; the big organisations like having one */
  function fsMarket() { fsList().forEach((p) => { if (p.fsClub && !C.teams[p.fsClub]) p.fsClub = null; }); fsList().filter((p) => !p.fsClub).sort((a, b) => b.rating - a.rating).forEach((p) => { if (Math.random() > (p.rating >= 88 ? 0.65 : 0.25)) return; const l = Object.keys(C.teams).filter((id) => id !== C.user && tierOf(id) >= 3 && !fsOf(id) && (!p.region || C.teams[id].region === p.region)); if (!l.length) return; const cid = pick(l); p.fsClub = cid; p.salary = fsSalary(p); p.contract = ri(1, 2); }); }
  function fsSeason() { if (!FSX() || !C.fs) return; fsList().forEach((p) => { if (!p.fsClub) return; p.contract = (p.contract || 1) - 1; if (p.contract <= 0) { if (p.fsClub === C.user && !V()) news('transfer', `<b>${esc(p.name)}</b>'s freestyle contract ends: they leave ${esc(userTeam().name)}.`); p.fsClub = null; } }); Object.assign(C.fs, { ev: null, key: null, done: [], pts: {}, res: [] }); fsCare(); fsMarket(); }
  const fsEntrant = (p) => { const cid = p.fs ? p.fsClub : p.team, t = cid && C.teams[cid]; return { k: p.id, n: p.name, c: p.country || '', f: p.flag || '', r: p.fs ? p.rating : global.RLFree.mech(p), a: p.age, ps: p.fs ? 'freestyle' : p.ps || undefined, club: t ? t.name : '', col: t ? t.color : undefined }; };
  const fsRank = () => fsList().slice().sort((a, b) => (C.fs.pts[b.id] || 0) - (C.fs.pts[a.id] || 0) || b.rating - a.rating);
  function fsOpen(t) {
    const F = global.RLFree, mine = C.user && !V() ? fsOf(C.user) : null, n = t[3]; let l;
    if (t[0] === 'fw') l = fsRank().slice(0, n); // (the season's ranking decides)
    else { const guests = Object.values(C.players).filter((p) => p.team && C.teams[p.team] && !p.retired).map((p) => [p, F.mech(p) + rnd(0, 5)]).sort((a, b) => b[1] - a[1]).slice(0, n === 32 ? 4 : 2).map((x) => x[0]); // (a few pros of the RLCS are invited)
      l = (mine ? [mine] : []).concat(guests, fsList().filter((p) => p !== mine).map((p) => [p, p.rating + (C.fs.pts[p.id] || 0) / 8 + rnd(0, 8)]).sort((a, b) => b[1] - a[1]).map((x) => x[0])).slice(0, n); }
    C.fs.key = t[0]; C.fs.ev = F.event({ name: fsName(t), rule: t[4], city: fsCity(t), pal: { a: t[5], b: t[6], c: t[7] }, field: l.map(fsEntrant), me: mine && l.includes(mine) ? mine.id : null });
  }
  /** a stop is over: points, money, news */
  function fsDone(F) {
    const t = FS_TOUR.find((x) => x[0] === C.fs.key); if (!t || C.fs.done.includes(t[0])) return; C.fs.done.push(t[0]); const pl = global.RLFree.places(F), ch = F.E[F.champ];
    Object.entries(pl).forEach(([id, n]) => { const p = C.players[id]; if (!p) return; if (p.fs) C.fs.pts[id] = (C.fs.pts[id] || 0) + (FS_PTS[n] || 1) * (t[0] === 'fw' ? 2 : 1); const pay = Math.round((FS_CASH[n] || 0) * t[8]) * 1000, cid = p.fs ? p.fsClub : p.team; if (pay && cid && C.teams[cid]) { C.teams[cid].budget += pay; if (cid === C.user && !V()) { C.seasonFin.prize = (C.seasonFin.prize || 0) + pay; news(n === 1 ? 'trophy' : 'result', `${n === 1 ? '🏆 ' : ''}<b>${esc(p.name)}</b> ${n === 1 ? 'wins' : 'finishes ' + E.ordinal(n) + ' at'} the ${esc(F.name)} for ${esc(userTeam().name)}: ${money(pay)} prize money.`, { pid: id }); } } if (n === 1 && cid === C.user && !V()) C.trophies.push({ season: C.season, title: F.name + ' · ' + p.name }); });
    C.fs.res.push({ k: t[0], w: ch.n, f: ch.f, id: ch.k }); C.fs.log.unshift({ s: C.season, n: F.name, w: ch.n, f: ch.f || '', c: ch.club || '', b: F.best ? { c: F.best.c, s: F.best.s, d: F.best.d, j: F.best.j, who: F.E[F.best.k].n, r: F.E[F.best.k].r, fl: F.E[F.best.k].f } : null }); C.fs.log = C.fs.log.slice(0, 40);
    news(t[0] === 'fw' ? 'trophy' : 'info', `🎪 <b>${esc(ch.n)}</b>${ch.club ? ' (' + esc(ch.club) + ')' : ''} wins the ${esc(F.name)}${F.best ? `. Goal of the tournament: ${esc(global.RLFree.title(F.best.c).toLowerCase())} by <b>${esc(F.E[F.best.k].n)}</b>, ${F.best.s.toFixed(1)} points` : ''}.`, { pid: ch.k }); bump();
  }
  /** the calendar moves on: what is still open is played without you */
  function fsStep() { if (!FSX()) return; if (C.fs && C.fs.ev) { const F = C.fs.ev; if (F.stage !== 'done') { global.RLFree.sim(F, 'all'); fsDone(F); } C.fs.ev = null; } fsCare(); }
  const fsOn = () => (FSX() && C.fs && C.fs.ev && C.fs.ev.stage !== 'done' ? C.fs.ev : null);
  const fsBanner = () => { const F = fsOn(); if (!F) return ''; const me = F.me && F.E[F.me]; return `<button class="fz-ban" data-action="career-tab" data-v="freestyle" style="--a:${F.pal.a};--c:${F.pal.c}"><span aria-hidden="true">🎪</span><span><b>${esc(F.name)} is on in ${esc(F.city)}</b><small>${me ? `${esc(me.n)} is in it for you: you choose the tricks.` : 'The best goal wins. Watch the runs before you move on.'}</small></span><svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button>`; };
  const fsCal = (iso) => (FSX() && C.fs ? FS_TOUR.map((t) => { const s = SCH()[fsAt(t)], r = s && calRange(s); return r && r[0] === iso ? `<span class="cal-ev t-free first" title="${esc(t[1])}">🎪 ${esc(t[0] === 'fw' ? 'Freestyle WC' : 'Freestyle')}</span>` : ''; }).join('') : '');
  function freestyleHTML() {
    const F = global.RLFree; fsCare(); const mine = C.user && !V() ? fsOf(C.user) : null, e = mine || fsRank().slice().sort((a, b) => b.rating - a.rating)[0], me = fsEntrant(e), T = (k) => FS_TOUR.find((t) => t[0] === k), ev = C.fs.ev, evs = ev && ev.pal ? ev.pal : null;
    F.use({ api, get F() { return C.fs.ev; }, save, render: () => api.render(), lab: me, done: fsDone, theme: evs ? Object.assign({ name: ev.name, on: '#fff' }, evs) : null, stadium: api.fzStadium, onAction: (a, el) => { if (a !== 'fz-log') return false; const h = C.fs.log[+el.dataset.v]; if (h && h.b) F.watch({ run: h.b, e: { n: h.b.who, r: h.b.r || 85, a: 20, f: h.b.fl, ps: 'freestyle' }, kicker: h.n }); return true; } });
    const when = (t) => { const r = calRange(SCH()[fsAt(t)]); return r ? fmtDate(r[0]) : ''; }, q = fsRank(), next = FS_TOUR.find((t) => !C.fs.done.includes(t[0]) && fsAt(t) > C.step);
    const now = `${ev ? F.eventHTML(ev) : `<section class="fc-panel fz-ev" style="--a:${next ? next[5] : '#475569'}"><header><div><h3>${next ? esc(next[1]) : 'Season over'}</h3><small>${next ? `${esc(fsCity(next))} · ${esc(when(next))}. ${esc(F.RULES[next[4]].t)}` : 'The tour is over for this season.'}</small></div></header></section>`}
      <section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Your freestyler</h3>${V() ? '<p class="help">You are a neutral viewer: you watch, the freestylers decide.</p>' : mine ? `<div class="sq-solo">${avatar(mine, 'sm')}<span><b>${mine.flag || ''} ${esc(mine.name)} · ${mine.rating}</b><em>${C.fs.pts[mine.id] || 0} tour points · ${mine.contract}y · ${money(mine.salary)}/yr</em></span><button class="btn sm" data-action="th-tab" data-v="free">Manage</button></div>` : `<div class="sq-solo"><span><b>None signed</b><em>Sign one to enter the tour: you choose the tricks, the club gets the prize money.</em></span><button class="btn sm primary" data-action="th-tab" data-v="free">Browse</button></div>`}</div></section>${F.rulesHTML()}`;
    const tour = `<div class="fc-grid2"><section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Tour ${C.season}</h3><div class="fz-tour">${FS_TOUR.map((t) => { const r = C.fs.res.find((x) => x.k === t[0]), on = C.fs.key === t[0] && ev && ev.stage !== 'done'; return `<div class="${on ? 'on' : r ? 'ok' : ''}" style="--a:${t[5]}"><span><b>${esc(t[1])}</b><small>${esc(fsCity(t))} · ${esc(when(t))} · ${esc(F.RULES[t[4]].n)}</small></span><em>${on ? 'Now' : r ? `🏆 ${r.f || ''} ${esc(r.w)}` : money(t[8] * 1000)}</em></div>`; }).join('')}</div><p class="help">The best 16 of the ranking go to the World Championship.</p></div></section>
      <section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Ranking</h3><div class="table-wrap fz-rank"><table class="st"><thead><tr><th>#</th><th class="l">Freestyler</th><th>Mech.</th><th>Points</th></tr></thead><tbody>${q.slice(0, 24).map((p, i) => `<tr class="${i < 16 ? 'q' : ''}${mine === p ? ' hl' : ''}"><td>${i + 1}</td><td class="l"><button class="fz-l" data-action="career-fs-see" data-id="${p.id}"><b>${p.flag || ''} ${esc(p.name)}</b><small>${p.fsClub && C.teams[p.fsClub] ? esc(C.teams[p.fsClub].name) : 'No club'}</small></button></td><td>${p.rating}</td><td><b>${C.fs.pts[p.id] || 0}</b></td></tr>`).join('')}</tbody></table></div></div></section></div>`;
    const past = C.fs.log.length ? `<section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Past winners</h3><div class="fz-hist">${C.fs.log.slice(0, 20).map((h, i) => `<div><span><b>${esc(h.n)}</b><small>🏆 ${h.f} ${esc(h.w)}${h.c ? ' · ' + esc(h.c) : ''}</small></span>${h.b ? `<button type="button" class="btn sm" data-action="fz-log" data-v="${i}"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> ${h.b.s.toFixed(1)}</button>` : ''}</div>`).join('')}</div></div></section>` : '<section class="fc-panel"><div class="fc-panel-body"><p class="help">The winners of every stop are listed here.</p></div></section>';
    const tabs = F.tabsHTML([['play', ev && ev.stage !== 'done' ? '<i class="fz-live"></i>Now' : 'Next stop'], ['tour', 'Tour'], ['lab', 'Trick lab'], ['past', 'Winners']]);
    return `<div class="fz">${tabs}${{ play: now, tour, lab: F.labHTML(me), past }[F.ui.tab]}</div>`;
  }
  /** the transfer hub: a freestyler's row and report */
  const fst = (p) => global.RLStats.of(p).v;
  const fsRow = (p, on, star) => { const c = p.fsClub && C.teams[p.fsClub], v = fst(p); return `<button class="th-row ${on ? 'on' : ''}" data-action="th-sel" data-id="${p.id}">${avatar(p)}<span class="th-who"><b>${p.flag || ''} ${esc(p.name)}</b><small>${c ? `${api.badge(teamObj(c.id), 'sm')}<span>${esc(c.name)} · freestyle${c.id === C.user ? ' (yours)' : ''}</span>` : '<span>No club · freestyle only</span>'}</small></span><span class="th-c">${ageLabel(p)}</span><span class="th-c th-ovr">${p.rating}</span><span class="th-c th-m">${v.rst}</span><span class="th-c th-m">${v.flk}</span><span class="th-c hide-sm">~${p.pot}</span><span class="th-c th-val">${money(fsSalary(p))}</span><span class="th-star">${star ? '<svg class="ic ic-star-fill" aria-hidden="true"><use href="#i-star-fill"></use></svg>' : ''}</span></button>`; };
  function fsDetail(p, star) {
    const c = p.fsClub && C.teams[p.fsClub], mine = p.fsClub === C.user && !V(), open = isWindow(), me = userTeam(), fee = fsFee(p), cur = !V() && fsOf(C.user), cat = global.RLStats.of(p).cat, bar = (n, x, hot) => `<div class="${hot ? 'hot' : ''}"><small>${n}</small><i><em style="width:${Math.round(x)}%"></em></i><b>${Math.round(x)}</b></div>`, v = fst(p), won = C.fs.log.filter((h) => h.w === p.name).length;
    return `<button class="th-back" data-action="th-top"><svg class="ic ic-up" aria-hidden="true"><use href="#i-up"></use></svg> Back to the list</button><div class="th-dhead" style="--tc:${c ? c.color : '#7c3aed'}"><div class="th-dname"><small>${c ? esc(c.name) + ' · freestyler' : 'Freestyler · no club'}</small><b>${esc(p.name)}</b><span>${p.flag || ''} ${esc(p.country || '')}${p.country ? ' · ' : ''}Age ${ageLabel(p)}</span></div><div class="th-dovr"><small>Mechanics</small><b>${p.rating}</b><span class="th-modes"><span>Potential <b>~${p.pot}</b></span></span></div><div class="th-dphoto"><span>${esc(initialsOf(p.name))}</span></div></div>
      <div class="th-dbody"><div class="fz-bars">${bar('Flip resets', v.rst, 1)}${bar('Air dribbles', v.adr, 1)}${bar('Wall & ceiling', v.wal, 1)}${bar('Flicks', v.flk, 1)}${bar('Aerials', v.aer, 1)}${bar('Double taps', v.tap, 1)}${bar('Shooting', cat.sho)}${bar('Speed', cat.spd)}${bar('Passing', cat.pas)}${bar('Game sense', cat.sen)}${bar('Defending', cat.def)}</div>
      <div class="th-grid"><div><small>Tour points ${C.season}</small><b>${C.fs.pts[p.id] || 0}</b></div><div><small>Tournaments won</small><b>${won}</b></div><div><small>Salary</small><b>${money(mine ? p.salary : fsSalary(p))}</b></div><div><small>Contract</small><b>${c ? p.contract + ' season' + (p.contract === 1 ? '' : 's') : 'None'}</b></div></div>
      <div class="th-note"><span class="th-note-i" aria-hidden="true">!</span><span>${esc(p.name)} is all mechanics: made for the freestyle tour, not for matches. Known for: <b>${global.RLFree.known({ n: p.name }).map(esc).join('</b> and <b>')}</b>. Freestylers never play 3v3, 1v1 or 2v2.</span></div>
      <div class="th-actions">${V() ? '' : mine ? `<button class="btn danger" data-action="mk-fs-release" data-id="${p.id}" ${open ? '' : 'disabled'}>Release freestyler</button>` : `<button class="btn primary" data-action="mk-fs-sign" data-id="${p.id}" ${open && me.budget >= fee ? '' : 'disabled'}>${cur ? 'Replace ' + esc(cur.name) + ' with' : 'Sign as your freestyler'}${cur ? ' ' + esc(p.name) : ''}${fee ? ' · ' + money(fee) + ' fee' : ''}</button>`}<button class="btn" data-action="th-star" data-id="${p.id}">${star ? 'On your list' : 'Track'}</button></div>${!V() && !open ? `<p class="help">Freestylers sign in the transfer windows. Next: the ${esc(nextWindowLabel())}.</p>` : ''}</div>`;
  }

  /* ---------------- the bubble scene ----------------
     The teams below the RLCS (js/procareer.js knows their leagues): three from every league, whose players can be scouted and signed like free agents, for a small
     compensation. They are ordinary players of this career with no club and p.bub, the id of their team in C.bubT. A grassroots career has a scene of its own.
     Breakout years: between the World Championship and the first Major some of them explode, by 20 rating points or more. In some years nobody does, mostly it is
     one, now and then several. C.boom: the one going on ({ on, list }), C.booms: all finished ones by season ({ s, list }). */
  const bubs = () => Object.values(C.players).filter((p) => p.bub && !p.team && C.bubT && C.bubT[p.bub]), bubTeam = (p) => (p && p.bub && C.bubT && C.bubT[p.bub]) || null, bubFee = (p) => Math.max(2000, Math.round(valueFor(p) * 0.12 / 1000) * 1000);
  const bubObj = (t) => ({ name: t.name, tag: t.tag, color: t.color, logoKey: global.RLRoots ? global.RLRoots.logoFor(t.lid, t) : undefined });
  function bubJoin(tid, o) { const t = C.bubT[tid]; return addPlayer({ name: o.name, country: o.country, flag: o.flag || '', region: t.reg, age: o.age, ageKnown: !o.real, rating: Math.round(o.r), pot: clamp(Math.round(o.pot), Math.round(o.r) + 1, 95), curve: pickCurve(), contract: 0, bub: tid }); }
  /** a new face for a bubble team */
  function bubRookie(tid) { const t = C.bubT[tid], c = t.c && t.c.length ? pick(t.c) : pick(ROOKIE_COUNTRIES[t.reg] || ROOKIE_COUNTRIES.EU), r = ri(t.lvl - 8, t.lvl + 1); return bubJoin(tid, { name: newName(c, t.reg), country: c, flag: global.RL_DATA.flagFor ? global.RL_DATA.flagFor(c) || '' : '', age: ri(15, 18), r, pot: r + ri(3, 17) }); }
  /** is it there? Careers from before get it as well; a grassroots career does not need it. */
  function bubCare() {
    if (!C) return; if (RT() || !global.RLRoots || !global.RLRoots.scene) { if (C.bubT) { bubs().forEach((p) => delete C.players[p.id]); delete C.bubT; delete C.boomV; delete C.boom; } }
    else if (!C.bubT) { const have = new Set(Object.values(C.players).map((p) => p.name.toLowerCase())); C.bubT = {}; global.RLRoots.scene(3).forEach((t, i) => { const id = 'b' + (i + 1); C.bubT[id] = { id, name: t.name, tag: t.tag, color: t.color, lid: t.lid, lg: t.lg, reg: t.reg, c: t.c, lvl: t.lvl, real: t.real || undefined }; t.players.forEach((p) => { const k = p.name.toLowerCase(); if (have.has(k)) return; have.add(k); bubJoin(id, p); }); }); Object.keys(C.bubT).forEach((id) => { while (bubs().filter((p) => p.bub === id).length < 3) bubRookie(id); }); bubs().forEach((p) => { p.bw = p.rating; }); }
    if (!C.boomV) { C.boomV = 1; C.booms = C.booms || []; if (toMajor() >= 4) planBoom(); }
  }
  /** calendar steps from here until the first Major that comes up */
  function toMajor() { const l = SCH(), i = l.findIndex((x, k) => k >= C.step && x.type === 'major'); if (i >= 0) return i - C.step; const f = l.findIndex((x) => x.type === 'major'); return l.length - C.step + (f >= 0 ? f : Math.floor(l.length * 0.3)); }
  const own = (kind, html, meta) => news(kind, html, Object.assign({ nl: 1 }, meta || {}));
  /** the player of an entry, wherever they are by now. k: which field holds the rating */
  function riser(e) { const q = RT() ? global.RLRoots.person(e.id) : null; if (q) return { p: q, k: 'r', at: q.at || e.team }; const p = (!RT() && C.players[e.id] && C.players[e.id].country === e.country && C.players[e.id]) || Object.values(C.players).filter((x) => x.name === e.name && (!e.country || x.country === e.country)).sort((a, b) => (b.bo ? 1 : 0) - (a.bo ? 1 : 0) || b.rating - a.rating)[0]; return p ? { p, k: 'rating', at: p.team && C.teams[p.team] ? C.teams[p.team].name : p.bub && bubTeam(p) ? bubTeam(p).name : 'Free agent' } : null; }
  function planBoom() {
    if (C.boom && C.boom.on) endBoom(); const pool = RT() ? global.RLRoots.risers() : bubs().map((p) => ({ id: p.id, p, r: p.rating, team: bubTeam(p).name, lg: bubTeam(p).lg })); if (RT()) global.RLRoots.markAll(); else { Object.values(C.players).forEach((p) => { delete p.bw; }); bubs().forEach((p) => { p.bw = p.rating; }); }
    const x = Math.random(), n = x < 0.24 ? 0 : x < 0.68 ? 1 : x < 0.84 ? 2 : x < 0.94 ? 3 : x < 0.98 ? 4 : 5, l = pool.filter((q) => q.p.age <= 20 && q.r >= 56 && q.r <= 75).sort(() => Math.random() - 0.5).slice(0, n);
    C.boom = { on: true, list: l.map((q) => { const from = Math.round(q.r), to = Math.min(97, from + ri(20, 27)); q.p.boom = 1; q.p.pot = Math.max(q.p.pot, Math.min(98, to + ri(1, 3))); return { id: q.id, name: q.p.name, flag: q.p.flag || '', country: q.p.country || '', age: q.p.age, team: q.team, lg: q.lg, from, to }; }) };
  }
  /** every step of the calendar brings them closer; at the first Major they are there */
  function boomStep() {
    if (!C.boom || !C.boom.on) return; const k = toMajor(); if (k === 0) { endBoom(); return; }
    C.boom.list.forEach((e) => { const z = riser(e); if (!z) return; const old = z.p[z.k], up = Math.max(0, e.to - old) / (k + 1) * rnd(0.55, 1.4); lift(z, old + up); if (!e.seen && z.p[z.k] - e.from >= 8) { e.seen = true; own('rumour', `📈 Keep an eye on the bubble: <b>${esc(e.name)}</b> (${e.age}, ${esc(z.at)}) has climbed from ${e.from} to ${Math.round(z.p[z.k])} since the World Championship.`, { pid: z.p.id }); } });
  }
  function lift(z, r) { const p = z.p, old = p[z.k], v = z.k === 'r' ? Math.round(r * 10) / 10 : Math.round(r); if (v <= old) return; p[z.k] = v; if (p.pot < v) p.pot = Math.min(99, Math.ceil(v)); ['r1', 'r2'].forEach((q) => { if (p[q] != null) p[q] = clamp(p[q] + (v - old), 45, 99); }); }
  const BOOM_T = ['A quiet year', 'A breakout year', 'A double breakout year', 'A golden generation'];
  function endBoom() {
    const b = C.boom; b.on = false; const l = b.list.map((e) => { const z = riser(e); if (!z) return null; lift(z, e.to); const r = Math.round(z.p[z.k]); z.p.bo = { s: C.season, from: e.from, to: r }; delete z.p.boom; return { id: e.id, name: e.name, flag: e.flag, country: e.country, age: e.age, team: e.team, lg: e.lg, from: e.from, to: r }; }).filter(Boolean); C.booms = C.booms || []; C.booms = C.booms.filter((x) => x.s !== C.season); C.booms.unshift({ s: C.season, list: l });
    if (l.length) own('academy', `<span class="tag-hot">${BOOM_T[Math.min(3, l.length)].replace(/^A /, '')}</span> ${l.map((e) => `<b>${esc(e.name)}</b> (${esc(e.team)}) from ${e.from} to ${e.to}`).join(', ')}: ${l.length === 1 ? 'nobody saw this coming' : l.length + ' bubble players exploded'} between the World Championship and the first Major.`); bump();
  }
  const boomOf = (s) => (C.booms || []).find((x) => x.s === s) || null;
  /** the mark of a season, for tables */
  const boomMark = (s) => { const b = boomOf(s); return b && b.list.length ? ` <span class="bm" title="${esc(BOOM_T[Math.min(3, b.list.length)] + ': ' + b.list.map((e) => `${e.name} ${e.from} to ${e.to}`).join(', '))}">🚀${b.list.length > 1 ? ' ×' + b.list.length : ''}</span>` : ''; };
  /** the season's breakout card: at the end of the season and in the history */
  function boomHTML(s) {
    const b = boomOf(s); if (!b) return ''; const n = b.list.length; return `<div class="bm-c bm-${Math.min(3, n)}"><header><b>${s}: ${BOOM_T[Math.min(3, n)].toLowerCase()}</b><small>${n ? (n === 1 ? 'One bubble player' : n + ' bubble players') + ' exploded between the World Championship and the first Major' : 'No bubble player exploded this time'}</small></header>${b.list.map((e) => { const z = riser(e), p = z && z.p, now = p ? Math.round(p[z.k]) : null; return `<div class="bm-r"><span><b>${e.flag} ${esc(e.name)}</b><small>${e.age} years · then at ${esc(e.team)}, ${esc(e.lg)}</small></span><span class="bm-n">${e.from} <i aria-hidden="true">→</i> <b>${e.to}</b> <em>+${e.to - e.from}</em></span><small class="bm-w">${p ? `Now: ${esc(z.at)}, ${now}` : 'No longer playing'}</small></div>`; }).join('')}</div>`;
  }
  const boomsHTML = () => { const l = C.booms || []; return `<section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Breakout years</h3>${l.length ? l.slice(0, 20).map((b) => boomHTML(b.s)).join('') : '<p class="help">Between the World Championship and the first Major, bubble players sometimes explode by 20 rating points or more. Those seasons are marked here.</p>'}</div></section>`; };
  /** a bubble player signs for a club: their team gets its compensation and a new talent */
  function bubLeft(p, cid) { const t = bubTeam(p), id = p.bub; delete p.bub; if (!t) return; p.bubFrom = t.name; if (cid !== C.user && C.teams[cid]) C.teams[cid].budget -= bubFee(p); bubRookie(id); }
  /** the AI clubs shop there too, when the window closes: you get the first go */
  function aiBubble() {
    if (!C.bubT) return; const pre = C.step === 0, weak = (id) => C.teams[id].roster.slice(0, 3).map((x) => C.players[x]).filter((q) => q && !q.pro).sort((a, b) => a.rating - b.rating)[0], sign = (p, id) => { const w = weak(id), from = bubTeam(p).name; removeFromTeam(w.id); C.fa.push(w.id); joinTeam(p.id, id, salaryFor(p.rating), ri(2, 3)); return from; }, clubs = (p, tier) => Object.keys(C.teams).filter((id) => { if (id === C.user || (C.pro && C.players[C.pro.pid] && C.players[C.pro.pid].team === id)) return false; const t = C.teams[id], w = t.roster.length >= 3 && weak(id); return w && t.region === p.region && w.rating <= p.rating - 2 && minTierFor(p) <= (t.tier || 1) + tier; }).sort((a, b) => ovr(b) - ovr(a));
    bubs().filter((p) => p.rating >= 80).sort((a, b) => b.rating - a.rating).forEach((p) => { if (Math.random() > (pre ? 0.3 : 0.88)) return; let l = clubs(p, 1); if (!l.length) l = clubs(p, 4); if (!l.length) return; const id = l[Math.floor(Math.random() * Math.min(4, l.length))], from = sign(p, id); news('transfer', `<span class="tag-hot">From the bubble</span> <b>${esc(C.teams[id].name)}</b> sign <b>${esc(p.name)}</b> (${p.rating}) from ${esc(from)}.`, { pid: p.id, to: id, fee: 0 }); });
    let left = pre ? 6 : 3; bubs().sort(() => Math.random() - 0.5).forEach((p) => { if (!left || p.rating >= 80 || p.boom) return; const l = clubs(p, 0).reverse(); if (!l.length) return; const id = l[Math.floor(Math.random() * Math.min(6, l.length))], from = sign(p, id); left--; minorMove(`<b>${esc(p.name)}</b> joins ${esc(C.teams[id].name)} from bubble team ${esc(from)}.`); });
  }
  /** a new season: the older ones move on, new ones come up */
  function bubYear() { if (!C.bubT) return; bubs().forEach((p) => { if (p.boom) return; if (p.age >= 23 || Math.random() < 0.16) { const id = p.bub; if (p.rating >= 66) { delete p.bub; C.fa.push(p.id); } else delete C.players[p.id]; bubRookie(id); } }); C.shortlist = (C.shortlist || []).filter((x) => C.players[x]); }
  const riseOf = (p) => (p.bw != null ? p.rating - p.bw : 0), riseChip = (p) => (riseOf(p) >= 4 ? `<i class="bm-up" title="Up ${riseOf(p)} since the World Championship">▲ ${riseOf(p)}</i>` : ''), boTag = (p) => (p.bo ? `<i class="bm-tag" title="Went from ${p.bo.from} to ${p.bo.to} in the ${p.bo.s} breakout year">🚀 ${p.bo.s}</i>` : '');

  /* ---------------- scene changes ----------------
     Clubs come and go like in the real circuit: organisations from the 2026 season that sat out 2027 return
     (re-signing old players who are free, or buying a roster), big esports organisations from other games
     enter Rocket League, and new clubs are founded. They show up at the mid-season window and every pre-season. */
  const BIG_ORGS = [ // [name, tag, colour, region, tier]
    ['G2 Esports', 'G2', '#f43f5e', 'NA', 5], ['Team BDS', 'BDS', '#1d4ed8', 'EU', 5], ['Team Liquid', 'TL', '#0ea5e9', 'EU', 5], ['OpTic Gaming', 'OG', '#22c55e', 'NA', 5],
    ['Moist Esports', 'MST', '#60a5fa', 'EU', 4], ['Cloud9', 'C9', '#38bdf8', 'NA', 5], ['Evil Geniuses', 'EG', '#1e40af', 'NA', 4], ['Complexity Gaming', 'COL', '#2563eb', 'NA', 4],
    ['Team Secret', 'TS', '#e5e7eb', 'SAM', 4], ['SK Gaming', 'SK', '#94a3b8', 'EU', 4], ['PSG Esports', 'PSG', '#1e3a8a', 'EU', 5], ['FC Barcelona', 'FCB', '#a50044', 'EU', 4],
    ['Rogue', 'RGE', '#3b82f6', 'NA', 4], ['XSET', 'XSET', '#e5e7eb', 'NA', 3], ['Guild Esports', 'GLD', '#eab308', 'EU', 3], ['Solary', 'SLY', '#facc15', 'EU', 3],
    ['Oxygen Esports', 'OXG', '#0ea5e9', 'EU', 3], ['Endpoint', 'EP', '#ef4444', 'EU', 3], ['KRÜ Esports', 'KRÜ', '#ec4899', 'SAM', 4], ['Elevate', 'ELV', '#f97316', 'APAC', 3],
    ['Gaimin Gladiators', 'GG', '#e11d48', 'APAC', 4], ['Chiefs Esports Club', 'CHF', '#16a34a', 'OCE', 3], ['Renegades', 'RNG', '#dc2626', 'OCE', 3], ['Version1', 'V1', '#a3e635', 'NA', 3],
    ['Team Envy', 'NV', '#3b82f6', 'NA', 4], ['Luminosity Gaming', 'LG', '#14b8a6', 'NA', 3], ['Mousesports', 'MOUZ', '#ef4444', 'EU', 4], ['Oxygen Esports', 'OXG', '#0ea5e9', 'EU', 3],
    // organisations that have never had a Rocket League team
    ['Fnatic', 'FNC', '#ff5900', 'EU', 5], ['Natus Vincere', 'NAVI', '#fde047', 'EU', 5], ['Astralis', 'AST', '#ef4444', 'EU', 4], ['Heroic', 'HER', '#f59e0b', 'EU', 4],
    ['Team Spirit', 'TSPT', '#e5e7eb', 'EU', 4], ['KOI', 'KOI', '#7c3aed', 'EU', 4], ['Eintracht Frankfurt Esports', 'SGE', '#dc2626', 'EU', 3], ['Sentinels', 'SEN', '#dc2626', 'NA', 5],
    ['100 Thieves', '100T', '#dc2626', 'NA', 5], ['Leviatán', 'LEV', '#38bdf8', 'SAM', 4], ['LOUD', 'LOUD', '#84cc16', 'SAM', 5], ['paiN Gaming', 'PNG', '#e11d48', 'SAM', 4],
    ['Fluxo', 'FLX', '#facc15', 'SAM', 3], ['T1', 'T1', '#e2012d', 'APAC', 5], ['DRX', 'DRX', '#3b82f6', 'APAC', 4], ['Paper Rex', 'PRX', '#ec4899', 'APAC', 4],
    ['Talon Esports', 'TLN', '#f97316', 'APAC', 3], ['EDward Gaming', 'EDG', '#e5e7eb', 'APAC', 4], ['BLEED Esports', 'BLD', '#ef4444', 'APAC', 3], ['ULF Esports', 'ULF', '#f59e0b', 'MENA', 3],
    ['Nigma Galaxy', 'NGX', '#a855f7', 'MENA', 4], ['Al Qadsiah', 'QAD', '#facc15', 'MENA', 4], ['ORDER', 'ORD', '#f43f5e', 'OCE', 3], ['Dire Wolves', 'DW', '#64748b', 'OCE', 3],
    ['Goliath Gaming', 'GOL', '#22c55e', 'SSA', 3], ['Sinister5', 'SN5', '#ef4444', 'SSA', 3],
    // more organisations from other games, all with their real logos
    ['ENCE', 'ENCE', '#2563eb', 'EU', 4], ['Apeks', 'APK', '#ef4444', 'EU', 3], ['Gambit', 'GMB', '#e11d48', 'EU', 3], ['Monte', 'MONTE', '#facc15', 'EU', 3],
    ['MAD Lions', 'MAD', '#e4a72e', 'EU', 4], ['Excel Esports', 'XL', '#1e40af', 'EU', 3], ['Team GO', 'GO', '#2563eb', 'EU', 3], ['Eternal Fire', 'EF', '#dc2626', 'EU', 3],
    ['Galatasaray Esports', 'GS', '#f59e0b', 'EU', 3], ['SuperMassive Blaze', 'SUP', '#7c3aed', 'EU', 3], ['FOKUS', 'FOKUS', '#22c55e', 'EU', 3], ['FlyQuest', 'FLY', '#16a34a', 'NA', 4],
    ['Immortals', 'IMT', '#38bdf8', 'NA', 4], ['Lyon Gaming', 'LG', '#0ea5e9', 'NA', 3], ['Estral Esports', 'EST', '#38bdf8', 'NA', 3], ['Six Karma', '6K', '#f43f5e', 'NA', 3],
    ['9z Team', '9Z', '#38bdf8', 'SAM', 3], ['Isurus', 'ISG', '#0ea5e9', 'SAM', 3], ['RED Canids', 'RED', '#dc2626', 'SAM', 4], ['Vivo Keyd Stars', 'VKS', '#7c3aed', 'SAM', 4],
    ['Flamengo Esports', 'FLA', '#dc2626', 'SAM', 4], ['Los Grandes', 'LG', '#facc15', 'SAM', 3], ['Black Dragons', 'BD', '#ef4444', 'SAM', 3], ['Sharks Esports', 'SHK', '#0ea5e9', 'SAM', 3],
    ['ODDIK', 'ODK', '#22c55e', 'SAM', 3], ['2GAME Esports', '2G', '#f97316', 'SAM', 3], ['Imperial Esports', 'IMP', '#f59e0b', 'SAM', 3], ['Bilibili Gaming', 'BLG', '#38bdf8', 'APAC', 4],
    ['JD Gaming', 'JDG', '#dc2626', 'APAC', 4], ['Top Esports', 'TES', '#ef4444', 'APAC', 4], ['Weibo Gaming', 'WBG', '#f97316', 'APAC', 3], ['Rare Atom', 'RA', '#06b6d4', 'APAC', 3],
    ['Nongshim RedForce', 'NS', '#ef4444', 'APAC', 3], ['KT Rolster', 'KT', '#dc2626', 'APAC', 4], ['Hanwha Life Esports', 'HLE', '#f97316', 'APAC', 4], ['ZETA DIVISION', 'ZETA', '#e5e7eb', 'APAC', 4],
    ['Rex Regum Qeon', 'RRQ', '#f59e0b', 'APAC', 3], ['ONIC Esports', 'ONIC', '#facc15', 'APAC', 4], ['Orangutan', 'OG', '#f97316', 'APAC', 3], ['Global Esports', 'GE', '#ec4899', 'APAC', 3],
    ['Mindfreak', 'MF', '#22c55e', 'OCE', 3], ['Grayhound Gaming', 'GH', '#64748b', 'OCE', 3], ['Kanga Esports', 'KNG', '#f97316', 'OCE', 3], ['ATK', 'ATK', '#ef4444', 'SSA', 3],
  ];
  /* Real sports clubs with no esports division (js/sportclubs.js, with their real logos): football clubs, NFL, MLB
     and NHL teams. They enter like the big organisations, sometimes far from home (a club can pick any region). */
  const SPORT = {};
  const SPORT_LABEL = { football: 'Football club', 'american football': 'NFL team', baseball: 'MLB team', 'ice hockey': 'NHL team' };
  const sportOf = (name) => SPORT[String(name).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')] || null;
  (global.RL_SPORT_CLUBS || []).forEach(([name, tag, color, region, tier, sport]) => { SPORT[String(name).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')] = sport; BIG_ORGS.push([name, tag, color, region, tier]); });
  if (global.RLDecals) global.RLDecals.brands = BIG_ORGS;
  const sportLabel = (s) => SPORT_LABEL[s] || 'Sports club';
  const FOUND_A = ['Nova', 'Apex', 'Polar', 'Ember', 'Vanta', 'Zenith', 'Arcadia', 'Solstice', 'Hyperion', 'Crimson', 'Obsidian', 'Aurora', 'Kinetic', 'Halcyon', 'Velocity', 'Monarch', 'Paragon', 'Lumen', 'Tempest', 'Nightfall', 'Ascend', 'Wildfire', 'Riptide', 'Northwind', 'Sable', 'Ironclad', 'Valor', 'Eclipse', 'Overdrive', 'Afterburn'];
  const FOUND_B = ['Esports', 'Esports', 'Gaming', 'Esports Club', 'Collective', 'Club', 'GG', 'Squad'];
  const FOUND_COL = ['#f43f5e', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#0ea5e9', '#6366f1', '#a855f7', '#ec4899', '#e5e7eb'];
  /* ---------------- generated club logos ----------------
     Clubs that join during a career and have no real logo get one drawn from their name and colour: newly
     founded organisations always, newly formed teams only sometimes. Generated logos never replace a real one. */
  const GEN_SHAPES = {
    shield: 'M32 3 L57 11 V31 C57 46 46 56 32 61 C18 56 7 46 7 31 V11 Z',
    heater: 'M7 5 H57 V28 C57 45 45 55 32 61 C19 55 7 45 7 28 Z',
    circle: 'M32 4 A28 28 0 1 1 31.99 4 Z',
    hex: 'M32 3 L57 17.5 V46.5 L32 61 L7 46.5 V17.5 Z',
    hexflat: 'M17.5 7 H46.5 L61 32 L46.5 57 H17.5 L3 32 Z',
    diamond: 'M32 2 L62 32 L32 62 L2 32 Z',
    square: 'M19 5 H45 C53 5 59 11 59 19 V45 C59 53 53 59 45 59 H19 C11 59 5 53 5 45 V19 C5 11 11 5 19 5 Z',
    crest: 'M8 6 H56 V34 L32 60 L8 34 Z',
    octagon: 'M21 4 H43 L60 21 V43 L43 60 H21 L4 43 V21 Z',
    pennant: 'M10 4 H54 V50 L32 61 L10 50 Z',
    triangle: 'M32 4 L61 56 H3 Z',
    star: 'M32 2 L39 21 L60 21 L43 34 L50 56 L32 43 L14 56 L21 34 L4 21 L25 21 Z',
    notch: 'M4 12 L20 4 H44 L60 12 V36 C60 50 46 58 32 62 C18 58 4 50 4 36 Z',
    pentagon: 'M32 3 L61 24 L50 59 H14 L3 24 Z',
    oval: 'M32 3 C46 3 54 16 54 32 C54 48 46 61 32 61 C18 61 10 48 10 32 C10 16 18 3 32 3 Z',
    drop: 'M32 3 C40 16 54 26 54 40 C54 52 44 61 32 61 C20 61 10 52 10 40 C10 26 24 16 32 3 Z',
    leaf: 'M32 2 C50 14 58 28 52 46 C48 56 40 61 32 61 C24 61 16 56 12 46 C6 28 14 14 32 2 Z',
    ticket: 'M6 12 H58 V26 A6 6 0 0 0 58 38 V52 H6 V38 A6 6 0 0 0 6 26 Z',
    cross: 'M22 4 H42 V22 H60 V42 H42 V60 H22 V42 H4 V22 H22 Z',
    gear: 'M28 3 H36 L38 11 L44 13 L50 8 L56 14 L51 20 L53 26 L61 28 V36 L53 38 L51 44 L56 50 L50 56 L44 51 L38 53 L36 61 H28 L26 53 L20 51 L14 56 L8 50 L13 44 L11 38 L3 36 V28 L11 26 L13 20 L8 14 L14 8 L20 13 L26 11 Z',
    kite: 'M32 2 L56 22 L32 62 L8 22 Z',
    slant: 'M16 6 H60 L48 58 H4 Z',
    ribbon: 'M4 10 H60 L52 32 L60 54 H4 L12 32 Z',
    soft: 'M32 5 C35 5 37 7 38 9 L59 49 C61 53 58 57 54 57 H10 C6 57 3 53 5 49 L26 9 C27 7 29 5 32 5 Z',
    vshield: 'M6 6 L32 14 L58 6 V36 C58 48 46 56 32 62 C18 56 6 48 6 36 Z',
    arch: 'M8 60 V30 C8 14 18 4 32 4 C46 4 56 14 56 30 V60 Z',
    trapezoid: 'M12 6 H52 L60 58 H4 Z',
    tablet: 'M10 4 H54 C57 4 60 7 60 10 V54 C60 57 57 60 54 60 H10 C7 60 4 57 4 54 V10 C4 7 7 4 10 4 Z',
    scallop: (() => { let d = ''; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, b = ((i + 0.5) / 16) * Math.PI * 2, R = 29, r = 25.5; d += (i ? 'L' : 'M') + (32 + R * Math.sin(a)).toFixed(1) + ' ' + (32 - R * Math.cos(a)).toFixed(1) + ' L' + (32 + r * Math.sin(b)).toFixed(1) + ' ' + (32 - r * Math.cos(b)).toFixed(1) + ' '; } return d + 'Z'; })(),
    burst: (() => { let d = ''; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, R = i % 2 ? 24 : 30; d += (i ? 'L' : 'M') + (32 + R * Math.sin(a)).toFixed(1) + ' ' + (32 - R * Math.cos(a)).toFixed(1) + ' '; } return d + 'Z'; })(),
  };
  const GEN_GLYPHS = {
    bolt: '<path d="M36 12 L21 35 H31 L27 53 L44 27 H34 Z"/>',
    star: '<path d="M32 12 L37.5 25.5 L52 26.5 L41 36 L44.5 50 L32 42.5 L19.5 50 L23 36 L12 26.5 L26.5 25.5 Z"/>',
    crown: '<path d="M15 42 L13 21 L24 30 L32 17 L40 30 L51 21 L49 42 Z"/><rect x="15" y="44.5" width="34" height="5" rx="1.5"/>',
    flame: '<path d="M32 11 C37 22 47 26 45 40 C44 48 38 53 32 53 C25 53 19 48 20 39 C21 32 26 30 27 23 C30 27 31 31 34 33 C35 26 34 18 32 11 Z"/>',
    chevrons: '<path d="M17 18 L32 29 L47 18 V27 L32 38 L17 27 Z"/><path d="M17 31 L32 42 L47 31 V40 L32 51 L17 40 Z"/>',
    peak: '<path d="M11 47 L26 21 L32 31 L38 23 L53 47 Z"/>',
    wing: '<path d="M12 41 C20 24 35 17 53 15 C47 21 45 25 47 28 C41 28 37 30 35 33 C39 33 41 34 43 36 C35 39 26 43 12 41 Z"/>',
    orbit: '<circle cx="32" cy="32" r="7.5"/><ellipse cx="32" cy="32" rx="20" ry="8.5" fill="none" stroke="currentColor" stroke-width="3.5" transform="rotate(-25 32 32)"/>',
    ball: '<circle cx="32" cy="32" r="15" fill="none" stroke="currentColor" stroke-width="4.5"/><path d="M19 25 L45 39 M25 46 L39 18" stroke="currentColor" stroke-width="3.5" fill="none"/>',
    fang: '<path d="M14 17 H50 L44 30 L38 26 L32 49 L26 26 L20 30 Z"/>',
    rocket: '<path d="M32 10 C40 16 42 28 39 40 H25 C22 28 24 16 32 10 Z"/><circle cx="32" cy="25" r="3.5" fill="var(--bg)"/><path d="M25 33 L18 44 L25 42 Z M39 33 L46 44 L39 42 Z"/><path d="M28 43 H36 L32 53 Z"/>',
    trident: '<path d="M30 24 H34 V54 H30 Z"/><path d="M18 14 L22 14 L22 26 C22 31 26 33 32 33 C38 33 42 31 42 26 V14 L46 14 V27 C46 34 40 38 32 38 C24 38 18 34 18 27 Z"/><path d="M32 8 L36 18 H28 Z M20 8 L24 16 H16 Z M44 8 L48 16 H40 Z"/>',
    gem: '<path d="M20 14 H44 L54 26 L32 52 L10 26 Z"/><path d="M10 26 H54 M24 14 L32 26 L40 14 M32 26 V52" stroke="var(--bg)" stroke-width="2" fill="none"/>',
    arrow: '<path d="M12 32 L34 12 V24 H52 V40 H34 V52 Z" transform="rotate(-45 32 32)"/>',
    sun: '<circle cx="32" cy="32" r="10"/><path d="M32 8 V16 M32 48 V56 M8 32 H16 M48 32 H56 M15 15 L21 21 M43 43 L49 49 M49 15 L43 21 M21 43 L15 49" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
    eye: '<path d="M8 32 C16 20 24 16 32 16 C40 16 48 20 56 32 C48 44 40 48 32 48 C24 48 16 44 8 32 Z"/><circle cx="32" cy="32" r="8" fill="var(--bg)"/><circle cx="32" cy="32" r="4"/>',
    skull: '<path d="M32 12 C21 12 15 19 15 29 C15 35 18 39 22 41 V49 H42 V41 C46 39 49 35 49 29 C49 19 43 12 32 12 Z"/><circle cx="25" cy="30" r="5" fill="var(--bg)"/><circle cx="39" cy="30" r="5" fill="var(--bg)"/><path d="M29 44 H35 V49 H29 Z" fill="var(--bg)"/>',
    horns: '<path d="M10 14 C12 30 20 36 28 36 L26 30 C20 30 14 24 10 14 Z M54 14 C52 30 44 36 36 36 L38 30 C44 30 50 24 54 14 Z"/><path d="M22 34 H42 L38 52 H26 Z"/>',
    wave: '<path d="M8 38 C16 28 22 28 28 34 C34 40 40 40 46 30 C49 25 53 23 57 24 C52 34 46 46 36 46 C28 46 24 40 20 40 C15 40 11 44 8 46 Z"/><path d="M14 26 C22 16 34 14 44 18 C36 18 30 22 26 28 Z"/>',
    swords: '<path d="M14 12 L18 12 L46 46 L50 44 L52 50 L46 52 L44 48 Z M50 12 L46 12 L18 46 L14 44 L12 50 L18 52 L20 48 Z"/>',
    paw: '<ellipse cx="32" cy="40" rx="11" ry="9"/><circle cx="19" cy="27" r="5"/><circle cx="27" cy="19" r="5"/><circle cx="37" cy="19" r="5"/><circle cx="45" cy="27" r="5"/>',
    claw: '<path d="M16 50 C18 34 22 22 30 12 C28 24 27 36 26 50 Z M28 52 C31 36 35 24 43 14 C40 26 39 38 38 52 Z M40 52 C42 40 46 30 52 22 C50 32 49 42 49 52 Z"/>',
  };
  Object.assign(GEN_GLYPHS, {
    heart: '<path d="M32 50 C14 38 10 28 14 21 C18 14 27 15 32 22 C37 15 46 14 50 21 C54 28 50 38 32 50 Z"/>',
    moon: '<path d="M38 12 C26 14 18 23 18 33 C18 44 27 52 38 52 C30 48 26 41 26 32 C26 23 31 16 38 12 Z"/>',
    snowflake: '<path d="M32 10 V54 M13 21 L51 43 M13 43 L51 21" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M26 14 L32 19 L38 14 M26 50 L32 45 L38 50" fill="none" stroke="currentColor" stroke-width="3"/>',
    leaf: '<path d="M14 50 C14 28 28 14 52 12 C50 36 38 50 14 50 Z"/><path d="M16 48 L40 24" stroke="var(--bg)" stroke-width="2.5"/>',
    feather: '<path d="M46 10 C30 14 18 28 18 46 L22 50 C40 48 50 34 52 16 Z"/><path d="M14 54 L40 24" stroke="var(--bg)" stroke-width="2.5"/>',
    key: '<circle cx="22" cy="24" r="9" fill="none" stroke="currentColor" stroke-width="5"/><path d="M29 31 L50 52 M42 44 L47 39 M46 48 L51 43" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
    hammer: '<rect x="16" y="14" width="32" height="12" rx="2"/><rect x="29" y="26" width="6" height="28" rx="2"/>',
    axe: '<path d="M30 12 H34 V54 H30 Z"/><path d="M34 14 C46 14 52 22 52 30 C46 28 40 30 34 34 Z"/>',
    infinity: '<path d="M12 32 C12 24 20 22 25 26 L39 38 C44 42 52 40 52 32 C52 24 44 22 39 26 L25 38 C20 42 12 40 12 32 Z" fill="none" stroke="currentColor" stroke-width="5"/>',
    atom: '<circle cx="32" cy="32" r="4"/><g fill="none" stroke="currentColor" stroke-width="3"><ellipse cx="32" cy="32" rx="20" ry="8"/><ellipse cx="32" cy="32" rx="20" ry="8" transform="rotate(60 32 32)"/><ellipse cx="32" cy="32" rx="20" ry="8" transform="rotate(-60 32 32)"/></g>',
    target: '<g fill="none" stroke="currentColor" stroke-width="4"><circle cx="32" cy="32" r="18"/><circle cx="32" cy="32" r="10"/></g><circle cx="32" cy="32" r="4"/>',
    planet: '<circle cx="32" cy="32" r="12"/><ellipse cx="32" cy="32" rx="22" ry="6" fill="none" stroke="currentColor" stroke-width="3" transform="rotate(-20 32 32)"/>',
    summit: '<circle cx="42" cy="22" r="6"/><path d="M8 50 L24 26 L33 38 L40 30 L56 50 Z"/>',
    tree: '<path d="M32 10 L48 34 H40 L50 46 H14 L24 34 H16 Z"/><rect x="29" y="46" width="6" height="8"/>',
    fish: '<path d="M12 32 C20 20 36 18 46 28 L54 20 V44 L46 36 C36 46 20 44 12 32 Z"/><circle cx="22" cy="30" r="2.5" fill="var(--bg)"/>',
    bird: '<path d="M10 30 C18 26 24 26 30 30 C36 22 44 18 54 18 C48 24 44 30 40 34 C36 42 26 46 16 44 C22 40 24 36 24 34 C20 32 14 32 10 30 Z"/>',
    cat: '<path d="M16 50 V20 L26 30 H38 L48 20 V50 Z"/><circle cx="26" cy="38" r="3" fill="var(--bg)"/><circle cx="38" cy="38" r="3" fill="var(--bg)"/>',
    plus: '<path d="M27 10 H37 V27 H54 V37 H37 V54 H27 V37 H10 V27 H27 Z"/>',
    hash: '<path d="M24 12 L20 52 M40 12 L36 52 M12 26 H52 M10 40 H50" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
    dice: '<rect x="14" y="14" width="36" height="36" rx="7"/><g fill="var(--bg)"><circle cx="23" cy="23" r="3.5"/><circle cx="32" cy="32" r="3.5"/><circle cx="41" cy="41" r="3.5"/></g>',
    note: '<path d="M26 14 L48 10 V40 C48 45 44 48 40 48 C36 48 33 46 33 42 C33 38 36 36 40 36 C41 36 42 36 43 37 V20 L31 22 V44 C31 49 27 52 23 52 C19 52 16 50 16 46 C16 42 19 40 23 40 C24 40 25 40 26 41 Z"/>',
    pad: '<path d="M14 26 C14 22 17 20 21 20 H43 C47 20 50 22 50 26 L54 42 C55 47 50 50 46 46 L41 40 H23 L18 46 C14 50 9 47 10 42 Z"/><g fill="var(--bg)"><rect x="19" y="27" width="10" height="3"/><rect x="22.5" y="23.5" width="3" height="10"/><circle cx="40" cy="27" r="2.5"/><circle cx="45" cy="31" r="2.5"/></g>',
    car: '<path d="M10 38 L14 28 C16 24 19 22 24 22 H40 C45 22 48 24 50 28 L54 38 V44 H10 Z"/><g fill="var(--bg)"><path d="M20 28 H44 L46 33 H18 Z"/><circle cx="20" cy="44" r="5"/><circle cx="44" cy="44" r="5"/></g>',
    helmet: '<path d="M12 40 C12 24 22 14 34 14 C46 14 54 24 54 36 V44 H40 L36 36 H24 V44 H12 Z"/>',
    tower: '<path d="M18 14 H24 V18 H29 V14 H35 V18 H40 V14 H46 V26 L42 30 V52 H22 V30 L18 26 Z"/><rect x="28" y="40" width="8" height="12" fill="var(--bg)"/>',
    spiral: '<path d="M32 32 m-3 0 a3 3 0 1 1 6 0 a7 7 0 1 1 -14 0 a11 11 0 1 1 22 0 a15 15 0 1 1 -30 0 a19 19 0 1 1 38 0" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>',
    pyramid: '<path d="M32 10 L56 52 H8 Z"/><circle cx="32" cy="38" r="6" fill="var(--bg)"/>',
    jewel: '<path d="M32 10 L50 32 L32 54 L14 32 Z"/><path d="M32 20 L41 32 L32 44 L23 32 Z" fill="var(--bg)"/>',
    flag: '<path d="M18 12 H22 V54 H18 Z"/><path d="M22 14 C30 10 36 18 46 14 V34 C36 38 30 30 22 34 Z"/>',
    shuriken: '<path d="M32 8 L37 27 L56 32 L37 37 L32 56 L27 37 L8 32 L27 27 Z"/><circle cx="32" cy="32" r="4" fill="var(--bg)"/>',
    compass: '<circle cx="32" cy="32" r="20" fill="none" stroke="currentColor" stroke-width="3.5"/><path d="M32 14 L37 32 L32 50 L27 32 Z"/>',
    anchor: '<circle cx="32" cy="14" r="4.5" fill="none" stroke="currentColor" stroke-width="3"/><path d="M30 18 H34 V50 H30 Z M22 26 H42 V30 H22 Z"/><path d="M14 36 C14 46 22 52 32 52 C42 52 50 46 50 36" fill="none" stroke="currentColor" stroke-width="4"/>',
    lightning: '<circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-width="3"/><path d="M35 14 L22 35 H31 L28 50 L42 28 H33 Z"/>',
    wolf: '<path d="M14 14 L24 24 H40 L50 14 L48 34 C48 44 40 52 32 54 C24 52 16 44 16 34 Z"/><g fill="var(--bg)"><path d="M23 34 L29 36 L27 39 Z"/><path d="M41 34 L35 36 L37 39 Z"/><path d="M29 46 H35 L32 49 Z"/></g>',
    owl: '<path d="M16 18 L24 24 H40 L48 18 V40 C48 49 40 54 32 54 C24 54 16 49 16 40 Z"/><g fill="var(--bg)"><circle cx="25" cy="33" r="5.5"/><circle cx="39" cy="33" r="5.5"/></g><path d="M30 40 H34 L32 44 Z"/>',
    bear: '<circle cx="19" cy="18" r="6"/><circle cx="45" cy="18" r="6"/><path d="M14 34 C14 22 22 16 32 16 C42 16 50 22 50 34 C50 46 42 53 32 53 C22 53 14 46 14 34 Z"/><g fill="var(--bg)"><circle cx="25" cy="32" r="2.5"/><circle cx="39" cy="32" r="2.5"/><ellipse cx="32" cy="42" rx="6" ry="4.5"/></g>',
  });
  const GEN_MASCOTS = {
    fox: '<path d="M12 12 L24 24 H40 L52 12 L48 34 L32 54 L16 34 Z"/><g fill="var(--bg)"><path d="M22 32 L28 35 L26 38 Z"/><path d="M42 32 L36 35 L38 38 Z"/><path d="M29 48 H35 L32 52 Z"/></g>',
    eagle: '<path d="M8 30 L22 24 L32 28 L42 24 L56 30 L46 34 L40 50 L32 56 L24 50 L18 34 Z"/><circle cx="36" cy="32" r="2.5" fill="var(--bg)"/><path d="M32 40 L38 44 L32 46 Z" fill="var(--bg)"/>',
    lion: '<path d="M32 8 L38 14 L46 12 L48 20 L56 24 L52 32 L56 40 L48 44 L46 52 L38 50 L32 56 L26 50 L18 52 L16 44 L8 40 L12 32 L8 24 L16 20 L18 12 L26 14 Z"/><circle cx="32" cy="33" r="13" fill="var(--bg)"/><circle cx="27" cy="30" r="2"/><circle cx="37" cy="30" r="2"/><path d="M29 37 H35 L32 41 Z"/>',
    shark: '<path d="M6 38 C16 30 26 26 34 26 L40 12 L44 26 C50 28 56 32 58 38 C50 42 40 44 30 44 L24 52 L22 43 C16 42 10 40 6 38 Z"/><circle cx="48" cy="34" r="2" fill="var(--bg)"/>',
    dragon: '<path d="M14 50 C14 36 20 26 30 22 L26 12 L36 18 L44 10 L44 22 C52 26 54 34 50 40 L42 36 L40 44 L34 40 L30 50 Z"/><circle cx="40" cy="28" r="2.5" fill="var(--bg)"/>',
    bull: '<path d="M8 14 C10 22 16 26 22 26 L24 22 C18 22 14 18 8 14 Z M56 14 C54 22 48 26 42 26 L40 22 C46 22 50 18 56 14 Z"/><path d="M22 24 H42 L44 40 C44 48 38 54 32 54 C26 54 20 48 20 40 Z"/><g fill="var(--bg)"><circle cx="27" cy="34" r="2.5"/><circle cx="37" cy="34" r="2.5"/><ellipse cx="32" cy="46" rx="6" ry="3.5"/></g>',
    snake: '<path d="M44 14 C52 14 54 22 48 26 L22 38 C16 41 18 48 26 48 H48 V54 H26 C10 54 8 36 20 32 L44 22 C46 21 46 19 44 19 H36 V14 Z"/><circle cx="46" cy="17" r="1.5" fill="var(--bg)"/>',
    horse: '<path d="M22 54 L24 36 C18 32 16 24 20 16 L28 10 L30 16 L40 18 C46 20 50 26 48 30 L40 30 L38 38 L42 54 Z"/><circle cx="32" cy="20" r="2" fill="var(--bg)"/>',
    stag: '<path d="M24 30 H40 L42 44 C42 50 38 54 32 54 C26 54 22 50 22 44 Z"/><path d="M26 30 L18 18 L12 18 M18 18 L16 10 M22 24 L24 14 M38 30 L46 18 L52 18 M46 18 L48 10 M42 24 L40 14" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/><g fill="var(--bg)"><circle cx="28" cy="38" r="2"/><circle cx="36" cy="38" r="2"/></g>',
    panda: '<circle cx="18" cy="18" r="7"/><circle cx="46" cy="18" r="7"/><circle cx="32" cy="34" r="18" fill="none" stroke="currentColor" stroke-width="4"/><ellipse cx="25" cy="32" rx="5" ry="6"/><ellipse cx="39" cy="32" rx="5" ry="6"/><ellipse cx="32" cy="43" rx="4" ry="3"/>',
    rabbit: '<path d="M24 32 C20 22 20 10 24 8 C28 10 28 22 28 30 Z M40 32 C44 22 44 10 40 8 C36 10 36 22 36 30 Z"/><circle cx="32" cy="42" r="13"/><g fill="var(--bg)"><circle cx="27" cy="40" r="2"/><circle cx="37" cy="40" r="2"/></g>',
    rhino: '<path d="M10 40 C10 30 18 24 28 24 L34 12 L36 24 C46 24 54 30 54 40 C54 48 46 52 36 52 H28 C18 52 10 48 10 40 Z"/><circle cx="40" cy="36" r="2.5" fill="var(--bg)"/>',
  };
  Object.assign(GEN_MASCOTS, {
    tiger: '<path d="M14 14 L22 20 H42 L50 14 L50 36 C50 46 42 54 32 54 C22 54 14 46 14 36 Z"/><g fill="var(--bg)"><path d="M30 20 L32 28 L34 20 Z"/><path d="M14 30 L22 32 L14 34 Z"/><path d="M50 30 L42 32 L50 34 Z"/><circle cx="25" cy="34" r="2.5"/><circle cx="39" cy="34" r="2.5"/><path d="M28 44 H36 L32 48 Z"/></g>',
    gorilla: '<path d="M16 28 C16 16 24 10 32 10 C40 10 48 16 48 28 L50 40 C50 50 42 56 32 56 C22 56 14 50 14 40 Z"/><g fill="var(--bg)"><path d="M20 28 H44 V34 H20 Z"/><ellipse cx="32" cy="44" rx="9" ry="6"/></g><g><circle cx="26" cy="31" r="2"/><circle cx="38" cy="31" r="2"/></g>',
    octopus: '<path d="M18 30 C18 18 24 10 32 10 C40 10 46 18 46 30 C46 34 44 36 44 36 L50 50 L44 46 L40 54 L36 44 L32 54 L28 44 L24 54 L20 46 L14 50 L20 36 C20 36 18 34 18 30 Z"/><g fill="var(--bg)"><circle cx="27" cy="27" r="3"/><circle cx="37" cy="27" r="3"/></g>',
    penguin: '<path d="M32 8 C42 8 46 18 46 30 C46 44 42 56 32 56 C22 56 18 44 18 30 C18 18 22 8 32 8 Z"/><path d="M32 18 C38 18 40 26 40 34 C40 44 37 50 32 50 C27 50 24 44 24 34 C24 26 26 18 32 18 Z" fill="var(--bg)"/><path d="M29 22 L35 22 L32 27 Z"/>',
    phoenix: '<path d="M32 8 L36 22 L52 12 L44 28 L58 30 L42 36 L48 52 L32 42 L16 52 L22 36 L6 30 L20 28 L12 12 L28 22 Z"/><circle cx="32" cy="30" r="3" fill="var(--bg)"/>',
    hornet: '<ellipse cx="32" cy="38" rx="9" ry="14"/><g fill="var(--bg)"><rect x="23" y="34" width="18" height="3"/><rect x="23" y="41" width="18" height="3"/></g><circle cx="32" cy="20" r="6"/><path d="M24 28 C14 20 10 14 14 10 C20 12 24 20 26 26 Z M40 28 C50 20 54 14 50 10 C44 12 40 20 38 26 Z" opacity=".75"/>',
  });
  Object.assign(GEN_GLYPHS, GEN_MASCOTS);
  ['wolf', 'owl', 'bear', 'cat'].forEach((k) => { GEN_MASCOTS[k] = GEN_GLYPHS[k]; });
  const GEN_FONTS = ['Arial Black, Arial, sans-serif', 'Impact, Haettenschweiler, sans-serif', 'Georgia, Times New Roman, serif', 'Trebuchet MS, Verdana, sans-serif', 'Verdana, Geneva, sans-serif', 'Courier New, Courier, monospace', 'Palatino Linotype, Book Antiqua, Palatino, serif', 'Tahoma, Geneva, sans-serif', 'Franklin Gothic Medium, Arial Narrow, sans-serif', 'Lucida Console, Monaco, monospace', 'Garamond, Baskerville, serif', 'Segoe UI, Helvetica, Arial, sans-serif',
    'Times New Roman, Times, serif', 'Comic Sans MS, Comic Neue, cursive', 'Brush Script MT, Segoe Script, cursive', 'Copperplate, Copperplate Gothic Light, fantasy', 'Rockwell, Roboto Slab, Courier New, serif', 'Century Gothic, Futura, Avenir, sans-serif', 'Candara, Calibri, sans-serif', 'Constantia, Cambria, serif', 'Consolas, Menlo, monospace', 'Gill Sans, Gill Sans MT, Calibri, sans-serif', 'Optima, Candara, sans-serif', 'Didot, Bodoni MT, serif', 'American Typewriter, Courier, serif', 'Helvetica Neue, Helvetica, Arial, sans-serif', 'Arial Narrow, Roboto Condensed, sans-serif', 'Baskerville, Baskerville Old Face, serif', 'Lucida Sans, Lucida Grande, sans-serif', 'Papyrus, fantasy'];
  const GEN_STYLES = 20; // … 14 stripes · 15 hoops · 16 radial · 17 checks · 18 pinstripes · 19 outline
  const GEN_ARCHES = ['badge', 'wordmark', 'monogram', 'emblem', 'roundel', 'pixel', 'geo', 'mascot', 'shirt', 'sunset', 'flag', 'patch', 'cube', 'mosaic', 'streak', 'crossed', 'tag', 'pixeltext', 'neon', 'gradtext', 'keycaps', 'stencil', 'appicon', 'vertical', 'twotone'];
  // a 3×5 pixel font for the pixel-text logos (rows top to bottom)
  const PIXFONT = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
    0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110', 6: '011100110101010', 7: '111001010010010', 8: '010101010101010', 9: '010101011001110' }; // 0 solid · 1 dark + rim · 2 white · 3 diagonal split · 4 gradient · 5 ring · 6 stripe · 7 band · 8 halves · 9 chevron · 10 quarters · 11 double rim · 12 sunburst · 13 dots
  const GEN_DECOS = 5;   // 0 none · 1 star · 2 three stars · 3 ribbon · 4 top bar
  const GEN_SET = new Set();
  /** Rotate a hex colour's hue: the second colour of a generated logo. */
  function hueShift(hex, deg, light) {
    let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0, l = (mx + mn) / 2;
    if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    h = (h + deg / 360 + 1) % 1; l = light != null ? light : l; s = Math.max(s, 0.55);
    const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0'); };
    return '#' + f(0) + f(8) + f(4);
  }
  function genLogo(name, color, tag, monoOnly, seed, opt) {
    const O = opt && typeof opt === 'object' ? opt : null; // a logo designed by hand: every choice fixed, nothing random
    if (O && typeof O.img === 'string' && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(O.img)) return O.img; // an uploaded image
    if (O && O.text) tag = String(O.text); // its own letters instead of the club's tag
    if (O && O.nm && O.arch !== 'wordmark') name = String(O.nm); // (the name it was designed under: a later rename does not change the drawing)
    const h = (k) => hash(name + (seed ? '#' + seed : '') + '|' + k), pk = (arr, k) => arr[Math.floor(h(k) * arr.length)];
    const c = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#3b82f6';
    const lumOf = (x) => 0.2126 * parseInt(x.slice(1, 3), 16) / 255 + 0.7152 * parseInt(x.slice(3, 5), 16) / 255 + 0.0722 * parseInt(x.slice(5, 7), 16) / 255;
    const light = lumOf(c) > 0.62;
    const c2 = O && /^#[0-9a-f]{6}$/i.test(O.c2 || '') ? O.c2 : pk(logoC2(c), 'c2');
    const shape = GEN_SHAPES[O && GEN_SHAPES[O.shape] ? O.shape : pk(Object.keys(GEN_SHAPES), 's')];
    const style = O && O.style >= 0 && O.style < GEN_STYLES ? +O.style : Math.floor(h('v') * GEN_STYLES);
    const arch = O ? (GEN_ARCHES.includes(O.arch) ? O.arch : 'badge') : (() => { const r = h('arch'); if (r < 0.22) return 'badge'; if (r < 0.34) return 'tag'; const rest = GEN_ARCHES.filter((a) => a !== 'badge' && a !== 'tag'); return rest[Math.floor(((r - 0.34) / 0.66) * rest.length)]; })();
    if (arch !== 'badge') return logoArch(arch, { name, tag, c, c2, light, lumOf, h, pk, O, shape, monoOnly });
    const darkBg = '#0c1224', bg = style === 1 || style === 5 || style === 19 ? darkBg : style === 2 ? (light ? darkBg : '#f8fafc') : c;
    let ink = style === 1 || style === 2 || style === 5 || style === 19 ? c : light ? darkBg : '#ffffff';
    if ((style === 1 || style === 5 || style === 19) && lumOf(c) < 0.12) ink = c2;
    const P = `<path d="${shape}"/>`, clip = (inner) => `<g clip-path="url(#k)">${inner}</g>`;
    let body = `<defs><clipPath id="k"><path d="${shape}"/></clipPath><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${hueShift(c, 20, 0.25)}"/></linearGradient></defs>`;
    body += `<g fill="${style === 4 ? 'url(#g)' : bg}">${P}</g>`;
    if (style === 3) body += clip(`<path d="M64 0 L64 64 L0 64 Z" fill="${c2}" opacity=".9"/>`);
    if (style === 6) body += clip(`<path d="M-8 44 L44 -8 L58 6 L6 58 Z" fill="${c2}" opacity=".85"/>`);
    if (style === 7) body += clip(`<rect x="0" y="24" width="64" height="16" fill="${c2}" opacity=".85"/>`); // horizontal band
    if (style === 8) body += clip(`<rect x="32" y="0" width="32" height="64" fill="${c2}" opacity=".85"/>`); // halves
    if (style === 9) body += clip(`<path d="M0 22 L32 40 L64 22 V34 L32 52 L0 34 Z" fill="${c2}" opacity=".8"/>`); // chevron
    if (style === 10) body += clip(`<path d="M32 0 H64 V32 H32 Z M0 32 H32 V64 H0 Z" fill="${c2}" opacity=".8"/>`); // quarters
    if (style === 12) { let r = ''; for (let i = 0; i < 12; i++) r += `<path d="M32 32 L${(32 + 60 * Math.sin((i * 30 - 6) * Math.PI / 180)).toFixed(1)} ${(32 - 60 * Math.cos((i * 30 - 6) * Math.PI / 180)).toFixed(1)} L${(32 + 60 * Math.sin((i * 30 + 6) * Math.PI / 180)).toFixed(1)} ${(32 - 60 * Math.cos((i * 30 + 6) * Math.PI / 180)).toFixed(1)} Z"/>`; body += clip(`<g fill="${c2}" opacity=".35">${r}</g>`); } // sunburst
    if (style === 13) { let d = ''; for (let y = 6; y < 64; y += 8) for (let x = 6 + (y % 16 ? 4 : 0); x < 64; x += 8) d += `<circle cx="${x}" cy="${y}" r="1.6"/>`; body += clip(`<g fill="${c2}" opacity=".45">${d}</g>`); } // dots
    if (style === 14) { let r = ''; for (let x = 4; x < 64; x += 12) r += `<rect x="${x}" y="0" width="6" height="64"/>`; body += clip(`<g fill="${c2}" opacity=".8">${r}</g>`); } // stripes
    if (style === 15) { let r = ''; for (let y = 6; y < 64; y += 12) r += `<rect x="0" y="${y}" width="64" height="6"/>`; body += clip(`<g fill="${c2}" opacity=".8">${r}</g>`); } // hoops
    if (style === 16) body += clip(`<defs><radialGradient id="rg" cx=".5" cy=".4" r=".65"><stop offset="0" stop-color="${hueShift(c, 0, 0.62)}"/><stop offset="1" stop-color="${hueShift(c, 10, 0.2)}"/></radialGradient></defs><rect width="64" height="64" fill="url(#rg)"/>`); // radial
    if (style === 17) { let r = ''; for (let y = 0; y < 64; y += 8) for (let x = (y / 8) % 2 ? 8 : 0; x < 64; x += 16) r += `<rect x="${x}" y="${y}" width="8" height="8"/>`; body += clip(`<g fill="${c2}" opacity=".45">${r}</g>`); } // checks
    if (style === 18) { let r = ''; for (let k = -64; k < 64; k += 7) r += `<path d="M${k} 64 L${k + 64} 0" />`; body += clip(`<g stroke="${c2}" stroke-width="1.6" opacity=".55">${r}</g>`); } // pinstripes
    if (style === 19) body += `<g fill="${darkBg}" transform="translate(32 32) scale(.84) translate(-32 -32)">${P}</g>`; // outline: a thick ring of the club colour
    if (style === 5) body += `<g fill="none" stroke="${c}" stroke-width="5">${P}</g><g fill="none" stroke="${c2}" stroke-width="1.5" transform="translate(32 32) scale(.8) translate(-32 -32)">${P}</g>`;
    else if (style === 11) body += `<g fill="none" stroke="rgba(0,0,0,.3)" stroke-width="2">${P}</g><g fill="none" stroke="${c2}" stroke-width="3.5" transform="translate(32 32) scale(.82) translate(-32 -32)">${P}</g>`; // double rim
    else body += `<g fill="none" stroke="${style === 1 ? c : 'rgba(0,0,0,.28)'}" stroke-width="${style === 1 ? 3 : 2}">${P}</g>`;
    if ((O ? !!O.inner : h('in') < 0.3) && style !== 5 && style !== 11) body += `<g fill="none" stroke="${style === 2 ? c : 'rgba(255,255,255,.55)'}" stroke-width="1.2" transform="translate(32 32) scale(.84) translate(-32 -32)">${P}</g>`;
    // decoration: stars, a ribbon or a bar
    const deco = O ? +O.deco || 0 : (() => { const r = h('deco'); return r < 0.62 ? 0 : r < 0.72 ? 1 : r < 0.82 ? 2 : r < 0.91 ? 3 : 4; })();
    const star = (x, y, r) => { let d = ''; for (let i = 0; i < 10; i++) { const a = (i * 36) * Math.PI / 180, rr = i % 2 ? r * 0.45 : r; d += (i ? 'L' : 'M') + (x + rr * Math.sin(a)).toFixed(1) + ' ' + (y - rr * Math.cos(a)).toFixed(1); } return `<path d="${d}Z"/>`; };
    let decoTop = 0, decoBot = 0;
    if (deco === 1) { body += `<g fill="${c2 === bg ? ink : c2}">${star(32, 11, 3.6)}</g>`; decoTop = 4; }
    if (deco === 2) { body += `<g fill="${c2 === bg ? ink : c2}">${star(24, 12.5, 2.6)}${star(32, 10.5, 3.2)}${star(40, 12.5, 2.6)}</g>`; decoTop = 4; }
    if (deco === 3) { body += clip(`<rect x="0" y="47" width="64" height="7" fill="${c2}"/>`); decoBot = 4; }
    if (deco === 4) { body += clip(`<rect x="0" y="9" width="64" height="4" fill="${c2}"/>`); decoTop = 3; }
    const letters = String(tag || name.split(/\s+/).map((w) => w[0]).join('')).replace(/[^A-Za-z0-9ÄÖÜ]/g, '').toUpperCase().slice(0, 4) || 'RL';
    const mono = O ? O.emblem === 'tag' || O.emblem === 'letter' || !GEN_GLYPHS[O.emblem] : monoOnly || h('m') < 0.42;
    const font = O ? GEN_FONTS[O.font] || GEN_FONTS[0] : monoOnly ? GEN_FONTS[0] : pk(GEN_FONTS, 'f'), italic = (O ? O.italic : h('it') < 0.6) ? 'italic' : 'normal';
    const cy = 32 + (decoTop - decoBot) / 2, glyphBg = style === 19 ? darkBg : style === 4 || style === 0 || style === 3 || style === 6 || style >= 7 ? c : bg;
    const text = (txt, fs, y) => `<text x="32" y="${y}" text-anchor="middle" font-family="${font}" font-weight="900" font-style="${italic}" font-size="${fs}" fill="${ink}" letter-spacing="-0.5" paint-order="stroke" stroke="${style >= 7 && style !== 11 ? 'rgba(0,0,0,.25)' : 'none'}" stroke-width="1.2">${txt.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
    if (mono) {
      const single = O ? O.emblem === 'letter' : !monoOnly && h('one') < 0.35, txt = single ? letters[0] : letters;
      const fs = single ? 34 : txt.length >= 4 ? 15 : txt.length === 3 ? 19 : txt.length === 2 ? 25 : 32;
      const bar = !single && (O ? !!O.bar : h('bar') < 0.35) ? `<rect x="18" y="${cy + fs * 0.5}" width="28" height="3" rx="1.5" fill="${ink}"/>` : '';
      body += text(txt, fs, (cy + fs * 0.36).toFixed(1)) + bar;
    } else {
      const g = GEN_GLYPHS[O ? O.emblem : pk(Object.keys(GEN_GLYPHS), 'g')];
      const withTag = O ? !!O.withTag : h('wt') < 0.25; // a small emblem over the club's tag
      if (withTag) {
        body += `<g fill="${ink}" color="${ink}" style="--bg:${glyphBg}" transform="translate(32 ${cy - 7}) scale(.5) translate(-32 -32)">${g}</g>`;
        const fs = letters.length >= 4 ? 10 : letters.length === 3 ? 12 : 14;
        body += text(letters, fs, (cy + 15).toFixed(1));
      } else {
        const sc = O ? 0.8 : 0.72 + h('gs') * 0.16;
        body += `<g fill="${ink}" color="${ink}" style="--bg:${glyphBg}" transform="translate(32 ${cy}) scale(${sc.toFixed(2)}) translate(-32 -32)">${g}</g>`;
      }
    }
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`);
  }
  /** The other kinds of logo: wordmarks, monograms, standalone emblems, roundels, pixel crests, abstract marks and mascots. */
  function logoArch(arch, o) {
    const { name, c, c2, lumOf, O } = o, darkBg = '#0c1224';
    const vh = O ? (k) => hash(name + '#v' + (O.vseed || 0) + '|' + k) : o.h, vpk = (arr, k) => arr[Math.floor(vh(k) * arr.length)];
    const main = lumOf(c) < 0.14 ? hueShift(c, 0, 0.6) : c, acc = c2 === main || Math.abs(lumOf(c2) - lumOf(main)) < 0.04 ? '#f8fafc' : c2; // readable on the dark tile
    const letters = String(o.tag || name.split(/\s+/).map((w) => w[0]).join('')).replace(/[^A-Za-z0-9ÄÖÜ]/g, '').toUpperCase().slice(0, 4) || 'RL';
    const font = O ? GEN_FONTS[O.font] || GEN_FONTS[0] : vpk(GEN_FONTS, 'f'), italic = (O ? O.italic : vh('it') < 0.55) ? 'italic' : 'normal';
    const esc2 = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const T = (txt, fs, x, y, fill, extra) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="${font}" font-weight="900" font-style="${italic}" font-size="${fs}" fill="${fill}" ${extra || ''}>${esc2(txt)}</text>`;
    const glyphKey = O && GEN_GLYPHS[O.emblem] ? O.emblem : vpk(Object.keys(GEN_GLYPHS), 'g');
    let b = '';
    if (arch === 'wordmark') {
      const v = O && O.v != null ? +O.v % 10 : Math.floor(vh('wv') * 10), fs = letters.length >= 4 ? 19 : letters.length === 3 ? 24 : 30;
      if (v === 0) b = T(letters, fs, 32, 36, main, `stroke="${darkBg}" stroke-width="1" paint-order="stroke"`) + `<path d="M10 44 C24 40 40 40 56 44 L54 48 C40 45 24 45 8 48 Z" fill="${acc}"/>`;
      else if (v === 1) b = `<path d="M10 18 H58 L54 46 H6 Z" fill="${main}"/>` + T(letters, fs - 2, 32, 32 + fs * 0.3, lumOf(main) > 0.6 ? darkBg : '#fff');
      else if (v === 2) b = T(letters, fs, 32, 32 + fs * 0.34, main) + `<path d="M14 46 L50 16" stroke="${acc}" stroke-width="3.5" stroke-linecap="round"/>`;
      else if (v === 3) b = T(letters.slice(0, 2), 22, 32, 30, main) + T(letters.slice(2) || letters[0], 22, 32, 52, acc);
      else if (v === 4) b = T(letters, fs, 32, 32 + fs * 0.34, main, `stroke="${acc}" stroke-width="2.2" paint-order="stroke"`);
      else if (v === 5) b = `<rect x="5" y="19" width="54" height="26" rx="13" fill="none" stroke="${acc}" stroke-width="3"/>` + T(letters, fs - 4, 32, 32 + (fs - 4) * 0.34, main);
      else if (v === 6) b = `<rect x="4" y="16" width="56" height="32" fill="${acc}"/><rect x="4" y="16" width="56" height="32" fill="none" stroke="${main}" stroke-width="2.5"/>` + T(letters, fs - 2, 32, 32 + (fs - 2) * 0.34, lumOf(acc) > 0.55 ? darkBg : '#fff');
      else if (v === 7) b = `<path d="M6 24 H58 M6 40 H58" stroke="${acc}" stroke-width="2"/>` + T(letters, fs - 2, 32, 32 + (fs - 2) * 0.34, main);
      else if (v === 8) b = `<circle cx="${letters.length >= 3 ? 12 : 16}" cy="32" r="6" fill="${acc}"/>` + T(letters, fs - 3, 36, 32 + (fs - 3) * 0.34, main);
      else b = T(letters, fs + 2, 34, 33 + fs * 0.34, acc, 'opacity=".55"') + T(letters, fs + 2, 31, 30 + fs * 0.34, main); // drop shadow
    } else if (arch === 'monogram') {
      const a = letters[0], z = letters[1] || letters[0], v = O && O.v != null ? +O.v % 3 : Math.floor(vh('mv') * 3);
      if (v === 0) b = `<circle cx="32" cy="32" r="27" fill="none" stroke="${acc}" stroke-width="3"/>`;
      if (v === 1) b = `<path d="M32 3 L61 32 L32 61 L3 32 Z" fill="none" stroke="${acc}" stroke-width="3"/>`;
      b += T(a, 36, 26, 44, main, `stroke="${darkBg}" stroke-width="1.5" paint-order="stroke"`) + T(z, 30, 40, 48, acc, `stroke="${darkBg}" stroke-width="1.5" paint-order="stroke"`);
    } else if (arch === 'emblem') {
      const rot = O && O.v != null ? [0, -12, 12, -20, 20][+O.v % 5] : vpk([0, 0, -12, 12, -20, 20], 'rot');
      b = `<g fill="${main}" color="${main}" stroke="${acc}" stroke-width="1.6" paint-order="stroke" style="--bg:${darkBg}" transform="rotate(${rot} 32 32) translate(32 32) scale(1.05) translate(-32 -32)">${GEN_GLYPHS[glyphKey]}</g>`;
    } else if (arch === 'roundel') {
      const nm = esc2(String(name).toUpperCase().slice(0, 26)), center = O ? O.emblem === 'tag' || O.emblem === 'letter' || !GEN_GLYPHS[O.emblem] : vh('rc') < 0.4;
      const rv = O && O.v != null ? +O.v % 3 : Math.floor(vh('rv') * 3);
      b = `<defs><path id="ring" d="M32 32 m-22.5 0 a22.5 22.5 0 1 1 45 0 a22.5 22.5 0 1 1 -45 0"/></defs><circle cx="32" cy="32" r="30" fill="${main}"/><circle cx="32" cy="32" r="18" fill="${darkBg}"/><circle cx="32" cy="32" r="18" fill="none" stroke="${acc}" stroke-width="1.5"/>`
        + (rv === 1 ? `<circle cx="32" cy="32" r="29" fill="none" stroke="${acc}" stroke-width="1.2" stroke-dasharray="2 2"/>` : rv === 2 ? `<circle cx="32" cy="32" r="30.5" fill="none" stroke="${darkBg}" stroke-width="1.2"/><circle cx="32" cy="32" r="28.6" fill="none" stroke="${acc}" stroke-width="1"/>` : '')
        + `<text font-family="${font}" font-weight="800" font-size="6.2" letter-spacing="0.6" fill="${lumOf(main) > 0.6 ? darkBg : '#fff'}"><textPath href="#ring" startOffset="2%">${nm} · ${nm}</textPath></text>`
        + (center ? T(letters.slice(0, 3), letters.length >= 3 ? 12 : 16, 32, 37, acc) : `<g fill="${acc}" color="${acc}" style="--bg:${darkBg}" transform="translate(32 32) scale(.44) translate(-32 -32)">${GEN_GLYPHS[glyphKey]}</g>`);
    } else if (arch === 'pixel') {
      const bits = []; for (let i = 0; i < 15; i++) bits.push(vh('px' + i) < 0.5); if (bits.filter(Boolean).length < 5) bits[2] = bits[7] = bits[12] = bits[6] = bits[8] = true;
      let cells = ''; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { const k = y * 3 + (x < 3 ? x : 4 - x); if (bits[k]) cells += `<rect x="${14.5 + x * 7}" y="${14.5 + y * 7}" width="7" height="7"/>`; }
      b = `<defs><clipPath id="k"><path d="${o.shape}"/></clipPath></defs><path d="${o.shape}" fill="${main}"/><g clip-path="url(#k)" fill="${lumOf(main) > 0.6 ? darkBg : acc === main ? '#fff' : acc}">${cells}</g><path d="${o.shape}" fill="none" stroke="rgba(0,0,0,.3)" stroke-width="2"/>`;
    } else if (arch === 'geo') {
      const v = O && O.v != null ? +O.v % 14 : Math.floor(vh('gv') * 14), rot = vpk([0, 0, 15, 30, 45, -15], 'gr');
      const G = [
        `<circle cx="32" cy="32" r="26" fill="${main}"/><circle cx="32" cy="32" r="18" fill="${acc}"/><circle cx="32" cy="32" r="10" fill="${main}"/><circle cx="32" cy="32" r="4" fill="${acc}"/>`,
        `<g opacity=".85"><circle cx="24" cy="26" r="15" fill="${main}"/><circle cx="40" cy="26" r="15" fill="${acc}"/><circle cx="32" cy="40" r="15" fill="${main}"/></g>`,
        `<path d="M8 14 L32 30 L56 14 V26 L32 42 L8 26 Z" fill="${main}"/><path d="M8 32 L32 48 L56 32 V44 L32 60 L8 44 Z" fill="${acc}"/>`,
        `<path d="M32 4 L60 52 H4 Z" fill="${main}"/><path d="M32 52 L18 28 H46 Z" fill="${acc}"/>`,
        `<g fill="${main}"><path d="M10 54 L30 10 H38 L18 54 Z"/><path d="M26 54 L46 10 H54 L34 54 Z"/></g><path d="M18 54 L38 10 H46 L26 54 Z" fill="${acc}"/>`,
        `<circle cx="32" cy="32" r="12" fill="${main}"/><circle cx="32" cy="32" r="24" fill="none" stroke="${acc}" stroke-width="3" stroke-dasharray="10 6"/><circle cx="56" cy="32" r="4" fill="${acc}"/>`,
        `<path d="M32 4 L56 18 V46 L32 60 L8 46 V18 Z" fill="${main}"/><path d="M32 16 L46 24 V40 L32 48 L18 40 V24 Z" fill="${acc}"/><path d="M32 26 L38 29 V35 L32 38 L26 35 V29 Z" fill="${main}"/>`,
        `<path d="M32 4 L60 32 L32 60 Z" fill="${main}"/><path d="M32 4 L4 32 L32 60 Z" fill="${acc}"/>`,
        `<g fill="${main}"><rect x="10" y="10" width="20" height="20" rx="3"/><rect x="34" y="34" width="20" height="20" rx="3"/></g><g fill="${acc}"><rect x="34" y="10" width="20" height="20" rx="10"/><rect x="10" y="34" width="20" height="20" rx="10"/></g>`,
        `<path d="M8 50 Q32 2 56 50" fill="none" stroke="${main}" stroke-width="7" stroke-linecap="round"/><path d="M18 50 Q32 24 46 50" fill="none" stroke="${acc}" stroke-width="5" stroke-linecap="round"/>`,
        `<g fill="none" stroke-width="5" stroke-linecap="round"><path d="M10 20 H54" stroke="${main}"/><path d="M10 32 H44" stroke="${acc}"/><path d="M10 44 H34" stroke="${main}"/></g>`,
        `<path d="M32 6 C46 6 56 18 56 32 C56 46 46 58 32 58 C40 50 44 42 44 32 C44 22 40 14 32 6 Z" fill="${main}"/><circle cx="24" cy="32" r="10" fill="${acc}"/>`,
        `<path d="M6 46 L20 20 L32 40 L44 14 L58 46 Z" fill="${main}"/><path d="M20 20 L26 30 L14 30 Z M44 14 L50 26 L38 26 Z" fill="${acc}"/>`,
        `<g fill="${main}"><circle cx="16" cy="16" r="6"/><circle cx="32" cy="16" r="6"/><circle cx="48" cy="16" r="6"/><circle cx="16" cy="32" r="6"/><circle cx="48" cy="32" r="6"/><circle cx="16" cy="48" r="6"/><circle cx="32" cy="48" r="6"/><circle cx="48" cy="48" r="6"/></g><circle cx="32" cy="32" r="8" fill="${acc}"/>`,
      ];
      b = `<g transform="rotate(${v === 0 || v === 5 ? 0 : rot} 32 32)">${G[v]}</g>`;
    } else if (arch === 'tag') { // just the tag, in a font: weight, spacing, case, slant and width vary
      const wt = vpk([400, 600, 700, 800, 900, 900], 'tw'), ls = vpk([-1.5, -0.5, 0, 0, 1, 2.5], 'tl'), lower = vh('tc') < 0.18, sx = vpk([0.78, 0.9, 1, 1, 1.12, 1.25], 'tx');
      const col = vpk([main, main, '#f8fafc', acc], 'tf'), outline = vh('to') < 0.12, shadow = !outline && vh('ts') < 0.2;
      const txt = lower ? letters.toLowerCase() : letters, fs = (txt.length >= 4 ? 20 : txt.length === 3 ? 26 : 32) / Math.max(1, sx * 0.95);
      const attrs = `font-weight="${wt}" letter-spacing="${ls}" ${outline ? `fill="none" stroke="${col}" stroke-width="1.6"` : `fill="${col}"`}`;
      const one = (dx, dy, fill) => `<text x="${32 / sx + dx}" y="${32 + fs * 0.35 + dy}" text-anchor="middle" font-family="${font}" font-style="${italic}" font-size="${fs.toFixed(1)}" ${fill ? `font-weight="${wt}" letter-spacing="${ls}" fill="${fill}"` : attrs}>${esc2(txt)}</text>`;
      b = `<g transform="scale(${sx} 1)">${shadow ? one(1.5 / sx, 1.5, acc === col ? darkBg : acc) : ''}${one(0, 0)}</g>`;
    } else if (arch === 'pixeltext') { // the tag in a 3×5 pixel font
      const tx = letters.slice(0, 4).split('').filter((ch) => PIXFONT[ch]); const n = Math.max(1, tx.length), cell = Math.min(7, 54 / (4 * n - 1)), w = cell * (4 * n - 1), x0 = 32 - w / 2, y0 = 32 - cell * 2.5;
      let px = ''; tx.forEach((ch, i) => PIXFONT[ch].split('').forEach((bit, k) => { if (bit === '1') px += `<rect x="${(x0 + (i * 4 + (k % 3)) * cell).toFixed(2)}" y="${(y0 + Math.floor(k / 3) * cell).toFixed(2)}" width="${(cell - 0.4).toFixed(2)}" height="${(cell - 0.4).toFixed(2)}"/>`; }));
      const framed = vh('pf') < 0.5;
      b = (framed ? `<rect x="3" y="${(y0 - cell * 1.2).toFixed(1)}" width="58" height="${(cell * 7.4).toFixed(1)}" rx="3" fill="${darkBg}" stroke="${acc}" stroke-width="1.5"/>` : '') + `<g fill="${main}">${px}</g>`;
    } else if (arch === 'neon') { // glowing neon outline lettering
      const fs = letters.length >= 4 ? 19 : letters.length === 3 ? 24 : 30;
      b = `<defs><filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
        + (vh('nf') < 0.5 ? `<rect x="5" y="14" width="54" height="36" rx="8" fill="none" stroke="${acc}" stroke-width="1.4" filter="url(#glow)"/>` : '')
        + `<g filter="url(#glow)">${T(letters, fs, 32, 32 + fs * 0.34, 'none', `stroke="${main}" stroke-width="1.8"`)}</g>`;
    } else if (arch === 'gradtext') { // the tag filled with a two-colour gradient
      const fs = letters.length >= 4 ? 20 : letters.length === 3 ? 26 : 32, ang = vpk([[0, 0, 1, 1], [0, 0, 0, 1], [0, 0, 1, 0], [1, 0, 0, 1]], 'ga');
      b = `<defs><linearGradient id="tg" x1="${ang[0]}" y1="${ang[1]}" x2="${ang[2]}" y2="${ang[3]}"><stop offset="0" stop-color="${main}"/><stop offset="1" stop-color="${acc}"/></linearGradient></defs>` + T(letters, fs, 32, 32 + fs * 0.35, 'url(#tg)');
    } else if (arch === 'keycaps') { // one letter per tile, like keyboard keys
      const tx = letters.slice(0, 4), n = tx.length, size = Math.min(16, 56 / n - 2), gap = 2, w = n * size + (n - 1) * gap, x0 = 32 - w / 2, round = vpk([1, 3, size / 2], 'kr');
      b = tx.split('').map((ch, i) => { const x = x0 + i * (size + gap), fill = i % 2 && vh('ka') < 0.5 ? acc : main; return `<rect x="${x.toFixed(1)}" y="${(32 - size / 2 + 1.5).toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" rx="${round}" fill="${darkBg}"/><rect x="${x.toFixed(1)}" y="${(32 - size / 2).toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" rx="${round}" fill="${fill}"/>` + T(ch, size * 0.72, x + size / 2, 32 + size * 0.25, lumOf(fill) > 0.6 ? darkBg : '#fff'); }).join('');
    } else if (arch === 'stencil') { // stencilled letters cut by gaps
      const fs = letters.length >= 4 ? 22 : letters.length === 3 ? 27 : 34;
      b = `<defs><mask id="stm"><rect width="64" height="64" fill="#fff"/><g fill="#000">${vh('sm') < 0.5 ? '<rect x="0" y="31" width="64" height="2.2"/>' : '<rect x="0" y="27" width="64" height="1.8"/><rect x="0" y="36" width="64" height="1.8"/>'}</g></mask></defs><g mask="url(#stm)">${T(letters, fs, 32, 32 + fs * 0.35, main)}</g>`;
      if (vh('sb') < 0.45) b = `<rect x="4" y="12" width="56" height="40" fill="none" stroke="${acc}" stroke-width="2" stroke-dasharray="6 3"/>` + b;
    } else if (arch === 'appicon') { // a rounded app tile with one letter or an emblem
      const r = vpk([8, 12, 16, 32], 'ar'), useG = vh('ag') < 0.4;
      b = `<rect x="4" y="4" width="56" height="56" rx="${r}" fill="${main}"/>` + (vh('ab') < 0.4 ? `<rect x="4" y="34" width="56" height="26" rx="${Math.min(r, 13)}" fill="${acc}" opacity=".35"/>` : '')
        + (useG ? `<g fill="${lumOf(main) > 0.6 ? darkBg : '#fff'}" color="${lumOf(main) > 0.6 ? darkBg : '#fff'}" style="--bg:${main}" transform="translate(32 32) scale(.7) translate(-32 -32)">${GEN_GLYPHS[glyphKey]}</g>` : T(letters[0], 38, 32, 45, lumOf(main) > 0.6 ? darkBg : '#fff'));
    } else if (arch === 'vertical') { // the tag stacked letter over letter beside a bar
      const tx = letters.slice(0, 4), n = tx.length, fs = Math.min(16, 54 / n);
      b = `<rect x="18" y="6" width="5" height="52" rx="2.5" fill="${acc}"/>` + tx.split('').map((ch, i) => T(ch, fs, 36, 32 - ((n - 1) * fs) / 2 + i * fs + fs * 0.35, main)).join('');
    } else if (arch === 'twotone') { // letters in alternating colours, or a split colour fill
      const fs = letters.length >= 4 ? 20 : letters.length === 3 ? 26 : 32, half = vh('tt') < 0.5;
      if (half) b = `<defs><clipPath id="tp"><rect x="0" y="0" width="64" height="${32 + fs * 0.05}"/></clipPath><clipPath id="bt"><rect x="0" y="${32 + fs * 0.05}" width="64" height="40"/></clipPath></defs><g clip-path="url(#tp)">${T(letters, fs, 32, 32 + fs * 0.35, main)}</g><g clip-path="url(#bt)">${T(letters, fs, 32, 32 + fs * 0.35, acc)}</g>`;
      else b = `<text x="32" y="${32 + fs * 0.35}" text-anchor="middle" font-family="${font}" font-weight="900" font-style="${italic}" font-size="${fs}">${letters.split('').map((ch, i) => `<tspan fill="${i % 2 ? acc : main}">${esc2(ch)}</tspan>`).join('')}</text>`;
    } else if (arch === 'shirt') { // a jersey with stripes and a number or tag
      const sv = O && O.v != null ? +O.v % 4 : Math.floor(vh('sv') * 4), num = String(1 + Math.floor(vh('sn') * 99));
      const SH = 'M20 6 L26 4 C28 8 36 8 38 4 L44 6 L58 16 L52 26 L46 22 V58 H18 V22 L12 26 L6 16 Z';
      let pat = '';
      if (sv === 1) for (let x = 22; x < 46; x += 8) pat += `<rect x="${x}" y="0" width="4" height="64"/>`;
      if (sv === 2) for (let y = 14; y < 60; y += 10) pat += `<rect x="0" y="${y}" width="64" height="5"/>`;
      if (sv === 3) pat = '<path d="M0 20 L64 50 V60 L0 30 Z"/>';
      b = `<defs><clipPath id="sh"><path d="${SH}"/></clipPath></defs><path d="${SH}" fill="${main}"/><g clip-path="url(#sh)" fill="${acc}" opacity=".85">${pat}</g><path d="${SH}" fill="none" stroke="${darkBg}" stroke-width="1.5"/>`
        + T(vh('st') < 0.5 ? num : letters.slice(0, 3), 16, 32, 44, lumOf(main) > 0.6 ? darkBg : '#fff', `stroke="${darkBg}" stroke-width="1" paint-order="stroke"`);
    } else if (arch === 'sunset') { // a retro sun with stripes
      let st = ''; for (let k = 0; k < 4; k++) st += `<rect x="0" y="${34 + k * 6}" width="64" height="${1.5 + k}" fill="${darkBg}"/>`;
      b = `<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${acc}"/><stop offset="1" stop-color="${main}"/></linearGradient><clipPath id="sc"><circle cx="32" cy="32" r="26"/></clipPath></defs><circle cx="32" cy="32" r="26" fill="url(#sg)"/><g clip-path="url(#sc)">${st}</g>`
        + (vh('sx') < 0.5 ? T(letters.slice(0, 3), 13, 32, 29, '#fff', `stroke="${darkBg}" stroke-width="1.5" paint-order="stroke"`) : '');
    } else if (arch === 'flag') { // a flag: bands or a Nordic cross
      const fv = O && O.v != null ? +O.v % 4 : Math.floor(vh('fl') * 4), F = 'M6 12 H58 V52 H6 Z', third = hueShift(main, 0, 0.9);
      const body2 = fv === 0 ? `<rect x="6" y="12" width="17.3" height="40" fill="${main}"/><rect x="23.3" y="12" width="17.4" height="40" fill="${third}"/><rect x="40.7" y="12" width="17.3" height="40" fill="${acc}"/>`
        : fv === 1 ? `<rect x="6" y="12" width="52" height="13.3" fill="${main}"/><rect x="6" y="25.3" width="52" height="13.4" fill="${third}"/><rect x="6" y="38.7" width="52" height="13.3" fill="${acc}"/>`
        : fv === 2 ? `<path d="${F}" fill="${main}"/><path d="M20 12 H28 V28 H58 V36 H28 V52 H20 V36 H6 V28 H20 Z" fill="${acc}"/>`
        : `<path d="${F}" fill="${main}"/><path d="M6 12 L58 52 V44 L16 12 Z M58 12 L6 52 V44 L48 12 Z" fill="${acc}"/>`;
      b = body2 + `<path d="${F}" fill="none" stroke="${darkBg}" stroke-width="1.5"/>`;
    } else if (arch === 'patch') { // an embroidered patch with stitching
      const pv = O && O.v != null ? +O.v % 3 : Math.floor(vh('pv') * 3), P2 = pv === 0 ? 'M12 8 H52 C56 8 58 10 58 14 V50 C58 54 56 56 52 56 H12 C8 56 6 54 6 50 V14 C6 10 8 8 12 8 Z' : pv === 1 ? GEN_SHAPES.circle : GEN_SHAPES.shield;
      b = `<path d="${P2}" fill="${main}"/><path d="${P2}" fill="none" stroke="${acc}" stroke-width="1.4" stroke-dasharray="2.5 2" transform="translate(32 32) scale(.88) translate(-32 -32)"/>`
        + (vh('pg') < 0.5 ? T(letters, letters.length >= 4 ? 14 : 18, 32, 38, lumOf(main) > 0.6 ? darkBg : '#fff') : `<g fill="${lumOf(main) > 0.6 ? darkBg : '#fff'}" color="${lumOf(main) > 0.6 ? darkBg : '#fff'}" style="--bg:${main}" transform="translate(32 32) scale(.62) translate(-32 -32)">${GEN_GLYPHS[glyphKey]}</g>`);
    } else if (arch === 'cube') { // an isometric cube with a letter on the front face
      b = `<path d="M32 6 L56 19 L32 32 L8 19 Z" fill="${hueShift(main, 0, 0.7)}"/><path d="M8 19 L32 32 V58 L8 45 Z" fill="${main}"/><path d="M56 19 L32 32 V58 L56 45 Z" fill="${hueShift(main, 0, 0.25)}"/>`
        + T(letters[0], 18, 20, 49, acc, 'transform="skewY(28) translate(0 -10)"');
    } else if (arch === 'mosaic') { // a triangle mosaic in two colours
      let tri = ''; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const k = vh('mo' + y + x), x0 = 8 + x * 12, y0 = 8 + y * 12; tri += `<path d="${k < 0.5 ? `M${x0} ${y0} L${x0 + 12} ${y0} L${x0} ${y0 + 12} Z` : `M${x0 + 12} ${y0} L${x0 + 12} ${y0 + 12} L${x0} ${y0} Z`}" fill="${k < 0.33 ? main : k < 0.66 ? acc : hueShift(main, 0, 0.75)}"/>`; }
      b = `<defs><clipPath id="mc"><path d="${o.shape}"/></clipPath></defs><path d="${o.shape}" fill="${darkBg}"/><g clip-path="url(#mc)" transform="translate(32 32) scale(1.15) translate(-32 -32)">${tri}</g><path d="${o.shape}" fill="none" stroke="${main}" stroke-width="2.5"/>`;
    } else if (arch === 'streak') { // speed lines and a bold italic letter
      b = `<g stroke="${acc}" stroke-width="3" stroke-linecap="round"><path d="M4 22 H22"/><path d="M8 32 H20"/><path d="M4 42 H18"/></g>` + T(letters.slice(0, 2), letters.length >= 2 ? 30 : 38, 38, 44, main, `stroke="${darkBg}" stroke-width="1.5" paint-order="stroke" transform="skewX(-12) translate(8 0)"`);
    } else if (arch === 'crossed') { // two emblems crossed behind a ring
      const g2 = GEN_GLYPHS[vpk(Object.keys(GEN_GLYPHS), 'g2')];
      b = `<g fill="${main}" color="${main}" style="--bg:${darkBg}" transform="rotate(-30 32 32) translate(32 32) scale(.75) translate(-32 -32)">${GEN_GLYPHS[glyphKey]}</g><g fill="${acc}" color="${acc}" style="--bg:${darkBg}" opacity=".9" transform="rotate(30 32 32) translate(32 32) scale(.75) translate(-32 -32)">${g2}</g>`;
    } else { // mascot
      const mk = O && GEN_MASCOTS[O.emblem] ? O.emblem : vpk(Object.keys(GEN_MASCOTS), 'mk'), withTag = O ? !!O.withTag : vh('mt') < 0.45;
      const fv = O && O.v != null ? +O.v % 3 : Math.floor(vh('fv') * 3), frame = fv === 0 ? 'M32 3 A29 29 0 1 1 31.99 3 Z' : fv === 1 ? GEN_SHAPES.shield : GEN_SHAPES.hex;
      b = `<path d="${frame}" fill="${darkBg}"/><path d="${frame}" fill="none" stroke="${main}" stroke-width="3.5"/>`
        + `<g fill="${main}" color="${main}" style="--bg:${darkBg}" transform="translate(32 ${withTag ? 27 : 32}) scale(${withTag ? 0.7 : 0.82}) translate(-32 -32)">${GEN_GLYPHS[mk]}</g>`
        + (withTag ? T(letters, letters.length >= 4 ? 9 : 11, 32, 54, acc) : '');
    }
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 64 64">${b}</svg>`);
  }
  /** the second colours a generated logo can pick from */
  const logoC2 = (c) => [hueShift(c, 0, 0.22), hueShift(c, 180, 0.5), hueShift(c, 35, 0.55), hueShift(c, -40, 0.45), hueShift(c, 90, 0.5), hueShift(c, -90, 0.55), hueShift(c, 150, 0.6), hueShift(c, 0, 0.8), '#f8fafc', '#facc15', '#0c1224', '#22d3ee', '#f472b6', '#a3e635', '#fb923c', '#94a3b8'];
  /** how many different logo designs one colour can get (shapes × colour styles × second colours × emblem layouts × fonts × details) */
  function logoSpace() {
    const S = Object.keys(GEN_SHAPES).length, G = Object.keys(GEN_GLYPHS).length, F = GEN_FONTS.length, C2 = logoC2('#3b82f6').length;
    const layouts = F * 2 * 2 /* tag: font, italic, bar */ + F * 2 /* one letter */ + G /* emblem */ + G * F * 2 /* emblem over tag */;
    const badge = S * GEN_STYLES * C2 * 2 /* inner rim */ * GEN_DECOS * layouts, M = Object.keys(GEN_MASCOTS).length;
    const others = { wordmark: 10 * F * 2 * C2, monogram: 3 * F * 2 * C2, emblem: G * 5 * C2, roundel: (G + 1) * F * C2 * 3, pixel: 32768 * S * C2, geo: 14 * 6 * C2, mascot: M * 2 * F * 2 * C2 * 3,
      shirt: 4 * 99 * F * 2 * C2, sunset: 2 * F * 2 * C2, flag: 4 * C2, patch: 3 * (G + F * 2) * C2, cube: F * 2 * C2, mosaic: Math.pow(3, 16) * S * C2, streak: F * 2 * C2, crossed: G * G * C2,
      tag: F * 2 * 6 * 6 * 2 * 6 * 4 * 3 /* font, slant, weight, spacing, case, width, colour, plain/outline/shadow */ * C2, pixeltext: 2 * C2, neon: 2 * F * 2 * C2, gradtext: 4 * F * 2 * C2, keycaps: 3 * 2 * F * 2 * C2, stencil: 4 * C2, appicon: 4 * 2 * (G + F * 2) * C2, vertical: F * 2 * C2, twotone: 2 * F * 2 * C2 };
    return { types: GEN_ARCHES.length, shapes: S, emblems: G, mascots: M, fonts: F, styles: GEN_STYLES, decos: GEN_DECOS, colours2: C2, badge, others, designs: badge + Object.values(others).reduce((a, x) => a + x, 0) };
  }
  const hasRealLogo = (o) => { const L = global.RL_LOGOS || {}; return !!((o.logoKey && L[o.logoKey] && !GEN_SET.has(o.logoKey)) || (L[o.name] && !GEN_SET.has(o.name))); };
  /** Should a club entering now get a generated logo? Real organisations without a logo and founded organisations always, new teams 40% of the time. */
  const wantsGenLogo = (o) => !hasRealLogo(o) && (o.kind !== 'found' || o.org || hash(o.name + 'logo') < 0.4);
  function registerLogo(o) {
    if (!o || !o.logoGen || !o.name) return;
    const L = global.RL_LOGOS = global.RL_LOGOS || {};
    if (L[o.name] && !GEN_SET.has(o.name)) return; // a real logo always wins
    if (!GEN_SET.has(o.name)) { L[o.name] = genLogo(o.name, o.color, o.tag, o.kind === 'enter' || o.kind === 'return', o.logoSeed, o.logoOpt); GEN_SET.add(o.name); }
  }
  /** Put every generated logo of this career into the shared logo table (and give clubs from older saves theirs). */
  function registerGenLogos() {
    if (!C) return;
    Object.values(C.teams).forEach((t) => applyCustomLogo(t));
    Object.values(C.teams).forEach((t) => { if (t.sceneKind && t.logoGen == null) { const o = { name: t.name, logoKey: t.logoKey, kind: t.sceneKind, org: /esports|gaming|club|collective|squad|gg$/i.test(t.name) }; t.logoGen = wantsGenLogo(o); } registerLogo({ name: t.logoName || t.name, logoGen: t.logoGen, color: t.logoColor || t.color, tag: t.tag, kind: t.sceneKind, logoSeed: t.logoSeed, logoOpt: t.logoOpt }); });
    Object.values(C.gone || {}).forEach(registerLogo);
    (C.sceneLog || []).forEach(registerLogo);
  }
  const orgNorm = (n) => String(n).toLowerCase().replace(/\b(team|esports?|e-sports|gaming|club)\b/g, '').replace(/[^a-z0-9]/g, '');
  const nameTaken = (n) => { const k = orgNorm(n); return !k || Object.values(C.teams).some((t) => orgNorm(t.name) === k || (t.formerly || []).some((f) => orgNorm(f) === k)); };
  const cleanName = (n) => String(n).replace(/\s*\([^)]*Team\)$/, '');
  const seasonLabelOf = (k) => (/^S(\d+|X)$/.test(k) ? 'Season ' + k.slice(1) : 'RLCS ' + k);
  const isOrgName = (o) => o.tier >= 3 || /esports?|gaming|club|team/i.test(o.name);
  /** Every club the app knows from earlier seasons (2026 back to Season 1) that is not in the 2027 data, newest appearance first. */
  let pastCache = null;
  let pastCacheW = null;
  function pastClubs() {
    const wm = !!worldId();
    if (pastCache && pastCacheW === wm) return pastCache;
    pastCacheW = wm;
    const seen = {}, out = [];
    // in the real scene the 2027 clubs return through C.gone once they have left; in a custom world they are former RLCS clubs like the rest
    if (!wm) (((global.RL_DATA27 || {}).teams) || []).forEach((t) => (seen[orgNorm(cleanName(t.name))] = 1));
    const add = (t, key) => {
      const name = cleanName(t.name), k = orgNorm(name);
      if (!k || seen[k] || !t.players || t.players.length < 3) return;
      seen[k] = 1;
      const col = !t.color || /^#1f8bff$/i.test(t.color) ? FOUND_COL[Math.floor(hash(name) * FOUND_COL.length)] : t.color;
      out.push({ name, logoKey: t.logoKey || t.name, tag: t.tag || name.slice(0, 3).toUpperCase(), color: col, region: REGIONS.includes(t.region) ? t.region : 'EU', tier: orgTier(name, false, E.teamStrength(t)), old: t.players.map((p) => p.name), last: key, lastLabel: seasonLabelOf(key), kind: 'return' });
    };
    if (wm) (((global.RL_DATA27 || {}).teams) || []).forEach((t) => add(t, '2027'));
    (((global.RL_DATA || {}).teams) || []).forEach((t) => add(t, '2026'));
    (((global.RL_HIST || {}).seasons) || []).forEach((s) => (s.teams || []).forEach((t) => add(t, s.key)));
    return (pastCache = out);
  }
  /** Some clubs stay out of Rocket League for good (decided once per career). */
  const staysOut = (name) => { if (C.sceneSeed == null) C.sceneSeed = Math.random(); return hash(orgNorm(name) + C.sceneSeed) < 0.22; };
  /** Clubs that could come back: those that left during this career (after a season away), and every club from earlier seasons. */
  function returningOrgs() {
    const gone = Object.values(C.gone || {}).filter((g) => !g.never && g.left < C.season && !nameTaken(g.name)).map((g) => Object.assign({}, g, { kind: 'return' }));
    const past = pastClubs().filter((o) => !nameTaken(o.name) && !(C.gone || {})[orgNorm(o.name)] && !staysOut(o.name));
    return { gone, r26: past.filter((o) => o.last === '2026'), old: past.filter((o) => o.last !== '2026') };
  }
  const bigOrgs = () => BIG_ORGS.filter((o) => !nameTaken(o[0]) && !(C.gone || {})[orgNorm(o[0])]).map(([name, tag, color, region, tier]) => {
    const past = pastClubs().find((x) => orgNorm(x.name) === orgNorm(name)); // a former Rocket League org comes back, the rest are new to the game
    return past ? { name, tag, color, region, tier, kind: 'return', lastLabel: past.lastLabel, logoKey: past.logoKey, old: past.old } : { name, tag, color, region, tier, kind: 'enter', sport: sportOf(name) || undefined };
  });
  /** Squad levels when you start a career as an organisation: how many proven players you buy, and from which band of the region. */
  const ORG_LEVELS = {
    grass: { name: 'Grassroots', amb: 'build', n: 0, blurb: 'Free agents and rookies. Nobody expects anything yet: build the club from the ground up.', reg: 5, int: 6 },
    build: { name: 'Challenger', amb: 'build', n: 1, lo: 0.45, hi: 0.2, blurb: 'One solid player from a smaller club plus free agents. Aim for the upper half and an Open run.', reg: 4, int: 6 },
    mid: { name: 'Playoff team', amb: 'strong', n: 3, lo: 0.25, hi: 0.08, blurb: 'Three good starters bought from around the region. A playoff team on paper.', reg: 3, int: 4 },
    strong: { name: 'Contender', amb: 'strong', n: 3, lo: 0.12, hi: 0.03, blurb: 'Three high-level starters. Expected to fight for Majors straight away.', reg: 2, int: 2 },
    super: { name: 'Super team', amb: 'super', n: 3, lo: 0.04, blurb: 'The best players money can buy. Anything less than trophies is a failure.', reg: 1, int: 1 },
  };
  /** Organisations you can start a career with: ones new to Rocket League, or former clubs that are not in the 2027 season. */
  let orgPickCache = null;
  let orgPickW = null;
  function orgChoices() {
    const wm = !!worldId();
    if (orgPickCache && orgPickW === wm) return orgPickCache;
    orgPickW = wm;
    const in27 = {};
    if (!wm) (((global.RL_DATA27 || {}).teams) || []).forEach((t) => (in27[orgNorm(cleanName(t.name))] = 1));
    const big = {}, fresh = [], past = [], sport = [];
    BIG_ORGS.forEach(([name, tag, color, region, tier]) => { const k = orgNorm(name); if (!big[k] && !in27[k]) big[k] = { name, tag, color, region, tier, sport: sportOf(name) || undefined }; });
    const seen = {};
    pastClubs().forEach((x) => { const k = orgNorm(x.name), b = big[k]; seen[k] = 1; past.push(Object.assign({}, x, b ? { name: b.name, tag: b.tag, color: b.color, tier: Math.max(b.tier, x.tier) } : {}, { kind: 'return' })); });
    Object.keys(big).forEach((k) => { if (!seen[k]) (big[k].sport ? sport : fresh).push(Object.assign({ kind: 'enter' }, big[k])); });
    const byTier = (a, b) => b.tier - a.tier || a.name.localeCompare(b.name);
    return (orgPickCache = { fresh: fresh.sort(byTier), sport: sport.sort(byTier), past: past.sort((a, b) => b.tier - a.tier || String(b.last).localeCompare(String(a.last)) || a.name.localeCompare(b.name)) });
  }
  const TEAM_ADJ = ['Midnight', 'Lucky', 'Turbo', 'Salty', 'Sleepy', 'Flying', 'Golden', 'Silent', 'Rapid', 'Cosmic', 'Frozen', 'Wild', 'Mighty', 'Rusty', 'Neon', 'Lazy', 'Stellar', 'Raging', 'Hidden', 'Spicy'];
  const TEAM_NOUN = ['Owls', 'Turtles', 'Bandits', 'Rockets', 'Pandas', 'Geckos', 'Comets', 'Ravens', 'Foxes', 'Hornets', 'Llamas', 'Wizards', 'Penguins', 'Sharks', 'Ducks', 'Cobras', 'Yetis', 'Otters', 'Badgers', 'Moose'];
  const TEAM_PUN = ['Flip Reset', 'Demo Squad', 'Ceiling Shot', 'Boost Thieves', 'Kickoff Kings', 'Backboard Bandits', 'Musty Flicks', 'Air Dribblers', 'Zero Seconds', 'Ball Chasers', 'Half Flip', 'Wavedash Gang', 'Pinch Point', 'Double Tap', 'Small Pads'];
  /** A newly founded club: an organisation ("Nova Esports") or a team of friends ("Turbo Turtles"). */
  function foundedOrg() {
    const region = pick(REGIONS.filter((r) => r !== 'EU' || Math.random() < 0.6));
    const org = Math.random() < 0.5;
    for (let i = 0; i < 40; i++) {
      const gen = global.RLClubName && Math.random() < 0.7 ? global.RLClubName(region) : null; // most new clubs use the varied name generator (js/clubnames.js)
      const name = gen ? gen.name : org ? pick(FOUND_A) + ' ' + pick(FOUND_B) : Math.random() < 0.35 ? pick(TEAM_PUN) : pick(TEAM_ADJ) + ' ' + pick(TEAM_NOUN);
      if (nameTaken(name) || (C.gone || {})[orgNorm(name)] || pastClubs().some((x) => orgNorm(x.name) === orgNorm(name))) continue;
      const tag = gen ? gen.tag : name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 3);
      return { name, tag: tag.length < 2 ? name.slice(0, 3).toUpperCase() : tag, color: pick(FOUND_COL), region, tier: org && Math.random() < 0.5 ? 2 : 1, kind: 'found', org };
    }
    return null;
  }
  const rosterOf = (cid) => C.teams[cid].roster.slice(0, 3).map((id) => C.players[id] && C.players[id].name).filter(Boolean);
  let sceneAt = 'pre';
  function sceneLog(e) { C.sceneLog = C.sceneLog || []; C.sceneLog.unshift(Object.assign({ season: C.season, at: sceneAt }, e)); C.sceneLog = C.sceneLog.slice(0, 240); }
  /** Clubs that must not leave or be bought: yours, your player's, and any club with a job offer out to you. */
  const sceneLocked = (cid) => cid === C.user || (C.pro && C.players[C.pro.pid] && C.players[C.pro.pid].team === cid) || ((C.x && C.x.offers) || []).includes(cid);
  /** Bring one organisation into the circuit: buy an unsigned roster, or build a new one around free agents. */
  /** How ambitious an arriving club is: 'super' (a roster built to win straight away), 'strong' (an upper-half team) or 'build' (starts small). */
  function ambitionOf(o) {
    const r = Math.random();
    const [sup, str] = o.kind === 'enter' ? [0.3, 0.4] : o.kind === 'return' ? (o.tier >= 3 ? [0.2, 0.35] : [0.07, 0.25]) : o.org ? [0.1, 0.25] : [0.04, 0.18];
    return r < sup ? 'super' : r < sup + str ? 'strong' : 'build';
  }
  /** Bring one organisation into the circuit: buy a roster, or build one around free agents and signings. Ambitious clubs pay for proven players. */
  function enterOrg(o) {
    const region = o.region, amb = o.amb || ambitionOf(o);
    const busy = (cid) => sceneLocked(cid) || C.teams[cid].sceneSeason === C.season;
    const ranked = regionTeams(region).filter((cid) => !busy(cid)).sort((a, b) => ovr(b) - ovr(a));
    // which rosters can be bought: small teams for most, an upper-half or top roster for the ambitious (never a partner-level org)
    const targets = amb === 'super' ? ranked.filter((cid) => (C.teams[cid].tier || 1) <= 3).slice(0, 4) : amb === 'strong' ? ranked.slice(4, 22).filter((cid) => (C.teams[cid].tier || 1) <= 3).slice(0, 6) : ranked.filter((cid) => (C.teams[cid].tier || 1) <= 2).slice(0, 8);
    const spo = o.sport || (o.kind === 'enter' && sportOf(o.name));
    const lead = o.kind === 'return' ? 'return to Rocket League' : o.kind === 'enter' ? (spo ? `(${sportLabel(spo).toLowerCase()}) open an esports division and enter Rocket League` : 'enter Rocket League') : null;
    const farHome = spo && o.home && o.home !== region ? `, far from their ${esc(api.regions[o.home])} home` : '';
    if (C.gone) delete C.gone[orgNorm(o.name)];
    const logoGen = o.logoGen != null ? o.logoGen : wantsGenLogo(o);
    registerLogo({ name: o.name, color: o.color, tag: o.tag, kind: o.kind, logoGen, logoSeed: o.logoSeed, logoOpt: o.logoOpt });
    const tier = Math.max(o.tier, amb === 'super' ? 3 : amb === 'strong' ? 2 : 1);
    const sp = o.sport || (o.kind === 'enter' && sportOf(o.name)) || undefined, away = sp && o.home && o.home !== region ? o.home : undefined;
    const base = { type: 'join', kind: o.kind, org: o.org, sport: sp, away, prevRegion: o.prevRegion, name: o.name, tag: o.tag, color: o.color, logoKey: o.logoKey, logoGen, logoSeed: o.logoSeed, logoOpt: o.logoOpt, region, back: o.lastLabel || null, amb };
    // the regional rating bar for signings: top 4% of starters for a super team, top 15% for a strong one
    const bar = (q) => { const r = ranked.flatMap((x) => C.teams[x].roster.slice(0, 3).map((id) => C.players[id] && C.players[id].rating)).filter(Boolean).sort((a, b) => b - a); return r[Math.floor(r.length * q)] || 80; };
    const signings = [];
    const sign = (cid, n, lo, hi) => {
      for (let i = 0; i < n && C.teams[cid].roster.length < 4; i++) {
        const regs = Math.random() < 0.3 ? [region].concat(MIGRATE[region] || []) : [region];
        const pool = Object.keys(C.teams).filter((x) => x !== cid && regs.includes(C.teams[x].region) && !busy(x) && (C.teams[x].tier || 1) <= 4)
          .flatMap((x) => C.teams[x].roster.slice(0, 3).map((id) => C.players[id])).filter((p) => p && !p.pro && p.rating >= lo && (!hi || p.rating < hi) && (p.region === region || C.teams[cid].roster.every((id) => !C.players[id] || C.players[id].region === region))).sort((a, b) => b.rating - a.rating);
        const p = pick(pool.slice(0, hi ? 12 : 5)); if (!p) break;
        const from = p.team, fee = Math.round(salaryFor(p.rating) * rnd(2, 3) / 1000) * 1000;
        C.teams[from].budget += fee; joinTeam(p.id, cid, salaryFor(p.rating), ri(2, 3)); recordDeal(p, from, cid, fee); aiFill(from);
        signings.push({ name: p.name, from: C.teams[from].name, fee });
      }
    };
    // a weaker starter makes room for a signing
    const makeRoom = (cid, n) => { for (let i = 0; i < n; i++) { const t = C.teams[cid], low = t.roster.map((id) => C.players[id]).filter(Boolean).sort((a, b) => a.rating - b.rating)[0]; if (!low || t.roster.length < 3) break; removeFromTeam(low.id); C.fa.push(low.id); } };
    const signedHTML = () => signings.map((s) => `<b>${esc(s.name)}</b> (${esc(s.from)}, ${money(s.fee)})`).join(', ');
    const ovrTxt = (cid) => { bump(); return ovr(cid); };
    const rankOf = (cid) => regionTeams(region).sort((a, b) => ovr(b) - ovr(a)).indexOf(cid) + 1;
    const verdictOf = (cid) => { const r = rankOf(cid); return r <= 3 ? ` Rated #${r} in ${esc(region)}: a title contender from day one.` : r <= 8 ? ` Rated #${r} in ${esc(region)}: a playoff team on paper.` : r <= 16 ? ` Rated #${r} in ${esc(region)}: they should be competitive.` : ''; };
    if (!o.level && o.tier >= 3 && targets.length && Math.random() < (amb === 'build' ? 0.55 : 0.45)) {
      const cid = pick(targets), t = C.teams[cid], was = t.name;
      t.formerly = (t.formerly || []).concat(was);
      Object.assign(t, { name: o.name, tag: o.tag, color: o.color, logoKey: o.logoKey, logoGen, sport: spo || undefined, tier: Math.max(tier, t.tier || 1), sceneSeason: C.season, sceneKind: o.kind });
      t.budget = Math.max(t.budget || 0, startBudget(t.tier, ovr(cid)));
      if (amb === 'super') { makeRoom(cid, 1); sign(cid, 1, bar(0.04)); aiFill(cid); }
      bump();
      const ros = rosterOf(cid), rating = ovrTxt(cid);
      sceneLog(Object.assign(base, { cid, via: 'acquire', from: was, roster: ros, ovr: rating, rank: rankOf(cid), signings }));
      news('scene', `<b>${esc(o.name)}</b> ${lead || 'arrive'} in ${esc(api.regions[region])}${farHome}${o.prevRegion ? ` (they used to play in ${esc(api.regions[o.prevRegion])})` : ''} by acquiring the roster of <b>${esc(was)}</b> (${ros.map(esc).join(', ')})${signings.length ? ` and add ${signedHTML()}` : ''}.${verdictOf(cid)}`);
      return cid;
    }
    let cid = o.cid && !C.teams[o.cid] ? o.cid : 'c:x-' + orgNorm(o.name).slice(0, 24) + '-' + C.season, n = 2;
    while (C.teams[cid]) cid = 'c:x-' + orgNorm(o.name).slice(0, 24) + '-' + C.season + '-' + n++;
    C.teams[cid] = { id: cid, name: o.name, tag: o.tag, region, color: o.color, logoKey: o.logoKey, logoGen, logoSeed: o.logoSeed, logoOpt: o.logoOpt, sport: spo || undefined, roster: [], tier, budget: startBudget(tier, amb === 'super' ? 90 : amb === 'strong' ? 82 : 72), sceneSeason: C.season, sceneKind: o.kind, founded: o.kind === 'found' ? C.season : undefined };
    C.points[cid] = freshPts();
    const back = [];
    // returning clubs first call their old players, if they are free
    (o.gen && o.gen.length ? [] : o.old || []).forEach((nm) => { const p = C.fa.map((id) => C.players[id]).find((x) => x && x.name === nm); if (p && C.teams[cid].roster.length < 3 && (p.region === region || C.teams[cid].roster.every((id) => !C.players[id] || C.players[id].region === region))) { joinTeam(p.id, cid, salaryFor(p.rating), ri(1, 2)); back.push(p.name); } /* at most one import (2/3 rule) */ });
    const L = o.level && ORG_LEVELS[o.level];
    if (o.gen && o.gen.length) genRoster(cid, o);
    else if (L) { if (L.n) { makeRoom(cid, Math.max(0, C.teams[cid].roster.length + L.n - 4)); sign(cid, L.n, bar(L.lo), L.hi ? bar(L.hi) : 0); } }
    else if (amb === 'super') { makeRoom(cid, Math.max(0, C.teams[cid].roster.length - 1)); sign(cid, ri(2, 3), bar(0.04)); }
    else if (amb === 'strong') { makeRoom(cid, Math.max(0, C.teams[cid].roster.length - 1)); sign(cid, ri(2, 3), bar(0.15), bar(0.04)); }
    else if (o.tier >= 4) sign(cid, ri(1, 2), bar(0.3), bar(0.08)); // a big organisation still buys proven players
    else if (o.kind !== 'found' || o.org) sign(cid, 1, bar(0.45), bar(0.2)); // most others pick up one solid player from a smaller club
    aiFill(cid);
    bump();
    const ros = rosterOf(cid), rating = ovrTxt(cid), rosTxt = ros.map(esc).join(', ') + (/\.$/.test(ros[ros.length - 1] || '') ? '' : '.');
    sceneLog(Object.assign(base, { cid, via: 'build', roster: ros, reunited: back, signings, ovr: rating, rank: rankOf(cid) }));
    const verdict = verdictOf(cid);
    const buys = signings.length ? `, signing ${signedHTML()}` : '';
    if (o.kind === 'found') news('scene', (o.org ? `A new organisation is founded in ${esc(api.regions[region])}: <b>${esc(o.name)}</b>` : `A new team forms in ${esc(api.regions[region])}: <b>${esc(o.name)}</b>`) + `${buys}. Roster: ${rosTxt}${verdict}`);
    else news('scene', `<b>${esc(o.name)}</b> ${lead}${o.lastLabel ? ` (last seen in ${esc(o.lastLabel)}${o.prevRegion ? ' in ' + esc(api.regions[o.prevRegion]) : ''})` : ''}${o.prevRegion ? `, this time in <b>${esc(api.regions[region])}</b>,` : ''}${farHome ? ` in <b>${esc(api.regions[region])}</b>${farHome},` : ''} with a new ${esc(region)} roster${back.length ? `, bringing back ${back.map(esc).join(' and ')}` : ''}${buys}. Roster: ${rosTxt}${verdict}`);
    return cid;
  }
  /** A club leaves Rocket League: its players become free agents and the club may come back in a later season (or never). */
  function leaveScene(cid, why) {
    const t = C.teams[cid]; if (!t) return;
    const ros = rosterOf(cid);
    t.roster.slice().forEach((pid) => { if (!C.players[pid]) return; removeFromTeam(pid); if (!C.fa.includes(pid)) C.fa.push(pid); });
    Object.values(C.players).forEach((p) => { if (p.team === cid) { p.team = null; if (!C.fa.includes(p.id)) C.fa.push(p.id); } }); // anyone the roster list missed
    Object.values(C.players).forEach((p) => { if (p.academy === cid) { p.academy = null; if (p.age >= 16 && !C.fa.includes(p.id)) C.fa.push(p.id); } });
    C.gone = C.gone || {};
    C.gone[orgNorm(t.name) || cid] = { cid, name: t.name, tag: t.tag, color: t.color, logoKey: t.logoKey, logoGen: t.logoGen, kind: t.sceneKind, region: t.region, tier: t.tier || 1, left: C.season, lastLabel: 'RLCS ' + (C.season - 1), never: Math.random() < (why === 'exit' ? 0.3 : 0.45), old: ros };
    delete C.teams[cid]; delete C.points[cid];
    sceneLog({ type: 'leave', why, cid, name: t.name, tag: t.tag, color: t.color, logoKey: t.logoKey, logoGen: t.logoGen, region: t.region, tier: t.tier || 1, roster: ros });
    news('scene', why === 'exit' ? `<b>${esc(t.name)}</b> pull out of Rocket League. ${ros.length ? ros.map(esc).join(', ') + ' are free agents.' : ''}` : `<b>${esc(t.name)}</b> (${esc(t.region)}) disband${ros.length ? `: ${ros.map(esc).join(', ')} look for new teams` : ''}.`);
    bump();
  }
  /** Pre-season departures: mostly small teams after a weak season, sometimes a bigger organisation pulls out. Every region keeps at least 20 clubs. */
  function sceneLeaves() {
    if (C.noScene) return;
    sceneAt = 'pre';
    const pts = (id) => (C.points[id] ? C.points[id].season : 0);
    const ok = (id) => C.teams[id] && !sceneLocked(id) && regionTeams(C.teams[id].region).length > 20;
    const small = Object.keys(C.teams).filter((id) => ok(id) && (C.teams[id].tier || 1) <= 2).sort((a, b) => pts(a) - pts(b) || ovr(a) - ovr(b)).slice(0, 60);
    const n = ri(2, 4);
    for (let i = 0; i < n; i++) { const id = pick(small.filter(ok)); if (id) leaveScene(id, 'disband'); }
    if (Math.random() < 0.45) {
      const orgs = Object.keys(C.teams).filter((id) => ok(id) && (C.teams[id].tier || 1) >= 3 && ((C.teams[id].tier || 1) < 5 || Math.random() < 0.3)).sort((a, b) => pts(a) - pts(b)).slice(0, 12);
      const id = pick(orgs); if (id) leaveScene(id, 'exit');
    }
  }
  /** Arrivals. at: 'start' (a new career), 'mid' (the mid-season window) or 'pre' (a new pre-season). */
  function sceneChanges(at) {
    if (C.noScene) return;
    sceneAt = at;
    const done = [];
    // now and then a returning organisation comes back in a different region (like FaZe Clan: NA until 2024, back in South America in 2027)
    const newHome = (o) => { if (!o || o.kind !== 'return' || Math.random() > ((o.tier || 1) >= 3 ? 0.25 : 0.1)) return o; const w = { EU: 3, NA: 3, SAM: 2.5, MENA: 3, OCE: 1, APAC: 1, SSA: 1 }; const opts = REGIONS.filter((r) => r !== o.region); let x = Math.random() * opts.reduce((a, r) => a + (w[r] || 1), 0); const to = opts.find((r) => (x -= w[r] || 1) < 0) || opts[0]; return Object.assign({}, o, { region: to, prevRegion: o.region }); };
    const go = (o) => { o = newHome(o); if (o && !done.includes(o.name)) { done.push(o.name); enterOrg(o); } };
    const fav = (list) => { const orgs = list.filter(isOrgName); return orgs.length && Math.random() < 0.75 ? pick(orgs) : list.length ? pick(list) : null; }; // real organisations come back more often than one-off mixes
    const ret = (recent) => { const R = returningOrgs(), r = Math.random(); const order = recent ? [R.r26, R.old, R.gone] : r < 0.35 ? [R.gone, R.r26, R.old] : r < 0.65 ? [R.r26, R.old, R.gone] : [R.old, R.r26, R.gone]; const g = order.find((x) => x.length); return g ? fav(g) : null; };
    const big = () => { const b = bigOrgs().filter((o) => !o.sport); return b.length ? pick(b) : null; };
    // a sports club enters: usually at home, but 40% of the time somewhere else (the bigger the market, the likelier)
    const sportClub = () => {
      const b = bigOrgs().filter((o) => o.sport); if (!b.length) return null;
      const o = pick(b); if (Math.random() >= 0.4) return o;
      const w = { EU: 3, NA: 3, SAM: 2, MENA: 2.5, OCE: 1, APAC: 1.2, SSA: 1 }, opts = REGIONS.filter((r) => r !== o.region);
      let x = Math.random() * opts.reduce((a, r) => a + (w[r] || 1), 0); const to = opts.find((r) => (x -= w[r] || 1) < 0) || opts[0];
      return Object.assign({}, o, { region: to, home: o.region });
    };
    if (at === 'start') { go(ret(false)); if (Math.random() < 0.6) go(ret(false)); if (Math.random() < 0.3) go(sportClub()); return; }
    if (at === 'mid') {
      if (C.season === (C.startSeason || 2027)) { go(ret(true)); if (Math.random() < 0.5) go(ret(false)); } // 2026 clubs come back during the first season
      else if (Math.random() < 0.5) { const r = Math.random(); go(r < 0.4 ? ret(false) : r < 0.6 ? big() : r < 0.75 ? sportClub() : foundedOrg()); }
      return;
    }
    if (Math.random() < 0.75) go(ret(false));
    if (Math.random() < 0.35) go(ret(false));
    if (Math.random() < 0.45) go(big());
    if (Math.random() < 0.5) go(sportClub());
    go(foundedOrg());
    if (Math.random() < 0.4) go(foundedOrg());
  }
  /** What the season-start overview lists: this pre-season's arrivals and departures, plus last season's mid-season arrivals. */
  const sceneEntries = (S) => (C.sceneLog || []).filter((e) => (e.season === S && e.at !== 'mid' && e.at !== 'move') || (e.season === S - 1 && (e.at === 'mid' || e.at === 'move')));
  function playSceneOverview(S, after) {
    const list = sceneEntries(S); if (!list.length) { if (after) after(); return; }
    const old = document.querySelector('.scov'); if (old) old.remove();
    const ins = list.filter((e) => e.type === 'join'), outs = list.filter((e) => e.type === 'leave'), moves = list.filter((e) => e.type === 'move');
    const how = (e) => e.type === 'move' ? `${e.from} → ${e.region} · ${e.why === 'plan' ? 'moved on purpose with two new ' + e.region + ' starters' : 'two of their starters are now ' + e.region + ' players'}` : e.type === 'leave' ? (e.why === 'exit' ? 'Pulled out of Rocket League' : 'Disbanded') + (e.roster && e.roster.length ? ' · ' + e.roster.join(', ') + ' are free agents' : '')
      : (e.kind === 'return' ? 'Back' + (e.back ? ' · last seen in ' + e.back + (e.prevRegion ? ' (' + e.prevRegion + ')' : '') : '') + (e.prevRegion ? ' · new region' : '') : e.kind === 'enter' ? (e.sport ? sportLabel(e.sport) + ', new to Rocket League' + (e.away ? ' · far from home (' + e.away + ')' : '') : 'New to Rocket League') : e.org ? 'Newly founded organisation' : 'New team') + (e.via === 'acquire' ? ' · bought the roster of ' + e.from : '') + (e.signings && e.signings.length ? ' · signed ' + e.signings.map((x) => x.name).join(', ') : '') + (e.ovr ? ' · OVR ' + e.ovr + (e.rank ? ' (#' + e.rank + ' in ' + e.region + ')' : '') : '');
    const tag = (e) => e.type === 'move' ? (e.why === 'plan' ? 'Relocated' : '2/3 rule') : e.type === 'join' && e.rank && e.rank <= 3 ? 'Contender' : e.type === 'leave' ? (e.why === 'exit' ? 'Out' : 'Disbanded') : e.at === 'mid' ? 'Mid-season ' + e.season : e.at === 'start' ? 'Back for ' + e.season : e.kind === 'found' && !e.org ? 'New team' : { return: 'Returning', enter: 'Joins RL', found: 'Founded' }[e.kind];
    const card = (e, i) => `<div class="sc-card ${e.type} k-${esc(e.kind || e.why)}${e.rank && e.rank <= 3 ? ' k-super' : ''}" style="--c:${esc(e.color || '#64748b')};--i:${i}">${api.badge({ name: e.name, tag: e.tag, color: e.color, logoKey: e.logoKey })}<div class="sc-t"><b>${esc(e.name)}</b><small>${e.type === 'move' ? '' : esc(e.region) + ' · '}${esc(how(e))}</small>${e.type === 'join' && e.roster && e.roster.length ? `<span class="sc-ros">${e.roster.map(esc).join(' · ')}</span>` : ''}</div><span class="sc-tag">${esc(tag(e))}</span></div>`;
    const reduce = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = document.createElement('div');
    el.className = 'scov' + (reduce ? ' still' : '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'RLCS ' + S + ' clubs joined and left');
    el.innerHTML = `<div class="sc-in"><header class="hd-head"><small>RLCS ${S} · ${S === C.season && C.step === 0 && list.some((e) => e.at === 'start') ? 'Before the season' : 'Pre-season'}</small><h2>Who's <em>in</em>, who's <em class="sc-o">out</em></h2><p>${ins.length} ${ins.length === 1 ? 'club has' : 'clubs have'} joined Rocket League${outs.length ? ` and ${outs.length} ${outs.length === 1 ? 'has' : 'have'} left` : ''}${S > 2027 ? ' since last season' : ''}${moves.length ? `, and ${moves.length} changed region` : ''}.</p></header>
      <div class="sc-cols"><section class="sc-col in"><h3><span>+</span> Joined <b>${ins.length}</b></h3>${ins.map(card).join('') || '<p class="sc-none">No new clubs this time.</p>'}</section>
      <section class="sc-col out"><h3><span>−</span> Left <b>${outs.length}</b></h3>${outs.map((e, i) => card(e, i + ins.length)).join('') || '<p class="sc-none">Nobody left Rocket League.</p>'}</section></div>
      ${moves.length ? `<section class="sc-col mv"><h3><span>⇄</span> Changed region in ${S - 1} <b>${moves.length}</b></h3><div class="sc-mvgrid">${moves.map((e, i) => card(e, i + ins.length + outs.length)).join('')}</div></section>` : ''}
      <div class="hd-ui"><button class="btn primary sc-go" type="button">Continue ${global.RLIcon ? global.RLIcon('right') : ''}</button></div></div>`;
    document.body.appendChild(el);
    document.documentElement.classList.add('cer-open');
    if (global.RLSfx) global.RLSfx.play('whoosh');
    const close = () => { document.removeEventListener('keydown', onKey, true); el.classList.add('out'); document.documentElement.classList.remove('cer-open'); setTimeout(() => { el.remove(); if (after) after(); }, reduce ? 0 : 260); };
    const onKey = (ev) => { if (ev.key === 'Escape' || ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    el.querySelector('.sc-go').addEventListener('click', close);
    el.querySelector('.sc-go').focus({ preventScroll: true });
  }
  /* ---------------- the 2/3 rule ----------------
     A team plays in the region where at least two of its three starters are resident (a player's region is their
     residency, not the club's). Moves take effect when a transfer window closes. Players keep their residency when
     they move abroad and gain residency in their club's region after two full seasons there. */
  const majorityRegion = (players) => { const cnt = {}; players.forEach((p) => p && p.region && (cnt[p.region] = (cnt[p.region] || 0) + 1)); return Object.keys(cnt).find((r) => cnt[r] >= 2) || null; };
  const startersOf = (cid) => C.teams[cid].roster.slice(0, 3).map((id) => C.players[id]).filter(Boolean);
  /** The region a club plays in under the 2/3 rule (its current region when no two starters share one). */
  const ruleRegion = (cid) => {
    const st = startersOf(cid), m = majorityRegion(st);
    if (m && REGIONS.includes(m)) return m;
    const plan = cid === C.user && C.userMove; // no majority: a club may pick the region of one of its starters
    return plan && st.some((p) => p.region === plan.to) ? plan.to : C.teams[cid].region;
  };
  /** Where your club could play under the 2/3 rule, region by region. */
  function regionOptions() {
    const t = userTeam(), st = startersOf(C.user), m = majorityRegion(st), cur = t.region;
    return REGIONS.map((r) => {
      const n = st.filter((p) => p.region === r).length;
      const status = r === cur ? (m && m !== cur ? 'leaving' : 'current') : m === r ? 'forced' : !m && n >= 1 ? 'ok' : 'need';
      return { r, n, status, need: Math.max(0, 2 - n) };
    });
  }
  function regionPlanLine() {
    const plan = C.userMove; if (!plan) return '';
    const o = regionOptions().find((x) => x.r === plan.to);
    return o.status === 'ok' || o.status === 'forced' ? `Planned move to ${esc(api.regions[plan.to])}: it happens when the ${isWindow() ? 'window closes' : 'next transfer window closes'}.` : `Planned move to ${esc(api.regions[plan.to])}: you need ${o.need} more ${esc(plan.to)} starter${o.need === 1 ? '' : 's'} (2 of your 3 starters must be ${esc(plan.to)} players).`;
  }
  function openRegionEditor() {
    if (!C || V()) return;
    const t = userTeam(), opts = regionOptions(), plan = C.userMove, st = startersOf(C.user);
    const lab = { current: 'Current region', leaving: 'Current · you are leaving', forced: 'Your starters already move you here', ok: 'Allowed: no region has two of your starters', need: '' };
    api.openModal(`${api.modalHead('Change region', 'Under the 2/3 rule a club plays where at least two of its three starters are resident. To move, sign players from the new region. The move happens when a transfer window closes.')}
      <div class="modal-body co-region">
        <div class="co-rgnow"><small>Your starters</small><div>${st.map((p) => `<span class="co-rgp"><b>${esc(p.name)}</b> ${esc(p.region || '?')}</span>`).join('') || '<span class="muted">No starters</span>'}</div></div>
        <div class="co-rglist">${opts.map((o) => `<div class="co-rg ${o.status} ${plan && plan.to === o.r ? 'plan' : ''}"><span class="cs-region" style="--rc:${REG_COL[o.r] || 'var(--azure)'}">${o.r}</span><div class="co-rgt"><b>${esc(api.regions[o.r])}</b><small>${o.status === 'need' ? `Needs ${o.need} more ${esc(o.r)} starter${o.need === 1 ? '' : 's'} · you have ${o.n}` : lab[o.status]}</small></div>${o.r === t.region ? (plan ? '<button class="btn sm" data-action="career-regionplan" data-v="">Stay here</button>' : '<span class="co-rgtag">Now</span>') : plan && plan.to === o.r ? '<span class="co-rgtag plan">Planned</span>' : `<button class="btn sm" data-action="career-regionplan" data-v="${o.r}">${o.status === 'need' ? 'Plan move' : 'Move here'}</button>`}</div>`).join('')}</div>
        <p class="help">${plan ? regionPlanLine() : 'Players count as residents of a new region after two seasons playing there.'}</p>
      </div>
      <div class="modal-foot">${plan && regionOptions().find((x) => x.r === plan.to).status === 'need' ? `<button class="btn" data-action="career-regionmarket">Find ${esc(plan.to)} players</button>` : ''}<button class="btn primary" data-action="close-modal">Done</button></div>`, { cls: 'co-rgmodal', focus: false });
  }
  /** Would swapping one starter for a new player keep the club in its region? (AI clubs avoid moving by accident.) */
  const keepsRegion = (cid, inP, outP) => { const t = C.teams[cid]; const st = startersOf(cid).filter((q) => q !== outP).concat(inP).slice(0, 3); const m = majorityRegion(st); return !m || m === t.region; };
  /** Apply the rule when a window closes: clubs whose starters now belong to another region move there. */
  function applyRegionRule() {
    Object.keys(C.teams).forEach((cid) => {
      const t = C.teams[cid], r = ruleRegion(cid);
      if (r === t.region) return;
      const from = t.region, who = startersOf(cid).filter((p) => p.region === r).map((p) => esc(p.name));
      t.region = r; t.regionMoves = (t.regionMoves || []).concat({ season: C.season, from, to: r });
      const planned = !!(t.relocated && t.relocated.season === C.season && t.relocated.to === r);
      sceneLog({ type: 'move', at: 'move', cid, name: t.name, tag: t.tag, color: t.color, logoKey: t.logoKey, logoGen: t.logoGen, region: r, from, why: planned ? 'plan' : 'rule', roster: startersOf(cid).map((p) => p.name) });
      if (cid === C.user && C.userMove && C.userMove.to === r) { delete C.userMove; news('career', `<span class="tag-hot">2/3 rule</span> <b>${esc(t.name)}</b> relocate from ${esc(api.regions[from])} to <b>${esc(api.regions[r])}</b>. Your Opens, standings and points race are now in ${esc(api.regions[r])}.`); if (api.toast) api.toast(`Your club now plays in ${api.regions[r]}.`); return; }
      const txt = `<span class="tag-hot">2/3 rule</span> <b>${esc(t.name)}</b> now play in <b>${esc(api.regions[r])}</b> instead of ${esc(api.regions[from])}: ${who.join(' and ')} are ${esc(r)} players.`;
      if (cid !== C.user && t.relocated && t.relocated.season === C.season && t.relocated.to === r) return; // the relocation story already covers it
      news(cid === C.user ? 'career' : 'transfer', cid === C.user ? txt + ' Your Opens, standings and points race are now in ' + esc(api.regions[r]) + '.' : txt);
      if (cid === C.user && api.toast) api.toast(`2/3 rule: your team now plays in ${api.regions[r]}.`);
    });
    if (C.user && C.teams[C.user] && C.userMove) {
      if (C.userMove.to === C.teams[C.user].region) delete C.userMove;
      else news('career', `Your planned move to <b>${esc(api.regions[C.userMove.to])}</b> did not happen: two of your three starters must be ${esc(C.userMove.to)} players when a window closes.`);
    }
    bump();
  }
  /** Some clubs use the 2/3 rule on purpose: a mid-table side in a deep region signs two players from a region it
      could dominate, or a regional champion signs two players from a bigger region to test itself against the best.
      Runs as the window closes (after the normal AI transfers), so the move happens through the rule. */
  const DOWN_TO = { EU: ['MENA', 'SSA'], NA: ['SAM', 'OCE'], MENA: ['EU', 'SSA'], SAM: ['NA'], OCE: ['APAC', 'NA'], APAC: ['OCE', 'MENA'], SSA: ['MENA', 'EU'] }; // realistic routes for a move to dominate
  const STEP_UP = { OCE: ['NA', 'EU'], SSA: ['EU', 'MENA'], APAC: ['MENA', 'OCE'], SAM: ['NA', 'EU'], MENA: ['EU'], NA: ['EU'], EU: ['NA'] };
  function relocateClubs() {
    const pre = C.step === 0;
    if (Math.random() > (pre ? 0.85 : 0.3)) return;
    const tries = pre ? ri(1, 2) : 1;
    const rankIn = (cid, reg) => { const v = ovr(cid); return regionTeams(reg).filter((x) => x !== cid && ovr(x) > v).length + 1; };
    const busy = (cid) => sceneLocked(cid) || C.teams[cid].sceneSeason === C.season || (C.teams[cid].regionMoves || []).some((m) => m.season >= C.season - 1);
    for (let k = 0; k < tries; k++) {
      const plans = [];
      Object.keys(C.teams).forEach((cid) => {
        const t = C.teams[cid];
        if (busy(cid) || (t.tier || 1) < 2 || regionTeams(t.region).length <= 22 || startersOf(cid).length < 3) return;
        const here = rankIn(cid, t.region);
        REGIONS.forEach((to) => {
          if (to === t.region) return;
          const there = rankIn(cid, to);
          if (here >= 5 && here <= 24 && there <= 3 && (DOWN_TO[t.region] || []).includes(to)) plans.push({ cid, to, why: 'dominate', score: here - there + Math.random() * 4 }); // a big fish in a smaller pond
          else if (here <= 2 && (STEP_UP[t.region] || []).includes(to) && there <= 12) plans.push({ cid, to, why: 'step', score: 6 + Math.random() * 6 }); // test themselves against the best
        });
      });
      if (!plans.length) return;
      // spread moves around: MENA's money attracts most, and a region that just took in a relocated club is less attractive
      const recent = (to) => Object.values(C.teams).filter((x) => x.relocated && x.relocated.to === to && x.relocated.season >= C.season - 2).length;
      plans.forEach((pl) => (pl.score += ({ MENA: 3, SSA: -3 }[pl.to] || 0) - recent(pl.to) * 8));
      const plan = pick(plans.sort((a, b) => b.score - a.score).slice(0, 6)), t = C.teams[plan.cid], from = t.region;
      const st = startersOf(plan.cid), have = st.filter((p) => p.region === plan.to).length, need = Math.max(0, 2 - have);
      const out = st.filter((p) => p.region !== plan.to && !p.pro).sort((a, b) => a.rating - b.rating).slice(0, need);
      if (out.length < need) continue;
      const floor = Math.min(...out.map((p) => p.rating)) - 2;
      const pool = Object.values(C.players).filter((p) => p.region === plan.to && !p.pro && p.rating >= floor && p.joined !== C.season && (!p.team || (!sceneLocked(p.team) && p.team !== plan.cid && (C.teams[p.team].tier || 1) <= (t.tier || 1))) && (p.team || C.fa.includes(p.id)))
        .sort((a, b) => b.rating - a.rating).slice(0, 10);
      if (pool.length < need) continue;
      const signs = [];
      for (let i = 0; i < need; i++) {
        const p = pool.splice(Math.floor(Math.random() * Math.min(4, pool.length)), 1)[0], fromId = p.team, fee = fromId ? Math.round(salaryFor(p.rating) * rnd(1.8, 2.6) / 1000) * 1000 : 0;
        const o = out[i]; removeFromTeam(o.id); C.fa.push(o.id);
        if (fromId) { C.teams[fromId].budget += fee; t.budget -= fee; }
        joinTeam(p.id, plan.cid, salaryFor(p.rating), ri(2, 3));
        // the new signings start: move them into the first three
        t.roster = t.roster.filter((id) => id !== p.id); t.roster.unshift(p.id);
        if (fromId) { recordDeal(p, fromId, plan.cid, fee); aiFill(fromId); }
        signs.push(`<b>${esc(p.name)}</b> (${p.rating}${fromId ? ', ' + esc(C.teams[fromId].name) : ', free agent'})`);
      }
      bump();
      t.relocated = { season: C.season, from, to: plan.to, why: plan.why };
      news('transfer', `<span class="tag-hot">Relocation</span> <b>${esc(t.name)}</b> use the 2/3 rule to leave ${esc(api.regions[from])}: they sign ${signs.join(' and ')}, two ${esc(plan.to)} starters, and will play in <b>${esc(api.regions[plan.to])}</b>. ${plan.why === 'dominate' ? `Rated #${rankIn(plan.cid, plan.to)} there, they aim to win trophies instead of chasing the top of ${esc(from)}.` : `As one of the best teams in ${esc(from)}, they want to test themselves against the best.`}`);
    }
  }
  /** End of season: players two full seasons into a club abroad gain residency there. */
  function residencySeason() {
    Object.values(C.players).forEach((p) => {
      const t = p.team && C.teams[p.team];
      if (!t || !p.region || t.region === p.region) { p.abroad = 0; return; }
      p.abroad = (p.abroad || 0) + 1;
      if (p.abroad >= 2) { const was = p.region; p.region = t.region; p.abroad = 0; if (p.rating >= 84 || p.team === C.user) minorMove(`<b>${esc(p.name)}</b> (${esc(t.name)}) now counts as a ${esc(t.region)} player under the 2/3 rule (was ${esc(was)}).`); }
    });
  }
  /** Regions whose stars commonly move to each other (real RLCS migration paths). */
  const MIGRATE = { EU: ['MENA', 'NA'], MENA: ['EU'], NA: ['EU'], SAM: ['NA', 'EU'], OCE: ['NA', 'EU'], APAC: ['OCE', 'MENA'], SSA: ['EU', 'MENA'] };
  /** Small reshuffles (free agents, minor fees): kept out of the inbox, listed under Activity → Other moves. */
  function minorMove(html) { C.minor = C.minor || []; C.minor.unshift({ when: C.season + ' · ' + step().short, html }); C.minor = C.minor.slice(0, 160); }
  function recordDeal(p, from, to, fee) {
    C.deals = C.deals || [];
    C.deals.unshift({ season: C.season, when: C.season + ' · ' + step().short, pid: p.id, name: p.name, flag: p.flag || '', rating: p.rating, from: from ? C.teams[from].name : 'Free agent', fromId: from || null, to: C.teams[to].name, toId: to, fee });
    C.deals = C.deals.slice(0, 120);
    if (X() && fee) X().onDeal(p, from, to, fee);
  }
  function aiWindow() {
    const pre = C.step === 0;
    const ai = Object.keys(C.teams).filter((id) => id !== C.user);
    const signed = {}, sold = {}, headlines = [];
    let moves = 0;
    // ---- phase A: ambitious clubs chase a marquee upgrade from anywhere in their region (stars also across regions) ----
    const chance = (pre ? [0, 0, 0, 0.15, 0.28, 0.4] : [0, 0, 0, 0.03, 0.05, 0.07]).map((x) => Math.min(0.9, x * advK('market')));
    for (let pass = 0; pass < 2; pass++) {
      const buyers = ai.filter((id) => (C.teams[id].tier || 1) >= 3 && !signed[id]).sort(() => Math.random() - 0.5).sort((a, b) => (C.teams[b].tier || 1) - (C.teams[a].tier || 1));
      for (const buyer of buyers) {
        const bt = C.teams[buyer], tier = bt.tier || 3;
        // second pass: only clubs that just sold someone and have cash to reinvest
        if (pass === 1 ? !sold[buyer] || Math.random() > 0.4 : Math.random() > chance[tier]) continue; // sellers only sometimes reinvest straight away
        const starters = bt.roster.slice(0, 3).map((id) => C.players[id]).filter(Boolean);
        if (starters.length < 3) continue;
        const weakest = starters.filter((q) => !q.pro).sort((a, b) => a.rating - b.rating)[0];
        if (!weakest) continue;
        const abroad = Math.random() < 0.25; // most clubs only shop in their own region
        const regs = [bt.region].concat(abroad ? MIGRATE[bt.region] || [] : []);
        const priced = [];
        Object.values(C.players).forEach((p) => {
          const st = p.team && C.teams[p.team];
          if (!st || p.pro || p.team === buyer || p.team === C.user || sold[p.team] || !regs.includes(st.region) || p.joined === C.season) return; // new signings stay for the season
          if (st.region !== bt.region && (p.rating < 90 || Math.random() > 0.3)) return; // only top stars, and rarely, move across regions
          if (p.rating < weakest.rating + 3 || minTierFor(p) > tier) return;
          if (!keepsRegion(buyer, p, weakest)) return; // a signing that would move the club to another region (2/3 rule)
          if (p.contract >= 2 && Math.random() > 0.25) return; // players under contract are rarely available
          if (p.rating >= 90 && st.roster.every((x) => !C.players[x] || C.players[x].rating <= p.rating) && Math.random() > 0.35) return; // franchise stars mostly stay
          const stT = st.tier || 1;
          const best = st.roster.every((x) => !C.players[x] || C.players[x].rating <= p.rating);
          let prem = 1;
          if (best) prem *= 1.3;            // their best player
          if (stT > tier) prem *= 1.35;     // prising a player from a bigger org
          if (p.contract <= 1) prem *= 0.8; // final contract year
          const fee = Math.round((valueFor(p) * prem * rnd(0.95, 1.12)) / 1000) * 1000;
          const sal = Math.max(salaryFor(p.rating), askingSalary(p, buyer));
          if (bt.budget < fee + sal) return;
          priced.push({ p, fee, sal, score: (p.rating - weakest.rating) * 3 + Math.max(0, p.pot - p.rating) * 0.6 + (st.region === bt.region ? 2 : 0) + Math.random() * 5 });
        });
        priced.sort((a, b) => b.score - a.score);
        const deal = priced[0];
        if (!deal) continue;
        const { p, fee, sal } = deal, from = p.team, ft = C.teams[from];
        bt.budget -= fee; ft.budget += fee;
        removeFromTeam(weakest.id); C.fa.push(weakest.id);
        joinTeam(p.id, buyer, sal, ri(2, 3));
        aiFill(from);
        signed[buyer] = true; sold[from] = true; moves++;
        recordDeal(p, from, buyer, fee);
        const blockbuster = fee >= 400000 || p.rating >= 90;
        headlines.push([{ pid: p.id, from, to: buyer, fee }, `${blockbuster ? '<span class="tag-hot">Blockbuster</span> ' : ''}<b>${esc(p.name)}</b> (${p.rating}) joins <b>${esc(bt.name)}</b> from ${esc(ft.name)} for ${money(fee)}${ft.region !== bt.region ? ` and moves to ${esc(api.regions[bt.region])}` : ''}; ${esc(weakest.name)} leaves.`]);
      }
    }
    // ---- phase B: smaller clubs upgrade from free agents and weaker teams nearby ----
    const target = pre ? 9 : 4;
    for (let tries = 0; tries < 260 && moves < target + Object.keys(signed).length; tries++) {
      const buyer = pick(ai);
      if (signed[buyer]) continue;
      const bt = C.teams[buyer];
      const starters = bt.roster.slice(0, 3).map((id) => C.players[id]).filter(Boolean);
      const weakest = starters.filter((q) => !q.pro).sort((a, b) => a.rating - b.rating)[0];
      if (!weakest) continue;
      const cands = C.fa.map((id) => C.players[id]).concat(Object.values(C.players).filter((p) => p.team && !p.pro && p.team !== buyer && p.team !== C.user && !sold[p.team] && C.teams[p.team].region === bt.region && ovr(p.team) < ovr(buyer) - 3 && p.joined !== C.season))
        .filter((p) => p.rating >= weakest.rating + 3 && p.rating <= weakest.rating + 12 && minTierFor(p) <= (bt.tier || 1) + 1 && keepsRegion(buyer, p, weakest));
      if (!cands.length) continue;
      const p = pick(cands.sort((a, b) => b.rating - a.rating).slice(0, 5));
      const fee = p.team ? valueFor(p) : 0;
      if (bt.budget < fee + salaryFor(p.rating)) continue;
      const from = p.team;
      bt.budget -= fee;
      if (from) { C.teams[from].budget += fee; sold[from] = true; }
      removeFromTeam(weakest.id); C.fa.push(weakest.id);
      joinTeam(p.id, buyer, salaryFor(p.rating), ri(1, 3));
      if (from) aiFill(from);
      signed[buyer] = true; moves++;
      if (from && fee >= 50000) recordDeal(p, from, buyer, fee);
      const line = `<b>${esc(p.name)}</b> joins ${esc(bt.name)}${from ? ` from ${esc(C.teams[from].name)} (${money(fee)})` : ' as a free agent'}; ${esc(weakest.name)} released.`;
      if (from && fee >= 150000) news('transfer', line, { pid: p.id, from, to: buyer, fee }); else minorMove(line);
    }
    ai.forEach(aiFill);
    try { aiBubble(); ai.forEach(aiFill); } catch (e) { /* the bubble scene never stops the window */ }
    headlines.reverse().forEach(([m, h]) => news('transfer', h, m)); // biggest clubs' deals end up on top
    if (X()) X().onWindow();
    if (P()) P().afterWindow();
    bump();
  }

  /* ---------------- season review ---------------- */
  function seasonReview() {
    try { logClubSeason(); } catch (e) { /* the season log is best effort */ }
    const me = userTeam();
    let majors = 0, worlds = null, bestOpen = 99, regRank = 0, objRes = [], salaries = 0, sponsor = 0, upkeep = 0;
    if (!V()) {
    // objectives
    majors = SCH().filter((x) => x.type === 'major').map((x) => x.key).filter((k) => C.results[k] && C.results[k].me).length;
    worlds = C.results.w && C.results.w.me;
    bestOpen = Math.min(99, ...SCH().filter((x) => x.type === 'open').map((x) => x.key).map((k) => (C.results[k] && C.results[k][me.region] && C.results[k][me.region].me ? C.results[k][me.region].me.place : 99)));
    const wonEvent = C.trophies.some((t) => t.season === C.season);
    regRank = standings(me.region, 'season').indexOf(C.user) + 1;
    const met = (k) => ({ worlds_top4: worlds && worlds.place <= 4, win_event: wonEvent, worlds: !!worlds, majors2: majors >= 2, major1: majors >= 1, open_top4: bestOpen <= 4, open_top8: bestOpen <= 8, region_top12: regRank <= 12 }[k]);
    objRes = C.objectives.map((o) => ({ t: o.t, ok: !!met(o.k) }));
    const okN = objRes.filter((o) => o.ok).length;
    C.board = clamp(C.board + (okN === 2 ? diff().boardBoth : okN === 1 ? diff().boardOne : diff().boardNone), 0, 100);
    if (C.board <= 0) {
      C.sacked = true;
      const myO = ovr(C.user);
      C.jobs = Object.keys(C.teams).filter((id) => id !== C.user && ovr(id) <= myO + 3 && ovr(id) >= myO - 12).sort(() => Math.random() - 0.5).slice(0, 3);
    }
    // finances: salaries out, sponsorship in
    salaries = me.roster.reduce((s, id) => s + C.players[id].salary, 0) + (soloOf(C.user) ? soloOf(C.user).salary : 0) + (C.fs && fsOf(C.user) ? fsOf(C.user).salary : 0);
    const myTier = tierOf(C.user);
    const seasonTrophies = C.trophies.filter((t) => t.season === C.season).length;
    const bonus = Math.min(0.24, seasonTrophies * 0.08) + (worlds ? 0.05 : 0) + (okN === 2 ? 0.03 : 0);
    sponsor = Math.round((TIERS[myTier].sponsor * diff().sponsor * (1 + bonus)) / 1000) * 1000;
    upkeep = (C.acLevel || 1) * AC_UPKEEP;
    const facUp = facUpkeep(); C.seasonFin.facUpkeep = facUp;
    me.budget += sponsor - salaries - upkeep - facUp;
    const fansNow = fansOf(C.user), merch = Math.round(fansNow * merchRate() * (1 + 0.1 * facLv('studio')) / 1000) * 1000; me.budget += merch; C.seasonFin.merch = merch;
    const fs = C.fanStart && C.fanStart.season === C.season ? C.fanStart.n : null;
    news('career', `🛍️ Merchandise brought in <b>${money(merch)}</b> from ${fmtFans(fansNow)} fans${fs ? ` (${fansNow >= fs ? '+' : ''}${fmtFans(Math.abs(fansNow - fs)).replace(/^/, fansNow >= fs ? '' : '−')} this season)` : ''}.`);
    C.seasonFin.salaries = salaries; C.seasonFin.sponsor = sponsor; C.seasonFin.academy = upkeep;
    // club growth: two strong seasons in a row move you up a tier, two poor ones down
    const strong = diff().growEasy ? !!worlds || seasonTrophies >= 1 || regRank <= 3 : (worlds && worlds.place <= 8) || seasonTrophies >= 2;
    const poor = !worlds && majors === 0 && regRank > 10;
    C.rep = strong ? Math.max(0, C.rep || 0) + 1 : poor ? Math.min(0, C.rep || 0) - 1 : 0;
    if (C.rep >= diff().growNeed && myTier < 5) { me.tier = myTier + 1; C.rep = 0; news('career', `Sponsors take notice: <b>${esc(me.name)}</b> grows into ${aTier(me.tier).replace(/(\w+)$/, '<b>$1</b>')} organisation. Sponsorship rises from next season.`); }
    else if (C.rep <= -2 && myTier > 1) { me.tier = myTier - 1; C.rep = 0; news('career', `After two poor seasons, sponsors pull back: <b>${esc(me.name)}</b> drops to ${aTier(me.tier).replace(/(\w+)$/, '<b>$1</b>')} organisation.`); }
    C.seasonFin.tierAfter = tierOf(C.user);
    }
    Object.values(C.teams).forEach((t) => { if (t.id !== C.user) { const tr = t.tier || 2; t.budget = Math.max(Math.round(TIERS[tr].start * 0.3), Math.round(t.budget + TIERS[tr].sponsor * 0.95 - t.roster.reduce((s, id) => s + C.players[id].salary, 0))); } });
    // awards
    const all = Object.values(C.players).filter((p) => p.team && p.stats.gp > 20);
    const mvp = all.slice().sort((a, b) => b.stats.score / b.stats.gp - a.stats.score / a.stats.gp)[0];
    const topG = all.slice().sort((a, b) => b.stats.g - a.stats.g)[0];
    // player development, ageing, contracts, retirements
    const devLines = [];
    let breakNews = 0;
    Object.values(C.players).forEach((p) => {
      const old = p.rating;
      if (!p.curve) p.curve = pickCurve();
      // surprises: some youngsters break out (higher ceiling), some stall (lower ceiling)
      if (p.age <= 22 && (p.team || p.academy || C.fa.includes(p.id))) {
        const r = Math.random();
        if (r < 0.09 * advK('talent')) { const was = p.pot; p.pot = clamp(p.pot + ri(3, 9), p.rating, 97); if (was < 90 && p.pot >= 90 && p.rating >= 74 && breakNews < 3) { breakNews++; news('academy', `<span class="tag-hot">Breakout</span> <b>${esc(p.name)}</b> (${p.age}${p.team && C.teams[p.team] ? ', ' + esc(C.teams[p.team].name) : ''}) is suddenly the talk of the scene: scouts now see a future star.`, { pid: p.id }); } }
        else if (r < 0.17) p.pot = Math.max(p.rating, p.pot - ri(2, 7));
      }
      const ea = p.age + ({ early: 1.5, late: -2 }[p.curve] || 0); // the age the body "feels" on this curve
      let d;
      if (ea <= 20) d = rnd(1, 5); else if (ea <= 23) d = rnd(0, 3); else if (ea <= 26) d = rnd(-1, 1.5); else if (ea <= 28) d = rnd(-3, 0.5); else d = rnd(-5, -1);
      if (d > 0) d *= devScale() * (p.team && p.team === C.user && p.age <= 23 ? 1 + 0.1 * facLv('train') : 1);
      if (p.rating + d > p.pot) d = Math.min(d, Math.max(0, p.pot - p.rating)) + (d < 0 ? d : 0);
      if (p.stats.gp > 30) d += clamp((p.stats.score / p.stats.gp - 380) / 120, -1, 1.5) * 0.5; // in-season form already moved ratings
      p.rating = clamp(Math.round(p.rating + d), 45, 99);
      if (p.r1 != null) p.r1 = clamp(p.r1 + (p.rating - old), 45, 99);
      if (p.r2 != null) p.r2 = clamp(p.r2 + (p.rating - old), 45, 99);
      p.age++;
      p.rs = p.rating; if (p.form) p.form = Math.round(p.form * 5) / 10; // the new season's baseline; form cools over the off-season
      if (p.team === C.user && p.rating !== old) devLines.push(`${esc(p.name)} ${p.rating > old ? '▲' : '▼'} ${old} → ${p.rating}`);
    });
    if (P()) { P().afterDev(); P().onReview(); }
    if (RT()) RT().onReview();
    if (X()) X().onReview({ objOk: objRes.filter((o) => o.ok).length, worlds: worlds ? worlds.label : null, regRank });
    const retired = [];
    Object.values(C.players).forEach((p) => {
      if (p.age >= 29 + retireShift() && Math.random() < (p.age - 27 - retireShift()) * 0.18 && !(p.team === C.user && p.rating >= 85) && !(p.pro && !p.retiredPro)) retired.push(p);
    });
    residencySeason();
    if (X()) X().onRetire(retired);
    retired.forEach((p) => { removeFromTeam(p.id); C.fa = C.fa.filter((x) => x !== p.id); delete C.players[p.id]; if (p.rating >= 82) news('info', `${esc(p.name)} retires.`); });
    const expiring = [];
    Object.values(C.players).forEach((p) => {
      if (!p.team) return;
      p.contract--;
      if (p.contract <= 0) {
        if (p.team === C.user) expiring.push(p.id);
        else if (p.pro && !p.retiredPro) { if (P()) P().onExpire(); }
        else if (Math.random() < 0.8) { p.contract = ri(1, 3); p.salary = salaryFor(p.rating); }
        else { const tm = p.team; removeFromTeam(p.id); C.fa.push(p.id); aiFill(tm); }
      }
    });
    const acLines = [];
    academySeason(acLines);
    REGIONS.forEach((r) => { for (let i = 0; i < 5; i++) C.fa.push(makeRookie(r)); });
    C.fa = C.fa.filter((id) => C.players[id]);
    Object.keys(C.teams).forEach((id) => { if (id !== C.user) aiFill(id); });
    const champion = C.results.w && C.results.w.champion;
    const evWin = (k) => (C.results[k] && C.results[k].champion && C.teams[C.results[k].champion] ? C.teams[C.results[k].champion].name : '—');
    const sideWin = (k) => (C.results[k] && C.results[k].champName) || '—';
    const natWin = (k) => (C.results[k] ? ((C.results[k].flag ? C.results[k].flag + ' ' : '') + C.results[k].champName) : '—');
    if (V()) C.history.unshift({ season: C.season, viewer: true, champion: evWin('w'), runnerUp: C.results.w && C.teams[C.results.w.runnerUp] ? C.teams[C.results.w.runnerUp].name : '—', ko: evWin('ko'), m1: evWin('m1'), m2: evWin('m2'), m1c: majorCity({ split: 1 }), m2c: majorCity({ split: 2 }), ...(C.sched ? { mj: SCH().filter((x) => x.type === 'major').map((x) => [x.name, evWin(x.key), majorCity(x)]) } : {}), wc: worldsCity(), ewc: evWin('ewc'), enc: natWin('enc'), fifae: natWin('fifae'), d1: sideWin('wd1'), d2: sideWin('wd2'), mvp: mvp ? mvp.name : '—', topG: topG ? topG.name + ' (' + topG.stats.g + ')' : '—', leader: (() => { const id = standings(homeReg(), 'season')[0]; return id ? C.teams[id].name : '—'; })() });
    else C.history.unshift({ season: C.season, worlds: worlds ? worlds.label : 'DNQ', majors, bestOpen: bestOpen < 99 ? E.ordinal(bestOpen) : '—', regRank, objectives: objRes, champion: champion && C.teams[champion] ? C.teams[champion].name : '—', mvp: mvp ? mvp.name : '—', points: C.points[C.user].season, ko: evWin('ko'), m1: evWin('m1'), m2: evWin('m2'), ...(C.sched ? { mj: SCH().filter((x) => x.type === 'major').map((x) => [x.name, evWin(x.key), majorCity(x)]) } : {}), ewc: evWin('ewc'), enc: natWin('enc'), fifae: natWin('fifae'), d1: sideWin('wd1'), d2: sideWin('wd2') });
    try { gradePredictions(mvp); } catch (e) { /* best effort */ }
    C.review = { acLines, upkeep, objRes, salaries, sponsor, mvp: mvp && { name: mvp.name, team: mvp.team }, topG: topG && { name: topG.name, g: topG.stats.g }, devLines, retired: retired.filter((p) => p.team === C.user || p.rating >= 80).map((p) => p.name), expiring, champion, regRank };
    bump();
  }
  function startNextSeason() {
    soloSeason();
    // any expiring contract not handled leaves
    (C.review && C.review.expiring || []).forEach((pid) => {
      const p = C.players[pid];
      if (!p || p.team !== C.user || p.contract > 0) return;
      const sal = salaryFor(p.rating);
      if (!(C.review.letGo || []).includes(pid) && userTeam().budget >= sal) { p.contract = 2; p.salary = sal; news('transfer', `${esc(p.name)} re-signs for two seasons (${money(sal)}/yr).`); }
      else { removeFromTeam(pid); C.fa.push(pid); news('transfer', `${esc(p.name)} leaves as a free agent.`); }
    });
    C.season++; C.date = (C.season - 1) + '-12-01'; delete C.calPending;
    seasonHosts(C.season); // announce the new season's hosts
    C.step = 0;
    if (RT()) RT().takeJob(); // (a job in the RLCS, if one was accepted)
    if (RT()) RT().onNewSeason();
    bubCare(); bubYear(); boomStep(); fsSeason();
    C.review = null;
    sceneLeaves();
    resetPoints();
    sceneChanges('pre');
    bump();
    setObjectives();
    makePredictions();
    if (!V() && C.user) C.fanStart = { season: C.season, n: fansOf(C.user) };
    if (X()) X().onNewSeason();
    if (P()) P().onNewSeason();
    news('career', `The ${C.season} season begins. The pre-season transfer window is open.`);
    if (global.RLStadiums) { // the new season's map rotation
      const ch = global.RLStadiums.changes(C.season), li = (a) => a.map((s) => `<b>${esc(s.name)}</b>`).join(a.length > 2 ? ', ' : ' and ');
      if (ch.fresh.length) news('career', `Map rotation for ${C.season}: ${li(ch.fresh)} in, ${li(ch.gone)} out. Neo Tokyo stays game 6 and Champions Field the decider. <button class="link-btn" data-action="maps" data-v="${C.season}">See the maps</button>`);
    }
    save();
  }

  /* ================= UI ================= */
  function teamCard(cid, extra) {
    const t = teamObj(cid);
    return `<div class="team-chip">${api.badge(t)}<div class="meta"><div class="name">${esc(t.name)}</div><div class="sub">${extra || 'OVR ' + t.ovr}</div></div></div>`;
  }

  /* ---------- motion: entrance animations replay only when the view actually changes ---------- */
  let lastHubKey = null, lastPick = null, lastPickIdx = 0;
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function countUp(root) {
    if (reduceMotion()) return;
    root.querySelectorAll('[data-count]').forEach((el) => {
      const to = +el.dataset.count, fmt = el.dataset.fmt, suf = el.dataset.suf || '';
      const show = (v) => (fmt === 'money' ? money(Math.round(v / 1000) * 1000) : Math.round(v)) + suf;
      const t0 = performance.now(), dur = 900;
      const step = (now) => { const q = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - q, 3); el.textContent = show(to * e); if (q < 1) requestAnimationFrame(step); };
      el.textContent = show(0); requestAnimationFrame(step);
    });
  }

  // club selection: console-style "choose your club" card (design only — same teams, same start)
  const REG_COL = { EU: '#1F8BFF', NA: '#F2542D', SAM: '#2fbf71', MENA: '#d4a017', OCE: '#22b8cf', APAC: '#e11d48', SSA: '#a855f7' };
  const LEVELS = [null, ['Critical', 'crit'], ['Very high', 'vhigh'], ['High', 'high'], ['Medium', 'med'], ['Low', 'low'], ['Very low', 'vlow']];
  function previewObjectives(rank, reg) {
    const big = reg === 'EU' || reg === 'NA';
    if (rank <= (big ? 2 : 1)) return ['Finish top 4 at Worlds', 'Win an Open or a Major'];
    if (rank <= (big ? 5 : 2)) return ['Qualify for the World Championship', 'Qualify for both Majors'];
    if (rank <= (big ? 10 : 5)) return ['Qualify for at least one Major', 'Reach an Open top 4'];
    return ['Reach an Open top 8', 'Finish top 12 in ' + api.regions[reg] + ' points'];
  }
  function proCard() {
    return global.RLPro ? `<div class="cs-viewer cs-pro"><span class="vw-eye" aria-hidden="true">${global.RLIcon('person')}</span><div class="cs-viewer-t"><b>Player career</b><small>Create your own pro: a 17-year-old free agent. Train, win a place in the starting three, move to bigger clubs and chase the world title.</small></div><div class="cs-viewer-r"><button class="btn primary" data-action="pro-new">Create a player ${global.RLIcon('right')}</button></div></div>` : '';
  }
  function viewerCard() {
    const vr = api.state.ui.vreg || 'EU';
    return `<div class="cs-viewer"><span class="vw-eye" aria-hidden="true">◉</span><div class="cs-viewer-t"><b>Just want to watch?</b><small>Follow the whole circuit as a neutral viewer: no club, no board, no budget. Simulate or watch every Open, Major and Worlds while the clubs make their own transfers.</small></div>
      <div class="cs-viewer-r"><div class="seg" aria-label="Home region">${REGIONS.map((k) => `<button class="${k === vr ? 'active' : ''}" data-action="career-vpick" data-v="${k}" title="${esc(api.regions[k])}">${k}</button>`).join('')}</div><button class="btn" data-action="career-viewer" data-v="${vr}">Start as neutral viewer <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div></div>`;
  }
  function orgCard() {
    const n = orgChoices();
    return `<div class="cs-viewer cs-orgcard"><span class="vw-eye" aria-hidden="true">${global.RLIcon ? global.RLIcon('star') : '★'}</span><div class="cs-viewer-t"><b>Start as an organisation</b><small>Bring an organisation into Rocket League (${n.fresh.length} that have never had a team, or one of ${n.past.length} former clubs) or create your own club. Choose the region and how strong your first squad is.</small></div><div class="cs-viewer-r"><button class="btn" data-action="career-orgmode">Choose an organisation ${global.RLIcon ? global.RLIcon('right') : ''}</button><button class="btn" data-action="career-orgmode" data-v="own">Create your own club ${global.RLIcon ? global.RLIcon('edit') : ''}</button></div></div>`;
  }
  function orgList() {
    const ui = api.state.ui, C2 = orgChoices(), tab = ui.corgTab === 'past' || ui.corgTab === 'sport' ? ui.corgTab : 'fresh', q = orgNorm(ui.corgQ || '');
    return C2[tab].filter((o) => !q || orgNorm(o.name).includes(q) || String(o.tag).toLowerCase().includes((ui.corgQ || '').toLowerCase()));
  }
  const OWN_COLS = ['#f43f5e', '#f97316', '#eab308', '#84cc16', '#22c55e', '#14b8a6', '#0ea5e9', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#e5e7eb', '#64748b', '#111827'];
  /** Your own club: name, tag, colour, logo and how big the organisation is. */
  function ownOrg() {
    const ui = api.state.ui, w = (ui.cown = ui.cown || { name: '', tag: '', color: '#f97316', seed: 1, tier: 2 });
    const name = String(w.name || '').replace(/\s+/g, ' ').trim().slice(0, 28);
    const tag = (String(w.tag || '').replace(/[^\p{L}\p{N}.+!]/gu, '').toUpperCase().slice(0, 4)) || (name.split(' ').filter(Boolean).map((x) => x[0]).join('').toUpperCase().slice(0, 4) || name.slice(0, 3).toUpperCase());
    const color = /^#[0-9a-f]{6}$/i.test(w.color) ? w.color : '#f97316';
    const k = orgNorm(name);
    const taken = !!k && (libTeams().some((t) => orgNorm(cleanName(t.name)) === k) || BIG_ORGS.some((b) => orgNorm(b[0]) === k) || pastClubs().some((x) => orgNorm(x.name) === k));
    return { own: true, name, tag, color, tier: Math.min(5, Math.max(1, +w.tier || 2)), seed: w.seed || 1, region: REGIONS.includes(ui.corgReg) ? ui.corgReg : 'EU', kind: 'found', org: true, taken, ok: name.length >= 2 && !!k && !taken };
  }
  /* ---- your own club's first squad: real players bought from the scene, or generated players you name yourself ---- */
  const OWN_STEPS = ['Identity', 'Logo', 'Region & squad', 'Players', 'Start'];
  const ORG_STEPS = ['Organisation', 'Region & squad', 'Players', 'Start'];
  const GEN_RATE = { grass: [62, 69], build: [70, 76], mid: [77, 82], strong: [82, 86], super: [87, 91] };
  let libNames = null;
  function libNameSet() { if (!libNames) { libNames = new Set(); api.libraryTeams().forEach((t) => t.players.forEach((p) => libNames.add(String(p.name).toLowerCase()))); } return libNames; }
  function previewName(country, region, avoid) {
    for (let i = 0; i < 80; i++) {
      const n = cleanTag(styleCase(rawTag(country, region)));
      const k = n.toLowerCase();
      if (n.length < 3 || n.length > 12 || libNameSet().has(k) || avoid.has(k) || (i < 60 && usedSet().has(k))) continue;
      return n;
    }
    return 'Rookie' + ri(100, 999);
  }
  /** The four generated players (three starters and a sub) for the setup screen; a new region gives new nationalities. */
  function genSquad(reg) {
    const w = api.state.ui.cown = api.state.ui.cown || {};
    const g = (w.gen = Array.isArray(w.gen) ? w.gen : []);
    for (let i = 0; i < 4; i++) {
      const x = g[i] || (g[i] = {});
      if (x.region !== reg || !x.name && !x.edited) {
        x.region = reg; if (!x.natEdited || !x.country) x.country = pick(ROOKIE_COUNTRIES[reg] || ['England']); if (!x.age) x.age = ri(17, 23);
        if (!x.edited) x.name = previewName(x.country, reg, new Set(g.filter((y, j) => j !== i && y && y.name).map((y) => y.name.toLowerCase())));
      }
    }
    return g;
  }
  function rollGen(i, reg) { const g = genSquad(reg); (i === 'all' ? [0, 1, 2, 3] : [+i]).forEach((j) => { g[j].edited = false; g[j].name = ''; g[j].region = null; }); genSquad(reg); }
  const cleanGenName = (n) => String(n || '').replace(/[^\p{L}\p{N}._\- ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  /** Problems with the names typed in, one per player (empty string = fine). */
  function genIssues(g) {
    const seen = {};
    g.forEach((x) => { const k = cleanGenName(x.name).toLowerCase(); if (k) seen[k] = (seen[k] || 0) + 1; });
    return g.map((x) => { const n = cleanGenName(x.name), k = n.toLowerCase();
      return n.length < 2 ? 'Give this player a name.' : seen[k] > 1 ? 'Two players have the same name.' : libNameSet().has(k) ? 'A real player is already called ' + n + '.' : ''; });
  }
  /** Sign the generated squad to your new club (ratings come from the squad level). */
  function genRoster(cid, o) {
    const [lo, hi] = GEN_RATE[o.level] || GEN_RATE.build;
    o.gen.forEach((g, i) => {
      const rating = i < 3 ? ri(lo, hi) : ri(lo - 3, lo + 1), age = g.age || ri(17, 23);
      const pot = clamp(rating + Math.max(0, 22 - age) * ri(1, 2) + ri(0, 3), rating, 97);
      const pid = addPlayer({ curve: pickCurve(), name: g.name, country: g.country, flag: global.RL_DATA.flagFor(g.country), region: o.region, age, rating, pot, generated: true, sub: i >= 3 });
      rememberName(g.name);
      joinTeam(pid, cid, salaryFor(rating), ri(2, 3));
    });
  }
  /** Every nation with a flag, the club's region first. */
  let natAll = null;
  function natSelect(g, i) {
    if (!natAll) natAll = Object.keys((global.RL_DATA || {}).flags || {}).filter((c) => /^[A-Z]/.test(c)).sort((a, b) => a.localeCompare(b));
    const home = Array.from(new Set(ROOKIE_COUNTRIES[g.region] || [])).sort((a, b) => a.localeCompare(b));
    const opt = (c) => `<option value="${esc(c)}"${c === g.country ? ' selected' : ''}>${esc(c)}</option>`;
    return `<select class="input co-gen-nat" data-i="${i}" aria-label="Nation of player ${i + 1}"><optgroup label="${esc(api.regions[g.region] || g.region)}">${home.map(opt).join('')}</optgroup><optgroup label="All nations">${natAll.filter((c) => !home.includes(c)).map(opt).join('')}</optgroup></select>`;
  }
  function genStep(o, lk, gen, n) {
    const on = !!gen, [lo, hi] = GEN_RATE[lk] || GEN_RATE.build, bad = gen ? genIssues(gen) : [];
    const rows = on ? gen.map((g, i) => `<div class="co-gen-row${bad[i] ? ' bad' : ''}"><span class="co-gen-flag" title="${esc(g.country)}">${global.RL_DATA.flagFor(g.country) || ''}</span><label class="co-gen-name"><small>${i < 3 ? 'Starter ' + (i + 1) : 'Substitute'} · age ${g.age}</small><input class="input" id="genN${i}" maxlength="16" value="${esc(g.name || '')}" aria-label="${i < 3 ? 'Starter ' + (i + 1) : 'Substitute'} name" autocomplete="off" spellcheck="false" /></label><button class="btn sm co-gen-roll" data-action="career-genroll" data-v="${i}" title="New random name" aria-label="New random name for player ${i + 1}">${global.RLIcon ? global.RLIcon('replay') : '↻'}</button><label class="co-gen-natl"><small>Nation</small>${natSelect(g, i)}</label></div>`).join('') : '';
    const err = bad.find(Boolean);
    return `<div class="co-step co-gen"><h3><i>${n}</i> Players</h3><div class="seg" role="radiogroup" aria-label="Players"><button role="radio" aria-checked="${!on}" class="${on ? '' : 'active'}" data-action="career-genmode" data-v="real">Real players</button><button role="radio" aria-checked="${on}" class="${on ? 'active' : ''}" data-action="career-genmode" data-v="gen">Generated players</button></div>
      <small class="muted">${on ? `Four new players from ${esc(api.regions[gen[0].region])}, rated about <b>${lo}–${hi}</b> at this squad level. Type over any name or roll a new one, and pick each player’s nation.` : 'Sign real players from the scene, picked to match the squad level.'}</small>
      ${on ? `<div class="co-gen-list">${rows}</div><div class="co-gen-foot"><button class="btn sm" data-action="career-genroll" data-v="all">${global.RLIcon ? global.RLIcon('replay') : '↻'} New names for all</button>${err ? `<span class="co-bad" role="alert">${esc(err)}</span>` : ''}</div>` : ''}</div>`;
  }
  const LOGO_STYLES = ['Solid', 'Outline', 'Light', 'Split', 'Gradient', 'Ring', 'Stripe', 'Band', 'Halves', 'Chevron', 'Quarters', 'Double rim', 'Sunburst', 'Dots', 'Stripes', 'Hoops', 'Glow', 'Checks', 'Pinstripes', 'Thick rim'];
  const LOGO_ARCH = [['badge', 'Badge'], ['wordmark', 'Wordmark'], ['monogram', 'Monogram'], ['emblem', 'Emblem only'], ['roundel', 'Roundel'], ['pixel', 'Pixel crest'], ['geo', 'Abstract'], ['mascot', 'Mascot'], ['shirt', 'Jersey'], ['sunset', 'Retro sun'], ['flag', 'Flag'], ['patch', 'Patch'], ['cube', 'Cube'], ['mosaic', 'Mosaic'], ['streak', 'Speed'], ['crossed', 'Crossed'], ['tag', 'Plain tag'], ['pixeltext', 'Pixel text'], ['neon', 'Neon'], ['gradtext', 'Gradient text'], ['keycaps', 'Keycaps'], ['stencil', 'Stencil'], ['appicon', 'App icon'], ['vertical', 'Vertical'], ['twotone', 'Two-tone']];
  const LOGO_FONTS = ['Heavy', 'Impact', 'Serif', 'Rounded', 'Wide', 'Typewriter', 'Classic', 'Clean', 'Gothic', 'Console', 'Garamond', 'Modern', 'Times', 'Comic', 'Script', 'Engraved', 'Slab', 'Geometric', 'Soft', 'Book', 'Code', 'Humanist', 'Optima', 'Fashion', 'Typed', 'Swiss', 'Narrow', 'Old style', 'Grotesk', 'Ancient'];
  const LOGO_DECOS = ['None', 'Star', 'Three stars', 'Ribbon', 'Top bar'];
  const LOGO_C2 = ['#f8fafc', '#0c1224', '#facc15', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#3b82f6', '#0ea5e9', '#22c55e', '#94a3b8'];
  const LOGO_DEFAULT = { shape: 'shield', style: 0, emblem: 'tag', c2: '#f8fafc', font: 0, italic: true, inner: false, bar: false, deco: 0, withTag: false, arch: 'badge', v: 0, vseed: 0 };
  const logoTarget = () => (api.state.ui.logoEdit && (C || api.state.ui.logoEdit.ext) ? api.state.ui.logoEdit.d : logoDesign());
  const logoDesign = () => { const w = (api.state.ui.cown = api.state.ui.cown || {}); return (w.logo = Object.assign({}, LOGO_DEFAULT, w.logo || {})); };
  const ownLogo = (o) => genLogo(o.name || 'Your Club', o.color, o.tag || 'YOU', false, 0, logoDesign());
  /** The logo designer for your own club: shape, style, emblem, second colour and lettering. */
  function logoDesigner(o, part) {
    const d = logoTarget(), mini = (inner) => `<svg viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`;
    const btn = (k, v, on, inner, label) => `<button role="radio" aria-checked="${on}" class="co-opt ${on ? 'on' : ''}" data-action="career-logo" data-k="${k}" data-v="${esc(String(v))}" title="${esc(label)}" aria-label="${esc(label)}">${inner}</button>`;
    const textish = d.emblem === 'tag' || d.emblem === 'letter';
    const up = `<div class="co-lrow co-up"><small>Your own image</small><div class="co-upr"><label class="btn sm co-upbtn">${global.RLIcon ? global.RLIcon('upload') : ''} ${d.img ? 'Replace image' : 'Upload image'}<input type="file" id="ownImg" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" /></label>${d.img ? `<button class="btn sm" data-action="career-logo" data-k="noimg">Remove image</button>` : ''}<span class="muted">PNG, JPG, WEBP, GIF or SVG. Square images work best.</span></div></div>`;
    if (part === 'up') return `<div class="co-step co-logo">${up}<p class="muted co-imgnote">${d.img ? 'Your image is the club logo.' : 'Pick a picture from your device. It is made to fit and stays see-through where it is.'}</p></div>`;
    if (d.img) return `<div class="co-step co-logo"><h3><i>★</i> Logo</h3>${up}<p class="muted co-imgnote">Your image is the club logo. Remove it to design one instead.</p></div>`;
    return `<div class="co-step co-logo"><h3><i>★</i> Logo <button class="btn sm co-rand" data-action="career-logo" data-k="random">${global.RLIcon ? global.RLIcon('replay') : ''} Surprise me</button></h3>
      ${part ? '' : up}
      <div class="co-lrow"><small>Logo type</small><div class="seg co-font" role="radiogroup" aria-label="Logo type">${LOGO_ARCH.map(([k, n]) => `<button role="radio" aria-checked="${(d.arch || 'badge') === k}" class="${(d.arch || 'badge') === k ? 'active' : ''}" data-action="career-logo" data-k="arch" data-v="${k}">${n}</button>`).join('')}</div>${(d.arch || 'badge') !== 'badge' ? `<button class="btn sm co-rand" data-action="career-logo" data-k="variant">${global.RLIcon ? global.RLIcon('replay') : ''} Next variant</button>` : ''}</div>
      ${['badge', 'pixel'].includes(d.arch || 'badge') ? `<div class="co-lrow"><small>Shape</small><div class="co-opts" role="radiogroup" aria-label="Logo shape">${Object.keys(GEN_SHAPES).map((k) => btn('shape', k, d.shape === k, mini(`<path d="${GEN_SHAPES[k]}" fill="currentColor"/>`), k)).join('')}</div></div>` : ''}
      ${(d.arch || 'badge') === 'badge' ? `<div class="co-lrow"><small>Style</small><div class="co-opts" role="radiogroup" aria-label="Logo style">${LOGO_STYLES.map((n, i) => btn('style', i, d.style === i, `<img src="${genLogo(o.name || 'Your Club', o.color, o.tag || 'YOU', false, 0, Object.assign({}, d, { style: i }))}" alt="" />`, n)).join('')}</div></div>` : ''}
      <div class="co-lrow"><small>Emblem</small>${part ? `<label class="co-letters">Letters in the logo<input class="input" id="edText" maxlength="4" placeholder="${esc(o.tag || '')}" value="${esc(d.text || '')}" autocomplete="off" /></label>` : ''}<div class="co-opts" role="radiogroup" aria-label="Logo emblem">${btn('emblem', 'tag', d.emblem === 'tag', `<b>${esc((d.text || o.tag || 'TAG').slice(0, 4))}</b>`, 'Tag')}${btn('emblem', 'letter', d.emblem === 'letter', `<b>${esc((d.text || o.tag || 'T')[0])}</b>`, 'Initial')}${Object.keys(GEN_GLYPHS).map((k) => btn('emblem', k, d.emblem === k, `<svg viewBox="0 0 64 64" fill="currentColor" color="currentColor" style="--bg:#1b2438" aria-hidden="true">${GEN_GLYPHS[k]}</svg>`, k)).join('')}</div></div>
      <div class="co-lrow"><small>Second colour</small><div class="co-cols co-c2" role="radiogroup" aria-label="Second colour">${LOGO_C2.map((c) => `<button role="radio" aria-checked="${c === d.c2}" class="${c === d.c2 ? 'on' : ''}" style="--sw:${c}" data-action="career-logo" data-k="c2" data-v="${c}" aria-label="Second colour ${c}"></button>`).join('')}<label class="co-pick-col" title="Any colour"><input type="color" id="ownC2" value="${d.c2}" aria-label="Any second colour" /></label></div></div>
      ${(d.arch || 'badge') === 'badge' ? `<div class="co-lrow"><small>Decoration</small><div class="seg co-font" role="radiogroup" aria-label="Decoration">${LOGO_DECOS.map((n, i) => `<button role="radio" aria-checked="${(+d.deco || 0) === i}" class="${(+d.deco || 0) === i ? 'active' : ''}" data-action="career-logo" data-k="deco" data-v="${i}">${n}</button>`).join('')}</div></div>` : ''}
      <div class="co-lrow">${textish || d.withTag ? `<small>Lettering</small><div class="seg co-font" role="radiogroup" aria-label="Font">${LOGO_FONTS.map((n, i) => `<button role="radio" aria-checked="${d.font === i}" class="${d.font === i ? 'active' : ''}" data-action="career-logo" data-k="font" data-v="${i}">${n}</button>`).join('')}</div>` : '<small>Details</small>'}
        <div class="co-toggles">${textish ? `<label><input type="checkbox" data-logo-t="italic" ${d.italic ? 'checked' : ''}/> Italic</label>${d.emblem === 'tag' ? `<label><input type="checkbox" data-logo-t="bar" ${d.bar ? 'checked' : ''}/> Underline</label>` : ''}` : ''}${textish ? '' : `<label><input type="checkbox" data-logo-t="withTag" ${d.withTag ? 'checked' : ''}/> Tag under the emblem</label>${d.withTag ? `<label><input type="checkbox" data-logo-t="italic" ${d.italic ? 'checked' : ''}/> Italic</label>` : ''}`}<label><input type="checkbox" data-logo-t="inner" ${d.inner ? 'checked' : ''}/> Inner rim</label></div></div>
    </div>`;
  }
  function pickedOrg() { const ui = api.state.ui; if (ui.corgTab === 'own') return ownOrg(); const l = orgList(); return l.find((o) => o.name === ui.corgPick) || l[0] || null; }
  function renderOrgStart(app) {
    const ui = api.state.ui, C2 = orgChoices(), tab = ui.corgTab === 'past' || ui.corgTab === 'own' || ui.corgTab === 'sport' ? ui.corgTab : 'fresh';
    const list = tab === 'own' ? [] : orgList(), o = pickedOrg();
    const logo = (x) => { const lg = { name: x.name, tag: x.tag, color: x.color, logoKey: x.logoKey, kind: x.kind }; lg.logoGen = wantsGenLogo(lg); registerLogo(lg); return lg; };
    const listHTML = list.slice(0, 160).map((x) => `<button class="cs-item ${o && x.name === o.name ? 'on' : ''}" data-action="career-orgpick" data-v="${esc(x.name)}">${api.badge(logo(x), 'sm')}<span><b>${esc(x.name)}</b><small>${x.sport ? esc(sportLabel(x.sport)) + ' · home ' : ''}${esc(x.region)} · ${esc(tierName(x.tier))}${x.lastLabel ? ' · ' + esc(x.lastLabel) : ''}</small></span></button>`).join('') || '<p class="muted">No organisations match.</p>';
    const head = `<div class="cs-title"><button class="btn sm" data-action="career-orgmode" data-v="club"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> Existing clubs</button><button class="btn sm" data-action="nav" data-v="home">Main menu</button><h1>Start as an organisation</h1><span class="muted">RLCS 2027</span></div>`;
    const browse = `<div class="cs-browse co-browse">
        <div class="cs-filters"><div class="seg" role="tablist">${[['fresh', 'New to Rocket League', C2.fresh.length], ['sport', 'Sports clubs', C2.sport.length], ['past', 'Former RL clubs', C2.past.length], ['own', 'Create your own', '']].map(([k, l, n]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'active' : ''}" data-action="career-orgtab" data-v="${k}">${l} <small>${n}</small></button>`).join('')}</div>
          ${tab === 'own' ? '' : `<div class="search"><input class="input" id="orgQ" placeholder="Search organisations" value="${esc(ui.corgQ || '')}" aria-label="Search organisations" /></div>`}</div>
        ${tab === 'own' ? '<p class="muted co-ownnote">Design your club above: name, tag, colours, logo and how big the organisation is.</p>' : `<div class="cs-list co-list">${listHTML}</div>`}</div>`;
    if (!o) { app.innerHTML = `<div class="cs">${head}${browse}</div>`; bindOrgQ(app); return; }
    const reg = REGIONS.includes(ui.corgReg) ? ui.corgReg : o.region;
    const lk = ORG_LEVELS[ui.corgLvl] ? ui.corgLvl : 'build', L = ORG_LEVELS[lk];
    const dk = DIFF[ui.cdiff] ? ui.cdiff : 'normal';
    const tier = Math.max(o.tier, L.amb === 'super' ? 3 : L.amb === 'strong' ? 2 : 1);
    const budget = Math.round(Math.round(Math.round(startBudget(tier, L.amb === 'super' ? 90 : L.amb === 'strong' ? 82 : 72) * (lk === 'grass' ? 0.7 : 1) / 1000) * DIFF[dk].start) * worldBudget()) * 1000;
    const moved = !o.own && reg !== o.region;
    const ownGen = (api.state.ui.cown || {}).players === 'gen' ? genSquad(reg) : null;
    const story = o.own ? (o.taken ? `<b class="co-bad">That name belongs to an existing organisation. Pick another one.</b>` : `${esc(o.name || 'Your club')} is a brand-new organisation, founded for the 2027 season in ${esc(api.regions[reg])}. ${esc(tierName(o.tier))} backing: ${o.tier >= 4 ? 'big money from day one' : o.tier >= 3 ? 'a solid budget' : 'every dollar counts'}.`)
      : o.kind === 'enter'
      ? (o.sport ? `${esc(o.name)} (${esc(sportLabel(o.sport).toLowerCase())}) have no esports division yet. You build it and run their first Rocket League roster in ${esc(api.regions[reg])}${reg !== o.region ? `, far from their ${esc(api.regions[o.region])} home` : ''}.` : `${esc(o.name)} have never fielded a Rocket League team. You run their first ${esc(api.regions[reg])} roster.`)
      : `${esc(o.name)} were last seen in ${esc(o.lastLabel || 'Rocket League')}${o.region ? ` in ${esc(api.regions[o.region])}` : ''}. ${moved ? `This time they come back in <b>${esc(api.regions[reg])}</b>.` : 'They come back with a new roster.'}${(o.old || []).length ? ` Old players: ${o.old.slice(0, 4).map(esc).join(', ')}.` : ''}`;
    const exp = [['Regional success', L.reg], ['International success', L.int], ['Financial', tier]];
    const stepReg = (n) => `<div class="co-step"><h3><i>${n}</i> Region</h3><div class="seg co-reg" role="radiogroup" aria-label="Starting region">${REGIONS.map((k) => `<button role="radio" aria-checked="${k === reg}" class="${k === reg ? 'active' : ''}" data-action="career-orgreg" data-v="${k}" title="${esc(api.regions[k])}">${k}${k === o.region && !o.own ? ' <small>home</small>' : ''}</button>`).join('')}</div><small class="muted">${esc(api.regions[reg])}${moved && !o.own ? ` · they used to play in ${esc(o.region)}` : ''}</small></div>`;
    const stepLvl = (n) => `<div class="co-step"><h3><i>${n}</i> Squad level</h3><div class="co-lvls" role="radiogroup" aria-label="Squad level">${Object.entries(ORG_LEVELS).map(([k, l], i) => `<button role="radio" aria-checked="${k === lk}" class="co-lvl ${k === lk ? 'on' : ''}" data-action="career-orglvl" data-v="${k}"><span class="co-bars">${[0, 1, 2, 3, 4].map((n2) => `<i class="${n2 <= i ? 'f' : ''}"></i>`).join('')}</span><b>${l.name}</b><small>${ownGen ? `A generated squad rated about ${GEN_RATE[k][0]}–${GEN_RATE[k][1]}.` : l.blurb}</small></button>`).join('')}</div></div>`;
    const stepDiff = (n) => `<div class="co-step"><h3><i>${n}</i> Difficulty</h3><div class="seg" role="radiogroup" aria-label="Difficulty">${Object.entries(DIFF).map(([k, d]) => `<button role="radio" aria-checked="${k === dk}" class="${k === dk ? 'active' : ''}" data-action="career-diff" data-v="${k}">${d.name}</button>`).join('')}</div><small class="muted">${esc(DIFF[dk].blurb)}</small></div>`;
    {
      // one page per step: your own club (identity, logo, …) or an existing organisation (pick, region & squad, …)
      const bad = ownGen ? genIssues(ownGen) : [], genBad = bad.some(Boolean);
      const steps = o.own ? OWN_STEPS : ORG_STEPS, sk = o.own ? 'cownStep' : 'corgStep', at = Math.min(steps.length - 1, Math.max(0, o.ok || !o.own ? +ui[sk] || 0 : 0));
      const blocked = (i) => o.own && i > 0 && !o.ok ? 'Give your club a name first.' : i >= steps.length - 1 && genBad ? bad.find(Boolean) : '';
      const stepper = `<ol class="cw-steps" aria-label="Setup steps">${steps.map((l, i) => `<li><button class="${i === at ? 'on' : i < at ? 'done' : ''}" data-action="career-ownstep" data-v="${i}" ${blocked(i) ? 'disabled' : ''} ${i === at ? 'aria-current="step"' : ''}><i>${i < at ? '✓' : i + 1}</i><span>${l}</span></button></li>`).join('')}</ol>`;
      const roster = ownGen ? `<ul class="cw-roster">${ownGen.map((g, i) => `<li><span>${global.RL_DATA.flagFor(g.country) || ''}</span><b>${esc(cleanGenName(g.name) || '?')}</b><small>${i < 3 ? 'Starter' : 'Sub'} · ${esc(g.country)} · ${g.age}</small></li>`).join('')}</ul>` : `<p class="muted">${!o.own && (o.old || []).length ? `Old players come back if they are free (${o.old.slice(0, 4).map(esc).join(', ')}), and ` : ''}${!o.own && (o.old || []).length ? 'real' : 'Real'} players are signed to match the ${esc(L.name)} level when the career starts.</p>`;
      const summary = () => `${stepDiff(1)}<div class="co-step cw-sum"><h3><i>2</i> Summary</h3>
            <div class="co-money"><div><small>Transfer budget</small><b>${money(budget)}</b></div><div><small>Organisation</small><b>${esc(tierName(tier))}</b></div><div><small>Region</small><b>${esc(reg)}</b></div><div><small>Squad</small><b>${esc(L.name)}</b></div></div>
            <div class="co-exp">${exp.map(([l, n]) => `<div class="cs-exp"><b>${l}</b><span class="lv ${LEVELS[Math.min(6, n)][1]}"><i>${Math.min(6, n)}</i>${LEVELS[Math.min(6, n)][0]}</span></div>`).join('')}</div>
            <div><small class="muted">First squad</small>${roster}</div></div>`;
      const page = (o.own ? [
        () => `<div class="co-step"><h3><i>1</i> Name &amp; colours</h3>${ownForm(o)}</div>`,
        () => logoDesigner(o),
        () => stepReg(1) + stepLvl(2),
        () => genStep(o, lk, ownGen, 1),
        summary,
      ] : [
        () => browse,
        () => stepReg(1) + stepLvl(2),
        () => genStep(o, lk, ownGen, 1),
        summary,
      ])[at]();
      const next = at < steps.length - 1 ? `<button class="btn primary cw-next" data-action="career-ownstep" data-v="${at + 1}" ${blocked(at + 1) ? 'disabled' : ''}>Next: ${steps[at + 1]} <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button>`
        : `<button class="btn primary cs-go" data-action="career-orggo" ${(o.own && !o.ok) || genBad ? 'disabled' : ''}>Start with ${esc(o.name || 'your club')} <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button>`;
      const why = blocked(at + 1) || (at === steps.length - 1 && genBad ? bad.find(Boolean) : '');
      app.innerHTML = `<div class="cs co cw">${head}
        <div class="co-card cw-card">
          <aside class="co-id cw-id">
            ${o.own ? `<div class="co-crest co-own"><img src="${ownLogo(o)}" alt="Club logo" /></div>` : `<div class="co-crest">${api.badge(logo(o), 'xl')}</div>`}
            <h2>${esc(o.name || 'Your club')}</h2>
            <span class="co-kind ${o.own ? 'found' : o.kind}">${o.own ? 'Founded 2027' + (o.tag ? ' · ' + esc(o.tag) : '') : o.kind === 'enter' ? 'Joins Rocket League' : 'Returning club'}</span>
            <p>${story}</p>
          </aside>
          <div class="co-setup cw-main">
            ${stepper}
            <div class="cw-page" data-step="${at}">${page}</div>
            <div class="cw-nav">${at > 0 ? `<button class="btn" data-action="career-ownstep" data-v="${at - 1}"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> Back</button>` : `<button class="btn" data-action="career-orgmode" data-v="club"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> Existing clubs</button>`}${why ? `<span class="co-bad cw-why" role="alert">${esc(why)}</span>` : '<span></span>'}${next}</div>
          </div>
        </div>
        ${o.own ? browse : ''}</div>`;
      bindOrgQ(app);
    }
  }
  function ownForm(o) {
    const w = api.state.ui.cown;
    return `<div class="co-form">
        <label>Club name<input class="input" id="ownName" maxlength="28" placeholder="e.g. Nova Esports" value="${esc(w.name || '')}" autocomplete="off" /></label>
        <label>Tag<input class="input" id="ownTag" maxlength="4" placeholder="${esc(o.tag || 'NOVA')}" value="${esc(w.tag || '')}" autocomplete="off" /></label>
      </div>
      <div class="co-cols" role="radiogroup" aria-label="Club colour">${OWN_COLS.map((c) => `<button role="radio" aria-checked="${c === o.color}" class="${c === o.color ? 'on' : ''}" style="--sw:${c}" data-action="career-owncol" data-v="${c}" aria-label="Colour ${c}"></button>`).join('')}<label class="co-pick-col" title="Any colour"><input type="color" id="ownCol" value="${o.color}" aria-label="Any colour" /></label></div>
      <div class="co-size"><small>Organisation size</small><div class="seg" role="radiogroup" aria-label="Organisation size">${[1, 2, 3, 4, 5].map((n) => `<button role="radio" aria-checked="${n === o.tier}" class="${n === o.tier ? 'active' : ''}" data-action="career-owntier" data-v="${n}">${esc(tierName(n))}</button>`).join('')}</div></div>`;
  }
  /** Shrink an uploaded logo to a 128px square (kept transparent) so it fits in the save. */
  function readLogoImage(file, done) {
    if (!/^image\//.test(file.type)) { api.toast('That file is not an image.'); return; }
    if (file.size > 8 * 1024 * 1024) { api.toast('That image is too large (8 MB max).'); return; }
    const fr = new FileReader();
    fr.onerror = () => api.toast('Could not read that image.');
    fr.onload = () => {
      const im = new Image();
      im.onerror = () => api.toast('Could not read that image.');
      im.onload = () => {
        const S = 128, cv = document.createElement('canvas'); cv.width = S; cv.height = S;
        const w = im.naturalWidth || im.width || S, h = im.naturalHeight || im.height || S, k = Math.min(S / w, S / h);
        const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.drawImage(im, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k);
        let url = cv.toDataURL('image/webp', 0.9);
        if (!/^data:image\/webp/.test(url)) url = cv.toDataURL('image/png');
        done(url);
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  /** The logo designer's own inputs: second colour picker, image upload and the tick boxes. */
  function bindLogoInputs(root, getD, redraw) {
    const c2 = root.querySelector('#ownC2'); if (c2) c2.addEventListener('change', () => { getD().c2 = c2.value; redraw(); });
    const img = root.querySelector('#ownImg'); if (img) img.addEventListener('change', () => { const f = img.files && img.files[0]; if (f) readLogoImage(f, (url) => { getD().img = url; redraw(); }); });
    root.querySelectorAll('[data-logo-t]').forEach((cb) => cb.addEventListener('change', () => { getD()[cb.dataset.logoT] = cb.checked; redraw(); }));
    const tx = root.querySelector('#edText'); if (tx) tx.addEventListener('input', () => { const D2 = getD(), E2 = api.state.ui.logoEdit, v = tx.value.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase().slice(0, 4); if (v) D2.text = v; else delete D2.text; const im = root.querySelector('.co-stick .co-edimg:last-child img'); if (im) im.src = genLogo(E2.ext.name, E2.color, E2.ext.tag, false, 0, D2); }); // (only the preview: redrawing everything would swallow the next click)
    const col = root.querySelector('#edCol'); if (col) col.addEventListener('change', () => { api.state.ui.logoEdit.color = col.value; redraw(); });
  }
  /** Change your club's logo (and main colour) during a career. */
  function openLogoEditor() {
    const E2 = api.state.ui.logoEdit; if (E2 && E2.ext) { openLogoStudio(); return; } if (!E2 || !C || V()) return;
    const t = userTeam(), o = { name: t.name, tag: t.tag, color: E2.color };
    const prev = genLogo(t.name, E2.color, t.tag, false, 0, E2.d);
    api.openModal(`${api.modalHead('Club logo', 'Design a new logo for ' + esc(t.name) + ' or upload your own image.')}
      <div class="modal-body co-edit">
        <div class="co-edprev"><div class="co-edimg"><span>Now</span>${api.badge(teamObj(C.user), 'xl')}</div><span class="co-arrow" aria-hidden="true">→</span><div class="co-edimg"><span>New</span><img src="${prev}" alt="New logo preview" /></div></div>
        <div class="co-lrow"><small>Main colour</small><div class="co-cols co-c2" role="radiogroup" aria-label="Main colour">${OWN_COLS.map((c) => `<button role="radio" aria-checked="${c === E2.color}" class="${c === E2.color ? 'on' : ''}" style="--sw:${c}" data-action="career-logoedcol" data-v="${c}" aria-label="Colour ${c}"></button>`).join('')}<label class="co-pick-col" title="Any colour"><input type="color" id="edCol" value="${/^#[0-9a-f]{6}$/i.test(E2.color) ? E2.color : '#3b82f6'}" aria-label="Any colour" /></label></div></div>
        ${logoDesigner(o)}
      </div>
      <div class="modal-foot">${t.logoCustom && t.logoOrig ? '<button class="btn" data-action="career-logorestore">Restore original logo</button>' : ''}<button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="career-logosave">Save logo</button></div>`, { size: 'lg', cls: 'co-edmodal', focus: false, onClose: () => { api.state.ui.logoEdit = null; } });
    const root = document.querySelector('.co-edmodal'); if (root) bindLogoInputs(root, () => api.state.ui.logoEdit.d, openLogoEditor);
  }
  /* The logo studio: the same designer for any club, used by the world editor (js/world.js). Three ways: design it, upload a picture, or take
     a logo that exists. E2.ext: { name, tag, now (badge html), real (its own real logo's name), save({ d } | { ref }, colour), back() } */
  let realLogos = null;
  const logoNames = () => realLogos || (realLogos = Object.keys(global.RL_LOGOS || {}).filter((n) => !GEN_SET.has(n) && !/:/.test(n) && LOGO_BOOK.has(n)).sort((a, b) => a.localeCompare(b)));
  const LOGO_BOOK = new Set(Object.keys(global.RL_LOGOS || {})); // (the logos that came with the app, before anything is generated)
  function logoGrid(E2) {
    const q = String(E2.q || '').trim().toLowerCase(), l = logoNames().filter((n) => !q || n.toLowerCase().includes(q)), n = E2.more || 60;
    return `<p class="muted co-found">${l.length} logo${l.length === 1 ? '' : 's'}</p><div class="co-logos" role="radiogroup" aria-label="Existing logos">${l.slice(0, n).map((x) => `<button type="button" role="radio" aria-checked="${E2.ref === x}" class="${E2.ref === x ? 'on' : ''}" data-action="career-logoref" data-v="${esc(x)}" title="${esc(x)}"><img src="${LOGO_SRC.get(x)}" alt="" loading="lazy" /><span>${esc(x)}</span></button>`).join('')}</div>${l.length > n ? `<button type="button" class="btn sm" data-action="career-logomore">Show more</button>` : ''}`;
  }
  const LOGO_SRC = new Map(Object.entries(global.RL_LOGOS || {}));
  function openLogoStudio() {
    const E2 = api.state.ui.logoEdit, X = E2.ext, tab = E2.tab, o = { name: X.name, tag: X.tag, color: E2.color };
    const old = document.querySelector('.co-studio .modal-body'), y = old ? old.scrollTop : 0, ys = old ? [...old.querySelectorAll('.co-opts, .co-font')].map((e) => [e.scrollTop, e.scrollLeft]) : [];
    const ok = tab === 'real' ? !!E2.ref : tab === 'up' ? !!E2.d.img : true, src = !ok ? '' : tab === 'real' ? LOGO_SRC.get(E2.ref) : genLogo(X.name, E2.color, X.tag, false, 0, E2.d);
    api.openModal(`${api.modalHead('Club logo', 'Choose the logo of ' + esc(X.name) + ' yourself.')}
      <div class="co-edprev co-stick"><div class="co-edimg"><span>Now</span>${X.now}</div><span class="co-arrow" aria-hidden="true">→</span><div class="co-edimg"><span>New</span>${src ? `<img src="${src}" alt="New logo preview" />` : '<i class="co-none">Nothing chosen yet</i>'}</div></div>
      <div class="modal-body co-edit">
        <div class="seg co-ways" role="tablist" aria-label="Way to choose">${[['make', 'Design it'], ['up', 'Upload a picture'], ['real', 'Existing logos']].map(([k, n]) => `<button type="button" role="tab" aria-selected="${tab === k}" class="${tab === k ? 'active' : ''}" data-action="career-logotab" data-v="${k}">${n}</button>`).join('')}</div>
        ${tab === 'make' ? `<div class="co-lrow"><small>Main colour</small><div class="co-cols co-c2" role="radiogroup" aria-label="Main colour">${OWN_COLS.map((c) => `<button type="button" role="radio" aria-checked="${c === E2.color}" class="${c === E2.color ? 'on' : ''}" style="--sw:${c}" data-action="career-logoedcol" data-v="${c}" aria-label="Colour ${c}"></button>`).join('')}<label class="co-pick-col" title="Any colour"><input type="color" id="edCol" value="${/^#[0-9a-f]{6}$/i.test(E2.color) ? E2.color : '#3b82f6'}" aria-label="Any colour" /></label></div>
          <label class="co-same"><input type="checkbox" id="edSame" ${E2.same ? 'checked' : ''} /> Make this the club colour too</label></div>${logoDesigner(o, 'make')}` : tab === 'up' ? logoDesigner(o, 'up') : `<input class="input" id="edQ" placeholder="Search a club" value="${esc(E2.q || '')}" aria-label="Search a club" autocomplete="off" /><div id="edGrid">${logoGrid(E2)}</div>`}
      </div>
      <div class="modal-foot">${X.real ? '<button class="btn" data-action="career-logoown" style="margin-right:auto">Original logo</button>' : ''}<button class="btn" data-action="career-logoback">Back</button><button class="btn primary" data-action="career-logosave" ${ok ? '' : 'disabled'}>Use this logo</button></div>`, { size: 'lg', cls: 'co-edmodal co-studio', focus: false, onClose: () => { api.state.ui.logoEdit = null; } });
    const root = document.querySelector('.co-studio'), body = root.querySelector('.modal-body'); body.scrollTop = y; [...body.querySelectorAll('.co-opts, .co-font')].forEach((e, i) => { if (ys[i]) { e.scrollTop = ys[i][0]; e.scrollLeft = ys[i][1]; } });
    bindLogoInputs(root, () => api.state.ui.logoEdit.d, openLogoStudio);
    const sm = root.querySelector('#edSame'); if (sm) sm.addEventListener('change', () => { E2.same = sm.checked; });
    const qi = root.querySelector('#edQ'); if (qi) qi.addEventListener('input', () => { E2.q = qi.value; E2.more = 60; root.querySelector('#edGrid').innerHTML = logoGrid(E2); });
  }
  function startLogoStudio(X) {
    const L = X.logo || {}, d = Object.assign({}, LOGO_DEFAULT, L.d || (L.ref ? {} : { arch: 'badge' }));
    if (!d.nm) d.nm = X.name;
    api.state.ui.logoEdit = { ext: X, d, color: L.color || X.color || '#3b82f6', same: !L.d, ref: L.ref || (X.real && !L.d ? X.real : null), tab: L.d ? (L.d.img ? 'up' : 'make') : L.ref ? 'real' : 'make', img: L.d && L.d.img };
    openLogoStudio();
  }
  /** a random design for the designer's fields (also "Surprise me") */
  function randomLogo(d) { const keys = Object.keys(GEN_GLYPHS); Object.assign(d, { shape: pick(Object.keys(GEN_SHAPES)), style: ri(0, GEN_STYLES - 1), emblem: Math.random() < 0.45 ? pick(['tag', 'letter']) : pick(keys), c2: pick(LOGO_C2), font: ri(0, GEN_FONTS.length - 1), italic: Math.random() < 0.6, inner: Math.random() < 0.3, bar: Math.random() < 0.3, deco: Math.random() < 0.6 ? 0 : ri(1, GEN_DECOS - 1), withTag: Math.random() < 0.3, arch: Math.random() < 0.5 ? 'badge' : pick(GEN_ARCHES), v: ri(0, 7), vseed: ri(1, 99999) });  return d; }
  /** Rename your club: a new name and tag; the logo stays, results and history keep the old name. */
  function renameCheck() {
    const R = api.state.ui.renameEd || {}, t = userTeam();
    const name = String(R.name || '').replace(/\s+/g, ' ').trim().slice(0, 28);
    const tag = String(R.tag || '').replace(/[^\p{L}\p{N}.+!]/gu, '').toUpperCase().slice(0, 4);
    const k = orgNorm(name);
    const clash = !!k && Object.values(C.teams).some((x) => x.id !== t.id && (orgNorm(x.name) === k || (x.formerly || []).some((f) => orgNorm(f) === k)));
    const real = name !== t.name && !(t.formerly || []).includes(name) && ((global.RL_LOGOS || {})[name] && !GEN_SET.has(name) || BIG_ORGS.some((b) => orgNorm(b[0]) === k));
    const same = name === t.name && tag === (t.tag || '');
    const err = name.length < 2 || !k ? 'Enter a name (at least 2 characters).' : !tag ? 'Enter a tag (1 to 4 letters or numbers).' : clash ? 'Another club already uses that name.' : real ? 'That name belongs to an existing organisation.' : '';
    return { name, tag, err, same };
  }
  function openRename() {
    const t = userTeam(), R = api.state.ui.renameEd, chk = renameCheck();
    api.openModal(`${api.modalHead('Rename club', 'Your results and trophies stay with the club. Past seasons keep the name they were won under.')}
      <div class="modal-body co-rename">
        <div class="co-form"><label>Club name<input class="input" id="rnName" maxlength="28" value="${esc(R.name)}" autocomplete="off" /></label><label>Tag<input class="input" id="rnTag" maxlength="4" value="${esc(R.tag)}" autocomplete="off" /></label></div>
        <div class="co-rnprev">${api.badge(Object.assign({}, teamObj(C.user), { name: t.name }), 'lg')}<div><b>${esc(chk.name || '…')}</b><small>${esc(chk.tag || '')} · ${esc(api.regions[t.region])}</small></div></div>
        <p class="co-rnerr ${chk.err ? 'co-bad' : 'muted'}" aria-live="polite">${chk.err || (chk.same ? 'No changes yet.' : `${esc(t.name)} become <b>${esc(chk.name)}</b>.`)}</p>
      </div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="career-renamesave" ${chk.err || chk.same ? 'disabled' : ''}>Rename club</button></div>`, { cls: 'co-rnmodal', focus: false, onClose: () => { api.state.ui.renameEd = null; } });
    const root = document.querySelector('.co-rnmodal'); if (!root) return;
    const upd = () => { const c = renameCheck(); const e = root.querySelector('.co-rnerr'); e.className = 'co-rnerr ' + (c.err ? 'co-bad' : 'muted'); e.innerHTML = c.err || (c.same ? 'No changes yet.' : `${esc(t.name)} become <b>${esc(c.name)}</b>.`); root.querySelector('.co-rnprev b').textContent = c.name || '…'; root.querySelector('.co-rnprev small').textContent = (c.tag || '') + ' · ' + api.regions[t.region]; root.querySelector('[data-action="career-renamesave"]').disabled = !!(c.err || c.same); };
    [['#rnName', 'name'], ['#rnTag', 'tag']].forEach(([sel, k]) => { const el = root.querySelector(sel); el.addEventListener('input', () => { R[k] = el.value; upd(); }); el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); saveRename(); } }); });
    const n = root.querySelector('#rnName'); n.focus(); n.setSelectionRange(n.value.length, n.value.length);
  }
  function saveRename() {
    const c = renameCheck(); if (c.err || c.same) return;
    const t = userTeam(), old = t.name, L = global.RL_LOGOS || {};
    if (c.name !== old) {
      // the logo keeps belonging to the club: pin it to the name it was made under
      if (!t.logoCustom && !t.logoKey && L[old]) t.logoKey = old;
      if (!t.logoName) t.logoName = old;
      t.formerly = (t.formerly || []).filter((f) => f !== c.name).concat(old);
      t.name = c.name;
    }
    t.tag = c.tag;
    if (t.logoCustom) applyCustomLogo(t);
    bump();
    if (c.name !== old) clubEvent('✏️', `Renamed from ${esc(old)} to <b>${esc(c.name)}</b>`); else clubEvent('✏️', `New tag: <b>${esc(c.tag)}</b>`);
    news('career', c.name !== old ? `<b>${esc(old)}</b> are now <b>${esc(c.name)}</b> (${esc(c.tag)}). The club has a new name.` : `<b>${esc(c.name)}</b> now play under the tag <b>${esc(c.tag)}</b>.`);
    save(); api.closeModal(); api.toast(c.name !== old ? 'Club renamed to ' + c.name + '.' : 'Tag changed to ' + c.tag + '.'); api.render();
  }
  /** Which kind of logo the club has: one we draw (custom or generated, so it can take the new colours) or an official one. */
  const logoKind = (t) => t.logoCustom ? (t.logoCustom.img ? 'image' : 'custom') : t.logoGen ? 'gen' : 'real';
  const logoNameOf = (t) => (t.logoKey && !String(t.logoKey).startsWith('custom:') ? t.logoKey : t.logoName || t.name);
  function previewLogo(t, color) {
    const k = logoKind(t);
    if (k === 'custom') return genLogo(t.name, color, t.tag, false, 0, t.logoCustom);
    if (k === 'gen') return genLogo(logoNameOf(t), color, t.tag, t.sceneKind === 'enter' || t.sceneKind === 'return', t.logoSeed, t.logoOpt);
    return null;
  }
  function openColours() {
    const E2 = api.state.ui.colEd; if (!E2 || !C || V()) return;
    const t = userTeam(), k = logoKind(t), canRecolour = k === 'custom' || k === 'gen';
    const sw = (key, cur) => `<div class="co-cols co-c2" role="radiogroup">${OWN_COLS.map((c) => `<button role="radio" aria-checked="${c === cur}" class="${c === cur ? 'on' : ''}" style="--sw:${c}" data-action="career-colpick" data-k="${key}" data-v="${c}" aria-label="Colour ${c}"></button>`).join('')}<label class="co-pick-col" title="Any colour"><input type="color" data-colk="${key}" value="${cur}" aria-label="Any colour" /></label></div>`;
    const newLogo = canRecolour && E2.logo ? previewLogo(t, E2.c1) : null;
    const badgeNow = api.badge(teamObj(C.user), 'lg');
    const badgeNew = newLogo ? `<span class="badge logo lg" style="--c:${E2.c1}" aria-hidden="true"><img src="${newLogo}" alt="" /></span>` : api.badge(Object.assign({}, teamObj(C.user), { color: E2.c1 }), 'lg');
    api.openModal(`${api.modalHead('Club colours', 'Your colours show on the kit, the club pages, match graphics and the team badge.')}
      <div class="modal-body co-colours">
        <div class="co-kitprev">
          <div class="co-kit">${shirt(t, E2.kit, E2.c1, E2.c2, (t.tag || '').slice(0, 4))}<small>Kit</small></div>
          <div class="co-kit">${badgeNow}<small>Badge now</small></div><span class="co-arrow" aria-hidden="true">→</span><div class="co-kit">${badgeNew}<small>New</small></div>
          <div class="co-stripe" style="--tc:${E2.c1};--tc2:${E2.c2}" aria-hidden="true"></div>
        </div>
        <div class="co-lrow"><small>Primary colour</small>${sw('c1', E2.c1)}</div>
        <div class="co-lrow"><small>Secondary colour</small>${sw('c2', E2.c2)}</div>
        <div class="co-lrow"><small>Kit pattern</small><div class="co-opts co-kits" role="radiogroup" aria-label="Kit pattern">${KITS.map(([k, n]) => `<button role="radio" aria-checked="${k === E2.kit}" class="co-opt co-kitopt ${k === E2.kit ? 'on' : ''}" data-action="career-colpick" data-k="kit" data-v="${k}" title="${n}" aria-label="${n}">${shirt(t, k, E2.c1, E2.c2, '', 'mini')}<small>${n}</small></button>`).join('')}</div></div>
        <div class="co-lrow"><small>Logo</small>${canRecolour ? `<div class="co-toggles"><label><input type="checkbox" id="colLogo" ${E2.logo ? 'checked' : ''}/> Recolour the logo with the primary colour</label></div>` : `<p class="help" style="margin:0">${k === 'image' ? 'Your uploaded image keeps its own colours.' : 'Your logo is the official one and keeps its colours. Design your own under Edit logo to match.'}</p>`}</div>
      </div>
      <div class="modal-foot">${t.colorOrig ? '<button class="btn" data-action="career-colreset">Original colours</button>' : ''}<button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="career-colsave">Save colours</button></div>`, { cls: 'co-colmodal', focus: false, onClose: () => { api.state.ui.colEd = null; } });
    const root = document.querySelector('.co-colmodal'); if (!root) return;
    root.querySelectorAll('input[data-colk]').forEach((inp) => inp.addEventListener('change', () => { E2[inp.dataset.colk] = inp.value; openColours(); }));
    const cl = root.querySelector('#colLogo'); if (cl) cl.addEventListener('change', () => { E2.logo = cl.checked; openColours(); });
  }
  function saveColours(reset) {
    const E2 = api.state.ui.colEd; if (!C) return;
    const t = userTeam(), k = logoKind(t);
    if (!t.colorOrig) t.colorOrig = { c1: t.color, c2: t.color2 || null, logoColor: t.logoColor || null };
    const c1 = reset ? t.colorOrig.c1 : E2.c1, c2 = reset ? t.colorOrig.c2 : E2.c2, recolour = reset ? !t.colorOrig.logoColor : E2.logo;
    const logoWas = t.logoColor || t.color;
    t.color = c1; if (c2) t.color2 = c2; else delete t.color2;
    if (k === 'custom' || k === 'gen') {
      if (reset) { if (t.colorOrig.logoColor) t.logoColor = t.colorOrig.logoColor; else delete t.logoColor; }
      else if (recolour) delete t.logoColor; else t.logoColor = logoWas;
      const L = global.RL_LOGOS = global.RL_LOGOS || {};
      if (k === 'custom') applyCustomLogo(t); else L[logoNameOf(t)] = genLogo(logoNameOf(t), t.logoColor || t.color, t.tag, t.sceneKind === 'enter' || t.sceneKind === 'return', t.logoSeed, t.logoOpt);
    }
    if (reset) delete t.colorOrig;
    bump();
    if (!reset && E2.kit) t.kit = E2.kit;
    news('career', reset ? `<b>${esc(t.name)}</b> go back to their original colours.` : `<b>${esc(t.name)}</b> unveil new club colours${t.kit && t.kit !== 'trim' ? ' and a new ' + esc((KITS.find((k) => k[0] === t.kit) || [0, ''])[1].toLowerCase()) + ' kit' : ''}.`);
    clubEvent('👕', reset ? 'Back to the original colours' : `New colours${t.kit && t.kit !== 'trim' ? ' and a ' + esc((KITS.find((k) => k[0] === t.kit) || [0, ''])[1].toLowerCase()) + ' kit' : ''}`);
    save(); api.closeModal(); api.toast(reset ? 'Original colours restored.' : 'New colours saved.'); api.render();
  }
  /* ---------------- club extras: rivalry, head-to-head, kit, club details, timeline ---------------- */
  /** Every series your club plays is kept in a head-to-head record; beating (or losing to) your rival makes the news. */
  function recordH2H(T, title) {
    if (!C || V() || !C.user || !T || !T.matches) return;
    C.h2h = C.h2h || {};
    Object.values(T.matches).forEach((m) => {
      const r = m.result; if (!r || r.bye || (m.a !== C.user && m.b !== C.user)) return;
      const opp = m.a === C.user ? m.b : m.a; if (!opp || !C.teams[opp]) return;
      const mine = m.a === C.user ? r.sa : r.sb, theirs = m.a === C.user ? r.sb : r.sa, won = r.winner === C.user;
      const h = C.h2h[opp] = C.h2h[opp] || { w: 0, l: 0, gw: 0, gl: 0 };
      C.fixtures = C.fixtures || [];
      const days = [...new Set(Object.values(T.matches).map((x) => x.day))].sort((x, y) => x - y), rg = calRange(step());
      const date = (T.calDate && T.calDate[m.id]) || (rg ? addDays(rg[0], Math.round(days.indexOf(m.day) / Math.max(1, days.length - 1) * daysBetween(rg[0], rg[1]))) : C.date);
      C.fixtures.push({ season: C.season, date, opp, sa: mine, sb: theirs, won, ev: title });
      if (C.fixtures.length > 400) C.fixtures = C.fixtures.slice(-400);
      if (won) h.w++; else h.l++; h.gw += mine || 0; h.gl += theirs || 0; h.last = { season: C.season, won, score: `${mine}-${theirs}`, ev: title };
      if (opp === rivalId()) {
        const o = C.teams[opp], me = userTeam();
        news('career', won ? `<span class="tag-hot">Derby</span> <b>${esc(me.name)}</b> beat their rivals <b>${esc(o.name)}</b> ${mine}-${theirs} in the ${esc(title)}. Head-to-head: ${h.w}-${h.l}.` : `<span class="tag-hot">Derby</span> Rivals <b>${esc(o.name)}</b> beat <b>${esc(me.name)}</b> ${theirs}-${mine} in the ${esc(title)}. Head-to-head: ${h.w}-${h.l}.`);
        if (won && h.w === 1) clubEvent('⚔️', `First derby win against <b>${esc(o.name)}</b>`);
      }
    });
  }
  /** Your rival: the one you picked, or else the club you have met most (with at least two series), or the best other club in your region. */
  function rivalId() {
    if (!C || V() || !C.user) return null;
    if (C.rival && C.teams[C.rival] && C.rival !== C.user) return C.rival;
    if (C.rival && !C.teams[C.rival]) delete C.rival;
    const h = C.h2h || {};
    const met = Object.keys(h).filter((id) => C.teams[id] && h[id].w + h[id].l >= 2).sort((a, b) => (h[b].w + h[b].l) - (h[a].w + h[a].l));
    if (met.length) return met[0];
    const reg = regionTeams(userTeam().region).filter((id) => id !== C.user).sort((a, b) => ovr(b) - ovr(a));
    return reg[0] || null;
  }
  function clubEvent(icon, html) { if (!C || V()) return; C.clubLog = C.clubLog || []; C.clubLog.unshift({ season: C.season, when: C.season + ' · ' + step().short, icon, html }); C.clubLog = C.clubLog.slice(0, 80); }
  const KITS = [['trim', 'Trim'], ['plain', 'Plain'], ['stripes', 'Stripes'], ['pinstripes', 'Pinstripes'], ['hoops', 'Hoops'], ['sash', 'Sash'], ['halves', 'Halves'], ['chevron', 'Chevron'], ['quarters', 'Quarters'], ['fade', 'Fade']];
  /** A kit pattern drawn with the club's two colours (CSS background). */
  function kitBg(kit, c1, c2) {
    switch (kit) {
      case 'plain': return c1;
      case 'stripes': return `repeating-linear-gradient(90deg, ${c1} 0 9px, ${c2} 9px 16px)`;
      case 'pinstripes': return `repeating-linear-gradient(90deg, ${c1} 0 7px, ${c2} 7px 8.5px)`;
      case 'hoops': return `repeating-linear-gradient(180deg, ${c1} 0 9px, ${c2} 9px 16px)`;
      case 'sash': return `linear-gradient(125deg, ${c1} 0 38%, ${c2} 38% 58%, ${c1} 58%)`;
      case 'halves': return `linear-gradient(90deg, ${c1} 50%, ${c2} 50%)`;
      case 'chevron': return `linear-gradient(150deg, transparent 0 46%, ${c2} 46% 60%, transparent 60%) left / 50% 100% no-repeat, linear-gradient(210deg, transparent 0 46%, ${c2} 46% 60%, transparent 60%) right / 50% 100% no-repeat, ${c1}`;
      case 'quarters': return `conic-gradient(${c1} 0 25%, ${c2} 0 50%, ${c1} 0 75%, ${c2} 0)`;
      case 'fade': return `linear-gradient(180deg, ${c1} 15%, ${c2} 100%)`;
      default: return `linear-gradient(160deg, ${c1} 0 62%, ${c2} 62% 74%, ${c1} 74%)`;
    }
  }
  const shirt = (t, kit, c1, c2, label, cls) => `<span class="cs-shirt co-shirt ${cls || ''}" style="background:${kitBg(kit || 'trim', c1 || '#3b82f6', c2 || '#f8fafc')}"><i>${esc(label || '')}</i></span>`;
  /** Club details: nickname, motto and home arena. */
  function openRivalPicker() {
    const t = userTeam(), h = C.h2h || {}, cur = rivalId();
    const met = Object.keys(h).filter((id) => C.teams[id]).sort((a, b) => (h[b].w + h[b].l) - (h[a].w + h[a].l)).slice(0, 8);
    const reg = regionTeams(t.region).filter((id) => id !== C.user && !met.includes(id)).sort((a, b) => ovr(b) - ovr(a)).slice(0, 12);
    const row = (id) => { const o = teamObj(id), r = h[id]; return `<button class="co-rvopt ${id === cur ? 'on' : ''}" data-action="career-rival" data-id="${esc(id)}">${api.badge(o, 'sm')}<span><b>${esc(o.name)}</b><small>${esc(C.teams[id].region)} · ${ovr(id)} OVR${r ? ` · you ${r.w}-${r.l}` : ''}</small></span></button>`; };
    api.openModal(`${api.modalHead('Choose your rival', 'Derbies against your rival make the news, and the record is tracked in the Office.')}
      <div class="modal-body co-rvpick">${met.length ? `<small>Clubs you have played most</small><div class="co-rvlist">${met.map(row).join('')}</div>` : ''}<small>Top clubs in ${esc(api.regions[t.region])}</small><div class="co-rvlist">${reg.map(row).join('')}</div></div>
      <div class="modal-foot">${C.rival ? '<button class="btn" data-action="career-rival" data-id="">Pick automatically</button>' : ''}<button class="btn" data-action="close-modal">Cancel</button></div>`, { cls: 'co-rvmodal', focus: false });
  }
  function officeExtras() {
    const rid = rivalId(), h = C.h2h || {};
    let rival = '<p class="muted">No rival yet.</p>';
    if (rid) {
      const o = teamObj(rid), r = h[rid] || { w: 0, l: 0, gw: 0, gl: 0 }, n = r.w + r.l;
      const lead = r.w > r.l ? 'You lead the rivalry' : r.l > r.w ? 'They lead the rivalry' : n ? 'All square' : 'You have not met yet';
      rival = `<div class="of-rival"><div class="of-rv-side">${api.badge(teamObj(C.user), 'lg')}<b>${r.w}</b></div><div class="of-rv-mid"><span class="tag-hot">Derby</span><small>${lead}</small><small>Games ${r.gw}-${r.gl}${r.last ? ` · last: ${r.last.won ? 'won' : 'lost'} ${esc(r.last.score)} (${esc(r.last.ev)})` : ''}</small></div><div class="of-rv-side"><b>${r.l}</b>${api.badge(o, 'lg')}</div></div><p class="of-rv-name"><b>${esc(o.name)}</b> · ${esc(C.teams[rid].region)} · ${ovr(rid)} OVR${C.rival ? '' : ' · picked automatically'}</p>`;
    }
    const top = Object.keys(h).filter((id) => C.teams[id]).sort((a, b) => (h[b].w + h[b].l) - (h[a].w + h[a].l)).slice(0, 6);
    const table = top.length ? `<div class="table-wrap"><table class="st of-h2h"><thead><tr><th class="l">Opponent</th><th>W-L</th><th>Games</th></tr></thead><tbody>${top.map((id) => `<tr><td class="l">${api.badge(teamObj(id), 'sm')} ${esc(C.teams[id].name)}</td><td>${h[id].w}-${h[id].l}</td><td>${h[id].gw}-${h[id].gl}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Head-to-head records appear once you play series.</p>';
    const tl = clubTimeline();
    return { rivalry: `<div class="fc-grid2 of-extra"><section class="fc-panel"><div class="fc-panel-body"><div class="of-head"><h3 class="fc-h">Rivalry</h3><button class="btn sm" data-action="career-rivalpick">Choose rival</button></div>${rival}</div></section><section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Head-to-head</h3>${table}</div></section></div>`,
      history: `<section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Club history</h3><ol class="of-tl">${tl.slice(0, 14).map((e) => `<li class="${e.trophy ? 'tr' : ''}"><span class="of-tl-y">${e.season}</span><span class="of-tl-i" aria-hidden="true">${e.icon}</span><span>${e.html}</span></li>`).join('')}</ol></div></section>` };
  }
  function openDetails() {
    const t = userTeam(), D = api.state.ui.detEd;
    api.openModal(`${api.modalHead('Club details', 'A nickname, a motto and a home arena for ' + esc(t.name) + '.')}
      <div class="modal-body co-details">
        <label>Nickname<input class="input" id="dtNick" maxlength="28" placeholder="e.g. The Falcons" value="${esc(D.nick)}" autocomplete="off" /></label>
        <label>Motto<input class="input" id="dtMotto" maxlength="60" placeholder="e.g. Fly higher" value="${esc(D.motto)}" autocomplete="off" /></label>
        <label>Home arena<input class="input" id="dtArena" maxlength="40" placeholder="e.g. Falcon Dome" value="${esc(D.arena)}" autocomplete="off" /></label>
      </div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="career-detsave">Save details</button></div>`, { cls: 'co-detmodal', onClose: () => { api.state.ui.detEd = null; } });
    const root = document.querySelector('.co-detmodal'); if (!root) return;
    [['#dtNick', 'nick'], ['#dtMotto', 'motto'], ['#dtArena', 'arena']].forEach(([sel, k]) => { const el = root.querySelector(sel); el.addEventListener('input', () => { D[k] = el.value; }); el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); saveDetails(); } }); });
  }
  function saveDetails() {
    const D = api.state.ui.detEd; if (!D) return;
    const t = userTeam(), clean = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n);
    const nick = clean(D.nick, 28), motto = clean(D.motto, 60), arena = clean(D.arena, 40);
    const was = t.details || {};
    t.details = { nick, motto, arena };
    if (nick && nick !== was.nick) clubEvent('🏷️', `Fans now call the club <b>${esc(nick)}</b>`);
    if (arena && arena !== was.arena) { clubEvent('🏟️', `New home arena: <b>${esc(arena)}</b>`); news('career', `<b>${esc(t.name)}</b> move into a new home arena: <b>${esc(arena)}</b>.`); }
    if (motto && motto !== was.motto) clubEvent('📜', `New club motto: “${esc(motto)}”`);
    save(); api.closeModal(); api.toast('Club details saved.'); api.render();
  }
  /** Club history: founding, renames, new logos and colours, region moves, trophies and derbies. */
  function clubTimeline() {
    const t = userTeam(), out = (C.clubLog || []).map((e) => Object.assign({}, e));
    (C.trophies || []).forEach((tr) => out.push({ season: tr.season, icon: '🏆', html: `Won the <b>${esc(tr.title)}</b>`, trophy: true }));
    (t.regionMoves || []).forEach((m) => { if (!out.some((e) => e.move && e.season === m.season && e.to === m.to)) out.push({ season: m.season, icon: '🌍', html: `Moved from ${esc(api.regions[m.from] || m.from)} to <b>${esc(api.regions[m.to] || m.to)}</b>`, move: true, to: m.to }); });
    const start = C.startSeason || 2027;
    out.push({ season: t.founded || start, icon: t.founded ? '🌱' : '✍️', html: t.founded ? `<b>${esc((t.formerly || [])[0] || t.name)}</b> founded` : `You take charge of <b>${esc((t.formerly || [])[0] || t.name)}</b>`, first: true });
    return out.sort((a, b) => b.season - a.season || (a.first ? 1 : b.first ? -1 : 0));
  }
  function applyCustomLogo(t) { if (t && t.logoCustom) { const L = global.RL_LOGOS = global.RL_LOGOS || {}; L[t.logoKey] = genLogo(t.name, t.logoColor || t.color, t.tag, false, 0, t.logoCustom); } }
  function saveClubLogo() {
    const E2 = api.state.ui.logoEdit; if (!E2 || !C) return;
    const t = userTeam();
    if (!t.logoCustom || (t.logoWorld && !t.logoOrig)) { t.logoOrig = { key: t.logoKey || null, color: t.color }; }
    t.logoCustom = Object.assign({}, E2.d); t.color = E2.color; delete t.logoColor; t.logoKey = 'custom:' + t.id;
    applyCustomLogo(t); bump();
    news('career', `<b>${esc(t.name)}</b> unveil a new club logo.`);
    clubEvent('🎨', 'New club logo');
    save(); api.closeModal(); api.toast('New logo saved.'); api.render();
  }
  function restoreClubLogo() {
    const t = userTeam(), o = t.logoOrig || {};
    if (o.key) t.logoKey = o.key; else delete t.logoKey;
    if (o.color) t.color = o.color;
    delete t.logoCustom; delete t.logoOrig; if (t.logoWorld) { t.logoCustom = t.logoWorld.d; t.logoColor = t.logoWorld.color; t.logoKey = 'custom:' + t.id; applyCustomLogo(t); } bump();
    save(); api.closeModal(); api.toast('Original logo restored.'); api.render();
  }
  function bindOrgQ(app) {
    const keep = (sel, fn) => { const el = app.querySelector(sel); if (el) el.addEventListener('input', () => { fn(el.value); const pos = el.selectionStart; renderOrgStart(app); const n = app.querySelector(sel); if (n) { n.focus(); if (pos != null && n.setSelectionRange) try { n.setSelectionRange(pos, pos); } catch (e) { /* colour input */ } } }); };
    const w = () => (api.state.ui.cown = api.state.ui.cown || {});
    keep('#ownName', (v) => (w().name = v));
    keep('#ownTag', (v) => (w().tag = v));
    app.querySelectorAll('.co-gen-nat').forEach((sel) => sel.addEventListener('change', () => { const g = (w().gen || [])[+sel.dataset.i]; if (g) { g.country = sel.value; g.natEdited = true; } renderOrgStart(app); }));
    [0, 1, 2, 3].forEach((i) => keep('#genN' + i, (v) => { const g = (w().gen || [])[i]; if (g) { g.name = v; g.edited = true; } }));
    const col = app.querySelector('#ownCol'); if (col) col.addEventListener('change', () => { w().color = col.value; renderOrgStart(app); });
    bindLogoInputs(app, logoDesign, () => renderOrgStart(app));
    const inp = app.querySelector('#orgQ');
    if (inp) inp.addEventListener('input', () => { api.state.ui.corgQ = inp.value; api.state.ui.corgPick = null; const pos = inp.selectionStart; renderOrgStart(app); const n = app.querySelector('#orgQ'); n.focus(); n.setSelectionRange(pos, pos); });
  }
  function renderStart(app) {
    const ui = api.state.ui;
    const q = (ui.careerQ || '').toLowerCase();
    const reg = ui.careerReg || 'all';
    const all = libTeams();
    const lib = all.slice().sort((a, b) => b.ovr - a.ovr).filter((t) => (reg === 'all' || t.region === reg) && (!q || t.name.toLowerCase().includes(q)));
    const t = lib.find((x) => x.id === ui.cpick) || lib[0], I = (n) => (global.RLIcon ? global.RLIcon(n) : '');
    const way = ['club', 'roots', 'player', 'org', 'watch'].includes(ui.cway) && !(ui.cway === 'roots' && !global.RLRoots) && !(ui.cway === 'player' && !global.RLPro) ? ui.cway : 'club';
    const old = app.querySelector('.pkc-list'), wasTop = old ? old.scrollTop : 0, setupOpen = ui.csetup == null ? !(global.matchMedia && global.matchMedia('(max-width: 900px)').matches) : ui.csetup;
    // the frame round everything: title, the ways to start, the world it is played in
    const WAYS = [['club', 'office', 'Run a club', `${all.length} teams to choose from`], ['roots', 'users', 'Grassroots', 'Rival Rush and talent leagues'], ['player', 'person', 'Player career', 'Create your own pro'], ['org', 'star', 'Organisation', 'Bring one in or create your own'], ['watch', 'eye', 'Just watch', 'Neutral viewer']].filter((w) => (w[0] !== 'player' || global.RLPro) && (w[0] !== 'roots' || global.RLRoots));
    const W0 = worldId() && global.RLWorld && global.RLWorld.get(worldId()), wc = worldCard();
    const setup = wc ? `<details class="pkc-setup"${setupOpen ? ' open' : ''}><summary><b>World</b><span>${W0 ? `${esc(W0.name)} · season format and settings come from this world` : 'Real RLCS teams and players'}</span></summary><div class="pkc-setup-g">${wc}</div></details>` : '';
    const page = (body, cls) => `<div class="pkc pkc-${way} ${cls || ''}">
        <div class="pkc-head"><button class="btn sm" data-action="nav" data-v="home"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> Main menu</button><h1>${way === 'club' ? 'Choose your club' : 'New career'}</h1><span class="muted">${lib.length} teams · RLCS 2027</span>${slotList().length ? `<button class="btn sm pkc-saves" data-action="career-saves"><svg class="ic ic-save" aria-hidden="true"><use href="#i-save"></use></svg> Saves (${slotList().length})</button>` : ''}</div>
        <div class="pkc-ways" role="tablist" aria-label="How to start">${WAYS.map(([k, ic, n, d]) => `<button role="tab" aria-selected="${k === way}" class="${k === way ? 'on' : ''}" data-action="career-way" data-v="${k}"><i aria-hidden="true">${I(ic)}</i><span><b>${n}</b><small>${d}</small></span></button>`).join('')}</div>
        ${body}${setup}
      </div>`;
    const bind = () => { bindQ(app); const d = app.querySelector('.pkc-setup'); if (d) d.addEventListener('toggle', () => { ui.csetup = d.open; }); };
    if (way === 'roots') { app.innerHTML = page(global.RLRoots.startHTML()); bind(); global.RLRoots.bindStart(app); return; }
    if (way !== 'club') { app.innerHTML = page(`<div class="pkc-other">${way === 'player' ? proCard() : way === 'org' ? orgCard() : viewerCard()}</div>`); bind(); return; }
    const LIM = ui.cpAll ? 1e4 : global.innerWidth < 760 ? 40 : 120, rows = lib.slice(0, LIM); if (t && !rows.includes(t)) rows.push(t);
    const list = `<div class="pkc-browse">
        <div class="pkc-find"><div class="search"><input class="input" id="careerQ" placeholder="Search teams" value="${esc(ui.careerQ || '')}" aria-label="Search teams" /></div>
          <div class="pkc-regs" role="group" aria-label="Region">${[['all', 'All'], ...REGIONS.map((k) => [k, k])].map(([k, v]) => `<button aria-pressed="${k === reg}" class="${k === reg ? 'on' : ''}" data-action="career-reg" data-v="${k}"${k === 'all' ? '' : ` title="${esc(api.regions[k])}"`}>${v}</button>`).join('')}</div></div>
        <div class="pkc-list">${rows.map((x) => `<button class="pkc-row ${t && x.id === t.id ? 'on' : ''}"${t && x.id === t.id ? ' aria-current="true"' : ''} data-action="career-preview" data-v="open" data-id="${esc(x.id)}" style="--tc:${x.color || 'var(--azure)'}">${api.badge(x, 'sm')}<span><b>${esc(x.name)}</b><small>${esc(x.region)}</small></span><em>${x.ovr}</em></button>`).join('') || '<p class="muted">No teams match.</p>'}${lib.length > LIM ? `<button class="btn sm pkc-more" data-action="career-all">Show all ${lib.length} teams</button>` : ''}</div>
      </div>`;
    if (!t) { app.innerHTML = page(`<div class="pkc-split">${list}<div class="pkc-detail pkc-none"><p class="muted">No club to show. Try another name or region.</p></div></div>`); bind(); return; }
    const idx = lib.indexOf(t);
    const prev = lib[(idx - 1 + lib.length) % lib.length], next = lib[(idx + 1) % lib.length];
    const motion = lastPick === null ? 'pkc-enter' : lastPick !== t.id ? 'pkc-swap' : '';
    lastPick = t.id; lastPickIdx = idx;
    const regTeams = all.filter((x) => x.region === t.region).sort((a, b) => b.ovr - a.ovr);
    const rank = regTeams.findIndex((x) => x.id === t.id) + 1;
    const big = t.region === 'EU' || t.region === 'NA';
    const tier = rank <= (big ? 2 : 1) ? 1 : rank <= (big ? 5 : 2) ? 2 : rank <= (big ? 10 : 5) ? 3 : 4; // same tiers as the board's objectives
    const tierN = orgTier(t.name, !!t.partner, E.teamStrength(t));
    const dk = DIFF[ui.cdiff] ? ui.cdiff : 'normal';
    const budget = Math.round(Math.round((startBudget(tierN, E.teamStrength(t)) * DIFF[dk].start) / 1000) * worldBudget()) * 1000; // same formula as a new career
    const stars = t.ovr >= 90 ? 5 : t.ovr >= 86 ? 4.5 : t.ovr >= 82 ? 4 : t.ovr >= 78 ? 3.5 : t.ovr >= 74 ? 3 : t.ovr >= 70 ? 2.5 : 2;
    const starHtml = [1, 2, 3, 4, 5].map((n) => `<i class="${stars >= n ? 'f' : stars >= n - 0.5 ? 'h' : ''}">★</i>`).join('');
    const ages = t.players.slice(0, 4).map((p) => { if (p.age != null) return +p.age; const b = bornOf(p.name, p.country); return b ? ageFromBorn(b) : null; }).filter((a) => a != null);
    const avgAge = ages.length ? ages.reduce((a, b) => a + b, 0) / ages.length : 21;
    const exp = [
      ['Regional success', tier === 1 ? 1 : tier === 2 ? 2 : tier === 3 ? 3 : 4],
      ['International success', tier === 1 ? 1 : tier === 2 ? 2 : tier === 3 ? 4 : 6],
      ['Brand exposure', t.ovr >= 88 ? 2 : t.ovr >= 82 ? 3 : t.ovr >= 76 ? 4 : 5],
      ['Financial', tierN],
      ['Youth development', avgAge < 20 ? 2 : avgAge < 22 ? 4 : 5],
    ];
    const lineup = t.players.slice(0, 4);
    const desc = `${esc(t.name)} ${rank === 1 ? 'are the highest-rated team' : 'are ranked ' + E.ordinal(rank) + ' of ' + regTeams.length} in ${esc(api.regions[t.region])} going into the 2027 RLCS season, with a team rating of ${t.ovr}. The roster is led by ${esc(lineup.slice().sort((a, b) => b.rating - a.rating)[0].name)} (${lineup.slice().sort((a, b) => b.rating - a.rating)[0].rating})${lineup.length > 3 ? `, with ${esc(lineup[3].name)} as the substitute` : ''}.`;
    const LV = ['crit', 'vhigh', 'high', 'med', 'low', 'vlow'], yr = (() => { const w = worldId(), R = w && global.RLWorld && global.RLWorld.rules ? global.RLWorld.rules(w) : null; return R ? R.year : 2027; })();
    app.innerHTML = page(`<div class="pkc-split">${list}
        <section class="pkc-detail" aria-label="${esc(t.name)}" style="--tc:${t.color || 'var(--azure)'}">
          <button class="btn sm pkc-back" data-action="career-cpback"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> All clubs</button>
          <header class="pkc-hero">${api.badge(t, 'xl')}
            <div class="pkc-id"><h2>${esc(t.name)}</h2><p>RLCS ${esc(t.region)} · ${E.ordinal(rank)} seed</p><div class="pkc-stars" aria-label="${stars} stars">${starHtml}</div></div>
            <div class="pkc-step"><button class="pkc-nav" data-action="career-preview" data-id="${esc(prev.id)}" aria-label="Previous club"><svg class="ic ic-chev-left" aria-hidden="true"><use href="#i-chev-left"></use></svg></button><button class="pkc-nav" data-action="career-preview" data-id="${esc(next.id)}" aria-label="Next club"><svg class="ic ic-chev-right" aria-hidden="true"><use href="#i-chev-right"></use></svg></button></div>
          </header>
          <dl class="pkc-facts">
            <div><dt>Team rating</dt><dd data-count="${t.ovr}" data-suf=" OVR">${t.ovr} OVR</dd></div>
            <div><dt>Transfer budget</dt><dd data-count="${budget}" data-fmt="money">${money(budget)}</dd><small>${esc(tierName(tierN))} org</small></div>
            <div><dt>Home region</dt><dd class="pkc-txt">${esc(api.regions[t.region])}</dd></div>
            <div><dt>Competition</dt><dd class="pkc-txt">RLCS ${yr}</dd><small>Club Championship</small></div>
          </dl>
          <p class="pkc-desc">${desc}</p>
          <div class="pkc-cols">
            <div><h3>Squad</h3><ul class="pkc-squad">${lineup.map((p, k) => `<li><button type="button" ${global.RLStats.attr(p, { sub: t.name })} title="Player stats"><i>${p.rating}</i><b>${p.flag || ''} ${esc(p.name)}</b><em>${global.RLStats.styleName(p)}</em><small>${k < 3 ? 'Starter' : 'Sub'}</small></button></li>`).join('')}</ul>
              <h3>Season objectives</h3><ul class="pkc-obj">${previewObjectives(rank, t.region).map((o) => `<li>${esc(o)}</li>`).join('')}</ul></div>
            <div><h3>Board expectations</h3><ul class="pkc-exp">${exp.map(([l, n]) => { const k = Math.min(6, n); return `<li class="${LV[k - 1]}"><b>${l}</b><span>${LEVELS[k][0]}</span><i aria-hidden="true"><u style="width:${Math.round(((7 - k) / 6) * 100)}%"></u></i></li>`; }).join('')}</ul></div>
          </div>
          <footer class="pkc-start">
            <div class="pkc-diff"><span id="cpDiff">Difficulty</span><div class="seg" role="radiogroup" aria-labelledby="cpDiff">${Object.entries(DIFF).map(([k, d]) => `<button role="radio" aria-checked="${k === dk}" class="${k === dk ? 'active' : ''}" data-action="career-diff" data-v="${k}">${d.name}</button>`).join('')}</div><small>${esc(DIFF[dk].blurb)}</small></div>
            <button class="btn primary pkc-go" data-action="career-pick" data-id="${esc(t.id)}"><span>${worldId() ? 'Start career with' : 'Continue with'} ${esc(t.name)}</span> <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button>
          </footer>
        </section></div>
        <p class="pkc-keys" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> Swap teams</span><span><kbd><svg class="ic ic-enter"><use href="#i-enter"></use></svg></kbd> Advance</span><span><kbd>Esc</kbd> Back</span></p>`, `${motion} ${ui.cpOpen ? 'pkc-open' : ''}`);
    bind();
    // the list stays where it was; a club chosen with the arrows is brought into sight
    const L = app.querySelector('.pkc-list'), on = L && L.querySelector('.pkc-row.on'); if (L) { L.scrollTop = wasTop; if (on && L.scrollHeight > L.clientHeight + 4) { const a = on.offsetTop - L.offsetTop, b = a + on.offsetHeight; if (a < L.scrollTop) L.scrollTop = Math.max(0, a - 6); else if (b > L.scrollTop + L.clientHeight) L.scrollTop = b - L.clientHeight + 6; } }
    if (motion) countUp(app);
  }
  function bindQ(app) {
    const inp = app.querySelector('#careerQ');
    if (inp) inp.addEventListener('input', () => { api.state.ui.careerQ = inp.value; const pos = inp.selectionStart; renderStart(app); const n = app.querySelector('#careerQ'); n.focus({ preventScroll: true }); n.setSelectionRange(pos, pos); });
  }

  /** One line on an event's format for the hub. */
  function fmtDesc(st) {
    if (st.type === 'nl') return RT() ? RT().about(st.key) : '';
    if (st.type === 'open' && st.fmt === 'league') { const R = C.rules || {}; return `${+R.lpTeams || 10} teams · League Play: ${+R.lpLegs === 2 ? 'double round robin (home and away)' : 'everyone plays everyone once'}${R.lpPlayoffs ? ', then a top-8 playoff' : ', the table decides'}`; }
    if (st.type === 'open') return '16 teams · Swiss stage, then an eight-team playoff';
    if (st.type === 'lcq') return 'Up to 8 clubs per region just outside the Worlds places · knockout, the winner takes the last Worlds spot';
    if (st.type === 'major') return '16 teams · groups, then the Final Eight';
    if (st.type === 'kickoff') return eventCfg(st).cfg.size + ' clubs from all seven regions · double elimination, the top eight seeds start in Upper Round 2 · $300,000 and Split 1 points';
    if (st.type === 'ewc') return '16 clubs · four groups of four, then an eight-team knockout · $1,010,000, no RLCS points';
    return '20 teams · four groups of five, then an eight-team knockout';
  }
  function myEventStatus(st) {
    if (st.type === 'nl') return RT() ? RT().result(st.key) : null;
    if (P() && C.players[C.pro.pid].team) { const e = C.pro.log.find((x) => x.season === C.season && x.key === st.key && !x.nation); if (e) return e.side ? e.label : e.label + (e.gp ? '' : ' · bench'); }
    if (st.type === 'nation') { const r = C.results[st.key]; return r ? '🏆 ' + (r.flag ? r.flag + ' ' : '') + r.champName : null; }
    if (st.type === 'cup') { const c = cupHome(), r = c && C.results[st.key] && C.results[st.key][c.id]; if (!r) return null; const w = C.teams[r.champion]; return V() || !r.me ? (w ? '🏆 ' + (w.tag || w.name) : null) : r.me.label; }
    if (st.type === 'side' || st.type === 'sidew' || st.type === 'show') {
      const r = st.type === 'side' ? C.results[st.key] && C.results[st.key][sideHome() || 'EU'] : C.results[st.key];
      if (!r) return null;
      return V() || !r.me ? '🏆 ' + r.champName : r.me.label;
    }
    if (V()) { const r = st.type === 'open' || st.type === 'lcq' ? C.results[st.key] && C.results[st.key][homeReg()] : C.results[st.key]; const w = r && C.teams[r.champion]; return w ? '🏆 ' + (w.tag || w.name) : null; }
    const reg = userTeam().region;
    if (st.type === 'open' || st.type === 'lcq') { const r = C.results[st.key] && C.results[st.key][reg]; return r ? (r.me ? r.me.label : st.type === 'lcq' ? null : 'DNQ') : null; }
    const r = C.results[st.key];
    return r ? (r.me ? r.me.label : 'DNQ') : null;
  }

  /** Hub panel for a national-team event: the favourites, your players on international duty, watch or simulate. */
  function nationNext(st, activeEvent) {
    const ev = NATION_EVENTS[st.key], ids = eventCfg(st).cfg.teams.slice().sort((a, b) => ovr(b) - ovr(a));
    const duty = V() ? [] : userTeam().roster.map((pid) => C.players[pid]).filter((p) => p && ids.includes('c:~n:' + p.country) && nationPlayers(p.country).some((q) => q.id === p.id));
    const chips = ids.slice(0, 12).map((id, i) => { const o = nationObj(id); const me = duty.some((p) => 'c:~n:' + p.country === id); return `<span class="sf-chip${me ? ' me' : ''}"><i>${i + 1}</i><span><b>${esc(o.tag)} ${esc(o.name)}</b><small>${esc(o.players.map((p) => p.name).join(', '))} · ${o.ovr}</small></span></span>`; }).join('');
    return `<p><b>${esc(eventTitle(st))}</b> · ${ev.fmt} · ${ev.prize}.</p>
      <p class="help">The off-season belongs to the national teams: each nation picks its three best players. No club prize money and no RLCS points, just national pride. The hosts rotate every year; the host nation, ${esc(nationHost(st.key, C.season).nation)}, is always in the field.${st.key === 'fifae' ? ' Saudi Arabia won the first edition in 2024, France the second in 2025.' : ''}</p>
      ${V() ? '' : duty.length ? `<p class="help">Your players on international duty: <b>${duty.map((p) => esc((p.flag || '') + ' ' + p.name)).join('</b>, <b>')}</b>.</p>` : '<p class="help">None of your players were called up by their country.</p>'}
      ${ids.length ? `<div class="tile-kicker" style="margin-top:6px">The favourites · ${ids.length} nations</div><div class="sf-grid">${chips}</div>` : '<p class="help">Not enough national teams this season.</p>'}
      <div class="action-row">${activeEvent ? `<button class="btn primary" data-action="resume">Resume event <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button><button class="btn" data-action="career-sim-rest">Simulate the rest</button>`
        : `${ids.length ? '<button class="btn primary" data-action="career-play"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> Watch event</button>' : ''}<button class="btn ${ids.length ? '' : 'primary'}" data-action="career-sim">Simulate event</button>`}</div>
      ${ids.length && window.RLNationsIntro ? `<button class="fc-intro" data-action="career-intro"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> Watch the ${esc(ev.name)} intro</button>` : ''}`;
  }
  /** Hub panel for Feer's 1v1 events: the matchup or the invitational field, your players in it, play or simulate. */
  function feerNext(st, activeEvent) {
    const ids = eventCfg(st).cfg.teams, mine = V() ? [] : ids.filter((id) => sideHas(id, C.user));
    const row = (id, i) => { const o = sideObj(id), p = C.players[sidePids(id)[0]]; if (!o || !p) return ''; return `<span class="sf-chip${sideHas(id, C.user) ? ' me' : ''}"><i>${i + 1}</i><span><b>${esc(p.flag || '')} ${esc(p.name)}</b><small>${p.solo ? '1v1 specialist' + (p.soloClub && C.teams[p.soloClub] ? ' · ' + esc(C.teams[p.soloClub].name) : ' · no club') : esc((C.teams[p.team] || {}).name || '')} · 1v1 ${o.ovr}</small></span></span>`; };
    const vs = st.n === 2 && ids.length === 2 ? (() => { const [a, b] = ids.map((id) => C.players[sidePids(id)[0]]); return `<div class="feer-vs"><span><b>${esc(a.name)}</b><small>${a.solo ? '1v1 specialist' : esc((C.teams[a.team] || {}).name || '')} · ${sideObj(ids[0]).ovr}</small></span><i>vs</i><span><b>${esc(b.name)}</b><small>${b.solo ? '1v1 specialist' : esc((C.teams[b.team] || {}).name || '')} · ${sideObj(ids[1]).ovr}</small></span></div>`; })() : '';
    const desc = st.n === 2 ? 'One Bo7 showmatch: the world’s best 1v1 player against the best 1v1-only specialist · $14,000' : 'Eight players, single elimination: the six best 1v1 players in the world plus two of Feer’s picks from the specialists · $30,000';
    return `<div class="cup-head" style="--a:#8B5CF6;--b:#0B0716;--c:#22D3EE"><small>Feer · 1v1 show event · not RLCS</small><b>${esc(eventTitle(st))}</b><span>${desc}</span></div>${vs}
      <p class="help">Feer hosts 1v1 showmatches and invitationals for the scene’s best duellists, 3v3 stars and 1v1-only grinders alike. Prize money goes to the player’s club; no RLCS points.</p>
      ${V() ? '' : mine.length ? `<p class="help">Your player${mine.length === 1 ? '' : 's'}: <b>${mine.map((id) => esc(entName(id))).join('</b>, <b>')}</b>.</p>` : '<p class="help">None of your players were invited this time.</p>'}
      ${st.n > 2 ? `<div class="tile-kicker" style="margin-top:6px">The field</div><div class="sf-grid">${ids.map(row).join('')}</div>` : ''}
      <div class="action-row">${activeEvent ? `<button class="btn primary" data-action="resume">Resume event <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button><button class="btn" data-action="career-sim-rest">Simulate the rest</button>`
        : `${ids.length ? `<button class="btn primary" data-action="career-play"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> ${mine.length ? 'Play' : 'Watch'} ${st.n === 2 ? 'the showmatch' : 'the invitational'}</button>` : ''}<button class="btn ${ids.length ? '' : 'primary'}" data-action="career-sim">Simulate</button>`}</div>`;
  }
  /** Hub panel for the off-season cups: your cup and its field, every other cup in your region, play or simulate. */
  function cupNext(st, activeEvent) {
    const c = cupHome(), ids = c ? cupFields()[c.id] : [], mine = !V() && ids.includes(C.user);
    const others = cupsHeld().filter((x) => x !== c), mineReg = others.filter((x) => x.region === homeReg());
    const nat = V() ? null : clubCountry(C.user);
    const why = V() ? '' : mine ? `<p class="help">${c.inv ? `${esc(userTeam().name)} are invited as one of ${esc(api.regions[c.region])}’s best clubs.` : c.countries ? `${esc(userTeam().name)} play here because their starting three are mostly from ${esc(nat)}.` : `${esc(userTeam().name)} play their region’s cup.`} No RLCS points, but prize money and form are on the line.</p>`
      : `<p class="help">${esc(userTeam().name)} are not in a cup this year: ${nat ? `there is no cup for ${esc(nat)} clubs in ${esc(api.regions[userTeam().region])}` : 'their starting three have no shared nationality (a national cup needs two of three)'}${c ? ', so you can watch the ' + esc(c.name) : ''}.</p>`;
    const chips = ids.map((id, i) => { const t = C.teams[id], cc = clubCountry(id); return `<span class="sf-chip${id === C.user ? ' me' : ''}"><i>${i + 1}</i><span><b>${esc(t.name)}</b><small>${cc ? esc((global.RL_DATA.flagFor && global.RL_DATA.flagFor(cc)) || '') + ' ' : ''}OVR ${ovr(id)}</small></span></span>`; }).join('');
    const W = V() ? cupWatch().map((x) => x.id) : [], D = V() ? cupDone() : [];
    const list = (xs) => xs.map((x) => {
      const sub = `${esc(x.region)} · ${cupFields()[x.id].length} clubs · ${money(cupPool(x))}`;
      if (!V()) return `<span class="cup-chip" style="--a:${x.a};--b:${x.b}"><b>${esc(x.name)}</b><small>${sub}</small></span>`;
      const done = D.includes(x.id), on = W.includes(x.id);
      return `<button type="button" class="cup-chip pick${on ? ' on' : ''}${done ? ' done' : ''}" style="--a:${x.a};--b:${x.b}" data-action="career-cupw" data-v="${x.id}" aria-pressed="${on}" ${done || activeEvent ? 'disabled' : ''}><i class="cup-tick" aria-hidden="true">${done ? '✓' : on ? '●' : ''}</i><b>${esc(x.name)}</b><small>${done ? 'Watched · ' + (C.results[st.key] && C.results[st.key][x.id] ? esc((C.teams[C.results[st.key][x.id].champion] || {}).name || '') + ' won' : 'done') : sub}</small></button>`;
    }).join('');
    if (V()) {
      const held = cupsHeld(), home = held.filter((x) => x.region === homeReg()), away = held.filter((x) => x.region !== homeReg()), left = W.filter((id) => !D.includes(id));
      const nAway = away.filter((x) => W.includes(x.id)).length;
      const pick = `<div class="tile-kicker" style="margin-top:12px">Choose the cups to watch</div>
        <p class="help">Tap a cup to add or remove it. You watch them one after another; the ones you leave out are simulated. ${W.length ? `<b>${left.length}</b> of ${W.length} still to watch.` : 'Nothing picked: every cup will be simulated.'}</p>
        <div class="action-row" style="margin:4px 0 0"><button class="btn sm" data-action="career-cupw" data-v="*home" ${activeEvent ? 'disabled' : ''}>All in ${esc(homeReg())}</button><button class="btn sm" data-action="career-cupw" data-v="*all" ${activeEvent ? 'disabled' : ''}>All ${held.length}</button><button class="btn sm" data-action="career-cupw" data-v="*none" ${activeEvent ? 'disabled' : ''}>None</button></div>
        ${home.length ? `<div class="tile-kicker" style="margin-top:8px">${esc(api.regions[homeReg()])}</div><div class="cup-list">${list(home)}</div>` : ''}
        ${away.length ? `<details class="cup-more"${nAway ? ' open' : ''}><summary>${away.length} cups in other regions${nAway ? ` · ${nAway} picked` : ''}</summary><div class="cup-list">${list(away)}</div></details>` : ''}`;
      const head = c ? `<div class="cup-head" style="--a:${c.a};--b:${c.b};--c:${c.c}"><small>${D.length ? 'Up next' : 'Off-season cup'} · ${esc(api.regions[c.region])}</small><b>${esc(eventTitle(st, c.id))}</b><span>${esc(c.blurb)} · ${ids.length} clubs, single elimination · ${money(cupPool(c))}, no RLCS points</span></div>`
        : `<p><b>Off-season cups ${C.season}</b> · ${D.length ? 'you have watched every cup you picked.' : 'no cup picked to watch.'}</p>`;
      return `${head}
      <p class="help">Between Worlds and the national-team events, countries and regions hold their own club cups. National cups take the clubs whose starting three are mostly from that country.</p>
      ${ids.length ? `<div class="tile-kicker" style="margin-top:6px">The field</div><div class="sf-grid">${chips}</div>` : ''}
      ${pick}
      <div class="action-row">${activeEvent ? `<button class="btn primary" data-action="resume">Resume event <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button><button class="btn" data-action="career-sim-rest">Simulate the rest</button>`
        : `${c ? `<button class="btn primary" data-action="career-play"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> Watch the ${esc(c.name)}${left.length > 1 ? ` <small>(1 of ${left.length})</small>` : ''}</button>` : ''}<button class="btn ${c ? '' : 'primary'}" data-action="career-sim">${D.length ? 'Simulate the other cups' : 'Simulate the cups'}</button>`}</div>`;
    }
    return `${c ? `<div class="cup-head" style="--a:${c.a};--b:${c.b};--c:${c.c}"><small>Off-season cup · ${esc(api.regions[c.region])}</small><b>${esc(eventTitle(st, c.id))}</b><span>${esc(c.blurb)} · ${ids.length} clubs, single elimination · ${money(cupPool(c))}, no RLCS points</span></div>` : `<p><b>Off-season cups ${C.season}</b> · no cup in ${esc(api.regions[homeReg()])} this year.</p>`}
      <p class="help">Between Worlds and the national-team events, countries and regions hold their own club cups. National cups take the clubs whose starting three are mostly from that country.</p>${why}
      ${ids.length ? `<div class="tile-kicker" style="margin-top:6px">The field</div><div class="sf-grid">${chips}</div>` : ''}
      ${mineReg.length ? `<div class="tile-kicker" style="margin-top:10px">Also in ${esc(api.regions[homeReg()])}</div><div class="cup-list">${list(mineReg)}</div>` : ''}
      ${others.length - mineReg.length ? `<details class="cup-more"><summary>${others.length - mineReg.length} cups in other regions</summary><div class="cup-list">${list(others.filter((x) => !mineReg.includes(x)))}</div></details>` : ''}
      <div class="action-row">${activeEvent ? `<button class="btn primary" data-action="resume">Resume event <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button><button class="btn" data-action="career-sim-rest">Simulate the rest</button>`
        : `${ids.length ? `<button class="btn primary" data-action="career-play"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> ${mine ? 'Play' : 'Watch'} the ${esc(c.name)}</button>` : ''}<button class="btn ${ids.length ? '' : 'primary'}" data-action="career-sim">Simulate the cups</button>`}</div>`;
  }
  /** Hub panel for the 1v1/2v2 Opens and World Championships: the field, your entrants, watch or simulate. */
  function sideNext(st, activeEvent) {
    const n = st.mode, W = st.type === 'sidew', hr = sideHome(), mode = n + 'v' + n;
    const ev = W ? eventCfg(st) : hr ? eventCfg(st, hr) : null;
    const ids = ev ? ev.cfg.teams : [];
    const mine = V() ? [] : ids.filter((id) => sideHas(id, C.user));
    const title = W ? eventTitle(st) : hr ? eventTitle(st, hr) : 'RLCS ' + C.season + ' ' + st.name;
    const desc = W ? `The four regional ${mode} Open winners · semi-finals and final, best of seven · ${n === 1 ? '$85,000' : '$170,000'}`
      : `16 ${n === 1 ? 'players' : 'duos'} · single elimination (Bo5, Bo7 from the quarter-finals) · the winner goes to the ${mode} World Championship`;
    const help = W ? `Played during Worlds week${drawnSlot('w') ? ' in ' + esc(worldsCity()) : ''}, before the 3v3 World Championship.`
      : hr ? `${mode} Opens run in North America, Europe, South America and MENA at the same time. ${n === 2 ? 'Duos are the two best starters of each club. ' : ''}You ${V() ? 'watch' : 'follow'} the ${esc(api.regions[hr])} Open.`
      : `Only North America, Europe, South America and MENA hold a ${mode} Open, so there is none in ${esc(api.regions[homeReg()])}. Simulate to see who qualifies.`;
    const mineTxt = V() || !ev ? '' : mine.length ? `<p class="help">Your entr${mine.length === 1 ? 'y' : 'ies'}: <b>${mine.map((id) => esc(entName(id))).join('</b>, <b>')}</b>. Prize money goes to the club.</p>` : `<p class="help">None of your players made the ${W ? 'World Championship' : 'top 16'}.</p>`;
    const field = ids.length ? `<div class="sf-grid">${ids.map((id, i) => { const o = sideObj(id); if (!o) return ''; const me = sideHas(id, C.user); return `<span class="sf-chip${me ? ' me' : ''}"><i>${W ? esc(o.region) : i + 1}</i><span><b>${o.players.map((p) => p.flag || '').join('')} ${esc(o.name)}</b><small>${esc(o.club)} · ${o.ovr}</small></span></span>`; }).join('')}</div>` : '';
    return `<p><b>${esc(title)}</b> · ${desc}.</p><p class="help">${help}</p>${mineTxt}${field}
      <div class="action-row">${activeEvent ? `<button class="btn primary" data-action="resume">Resume event <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button><button class="btn" data-action="career-sim-rest">Simulate the rest</button>`
        : `${ids.length ? `<button class="btn primary" data-action="career-play"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> ${mine.length ? 'Play' : 'Watch'} event</button>` : ''}<button class="btn ${ids.length ? '' : 'primary'}" data-action="career-sim">Simulate event${W ? '' : 's'}</button>`}</div>`;
  }
  function renderHub(app) {
    if (!C.boomV || !RT() === !C.bubT) { bubCare(); save(); }
    if (FSX() && !C.fs) { fsCare(); save(); }
    const st = step();
    const viewer = V();
    const me = viewer ? { name: 'Neutral viewer', region: homeReg(), roster: [], budget: 0 } : userTeam();
    const t = viewer ? { id: 'viewer', name: 'Neutral viewer', tag: 'RLCS', color: '#1F8BFF', ovr: ovr(standings(homeReg(), 'season')[0]) || 0, players: [], region: homeReg() } : teamObj(C.user);
    const reg = me.region;
    const splitKey = splitKeyAt(C.step);
    const seasonView = st.type === 'worlds' || st.type === 'review' || st.type === 'lcq';
    const table = standings(reg, seasonView ? 'season' : splitKey);
    const lcqSet = st.type === 'lcq' ? lcqEntrants(reg) : [];
    const slots = st.type === 'lcq' ? (worldsDirect()[reg] || []).length : seasonView ? slotW()[reg] : slotM()[reg];
    // in Worlds week of an LCQ season the marks follow the real field: the locked direct places and the LCQ winner
    const wqSet = (st.type === 'worlds' || st.type === 'review') && lcqStep() ? worldsField().filter((id) => C.teams[id] && C.teams[id].region === reg) : null;
    const isQ = (id, i) => (wqSet ? wqSet.includes(id) : i < slots);
    const T = api.state.T;
    const activeEvent = T && T.career && T.career.season === C.season && T.career.step === C.step && !T.career.recorded && sameSlot(T);
    let next = '';
    const rt = RT();
    const regPick = viewer ? `<div class="vw-reg"><small>Home region</small><div class="seg">${REGIONS.map((k) => `<button class="${k === reg ? 'active' : ''}" data-action="career-vreg" data-v="${k}" title="${esc(api.regions[k])}">${k}</button>`).join('')}</div></div>` : '';
    if (st.type === 'nl') {
      next = rt ? rt.nextHTML(st) : '';
    } else if (st.type === 'nation') {
      next = nationNext(st, activeEvent);
    } else if (st.type === 'cup') {
      next = cupNext(st, activeEvent);
    } else if (st.type === 'show') {
      next = feerNext(st, activeEvent);
    } else if (st.type === 'side' || st.type === 'sidew') {
      next = sideNext(st, activeEvent);
    } else if (viewer && st.type === 'window') {
      next = `<p>The transfer window is open. Clubs make their moves when you close it: follow the deals in the Transfers tab.</p>
        <div class="action-row"><button class="btn" data-action="career-vmarket">Transfer news</button><button class="btn primary" data-action="career-close-window">Close window <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div>${regPick}`;
    } else if (viewer && st.type === 'review') {
      if (!C.review) { seasonReview(); save(); }
      const R = C.review, H = C.history[0] || {};
      next = `<p>Season ${C.season} is over. ${R.champion ? `<b>${esc(C.teams[R.champion].name)}</b> are world champions.` : ''}</p>${boomHTML(C.season)}
        <div class="kv"><span>Kick-Off</span><b>${esc(H.ko || '—')}</b></div>
        <div class="kv"><span>${esc(H.m1c || 'Major 1')} Major</span><b>${esc(H.m1 || '—')}</b></div><div class="kv"><span>${esc(H.m2c || 'Major 2')} Major</span><b>${esc(H.m2 || '—')}</b></div>
        <div class="kv"><span>Esports World Cup</span><b>${esc(H.ewc || '—')}</b></div>
        <div class="kv"><span>Worlds · ${esc(H.wc || '')}</span><b>${esc(H.champion || '—')}</b></div>
        <div class="kv"><span>Nations Cup / FIFAe World Cup</span><b>${esc(H.enc || '—')} / ${esc(H.fifae || '—')}</b></div>
        <div class="kv"><span>1v1 / 2v2 world champions</span><b>${esc(H.d1 || '—')} / ${esc(H.d2 || '—')}</b></div>
        <div class="kv"><span>Season MVP</span><span>${R.mvp ? esc(R.mvp.name) + ' · ' + esc(C.teams[R.mvp.team] ? C.teams[R.mvp.team].name : '') : '—'}</span></div>
        <div class="kv"><span>Top scorer</span><span>${R.topG ? esc(R.topG.name) + ' · ' + R.topG.g + ' goals' : '—'}</span></div>
        ${(R.retired || []).length ? `<div class="tile-kicker" style="margin-top:12px">Retirements</div><p class="help">${R.retired.slice(0, 8).map(esc).join(' · ')}</p>` : ''}
        <div class="action-row"><button class="btn primary" data-action="career-next-season">Start ${C.season + 1} season <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div>${X() ? X().awardsButton() : ''}`;
    } else if (viewer) {
      const title = eventTitle(st, reg);
      next = `<p><b>${esc(title)}</b> · ${fmtDesc(st)}.</p>
        <p class="help">${st.type === 'open' || st.type === 'lcq' ? `You watch the ${st.type === 'lcq' ? 'Last Chance Qualifier' : st.fmt === 'league' ? 'League Play' : 'Open'} in your home region; the other regions play theirs at the same time.` : 'Watch it match by match, or simulate it and read the results.'}</p>
        <div class="action-row">
          ${activeEvent ? `<button class="btn primary" data-action="resume">Resume event <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button><button class="btn" data-action="career-sim-rest">Simulate the rest</button>` : `<button class="btn primary" data-action="career-play"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> Watch event</button><button class="btn" data-action="career-sim">Simulate event</button>`}
        </div>${(st.type === 'open' || st.type === 'lcq') && !activeEvent ? regPick : ''}`;
    } else if (st.type === 'window') {
      next = `<p>The transfer window is open. Sign players, extend contracts or sell, then close the window to start ${SCH()[C.step + 1] ? (SCH()[C.step + 1].type === 'kickoff' ? 'the ' : '') + esc(SCH()[C.step + 1].name) : 'the next event'}. AI teams make their moves when the window closes.</p>
        <div class="action-row"><button class="btn primary" data-action="career-market">Open transfer market</button><button class="btn" data-action="career-close-window">Close window <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div>`;
    } else if (st.type === 'review') {
      if (!C.review) { seasonReview(); save(); }
      const R = C.review;
      if (C.sacked) {
        next = `<p><b>The board has run out of patience — you have been sacked.</b> Your history and trophies stay with you. Pick your next job:</p>
          <div class="team-grid">${(C.jobs || []).map((id) => { const tt = teamObj(id); return `<button class="browse-item" data-action="career-job" data-id="${id}">${api.badge(tt)}<span class="meta"><b>${esc(tt.name)}</b><small>${esc(api.regions[tt.region])} · OVR ${tt.ovr}</small></span></button>`; }).join('')}</div>
          <p class="help">After you choose, start the next season from the new club.</p>`;
      } else next = `<p>Season ${C.season} is over. ${R.champion ? `<b>${esc(C.teams[R.champion].name)}</b> are world champions.` : ''}</p>${boomHTML(C.season)}
        <div class="kv"><span>Sponsorship</span><b>+${money(R.sponsor)}</b></div><div class="kv"><span>Salaries paid</span><b>-${money(R.salaries)}</b></div>${R.upkeep ? `<div class="kv"><span>Academy upkeep</span><b>-${money(R.upkeep)}</b></div>` : ''}
        <div class="kv"><span>Season MVP</span><span>${R.mvp ? esc(R.mvp.name) + ' · ' + esc(C.teams[R.mvp.team] ? C.teams[R.mvp.team].name : '') : '—'}</span></div>
        <div class="kv"><span>Top scorer</span><span>${R.topG ? esc(R.topG.name) + ' · ' + R.topG.g + ' goals' : '—'}</span></div>
        ${(R.acLines || []).length ? `<div class="tile-kicker" style="margin-top:12px">Academy</div><p class="help">${R.acLines.join(' · ')}</p>` : ''}
        ${R.devLines.length ? `<div class="tile-kicker" style="margin-top:12px">Your players</div><p class="help">${R.devLines.join(' · ')}</p>` : ''}
        ${R.expiring.filter((pid) => C.players[pid] && C.players[pid].contract <= 0).length ? `<div class="tile-kicker" style="margin-top:12px">Expiring contracts</div>${R.expiring.filter((pid) => C.players[pid] && C.players[pid].contract <= 0).map((pid) => { const p = C.players[pid]; const go = (R.letGo || []).includes(pid); return `<div class="kv"><span>${esc(p.name)} · ${p.rating} · age ${ageLabel(p)}</span><span class="toolbar"><span class="pill ${go ? 'bad' : 'good'}">${go ? 'Leaving' : 'Re-signs 2y · ' + money(salaryFor(p.rating)) + '/yr'}</span><button class="btn xs" data-action="career-letgo" data-id="${pid}">${go ? 'Keep' : 'Let go'}</button></span></div>`; }).join('')}<p class="help">Players marked to re-sign get a new two-season deal when the next season starts, if the budget allows.</p>` : ''}
        ${X() ? X().offersHTML() : ''}
        <div class="action-row"><button class="btn primary" data-action="career-next-season">Start ${C.season + 1} season <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div>${X() ? X().awardsButton() : ''}`;
    } else {
      const ev = st.type === 'open' ? null : eventCfg(st, st.type === 'lcq' ? homeReg() : undefined);
      const inIt = st.type === 'open' ? true : ev.cfg.teams.includes(C.user);
      const title = eventTitle(st, reg);
      next = `<p><b>${esc(title)}</b> · ${fmtDesc(st)}.</p>
        ${st.type === 'lcq' ? `<p class="help">${inIt ? 'You missed the direct Worlds places. Win this knockout to take your region\'s last spot at Worlds.' : 'Your club is not in it: the clubs just below the direct Worlds places play for the last spot. You can simulate it and follow the results.'}</p>` : st.type === 'open' ? '<p class="help">The top 12 in your region\'s points go straight in; teams ranked 13th–28th play a knockout qualifier for the last four places.</p>' : inIt ? `<p class="help">You have qualified. Every other region's teams are in the field as well.</p>` : `<p class="help">You did not qualify for this event. You can still simulate it and follow the results.</p>`}
        <div class="action-row">
          ${activeEvent ? `<button class="btn primary" data-action="resume">Resume event <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button><button class="btn" data-action="career-sim-rest">Simulate the rest</button>` : `${inIt ? '<button class="btn primary" data-action="career-play"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> Play event</button>' : ''}<button class="btn ${inIt ? '' : 'primary'}" data-action="career-sim">Simulate event</button>`}
        </div>`;
    }
    const roster = me.roster.map((id) => C.players[id]);
    const salaries = roster.reduce((s, p) => s + p.salary, 0);
    const ui = api.state.ui;
    let tab = ui.ctab || 'central'; const view = ui.cview || 'calendar';
    if (viewer && (tab === 'squad' || tab === 'office' || tab === 'tactics')) tab = ui.ctab = 'central';
    if (tab === 'player' && !PA()) tab = ui.ctab = 'central';
    if (!rt && ['team', 'talents', 'league', 'cups', 'inbox', 'rlhist'].includes(tab)) tab = ui.ctab = 'central';
    if (tab === 'tactics' && !X()) tab = ui.ctab = 'central';
    if (tab === 'freestyle' && !FSX()) tab = ui.ctab = 'central';
    const hubKey = [tab, view, C.season, C.step, ui.cnews || 0].join('|'), enter = hubKey !== lastHubKey;
    const tabChanged = !lastHubKey || lastHubKey.split('|')[0] !== tab;
    lastHubKey = hubKey; lastPick = null;
    const newsList = C.news.slice(0, 60);
    // inbox: opening the news view marks everything read; the stories that were new keep a tag while you read
    if (tab === 'central' && view === 'news') { const u = unreadCount(); if (u) { ui.newsFresh = u; C.newsRead = C.newsN; save(); } } else ui.newsFresh = 0;
    const unread = unreadCount();
    const fresh = ui.newsFresh || 0;
    // ---- building blocks ----
    const ring = (val, max, label, txt, icon) => {
      const f = Math.max(0, Math.min(1, val / max)), r = 30, cir = 2 * Math.PI * r;
      const colr = f >= 0.66 ? '#1F8BFF' : f >= 0.4 ? 'rgba(255,255,255,0.85)' : '#F2542D';
      return `<div class="fc-ring"><svg viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="${r}" class="trk"/><circle cx="38" cy="38" r="${r}" class="val" style="stroke:${colr};--dash:${(cir * f).toFixed(1)}px;--cir:${cir.toFixed(1)}px;stroke-dasharray:${(cir * f).toFixed(1)} ${cir.toFixed(1)}"/></svg><span class="fc-ring-in" style="color:${colr}">${icon}</span><b>${txt}</b><small>${label}</small></div>`;
    };
    const tableHtml = `<div class="table-wrap"><table class="st"><thead><tr><th>#</th><th class="l">Team</th><th>OVR</th><th>Split 1</th><th>Split 2</th><th>Season</th></tr></thead><tbody>
      ${table.slice(0, 16).map((id, i) => { const tt = teamObj(id); return `<tr class="${isQ(id, i) ? 'q' : ''}${lcqSet.includes(id) ? ' lcq' : ''} ${id === C.user ? 'hl' : ''}"><td class="pos">${i + 1}</td><td class="l"><div class="tcell">${api.badge(tt, 'sm')}<span>${esc(tt.name)}</span></div></td><td>${tt.ovr}</td><td>${C.points[id].s1}</td><td>${C.points[id].s2}</td><td><b>${C.points[id].season}</b></td></tr>`; }).join('')}
      </tbody></table></div>`;
    const timelineHtml = `<div class="timeline">${SCH().map((s, i) => { const res = myEventStatus(s); const hth = hostTheme(s); return `<div class="tl ${i < C.step ? 'done' : i === C.step ? 'now' : ''} ${s.type}${hth ? ' host' : ''}" style="${hostVars(hth)}"><b>${s.short}</b><small>${i < C.step ? (res || (s.type === 'window' ? 'Closed' : '✓')) : i === C.step ? 'Now' : (s.type === 'major' || s.type === 'worlds' || s.type === 'sidew' || s.type === 'kickoff') ? (shownHost(s) ? esc(hostCity(s)) : 'Host TBD') : ''}</small></div>`; }).join('')}</div>`;
    const squadHtml = `<div class="leader-list">${roster.map((p, i) => `<div class="leader"><span class="rk">${i < 3 ? 'ST' : 'SUB'}</span><span class="who"><b>${p.flag || ''} ${esc(p.name)}</b><small>Age ${ageLabel(p)}${C.user && C.teams[C.user] && p.region && p.region !== C.teams[C.user].region ? ' · ' + esc(p.region) + ' player' : ''} · ${p.contract}y · ${money(p.salary)}/yr${p.stats.gp ? ' · ' + p.stats.g + 'G ' + p.stats.sv + 'Sv' : ''}</small></span><span class="val">${p.rating}</span></div>`).join('')}</div>`;
    const objHtml = C.objectives.map((o) => `<div class="kv"><span>${esc(o.t)}</span><span class="pill">${C.season}</span></div>`).join('');
    const trophyHtml = C.trophies.length ? C.trophies.slice().reverse().slice(0, 8).map((x) => `<div class="kv"><span>🏆 ${esc(x.title)}</span></div>`).join('') : '<p class="muted" style="font-size:13px">No trophies yet.</p>';
    const newsCats = X() ? `<div class="seg nk-cats" role="tablist" aria-label="News categories">${X().newsCats().map(([k, l]) => `<button class="${(ui.newsCat || 'all') === k ? 'active' : ''}" data-action="x-newscat" data-v="${k}">${esc(l)}</button>`).join('')}</div>` : '';
    const newsHtml = `<div class="pulse">${newsCats}${newsList.map((n, i) => !X() || X().newsIn(n.kind, ui.newsCat) ?  `<div class="story ${n.kind === 'trophy' ? 'win' : n.kind === 'transfer' ? 'upset' : ''}${i < fresh ? ' fresh' : ''}"><small>${i < fresh ? '<span class="new-tag">New</span>' : ''}${X() ? `<span class="nk nk-${esc(n.kind)}">${esc(X().kindLabel(n.kind))}</span>` : ''}${esc(n.when)}</small>${n.html}</div>` : '').join('') || '<p class="muted">No stories in this category yet.</p>'}</div>`;
    const past = C.history.filter((h) => !h.viewer), historyHtml = viewer ? '' : past.length ? `<div class="table-wrap"><table class="st"><thead><tr><th class="l">Season</th><th>Points</th><th>Region</th><th>Best Open</th><th>Majors</th><th>Worlds</th><th class="l">World champion</th><th class="l">1v1 / 2v2 champions</th><th class="l">Nations Cup / FIFAe</th><th class="l">Objectives</th></tr></thead><tbody>
      ${past.map((h) => `<tr><td class="l">${h.season}${boomMark(h.season)}</td><td>${h.points}</td><td>${E.ordinal(h.regRank)}</td><td>${h.bestOpen}</td><td>${h.majors}/2</td><td>${esc(h.worlds)}</td><td class="l">${esc(h.champion)}</td><td class="l">${esc(h.d1 || '—')} / ${esc(h.d2 || '—')}</td><td class="l">${esc(h.enc || '—')} / ${esc(h.fifae || '—')}</td><td class="l">${h.objectives.map((o) => (o.ok ? '✓ ' : '✗ ') + esc(o.t)).join(' · ')}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted" style="font-size:13px">Your finished seasons will appear here.</p>';
    // ---- feature panel (news carousel) ----
    const slides = buildSlides(st, me, t, reg, newsList);
    const ni = Math.min(slides.length - 1, Math.max(0, ui.cnews || 0));
    const story = slides[ni];
    const art = story ? slideArt(story, t) : { tc: t.color, cls: '', html: api.badge(t, 'xl') };
    const nS = slides.length;
    const feature = `<div class="fc-feature ${art.cls}" style="--tc:${art.tc || t.color || 'var(--azure)'};${(C.teams[C.user] || {}).color2 ? '--tc2:' + C.teams[C.user].color2 + ';' : ''}${art.vars || ''}">
        <div class="fc-feature-art" ${story ? `key="${ni}"` : ''}>${art.html}<span class="fc-feature-season">RLCS ${C.season}</span></div>
        ${story ? `<div class="fc-headline"><span class="fc-tag">${esc(story.tag)}</span><p>${story.html}</p></div>` : ''}
        <div class="fc-feature-foot"><button class="fc-link" data-action="career-view" data-v="news">Go to News</button>
          <span class="fc-dots">${nS > 1 ? `<button class="fc-arrow" data-action="career-news" data-v="${(ni - 1 + nS) % nS}" aria-label="Previous slide">‹</button>` : ''}${slides.map((_, k) => `<button class="fc-dot ${k === ni ? 'on' : ''}" data-action="career-news" data-v="${k}" aria-label="Slide ${k + 1}"></button>`).join('')}${nS > 1 ? `<button class="fc-arrow" data-action="career-news" data-v="${(ni + 1) % nS}" aria-label="Next slide">›</button>` : ''}</span></div>
      </div>`;
    const VIEWS = [['calendar', 'Calendar', C.date ? fmtDate(C.date) : 'Season'], ['standings', 'Standings', api.regions[reg]], ['schedule', 'Season schedule', 'RLCS ' + C.season], viewer ? ['objectives', 'Power rankings', 'Top 16 worldwide'] : ['objectives', 'Objectives', C.objectives.length + (C.objectives.length === 1 ? ' goal' : ' goals')], ['news', 'News', newsList.length + (newsList.length === 1 ? ' story' : ' stories')], ['social', 'Social', X() ? ((C.x.social || []).length + ' posts') : '']].filter(([k]) => k !== 'social' || X());
    const mainView = view === 'standings' ? `<div class="fc-panel-body"><h3 class="fc-h">${esc(api.regions[reg])} standings</h3><p class="help">${st.type === 'lcq' ? `Season points · the top ${slots} are qualified for Worlds; the ${lcqSet.length} clubs marked LCQ play the Last Chance Qualifier for the last place` : st.type === 'worlds' || st.type === 'review' ? 'Season points · top ' + slots + ' reach Worlds' : 'Split ' + splitKey.slice(1) + ' points · top ' + slots + ' reach the Major'}</p>${tableHtml}</div>`
      : view === 'schedule' ? `<div class="fc-panel-body"><h3 class="fc-h">Season ${C.season}</h3>${timelineHtml}</div>`
      : view === 'objectives' && viewer ? `<div class="fc-panel-body"><h3 class="fc-h">Power rankings</h3><p class="help">The 16 strongest teams in the world by team rating, with this season's circuit points.</p>${powerHtml()}</div>`
      : view === 'objectives' ? `<div class="fc-panel-body"><h3 class="fc-h">Board objectives</h3>${objHtml}<h3 class="fc-h" style="margin-top:18px">Trophy cabinet <span class="pill gold">${C.trophies.length}</span></h3>${trophyHtml}</div>`
      : view === 'calendar' ? calendarHTML()
      : view === 'news' ? `<div class="fc-panel-body"><h3 class="fc-h">News</h3>${newsHtml}</div>`
      : view === 'social' && X() ? X().socialHTML()
      : feature;
    // ---- next-up side card (all the season actions live here) ----
    const sideCard = `<aside class="fc-side">
        <div class="fc-side-head"><h2>${esc(st.name)}</h2><small>RLCS ${C.season}${hostCity(st) ? ' · ' + esc(hostCity(st)) + (HOST_PAL[hostCity(st)] ? ', ' + esc(HOST_PAL[hostCity(st)][0]) : '') : ''} · step ${C.step + 1} of ${SCH().length}</small></div>
        <div class="fc-side-row"><span class="fc-day">${C.step + 1}</span><span><small>${esc(st.type === 'window' ? 'Transfer window' : st.type === 'review' ? 'Season review' : st.type === 'open' ? 'Regional Open' : st.type === 'lcq' ? 'Last chance for Worlds' : st.type === 'major' ? 'Major' : st.type === 'kickoff' ? 'Season opener' : st.type === 'ewc' ? 'Club event · not RLCS' : st.type === 'nation' ? 'Off-season · national teams' : st.type === 'cup' ? 'Off-season · club cups' : st.type === 'show' ? 'Feer · 1v1 show event' : st.type === 'side' ? (st.mode === 1 ? '1v1' : '2v2') + ' Championship' : st.type === 'sidew' ? 'Worlds week' : 'World Championship')}</small><b>${esc(st.short || st.name)}</b></span><span class="fc-ico" aria-hidden="true">${st.type === 'window' ? '⇄' : st.type === 'review' ? '★' : '🏆'}</span></div>
        <div class="fc-side-mid"><small>${P() ? esc(P().name()) + ' · ' + (C.players[C.pro.pid].team ? esc(C.teams[C.players[C.pro.pid].team].name) : 'free agent') + ' · ' + esc(api.regions[reg]) : rt ? esc(rt.me().name) + ' · ' + esc(rt.ev().n) : viewer ? 'Neutral viewer · home region ' + esc(api.regions[reg]) : esc(t.name) + ' · ' + regionRankLabel() + ' in ' + esc(api.regions[reg])}</small>
          <div class="fc-rings">${P() ? (() => { const pp = C.players[C.pro.pid]; return ring(pp.rating - 60, 39, 'Your rating', `<span data-count="${pp.rating}">${pp.rating}</span>`, '◆') + ring(C.pro.morale, 100, 'Morale', `<span data-count="${C.pro.morale}">${C.pro.morale}</span>`, '☺'); })() : viewer ? (() => { const n88 = Object.values(C.players).filter((p) => p.team && p.rating >= 88).length, base = (C.base || talentBase()).n88; return ring(t.ovr - 60, 40, 'Region leader', `<span data-count="${t.ovr}">${t.ovr}</span>`, '◆') + ring(n88, Math.round(base * 1.5), 'Stars 88+', `<span data-count="${n88}">${n88}</span>`, '★'); })() : ring(t.ovr - 60, 40, 'Team rating', `<span data-count="${t.ovr}">${t.ovr}</span>`, '◆')}${viewer ? '' : ring(C.board, 100, 'Board', `<span data-count="${C.board}" data-suf="%">${C.board}%</span>`, '☺')}${ring(C.step + 1, SCH().length, 'Season', (C.step + 1) + '/' + SCH().length, '▶')}</div></div>
        <div class="fc-next">${calNextHTML()}${P() ? P().nextHTML() : ''}${next}${clubActionsHTML()}${forecastHTML()}${ffHtml(activeEvent)}${C.step === 0 && sceneEntries(C.season).length ? `<button class="fc-intro" data-action="career-scene">${global.RLIcon ? global.RLIcon('play') : ''} Who joined and who left</button>` : ''}${drawNow() ? `<button class="fc-intro" data-action="career-draw">${global.RLIcon ? global.RLIcon('play') : ''} Watch the ${esc(drawsFor()[drawNow()].name)} host draw</button>` : ''}${(st.type === 'major' || st.type === 'kickoff' || st.type === 'ewc' || st.type === 'worlds' || st.type === 'sidew') && window.RLCutscene ? `<button class="fc-intro" data-action="career-intro"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> Watch the ${esc(st.type === 'major' ? majorCity(st) : st.type === 'kickoff' ? 'Kick-Off' : st.type === 'ewc' ? 'Esports World Cup' : worldsCity() + ' Worlds Week')} intro</button>` : ''}</div>
      </aside>`;
    const tiles = `<nav class="fc-tiles" aria-label="Career hub">${VIEWS.map(([k, l, sub]) => `<button class="fc-tile ${k === view && tab === 'season' ? 'on' : ''}" data-action="career-view" data-v="${k}"><b>${l}</b><small>${esc(sub)}</small><span class="fc-tile-ico" aria-hidden="true">${{ calendar: '<svg class="ic ic-calendar" aria-hidden="true"><use href="#i-calendar"></use></svg>', next: '<svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg>', standings: '<svg class="ic ic-list" aria-hidden="true"><use href="#i-list"></use></svg>', schedule: '<svg class="ic ic-calendar" aria-hidden="true"><use href="#i-calendar"></use></svg>', objectives: '<svg class="ic ic-goal" aria-hidden="true"><use href="#i-goal"></use></svg>', news: '<svg class="ic ic-news" aria-hidden="true"><use href="#i-news"></use></svg>', social: '<svg class="ic ic-hash" aria-hidden="true"><use href="#i-hash"></use></svg>' }[k]}</span></button>`).join('')}</nav>`;
    // ---- tabs ----
    const TABS = [['central', 'Central']].concat(rt ? [['team', 'My team'], ['transfers', 'Market'], ['talents', 'Talents'], ['league', 'League'], ['cups', 'Tournaments'], ['history', 'History']] : [['season', 'Season']], PA() ? [['player', 'Player']] : [], rt ? [] : [['squad', 'Squad'], ['tactics', 'Tactics'], ['transfers', 'Transfers'], ['teams', 'Teams'], ['freestyle', 'Freestyle'], ['office', 'Office'], ['history', 'History']]).filter(([k]) => (!viewer || !['squad', 'office', 'tactics'].includes(k)) && (k !== 'tactics' || X()));
    let body;
    const avgAge = roster.length ? (roster.reduce((x, p) => x + p.age, 0) / roster.length).toFixed(1) : '—';
    const fin = C.seasonFin || { prize: 0, sponsor: 0, salaries: 0, transfers: 0 };
    if (tab === 'squad') {
      const cards = roster.map((p, i) => { const ph = photoOf(p); return `<button class="sq-card" data-action="th-pick" data-v="squad" data-id="${p.id}" title="Open ${esc(p.name)} in the transfer hub">
          <span class="sq-photo" style="--tc:${t.color || 'var(--azure)'}${(C.teams[C.user] || {}).color2 ? ';--tc2:' + C.teams[C.user].color2 : ''}">${ph ? `<img src="${esc(ph)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span class="sq-ini">${esc(initialsOf(p.name))}</span><span class="sq-ovr">${p.rating}</span><span class="sq-role">${i < 3 ? 'Starter' : 'Sub'}</span></span>
          <span class="sq-info"><b>${esc(p.name)}</b><small>${p.flag || ''} ${esc(p.country || '')} · Age ${ageLabel(p)}</small>
          ${global.RLModeChips ? global.RLModeChips(p) : ''}
          <span class="sq-form">${formChip(p)}${seasonTrend(p)}</span><span class="pst-tag">${global.RLStats.styleName(p)}</span>
          <span class="sq-line"><span><i>GP</i>${p.stats.gp}</span><span><i>G</i>${p.stats.g}</span><span><i>A</i>${p.stats.a}</span><span><i>Sv</i>${p.stats.sv}</span></span>
          <span class="sq-contract">${p.contract}y · ${money(p.salary)}/yr · pot. ~${p.pot}</span></span></button>`; }).join('');
      const slots = Array.from({ length: Math.max(0, 4 - roster.length) }, (_, k) => `<button class="sq-card sq-empty" data-action="th-tab" data-v="${C.fa.length ? 'fa' : 'scout'}"><span class="sq-plus" aria-hidden="true">+</span><b>${roster.length + k < 3 ? 'Starter needed' : 'Open sub slot'}</b><small>Find a player in the transfer hub</small></button>`).join('');
      const contracts = roster.slice().sort((x, y) => x.contract - y.contract).map((p) => `<tr><td class="l"><div class="tcell">${avatar(p, 'sm')}<span>${esc(p.name)}</span></div></td><td><b>${p.rating}</b>${formDot(p)}</td><td>${E.modeRating(p, 2)}</td><td>${E.modeRating(p, 1)}</td><td>${p.contract}y</td><td>${money(p.salary)}</td><td>${money(valueFor(p))}</td><td>${p.contract <= 1 ? '<span class="pill warn">Expiring</span>' : '<span class="muted">—</span>'}</td></tr>`).join('');
      const leaders = [['Goals', 'g'], ['Assists', 'a'], ['Saves', 'sv'], ['Games', 'gp']].map(([l, k]) => { const best = roster.slice().sort((x, y) => y.stats[k] - x.stats[k])[0]; return best ? `<div><small>${l}</small><b>${best.stats[k] || '—'}</b><span>${best.stats[k] ? esc(best.name) : 'No games yet'}</span></div>` : ''; }).join('');
      const acIds = (C.academy && C.academy[C.user]) || [], lvl = C.acLevel || 1, canMove = isWindow() || st.type === 'review';
      const acCards = acIds.map((pid) => C.players[pid]).filter(Boolean).sort((a, b) => b.pot - a.pot).map((p) => { const pr = potRange(p), f = clamp((p.rating - 50) / Math.max(1, p.pot - 50), 0, 1);
        return `<div class="ac-card${p.wonder ? ' wonder' : ''}">${avatar(p)}<div class="ac-info"><b>${p.flag || ''} ${esc(p.name)}${p.wonder ? ' <span class="tag-hot">Wonderkid</span>' : ''}</b><small>Age ${p.age} · joined ${p.intake || C.season}${p.age >= 18 ? ' · <span class="ac-due">' + (p.age >= 19 ? 'leaves at season end' : 'ready to step up') + '</span>' : ''}</small>
          <div class="ac-bar" title="Rating ${p.rating} of potential ${pr}"><i style="width:${Math.round(f * 100)}%"></i></div></div>
          <div class="ac-nums"><span><b>${p.rating}</b><small>3v3</small></span><span class="ac-m"><b>${E.modeRating(p, 2)}</b><small>2v2</small></span><span class="ac-m"><b>${E.modeRating(p, 1)}</b><small>1v1</small></span><span><b>${pr}</b><small>Pot.</small></span></div>
          <div class="ac-acts"><button class="btn sm primary" data-action="career-ac-promote" data-id="${p.id}" ${roster.length < 4 && canMove ? '' : 'disabled'} title="${roster.length >= 4 ? 'Your roster is full' : canMove ? 'Sign a pro contract' : 'Promote during a transfer window'}">Promote</button><button class="btn sm" data-action="career-ac-release" data-id="${p.id}">Release</button></div></div>`; }).join('');
      const acEmpty = Array.from({ length: Math.max(0, acCap(C.user) - acIds.length) }, () => '<div class="ac-card ac-empty"><span class="ac-plus" aria-hidden="true">+</span><div class="ac-info"><b>Open place</b><small>Filled by the next intake at the end of the season</small></div></div>').join('');
      const upCost = lvl < 5 ? AC_COST[lvl + 1] : 0;
      const academyHtml = `<section class="fc-panel"><div class="fc-panel-body">
          <div class="sq-head"><h3 class="fc-h">Youth academy</h3><span class="sq-meta">Level ${lvl} of 5 · ${acIds.length}/${acCap(C.user)} prospects · upkeep ${money(lvl * AC_UPKEEP)}/season</span>
            ${lvl < 5 ? `<button class="btn" data-action="career-ac-upgrade" ${me.budget >= upCost ? '' : 'disabled'}>Upgrade to level ${lvl + 1} · ${money(upCost)}</button>` : '<span class="pill gold">Top academy</span>'}</div>
          <span class="ac-levels" aria-hidden="true">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= lvl ? 'f' : ''}"></i>`).join('')}</span>
          <p class="help">Prospects join at 15–16, develop faster than other players and can be promoted to your roster during a transfer window. Anyone still in the academy at 19 leaves. A higher level means more places, faster growth, better wonderkid odds and sharper scouting of potential.</p>
          <div class="ac-grid">${acCards}${acEmpty}</div></div></section>`;
      body = `<section class="fc-panel"><div class="fc-panel-body">
          ${(() => { if (roster.length < 2) return ''; const by = (n) => roster.slice().sort((a, b) => E.modeRating(b, n) - E.modeRating(a, n)); const d = by(2).slice(0, 2), o = [by(1)[0], soloOf(C.user)].filter(Boolean).sort((a, b) => E.modeRating(b, 1) - E.modeRating(a, 1))[0]; return `<div class="sq-modes"><span class="sq-mode m3"><i>3v3</i><b>${t.ovr}</b><small>Team rating</small></span><span class="sq-mode m2"><i>2v2</i><b>${Math.round((E.modeRating(d[0], 2) + E.modeRating(d[1], 2)) / 2)}</b><small>Best duo · ${esc(d[0].name)} &amp; ${esc(d[1].name)}</small></span><span class="sq-mode m1"><i>1v1</i><b>${E.modeRating(o, 1)}</b><small>Best 1v1 · ${esc(o.name)}${o.solo ? ' (specialist)' : ''}</small></span></div>`; })()}
          ${(() => { const so = soloOf(C.user); return `<div class="sq-solo">${so ? `${avatar(so, 'sm')}<span><small>1v1 specialist</small><b>${so.flag || ''} ${esc(so.name)} · 1v1 ${E.modeRating(so, 1)}${formDot(so)}</b><em>${so.contract}y · ${money(so.salary)}/yr · plays only the 1v1 events</em></span><button class="btn sm" data-action="th-tab" data-v="solo">Manage</button>` : `<span><small>1v1 specialist</small><b>None signed</b><em>Sign a 1v1-only player to enter the 1v1 events alongside your 3v3 roster.</em></span><button class="btn sm" data-action="th-tab" data-v="solo">Browse specialists</button>`}</div>`; })()}
          ${(() => { if (!FSX() || !C.fs) return ''; const f = fsOf(C.user); return `<div class="sq-solo">${f ? `${avatar(f, 'sm')}<span><small>Freestyler</small><b>${f.flag || ''} ${esc(f.name)} · mechanics ${f.rating}</b><em>${f.contract}y · ${money(f.salary)}/yr · plays only the freestyle tour</em></span><button class="btn sm" data-action="career-tab" data-v="freestyle">Freestyle tour</button>` : '<span><small>Freestyler</small><b>None signed</b><em>Sign one to enter the freestyle tour, where only the best goal counts.</em></span><button class="btn sm" data-action="th-tab" data-v="free">Browse freestylers</button>'}</div>`; })()}
          ${(() => { const reg = t.region; if (!SIDE_REGIONS.includes(reg)) return ''; const ours = (x) => x.team === C.user || x.soloClub === C.user, pr = duoPairs(reg).filter(([a, b]) => ours(a) || ours(b));
            const line = (a, b) => { const other = [a, b].find((x) => !ours(x)), oc = other && C.teams[other.team || other.soloClub]; return `<span class="sq-duo-p"><b>${esc(a.name)} &amp; ${esc(b.name)}</b> <small>2v2 ${Math.round((E.modeRating(a, 2) + E.modeRating(b, 2)) / 2)}${other ? ' · with ' + (oc ? esc(oc.name) + (other.solo ? ' (1v1 specialist)' : '') : 'an unsigned 1v1 specialist') : ' · club duo'}${C.duoPick && (C.duoPick[a.id] === b.id || C.duoPick[b.id] === a.id) ? ' · your pick' : ''}</small></span>`; };
            return `<div class="sq-solo sq-duo"><span><small>2v2 duos this season</small>${pr.length ? pr.map(([a, b]) => line(a, b)).join('') : '<b>None</b>'}<em>Players team up with the best partner in ${esc(reg)}, from any club. Choose your own partners if you like.</em></span><button class="btn sm" data-action="career-duo">Choose partners</button></div>`; })()}
          <div class="sq-head"><h3 class="fc-h">Squad · OVR ${t.ovr}</h3>${window.RLDecals ? '<button type="button" class="btn sm" data-action="decals">Car decals</button>' : ''}<span class="sq-meta">Plays in ${esc(t.region)}${ruleRegion(C.user) !== t.region ? ` <b class="sq-move">→ ${esc(ruleRegion(C.user))} when the window closes</b>` : ''} · Average age ${avgAge} · wage bill ${money(salaries)}/season · ${roster.length}/4 players</span><button class="btn primary" data-action="th-tab" data-v="squad">Manage in transfer hub <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div>
          <div class="sq-cards">${cards}${slots}</div></div></section>
        ${academyHtml}
        <div class="fc-grid2"><section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Contracts</h3>
            <div class="table-wrap"><table class="st"><thead><tr><th class="l">Player</th><th>3v3</th><th>2v2</th><th>1v1</th><th>Left</th><th>Salary</th><th>Value</th><th></th></tr></thead><tbody>${contracts}</tbody></table></div></div></section>
          <section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Season leaders</h3><div class="fc-stats sq-leaders">${leaders}</div>
            <h3 class="fc-h" style="margin-top:18px">Trophy cabinet <span class="pill gold">${C.trophies.length}</span></h3>${trophyHtml}</div></section></div>`;
    } else if (tab === 'tactics') body = X().tacticsHTML();
    else if (tab === 'player' && PA()) body = PA().playerHTML();
    else if (tab === 'team') body = rt.teamHTML();
    else if (tab === 'talents') body = rt.talentsHTML();
    else if (tab === 'league') body = rt.leagueHTML();
    else if (tab === 'cups') body = rt.cupsHTML();
    else if (tab === 'inbox') { const u = unreadCount(); C.newsRead = C.newsN; if (u) save(); body = rt.inboxHTML(u); }
    else if (tab === 'history' && rt) body = rt.historyHTML();
    else if (tab === 'rlhist') body = viewerHistory() + rollHTML();
    else if (tab === 'transfers' && rt && !ui.nrRl) body = rt.marketHTML();
    else if (tab === 'transfers') body = transferHub(st, me, roster, salaries);
    else if (tab === 'teams') { const pw = X() && ui.tmTab === 'power'; body = (X() ? `<div class="fz-tabs of-tabs" role="tablist">${[['teams', 'Teams'], ['power', 'Regional power']].map(([k, n]) => `<button type="button" role="tab" aria-selected="${(k === 'power') === !!pw}" class="${(k === 'power') === !!pw ? 'on' : ''}" data-action="career-tm-tab" data-v="${k}">${n}</button>`).join('')}</div>` : '') + (pw ? X().powerHTML() : teamsPage(reg)); }
    else if (tab === 'freestyle' && FSX()) body = freestyleHTML();
    else if (tab === 'office') {
      const evRows = SCH().filter((x) => x.type === 'open' || x.type === 'lcq' || x.type === 'kickoff' || x.type === 'major' || x.type === 'ewc' || x.type === 'worlds' || x.type === 'nation' || x.type === 'cup').map((x) => { const i = SCH().indexOf(x); const res = myEventStatus(x); const where = x.type === 'open' || x.type === 'lcq' ? api.regions[reg] : x.type === 'cup' ? (cupHome() || {}).name : hostCity(x); const th = hostTheme(x); return `<tr class="${i === C.step ? 'hl' : ''}"><td class="l"><span class="of-dot" style="background:${th ? th.a : 'var(--line-strong)'}"></span>${esc(x.name)}</td><td class="l muted">${esc(where || '')}</td><td>${res ? esc(res) : i === C.step ? '<b>Next</b>' : i < C.step ? '—' : '<span class="muted">Upcoming</span>'}</td></tr>`; }).join('');
      const mood = C.board >= 75 ? 'The board is delighted with the direction of the club.' : C.board >= 60 ? 'The board is happy. Keep hitting the season objectives.' : C.board >= 40 ? 'The board is getting nervous. Results need to improve.' : 'The board is close to losing patience. Your job is at risk.';
      const OT = [['board', 'Board'], ['club', 'Club'], ['money', 'Money'], ['rivals', 'Rivals'], ['you', 'Manager']], ot = OT.some((x) => x[0] === ui.ofTab) ? ui.ofTab : 'board', lv = X() && X().mgrLine ? X().mgrLine() : null;
      const line = `<div class="of-line">${[['board', 'Board', C.board + '%', C.board >= 60 ? 'g' : C.board >= 40 ? 'm' : 'l'], ['money', 'Budget', money(me.budget), ''], ['rivals', 'Region rank', regionRankLabel(), ''], lv ? ['you', lv[0], lv[1], ''] : ['you', 'Trophies', C.trophies.length, '']].map(([k, l, v, c]) => `<button type="button" data-action="career-of" data-v="${k}"><small>${esc(l)}</small><b class="${c}">${v}</b></button>`).join('')}</div><div class="fz-tabs of-tabs" role="tablist">${OT.map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === ot}" class="${k === ot ? 'on' : ''}" data-action="career-of" data-v="${k}">${n}</button>`).join('')}</div>`;
      const oClub = `<section class="fc-panel of-logo"><div class="fc-panel-body"><div class="of-logo-row">${api.badge(teamObj(C.user), 'xl')}${shirt(me, me.kit, me.color, me.color2 || '#f8fafc', (me.tag || '').slice(0, 4), 'of-kit')}<div><h3 class="fc-h">${esc(me.name)} <small class="muted">${esc(me.tag || '')}</small></h3>${me.details && (me.details.nick || me.details.motto || me.details.arena) ? `<p class="of-det">${me.details.nick ? `<b>“${esc(me.details.nick)}”</b>` : ''}${me.details.motto ? `<i>${esc(me.details.motto)}</i>` : ''}${me.details.arena ? `<span>🏟️ ${esc(me.details.arena)}</span>` : ''}</p>` : ''}<p class="help">${(me.formerly || []).length ? 'Formerly ' + me.formerly.slice(-3).reverse().map(esc).join(', ') + '. ' : ''}${me.logoCustom ? 'Your club uses a custom logo.' : 'Give the club a new look: rename it, design a logo, change its colour or upload your own image.'}</p><p class="help of-reg">Plays in <b>${esc(api.regions[me.region])}</b>${ruleRegion(C.user) !== me.region ? ` · the 2/3 rule moves you to <b>${esc(api.regions[ruleRegion(C.user)])}</b> when the window closes` : ''}${C.userMove ? ' · ' + regionPlanLine() : ''}</p></div><div class="of-logo-btns"><button class="btn" data-action="career-details">${global.RLIcon ? global.RLIcon('hash') : ''} Club details</button><button class="btn" data-action="career-region">${global.RLIcon ? global.RLIcon('swap') : ''} Change region</button><button class="btn" data-action="career-rename">${global.RLIcon ? global.RLIcon('edit') : ''} Rename club</button><button class="btn" data-action="career-colours"><span class="co-dot" style="--tc:${me.color || '#3b82f6'};--tc2:${me.color2 || me.color || '#3b82f6'}" aria-hidden="true"></span> Club colours</button><button class="btn" data-action="career-editlogo">${global.RLIcon ? global.RLIcon('star') : ''} Edit logo</button></div></div></div></section>`;
      const oMoney = `<div class="fc-grid2"><section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Finances</h3>
          <div class="fc-stats"><div><small>Fans</small><b>${fmtFans(fansOf(C.user))}</b></div><div><small>Budget</small><b data-count="${me.budget}" data-fmt="money">${money(me.budget)}</b></div><div><small>Salaries / season</small><b data-count="${salaries}" data-fmt="money">${money(salaries)}</b></div>
          <div><small>Prize money this season</small><b>${money(fin.prize || 0)}</b></div><div><small>Spent on transfers</small><b>${money(fin.transfers || 0)}</b></div>
          <div><small>Circuit points</small><b data-count="${C.points[C.user].season}">${C.points[C.user].season}</b><small>Split 1: ${C.points[C.user].s1} · Split 2: ${C.points[C.user].s2}</small></div><div><small>Region rank</small><b>${regionRankLabel()}</b><small>${esc(api.regions[reg])}</small></div>
          <div class="of-org"><small>Organisation size</small><b>${esc(tierName(tierOf(C.user)))}</b><small>Sponsorship ~${money(Math.round(TIERS[tierOf(C.user)].sponsor * diff().sponsor / 1000) * 1000)} a season · the org keeps ${Math.round(diff().prize * 100)}% of prize money · ${(C.rep || 0) > 0 && (C.rep || 0) < diff().growNeed ? 'one more strong season to grow' : (C.rep || 0) < 0 ? 'another poor season and sponsors pull back' : (diff().growNeed === 1 ? 'a strong season grows the club' : 'two strong seasons in a row grow the club')}</small><span class="of-tiers" aria-hidden="true">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= tierOf(C.user) ? 'f' : ''}"></i>`).join('')}</span></div></div></div></section>
        ${trendsHTML()}</div>${facilitiesHTML()}`;
      const oBoard = `<div class="fc-grid2"><section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Board</h3>
          <div class="of-board"><div class="of-meter"><b>${C.board}%</b><small>Confidence</small><div class="progress"><i style="width:${C.board}%"></i></div></div><p>${mood}</p></div>
          <div class="tile-kicker" style="margin-top:14px">Season objectives</div>${objHtml}
          <div class="tile-kicker" style="margin-top:14px">Difficulty</div><div class="seg of-diff" role="radiogroup" aria-label="Difficulty">${Object.entries(DIFF).map(([k, d]) => `<button role="radio" aria-checked="${d === diff()}" class="${d === diff() ? 'active' : ''}" data-action="career-setdiff" data-v="${k}">${d.name}</button>`).join('')}</div><p class="help">${esc(diff().blurb)}</p></div></section>
        <section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Season ${C.season} results</h3>
          <div class="table-wrap"><table class="st of-res"><thead><tr><th class="l">Event</th><th class="l">Where</th><th>Your result</th></tr></thead><tbody>${evRows}</tbody></table></div></div></section></div>`;
      const ex = officeExtras(), oYou = `${X() ? X().managerHTML() : ''}<section class="fc-panel"><div class="fc-panel-body of-end"><div><h3 class="fc-h">End career</h3><p class="help">Stops this career for good. You are asked again before anything happens.</p></div><button class="btn danger" data-action="career-quit">End career</button></div></section>`;
      body = `<div class="of">${line}${{ board: oBoard, club: oClub + ex.history, money: oMoney, rivals: ex.rivalry, you: oYou }[ot]}</div>`;
    } else if (tab === 'history' && viewer) { body = viewerHistory() + boomsHTML() + rollHTML() + (X() ? X().historyExtras() : '');
    } else if (tab === 'history') {
      const H = past;
      const bestW = H.map((h) => h.worlds).filter((w) => w && w !== 'DNQ');
      const rec = [['Seasons completed', H.length], ['Trophies', C.trophies.length], ['World Championships played', bestW.length], ['Best region finish', H.length ? E.ordinal(Math.min(...H.map((h) => h.regRank))) : '—'], ['Majors qualified', H.reduce((x, h) => x + (h.majors || 0), 0)], ['Objectives met', H.length ? H.reduce((x, h) => x + h.objectives.filter((o) => o.ok).length, 0) + '/' + H.reduce((x, h) => x + h.objectives.length, 0) : '—']];
      const cabinet = C.trophies.length ? `<div class="hi-cab">${C.trophies.slice().reverse().map((x) => `<div class="hi-trophy"><span aria-hidden="true">🏆</span><b>${esc(x.title)}</b><small>${x.season}</small></div>`).join('')}</div>` : '<p class="muted" style="font-size:13px">No trophies yet. Win an Open, a Major or Worlds to fill the cabinet.</p>';
      body = `<section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Career history</h3>${historyHtml}</div></section>
        <div class="fc-grid2"><section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Trophy cabinet <span class="pill gold">${C.trophies.length}</span></h3>${cabinet}</div></section>
          <section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Records</h3><div class="fc-stats">${rec.map(([l, v]) => `<div><small>${l}</small><b>${v}</b></div>`).join('')}</div></div></section></div>${boomsHTML()}${rollHTML()}${X() ? X().historyExtras() : ''}`;
    }
    else if (tab === 'central' && rt) body = rt.centralHTML(st);
    else if (tab === 'central') {
      const w = calWhat();
      const hub = `<div class="fc-hub"><div class="fc-hub-l">${w ? advanceStrip(w.what) : ''}<div class="fc-hub-row">${matchTile() || notifTile()}${standTile(reg, table, slots, seasonView ? 'season' : splitKey, lcqSet, wqSet)}</div></div><div class="fc-hub-r">${feature}</div></div>`;
      if ((!C.pred || C.pred.season !== C.season) && C.step <= 1) { makePredictions(); save(); }
      if (!V() && C.user && (!C.fanStart || C.fanStart.season !== C.season) && C.step <= 1) { C.fanStart = { season: C.season, n: fansOf(C.user) }; save(); }
      body = `${fsBanner()}${hub}${st.type === 'review' && boomOf(C.season) ? `<section class="fc-panel bm-p"><div class="fc-panel-body">${boomHTML(C.season)}</div></section>` : ''}${todoHTML()}${predHTML()}${tiles}`;
    }
    else if (tab === 'season') body = `${(() => { const w = calWhat(); return w ? `<div class="fc-season-adv">${advanceStrip(w.what)}</div>` : ''; })()}<div class="fc-central"><section class="fc-panel fc-main">${view === 'next' ? calendarHTML() : mainView}</section>${sideCard}</div>${tiles}`;
    if (rt && (tab === 'season' || tab === 'teams' || tab === 'rlhist' || (tab === 'transfers' && ui.nrRl))) body = rt.cornerHTML(tab) + body;
    app.innerHTML = `
      <div class="fc ${enter ? 'fc-enter' : ''} ${tabChanged ? 'fc-tabin' : ''}${hostTheme(st) ? ' fc-host' : ''}" style="${hostVars(hostTheme(st))}">
        <div class="fc-top">
          ${rt ? rt.chip() : viewer && PA() ? PA().chipHTML() : viewer ? `<button class="fc-club vw-club" data-action="nav" data-v="home" title="Main menu"><span class="vw-eye" aria-hidden="true"><svg class="ic ic-eye" aria-hidden="true"><use href="#i-eye"></use></svg></span><span class="fc-club-name">Neutral viewer</span><span class="vw-sub">${esc(reg)}</span></button>` : ''}<button class="fc-club${viewer ? ' hidden' : ''}" data-action="nav" data-v="home" title="Back to modes">${api.badge(t, 'sm')}<span class="fc-club-name">${esc(t.name)}</span><i class="fc-club-bar" style="--b:${C.board}%"></i><span class="fc-thumb ${C.board >= 60 ? 'good' : C.board >= 35 ? 'mid' : 'bad'}" aria-label="Board ${C.board}%">${C.board >= 60 ? '<svg class="ic ic-thumb-up" aria-hidden="true"><use href="#i-thumb-up"></use></svg>' : C.board >= 35 ? '<svg class="ic ic-hand" aria-hidden="true"><use href="#i-hand"></use></svg>' : '<svg class="ic ic-thumb-down" aria-hidden="true"><use href="#i-thumb-down"></use></svg>'}</span></button>
          <div class="fc-top-r${rt ? ' rt' : ''}"><button class="fc-chip" data-action="${rt ? 'career-tab' : 'career-view'}" data-v="${rt ? 'inbox' : 'news'}" aria-label="Inbox${unread ? ', ' + unread + ' unread' : ''}"><svg class="ic ic-mail" aria-hidden="true"><use href="#i-mail"></use></svg> Inbox${unread ? ` <i>${Math.min(99, unread)}</i>` : ''}</button><button class="fc-chip${rt ? ' hidden' : ''}" data-action="${viewer ? 'career-vmarket' : 'career-market'}"><svg class="ic ic-swap" aria-hidden="true"><use href="#i-swap"></use></svg> ${viewer ? 'Transfers' : 'Market'}</button><button class="fc-chip" data-action="career-replays" title="Watch this season's intros, host draws and ceremonies again"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> Replays</button><button class="fc-chip" data-action="career-saves" title="Career saves"><svg class="ic ic-save" aria-hidden="true"><use href="#i-save"></use></svg> Saves</button><button class="fc-chip" data-action="nav" data-v="home"><svg class="ic ic-left" aria-hidden="true"><use href="#i-left"></use></svg> Main menu</button>${viewer ? '<button class="fc-chip" data-action="career-quit" title="End this career"><svg class="ic ic-power" aria-hidden="true"><use href="#i-power"></use></svg> End</button>' : ''}</div>
        </div>
        <div class="fc-tabs" role="tablist" style="--tabs:${TABS.length}"><span class="fc-key" aria-hidden="true">Q</span>${TABS.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-action="career-tab" data-v="${k}"><span class="fc-tab-ico" aria-hidden="true">${{ freestyle: '<svg class="ic ic-medal" aria-hidden="true"><use href="#i-medal"></use></svg>', cups: '<svg class="ic ic-calendar" aria-hidden="true"><use href="#i-calendar"></use></svg>', team: '<svg class="ic ic-users" aria-hidden="true"><use href="#i-users"></use></svg>', talents: '<svg class="ic ic-star" aria-hidden="true"><use href="#i-star"></use></svg>', league: '<svg class="ic ic-trophy" aria-hidden="true"><use href="#i-trophy"></use></svg>', player: '<svg class="ic ic-person" aria-hidden="true"><use href="#i-person"></use></svg>', central: '<svg class="ic ic-home" aria-hidden="true"><use href="#i-home"></use></svg>', season: '<svg class="ic ic-calendar" aria-hidden="true"><use href="#i-calendar"></use></svg>', squad: '<svg class="ic ic-users" aria-hidden="true"><use href="#i-users"></use></svg>', tactics: '<svg class="ic ic-target" aria-hidden="true"><use href="#i-target"></use></svg>', transfers: '<svg class="ic ic-swap" aria-hidden="true"><use href="#i-swap"></use></svg>', teams: '<svg class="ic ic-grid" aria-hidden="true"><use href="#i-grid"></use></svg>', office: '<svg class="ic ic-office" aria-hidden="true"><use href="#i-office"></use></svg>', history: '<svg class="ic ic-star" aria-hidden="true"><use href="#i-star"></use></svg>' }[k]}</span><span class="fc-tab-l">${l}</span></button>`).join('')}<span class="fc-key" aria-hidden="true">E</span></div>
        ${body}
        <div class="fc-legend"><span><kbd>Q</kbd><kbd>E</kbd> Switch tabs</span>${rt ? '' : `<span><kbd>1</kbd>–<kbd>${X() ? 6 : 5}</kbd> Hub tiles</span>`}<span class="fc-legend-r">${rt ? esc(rt.ev().n) + ' · ' + esc(fmtDate(C.date || calRange(st)[0], true)) : esc(api.regions[reg]) + ' · ' + esc(st.name)}</span></div>
      </div>`;
    if (enter) countUp(app);
    if (rt && tab === 'transfers') rt.bindMarket(app);
    if (rt && tab === 'cups') rt.bindCups(app);
    const tq = app.querySelector('#thQ');
    if (tq) tq.addEventListener('input', () => { ui.thQ = tq.value; ui.thSel = null; const pos = tq.selectionStart; api.render(); const n = document.getElementById('thQ'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
    const mq = app.querySelector('#tmQ');
    if (mq) mq.addEventListener('input', () => { ui.tmQ = mq.value; const pos = mq.selectionStart; api.render(); const n = document.getElementById('tmQ'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
    const ms = app.querySelector('#tmSort');
    if (ms) ms.addEventListener('change', () => { ui.tmSort = ms.value; api.render(); });
    const ts = app.querySelector('#thSort');
    if (ts) ts.addEventListener('change', () => { ui.thSort = ts.value; ui.thSel = null; api.render(); });
    autoShows(); // intros, host draws and ceremonies that are due play on whichever career page you are on
    // the 1v1 and 2v2 Opens keep their branding but have no intro
  }
  /** National-team intro (js/births.js): the parade of flags, then the favourites or the two FIFAe groups. */
  function playNationIntro(st) {
    if (!window.RLNationsIntro || !C) return;
    const cfg = eventCfg(st).cfg;
    if (!cfg.size) return;
    const ev = NATION_EVENTS[st.key], th = hostTheme(st);
    const dutyIds = V() ? [] : userTeam().roster.map((pid) => C.players[pid]).filter((p) => p && nationPlayers(p.country || '').some((q) => q.id === p.id)).map((p) => 'c:~n:' + p.country);
    const nat = (id) => { const o = nationObj(id); return { flag: o.tag, name: o.name, ovr: o.ovr, players: o.players.map((p) => p.name), mine: dutyIds.includes(id) }; };
    const groups = st.key === 'fifae' ? [0, 1].map((g) => cfg.teams.slice(g * ev.groupSize, (g + 1) * ev.groupSize).map(nat)) : null;
    const prev = C.history && C.history[0] && C.history[0][st.key];
    const H = nationHost(st.key, C.season);
    window.RLNationsIntro.play({ kind: st.key, palette: th, city: H.city, country: H.nation, hostFlag: global.RL_DATA.flagFor(H.nation), kicker: `${ev.name} ${C.season} · ${H.city} · off-season`, title: ev.name, nations: cfg.teams.slice().sort((a, b) => ovr(b) - ovr(a)).map(nat), groups,
      holder: prev && prev !== '—' ? prev : null, note: V() ? `${cfg.teams.length} nations, three players each.` : dutyIds.length ? 'Your players on international duty are highlighted.' : 'None of your players were called up this time.' });
  }

  /** Intros, host draws, the season overview and the awards that are due, once each: on every career page, and on the
      event's own page (js/app.js calls this when it shows a career event). Nothing starts over another show or a dialog. */
  let showDue = 0;
  function autoShows() {
    if (RT()) return; // (the RLCS ceremonies stay in the RLCS: they can be played from its own tab)
    if (!C || !global.document) return;
    if (document.querySelector('.cut, .hdraw, .scov, .side-cer, .ni, #modalRoot .modal')) return; // something is already showing: try again on the next render
    if (Date.now() < showDue) return; // one is about to open (another render came in between)
    const st = step(); if (!st) return;
    const week = st.type === 'worlds' || st.type === 'sidew';
    const cutKey = C.season + '|' + (week ? 'week' : st.key);
    const autoI = api.state.settings.autoIntros !== false;
    const seen = (k) => (C.cutSeen || []).includes(k);
    const mark = (k) => { C.cutSeen = (C.cutSeen || []).concat(k).slice(-40); save(); };
    const replay = () => { showDue = 0; api.render(); }; // (the next one may follow at once)
    // the season's scene overview, at the very start of a season
    if (C.step === 0 && !seen('scene|' + C.season) && sceneEntries(C.season).length) { mark('scene|' + C.season); showDue = Date.now() + 460; setTimeout(() => playSceneOverview(C.season, replay), 350); return; }
    // the season's map rotation, right after it (still at the first event for whoever moved on quickly)
    if (C.step <= 1 && autoI && !seen('maps|' + C.season) && global.RLMapShow && api.mapLineup) { mark('maps|' + C.season); showDue = Date.now() + 460; setTimeout(() => playMaps(replay), 350); return; }
    // a host draw that has not been shown yet (also when a fast-forward lands on the event itself: the draw first, then its intro)
    const dn = Object.keys(drawsFor()).find((d) => C.step >= sIdx(drawsFor()[d].at) && C.step <= sIdx(drawsFor()[d].ev));
    if (dn && autoI && !seen('draw|' + C.season + '|' + dn)) { mark('draw|' + C.season + '|' + dn); showDue = Date.now() + 460; setTimeout(() => playHostDraw(dn, replay), 350); return; }
    if ((st.type === 'major' || st.type === 'kickoff' || st.type === 'ewc' || week) && global.RLCutscene && autoI && !seen(cutKey)) { mark(cutKey); showDue = Date.now() + 460; setTimeout(() => playMajorIntro(st), 350); return; }
    if (st.type === 'nation' && global.RLNationsIntro && autoI && !seen(cutKey) && eventCfg(st).cfg.size) { mark(cutKey); showDue = Date.now() + 460; setTimeout(() => playNationIntro(st), 350); return; }
    // the season's awards ceremony plays once when the review is reached
    if (st.type === 'review' && X() && X().hasAwards() && !X().awardsSeen() && autoI) { X().markAwards(); showDue = Date.now() + 460; setTimeout(() => X().openAwards(C.season), 450); }
    else if (st.type === 'review' && X() && X().hasAwards() && !autoI) X().markAwards();
  }
  /** This season's shows to watch again: the season overview, the host draws so far, the intros of every event whose
      host is known (played or upcoming) and the awards night once it has happened. */
  function openReplays() {
    if (!C) return;
    const rows = [];
    const row = (ic, t, sub, v, when) => rows.push(`<div class="rp-row"><span class="rp-ic" aria-hidden="true">${ic}</span><div class="rp-t"><b>${esc(t)}</b><small>${esc(sub)}${when ? ` · <em>${esc(when)}</em>` : ''}</small></div><button class="btn sm" data-action="career-rp" data-v="${esc(v)}"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg> Play</button></div>`);
    if (sceneEntries(C.season).length) row('🗺', 'Season overview', 'RLCS ' + C.season + ': who is where this season', 'scene');
    if (global.RLMapShow && api.mapLineup) row('🏟️', 'Map rotation', 'The maps of RLCS ' + C.season, 'maps');
    const D = drawsFor();
    Object.keys(D).forEach((d) => { if (C.step >= sIdx(D[d].at)) row('🎲', 'Host draw · ' + D[d].name.replace('Club Championship ', ''), 'How its host city was drawn', 'draw:' + d); });
    let weekDone = false;
    SCH().forEach((st, i) => {
      const t = st.type, week = t === 'worlds' || t === 'sidew';
      if (!(t === 'major' || t === 'kickoff' || t === 'ewc' || week || t === 'nation')) return;
      if (week) { if (weekDone) return; weekDone = true; }
      if (t === 'nation' ? i > C.step || !global.RLNationsIntro || !eventCfg(st).cfg.size : !shownHost(st)) return;
      const city = week ? worldsCity() : hostCity(st);
      const when = i < C.step ? 'played' : i === C.step ? 'now' : 'coming up';
      row(week ? '🏆' : t === 'nation' ? '🚩' : '🎬', (week ? 'Worlds Week' : eventTitle(st, homeReg())), week ? 'Intro' + (city ? ' · ' + city : '') : t === 'nation' ? 'Parade of flags' : 'Host city intro', 'intro:' + (week ? (SCH().find((x) => x.type === 'worlds') || st).key : st.key), when);
    });
    if (X() && X().hasAwards && X().hasAwards() && X().awardsSeen && X().awardsSeen()) row('🏅', 'Awards night', 'RLCS ' + C.season + ' season awards', 'awards');
    if (api.openSeasonTop && C.arch) row('🎯', 'Top 10 goals of the season', 'RLCS ' + C.season + (C.review ? '' : ' so far') + ' · the most difficult ones', 'seasontop');
    api.openModal(`${api.modalHead('Replays', 'This season’s intros, host draws and ceremonies, to watch again')}<div class="modal-body"><button class="rw-cta" type="button" data-action="career-rewatch"><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"></use></svg><span><b>Rewatch a series</b><small>Any match of the last three seasons, also the ones you simulated</small></span></button><div class="rp-list">${rows.length ? rows.join('') : '<p class="muted">Nothing to replay yet: intros and host draws appear here once they have played.</p>'}</div></div><div class="modal-foot"><button class="btn primary" data-action="close-modal">Close</button></div>`, { size: 'sm' });
  }
  function playMaps(after) { const L = C && api.mapLineup(C.season); if (!L) { if (after) after(); return; } global.RLMapShow.play(Object.assign(L, { go: `Continue ${global.RLIcon ? global.RLIcon('right') : ''}`, after })); }
  /** One event's host draw: a reel of candidate cities spinning down to the host, then the season's hosts so far. */
  function playHostDraw(slot, after) {
    if (!C || !drawsFor()[slot]) return;
    const H = seasonHosts(C.season), TH = window.RL_EVENT_THEMES || {}, D = drawsFor()[slot];
    const city = slot === 'ko' ? koCity() : H[slot];
    const country = (HOST_PAL[city] || [''])[0];
    const flagOf = (c) => (c ? global.RL_DATA.flagFor(c === 'United Kingdom' ? (city === 'Edinburgh' ? 'Scotland' : 'England') : c) || '' : '');
    const th = TH[hostKey(city)] || (slot === 'ko' ? TH.kickoff : slot === 'w' ? TH['career-worlds'] : null) || { a: '#2f6fec', b: '#0b1a44', c: '#ffffff' };
    const pool = slot === 'ko' ? KO_POOL : slot === 'w' ? WORLDS_CITIES : CITIES;
    const when = { ko: `Season opener · ${KO_VENUES[city] || city}`, m1: 'Split 1 Major · after Opens 1–3', m2: 'Split 2 Major · after Opens 4–6', w: 'Worlds Week · the season finale' }[C.sched && slot !== 'ko' && slot !== 'w' ? '' : slot] || (() => { const sp = +slot.slice(1), os = SCH().filter((x) => x.type === 'open' && x.split === sp); return 'Split ' + sp + ' Major' + (os.length ? ' · after ' + (os.length === 1 ? os[0].name : 'Opens ' + os[0].name.slice(5) + '–' + os[os.length - 1].name.slice(5)) : ''); })();
    // the season so far: hosts already drawn, this one, and those still to come
    const order = Object.keys(drawsFor());
    const chip = (d) => { const c = d === 'ko' ? koCity() : H[d], known = d !== slot && drawnSlot(d) && !(d === 'ko' && false);
      return `<span class="hd-chip${d === slot ? ' cur' : ''}${known ? ' known' : ''}"><small>${esc(drawsFor()[d].name.replace('Club Championship ', ''))}</small><b>${d === slot ? '<i class="hd-q">?</i><i class="hd-a">' + esc(c) + '</i>' : known ? esc(c) : 'To be drawn'}</b></span>`; };
    // the other candidates (the same ones when it is watched again), a mix of nearby and far away
    const info = (c) => { const v = HOST_PAL[c] || ['', '#2f6fec', '#0b1a44', '#ffffff'], t = TH[hostKey(c)]; return { city: c, country: v[0], flag: '', pal: t ? { a: t.a, b: t.b, c: t.c } : { a: v[1], b: v[2], c: v[3] } }; };
    const known = (c) => !global.RLCutscene.has || global.RLCutscene.has(c), key = (c) => { let h = 7; for (const ch of C.season + slot + c) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
    const others = pool.filter((c) => c !== city && known(c) && !Object.values(H).includes(c)).sort((x, y) => key(x) - key(y)), near = others.filter((c) => CITY_REGION[c] === CITY_REGION[city]).slice(0, 2);
    const cand = near.concat(others.filter((c) => !near.includes(c))).slice(0, 19);
    // has the city hosted before in this career?
    const past = []; Object.keys(C.hosts || {}).map(Number).sort((a, b) => a - b).forEach((y) => Object.entries(C.hosts[y]).forEach(([k, c]) => { if (c === city && y < C.season) past.push([y, { ko: 'Kick-Off', w: 'Worlds' }[k] || 'Major ' + k.slice(1)]); }));
    const lastT = past[past.length - 1], record = lastT ? `Hosted ${lastT[1]} in ${lastT[0]}${past.length > 1 ? ` · ${E.ordinal(past.length + 1)} time` : ''}` : 'First time hosting';
    // which show: any that was not among the last eight, and the same one when the draw is watched again
    const KIND = global.RLHostDraw.kinds, K = C.drawKinds || (C.drawKinds = {}), slotId = C.season + '|' + slot;
    if (!KIND.includes(K[slotId])) { const on = Object.values(K).slice(-8), free = KIND.filter((k) => !on.includes(k)); K[slotId] = pick(free.length ? free : KIND); Object.keys(K).slice(0, -KIND.length * 2).forEach((k) => delete K[k]); save(); }
    global.RLHostDraw.play({
      kind: K[slotId], first: slot === 'ko', event: slot === 'ko' ? 'Kick-Off' : D.name, seed: C.season + '|' + slot + '|' + city, city, country, flag: flagOf(country), pal: { a: th.a, b: th.b, c: th.c },
      kicker: `RLCS ${C.season} · Host draw`, title: slot === 'ko' ? 'Where does it all kick off?' : slot === 'w' ? 'Who gets the World Championship?' : `Who hosts ${D.name}?`,
      venue: slot === 'ko' ? KO_VENUES[city] || '' : '', when: slot === 'ko' ? 'RLCS ' + C.season : when, record, again: !!lastT, regionOf: (c) => api.regions[CITY_REGION[c]] || CITY_REGION[c] || (HOST_PAL[c] || [''])[0], others: cand.map(info),
      chips: order.map(chip).join('') + `<span class="hd-chip known fixed"><small>Esports World Cup</small><b>${esc(EWC_CITY)}</b></span>`, go: `Continue ${global.RLIcon ? global.RLIcon('right') : ''}`,
      onGuess: (right) => { const k = C.season + '|' + slot, G = C.drawGuess || (C.drawGuess = { n: 0, ok: 0, seen: [] }); if (!G.seen.includes(k)) { G.seen = G.seen.concat(k).slice(-20); G.n++; if (right) G.ok++; save(); } return `Your guesses this career: ${G.ok} of ${G.n} right`; },
      after,
    });
  }

  /** The host city's intro for a Major (js/cutscene.js), with the 16 qualified teams. */
  function playMajorIntro(st) {
    if (!window.RLCutscene || !C) return;
    const wc = st.type === 'worlds' || st.type === 'sidew';
    const cur = st;
    if (wc) st = SCH().find((x) => x.type === 'worlds');
    const ewc = st.type === 'ewc', ko = st.type === 'kickoff';
    const city = wc ? worldsCity() : ewc ? EWC_CITY : ko ? koCity() : majorCity(st), pal = HOST_PAL[city], th = hostTheme(st) || { a: '#1f8bff', b: '#121A2E', c: '#d4a017' };
    const country = pal ? pal[0] : '';
    const flag = global.RL_DATA.flagFor(country === 'United Kingdom' ? (city === 'Edinburgh' ? 'Scotland' : 'England') : country);
    const ids = eventCfg(st).cfg.teams.slice().sort((x, y) => ovr(y) - ovr(x));
    const RO = ['EU', 'NA', 'MENA', 'SAM', 'OCE', 'APAC', 'SSA'];
    if (wc) ids.sort((x, y) => RO.indexOf(C.teams[x].region) - RO.indexOf(C.teams[y].region) || ovr(y) - ovr(x));
    const field = ids.map((id) => { const tt = teamObj(id); return { badge: api.badge(tt, 'md'), name: tt.name, short: tt.tag || tt.name, region: C.teams[id].region, mine: !V() && id === C.user }; });
    const mineIn = !V() && ids.includes(C.user);
    const home = V() ? ids.filter((id) => C.teams[id].region === homeReg()).length : 0;
    const note = V() ? `${home} team${home === 1 ? '' : 's'} from ${api.regions[homeReg()]} made it.` : mineIn ? `${userTeam().name} are in, ${wc ? 'one of ' + ids.length + ' teams chasing the world title.' : 'seeded ' + E.ordinal(ids.indexOf(C.user) + 1) + ' of ' + ids.length + '.'}` : `${userTeam().name} did not qualify. You can still simulate the event and follow the results.`;
    const prev = (C.history || []).find((h) => h.season === C.season - 1);
    // Worlds Week: the 1v1 and 2v2 World Championships, then the World Championship itself
    const sideList = (n) => sideWorldsField(n).map((id) => { const o = sideObj(id); return o && { name: o.name, region: o.region, badge: api.badge(o, 'sm'), mine: !V() && sideHas(id, C.user) }; }).filter(Boolean);
    const now = cur.type === 'sidew' ? 'wd' + cur.mode : 'w';
    const week = wc ? [
      { key: 'wd1', day: 'Day 1', name: '1v1 World Championship', sub: 'The four regional 1v1 Open winners · $85,000', list: sideList(1), done: !!C.results.wd1 },
      { key: 'wd2', day: 'Day 2', name: '2v2 World Championship', sub: 'The four regional 2v2 Open winners · $170,000', list: sideList(2), done: !!C.results.wd2 },
      { key: 'w', day: 'Days 3–6', name: 'World Championship', sub: ids.length + ' teams from 7 regions · groups, then the knockout', list: [], done: false },
    ].map((x) => Object.assign(x, { now: x.key === now })) : null;
    window.RLCutscene.play({ city, country, flag, palette: th, worlds: wc, week, chip: wc ? 'Worlds Week' : null, holder: wc && prev && prev.champion && prev.champion !== '—' ? prev.champion : null, kicker: wc ? `RLCS ${C.season} · The season finale` : ewc ? `Esports World Cup ${C.season} · Club event` : ko ? `RLCS ${C.season} · Season opener · ${KO_VENUES[koCity()] || koCity()}` : `RLCS ${C.season} · ${st.name} · Split ${st.split}`, chip: wc ? 'Worlds Week' : ewc ? 'Esports World Cup' : ko ? 'Club Championship Kick-Off' : null, field, note });
  }
  /** Viewer: the 16 strongest teams worldwide. */
  function powerHtml() {
    const ids = Object.keys(C.teams).sort((a, b) => ovr(b) - ovr(a)).slice(0, 16);
    return `<div class="table-wrap"><table class="st"><thead><tr><th>#</th><th class="l">Team</th><th>Region</th><th>OVR</th><th>Points</th><th class="l">Best player</th></tr></thead><tbody>${ids.map((id, i) => { const tt = teamObj(id), best = C.teams[id].roster.map((x) => C.players[x]).filter(Boolean).sort((a, b) => b.rating - a.rating)[0];
      return `<tr><td class="pos">${i + 1}</td><td class="l"><div class="tcell">${api.badge(tt, 'sm')}<span>${esc(tt.name)}</span></div></td><td>${esc(tt.region)}</td><td><b>${tt.ovr}</b></td><td>${C.points[id] ? C.points[id].season : 0}</td><td class="l">${best ? esc(best.name) + ' <span class="muted">' + best.rating + '</span>' : '—'}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  /** Viewer: champions of every season, and the clubs with the most titles. */
  function viewerHistory() {
    const H = C.history.filter((h) => h.viewer || h.m1);
    const rows = H.map((h) => `<tr><td class="l"><b>${h.season}</b>${boomMark(h.season)}</td><td class="l">🏆 ${esc(h.champion || '—')}${h.wc ? ` <span class="muted">· ${esc(h.wc)}</span>` : ''}</td><td class="l">${esc(h.runnerUp || '—')}</td><td class="l">${esc(h.ko || '—')}</td>${h.mj ? `<td class="l">${h.mj.map((x) => `${esc(x[0])}: <b>${esc(x[1] || '—')}</b>${x[2] ? ` <span class="muted">· ${esc(x[2])}</span>` : ''}`).join('<br>') || '—'}</td>` : `<td class="l">${esc(h.m1 || '—')}${h.m1c ? ` <span class="muted">· ${esc(h.m1c)}</span>` : ''}</td><td class="l">${esc(h.m2 || '—')}${h.m2c ? ` <span class="muted">· ${esc(h.m2c)}</span>` : ''}</td>`}<td class="l">${esc(h.ewc || '—')}</td><td class="l">${esc(h.d1 || '—')}</td><td class="l">${esc(h.d2 || '—')}</td><td class="l">${esc(h.enc || '—')}</td><td class="l">${esc(h.fifae || '—')}</td><td class="l">${esc(h.mvp || '—')}</td><td class="l">${esc(h.topG || '—')}</td></tr>`).join('');
    const count = {};
    // custom season structures keep every Major's winner in h.mj (any number of splits); the RLCS calendar has m1/m2
    H.forEach((h) => { [['w', h.champion]].concat(Array.isArray(h.mj) ? h.mj.map((x) => ['m', x[1]]) : [['m', h.m1], ['m', h.m2]]).forEach(([k, n]) => { if (!n || n === '—') return; count[n] = count[n] || { w: 0, m: 0 }; count[n][k]++; }); });
    const fame = Object.entries(count).sort((a, b) => b[1].w - a[1].w || b[1].m - a[1].m).slice(0, 10);
    const stars = Object.values(C.players).filter((p) => p.team).sort((a, b) => b.rating - a.rating).slice(0, 8);
    return `<section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Champions</h3>
        ${H.length ? `<div class="table-wrap"><table class="st"><thead><tr><th class="l">Season</th><th class="l">World champion</th><th class="l">Runner-up</th><th class="l">Kick-Off</th><th class="l">${H.some((h) => h.mj) ? 'Majors' : 'Major 1'}</th>${H.some((h) => h.mj) ? '' : '<th class="l">Major 2</th>'}<th class="l">EWC</th><th class="l">1v1</th><th class="l">2v2</th><th class="l">Nations Cup</th><th class="l">FIFAe WC</th><th class="l">MVP</th><th class="l">Top scorer</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted" style="font-size:13px">Finished seasons and their champions will appear here.</p>'}</div></section>
      <div class="fc-grid2"><section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Most titles</h3>
          ${fame.length ? `<div class="leader-list">${fame.map(([n, c], i) => `<div class="leader"><span class="rk">${i + 1}</span><span class="who"><b>${esc(n)}</b><small>${c.w} World title${c.w === 1 ? '' : 's'} · ${c.m} Major${c.m === 1 ? '' : 's'}</small></span><span class="val">${c.w + c.m}</span></div>`).join('')}</div>` : '<p class="muted" style="font-size:13px">No titles awarded yet.</p>'}</div></section>
        <section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Best players right now</h3>
          <div class="leader-list">${stars.map((p, i) => `<div class="leader"><span class="rk">${i + 1}</span><span class="who"><b>${p.flag || ''} ${esc(p.name)}</b><small>${esc(C.teams[p.team].name)} · age ${ageLabel(p)}</small></span><span class="val">${p.rating}</span></div>`).join('')}</div></div></section></div>
      <section class="fc-panel"><div class="fc-panel-body vw-end"><div><h3 class="fc-h">This career</h3><p class="help">Neutral viewer since ${C.history.length ? C.history[C.history.length - 1].season : C.season} · ${C.history.length} season${C.history.length === 1 ? '' : 's'} completed. End it to start a new viewer career or manage a club.</p></div><button class="btn danger" data-action="career-quit">End career</button></div></section>`;
  }
  /** Carousel slides: recent stories with artwork matched to the story, mixed with spotlights from the career. */
  function buildSlides(st, me, t, reg, newsList) {
    const slides = [];
    const pushStory = (n) => n && slides.push(Object.assign({ tag: n.kind === 'trophy' ? 'Trophy' : n.kind === 'transfer' ? 'Transfer' : n.kind === 'result' ? 'Result' : n.kind === 'academy' ? 'Academy' : X() ? X().kindLabel(n.kind) : 'News' }, n));
    // spotlight: next event in its colours
    let nextUp = null;
    if (st.type === 'open' || st.type === 'lcq' || st.type === 'kickoff' || st.type === 'major' || st.type === 'worlds' || st.type === 'ewc' || st.type === 'nation') {
      const where = st.type === 'open' || st.type === 'lcq' ? api.regions[reg] : hostCity(st);
      nextUp = { kind: 'next', tag: 'Next up', html: `Next: <b>${esc(eventTitle(st, reg))}</b> · ${st.type === 'lcq' ? 'a knockout for the last Worlds place' : st.type === 'open' && st.fmt === 'league' ? 'a round-robin League Play' : st.type === 'open' ? '16 teams, Swiss stage then an eight-team playoff' : st.type === 'major' ? '16 teams, groups then the Final Eight' : st.type === 'kickoff' ? '24 clubs in London open the season' : st.type === 'ewc' ? '16 clubs in Riyadh, outside the RLCS' : st.type === 'nation' ? 'national teams in Riyadh' : '20 teams, four groups then an eight-team knockout'}.`, meta: { stepKey: st.key, where, label: st.name } };
    } else if (st.type === 'window') {
      nextUp = { kind: 'next', tag: 'Transfer window', html: `The <b>${esc(st.name.toLowerCase())}</b> is open. Clubs make their moves when you close it.`, meta: { window: true, where: 'Transfer window', label: SCH()[C.step + 1] ? 'Then ' + SCH()[C.step + 1].name : '' } };
    }
    // spotlight: your star player
    const roster = V() ? Object.values(C.players).filter((p) => p.team && C.teams[p.team].region === reg) : me.roster.map((id) => C.players[id]).filter(Boolean);
    const star = roster.slice().sort((a, b) => (b.stats.g + b.stats.a + b.stats.sv) - (a.stats.g + a.stats.a + a.stats.sv) || b.rating - a.rating)[0];
    const spot = star && { kind: 'star', tag: 'Spotlight', html: star.stats.gp ? `<b>${esc(star.name)}</b> leads ${esc(V() ? C.teams[star.team].name : me.name)} this season: ${star.stats.g} goals, ${star.stats.a} assists and ${star.stats.sv} saves in ${star.stats.gp} games.` : `<b>${esc(star.name)}</b> (${star.rating}) is the player to watch at ${esc(me.name)} this season.`, meta: { pid: star.id } };
    // spotlight: region race (once points are on the board)
    const table = standings(reg, 'season');
    const race = C.points[table[0]] && C.points[table[0]].season > 0 ? { kind: 'race', tag: 'Standings', html: `<b>${esc(C.teams[table[0]].name)}</b> lead ${esc(api.regions[reg])} on ${C.points[table[0]].season} points. ${V() ? (table[1] ? `${esc(C.teams[table[1]].name)} are second on ${C.points[table[1]].season}.` : '') : table[0] === C.user ? 'You are top of the region.' : `You are ${E.ordinal(table.indexOf(C.user) + 1)} with ${C.points[C.user].season}.`}`, meta: { top: table.slice(0, 3) } } : null;
    // up to four recent stories, at most two of the same kind, so the carousel stays varied
    const picked = [], kinds = {};
    for (const n of C.news.slice(0, 14)) { const k = n.kind === 'info' || n.kind === 'career' ? 'club' : n.kind; if ((kinds[k] || 0) >= 2) continue; kinds[k] = (kinds[k] || 0) + 1; picked.push(n); if (picked.length === 4) break; }
    pushStory(picked[0]); if (nextUp) slides.push(nextUp);
    pushStory(picked[1]); if (spot) slides.push(spot);
    pushStory(picked[2]); if (race) slides.push(race);
    pushStory(picked[3]);
    return slides.slice(0, 7);
  }
  /** Player and teams a story is about: from its meta, or (older saves) from the names in its text. */
  function storySubjects(n) {
    const m = n.meta || {};
    let p = m.pid && C.players[m.pid];
    const bold = [...String(n.html).matchAll(/<b>([^<]+)<\/b>/g)].map((x) => x[1]);
    if (!p && n.kind === 'transfer' && bold[0]) { const nm = bold[0].replace(/&amp;/g, '&'); p = Object.values(C.players).find((x) => x.name === nm) || null; }
    let teams = [m.from, m.to].filter(Boolean);
    if (!teams.length) teams = Object.values(C.teams).map((x) => [String(n.html).indexOf(esc(x.name)), x.id]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, 2);
    return { p, teams };
  }
  function slideArt(sl, t) {
    const m = sl.meta || {};
    const photoBox = (p, cls) => { const ph = p && photoOf(p); return `<span class="fs-photo ${cls || ''}">${ph ? `<img src="${esc(ph)}" alt="" onerror="this.remove()">` : ''}<span>${esc(p ? initialsOf(p.name) : '?')}</span></span>`; };
    if (sl.kind === 'transfer') {
      const { p, teams } = storySubjects(sl);
      const toT = teams.length > 1 ? teams[1] : teams[0];
      const fromT = teams.length > 1 ? teams[0] : m.from;
      const tc = toT && teamObj(toT) ? teamObj(toT).color : t.color;
      return { tc, cls: 'fs-transfer', html: `${p ? photoBox(p, 'big') : ''}<div class="fs-move">${fromT && teamObj(fromT) ? api.badge(teamObj(fromT), 'lg') : '<span class="fs-fa">Free<br>agent</span>'}<span class="fs-arrow" aria-hidden="true">→</span>${toT && teamObj(toT) ? api.badge(teamObj(toT), 'lg') : ''}</div>${m.fee ? `<span class="fs-fee">${money(m.fee)}</span>` : ''}${p ? `<span class="fs-ovr"><small>OVR</small>${p.rating}</span>` : ''}` };
    }
    if (sl.kind === 'academy') {
      const p = m.pid && C.players[m.pid];
      const club = (m.to && C.teams[m.to]) ? m.to : p && (p.team || p.academy);
      const ct = club && teamObj(club);
      return { tc: ct ? ct.color : t.color, cls: 'fs-academy', html: `<span class="fs-word">Academy</span>${p ? `<div class="fs-stats"><span><small>Age</small><b>${p.age}</b></span><span><small>OVR</small><b>${p.rating}</b></span><span><small>Potential</small><b>${p.academy === C.user || p.team === C.user ? potRange(p) : '?'}</b></span><span><small>From</small><b>${esc(p.region)}</b></span></div><span class="fs-kid">${esc(initialsOf(p.name))}</span>` : ''}${ct ? api.badge(ct, 'lg') : ''}` };
    }
    if (sl.kind === 'trophy' || sl.kind === 'result') {
      const stp = SCH().find((x) => x.key === m.ev);
      const th = stp ? (stp.type === 'open' || stp.type === 'lcq' ? window.RL_EVENT_THEMES[regionKey(m.region || homeReg())] : hostTheme(stp)) : null;
      const champ = m.champ || storySubjects(sl).teams[0];
      const ct = champ && teamObj(champ);
      const vars = th ? `--s1:${th.a};--s2:${th.b};--s3:${th.c}` : '';
      if (sl.kind === 'trophy') { const crew = champ && C.teams[champ] ? C.teams[champ].roster.slice(0, 3).map((id) => C.players[id]).filter(Boolean) : []; return { tc: th ? th.a : t.color, vars, cls: 'fs-trophy', html: `<span class="fs-word">Champions</span>${crew[0] ? photoBox(crew[0], 'flank l') : ''}${crew[1] ? photoBox(crew[1], 'flank r') : ''}<span class="fs-cup" aria-hidden="true">🏆</span>${ct ? api.badge(ct, 'lg') : ''}` }; }
      return { tc: th ? th.a : (ct && ct.color) || t.color, vars, cls: 'fs-result', html: `${ct ? api.badge(ct, 'xl') : ''}<span class="fs-stamp">Champions</span>${m.mine ? `<span class="fs-you"><small>You</small>${esc(m.mine)}</span>` : ''}` };
    }
    if (sl.kind === 'next') {
      const stp = m.stepKey && SCH().find((x) => x.key === m.stepKey);
      const th = stp ? hostTheme(stp) : null;
      return { tc: th ? th.a : t.color, vars: th ? `--s1:${th.a};--s2:${th.b};--s3:${th.c}` : '', cls: 'fs-next' + (m.window ? ' fs-window' : ''), html: `<span class="fs-label">${esc(m.label || '')}</span><span class="fs-city">${esc(m.where || '')}</span>${m.window ? '<span class="fs-swap" aria-hidden="true">⇄</span>' : ''}` };
    }
    if (sl.kind === 'star') {
      const p = C.players[m.pid];
      return { tc: t.color, cls: 'fs-star', html: `${photoBox(p, 'big')}<div class="fs-stats"><span><small>OVR</small><b>${p.rating}</b></span><span><small>Goals</small><b>${p.stats.g}</b></span><span><small>Assists</small><b>${p.stats.a}</b></span><span><small>Saves</small><b>${p.stats.sv}</b></span></div>` };
    }
    if (sl.kind === 'race') {
      const [a, b, c] = m.top.map((id) => teamObj(id));
      const step = (tt, n, cls) => (tt ? `<span class="fs-pod ${cls}">${api.badge(tt, n === 1 ? 'lg' : 'md')}<i>${n}</i><small>${C.points[tt.id] ? C.points[tt.id].season : 0} pts</small></span>` : '');
      return { tc: t.color, cls: 'fs-race', html: `<div class="fs-podium">${step(b, 2, 'p2')}${step(a, 1, 'p1')}${step(c, 3, 'p3')}</div>` };
    }
    // club news: your starting line-up
    const fid = V() ? regionTeams(homeReg()).sort((a, b) => ovr(b) - ovr(a))[0] : C.user, ft = teamObj(fid) || t;
    const line = (C.teams[fid] ? C.teams[fid].roster : []).slice(0, 3).map((id) => C.players[id]).filter(Boolean);
    return { tc: ft.color || t.color, cls: 'fs-squad', html: `<div class="fs-line">${line.map((p) => photoBox(p, 'tall')).join('')}</div>${api.badge(ft, 'md')}` };
  }
  function regionRankLabel() { return E.ordinal(regionRankOfUser()); }

  /* ---------------- transfer market ---------------- */
  /** The market lives in the Transfers tab (Transfer Hub); old entry points land there. */
  function openMarket() { try { api.closeModal(); } catch (e) { /* no modal */ } api.state.ui.ctab = 'transfers'; api.render(); }

  function nextWindowLabel() {
    const k = SCH().findIndex((x, i) => i > C.step && x.type === 'window');
    return k > 0 ? SCH()[k].name.toLowerCase() : 'next pre-season';
  }
  function scoutNote(p) {
    if (V()) { const club = p.team && C.teams[p.team]; return `${p.bub ? `Plays for ${esc(bubTeam(p).name)} in ${esc(bubTeam(p).lg)}, below the RLCS. ` : ''}${club ? esc(club.name) + ' value' : 'As a free agent,'} <b>${esc(p.name)}</b> ${club ? 'at about <b>' + money(valueFor(p)) + '</b>' : 'would cost no fee'}. ${p.pot - p.rating >= 5 ? `Scouts expect growth towards ~${p.pot}.` : p.age >= 27 ? 'At this age, decline is closer than growth.' : 'Close to the expected peak.'}${p.wonder ? ' One of the wonderkids of this generation.' : ''}${club && p.contract <= 1 ? ' The contract ends this season.' : ''}`; }
    const ask = askingSalary(p, C.user);
    if (p.team === C.user) {
      return `${esc(p.name)} is valued at <b>${money(valueFor(p))}</b>. ${p.contract <= 1 ? 'The contract ends this season, so extend it or the player can leave for free.' : `A club in your region would pay around ${money(Math.round(valueFor(p) * 0.95 / 1000) * 1000)}.`}`;
    }
    if (p.bub) return `${esc(p.name)} plays for ${esc(bubTeam(p).name)}, below the RLCS. There is no transfer fee, but the team gets <b>${money(bubFee(p))}</b> compensation. ${esc(p.name)} wants about <b>${money(ask)}</b> per season${p.pot - p.rating >= 5 ? ' and still has room to grow' : ''}${minTierFor(p) > tierOf(C.user) ? `, but expects at least ${aTier(minTierFor(p)).replace(/(\w+)$/, '<b>$1</b>')} org` : ''}.`;
    if (!p.team) return `Free agent, so there is no transfer fee. ${esc(p.name)} wants about <b>${money(ask)}</b> per season${p.pot - p.rating >= 5 ? ` and still has room to grow (potential ~${p.pot})` : ''}${minTierFor(p) > tierOf(C.user) ? `, but expects at least ${aTier(minTierFor(p)).replace(/(\w+)$/, '<b>$1</b>')} org` : ''}.`;
    const club = C.teams[p.team];
    const best = club.roster.every((x) => !C.players[x] || C.players[x].rating <= p.rating);
    const parts = [`${esc(club.name)} value ${esc(p.name)} at about <b>${money(valueFor(p))}</b>`];
    if (best) parts.push(`as their best player, expect to pay around <b>${money(Math.round(valueFor(p) * 1.25 / 1000) * 1000)}</b>`);
    else if (p.contract <= 1) parts.push('the contract ends this season, so they may accept less');
    if (p.age <= 20 && p.pot - p.rating >= 4) parts.push(`scouts rate the potential at ~${p.pot}`);
    if (ask > salaryFor(p.rating)) parts.push('a move to a weaker team would need a pay rise');
    const gap = minTierFor(p) - tierOf(C.user);
    if (gap > 0) parts.push(`a player this good expects at least ${aTier(minTierFor(p)).replace(/(\w+)$/, '<b>$1</b>')} org, so it would take a much bigger salary to convince them`);
    return parts.join('; ') + '.';
  }
  /** Teams page: every club's current roster, by region. */
  function teamsPage(myReg) {
    const ui = api.state.ui;
    const reg = ui.tmReg || myReg, q = (ui.tmQ || '').trim().toLowerCase(), sort = ui.tmSort || 'ovr';
    let ids = Object.keys(C.teams).filter((id) => reg === 'all' || C.teams[id].region === reg);
    if (q) ids = ids.filter((id) => C.teams[id].name.toLowerCase().includes(q) || C.teams[id].roster.some((pid) => C.players[pid] && C.players[pid].name.toLowerCase().includes(q)));
    const val = (id) => C.teams[id].roster.reduce((x, pid) => x + (C.players[pid] ? valueFor(C.players[pid]) : 0), 0);
    const pts = (id) => (C.points[id] ? C.points[id].season : 0);
    const by = { ovr: (a, b) => ovr(b) - ovr(a), pts: (a, b) => pts(b) - pts(a) || ovr(b) - ovr(a), value: (a, b) => val(b) - val(a), name: (a, b) => C.teams[a].name.localeCompare(C.teams[b].name) }[sort] || ((a, b) => ovr(b) - ovr(a));
    ids.sort(by);
    const rank = {};
    REGIONS.forEach((r) => regionTeams(r).sort((a, b) => pts(b) - pts(a) || ovr(b) - ovr(a)).forEach((id, i) => { rank[id] = i + 1; }));
    const fromOf = (p) => { const d = (C.deals || []).find((x) => x.pid === p.id && x.toId === p.team && x.season === C.season); return d ? d.from : null; };
    const wide = ui.tmRost == null ? global.innerWidth >= 760 : ui.tmRost, seen = ui.tmO = ui.tmO || {};
    const LIMIT = 24, more = !ui.tmAll && !q && ids.length > LIMIT ? ids.length - LIMIT : 0;
    const cards = ids.slice(0, more ? LIMIT : ids.length).map((id) => {
      const tm = C.teams[id], to = teamObj(id), mine = id === C.user;
      const ps = tm.roster.map((pid) => C.players[pid]).filter(Boolean);
      const rows = ps.map((p, i) => { const fresh = p.joined === C.season, fr = fresh ? fromOf(p) : null; const q2 = q && p.name.toLowerCase().includes(q);
        return `<button class="tm-pl${q2 ? ' hit' : ''}" data-action="career-teams-pl" data-id="${p.id}" title="Open ${esc(p.name)} in the transfer hub">${avatar(p, 'sm')}<span class="tm-who"><b>${p.flag || ''} ${esc(p.name)}${fresh ? ' <span class="new-tag">New</span>' : ''}</b><small>${i < 3 ? 'Starter' : 'Sub'} · age ${ageLabel(p)} · ${p.contract}y${fr ? ' · from ' + esc(fr) : ''}</small></span><span class="tm-r">${p.rating}</span></button>`; }).join('');
      const empty = Array.from({ length: Math.max(0, 3 - ps.length) }, () => '<div class="tm-pl tm-open"><span class="pav sm"><span>?</span></span><span class="tm-who"><b>Open slot</b><small>Plays with a stand-in</small></span></div>').join('');
      const isOpen = id in seen ? seen[id] : wide || (q && ps.some((p) => p.name.toLowerCase().includes(q)));
      return `<details class="tm-card${mine ? ' mine' : ''}" data-tm="${esc(id)}"${isOpen ? ' open' : ''} style="--tc:${tm.color || 'var(--azure)'}">
        <summary class="tm-head">${api.badge(to, 'md')}<span class="tm-name"><b>${esc(tm.name)}${mine ? ' <span class="pill">You</span>' : ''}</b><small>${esc(api.regions[tm.region] || tm.region)} · ${esc(tierName(tierOf(id)))} · ${E.ordinal(rank[id])} · ${pts(id)} pts</small><small class="tm-names">${ps.slice(0, 3).map((p) => `<span>${esc(p.name)} <i>${p.rating}</i></span>`).join(' ') || 'No players signed'}</small></span><span class="tm-ovr"><b>${to.ovr}</b><small>OVR</small></span></summary>
        <div class="tm-list">${rows}${empty}</div>
        <footer class="tm-foot"><button class="btn sm tm-prof" data-action="career-club" data-id="${esc(id)}">Club profile</button><button class="btn sm tm-edit2" data-action="career-edit-team" data-id="${esc(id)}" title="Edit ${esc(tm.name)}" aria-label="Edit ${esc(tm.name)}">${global.RLIcon ? global.RLIcon('edit') : '✎'} Edit</button><span>Squad value <b>${money(val(id))}</b></span>${(C.academy && (C.academy[id] || []).length) ? `<span>Academy <b>${C.academy[id].length}</b>${C.academy[id].some((x) => C.players[x] && C.players[x].wonder) ? ' <span class="tag-hot">★</span>' : ''}</span>` : ''}<span>Avg age <b>${ps.length ? (ps.reduce((x, p) => x + p.age, 0) / ps.length).toFixed(1) : '—'}</b></span></footer></details>`;
    }).join('');
    const regBar = `<div class="seg th-reg">${[['all', 'All'], ...REGIONS.map((k) => [k, k])].map(([k, v]) => `<button class="${k === reg ? 'active' : ''}" data-action="career-teams-reg" data-v="${k}">${v}</button>`).join('')}</div>`;
    return `<section class="fc-panel"><div class="fc-panel-body">
        <div class="tm-bar"><h3 class="fc-h">${reg === 'all' ? 'All regions' : esc(api.regions[reg])} · ${ids.length} teams</h3>
          <div class="search"><input class="input" id="tmQ" placeholder="Search a team or player" value="${esc(ui.tmQ || '')}" aria-label="Search teams and players" /></div>
          <label class="th-sort">Sort <select class="select" id="tmSort">${[['ovr', 'Team rating'], ['pts', 'Circuit points'], ['value', 'Squad value'], ['name', 'Name']].map(([k, l]) => `<option value="${k}" ${k === sort ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${regBar}</div>
        <div class="tm-hint"><p class="help">Current rosters across the circuit. Tap a team to open it. Players marked New joined this season; choose a player to scout them in the transfer hub.</p><button class="btn sm" data-action="career-tm-rost">${wide ? 'Close all' : 'Open all'}</button></div>
        ${ids.length ? `<div class="tm-grid">${cards}</div>${more ? `<div class="tm-more"><button class="btn" data-action="career-teams-all">Show all ${ids.length} teams (${more} more)</button></div>` : ''}` : '<p class="muted">No team or player matches that search.</p>'}
      </div></section>`;
  }
  function transferHub(st, me, roster, salaries) {
    const ui = api.state.ui;
    const open = isWindow();
    const tab = ui.thTab || 'scout';
    const q = (ui.thQ || '').toLowerCase();
    const reg = ui.thReg || (tab === 'bubble' ? 'all' : me.region);
    const sort = ui.thSort || (tab === 'solo' ? 'r1' : 'ovr');
    C.shortlist = (C.shortlist || []).filter((id) => C.players[id]);
    const sl = new Set(C.shortlist);
    let pool = [];
    if (tab === 'fa') pool = C.fa.map((id) => C.players[id]).filter(Boolean);
    else if (tab === 'shortlist') pool = C.shortlist.map((id) => C.players[id]).filter((p) => p && p.team !== C.user);
    else if (tab === 'squad') pool = roster.slice();
    else if (tab === 'solo') pool = soloList();
    else if (tab === 'free') { fsCare(); pool = fsList(); }
    else if (tab === 'bubble') pool = bubs().filter((p) => reg === 'all' || p.region === reg);
    else if (tab === 'scout') pool = Object.values(C.players).filter((p) => p.team && p.team !== C.user && C.teams[p.team] && (reg === 'all' || C.teams[p.team].region === reg));
    if (tab !== 'squad' && tab !== 'activity') {
      pool = pool.filter((p) => !q || p.name.toLowerCase().includes(q) || (p.team && C.teams[p.team].name.toLowerCase().includes(q)) || (p.bub && (bubTeam(p).name + ' ' + bubTeam(p).lg).toLowerCase().includes(q)));
      const key = { ovr: (p) => -p.rating, r2: (p) => -E.modeRating(p, 2), r1: (p) => -E.modeRating(p, 1), pot: (p) => -p.pot, age: (p) => p.age, value: (p) => -valueFor(p), rise: (p) => -riseOf(p), rst: (p) => -fst(p).rst, flk: (p) => -fst(p).flk, adr: (p) => -fst(p).adr, wal: (p) => -fst(p).wal }[sort] || ((p) => -p.rating);
      pool.sort((a, b) => key(a) - key(b) || b.rating - a.rating);
      pool = pool.slice(0, 60);
      const picked = ui.thSel && C.players[ui.thSel];
      if (tab === 'scout' && picked && picked.team && picked.team !== C.user && !pool.includes(picked)) pool.unshift(picked); // opened from the Teams page
    }
    const sel = pool.find((p) => p.id === ui.thSel) || pool[0] || null;
    const spent = (C.seasonFin && C.seasonFin.transfers) || 0;
    const moves = C.news.filter((n) => n.kind === 'transfer');
    const stats = `<div class="th-stats">
        <div class="th-stat ${open ? 'live' : ''}"><small>Transfer window</small><b>${open ? 'Open' : 'Closed'}</b><span>${open ? 'Closes when you continue to ' + esc(SCH()[C.step + 1] ? SCH()[C.step + 1].name : 'the next event') : 'Reopens at the ' + esc(nextWindowLabel())}</span></div>
        ${V() ? (() => { const ds = (C.deals || []).filter((d) => d.season === C.season), top = ds.slice().sort((a, b) => b.fee - a.fee)[0], wk = C.fa.map((id) => C.players[id]).filter((p) => p && p.wonder).length;
          return `<div class="th-stat"><small>Paid deals ${C.season}</small><b>${ds.length}</b><span>${ds.filter((d) => d.rating >= 88).length} involving 88+ players</span></div><div class="th-stat"><small>Record fee ${C.season}</small><b>${top ? money(top.fee) : '—'}</b><span>${top ? esc(top.name) + ' → ' + esc(top.to) : 'No paid deals yet'}</span></div><div class="th-stat"><small>Free agents</small><b>${C.fa.length}</b><span>${wk} wonderkid${wk === 1 ? '' : 's'} available</span></div>`; })() : `<div class="th-stat"><small>Transfer budget</small><b>${money(me.budget)}</b><span>${esc(tierName(tierOf(C.user)))} org · ${money(spent)} spent</span></div>
        ${(() => { const cur = userTeam().region, nx = ruleRegion(C.user), st = startersOf(C.user).map((q) => q.region);
          return `<div class="th-stat${nx !== cur ? ' warn' : ''}" title="2/3 rule: a team plays where at least two of its three starters are resident. Changes apply when the window closes."><small>Region · 2/3 rule</small><b>${esc(nx)}</b><span>${nx !== cur ? `Moves from ${esc(cur)} when the window closes` : C.userMove ? `Plan: ${esc(C.userMove.to)} · ${st.filter((x) => x === C.userMove.to).length}/2 starters` : `Starters: ${st.map(esc).join(' · ') || '—'}`}</span></div>`; })()}
        <div class="th-stat"><small>Wage bill</small><b>${money(salaries)}</b><span>per season · ${roster.length} player${roster.length === 1 ? '' : 's'}</span></div>
        <div class="th-stat"><small>Roster</small><b>${roster.length}/4</b><span class="th-slots" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<i class="${i < roster.length ? 'f' : ''}${i === 3 ? ' sub' : ''}"></i>`).join('')}</span></div>`}
        <div class="th-stat"><small>${V() ? 'Watchlist' : 'Shortlist'}</small><b>${C.shortlist.length}</b><span>players tracked</span></div>
      </div>`;
    const TT = [['scout', 'Scout players'], ...(X() ? [['rank', 'Talent rankings']] : []), ['bubble', 'Bubble scene · ' + bubs().length], ['fa', 'Free agents · ' + C.fa.length], ['solo', '1v1 specialists · ' + soloList().length], ...(FSX() ? [['free', 'Freestylers · ' + ((C.fs && C.fs.ids) || []).length]] : []), ['shortlist', (V() ? 'Watchlist · ' : 'Shortlist · ') + C.shortlist.length], ['squad', 'My squad'], ['activity', V() ? 'Transfer news' : 'Activity']].filter(([k]) => !V() || k !== 'squad');
    const tabs = `<div class="th-tabs" role="tablist">${TT.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-action="th-tab" data-v="${k}">${esc(l)}</button>`).join('')}</div>`;
    const tools = tab === 'squad' || tab === 'activity' ? '' : `<div class="th-tools">
        <div class="search"><input class="input" id="thQ" placeholder="Search players or teams" value="${esc(ui.thQ || '')}" aria-label="Search players or teams" /></div>
        ${tab === 'scout' || tab === 'bubble' ? `<div class="seg th-reg">${[['all', 'All'], ...REGIONS.map((k) => [k, k])].map(([k, v]) => `<button class="${k === reg ? 'active' : ''}" data-action="th-reg" data-v="${k}">${v}</button>`).join('')}</div>` : ''}
        <label class="th-sort">Sort <select class="select" id="thSort">${(tab === 'free' ? [['ovr', 'Mechanics'], ['rst', 'Flip resets'], ['adr', 'Air dribbles'], ['wal', 'Wall and ceiling'], ['flk', 'Flicks'], ['pot', 'Potential'], ['age', 'Youngest']] : [['ovr', '3v3 rating'], ['r2', '2v2 rating'], ['r1', '1v1 rating'], ['pot', 'Potential'], ['value', 'Value'], ['age', 'Youngest']]).concat(tab === 'bubble' ? [['rise', 'Rising fastest']] : []).map(([k, v]) => `<option value="${k}" ${k === sort ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      </div>`;
    if (tab === 'rank' && X()) return `<div class="th"><div class="th-crumb">Career <span aria-hidden="true">›</span> <b>Transfer hub</b></div>${stats}${tabs}${X().talentHTML()}</div>`;
    let list;
    if (tab === 'activity') {
      const minor = C.minor || [];
      list = `<div class="th-feed"><div class="tile-kicker th-feed-h">Headline moves</div>${moves.slice(0, 40).map((n) => `<div class="th-feed-row"><small>${esc(n.when)}</small><span>${n.html}</span></div>`).join('') || '<p class="muted th-empty">No transfers yet. Moves by every club appear here.</p>'}
        ${minor.length ? `<div class="tile-kicker th-feed-h">Other moves</div>${minor.slice(0, 40).map((n) => `<div class="th-feed-row minor"><small>${esc(n.when)}</small><span>${n.html}</span></div>`).join('')}` : ''}</div>`;
    } else {
      const head = `<div class="th-row th-headrow" aria-hidden="true"><span></span><span>${tab === 'squad' ? 'Player · role' : 'Player · club'}</span><span class="th-c">Age</span>${tab === 'free' ? '<span class="th-c">Mech.</span><span class="th-c th-m">Resets</span><span class="th-c th-m">Flicks</span>' : '<span class="th-c">3v3</span><span class="th-c th-m">2v2</span><span class="th-c th-m">1v1</span>'}<span class="th-c hide-sm">Pot.</span><span class="th-c">${tab === 'fa' || tab === 'bubble' || tab === 'free' ? 'Asks' : tab === 'squad' ? 'Salary' : 'Value'}</span><span></span></div>`;
      const rows = pool.map((p) => {
        const club = C.teams[p.team || (p.solo && p.soloClub) || ''];
        if (p.fs) return fsRow(p, sel && sel.id === p.id, sl.has(p.id));
        if (p.solo) { const sc = club && teamObj(club.id); return `<button class="th-row ${sel && sel.id === p.id ? 'on' : ''}" data-action="th-sel" data-id="${p.id}">${avatar(p)}<span class="th-who"><b>${p.flag || ''} ${esc(p.name)}</b><small>${club ? `${api.badge(sc, 'sm')}<span>${esc(club.name)} · 1v1${club.id === C.user ? ' (yours)' : ''}</span>` : `<span>Unsigned · ${esc(p.region)} · 1v1 only</span>`}</small></span><span class="th-c">${ageLabel(p)}</span><span class="th-c th-ovr">${p.rating}</span><span class="th-c th-m">${E.modeRating(p, 2)}</span><span class="th-c th-m up th-solo1">${E.modeRating(p, 1)}${formDot(p)}</span><span class="th-c hide-sm">~${p.pot}</span><span class="th-c th-val">${money(soloSalary(p))}</span><span class="th-star"></span></button>`; }
        const sub = tab === 'squad' ? (me.roster.indexOf(p.id) < 3 ? 'Starter' : 'Substitute') + ' · ' + p.contract + 'y left' : club ? `${api.badge(teamObj(p.team), 'sm')}<span>${esc(club.name)}</span>` : p.bub ? `${api.badge(bubObj(bubTeam(p)), 'sm')}<span>${esc(bubTeam(p).name)} · ${esc(bubTeam(p).lg)}</span>` : 'Free agent';
        const val = tab === 'fa' || p.bub ? askingSalary(p, C.user) : tab === 'squad' ? p.salary : valueFor(p);
        return `<button class="th-row ${sel && sel.id === p.id ? 'on' : ''}" data-action="th-sel" data-id="${p.id}">${avatar(p)}<span class="th-who"><b>${p.flag || ''} ${esc(p.name)} ${riseChip(p)}${boTag(p)}</b><small>${sub}</small></span><span class="th-c">${ageLabel(p)}</span><span class="th-c th-ovr">${p.rating}${formDot(p)}</span>${(() => { const r2 = E.modeRating(p, 2), r1 = E.modeRating(p, 1), c = (v) => (v >= p.rating + 3 ? 'up' : v <= p.rating - 4 ? 'down' : ''); return `<span class="th-c th-m ${c(r2)}">${r2}</span><span class="th-c th-m ${c(r1)}">${r1}</span>`; })()}<span class="th-c hide-sm">~${p.pot}</span><span class="th-c th-val">${money(val)}</span><span class="th-star" aria-label="${sl.has(p.id) ? 'Shortlisted' : ''}">${sl.has(p.id) ? '<svg class="ic ic-star-fill" aria-hidden="true"><use href="#i-star-fill"></use></svg>' : ''}</span></button>`;
      }).join('');
      const empty = { shortlist: 'Your shortlist is empty. Select a player and press ☆ Shortlist to track them here.', fa: 'No free agents right now.', bubble: 'No bubble player matches.', scout: 'No players match.', squad: 'Your roster is empty.' }[tab];
      list = `${head}<div class="th-rows">${rows || `<p class="muted th-empty">${empty}</p>`}</div>`;
    }
    let detail;
    if (tab === 'activity') {
      const mine = moves.filter((n) => n.html.includes(esc(me.name)));
      detail = `<div class="th-dbody"><h3 class="fc-h">Window summary</h3>
          <div class="th-grid"><div><small>Moves this career</small><b>${moves.length}</b></div>${V() ? `<div><small>Paid deals this season</small><b>${(C.deals || []).filter((d) => d.season === C.season).length}</b></div>` : `<div><small>Involving you</small><b>${mine.length}</b></div>`}${V() ? '' : `<div><small>Spent this season</small><b>${money(spent)}</b></div><div><small>Budget left</small><b>${money(me.budget)}</b></div>`}</div>
          ${(() => { const big = (C.deals || []).filter((d) => d.season === C.season).sort((a, b) => b.fee - a.fee).slice(0, 6); return `<div class="tile-kicker" style="margin-top:4px">Biggest deals of ${C.season}</div>${big.length ? `<div class="th-deals">${big.map((d, k) => `<div class="th-deal"><span class="th-deal-rk">${k + 1}</span><span class="th-deal-who"><b>${d.flag} ${esc(d.name)} <i>${d.rating}</i></b><small>${esc(d.from)} → ${esc(d.to)}</small></span><b class="th-deal-fee">${money(d.fee)}</b></div>`).join('')}</div>` : '<p class="muted" style="font-size:13px;margin:0">No paid transfers yet this season. Clubs make their moves when the window closes.</p>'}`; })()}
          <div class="th-note">${V() ? (open ? 'The window is open. Clubs make their moves when you close it on the Central tab.' : `The window is closed. It reopens at the ${esc(nextWindowLabel())}.`) : open ? 'The window is open. AI clubs make their moves when you close it, so the best free agents can go quickly.' : `The window is closed. You can still scout and shortlist players; deals reopen at the ${esc(nextWindowLabel())}.`}</div></div>`;
    } else if (!sel) {
      detail = `<div class="th-dbody th-dempty"><span class="th-big-ico" aria-hidden="true">⇄</span><p>Select a player to see their scouting report.</p></div>`;
    } else if (sel.fs) detail = fsDetail(sel, sl.has(sel.id));
    else {
      const p = sel, mine = p.solo ? p.soloClub === C.user : p.team === C.user, club = C.teams[p.team || (p.solo && p.soloClub) || ''], tobj = club ? teamObj(club.id) : null;
      const ph = photoOf(p);
      const idx = me.roster.indexOf(p.id);
      let acts = '';
      if (V()) acts = `<button class="btn" data-action="th-star" data-id="${p.id}">${sl.has(p.id) ? '<svg class="ic ic-star-fill" aria-hidden="true"><use href="#i-star-fill"></use></svg> On your watchlist' : '<svg class="ic ic-star" aria-hidden="true"><use href="#i-star"></use></svg> Watch this player'}</button>`;
      else if (p.solo) { const cur = soloOf(C.user), fee = soloFee(p);
        acts = mine ? `<button class="btn danger" data-action="mk-solo-release" data-id="${p.id}" ${open ? '' : 'disabled'}>Release 1v1 player</button>`
          : `<button class="btn primary" data-action="mk-solo-sign" data-id="${p.id}" ${open && me.budget >= fee ? '' : 'disabled'}>${cur ? 'Replace ' + esc(cur.name) + ' with' : 'Sign as your 1v1 player'}${fee ? ' · ' + money(fee) + ' fee' : ''}</button>`; }
      else if (mine) acts = `${idx >= 3 ? `<button class="btn" data-action="mk-promote" data-id="${p.id}">Make starter</button>` : ''}${open ? `<button class="btn" data-action="mk-extend" data-id="${p.id}">Extend contract</button><button class="btn" data-action="mk-sell" data-id="${p.id}">Find a buyer</button><button class="btn danger" data-action="mk-release" data-id="${p.id}">Release</button>` : ''}`;
      else acts = `<button class="btn primary" data-action="mk-offer" data-id="${p.id}" ${open && roster.length < 4 ? '' : 'disabled'}>${club ? 'Make a bid' : 'Offer a contract'}</button><button class="btn" data-action="th-star" data-id="${p.id}">${sl.has(p.id) ? '<svg class="ic ic-star-fill" aria-hidden="true"><use href="#i-star-fill"></use></svg> Shortlisted' : '<svg class="ic ic-star" aria-hidden="true"><use href="#i-star"></use></svg> Shortlist'}</button>`;
      acts += `<button class="btn" data-action="career-edit-player" data-id="${p.id}">${global.RLIcon ? global.RLIcon('edit') : ''} Edit player</button>`;
      const why = V() ? '' : p.solo ? (open ? `1v1 specialists never play 3v3. Signed as your 1v1 player, ${esc(p.name)} enters the 1v1 Opens and Worlds for your club for ${money(soloSalary(p))} a season (2-year deal)${club && !mine ? `; ${esc(club.name)} want ${money(soloFee(p))} to let them go` : ''}.` : `1v1 deals happen in the transfer windows. Next: the ${esc(nextWindowLabel())}.`) : !mine && !open ? `Deals reopen at the ${esc(nextWindowLabel())}.` : !mine && roster.length >= 4 ? 'Your roster is full: sell or release a player first.' : mine && !open ? 'Contracts, sales and releases open in the next transfer window.' : '';
      detail = `<button class="th-back" data-action="th-top"><svg class="ic ic-up" aria-hidden="true"><use href="#i-up"></use></svg> Back to the list</button><div class="th-dhead" style="--tc:${(tobj && tobj.color) || 'var(--azure)'}">
          <div class="th-dname"><small>${p.solo ? (club ? esc(club.name) + ' · 1v1 player' : '1v1 specialist · unsigned') : club ? esc(club.name) : p.bub ? esc(bubTeam(p).name) + ' · ' + esc(bubTeam(p).lg) : 'Free agent'}</small><b>${esc(p.name)}</b><span>${p.flag || ''} ${esc(p.country || '')} · Age ${ageLabel(p)}${p.region ? ' · ' + esc(p.region) + ' player' : ''}${mine ? ' · ' + (idx < 3 ? 'Starter' : 'Substitute') : ''}${!V() && !mine && p.region && p.region !== userTeam().region ? ` · <i class="th-import" title="2/3 rule: if two of your three starters are ${esc(p.region)} players, your team moves to ${esc(api.regions[p.region] || p.region)} when the window closes.">import for you</i>` : ''}</span></div>
          <div class="th-dovr"><small>3v3 ${seasonTrend(p)}</small><b>${p.rating}</b><span class="th-modes"><span title="2v2 rating">2v2 <b>${E.modeRating(p, 2)}</b></span><span title="1v1 rating">1v1 <b>${E.modeRating(p, 1)}</b></span></span></div>
          <div class="th-dphoto">${ph ? `<img src="${esc(ph)}" alt="${esc(p.name)}" onerror="this.remove()">` : ''}<span>${esc(initialsOf(p.name))}</span></div>
        </div>
        <div class="th-dbody">
          <button type="button" class="pst-strip" ${statAttr(p, club ? club.name : 'Free agent')}><span class="pst-sh"><b>${global.RLStats.styleName(p)}</b><span>All stats ${global.RLIcon ? global.RLIcon('right') : ''}</span></span>${global.RLStats.mini(p)}</button>
          <div class="th-grid">
            <div><small>Market value</small><b>${money(valueFor(p))}</b></div>
            <div><small>${p.solo ? '1v1 salary' : mine ? 'Salary' : 'Asking salary'}</small><b>${money(p.solo ? (mine ? p.salary : soloSalary(p)) : mine ? p.salary : askingSalary(p, C.user))}</b></div>
            <div><small>Potential</small><b>${X() && p.team !== C.user ? (() => { const e = X().potEst(p); return e.lo === e.hi ? e.lo : e.lo + '–' + e.hi; })() : '~' + p.pot}</b></div>
            <div><small>Contract</small><b>${p.solo ? (p.soloClub ? p.contract + ' season' + (p.contract === 1 ? '' : 's') + ' (1v1)' : 'None') : p.team ? p.contract + ' season' + (p.contract === 1 ? '' : 's') : 'None'}</b></div>
            <div><small>Games · goals</small><b>${p.stats.gp} · ${p.stats.g}</b></div>
            <div><small>Assists · saves</small><b>${p.stats.a} · ${p.stats.sv}</b></div>
            <div><small>Form</small><b>${formChip(p)}</b></div>
            <div><small>Match-day rating</small><b>${liveRating(p)} <span class="muted th-mdr">${formBoost(p) ? (formBoost(p) > 0 ? '+' : '') + formBoost(p) + ' form' : 'no form effect'}</span></b></div>
          </div>
          ${ratingHistory(p)}
          ${X() ? `<div class="x-th-pers">${X().persChip(p)}${p.team === C.user ? X().moraleBar(p) : ''}${p.clause ? `<small>Release clause ${money(p.clause)}</small>` : ''}${p.promise ? '<small>Promised a starting spot</small>' : ''}</div>` : ''}
          ${p.bo ? `<p class="bm-line">🚀 Exploded in ${p.bo.s}: from ${p.bo.from} to ${p.bo.to} between the World Championship and the first Major.</p>` : riseOf(p) >= 4 ? `<p class="bm-line">▲ Up ${riseOf(p)} since the World Championship.</p>` : ''}
          <div class="th-note"><span class="th-note-i" aria-hidden="true">!</span><span>${scoutNote(p)}</span></div>
          <div class="th-actions">${acts}</div>
          ${why ? `<p class="help">${why}</p>` : ''}
        </div>`;
    }
    return `<div class="th">
        <div class="th-crumb">Career <span aria-hidden="true">›</span> <b>Transfer hub</b></div>
        ${X() ? X().bidsHTML() : ''}${stats}${tabs}
        <div class="th-main"><section class="fc-panel th-list${tab === 'activity' ? ' th-list-feed' : ''}">${tools}${list}</section><aside class="fc-panel th-detail">${detail}</aside></div>
      </div>`;
  }

  function openOffer(pid) {
    if (X() && !V()) return X().negotiate(pid);
    const p = C.players[pid];
    const me = userTeam();
    const fa = !p.team;
    const fee = fa ? (p.bub ? bubFee(p) : 0) : valueFor(p);
    const ask = askingSalary(p, C.user);
    api.openModal(`${api.modalHead(fa ? 'Sign ' + p.name : 'Bid for ' + p.name, `${p.flag || ''} ${esc(p.country || '')} · age ${ageLabel(p)} · OVR ${p.rating} · ${fa ? 'free agent' : esc(C.teams[p.team].name)}`)}
      <div class="modal-body">
        ${fa ? '' : `<div class="field"><label for="ofFee">Transfer fee to ${esc(C.teams[p.team].name)}</label><input class="input" type="number" id="ofFee" min="0" step="1000" value="${fee}" /><p class="help">Estimated value ${money(fee)}. Clubs rarely sell their best player for less than ~25% over value.</p></div>`}
        <div class="field"><label for="ofSal">Salary per season</label><input class="input" type="number" id="ofSal" min="0" step="1000" value="${ask}" /><p class="help">${esc(p.name)} is asking for about ${money(ask)}.</p></div>
        <div class="field"><label for="ofYears">Contract length</label><select class="select" id="ofYears"><option value="1">1 season</option><option value="2" selected>2 seasons</option><option value="3">3 seasons</option></select></div>
        <p class="help">Budget ${money(me.budget)} · roster ${me.roster.length}/4${me.roster.length >= 4 ? ' · release or sell a player first' : ''}.</p>
      </div>
      <div class="modal-foot"><button class="btn" data-action="career-market">Back</button><button class="btn primary" data-action="mk-submit" data-id="${pid}" ${me.roster.length >= 4 ? 'disabled' : ''}>${fa ? 'Offer contract' : 'Submit bid'}</button></div>`, { size: 'sm', onClose: api.render });
  }
  function submitOffer(pid) {
    const p = C.players[pid];
    const me = userTeam();
    const fa = !p.team;
    const fee = fa ? (p.bub ? bubFee(p) : 0) : Math.max(0, +document.getElementById('ofFee').value || 0);
    const sal = Math.max(0, +document.getElementById('ofSal').value || 0);
    const years = +document.getElementById('ofYears').value;
    if (me.roster.length >= 4) return api.toast('Your roster is full (4).');
    if (fee + sal > me.budget) return api.toast('Not enough budget for the fee plus the first season of salary.');
    const ask = askingSalary(p, C.user);
    if (!fa) {
      const seller = C.teams[p.team];
      const best = seller.roster.map((id) => C.players[id]).sort((a, b) => b.rating - a.rating)[0];
      const need = valueFor(p) * (best && best.id === p.id ? 1.25 : 1) * rnd(0.92, 1.12);
      if (fee < need) { api.toast(`${seller.name} rejected ${money(fee)}.`); return; }
    }
    const gap = minTierFor(p) - tierOf(C.user);
    const reluctance = (p.rating >= 85 && ovr(C.user) < (p.team ? ovr(p.team) : 80) - 8 ? 1.5 : 1) * (gap > 0 ? 1 + gap * diff().gap : 1);
    if (sal < ask * 0.92 * reluctance) { api.toast(gap > 0 ? `${p.name} wants a bigger club than ${aTier(tierOf(C.user))} org. It would take about ${money(Math.round(ask * reluctance / 1000) * 1000)} a season.` : `${p.name} turned down ${money(sal)} a season.`); return; }
    const from = p.team;
    me.budget -= fee; C.seasonFin.transfers += fee;
    if (from) { C.teams[from].budget += fee; }
    if (from) recordDeal(p, from, C.user, fee);
    joinTeam(pid, C.user, sal, years);
    if (from) aiFill(from);
    news('transfer', `<b>${esc(p.name)}</b> signs for ${esc(me.name)}${from ? ` from ${esc(C.teams[from].name)} for ${money(fee)}` : ' as a free agent'}.`, { pid, from: from || null, to: C.user, fee });
    bump(); save();
    api.toast(`${p.name} signed!`);
    api.state.ui.thTab = 'squad'; api.state.ui.thSel = pid;
    openMarket();
  }

  /* ---------------- fast-forward: simulate step after step up to a target ---------------- */
  const FF = { nl: ['Next event', (s) => s.type === 'nl' && (!RT() || RT().stop(s.key))], major: ['Next Major', (s) => s.type === 'major'], worlds: ['Worlds', (s) => s.type === 'worlds'], review: ['Season end', (s) => s.type === 'review'] }; // (in a grassroots career it always stops at your league)
  /* ---------------- calendar (FIFA-style): every step has dates; Continue moves day by day ---------------- */
  // [month, day] of start and end; months after November belong to the season's first calendar year (December of S-1)
  const CAL = { pre: [[12, 1], [12, 8]], ko: [[12, 9], [12, 13]], o1: [[1, 15], [1, 18]], o2: [[2, 5], [2, 8]], o3: [[2, 26], [3, 1]], m1: [[3, 19], [3, 22]], mid: [[3, 23], [4, 12]], fs1: [[4, 14], [4, 14]],
    o4: [[4, 16], [4, 19]], o5: [[5, 7], [5, 10]], o6: [[5, 28], [5, 31]], m2: [[6, 18], [6, 21]], d1: [[7, 3], [7, 5]], d2: [[7, 10], [7, 12]], ewc: [[8, 13], [8, 16]], lcq: [[8, 27], [8, 30]],
    wd1: [[9, 8], [9, 8]], wd2: [[9, 9], [9, 9]], w: [[9, 10], [9, 13]], cups: [[10, 8], [10, 11]], fs2: [[10, 24], [10, 25]], enc: [[11, 5], [11, 8]], fifae: [[11, 19], [11, 22]], review: [[11, 28], [11, 30]] };
  const pad2 = (n) => String(n).padStart(2, '0');
  const isoOf = (season, md) => (md[0] === 12 ? season - 1 : season) + '-' + pad2(md[0]) + '-' + pad2(md[1]);
  const calRange = (st, season) => { const c = ((C && C.cal) || CAL)[st.key]; return c ? [isoOf(season || C.season, c[0]), isoOf(season || C.season, c[1])] : null; };
  const dayMs = 86400000;
  const toD = (iso) => new Date(iso + 'T12:00:00Z');
  const addDays = (iso, n) => new Date(toD(iso).getTime() + n * dayMs).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((toD(b) - toD(a)) / dayMs);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const fmtDate = (iso, long) => { const d = toD(iso); return (long ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()] + ' ' : '') + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()].slice(0, long ? 99 : 3) + (long ? ' ' + d.getUTCFullYear() : ''); };
  /** Keep the career date inside the current step: never before it starts. */
  function calSync() {
    if (!C) return;
    const r = calRange(step()); if (!r) return;
    const prev = SCH()[C.step - 1] && calRange(SCH()[C.step - 1]);
    // a new save starts on the step's first day; afterwards the date only moves past what has already happened,
    // so the days between events still pass one by one on the Advance strip
    if (!C.date) C.date = prev ? addDays(prev[1], 1) : r[0];
    if (prev && C.date <= prev[1]) C.date = step().type === 'window' ? r[0] : addDays(prev[1], 1);
    if (C.date > r[1]) C.date = r[1];
  }
  const calTypeOf = (st) => st.type === 'window' ? 'window' : st.type === 'kickoff' ? 'kickoff' : st.type === 'major' ? 'major' : st.type === 'worlds' ? 'worlds' : st.type === 'open' || st.type === 'lcq' ? 'open' : st.type === 'ewc' ? 'ewc' : st.type === 'nation' ? 'nation' : st.type === 'cup' ? 'cup' : st.type === 'show' ? 'show' : st.type === 'review' ? 'review' : 'side';
  const userOn = () => !V() && C.user && C.teams[C.user];
  /** Can this step be played day by day? Club events your team is in (Opens, Kick-Off, Majors, EWC, Worlds). */
  function calDaily(st) {
    if (!userOn() || P()) return false;
    if (st.type === 'cup') return !!cupOf(C.user); // your own off-season cup is played day by day
    if (!['open', 'lcq', 'kickoff', 'major', 'ewc', 'worlds'].includes(st.type)) return false;
    return true;
  }
  const liveT = () => { const T = api.state.T; return T && T.career && T.career.season === C.season && T.career.step === C.step && !T.career.recorded && sameSlot(T) ? T : null; };
  /** Start the event in the background (the same tournament the event screen shows) so it can be played day by day. */
  function calPrepare() {
    const st = step(), cup = st.type === 'cup' ? cupOf(C.user) : null, reg = cup ? cup.id : homeReg(), ev = eventCfg(st, reg);
    if (st.type === 'open') noteQualifier(ev, eventTitle(st, reg));
    if (!ev.cfg.teams.includes(C.user)) return null; // not in it: simulated in one go
    ev.cfg.managed = C.user;
    const tk = cup ? 'cup-' + cup.id : themeKeyFor(st);
    const T = api.prepare(ev.cfg, eventTitle(st, reg), Object.assign({ career: { season: C.season, step: C.step } }, tk ? { theme: tk } : {}, X() ? X().tacticFor(cup ? 'open' : st.type) : {}));
    // how many series the event has (a quick dry run), so the matches spread over its days
    const dry = simInstant(JSON.parse(JSON.stringify(ev.cfg)), null);
    T.calTotal = Object.values(dry.matches).filter((m) => m.result && !m.result.bye).length || 1;
    T.calDate = {};
    api.saveApp();
    return T;
  }
  const doneCount = (T) => Object.values(T.matches).filter((m) => m.result && !m.result.bye).length;
  /** Play today's matches of the live event; stop at your own match (FIFA match day). */
  function calSimDay(T) {
    const st = step(), r = calRange(step()), n = daysBetween(r[0], r[1]) + 1, i = Math.max(0, Math.min(n - 1, daysBetween(r[0], C.date)));
    const target = i >= n - 1 ? Infinity : Math.ceil(T.calTotal * (i + 1) / n);
    let guard = 0;
    while (guard++ < 4000 && doneCount(T) < target && !T.finished) {
      const ready = E.readyMatches(T); if (!ready.length) break;
      const day = Math.min(...ready.map((m) => m.day)), round = ready.filter((m) => m.day === day);
      const mine = round.find((m) => m.a === C.user || m.b === C.user);
      const others = round.filter((m) => m !== mine);
      for (const m of others) { if (doneCount(T) >= target) break; if (E.isReady(m)) { E.commitResult(T, m, E.simSeries(T, m, api.getTeam)); T.calDate[m.id] = C.date; } }
      if (mine && doneCount(T) < target && E.isReady(mine)) { C.calPending = mine.id; break; }
      if (!others.length && !mine) break;
    }
    api.saveApp();
    if (T.finished) { delete C.calPending; recordFromT(T); return 'done'; }
    if (C.calPending) { save(); return 'match'; }
    return 'day';
  }
  function pendingMatch() { const T = liveT(); if (!T || !C.calPending) return null; const m = T.matches[C.calPending]; if (!m || m.result) { delete C.calPending; return null; } return { T, m }; }
  /** Simulate your match on match day, then let the rest of the day play out. */
  function calSimMine() {
    const pm = pendingMatch(); if (!pm) return;
    E.commitResult(pm.T, pm.m, E.simSeries(pm.T, pm.m, api.getTeam)); pm.T.calDate[pm.m.id] = C.date;
    const r = pm.m.result, won = r.winner === C.user, opp = C.teams[pm.m.a === C.user ? pm.m.b : pm.m.a];
    delete C.calPending;
    api.toast(`${won ? 'Win' : 'Defeat'}: ${pm.m.a === C.user ? r.sa + '-' + r.sb : r.sb + '-' + r.sa} against ${opp ? opp.name : 'your opponent'}.`);
    const res = calSimDay(pm.T);
    const rr = calRange(step());
    if (res === 'day' && rr && C.date < rr[1]) C.date = addDays(C.date, 1);
    save();
  }
  /** Everything on the calendar this season: events, windows and your results. */
  function calItems(season) {
    return SCH().map((st, i) => { const r = calRange(st, season); return r ? { st, i, from: r[0], to: r[1], type: calTypeOf(st) } : null; }).filter(Boolean);
  }
  function myFixtures() {
    const out = (C.fixtures || []).filter((f) => f.season === C.season).slice();
    const T = liveT();
    if (T && T.calDate) Object.values(T.matches).forEach((m) => { if (m.result && !m.result.bye && (m.a === C.user || m.b === C.user) && T.calDate[m.id]) { const me = m.a === C.user; out.push({ date: T.calDate[m.id], opp: me ? m.b : m.a, sa: me ? m.result.sa : m.result.sb, sb: me ? m.result.sb : m.result.sa, won: m.result.winner === C.user, ev: T.title || '' }); } });
    return out;
  }
  function calendarHTML() {
    const ui = api.state.ui, today = C.date || calRange(step())[0];
    const base = toD(today); let y = base.getUTCFullYear(), mo = base.getUTCMonth() + (ui.calOff || 0);
    y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12;
    const first = y + '-' + pad2(mo + 1) + '-01', startW = (toD(first).getUTCDay() + 6) % 7, nDays = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    const items = calItems(C.season).concat(calItems(C.season + 1).filter((x) => x.st.key === 'pre' || x.st.key === 'ko'));
    const fx = myFixtures(), pm = pendingMatch();
    const cells = [];
    for (let k = 0; k < startW; k++) cells.push('<div class="cal-d out"></div>');
    for (let d = 1; d <= nDays; d++) {
      const iso = y + '-' + pad2(mo + 1) + '-' + pad2(d);
      const its = items.filter((x) => iso >= x.from && iso <= x.to);
      const win = its.find((x) => x.type === 'window');
      const evs = its.filter((x) => x.type !== 'window');
      const f = fx.filter((x) => x.date === iso);
      const mine = pm && iso === today ? pm.m : null;
      const past = iso < today;
      cells.push(`<div style="--i:${startW + d - 1}" class="cal-d ${iso === today ? 'today' : ''} ${past ? 'past' : ''} ${win ? 'win' : ''}" ${evs.length ? `title="${esc(evs.map((x) => x.st.name).join(', '))}"` : ''}>
        <span class="cal-n">${d}</span>
        ${evs.map((x) => `<span class="cal-ev t-${x.type} ${x.from === iso || d === 1 ? 'first' : ''}">${x.from === iso || d === 1 ? esc(x.st.short) : ''}</span>`).join('')}
        ${fsCal(iso)}${win && (win.from === iso || win.to === iso) ? `<span class="cal-win">${win.to === iso ? 'Deadline' : 'Window opens'}</span>` : ''}
        ${f.map((x) => { const o = C.teams[x.opp]; return `<span class="cal-fx ${x.won ? 'w' : 'l'} ${iso === today || iso === addDays(today, -1) ? 'fresh' : ''}">${x.won ? 'W' : 'L'} ${x.sa}-${x.sb} <i>${esc(o ? o.tag || o.name.slice(0, 4) : '?')}</i></span>`; }).join('')}
        ${mine ? (() => { const o = C.teams[mine.a === C.user ? mine.b : mine.a]; return `<span class="cal-fx next">vs <i>${esc(o ? o.tag || o.name.slice(0, 4) : '?')}</i></span>`; })() : ''}
      </div>`);
    }
    const upcoming = items.filter((x) => x.to >= today).slice(0, 5);
    return `<div class="fc-panel-body cal">
      <div class="cal-head"><button class="fc-arrow" data-action="career-cal-month" data-v="-1" aria-label="Previous month">‹</button><h3 class="fc-h">${MONTHS[mo]} ${y}</h3><button class="fc-arrow" data-action="career-cal-month" data-v="1" aria-label="Next month">›</button>${ui.calOff ? '<button class="btn sm" data-action="career-cal-month" data-v="0">Today</button>' : ''}<span class="cal-today">Today · <b>${esc(fmtDate(today, true))}</b></span></div>
      <div class="cal-grid" data-month="${y}-${pad2(mo + 1)}">${WDAYS.map((w) => `<div class="cal-w">${w}</div>`).join('')}${cells.join('')}</div>
      <div class="cal-legend"><span class="t-window">Transfer window</span><span class="t-kickoff">Kick-Off</span><span class="t-open">Open</span><span class="t-major">Major</span><span class="t-ewc">EWC</span><span class="t-worlds">Worlds</span><span class="t-side">1v1 / 2v2</span><span class="t-cup">Cups</span><span class="t-show">Feer 1v1</span><span class="t-nation">National teams</span></div>
      <div class="cal-agenda"><small>Coming up</small>${upcoming.map((x) => `<div class="cal-ag ${x.i === C.step ? 'now' : ''}"><span class="cal-ag-d">${esc(fmtDate(x.from))}${x.to !== x.from ? ' – ' + esc(fmtDate(x.to)) : ''}</span><span class="cal-dot t-${x.type}"></span><b>${esc(x.st.name)}</b>${hostCity(x.st) && x.i >= C.step ? `<small>${esc(hostCity(x.st))}</small>` : ''}</div>`).join('')}</div>
    </div>`;
  }
  /* ---- Central hub tiles (FIFA-style): notifications and a compact standings table ---- */
  const SENDER = { career: 'Chief Executive', trophy: 'Board of directors', transfer: 'Transfers', rumour: 'Scouting network', scene: 'League office', info: 'RLCS', board: 'Board of directors' };
  function notifItems() {
    const out = [], pm = pendingMatch();
    if (P() && P().needsClub && P().needsClub()) out.push({ from: 'Your agent', text: '[Offers] Clubs want to sign you. Pick one in the Season tab.', act: 'career-tab', v: 'season', ic: 'person' });
    if (pm) { const o = C.teams[pm.m.a === C.user ? pm.m.b : pm.m.a]; out.push({ from: 'Match day', text: `[${esc(pm.m.roundName || 'Match')}] vs ${esc(o ? o.name : '')}`, act: 'career-cal-sim-ask', ic: 'play' }); }
    ((C.x && C.x.bids) || []).filter((b) => C.players[b.pid] && C.players[b.pid].team === C.user && C.teams[b.from]).forEach((b) => out.push({ from: C.teams[b.from].name, text: `[Offer] ${money(b.fee)} for ${esc(C.players[b.pid].name)}`, act: 'x-bidopen', id: b.pid, ic: 'mail' }));
    (C.news || []).slice(0, 6).forEach((n, i) => { const t = String(n.html).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); out.push({ from: SENDER[n.kind] || 'Inbox', text: `[${esc(n.kind === 'transfer' ? 'Transfer' : n.kind === 'trophy' ? 'Trophy' : n.kind === 'rumour' ? 'Rumour' : 'Info')}] ${esc(t.length > 70 ? t.slice(0, 68) + '…' : t)}`, act: 'career-view', v: 'news', ic: 'mail', unread: i < unreadCount() }); });
    return out.slice(0, 5);
  }
  /** While you are still in the current event: your next match (Play / Sim on match day) in place of the notifications. */
  function matchTile() {
    if (V() || !C.user) return '';
    const T = liveT(); if (!T || T.finished) return '';
    const mineId = (T.teams || []).find((id) => id === C.user || sideHas(id, C.user));
    if (!mineId) return '';
    const pm = pendingMatch(), all = Object.values(T.matches || {});
    const m = pm ? pm.m : all.find((x) => !x.result && (x.a === mineId || x.b === mineId));
    if (!m) return '';
    const done = all.filter((x) => x.result && x.a && x.b && !x.result.bye && (x.result.sa + x.result.sb) > 0 && (x.a === mineId || x.b === mineId)), w = done.filter((x) => x.result.winner === mineId).length;
    const oppId = m.a === mineId ? m.b : m.a, me = teamObj(mineId), o = oppId ? teamObj(oppId) : null;
    const today = !!pm;
    return `<section class="fc-panel hub-tile hub-play${today ? ' today' : ''}"><div class="hub-h"><h3>${today ? 'Match day' : 'Next match'}</h3><span class="hub-play-rec" title="Your series in this event">${done.length ? `${w}W · ${done.length - w}L` : 'First match'}</span></div>
      <small class="hub-play-ev">${esc(T.title || step().name)} · ${esc(m.label || m.roundName || '')}${m.bo ? ' · Bo' + m.bo : ''}</small>
      <div class="hub-play-vs"><span>${api.badge(me, 'lg')}<b>${esc(me ? me.name : '')}</b><small>${me ? me.ovr + ' OVR' : ''}</small></span><i>vs</i><span>${o ? api.badge(o, 'lg') : '<span class="hub-tbd">?</span>'}<b>${o ? esc(o.name) : 'To be decided'}</b><small>${o ? o.ovr + ' OVR' : 'waiting on a result'}</small></span></div>
      <div class="hub-play-act">${today ? `<button class="btn primary" data-action="career-cal-play">${global.RLIcon ? global.RLIcon('play') : ''} Play match</button><button class="btn" data-action="career-cal-sim">Sim match</button>` : `<button class="btn primary" data-action="career-cal-continue">${global.RLIcon ? global.RLIcon('right') : ''} Advance to match day</button>`}</div></section>`;
  }
  function notifTile() {
    if (V() && !P()) return '';
    const items = notifItems(), ui = api.state.ui, k = Math.min(items.length - 1, Math.max(0, ui.notiIdx || 0)), it = items[k];
    const unread = unreadCount();
    return `<section class="fc-panel hub-tile hub-noti"><div class="hub-h"><h3>Notifications</h3>${unread ? `<span class="hub-count">${Math.min(99, unread)}</span>` : ''}</div>
      ${it ? `<button class="hub-noti-b" data-action="${it.act}" ${it.id ? `data-id="${esc(it.id)}"` : ''} ${it.v ? `data-v="${it.v}"` : ''} key="${k}"><span class="hub-env ${it.unread || it.act !== 'career-view' ? 'new' : ''}">${global.RLIcon ? global.RLIcon(it.ic) : '✉'}</span><b>${esc(it.from)}</b><small>${it.text}</small></button>` : '<p class="muted">No messages.</p>'}
      ${items.length > 1 ? `<div class="hub-dots">${items.map((_, i) => `<button class="${i === k ? 'on' : ''}" data-action="career-noti" data-v="${i}" aria-label="Message ${i + 1}"></button>`).join('')}</div>` : ''}</section>`;
  }
  function standTile(reg, table, slots, key, lcqSet, wqSet) {
    lcqSet = lcqSet || [];
    const ui = api.state.ui, per = 6, pages = Math.max(1, Math.min(4, Math.ceil(table.length / per)));
    const meIdx = table.indexOf(C.user);
    let pg = ui.stPg == null ? (meIdx >= 0 ? Math.min(pages - 1, Math.floor(meIdx / per)) : 0) : Math.min(pages - 1, ui.stPg);
    const rows = table.slice(pg * per, pg * per + per);
    return `<section class="fc-panel hub-tile hub-stand"><div class="hub-h"><h3>Standings</h3><button class="hub-reg" data-action="career-view" data-v="standings">${esc(reg)}</button></div>
      <table class="hub-st" key="${pg}"><thead><tr><th></th><th class="l"></th><th>OVR</th><th>PTS</th></tr></thead><tbody>${rows.map((id, i) => { const n = pg * per + i, tt = teamObj(id); return `<tr class="${id === C.user ? 'me' : ''} ${(wqSet ? wqSet.includes(id) : n < slots) ? 'q' : ''}${lcqSet.includes(id) ? ' lcq' : ''}" style="--i:${i}"><td class="pos">${n + 1}</td><td class="l"><span class="tcell">${api.badge(tt, 'sm')}<span>${esc(tt.name)}</span></span></td><td>${tt.ovr}</td><td><b>${C.points[id][key]}</b></td></tr>`; }).join('')}</tbody></table>
      <div class="hub-dots">${Array.from({ length: pages }, (_, i) => `<button class="${i === pg ? 'on' : ''}" data-action="career-stpg" data-v="${i}" aria-label="Page ${i + 1}"></button>`).join('')}</div></section>`;
  }
  /* ---- calendar animation: days tick by, the strip slides, the month grid cascades in ---- */
  let advPrev = null, calPrevMonth = null, advIntro = true;
  function calAnimate(app) {
    if (!C || !C.date) return;
    const strip = app.querySelector('.adv'), today = C.date, prev = advPrev;
    advPrev = today;
    if (strip && advIntro) { strip.classList.add('adv-intro'); advIntro = false; }
    const grid = app.querySelector('.cal-grid');
    if (grid) { const mk = (grid.dataset.month || ''); if (mk !== calPrevMonth) { grid.classList.add('cal-in'); grid.classList.toggle('cal-back', calPrevMonth && mk < calPrevMonth); calPrevMonth = mk; } }
    if (!strip || !prev || prev === today || reduceMotion()) return;
    const gap = daysBetween(prev, today);
    if (gap <= 0 || gap > 120) return;
    if (gap === 1) { strip.classList.add('adv-go'); return; } // one day at a time: just the slide
    strip.classList.add('adv-go');
    // the big date counts up through the days that pass
    const num = strip.querySelector('.adv-day.today .adv-num'), wd = strip.querySelector('.adv-day.today .adv-wd');
    if (!num) return;
    const steps = Math.min(gap, 24), dur = Math.min(1100, 260 + gap * 45), t0 = performance.now();
    const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const tick = (now) => {
      const f = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - f, 3);
      const iso = addDays(prev, Math.round(gap - (1 - e) * steps * (gap / steps)));
      const d = toD(f >= 1 ? today : iso);
      num.textContent = d.getUTCDate(); if (wd) wd.textContent = WD[d.getUTCDay()];
      num.classList.toggle('ticking', f < 1);
      if (f < 1 && document.body.contains(num)) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  /** FIFA-style Advance strip: today and the next four days, click to advance. */
  function advanceStrip(what) {
    if (!C.date) calSync();
    const st = step(), today = C.date, r = calRange(st);
    if (!r || st.type === 'review' || C.sacked) return '';
    const items = calItems(C.season).concat(calItems(C.season + 1).filter((x) => x.st.key === 'pre'));
    const pm = pendingMatch(), T = liveT();
    const nextEv = items.find((x) => x.type !== 'window' && x.from > today);
    const win = items.find((x) => x.type === 'window' && today >= x.from && today <= x.to);
    const d0 = toD(today);
    const cols = [0, 1, 2, 3, 4].map((k) => {
      const iso = addDays(today, k), d = toD(iso);
      const its = items.filter((x) => iso >= x.from && iso <= x.to);
      const ev = its.find((x) => x.type !== 'window'), w = its.find((x) => x.type === 'window');
      let inner = '';
      if (k === 0 && pm) {
        const o = teamObj(pm.m.a === C.user ? pm.m.b : pm.m.a);
        inner = `<span class="adv-badge pop">${api.badge(o, 'sm')}</span><span class="adv-lab">${esc((pm.m.roundName || 'Match').replace(/ · .*/, ''))}</span>`;
      } else if (ev) {
        const first = iso === ev.from, mine = ev.st.type === 'review' ? false : true;
        const fx = myFixtures().filter((f) => f.date === iso);
        inner = fx.length ? `<span class="adv-badge">${api.badge(teamObj(fx[fx.length - 1].opp), 'sm')}</span><span class="adv-lab ${fx[fx.length - 1].won ? 'w' : 'l'}">${fx[fx.length - 1].won ? 'Won' : 'Lost'} ${fx[fx.length - 1].sa}-${fx[fx.length - 1].sb}</span>`
          : `<span class="adv-ev t-${ev.type}">${ev.type === 'major' || ev.type === 'worlds' || ev.type === 'kickoff' || ev.type === 'ewc' ? '<svg class="ic ic-trophy" aria-hidden="true"><use href="#i-trophy"></use></svg>' : ''}</span><span class="adv-lab">${esc(ev.st.short)}${first || !mine ? '' : ''}</span>`;
      } else if (k === 0 && w && ((C.x && C.x.bids) || []).some((b) => b.day === iso)) {
        const bd = C.x.bids.filter((b) => b.day === iso).slice(-1)[0];
        inner = `<span class="adv-badge pop">${api.badge(teamObj(bd.from), 'sm')}</span><span class="adv-lab offer">Offer · ${esc(C.players[bd.pid] ? C.players[bd.pid].name : '')}</span>`;
      } else if (w && iso === w.to) inner = `<span class="adv-ev t-window"><svg class="ic ic-swap" aria-hidden="true"><use href="#i-swap"></use></svg></span><span class="adv-lab">Deadline</span>`;
      else if (w && iso === w.from) inner = `<span class="adv-ev t-window"><svg class="ic ic-swap" aria-hidden="true"><use href="#i-swap"></use></svg></span><span class="adv-lab">Window opens</span>`;
      return `<div class="adv-day ${k === 0 ? 'today' : ''} ${w ? 'win' : ''}" style="--i:${k}"><span class="adv-wd">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]}</span><span class="adv-num">${d.getUTCDate()}</span>${inner}</div>`;
    }).join('');
    const right = `<span class="adv-month">${win ? '<svg class="ic ic-swap" aria-hidden="true"><use href="#i-swap"></use></svg> ' : ''}${MONTHS[d0.getUTCMonth()].slice(0, 3).toUpperCase()} ${d0.getUTCFullYear()}</span><small>${win ? 'Deadline ' + esc(fmtDate(win.to).toUpperCase()) : nextEv ? esc(nextEv.st.short) + ' · ' + esc(fmtDate(nextEv.from).toUpperCase()) : ''}</small>`;
    const label = pm ? 'Match day' : calRunning ? 'Advancing' : 'Advance';
    return `<div class="adv ${pm ? 'adv-match' : ''} ${calRunning ? 'adv-run' : ''}">
      <button class="adv-hit" data-action="career-cal-continue" aria-label="${pm ? 'Match day: play or simulate your match' : calRunning ? 'Stop advancing' : 'Advance the calendar'}"></button>
      <div class="adv-top"><div class="adv-tl"><h2>${label}</h2>${what ? `<span class="adv-what">${esc(what)} <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></span>` : ''}</div><div class="adv-right">${right}</div></div>
      <div class="adv-days">${cols}</div>
    </div>`;
  }
  /** The Continue block at the top of the side card. */
  /** What the next Advance does, in words. */
  function calWhat() {
    if (!C.date) calSync();
    const st = step(), r = calRange(st), today = C.date, T = liveT();
    if (!r || st.type === 'review' || C.sacked) return null;
    if (calRunning) return { what: 'Click to stop', sub: 'Days pass one by one. It stops on deadline day, when an offer comes in, when an event starts and on your match days.' };
    if (pendingMatch()) return { what: 'Play or simulate your match', sub: '' };
    if (st.type === 'window') return C.date < r[1] ? { what: 'Advance to deadline day', sub: `The window closes on ${fmtDate(r[1], true)} (${daysBetween(today, r[1])} day${daysBetween(today, r[1]) === 1 ? '' : 's'}). Days pass one by one; clubs make deals along the way.` } : { what: 'Close the window', sub: 'Deadline day. AI clubs complete their deals when the window closes.' };
    if (today < r[0]) return { what: 'Advance to ' + st.short, sub: `${st.name} starts ${fmtDate(r[0], true)} (${daysBetween(today, r[0])} day${daysBetween(today, r[0]) === 1 ? '' : 's'} away).` };
    if (!calDaily(st)) return { what: 'Play ' + st.short, sub: `${st.name} · ${fmtDate(r[0])}${r[1] !== r[0] ? ' – ' + fmtDate(r[1]) : ''}. The results come in when you advance.` };
    const n = daysBetween(r[0], r[1]) + 1, i = daysBetween(r[0], today) + 1;
    return { what: T ? 'Advance · day ' + Math.min(i, n) + ' of ' + n : 'Start ' + st.short, sub: T ? `${doneCount(T)} series played. Days run on until your next match.` : `Day 1 of ${n}. Matches run day by day and stop on your match days.` };
  }
  /** The side card: the match card on match days, otherwise a short note on what Advance will do. */
  function calNextHTML() {
    const w = calWhat(); if (!w) return '';
    const st = step(), today = C.date, pm = pendingMatch();
    if (pm) {
      const m = pm.m, o = teamObj(m.a === C.user ? m.b : m.a), me = teamObj(C.user);
      return `<div class="cal-match"><small>Match day · ${esc(fmtDate(today, true))}</small><b class="cal-mt">${esc(pm.T.title || st.name)}</b><span class="cal-round">${esc(m.label || m.roundName || '')} · Bo${m.bo}</span>
        <div class="cal-vs">${api.badge(me, 'lg')}<span>vs</span>${api.badge(o, 'lg')}</div><div class="cal-vsn"><b>${esc(me.name)}</b><b>${esc(o.name)}</b></div><div class="cal-vsn"><small>${me.ovr} OVR</small><small>${o.ovr} OVR</small></div>
        <div class="action-row"><button class="btn primary" data-action="career-cal-play">${global.RLIcon ? global.RLIcon('play') : ''} Play match</button><button class="btn" data-action="career-cal-sim">Sim match</button></div></div>`;
    }
    return `<div class="cal-next"><small>${esc(fmtDate(today, true))}</small><p class="help">${esc(w.sub)}</p></div>`;
  }
  /* ---- Advance runs day by day: the date ticks on until something happens ---- */
  let calRunning = false, calRunTimer = null, calOffer = null;
  function calStop(msg) { calRunning = false; clearTimeout(calRunTimer); calRunTimer = null; if (C) save(); if (msg) api.toast(msg); api.render(); }
  /** One day of the calendar. Returns a stop reason, or null to keep going. */
  function calStepDay() {
    const st = step(), r = calRange(st);
    if (!r || st.type === 'review' || C.sacked) return 'review';
    if (st.type === 'window') {
      if (C.date < r[1]) {
        C.date = addDays(C.date, 1); windowDay();
        const bid = X() && userOn() && !P() ? X().dailyBid(C.date, addDays(C.date, 5)) : null;
        if (bid) { calOffer = bid.pid; return 'offer'; }
        return C.date >= r[1] ? 'deadline' : null;
      }
      if (P() && P().needsClub()) { api.toast('Sign with a club first: pick an offer in Next up.'); return 'blocked'; }
      if (userOn() && userTeam().roster.length < 3) { api.toast('You need at least three players. Sign someone in the transfer market.'); return 'blocked'; }
      aiWindow(); relocateClubs(); applyRegionRule(); advance(); return 'closed';
    }
    if (C.date < r[0]) { C.date = addDays(C.date, 1); return C.date >= r[0] ? 'start' : null; }
    if (userOn() && userTeam().roster.length < 3) { api.toast('You need at least three players. Sign someone in the transfer market.'); return 'blocked'; }
    if (st.type === 'nl' && RT() && RT().stop(st.key)) { playEvent(); return 'league'; } // (your own league is never played behind your back)
    if (!calDaily(st)) { runStep(null); return 'event'; }
    if (pendingMatch()) return 'match';
    let T = liveT();
    if (!T) {
      const other = api.state.T;
      if (other && !other.career && !other.finished) { api.openModal(`${api.modalHead('Replace your custom tournament?', 'Your career event runs in the same place as custom tournaments. Continuing deletes the unfinished custom tournament.')}<div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="career-cal-force">Continue career</button></div>`, { size: 'sm' }); return 'blocked'; }
      T = calPrepare();
      if (!T) { runStep(null); return 'event'; }
    }
    const res = calSimDay(T);
    if (res === 'done') return 'event';
    if (res === 'match') return 'match';
    if (C.date < r[1]) C.date = addDays(C.date, 1);
    return null;
  }
  /** Players whose club does not list them (left over from roster changes) rejoin it if there is room, or become free agents. */
  function fixOrphans() {
    if (!C) return 0; let n = 0;
    Object.values(C.players).forEach((p) => {
      const t = p.team && C.teams[p.team];
      if (p.team && !t) { p.team = null; if (!C.fa.includes(p.id)) C.fa.push(p.id); n++; return; }
      if (!t || t.roster.includes(p.id)) return;
      n++;
      if (t.roster.length < 4) t.roster.push(p.id); else { p.team = null; if (!C.fa.includes(p.id)) C.fa.push(p.id); }
    });
    return n;
  }
  /** AI clubs bid for each other's players on window days: some bids are accepted, others turned down. */
  function aiDailyBids() {
    let n = Math.random() < 0.55 ? 1 : Math.random() < 0.5 ? 2 : 0;
    { const mk = advK('market'); if (Math.random() < Math.abs(mk - 1)) n = Math.max(0, n + (mk > 1 ? 1 : -1)); } // Advanced settings: transfer market
    for (let k = 0; k < n; k++) {
      const buyer = pick(Object.keys(C.teams).filter((id) => !sceneLocked(id) && C.teams[id].roster.length >= 3 && C.teams[id].budget > 60000));
      if (!buyer) continue;
      const bt = C.teams[buyer], starters = startersOf(buyer), weakest = starters.slice().sort((a, b) => a.rating - b.rating)[0];
      if (!weakest) continue;
      // a clear upgrade they can (nearly) afford, from a club in their region or one their 2/3 rule allows
      const pool = Object.values(C.players).filter((p) => p.team && p.team !== buyer && !sceneLocked(p.team) && C.teams[p.team] && !p.pro && p.rating >= weakest.rating + 3 && p.rating <= weakest.rating + 12 &&
        valueFor(p) <= bt.budget * 1.1 && (p.lastMove || '') !== C.season + '|' + C.step && keepsRegion(buyer, p, weakest) && (C.teams[p.team].region === bt.region || Math.random() < 0.15));
      if (!pool.length) continue;
      const p = pick(pool.sort((a, b) => b.rating - a.rating).slice(0, 6)), seller = p.team, st = C.teams[seller];
      const value = valueFor(p), fee = Math.round(Math.min(bt.budget, value * rnd(0.82, 1.2)) / 1000) * 1000;
      const isStar = startersOf(seller).slice().sort((a, b) => b.rating - a.rating)[0] === p;
      const want = value * (isStar ? rnd(1.05, 1.3) : rnd(0.9, 1.1)) * (p.contract <= 1 ? 0.85 : 1);
      if (fee < want) {
        if (p.rating >= 80 || Math.random() < 0.4) minorMove(`${esc(st.name)} turn down a ${money(fee)} bid from ${esc(bt.name)} for <b>${esc(p.name)}</b> (${p.rating}).`);
        if (p.rating >= 86) news('transfer', `💬 <b>${esc(st.name)}</b> reject ${esc(bt.name)}'s ${money(fee)} bid for <b>${esc(p.name)}</b>.`, { pid: p.id });
        continue;
      }
      // deal: the signing starts, the weakest starter drops to the bench (or leaves if the bench is taken)
      bt.budget -= fee; st.budget += fee;
      joinTeam(p.id, buyer, salaryFor(p.rating), ri(2, 3)); p.lastMove = C.season + '|' + C.step;
      const ro = bt.roster; ro.splice(ro.indexOf(p.id), 1); ro.splice(Math.min(ro.indexOf(weakest.id), 2), 0, p.id);
      if (ro.length > 4) { const out = C.players[ro[4]]; removeFromTeam(out.id); if (!C.fa.includes(out.id)) C.fa.push(out.id); }
      recordDeal(p, seller, buyer, fee); aiFill(seller);
      if (p.rating >= 82 || fee >= 300000) news('transfer', `✍️ <b>${esc(bt.name)}</b> sign <b>${esc(p.name)}</b> (${p.rating}) from ${esc(st.name)} for ${money(fee)}.`, { pid: p.id, from: seller, to: buyer, fee });
      else minorMove(`<b>${esc(p.name)}</b> (${p.rating}) moves from ${esc(st.name)} to ${esc(bt.name)} for ${money(fee)}.`);
    }
  }
  /** Small things happen on quiet window days: AI clubs bid for players and pick up free agents. */
  function windowDay() {
    aiDailyBids();
    if (Math.random() > Math.min(0.9, 0.35 * advK('market'))) return;
    const fa = C.fa.map((id) => C.players[id]).filter((p) => p && p.rating >= 70).sort((a, b) => b.rating - a.rating).slice(0, 12);
    const p = pick(fa); if (!p) return;
    const club = pick(Object.keys(C.teams).filter((id) => id !== C.user && C.teams[id].region === (p.region || C.teams[id].region) && C.teams[id].roster.length < 4 && keepsRegion(id, p, null)));
    if (!club) return;
    joinTeam(p.id, club, salaryFor(p.rating), ri(1, 2));
    minorMove(`<b>${esc(p.name)}</b> (${p.rating}) joins ${esc(C.teams[club].name)} as a free agent.`);
    if (p.rating >= 80) news('transfer', `${esc(C.teams[club].name)} sign free agent <b>${esc(p.name)}</b> (${p.rating}).`);
  }
  /** Match day: the match card lives on the Season tab. */
  function focusMatch() {
    if ((api.state.ui.ctab || 'central') !== 'season') { api.state.ui.ctab = 'season'; api.render(); }
    setTimeout(() => { const m = document.querySelector('.cal-match'); if (m) { m.scrollIntoView({ behavior: 'smooth', block: 'center' }); m.classList.remove('pulse'); void m.offsetWidth; m.classList.add('pulse'); } }, 60);
  }
  function calRun() {
    if (calRunning) return calStop();
    if (pendingMatch()) return focusMatch();
    calRunning = true;
    const startStep = C.step, startSeason = C.season;
    const tick = () => {
      if (!calRunning) return;
      if (api.state.view !== 'career' || !['central', 'season'].includes(api.state.ui.ctab || 'central')) return calStop();
      let why;
      try { why = calStepDay(); } catch (e) { calRunning = false; throw e; }
      bump();
      if (why || C.step !== startStep || C.season !== startSeason) {
        calRunning = false; clearTimeout(calRunTimer); save(); api.render();
        if (why === 'offer' && calOffer && X()) { const pid = calOffer; calOffer = null; setTimeout(() => X().offerPopup(pid), 350); }
        if (why === 'match') setTimeout(focusMatch, 250);
        return;
      }
      api.render();
      calRunTimer = setTimeout(tick, reduceMotion() ? 120 : 650);
    };
    api.render();
    calRunTimer = setTimeout(tick, 120);
  }
  function ffHtml(activeEvent) {
    const st = step();
    if (activeEvent || st.type === 'review' || C.sacked) return '';
    const opts = Object.entries(FF).filter(([, [, f]]) => SCH().slice(C.step + 1).some(f) || (f(st) && false));
    if (!opts.length) return '';
    return `<div class="ff-row"><small>Fast-forward</small>${opts.map(([k, [l]]) => `<button class="btn sm" data-action="career-ff" data-v="${k}" title="Simulate every step until the ${esc(l.toLowerCase())}"><svg class="ic ic-ff" aria-hidden="true"><use href="#i-ff"></use></svg> ${esc(l)}</button>`).join('')}</div>`;
  }
  function fastForward(target) {
    const f = FF[target] && FF[target][1]; if (!f) return;
    if (!V() && userTeam().roster.length < 3) { api.toast('You need at least three players. Sign someone in the transfer market.'); return; }
    let n = 0; const hot0 = RT() ? RT().hot() : 0;
    const tick = () => {
      if (n > 0 && RT() && RT().hot() > hot0) { save(); api.render(); window.scrollTo({ top: 0 }); return; } // an RLCS club calls: that needs an answer
      if (!C || C.sacked) { api.render(); return; }
      const st = step();
      if (st.type === 'review' || (n > 0 && (f(st) || (RT() && st.type === 'nl' && RT().stop(st.key))))) { save(); api.render(); if (RT()) { window.scrollTo({ top: 0 }); return; } api.toast(`Fast-forwarded ${n} step${n === 1 ? '' : 's'}: ${st.name}.`); return; }
      if (st.type === 'window') { if (P() && P().needsClub()) { api.render(); api.toast('Sign with a club first: pick an offer in Next up.'); return; } aiWindow(); relocateClubs(); applyRegionRule(); advance(); news('career', 'The transfer window is closed.'); }
      else runStep(null);
      n++;
      const b = document.querySelector('.ff-row'); if (b) b.innerHTML = `<small>Simulating ${esc(step().name)}…</small>`;
      setTimeout(tick, 30);
    };
    tick();
  }

  /* ---------------- event flow ---------------- */
  function playEvent() {
    const st = step();
    if (st.type === 'nl') {
      if (!RT()) return; const on = RT().inIt(st.key), cf = RT().cfg(st.key); if (on && !RT().ready(st.key)) { api.toast('Your line-up is not ready: you need three starters who may play in this league.'); return; }
      cf.managed = on ? RT().managed(st.key) : null; save(); api.launch(cf, eventTitle(st), Object.assign({ career: { season: C.season, step: C.step }, theme: themeKeyFor(st) }, RT().crowned(st.key) ? {} : { championShown: true })); return; // (a split or the relegation crowns no champion)
    }
    if (st.type === 'nation') {
      const ev = eventCfg(st);
      if (!ev.cfg.size) { api.toast('Not enough national teams — simulate it instead.'); return; }
      ev.cfg.managed = null; save();
      api.launch(ev.cfg, eventTitle(st), { career: { season: C.season, step: C.step, slot: slots.active }, theme: st.key });
      return;
    }
    if (st.type === 'cup') {
      const c = cupHome();
      if (!c) { api.toast('There is no off-season cup in ' + api.regions[homeReg()] + ' this year — simulate them instead.'); return; }
      const ev = eventCfg(st, c.id);
      ev.cfg.managed = !V() && ev.cfg.teams.includes(C.user) ? C.user : null;
      save();
      api.launch(ev.cfg, eventTitle(st, c.id), Object.assign({ career: { season: C.season, step: C.step, cup: c.id } }, { theme: 'cup-' + c.id }, ev.cfg.managed && X() ? X().tacticFor('open') : {}));
      return;
    }
    if (st.type === 'side' || st.type === 'sidew' || st.type === 'show') {
      const reg = st.type === 'side' ? sideHome() : null;
      if (st.type === 'side' && !reg) { api.toast('There is no ' + st.name.replace('s', '') + ' in ' + api.regions[homeReg()] + ' — simulate it instead.'); return; }
      const ev = eventCfg(st, reg);
      const mine = V() ? null : ev.cfg.teams.find((id) => sideHas(id, C.user));
      if (!ev.cfg.size) { api.toast('Not enough entrants — simulate it instead.'); return; }
      ev.cfg.managed = mine || null;
      save();
      const tk = themeKeyFor(st);
      api.launch(ev.cfg, eventTitle(st, reg), Object.assign({ career: { season: C.season, step: C.step } }, tk ? { theme: tk } : {}));
      return;
    }
    const reg = homeReg();
    const ev = eventCfg(st, reg);
    if (st.type === 'open') noteQualifier(ev, eventTitle(st, reg));
    if (!ev.cfg.size) { api.toast('No such event in this region — simulate it instead.'); return; }
    if (!V() && !ev.cfg.teams.includes(C.user)) { save(); api.toast('You did not make it into this event — simulate it instead.'); api.render(); return; }
    ev.cfg.managed = V() ? null : C.user;
    save();
    const tk = themeKeyFor(st);
    api.launch(ev.cfg, eventTitle(st, reg), Object.assign({ career: { season: C.season, step: C.step } }, tk ? { theme: tk } : {}, X() && !V() ? X().tacticFor(st.type) : {}));
  }
  const sameSlot = (T) => !T.career.slot || T.career.slot === slots.active;
  /* ---- the saves screen ---- */
  function slotList() { return Object.keys(slots.list).sort((a, b) => (slots.list[b].at || 0) - (slots.list[a].at || 0)).map((id) => Object.assign({ id, active: id === slots.active && !!C }, slots.list[id])); }
  function freeSlot() { for (let i = 1; i <= MAX_SLOTS; i++) if (!slots.list[String(i)]) return String(i); return null; }
  const ago = (t) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  function openSaves() {
    const list = slotList(), free = freeSlot();
    const row = (x) => `<div class="sv-row${x.active ? ' on' : ''}">
        <span class="sv-badge" style="--tc:${api.esc(x.color || '#555')}">${x.viewer ? '◉' : api.esc(x.tag || '??')}</span>
        <span class="sv-meta"><b>${api.esc(x.name || 'Career')}${x.active ? ' <i class="sv-cur">Playing</i>' : ''}</b><small>${x.season ? api.esc(x.lg || 'RLCS') + ' ' + x.season + ' · ' + api.esc(x.step || '') : 'Saved career'}${x.trophies ? ' · ' + x.trophies + ' 🏆' : ''} · ${ago(x.at)}</small></span>
        <span class="sv-act">${x.active ? '' : `<button class="btn sm primary" data-action="career-slot-load" data-v="${x.id}">Load</button>`}<button class="btn sm danger" data-action="career-slot-del" data-v="${x.id}" aria-label="Delete ${api.esc(x.name || 'career')}">Delete</button></span></div>`;
    api.openModal(`${api.modalHead('Career saves', `${list.length} of ${MAX_SLOTS} slots used. Each save keeps its own club, squad, money and history.`)}
      <div class="modal-body"><div class="sv-list">${list.length ? list.map(row).join('') : '<p class="muted">No careers saved yet.</p>'}</div></div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Close</button><button class="btn primary" data-action="career-slot-new" ${free ? '' : 'disabled title="All slots are full: delete a save first"'}>+ New career</button></div>`, { size: 'md' });
    { const f = document.querySelector('#modalRoot .sv-row .btn.primary') || document.querySelector('#modalRoot [data-action="career-slot-new"]:not([disabled])'); if (f) f.focus({ preventScroll: true }); }
  }
  function resetUi() { const ui = api.state.ui; ui.ctab = 'central'; ui.cview = 'calendar'; ui.calOff = 0; ui.cnews = 0; ui.cpick = null; ui.thSel = null; }
  function switchSlot(id) {
    if (C) save();
    slots.active = id; saveSlots();
    KEY = slotKey(id); C = null;
    load(); if (RT()) try { if (RT().upgrade()) save(); } catch (e) { /* stays as it was */ } resetUi();
  }
  /** Start a fresh career in an empty slot (the current one stays saved). Returns false when every slot is taken. */
  function newSlot() { const id = freeSlot(); if (!id) return false; switchSlot(id); return true; }
  function recordFromT(T) {
    if (!C || !T.career || T.career.recorded || T.career.season !== C.season || T.career.step !== C.step || !sameSlot(T)) return;
    T.career.recorded = true;
    runStep(T);
  }
  function simRest(T) {
    let guard = 0;
    while (guard++ < 5000) {
      const r = E.readyMatches(T);
      if (!r.length) break;
      r.forEach((m) => { if (E.isReady(m)) E.commitResult(T, m, E.simSeries(T, m, api.getTeam)); });
    }
    recordFromT(T);
  }

  function onAction(a, el) {
    const id = el.dataset.id, v = el.dataset.v;
    if (a.startsWith('x-') && X() && X().onAction(a, el)) return true;
    if (a.startsWith('nr-') && global.RLRoots && global.RLRoots.onAction(a, el)) return true;
    if (a.startsWith('pro-') && global.RLPro && global.RLPro.onAction(a, el)) return true;
    if (['career-play', 'career-sim', 'career-close-window', 'career-next-season'].includes(a) && C && !V() && userTeam().roster.length < 3) { api.toast('You need at least three players. Sign someone in the transfer market.'); return true; }
    switch (a) {
      case 'career-pick': { const t = libTeams().find((x) => x.id === id); if (t && setupFirst(a, el, { name: t.name, sub: `RLCS ${t.region} · ${t.ovr} OVR`, badge: api.badge(t, 'md'), go: `Start career with ${t.name}` })) return true; } newCareer(id, api.state.ui.cdiff || 'normal'); api.go('career'); return true;
      case 'career-forecast': openForecast(); return true;
      case 'career-preview-season': openPreview(); return true;
      case 'career-preview-odds': previewOdds(); return true;
      case 'career-viewer': if (setupFirst(a, el, { name: 'Neutral viewer', sub: api.regions[v || 'EU'], badge: `<i class="pks-ic">${global.RLIcon ? global.RLIcon('eye') : ''}</i>`, go: 'Start as neutral viewer' })) return true; newCareer(null, 'normal', v || 'EU'); api.state.ui.ctab = 'central'; api.state.ui.cview = 'next'; api.go('career'); return true;
      case 'career-scene': playSceneOverview(C.season); return true;
      case 'career-replays': openReplays(); return true;
      case 'career-rewatch': api.openArchive(C.arch || 'none'); return true;
      case 'career-setup': { const ui = api.state.ui; if (+v < 0) ui.csStart = null; else ui.csStep = +v; api.render(); window.scrollTo({ top: 0 }); return true; }
      case 'career-advset': { const o = advGet(); o[el.dataset.k] = +v; advSet(o); api.render(); return true; }
      case 'career-adv-reset': advSet(Object.assign({}, ADV_DEF)); api.render(); api.toast('Advanced settings reset to normal.'); return true;
      case 'career-rp': {
        api.closeModal();
        const [k, x] = String(v || '').split(':');
        setTimeout(() => {
          if (k === 'scene') playSceneOverview(C.season);
          else if (k === 'maps') playMaps();
          else if (k === 'draw' && drawsFor()[x]) playHostDraw(x);
          else if (k === 'awards' && X()) X().openAwards(C.season); else if (k === 'seasontop') api.openSeasonTop(C.arch, C.season);
          else if (k === 'intro') { const st = SCH().find((e) => e.key === x); if (st) { if (st.type === 'nation') playNationIntro(st); else playMajorIntro(st); } }
        }, 150);
        return true;
      }
      case 'career-draw': if (drawNow()) playHostDraw(drawNow()); return true;
      case 'career-intro': { const st = step(); if (st.type === 'major' || st.type === 'kickoff' || st.type === 'ewc' || st.type === 'worlds' || st.type === 'sidew') playMajorIntro(st); else if (st.type === 'nation') playNationIntro(st); return true; }
      case 'career-vpick': api.state.ui.vreg = v; api.render(); return true;
      case 'career-vmarket': api.state.ui.nrRl = true; api.state.ui.ctab = 'transfers'; api.state.ui.thTab = 'activity'; api.state.ui.thSel = null; api.render(); window.scrollTo({ top: 0 }); return true;
      case 'career-club': if (C && id) openClub(id); return true;
      case 'career-press-open': if (C) openPress(); return true;
      case 'career-press': if (C) answerPress(v); return true;
      case 'career-camp-open': if (C) openCamp(); return true;
      case 'career-camp': if (C) doCamp(v); return true;
      case 'career-fac': if (C) buildFac(v); return true;
      case 'career-cupw': if (C && V() && step().type === 'cup') {
          const held = cupsHeld(), done = cupDone();
          let w = cupWatch().map((x) => x.id);
          if (v === '*all') w = held.map((x) => x.id);
          else if (v === '*home') w = held.filter((x) => x.region === homeReg()).map((x) => x.id);
          else if (v === '*none') w = [];
          else if (held.some((x) => x.id === v) && !done.includes(v)) w = w.includes(v) ? w.filter((x) => x !== v) : w.concat(v);
          done.forEach((x) => { if (!w.includes(x)) w.push(x); }); // finished cups stay on the list
          C.cupWatch = held.map((x) => x.id).filter((x) => w.includes(x)); // keep the hub's order: invitationals, national, regional
          save(); api.render();
        } return true;
      case 'career-vreg': if (C && V() && REGIONS.includes(v)) { C.vreg = v; bump(); save(); api.render(); } return true;
      case 'career-diff': api.state.ui.cdiff = v; api.render(); return true;
      case 'career-setdiff': if (C && DIFF[v]) { C.diff = v; save(); api.toast('Difficulty set to ' + DIFF[v].name + '. It applies from now on.'); api.render(); } return true;
      case 'career-reg': api.state.ui.careerReg = v; api.render(); return true;
      case 'career-preview': { const ui = api.state.ui, small = v === 'open' && global.matchMedia && global.matchMedia('(max-width: 900px)').matches; if (small && !ui.cpOpen) { ui.cpY = window.scrollY; ui.cpOpen = true; } ui.cpick = id; api.render(); if (small) window.scrollTo(0, 0); return true; }
      case 'career-cpback': api.state.ui.cpOpen = false; api.render(); window.scrollTo(0, api.state.ui.cpY || 0); return true;
      case 'career-way': api.state.ui.cway = v; api.state.ui.cpOpen = false; api.render(); return true;
      case 'career-all': api.state.ui.cpAll = true; api.render(); return true;
      case 'career-orgmode': api.state.ui.cmode = v === 'club' ? null : 'org'; api.state.ui.corgStep = 0; if (v === 'own') { api.state.ui.corgTab = 'own'; api.state.ui.cownStep = 0; } else if (v !== 'club' && api.state.ui.corgTab === 'own') api.state.ui.corgTab = 'fresh'; api.render(); window.scrollTo({ top: 0 }); return true;
      case 'career-orgtab': api.state.ui.corgTab = v; api.state.ui.corgPick = null; if (v === 'own') api.state.ui.cownStep = 0; else api.state.ui.corgStep = 0; api.render(); return true;
      case 'career-orgpick': api.state.ui.corgPick = v; api.state.ui.corgReg = null; api.render(); return true;
      case 'career-orgreg': api.state.ui.corgReg = v; api.render(); return true;
      case 'career-orglvl': api.state.ui.corgLvl = v; api.render(); return true;
      case 'career-logo': { const d = logoTarget(), k = el.dataset.k;
        if (k === 'noimg') delete d.img;
        else if (k === 'random') randomLogo(d);
        else if (k === 'style' || k === 'font' || k === 'deco') d[k] = +v;
        else if (k === 'arch') d.arch = v;
        else if (k === 'variant') { d.v = (+d.v || 0) + 1; d.vseed = ri(1, 99999); } else if (k === 'shape' || k === 'emblem' || k === 'c2') d[k] = v;
        if (api.state.ui.logoEdit && (C || api.state.ui.logoEdit.ext)) openLogoEditor(); else api.render(); return true; }
      case 'career-editlogo': { const t = userTeam(); api.state.ui.logoEdit = { d: Object.assign({}, LOGO_DEFAULT, t.logoCustom || t.logoOpt || {}), color: t.color || '#3b82f6' }; openLogoEditor(); return true; }
      case 'career-logoedcol': if (api.state.ui.logoEdit) { api.state.ui.logoEdit.color = v; openLogoEditor(); } return true;
      case 'career-logotab': { const E2 = api.state.ui.logoEdit; if (E2 && E2.ext) { if (E2.d.img) E2.img = E2.d.img; if (v === 'up') { if (E2.img) E2.d.img = E2.img; } else delete E2.d.img; E2.tab = v; openLogoStudio(); } return true; }
      case 'career-logoref': { const E2 = api.state.ui.logoEdit; if (E2 && E2.ext && LOGO_SRC.has(v)) { E2.ref = v; const g = document.querySelector('.co-studio #edGrid'), im = document.querySelector('.co-studio .co-stick .co-edimg:last-child'); g.querySelectorAll('.co-logos button').forEach((b) => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); im.innerHTML = `<span>New</span><img src="${LOGO_SRC.get(v)}" alt="New logo preview" />`; document.querySelector('.co-studio [data-action="career-logosave"]').disabled = false; } return true; }
      case 'career-logomore': { const E2 = api.state.ui.logoEdit; if (E2 && E2.ext) { E2.more = (E2.more || 60) + 120; document.querySelector('.co-studio #edGrid').innerHTML = logoGrid(E2); } return true; }
      case 'career-logoback': case 'career-logoown': { const E2 = api.state.ui.logoEdit; if (E2 && E2.ext) { const X = E2.ext; api.state.ui.logoEdit = null; if (a === 'career-logoown') X.save(null); X.back(); } return true; }
      case 'career-logosave': { const E2 = api.state.ui.logoEdit; if (E2 && E2.ext) { const X = E2.ext, d = Object.assign({}, E2.d); if (E2.tab !== 'up') delete d.img; if (E2.tab === 'real' ? !E2.ref : E2.tab === 'up' && !d.img) return true; api.state.ui.logoEdit = null; X.save(E2.tab === 'real' ? { ref: E2.ref } : { d: E2.tab === 'up' ? { img: d.img } : d, color: E2.color }, E2.tab === 'make' && E2.same ? E2.color : null); X.back(); return true; } saveClubLogo(); return true; }
      case 'career-details': { const d = userTeam().details || {}; api.state.ui.detEd = { nick: d.nick || '', motto: d.motto || '', arena: d.arena || '' }; openDetails(); return true; }
      case 'career-detsave': saveDetails(); return true;
      case 'career-rival': if (id && C.teams[id] && id !== C.user) { C.rival = id; news('career', `<b>${esc(userTeam().name)}</b> name <b>${esc(C.teams[id].name)}</b> as their rivals.`); clubEvent('⚔️', `Named <b>${esc(C.teams[id].name)}</b> as rivals`); } else delete C.rival; save(); api.closeModal(); api.render(); return true;
      case 'career-rivalpick': openRivalPicker(); return true;
      case 'career-colours': { const t = userTeam(); api.state.ui.colEd = { c1: t.color || '#3b82f6', c2: t.color2 || '#f8fafc', logo: !t.logoColor, kit: t.kit || 'trim' }; openColours(); return true; }
      case 'career-colpick': if (api.state.ui.colEd) { api.state.ui.colEd[el.dataset.k] = v; openColours(); } return true;
      case 'career-colsave': saveColours(false); return true;
      case 'career-colreset': saveColours(true); return true;
      case 'career-region': openRegionEditor(); return true;
      case 'career-regionplan': if (v && v !== userTeam().region) C.userMove = { to: v, season: C.season }; else delete C.userMove; save(); bump(); openRegionEditor(); api.render(); return true;
      case 'career-regionmarket': api.closeModal(); api.state.ui.ctab = 'transfers'; api.state.ui.thTab = 'scout'; if (C.userMove) api.state.ui.thReg = C.userMove.to; api.render(); window.scrollTo({ top: 0 }); return true;
      case 'career-rename': api.state.ui.renameEd = { name: userTeam().name, tag: userTeam().tag || '' }; openRename(); return true;
      case 'career-renamesave': saveRename(); return true;
      case 'career-logorestore': restoreClubLogo(); return true;
      case 'career-owncol': (api.state.ui.cown = api.state.ui.cown || {}).color = v; api.render(); return true;
      case 'career-ownstep': { const own = api.state.ui.corgTab === 'own'; api.state.ui[own ? 'cownStep' : 'corgStep'] = Math.max(0, Math.min((own ? OWN_STEPS : ORG_STEPS).length - 1, +v || 0)); } api.render(); window.scrollTo({ top: 0 }); return true;
      case 'career-duo': openDuo(); return true;
      case 'career-edit-team': openEditTeam(id); return true;
      case 'career-edit-team-save': if (readEditTeam(id)) { refreshGenLogo(C.teams[id]); bump(); save(); api.closeModal(); api.toast(C.teams[id].name + ' saved.'); api.render(); } return true;
      case 'career-edit-logo': { const t = C.teams[id]; if (!t || !readEditTeam(id)) return true; t.logoGen = true; t.logoSeed = ri(1, 9999); delete t.logoCustom; t.logoName = t.logoKey = 'gen:' + id; /* its own key: never overwrites a real logo */ refreshGenLogo(t); bump(); save(); openEditTeam(id); api.render(); return true; }
      case 'career-edit-player': openEditPlayer(id); return true;
      case 'career-edit-player-save': if (saveEditPlayer(id)) { bump(); save(); api.closeModal(); api.toast(C.players[id].name + ' saved.'); api.render(); } return true;
      case 'career-season': api.state.ui.cseason = v === 'rlcs' ? null : v; api.render(); return true;
      case 'career-world-on': api.state.ui.cworld = v; api.state.ui.cpick = null; api.render(); return true;
      case 'career-world-off': api.state.ui.cworld = null; api.state.ui.cpick = null; api.render(); return true;
      case 'career-duo-set': { C.duoPick = C.duoPick || {}; Object.keys(C.duoPick).forEach((k) => { if (k === id || C.duoPick[k] === id || (v && (k === v || C.duoPick[k] === v))) delete C.duoPick[k]; }); if (v) C.duoPick[id] = v; save(); openDuo(id); api.render(); api.toast(v ? `${C.players[id].name} will team up with ${C.players[v].name} in 2v2.` : `${C.players[id].name} picks a partner automatically.`); return true; }
      case 'career-duo-who': openDuo(id); return true;
      case 'career-genmode': (api.state.ui.cown = api.state.ui.cown || {}).players = v === 'gen' ? 'gen' : 'real'; api.render(); return true;
      case 'career-genroll': { const po = pickedOrg(); rollGen(v, REGIONS.includes(api.state.ui.corgReg) ? api.state.ui.corgReg : (po && po.region) || 'EU'); } api.render(); return true;
      case 'career-owntier': (api.state.ui.cown = api.state.ui.cown || {}).tier = +v; api.render(); return true;
      case 'career-orggo': { const o = pickedOrg(); if (!o) return true;
        if (o.own) { if (!o.ok) { api.toast(o.taken ? 'That name is already taken.' : 'Give your club a name first.'); return true; } const ui = api.state.ui;
          const gen = (ui.cown || {}).players === 'gen' ? genSquad(o.region).map((g) => ({ name: cleanGenName(g.name), country: g.country, age: g.age })) : null;
          if (gen && genIssues(gen).some(Boolean)) { api.toast(genIssues(gen).find(Boolean)); return true; }
          if (setupFirst(a, el, { name: o.name, sub: 'Your own club', badge: `<img class="pks-logo" src="${ownLogo(o)}" alt="" />`, go: `Start with ${o.name}` })) return true;
          newCareer(null, ui.cdiff || 'normal', null, { name: o.name, tag: o.tag, color: o.color, tier: o.tier, kind: 'found', org: true, logoGen: true, logoOpt: Object.assign({}, logoDesign()), own: true, region: o.region, level: ORG_LEVELS[ui.corgLvl] ? ui.corgLvl : 'build', gen }); ui.cmode = null; api.go('career'); return true; } const ui = api.state.ui;
        const oreg = REGIONS.includes(ui.corgReg) ? ui.corgReg : o.region;
        const ogen = (ui.cown || {}).players === 'gen' ? genSquad(oreg).map((g) => ({ name: cleanGenName(g.name), country: g.country, age: g.age })) : null;
        if (ogen && genIssues(ogen).some(Boolean)) { api.toast(genIssues(ogen).find(Boolean)); return true; }
        { const lg = { name: o.name, tag: o.tag, color: o.color, logoKey: o.logoKey, kind: o.kind }; lg.logoGen = wantsGenLogo(lg); registerLogo(lg); if (setupFirst(a, el, { name: o.name, sub: o.kind === 'enter' ? 'Joins Rocket League' : 'Returning club', badge: api.badge(lg, 'md'), go: `Start with ${o.name}` })) return true; }
        newCareer(null, ui.cdiff || 'normal', null, { gen: ogen, name: o.name, tag: o.tag, color: o.color, logoKey: o.logoKey, tier: o.tier, kind: o.kind, sport: o.sport, lastLabel: o.lastLabel, old: o.old, home: o.region, region: REGIONS.includes(ui.corgReg) ? ui.corgReg : o.region, level: ORG_LEVELS[ui.corgLvl] ? ui.corgLvl : 'build' }); ui.cmode = null; api.go('career'); return true; }
      case 'career-quit':
        api.openModal(`${api.modalHead('End this career?', 'Your save for this career will be deleted. This cannot be undone.')}<div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" data-action="career-quit-confirm">End career</button></div>`, { size: 'sm' });
        return true;
      case 'career-quit-confirm': C = null; save(); api.closeModal(); { const nx = slotList()[0]; if (nx) switchSlot(nx.id); } api.render(); return true;
      case 'career-saves': openSaves(); return true;
      case 'career-slot-load': switchSlot(v); api.closeModal(); api.go('career'); api.render(); api.toast('Loaded ' + ((C && slots.list[v] && slots.list[v].name) || 'career') + '.'); return true;
      case 'career-slot-new': if (!newSlot()) { api.toast('All ' + MAX_SLOTS + ' save slots are in use. Delete one first.'); return true; } api.closeModal(); api.go('career'); api.render(); return true;
      case 'career-slot-del': {
        const x = slots.list[v]; if (!x) return true;
        api.openModal(`${api.modalHead('Delete this save?', 'This career is deleted for good. This cannot be undone.')}<div class="modal-body"><p><b>${api.esc(x.name || 'Career')}</b> · ${x.season ? api.esc(x.lg || 'RLCS') + ' ' + x.season + ' · ' + api.esc(x.step || '') : ''}</p></div><div class="modal-foot"><button class="btn" data-action="career-saves">Back</button><button class="btn danger" data-action="career-slot-del-ok" data-v="${v}">Delete save</button></div>`, { size: 'sm' });
        return true;
      }
      case 'career-slot-del-ok': {
        if (v === slots.active) { C = null; save(); const nx = slotList()[0]; if (nx) switchSlot(nx.id); else bump(); resetUi(); }
        else { try { localStorage.removeItem(slotKey(v)); } catch (e) { /* storage blocked */ } delete slots.list[v]; saveSlots(); }
        openSaves(); if (api.state.view === 'career' || api.state.view === 'home') api.render(); api.toast('Save deleted.'); return true;
      }
      case 'career-play': playEvent(); return true;
      case 'career-cal-continue': calRun(); return true;
      case 'career-cal-force': api.closeModal(); api.state.T = null; calRun(); return true;
      case 'career-cal-sim': calSimMine(); api.render(); return true;
      case 'career-cal-sim-ask': focusMatch(); return true;
      case 'career-cal-play': { const pm = pendingMatch(); if (pm) { delete C.calPending; save(); pm.T.calDate[pm.m.id] = C.date; api.saveApp(); api.playLive(pm.m.id); } return true; }
      case 'career-noti': api.state.ui.notiIdx = +v; api.render(); return true;
      case 'career-stpg': api.state.ui.stPg = +v; api.render(); return true;
      case 'career-cal-month': api.state.ui.calOff = v === '0' ? 0 : (api.state.ui.calOff || 0) + (+v); api.render(); return true;
      case 'career-sim': { const b = el; b.disabled = true; b.textContent = 'Simulating…'; setTimeout(() => { runStep(null); api.render(); }, 30); return true; }
      case 'career-ff': fastForward(v); return true;
      case 'career-sim-rest': { const T = api.state.T; simRest(T); api.render(); return true; }
      case 'career-close-window': if (P() && P().needsClub()) { api.toast('Sign with a club first: pick one of the offers.'); return true; } aiWindow(); relocateClubs(); applyRegionRule(); advance(); news('career', 'The transfer window is closed.'); save(); api.render(); return true;
      case 'career-next-season': startNextSeason(); api.render(); window.scrollTo({ top: 0 }); return true;
      case 'career-letgo': { const R = C.review; R.letGo = R.letGo || []; R.letGo = R.letGo.includes(id) ? R.letGo.filter((x) => x !== id) : R.letGo.concat(id); save(); api.render(); return true; }
      case 'career-job': {
        const old = userTeam().name; C.user = id; C.sacked = false; C.board = 55; bump(); setObjectives();
        news('career', `After leaving ${esc(old)}, you take over <b>${esc(C.teams[id].name)}</b>.`); save(); api.render(); window.scrollTo({ top: 0 }); return true;
      }
      case 'career-resign': { const p = C.players[id]; const sal = salaryFor(p.rating); if (userTeam().budget < sal) { api.toast('Not enough budget.'); return true; } p.contract = 2; p.salary = sal; news('transfer', `${esc(p.name)} signs a new two-season deal.`); save(); api.render(); return true; }
      case 'career-tab': if (v !== 'transfers' || api.state.ui.ctab !== 'transfers') api.state.ui.nrRl = false; api.state.ui.ctab = v; api.render(); if (narrow()) window.scrollTo({ top: 0 }); return true;
      case 'career-of': api.state.ui.ofTab = v; if (api.state.ui.ctab !== 'office') { api.state.ui.ctab = 'office'; api.render(); global.scrollTo(0, 0); } else { const y = global.scrollY; api.render(); global.scrollTo(0, y); } return true;
      case 'career-tm-tab': api.state.ui.tmTab = v; api.render(); return true;
      case 'career-tm-rost': { const u = api.state.ui, w = u.tmRost == null ? global.innerWidth >= 760 : u.tmRost; u.tmRost = !w; u.tmO = {}; api.render(); return true; }
      case 'career-teams-reg': api.state.ui.tmReg = v; api.state.ui.tmAll = false; api.render(); return true;
      case 'career-teams-pl': { const ui = api.state.ui, p = C.players[id]; ui.ctab = 'transfers'; if (p && p.team === C.user) ui.thTab = 'squad'; else { ui.thTab = 'scout'; ui.thReg = 'all'; } ui.thQ = ''; ui.thSel = id; api.render(); window.scrollTo({ top: 0 }); return true; }
      case 'career-view': api.state.ui.ctab = 'season'; api.state.ui.cview = v; api.render(); window.scrollTo({ top: 0, behavior: 'smooth' }); return true;
      case 'career-news': api.state.ui.cnews = +v; api.state.ui.cview = 'next'; api.render(); return true;
      case 'career-market': api.state.ui.nrRl = false; openMarket(); return true;
      case 'mk-solo-sign': { const p = C.players[id]; if (!p || !p.solo || !isWindow()) return true; const me = userTeam(), fee = soloFee(p);
        if (me.budget < fee) { api.toast('Not enough budget for the fee.'); return true; }
        const cur = soloOf(C.user); if (cur) { cur.soloClub = null; cur.contract = 0; }
        if (fee && C.teams[p.soloClub]) { C.teams[p.soloClub].budget += fee; me.budget -= fee; C.seasonFin.transfers = (C.seasonFin.transfers || 0) + fee; }
        const from = p.soloClub && C.teams[p.soloClub] ? C.teams[p.soloClub].name : null;
        p.soloClub = C.user; p.salary = soloSalary(p); p.contract = 2;
        news('transfer', `<b>${esc(p.name)}</b> (1v1 ${E.modeRating(p, 1)}) signs as the 1v1 player of ${esc(me.name)}${from ? ` from ${esc(from)} for ${money(fee)}` : ''} · ${money(p.salary)} a season.${cur ? ` ${esc(cur.name)} leaves.` : ''}`, { pid: p.id, to: C.user, fee });
        bump(); save(); api.toast(p.name + ' is your 1v1 player.'); api.render(); return true; }
      case 'career-fs-see': { const ui = api.state.ui; ui.ctab = 'transfers'; ui.thTab = 'free'; ui.thSel = id; ui.thQ = ''; api.render(); window.scrollTo({ top: 0 }); return true; }
      case 'mk-fs-sign': { const p = C.players[id]; if (!p || !p.fs || !isWindow() || V()) return true; const me = userTeam(), fee = fsFee(p);
        if (me.budget < fee) { api.toast('Not enough budget for the fee.'); return true; } const cur = fsOf(C.user); if (cur) { cur.fsClub = null; cur.contract = 0; }
        const from = p.fsClub && C.teams[p.fsClub] ? C.teams[p.fsClub] : null; if (fee && from) { from.budget += fee; me.budget -= fee; C.seasonFin.transfers = (C.seasonFin.transfers || 0) + fee; }
        p.fsClub = C.user; p.salary = fsSalary(p); p.contract = 2; news('transfer', `🎪 <b>${esc(p.name)}</b> (mechanics ${p.rating}) signs as the freestyler of ${esc(me.name)}${from ? ` from ${esc(from.name)} for ${money(fee)}` : ''} · ${money(p.salary)} a season.${cur ? ` ${esc(cur.name)} leaves.` : ''}`, { pid: p.id, to: C.user, fee }); bump(); save(); api.toast(p.name + ' is your freestyler.'); api.render(); return true; }
      case 'mk-fs-release': { const p = C.players[id]; if (!p || p.fsClub !== C.user || !isWindow()) return true; p.fsClub = null; p.contract = 0; news('transfer', `${esc(userTeam().name)} release their freestyler <b>${esc(p.name)}</b>.`); bump(); save(); api.render(); return true; }
      case 'mk-solo-release': { const p = C.players[id]; if (!p || p.soloClub !== C.user || !isWindow()) return true; p.soloClub = null; p.contract = 0; news('transfer', `${esc(userTeam().name)} release their 1v1 player <b>${esc(p.name)}</b>.`); bump(); save(); api.render(); return true; }
      case 'th-tab': api.state.ui.ctab = 'transfers'; api.state.ui.thTab = v; api.state.ui.thSel = null; api.render(); return true;
      case 'th-sel': api.state.ui.thSel = id; api.render(); if (narrow()) { const d = document.querySelector('.th-detail'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return true;
      case 'th-top': { const l = document.querySelector('.th-list .th-row.on, .th-list'); if (l) l.scrollIntoView({ behavior: 'smooth', block: 'center' }); return true; }
      case 'career-ac-promote': {
        const p = C.players[id], me = userTeam();
        if (!p || p.academy !== C.user) return true;
        if (me.roster.length >= 4) { api.toast('Your roster is full (4).'); return true; }
        if (!(isWindow() || step().type === 'review')) { api.toast('Promote academy players during a transfer window.'); return true; }
        leaveAcademy(id); joinTeam(id, C.user, Math.max(5000, Math.round(salaryFor(p.rating) * 0.6 / 1000) * 1000), 3); p.fromAcademy = true;
        news('academy', `<b>${esc(p.name)}</b> (${p.rating}, age ${p.age}) signs a first pro contract with ${esc(me.name)}.`, { pid: id, to: C.user });
        bump(); save(); api.toast(p.name + ' joins the roster on a three-season deal.'); api.render(); return true;
      }
      case 'career-ac-release': { const p = C.players[id]; if (!p || p.academy !== C.user) return true; leaveAcademy(id); C.fa.push(id); save(); api.toast(p.name + ' released. Other clubs can now sign them.'); api.render(); return true; }
      case 'career-ac-upgrade': {
        const lvl = C.acLevel || 1, cost = AC_COST[lvl + 1], me = userTeam();
        if (lvl >= 5) return true;
        if (me.budget < cost) { api.toast('Not enough budget: the upgrade costs ' + money(cost) + '.'); return true; }
        me.budget -= cost; C.acLevel = lvl + 1; C.seasonFin.academyUp = (C.seasonFin.academyUp || 0) + cost;
        news('academy', `The ${esc(me.name)} academy is upgraded to level ${C.acLevel}.`);
        save(); api.toast('Academy upgraded to level ' + C.acLevel + '.'); api.render(); return true;
      }
      case 'career-teams-all': api.state.ui.tmAll = true; api.render(); return true;
      case 'th-pick': api.state.ui.ctab = 'transfers'; api.state.ui.thTab = v; api.state.ui.thSel = id; api.render(); window.scrollTo({ top: 0 }); return true;
      case 'th-reg': api.state.ui.thReg = v; api.state.ui.thSel = null; api.render(); return true;
      case 'th-star': { C.shortlist = C.shortlist || []; C.shortlist = C.shortlist.includes(id) ? C.shortlist.filter((x) => x !== id) : C.shortlist.concat(id); save(); api.render(); return true; }
      case 'mk-tab': api.state.ui.thTab = { players: 'scout', fa: 'fa', squad: 'squad' }[v] || 'scout'; openMarket(); return true;
      case 'mk-reg': api.state.ui.thReg = v; openMarket(); return true;
      case 'mk-offer': openOffer(id); return true;
      case 'mk-submit': submitOffer(id); return true;
      case 'mk-promote': { const r = userTeam().roster; const i = r.indexOf(id); const weakest = r.slice(0, 3).sort((x, y) => C.players[x].rating - C.players[y].rating)[0]; const j = r.indexOf(weakest); [r[i], r[j]] = [r[j], r[i]]; bump(); save(); openMarket(); return true; }
      case 'mk-release': { const me = userTeam(); if (me.roster.length <= 3 && C.fa.length === 0) return true; const p = C.players[id]; const cost = Math.round(p.salary / 2); me.budget -= cost; removeFromTeam(id); C.fa.push(id); news('transfer', `${esc(me.name)} release ${esc(p.name)}.`); if (me.roster.length < 3) api.toast('You need three players before the next event — sign someone.'); bump(); save(); openMarket(); return true; }
      case 'mk-extend': { const p = C.players[id]; const sal = Math.round(salaryFor(p.rating) * 1.05 / 1000) * 1000; p.contract = Math.min(3, p.contract + 1); p.salary = Math.max(p.salary, sal); news('transfer', `${esc(p.name)} extends (${p.contract}y, ${money(p.salary)}/yr).`); save(); openMarket(); return true; }
      case 'mk-sell': {
        const p = C.players[id]; const me = userTeam();
        const buyers = Object.keys(C.teams).filter((x) => x !== C.user && C.teams[x].region === me.region && C.teams[x].budget > valueFor(p));
        if (!buyers.length) { api.toast('No club can afford ' + p.name + ' right now.'); return true; }
        const buyer = pick(buyers); const fee = Math.round(valueFor(p) * rnd(0.8, 1.1) / 1000) * 1000;
        api.openModal(`${api.modalHead('Offer for ' + p.name, `${esc(C.teams[buyer].name)} offer ${money(fee)}`)}<div class="modal-body"><p>Accept and ${esc(p.name)} leaves immediately. You'll need three players before the next event.</p></div><div class="modal-foot"><button class="btn" data-action="career-market">Decline</button><button class="btn primary" data-action="mk-sell-ok" data-id="${id}" data-v="${buyer}|${fee}">Accept ${money(fee)}</button></div>`, { size: 'sm', onClose: api.render });
        return true;
      }
      case 'mk-sell-ok': { const [buyer, fee] = v.split('|'); const p = C.players[id]; const me = userTeam(); const bt = C.teams[buyer]; me.budget += +fee; bt.budget -= +fee; joinTeam(id, buyer, salaryFor(p.rating), 2); const out = bt.roster.length > 4 ? bt.roster.slice(0, 3).map((x) => C.players[x]).sort((x, y) => x.rating - y.rating)[0] : null; if (out) { removeFromTeam(out.id); C.fa.push(out.id); } news('transfer', `<b>${esc(p.name)}</b> sold to ${esc(bt.name)} for ${money(+fee)}.`); bump(); save(); openMarket(); return true; }
    }
    return false;
  }

  // where you were in the career screens survives a reload
  const UI_KEYS = ['ctab', 'cview', 'thTab', 'newsCat', 'trReg', 'thReg', 'thSort'];
  let uiRestored = false;
  function rememberUi() { try { const o = {}; UI_KEYS.forEach((k) => { if (api.state.ui[k] != null) o[k] = api.state.ui[k]; }); localStorage.setItem('rlsim.careerUi', JSON.stringify(o)); } catch (e) { /* storage blocked */ } }
  function render(app) {
    if (!uiRestored) { uiRestored = true; try { const o = JSON.parse(localStorage.getItem('rlsim.careerUi') || '{}'); UI_KEYS.forEach((k) => { if (o[k] != null && api.state.ui[k] == null) api.state.ui[k] = o[k]; }); } catch (e) { /* ignore */ } }
    setTimeout(rememberUi, 0);
    if (!C && api.state.ui.csStart && !worldId()) { renderSetup(app); return; }
    if (api.state.ui.proNew && global.RLPro) { app.innerHTML = global.RLPro.creatorHTML(); global.RLPro.bindCreator(app); return; }
    if (!C) (api.state.ui.cmode === 'org' ? renderOrgStart(app) : renderStart(app)); else { renderHub(app); calAnimate(app); }
  }
  function canAdvanceCheck() { return !C || V() || userTeam().roster.length >= 3; }

  /** generators shared with the tournament builder (js/builder.js) */
  global.RLGen = {
    logo: (name, color, tag, seed, opt) => genLogo(name, color, tag, false, seed || 0, opt),
    studio: startLogoStudio, randomLogo: () => randomLogo(Object.assign({}, LOGO_DEFAULT)), realLogo: (n) => LOGO_SRC.get(n) || null,
    /** A logo choice from a file, checked: only known fields. */
    cleanLogo(x) {
      if (!x || typeof x !== 'object') return null; if (typeof x.ref === 'string') return LOGO_SRC.has(x.ref) ? { ref: x.ref } : null; const d = x.d; if (!d || typeof d !== 'object') return null; const hex = (v, f) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : f), color = hex(x.color, '#3b82f6');
      if (d.img != null) return typeof d.img === 'string' && d.img.length < 90000 && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(d.img) ? { d: { img: d.img }, color } : null;
      const word = (v, f) => (typeof v === 'string' && /^[a-z0-9_-]{1,24}$/i.test(v) ? v : f), num = (v, m) => Math.max(0, Math.min(m, Math.floor(+v) || 0)), D = LOGO_DEFAULT, o = { shape: word(d.shape, D.shape), style: num(d.style, GEN_STYLES - 1), emblem: word(d.emblem, D.emblem), c2: hex(d.c2, D.c2), font: num(d.font, GEN_FONTS.length - 1), deco: num(d.deco, GEN_DECOS - 1), arch: word(d.arch, D.arch), v: num(d.v, 1e6), vseed: num(d.vseed, 1e6) };
      ['italic', 'inner', 'bar', 'withTag'].forEach((k) => { o[k] = !!d[k]; }); if (typeof d.text === 'string') { const t = d.text.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase().slice(0, 4); if (t) o.text = t; } if (typeof d.nm === 'string') o.nm = d.nm.replace(/[<>&"'\u0000-\u001f]/g, '').slice(0, 32); return { d: o, color };
    },
    logoSpace: () => logoSpace(),
    name: (country, region, avoid) => previewName(country, region, avoid || new Set()),
    countries: ROOKIE_COUNTRIES,
  };
  document.addEventListener('toggle', (ev) => { const d = ev.target; if (d && d.dataset && d.dataset.tm && api) (api.state.ui.tmO = api.state.ui.tmO || {})[d.dataset.tm] = d.open; }, true);
  global.RLCareer = {
    /** Is that season of this career over (js/app.js, the goals of the season)? */
    seasonOver(se) { return !!C && (C.season > +se || (C.season === +se && !!C.review)); },
    /** Which decal era a step of this career is in (js/app.js, decEra): one more with every big event. Without a step: now. */
/** which era of decals a step of the calendar belongs to: a new one with every event (js/app.js) */
    decalEra(at) { if (!C) return null; const l = SCH(), n = l.filter(newEra).length, s = at || C, k = l.slice(0, (s.step | 0) + 1).filter(newEra).length; return ((s.season | 0) - 2020) * n + k; },
    /** Every club outside this season's list, for the team decals (js/app.js): new to the game, former clubs, sports clubs, and what this career brought. */
    decalClubs() { const o = orgChoices(), out = { fresh: o.fresh, past: o.past, sport: o.sport, mine: [] }; if (C) { Object.keys(C.teams).forEach((id) => { const t = teamObj(id); if (t) out.mine.push(t); }); Object.values(C.gone || {}).forEach((t) => out.mine.push(t)); } return out; },
    /** Stats set by hand (js/app.js, the stats editor): { ps, st, rating }. */
    setStats(pid, o) { const p = C && C.players[pid]; if (!p) return false; if (o.st) { p.st = o.st; p.ps = o.ps; if (p.r0 == null) p.r0 = p.rating; p.rating = o.rating; p.pot = Math.max(p.pot, p.rating); if (p.rs == null) p.rs = p.rating; } else { p.rating = clamp(o.rating || p.rating, 40, 99); delete p.st; delete p.ps; delete p.r0; } bump(); save(); return true; },
    /** Play any intro, host draw or ceremony that is due (called from the event page during a career event). */
    autoShows() { try { if (C && api) autoShows(); } catch (e) { /* never block the page */ } },
    theme() { try { return C && api && api.state.view === 'career' ? hostTheme(step()) : null; } catch (e) { return null; } },
    /** The theme key of the upcoming event (for its background music, js/bgm.js). */
    themeKey() { try { return C && api && api.state.view === 'career' ? themeKeyFor(step()) : null; } catch (e) { return null; } },
    init(a) {
      api = a; E = a.E;
      if (global.RLPro) global.RLPro.attach({
        get C() { return C; }, api: () => api, setupFirst, esc: (s) => api.esc(s), news, teamObj, ovr, step, REGIONS, ROOKIE_COUNTRIES, get SCHEDULE() { return SCH(); }, money, salaryFor, valueFor, joinTeam, removeFromTeam, aiFill, recordDeal, bump, save, avatar, addPlayer, placeLabel, nationPlayers, newCareer, eventCfg,
        X: () => X(), render: () => api.render(),
      });
      if (global.RLRoots) global.RLRoots.attach({
        get C() { return C; }, E, CAL, boomHTML: (x) => boomHTML(x), boomsHTML: () => boomsHTML(), boomMark: (x) => boomMark(x), BASE: SCHEDULE, SCH, hash, snake, NATION_COL, calRange, fmtDate, placeLabel, step, themeOf: (c) => { const k = hostKey(c); return (window.RL_EVENT_THEMES || {})[k] ? k : null; }, api: () => api, setupFirst, esc: (s) => api.esc(s), news: (k, h, m) => news(k, h, Object.assign({ nl: 1 }, m)), ovr, rlTeam: teamObj, placements, money, salaryFor, joinTeam, removeFromTeam, addPlayer, bump, save, avatar, newCareer,
      });
      if (global.RLCareerX) global.RLCareerX.attach({
        get C() { return C; }, api: () => api, esc: (s) => api.esc(s), news, teamObj, userTeam, V, homeReg, step, isWindow, REGIONS, money, ovr, standings,
        bubFee: (p) => (p.bub ? bubFee(p) : 0), bubName: (p) => (bubTeam(p) || {}).name || '',
        salaryFor, valueFor, askingSalary, minTierFor, tierOf, tierName, joinTeam, removeFromTeam, aiFill, recordDeal, bump, save, avatar, ageLabel, diff, photoOf,
        openMarket, setObjectives, render: () => api.render(), slots: () => ({ major: slotM(), worlds: slotW() }),
      });
      load(); if (RT()) try { if (RT().upgrade()) save(); } catch (e) { /* stays as it was */ }
      document.addEventListener('keydown', (ev) => {
        if (api.state.view !== 'career' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        if (!C) {
          if (document.querySelector('#modalRoot .modal') || /input|select|textarea/i.test((ev.target && ev.target.tagName) || '')) return;
          const nav = (d) => { const b = document.querySelectorAll('.cs-nav, .pkc-nav')[d > 0 ? 1 : 0]; if (b) { ev.preventDefault(); b.click(); } };
          if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') nav(-1); else if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') nav(1);
          else if (ev.key === 'Enter' && !(ev.target && ev.target.closest && ev.target.closest('button:not(.pkc-row), summary'))) { const b = document.querySelector('.cs-go, .pkc-go'); if (b) b.click(); }
          else if (ev.key === 'Escape') { const S = api.state.ui; if (S.csStart) { if (S.csStep) S.csStep = 0; else S.csStart = null; api.render(); window.scrollTo({ top: 0 }); } else if (api.state.ui.cmode === 'org') { api.state.ui.cmode = null; api.render(); } else if (api.state.ui.cway && api.state.ui.cway !== 'club') { api.state.ui.cway = 'club'; api.render(); } else api.go('home'); }
          return;
        }
        if (document.querySelector('#modalRoot .modal') || /input|select|textarea/i.test((ev.target && ev.target.tagName) || '')) return;
        const TABS = (C && C.viewer ? RT() ? ['central', 'team', 'transfers', 'talents', 'league', 'cups', 'history'] : ['central', 'season'].concat(C.pro ? ['player'] : [], ['transfers', 'teams', 'freestyle', 'history']) : ['central', 'season', 'squad'].concat(X() ? ['tactics'] : [], ['transfers', 'teams', 'freestyle', 'office', 'history'])), VIEWS = ['calendar', 'standings', 'schedule', 'objectives', 'news', 'social'];
        const ui = api.state.ui, k = ev.key.toLowerCase();
        if (k === 'n') { const b = document.querySelector('.fc-next [data-action="career-sim"], .fc-next [data-action="career-close-window"], .fc-next [data-action="career-next-season"]'); if (b && !b.disabled) { ev.preventDefault(); b.click(); } return; }
        if (k === 'q' || k === 'e') { const i = TABS.indexOf(ui.ctab || 'central'); ui.ctab = TABS[(i + (k === 'e' ? 1 : TABS.length - 1)) % TABS.length]; api.render(); }
        else if (!RT() && /^[1-6]$/.test(k) && (k !== '6' || X())) { ui.ctab = 'season'; ui.cview = VIEWS[+k - 1]; api.render(); }
      });
    },
    render, onAction, recordFromT, simRest,
    has: () => !!C,
    unread: () => (C ? unreadCount() : 0),
    /** Save slots: list (newest first), how many are free, and switching / starting a new one. */
    /** No career loaded (e.g. backed out of a new one) but others are saved: load the most recent. */
    ensure: () => { if (!C) { const nx = slotList()[0]; if (nx) switchSlot(nx.id); } },
    saves: () => slotList(), maxSaves: MAX_SLOTS, freeSave: () => !!freeSlot(), openSaves: () => openSaves(), newSave: () => newSlot(), loadSave: (id) => switchSlot(id),
    /** Photo (real or generated) of a career player, by name: used by the tournament ceremony. */
    photoByName: (name, country) => { if (!C) return null; const p = Object.values(C.players).find((x) => x.name === name && (!country || x.country === country)) || Object.values(C.players).find((x) => x.name === name); return p ? photoOf(p) : null; },
    /** Delete the current career (home screen "Start new career"). */
    end: () => { C = null; save(); resetUi(); },
    teamObj: (id) => (C ? teamObj(id) : null),
    summary: () => (C ? { team: RT() ? RT().me() : V() ? { name: 'Neutral viewer' } : teamObj(C.user), season: C.season, lg: RT() ? RT().ev().n : null, step: RT() ? RT().now() : SCH()[C.step].name, stepNo: C.step, steps: SCH().length } : null),
    canAdvance: canAdvanceCheck,
    money,
  };
})(window);
