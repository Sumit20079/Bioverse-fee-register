import { useEffect, useState } from 'react';
import { Icon } from './Icons';
import { loadRecentDays } from '../lib/classdays';
import { classExpected, scheduleLabel } from '../lib/attendance';

const back = (date, n) => {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

// Overview card: today's classes that still need attendance, one tap to open each.
export default function TodayClasses({ batches, today, idle, onOpen }) {
  const [days, setDays] = useState(null);
  useEffect(() => {
    if (!idle) return;
    let live = true;
    loadRecentDays(back(today, 15)).then((d) => live && setDays(d)).catch(() => live && setDays(null));
    return () => { live = false; };
  }, [idle, today]);
  if (!days) return null;
  const todo = batches.filter((b) => !days.some((d) => d.batch_id === b.id && d.held_on === today) && classExpected(b, today, days));
  if (!todo.length) return null;
  return (
    <section className="today-card" aria-label="Attendance to mark today">
      <h2>Mark attendance today</h2>
      {todo.map((b) => (
        <button key={b.id} type="button" className="today-row" onClick={() => onOpen(b.id)}>
          <Icon.Attendance />
          <span><b>{b.name}</b>{b.schedule ? <small>{scheduleLabel(b.schedule)}</small> : null}</span>
          <i aria-hidden="true">›</i>
        </button>
      ))}
    </section>
  );
}
