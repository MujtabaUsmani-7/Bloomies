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
 * Larger blooms are never handed out automatically: a stage is only droppable
 * once the player has grown it themselves by merging (orange Marigold and up).
 */
export function pickDropStage(rng: () => number, dropIndex: number, highestStageReached: number): number {
  const r = rng();
  // Every 15 drops the board gets a little stingier with tiny blooms.
  const pressure = Math.min(3, Math.floor(dropIndex / 15));

  let stage: number;

  // First 5 drops: strictly Seeds, Sprouts, Buds so early merges come effortlessly
  if (dropIndex < 5) {
    stage = r < 0.45 ? 0 : r < 0.8 ? 1 : 2;
  } else if (dropIndex < 14 && highestStageReached < 5) {
    // Next drops / until the player has grown a Jasmine (stage 5): slowly introduce Daisy
    stage = r < 0.3 ? 0 : r < 0.62 ? 1 : r < 0.86 ? 2 : 3;
  } else if (highestStageReached < 7) {
    // Mid-game (up to Rose): full Seed .. Marigold pool
    stage = r < 0.26 - pressure * 0.05 ? 0 : r < 0.52 - pressure * 0.05 ? 1 : r < 0.74 ? 2 : r < 0.9 ? 3 : 4;
  } else {
    // Late-game (Rose and beyond): ease off tiny Seeds so the pot stays playable
    // while chasing Sunflower, Lotus and the Golden Lotus.
    stage = r < 0.18 - pressure * 0.04 ? 0 : r < 0.44 - pressure * 0.04 ? 1 : r < 0.72 ? 2 : r < 0.9 ? 3 : 4;
  }

  // Daisy (stage 3) and below remain automatic; anything bigger must have been
  // created by the player first.
  const maxAutoStage = Math.max(3, highestStageReached);
  return Math.min(stage, maxAutoStage);
}
