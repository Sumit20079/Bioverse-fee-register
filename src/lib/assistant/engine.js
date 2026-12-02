// Answers questions about the fee data on the phone itself: no internet and no AI needed.
// answer(question, { data, today }) -> { text, items?, hint? } or null when it does not understand.
import { batchAt, feeOn, monthStatus, feeFor, dueList, monthView } from '../calc';
import { addDays, periodOf, summarise } from '../collections';
import { addMonths, dateLabel, monthLabel } from '../dates';
import { rupees } from '../format';
import { HELP, helpMatches } from './help';

const clean = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const has = (q, re) => re.test(q);

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const ABBR = { jan: 0, feb: 1, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const GENERIC = new Set(['class', 'batch', 'the', 'of', 'for', 'in', 'and', 'a', 'an', 'to', 'at', 'on', 'my', 'is', 'are', 'this', 'month', 'students', 'student', 'fees', 'fee']);
const STOP = new Set([
  'did', 'does', 'has', 'have', 'had', 'who', 'whom', 'which', 'what', 'when', 'how', 'much', 'many', 'paid', 'pay', 'pays', 'unpaid', 'not', 'yet', 'the', 'this', 'that', 'last', 'next', 'month', 'week', 'today',
  'yesterday', 'year', 'fee', 'fees', 'student', 'students', 'batch', 'class', 'from', 'for', 'and', 'are', 'was', 'his', 'her', 'she', 'him', 'they', 'their', 'show', 'list', 'tell', 'me', 'please', 'status',
  'due', 'dues', 'pending', 'owe', 'owes', 'still', 'give', 'given', 'collect', 'collected', 'total', 'amount', 'money', 'with', 'any', 'all', 'name', 'names', 'number', 'check', 'rupees', 'balance',
  'part', 'partly', 'full', 'time', 'been', 'now', 'get', 'got', 'can', 'you', 'our', 'out', 'old', 'new', 'there', 'than', 'then', 'into', 'about', 'under', 'over',
]);

// ---------- reading the question ----------

// Which month the question is about (default: the month on screen). { month, said } where said = the person named one.
function monthOf(q, current) {
  if (has(q, /\b(last|previous|prev) month\b/)) return { month: addMonths(current, -1), said: true };
  if (has(q, /\bnext month\b/)) return { month: addMonths(current, 1), said: true };
  const year = (q.match(/\b(20\d\d)\b/) || [])[1];
  const [cy, cm] = current.split('-').map(Number);
  const pick = (idx) => {
    let y = year ? Number(year) : cy;
    if (!year && idx + 1 > cm) y -= 1; // "november" in January means last November
    return `${y}-${String(idx + 1).padStart(2, '0')}`;
  };
  for (let i = 0; i < 12; i++) if (has(q, new RegExp(`\\b${MONTHS[i]}\\b`))) return { month: pick(i), said: true };
  for (const [k, i] of Object.entries(ABBR)) if (has(q, new RegExp(`\\b${k}\\b`))) return { month: pick(i), said: true };
  if (has(q, /\b(in|for|of|during) may\b/)) return { month: pick(4), said: true };
  return { month: current, said: false };
}

// The batches the question points at ("class 11", "morning batch"), or [] for all of them.
function batchesOf(q, batches) {
  const qt = new Set(q.split(' '));
  const tokens = (b) => clean(b.name).split(' ').filter((t) => t && !GENERIC.has(t));
  const hits = batches.map((b) => ({ b, t: tokens(b).filter((t) => qt.has(t)) })).filter((x) => x.t.length);
  if (!hits.length) return [];
  const mentioned = new Set(hits.flatMap((x) => x.t));
  const all = hits.filter((x) => [...mentioned].every((t) => tokens(x.b).includes(t)));
  return (all.length ? all : hits).map((x) => x.b);
}

// Students the question names. Several come back when the name is shared ("Aditya").
function studentsOf(q, students, batches) {
  const skip = new Set([...STOP, ...MONTHS, ...Object.keys(ABBR), ...batches.flatMap((b) => clean(b.name).split(' '))]);
  const qt = q.split(' ').filter((t) => t.length >= 3 && !skip.has(t));
  if (!qt.length) return [];
  let best = 0;
  let found = [];
  for (const s of students) {
    const nt = clean(s.name).split(' ').filter(Boolean);
    const matched = qt.filter((t) => nt.some((n) => n === t || (t.length >= 4 && n.startsWith(t))));
    const score = matched.length;
    if (!score) continue;
    // every word of the question that is a name word should be used: "riya das" beats "riya" alone
    if (score > best) {
      best = score;
      found = [s];
    } else if (score === best) found.push(s);
  }
  return found;
}

// The AI may already have worked out the month and batches; use those, otherwise read them from the words.
const monthIn = (q, ctx, current) => (ctx.forceMonth ? { month: ctx.forceMonth, said: true } : monthOf(q, current));
const batchesIn = (q, ctx) => (ctx.forceBatches ? ctx.data.batches.filter((b) => ctx.forceBatches.includes(b.id)) : batchesOf(q, ctx.data.batches));

// ---------- formatting ----------

const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const names = (bs) => bs.map((b) => b.name).join(', ');
const when = (m) => monthLabel(m);
const MAX_ROWS = 12;

function rowsOut(rows, month) {
  return rows.slice(0, MAX_ROWS).map((r) => ({ studentId: r.student.id, name: r.student.name, sub: r.sub, amount: r.amount, month }));
}
const more = (n) => (n > MAX_ROWS ? `…and ${n - MAX_ROWS} more. The Due tab lists everyone.` : '');

// ---------- the answers ----------

function collected(q, ctx) {
  const today = ctx.today;
  let period;
  if (has(q, /\byesterday\b/)) period = periodOf('day', addDays(today, -1));
  else if (has(q, /\blast week\b/)) period = periodOf('week', addDays(today, -7));
  else if (has(q, /\b(this )?week\b/)) period = periodOf('week', today);
  else if (has(q, /\b(this )?year\b/)) period = periodOf('year', today);
  else if (has(q, /\b(today|aaj|now)\b/)) period = periodOf('day', today);
  else {
    const m = monthIn(q, ctx, today.slice(0, 7));
    period = m.said || has(q, /\bmonth\b/) ? periodOf('month', `${m.month}-01`) : periodOf('day', today);
  }
  const batches = batchesIn(q, ctx);
  const s = summarise(ctx.data, period, 'all');
  let total = s.total;
  let count = s.count;
  let what = '';
  if (batches.length) {
    const ids = new Set(batches.map((b) => b.id));
    const rows = s.rows.filter((r) => r.batch && ids.has(r.batch.id));
    total = rows.reduce((t, r) => t + r.payment.amount, 0);
    count = rows.length;
    what = ` from ${names(batches)}`;
  }
  const label = period.kind === 'day' ? (period.start === today ? 'today' : period.start === addDays(today, -1) ? 'yesterday' : `on ${period.label}`) : /^This /.test(period.label) ? period.label.toLowerCase() : `in ${period.label}`;
  if (!count) return { text: `Nothing has been collected${what} ${label} yet.` };
  const split = !batches.length && s.batches.length > 1 ? ` Most of it came from ${s.batches[0].batch.name} (${rupees(s.batches[0].amount)}).` : '';
  return { text: `You collected ${rupees(total)}${what} ${label} from ${plural(count, 'payment')}.${split}` };
}

function pending(q, ctx) {
  const { month } = monthIn(q, ctx, ctx.month);
  const v = monthView(ctx.data, month);
  const batches = batchesIn(q, ctx);
  const sel = batches.length ? v.batches.filter((b) => batches.some((x) => x.id === b.batch.id)) : v.batches;
  const pend = sel.reduce((t, b) => t + b.pending, 0);
  const got = sel.reduce((t, b) => t + b.collected, 0);
  const owing = sel.reduce((t, b) => t + b.dueCount, 0);
  const of = batches.length ? ` for ${names(batches)}` : '';
  if (!pend) return { text: `Nothing is pending${of} for ${when(month)}. Everyone has paid.` };
  return { text: `${rupees(pend)} is still to come${of} for ${when(month)}, from ${plural(owing, 'student')}. ${rupees(got)} has been received so far, out of ${rupees(got + pend)} expected.` };
}

function whoOwes(q, ctx) {
  const m = monthIn(q, ctx, ctx.month);
  const batches = batchesIn(q, ctx);
  const ids = new Set(batches.map((b) => b.id));
  const of = batches.length ? ` in ${names(batches)}` : '';

  if (has(q, /\b(old|overdue|earlier|previous|past|all months|ago)\b/) && !has(q, /\b(last|previous) month\b/)) {
    const list = dueList(ctx.data, ctx.month).filter((d) => d.months.length > 1 || d.months[0] < ctx.month).filter((d) => !batches.length || ids.has(d.batch.id));
    if (!list.length) return { text: `Nobody has dues from earlier months${of}.` };
    const total = list.reduce((t, d) => t + d.amount, 0);
    return {
      text: `${plural(list.length, 'student')} ${list.length === 1 ? 'has' : 'have'} dues from earlier months${of}, ${rupees(total)} in all.`,
      items: rowsOut(list.map((d) => ({ student: d.student, sub: `${d.batch.name} · ${d.months.length} month${d.months.length === 1 ? '' : 's'}`, amount: d.amount })), ctx.month),
      hint: more(list.length),
    };
  }

  const v = monthView(ctx.data, m.month);
  const sel = v.batches.filter((b) => !batches.length || ids.has(b.batch.id));
  const owing = sel.flatMap((b) => b.rows.filter((r) => r.owes).map((r) => ({ student: r.student, sub: `${b.batch.name}${r.status === 'part' ? ' · part paid' : ''}`, amount: r.balance })));
  if (!owing.length) return { text: `Everyone${of} has paid for ${when(m.month)}.` };
  const total = owing.reduce((t, r) => t + r.amount, 0);
  owing.sort((a, b) => b.amount - a.amount || a.student.name.localeCompare(b.student.name));
  return {
    text: `${plural(owing.length, 'student')}${of} ${owing.length === 1 ? 'has' : 'have'} not paid in full for ${when(m.month)}, ${rupees(total)} in all.`,
    items: rowsOut(owing, m.month),
    hint: more(owing.length),
  };
}

function whoPaid(q, ctx) {
  const m = monthIn(q, ctx, ctx.month);
  const batches = batchesIn(q, ctx);
  const ids = new Set(batches.map((b) => b.id));
  const of = batches.length ? ` in ${names(batches)}` : '';
  const v = monthView(ctx.data, m.month);
  const paid = v.batches.filter((b) => !batches.length || ids.has(b.batch.id)).flatMap((b) => b.rows.filter((r) => r.settled && r.received > 0).map((r) => ({ student: r.student, sub: b.batch.name, amount: r.received })));
  if (!paid.length) return { text: `Nobody${of} has paid in full for ${when(m.month)} yet.` };
  const total = paid.reduce((t, r) => t + r.amount, 0);
  return { text: `${plural(paid.length, 'student')}${of} ${paid.length === 1 ? 'has' : 'have'} paid for ${when(m.month)}, ${rupees(total)} in all.`, items: rowsOut(paid, m.month), hint: more(paid.length).replace('The Due tab lists everyone.', 'The Collected tab lists them all.') };
}

function studentStatus(s, q, ctx) {
  const m = monthIn(q, ctx, ctx.month);
  const { data } = ctx;
  const known = new Set((data.allBatches || data.batches).map((b) => b.id));
  const batches = data.allBatches || data.batches;
  const batch = batches.find((b) => b.id === batchAt(s, m.month, known)) || batches.find((b) => b.id === s.batch_id);
  const fee = feeOn(s, batches, m.month);
  const rows = data.payments.filter((p) => p.student_id === s.id && p.month === m.month);
  const ms = monthStatus(rows, fee);
  const where = batch ? ` (${batch.name})` : '';
  let text;
  if (s.joined_month > m.month && !rows.length) text = `${s.name} joined in ${when(s.joined_month)}, so nothing is due for ${when(m.month)}.`;
  else if (ms.status === 'paid') text = `Yes. ${s.name}${where} has paid ${rupees(ms.received)} for ${when(m.month)}${ms.last?.paid_on ? `, on ${dateLabel(ms.last.paid_on)}` : ''}.`;
  else if (ms.status === 'part') text = `Partly. ${s.name}${where} has paid ${rupees(ms.received)} of ${rupees(fee)} for ${when(m.month)}. ${rupees(ms.balance)} is still to pay.`;
  else text = `No. ${s.name}${where} has not paid for ${when(m.month)}. ${rupees(fee)} is due.`;
  const old = dueList(data, ctx.month).find((d) => d.student.id === s.id);
  if (old && !(old.months.length === 1 && old.months[0] === m.month) && old.months.some((x) => x !== m.month)) {
    text += ` Overall ${s.name.split(' ')[0]} owes ${rupees(old.amount)} for ${plural(old.months.length, 'month')} (${old.months.map((x) => monthLabel(x).split(' ')[0].slice(0, 3)).join(', ')}).`;
  }
  const last = data.payments.filter((p) => p.student_id === s.id).sort((a, b) => (b.paid_on || '').localeCompare(a.paid_on || ''))[0];
  if (last && ms.status !== 'paid') text += ` Last payment: ${rupees(last.amount)} on ${dateLabel(last.paid_on)}.`;
  return { text, items: [{ studentId: s.id, name: s.name, sub: 'Open to record a payment', amount: null, month: m.month }] };
}

function counts(q, ctx) {
  const act = ctx.data.students.filter((s) => s.active);
  const v = monthView(ctx.data, ctx.month);
  const bits = v.batches.filter((b) => b.total).map((b) => `${b.batch.name}: ${b.total}`);
  return { text: `You have ${plural(act.length, 'active student')} across ${plural(v.batches.length, 'batch', 'batches')}. ${bits.join(' · ')}` };
}

// ---------- the front door ----------

function feeList(q, ctx) {
  const batches = batchesIn(q, ctx);
  const list = batches.length ? batches : ctx.data.batches;
  if (!list.length) return { text: 'There are no batches yet.' };
  return { text: list.map((b) => `${b.name}: ${rupees(feeFor(b, ctx.month))} a month`).join('\n') };
}

function pickStudent(list, c, month) {
  const batches = c.data.allBatches || c.data.batches;
  return {
    text: `I found ${list.length} students with that name. Which one do you mean?`,
    items: list.map((s) => ({ studentId: s.id, name: s.name, sub: batches.find((b) => b.id === s.batch_id)?.name || '', amount: null, month, ask: true })),
  };
}

// Runs what the AI understood ({ intent, month, period, batches (ids), student, help_id }) on the phone's own data.
// Returns null when the intent has no local answer (the AI's own reply is used then).
export function fromIntent(p, ctx) {
  const today = ctx.today;
  const c = { ...ctx, month: ctx.month || today.slice(0, 7), forceMonth: /^\d{4}-\d{2}$/.test(p.month || '') ? p.month : null, forceBatches: p.batches?.length ? p.batches : null };
  const PERIOD = { today: 'today', yesterday: 'yesterday', this_week: 'this week', last_week: 'last week', this_month: 'this month', last_month: 'last month', this_year: 'this year' };
  switch (p.intent) {
    case 'unpaid':
      return whoOwes('who has not paid', c);
    case 'old_dues':
      return whoOwes('who has old dues', c);
    case 'paid':
      return whoPaid('who has paid', c);
    case 'pending':
      return pending('how much is pending', c);
    case 'collected':
      return collected(`collected ${PERIOD[p.period] || (c.forceMonth ? 'this month' : 'today')}`, c);
    case 'student_status': {
      const found = studentsOf(clean(p.student), c.data.students, c.data.allBatches || c.data.batches);
      if (!found.length) return { text: `I could not find a student called "${String(p.student || '').slice(0, 40)}". Try the first name, or check the spelling.` };
      if (found.length > 1) return pickStudent(found.slice(0, 6), c, c.forceMonth || c.month);
      return studentStatus(found[0], '', c);
    }
    case 'fees':
      return feeList('', c);
    case 'count':
      return counts('', c);
    case 'help': {
      const e = HELP.find((x) => x.id === p.help_id);
      return e ? { text: e.text, title: e.title } : null;
    }
    default:
      return null;
  }
}

const HI = /^(hi|hello|hey|namaste|hii+|good (morning|afternoon|evening))\b/;
const THANKS = /^(thanks|thank you|thx|ok thanks|great|nice|cool|awesome|perfect)\b/;

export function answer(question, ctx) {
  const q = clean(question);
  if (!q) return null;
  if (has(q, THANKS)) return { text: 'You are welcome! Ask me anything else about the register.' };
  if (has(q, HI)) return { text: 'Hello! Ask me about fees (who has paid, how much is collected or pending) or how to do something in the app.' };
  if (has(q, /\b(what can you do|what do you do|what can i ask|help me|what all)\b/) || q === 'help') {
    return { text: 'I can tell you who has or has not paid (for any month or class), how much was collected today, this week or this month, how much is still to come, whether a particular student paid, and how to use any part of the app.' };
  }
  const data = ctx.data;
  const c = { ...ctx, month: ctx.month || ctx.today.slice(0, 7) };

  const howTo = (has(q, /^(how|where|why|what is|what s|what does|what do|what are|explain|help|can i|can we|is there|tell me about)\b/) && !has(q, /^how (much|many)\b/)) || has(q, /\b(how (do|can|to|should)|how does|what does .* do|what is .*\b(button|option|tab|feature|thing))\b/);
  const money = has(q, /\bhow much\b|\btotal\b|\bamount\b|\bsum\b/);
  const listy = has(q, /\b(who|which|list|show|name|names|everyone|anyone|students? (who|that))\b/);
  const negative = has(q, /\b((not|isn t|isnt|aren t|arent|doesn t|doesnt|don t|dont|didn t|didnt|haven t|havent|hasn t|hasnt|won t|wont|yet to|never) (paying|pay|paid|given|cleared)|late payers?|late fees?|not paid|haven t paid|hasn t paid|havent paid|hasnt paid|didn t pay|didnt pay|unpaid|yet to pay|not given|not yet paid|still to pay|owe|owes|owing|dues?|pending|overdue|defaulters?|remaining|not cleared)\b/);
  const positive = has(q, /\b(paid|cleared|given|settled|completed)\b/);

  // a question that is plainly "how do I ..." goes to the help text, unless it is asking for numbers
  if (howTo && !money) {
    const h = helpMatches(question);
    if (h.length) return { text: h[0].text, title: h[0].title, more: h.slice(1).map((x) => x.title) };
  }

  // a named student
  const students = studentsOf(q, data.students, data.allBatches || data.batches);
  if (students.length === 1 && !(listy && (negative || positive) && has(q, /\b(who|which|list)\b/))) return studentStatus(students[0], q, c);
  if (students.length > 1 && !has(q, /\b(who|which|list)\b/)) {
    // several students share the name: say so, and mention a surname that matched nobody ("Arnab Roy" when there is no Roy)
    const words = q.split(' ').filter((t) => t.length >= 3 && !STOP.has(t) && !MONTHS.includes(t) && !(t in ABBR));
    const known = students.flatMap((s) => clean(s.name).split(' '));
    const miss = words.filter((t) => !known.some((n) => n === t || (t.length >= 4 && n.startsWith(t))));
    const batches = data.allBatches || data.batches;
    const shown = students.slice(0, 8);
    const who = students.length > 8 ? `${students.length} students` : `${students.length} students`;
    return {
      text: miss.length ? `I could not find a student called "${words.join(' ')}". ${who} match "${words.filter((t) => !miss.includes(t)).join(' ')}". Which one do you mean?` : `I found ${who} with that name. Which one do you mean?`,
      items: shown.map((s) => ({ studentId: s.id, name: s.name, sub: batches.find((b) => b.id === s.batch_id)?.name || '', amount: null, month: c.month, ask: true })),
      hint: students.length > 8 ? `\u2026and ${students.length - 8} more. Type the full name to narrow it down.` : '',
    };
  }

  if (money && has(q, /\b(collect|collected|received|receive|earn|earned|income|came|got)\b/) && !has(q, /\b(yet|still|pending|remaining|due|left|expected)\b/)) return collected(q, c);
  if (money && negative) return pending(q, c);
  if (money && has(q, /\b(yet to|still|remaining|left|expected|come)\b/)) return pending(q, c);
  if (has(q, /\b(collected|collection|received|earned|income)\b/) && has(q, /\b(today|yesterday|week|month|year|aaj)\b/) && !listy) return collected(q, c);
  if (negative && (listy || has(q, /\bstudents?\b/) || !positive)) return whoOwes(q, c);
  if (positive && (listy || has(q, /\bstudents?\b/))) return whoPaid(q, c);
  if (has(q, /\bhow many\b/)) {
    if (negative) return whoOwes(q, c);
    if (positive) return whoPaid(q, c);
    return counts(q, c);
  }
  if (has(q, /\b(fee|fees)\b/) && has(q, /\b(what|how much|rate|amount|per month|monthly|kitna)\b/) && !students.length) return feeList(q, c);
  if (money) return pending(q, c);

  const h = helpMatches(question);
  if (h.length) return { text: h[0].text, title: h[0].title, more: h.slice(1).map((x) => x.title) };
  return null;
}

export const SUGGESTIONS = [
  'Who hasn’t paid this month?',
  'How much did I collect today?',
  'How much is yet to come?',
  'How many new applications?',
  'How was the last test?',
  'How do I record a part payment?',
];
