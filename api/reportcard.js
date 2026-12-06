// The report card's "Send to parents on Telegram" button.
import { config, ok, ownerFromToken, sendReportCard } from './_lib.js';

export default async function handler(req, res) {
  const cfg = config();
  if (req.method !== 'POST') return ok(res, { error: 'POST only' }, 405);
  if (!cfg.supaUrl || !cfg.serviceKey || !cfg.botToken) return ok(res, { error: 'Not set up yet' }, 500);
  try {
    const owner = await ownerFromToken((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    if (!owner) return ok(res, { error: 'Not allowed' }, 401);
    const body = req.body || {};
    const id = String(body.student_id || '');
    const month = String(body.month || '');
    if (!/^[\w-]{8,64}$/.test(id)) return ok(res, { error: 'Bad student' }, 400);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return ok(res, { error: 'Bad month' }, 400);
    const r = await sendReportCard(owner, id, month);
    return ok(res, { ok: !r.missing, ...r }, r.missing ? 404 : 200);
  } catch (e) {
    return ok(res, { error: String(e.message || e) }, 500);
  }
}
