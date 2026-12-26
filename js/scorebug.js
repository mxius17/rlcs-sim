/*
 * RLScorebug - the broadcast overlay of a live match. The board: event line on top, each team's logo and tag beside its
 * goals, the clock between them (its own tile in overtime), and the series underneath - one mark per game of the
 * series, the home side's wins filling from the left, the away side's from the right, the deciding game outlined.
 * A DOM overlay in the pitch frame, so it is the same in 2D, 3D and full screen. Colours come from the two match
 * colours (the host city's when the event has one, js/pitch.js) and the event theme.
 */
(function (global) {
  'use strict';
  const rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const css = (c) => `rgb(${c.join(',')})`;
  const WHITE = [255, 255, 255], INK = [12, 14, 20], RED = [178, 18, 28];
  /** Text on a coloured tile: white as on air, unless the tile is too light for it. */
  const inkOn = (c) => (contrast(c, WHITE) >= 2.2 ? WHITE : INK);

  /** "RLCS 2026 · Boston Major" -> "Boston Major" (the season is not on the board), and the round in the singular. */
  const eventName = (t) => { const s = String(t || '').split(' · ').filter((x) => !/^(RLCS|Season)\s*[\dSX\-–/ ]*$/i.test(x.trim())).join(' · '); return (s || String(t || '')).replace(/^RLCS\s+\d{4}(-\d+)?\s+/i, ''); };
  const roundText = (r) => String(r || '').replace(/^(Quarter|Semi)-?finals?$/i, '$1final').replace(/^Third-place match$/i, '3rd place');

  function lines(T, m, fallback) {
    const st = (T.stages || []).find((s) => s.id === m.stage) || {};
    const stage = st.type === 'bracket' ? (st.kind === 'double' ? 'Double elim' : 'Playoffs') : st.type === 'swiss' ? 'Swiss stage' : st.type === 'groups' ? String(m.label || '').split(' · ')[0] : '';
    const round = roundText(m.roundName || m.label);
    return [eventName(T.title || fallback), stage, round].map((x) => String(x || '').trim()).filter((x, i, a) => x && a.indexOf(x) === i);
  }

  /** The markup. o: { lines, A, B (tag, badge html, players: names), bo, esc, tile (event tile: { logo, a, b }) }
   *  The board, and round it the players' boost (top corners), the player on the ball (card with photo, numbers) and
   *  his boost dial. On a narrow pitch these sit under it instead of on it (css). */
  function html(o) {
    const e = o.esc, side = (k, t) => `<div class="bug-team ${k}" title="${e(t.tag)}"><div class="bug-logo">${t.badge}</div></div>`;
    const list = (k, t) => `<ol class="ov-side ${k}">${(t.players || []).map((n, i) => `<li data-p="${k}${i}"><b>${t.icons && t.icons[i] ? `<em title="${e(t.styles[i])}">${t.icons[i]}</em>` : ''}${e(n)}</b><span>33</span><i><u></u></i></li>`).join('')}</ol>`;
    return `<div class="bug" id="scoreBug" role="group" aria-label="Scoreboard"><div class="bug-box">
      <div class="bug-line">${o.lines.map((x, i) => `<span class="l${i}">${e(x)}</span>`).join('')}</div>
      <div class="bug-main">${side('a', o.A)}<b class="bug-goals a" data-g="A">0</b><b class="bug-clock" data-clock>5:00</b><b class="bug-goals b" data-g="B">0</b>${side('b', o.B)}</div>
      <div class="bug-pips" data-pips>${Array.from({ length: Math.max(1, o.bo) }, () => '<i></i>').join('')}</div></div></div>
    <div class="ov" id="matchOv" aria-hidden="true">${list('a', o.A)}${list('b', o.B)}
      ${o.tile ? `<div class="ov-tile${!o.tile.logo && (o.tile.a + (o.tile.b || '')).length > 14 ? ' two' : ''}">${o.tile.logo ? `<img src="${e(o.tile.logo)}" alt="">` : `<b>${e(o.tile.a)}</b>${o.tile.b ? `<span>${e(o.tile.b)}</span>` : ''}`}</div>` : ''}
      <div class="ov-card"><div class="ov-cam" data-cam></div><div class="ov-name"><b data-name></b><small data-style></small><i><u data-cbar></u></i></div></div>
      <div class="ov-stats">${[['score', 'Score'], ['g', 'Goals'], ['sh', 'Shots'], ['a', 'Assists'], ['sv', 'Saves']].map(([k, l]) => `<span><b data-st="${k}">0</b> ${l}</span>`).join('')}</div>
      <div class="ov-dial"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="49"/><path class="tick" d="M50 3v5M97 50h-5M50 97v-5M3 50h5"/><circle class="tr" cx="50" cy="50" r="40" pathLength="100"/><circle class="vl" cx="50" cy="50" r="40" pathLength="100" data-dial/></svg><b data-boost>33</b></div>
    </div>`;
  }

  /** Colours: cols { A, B } hex, theme { a, b, c } or null. */
  function paint(el, cols, theme) {
    if (!el) return;
    const ov = el.nextElementSibling;
    const A = rgb(cols && cols.A) || [31, 139, 255], B = rgb(cols && cols.B) || [242, 84, 45], set = (k, c) => [el, ov].forEach((x) => x && x.style.setProperty(k, css(c)));
    const base = (theme && rgb(theme.a)) || null;
    set('--ba', A); set('--bb', B); set('--ba-on', inkOn(A)); set('--bb-on', inkOn(B));
    const panel = base ? mix(INK, base, 0.12) : [16, 17, 22];
    set('--bp', panel); // a match colour bright enough to read as text and bars on the dark panels
    [['--ba-lit', A], ['--bb-lit', B]].forEach(([k, c]) => { let x = c, i = 0; while (contrast(x, panel) < 3 && i++ < 8) x = mix(x, WHITE, 0.18); set(k, x); });
    set('--bpa', mix([8, 9, 13], A, 0.14)); set('--bpb', mix([8, 9, 13], B, 0.14));
    el.classList.toggle('lite', contrast(A, WHITE) < 1.4 || contrast(B, WHITE) < 1.4); // a near-white score next to the white clock
    // overtime: the red tile - or a white one where a match colour is itself close to that red
    const ot = dist(A, RED) < 95 || dist(B, RED) < 95 ? [244, 245, 248] : RED;
    set('--bot', ot); set('--bot-on', inkOn(ot));
    const stripe = theme ? [theme.a, theme.c, theme.b].map(rgb).filter(Boolean).map((c) => (lum(c) < 0.06 ? mix(c, WHITE, 0.3) : c)) : [A, B];
    el.style.setProperty('--bline', `linear-gradient(90deg, ${(stripe.length > 1 ? stripe : [A, B]).map(css).join(', ')})`);
    fit(el); if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => fit(el));
  }

  /** The event line on one line: set smaller when it is long, and without the stage when even that is not enough. */
  function fit(el) {
    const box = el && el.querySelector('.bug-line'); if (!box || !box.clientWidth) return;
    const mid = box.querySelector('.l1'), wide = () => [...box.children].reduce((w, x) => w + (x.style.display === 'none' ? 0 : x.scrollWidth), 0);
    box.style.setProperty('--fit', 1); if (mid) mid.style.display = '';
    const room = box.clientWidth * 0.94; let k = room / wide();
    if (k < 0.74 && box.children.length > 2) { mid.style.display = 'none'; k = room / wide(); }
    box.style.setProperty('--fit', Math.max(0.6, Math.min(1, k)).toFixed(3));
  }
  /** s: { ga, gb (goals this game), sa, sb (games won), clock, ot, hide } - only what changed touches the page. */
  function update(el, s) {
    if (!el) return;
    const was = el._s || {};
    [['A', s.ga], ['B', s.gb]].forEach(([k, v]) => {
      if (was['g' + k] === v) return;
      const n = el.querySelector(`[data-g="${k}"]`); n.textContent = v; n.classList.toggle('two', v > 9);
      if (was['g' + k] != null && v > was['g' + k]) { n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); }
    });
    if (was.clock !== s.clock) el.querySelector('[data-clock]').textContent = s.clock;
    if (was.ot !== s.ot) el.classList.toggle('ot', !!s.ot);
    if (was.hide !== s.hide) el.classList.toggle('off', !!s.hide);
    if (was.sa !== s.sa || was.sb !== s.sb) {
      const p = [...el.querySelectorAll('[data-pips] i')], n = p.length;
      p.forEach((x, i) => { x.className = i < s.sa ? 'a' : i >= n - s.sb ? 'b' : i === (n - 1) / 2 ? 'key' : ''; });
      el.querySelector('[data-pips]').setAttribute('aria-label', `Series ${s.sa}-${s.sb}`);
    }
    el._s = { gA: s.ga, gB: s.gb, sa: s.sa, sb: s.sb, clock: s.clock, ot: s.ot, hide: s.hide };
  }
  /** The players round the board. s: { A: [{ boost, dead }], B: [...], on: { side, i, name, photo, badge, stats } or null,
   *  hide } - again only what changed touches the page. */
  function players(ov, s) {
    if (!ov) return;
    const was = ov._s || (ov._s = {}), put = (key, v, f) => { if (was[key] !== v) { was[key] = v; f(v); } }, q = (x) => ov.querySelector(x);
    put('hide', !!s.hide, (v) => ov.classList.toggle('off', v));
    ['A', 'B'].forEach((k) => (s[k] || []).forEach((p, i) => {
      const id = k.toLowerCase() + i, li = was['li' + id] && was['li' + id].isConnected ? was['li' + id] : (was['li' + id] = q(`[data-p="${id}"]`)); if (!li) return;
      const b = Math.round(p.boost || 0);
      put('b' + id, p.dead ? 'x' : b, () => { li.children[1].textContent = p.dead ? 'DEMO' : b; li.children[2].firstChild.style.transform = `scaleX(${p.dead ? 0 : b / 100})`; });
      put('d' + id, !!p.dead, (v) => li.classList.toggle('dead', v));
      put('o' + id, !!(s.on && s.on.side === k && s.on.i === i), (v) => li.classList.toggle('on', v));
    }));
    const on = s.on; if (!on) return;
    put('who', on.side + on.i + on.name, () => {
      ov.classList.toggle('is-b', on.side === 'B'); q('[data-name]').textContent = on.name; q('[data-style]').textContent = on.style || '';
      const cam = q('[data-cam]'); cam.innerHTML = ''; cam.classList.toggle('no', !on.photo);
      const club = () => { cam.classList.add('no'); cam.innerHTML = on.badge || ''; };
      if (on.photo) { const im = new Image(); im.alt = ''; im.onerror = club; im.src = on.photo; cam.appendChild(im); } else club();
    });
    const me = (s[on.side] || [])[on.i] || {}, bb = me.dead ? 0 : Math.round(me.boost || 0);
    put('dial', bb, () => { q('[data-boost]').textContent = bb; q('[data-dial]').style.strokeDasharray = `${bb * 0.75} 100`; q('[data-cbar]').style.transform = `scaleX(${bb / 100})`; });
    ['score', 'g', 'sh', 'a', 'sv'].forEach((k) => put('s' + k, (on.stats || {})[k] || 0, (v) => { q(`[data-st="${k}"]`).textContent = v; }));
  }
  global.RLScorebug = { players, html, paint, fit, update, lines, eventName };
})(typeof window !== 'undefined' ? window : globalThis);
