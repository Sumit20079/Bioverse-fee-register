import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler, { cleanIntent, systemPrompt } from '../api/assistant.js';
import { fromIntent } from '../src/lib/assistant/engine';

const mkRes = () => {
  const r = { code: 200, body: null };
  r.status = (c) => ((r.code = c), r);
  r.json = (b) => ((r.body = b), r);
  return r;
};
const batches = [{ id: 'b11', name: 'Class 11 Bio · Morning' }, { id: 'b12', name: 'Class 12 Bio · Evening' }];
const req = (body, auth = 'Bearer good') => ({ method: 'POST', headers: { authorization: auth }, body });
const gemini = (obj) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] } }] }) });
let calls;
let reply;
beforeEach(() => {
  process.env.SUPABASE_URL = 'https://x.supabase.co';
  process.env.SUPABASE_SERVICE_KEY = 'svc';
  process.env.GEMINI_API_KEY = 'gem';
  calls = [];
  reply = gemini({ intent: 'unpaid', month: '2026-11', batches: ['b11'] });
  globalThis.fetch = vi.fn(async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/auth/v1/user')) return init.headers.authorization === 'Bearer good' ? { ok: true, json: async () => ({ id: 'owner-' + Math.random() }) } : { ok: false, json: async () => ({}) };
    return reply;
  });
});
afterEach(() => vi.restoreAllMocks());
const ai = () => calls.find((c) => c.url.includes('generativelanguage'));

describe('assistant AI route (understands the question, never sees data)', () => {
  it('refuses someone who is not signed in', async () => {
    const res = mkRes();
    await handler(req({ question: 'hi' }, 'Bearer bad'), res);
    expect(res.code).toBe(401);
    expect(ai()).toBeUndefined();
  });
  it('says so when no AI key is set up', async () => {
    delete process.env.GEMINI_API_KEY;
    const res = mkRes();
    await handler(req({ question: 'hello there' }), res);
    expect(res.code).toBe(503);
    expect(res.body.error).toBe('ai_not_configured');
  });
  it('returns the structured request for a Bengali question and uses the right model', async () => {
    const res = mkRes();
    await handler(req({ question: 'class 11 er koto jon ke ager mashe taka dey ni?', today: '2026-12-02', batches }), res);
    expect(res.code).toBe(200);
    expect(res.body.intent).toEqual({ intent: 'unpaid', month: '2026-11', batches: ['b11'] });
    expect(ai().url).toContain('/models/gemini-3.5-flash-lite:generateContent');
    const body = JSON.parse(ai().init.body);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.systemInstruction.parts[0].text).toMatch(/Today is 2026-12-02/);
    expect(body.systemInstruction.parts[0].text).toMatch(/b12: Class 12 Bio/);
  });
  it('sends nothing but the question, batch names and earlier questions with how they were understood', async () => {
    const res = mkRes();
    await handler(req({ question: 'and last month?', today: '2026-12-02', batches, history: [{ q: 'who has not paid in class 11', intent: { intent: 'unpaid', batches: ['b11'] }, answer: 'Riya Das 9830012345' }], students: [{ name: 'Riya Das' }] }), res);
    const sent = ai().init.body;
    expect(sent).not.toMatch(/Riya|9830012345/);
    const body = JSON.parse(sent);
    expect(body.contents.map((c) => c.role)).toEqual(['user', 'model', 'user']);
    expect(JSON.parse(body.contents[1].parts[0].text).intent).toBe('unpaid');
  });
  it('drops anything the app cannot act on', () => {
    expect(cleanIntent({ intent: 'drop_database', month: 'soon', period: 'x', batches: ['b11', 'evil'], student: 'Riya <script>', help_id: 'nope' }, batches)).toEqual({ intent: 'other', batches: ['b11'], student: 'Riya script' });
    expect(cleanIntent({ intent: 'help', help_id: 'backup' }, batches).help_id).toBe('backup');
    expect(cleanIntent({ intent: 'unsupported', reply: 'x'.repeat(2000) }, batches).reply.length).toBe(700);
  });
  it('turns an unreadable AI answer or a failure into a short error', async () => {
    reply = gemini('not json at all');
    const a = mkRes();
    await handler(req({ question: 'anything' }), a);
    expect(a.code).toBe(502);
    reply = { ok: false, status: 429, json: async () => ({ error: { message: 'quota secret detail' } }) };
    const b = mkRes();
    await handler(req({ question: 'anything' }), b);
    expect(b.code).toBe(502);
    expect(b.body.error).toMatch(/not answering/);
    expect(b.body.error).not.toMatch(/quota/);
  });
  it('rejects an empty question and caps a long one', async () => {
    const a = mkRes();
    await handler(req({ question: '   ' }), a);
    expect(a.code).toBe(400);
    await handler(req({ question: 'x'.repeat(5000) }), mkRes());
    expect(JSON.parse(ai().init.body).contents.at(-1).parts[0].text.length).toBe(500);
  });
  it('limits one person to 60 questions an hour', async () => {
    globalThis.fetch = vi.fn(async (url) => (String(url).includes('/auth/v1/user') ? { ok: true, json: async () => ({ id: 'same-owner' }) } : gemini({ intent: 'count' })));
    let last;
    for (let i = 0; i < 61; i++) {
      last = mkRes();
      await handler(req({ question: 'q' + i }), last);
    }
    expect(last.code).toBe(429);
  });
  it('the prompt carries the app guide so it can answer how-to questions in the asker\'s language', () => {
    expect(systemPrompt({ today: '2026-12-02', batches })).toMatch(/part-payment: Part payments/);
  });
});

// what the app does with what the AI understood
const b11 = { id: 'b11', name: 'Class 11 Bio · Morning', fee: 1500 };
const b12 = { id: 'b12', name: 'Class 12 Bio · Evening', fee: 2000 };
const st = (id, name, b) => ({ id, name, batch_id: b.id, joined_month: '2026-10', active: true });
const pay = (id, s, month, amount, paid_on) => ({ id, student_id: s, month, amount, paid_on, note: '' });
const data = {
  batches: [b11, b12], allBatches: [b11, b12],
  students: [st('s1', 'Riya Das', b11), st('s2', 'Aditya Paul', b11), st('s3', 'Aditya Saha', b12)],
  payments: [pay('1', 's1', '2026-11', 1500, '2026-11-04'), pay('2', 's2', '2026-10', 1500, '2026-10-05'), pay('3', 's3', '2026-11', 2000, '2026-11-05')],
};
const run = (p) => fromIntent(p, { data, today: '2026-12-02', month: '2026-12' });
describe('running an understood request on the phone data', () => {
  it('unpaid in a class for a named month', () => {
    const r = run({ intent: 'unpaid', month: '2026-11', batches: ['b11'] });
    expect(r.items.map((i) => i.name)).toEqual(['Aditya Paul']);
    expect(r.text).toMatch(/November 2026/);
  });
  it('the same request without a month means this month, and batches filter by id', () => {
    expect(run({ intent: 'unpaid', batches: ['b12'] }).items.map((i) => i.name)).toEqual(['Aditya Saha']);
  });
  it('a student, a collected total, pending, old dues and fees', () => {
    expect(run({ intent: 'student_status', student: 'Riya', month: '2026-11' }).text).toMatch(/^Yes\. Riya Das/);
    expect(run({ intent: 'student_status', student: 'Aditya' }).text).toMatch(/Which one/);
    expect(run({ intent: 'student_status', student: 'Zoya' }).text).toMatch(/could not find/);
    expect(run({ intent: 'collected', period: 'this_month', month: '2026-11' }).text).toMatch(/₹3,500/);
    expect(run({ intent: 'pending' }).text).toMatch(/still to come/);
    expect(run({ intent: 'old_dues' }).items.length).toBe(3);
    expect(run({ intent: 'fees', batches: ['b12'] }).text).toMatch(/₹2,000 a month/);
  });
  it('a help topic, and nothing for intents that have no local answer', () => {
    expect(run({ intent: 'help', help_id: 'backup' }).title).toBe('Backups');
    expect(run({ intent: 'other' })).toBeNull();
    expect(run({ intent: 'unsupported' })).toBeNull();
  });
});
