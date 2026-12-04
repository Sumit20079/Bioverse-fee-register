// The Attendance sheet's "Send to all on Telegram" button: sends the chosen month's attendance to connected parents now.
import { config, ok, ownerFromToken, sendAttendance } from './_lib.js';

export default async function handler(req, res) {
  const cfg = config();
  if (req.method !== 'POST') return ok(res, { error: 'POST only' }, 405);
  if (!cfg.supaUrl || !cfg.serviceKey || !cfg.botToken) return ok(res, { error: 'Not set up yet' }, 500);
  try {
    const owner = await ownerFromToken((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    if (!owner) return ok(res, { error: 'Not allowed' }, 401);
    const body = req.body || {};
    const month = String(body.month || '');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return ok(res, { error: 'Bad month' }, 400);
    const batch = body.batch_id ? String(body.batch_id) : null;
    if (batch && !/^[\w-]{8,64}$/.test(batch)) return ok(res, { error: 'Bad batch' }, 400);
    const r = await sendAttendance(owner, month, batch);
    return ok(res, { ok: true, ...r });
  } catch (e) {
    return ok(res, { error: String(e.message || e) }, 500);
  }
}
