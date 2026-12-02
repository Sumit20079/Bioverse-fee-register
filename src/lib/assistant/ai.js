import { supabase } from '../db';

// Asks the server's AI to UNDERSTAND a question (any wording or language). It returns a small structured request
// ({ intent, month, batches, student, ... }) that the app answers from its own data, so no student data is sent.
// Throws an Error whose message is safe to show to the teacher.
export async function askAI(question, history, { batches, today }) {
  if (!supabase) throw new Error('The AI helper needs the signed-in app (it is not available in the demo).');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('I need internet for that one. Try again when you are back online.');
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Please sign in again.');
  let r;
  try {
    r = await fetch('/api/assistant', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify({ question, history, today, batches: batches.map((b) => ({ id: b.id, name: b.name })) }),
    });
  } catch {
    throw new Error('I could not reach the server. Check your internet and try again.');
  }
  const j = await r.json().catch(() => ({}));
  if (j.error === 'ai_not_configured') throw new Error('The AI helper is not switched on yet. I can still answer questions about fees and how the app works.');
  if (r.status === 429) throw new Error('That was a lot of questions in a short time. Please try again in a few minutes.');
  if (!r.ok || !j.intent) throw new Error(j.error || `I could not get an answer right now (error ${r.status}). Please try again.`);
  return j.intent;
}
