export type Result = 'success' | 'miss' | 'skip';
export type Point = { x: number; z: number };
const clamp = (n: number) => Math.min(4, Math.max(-4, n));
export class Rescue {
  boat = { x: 0, z: 3.35 };
  target: Point | null = null;
  facing = 0;
  elapsed = 0;
  bump = 0;
  rescued = 0;
  readonly convoy: number[] = [];
  readonly dock = { x: 0, z: 3.76 };
  limit: number;
  result: Result | null = null;
  readonly eddies = [
    { x: -1.2, z: -1.14 },
    { x: 1.2, z: 1.1 },
  ];
  readonly sprouts = [
    { x: -2.95, z: 2.7 },
    { x: 2.95, z: 2.65 },
    { x: -3.15, z: -2.35 },
    { x: 3.1, z: -2.2 },
  ].map(({ x, z }) => ({ x, z, homeX: x, homeZ: z, saved: false }));
  constructor(shield: boolean, mirror: boolean) {
    this.limit = shield ? 25 : 20;
    if (mirror) for (const e of this.eddies) e.x *= -1;
  }
  steer(x: number, z: number) {
    if (this.result) return;
    // A tap on the sprout's face lands slightly above its pad. Snap to
    // the pad so its gentle drift cannot turn a direct tap into a miss.
    const hit = this.sprouts.find((s) => !s.saved && Math.hypot(s.x - x, s.z - 0.35 - z) < 0.94);
    this.target = hit ? { x: hit.homeX, z: hit.homeZ } : { x: clamp(x), z: clamp(z) };
  }
  advance(dt: number, axis: Point) {
    if (this.result) return;
    while (dt > 0 && !this.result) {
      const step = Math.min(dt, 1 / 60);
      dt -= step;
      this.elapsed += step;
      const b = this.boat;
      this.bump = Math.max(0, this.bump - step);
      if (axis.x || axis.z) this.target = null;
      const dx = this.target ? this.target.x - b.x : axis.x,
        dz = this.target ? this.target.z - b.z : axis.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.015) {
        const travel = Math.min(d, step * (this.bump > 0 ? 2.25 : 4.25));
        b.x = clamp(b.x + (dx * travel) / d);
        b.z = clamp(b.z + (dz * travel) / d);
        const turn = Math.atan2(-dx, -dz) - this.facing;
        this.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, step * 16);
      }
      if (!this.bump)
        for (const e of this.eddies) {
          const x = b.x - e.x,
            z = b.z - e.z;
          if (x * x + z * z < 0.62) {
            // A swirl spins you off course. A short grace period lets you steer out.
            this.bump = 1.25;
            b.x = clamp(b.x - z * 0.87);
            b.z = clamp(b.z + x * 0.87);
            break;
          }
        }
      this.sprouts.forEach((s, i) => {
        if (s.saved || this.result) return;
        s.x = s.homeX + 0.34 * Math.sin(this.elapsed * 0.85 + i * 2);
        s.z = s.homeZ + 0.26 * Math.cos(this.elapsed * 0.66 + i);
        if (Math.hypot(s.x - b.x, s.z - b.z) < 0.96) {
          s.saved = true;
          this.convoy.push(i);
          this.rescued = this.convoy.length;
        }
      });
      let lead = b;
      for (const index of this.convoy) {
        const follower = this.sprouts[index];
        const dx = follower.x - lead.x,
          dz = follower.z - lead.z;
        const gap = Math.hypot(dx, dz);
        const leash = lead === b ? 1.43 : 1.02;
        if (gap > leash || (gap > 0.001 && gap < 0.85)) {
          const spacing = gap > leash ? leash : Math.min(0.85, gap + step * 2);
          follower.x = lead.x + (dx / gap) * spacing;
          follower.z = lead.z + (dz / gap) * spacing;
        }
        lead = follower;
      }
      if (this.rescued === this.sprouts.length && Math.hypot(b.x - this.dock.x, b.z - this.dock.z) < 1)
        this.result = 'success';
      if (this.elapsed >= this.limit && !this.result) this.result = 'miss';
    }
  }
}

export class Lanterns {
  pattern: number[] = [];
  rounds = 0;
  mistakes = 0;
  index = 0;
  clock = 0;
  bright = -1;
  phase: 'watch' | 'repeat' | 'wrong' | 'lit' = 'watch';
  result: Result | null = null;
  readonly chances: number;
  constructor(shield: boolean, random = Math.random) {
    this.chances = shield ? 4 : 3;
    // Extend the same path each round. Avoid consecutive repeats that
    // can look like a single long flash, especially at low frame rates.
    for (let i = 0; i < 4; i++) {
      let pick = Math.floor(random() * (i ? 3 : 4));
      if (i && pick >= this.pattern[i - 1]) pick++;
      this.pattern.push(pick);
    }
  }
  get length() {
    return Math.min(4, this.rounds + 2);
  }
  choose(i: number) {
    if (this.phase !== 'repeat' || this.result || i < 0 || i > 3 || !Number.isInteger(i)) return;
    this.bright = i;
    this.clock = 0;
    if (i !== this.pattern[this.index]) {
      this.phase = 'wrong';
      if (++this.mistakes >= this.chances) this.result = 'miss';
    } else if (++this.index === this.length) {
      this.phase = 'lit';
      if (++this.rounds === 3) this.result = 'success';
    }
  }
  advance(dt: number) {
    if (this.result) return;
    this.clock += dt;
    if (this.phase === 'wrong' || this.phase === 'lit') {
      if (this.clock > 0.92) {
        this.clock = 0;
        this.bright = -1;
        this.index = 0;
        this.phase = 'watch';
      }
    } else if (this.phase === 'watch') {
      const beat = (this.clock - 0.58) / 0.88,
        i = Math.floor(beat);
      if (i >= this.length) {
        this.phase = 'repeat';
        this.clock = 0;
        this.bright = -1;
      } else this.bright = i >= 0 && beat - i < 0.71 ? this.pattern[i] : -1;
    } else if (this.clock > 0.29) this.bright = -1;
  }
}
