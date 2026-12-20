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
 * Generates the next droppable flower stage (0..4: Seed..Marigold).
 * Early drops stay forgiving, then the pool tilts toward bigger blooms as a
 * run goes on (drop pressure), so the pot fills faster the longer you survive.
 */
export function pickDropStage(rng: () => number, dropIndex: number, highestStageReached: number): number {
  const r = rng();
  // Every 15 drops the board gets a little stingier with tiny blooms.
  const pressure = Math.min(3, Math.floor(dropIndex / 15));

  // First 5 drops: strictly Seeds, Sprouts, Buds so early merges come effortlessly
  if (dropIndex < 5) {
    if (r < 0.45) return 0;
    if (r < 0.80) return 1;
    return 2;
  }

  // Next drops / until the player has grown a Jasmine (stage 5): slowly introduce Daisy
  if (dropIndex < 14 && highestStageReached < 5) {
    if (r < 0.30) return 0;
    if (r < 0.62) return 1;
    if (r < 0.86) return 2;
    return 3;
  }

  // Mid-game (up to Rose): full Seed .. Marigold pool
  if (highestStageReached < 7) {
    if (r < 0.26 - pressure * 0.05) return 0; // Seed
    if (r < 0.52 - pressure * 0.05) return 1; // Sprout
    if (r < 0.74) return 2; // Bud
    if (r < 0.90) return 3; // Daisy
    return 4; // Marigold
  }

  // Late-game (Rose and beyond): ease off tiny Seeds so the pot stays playable
  // while chasing Sunflower, Lotus and the Golden Lotus.
  if (r < 0.18 - pressure * 0.04) return 0; // Seed
  if (r < 0.44 - pressure * 0.04) return 1; // Sprout
  if (r < 0.72) return 2; // Bud
  if (r < 0.90) return 3; // Daisy
  return 4; // Marigold
}
