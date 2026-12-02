import { describe, expect, it } from 'vitest';
import { answer } from '../src/lib/assistant/engine';
import { helpMatches } from '../src/lib/assistant/help';

const b11 = { id: 'b11', name: 'Class 11 Bio · Morning', fee: 1500 };
const b11e = { id: 'b11e', name: 'Class 11 Bio · Evening', fee: 1500 };
const b12 = { id: 'b12', name: 'Class 12 Bio · Evening', fee: 2000 };
const st = (id, name, batch, joined = '2026-10') => ({ id, name, batch_id: batch.id, joined_month: joined, active: true });
const students = [
  st('s1', 'Riya Das', b11), st('s2', 'Aditya Paul', b11), st('s3', 'Aditya Saha', b12), st('s4', 'Ananya Dutta', b12), st('s5', 'Tanmay Biswas', b11e), st('s6', 'Soumya Pal', b12, '2026-12'),
];
const pay = (id, student_id, month, amount, paid_on, extra = {}) => ({ id, student_id, month, amount, paid_on, note: '', ...extra });
const payments = [
  pay('p1', 's1', '2026-12', 1500, '2026-12-02'), // Riya paid December today
  pay('p2', 's1', '2026-11', 1500, '2026-11-04'),
  pay('p3', 's1', '2026-10', 1500, '2026-10-05'),
  pay('p4', 's2', '2026-11', 1500, '2026-11-06'),
  pay('p5', 's2', '2026-10', 1500, '2026-10-06'),
  pay('p6', 's3', '2026-12', 500, '2026-12-01', { settled: false }), // Aditya Saha part-paid December
  pay('p7', 's3', '2026-11', 2000, '2026-11-05'),
  pay('p8', 's3', '2026-10', 2000, '2026-10-05'),
  pay('p9', 's4', '2026-12', 2000, '2026-11-30'),
  pay('p10', 's4', '2026-11', 2000, '2026-11-02'),
  pay('p11', 's4', '2026-10', 2000, '2026-10-02'),
];
const data = { batches: [b11, b11e, b12], allBatches: [b11, b11e, b12], students, payments };
const ask = (q, extra = {}) => answer(q, { data, today: '2026-12-02', month: '2026-12', ...extra });
const names = (r) => (r.items || []).map((i) => i.name).sort();

describe('who has / has not paid', () => {
  it('lists who has not paid this month, with the part-payer balance', () => {
    const r = ask('who hasn’t paid this month?');
    expect(names(r)).toEqual(['Aditya Paul', 'Aditya Saha', 'Soumya Pal', 'Tanmay Biswas']);
    expect(r.items.find((i) => i.name === 'Aditya Saha').amount).toBe(1500);
    expect(r.text).toMatch(/4 students/);
    expect(r.text).toMatch(/December 2026/);
  });
  it('filters by class', () => {
    expect(names(ask('which students of class 12 have not paid'))).toEqual(['Aditya Saha', 'Soumya Pal']);
    expect(names(ask('who is unpaid in class 11'))).toEqual(['Aditya Paul', 'Tanmay Biswas']);
    expect(names(ask('unpaid in class 11 morning'))).toEqual(['Aditya Paul']);
  });
  it('looks at another month', () => {
    expect(names(ask('who has not paid in november'))).toEqual(['Tanmay Biswas']);
    expect(names(ask('who didn’t pay last month'))).toEqual(['Tanmay Biswas']);
  });
  it('says so when everyone paid', () => {
    expect(ask('who has not paid in class 12 for october').text).toMatch(/Everyone.*has paid for October 2026/);
  });
  it('lists who has paid', () => {
    expect(names(ask('who has paid this month'))).toEqual(['Ananya Dutta', 'Riya Das']);
  });
  it('understands the many ways of saying someone is not paying', () => {
    for (const q of ["Who isn't paying?", 'who is not paying this month', 'students who are not paying', "who didn't pay", 'who has yet to pay', 'who are the late payers']) {
      expect(names(ask(q)), q).toEqual(['Aditya Paul', 'Aditya Saha', 'Soumya Pal', 'Tanmay Biswas']);
    }
  });
  it('old dues come from every earlier month', () => {
    const r = ask('who has old dues');
    expect(names(r)).toEqual(['Tanmay Biswas']);
  });
});

describe('money questions', () => {
  it('how much was collected today (by the day it was received)', () => {
    expect(ask('How much did I collect today?').text).toMatch(/₹1,500 today from 1 payment/);
  });
  it('this month and a class', () => {
    expect(ask('how much collected this month').text).toMatch(/₹2,000 this month from 2 payments/);
    expect(ask('how much collected this month in class 12').text).toMatch(/₹500.*Class 12 Bio/);
  });
  it('yet to come', () => {
    const r = ask('How much is yet to come?');
    expect(r.text).toMatch(/₹6,500 is still to come/);
    expect(r.text).toMatch(/4 students/);
    expect(ask('how much pending in class 12').text).toMatch(/₹3,500 is still to come for Class 12 Bio/);
  });
});

describe('a named student', () => {
  it('paid', () => {
    const r = ask('did Riya pay?');
    expect(r.text).toMatch(/^Yes\. Riya Das/);
    expect(r.text).toMatch(/₹1,500 for December 2026, on /);
  });
  it('part paid, with the balance', () => {
    const r = ask('has aditya saha paid');
    expect(r.text).toMatch(/^Partly\. Aditya Saha.*₹500 of ₹2,000.*₹1,500 is still to pay/);
  });
  it('not paid, and earlier dues', () => {
    const r = ask('did tanmay pay this month');
    expect(r.text).toMatch(/^No\. Tanmay Biswas.*₹1,500 is due/);
    expect(r.text).toMatch(/owes ₹4,500 for 3 months/);
  });
  it('a different month', () => {
    expect(ask('did Aditya Paul pay in november').text).toMatch(/^Yes\./);
  });
  it('a shared first name asks which one', () => {
    const r = ask('did aditya pay');
    expect(r.items.map((i) => i.name).sort()).toEqual(['Aditya Paul', 'Aditya Saha']);
    expect(r.text).toMatch(/Which one/);
  });
  it('many students sharing a first name, and a surname nobody has', () => {
    const many = ['Paul', 'Saha', 'Mitra', 'Patel', 'Sengupta', 'Thakur', 'Chatterjee', 'Dey', 'Ghosh'].map((l, i) => st('a' + i, 'Arnab ' + l, b11));
    const d = { ...data, students: [...students, ...many] };
    const r = answer('Did Arnab Roy paid?', { data: d, today: '2026-12-02', month: '2026-12' });
    expect(r.text).toMatch(/could not find a student called "arnab roy"/);
    expect(r.items.length).toBe(8);
    expect(r.hint).toMatch(/1 more/);
    expect(answer('did arnab pay', { data: d, today: '2026-12-02', month: '2026-12' }).text).toMatch(/Which one/);
  });
  it('a student who has not joined yet owes nothing', () => {
    expect(ask('did soumya pay in november').text).toMatch(/joined in December 2026/);
  });
});

describe('help about the app', () => {
  it('explains how to do things', () => {
    expect(ask('how do I record a part payment?').title).toBe('Part payments');
    expect(ask('how can I move a student to another batch').text).toMatch(/Move to another batch/);
    expect(ask('what does the Collected tab show').title).toBe('Collected tab');
    expect(ask('how do I get my deleted student back').text).toMatch(/Recently deleted/);
    expect(ask('how does backup work').text).toMatch(/2 AM/);
  });
  it('knows nothing about things it was not taught', () => {
    expect(ask('what is the capital of France')).toBeNull();
    expect(ask('')).toBeNull();
  });
  it('help matching ranks the best entry first', () => {
    expect(helpMatches('send a receipt on whatsapp')[0].id).toBe('receipt');
  });
});
