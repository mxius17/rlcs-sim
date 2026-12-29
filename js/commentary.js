/*
 * RLComm - the live match commentary: a call for every event (goal, save, wide shot, demo) that knows the situation
 * (the score before and after, the clock, braces and hat-tricks, a keeper's saves, how the goal was scored), and colour
 * lines in the quiet spells, read off the live game (where the ball is and for how long, the clock, the scoreline).
 *
 *   const ctx = RLComm.start(teamA, teamB);       // once per game
 *   RLComm.event(ctx, e)        -> the line for a game event (the engine's / physics game's event format)
 *   RLComm.color(ctx, t, pitch) -> a colour line for a quiet moment, or null (t: game clock seconds; pitch: ball, cars)
 *   RLComm.quiet(ctx, t)        -> seconds of game clock since the last line
 *
 * Team A attacks +x on the pitch (the 2D and physics pitches share the app's coordinates: x along, ±5120 the goal lines).
 */
(function (global) {
  'use strict';
  const L = 5120;
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const pick = (ctx, list) => {
    // a different phrasing from the last time this kind of line was used
    const key = list[0]; let i = Math.floor((ctx.seed ? hash(ctx.seed + key + (ctx.lastT || 0).toFixed(1)) : Math.random()) * list.length); // (seeded: a match has the same voice every time)
    if (list.length > 1 && ctx.lastPick[key] === i) i = (i + 1) % list.length;
    ctx.lastPick[key] = i; return list[i];
  };
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] != null ? v[k] : ''));
  const STYLE = { aerial: 'in the air', aerialredirect: 'with an aerial redirect', airdribble: 'off an air dribble', longrange: 'from distance', wallshot: 'off the wall',
    onetimer: 'first time', halfvolley: 'on the half-volley', redirect: 'with a redirect', kickoff: 'straight from the kickoff', ceiling: 'off a ceiling shot', speedflip: 'at full speed', roofdribble: 'off a dribble', groundpop: 'after popping it up', flipreset: 'with a flip reset', maktuf: 'with a maktuf', rotor: 'with a rotor flick', somersault: 'with a somersault flick', cartwheel: 'with a cartwheel flick', scoop: 'with a scoop flick', backhand: 'with a backhand flick', slingshot: 'with a slingshot flick', moonwalk: 'with a moonwalk flick', lasso: 'with a lasso flick', vortex: 'with a vortex flick', wiggle: 'with a wiggle flick', twister: 'after a full roll in mid-air', helix: 'spinning like a drill', loop: 'out of a looping in mid-air', carousel: 'off the back of the car after half a turn', hesi: 'after making everybody wait', bank: 'off the side wall', murie: 'with a Murie reset', shay: 'with a Shay reset', jakze: 'with a Jakze flip off the reset', rapid: 'with a rapid flip off the reset', tko: 'with a TKO flip off the reset', evample: 'with an Evample reset, from on top of the ball', cabbage: 'with a cabbage muncher', purple: 'with a purple shot', mustypop: 'after a musty pop in mid-air', airstall: 'after a stall in mid-air', pogo: 'after a pogo off the floor', turtle: 'with a turtle reset, from on its roof', ceilpinch: 'with a ceiling pinch',
    helicarry: 'off a helicopter air dribble', snapcarry: 'off a snap-rolling air dribble', slowcarry: 'off a slow-rolling air dribble', pendcarry: 'off a swinging air dribble', knifeaerial: 'flying on its side', tornadoaerial: 'with a tornado aerial', switchaerial: 'with a switchback aerial', revmusty: 'with a reverse musty', f45: 'with a nose-up 45', f135: 'with a 135 flick', corkscrew: 'with a corkscrew flick', spin90: 'with a whip flick', lean: 'with a lean flick', skid: 'with a low drive flick', twisty: 'with a twist flick', patient: 'with a patient flick, waiting for ever', fakeside: 'with a fake-side flick',
    topcorner: 'into the top corner', counter: 'on the counter-attack', buzzer: 'AT THE BUZZER', tapin: 'with a tap-in', emptynet: 'into an empty net', screamer: 'with an absolute screamer', arsenalreset: 'with an Arsenal reset, nose to the sky', overreset: 'with a front-over reset', barrelreset: 'with a barrel reset', twistreset: 'with a twist reset', stallreset: 'with a stall reset, just hanging there', sidereset: 'side-flipping off the reset', airmusty: 'with a musty in mid-air', airside: 'with a side flick in mid-air', invcarry: 'off an upside-down air dribble', knifecarry: 'off a knife-edge air dribble', switchcarry: 'off an air dribble, rolling both ways', invaerial: 'flying upside down',
    front: 'with a front flick', snap: 'with a snap flick', mawkzy: 'with a Mawkzy flick', f90: 'with a 90 flick', side: 'with a side flick', hook: 'with a hook flick', dive: 'with a nose-down flick', jzr: 'with a JZR flick', delaymusty: 'with a delayed musty', musty180: 'with a 180 musty', suffo: 'with a Suffo flick that fooled everybody', f270: 'with a 270 flick', classy: 'with a classy flick', tornadof: 'with a tornado flick', windmill: 'with a windmill flick', barrel: 'with a barrel flick', bismillah: 'with a Bismillah flick', dpop: 'after popping it over the defence',
    tripletap: 'with a TRIPLE TAP', psycho: 'off their own backboard, a psycho', cornerread: 'reading it off the corner', wallread: 'reading it off the side wall', ceilread: 'reading it off the ceiling', slam: 'slamming it down from above', invshot: 'upside down', backwards: 'without even looking', postin: 'off the post and in', barin: 'off the crossbar and in', bouncein: 'with a bounce the keeper never read', lob: 'with a lob', giveandgo: 'after a give and go', tictactoe: 'after everybody touched it', fifty: 'out of a fifty-fifty', solorun: 'after a solo run', rebound: 'on the rebound', demoplay: 'with a defender out of the way', helireset: 'with a heli reset, spinning like a rotor', triplereset: 'with a triple flip reset', tornado: 'off an air dribble, spinning all the way', r180: 'with a 180 flick', lateflick: 'with a late flick that waited for the keeper to jump', doublereset: 'with a double flip reset', mustyreset: 'with a musty flip reset', wallair: 'after an air dribble off the wall', groundpinch: 'with a ground pinch', airroll: 'with an air roll shot', breezi: 'with a Breezi flick', kuxir: 'with a Kuxir pinch', musty: 'with a musty flick', flick: 'with a flick', pinch: 'off a pinch', doubletap: 'with a double tap', backboard: 'off the backboard', chip: 'with a chip' };

  function start(A, B) {
    return { A, B, goals: {}, saves: {}, demos: {}, score: [0, 0], worst: [0, 0], lastT: 0, lastPick: {}, zone: null, zoneSince: 0, said: {}, colorN: 0 };
  }
  const tn = (ctx, side) => (side === 'A' ? ctx.A : ctx.B).name;

  function goalLine(ctx, e) {
    const me = e.side === 'A' ? 0 : 1, them = 1 - me, after = e.score || ctx.score.slice();
    const before = after.slice(); before[me] = Math.max(0, before[me] - 1);
    const n = (ctx.goals[e.scorer] = (ctx.goals[e.scorer] || 0) + 1);
    ctx.score = after.slice();
    const v = { p: e.scorer, a: e.assist, t: tn(ctx, e.side), o: tn(ctx, e.side === 'A' ? 'B' : 'A'), kmh: e.speed, s: `${after[0]}–${after[1]}`, how: STYLE[e.style] || '' };
    // the call itself: who, how
    const soft = e.speed && e.speed < 55;
    let call = e.assist
      ? pick(ctx, ['GOAL! {a} sets it up and {p} finishes{how_}!', 'GOAL! {p} gets on the end of {a}\'s pass{how_}!', 'GOAL! {a} to {p}, and it\'s in{how_}!', 'GOAL! Lovely from {a}, and {p} puts it away{how_}!'])
      : soft ? pick(ctx, ['GOAL! {p} nudges it in{how_}!', 'GOAL! {p} gets the faintest touch{how_}, and it creeps in!'])
      : pick(ctx, ['GOAL! {p} scores{how_}!', 'GOAL! {p} finds the net{how_}!', 'GOAL! {p} does it on their own{how_}!', 'GOAL! {p} buries it{how_}!']);
    call = call.replace('{how_}', v.how ? ' ' + v.how : '');
    // the speed
    const spd = e.speed >= 120 ? pick(ctx, [' An absolute rocket at {kmh} km/h.', ' {kmh} km/h - the keeper never saw it.', ' Hit with everything: {kmh} km/h.'])
      : e.speed && e.speed < 55 ? pick(ctx, [' It barely trickles over the line, {kmh} km/h.', ' Slowly, slowly... in, at {kmh} km/h.']) : ` {kmh} km/h.`;
    // what it means
    let ctxt;
    if (e.ot) ctxt = pick(ctx, [' {t} win it in overtime!', ' Overtime is over - {t} take it!', ' And that ends it in overtime. {t} win!']);
    else if (after[me] < after[them]) ctxt = pick(ctx, [' {t} pull one back, {s}.', ' Game on - {t} get one back, {s}.']);
    else if (after[me] === after[them]) ctxt = ctx.worst[me] >= 2 ? ' {t} were two down - and they\'ve come all the way back, {s}!' : pick(ctx, [' All square, {s}.', ' {t} are level, {s}.', ' Back on terms at {s}.']);
    else if (after[me] === after[them] + 1) ctxt = ctx.worst[me] >= 1 ? ' {t} have turned it around - {s}!' : pick(ctx, [' {t} go in front, {s}.', ' {t} take the lead, {s}.']);
    else if (after[me] - after[them] >= 3) ctxt = pick(ctx, [' {t} are running away with this, {s}.', ' It\'s {s} - {o} are in real trouble.']);
    else ctxt = pick(ctx, [' {t} extend the lead, {s}.', ' Two clear now for {t}: {s}.']);
    let tag = '';
    if (n === 2) tag = ' That\'s a brace for {p}.';
    else if (n === 3) tag = ' HAT-TRICK for {p}!';
    else if (n > 3) tag = ' {p}\'s ' + n + 'th of the game!';
    if (!e.ot && e.t >= 285 && after[me] >= after[them]) tag += pick(ctx, [' And so late!', ' With the clock almost gone!']);
    ctx.worst[me] = Math.max(ctx.worst[me], after[them] - after[me]); ctx.worst[them] = Math.max(ctx.worst[them], after[me] - after[them]);
    return fill(call + spd + ctxt + tag, v);
  }

  function event(ctx, e) {
    ctx.lastT = e.t;
    const v = { t: tn(ctx, e.side), o: tn(ctx, e.side === 'A' ? 'B' : 'A') };
    switch (e.type) {
      case 'goal': return goalLine(ctx, e);
      case 'save': {
        const n = (ctx.saves[e.saver] = (ctx.saves[e.saver] || 0) + 1);
        Object.assign(v, { k: e.saver, sh: e.shooter, n });
        let s = e.epic ? pick(ctx, ['WHAT A SAVE! {k} robs {sh}!', 'EPIC SAVE from {k} - {sh} can\'t believe it!', '{k} with a huge save to deny {sh}!'])
          : pick(ctx, ['{k} saves from {sh}.', '{sh} shoots - {k} is there.', 'Good stop by {k} on {sh}\'s shot.', '{sh} tests the keeper, {k} keeps it out.']);
        if (n === 3) s += ' That\'s three saves for {k} already.';
        else if (n >= 4) s += ' {n} saves now - {k} is keeping them in it.';
        return fill(s, v);
      }
      case 'miss': {
        Object.assign(v, { sh: e.shooter });
        return fill(e.blocked ? pick(ctx, ['{sh} is on target, but it\'s blocked and cleared.', 'Shot from {sh} - charged down!', '{sh} lets fly, and it\'s blocked.'])
          : pick(ctx, ['{sh} ({t}) fires wide.', '{sh} snatches at it - just wide.', 'Off target from {sh}.']), v);
      }
      case 'demo': {
        const n = (ctx.demos[e.who] = (ctx.demos[e.who] || 0) + 1);
        Object.assign(v, { w: e.who, x: e.victim });
        let s = pick(ctx, ['{w} demolishes {x}!', 'BOOM - {w} takes out {x}!', '{x} is sent to the respawn by {w}.']);
        if ((ctx.goals[e.victim] || 0) >= 2) s += ' Taking out their danger man.';
        else if (n === 3) s += ' {w}\'s third demo of the game!';
        return fill(s, v);
      }
    }
    return '';
  }

  /** A colour line for a quiet moment (null when nothing worth saying). Call it when the last line is a few seconds old. */
  function color(ctx, t, pitch) {
    const lead = ctx.score[0] - ctx.score[1], ld = lead > 0 ? 'A' : 'B', v = { a: ctx.A.name, b: ctx.B.name, l: tn(ctx, ld), r: tn(ctx, ld === 'A' ? 'B' : 'A'), s: `${ctx.score[0]}–${ctx.score[1]}` };
    const say = (key, list) => { if (ctx.said[key]) return null; ctx.said[key] = true; ctx.lastT = t; return fill(pick(ctx, list), v); };
    // the clock
    if (t >= 240 && t < 246) { const x = lead === 0 ? say('m1', ['One minute to go, and it\'s all square at {s}.', 'Sixty seconds left - {s}, anyone\'s game.']) : Math.abs(lead) === 1 ? say('m1', ['A minute left: {l} lead by one, {r} need a goal.', 'One minute on the clock - {r} are running out of time.']) : say('m1', ['A minute to go, and {l} are cruising at {s}.']); if (x) return x; }
    if (t >= 270 && t < 276 && Math.abs(lead) <= 1) { const x = lead === 0 ? say('s30', ['Thirty seconds! Who wants it?', 'Half a minute left, still level.']) : say('s30', ['Thirty seconds - {r} throwing everything forward!', 'Half a minute for {r} to find an equaliser.']); if (x) return x; }
    if (t >= 150 && t < 158) { const x = lead === 0 ? say('half', ['Halfway through, and nothing to separate them.', 'Two and a half minutes gone - still {s}.']) : say('half', ['Halfway: {l} lead {s}.', 'Two and a half minutes played, {l} in front.']); if (x) return x; }
    if (t > 300 && t < 360) { const x = say('ot1', ['Still overtime - one mistake will decide this.', 'Overtime goes on. Nerves everywhere.']); if (x) return x; }
    // the play: who is pinned back, and for how long
    const b = pitch && pitch.ball; if (!b) return null;
    const zone = b.x > L * 0.45 ? 'A' : b.x < -L * 0.45 ? 'B' : null; // A: A attacking in B's end
    if (zone !== ctx.zone) { ctx.zone = zone; ctx.zoneSince = t; }
    const held = t - ctx.zoneSince;
    if (zone && held > 4) {
      const at = tn(ctx, zone), df = tn(ctx, zone === 'A' ? 'B' : 'A'); v.at = at; v.df = df;
      ctx.lastT = t; ctx.zoneSince = t; // (the next pressure line comes only after a while longer)
      return fill(pick(ctx, ['{at} keeping {df} pinned in their own end.', 'Sustained pressure from {at}.', '{df} can\'t get out - {at} are camped in their half.', '{at} on the attack, {df} scrambling.']), v);
    }
    if (Math.abs(b.x) < 1200 && (b.z || 0) > 500) { ctx.lastT = t; return fill(pick(ctx, ['Up in the air in midfield - who goes for it?', 'High ball in the middle, both teams waiting on it.']), v); }
    if (Math.abs(b.x) < 1500 && ctx.colorN++ % 3 === 0) { ctx.lastT = t; return fill(pick(ctx, ['Back and forth in midfield.', 'Neither side can take control here.', 'Possession changing hands in the middle.', lead === 0 ? 'Still {s}. Who blinks first?' : '{l} {s} up, and in no hurry.']), v); }
    return null;
  }

  /** The line as play restarts after a goal (or overtime). */
  function kickoff(ctx, t) {
    ctx.lastT = t; ctx.zone = null;
    const v = { s: `${ctx.score[0]}–${ctx.score[1]}` };
    if (t > 300) return fill(pick(ctx, ['Overtime is underway. Next goal wins it.', 'Here we go in overtime - next goal takes it.']), v);
    return fill(pick(ctx, ['Back underway, {s}.', 'Kickoff, and we go again at {s}.', 'Play restarts - {s}.']), v);
  }

  global.RLComm = { start, event, color, kickoff, quiet: (ctx, t) => t - ctx.lastT };
})(typeof window !== 'undefined' ? window : globalThis);
