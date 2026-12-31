import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
import './volume.css';

type Mixer = {
  enabled: boolean;
  volume: number;
  change: (enabled: boolean, volume: number) => void;
};
export const VolumeContext = createContext<Mixer | null>(null);

export function VolumeControl() {
  const { enabled, volume, change } = useContext(VolumeContext)!;
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const level = enabled ? volume : 0;
  const Speaker = !enabled ? VolumeX : level < 50 ? Volume1 : Volume2;
  function close(focus = false) {
    setPos(null);
    if (focus) button.current?.focus({ preventScroll: true });
  }
  function show() {
    const btn = button.current!;
    const r = btn.getBoundingClientRect();
    const w = Math.min(210, innerWidth - 20);
    setPos({
      left: Math.min(innerWidth - w - 10, Math.max(10, r.right - w + 4)),
      top: r.bottom + 67 > innerHeight ? Math.max(8, r.top - 60) : r.bottom + 8,
    });
  }
  const open = !!pos;
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector('input')?.focus({ preventScroll: true });
    function outside(e: PointerEvent) {
      if (!button.current?.contains(e.target as Node) && !box.current?.contains(e.target as Node))
        setPos(null);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        close(true);
      }
    }
    const dismiss = () => setPos(null);
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', show, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', show, true);
    };
  }, [open]);
  return (
    <>
      <button
        type="button"
        className="volume-button"
        data-volume=""
        aria-label="Sound volume"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        ref={button}
        onClick={() => (open ? close() : show())}
      >
        <Speaker size={18} />
      </button>
      {pos &&
        createPortal(
          <div
            id={id}
            ref={box}
            className="volume-panel"
            data-volume=""
            role="group"
            aria-label="Sound settings"
            style={pos}
            onKeyDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <button
                aria-label={enabled ? 'Mute sound' : 'Unmute sound'}
                type="button"
                onClick={() => change(!enabled, volume)}
              >
                <Speaker size={19} />
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                id={id + '-range'}
                value={level}
                aria-label="Volume"
                style={{ backgroundSize: level + '% 4px, 100% 4px' }}
                onChange={(e) => {
                  const v = e.currentTarget.valueAsNumber;
                  change(v > 0, v || volume);
                }}
              />
            </div>
          </div>,
          button.current?.closest('dialog') ?? document.body,
        )}
    </>
  );
}
