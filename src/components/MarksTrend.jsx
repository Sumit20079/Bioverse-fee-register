import { SkelRows } from './Skeleton';
import { useEffect, useState } from 'react';
import { loadServerData } from '../lib/serverData';
import { studentTrend } from '../lib/insights';
import { dateLabel } from '../lib/dates';
import { num } from '../lib/marks';

// A student's test marks over time: their line, the class average dashed, and one row per test.
export default function MarksTrend({ student }) {
  const [srv, setSrv] = useState(null);
  const [off, setOff] = useState(false);
  useEffect(() => {
    let live = true;
    loadServerData().then((d) => live && setSrv(d)).catch(() => live && setOff(true));
    return () => {
      live = false;
    };
  }, []);
  if (off) return <p className="muted small">Test marks need internet.</p>;
  if (!srv) return <SkelRows n={2} label="Loading test marks" />;
  const t = studentTrend(student.id, student, srv.exams, srv.marks);
  if (!t.length) return <p className="muted small">No test marks yet.</p>;

  const W = 300;
  const H = 120;
  const pad = { l: 26, r: 18, t: 10, b: 20 };
  const x = (i) => (t.length === 1 ? W / 2 : pad.l + (i * (W - pad.l - pad.r)) / (t.length - 1));
  const y = (p) => pad.t + ((100 - p) * (H - pad.t - pad.b)) / 100;
  const line = (key) => {
    let d = '';
    let pen = false;
    t.forEach((r, i) => {
      if (r[key] === null) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r[key]).toFixed(1)} `;
      pen = true;
    });
    return d;
  };
  const avg = t.filter((r) => r.pct !== null);
  const mean = avg.length ? Math.round((avg.reduce((s, r) => s + r.pct, 0) / avg.length) * 10) / 10 : null;
  const trend = avg.length >= 2 ? avg[avg.length - 1].pct - avg[0].pct : 0;
  return (
    <div className="mt">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Marks over ${t.length} tests`}>
        {[0, 50, 100].map((g) => (
          <g key={g}>
            <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} className="mt-grid" />
            <text x={pad.l - 4} y={y(g) + 3} textAnchor="end" className="mt-axis">{g}</text>
          </g>
        ))}
        <path d={line('classPct')} className="mt-class" fill="none" />
        <path d={line('pct')} className="mt-line" fill="none" />
        {t.map((r, i) =>
          r.pct === null ? (
            <text key={i} x={x(i)} y={y(0) - 4} textAnchor="middle" className="mt-abs">abs</text>
          ) : (
            <circle key={i} cx={x(i)} cy={y(r.pct)} r="3.5" className="mt-dot" />
          ),
        )}
        {t.map((r, i) => (
          <text key={'l' + i} x={x(i)} y={H - 5} textAnchor="middle" className="mt-axis">{dateLabel(r.exam.held_on).replace(/ \d{4}$/, '')}</text>
        ))}
      </svg>
      <div className="mt-key"><span><i className="a" /> {student.name.split(' ')[0]}</span><span><i className="b" /> Class average</span></div>
      <p className="small" style={{ margin: '6px 0' }}>
        {mean !== null && <>Average {num(mean)}%. </>}
        {avg.length >= 2 && (Math.abs(trend) < 3 ? 'Holding steady.' : trend > 0 ? `Up ${num(trend)} points since the first test.` : `Down ${num(Math.abs(trend))} points since the first test.`)}
      </p>
      <ul className="mt-list">
        {[...t].reverse().map((r) => (
          <li key={r.exam.id}>
            <span><b>{r.exam.name}</b> <small className="muted">{dateLabel(r.exam.held_on)}</small></span>
            <span>{r.absent ? 'Absent' : r.score === null ? '–' : `${num(r.score)}/${num(r.exam.total)} · ${num(r.pct)}%`}{r.rank ? <small className="muted"> · rank {r.rank}/{r.of}</small> : null}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
