// The puzzle remains parked throughout a run under the pot.
export const SAP_GOAL = 6;
export const SHELLS = 3;
export const LANE = 1.62;
export type Action = 'left' | 'right' | 'jump';
export type Outcome = 'caught' | 'patched' | 'mended' | 'skipped';
type Row = { distance: number; sap: number; blocks: number[]; passed: boolean };

export class Chase {
  distance = 0;
  lane = 0;
  x = 0;
  jumpAge = 1;
  sap = 0;
  hits = 0;
  shield: boolean;
  flash = 0;
  shine = 0;
  result: Outcome | null = null;
  rows: Row[];
  finish: number;

  constructor(mirror = false, shield = false) {
    this.shield = shield;
    // Leave a full beat to teach each turn. Every high drop sits above
    // a hurdle. Following the trail always gives a reachable route.
    const course = [
      [0],
      [-1, 0],
      [0, 1],
      [1, -1, 0],
      [1, -1, 0, 1],
      [0, 1],
      [-1, 0, 1],
      [-1, 1],
      [-1, -1, 0, 1],
      [0, 1],
      [1, -1, 0],
      [1, -1, 0, 1],
      [0, -1, 1],
      [-1, 0],
    ];
    this.rows = course.map(([sap, ...blocks], i) => ({
      distance: 9 + i * 9.5,
      sap: mirror ? -sap : sap,
      blocks: blocks.map((b) => (mirror ? -b : b)),
      passed: false,
    }));
    this.finish = this.rows.at(-1)!.distance + 6;
  }

  get height() {
    return 1.6 * Math.max(0, 1 - ((this.jumpAge - 0.39) / 0.39) ** 2);
  }
  get next() {
    return this.rows.find((r) => !r.passed);
  }
  act(action: Action) {
    if (this.result) return;
    if (action === 'jump') {
      if (this.jumpAge >= 0.78) this.jumpAge = 0;
    } else this.lane = Math.max(-1, Math.min(1, this.lane + (action === 'left' ? -1 : 1)));
  }
  advance(dt: number) {
    // Bound integration and score at the crossing, even on a slow phone.
    while (dt > 0 && !this.result) {
      const step = Math.min(dt, 1 / 90);
      dt -= step;
      this.distance += step * (6.1 + (this.distance / this.finish) * 3.3);
      this.x += Math.max(-5.2 * step, Math.min(5.2 * step, this.lane - this.x));
      this.jumpAge += step;
      this.flash = Math.max(0, this.flash - step);
      this.shine = Math.max(0, this.shine - step);
      const row = this.next;
      if (row && this.distance >= row.distance) {
        row.passed = true;
        const hurdle = row.blocks.some((b) => Math.abs(b - this.x) < 0.56);
        if (hurdle && this.height < 0.62) {
          if (this.shield) this.shield = false;
          else this.hits++;
          this.flash = 0.62;
          if (this.hits >= SHELLS) this.result = 'caught';
        } else if (Math.abs(row.sap - this.x) <= 0.5) {
          this.sap++;
          this.shine = 0.38;
        }
      }
      if (this.distance >= this.finish) this.result = this.sap >= SAP_GOAL ? 'mended' : 'patched';
    }
  }
}
