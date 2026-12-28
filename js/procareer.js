/* Player career: create your own pro and play a whole career as one player.
   Runs on top of the neutral-viewer career (every club is AI-run): you control your player's training, contract
   and transfers; the clubs pick the line-ups. Attached by js/career.js with RLPro.attach(core). */
(function (global) {
  'use strict';
  let K = null;
  const C = () => K.C;
  const esc = (s) => K.esc(s);
  const ic = (n) => global.RLIcon(n);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ri = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const PR = () => (C() && C().pro && !C().pro.retired ? C().pro : null);
  const me = () => C().players[C().pro.pid];

  const ATTRS = [['shooting', 'Shooting'], ['passing', 'Passing'], ['defending', 'Defending'], ['mechanics', 'Mechanics'], ['sense', 'Game sense'], ['boost', 'Speed & boost']];
  const TO_CAT = { shooting: 'sho', passing: 'pas', defending: 'def', mechanics: 'mec', sense: 'sen', boost: 'spd' }; // the groups of js/stats.js
  const POS = {
    striker: { name: 'Striker', blurb: 'First man in, finishes the chances. Strong shooting and mechanics.', plus: ['shooting', 'mechanics'] },
    playmaker: { name: 'Playmaker', blurb: 'Reads the play and sets up goals. Strong passing and game sense.', plus: ['passing', 'sense'] },
    anchor: { name: 'Anchor', blurb: 'Last man back, wins the boost war. Strong defending and boost control.', plus: ['defending', 'boost'] },
  };
  const INTENSITY = { light: ['Light', 0.65, 'Slower growth, better morale'], normal: ['Normal', 1, 'Balanced'], intense: ['Intense', 1.4, 'Faster growth, risk of fatigue'] };
  const MIGRATE = { EU: ['MENA', 'NA'], MENA: ['EU'], NA: ['EU'], SAM: ['NA', 'EU'], OCE: ['NA', 'EU'], APAC: ['OCE', 'MENA'], SSA: ['EU', 'MENA'] };
  const BIG = { major: 1, worlds: 1, ewc: 1, kickoff: 1 };

  const mean = (a) => ATTRS.reduce((s, [k]) => s + a[k], 0) / ATTRS.length;
  /** Rating = the average of the six attributes, never above the potential. */
  function syncRating() {
    const pr = C().pro, p = me();
    let m = mean(pr.attrs);
    if (m > p.pot) { const d = m - p.pot; ATTRS.forEach(([k]) => (pr.attrs[k] -= d)); m = p.pot; }
    ATTRS.forEach(([k]) => (pr.attrs[k] = clamp(pr.attrs[k], 40, 99.4)));
    p.rating = Math.round(mean(pr.attrs)); p.ps = pr.pos; p.cat = {}; ATTRS.forEach(([k]) => (p.cat[TO_CAT[k]] = Math.round(pr.attrs[k] * 10) / 10));
  }
  const social = () => (K.X() && K.X().social ? K.X().social : null);
  const teamName = (cid) => (C().teams[cid] ? C().teams[cid].name : 'Free agent');

  /* ---------------- creation ---------------- */
  function create(o) {
    const c = C(), pos = POS[o.pos] ? o.pos : 'striker';
    const base = 68;
    const attrs = {};
    ATTRS.forEach(([k]) => (attrs[k] = base - 2.4 + Math.random() * 1.6));
    POS[pos].plus.forEach((k) => (attrs[k] += 6));
    const shift = base + 0.3 - mean(attrs); ATTRS.forEach(([k]) => (attrs[k] += shift));
    const pid = K.addPlayer({ name: o.name, country: o.country, flag: global.RL_DATA.flagFor(o.country) || '', region: o.region, age: 17, ageKnown: true, rating: base, pot: ri(90, 96), curve: 'normal', contract: 0, pro: true });
    c.pro = { pid, pos, attrs, focus: POS[pos].plus[0], intensity: 'normal', fame: 0, morale: 70, earnings: 0, log: [], offers: [], offersKey: '', seasons: [], trophies: [], start: c.season, total: { gp: 0, g: 0, a: 0, sv: 0, score: 0, ev: 0 } };
    c.vreg = o.region;
    syncRating();
    firstOffers();
    K.news('career', `<b>${esc(o.name)}</b>, 17, from ${esc(o.country)} turns pro. Three ${esc(K.api().regions[o.region])} clubs want to sign the ${esc(POS[pos].name.toLowerCase())}.`);
    const S = social(); if (S) S.post(S.itkAcct(), `Hearing three clubs are chasing 17-year-old ${esc(o.name)} ${c.pro && me().flag ? me().flag : ''}. One to watch. 👀`, { kind: 'transfer' });
    K.save();
  }

  /* ---------------- line-ups and offers ---------------- */
  /** The club picks its best three as starters (your form counts a little). */
  function lineup(cid) {
    const t = C().teams[cid]; if (!t) return;
    const pr = C().pro;
    const val = (id) => { const p = C().players[id]; if (!p) return 0; return p.rating + (p.pro ? 0.5 + clamp((avgGrade(3) - 6.5) * 0.8, -1.5, 1.5) + (pr && pr.promise === C().season ? 100 : 0) : 0); };
    t.roster.sort((a, b) => val(b) - val(a));
    if (pr) pr.role = t.roster.indexOf(pr.pid) < 3 ? 'starter' : 'sub';
  }
  function avgGrade(n) {
    const L = (C().pro.log || []).filter((x) => x.gp > 0).slice(0, n);
    return L.length ? L.reduce((s, x) => s + x.grade, 0) / L.length : 6.5;
  }
  const roleIn = (cid) => {
    const t = C().teams[cid], p = me();
    const others = t.roster.filter((id) => id !== p.id).map((id) => C().players[id]).filter(Boolean).sort((a, b) => b.rating - a.rating);
    const kept = others.length >= 4 ? others.slice(0, 3) : others;
    return kept.filter((q) => q.rating > p.rating + 0.5).length < 3 ? 'Starter' : 'Substitute';
  };
  function offerFor(cid, starterOnly, promise) {
    const p = me(), role = promise ? 'Starter' : roleIn(cid);
    if (starterOnly && role !== 'Starter') return null;
    const sal = Math.round((K.salaryFor(p.rating) * rnd(1, 1.3) * (role === 'Starter' ? 1 : 0.8)) / 1000) * 1000;
    const fee = p.team && p.contract > 0 ? Math.round((K.valueFor(p) * rnd(0.95, 1.15)) / 1000) * 1000 : 0;
    return { cid, salary: sal, years: ri(1, 3), fee, role };
  }
  /** Your first contract: three mid-table clubs of your region that regularly reach the Opens, each promising a starting spot. */
  function firstOffers() {
    const c = C(), pr = c.pro;
    const ids = Object.keys(c.teams).filter((id) => c.teams[id].region === c.vreg && c.teams[id].roster.length >= 3).sort((a, b) => K.ovr(b) - K.ovr(a));
    const band = ids.length >= 60 ? ids.slice(7, 20) : ids.slice(3, 10);
    pr.offers = band.sort(() => Math.random() - 0.5).slice(0, 3).sort((a, b) => K.ovr(b) - K.ovr(a)).map((id) => Object.assign(offerFor(id, false, true), { salary: K.salaryFor(me().rating) + ri(0, 3) * 1000 }));
    pr.offersKey = c.season + '|' + c.step;
  }
  /** Offers at each transfer window (and always three when you are a free agent). */
  function genOffers(force) {
    const c = C(), pr = c.pro, p = me();
    const key = c.season + '|' + c.step;
    if (!force && pr.offersKey === key) return;
    pr.offersKey = key;
    pr.offers = (pr.offers || []).filter((o) => o.renewal);
    const free = !p.team;
    const home = p.team ? c.teams[p.team].region : c.vreg;
    const regs = [home].concat(p.rating >= 84 ? MIGRATE[home] || [] : []);
    const curO = p.team ? K.ovr(p.team) : 0;
    const form = avgGrade(4);
    let pool = Object.keys(c.teams).filter((id) => id !== p.team && regs.includes(c.teams[id].region) && c.teams[id].roster.length >= 3)
      .map((id) => ({ id, o: K.ovr(id), role: roleIn(id) }))
      .filter((x) => (free ? true : x.o >= curO - 1) && (x.role === 'Starter' || p.rating >= 84 || p.pot - p.rating >= 10));
    let n;
    if (free) {
      // a free agent always has options: the strongest clubs where you would start
      const st = pool.filter((x) => x.role === 'Starter').sort((a, b) => b.o - a.o);
      pool = st.slice(0, 6).sort(() => Math.random() - 0.5).slice(0, 3);
      if (pool.length < 3) pool = pool.concat(Object.keys(c.teams).filter((id) => c.teams[id].region === home && !pool.some((x) => x.id === id) && id !== p.team).map((id) => ({ id, o: K.ovr(id) })).sort((a, b) => a.o - b.o).slice(0, 3 - pool.length));
      n = 3;
    } else {
      const chance = clamp(0.18 + pr.fame / 400 + (form - 6.5) * 0.18 + (pr.listed ? 0.45 : 0) + (pr.role === 'sub' ? 0.25 : 0), 0.05, 0.95);
      pool = pool.sort((a, b) => b.o - a.o + rnd(-4, 4)).filter(() => Math.random() < chance).slice(0, 3);
      n = pool.length;
    }
    pool.slice(0, n).forEach((x) => { const o = offerFor(x.id); if (o) pr.offers.push(o); });
    if (!free && pr.offers.some((o) => !o.renewal)) K.news('transfer', `${pr.offers.filter((o) => !o.renewal).length === 1 ? 'A club has' : pr.offers.filter((o) => !o.renewal).length + ' clubs have'} made an offer for <b>${esc(p.name)}</b>. Check the Player tab.`, { pid: p.id });
  }
  function accept(i) {
    const c = C(), pr = c.pro, p = me(), o = pr.offers[i];
    if (!o) return;
    if (o.renewal) {
      p.contract = o.years; p.salary = o.salary; pr.expiring = false;
      pr.offers.splice(i, 1);
      K.news('transfer', `<b>${esc(p.name)}</b> signs a new ${o.years}-season deal with ${esc(teamName(p.team))} (${K.money(o.salary)}/yr).`, { pid: p.id });
    } else {
      const from = p.team, t = c.teams[o.cid];
      if (from && o.fee) { t.budget -= o.fee; c.teams[from].budget += o.fee; K.recordDeal(p, from, o.cid, o.fee); }
      if (t.roster.length >= 4) {
        const out = t.roster.map((id) => c.players[id]).filter((q) => q && !q.pro).sort((a, b) => a.rating - b.rating)[0];
        if (out) { K.removeFromTeam(out.id); c.fa.push(out.id); }
      }
      K.joinTeam(p.id, o.cid, o.salary, o.years);
      if (from) K.aiFill(from);
      if (from && c.teams[from] && c.teams[from].region !== t.region) pr.abroad = true;
      c.vreg = t.region;
      pr.promise = o.role === 'Starter' ? c.season : null;
      pr.offers = []; pr.listed = false; pr.expiring = false; pr.morale = clamp(pr.morale + 10, 0, 100);
      pr.moves = (pr.moves || []).concat({ season: c.season, from: from ? teamName(from) : null, to: t.name, fee: o.fee });
      K.news('transfer', `${from ? '' : '✍️ '}<b>${esc(p.name)}</b> joins <b>${esc(t.name)}</b>${from ? ` from ${esc(teamName(from))}${o.fee ? ' for ' + K.money(o.fee) : ''}` : ''} on a ${o.years}-season deal (${K.money(o.salary)}/yr).`, { pid: p.id, to: o.cid, from, fee: o.fee });
      const S = social();
      if (S) { S.post(S.clubAcct(o.cid), `Welcome, ${esc(p.name)} ${p.flag || ''}! ✍️ ${o.role === 'Starter' ? 'Straight into the starting three.' : 'A big future here.'}`, { kind: 'transfer', big: o.fee > 100000 }); S.post(S.playerAcct(p), pick(['New chapter. Let\'s get to work. 🖤', 'Proud to sign here. Can\'t wait to play. 🙏', 'Dream move. Thank you for believing in me.']), { kind: 'fan' }); }
    }
    lineup(p.team);
    if (!goalsNow() && C().step > 0) makeGoals();
    checkAch();
    K.bump(); K.save();
  }

  /* ---------------- events ---------------- */
  /** Match grade: your score per game against the event's average (10 = best on the server), plus a bonus for a deep run. */
  function gradeOf(s, placeBonus, T) {
    if (!s || !s.gp) return null;
    const spg = s.score / s.gp;
    const all = Object.values((T && T.stats) || {}).filter((x) => x && x.gp);
    const avg = all.length ? all.reduce((a, x) => a + x.score / x.gp, 0) / all.length : 400;
    return Math.round(clamp(6.6 + (spg / avg - 1) * 7 + placeBonus, 3, 10) * 10) / 10;
  }
  /** Growth after an event: games played, performance, age, training intensity and how far from your ceiling. */
  function grow(gp, grade, dnq) {
    const pr = C().pro, p = me();
    const age = p.age <= 19 ? 1.25 : p.age <= 22 ? 1 : p.age <= 25 ? 0.6 : p.age <= 28 ? 0.3 : 0.1;
    const room = clamp((p.pot - mean(pr.attrs)) / 10, 0.1, 1);
    const play = gp ? 0.45 + Math.min(gp, 14) * 0.03 + ((grade || 6.5) - 6.5) * 0.18 : dnq ? 0.3 : 0.22;
    let g = Math.max(0.05, play) * age * room * INTENSITY[pr.intensity || 'normal'][1] * 0.6;
    if (pr.morale < 40) g *= 0.7;
    const m0 = mean(pr.attrs);
    ATTRS.forEach(([k]) => (pr.attrs[k] += k === pr.focus ? g * 2 * (pr.attrs[k] - m0 > 7 ? 0.35 : 1) : g * 0.75)); // a focus pays off, with diminishing returns once it stands out
    if (pr.intensity === 'intense' && Math.random() < 0.18) { pr.morale = clamp(pr.morale - 6, 0, 100); pr.tired = true; } else pr.tired = false;
    if (pr.intensity === 'light') pr.morale = clamp(pr.morale + 2, 0, 100);
    const old = p.rating; syncRating();
    if (p.rating > old) K.news('career', `📈 <b>${esc(p.name)}</b> improves to <b>${p.rating}</b> OVR.`, { pid: p.id });
  }
  function record(entry, st, champ) {
    const pr = C().pro, p = me();
    pr.log.unshift(entry); pr.log = pr.log.slice(0, 120);
    ['gp', 'g', 'a', 'sv', 'score'].forEach((k) => (pr.total[k] += entry[k] || 0));
    pr.total.ev++;
    const big = BIG[st.type] ? 2 : 1;
    if (entry.gp) pr.fame = clamp(pr.fame + Math.max(0.5, (entry.grade - 6.3) * 3 + 2) * big, 0, 1000);
    if (champ) { pr.trophies.push({ season: C().season, title: entry.title }); pr.fame = clamp(pr.fame + (st.type === 'worlds' ? 60 : big === 2 ? 25 : 8), 0, 1000); }
    pr.morale = clamp(pr.morale + (entry.gp ? (champ ? 10 : entry.grade >= 7.5 ? 4 : entry.grade < 5.5 ? -4 : 1) : -7), 0, 100);
  }
  function posts(entry, champ, st) {
    const S = social(), p = me(); if (!S) return;
    if (champ && entry.gp) S.post(S.playerAcct(p), pick([`WE DID IT 🏆 ${esc(entry.title)}`, 'Champions. Still can\'t believe it. 🏆', 'Dreamed of this since I was a kid. 🏆❤️']), { kind: 'fan', big: BIG[st.type] });
    else if (entry.gp && entry.grade >= 8.3) S.post(S.statsAcct(), `${esc(p.name)} at the ${esc(st.name)}: ${entry.g} goals, ${entry.a} assists, ${entry.sv} saves in ${entry.gp} games. Match grade ${entry.grade.toFixed(1)}. 📊`, { kind: 'press' });
    else if (entry.gp && entry.grade < 5.2 && Math.random() < 0.6) S.post(S.fanAcct(), pick([`${esc(p.name)} looked lost out there tbh`, `rough event for ${esc(p.name)}. still young though`]), { kind: 'fan' });
    else if (!entry.gp && Math.random() < 0.5) S.post(S.fanAcct(), `why is ${esc(p.name)} on the bench?? play the kid 😤`, { kind: 'fan' });
  }
  /** A 3v3 event finished (from applyEvent): your stats, grade, growth, prize share. */
  function onEvent(T, st, region, title, list, prize) {
    const pr = PR(); if (!pr) return;
    const p = me(); if (!p.team || !T.teams.includes(p.team)) return;
    const row = list.find((x) => x.id === p.team);
    const s = Object.values(T.stats || {}).find((x) => x && x.name === p.name && x.team === p.team);
    const champ = T.champion === p.team;
    const place = row ? row.place : 99;
    const grade = gradeOf(s, champ ? 0.6 : place <= 4 ? 0.3 : place >= 13 ? -0.3 : 0, T);
    const share = Math.round(((prize || 0) * 0.8) / 3);
    pr.earnings += share;
    const entry = { season: C().season, key: st.key, short: st.short, title, team: teamName(p.team), place, label: row ? K.placeLabel(place, list) : '—', gp: s ? s.gp : 0, g: s ? s.g : 0, a: s ? s.a : 0, sv: s ? s.sv : 0, score: s ? s.score : 0, grade: grade || 0, prize: share };
    record(entry, st, champ);
    grow(entry.gp, grade);
    posts(entry, champ, st);
    if (BIG[st.type]) settleMedia(st, place, champ);
    payBonus(entry, champ);
    checkAch();
    if (entry.gp && grade >= 8.5) K.news('result', `⭐ <b>${esc(p.name)}</b> is the standout at the ${esc(title)}: grade ${grade.toFixed(1)}, ${entry.g} goals.`, { pid: p.id });
    else if (!entry.gp) K.news('career', `<b>${esc(p.name)}</b> spent the ${esc(title)} on the bench.`, { pid: p.id });
  }
  /** 1v1 / 2v2: you are in if one of the entrants contains your player. */
  function onSide(T, st, region, title, list) {
    const pr = PR(); if (!pr) return;
    const ent = T.teams.find((id) => typeof id === 'string' && id.slice(5).split('.').includes(pr.pid));
    if (!ent) return;
    const row = list.find((x) => x.id === ent), champ = T.champion === ent;
    const entry = { season: C().season, key: st.key, short: st.short, title, team: (st.mode === 1 ? '1v1' : '2v2'), place: row ? row.place : 99, label: row ? K.placeLabel(row.place, list) : '—', gp: 0, g: 0, a: 0, sv: 0, score: 0, grade: 0, side: st.mode };
    pr.log.unshift(entry);
    if (champ) { pr.trophies.push({ season: C().season, title }); pr.fame = clamp(pr.fame + (st.type === 'sidew' ? 30 : 10), 0, 1000); K.news('trophy', `🏆 <b>${esc(me().name)}</b> wins the ${esc(title)}!`, { pid: pr.pid }); }
    else pr.fame = clamp(pr.fame + 2, 0, 1000);
    payBonus(entry, champ); checkAch();
  }
  /** National-team events: called up when you are one of your country's three best players. */
  function onNation(T, st, title, list) {
    const pr = PR(); if (!pr) return;
    const p = me(), id = 'c:~n:' + p.country;
    if (!T.teams.includes(id) || !K.nationPlayers(p.country).slice(0, 3).some((q) => q.id === p.id)) return;
    const row = list.find((x) => x.id === id), champ = T.champion === id;
    const s = Object.values(T.stats || {}).find((x) => x && x.name === p.name);
    const grade = gradeOf(s, champ ? 0.6 : 0, T);
    const entry = { season: C().season, key: st.key, short: st.short, title, team: (p.flag ? p.flag + ' ' : '') + p.country, place: row ? row.place : 99, label: row ? K.placeLabel(row.place, list) : '—', gp: s ? s.gp : 0, g: s ? s.g : 0, a: s ? s.a : 0, sv: s ? s.sv : 0, score: s ? s.score : 0, grade: grade || 0, nation: true };
    pr.caps = (pr.caps || 0) + 1;
    record(entry, st, champ);
    if (champ) K.news('trophy', `🏆 <b>${esc(p.name)}</b> is a national champion with ${esc(p.country)}!`, { pid: p.id });
    payBonus(entry, champ); checkAch();
  }

  /* ---------------- windows, seasons, contracts ---------------- */
  const EVENT_TYPES = { open: 1, kickoff: 1, major: 1, ewc: 1, worlds: 1 };
  function onStep() {
    const pr = PR(); if (!pr) return;
    // the event just played without your club: you train, more slowly than in competition
    const prev = K.SCHEDULE[C().step - 1];
    if (prev && EVENT_TYPES[prev.type] && me().team && !pr.log.some((x) => x.season === C().season && x.key === prev.key && !x.nation && !x.side)) {
      pr.log.unshift({ season: C().season, key: prev.key, short: prev.short, title: prev.name, team: teamName(me().team), place: 99, label: 'DNQ', gp: 0, g: 0, a: 0, sv: 0, score: 0, grade: 0, dnq: true });
      grow(0, null, true);
    }
    if (K.step().type === 'window') { genOffers(false); sponsorOffers(); }
  }
  function afterWindow() { const pr = PR(); if (pr && me().team) { lineup(me().team); if (!goalsNow()) makeGoals(); } }
  /** Called after season development: ageing changes the rating, spread over the attributes. */
  function afterDev() {
    const pr = PR(); if (!pr) return;
    const p = me(), d = p.rating - Math.round(mean(pr.attrs));
    const k = d > 0 ? 0.4 : 1; // young players mostly grow through events and training
    ATTRS.forEach(([a]) => (pr.attrs[a] += d * k));
    syncRating();
  }
  function onReview() {
    const pr = PR(); if (!pr) return;
    const p = me(), L = pr.log.filter((x) => x.season === C().season);
    const played = L.filter((x) => x.gp);
    pr.earnings += p.team ? p.salary : 0;
    sponsorSeason();
    const goals = settleGoals();
    pr.seasons.unshift({ goals, season: C().season, team: teamName(p.team), age: p.age, rating: p.rating, gp: L.reduce((s, x) => s + x.gp, 0), g: L.reduce((s, x) => s + x.g, 0), a: L.reduce((s, x) => s + x.a, 0), sv: L.reduce((s, x) => s + x.sv, 0), grade: played.length ? Math.round((played.reduce((s, x) => s + x.grade, 0) / played.length) * 10) / 10 : 0, trophies: pr.trophies.filter((t) => t.season === C().season).length });
    checkAch();
  }
  /** Your contract ran out (season review): your club may offer a new one. */
  function onExpire() {
    const pr = PR(); if (!pr) return;
    const p = me(); pr.expiring = true; p.contract = 0;
    const t = C().teams[p.team];
    const want = t && (pr.role === 'starter' || p.pot - p.rating >= 8);
    pr.offers = (pr.offers || []).filter((o) => !o.renewal);
    if (want) pr.offers.unshift({ cid: p.team, renewal: true, salary: Math.round((K.salaryFor(p.rating) * rnd(1.02, 1.2)) / 1000) * 1000, years: ri(1, 3), fee: 0, role: roleIn(p.team) });
    K.news('transfer', `<b>${esc(p.name)}</b>'s contract with ${esc(teamName(p.team))} has run out. ${want ? 'The club has offered a new deal.' : 'The club will not offer a new deal: he leaves when the new season starts.'}`, { pid: p.id });
  }
  function onNewSeason() {
    const pr = PR(); if (!pr) return;
    const p = me();
    if (pr.expiring && p.team) {
      const old = teamName(p.team), tm = p.team;
      K.removeFromTeam(p.id); K.aiFill(tm);
      pr.expiring = false;
      K.news('transfer', `<b>${esc(p.name)}</b> leaves ${esc(old)} as a free agent.`, { pid: p.id });
    }
    pr.offers = (pr.offers || []).filter((o) => !o.renewal);
    genOffers(true);
    if (p.team) lineup(p.team);
    if (pr.sponsor && pr.sponsor.until < C().season && !pr.sponsor.ended) { pr.sponsor.ended = true; K.news('career', `<b>${esc(p.name)}</b>'s deal with ${esc(pr.sponsor.name)} has ended (${K.money(pr.sponsor.earned)} earned).`, { pid: pr.pid }); }
    sponsorOffers();
  }
  const needsClub = () => !!(PR() && !me().team);
  function retire() {
    const c = C(), pr = c.pro, p = me();
    pr.retired = { season: c.season, age: p.age, rating: p.rating, team: teamName(p.team) };
    if (p.team) { const tm = p.team; K.removeFromTeam(p.id); K.aiFill(tm); }
    p.retiredPro = true;
    K.news('career', `<b>${esc(p.name)}</b> retires at ${p.age} after ${c.season - pr.start + 1} seasons, ${pr.trophies.length} trophies and ${pr.total.g} goals. The career continues as a neutral viewer.`, { pid: p.id });
    const S = social(); if (S) S.post(S.playerAcct(p), 'It\'s time. Thank you to every teammate, coach and fan. This game gave me everything. ❤️', { kind: 'fan', big: true });
    K.bump(); K.save();
  }

  /* ---------------- season goals ---------------- */
  const seasonLog = () => C().pro.log.filter((x) => x.season === C().season);
  const sumL = (L, k) => L.reduce((s, x) => s + (x[k] || 0), 0);
  const GOALS = {
    games: { t: (n) => `Play ${n} games`, v: (L) => sumL(L.filter((x) => !x.nation), 'gp') },
    goals: { t: (n) => `Score ${n} goals`, v: (L) => sumL(L, 'g') },
    assists: { t: (n) => `Make ${n} assists`, v: (L) => sumL(L, 'a') },
    saves: { t: (n) => `Make ${n} saves`, v: (L) => sumL(L, 'sv') },
    grade: { t: (n) => `Average a ${(n / 10).toFixed(1)} grade (3+ events)`, v: (L) => { const P = L.filter((x) => x.gp && !x.nation); return P.length >= 3 ? Math.round((P.reduce((s, x) => s + x.grade, 0) / P.length) * 10) : 0; }, fmt: (v) => (v ? (v / 10).toFixed(1) : '—') },
    top4: { t: () => 'Reach the top 4 at an event', v: (L) => L.filter((x) => !x.side && !x.dnq && !x.nation && x.place <= 4).length },
    big: { t: () => 'Play at the Kick-Off, a Major, the EWC or Worlds', v: (L) => L.filter((x) => BIG_KEYS.test(x.key) && x.gp).length },
    trophy: { t: () => 'Win an event', v: () => C().pro.trophies.filter((x) => x.season === C().season).length },
  };
  const BIG_KEYS = /^(ko|m1|m2|ewc|w)$/;
  function makeGoals() {
    const pr = C().pro, p = me();
    if (!p.team) return;
    const ids = Object.keys(C().teams).filter((id) => C().teams[id].region === C().teams[p.team].region).sort((a, b) => K.ovr(b) - K.ovr(a));
    const rank = ids.indexOf(p.team) + 1;
    const sub = pr.role === 'sub';
    const stat = { striker: ['goals', 0.45], playmaker: ['assists', 0.38], anchor: ['saves', 1.5] }[pr.pos];
    const games = sub ? 12 : rank <= 8 ? 80 : rank <= 16 ? 55 : rank <= 30 ? 32 : 18;
    const list = [{ k: 'games', n: games }, { k: stat[0], n: Math.max(5, Math.round((sub ? 15 : games) * stat[1] / 5) * 5) }];
    list.push(sub ? { k: 'grade', n: 65 } : rank <= 4 ? { k: 'trophy', n: 1 } : rank <= 12 ? { k: 'top4', n: 1 } : { k: 'grade', n: 68 });
    pr.goals = { season: C().season, list };
  }
  const goalsNow = () => { const pr = C().pro; return pr.goals && pr.goals.season === C().season ? pr.goals.list : null; };
  function goalState(g) { const d = GOALS[g.k], v = d.v(seasonLog()); return { t: d.t(g.n), v, n: g.n, ok: v >= g.n, pct: clamp(v / g.n, 0, 1), fmt: d.fmt || String }; }
  function settleGoals() {
    const pr = C().pro, L = goalsNow(); if (!L) return '—';
    const ok = L.filter((g) => goalState(g).ok).length;
    pr.fame = clamp(pr.fame + ok * 6, 0, 1000); pr.morale = clamp(pr.morale + (ok === 3 ? 10 : ok ? ok * 3 : -6), 0, 100);
    K.news('career', `Season goals for <b>${esc(me().name)}</b>: ${ok} of ${L.length} met.${ok === L.length ? ' A perfect season.' : ''}`, { pid: pr.pid });
    return ok + '/' + L.length;
  }

  /* ---------------- achievements ---------------- */
  const ACH = [
    ['debut', 'Debut', 'Play your first pro game', (pr) => pr.total.gp >= 1],
    ['goal1', 'Off the mark', 'Score your first goal', (pr) => pr.total.g >= 1],
    ['g100', 'Century', 'Score 100 goals', (pr) => pr.total.g >= 100],
    ['g500', 'Goal machine', 'Score 500 goals', (pr) => pr.total.g >= 500],
    ['a100', 'Provider', 'Make 100 assists', (pr) => pr.total.a >= 100],
    ['sv250', 'The wall', 'Make 250 saves', (pr) => pr.total.sv >= 250],
    ['grade9', 'Masterclass', 'Earn a 9.0 grade at an event', (pr) => pr.log.some((x) => x.grade >= 9)],
    ['title', 'Silverware', 'Win your first trophy', (pr) => pr.trophies.length >= 1],
    ['major', 'Major champion', 'Win a Major', (pr) => pr.trophies.some((x) => /Major/.test(x.title))],
    ['worlds', 'World champion', 'Win the World Championship', (pr) => pr.trophies.some((x) => /World Championship/.test(x.title) && !/1v1|2v2/.test(x.title))],
    ['cap', 'International', 'Play for your country', (pr) => (pr.caps || 0) >= 1],
    ['nation', 'National hero', 'Win a national-team event', (pr) => pr.trophies.some((x) => /Nations Cup|FIFAe/.test(x.title))],
    ['ovr80', 'Rising star', 'Reach 80 OVR', () => me().rating >= 80],
    ['ovr90', 'World class', 'Reach 90 OVR', () => me().rating >= 90],
    ['abroad', 'Passport', 'Join a club in another region', (pr) => !!pr.abroad],
    ['goals3', 'Perfect season', 'Meet all three season goals', (pr) => pr.seasons.some((s) => s.goals === '3/3')],
    ['vet', 'Veteran', 'Play five seasons', (pr) => pr.seasons.length >= 5],
    ['million', 'Millionaire', 'Earn $1M', (pr) => pr.earnings >= 1e6],
    ['star', 'Superstar', 'Reach a million followers', (pr) => pr.fame >= 330],
    ['sponsor', 'Brand ambassador', 'Sign a sponsorship deal', (pr) => !!pr.sponsored],
  ];
  function checkAch() {
    const pr = C().pro; pr.ach = pr.ach || {};
    const got = ACH.filter(([k, , , f]) => !pr.ach[k] && f(pr));
    got.forEach(([k, n, d]) => { pr.ach[k] = C().season; K.news('career', `Achievement unlocked: <b>${esc(n)}</b> · ${esc(d)}.`, { pid: pr.pid }); });
    if (got.length && K.api().state.view === 'career') K.api().toast(got.length === 1 ? `Achievement unlocked: ${got[0][1]}` : `${got.length} achievements unlocked`);
  }

  /* ---------------- media day ---------------- */
  const TONES = {
    confident: { l: 'Confident', q: (ev) => `"We're here to win the ${ev}. Nothing less."` },
    humble: { l: 'Humble', q: () => '"One series at a time. We respect every team here."' },
    bold: { l: 'Bold', q: (ev, rival) => `"${rival} should be worried. This ${ev} is ours."` },
  };
  const mediaKey = (st) => C().season + '|' + st.key;
  function mediaOpen() {
    const pr = PR(); if (!pr || !me().team) return null;
    const st = K.step(); if (!BIG[st.type]) return null;
    pr.media = pr.media || {};
    if (pr.media[mediaKey(st)]) return null;
    let field = []; try { field = K.eventCfg(st).cfg.teams; } catch (e) { return null; }
    return field.includes(me().team) ? { st, rival: field.filter((id) => id !== me().team).sort((a, b) => K.ovr(b) - K.ovr(a))[0] } : null;
  }
  function mediaHTML() {
    const m = mediaOpen(); if (!m) return '';
    const ev = m.st.name, rival = teamName(m.rival);
    const qs = [`Can ${teamName(me().team)} win the ${ev}?`, `${rival} are the favourites. What does your team have to say?`, `How do you rate your chances at the ${ev}?`];
    const q = qs[(C().season + m.st.key.length) % qs.length];
    return `<div class="pro-media"><div class="tile-kicker">Media day · ${esc(ev)}</div><p>A reporter asks: <b>${esc(q)}</b></p><div class="pro-media-a">${Object.entries(TONES).map(([k, o]) => `<button class="btn sm" data-action="pro-media" data-v="${k}"><b>${o.l}</b><small>${esc(o.q(ev, rival))}</small></button>`).join('')}</div><small class="muted">Confident and bold answers win fans when you deliver, and cost you when you don't.</small></div>`;
  }
  function answerMedia(tone) {
    const m = mediaOpen(); if (!m) return;
    const pr = C().pro, p = me(), ev = m.st.name, rival = teamName(m.rival);
    pr.media[mediaKey(m.st)] = tone;
    const quote = TONES[tone].q(ev, rival);
    K.news('career', `<b>${esc(p.name)}</b> at media day: ${esc(quote)}`, { pid: p.id });
    const S = social();
    if (S) {
      S.post(S.pressAcct(), `${esc(p.name)} before the ${esc(ev)}: ${esc(quote)}`, { kind: 'press', big: tone === 'bold' });
      if (tone === 'bold') S.post(S.clubAcct(m.rival), pick(['See you in the bracket. 👋', 'Noted. 📝', 'Bold words from a kid. We\'ll talk after the event.']), { kind: 'fan' });
    }
    if (tone === 'humble') pr.morale = clamp(pr.morale + 2, 0, 100);
    K.save();
  }
  /** After a big event: the media day answer pays off (or backfires). */
  function settleMedia(st, place, champ) {
    const pr = C().pro, tone = (pr.media || {})[mediaKey(st)];
    if (!tone || tone === 'done') return;
    let f = 0, mo = 0, line = '';
    if (tone === 'humble') { f = 1; mo = 2; }
    if (tone === 'confident') { if (place <= 4) { f = 8; mo = 4; line = 'backed up the confident talk'; } else { f = -3; mo = -4; line = 'could not back up the confident talk'; } }
    if (tone === 'bold') { if (champ) { f = 30; mo = 8; line = 'called it, and delivered'; } else if (place <= 2) { f = 8; line = 'came close to backing up the bold prediction'; } else { f = -10; mo = -8; line = 'is mocked online after the bold prediction'; const S = social(); if (S) S.post(S.fanAcct(), `"this ${st.name} is ours" 💀💀 ${esc(me().name)} please log off`, { kind: 'fan' }); } }
    pr.fame = clamp(pr.fame + f, 0, 1000); pr.morale = clamp(pr.morale + mo, 0, 100);
    if (line) K.news('career', `<b>${esc(me().name)}</b> ${line}.`, { pid: pr.pid });
    pr.media[mediaKey(st)] = 'done';
  }

  /* ---------------- personal sponsors ---------------- */
  const BRANDS = [['Voltline Energy', '#facc15'], ['Apex Peripherals', '#38bdf8'], ['Nimbus Chairs', '#a78bfa'], ['Orbit Mice', '#f472b6'], ['Kestrel Audio', '#34d399'], ['Pulse Apparel', '#fb923c'], ['Drift Mobile', '#60a5fa'], ['Hexa Keyboards', '#f87171']];
  const BONUS = {
    goal: (amt) => `+${K.money(amt)} per goal`,
    trophy: (amt) => `+${K.money(amt)} per trophy`,
    grade: (amt) => `+${K.money(amt)} per event graded 8.0+`,
  };
  function sponsorOffers() {
    const pr = PR(); if (!pr) return;
    const s = pr.sponsor;
    if (pr.fame < 8 || (s && s.until >= C().season) || (pr.spOffers || []).length) return;
    const base = Math.round((2000 + pr.fame * 110) / 500) * 500;
    const brands = BRANDS.slice().sort(() => Math.random() - 0.5).slice(0, 2);
    const types = Object.keys(BONUS).sort(() => Math.random() - 0.5);
    pr.spOffers = brands.map(([name, col], i) => {
      const type = types[i], amt = type === 'goal' ? Math.max(100, Math.round(base / 50 / 50) * 50) : type === 'trophy' ? Math.round(base * 0.5 / 500) * 500 : Math.round(base * 0.15 / 100) * 100;
      return { name, col, base: Math.round(base * (i ? rnd(0.8, 0.95) : 1) / 500) * 500, type, amt, years: ri(1, 2) };
    });
    K.news('career', `${pr.spOffers.length} brands want <b>${esc(me().name)}</b> as an ambassador. See the Player tab.`, { pid: pr.pid });
  }
  function signSponsor(i) {
    const pr = C().pro, o = (pr.spOffers || [])[i]; if (!o) return;
    pr.sponsor = Object.assign({}, o, { from: C().season, until: C().season + o.years - 1, earned: 0 });
    pr.spOffers = []; pr.sponsored = true;
    K.news('career', `<b>${esc(me().name)}</b> signs with <b>${esc(o.name)}</b>: ${K.money(o.base)} a season, ${esc(BONUS[o.type](o.amt))}.`, { pid: pr.pid });
    const S = social(); if (S) S.post({ n: o.name, h: o.name.replace(/\s/g, ''), c: o.col, v: true }, `Welcome to the team, ${esc(me().name)}! ⚡`, { kind: 'press' });
    checkAch(); K.save();
  }
  function payBonus(entry, champ) {
    const s = C().pro.sponsor; if (!s || s.until < C().season) return;
    const pay = s.type === 'goal' ? (entry.g || 0) * s.amt : s.type === 'trophy' ? (champ ? s.amt : 0) : (entry.grade >= 8 ? s.amt : 0);
    if (pay) { s.earned += pay; C().pro.earnings += pay; }
  }
  function sponsorSeason() {
    const pr = C().pro, s = pr.sponsor;
    if (s && s.until >= C().season) { s.earned += s.base; pr.earnings += s.base; }
  }
  function sponsorHTML() {
    const pr = C().pro, s = pr.sponsor;
    const active = s && s.until >= C().season;
    const card = (o, i) => `<div class="pro-sp" style="--sc:${o.col}"><span class="pro-sp-logo">${esc(o.name.split(' ').map((w) => w[0]).join(''))}</span><div><b>${esc(o.name)}</b><small>${K.money(o.base)} a season · ${esc(BONUS[o.type](o.amt))} · ${o.years} season${o.years === 1 ? '' : 's'}</small></div>${i != null ? `<button class="btn primary sm" data-action="pro-sponsor" data-v="${i}">Sign</button>` : `<span class="pill good">Until ${o.until}</span>`}</div>`;
    const body = active ? card(s) + `<p class="help">Earned from this deal so far: <b>${K.money(s.earned)}</b>.</p>` : (pr.spOffers || []).length ? pr.spOffers.map(card).join('') : `<p class="help">${pr.fame < 8 ? 'Brands get interested once people in your region know your name. Good grades and trophies build your fame.' : 'New offers arrive at the next transfer window.'}</p>`;
    return `<section class="fc-panel pro-spon"><h3 class="fc-h">Sponsor</h3>${body}</section>`;
  }

  /* ---------------- panels: goals and achievements ---------------- */
  function goalsHTML() {
    if (!goalsNow() && PR() && me().team && C().step > 0) makeGoals(); // older saves: set this season's goals on first view
    const L = goalsNow();
    return `<section class="fc-panel pro-goals"><h3 class="fc-h">Season goals</h3>${L ? L.map((g) => { const s = goalState(g); return `<div class="pro-goal ${s.ok ? 'ok' : ''}"><span>${s.ok ? ic('check') + ' ' : ''}${esc(s.t)}</span><b>${s.fmt(s.v)}${g.k === 'grade' ? '' : ' / ' + g.n}</b><i style="--w:${s.pct * 100}%"></i></div>`; }).join('') + '<p class="help">Each goal met adds fame and morale at the season review.</p>' : `<p class="help">${me().team ? 'Your goals are set when the pre-season window closes and the line-up is settled.' : 'Goals are set once you have a club.'}</p>`}</section>`;
  }
  function achHTML() {
    const pr = C().pro, got = pr.ach || {};
    const n = ACH.filter(([k]) => got[k]).length;
    return `<section class="fc-panel pro-achs"><h3 class="fc-h">Achievements <small class="muted">${n} / ${ACH.length}</small></h3><div class="pro-ach-grid">${ACH.map(([k, name, d]) => `<div class="pro-ach ${got[k] ? 'on' : ''}" title="${esc(d)}">${ic(got[k] ? 'medal' : 'star')}<b>${esc(name)}</b><small>${got[k] ? 'Unlocked ' + got[k] : esc(d)}</small></div>`).join('')}</div></section>`;
  }

  /* ---------------- views ---------------- */
  const gradeCls = (g) => (g >= 8 ? 'hi' : g >= 6.5 ? 'ok' : g > 0 ? 'lo' : 'na');
  const fameLabel = (f) => (f >= 600 ? 'Global superstar' : f >= 350 ? 'Star' : f >= 180 ? 'Established pro' : f >= 80 ? 'Rising talent' : f >= 25 ? 'Known in the region' : 'Unknown');
  const followers = (f) => { const n = Math.round(800 + f * f * 9 + f * 120); return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1000 ? Math.round(n / 100) / 10 + 'K' : String(n); };
  const potLabel = (p) => { const g = p.pot - p.rating; return p.pot >= 94 ? 'World class' : p.pot >= 90 ? 'Elite' : p.pot >= 86 ? 'High' : 'Good'; };
  function offerCard(o, i) {
    const t = K.teamObj(o.cid);
    if (!t) return '';
    return `<div class="pro-offer${o.renewal ? ' renew' : ''}">${K.api().badge(t, 'md')}<div class="pro-offer-t"><b>${esc(t.name)}</b><small>${o.renewal ? 'New contract' : esc(K.api().regions[C().teams[o.cid].region])} · OVR ${t.ovr} · ${esc(o.role)}</small><span>${K.money(o.salary)}/yr · ${o.years} season${o.years === 1 ? '' : 's'}${o.fee ? ' · fee ' + K.money(o.fee) : ''}</span></div>
      <div class="pro-offer-a"><button class="btn primary sm" data-action="pro-accept" data-v="${i}">${o.renewal ? 'Re-sign' : 'Sign'}</button>${me().team ? `<button class="btn sm" data-action="pro-decline" data-v="${i}">Decline</button>` : ''}</div></div>`;
  }
  function offersHTML() {
    const pr = C().pro;
    if (!pr.offers.length) return '';
    return `<div class="pro-offers"><div class="tile-kicker">${me().team ? 'Offers on the table' : 'Choose your club'}</div>${pr.offers.map(offerCard).join('')}</div>`;
  }
  /** The strip at the top of "Next up". */
  function nextHTML() {
    const pr = PR(); if (!pr) return '';
    const p = me();
    if (!p.team) return `<div class="pro-strip need"><b>${esc(p.name)} is a free agent.</b><small>Sign with one of these clubs to start the season.</small></div>${offersHTML()}`;
    const t = K.teamObj(p.team);
    const last = pr.log.find((x) => x.gp);
    return mediaHTML() + `<div class="pro-strip">${K.api().badge(t, 'sm')}<span><b>${esc(p.name)} · ${pr.role === 'sub' ? 'Substitute' : 'Starter'} at ${esc(t.name)}</b><small>OVR ${p.rating} · training ${esc(ATTRS.find((a) => a[0] === pr.focus)[1].toLowerCase())} (${esc(INTENSITY[pr.intensity][0].toLowerCase())})${last ? ` · last grade <i class="pro-g ${gradeCls(last.grade)}">${last.grade.toFixed(1)}</i>` : ''}</small></span><button class="btn xs" data-action="career-tab" data-v="player">Player</button></div>${pr.offers.length ? `<p class="help"><b>${pr.offers.length} offer${pr.offers.length === 1 ? '' : 's'}</b> waiting in the Player tab.</p>` : ''}`;
  }
  function chipHTML() {
    const pr = C().pro, p = me(), t = p.team ? K.teamObj(p.team) : null;
    return `<button class="fc-club pro-club" data-action="career-tab" data-v="player" title="Your player">${t ? K.api().badge(t, 'sm') : `<span class="pro-ini">${esc(String(p.name).slice(0, 2).toUpperCase())}</span>`}<span class="fc-club-name">${esc(p.name)}</span><span class="vw-sub">${pr.retired ? 'Retired' : t ? esc(t.tag || t.name) + ' · ' + p.rating : 'Free agent · ' + p.rating}</span></button>`;
  }
  function playerHTML() {
    const c = C(), pr = c.pro, p = me();
    const t = p.team ? K.teamObj(p.team) : null;
    const L = pr.log.filter((x) => x.season === c.season);
    const played = L.filter((x) => x.gp);
    const sum = (k) => L.reduce((s, x) => s + (x[k] || 0), 0);
    const avg = played.length ? played.reduce((s, x) => s + x.grade, 0) / played.length : 0;
    const head = `<section class="fc-panel pro-card">
        <div class="pro-id">${K.avatar(p, 'xl')}<div><span class="pro-pos">${esc(POS[pr.pos].name)}</span><h2>${p.flag || ''} ${esc(p.name)}</h2><small>Age ${p.age} · ${esc(p.country)} · ${pr.retired ? 'Retired ' + pr.retired.season : t ? esc(t.name) + ' · ' + (pr.role === 'sub' ? 'Substitute' : 'Starter') : 'Free agent'}</small><button type="button" class="btn xs" ${global.RLStats.attr(p, { sub: t ? t.name : 'Free agent' })}>All stats</button></div></div>
        <div class="pro-nums"><div class="pro-ovr"><b>${p.rating}</b><small>OVR</small></div><div><b>${esc(potLabel(p))}</b><small>Potential</small></div><div><b>${followers(pr.fame)}</b><small>Followers · ${esc(fameLabel(pr.fame))}</small></div><div><b>${K.money(pr.earnings)}</b><small>Career earnings</small></div><div><b>${pr.morale}</b><small>Morale${pr.tired ? ' · tired' : ''}</small></div></div>
        ${t && !pr.retired ? `<div class="pro-contract">${K.api().badge(t, 'sm')}<span>Contract: <b>${p.contract > 0 ? p.contract + ' season' + (p.contract === 1 ? '' : 's') + ' left' : 'expiring'}</b> · ${K.money(p.salary)}/yr</span><button class="btn xs ${pr.listed ? 'primary' : ''}" data-action="pro-list">${pr.listed ? 'Transfer requested' : 'Request a transfer'}</button></div>` : ''}
      </section>`;
    if (pr.retired) return `<div class="pro">${head}${achHTML()}${historyHTML()}</div>`;
    const train = `<section class="fc-panel pro-train"><h3 class="fc-h">Training</h3><p class="help">Pick a focus: that attribute grows fastest after every event. Playing time, good grades and youth speed it all up.</p>
      <div class="pro-attrs">${ATTRS.map(([k, l]) => { const v = pr.attrs[k]; return `<button class="pro-attr ${k === pr.focus ? 'on' : ''}" data-action="pro-focus" data-v="${k}" aria-pressed="${k === pr.focus}"><span>${l}${POS[pr.pos].plus.includes(k) ? ' <i>key</i>' : ''}</span><b>${Math.floor(v)}</b><em style="--w:${clamp((v - 40) / 59, 0, 1) * 100}%"></em></button>`; }).join('')}</div>
      <div class="pro-int"><small>Intensity</small><div class="seg">${Object.entries(INTENSITY).map(([k, [l]]) => `<button class="${k === pr.intensity ? 'active' : ''}" data-action="pro-int" data-v="${k}">${l}</button>`).join('')}</div><small class="muted">${esc(INTENSITY[pr.intensity][2])}</small></div></section>`;
    const season = `<section class="fc-panel pro-season"><h3 class="fc-h">Season ${c.season}</h3>
      <div class="pro-statrow"><div><b>${sum('gp')}</b><small>Games</small></div><div><b>${sum('g')}</b><small>Goals</small></div><div><b>${sum('a')}</b><small>Assists</small></div><div><b>${sum('sv')}</b><small>Saves</small></div><div><b>${avg ? avg.toFixed(1) : '—'}</b><small>Avg grade</small></div></div>
      <div class="tile-kicker" style="margin-top:12px">Recent events</div>
      ${pr.log.slice(0, 8).map((x) => `<div class="pro-log"><span><b>${esc(x.short)}</b><small>${x.season} · ${esc(x.team)}</small></span><span class="pro-place">${esc(x.label)}</span><span class="pro-line">${x.side ? (x.side === 1 ? '1v1' : '2v2') : x.dnq ? 'Did not qualify · training' : x.gp ? `${x.gp} GP · ${x.g}G ${x.a}A ${x.sv}S` : 'Bench'}</span><i class="pro-g ${gradeCls(x.grade)}">${x.grade ? x.grade.toFixed(1) : '—'}</i></div>`).join('') || '<p class="help">No events played yet.</p>'}</section>`;
    const retireBtn = p.age >= 30 ? `<div class="action-row"><button class="btn" data-action="pro-retire">Retire from playing</button></div>` : '';
    return `<div class="pro">${head}${offersHTML() ? `<section class="fc-panel">${offersHTML()}</section>` : ''}<div class="pro-grid">${train}${season}</div><div class="pro-grid pro-grid3">${goalsHTML()}${sponsorHTML()}</div>${achHTML()}${historyHTML()}${retireBtn}</div>`;
  }
  function historyHTML() {
    const pr = C().pro;
    const tot = pr.total;
    const rows = pr.seasons.map((s) => `<tr><td class="l"><b>${s.season}</b></td><td class="l">${esc(s.team)}</td><td>${s.age}</td><td>${s.rating}</td><td>${s.gp}</td><td>${s.g}</td><td>${s.a}</td><td>${s.sv}</td><td>${s.grade ? s.grade.toFixed(1) : '—'}</td><td>${esc(s.goals || '—')}</td><td>${s.trophies || ''}</td></tr>`).join('');
    return `<section class="fc-panel pro-hist"><h3 class="fc-h">Career</h3>
      <div class="pro-statrow"><div><b>${tot.ev}</b><small>Events</small></div><div><b>${tot.gp}</b><small>Games</small></div><div><b>${tot.g}</b><small>Goals</small></div><div><b>${tot.a}</b><small>Assists</small></div><div><b>${tot.sv}</b><small>Saves</small></div><div><b>${pr.caps || 0}</b><small>Caps</small></div></div>
      ${pr.trophies.length ? `<div class="tile-kicker" style="margin-top:12px">Trophies · ${pr.trophies.length}</div><div class="pro-troph">${pr.trophies.slice().reverse().map((x) => `<span>${ic('trophy')} ${esc(x.title)}</span>`).join('')}</div>` : ''}
      ${rows ? `<div class="table-wrap" style="margin-top:12px"><table class="st"><thead><tr><th class="l">Season</th><th class="l">Club</th><th>Age</th><th>OVR</th><th>GP</th><th>G</th><th>A</th><th>S</th><th>Grade</th><th>Goals met</th><th>Titles</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="help" style="margin-top:10px">Finished seasons appear here.</p>'}
    </section>`;
  }

  /* ---------------- creation screen ---------------- */
  function creatorHTML() {
    const ui = K.api().state.ui, f = ui.proForm || (ui.proForm = { name: '', region: 'EU', country: '', pos: 'striker' });
    const countries = Array.from(new Set(K.ROOKIE_COUNTRIES[f.region] || [])).sort();
    if (!countries.includes(f.country)) f.country = countries[0];
    const flag = global.RL_DATA.flagFor(f.country) || '';
    return `<div class="cs pro-new">
      <div class="cs-title"><button class="btn sm" data-action="pro-cancel">${ic('left')} Back</button><h1>Create your player</h1><span class="muted">Player career · RLCS ${C() ? C().season : 2027}</span></div>
      <div class="pro-new-grid">
        <section class="fc-panel pro-new-form">
          <label class="field"><span class="field-label">Player name</span><input class="input" id="proName" maxlength="16" placeholder="Your gamertag" value="${esc(f.name)}" autocomplete="off" /></label>
          <div class="field"><span class="field-label">Region</span><div class="seg">${K.REGIONS.map((r) => `<button class="${r === f.region ? 'active' : ''}" data-action="pro-form" data-k="region" data-v="${r}" title="${esc(K.api().regions[r])}">${r}</button>`).join('')}</div></div>
          <label class="field"><span class="field-label">Nationality</span><select class="input" id="proCountry">${countries.map((x) => `<option ${x === f.country ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
          <div class="field"><span class="field-label">Position</span><div class="pro-pos-pick">${Object.entries(POS).map(([k, o]) => `<button class="${k === f.pos ? 'on' : ''}" data-action="pro-form" data-k="pos" data-v="${k}" aria-pressed="${k === f.pos}"><b>${o.name}</b><small>${o.blurb}</small></button>`).join('')}</div></div>
        </section>
        <aside class="fc-panel pro-new-card">
          <div class="pro-new-badge"><span class="pro-ini xl">${esc((f.name || '??').slice(0, 2).toUpperCase())}</span></div>
          <h2>${flag} ${esc(f.name || 'Your name')}</h2>
          <p class="muted">17 years old · ${esc(f.country)} · ${esc(POS[f.pos].name)}</p>
          <div class="pro-new-facts"><span><b>68</b><small>Starting OVR</small></span><span><b>90+</b><small>Potential</small></span><span><b>3</b><small>Club offers</small></span></div>
          <p class="help">Start as a 17-year-old free agent with offers from three ${esc(K.api().regions[f.region])} clubs. Train, earn your place in the starting three, move to bigger clubs and chase the world title. Small nations make the national team sooner.</p>
          <button class="btn primary cs-go" data-action="pro-start">Start player career ${ic('right')}</button>
        </aside>
      </div></div>`;
  }
  function bindCreator(app) {
    const ui = K.api().state.ui, f = ui.proForm;
    const n = app.querySelector('#proName'); if (n) n.addEventListener('input', () => { f.name = n.value.replace(/[<>&"]/g, ''); const h = app.querySelector('.pro-new-card h2'); if (h) h.textContent = (global.RL_DATA.flagFor(f.country) || '') + ' ' + (f.name || 'Your name'); const b = app.querySelector('.pro-new-badge .pro-ini'); if (b) b.textContent = (f.name || '??').slice(0, 2).toUpperCase(); });
    const s = app.querySelector('#proCountry'); if (s) s.addEventListener('change', () => { f.country = s.value; K.render(); });
  }

  function onAction(a, el) {
    const v = el.dataset.v, ui = K.api().state.ui;
    switch (a) {
      case 'pro-new': ui.proNew = true; ui.proForm = null; K.render(); window.scrollTo({ top: 0 }); return true;
      case 'pro-cancel': ui.proNew = false; K.render(); return true;
      case 'pro-form': ui.proForm[el.dataset.k] = v; K.render(); return true;
      case 'pro-start': {
        const f = ui.proForm, name = String(f.name || '').trim();
        if (name.length < 2) { K.api().toast('Give your player a name (at least two characters).'); const n = document.getElementById('proName'); if (n) n.focus(); return true; }
        if (Object.values(global.RL_DATA.teams || []).some((t) => (t.players || []).some((p) => p.name.toLowerCase() === name.toLowerCase()))) { K.api().toast('That name belongs to a real pro. Pick another one.'); return true; }
        if (K.setupFirst(a, el, { name, sub: 'Player career · ' + K.api().regions[f.region], badge: `<i class="pks-ic">${ic('person')}</i>`, go: 'Start player career' })) return true;
        K.newCareer(null, 'normal', f.region);
        create({ name, country: f.country, region: f.region, pos: f.pos });
        ui.proNew = false; ui.ctab = 'central'; ui.cview = 'next';
        K.api().go('career'); return true;
      }
      case 'pro-accept': accept(+v); K.render(); return true;
      case 'pro-media': answerMedia(v); K.render(); return true;
      case 'pro-sponsor': signSponsor(+v); K.render(); return true;
      case 'pro-decline': { const pr = C().pro, o = pr.offers[+v]; pr.offers.splice(+v, 1); if (o && o.renewal) K.news('transfer', `<b>${esc(me().name)}</b> turns down a new contract: he will leave ${esc(teamName(me().team))} when the season ends.`, { pid: pr.pid }); K.save(); K.render(); return true; }
      case 'pro-focus': C().pro.focus = v; K.save(); K.render(); return true;
      case 'pro-int': C().pro.intensity = v; K.save(); K.render(); return true;
      case 'pro-list': { const pr = C().pro; pr.listed = !pr.listed; pr.morale = clamp(pr.morale + (pr.listed ? -3 : 2), 0, 100); if (pr.listed) K.news('transfer', `<b>${esc(me().name)}</b> asks ${esc(teamName(me().team))} for a transfer. Clubs will hear about it at the next window.`, { pid: pr.pid }); K.save(); K.render(); return true; }
      case 'pro-retire': {
        K.api().openModal(`<div class="modal-head"><h2>Retire ${esc(me().name)}?</h2></div><div class="modal-body"><p>Your playing career ends here. The season carries on and you keep watching as a neutral viewer; your career record stays in the Player tab.</p></div><div class="modal-foot"><button class="btn" data-action="close-modal">Keep playing</button><button class="btn primary" data-action="pro-retire-ok">Retire</button></div>`);
        return true;
      }
      case 'pro-retire-ok': K.api().closeModal(); retire(); K.render(); return true;
    }
    return false;
  }

  global.RLPro = {
    attach(core) { K = core; },
    active: () => !!PR(), any: () => !!(C() && C().pro), isPro: (p) => !!(p && p.pro && !p.retiredPro),
    onEvent, onSide, onNation, onStep, afterWindow, afterDev, onReview, onExpire, onNewSeason, needsClub, lineup,
    nextHTML, chipHTML, playerHTML, creatorHTML, bindCreator, onAction,
    name: () => (C() && C().pro ? me().name : ''),
  };
})(window);

/* Grassroots career: you run a team in a national league or a bubble league, one floor below the RLCS. It is not about buying stars but about
   giving talents a stage: find them at tryouts, let them play, put them in the spotlight - until an RLCS club calls. Like the player career it runs on
   top of the neutral-viewer career: the whole RLCS goes on around you, and a talent who moves up really plays there. Attached by js/career.js.
   Rival Rush (Germany, Austria, Switzerland) follows the real league: teams, players, format, ranking points (facts from Liquipedia, CC BY-SA). The other
   leagues are made up, with made-up clubs and players. */
(function (global) {
  'use strict';
  let K = null; const C = () => K.C, esc = (s) => K.esc(s), ic = (n) => (global.RLIcon ? global.RLIcon(n) : '');
  const rnd = (a, b) => a + Math.random() * (b - a), ri = (a, b) => Math.floor(rnd(a, b + 1)), pick = (a) => a[Math.floor(Math.random() * a.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), money = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en'); // (small sums: exact)
  const N = () => (C() && C().nl && !C().nl.past ? C().nl : null), PRE = 'c:nl:', mineId = () => PRE + N().me, cut = (id) => String(id).slice(PRE.length);

  /* ---------------- the leagues ---------------- */
  const DACH = ['Germany', 'Austria', 'Switzerland', 'Luxembourg', 'Liechtenstein'];
  const L = [
    { id: 'rr', n: 'Rival Rush', reg: 'EU', c: DACH, w: 'Germany, Austria & Switzerland', f: '🇩🇪🇦🇹🇨🇭', a: '#F5B301', b: '#17120A', k: '#E30613', lvl: 71, real: true, d: 'The home of German-speaking Rocket League: ten teams, two splits, King of the Hill and the Finals. At least two starters must come from Germany, Austria, Switzerland, Luxembourg or Liechtenstein.' },
    { id: 'fr', n: 'Ligue des Espoirs', reg: 'EU', c: ['France', 'Belgium'], w: 'France & Belgium', f: '🇫🇷🇧🇪', a: '#2B54D6', b: '#0A1430', k: '#ED2939', lvl: 70, d: 'The French-speaking talent league. The next big French name usually shows up here first.' },
    { id: 'es', n: 'Liga Cantera', reg: 'EU', c: ['Spain', 'Portugal', 'Andorra'], w: 'Spain & Portugal', f: '🇪🇸🇵🇹', a: '#C60B1E', b: '#2A0A0A', k: '#FFC400', lvl: 68, d: 'Named after the youth ranks of Spanish football, and just as proud of them.' },
    { id: 'uk', n: 'Home Nations League', reg: 'EU', c: ['England', 'Scotland', 'Wales', 'Ireland'], w: 'UK & Ireland', f: '🏴󠁧󠁢󠁥󠁮󠁧󠁿🏴󠁧󠁢󠁳󠁣󠁴󠁿🇮🇪', a: '#C8102E', b: '#0B1A3B', k: '#FFFFFF', lvl: 69, d: 'British and Irish teams, small stages, loud chats.' },
    { id: 'bnl', n: 'Benelux Breakers', reg: 'EU', c: ['Netherlands', 'Belgium', 'Luxembourg'], w: 'Benelux', f: '🇳🇱🇧🇪🇱🇺', a: '#F36C21', b: '#1B0F08', k: '#FFFFFF', lvl: 67, d: 'Three small countries with far more talent than they should have.' },
    { id: 'nord', n: 'Nordic Rising', reg: 'EU', c: ['Denmark', 'Sweden', 'Norway', 'Finland'], w: 'The Nordics', f: '🇩🇰🇸🇪🇳🇴🇫🇮', a: '#5BA4E6', b: '#0A1B2E', k: '#FFFFFF', lvl: 67, d: 'Long winters make good mechanics.' },
    { id: 'cee', n: 'Eastern Spark', reg: 'EU', c: ['Poland', 'Czechia', 'Slovakia', 'Hungary', 'Ukraine', 'Croatia'], w: 'Central & Eastern Europe', f: '🇵🇱🇨🇿🇺🇦🇭🇺', a: '#DC143C', b: '#140A14', k: '#FFFFFF', lvl: 66, d: 'Overlooked by the big organisations, which is exactly why you are here.' },
    { id: 'it', n: 'Serie Vivaio', reg: 'EU', c: ['Italy', 'Malta', 'San Marino'], w: 'Italy', f: '🇮🇹', a: '#008C45', b: '#07170E', k: '#CD212A', lvl: 65, d: 'Vivaio means nursery: Italy’s league for players on their way up.' },
    { id: 'eub', n: 'Bubble League Europe', reg: 'EU', c: null, w: 'All of Europe', f: '🇪🇺', a: '#8B5CF6', b: '#120A24', k: '#22D3EE', lvl: 73, d: 'For players on the bubble of the RLCS: too good for the ladder, not yet signed. Any nationality, higher level, more scouts watching.' },
    { id: 'nab', n: 'Bubble League North America', reg: 'NA', c: null, w: 'North America', f: '🇺🇸🇨🇦🇲🇽', a: '#38BDF8', b: '#08182A', k: '#F43F5E', lvl: 71, d: 'North America’s waiting room: one good split and your phone rings.' },
    { id: 'br', n: 'Liga Revelação', reg: 'SAM', c: ['Brazil'], w: 'Brazil', f: '🇧🇷', a: '#009C3B', b: '#04190C', k: '#FFDF00', lvl: 67, d: 'Revelação: the discovery of the year. Brazil has one every year.' },
    { id: 'sur', n: 'Liga Semillero', reg: 'SAM', c: ['Argentina', 'Chile', 'Uruguay', 'Paraguay', 'Peru', 'Colombia'], w: 'Spanish-speaking South America', f: '🇦🇷🇨🇱🇺🇾🇵🇪', a: '#6CACE4', b: '#08142A', k: '#FFFFFF', lvl: 65, d: 'Semillero: the seedbed. High ping, higher ceilings.' },
    { id: 'men', n: 'Rising Sands League', reg: 'MENA', c: ['Saudi Arabia', 'Kuwait', 'Jordan', 'Morocco', 'Egypt', 'United Arab Emirates'], w: 'Middle East & North Africa', f: '🇸🇦🇰🇼🇲🇦🇪🇬', a: '#D4A017', b: '#1A1204', k: '#006C35', lvl: 69, d: 'A region full of teenagers who are not afraid of anybody.' },
    { id: 'oce', n: 'Southern Lights League', reg: 'OCE', c: ['Australia', 'New Zealand'], w: 'Oceania', f: '🇦🇺🇳🇿', a: '#00A78E', b: '#04211C', k: '#FFCD00', lvl: 62, d: 'A small scene where everybody knows everybody, and one player a year outgrows it.' },
    { id: 'apa', n: 'Asia Rookie League', reg: 'APAC', c: ['Japan', 'South Korea', 'Singapore', 'Malaysia', 'India', 'Philippines'], w: 'Asia-Pacific', f: '🇯🇵🇰🇷🇸🇬🇲🇾', a: '#EF4444', b: '#1C0808', k: '#FFFFFF', lvl: 61, d: 'Rookies from half a continent on one server.' },
    { id: 'ssa', n: 'Ubuntu League', reg: 'SSA', c: ['South Africa', 'Nigeria', 'Kenya', 'Namibia', 'Botswana'], w: 'Sub-Saharan Africa', f: '🇿🇦🇳🇬🇰🇪', a: '#FFB612', b: '#101A10', k: '#007A4D', lvl: 58, d: 'I am because we are. The youngest league of them all.' },
  ];
  const LG = (id) => L.find((x) => x.id === id) || L[0];
  (function themes() { const T = (global.RL_EVENT_THEMES = global.RL_EVENT_THEMES || {}); L.forEach((x) => { const v = [1, 3, 5].map((i) => parseInt(x.a.slice(i, i + 2), 16)); T['nl-' + x.id] = { name: x.n, a: x.a, b: x.b, c: x.k, on: v[0] * 0.299 + v[1] * 0.587 + v[2] * 0.114 > 140 ? '#0b0e15' : '#ffffff' }; }); })();
  /* Rival Rush, season 3 (division 1) and the division 2 teams of the last relegation. name|tag|colour|players: name:country:rating (+: substitute) */
  const RR = [`Flyback eSports|FLY|#0EA5E9|rease:Germany:77,FlowZ::77,noahsaki:England:78,+Kesja:Germany:68,+Peakuruu:Germany:70
AKA HERO|HERO|#F43F5E|shila:Germany:80,Rizex::76,Catalysm:Germany:72,+Brainiac:Germany:71
Austrian Force|AF|#EF4444|dno.::75,Thyyder:France:76,nukezz.:Germany:73,+Beyazz:Germany:71,+EleXiT.::71
SK Gaming|SK|#94A3B8|NKS::77,Alyiuu::75,ivn::75,+pzy:Austria:77
Entropy Gaming|ENT|#8B5CF6|energizer:Germany:75,dj:Germany:72,spelva:Germany:75
Exceptional Gaming|EXC|#22C55E|MD::74,Chippy:England:78,Nxko::73,+Keks:Germany:74,+Miyjo:Germany:69
ReckenRockets H|RR|#F97316|Greeen:Austria:73,dayyshift::72,yujin:France:80,+badnezz::69,+reeho!::69
Esport BERG|BERG|#14B8A6|Cookie:Germany:71,rai:Germany:70,Dreyy:Germany:71,+Jazii:Germany:69
regnum4Games|R4G|#EAB308|osaft:Germany:81,Tox:Germany:84,Rezears:Germany:79,+ToRith:Germany:68
RIZON|RZN|#E11D48|1ke:Germany:70,chaaneel.:Italy:73,mxhmd:Turkey:70,+Nyco:Germany:67,+mimillo:France:69`,
`Trinitas Esports|TRI|#6366F1|Sensei:Germany:68,Ramir:Germany:67
Godalions|GOD|#D97706|Daiki:Netherlands:70,Menzuu:Germany:69,Kazuu.:Germany:69
NVS|NVS|#DC2626|R6Fighter:Switzerland:68,Guggi:Switzerland:67,schnappi:Germany:68,+regser::66
OH! TENGO SUERTE|OTS|#10B981|quint::69,Basic:Austria:68,+DerCoachNox:Germany:64
Die Schmackofatzen|SCHM|#FB7185|Gnagflow06::69,Yukeo::69`];
  const flag = (c) => (c && global.RL_DATA && global.RL_DATA.flagFor ? global.RL_DATA.flagFor(c) || '' : '');
  const COL = ['#38BDF8', '#F43F5E', '#A855F7', '#22C55E', '#F97316', '#EAB308', '#14B8A6', '#EC4899', '#6366F1', '#EF4444', '#84CC16', '#06B6D4'];
  const euro = ['France', 'Spain', 'England', 'Germany', 'Netherlands', 'Belgium', 'Denmark', 'Poland', 'Portugal', 'Italy', 'Sweden', 'Norway', 'Finland', 'Switzerland', 'Austria', 'Czechia'];
  const home = (lg) => (lg.c && lg.id !== 'rr' ? pick(lg.c.slice(0, 4).concat(lg.c[0], lg.c[0])) : lg.id === 'rr' ? pick(['Germany', 'Germany', 'Germany', 'Austria', 'Austria', 'Switzerland', 'Switzerland', 'Luxembourg']) : lg.id === 'eub' ? pick(euro) : pick((global.RLGen && global.RLGen.countries[lg.reg]) || ['United States']));
  const near = (lg) => (lg.reg === 'EU' ? pick(euro) : home(lg));

  /** One player of these leagues. They live in their own list (C.nl.p) until an RLCS club signs them. */
  function person(S, o) { const id = 'n' + (++S.seq), age = o.age || ri(16, 21), r = o.r; S.p[id] = Object.assign({ id, name: o.name, country: o.country || '', flag: flag(o.country), age, r, pot: o.pot || clamp(Math.round(r + Math.max(1, 23 - age) * rnd(0.6, 2.4)), r + 1, 95), hype: ri(4, 18), form: 0, mor: 70, gp: 0, g: 0, a: 0, sv: 0, sc: 0 }, o.x || {}); return id; }
  function crowd(S, lg, taken, r, o) { const c = o && o.c ? o.c : Math.random() < 0.78 || !lg.c ? home(lg) : near(lg); let name = global.RLGen ? global.RLGen.name(c, lg.reg, taken) : 'Rookie' + ri(100, 999); taken.add(name.toLowerCase()); return person(S, Object.assign({ name, country: c, r }, o)); }
  /** Two divisions of ten teams with their players. S: { seq, t: teams, p: players } */
  function build(id) {
    const lg = LG(id), S = { seq: 0, tq: 0, t: {}, p: {} }, taken = new Set(), names = new Set(); let ci = ri(0, COL.length - 1);
    const born = (o) => o; void born;
    const team = (div, o) => { const k = 't' + (++S.tq); S.t[k] = Object.assign({ id: k, div, r: [] }, o); names.add(o.name.toLowerCase()); return S.t[k]; };
    const fill = (t, base, n) => { while (t.r.length < n) { const i = t.r.length; t.r.push(crowd(S, lg, taken, clamp(Math.round(base + rnd(-3, 3) - (i > 2 ? 4 : 0)), 48, 84), { age: i > 2 ? ri(15, 17) : ri(16, 22) })); } };
    [1, 2].forEach((div) => {
      if (lg.real) RR[div - 1].split('\n').forEach((s) => { const [name, tag, color, ps] = s.split('|'), t = team(div, { name, tag, color, real: true }); ps.split(',').forEach((q) => { const sub = q[0] === '+', [nm, c, r] = q.replace('+', '').split(':'); taken.add(nm.toLowerCase()); if (sub) while (t.r.length < 3) fill(t, +r + 1, t.r.length + 1); t.r.push(person(S, { name: nm, country: c, r: +r, age: ri(17, 21), x: { real: true } })); }); fill(t, div === 1 ? 72 : 67, 3); });
      for (let i = Object.values(S.t).filter((t) => t.div === div).length; i < 10; i++) {
        let c = { name: 'Team ' + i, tag: 'T' + i }; for (let z = 0; z < 60 && global.RLClubName; z++) { c = global.RLClubName(lg.reg, z % 3 ? lg.c ? pick(lg.c.slice(0, 3)) : undefined : undefined) || c; if (!names.has(c.name.toLowerCase()) && c.name.length < 20) break; }
        const t = team(div, { name: c.name, tag: c.tag, color: COL[ci++ % COL.length] }); fill(t, lg.lvl - (div === 2 ? 5.5 : 0) + 3.2 - i * 0.65, ri(3, 4));
      }
    });
    return S;
  }
  const avg = (S, t) => { const l = t.r.slice(0, 3).map((x) => S.p[x].r); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0; };
  /** its badge: the real logo where there is one, else a drawn one (again after every reload: they are not saved) */
  function badgeOf(lgId, t) { const G = (global.RL_LOGOS = global.RL_LOGOS || {}); if (!t.own && G[t.name]) return t.name; const k = 'nl:' + lgId + ':' + t.name; if (!G[k] && global.RLGen) G[k] = global.RLGen.logo(t.name, t.color, t.tag, t.seed || 0); return k; }

  /* ---------------- the season: five league events between the RLCS ones ---------------- */
  const EV = { nl1: { type: 'nl', name: 'Split 1', short: 'Split 1' }, nl2: { type: 'nl', name: 'Split 2', short: 'Split 2' }, nlk: { type: 'nl', name: 'King of the Hill', short: 'KOTH' }, nlf: { type: 'nl', name: 'Finals', short: 'Finals' }, nlr: { type: 'nl', name: 'Relegation', short: 'Releg.' } };
  const POINTS = [120, 110, 100, 90, 80, 70, 60, 50, 40, 30], CASH = { split: [340, 275, 245, 210, 180, 145], fin: [1700, 880, 750, 590, 440, 440] }; // (dollars: the real prizes in euros are 315, 255, 225 ... and 1,570, 810, 690 ...)
  /* the year: which RLCS date each event follows (or, in another calendar, how far into the season it is) */
  const YEAR = [['nlo', 'ko', 0.05], ['nl1', 'ko', 0.05], ['nlu', 'o2', 0.16], ['nlm', 'o3', 0.2], ['nld', 'fs1', 0.3], ['nl2', 'o4', 0.35], ['nlc', 'o5', 0.4], ['nlk', 'm2', 0.5], ['nlf', 'm2', 0.5], ['nlr', 'm2', 0.5], ['nls', 'd2', 0.58], ['nln', 'ewc', 0.64], ['nlx', 'w', 0.78], ['nlw', 'cups', 0.84]];
  /** puts them into the career's calendar, between the dates of the RLCS */
  function schedule(c, sch, cal) {
    const out = [], n = sch.length, put = {}; let low = 0; YEAR.forEach(([k, after, f]) => { let i = sch.findIndex((x) => x.key === after); if (i < 0) i = Math.floor(f * n); low = Math.max(low, Math.min(i, n - 2)); (put[low] = put[low] || []).push(k); });
    sch.forEach((x, i) => { out.push(Object.assign({}, x)); (put[i] || []).forEach((k) => out.push(Object.assign({ key: k }, EV[k]))); });
    // dates: in the gap before the next event, or on its first day where there is none
    const day = (m, d) => (m === 12 ? d - 31 : (m - 1) * 31 + d), back = (n) => { if (n <= 0) return [12, clamp(n + 31, 1, 31)]; const m = Math.floor((n - 1) / 31); return [m + 1, clamp(n - m * 31, 1, [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m])]; }, C2 = JSON.parse(JSON.stringify(cal));
    for (let i = 0; i < out.length; i++) { if (!EV[out[i].key]) continue; let n = i; while (n < out.length && EV[out[n].key]) n++; const p = i ? C2[out[i - 1].key] : null, q = n < out.length ? C2[out[n].key] : null, a = p ? day(...p[1]) : -20, b = q ? day(...q[0]) : a + 6, left = n - i, room = Math.max(0, b - a - 1), len = Math.floor(room / left); C2[out[i].key] = len > 0 ? [back(a + 1), back(a + Math.max(1, Math.min(len, out[i].key === 'nl1' || out[i].key === 'nl2' ? 18 : 4)))] : [back(b), back(b)]; }
    return { sched: out, cal: C2 };
  }
  /** a career from before the tournaments: they come in from today on, what is already played stays played */
  function upgrade() {
    const n = N(), c = C(); if (!n || !c.sched || c.sched.some((x) => x.key === 'nlw')) return false; const cur = c.sched[c.step] || {}, S = schedule(c, n.old.sched || K.BASE, n.old.cal || K.CAL), done = (k) => n.res[k] || n.res[k + 'd1']; let i = S.sched.findIndex((x) => x.key === cur.key); if (i < 0) return false;
    S.sched = S.sched.filter((x, k) => !(k > i && x.type === 'nl' && done(x.key))); i = S.sched.findIndex((x) => x.key === cur.key); const T = K.api().state.T; if (T && T.career && T.career.season === c.season && T.career.step === c.step) T.career.step = i; c.sched = S.sched; c.cal = S.cal; c.step = i;
    const mine = [me().name, LG(n.lg).n].concat(squad().map((p) => p.name), n.alumni.map((a) => a.name)); c.news = c.news.filter((x) => mine.some((m) => String(x.html).includes(esc(m)))); c.newsN = c.newsRead = c.news.length; K.news('career', 'Nine more tournaments a year, among them the <b>Bubble World Cup</b> and the <b>Bubble World Championship</b>. The Tournaments tab shows how to get there.'); return true;
  }
  const inDiv = (d) => Object.values(N().t).filter((t) => t.div === d), tab = () => N().tab;
  /** the ranking of a division: points, then strength */
  const table = (d) => inDiv(d).sort((a, b) => ((tab()[b.id] || {}).pts || 0) - ((tab()[a.id] || {}).pts || 0) || ((tab()[b.id] || {}).gd || 0) - ((tab()[a.id] || {}).gd || 0) || avg(N(), b) - avg(N(), a)).map((t) => t.id);
  const field = (key, div) => { if (CUP[key]) return cupField(key); const n = N(), t1 = table(1), k = n.res.nlk && n.res.nlk.w; if (key === 'nlk') return t1.slice(5, 10); if (key === 'nlf') return t1.slice(0, 5).concat(k || t1[5]); if (key === 'nlr') { const down = t1.slice(5).filter((x) => x !== k).slice(-2); return down.concat(table(2).slice(0, 4)); } return table(div || n.t[n.me].div); };
  const cfg = (key, div) => { if (CUP[key]) return cupCfg(key, { legs: 1, simStyle: 'standard', goalLevel: 'normal', seriesBo: 5, finalBo: 5, matchType: 'full', thirdPlace: false, overrides: {} }); const ids = field(key, div).map((x) => PRE + x), sp = key === 'nl1' || key === 'nl2'; if (sp) ids.sort((a, b) => K.ovr(b) - K.ovr(a)); const nr = key === 'nlf' ? 7 : 5; return { format: sp ? 'league' : key === 'nlk' ? 'gauntlet' : 'double', size: ids.length, teams: ids, legs: 1, simStyle: 'standard', goalLevel: 'normal', seriesBo: nr, finalBo: nr, matchType: 'full', thirdPlace: false, overrides: {} }; };
  const inIt = (key) => { const k = myKey(key); return !!k && field(key).includes(k); };
  const title = (key) => { const n = N(), l = LG(n.lg), c = city(key); if (CUP[key]) return `${/^(nlo|nlu|nld)$/.test(key) ? l.n + ' ' : ''}${evName(key)} ${C().season}${c ? ' · ' + c : ''}`; return `${l.n} ${C().season} · ${key === 'nl1' || key === 'nl2' ? 'Division ' + n.t[n.me].div + ' · ' : ''}${EV[key].name}`; };
  const about = (key) => CUP[key] ? CUP[key].size + ' · ' + CUP[key].f : ({ nl1: '10 teams · everybody plays everybody once, Bo5 · ranking points for the Finals', nl2: '10 teams · everybody plays everybody once, Bo5 · the last ranking points', nlk: 'Places 6 to 10 of the ranking climb the hill, Bo5 · the winner takes the last place at the Finals', nlf: 'The top five and the King of the Hill · double elimination, Bo7', nlr: 'The last two of Division 1 and the best four of Division 2 · double elimination, Bo5 · the top two play in Division 1' }[key]);

  /* ---------------- your talents ---------------- */
  const lv = (k) => N().up[k] || 0, me = () => N().t[N().me], squad = () => me().r.map((x) => N().p[x]).filter(Boolean), roll = (id) => N().p[id];
  const UP = { coach: ['Coaching', 'Your players learn faster', 'office'], stream: ['Broadcast', 'More people see your talents: hype and fans grow faster', 'eye'], scout: ['Scouting network', 'Better talents at the tryouts, and you see more clearly how far they can go', 'search'], camp: ['Bootcamp room', 'The team plays better together', 'star'] }, UPC = [1800, 3600, 7000, 13000, 24000];
  const FOCUS = { grow: ['Individual growth', 'Every player improves a quarter faster'], team: ['Teamwork', 'The team plays about 1.5 rating points better'], show: ['Showcase', 'Hype grows by half as much again: scouts notice your talents sooner'] };
  const TRY = { open: ['Open tryouts', 600, 'Five players from everywhere, most of them very young. Anything can turn up.', 5, [-13, -5], [15, 18], 1], ladder: ['Ranked ladder', 900, 'Four players from the top of the ladder. Ready sooner, not always with much room to grow.', 4, [-7, -1], [16, 20], 0.75], night: ['Community 1v1 night', 350, 'Three young mechanics specialists. The biggest dreams and the biggest gambles.', 3, [-15, -8], [14, 17], 1.45] };
  const TALENT = 20, CAP = 6; // a talent is anybody of 20 or younger
  const elig = (p) => { const c = LG(N().lg).c; return !c || !p.country || c.includes(p.country); }, need2 = () => !!LG(N().lg).c && LG(N().lg).id === 'rr';
  const lineOk = () => squad().length >= 3 && (!need2() || squad().slice(0, 3).filter(elig).length >= 2);
  const pot = (p) => { const w = Math.max(1, 7 - lv('scout') * 1.2 - (p.seen || 0)), h = (K.hash(p.id + p.name) - 0.5) * w; return [Math.round(clamp(p.pot + h - w / 2, p.r, 97)), Math.round(clamp(p.pot + h + w / 2, p.r + 1, 99))]; };
  /** ages of real players are guesses, unless the RLCS data knows them */
  const ageOf = (p) => (p.real && !p.rl ? '~' : '') + p.age;
  /* ---------------- more than the league: nine tournaments a year ----------------
     Entrants are ids behind PRE: t.. a team of your league, w.. a team of another league, y:t.. its under-18s, d:.. its duo, s:n.. one player, n:Country a nation's talents. */
  const CUP = {
    nlo: { n: () => 'Winter Cup', short: 'Winter Cup', size: '20 teams', f: 'Knockout, Bo5', d: 'Both divisions in one knockout: the small ones finally get to beat the big ones. The winner goes to the Bubble World Cup.', who: 'Every team of your league', a: '#38BDF8', b: '#07182A', c: '#F8FAFC', cash: [900, 450, 250, 250, 120, 120, 120, 120], rep: 6, h: 0.7 },
    nlx: { n: () => 'Chaos Night', short: 'Chaos', size: '16 teams', f: 'Knockout, every match a single game, lots of goals', d: 'One game and you are out. The stream decides who is invited, and nobody is safe.', who: 'Invited: teams with 1,000 fans or more', a: '#F43F5E', b: '#1A0610', c: '#FDE047', cash: [700, 300, 150, 150], rep: 4, h: 1 },
    nlu: { n: () => 'Rookie Rumble', short: 'Rookie', size: '8 teams', f: 'Two groups, then a knockout, Bo5', d: 'Only players of 18 or younger. Scouts sit in the front row.', who: 'Teams with three players of 18 or younger', a: '#A3E635', b: '#10180A', c: '#F8FAFC', cash: [600, 300, 150, 150], rep: 5, h: 1.6 },
    nlm: { n: (lg) => 'Bubble Masters ' + ZONE(lg).n, short: 'Masters', f: 'Swiss stage or double elimination, Bo5 and Bo7', size: '12 to 16 teams', d: 'The best teams of the neighbouring leagues, after the first split.', who: 'The top teams of Division 1 after Split 1', a: '#A855F7', b: '#140824', c: '#FDE68A', cash: [2200, 1200, 700, 700, 350, 350, 350, 350], rep: 8, h: 1.2, lan: true },
    nld: { n: () => 'Duo Dash', short: 'Duo Dash', size: '16 duos', f: '2v2 knockout, Bo5', d: 'Two players per team. The best place to find out who really gets along.', who: 'Your two best 2v2 players', a: '#F97316', b: '#1C0D04', c: '#FFFFFF', cash: [500, 250, 120, 120], rep: 3, h: 0.8 },
    nlc: { n: () => 'Bubble World Cup', short: 'World Cup', size: '32 teams', f: 'Eight groups of four, then a knockout', d: 'Teams from all 16 leagues in one city. For most players the first tournament on a real stage.', who: 'The top two of the ranking after Split 2, and the winner of the Winter Cup', a: '#10B981', b: '#04211A', c: '#FDE047', cash: [6000, 3200, 1800, 1800, 900, 900, 900, 900], rep: 13, h: 1.8, lan: true },
    nls: { n: () => 'Solo Showdown', short: 'Solo', size: '16 players', f: '1v1 knockout, Bo5', d: 'No team mates, no excuses. The sixteen best soloists of the bubble.', who: 'Your best 1v1 player', a: '#22D3EE', b: '#04181C', c: '#F43F5E', cash: [500, 250, 120, 120], rep: 3, h: 1.2 },
    nln: { n: () => 'Talents Nations Cup', short: 'Nations', size: '16 nations', f: 'Four groups, then a knockout', d: 'Every nation sends its three best talents of 20 or younger. If yours are called up, you coach them.', who: 'Nations. Your talents have to be among the best three of their country', a: '#FACC15', b: '#14110A', c: '#3B82F6', cash: [], rep: 7, h: 1.7, lan: true },
    nlw: { n: () => 'Bubble World Championship', short: 'Worlds', size: '16 teams', f: 'Four groups, then a Final Eight, Bo7', d: 'Champions against champions. Whoever wins this is the best team in the world without an RLCS place.', who: 'Both finalists of your league’s Finals', a: '#FFB020', b: '#190F02', c: '#FFFFFF', cash: [9000, 5000, 3000, 3000, 1500, 1500, 1000, 1000], rep: 18, h: 2.2, lan: true },
  };
  const Z = { eu: { n: 'Europe', l: ['rr', 'fr', 'es', 'uk', 'bnl', 'nord', 'cee', 'it', 'eub'], c: ['Vienna', 'Prague', 'Lisbon', 'Hamburg', 'Zurich', 'Warsaw', 'Lyon', 'Milan', 'Copenhagen', 'Valencia', 'Budapest', 'Rotterdam', 'Dublin', 'Oslo', 'Porto', 'Cologne', 'Helsinki', 'Athens'] }, am: { n: 'Americas', l: ['nab', 'br', 'sur'], c: ['Montréal', 'Austin', 'Guadalajara', 'São Paulo', 'Bogotá', 'Santiago', 'Montevideo', 'Denver', 'Lima', 'Vancouver', 'Buenos Aires', 'Nashville'] }, ww: { n: 'Pacific & Africa', l: ['men', 'oce', 'apa', 'ssa'], c: ['Singapore', 'Osaka', 'Melbourne', 'Casablanca', 'Nairobi', 'Kuala Lumpur', 'Cape Town', 'Auckland', 'Busan', 'Dubai', 'Lagos', 'Manila', 'Cairo'] } };
  const ZONE = (lg) => Object.values(Z).find((z) => z.l.includes(lg.id)) || Z.eu;
  Object.keys(CUP).forEach((k) => { EV[k] = { type: 'nl', name: CUP[k].n(L[0]), short: CUP[k].short }; }); EV.nlo.name = 'Winter Cup'; EV.nlm.name = 'Bubble Masters';
  (function themes() { const T = global.RL_EVENT_THEMES; Object.keys(CUP).forEach((k) => { const x = CUP[k], v = [1, 3, 5].map((i) => parseInt(x.a.slice(i, i + 2), 16)); T['nb-' + k] = { name: k === 'nlo' ? 'Winter Cup' : k === 'nlm' ? 'Bubble Masters' : EV[k].name, a: x.a, b: x.b, c: x.c, on: v[0] * 0.299 + v[1] * 0.587 + v[2] * 0.114 > 140 ? '#0b0e15' : '#ffffff' }; }); })();
  const evName = (k) => (CUP[k] ? CUP[k].n(LG(N().lg)) : EV[k].name);
  /** where the big ones are held this season: another city every year */
  const city = (k) => { if (!CUP[k] || !CUP[k].lan) return null; const l = (k === 'nlm' ? ZONE(LG(N().lg)).c : Object.values(Z).flatMap((z) => z.c)).filter((c) => K.themeOf(c)); return l.length ? l[Math.floor(K.hash('stage ' + k + C().season + (N().seed || '')) * l.length) % l.length] : null; };

  /** the best teams of the other fifteen leagues: four each, with players of their own (n.ft, n.fp) */
  function abroad() {
    const n = N(); if (n.ft) return; n.ft = {}; n.fp = {}; n.seed = ri(1, 1e9); const names = new Set(Object.values(n.t).map((t) => t.name.toLowerCase())), taken = new Set(Object.values(n.p).map((p) => p.name.toLowerCase())), my = LG(n.lg).lvl, S = { get seq() { return n.seq; }, set seq(v) { n.seq = v; }, p: n.fp }; let q = 0;
    L.forEach((x) => { if (x.id === n.lg) return; for (let i = 0; i < 4; i++) { const id = 'w' + (++q), base = my * 0.45 + x.lvl * 0.55 + 5.5 - i * 1.2; let t; if (x.real) { const [name, tag, color, ps] = RR[0].split('\n')[i].split('|'); t = { name, tag, color, real: true, r: ps.split(',').filter((s) => s[0] !== '+').map((s) => { const [nm, c, r] = s.split(':'); return person(S, { name: nm, country: c, r: Math.round((+r + base) / 2), age: ri(17, 21), x: { real: true } }); }) }; }
      else { let c = { name: 'Team ' + id, tag: id.toUpperCase() }; for (let z = 0; z < 50 && global.RLClubName; z++) { c = global.RLClubName(x.reg, x.c ? pick(x.c.slice(0, 3)) : undefined) || c; if (!names.has(c.name.toLowerCase()) && c.name.length < 20) break; } t = { name: c.name, tag: c.tag, color: COL[ri(0, COL.length - 1)], r: [] }; for (let k = 0; k < 3; k++) t.r.push(crowd(S, x, taken, clamp(Math.round(base + rnd(-3, 3)), 50, 86), { age: ri(15, 21) })); }
      names.add(t.name.toLowerCase()); n.ft[id] = Object.assign(t, { id, lg: x.id, k: i }); } });
  }
  function abroadYear() { const n = N(); if (!n.ft) return; const my = LG(n.lg).lvl, taken = new Set(Object.values(n.fp).concat(Object.values(n.p)).map((p) => p.name.toLowerCase())), S = { get seq() { return n.seq; }, set seq(v) { n.seq = v; }, p: n.fp }; L.forEach((x) => { const l = Object.values(n.ft).filter((t) => t.lg === x.id); if (!l.length) return; l.sort((a, b) => a.k + rnd(0, 2.2) - b.k - rnd(0, 2.2)); l.forEach((t, i) => { t.k = i; const base = my * 0.45 + x.lvl * 0.55 + 5.5 - t.k * 1.2; t.r = t.r.map((id) => { const p = n.fp[id]; p.age++; if (!p.boom && (p.age >= 23 || Math.random() < 0.22)) { delete n.fp[id]; return crowd(S, x, taken, clamp(Math.round(base + rnd(-4, 2)), 50, 86), { age: ri(15, 18) }); } p.r = Math.round(clamp(p.r + (base - p.r) * 0.35 + rnd(-1, 2.4), 50, 90) * 10) / 10; return id; }); }); }); }
  const who = (id) => { const n = N(); return n.p[id] || (n.fp || {})[id] || (n.fa || {})[id] || null; }, abr = (z, k) => { abroad(); const by = {}; Object.values(N().ft).forEach((t) => { if (!z || z.includes(t.lg)) (by[t.lg] = by[t.lg] || []).push(t); }); return Object.values(by).flatMap((l) => l.sort((a, b) => a.k - b.k || avgF(b) - avgF(a)).slice(0, k)).sort((a, b) => avgF(b) - avgF(a)).map((t) => t.id); }, avgF = (t) => t.r.reduce((a, id) => a + N().fp[id].r, 0) / t.r.length;
  const mode = (p, m) => K.E.modeRating({ name: p.name, country: p.country, rating: Math.round(p.r), age: p.age }, m);
  let memo = { k: '' }; const once = (k, f) => { const n = N(), z = [n.rev, C().season, C().step, n.me].join('|'); if (memo.k !== z) memo = { k: z }; return memo[k] || (memo[k] = f()); };
  /** under-18s: every team's youngsters, filled up with newcomers nobody has signed */
  const youth = () => once('y', () => { const n = N(), kids = (t) => t.r.map((x) => n.p[x]).filter((p) => p.age <= 18 && !p.rl).sort((a, b) => b.r - a.r).slice(0, 3), out = {}, pool = Object.values(n.fa || {}).filter((p) => p.age <= 18).sort((a, b) => b.r - a.r); const my = kids(me()); if (my.length === 3) out[n.me] = my.map((p) => p.id); Object.values(n.t).filter((t) => t.id !== n.me).map((t) => [t, kids(t)]).sort((a, b) => b[1].length - a[1].length || b[1].reduce((s, p) => s + p.r, 0) - a[1].reduce((s, p) => s + p.r, 0)).forEach(([t, l]) => { if (Object.keys(out).length >= 8 || !l.length) return; while (l.length < 3 && pool.length) l.push(pool.shift()); if (l.length === 3) out[t.id] = l.map((p) => p.id); }); return out; });
  /** the sixteen strongest nations, three talents each */
  const nations = () => once('n', () => { const n = N(); abroad(); const by = {}; Object.values(n.p).concat(Object.values(n.fp), Object.values(n.fa || {})).forEach((p) => { if (p.country && p.age <= 20 && !p.rl) (by[p.country] = by[p.country] || []).push(p); }); const l = Object.entries(by).map(([c, ps]) => [c, ps.sort((a, b) => b.r - a.r).slice(0, 3)]).filter(([, ps]) => ps.length === 3).map(([c, ps]) => [c, ps.map((p) => p.id), ps.reduce((s, p) => s + p.r, 0)]).sort((a, b) => b[2] - a[2]); return Object.fromEntries(l.slice(0, l.length >= 16 ? 16 : 8).map(([c, ps]) => [c, ps])); });
  const called = () => { const mine = me().r, l = Object.entries(nations()).map(([c, ps]) => [c, ps.filter((id) => mine.includes(id))]).filter(([, ps]) => ps.length); return l.sort((a, b) => b[1].length - a[1].length || who(b[1][0]).r - who(a[1][0]).r); };
  const solist = (l) => l.slice().sort((a, b) => mode(b, 1) - mode(a, 1)), duo = (ids) => ids.map(who).filter(Boolean).sort((a, b) => mode(b, 2) - mode(a, 2)).slice(0, 2);
  /** your entrant at an event */
  const myKey = (key) => { const n = N(); if (key === 'nlu') return 'y:' + n.me; if (key === 'nld') return 'd:' + n.me; if (key === 'nls') { const b = solist(squad())[0]; return b ? 's:' + b.id : ''; } if (key === 'nln') { const c = called()[0]; return c ? 'n:' + c[0] : ''; } return n.me; };
  /** who plays in it, strongest first where that matters */
  function cupField(key) {
    const n = N(), str = (l) => l.slice().sort((a, b) => K.ovr(PRE + b) - K.ovr(PRE + a)), t1 = table(1); if (key === 'nlo') return str(inDiv(1).map((t) => t.id)).concat(str(inDiv(2).map((t) => t.id)));
    if (key === 'nlu') return str(Object.keys(youth()).map((x) => 'y:' + x)); if (key === 'nln') return Object.keys(nations()).map((c) => 'n:' + c);
    if (key === 'nld') return once('d', () => { const l = Object.values(n.t).filter((t) => t.id !== n.me).sort((a, b) => avg(n, b) - avg(n, a)).slice(0, 9).map((t) => 'd:' + t.id).concat(abr(null, 1).slice(0, 6).map((x) => 'd:' + x), 'd:' + n.me); return str(l); });
    if (key === 'nls') return once('s', () => { abroad(); const my = solist(squad())[0], l = solist(Object.values(n.p).filter((p) => !me().r.includes(p.id)).concat(Object.values(n.fp)).sort((a, b) => b.r - a.r).slice(0, 60)).slice(0, my ? 15 : 16); return solist(l.concat(my || [])).map((p) => 's:' + p.id); });
    if (key === 'nlx') { const inv = n.fans >= 1000, l = Object.values(n.t).filter((t) => t.id !== n.me).sort((a, b) => K.hash('chaos' + C().season + a.id) - K.hash('chaos' + C().season + b.id)).slice(0, inv ? 8 : 9).map((t) => t.id); const f = abr(null, 4).sort((a, b) => K.hash('chaos' + C().season + a) - K.hash('chaos' + C().season + b)).slice(0, 7); return str(l.concat(f, inv ? n.me : [])); }
    if (key === 'nlm') { const z = ZONE(LG(n.lg)).l.filter((x) => x !== n.lg), eu = z.length > 4, k = eu ? 3 : 4, o = eu ? abr(z, 2).slice(0, 13) : abr(z, 4).slice(0, z.length * 4), size = eu || z.length > 2 ? 16 : 12; return str(t1.slice(0, size - Math.min(o.length, size - k)).concat(o).slice(0, size)); }
    if (key === 'nlc') { const w = n.res.nlo && n.res.nlo.w, my = t1.slice(0, 2); my.push(w && n.t[w] && !my.includes(w) ? w : t1[2]); return str(my.concat(abr(null, 2)).slice(0, 32)); }
    if (key === 'nlw') { const f = n.res.nlf, my = f ? f.order.slice(0, 2).filter((x) => n.t[x]) : t1.slice(0, 2); return str(my.concat(abr(null, 1).slice(0, 16 - my.length))); } return [];
  }
  function cupCfg(key, base) {
    let ids = cupField(key); const o = { nlo: { format: 'knockout' }, nlx: { format: 'knockout', seriesBo: 1, finalBo: 3, goalLevel: 'fest' }, nlu: { format: 'groups', groupSize: 4, advance: 2 }, nlm: ids.length === 16 ? { format: 'swiss', seriesBo: 'default', finalBo: 7 } : { format: 'double', seriesBo: 'default', finalBo: 7 }, nld: { format: 'knockout' }, nlc: { format: 'groups', groupSize: 4, advance: 2, seriesBo: 'default', finalBo: 7 }, nls: { format: 'knockout' }, nln: { format: 'groups', groupSize: 4, advance: 2 }, nlw: { format: 'major', seriesBo: 'default', finalBo: 7 } }[key]; ids = ids.map((x) => PRE + x); if (o.format === 'groups' || o.format === 'major') ids = K.snake(ids, 4); return Object.assign(base, { size: ids.length, teams: ids }, o);
  }
  /** can you be there? true, false, or null while it is still open. t: what to say about it */
  const NEEDS = { nlm: 'nl1', nlc: 'nl2', nlk: 'nl2', nlf: 'nl2', nlr: 'nl2', nlw: 'nlf' };
  function chanceOf(key) {
    const n = N(), done = (k) => !!(n.res[k] || n.res[k + 'd1']), d = me().div, sch = K.SCH(), i = sch.findIndex((x) => x.key === key), past = i >= 0 && i < C().step; if (done(key)) return { ok: !!(n.res[key] || n.res[key + 'd' + d]).me, t: '' }; if (past) return { ok: false, t: 'Already over this season' };
    if (NEEDS[key] && !done(NEEDS[key])) { if (d === 2 && key !== 'nlr' && key !== 'nlc') return { ok: false, t: 'Only for Division 1' }; if (d === 2 && key === 'nlc') { const w = n.res.nlo; return w && w.w !== n.me ? { ok: false, t: 'You would have had to win the Winter Cup' } : w ? { ok: true, t: 'Qualified as winners of the Winter Cup' } : { ok: null, t: 'Win the Winter Cup to get there' }; } return { ok: null, t: { nlm: 'Finish near the top in Split 1', nlc: n.res.nlo && n.res.nlo.w === n.me ? 'Qualified as winners of the Winter Cup' : 'Be in the top two of the ranking after Split 2', nlk: 'For places 6 to 10', nlf: 'For the top five, and the King of the Hill', nlr: d === 1 ? 'Only the last two have to play it' : 'For the top four of Division 2', nlw: 'Be one of the two finalists of your league' }[key] }; }
    if (key === 'nlf' && !done('nlk') && d === 1 && table(1).indexOf(n.me) > 4) return { ok: null, t: 'Win King of the Hill to get there' };
    const ok = inIt(key); return { ok, t: ok ? { nlu: 'Your under-18s are in', nln: 'Called up: ' + called().map(([c, ps]) => ps.map((id) => who(id).name).join(', ') + ' (' + c + ')').join(', '), nls: 'Your player: ' + ((solist(squad())[0] || {}).name || ''), nld: 'Your duo: ' + duo(me().r).map((p) => p.name).join(' and '), nlx: 'You are invited' }[key] || 'You are in' : { nlu: 'You need three players of 18 or younger', nln: 'None of your talents is called up at the moment', nlx: 'You need 1,000 fans to be invited' }[key] || 'Not qualified' };
  }

  /** the team as the match engine knows it */
  const cache = {}; let cacheKey = '';
  function teamObj(id) {
    const n = C() && C().nl; if (!n) return null; const k = cut(id), key = [n.rev, C().season, n.past ? 0 : 1].join(); if (cacheKey !== key) { Object.keys(cache).forEach((q) => delete cache[q]); cacheKey = key; } if (cache[id]) return cache[id];
    const find = (x) => n.p[x] || (n.fp || {})[x] || (n.fa || {})[x], sub = k.includes(':') ? k.slice(2) : k, kind = k.includes(':') ? k[0] : '', t = n.t[sub] || (n.ft || {})[sub], own = !n.past && sub === n.me, plus = own ? lv('camp') * 0.5 + (n.focus === 'team' ? 1.5 : 0) : 0;
    const man = (p, m) => { const f = !n.past && n.p[p.id] && me().r.includes(p.id) ? plus : 0; return { name: p.name, country: p.country, flag: p.flag, rating: clamp(Math.round((m ? mode(p, m) : p.r) + f + (p.form || 0) * 0.5), 45, 99), base: Math.round(p.r), pid: p.id, age: p.age }; }; let o = null;
    const wear = (t) => ({ tag: t.tag, color: t.color, region: LG(t.lg || n.lg).reg, logoKey: badgeOf(t.lg || n.lg, t) });
    if (kind === 'n') { const ps = (nations()[sub] || []).map(find).filter(Boolean); if (ps.length) o = { nation: true, name: sub, tag: ps[0].flag || sub.slice(0, 3).toUpperCase(), color: K.NATION_COL[sub] || COL[Math.floor(K.hash(sub) * COL.length)], region: LG(n.lg).reg, players: ps.map((p) => man(p)) }; }
    else if (kind === 's') { const p = find(sub); if (p) { const h = Object.values(n.t).concat(Object.values(n.ft || {})).find((q) => q.r.includes(sub)); o = Object.assign({ side: 1, name: p.name, club: h ? h.name : '', players: [man(p, 1)] }, h ? wear(h) : { tag: p.name.slice(0, 4).toUpperCase(), color: '#64748b', region: LG(n.lg).reg }); } }
    else if (!t) return null; else if (kind === 'y') { const ps = (youth()[sub] || []).map(find).filter(Boolean); o = Object.assign({ name: t.name + ' U18', players: ps.map((p) => man(p)) }, wear(t)); }
    else if (kind === 'd') { const ps = duo(t.r); o = Object.assign({ side: 2, club: t.name, name: ps.map((p) => p.name).join(' & '), players: ps.map((p) => man(p, 2)) }, wear(t)); }
    else o = Object.assign({ name: t.name, players: t.r.map(find).filter(Boolean).map((p) => man(p)) }, wear(t));
    if (!o) return null; const want = kind === 's' ? 1 : kind === 'd' ? 2 : 3; while (o.players.length < want) o.players.push({ name: 'Stand-in ' + (o.players.length + 1), rating: 50, flag: '' }); Object.assign(o, { id, career: true }); o.ovr = Math.round(K.E.teamStrength(o)); return (cache[id] = o);
  }
  const touch = () => { const n = C() && C().nl; if (n) n.rev = (n.rev || 0) + 1; };
  const rep = (d) => { const n = N(); if (d > 0) d *= clamp(1.05 - n.rep / 100, 0.08, 1); /* (the better known, the slower it grows) */ n.rep = clamp(Math.round((n.rep + d) * 10) / 10, 0, 100); }, fansUp = (k) => { const n = N(); n.fans = Math.max(100, Math.round(n.fans * (1 + k * (1 + 0.12 * lv('stream')) / (1 + n.fans / 9000)))); };
  const stars = (r) => (r >= 80 ? 'Household name' : r >= 60 ? 'Respected talent factory' : r >= 40 ? 'Known in the scene' : r >= 20 ? 'Up and coming' : 'Newcomer');

  function start(o) {
    const S = GEN[o.lg] || build(o.lg), c = C(), lg = LG(o.lg); let meId = o.team; const base = K.SCH(), cal = c.cal || K.CAL;
    if (o.own) { // your own project takes the last place of division 2
      const last = Object.values(S.t).filter((t) => t.div === 2 && !t.real).pop(), taken = new Set(Object.values(S.p).map((p) => p.name.toLowerCase())); last.r.forEach((x) => delete S.p[x]); Object.assign(last, { name: o.own.name, tag: o.own.tag, color: o.own.color, own: true, seed: ri(1, 9e5), r: [] }); meId = last.id;
      for (let i = 0; i < 4; i++) last.r.push(crowd(S, lg, taken, clamp(Math.round(lg.lvl - 9 + rnd(-2, 2) - (i > 2 ? 3 : 0)), 46, 80), { age: ri(15, 18), c: i < 2 || !lg.c ? home(lg) : undefined, pot: clamp(Math.round(lg.lvl + rnd(6, 19)), 60, 94) }));
    }
    const sc = schedule(c, base, cal);
    c.nl = { v: 2, lg: o.lg, me: meId, t: S.t, p: S.p, seq: S.seq, tq: S.tq, tab: {}, res: {}, hist: [], alumni: [], offers: [], tries: 3, pros: [], up: {}, focus: 'grow', spot: null, rep: o.own ? 12 : S.t[meId].div === 1 ? 34 : 22, fans: o.own ? 180 : S.t[meId].div === 1 ? 2400 : 900, cash: o.own ? 3200 : 5200, old: { sched: c.sched || null, cal: c.cal || null }, rev: 1, log: [], trophies: 0 };
    c.sched = sc.sched; c.cal = sc.cal; c.vreg = lg.reg; delete GEN[o.lg]; joinReal(); c.nl.spot = squad().slice().sort((a, b) => b.pot - a.pot)[0].id; goals();
    c.news = []; c.newsN = c.newsRead = 0; K.news('career', `You take charge of <b>${esc(me().name)}</b> in ${esc(lg.n)}. The job: find talents, let them play and get them noticed. Next to the league there are nine tournaments a year, up to the <b>Bubble World Championship</b>. And the scouts of the RLCS are watching.`); touch(); K.save();
  }
  /** the real players of Rival Rush who also play for an RLCS club: they are one and the same person, so they are not up for grabs */
  function joinReal() { const n = N(), by = {}; Object.values(C().players).forEach((p) => { if (p.team) by[p.name.toLowerCase().replace(/\.$/, '')] = p; }); Object.values(n.p).forEach((p) => { if (!p.real) return; const q = by[p.name.toLowerCase().replace(/\.$/, '')]; if (q && q.region === LG(n.lg).reg && (!p.country || q.country === p.country)) { p.rl = q.id; p.r = q.rating; p.pot = Math.max(p.r, q.pot); p.age = q.age; if (!p.country) { p.country = q.country; p.flag = q.flag; } } }); }
  function syncReal() { const n = N(); Object.values(n.p).forEach((p) => { if (!p.rl) return; const q = C().players[p.rl]; if (q && q.team) { p.r = q.rating; p.pot = Math.max(q.rating, q.pot); p.age = q.age; } else delete p.rl; }); }

  function goals() {
    const n = N(), d = me().div, g = [d === 1 ? pick([{ k: 'top5', t: 'Finish in the top five of the ranking' }, { k: 'stay', t: 'Stay in Division 1' }]) : { k: 'promo', t: 'Win promotion to Division 1' }, { k: 'young', t: 'Give two players of 18 or younger at least nine series each' }, n.rep >= 25 ? { k: 'grad', t: 'Get a talent signed by an RLCS club' } : { k: 'grow', t: 'Improve one talent by four rating points' }];
    n.goals = g; n.r0 = {}; Object.values(n.p).forEach((p) => { n.r0[p.id] = p.r; p.ser = 0; }); n.fin = null; n.grads = 0;
  }
  const goalMet = (k) => { const n = N(); return { top5: () => !!n.res.nl2d1 && me().div === 1 && table(1).slice(0, 5).includes(n.me), stay: () => !!n.next && n.next[n.me] === 1, promo: () => (n.next || {})[n.me] === 1, young: () => squad().filter((p) => p.age <= 18 && (p.ser || 0) >= 9).length + (n.youngGone || 0) >= 2, grad: () => n.grads > 0, grow: () => squad().some((p) => p.r - (n.r0[p.id] || p.r) >= 4) }[k](); };

  /* ---------------- after an event ---------------- */
  function learn(T, key) {
    const n = N(), by = {}, cup = CUP[key]; Object.values(T.stats).forEach((s) => { if (s && s.name && s.team && s.team.startsWith(PRE)) by[s.team + '|' + s.name] = s; }); const all = Object.values(by), mean = all.length ? all.reduce((x, s) => x + s.score / Math.max(1, s.gp), 0) / all.length : 350;
    const list = T.teams.map((id) => [id, (teamObj(id) || { players: [] }).players.map((p) => p.pid)]); // (first who they are: changing somebody changes the teams)
    list.forEach(([id, ps]) => { const tid = cut(id), t = n.t[tid], ser = Object.values(T.matches).filter((m) => m.result && !m.result.bye && (m.a === id || m.b === id)).length; ps.forEach((x, i) => {
      const p = n.p[x] || (n.fa || {})[x]; if (!p) return; const mine = me().r.includes(x), s = by[id + '|' + p.name], played = !!(s && s.gp), perf = played ? (s.score / s.gp - mean) / 110 : 0; if (!played && cup) return;
      if (played) { p.gp += s.gp; p.g += s.g; p.a += s.a; p.sv += s.sv; p.sc += s.score; p.ser = (p.ser || 0) + ser; p.form = clamp(Math.round((p.form * 0.4 + perf * 1.4) * 10) / 10, -4, 4); p.last = Math.round(clamp(6.4 + perf * 1.3, 3, 10) * 10) / 10; } else p.form = Math.round(p.form * 5) / 10;
      if (!p.rl) { const base = p.age <= 16 ? 1.45 : p.age === 17 ? 1.2 : p.age === 18 ? 1 : p.age === 19 ? 0.75 : p.age <= 21 ? 0.45 : 0.12, room = clamp((p.pot - p.r) / 10, 0, 1.2); p.r = clamp(Math.round((p.r + base * room * (cup ? 0.32 : 0.85) * (played ? 1 : 0.4) * clamp(0.7 + ser / 18, 0.7, 1.2) * (mine ? (1 + 0.12 * lv('coach')) * (n.focus === 'grow' ? 1.25 : 1) : 1) * clamp(1 + perf * 0.15, 0.7, 1.4)) * 100) / 100, 40, 97); }
      if (played) p.hype = clamp(p.hype + (7 + Math.max(-5, perf * 6)) * (cup ? cup.h * 0.6 : 0.8) * (mine ? (1 + 0.15 * lv('stream')) * (n.focus === 'show' ? 1.5 : 1) * (n.spot === p.id ? 1.8 : 1) : 1), 0, 100); else p.hype = Math.max(0, p.hype - 3);
      if (mine) { p.mor = clamp(p.mor + (cup ? 3 : i < 3 ? 6 : -9) + (n.spot === p.id ? 3 : 0), 0, 100); p.seen = Math.min(3, (p.seen || 0) + 0.5); if (p.promise && !cup && t && i >= 3) { p.promise = false; p.mor = clamp(p.mor - 30, 0, 100); K.news('info', `<b>${esc(p.name)}</b> was promised a place in the starting three and sat on the bench. They are not happy.`); } }
    }); });
  }
  /** a finished tournament */
  function runCup(st, userT, sim, archive) {
    const n = N(), key = st.key, X = CUP[key], ttl = title(key), mk = myKey(key), T = userT || sim(cfg(key)), list = K.placements(T), nm = (k) => (teamObj(PRE + k) || {}).name || '?', order = list.map((x) => cut(x.id)), w = cut(T.champion || PRE + order[0]), row = list.find((x) => cut(x.id) === mk), place = row ? row.place : null, calls = key === 'nln' ? called() : []; archive(T, st, null, ttl);
    const wn = nm(w), wt = (teamObj(PRE + w) || {}).tag || ''; learn(T, key); n.res[key] = { t: ttl, w, wn, wt, order: order.slice(0, 8), me: place, lab: place ? K.placeLabel(place, list) : '' }; (n.honour = n.honour || []).unshift({ s: C().season, k: key, w: wn, me: !!place && place === 1 }); n.honour = n.honour.slice(0, 90);
    if (place) {
      const good = 1 - (place - 1) / Math.max(1, order.length - 1), pay = X.cash[place - 1] || 0; if (pay) { n.cash += pay; n.log.unshift({ s: C().season, t: 'Prize money: ' + evName(key), m: pay }); } rep((good - 0.3) * X.rep); fansUp(0.02 + good * X.rep / 45);
      if (place === 1) { n.trophies++; C().trophies.push({ season: C().season, title: ttl }); K.news('trophy', `🏆 <b>${esc(nm(mk))}</b> win the ${esc(ttl)}!`); } else K.news('result', `<b>${esc(nm(mk))}</b> finish ${n.res[key].lab} at the ${esc(ttl)}. ${esc(wn)} win it.`);
      calls.forEach(([c, ps]) => ps.forEach((id) => { const p = n.p[id]; if (p) K.news('academy', `<b>${esc(p.name)}</b> played for ${esc(c)} at the Talents Nations Cup${p.last ? `, average mark ${p.last.toFixed(1)}` : ''}.`); }));
    } else if (/^(nlo|nlm|nlc|nlw|nln)$/.test(key)) K.news('info', `<b>${esc(wn)}</b> win the ${esc(ttl)}.`);
    if (key === 'nlo' && w === n.me) K.news('info', `The Winter Cup win takes you to the <b>Bubble World Cup</b>${city('nlc') ? ' in ' + esc(city('nlc')) : ''}.`); touch();
  }
  /** a finished league event (js/career.js, runStep). userT: the one you played or watched, else it is simulated here */
  function run(st, userT, sim, archive) {
    if (CUP[st.key]) { runCup(st, userT, sim, archive); return; }
    const n = N(), key = st.key, sp = key === 'nl1' || key === 'nl2', out = [], myDiv = me().div;
    (sp ? [1, 2] : [0]).forEach((d) => {
      const my = sp ? d === myDiv : true, T = my && userT ? userT : sim(cfg(key, d)), list = K.placements(T), ttl = sp ? title(key).replace(/Division \d/, 'Division ' + d) : title(key); if (my) archive(T, st, null, ttl);
      const ids = list.map((x) => cut(x.id)), order = sp ? T.stages[0] && K.E.groupTable(T, T.stages[0].id, 0).map((r) => { const id = cut(r.id), z = tab()[id] = tab()[id] || { pts: 0, gd: 0, w: 0, l: 0 }; z.gd += (r.gw || 0) - (r.gl || 0); z.w += r.w || 0; z.l += r.l || 0; return id; }) : ids;
      if (sp) order.forEach((id, i) => { tab()[id].pts += POINTS[i]; (tab()[id].pl = tab()[id].pl || {})[key] = i + 1; }); learn(T, key);
      const place = order.indexOf(n.me) + 1, pay = place ? ((key === 'nlf' ? CASH.fin : sp ? CASH.split : [])[place - 1] || 0) * (d === 2 ? 0.5 : 1) : 0; if (pay) { n.cash += Math.round(pay); n.log.unshift({ s: C().season, t: 'Prize money: ' + EV[key].name, m: Math.round(pay) }); }
      n.res[key + (sp ? 'd' + d : '')] = { t: ttl, w: cut(T.champion || PRE + order[0]), order, me: place || null }; if (!sp) n.res[key].w = cut(T.champion || PRE + order[0]); out.push({ d, order, place, T, my });
    });
    const m = out.find((x) => x.my), win = m && m.place === 1, nm = esc(me().name);
    if (m && m.place) {
      const total = m.order.length, good = 1 - (m.place - 1) / Math.max(1, total - 1); rep((good - 0.45) * (sp ? 5 : key === 'nlf' ? 9 : 4) * (myDiv === 1 ? 1 : 0.7)); fansUp(0.04 + good * (key === 'nlf' ? 0.35 : 0.16));
      const spon = Math.round((600 + n.rep * 22 + Math.sqrt(n.fans) * 9) / 10) * 10; n.cash += spon; n.log.unshift({ s: C().season, t: 'Sponsors and stream', m: spon });
      if (win) { n.trophies++; C().trophies.push({ season: C().season, title: title(key) }); K.news('trophy', `🏆 <b>${nm}</b> win the ${esc(title(key))}!`); } else K.news('result', `<b>${nm}</b> finish ${K.E.ordinal(m.place)} in the ${esc(title(key))}.`);
      n.res[key + (sp ? 'd' + myDiv : '')].lab = K.E.ordinal(m.place); const top = squad().filter((p) => p.last && p.age <= TALENT).sort((a, b) => b.last - a.last)[0]; if (top && top.last >= 7) K.news('academy', `<b>${esc(top.name)}</b> (${top.age}) caught the eye in the ${esc(EV[key].name)}: average mark ${top.last.toFixed(1)}. More people know the name now.`);
    } else { const w = n.t[n.res[key].w]; if (w) K.news('info', `<b>${esc(w.name)}</b> ${key === 'nlk' ? 'are King of the Hill and go to the Finals' : key === 'nlf' ? 'are the champions of ' + esc(LG(n.lg).n) : 'win the relegation bracket'}.`); }
    if (key === 'nlf') { n.champ = n.t[n.res.nlf.w].name; n.fin = n.res.nlf.me; }
    if (key === 'nlr') { const f = n.res.nlr.order, up = f.slice(0, 2), t1 = table(1); n.next = {}; Object.values(n.t).forEach((t) => { n.next[t.id] = t.div; }); f.forEach((id) => { n.next[id] = up.includes(id) ? 1 : 2; }); void t1; const a = up.map((x) => esc(n.t[x].name)).join('</b> and <b>'); K.news('info', `Next season in Division 1: <b>${a}</b>.`); }
    n.tries = Math.min(4, n.tries + 1); n.pros = []; leavers(); aiSigned(); touch();
  }
  /** unhappy players go */
  function leavers() { const n = N(); squad().slice().forEach((p) => { if (p.mor <= 8 && squad().length > 3) { drop(p.id); K.news('transfer', `<b>${esc(p.name)}</b> leaves the project: too little playing time.`); rep(-2); } }); }
  function drop(id, gone) { const n = N(), t = me(); t.r = t.r.filter((x) => x !== id); if (!gone && n.fa && n.p[id] && !n.p[id].rl) { const p = n.p[id]; p.kind = 'ex'; p.promise = false; p.at = C().step; n.fa[id] = p; (n.nope = n.nope || {})[id] = C().season; } delete n.p[id]; n.offers = n.offers.filter((o) => o.id !== id); if (n.spot === id) n.spot = t.r[0] || null; touch(); }

  /* ---------------- the market: bubble players and newcomers ----------------
     Who is free lives in C.nl.fa: newcomers nobody has heard of, bubble players between the RLCS and the ladder, and players without an RLCS club. Players of the
     other league teams can be talked to as well, for a small compensation. Nobody comes for money: they look at your name, your level and the place you offer. */
  const FREE = 24, KIND = { new: 'Newcomer', bub: 'Bubble player', rl: 'Without an RLCS club', team: 'In a team', ex: 'Free again' };
  function stock(first) {
    const n = N(), lg = LG(n.lg); n.fa = n.fa || {}; const l = () => Object.values(n.fa), taken = new Set(Object.values(n.p).concat(l()).map((p) => p.name.toLowerCase()));
    // players without an RLCS club, from the real market of this career
    const out = (C().fa || []).map((id) => C().players[id]).filter((p) => p && p.region === lg.reg && p.age <= 24 && p.rating >= lg.lvl - 9 && (!lg.c || lg.c.includes(p.country) || Math.random() < 0.15) && !taken.has(p.name.toLowerCase()) && !l().some((x) => x.from === p.id)).sort(() => Math.random() - 0.5);
    while (out.length && l().filter((p) => p.kind === 'rl').length < 6) { const p = out.pop(); taken.add(p.name.toLowerCase()); person({ get seq() { return n.seq; }, set seq(v) { n.seq = v; }, p: n.fa }, { name: p.name, country: p.country, r: p.rating, pot: Math.max(p.rating + 1, p.pot), age: p.age, x: { kind: 'rl', from: p.id, hype: ri(12, 30), at: C().step } }); }
    const S = { seq: n.seq, p: n.fa }; let guard = 0;
    while (Object.keys(n.fa).length < FREE && guard++ < 60) { const bub = l().filter((p) => p.kind === 'bub').length < 9; if (bub) { const age = ri(17, 22); crowd(S, lg, taken, clamp(Math.round(lg.lvl + rnd(-4, 6)), 50, 82), { age, x: { kind: 'bub', hype: ri(8, 26), at: C().step } }); } else { const age = ri(14, 17); crowd(S, lg, taken, clamp(Math.round(lg.lvl - rnd(4, 15)), 42, 74), { age, pot: clamp(Math.round(lg.lvl + 1 + Math.pow(Math.random(), 1.7) * 24), 58, 95), x: { kind: 'new', at: C().step } }); } }
    n.seq = S.seq; Object.values(n.fa).forEach((p) => { if (p.r >= p.pot) p.pot = Math.min(97, Math.round(p.r) + 1); }); void first;
  }
  /** a step of the calendar: some find a team elsewhere, new ones show up */
  function marketDay() {
    const n = N(); if (!n.fa) { stock(true); return; } Object.values(n.fa).forEach((p) => { if (p.from && !(C().players[p.from] && C().fa.includes(p.from))) { delete n.fa[p.id]; return; } const q = p.from && C().players[p.from]; if (q) p.r = q.rating; else if (p.r < p.pot) p.r = Math.round((p.r + (p.age <= 18 ? 0.12 : 0.05)) * 100) / 100; if (C().step !== p.at && Math.random() < (p.boom ? 0 : 0.1)) { if (p.kind === 'bub' && Math.random() < 0.5) hire(p); else delete n.fa[p.id]; } }); stock();
  }
  /** another league team takes a free player, if they are better than their weakest starter */
  function hire(p) { const n = N(), l = Object.values(n.t).filter((t) => t.id !== n.me).map((t) => [t, t.r.slice(0, 3).map((x) => n.p[x]).filter((q) => !q.rl).sort((a, b) => a.r - b.r)[0]]).filter(([, q]) => q && p.r > q.r + 1); if (!l.length) { delete n.fa[p.id]; return; } const [t, q] = pick(l); take(p); t.r[t.r.indexOf(q.id)] = p.id; delete n.p[q.id]; q.kind = 'ex'; q.at = C().step; n.fa[q.id] = q; K.news('transfer', `<b>${esc(p.name)}</b> signs for ${esc(t.name)}. <b>${esc(q.name)}</b> has to go and is free.`); }
  /** out of the pool and into the league */
  function take(p) { const n = N(); delete n.fa[p.id]; if (p.from) { const q = C().players[p.from]; if (q) { C().fa = C().fa.filter((x) => x !== p.from); C().shortlist = (C().shortlist || []).filter((x) => x !== p.from); delete C().players[p.from]; } delete p.from; } p.gp = p.g = p.a = p.sv = p.sc = 0; n.p[p.id] = p; n.r0[p.id] = p.r; p.ser = 0; }
  const teamOf = (id) => Object.values(N().t).find((t) => t.r.includes(id)) || null;
  /** what it takes: { cost, start (wants to be promised a place), need (reputation), ok, why } */
  function terms(p) {
    const n = N(), t = n.p[p.id] ? teamOf(p.id) : null, start = !!t && t.r.indexOf(p.id) < 3, val = p.r + (p.pot - p.r) * 0.22, mine = avg(n, me()), lvl = LG(n.lg).lvl, third = Math.min(...squad().slice(0, 3).map((q) => q.r)), j = K.hash('deal' + p.id + C().season);
    const need = clamp(Math.round((val - (mine * 0.15 + lvl * 0.85)) * 4.2 + 13 + j * 16 + Math.max(0, p.pot - 83) * 3.4 + (start ? 22 : 0) + (t && t.div < me().div ? 12 : 0) - (p.kind === 'ex' ? 8 : 0)), 0, 95), cost = Math.round((t ? 200 + Math.pow(Math.max(0, p.r - 52), 1.7) * 5 * (start ? 1.5 : 1) + Math.max(0, p.pot - p.r) * 35 : p.kind === 'new' ? 0 : Math.max(0, p.r - lvl + 5) * 70) / 50) * 50;
    const no = p.rl ? 'Plays for an RLCS club' : n.rep < need ? `Not interested yet: you need a reputation of ${need}` : n.cash < cost ? 'Not enough money' : (n.nope || {})[p.id] === C().season ? 'Just left your team' : '', why = no || (me().r.length >= CAP ? 'Your squad is full' : ''); return { join: !no, t, start: p.r > third - 1.5 || (p.pot >= 84 && p.r >= lvl - 8), need, cost, ok: !why, why };
  }
  /** the level of a weaker RLCS starter in this region: from here on a call is realistic */
  let gate = { k: '' }; const rlcsLevel = () => { const c = C(), k = c.season + '|' + c.step + '|' + LG(N().lg).reg; if (gate.k !== k) { const l = Object.values(c.teams).filter((t) => t.region === LG(N().lg).reg && t.roster.length >= 3).map((t) => Math.min(...t.roster.slice(0, 3).map((x) => (c.players[x] || {}).rating || 60))).sort((a, b) => a - b); gate = { k, v: l.length ? l[Math.floor(l.length * 0.6)] : 70 }; } return gate.v; };
  const near2 = (p) => { const d = Math.round(p.r) - rlcsLevel(); return p.rl ? '' : d >= 0 ? '<i class="nr-lv on">RLCS level</i>' : d >= -4 && p.pot > p.r + 1 ? '<i class="nr-lv">Close to the RLCS</i>' : ''; };
  function marketHTML() {
    const n = N(), ui = K.api().state.ui, f = ui.nrMk || 'all', q = (ui.nrMq || '').trim().toLowerCase(), so = ui.nrMs || 'fit'; if (!n.fa) stock(true);
    const free = Object.values(n.fa), teams = Object.values(n.p).filter((p) => !p.rl && !me().r.includes(p.id)), all = free.concat(teams), F = { all: ['Everyone', () => true], new: ['Newcomers', (p) => p.kind === 'new' && !n.p[p.id] || p.age <= 16], bub: ['Bubble players', (p) => !n.p[p.id] && p.kind !== 'new'], team: ['In other teams', (p) => !!n.p[p.id]], can: ['Would join you', (p) => terms(p).join] };
    const hi = (p) => pot(p)[1], S = { fit: ['Best for you', (a, b) => fit(b) - fit(a)], r: ['Rating now', (a, b) => b.r - a.r], pot: ['How far they can go', (a, b) => hi(b) - hi(a)], age: ['Youngest', (a, b) => a.age - b.age || b.r - a.r], cost: ['Cheapest', (a, b) => terms(a).cost - terms(b).cost || b.r - a.r] }, fit = (p) => { const z = terms(p), m = (pot(p)[0] + hi(p)) / 2; return (z.join ? 12 : 0) + p.r * 0.5 + m * 0.6 - p.age * 0.6 - z.cost / 900; };
    const list = all.filter(F[f][1]).filter((p) => !q || (p.name + ' ' + p.country + ' ' + ((teamOf(p.id) || {}).name || '')).toLowerCase().includes(q)).sort(S[so][1]), lim = ui.nrMa ? 500 : 24;
    return `<section class="fc-panel"><div class="fc-panel-body"><div class="sq-head"><h3 class="fc-h">Talent market</h3><span class="sq-meta">${money(n.cash)} in the bank · ${me().r.length} of ${CAP} places · reputation ${Math.round(n.rep)}</span></div><p class="help">Only bubble players and newcomers here, nobody from the RLCS. They do not come for money: they look at your name and at the place you can offer. Give them a stage, and the RLCS clubs come to you.</p>
        <div class="gal-tools nr-mt"><input class="input" id="nrMq" placeholder="Search a player, country or team" aria-label="Search a player, country or team" value="${esc(ui.nrMq || '')}" autocomplete="off" /><div class="seg" role="group" aria-label="Show">${Object.entries(F).map(([k, [t]]) => `<button class="${k === f ? 'active' : ''}" aria-pressed="${k === f}" data-action="nr-mk" data-v="${k}">${t}</button>`).join('')}</div><label class="nr-so"><span>Sort by</span><select class="input" id="nrMs">${Object.entries(S).map(([k, [t]]) => `<option value="${k}"${k === so ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>
        <div class="nr-mks">${list.slice(0, lim).map((p) => { const z = terms(p), [a, b] = pot(p), g = p.kind === 'new' && !z.t; return `<button class="nr-m${z.join ? ' ok' : ''}" data-action="nr-talk" data-v="${p.id}">${K.avatar(p, 'sm')}<span class="nr-mn"><b>${p.flag || ''} ${esc(p.name)} ${near2(p)}${upOf(p)}</b><small>${ageOf(p)} years · ${z.t ? esc(z.t.name) + ' · Division ' + z.t.div : KIND[p.kind || 'new']}${need2() && !elig(p) ? ' · guest place' : ''}</small></span><span class="nr-mv"><b>${Math.round(p.r)}</b><small>now</small></span><span class="nr-mv${g ? ' g' : ''}"><b>${a}–${b}</b><small>can reach</small></span><span class="nr-mv"><b>${z.cost ? money(z.cost) : 'Free'}</b><small>${z.t ? 'to their team' : z.cost ? 'for setup and travel' : 'no costs'}</small></span><span class="nr-ms">${z.join ? 'Would join' : esc(z.why.replace(/: you need a reputation of (\d+)/, ' (reputation $1)'))}</span></button>`; }).join('') || '<p class="help">Nobody like that on the market right now. New players show up after every date in the calendar.</p>'}</div>${list.length > lim ? `<div class="action-row">${btn('nr-mall', '', `Show all ${list.length}`)}</div>` : ''}</div></section>
      `;
  }
  function bindMarket(app) { const ui = K.api().state.ui, q = app.querySelector('#nrMq'), s = app.querySelector('#nrMs'); let t = 0; if (q) q.addEventListener('input', () => { ui.nrMq = q.value; clearTimeout(t); t = setTimeout(() => { if (!q.isConnected) return; const at = q.selectionStart, had = document.activeElement === q; K.api().render(); const z = document.getElementById('nrMq'); if (z && had) { z.focus(); z.setSelectionRange(at, at); } }, 160); }); if (s) s.addEventListener('change', () => { ui.nrMs = s.value; K.api().render(); const z = document.getElementById('nrMs'); if (z) z.focus(); }); }
  const onMarket = (id) => { const n = N(); return (n.fa || {})[id] || (n.p[id] && !me().r.includes(id) ? n.p[id] : null); };
  function talk(id) {
    const n = N(), p = onMarket(id); if (!p) return; const z = terms(p), [a, b] = pot(p), own = squad().slice(0, 3).sort((x, y) => x.r - y.r)[0], r = Math.round(p.r), lvl = rlcsLevel();
    const say = !z.ok ? '' : z.start ? 'Will only come for a place in the starting three at the next league event. Break the promise and the mood sinks.' : 'Happy to start on the bench and learn. Without any playing time that will not last forever.';
    K.api().openModal(`${K.api().modalHead(p.name, `${p.flag || ''} ${esc(p.country || 'Country unknown')} · ${ageOf(p)} years · ${z.t ? esc(z.t.name) : KIND[p.kind || 'new']}`)}<div class="modal-body nr-talk"><div class="nr-nums"><div><small>Rating now</small><b>${r}</b></div><div><small>Can reach</small><b>${p.rl ? '—' : a + '–' + b}</b></div><div><small>Your weakest starter</small><b>${own ? Math.round(own.r) : '—'}</b></div><div><small>RLCS level here</small><b>${lvl}</b></div></div>
        <ul class="nr-goals"><li class="${n.rep >= z.need ? 'ok' : 'no'}">${n.rep >= z.need ? `✓ ${z.need > 0 ? 'Your reputation is good enough' : 'Would play for anybody who gives them a chance'}` : `✗ Wants a team with a reputation of ${z.need}. You have ${Math.round(n.rep)}`}</li><li class="${n.cash >= z.cost ? 'ok' : 'no'}">${n.cash >= z.cost ? '✓' : '✗'} ${z.cost ? `${money(z.cost)} ${z.t ? 'compensation for ' + esc(z.t.name) : 'for a better setup and travel'}. You have ${money(n.cash)}` : 'Costs nothing'}</li>${need2() && !elig(p) ? '<li>Guest place: does not count as one of your two starters from the league’s countries</li>' : ''}</ul>${say ? `<p>${say}</p>` : ''}${z.ok || p.rl ? '' : `<p class="nr-warn">${esc(z.why)}.</p>`}</div>
      <div class="modal-foot"><button class="btn" data-action="close-modal">Not now</button>${btn('nr-deal', p.id, z.start ? 'Sign, promise a start' : 'Sign', { c: 'primary', off: !z.ok })}</div>`, { size: 'md' });
  }
  function deal(id) {
    const n = N(), p = onMarket(id), t = me(); if (!p) return false; const z = terms(p); if (!z.ok) { K.api().toast(z.why + '.'); return false; }
    n.cash -= z.cost; if (z.cost) n.log.unshift({ s: C().season, t: p.name + (z.t ? ' from ' + z.t.name : ''), m: -z.cost });
    if (z.t) { // their team finds somebody else: the best free player who fits, or a new face
      const lg = LG(n.lg), at = z.t.r.indexOf(p.id), sub = Object.values(n.fa).filter((x) => !x.from && x.r <= p.r + 1 && x.r >= p.r - 9).sort((a, b) => b.r - a.r)[0]; if (sub) { take(sub); z.t.r[at] = sub.id; } else { z.t.r[at] = crowd(n, lg, new Set(Object.values(n.p).map((x) => x.name.toLowerCase())), clamp(Math.round(p.r - rnd(2, 6)), 45, 80), { age: ri(16, 19) }); n.r0[z.t.r[at]] = n.p[z.t.r[at]].r; }
      p.gp = p.g = p.a = p.sv = p.sc = 0; p.ser = 0; n.r0[p.id] = p.r;
    } else take(p);
    p.promise = z.start; p.mor = 78; delete p.kind; delete p.last; t.r.push(p.id); K.news('transfer', `<b>${esc(p.name)}</b> (${ageOf(p)}) joins ${esc(t.name)}${z.t ? ' from ' + esc(z.t.name) : ''}${z.start ? ' and is promised a starting place' : ''}.`); K.api().toast(`${p.name} joins your team.`); touch(); return true;
  }

  /* ---------------- up to the RLCS ---------------- */
  /** the best RLCS club that has use for this player, or null */
  function suitor(p) {
    const n = N(), T = C().teams, reg = LG(n.lg).reg, val = p.r + (p.pot - p.r) * 0.25, l = Object.keys(T).filter((id) => { const t = T[id]; if (id === C().user || (t.region !== reg && Math.random() > 0.06) || (t.roster || []).length < 3) return false; const third = Math.min(...t.roster.slice(0, 3).map((x) => (C().players[x] || {}).rating || 60)); return val >= third - 1 && p.r >= third - 5; }).sort((a, b) => K.ovr(b) - K.ovr(a));
    return l.length ? l[Math.floor(Math.random() * Math.min(5, l.length))] : null;
  }
  const chance = (p) => clamp((p.hype - 28) / 180 + (p.r - 70) / 60 + (p.pot - 84) / 100 + N().rep / 700 + 0.02, 0, 0.24) * Math.max(0.05, 1 - 0.4 * (N().grads || 0)); // (after two or three in a season the phone goes quiet)
  function scouts() {
    const n = N(); squad().forEach((p) => { if (p.rl || p.age < 15 || n.offers.some((o) => o.id === p.id) || n.offers.length >= 3 || (n.block || {})[p.id] === C().season) return; if (Math.random() > chance(p)) return; const cid = suitor(p); if (!cid) return;
      const t = C().teams[cid], third = Math.min(...t.roster.slice(0, 3).map((x) => (C().players[x] || {}).rating || 60)), role = p.r >= third ? 'starter' : 'substitute', fee = Math.max(800, Math.round((K.salaryFor(Math.round(p.r)) * 0.3 + p.hype * 45 + (p.pot - p.r) * 70) / 100) * 100); n.offers.push({ id: p.id, cid, fee, role, at: C().step }); K.news('transfer', `📞 <b>${esc(t.name)}</b> want to take <b>${esc(p.name)}</b> (${p.age}) to the RLCS as a ${role}. They offer ${money(fee)} as a training compensation.`, { nl: 1 });
      K.api().toast(`${t.name} want to sign ${p.name}. See the Talents tab.`); });
  }
  function promote(o) {
    const n = N(), p = n.p[o.id], t = C().teams[o.cid]; if (!p || !t) return; const lg = LG(n.lg);
    const pid = K.addPlayer({ name: p.name, country: p.country || lg.c && lg.c[0] || '', flag: p.flag, region: lg.reg, age: p.age, ageKnown: true, rating: Math.round(p.r), pot: Math.max(Math.round(p.r), p.pot), curve: 'normal', talent: n.me });
    while (t.roster.length >= 4) { const out = t.roster.slice().sort((a, b) => C().players[a].rating - C().players[b].rating)[0]; K.removeFromTeam(out); C().fa.push(out); }
    K.joinTeam(pid, o.cid, K.salaryFor(Math.round(p.r)), 2); if (o.role === 'starter') { t.roster = t.roster.filter((x) => x !== pid); const i = t.roster.slice(0, 3).reduce((b, x, k) => (C().players[x].rating < C().players[t.roster[b]].rating ? k : b), 0); t.roster.splice(i, 0, pid); }
    n.alumni.unshift({ pid, name: p.name, flag: p.flag, to: t.name, cid: o.cid, s: C().season, fee: o.fee, r: Math.round(p.r), age: p.age, w: 0 }); n.grads = (n.grads || 0) + 1; if (p.age <= 18 && (p.ser || 0) >= 9) n.youngGone = (n.youngGone || 0) + 1; n.cash += o.fee; n.log.unshift({ s: C().season, t: p.name + ' to ' + t.name, m: o.fee }); rep(6 + (K.ovr(o.cid) >= 80 ? 4 : 0)); fansUp(0.2);
    K.news('trophy', `🚀 <b>${esc(p.name)}</b> makes it to the RLCS: from ${esc(me().name)} to <b>${esc(t.name)}</b>. That is what this project is for.`); drop(p.id, true); K.bump(); touch();
  }
  /** other teams' talents move up as well, and new ones come in */
  function aiSigned() {
    const n = N(), lg = LG(n.lg), taken = new Set(Object.values(n.p).map((p) => p.name.toLowerCase())); Object.values(n.t).forEach((t) => { if (t.id === n.me) return; t.r.slice().forEach((x) => { const p = n.p[x]; if (p.rl || p.r < 74 || Math.random() > (p.bo && p.r >= 82 ? 0.4 : 0.05)) return; const cid = suitor(p); if (!cid) return; const T = C().teams[cid], pid = K.addPlayer({ name: p.name, country: p.country, flag: p.flag, region: lg.reg, age: p.age, ageKnown: true, rating: Math.round(p.r), pot: Math.max(Math.round(p.r), p.pot), curve: 'normal' }); if (p.bo) C().players[pid].bo = p.bo; while (T.roster.length >= 4) { const out = T.roster.slice().sort((a, b) => C().players[a].rating - C().players[b].rating)[0]; K.removeFromTeam(out); C().fa.push(out); } K.joinTeam(pid, cid, K.salaryFor(Math.round(p.r)), 2); t.r[t.r.indexOf(x)] = crowd(n, lg, taken, clamp(Math.round(p.r - rnd(5, 10)), 48, 80), { age: ri(15, 18) }); delete n.p[x]; K.news('transfer', `${esc(T.name)} sign <b>${esc(p.name)}</b> from ${esc(t.name)} (${esc(lg.n)}).`); K.bump(); }); });
  }
  /** every step of the calendar: scouts look, talents train a little, unanswered offers run out */
  function onStep() {
    const n = N(); if (!n) return; syncReal(); squad().forEach((p) => { if (!p.rl && p.r < p.pot) p.r = Math.round((p.r + (p.age <= 18 ? 0.1 : 0.05) * (1 + 0.15 * lv('coach'))) * 100) / 100; p.hype = Math.max(Math.min(p.hype, 6), p.hype - 0.55); });
    n.offers = n.offers.filter((o) => { if (o.late || C().step - o.at <= 5) return true; const p = n.p[o.id]; if (p) K.news('info', `${esc((C().teams[o.cid] || {}).name || 'The RLCS club')} could not wait any longer for an answer about ${esc(p.name)}.`); return false; }); scouts(); marketDay(); touch();
  }
  /** an RLCS event is over: did any of your former talents do well? */
  function onEvent(T, st, region, ttl, list) {
    const n = N(); if (!n || !n.alumni.length) return; const big = /^(major|worlds|kickoff|ewc)$/.test(st.type); list.forEach(({ id, place }) => { const t = C().teams[id]; if (!t || place > (big ? 4 : 1)) return; n.alumni.forEach((a) => { if (!t.roster.slice(0, 3).includes(a.pid)) return; if (place === 1) { a.w++; rep(big ? 6 : 2); fansUp(big ? 0.25 : 0.06); K.news('trophy', `🌟 Your former talent <b>${esc(a.name)}</b> wins the ${esc(ttl)} with ${esc(t.name)}!`); } else { rep(1.5); K.news('info', `🌟 Your former talent <b>${esc(a.name)}</b> finishes ${K.E.ordinal(place)} at the ${esc(ttl)} with ${esc(t.name)}.`); } }); });
  }
  /** who exploded in another league does not stay below the RLCS for long */
  function starsLeave() { const n = N(); Object.values(n.ft || {}).forEach((t) => t.r.slice().forEach((x) => { const p = n.fp[x]; if (!p || !p.bo || p.r < 82) return; const x2 = LG(t.lg), T = C().teams, low = (id) => T[id].roster.map((q) => C().players[q]).filter((q) => q && !q.pro).sort((a, b) => a.rating - b.rating)[0], l = Object.keys(T).filter((id) => T[id].region === x2.reg && T[id].roster.length >= 3 && low(id) && low(id).rating < p.r - 2).sort((a, b) => K.ovr(b) - K.ovr(a)).slice(0, 6); if (!l.length) return; const cid = pick(l), out = low(cid), r = Math.round(p.r), pid = K.addPlayer({ name: p.name, country: p.country, flag: p.flag, region: x2.reg, age: p.age, ageKnown: true, rating: r, pot: Math.max(r, p.pot), curve: 'normal' }); C().players[pid].bo = p.bo; if (T[cid].roster.length >= 4) { K.removeFromTeam(out.id); C().fa.push(out.id); } K.joinTeam(pid, cid, K.salaryFor(r), 2); t.r[t.r.indexOf(x)] = crowd({ get seq() { return n.seq; }, set seq(v) { n.seq = v; }, p: n.fp }, x2, new Set(Object.values(n.fp).concat(Object.values(n.p)).map((q) => q.name.toLowerCase())), clamp(r - 18, 50, 80), { age: ri(15, 18) }); delete n.fp[x]; K.news('transfer', `${esc(T[cid].name)} bring <b>${esc(p.name)}</b> (${r}) from ${esc(t.name)} (${esc(x2.n)}) to the RLCS.`); K.bump(); })); }
  function onReview() {
    const n = N(); if (!n) return; n.offers.filter((o) => o.late).forEach(promote); n.offers = []; n.goalRes = n.goals.map((g) => ({ t: g.t, ok: !!goalMet(g.k) })); const ok = n.goalRes.filter((g) => g.ok).length; rep(ok * 4 - 4); const bonus = ok * 900; n.cash += bonus; if (bonus) n.log.unshift({ s: C().season, t: `Goals reached: ${ok} of ${n.goals.length}`, m: bonus });
    n.hist.unshift({ s: C().season, div: me().div, rank: table(me().div).indexOf(n.me) + 1, fin: n.fin, grads: n.grads || 0, ok, rep: Math.round(n.rep), champ: n.champ || '—' }); n.up2 = n.next && n.next[n.me] !== me().div ? (n.next[n.me] === 1 ? 'up' : 'down') : '';
    starsLeave(); n.job = null; if (n.rep >= 60 && n.alumni.length >= 3 && n.hist.length >= 2) { const T = C().teams, l = Object.keys(T).filter((id) => T[id].region === LG(n.lg).reg && K.ovr(id) >= 66 && K.ovr(id) <= 72 + n.rep / 8).sort(() => Math.random() - 0.5); n.jobs = l.slice(0, 3); } else n.jobs = [];
  }
  function onNewSeason() {
    const n = N(); if (!n) return; const lg = LG(n.lg), taken = new Set(Object.values(n.p).map((p) => p.name.toLowerCase()));
    if (n.next) Object.keys(n.next).forEach((k) => { if (n.t[k]) n.t[k].div = n.next[k]; }); Object.values(n.p).forEach((p) => { p.age++; p.gp = p.g = p.a = p.sv = p.sc = 0; p.form = 0; p.hype = Math.round(p.hype * 0.75); if (p.age >= 24 && !p.rl) p.r = Math.max(45, p.r - rnd(0, 1)); });
    Object.values(n.t).forEach((t) => { if (t.id === n.me) return; t.r = t.r.map((x) => { const p = n.p[x]; if (p.rl || p.boom || (p.age < 23 && Math.random() > 0.14)) return x; const old = p.r; delete n.p[x]; return crowd(n, lg, taken, clamp(Math.round(old - rnd(1, 7)), 48, 82), { age: ri(15, 18) }); }); const goal = lg.lvl - (t.div === 2 ? 5.5 : 0); t.r.forEach((x) => { const p = n.p[x]; if (!p.rl) p.r = Math.round((p.r + clamp((goal - avg(n, t)) * 0.25, -1.2, 1.6)) * 100) / 100; }); });
    if (n.fa) Object.values(n.fa).forEach((p) => { p.age++; if (p.age >= 24 || (p.kind === 'ex' && Math.random() < 0.5)) delete n.fa[p.id]; else if (p.kind === 'new' && p.age >= 18) p.kind = 'bub'; }); abroadYear(); if (C().sched) { const z = schedule(C(), n.old.sched || K.BASE, n.old.cal || K.CAL); C().sched = z.sched; C().cal = z.cal; } Object.assign(n, { nope: {}, tab: {}, res: {}, next: null, tries: 3, pros: [], block: {}, champ: null, youngGone: 0 }); syncReal(); goals(); K.news('career', n.up2 === 'up' ? `<b>${esc(me().name)}</b> start the season in Division 1!` : n.up2 === 'down' ? `<b>${esc(me().name)}</b> have to fight their way back from Division 2.` : `A new season of ${esc(lg.n)} begins.`); touch();
  }
  /** you take an RLCS job (at the start of the next season): from here on it is a normal manager career */
  function takeJob() { const n = N(), c = C(); if (!n || !n.job || !c.teams[n.job]) return false; const t = c.teams[n.job]; c.viewer = undefined; c.user = n.job; if (n.old.sched) c.sched = n.old.sched; else delete c.sched; if (n.old.cal) c.cal = n.old.cal; else delete c.cal; n.past = true; c.board = 60; delete c.vreg; K.news('career', `From grassroots to the RLCS: you leave ${esc(n.t[n.me].name)} and take over <b>${esc(t.name)}</b>.`); return true; }

  /* ---------------- screens ---------------- */
  const badge = (id, s) => K.api().badge(teamObj(PRE + id), s || 'sm'), bar = (v, cls, l) => `<span class="nr-bar ${cls || ''}" title="${l} ${Math.round(v)} of 100"><i style="width:${clamp(v, 2, 100)}%"></i></span>`;
  const btn = (a, v, t, o) => `<button class="btn ${(o && o.c) || ''}" data-action="${a}" data-v="${esc(v == null ? '' : v)}"${o && o.off ? ' disabled' : ''}${o && o.t ? ` title="${esc(o.t)}"` : ''}>${t}</button>`;
  const nextKey = () => { const l = K.SCH(); return l.find((x, k) => k >= C().step && x.type === 'nl' && (k === C().step || n0() || chanceOf(x.key).ok !== false)) || null; }, n0 = () => !!N().all;
  /** does the calendar stop here? at everything you are in, or at every event if you want to see them all */
  const stop = (key) => n0() || inIt(key);
  const when = (key) => { const r = K.calRange(K.SCH().find((x) => x.key === key) || {}); return r ? K.fmtDate(r[0]) + (r[1] !== r[0] ? ' – ' + K.fmtDate(r[1]) : '') : ''; };
  const live = () => { const T = K.api().state.T; return !!(T && T.career && T.career.season === C().season && T.career.step === C().step && !T.career.recorded); };
  /** the card in the Season tab's side column, and at the top of Central, for a league event */
  function nextHTML(st) {
    const n = N(), cup = CUP[st.key], mk = myKey(st.key), on = inIt(st.key), l = field(st.key), ok = lineOk() || (!!cup && st.key !== 'nlo' && st.key !== 'nlm' && st.key !== 'nlc' && st.key !== 'nlw' && st.key !== 'nlx'), ch = cup ? chanceOf(st.key) : null, tg = (x) => { const o = teamObj(PRE + x) || {}; return o.nation ? x.slice(2) : o.side ? o.name : o.tag; }; return `<p><b>${esc(title(st.key))}</b></p><p class="help">${cup ? cup.d + ' ' : ''}${about(st.key)}.</p>${cup && on ? `<p class="nr-in">${esc(ch.t)}</p>` : ''}${on ? '' : cup ? `<p class="help">${esc(ch.t)}. You can watch it or simulate it.</p>` : `<p class="help">Your team is not in it${st.key === 'nlk' ? (table(1).slice(0, 5).includes(n.me) ? ': you are already through to the Finals' : '') : st.key === 'nlr' && me().div === 1 ? ': you are safe' : ''}. You can watch it or simulate it.</p>`}
      <div class="nr-field">${l.slice(0, 20).map((x) => `<span class="${x === mk ? 'me' : ''}">${badge(x)}<b>${esc(tg(x))}</b></span>`).join('')}${l.length > 20 ? `<span><b>and ${l.length - 20} more</b></span>` : ''}</div>${on && !ok ? `<p class="nr-warn">${squad().length < 3 ? 'You need three players. Find some in the Market tab.' : 'Two of your three starters have to come from the league’s countries.'}</p>` : ''}
      <div class="action-row">${live() ? btn('resume', '', 'Resume event ' + ic('right'), { c: 'primary' }) + btn('career-sim-rest', '', 'Simulate the rest') : btn('career-play', '', ic('play') + (on ? ' Play ' : ' Watch ') + esc(st.short), { c: 'primary', off: on && !ok }) + btn('career-sim', '', 'Simulate', { off: on && !ok })}</div>`;
  }
  const playerCard = (p, i) => { const n = N(), [a, b] = pot(p), o = n.offers.find((x) => x.id === p.id), d = p.r - (n.r0[p.id] == null ? p.r : n.r0[p.id]); return `<article class="nr-p${i < 3 ? ' st' : ''}">
      <header>${K.avatar(p)}<div><b>${p.flag || ''} ${esc(p.name)}</b><small>${ageOf(p)} years${p.age <= TALENT ? ' · talent' : ''}${p.rl ? ' · also in the RLCS' : ''} ${near2(p)}${upOf(p)}${need2() && !elig(p) ? ' · guest place' : ''}</small></div><em title="Rating">${Math.round(p.r)}</em></header>
      <dl><div><dt>Can reach</dt><dd>${p.rl ? '—' : a + '–' + b}</dd></div><div><dt>This season</dt><dd class="${d >= 0.5 ? 'up' : ''}">${d >= 0.5 ? '+' + d.toFixed(1) : '–'}</dd></div><div><dt>Goals</dt><dd>${p.g}</dd></div><div><dt>Mark</dt><dd>${p.last ? p.last.toFixed(1) : '–'}</dd></div></dl>
      <p><span>Hype</span>${bar(p.hype, 'h', 'Hype')}</p><p><span>Mood</span>${bar(p.mor, p.mor < 35 ? 'bad' : 'm', 'Mood')}</p>${p.promise ? '<p class="nr-note">Promised a starting place</p>' : ''}${o ? `<p class="nr-note hot">${o.late ? 'Moves up after the season' : 'RLCS offer'}: ${esc((C().teams[o.cid] || {}).name || '')}</p>` : ''}
      <footer>${btn('nr-line', p.id, i < 3 ? 'To the bench' : 'Start', { c: 'sm', off: me().r.length < 4 && i < 3 })}${btn('nr-spot', p.id, n.spot === p.id ? '★ In the spotlight' : 'Spotlight', { c: 'sm' + (n.spot === p.id ? ' on' : ''), t: 'The player your stream and social media build up: hype grows almost twice as fast' })}${btn('nr-go', p.id, 'Release', { c: 'sm ghost', off: me().r.length <= 3 })}</footer></article>`; };
  function teamHTML() {
    const n = N(), s = squad(); return `<section class="fc-panel"><div class="fc-panel-body"><div class="sq-head"><h3 class="fc-h">${esc(me().name)} · OVR ${teamObj(mineId()).ovr}</h3><span class="sq-meta">${s.length} of ${CAP} places · the first three start${need2() ? ' · two starters from the league’s countries' : ''}</span></div>
        ${lineOk() ? '' : `<p class="nr-warn">${s.length < 3 ? 'You need three players.' : 'Only one of your starters comes from the league’s countries. Two are needed.'}</p>`}<div class="nr-ps">${s.map(playerCard).join('')}${s.length < CAP ? `<button class="nr-p nr-empty" data-action="career-tab" data-v="transfers"><span aria-hidden="true">+</span><b>Find a player</b><small>On the market, or at your own tryouts</small></button>` : ''}</div></div></section>
      <div class="fc-grid2"><section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">What the team works on</h3><div class="nr-focus" role="radiogroup" aria-label="Training focus">${Object.entries(FOCUS).map(([k, [t, d]]) => `<button role="radio" aria-checked="${n.focus === k}" class="${n.focus === k ? 'on' : ''}" data-action="nr-focus" data-v="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div></div></section>
      <section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Build the project <span class="pill">${money(n.cash)}</span></h3><div class="nr-ups">${Object.entries(UP).map(([k, [t, d, i]]) => { const v = lv(k), c = UPC[v]; return `<div><i aria-hidden="true">${ic(i)}</i><span><b>${t} <small>${v} of 5</small></b><small>${d}</small></span>${v < 5 ? btn('nr-up', k, money(c), { c: 'sm', off: n.cash < c, t: n.cash < c ? 'Not enough money yet' : 'Improve' }) : '<span class="pill gold">Top</span>'}</div>`; }).join('')}</div>${n.log.length ? `<details class="nr-log"><summary>Money in and out</summary>${n.log.slice(0, 12).map((x) => `<div class="kv"><span>${esc(x.t)}</span><b>${x.m >= 0 ? '+' : ''}${money(x.m)}</b></div>`).join('')}</details>` : ''}</div></section></div>`;
  }
  const offerHTML = (o) => { const p = roll(o.id), t = C().teams[o.cid]; if (!p || !t) return ''; const tO = K.rlTeam(o.cid); return `<div class="nr-offer">${K.api().badge(tO, 'md')}<div><b>${esc(t.name)} want ${esc(p.name)}</b><small>${tO.ovr} OVR · as a ${o.role} · ${money(o.fee)} training compensation${o.late ? ' · agreed for the end of the season' : ''}</small></div>${o.late ? '' : `<span>${btn('nr-yes', o.id, 'Let them go now', { c: 'sm primary' })}${btn('nr-late', o.id, 'After the season', { c: 'sm' })}${btn('nr-no', o.id, 'Turn down', { c: 'sm' })}</span>`}</div>`; };
  function talentsHTML() {
    const n = N(), full = me().r.length >= CAP; return `${n.offers.length ? `<section class="fc-panel nr-hot"><div class="fc-panel-body"><h3 class="fc-h">The RLCS is calling</h3>${n.offers.map(offerHTML).join('')}<p class="help">Letting a talent go is what makes your name: it brings a training compensation, more fans, and better players at your next tryouts. Turning a club down costs you the player’s trust.</p></div></section>` : ''}
      <section class="fc-panel"><div class="fc-panel-body"><div class="sq-head"><h3 class="fc-h">Tryouts</h3><span class="sq-meta">${n.tries} left until the next league event · ${money(n.cash)} in the bank</span></div><div class="nr-tries">${Object.entries(TRY).map(([k, [t, c, d]]) => `<div><b>${t}</b><small>${d}</small>${btn('nr-try', k, `Hold them · ${money(c)}`, { c: 'sm primary', off: !n.tries || n.cash < c, t: !n.tries ? 'No tryouts left until the next league event' : '' })}</div>`).join('')}</div>
        ${n.pros.length ? `<h4 class="nr-h4">Who turned up</h4><div class="nr-pros">${n.pros.map((p) => { const [a, b] = pot(p); return `<div class="${p.pot >= 88 && lv('scout') >= 2 ? 'gem' : ''}">${K.avatar(p, 'sm')}<span><b>${p.flag || ''} ${esc(p.name)}</b><small>${p.age} years · ${esc(p.country)}${need2() && !elig(p) ? ' · guest place' : ''}</small></span><em>${Math.round(p.r)}<small>now</small></em><em>${a}–${b}<small>can reach</small></em>${btn('nr-sign', p.id, p.want ? 'Sign, promise a start' : 'Sign', { c: 'sm primary', off: full, t: full ? 'Your squad is full' : p.want ? 'Only joins if they start in the next league event' : '' })}</div>`; }).join('')}</div>${full ? '<p class="help">Your squad is full. Release somebody first.</p>' : ''}` : '<p class="help">Nobody here pays big wages. You offer a team, a stream and playing time. The better your name, the better the players who turn up. More players are in the Market tab.</p>'}</div></section>
      <section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Where they are now <span class="pill gold">${n.alumni.length}</span></h3>${n.alumni.length ? `<div class="table-wrap"><table class="st"><thead><tr><th class="l">Player</th><th class="l">Moved to</th><th>Then</th><th class="l">Now at</th><th>Now</th><th>RLCS titles</th></tr></thead><tbody>${n.alumni.map((a) => { const p = C().players[a.pid], t = p && p.team && C().teams[p.team]; return `<tr><td class="l">${a.flag || ''} ${esc(a.name)}</td><td class="l">${esc(a.to)} · ${a.s}</td><td>${a.r}</td><td class="l">${p ? (t ? esc(t.name) : 'Free agent') : 'Retired'}</td><td>${p ? `<b>${p.rating}</b>` : '—'}</td><td>${a.w || '—'}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="help">Nobody yet. Every talent who makes it to the RLCS stays on this list, and you can follow their career here.</p>'}<p class="nr-rl">${btn('career-tab', 'season', 'Have a look at the RLCS ' + ic('right'), { c: 'sm' })}</p></div></section>`;
  }
  function leagueHTML() {
    const n = N(), ui = K.api().state.ui, d = +(ui.nrDiv || me().div), l = table(d), z = LG(n.lg), rows = l.map((id, i) => { const t = n.t[id], q = tab()[id] || {}, cls = d === 1 ? (i < 5 ? 'q' : i < 8 ? 'nr-mid' : 'nr-down') : i < 4 ? 'nr-mid' : ''; return `<tr class="${cls} ${id === n.me ? 'hl' : ''}"><td class="pos">${i + 1}</td><td class="l"><div class="tcell">${badge(id)}<span>${esc(t.name)}</span></div></td><td>${teamObj(PRE + id).ovr}</td><td>${(q.pl || {}).nl1 || '–'}</td><td>${(q.pl || {}).nl2 || '–'}</td><td>${q.w || 0}–${q.l || 0}</td><td><b>${q.pts || 0}</b></td></tr>`; }).join('');
    const top = Object.values(n.t).filter((t) => t.div === d).flatMap((t) => t.r.map((x) => [n.p[x], t])).filter(([p]) => p && p.gp && p.age <= TALENT).sort((a, b) => b[0].sc / b[0].gp - a[0].sc / a[0].gp).slice(0, 8);
    return `<section class="fc-panel"><div class="fc-panel-body"><div class="sq-head"><h3 class="fc-h">${esc(z.n)} ${C().season}</h3><div class="seg" role="group" aria-label="Division">${[1, 2].map((x) => `<button class="${x === d ? 'active' : ''}" aria-pressed="${x === d}" data-action="nr-div" data-v="${x}">Division ${x}</button>`).join('')}</div></div>
        <div class="table-wrap"><table class="st"><thead><tr><th>#</th><th class="l">Team</th><th>OVR</th><th>Split 1</th><th>Split 2</th><th>Series</th><th>Points</th></tr></thead><tbody>${rows}</tbody></table></div><p class="help">${d === 1 ? 'The top five go to the Finals. Places 6 to 10 play King of the Hill for the sixth place there, and the last two also defend their spot in the relegation bracket.' : 'The top four play the relegation bracket. Two teams go up to Division 1.'}</p></div></section>
      <div class="fc-grid2"><section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">This season</h3><div class="nr-evs">${Object.keys(EV).filter((k) => !CUP[k]).map((k) => { const r = n.res[k] || n.res[k + 'd' + me().div]; return `<div class="kv"><span><b>${EV[k].name}</b><small>${about(k).split(' · ')[0]}</small></span><b>${r ? (r.me ? K.E.ordinal(r.me) : '🏆 ' + esc((n.t[r.w] || {}).tag || '')) : 'To come'}</b></div>`; }).join('')}</div></div></section>
      <section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Talents to watch</h3>${top.length ? top.map(([p, t]) => `<div class="kv"><span>${p.flag || ''} <b>${esc(p.name)}</b> <small>${ageOf(p)} · ${esc(t.name)}</small></span><b>${Math.round(p.r)}</b></div>`).join('') : '<p class="help">The best players of 20 or younger show up here once the first split is played.</p>'}</div></section></div>`;
  }
  /** every event of the year, with the way to get there */
  function cupsHTML() {
    const n = N(), l = K.SCH().filter((x) => x.type === 'nl' && (CUP[x.key] || /^(nlf|nlk)$/.test(x.key))), at = K.SCH(), done = Object.values(n.res).filter((r) => r.me === 1).length;
    return `<section class="fc-panel"><div class="fc-panel-body"><div class="sq-head"><h3 class="fc-h">Tournaments ${C().season}</h3><span class="sq-meta">${done ? done + ' won so far' : 'Cups, invitationals and two world titles'}</span></div><label class="nr-all"><input type="checkbox" id="nrAll"${n.all ? ' checked' : ''} /> Also stop at tournaments my team is not in, so that I can watch them</label>
        <div class="nr-cups">${l.map((x) => { const X = CUP[x.key] || { a: LG(n.lg).a, d: x.key === 'nlf' ? 'The best six of your league play for the title, Bo7. Both finalists go to the Bubble World Championship.' : 'Places 6 to 10 climb the hill. The winner gets the last place at the Finals.', cash: x.key === 'nlf' ? CASH.fin : [], who: '' }, r = n.res[x.key], now = at.indexOf(x) === C().step, z = r ? null : chanceOf(x.key), c = city(x.key); return `<article class="nr-cup${now ? ' now' : ''}${r ? ' done' : ''}" style="--ca:${X.a}"><header><b>${esc(evName(x.key))}</b><small>${when(x.key)}${c ? ' · ' + esc(c) : ''}</small></header><p>${X.d}</p><dl><div><dt>Format</dt><dd>${{ nlk: '5 teams', nlf: '6 teams' }[x.key] || esc(about(x.key).split(' · ')[0])}</dd></div><div><dt>First prize</dt><dd>${X.cash[0] ? money(X.cash[0]) : x.key === 'nln' ? 'Pride and hype' : 'A Finals place'}</dd></div></dl><footer class="${r ? (r.me === 1 ? 'won' : '') : z.ok ? 'in' : z.ok === false ? 'out' : ''}">${r ? (r.me === 1 ? '🏆 You won it' : (r.me ? `You: ${esc(r.lab || K.E.ordinal(r.me))} · ` : '') + '🏆 ' + esc(r.wn || (n.t[r.w] || {}).name || '')) : (z.ok ? '✓ ' : '') + esc(z.t)}</footer></article>`; }).join('')}</div></div></section>`;
  }
  function historyHTML() {
    const n = N(), tr = C().trophies.slice().reverse(), big = (n.honour || []).filter((h) => /^(nlw|nlc|nln|nlm|nlo)$/.test(h.k)); return `${n.hist.length ? '' : '<section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Your seasons</h3><p class="help">Your first season is still going on. Finished seasons are listed here.</p></div></section>'}${n.hist.length ? `<section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Your seasons</h3><div class="table-wrap"><table class="st"><thead><tr><th class="l">Season</th><th>Division</th><th>Ranking</th><th>Finals</th><th>To the RLCS</th><th>Goals</th><th class="l">Champions</th></tr></thead><tbody>${n.hist.map((h) => `<tr><td class="l">${h.s}${K.boomMark(h.s)}</td><td>${h.div}</td><td>${K.E.ordinal(h.rank)}</td><td>${h.fin ? K.E.ordinal(h.fin) : '—'}</td><td>${h.grads}</td><td>${h.ok} of 3</td><td class="l">${esc(h.champ)}</td></tr>`).join('')}</tbody></table></div></div></section>` : ''}
      <div class="fc-grid2"><section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Trophies <span class="pill gold">${tr.length}</span></h3>${tr.length ? tr.slice(0, 30).map((t) => `<div class="kv"><span>🏆 ${esc(t.title)}</span></div>`).join('') : '<p class="help">None yet. The Rookie Rumble and the Duo Dash are good places to start.</p>'}</div></section>
      <section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Winners of the big ones</h3>${big.length ? big.slice(0, 25).map((h) => `<div class="kv"><span>${esc(CUP[h.k].n(LG(n.lg)))} <small>${h.s}</small></span><b>${h.me ? '🏆 ' : ''}${esc(h.w)}</b></div>`).join('') : '<p class="help">The world champions and cup winners of every season are remembered here.</p>'}</div></section></div>${K.boomsHTML()}`;
  }
  const inboxHTML = (fresh) => `<section class="fc-panel"><div class="fc-panel-body"><h3 class="fc-h">Inbox</h3><div class="nr-news">${C().news.slice(0, 60).map((x, i) => `<p>${i < fresh ? '<span class="new-tag">New</span> ' : ''}${x.html}<small>${esc(x.when)}</small></p>`).join('') || '<p>Nothing yet.</p>'}</div></div></section>`;
  /** the RLCS, for those who want to look: it is not part of this career's menu */
  const cornerHTML = (at) => `<div class="nr-corner">${btn('career-tab', 'talents', ic('left') + ' Back to my talents', { c: 'sm' })}<b>The RLCS</b><div class="seg" role="group" aria-label="RLCS pages">${[['season', 'Season'], ['teams', 'Clubs'], ['rlhist', 'Winners']].map(([k, t]) => `<button class="${k === at ? 'active' : ''}" aria-pressed="${k === at}" data-action="career-tab" data-v="${k}">${t}</button>`).join('')}${btn('nr-mrl', '1', 'Transfers', {}).replace('class="btn "', `class="${at === 'transfers' ? 'active' : ''}"`)}</div></div>`;
  function bindCups(app) { const e = app.querySelector('#nrAll'); if (e) e.addEventListener('change', () => { N().all = e.checked; K.save(); }); }
  const goalsHTML = () => { const n = N(); return n.goals.map((g) => { let ok = false; try { ok = goalMet(g.k); } catch (e) { /* not decided yet */ } return `<li class="${ok ? 'ok' : ''}">${ok ? '✓ ' : ''}${esc(g.t)}</li>`; }).join(''); };
  function centralHTML(st) {
    const n = N(), lg = LG(n.lg), nk = nextKey(), nowNl = st.type === 'nl', rk = table(me().div).indexOf(n.me) + 1, any = Object.keys(tab()).length, l = K.SCH(), spot = n.spot && n.p[n.spot];
    const act = nowNl ? nextHTML(st) : st.type === 'review' ? reviewHTML() : `<p><b>${nk ? esc(title(nk.key)) : 'Your season is over'}</b></p><p class="help">${nk ? `${when(nk.key)}. ${CUP[nk.key] ? CUP[nk.key].d + ' ' : ''}${esc(chanceOf(nk.key).t)}${chanceOf(nk.key).t ? '.' : ''}` : 'Nothing left to play this year. Time to look back, and to plan the next season.'}</p><div class="action-row">${nk ? btn('career-ff', 'nl', `${chanceOf(nk.key).ok ? 'Go to ' + ({ nlk: 'King of the Hill', nlf: 'the Finals', nlr: 'the relegation', nlc: 'the World Cup', nlw: 'the World Championship' }[nk.key] || esc(EV[nk.key].name)) : 'Continue'} ${ic('right')}`, { c: 'primary', off: !lineOk() && squad().length < 3 }) : btn('career-ff', 'review', 'Go to the end of the season ' + ic('right'), { c: 'primary' })}${btn('career-tab', 'transfers', 'Market')}</div>`, soon = l.slice(C().step + (nowNl ? 1 : 0)).filter((x) => x.type === 'nl').slice(0, 6);
    return `<div class="nr-top"><section class="fc-panel nr-hero" style="--tc:${me().color}"><div class="fc-panel-body"><div class="nr-id">${badge(n.me, 'xl')}<div><small>${lg.f} ${esc(lg.n)} · Division ${me().div}</small><h2>${esc(me().name)}</h2><p>${stars(n.rep)} · ${any ? K.E.ordinal(rk) + ' in the ranking' : 'season not started'}</p></div></div>
        <div class="nr-nums"><div><small>Reputation</small><b>${Math.round(n.rep)}</b>${bar(n.rep, 'm', 'Reputation')}</div><div><small>Fans</small><b>${n.fans.toLocaleString('en')}</b></div><div><small>Money</small><b>${money(n.cash)}</b></div><div><small>Sent to the RLCS</small><b>${n.alumni.length}</b></div></div></div></section>
      <section class="fc-panel nr-next"><div class="fc-panel-body"><h3 class="fc-h">Next up</h3>${act}</div></section></div>
      ${n.offers.length ? `<section class="fc-panel nr-hot"><div class="fc-panel-body"><h3 class="fc-h">The RLCS is calling</h3>${n.offers.map(offerHTML).join('')}</div></section>` : ''}
      <div class="fc-grid2"><section class="fc-panel"><div class="fc-panel-body"><div class="sq-head"><h3 class="fc-h">Your talents</h3>${btn('career-tab', 'team', 'My team', { c: 'sm' })}</div>${squad().map((p, i) => `<div class="nr-row">${K.avatar(p, 'sm')}<span><b>${p.flag || ''} ${esc(p.name)}${spot && spot.id === p.id ? ' <i title="In the spotlight">★</i>' : ''}</b><small>${ageOf(p)} years · ${i < 3 ? 'starts' : 'bench'}</small></span><span class="nr-hy"><small>Hype</small>${bar(p.hype, 'h', 'Hype')}</span><em>${Math.round(p.r)}</em></div>`).join('')}${soon.length ? `<div class="sq-head" style="margin-top:18px"><h3 class="fc-h">Coming up</h3>${btn('career-tab', 'cups', 'All tournaments', { c: 'sm' })}</div>${soon.map((x) => { const z = chanceOf(x.key); return `<div class="nr-soon" style="--ca:${(CUP[x.key] || lg).a}"><span><b>${esc(evName(x.key))}${city(x.key) ? ' <small>' + esc(city(x.key)) + '</small>' : ''}</b><small>${when(x.key)}</small></span><em class="${z.ok ? 'in' : z.ok === false ? 'out' : ''}">${z.ok ? 'You are in' : esc(z.t)}</em></div>`; }).join('')}` : ''}</div></section>
      <section class="fc-panel"><div class="fc-panel-body">${st.type === 'review' ? '' : `<h3 class="fc-h">Goals this season</h3><ul class="nr-goals">${goalsHTML()}</ul>`}<h3 class="fc-h"${st.type === 'review' ? '' : ' style="margin-top:16px"'}>Latest</h3><div class="nr-news">${C().news.slice(0, 5).map((x) => `<p>${x.html}<small>${esc(x.when)}</small></p>`).join('')}</div></div></section></div>`;
  }
  function reviewHTML() {
    const n = N(), g = n.goalRes || [], T = C().teams; return `<p><b>${C().season} is over.</b> ${n.up2 === 'up' ? 'You are promoted to Division 1!' : n.up2 === 'down' ? 'You go down to Division 2.' : `You stay in Division ${me().div}.`} ${n.grads ? `${n.grads} of your talents moved up to the RLCS.` : ''}</p>${K.boomHTML(C().season)}<ul class="nr-goals">${g.map((x) => `<li class="${x.ok ? 'ok' : 'no'}">${x.ok ? '✓' : '✗'} ${esc(x.t)}</li>`).join('')}</ul>
      ${(n.jobs || []).length ? `<div class="nr-jobs"><b>The RLCS wants you too</b><p class="help">Your work got noticed. If you like, you take over one of these clubs next season and go on as an RLCS manager. Your project carries on without you.</p>${n.jobs.filter((id) => T[id]).map((id) => `<button class="${n.job === id ? 'on' : ''}" aria-pressed="${n.job === id}" data-action="nr-job" data-v="${id}">${K.api().badge(K.rlTeam(id), 'sm')}<span><b>${esc(T[id].name)}</b><small>${K.ovr(id)} OVR</small></span></button>`).join('')}</div>` : ''}
      <div class="action-row">${btn('career-next-season', '', (n.job && T[n.job] ? `Take over ${esc(T[n.job].name)} ` : `Start ${C().season + 1} season `) + ic('right'), { c: 'primary' })}</div>`;
  }

  /* ---------------- choosing a league and a team ---------------- */
  const GEN = {}; const gen = (id) => GEN[id] || (GEN[id] = build(id));
  function startHTML() {
    const ui = K.api().state.ui, id = L.some((x) => x.id === ui.nrLg) ? ui.nrLg : 'rr', lg = LG(id), S = gen(id), own = ui.nrTeam === 'own', list = (d) => Object.values(S.t).filter((t) => t.div === d).sort((a, b) => avg(S, b) - avg(S, a)), t = own ? null : S.t[ui.nrTeam] || list(1)[0], O = ui.nrOwn = ui.nrOwn || { name: '', tag: '', color: '#8b5cf6' };
    const bd = (x) => K.api().badge({ name: x.name, tag: x.tag, color: x.color, logoKey: badgeOf(id, x) }, 'sm'), tl = (x) => `<button class="nr-t ${!own && t.id === x.id ? 'on' : ''}" aria-pressed="${!own && t.id === x.id}" data-action="nr-team" data-v="${x.id}">${bd(x)}<span class="nr-tx"><b>${esc(x.name)}</b><small>${x.real ? 'Real team' : `${x.r.filter((q) => S.p[q].age <= 18).length} aged 18 or younger`}</small></span><em>${Math.round(avg(S, x))}</em></button>`;
    return `<div class="nr-start"><div class="nr-lgs" role="group" aria-label="League">${L.map((x) => `<button class="${x.id === id ? 'on' : ''}" aria-pressed="${x.id === id}" data-action="nr-lg" data-v="${x.id}" style="--la:${x.a};--lb:${x.b}"><b>${esc(x.n)}</b><small>${x.f} ${esc(x.w)}</small>${x.real ? '<i>Real teams</i>' : ''}</button>`).join('')}</div>
      <section class="nr-pick" style="--la:${lg.a}"><header><h2>${esc(lg.n)}</h2><p>${esc(lg.d)}</p><p class="help">${lg.real ? 'Division 1 plays with the real teams and most of the real players of season 3. Missing players and the rest of Division 2 are made up.' : 'This league, its clubs and its players are made up.'} Your job is not to buy stars. You find talents, give them a stage and send them on to the RLCS, where you can follow them.</p></header>
        <div class="nr-cols"><div><h3>Division 1</h3>${list(1).map(tl).join('')}</div><div><h3>Division 2</h3>${list(2).map(tl).join('')}</div>
        <aside><button class="nr-t nr-own ${own ? 'on' : ''}" aria-pressed="${own}" data-action="nr-team" data-v="own"><span class="nr-plus" aria-hidden="true">+</span><span class="nr-tx"><b>Your own project</b><small>Start from nothing in Division 2</small></span></button>
          ${own ? `<div class="nr-form"><label for="nrName">Team name</label><input class="input" id="nrName" maxlength="22" value="${esc(O.name)}" placeholder="e.g. Next Kids" autocomplete="off" /><div><span><label for="nrTag">Tag</label><input class="input" id="nrTag" maxlength="4" value="${esc(O.tag)}" placeholder="NXT" autocomplete="off" /></span><span><label for="nrCol">Colour</label><input type="color" id="nrCol" value="${esc(O.color)}" /></span></div><p class="help">Four unknown teenagers, a little money and hardly any fans. The rest is up to you.</p></div>`
            : `<div class="nr-det"><h3>${bd(t)} ${esc(t.name)}</h3><ul>${t.r.map((q, i) => { const p = S.p[q]; return `<li><i>${Math.round(p.r)}</i><b>${p.flag} ${esc(p.name)}</b><small>${p.real ? '' : p.age + ' years · '}${i < 3 ? 'starter' : 'substitute'}</small></li>`; }).join('')}</ul></div>`}
          <button class="btn primary pkc-go" data-action="nr-start"><span>Start with ${own ? 'your project' : esc(t.name)}</span> ${ic('right')}</button></aside></div></section></div>`;
  }
  function bindStart(app) { const O = K.api().state.ui.nrOwn, b = (id, k) => { const e = app.querySelector(id); if (e) e.addEventListener('input', () => { O[k] = e.value; }); }; b('#nrName', 'name'); b('#nrTag', 'tag'); b('#nrCol', 'color'); const on = app.querySelector('.nr-lgs .on'); if (on && on.parentNode.scrollWidth > on.parentNode.clientWidth) on.parentNode.scrollLeft = on.offsetLeft - 20; }

  function onAction(a, el) {
    const v = el.dataset.v, api = K.api(), ui = api.state.ui, done = () => { touch(); K.save(); api.render(); return true; };
    if (a === 'nr-lg') { ui.nrLg = v; ui.nrTeam = null; api.render(); return true; } if (a === 'nr-team') { ui.nrTeam = v; api.render(); if (v === 'own') { const e = document.getElementById('nrName'); if (e) e.focus(); } return true; }
    if (a === 'nr-start') {
      const id = ui.nrLg || 'rr', lg = LG(id), S = gen(id), own = ui.nrTeam === 'own', O = ui.nrOwn || {}; let o; const clean = (s) => String(s || '').replace(/[<>&"'`]/g, '').replace(/\s+/g, ' ').trim();
      if (own) { const name = clean(O.name); if (name.length < 3) { api.toast('Give your team a name first (three letters or more).'); const e = document.getElementById('nrName'); if (e) e.focus(); return true; } if (Object.values(S.t).some((t) => t.name.toLowerCase() === name.toLowerCase())) { api.toast('There is already a team with that name in this league.'); return true; } o = { lg: id, own: { name, tag: (clean(O.tag).replace(/\s/g, '') || name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3)).toUpperCase().slice(0, 4), color: /^#[0-9a-f]{6}$/i.test(O.color) ? O.color : '#8b5cf6' } }; }
      else o = { lg: id, team: S.t[ui.nrTeam] ? ui.nrTeam : Object.values(S.t).filter((t) => t.div === 1).sort((x, y) => avg(S, y) - avg(S, x))[0].id };
      const keep = ui.cseason; ui.cseason = 'rlcs'; K.newCareer(null, 'normal', lg.reg); ui.cseason = keep; start(o); ui.nrTeam = null; ui.ctab = 'central'; ui.cview = 'calendar'; api.go('career'); return true;
    }
    const n = N(); if (!n) return false; const t = me(), p = n.p[v];
    if (a === 'nr-div') { ui.nrDiv = v; api.render(); return true; }
    if (live() && /^nr-(line|sign|go|yes|deal)$/.test(a)) { api.toast('Your team is in the middle of an event. Finish it first.'); return true; }
    if (a === 'nr-line') { const i = t.r.indexOf(v); if (i < 0) return true; if (i < 3) { if (t.r.length < 4) return true; const b = t.r.slice(3).sort((x, y) => n.p[y].r - n.p[x].r)[0], j = t.r.indexOf(b); t.r[i] = b; t.r[j] = v; } else { const w = t.r.slice(0, 3).sort((x, y) => n.p[x].r - n.p[y].r)[0], j = t.r.indexOf(w); t.r[j] = v; t.r[i] = w; } if (!lineOk()) api.toast('Careful: two starters have to come from the league’s countries.'); return done(); }
    if (a === 'nr-mk') { ui.nrMk = v; ui.nrMa = false; api.render(); return true; } if (a === 'nr-mall') { ui.nrMa = true; api.render(); return true; } if (a === 'nr-mrl') { ui.nrRl = v === '1'; ui.ctab = 'transfers'; if (ui.nrRl) ui.thTab = 'activity'; api.render(); return true; }
    if (a === 'nr-talk') { talk(v); return true; } if (a === 'nr-deal') { const ok = deal(v); if (ok) api.closeModal(); return done(); }
    if (a === 'nr-spot') { n.spot = v; return done(); } if (a === 'nr-focus') { if (FOCUS[v]) n.focus = v; return done(); }
    if (a === 'nr-go') { if (p && t.r.length > 3) { K.news('transfer', `<b>${esc(p.name)}</b> leaves ${esc(t.name)}.`); drop(v); } return done(); }
    if (a === 'nr-up') { const c = UPC[lv(v)]; if (UP[v] && c && n.cash >= c) { n.cash -= c; n.up[v] = lv(v) + 1; n.log.unshift({ s: C().season, t: UP[v][0] + ' improved', m: -c }); api.toast(`${UP[v][0]} is now level ${n.up[v]}.`); } return done(); }
    if (a === 'nr-try') { const q = TRY[v]; if (!q || !n.tries || n.cash < q[1]) return true; n.tries--; n.cash -= q[1]; n.log.unshift({ s: C().season, t: q[0], m: -q[1] }); const lg = LG(n.lg), taken = new Set(Object.values(n.p).map((x) => x.name.toLowerCase())), S = { seq: n.seq, p: {} }, base = lg.lvl + n.rep / 45 + lv('scout') * 0.5; for (let i = 0; i < q[3]; i++) { const age = ri(...q[5]), r = clamp(Math.round(base + rnd(...q[4])), 42, 82), lift = (20 - age) * 1.6 * q[6] + Math.pow(Math.random(), 1.6) * (16 + n.rep / 22 + lv('scout') * 1.1) * q[6]; crowd(S, lg, taken, r, { age, pot: clamp(Math.round(r + 2 + lift), r + 1, 96) }); } n.seq = S.seq; n.pros = Object.values(S.p); n.pros.forEach((x) => { x.want = x.pot >= 85 && x.r >= 62 && Math.random() < 0.75; }); return done(); }
    if (a === 'nr-sign') { const x = n.pros.find((q) => q.id === v); if (!x || t.r.length >= CAP) return true; n.pros = n.pros.filter((q) => q !== x); x.promise = !!x.want; delete x.want; x.mor = 78; x.ser = 0; n.p[x.id] = x; n.r0[x.id] = x.r; t.r.push(x.id); K.news('academy', `<b>${esc(x.name)}</b> (${x.age}${x.country ? ', ' + esc(x.country) : ''}) joins ${esc(t.name)}${x.promise ? ' and is promised a starting place' : ''}.`); api.toast(`${x.name} joins your team.`); return done(); }
    const o = n.offers.find((x) => x.id === v);
    if (a === 'nr-yes' && o) { if (t.r.length <= 3) { api.toast('You would be left with two players. Find a replacement first, or agree on a move after the season.'); return true; } promote(o); api.toast('Good luck in the RLCS!'); return done(); }
    if (a === 'nr-late' && o) { if (Math.random() < 0.75) { o.late = true; if (p) p.mor = clamp(p.mor + 12, 0, 100); K.news('transfer', `<b>${esc(p.name)}</b> will join ${esc(C().teams[o.cid].name)} after the season.`); } else { n.offers = n.offers.filter((x) => x !== o); K.news('info', `${esc(C().teams[o.cid].name)} needed somebody right away and looked elsewhere.`); api.toast('They could not wait and looked elsewhere.'); } return done(); }
    if (a === 'nr-no' && o) { n.offers = n.offers.filter((x) => x !== o); (n.block = n.block || {})[v] = C().season; if (p) p.mor = clamp(p.mor - 28, 0, 100); rep(-3); return done(); }
    if (a === 'nr-job') { n.job = n.job === v ? null : v; return done(); }
    return a.startsWith('nr-');
  }
  /** the bubble scene for a normal career (js/career.js): k teams of every league with three players each */
  function scene(k) {
    const out = []; L.forEach((x) => { const S = build(x.id), l = Object.values(S.t).filter((t) => t.div === 1).sort((a, b) => avg(S, b) - avg(S, a)), use = x.real ? l.slice(0, k + 2) : l.slice(0, k); use.forEach((t) => out.push({ lid: x.id, lg: x.n, reg: x.reg, c: x.c ? x.c.slice(0, 5) : null, lvl: x.lvl - 2, name: t.name, tag: t.tag, color: t.color, real: t.real, players: t.r.slice(0, 3).map((id) => { const p = S.p[id]; return { name: p.name, country: p.country, flag: p.flag, age: p.age, r: Math.min(76, p.r - 2), pot: p.pot, real: p.real }; }) })); }); return out;
  }
  /** who can explode in a grassroots career: everybody of the bubble, your own players as well */
  function risers() { const n = N(); abroad(); if (!n.fa) stock(true); const at = {}; Object.values(n.t).concat(Object.values(n.ft)).forEach((t) => t.r.forEach((id) => { at[id] = t; })); return Object.values(n.p).concat(Object.values(n.fp), Object.values(n.fa)).filter((p) => !p.rl && !p.from).map((p) => ({ id: p.id, p, r: p.r, team: (at[p.id] || {}).name || 'no team', lg: at[p.id] ? LG(at[p.id].lg || n.lg).n : 'free player' })); }
  const markAll = () => { const n = N(); [n.p, n.fp || {}, n.fa || {}].forEach((o) => Object.values(o).forEach((p) => { p.bw = Math.round(p.r); })); touch(); };
  const upOf = (p) => (p.bw != null && Math.round(p.r) - p.bw >= 5 ? `<i class="bm-up" title="Since the World Championship">▲ ${Math.round(p.r) - p.bw}</i>` : '') + (p.bo ? `<i class="bm-tag" title="Went from ${p.bo.from} to ${p.bo.to}">🚀 ${p.bo.s}</i>` : '');
  global.RLRoots = {
    scene, risers, person: (id) => { const n = N(), p = n && who(id); if (!p) return null; const t = Object.values(n.t).concat(Object.values(n.ft || {})).find((x) => x.r.includes(id)); return new Proxy(p, { get: (o, k) => (k === 'at' ? (t ? t.name : 'No team') : o[k]) }); }, markAll, logoFor: (lid, t) => badgeOf(lid, t),
    attach(core) { K = core; }, on: () => !!(K && N()), isId: (id) => typeof id === 'string' && id.startsWith(PRE), teamObj, mineId, me: () => (N() ? teamObj(mineId()) : null), leagues: L,
    ev: () => N() && LG(N().lg), title, about, cfg, inIt: (k) => inIt(k), lineOk, run, onStep, onEvent, onReview, onNewSeason, takeJob, nextHTML, teamHTML, talentsHTML, leagueHTML, centralHTML, marketHTML, bindMarket, startHTML, bindStart, onAction,
    result: (k) => { const n = N(), r = n && (n.res[k] || n.res[k + 'd' + me().div]); return r ? (r.me ? r.lab || K.E.ordinal(r.me) : '🏆 ' + (r.wt || (n.t[r.w] || {}).tag || '')) : null; }, themeKey: (k) => { if (!N()) return null; const c = city(k); return c ? K.themeOf(c) : CUP[k] ? 'nb-' + k : 'nl-' + N().lg; }, stop, upgrade, cupsHTML, historyHTML, inboxHTML, cornerHTML, bindCups, managed: (k) => PRE + myKey(k), crowned: (k) => k === 'nlf' || !!CUP[k], ready: (k) => lineOk() || /^nl[usdn]$/.test(k), now: () => { const st = K.step(); return st.type === 'review' ? 'Season review' : (() => { const x = nextKey(); return x ? evName(x.key) : 'Season over'; })(); }, hot: () => (N() ? N().offers.filter((o) => !o.late).length : 0), chip: () => { const n = N(), t = teamObj(mineId()); return `<button class="fc-club" data-action="nav" data-v="home" title="Main menu">${K.api().badge(t, 'md')}<span class="fc-club-name">${esc(t.name)}<small>${esc(LG(n.lg).n)}</small></span></button>`; },
  };
})(window);
