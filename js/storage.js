// storage.js — saves settings and every sprint on the phone (localStorage).
// Nothing leaves the device. Export/Import gives you a backup file.
//
// A sprint is stored compactly:
//   { t: timestamp, d: duration (s), tp: [topic ids], s: score,
//     lv: difficulty 0 = Easy, 1 = Standard, 2 = Hard (missing on early sprints = Standard),
//     q: [[topicId, millisecondsTaken, 1 = correct / 0 = skipped], ...] }

const KEY = 'surd-sprint/v1';
const DEFAULT = { settings: { topics: ['add', 'sub', 'mul', 'div'], duration: 120, level: 1 }, sessions: [] };

let memoryFallback = null; // used if localStorage is unavailable (e.g. private browsing)

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULT);
    const data = JSON.parse(raw);
    return { settings: { ...DEFAULT.settings, ...data.settings }, sessions: data.sessions || [] };
  } catch {
    return memoryFallback || structuredClone(DEFAULT);
  }
}

export function save(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch { memoryFallback = data; }
}

// Ask the browser not to clear our data when space runs low (best effort).
export function requestPersistence() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

export function validateImport(obj) {
  if (!obj || !Array.isArray(obj.sessions)) throw new Error('Not a Surd Sprint backup file');
  for (const s of obj.sessions) {
    if (typeof s.t !== 'number' || typeof s.s !== 'number' || !Array.isArray(s.q) || !Array.isArray(s.tp)) {
      throw new Error('Backup file is damaged');
    }
  }
  return { settings: { ...DEFAULT.settings, ...(obj.settings || {}) }, sessions: obj.sessions };
}

// Difficulty of a saved sprint (sprints from before difficulty existed were Standard).
export const levelOf = s => (s.lv ?? 1);
// Same settings (topics + duration + difficulty) = comparable scores.
export const mixKey = (topics, duration, level) => [...topics].sort().join(',') + '|' + duration + '|' + level;
export const sessionKey = s => mixKey(s.tp, s.d, levelOf(s));
