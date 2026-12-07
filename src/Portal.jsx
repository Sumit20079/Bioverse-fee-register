import { useEffect, useState } from 'react';
import { SkelRows } from './components/Skeleton';
import { monthLabel } from './lib/dates';
import { num } from './lib/marks';
import { shortDay } from './lib/attendance';

const rupees = (n) => '₹' + Number(n).toLocaleString('en-IN');
const when = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });

// What a parent sees at /?p=<token>: read-only, no login.
export default function Portal({ token }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    document.title = 'Bio-Verse · Student progress';
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex';
    document.head.appendChild(robots);
    fetch(`/api/portal?t=${encodeURIComponent(token)}`)
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'Could not load');
        setD(j);
      })
      .catch((e) => setErr(e.message));
    return () => robots.remove();
  }, [token]);

  return (
    <main className="pt">
      <header className="pt-head">
        <img src="/bv-logo.png" alt="" width="56" height="41" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        <div><b>Bio-Verse</b><small>Student progress</small></div>
      </header>
      {err && <p className="notice" role="alert">{err}</p>}
      {!d && !err && <SkelRows n={4} />}
      {d && (
        <>
          <h1>{d.name}</h1>
          <p className="muted">{d.batch}{d.schedule ? ` · ${d.schedule}` : ''}</p>
          {d.next && <p className="pt-next">Next class: <b>{d.next.date === d.today ? 'Today' : when(d.next.date)}</b>{d.next.time ? ` at ${new Date(`1970-01-01T${d.next.time}:00`).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()}` : ''}</p>}

          <section className="pt-card">
            <h2>Fees</h2>
            {d.fees.dueMonths.length ? (
              <p><b>{rupees(d.fees.amount)}</b> pending for {d.fees.dueMonths.map((m) => monthLabel(m)).join(', ')}{d.fees.partial ? ' (balance after a part payment)' : ''}.</p>
            ) : <p>All fees are paid. ✅</p>}
            {d.payments.length > 0 && (
              <table>
                <thead><tr><th>For</th><th>Paid on</th><th className="num">Amount</th></tr></thead>
                <tbody>
                  {d.payments.map((p, i) => (
                    <tr key={i}><td>{monthLabel(p.month)}</td><td>{shortDay(p.paid_on)}{p.receipt ? <><br /><small className="muted">{p.receipt}</small></> : null}</td><td className="num">{rupees(p.amount)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="pt-card">
            <h2>Attendance</h2>
            {d.attendance.length ? d.attendance.map((a) => (
              <p key={a.month}><b>{monthLabel(a.month)}</b>: present {a.present} of {a.held} days ({num(a.pct)}%){a.absent ? <><br /><small className="muted">Absent: {a.absentDates.map((x) => shortDay(x)).join(', ')}</small></> : null}</p>
            )) : <p className="muted">No attendance recorded yet.</p>}
          </section>

          <section className="pt-card">
            <h2>Tests{d.avgPct !== null ? ` · average ${num(d.avgPct)}%` : ''}</h2>
            {d.tests.length ? (
              <table>
                <thead><tr><th>Test</th><th className="num">Marks</th><th className="num">Rank</th><th className="num">Class avg</th></tr></thead>
                <tbody>
                  {[...d.tests].reverse().map((t, i) => (
                    <tr key={i}>
                      <td>{t.name}<br /><small className="muted">{shortDay(t.date)}</small></td>
                      <td className="num">{t.absent ? 'Absent' : `${num(t.score)}/${num(t.total)}`}</td>
                      <td className="num">{t.rank ? `${t.rank}/${t.of}` : '–'}</td>
                      <td className="num">{t.classPct !== null ? `${num(t.classPct)}%` : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="muted">No test marks yet.</p>}
          </section>
          <p className="muted small">Updated {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. Please keep this link private.</p>
        </>
      )}
    </main>
  );
}
