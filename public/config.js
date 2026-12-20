/*
 * Bloomies runtime config (loaded only by the neutral / blog / itch build).
 *
 * leaderboardUrl:
 *   ""  -> leaderboard stays on this device (local highscores only)
 *   "https://script.google.com/macros/s/XXXXXXXX/exec" -> shared global leaderboard
 *
 * Set this to your deployed Google Apps Script Web App URL (see
 * LEADERBOARD_SETUP.md). You can edit this file directly on your static host
 * (Cloudflare Workers / any static host) without rebuilding, or override it for one page
 * load by adding ?lb=https://... to the game URL.
 */
window.BLOOMIES_CONFIG = {
  leaderboardUrl:
    'https://script.google.com/macros/s/AKfycbwBwLvuXI1OW4ANwMwSshOTiJVHT3AC-jhrndIlQdpTnk_2leYzBh3CkQLkjmrZ8zH3/exec',
};
