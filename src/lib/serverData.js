// Applications and test marks live on the server. Fetched when a screen needs them and kept for a minute.
import { loadApplications } from './admissions';
import { loadAllExams } from './exams';
import { loadClassDays } from './classdays';
import { supabase } from './db';

let cache = null;
let inflight = null;

export function loadServerData({ fresh = false } = {}) {
  if (!fresh && cache && Date.now() - cache.at < 60000) return Promise.resolve(cache);
  if (inflight) return inflight;
  // attendance is optional: if it cannot be read, the other answers still work
  inflight = Promise.all([loadApplications(), loadAllExams(), loadClassDays().catch(() => [])])
    .then(([apps, ex, days]) => {
      cache = { at: Date.now(), apps, exams: ex.exams, marks: ex.exam_marks, days };
      return cache;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
export const forgetServerData = () => {
  cache = null;
};

export async function sendReportNow(month) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify({ month }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || 'Could not send it. Try again.');
  return j;
}
