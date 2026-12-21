# Bloomies · Wild Garden

Choose Wild Garden from the title menu. Equip a pot in Pots & Shop before entering Wild. Unowned selections fall back to Warm Terracotta. Classic and Daily still treat pots as cosmetics.

Slide and release to drop, or aim with the arrow keys and press Space. Match twin blooms. Choose an upgrade by tapping a card or pressing 1, 2 or 3. Pause with P or Escape. Wild coins and two charges of each power belong to the current run. A further use costs 15 Wild coins. Only the best score, highest arena and hybrid discoveries persist, in `bloomies_wild_records_v1`. No Wild scores go to the shared sheet.

## Development

Run `npm run dev` and enter Wild Garden. These keys work only during active play in development.

| Keys | Effect |
|---|---|
| Shift+D | Draft if at least three unique cards remain |
| Shift+V | Launch a Marigold into a Daisy. Try on an empty board |
| Shift+F | Start the eight-second Fever sequence |
| Shift+P | Shatter and advance one arena below the fourth stage |

Use `npm run lint`, `node scripts/test-wild.mjs` and `npm run build:all` from the repository root.

## Files

- `src/App.tsx` and `src/game/types.ts` expose Wild as a separate component while restricting the shared leaderboard to Classic and Daily.
- `src/components/BloomiesCanvas.tsx` restores the requested 2a76c51 gameplay, including original timing on slow frames. `src/components/PotSkinsModal.tsx` labels locked pots.
- `src/wild/WildGarden.tsx`, `wild.css`, `WildHudBadges.tsx` and `DraftModal.tsx` handle controls, responsive layout, state changes, badges and card selection.
- `src/wild/run.ts` manages the phase machine, contact processing, run economy, teardown and local records. `render.ts` draws the scene and zoom. `arenas.ts` defines compound walls, wind and circle bounds.
- `modifiers.ts`, `vinesAndHybrids.ts` and `supernovaFever.ts` implement the cards, constraints, mutation recipes and final action sequence. `wildConfig.ts` holds tuning values.
- `scripts/test-wild.mjs` exercises Matter.js and renders React markup in memory with existing dependencies.

## Tuning

The first Marigold unlocks a draft. Score drafts start at 1,500 points. Each score interval grows by 750 points with a 45-second minimum between normal drafts. Shattering gives an immediate draft. All six cards are unique. Four selections exhaust the available three-card hands. At drop ten a Meteor can also be a Black Rose.

Wild radii use 80% of the standard sizes up to 92 pixels. The stages use 1, 1.22, 1.42 and 1.62 times the logical width. Two Golden Lotuses start Fever. Swipe or tap golden orbs to raise the multiplier and hit pests to defend it. The bottom 48% clears at the end. Stage four stays endless and adds one to the run score multiplier after each further finale.

Exact defaults from `src/wild/wildConfig.ts` follow. Durations are milliseconds, flower indices are zero-based and distances are in world pixels.

```ts
export const W = {
  widths: [1, 1.22, 1.42, 1.62], floor: 578, spawnY: 56, wall: 16, overlap: 10,
  rim: [128, 140, 146, 154], shallowRim: 196, dangerOffset: 12,
  gravity: 1.48, dtMax: 50, step: 1000 / 60, speed: 17, bounce: .32, woodBounce: .14, wallFriction: 1, rebound: .3,
  friction: .26, air: .008, density: .0018, dropMs: 600, overflow: 3000, recovery: 1.8, newborn: 1150,
  // Leave room for two final blooms even in the shallow planter.
  radiusScale: .8, maxRadius: 92, bodyCap: 160, particleCap: 160, shatter: 1600,
  spawnPadding: 4, gravityScale: .001,
  windCycle: 9000, windWarning: 1500, windDuration: 1800, windStrength: .34,
  handSize: 3, draftScore: 1500, draftStep: 750, draftCooldown: 45000, discovery: 4,
  pinball: 1.35, bounceBonus: 6, bumperCooldown: 450, minBounce: 2.4,
  meteorSpeed: 7, splitKick: 3, meteorEvery: 5, meteorDensity: 5, splitDepth: 1, miniRadius: 11, sap: 3,
  curseEvery: 10, cursePoints: 100, curseCoins: 5, magnetGap: 40, magnetForce: .00025,
  magnetGrace: 1500, vineGap: 34, vineTime: 3000, vineCap: 6, vineBreak: 90,
  vineStiffness: .009, vineDamping: .08, vineLength: .79,
  mutationSpeed: 10, mutationCooldown: 6000, hybridRadius: 28, anchorCap: .001, anchor: .00005,
  chompMs: 4000, chomps: 3, chompReach: 52, chompCoins: 3,
  arm: 600, blastRange: 145, blastCap: 4, blastSpeed: 9,
  fanLife: 10000, fanReach: 155, fanForce: .00022, fanCoins: 6,
  fever: 8000, slow: .2, wave: 470, pestSpeed: 95, orbGravity: 295,
  multipliers: [1, 2, 5, 10], orbPoints: 100, feverCoins: 25, clearFraction: .48,
  shockMs: 750, hitStop: 45, trailMs: 150, trailCap: 36, feverCap: 32, endlessStep: 1,
  powers: 2, rainCap: 5, coinPerMerge: 1, refill: 15, toastMs: 1550,
} as const;
```

## Verification

TypeScript, automated regressions and all builds passed. The test covers seeded drops, bounds, vine removal, actual Golden Lotus collision, phase locks, repeated finales, hybrid effects, draft cooldowns, local saves, cleanup and static React markup. Offscreen canvas checks covered glass, golden, mutation and Fever. ZIP contents matched the generated files. The itch build retains the original config and omits portal SDK tags. The other two targets retain their existing SDK tags. Production has no Wild debug bindings or application debug logs. Matter.js retains its library logging function.

The canvas, flowers, daily RNG, renderer and leaderboard modal match 2a76c51. Current endpoint safeguards, deployment settings, ad gating and build scripts are unchanged. Vite warns about future configuration loading and the runtime font stylesheet. The packaged stylesheet exists.

Chrome checks covered the desktop title, Classic and Daily selection, leaderboard modal, Wild draft, Fever and the next arena. The standalone game was also tested in 320×568 and 390×844 portrait frames and a 640×360 landscape frame. Rain, pause and restart were exercised in the small portrait frame. Automated pointer tests cover cancelled gestures, scaled aiming and Fever swipes. A physical touchscreen and device haptics remain unverified.
