// Numbers for the monthly report, the student marks trend and the "needs attention" list.
// Pure functions shared by the app and the server (Telegram summary), so imports end in .js.
import { dueList, monthView } from './calc.js';
import { addMonths, monthLabel } from './dates.js';
import { examStats, num, pct } from './marks.js';
import { absenceStreaks, attendanceSummary } from './attendance.js';

export const PASS_PCT = 40;
const round1 = (n) => Math.round(n * 10) / 10;
// applications are stamped in UTC; the teacher lives in India (UTC+5:30)
const dayOf = (iso) => new Date(Date.parse(iso) + 330 * 60000).toISOString().slice(0, 10);
const taken = (m) => m && !m.absent && m.score !== null && m.score !== undefined && m.score !== '' && Number.isFinite(Number(m.score));
const byDate = (a, b) => String(a.held_on).localeCompare(String(b.held_on)) || String(a.created_at || '').localeCompare(String(b.created_at || ''));

// ---------- marks ----------

// A student's tests in time order (their batch's tests), with the class average beside each, for a trend line.
export function studentTrend(studentId, student, exams, marks) {
  const mine = exams.filter((e) => e.batch_id === student.batch_id).sort(byDate);
  const out = [];
  for (const e of mine) {
    const all = marks.filter((m) => m.exam_id === e.id);
    const m = all.find((x) => x.student_id === studentId);
    if (!m) continue;
    const st = examStats(all);
    out.push({
      exam: e,
      absent: !!m.absent,
      score: taken(m) ? Number(m.score) : null,
      pct: taken(m) ? pct(m.score, e.total) : null,
      classPct: st.count ? pct(st.average, e.total) : null,
      rank: taken(m) ? st.rank.get(studentId) || null : null,
      of: st.count,
    });
  }
  return out;
}

// Students whose recent tests give cause for concern: low twice in a row, falling three tests running, or often absent.
export function weakAlerts({ data, exams, marks }) {
  const batchName = new Map((data.allBatches || data.batches).map((b) => [b.id, b.name]));
  const marksBy = new Map();
  for (const m of marks) {
    if (!marksBy.has(m.exam_id)) marksBy.set(m.exam_id, []);
    marksBy.get(m.exam_id).push(m);
  }
  const out = [];
  for (const s of data.students) {
    if (!s.active) continue;
    const last = exams.filter((e) => e.batch_id === s.batch_id).sort(byDate).slice(-4)
      .map((e) => ({ e, m: (marksBy.get(e.id) || []).find((x) => x.student_id === s.id) }))
      .filter((x) => x.m);
    if (last.length < 2) continue;
    const ps = last.map(({ e, m }) => (taken(m) ? pct(m.score, e.total) : null));
    const reasons = [];
    let level = 0;
    const real = ps.filter((p) => p !== null);
    if (real.length >= 2 && real.slice(-2).every((p) => p < PASS_PCT)) {
      reasons.push(`below ${PASS_PCT}% in the last two tests (${num(real.slice(-2)[0])}%, ${num(real.slice(-1)[0])}%)`);
      level = 2;
    }
    const r3 = real.slice(-3);
    if (real.length >= 3 && r3[0] > r3[1] && r3[1] > r3[2] && r3[0] - r3[2] >= 10) {
      reasons.push(`marks falling: ${r3.map((p) => num(p) + '%').join(' → ')}`);
      level = Math.max(level, 1);
    }
    const lastThree = ps.slice(-3);
    if (lastThree.length >= 3 && lastThree.filter((p) => p === null).length >= 2) {
      reasons.push('absent from 2 of the last 3 tests');
      level = Math.max(level, 1);
    }
    if (reasons.length) out.push({ student: s, batchName: batchName.get(s.batch_id) || '', reasons, level, recent: ps });
  }
  return out.sort((a, b) => b.level - a.level || a.student.name.localeCompare(b.student.name));
}

// A ranking written as a message ("🏆 Unit Test 1 · Class 12 Bio"), for WhatsApp or anywhere.
export function rankingText(exam, batchName, students, marks, limit = 15) {
  const name = new Map(students.map((s) => [s.id, s.name]));
  const st = examStats(marks.filter((m) => name.has(m.student_id)));
  const rows = marks.filter((m) => taken(m) && name.has(m.student_id)).sort((a, b) => Number(b.score) - Number(a.score));
  const lines = rows.slice(0, limit).map((m) => `${st.rank.get(m.student_id)}. ${name.get(m.student_id)} - ${num(m.score)}/${num(exam.total)} (${num(pct(m.score, exam.total))}%)`);
  const head = `🏆 ${exam.name}${batchName ? ` · ${batchName}` : ''}\nOut of ${num(exam.total)} · class average ${num(st.average)} · ${st.count} students`;
  return rows.length ? `${head}\n\n${lines.join('\n')}${rows.length > limit ? `\n…and ${rows.length - limit} more` : ''}` : `${head}\n\nNo marks entered yet.`;
}

// ---------- the monthly report ----------

export function monthReport({ data, apps = [], exams = [], marks = [], days = [], month, today }) {
  const v = monthView(data, month);
  const prev = monthView(data, addMonths(month, -1));
  const rate = (c, e) => (e > 0 ? round1((c / e) * 100) : null);
  const fees = {
    collected: v.collected,
    expected: v.expected,
    pending: v.pending,
    paid: v.paidCount,
    due: v.dueCount,
    rate: rate(v.collected, v.expected),
    prevCollected: prev.collected,
    prevRate: rate(prev.collected, prev.expected),
    byBatch: v.batches.filter((b) => b.total).map((b) => ({ id: b.batch.id, name: b.batch.name, students: b.total, collected: b.collected, pending: b.pending, paid: b.paidCount, due: b.dueCount, rate: rate(b.collected, b.collected + b.pending) })),
    topOwing: v.batches.flatMap((b) => b.rows.filter((r) => r.owes).map((r) => ({ name: r.student.name, batch: b.batch.name, owes: r.balance || 0, part: r.status === 'part' }))).sort((a, b) => b.owes - a.owes || a.name.localeCompare(b.name)).slice(0, 6),
  };
  const long = dueList(data, month).filter((d) => d.months.length >= 3);

  const inMonth = apps.filter((a) => dayOf(a.created_at).slice(0, 7) === month);
  const count = (list, key) => {
    const m = new Map();
    for (const a of list) m.set(a[key], (m.get(a[key]) || 0) + 1);
    return [...m.entries()].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n);
  };
  const waiting = apps.filter((a) => a.status === 'new' && today && dayOf(a.created_at) <= dayOfAgo(today, 3));
  const admissions = {
    total: inMonth.length,
    byStatus: { new: inMonth.filter((a) => a.status === 'new').length, counselled: inMonth.filter((a) => a.status === 'counselled').length, enrolled: inMonth.filter((a) => a.status === 'enrolled').length, dropped: inMonth.filter((a) => a.status === 'dropped').length },
    byClass: count(inMonth, 'class'),
    bySource: count(inMonth.filter((a) => a.referred_from), 'referred_from'),
    waiting: waiting.length,
  };

  const batchName = new Map((data.allBatches || data.batches).map((b) => [b.id, b.name]));
  const tests = exams.filter((e) => String(e.held_on).slice(0, 7) === month).sort(byDate).map((e) => {
    const ms = marks.filter((m) => m.exam_id === e.id);
    const st = examStats(ms);
    const scored = ms.filter(taken);
    const best = [...scored].sort((a, b) => Number(b.score) - Number(a.score))[0];
    const name = best && data.students.find((s) => s.id === best.student_id)?.name;
    return {
      id: e.id, name: e.name, batch: batchName.get(e.batch_id) || '', held_on: e.held_on, total: Number(e.total),
      taken: st.count, absent: ms.filter((m) => m.absent).length,
      average: st.count ? round1(st.average) : null, averagePct: st.count ? round1(pct(st.average, e.total)) : null,
      below: scored.filter((m) => pct(m.score, e.total) < PASS_PCT).length,
      top: best && name ? { name, score: Number(best.score) } : null,
    };
  });

  const students = {
    active: data.students.filter((s) => s.active).length,
    inactive: data.students.filter((s) => !s.active).length,
    left: data.students.filter((s) => !s.active && String(s.left_month || '').slice(0, 7) === month).map((s) => ({ name: s.name, batch: batchName.get(s.batch_id) || '' })),
    joined: data.students.filter((s) => String(s.joined_month).slice(0, 7) === month).map((s) => ({ name: s.name, batch: batchName.get(s.batch_id) || '' })),
  };

  const alerts = exams.length ? weakAlerts({ data, exams, marks }) : [];
  // attendance: batch rates, who missed most, and anyone who has missed their latest classes in a row
  const att = days.length ? attendanceSummary(days, data.students, data.allBatches || data.batches, month) : { byBatch: [], mostAbsent: [] };
  const streaks = days.length ? absenceStreaks(days, data.students, today) : [];
  const batchOfId = new Map((data.allBatches || data.batches).map((b) => [b.id, b.name]));
  for (const k of streaks) {
    const why = `absent from the last ${k.streak} classes in a row`;
    const hit = alerts.find((a) => a.student.id === k.student.id);
    if (hit) { hit.reasons.push(why); hit.level = 2; } else alerts.push({ student: k.student, batchName: batchOfId.get(k.student.batch_id) || '', reasons: [why], level: 2, recent: [] });
  }
  alerts.sort((a, b) => b.level - a.level || a.student.name.localeCompare(b.student.name));

  const notes = [];
  if (fees.rate !== null && fees.prevRate !== null && Math.abs(fees.rate - fees.prevRate) >= 5) notes.push(`Collection rate is ${fees.rate}%, ${fees.rate > fees.prevRate ? 'up' : 'down'} ${round1(Math.abs(fees.rate - fees.prevRate))} points from ${monthLabel(addMonths(month, -1))}.`);
  const worst = [...fees.byBatch].filter((b) => b.pending > 0).sort((a, b) => b.pending - a.pending)[0];
  if (worst) notes.push(`Most still to collect: ${worst.name}, ${worst.due} student${worst.due === 1 ? '' : 's'} (₹${worst.pending.toLocaleString('en-IN')}).`);
  if (long.length) notes.push(`${long.length} student${long.length === 1 ? ' owes' : 's owe'} 3 or more months: ${long.slice(0, 5).map((d) => d.student.name).join(', ')}${long.length > 5 ? '…' : ''}.`);
  if (students.left.length) notes.push(`${students.left.length} student${students.left.length === 1 ? '' : 's'} left this month: ${students.left.slice(0, 5).map((x) => x.name).join(', ')}${students.left.length > 5 ? '…' : ''}.`);
  const parts = fees.topOwing.filter((o) => o.part).length;
  if (parts) notes.push(`${parts} part payment${parts === 1 ? ' is' : 's are'} still waiting for the balance.`);
  if (admissions.waiting) notes.push(`${admissions.waiting} application${admissions.waiting === 1 ? ' has' : 's have'} waited more than 3 days with no counselling.`);
  if (exams.length) {
    const had = new Set(tests.map((t) => t.batch));
    const quiet = v.batches.filter((b) => b.total && exams.some((e) => e.batch_id === b.batch.id) && !had.has(b.batch.name)).map((b) => b.batch.name);
    if (quiet.length) notes.push(`No test was held this month for ${quiet.join(', ')}.`);
  }
  if (alerts.length) notes.push(`${alerts.length} student${alerts.length === 1 ? ' needs' : 's need'} attention (low or falling marks, or often absent).`);
  if (att.byBatch.length) { const lowest = [...att.byBatch].filter((b) => b.pct !== null).sort((a, b) => a.pct - b.pct)[0]; if (lowest && lowest.pct < 75) notes.push(`Attendance is low in ${lowest.name}: ${lowest.pct}%.`); }

  return { month, fees, longOverdue: long.map((d) => ({ name: d.student.name, months: d.months.length, amount: d.amount })), admissions, tests, students, attendance: { ...att, streaks: streaks.map((k) => ({ name: k.student.name, batch: batchOfId.get(k.student.batch_id) || '', streak: k.streak })) }, alerts: alerts.map((a) => ({ name: a.student.name, batch: a.batchName, reasons: a.reasons })), notes };
}

function dayOfAgo(today, n) {
  const d = new Date(today + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

// The same report as plain text, for Telegram.
export function reportText(r) {
  const rs = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  const L = [`📊 Monthly report · ${monthLabel(r.month)}`, ''];
  L.push('FEES', `Collected ${rs(r.fees.collected)} of ${rs(r.fees.expected)}${r.fees.rate !== null ? ` (${r.fees.rate}%)` : ''}`, `${r.fees.paid} paid · ${r.fees.due} due (${rs(r.fees.pending)})`);
  for (const b of r.fees.byBatch) L.push(`• ${b.name}: ${rs(b.collected)} collected, ${b.due} due`);
  if (r.fees.topOwing.length) L.push(`Biggest dues: ${r.fees.topOwing.slice(0, 5).map((o) => `${o.name} ${rs(o.owes)}`).join(', ')}`);
  L.push('', 'ADMISSIONS', r.admissions.total ? `${r.admissions.total} new application${r.admissions.total === 1 ? '' : 's'}: ${r.admissions.byStatus.enrolled} enrolled, ${r.admissions.byStatus.counselled} counselled, ${r.admissions.byStatus.new} not yet seen` : 'No new applications this month');
  if (r.admissions.byClass.length) L.push(`By class: ${r.admissions.byClass.map((c) => `${c.k} (${c.n})`).join(', ')}`);
  if (r.tests.length) {
    L.push('', 'TESTS');
    for (const t of r.tests) L.push(`• ${t.name} (${t.batch}): ${t.average === null ? 'no marks yet' : `average ${num(t.average)}/${num(t.total)} (${num(t.averagePct)}%), ${t.taken} took it${t.absent ? `, ${t.absent} absent` : ''}${t.below ? `, ${t.below} below ${PASS_PCT}%` : ''}`}`);
  }
  if (r.attendance.byBatch.length) {
    L.push('', 'ATTENDANCE');
    for (const b of r.attendance.byBatch) L.push(`• ${b.name}: ${num(b.pct)}% (${b.held} class${b.held === 1 ? '' : 'es'})`);
    if (r.attendance.mostAbsent.length) L.push(`Most absences: ${r.attendance.mostAbsent.map((a) => `${a.name} (${a.absent} of ${a.held})`).join(', ')}`);
    if (r.attendance.streaks.length) L.push(`Missing classes in a row: ${r.attendance.streaks.map((k) => `${k.name} (${k.streak})`).join(', ')}`);
  }
  L.push('', 'STUDENTS', `${r.students.active} active${r.students.joined.length ? ` · ${r.students.joined.length} joined this month` : ''}${r.students.left.length ? ` · ${r.students.left.length} left this month (${r.students.left.slice(0, 6).map((x) => x.name).join(', ')}${r.students.left.length > 6 ? '…' : ''})` : ''}${r.students.inactive ? ` · ${r.students.inactive} inactive in all` : ''}`);
  if (r.alerts.length) L.push('', 'NEEDS ATTENTION', ...r.alerts.slice(0, 6).map((a) => `• ${a.name} (${a.batch}): ${a.reasons.join('; ')}`));
  if (r.notes.length) L.push('', 'WORTH NOTING', ...r.notes.map((n) => `• ${n}`));
  return L.join('\n');
}
