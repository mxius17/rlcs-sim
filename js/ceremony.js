/* RL Esports Simulator — end-of-tournament ceremony.
 *
 * One ceremony for every tournament, staged in the event's own colours (its branding, or the champion's colour):
 *   1. The final: champion vs runner-up, replayed game by game with the series score counting up, a
 *      championship-point flash, then the loser's side is swept away.
 *   2. (3v3) The tournament MVP under a spotlight, the stats counting up.
 *   3. (3v3) The goal of the tournament, replayed on the top-down pitch (js/pitch.js).
 *   4. The champions: a spotlight, a trophy (3v3) or medal (1v1 / 2v2) dropping in, the name letter by letter,
 *      the players flying in, a champions label and confetti.
 *   5. The top 10 goals of the event, by how difficult their mechanics are, from ten to one (js/app.js topGoals).
 *   6. The road to the title: record, every series played and each player's numbers.
 * 1v1 and 2v2 events add their brand's own decoration (js/sidebrand.js). app.js builds the data; this file only stages it.
 * Next skips a scene, Skip ends the ceremony; Space / → / Enter and Esc do the same.
 *
 * o = { mode: 1|2|3, worlds, single, palette:{a,b,c}, art, kicker, title, label, line, labels:{mvp,goal},
 *       champ:{name, club, badge, players:[{name,flag,photo,g,a,sv}]}, runner:{...}, final:{round, games:[{w,l,ot}]},
 *       path:[{round, opp, w, l}], record:{sw,sl,gw,gl}, next, mvp:{name,flag,photo,team,badge,stats:[[label,value]]}, goal:{...} }
 */
(function (global) {
  'use strict';
  let cur = null;
  const reduce = () => global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = (n) => (String(n).replace(/[^A-Za-z0-9]/g, '').slice(0, 2) || '?').toUpperCase();
  const hexA = (hex, a) => { const h = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#1f8bff'; const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  function stop() {
    if (!cur) return;
    cur.dead = true; cur.timers.forEach(clearTimeout); if (cur.raf) cancelAnimationFrame(cur.raf);
    document.removeEventListener('keydown', cur.onKey, true);
    if (cur.el && cur.el.parentNode) cur.el.parentNode.removeChild(cur.el);
    document.documentElement.classList.remove('cer-open');
    cur = null;
  }
  const face = (p) => `<span class="sc-face">${p && p.photo ? `<img src="${esc(p.photo)}" alt="" onerror="this.remove()" />` : ''}<b>${esc(initials((p && p.name) || '?'))}</b></span>`;
  const sideCard = (e, cls) => `<div class="sc-side ${cls}">${e.badge || ''}<div class="sc-sn">${e.players.length <= 2 ? e.players.map((p) => `<b>${esc(p.flag || '')} ${esc(p.name)}</b>`).join('') : `<b>${esc(e.name)}</b><span class="sc-flags">${e.players.map((p) => esc(p.flag || '')).join('')}</span>`}<small>${esc(e.club || '')}</small></div></div>`;
  function confetti(S, cols) {
    const cv = S.el.querySelector('.sc-confetti'); if (!cv) return;
    const ctx = cv.getContext('2d'); const W = (cv.width = innerWidth), H = (cv.height = innerHeight);
    const N = reduce() ? 40 : 180;
    const ps = Array.from({ length: N }, (_, i) => { const burst = i < N / 3; return { x: burst ? W / 2 + (Math.random() - 0.5) * W * 0.2 : Math.random() * W, y: burst ? H * 0.42 : -20 - Math.random() * H * 0.8, vx: burst ? (Math.random() - 0.5) * 14 : (Math.random() - 0.5) * 2, vy: burst ? -6 - Math.random() * 9 : 2 + Math.random() * 3.5, r: Math.random() * 6, w: 6 + Math.random() * 7, h: 3 + Math.random() * 5, c: cols[Math.floor(Math.random() * cols.length)], s: Math.random() * 0.2 - 0.1 }; });
    const t0 = performance.now();
    const tick = (t) => {
      if (S.dead) return; ctx.clearRect(0, 0, W, H);
      ps.forEach((p) => { p.vy = Math.min(p.vy + 0.25, 4.5); p.vx *= 0.985; p.x += p.vx + Math.sin((t + p.y) / 400) * 0.6; p.y += p.vy; p.r += p.s; if (p.y > H + 20 && t - t0 < 5000) { p.y = -20; p.x = Math.random() * W; p.vy = 2 + Math.random() * 3; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 3))); ctx.restore(); });
      S.raf = requestAnimationFrame(tick);
    };
    S.raf = requestAnimationFrame(tick);
  }
  function countUp(root, S) {
    root.querySelectorAll('[data-to]').forEach((n) => {
      const to = +n.dataset.to, t0 = performance.now(), dur = 900;
      const tick = (now) => { if (S.dead) return; const f = Math.min(1, (now - t0) / dur); n.textContent = Math.round(to * (1 - Math.pow(1 - f, 3))); if (f < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
  }
  const TROPHY = `<svg class="sc-medal sc-cup" viewBox="0 0 200 240" aria-hidden="true">
      <path class="cu" d="M50 20 H150 V70 C150 120 125 145 100 150 C75 145 50 120 50 70Z"/>
      <path class="ha" d="M50 34 C18 34 16 84 56 96 M150 34 C182 34 184 84 144 96"/>
      <rect class="cu" x="90" y="150" width="20" height="34"/><path class="cu" d="M60 184 H140 L150 214 H50Z"/>
      <path class="sh" d="M68 32 C66 80 76 112 92 132"/><path class="st" d="M100 52 L108 72 L130 73 L113 86 L119 107 L100 95 L81 107 L87 86 L70 73 L92 72Z"/></svg>`;

  function play(o, done) {
    stop();
    const mode = o.mode === 1 || o.mode === 2 ? o.mode : 3;
    const pal = o.palette || { a: '#1f8bff', b: '#121A2E', c: '#d4a017' };
    const L = o.labels || {};
    const el = document.createElement('div');
    el.className = 'side-cer si-m' + mode + (o.worlds ? ' si-wc' : '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', (o.label || 'Champions') + ' ceremony');
    el.style.cssText = `--a:${pal.a};--b:${pal.b};--c:${pal.c};--c3:${pal.c}${o.art ? `;--art:url(${o.art})` : ''}`;
    const steps = [['final', o.final && o.runner ? (o.single ? 'The match' : 'The final') : null], ['mvp', o.mvp ? L.mvp || 'MVP' : null], ['goal', o.goal ? L.goal || 'Goal of the tournament' : null],
      ['champ', o.label || 'Champions'], ['top', o.top ? 'Top 10 goals' : null], ['road', o.single ? null : 'Road to the title']].filter((x) => x[1]);
    el.innerHTML = `<div class="si-bg" aria-hidden="true"></div>${mode === 3 && o.art ? '<div class="sc-art" aria-hidden="true"></div>' : ''}${mode === 3 ? '<div class="sc-beams" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' : ''}${o.worlds ? '<div class="si-rays" aria-hidden="true"></div>' : ''}
      <div class="sc-stage"></div><canvas class="sc-confetti" aria-hidden="true"></canvas>
      <div class="cer-ui"><div class="cer-steps">${steps.map(([k, l]) => `<span data-k="${k}">${esc(l)}</span>`).join('')}</div>
        <div class="cer-btns"><button class="cer-next" type="button">Next <svg class="ic ic-chev-right" aria-hidden="true"><use href="#i-chev-right"></use></svg></button><button class="cer-skip" type="button">Skip ceremony</button></div></div>`;
    document.body.appendChild(el);
    document.documentElement.classList.add('cer-open');
    const S = (cur = { el, timers: [], dead: false, raf: 0, advance: null });
    const stage = el.querySelector('.sc-stage');
    const finish = () => { if (S.dead) return; if (o.goal && o.goal.cancel) o.goal.cancel(); stop(); if (done) done(); };
    const next = () => { if (S.advance) { const f = S.advance; S.advance = null; f(); } };
    el.querySelector('.cer-next').addEventListener('click', next);
    el.querySelector('.cer-skip').addEventListener('click', finish);
    S.onKey = (ev) => { if (/^( |Enter)$/.test(ev.key) && ev.target && ev.target.closest && ev.target.closest('.tg-r, .cer-cams')) return; /* (that button, not the next scene) */ if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); finish(); } else if (ev.key === ' ' || ev.key === 'ArrowRight' || ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); next(); } };
    document.addEventListener('keydown', S.onKey, true);
    const wait = (ms) => new Promise((res) => { const t = setTimeout(() => { S.advance = null; res(); }, ms); S.timers.push(t); S.advance = () => { clearTimeout(t); res(); }; });
    const later = (ms, f) => S.timers.push(setTimeout(() => { if (!S.dead) f(); }, ms));
    const mark = (k) => el.querySelectorAll('.cer-steps span').forEach((x) => { x.classList.toggle('on', x.dataset.k === k); if (x.dataset.k === k) x.classList.add('seen'); });
    const C = o.champ, R = o.runner;
    const sfx = (n) => global.RLSfx && global.RLSfx.play(n);
    sfx('whoosh');
    const cols = [pal.a, pal.c, '#ffffff', mode === 2 ? '#5eead4' : mode === 1 ? '#ff6b81' : '#ffd34d'];

    const sceneFinal = async () => {
      mark('final');
      const games = (o.final && o.final.games) || [];
      const deco = mode === 1 ? '<div class="si-split" aria-hidden="true"><i class="l"></i><i class="r"></i><i class="seam"></i></div>'
        : mode === 2 ? '<div class="si-tiles sc-tiles" aria-hidden="true"><i class="t1"></i><i class="t2"></i><i class="t3"></i><i class="t4"></i></div><svg class="si-trails sc-trails" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true"><path class="ta" d="M-60 760 C 420 760, 700 160, 1660 150"/><path class="tb" d="M-60 150 C 640 150, 960 760, 1660 750"/></svg>'
        : '<div class="sc-halves" aria-hidden="true"><i class="l"></i><i class="r"></i></div>';
      stage.innerHTML = `<div class="sc-final">${deco}
        <div class="sc-fhead"><span class="si-kicker">${esc(o.kicker || '')}</span><h2>${esc((o.final && o.final.round) || 'Grand Final')}</h2></div>
        <div class="sc-vs">${sideCard(C, 'w')}<div class="sc-score"><b class="sa">0</b><i>–</i><b class="sb">0</b></div>${sideCard(R, 'l')}</div>
        <div class="sc-games">${games.map((g, i) => `<span class="${g.w > g.l ? 'won' : 'lost'}" style="--i:${i}"><small>G${i + 1}</small>${g.w}–${g.l}${g.ot ? '<em>OT</em>' : ''}</span>`).join('')}</div>
        <div class="sc-point">${o.single ? 'Match point' : 'Championship point'}</div>
      </div>`;
      const sa = stage.querySelector('.sa'), sb = stage.querySelector('.sb'), chips = stage.querySelectorAll('.sc-games span');
      let a = 0, b = 0;
      const step = games.length > 5 ? 430 : 520;
      const bump = (n) => { n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); };
      games.forEach((g, i) => later(1100 + i * step, () => { if (!stage.contains(sa)) return; sfx('count'); chips[i].classList.add('on'); if (g.w > g.l) { sa.textContent = ++a; bump(sa); } else { sb.textContent = ++b; bump(sb); } if (i === games.length - 2) stage.querySelector('.sc-point').classList.add('on'); }));
      later(1100 + games.length * step + 200, () => { if (!stage.contains(sa)) return; sfx('impact'); stage.querySelector('.sc-final').classList.add('decided'); });
      await wait(1100 + games.length * step + 2600);
    };
    const sceneMvp = async () => {
      mark('mvp');
      const m = o.mvp;
      let li = 0;
      stage.innerHTML = `<div class="sc-mvp">
        <div class="sc-spot" aria-hidden="true"></div>
        <div class="sc-ghost" aria-hidden="true">${esc(m.name)}</div>
        <div class="sc-mphoto">${m.photo ? `<img src="${esc(m.photo)}" alt="" onerror="this.remove()" />` : ''}<b>${esc(initials(m.name))}</b></div>
        <div class="sc-minfo">
          <span class="si-kicker">${esc(L.mvp || 'Tournament MVP')}</span>
          <h2 class="sc-name sc-mname" aria-label="${esc(m.name)}"><span class="sc-word">${String(m.name).split(' ').map((w) => `<span class="sc-w">${Array.from(w).map((ch) => `<i style="--i:${li++}">${esc(ch)}</i>`).join('')}</span>`).join(' ')}</span></h2>
          <div class="sc-club">${m.badge || ''}<span>${esc(m.flag || '')} ${esc(m.team || '')}</span></div>
          <div class="sc-rec sc-mstats">${(m.stats || []).map(([k, v], i) => `<div style="--i:${i}"><b data-to="${+v || 0}">0</b><small>${esc(k)}</small></div>`).join('')}</div>
        </div></div>`;
      sfx('whoosh');
      later(900, () => countUp(stage, S));
      await wait(6000);
    };
    const sceneGoal = async () => { mark('goal'); await goalScene(stage, o.goal, L, wait, S); };
    const sceneChamp = async () => {
      mark('champ');
      let li = 0;
      const big = (n) => `<span class="sc-word">${String(n).split(' ').map((w) => `<span class="sc-w">${Array.from(w).map((ch) => `<i style="--i:${li++}">${esc(ch)}</i>`).join('')}</span>`).join(' ')}</span>`;
      const medal = mode === 1
        ? `<svg class="sc-medal" viewBox="0 0 200 260" aria-hidden="true"><path d="M70 0 L100 70 L130 0" class="rib"/><circle cx="100" cy="160" r="88" class="m1"/><circle cx="100" cy="160" r="72" class="m2"/><path d="M60 125 L100 205 L140 125" class="mv"/><text x="100" y="172" class="mt">1V1</text></svg>`
        : mode === 2 ? `<svg class="sc-medal" viewBox="0 0 240 260" aria-hidden="true"><path d="M90 0 L120 70 L150 0" class="rib"/><circle cx="92" cy="160" r="70" class="m1 r1"/><circle cx="148" cy="160" r="70" class="m1 r2"/><text x="120" y="172" class="mt">2V2</text></svg>`
        : TROPHY;
      const ps = C.players || [];
      const who = mode === 1 ? `<div class="sc-hero">${face(ps[0])}</div><h1 class="sc-name">${big(ps[0] ? ps[0].name : C.name)}</h1>`
        : mode === 2 ? `<div class="sc-duo"><div class="sc-pl l">${face(ps[0])}<b>${esc((ps[0] || {}).flag || '')} ${esc((ps[0] || {}).name || '')}</b></div><span class="sc-amp">&amp;</span><div class="sc-pl r">${face(ps[1] || ps[0])}<b>${esc((ps[1] || {}).flag || '')} ${esc((ps[1] || {}).name || '')}</b></div><i class="sc-burst" aria-hidden="true"></i></div>`
        : `<div class="sc-crest">${C.badge || ''}</div><h1 class="sc-name sc-tname">${big(C.name)}</h1>
           <div class="sc-trio">${ps.slice(0, 3).map((p, i) => `<div class="sc-pl p${i}">${face(p)}<b>${esc(p.flag || '')} ${esc(p.name)}</b></div>`).join('')}</div>`;
      stage.innerHTML = `<div class="sc-champ">
        <div class="sc-spot" aria-hidden="true"></div>${medal}
        <span class="si-kicker">${esc(o.kicker || '')}</span>
        ${who}
        ${mode === 3 ? '' : `<div class="sc-club">${C.badge || ''}<span>${esc(C.club || '')}</span></div>`}
        <div class="sc-label">${esc(o.label || 'Champions')}</div>
        ${o.line ? `<p class="sc-next">${esc(o.line)}</p>` : ''}${o.next ? `<p class="sc-next">${esc(o.next)}</p>` : ''}
      </div>`;
      later(250, () => sfx('fanfare'));
      later(mode === 3 ? 1150 : mode === 1 ? 1000 : 850, () => confetti(S, cols));
      await wait(o.single ? 60000 : 7500);
    };
    const sceneRoad = async () => {
      mark('road'); sfx('tab');
      const r = o.record || {}, ps = C.players || [];
      const tiles = [['Series', (r.sw || 0) + '–' + (r.sl || 0)], ['Games', (r.gw || 0) + '–' + (r.gl || 0)], ['Goals', ps.reduce((x, p) => x + (p.g || 0), 0)], ['Saves', ps.reduce((x, p) => x + (p.sv || 0), 0)]];
      stage.innerHTML = `<div class="sc-road">
        <h2>Road to the title</h2><p class="sc-sub">${esc(o.title || '')}</p>
        <div class="sc-rec">${tiles.map(([k, v], i) => `<div style="--i:${i}"><b>${esc(v)}</b><small>${k}</small></div>`).join('')}</div>
        <div class="sc-path">${(o.path || []).slice(-8).map((m, i) => `<div class="sc-pm${m.w > m.l ? '' : ' lost'}" style="--i:${i}"><small>${esc(m.round)}</small><b>${esc(m.opp)}</b><span>${m.w}–${m.l}</span></div>`).join('')}</div>
        ${ps.length > 1 ? `<div class="sc-pstats${ps.length > 2 ? ' three' : ''}">${ps.slice(0, 3).map((p) => `<div><b>${esc(p.flag || '')} ${esc(p.name)}</b><span>${p.g || 0} G · ${p.a || 0} A · ${p.sv || 0} Sv</span></div>`).join('')}</div>` : ''}
        ${o.next ? `<p class="sc-next">${esc(o.next)}</p>` : ''}
        <button class="sc-done" type="button">Continue <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button>
      </div>`;
      stage.querySelector('.sc-done').addEventListener('click', finish);
      el.querySelector('.cer-next').innerHTML = 'Finish ' + window.RLIcon('chev-right');
      later(1100, () => { const bt = stage.querySelector('.sc-done'); if (bt) bt.focus({ preventScroll: true }); });
      await wait(120000);
    };
    (async () => {
      if (o.final && o.runner) { await sceneFinal(); if (S.dead) return; }
      if (o.mvp) { await sceneMvp(); if (S.dead) return; }
      if (o.goal) { await sceneGoal(); if (S.dead) return; }
      await sceneChamp(); if (S.dead) return;
      if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; } if (o.top) { const cv = el.querySelector('.sc-confetti'); if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); await topScene(o, { mark, sfx, later, wait, stage, el, S }); if (S.dead) return; }
      if (!o.single) { await sceneRoad(); if (S.dead) return; }
      finish();
    })();
  }

  /* ---------- goal of the tournament: replay on the pitch ---------- */
  const styleName = (e) => (e && e.style && global.RLPitch && global.RLPitch.STYLES && global.RLPitch.STYLES[e.style] ? global.RLPitch.STYLES[e.style].label : '');
  /** every mechanic in the goal, in order ("Air dribble + Flip reset") */
  const comboName = (e) => { const l = (e.facts && e.facts.mech && e.facts.mech.length > 1 ? e.facts.mech : e.combo) || [], M = (global.RLPhysPitch && global.RLPhysPitch.MECH) || {}, S = (global.RLPitch && global.RLPitch.STYLES) || {}; const nm = (k) => M[k] || (S[k] && S[k].label) || k; return l.length > 1 ? (global.RLPhysPitch && global.RLPhysPitch.moves ? global.RLPhysPitch.moves(l, nm) : l.map(nm).join(' + ')) : styleName(e); };
  /** The ten goals with the most difficult mechanics, counted down from ten to one (js/app.js builds the rows): of an event, or on awards night of a season. C: the tools of the show it is in. */
  async function topScene(o, C) {
    const { mark, sfx, later, wait, stage, el, S } = C;
    mark('top'); sfx('whoosh');
    stage.innerHTML = `<div class="sc-road sc-top"><h2>${esc(o.top.title())}</h2><p class="sc-sub">By how difficult the mechanics are</p><div class="sc-toplist" aria-live="polite"></div></div>`;
    const box = stage.querySelector('.sc-toplist'), t0 = Date.now(); let skip = false; S.advance = () => { skip = true; };
    while (o.top.busy() && !skip && Date.now() - t0 < 60000) { const [i, n] = o.top.busy(); box.innerHTML = `<p class="tg-wait"><span class="tg-bar"><i style="width:${Math.round(i / n * 100)}%"></i></span>Playing out the goals nobody watched: ${i} of ${n}</p>`; await new Promise((r) => S.timers.push(setTimeout(r, 200))); if (S.dead) return; }
    S.advance = null; const rows = o.top.rows(); if (!rows.length) return; stage.querySelector('h2').textContent = o.top.title();
    box.innerHTML = rows.join(''); const gap = reduce() ? 0 : 420;
    [...box.children].reverse().forEach((x, i, l) => later(300 + i * gap, () => { x.classList.add('in'); sfx(i === l.length - 1 ? 'impact' : 'count'); if (box.scrollHeight > box.clientHeight) x.scrollIntoView({ block: 'nearest' }); }));
    // every goal in the list can be watched: the ceremony waits, and the list is back afterwards
    const bt = el.querySelector('.cer-next'), nextHTML = bt.innerHTML, html = stage.innerHTML; let pick = -1, stay = 300 + rows.length * gap + 14000;
    const list = stage.querySelector('.sc-top'); for (;;) {
      const box2 = stage.querySelector('.sc-toplist'); box2.onclick = (ev) => { const r = ev.target.closest('.tg-r'); if (!r) return; pick = +r.dataset.i; if (S.advance) { const f = S.advance; S.advance = null; f(); } };
      pick = -1; await wait(stay); if (S.dead || pick < 0) return;
      const g = o.top.goal(pick), at = pick; if (!g) continue; bt.innerHTML = 'Back to list';
      await goalScene(stage, g, { goal: 'No. ' + (at + 1) + ' of the top goals' }, wait, S); if (S.dead) return; if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
      bt.innerHTML = nextHTML; stage.innerHTML = ''; stage.appendChild(list); list.querySelectorAll('.tg-r').forEach((x) => x.classList.add('in')); const r = list.querySelectorAll('.tg-r')[at]; if (r) r.focus({ preventScroll: true }); stay = 120000;
    }
  }
  /** The moves of a recorded goal in the order they happen, with the seconds before the goal: [{ k, at, label }]. */
  const movesOf = (e) => { const f = e.facts || {}, m = f.mech || [], M = (global.RLPhysPitch && global.RLPhysPitch.MECH) || {}, S = (global.RLPitch && global.RLPitch.STYLES) || {}; return f.at && f.at.length === m.length ? m.map((k, i) => ({ k, at: f.at[i], label: M[k] || (S[k] && S[k].label) || k })) : []; };
  async function goalScene(stage, g, L, wait, S) {
    const e = g.event;
    const chips = () => `${comboName(e) ? `<span class="hot">${esc(comboName(e))}</span>` : ''}${g.diff ? `<span class="hot">Difficulty ${g.diff.toFixed(1)}</span>` : ''}<span>${esc(g.clock)}</span><span>${e.speed} km/h</span>${e.assist ? `<span>Assist: ${esc(e.assist)}</span>` : '<span>Solo goal</span>'}${e.ot ? '<span class="hot">Overtime winner</span>' : ''}`;
    stage.innerHTML = `<div class="cer-scene cer-goal-title sc-goal">
        <div class="sc-spot" aria-hidden="true"></div>
        <span class="si-kicker">${esc(L.goal || 'Goal of the tournament')}</span>
        <h2>${esc(e.scorer)}</h2>
        <p>${esc(g.A.name)} vs ${esc(g.B.name)} · ${esc(g.label)}</p>
        <div class="cer-chips">${chips()}</div>
      </div>`;
    // a goal only simulated is being played out in physics for its recording (js/app.js reenactGoal): give it a few
    // more seconds on the title card if it is not there yet; then the real style, speed and recording are shown
    const t0 = Date.now();
    if (g.pending && !g.reel) {
      let tm = 0, skip = null, gone = false; const box = stage.querySelector('.cer-goal-title'); S.timers.push(setTimeout(() => { if (!g.reel && box.isConnected) box.insertAdjacentHTML('beforeend', '<p class="cer-load" role="status">Getting the replay ready…</p>'); }, 2500));
      const hit = await Promise.race([g.pending, new Promise((r) => { tm = setTimeout(r, 60000); S.timers.push(tm); skip = () => { gone = true; r(); }; S.advance = skip; })]);
      clearTimeout(tm); { const l = stage.querySelector('.cer-load'); if (l) l.remove(); } if (S.advance === skip) S.advance = null;
      if (S.dead) return;
      if (hit) { g.reel = hit.reel; const c = stage.querySelector('.cer-chips'); if (c) c.innerHTML = chips(); } else if (g.cancel) g.cancel();
      if (gone) return; // (he did not want to wait: on to the next scene)
    }
    if (Date.now() - t0 < 2600) await wait(2600 - (Date.now() - t0));
    if (S.dead) return;
    if (!global.RLPitch) return;
    const before = [e.score[0] - (e.side === 'A' ? 1 : 0), e.score[1] - (e.side === 'B' ? 1 : 0)];
    const atk = e.side === 'A' ? g.A : g.B;
    stage.innerHTML = `<div class="cer-scene cer-replay">
        <div class="cer-rp-top"><span class="cer-rec"><i></i>Replay</span>
          <span class="cer-board"><b style="--c:#1f8bff">${esc(g.A.tag || g.A.name)}</b><em>${before[0]}</em><span>–</span><em>${before[1]}</em><b style="--c:#f2542d">${esc(g.B.tag || g.B.name)}</b></span>
          <span class="cer-rp-clock">${esc(g.clock)}</span></div>
        <div class="cer-area"><div class="cer-pitch ${e.side === 'A' ? 'to-r' : 'to-l'}"><canvas width="1100" height="820" aria-label="Replay of the goal on a top-down pitch"></canvas>${g.reel && movesOf(e).length ? `<div class="cer-moves" aria-hidden="true">${movesOf(e).map((x) => `<i data-at="${x.at}">${esc(x.label)}</i>`).join('')}</div>` : ''}<span class="cer-slow">Slow motion</span><div class="cer-cams" role="group" aria-label="Camera"><button type="button" data-c="ball">Ball cam</button><button type="button" data-c="crowd">Crowd cam</button></div></div></div>
        <div class="cer-rp-cap"><b>${esc(e.scorer)}</b> <span>${comboName(e) ? esc(comboName(e)) + ' · ' : ''}${esc(atk.name)} · ${e.speed} km/h${e.assist ? ' · assist ' + esc(e.assist) : ''}</span></div>
      </div>`;
    const cv = stage.querySelector('canvas'), wrap = stage.querySelector('.cer-pitch');
    let pitch;
    // a goal from a physics game is replayed as it really happened (its recording); otherwise the highlight is staged
    const real = !!(g.reel && global.RLReelPitch);
    try { pitch = real ? new global.RLReelPitch(cv, g.A, g.B, g.reel) : new global.RLPitch(cv, g.A, g.B); pitch.theme = g.theme || null; pitch.when = g.when || null; pitch.stadium = g.stadium || null; if (!real) pitch.newGame(); } catch (err) { return; }
    // the replay in the 3D broadcast view (the 2D top-down pitch is the fallback without WebGL)
    let view = null;
    if (global.RLPitch3D) { try { view = new global.RLPitch3D(pitch, { cam: 'auto', replays: false }); view.mount(wrap); view.info = { A: g.A.tag || g.A.name, B: g.B.tag || g.B.name, sa: before[0], sb: before[1], clock: g.clock }; } catch (err) { view = null; } }
    // the picture has the shape it has in a match on this screen (js/pitch3d.js, aspectFor) and is as big as fits: nothing of it is cut off
    const area = stage.querySelector('.cer-area'), fit = () => {
      if (!area.isConnected || !area.clientWidth) return; const W = area.clientWidth, H = area.clientHeight; let shape = 1100 / 820; if (view) { view.shape = 0; shape = view.shape = view.aspectFor(W); }
      const w = Math.floor(Math.min(W, H * shape)); wrap.style.width = w + 'px'; wrap.style.height = Math.round(w / shape) + 'px'; if (view) view.resize();
    };
    fit(); const seer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null; if (seer) seer.observe(area);
    const draw = (dt, cd, simDt) => { if (view && !view.lost) view.render(dt, cd, simDt); else pitch.render(dt, cd); };
    const GT = real ? pitch.duration : 8.8; // staged: the goal lands 8.8 s after kickoff, enough for the director to build it up
    const game = { events: [Object.assign({}, e, { t: GT, ot: false })], ot: false };
    // the cameras of a match: ball cam behind the scorer, or the crowd cam. The choice is kept
    const close = real && e.facts && (e.facts.mech || []).length > 1, who = real ? (g.reel.names || []).indexOf(e.scorer) : -1; if (who >= 0) pitch.star = who;
    const camBox = stage.querySelector('.cer-cams'), setCam = (c) => { if (view) { view.cam.mode = c === 'ball' ? 'ballcam' : 'broadcast'; view.lastMode = null; } camBox.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.c === c)); };
    if (!view) camBox.remove(); else { let c0 = 'ball'; try { c0 = localStorage.getItem('rlsim.goalcam') || 'ball'; } catch (err) { /* blocked */ } setCam(c0); camBox.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; setCam(b.dataset.c); try { localStorage.setItem('rlsim.goalcam', b.dataset.c); } catch (err) { /* blocked */ } }); }
    let t = 0, last = performance.now(), fired = 0; const marks = [...stage.querySelectorAll('.cer-moves i')]; // (each move lights up when it happens)
    const startedAt = last;
    await new Promise((res) => {
      S.advance = res;
      const frame = (now) => {
        if (S.dead) return res();
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (now - startedAt < 900) { draw(dt, now - startedAt < 450 ? '3' : 'GO!', 0); S.raf = requestAnimationFrame(frame); return; }
        const slow = !fired && GT - t < 1.4;
        wrap.classList.toggle('slow', slow);
        if (!view && GT - t < 3.2) wrap.classList.add('zoom');
        const rate = fired ? 0.5 : slow ? 0.35 : close ? 0.9 : 1.25;
        const t0 = t; t += dt * rate; marks.forEach((x) => { if (!x.classList.contains('on') && t >= GT - x.dataset.at) x.classList.add('on'); });
        try {
          pitch.update(t, t - t0, game, false);
          if (!fired && t >= GT) { fired = now; pitch.goal(e.side); if (view) { try { view.onGoal(e, 1); view.info.sa = e.score[0]; view.info.sb = e.score[1]; } catch (err) { /* keep going */ } } stage.querySelector('.cer-replay').classList.add('scored'); const em = stage.querySelectorAll('.cer-board em'); em[0].textContent = e.score[0]; em[1].textContent = e.score[1]; }
          draw(dt, null, t - t0);
        } catch (err) { return res(); }
        if (fired && now - fired > 3200) return res();
        if (now - startedAt > 30000 + GT * 6000) return res(); // safety net (a slow phone shows a long goal slowly: it must still get to the goal)
        S.raf = requestAnimationFrame(frame);
      };
      S.raf = requestAnimationFrame(frame);
    });
    S.advance = null;
    if (S.raf) cancelAnimationFrame(S.raf);
    if (seer) seer.disconnect(); if (view) { try { view.dispose(); } catch (err) { /* ignore */ } }
  }


  /* ---------- season awards night (career mode, js/careerx.js builds the data) ----------
   * o = { season, kicker, palette, mine: teamId, awards: [{ key, title, short, blurb, icon,
   *        nominees: [{ name, flag, photo, badge, teamName, stat, crest, you }], winner: {…}, team: [{…}] }] }
   * Scenes: the opening card → for every award the nominees, an envelope moment, the winner under the spotlight
   * (a golden statuette, the name letter by letter, confetti) → a recap of the night. Same controls as the trophy
   * ceremonies: Next ▸ skips a beat, Skip ends it, Space / → / Enter and Esc. */
  const STATUE = `<svg class="sc-medal aw-statue" viewBox="0 0 160 260" aria-hidden="true">
      <path class="cu" d="M80 8 L92 40 L126 41 L99 61 L109 94 L80 75 L51 94 L61 61 L34 41 L68 40Z"/>
      <path class="cu" d="M70 98 H90 L94 186 H66Z"/><path class="sh" d="M74 104 L72 180"/>
      <path class="cu" d="M44 186 H116 L124 214 H36Z"/><rect class="cu" x="28" y="214" width="104" height="24" rx="4"/>
      <path class="st" d="M58 226 H102"/></svg>`;
  function awards(o, done) {
    stop();
    const pal = o.palette || { a: '#d4a017', b: '#0b0f22', c: '#fcd34d' };
    const list = o.awards || [];
    const el = document.createElement('div');
    el.className = 'side-cer si-m3 aw-night';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Season awards ceremony');
    el.style.cssText = `--a:${pal.a};--b:${pal.b};--c:${pal.c};--c3:${pal.c}`;
    const steps = [['open', 'Awards night']].concat(list.map((x, i) => ['a' + i, x.short || x.title]), o.top ? [['top', 'Goals of the season']] : [], [['recap', 'The winners']]);
    el.innerHTML = `<div class="si-bg" aria-hidden="true"></div><div class="sc-beams" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <div class="sc-stage"></div><canvas class="sc-confetti" aria-hidden="true"></canvas>
      <div class="cer-ui"><div class="cer-steps">${steps.map(([k, l]) => `<span data-k="${k}">${esc(l)}</span>`).join('')}</div><span class="aw-count"></span>
        <div class="cer-btns"><button class="cer-next" type="button">Next <svg class="ic ic-chev-right" aria-hidden="true"><use href="#i-chev-right"></use></svg></button><button class="cer-skip" type="button">Skip ceremony</button></div></div>`;
    document.body.appendChild(el);
    document.documentElement.classList.add('cer-open');
    const S = (cur = { el, timers: [], dead: false, raf: 0, advance: null });
    const stage = el.querySelector('.sc-stage');
    const finish = () => { if (S.dead) return; stop(); if (done) done(); };
    const next = () => { if (S.advance) { const f = S.advance; S.advance = null; f(); } };
    el.querySelector('.cer-next').addEventListener('click', next);
    el.querySelector('.cer-skip').addEventListener('click', finish);
    S.onKey = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); finish(); } else if (ev.key === ' ' || ev.key === 'ArrowRight' || ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); next(); } };
    document.addEventListener('keydown', S.onKey, true);
    const wait = (ms) => new Promise((res) => { const t = setTimeout(() => { S.advance = null; res(); }, ms); S.timers.push(t); S.advance = () => { clearTimeout(t); res(); }; });
    const later = (ms, f) => S.timers.push(setTimeout(() => { if (!S.dead) f(); }, ms));
    const mark = (k) => { el.querySelectorAll('.cer-steps span').forEach((x) => { x.classList.toggle('on', x.dataset.k === k); if (x.dataset.k === k) { x.classList.add('seen'); x.scrollIntoView({ block: 'nearest', inline: 'center' }); } }); const i = steps.findIndex((s) => s[0] === k); el.querySelector('.aw-count').textContent = i > 0 && i <= list.length ? `Award ${i} of ${list.length}` : ''; };
    const sfx = (n) => global.RLSfx && global.RLSfx.play(n);
    let li = 0;
    const big = (n) => `<span class="sc-word">${String(n).split(' ').map((w) => `<span class="sc-w">${Array.from(w).map((ch) => `<i style="--i:${li++}">${esc(ch)}</i>`).join('')}</span>`).join(' ')}</span>`;
    const who = (w) => (w.crest ? `<span class="aw-crest">${w.badge || ''}</span>` : face(w));
    const card = (w, i, cls) => `<div class="aw-nom ${cls || ''}${w.you ? ' you' : ''}" style="--i:${i}">${who(w)}<b>${esc(w.flag || '')} ${esc(w.name)}</b><span class="aw-team">${w.crest ? '' : w.badge || ''}<small>${esc(w.teamName || '')}</small></span><em>${esc(w.stat || '')}</em>${w.you ? '<i class="aw-you">You</i>' : ''}</div>`;
    sfx('whoosh');

    const sceneOpen = async () => {
      mark('open');
      stage.innerHTML = `<div class="sc-champ aw-open"><div class="sc-spot" aria-hidden="true"></div>${STATUE}
        <span class="si-kicker">${esc(o.kicker || '')}</span>
        <h1 class="sc-name">${big('Awards night')}</h1>
        <div class="aw-marquee">${list.map((x, i) => `<span style="--i:${i}">${esc(x.icon || '🏅')} ${esc(x.title)}</span>`).join('')}</div>
        <p class="sc-next">The best of RLCS ${esc(o.season)}. ${list.length} awards${o.top ? ' and the goals of the season' : ''}, one night.</p></div>`;
      later(300, () => sfx('fanfare'));
      await wait(4200);
    };
    const sceneAward = async (x, i) => {
      mark('a' + i);
      const isTeam = !!x.team;
      // nominees (Team of the Year is named as a line-up instead)
      if (!isTeam) {
        stage.innerHTML = `<div class="aw-stage"><span class="si-kicker">${esc(x.icon || '🏅')} ${esc(x.title)}</span>
          <h2 class="aw-h">The nominees are…</h2><p class="aw-blurb">${esc(x.blurb || '')}</p>
          <div class="aw-noms">${x.nominees.map((n, k) => card(n, k)).join('')}</div></div>`;
        x.nominees.forEach((_, k) => later(450 + k * 420, () => sfx('count')));
        await wait(1500 + x.nominees.length * 420 + 1200); if (S.dead) return;
        // the envelope
        stage.innerHTML = `<div class="aw-stage aw-env"><div class="aw-envelope" aria-hidden="true"><i></i></div><h2 class="aw-h">And the winner is…</h2></div>`;
        sfx('whoosh');
        await wait(1500); if (S.dead) return;
      }
      li = 0;
      const W = x.winner;
      const lead = isTeam ? `<div class="sc-trio aw-trio">${x.team.map((p, k) => `<div class="sc-pl p${k}${p.you ? ' you' : ''}">${face(p)}<b>${esc(p.flag || '')} ${esc(p.name)}</b><small>${esc(p.teamName || '')} · ${esc(p.stat || '')}</small></div>`).join('')}</div>`
        : `<div class="aw-win-who">${who(W)}</div><h1 class="sc-name aw-wname">${big(W.name)}</h1>
           <div class="sc-club">${W.crest ? '' : W.badge || ''}<span>${esc(W.flag || '')} ${esc(W.teamName || '')}</span></div>
           <div class="aw-stat"><b>${esc(W.stat || '')}</b></div>`;
      stage.innerHTML = `<div class="sc-champ aw-win${isTeam ? ' aw-team-win' : ''}${(W && W.you) || (isTeam && x.team.some((p) => p.you)) ? ' mine' : ''}">
        <div class="sc-spot" aria-hidden="true"></div>${STATUE}
        <span class="si-kicker">${esc(o.kicker || '')}</span>
        ${isTeam ? `<h1 class="sc-name aw-wname">${big('Team of the Year')}</h1>` : ''}
        ${lead}
        <div class="sc-label">${esc(isTeam ? 'RLCS ' + o.season : x.title)}</div>
        ${(W && W.you) || (isTeam && x.team.some((p) => p.you)) ? '<p class="sc-next aw-mine">One of yours! 🎉</p>' : ''}
      </div>`;
      later(200, () => sfx('fanfare'));
      later(isTeam ? 1700 : 900, () => confetti(S, [pal.a, pal.c, '#ffffff', '#ffe58a']));
      await wait(isTeam ? 6500 : 5200);
      if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
      const cv = el.querySelector('.sc-confetti'); if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
    };
    const sceneRecap = async () => {
      mark('recap'); sfx('tab');
      stage.innerHTML = `<div class="sc-road aw-recap"><h2>RLCS ${esc(o.season)} award winners</h2><p class="sc-sub">${esc(o.kicker || '')}</p>
        <div class="aw-grid">${list.map((x, i) => { const w = x.team ? null : x.winner; return `<div class="aw-cell${(w && w.you) || (x.team && x.team.some((p) => p.you)) ? ' you' : ''}" style="--i:${i}"><small>${esc(x.icon || '🏅')} ${esc(x.title)}</small><b>${esc(x.team ? x.team.map((p) => p.name).join(' · ') : (w.flag ? w.flag + ' ' : '') + w.name)}</b><span>${esc(x.team ? 'Team of the Year' : w.teamName || '')}</span></div>`; }).join('')}</div>
        <button class="sc-done" type="button">Continue <svg class="ic ic-right" aria-hidden="true"><use href="#i-right"></use></svg></button></div>`;
      stage.querySelector('.sc-done').addEventListener('click', finish);
      el.querySelector('.cer-next').innerHTML = 'Finish ' + window.RLIcon('chev-right');
      later(900, () => { const bt = stage.querySelector('.sc-done'); if (bt) bt.focus({ preventScroll: true }); });
      await wait(120000);
    };
    (async () => {
      await sceneOpen(); if (S.dead) return;
      for (let i = 0; i < list.length; i++) { await sceneAward(list[i], i); if (S.dead) return; }
      if (o.top) { await topScene(o, { mark, sfx, later, wait, stage, el, S }); if (S.dead) return; }
      await sceneRecap(); if (S.dead) return;
      finish();
    })();
  }

  /** One goal on its own (the top 10 list): the title card and its recording. g: as o.goal of play(); L = { palette, kicker }. */
  function replay(g, L, done) {
    stop(); const pal = L.palette || { a: '#1f8bff', b: '#121A2E', c: '#d4a017' }, el = document.createElement('div'); el.className = 'side-cer si-m3';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', L.kicker + ', replay'); el.style.cssText = `--a:${pal.a};--b:${pal.b};--c:${pal.c};--c3:${pal.c}`;
    el.innerHTML = '<div class="si-bg" aria-hidden="true"></div><div class="sc-stage"></div><div class="cer-ui"><div class="cer-steps"></div><div class="cer-btns"><button class="cer-skip" type="button">Back to the list</button></div></div>';
    document.body.appendChild(el); document.documentElement.classList.add('cer-open');
    const S = (cur = { el, timers: [], dead: false, raf: 0, advance: null }), finish = () => { if (S.dead) return; stop(); if (done) done(); };
    el.querySelector('.cer-skip').addEventListener('click', finish);
    S.onKey = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); finish(); } else if (/^( |ArrowRight|Enter)$/.test(ev.key)) { ev.preventDefault(); ev.stopPropagation(); if (S.advance) { const f = S.advance; S.advance = null; f(); } } };
    document.addEventListener('keydown', S.onKey, true);
    const wait = (ms) => new Promise((res) => { const t = setTimeout(() => { S.advance = null; res(); }, ms); S.timers.push(t); S.advance = () => { clearTimeout(t); res(); }; });
    goalScene(el.querySelector('.sc-stage'), g, { goal: L.kicker }, wait, S).then(finish, finish);
  }
  global.RLCeremony = { play, stop, hexA, awards, replay };

  /* ================= the host draw =================
   * A short live show that ends with next event's city, hosted by Dribbles, a ball with opinions. Twelve kinds of show (career.js picks one that has not been on for a while):
   *   board  a departure board, the destination flapping in letter by letter
   *   cards  a shortlist of four postcards, sent home one by one
   *   guess  three clues and four cities: tap the one you think it is
   *   wall   every candidate lit up on a wall, the lights going out until one is left
   *   wheel  a wheel of eight cities that nearly stops one too early
   *   race   four cities, four cars, one finish line
   *   shoot  a shootout: miss and you are out
   *   cup    eight cities in a knockout bracket
   *   boxes  six boxes to open: the last one left is the host
   *   scratch  a scratch card (Dribbles does it if nobody else will)
   *   letter  an envelope. Not that one. Not that one either
   *   claw   a claw machine with slippery claws
   * o = { kind, city, country, flag, pal:{a,b,c}, title, kicker, venue, when, record, chips, go, regionOf(city), others:[{city,country,flag,pal}], seed,
   *       onGuess(right), tally, after }
   */
  const QUIP = {
    snow: ['{c} is out. The boost pads froze over.', 'Not {c}. The keeper slid all the way home.'], desert: ['{c} is out. The tyres melted in rehearsal.', 'Not {c}. Sand in the boost, sand everywhere.'],
    storm: ['{c} is out: rained off, indoors, somehow.', 'Not {c}. Lightning took the scoreboard.'], fog: ['{c} is out. We drove there and couldn’t find it.', 'Not {c}. It’s in there somewhere, behind the fog.'],
    tropic: ['{c} is out. The jury went to the beach and never came back.', 'Not {c}. Nobody would have left again.'], golden: ['{c} is out. Beautiful light, wrong year.', 'Not {c}. The sunset kept winning MVP.'],
    starry: ['{c} is out. Too romantic for a demo.', 'Not {c}. Everyone was looking at the sky.'], neon: ['{c} is out. The jury is still at the arcade.', 'Not {c}. The electricity bill, mostly.'],
    volcano: ['{c} is out. {l} asked for a wildcard, and nobody wants to say no in person.'], castle: ['{c} is out. We couldn’t get the team buses over the drawbridge.'], bridge: ['{c} is out. We’ll cross that bridge another year.'], windmill: ['{c} is out. Someone kept taking aerials off the windmill.'],
    waterfall: ['{c} is out. Great pitch. Very damp.'], mountain: ['{c} is out. Ceiling shots, yes. Mountain shots, no.'], palms: ['{c} is out. Too many flip-flops, not enough flip resets.'], stadium: ['{c} is out. The football club wanted its grass back.'], lighthouse: ['{c} is out. The last man kept being distracted by {l}.'], opera: ['{c} is out. The audience shushed the casters.'],
    any: ['{c} is out. Lovely bid, wrong envelope.', 'Not {c}. They hit the post. Twice.', '{c} is out in overtime.', 'Not {c}. So close, and then a demo.', '{c}: “What a save!” … “What a save!” … out.', 'Not {c}. The vote went seven games.', '{c} is out. They’ll be back, and they’ll be louder.', 'Not {c}. The zero-second goal didn’t count.',
      '{c} is out. Their mascot demoed the jury.', 'Not {c}. They forgot to press “ready up”.', '{c} is out. The bid was 40 pages of “Nice shot!”.', 'Not {c}. The arena Wi-Fi password was “password”.', '{c} is out. Whiffed the kickoff.', 'Not {c}. Double commit on the paperwork.', '{c} is out. Somebody scored on their own net.', 'Not {c}. They asked for best of 21.', '{c} is out. The presentation went to 0:00 and kept bouncing.', 'Not {c}. They were ahead, and then they weren’t.'],
  };
  const fallen = (x, r) => { const l = (r() < 0.5 && QUIP[x.kind]) || (r() < 0.65 && QUIP[x.mood]) || QUIP.any, q = l.filter((t) => x.lm || !t.includes('{l}')); return (q.length ? q : QUIP.any)[Math.floor(r() * (q.length || QUIP.any.length))].replace(/\{c\}/g, x.city).replace(/\{l\}/g, x.lm.replace(/^The /, 'the ')); };
  const rndOf = (seed) => { let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const BALL = '<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="dbG" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="#f4f7fb"/><stop offset=".55" stop-color="#b9c3d2"/><stop offset="1" stop-color="#5d6980"/></radialGradient><clipPath id="dbC"><circle cx="50" cy="50" r="46"/></clipPath></defs><circle cx="50" cy="50" r="46" fill="url(#dbG)"/><g clip-path="url(#dbC)" fill="none" stroke="#2b3447" stroke-width="2.6" opacity=".5"><path d="M50 -4 L66 6 V26 L50 36 L34 26 V6Z M18 14 L34 26 V6 M82 14 L66 26 M2 34 L18 26 L34 26 M98 34 L82 26 L66 26 M50 104 V84 M22 96 L34 80 L50 84 L66 80 L78 96 M2 66 L14 74 L34 80 M98 66 L86 74 L66 80"/></g><g class="db-face"><g class="db-brow" stroke="#141a28" stroke-width="4" stroke-linecap="round"><path d="M27 36 L41 34"/><path d="M59 34 L73 36"/></g><g class="db-eyes"><ellipse cx="35" cy="50" rx="9.5" ry="11" fill="#fff"/><ellipse cx="65" cy="50" rx="9.5" ry="11" fill="#fff"/><g class="db-pup" fill="#141a28"><circle cx="36" cy="51" r="5"/><circle cx="66" cy="51" r="5"/></g></g><path class="db-mouth" d="M40 69 Q50 76 60 69" fill="none" stroke="#141a28" stroke-width="4.5" stroke-linecap="round"/><ellipse class="db-open" cx="50" cy="71" rx="8" ry="7" fill="#141a28"/></g></svg>';
  let show = null;
  function hostDraw(o) {
    if (show) show.end(true);
    const R = rndOf(o.seed), pick = (l) => l[Math.floor(R() * l.length)], still = reduce(), A = global.RLCutscene.about, sfx = (n) => global.RLSfx && global.RLSfx.play(n);
    const me = Object.assign({ city: o.city, country: o.country, flag: o.flag, pal: o.pal }, A(o.city, o.country)), them = o.others.map((x) => Object.assign({}, x, A(x.city, x.country)));
    const mix = (l) => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const col = (p) => `--a:${p.a};--b:${p.b};--c:${p.c}`, land = (x) => `<svg class="hs-lm" viewBox="230 0 1140 575" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><path d="${x.path}"/></svg>`;
    const el = document.createElement('div'); el.className = `hdraw hs hk-${o.kind}${still ? ' still' : ''}`; el.style.cssText = col(o.pal);
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', o.kicker + ': ' + o.title);
    el.innerHTML = `<div class="hs-sky" aria-hidden="true"><i class="hs-sun"></i>${land(me)}</div><canvas class="sc-confetti hs-conf" aria-hidden="true"></canvas>
      <header class="hs-head"><small>${esc(o.kicker)}</small><h2>${esc(o.title)}</h2></header>
      <div class="hs-stage"></div>
      <div class="hs-talk"><span class="hs-ball">${BALL}</span><p class="hs-say" aria-live="polite"></p></div>
      <div class="hs-foot"><div class="hd-season">${o.chips}</div><div class="hd-ui"><button class="btn hd-skip" type="button">Skip to the host</button><button class="btn primary hd-go" type="button">${o.go}</button></div></div>`;
    document.body.appendChild(el); document.documentElement.classList.add('cer-open');
    const S = { el, dead: false, timers: [], raf: 0 }, $ = (q) => el.querySelector(q), stage = $('.hs-stage'); let done = false, guess = null;
    const wait = (ms) => new Promise((r) => S.timers.push(setTimeout(r, ms)));
    const say = (t, mood) => { const p = $('.hs-say'), b = $('.hs-ball'); p.textContent = t; p.classList.remove('in'); void p.offsetWidth; p.classList.add('in'); b.className = 'hs-ball m-' + (mood || 'talk'); void b.offsetWidth; b.classList.add('hop'); };
    const alive = () => !S.dead && !done;
    const end = (now) => { S.dead = true; S.timers.forEach(clearTimeout); if (S.raf) cancelAnimationFrame(S.raf); document.removeEventListener('keydown', onKey, true); document.documentElement.classList.remove('cer-open'); if (show === S) show = null; if (now) { el.remove(); return; } el.classList.add('out'); setTimeout(() => { el.remove(); if (o.after) o.after(); }, still ? 0 : 260); };
    S.end = end; show = S;
    function reveal() {
      if (done || S.dead) return; done = true; S.timers.forEach(clearTimeout); el.classList.add('done');
      const hello = `${me.hello} ${me.city}!`, len = Math.max(...me.city.split(/[ -]/).map((w) => w.length));
      stage.innerHTML = `<div class="hs-win"><span class="hs-hello">${esc(hello)}</span><b class="hs-city" style="--len:${len}">${esc(me.city)}</b>${me.nick ? `<em>${esc(me.nick)}</em>` : ''}<span class="hs-facts"><span>${me.flag || ''} ${esc(me.country)}</span>${o.venue ? `<span>${esc(o.venue)}</span>` : me.lm ? `<span>${esc(me.lm)}</span>` : ''}<span>${esc(o.record)}</span></span></div>`;
      const right = guess === me.city, line = guess ? (right ? pick(['You called it! Are you on the jury?', 'Correct! I’m not even surprised. (I’m very surprised.)', 'Got it! Remind me to ask you about the lottery.']) : pick([`${guess}? Good guess, wrong city.`, `Not ${guess} this time. ${me.city} it is!`]))
        : o.again ? pick([`${me.city}, again! They kept the banners.`, `Back to ${me.city}. They know the way to the arena.`, `${me.city} gets another go!`]) : pick([`${me.city}! Pack your boost.`, `${me.city}, you’re hosting. No pressure.`, `It’s ${me.city}! I need a haircut. Do I have hair?`, `${me.city}! Somebody tell the neighbours.`, `See you in ${me.city}. I’ll roll there.`, `${me.city}! I knew it. I didn’t, but I will say I did.`, `${me.city}. Say it with me. ${me.city}!`, `Book your seats: ${me.city}!`]);
      say(line, 'wow'); if (guess && o.onGuess) { const t = o.onGuess(right); if (t) { const x = document.createElement('small'); x.className = 'hs-tally'; x.textContent = t; $('.hs-say').appendChild(x); } }
      sfx('impact'); if (!still) { S.timers.push(setTimeout(() => sfx('fanfare'), 260)); confetti(S, [o.pal.a, o.pal.c, '#ffffff']); }
      $('.hd-go').focus({ preventScroll: true });
    }
    const onKey = (ev) => { if (ev.key === 'Escape' || (ev.key === 'Enter' && !(ev.target.closest && ev.target.closest('.hs-opt, .hs-box')))) { ev.preventDefault(); ev.stopPropagation(); if (done) end(); else reveal(); } };
    document.addEventListener('keydown', onKey, true); $('.hd-skip').addEventListener('click', reveal); $('.hd-go').addEventListener('click', () => end());

    const post = (x, i) => `<div class="hs-card" data-c="${esc(x.city)}" style="${col(x.pal)};--i:${i}">${land(x)}<b>${esc(x.city)}</b><small>${esc(x.nick || x.country)}</small><i class="hs-x">Out</i></div>`;
    const SHOW = {
      async board() {
        const W = 14, ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', flat = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(), cells = (t, big) => { const u = flat(t).slice(0, W), pad = big ? Math.floor((W - u.length) / 2) : 0; return Array.from({ length: W }, (_, i) => u[i - pad] || ' '); };
        const gone = them.slice(0, 3), STAT = mix(['Diverted', 'No boost', 'Rotating', 'Own goal', 'Delayed', 'Overtime']);
        stage.innerHTML = `<div class="hs-board"><div class="hs-bh"><span>Departures</span><span>${esc(o.when)}</span></div>${gone.map((x, i) => `<div class="hs-row"><span>${esc(x.city)}</span><i>${STAT[i]}</i></div>`).join('')}<div class="hs-main"><small>${esc(o.event)} flight, destination</small><div class="hs-flaps" role="img" aria-label="Destination still turning">${cells('', 1).map(() => '<span> </span>').join('')}</div></div></div>`;
        say(o.first ? 'Good evening, passengers. Your season is about to depart.' : `Good evening, passengers. This is the final call for ${o.event}.`, 'talk'); const f = [...stage.querySelectorAll('.hs-flaps span')], goal = cells(me.city, 1), lock = goal.map(() => false), set = (i, ch) => { if (f[i].textContent === ch) return; f[i].textContent = ch; f[i].classList.remove('fl'); void f[i].offsetWidth; f[i].classList.add('fl'); };
        await wait(1500); if (!alive()) return; let on = true; const spin = async () => { let n = 0; while (on && alive()) { f.forEach((_, i) => { if (!lock[i] && (i + n) % 2 === 0) set(i, ABC[Math.floor(Math.random() * 26)]); }); if (n++ % 2 === 0) sfx('hover'); await wait(75); } }; spin();
        await wait(1500); if (!alive()) return; say(o.first ? 'Twenty-four clubs, one carry-on each. And the destination is…' : 'Boost is not allowed in hand luggage. And the destination is…', 'think'); await wait(700);
        const order = mix(goal.map((_, i) => i)), blanks = order.filter((i) => goal[i] === ' '), letters = order.filter((i) => goal[i] !== ' ');
        for (const i of blanks) { if (!alive()) return; lock[i] = true; set(i, ' '); await wait(60); }
        for (const [k, i] of letters.entries()) { if (!alive()) return; lock[i] = true; set(i, goal[i]); f[i].classList.add('ok'); sfx('count'); if (k === Math.floor(letters.length / 2)) say(pick(['Ooh, I think I know this one.', 'Don’t say it. Don’t say it.', 'Is it…? No. Is it?']), 'wow'); await wait(k > letters.length - 4 ? 620 : 330); }
        on = false; await wait(700); reveal();
      },
      async cards() {
        const four = mix([me, ...them.slice(0, 3)]), out = mix(four.filter((x) => x !== me)); stage.innerHTML = `<div class="hs-cards">${four.map(post).join('')}</div>`;
        say('Four cities made the shortlist. Three of them are about to be very polite about it.', 'talk'); sfx('whoosh'); await wait(3000);
        for (const [k, x] of out.entries()) { if (!alive()) return; if (k === 2) { say('Two left. Nobody blink.', 'think'); stage.querySelectorAll('.hs-card:not(.gone)').forEach((c) => c.classList.add('duel')); await wait(2000); if (!alive()) return; } [...stage.querySelectorAll('.hs-card')].find((c) => c.dataset.c === x.city).classList.add('gone'); sfx('deny'); say(fallen(x, R), 'sad'); await wait(k === 2 ? 1500 : 2700); }
        reveal();
      },
      async guess() {
        const near = them.filter((x) => o.regionOf(x.city) === o.regionOf(me.city)).slice(0, 2), four = mix([me, ...near, ...them.filter((x) => !near.includes(x))].slice(0, 4)), hide = (t) => t.split(me.city).join('…');
        const clues = [['Region', o.regionOf(me.city)], ['Locals say', me.hello + ' …'], ['Known as', hide(me.nick || me.lm || me.country)]];
        stage.innerHTML = `<div class="hs-quiz"><div class="hs-shadow">${land(me)}</div><ul class="hs-clues">${clues.map(([k, v]) => `<li><small>${k}</small><b>${esc(v)}</b></li>`).join('')}</ul><div class="hs-opts" role="group" aria-label="Which city is it?">${four.map((x) => `<button type="button" class="hs-opt" data-c="${esc(x.city)}">${esc(x.city)}</button>`).join('')}</div><div class="hs-time"><i></i></div></div>`;
        const opts = [...stage.querySelectorAll('.hs-opt')]; opts.forEach((b) => b.addEventListener('click', () => { if (done) return; guess = b.dataset.c; opts.forEach((q) => { q.classList.toggle('on', q === b); q.setAttribute('aria-pressed', q === b); }); say(pick([`${guess}? Bold. I like bold.`, `Locking in ${guess}. No take-backs. Fine, one take-back.`, `${guess}. Interesting. Very interesting.`]), 'think'); }));
        say('I know who it is. You get three clues. Tap your guess!', 'talk'); await wait(1600); const li = [...stage.querySelectorAll('.hs-clues li')];
        for (const [k, x] of li.entries()) { if (!alive()) return; x.classList.add('on'); sfx('count'); if (k === 2) stage.querySelector('.hs-shadow').classList.add('on'); if (!guess && k) say(k === 1 ? 'Another one. I’m basically giving it away.' : 'Last clue. That shadow on the wall? Also a clue.', 'talk'); await wait(2300); }
        if (!alive()) return; $('.hs-time').classList.add('on'); await wait(4200); if (!alive()) return; say(guess ? 'Pens down…' : 'No guess? Playing it safe. Here it comes…', 'think'); opts.forEach((b) => { b.disabled = true; });
        for (const x of mix(four.filter((q) => q !== me))) { await wait(520); if (!alive()) return; opts.find((b) => b.dataset.c === x.city).classList.add('no'); sfx('deny'); } await wait(900); reveal();
      },
      async wall() {
        const all = mix([me, ...them.slice(0, 19)]); stage.innerHTML = `<div class="hs-wall">${all.map((x, i) => `<div class="hs-win1" data-c="${esc(x.city)}" style="${col(x.pal)};--i:${i}">${land(x)}<b>${esc(x.city)}</b></div>`).join('')}</div>`;
        const tile = (x) => [...stage.querySelectorAll('.hs-win1')].find((c) => c.dataset.c === x.city); say(`${all.length} cities. One ${o.event}. And I’ve got the light switch.`, 'talk'); await wait(3000); let left = mix(all.filter((x) => x !== me));
        const LINE = ['Good night, good night…', 'Sorry. Not sorry. A bit sorry.', 'This is the best job in the world.', 'It’s getting dark in here.']; let n = 0;
        while (left.length > 1) { if (!alive()) return; const cut = left.length > 9 ? 5 : left.length > 5 ? 3 : 1, bye = left.splice(0, Math.min(cut, left.length - 1)); for (const x of bye) { tile(x).classList.add('off'); sfx('click'); await wait(110); if (!alive()) return; } say(bye.length === 1 ? fallen(bye[0], R) : LINE[n++ % LINE.length], bye.length === 1 ? 'sad' : 'talk'); await wait(bye.length === 1 ? 1900 : 1250); }
        if (!alive()) return; const a = tile(me), b = tile(left[0]); say(`${mix([me.city, left[0].city]).join(' or ')}?`, 'think'); el.classList.add('hush');
        for (let k = 0; k < 9; k++) { a.classList.toggle('dim', k % 2 === 0); b.classList.toggle('dim', k % 2 === 1); sfx('hover'); await wait(170 + k * 45); if (!alive()) return; }
        a.classList.remove('dim'); b.classList.add('off'); sfx('click'); await wait(900); reveal();
      },
    };
    /* eight more shows */
    const code = (x) => x.city.normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase(), CAR = '<svg viewBox="0 0 120 54" aria-hidden="true"><path class="fl" d="M22 30 L0 24 L10 33 L-4 38 L24 40Z"/><path d="M20 38 Q18 24 34 22 L48 9 Q52 6 60 6 L78 7 Q84 8 90 20 L108 25 Q116 28 115 38 L112 42 L22 42Z"/><path class="gl" d="M52 12 L64 11 L64 21 L42 21Z M68 11 L77 12 L83 21 L68 21Z"/><circle cx="38" cy="42" r="10.500"/><circle cx="94" cy="42" r="10.500"/><circle class="gl" cx="38" cy="42" r="4.500"/><circle class="gl" cx="94" cy="42" r="4.500"/></svg>';
    Object.assign(SHOW, {
      async wheel() {
        const l = mix([me, ...them.slice(0, 7)]), n = l.length, st = 360 / n, i = l.indexOf(me), pt = (a, r) => `${(100 + r * Math.sin(a * Math.PI / 180)).toFixed(2)} ${(100 - r * Math.cos(a * Math.PI / 180)).toFixed(2)}`;
        stage.innerHTML = `<div class="hs-wheel"><i class="hs-pin"></i><svg viewBox="0 0 200 200" role="img" aria-label="A wheel of ${n} cities">${l.map((x, k) => { const a = k * st; return `<g style="${col(x.pal)}"><path d="M100 100 L${pt(a - st / 2, 97)} A97 97 0 0 1 ${pt(a + st / 2, 97)}Z"/><text transform="rotate(${a - 90} 100 100)" x="190" y="104" text-anchor="end" style="font-size:${Math.min(13, 118 / Math.max(6, x.city.length))}px">${esc(x.city)}</text></g>`; }).join('')}<circle cx="100" cy="100" r="13"/></svg></div>`;
        const w = $('.hs-wheel svg'), turn = (deg, s, ease) => { w.style.transition = `transform ${s}s ${ease}`; w.style.transform = `rotate(${deg}deg)`; };
        say(pick(['Eight cities, one wheel, zero skill. Perfect.', 'I oiled this wheel myself. With what? Don’t ask.']), 'talk'); await wait(2300); if (!alive()) return;
        const edge = i * st + st / 2, a = 360 * 7 - edge - 3; turn(a, 6.4, 'cubic-bezier(.1,.62,.12,1)'); say('Round and round it goes…', 'wow'); for (let k = 0; k < 26; k++) { S.timers.push(setTimeout(() => sfx('hover'), 6200 * Math.pow(k / 26, 2.2))); }
        await wait(3600); if (!alive()) return; say('Slowing down… come on, wheel…', 'think'); await wait(3100); if (!alive()) return; const nb = l[(i + 1) % n]; say(`${nb.city}! It’s… hang on.`, 'wow'); await wait(1300); if (!alive()) return; turn(a + 9, 0.5, 'cubic-bezier(.5,0,.3,1.5)'); sfx('count'); say(`One more tick! Sorry, ${nb.city}.`, 'sad'); await wait(1700); reveal();
      },
      async race() {
        const l = mix([me, ...them.slice(0, 3)]), N = 10; stage.innerHTML = `<div class="hs-race">${l.map((x) => `<div class="hs-lane" style="${col(x.pal)}"><b>${esc(x.city)}</b><span class="hs-car">${CAR}</span></div>`).join('')}</div>`;
        const cars = [...stage.querySelectorAll('.hs-car')], pos = l.map(() => 0), goal = l.map((x) => (x === me ? 100 : 80 + R() * 14)), put = (k, v) => { pos[k] = v; cars[k].style.setProperty('--p', v / 100); };
        say(pick(['Four cities, four cars. First over the line hosts. No demos, please.', 'Gentlecars, start your boost!']), 'talk'); await wait(2500); for (const t of ['Three…', 'Two…', 'One…']) { if (!alive()) return; say(t, 'think'); sfx('count'); await wait(620); } if (!alive()) return; say('GO!', 'wow'); sfx('whoosh'); stage.firstChild.classList.add('go'); let lead = null;
        for (let s = 1; s <= N; s++) { l.forEach((x, k) => { const even = goal[k] * s / N, j = s === N ? 0 : (R() - 0.5) * 24 * (1 - Math.abs(s / N - 0.5)); put(k, Math.max(pos[k] + 2, Math.min(s === N ? 100 : 91, even + j))); }); sfx('hover'); await wait(780); if (!alive()) return; const f = l[pos.indexOf(Math.max(...pos))]; if (f !== lead && (s === 2 || s === 5 || s === 7)) say(pick([`${f.city} in front!`, `Here comes ${f.city}!`, `${f.city} found a boost pad!`]), 'wow'); else if (s === 8) say('Neck and neck! Do cars have necks?', 'wow'); lead = f; }
        say(`${me.city} by a bumper!`, 'wow'); sfx('goal'); await wait(1500); reveal();
      },
      async shoot() {
        let l = mix([me, ...them.slice(0, 3)]); stage.innerHTML = `<div class="hs-shoot"><div class="hs-goal"><i class="hs-net"></i><span class="hs-keep">${CAR}</span><span class="hs-shot"></span><b class="hs-call"></b></div><ul>${l.map((x) => `<li data-c="${esc(x.city)}" style="${col(x.pal)}"><b>${esc(x.city)}</b><span></span></li>`).join('')}</ul></div>`;
        const row = (x) => [...stage.querySelectorAll('li')].find((q) => q.dataset.c === x.city), ball = $('.hs-shot'), keep = $('.hs-keep'), call = $('.hs-call'); say(pick(['Shootout! Miss and you’re out. The keeper hasn’t slept.', 'Four cities, one goal. Sudden death. Nobody actually dies.']), 'talk'); await wait(2600);
        const kick = async (x, ok) => { if (!alive()) return; stage.querySelectorAll('li').forEach((q) => q.classList.toggle('on', q === row(x))); ball.style.cssText = `${col(x.pal)};--x:0;--y:0`; ball.className = 'hs-shot'; call.textContent = ''; keep.style.setProperty('--k', 0); await wait(520); if (!alive()) return;
          const side = R() < 0.5 ? -1 : 1, how = ok ? 'GOAL!' : pick(['SAVED!', 'POST!', 'OVER!']), at = { 'GOAL!': [side * 0.72, 0.55], 'SAVED!': [side * 0.45, 0.3], 'POST!': [side, 0.5], 'OVER!': [side * 0.4, 1.35] }[how]; ball.style.setProperty('--x', at[0]); ball.style.setProperty('--y', at[1]); ball.classList.add('go'); keep.style.setProperty('--k', how === 'SAVED!' ? at[0] : how === 'GOAL!' ? -side * 0.5 : side * 0.3); sfx('whoosh'); await wait(430); if (!alive()) return;
          call.textContent = how; call.className = 'hs-call ' + (ok ? 'ok' : 'no'); sfx(ok ? 'goal' : 'deny'); row(x).lastChild.insertAdjacentHTML('beforeend', `<i class="${ok ? 'ok' : 'no'}">${ok ? '✓' : '✕'}</i>`); if (!ok) { row(x).classList.add('out'); say(fallen(x, R), 'sad'); } else say(pick([`${x.city} scores! Top corner. Well, a corner.`, `Goal! ${x.city} stays in.`, `Cool as you like, ${x.city}.`]), 'wow'); await wait(ok ? 1050 : 1900); };
        const rest = mix(l.filter((x) => x !== me)), fall = [rest.slice(0, 2), rest.slice(2)]; for (const [k, bad] of fall.entries()) { if (!alive()) return; if (k) { say('Two cities left. This is the big one.', 'think'); await wait(1500); } for (const x of k ? mix(l) : l) { await kick(x, !bad.includes(x)); if (!alive()) return; } l = l.filter((x) => !bad.includes(x)); } reveal();
      },
      async cup() {
        const l = mix([me, ...them.slice(0, 7)]), box = (x) => `<li${x ? ` style="${col(x.pal)}" data-c="${esc(x.city)}"` : ''}><b>${x ? esc(x.city) : ''}</b><span></span></li>`; stage.innerHTML = `<div class="hs-cup"><ol>${l.map(box).join('')}</ol><ol>${box().repeat(4)}</ol><ol>${box().repeat(2)}</ol></div>`; const cols = [...stage.querySelectorAll('ol')];
        say(pick(['Eight cities, one bracket. Single elimination, like my last relationship.', 'We asked the cities to settle it like adults. So: a bracket.']), 'talk'); await wait(2800); let now = l;
        for (let r = 0; r < 3; r++) { const next = []; if (r) { if (!alive()) return; say(r === 1 ? 'Semi-finals! Chairs are being stood on.' : 'The final. I’m not crying, it’s condensation.', 'wow'); await wait(1300); }
          for (let k = 0; k < now.length; k += 2) { if (!alive()) return; const a = now[k], b = now[k + 1], win = a === me || b === me ? me : R() < 0.5 ? a : b, li = [...cols[r].children].slice(k, k + 2), lose = win === a ? b : a, w = 4, z = Math.floor(R() * 4); li.forEach((q) => q.classList.add('play')); if (r === 2) { for (let g = 0; g <= z; g++) { li[win === a ? 0 : 1].lastChild.textContent = g; li[win === a ? 1 : 0].lastChild.textContent = g; sfx('count'); await wait(520); if (!alive()) return; } } await wait([420, 900, 900][r]); if (!alive()) return;
            li.forEach((q) => q.classList.remove('play')); const [W, L] = win === a ? li : li.slice().reverse(); W.lastChild.textContent = w; L.lastChild.textContent = z; W.classList.add('won'); L.classList.add('lost'); sfx('click'); next.push(win); if (r < 2) { const t = cols[r + 1].children[k / 2]; t.outerHTML = box(win); } if (r) say(fallen(lose, R), 'sad'); await wait([420, 2000, 1300][r]); } now = next; }
        reveal();
      },
      async boxes() {
        const bag = them.slice(0, 5); stage.innerHTML = `<div class="hs-boxes">${[1, 2, 3, 4, 5, 6].map((n) => `<button type="button" class="hs-box" aria-label="Open box ${n}"><i class="lid"></i><i class="bx">${n}</i><span></span></button>`).join('')}</div>`; const all = [...stage.querySelectorAll('.hs-box')]; let tap = null;
        all.forEach((b) => b.addEventListener('click', () => { if (tap && !b.disabled) tap(b); })); say('Six boxes. Five hold a city that is not hosting. You open them: the last one left is the host!', 'talk'); await wait(1500);
        for (const [k, x] of bag.entries()) { if (!alive()) return; const shut = all.filter((b) => !b.disabled); let b = await Promise.race([new Promise((r) => { tap = r; }), wait(k ? 3400 : 5500).then(() => null)]); tap = null; if (!alive()) return; if (!b) b = shut[Math.floor(R() * shut.length)];
          b.disabled = true; b.classList.add('open'); b.style.cssText = col(x.pal); b.lastChild.innerHTML = `${land(x)}<b>${esc(x.city)}</b>`; b.setAttribute('aria-label', `${x.city}, not hosting`); sfx('open'); say(k === 4 ? 'And that leaves one box. Don’t shake it!' : fallen(x, R), k === 4 ? 'wow' : 'sad'); await wait(k === 4 ? 900 : 700); }
        if (!alive()) return; all.find((b) => !b.disabled).classList.add('last'); await wait(1900); reveal();
      },
      async scratch() {
        stage.innerHTML = `<div class="hs-scratch" style="${col(me.pal)}">${land(me)}<b>${esc(me.city)}</b><canvas width="600" height="360" aria-label="Scratch card"></canvas></div>`; const cv = $('.hs-scratch canvas'), g = cv.getContext('2d'), G = new Set(), need = 0.5 * 15 * 9;
        const sh = g.createLinearGradient(0, 0, 600, 360); ['#8d97a8', '#d9dfe8', '#98a2b3', '#e4e9f0', '#8d97a8'].forEach((c, k) => sh.addColorStop(k / 4, c)); g.fillStyle = sh; g.fillRect(0, 0, 600, 360); g.fillStyle = 'rgba(30,38,56,.72)'; g.font = '800 52px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('SCRATCH HERE', 300, 180); g.font = '600 25px sans-serif'; g.fillText('One host city guaranteed', 300, 222); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 62; g.lineCap = 'round';
        let last = null, own = false, over = null; const rub = (x, y) => { if (!alive()) return; g.beginPath(); g.moveTo(...(last || [x, y])); g.lineTo(x + 0.1, y); g.stroke(); const [a, b] = last || [x, y], n = Math.ceil(Math.hypot(x - a, y - b) / 18) + 1; for (let k = 0; k <= n; k++) { const cx = Math.floor((a + (x - a) * k / n) / 40), cy = Math.floor((b + (y - b) * k / n) / 40); if (cx >= 0 && cy >= 0 && cx < 15 && cy < 9) G.add(cx * 9 + cy); } last = [x, y]; if (G.size >= need * 0.62 && over) over(); };
        const at = (ev) => { const q = cv.getBoundingClientRect(); return [(ev.clientX - q.left) / q.width * 600, (ev.clientY - q.top) / q.height * 360]; }; cv.addEventListener('pointerdown', (ev) => { own = true; last = null; try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* fine without */ } rub(...at(ev)); }); cv.addEventListener('pointermove', (ev) => { if (ev.buttons || ev.pointerType === 'touch') rub(...at(ev)); });
        const full = new Promise((r) => { over = r; }); say('I bought a scratch card. Go on, you do it: I haven’t got hands.', 'talk'); await Promise.race([full, wait(5500)]); if (!alive()) return;
        if (!own) { say('Nobody? Fine. I’ll use my face.', 'think'); await wait(900); for (let k = 0; k < 46 && G.size < need * 0.62; k++) { if (!alive()) return; if (own) break; if (k % 9 === 0) last = null; rub(k % 18 < 9 ? 40 + (k % 9) * 65 : 560 - (k % 9) * 65, 60 + Math.floor(k / 9) * 62 + (k % 2) * 46); if (k % 3 === 0) sfx('hover'); await wait(85); } }
        if (own) await Promise.race([full, wait(12000)]); if (!alive()) return; stage.firstChild.classList.add('clear'); say('Wait. I can read that!', 'wow'); sfx('confirm'); await wait(1200); reveal();
      },
      async letter() {
        const GAG = mix([['Shopping list', 'Ball wax. Boost, large. Milk.', 'That’s… my shopping list. Moving on.'], ['Parking ticket', 'One octane-shaped car, on the centre circle.', 'A parking ticket. That’s not even my car. I’m a ball.'], ['Dear Dribbles', 'You are not a real ball. Regards, a football.', 'Rude. And jealous.'], ['And the winner is', 'Best Picture.', 'Wrong show! Who packed these?'], ['Invoice', 'Confetti: 4 tonnes. Due: yesterday.', 'We’ll deal with that later. Much later.'], ['Recipe', 'Grandma’s pancakes. Flip twice, no reset.', 'Good recipe. Bad host city.'], ['Coupon', 'Two demos for the price of one.', 'Ooh, I’m keeping that one.']]);
        stage.innerHTML = '<div class="hs-letter"></div>'; const L = stage.firstChild, env = async (html, ms) => { L.innerHTML = `<div class="hs-env"><i class="bk"></i><div class="hs-note">${html}</div><i class="fr"></i><i class="fp"></i></div>`; sfx('whoosh'); await wait(1000); if (!alive()) return; L.firstChild.classList.add('open'); sfx('open'); await wait(ms); };
        say(pick(['The host is written in this envelope. Sealed. Official. Very serious.', 'Envelope, please! Thank you. It’s heavier than I expected.']), 'talk'); await wait(1900);
        for (const [k, t] of GAG.slice(0, 2).entries()) { if (!alive()) return; await env(`<small>${esc(t[0])}</small><b>${esc(t[1])}</b>`, 1300); if (!alive()) return; say(t[2], k ? 'sad' : 'wow'); await wait(2500); if (!alive()) return; L.firstChild.classList.add('toss'); await wait(420); }
        if (!alive()) return; say('Third time lucky. This one smells like a host city.', 'think'); await env(`<small>${esc(o.event)} goes to</small><b>…</b>`, 2300); reveal();
      },
      async claw() {
        const l = mix([me, ...them.slice(0, 8)]), X = (i) => (i < 5 ? 14 + i * 18 : 23 + (i - 5) * 18), Y = (i) => (i < 5 ? 3 : 24); stage.innerHTML = `<div class="hs-claw"><span class="hs-arm"><i class="rope"></i><i class="grab"></i></span>${l.map((x, i) => `<span class="hs-cap" style="${col(x.pal)};left:${X(i)}%;bottom:${Y(i)}%;z-index:${i < 5 ? 1 : 2}"><b>${code(x)}</b></span>`).join('')}</div>`;
        const arm = $('.hs-arm'), caps = [...stage.querySelectorAll('.hs-cap')], move = async (x) => { arm.style.left = x + '%'; sfx('hover'); await wait(850); }, drop = (y) => { arm.style.setProperty('--d', y); };
        say(pick(['Nine cities, one claw. I have spent my whole salary on this machine.', 'The claw decides. The claw has never been wrong. Well, slippery, yes.']), 'talk'); await wait(2500); const order = [...mix(them.slice(0, 8)).slice(0, 2), me];
        for (const [k, x] of order.entries()) { if (!alive()) return; const i = l.indexOf(x), c = caps[i]; await move(20 + R() * 60); if (!alive()) return; await move(X(i)); if (!alive()) return; if (k === 2) say('Easy… easy… nobody sneeze.', 'think'); c.style.zIndex = 5; drop(1 - (Y(i) + 14) / 100); await wait(950); if (!alive()) return; arm.classList.add('shut'); sfx('click'); await wait(300); if (!alive()) return;
          drop(0.24); c.style.transition = 'bottom .9s cubic-bezier(.4,0,.6,1)'; c.style.bottom = '62%'; await wait(950); if (!alive()) return; if (x !== me) { say(`${x.city}! We’ve got ${x.city}! We’ve…`, 'wow'); await wait(1000); if (!alive()) return; arm.classList.remove('shut'); c.style.transition = 'bottom .45s cubic-bezier(.5,0,.9,.6)'; c.style.bottom = Y(i) + '%'; sfx('deny'); await wait(450); if (!alive()) return; c.style.zIndex = i < 5 ? 1 : 2; say(pick([`…dropped ${x.city}. Butter claws.`, `And ${x.city} is back in the pile. The machine is fair. Allegedly.`, `Nope! ${x.city} slipped. I want my coin back.`]), 'sad'); await wait(1700); } else { say('Got one! It’s holding! IT’S HOLDING!', 'wow'); sfx('confirm'); await wait(1500); } }
        reveal();
      },
    });
    if (still) reveal(); else { sfx('whoosh'); (SHOW[o.kind] || SHOW.cards)(); }
  }
  /* ================= the season's maps =================
   * A short film at the start of a season: each map of the rotation in turn, full screen, then the whole line-up.
   * o = { season, maps: [{ id, name, mood, tag }] (games 1 to 7), gone: [names], go, after }
   */
  function mapShow(o) {
    if (show) show.end(true);
    const still = reduce(), sfx = (n) => global.RLSfx && global.RLSfx.play(n), el = document.createElement('div'), pic = (m) => `img/maps/${m.id}.webp`, fresh = o.maps.filter((m) => m.tag);
    el.className = 'hdraw ms' + (still ? ' still' : ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', `RLCS ${o.season} map rotation`);
    el.innerHTML = `<div class="ms-film" aria-hidden="true">${o.maps.map((m, i) => `<div class="ms-shot s${i % 3}${i > 4 ? ' key' : ''}"><img src="${pic(m)}" alt=""><div class="ms-cap"><i>${i + 1}</i><span><small>${i === 6 ? 'Deciding game' : 'Game ' + (i + 1)}</small><b>${esc(m.name)}</b><em>${esc(i === 5 ? 'Always game 6, every season' : i === 6 ? 'If it goes the distance, it ends here' : m.mood)}</em></span>${m.tag ? `<u>${esc(m.tag)}</u>` : ''}</div></div>`).join('')}</div>
      <div class="ms-title"><img src="${pic(o.maps[6])}" alt=""><small>RLCS ${esc(o.season)}</small><h2>The map rotation</h2></div>
      <div class="ms-end"><h2><small>RLCS ${esc(o.season)}</small>The map rotation</h2><ol class="ms-line">${o.maps.map((m, i) => `<li class="${i > 4 ? 'key' : ''}" style="--i:${i}"><img src="${pic(m)}" alt=""><small>${i === 6 ? 'Decider' : 'Game ' + (i + 1)}</small><b>${esc(m.name)}</b>${m.tag ? `<u>${esc(m.tag)}</u>` : ''}</li>`).join('')}</ol>
        ${o.gone.length ? `<p class="ms-gone">Taking a season off: ${o.gone.map((g) => `<span>${esc(g)}</span>`).join(', ')}</p>` : ''}<div class="hs-talk"><span class="hs-ball">${BALL}</span><p class="hs-say"></p></div></div>
      <div class="ms-dots" aria-hidden="true">${o.maps.map(() => '<i></i>').join('')}</div>
      <div class="hd-ui"><button class="btn hd-skip" type="button">Skip</button><button class="btn primary hd-go" type="button">${o.go}</button></div>`;
    document.body.appendChild(el); document.documentElement.classList.add('cer-open');
    const S = { dead: false, timers: [] }, shots = [...el.querySelectorAll('.ms-shot')], dots = [...el.querySelectorAll('.ms-dots i')], at = (ms, f) => S.timers.push(setTimeout(f, ms)); let done = false; show = S;
    const onKey = (ev) => { if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); if (done) S.end(); else finish(); } };
    S.end = (now) => { S.dead = true; S.timers.forEach(clearTimeout); document.removeEventListener('keydown', onKey, true); document.documentElement.classList.remove('cer-open'); if (show === S) show = null; if (now) { el.remove(); return; } el.classList.add('out'); setTimeout(() => { el.remove(); if (o.after) o.after(); }, still ? 0 : 260); };
    const LINES = fresh.length ? [`${fresh[0].name}${fresh[0].tag === 'Back' ? ' is back! I left my keys there.' : '! I have already bumped into everything there.'}`, `${fresh.length === 1 ? 'One map' : ['', '', 'Two', 'Three', 'Four', 'Five'][fresh.length] + ' maps'} swapped. Time to learn some corners again.`] : ['Same maps, new season. I still get lost.', 'Seven maps. I call the one with the good grass.'];
    function finish() { if (done || S.dead) return; done = true; S.timers.forEach(clearTimeout); shots.forEach((x) => x.classList.remove('on')); el.classList.remove('rolling'); el.classList.add('done'); el.querySelector('.hs-say').textContent = LINES[o.maps[0].id.length % 2]; const b = el.querySelector('.hs-ball'); b.className = 'hs-ball m-talk hop'; if (!still) sfx('impact'); el.querySelector('.hd-go').focus({ preventScroll: true }); }
    document.addEventListener('keydown', onKey, true); el.querySelector('.hd-skip').addEventListener('click', finish); el.querySelector('.hd-go').addEventListener('click', () => S.end());
    if (still) { finish(); return; }
    // the film starts when its first pictures are there (after two seconds in any case)
    const ready = Promise.race([Promise.all(shots.slice(0, 3).map((x) => { const im = x.querySelector('img'); return im.decode ? im.decode().catch(() => {}) : null; })), new Promise((r) => setTimeout(r, 2000))]);
    ready.then(() => { if (S.dead || done) return; el.classList.add('open'); sfx('whoosh'); let t = 1900; shots.forEach((x, i) => { at(t, () => { el.classList.add('rolling'); shots.forEach((y, k) => { y.classList.toggle('was', k === i - 1); if (k < i - 1) y.classList.remove('on'); }); x.classList.add('on'); dots.forEach((d, k) => d.classList.toggle('on', k <= i)); sfx(i > 4 ? 'impact' : 'whoosh'); }); t += i === 6 ? 2700 : i === 5 ? 1900 : 1500; }); at(t, finish); });
  }
  global.RLMapShow = { play: mapShow };
  global.RLHostDraw = { play: hostDraw, kinds: ['board', 'cards', 'guess', 'wall', 'wheel', 'race', 'shoot', 'cup', 'boxes', 'scratch', 'letter', 'claw'] };
})(window);
