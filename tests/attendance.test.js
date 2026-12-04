import { describe, expect, it } from 'vitest';
import { attendanceMessage, batchMonth, shortDay, studentMonth, studentMonths } from '../src/lib/attendance.js';

const s1 = { id: 's1', name: 'Aarav Das', batch_id: 'b1', joined_month: '2026-01-01', active: true };
const s2 = { id: 's2', name: 'Riya Sen', batch_id: 'b1', joined_month: '2026-12-01', active: true };
const s3 = { id: 's3', name: 'Kabir Roy', batch_id: 'b2', joined_month: '2026-01-01', active: true };
const day = (batch_id, held_on, absent = [], held = true) => ({ id: batch_id + held_on, batch_id, held_on, held, absent });
const days = [
  day('b1', '2026-11-26'), day('b1', '2026-11-27', ['s1']),
  day('b1', '2026-12-01'), day('b1', '2026-12-02', ['s1', 's2']), day('b1', '2026-12-03', ['s1']), day('b1', '2026-12-04', [], false),
  day('b2', '2026-12-02', ['s3']),
];

describe('attendance maths', () => {
  it('counts present as held minus absent', () => {
    expect(studentMonth(days, s1, '2026-12')).toMatchObject({ held: 3, present: 1, absent: 2, pct: 33.3, absentDates: ['2026-12-02', '2026-12-03'] });
  });
  it('ignores no-class days and other batches', () => {
    expect(studentMonth(days, s3, '2026-12')).toMatchObject({ held: 1, absent: 1, pct: 0 });
  });
  it('does not count classes before the student joined', () => {
    expect(studentMonth(days, s2, '2026-11').held).toBe(0);
    expect(studentMonth(days, s2, '2026-12')).toMatchObject({ held: 3, absent: 1 });
  });
  it('lists months newest first, only those with classes', () => {
    expect(studentMonths(days, s1).map((m) => m.month)).toEqual(['2026-12', '2026-11']);
  });
  it('batch month skips students with nothing to attend and inactive ones', () => {
    const rows = batchMonth(days, [s1, s2, { ...s1, id: 'x', active: false }], '2026-11');
    expect(rows.map((r) => r.student.id)).toEqual(['s1']);
  });
  it('no classes at all gives no percentage', () => {
    expect(studentMonth([], s1, '2026-12').pct).toBeNull();
  });
});

describe('parent message', () => {
  it('English, with absent dates', () => {
    const t = attendanceMessage('en', { name: 'Aarav Das', month: '2026-12', stat: studentMonth(days, s1, '2026-12') });
    expect(t).toBe('Attendance for Aarav Das · December 2026\nClasses held: 3\nPresent: 1 day · Absent: 2 days\nAttendance: 33.3%\nAbsent on: 2 Dec, 3 Dec');
  });
  it('Bengali', () => {
    const t = attendanceMessage('bn', { name: 'Aarav Das', month: '2026-12', stat: studentMonth(days, s1, '2026-12') });
    expect(t).toMatch(/^Aarav Das-এর উপস্থিতি · ডিসেম্বর 2026/);
    expect(t).toMatch(/উপস্থিত: 1 দিন · অনুপস্থিত: 2 দিন/);
    expect(t).toMatch(/অনুপস্থিত ছিল: 2 ডিসেম্বর, 3 ডিসেম্বর/);
  });
  it('full attendance gets a cheerful line', () => {
    const t = attendanceMessage('en', { name: 'Riya', month: '2026-11', stat: { held: 2, present: 2, absent: 0, pct: 100, absentDates: [] } });
    expect(t).toMatch(/No absences this month/);
    expect(shortDay('2026-12-09')).toBe('9 Dec');
  });
});
