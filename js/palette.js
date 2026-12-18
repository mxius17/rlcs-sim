/* RL Esports Simulator — background colour (Settings → Background colour).
 *
 * Every dark navy colour in css/styles.css goes through its own variable, var(--nv-<hex>, #<hex>), with the original as
 * fallback. Picking a background colour sets all of them at once: each shade takes the new colour's hue and saturation
 * and moves its lightness with it, so the design keeps its layers of darker and lighter panels. Most text on the site is
 * white, so very light picks are held at a brightness where white text stays readable.
 */
(function (global) {
  'use strict';
  const NAVY = ["010208", "020005", "02040a", "02050d", "02060f", "03050f", "030714", "04050a", "04060b", "04060e", "04060f", "040610", "040612", "040614", "040714", "040818", "040a1e", "05020c", "05060b", "05070b", "05070e", "05070f", "050812", "050a1e", "050c1e", "06071a", "060810", "06081a", "06091a", "061029", "061428", "07070d", "07081a", "07090f", "07091a", "070a14", "070b1e", "070d1f", "071223", "08080d", "080a14", "080c16", "080c22", "081230", "0a0a14", "0a0e24", "0a0f1b", "0a0f1c", "0a0f1d", "0a0f1e", "0a1028", "0a1030", "0a1430", "0a1a44", "0a4e72", "0b0b12", "0b0f22", "0b1020", "0b1022", "0b1030", "0b1120", "0b1226", "0b1230", "0b1236", "0b1430", "0b1636", "0b1640", "0b2a4a", "0c0b26", "0c1633", "0c1c4a", "0c1d47", "0d1330", "0d1430", "0e121a", "0e1330", "0e142e", "0e1430", "0e1528", "0e1f2b", "0f162d", "0f172a", "0f1c40", "0f2258", "10131c", "10162a", "10162b", "101830", "10204a", "10204d", "10204f", "10255e", "11183a", "111a3a", "111a44", "111c3f", "12103a", "121620", "121722", "121a2e", "121a3a", "121a40", "12204a", "12285e", "13204a", "13245a", "141b30", "141c30", "142044", "142864", "15151f", "161c27", "161d33", "16204e", "182d6b", "1a1240", "1a1f28", "1a2440", "1a2b6b", "1a3274", "1b2133", "1b2440", "1b2540", "1b2c66", "1c2648", "1c2a40", "1e2842", "222c44", "232d47", "23345e", "283350", "2a3142", "2a3240", "2a3550", "2b3441", "2d3955", "2f3b58", "34425f"];
  const BASE = '070d1f';
  const MAX_L = 0.4; // brightest background lightness that keeps white text readable
  const okHex = (h) => /^#?[0-9a-f]{6}$/i.test(h || '');
  function toHsl(hex) {
    hex = hex.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) / 255, g = parseInt(hex.slice(2, 4), 16) / 255, b = parseInt(hex.slice(4, 6), 16) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    let h = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, s, l];
  }
  function toHex(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return '#' + [f(0), f(8), f(4)].map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('');
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const MAX_LUM = 0.18; // relative luminance where white text reaches 4.5:1
  function lum(hex) { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  /** The palette for a background colour: { '--nv-<hex>': '#rrggbb', ... }, and the colour actually used for the page. */
  function palette(hex) {
    const [hb, sb, lb] = toHsl(BASE), [hu, su, lu0] = toHsl(hex), lu = Math.min(lu0, MAX_L);
    const out = {};
    NAVY.forEach((n) => {
      const [h, s, l] = toHsl(n);
      const l2 = clamp(l + (lu - lb) * (1 - l / 0.6), 0, 0.38);
      const h2 = hu + (h - hb), s2 = clamp(s * (su / Math.max(0.01, sb)), 0, 1);
      let l3 = l2, c = toHex(h2, s2, l3);
      while (lum(c) > MAX_LUM && l3 > 0) { l3 -= 0.01; c = toHex(h2, s2, l3); } // keep white text at 4.5:1 or better
      out['--nv-' + n] = c;
    });
    return { vars: out, page: out['--nv-' + BASE], toned: lu0 > MAX_L };
  }
  let applied = [];
  /** Apply a background colour to the page (null or the default navy clears it). */
  function apply(hex) {
    const root = document.documentElement;
    applied.forEach((k) => root.style.removeProperty(k)); applied = [];
    if (root.dataset.bgForced) { delete root.dataset.theme; delete root.dataset.bgForced; }
    if (!okHex(hex) || hex.replace('#', '').toLowerCase() === BASE) { delete root.dataset.bg; return null; }
    const p = palette(hex);
    Object.entries(p.vars).forEach(([k, v]) => { root.style.setProperty(k, v); applied.push(k); });
    // the light theme swaps these variables for light colours; a custom background is always a dark design
    if (root.dataset.theme !== 'dark') { root.dataset.theme = 'dark'; root.dataset.bgForced = '1'; }
    root.dataset.bg = 'custom';
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', p.page);
    return p;
  }
  global.RLPalette = { apply, palette, okHex, BASE: '#' + BASE, MAX_L };
})(window);
