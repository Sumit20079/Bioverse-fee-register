import { useEffect, useState } from 'react';
import Sheet from './Sheet';
import { registerConfirm } from '../lib/confirm';

export default function ConfirmHost() {
  const [q, setQ] = useState(null);
  useEffect(() => registerConfirm(setQ), []);
  // Escape answers "No" here and must not also close the sheet underneath.
  useEffect(() => {
    if (!q) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      e.stopPropagation();
      q.resolve(false);
      setQ(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [q]);
  if (!q) return null;
  const answer = (v) => {
    q.resolve(v);
    setQ(null);
  };
  return (
    <div className="confirm-layer">
      <Sheet title={q.title} subtitle={q.body} onClose={() => answer(false)}>
        <button className={'btn' + (q.danger ? ' dangerfill' : '')} onClick={() => answer(true)} autoFocus>
          {q.yes || 'Yes'}
        </button>
        <button className="btn secondary" style={{ marginTop: 8 }} onClick={() => answer(false)}>
          {q.no || 'Cancel'}
        </button>
      </Sheet>
    </div>
  );
}
