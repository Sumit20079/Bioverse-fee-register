import { describe, expect, it } from 'vitest';
import { yearOf, yearRange, yearSummary } from './yearly.js';

const data = {
  batches: [{ id: 'b', name: 'Class 12', fee: 1000 }],
  students: [
    { id: 's1', batch_id: 'b', name: 'A', active: true, joined_month: '2026-04' },
    { id: 's2', batch_id: 'b', name: 'B', active: false, joined_month: '2026-04', left_month: '2026-07' },
  ],
  payments: [
    { id: 'p1', student_id: 's1', month: '2026-04', amount: 1000, paid_on: '2026-04-05', settled: true },
    { id: 'p2', student_id: 's1', month: '2026-05', amount: 1000, paid_on: '2026-05-05', settled: true },
  ],
};

describe('yearly summary', () => {
  it('knows the academic and calendar ranges', () => {
    expect(yearRange('academic', 2026)).toMatchObject({ start: '2026-04', end: '2027-03', label: '2026–27' });
    expect(yearRange('calendar', 2026)).toMatchObject({ start: '2026-01', end: '2026-12', label: '2026' });
    expect(yearOf('academic', '2026-02')).toBe(2025);
    expect(yearOf('academic', '2026-04')).toBe(2026);
    expect(yearOf('calendar', '2026-02')).toBe(2026);
  });
  it('adds up fees by month and batch', () => {
    const y = yearSummary({ data, kind: 'academic', year: 2026, today: '2026-06-10' });
    expect(y.partial).toBe(true);
    expect(y.byMonth.map((m) => m.month)).toEqual(['2026-04', '2026-05', '2026-06']);
    expect(y.collected).toBe(2000);
    expect(y.byBatch[0]).toMatchObject({ name: 'Class 12', collected: 2000 });
    expect(y.students).toMatchObject({ joined: 2, left: 1, active: 1 });
    expect(y.bestMonth.collected).toBe(1000);
  });
  it('counts tests, pass rate and attendance per batch', () => {
    const exams = [{ id: 'e', batch_id: 'b', total: 50, held_on: '2026-05-10' }];
    const marks = [{ exam_id: 'e', student_id: 's1', score: 40, absent: false }, { exam_id: 'e', student_id: 's2', score: 10, absent: false }];
    const days = [{ batch_id: 'b', held_on: '2026-05-04', held: true, absent: ['s2'] }, { batch_id: 'b', held_on: '2026-05-05', held: true, absent: [] }];
    const y = yearSummary({ data, exams, marks, days, kind: 'academic', year: 2026, today: '2026-06-10' });
    expect(y.byBatch[0].tests).toBe(1);
    expect(y.byBatch[0].passRate).toBe(50);
    expect(y.byBatch[0].avgPct).toBe(50);
    expect(y.byBatch[0].attendance).toBe(75);
  });
});
