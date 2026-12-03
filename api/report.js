// The Report screen's "Send to my Telegram" button: sends the monthly report for the chosen month right now.
import { config, db, ok, ownerFromToken, sendReport } from './_lib.js';

export default async function handler(req, res) {
  const cfg = config();
  if (req.method !== 'POST') return ok(res, { error: 'POST only' }, 405);
  if (!cfg.supaUrl || !cfg.serviceKey || !cfg.botToken) return ok(res, { error: 'Not set up yet' }, 500);
  try {
    const owner = await ownerFromToken((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    if (!owner) return ok(res, { error: 'Not allowed' }, 401);
    const month = String((req.body || {}).month || '');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return ok(res, { error: 'Bad month' }, 400);
    const [row] = await db('GET', `reminder_settings?select=teacher_chat_id&owner_id=eq.${owner}`);
    if (!row?.teacher_chat_id) return ok(res, { error: 'Connect your Telegram first (Settings → Telegram).' }, 409);
    const r = await sendReport(owner, row.teacher_chat_id, month);
    return ok(res, { ok: !!r.sent, ...r }, r.sent ? 200 : 502);
  } catch (e) {
    return ok(res, { error: String(e.message || e) }, 500);
  }
}
