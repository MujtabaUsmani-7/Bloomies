import { isPlaygamaMode } from './playgama';
import type { GameMode } from './types';

// Only the Blogger parent can request an ad. No ad scripts run in the game.
export function notifyBlogRound(mode: GameMode, replay: boolean, adsRemoved: boolean) {
  if (isPlaygamaMode()) return;
  if (window.parent === window ||
      window.location.origin !== 'https://bloomies.mustacreations.workers.dev') return;
  const blog = 'https://www.bloomiesgarden.com';
  if (adsRemoved) {
    window.parent.postMessage({ type: 'bloomies:activity', mode, name: replay ? 'game_replay' : 'game_start' }, blog);
    return;
  }
  const legacy = 'https://bloomiesgarden.blogspot.com';
  const referrer = typeof document === 'undefined' ? '' : document.referrer;
  // Never target an arbitrary embedding site, even when the referrer is omitted.
  const destination = referrer.startsWith(legacy + '/') ? legacy : blog;
  window.parent.postMessage(
    { type: 'bloomies:round', mode, phase: replay ? 'replay' : 'start' },
    destination
  );
}

// Separate from ad messages. No player identity or score leaves the game.
export function notifyBlogMilestone(merges: 1 | 3) {
  if (isPlaygamaMode() || window.parent === window ||
      location.origin !== 'https://bloomies.mustacreations.workers.dev') return;
  window.parent.postMessage({type:'bloomies:milestone', merges}, 'https://www.bloomiesgarden.com');
}
