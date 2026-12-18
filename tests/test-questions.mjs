// Run with:  node tests/test-questions.mjs
// For every topic, generate thousands of questions and check that each accepted
// answer really equals the question's true value, by evaluating the answer
// string with an independent little parser below.
import { TOPICS, LEVELS, prepare, isCorrect, TOPIC_BY_ID } from '../js/questions.js';

// ---- tiny expression evaluator for typed answers (supports x, √, ^, implicit ×) ----
function evaluate(src, x) {
  const s = src.replace(/−/g, '-');
  let i = 0;
  const peek = () => s[i];
  const eat = c => { if (s[i] !== c) throw new Error(`expected ${c} at ${i} in ${src}`); i++; };
  const startsPrimary = c => c !== undefined && /[0-9.x√(]/.test(c);
  function expr() {
    let v = term();
    while (peek() === '+' || peek() === '-') v = s[i++] === '+' ? v + term() : v - term();
    return v;
  }
  function term() {
    let v = unary();
    for (;;) {
      if (peek() === '*') { i++; v *= unary(); }
      else if (peek() === '/') { i++; v /= unary(); }
      else if (startsPrimary(peek())) v *= unary(); // implicit multiplication
      else return v;
    }
  }
  function unary() { if (peek() === '-') { i++; return -unary(); } return power(); }
  function power() {
    const b = root();
    if (peek() === '^') { i++; return b ** unary(); }
    return b;
  }
  function root() { if (peek() === '√') { i++; return Math.sqrt(root()); } return primary(); }
  function primary() {
    if (peek() === '(') { i++; const v = expr(); eat(')'); return v; }
    if (peek() === 'x') { i++; return x; }
    const m = /^\d+(\.\d+)?/.exec(s.slice(i));
    if (!m) throw new Error(`bad token at ${i} in "${src}"`);
    i += m[0].length;
    return parseFloat(m[0]);
  }
  const v = expr();
  if (i !== s.length) throw new Error(`trailing input in "${src}"`);
  return v;
}

const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
let failures = 0;
const fail = (msg) => { if (failures++ < 25) console.log('FAIL', msg); };
const XS = [-2.5, -1, 0.5, 1.7, 3], XS_POS = [0.3, 0.5, 1.7, 3, 4.2];

for (const topic of TOPICS) for (let L = 0; L < 3; L++) {
  const seen = new Set();
  for (let n = 0; n < 4000; n++) {
    const q = prepare(topic.gen(L));
    const xs = q.positiveOnly ? XS_POS : XS;
    seen.add(q.html);
    if (/undefined|NaN/.test(q.html + q.label + q.answers.join())) fail(`${topic.id}: bad text ${q.html} → ${q.answers}`);
    for (const a of q.answers) {
      if (!isCorrect(q, a)) fail(`${topic.id}: own answer rejected ${a}`);
      for (let k = 1; k < a.length; k++) {
        const pre = a.slice(0, k);
        if (isCorrect(q, pre) && !q.answers.includes(pre)) { fail(`${topic.id}: "${pre}" accepted before finishing "${a}"`); break; }
      }
      try {
        if (typeof q.truth === 'function') {
          for (const x of xs) if (!close(evaluate(a, x), q.truth(x))) { fail(`${topic.id}: ${q.html} → ${a} wrong at x=${x}`); break; }
        } else if (!close(evaluate(a, 0), q.truth)) fail(`${topic.id}: ${q.html} → ${a} = ${evaluate(a, 0)}, expected ${q.truth}`);
        // Differentiation: compare with a numerical derivative of the original function
        if (q.src && typeof q.truth === 'function') {
          for (const x of xs) {
            const h = 1e-5, num = (q.src(x + h) - q.src(x - h)) / (2 * h);
            if (Math.abs(evaluate(a, x) - num) > 1e-4 * Math.max(1, Math.abs(num))) { fail(`diff: ${q.html} → ${a}`); break; }
          }
        }
      } catch (e) { fail(`${topic.id}: ${e.message}`); }
    }
  }
  console.log(`${topic.name.padEnd(24)} ${LEVELS[L].padEnd(9)} ok   (${seen.size} distinct)`);
}

// ---- strictness spot-checks: unsimplified forms must be rejected ----
const mk = (topic, html, answers, extra = {}) => prepare({ label: '', html, answers, ...extra, topic });
const strict = [
  [mk('surd', '√72', ['6√2']), ['√72', '3√8', '2√18'], ['6√2', ' 6 √ 2 ']],
  [mk('frac', '', ['3/4']), ['6/8', '0.7', '0.'], ['3/4', '0.75', '.75']],
  [mk('trig', '', ['-1/2']), ['0.5', '-0.'], ['-1/2', '-0.5', '-.5']],
  [mk('log', '', ['2/3']), ['0.67', '0.666', '.6'], ['2/3']],
  [mk('ind', '', ['1/8']), ['0.12', '1'], ['1/8', '0.125']],
  [mk('fact', '', ['(x+2)(x-3)', '(x-3)(x+2)']), ['x^2-x-6', '(x+2)(x−3) '.replace('−', '-') + 'x'], ['(x+2)(x−3)', '(x-3)(x+2)']],
  [mk('pct', '', ['36.5'], { numeric: 36.5 }), ['36.6', '365'], ['36.5', '36.50']],
  [mk('sf', '', ['3.4*10^4']), ['34*10^3', '0.34*10^5'], ['3.4×10^4']],
];
for (const [q, bad, good] of strict) {
  for (const b of bad) if (isCorrect(q, b)) fail(`strict: accepted "${b}" for ${q.answers[0]}`);
  for (const g of good) if (!isCorrect(q, g)) fail(`strict: rejected "${g}" for ${q.answers[0]}`);
}
console.log('Strictness spot-checks done');
if (!TOPIC_BY_ID.surd) fail('topic lookup');

console.log(failures ? `\n${failures} failure(s)` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
