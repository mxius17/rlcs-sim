/* RL Esports Simulator — more host cities for career Majors, and a motif for every host city.
 *
 * RL_MORE_HOSTS: [city, country, region, main colour, deep colour, highlight] — joins the Major host rotation in
 * career.js (which already has its own cities). Every palette is checked to look clearly different from every
 * other host palette (summed CIELAB ΔE of the three colours ≥ 55 between any two host cities, existing ones included).
 * RLMotif(city): a background motif for the full-screen event look — one of 14 pattern families with its own angle,
 * position and scale, so no two host cities share a backdrop.
 */
(function (global) {
  'use strict';
  global.RL_MORE_HOSTS = [
    // Europe
    ['Seville', 'Spain', 'EU', '#D4462B', '#3B1F4A', '#ECF24E'],
    ['Florence', 'Italy', 'EU', '#7B2D8E', '#3A1F14', '#E8B04A'],
    ['Naples', 'Italy', 'EU', '#12A0D7', '#0C4029', '#F5F0E6'],
    ['Venice', 'Italy', 'EU', '#B8860B', '#0E3B43', '#E9D8A6'],
    ['Turin', 'Italy', 'EU', '#8C1D40', '#1B1B1B', '#C9A89C'],
    ['Bordeaux', 'France', 'EU', '#6D0F2A', '#22143D', '#D9A441'],
    ['Nice', 'France', 'EU', '#E63946', '#180B2B', '#7FDBFF'],
    ['Lille', 'France', 'EU', '#C8102E', '#344762', '#D4DAE5'],
    ['Toulouse', 'France', 'EU', '#E07A9F', '#2C1A3A', '#F7D488'],
    ['Frankfurt', 'Germany', 'EU', '#3A6EA5', '#193940', '#B84200'],
    ['Düsseldorf', 'Germany', 'EU', '#E30613', '#275C2E', '#F6E7DF'],
    ['Stuttgart', 'Germany', 'EU', '#C0C0C0', '#1C1C1C', '#E20065'],
    ['Leipzig', 'Germany', 'EU', '#1B4D8C', '#1E0E05', '#ECFF0E'],
    ['Antwerp', 'Belgium', 'EU', '#A0144F', '#120A24', '#6CE5E8'],
    ['Gothenburg', 'Sweden', 'EU', '#2E8BC0', '#0D2137', '#F7E733'],
    ['Bergen', 'Norway', 'EU', '#D1495B', '#3B2D47', '#00A5CF'],
    ['Tallinn', 'Estonia', 'EU', '#0072CE', '#3F0D1E', '#B7C9D6'],
    ['Riga', 'Latvia', 'EU', '#9E3039', '#2C2C2C', '#E5F4C1'],
    ['Vilnius', 'Lithuania', 'EU', '#FDB913', '#5B6A00', '#C1272D'],
    ['Belgrade', 'Serbia', 'EU', '#C6363C', '#0C6376', '#F4D35E'],
    ['Zagreb', 'Croatia', 'EU', '#FF0000', '#171796', '#F0F0F0'],
    ['Ljubljana', 'Slovenia', 'EU', '#2FA84F', '#0F2C1F', '#FDF6E3'],
    ['Sofia', 'Bulgaria', 'EU', '#00966E', '#3C1518', '#D62612'],
    ['Thessaloniki', 'Greece', 'EU', '#0D5EAF', '#2A1B0A', '#FF9F1C'],
    ['Glasgow', 'United Kingdom', 'EU', '#6A0DAD', '#0B1A2E', '#00B2A9'],
    ['Manchester', 'United Kingdom', 'EU', '#F4B400', '#081C08', '#D51500'],
    ['Liverpool', 'United Kingdom', 'EU', '#00A398', '#2B240B', '#C8102E'],
    ['Cardiff', 'United Kingdom', 'EU', '#00B140', '#2A0A0A', '#E4002B'],
    ['Belfast', 'United Kingdom', 'EU', '#0B6E4F', '#1B263B', '#F6AE2D'],
    ['Bilbao', 'Spain', 'EU', '#E2001A', '#643305', '#DFF6DF'],
    ['Gdańsk', 'Poland', 'EU', '#FFB000', '#4A0D0D', '#E8E8E8'],
    ['Bratislava', 'Slovakia', 'EU', '#4361EE', '#3A0CA3', '#F72585'],
    ['Salzburg', 'Austria', 'EU', '#F25F5C', '#247BA0', '#EBFF66'],
    ['Geneva', 'Switzerland', 'EU', '#FFD60A', '#7A0010', '#DFF6F6'],
    ['Reykjavík', 'Iceland', 'EU', '#02A9EA', '#1B1F3B', '#E4572E'],
    // North America
    ['New Orleans', 'United States', 'NA', '#6F2DA8', '#0E5C3A', '#FFC72C'],
    ['Minneapolis', 'United States', 'NA', '#4F2683', '#3B3B3B', '#78BE20'],
    ['Detroit', 'United States', 'NA', '#0076B6', '#0C2828', '#B0B7BC'],
    ['Pittsburgh', 'United States', 'NA', '#FFB612', '#101820', '#A5ACAF'],
    ['San Diego', 'United States', 'NA', '#2F241D', '#0C397A', '#FFC425'],
    ['Portland', 'United States', 'NA', '#004812', '#1B1B1B', '#EAE827'],
    ['Salt Lake City', 'United States', 'NA', '#F5A623', '#002B5C', '#7BAFD4'],
    ['Kansas City', 'United States', 'NA', '#E31837', '#001987', '#FFB81C'],
    ['Charlotte', 'United States', 'NA', '#00A6DD', '#101820', '#1D1160'],
    ['Washington', 'United States', 'NA', '#BF0D3E', '#040942', '#A2AAAD'],
    ['Ottawa', 'Canada', 'NA', '#DA1A32', '#000000', '#B77257'],
    ['Quebec City', 'Canada', 'NA', '#0055A4', '#230A33', '#F1F1DA'],
    ['Edmonton', 'Canada', 'NA', '#FF4C00', '#42043D', '#E8E3D3'],
    ['Winnipeg', 'Canada', 'NA', '#7B8FA6', '#041E42', '#AC162C'],
    ['Tijuana', 'Mexico', 'NA', '#C8102E', '#11040C', '#D3F795'],
    ['San Juan', 'Puerto Rico', 'NA', '#EF3340', '#0050F0', '#FFE5B4'],
    ['Honolulu', 'United States', 'NA', '#FF6F59', '#254441', '#43AA8B'],
    // South America
    ['Córdoba', 'Argentina', 'SAM', '#A31F34', '#33210F', '#87CEEB'],
    ['Rosario', 'Argentina', 'SAM', '#FFD100', '#001E62', '#E46D00'],
    ['Curitiba', 'Brazil', 'SAM', '#3E8E41', '#2B1F12', '#E99A6A'],
    ['Porto Alegre', 'Brazil', 'SAM', '#0D80BF', '#210911', '#DBF5DB'],
    ['Recife', 'Brazil', 'SAM', '#FF6B35', '#004E89', '#FF923F'],
    ['Salvador', 'Brazil', 'SAM', '#E9C46A', '#264653', '#E76F51'],
    ['Fortaleza', 'Brazil', 'SAM', '#00B4D8', '#7F0055', '#FFFFFF'],
    ['Brasília', 'Brazil', 'SAM', '#F4F1DE', '#3D405B', '#81B29A'],
    ['Asunción', 'Paraguay', 'SAM', '#D52B1E', '#0038A8', '#C8E6C9'],
    ['La Paz', 'Bolivia', 'SAM', '#D52B1E', '#1F4E3D', '#F9E300'],
    ['Cartagena', 'Colombia', 'SAM', '#F7B32B', '#7B2CBF', '#2EC4B6'],
    ['Valparaíso', 'Chile', 'SAM', '#F25C54', '#33223B', '#F7B267'],
    // Middle East & North Africa
    ['Beirut', 'Lebanon', 'MENA', '#ED1C24', '#00858C', '#E9B4C6'],
    ['Manama', 'Bahrain', 'MENA', '#CE1126', '#434313', '#E7C873'],
    ['Sharjah', 'United Arab Emirates', 'MENA', '#3A86FF', '#3D211F', '#FFBE0B'],
    ['Alexandria', 'Egypt', 'MENA', '#1C7C8C', '#15143D', '#FCA311'],
    ['Algiers', 'Algeria', 'MENA', '#006233', '#F5F5F5', '#D21034'],
    ['Oran', 'Algeria', 'MENA', '#E8C547', '#30323D', '#4D5061'],
    ['Fez', 'Morocco', 'MENA', '#1A5D8F', '#5A1E13', '#F0C808'],
    ['Tangier', 'Morocco', 'MENA', '#F9844A', '#0B5154', '#BFD7EA'],
    ['Dammam', 'Saudi Arabia', 'MENA', '#008C45', '#340B19', '#D7D79B'],
    ['Ras Al Khaimah', 'United Arab Emirates', 'MENA', '#C1121F', '#004849', '#FDFDD5'],
    // Asia-Pacific
    ['Kyoto', 'Japan', 'APAC', '#8E2C48', '#2A110C', '#E9D985'],
    ['Sapporo', 'Japan', 'APAC', '#9AD1D4', '#291F41', '#E63946'],
    ['Fukuoka', 'Japan', 'APAC', '#F06543', '#511824', '#E8E9EB'],
    ['Incheon', 'South Korea', 'APAC', '#00A3AD', '#134B48', '#F68D2E'],
    ['Hanoi', 'Vietnam', 'APAC', '#DA251D', '#3A202D', '#FFCD00'],
    ['Denpasar', 'Indonesia', 'APAC', '#FF5A5F', '#088B6C', '#F5DCF5'],
    ['Chengdu', 'China', 'APAC', '#2D6A4F', '#081C15', '#F7F7F7'],
    ['Shenzhen', 'China', 'APAC', '#00C2D1', '#2A081E', '#F9C80E'],
    ['Beijing', 'China', 'APAC', '#C1272D', '#1A1A1A', '#D2FF00'],
    ['Bengaluru', 'India', 'APAC', '#9B5DE5', '#00296B', '#F15BB5'],
    ['New Delhi', 'India', 'APAC', '#FF9933', '#000080', '#138808'],
    ['Kaohsiung', 'Taiwan', 'APAC', '#2364AA', '#0D172C', '#FE7201'],
    ['Cebu', 'Philippines', 'APAC', '#0038A8', '#3B1F34', '#FCD116'],
    ['Phnom Penh', 'Cambodia', 'APAC', '#032EA1', '#3D0C02', '#E00025'],
    ['Colombo', 'Sri Lanka', 'APAC', '#8D153A', '#14281D', '#EB7400'],
    // Oceania
    ['Adelaide', 'Australia', 'OCE', '#002B5C', '#E21937', '#FFD200'],
    ['Gold Coast', 'Australia', 'OCE', '#FFC300', '#00515E', '#FF5733'],
    ['Christchurch', 'New Zealand', 'OCE', '#E41E26', '#3F1E0D', '#EEC4D2'],
    ['Hobart', 'Australia', 'OCE', '#006341', '#0C1104', '#FF8540'],
    ['Darwin', 'Australia', 'OCE', '#E35205', '#272A0E', '#E8F6CB'],
    ['Canberra', 'Australia', 'OCE', '#003DA5', '#071717', '#C1FC00'],
    ['Suva', 'Fiji', 'OCE', '#68BFE5', '#000568', '#CE1126'],
    ['Queenstown', 'New Zealand', 'OCE', '#5E60CE', '#0B282B', '#64DFDF'],
    // Sub-Saharan Africa
    ['Kigali', 'Rwanda', 'SSA', '#00A1DE', '#605D20', '#FAD201'],
    ['Dakar', 'Senegal', 'SSA', '#00853F', '#3D1A00', '#FDEF42'],
    ['Addis Ababa', 'Ethiopia', 'SSA', '#078930', '#0F47AF', '#FCDD09'],
    ['Kampala', 'Uganda', 'SSA', '#FCDC04', '#100508', '#D94800'],
    ['Dar es Salaam', 'Tanzania', 'SSA', '#1EB53A', '#00A3DD', '#FCD116'],
    ['Abidjan', 'Ivory Coast', 'SSA', '#F77F00', '#004E25', '#DFF6EB'],
    ['Luanda', 'Angola', 'SSA', '#CC092F', '#000000', '#FF7600'],
    ['Windhoek', 'Namibia', 'SSA', '#003580', '#7A1F3D', '#FFCE00'],
    ['Lusaka', 'Zambia', 'SSA', '#198A00', '#2B2B2B', '#EF7D00'],
    ['Pretoria', 'South Africa', 'SSA', '#6A4C93', '#1A2A1A', '#FFB703'],
    ['Port Louis', 'Mauritius', 'SSA', '#EA2839', '#1A206D', '#00A551'],
  ];

  /* Existing host cities whose deep or highlight colour was nudged so no two host palettes look alike. */
  global.RL_HOST_FIX = {"Boston": ["#1A4E9C", "#C8102E", "#D4CF83"], "Kuwait City": ["#2E86AB", "#0B1105", "#CE1126"], "New York": ["#F7B500", "#2A0C2A", "#E4002B"], "Chicago": ["#41B6E6", "#8B0A1A", "#F6F6DF"], "Montréal": ["#003DA5", "#8B2E00", "#FFFFFF"], "Istanbul": ["#30D5C8", "#8B0A1A", "#F6DFE7"], "Hong Kong": ["#D4145A", "#0B3D3D", "#DFF6F6"], "Manila": ["#F15A24", "#0038A8", "#DAFC16"], "Raleigh": ["#CC0000", "#1A1A1A", "#F6EEDF"], "Jakarta": ["#6F4E37", "#CE3B11", "#FFD700"], "Munich": ["#0098D4", "#0C281A", "#F2B705"]};

  /* ---------------- motifs ----------------
     14 families × variants (angle / position / scale). Every host city gets a different family+variant pair,
     assigned once from the sorted list of cities so the result never changes between sessions. */
  const a = (pct, col) => `color-mix(in srgb, ${col || 'var(--e3)'} ${Math.min(34, Math.round(pct * 2.1))}%, transparent)`; // strong enough to read behind the page's panels
  const ANG = [15, 35, 55, 75, 105, 125, 145, 165];
  const POS = ['82% 30%', '18% 78%', '50% 110%', '100% 0%', '0% 0%', '88% 92%', '12% 20%', '65% 55%'];
  const FAM = [
    (v) => `radial-gradient(circle at ${POS[v % 8]}, transparent 0 ${200 + v * 12}px, ${a(13)} ${201 + v * 12}px ${208 + v * 12}px, transparent ${209 + v * 12}px ${300 + v * 12}px, ${a(8)} ${301 + v * 12}px ${306 + v * 12}px, transparent ${307 + v * 12}px)`, // rings
    (v) => `repeating-linear-gradient(${ANG[v % 8]}deg, ${a(7)} 0 ${2 + (v % 3)}px, transparent ${2 + (v % 3)}px ${26 + (v % 4) * 10}px)`, // pinstripes
    (v) => `repeating-linear-gradient(${ANG[v % 8]}deg, ${a(6)} 0 22px, transparent 22px 44px), repeating-linear-gradient(${180 - ANG[v % 8]}deg, ${a(6)} 0 22px, transparent 22px 44px)`, // chevrons / weave
    (v) => `linear-gradient(${a(6)} 1px, transparent 1px) 0 0 / ${34 + v * 6}px ${34 + v * 6}px, linear-gradient(90deg, ${a(6)} 1px, transparent 1px) 0 0 / ${34 + v * 6}px ${34 + v * 6}px`, // grid
    (v) => `radial-gradient(${a(14)} ${1.5 + (v % 3)}px, transparent ${2.5 + (v % 3)}px) 0 0 / ${22 + v * 4}px ${22 + v * 4}px`, // dots
    (v) => `repeating-conic-gradient(from ${v * 9}deg at ${POS[v % 8]}, ${a(7)} 0 ${4 + (v % 3)}deg, transparent ${4 + (v % 3)}deg ${14 + (v % 4) * 3}deg)`, // sunburst
    (v) => `repeating-radial-gradient(circle at ${POS[v % 8]}, ${a(7)} 0 2px, transparent 2px ${34 + v * 5}px)`, // ripples
    (v) => `linear-gradient(45deg, ${a(6)} 25%, transparent 25% 75%, ${a(6)} 75%) 0 0 / ${50 + v * 8}px ${50 + v * 8}px, linear-gradient(-45deg, ${a(6)} 25%, transparent 25% 75%, ${a(6)} 75%) 0 0 / ${50 + v * 8}px ${50 + v * 8}px`, // diamonds
    (v) => `linear-gradient(${ANG[v % 8]}deg, transparent 0 ${30 + v * 3}%, ${a(9, '#fff')} ${30 + v * 3}% ${38 + v * 3}%, transparent ${38 + v * 3}% ${52 + v * 2}%, ${a(10)} ${52 + v * 2}% ${56 + v * 2}%, transparent ${56 + v * 2}%)`, // twin bands
    (v) => `radial-gradient(${a(16)} 1px, transparent 2px) 0 0 / 14px 14px, radial-gradient(circle at ${POS[v % 8]}, transparent 0 ${30 + v * 3}%, var(--ev-deep, #05070e) ${55 + v * 2}%)`, // halftone fade
    (v) => `repeating-linear-gradient(0deg, transparent 0 ${16 + v * 3}px, ${a(8)} ${16 + v * 3}px ${17 + v * 3}px), linear-gradient(180deg, transparent ${40 + v * 3}%, ${a(10)} 100%)`, // horizon lines
    (v) => `conic-gradient(from ${ANG[v % 8]}deg at 50% ${30 + v * 5}%, ${a(8)} 0 30deg, transparent 30deg 330deg, ${a(8)} 330deg) 0 0 / ${120 + v * 20}px ${120 + v * 20}px`, // peaks
    (v) => `repeating-linear-gradient(${ANG[v % 8]}deg, transparent 0 40px, ${a(5, '#fff')} 40px 80px), radial-gradient(circle at ${POS[(v + 3) % 8]}, ${a(12)} 0 ${90 + v * 10}px, transparent ${92 + v * 10}px)`, // bands + sun
    (v) => `repeating-radial-gradient(ellipse at ${POS[v % 8]}, transparent 0 ${18 + v * 2}px, ${a(8)} ${18 + v * 2}px ${21 + v * 2}px, transparent ${21 + v * 2}px ${30 + v * 3}px)`, // contour waves
  ];
  const VARIANTS = 16;
  let table = null;
  /** city → { f, v } (family, variant), unique per city */
  function assign(cities) {
    const out = {}, list = Array.from(new Set(cities)).sort((x, y) => x.localeCompare(y));
    let h = 0; // spread neighbours across families: step through the family × variant grid with a stride coprime to its size
    const total = FAM.length * VARIANTS, stride = 37;
    list.forEach((c, i) => { const k = (i * stride + 5) % total; out[c] = { f: k % FAM.length, v: Math.floor(k / FAM.length) }; h++; });
    return out;
  }
  global.RLMotif = {
    /** set the city list once (career.js calls this with every host city it knows) */
    init(cities) { table = assign(cities); },
    /** CSS background for a host city's backdrop, or null */
    css(city) { if (!city) return null; let m = table && table[city]; if (!m) { let h = 0; for (const ch of String(city)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; m = { f: h % FAM.length, v: (h >>> 8) % VARIANTS }; } return FAM[m.f](m.v); },
    of(city) { return table && table[city] ? Object.assign({}, table[city]) : null; },
    FAMILIES: FAM.length, VARIANTS,
  };
})(window);
