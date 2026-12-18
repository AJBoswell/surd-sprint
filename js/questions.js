// questions.js — every topic's question generator, plus answer checking.
//
// Each topic has gen(level), where level is 0 = Easy, 1 = Standard, 2 = Hard.
// A generator returns a question object:
//   label    short instruction shown above the question ("Simplify", ...)
//   html     the question itself, as HTML
//   answers  every accepted answer, written the way the keypad types it
//            ( - for minus, * for ×, ^ for powers, √ for root )
//   numeric  (optional) a number: any decimal equal to it is also accepted
//   truth    the true value (a number, or a function of x for algebra),
//            used only by the automated tests to check the generator
//   positiveOnly  (tests only) check algebra answers at positive x only
//
// Design principle: build questions BACKWARDS from a clean answer
// (e.g. pick a and b, then ask for √(a²b)), so every answer is tidy.

export const LEVELS = ['Easy', 'Standard', 'Hard'];

// ---------- small helpers ----------
export const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const nonZero = (a, b) => { let n; do n = rnd(a, b); while (n === 0); return n; };
const isSquare = n => Number.isInteger(Math.sqrt(n));
const co = c => (c === 1 ? '' : String(c)); // coefficient, hiding a 1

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

// √N = s√r with r square-free
function simplifyRoot(N) {
  let s = 1, r = N;
  for (let k = 2; k * k <= r; k++) while (r % (k * k) === 0) { r /= k * k; s *= k; }
  return [s, r];
}

// Join signed terms in EVERY order, so "11+4√7" and "4√7+11" are both accepted.
// terms: [{ neg: boolean, body: 'text' }] or [{ neg, bodies: ['form 1', 'form 2'] }]
function permutations(arr) {
  if (arr.length <= 1) return [arr];
  return arr.flatMap((x, i) => permutations([...arr.slice(0, i), ...arr.slice(i + 1)]).map(p => [x, ...p]));
}
function joinAllOrders(terms) {
  // expand terms that have several accepted forms (e.g. x^-2 or 1/x^2)
  let combos = [[]];
  for (const t of terms) {
    const forms = t.bodies || [t.body];
    combos = combos.flatMap(c => forms.map(b => [...c, { neg: t.neg, body: b }]));
  }
  return combos.flatMap(c => permutations(c).map(p =>
    p.map((t, i) => (t.neg ? '-' : i === 0 ? '' : '+') + t.body).join('')));
}

// Polynomial terms [[coef, power], ...] → typed body / display HTML
function termBody(c, n) {
  const a = Math.abs(c);
  if (n === 0) return String(a);
  return n === 1 ? `${co(a)}x` : `${co(a)}x^${n}`;
}
function polyHtml(terms) {
  return terms.map(([c, n], i) => {
    const a = Math.abs(c);
    const body = n === 0 ? String(a) : n === 1 ? `${co(a)}x` : `${co(a)}x${sup(n)}`;
    if (i === 0) return (c < 0 ? '−' : '') + body;
    return (c < 0 ? ' − ' : ' + ') + body;
  }).join('');
}
const polyAnswers = terms => joinAllOrders(terms.map(([c, n]) => ({ neg: c < 0, body: termBody(c, n) })));
const polyFn = terms => x => terms.reduce((s, [c, n]) => s + c * x ** n, 0);
// a surd term k√r as typed text (no sign)
const surdBody = (k, r) => (r === 1 ? String(Math.abs(k)) : `${co(Math.abs(k))}√${r}`);

const Q = (label, html, answers, extra = {}) => ({ label, html, answers, ...extra });

// ---------- the topics ----------
// about: what each level asks, shown on the home screen.
export const TOPICS = [
  // ----- Arithmetic (Standard = Zetamac's default ranges) -----
  { id: 'add', name: 'Addition', group: 'Arithmetic',
    about: ['2–50 + 2–50', '2–100 + 2–100', '3-digit + 2–3-digit'],
    gen(L) {
      const [lo, hi, lo2, hi2] = [[2, 50, 2, 50], [2, 100, 2, 100], [100, 999, 10, 999]][L];
      const a = rnd(lo, hi), b = rnd(lo2, hi2);
      const html = Math.random() < 0.5 ? `${a} + ${b}` : `${b} + ${a}`;
      return Q('', html, [String(a + b)], { numeric: a + b, truth: a + b });
    } },
  { id: 'sub', name: 'Subtraction', group: 'Arithmetic',
    about: ['Reverse of easy addition', 'Reverse of 2–100 addition', 'Up to 4-digit minus 3-digit'],
    gen(L) {
      const [lo, hi, lo2, hi2] = [[2, 50, 2, 50], [2, 100, 2, 100], [100, 999, 10, 999]][L];
      const a = rnd(lo, hi), b = rnd(lo2, hi2);
      return Q('', `${a + b} − ${a}`, [String(b)], { numeric: b, truth: b });
    } },
  { id: 'mul', name: 'Multiplication', group: 'Arithmetic',
    about: ['Times tables to 10 × 12', '2–12 × 2–100', '2-digit × 2-digit'],
    gen(L) {
      const [lo, hi, lo2, hi2] = [[2, 10, 2, 12], [2, 12, 2, 100], [11, 30, 11, 99]][L];
      const a = rnd(lo, hi), b = rnd(lo2, hi2);
      const html = Math.random() < 0.5 ? `${a} × ${b}` : `${b} × ${a}`;
      return Q('', html, [String(a * b)], { numeric: a * b, truth: a * b });
    } },
  { id: 'div', name: 'Division', group: 'Arithmetic',
    about: ['Reverse of times tables', 'Reverse of 2–12 × 2–100', 'Dividing by 11–30'],
    gen(L) {
      const [lo, hi, lo2, hi2] = [[2, 10, 2, 12], [2, 12, 2, 100], [11, 30, 11, 99]][L];
      const a = rnd(lo, hi), b = rnd(lo2, hi2);
      return Q('', `${a * b} ÷ ${a}`, [String(b)], { numeric: b, truth: b });
    } },

  // ----- Number -----
  { id: 'pow', name: 'Powers & roots', group: 'Number',
    about: ['Squares to 15², cubes to 5³', 'Squares 11–25, cubes to 12³, 2ⁿ', 'Squares 21–40, cubes to 15³, 3ⁿ'],
    gen(L) {
      let n, html, v;
      const kind = L === 0 ? rnd(0, 3) : L === 1 ? rnd(0, 4) : rnd(0, 5);
      const R = [
        { sq: [2, 15], cu: [2, 5], two: [2, 8] },
        { sq: [11, 25], cu: [2, 12], cr: [2, 10], two: [5, 12] },
        { sq: [21, 40], cu: [6, 15], cr: [6, 15], two: [10, 16] },
      ][L];
      const order = L === 0 ? ['sq', 'cu', 'rt', 'two'] : L === 1 ? ['sq', 'cu', 'rt', 'cr', 'two'] : ['sq', 'cu', 'rt', 'cr', 'two', 'three'];
      switch (order[kind]) {
        case 'sq': n = rnd(...R.sq); html = `${n}${sup(2)}`; v = n * n; break;
        case 'cu': n = rnd(...R.cu); html = `${n}${sup(3)}`; v = n ** 3; break;
        case 'rt': n = rnd(...R.sq); html = sqrtH(n * n); v = n; break;
        case 'cr': n = rnd(...R.cr); html = cbrtH(n ** 3); v = n; break;
        case 'two': n = rnd(...R.two); html = `2${sup(n)}`; v = 2 ** n; break;
        default: n = rnd(4, 8); html = `3${sup(n)}`; v = 3 ** n;
      }
      return Q('', html, [String(v)], { numeric: v, truth: v });
    } },

  { id: 'frac', name: 'Fractions', group: 'Number',
    about: ['Denominators to 6; + − ×', 'Denominators to 12; + − × ÷', 'Denominators to 20, improper fractions'],
    gen(L) {
      for (;;) {
        let a, b, c, d;
        if (L === 2) {
          b = rnd(3, 20); d = rnd(3, 20); a = rnd(1, 2 * b); c = rnd(1, 2 * d);
          if (gcd(a, b) !== 1 || gcd(c, d) !== 1) continue;
        } else {
          const top = L === 0 ? 6 : 12;
          b = rnd(2, top); d = rnd(2, top); a = rnd(1, b - 1); c = rnd(1, d - 1);
        }
        const op = pick(L === 0 ? ['+', '−', '×'] : ['+', '−', '×', '÷']);
        let n, m;
        if (op === '+') { n = a * d + c * b; m = b * d; }
        if (op === '−') { n = a * d - c * b; m = b * d; }
        if (op === '×') { n = a * c; m = b * d; }
        if (op === '÷') { n = a * d; m = b * c; }
        if (n === 0) continue;
        return Q('Lowest terms', `${fracH(a, b)} ${op} ${fracH(c, d)}`, [fracStr(n, m)], { truth: n / m });
      }
    } },

  { id: 'pct', name: 'Percentages', group: 'Number',
    about: ['Friendly percentages of amounts', 'Increase/decrease, % of, reverse', 'Awkward %, % change, reverse decrease, repeated change'],
    gen(L) {
      let label = '', html, v;
      if (L === 0) {
        switch (rnd(0, 2)) {
          case 0: { const p = pick([5, 10, 20, 25, 50, 75]), N = rnd(1, 20) * 20; html = `${p}% of ${N}`; v = N * p / 100; break; }
          case 1: {
            const p = pick([10, 20, 25, 50]), N = rnd(1, 20) * 20, up = Math.random() < 0.5;
            html = `${up ? 'Increase' : 'Decrease'} ${N} by ${p}%`; v = N * (100 + (up ? p : -p)) / 100; break;
          }
          default: {
            const y = pick([20, 25, 50, 200]), k = rnd(1, 9) * 10, x = y * k / 100;
            if (!Number.isInteger(x)) return this.gen(L);
            label = 'Answer as a percentage'; html = `${x} as a % of ${y}`; v = k;
          }
        }
      } else if (L === 1) {
        const p = pick([5, 10, 15, 20, 25, 30, 35, 40, 45, 60, 65, 75, 80, 85, 90]);
        const N = rnd(2, 40) * 10;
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
      } else {
        const odd = [2.5, 3, 7, 12, 17.5, 35, 65, 115, 150];
        switch (rnd(0, 4)) {
          case 0: { const p = pick(odd), N = rnd(2, 60) * 10; html = `${p}% of ${N}`; v = N * p / 100; break; }
          case 1: {
            const p = pick([2.5, 3, 7, 12, 17.5]), N = rnd(2, 60) * 10, up = Math.random() < 0.5;
            html = `${up ? 'Increase' : 'Decrease'} ${N} by ${p}%`; v = N * (100 + (up ? p : -p)) / 100; break;
          }
          case 2: {
            const O = rnd(2, 20) * 20, k = rnd(1, 12) * 5, up = Math.random() < 0.5;
            if (!up && k >= 100) return this.gen(L);
            label = `Percentage ${up ? 'increase' : 'decrease'}`;
            html = `${O} → ${O * (100 + (up ? k : -k)) / 100}`; v = k; break;
          }
          case 3: {
            const p = pick([5, 10, 15, 20, 25, 30, 40]), O = rnd(2, 30) * 20, up = Math.random() < 0.5;
            label = 'Find the original value'; html = `After a ${p}% ${up ? 'increase' : 'decrease'}: ${O * (100 + (up ? p : -p)) / 100}`; v = O; break;
          }
          default: {
            const N = rnd(1, 9) * 100, p = pick([10, 20, 50]), q = pick([10, 20, 50]);
            const s1 = Math.random() < 0.5 ? 1 : -1, s2 = Math.random() < 0.5 ? 1 : -1;
            const word = s => (s > 0 ? 'increase' : 'decrease');
            label = 'Repeated percentage change';
            html = `${N}: ${word(s1)} ${p}%, then ${word(s2)} ${q}%`;
            v = N * (100 + s1 * p) * (100 + s2 * q) / 10000;
          }
        }
      }
      return Q(label, html, [tidy(v)], { numeric: v, truth: v });
    } },

  { id: 'ind', name: 'Indices', group: 'Number',
    about: ['Index laws without coefficients, b⁻¹', 'Fractional/negative powers, laws with coefficients', 'Fraction bases, negative results, fractional powers of x'],
    gen(L) {
      if (L === 0) {
        switch (rnd(0, 3)) {
          case 0: { const a = rnd(2, 9), b = rnd(2, 9); return Q('Simplify', `x${sup(a)} × x${sup(b)}`, [`x^${a + b}`], { truth: x => x ** (a + b) }); }
          case 1: { const a = rnd(4, 12), b = rnd(2, a - 2); return Q('Simplify', `x${sup(a)} ÷ x${sup(b)}`, [`x^${a - b}`], { truth: x => x ** (a - b) }); }
          case 2: { const a = rnd(2, 6), n = rnd(2, 4); return Q('Simplify', `(x${sup(a)})${sup(n)}`, [`x^${a * n}`], { truth: x => x ** (a * n) }); }
          default:
            if (Math.random() < 0.5) { const b = rnd(2, 10); return Q('Evaluate', `${b}${sup(-1)}`, [`1/${b}`], { truth: 1 / b }); }
            { const b = rnd(2, 12); return Q('Evaluate', `${b * b}${sup('1/2')}`, [String(b)], { numeric: b, truth: Math.sqrt(b * b) }); }
        }
      }
      if (L === 1) {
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
            return Q('Simplify', `${co(c1)}x${sup(a)} × ${co(c2)}x${sup(b)}`,
              [`${co(c1 * c2)}x^${a + b}`], { truth: x => c1 * c2 * x ** (a + b) });
          }
          case 3: { // 12x^9 ÷ 4x^3 = 3x^6
            const a = rnd(4, 12), b = rnd(2, a - 2), c2 = rnd(1, 4), k = rnd(1, 5), c1 = c2 * k;
            return Q('Simplify', `${co(c1)}x${sup(a)} ÷ ${co(c2)}x${sup(b)}`,
              [`${co(k)}x^${a - b}`], { truth: x => k * x ** (a - b) });
          }
          default: { // (2x^3)^2 = 4x^6
            const c = rnd(1, 3), a = rnd(2, 5), n = rnd(2, 3);
            const cn = c ** n;
            return Q('Simplify', `(${co(c)}x${sup(a)})${sup(n)}`, [`${co(cn)}x^${a * n}`],
              { truth: x => cn * x ** (a * n) });
          }
        }
      }
      // ---- Hard ----
      switch (rnd(0, 4)) {
        case 0: { // 32^(3/5) = 8, 81^(-3/4) = 1/27
          let b, n, m;
          do { b = rnd(2, 5); n = rnd(2, 5); m = rnd(1, 4); } while (gcd(m, n) !== 1 || m === n || b ** n > 3125 || b ** m > 625 || (n <= 3 && b <= 3));
          const neg = Math.random() < 0.5, a = b ** n;
          return Q('Evaluate', `${a}${sup(`${neg ? '-' : ''}${m}/${n}`)}`,
            [neg ? `1/${b ** m}` : String(b ** m)], { truth: a ** ((neg ? -m : m) / n) });
        }
        case 1: { // (8/27)^(-2/3) = 9/4
          let p, q, n, m;
          do { p = rnd(2, 5); q = rnd(2, 5); n = pick([2, 3]); m = pick([1, 2]); } while (p === q || gcd(p, q) !== 1 || gcd(m, n) !== 1 || p ** n > 125 || q ** n > 125);
          return Q('Evaluate', `(${fracH(p ** n, q ** n)})${sup(`-${m}/${n}`)}`, [fracStr(q ** m, p ** m)],
            { truth: (p ** n / q ** n) ** (-m / n) });
        }
        case 2: { // 6x^3 ÷ 2x^7 = 3x^-4
          const a = rnd(2, 6), b = rnd(a + 2, a + 8), c2 = rnd(1, 4), k = rnd(1, 5), c1 = c2 * k, e = a - b;
          return Q('Simplify', `${co(c1)}x${sup(a)} ÷ ${co(c2)}x${sup(b)}`,
            [`${co(k)}x^${e}`, `${k}/x^${-e}`], { truth: x => k * x ** e });
        }
        case 3: { // (9x^4)^(1/2) = 3x^2, (8x^6)^(2/3) = 4x^4
          const n = pick([2, 3]), m = n === 2 ? pick([1, 3]) : pick([1, 2]);
          const s = n === 2 ? rnd(2, 4) : rnd(2, 3), t = rnd(1, 4), c = s ** n, a = n * t;
          return Q('Simplify', `(${c}x${sup(a)})${sup(`${m}/${n}`)}`, [termBody(s ** m, t * m)],
            { truth: x => (c * x ** a) ** (m / n), positiveOnly: true });
        }
        default: { // x^(3/2) × x^(1/2) = x^2,  x^(1/3) ÷ x^(5/3) = x^(-4/3)
          for (;;) {
            const q = pick([2, 3]), p = rnd(1, 7), r = rnd(1, 7), times = Math.random() < 0.5;
            if (gcd(p, q) !== 1 || gcd(r, q) !== 1) continue;
            const num = times ? p + r : p - r;
            if (num === 0) continue;
            const g = gcd(num, q), en = num / g, ed = q / g;
            let answers;
            if (ed === 1) answers = en === 1 ? ['x'] : en > 0 ? [`x^${en}`] : [`x^${en}`, `1/x${en === -1 ? '' : '^' + -en}`];
            else answers = en > 0 ? [`x^(${en}/${ed})`] : [`x^(${en}/${ed})`, `1/x^(${-en}/${ed})`];
            return Q('Simplify', `x${sup(`${p}/${q}`)} ${times ? '×' : '÷'} x${sup(`${r}/${q}`)}`, answers,
              { truth: x => (times ? x ** (p / q) * x ** (r / q) : x ** (p / q) / x ** (r / q)), positiveOnly: true });
          }
        }
      }
    } },

  { id: 'sf', name: 'Standard form', group: 'Number',
    about: ['Large numbers; simple ×', 'Small & large numbers; × and ÷', 'Non-standard → standard, + and −, decimal ×'],
    gen(L) {
      const sfH = (m, k) => `${m} × 10${sup(k)}`;
      const nz = () => { let k; do k = rnd(-5, 8); while (k === 0); return k; };
      const toSF = (lens, ks) => { // write 34000 in standard form
        const len = rnd(...lens);
        let d = String(rnd(1, 9));
        if (len >= 2) { if (len === 3) d += rnd(0, 9); d += rnd(1, 9); }
        const k = pick(ks);
        const m = d.length > 1 ? `${d[0]}.${d.slice(1)}` : d;
        let ord;
        if (k < 0) ord = '0.' + '0'.repeat(-k - 1) + d;
        else if (k >= d.length - 1) ord = d + '0'.repeat(k - (d.length - 1));
        else ord = d.slice(0, k + 1) + '.' + d.slice(k + 1);
        const shown = ord.includes('.') ? ord : ord.replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009');
        return Q('Write in standard form', shown, [`${m}*10^${k}`], { truth: Number(ord) });
      };
      if (L === 0) {
        if (Math.random() < 0.6) return toSF([1, 2], [2, 3, 4, 5, 6]);
        let a, b; do { a = rnd(1, 9); b = rnd(2, 9); } while (a * b >= 10);
        const p = rnd(1, 6), q = rnd(1, 6);
        return Q('Standard form', `(${sfH(a, p)}) × (${sfH(b, q)})`, [`${a * b}*10^${p + q}`], { truth: a * b * 10 ** (p + q) });
      }
      if (L === 1) {
        switch (rnd(0, 2)) {
          case 0: return toSF([1, 3], [-6, -5, -4, -3, -2, -1, 2, 3, 4, 5, 6, 7, 8]);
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
      }
      // ---- Hard ----
      switch (rnd(0, 2)) {
        case 0: { // 34 × 10^5 = 3.4 × 10^6,  0.34 × 10^7 = 3.4 × 10^6
          for (;;) {
            const m10 = rnd(11, 99), k = nz(), big = Math.random() < 0.5, shownK = big ? k - 1 : k + 1;
            if (shownK === 0) continue;
            const shownM = big ? String(m10) : tidy(m10 / 100);
            return Q('Write in standard form', sfH(shownM, shownK), [`${tidy(m10 / 10)}*10^${k}`], { truth: Number(shownM) * 10 ** shownK });
          }
        }
        case 1: { // 3 × 10^4 + 5 × 10^3 = 3.5 × 10^4
          for (;;) {
            const A = rnd(1, 9), B = rnd(1, 9), p = nz(), plus = Math.random() < 0.5;
            if (p === 1 || (!plus && A < 2)) continue;
            const mant = tidy((10 * A + (plus ? B : -B)) / 10);
            const t1 = sfH(A, p), t2 = sfH(B, p - 1);
            const html = plus ? (Math.random() < 0.5 ? `${t1} + ${t2}` : `${t2} + ${t1}`) : `${t1} − ${t2}`;
            return Q('Standard form', html, [`${mant}*10^${p}`], { truth: A * 10 ** p + (plus ? 1 : -1) * B * 10 ** (p - 1) });
          }
        }
        default: { // (2.5 × 10^3) × (6 × 10^4) = 1.5 × 10^8
          for (;;) {
            const a10 = rnd(11, 99), b = rnd(2, 9), p = nz(), q = nz(), P = a10 * b;
            if (a10 % 10 === 0) continue;
            const m = P < 100 ? tidy(P / 10) : tidy(P / 100), e = P < 100 ? p + q : p + q + 1;
            if (e === 0) continue;
            return Q('Standard form', `(${sfH(tidy(a10 / 10), p)}) × (${sfH(b, q)})`, [`${m}*10^${e}`], { truth: (a10 / 10) * b * 10 ** (p + q) });
          }
        }
      }
    } },

  // ----- Algebra & beyond -----
  { id: 'surd', name: 'Surds', group: 'Algebra & beyond',
    about: ['Simplify small roots, collect like surds', 'Simplify, multiply, rationalise, expand', 'Rationalise a ± √b, expand two brackets, three-term sums'],
    gen(L) {
      const SF = [2, 3, 5, 6, 7, 10, 11];
      const surdTerm = (k, b) => (k === 1 ? `√${b}` : k === -1 ? `-√${b}` : `${k}√${b}`);
      const termsToAnswers = list => joinAllOrders(list.filter(t => t.c !== 0).map(t => ({ neg: t.c < 0, body: surdBody(t.c, t.r) })));
      if (L === 0) {
        switch (rnd(0, 3)) {
          case 0: { let a, b; do { b = pick([2, 3, 5]); a = rnd(2, 4); } while (a * a * b > 80); return Q('Simplify', sqrtH(a * a * b), [`${a}√${b}`], { truth: Math.sqrt(a * a * b) }); }
          case 1: { // √2 × √8 = 4
            for (;;) {
              const k = rnd(2, 10), N = k * k, divs = [];
              for (let m = 2; m < N; m++) if (N % m === 0 && !isSquare(m) && m < N / m) divs.push(m);
              if (!divs.length) continue;
              const m = pick(divs);
              return Q('Simplify', `${sqrtH(m)} × ${sqrtH(N / m)}`, [String(k)], { numeric: k, truth: Math.sqrt(m) * Math.sqrt(N / m) });
            }
          }
          case 2: { // 3√2 + 5√2 = 8√2
            let a, c, plus; do { a = rnd(1, 9); c = rnd(1, 9); plus = Math.random() < 0.5; } while (!plus && a === c);
            const b = pick([2, 3, 5, 7]), k = plus ? a + c : a - c;
            return Q('Simplify', `${co(a)}${sqrtH(b)} ${plus ? '+' : '−'} ${co(c)}${sqrtH(b)}`, [surdTerm(k, b)], { truth: (a + (plus ? c : -c)) * Math.sqrt(b) });
          }
          default: { // 6/√3 = 2√3
            const b = pick([2, 3, 5]), k = Math.random() < 0.25 ? 1 : b * rnd(1, 4);
            const ans = k === 1 ? [`√${b}/${b}`, `(√${b})/${b}`] : [surdTerm(k / b, b)];
            return Q('Rationalise the denominator', fracH(k, sqrtH(b)), ans, { truth: k / Math.sqrt(b) });
          }
        }
      }
      if (L === 1) {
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
      }
      // ---- Hard ----
      switch (rnd(0, 3)) {
        case 0: { // 2/(3 + √7) = 3 − √7
          for (;;) {
            const a = rnd(1, 5), b = rnd(2, 30), s = Math.random() < 0.5 ? 1 : -1;
            if (isSquare(b) || simplifyRoot(b)[0] !== 1) continue;
            const d = a * a - b;
            if (d === 0 || Math.abs(d) > 6) continue;
            const k = Math.abs(d) * rnd(1, 3), f = k / d; // k/(a + s√b) = f·(a − s√b)
            const answers = termsToAnswers([{ c: f * a, r: 1 }, { c: -f * s, r: b }]);
            return Q('Rationalise the denominator', fracH(k, `${a} ${s > 0 ? '+' : '−'} ${sqrtH(b)}`), answers,
              { truth: k / (a + s * Math.sqrt(b)) });
          }
        }
        case 1: { // (2 + √3)(5 − √3) = 7 + 3√3
          for (;;) {
            const a = rnd(1, 6), c = rnd(1, 6), b = pick(SF), s1 = pick([1, -1]), s2 = pick([1, -1]);
            const k0 = a * c + s1 * s2 * b, k1 = a * s2 + c * s1;
            if (k1 === 0) continue;
            const sg = s => (s > 0 ? '+' : '−');
            return Q('Expand and simplify', `(${a} ${sg(s1)} ${sqrtH(b)})(${c} ${sg(s2)} ${sqrtH(b)})`,
              termsToAnswers([{ c: k0, r: 1 }, { c: k1, r: b }]), { truth: (a + s1 * Math.sqrt(b)) * (c + s2 * Math.sqrt(b)) });
          }
        }
        case 2: { // (√2 + √6)² = 8 + 4√3
          let a, b; do { a = pick(SF); b = pick(SF); } while (a >= b);
          const s = pick([1, -1]), [k, r] = simplifyRoot(a * b);
          return Q('Expand and simplify', `(${sqrtH(a)} ${s > 0 ? '+' : '−'} ${sqrtH(b)})${sup(2)}`,
            termsToAnswers([{ c: a + b, r: 1 }, { c: 2 * s * k, r }]), { truth: (Math.sqrt(a) + s * Math.sqrt(b)) ** 2 });
        }
        default: { // √8 + √50 − √18 = 4√2
          for (;;) {
            const b = pick([2, 3, 5, 6, 7]), as = [rnd(1, 6), rnd(1, 6), rnd(1, 6)], sg = [1, pick([1, -1]), pick([1, -1])];
            if (new Set(as).size < 3) continue;
            const k = as.reduce((t, a, i) => t + sg[i] * a, 0);
            if (k === 0) continue;
            const html = as.map((a, i) => (i ? (sg[i] > 0 ? ' + ' : ' − ') : '') + sqrtH(a * a * b)).join('');
            return Q('Simplify', html, [surdTerm(k, b)], { truth: as.reduce((t, a, i) => t + sg[i] * Math.sqrt(a * a * b), 0) });
          }
        }
      }
    } },

  { id: 'trig', name: 'Exact trig values', group: 'Algebra & beyond',
    about: ['sin, cos, tan of 0°–90°', 'sin, cos, tan of 0°–360°', 'Radians, negative & >360° angles, sec/cosec/cot'],
    gen(L) {
      // Exact values by reference angle; rationalised and unrationalised forms both accepted.
      const SIN = { 0: ['0'], 30: ['1/2'], 45: ['√2/2', '1/√2'], 60: ['√3/2'], 90: ['1'] };
      const TAN = { 0: ['0'], 30: ['√3/3', '1/√3'], 45: ['1'], 60: ['√3'] };
      const RECIP = { '1/2': ['2'], '√2/2': ['√2'], '√3/2': ['2√3/3', '2/√3'], 1: ['1'], '√3/3': ['√3'], '√3': ['√3/3', '1/√3'] };
      const base = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330, 360];
      const angles = L === 0 ? [0, 30, 45, 60, 90] : L === 1 ? base : [...base, ...base.map(a => a - 360), ...base.map(a => a + 360)];
      const fns = L === 2 ? ['sin', 'cos', 'tan', 'sec', 'cosec', 'cot'] : ['sin', 'cos', 'tan'];
      for (;;) {
        const deg = pick(angles), fn = pick(fns);
        const th = ((deg % 360) + 360) % 360; // same angle in [0, 360)
        const r = th <= 90 ? th : th <= 180 ? 180 - th : th <= 270 ? th - 180 : 360 - th;
        const sinNeg = th > 180 && th < 360, cosNeg = th > 90 && th < 270;
        let vals, neg;
        if (fn === 'sin') { vals = SIN[r]; neg = sinNeg; }
        if (fn === 'cos') { vals = SIN[90 - r]; neg = cosNeg; }
        if (fn === 'tan') { if (r === 90) continue; vals = TAN[r]; neg = sinNeg !== cosNeg; }
        if (fn === 'cosec') { if (r === 0) continue; vals = RECIP[SIN[r][0]]; neg = sinNeg; }
        if (fn === 'sec') { if (r === 90) continue; vals = RECIP[SIN[90 - r][0]]; neg = cosNeg; }
        if (fn === 'cot') { if (r === 0) continue; vals = r === 90 ? ['0'] : RECIP[TAN[r][0]]; neg = sinNeg !== cosNeg; }
        const answers = vals[0] === '0' ? ['0'] : vals.map(v => (neg ? '-' : '') + v);
        const rad = deg * Math.PI / 180;
        const truth = { sin: Math.sin(rad), cos: Math.cos(rad), tan: Math.tan(rad), cosec: 1 / Math.sin(rad), sec: 1 / Math.cos(rad), cot: Math.cos(rad) / Math.sin(rad) }[fn];
        let angleHtml;
        if (L === 2 && Math.random() < 0.6) { // radians
          const g = gcd(deg, 180), p = deg / g, q = 180 / g, ap = Math.abs(p);
          const num = ap === 1 ? 'π' : `${ap}π`;
          angleHtml = (p < 0 ? '−' : '') + (q === 1 ? num : fracH(num, q));
        } else angleHtml = `${minus(deg)}°`;
        if (deg < 0) angleHtml = `(${angleHtml})`;
        return Q('Exact value', `${fn} ${angleHtml}`, answers, { truth });
      }
    } },

  { id: 'log', name: 'Logarithms', group: 'Algebra & beyond',
    about: ['log of exact powers; solve logₐx = n', 'Negative & fractional answers, log laws', 'Roots inside logs, change of base, ln and e'],
    gen(L) {
      const logH = (b, a) => `log<sub>${b}</sub> ${a}`;
      const isPowerOf = (x, b) => { while (x % b === 0 && x > 1) x /= b; return x === 1; };
      if (L === 0) {
        const b = pick([2, 3, 10]);
        let n; do n = rnd(1, 5); while (b ** n > 100000);
        if (Math.random() < 0.6) return Q('Evaluate', logH(b, b ** n), [String(n)], { numeric: n, truth: n });
        return Q('Find x', `${logH(b, '<i>x</i>')} = ${n}`, [String(b ** n)], { numeric: b ** n, truth: b ** n });
      }
      if (L === 1) {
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
      }
      // ---- Hard ----
      switch (rnd(0, 4)) {
        case 0: { // log_2 √8 = 3/2,  log_3 (1/∛9) = -2/3
          const b = pick([2, 3, 5]), cube = Math.random() < 0.4, d = cube ? 3 : 2;
          let k; do k = rnd(1, 5); while (k % d === 0 || b ** k > 243);
          const root = (cube ? cbrtH : sqrtH)(b ** k), recip = Math.random() < 0.4;
          return Q('Evaluate', logH(b, recip ? fracH(1, root) : root), [fracStr(recip ? -k : k, d)],
            { truth: (recip ? -1 : 1) * Math.log(b ** k) / d / Math.log(b) });
        }
        case 1: { // 2 log_3 6 − log_3 4 = 2
          const b = pick([2, 3, 5]), t = rnd(2, 5), n = pick([1, 2]);
          if (isPowerOf(t, b)) return this.gen(L);
          const x = b * t, y = b ** (2 - n) * t * t;
          return Q('Evaluate', `2${logH(b, x)} − ${logH(b, y)}`, [String(n)], { numeric: n, truth: (2 * Math.log(x) - Math.log(y)) / Math.log(b) });
        }
        case 2: { // log_2 5 × log_5 8 = 3
          const a = pick([2, 3]), n = rnd(2, a === 2 ? 6 : 4);
          let b; do b = rnd(5, 11); while (isPowerOf(b, a));
          return Q('Evaluate', `${logH(a, b)} × ${logH(b, a ** n)}`, [String(n)], { numeric: n, truth: (Math.log(b) / Math.log(a)) * (Math.log(a ** n) / Math.log(b)) });
        }
        case 3: { // log_x 64 = 3  →  x = 4
          let x, n; do { x = rnd(2, 6); n = rnd(2, 4); } while (x ** n > 1296);
          return Q('Find x', `${logH('<i>x</i>', x ** n)} = ${n}`, [String(x)], { numeric: x, truth: (x ** n) ** (1 / n) });
        }
        default: { // ln and e
          const k = nonZero(-3, 6), m = rnd(2, 20), e = '<i>e</i>';
          const opts = [
            [`ln ${e}${sup(k)}`, String(k), k],
            [`${e}${sup('ln ' + m)}`, String(m), Math.exp(Math.log(m))],
            [`ln ${sqrtH(e)}`, '1/2', Math.log(Math.sqrt(Math.E))],
            [`ln ${fracH(1, e + sup(Math.abs(k)))}`, String(-Math.abs(k)), -Math.abs(k)],
            [`ln ${fracH(1, sqrtH(e))}`, '-1/2', Math.log(1 / Math.sqrt(Math.E))],
          ];
          const [html, ans, truth] = pick(opts);
          return Q('Evaluate', html, [ans], { truth });
        }
      }
    } },

  { id: 'fact', name: 'Factorising quadratics', group: 'Algebra & beyond',
    about: ['x² + bx + c (small), x² − a², x² + bx', 'Including ax² + bx + c with a = 2, 3, 5', 'Both brackets non-monic, common factors first'],
    gen(L) {
      // factor (ax + p) as typed text
      const f = (a, p) => `(${co(a)}x${p < 0 ? '-' : '+'}${Math.abs(p)})`;
      const both = (u, v, k = '') => [k + u + v, k + v + u]; // either order of brackets
      let terms, answers;
      if (L === 0) {
        const t = rnd(0, 3);
        if (t <= 1) {
          let p, q; do { p = nonZero(-6, 6); q = nonZero(-6, 6); } while (p === q || p === -q);
          terms = [[1, 2], [p + q, 1], [p * q, 0]]; answers = both(f(1, p), f(1, q));
        } else if (t === 2) {
          const a = rnd(1, 10); terms = [[1, 2], [-a * a, 0]]; answers = both(f(1, a), f(1, -a));
        } else {
          const k = nonZero(-9, 9); terms = [[1, 2], [k, 1]]; answers = both('x', f(1, k));
        }
      } else if (L === 1) {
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
      } else {
        const t = rnd(0, 2);
        if (t === 0) { // (2x + 3)(3x − 5)
          let a, b, p, q;
          do { a = rnd(2, 5); b = rnd(2, 5); p = nonZero(-9, 9); q = nonZero(-9, 9); }
          while (gcd(a, p) !== 1 || gcd(b, q) !== 1 || (a === b && p === q) || a * q + b * p === 0);
          terms = [[a * b, 2], [a * q + b * p, 1], [p * q, 0]];
          answers = both(f(a, p), f(b, q));
        } else if (t === 1) { // 3(x + 2)(x − 4)
          let p, q; do { p = nonZero(-9, 9); q = nonZero(-9, 9); } while (p === q || p === -q);
          const k = rnd(2, 5);
          terms = [[k, 2], [k * (p + q), 1], [k * p * q, 0]];
          answers = both(f(1, p), f(1, q), String(k));
        } else if (Math.random() < 0.5) { // 2(x + 5)(x − 5)
          const k = rnd(2, 5), a = rnd(1, 10);
          terms = [[k, 2], [-k * a * a, 0]];
          answers = both(f(1, a), f(1, -a), String(k));
        } else { // (5x + 7)(5x − 7)
          let k, a; do { k = rnd(4, 7); a = rnd(1, 12); } while (gcd(k, a) !== 1);
          terms = [[k * k, 2], [-a * a, 0]];
          answers = both(f(k, a), f(k, -a));
        }
      }
      terms = terms.filter(([c]) => c !== 0);
      return Q('Factorise', polyHtml(terms), answers, { truth: polyFn(terms) });
    } },

  { id: 'diff', name: 'Differentiation', group: 'Algebra & beyond',
    about: ['Powers up to x³', 'Polynomials up to x⁵, gradient at a point', 'Negative & fractional powers'],
    gen(L) {
      if (L <= 1) {
        const maxP = L === 0 ? 3 : 5, maxC = L === 0 ? 5 : 9;
        // pick 2–3 distinct powers, at least one ≥ 2
        let powers;
        do { powers = [...new Set([rnd(0, maxP), rnd(0, maxP), rnd(0, maxP)])].slice(0, rnd(2, 3)); } while (Math.max(...powers) < 2);
        powers.sort((a, b) => b - a);
        const terms = powers.map((n, i) => [L === 0 || (i === 0 && Math.random() < 0.75) ? rnd(1, maxC) : nonZero(-maxC, maxC), n]);
        const deriv = terms.filter(([, n]) => n > 0).map(([c, n]) => [c * n, n - 1]);
        const src = polyFn(terms);
        if (Math.random() < (L === 0 ? 0.2 : 0.3)) { // gradient at a point
          const k = L === 0 ? rnd(1, 3) : rnd(-3, 3), v = polyFn(deriv)(k);
          return Q(`Gradient at x = ${minus(k)}`, `y = ${polyHtml(terms)}`, [String(v)], { numeric: v, truth: v, src });
        }
        return Q('Find dy/dx', `y = ${polyHtml(terms)}`, polyAnswers(deriv), { truth: polyFn(deriv), src });
      }
      // ---- Hard: powers written as fractions [num, den] ----
      const POW = [[4, 1], [3, 1], [2, 1], [-1, 1], [-2, 1], [-3, 1], [1, 2], [3, 2], [-1, 2], [5, 2]];
      const special = ([n, d]) => n < 0 || d === 2;
      let picks;
      do { picks = [pick(POW), pick(POW)]; } while (picks[0] === picks[1] || !picks.some(special));
      picks.sort((a, b) => b[0] / b[1] - a[0] / a[1]);
      const terms = picks.map(([n, d], i) => {
        let c = (i === 0 && Math.random() < 0.7) ? rnd(1, 9) : nonZero(-9, 9);
        if (d === 2 && c % 2) c *= 2; // keeps the derivative's coefficient a whole number
        return { c, n, d };
      });
      if (Math.random() < 0.5) terms.push({ c: nonZero(-9, 9), n: 0, d: 1 });
      // question display
      const showTerm = ({ c, n, d }, i) => {
        const a = Math.abs(c), sign = i === 0 ? (c < 0 ? '−' : '') : (c < 0 ? ' − ' : ' + ');
        if (n === 0) return sign + a;
        if (d === 1 && n < 0 && Math.random() < 0.5) return sign + fracH(a, n === -1 ? 'x' : `x${sup(-n)}`);
        if (d === 1 && n === 1) return sign + `${co(a)}x`;
        return sign + `${co(a)}x${sup(d === 1 ? n : `${n}/${d}`)}`;
      };
      const html = `y = ${terms.map(showTerm).join('')}`;
      // derivative: c·(n/d) x^((n−d)/d), each term with all accepted forms
      const dTerms = terms.filter(t => t.n !== 0).map(({ c, n, d }) => {
        const C = c * n / d, pn = n - d, g = gcd(pn, d) || 1, P = [pn / g, d / g];
        const a = Math.abs(C);
        let bodies;
        if (P[0] === 0) bodies = [String(a)];
        else if (P[1] === 1 && P[0] > 0) bodies = [termBody(a, P[0])];
        else if (P[1] === 1) bodies = [`${co(a)}x^${P[0]}`, `${a}/x${P[0] === -1 ? '' : '^' + -P[0]}`];
        else if (P[0] > 0) bodies = [`${co(a)}x^(${P[0]}/${P[1]})`, ...(P[0] === 1 && P[1] === 2 ? [`${co(a)}√x`] : [])];
        else bodies = [`${co(a)}x^(${P[0]}/${P[1]})`, `${a}/x^(${-P[0]}/${P[1]})`, ...(P[0] === -1 && P[1] === 2 ? [`${a}/√x`] : [])];
        return { neg: C < 0, bodies, C, p: P[0] / P[1] };
      });
      const src = x => terms.reduce((s, { c, n, d }) => s + c * x ** (n / d), 0);
      return Q('Find dy/dx', html, joinAllOrders(dTerms),
        { truth: x => dTerms.reduce((s, t) => s + t.C * x ** t.p, 0), src, positiveOnly: true });
    } },
];

export const TOPIC_BY_ID = Object.fromEntries(TOPICS.map(t => [t.id, t]));

// ---------- answer checking ----------
// Normalise what was typed: strip spaces, unify minus and times signs.
export const norm = s => s.replace(/\s+/g, '').replace(/[−–]/g, '-').replace(/×/g, '*').toLowerCase();

export function prepare(q) {
  q.accepted = new Set(q.answers.map(norm));
  // A fraction answer also accepts its exact decimal (0.5 for 1/2, -0.375 for -3/8),
  // but only when the decimal terminates: 1/3 still has to be typed as 1/3.
  if (q.numeric === undefined) {
    for (const a of q.answers) {
      const m = /^(-?)(\d+)\/(\d+)$/.exec(norm(a));
      if (!m) continue;
      const n = Number(m[2]), d = Number(m[3]);
      let rest = d / gcd(n, d);
      while (rest % 2 === 0) rest /= 2;
      while (rest % 5 === 0) rest /= 5;
      if (rest === 1) q.numeric = (m[1] ? -1 : 1) * n / d;
    }
  }
  return q;
}

export function isCorrect(q, typed) {
  const t = norm(typed);
  if (q.accepted.has(t)) return true;
  // Numeric answers: accept any equal plain decimal (e.g. 36.50 for 36.5)
  if (q.numeric !== undefined && /^-?(\d+(\.\d+)?|\.\d+)$/.test(t)) return Math.abs(parseFloat(t) - q.numeric) < 1e-9;
  return false;
}
