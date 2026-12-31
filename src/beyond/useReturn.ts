import { useEffect, useRef } from 'react';

// Keep the final beat visible, then resume the parked board. Never let a
// background tab or a platform pause quietly drop the player back into danger.
export function useReturn(done: boolean, paused: boolean, finish: () => void) {
  const action = useRef(finish);
  action.current = finish;
  useEffect(() => {
    if (!done || paused) return;
    let frame = 0,
      elapsed = 0,
      last = performance.now();
    const next = (time: number) => {
      if (!document.hidden) elapsed += Math.min(100, time - last);
      last = time;
      if (elapsed >= 1650) action.current();
      else frame = requestAnimationFrame(next);
    };
    frame = requestAnimationFrame(next);
    return () => cancelAnimationFrame(frame);
  }, [done, paused]);
}
