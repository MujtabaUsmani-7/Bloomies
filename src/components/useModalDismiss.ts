import { useEffect, useRef, type MouseEvent } from 'react';
import { isPlaygamaMode } from '../game/playgama';

/**
 * Lets Escape close a modal. Key presses that originate inside a text field are
 * ignored so the field can handle Escape itself (e.g. cancel a rename).
 * Playgama reserves the Esc key for the browser (exit fullscreen), so the
 * Playgama build does not bind it.
 */
export function useModalDismiss(open: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || isPlaygamaMode()) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);
}

/** Close a modal when the dimmed backdrop itself (not the dialog) is clicked. */
export function handleBackdropClick(event: MouseEvent<HTMLDivElement>, onClose: () => void) {
  if (event.target === event.currentTarget) onClose();
}
