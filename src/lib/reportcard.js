// One student's report card: recent test marks, attendance, fee status. Pure and shared by the app (print view, WhatsApp text)
// and the server (Telegram to the parent), so imports end in .js.
import { dueList } from './calc.js';
import { addMonths, monthLabel } from './dates.js';
import { studentTrend } from './insights.js';
import { num } from './marks.js';
import { monthOf, shortDay, studentMonth } from './attendance.js';

export function reportCard({ student, data, exams = [], marks = [], days = [], month, today, tests = 5 }) {
  const batch = (data.allBatches || data.batches).find((b) => b.id === student.batch_id);
  const trend = studentTrend(student.id, student, exams, marks).slice(-tests);
  const taken = trend.filter((t) => t.pct !== null);
  const avg = taken.length ? Math.round((taken.reduce((s, t) => s + t.pct, 0) / taken.length) * 10) / 10 : null;
  const att = [month, addMonths(month, -1), addMonths(month, -2)].map((m) => studentMonth(days, student, m)).filter((a) => a.held > 0);
  const owes = student.active ? dueList(data, month).find((d) => d.student.id === student.id) : null;
  return {
    name: student.name,
    batch: batch?.name || '',
    month,
    today,
    tests: trend.map((t) => ({ name: t.exam.name, date: t.exam.held_on, total: t.exam.total, score: t.score, pct: t.pct, classPct: t.classPct, rank: t.rank, of: t.of, absent: t.absent })),
    avgPct: avg,
    attendance: att,
    fees: { dueMonths: owes ? owes.months : [], amount: owes ? owes.amount : 0, partial: owes ? owes.partial : false },
  };
}

const BN_DIG = '০১২৩৪৫৬৭৮৯';
const L = {
  en: {
    title: (n, m) => `📋 Report card · ${n} · ${m}`,
    tests: 'TESTS', noTests: 'No test marks yet',
    test: (t) => (t.absent ? `• ${t.name}: absent` : `• ${t.name}: ${num(t.score)}/${num(t.total)} (${num(t.pct)}%)${t.rank ? ` · rank ${t.rank} of ${t.of}` : ''}${t.classPct !== null ? ` · class average ${num(t.classPct)}%` : ''}`),
    avg: (a) => `Average: ${num(a)}%`,
    att: 'ATTENDANCE', noAtt: 'No attendance recorded yet',
    attLine: (a) => `• ${monthLabel(a.month)}: present ${a.present} of ${a.held} days (${num(a.pct)}%)${a.absent ? `, absent ${a.absentDates.map((d) => shortDay(d)).join(', ')}` : ''}`,
    fees: 'FEES', paid: 'Paid up ✅',
    due: (f) => `${f.dueMonths.length} month${f.dueMonths.length === 1 ? '' : 's'} due (${f.dueMonths.map((m) => monthLabel(m)).join(', ')}): ₹${Number(f.amount).toLocaleString('en-IN')}${f.partial ? ' (balance after a part payment)' : ''}`,
  },
  bn: {
    title: (n, m) => `📋 রিপোর্ট কার্ড · ${n} · ${m}`,
    tests: 'পরীক্ষা', noTests: 'এখনও কোনো পরীক্ষার নম্বর নেই',
    test: (t) => (t.absent ? `• ${t.name}: অনুপস্থিত` : `• ${t.name}: ${num(t.score)}/${num(t.total)} (${num(t.pct)}%)${t.rank ? ` · র‍্যাঙ্ক ${t.of} জনের মধ্যে ${t.rank}` : ''}${t.classPct !== null ? ` · ক্লাসের গড় ${num(t.classPct)}%` : ''}`),
    avg: (a) => `গড়: ${num(a)}%`,
    att: 'উপস্থিতি', noAtt: 'এখনও উপস্থিতি লেখা হয়নি',
    attLine: (a) => `• ${monthLabel(a.month)}: ${a.held} দিনের মধ্যে ${a.present} দিন উপস্থিত (${num(a.pct)}%)${a.absent ? `, অনুপস্থিত ${a.absentDates.map((d) => shortDay(d, 'bn')).join(', ')}` : ''}`,
    fees: 'ফি', paid: 'সব ফি জমা আছে ✅',
    due: (f) => `${f.dueMonths.length} মাসের ফি বাকি (${f.dueMonths.map((m) => monthLabel(m)).join(', ')}): ₹${Number(f.amount).toLocaleString('en-IN')}`,
  },
};

export function reportCardText(rc, lang = 'en') {
  const t = L[lang === 'bn' ? 'bn' : 'en'];
  const out = [t.title(rc.name, monthLabel(rc.month)), `${rc.batch}`, '', t.tests];
  if (rc.tests.length) {
    out.push(...rc.tests.map(t.test));
    if (rc.avgPct !== null) out.push(t.avg(rc.avgPct));
  } else out.push(t.noTests);
  out.push('', t.att);
  out.push(...(rc.attendance.length ? rc.attendance.map(t.attLine) : [t.noAtt]));
  out.push('', t.fees, rc.fees.dueMonths.length ? t.due(rc.fees) : t.paid);
  return out.join('\n');
}
