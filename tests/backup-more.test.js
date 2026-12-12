import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildBackup, marksheetCaption, marksheetHeader, marksheetFileName, marksheetsToSend, summaryLine } from '../api/_backup.js';
import { parseBackup, planRestore } from '../src/lib/restore.js';
import { lastBackupText } from '../src/lib/backupInfo.js';

const apps = (n) => Array.from({ length: n }, (_, i) => ({ id: `a${i}`, admission_id: `BV26-000${i}`, student_name: `Kid ${i}`, marksheet_path: `u/${i}.pdf` }));

describe('marksheets for Telegram', () => {
  it('sends each file once and caps one night', () => {
    const r = marksheetsToSend(apps(12), ['u/0.pdf', 'u/1.pdf']);
    expect(r.batch.map((a) => a.id)).toEqual(['a10', 'a11', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9'].sort((x, y) => apps(12).find((a) => a.id === x).admission_id.localeCompare(apps(12).find((a) => a.id === y).admission_id)));
    expect(r.batch).toHaveLength(10);
    expect(r.left).toBe(0);
  });
  it('keeps the album in application-number order with short captions and one header', () => {
    const r = marksheetsToSend([{ admission_id: 'BV26-0009', marksheet_path: 'b' }, { admission_id: 'BV26-0003', marksheet_path: 'a' }], []);
    expect(r.batch.map((a) => a.marksheet_path)).toEqual(['a', 'b']);
    expect(marksheetCaption({ student_name: 'Priyam De', admission_id: 'BV26-0024' })).toBe('Priyam De · BV26-0024');
    expect(marksheetHeader(8, '2026-12-12', 3)).toBe('📎 Admission marksheets · 12 Dec\n8 new files · 3 more coming on the next nights');
    expect(marksheetHeader(1, '2026-12-12')).toMatch(/1 new file$/);
  });
  it('skips applications without a file', () => {
    expect(marksheetsToSend([{ id: 'x' }, ...apps(1)], []).batch).toHaveLength(1);
  });
  it('names a file so a person can recognise it', () => {
    expect(marksheetFileName({ admission_id: 'BV26-0007', student_name: 'Riya  Das!', marksheet_path: 'o/abc.JPG' })).toBe('BV26-0007-Riya-Das.jpg');
  });
});

describe('tests and marks in the backup', () => {
  const data = { batches: [{ id: 'b1' }], students: [{ id: 's1', batch_id: 'b1' }, { id: 's2', batch_id: 'b1' }], payments: [], applications: [], exams: [{ id: 'e1', batch_id: 'b1' }, { id: 'e2', batch_id: 'b9' }], exam_marks: [{ id: 'm1', exam_id: 'e1', student_id: 's1' }, { id: 'm2', exam_id: 'e1', student_id: 's2' }, { id: 'm3', exam_id: 'e2', student_id: 's1' }] };
  it('is listed in the summary', () => {
    expect(summaryLine(buildBackup(data))).toBe('2 students, 0 payments, 0 applications, 2 tests, 3 marks');
  });
  it('restores missing tests and marks, never ones that are already there', () => {
    const file = parseBackup(JSON.stringify(buildBackup(data)));
    const plan = planRestore(file, { batches: [{ id: 'b1' }], students: [{ id: 's1' }, { id: 's2' }], payments: [], applications: [], exams: [], exam_marks: [{ id: 'm2' }] });
    expect(plan.exams.map((e) => e.id)).toEqual(['e1']);
    expect(plan.marks.map((m) => m.id)).toEqual(['m1']);
    expect(plan.skipped).toBe(2); // e2 has no batch, so m3 has no test
    expect(plan.total).toBe(2);
  });
  it('an older file without tests restores nothing extra', () => {
    const plan = planRestore(parseBackup(JSON.stringify({ app: 'bioverse-fee-register', batches: [], students: [], payments: [] })), { batches: [], students: [], payments: [], applications: [], exams: [], exam_marks: [] });
    expect(plan.exams).toEqual([]);
    expect(plan.testsInFile).toBeNull();
  });
  it('Settings line mentions marksheets', () => {
    const t = lastBackupText({ at: '2026-11-29T08:30:00', bytes: 5000, saved: true, sent: true, telegram: true, marks_sent: 8, marks_left: 4 }, new Date('2026-11-29T12:00:00'));
    expect(t).toMatch(/8 marksheets sent, 4 more tomorrow/);
  });
});

// The whole nightly run with Supabase and Telegram faked: what actually reaches Telegram?
describe('backupOwner end to end (faked network)', () => {
  const calls = [];
  let sentFilter;
  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://x.supabase.co';
    process.env.SUPABASE_SERVICE_KEY = 'svc';
    process.env.TELEGRAM_BOT_TOKEN = 'bot';
    calls.length = 0;
    sentFilter = [];
    const table = (t) => ({
      batches: [{ id: 'b1' }],
      students: [{ id: 's1', batch_id: 'b1' }],
      payments: [],
      applications: apps(3),
      exams: [{ id: 'e1', batch_id: 'b1' }],
      exam_marks: [{ id: 'm1', exam_id: 'e1', student_id: 's1' }],
    }[t]);
    vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
      url = String(url);
      calls.push({ url, method: init.method || 'GET', body: init.body });
      const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
      if (url.includes('/rest/v1/reminder_settings')) {
        if ((init.method || 'GET') === 'PATCH') return json([]);
        return json([{ teacher_chat_id: 77, backup_telegram: true, backup_keep_days: 30, marksheets_sent: ['u/0.pdf'] }]);
      }
      const m = /\/rest\/v1\/(\w+)\?/.exec(url);
      // the real exam_marks table has no created_at column, so ordering by it is a 400 like in production
      if (m && m[1] === 'exam_marks' && url.includes('created_at')) return json({ code: '42703', message: 'column exam_marks.created_at does not exist' }, 400);
      if (m) return json(table(m[1]));
      if (url.includes('/storage/v1/object/list/')) return json([]);
      if (url.includes('/storage/v1/object/backups/')) return json({});
      if (url.includes('/storage/v1/object/marksheets/')) return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'application/pdf' } });
      if (url.includes('api.telegram.org')) return json({ ok: true });
      return json({}, 404);
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends the backup file plus only the marksheets not sent before, and remembers them', async () => {
    const { backupOwner } = await import('../api/backup.js');
    const r = await backupOwner('owner1', { date: '2026-12-01' });
    const docs = calls.filter((c) => c.url.includes('sendDocument'));
    expect(docs.map((c) => c.body.get('document').name)).toEqual(['fee-register-backup-2026-12-01.json']);
    const album = calls.filter((c) => c.url.includes('sendMediaGroup'));
    expect(album).toHaveLength(1);
    expect(['f0', 'f1'].map((k) => album[0].body.get(k).name)).toEqual(['BV26-0001-Kid-1.pdf', 'BV26-0002-Kid-2.pdf']);
    expect(JSON.parse(album[0].body.get('media')).map((m) => m.caption)).toEqual(['Kid 1 · BV26-0001', 'Kid 2 · BV26-0002']);
    expect(calls.some((c) => c.url.includes('sendMessage') && /Admission marksheets/.test(String(c.body)))).toBe(true);
    expect(docs[0].body.get('caption')).toMatch(/1 tests, 1 marks/);
    const saved = JSON.parse(await (docs[0].body.get('document')).text());
    expect(saved.exams).toHaveLength(1);
    expect(saved.exam_marks).toHaveLength(1);
    const patch = calls.filter((c) => c.method === 'PATCH' && c.body.includes('marksheets_sent'));
    expect(JSON.parse(patch[0].body).marksheets_sent.sort()).toEqual(['u/0.pdf', 'u/1.pdf', 'u/2.pdf']);
    expect(r.sent).toBe(true);
    expect(r.marksheetsSent).toBe(2);
    expect(r.problems).toBeUndefined();
  });
});
