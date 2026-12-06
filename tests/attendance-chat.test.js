import { describe, expect, it } from 'vitest';
import { recordsIntent, runRecords, wantsRecords } from '../src/lib/assistant/records';
import { monthReport } from '../src/lib/insights';

const today = '2026-12-05';
const b11 = { id: 'b11', name: 'Class 11 Bio · Morning' };
const b12 = { id: 'b12', name: 'Class 12 Bio · Evening' };
const st = (id, name, batch_id, extra = {}) => ({ id, name, batch_id, active: true, joined_month: '2026-09', ...extra });
const data = {
  batches: [b11, b12],
  allBatches: [b11, b12],
  students: [st('s1', 'Aarav Das', 'b11'), st('s2', 'Riya Sen', 'b11'), st('s3', 'Kabir Roy', 'b12'), st('s4', 'Aditya Paul', 'b11'), st('s5', 'Aditya Saha', 'b11'),
    st('s6', 'Tara Bose', 'b12', { active: false, left_month: '2026-12' }), st('s7', 'Old Joe', 'b12', { active: false })],
};
const day = (batch_id, held_on, absent = [], held = true) => ({ batch_id, held_on, absent, held });
const days = [
  day('b11', '2026-12-05', ['s2']), day('b12', '2026-12-05', ['s3']),
  day('b11', '2026-12-04', ['s1', 's2']), day('b11', '2026-12-03', [], false),
  day('b11', '2026-12-02', ['s2']), day('b12', '2026-12-04', []),
];
const ctx = { data, today, apps: [], exams: [], marks: [], days };
const ask = (q) => {
  const p = recordsIntent(q, { today });
  return p && runRecords(p, ctx, q);
};

describe('attendance questions', () => {
  it('is recognised, but a test question stays a test question', () => {
    expect(wantsRecords('who was absent today')).toBe(true);
    expect(recordsIntent('who was absent today', { today }).intent).toBe('att_absent');
    expect(recordsIntent('who was absent in the last test', { today }).intent).toBe('exam_absent');
  });
  it('lists today’s absentees across batches', () => {
    const r = ask('who was absent today?');
    expect(r.text).toMatch(/^2 absent today/);
    expect(r.items.map((i) => i.name).sort()).toEqual(['Kabir Roy', 'Riya Sen']);
  });
  it('narrows to one batch and to yesterday', () => {
    const r = ask('who was absent yesterday in class 11');
    expect(r.items.map((i) => i.name).sort()).toEqual(['Aarav Das', 'Riya Sen']);
  });
  it('says when everyone came, nothing is marked, or it was a holiday', () => {
    expect(ask('who was absent yesterday in class 12').text).toMatch(/Everyone was present/);
    expect(ask('who was absent last week').text).toMatch(/not been marked/);
    expect(ask('who was absent last week').hint).toMatch(/last day marked was/i);
    expect(runRecords({ intent: 'att_absent', period: { start: '2026-12-03', end: '2026-12-03', label: 'x' }, batches: ['b11'] }, ctx, 'class 11').text).toMatch(/No class was held/);
  });
  it('without a day, uses the latest marked day', () => {
    const r = ask('who is absent');
    expect(r.text).toMatch(/absent today/);
  });
  it('answers for one student', () => {
    const r = ask('how many days was Riya absent this month');
    expect(r.text).toMatch(/Riya Sen in December 2026: present 0 of 3 days/);
    expect(r.text).toMatch(/Absent on 2 Dec, 4 Dec, 5 Dec/);
  });
  it('asks which student when the name is shared', () => {
    expect(ask('attendance of Aditya').items).toHaveLength(2);
  });
  it('ranks the lowest attendance', () => {
    const r = ask('who has the worst attendance this month');
    expect(r.items[0].name).toBe('Riya Sen');
  });
  it('works without any attendance', () => {
    const r = runRecords({ intent: 'att_absent' }, { ...ctx, days: [] }, 'who was absent');
    expect(r.text).toMatch(/No attendance has been marked/);
  });
});

describe('missing in a row', () => {
  it('lists students who missed 3+ classes in a row', () => {
    const c2 = { ...ctx, days: [day('b11', '2026-12-05', ['s2']), day('b11', '2026-12-04', ['s2']), day('b11', '2026-12-02', ['s2', 's1'])] };
    const p = recordsIntent('who has been absent continuously?', { today });
    expect(p.intent).toBe('att_streak');
    const r = runRecords(p, c2, 'x');
    expect(r.items.map((i) => i.name)).toEqual(['Riya Sen']);
    expect(r.items[0].sub).toMatch(/3 classes in a row/);
    expect(runRecords(p, { ...ctx, days: [day('b11', '2026-12-05', [])] }, 'x').text).toMatch(/Nobody has missed/);
  });
});

describe('students who left', () => {
  it('lists who left this month and mentions undated ones', () => {
    const r = ask('who left this month?');
    expect(r.items.map((i) => i.name)).toEqual(['Tara Bose']);
    expect(r.hint).toMatch(/1 more is marked Left with no date/);
  });
  it('says when nobody left', () => {
    expect(ask('did anyone leave last month').text).toMatch(/Nobody was marked as left in November 2026/);
  });
  it('does not hijack admissions or fee questions', () => {
    expect(recordsIntent('how many applications were dropped or left', { today }).intent).toMatch(/apps/);
    expect(recordsIntent('who has left fees pending', { today })).toBeNull();
  });
});

describe('monthly report', () => {
  it('names the students who left', () => {
    const r = monthReport({ data: { ...data, payments: [], allBatches: data.allBatches }, exams: [], marks: [], apps: [], month: '2026-12', today });
    expect(r.students.left.map((s) => s.name)).toEqual(['Tara Bose']);
    expect(r.notes.join(' ')).toMatch(/1 student left this month: Tara Bose/);
  });
});

import { absenceStreaks, attendanceSummary } from '../src/lib/attendance';
describe('absence streaks and report attendance', () => {
  const stu = [st('s1', 'Aarav Das', 'b11'), st('s2', 'Riya Sen', 'b11'), st('s3', 'Kabir Roy', 'b12')];
  const d = [day('b11', '2026-12-05', ['s2', 's1']), day('b11', '2026-12-04', ['s2', 's1']), day('b11', '2026-12-03', [], false), day('b11', '2026-12-02', ['s2']), day('b11', '2026-12-01', [])];
  it('counts classes missed one after another and skips holidays', () => {
    const k = absenceStreaks(d, stu, '2026-12-06');
    expect(k.map((x) => [x.student.name, x.streak, x.since])).toEqual([['Riya Sen', 3, '2026-12-02']]);
  });
  it('needs the latest class to be missed, and ignores days after today', () => {
    expect(absenceStreaks([...d, day('b11', '2026-12-06', [])], stu, '2026-12-06')).toEqual([]);
    expect(absenceStreaks([...d, day('b11', '2026-12-07', [])], stu, '2026-12-06')).toHaveLength(1);
  });
  it('summarises a month per batch', () => {
    const s = attendanceSummary(d, stu, [b11, b12], '2026-12');
    expect(s.byBatch).toEqual([{ name: b11.name, held: 4, students: 2, pct: 37.5 }]);
    expect(s.mostAbsent[0]).toEqual({ name: 'Riya Sen', absent: 3, held: 4 });
  });
  it('shows up in the report and its text', async () => {
    const { reportText } = await import('../src/lib/insights');
    const r = monthReport({ data: { batches: [b11], allBatches: [b11], students: stu.slice(0, 2), payments: [] }, days: d, month: '2026-12', today: '2026-12-06' });
    expect(r.attendance.streaks).toEqual([{ name: 'Riya Sen', batch: b11.name, streak: 3 }]);
    expect(r.alerts.map((a) => a.name)).toContain('Riya Sen');
    expect(reportText(r)).toMatch(/ATTENDANCE[\s\S]*37.5%[\s\S]*Missing classes in a row: Riya Sen \(3\)/);
  });
});
