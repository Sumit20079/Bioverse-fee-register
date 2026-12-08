import { useEffect, useState } from 'react';
import { Icon } from './Icons';

// The one round button: opens a small menu with "Add student" and "Ask the assistant".
export default function FabMenu({ onAdd, onAsk, away }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  const pick = (f) => () => {
    setOpen(false);
    f();
  };
  return (
    <>
      {open && <div className="fabscrim" onClick={() => setOpen(false)} aria-hidden="true" />}
      <div className={'fabwrap' + (away && !open ? ' away' : '')}>
        <div className="fabmenu">
          {open && (
            <div className="fabitems" role="menu">
              <button type="button" role="menuitem" className="fabitem" onClick={pick(onAsk)}>
                <Icon.Chat width={20} height={20} strokeWidth={2} /> Ask the assistant
              </button>
              <button type="button" role="menuitem" className="fabitem" onClick={pick(onAdd)}>
                <Icon.Plus width={20} height={20} strokeWidth={2} /> Add student
              </button>
            </div>
          )}
          <button type="button" className={'fab' + (open ? ' open' : '')} aria-label={open ? 'Close menu' : 'Add student or ask the assistant'} aria-expanded={open} onClick={() => setOpen(!open)}>
            <Icon.Plus width={24} height={24} strokeWidth={2} />
          </button>
        </div>
      </div>
    </>
  );
}
