# Bloomies — Shared Leaderboard Setup (free, no API keys)

Bloomies ships with a leaderboard that works **with zero setup**: every player gets a
local top-25 board saved in their browser. If you want one **shared global board** for
your blog / itch.io players, you can connect it to a Google Sheet through a Google Apps
Script web app — still free, still no server, no API keys and no billing account.

```
Player's browser  ──GET/JSONP──▶  Apps Script Web App  ──▶  Google Sheet ("Leaderboard" tab)
 (game iframe)     ◀──JSON─────   (Code.gs, deployed by you)
```

The game talks to the endpoint over plain HTTPS `GET` requests (with an automatic JSONP
fallback for browsers/iframes where CORS is flaky), so it works from any static host and
from inside a blog iframe.

---

## What the leaderboard does

| | Local mode (`leaderboardUrl: ''`) | Global mode (`leaderboardUrl` set) |
|---|---|---|
| Storage | `localStorage` on the player's device | Google Sheet |
| Board scope | Your own runs | Everyone playing this game copy |
| Boards | Classic + today's Daily | Classic (all-time) + Daily (per date) |
| Entries shown | Up to 25 | Top 25, best score per player |

- **Classic Garden** — all-time board. One row per player; only a player's best score counts.
- **Daily Garden** — one board per date (`YYYY-MM-DD`, based on the player's local date
  when the run started). One row per player per date.
- Ties are ranked so that whoever reached the score first stays ahead.
- Players get a random guest name like `Bloom427` and a random player ID on first launch.
  They can rename themselves in **Leaderboard → Change Name** (14 characters, filtered for
  unsafe characters). Renaming re-submits the player's best Classic run and today's best
  Daily run so the board shows the new name without losing the score.
- After each run with a score above 0, the score is saved locally and submitted
  automatically. If the network request fails, the game-over card shows a **Retry** button.
- When the global board is unreachable (offline, Apps Script down, etc.) the modal shows the
  last cached board (kept for 24 hours) or the local scores, plus a short error banner.

Progress itself is still stored in `localStorage` under `bloomies_garden_progress_v1`.

---

## Step 1 — Create the Google Sheet

1. Go to <https://sheets.new> (signed in to the Google account that should own the board).
2. Rename the file to something like **Bloomies Leaderboard**.
3. You do **not** need to add tabs or headers by hand — the script creates a
   `Leaderboard` tab and its header row automatically the first time it runs.

> Tip: keep the sheet private (default). Only the web app (running as you) reads and writes
> it; players never get access to the sheet itself.

---

## Step 2 — Add the Apps Script

1. In the sheet: **Extensions → Apps Script**.
2. Delete the placeholder `function myFunction() {}` code.
3. Open `backend/apps-script/Code.gs` from this project and paste its entire contents.
4. **Only if your script is not bound to this sheet** (e.g. you created it from
   script.google.com): copy the long ID from the sheet URL
   `https://docs.google.com/spreadsheets/d/<THIS_PART>/edit` into the
   `var SPREADSHEET_ID = '';` line at the top of the script. When you used
   Extensions → Apps Script, leave it empty.
5. Click **Save** (💾), then **Run** once (with `setup` selected in the function dropdown)
   and approve the permissions prompt:
   - *Review permissions → your account → Advanced → Go to … (unsafe) → Allow*.
     “Unsafe” only means the script is unverified; it is your own script asking for access
     to your own sheet.
6. Check the spreadsheet: a **Leaderboard** tab should now exist with the header row
   `key | pid | mode | date | name | score | stage | combo | ts | updatedAt`.

---

## Step 3 — Deploy as a Web App

1. In the Apps Script editor: **Deploy → New deployment**.
2. Click the gear (⚙) next to “Select type” and choose **Web app**.
3. Fill in:
   - **Description:** `Bloomies leaderboard v1`
   - **Execute as:** `Me` (your Google account)
   - **Who has access:** `Anyone`
     (Must be “Anyone”, otherwise visitors will be asked to sign in to Google and their
     scores will never load.)
4. Click **Deploy** → **Authorize access** if prompted → **Allow**.
5. Copy the **Web app URL**. It looks like:

   ```
   https://script.google.com/macros/s/AKfycb...long-id.../exec
   ```

6. Quick check — paste this into a browser tab (replace `<URL>`):

   ```
   <URL>?action=ping
   ```

   You should see `{"ok":true,"pong":true,"time":...}` (a JSON viewer extension may
   prettify it). Then try `<URL>?action=list&mode=classic` → `{"ok":true,...,"entries":[]}`.

> **Updating the script later:** edits in the editor do not reach the live URL until you
> go to **Deploy → Manage deployments → (your deployment) → ✎ Edit → Version: New version
> → Deploy**. The `/exec` URL stays the same.

---

## Step 4 — Point the game at your endpoint

The neutral build (the one for **itch.io, your blog iframe, or any static host** — the
files inside `bloomies-itch.zip` / `dist-itch/`) loads `config.js` before the game code.
The CrazyGames and Poki builds do **not** load `config.js`.

Pick one of these (in priority order):

1. **Per-page override (quickest, no rebuild)** — append the endpoint to the game URL:

   ```
   https://your-game-host.example/?lb=https://script.google.com/macros/s/AKfycb.../exec
   ```

   The `?lb=` value wins over `config.js`. This is handy for the blog iframe URL too.
   Only `https://` endpoints are accepted (plus `http://localhost` / `http://127.0.0.1`
   for local testing).

2. **Edit `config.js` on your host (no rebuild)** — open the deployed `config.js` and set:

   ```js
   window.BLOOMIES_CONFIG = {
     leaderboardUrl: 'https://script.google.com/macros/s/AKfycb.../exec',
   };
   ```

   Reload with a hard refresh (Ctrl+F5) — `config.js` is not fingerprinted by the bundler,
   so browsers may cache it briefly.

3. **Edit it in the project and rebuild** — change `public/config.js` and run:

   ```bash
   npm run build:all   # vite build + dist-itch / dist-poki / zips
   ```

   Then re-upload `bloomies-itch.zip` (and/or the contents of `dist-itch/`) to your host.

Leave `leaderboardUrl` as `''` to stay in local-only mode. A game loaded **without** a
reachable endpoint never breaks: it simply shows the device-only board.

> **itch.io note:** if you upload `bloomies-itch.zip` to itch.io and embed the itch
> player, the zip's own `config.js` is what the itch build uses (there is no `?lb=`
> override for that copy). To enable the global board on itch, set `leaderboardUrl` in
> `public/config.js` and rebuild the zip. For the blog iframe, host `dist-itch/` on your
> own HTTPS static host and use the `?lb=` parameter or edit `config.js` there.

---

## Step 5 — Test it end to end

1. Open the game (locally: `npm run dev`, then append `?lb=<your /exec URL>` to the
   `http://localhost:3000/` address — or configure the endpoint in `config.js`).
2. Open **Leaderboard** from the top nav, the title screen, or the game-over card.
3. Play a run, let it end, and confirm the game-over card shows
   `Posted! Global rank #N` and the modal lists your entry with a **You** chip.
4. Open **Leaderboard → Change Name**, save a new name, and confirm the row updates.
5. Switch to the **Daily Garden** tab and confirm it starts empty for today and fills after
   a Daily run.
6. Check the Google Sheet: the `Leaderboard` tab should contain one row per player per
   board (a second run only replaces the row if the score is higher).

---

## API reference (for reference / debugging)

All requests are `GET` requests. Responses are JSON (`application/json`), or JSONP when a
safe `callback` query parameter is present (`application/javascript`, body
`callbackName({...});`). The game appends `callback=__bloomiesLb_…` automatically only if
a normal `fetch` fails.

| Parameter | Used by | Notes |
|---|---|---|
| `action` | all | `list`, `submit`, or `ping` (defaults to `list`) |
| `mode` | list, submit | `classic` (default) or `daily` |
| `date` | list, submit | `YYYY-MM-DD`; invalid/missing falls back to the server's today (for `list`, the script timezone's date) |
| `pid` | list, submit | player ID: 8–64 chars of `A-Z a-z 0-9 _ -`; required for `submit` |
| `name` | submit | display name; trimmed, unsafe characters removed, max 14 characters, empty → `Gardener` |
| `score` | submit | positive integer up to 9,999,999 |
| `stage` | submit | clamped to 0–10 |
| `combo` | submit | clamped to 1–99 |
| `limit` | list | 1–50 (default 25) |
| `callback` | all | JSONP function name; must match `^[A-Za-z_$][A-Za-z0-9_$.]{0,64}$` or it is ignored |

**`submit`** keeps the best score per `key` (`<pid>|classic` or `<pid>|daily|<date>`). If
the incoming score is higher it replaces score/stage/combo/ts; if it is lower or equal, the
existing score is kept. Either way the display `name` is refreshed and `updatedAt` changes.
The response includes `improved`, `rank`, `best`, `total` and the refreshed top entries.
A `LockService` script lock serialises concurrent submits so two players can't create
duplicate rows.

**Retention:** daily rows older than 30 days are pruned automatically the next time
someone submits a score (`DAILY_RETENTION_DAYS` in `Code.gs`). Classic rows are kept
forever. Rows can be pruned based on the submitted run date, which can be at most slightly
ahead/behind the server date if a player's timezone differs — harmless.

### Sheet columns

| Column | Meaning |
|---|---|
| `key` | `<pid>|classic` or `<pid>|daily|<YYYY-MM-DD>` — one row per player per board |
| `pid` | random anonymous player ID |
| `mode` | `classic` or `daily` |
| `date` | run date `YYYY-MM-DD` (stored as plain text) |
| `name` | latest display name |
| `score` | best score for this key |
| `stage` | highest flower stage reached (0–10) |
| `combo` | best combo (1–99) |
| `ts` | timestamp (ms) when the best score was set — tie-breaker |
| `updatedAt` | timestamp (ms) of the latest submission/rename |

---

## Managing / resetting the board

- **Remove one score:** delete that row in the Google Sheet. (Leave the header row.)
- **Start over:** select rows 2+ in the **Leaderboard** tab and delete them. Do not rename
  the tab or header columns unless you also update `CONFIG.SHEET_NAME` / `HEADERS`.
- **Clear cached boards on players' devices:** they refresh on the next successful load or
  after 24 hours automatically. Ask players to hard-refresh if you need it immediately.
- **Tune the script:** `CONFIG` at the top of `Code.gs` has `MAX_NAME_LENGTH`,
  `MAX_LIMIT`, `MAX_SCORE`, `DAILY_RETENTION_DAYS`.

## Limitations and safety notes (read before launch)

- **This is a casual, client-trusted leaderboard.** There is no login and no server-side
  verification of a run, so a determined player can submit a fake score with the same
  public URL the game uses. The script validates types, ranges and strings, enforces
  one row per player, and clamps values — enough for a blog game, not for prizes or cash
  tournaments. If you ever run a paid competition, verify entries another way.
- **The `/exec` URL is public** (it is embedded in the game page). Do not add secrets to
  `Code.gs`. Anyone can read the board and submit to it.
- **Abuse controls:** to ban a player, delete their row (and optionally blank their `pid`
  so the same browser ID can no longer match; if they keep submitting they'll just rejoin
  with a new row). There is no built-in rate limiter — Apps Script's own quotas and
  Google's abuse systems apply. A small blog audience is far below the quotas, but a
  flood of requests could hit Google's daily limits and the game will then fall back to
  the cached/local board until the quota resets.
- **Privacy:** the sheet stores the display name a player types (encouraged to be a
  nickname) and anonymised score data. Mention this in your blog's privacy policy.
- **Names are moderated only by filtering:** control characters, `< > " ' ` \` and leading
  `= + - @` are stripped (which also blocks spreadsheet formula injection); other words
  are not filtered, so check the sheet occasionally and delete offensive rows.
- **Timezone:** daily boards use the date the player's device reports when the run starts.
  The server only uses its own date when the submitted date is missing/invalid.
- **Cost:** Google Sheets + Apps Script web apps are free for normal personal use. No
  credit card, API key, or billing account is involved.
