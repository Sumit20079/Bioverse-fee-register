import { useEffect, useRef, useState } from 'react';
import Sheet from './Sheet';
import { Icon } from './Icons';
import { rupees } from '../lib/format';
import { answer, fromIntent, SUGGESTIONS } from '../lib/assistant/engine';
import { askAI } from '../lib/assistant/ai';
import { RECORD_INTENTS, recordsIntent, runRecords } from '../lib/assistant/records';
import { toEnglish } from '../lib/assistant/lang';
import { loadApplications } from '../lib/admissions';
import { loadAllExams } from '../lib/exams';
import { monthLabel, todayISO } from '../lib/dates';

const WELCOME = {
  role: 'bot',
  text: 'Hi! Ask me who has or has not paid, how much was collected or is still to come, how many applications came in, how a test went, or how to do something in the app.',
};

// Applications and test marks live on the server: fetched when a question needs them, kept for a minute.
let recCache = null;
async function loadRecords() {
  if (recCache && Date.now() - recCache.at < 60000) return recCache;
  const [apps, ex] = await Promise.all([loadApplications(), loadAllExams()]);
  recCache = { at: Date.now(), apps, exams: ex.exams, marks: ex.exam_marks };
  return recCache;
}
const RECORDS_OFFLINE = 'Admissions and test marks are kept online, so I need internet for those. Try again when you are connected.';

// The conversation lives for this visit, so tapping a student and coming back keeps it. A reload starts fresh.
let saved = [WELCOME];

export default function AssistantSheet({ data, onClose, onOpenStudent, onOpenApp }) {
  const [msgs, setMsgs] = useState(saved);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const msgsRef = useRef(msgs);
  msgsRef.current = msgs;
  saved = msgs;

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' });
  }, [msgs, busy]);

  const ask = async (q) => {
    q = q.trim();
    if (!q || busy) return;
    setText('');
    const today = todayISO();
    const month = today.slice(0, 7);
    // what was asked before and how it was understood (never the answers, which hold student names)
    const history = msgsRef.current.flatMap((m, i, all) => (m.role === 'bot' && m.intent && all[i - 1]?.role === 'user' ? [{ q: all[i - 1].text, intent: m.intent }] : []));
    setMsgs((m) => [...m, { role: 'user', text: q }]);
    // admissions and test marks come from the server
    const q2 = toEnglish(q);
    const rec = recordsIntent(q2, { today }) || recordsIntent(q, { today });
    if (rec) {
      setBusy(true);
      try {
        const [recs] = await Promise.all([loadRecords(), new Promise((res) => setTimeout(res, 500))]);
        const out = runRecords(rec, { data, today, ...recs }, q2 || q);
        setMsgs((m) => [...m, { role: 'bot', ...(out || { text: 'I could not work that out. Try “how many new applications?” or “what was the last test’s average?”.', soft: true }) }]);
      } catch {
        setMsgs((m) => [...m, { role: 'bot', text: RECORDS_OFFLINE, soft: true }]);
      } finally {
        setBusy(false);
        inputRef.current?.focus();
      }
      return;
    }
    let r = null;
    try {
      r = answer(q, { data, today, month }) || (q2 && q2 !== q.toLowerCase() ? answer(q2, { data, today, month }) : null);
    } catch {
      r = null;
    }
    if (r) {
      // a short "typing" pause so the reply does not snap in instantly; longer answers take a touch longer
      setBusy(true);
      const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const wait = calm ? 150 : Math.min(1100, 500 + (r.text?.length || 0) * 4 + (r.items?.length || 0) * 25);
      await new Promise((res) => setTimeout(res, wait));
      setMsgs((m) => [...m, { role: 'bot', ...r }]);
      setBusy(false);
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const intent = await askAI(q, history, { batches: data.allBatches || data.batches, today });
      let out = null;
      try {
        if (RECORD_INTENTS.includes(intent.intent)) {
          const recs = await loadRecords();
          out = runRecords({ ...intent, period: intent.period }, { data, today, ...recs }, q);
        } else out = fromIntent(intent, { data, today, month });
      } catch {
        out = RECORD_INTENTS.includes(intent.intent) ? { text: RECORDS_OFFLINE, soft: true } : null;
      }
      if (out) setMsgs((m) => [...m, { role: 'bot', ...out, intent }]);
      else if (intent.reply) setMsgs((m) => [...m, { role: 'bot', text: intent.reply, ai: true, intent }]);
      else setMsgs((m) => [...m, { role: 'bot', text: 'I am not sure what you mean. Try asking about fees, dues, a student, or how to do something in the app.', soft: true }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: 'bot', text: `${e.message} You can try: “who hasn’t paid this month?”, “how much did I collect today?” or “how do I add a student?”.`, soft: true }]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const pick = (it) => {
    if (it.appId) return onOpenApp?.(it.appId);
    if (it.askMarks || it.noOpen) return ask(`What did ${it.name} score?`);
    if (it.ask) return ask(`Did ${it.name} pay for ${monthLabel(it.month)}?`);
    const s = data.students.find((x) => x.id === it.studentId);
    if (s) onOpenStudent(s, it.month);
  };

  return (
    <Sheet title="Ask Fee Register" subtitle="Fees, admissions, tests and how-to help" onClose={onClose}>
      <div className="asst" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={'asst-msg ' + (m.role === 'user' ? 'me' : 'bot') + (m.soft ? ' soft' : '')}>
            {m.title && <div className="asst-tag">{m.title}</div>}
            <div className="asst-text">{m.text}</div>
            {m.items?.length > 0 && (
              <ul className="asst-items">
                {m.items.map((it) => (
                  <li key={it.appId || it.studentId}>
                    <button type="button" onClick={() => pick(it)}>
                      <span className="n">
                        <b>{it.name}</b>
                        {it.sub && <small>{it.sub}</small>}
                      </span>
                      {it.amount != null && <span className="a">{rupees(it.amount)}</span>}
                      <Icon.Right width={16} height={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {m.hint && <div className="asst-hint">{m.hint}</div>}
            {m.ai && <div className="asst-hint">AI reply · based on the app guide</div>}
          </div>
        ))}
        {busy && (
          <div className="asst-msg bot" aria-label="Thinking">
            <div className="asst-dots"><i /><i /><i /></div>
          </div>
        )}
        {msgs.length === 1 && (
          <div className="asst-chips">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => ask(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>
      <form
        className="asst-form"
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
      >
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask anything about fees or the app" aria-label="Your question" maxLength={300} enterKeyHint="send" />
        <button type="submit" className="asst-send" aria-label="Send" disabled={busy || !text.trim()}>
          <Icon.Right width={20} height={20} strokeWidth={2.2} />
        </button>
      </form>
    </Sheet>
  );
}
