import { useRef, useState } from 'react';

// Swipe a row sideways (touch only): right = the first action, left = the second. A normal tap or press-and-hold is untouched.
const GO = 84; // how far counts as "yes, do it"
const MAX = 120;

export default function SwipeRow({ right, left, children }) {
  const [dx, setDx] = useState(0);
  const [live, setLive] = useState(false);
  const s = useRef(null);
  const dxRef = useRef(0); // always the latest drag distance, even before React has re-rendered

  const down = (e) => {
    if (e.pointerType !== 'touch') return;
    s.current = { x: e.clientX, y: e.clientY, on: false };
  };
  const move = (e) => {
    const st = s.current;
    if (!st) return;
    const mx = e.clientX - st.x;
    const my = e.clientY - st.y;
    if (!st.on) {
      if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) {
        s.current = null; // it's a scroll
        return;
      }
      if (Math.abs(mx) < 12) return;
      st.on = true;
      setLive(true);
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        /* the finger is already tracked; capture is only a nicety */
      }
    }
    const allowed = mx > 0 ? (right ? mx : 0) : left ? mx : 0;
    dxRef.current = Math.max(-MAX, Math.min(MAX, allowed));
    setDx(dxRef.current);
  };
  const end = () => {
    const st = s.current;
    s.current = null;
    if (!st?.on) return;
    const d = dxRef.current;
    dxRef.current = 0;
    setLive(false);
    setDx(0);
    if (d >= GO && right && !right.disabled) {
      navigator.vibrate?.(10);
      right.run();
    } else if (d <= -GO && left) {
      navigator.vibrate?.(10);
      left.run();
    }
  };
  // a swipe must not also count as a tap on the row
  const swallow = (e) => {
    if (live) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  const armed = Math.abs(dx) >= GO;
  return (
    <div className="swipe">
      <div className="swipe-under" aria-hidden="true">
        <span className={'swipe-act r' + (dx > 0 ? ' show' : '') + (dx >= GO ? ' armed' : '')}>{right?.label}</span>
        <span className={'swipe-act l' + (dx < 0 ? ' show' : '') + (dx <= -GO ? ' armed' : '')}>{left?.label}</span>
      </div>
      <div
        className="swipe-top"
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: live ? 'none' : 'transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1)', touchAction: 'pan-y' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={() => { s.current = null; dxRef.current = 0; setLive(false); setDx(0); }}
        onClickCapture={swallow}
        data-armed={armed || undefined}
      >
        {children}
      </div>
    </div>
  );
}
