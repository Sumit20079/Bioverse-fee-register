import ReportTabs from './ReportTabs';
import { useState } from 'react';
import { Icon } from './Icons';
import { sendReportNow } from '../lib/serverData';
import { dateLabel, monthLabel } from '../lib/dates';
import { feeFor } from '../lib/calc';
import { download, rupees, toCsv } from '../lib/format';
import ReportInsights from './ReportInsights';

export default function Report({ view, data, today, month, onClose, onOpenBatch, onSwitch }) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState('');
  async function sendToTelegram() {
    setSending(true);
    setSent('');
    try {
      await sendReportNow(month);
      setSent('Sent to your Telegram.');
    } catch (e) {
      setSent(e.message);
    }
    setSending(false);
  }

  function exportCsv() {
    const rows = [['Batch', 'Student', 'Student phone', 'Parent phone', 'Month', 'Status', 'Amount received', 'Balance due', 'Date paid', 'Note']];
    for (const v of view.batches) {
      for (const { student, payment, status, balance } of v.rows) {
        rows.push([
          v.batch.name,
          student.name,
          student.phone,
          student.parent_phone || '',
          month,
          status === 'paid' ? 'Paid' : status === 'part' ? 'Part paid' : 'Due',
          payment ? payment.amount : '',
          balance || '',
          payment ? payment.paid_on : '',
          payment ? payment.note : '',
        ]);
      }
    }
    download(`fee-report-${month}.csv`, toCsv(rows));
  }

  return (
    <div className="report-overlay">
      <div className="report">
        <div className="report-actions no-print">
          <button className="sbtn" onClick={onClose}>
            <Icon.Left width={18} height={18} /> Back
          </button>
          <button className="sbtn primary" onClick={exportCsv}>
            <Icon.Download width={18} height={18} /> Download CSV
          </button>
          <button className="sbtn" onClick={() => window.print()}>
            <Icon.Printer width={18} height={18} /> Print / Save PDF
          </button>
          <button className="sbtn tg" disabled={sending} onClick={sendToTelegram} aria-label="Send this report to my Telegram">
            <Icon.Send width={18} height={18} /> {sending ? 'Sending…' : 'Telegram'}
          </button>
        </div>
        <ReportTabs active="month" onPick={(k) => k === 'year' && onSwitch?.()} />
        {sent && <p className="no-print small" role="status" style={{ margin: 0 }}>{sent}</p>}

        <div className="print-area">
          <div className="rp-head">
            <img src="/bv-logo.png" alt="" width="56" height="41" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <h1>Monthly report · {monthLabel(month)}</h1>
          </div>
          <p className="muted">
            Collected {rupees(view.collected)} · Pending {rupees(view.pending)} · {view.paidCount} paid, {view.dueCount} due
          </p>

          {data && <ReportInsights data={data} month={month} today={today} />}

          <h2 className="rp-h2">Fee details by student</h2>
          {view.batches.map((v) => (
            <section key={v.batch.id}>
              <h3>
                {v.batch.name} <span className="muted">({rupees(feeFor(v.batch, month))} / month)</span>
              </h3>
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Status</th>
                    <th>Paid on</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {v.rows.map(({ student, payment, status, balance }) => (
                    <tr key={student.id}>
                      <td>{student.name}</td>
                      <td>{status === 'paid' ? 'Paid' : status === 'part' ? `Part (${rupees(balance)} left)` : 'Due'}</td>
                      <td>{payment ? dateLabel(payment.paid_on) : '–'}</td>
                      <td className="num">{payment ? rupees(payment.amount) : '–'}</td>
                    </tr>
                  ))}
                  <tr className="tot">
                    <td colSpan={3}>
                      <button type="button" className="rep-link" disabled={!v.paidCount} onClick={() => onOpenBatch?.(v.batch.id, 'paid')}>
                        Collected ({v.paidCount} of {v.total})
                      </button>
                      {v.dueCount > 0 && (
                        <>
                          {' · '}
                          <button type="button" className="rep-link" onClick={() => onOpenBatch?.(v.batch.id, 'due')}>
                            Due {v.dueCount}
                          </button>
                        </>
                      )}
                    </td>
                    <td className="num">{rupees(v.collected)}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
