# Bloomies — Game Notes

**Bloomies** is a cozy drop-and-merge garden puzzle game for the browser (a "Suika-style" physics game). You drop blooms into a pot, match identical ones to evolve them, and try to reach the Golden Lotus without letting the pot overflow.

Play: https://bloomies.mujtbausmani56.workers.dev/ · Blog: https://bloomiesgarden.blogspot.com

---

## 1. What the game is

- **Genre:** drop-and-merge physics puzzle, one-handed friendly, endless run.
- **Goal:** merge flowers up the 11-stage chain and chase a high score. There is no win screen; the run ends when the pot overflows.
- **Tech:** React + TypeScript, canvas rendering, Matter.js physics. The playfield is a logical 420×600 area that scales responsively while keeping its 420:600 shape (shrinks to fit short screens, so the pot and controls are visible without scrolling).

## 2. The 11-flower evolution chain

| Stage | Flower | Notes |
| --- | --- | --- |
| 1 | Seed | Smallest bloom, the basic drop |
| 2 | Sprout | |
| 3 | Bud | |
| 4 | Daisy | |
| 5 | Marigold | Orange. Can be dropped only after you have merged one yourself |
| 6 | Jasmine | |
| 7 | Tulip | |
| 8 | Rose | |
| 9 | Sunflower | |
| 10 | Lotus | |
| 11 | Golden Lotus | Top of the chain. Two of them = Golden Supernova bonus |

Each stage is larger and worth more points than the stage below it (2, 6, 14, 28, 52, 90, 145, 220, 330, 500, 850 base points).

## 3. Aiming and dropping ("how the flowers angle looks")

- A bloom hovers at the top of the pot, above a **dashed vertical guide line** that shows exactly where it will fall.
- Move it with **drag** (pointer/finger) or **arrow keys**; release (or press **Space / Down / Enter**) to drop.
- The bloom is **clamped inside the pot's inner walls**, so you can't drop it into a wall.
- After the drop, the next bloom (shown in the **"Next"** slot of the HUD) slides into place. There is **no turn timer**: you can wait and watch the pile settle before dropping again.
- Minimum **600 ms** between drops, so you cannot machine-gun blooms into the pot.

## 4. Rules

- Two blooms of the **same stage** that **physically touch** merge into one bloom of the next stage at the contact point. There is no magnet or proximity buffer: they must actually collide.
- Blooms have round colliders and roll, settle and squash like soft fruit in a pot.
- **Overflow = game over:** if blooms stay piled above the pot rim for **1.5 seconds**, the run ends. A live countdown ("OVERFLOW 1.2s") warns you, and a quick merge during that window can save you.
- Dropping a bloom gives **0 points**; points come only from merges.
- **Combo:** merges within 1 second of each other multiply your points (x2 ... capped at x5), shown as a callout on screen.
- Coins are earned from merges and first-time discoveries; spend them on power-ups and pot skins.

## 5. Drop pool / spawning rules

- Only the **first five stages** (Seed–Marigold) ever come from the dropper. Jasmine and above exist only by merging.
- A short opening sequence of small blooms starts each run.
- After that the pool is weighted: Seed 28%, Sprout 25%, Bud 22%, Daisy 15%, Marigold 10% (same weights in Classic and Daily).
- Marigold (orange) and anything above is **never auto-dropped until you have merged it yourself** in that run. While it's locked, the first four weights are re-normalized (Seed ~31%, Sprout ~28%, Bud ~25%, Daisy ~17%).

## 6. Power-ups (cost coins)

| Power-up | Cost | Effect |
| --- | --- | --- |
| Rain | 60 | Clears the smallest blooms (Seeds & Sprouts) to make room |
| Bee | 85 | Tap two blooms to swap their positions |
| Sunshine | 110 | Tap a bloom to upgrade it +1 stage |

The power-up dock is hidden on the Game Over screen.

## 7. Modes

- **Classic Garden** — endless run, all-time best scores.
- **Daily Challenge** — one seeded garden per day (same seed for everyone, `bloomies_daily_YYYY-MM-DD`), so scores are directly comparable.

## 8. Scoring & leaderboard

- Merge points = **the base points of the bloom you create** × combo multiplier. Merging two Stage n blooms awards Stage n+1's value (e.g. two Daisies → Marigold = 52 pts) and the floating popup shows exactly the awarded amount (`+52`, `+104` at x2). Two Golden Lotuses pay a 2,500 × combo supernova bonus.
- The shared leaderboard keeps the **best score per player per mode**, all-time for Classic and per-day for the Daily Challenge, top 25.
- Powered by a Google Apps Script endpoint + Google Sheet; the game reads the URL from `config.js`. If no URL is configured, the game falls back to a device-only leaderboard (localStorage).
- Reads are cached in Apps Script's script cache for 60 s and invalidated on submit, so traffic spikes don't hit the Sheet on every load. Submits are throttled per player id.
- The endpoint is public (it must be, for a client-only game), so the board is best-effort, not cheat-proof: someone who inspects the network can still submit a fake score. Real integrity would need server-side replay validation or accounts, which the free setup doesn't provide.
- Players get an auto guest name (e.g. "Bloom475") that can be changed; the name is shown publicly on the board.

## 8b. Ads and platforms

- Rewarded buttons ("Watch Ad · Second Chance", "2x Coins", "+50 Coins") only appear when a real ad SDK is present (CrazyGames / Poki builds). Standalone builds (itch.io, blog embed) hide them instead of showing fake ad buttons.
- Portal SDKs also drive gameplay start/stop signals and happy moments; the neutral build runs without any SDK.

## 9. Progression & cosmetics

- **Collection Book** tracks all 11 discovered blooms.
- **Pot skins:** Warm Terracotta (free), Dewdrop Glass Jar, Royal Golden Vase, Rooftop Sunroom (bought with coins).
- Progress is saved in the browser (`localStorage`), per device.
- Game Over extras: **Second Chance** (watch an ad to continue), **2x Coins** (watch an ad), **Share Bloom** card, and **Play Again**.

## 10. Platforms

- Web / blog embed (neutral standalone build, no SDK).
- itch.io package (`bloomies-itch.zip`).
- CrazyGames build (SDK v3 for ads and lifecycle).
- Poki build exists (SDK v2) but was archived/rejected; do not resubmit.
- Ads live **outside** the game (on the blog page via Adsterra) or via the portal SDK; never inside the game build itself.

## 11. Quick tips

- Keep the middle low and the edges for big blooms.
- Merge before dropping again; a full, mismatched pot is what kills runs.
- During the overflow countdown, one well-placed pair can save the run.
- Use Rain to clear a messy floor, Bee to finish a merge, Sunshine on your highest bloom.
