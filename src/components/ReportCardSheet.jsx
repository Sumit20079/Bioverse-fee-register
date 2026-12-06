import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { loadServerData } from '../lib/serverData';
import { sendReportCardTelegram } from '../lib/classdays';
import { reportCard, reportCardText } from '../lib/reportcard';
import { currentMonth, dateLabel, monthLabel, todayISO } from '../lib/dates';
import { num } from '../lib/marks';
import { receiptContact, rupees, waLink } from '../lib/format';
import { shortDay } from '../lib/attendance';

// A one-page report card for a student: recent tests, attendance, fee status. Print / Save PDF, WhatsApp, or Telegram to the parents.
export default function ReportCardSheet({ student, batches, payments, tgCount = 0, flash, onClose }) {
  const [srv, setSrv] = useState(null);
  const [off, setOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const month = currentMonth();
  useEffect(() => {
    let live = true;
    loadServerData().then((d) => live && setSrv(d)).catch(() => live && setOff(true));
    return () => {
      live = false;
    };
  }, []);

  const data = { batches, allBatches: batches, students: [student], payments };
  const rc = reportCard({ student, data, exams: srv?.exams || [], marks: srv?.marks || [], days: srv?.days || [], month, today: todayISO() });
  const to = receiptContact(student);
  const wa = to ? waLink(to.phone, reportCardText(rc)) : null;

  async function telegram() {
    setBusy(true);
    try {
      const r = await sendReportCardTelegram(student.id, month);
      flash?.(r.sent ? `Sent to ${r.sent} parent${r.sent === 1 ? '' : 's'} on Telegram` : 'No parent is connected on Telegram yet');
    } catch (e) {
      flash?.(e.message);
    }
    setBusy(false);
  }

  return createPortal(
    <div className="report-overlay rc-overlay" role="dialog" aria-label="Report card">
      <div className="rc-actions no-print">
        <button className="sbtn" onClick={onClose}>Back</button>
        <button className="sbtn primary" onClick={() => window.print()}>Print / Save PDF</button>
      </div>
      <div className="rc-actions no-print" style={{ paddingTop: 0 }}>
        {wa && <a className="sbtn" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>}
        <button className="sbtn" disabled={busy || !tgCount || off} onClick={telegram}>{tgCount ? 'Telegram to parents' : 'Telegram (not connected)'}</button>
      </div>
      {off && <p className="notice no-print" style={{ margin: '0 20px' }}>Test marks and attendance need internet. Connect and open this again to include them.</p>}
      <div className="print-area rc-page">
        <div className="rc-card">
          <div className="rc-head">
            <img src="/bv-logo.png" alt="" width="64" height="47" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <div>
              <h1>Bio-Verse</h1>
              <p>Report card · {monthLabel(month)}</p>
            </div>
          </div>
          <dl className="rc-meta">
            <div><dt>Student</dt><dd>{rc.name}</dd></div>
            <div><dt>Batch</dt><dd>{rc.batch}</dd></div>
          </dl>

          <h2 className="rc-h">Tests</h2>
          {!srv && !off ? <p className="muted small">Loading…</p> : rc.tests.length === 0 ? <p className="muted small">No test marks yet.</p> : (
            <table className="rc-table">
              <thead><tr><th>Test</th><th className="num">Marks</th><th className="num">Rank</th><th className="num">Class avg</th></tr></thead>
              <tbody>
                {rc.tests.map((t, i) => (
                  <tr key={i}>
                    <td>{t.name}<br /><small>{dateLabel(t.date)}</small></td>
                    <td className="num">{t.absent ? 'Absent' : `${num(t.score)}/${num(t.total)} (${num(t.pct)}%)`}</td>
                    <td className="num">{t.rank ? `${t.rank} of ${t.of}` : '–'}</td>
                    <td className="num">{t.classPct === null ? '–' : `${num(t.classPct)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {rc.avgPct !== null && <p className="rc-sum">Average: <b>{num(rc.avgPct)}%</b></p>}

          <h2 className="rc-h">Attendance</h2>
          {rc.attendance.length === 0 ? <p className="muted small">{srv ? 'No attendance recorded yet.' : '…'}</p> : (
            <table className="rc-table">
              <thead><tr><th>Month</th><th className="num">Present</th><th className="num">Attendance</th></tr></thead>
              <tbody>
                {rc.attendance.map((a) => (
                  <tr key={a.month}>
                    <td>{monthLabel(a.month)}{a.absent ? <><br /><small>Absent: {a.absentDates.map((d) => shortDay(d)).join(', ')}</small></> : null}</td>
                    <td className="num">{a.present} of {a.held}</td>
                    <td className="num">{num(a.pct)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h2 className="rc-h">Fees</h2>
          <p className="rc-sum">
            {rc.fees.dueMonths.length ? <>{rc.fees.dueMonths.length} month{rc.fees.dueMonths.length === 1 ? '' : 's'} due ({rc.fees.dueMonths.map((m) => monthLabel(m)).join(', ')}): <b>{rupees(rc.fees.amount)}</b></> : <b>Paid up ✅</b>}
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
