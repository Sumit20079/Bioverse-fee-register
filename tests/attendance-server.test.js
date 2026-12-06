import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attendanceAlertOwner, attendanceNudgeOwner, attendanceOwner, attendanceText, sendAttendance, sendReportCard } from '../api/_lib.js';

// A tiny fake of Supabase REST + Telegram, enough for the attendance send.
let sent;
let patches;
const students = [
  { id: 's1', name: 'Aarav Das', batch_id: 'b1', joined_month: '2026-01-01', active: true },
  { id: 's2', name: 'Riya Sen', batch_id: 'b1', joined_month: '2026-01-01', active: true },
  { id: 's3', name: 'No Parent', batch_id: 'b1', joined_month: '2026-01-01', active: true },
];
const days = [
  { batch_id: 'b1', held_on: '2026-11-26', held: true, absent: [] },
  { batch_id: 'b1', held_on: '2026-11-27', held: true, absent: ['s1'] },
];
const chats = [{ id: 'c1', student_id: 's1', chat_id: 111, lang: 'en' }, { id: 'c2', student_id: 's2', chat_id: 222, lang: 'bn' }];

beforeEach(() => {
  sent = [];
  patches = [];
  process.env.SUPABASE_URL = 'https://x.supabase.co';
  process.env.SUPABASE_SERVICE_KEY = 'k';
  process.env.TELEGRAM_BOT_TOKEN = 't';
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const u = String(url);
    const json = (b) => ({ ok: true, status: 200, text: async () => JSON.stringify(b), json: async () => b });
    if (u.includes('api.telegram.org')) {
      const b = JSON.parse(init.body);
      sent.push(b);
      return json({ ok: true, result: {} });
    }
    if (init.method === 'PATCH') {
      patches.push({ u, body: JSON.parse(init.body) });
      return json([]);
    }
    if (u.includes('/students?')) { const m = /[?&]id=eq\.(\w+)/.exec(u); return json(m ? students.filter((x) => x.id === m[1]) : students); }
    if (u.includes('/class_days?')) return json(days);
    if (u.includes('/parent_chats?')) { const m = /student_id=eq\.(\w+)/.exec(u); return json(m ? chats.filter((c) => c.student_id === m[1]) : chats); }
    if (u.includes('/batches?')) return json([{ id: 'b1', name: 'Class 10', fee: 800, fee_history: null }]);
    return json([]);
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('month-end attendance to parents', () => {
  it('sends each connected parent their child’s month, in their language', async () => {
    const r = await sendAttendance('owner1', '2026-11');
    expect(r).toMatchObject({ sent: 2, students: 2, noParent: 1, failed: 0 });
    const a = sent.find((m) => m.chat_id === 111).text;
    expect(a).toMatch(/Attendance for Aarav Das · November 2026/);
    expect(a).toMatch(/Present: 1 day · Absent: 1 day/);
    expect(a).toMatch(/Absent on: 27 Nov/);
    const b = sent.find((m) => m.chat_id === 222).text;
    expect(b).toMatch(/Riya Sen-এর উপস্থিতি/);
    expect(b).toMatch(/দারুণ/);
  });
  it('sends nothing for a month with no classes', async () => {
    const r = await sendAttendance('owner1', '2026-10');
    expect(r.sent).toBe(0);
  });
});

describe('automatic send on the 1st', () => {
  it('sends last month once, on the 1st, then remembers it', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T04:00:00Z')); // 9:30 AM in India
    const r = await attendanceOwner('owner1', { attendance_auto: true, attendance_sent_month: '' });
    expect(r.sent).toBe(2);
    expect(patches[0].body).toEqual({ attendance_sent_month: '2026-11' });
    sent.length = 0;
    expect((await attendanceOwner('owner1', { attendance_auto: true, attendance_sent_month: '2026-11' })).sent).toBe(0);
    vi.setSystemTime(new Date('2026-12-02T04:00:00Z'));
    expect((await attendanceOwner('owner1', { attendance_auto: true, attendance_sent_month: '' })).sent).toBe(0);
    expect(sent.length).toBe(0);
    vi.useRealTimers();
  });
  it('does nothing when switched off, or already sent for that month', async () => {
    expect((await attendanceOwner('o', { attendance_auto: false })).sent).toBe(0);
    expect(sent.length).toBe(0);
  });
});

describe('missing classes in a row (teacher heads-up)', () => {
  const nowIst = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const dayAgo = (n) => { const d = new Date(nowIst() + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
  beforeEach(() => {
    days.length = 0;
    days.push({ batch_id: 'b1', held_on: dayAgo(3), held: true, absent: ['s1'] }, { batch_id: 'b1', held_on: dayAgo(2), held: true, absent: ['s1'] }, { batch_id: 'b1', held_on: dayAgo(1), held: true, absent: ['s1', 's2'] });
  });
  it('tells the teacher once per streak', async () => {
    const settings = { teacher_chat_id: 999, attendance_alerts: true, att_alert_state: {} };
    const r = await attendanceAlertOwner('owner1', settings);
    expect(r.sent).toBe(1);
    expect(sent[0].chat_id).toBe(999);
    expect(sent[0].text).toMatch(/Aarav Das .*3 classes in a row/);
    expect(sent[0].text).not.toMatch(/Riya/);
    const saved = patches.find((p) => p.body.att_alert_state).body.att_alert_state;
    expect(saved).toEqual({ s1: dayAgo(3) });
    sent.length = 0;
    expect((await attendanceAlertOwner('owner1', { ...settings, att_alert_state: saved })).sent).toBe(0);
    expect(sent).toHaveLength(0);
  });
  it('stays quiet when switched off or not connected', async () => {
    expect((await attendanceAlertOwner('owner1', { teacher_chat_id: 999, attendance_alerts: false })).sent).toBe(0);
    expect((await attendanceAlertOwner('owner1', { attendance_alerts: true })).sent).toBe(0);
    expect(sent).toHaveLength(0);
  });
  it('lets a parent ask for attendance in their language', async () => {
    const en = await attendanceText({ owner_id: 'owner1', student_id: 's1', lang: 'en' });
    expect(en).toMatch(/Attendance for Aarav Das/);
    expect(en).toMatch(/Absent: 3 days|Absent: [1-3] day/);
    const bn = await attendanceText({ owner_id: 'owner1', student_id: 's2', lang: 'bn' });
    expect(bn).toMatch(/Riya Sen-এর উপস্থিতি/);
  });
});

describe('forgot to mark attendance (morning nudge)', () => {
  const nowIst = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const dayAgo = (n) => { const d = new Date(nowIst() + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
  const settings = { teacher_chat_id: 999, att_nudge_sent: '' };
  it('nudges when a batch that met on this weekday has nothing for yesterday', async () => {
    days.length = 0;
    days.push({ batch_id: 'b1', held_on: dayAgo(8), held: true });
    const r = await attendanceNudgeOwner('owner1', settings);
    expect(r.sent).toBe(1);
    expect(sent[0].text).toMatch(/Attendance was not marked for/);
    expect(sent[0].text).toMatch(/• Class 10/);
    expect(patches.find((p) => p.body.att_nudge_sent).body.att_nudge_sent).toBe(dayAgo(1));
  });
  it('stays quiet when yesterday was marked, was never a class day, or was already nudged', async () => {
    days.length = 0;
    days.push({ batch_id: 'b1', held_on: dayAgo(8), held: true }, { batch_id: 'b1', held_on: dayAgo(1), held: true, absent: [] });
    expect((await attendanceNudgeOwner('owner1', settings)).sent).toBe(0);
    days.length = 0;
    days.push({ batch_id: 'b1', held_on: dayAgo(8), held: false }, { batch_id: 'b1', held_on: dayAgo(3), held: true });
    expect((await attendanceNudgeOwner('owner1', settings)).sent).toBe(0);
    days.length = 0;
    days.push({ batch_id: 'b1', held_on: dayAgo(8), held: true });
    expect((await attendanceNudgeOwner('owner1', { ...settings, att_nudge_sent: dayAgo(1) })).sent).toBe(0);
    expect((await attendanceNudgeOwner('owner1', { ...settings, attendance_nudge: false })).sent).toBe(0);
    expect(sent).toHaveLength(0);
  });
});

describe('report card on Telegram', () => {
  it('sends the card to that student’s parents in their language', async () => {
    const r = await sendReportCard('owner1', 's2', '2026-12');
    expect(r).toMatchObject({ sent: 1, parents: 1 });
    expect(sent).toHaveLength(1);
    expect(sent[0].chat_id).toBe(222);
    expect(sent[0].text).toMatch(/রিপোর্ট কার্ড · Riya Sen/);
  });
  it('says so when the student does not exist', async () => {
    const r = await sendReportCard('owner1', 'nobody', '2026-12');
    expect(r).toMatchObject({ sent: 0, missing: true });
  });
});
