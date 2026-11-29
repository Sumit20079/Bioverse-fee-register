import { useState } from 'react';
import Sheet from './Sheet';
import Avatar from './Avatar';
import { Icon } from './Icons';
import { rupees } from '../lib/format';

// WhatsApp only lets you send one chat at a time, so this lists everyone who owes money with a ready message and one tap each.
// A student turns to "Sent" once you tap, and that is remembered for the rest of the day so you can pick up where you left off.
const key = () => `bv-reminded-${new Date().toISOString().slice(0, 10)}`;
const loadSent = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(key()) || '[]'));
  } catch {
    return new Set();
  }
};

export default function RemindAll({ items, onClose }) {
  const [sent, setSent] = useState(loadSent);
  const rows = items.map((it) => {
    const c = it.contacts.find((x) => x.wa && x.role === 'Parent') || it.contacts.find((x) => x.wa);
    return { it, c };
  });
  const reachable = rows.filter((r) => r.c);
  const done = reachable.filter((r) => sent.has(r.it.d.student.id)).length;

  const send = (id) => {
    const next = new Set(sent).add(id);
    setSent(next);
    try {
      localStorage.setItem(key(), JSON.stringify([...next]));
    } catch {
      /* private mode: it just won't be remembered */
    }
  };
  const next = reachable.find((r) => !sent.has(r.it.d.student.id));

  return (
    <Sheet title="Remind everyone" subtitle={`${done} of ${reachable.length} sent on WhatsApp${rows.length > reachable.length ? ` · ${rows.length - reachable.length} without a number` : ''}`} onClose={onClose}>
      {next && (
        <a className="btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, textDecoration: 'none', marginBottom: 12 }} href={next.c.wa} target="_blank" rel="noreferrer" onClick={() => send(next.it.d.student.id)}>
          <Icon.Chat width={18} height={18} /> Send next: {next.it.d.student.name}
        </a>
      )}
      {!next && reachable.length > 0 && <p className="notice" style={{ marginBottom: 12 }}>Everyone with a number has been reminded today.</p>}
      <div className="list" style={{ margin: 0 }}>
        {rows.map(({ it, c }) => {
          const st = it.d.student;
          const isSent = sent.has(st.id);
          return (
            <div className="row" key={st.id}>
              <Avatar name={st.name} size={36} />
              <div className="who" style={{ flex: 1, minWidth: 0 }}>
                <div className="n">{st.name}</div>
                <div className="d">{rupees(it.d.amount)} · {it.d.batch.name}{c ? ` · ${c.role}` : ''}</div>
              </div>
              {c ? (
                <a className={'sbtn' + (isSent ? '' : ' primary')} href={c.wa} target="_blank" rel="noreferrer" onClick={() => send(st.id)} aria-label={`${isSent ? 'Send again to' : 'WhatsApp'} ${st.name}`}>
                  {isSent ? <><Icon.Check width={16} height={16} /> Sent</> : <><Icon.Chat width={16} height={16} /> Send</>}
                </a>
              ) : (
                <span className="muted small">No number</span>
              )}
            </div>
          );
        })}
      </div>
      <p className="hint" style={{ marginTop: 10 }}>The message is the same one the single Send buttons use. WhatsApp opens with it ready; just tap send there.</p>
    </Sheet>
  );
}
