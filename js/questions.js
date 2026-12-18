// questions.js — every topic's question generator, plus answer checking.
//
// Each generator returns a question object:
//   label    short instruction shown above the question ("Simplify", ...)
//   html     the question itself, as HTML
//   answers  every accepted answer, written the way the keypad types it
//            ( - for minus, * for ×, ^ for powers, √ for root )
//   numeric  (optional) a number: any decimal equal to it is also accepted
//   truth    the true value (a number, or a function of x for algebra),
//            used only by the automated tests to check the generator
//
// Design principle: build questions BACKWARDS from a clean answer
// (e.g. pick a and b, then ask for √(a²b)), so every answer is tidy.

// ---------- small helpers ----------
export const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const nonZero = (a, b) => { let n; do n = rnd(a, b); while (n === 0); return n; };
const isSquare = n => Number.isInteger(Math.sqrt(n));

// HTML builders for displaying maths
const sqrtH = inner => `<span class="rt">√<span class="rad">${inner}</span></span>`;
const cbrtH = inner => `<span class="rt">∛<span class="rad">${inner}</span></span>`;
const fracH = (a, b) => `<span class="fr"><span>${a}</span><span>${b}</span></span>`;
const sup = s => `<sup>${String(s).replace(/-/g, '−')}</sup>`;
const minus = s => String(s).replace(/-/g, '−');

// "lowest terms" fraction as a typed string: 3/4, -5/2, 7
function fracStr(n, d) {
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d) || 1;
  n /= g; d /= g;
  return d === 1 ? String(n) : `${n}/${d}`;
}

// Decimal to a tidy string (at most 2 d.p. in this app)
const tidy = v => String(parseFloat(v.toFixed(6)));

// Join signed terms in EVERY order, so "11+4√7" and "4√7+11" are both accepted.
// terms: [{ neg: boolean, body: 'string without sign' }]
function permutations(arr) {
  if (arr.length <= 1) return [arr];
  return arr.flatMap((x, i) => permutations([...arr.slice(0, i), ...arr.slice(i + 1)]).map(p => [x, ...p]));
}
function joinAllOrders(terms) {
  return permutations(terms).map(p =>
    p.map((t, i) => (t.neg ? '-' : i === 0 ? '' : '+') + t.body).join(''));
}

// Polynomial terms [[coef, power], ...] → typed body / display HTML
function termBody(c, n) {
  const a = Math.abs(c);
  if (n === 0) return String(a);
  const coef = a === 1 ? '' : String(a);
  return n === 1 ? `${coef}x` : `${coef}x^${n}`;
}
function polyHtml(terms) {
  return terms.map(([c, n], i) => {
    const a = Math.abs(c);
    const coef = n === 0 ? String(a) : a === 1 ? '' : String(a);
    const body = n === 0 ? coef : n === 1 ? `${coef}x` : `${coef}x${sup(n)}`;
    if (i === 0) return (c < 0 ? '−' : '') + body;
    return (c < 0 ? ' − ' : ' + ') + body;
  }).join('');
}
const polyAnswers = terms => joinAllOrders(terms.map(([c, n]) => ({ neg: c < 0, body: termBody(c, n) })));
const polyFn = terms => x => terms.reduce((s, [c, n]) => s + c * x ** n, 0);

const Q = (label, html, answers, extra = {}) => ({ label, html, answers, ...extra });

// ---------- the topics ----------
export const TOPICS = [
  // ----- Arithmetic (Zetamac-style ranges) -----
  { id: 'add', name: 'Addition', group: 'Arithmetic', gen() {
    const a = rnd(2, 100), b = rnd(2, 100);
    return Q('', `${a} + ${b}`, [String(a + b)], { numeric: a + b, truth: a + b });
  } },
  { id: 'sub', name: 'Subtraction', group: 'Arithmetic', gen() {
    const a = rnd(2, 100), b = rnd(2, 100);
    return Q('', `${a + b} − ${a}`, [String(b)], { numeric: b, truth: b });
  } },
  { id: 'mul', name: 'Multiplication', group: 'Arithmetic', gen() {
    const a = rnd(2, 12), b = rnd(2, 100);
    const html = Math.random() < 0.5 ? `${a} × ${b}` : `${b} × ${a}`;
    return Q('', html, [String(a * b)], { numeric: a * b, truth: a * b });
  } },
  { id: 'div', name: 'Division', group: 'Arithmetic', gen() {
    const a = rnd(2, 12), b = rnd(2, 100);
    return Q('', `${a * b} ÷ ${a}`, [String(b)], { numeric: b, truth: b });
  } },

  // ----- Number -----
  { id: 'pow', name: 'Powers & roots', group: 'Number', gen() {
    let n, html, v;
    switch (rnd(0, 4)) {
      case 0: n = rnd(11, 25); html = `${n}${sup(2)}`; v = n * n; break;
      case 1: n = rnd(2, 12); html = `${n}${sup(3)}`; v = n ** 3; break;
      case 2: n = rnd(11, 25); html = sqrtH(n * n); v = n; break;
      case 3: n = rnd(2, 10); html = cbrtH(n ** 3); v = n; break;
      default: n = rnd(5, 12); html = `2${sup(n)}`; v = 2 ** n;
    }
    return Q('', html, [String(v)], { numeric: v, truth: v });
  } },

  { id: 'frac', name: 'Fractions', group: 'Number', gen() {
    for (;;) {
      const b = rnd(2, 12), d = rnd(2, 12), a = rnd(1, b - 1), c = rnd(1, d - 1);
      const op = pick(['+', '−', '×', '÷']);
      let n, m;
      if (op === '+') { n = a * d + c * b; m = b * d; }
      if (op === '−') { n = a * d - c * b; m = b * d; }
      if (op === '×') { n = a * c; m = b * d; }
      if (op === '÷') { n = a * d; m = b * c; }
      if (n === 0) continue;
      return Q('Lowest terms', `${fracH(a, b)} ${op} ${fracH(c, d)}`, [fracStr(n, m)], { truth: n / m });
    }
  } },

  { id: 'pct', name: 'Percentages', group: 'Number', gen() {
    const p = pick([5, 10, 15, 20, 25, 30, 35, 40, 45, 60, 65, 75, 80, 85, 90]);
    const N = rnd(2, 40) * 10;
    let label = '', html, v;
    switch (rnd(0, 4)) {
      case 0: html = `${p}% of ${N}`; v = N * p / 100; break;
      case 1: html = `Increase ${N} by ${p}%`; v = N * (100 + p) / 100; break;
      case 2: html = `Decrease ${N} by ${p}%`; v = N * (100 - p) / 100; break;
      case 3: {
        let x, y, k;
        do { y = pick([20, 25, 40, 50, 80, 200, 250, 400, 500]); k = rnd(1, 19) * 5; x = y * k / 100; } while (!Number.isInteger(x));
        label = 'Answer as a percentage'; html = `${x} as a % of ${y}`; v = k; break;
      }
      default: {
        const q = pick([10, 20, 25, 50]), O = rnd(2, 30) * 20;
        label = 'Find the original value'; html = `After a ${q}% increase: ${O * (100 + q) / 100}`; v = O;
      }
    }
    return Q(label, html, [tidy(v)], { numeric: v, truth: v });
  } },

  { id: 'ind', name: 'Indices', group: 'Number', gen() {
    switch (rnd(0, 4)) {
      case 0: { // fractional powers: 8^(2/3) = 4
        let b, n, m;
        do { b = rnd(2, 5); n = b <= 3 ? pick([2, 3]) : 2; m = rnd(1, 3); } while (gcd(m, n) !== 1 || b ** m > 125);
        const neg = Math.random() < 0.35, a = b ** n;
        return Q('Evaluate', `${a}${sup(`${neg ? '-' : ''}${m}/${n}`)}`,
          [neg ? `1/${b ** m}` : String(b ** m)], { truth: a ** ((neg ? -m : m) / n) });
      }
      case 1: { // negative powers: 2^-3 = 1/8
        let b, k; do { b = rnd(2, 6); k = rnd(1, 3); } while (b ** k > 216);
        return Q('Evaluate', `${b}${sup(-k)}`, [`1/${b ** k}`], { truth: b ** -k });
      }
      case 2: { // 3x^2 × 4x^5 = 12x^7
        const a = rnd(2, 9), b = rnd(2, 9), c1 = rnd(1, 6), c2 = rnd(1, 6);
        const co = c => (c === 1 ? '' : c);
        return Q('Simplify', `${co(c1)}x${sup(a)} × ${co(c2)}x${sup(b)}`,
          [`${co(c1 * c2)}x^${a + b}`], { truth: x => c1 * c2 * x ** (a + b) });
      }
      case 3: { // 12x^9 ÷ 4x^3 = 3x^6
        const a = rnd(4, 12), b = rnd(2, a - 2), c2 = rnd(1, 4), k = rnd(1, 5), c1 = c2 * k;
        const co = c => (c === 1 ? '' : c);
        return Q('Simplify', `${co(c1)}x${sup(a)} ÷ ${co(c2)}x${sup(b)}`,
          [`${co(k)}x^${a - b}`], { truth: x => k * x ** (a - b) });
      }
      default: { // (2x^3)^2 = 4x^6
        const c = rnd(1, 3), a = rnd(2, 5), n = rnd(2, 3);
        const inner = c === 1 ? `x${sup(a)}` : `${c}x${sup(a)}`;
        const cn = c ** n;
        return Q('Simplify', `(${inner})${sup(n)}`, [`${cn === 1 ? '' : cn}x^${a * n}`],
          { truth: x => cn * x ** (a * n) });
      }
    }
  } },

  { id: 'sf', name: 'Standard form', group: 'Number', gen() {
    const sfH = (m, k) => `${m} × 10${sup(k)}`;
    const nz = () => { let k; do k = rnd(-5, 8); while (k === 0); return k; };
    switch (rnd(0, 2)) {
      case 0: { // write 34000 in standard form
        const len = rnd(1, 3);
        let d = String(rnd(1, 9));
        if (len >= 2) { if (len === 3) d += rnd(0, 9); d += rnd(1, 9); }
        const k = pick([-6, -5, -4, -3, -2, -1, 2, 3, 4, 5, 6, 7, 8]);
        const m = d.length > 1 ? `${d[0]}.${d.slice(1)}` : d;
        let ord;
        if (k < 0) ord = '0.' + '0'.repeat(-k - 1) + d;
        else if (k >= d.length - 1) ord = d + '0'.repeat(k - (d.length - 1));
        else ord = d.slice(0, k + 1) + '.' + d.slice(k + 1);
        const shown = ord.includes('.') ? ord : ord.replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009');
        return Q('Write in standard form', shown, [`${m}*10^${k}`], { truth: Number(ord) });
      }
      case 1: { // (4 × 10^3) × (5 × 10^2) = 2 × 10^6
        for (;;) {
          const a = rnd(2, 9), b = rnd(2, 9), p = nz(), q = nz(), P = a * b;
          const m = P < 10 ? String(P) : tidy(P / 10), e = P < 10 ? p + q : p + q + 1;
          if (e === 0) continue;
          return Q('Standard form', `(${sfH(a, p)}) × (${sfH(b, q)})`, [`${m}*10^${e}`], { truth: a * b * 10 ** (p + q) });
        }
      }
      default: { // (2.4 × 10^7) ÷ (4 × 10^3) = 6 × 10^3
        for (;;) {
          const b = rnd(2, 9), c = rnd(1, 9), p = nz(), q = nz(), P = b * c;
          const s = P < 10 ? 0 : 1, A = tidy(P / 10 ** s), e = p - q - s;
          if (e === 0) continue;
          return Q('Standard form', `(${sfH(A, p)}) ÷ (${sfH(b, q)})`, [`${c}*10^${e}`], { truth: (P / 10 ** s) * 10 ** p / (b * 10 ** q) });
        }
      }
    }
  } },

  // ----- Algebra & beyond -----
  { id: 'surd', name: 'Surds', group: 'Algebra & beyond', gen() {
    const SF = [2, 3, 5, 6, 7, 10, 11];
    const surdTerm = (k, b) => (k === 1 ? `√${b}` : k === -1 ? `-√${b}` : `${k}√${b}`);
    switch (rnd(0, 5)) {
      case 0: { // simplify √72 = 6√2
        let a, b; do { b = pick(SF); a = rnd(2, 6); } while (a * a * b > 300);
        return Q('Simplify', sqrtH(a * a * b), [`${a}√${b}`], { truth: Math.sqrt(a * a * b) });
      }
      case 1: { // √6 × √12 = 6√2
        for (;;) {
          const b = pick([2, 3, 5, 6, 7]), a = rnd(2, 6), N = a * a * b;
          const divs = [];
          for (let m = 2; m < N; m++) if (N % m === 0 && !isSquare(m) && !isSquare(N / m) && m < N / m) divs.push(m);
          if (!divs.length) continue;
          const m = pick(divs), n = N / m;
          const [x, y] = Math.random() < 0.5 ? [m, n] : [n, m];
          return Q('Simplify', `${sqrtH(x)} × ${sqrtH(y)}`, [`${a}√${b}`], { truth: Math.sqrt(x) * Math.sqrt(y) });
        }
      }
      case 2: { // 6/√3 = 2√3,  5/√2 = 5√2/2
        const b = pick([2, 3, 5, 6, 7, 10]), k = rnd(1, 12), g = gcd(k, b), n = k / g, d = b / g;
        const top = n === 1 ? `√${b}` : `${n}√${b}`;
        const answers = d === 1 ? [top] : [`${top}/${d}`, `(${top})/${d}`];
        return Q('Rationalise the denominator', fracH(k, sqrtH(b)), answers, { truth: k / Math.sqrt(b) });
      }
      case 3: { // (3 + √5)(3 − √5) = 4
        let b; do b = rnd(2, 20); while (isSquare(b));
        const a = rnd(1, 9);
        const [f1, f2] = Math.random() < 0.5 ? [`(${a} + √${b})`, `(${a} − √${b})`] : [`(${a} − √${b})`, `(${a} + √${b})`];
        return Q('Expand and simplify', minus(f1 + f2).replace(/√(\d+)/g, (_, r) => sqrtH(r)),
          [String(a * a - b)], { numeric: a * a - b, truth: a * a - b });
      }
      case 4: { // (2 + √7)² = 11 + 4√7
        const a = rnd(1, 6), b = pick(SF), neg = Math.random() < 0.5;
        const answers = joinAllOrders([{ neg: false, body: String(a * a + b) }, { neg, body: `${2 * a}√${b}` }]);
        return Q('Expand and simplify', `(${a} ${neg ? '−' : '+'} ${sqrtH(b)})${sup(2)}`, answers,
          { truth: (a + (neg ? -1 : 1) * Math.sqrt(b)) ** 2 });
      }
      default: { // √12 + √27 = 5√3
        let b, a1, a2; do { b = pick([2, 3, 5, 6, 7]); a1 = rnd(1, 6); a2 = rnd(1, 6); } while (a1 === a2);
        const plus = Math.random() < 0.5, k = plus ? a1 + a2 : a1 - a2;
        const r = a => sqrtH(a * a * b);
        return Q('Simplify', `${r(a1)} ${plus ? '+' : '−'} ${r(a2)}`, [surdTerm(k, b)],
          { truth: Math.sqrt(a1 * a1 * b) + (plus ? 1 : -1) * Math.sqrt(a2 * a2 * b) });
      }
    }
  } },

  { id: 'trig', name: 'Exact trig values', group: 'Algebra & beyond', gen() {
    // Exact values by reference angle; both rationalised and unrationalised forms accepted.
    const SIN = { 0: ['0'], 30: ['1/2'], 45: ['√2/2', '1/√2'], 60: ['√3/2'], 90: ['1'] };
    const TAN = { 0: ['0'], 30: ['√3/3', '1/√3'], 45: ['1'], 60: ['√3'] };
    const angles = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330, 360];
    for (;;) {
      const th = pick(angles), fn = pick(['sin', 'cos', 'tan']);
      const r = th <= 90 ? th : th <= 180 ? 180 - th : th <= 270 ? th - 180 : 360 - th;
      const sinNeg = th > 180 && th < 360, cosNeg = th > 90 && th < 270;
      let vals, neg;
      if (fn === 'sin') { vals = SIN[r]; neg = sinNeg; }
      if (fn === 'cos') { vals = SIN[90 - r]; neg = cosNeg; }
      if (fn === 'tan') { if (r === 90) continue; vals = TAN[r]; neg = sinNeg !== cosNeg; }
      const answers = vals[0] === '0' ? ['0'] : vals.map(v => (neg ? '-' : '') + v);
      const rad = th * Math.PI / 180;
      return Q('Exact value', `${fn} ${th}°`, answers, { truth: Math[fn](rad) });
    }
  } },

  { id: 'log', name: 'Logarithms', group: 'Algebra & beyond', gen() {
    const logH = (b, a) => `log<sub>${b}</sub> ${a}`;
    const isPowerOf = (x, b) => { while (x % b === 0 && x > 1) x /= b; return x === 1; };
    switch (rnd(0, 3)) {
      case 0: { // log_2 32 = 5, log_3 (1/9) = -2
        const b = pick([2, 3, 4, 5, 10]);
        let n; do n = rnd(-3, 6); while (b ** Math.abs(n) > 100000);
        const arg = n >= 0 ? String(b ** n) : fracH(1, b ** -n);
        return Q('Evaluate', logH(b, arg), [String(n)], { numeric: n, truth: n });
      }
      case 1: { // log_8 4 = 2/3
        const b = pick([2, 3]), p = pick([2, 3]);
        let q; do q = rnd(1, 4); while (q % p === 0 || b ** q > 81);
        return Q('Evaluate', logH(b ** p, b ** q), [fracStr(q, p)], { truth: q / p });
      }
      case 2: { // log_6 4 + log_6 9 = 2
        const [b, n] = pick([[6, 2], [10, 2], [12, 2], [15, 2], [14, 2], [6, 3], [10, 3]]), N = b ** n;
        const divs = [];
        for (let x = 2; x < N; x++) if (N % x === 0 && !isPowerOf(x, b) && !isPowerOf(N / x, b)) divs.push(x);
        const x = pick(divs), y = N / x;
        return Q('Evaluate', `${logH(b, x)} + ${logH(b, y)}`, [String(n)], { numeric: n, truth: (Math.log(x) + Math.log(y)) / Math.log(b) });
      }
      default: { // log_3 54 − log_3 2 = 3
        const b = pick([2, 3, 5]), n = rnd(1, 3);
        let y; do y = rnd(2, 9); while (isPowerOf(y, b));
        const x = y * b ** n;
        return Q('Evaluate', `${logH(b, x)} − ${logH(b, y)}`, [String(n)], { numeric: n, truth: (Math.log(x) - Math.log(y)) / Math.log(b) });
      }
    }
  } },

  { id: 'fact', name: 'Factorising quadratics', group: 'Algebra & beyond', gen() {
    // factor (ax + p) as typed text
    const f = (a, p) => `(${a === 1 ? '' : a}x${p < 0 ? '-' : '+'}${Math.abs(p)})`;
    const both = (u, v) => [u + v, v + u]; // either order of brackets
    let terms, answers;
    const t = rnd(0, 3);
    if (t <= 1) { // x² + bx + c
      let p, q; do { p = nonZero(-9, 9); q = nonZero(-9, 9); } while (p === q || p === -q);
      terms = [[1, 2], [p + q, 1], [p * q, 0]];
      answers = both(f(1, p), f(1, q));
    } else if (t === 2) { // difference of two squares
      let k, a; do { k = pick([1, 1, 2, 3]); a = rnd(1, 12); } while (gcd(k, a) !== 1);
      terms = [[k * k, 2], [-a * a, 0]];
      answers = both(f(k, a), f(k, -a));
    } else { // ax² + bx + c with a > 1
      let a, p, q; do { a = pick([2, 3, 5]); p = nonZero(-9, 9); q = nonZero(-9, 9); } while (gcd(a, p) !== 1);
      terms = [[a, 2], [a * q + p, 1], [p * q, 0]];
      answers = both(f(a, p), f(1, q));
    }
    terms = terms.filter(([c]) => c !== 0);
    return Q('Factorise', polyHtml(terms), answers, { truth: polyFn(terms) });
  } },

  { id: 'diff', name: 'Differentiation', group: 'Algebra & beyond', gen() {
    // pick 2–3 distinct powers, at least one ≥ 2
    let powers;
    do { powers = [...new Set([rnd(0, 5), rnd(0, 5), rnd(0, 5)])].slice(0, rnd(2, 3)); } while (Math.max(...powers) < 2);
    powers.sort((a, b) => b - a);
    const terms = powers.map((n, i) => [i === 0 && Math.random() < 0.75 ? rnd(1, 9) : nonZero(-9, 9), n]);
    const deriv = terms.filter(([, n]) => n > 0).map(([c, n]) => [c * n, n - 1]);
    const src = polyFn(terms);
    if (Math.random() < 0.3) { // gradient at a point
      const k = rnd(-3, 3), v = polyFn(deriv)(k);
      return Q(`Gradient at x = ${minus(k)}`, `y = ${polyHtml(terms)}`, [String(v)], { numeric: v, truth: v, src });
    }
    return Q('Find dy/dx', `y = ${polyHtml(terms)}`, polyAnswers(deriv), { truth: polyFn(deriv), src });
  } },
];

export const TOPIC_BY_ID = Object.fromEntries(TOPICS.map(t => [t.id, t]));

// ---------- answer checking ----------
// Normalise what was typed: strip spaces, unify minus and times signs.
export const norm = s => s.replace(/\s+/g, '').replace(/[−–]/g, '-').replace(/×/g, '*').toLowerCase();

export function prepare(q) {
  q.accepted = new Set(q.answers.map(norm));
  return q;
}

export function isCorrect(q, typed) {
  const t = norm(typed);
  if (q.accepted.has(t)) return true;
  // Numeric answers: accept any equal plain decimal (e.g. 36.50 for 36.5)
  if (q.numeric !== undefined && /^-?\d+(\.\d+)?$/.test(t)) return Math.abs(parseFloat(t) - q.numeric) < 1e-9;
  return false;
}
