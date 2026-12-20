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
 * After a short opening sequence, each of the five droppable tiers is equally
 * likely (20%), classic fruit-merge style. Larger blooms are never handed out
 * automatically: a stage is only droppable once the player has grown it
 * themselves by merging (orange Marigold and up).
 */
export function pickDropStage(rng: () => number, dropIndex: number, highestStageReached: number): number {
  const r = rng();

  let stage: number;
  if (dropIndex < 5) {
    // Opening sequence: small blooms only, so the first merges are easy.
    stage = r < 0.45 ? 0 : r < 0.8 ? 1 : 2;
  } else {
    // Classic rules: uniform 1-in-5 draw across the five spawnable tiers.
    stage = Math.floor(r * 5);
  }

  // Daisy (stage 3) and below remain automatic; anything bigger must have been
  // created by the player first.
  const maxAutoStage = Math.max(3, highestStageReached);
  return Math.min(stage, maxAutoStage);
}
