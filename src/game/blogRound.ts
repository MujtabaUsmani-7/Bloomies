import { isPlaygamaMode } from './playgama';
import type { GameMode } from './types';

// Only the Blogger parent can request an ad. No ad scripts run in the game.
export function notifyBlogRound(mode: GameMode, replay: boolean, adsRemoved: boolean) {
  if (isPlaygamaMode()) return;
  if (adsRemoved || window.parent === window ||
      window.location.origin !== 'https://bloomies.mustacreations.workers.dev') return;
  window.parent.postMessage(
    { type: 'bloomies:round', mode, phase: replay ? 'replay' : 'start' },
    'https://bloomiesgarden.blogspot.com'
  );
}
