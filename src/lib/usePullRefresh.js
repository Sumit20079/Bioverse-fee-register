import { useEffect, useRef, useState } from 'react';

// Pull down from the top of the page to refresh. Returns how far it is pulled (0 to MAX) and whether it is refreshing.
const MAX = 72;
export function usePullRefresh(onRefresh, enabled = true) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;
  const busyRef = useRef(false);

  useEffect(() => {
    if (!enabled) return undefined;
    let y0 = null;
    let dist = 0;
    const atTop = () => (window.scrollY || document.documentElement.scrollTop || 0) <= 0;
    const start = (e) => {
      y0 = atTop() && !busyRef.current && e.touches.length === 1 ? e.touches[0].clientY : null;
      dist = 0;
    };
    const move = (e) => {
      if (y0 == null) return;
      const dy = e.touches[0].clientY - y0;
      if (dy <= 0) {
        dist = 0;
        setPull(0);
        return;
      }
      dist = Math.min(MAX, dy * 0.5);
      setPull(dist);
    };
    const end = async () => {
      if (y0 == null) return;
      y0 = null;
      if (dist >= MAX * 0.85) {
        busyRef.current = true;
        setBusy(true);
        setPull(MAX * 0.6);
        try {
          await cb.current();
        } finally {
          busyRef.current = false;
          setBusy(false);
          setPull(0);
        }
      } else setPull(0);
    };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', move, { passive: true });
    document.addEventListener('touchend', end);
    document.addEventListener('touchcancel', end);
    const prev = document.body.style.overscrollBehaviorY;
    document.body.style.overscrollBehaviorY = 'contain'; // stops the browser's own pull-to-reload from fighting this
    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', end);
      document.body.style.overscrollBehaviorY = prev;
    };
  }, [enabled]);

  return { pull, busy };
}
