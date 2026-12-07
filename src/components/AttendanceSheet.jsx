import { SkelRows } from './Skeleton';
import { useEffect, useMemo, useState } from 'react';
import Sheet from './Sheet';
import Avatar from './Avatar';
import { Icon } from './Icons';
import { clearClassDay, loadClassDays, saveClassDay, sendAttendanceTelegram } from '../lib/classdays';
import { attendanceMessage, batchMonth, lastAbsent, shortDay, studentMonth } from '../lib/attendance';
import { addMonths, monthLabel } from '../lib/dates';
import { waLink } from '../lib/format';
import { askConfirm } from '../lib/confirm';

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shiftDay = (s, n) => {
  const d = new Date(s + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return iso(d);
};
const longDay = (s) => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
const SENT_KEY = 'bv-att-wa-sent';
const readSent = () => {
  try {
    return JSON.parse(localStorage.getItem(SENT_KEY) || '{}');
  } catch {
    return {};
  }
};

// Take attendance by tapping only the students who were ABSENT, then send the month to parents.
export default function AttendanceSheet({ batch, students, today, flash, onClose }) {
  const [view, setView] = useState('take'); // take | send
  const [days, setDays] = useState(null);
  const [err, setErr] = useState('');
  const [date, setDate] = useState(today);
  const [absent, setAbsent] = useState(new Set());
  const [held, setHeld] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [find, setFind] = useState('');
  const [onlyAbsent, setOnlyAbsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const roster = useMemo(() => students.filter((s) => s.batch_id === batch.id && s.active).sort((a, b) => a.name.localeCompare(b.name)), [students, batch.id]);

  useEffect(() => {
    loadClassDays(batch.id).then(setDays).catch((e) => setErr(e.message));
  }, [batch.id]);

  // switching date loads what was saved for it
  useEffect(() => {
    if (!days) return;
    const d = days.find((x) => x.held_on === date);
    setHeld(d ? d.held : true);
    setAbsent(new Set(d ? d.absent : []));
    setDirty(false);
  }, [days, date]);

  const shown = useMemo(() => {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    return roster.filter((s) => (!onlyAbsent || absent.has(s.id)) && words.every((w) => s.name.toLowerCase().includes(w)));
  }, [roster, find, onlyAbsent, absent]);
  const saved = days?.find((x) => x.held_on === date);
  const prev = useMemo(() => (days && !saved ? lastAbsent(days, date) : null), [days, saved, date]);
  const copyPrev = () => {
    const ids = prev.absent.filter((id) => roster.some((s) => s.id === id));
    setAbsent(new Set(ids));
    setDirty(true);
    flash?.(ids.length ? `Copied ${ids.length} absent from ${shortDay(prev.date)}` : `Nobody was absent on ${shortDay(prev.date)}`);
  };
  const toggle = (id) => {
    setAbsent((a) => {
      const n = new Set(a);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
    setDirty(true);
    navigator.vibrate?.(8);
  };

  async function save() {
    setBusy(true);
    try {
      const row = await saveClassDay({ batch_id: batch.id, held_on: date, held, absent: [...absent].filter((id) => roster.some((s) => s.id === id)) });
      setDays((all) => [row, ...all.filter((x) => x.held_on !== date)].sort((a, b) => b.held_on.localeCompare(a.held_on)));
      setDirty(false);
      flash?.(held ? (absent.size ? `Saved: ${absent.size} absent` : 'Saved: everyone present') : 'Saved: no class');
    } catch (e) {
      flash?.(e.message);
    }
    setBusy(false);
  }
  async function clearDay() {
    setBusy(true);
    try {
      await clearClassDay(batch.id, date);
      setDays((all) => all.filter((x) => x.held_on !== date));
      flash?.('Removed');
    } catch (e) {
      flash?.(e.message);
    }
    setBusy(false);
  }

  if (view === 'send') return <SendView batch={batch} roster={roster} days={days || []} today={today} flash={flash} onBack={() => setView('take')} onClose={onClose} />;

  const thisMonth = date.slice(0, 7);
  return (
    <Sheet title="Attendance" subtitle={batch.name} onClose={onClose}>
      {err && <p className="notice" role="alert">{err}</p>}
      <div className="att-date">
        <button type="button" className="iconbtn" aria-label="Previous day" onClick={() => setDate(shiftDay(date, -1))}>‹</button>
        <label>
          <b>{date === today ? 'Today' : longDay(date)}</b>
          <small>{date === today ? longDay(date) : date}</small>
          <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Pick a date" />
        </label>
        <button type="button" className="iconbtn" aria-label="Next day" disabled={date >= today} onClick={() => setDate(shiftDay(date, 1))}>›</button>
      </div>

      <label className="att-hold">
        <input type="checkbox" checked={!held} onChange={(e) => { setHeld(!e.target.checked); setDirty(true); }} />
        <span>No class this day (holiday)</span>
      </label>

      {held && (
        <>
          <p className="att-tip">Everyone counts as present. <b>Tap only the students who were absent.</b></p>
          <div className="att-count" role="status">
            <b>{absent.size}</b> absent · <b>{Math.max(0, roster.length - absent.size)}</b> present of {roster.length}
          </div>
          {prev && !dirty && (
            <div className="att-copy">
              <span>Last class ({shortDay(prev.date)}): {prev.absent.filter((id) => roster.some((s) => s.id === id)).length} absent</span>
              <button type="button" className="sbtn" onClick={copyPrev}>Same as last class</button>
            </div>
          )}
          {!days && !err && <SkelRows n={4} label="Loading attendance" />}
          {roster.length > 8 && (
            <label className="att-search">
              <Icon.Search width={18} height={18} />
              <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search a student" aria-label="Search students" enterKeyHint="search" />
            </label>
          )}
          {absent.size > 0 && (
            <div className="att-filter">
              <button type="button" className={'chip' + (onlyAbsent ? ' on' : '')} aria-pressed={onlyAbsent} onClick={() => setOnlyAbsent(!onlyAbsent)}>
                Absent only ({absent.size})
              </button>
            </div>
          )}
          <ul className="att-list">
            {shown.map((s) => {
              const gone = absent.has(s.id);
              return (
                <li key={s.id}>
                  <button type="button" className={'att-row' + (gone ? ' gone' : '')} aria-pressed={gone} onClick={() => toggle(s.id)}>
                    <Avatar name={s.name} />
                    <span className="n">{s.name}</span>
                    <span className="att-pill">{gone ? 'Absent' : 'Present'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!roster.length && <p className="muted">No students in this batch yet.</p>}
          {roster.length > 0 && !shown.length && <p className="muted">{find.trim() ? `No student matches “${find.trim()}”.` : 'Nobody is marked absent.'}</p>}
        </>
      )}
      {!held && <p className="muted">This day will not count in anyone's attendance.</p>}

      <div className="att-bar">
        <button type="button" className="btn" disabled={busy || !days || (!dirty && !!saved)} onClick={save}>
          {busy ? 'Saving…' : saved && !dirty ? 'Saved ✓' : 'Save attendance'}
        </button>
        {saved && (
          <button type="button" className="btn secondary" disabled={busy} onClick={clearDay}>
            Remove this day
          </button>
        )}
      </div>
      <button type="button" className="btn secondary" style={{ marginTop: 8 }} onClick={() => setView('send')}>
        Send {monthLabel(thisMonth)} to parents
      </button>
    </Sheet>
  );
}

// Month-end: Telegram to connected parents in one tap, WhatsApp one parent at a time.
function SendView({ batch, roster, days, today, flash, onBack, onClose }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [lang, setLang] = useState('en');
  const [sent, setSent] = useState(readSent);
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => batchMonth(days, roster, month), [days, roster, month]);
  const key = (s) => `${month}:${s.id}`;

  function whatsapp(s, stat) {
    const text = attendanceMessage(lang, { name: s.name, month, stat });
    const url = waLink(s.parent_phone || s.phone, text);
    if (!url) return flash?.('No phone number for this student');
    window.open(url, '_blank', 'noopener');
    const n = { ...sent, [key(s)]: true };
    setSent(n);
    try {
      localStorage.setItem(SENT_KEY, JSON.stringify(n));
    } catch {
      /* fine */
    }
  }
  async function telegram() {
    if (!(await askConfirm({ title: `Send ${monthLabel(month)} attendance?`, body: `One message per student in ${batch.name} (${rows.length} student${rows.length === 1 ? '' : 's'}) goes to the parents connected on Telegram, in the language they chose. It can’t be taken back.`, yes: 'Send to parents' }))) return;
    setBusy(true);
    try {
      const r = await sendAttendanceTelegram(month, batch.id);
      flash?.(r.sent ? `Sent to ${r.sent} parent${r.sent === 1 ? '' : 's'} on Telegram` : 'No connected parents to send to');
    } catch (e) {
      flash?.(e.message);
    }
    setBusy(false);
  }

  return (
    <Sheet title="Send to parents" subtitle={batch.name} onClose={onClose}>
      <div className="att-date">
        <button type="button" className="iconbtn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>‹</button>
        <div><b>{monthLabel(month)}</b></div>
        <button type="button" className="iconbtn" aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => setMonth(addMonths(month, 1))}>›</button>
      </div>
      <div className="att-seg" role="group" aria-label="Message language">
        <button type="button" className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
        <button type="button" className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')}>বাংলা</button>
      </div>
      {!rows.length ? (
        <p className="muted">No classes were recorded for {monthLabel(month)}.</p>
      ) : (
        <>
          <button type="button" className="btn" disabled={busy} onClick={telegram}>
            {busy ? 'Sending…' : 'Send to all on Telegram'}
          </button>
          <p className="muted small">Telegram goes to parents who connected the bot, in the language they chose. For WhatsApp, tap each parent below.</p>
          <ul className="att-list">
            {rows.map(({ student: s, stat }) => (
              <li key={s.id} className="att-send">
                <div>
                  <b>{s.name}</b>
                  <small>{stat.present} present · {stat.absent} absent · {stat.pct}%{stat.absent ? ` (${stat.absentDates.map((d) => shortDay(d)).join(', ')})` : ''}</small>
                </div>
                <button type="button" className={'sbtn' + (sent[key(s)] ? ' done' : '')} onClick={() => whatsapp(s, stat)}>
                  {sent[key(s)] ? 'Sent ✓' : 'WhatsApp'}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <button type="button" className="btn secondary" style={{ marginTop: 10 }} onClick={onBack}>Back to attendance</button>
    </Sheet>
  );
}
