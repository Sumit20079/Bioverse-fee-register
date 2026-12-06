import { useEffect, useState } from 'react';
import { loadServerData } from '../lib/serverData';
import { monthReport } from '../lib/insights';
import { dateLabel } from '../lib/dates';
import { num } from '../lib/marks';
import { rupees } from '../lib/format';

const Delta = ({ now, before, unit = '' }) => {
  if (now === null || before === null || now === before) return null;
  const up = now > before;
  return <small className={'rp-delta ' + (up ? 'up' : 'down')}>{up ? '▲' : '▼'} {Math.abs(Math.round((now - before) * 10) / 10)}{unit} vs last month</small>;
};

// The summary part of the monthly report: fees by batch, admissions, tests, students, who needs attention, things worth noting.
export default function ReportInsights({ data, month, today }) {
  const [srv, setSrv] = useState(null);
  const [off, setOff] = useState(false);

  useEffect(() => {
    let live = true;
    setOff(false);
    loadServerData().then((d) => live && setSrv(d)).catch(() => live && setOff(true));
    return () => {
      live = false;
    };
  }, [month]);

  const r = monthReport({ data, apps: srv?.apps || [], exams: srv?.exams || [], marks: srv?.marks || [], days: srv?.days || [], month, today });
  return (
    <div className="rp">
      <div className="rp-grid">
        <div className="rp-card">
          <small>Collected</small>
          <b>{rupees(r.fees.collected)}</b>
          <small>{r.fees.rate !== null ? `${r.fees.rate}% of ${rupees(r.fees.expected)}` : 'nothing expected'}</small>
          <Delta now={r.fees.rate} before={r.fees.prevRate} unit=" pts" />
        </div>
        <div className="rp-card">
          <small>Still due</small>
          <b>{rupees(r.fees.pending)}</b>
          <small>{r.fees.due} student{r.fees.due === 1 ? '' : 's'}</small>
        </div>
        <div className="rp-card">
          <small>Students</small>
          <b>{r.students.active}</b>
          <small>{`${r.students.joined.length} joined · ${r.students.left.length} left`}</small>
        </div>
        <div className="rp-card">
          <small>Applications</small>
          <b>{srv ? r.admissions.total : '–'}</b>
          <small>{srv ? `${r.admissions.byStatus.enrolled} enrolled` : off ? 'needs internet' : 'loading…'}</small>
        </div>
      </div>

      {off && <p className="notice no-print">Admissions and test details need internet. The fee part below still works offline.</p>}

      {r.notes.length > 0 && (
        <section>
          <h3>Worth noting</h3>
          <ul className="rp-notes">{r.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </section>
      )}

      {r.fees.byBatch.length > 0 && (
        <section>
          <h3>Fees by batch</h3>
          <table>
            <thead><tr><th>Batch</th><th className="num">Collected</th><th className="num">Due</th><th className="num">Rate</th></tr></thead>
            <tbody>
              {r.fees.byBatch.map((b) => (
                <tr key={b.id}><td>{b.name}</td><td className="num">{rupees(b.collected)}</td><td className="num">{b.due ? `${b.due} · ${rupees(b.pending)}` : '–'}</td><td className="num">{b.rate === null ? '–' : `${b.rate}%`}</td></tr>
              ))}
            </tbody>
          </table>
          {r.fees.topOwing.length > 0 && <p className="muted small">Biggest dues: {r.fees.topOwing.slice(0, 5).map((o) => `${o.name} ${rupees(o.owes)}`).join(', ')}</p>}
          {r.longOverdue.length > 0 && <p className="muted small">Owing 3 or more months: {r.longOverdue.slice(0, 8).map((o) => `${o.name} (${o.months})`).join(', ')}</p>}
        </section>
      )}

      {srv && (
        <section>
          <h3>Admissions</h3>
          {r.admissions.total === 0 ? <p className="muted small">No new applications this month.</p> : (
            <p className="small">
              {r.admissions.total} new: {r.admissions.byStatus.enrolled} enrolled · {r.admissions.byStatus.counselled} counselled · {r.admissions.byStatus.new} not yet seen{r.admissions.byStatus.dropped ? ` · ${r.admissions.byStatus.dropped} dropped` : ''}.
              {r.admissions.byClass.length > 0 && <> By class: {r.admissions.byClass.map((c) => `${c.k} (${c.n})`).join(', ')}.</>}
              {r.admissions.bySource.length > 0 && <> Heard about us from: {r.admissions.bySource.map((c) => `${c.k} (${c.n})`).join(', ')}.</>}
            </p>
          )}
        </section>
      )}

      {srv && (
        <section>
          <h3>Tests</h3>
          {r.tests.length === 0 ? <p className="muted small">No tests were held this month.</p> : (
            <table>
              <thead><tr><th>Test</th><th className="num">Average</th><th className="num">Took it</th></tr></thead>
              <tbody>
                {r.tests.map((t) => (
                  <tr key={t.id}>
                    <td>{t.name}<br /><small className="muted">{t.batch} · {dateLabel(t.held_on)}{t.top ? ` · top ${t.top.name} ${num(t.top.score)}` : ''}</small></td>
                    <td className="num">{t.average === null ? '–' : `${num(t.average)}/${num(t.total)} (${num(t.averagePct)}%)`}</td>
                    <td className="num">{t.taken}{t.absent ? ` (+${t.absent} abs)` : ''}{t.below ? <><br /><small className="muted">{t.below} below 40%</small></> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {srv && r.attendance.byBatch.length > 0 && (
        <section>
          <h3>Attendance</h3>
          <table>
            <thead><tr><th>Batch</th><th className="num">Classes</th><th className="num">Attendance</th></tr></thead>
            <tbody>
              {r.attendance.byBatch.map((b) => (
                <tr key={b.name}><td>{b.name}</td><td className="num">{b.held}</td><td className="num">{b.pct === null ? '–' : `${num(b.pct)}%`}</td></tr>
              ))}
            </tbody>
          </table>
          {r.attendance.mostAbsent.length > 0 && <p className="muted small">Most absences: {r.attendance.mostAbsent.map((a) => `${a.name} (${a.absent} of ${a.held})`).join(', ')}</p>}
          {r.attendance.streaks.length > 0 && <p className="small"><b>Missing classes in a row:</b> {r.attendance.streaks.map((k) => `${k.name} (${k.streak})`).join(', ')}</p>}
        </section>
      )}

      {srv && r.alerts.length > 0 && (
        <section>
          <h3>Needs attention</h3>
          <ul className="rp-notes">{r.alerts.slice(0, 10).map((a) => <li key={a.name + a.batch}><b>{a.name}</b> <small className="muted">{a.batch}</small><br /><small>{a.reasons.join('; ')}</small></li>)}</ul>
        </section>
      )}

      {r.students.joined.length > 0 && (
        <section>
          <h3>Joined this month</h3>
          <p className="small">{r.students.joined.map((j) => `${j.name} (${j.batch})`).join(', ')}</p>
        </section>
      )}

    </div>
  );
}
