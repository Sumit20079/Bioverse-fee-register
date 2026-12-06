// The AI behind the chat helper. It only UNDERSTANDS the question: it turns any wording or language into a small
// structured request ("unpaid, class 11, last month"). The app then answers that on the phone from its own data.
// So the AI is never sent student names, phone numbers, payments or amounts, only the question, the batch names and the guide.
import { config, ok, ownerFromToken } from './_lib.js';
import { HELP } from '../src/lib/assistant/help.js';

const MODEL = () => process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const hits = new Map(); // owner -> recent request times (best effort; resets when the server restarts)
const LIMIT = 60;
const WINDOW = 60 * 60 * 1000;

function limited(owner) {
  const now = Date.now();
  const list = (hits.get(owner) || []).filter((t) => now - t < WINDOW);
  if (list.length >= LIMIT) {
    hits.set(owner, list);
    return true;
  }
  list.push(now);
  hits.set(owner, list);
  return false;
}

// (records.js in the app holds the same lists; the API cannot import it because that file uses extensionless imports)
export const INTENTS = ['unpaid', 'paid', 'old_dues', 'collected', 'pending', 'student_status', 'fees', 'count', 'help', 'apps_count', 'apps_list', 'applicant', 'exam_last', 'student_marks', 'exam_top', 'exam_low', 'exam_absent', 'exam_alerts', 'att_absent', 'att_student', 'att_low', 'att_streak', 'students_left', 'other', 'unsupported'];
export const APP_STATUSES = ['new', 'counselled', 'enrolled', 'dropped'];
export const APP_CLASSES = ['5', '6', '7', '8', '9', '10', '11', '12', 'Dropper', '11+NEET', '12+NEET'];
export const PERIODS = ['today', 'yesterday', 'this_week', 'last_week', 'this_month', 'last_month', 'this_year'];

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    intent: { type: 'STRING', enum: INTENTS },
    month: { type: 'STRING', nullable: true },
    period: { type: 'STRING', enum: PERIODS, nullable: true },
    status: { type: 'STRING', enum: APP_STATUSES, nullable: true },
    klass: { type: 'STRING', enum: APP_CLASSES, nullable: true },
    batches: { type: 'ARRAY', items: { type: 'STRING' } },
    student: { type: 'STRING', nullable: true },
    help_id: { type: 'STRING', nullable: true },
    reply: { type: 'STRING', nullable: true },
  },
  required: ['intent'],
};

export const systemPrompt = ({ today, batches }) => `You are the brain of the chat helper inside "Fee Register", the app a coaching centre uses to track tuition fees. A teacher types a question in any wording or language (English, Bengali, Hindi, Hinglish, typos and short forms are all fine). You do NOT answer fee questions yourself, because you have no student data. You decide what is being asked and return a JSON request; the app computes the real answer.

Today is ${today}. The current month is ${today.slice(0, 7)}.

Batches (use these ids in "batches"; leave it empty for all batches):
${batches.map((b) => `- ${b.id}: ${b.name}`).join('\n') || '- none'}

Choose "intent":
- unpaid: who has not paid / is late / owes this month (or the month asked).
- paid: who has paid.
- old_dues: who owes from earlier months, overdue, long pending.
- collected: how much money was received (set "period", or "month" for a named month).
- pending: how much money is still to come / outstanding in total.
- student_status: did a particular student pay, or what that student owes (set "student" to the name as typed).
- fees: what a batch's monthly fee is.
- count: how many students there are.
- apps_count: how many admission applications came in (optionally "status" new/counselled/enrolled/dropped, "klass" the class applied for, "period").
- apps_list: who applied / which applications (same optional fields).
- applicant: did a particular person apply or what is their application status ("student" = the name).
- exam_last: how the latest test went (average, highest). Set "batches" when a class is named.
- exam_top: toppers of the latest test. exam_low: weakest scores of the latest test. exam_absent: who was absent in the latest test.
- exam_alerts: which students are falling behind / need attention in tests (low or dropping marks, often absent).
- att_absent: who was absent in class (set "period" today/yesterday etc.; "batches" when a class is named). att_student: how a particular student's attendance is ("student" = the name). att_low: who has the lowest / worst attendance this month. att_streak: who has missed several classes in a row / has stopped coming recently.
- students_left: which students left (stopped coming) this month or last month (set "period" this_month/last_month).
- student_marks: what a particular student scored in tests ("student" = the name).
- help: asking what a part of the app is or how to do something that matches an item of the guide below (set "help_id" to that item's id).
- other: a question about the app that the guide covers only partly, or general guidance about it. Put a short helpful answer in "reply", in the SAME language as the question, using only the guide.
- unsupported: anything not about this app or its fee data (put a one-line polite refusal in "reply", in the question's language).

Examples of Bengali / Hindi typed in English letters (Banglish / Hinglish):
- "ke ke ei mash e taka dey ni?" -> unpaid. "kotogulo application unapproved pore ache?" -> apps_count with status "new".
- "kitne bacche ne fees de di?" -> paid. "aaj kitna paisa aaya?" -> collected, period today.
- "Rohan er number koto?" or "last test e sobcheye beshi number ke peyeche?" -> student_marks (student "Rohan") / exam_top.
- "class 12 er koto jon admission nilo?" -> apps_count, klass "12", status "enrolled".
- "ager mash e koto collect hoyechilo?" -> collected, month = the month before today's month.
Words: koto/kitna = how much, kotogulo/koyjon/kitne = how many, dey ni/nahi diya = has not paid, diyeche = has paid, baki = pending, chele/meye = student, number = marks (not phone number), ei mash = this month, ager mash = last month, aaj = today.
- If the question is too short or vague to tell what is wanted (for example just "number ta?"), use intent "other" and put ONE short clarifying question in "reply" in the same language, offering two or three things it could mean.

Rules:
- "month" is YYYY-MM only when a specific month is named (resolve "last month", "November", "pichle mahine" using today's date); otherwise null.
- If the question continues the previous one ("and last month?", "what about class 12?"), reuse the earlier request with the change.
- Never invent numbers or names. Never answer money or student questions in "reply".

App guide (id: title):
${HELP.map((e) => `- ${e.id}: ${e.title}. ${e.text}`).join('\n')}`;

const clamp = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

// Only accept what the app can act on; anything else is dropped.
export function cleanIntent(raw, batches) {
  const ids = new Set(batches.map((b) => b.id));
  const out = { intent: INTENTS.includes(raw?.intent) ? raw.intent : 'other' };
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(raw?.month || '')) out.month = raw.month;
  if (PERIODS.includes(raw?.period)) out.period = raw.period;
  if (APP_STATUSES.includes(raw?.status)) out.status = raw.status;
  if (APP_CLASSES.includes(raw?.klass)) out.klass = raw.klass;
  out.batches = (Array.isArray(raw?.batches) ? raw.batches : []).filter((id) => ids.has(id)).slice(0, 12);
  const student = clamp(raw?.student, 60).replace(/[^\p{L}\p{N}\s.'-]/gu, '');
  if (student) out.student = student;
  if (HELP.some((e) => e.id === raw?.help_id)) out.help_id = raw.help_id;
  const reply = clamp(raw?.reply, 700);
  if (reply) out.reply = reply;
  return out;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return ok(res, { error: 'POST only' }, 405);
  const cfg = config();
  if (!cfg.supaUrl || !cfg.serviceKey) return ok(res, { error: 'Not set up yet' }, 500);
  const key = process.env.GEMINI_API_KEY;
  try {
    const owner = await ownerFromToken((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    if (!owner) return ok(res, { error: 'Not allowed' }, 401);
    if (!key) return ok(res, { error: 'ai_not_configured' }, 503);
    if (limited(owner)) return ok(res, { error: 'Too many questions' }, 429);

    const b = req.body || {};
    const question = clamp(b.question, 500);
    if (!question) return ok(res, { error: 'Ask a question first' }, 400);
    const batches = (Array.isArray(b.batches) ? b.batches : [])
      .filter((x) => x && /^[\w-]{1,64}$/.test(String(x.id)) && typeof x.name === 'string')
      .slice(0, 60)
      .map((x) => ({ id: String(x.id), name: x.name.slice(0, 80) }));
    const today = /^\d{4}-\d{2}-\d{2}$/.test(b.today || '') ? b.today : new Date().toISOString().slice(0, 10);
    // earlier turns: what the person asked, and what that was understood as. Never the answers, which hold names.
    const turns = (Array.isArray(b.history) ? b.history : []).slice(-3).flatMap((h) => {
      const q = clamp(h?.q, 300);
      if (!q) return [];
      return [
        { role: 'user', parts: [{ text: q }] },
        { role: 'model', parts: [{ text: JSON.stringify(cleanIntent(h.intent || {}, batches)) }] },
      ];
    });

    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL()}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt({ today, batches }) }] },
        contents: [...turns, { role: 'user', parts: [{ text: question }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 600, responseMimeType: 'application/json', responseSchema: SCHEMA },
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error('Gemini error', r.status, j.error?.message);
      return ok(res, { error: r.status === 404 || /no longer available|not found/i.test(j.error?.message || '') ? 'The AI model needs updating. Please tell the developer.' : 'The AI service is not answering right now. Please try again in a moment.' }, 502);
    }
    const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
    let raw;
    try {
      raw = JSON.parse(text);
    } catch {
      return ok(res, { error: 'The AI gave an answer I could not read. Try rephrasing.' }, 502);
    }
    return ok(res, { intent: cleanIntent(raw, batches) });
  } catch (e) {
    return ok(res, { error: String(e.message || e) }, 500);
  }
}
