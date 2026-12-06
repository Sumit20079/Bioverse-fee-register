import { createPortal } from 'react-dom';
import { longDateLabel, monthLabel } from '../lib/dates';
import { receiptNo } from '../lib/receipt';
import { rupees } from '../lib/format';

// A printable fee receipt: Print / Save as PDF from the browser's print dialog. Shown over everything, like the monthly report.
export default function ReceiptSheet({ student, batch, month, payment, balance = 0, onClose }) {
  const no = receiptNo(payment);
  return createPortal(
    <div className="report-overlay rc-overlay" role="dialog" aria-label="Receipt">
      <div className="rc-actions no-print">
        <button className="sbtn" onClick={onClose}>Back</button>
        <button className="sbtn primary" onClick={() => window.print()}>Print / Save PDF</button>
      </div>
      <div className="print-area rc-page">
        <div className="rc-card">
          <div className="rc-head">
            <img src="/bv-logo.png" alt="" width="64" height="47" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <div>
              <h1>Bio-Verse</h1>
              <p>Fee receipt</p>
            </div>
          </div>
          <dl className="rc-meta">
            <div><dt>Receipt no.</dt><dd>{no || '–'}</dd></div>
            <div><dt>Date paid</dt><dd>{longDateLabel(payment.paid_on)}</dd></div>
          </dl>
          <div className="rc-amount">
            <small>Amount received</small>
            <b>{rupees(payment.amount)}</b>
          </div>
          <dl className="rc-lines">
            <div><dt>Received from</dt><dd>{student.name}</dd></div>
            <div><dt>Batch</dt><dd>{batch.name}</dd></div>
            <div><dt>Fee for</dt><dd>{monthLabel(month)}</dd></div>
            {payment.note ? <div><dt>Note</dt><dd>{payment.note}</dd></div> : null}
            {balance > 0 ? <div><dt>Balance remaining</dt><dd>{rupees(balance)}</dd></div> : <div><dt>Status</dt><dd>Paid in full for {monthLabel(month)}</dd></div>}
          </dl>
          <p className="rc-thanks">Thank you!</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
