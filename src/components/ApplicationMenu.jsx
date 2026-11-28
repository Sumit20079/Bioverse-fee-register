import Sheet from './Sheet';
import { STATUS_LABEL } from '../lib/admissions';

// The menu that opens when you press and hold an applicant on the Admissions list.
export default function ApplicationMenu({ app: a, onOpen, onEnroll, onStatus, onFollow, onEdit, onDelete, onClose }) {
  const open = a.status !== 'enrolled';
  return (
    <Sheet title={a.student_name} subtitle={`Class ${a.class} · ${a.batch_location} · ${STATUS_LABEL[a.status]}`} onClose={onClose}>
      <div className="stack" style={{ gap: 8 }}>
        <button type="button" className="btn secondary" onClick={onOpen}>
          Open details
        </button>
        {open && (
          <button type="button" className="btn secondary" onClick={onEnroll}>
            Enroll
          </button>
        )}
        {open && a.status === 'new' && (
          <button type="button" className="btn secondary" onClick={() => onStatus('counselled')}>
            Mark as counselled
          </button>
        )}
        {open && a.status !== 'dropped' && (
          <button type="button" className="btn secondary" onClick={() => onStatus('dropped')}>
            Mark as dropped
          </button>
        )}
        {open && a.status === 'dropped' && (
          <button type="button" className="btn secondary" onClick={() => onStatus('new')}>
            Back to new
          </button>
        )}
        {a.wants_counselling && !a.counselling_done && (
          <button type="button" className="btn secondary" onClick={() => onFollow({ counselling_done: true })}>
            Counselling done
          </button>
        )}
        {a.wants_scholarship && !a.scholarship_done && (
          <button type="button" className="btn secondary" onClick={() => onFollow({ scholarship_done: true })}>
            Scholarship test done
          </button>
        )}
        <button type="button" className="btn secondary" onClick={onEdit}>
          Edit details
        </button>
        <button type="button" className="btn danger" onClick={onDelete}>
          Delete (move to bin)
        </button>
      </div>
    </Sheet>
  );
}
