import { useEffect, useRef } from 'react';
import { soundEngine } from '../game/sound';
import type { Challenge } from './interludes';
import { createWipe } from './wipes';
import './crossing.css';

interface Props {
  id: Challenge;
  source: HTMLCanvasElement;
  paused: boolean;
  ready: boolean;
  done: () => void;
}

// The old pot stays visible through the transparent dialog. Replace it only
// at full cover, after the next scene has produced its first frame.
export function Crossing({ id, source, paused, ready, done }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const state = useRef({ paused, ready, done });
  state.current = { paused, ready, done };
  useEffect(() => {
    const el = ref.current!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const paint = createWipe(el, source, id, reduced);
    let age = 0,
      last = 0,
      frame = 0,
      cue = false;
    const duration = reduced ? 410 : id === 'chase' ? 1590 : 1410;
    function tick(now: number) {
      const dt = last ? Math.min(70, Math.max(0, now - last)) : 0;
      last = now;
      if (!state.current.paused && !document.hidden) {
        age = Math.min(age + dt, state.current.ready ? duration : duration * 0.49);
        const phase = age / duration;
        if (!cue && phase >= (id === 'four' ? 0.32 : 0.095)) {
          cue = true;
          soundEngine.enter(id);
        }
        if (phase >= 0.5) el.dataset.reveal = 'true';
        if (phase >= 1) {
          state.current.done();
          return;
        }
        paint(phase);
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [id, source]);
  return <canvas className="crossing" data-to={id} aria-hidden="true" ref={ref} />;
}
