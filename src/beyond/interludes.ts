import type { Outcome } from './chase';

export type Challenge = 'chase' | 'four' | 'pond' | 'glow';
export type Interlude = {
  id: Challenge;
  bonus: boolean;
  source: HTMLCanvasElement;
};
type Board = {
  mergesThisRun: number;
  dropCount: number;
  combo: number;
};
const gaps = [32, 45, 49, 53];

// The clock and deck travel with the actual pot, including when switching modes.
// A separate RNG keeps the Daily drop queue independent of the order of events.
export class Interludes {
  private readonly order: Challenge[] = ['chase', 'four', 'pond', 'glow'];
  private previous?: Challenge;
  private index = 0;
  private lastDrops = 0;
  private lastMerges = 0;
  private drops = 0;
  private merges = 0;
  private combo = 0;
  private quiet = 0;
  private seconds = 0;
  private warmed = false;
  hold = false;
  repair: Outcome | null = null;

  constructor(private readonly random: () => number = Math.random) {
    this.shuffle();
  }

  private shuffle() {
    // Forward Fisher-Yates. On a refill the game just played is still in the
    // last slot. Exclude that slot only for the first pick, then mix it back in.
    const games = this.order;
    for (let i = 0; i < games.length - 1; i++) {
      const end = i === 0 && this.previous ? games.length - 1 : games.length;
      const j = i + Math.floor(this.random() * (end - i));
      [games[i], games[j]] = [games[j], games[i]];
    }
    this.index = 0;
  }

  get next(): Challenge {
    return this.order[this.index];
  }

  // Reward good chains without rushing a fast player straight into a game.
  get remaining() {
    const earned = Math.min(4, Math.floor(this.merges / 5)) + (this.combo >= 3 ? 2 : 0);
    return gaps[this.index] - earned - this.seconds;
  }

  get cracks() {
    // The deck advances before the first frame of the dive. Keep the cracked
    // rim visible until the worm has crossed the board.
    if (this.repair || this.previous === 'chase') return 4;
    if (this.next !== 'chase' || this.drops < 5) return 0;
    return Math.min(4, Math.max(0, 4 - Math.ceil(this.remaining)));
  }

  advance(dt: number, board: Board, blocked: boolean, warm: (id: Challenge) => void) {
    const id = this.next;
    if (board.dropCount !== this.lastDrops || board.mergesThisRun !== this.lastMerges) {
      this.quiet = 0;
      this.drops += board.dropCount - this.lastDrops;
      if (board.mergesThisRun > this.lastMerges) {
        this.merges += board.mergesThisRun - this.lastMerges;
        this.combo = Math.max(this.combo, board.combo);
      }
      this.lastDrops = board.dropCount;
      this.lastMerges = board.mergesThisRun;
    }
    if (blocked || this.drops === 0) {
      this.hold = false;
      return;
    }
    this.quiet += dt;
    if (this.quiet < 6) this.seconds += dt;
    if (!this.warmed && this.remaining <= 7) {
      // Let the rim crack again on later visits from the worm.
      if (id === 'chase') this.repair = null;
      this.warmed = true;
      warm(id);
    }
    // Always trigger off recent play. Stop new drops just long enough to let
    // the current cascade settle. Never pull a player out during overflow.
    this.hold = this.remaining <= 0 && this.drops >= 7 && this.quiet <= 2.5;
    if (!this.hold || this.quiet < 0.9) return;
    const bonus = this.combo >= 3;
    this.previous = id;
    this.index++;
    if (this.index === this.order.length) this.shuffle();
    this.drops = this.merges = this.combo = this.seconds = this.quiet = 0;
    this.hold = this.warmed = false;
    return { id, bonus };
  }
}
