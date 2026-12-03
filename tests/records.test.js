import { describe, expect, it } from 'vitest';
import { recordsIntent, runRecords, wantsRecords } from '../src/lib/assistant/records';
import { cleanIntent } from '../api/assistant.js';

const today = '2026-12-03';
const b11 = { id: 'b11', name: 'Class 11 Bio · Morning' };
const b12 = { id: 'b12', name: 'Class 12 Bio · Evening' };
const st = (id, name, batch_id) => ({ id, name, batch_id });
const data = { batches: [b11, b12], allBatches: [b11, b12], students: [st('s1', 'Aarav Das', 'b11'), st('s2', 'Riya Sen', 'b11'), st('s3', 'Kabir Roy', 'b12'), st('s4', 'Aditya Paul', 'b11'), st('s5', 'Aditya Saha', 'b11')] };
const app = (id, name, klass, status, created_at) => ({ id, student_name: name, class: klass, status, created_at });
const apps = [
  app('a1', 'Meera Ghosh', '11', 'new', '2026-12-03T02:00:00Z'),
  app('a2', 'Tanay Dey', '12', 'new', '2026-12-01T10:00:00Z'),
  app('a3', 'Ishita Rao', '11+NEET', 'counselled', '2026-11-20T10:00:00Z'),
  app('a4', 'Neel Basu', '11', 'enrolled', '2026-11-02T10:00:00Z'),
];
const exams = [
  { id: 'e1', batch_id: 'b11', name: 'UT-1', total: 50, held_on: '2026-11-10' },
  { id: 'e2', batch_id: 'b11', name: 'UT-2', total: 50, held_on: '2026-12-01' },
  { id: 'e3', batch_id: 'b12', name: 'Mock', total: 100, held_on: '2026-11-25' },
];
const mk = (exam_id, student_id, score, absent = false) => ({ exam_id, student_id, score, absent });
const marks = [mk('e1', 's1', 40), mk('e2', 's1', 45), mk('e2', 's2', 30), mk('e2', 's4', null, true), mk('e2', 's5', 20), mk('e3', 's3', 71)];
const ctx = { data, today, apps, exams, marks };
const ask = (q) => {
  const p = recordsIntent(q, { today });
  return p && runRecords(p, ctx, q);
};

describe('what counts as an admissions or test question', () => {
  it('knows fee questions from the rest', () => {
    expect(wantsRecords('how many applications came in')).toBe(true);
    expect(wantsRecords('what did Aarav score')).toBe(true);
    expect(wantsRecords('who has not paid')).toBe(false);
    expect(wantsRecords('did Aarav pay')).toBe(false);
  });
});

describe('admissions', () => {
  it('counts all and new applications', () => {
    expect(ask('how many applications are there').text).toMatch(/^4 applications\. 2 of them still new/);
    expect(ask('how many new applications').text).toMatch(/^2 new applications/);
  });
  it('filters by class and by period (India time)', () => {
    expect(ask('how many applied for class 11').text).toMatch(/^2 applications for class 11/);
    expect(ask('how many applications today').text).toMatch(/^1 application/);
    expect(ask('who applied this week').items.map((i) => i.name)).toEqual(['Meera Ghosh', 'Tanay Dey']);
    expect(ask('how many 11 neet applications').text).toMatch(/^1 application for 11\+NEET/);
  });
  it('lists who is waiting for counselling, tappable', () => {
    const r = ask('who is yet to be counselled');
    expect(r.items.map((i) => i.appId)).toEqual(['a1', 'a2']);
  });
  it('says so when there are none', () => {
    expect(ask('any dropped applications').text).toMatch(/no dropped applications/);
  });
  it('finds a named applicant', () => {
    expect(ask('did Meera apply').text).toMatch(/Meera Ghosh applied for Class 11 today\. Status: new/);
    expect(ask('did Zoya apply').text).toMatch(/could not find an application/);
  });
});

describe('tests and marks', () => {
  it('summarises the latest test, for a class if named', () => {
    expect(ask('how was the last test').text).toMatch(/UT-2/);
    expect(ask('last test class 12').text).toMatch(/Mock.*average 71/);
  });
  it('toppers, weakest and absentees', () => {
    expect(ask('who topped the last test in class 11').items[0].name).toBe('Aarav Das');
    expect(ask('who scored lowest in class 11').items[0].name).toBe('Aditya Saha');
    expect(ask('who is weakest in class 11').items[0].name).toBe('Aditya Saha');
    expect(ask('who was absent in the last test').items.map((i) => i.name)).toEqual(['Aditya Paul']);
  });
  it('who needs attention', () => {
    const more = [...marks, mk('e1', 's2', 15), mk('e3', 's2', 10)];
    const r = runRecords({ intent: 'exam_alerts' }, { ...ctx, exams: [...exams, { id: 'e0', batch_id: 'b11', name: 'UT-0', total: 50, held_on: '2026-09-01' }], marks: [...more, mk('e0', 's5', 5)] });
    expect(r.text).toMatch(/attention|Nobody stands out/);
    expect(recordsIntent('who is falling behind in tests', { today }).intent).toBe('exam_alerts');
  });
  it('one student across tests', () => {
    const t = ask('what did Aarav score').text;
    expect(t).toMatch(/UT-2.*45 \/ 50 \(90%\)/s);
    expect(t).toMatch(/UT-1.*40 \/ 50 \(80%\)/s);
    expect(t).toMatch(/Average across 2 tests: 85%/);
  });
  it('asks which one when the name is shared, and handles unknown names', () => {
    expect(ask('what did Aditya score').items.length).toBe(2);
    expect(ask('what did Zoya score').text).toMatch(/could not find a student called "zoya"/);
    expect(ask('marks of Riya').text).toMatch(/UT-2.*30 \/ 50/s);
  });
  it('no tests yet', () => {
    const p = recordsIntent('how was the last test', { today });
    expect(runRecords(p, { ...ctx, exams: [], marks: [] }, 'how was the last test').text).toMatch(/No tests/);
  });
});

describe('AI intents for these questions', () => {
  it('are accepted and cleaned', () => {
    const c = cleanIntent({ intent: 'apps_count', status: 'new', klass: '11', period: 'this_week', evil: 'x' }, []);
    expect(c).toMatchObject({ intent: 'apps_count', status: 'new', klass: '11', period: 'this_week' });
    expect(cleanIntent({ intent: 'apps_list', status: 'hacked', klass: '99' }, []).status).toBeUndefined();
  });
  it('run on the phone data', () => {
    const r = runRecords({ intent: 'apps_count', status: 'new', period: 'this_week' }, ctx);
    expect(r.text).toMatch(/^2 new applications/);
    expect(runRecords({ intent: 'exam_top', batches: ['b12'] }, ctx).items[0].name).toBe('Kabir Roy');
  });
});
