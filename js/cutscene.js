/* RL Esports Simulator — career Major intros.
 *
 * Every Major host city gets its own short cutscene: the city's colours, a skyline generated from its name,
 * a silhouette of its landmark (drawn from a small set of landmark styles), a welcome in the local language,
 * the city's nickname, then the 16 teams of the field. career.js decides when to play it and passes the field.
 */
(function (global) {
  'use strict';
  /* city → [landmark style, landmark name, nickname] */
  const SCENE = {
    'Copenhagen': ['gables', 'Nyhavn', 'The city of spires'], 'Sydney': ['opera', 'Sydney Opera House', 'The Harbour City'], 'Riyadh': ['ring', 'Kingdom Centre', 'Heart of Arabia'],
    'Los Angeles': ['palms', 'The Hollywood Hills', 'City of Angels'], 'London': ['wheel', 'London Eye & Big Ben', 'The Big Smoke'], 'Rio de Janeiro': ['mountain', 'Sugarloaf Mountain', 'A Cidade Maravilhosa'],
    'Berlin': ['gate', 'Brandenburg Gate', 'Poor but sexy'], 'Tokyo': ['needle', 'Tokyo Skytree', 'The Eastern Capital'], 'Dallas': ['ball', 'Reunion Tower', 'Big D'],
    'Madrid': ['gate', 'Puerta de Alcalá', 'Villa y Corte'], 'Toronto': ['needle', 'CN Tower', 'The Six'], 'Stockholm': ['spire', 'Stockholm City Hall', 'Venice of the North'],
    'Seoul': ['needle', 'N Seoul Tower', 'The Soul of Asia'], 'Mexico City': ['temple', 'Palacio de Bellas Artes', 'CDMX'], 'Paris': ['eiffel', 'Eiffel Tower', 'La Ville Lumière'],
    'São Paulo': ['skyline', 'Avenida Paulista', 'Sampa'], 'Singapore': ['ship', 'Marina Bay Sands', 'The Lion City'], 'Amsterdam': ['gables', 'The canal houses', 'Venice of the North'],
    'Dubai': ['spike', 'Burj Khalifa', 'City of Gold'], 'New York': ['skyline', 'Empire State Building', 'The Big Apple'], 'Buenos Aires': ['obelisk', 'Obelisco', 'Paris of the South'],
    'Melbourne': ['skyline', 'Flinders Street', 'The sporting capital'], 'Barcelona': ['spire', 'Sagrada Família', 'La Ciudad Condal'], 'Johannesburg': ['needle', 'Hillbrow Tower', 'Jozi'],
    'Chicago': ['skyline', 'Willis Tower', 'The Windy City'], 'Lisbon': ['bridge', 'Ponte 25 de Abril', 'City of Seven Hills'], 'Doha': ['skyline', 'West Bay', 'The Pearl of the Gulf'],
    'Bangkok': ['stupa', 'Wat Arun', 'City of Angels'], 'Milan': ['spire', 'Duomo di Milano', 'Capital of design'], 'Montréal': ['ball', 'Biosphère', 'La Métropole'],
    'Istanbul': ['mosque', 'Hagia Sophia', 'Where two continents meet'], 'Auckland': ['needle', 'Sky Tower', 'City of Sails'], 'Warsaw': ['needle', 'Palace of Culture', 'The Phoenix City'],
    'Santiago': ['mountain', 'The Andes', 'Santiago de Chile'], 'Atlanta': ['skyline', 'Peachtree', 'The ATL'], 'Rotterdam': ['bridge', 'Erasmus Bridge', 'Manhattan on the Maas'],
    'Cairo': ['pyramid', 'The Pyramids of Giza', 'City of a Thousand Minarets'], 'Hong Kong': ['skyline', 'Victoria Harbour', 'Asia’s World City'], 'Vienna': ['spire', 'St. Stephen’s Cathedral', 'City of Music'],
    'Seattle': ['needle', 'Space Needle', 'The Emerald City'], 'Abu Dhabi': ['mosque', 'Sheikh Zayed Mosque', 'The capital of the Emirates'], 'Bogotá': ['mountain', 'Monserrate', 'The Athens of South America'],
    'Birmingham': ['gate', 'The Bullring', 'The city of a thousand trades'], 'Prague': ['castle', 'Prague Castle', 'City of a Hundred Spires'], 'Manila': ['skyline', 'Manila Bay', 'Pearl of the Orient'],
    'Casablanca': ['minaret', 'Hassan II Mosque', 'Casa'], 'Orlando': ['palms', 'Lake Eola', 'The City Beautiful'], 'Lima': ['temple', 'Plaza Mayor', 'City of Kings'],
    'Vancouver': ['mountain', 'The North Shore Mountains', 'Hollywood North'], 'Cape Town': ['mountain', 'Table Mountain', 'The Mother City'], 'Raleigh': ['skyline', 'Capitol District', 'City of Oaks'],
    'Jakarta': ['obelisk', 'Monas', 'The Big Durian'], 'Munich': ['onion', 'Frauenkirche', 'Millionendorf'], 'Lyon': ['spire', 'Basilica of Fourvière', 'Capital of gastronomy'],
    'Oslo': ['opera', 'Oslo Opera House', 'Tiger City'], 'Helsinki': ['onion', 'Helsinki Cathedral', 'Daughter of the Baltic'], 'Dublin': ['bridge', 'Samuel Beckett Bridge', 'The Fair City'],
    'Edinburgh': ['castle', 'Edinburgh Castle', 'Auld Reekie'], 'Brussels': ['spire', 'Grand-Place', 'Capital of Europe'], 'Zurich': ['mountain', 'The Alps', 'Little Big City'],
    'Budapest': ['bridge', 'Chain Bridge', 'Pearl of the Danube'], 'Athens': ['temple', 'The Parthenon', 'Cradle of democracy'], 'Rome': ['colosseum', 'The Colosseum', 'The Eternal City'],
    'Marseille': ['onion', 'Notre-Dame de la Garde', 'La Cité Phocéenne'], 'Hamburg': ['wave', 'Elbphilharmonie', 'Gateway to the World'], 'Cologne': ['spire', 'Cologne Cathedral', 'Domstadt'],
    'Kraków': ['castle', 'Wawel Castle', 'City of Kings'], 'Bucharest': ['palace', 'Palace of the Parliament', 'Little Paris'], 'Valencia': ['wave', 'City of Arts and Sciences', 'City of Light'],
    'Porto': ['bridge', 'Dom Luís I Bridge', 'Cidade Invicta'], 'Katowice': ['wave', 'Spodek', 'Heart of esports'], 'Miami': ['palms', 'South Beach', 'The Magic City'],
    'Austin': ['skyline', 'Texas State Capitol', 'Live Music Capital'], 'Denver': ['mountain', 'The Rocky Mountains', 'The Mile High City'], 'Phoenix': ['cactus', 'Camelback Mountain', 'Valley of the Sun'],
    'San Francisco': ['bridge', 'Golden Gate Bridge', 'The City by the Bay'], 'Nashville': ['skyline', 'Batman Building', 'Music City'], 'Philadelphia': ['skyline', 'Independence Hall', 'City of Brotherly Love'],
    'Houston': ['skyline', 'Space City', 'H-Town'], 'Calgary': ['needle', 'Calgary Tower', 'Cowtown'], 'Guadalajara': ['spire', 'Guadalajara Cathedral', 'La Perla Tapatía'],
    'Monterrey': ['mountain', 'Cerro de la Silla', 'Sultana del Norte'], 'Medellín': ['mountain', 'The Aburrá Valley', 'City of Eternal Spring'], 'Montevideo': ['palace', 'Palacio Salvo', 'La Muy Fiel'],
    'Belo Horizonte': ['wave', 'Pampulha', 'Beagá'], 'Quito': ['mountain', 'Pichincha Volcano', 'Light of America'], 'Jeddah': ['spike', 'King Fahd’s Fountain', 'Bride of the Red Sea'],
    'Kuwait City': ['ball', 'Kuwait Towers', 'Pearl of the Gulf'], 'Muscat': ['mosque', 'Sultan Qaboos Grand Mosque', 'Jewel of Arabia'], 'Amman': ['temple', 'The Citadel', 'City of Seven Hills'],
    'Marrakech': ['minaret', 'Koutoubia Mosque', 'The Red City'], 'Tunis': ['minaret', 'Zitouna Mosque', 'The Green City'], 'Osaka': ['castle', 'Osaka Castle', 'The Nation’s Kitchen'],
    'Busan': ['needle', 'Busan Tower', 'Summer Capital'], 'Shanghai': ['ball', 'Oriental Pearl Tower', 'Paris of the East'], 'Taipei': ['pagoda', 'Taipei 101', 'City of Azaleas'],
    'Kuala Lumpur': ['twin', 'Petronas Towers', 'KL'], 'Ho Chi Minh City': ['skyline', 'Bitexco Tower', 'Pearl of the Far East'], 'Mumbai': ['gate', 'Gateway of India', 'City of Dreams'],
    'Brisbane': ['palms', 'Story Bridge', 'Brissie'], 'Perth': ['palms', 'Kings Park', 'City of Lights'], 'Wellington': ['mountain', 'Mount Victoria', 'Windy Welly'],
    'Lagos': ['bridge', 'Third Mainland Bridge', 'Centre of Excellence'], 'Nairobi': ['needle', 'KICC', 'Green City in the Sun'], 'Accra': ['gate', 'Independence Arch', 'The Gateway'],
    'Durban': ['wave', 'Moses Mabhida Stadium', 'Durbs'],
    // Worlds-only hosts
    'Fort Worth': ['wave', 'Dickies Arena', 'Where the West begins'], 'Boston': ['bridge', 'Zakim Bridge', 'Beantown'], 'Las Vegas': ['needle', 'The Strat', 'The Entertainment Capital of the World'],
  };
  const HELLO = {
    Denmark: 'Velkommen til', Norway: 'Velkommen til', Sweden: 'Välkommen till', Finland: 'Tervetuloa', Germany: 'Willkommen in', Austria: 'Willkommen in', Switzerland: 'Willkommen in',
    France: 'Bienvenue à', Belgium: 'Bienvenue à', Spain: 'Bienvenidos a', Mexico: 'Bienvenidos a', Argentina: 'Bienvenidos a', Chile: 'Bienvenidos a', Colombia: 'Bienvenidos a', Peru: 'Bienvenidos a', Ecuador: 'Bienvenidos a', Uruguay: 'Bienvenidos a',
    Brazil: 'Bem-vindos a', Portugal: 'Bem-vindos ao', Italy: 'Benvenuti a', Netherlands: 'Welkom in', Poland: 'Witamy w', Czechia: 'Vítejte v', Hungary: 'Üdvözöljük', Romania: 'Bine ați venit',
    Greece: 'Καλώς ήρθατε', Turkey: 'Hoş geldiniz', Ireland: 'Fáilte go', Japan: 'ようこそ', 'South Korea': '환영합니다', China: '欢迎来到', Taiwan: '歡迎來到', 'Hong Kong': '歡迎來到',
    Thailand: 'ยินดีต้อนรับ', Malaysia: 'Selamat datang ke', Indonesia: 'Selamat datang di', Philippines: 'Mabuhay', Vietnam: 'Chào mừng', India: 'स्वागत है',
    'Saudi Arabia': 'أهلاً بكم', 'United Arab Emirates': 'أهلاً بكم', Qatar: 'أهلاً بكم', Kuwait: 'أهلاً بكم', Oman: 'أهلاً بكم', Jordan: 'أهلاً بكم', Egypt: 'أهلاً بكم', Morocco: 'Marhaba', Tunisia: 'Marhaba',
    Kenya: 'Karibu', 'South Africa': 'Sawubona', Nigeria: 'Welcome to', Ghana: 'Akwaaba', 'New Zealand': 'Kia ora', Australia: 'G’day', Canada: 'Welcome to', 'United States': 'Welcome to', 'United Kingdom': 'Welcome to',
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function seeded(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }

  /** The intro data for a city: the hand-made list above, or the extra hosts in js/introdata.js. */
  const sceneOf = (city) => SCENE[city] || (global.RL_INTRO_SCENE || {})[city] || null;
  const helloOf = (city, country) => (global.RL_INTRO_HELLO_CITY || {})[city] || HELLO[country] || (global.RL_INTRO_HELLO || {})[country] || 'Welcome to';

  /* ---------- landmark silhouettes (viewBox 1600 x 600, ground at y=560, centred on x) ---------- */
  const G = 560;
  const R = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
  const LM = {
    eiffel: (x) => `M${x - 150} ${G} C${x - 90} ${G - 120} ${x - 40} ${G - 260} ${x - 14} ${G - 470} L${x - 6} ${G - 520} L${x} ${G - 560} L${x + 6} ${G - 520} L${x + 14} ${G - 470} C${x + 40} ${G - 260} ${x + 90} ${G - 120} ${x + 150} ${G} L${x + 80} ${G} Q${x} ${G - 120} ${x - 80} ${G} Z` + R(x - 70, G - 200, 140, 14) + R(x - 32, G - 360, 64, 10),
    needle: (x) => `M${x - 18} ${G} L${x - 8} ${G - 330} L${x - 40} ${G - 340} Q${x} ${G - 400} ${x + 40} ${G - 340} L${x + 8} ${G - 330} L${x + 18} ${G}Z M${x - 4} ${G - 380} L${x} ${G - 540} L${x + 4} ${G - 380}Z` + R(x - 26, G - 230, 52, 18),
    ball: (x) => `M${x - 14} ${G} L${x - 10} ${G - 300} L${x + 10} ${G - 300} L${x + 14} ${G}Z M${x} ${G - 290} m-62 -50 a62 62 0 1 0 124 0 a62 62 0 1 0 -124 0 M${x - 3} ${G - 400} L${x} ${G - 470} L${x + 3} ${G - 400}Z M${x - 40} ${G - 140} a40 40 0 1 0 80 0 a40 40 0 1 0 -80 0`,
    spike: (x) => `M${x - 70} ${G} L${x - 60} ${G - 150} L${x - 40} ${G - 150} L${x - 34} ${G - 300} L${x - 18} ${G - 300} L${x - 14} ${G - 420} L${x - 5} ${G - 420} L${x} ${G - 565} L${x + 5} ${G - 420} L${x + 14} ${G - 420} L${x + 20} ${G - 330} L${x + 38} ${G - 330} L${x + 44} ${G - 180} L${x + 64} ${G - 180} L${x + 74} ${G}Z`,
    twin: (x) => [-60, 60].map((d) => `M${x + d - 34} ${G} L${x + d - 34} ${G - 330} L${x + d - 24} ${G - 360} L${x + d - 14} ${G - 400} L${x + d - 4} ${G - 420} L${x + d} ${G - 520} L${x + d + 4} ${G - 420} L${x + d + 14} ${G - 400} L${x + d + 24} ${G - 360} L${x + d + 34} ${G - 330} L${x + d + 34} ${G}Z`).join(' ') + R(x - 26, G - 260, 52, 12),
    pagoda: (x) => { let d = ''; for (let i = 0; i < 8; i++) { const y = G - 90 - i * 48, w = 46 - i * 1.2; d += `M${x - w} ${y} L${x - w + 8} ${y - 46} L${x + w - 8} ${y - 46} L${x + w} ${y}Z`; } return d + R(x - 52, G - 90, 104, 90) + `M${x - 4} ${G - 474} L${x} ${G - 548} L${x + 4} ${G - 474}Z`; },
    skyline: (x, rnd) => { let d = ''; const ws = [70, 54, 90, 60, 76]; let cx = x - 190; ws.forEach((w, i) => { const h = 260 + rnd() * 230 + (i === 2 ? 70 : 0); d += R(cx, G - h, w, h); if (i === 2) d += `M${cx + w / 2 - 14} ${G - h} L${cx + w / 2} ${G - h - 70} L${cx + w / 2 + 14} ${G - h}Z`; cx += w + 6; }); return d; },
    bridge: (x) => `M${x - 420} ${G - 110} L${x + 420} ${G - 110} L${x + 420} ${G - 96} L${x - 420} ${G - 96}Z` + [-200, 200].map((d) => R(x + d - 14, G - 380, 28, 380) + R(x + d - 22, G - 260, 44, 10) + R(x + d - 22, G - 360, 44, 10)).join('') + `M${x - 420} ${G - 200} Q${x - 300} ${G - 120} ${x - 200} ${G - 380} Q${x} ${G - 60} ${x + 200} ${G - 380} Q${x + 300} ${G - 120} ${x + 420} ${G - 200} L${x + 420} ${G - 194} Q${x + 300} ${G - 112} ${x + 200} ${G - 370} Q${x} ${G - 52} ${x - 200} ${G - 370} Q${x - 300} ${G - 112} ${x - 420} ${G - 194}Z`,
    opera: (x) => [[-150, 130], [-70, 190], [10, 240], [90, 170], [160, 110]].map(([d, h]) => `M${x + d - 70} ${G - 40} Q${x + d - 40} ${G - h - 40} ${x + d + 40} ${G - h - 50} Q${x + d + 10} ${G - h / 2} ${x + d + 30} ${G - 40}Z`).join('') + R(x - 260, G - 40, 520, 40),
    mountain: (x, rnd) => `M${x - 520} ${G} L${x - 330} ${G - 200 - rnd() * 60} L${x - 250} ${G - 150} L${x - 120} ${G - 330 - rnd() * 90} Q${x - 70} ${G - 420} ${x - 20} ${G - 340} L${x + 80} ${G - 240} L${x + 200} ${G - 300 - rnd() * 80} L${x + 360} ${G - 160} L${x + 520} ${G}Z`,
    pyramid: (x) => `M${x - 330} ${G} L${x - 120} ${G - 280} L${x + 90} ${G}Z M${x - 20} ${G} L${x + 160} ${G - 230} L${x + 340} ${G}Z M${x + 260} ${G} L${x + 360} ${G - 120} L${x + 460} ${G}Z`,
    colosseum: (x) => { let d = `M${x - 260} ${G} L${x - 260} ${G - 260} Q${x} ${G - 300} ${x + 230} ${G - 230} L${x + 260} ${G - 160} L${x + 260} ${G}Z`; for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) { const ax = x - 240 + i * 54, ay = G - 40 - r * 76; d += `M${ax} ${ay} L${ax} ${ay - 36} A16 16 0 0 1 ${ax + 32} ${ay - 36} L${ax + 32} ${ay}Z`; } return d; },
    temple: (x) => { let d = `M${x - 230} ${G - 250} L${x} ${G - 330} L${x + 230} ${G - 250}Z` + R(x - 240, G - 250, 480, 26) + R(x - 250, G - 22, 500, 22); for (let i = 0; i < 8; i++) d += R(x - 220 + i * 60, G - 224, 26, 202); return d; },
    mosque: (x) => `M${x - 150} ${G - 200} Q${x - 150} ${G - 360} ${x} ${G - 380} Q${x + 150} ${G - 360} ${x + 150} ${G - 200}Z M${x - 4} ${G - 380} L${x} ${G - 430} L${x + 4} ${G - 380}Z` + R(x - 190, G - 200, 380, 200) + [-280, 280].map((d) => R(x + d - 12, G - 420, 24, 420) + `M${x + d - 14} ${G - 420} L${x + d} ${G - 470} L${x + d + 14} ${G - 420}Z`).join('') + [-120, 120].map((d) => `M${x + d - 60} ${G - 200} Q${x + d} ${G - 290} ${x + d + 60} ${G - 200}Z`).join(''),
    minaret: (x) => R(x - 34, G - 470, 68, 470) + R(x - 42, G - 480, 84, 14) + R(x - 22, G - 540, 44, 60) + `M${x - 24} ${G - 540} L${x} ${G - 580} L${x + 24} ${G - 540}Z` + R(x - 260, G - 120, 220, 120) + R(x + 40, G - 120, 220, 120),
    castle: (x) => { let d = R(x - 260, G - 200, 520, 200); for (let i = 0; i < 13; i++) d += R(x - 260 + i * 40, G - 226, 22, 26); [-200, 0, 200].forEach((o, k) => { const h = k === 1 ? 380 : 300; d += R(x + o - 40, G - h, 80, h) + `M${x + o - 48} ${G - h} L${x + o} ${G - h - 90} L${x + o + 48} ${G - h}Z`; }); return d; },
    spire: (x) => { let d = R(x - 150, G - 220, 300, 220) + `M${x - 150} ${G - 220} L${x} ${G - 300} L${x + 150} ${G - 220}Z`; [-110, 110].forEach((o) => { d += R(x + o - 30, G - 380, 60, 380) + `M${x + o - 34} ${G - 380} L${x + o} ${G - 540} L${x + o + 34} ${G - 380}Z`; }); return d + `M${x - 50} ${G - 120} Q${x} ${G - 220} ${x + 50} ${G - 120}Z`; },
    onion: (x) => R(x - 160, G - 220, 320, 220) + [-90, 90].map((o) => R(x + o - 34, G - 380, 68, 380) + `M${x + o - 40} ${G - 380} Q${x + o - 50} ${G - 440} ${x + o} ${G - 470} Q${x + o + 50} ${G - 440} ${x + o + 40} ${G - 380}Z M${x + o - 3} ${G - 470} L${x + o} ${G - 510} L${x + o + 3} ${G - 470}Z`).join(''),
    gate: (x) => { let d = R(x - 240, G - 300, 480, 50) + R(x - 260, G - 250, 520, 20); for (let i = 0; i < 6; i++) d += R(x - 230 + i * 88, G - 230, 36, 230); return d + `M${x - 60} ${G - 300} L${x - 40} ${G - 370} L${x + 40} ${G - 370} L${x + 60} ${G - 300}Z`; },
    gables: (x, rnd) => { let d = ''; let cx = x - 330; for (let i = 0; i < 9; i++) { const w = 60 + rnd() * 20, h = 200 + rnd() * 120; d += R(cx, G - h, w, h) + `M${cx} ${G - h} L${cx + w / 2} ${G - h - 50 - rnd() * 30} L${cx + w} ${G - h}Z`; cx += w + 4; } return d; },
    palms: (x) => { let d = R(x - 300, G - 170, 120, 170) + R(x + 180, G - 240, 110, 240) + R(x - 160, G - 120, 300, 120); [-380, -20, 360].forEach((o, k) => { const h = 300 + k * 30; d += `M${x + o - 5} ${G} Q${x + o + 20} ${G - h / 2} ${x + o + 6} ${G - h} L${x + o + 14} ${G - h} Q${x + o + 30} ${G - h / 2} ${x + o + 5} ${G}Z`; for (let f = 0; f < 6; f++) { const a = -Math.PI + (f / 5) * Math.PI, ex = x + o + 10 + Math.cos(a) * 90, ey = G - h + Math.sin(a) * 40 + 30; d += `M${x + o + 10} ${G - h} Q${(x + o + 10 + ex) / 2} ${G - h - 40} ${ex} ${ey} Q${(x + o + 10 + ex) / 2} ${G - h - 20} ${x + o + 10} ${G - h + 6}Z`; } }); return d; },
    wheel: (x) => { let d = `M${x - 300} ${G} m0 0 a190 190 0 1 0 380 0 a190 190 0 1 0 -380 0 M${x - 290} ${G} a180 180 0 1 1 360 0 a180 180 0 1 1 -360 0`.replace(/M(\S+) (\S+) m0 0/, 'M$1 $2'); d = `M${x - 300} ${G - 200} a190 190 0 1 0 380 0 a190 190 0 1 0 -380 0 Z M${x - 288} ${G - 200} a178 178 0 1 1 356 0 a178 178 0 1 1 -356 0 Z`; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, ex = x - 110 + Math.cos(a) * 180, ey = G - 200 + Math.sin(a) * 180; d += `M${x - 112} ${G - 202} L${ex} ${ey} L${ex + 3} ${ey + 3} L${x - 108} ${G - 198}Z`; } d += `M${x - 140} ${G} L${x - 110} ${G - 200} L${x - 80} ${G}Z`; return d + R(x + 180, G - 420, 56, 420) + `M${x + 176} ${G - 420} L${x + 208} ${G - 500} L${x + 240} ${G - 420}Z` + R(x + 188, G - 380, 40, 40); },
    stupa: (x) => { let d = ''; [[-200, 0.6], [0, 1], [200, 0.6]].forEach(([o, s]) => { for (let i = 0; i < 6; i++) { const w = (110 - i * 16) * s, h = 46 * s; d += `M${x + o - w} ${G - i * h} L${x + o - w + 10} ${G - (i + 1) * h} L${x + o + w - 10} ${G - (i + 1) * h} L${x + o + w} ${G - i * h}Z`; } d += `M${x + o - 8 * s} ${G - 6 * 46 * s} L${x + o} ${G - 6 * 46 * s - 140 * s} L${x + o + 8 * s} ${G - 6 * 46 * s}Z`; }); return d; },
    ship: (x) => [-170, 0, 170].map((o) => `M${x + o - 34} ${G} L${x + o - 24} ${G - 340} L${x + o + 24} ${G - 340} L${x + o + 34} ${G}Z`).join('') + `M${x - 260} ${G - 340} L${x + 270} ${G - 352} Q${x + 290} ${G - 346} ${x + 270} ${G - 330} L${x - 260} ${G - 320}Z`,
    ring: (x) => `M${x - 90} ${G} L${x - 90} ${G - 330} Q${x - 80} ${G - 520} ${x} ${G - 540} Q${x + 80} ${G - 520} ${x + 90} ${G - 330} L${x + 90} ${G}Z M${x - 50} ${G - 360} Q${x - 50} ${G - 480} ${x} ${G - 490} Q${x + 50} ${G - 480} ${x + 50} ${G - 360}Z` + R(x - 60, G - 362, 120, 14),
    obelisk: (x) => `M${x - 40} ${G} L${x - 26} ${G - 430} L${x} ${G - 480} L${x + 26} ${G - 430} L${x + 40} ${G}Z` + R(x - 260, G - 60, 520, 60),
    wave: (x) => `M${x - 300} ${G} L${x - 300} ${G - 160} Q${x - 220} ${G - 260} ${x - 130} ${G - 190} Q${x - 40} ${G - 290} ${x + 50} ${G - 200} Q${x + 140} ${G - 310} ${x + 230} ${G - 210} Q${x + 270} ${G - 240} ${x + 300} ${G - 220} L${x + 300} ${G}Z` + R(x - 300, G - 160, 600, 12),
    palace: (x) => { let d = R(x - 320, G - 200, 640, 200) + R(x - 120, G - 300, 240, 100) + R(x - 50, G - 400, 100, 100) + `M${x - 50} ${G - 400} L${x} ${G - 460} L${x + 50} ${G - 400}Z`; for (let i = 0; i < 14; i++) d += R(x - 300 + i * 44, G - 160, 14, 26); return d; },
    cactus: (x) => `M${x - 520} ${G} Q${x - 300} ${G - 170} ${x - 160} ${G - 220} Q${x - 60} ${G - 300} ${x + 30} ${G - 210} Q${x + 200} ${G - 160} ${x + 520} ${G}Z` + `M${x + 260} ${G} L${x + 260} ${G - 260} Q${x + 278} ${G - 290} ${x + 296} ${G - 260} L${x + 296} ${G}Z M${x + 260} ${G - 150} L${x + 220} ${G - 150} L${x + 220} ${G - 210} Q${x + 232} ${G - 230} ${x + 244} ${G - 210} L${x + 244} ${G - 166} L${x + 260} ${G - 166}Z`,
  };

  /* more silhouettes for the 891 extra host cities (js/introdata.js) */
  const ARCH_HOLE = (x0, x1, top, spring) => `M${x1} ${G} L${x1} ${spring} Q${x1} ${top} ${(x0 + x1) / 2} ${top} Q${x0} ${top} ${x0} ${spring} L${x0} ${G}Z`; // drawn the other way round: a hole
  const puff = (cx, cy, r) => `M${cx - r} ${cy} a${r} ${r} 0 1 1 ${2 * r} 0 a${r} ${r} 0 1 1 ${-2 * r} 0`;
  Object.assign(LM, {
    catenary: (x) => `M${x - 230} ${G} Q${x} ${G - 780} ${x + 230} ${G} L${x + 196} ${G} Q${x} ${G - 716} ${x - 196} ${G}Z` + R(x - 460, G - 90, 160, 90) + R(x + 280, G - 120, 140, 120),
    arch: (x) => R(x - 220, G - 370, 440, 40) + `M${x - 200} ${G - 330} h400 v330 h-400z` + ARCH_HOLE(x - 70, x + 70, G - 250, G - 170) + R(x - 215, G - 336, 430, 10),
    aqueduct: (x) => { let d = R(x - 500, G - 300, 1000, 40); for (let i = 0; i <= 10; i++) d += R(x - 500 + i * 98, G - 262, 24, 262); for (let i = 0; i < 10; i++) { const a = x - 476 + i * 98, b = a + 74; d += `M${a} ${G - 200} Q${(a + b) / 2} ${G - 280} ${b} ${G - 200} L${b} ${G - 262} L${a} ${G - 262}Z`; } return d; },
    kiln: (x) => [[-210, 1], [-40, 1.25], [130, 0.9]].map(([o, s]) => `M${x + o - 70 * s} ${G} Q${x + o - 92 * s} ${G - 120 * s} ${x + o - 40 * s} ${G - 210 * s} L${x + o - 22 * s} ${G - 270 * s} L${x + o + 22 * s} ${G - 270 * s} L${x + o + 40 * s} ${G - 210 * s} Q${x + o + 92 * s} ${G - 120 * s} ${x + o + 70 * s} ${G}Z`).join('') + R(x + 270, G - 360, 26, 360) + R(x - 330, G - 90, 600, 90),
    gopuram: (x) => { let d = R(x - 320, G - 110, 640, 110); for (let i = 0; i < 8; i++) { const w = 170 - i * 18, y = G - 110 - i * 46; d += `M${x - w} ${y} L${x - w + 8} ${y - 46} L${x + w - 8} ${y - 46} L${x + w} ${y}Z`; } return d + `M${x - 50} ${G - 478} Q${x} ${G - 530} ${x + 50} ${G - 478}Z` + [-30, 0, 30].map((o) => `M${x + o - 4} ${G - 490} L${x + o} ${G - 545} L${x + o + 4} ${G - 490}Z`).join(''); },
    arcbridge: (x) => `M${x - 380} ${G} L${x - 380} ${G - 200} Q${x} ${G - 290} ${x + 380} ${G - 200} L${x + 380} ${G}Z` + `M${x - 300} ${G} L${x + 300} ${G} Q${x} ${G - 420} ${x - 300} ${G}Z` + [-440, 380].map((o) => R(x + o, G - 300, 60, 300) + `M${x + o - 8} ${G - 300} L${x + o + 30} ${G - 350} L${x + o + 68} ${G - 300}Z`).join(''),
    lighthouse: (x) => `M${x - 46} ${G - 60} L${x - 28} ${G - 400} L${x + 28} ${G - 400} L${x + 46} ${G - 60}Z` + R(x - 40, G - 414, 80, 14) + R(x - 22, G - 466, 44, 52) + `M${x - 28} ${G - 466} L${x} ${G - 500} L${x + 28} ${G - 466}Z` + `M${x - 260} ${G} Q${x - 170} ${G - 80} ${x - 60} ${G - 70} L${x + 80} ${G - 66} Q${x + 190} ${G - 50} ${x + 280} ${G}Z` + R(x + 70, G - 130, 120, 64) + `M${x + 60} ${G - 130} L${x + 130} ${G - 170} L${x + 200} ${G - 130}Z`,
    dome: (x) => R(x - 300, G - 150, 600, 150) + R(x - 140, G - 170, 280, 20) + R(x - 110, G - 250, 220, 80) + `M${x - 120} ${G - 250} Q${x - 120} ${G - 410} ${x} ${G - 420} Q${x + 120} ${G - 410} ${x + 120} ${G - 250}Z` + R(x - 16, G - 466, 32, 50) + `M${x - 4} ${G - 466} L${x} ${G - 510} L${x + 4} ${G - 466}Z` + [-250, 250].map((o) => R(x + o - 20, G - 220, 40, 70) + `M${x + o - 24} ${G - 220} Q${x + o} ${G - 260} ${x + o + 24} ${G - 220}Z`).join(''),
    clock: (x) => R(x - 50, G - 400, 100, 400) + `M${x + 28} ${G - 330} a28 28 0 1 0 -56 0 a28 28 0 1 0 56 0` + R(x - 62, G - 412, 124, 16) + R(x - 40, G - 470, 80, 58) + `M${x - 46} ${G - 470} L${x} ${G - 570} L${x + 46} ${G - 470}Z` + R(x - 280, G - 160, 190, 160) + `M${x - 286} ${G - 160} L${x - 185} ${G - 220} L${x - 84} ${G - 160}Z` + R(x + 90, G - 130, 200, 130),
    windmill: (x) => `M${x - 64} ${G} L${x - 38} ${G - 260} L${x + 38} ${G - 260} L${x + 64} ${G}Z M${x - 46} ${G - 260} Q${x} ${G - 330} ${x + 46} ${G - 260}Z` + R(x - 360, G - 40, 720, 40),
    stadium: (x) => `M${x - 400} ${G} L${x - 380} ${G - 140} Q${x} ${G - 220} ${x + 380} ${G - 140} L${x + 400} ${G}Z` + `M${x - 392} ${G - 170} Q${x} ${G - 262} ${x + 392} ${G - 170} L${x + 390} ${G - 150} Q${x} ${G - 240} ${x - 390} ${G - 150}Z` + [-450, 440].map((o) => R(x + o - 6, G - 380, 12, 380) + R(x + o - 34, G - 404, 68, 30)).join(''),
    statue: (x) => `M${x - 420} ${G} Q${x - 200} ${G - 70} ${x - 90} ${G - 120} L${x + 90} ${G - 120} Q${x + 200} ${G - 70} ${x + 420} ${G}Z` + R(x - 55, G - 190, 110, 90) + R(x - 75, G - 210, 150, 22) + `M${x - 34} ${G - 210} L${x - 24} ${G - 350} L${x + 24} ${G - 350} L${x + 34} ${G - 210}Z` + R(x - 125, G - 362, 250, 16) + R(x - 30, G - 372, 60, 26) + `M${x - 16} ${G - 392} a16 18 0 1 1 32 0 a16 18 0 1 1 -32 0`,
    volcano: (x) => `M${x - 540} ${G} L${x - 140} ${G - 390} Q${x - 90} ${G - 404} ${x - 60} ${G - 384} L${x + 40} ${G - 396} Q${x + 90} ${G - 410} ${x + 130} ${G - 388} L${x + 540} ${G}Z` ,
    cranes: (x) => [-260, -20, 220].map((o) => { const c = x + o; return `M${c - 50} ${G} L${c - 40} ${G - 230} L${c - 28} ${G - 230} L${c - 38} ${G}Z M${c + 38} ${G} L${c + 28} ${G - 230} L${c + 40} ${G - 230} L${c + 50} ${G}Z` + R(c - 50, G - 244, 100, 16) + R(c - 170, G - 262, 330, 14) + R(c - 6, G - 340, 12, 80) + `M${c} ${G - 340} L${c - 160} ${G - 262} L${c - 150} ${G - 262} L${c} ${G - 328}Z M${c} ${G - 340} L${c + 150} ${G - 262} L${c + 140} ${G - 262} L${c} ${G - 328}Z`; }).join('') + [0, 1, 2, 3, 4, 5, 6].map((i) => R(x - 470 + i * 140, G - 44, 128, 44) + (i % 2 ? R(x - 450 + i * 140, G - 84, 110, 40) : '')).join(''),
    waterfall: (x) => `M${x - 540} ${G} L${x - 540} ${G - 236} L${x - 470} ${G - 258} L${x - 400} ${G - 242} L${x - 320} ${G - 268} L${x - 230} ${G - 250} L${x - 150} ${G - 274} L${x - 74} ${G - 262} L${x - 74} ${G}Z M${x + 74} ${G} L${x + 74} ${G - 268} L${x + 150} ${G - 284} L${x + 240} ${G - 262} L${x + 330} ${G - 290} L${x + 430} ${G - 266} L${x + 540} ${G - 280} L${x + 540} ${G}Z` + [-430, -290, -190, 200, 300, 470].map((o, k) => `M${x + o - 16} ${G - 250 - (k % 3) * 8} L${x + o} ${G - 312 - (k % 2) * 16} L${x + o + 16} ${G - 250 - (k % 3) * 8}Z`).join('') + [0, 1, 2, 3, 4, 5, 6].map((i) => R(x - 66 + i * 19, G - 262, 9, 262)).join(''),
    tiered: (x) => { let d = R(x - 200, G - 60, 400, 60); for (let i = 0; i < 5; i++) { const wb = G - 60 - i * 86, wt = wb - 56, w = 150 - i * 20; d += R(x - w * 0.52, wt, w * 1.04, 56) + `M${x - w} ${wt - 16} Q${x - w * 0.75} ${wt + 6} ${x - w * 0.5} ${wt + 4} L${x + w * 0.5} ${wt + 4} Q${x + w * 0.75} ${wt + 6} ${x + w} ${wt - 16} Q${x + w * 0.6} ${wt - 10} ${x + w * 0.45} ${wt - 30} L${x - w * 0.45} ${wt - 30} Q${x - w * 0.6} ${wt - 10} ${x - w} ${wt - 16}Z`; } return d + R(x - 4, G - 560, 8, 76) + [0, 1, 2].map((k) => R(x - 12 + k * 2, G - 540 + k * 16, 24 - k * 4, 5)).join(''); },
    dunes: (x) => `M${x - 560} ${G} Q${x - 420} ${G - 200} ${x - 260} ${G - 150} Q${x - 150} ${G - 110} ${x - 40} ${G - 210} Q${x + 80} ${G - 320} ${x + 200} ${G - 180} Q${x + 330} ${G - 80} ${x + 440} ${G - 140} Q${x + 520} ${G - 170} ${x + 560} ${G}Z` + [-300, -260, -220].map((o, k) => `M${x + o} ${G - 160 + k * 2} q8 -22 18 -8 q6 -14 14 0 l8 0 l0 16 l-40 0z`).join(''),
    savanna: (x, rnd) => { let d = `M${x - 560} ${G - 70} Q${x - 300} ${G - 110} ${x - 170} ${G - 220} L${x + 50} ${G - 232} Q${x + 170} ${G - 150} ${x + 560} ${G - 80} L${x + 560} ${G} L${x - 560} ${G}Z`; const baobab = rnd() < 0.4; [[-320, 1], [40, 1.25], [330, 0.85]].forEach(([o, sc], k) => { const c = x + o; if (baobab && k === 1) { d += `M${c - 34} ${G} Q${c - 24} ${G - 170} ${c - 44} ${G - 240} L${c + 44} ${G - 240} Q${c + 24} ${G - 170} ${c + 34} ${G}Z` + [-60, -20, 20, 60].map((b) => R(c + b - 6, G - 280 + Math.abs(b) / 2, 12, 46)).join(''); return; } const h = 190 * sc; d += `M${c - 7} ${G} L${c - 3} ${G - h} L${c + 3} ${G - h} L${c + 7} ${G}Z M${c - 130 * sc} ${G - h} Q${c} ${G - h - 64 * sc} ${c + 130 * sc} ${G - h} Q${c} ${G - h + 22 * sc} ${c - 130 * sc} ${G - h}Z`; }); return d; },
    torii: (x) => R(x - 170, G - 330, 30, 330) + R(x + 140, G - 330, 30, 330) + `M${x - 250} ${G - 350} Q${x} ${G - 328} ${x + 250} ${G - 350} L${x + 262} ${G - 388} Q${x} ${G - 362} ${x - 262} ${G - 388}Z` + R(x - 200, G - 302, 400, 18) + R(x - 12, G - 350, 24, 48) + `M${x - 520} ${G} Q${x - 300} ${G - 90} ${x - 120} ${G - 40} L${x + 120} ${G - 40} Q${x + 300} ${G - 110} ${x + 520} ${G}Z`,
    kasbah: (x, rnd) => { let d = R(x - 320, G - 150, 660, 150); [-280, -130, 20, 170, 300].forEach((o) => { const c = x + o, w = 46 + rnd() * 16, h = 220 + rnd() * 140; d += `M${c - w} ${G} L${c - w + 10} ${G - h} L${c + w - 10} ${G - h} L${c + w} ${G}Z`; for (let k = 0; k < 4; k++) d += R(c - w + 10 + k * ((2 * w - 20) / 4) + 2, G - h - 18, 12, 18); }); return d; },
  });

  /* ---------- landmark effects: what moves on the landmark once it has appeared ---------- */
  function sailsOf(x) {
    let d = ''; const hy = G - 290;
    for (let k = 0; k < 4; k++) { const a = (25 + k * 90) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), pt = (r, w) => `${(x + c * r - s * w).toFixed(1)} ${(hy + s * r + c * w).toFixed(1)}`; d += `M${pt(24, -4)} L${pt(240, -4)} L${pt(240, 34)} L${pt(40, 34)}Z`; }
    return d + `M${x - 14} ${hy} a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0`;
  }
  /** Extra SVG drawn on top of the landmark (same 1600 x 600 space). */
  function lmFx(style, x) {
    const o = (px, py) => `style="transform-origin:${px}px ${py}px"`;
    if (style === 'windmill') return `<g class="lmfx-spin" ${o(x, G - 290)}><path class="cut-lm" d="${sailsOf(x)}" fill="url(#cutLm)"/></g>`;
    let h = '';
    if (style === 'lighthouse') {
      const ly = G - 440;
      h = `<defs><linearGradient id="lmBeam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff8d8" stop-opacity=".75"/><stop offset="1" stop-color="var(--c)" stop-opacity="0"/></linearGradient></defs>
        <g class="lmfx-beam" ${o(x, ly)}><path d="M${x} ${ly - 6} L${x + 950} ${ly - 150} L${x + 950} ${ly + 110} L${x} ${ly + 6}Z" fill="url(#lmBeam)"/></g>
        <circle class="lmfx-lamp" cx="${x}" cy="${ly}" r="16"/>`;
    } else if (style === 'waterfall') {
      for (let i = 0; i < 7; i++) h += `<line class="lmfx-flow" x1="${x - 61.5 + i * 19}" y1="${G - 262}" x2="${x - 61.5 + i * 19}" y2="${G}" style="--d:${(-i * 0.13).toFixed(2)}s"/>`;
      h += [-90, -30, 30, 90].map((dx, k) => `<circle class="lmfx-mist" cx="${x + dx}" cy="${G - 20}" r="54" style="--d:${(k * 0.6).toFixed(1)}s"/>`).join('');
    } else if (style === 'volcano') {
      h = `<ellipse class="lmfx-glow" cx="${x - 5}" cy="${G - 392}" rx="120" ry="34"/>` + [0, 1, 2, 3, 4].map((k) => `<circle class="lmfx-smoke" cx="${x - 10 + k * 8}" cy="${G - 410}" r="${30 + k * 6}" style="--d:${(k * 1.1).toFixed(1)}s"/>`).join('');
    } else if (style === 'stadium') {
      h = [[x - 450, 1], [x + 440, -1]].map(([fx, dir], k) => `<path class="lmfx-cone" d="M${fx - 28} ${G - 389} L${fx + 28} ${G - 389} L${fx + dir * 360} ${G - 120} L${fx + dir * 60} ${G - 90}Z" style="--d:${(k * 0.35).toFixed(2)}s"/><rect class="lmfx-flood" x="${fx - 34}" y="${G - 404}" width="68" height="30" style="--d:${(k * 0.35).toFixed(2)}s"/>`).join('');
    } else if (style === 'needle' || style === 'spike' || style === 'ball' || style === 'twin') {
      const tops = style === 'twin' ? [[x - 60, G - 522], [x + 60, G - 522]] : [[x, { needle: G - 542, spike: G - 567, ball: G - 472 }[style]]];
      h = tops.map(([tx, ty], k) => `<circle class="lmfx-blink" cx="${tx}" cy="${ty}" r="7" style="--d:${(k * 0.5).toFixed(1)}s"/>`).join('');
    } else if (style === 'clock') {
      h = `<g class="lmfx-hand" ${o(x, G - 330)}><rect x="${x - 2}" y="${G - 352}" width="4" height="22" rx="2"/></g><g class="lmfx-hand slow" ${o(x, G - 330)}><rect x="${x - 2.5}" y="${G - 345}" width="5" height="15" rx="2"/></g>`;
    }
    return h ? `<g class="lmfx lmfx-${style}" aria-hidden="true">${h}</g>` : '';
  }

  function skyline(rnd) {
    // background buildings, generated from the city's name so every host looks different
    let d = '', x = 0;
    while (x < 1600) { const w = 40 + rnd() * 90, h = 90 + rnd() * rnd() * 300; d += R(x, G - h, w, h); if (rnd() < 0.18) d += `M${x + w / 2 - 3} ${G - h} L${x + w / 2} ${G - h - 40 - rnd() * 40} L${x + w / 2 + 3} ${G - h}Z`; x += w + 2 + rnd() * 10; }
    return d;
  }
  function skylineFar(rnd) {
    // a hazy second row of buildings further away, for depth
    let d = '', x = -20;
    while (x < 1620) { const w = 30 + rnd() * 70, h = 160 + rnd() * rnd() * 300; d += R(x, G - h - 10, w, h + 10); if (rnd() < 0.12) d += `M${x + w / 2 - 2} ${G - h - 10} L${x + w / 2} ${G - h - 60} L${x + w / 2 + 2} ${G - h - 10}Z`; x += w + rnd() * 6; }
    return d;
  }
  function windows(rnd) {
    let out = '';
    for (let i = 0; i < 70; i++) out += `<rect x="${Math.round(rnd() * 1600)}" y="${Math.round(G - 20 - rnd() * 200)}" width="4" height="6" style="--d:${(rnd() * 2).toFixed(2)}s"/>`;
    return out;
  }

  /* ---------- what makes each Major's intro its own ----------
     mood: the host city's atmosphere (sky, sun or moon, weather, local time); open: the camera move that reveals
     the city; title: how the city name lands. Mood comes from the city's climate; open and title are drawn from
     the city's name, so the same city always gets the same intro and different cities rarely share all three. */
  const MOODS = {
    neon: 'Tokyo Seoul Hong Kong|Shanghai|Singapore|Busan|Taipei|Kuala Lumpur|Bangkok|Ho Chi Minh City|Manila|Las Vegas|Mumbai',
    aurora: 'Stockholm|Oslo|Helsinki|Calgary|Edinburgh',
    desert: 'Dubai|Riyadh|Doha|Abu Dhabi|Jeddah|Kuwait City|Muscat|Cairo|Phoenix|Marrakech|Amman|Casablanca|Tunis',
    golden: 'Paris|Rome|Madrid|Barcelona|Lisbon|Athens|Milan|Valencia|Porto|Prague|Vienna|Budapest|Lyon|Marseille|Kraków|Bucharest|Istanbul|Los Angeles|Austin|Nashville',
    fog: 'London|Birmingham|Dublin|Hamburg|Seattle|San Francisco|Amsterdam|Rotterdam|Brussels|Cologne|Wellington|Warsaw|Copenhagen',
    tropic: 'Rio de Janeiro|Miami|Brisbane|Perth|Durban|Cape Town|Orlando|Lagos|Jakarta|Accra|Auckland|Montevideo|Lima',
    fireworks: 'Sydney|New York|Berlin|Mexico City|Buenos Aires|São Paulo|Belo Horizonte|Bogotá|Melbourne',
    storm: 'Chicago|Dallas|Houston|Atlanta|Raleigh|Philadelphia|Fort Worth|Boston|Johannesburg|Nairobi',
    blossom: 'Osaka|Vancouver|Guadalajara|Medellín',
    snow: 'Denver|Zurich|Toronto|Montréal|Santiago|Quito|Munich|Katowice|Monterrey',
  };
  const MOOD_OF = {};
  Object.entries(MOODS).forEach(([m, list]) => list.replace('Tokyo Seoul', 'Tokyo|Seoul').split('|').forEach((c) => (MOOD_OF[c] = m)));
  /* local time window [from, to] in hours, weather words, temperature range °C */
  const MOOD_INFO = {
    neon: [[21, 24], ['light rain', 'drizzle', 'rain'], [9, 18]], aurora: [[21, 24], ['clear, aurora visible', 'light snow'], [-12, -2]],
    desert: [[17, 19], ['clear', 'hazy', 'warm wind'], [29, 41]], golden: [[18, 20], ['clear', 'few clouds'], [19, 28]],
    fog: [[7, 9], ['fog', 'drizzle', 'overcast'], [6, 13]], tropic: [[5, 7], ['clear', 'sea breeze'], [23, 30]],
    fireworks: [[22, 24], ['clear', 'mild'], [12, 24]], lantern: [[19, 23], ['clear, lanterns rising', 'warm evening', 'still night'], [17, 28]],
    starry: [[22, 24], ['clear, Milky Way overhead', 'cloudless', 'crisp night'], [3, 15]], storm: [[19, 21], ['thunderstorms', 'heavy rain'], [17, 27]],
    blossom: [[17, 19], ['mild', 'light breeze'], [14, 21]], snow: [[9, 12], ['snow', 'light snow'], [-6, 1]],
  };
  const OPENS = ['bands', 'iris', 'pan', 'drone', 'zoom', 'shutter'];
  const REVEALS = ['draw', 'rise', 'glow', 'wipe']; // how the landmark appears
  const TITLES = ['rise', 'stamp', 'type', 'wave', 'split'];
  const hashN = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  function hashStyle(city) {
    const h = hashN(city);
    const sc = sceneOf(city);
    const mood = MOOD_OF[city] || (sc && MOOD_INFO[sc[3]] ? sc[3] : ['golden', 'fog', 'fireworks', 'storm', 'snow'][h % 5]);
    let open = OPENS[(h >>> 3) % OPENS.length];
    if ((mood === 'aurora' || mood === 'starry') && h % 2) open = 'drone';
    const title = mood === 'neon' ? 'neon' : TITLES[(h >>> 7) % TITLES.length];
    const reveal = REVEALS[(h >>> 11) % REVEALS.length];
    return { mood, open, title, reveal };
  }
  /* Every host city gets its own combination of landmark, sky, camera move, title and landmark reveal:
     each city starts from its hashed choice and steps to the next free one when another city already has it. */
  let TABLE = null;
  function table() {
    if (TABLE) return TABLE;
    TABLE = {};
    const used = new Set(), cities = Object.keys(SCENE).concat(Object.keys(global.RL_INTRO_SCENE || {}));
    cities.forEach((city) => {
      const st = hashStyle(city), lm = (sceneOf(city) || ['skyline'])[0];
      const titles = st.title === 'neon' ? ['neon'] : TITLES, n = OPENS.length * titles.length * REVEALS.length;
      const start = OPENS.indexOf(st.open) * titles.length * REVEALS.length + titles.indexOf(st.title) * REVEALS.length + REVEALS.indexOf(st.reveal);
      for (let k = 0; k < n; k++) {
        const idx = (start + k) % n;
        const c = { mood: st.mood, open: OPENS[Math.floor(idx / (titles.length * REVEALS.length))], title: titles[Math.floor(idx / REVEALS.length) % titles.length], reveal: REVEALS[idx % REVEALS.length] };
        const key = [lm, c.mood, c.open, c.title, c.reveal].join('/');
        if (!used.has(key) || k === n - 1) { used.add(key); TABLE[city] = c; break; }
      }
    });
    return TABLE;
  }
  function styleFor(city) { const t = table()[city]; return t ? Object.assign({}, t) : hashStyle(city); }
  function localLine(city, mood) {
    const r = seeded(city + '|t'), [hrs, wx, tmp] = MOOD_INFO[mood];
    const hh = Math.floor(hrs[0] + r() * (hrs[1] - hrs[0])) % 24, mm = Math.floor(r() * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} local · ${wx[Math.floor(r() * wx.length)]} · ${Math.round(tmp[0] + r() * (tmp[1] - tmp[0]))}°C`;
  }
  const ICON = { lantern: '🏮', starry: '✨', neon: '🌧', aurora: '🌌', desert: '🌅', golden: '🌇', fog: '🌫', tropic: '🌊', fireworks: '🎆', storm: '⛈', blossom: '🌸', snow: '❄' };
  /** Weather and sky layers: `back` sits behind the skyline, `front` in front of it. */
  function fx(mood, rnd) {
    const n = (k) => (global.matchMedia && global.matchMedia('(max-width: 760px)').matches ? Math.round(k * 0.55) : k);
    const many = (k, f) => Array.from({ length: n(k) }, (_, i) => f(i)).join('');
    const pct = () => (rnd() * 100).toFixed(1) + '%';
    const stars = (k) => `<div class="cfx-stars">${many(k, () => `<i style="left:${pct()};top:${(rnd() * 55).toFixed(1)}%;--d:${(rnd() * 3).toFixed(2)}s;--z:${(1 + rnd() * 2).toFixed(1)}px"></i>`)}</div>`;
    const rain = (k, heavy) => `<div class="cfx-rain${heavy ? ' heavy' : ''}">${many(k, () => `<i style="left:${pct()};--d:${(rnd() * 1.2).toFixed(2)}s;--s:${(0.45 + rnd() * 0.4).toFixed(2)}s;--h:${Math.round(50 + rnd() * 60)}px"></i>`)}</div>`;
    const snow = (k) => `<div class="cfx-snow">${many(k, () => `<i style="left:${pct()};--d:${(-rnd() * 10).toFixed(2)}s;--s:${(6 + rnd() * 7).toFixed(1)}s;--z:${(3 + rnd() * 5).toFixed(1)}px;--w:${Math.round(-30 + rnd() * 60)}px"></i>`)}</div>`;
    const birds = (k) => `<div class="cfx-birds">${many(k, (i) => `<svg viewBox="0 0 40 16" style="top:${(10 + rnd() * 30).toFixed(1)}%;--d:${(1.4 + i * 0.35 + rnd() * 0.3).toFixed(2)}s;--s:${(11 + rnd() * 5).toFixed(1)}s;--z:${Math.round(18 + rnd() * 16)}px"><path d="M2 12 Q11 1 20 10 Q29 1 38 12"/></svg>`)}</div>`;
    if (mood === 'neon') return { back: stars(30), front: rain(70) + '<div class="cfx-wet"></div>' };
    if (mood === 'aurora') return { back: stars(90) + '<div class="cfx-aurora"><i></i><i></i><i></i></div><div class="cfx-moon"></div>', front: snow(40) };
    if (mood === 'desert') return { back: '', front: `<div class="cfx-sand">${many(60, () => `<i style="top:${(45 + rnd() * 55).toFixed(1)}%;--d:${(-rnd() * 4).toFixed(2)}s;--s:${(1.6 + rnd() * 2.2).toFixed(2)}s"></i>`)}</div><div class="cfx-haze"></div>` };
    if (mood === 'golden') return { back: birds(7) + '<div class="cfx-flare"></div>', front: '' };
    if (mood === 'fog') return { back: '', front: '<div class="cfx-fog"><i></i><i></i><i></i></div>' + rain(40) };
    if (mood === 'tropic') return { back: birds(5), front: '' };
    if (mood === 'fireworks') return { back: stars(60) + `<div class="cfx-fw">${many(7, (i) => `<span style="left:${(10 + rnd() * 80).toFixed(1)}%;top:${(8 + rnd() * 34).toFixed(1)}%;--d:${(1.2 + i * 0.75 + rnd() * 0.5).toFixed(2)}s;--c2:var(--${['a', 'c', 'a', 'c', 'b'][i % 5]})">${Array.from({ length: 14 }, (_, k) => `<i style="--k:${k}"></i>`).join('')}</span>`)}</div>`, front: '' };
    if (mood === 'storm') return { back: '<div class="cfx-clouds"><i></i><i></i><i></i><i></i></div><svg class="cfx-bolt" viewBox="0 0 100 300" preserveAspectRatio="none"><path d="M60 0 L35 120 L58 120 L30 300 L80 100 L55 100 L75 0Z"/></svg>', front: rain(110, true) + '<div class="cfx-flash"></div>' };
    if (mood === 'blossom') return { back: '', front: `<div class="cfx-petals">${many(36, () => `<i style="left:${pct()};--d:${(-rnd() * 9).toFixed(2)}s;--s:${(7 + rnd() * 6).toFixed(1)}s;--z:${(7 + rnd() * 6).toFixed(1)}px;--w:${Math.round(60 + rnd() * 140)}px;--r:${Math.round(rnd() * 360)}deg"></i>`)}</div>` };
    if (mood === 'snow') return { back: '', front: snow(80) };
    if (mood === 'lantern') return { back: stars(40) + '<div class="cfx-moon"></div>', front: `<div class="cfx-lanterns">${many(22, () => `<i style="left:${pct()};--d:${(-rnd() * 12).toFixed(2)}s;--s:${(9 + rnd() * 7).toFixed(1)}s;--z:${(8 + rnd() * 10).toFixed(1)}px;--w:${Math.round(-40 + rnd() * 80)}px"></i>`)}</div>` };
    if (mood === 'starry') return { back: stars(140) + '<div class="cfx-milky"></div>' + `<div class="cfx-shoot">${many(3, (i) => `<i style="left:${(15 + rnd() * 60).toFixed(1)}%;top:${(6 + rnd() * 25).toFixed(1)}%;--d:${(1.6 + i * 1.7 + rnd() * 0.6).toFixed(2)}s"></i>`)}</div>`, front: '' };
    return { back: '', front: '' };
  }

  /* ---------- the reveal moment: something happens over the landmark just before the field is shown ---------- */
  const MOMENTS = ['drones', 'searchlights', 'burst', 'flyby', 'glint', 'balloons', 'confetti', 'lasers', 'sweep', 'beacon', 'pulse', 'skywrite'];
  function momentOf(city, mood) {
    let i = (hashN(city + '|moment') >>> 3) % MOMENTS.length;
    if ((mood === 'fireworks' && MOMENTS[i] === 'burst') || (mood === 'storm' && MOMENTS[i] === 'glint')) i = (i + 1) % MOMENTS.length;
    return MOMENTS[i];
  }
  function momentHtml(m, o, rnd) {
    const many = (n, f) => Array.from({ length: n }, (_, k) => f(k)).join('');
    if (m === 'drones') { const code = global.RLOpener && global.RLOpener.codeOf ? global.RLOpener.codeOf(o.city) : o.city.slice(0, 3).toUpperCase(); return `<div class="cmo-drones"><b>${esc(code)}</b></div>`; }
    if (m === 'searchlights') return `<div class="cmo-beams">${many(4, (k) => `<i style="--k:${k};--a0:${(-38 + k * 22 + rnd() * 8).toFixed(0)}deg;--off:${(-18 + k * 12).toFixed(0)}%"></i>`)}</div>`;
    if (m === 'burst') return `<div class="cmo-burst">${many(3, (b) => `<span style="--x:${(-22 + b * 22 + rnd() * 8).toFixed(0)}%;--y:${(8 + rnd() * 18).toFixed(0)}%;--t:${(b * 0.32).toFixed(2)}s;--col:var(--${['a', 'c', 'a'][b]})">${many(20, (k) => `<i style="--r:${k * 18}deg"></i>`)}</span>`)}</div>`;
    if (m === 'flyby') return `<div class="cmo-fly">${['a', 'c', 'w'].map((c, k) => `<i style="--k:${k};--col:${c === 'w' ? '#fff' : `var(--${c})`};--tilt:${(-8 + k * 5 + rnd() * 4).toFixed(1)}deg"></i>`).join('')}</div>`;
    if (m === 'balloons') return `<div class="cmo-balloons">${many(7, (k) => `<span style="--x:${(8 + k * 13 + rnd() * 6).toFixed(1)}%;--s:${(0.6 + rnd() * 0.7).toFixed(2)};--t:${(rnd() * 0.9).toFixed(2)}s;--col:${['var(--a)', 'var(--c)', '#fff', 'var(--a)', 'var(--c)', '#ffb347', '#fff'][k]}"><i></i><b></b></span>`)}</div>`;
    if (m === 'confetti') return `<div class="cmo-confetti">${many(46, (k) => `<i style="left:${(rnd() * 100).toFixed(1)}%;--t:${(rnd() * 0.8).toFixed(2)}s;--s:${(1.6 + rnd() * 1.4).toFixed(2)}s;--w:${Math.round(-60 + rnd() * 120)}px;--rot:${Math.round(360 + rnd() * 720)}deg;--col:${['var(--a)', 'var(--c)', '#fff'][k % 3]}"></i>`)}</div>`;
    if (m === 'lasers') return `<div class="cmo-lasers">${many(7, (k) => `<i style="--a0:${(-60 + k * 20).toFixed(0)}deg;--k:${k};--col:${k % 2 ? 'var(--c)' : 'var(--a)'}"></i>`)}</div>`;
    if (m === 'sweep') return `<div class="cmo-sweep"><i></i></div>`;
    if (m === 'beacon') return `<div class="cmo-beacon"><i></i><b></b></div>`;
    if (m === 'pulse') return `<div class="cmo-pulse">${many(4, (k) => `<i style="--k:${k}"></i>`)}</div>`;
    if (m === 'skywrite') { const code = global.RLOpener && global.RLOpener.codeOf ? global.RLOpener.codeOf(o.city) : o.city.slice(0, 3).toUpperCase(); return `<div class="cmo-sky"><b>${Array.from(code).map((ch, k) => `<span style="--k:${k}">${esc(ch)}</span>`).join('')}</b><i></i></div>`; }
    return `<div class="cmo-glint"><i></i><b></b></div>`;
  }

  /* ---------- the structure of the city scene: what comes first, and how ---------- */
  const ACTS = ['classic', 'lmfirst', 'titlecard', 'board', 'countdown', 'cinema'];
  const ACT_TD = { lmfirst: 1.5, cinema: 0.5 }; // seconds the city name waits for the landmark
  const ACT_PRE = { titlecard: 1500, board: 2100, countdown: 1450 }; // a card that plays before the city scene, in ms
  const actOf = (city) => ACTS[(hashN(city + '|act') >>> 5) % ACTS.length];
  function actHtml(act, o, hello, nick) {
    if (act === 'titlecard') return `<div class="act act-title" aria-hidden="true"><small>${esc(hello)}</small><b style="--len:${Math.max(...o.city.split(' ').map((w) => w.length))}">${esc(o.city)}</b><span>${esc(nick)}</span></div>`;
    if (act === 'board') {
      const code = global.RLOpener && global.RLOpener.codeOf ? global.RLOpener.codeOf(o.city) : o.city.slice(0, 3).toUpperCase();
      const cell = (txt, base) => Array.from(String(txt).toUpperCase()).map((ch, k) => `<i style="--k:${base + k}">${ch === ' ' ? '&nbsp;' : esc(ch)}</i>`).join('');
      return `<div class="act act-board" aria-hidden="true"><div class="bd"><div class="bd-h"><span>Arrivals</span><span>${esc(o.kicker || '')}</span></div>
        <div class="bd-r"><small>Flight</small><b>${cell('RL' + (hashN(o.city) % 900 + 100), 0)}</b><small>From</small><b>${cell('Everywhere', 2)}</b></div>
        <div class="bd-r bd-main"><small>To</small><b>${cell(o.city, 4)}</b></div>
        <div class="bd-r"><small>Gate</small><b>${cell(code, 8)}</b><small>Status</small><b class="bd-ok">${cell('Landed', 12)}</b></div></div></div>`;
    }
    if (act === 'countdown') return `<div class="act act-count" aria-hidden="true">${['3', '2', '1'].map((n, k) => `<b style="--k:${k}">${n}</b>`).join('')}<span>${esc(o.city)}</span></div>`;
    if (act === 'cinema') return `<div class="act act-bars" aria-hidden="true"><i></i><i></i></div>`;
    return '';
  }

  /* ---------- how the 16 teams are revealed ---------- */
  const FIELD_REVEALS = ['drop', 'deal', 'flip', 'ladder', 'wall', 'spot'];
  const FR_HEAD = { drop: 'The field', deal: 'Dealt in', flip: 'The field', ladder: 'Seeding', wall: 'The field', spot: 'Introducing' };
  const REVEAL_OF = (city) => FIELD_REVEALS[(hashN(city + '|field') >>> 4) % FIELD_REVEALS.length];

  /* ---------- composition: camera framing, where the name sits, and a second event in the scene ---------- */
  const FRAMINGS = ['wide', 'close', 'low', 'aerial', 'mirror', 'split'];
  const PLACES = ['tl', 'bl', 'center', 'watermark', 'boxed'];
  const AMBIENTS = { train: 'all', boat: 'tropic fog golden', blimp: 'golden fog tropic desert blossom snow', flock: 'golden tropic blossom fog desert', rainbow: 'fog tropic blossom', banner: 'golden tropic desert blossom', comets: 'starry aurora neon fireworks lantern snow', traffic: 'neon storm fog golden snow lantern', cars: 'all', heli: 'neon storm fog golden snow lantern fireworks', kites: 'golden tropic blossom desert', jets: 'golden desert tropic fog snow blossom fireworks' };
  function compose(city, mood) {
    const h = hashN(city + '|compose');
    let framing = FRAMINGS[h % FRAMINGS.length];
    if (mood === 'tropic' && !['wide', 'mirror', 'split'].includes(framing)) framing = ['wide', 'mirror', 'split'][h % 3];
    const place = framing === 'mirror' ? 'right' : framing === 'split' ? ['tl', 'boxed'][(h >>> 5) % 2] : PLACES[(h >>> 7) % PLACES.length];
    const ok = Object.keys(AMBIENTS).filter((k) => AMBIENTS[k] === 'all' || AMBIENTS[k].split(' ').includes(mood));
    const ambient = ok[(h >>> 11) % ok.length];
    return { framing, place, ambient };
  }
  function ambientHtml(k, o, hello, rnd) {
    const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
    if (k === 'train') return `<div class="amb-train"><i>${many(7, () => '<b></b>')}</i></div>`;
    if (k === 'boat') return `<div class="amb-boat"><i></i></div>`;
    if (k === 'blimp') return `<div class="amb-blimp"><i><span>${esc(o.city)}</span></i></div>`;
    if (k === 'flock') return `<div class="amb-flock">${many(11, (i) => `<svg viewBox="0 0 40 16" style="--k:${i};--x:${(Math.abs(i - 5) * 26 + rnd() * 8).toFixed(0)}px;--y:${(i * 7 - Math.abs(i - 5) * 4 + rnd() * 6).toFixed(0)}px"><path d="M0 8 Q10 0 20 8 Q30 0 40 8 Q30 4 20 11 Q10 4 0 8Z"/></svg>`)}</div>`;
    if (k === 'rainbow') return `<div class="amb-rainbow"><i></i></div>`;
    if (k === 'banner') return `<div class="amb-banner"><i><svg viewBox="0 0 60 20"><path d="M2 10 L40 6 L56 9 L58 11 L40 14Z M30 3 L36 3 L40 10 L28 10Z"/></svg><em></em><span>${esc(hello)} ${esc(o.city)}!</span></i></div>`;
    if (k === 'comets') return `<div class="amb-comets">${many(4, (i) => `<i style="--k:${i};left:${(20 + rnd() * 70).toFixed(0)}%;top:${(4 + rnd() * 26).toFixed(0)}%"></i>`)}</div>`;
    if (k === 'traffic') return `<div class="amb-traffic">${many(10, (i) => `<i style="--k:${i};--y:${(i % 3) * 7}px;--dir:${i % 2 ? 1 : -1};--s:${(1.4 + rnd() * 1.2).toFixed(2)}s"></i>`)}</div>`;
    if (k === 'heli') return `<div class="amb-heli"><i><svg viewBox="0 0 80 30"><path d="M10 14 Q14 6 30 6 L44 6 Q52 8 52 14 L52 20 L20 20 Q10 20 10 14Z M52 12 L76 10 L76 14 L52 16Z M4 3 H58 V5 H4Z M30 20 L28 26 H46 L44 20"/></svg><em></em></i></div>`;
    if (k === 'kites') return `<div class="amb-kites">${many(4, (i) => `<i style="--k:${i};left:${(12 + i * 22 + rnd() * 8).toFixed(0)}%;--col:${['var(--a)', 'var(--c)', '#fff', 'var(--a)'][i]}"><b></b><em></em></i>`)}</div>`;
    if (k === 'jets') return `<div class="amb-jets">${many(2, (i) => `<i style="--k:${i}"><svg viewBox="0 0 60 20"><path d="M2 10 L22 8 L34 0 L38 0 L32 8 L50 8 L58 10 L50 12 L32 12 L38 20 L34 20 L22 12Z"/></svg></i>`)}</div>`;
    if (k === 'cars') return `<div class="amb-cars">${many(3, (i) => `<i style="--k:${i};--col:${['var(--a)', 'var(--c)', '#fff'][i]}"><svg viewBox="0 0 64 22"><path d="M4 16 L8 9 L22 7 L32 2 L46 3 L56 9 L60 16 Z"/><circle cx="16" cy="17" r="5"/><circle cx="48" cy="17" r="5"/></svg></i>`)}</div>`;
    return '';
  }

  let cur = null;
  function stop() {
    if (!cur) return;
    cur.dead = true; cur.timers.forEach(clearTimeout);
    document.removeEventListener('keydown', cur.onKey, true);
    if (cur.el.parentNode) cur.el.parentNode.removeChild(cur.el);
    document.documentElement.classList.remove('cer-open');
    cur = null;
    if (global.RLMusic) global.RLMusic.stop();
  }
  /** o: { city, country, flag, palette:{a,b,c}, kicker, field:[{badge,name,mine}], note } */
  function play(o, done) {
    stop();
    const sc = global.RLStudio && global.RLStudio.scene(o.city); // Theme studio: your own landmark, words, sky and title
    const known = sceneOf(o.city), base = known || ['skyline', o.city, o.country];
    const info = sc ? [sc.lm || base[0], sc.lmName || (known ? base[1] : o.city), sc.nick || (known ? base[2] : o.country || '')] : base;
    const rnd = seeded(o.city + '|' + o.country);
    const narrow = global.matchMedia && global.matchMedia('(max-width: 760px)').matches;
    const cmp = o.worlds ? { framing: 'wide', place: 'tl', ambient: null } : compose(o.city, Object.assign(styleFor(o.city), sc && sc.mood ? { mood: sc.mood } : {}).mood);
    const lmX = narrow ? 800 : cmp.framing === 'mirror' ? 480 : 1120, lmBody = (LM[info[0]] || LM.skyline)(lmX, rnd), lm = lmBody + (info[0] === 'windmill' ? sailsOf(lmX) : '');
    const lmFxHtml = lmFx(LM[info[0]] ? info[0] : 'skyline', lmX);
    const { a, b, c } = o.palette;
    const hello = (sc && sc.hello) || helloOf(o.city, o.country);
    let li = 0;
    const words = o.city.split(' ');
    const letters = words.map((w) => `<span class="cut-w">${Array.from(w).map((ch) => { const k = li++; return `<i class="${k % 2 ? 'o' : 'e'}" style="--i:${k}">${esc(ch)}</i>`; }).join('')}</span>`).join(' ');
    const longest = Math.max(...words.map((w) => w.length));
    const backD = skyline(rnd), winH = windows(rnd), farD = skylineFar(seeded(o.city + '|far'));
    const sty = o.worlds ? null : Object.assign(styleFor(o.city), sc && sc.mood ? { mood: sc.mood } : {}, sc && sc.open ? { open: sc.open } : {}, sc && sc.title ? { title: sc.title } : {});
    const layers = sty ? fx(sty.mood, seeded(o.city + '|fx')) : { back: '', front: '' };
    const moment = sty ? momentOf(o.city, sty.mood) : null;
    const reveal = sty && !o.week ? REVEAL_OF(o.city) : 'drop';
    const act = sty && !o.week ? actOf(o.city) : 'classic', td = ACT_TD[act] || 0, pre = ACT_PRE[act] || 0;
    const el = document.createElement('div');
    el.className = 'cut' + (o.worlds ? ' cut-worlds' : ` mood-${sty.mood} open-${sty.open} title-${sty.title} lm-${sty.reveal} act-is-${act} fr-${reveal} fm-${cmp.framing} tp-${cmp.place}`) + (o.week ? ' has-week' : '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Major intro: ' + o.city);
    el.style.cssText = `--a:${a};--b:${b};--c:${c};--td:${td}s`;
    const mainHtml = `
      <div class="cut-world">
      <div class="cut-sky"></div>
      <div class="cut-sun" aria-hidden="true"></div>
      <div class="cfx cfx-back" aria-hidden="true">${layers.back}</div>
      ${o.worlds ? `<div class="cut-beams" aria-hidden="true">${[0, 1, 2, 3, 4, 5].map((k) => `<i style="--k:${k}"></i>`).join('')}</div>
      <svg class="cut-globe" viewBox="-110 -110 220 220" aria-hidden="true"><circle r="100" class="g-o"/>${[0, 1, 2, 3, 4, 5].map((k) => `<ellipse rx="100" ry="100" class="g-m" style="--k:${k}"/>`).join('')}${[-60, -30, 30, 60].map((y) => `<ellipse cy="${y}" rx="${Math.round(Math.sqrt(10000 - y * y))}" ry="${Math.round(Math.sqrt(10000 - y * y) * 0.22)}" class="g-p"/>`).join('')}<ellipse rx="100" ry="22" class="g-eq"/>${[[-42, -38], [-62, -22], [8, -30], [40, 6], [-30, 38], [70, 34], [22, 52]].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="4.5" class="g-dot" style="--k:${k}"/>`).join('')}</svg>` : ''}
      ${cmp.place === 'watermark' ? `<div class="cut-wm" aria-hidden="true" style="--len:${o.city.length}">${esc(o.city)}</div>` : ''}
      <svg class="cut-city" viewBox="0 0 1600 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs><linearGradient id="cutLm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b}"/><stop offset="1" stop-color="#05070e"/></linearGradient>
          <linearGradient id="cutRim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c}" stop-opacity=".55"/><stop offset=".12" stop-color="${c}" stop-opacity="0"/><stop offset=".88" stop-color="${c}" stop-opacity="0"/><stop offset="1" stop-color="${c}" stop-opacity=".55"/></linearGradient>
          <linearGradient id="cutTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".18" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <linearGradient id="cutHaze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}" stop-opacity="0"/><stop offset="1" stop-color="${a}" stop-opacity=".45"/></linearGradient></defs>
        <path class="cut-far" d="${farD}"/>
        <rect class="cut-haze" x="0" y="${G - 220}" width="1600" height="220" fill="url(#cutHaze)"/>
        <path class="cut-back" d="${backD}"/>
        <g class="cut-win">${winH}</g>
        <path class="cut-lm" d="${info[0] === 'windmill' ? lmBody : lm}" fill="url(#cutLm)"/>
        <path class="cut-rim" d="${info[0] === 'windmill' ? lmBody : lm}" fill="url(#cutRim)"/><path class="cut-rim" d="${info[0] === 'windmill' ? lmBody : lm}" fill="url(#cutTop)"/>${lmFxHtml}
        <rect class="cut-ground" x="0" y="${G}" width="1600" height="40"/>
      </svg>
      ${sty && sty.mood === 'tropic' ? `<div class="cfx-water" aria-hidden="true"><svg class="cut-city cut-refl" viewBox="0 0 1600 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs><linearGradient id="cutLmR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b}"/><stop offset="1" stop-color="#05070e"/></linearGradient></defs>
        <path class="cut-back" d="${backD}"/>
        <g class="cut-win">${winH}</g>
        <path class="cut-lm" d="${lm}" fill="url(#cutLmR)"/>
        <rect class="cut-ground" x="0" y="${G}" width="1600" height="40"/>
      </svg><i class="cfx-ripple"></i></div>` : ''}
      ${cmp.ambient ? `<div class="amb amb-is-${cmp.ambient}" aria-hidden="true" style="--lx:${(lmX / 16).toFixed(1)}%">${ambientHtml(cmp.ambient, o, hello, seeded(o.city + '|amb'))}</div>` : ''}
      <div class="cfx cfx-front" aria-hidden="true">${layers.front}</div>
      ${moment ? `<div class="cmo cmo-${moment}" aria-hidden="true" style="--lx:${(lmX / 16).toFixed(1)}%">${momentHtml(moment, o, seeded(o.city + '|mo'))}</div>` : ''}
      </div>
      <div class="cut-vig" aria-hidden="true"></div>${narrow ? '' : `<svg class="cut-grain" aria-hidden="true"><filter id="cutNoise"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .55 0"/></filter><rect width="100%" height="100%" filter="url(#cutNoise)"/></svg>`}
      ${pre ? '' : actHtml(act, o, hello, info[2])}
      <div class="cut-bands" aria-hidden="true"><i></i><i></i><i></i></div>
      ${sty && sty.open === 'shutter' ? `<div class="cut-shutter" aria-hidden="true">${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<i style="--k:${k}"></i>`).join('')}</div>` : ''}
      ${cmp.framing === 'split' ? '<div class="cut-panel" aria-hidden="true"></div>' : ''}
      <div class="cut-text">
        ${o.worlds || o.chip ? `<span class="cut-wc">${esc(o.chip || 'World Championship')}</span>` : ''}<span class="cut-kicker">${esc(o.kicker)}</span>
        <span class="cut-hello">${esc(hello)}</span>
        <h1 class="cut-name" aria-label="${esc(o.city)}" style="--len:${longest}">${letters}</h1>
        <span class="cut-country">${o.flag || ''} ${esc(o.country)}</span>
        <span class="cut-lmname">${esc(info[1])} · <em>${esc(info[2])}</em></span>
        ${sty ? `<span class="cut-local">${ICON[sty.mood]} ${esc(localLine(o.city, sty.mood))}</span>` : ''}
      </div>
      <div class="cut-field" aria-label="The field">
        <span class="cut-fh">${o.worlds ? 'The field · ' + (o.field || []).length + ' teams · 7 regions' : (FR_HEAD[reveal] || 'The field') + ' · ' + (o.field || []).length + ' teams'}</span>
        ${o.worlds ? (() => { let i = 0; const regs = []; (o.field || []).forEach((t) => { let g = regs.find((r) => r.k === t.region); if (!g) regs.push((g = { k: t.region, t: [] })); g.t.push(t); }); return `<div class="cut-regs">${regs.map((g) => `<div class="cut-reg"><span class="cut-rk">${esc(g.k)}</span>${g.t.map((t) => `<span class="cut-team${t.mine ? ' mine' : ''}" style="--i:${i++}" title="${esc(t.name)}">${t.badge}<small>${esc(t.short || t.name)}</small></span>`).join('')}</div>`).join('')}</div>`; })()
          : (() => { const n = (o.field || []).length, ord = Array.from({ length: n }, (_, k) => k), rr = seeded(o.city + '|order'); for (let k = n - 1; k > 0; k--) { const j = Math.floor(rr() * (k + 1)); [ord[k], ord[j]] = [ord[j], ord[k]]; }
            return `<div class="cut-grid">${(o.field || []).map((t, i) => `<span class="cut-team${t.mine ? ' mine' : ''}" style="--i:${i};--r:${ord[i]};--dx:${((i % 8) - 3.5) * -12}vw;--dy:${i < 8 ? 30 : 18}vh" title="${esc(t.name)}"><em class="cut-seed">${i + 1}</em>${t.badge}<small>${esc(t.short || t.name)}</small></span>`).join('')}</div>`; })()}
        ${o.holder ? `<p class="cut-holder">🏆 Defending champions: <b>${esc(o.holder)}</b></p>` : ''}
        ${o.note ? `<p class="cut-note">${esc(o.note)}</p>` : ''}
      </div>
      ${o.week ? `<div class="cut-week" aria-label="Worlds Week schedule"><span class="cut-fh">Worlds Week · three world titles</span><div class="cut-days">${o.week.map((d, k) => `<div class="cut-day${d.now ? ' now' : ''}${d.done ? ' done' : ''}" style="--k:${k}">
          <small>${esc(d.day)}${d.now ? ' · <b>Up next</b>' : d.done ? ' · Played' : ''}</small><h3>${esc(d.name)}</h3><p>${esc(d.sub)}</p>
          ${d.list.length ? `<div class="cut-dl">${d.list.map((e) => `<span class="${e.mine ? 'mine' : ''}">${e.badge || ''}<b>${esc(e.name)}</b><i>${esc(e.region || '')}</i></span>`).join('')}</div>` : ''}</div>`).join('')}</div></div>` : ''}
      `;
    // the broadcast opener (js/opener.js): a title sequence cut to the anthem's beat, before the city is revealed
    const song = global.RLMusic && global.RLMusic.compose ? global.RLMusic.compose(o.city, o.city === 'Edinburgh' ? 'Scotland' : o.country, !!o.worlds) : null;
    // Settings → Intros: short skips the broadcast opener (the gallery's intro preview always plays in full)
    const shortIntro = !!(global.RLIntroPrefs && global.RLIntroPrefs.short) && o.chip !== 'Preview';
    const op = global.RLOpener && !shortIntro ? global.RLOpener.build({ city: o.city, country: o.country, flag: o.flag, pal: o.palette, kicker: o.kicker, field: o.field, worlds: !!o.worlds, week: o.week, ewc: o.chip === 'Esports World Cup', flavour: song && song.fname, bpm: song && song.bpm, lm: lmX === 1120 ? lm : (LM[info[0]] || LM.skyline)(1120, seeded(o.city + '|' + o.country)) + (info[0] === 'windmill' ? sailsOf(1120) : ''), lmName: info[1], nick: info[2], hello: hello.replace(/ (to|in|a|ao|à|w|v|u|į|zu|i|gu|long|в|до|till|go|ke|di|til)$/i, '') + (/[!?]$/.test(hello) ? '' : '!') }) : null;
    el.innerHTML = (op ? op.html : '') + '<div class="cut-main"></div><div class="cut-ui"><button class="cut-skip" type="button">Skip intro</button><button class="cut-go" type="button">Let’s go <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div>';
    if (op) el.classList.add('has-op');
    document.body.appendChild(el);
    document.documentElement.classList.add('cer-open');
    const S = (cur = { el, timers: [], dead: false });
    const finish = () => { if (S.dead) return; stop(); if (done) done(); };
    el.querySelector('.cut-skip').addEventListener('click', finish);
    el.querySelector('.cut-go').addEventListener('click', finish);
    S.onKey = (ev) => { if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); finish(); } };
    document.addEventListener('keydown', S.onKey, true);
    const sfx = (n) => global.RLSfx && global.RLSfx.play(n);
    // background music: every host city has its own anthem in its country's musical flavour (js/music.js)
    if (global.RLMusic) global.RLMusic.start({ city: o.city, country: o.city === 'Edinburgh' ? 'Scotland' : o.country, worlds: !!o.worlds });
    S.later = (ms, f) => S.timers.push(setTimeout(() => { if (!S.dead) f(); }, ms));
    const actH = pre ? actHtml(act, o, hello, info[2]) : '';
    const startMain = () => {
    if (pre && !S.preDone) { // the title card, arrivals board or countdown first, then the city
      S.preDone = true;
      el.querySelector('.cut-main').innerHTML = actH;
      el.classList.add('main-on');
      if (act === 'countdown') [0, 1, 2].forEach((k) => S.later(100 + k * 420, () => sfx('click')));
      S.later(pre, startMain);
      return;
    }
    const mainEl = el.querySelector('.cut-main');
    if (S.preBuilt && !pre) mainEl.classList.remove('pre'); // the city scene was built during the opener: just show it
    else { mainEl.classList.remove('pre'); mainEl.innerHTML = mainHtml + (pre ? actH.replace('class="act ', 'class="act leave ') : ''); }
    el.classList.add('main-on');
    if (!op) sfx('whoosh');
    const T0 = td * 1000;
    S.timers.push(setTimeout(() => { if (!S.dead) sfx('impact'); }, 1600 + T0));
    S.timers.push(setTimeout(() => { if (!S.dead) sfx('whoosh'); }, (o.worlds ? 5150 : 4250) + T0));
    if (o.week) S.timers.push(setTimeout(() => { if (!S.dead) sfx('whoosh'); }, 10150));
    if (moment) S.timers.push(setTimeout(() => { if (!S.dead) { el.classList.add('moment'); if (moment !== 'searchlights' && moment !== 'glint') sfx(moment === 'burst' ? 'impact' : 'whoosh'); } }, act === 'lmfirst' ? 2000 : 2600 + T0));
    S.timers.push(setTimeout(() => { if (!S.dead) el.classList.add('beat2'); }, (o.worlds ? 5200 : 4300) + T0));
    // Worlds Week: the schedule of the three events first, then the World Championship field
    if (o.week) S.timers.push(setTimeout(() => { if (!S.dead) el.classList.add('beat3'); }, 10200));
    S.timers.push(setTimeout(() => { const g = el.querySelector('.cut-go'); if (g && !S.dead) { g.classList.add('on'); g.focus({ preventScroll: true }); } }, (o.week ? 12000 : o.worlds ? 7200 : 6200) + T0));
    };
    if (op) {
      sfx('whoosh'); global.RLOpener.run(el.querySelector('.op'), op, S, startMain);
      // build the city scene while the opener's first shot plays, hidden, so showing it later does not stall
      if (!pre) S.later(700, () => { const m = el.querySelector('.cut-main'); if (m && !el.classList.contains('main-on')) { m.classList.add('pre'); m.innerHTML = mainHtml; S.preBuilt = true; } });
    } else startMain();
  }

  /** What there is to say and draw about a city (for the host draw): landmark, nickname, mood, greeting, silhouette. */
  function about(city, country) {
    const st = global.RLStudio && global.RLStudio.scene(city), b = sceneOf(city) || ['skyline', '', '', 'golden'], kind = (st && LM[st.lm] && st.lm) || (LM[b[0]] ? b[0] : 'skyline'), m = b[3] || (hashStyle(city) || {}).mood || 'golden';
    return { kind, lm: b[1] === city ? '' : b[1] || '', nick: (st && st.nick) || b[2] || '', mood: m, hello: (st && st.hello) || helloOf(city, country), path: LM[kind](800, seeded(city + '|lm')) };
  }
  global.RLCutscene = { about, compose, play, stop, momentOf, actOf, fieldRevealOf: (c) => REVEAL_OF(c), has: (city) => !!sceneOf(city) || !!(global.RLStudio && global.RLStudio.scene(city)), styleFor, cities: () => Object.keys(SCENE).concat(global.RLStudio ? global.RLStudio.hosts().map((h) => h.city) : []), LANDMARKS: Object.keys(LM) };
})(window);
