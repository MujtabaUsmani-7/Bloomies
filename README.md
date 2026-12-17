# Bloomies

Drop, merge, and grow your garden into the legendary Golden Lotus. A cozy physics merge puzzle built with React, Vite, and Matter.js.

## Run locally

**Prerequisites:** Node.js 22+

```bash
npm install
npm run dev      # http://localhost:3000
```

No API keys or `.env` file are needed. Progress is saved in `localStorage`.

## Build

```bash
npm run build    # outputs the production site to dist/
npm run preview  # serve the production build locally
```

## Publish on CrazyGames

The game is wired to the [CrazyGames HTML5 SDK v3](https://docs.crazygames.com/sdk/intro/):

- `index.html` loads `https://sdk.crazygames.com/crazygames-sdk-v3.js` before the game code.
- `src/game/ads.ts` initializes the SDK, reports `loadingStop` / `gameplayStart` / `gameplayStop` / `happytime`, and requests `rewarded` and `midgame` video ads.
- On `localhost` / `127.0.0.1` the SDK runs in its local test mode (demo ads and console logs). On any other domain it falls back to the built-in standalone ad preview.
- Fonts are self-hosted in `public/fonts/`, so the build makes no external requests besides the CrazyGames SDK.

To produce the upload package, run `npm run build` and zip the **contents** of `dist/` (not the folder itself), so `index.html` sits at the root of the zip. `bloomies-crazygames.zip` in this folder is the current ready-to-upload package.

Submit the zip at the [CrazyGames Developer Portal](https://developer.crazygames.com/games).
