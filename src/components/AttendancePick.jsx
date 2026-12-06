import Sheet from './Sheet';

// Attendance is taken per batch: pick which one (shown only when there is more than one batch)
export default function AttendancePick({ batches, students, onPick, onClose }) {
  return (
    <Sheet title="Attendance" subtitle="Which batch?" onClose={onClose}>
      <div className="list">
        {batches.map((b) => (
          <button key={b.id} className="row" onClick={() => onPick(b.id)}>
            <span className="who">
              <span className="n">{b.name}</span>
              <span className="d">{students.filter((s) => s.batch_id === b.id && s.active).length} students</span>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
