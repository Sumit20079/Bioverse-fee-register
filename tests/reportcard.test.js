import { describe, expect, it } from 'vitest';
import { reportCard, reportCardText } from '../src/lib/reportcard';

const batch = { id: 'b1', name: 'Class 10 Science', fee: 800, fee_history: null };
const stu = (id, name) => ({ id, name, batch_id: 'b1', active: true, joined_month: '2026-10' });
const students = [stu('s1', 'Aarav Das'), stu('s2', 'Riya Sen')];
const data = { batches: [batch], allBatches: [batch], students, payments: [
  { id: 'p1', student_id: 's1', month: '2026-10', amount: 800, paid_on: '2026-10-05', settled: true },
  { id: 'p2', student_id: 's1', month: '2026-11', amount: 800, paid_on: '2026-11-05', settled: true },
  { id: 'p3', student_id: 's1', month: '2026-12', amount: 800, paid_on: '2026-12-05', settled: true },
] };
const exams = [
  { id: 'e1', batch_id: 'b1', name: 'Unit Test 1', total: 50, held_on: '2026-10-10' },
  { id: 'e2', batch_id: 'b1', name: 'Unit Test 2', total: 50, held_on: '2026-11-10' },
];
const marks = [
  { exam_id: 'e1', student_id: 's1', score: 45, absent: false }, { exam_id: 'e1', student_id: 's2', score: 30, absent: false },
  { exam_id: 'e2', student_id: 's1', score: 40, absent: false }, { exam_id: 'e2', student_id: 's2', score: null, absent: true },
];
const days = [
  { batch_id: 'b1', held_on: '2026-12-01', held: true, absent: ['s1'] },
  { batch_id: 'b1', held_on: '2026-12-02', held: true, absent: [] },
  { batch_id: 'b1', held_on: '2026-11-20', held: true, absent: [] },
];

describe('report card', () => {
  it('collects tests, attendance and fees for one student', () => {
    const rc = reportCard({ student: students[0], data, exams, marks, days, month: '2026-12', today: '2026-12-06' });
    expect(rc.tests.map((t) => [t.name, t.pct, t.rank])).toEqual([['Unit Test 1', 90, 1], ['Unit Test 2', 80, 1]]);
    expect(rc.avgPct).toBe(85);
    expect(rc.attendance.map((a) => [a.month, a.present, a.held])).toEqual([['2026-12', 1, 2], ['2026-11', 1, 1]]);
    expect(rc.fees.dueMonths).toEqual([]);
  });
  it('shows unpaid months and absence from a test', () => {
    const rc = reportCard({ student: students[1], data, exams, marks, days, month: '2026-12', today: '2026-12-06' });
    expect(rc.tests[1].absent).toBe(true);
    expect(rc.fees.dueMonths).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(rc.fees.amount).toBe(2400);
  });
  it('writes the text in English and Bengali', () => {
    const rc = reportCard({ student: students[0], data, exams, marks, days, month: '2026-12', today: '2026-12-06' });
    const en = reportCardText(rc);
    expect(en).toMatch(/Report card · Aarav Das · December 2026/);
    expect(en).toMatch(/Unit Test 1: 45\/50 \(90%\) · rank 1 of 2/);
    expect(en).toMatch(/December 2026: present 1 of 2 days \(50%\), absent 1 Dec/);
    expect(en).toMatch(/Paid up/);
    const bn = reportCardText(rc, 'bn');
    expect(bn).toMatch(/রিপোর্ট কার্ড · Aarav Das/);
    expect(bn).toMatch(/উপস্থিত/);
  });
  it('copes with a student who has nothing recorded', () => {
    const rc = reportCard({ student: stu('s9', 'New Kid'), data: { ...data, students: [...students, stu('s9', 'New Kid')] }, month: '2026-12', today: '2026-12-06' });
    const t = reportCardText(rc);
    expect(t).toMatch(/No test marks yet/);
    expect(t).toMatch(/No attendance recorded yet/);
  });
});
