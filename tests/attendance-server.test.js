import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attendanceOwner, sendAttendance } from '../api/_lib.js';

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
    if (u.includes('/students?')) return json(students);
    if (u.includes('/class_days?')) return json(days);
    if (u.includes('/parent_chats?')) return json(chats);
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
