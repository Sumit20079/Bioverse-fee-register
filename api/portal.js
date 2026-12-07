// Parent portal data: GET /api/portal?t=<token>. No login: the 128-bit token in the link is the key.
// Returns only that one student's fees, attendance, tests and next class. Never phone numbers or other students.
import { all, config, db, istNow } from './_lib.js';
import { shape } from '../src/lib/shape.js';
import { reportCard } from '../src/lib/reportcard.js';
import { scheduleLabel, classExpected } from '../src/lib/attendance.js';
import { addMonths } from '../src/lib/dates.js';
import { receiptNo } from '../src/lib/receipt.js';

const noStore = (res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
};
const send = (res, body, status = 200) => {
  noStore(res);
  return res.status(status).json(body);
};

export default async function handler(req, res) {
  const cfg = config();
  if (req.method !== 'GET') return send(res, { error: 'GET only' }, 405);
  if (!cfg.supaUrl || !cfg.serviceKey) return send(res, { error: 'Not set up yet' }, 500);
  const token = String(req.query?.t || '');
  if (!/^[0-9a-f]{32}$/.test(token)) return send(res, { error: 'This link is not valid' }, 404);
  try {
    const [st] = (await db('GET', `students?select=*&portal_token=eq.${token}&deleted_at=is.null`)) || [];
    if (!st) return send(res, { error: 'This link is not valid any more' }, 404);
    const owner = st.owner_id;
    const m = (d) => String(d).slice(0, 7);
    const t = istNow();
    const month = t.date.slice(0, 7);
    const batches = await all('batches', owner);
    const payments = ((await db('GET', `payments?select=*&owner_id=eq.${owner}&student_id=eq.${st.id}`)) || []).map((p) => ({ ...p, month: m(p.month) }));
    const data = shape({ batches, students: [{ ...st, joined_month: m(st.joined_month), ...(st.left_month ? { left_month: m(st.left_month) } : {}) }], payments });
    const student = data.students.find((s) => s.id === st.id) || { ...st, joined_month: m(st.joined_month) };
    const exams = (await db('GET', `exams?select=*&owner_id=eq.${owner}&batch_id=eq.${st.batch_id}`)) || [];
    const marks = exams.length ? (await db('GET', `exam_marks?select=*&exam_id=in.(${exams.map((e) => e.id).join(',')})`)) || [] : [];
    const days = (await db('GET', `class_days?select=batch_id,held_on,held,absent&owner_id=eq.${owner}&batch_id=eq.${st.batch_id}&held_on=gte.${addMonths(month, -2)}-01`)) || [];
    const rc = reportCard({ student, data, exams, marks, days, month, today: t.date, tests: 8 });
    const batch = batches.find((b) => b.id === st.batch_id);
    // up to the next 7 days: when is the next class?
    let next = null;
    for (let i = 0; i < 7 && batch; i++) {
      const d = new Date(t.date + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() + i);
      const iso = d.toISOString().slice(0, 10);
      if (batch.schedule?.days?.length && classExpected(batch, iso, days)) { next = { date: iso, time: batch.schedule.time || '' }; break; }
    }
    const paid = payments
      .filter((p) => Number(p.amount) > 0)
      .sort((a, b) => String(b.paid_on).localeCompare(String(a.paid_on)))
      .slice(0, 8)
      .map((p) => ({ month: p.month, amount: Number(p.amount), paid_on: String(p.paid_on).slice(0, 10), receipt: receiptNo(p) }));
    return send(res, {
      name: student.name,
      batch: batch?.name || '',
      schedule: batch?.schedule ? scheduleLabel(batch.schedule) : '',
      next,
      month,
      today: t.date,
      tests: rc.tests,
      avgPct: rc.avgPct,
      attendance: rc.attendance,
      fees: rc.fees,
      payments: paid,
    });
  } catch (e) {
    return send(res, { error: 'Something went wrong. Please try again.' }, 500);
  }
}
