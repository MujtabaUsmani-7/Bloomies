/*
 * Bloomies runtime config (loaded only by the neutral / blog / itch build).
 *
 * leaderboardUrl:
 *   ""  -> leaderboard stays on this device (local highscores only)
 *   "https://script.google.com/macros/s/XXXXXXXX/exec" -> shared global leaderboard
 *
 * Set this to your deployed Google Apps Script Web App URL (see
 * LEADERBOARD_SETUP.md). You can edit this file directly on your static host
 * (Cloudflare Workers / any static host) without rebuilding.
 */
// Only initialize a paid H5 placement after provider approval and consent.
if (location.origin === 'https://bloomies.mustacreations.workers.dev') {
  // Set only for an approved H5 Games publisher. Leave empty for house promos.
  const h5Client = '';
  let ready = false;
  if (/^ca-pub-[0-9]{16}$/.test(h5Client)) {
    const tag = document.createElement('script');
    tag.async = true;
    tag.crossOrigin = 'anonymous';
    tag.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + h5Client;
    window.adsbygoogle = window.adsbygoogle || [];
    window.adBreak = window.adConfig = options => window.adsbygoogle.push(options);
    window.adConfig({ preloadAdBreaks: 'auto', onReady: () => { ready = true; } });
    document.head.appendChild(tag);
  }
  window.bloomiesPowerAd = placement => {
    if (ready) window.adBreak(placement);
    else placement.adBreakDone();
  };
}

window.BLOOMIES_CONFIG = {
  leaderboardUrl:
    'https://script.google.com/macros/s/AKfycbwBwLvuXI1OW4ANwMwSshOTiJVHT3AC-jhrndIlQdpTnk_2leYzBh3CkQLkjmrZ8zH3/exec',
};
