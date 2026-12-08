import SwipeRow from './SwipeRow';
import Avatar from './Avatar';
import { useEffect, useRef, useState } from 'react';
import { useCountUp } from '../lib/useCountUp';
import MonthNav from './MonthNav';
import { Icon } from './Icons';
import { dateLabel, monthShort } from '../lib/dates';
import { feeFor } from '../lib/calc';
import { rupees } from '../lib/format';
import { useWide } from '../lib/useWide';
import { useHoldMenu } from '../lib/useHoldMenu';

// The button that shows (and opens) a month's payment status. It pops when the status changes,
// not when the list first draws.
function StatusPill({ status, name, onClick }) {
  const prev = useRef(status);
  const [pop, setPop] = useState(false);
  useEffect(() => {
    if (prev.current !== status) {
      prev.current = status;
      setPop(true);
    }
  }, [status]);
  if (status === 'paid') {
    return (
      <button key="paid" className={'pill paid' + (pop ? ' pop' : '')} aria-label={`Paid. Edit payment for ${name}`} onClick={onClick}>
        <Icon.Check width={14} height={14} strokeWidth={2.4} /> Paid
      </button>
    );
  }
  if (status === 'part') {
    return (
      <button key="part" className={'pill part' + (pop ? ' pop' : '')} aria-label={`Part paid. Add payment for ${name}`} onClick={onClick}>
        Part paid
      </button>
    );
  }
  return (
    <button key="go" className={'pill go' + (pop ? ' pop' : '')} onClick={onClick}>
      Mark paid
    </button>
  );
}

export default function BatchDetail({ v, month, setMonth, onBack, onPay, onEditStudent, onEditBatch, onAddStudent, onDeleteMany, onMoveMany, onPromote, onTests, onAttendance, onStudentMenu, initialFilter }) {
  const fee = feeFor(v.batch, month);
  const [filter, setFilterRaw] = useState(initialFilter || 'all');
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const wide = useWide();
  const openMenu = (student) =>
    onStudentMenu?.(student, () => {
      setSelecting(true);
      setPicked(new Set([student.id]));
    });
  const hold = useHoldMenu(openMenu);
  const { batch } = v;
  const shownCollected = useCountUp(v.collected);
  const shownPending = useCountUp(v.pending);
  const rows = v.rows.filter((r) => (filter === 'paid' ? !r.owes : filter === 'due' ? r.owes : true));

  // Only ever act on rows that are on screen, so a hidden student can't be deleted by accident.
  const chosen = rows.filter((r) => picked.has(r.student.id));
  const allPicked = rows.length > 0 && chosen.length === rows.length;

  const setFilter = (f) => {
    setFilterRaw(f);
    setPicked(new Set());
  };
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  const toggle = (id) =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(rows.map((r) => r.student.id)));

  const detail = ({ student, payment, status, balance }) =>
    status === 'part'
      ? `${rupees(payment.amount)} paid · ${rupees(balance)} left · ${dateLabel(payment.paid_on)}`
      : payment
        ? `${payment.amount < fee ? `${rupees(payment.amount)} of ${rupees(fee)}` : rupees(payment.amount)} · ${dateLabel(payment.paid_on)}${payment.note ? ` · ${payment.note}` : ''}`
        : student.active
          ? 'Not paid yet'
          : 'Left';

  return (
    <>
      <header className="head">
        <div className="back">
          <button className="iconbtn plain" aria-label="Back" onClick={onBack}>
            <Icon.Left width={24} height={24} />
          </button>
          <div>
            <h1 className="sm">{batch.name}</h1>
            <div className="kicker">
              {rupees(fee)}/mo · {monthShort(month)} {month.slice(0, 4)}
            </div>
          </div>
        </div>
        <MonthNav month={month} onChange={setMonth} />
      </header>

      <div className="card summary">
        <button type="button" className="sum-btn" disabled={!v.paidCount} aria-pressed={filter === 'paid'} onClick={() => setFilter(filter === 'paid' ? 'all' : 'paid')} aria-label="Collected. Show paid students.">
          <div className="k">Collected</div>
          <div className="v">{rupees(shownCollected)}</div>
        </button>
        <button type="button" className="sum-btn r" disabled={!v.dueCount} aria-pressed={filter === 'due'} onClick={() => setFilter(filter === 'due' ? 'all' : 'due')} aria-label="Pending. Show students who still owe.">
          <div className="k">Pending</div>
          <div className="v">{rupees(shownPending)}</div>
        </button>
      </div>

      {(onAttendance || onTests) && (
        <div className="bd-actions">
          {onAttendance && (
            <button className="bd-act" onClick={onAttendance}>
              <Icon.Attendance /> Attendance
            </button>
          )}
          {onTests && (
            <button className="bd-act" onClick={onTests}>
              <Icon.Form /> Tests
            </button>
          )}
        </div>
      )}

      <div className="chips" role="group" aria-label="Filter students">
        {[
          ['all', `All ${v.total}`],
          ['paid', `Paid ${v.paidCount}`],
          ['due', `Due ${v.dueCount}`],
        ].map(([key, label]) => (
          <button key={key} className={'chip' + (filter === key ? ' on' : '')} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
        {v.total > 0 && (
          <button className={'chip' + (selecting ? ' on' : '')} aria-pressed={selecting} onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
            {selecting ? 'Done' : 'Select'}
          </button>
        )}
        <button className="chip" onClick={onEditBatch}>
          Edit batch
        </button>
        <button className="chip" onClick={onPromote}>
          Promote
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="card empty" style={{ marginInline: 20 }}>
          <span className="empty-ic" aria-hidden="true"><Icon.List /></span>
          <p>{v.total === 0 ? 'No students in this batch yet.' : 'Nobody here for this filter.'}</p>
          {v.total === 0 && (
            <button className="sbtn primary" onClick={onAddStudent}>
              <Icon.Plus /> Add student
            </button>
          )}
        </div>
      ) : wide ? (
        <div className="tablewrap">
          <table className="grid-table">
            <thead>
              <tr>
                {selecting && (
                  <th className="pick">
                    <input type="checkbox" checked={allPicked} onChange={toggleAll} aria-label="Select all shown students" />
                  </th>
                )}
                <th>Student</th>
                <th>Student no.</th>
                <th>Parent no.</th>
                <th>Status</th>
                <th className="num">Amount</th>
                <th>Paid on</th>
                <th>Note</th>
                <th>
                  <span className="sr">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ student, payment, status, balance }, i) => (
                <tr
                  key={student.id}
                  className={'rise' + (selecting ? ' selectable' : '') + (picked.has(student.id) ? ' picked' : '')}
                  style={{ '--i': i }}
                  onClick={selecting ? () => toggle(student.id) : undefined}
                  {...(selecting ? {} : hold(student))}
                >
                  {selecting && (
                    <td className="pick">
                      <input type="checkbox" checked={picked.has(student.id)} onChange={() => {}} aria-label={`Select ${student.name}`} />
                    </td>
                  )}
                  <td>
                    <Avatar name={student.name} size={32} />
                    {selecting ? (
                      <b>{student.name}</b>
                    ) : (
                      <button className="name-btn" onClick={() => onEditStudent(student)} aria-label={`Edit ${student.name}`}>
                        {student.name}
                      </button>
                    )}
                    {!student.active && <span className="tag">Left</span>}
                  </td>
                  <td className="muted">{student.phone || '–'}</td>
                  <td className="muted">{student.parent_phone || '–'}</td>
                  <td>
                    <span className={'status ' + (status === 'paid' ? 'paid' : 'due')}>{status === 'paid' ? 'Paid' : status === 'part' ? 'Part' : 'Due'}</span>
                  </td>
                  <td className="num">
                    {payment ? rupees(payment.amount) : '–'}
                    {status === 'part' && <div className="muted small">{rupees(balance)} left</div>}
                    {status === 'paid' && payment.amount < fee && <div className="muted small">of {rupees(fee)}</div>}
                  </td>
                  <td>{payment ? dateLabel(payment.paid_on) : '–'}</td>
                  <td className="muted">{payment?.note || ''}</td>
                  <td className="act">
                    {!selecting &&
                      (status === 'paid' ? (
                        <button className="sbtn" onClick={() => onPay(student, month)} aria-label={`Edit payment for ${student.name}`}>
                          Edit
                        </button>
                      ) : status === 'part' ? (
                        <button className="sbtn primary" onClick={() => onPay(student, month)} aria-label={`Add payment for ${student.name}`}>
                          Add payment
                        </button>
                      ) : (
                        <button className="sbtn primary" onClick={() => onPay(student, month)}>
                          Mark paid
                        </button>
                      ))}
                    {!selecting && (
                      <button type="button" className="iconbtn plain" aria-label={`More actions for ${student.name}`} onClick={() => openMenu(student)}>
                        <Icon.Dots />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="list">
          {rows.map((row, i) => {
            const { student, payment, status } = row;
            return selecting ? (
              <label className={'row sel rise' + (picked.has(student.id) ? ' picked' : '')} style={{ '--i': i }} key={student.id}>
                <input type="checkbox" checked={picked.has(student.id)} onChange={() => toggle(student.id)} />
                <Avatar name={student.name} />
                <span className="who">
                  <span className="n">{student.name}</span>
                  <span className="d">{detail(row)}</span>
                </span>
              </label>
            ) : (
              <SwipeRow
                key={student.id}
                right={{ label: status === 'paid' ? 'Paid ✓' : 'Mark paid', disabled: status === 'paid', run: () => onPay(student, month) }}
                left={{ label: 'More', run: () => openMenu(student) }}
              >
                <div className="row rise" style={{ '--i': i }} {...hold(student)}>
                  <Avatar name={student.name} />
                  <button className="who" onClick={() => onEditStudent(student)} aria-label={`Edit ${student.name}`}>
                    <div className="n">{student.name}</div>
                    <div className="d">{detail(row)}</div>
                  </button>
                  <StatusPill status={status} name={student.name} onClick={() => onPay(student, month)} />
                  <button type="button" className="iconbtn plain" aria-label={`More actions for ${student.name}`} onClick={() => openMenu(student)}>
                    <Icon.Dots />
                  </button>
                </div>
              </SwipeRow>
            );
          })}
        </div>
      )}

      {selecting ? (
        <div className="selbar" role="region" aria-label="Selection actions">
          <span className="count" aria-live="polite">
            {chosen.length} selected
          </span>
          <button className="sbtn" onClick={toggleAll}>
            {allPicked ? 'None' : 'All'}
          </button>
          <button
            className="sbtn"
            disabled={chosen.length === 0}
            onClick={() =>
              onMoveMany(
                chosen.map((r) => r.student.id),
                stopSelecting,
              )
            }
          >
            Move
          </button>
          <button
            className="sbtn del"
            disabled={chosen.length === 0}
            onClick={() =>
              onDeleteMany(
                chosen.map((r) => r.student.id),
                stopSelecting,
              )
            }
          >
            Delete
          </button>
        </div>
      ) : (
        <div className="fabwrap">
          <button className="fab" aria-label="Add student" onClick={onAddStudent}>
            <Icon.Plus width={24} height={24} strokeWidth={2} />
          </button>
        </div>
      )}
    </>
  );
}
