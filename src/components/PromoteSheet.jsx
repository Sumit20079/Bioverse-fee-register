import { useMemo, useState } from 'react';
import Sheet from './Sheet';
import Avatar from './Avatar';
import { rupees } from '../lib/format';
import { addMonths, currentMonth, monthLabel } from '../lib/dates';
import { nextName, suggestNext } from '../lib/promote';

// Year-end: move a whole batch up to the next class in one step. Untick anyone who stays behind.
export default function PromoteSheet({ from, students, batches, onConfirm, onClose }) {
  const roster = useMemo(() => students.filter((s) => s.batch_id === from.id && s.active).sort((a, b) => a.name.localeCompare(b.name)), [students, from.id]);
  const others = batches.filter((b) => b.id !== from.id);
  const [to, setTo] = useState(() => suggestNext(from, batches)?.id || others[0]?.id || '');
  const now = currentMonth();
  const months = Array.from({ length: 8 }, (_, i) => addMonths(now, i));
  const [fromMonth, setFromMonth] = useState(now);
  const [skip, setSkip] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const dest = others.find((b) => b.id === to);
  const moving = roster.filter((s) => !skip.has(s.id));
  const guess = suggestNext(from, batches);
  const toggle = (id) =>
    setSkip((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  return (
    <Sheet title="Promote to next class" subtitle={`From ${from.name}`} onClose={onClose}>
      {others.length === 0 ? (
        <p className="muted">There is no other batch yet. Create next year's batch first (Batches → +), then come back.</p>
      ) : roster.length === 0 ? (
        <p className="muted">There are no active students in this batch.</p>
      ) : (
        <>
          <div className="field">
            <label htmlFor="pr-to">Move to</label>
            <select id="pr-to" value={to} onChange={(e) => setTo(e.target.value)}>
              {others.map((b) => (
                <option key={b.id} value={b.id}>{b.name} · {rupees(b.fee)}/mo</option>
              ))}
            </select>
            {!guess && <p className="hint">Looking for "{nextName(from.name)}"? Create that batch first if it is missing.</p>}
          </div>
          <div className="field">
            <label htmlFor="pr-from">Starting from</label>
            <select id="pr-from" value={fromMonth} onChange={(e) => setFromMonth(e.target.value)}>
              {months.map((m) => (
                <option key={m} value={m}>{monthLabel(m)}{m === now ? ' (this month)' : ''}</option>
              ))}
            </select>
            <p className="hint">Pick a future month to plan ahead: students switch on their own from that month, and earlier months keep the old fee.</p>
          </div>
          <p className="muted small">Untick anyone who is staying in {from.name} or leaving.</p>
          <ul className="att-list">
            {roster.map((s) => {
              const on = !skip.has(s.id);
              return (
                <li key={s.id}>
                  <button type="button" className={'att-row' + (on ? '' : ' gone')} aria-pressed={on} onClick={() => toggle(s.id)}>
                    <Avatar name={s.name} />
                    <span className="n">{s.name}</span>
                    <span className="att-pill">{on ? 'Moves up' : 'Stays'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {dest && dest.fee !== from.fee && <p className="hint">Fee changes from {rupees(from.fee)} to {rupees(dest.fee)} per month.</p>}
          <button
            className="btn"
            disabled={busy || !dest || !moving.length}
            onClick={() => {
              setBusy(true);
              onConfirm(moving, dest, fromMonth);
            }}
          >
            Move {moving.length} student{moving.length === 1 ? '' : 's'} to {dest ? dest.name : '…'}
          </button>
        </>
      )}
      <button className="btn secondary" disabled={busy} onClick={onClose}>Cancel</button>
    </Sheet>
  );
}
