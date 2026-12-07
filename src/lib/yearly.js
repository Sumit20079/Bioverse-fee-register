// Year-in-review numbers: fees by month and batch, students, admissions, tests and attendance.
// Pure and client-side. `kind` is 'calendar' (Jan–Dec) or 'academic' (Apr–Mar); `year` is the year it starts in.
import { monthView } from './calc.js';
import { addMonths, monthsBetween } from './dates.js';
import { studentMonth } from './attendance.js';
import { examStats, pct } from './marks.js';

const PASS_PCT = 40;
const round1 = (n) => Math.round(n * 10) / 10;
const dayOf = (iso) => new Date(Date.parse(iso) + 330 * 60000).toISOString().slice(0, 10);
const taken = (m) => m && !m.absent && m.score !== null && m.score !== undefined && m.score !== '' && Number.isFinite(Number(m.score));

export function yearRange(kind, year) {
  const start = kind === 'academic' ? `${year}-04` : `${year}-01`;
  const end = addMonths(start, 11);
  return { start, end, label: kind === 'academic' ? `${year}–${String(year + 1).slice(2)}` : String(year) };
}

// the year (of the given kind) that contains `month`
export function yearOf(kind, month) {
  const [y, m] = month.split('-').map(Number);
  return kind === 'academic' && m < 4 ? y - 1 : y;
}

export function yearSummary({ data, apps = [], exams = [], marks = [], days = [], kind = 'calendar', year, today }) {
  const { start, end, label } = yearRange(kind, year);
  const last = today && today.slice(0, 7) < end ? today.slice(0, 7) : end; // do not count months that have not happened
  const months = monthsBetween(start, last);
  const views = months.map((m) => ({ month: m, v: monthView(data, m) }));

  const byMonth = views.map(({ month, v }) => ({ month, collected: v.collected, expected: v.expected, pending: v.pending }));
  const collected = byMonth.reduce((t, m) => t + m.collected, 0);
  const expected = byMonth.reduce((t, m) => t + m.expected, 0);

  const allBatches = data.allBatches || data.batches;
  const byBatch = allBatches.map((b) => {
    let c = 0;
    let e = 0;
    let studentIds = new Set();
    for (const { v } of views) {
      const row = v.batches.find((x) => x.batch.id === b.id);
      if (!row) continue;
      c += row.collected;
      e += row.collected + row.pending;
      row.rows.forEach((r) => studentIds.add(r.student.id));
    }
    const exs = exams.filter((x) => x.batch_id === b.id && String(x.held_on).slice(0, 7) >= start && String(x.held_on).slice(0, 7) <= end);
    const scored = exs.flatMap((x) => marks.filter((m) => m.exam_id === x.id && taken(m)).map((m) => ({ ...m, total: Number(x.total) })));
    const passed = scored.filter((m) => pct(m.score, m.total) >= PASS_PCT).length;
    const avgs = exs.map((x) => examStats(marks.filter((m) => m.exam_id === x.id)).count ? pct(examStats(marks.filter((m) => m.exam_id === x.id)).average, x.total) : null).filter((n) => n !== null);
    let present = 0;
    let possible = 0;
    const roster = data.students.filter((s) => s.batch_id === b.id);
    for (const m of months) {
      for (const s of roster) {
        if (!s.active && String(s.left_month || '0000-00').slice(0, 7) < m) continue; // already gone that month
        const st = studentMonth(days, s, m);
        present += st.present;
        possible += st.held;
      }
    }
    return {
      id: b.id, name: b.name, students: studentIds.size, collected: c, expected: e, rate: e ? round1((c / e) * 100) : null,
      tests: exs.length, avgPct: avgs.length ? round1(avgs.reduce((t, n) => t + n, 0) / avgs.length) : null,
      passRate: scored.length ? round1((passed / scored.length) * 100) : null,
      attendance: possible ? round1((present / possible) * 100) : null,
    };
  }).filter((b) => b.students || b.tests || b.expected);

  const inRange = (m) => m >= start && m <= end;
  const ofYear = apps.filter((a) => inRange(dayOf(a.created_at).slice(0, 7)));
  const admissions = { total: ofYear.length, enrolled: ofYear.filter((a) => a.status === 'enrolled').length, dropped: ofYear.filter((a) => a.status === 'dropped').length };
  const students = {
    active: data.students.filter((s) => s.active).length,
    joined: data.students.filter((s) => inRange(String(s.joined_month).slice(0, 7))).length,
    left: data.students.filter((s) => !s.active && inRange(String(s.left_month || '').slice(0, 7))).length,
  };
  const bestMonth = byMonth.filter((m) => m.collected > 0).sort((a, b) => b.collected - a.collected)[0] || null;
  return { label, start, end, partial: last < end, byMonth, collected, expected, pending: Math.max(0, expected - collected), rate: expected ? round1((collected / expected) * 100) : null, byBatch, admissions, students, bestMonth };
}
