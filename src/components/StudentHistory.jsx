import { useState } from 'react';
import Sheet from './Sheet';
import MarksTrend from './MarksTrend';
import StudentAttendance from './StudentAttendance';
import ReportCardSheet from './ReportCardSheet';
import { Icon } from './Icons';
import { currentMonth, dateLabel, monthLabel, monthsBetween } from '../lib/dates';
import { feeOn, monthStatus } from '../lib/calc';
import { contactsOf, receiptContact, rupees, telLink, waLink } from '../lib/format';
import { tgLink } from '../lib/telegram';
import { supabase } from '../lib/db';
import { askConfirm } from '../lib/confirm';

const portalLink = (s) => (s?.portal_token ? `${window.location.origin}/?p=${s.portal_token}` : null);

// Parent portal: a private read-only page with fees, attendance and marks. Share it, or reset it if it leaked.
function PortalRow({ student, flash, onRefresh }) {
  const link = portalLink(student);
  const to = receiptContact(student);
  if (!link) return null;
  const text = `Hello! You can see ${student.name}'s fees, attendance and test marks any time here: ${link}`;
  const wa = to ? waLink(to.phone, text) : null;
  const copy = () => navigator.clipboard?.writeText(link).then(() => flash?.('Link copied')).catch(() => flash?.('Could not copy'));
  async function reset() {
    if (!(await askConfirm({ title: 'Make a new link?', body: `The old link for ${student.name} stops working at once. Send the new one to the parents.`, yes: 'Make new link', danger: true }))) return;
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const token = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    const { error } = await supabase.from('students').update({ portal_token: token }).eq('id', student.id);
    if (error) return flash?.(error.message);
    flash?.('New link ready');
    onRefresh?.();
  }
  return (
    <div className="tgrow">
      <div className="t">
        <b>Parent portal</b>
        <small>Fees, attendance and marks, read-only</small>
      </div>
      {wa && <a className="sbtn" href={wa} target="_blank" rel="noreferrer"><Icon.Chat width={16} height={16} /> Send</a>}
      <button className="sbtn" onClick={copy}>Copy link</button>
      <button className="sbtn" onClick={reset}>Reset</button>
    </div>
  );
}

// Telegram: says whether a parent is connected, or sends them their personal link (on WhatsApp, or copied).
function TelegramRow({ student, count }) {
  const link = tgLink(student);
  const to = receiptContact(student);
  const text = `Hello! To get tuition fee reminders for ${student.name} on Telegram, open this link and press Start: ${link}`;
  const wa = to ? waLink(to.phone, text) : null;
  const copy = () => navigator.clipboard?.writeText(link).catch(() => {});
  return (
    <div className="tgrow">
      <div className="t">
        <b>Telegram</b>
        <small>{count ? `${count} parent${count === 1 ? '' : 's'} connected` : 'No parent connected yet'}</small>
      </div>
      {wa ? (
        <a className="sbtn" href={wa} target="_blank" rel="noreferrer">
          <Icon.Chat width={16} height={16} /> {count ? 'Invite another' : 'Invite'}
        </a>
      ) : null}
      <button className="sbtn" onClick={copy}>Copy link</button>
    </div>
  );
}

// Every month for one student, newest first. Tap a month to record or edit its payment.
export default function StudentHistory({ student, batch, batches, payments, tg, onPay, onEdit, onClose, flash, onRefresh }) {
  const [cardOpen, setCardOpen] = useState(false);
  const [marksOpen, setMarksOpen] = useState(false);
  const [attOpen, setAttOpen] = useState(false);
  const byMonth = new Map();
  for (const p of payments) byMonth.set(p.month, [...(byMonth.get(p.month) || []), p]);
  const months = new Set(monthsBetween(student.joined_month, currentMonth()));
  byMonth.forEach((_p, m) => months.add(m));
  const list = [...months].sort().reverse();

  const received = payments.reduce((t, p) => t + p.amount, 0);
  const stat = (m) => monthStatus(byMonth.get(m) || [], feeOn(student, batches, m));
  const unpaid = student.active ? list.filter((m) => m >= student.joined_month && !stat(m).settled).length : 0;
  const contacts = contactsOf(student);

  return (
    <Sheet title={student.name} subtitle={`${batch.name} · ${rupees(feeOn(student, batches, currentMonth()))} / month${student.active ? '' : ' · Left'}`} onClose={onClose}>
      <div className="hist-sum">
        <div>
          <div className="k">Received so far</div>
          <div className="v">{rupees(received)}</div>
        </div>
        <div>
          <div className="k">Months unpaid</div>
          <div className="v" style={unpaid ? { color: 'var(--amber-ink)' } : undefined}>{unpaid}</div>
        </div>
      </div>

      {contacts.length > 0 && (
        <div className="hist-contacts">
          {contacts.map((c) => (
            <a key={c.role} className="sbtn" href={telLink(c.phone) || undefined} aria-label={`Call ${c.role.toLowerCase()} of ${student.name}`}>
              <Icon.Phone width={16} height={16} /> {c.role} {c.phone}
            </a>
          ))}
        </div>
      )}

      {tg && tgLink(student) && <TelegramRow student={student} count={tg.count} />}
      <PortalRow student={student} flash={flash} onRefresh={onRefresh} />

      <button type="button" className="sbtn primary" style={{ margin: '8px 8px 0 0' }} onClick={() => setCardOpen(true)}>
        Report card
      </button>
      {cardOpen && <ReportCardSheet student={student} batches={batches} payments={payments} tgCount={tg?.count || 0} flash={flash} onClose={() => setCardOpen(false)} />}
      <button type="button" className="sbtn" style={{ margin: '8px 8px 0 0' }} aria-expanded={attOpen} onClick={() => setAttOpen(!attOpen)}>
        {attOpen ? 'Hide attendance' : 'Attendance'}
      </button>
      {attOpen && <StudentAttendance student={student} />}

      <button type="button" className="sbtn" style={{ margin: '8px 0' }} aria-expanded={marksOpen} onClick={() => setMarksOpen(!marksOpen)}>
        {marksOpen ? 'Hide test marks' : 'Test marks and trend'}
      </button>
      {marksOpen && <MarksTrend student={student} />}

      <div className="list" style={{ margin: 0 }}>
        {list.map((m) => {
          const s = stat(m);
          const n = s.rows.length;
          return (
            <div className="row" key={m}>
              <button className="who" onClick={() => onPay(student, m)} aria-label={`${monthLabel(m)}: ${s.status === 'paid' ? 'paid' : s.status === 'part' ? 'part paid' : 'not paid'}`}>
                <div className="n">{monthLabel(m)}</div>
                <div className="d">
                  {s.status === 'part'
                    ? `${rupees(s.received)} paid · ${rupees(s.balance)} left · ${dateLabel(s.last.paid_on)}${n > 1 ? ` · ${n} payments` : ''}`
                    : s.status === 'paid'
                      ? `${s.received < feeOn(student, batches, m) ? `${rupees(s.received)} of ${rupees(feeOn(student, batches, m))}` : rupees(s.received)} · ${dateLabel(s.last.paid_on)}${n > 1 ? ` · ${n} payments` : s.last.note ? ` · ${s.last.note}` : ''}`
                      : student.active || m < currentMonth()
                        ? 'Not paid'
                        : '–'}
                </div>
              </button>
              {s.status === 'paid' ? <span className="pill paid">Paid</span> : <span className="pill due">{s.status === 'part' ? 'Part' : 'Due'}</span>}
            </div>
          );
        })}
      </div>

      <button className="btn secondary" onClick={() => onEdit(student)}>
        Edit details
      </button>
    </Sheet>
  );
}
