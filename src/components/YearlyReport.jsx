import { useEffect, useMemo, useState } from 'react';
import { Icon } from './Icons';
import ReportTabs from './ReportTabs';
import { SkelRows } from './Skeleton';
import { loadServerData } from '../lib/serverData';
import { monthShort } from '../lib/dates';
import { rupees } from '../lib/format';
import { yearOf, yearSummary } from '../lib/yearly';

const pctText = (n) => (n === null || n === undefined ? '–' : `${n}%`);

// Fees collected per month as bars; simple SVG so it prints cleanly.
function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.expected));
  const W = 320;
  const H = 120;
  const bw = W / rows.length;
  return (
    <svg className="yr-bars" viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label="Fees collected each month" preserveAspectRatio="xMidYMid meet">
      {rows.map((r, i) => {
        const hc = (r.collected / max) * H;
        const he = (r.expected / max) * H;
        return (
          <g key={r.month} transform={`translate(${i * bw}, 0)`}>
            <rect className="yr-exp" x={bw * 0.18} y={H - he} width={bw * 0.64} height={he} rx="2" />
            <rect className="yr-got" x={bw * 0.18} y={H - hc} width={bw * 0.64} height={hc} rx="2" />
            <text x={bw / 2} y={H + 13} textAnchor="middle" fontSize="9">{monthShort(r.month)}</text>
          </g>
        );
      })}
    </svg>
  );
}

// Year in review: Tools → Yearly summary. Calendar year or April–March school year.
export default function YearlyReport({ data, today, onClose, onSwitch }) {
  const [kind, setKind] = useState('academic');
  const [year, setYear] = useState(() => yearOf('academic', today.slice(0, 7)));
  const [srv, setSrv] = useState(null);
  const [off, setOff] = useState(false);
  useEffect(() => {
    let live = true;
    loadServerData().then((d) => live && setSrv(d)).catch(() => live && setOff(true));
    return () => { live = false; };
  }, []);
  const pick = (k) => {
    setKind(k);
    setYear(yearOf(k, today.slice(0, 7)));
  };
  const y = useMemo(() => yearSummary({ data, apps: srv?.apps || [], exams: srv?.exams || [], marks: srv?.marks || [], days: srv?.days || [], kind, year, today }), [data, srv, kind, year, today]);
  const thisYear = yearOf(kind, today.slice(0, 7));

  return (
    <div className="report-overlay">
      <div className="report">
        <div className="report-actions no-print">
          <button className="sbtn" onClick={onClose}><Icon.Left width={18} height={18} /> Back</button>
          <button className="sbtn" onClick={() => window.print()}><Icon.Printer width={18} height={18} /> Print / Save PDF</button>
        </div>
        <ReportTabs active="year" onPick={(k) => k === 'month' && onSwitch?.()} />
        <div className="no-print yr-pick">
          <div className="att-seg" role="group" aria-label="Year type">
            <button type="button" className={kind === 'academic' ? 'on' : ''} onClick={() => pick('academic')}>School year (Apr–Mar)</button>
            <button type="button" className={kind === 'calendar' ? 'on' : ''} onClick={() => pick('calendar')}>Calendar year</button>
          </div>
          <div className="att-date">
            <button type="button" className="iconbtn" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
            <div><b>{y.label}</b></div>
            <button type="button" className="iconbtn" aria-label="Next year" disabled={year >= thisYear} onClick={() => setYear(year + 1)}>›</button>
          </div>
        </div>

        <div className="print-area">
          <div className="rp-head">
            <img src="/bv-logo.png" alt="" width="56" height="41" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <h1>Yearly summary · {y.label}</h1>
          </div>
          {y.partial && <p className="muted small">Year in progress: counted up to {monthShort(y.byMonth[y.byMonth.length - 1]?.month || y.start)}.</p>}

          <div className="rp-grid">
            <div className="rp-card"><small>Collected</small><b>{rupees(y.collected)}</b><small>{y.rate !== null ? `${y.rate}% of ${rupees(y.expected)}` : 'nothing expected'}</small></div>
            <div className="rp-card"><small>Still unpaid</small><b>{rupees(y.pending)}</b><small>{y.bestMonth ? `Best month ${monthShort(y.bestMonth.month)} (${rupees(y.bestMonth.collected)})` : ''}</small></div>
            <div className="rp-card"><small>Students</small><b>{y.students.active}</b><small>{y.students.joined} joined · {y.students.left} left</small></div>
            <div className="rp-card"><small>Applications</small><b>{srv ? y.admissions.total : '–'}</b><small>{srv ? `${y.admissions.enrolled} enrolled` : off ? 'needs internet' : 'loading…'}</small></div>
          </div>

          <h2 className="rp-h2">Collected by month</h2>
          <Bars rows={y.byMonth} />
          <p className="muted small yr-legend"><i className="yr-key got" /> Collected <i className="yr-key exp" /> Expected</p>

          <h2 className="rp-h2">By batch</h2>
          {!srv && !off ? <SkelRows n={2} /> : (
            <table>
              <thead>
                <tr><th>Batch</th><th className="num">Collected</th><th className="num">Rate</th><th className="num">Tests</th><th className="num">Pass</th><th className="num">Attend.</th></tr>
              </thead>
              <tbody>
                {y.byBatch.map((b) => (
                  <tr key={b.id}>
                    <td>{b.name}<br /><small className="muted">{b.students} student{b.students === 1 ? '' : 's'}</small></td>
                    <td className="num">{rupees(b.collected)}</td>
                    <td className="num">{pctText(b.rate)}</td>
                    <td className="num">{b.tests}</td>
                    <td className="num">{pctText(b.passRate)}</td>
                    <td className="num">{pctText(b.attendance)}</td>
                  </tr>
                ))}
                {!y.byBatch.length && <tr><td colSpan={6}>Nothing recorded for this year.</td></tr>}
              </tbody>
            </table>
          )}
          {off && <p className="notice no-print">Tests, attendance and applications need internet. The fee part works offline.</p>}
        </div>
      </div>
    </div>
  );
}
