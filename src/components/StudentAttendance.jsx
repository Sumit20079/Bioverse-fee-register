import { SkelRows } from './Skeleton';
import { useEffect, useState } from 'react';
import { loadClassDays } from '../lib/classdays';
import { shortDay, studentMonths } from '../lib/attendance';
import { monthLabel } from '../lib/dates';

// One student's attendance, month by month: days present, days absent and which dates they missed.
export default function StudentAttendance({ student }) {
  const [days, setDays] = useState(null);
  const [off, setOff] = useState(false);
  useEffect(() => {
    let live = true;
    loadClassDays(student.batch_id).then((d) => live && setDays(d)).catch(() => live && setOff(true));
    return () => {
      live = false;
    };
  }, [student.batch_id]);
  if (off) return <p className="muted small">Attendance needs internet.</p>;
  if (!days) return <SkelRows n={1} label="Loading attendance" />;
  const months = studentMonths(days, student, 6);
  if (!months.length) return <p className="muted small">No attendance has been taken for this batch yet.</p>;
  return (
    <div className="att-student">
      {months.map((m) => (
        <div className="att-month" key={m.month}>
          <b>{monthLabel(m.month)}</b>
          <div className="bar" aria-hidden="true"><i style={{ width: `${m.pct}%` }} /></div>
          <span className="small"><b>{m.present}</b> present · <b>{m.absent}</b> absent · {m.held} classes ({m.pct}%)</span>
          {m.absent > 0 && <small>Absent on {m.absentDates.map((d) => shortDay(d)).join(', ')}</small>}
        </div>
      ))}
    </div>
  );
}
