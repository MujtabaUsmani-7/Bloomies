export type WildPhase = 'playing' | 'draft' | 'supernova_fever' | 'pot_shatter' | 'gameover';

// Distances are world pixels, times are milliseconds. Stages on blooms are zero-based.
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

export type Point = {x:number; y:number};
export const clamp = (n:number, lo:number, hi:number) => Math.min(hi,Math.max(lo,n));
export const dist = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.y-b.y);
