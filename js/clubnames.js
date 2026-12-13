/* RL Esports Simulator — generated club names.
 *
 * One generator for every made-up club (custom worlds, the tournament builder, clubs founded during a career), with
 * many naming styles so a field of 150 clubs doesn't sound alike: brand words ("Vortex Esports"), city clubs
 * ("Porto Hornets", "FC Lyon"), local flavour per region ("Los Cóndores", "Al Barq", "Kitsune", "Taniwha", "Simba
 * Esports"), compound words ("Skyforge"), Greek letters ("Team Sigma"), numbers ("Nine Lives"), "Sons of Boost",
 * Rocket League puns ("Flip Reset"), abbreviations ("KXR Esports"), stylised lowercase ("drift.") and the classic
 * adjective + animal ("Crimson Ravens").
 *   RLClubName(region) -> { name, tag }
 */
(function (global) {
  'use strict';
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  const ADJ = ['Crimson', 'Frost', 'Iron', 'Solar', 'Shadow', 'Atomic', 'Velvet', 'Electric', 'Lunar', 'Royal', 'Rapid', 'Golden', 'Neon', 'Wild', 'Silent', 'Arctic', 'Phantom', 'Blazing', 'Cosmic', 'Scarlet', 'Emerald', 'Midnight', 'Copper', 'Obsidian', 'Polar', 'Savage', 'Mystic', 'Static', 'Onyx', 'Azure', 'Granite', 'Rogue', 'Hollow', 'Restless', 'Fearless', 'Burning', 'Feral', 'Hidden', 'Gilded', 'Rusty', 'Lucky', 'Stray', 'Northern', 'Southern', 'Broken', 'Endless', 'Vicious', 'Quiet', 'Ancient', 'Electric Blue', 'Ivory', 'Sapphire', 'Cobalt', 'Violet', 'Amber', 'Jade', 'Black', 'White', 'Red', 'Grey'];
  const NOUN = ['Wolves', 'Comets', 'Ravens', 'Titans', 'Vipers', 'Dragons', 'Owls', 'Foxes', 'Sharks', 'Rockets', 'Knights', 'Hornets', 'Lynx', 'Cobras', 'Raptors', 'Orcas', 'Jaguars', 'Bandits', 'Stallions', 'Panthers', 'Mantis', 'Bison', 'Griffins', 'Pythons', 'Yetis', 'Kraken', 'Hawks', 'Rhinos', 'Spartans', 'Coyotes', 'Pirates', 'Wardens', 'Monarchs', 'Outlaws', 'Rebels', 'Sentinels', 'Vandals', 'Wizards', 'Nomads', 'Hounds', 'Moths', 'Badgers', 'Otters', 'Herons', 'Scorpions', 'Wasps', 'Beetles', 'Crows', 'Ghosts', 'Giants', 'Pilots', 'Engines', 'Sparks', 'Saints', 'Rangers', 'Mavericks', 'Phantoms', 'Corsairs', 'Druids', 'Juggernauts'];
  const BRAND = ['Vortex', 'Nimbus', 'Helix', 'Kinetic', 'Zenith', 'Paradox', 'Quantum', 'Eclipse', 'Momentum', 'Vertigo', 'Catalyst', 'Spectre', 'Nebula', 'Pulse', 'Fusion', 'Rift', 'Axiom', 'Valor', 'Tempest', 'Inferno', 'Glacier', 'Mirage', 'Echo', 'Prism', 'Orbit', 'Solace', 'Odyssey', 'Havoc', 'Exodus', 'Elysium', 'Polaris', 'Corsair', 'Monolith', 'Aether', 'Cipher', 'Lumen', 'Reverie', 'Verve', 'Torque', 'Drift', 'Apogee', 'Ignite', 'Cascade', 'Vanguard', 'Aurora', 'Equinox', 'Riptide', 'Ember', 'Fable', 'Haven', 'Kismet', 'Legacy', 'Mosaic', 'Onward', 'Origin', 'Pinnacle', 'Radiant', 'Sable', 'Tundra', 'Umbra', 'Vesper', 'Wraith', 'Xenon', 'Yonder', 'Zephyr', 'Afterglow', 'Bastion', 'Chimera', 'Dynamo', 'Ether'];
  const SUFFIX = ['Esports', 'Esports', 'Gaming', 'Gaming', 'GG', 'Club', 'Collective', 'Squad', 'Crew', 'RL', 'Society', 'United', 'Esports Club', 'Athletic', 'Syndicate', 'Union'];
  const CITY = {
    EU: ['London', 'Paris', 'Berlin', 'Madrid', 'Lisbon', 'Oslo', 'Prague', 'Vienna', 'Milan', 'Lyon', 'Hamburg', 'Dublin', 'Warsaw', 'Stockholm', 'Brussels', 'Zurich', 'Porto', 'Krakow', 'Helsinki', 'Glasgow', 'Marseille', 'Rotterdam', 'Munich', 'Barcelona', 'Bordeaux', 'Leeds', 'Turin', 'Gdansk', 'Bergen', 'Antwerp'],
    NA: ['Chicago', 'Toronto', 'Denver', 'Seattle', 'Austin', 'Boston', 'Detroit', 'Miami', 'Phoenix', 'Portland', 'Atlanta', 'Montreal', 'Vancouver', 'Dallas', 'Nashville', 'Orlando', 'Calgary', 'Brooklyn', 'Oakland', 'Memphis', 'Tampa', 'Ottawa', 'Kansas City', 'Salt Lake', 'Pittsburgh'],
    SAM: ['São Paulo', 'Rio', 'Buenos Aires', 'Santiago', 'Lima', 'Bogotá', 'Montevideo', 'Quito', 'Recife', 'Curitiba', 'Córdoba', 'Medellín', 'Porto Alegre', 'Valparaíso', 'Rosario', 'Fortaleza', 'Asunción'],
    MENA: ['Riyadh', 'Jeddah', 'Dubai', 'Doha', 'Cairo', 'Casablanca', 'Amman', 'Muscat', 'Kuwait', 'Manama', 'Tunis', 'Abu Dhabi', 'Rabat', 'Beirut', 'Dammam', 'Sharjah', 'Marrakesh'],
    OCE: ['Sydney', 'Melbourne', 'Auckland', 'Brisbane', 'Perth', 'Adelaide', 'Wellington', 'Hobart', 'Canberra', 'Gold Coast', 'Christchurch', 'Darwin', 'Newcastle'],
    APAC: ['Tokyo', 'Seoul', 'Osaka', 'Bangkok', 'Singapore', 'Manila', 'Jakarta', 'Taipei', 'Busan', 'Kuala Lumpur', 'Hanoi', 'Mumbai', 'Hong Kong', 'Kyoto', 'Cebu', 'Bandung'],
    SSA: ['Johannesburg', 'Cape Town', 'Nairobi', 'Lagos', 'Durban', 'Pretoria', 'Accra', 'Kampala', 'Windhoek', 'Harare', 'Gaborone', 'Lusaka', 'Mombasa', 'Dar es Salaam'],
  };
  // local flavour: names in the region's languages, or its wildlife and landmarks
  const LOCAL = {
    EU: ['Les Loups', 'Les Renards', 'Les Requins', 'Die Wölfe', 'Die Haie', 'Los Toros', 'I Lupi', 'Lupi Neri', 'De Leeuwen', 'Ulvene', 'Vargarna', 'Karhut', 'Den Røde Storm', 'Les Corbeaux', 'Die Eulen', 'La Furia', 'Os Navegadores', 'Valkyrie', 'Fjord', 'Nordlys', 'Rakete', 'Blitzkrähen', 'Le Mistral', 'Tramontana'],
    NA: ['Lone Star', 'Northern Lights', 'Bayou Kings', 'Great Lakes', 'Rust Belt', 'Prairie Fire', 'Sunbelt', 'Mountain Time', 'Coastline', 'Big Sky', 'Ironworks', 'Midwest Muscle', 'Gold Rush', 'Route 66', 'Hudson Hawks', 'Yukon'],
    SAM: ['Los Tigres', 'Os Lobos', 'Furia Azul', 'Los Cóndores', 'Pumas del Sur', 'Onça Pintada', 'Jaguares Negros', 'Tormenta Roja', 'Relâmpago', 'Fênix', 'Los Halcones', 'Tubarões', 'Leões do Norte', 'Cazadores', 'Garra', 'Pampa', 'Saci', 'Curupira', 'Viento Sur', 'Andes'],
    MENA: ['Al Barq', 'Al Saqr', 'Al Fahd', 'Al Nimr', 'Al Ghazal', 'Al Raad', 'Najm', 'Shams', 'Qamar', 'Badr', 'Sahara', 'Wadi', 'Oasis', 'Falcon Rock', 'Desert Storm', 'Atlas', 'Nile', 'Dune', 'Mirage', 'Simoom'],
    OCE: ['Southern Cross', 'Kiwi', 'Taniwha', 'Kookaburras', 'Dingoes', 'Bunyips', 'Tasman', 'Outback', 'Coral', 'Wombats', 'Magpies', 'Kea', 'Reef', 'Boomerang', 'Ironbark', 'Cassowary', 'Moana'],
    APAC: ['Kitsune', 'Raijin', 'Hanabi', 'Tengu', 'Kaze', 'Ryu', 'Sakura Storm', 'Horangi', 'Haetae', 'Garuda', 'Naga', 'Singa', 'Harimau', 'Bayani', 'Kirin', 'Oni', 'Yokai', 'Shogun', 'Kumiho', 'Monsoon', 'Typhoon', 'Taiko'],
    SSA: ['Simba', 'Ubuntu', 'Kilimanjaro', 'Savanna', 'Baobab', 'Impala', 'Mamba', 'Ndovu', 'Chui', 'Tembo', 'Duma', 'Jabari', 'Kalahari', 'Serengeti', 'Ingwe', 'Nyati', 'Sahel', 'Victoria Falls', 'Table Mountain', 'Highveld'],
  };
  const COMP_A = ['Iron', 'Sky', 'Night', 'Storm', 'Fire', 'Frost', 'Steel', 'Star', 'Shadow', 'Thunder', 'Moon', 'Sun', 'Wolf', 'Dragon', 'Void', 'Blade', 'Stone', 'Wind', 'Ember', 'Dusk', 'Dawn', 'Ash', 'Glass', 'Rune', 'Gold', 'Cloud', 'Tide', 'Wild', 'Raven', 'Flint'];
  const COMP_B = ['forge', 'break', 'fall', 'born', 'light', 'strike', 'guard', 'fang', 'wing', 'crest', 'runner', 'wave', 'spire', 'claw', 'heart', 'rise', 'bound', 'watch', 'hold', 'shard', 'drift', 'burn', 'veil', 'gate', 'song', 'reach', 'mark', 'line'];
  const GREEK = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Sigma', 'Omega', 'Theta', 'Kappa', 'Lambda', 'Zeta', 'Epsilon', 'Omicron', 'Iota', 'Rho', 'Tau', 'Phi'];
  const NUMBERED = ['Nine Lives', 'Zero Hour', 'Seventh Gear', 'Fourth Wall', 'Double Tap', 'Triple Threat', 'Eleventh Hour', 'Sixth Sense', 'Team 404', 'Squad 7', 'Unit 9', 'Twelve Seconds', 'First Touch', 'Second Wind', 'Three Pointers', 'Fifth Element', 'One Up', 'Ten Toes', 'Half Past Five', 'Hundred Hours', 'Final Second', 'Zero Gravity'];
  const OF_A = ['Sons', 'Kings', 'Lords', 'Knights', 'Heirs', 'Saints', 'Ghosts', 'Children', 'Masters', 'Keepers', 'Wolves', 'Riders'];
  const OF_B = ['Boost', 'the Crossbar', 'the Kickoff', 'the Backboard', 'Thunder', 'the North', 'the Arena', 'Midnight', 'Chaos', 'the Rim', 'the Storm', 'Overtime', 'the Ceiling', 'the Pitch'];
  const PUN = ['Flip Reset', 'Demo Squad', 'Ceiling Shot', 'Boost Thieves', 'Kickoff Kings', 'Backboard Bandits', 'Musty Flicks', 'Air Dribblers', 'Zero Seconds', 'Ball Chasers', 'Half Flip', 'Wavedash Gang', 'Pinch Point', 'Bump Squad', 'Fifty Fifty', 'Speed Flip', 'Double Commit', 'Small Pads', 'Rotation Police', 'Whiff City', 'Goal Explosion', 'Supersonic Club', 'Redirect', 'Breezi Boys', 'Shadow Defence', 'Corner Boost', 'Infinite Boost', 'Tornado Spin', 'Flip Cancel', 'Overtime Heroes'];
  const LOWER = ['drift.', 'tempo', 'kinetic', 'rotate', 'boost.', 'hush', 'orbit', 'loop', 'static', 'vibe', 'nova.', 'flux', 'glide', 'apex.', 'mono', 'echo.', 'gale', 'rush'];
  const SKIP = /^(the|of|team|fc|esports?|gaming|club|gg|rl|collective|squad|crew|society|united|athletic|syndicate|union|los|las|les|os|die|de|la|le|i|al|unit)$/i;

  function tagOf(name) {
    const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
    const main = words.filter((w) => !SKIP.test(w));
    const use = main.length ? main : words;
    let tag = use.length >= 2 ? use.map((w) => (/^\d+$/.test(w) ? w : w[0])).join('') : (use[0] || 'TEAM').replace(/[aeiouáéíóúãõ]/gi, (c, i) => (i === 0 ? c : '')).slice(0, 3);
    if (use.length === 1 && new Set(tag.toLowerCase()).size < 2) tag = use[0].slice(0, 3); // "Baobab" -> BAO, not BBB
    if (tag.length < 2) tag = words.map((w) => (/^\d+$/.test(w) ? w : w[0])).join(''); // "Squad 7" -> S7
    if (tag.length < 2) tag = (words[0] || 'TM').slice(0, 3);
    return tag.toUpperCase().slice(0, 4);
  }
  const STYLES = [
    [16, () => pick(ADJ) + ' ' + pick(NOUN)],
    [13, () => pick(BRAND) + ' ' + pick(SUFFIX)],
    [6, () => pick(BRAND)],
    [10, (r) => pick(CITY[r] || CITY.EU) + ' ' + pick(NOUN)],
    [4, (r) => pick(['FC ', 'Team ', 'Real ', 'Club ', 'AC ', 'Sporting ']) + pick(CITY[r] || CITY.EU)],
    [12, (r) => { const l = pick(LOCAL[r] || LOCAL.EU); return Math.random() < 0.45 ? l + ' ' + pick(SUFFIX) : l; }],
    [9, () => { const w = (pick(COMP_A) + pick(COMP_B)).replace(/(.)\1\1/gi, '$1$1'); /* no "Glassshard" */ return Math.random() < 0.35 ? w + ' ' + pick(SUFFIX) : w; }],
    [5, () => (Math.random() < 0.5 ? 'Team ' + pick(GREEK) : pick(GREEK) + ' ' + pick(['Squad', 'Five', 'Unit', 'Protocol', 'Division', 'Club', 'Esports']))],
    [5, () => pick(NUMBERED)],
    [4, () => pick(OF_A) + ' of ' + pick(OF_B)],
    [7, () => pick(PUN)],
    [4, () => { const L = 'BCDFGHJKLMNPQRSTVWXYZ'; return pick(L) + pick(L) + pick(L) + ' ' + pick(['Esports', 'Gaming', 'Club']); }],
    [3, () => pick(LOWER)],
    [2, () => 'The ' + pick(NOUN)],
  ];
  const TOTAL = STYLES.reduce((s, x) => s + x[0], 0);
  function RLClubName(region) {
    let r = Math.random() * TOTAL;
    for (const [w, f] of STYLES) { if ((r -= w) <= 0) { const name = f(region).replace(/\s+/g, ' ').trim(); return { name, tag: tagOf(name) }; } }
    const name = pick(ADJ) + ' ' + pick(NOUN); return { name, tag: tagOf(name) };
  }
  RLClubName.tagOf = tagOf;
  /** the word that makes a name distinctive ("vortex" in "Vortex Gaming", "lyon" in "FC Lyon"): a field shouldn't repeat it */
  RLClubName.core = (name) => { const w = String(name).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((x) => x && !SKIP.test(x)); return w.slice(0, 1).join(' ') || String(name).toLowerCase(); };
  /** a fresh name: not in \`taken\` (lower-case names) and, while possible, not sharing its core word with \`cores\` */
  RLClubName.unique = (region, taken, cores) => {
    for (let k = 0; k < 120; k++) { const c = RLClubName(region), lc = c.name.toLowerCase(); if (taken.has(lc) || (k < 90 && cores && cores.has(RLClubName.core(c.name)))) continue; return c; }
    return RLClubName(region);
  };
  global.RLClubName = RLClubName;
})(window);
