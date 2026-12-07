// Search helpers: typo-tolerant name matching and per-device "recent" lists.
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ঀ-৿\s]/g, ' ');

// true when a and b differ by at most one edit (insert, delete, replace, or swapped neighbours)
export function withinOne(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true; // one replaced
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); // swapped
  }
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  return s.slice(i) === l.slice(i + 1);
}

// Does the typed word match somewhere in the text? Exact part-of-word first; a typo is forgiven
// only for words of 4+ letters (so "riy" never matches half the class).
export function wordMatches(word, text, fuzzy = true) {
  const w = norm(word).trim();
  if (!w) return true;
  const t = norm(text);
  if (t.includes(w)) return true;
  if (!fuzzy || w.length < 4) return false;
  return t.split(/\s+/).some((tok) => tok.length >= 3 && (withinOne(w, tok) || withinOne(w, tok.slice(0, w.length))));
}

export const matchesAll = (query, text, fuzzy = true) => {
  const words = String(query || '').split(/\s+/).filter(Boolean);
  return words.length > 0 && words.every((w) => wordMatches(w, text, fuzzy));
};

const KEY = { students: 'bv-recent-students', queries: 'bv-recent-queries' };
const read = (k) => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* private mode: recents just do not persist */
  }
};
export const recentStudents = () => read(KEY.students);
export const recentQueries = () => read(KEY.queries);
export function rememberStudent(id) {
  write(KEY.students, [id, ...read(KEY.students).filter((x) => x !== id)].slice(0, 6));
}
export function rememberQuery(q) {
  const t = String(q || '').trim();
  if (t.length < 2) return;
  write(KEY.queries, [t, ...read(KEY.queries).filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 5));
}
export function forgetRecents() {
  write(KEY.students, []);
  write(KEY.queries, []);
}
