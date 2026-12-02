// The AI behind the chat helper. The app only calls this for questions its built-in part could not answer.
// It is sent the question and a numbers-only summary (no student names or phone numbers), never the database.
import { config, ok, ownerFromToken } from './_lib.js';
import { helpDigest } from '../src/lib/assistant/help.js';

const MODEL = () => process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const hits = new Map(); // owner -> recent request times (best effort; resets when the server restarts)
const LIMIT = 40;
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

export const systemPrompt = (context) => `You are the help assistant inside "Fee Register", the app Bio-Verse coaching centre uses to track tuition fees. You talk to the teacher or an assistant who runs it.

Rules:
- Answer only about this app and the fee numbers in the summary below. If something else is asked, say briefly that you can only help with the fee register.
- Be short: at most four sentences, plain words, no markdown headings. Amounts use the rupee sign.
- Never invent features, buttons or numbers. If the app list below does not say it, say you are not sure and suggest the About section in Settings.
- You do NOT have individual student names or payment records. For "did <name> pay?" or "who has not paid?" tell them to ask it exactly that way in this chat (for example "did Riya pay?" or "who hasn't paid in class 11 this month?"), because the app answers those from its own data.

What the app can do:
${helpDigest()}

Summary of the numbers right now (numbers only):
${JSON.stringify(context)}`;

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
    const question = String(b.question || '').trim().slice(0, 500);
    if (!question) return ok(res, { error: 'Ask a question first' }, 400);
    const context = JSON.stringify(b.context || {}).length < 8000 ? b.context || {} : {};
    const history = (Array.isArray(b.history) ? b.history : [])
      .slice(-6)
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
      .map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text.slice(0, 600) }] }));

    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL()}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt(context) }] },
        contents: [...history, { role: 'user', parts: [{ text: question }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 500 },
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error('Gemini error', r.status, j.error?.message);
      return ok(res, { error: r.status === 404 || /no longer available|not found/i.test(j.error?.message || '') ? 'The AI model needs updating. Please tell the developer.' : 'The AI service is not answering right now. Please try again in a moment.' }, 502);
    }
    const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
    if (!text) return ok(res, { error: 'The AI gave no answer. Try rephrasing.' }, 502);
    return ok(res, { text });
  } catch (e) {
    return ok(res, { error: String(e.message || e) }, 500);
  }
}
