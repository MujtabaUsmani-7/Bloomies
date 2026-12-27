export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatReadableDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seedStr: string): () => number {
  let a = hashString(seedStr) || 123456789;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Weighted drop pool (Seed..Marigold). Marigold is only added once the player
 * has merged one themselves; until then the first four weights are
 * re-normalized so the draw stays fair.
 */
const DROP_WEIGHTS = [0.28, 0.25, 0.22, 0.15, 0.1];

/**
 * Generates the next droppable flower stage (0..4: Seed..Marigold).
 * After a short opening sequence the pool is weighted toward smaller blooms.
 * Larger blooms are never handed out automatically: a stage is only droppable
 * once the player has grown it themselves by merging (orange Marigold and up).
 */
export function pickDropStage(rng: () => number, dropIndex: number, highestStageReached: number): number {
  const r = rng();

  if (dropIndex < 5) {
    // Opening sequence: small blooms only, so the first merges are easy.
    return r < 0.45 ? 0 : r < 0.8 ? 1 : 2;
  }

  const poolSize = highestStageReached >= 4 ? 5 : 4;
  let total = 0;
  for (let i = 0; i < poolSize; i++) total += DROP_WEIGHTS[i];

  let roll = r * total;
  for (let i = 0; i < poolSize; i++) {
    roll -= DROP_WEIGHTS[i];
    if (roll < 0) return i;
  }
  return poolSize - 1;
}

// Keep the calendar challenge's existing weighted draws. In free play, draw
// from all four basic stages immediately and avoid streaks of three or more.
export function freeDrop(highest: number, previous = -1, before = -2, rng = Math.random) {
  const pool = highest >= 4 ? 5 : 4;
  const excluded = previous === before ? previous : -1;
  const weights = DROP_WEIGHTS.slice(0, pool).map((w,i) => i === excluded ? 0 : w);
  let roll = rng() * weights.reduce((sum,w) => sum+w, 0);
  for (let i=0; i<pool; i++) if ((roll -= weights[i]) < 0) return i;
  return 0;
}

export const missions = [
  {goal:1, bonus:10}, {goal:5, bonus:15}, {goal:15, bonus:25}, {goal:30, bonus:50},
  {goal:50, bonus:60}, {goal:75, bonus:75}, {goal:100, bonus:100}
];
