// app.js — screens, the sprint itself, results and progress.
import { TOPICS, TOPIC_BY_ID, LEVELS, prepare, isCorrect } from './questions.js';
import { formatInput } from './render.js';
import { load, save, requestPersistence, validateImport, mixKey, sessionKey, levelOf } from './storage.js';
import { lineChart } from './charts.js';

const $ = sel => document.querySelector(sel);
let data = load();

// ---------------------------------------------------------------- screens
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  window.scrollTo(0, 0);
  if (id === 'home') renderHome();
  if (id === 'progress') renderProgress();
}

// ---------------------------------------------------------------- home / settings
const DURATIONS = [60, 120, 180, 300];
const GROUPS = [...new Set(TOPICS.map(t => t.group))];

function renderHome() {
  const { topics, duration, level } = data.settings;
  $('#levels').innerHTML = LEVELS.map((name, i) => `
    <label class="seg"><input type="radio" name="lvl" value="${i}" ${i === level ? 'checked' : ''}><span>${name}</span></label>`).join('');
  $('#topic-list').innerHTML = GROUPS.map(g => `
    <fieldset><legend>${g}</legend>
      ${TOPICS.filter(t => t.group === g).map(t => `
        <label class="chip"><input type="checkbox" value="${t.id}" ${topics.includes(t.id) ? 'checked' : ''}><span>${t.name}</span></label>`).join('')}
    </fieldset>`).join('');
  $('#durations').innerHTML = DURATIONS.map(d => `
    <label class="seg"><input type="radio" name="dur" value="${d}" ${d === duration ? 'checked' : ''}><span>${d < 120 ? d + ' s' : d / 60 + ' min'}</span></label>`).join('');
  updateBestLine();
}

function readSettings() {
  data.settings.topics = [...document.querySelectorAll('#topic-list input:checked')].map(i => i.value);
  data.settings.duration = Number(document.querySelector('input[name=dur]:checked')?.value || 120);
  data.settings.level = Number(document.querySelector('input[name=lvl]:checked')?.value ?? 1);
  save(data);
  updateBestLine();
}

function updateBestLine() {
  const { topics, duration, level } = data.settings;
  $('#start').disabled = topics.length === 0;
  const key = mixKey(topics, duration, level);
  const mine = data.sessions.filter(s => sessionKey(s) === key);
  // what this difficulty means for each chosen topic
  const chosen = TOPICS.filter(t => topics.includes(t.id));
  $('#level-about').innerHTML = chosen.length
    ? `<summary>What ${LEVELS[level]} means for your topics</summary><ul>${chosen.map(t => `<li><b>${t.name}:</b> ${t.about[level]}</li>`).join('')}</ul>`
    : '<summary>What each difficulty means</summary><p class="muted">Choose some topics first.</p>';
  $('#best-line').textContent = topics.length === 0 ? 'Choose at least one topic.'
    : mine.length ? `Best with these settings: ${Math.max(...mine.map(s => s.s))} (${mine.length} sprint${mine.length > 1 ? 's' : ''})`
    : 'No sprints yet with these settings.';
}

$('#topic-list').addEventListener('change', readSettings);
$('#durations').addEventListener('change', readSettings);
$('#levels').addEventListener('change', readSettings);
$('#all-topics').addEventListener('click', () => { document.querySelectorAll('#topic-list input').forEach(i => (i.checked = true)); readSettings(); });
$('#no-topics').addEventListener('click', () => { document.querySelectorAll('#topic-list input').forEach(i => (i.checked = false)); readSettings(); });

// ---------------------------------------------------------------- the keypad
const KEYS = [
  ['7', '7'], ['8', '8'], ['9', '9'], ['√', '√', 'op'], ['xʸ', '^', 'op'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['(', '(', 'op'], [')', ')', 'op'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['x', 'x', 'op'], ['/', '/', 'op'],
  ['−', '-', 'op'], ['0', '0'], ['.', '.', 'op'], ['+', '+', 'op'], ['×', '*', 'op'],
  ['Skip', 'SKIP', 'skip wide'], ['⌫', 'DEL', 'fn wider'],
];
$('#pad').innerHTML = KEYS.map(([label, val, cls = 'num']) =>
  `<button type="button" class="key ${cls}" data-k="${val}" aria-label="${val === '^' ? 'power' : val === 'DEL' ? 'delete' : label}">${label}</button>`).join('');

// pointerdown (not click) feels instant on a phone
$('#pad').addEventListener('pointerdown', e => {
  const b = e.target.closest('.key');
  if (!b) return;
  e.preventDefault();
  b.classList.add('pressed');
  setTimeout(() => b.classList.remove('pressed'), 90);
  press(b.dataset.k);
  // ⌫: a tap deletes one character; holding it for half a second clears the lot
  if (b.dataset.k === 'DEL') holdTimer = setTimeout(() => press('CLEAR'), 500);
});
let holdTimer;
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
  $('#pad').addEventListener(ev, () => clearTimeout(holdTimer));
}

// physical keyboard, for testing on a computer
const KEYMAP = { Backspace: 'DEL', Delete: 'CLEAR', Enter: 'SKIP', r: '√', s: '√', '*': '*', X: 'x' };
document.addEventListener('keydown', e => {
  if ($('#game').hidden || e.metaKey || e.ctrlKey) return;
  const k = KEYMAP[e.key] || (/^[0-9.x()+\-/^]$/.test(e.key) ? e.key : null);
  if (k) { e.preventDefault(); press(k); }
});

// ---------------------------------------------------------------- the sprint
let game = null;

function startGame() {
  readSettings();
  const { topics, duration, level } = data.settings;
  if (!topics.length) return;
  requestPersistence();
  game = { topics, duration, level, endAt: performance.now() + duration * 1000, score: 0, records: [], input: '', q: null, lastHtml: '' };
  show('game');
  $('#score').textContent = '0';
  $('#toast').classList.remove('on');
  nextQuestion();
  game.timer = setInterval(tick, 100);
  tick();
}

function nextQuestion() {
  let q, topic;
  do {
    topic = TOPIC_BY_ID[game.topics[Math.floor(Math.random() * game.topics.length)]];
    q = prepare(topic.gen(game.level));
  } while (q.html === game.lastHtml);
  q.topic = topic.id;
  clearTimeout(holdTimer); // a held ⌫ must not clear the next question
  game.q = q;
  game.lastHtml = q.html;
  game.input = '';
  game.qStart = performance.now();
  $('#q-label').textContent = q.label;
  $('#q').innerHTML = q.html;
  fitQuestion();
  renderInput();
}

// shrink long questions so they fit on one line
function fitQuestion() {
  const box = $('#q');
  box.style.fontSize = '';
  let size = parseFloat(getComputedStyle(box).fontSize);
  while (box.scrollWidth > box.clientWidth && size > 18) { size -= 2; box.style.fontSize = size + 'px'; }
}

function renderInput() {
  // the inner span keeps powers raised (the box itself is a flex container)
  $('#answer').innerHTML = game.input ? `<span class="typed">${formatInput(game.input)}</span>` : '<span class="muted">answer</span>';
}

function press(k) {
  if (!game) return;
  if (k === 'SKIP') return skip();
  if (k === 'DEL') game.input = game.input.slice(0, -1);
  else if (k === 'CLEAR') game.input = '';
  else if (game.input.length < 40) game.input += k;
  renderInput();
  if (isCorrect(game.q, game.input)) correct();
}

function record(ok) {
  game.records.push([game.q.topic, Math.round(performance.now() - game.qStart), ok ? 1 : 0]);
}

function correct() {
  record(true);
  game.score++;
  $('#score').textContent = game.score;
  const a = $('#answer');
  a.classList.remove('flash'); void a.offsetWidth; a.classList.add('flash');
  nextQuestion();
}

let toastTimer;
function skip() {
  record(false);
  const q = game.q;
  $('#toast').innerHTML = `<span class="q-mini">${q.html}</span> = <strong>${formatInput(q.answers[0])}</strong>`;
  $('#toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 2200);
  nextQuestion();
}

function tick() {
  const left = Math.max(0, game.endAt - performance.now());
  $('#timer').textContent = Math.ceil(left / 1000);
  $('#timer').classList.toggle('low', left < 10000);
  if (left <= 0) finishGame();
}

function finishGame() {
  clearInterval(game.timer);
  const g = game;
  game = null;
  const key = mixKey(g.topics, g.duration, g.level);
  const previous = data.sessions.filter(s => sessionKey(s) === key);
  const prevBest = previous.length ? Math.max(...previous.map(s => s.s)) : null;
  const session = { t: Date.now(), d: g.duration, lv: g.level, tp: [...g.topics].sort(), s: g.score, q: g.records };
  data.sessions.push(session);
  save(data);
  renderResults(session, prevBest);
  show('results');
}

$('#start').addEventListener('click', startGame);
$('#quit').addEventListener('click', () => {
  if (!game || !confirm('Stop this sprint? It won\u2019t be saved.')) return;
  clearInterval(game.timer);
  game = null;
  show('home');
});
document.addEventListener('visibilitychange', () => {
  // If you leave the app mid-sprint, the clock keeps running (like Zetamac).
  if (game && !document.hidden) tick();
});

// ---------------------------------------------------------------- results
const secs = ms => (ms / 1000).toFixed(1) + ' s';

function topicRows(records) {
  const by = {};
  for (const [id, ms, ok] of records) {
    const r = (by[id] ||= { n: 0, ok: 0, ms: 0 });
    r.n++; r.ok += ok;
    if (ok) r.ms += ms;
  }
  return TOPICS.filter(t => by[t.id]).map(t => ({ t, ...by[t.id] }));
}

function renderResults(session, prevBest) {
  $('#final-score').textContent = session.s;
  $('#result-level').textContent = `${LEVELS[session.lv]} · ${session.d < 120 ? session.d + ' s' : session.d / 60 + ' min'}`;
  $('#pb-line').textContent = prevBest === null ? 'First sprint with these settings at this difficulty.'
    : session.s > prevBest ? `New personal best! (previous ${prevBest})`
    : `Personal best at this difficulty: ${prevBest}`;
  $('#pb-line').classList.toggle('pb', prevBest !== null && session.s > prevBest);
  const rows = topicRows(session.q);
  $('#result-table').innerHTML = rows.length ? `
    <thead><tr><th>Topic</th><th>Correct</th><th>Skipped</th><th>Avg time</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${r.t.name}</td><td>${r.ok}</td><td>${r.n - r.ok}</td><td>${r.ok ? secs(r.ms / r.ok) : '—'}</td></tr>`).join('')}</tbody>`
    : '<tbody><tr><td>No questions answered.</td></tr></tbody>';
}
$('#again').addEventListener('click', startGame);
$('#results-home').addEventListener('click', () => show('home'));
$('#results-progress').addEventListener('click', () => show('progress'));

// ---------------------------------------------------------------- progress
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const shortDate = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const mixName = (tp, d, lv) => {
  // name whole groups ("Arithmetic"), then any single topics left over
  const whole = GROUPS.filter(g => TOPICS.filter(t => t.group === g).every(t => tp.includes(t.id)));
  const rest = tp.filter(id => !whole.includes(TOPIC_BY_ID[id]?.group));
  const parts = [...whole, ...rest.map(id => TOPIC_BY_ID[id]?.name || id)];
  const names = tp.length === TOPICS.length ? 'All topics' : parts.length > 3 ? `${tp.length} topics` : parts.join(', ');
  return `${LEVELS[lv]} · ${names} · ${d < 120 ? d + ' s' : d / 60 + ' min'}`;
};

function streaks() {
  const days = new Set(data.sessions.map(s => dayKey(s.t)));
  const oneDay = 864e5;
  // step back one calendar day at a time (setDate copes with clock changes)
  const d = new Date(); d.setHours(12, 0, 0, 0);
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); // today isn't over: streak still alive from yesterday
  let current = 0;
  while (days.has(dayKey(d))) { current++; d.setDate(d.getDate() - 1); }
  let best = 0, run = 0, prev = null;
  const toTime = k => { const [y, m, dd] = k.split('-').map(Number); return new Date(y, m - 1, dd, 12).getTime(); };
  for (const k of [...days].map(toTime).sort((a, b) => a - b)) {
    run = prev !== null && Math.round((k - prev) / oneDay) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return { current, best };
}

function renderProgress() {
  const S = data.sessions;
  const st = streaks();
  const total = S.reduce((a, s) => a + s.q.filter(r => r[2]).length, 0);
  $('#tiles').innerHTML = [
    ['Sprints', S.length], ['Day streak', st.current], ['Best streak', st.best], ['Correct answers', total],
  ].map(([k, v]) => `<div class="tile"><div class="tile-v">${v}</div><div class="tile-k">${k}</div></div>`).join('');

  // --- score over time, for one settings mix
  // the level filter applies to all three sections below
  const lf = progressLevel();
  $('#level-filter').innerHTML = ['All', ...LEVELS].map((name, i) => `
    <label class="seg"><input type="radio" name="plvl" value="${i - 1}" ${i - 1 === lf ? 'checked' : ''}><span>${name}</span></label>`).join('');
  const inLevel = s => lf === -1 || levelOf(s) === lf;
  const SL = S.filter(inLevel);

  const mixes = [...new Map(SL.map(s => [sessionKey(s), s])).values()].reverse(); // most recent first
  const mixSel = $('#mix-select');
  const keep = mixSel.value;
  mixSel.innerHTML = mixes.map(s => `<option value="${sessionKey(s)}">${mixName(s.tp, s.d, levelOf(s))}</option>`).join('');
  if (keep && mixes.some(s => sessionKey(s) === keep)) mixSel.value = keep;
  drawScoreChart();

  // --- speed per topic over time
  const used = TOPICS.filter(t => SL.some(s => s.q.some(r => r[0] === t.id)));
  const topSel = $('#topic-select');
  const keepT = topSel.value;
  topSel.innerHTML = used.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
  if (keepT && used.some(t => t.id === keepT)) topSel.value = keepT;
  drawSpeedChart();

  // --- all-time topic table
  const all = SL.flatMap(s => s.q);
  $('#topic-table').innerHTML = used.length ? `
    <thead><tr><th>Topic</th><th>Seen</th><th>Accuracy</th><th>Avg time</th><th>Last 20</th></tr></thead>
    <tbody>${used.map(t => {
      const rs = all.filter(r => r[0] === t.id), ok = rs.filter(r => r[2]);
      const avg = ok.length ? ok.reduce((a, r) => a + r[1], 0) / ok.length : null;
      const last = ok.slice(-20), lastAvg = last.length ? last.reduce((a, r) => a + r[1], 0) / last.length : null;
      let trend = '';
      if (ok.length >= 30 && avg && lastAvg) trend = lastAvg < avg * 0.95 ? ' <span class="up">▲ faster</span>' : lastAvg > avg * 1.05 ? ' <span class="down">▼ slower</span>' : '';
      return `<tr><td>${t.name}</td><td>${rs.length}</td><td>${Math.round((100 * ok.length) / rs.length)}%</td>
        <td>${avg ? secs(avg) : '—'}</td><td>${lastAvg ? secs(lastAvg) : '—'}${trend}</td></tr>`;
    }).join('')}</tbody>` : '<tbody><tr><td class="muted">Play a sprint to see your topics here.</td></tr></tbody>';
}

// Progress-screen difficulty filter: -1 = all levels (remembered for this visit only)
let progressFilter = null;
function progressLevel() {
  if (progressFilter === null) progressFilter = data.settings.level;
  return progressFilter;
}
$('#level-filter').addEventListener('change', e => { progressFilter = Number(e.target.value); renderProgress(); });

function drawScoreChart() {
  const key = $('#mix-select').value;
  const list = data.sessions.filter(s => sessionKey(s) === key);
  lineChart($('#score-chart'), list.map(s => ({ y: s.s, tip: shortDate(s.t) })), { yLabel: 'correct', best: true });
  $('#score-table').innerHTML = list.slice().reverse().map(s => `<tr><td>${shortDate(s.t)}</td><td>${s.s}</td></tr>`).join('');
}

function drawSpeedChart() {
  const id = $('#topic-select').value;
  const pts = [];
  const lf = progressLevel();
  for (const s of data.sessions) {
    if (lf !== -1 && levelOf(s) !== lf) continue;
    const ok = s.q.filter(r => r[0] === id && r[2]);
    if (ok.length) pts.push({ y: Math.round(ok.reduce((a, r) => a + r[1], 0) / ok.length / 100) / 10, tip: `${shortDate(s.t)} · ${ok.length} correct` });
  }
  lineChart($('#speed-chart'), pts, { yLabel: 's per answer', format: v => v.toFixed(1) });
}

$('#mix-select').addEventListener('change', drawScoreChart);
$('#topic-select').addEventListener('change', drawSpeedChart);
$('#progress-home').addEventListener('click', () => show('home'));
$('#to-progress').addEventListener('click', () => show('progress'));

// ---------------------------------------------------------------- backup
$('#export').addEventListener('click', async () => {
  const name = `surd-sprint-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Surd Sprint backup' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});
$('#import').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const incoming = validateImport(JSON.parse(await f.text()));
    const have = new Set(data.sessions.map(s => s.t));
    const added = incoming.sessions.filter(s => !have.has(s.t));
    data.sessions = [...data.sessions, ...added].sort((a, b) => a.t - b.t);
    save(data);
    alert(`Imported ${added.length} new sprint${added.length === 1 ? '' : 's'}.`);
    renderProgress();
  } catch (err) { alert('Import failed: ' + err.message); }
});
$('#wipe').addEventListener('click', () => {
  if (!confirm('Delete ALL your sprint history from this phone? Export a backup first if unsure.')) return;
  data.sessions = [];
  save(data);
  renderProgress();
});

// ---------------------------------------------------------------- start up
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
show('home');

// Read-only peek used by the automated browser tests.
window.__sprint = { get question() { return game && game.q; }, endNow() { if (game) game.endAt = 0; } };
