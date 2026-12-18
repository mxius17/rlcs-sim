/* RL Esports Simulator — more host cities for career Majors, and a motif for every host city.
 *
 * RL_MORE_HOSTS: [city, country, region, main colour, deep colour, highlight] — joins the Major host rotation in
 * career.js (which already has its own cities). Every palette is checked to look clearly different from every
 * other host palette (summed CIELAB ΔE of the three colours ≥ 55 between any two host cities, existing ones included).
 * RLMotif(city): a background motif for the full-screen event look — one of 18 pattern families with its own angle,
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
    // Europe
    ['Málaga', 'Spain', 'EU', '#1B9AAA', '#472A1F', '#FFC857'],
    ['Palma', 'Spain', 'EU', '#F6AE2D', '#312F58', '#F26419'],
    ['Granada', 'Spain', 'EU', '#A4243B', '#2E6966', '#C6CD7E'],
    ['Zaragoza', 'Spain', 'EU', '#2660A4', '#1D2B17', '#EDF060'],
    ['Bologna', 'Italy', 'EU', '#C1440E', '#1C0D2A', '#D0F1CD'],
    ['Genoa', 'Italy', 'EU', '#BA1F33', '#420B6E', '#E5E2D4'],
    ['Palermo', 'Italy', 'EU', '#F4A7B9', '#2C2C0D', '#F7D002'],
    ['Verona', 'Italy', 'EU', '#FFD23F', '#1C2541', '#EE4266'],
    ['Nantes', 'France', 'EU', '#FCE300', '#00563F', '#E8E8E8'],
    ['Strasbourg', 'France', 'EU', '#4F86C6', '#250C2C', '#F58867'],
    ['Montpellier', 'France', 'EU', '#F28123', '#13195C', '#F0E6E7'],
    ['Rennes', 'France', 'EU', '#D7263D', '#032B02', '#C5D86D'],
    ['Dortmund', 'Germany', 'EU', '#FDE100', '#04110A', '#A2C3E4'],
    ['Dresden', 'Germany', 'EU', '#E3B505', '#3C1518', '#76AFD7'],
    ['Bremen', 'Germany', 'EU', '#1D9053', '#2E1E4F', '#F1E8CE'],
    ['Hanover', 'Germany', 'EU', '#96C11F', '#202020', '#D7191C'],
    ['Nuremberg', 'Germany', 'EU', '#AB0033', '#471526', '#E9D3B5'],
    ['Ghent', 'Belgium', 'EU', '#0A2342', '#2CA565', '#F4D35E'],
    ['Utrecht', 'Netherlands', 'EU', '#E63946', '#1D3557', '#A8DCAA'],
    ['Eindhoven', 'Netherlands', 'EU', '#ED1C24', '#5B5B13', '#EAB6EA'],
    ['The Hague', 'Netherlands', 'EU', '#FFD400', '#16595B', '#81C3D7'],
    ['Aarhus', 'Denmark', 'EU', '#3E92CC', '#0A2463', '#FFD6E4'],
    ['Malmö', 'Sweden', 'EU', '#6CABDD', '#1B3741', '#F7C59F'],
    ['Tampere', 'Finland', 'EU', '#FF8811', '#54402C', '#EDE7EE'],
    ['Poznań', 'Poland', 'EU', '#00843D', '#563412', '#D7E3E0'],
    ['Wrocław', 'Poland', 'EU', '#B5179E', '#240046', '#4CC9F0'],
    ['Brno', 'Czechia', 'EU', '#E4002B', '#2B210D', '#ECF24E'],
    ['Graz', 'Austria', 'EU', '#2A9D8F', '#264653', '#E4E96A'],
    ['Innsbruck', 'Austria', 'EU', '#4CC9F0', '#3A0CA3', '#F8F9FA'],
    ['Basel', 'Switzerland', 'EU', '#D00000', '#040114', '#FF9754'],
    ['Split', 'Croatia', 'EU', '#0096C7', '#1B263B', '#FF006E'],
    ['Sarajevo', 'Bosnia and Herzegovina', 'EU', '#002395', '#110804', '#FF9F4C'],
    ['Cluj-Napoca', 'Romania', 'EU', '#7B1E7A', '#0C090D', '#F9564F'],
    ['Varna', 'Bulgaria', 'EU', '#06D6A0', '#073B4C', '#FFD166'],
    ['Kaunas', 'Lithuania', 'EU', '#EEC643', '#011627', '#0D21A1'],
    ['Cork', 'Ireland', 'EU', '#D62828', '#3D0049', '#FCBF49'],
    ['Leeds', 'United Kingdom', 'EU', '#FFCD00', '#1D1E8A', '#DFF6F6'],
    ['Newcastle', 'United Kingdom', 'EU', '#41B6E6', '#221907', '#F1D0E6'],
    ['Bristol', 'United Kingdom', 'EU', '#E0004D', '#1A4662', '#BAD600'],
    ['Luxembourg', 'Luxembourg', 'EU', '#00A1DE', '#5C410A', '#DFF6DF'],
    ['Valletta', 'Malta', 'EU', '#CF142B', '#092C09', '#DFDFF6'],
    ['Ankara', 'Turkey', 'EU', '#E30A17', '#143C3D', '#FCA311'],
    ['Izmir', 'Turkey', 'EU', '#0353A4', '#B9317C', '#F6F7EB'],
    ['Antalya', 'Turkey', 'EU', '#FF7B00', '#004E64', '#DAFBDB'],
    ['Tbilisi', 'Georgia', 'EU', '#FF0000', '#280C15', '#DFDFF6'],
    // North America
    ['Cincinnati', 'United States', 'NA', '#FB4F14', '#220710', '#9D1D01'],
    ['Cleveland', 'United States', 'NA', '#311D00', '#FF3C00', '#E31937'],
    ['Columbus', 'United States', 'NA', '#BB0000', '#2E9E9E', '#DFF6F6'],
    ['Indianapolis', 'United States', 'NA', '#002C5F', '#FDBB30', '#A2AAAD'],
    ['Milwaukee', 'United States', 'NA', '#00471B', '#EEE1C6', '#0077C0'],
    ['St. Louis', 'United States', 'NA', '#C41E3A', '#0C1240', '#FEDB00'],
    ['Memphis', 'United States', 'NA', '#5D76A9', '#1B4982', '#ADB308'],
    ['Tampa', 'United States', 'NA', '#D50A0A', '#4A4415', '#FF7900'],
    ['Baltimore', 'United States', 'NA', '#241773', '#000000', '#8F9E0C'],
    ['Buffalo', 'United States', 'NA', '#00338D', '#C6260C', '#FFB81C'],
    ['Sacramento', 'United States', 'NA', '#5A2D81', '#63727A', '#FFFFFF'],
    ['San Jose', 'United States', 'NA', '#006D75', '#100510', '#EA2400'],
    ['Oklahoma City', 'United States', 'NA', '#007AC1', '#EF7F24', '#FDBB30'],
    ['Albuquerque', 'United States', 'NA', '#FFD700', '#BF0A30', '#00A3AD'],
    ['Anchorage', 'United States', 'NA', '#0B3954', '#E0FF4F', '#FF6663'],
    ['Halifax', 'Canada', 'NA', '#004C97', '#F1C400', '#BA0C69'],
    ['Victoria', 'Canada', 'NA', '#00A8E8', '#003459', '#FFD166'],
    ['Saskatoon', 'Canada', 'NA', '#006341', '#FFCC00', '#FFFFFF'],
    ['Puebla', 'Mexico', 'NA', '#1E3888', '#D3F563', '#FF6F59'],
    ['Cancún', 'Mexico', 'NA', '#00C9C8', '#FF5E5B', '#FFFFEA'],
    ['Mérida', 'Mexico', 'NA', '#F9A03F', '#6E2594', '#DBF5F5'],
    ['Panama City', 'Panama', 'NA', '#005293', '#D26D10', '#F2F2F2'],
    ['San José', 'Costa Rica', 'NA', '#002B7F', '#CE1126', '#77DD77'],
    ['Guatemala City', 'Guatemala', 'NA', '#4997D0', '#209797', '#B7EAEA'],
    ['Santo Domingo', 'Dominican Republic', 'NA', '#002D62', '#CE7A11', '#FFD700'],
    ['Kingston', 'Jamaica', 'NA', '#009B3A', '#000000', '#FED100'],
    // South America
    ['Mendoza', 'Argentina', 'SAM', '#722F37', '#2B2B0D', '#C9B037'],
    ['Mar del Plata', 'Argentina', 'SAM', '#5BC0EB', '#0B575D', '#FDE74C'],
    ['Florianópolis', 'Brazil', 'SAM', '#00A6A6', '#21295C', '#C7EF08'],
    ['Manaus', 'Brazil', 'SAM', '#2B9348', '#203A1B', '#FF2800'],
    ['Belém', 'Brazil', 'SAM', '#5E2BFF', '#1A1423', '#ECFF3F'],
    ['Campinas', 'Brazil', 'SAM', '#E03616', '#6A1632', '#FFBCAB'],
    ['Cali', 'Colombia', 'SAM', '#00843D', '#E10600', '#F6DFEE'],
    ['Barranquilla', 'Colombia', 'SAM', '#E5383B', '#451150', '#E9BCB3'],
    ['Arequipa', 'Peru', 'SAM', '#F2F4F3', '#A9927D', '#D90429'],
    ['Guayaquil', 'Ecuador', 'SAM', '#5CC8FF', '#360E30', '#FFE45E'],
    ['Concepción', 'Chile', 'SAM', '#0033A0', '#B71C50', '#DFF6DF'],
    ['Punta del Este', 'Uruguay', 'SAM', '#7DCFB6', '#1D4E89', '#FBD1A2'],
    ['Caracas', 'Venezuela', 'SAM', '#FFCC00', '#2F007D', '#CF142B'],
    // Middle East & North Africa
    ['Al Ain', 'United Arab Emirates', 'MENA', '#7F2B83', '#1F1A17', '#E8D5B7'],
    ['Fujairah', 'United Arab Emirates', 'MENA', '#C9184A', '#03045E', '#F7D6FF'],
    ['Salalah', 'Oman', 'MENA', '#2D6A4F', '#B7094C', '#FFFCF2'],
    ['Abha', 'Saudi Arabia', 'MENA', '#3C6E71', '#284B63', '#F4D58D'],
    ['Khobar', 'Saudi Arabia', 'MENA', '#0081A7', '#3D1308', '#FED9B7'],
    ['Luxor', 'Egypt', 'MENA', '#D4A373', '#1B263B', '#2EC4B6'],
    ['Aswan', 'Egypt', 'MENA', '#E76F51', '#023047', '#8EADE6'],
    ['Agadir', 'Morocco', 'MENA', '#FFB703', '#03312E', '#E63980'],
    ['Rabat', 'Morocco', 'MENA', '#C1272D', '#006233', '#E99A6A'],
    ['Sousse', 'Tunisia', 'MENA', '#00B4D8', '#E70013', '#FFFFFF'],
    ['Aqaba', 'Jordan', 'MENA', '#F4845F', '#15143D', '#7AE7C7'],
    // Asia-Pacific
    ['Nagoya', 'Japan', 'APAC', '#C70039', '#2C2C2C', '#67F547'],
    ['Yokohama', 'Japan', 'APAC', '#1E90FF', '#1B1B3A', '#FF4365'],
    ['Hiroshima', 'Japan', 'APAC', '#6A0572', '#0D3E25', '#DFEBF6'],
    ['Naha', 'Japan', 'APAC', '#06AED5', '#086788', '#CBF008'],
    ['Daegu', 'South Korea', 'APAC', '#0047A0', '#134141', '#CD2E3A'],
    ['Gwangju', 'South Korea', 'APAC', '#FFC300', '#640066', '#F6DFF6'],
    ['Guangzhou', 'China', 'APAC', '#B80F0A', '#6F1835', '#ABD600'],
    ['Hangzhou', 'China', 'APAC', '#56CFE1', '#40431B', '#E4F1ED'],
    ['Wuhan', 'China', 'APAC', '#3A0CA3', '#1C1C1C', '#F72585'],
    ["Xi'an", 'China', 'APAC', '#9B2226', '#3D2C1F', '#EE9B00'],
    ['Macau', 'China', 'APAC', '#00785E', '#2E0B0C', '#FFD700'],
    ['Taichung', 'Taiwan', 'APAC', '#FF6D00', '#03045E', '#CAF8E1'],
    ['Chiang Mai', 'Thailand', 'APAC', '#9D4EDD', '#2D3F42', '#F4D06F'],
    ['Phuket', 'Thailand', 'APAC', '#00F5D4', '#00056B', '#FEE440'],
    ['Da Nang', 'Vietnam', 'APAC', '#F94144', '#27A19C', '#F9C74F'],
    ['Penang', 'Malaysia', 'APAC', '#010066', '#CC0045', '#FFCC00'],
    ['Surabaya', 'Indonesia', 'APAC', '#0F9D58', '#350F2B', '#F4B400'],
    ['Davao', 'Philippines', 'APAC', '#F77F00', '#571D35', '#EAE2B7'],
    ['Hyderabad', 'India', 'APAC', '#FF6B6B', '#0D070C', '#8ADEBC'],
    ['Chennai', 'India', 'APAC', '#F9CD05', '#25ABE2', '#EED2C4'],
    ['Kolkata', 'India', 'APAC', '#3A225D', '#281F0C', '#B3A123'],
    ['Pune', 'India', 'APAC', '#FF4F79', '#2B2D42', '#FFB49A'],
    ['Dhaka', 'Bangladesh', 'APAC', '#006A4E', '#3A0F3A', '#F42A41'],
    ['Ulaanbaatar', 'Mongolia', 'APAC', '#0066B3', '#C4272F', '#D1F902'],
    ['Almaty', 'Kazakhstan', 'APAC', '#00AFCA', '#1B1B1B', '#E6FE0C'],
    // Oceania
    ['Cairns', 'Australia', 'OCE', '#00A6ED', '#0D6656', '#F95738'],
    ['Geelong', 'Australia', 'OCE', '#1C3C63', '#FFFFFF', '#A2D2FF'],
    ['Sunshine Coast', 'Australia', 'OCE', '#FFD60A', '#00B4B6', '#FF7B00'],
    ['Dunedin', 'New Zealand', 'OCE', '#003366', '#FFCC00', '#B25222'],
    ['Tauranga', 'New Zealand', 'OCE', '#06D6A0', '#073B4C', '#EF476F'],
    ['Port Moresby', 'Papua New Guinea', 'OCE', '#CE1126', '#3F1E0D', '#C35F03'],
    ['Nouméa', 'France', 'OCE', '#0035AD', '#3A7D44', '#F1FF2C'],
    ['Apia', 'Samoa', 'OCE', '#CE1126', '#A8008D', '#E0E9E0'],
    // Sub-Saharan Africa
    ['Harare', 'Zimbabwe', 'SSA', '#319208', '#1A1A1A', '#D7FF00'],
    ['Maputo', 'Mozambique', 'SSA', '#007168', '#110408', '#D6FF4A'],
    ['Gaborone', 'Botswana', 'SSA', '#75AADB', '#3F0D2F', '#EEE0C4'],
    ['Antananarivo', 'Madagascar', 'SSA', '#FC3D32', '#1A7E00', '#F8F9FA'],
    ['Bamako', 'Mali', 'SSA', '#14B53A', '#5F2A26', '#C5E603'],
    ['Ouagadougou', 'Burkina Faso', 'SSA', '#EF2B2D', '#009E49', '#FCD116'],
    ['Yaoundé', 'Cameroon', 'SSA', '#007A5E', '#CE1126', '#DAFC16'],
    ['Kinshasa', 'DR Congo', 'SSA', '#007FFF', '#CE1021', '#F7D618'],
    ['Mombasa', 'Kenya', 'SSA', '#BB0000', '#666600', '#FFFFFF'],
    ['Zanzibar', 'Tanzania', 'SSA', '#00B4D8', '#283618', '#FB3100'],
    ['Gqeberha', 'South Africa', 'SSA', '#007749', '#001489', '#FFB81C'],
    ['Kumasi', 'Ghana', 'SSA', '#CE1126', '#431323', '#8EFC16'],
    ['Abuja', 'Nigeria', 'SSA', '#008751', '#285242', '#E9E9B3'],
    ['Freetown', 'Sierra Leone', 'SSA', '#1EB53A', '#0072C6', '#F5F5F5'],
  ];

  /* Existing host cities whose deep or highlight colour was nudged so no two host palettes look alike. */
  global.RL_HOST_FIX = {"Boston": ["#1A4E9C", "#C8102E", "#D4CF83"], "Kuwait City": ["#2E86AB", "#0B1105", "#CE1126"], "New York": ["#F7B500", "#2A0C2A", "#E4002B"], "Chicago": ["#41B6E6", "#8B0A1A", "#F6F6DF"], "Montréal": ["#003DA5", "#8B2E00", "#FFFFFF"], "Istanbul": ["#30D5C8", "#8B0A1A", "#F6DFE7"], "Hong Kong": ["#D4145A", "#0B3D3D", "#DFF6F6"], "Manila": ["#F15A24", "#0038A8", "#DAFC16"], "Raleigh": ["#CC0000", "#1A1A1A", "#F6EEDF"], "Jakarta": ["#6F4E37", "#CE3B11", "#FFD700"], "Munich": ["#0098D4", "#0C281A", "#F2B705"]};

  /* ---------------- motifs ----------------
     14 families × variants (angle / position / scale). Every host city gets a different family+variant pair,
     assigned once from the sorted list of cities so the result never changes between sessions. */
  const a = (pct, col) => `color-mix(in srgb, ${col || 'var(--e3)'} ${Math.min(34, Math.round(pct * 2.1))}%, transparent)`; // strong enough to read behind the page's panels
  const ANG = [15, 35, 55, 75, 105, 125, 145, 165];
  const POS = ['82% 30%', '18% 78%', '50% 110%', '100% 0%', '0% 0%', '88% 92%', '12% 20%', '65% 55%'];
  /* each family takes a variant v (0-23): p = v % 8 picks the angle / position, t = 0-2 the scale */
  const FAM = [
    (p, t) => `radial-gradient(circle at ${POS[p]}, transparent 0 ${200 + t * 70}px, ${a(13)} ${201 + t * 70}px ${208 + t * 70}px, transparent ${209 + t * 70}px ${300 + t * 70}px, ${a(8)} ${301 + t * 70}px ${306 + t * 70}px, transparent ${307 + t * 70}px)`, // rings
    (p, t) => `repeating-linear-gradient(${ANG[p]}deg, ${a(7)} 0 ${2 + t}px, transparent ${2 + t}px ${26 + t * 14}px)`, // pinstripes
    (p, t) => `repeating-linear-gradient(${ANG[p]}deg, ${a(6)} 0 ${18 + t * 8}px, transparent ${18 + t * 8}px ${36 + t * 16}px), repeating-linear-gradient(${180 - ANG[p]}deg, ${a(6)} 0 ${18 + t * 8}px, transparent ${18 + t * 8}px ${36 + t * 16}px)`, // weave
    (p, t) => `linear-gradient(${a(6)} 1px, transparent 1px) ${p * 5}px ${p * 3}px / ${34 + t * 22}px ${34 + t * 22}px, linear-gradient(90deg, ${a(6)} 1px, transparent 1px) ${p * 5}px ${p * 3}px / ${34 + t * 22}px ${34 + t * 22}px`, // grid
    (p, t) => `radial-gradient(${a(14)} ${1.5 + t}px, transparent ${2.5 + t}px) ${p * 3}px ${p * 2}px / ${20 + p * 3 + t * 10}px ${20 + p * 3 + t * 10}px`, // dots
    (p, t) => `repeating-conic-gradient(from ${p * 11}deg at ${POS[p]}, ${a(7)} 0 ${4 + t}deg, transparent ${4 + t}deg ${14 + t * 5}deg)`, // sunburst
    (p, t) => `repeating-radial-gradient(circle at ${POS[p]}, ${a(7)} 0 2px, transparent 2px ${30 + t * 18}px)`, // ripples
    (p, t) => `linear-gradient(45deg, ${a(6)} 25%, transparent 25% 75%, ${a(6)} 75%) ${p * 6}px 0 / ${46 + t * 26}px ${46 + t * 26}px, linear-gradient(-45deg, ${a(6)} 25%, transparent 25% 75%, ${a(6)} 75%) ${p * 6}px 0 / ${46 + t * 26}px ${46 + t * 26}px`, // diamonds
    (p, t) => `linear-gradient(${ANG[p]}deg, transparent 0 ${28 + t * 10}%, ${a(9, '#fff')} ${28 + t * 10}% ${36 + t * 10}%, transparent ${36 + t * 10}% ${50 + t * 8}%, ${a(10)} ${50 + t * 8}% ${54 + t * 8}%, transparent ${54 + t * 8}%)`, // twin bands
    (p, t) => `radial-gradient(${a(16)} 1px, transparent 2px) 0 0 / ${12 + t * 4}px ${12 + t * 4}px, radial-gradient(circle at ${POS[p]}, transparent 0 ${30 + t * 10}%, var(--ev-deep, #05070e) ${55 + t * 10}%)`, // halftone fade
    (p, t) => `repeating-linear-gradient(0deg, transparent 0 ${14 + p * 2 + t * 8}px, ${a(8)} ${14 + p * 2 + t * 8}px ${15 + p * 2 + t * 8}px), linear-gradient(180deg, transparent ${40 + t * 12}%, ${a(10)} 100%)`, // horizon lines
    (p, t) => `conic-gradient(from ${ANG[p]}deg at 50% ${30 + t * 15}%, ${a(8)} 0 30deg, transparent 30deg 330deg, ${a(8)} 330deg) 0 0 / ${110 + t * 50}px ${110 + t * 50}px`, // peaks
    (p, t) => `repeating-linear-gradient(${ANG[p]}deg, transparent 0 ${36 + t * 16}px, ${a(5, '#fff')} ${36 + t * 16}px ${72 + t * 32}px), radial-gradient(circle at ${POS[(p + 3) % 8]}, ${a(12)} 0 ${80 + t * 40}px, transparent ${82 + t * 40}px)`, // bands + sun
    (p, t) => `repeating-radial-gradient(ellipse at ${POS[p]}, transparent 0 ${16 + t * 6}px, ${a(8)} ${16 + t * 6}px ${19 + t * 6}px, transparent ${19 + t * 6}px ${28 + t * 9}px)`, // contour waves
    (p, t) => `repeating-linear-gradient(${ANG[p]}deg, ${a(7)} 0 1px, transparent 1px ${9 + t * 4}px), repeating-linear-gradient(${ANG[p] + 90}deg, ${a(7)} 0 1px, transparent 1px ${9 + t * 4}px)`, // fine crosshatch
    (p, t) => `radial-gradient(circle, transparent 0 ${18 + t * 10}px, ${a(10)} ${19 + t * 10}px ${21 + t * 10}px, transparent ${22 + t * 10}px) ${p * 7}px ${p * 4}px / ${60 + t * 30}px ${60 + t * 30}px`, // circle lattice
    (p, t) => `linear-gradient(135deg, ${a(8)} 25%, transparent 25%) ${p * 4}px 0 / ${28 + t * 14}px ${28 + t * 14}px, linear-gradient(225deg, ${a(8)} 25%, transparent 25%) ${p * 4}px 0 / ${28 + t * 14}px ${28 + t * 14}px`, // zigzag
    (p, t) => `conic-gradient(from ${160 + p * 5}deg at ${12 + p * 11}% -10%, transparent 0 ${8 + t * 3}deg, ${a(11, '#fff')} ${8 + t * 3}deg ${12 + t * 3}deg, transparent ${12 + t * 3}deg ${20 + t * 4}deg, ${a(9)} ${20 + t * 4}deg ${24 + t * 4}deg, transparent ${24 + t * 4}deg)`, // spotlights
  ];
  const VARIANTS = 24;
  let table = null;
  /** city → { f, v } (family, variant), unique per city */
  function assign(cities) {
    const out = {}, list = Array.from(new Set(cities)).sort((x, y) => x.localeCompare(y));
    let h = 0; // spread neighbours across families: step through the family × variant grid with a stride coprime to its size
    const total = FAM.length * VARIANTS, stride = 173; // coprime with 18 × 24
    list.forEach((c, i) => { const k = (i * stride + 5) % total; out[c] = { f: k % FAM.length, v: Math.floor(k / FAM.length) }; h++; });
    return out;
  }
  global.RLMotif = {
    /** set the city list once (career.js calls this with every host city it knows) */
    init(cities) { table = assign(cities); },
    /** CSS background for a host city's backdrop, or null */
    css(city) { if (!city) return null; let m = table && table[city]; if (!m) { let h = 0; for (const ch of String(city)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; m = { f: h % FAM.length, v: (h >>> 8) % VARIANTS }; } return FAM[m.f](m.v % 8, Math.floor(m.v / 8)); },
    of(city) { return table && table[city] ? Object.assign({}, table[city]) : null; },
    FAMILIES: FAM.length, VARIANTS,
  };
})(window);
