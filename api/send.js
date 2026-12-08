// One endpoint for the teacher's "send to parents" actions, so the free Vercel plan (12 functions) keeps room to grow:
//   POST /api/send?kind=receipt     a payment was recorded: "received" message to the parent
//   POST /api/send?kind=reportcard  one student's report card to their parents
//   POST /api/send?kind=results     a test's results (only marks not sent yet, or changed since)
import { config, ok, ownerFromToken, sendReceipt, sendReportCard, sendResults } from './_lib.js';

const ID = /^[\w-]{8,64}$/;

const kinds = {
  async receipt(owner, b) {
    const sent = await sendReceipt(owner, String(b.student_id || ''), { amount: Number(b.amount), month: b.month, balance: Number(b.balance) || 0, paidOn: String(b.paid_on || '').slice(0, 40), batchName: String(b.batch || '').slice(0, 80) });
    return [{ ok: true, sent }, 200];
  },
  async reportcard(owner, b) {
    const id = String(b.student_id || '');
    const month = String(b.month || '');
    if (!ID.test(id)) return [{ error: 'Bad student' }, 400];
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return [{ error: 'Bad month' }, 400];
    const r = await sendReportCard(owner, id, month);
    return [{ ok: !r.missing, ...r }, r.missing ? 404 : 200];
  },
  async results(owner, b) {
    const id = String(b.exam_id || '');
    if (!ID.test(id)) return [{ error: 'Bad test' }, 400];
    const r = await sendResults(owner, id);
    return [{ ok: !r.missing, ...r }, r.missing ? 404 : 200];
  },
};

export default async function handler(req, res) {
  const cfg = config();
  if (req.method !== 'POST') return ok(res, { error: 'POST only' }, 405);
  const run = kinds[String(req.query?.kind || '')];
  if (!run) return ok(res, { error: 'Unknown action' }, 400);
  if (!cfg.supaUrl || !cfg.serviceKey || !cfg.botToken) return ok(res, { error: 'Not set up yet' }, 500);
  try {
    const owner = await ownerFromToken((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    if (!owner) return ok(res, { error: 'Not allowed' }, 401);
    const [body, status] = await run(owner, req.body || {});
    return ok(res, body, status);
  } catch (e) {
    return ok(res, { error: String(e.message || e) }, 500);
  }
}
