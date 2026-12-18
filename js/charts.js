// charts.js — a small hand-made SVG line chart with a tap/hover tooltip.
// No chart library: it keeps the app tiny and fully offline.

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

// Choose a tidy gridline step (1, 2, 2.5 or 5 × a power of ten) so 4 steps cover v.
function niceStep(v) {
  const raw = Math.max(v, 0.4) / 4, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

/**
 * points: [{ y: number, tip: 'text for tooltip' }] in time order (x = sprint number)
 * opts:   { yLabel: 'Score', format: v => string, best: true to mark the max }
 */
export function lineChart(container, points, opts = {}) {
  container.innerHTML = '';
  container.classList.add('chart');
  if (points.length === 0) { container.innerHTML = '<p class="muted">No data yet.</p>'; return; }

  const fmt = opts.format || (v => String(v));
  const W = Math.max(280, container.clientWidth || 320), H = 190;
  const m = { l: 36, r: 12, t: 12, b: 26 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const step = niceStep(Math.max(...points.map(p => p.y)) * 1.05), maxY = step * 4;
  const n = points.length;
  const X = i => m.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
  const Y = v => m.t + ih - (v / maxY) * ih;

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': opts.yLabel || 'chart' });

  // recessive grid + y labels
  for (let k = 0; k <= 4; k++) {
    const v = step * k, y = Y(v);
    svg.append(el('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: k === 0 ? 'axis' : 'grid' }));
    const t = el('text', { x: m.l - 6, y: y + 4, 'text-anchor': 'end', class: 'tick' });
    t.textContent = String(+v.toFixed(2));
    svg.append(t);
  }
  // x labels: first and last sprint number
  for (const i of n > 1 ? [0, n - 1] : [0]) {
    const t = el('text', { x: X(i), y: H - 6, 'text-anchor': n > 1 ? (i === 0 ? 'start' : 'end') : 'middle', class: 'tick' });
    t.textContent = `#${i + 1}`;
    svg.append(t);
  }

  // the line
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  svg.append(el('path', { d, class: 'series-line' }));
  if (n <= 40) points.forEach((p, i) => svg.append(el('circle', { cx: X(i), cy: Y(p.y), r: 4, class: 'series-dot' })));

  // mark the best value
  if (opts.best) {
    const bi = points.reduce((b, p, i) => (p.y > points[b].y ? i : b), 0);
    svg.append(el('circle', { cx: X(bi), cy: Y(points[bi].y), r: 6, class: 'best-ring' }));
  }

  // hover / tap layer
  const cross = el('line', { y1: m.t, y2: m.t + ih, class: 'cross', visibility: 'hidden' });
  const focus = el('circle', { r: 6, class: 'focus-dot', visibility: 'hidden' });
  svg.append(cross, focus);
  const tip = document.createElement('div');
  tip.className = 'tooltip';
  tip.hidden = true;

  const show = evt => {
    const rect = svg.getBoundingClientRect();
    const px = ((evt.clientX - rect.left) / rect.width) * W;
    const i = n === 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((px - m.l) / iw) * (n - 1))));
    const x = X(i), y = Y(points[i].y);
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
    focus.setAttribute('cx', x); focus.setAttribute('cy', y); focus.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = `<strong>${fmt(points[i].y)}</strong> ${opts.yLabel || ''}<br><span>${points[i].tip}</span>`;
    const left = (x / W) * rect.width;
    tip.style.left = `${Math.min(Math.max(left, 60), rect.width - 60)}px`;
    tip.style.top = `${(y / H) * rect.height}px`;
  };
  const hide = () => { cross.setAttribute('visibility', 'hidden'); focus.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', hide);

  container.append(svg, tip);
}
