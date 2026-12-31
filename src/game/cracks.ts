import type { Outcome } from '../beyond/chase';

type Fissure = [x: number, y: number, width: number][];
// A dark tapered void, a glazed lip and a recessed face. Each branch ends
// in a point so the glaze appears to flake away from the split.
export function fissure(c: CanvasRenderingContext2D, points: Fissure, gold = false, glass = false) {
  const path = new Path2D();
  for (const side of [-1, 1]) {
    for (let i = 0; i < points.length; i++) {
      const j = side === -1 ? i : points.length - 1 - i;
      const [x, y, w] = points[j],
        a = points[Math.max(0, j - 1)],
        b = points[Math.min(points.length - 1, j + 1)];
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const radius = w * 0.5 * side;
      const dx = x + Math.sin(angle) * radius,
        dy = y - Math.cos(angle) * radius;
      if (!i && side === -1) path.moveTo(dx, dy);
      else path.lineTo(dx, dy);
    }
  }
  path.closePath();
  c.save();
  c.translate(1, 1.3);
  c.fillStyle = glass ? '#ffffff' : '#fff0c0';
  c.fill(path);
  c.translate(-1.8, -2);
  c.fillStyle = gold ? '#955527' : glass ? '#6b648e' : '#a24939';
  c.fill(path);
  c.translate(0.8, 0.7);
  c.fillStyle = gold ? '#ffda56' : glass ? '#433855' : '#422439';
  c.fill(path);
  c.restore();
}
const main: Fissure = [
  [0, 0, 8],
  [5, 6, 5],
  [2, 10, 2.8],
  [11, 15, 5],
  [9, 19, 1.6],
  [17, 26, 0],
];
const branches: Fissure[] = [
  [
    [4, 7, 3.4],
    [-6, 13, 2],
    [-11, 11, 1.5],
    [-20, 19, 0],
  ],
  [
    [10, 15, 2.9],
    [21, 11, 1.8],
    [25, 13, 0.8],
    [39, 5, 0],
  ],
  [
    [3, 10, 2],
    [1, 17, 1],
    [-5, 22, 0],
  ],
  [
    [22, 11, 1.5],
    [26, 7, 0.8],
    [26, 3, 0],
  ],
];
const faults = [
  [178, 600, 0, 1],
  [0, 406, Math.PI / 2, -1],
  [420, 324, -Math.PI / 2, 1],
  [246, 600, 0, -1],
];
export function drawCracks(
  ctx: CanvasRenderingContext2D,
  count: number,
  outcome: Outcome | null,
  time: number,
) {
  if (!count) return;
  const mended = outcome === 'mended';
  ctx.save();
  for (const [x, y, rotation, mirror] of faults.slice(0, count)) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.scale(mirror, -1);
    const depth = rotation ? 18 : 24;
    ctx.beginPath();
    ctx.rect(-45, 0, 90, depth);
    ctx.clip();
    // Actual missing chunk at the outer edge, with two distinct broken faces.
    ctx.fillStyle = mended ? '#fcbe31' : '#602c39';
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(-6, 5);
    ctx.lineTo(-2, 4);
    ctx.lineTo(3, 9);
    ctx.lineTo(12, 0);
    ctx.fill();
    ctx.fillStyle = mended ? '#fff5b6' : '#ffbf89';
    ctx.beginPath();
    ctx.moveTo(4, 7);
    ctx.lineTo(12, 0);
    ctx.lineTo(15, 0);
    ctx.lineTo(8, 7);
    ctx.fill();
    for (const branch of branches) fissure(ctx, branch, mended);
    fissure(ctx, main, mended);
    if (!mended) {
      for (const [a, b, n] of [
        [-8, 5, 2.3],
        [16, 7, 1.9],
        [-16, 10, 1.4],
        [18, 16, 1.2],
        [-3, 12, 1.4],
      ]) {
        ctx.fillStyle = '#713237';
        ctx.beginPath();
        ctx.moveTo(a, b);
        ctx.lineTo(a + n, b + n);
        ctx.lineTo(a + n * 1.9, b - 0.7);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  if (!outcome && count >= 2) {
    // A pair of eyes peeks out before the worm breaks through.
    ctx.translate(213, 602);
    ctx.fillStyle = '#492134';
    ctx.beginPath();
    ctx.moveTo(-37, 0);
    ctx.lineTo(-25, -15);
    ctx.lineTo(-18, -12);
    ctx.lineTo(-6, -22);
    ctx.lineTo(7, -16);
    ctx.lineTo(18, -24);
    ctx.lineTo(29, -11);
    ctx.lineTo(34, 0);
    ctx.fill();
    ctx.fillStyle = '#ad3e65';
    ctx.beginPath();
    ctx.ellipse(0, 0, 25, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const d of [-1, 1]) {
      ctx.fillStyle = '#fff8d9';
      ctx.beginPath();
      ctx.arc(d * 10, -12, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#391f3c';
      ctx.beginPath();
      ctx.arc(d * 10 + Math.sin(time * 0.003) * 3, -14, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
