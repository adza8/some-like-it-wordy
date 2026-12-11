/* Some Like It Wordy — a crossword with no clues.
   Plain JS, no build step. Puzzles are pre-generated in data/pool_<style><difficulty>.json */
(() => {
'use strict';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
};
const STYLES = { H: 'Hemingway', D: 'Dickens', S: 'Shakespeare' };
const DIFFS = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
const KEY = 'wordy.v1';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (a, v, b) => Math.max(a, Math.min(b, v));

/* ------------------------------------------------------------ storage */
const store = {
  load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } },
  save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode etc. */ } },
};
const S = Object.assign({ style: 'D', diff: 2, still: false, pencil: false, pselect: false, board: true, edges: true, cfill: true, cur: null, seen: {} }, store.load());

/* ------------------------------------------------------------ data */
const cache = {};
const fetchJSON = u => cache[u] || (cache[u] = fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); }));
const fetchList = u => cache[u] || (cache[u] = fetch(u).then(r => r.text()).then(t => new Set(t.split('\n').filter(Boolean))));
const pool = (st, d) => fetchJSON(`data/pool_${st}${d}.json`);
let VALID = new Set(), ARCH = new Set(), AMER = {}, FORMS = {};
async function loadWords() {
  [VALID, ARCH, AMER, FORMS] = await Promise.all([fetchList('data/valid.txt'), fetchList('data/archaic.txt'), fetchJSON('data/amer.json'), fetchJSON('data/forms.json').catch(() => ({}))]);
}
async function lookup(w) {
  const a = await fetchJSON('data/defs.json');
  if (a[w]) return a[w];
  const b = await fetchJSON('data/defs-extra.json').catch(() => ({}));
  return b[w];
}

/* =================================================================
   THE BOIL
   Every outline is drawn in code as a slightly wobbly line with three
   versions; 8 times a second each one hops to its next version, like the
   boiling lines of hand-drawn animation. How far a line wanders is
   proportional to the size of the thing it draws, so a small square
   barely trembles and the big circle breathes. Text gets a matching warp,
   scaled to its font size.
   ================================================================= */
const FRAMES = 3;
const BOIL_K = 0.013;                       // wobble = 1.3% of the element's size
const ampFor = size => clamp(0.3, size * BOIL_K, 2.0);
let frame = 0;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let seedCounter = 1;

function wobble(rand, L, amp) {
  const K = Math.max(2, Math.min(6, Math.round(L / 60)));
  const h = [];
  for (let k = 1; k <= K; k++) h.push([k, rand() * Math.PI * 2, (rand() * 0.8 + 0.4) / Math.sqrt(k)]);
  const norm = h.reduce((s, x) => s + x[2], 0) / 1.5;
  return t => h.reduce((s, [k, ph, a]) => s + a * Math.sin(2 * Math.PI * k * t + ph), 0) / norm * amp;
}
const f1 = v => v.toFixed(1);
function pathFrom(pts, closed) {
  if (pts.length < 2) return '';
  const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d;
  if (closed) {
    const s = m(pts[pts.length - 1], pts[0]);
    d = `M${f1(s[0])},${f1(s[1])}`;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = m(p, pts[(i + 1) % pts.length]); d += `Q${f1(p[0])},${f1(p[1])} ${f1(q[0])},${f1(q[1])}`; }
    return d + 'Z';
  }
  d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) { const q = m(pts[i], pts[i + 1]); d += `Q${f1(pts[i][0])},${f1(pts[i][1])} ${f1(q[0])},${f1(q[1])}`; }
  const z = pts[pts.length - 1];
  return d + `L${f1(z[0])},${f1(z[1])}`;
}
function baseRoundRect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  const pts = [], step = 4;
  const seg = (x0, y0, x1, y1, nx, ny) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / step)); for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, nx, ny]); };
  const arc = (cx, cy, a0) => { const n = Math.max(2, Math.round(r * Math.PI / 2 / step)); for (let i = 0; i < n; i++) { const a = a0 + (Math.PI / 2) * i / n; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)]); } };
  seg(x + r, y, x + w - r, y, 0, -1); arc(x + w - r, y + r, -Math.PI / 2);
  seg(x + w, y + r, x + w, y + h - r, 1, 0); arc(x + w - r, y + h - r, 0);
  seg(x + w - r, y + h, x + r, y + h, 0, 1); arc(x + r, y + h - r, Math.PI / 2);
  seg(x, y + h - r, x, y + r, -1, 0); arc(x + r, y + r, Math.PI);
  return pts;
}
function baseCircle(cx, cy, r, a0 = -Math.PI / 2, sweep = 2 * Math.PI) {
  const n = Math.max(14, Math.round(sweep * r / 4)), pts = [];
  for (let i = 0; i < n; i++) { const a = a0 + sweep * i / n; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)]); }
  return pts;
}
function roughPts(base, amp, seed) {
  const rand = mulberry(seed), f = wobble(rand, base.length * 4, amp);
  return base.map(([x, y, nx, ny], i) => { const o = f(i / base.length) + (rand() - .5) * amp * .2; return [x + nx * o, y + ny * o]; });
}
function roughClosed(base, amp, seed) { return pathFrom(roughPts(base, amp, seed), true); }
// where a horizontal line at height y crosses a closed outline: [left x, right x]
function spanAt(poly, y) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    if ((ay - y) * (by - y) > 0 || ay === by) continue;
    const x = ax + (bx - ax) * (y - ay) / (by - ay);
    lo = Math.min(lo, x); hi = Math.max(hi, x);
  }
  return [lo, hi];
}
function densify(points, step = 4) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i], [x1, y1] = points[i + 1], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / step));
    const nx = -(y1 - y0) / (L || 1), ny = (x1 - x0) / (L || 1);
    for (let k = 0; k < n; k++) out.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, nx, ny]);
  }
  const z = points[points.length - 1], p = out[out.length - 1] || [0, 0, 0, 0];
  out.push([z[0], z[1], p[2], p[3]]);
  return out;
}
function roughOpen(points, amp, seed, step = 4) {
  const rand = mulberry(seed), dense = densify(points, step);
  const ph = rand() * 6.28, ph2 = rand() * 6.28;
  return pathFrom(dense.map(([x, y, nx, ny], i) => { const o = (Math.sin(i * .21 + ph) * .7 + Math.sin(i * .53 + ph2) * .3) * amp + (rand() - .5) * amp * .2; return [x + nx * o, y + ny * o]; }), false);
}
function boilFrames(pathEl, frames) {
  pathEl._f = frames;
  pathEl.setAttribute('d', frames[frame % FRAMES]);
  pathEl.classList.add('boil');
  return pathEl;
}
function boiling(pathEl, makeD) {
  const s = seedCounter += 7;
  pathEl._f = Array.from({ length: FRAMES }, (_, i) => makeD(s + i * 101));
  pathEl.setAttribute('d', pathEl._f[frame % FRAMES]);
  pathEl.classList.add('boil');
  return pathEl;
}
function tick() {
  if (S.still || document.hidden) return;
  frame++;
  for (const p of document.getElementsByClassName('boil')) if (p._f) p.setAttribute('d', p._f[frame % FRAMES]);
  for (const n of document.querySelectorAll('[data-tboil]')) setTextBoil(n);
  if (dragging) drawTrail();
}
setInterval(tick, 180);             // about 5.5 drawings a second

// letters: each one shifts, tilts and resizes very slightly from drawing to drawing,
// so the whole letter changes a little rather than a few pixels crawling about
function splitLetters(node) {
  const t = node.textContent; node.replaceChildren();
  for (const ch of t) { const s = document.createElement('span'); s.className = 'jl'; s.textContent = ch; s.dataset.tboil = ''; node.appendChild(s); }
  node.removeAttribute('data-tboil');
  node.querySelectorAll('.jl').forEach(setTextBoil);
}
function setTextBoil(n) {
  if (!(n instanceof SVGElement) && n.tagName !== 'SPAN') { splitLetters(n); return; }
  if (!n._j) {
    const fs = parseFloat(n.getAttribute('font-size')) || parseFloat(getComputedStyle(n).fontSize) || 16;
    const r = mulberry(seedCounter += 5), ref = Math.min(fs, 24), d = ref * 0.018, k = ref / fs;
    n._j = Array.from({ length: FRAMES }, () => ({ a: (r() - .5) * 2.6 * k, x: (r() - .5) * d * 2, y: (r() - .5) * d * 2, s: 1 + (r() - .5) * 0.035 * k }));
  }
  const q = n._j[S.still ? 0 : frame % FRAMES];
  if (n instanceof SVGElement) {
    const cx = +n.getAttribute('x'), cy = +n.getAttribute('y');
    n.setAttribute('transform', `translate(${f1(q.x)} ${f1(q.y)}) rotate(${q.a.toFixed(2)} ${f1(cx)} ${f1(cy)}) translate(${f1(cx)} ${f1(cy)}) scale(${q.s.toFixed(3)}) translate(${f1(-cx)} ${f1(-cy)})`);
  } else n.style.transform = `translate(${q.x.toFixed(2)}px,${q.y.toFixed(2)}px) rotate(${q.a.toFixed(2)}deg) scale(${q.s.toFixed(3)})`;
}

// chalky edges: a fixed, ragged displacement of every edge. It never changes, so it roughs
// the edges without moving them; the boil above does the moving. No holes, nothing shows through.
(function chalkFilter() {
  const f = el('filter', { id: 'chalk', x: '-3%', y: '-3%', width: '106%', height: '106%' }, $('#filters'));
  el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.55', numOctaves: 2, seed: 4, result: 'n' }, f);
  el('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: '2.5', xChannelSelector: 'R', yChannelSelector: 'G' }, f);
  const g = el('filter', { id: 'chalk-fine', x: '-3%', y: '-3%', width: '106%', height: '106%' }, $('#filters'));
  el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.8', numOctaves: 2, seed: 6, result: 'n' }, g);
  el('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: '1.3', xChannelSelector: 'R', yChannelSelector: 'G' }, g);
})();
function applyLook() {
  document.body.classList.toggle('board', !!S.board);
  document.body.classList.toggle('edges', !!S.edges);
  document.body.classList.toggle('cfill', !!S.cfill);
  oldNote();
}

// hand-drawn outlines for HTML controls
function boxify(node) {
  let svg = node.querySelector(':scope > svg.bx');
  if (!svg) { svg = el('svg', { class: 'bx' }); node.prepend(svg); }
  const w = node.offsetWidth + 6, h = node.offsetHeight + 6;
  if (!w || !h || (svg._w === w && svg._h === h)) return;
  svg._w = w; svg._h = h;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.replaceChildren();
  const circle = node.dataset.box === 'circle', amp = ampFor(Math.min(w, h));
  const base = circle ? baseCircle(w / 2, h / 2, Math.min(w, h) / 2 - 3) : baseRoundRect(4, 4, w - 8, h - 8, 6);
  const seed0 = seedCounter += 7;
  const outlines = Array.from({ length: FRAMES }, (_, i) => roughPts(base, amp, seed0 + i * 101));
  boilFrames(el('path', { class: 'o' }, svg), outlines.map(p => pathFrom(p, true)));
  const keep = labelRect(node);
  const fills = outlines.map((p, f) => chalkFill(p, 4, 4, w - 8, h - 8, seed0 + f * 101 + 5, amp, keep));
  boilFrames(el('path', { class: 'cf', style: `stroke-width:${fills[0].bw.toFixed(2)}px` }, svg), fills.map(c => c.d));
}
// chalk fill for any drawn outline. Strokes overlap so the fill is solid; gaps are made on
// purpose, and kept in check: each is at most one short segment long, two never sit side by
// side in a row, and none falls across the words (the `keep` rectangle).
function chalkFill(poly, x0, y0, w, h, seed, amp, keep, gapK = .72, tile = false) {
  // strokes overlap by a third, so their wobble never opens a stray gap; only chosen ones show
  const n = Math.max(2, Math.round(h / clamp(5, h / 6, 9))), p = h / n, bw = p * 1.32;
  const maxSeg = tile ? Math.max(9, w * .4) : clamp(16, w * .28, 40), r = mulberry(seed), a = Math.max(.5, amp);
  // 1. rows, each cut into segments of uneven length
  const rows = [];
  for (let i = 0; i < n; i++) {
    const yy = y0 + p * (i + .5), [xl0, xr0] = spanAt(poly, yy);
    if (!isFinite(xl0)) { rows.push(null); continue; }
    const over = () => (r() < .3 ? r() * Math.min(3, Math.min(w, h) * .06) : -r() * Math.min(1.5, Math.min(w, h) * .02));
    const xl = xl0 + bw * .35 - over(), xr = xr0 - bw * .35 + over(), segs = [];
    let x = xl;
    while (x < xr - 1) {
      let len = maxSeg * (.55 + r() * .9);
      if (xr - (x + len) < maxSeg * .35) len = xr - x;           // don't leave a stub
      const xa = x - (segs.length ? bw * .4 : 0), xb = Math.min(xr, x + len) + (x + len < xr ? bw * .4 : 0);
      segs.push({ xa, xb, s0: 0, s1: 0 }); x += len;
    }
    rows.push({ yy, segs });
  }
  // 2. gaps: random candidates, kept apart across and down. Each opens unevenly (one end wider
  // than the other). They may cross the words, but only a little: each crossing is short, and a
  // box has a fixed budget of crossing in total.
  const boxDir = r() < .5 ? -1 : 1, wedgeLeft = r() < .5;
  const cands = [];
  rows.forEach((row, i) => row && row.segs.forEach(sg => {
    const dir = boxDir;
    if ((i === 0 && dir < 0) || (i === n - 1 && dir > 0)) return;
    cands.push({ sg, dir, gx: (sg.xa + sg.xb) / 2, gy: row.yy - dir * p * .5, o: r() });
  }));
  cands.sort((A, B) => A.o - B.o);
  const minDX = tile ? w * .34 : clamp(24, w * .22, 90), minDY = p * (tile ? 1.6 : 2.2), gaps = [];
  const maxGaps = tile ? 3 + Math.floor(r() * 2) : Math.max(2, Math.round(w * h / 4200));
  let budget = keep ? keep.w * (tile ? .45 : .3) : 0;
  for (const c of cands) {
    if (gaps.length >= maxGaps) break;
    if (!tile && r() > .6) continue;
    if (!gaps.every(([qx, qy]) => Math.abs(qy - c.gy) >= minDY ? Math.abs(qx - c.gx) >= minDX * .5 || Math.abs(qy - c.gy) >= minDY * 1.5 : Math.abs(qx - c.gx) >= minDX * 2.6)) continue;
    if (keep && c.gy + p * .4 > keep.y && c.gy - p * .4 < keep.y + keep.h) {
      const cross = Math.max(0, Math.min(c.sg.xb, keep.x + keep.w) - Math.max(c.sg.xa, keep.x));
      if (cross > keep.w * (tile ? .32 : .2) || cross > budget) continue;
      budget -= cross;
    }
    const big = c.dir * p * gapK * (.75 + r() * .5), small = c.dir * p * gapK * (.2 + r() * .5);
    if (wedgeLeft) { c.sg.s0 = big; c.sg.s1 = small; } else { c.sg.s0 = small; c.sg.s1 = big; }
    gaps.push([c.gx, c.gy]);
  }
  // 3. draw
  let d = '';
  rows.forEach((row, i) => row && row.segs.forEach((sg, j) => {
    const t = Math.min(h, w) * .015 * (r() - .5);
    d += roughOpen([[sg.xa, row.yy + sg.s0 + t], [sg.xb, row.yy + sg.s1 - t]], a, seed + i * 31 + j * 7, 3);
  }));
  return { d, bw, p };
}
// where the label sits inside a control, in the control's svg coordinates
function labelRect(node) {
  // measured in layout pixels, so a card that is still scaling in doesn't throw it off
  const nr = node.getBoundingClientRect(), k = nr.width / (node.offsetWidth || 1) || 1;
  let L = Infinity, T = Infinity, Rt = -Infinity, B = -Infinity; const lines = [];
  const add = rc => { if (!rc.width) return; const l = (rc.left - nr.left) / k + 3, t = (rc.top - nr.top) / k + 3, rr = (rc.right - nr.left) / k + 3, b = (rc.bottom - nr.top) / k + 3; lines.push({ x: l, y: t, w: rr - l, h: b - t }); L = Math.min(L, l - 3); T = Math.min(T, t - 3); Rt = Math.max(Rt, rr - 3); B = Math.max(B, b - 3); };
  node.childNodes.forEach(c => {
    if (c.nodeType === 1 && !c.classList.contains('bx')) [...c.getClientRects()].forEach(add);
    else if (c.nodeType === 3 && c.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(c); add(rg.getBoundingClientRect()); }
  });
  if (!isFinite(L)) return null;
  return { x: L + 3 - 8, y: T + 3 - 5, w: Rt - L + 16, h: B - T + 10, lines };   // a little breathing room round the words
}
// select a control: its chalk is drawn in, stroke by stroke, rather than just appearing
// draw a path in along its length. Uses the measured length: browsers ignore pathLength on
// shapes made of many separate strokes, which made the draw-in look instant.
function drawIn(p, dur, delay = 0, easing = 'ease-out') {
  if (!p) return;
  const L = Math.max(1, p.getTotalLength()), w = parseFloat(getComputedStyle(p).strokeWidth) || 4;
  p.animate([{ strokeDasharray: `${L} ${L + w * 4}`, strokeDashoffset: L + w * 2 }, { strokeDasharray: `${L} ${L + w * 4}`, strokeDashoffset: 0 }], { duration: dur, delay, easing, fill: 'backwards' });
}
// chalk fills are many short strokes, and browsers restart a draw-along animation at every
// stroke, so all of them would appear at once. Instead the fill is revealed by a slanted wipe,
// like a hand sweeping the chalk across.
function wipeIn(p, dur, delay = 0) {
  if (!p) return;
  p.animate([{ clipPath: 'polygon(-25% -5%, -25% -5%, -45% 105%, -45% 105%)' }, { clipPath: 'polygon(-25% -5%, 125% -5%, 105% 105%, -45% 105%)' }],
    { duration: dur, delay, easing: 'cubic-bezier(.4,.1,.4,1)', fill: 'backwards' });
}
function setOn(node, on) {
  const was = node.classList.contains('on');
  node.classList.toggle('on', on);
  if (on && !was) {
    wipeIn(node.querySelector(':scope > svg.bx path.cf'), 420);
    // the label stays light until the chalk has swept under it
    node.animate([{ color: '#f4efe4' }, { color: '#f4efe4', offset: .5 }, { color: '#0a0c1a', offset: .6 }, { color: '#0a0c1a' }], { duration: 420 });
  } else if (!on && was) {
    const cf = node.querySelector(':scope > svg.bx path.cf');
    if (!cf || !document.body.classList.contains('cfill')) return;
    node.classList.add('leaving');
    const a = cf.animate([{ clipPath: 'polygon(-25% -5%, 125% -5%, 105% 105%, -45% 105%)' }, { clipPath: 'polygon(125% -5%, 125% -5%, 105% 105%, 105% 105%)' }],
      { duration: 230, easing: 'cubic-bezier(.4,.1,.4,1)', fill: 'forwards' });
    node.animate([{ color: '#0a0c1a' }, { color: '#0a0c1a', offset: .35 }, { color: '#f4efe4', offset: .5 }, { color: '#f4efe4' }], { duration: 230 });
    a.onfinish = () => { node.classList.remove('leaving'); a.cancel(); };
  }
}
const ro = new ResizeObserver(es => es.forEach(e => boxify(e.target)));
const cardRO = new ResizeObserver(es => es.forEach(e => frameCard(e.target.closest('.card'))));
// on phones the extras button is a round counter in the wheel's corner; on the laptop, the labelled box
const WIDE_Q = matchMedia('(min-width: 900px) and (min-aspect-ratio: 5/4)');
function extrasShape() {
  const b = $('#btn-extras'), want = WIDE_Q.matches ? 'rect' : 'circle';
  if (b.dataset.box === want) return;
  b.dataset.box = want; const svg = b.querySelector(':scope > svg.bx'); if (svg) svg._w = 0; boxify(b);
}
WIDE_Q.addEventListener('change', extrasShape);
function boxAll(root = document) { root.querySelectorAll('[data-box]').forEach(n => { boxify(n); ro.observe(n); }); }

// hand-drawn icons (24-unit boxes), boiled like everything else
const ICONS = {
  menu: [[[5, 7.5], [19, 7.5]], [[5, 12], [19, 12]], [[5, 16.5], [19, 16.5]]],
  x: [[[6, 6], [18, 18]], [[18, 6], [6, 18]]],
  shuffle: [[[3, 7], [6.5, 7], [9.5, 8.6], [12, 12], [14.5, 15.4], [17.5, 17], [21, 17]], [[3, 17], [6.5, 17], [9.2, 15.6], [10.6, 14]], [[13.4, 10], [14.8, 8.4], [17.5, 7], [21, 7]], [[18, 3.8], [21.2, 7], [18, 10.2]], [[18, 13.8], [21.2, 17], [18, 20.2]]],
  bulb: [null, [[9.6, 14.6], [9.8, 16.4], [14.2, 16.4], [14.4, 14.6]], [[9.4, 18.8], [14.6, 18.8]], [[10.4, 21.2], [13.6, 21.2]]],
};
function drawIcon(svg) {
  const name = svg.dataset.icon; svg.replaceChildren();
  const amp = 0.42;                           // in icon units: ~1.7% of the icon
  ICONS[name].forEach(stroke => {
    const p = el('path', {}, svg);
    if (!stroke) { boiling(p, s => roughOpen(baseCircle(12, 9.2, 5.7, Math.PI * .72, Math.PI * 1.56).map(q => [q[0], q[1]]), amp, s, 1.2)); return; }
    boiling(p, s => roughOpen(stroke, amp, s, 1.2));
  });
}

// frames for cards
function frameCard(card) {
  if (!card) return;
  const svg = card.querySelector('.frame'), w = card.offsetWidth, h = card.offsetHeight;
  if (!w || (svg._w === w && svg._h === h)) return;
  svg._w = w; svg._h = h;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.replaceChildren();
  const amp = ampFor(Math.min(w, h)) * .7;
  boiling(el('path', { 'stroke-width': 2.6 }, svg), s => roughClosed(baseRoundRect(7, 7, w - 14, h - 14, 4), amp, s));
  boiling(el('path', { 'stroke-width': 1.4 }, svg), s => roughClosed(baseRoundRect(14, 14, w - 28, h - 28, 3), amp, s));
  const xb = 50, xl = w - 14 - xb;
  const cr = 3, k = cr * (1 - Math.SQRT1_2);                       // same corner as the inner border
  boiling(el('path', { 'stroke-width': 1.6 }, svg), s => roughOpen([[xl, 14], [xl, 14 + xb - cr], [xl + k, 14 + xb - k], [xl + cr, 14 + xb], [w - 14, 14 + xb]], ampFor(xb), s, 3));
}
function drawRule() {
  const svg = $('#rule'), w = svg.clientWidth || 300;
  svg.setAttribute('viewBox', `0 0 ${w} 6`); svg.replaceChildren();
  boiling(el('path', {}, svg), s => roughOpen([[1, 3], [w - 1, 3]], ampFor(40), s, 6));
}

/* ------------------------------------------------------------ puzzle state */
let P = null, PID = '';
let solved = new Set(), revealed = new Set(), extras = [], order = [];
let busy = false, hintMode = false;

const pidOf = (st, d, i) => `${st}${d}-${String(i).padStart(4, '0')}`;
function parsePid(s) {
  const m = String(s || '').trim().toUpperCase().replace(/[·\s]/g, '').match(/^(?:NO\.?)?([HDS])([123])-?(\d{1,5})$/);
  return m ? { st: m[1], d: +m[2], i: +m[3] } : null;
}
const cellsOf = ([w, x, y, d]) => [...w].map((c, k) => d === 'a' ? [x + k, y, c] : [x, y + k, c]);
const K = (x, y) => `${x},${y}`;
let solvedCells = new Set();
function recomputeFilled() { solvedCells = new Set(); P.w.forEach((t, i) => { if (solved.has(i)) cellsOf(t).forEach(([x, y]) => solvedCells.add(K(x, y))); }); }
const isFilled = k => solvedCells.has(k) || revealed.has(k);
const complete = () => P && solved.size >= P.w.length;

async function startPuzzle(st, d, idx, restore) {
  const list = await pool(st, d);
  if (idx == null) {
    const key = st + d, seen = new Set(S.seen[key] || []);
    if (seen.size >= list.length) seen.clear();
    let tries = 0;
    do { idx = Math.floor(Math.random() * list.length); } while (seen.has(idx) && ++tries < 500);
    seen.add(idx); S.seen[key] = [...seen];
  }
  if (idx < 0 || idx >= list.length) { toast(`There’s no puzzle ${pidOf(st, d, idx)}. They go up to ${pidOf(st, d, list.length - 1)}.`); return false; }
  P = list[idx]; PID = pidOf(st, d, idx);
  S.style = st; S.diff = d;
  // progress only comes back if it's for this exact puzzle (the puzzles were once regenerated,
  // so an old save under the same number may belong to a different grid)
  if (restore && restore.id === PID && restore.l === P.l && restore.n === P.w.length) { solved = new Set(restore.solved || []); revealed = new Set(restore.revealed || []); extras = restore.extras || []; }
  else { solved = new Set(); revealed = new Set(); extras = []; }
  hintMode = false; busy = false;
  order = shuffled([...P.l]);
  recomputeFilled(); saveCur();
  if (location.hash.slice(1).toUpperCase() !== PID) history.replaceState(null, '', '#' + PID);
  renderAll();
  return true;
}
function saveCur() { S.cur = { id: PID, l: P.l, n: P.w.length, solved: [...solved], revealed: [...revealed], extras }; store.save(); }
function shuffled(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

/* ------------------------------------------------------------ board */
const board = $('#board');
let boardDefs = null;
let cellPx = 40, cellEls = new Map();
function renderBoard(pending = new Set()) {
  if (!P) return;
  const wrap = $('#board-wrap'), cs = getComputedStyle(wrap);
  const W = wrap.clientWidth, H = wrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  cellPx = Math.floor(Math.min(W / P.gw, H / P.gh, 84));
  board.setAttribute('width', P.gw * cellPx); board.setAttribute('height', P.gh * cellPx);
  board.replaceChildren(); cellEls = new Map(); boardDefs = el('defs', {}, board);
  const seen = new Set();
  P.w.forEach(t => cellsOf(t).forEach(([x, y, c]) => {
    const k = K(x, y); if (seen.has(k)) return; seen.add(k);
    const g = el('g', { class: 'cellg' }, board);
    cellEls.set(k, { g, x, y, c });
    drawCell(k, pending.has(k));
    const hit = el('rect', { class: 'hit', x: x * cellPx, y: y * cellPx, width: cellPx, height: cellPx }, g);
    hit.addEventListener('click', () => onCellTap(x, y));
  }));
}
const holdHint = new Set();                                  // hinted squares waiting to be chalked in
function drawCell(k, forceEmpty = false, fillAnim = false) {
  const ce = cellEls.get(k); if (!ce) return;
  const { g, x, y, c } = ce, hit = g.querySelector('.hit');
  [...g.children].forEach(n => { if (n !== hit) n.remove(); });
  const gap = Math.max(3, cellPx * .1), s = cellPx - gap, sw = clamp(2, cellPx * .065, 3.2);
  const x0 = x * cellPx + gap / 2, y0 = y * cellPx + gap / 2;
  const full = !forceEmpty && solvedCells.has(k) && !holdHint.has(k), hinted = !forceEmpty && !full && revealed.has(k);
  const solid = full && !S.cfill;
  const tile = el('path', { class: 'tile' + (solid ? ' full' : ''), 'stroke-width': sw });
  g.insertBefore(tile, hit);
  // the border and the chalk inside it come from the same drawing, so they boil together
  const base = baseRoundRect(x0, y0, s, s, s * .14), amp = ampFor(s), seed0 = seedCounter += 7;
  const outlines = Array.from({ length: FRAMES }, (_, i) => roughPts(base, amp, seed0 + i * 101));
  boilFrames(tile, outlines.map(p => pathFrom(p, true)));
  if (full && S.cfill) {
    // chalked in, the same way as the buttons; the letter's area stays solid
    const keep = { x: x0 + s * .26, y: y0 + s * .24, w: s * .48, h: s * .52 };
    const fills = outlines.map((p, f) => chalkFill(p, x0, y0, s, s, seed0 + f * 101 + 5, amp, keep, .7, true));
    const ch = el('path', { class: 'chalk', 'stroke-width': fills[0].bw.toFixed(2) });
    g.insertBefore(ch, hit);
    boilFrames(ch, fills.map(c => c.d));
    if (fillAnim) { wipeIn(ch, 300); g._wiping = true; }
  } else if (full && fillAnim) {
    tile.animate([{ fillOpacity: 0 }, { fillOpacity: 1 }], { duration: 200, easing: 'ease-out' });
  }
  if (full || hinted) {
    const tx = el('text', { x: x * cellPx + cellPx / 2, y: y * cellPx + cellPx / 2 + cellPx * .03, 'font-size': Math.round(cellPx * .55), class: full ? 'on-tile' : 'on-dark', 'data-tboil': '' });
    tx.textContent = c.toUpperCase(); setTextBoil(tx);
    g.insertBefore(tx, hit);
    if (g._wiping) { tx.animate([{ fill: '#f4efe4' }, { fill: '#f4efe4', offset: .5 }, { fill: '#0a0c1a' }], { duration: 300 }); g._wiping = false; }
  }
  const canHint = hintMode && !full && !hinted;
  g.classList.toggle('hintable', canHint);
  g.classList.toggle('solved', full);
  if (canHint) {
    const cx = x * cellPx + cellPx / 2, cy = y * cellPx + cellPx / 2, r = cellPx * .16;
    const b = el('path', { class: 'bulb', 'stroke-width': clamp(1.8, cellPx * .05, 2.6) });
    g.insertBefore(b, hit);
    const a = ampFor(r * 2) * .6;
    boiling(b, sd => roughOpen(baseCircle(cx, cy - r * .4, r, Math.PI * .72, Math.PI * 1.56).map(q => [q[0], q[1]]), a, sd, 2) + roughOpen([[cx - r * .42, cy + r * .6], [cx - r * .4, cy + r * 1.05], [cx + r * .4, cy + r * 1.05], [cx + r * .42, cy + r * .6]], a, sd, 2) + roughOpen([[cx - r * .4, cy + r * 1.5], [cx + r * .4, cy + r * 1.5]], a, sd, 2));
    b.style.animationDelay = `${-((x * 3 + y * 5) % 7) * .17}s`;
  }
}
const boardRect = () => board.getBoundingClientRect();
function cellCentre(k) { const { x, y } = cellEls.get(k), r = boardRect(); return [r.left + x * cellPx + cellPx / 2, r.top + y * cellPx + cellPx / 2]; }
// whole-word motion: every square in the word moves together
function wordMotion(wi, frames, opts) {
  cellsOf(P.w[wi]).forEach(([x, y]) => { const c = cellEls.get(K(x, y)); if (c) c.g.animate(frames, opts); });
}
function onCellTap(x, y) {
  const k = K(x, y);
  if (hintMode) { if (!isFilled(k)) revealCell(k); return; }
  const here = P.w.map((t, i) => [t, i]).filter(([t, i]) => solved.has(i) && cellsOf(t).some(([cx, cy]) => cx === x && cy === y));
  if (!here.length) return;                                  // empty square: they're just thinking
  lastTap.n = lastTap.k === k ? lastTap.n + 1 : 0; lastTap.k = k;
  defineCard(here[lastTap.n % here.length][0][0]);
}
let lastTap = { k: '', n: 0 };

/* ------------------------------------------------------------ hints */
function setHintMode(on) {
  hintMode = on;
  setOn($('#btn-hint'), on);
  for (const k of cellEls.keys()) if (!solvedCells.has(k)) drawCell(k);   // filled squares don't change
  toast(on ? 'Tap a square to see its letter.' : '');
}
function revealCell(k) {
  revealed.add(k);
  const before = solved.size;
  const was = new Set(solvedCells);
  autoSolve(); recomputeFilled(); saveCur();
  hintMode = false; setOn($('#btn-hint'), false); toast('');
  for (const kk of cellEls.keys()) if (!solvedCells.has(kk) || !was.has(kk)) drawCell(kk, false, !was.has(kk) && solvedCells.has(kk));
  const c = cellEls.get(k);
  if (!solvedCells.has(k)) c.g.animate([{ transform: 'scale(.6)', opacity: .2 }, { transform: 'scale(1.06)', opacity: 1, offset: .7 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
  if (solved.size > before) checkDone();
}
function autoSolve() {
  let changed = true;
  while (changed) {
    changed = false; recomputeFilled();
    P.w.forEach((t, i) => { if (!solved.has(i) && cellsOf(t).every(([x, y]) => isFilled(K(x, y)))) { solved.add(i); changed = true; } });
  }
}

/* ------------------------------------------------------------ wheel */
const wheel = $('#wheel');
let nodes = [], R = 0, C = 0, path = [], pointer = null, dragging = false, trailEl = null, hoverIdx = -1;
let stroke = [], marks = [];          // pencil mode: the real path of the finger, and where each letter was reached
function renderWheel(spin) {
  const wrap = $('#wheel-wrap');
  const wide = matchMedia('(min-width: 900px) and (min-aspect-ratio: 5/4)').matches;
  const avail = Math.min(wrap.clientWidth - 20, innerHeight * (wide ? .5 : .38), wide ? 440 : 330);
  const size = Math.max(wide ? 210 : 190, Math.floor(avail));
  C = size / 2; R = C - 5;
  wheel.setAttribute('width', size); wheel.setAttribute('height', size);
  wheel.classList.toggle('pencil', !!S.pselect);
  wheel.replaceChildren();
  boiling(el('path', { class: 'ring' }, wheel), s => roughClosed(baseCircle(C, C, R), ampFor(R * 2), s));
  trailEl = el('g', { class: 'trail' }, wheel);
  [0, 1, 2].forEach(() => el('path', {}, trailEl));
  onSet = new Set();
  const n = order.length, rr = R * (n <= 5 ? .6 : n === 6 ? .63 : .65), nr = R * (n <= 5 ? .25 : n === 6 ? .225 : .2);
  nodes = order.map((ch, i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / n, x = C + rr * Math.cos(a), y = C + rr * Math.sin(a);
    const g = el('g', { class: 'node' }, wheel);
    boiling(el('path', { class: 'halo' }, g), s => roughClosed(baseCircle(x, y, nr), ampFor(nr * 2), s));
    boiling(el('path', { class: 'disc', pathLength: 1 }, g), s => roughClosed(baseCircle(x, y, nr), ampFor(nr * 2), s));
    const t = el('text', { x, y: y + nr * .05, 'font-size': Math.round(nr * (wide ? 1.32 : 1.5)), 'data-tboil': '' }, el('g', { class: 'lt' }, g));
    t.textContent = ch.toUpperCase(); setTextBoil(t);
    return { ch, x, y, r: nr, g };
  });
  if (spin) { wheel.classList.remove('spin'); void wheel.getBoundingClientRect(); wheel.classList.add('spin'); }
  drawPath();
}
// the trail is drawn like pencil: a few thin, scratchy strokes laid over each other
const PENCIL = [[2.5, .95, 0], [1.4, .6, .9], [1.0, .45, -.8]];      // width, opacity, sideways offset
function drawTrail() {
  let pts;
  if (S.pencil) pts = stroke.slice();
  else { pts = path.map(i => [nodes[i].x, nodes[i].y]); if (dragging && pointer && path.length) pts.push([pointer.x, pointer.y]); }
  const sc = clamp(.8, R / 150, 1.5);
  [...trailEl.children].forEach((p, k) => {
    if (pts.length < 2) { p.setAttribute('d', ''); return; }
    const [w, o, off] = PENCIL[k];
    const shifted = pts.map(([x, y]) => [x + off * sc, y + off * sc * .6]);
    p.setAttribute('d', roughOpen(shifted, .7 * sc, 900 + k * 37 + frame % FRAMES, 3));
    p.setAttribute('stroke-width', (w * sc).toFixed(2)); p.setAttribute('stroke-opacity', o);
  });
}
let onSet = new Set();
function paintNodes() {
  nodes.forEach((n, i) => {
    const on = path.includes(i);
    n.g.classList.toggle('on', on);
    n.g.classList.toggle('hover', i === hoverIdx && !on);
    if (S.pselect) { if (on && !onSet.has(i)) pencilCircle(n); if (!on && onSet.has(i)) n.g.querySelector('.pc')?.remove(); }
  });
  onSet = new Set(path);
}
function drawPath() { paintNodes(); drawTrail(); setPreview(path.map(i => nodes[i].ch)); }
// a pencil circles the letter in quick scratchy loops, then shades it in from the outside in
function pencilCircle(n) {
  n.g.querySelector('.pc')?.remove();
  const g = el('g', { class: 'pc' }); n.g.insertBefore(g, n.g.querySelector('.lt'));
  const sc = clamp(.8, R / 150, 1.5), rand = mulberry(seedCounter += 13);
  // a slightly lopsided circle round the letter...
  const lump = [rand() * 6.28, rand() * 6.28, .04 + rand() * .04];
  const rad = a => n.r * (1 + Math.sin(a * 2 + lump[0]) * lump[2] + Math.sin(a * 3 + lump[1]) * lump[2] * .6);
  const a0 = rand() * Math.PI * 2, outline = [];
  for (let i = 0, N = 64; i <= N * 1.08; i++) { const a = a0 + i / N * Math.PI * 2, rr = rad(a) * (1 + (i / N - .5) * .04); outline.push([n.x + rr * Math.cos(a), n.y + rr * Math.sin(a)]); }
  const ring = el('path', { d: roughOpen(outline, .5 * sc, seedCounter += 3, 2), 'stroke-width': (2.8 * sc).toFixed(2) }, g);
  drawIn(ring, 75);
  // ...then coloured in with a heap of warped ellipses: circles squashed and stretched every which
  // way, each tilted differently and a bit off-centre, scribbled one after another until it's full
  const pw = 4.4 * sc, count = 11 + Math.floor(rand() * 4);
  let t = 62;
  // first a loop hugging the inside of the outline, so no ring of board is left between them
  { const hug = [], hs = rand() * 6.28;
    for (let i = 0, N = 48; i <= N * 1.05; i++) { const a = hs + i / N * Math.PI * 2, rr = rad(a) - pw * .5; hug.push([n.x + rr * Math.cos(a), n.y + rr * Math.sin(a)]); }
    const hp = el('path', { class: 'pshade', d: roughOpen(hug, .4 * sc, seedCounter += 3, 2), 'stroke-width': (pw * 1.1).toFixed(2) }, g);
    drawIn(hp, 36, t, 'linear'); t += 26; }
  for (let k = 0; k < count; k++) {
    const f = 1 - k / count;                                   // big loops first, smaller ones later
    const R0 = (n.r - pw * .4) * (.5 + .55 * f) * (.9 + rand() * .2);
    const rx = R0 * (.6 + rand() * .45), ry = R0 * (.35 + rand() * .55), rot = rand() * Math.PI;
    const ox = (rand() - .5) * n.r * .45 * (1 - f * .5), oy = (rand() - .5) * n.r * .45 * (1 - f * .5);
    const start = rand() * Math.PI * 2, sweep = Math.PI * 2 * (.92 + rand() * .2), pts = [];
    for (let i = 0, N = 30; i <= N; i++) {
      const a = start + sweep * i / N, ex = rx * Math.cos(a) * (1 + (i / N - .5) * .08), ey = ry * Math.sin(a);
      let x = n.x + ox + ex * Math.cos(rot) - ey * Math.sin(rot), y = n.y + oy + ex * Math.sin(rot) + ey * Math.cos(rot);
      const dx = x - n.x, dy = y - n.y, lim = n.r - pw * .3, dd = Math.hypot(dx, dy);
      if (dd > lim) { x = n.x + dx / dd * lim; y = n.y + dy / dd * lim; }   // stay inside the circle
      pts.push([x, y]);
    }
    const e = el('path', { class: 'pshade', d: roughOpen(pts, .4 * sc, seedCounter += 3, 2), 'stroke-width': (pw * (.85 + rand() * .3)).toFixed(2) }, g);
    const dur = 12 + 14 * f;
    drawIn(e, dur, t, 'linear'); t += dur * .62;
  }
  // last, a tight spiral worked into the middle so no hole is left at the centre
  { const R1 = n.r * .5, step = pw * .7, turns = R1 / step, s0 = rand() * 6.28, pts = [];
    const cx = n.x + (rand() - .5) * n.r * .06, cy = n.y + (rand() - .5) * n.r * .06;
    for (let i = 0, N = Math.ceil(turns * 26); i <= N; i++) {
      const u = i / N, a = s0 + u * turns * Math.PI * 2, rr = R1 * (1 - u) + pw * .15;
      pts.push([cx + rr * Math.cos(a) * 1.06, cy + rr * Math.sin(a) * .94]);
    }
    const sp = el('path', { class: 'pshade', d: roughOpen(pts, .3 * sc, seedCounter += 3, 2), 'stroke-width': (pw * 1.05).toFixed(2) }, g);
    const dur = 34; drawIn(sp, dur, t, 'linear'); t += dur; }
  const txt = n.g.querySelector('text');
  txt.animate([{ fill: '#f4efe4' }, { fill: '#f4efe4', offset: .45 }, { fill: '#0a0c1a' }], { duration: t + 20, fill: 'none' });
}
const local = e => { const b = wheel.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
function nodeAt(p, slack = 1.1) {
  let best = -1, bd = 1e9;
  nodes.forEach((n, i) => { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < n.r * slack && d < bd) { bd = d; best = i; } });
  return best;
}
wheel.addEventListener('pointerdown', e => {
  if (busy || complete()) return;
  const p = local(e), i = nodeAt(p, 1.35);
  if (i < 0) return;
  if (hintMode) setHintMode(false);
  e.preventDefault(); wheel.setPointerCapture(e.pointerId);
  dragging = true; path = [i]; pointer = p;
  stroke = [[nodes[i].x, nodes[i].y]]; marks = [0];
  drawPath();
});
wheel.addEventListener('pointermove', e => {
  const p = local(e);
  if (!dragging) {
    if (e.pointerType === 'mouse') { const h = nodeAt(p, 1.05); if (h !== hoverIdx) { hoverIdx = h; paintNodes(); } }
    return;
  }
  pointer = p;
  const last = stroke[stroke.length - 1];
  if (Math.hypot(p.x - last[0], p.y - last[1]) > 2.5) stroke.push([p.x, p.y]);
  const i = nodeAt(pointer, .92);
  if (i >= 0) {
    if (path.length > 1 && i === path[path.length - 2]) {      // went back: rub out the last letter's stretch
      path.pop(); marks.pop();
      stroke = stroke.slice(0, marks[marks.length - 1] + 1); stroke.push([p.x, p.y]);
    } else if (!path.includes(i)) { path.push(i); marks.push(stroke.length - 1); }
  }
  drawPath();
});
wheel.addEventListener('pointerleave', () => { if (!dragging && hoverIdx >= 0) { hoverIdx = -1; paintNodes(); } });
const endDrag = () => {
  if (!dragging) return;
  dragging = false; pointer = null;
  const word = path.map(i => nodes[i].ch).join('');
  path = []; stroke = [];
  paintNodes(); drawTrail();
  if (word.length >= 3) submit(word); else setPreview([]);
};
wheel.addEventListener('pointerup', endDrag);
wheel.addEventListener('pointercancel', endDrag);

document.addEventListener('keydown', e => {
  if ($('.card.on') || e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey || busy || complete()) return;
  const k = e.key.toLowerCase();
  if (/^[a-z]$/.test(k)) {
    const i = nodes.findIndex((n, j) => n.ch === k && !path.includes(j));
    if (i >= 0) { path.push(i); drawPath(); }
  } else if (e.key === 'Backspace') { path.pop(); drawPath(); }
  else if (e.key === 'Escape') { if (hintMode) setHintMode(false); path = []; drawPath(); }
  else if (e.key === 'Enter') { const w = path.map(i => nodes[i].ch).join(''); if (w.length >= 3) { path = []; paintNodes(); drawTrail(); submit(w); } }
  else if (e.key === ' ') { e.preventDefault(); shuffleWheel(); }
});

/* ------------------------------------------------------------ preview + toast */
const preview = $('#preview');
let previewWord = '';
function setPreview(chars) {
  const w = chars.join('');
  if (w === previewWord) return;
  preview.classList.remove('wrong', 'gone');
  preview.querySelector('.scribble')?.remove();
  const common = previewWord && w.startsWith(previewWord) ? previewWord.length : 0;
  if (!common) preview.replaceChildren();
  else while (preview.children.length > common) preview.lastChild.remove();
  for (let i = preview.children.length; i < chars.length; i++) { const s = document.createElement('span'); s.textContent = chars[i]; s.dataset.tboil = ''; preview.appendChild(s); setTextBoil(s); }
  previewWord = w;
  preview.style.opacity = '';
  if (chars.length && !WIDE_Q.matches && $('#toast').children.length) toast('');   // a new word clears the old message on phones
  // keep long words clear of the Extras box on narrow screens
  const wide = matchMedia('(min-width: 900px) and (min-aspect-ratio: 5/4)').matches;
  const room = $('#say').clientWidth - 16;
  preview.style.fontSize = chars.length ? Math.min(wide ? 46 : 32, room / (chars.length * .84)) + 'px' : '';
}
function clearPreview() { previewWord = ''; preview.replaceChildren(); preview.classList.remove('wrong', 'gone'); preview.style.opacity = ''; }
// wrong word: a pencil scrawls it out, then it drops away
function wrongWord() {
  if (!preview.children.length) return;
  const svg = el('svg', { class: 'scribble', viewBox: '0 0 100 40', preserveAspectRatio: 'none' });
  // a quick back-and-forth scrawl through the middle of the word
  const pts = [], n = 13;
  for (let i = 0; i <= n; i++) pts.push([3 + 94 * i / n + (i % 2 ? 3 : -3), i % 2 ? 17 : 24]);
  el('path', { d: roughOpen(pts, 0.5, seedCounter += 3, 2), pathLength: 1 }, svg);
  preview.appendChild(svg);
  preview.classList.remove('wrong'); void preview.offsetWidth; preview.classList.add('wrong');
  setTimeout(() => { if (!dragging && preview.classList.contains('wrong')) clearPreview(); }, 640);
}
function fadePreview() { preview.classList.add('gone'); setTimeout(() => { if (!dragging && preview.classList.contains('gone')) clearPreview(); }, 300); }
let toastTimer = 0;
// a message leaves the way it came in, played backwards: it sinks a little and fades
function hideToast() {
  [...$('#toast').children].forEach(s => {
    if (s._leaving) return; s._leaving = true;
    s.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(5px)', opacity: 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' }).onfinish = () => s.remove();
  });
}
function toast(t, ms = 2600) {
  const n = $('#toast'); clearTimeout(toastTimer);
  if (!t) { hideToast(); return; }
  n.replaceChildren();                                      // a new message replaces the old one at once
  const show = () => {
    const s = document.createElement('span'); s.textContent = t; n.appendChild(s);
    toastTimer = setTimeout(hideToast, ms);
  };
  // on phones the message and the word share one slim band: wait for the word to be crossed out
  // and gone first. If they've already started a new word by then, the message is dropped.
  if (!WIDE_Q.matches && preview.children.length) {
    const t0 = Date.now();
    const wait = () => { if (!preview.children.length) show(); else if (Date.now() - t0 < 1500) toastTimer = setTimeout(wait, 40); };
    toastTimer = setTimeout(wait, 40);
  } else show();
}

/* ------------------------------------------------------------ playing */
const isWord = w => VALID.has(w) || (S.style === 'S' && ARCH.has(w));
function lev1(a, b) {                       // are a and b at most one edit apart?
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, e = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++e > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return e + (a.length - i) + (b.length - j) <= 1;
}
// "close" only when it's genuinely the same word nearly found: a near-miss spelling of a
// word still to find (four letters or more, same first letter), or a real word whose
// longer form is still hidden (rent → rented). Not merely a similar-looking different word.
// real = true: is there an unfound grid word that's genuinely a longer form of this one
// (nurse -> nursed, heal -> healer, rapid -> rapidly)? Look-alikes such as bar -> barked or
// gravel -> gravely don't count. The pairs come from data/forms.json (built by tools/forms.py).
// real = false: is a wrong guess one letter off an unfound grid word?
function closeTo(g, real) {
  return P.w.some((t, i) => {
    const w = t[0];
    if (solved.has(i) || w === g) return false;
    if (real) return (FORMS[w] || []).includes(g);
    return g.length >= 4 && g[0] === w[0] && lev1(g, w);
  });
}


function submit(word) {
  let w = word;
  if (!P.w.some(t => t[0] === w) && AMER[w]) {
    const b = AMER[w];
    if (P.w.some(t => t[0] === b)) { toast(`We spell it the British way: ${b}.`); w = b; }
    else if (isWord(b)) { toast(`Try the British spelling: ${b}.`); wrongWord(); return; }
  }
  const wi = P.w.findIndex(t => t[0] === w);
  if (wi >= 0) {
    if (solved.has(wi)) {
      toast('Already in the grid.'); fadePreview();
      wordMotion(wi, [{ transform: 'none' }, { transform: 'translateY(-5px)' }, { transform: 'translateY(1px)' }, { transform: 'none' }], { duration: 380, easing: 'ease-in-out' });
      return;
    }
    writeIn(wi); return;
  }
  if (isWord(w)) {
    if (extras.includes(w)) { toast(closeTo(w, true) ? 'Already found. A longer form is hidden.' : 'Already found.'); fadePreview(); return; }
    flyToExtras(w, closeTo(w, true)); return;
  }
  wrongWord();
  if (closeTo(w, false)) toast('So close: one letter off a word.');
}
// the spelt word lifts off as one piece and goes where it belongs
function flyWord(tx, ty, scale, dur = 380) {
  const r = preview.getBoundingClientRect(), fs = parseFloat(getComputedStyle(preview).fontSize);
  const f = document.createElement('div'); f.className = 'flyer'; f.textContent = previewWord; f.style.fontSize = fs + 'px';
  $('#fx').appendChild(f);
  const fw = f.offsetWidth, fh = f.offsetHeight, sx = r.left + r.width / 2 - fw / 2, sy = r.top + r.height / 2 - fh / 2;
  clearPreview();
  const a = f.animate([
    { transform: `translate(${sx}px,${sy}px) scale(1)`, opacity: 1 },
    { transform: `translate(${tx - fw / 2}px,${ty - fh / 2}px) scale(${scale})`, opacity: .0 },
  ], { duration: dur, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'both' });
  return a.finished.then(() => f.remove());
}
// a layer for the flying letters with holes where squares are already filled, so letters
// pass behind those (and sink into one that's already theirs) instead of white over white
function flightLayer(fresh) {
  const L = document.createElement('div'); L.className = 'flylayer';
  const W = innerWidth, H = innerHeight, r = boardRect();
  const gap = Math.max(3, cellPx * .1), s = cellPx - gap, sw = clamp(2, cellPx * .065, 3.2), rr = s * .14 + sw / 2;
  let d = `M0 0H${W}V${H}H0Z`;
  for (const k of solvedCells) {
    if (fresh.has(k)) continue;
    const ce = cellEls.get(k); if (!ce) continue;
    const x0 = r.left + ce.x * cellPx + gap / 2 - sw / 2, y0 = r.top + ce.y * cellPx + gap / 2 - sw / 2, w = s + sw;
    d += `M${x0 + rr} ${y0}H${x0 + w - rr}A${rr} ${rr} 0 0 1 ${x0 + w} ${y0 + rr}V${y0 + w - rr}A${rr} ${rr} 0 0 1 ${x0 + w - rr} ${y0 + w}H${x0 + rr}A${rr} ${rr} 0 0 1 ${x0} ${y0 + w - rr}V${y0 + rr}A${rr} ${rr} 0 0 1 ${x0 + rr} ${y0}Z`;
  }
  const url = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}' viewBox='0 0 ${W} ${H}'><path fill-rule='evenodd' d='${d}'/></svg>`)}")`;
  L.style.maskImage = L.style.webkitMaskImage = url;
  $('#fx').appendChild(L);
  return L;
}
// each letter glides to its own square, a touch after the one before: no flourish
async function writeIn(wi) {
  busy = true;
  const cells = cellsOf(P.w[wi]).map(([x, y]) => K(x, y));
  const fresh = new Set(cells.filter(k => !isFilled(k))), was = new Set(solvedCells);
  solved.add(wi); autoSolve(); recomputeFilled(); saveCur();
  // hinted squares: rather than flipping at once, they chalk in as the letters set off,
  // so the guessed letter slides in behind a square that's already going white
  const hinted = [...solvedCells].filter(k => !was.has(k) && revealed.has(k));
  hinted.forEach(k => {
    holdHint.add(k);
    setTimeout(() => { holdHint.delete(k); drawCell(k, false, true); }, Math.max(0, cells.indexOf(k)) * 28 + 80);
  });
  for (const k of cellEls.keys()) if (cells.includes(k) || !was.has(k)) drawCell(k, fresh.has(k));   // leave the rest (and their chalk) alone
  const landed = new Set();
  const spans = [...preview.querySelectorAll('span')], fs = parseFloat(getComputedStyle(preview).fontSize);
  const scale = clamp(.3, (cellPx * .55) / fs, 1), fxl = flightLayer(fresh);
  const flights = spans.map((sp, i) => {
    if (!cells[i]) return Promise.resolve();
    const r = sp.getBoundingClientRect(), [tx, ty] = cellCentre(cells[i]);
    const f = document.createElement('div'); f.className = 'flyer'; f.textContent = sp.textContent; f.style.fontSize = fs + 'px'; f.style.letterSpacing = '0';
    fxl.appendChild(f);
    const fw = f.offsetWidth, fh = f.offsetHeight, sx = r.left + r.width / 2 - fw / 2, sy = r.top + r.height / 2 - fh / 2;
    const ex = tx - fw / 2, ey = ty - fh / 2;
    sp.style.visibility = 'hidden';
    const a = f.animate([
      { transform: `translate(${sx}px,${sy}px) scale(1)` },
      { transform: `translate(${(sx + ex) / 2}px,${(sy + ey) / 2 - 12}px) scale(${(1 + scale) / 2})`, offset: .5 },
      { transform: `translate(${ex}px,${ey}px) scale(${scale})` },
    ], { duration: 420, delay: i * 28, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'both' });
    return a.finished.then(() => {
      f.remove(); landed.add(cells[i]); if (!hinted.includes(cells[i])) drawCell(cells[i], false, fresh.has(cells[i]));
      cellEls.get(cells[i]).g.animate([{ transform: 'scale(.92)' }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });
    });
  });
  await Promise.all(flights);
  fxl.remove();
  clearPreview();
  for (const k of fresh) if (!landed.has(k)) drawCell(k, false, true);   // any square no letter reached
  busy = false;
  checkDone();
}
async function flyToExtras(w, close) {
  busy = true;
  const b = $('#btn-extras').getBoundingClientRect();
  await flyWord(b.left + b.width / 2, b.top + b.height * .6, .3, 420);
  extras.unshift(w); saveCur(); updateExtras(true);
  toast(close ? `Extra: ${w}. A longer form is hidden.` : `Extra word: ${w}`);
  busy = false;
}
function shuffleWheel() {
  if (busy || complete()) return;
  let next = shuffled(order), tries = 0;
  while (next.join('') === order.join('') && tries++ < 10) next = shuffled(order);
  order = next; path = []; renderWheel(true);
}
function updateExtras(bump) {
  $('#ex-count').textContent = extras.length;
  const b = $('#btn-extras');
  if (bump) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
}
function checkDone() { if (complete()) celebrate(); }
function syncDone() { $('#btn-again').hidden = !complete(); }

/* ------------------------------------------------------------ celebration */
async function celebrate() {
  busy = true; syncDone();
  for (const [, { g, x, y }] of cellEls) {
    g.animate([{ transform: 'none' }, { transform: 'translateY(-12px) rotate(-4deg) scale(1.06)' }, { transform: 'translateY(2px) rotate(1deg)' }, { transform: 'none' }],
      { duration: 620, delay: (x + y) * 55, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  }
  confetti();
  await sleep(1250);
  busy = false;
  showDone();
}
function confetti() {
  const svg = $('#confetti'); svg.replaceChildren();
  const W = innerWidth, br = boardRect();
  const ox = br.left + br.width / 2, oy = br.top + br.height / 2;
  const letters = [...P.l], parts = [];
  const N = Math.min(70, Math.round(W / 7));
  for (let i = 0; i < N; i++) {
    const g = el('g', {}, svg), kind = i % 5, sz = 9 + Math.random() * 12, a = ampFor(sz * 2);
    if (kind < 2) { const t = el('text', { 'font-size': Math.round(sz * 2.1), 'data-tboil': '' }, g); t.textContent = letters[i % letters.length].toUpperCase(); setTextBoil(t); }
    else if (kind === 2) boiling(el('path', {}, g), s => { const pts = []; for (let k = 0; k < 10; k++) { const an = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? sz * .45 : sz; pts.push([r * Math.cos(an), r * Math.sin(an), Math.cos(an), Math.sin(an)]); } return roughClosed(pts, a, s); });
    else if (kind === 3) boiling(el('path', {}, g), s => roughOpen([[-sz, 0], [-sz / 3, -sz * .5], [sz / 3, sz * .5], [sz, 0]], a, s));
    else boiling(el('path', { class: Math.random() < .5 ? 'f' : '' }, g), s => roughClosed(baseCircle(0, 0, sz * .45), a, s));
    const an = -Math.PI / 2 + (Math.random() - .5) * 2.4, v = 520 + Math.random() * 620;
    parts.push({ g, x: ox + (Math.random() - .5) * br.width * .6, y: oy, vx: Math.cos(an) * v * .8, vy: Math.sin(an) * v, r: Math.random() * 360, vr: (Math.random() - .5) * 540 });
  }
  let last = performance.now(); const start = last;
  (function step(now) {
    const dt = Math.min(.033, (now - last) / 1000); last = now;
    for (const p of parts) { p.vy += 1500 * dt; p.vx *= .992; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.g.setAttribute('transform', `translate(${f1(p.x)},${f1(p.y)}) rotate(${p.r.toFixed(0)})`); }
    if (now - start < 3200) requestAnimationFrame(step); else svg.replaceChildren();
  })(last);
}

/* ------------------------------------------------------------ cards */
const scrim = $('#scrim');
let openCard = null;
function showCard(id) {
  $$('.card.on').forEach(c => c.classList.remove('on'));
  const c = $(id); openCard = c;
  c.classList.add('on'); scrim.classList.add('on'); c.querySelector('.card-body').scrollTop = 0;
  requestAnimationFrame(() => { boxAll(c); frameCard(c); c.querySelectorAll('[data-tboil]').forEach(setTextBoil); });
}
function closeCard() { $$('.card.on').forEach(c => c.classList.remove('on')); scrim.classList.remove('on'); openCard = null; }
scrim.addEventListener('click', closeCard);
$$('[data-close]').forEach(b => b.addEventListener('click', () => { if (b.closest('#card-settings')) closeSettings(); else closeCard(); }));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openCard) closeCard(); });

async function fillDef(box, word) {
  const d = await lookup(word);
  box.replaceChildren();
  const h = document.createElement('h3'); h.textContent = word; box.appendChild(h); splitLetters(h);
  if (d && d.f) { const f = document.createElement('div'); f.className = 'form'; f.textContent = `a form of ${d.f}`; box.appendChild(f); }
  const ol = document.createElement('ol'); const list = d ? d.d : ['No definition to hand.'];
  if (list.length < 2) ol.className = 'one';
  list.forEach(t => { const li = document.createElement('li'); li.textContent = t; ol.appendChild(li); });
  box.appendChild(ol);
}
async function defineCard(word) { await fillDef($('#define-box'), word); showCard('#card-define'); }
// chips that open their meaning right underneath, sliding out (and back in)
let defAnim = null;
async function toggleDef(box, w) {
  const card = box.closest('.card');
  defAnim?.cancel();
  const from = box.offsetHeight;
  if (box.dataset.word === w || !w) {               // close
    box.dataset.word = '';
    defAnim = box.animate([{ height: from + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.4,0,.2,1)' });
    defAnim.onfinish = () => { box.replaceChildren(); defAnim = null; };
    return;
  }
  box.dataset.word = w;
  await fillDef(box, w);
  const to = box.offsetHeight;
  defAnim = box.animate([{ height: from + 'px', opacity: from ? .4 : 0 }, { height: to + 'px', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
  defAnim.onfinish = () => { defAnim = null; box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
}
function oldNote() { const n = $('#done-note'); if (n) n.textContent = P?.f?.length ? 'The ones in gold belong to another century.' : ''; }
function chips(container, words, defBox, flav = []) {
  container.replaceChildren();
  if (!words.length) { const s = document.createElement('span'); s.className = 'none'; s.textContent = 'None this time.'; container.appendChild(s); return; }
  words.forEach(w => {
    const b = document.createElement('button');
    b.textContent = w; b.dataset.box = 'rect'; if (flav.includes(w)) b.classList.add('lit');
    b.addEventListener('click', () => {
      const card = container.closest('.card'), closing = defBox.dataset.word === w;
      card.querySelectorAll('.wordchips button.on').forEach(x => setOn(x, false));
      if (!closing) setOn(b, true);
      toggleDef(defBox, closing ? '' : w);
    });
    container.appendChild(b);
  });
}
function showDone() {
  const words = P.w.map(t => t[0]).sort((a, b) => b.length - a.length || a.localeCompare(b));
  $('#done-meta').textContent = `No. ${PID} · ${P.w.length} words · ${extras.length} extra${extras.length === 1 ? '' : 's'}`;
  oldNote();
  const box = $('#done-def'); defAnim?.cancel(); box.replaceChildren(); box.dataset.word = '';
  chips($('#done-words'), words, box, P.f);
  chips($('#done-extras'), extras, box);
  showCard('#card-done');
}
$('#btn-next').addEventListener('click', () => { closeCard(); startPuzzle(S.style, S.diff); });
$('#btn-again').addEventListener('click', () => startPuzzle(S.style, S.diff));
$('#btn-extras').addEventListener('click', () => {
  const box = $('#extras-def'); defAnim?.cancel(); box.replaceChildren(); box.dataset.word = '';
  chips($('#extras-list'), extras, box);
  showCard('#card-extras');
});

function syncSettings() {
  $$('#opt-style button').forEach(b => setOn(b, b.dataset.v === S.style));
  $$('#opt-diff button').forEach(b => setOn(b, +b.dataset.v === S.diff));
  setOn($('#opt-still'), !!S.still);
  setOn($('#opt-board'), !!S.board);
  setOn($('#opt-edges'), !!S.edges);
  setOn($('#opt-cfill'), !!S.cfill);
  setOn($('#opt-pencil'), !!S.pencil);
  setOn($('#opt-pselect'), !!S.pselect);
}
let pendingChange = false;
function openSettings(focusId) { syncSettings(); pendingChange = false; showCard('#card-settings'); if (focusId) setTimeout(() => $('#in-id').focus(), 300); }
function closeSettings() {
  closeCard();
  const cur = parsePid(PID);
  if (pendingChange && cur && (cur.st !== S.style || cur.d !== S.diff)) startPuzzle(S.style, S.diff);
}
$('#btn-settings').addEventListener('click', () => openSettings());
$('#btn-id').addEventListener('click', () => openSettings(true));
$('#opt-style').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (S.style !== b.dataset.v) pendingChange = true; S.style = b.dataset.v; store.save(); syncSettings(); });
$('#opt-diff').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (S.diff !== +b.dataset.v) pendingChange = true; S.diff = +b.dataset.v; store.save(); syncSettings(); });
$('#opt-still').addEventListener('click', () => { S.still = !S.still; store.save(); syncSettings(); });
$('#opt-board').addEventListener('click', () => { S.board = !S.board; store.save(); syncSettings(); applyLook(); });
$('#opt-edges').addEventListener('click', () => { S.edges = !S.edges; store.save(); syncSettings(); applyLook(); });
$('#opt-cfill').addEventListener('click', () => { S.cfill = !S.cfill; store.save(); syncSettings(); applyLook(); for (const k of cellEls.keys()) drawCell(k); });
$('#opt-pencil').addEventListener('click', () => { S.pencil = !S.pencil; store.save(); syncSettings(); });
$('#opt-pselect').addEventListener('click', () => { S.pselect = !S.pselect; store.save(); syncSettings(); wheel.classList.toggle('pencil', S.pselect); });
$('#btn-new').addEventListener('click', () => { closeCard(); startPuzzle(S.style, S.diff); });
$('#form-id').addEventListener('submit', async e => {
  e.preventDefault();
  const p = parsePid($('#in-id').value);
  if (!p) { $('#in-id').value = ''; toast('Puzzle numbers look like D2-0417.'); return; }
  closeCard(); $('#in-id').value = '';
  await startPuzzle(p.st, p.d, p.i);
});
$('#btn-copy').addEventListener('click', async () => {
  const url = location.href.split('#')[0] + '#' + PID;
  try { await navigator.clipboard.writeText(url); $('#btn-copy').textContent = 'Copied.'; }
  catch { $('#btn-copy').textContent = url; }
  setTimeout(() => $('#btn-copy').textContent = 'Copy a link to this puzzle', 2500);
});
$('#btn-shuffle').addEventListener('click', shuffleWheel);
$('#btn-hint').addEventListener('click', () => { if (!busy && !complete()) setHintMode(!hintMode); });
addEventListener('hashchange', () => { const p = parsePid(location.hash.slice(1)); if (p && pidOf(p.st, p.d, p.i) !== PID) startPuzzle(p.st, p.d, p.i); });

/* ------------------------------------------------------------ render */
function renderAll() {
  $('#btn-id').textContent = `No. ${PID}`;
  $('#meta-style').textContent = `${STYLES[S.style]} · ${DIFFS[S.diff]}`;
  setOn($('#btn-hint'), false);
  updateExtras(); clearPreview(); syncDone();
  renderWheel(); renderBoard(); drawRule(); boxAll();
}
let rz = 0;
addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (P && !busy) { renderWheel(); renderBoard(); drawRule(); if (openCard) frameCard(openCard); } }, 120); });

(async function init() {
  applyLook();
  $$('.ico').forEach(drawIcon);
  $$('.card-body').forEach(b => cardRO.observe(b));
  await document.fonts.ready.catch(() => {});
  $$('[data-tboil]').forEach(setTextBoil);
  extrasShape(); boxAll(); drawRule();
  if (location.protocol === 'file:') { toast('Browsers won’t load the puzzles from a double-clicked file. Run “Play on this computer.bat” instead.', 600000); return; }
  try {
    await loadWords();
    const fromHash = parsePid(location.hash.slice(1)), cur = S.cur && parsePid(S.cur.id);
    if (fromHash) await startPuzzle(fromHash.st, fromHash.d, fromHash.i, S.cur);
    else if (cur) await startPuzzle(cur.st, cur.d, cur.i, S.cur);
    else await startPuzzle(S.style, S.diff);
  } catch (err) {
    console.error(err);
    toast('Couldn’t load the puzzles. Check your connection and refresh.', 10000);
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  // version tag at the foot of Settings, read from sw.js so the two never disagree
  fetch('sw.js', { cache: 'no-store' }).then(r => r.text()).then(t => {
    const m = t.match(/VERSION\s*=\s*'([^']+)'/); if (m) $('#ver').textContent = m[1].replace('wordy-', 'Version ');
  }).catch(() => {});
})();
})();
