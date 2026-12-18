# Surd Sprint

Zetamac-style timed maths sprints for iPhone, as an installable web app (PWA).
Topics run from the four operations through surds, exact trig, logs, factorising
and differentiation, each at three difficulties (Easy, Standard, Hard). Answers are
marked strictly as you type, and every sprint is saved on the phone for progress
charts. Personal bests and charts are kept separately for each difficulty.

## How it fits together

| File | Job |
|---|---|
| `index.html` | The four screens: home/settings, sprint, results, progress |
| `style.css` | Layout, dark/light colours, keypad, maths typesetting |
| `js/questions.js` | One generator per topic, `gen(level)` with 0 = Easy, 1 = Standard, 2 = Hard, + strict answer checking. **Add topics here.** |
| `js/render.js` | Formats what you type (`6√2`, `x^-3`, `3.4*10^4`) as proper maths |
| `js/app.js` | The sprint loop, results, progress screen, backup |
| `js/storage.js` | Saves settings and sprints in the phone's local storage |
| `js/charts.js` | Small hand-made SVG line chart |
| `sw.js` | Service worker: caches every file so the app works offline |
| `manifest.webmanifest` | Name, icon and "standalone" mode for the home screen |
| `tests/test-questions.mjs` | Generates thousands of questions per topic and checks every accepted answer with an independent evaluator |

Key idea: questions are built **backwards from a clean answer** (pick a and b, then
ask for √(a²b)), so every answer is tidy. Several forms are accepted only where
convention allows (term order, √2/2 vs 1/√2).

## Working on it

```bash
node tests/test-questions.mjs          # check every topic
python3 -m http.server 8000            # then open http://localhost:8000
```

On a computer you can use the keyboard: digits, `x ^ ( ) / + - * .`, `r` for √,
Backspace, Enter to skip.

**When you change any file, bump `VERSION` in `sw.js`**, or installed phones keep
the old cached copy. An update is downloaded in the background and used from the
next launch.

## Installing on iPhone

1. Open the hosted address in **Safari**.
2. Share button → **Add to Home Screen**.
3. Always launch from the home-screen icon. Its saved data is separate from
   Safari's tabs.
4. Use **Progress → Export backup** now and then.
