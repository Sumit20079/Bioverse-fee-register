// Answers about admissions (applications from the public form) and test marks. These live on the server, so the
// chat loads them straight from Supabase (the teacher's own login) and works them out on the phone: nothing is sent to the AI.
import { addDays } from '../collections';
import { addMonths, dateLabel, monthLabel } from '../dates';
import { weakAlerts } from '../insights';
import { absenceStreaks, batchMonth, shortDay, studentMonth } from '../attendance';

const clean = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s+]/g, ' ').replace(/\s+/g, ' ').trim();
const has = (q, re) => re.test(q);

export const RECORD_INTENTS = ['apps_count', 'apps_list', 'applicant', 'exam_last', 'student_marks', 'exam_top', 'exam_low', 'exam_absent', 'exam_alerts', 'att_absent', 'att_student', 'att_low', 'att_streak', 'students_left'];
export const APP_STATUSES = ['new', 'counselled', 'enrolled', 'dropped'];
export const APP_CLASSES = ['5', '6', '7', '8', '9', '10', '11', '12', 'Dropper', '11+NEET', '12+NEET'];
const STATUS_WORD = { new: 'new', counselled: 'counselled', enrolled: 'enrolled', dropped: 'dropped' };

// The server stamps applications in UTC; the teacher lives in India (UTC+5:30).
const dayOf = (iso) => new Date(Date.parse(iso) + 330 * 60000).toISOString().slice(0, 10);

// ---------- reading the question ----------

const ADM = /\b(admission|admissions|application|applications|applied|apply|applicant|applicants|enquiry|enquiries|inquiry|counsel|counselled|counselling|counseling|enrolled|enroll|enrol|new joiners?|joined us)\b/;
const EXAM = /\b(test|tests|exam|exams|marks|mark|score|scored|scores|topper|toppers|rank|result|results|absent|average|avg|attention|declining|dropping|behind|failed|fail|passed|topped|weak|weakest|worst|poorest|lowest|highest)\b/;

// attendance (class days) and students who left; a question that mentions tests or marks stays a test question
const ATT = /\b(attendance|attend|attended|attending|absent|absentees?|present|bunked?|missed (the )?class|came to class|no show|irregular|truant|in a row|consecutive|continuously|not coming|not attending|not come|not came)\b/;
const TESTW = /\b(test|tests|exam|exams|marks|mark|score|scores|scored|topper|toppers|result|results)\b/;
const LEFT = /\b(left|leave|leaving|quit|quitting|stopped coming|dropped out|discontinued|leavers?)\b/;

export const wantsRecords = (question) => {
  const q = clean(question);
  return has(q, ADM) || has(q, EXAM) || has(q, ATT) || has(q, LEFT);
};

function periodIn(q, today) {
  if (has(q, /\btoday\b/)) return { start: today, end: today, label: 'today' };
  if (has(q, /\byesterday\b/)) return { start: addDays(today, -1), end: addDays(today, -1), label: 'yesterday' };
  if (has(q, /\blast week\b/)) {
    const mon = addDays(today, -(((new Date(today + 'T00:00:00').getDay() + 6) % 7) + 7));
    return { start: mon, end: addDays(mon, 6), label: 'last week' };
  }
  if (has(q, /\b(this week|past week|last 7 days|recent|recently|lately)\b/)) return { start: addDays(today, -6), end: today, label: 'in the last 7 days' };
  if (has(q, /\blast month\b/)) {
    const m = addMonths(today.slice(0, 7), -1);
    return { start: `${m}-01`, end: `${m}-31`, label: monthLabel(m) };
  }
  if (has(q, /\bthis month\b/)) return { start: `${today.slice(0, 7)}-01`, end: `${today.slice(0, 7)}-31`, label: 'this month' };
  return null;
}

function classIn(q) {
  const neet = q.match(/\b(11|12)\s*\+?\s*neet\b/);
  if (neet) return `${neet[1]}+NEET`;
  if (has(q, /\bdroppers?\b/)) return 'Dropper';
  const c = q.match(/\b(?:class|std|standard|grade)\s*(\d{1,2})\b/) || q.match(/\b(\d{1,2})(?:th|st|nd|rd)\b/);
  if (c && APP_CLASSES.includes(c[1])) return c[1];
  return null;
}

function statusIn(q) {
  if (has(q, /\b(counsel+ing|counsel+ed|counselling pending|not counsel+ed|yet to be counsel+ed|to counsel)\b/)) return has(q, /\b(not|pending|yet|to counsel|waiting|haven t|havent)\b/) ? 'new' : 'counselled';
  if (has(q, /\b(enrolled|joined|admitted|got in)\b/)) return 'enrolled';
  if (has(q, /\b(dropped|dropouts?|left|rejected|declined)\b/)) return 'dropped';
  if (has(q, /\b(new|unseen|unread|pending|fresh|waiting|not contacted|yet to)\b/)) return 'new';
  return null;
}

// Turn a typed question into a request, or null when it is not about admissions or tests.
export function recordsIntent(question, { today }) {
  const q = clean(question);
  if (!q) return null;
  const adm = has(q, ADM);
  const att = has(q, ATT) && !has(q, TESTW);
  if (!adm && has(q, LEFT) && has(q, /\b(students?|who|how many|anyone|anybody|kids|children|left)\b/) && !att && !has(q, /\b(fees?|dues?|paid|pay|unpaid|owe)\b/)) return { intent: 'students_left', period: periodIn(q, today) };
  const exam = has(q, EXAM) && !att;
  if (!adm && !exam && !att) return null;
  const listy = has(q, /\b(who|which|list|show|names?|everyone|anyone|see)\b/);
  const counting = has(q, /\bhow many\b|\bcount\b|\bnumber of\b|\btotal\b/);

  if (adm && !exam) {
    const p = { intent: counting || !listy ? 'apps_count' : 'apps_list' };
    const status = statusIn(q);
    const klass = classIn(q);
    const per = periodIn(q, today);
    if (status) p.status = status;
    if (klass) p.klass = klass;
    if (per) p.period = per;
    // "did Riya apply", "status of Riya's application": a name that is not a class or status word
    const who = q.match(/\b(?:did|has|have|is|was)\s+([a-z]+(?:\s+[a-z]+)?)\s+(?:apply|applied|enrol+ed|join(?:ed)?|admitted)\b/) || q.match(/\b(?:application|admission)\s+(?:of|for)\s+([a-z]+(?:\s+[a-z]+)?)\b/) || q.match(/\b([a-z]+(?:\s+[a-z]+)?)\s+s\s+(?:application|admission)\b/);
    if (who && !has(who[1], /^(any|anyone|someone|somebody|everyone|new|the|students?|we|you|they|many|more)\b/)) return { intent: 'applicant', student: who[1] };
    return p;
  }

  if (att) {
    if (has(q, /\b(in a row|consecutive|continuously|back to back|not coming|not attending|not come|not came|streak)\b/)) return { intent: 'att_streak' };
    if (has(q, /\b(irregular|lowest|least|worst|poor|poorest|low|truant|bunk|bunked|bunks|most absent|often absent|frequently)\b/)) return { intent: 'att_low', period: periodIn(q, today) };
    if (listy || counting) return { intent: 'att_absent', period: periodIn(q, today) };
    return { intent: 'att_student', student: q, period: periodIn(q, today) };
  }

  // tests and marks
  if (has(q, /\b(needs? attention|falling behind|behind|declining|dropping|going down|struggling)\b/)) return { intent: 'exam_alerts' };
  if (has(q, /\babsent\b|\bmissed\b/)) return { intent: 'exam_absent' };
  if (has(q, /\b(topper|toppers|topped|tops|top|highest|best)\b/)) return { intent: 'exam_top' };
  if (has(q, /\b(weak|weakest|lowest|failed|fail|below|least|worst|poorest|poor|struggling)\b/)) return { intent: 'exam_low' };
  if (has(q, /\b(scored|score|scores|marks|mark|result|results)\b/) && !has(q, /\b(last|latest|recent) (test|exam)\b/)) return { intent: 'student_marks', student: q };
  return { intent: 'exam_last' };
}

// ---------- working it out ----------

const inRange = (a, per) => !per || (dayOf(a.created_at) >= per.start && dayOf(a.created_at) <= per.end);
const ago = (iso, today) => {
  const d = dayOf(iso);
  if (d === today) return 'today';
  if (d === addDays(today, -1)) return 'yesterday';
  return dateLabel(d);
};

function appItem(a, today) {
  return { appId: a.id, name: a.student_name, sub: `Class ${a.class} · ${STATUS_WORD[a.status] || a.status} · ${ago(a.created_at, today)}`, amount: null };
}

const classLabel = (k) => (k === 'Dropper' ? 'dropper' : /NEET/.test(k) ? k : `class ${k}`);

function appsAnswer(p, ctx) {
  const { apps, today } = ctx;
  const per = p.period || null;
  const list = apps.filter((a) => (!p.status || a.status === p.status) && (!p.klass || a.class === p.klass) && inRange(a, per));
  const what = `${p.status ? STATUS_WORD[p.status] + ' ' : ''}application${list.length === 1 ? '' : 's'}${p.klass ? ` for ${classLabel(p.klass)}` : ''}${per ? ` ${per.label.startsWith('in ') || per.label === 'today' || per.label === 'yesterday' || per.label.startsWith('this') || per.label.startsWith('last') ? per.label : 'in ' + per.label}` : ''}`;
  if (!list.length) return { text: `There are no ${what}.` };
  const sorted = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (p.intent === 'apps_count') {
    const total = apps.length;
    const fresh = apps.filter((a) => a.status === 'new').length;
    return {
      text: `${list.length} ${what}.${!p.status && !per && !p.klass ? ` ${fresh} of them still new (not counselled).` : ''}`,
      items: list.length <= 8 ? sorted.map((a) => appItem(a, today)) : [],
      hint: list.length > 8 ? `${total} applications in all. Ask "who applied this week?" to see names.` : '',
    };
  }
  return {
    text: `${list.length} ${what}${list.length > 12 ? ', newest first' : ''}:`,
    items: sorted.slice(0, 12).map((a) => appItem(a, today)),
    hint: list.length > 12 ? `…and ${list.length - 12} more. Open Admissions to see them all.` : '',
  };
}

function applicantAnswer(p, ctx) {
  const t = clean(p.student).split(' ').filter((w) => w.length >= 2);
  const hits = ctx.apps.filter((a) => {
    const n = clean(a.student_name).split(' ');
    return t.length && t.every((w) => n.some((x) => x === w || (w.length >= 3 && x.startsWith(w))));
  });
  if (!hits.length) return { text: `I could not find an application from "${p.student}". If they applied through the form it will show in Admissions.` };
  const items = hits.slice(0, 6).map((a) => appItem(a, ctx.today));
  if (hits.length === 1) {
    const a = hits[0];
    return { text: `Yes. ${a.student_name} applied for Class ${a.class} ${ago(a.created_at, ctx.today)}. Status: ${STATUS_WORD[a.status] || a.status}.`, items };
  }
  return { text: `${hits.length} applications match "${p.student}":`, items };
}

// ----- tests -----

const pct = (score, total) => Math.round((Number(score) / Number(total)) * 1000) / 10;
const fmt = (n) => String(Number(Number(n).toFixed(1)));

function batchOf(p, ctx, q) {
  // an explicit list of batch ids (from the AI) or words in the question ("class 11")
  const all = ctx.data.allBatches || ctx.data.batches;
  if (p.batches?.length) return all.filter((b) => p.batches.includes(b.id));
  if (!q) return [];
  const qt = new Set(clean(q).split(' '));
  const GEN = new Set(['class', 'batch', 'the', 'of', 'for', 'in', 'and', 'a', 'an', 'to', 'at', 'on', 'my', 'is', 'are', 'this', 'month', 'students', 'student']);
  const tokens = (b) => clean(b.name).split(' ').filter((t) => t && !GEN.has(t));
  const hits = all.map((b) => ({ b, t: tokens(b).filter((t) => qt.has(t)) })).filter((x) => x.t.length);
  if (!hits.length) return [];
  const mentioned = new Set(hits.flatMap((x) => x.t));
  const full = hits.filter((x) => [...mentioned].every((t) => tokens(x.b).includes(t)));
  return (full.length ? full : hits).map((x) => x.b);
}

function latestExam(ctx, batches) {
  const ids = new Set(batches.map((b) => b.id));
  const list = ctx.exams.filter((e) => !ids.size || ids.has(e.batch_id));
  return [...list].sort((a, b) => (b.held_on || '').localeCompare(a.held_on || '') || (b.created_at || '').localeCompare(a.created_at || ''))[0] || null;
}

function marksOf(ctx, exam) {
  const stu = new Map(ctx.data.students.map((s) => [s.id, s]));
  return ctx.marks
    .filter((m) => m.exam_id === exam.id && stu.has(m.student_id))
    .map((m) => ({ ...m, student: stu.get(m.student_id), pct: m.absent || m.score == null ? null : pct(m.score, exam.total) }));
}

const examTitle = (e, ctx) => {
  const b = (ctx.data.allBatches || ctx.data.batches).find((x) => x.id === e.batch_id);
  return `${e.name}${b ? ` (${b.name})` : ''}, ${dateLabel(e.held_on)}`;
};

function examAnswer(p, ctx, q) {
  const batches = batchOf(p, ctx, q);
  const exam = latestExam(ctx, batches);
  if (!exam) return { text: batches.length ? `No test has been recorded for ${batches.map((b) => b.name).join(', ')} yet.` : 'No tests have been recorded yet.' };
  const rows = marksOf(ctx, exam);
  const present = rows.filter((r) => r.pct != null);
  const absent = rows.filter((r) => r.absent);
  const title = examTitle(exam, ctx);
  const avg = present.length ? present.reduce((a, r) => a + Number(r.score), 0) / present.length : null;
  const mk = (r) => ({ studentId: r.student_id, name: r.student.name, sub: r.absent ? 'Absent' : `${fmt(r.score)} / ${fmt(exam.total)} · ${fmt(r.pct)}%`, amount: null, noOpen: true });
  if (p.intent === 'exam_top') {
    const top = [...present].sort((a, b) => b.pct - a.pct).slice(0, 5);
    if (!top.length) return { text: `No marks are entered yet for ${title}.` };
    return { text: `Top scorers in ${title}:`, items: top.map(mk) };
  }
  if (p.intent === 'exam_low') {
    const low = [...present].sort((a, b) => a.pct - b.pct).slice(0, 5);
    if (!low.length) return { text: `No marks are entered yet for ${title}.` };
    return { text: `Lowest scores in ${title}:`, items: low.map(mk) };
  }
  if (p.intent === 'exam_absent') {
    if (!absent.length) return { text: `Nobody was marked absent in ${title}.` };
    return { text: `${absent.length} absent in ${title}:`, items: absent.map(mk) };
  }
  if (!present.length) return { text: `The latest test is ${title}. No marks are entered yet.` };
  const best = [...present].sort((a, b) => b.pct - a.pct)[0];
  return {
    text: `The latest test is ${title}, out of ${fmt(exam.total)}. ${present.length} students took it, class average ${fmt(avg)} (${fmt(pct(avg, exam.total))}%). Highest: ${best.student.name} with ${fmt(best.score)}.${absent.length ? ` ${absent.length} absent.` : ''}`,
  };
}

function studentMarks(p, ctx) {
  const t = clean(p.student).split(' ').filter((w) => w.length >= 3);
  const STOPW = new Set(['what', 'did', 'does', 'how', 'much', 'marks', 'mark', 'score', 'scored', 'get', 'got', 'the', 'test', 'tests', 'exam', 'exams', 'last', 'latest', 'recent', 'his', 'her', 'result', 'results', 'show', 'tell', 'and', 'for', 'was', 'were', 'class', 'batch', 'please', 'many']);
  const words = t.filter((w) => !STOPW.has(w));
  const hits = ctx.data.students.filter((s) => {
    const n = clean(s.name).split(' ');
    return words.length && words.every((w) => n.some((x) => x === w || x.startsWith(w)));
  });
  if (!words.length) return examAnswer({ intent: 'exam_last' }, ctx, p.student);
  if (!hits.length) return { text: `I could not find a student called "${words.join(' ')}". Try the first name.` };
  if (hits.length > 1) {
    const bt = ctx.data.allBatches || ctx.data.batches;
    return { text: `I found ${hits.length} students with that name. Which one do you mean?`, items: hits.slice(0, 8).map((s) => ({ studentId: s.id, name: s.name, sub: bt.find((b) => b.id === s.batch_id)?.name || '', amount: null, askMarks: true })) };
  }
  const s = hits[0];
  const mine = ctx.marks.filter((m) => m.student_id === s.id).map((m) => ({ m, e: ctx.exams.find((e) => e.id === m.exam_id) })).filter((x) => x.e);
  if (!mine.length) return { text: `${s.name} has no test marks recorded yet.` };
  mine.sort((a, b) => (b.e.held_on || '').localeCompare(a.e.held_on || ''));
  const shown = mine.slice(0, 5);
  const lines = shown.map(({ m, e }) => `${e.name} (${dateLabel(e.held_on)}): ${m.absent || m.score == null ? 'absent' : `${fmt(m.score)} / ${fmt(e.total)} (${fmt(pct(m.score, e.total))}%)`}`);
  const taken = mine.filter((x) => !x.m.absent && x.m.score != null);
  const avg = taken.length ? taken.reduce((a, x) => a + pct(x.m.score, x.e.total), 0) / taken.length : null;
  return { text: `${s.name}’s recent tests:\n${lines.join('\n')}${avg != null && taken.length > 1 ? `\nAverage across ${taken.length} tests: ${fmt(avg)}%.` : ''}` };
}

// ----- attendance -----

const todayWord = (d, today) => (d === today ? 'today' : d === addDays(today, -1) ? 'yesterday' : `on ${dateLabel(d)}`);
const perOf = (p, ctx) => (typeof p.period === 'string' ? periodIn(p.period.replace(/_/g, ' '), ctx.today) : p.period || null);
const liveName = (ctx) => new Map(ctx.data.students.map((s) => [s.id, s]));
const batchNameOf = (ctx, id) => (ctx.data.allBatches || ctx.data.batches).find((b) => b.id === id)?.name || '';

function absentAnswer(p, ctx, q) {
  const days = ctx.days || [];
  if (!days.length) return { text: 'No attendance has been marked yet. Open a batch and tap Attendance to start.' };
  const bt = batchOf(p, ctx, q).map((b) => b.id);
  const per = perOf(p, ctx);
  const scope = days.filter((d) => (!bt.length || bt.includes(d.batch_id)) && d.held_on <= ctx.today);
  let rows;
  let label;
  if (per) {
    rows = scope.filter((d) => d.held_on >= per.start && d.held_on <= per.end);
    label = per.start === per.end ? todayWord(per.start, ctx.today) : per.label;
  } else {
    const last = scope.map((d) => d.held_on).sort().pop();
    rows = scope.filter((d) => d.held_on === last);
    label = last ? todayWord(last, ctx.today) : '';
  }
  const names = bt.length ? ` for ${bt.map((id) => batchNameOf(ctx, id)).join(', ')}` : '';
  if (!rows.length) {
    const lastDay = scope.map((d) => d.held_on).sort().pop();
    return { text: `Attendance has not been marked ${label || 'for that day'}${names}.`, hint: lastDay ? `The last day marked was ${dateLabel(lastDay)}. Ask “who was absent” to see it.` : '' };
  }
  const held = rows.filter((d) => d.held !== false);
  if (!held.length) return { text: `No class was held ${label}${names} (marked as a holiday).` };
  const stu = liveName(ctx);
  const count = new Map();
  for (const d of held) for (const id of d.absent || []) if (stu.has(id)) count.set(id, (count.get(id) || 0) + 1);
  const single = new Set(held.map((d) => d.held_on)).size === 1;
  const list = [...count.entries()].sort((a, b) => b[1] - a[1]);
  if (!list.length) return { text: `Everyone was present ${label}${names}. 🎉` };
  const items = list.slice(0, 15).map(([id, n]) => ({ studentId: id, name: stu.get(id).name, sub: single ? batchNameOf(ctx, stu.get(id).batch_id) : `${n} day${n === 1 ? '' : 's'} absent`, amount: null, noOpen: true }));
  return { text: `${list.length} absent ${label}${names}${single && held.length > 1 ? ` (${held.length} batches)` : ''}:`, items, hint: list.length > 15 ? `…and ${list.length - 15} more.` : '' };
}

function attStudent(p, ctx) {
  const STOPW = new Set(['how', 'many', 'days', 'day', 'was', 'were', 'did', 'does', 'is', 'the', 'attendance', 'attend', 'attended', 'attending', 'absent', 'present', 'class', 'classes', 'for', 'and', 'tell', 'show', 'this', 'last', 'month', 'his', 'her', 'what', 'much', 'come', 'came', 'missed', 'miss', 'percent', 'percentage', 'regular', 'irregular', 'week', 'today', 'yesterday', 'please', 'who', 'which', 'list', 'everyone', 'anyone', 'students', 'student', 'there', 'are', 'any', 'total', 'count', 'number', 'morning', 'evening', 'batch', 'times']);
  const words = clean(p.student).split(' ').filter((w) => w.length >= 3 && !STOPW.has(w));
  if (!words.length) return p.soft ? null : absentAnswer(p, ctx, p.student);
  const hits = ctx.data.students.filter((s) => {
    const n = clean(s.name).split(' ');
    return words.every((w) => n.some((x) => x === w || x.startsWith(w)));
  });
  if (!hits.length) return p.soft ? null : absentAnswer(p, ctx, p.student);
  if (hits.length > 1) return { text: `I found ${hits.length} students with that name. Which one do you mean?`, items: hits.slice(0, 8).map((s) => ({ studentId: s.id, name: s.name, sub: batchNameOf(ctx, s.batch_id), amount: null, askMarks: true })) };
  const s = hits[0];
  const per = perOf(p, ctx);
  const month = per && per.label !== 'today' && per.label !== 'yesterday' ? per.start.slice(0, 7) : ctx.today.slice(0, 7);
  const st = studentMonth(ctx.days || [], s, month);
  if (!st.held) return { text: `No classes have been marked for ${s.name}’s batch in ${monthLabel(month)} yet.` };
  return { text: `${s.name} in ${monthLabel(month)}: present ${st.present} of ${st.held} days (${fmt(st.pct)}%).${st.absent ? ` Absent on ${st.absentDates.map((d) => shortDay(d)).join(', ')}.` : ' No absences. 🎉'}` };
}

function attLow(p, ctx, q) {
  const per = perOf(p, ctx);
  const month = per && per.label !== 'today' && per.label !== 'yesterday' ? per.start.slice(0, 7) : ctx.today.slice(0, 7);
  const bt = batchOf(p, ctx, q).map((b) => b.id);
  const days = ctx.days || [];
  const students = ctx.data.students.filter((s) => !bt.length || bt.includes(s.batch_id));
  const rows = batchMonth(days, students, month).filter((r) => r.stat.absent > 0).sort((a, b) => a.stat.pct - b.stat.pct || b.stat.absent - a.stat.absent);
  if (!days.length || !batchMonth(days, students, month).length) return { text: `No attendance has been marked for ${monthLabel(month)} yet.` };
  if (!rows.length) return { text: `Nobody has missed a class in ${monthLabel(month)}. 🎉` };
  return { text: `Lowest attendance in ${monthLabel(month)}:`, items: rows.slice(0, 8).map((r) => ({ studentId: r.student.id, name: r.student.name, sub: `${fmt(r.stat.pct)}% · absent ${r.stat.absent} of ${r.stat.held} days`, amount: null, noOpen: true })), hint: rows.length > 8 ? `…and ${rows.length - 8} more.` : '' };
}

function attStreak(p, ctx) {
  const rows = absenceStreaks(ctx.days || [], ctx.data.students, ctx.today);
  if (!(ctx.days || []).length) return { text: 'No attendance has been marked yet. Open a batch and tap Attendance to start.' };
  if (!rows.length) return { text: 'Nobody has missed 3 or more classes in a row right now. 🎉' };
  return { text: `${rows.length} student${rows.length === 1 ? ' has' : 's have'} missed 3 or more classes in a row:`, items: rows.slice(0, 12).map((k) => ({ studentId: k.student.id, name: k.student.name, sub: `${k.streak} classes in a row · since ${shortDay(k.since)} · ${batchNameOf(ctx, k.student.batch_id)}`, amount: null, noOpen: true })) };
}

// ----- students who left -----

function leftAnswer(p, ctx) {
  const per = perOf(p, ctx);
  const month = per && per.label !== 'today' && per.label !== 'yesterday' ? per.start.slice(0, 7) : ctx.today.slice(0, 7);
  const gone = ctx.data.students.filter((s) => !s.active);
  const mine = gone.filter((s) => String(s.left_month || '').slice(0, 7) === month);
  const undated = gone.filter((s) => !s.left_month).length;
  const note = undated ? `${undated} more ${undated === 1 ? 'is' : 'are'} marked Left with no date (before dates were tracked).` : '';
  if (!mine.length) return { text: `Nobody was marked as left in ${monthLabel(month)}.${note ? ' ' + note : ''}` };
  return { text: `${mine.length} student${mine.length === 1 ? '' : 's'} left in ${monthLabel(month)}:`, items: mine.slice(0, 12).map((s) => ({ studentId: s.id, name: s.name, sub: batchNameOf(ctx, s.batch_id), amount: null, noOpen: true })), hint: note };
}

// p = a request from recordsIntent() or from the AI; ctx = { data, today, apps, exams, marks }
export function runRecords(p, ctx, question = '') {
  switch (p.intent) {
    case 'apps_count':
    case 'apps_list': {
      const per = p.period || null;
      return appsAnswer({ ...p, period: typeof per === 'string' ? periodIn(per.replace(/_/g, ' '), ctx.today) : per }, ctx);
    }
    case 'applicant':
      return applicantAnswer(p, ctx);
    case 'student_marks':
      return studentMarks({ student: p.student || question }, ctx);
    case 'exam_last':
    case 'exam_top':
    case 'exam_low':
    case 'exam_absent':
      return examAnswer(p, ctx, question);
    case 'exam_alerts': {
      const bt = batchOf(p, ctx, question).map((b) => b.id);
      const list = weakAlerts({ data: ctx.data, exams: ctx.exams, marks: ctx.marks }).filter((a) => !bt.length || bt.includes(a.student.batch_id));
      if (!list.length) return { text: 'Nobody stands out right now: no one is low twice in a row, falling over three tests, or often absent.' };
      return { text: `${list.length} student${list.length === 1 ? '' : 's'} need${list.length === 1 ? 's' : ''} attention in tests:`, items: list.slice(0, 8).map((a) => ({ studentId: a.student.id, name: a.student.name, sub: a.reasons[0], amount: null, noOpen: true })), hint: list.length > 8 ? `…and ${list.length - 8} more.` : '' };
    }
    case 'att_absent':
      // "how many days was Riya absent" counts as a student question when a student is named
      return attStudent({ ...p, student: question, soft: true }, ctx) || absentAnswer(p, ctx, question);
    case 'att_student':
      return attStudent({ ...p, student: p.student || question }, ctx);
    case 'att_streak':
      return attStreak(p, ctx);
    case 'att_low':
      return attLow(p, ctx, question);
    case 'students_left':
      return leftAnswer(p, ctx);
    default:
      return null;
  }
}
