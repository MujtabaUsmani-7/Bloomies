# Bloomies

Drop, merge, and grow your garden into the legendary Golden Lotus. A cozy physics merge
puzzle built with React, Vite, and Matter.js.

## Features

- 11 flower stages (Seed → Golden Lotus), combo scoring, 3-second overflow danger timer
- Classic Garden (endless, random drops) and Daily Garden (same seed sequence for everyone
  each day)
- Responsive playfield with pointer/touch dragging **and** keyboard controls
  (`←` `→` aim, hold `Shift` for fine aim, `Space` / `↓` / `Enter` drop, `P` pause,
  `Esc` resumes or closes modals)
- Collection Book, pot skins shop, power-ups, share card generator
- **Leaderboard** for Classic and Daily modes — local by default, or a free shared global
  board backed by Google Sheets + Apps Script (see below)
- Portal ad integration (CrazyGames SDK v3 / Poki SDK v2) with a standalone ad preview for
  local/itch/blog builds
- Progress and local leaderboard history saved in `localStorage`; no API keys or `.env`
  file are needed

## Run locally

**Prerequisites:** Node.js 22+

```bash
npm install
npm run dev      # http://localhost:3000
```

## Build variants

```bash
npm run build:all     # vite build + portal variants + ready-to-upload zips
# or individually:
npm run build         # vite build -> dist/ (CrazyGames build)
npm run build:portals # dist-itch/, dist-poki/ and the three zips from dist/
npm run preview       # serve the production build locally
```

`npm run build:portals` (`scripts/build-portals.mjs`) derives the portal-specific
`index.html` files from `dist/` in Node (so UTF-8 characters like the `—` in the title stay
intact) and zips each build with `index.html` at the root:

| Output | `index.html` loads | Use for |
|---|---|---|
| `dist/` + `bloomies-crazygames.zip` | CrazyGames HTML5 SDK v3 only | CrazyGames (upload **files**, not the zip: `index.html`, `assets/`, `fonts/`, `icons/`) |
| `dist-itch/` + `bloomies-itch.zip` | **no portal SDKs** + `./config.js` | itch.io and blog iframe embeds — the neutral build |
| `dist-poki/` + `bloomies-poki.zip` | Poki SDK v2 only | archived (Poki rejected the game; kept for reference) |

All variants are UTF-8 without BOM. `config.js` is present in every build folder but is
only loaded by the neutral (itch/blog) variant — see `public/config.js`.

## Leaderboard

- **No setup:** works out of the box as a device-only board (local top runs, saved in
  `localStorage`).
- **Shared global board (free):** follow [`LEADERBOARD_SETUP.md`](LEADERBOARD_SETUP.md)
  to deploy `backend/apps-script/Code.gs` as a Google Apps Script web app backed by a
  Google Sheet, then point the game at the `/exec` URL either by editing `config.js`
  (`leaderboardUrl`) or by appending `?lb=<url>` to the game URL.

The client lives in `src/game/leaderboard.ts`; it uses a CORS `fetch` first and falls back
to JSONP automatically, caches boards for 24 hours, and keeps local history as an offline
fallback.

## Blog hosting + Adsterra ads

[`BLOG_ADSTERRA_GUIDE.md`](BLOG_ADSTERRA_GUIDE.md) covers hosting the neutral build
(Netlify Drop / GitHub Pages / itch.io), preparing the blog for Adsterra review, creating
ad units, pasting Popunder / Social Bar / banner / native codes on Blogger, WordPress or
static HTML, and embedding the game with **`blog/bloomies-embed.html`**.

Key rule: Adsterra codes go on the top-level blog page, **never** inside the game iframe
or the game build.

## Publishing

- **CrazyGames:** the game is wired to the
  [CrazyGames HTML5 SDK v3](https://docs.crazygames.com/sdk/intro/). `index.html` loads
  `https://sdk.crazygames.com/crazygames-sdk-v3.js`; `src/game/ads.ts` initializes the SDK,
  reports `loadingStop` / `gameplayStart` / `gameplayStop` / `happytime`, and requests
  `rewarded` and `midgame` video ads. On `localhost` / `127.0.0.1` the SDK runs in local
  test mode; on other domains without a portal SDK it falls back to the built-in
  standalone ad preview. Submit via the
  [CrazyGames Developer Portal](https://developer.crazygames.com/games).
- **itch.io:** upload `bloomies-itch.zip` at <https://mujtabausmani-7.itch.io/bloomies>
  (HTML5 project; the zip’s root is `index.html`).
- **Blog:** upload the contents of `dist-itch/` to a static host and embed
  `blog/bloomies-embed.html` in a post (see the guide above).

Fonts are self-hosted in `public/fonts/`, so portal builds make no external requests
besides their own SDK script.

## Project structure

```
src/
  App.tsx                    screens, overlays, modals, leaderboard wiring
  components/
    BloomiesCanvas.tsx       physics loop, rendering, pointer + keyboard input, pause
    LeaderboardModal.tsx     Classic/Daily tabs, rename, refresh, rank summary
    CollectionBookModal.tsx, PotSkinsModal.tsx, ShareCardModal.tsx
    useModalDismiss.ts       Escape / backdrop dismissal helpers
  game/
    leaderboard.ts           global API client, JSONP fallback, cache, local boards
    storage.ts, types.ts     progress schema + sanitisation (localStorage v1)
    daily.ts, flowers.ts     seeded daily drops, drop-pool tuning, game data
    ads.ts                   CrazyGames / Poki wrappers + standalone preview
public/
  config.js                  leaderboardUrl runtime config (neutral build only)
  fonts/, icons/
backend/apps-script/Code.gs  Google Apps Script leaderboard backend
blog/bloomies-embed.html     blog iframe embed + Adsterra ad-slot template
scripts/build-portals.mjs    variant HTML generation + zip writer
LEADERBOARD_SETUP.md         Google Sheet + Apps Script setup
BLOG_ADSTERRA_GUIDE.md       blog hosting, Adsterra ads, platform how-tos
```
