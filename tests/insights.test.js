import { describe, expect, it } from 'vitest';
import { monthReport, rankingText, reportText, studentTrend, weakAlerts } from '../src/lib/insights.js';

const b1 = { id: 'b1', name: 'Class 11 Bio', fee: 1000, fee_history: null, deleted_at: null };
const b2 = { id: 'b2', name: 'Class 12 Bio', fee: 1200, fee_history: null, deleted_at: null };
const st = (id, name, batch_id, joined = '2026-01-01', active = true) => ({ id, name, batch_id, joined_month: joined, active, deleted_at: null });
const students = [st('s1', 'Aarav Das', 'b1'), st('s2', 'Riya Sen', 'b1'), st('s3', 'Kabir Roy', 'b2'), st('s4', 'Meera Ghosh', 'b2', '2026-11-01'), st('s5', 'Old Boy', 'b1', '2026-01-01', false)];
const pay = (student_id, month, amount) => ({ id: student_id + month, student_id, month, amount, paid_on: month + '-05', note: '', settled: true });
const data = {
  batches: [b1, b2], allBatches: [b1, b2], students,
  payments: [pay('s1', '2026-11', 1000), pay('s1', '2026-10', 1000), pay('s3', '2026-11', 1200), pay('s3', '2026-10', 1200)],
};
const exam = (id, batch_id, name, total, held_on) => ({ id, batch_id, name, total, held_on, created_at: held_on });
const exams = [exam('e1', 'b1', 'UT-1', 50, '2026-10-10'), exam('e2', 'b1', 'UT-2', 50, '2026-11-10'), exam('e3', 'b1', 'UT-3', 50, '2026-11-25'), exam('e4', 'b2', 'Mock', 100, '2026-11-20')];
const mk = (exam_id, student_id, score, absent = false) => ({ exam_id, student_id, score, absent });
const marks = [
  mk('e1', 's1', 45), mk('e2', 's1', 40), mk('e3', 's1', 30), // falling 90 -> 80 -> 60
  mk('e1', 's2', 15), mk('e2', 's2', 18), mk('e3', 's2', 10), // low twice
  mk('e4', 's3', 70), mk('e4', 's4', null, true),
];
const apps = [
  { id: 'a1', student_name: 'A', class: '11', status: 'enrolled', created_at: '2026-11-03T05:00:00Z', referred_from: 'Friend' },
  { id: 'a2', student_name: 'B', class: '11', status: 'new', created_at: '2026-11-04T05:00:00Z', referred_from: 'Friend' },
  { id: 'a3', student_name: 'C', class: '12', status: 'counselled', created_at: '2026-11-28T05:00:00Z', referred_from: 'Teacher' },
  { id: 'a4', student_name: 'D', class: '12', status: 'new', created_at: '2026-10-28T05:00:00Z' },
];

describe('student trend', () => {
  it('lists a student’s tests in order with the class average', () => {
    const t = studentTrend('s1', students[0], exams, marks);
    expect(t.map((x) => x.exam.name)).toEqual(['UT-1', 'UT-2', 'UT-3']);
    expect(t.map((x) => x.pct)).toEqual([90, 80, 60]);
    expect(t[0].classPct).toBe(60);
    expect(t[0].rank).toBe(1);
  });
  it('marks absence', () => {
    const t = studentTrend('s4', students[3], exams, marks);
    expect(t[0]).toMatchObject({ absent: true, pct: null });
  });
});

describe('needs attention', () => {
  it('finds falling and low students, worst first', () => {
    const a = weakAlerts({ data, exams, marks });
    expect(a.map((x) => x.student.name)).toEqual(['Riya Sen', 'Aarav Das']);
    expect(a[0].reasons[0]).toMatch(/below 40%/);
    expect(a[1].reasons[0]).toMatch(/falling: 90% → 80% → 60%/);
  });
  it('skips inactive students and ones with a single test', () => {
    expect(weakAlerts({ data, exams, marks }).some((x) => x.student.id === 's5' || x.student.id === 's3')).toBe(false);
  });
});

describe('ranking message', () => {
  it('is ready to paste', () => {
    const t = rankingText(exams[1], 'Class 11 Bio', students.filter((s) => s.batch_id === 'b1'), marks.filter((m) => m.exam_id === 'e2'));
    expect(t).toMatch(/^🏆 UT-2 · Class 11 Bio/);
    expect(t).toMatch(/1\. Aarav Das - 40\/50 \(80%\)/);
    expect(t).toMatch(/2\. Riya Sen - 18\/50 \(36%\)/);
  });
});

describe('monthly report', () => {
  const r = monthReport({ data, apps, exams, marks, month: '2026-11', today: '2026-12-03' });
  it('fees by batch', () => {
    expect(r.fees.collected).toBe(2200);
    expect(r.fees.byBatch.map((b) => b.name)).toEqual(['Class 11 Bio', 'Class 12 Bio']);
    expect(r.fees.due).toBeGreaterThan(0);
    expect(r.fees.topOwing[0].owes).toBeGreaterThan(0);
  });
  it('admissions of the month only', () => {
    expect(r.admissions.total).toBe(3);
    expect(r.admissions.byStatus).toMatchObject({ enrolled: 1, new: 1, counselled: 1 });
    expect(r.admissions.bySource[0]).toEqual({ k: 'Friend', n: 2 });
    expect(r.admissions.waiting).toBe(2);
  });
  it('tests held that month', () => {
    expect(r.tests.map((t) => t.name)).toEqual(['UT-2', 'Mock', 'UT-3']);
    const ut3 = r.tests.find((t) => t.name === 'UT-3');
    expect(ut3).toMatchObject({ taken: 2, below: 1, top: { name: 'Aarav Das', score: 30 } });
  });
  it('students and notes', () => {
    expect(r.students).toMatchObject({ active: 4, inactive: 1 });
    expect(r.students.joined.map((j) => j.name)).toEqual(['Meera Ghosh']);
    expect(r.notes.join(' ')).toMatch(/Most still to collect/);
    expect(r.notes.join(' ')).toMatch(/waited more than 3 days/);
    expect(r.notes.join(' ')).toMatch(/2 students need attention/);
  });
  it('reads as plain text for Telegram', () => {
    const t = reportText(r);
    expect(t).toMatch(/Monthly report · November 2026/);
    expect(t).toMatch(/ADMISSIONS/);
    expect(t).toMatch(/TESTS/);
    expect(t).toMatch(/NEEDS ATTENTION/);
    expect(t.length).toBeLessThan(4000);
  });
  it('copes with nothing at all', () => {
    const e = monthReport({ data: { batches: [], allBatches: [], students: [], payments: [] }, month: '2026-11', today: '2026-12-03' });
    expect(e.fees.rate).toBeNull();
    expect(reportText(e)).toMatch(/No new applications/);
  });
});
