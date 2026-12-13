/* RL Esports Simulator — generated player names (gamer tags).
 *
 * One generator for every made-up player: career rookies, academy prospects, regens, custom worlds and the tournament
 * builder. About 20 tag styles over a ~900-word list and big first-name lists per culture, so a world of 600 players
 * never sounds alike: plain words ("Frost"), word + number ("nova27", "ember2004"), compounds ("IceFox"), prefixes and
 * suffixes ("xRaven", "lilMango", "turboz"), clipped first names ("Raph", "Mateo.G", "Kenta9"), leetspeak ("n1ghtowl"),
 * syllable names ("Zyvarin"), initials ("J.Flint"), reversed and stretched tags ("tsorf", "Novaa"), doubled syllables
 * ("Momo"), culture endings ("Ryokun", "Pedrinho") and more.
 *   RLPlayerName.raw(culture, firstNames, words) -> a tag (career.js styles the case and checks length 3–11)
 *   RLPlayerName.size(words, firsts) -> how many different tags it can make
 */
(function (global) {
  'use strict';
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  const W = (s) => s.trim().split(/\s+/);

  const WORDS = W(`
    frost blaze nova comet echo ember onyx storm thunder rain mist ash cinder spark flare aurora dusk dawn tide wave reef coral canyon summit ridge glacier tundra dune oasis delta river brook creek lake fjord peak cliff cave grove forest willow cedar maple oak pine birch fern moss ivy thorn lotus orchid tulip lily rose sage basil mint clover acorn pebble stone flint slate quartz amber jade ruby opal topaz pearl cobalt copper iron steel chrome silver gold bronze zinc neon argon xenon helium plasma magma lava sol luna stella orion vega sirius nebula galaxy cosmo astro quasar pulsar meteor zenith nadir eclipse horizon
    wolf fox otter panda koala raven falcon hawk eagle owl lynx tiger lion jaguar puma cougar panther leopard cheetah bear badger ferret weasel mink stoat hare rabbit bunny squirrel beaver moose elk deer stag buck bison yak llama alpaca camel zebra rhino hippo gecko iguana cobra viper python mamba adder newt toad frog shark orca whale dolphin seal walrus squid kraken crab lobster shrimp manta eel pike trout salmon tuna marlin goose duck swan heron crane stork pelican puffin penguin parrot macaw toucan robin wren finch sparrow jay crow magpie vulture condor kite osprey bat moth hornet wasp bee beetle mantis spider scorpion ant
    pixel byte cipher vector quantum prism nimbus aero turbo nitro jet rocket boost drift flip spin dash zoom blitz bolt volt watt amp ohm laser radar sonar sensor chip core node link sync ping lag glitch patch mod hack code data cache proxy kernel shell root logic matrix vertex photon proton neutron atom ion quark fusion reactor engine motor gear piston valve clutch axle wheel tire rim spoke chassis spoiler decal octane fennec dominus breakout venom
    mango kiwi lemon lime peach plum cherry berry grape melon papaya guava coconut banana apple pear fig olive pepper chili wasabi ginger cinnamon nutmeg vanilla cocoa mocha latte espresso chai matcha boba toast waffle pancake muffin cookie biscuit donut bagel pretzel nacho taco burrito sushi ramen udon tofu kimchi dumpling bao noodle rice bean corn popcorn candy gummy toffee fudge caramel honey syrup jelly jam
    swift rapid quick silent sly calm wild brave bold keen sharp lucky salty spicy sleepy lazy crazy hyper mega ultra super giga tiny mini chill cozy fuzzy fluffy sneaky shady shiny glossy vivid lucid rusty dusty misty frosty stormy sunny windy rainy snowy icy toxic atomic sonic cosmic stellar lunar solar polar tidal feral savage noble royal grim dark bright pale crimson scarlet azure cyan teal violet indigo ivory ebony
    titan atlas odin thor loki freya zeus hermes apollo ares hades kronos nyx hydra sphinx griffin phoenix dragon wyvern golem troll goblin elf dwarf wizard mage rogue ranger paladin knight squire baron duke king queen prince jester bard monk ninja samurai ronin shogun viking pirate corsair raider bandit outlaw sheriff ghost spirit wraith shade specter phantom demon angel seraph oracle prophet nomad drifter wanderer pilgrim
    dribble flick reset ceiling demo bump pinch whiff save clear rotate shadow challenge fake hook redirect volley smash dunk swipe slide glide soar dive leap vault sprint chase hunt stalk strike crash burst rush surge
    zero hero nemo kilo alpha omega sigma gamma beta theta kappa zeta iota tango foxtrot bravo charlie romeo juliet oscar sierra victor yankee
    blitzy mojo jinx vibe hype buzz fizz pop zap zip snap crackle boom bang bam pow wham kaboom yeet bonk boop beep honk vroom whoosh swoosh
    arrow blade sword spear lance axe hammer anvil shield helm crown throne tower castle bridge harbor anchor compass lantern beacon torch candle mirror crystal rune glyph sigil totem relic
    jazz blues funk soul disco techno tempo rhythm bass drum chord lyric verse remix vinyl synth reverb echoe chorus
    chess rook bishop pawn gambit check ace joker spade club heart diamond dice token coin penny nickel dime
    cloud thunderbolt lightning tornado cyclone typhoon blizzard hail sleet drizzle breeze gust zephyr monsoon
    paper scissors pencil marker crayon eraser ruler stapler laptop console joystick controller arcade cartridge
    north south east west polaris equator tropic arctic sahara gobi andes alps everest kilimanjaro
    `);
  const SHORT = WORDS.filter((w) => w.length <= 5);
  const PRE = ['x', 'xx', 'mr', 'lil', 'its', 'not', 'dr', 'sir', 'el', 'le', 'yo', 'just', 'the', 'im', 'iam', 'real', 'big', 'kid', 'king', 'lord', 'capt', 'mc', 'oh', 'sr', 'papa', 'baby', 'young', 'old', 'ice', 'saint', 'pro', 'top', 'ez', 'neo', 'ultra', 'mega', 'mini', 'shy', 'only', 'no', 'one', 'dj', 'mx', 'zz'];
  const SUF = ['y', 'ie', 'z', 'zz', 'x', 'o', 'io', 'ey', 'ix', 'er', 'ii', 'ito', 'inho', 'ao', 'kun', 'san', 'oo', 'ah', 'ster', 'man', 'boy', 'kid', 'king', 'god', 'rl', 'gg', 'tv', 'ay', 'ee', 'us', 'os', 'is', 'ez', 'ski', 'son', 'ton', 'ly', 'ish', 'zy', 'xd', 'ow', 'aa', 'ox', 'ux', 'en', 'an', 'el', 'ar', 'yo'];
  // more first names per culture (career.js adds its own lists)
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
  const CULT_END = { jp: ['kun', 'chan', 'san', 'ji', 'ta'], kr: ['ie', 'ah', 'ssi'], br: ['inho', 'zinho', 'ao', 'ito'], mx: ['ito', 'cito', 'in'], ar: ['ito', 'cito'], es: ['ito', 'i', 'ete'], it: ['ino', 'etto', 'uzzo'], pt: ['inho', 'ao'], fr: ['ou', 'ot', 'ie'], de: ['i', 'chen'], nl: ['ie', 'tje'], nordic: ['e', 'i'], pl: ['ek', 'usz'], arab: ['o', 'oo', 'z'], maghreb: ['ou', 'i'], sea: ['ie', 'oy'], cn: ['zi', 'er'], oce: ['o', 'zza', 'y'], ssa: ['o', 'z'], us: ['y', 'ster'], en: ['y', 'o', 'zza'] };
  const SY1 = W('Ze Ka Vo Ry Ni Lu Ax Bre Ce Da Fi Jo Ky Mi No Py Sa Ty Va Xe Ko Ar El Gu Ha Ji Re Sk Tr Wy Zo Qa Ve Ri Ta Lo Ma Ne Ro Su Za Bo Co Di Fe Ga He Ki Le Mo Nu Po Ru Se Ti Vi Xa Yu Zu');
  const SY2 = W('r n l x z k v th sh dr mm ss nd rk lt st nt rv lv ck ph rr tt').concat(['']);
  const SY3 = W('o a ix en ar us yn ie eo an ex y i el ox ion ara ino ett ora ius ari eon yx ith oz uma ela');
  const L = 'abcdefghijklmnopqrstuvwxyz';
  const LEET = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7' };
  const leet = (w) => w.replace(/[aeiost]/g, (c) => (Math.random() < 0.55 ? LEET[c] : c));
  const num = () => { const r = Math.random(); return r < 0.55 ? String(ri(1, 99)) : r < 0.75 ? String(ri(0, 9)) + String(ri(0, 9)) : r < 0.9 ? String(ri(100, 999)) : String(ri(1990, 2012)); };
  function clip(n) {
    const r = Math.random();
    if (r < 0.3) return n.slice(0, ri(3, Math.max(3, Math.min(5, n.length))));
    if (r < 0.5) return n.slice(0, ri(3, 4)) + pick(['y', 'z', 'x', 'o', 'ie', 'i']);
    if (r < 0.65) return n.replace(/[aeiou](?=[^aeiou]*$)/, '') || n;
    if (r < 0.8) return n.split('').reverse().join('').slice(0, ri(3, 6));
    return n;
  }

  // never hand out a crude or hateful tag (checked on the plain letters, so leetspeak can't sneak past)
  const BAD = /sex|fuck|fuk|shit|cunt|nazi|nigg|fag|porn|dick|cock|whore|slut|hitler|kkk|penis|vagin|anus|rapist|pedo|boob|tits|cum[0-9]|^cum|bitch|wank|piss|twat|jizz|nsfw|retard|negro|chink|spic|kike/;
  const plain = (n) => String(n).toLowerCase().replace(/4/g, 'a').replace(/3/g, 'e').replace(/1/g, 'i').replace(/0/g, 'o').replace(/5/g, 's').replace(/7/g, 't').replace(/[^a-z]/g, '');
  function raw(culture, firstNames, words) {
    for (let k = 0; k < 30; k++) { const n = raw1(culture, firstNames, words); if (!BAD.test(plain(n))) return n; }
    return cap(pick(WORDS));
  }
  /** one tag; career.js styles its case and keeps tags of 3–11 characters */
  function raw1(culture, firstNames, words) {
    const WL = words && words.length ? WORDS.concat(words) : WORDS;
    const FN = (firstNames || []).concat(FIRST[culture] || FIRST.en);
    if (Math.random() < 0.3) { // big combination styles
      const q = Math.random() * 100;
      if (q < 30) return cap(pick(SHORT)) + cap(pick(SHORT)) + num();                                // IceFox7
      if (q < 55) { const a = pick(WL), b = pick(WL); return a.length + b.length <= 11 ? cap(a) + cap(b) : cap(a) + cap(pick(SHORT)); } // MangoRocket
      if (q < 72) return pick(SY1) + pick(SY2) + pick(SY3) + pick(SY2) + pick(SY3);                  // Kavirelo
      if (q < 85) return pick(PRE) + cap(pick(SHORT)) + num();                                       // xNova12
      if (q < 95) return clip(pick(FN)) + cap(pick(SHORT)) + num();                                  // RaphWolf9
      return pick(SY1) + pick(SY2) + pick(SY3) + pick(SUF) + num();                                  // Zornoxz7
    }
    const r = Math.random() * 100;
    if (r < 13) return cap(pick(WL));                                                    // Frost
    if (r < 25) return pick(WL) + num();                                                 // nova27, ember2004
    if (r < 32) return cap(pick(SHORT)) + cap(pick(SHORT));                              // IceFox
    if (r < 38) return pick(WL) + pick(SUF);                                             // frosty, turboz
    if (r < 43) return pick(PRE) + cap(pick(WL));                                        // xRaven, lilMango
    if (r < 58) return clip(pick(FN));                                                   // Raph, Leon, nayr
    if (r < 63) return cap(pick(FN)) + (Math.random() < 0.5 ? '.' : '') + pick(L).toUpperCase(); // Mateo.G, AlexR
    if (r < 67) return pick(FN) + num();                                                 // kenta9
    if (r < 71) { const e = CULT_END[culture]; return clip(pick(FN)) + (e ? pick(e) : pick(SUF)); } // Ryokun, Pedrinho
    if (r < 77) return pick(SY1) + pick(SY2) + pick(SY3) + (Math.random() < 0.3 ? pick(SY3) : ''); // Zyvarin
    if (r < 80) return pick(SY1) + pick(SY2) + pick(SY3) + num();                        // Kalo42
    if (r < 84) return leet(pick(WL)) + (Math.random() < 0.3 ? num() : '');              // n1ght0wl
    if (r < 87) return pick(L).toUpperCase() + (Math.random() < 0.4 ? '.' : '') + cap(pick(WL)); // J.Flint, KNova
    if (r < 89) return pick(WL).split('').reverse().join('');                            // tsorf
    if (r < 91) { const w = pick(WL); return w + w[w.length - 1].repeat(ri(1, 2)); }      // Novaa, Frostt
    if (r < 93) { const s = pick(SY1).toLowerCase(); return s + s + (Math.random() < 0.4 ? pick(SUF) : ''); } // momo, kaka
    if (r < 95) return pick(SHORT) + pick(PRE);                                          // wolfx, novadr
    if (r < 97) return clip(pick(FN)) + cap(pick(SHORT));                                // RaphWolf
    if (r < 98.5) return pick(PRE) + pick(FN);                                           // xLucas
    return pick(L) + pick(L) + pick(L) + num();                                          // jkt77
  }

  /** how many different tags (case-insensitive, 3–11 characters) the styles can make — counted, not estimated */
  function size(words, firsts) {
    const WL = Array.from(new Set(WORDS.concat(words || [])));
    const FN = Array.from(new Set(Object.values(FIRST).flat().concat(firsts || [])));
    const ok = (n) => n >= 3 && n <= 11;
    const nums = (room) => { let c = 0; for (let d = 1; d <= 4; d++) if (d <= room) c += d === 1 ? 10 : d === 2 ? 100 : d === 3 ? 900 : 23; return c; };
    let t = 0;
    WL.forEach((w) => { if (ok(w.length)) t += 1; t += nums(11 - w.length); SUF.forEach((x) => ok(w.length + x.length) && t++); PRE.forEach((x) => ok(w.length + x.length) && t++); if (ok(w.length + 1)) t += 26 * 2; });
    SHORT.forEach((a) => SHORT.forEach((b) => ok(a.length + b.length) && t++));
    SHORT.forEach((a) => PRE.forEach((p) => ok(a.length + p.length) && t++));
    FN.forEach((f) => { t += 6; if (ok(f.length + 1)) t += 26; if (ok(f.length + 2)) t += 26; t += nums(11 - f.length); PRE.forEach((p) => ok(f.length + p.length) && t++); SHORT.forEach((s) => ok(Math.min(5, f.length) + s.length) && t++); t += 3 * SUF.length; });
    const syl = SY1.length * SY2.length * SY3.length;
    t += syl * (1 + SY3.length) + syl * 110;
    t += WL.length * 8; // leetspeak variants (a few per word)
    t += SY1.length * (1 + SUF.length);
    t += 26 * 26 * 26 * 110;
    // big combination styles
    SHORT.forEach((a) => SHORT.forEach((b) => { t += nums(11 - a.length - b.length); }));
    WL.forEach((a) => WL.forEach((b) => ok(a.length + b.length) && t++));
    SY1.forEach((a) => SY2.forEach((b) => SY3.forEach((c) => { const l3 = a.length + b.length + c.length; SY2.forEach((d) => SY3.forEach((e) => { if (ok(l3 + d.length + e.length)) t++; })); })));
    PRE.forEach((p) => SHORT.forEach((a) => { t += nums(11 - p.length - a.length); }));
    FN.forEach((f) => SHORT.forEach((a) => { t += 3 * nums(11 - Math.min(5, f.length) - a.length); }));
    SY1.forEach((a) => SY2.forEach((b) => SY3.forEach((c) => SUF.forEach((x) => { t += nums(11 - a.length - b.length - c.length - x.length); }))));
    return t;
  }
  global.RLPlayerName = { raw, size, WORDS };
})(window);
