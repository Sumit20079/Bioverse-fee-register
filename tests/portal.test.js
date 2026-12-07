import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/portal.js';

const TOKEN = 'a'.repeat(32);
const student = { id: 's1', owner_id: 'o1', name: 'Aarav Das', batch_id: 'b1', joined_month: '2026-01-01', active: true, portal_token: TOKEN, phone: '9999999999', parent_phone: '8888888888' };
const other = { id: 's2', owner_id: 'o1', name: 'Riya Sen', batch_id: 'b1', joined_month: '2026-01-01', active: true, portal_token: 'b'.repeat(32) };
let asked;

const call = async (t) => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method: 'GET', query: { t } }, res);
  return res;
};

beforeEach(() => {
  asked = [];
  process.env.SUPABASE_URL = 'https://x.supabase.co';
  process.env.SUPABASE_SERVICE_KEY = 'k';
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const u = String(url);
    asked.push(u);
    const json = (b) => ({ ok: true, status: 200, text: async () => JSON.stringify(b), json: async () => b });
    if (u.includes('/students?') && u.includes('portal_token=eq.')) return json([student, other].filter((s) => u.includes(`portal_token=eq.${s.portal_token}`)));
    if (u.includes('/batches?')) return json([{ id: 'b1', name: 'Class 10', fee: 800, fee_history: null, schedule: { days: [0, 1, 2, 3, 4, 5, 6], time: '17:00' } }]);
    if (u.includes('/payments?')) return json([{ id: 'abcd1234', student_id: 's1', month: '2026-11-01', amount: 800, paid_on: '2026-11-05', settled: true }]);
    if (u.includes('/exams?')) return json([{ id: 'e1', batch_id: 'b1', name: 'UT 1', total: 50, held_on: '2026-11-10' }]);
    if (u.includes('/exam_marks?')) return json([{ exam_id: 'e1', student_id: 's1', score: 40, absent: false }, { exam_id: 'e1', student_id: 's2', score: 20, absent: false }]);
    if (u.includes('/class_days?')) return json([{ batch_id: 'b1', held_on: '2026-12-01', held: true, absent: ['s1'] }]);
    return json([]);
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('parent portal', () => {
  it('rejects a bad or unknown token without touching the database', async () => {
    expect((await call('nope')).code).toBe(404);
    expect(asked.length).toBe(0);
    expect((await call('c'.repeat(32))).code).toBe(404);
  });
  it('shows only that student, with no phone numbers or other names', async () => {
    const r = await call(TOKEN);
    expect(r.code).toBe(200);
    expect(r.headers['Cache-Control']).toBe('no-store');
    const text = JSON.stringify(r.body);
    expect(r.body.name).toBe('Aarav Das');
    expect(r.body.tests[0]).toMatchObject({ name: 'UT 1', score: 40, rank: 1, of: 2 });
    expect(r.body.next).toBeTruthy();
    expect(r.body.payments[0].amount).toBe(800);
    expect(text).not.toMatch(/8888888888|9999999999|Riya|portal_token/);
  });
});
