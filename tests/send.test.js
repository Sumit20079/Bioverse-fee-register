import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import send from '../api/send.js';

const call = async (kind, extra = {}) => {
  const res = { headers: {}, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await send({ method: 'POST', query: { kind }, headers: { authorization: 'Bearer nope' }, body: {}, ...extra }, res);
  return res;
};

beforeEach(() => {
  process.env.SUPABASE_URL = 'https://x.supabase.co';
  process.env.SUPABASE_SERVICE_KEY = 'k';
  process.env.TELEGRAM_BOT_TOKEN = 't';
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 401, text: async () => '{}', json: async () => ({}) })));
});
afterEach(() => vi.unstubAllGlobals());

describe('combined send endpoint', () => {
  it('refuses unknown actions and non-POST', async () => {
    expect((await call('nothing')).code).toBe(400);
    expect((await call('receipt', { method: 'GET' })).code).toBe(405);
  });
  it('needs the teacher to be signed in for every kind', async () => {
    for (const k of ['receipt', 'reportcard', 'results']) expect((await call(k)).code).toBe(401);
  });
});
