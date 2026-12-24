/* RL Esports Simulator — generated player names (gamer tags).
 *
 * For every made-up player: career rookies, academy prospects, regens, custom worlds. The tags are built the way real
 * Rocket League pros name themselves, measured on the ~1,500 real tags in the game's own data (js/data*.js): short (six
 * letters on average), one word, hardly any digits, very few compounds.
 *   - invented tags, letter by letter, by the habits of the real ones of that region ("retals", "kofyr", "noly" are real)
 *   - a plain word with some attitude ("repeat", "Silent"), or the same bent a little ("nightt", "Toxiic", "mtzr")
 *   - a first name as it is, clipped or bent ("zach", "Kev", "Zamué")
 *   - a few initials ("kv1"), Arabic number letters in MENA ("M7md"), two words ("BeastMode")
 *   RLPlayerName.raw(culture, firstNames, region) -> a finished tag with its case; never one of a real player
 */
(function (global) {
  'use strict';
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const chance = (p) => Math.random() < p;
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  const W = (s) => s.trim().split(/\s+/);

  // words a pro would go by: moods, moves, sounds and a few things - no fruit, no furniture
  const WORDS = W(`
    silent repeat express special memory vision reveal rise scream extra faded motion notify seek rapid classic chronic sonic static toxic frantic cryptic mystic hectic hexic lucid vivid livid placid rigid solid candid torrid
    calm numb pale bleak grim stern blunt brisk swift slick sharp crisp fresh frail vague vast mute meek mellow hollow shallow sallow narrow arrow shadow echo ember onyx nova comet lunar solar polar astral atlas orbit eclipse zenith
    drift glide slide shift lift swerve veer sway spin twist flick snap clutch reset rewind replay react recoil rebound return relay refuse resist revoke remedy rogue rebel ransom riot rumor ruin rust rapture raven
    haze daze gaze blaze craze maze phase chase trace grace brace pace space fate faith myth oath truth wrath proof pulse impulse verse curse virtue vice venom void vapor vortex vertex apex index cortex helix onset offset outset mindset
    ghost phantom spectre wraith spirit omen oracle prophet exile nomad drifter stranger outcast outlaw loner sniper striker raider reaper keeper ranger hunter jester
    fever fury frenzy panic mayhem havoc chaos crisis tension pressure friction reaction fusion fission traction fraction illusion delusion passion mission lesion oblivion legion region union
    dusk dawn dusty misty foggy frost freeze frozen winter autumn storm thunder static signal cipher syntax vector matrix turbo nitro torque throttle ignite igniter spark flare flash flux flow rush crash clash slash dash smash
    kid king prince noble royal regal legacy legend rookie prodigy genius maestro virtuoso maverick savant sensei
    sleepy dreamy moody gloomy lazy hazy shady steady empty lonely lucky risky tricky wicked ragged rugged jaded wasted twisted blessed cursed haunted noted sorted
    zero first last never always maybe almost only just enough again nowhere tilt tilted salty savage mercy merciless ruthless relentless restless reckless careless timeless endless flawless
    monk ace joker rook ronin shogun viper cobra falcon hawk wolf lynx krab rat koala
    crown throne blade dagger lance archer armor sigil rune relic totem prism mirage aura karma zen nirvana euphoria utopia arcade
    tempo rhythm melody chorus encore echoes octave treble synth disco techno sonata
  `);
  const ADJ = W('first fast blue dark lost cold wild mad bad true last late raw slow quick pure lone dead big lil half next old real'), NOUN = W('killer mode boy kid fox wolf storm jack light man star shot fire ice ghost king day night time wave ace hand touch sense dream mind');
  const FIRST = {
    fr: W('alexis antoine bastien benoit cedric clement corentin damien dorian elie emile esteban etienne evan fabien florian gael gaetan hugo jordan kylian lilian loic lorenzo mael marius mathis matteo maxence nolan paul quentin remi romain sacha samuel simon tanguy thibault tom valentin victor yanis'),
    es: W('adrian alberto andres angel antonio bruno cesar cristian dani david eduardo enrique fernando francisco gonzalo hector ignacio jaime jesus joel jon juan lucas luis manuel martin miguel nacho oscar pedro rafa ramon roberto samuel tomas unai victor xavi'),
    de: W('alexander benedikt christian daniel david dennis dominik elias emil erik florian hannes henrik jakob jannik jannis johannes julian justus konstantin lars leo linus luca maik marcel marvin matthias maximilian noah oskar pascal philipp robin simon stefan sven till valentin'),
    en: W('aaron adam alfie archie arthur ben callum charlie connor daniel dexter dylan elliot ethan finley freddie george harry harvey henry isaac jack jacob jake james jamie joe joshua kai leo liam louis luke max nathan oliver oscar reece riley ryan sam thomas toby tyler zac'),
    nl: W('bram daan dirk floris gijs hidde jasper jesse joep jort koen lars levi luuk mats milan niels pim rick ruben sem siem stijn teun thijs tim twan wout'),
    nordic: W('aksel anton emil erik espen frode gustav halvor henrik isak jens johan kasper lasse leif magnus mathias mikkel niklas oliver oskar rasmus sander sigurd sindre soren teemu tobias ville viljami'),
    pl: W('adam bartek dawid filip hubert igor jakub janek kacper kamil konrad krystian kuba lukasz maciej marek mateusz michal oskar patryk pawel piotr szymon tomek wiktor wojtek'),
    it: W('alessandro andrea antonio carlo cristian davide edoardo emanuele fabio federico filippo francesco gabriele giacomo giorgio giovanni giuseppe leonardo lorenzo luca marco matteo mattia michele nicolo paolo pietro riccardo samuele simone stefano tommaso'),
    pt: W('afonso andre bernardo bruno daniel diogo duarte eduardo francisco goncalo guilherme henrique joao jose lourenco miguel nuno pedro rafael rodrigo ruben salvador simao tiago tomas vasco'),
    us: W('aiden austin brady brayden bryson cade cameron chase cody colby cole connor dakota dalton derek dustin evan garrett grant grayson hayden jace jackson jared jaxon jordan josh justin kyle lucas mason nolan owen parker preston quinn reid ryder seth shane tanner travis tristan wyatt'),
    mx: W('adrian alejandro andres angel axel carlos cesar christian daniel eduardo emilio fernando gael hector ivan jesus jorge jose juan julio luis manuel marco miguel omar oscar pablo rafael ricardo roberto ruben salvador sergio victor'),
    br: W('alan alexandre allan anderson andre bruno carlos daniel diego douglas eduardo erick fabio fernando gustavo henrique igor joao jonas julio kauan leandro leonardo luan marcelo marcos murilo nicolas otavio paulo renan ricardo rodrigo samuel tiago vitor wesley yuri'),
    ar: W('agustin alan axel bruno camilo cristobal damian emiliano facundo federico felipe fernando gaston gonzalo ignacio ivan juan julian lucas luciano manuel marcos martin matias maximiliano nahuel pablo ramiro santiago sebastian tobias'),
    arab: W('abdulaziz abdulrahman adel ahmad ali ammar ayman bandar basil dhafer eyad fawaz ghazi hamza hassan hussein ibrahim jassim khaled mansour marwan mazen mishal mohammed muhannad naif nasser osama rakan riyad saad saleh sami sultan talal tariq waleed yasser zayed'),
    maghreb: W('adam aymen bilal chakib driss farid hakim hicham idriss imad ismail jamal kamal khalil lotfi mounir mourad nabil nordine othmane rachid reda salim samir tarik yacine youssef zakaria'),
    jp: W('akira asahi daichi eiji haruki hikaru hiroshi ichiro itsuki jin kazuki keita kenji kohei koji makoto masaki naoki nobu reo riku ryota ryusei satoshi shota sora taiga takeru taro tatsuya tomoya yamato yuki yusuke'),
    kr: W('byungho changmin chanwoo daeho donghyun eunwoo gunwoo hajun hyunjin jaehyun jaemin jinwoo jisung joonho kyungsoo minho minseok namjoon sangwoo seokjin seunghoon siwoo sungmin taehyun woojin yoonho youngjae'),
    sea: W('adi agus ahmad aiman amir anh arjun bao budi dimas fajar gilang hafiz hendra ikhsan irfan joko kiet lam linh long nam nguyen phuc quan raffi rafi rendy reza sakda tanawat thanh tuan wira yudi'),
    cn: W('an bin chao cheng dong fei gang guang hai hong hua jian jie jing kang lian liang lin long peng qiang rui shan sheng tao wen xiang xin yang yi yong zhen zhi'),
    oce: W('aidan alex angus bailey blake brodie callum campbell corey declan ewan fletcher hamish hayden isaac jai jett jordan kai keegan kobe koby liam logan lucas mason max nate noah rhys tama tyson wiremu zac'),
    ssa: W('abdi ade amani ayo baraka bongani chidi dumisani emeka femi jabari juma kagiso kamau kayode kofi lebo mandla mpho mthunzi nkosi obinna oluwaseun sizwe sello simba tafara tau tshepo uche zuberi'),
  };
  const BAD = /sex|fuck|fuk|shit|cunt|nazi|nigg|fag|porn|dick|cock|whore|slut|hitler|kkk|penis|vagin|anus|rapist|pedo|boob|tits|cum[0-9]|^cum|bitch|wank|piss|twat|jizz|^bra$|nsfw|retard|negro|chink|spic|kike/;
  const plain = (n) => String(n).toLowerCase().replace(/4/g, 'a').replace(/3/g, 'e').replace(/1/g, 'i').replace(/0/g, 'o').replace(/5/g, 's').replace(/7/g, 't').replace(/[^a-z]/g, '');

  /* ---------- the real tags: what the invented ones are learned from, and what none of them may be ---------- */
  let real = null;
  function corpus() {
    if (real) return real;
    const seen = new Map(), walk = (o, d, reg) => {
      if (!o || typeof o !== 'object' || d > 9) return; if (Array.isArray(o)) { o.forEach((x) => walk(x, d + 1, reg)); return; }
      const r = typeof o.region === 'string' ? o.region : reg;
      [o.players, o.roster].forEach((l) => { if (Array.isArray(l)) l.forEach((q) => { const n = typeof q === 'string' ? q : q && q.name; if (n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), r || ''); }); });
      Object.values(o).forEach((x) => walk(x, d + 1, r));
    };
    ['RL_DATA27', 'RL_DATA', 'RL_HIST'].forEach((k) => walk(global[k], 0, ''));
    const list = []; seen.forEach((r, n) => { const m = n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.!_-]+$/, ''); if (/^[a-z]{3,9}$/.test(m) && /[aeiouy]/.test(m)) list.push([m, r]); });
    return (real = { all: new Set([...seen.keys()].map((n) => n.replace(/[^a-z0-9]/g, ''))), list, models: {} });
  }
  /** Which letter follows which three (or two), in the tags of one region (counting most) and of all the others. */
  function model(region) {
    const C = corpus(); if (C.models[region]) return C.models[region]; const M = new Map();
    C.list.forEach(([n, r]) => { const w = r === region ? 5 : 1, t = '^^^' + n + '$'; for (let i = 3; i < t.length; i++) for (const k of [3, 2]) { const c = t.slice(i - k, i); let m = M.get(c); if (!m) M.set(c, (m = {})); m[t[i]] = (m[t[i]] || 0) + w; } });
    return (C.models[region] = M);
  }
  const draw = (m) => { let s = 0; for (const k in m) s += m[k]; let r = Math.random() * s; for (const k in m) { r -= m[k]; if (r <= 0) return k; } return '$'; };
  const sayable = (n) => !/[bcdfghjklmnpqrstvwxz]{4}|[aeiou]{4}|(.)\1\1|^([bcdfghjklmnpqrstvwxz])\2|[jqvwx][bcdfgjkmpqtvwxz]|q[^u]|aa|uu|ii|yy|h[bcdfgklmnpqstvwxz]/.test(n) && /^([aeiouy]|[bcdfghjklmnprstvwxyz][aeiouy]|[bcdfgkpstvwz][rl]|[skt]h|s[cktpnmwq]|tw|dw|kn|wr|ph|ch|gh|th|sch|kv|mj|nx|ng)/.test(n) && /[aeiouy]/.test(n);
  /** An invented tag: not a real one, nor one letter away from it. */
  function invented(region) {
    const M = model(region), C = corpus();
    for (let k = 0; k < 60; k++) {
      let t = '^^^'; while (t.length < 13) { const a = M.get(t.slice(-3)), b = M.get(t.slice(-2)), many = a && Object.keys(a).length > 2; const c = draw(a && (many || chance(0.4)) ? a : b || a || {}); if (c === '$') break; t += c; }
      const n = t.slice(3); if (n.length < 4 || n.length > 9 || (n.length < 6 && chance(0.4)) || (n.length > 7 && chance(0.4)) || !sayable(n) || near(n, C.all)) continue; return n;
    }
    return null;
  }
  function near(n, all) {
    if (all.has(n)) return true; if (n.length < 5) return false;
    for (let i = 0; i < n.length; i++) { const a = n.slice(0, i), b = n.slice(i + 1); if (all.has(a + b)) return true; for (const c of 'abcdefghijklmnopqrstuvwxyz') if (all.has(a + c + b)) return true; } return false;
  }
  /* ---------- bending a word or a name, one small change ---------- */
  function bend(w) {
    const opts = [];
    if (/[aeiou][tnxrlmsk]$|[gh]t$/.test(w) && w.length < 7) opts.push(w + w.slice(-1));                                  // nightt
    if (/[a-z]i[a-z]/.test(w)) opts.push(w.replace(/([a-z])i/, '$1ii'));                                                            // toxiic
    if (/[aeiou]/.test(w.slice(1)) && w.length > 4) { const v = w[0] + w.slice(1).replace(/[aeiou]/g, ''); if (v.length >= 3 && v.length <= 5) opts.push(v); } // mtzr
    if (/s$/.test(w)) opts.push(w.slice(0, -1) + 'z'); if (/ck/.test(w)) opts.push(w.replace('ck', 'k')); if (/c[aou]/.test(w)) opts.push(w.replace(/c(?=[aou])/, 'k')); if (/ic$/.test(w)) opts.push(w.slice(0, -1) + 'k', w.slice(0, -2) + 'yk');
    if (/y$/.test(w)) opts.push(w.slice(0, -1) + 'i', w.slice(0, -1) + 'ii'); if (/er$/.test(w)) opts.push(w.slice(0, -2) + 'r', w.slice(0, -2) + 'ur'); if (/e$/.test(w)) opts.push(w.slice(0, -1), w.slice(0, -1) + 'y'); if (/i/.test(w)) opts.push(w.replace('i', 'y'));
    if (w.length <= 6 && !/[xzy]$/.test(w)) opts.push(w + pick(['y', 'z', 'x', 'o', 's'])); if (/ph/.test(w)) opts.push(w.replace('ph', 'f')); if (/[aeiou].*[aeiou]/.test(w) && w.length > 5) opts.push(w.replace(/[aeiou](?=[^aeiou]+$)/, ''));
    return opts.length ? pick(opts) : w;
  }
  const END = { br: ['zin', 'inho', 'zera'], pt: ['inho', 'zin'], es: ['ito', 'i'], mx: ['ito', 'i'], ar: ['ito', 'i'], it: ['ino', 'i'], fr: ['ou', 'y'], de: ['i', 'e'], nl: ['ie', 'y'], nordic: ['e', 'i'], pl: ['ek', 'i'], jp: ['ta', 'ya'], oce: ['o', 'y'], ssa: ['z', 'y'], en: ['y', 'o'], us: ['y', 'o'] };
  function firstName(culture, FN) {
    const n = pick(FN).replace(/[^\p{L}]/gu, ''), r = Math.random();
    if (r < 0.3 && n.length <= 7) return n;                                                                                 // zach, Daniel
    if (r < 0.52) { const c = n.slice(0, n.length > 5 ? ri(3, 5) : 3); return /[aeiou]$/.test(c) || /[bcdfghjklmnpqrstvwxz]{2}$/.test(c) || c.length === 3 ? c : c.slice(0, 3); } // Kev, matt
    if (r < 0.66) return n.replace(/[aeiou]?[^aeiou]*$/, '').slice(0, 5) + pick(END[culture] || ['y', 'o', 'z']);            // Pedrinho, Robi
    if (r < 0.69 && n.length <= 6) return n.split('').reverse().join('');                                                   // nayr
    return bend(n);
  }
  const ARAB = { h: '7', a: '3', s: '9' };
  /** one tag, letters only or nearly; raw() gives it its case */
  function one(culture, FN, region) {
    const arab = culture === 'arab' || culture === 'maghreb', r = Math.random() * 100;
    if (r < 43) return invented(region);
    if (r < 57) return pick(WORDS);
    if (r < 74) return bend(pick(WORDS));
    if (r < 92) { const n = firstName(culture, FN); if (arab && culture === 'arab' && chance(0.22) && /h/.test(n)) return n.replace('h', ARAB.h).replace(/[aeiou]/, ''); return n; }
    if (r < 94) { let c = ''; const n = ri(2, 3); while (c.length < n) c += pick('bcdfgjklmnprstvxz'.split('')); return n === 2 ? c + ri(1, 9) : arab ? c + (chance(0.5) ? ri(1, 9) : ri(100, 999)) : c; } // kv1, trk511
    const a = pick(ADJ), b = pick(NOUN); return a === b || a.length + b.length > 10 ? null : chance(0.5) ? cap(a) + cap(b) : a + b;     // Firstkiller, BlueStorm
  }
  function raw(culture, firstNames, region) {
    const FN = (firstNames || []).concat(FIRST[culture] || FIRST.en), C = corpus();
    for (let k = 0; k < 200; k++) {
      let n = one(culture, FN, region || ''); if (!n || n.length < 3 || n.length > 11 || /(.)\1\1/i.test(n)) continue;
      if (!/\d/.test(n) && n.length <= 7 && chance(culture === 'arab' ? 0.09 : 0.045)) n += chance(0.7) ? ri(1, 9) : ri(10, 99);
      if (BAD.test(plain(n)) || C.all.has(n.toLowerCase().replace(/[^a-z0-9]/g, ''))) continue;
      const q = Math.random(); if (!/[a-z][A-Z]/.test(n)) n = q < 0.4 ? n.toLowerCase() : q < 0.965 || n.length > 5 ? cap(n.toLowerCase()) : n.toUpperCase();
      return chance(0.075) ? n + '.' : n;
    }
    return cap(pick(WORDS)) + ri(1, 9);
  }
  global.RLPlayerName = { raw };
})(typeof window !== 'undefined' ? window : globalThis);
