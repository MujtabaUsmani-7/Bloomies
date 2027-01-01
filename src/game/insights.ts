import { useEffect, useRef } from 'react';
import type { Challenge } from '../beyond/interludes';
import type { GameMode } from './types';

const site = 'https://www.bloomiesgarden.com';
const embedded = window.parent !== window && location.origin === 'https://bloomies.mustacreations.workers.dev';
type Outcome = 'success' | 'miss' | 'draw' | 'skip' | 'error';
let challenge: { mode: GameMode; id: Challenge } | undefined;

function activity(name: string, mode: GameMode, minigame?: Challenge, outcome?: Outcome) {
  if (embedded) window.parent.postMessage({ type: 'bloomies:activity', name, mode, minigame, outcome }, site);
}

export function gameOver(mode: GameMode) {
  activity('game_over', mode);
}

export function enterChallenge(mode: GameMode, id: Challenge) {
  if (!embedded) return;
  challenge = { mode, id };
  activity('minigame_enter', mode, id);
}

// The terminal animation, automatic return and Back button can all end the same visit.
export function endChallenge(id: Challenge, outcome: Outcome) {
  if (challenge?.id !== id) return;
  const { mode } = challenge;
  challenge = undefined;
  const name = outcome === 'skip' || outcome === 'error' ? 'minigame_' + outcome : 'minigame_complete';
  activity(name, mode, id, outcome);
}

// A schematic, in 420 x 600 board units. Never sample pixels, input events, names or saves.
type Dot = [number, number, number, number];
type Scene = { view: GameMode | Challenge; phase: string; dots: Dot[]; progress?: number };
type ReadScene = () => Scene | undefined;
const sources = new Map<'board' | 'wild' | 'challenge', ReadScene>();
export function dot(x: number, y: number, radius: number, color: number): Dot {
  return [Math.round(x), Math.round(y), Math.round(radius), color];
}

export function useScene(layer: 'board' | 'wild' | 'challenge', read: ReadScene, active = true) {
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    if (!embedded || !active) return;
    sources.set(layer, () => latest.current());
    return () => { sources.delete(layer); };
  }, [active, layer]);
}

// Only the consented Blogger parent requests samples. No game-loop hooks or background timer.
if (embedded) {
  let last = -Infinity;
  window.addEventListener('message', e => {
    if (e.origin !== site || e.source !== window.parent || e.data !== 'bloomies:sample' || document.hidden) return;
    const now = performance.now();
    if (now - last < 250) return;
    last = now;
    const read = sources.get('challenge') ?? sources.get('wild') ?? sources.get('board');
    const scene = read?.();
    if (scene) window.parent.postMessage({ type: 'bloomies:scene', ...scene }, site);
  });
}
