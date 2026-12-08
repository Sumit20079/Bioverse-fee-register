// Month | Year switch shown on top of both printable reports.
export default function ReportTabs({ active, onPick }) {
  return (
    <div className="att-seg no-print" role="group" aria-label="Report type">
      <button type="button" className={active === 'month' ? 'on' : ''} onClick={() => onPick('month')}>Monthly</button>
      <button type="button" className={active === 'year' ? 'on' : ''} onClick={() => onPick('year')}>Yearly</button>
    </div>
  );
}
