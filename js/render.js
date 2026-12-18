// render.js — turns what you've typed on the keypad into nicely formatted maths.
//   "6√2"      → 6 with a proper root sign over the 2
//   "x^-3"     → x with a raised −3
//   "3.4*10^4" → 3.4 × 10⁴
// While you are mid-way through (e.g. just typed ^), a faint box shows where
// the next character will go, and the power you're typing in is highlighted,
// so you can see you're "inside" it. Typing + − × / brings you back down.

const esc = c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] || c);
const PLACEHOLDER = '<span class="ph">▫</span>';

export function formatInput(s) {
  let i = 0;

  // Reads one "argument" for ^ or √: a bracketed group, or a run of digits/x.
  function arg(allowMinus, isPower) {
    let out = '';
    if (allowMinus && s[i] === '-') { out += '−'; i++; }
    if (s[i] === '(') {
      let depth = 0, j = i;
      for (; j < s.length; j++) {
        if (s[j] === '(') depth++;
        if (s[j] === ')' && --depth === 0) break;
      }
      const inner = s.slice(i + 1, j);
      const closed = j < s.length;
      i = closed ? j + 1 : s.length;
      // a finished power like ^(5/2) displays as a clean 5/2; an open one keeps its "("
      if (isPower && closed) return out + formatInput(inner);
      return out + '(' + formatInput(inner) + (closed ? ')' : '');
    }
    const m = /^[0-9.x]+/.exec(s.slice(i));
    if (m) { i += m[0].length; return out + m[0]; }
    return out + PLACEHOLDER;
  }

  const live = (sep = '') => (i >= s.length && s.slice(-1) !== ')' ? (sep ? ' live' : ' class="live"') : '');
  let html = '';
  while (i < s.length) {
    const c = s[i];
    // "live" = still being typed: the next key goes into this power / root
    if (c === '^') { i++; const a = arg(true, true); html += `<sup${live()}>${a}</sup>`; }
    else if (c === '√') { i++; const a = arg(false); html += `<span class="rt">√<span class="rad${live(' ')}">${a}</span></span>`; }
    else if (c === '-') { html += '−'; i++; }
    else if (c === '*') { html += '×'; i++; }
    else { html += esc(c); i++; }
  }
  return html;
}
