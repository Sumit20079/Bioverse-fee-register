import { useState } from 'react';
import Sheet from './Sheet';

export default function BulkDeleteApps({ apps, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const n = apps.length;
  return (
    <Sheet title={`Delete ${n} application${n === 1 ? '' : 's'}?`} onClose={onClose}>
      <p role="alert">They move to Recently deleted (Settings), where you can restore them.</p>
      <ul className="namelist">
        {apps.slice(0, 8).map((a) => (
          <li key={a.id}>{a.student_name}</li>
        ))}
        {n > 8 && <li>and {n - 8} more</li>}
      </ul>
      <button
        type="button"
        className="btn"
        style={{ background: 'var(--danger)' }}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await onConfirm();
          setBusy(false);
        }}
      >
        Yes, delete {n}
      </button>
      <button type="button" className="btn secondary" onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}
