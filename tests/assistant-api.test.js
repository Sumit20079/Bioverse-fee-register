import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/assistant.js';
import { aiContext } from '../src/lib/assistant/context.js';

const mkRes = () => {
  const r = { code: 200, body: null };
  r.status = (c) => ((r.code = c), r);
  r.json = (b) => ((r.body = b), r);
  return r;
};
const req = (body, auth = 'Bearer good') => ({ method: 'POST', headers: { authorization: auth }, body });
let calls;
beforeEach(() => {
  process.env.SUPABASE_URL = 'https://x.supabase.co';
  process.env.SUPABASE_SERVICE_KEY = 'svc';
  process.env.GEMINI_API_KEY = 'gem';
  calls = [];
  globalThis.fetch = vi.fn(async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/auth/v1/user')) return init.headers.authorization === 'Bearer good' ? { ok: true, json: async () => ({ id: 'owner-' + Math.random() }) } : { ok: false, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Use Mark paid.' }] } }] }) };
  });
});
afterEach(() => vi.restoreAllMocks());

describe('assistant AI route', () => {
  it('refuses someone who is not signed in', async () => {
    const res = mkRes();
    await handler(req({ question: 'hi' }, 'Bearer bad'), res);
    expect(res.code).toBe(401);
    expect(calls.some((c) => c.url.includes('generativelanguage'))).toBe(false);
  });
  it('says so when no AI key is set up', async () => {
    delete process.env.GEMINI_API_KEY;
    const res = mkRes();
    await handler(req({ question: 'hello there' }), res);
    expect(res.code).toBe(503);
    expect(res.body.error).toBe('ai_not_configured');
  });
  it('sends the question and a numbers-only summary to the AI and returns its answer', async () => {
    const res = mkRes();
    await handler(req({ question: 'how do I add a student?', context: { month: 'December 2026', totals: { collected: 800 } }, history: [{ role: 'user', text: 'hi' }, { role: 'assistant', text: 'hello' }] }), res);
    expect(res.code).toBe(200);
    expect(res.body.text).toBe('Use Mark paid.');
    const g = calls.find((c) => c.url.includes('generativelanguage'));
    expect(g.init.headers['x-goog-api-key']).toBe('gem');
    expect(g.url).toContain('/models/gemini-3.5-flash-lite:generateContent');
    const body = JSON.parse(g.init.body);
    expect(body.systemInstruction.parts[0].text).toMatch(/December 2026/);
    expect(body.systemInstruction.parts[0].text).toMatch(/Part payments/);
    expect(body.contents.at(-1)).toEqual({ role: 'user', parts: [{ text: 'how do I add a student?' }] });
    expect(body.contents[1].role).toBe('model');
  });
  it('rejects an empty question and caps a very long one', async () => {
    const a = mkRes();
    await handler(req({ question: '   ' }), a);
    expect(a.code).toBe(400);
    const b = mkRes();
    await handler(req({ question: 'x'.repeat(5000) }), b);
    const sent = JSON.parse(calls.find((c) => c.url.includes('generativelanguage')).init.body);
    expect(sent.contents.at(-1).parts[0].text.length).toBe(500);
  });
  it('turns an AI service failure into a short error, not a crash', async () => {
    globalThis.fetch = vi.fn(async (url) => (String(url).includes('/auth/v1/user') ? { ok: true, json: async () => ({ id: 'o9' }) } : { ok: false, status: 429, json: async () => ({ error: { message: 'quota' } }) }));
    const res = mkRes();
    await handler(req({ question: 'anything' }), res);
    expect(res.code).toBe(502);
    expect(res.body.error).toMatch(/not answering/);
    expect(res.body.error).not.toMatch(/quota/);
  });
  it('limits one person to 40 questions an hour', async () => {
    globalThis.fetch = vi.fn(async (url) => (String(url).includes('/auth/v1/user') ? { ok: true, json: async () => ({ id: 'same-owner' }) } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) }));
    let last;
    for (let i = 0; i < 41; i++) {
      last = mkRes();
      await handler(req({ question: 'q' + i }), last);
    }
    expect(last.code).toBe(429);
  });
  it('the summary the app builds holds numbers only: no student names or phone numbers', () => {
    const batch = { id: 'b', name: 'Class 11', fee: 1500 };
    const student = { id: 's', name: 'Riya Das', phone: '9830012345', parent_phone: '9830012340', batch_id: 'b', joined_month: '2026-12', active: true };
    const data = { batches: [batch], allBatches: [batch], students: [student], payments: [] };
    const json = JSON.stringify(aiContext(data, '2026-12', '2026-12-02'));
    expect(json).not.toMatch(/Riya|9830012345|9830012340/);
    expect(JSON.parse(json).batches[0]).toMatchObject({ name: 'Class 11', students: 1, due: 1, pending: 1500 });
  });
});
