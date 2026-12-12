// Pure helpers for the nightly backup (kept apart from the network code so they can be tested).

export const KEEP_DAYS = 30;
export const backupName = (date) => `fee-register-backup-${date}.json`;

// The same shape as Settings → Download backup, so Restore from backup reads it as it is.
export function buildBackup({ batches, students, payments, applications, exams = [], exam_marks = [], class_days = [] }, now = new Date()) {
  return { app: 'bioverse-fee-register', version: 3, exported_at: now.toISOString(), automatic: true, batches, students, payments, applications, exams, exam_marks, class_days };
}

export const summaryLine = (b) => {
  const base = `${b.students.length} students, ${b.payments.length} payments, ${b.applications.length} applications`;
  const t = b.exams ? `${base}, ${b.exams.length} tests, ${b.exam_marks.length} marks` : base;
  return b.class_days && b.class_days.length ? `${t}, ${b.class_days.length} attendance days` : t;
};

// Marksheet files that have not been sent to Telegram yet, oldest application first. Each file is sent once;
// `cap` keeps one night's run short, and anything left over goes the next night.
export const MARKSHEETS_PER_RUN = 10; // one Telegram album holds up to 10 files
export function marksheetsToSend(applications, sent, cap = MARKSHEETS_PER_RUN) {
  const done = new Set(sent || []);
  const todo = (applications || []).filter((a) => a.marksheet_path && !done.has(a.marksheet_path));
  // sorted by application number so the album reads in order
  const batch = todo.slice(0, cap).sort((x, y) => String(x.admission_id || '').localeCompare(String(y.admission_id || '')));
  return { batch, left: Math.max(0, todo.length - cap) };
}
// Short, uniform caption under each file: "Priyam De · BV26-0024".
export const marksheetCaption = (a) => `${a.student_name || 'Student'} · ${a.admission_id || 'no number'}`;
// One header per night so the files read as a single block.
export function marksheetHeader(n, date, left = 0) {
  const d = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `📎 Admission marksheets · ${d}\n${n} new file${n === 1 ? '' : 's'}${left ? ` · ${left} more coming on the next nights` : ''}`;
}
// "BV26-0001-Riya-Das.pdf": a name a person can recognise in Telegram.
export function marksheetFileName(a) {
  const ext = (/\.([A-Za-z0-9]{2,5})$/.exec(a.marksheet_path || '') || [])[1] || 'bin';
  const who = String(a.student_name || 'student').trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'student';
  return `${a.admission_id || 'application'}-${who}.${ext.toLowerCase()}`;
}

// Which stored files are older than `keep` days (by the date in their name). Anything that isn't one of ours is left alone.
export function expiredNames(names, today, keep = KEEP_DAYS) {
  const cutoff = new Date(`${today}T00:00:00Z`).getTime() - keep * 86400000;
  return names.filter((n) => {
    const m = /^fee-register-backup-(\d{4}-\d{2}-\d{2})\.json$/.exec(n);
    return m && new Date(`${m[1]}T00:00:00Z`).getTime() < cutoff;
  });
}
