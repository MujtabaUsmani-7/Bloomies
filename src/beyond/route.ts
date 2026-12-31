type Point = { x: number; z: number };
type Obstacle = Point & { r: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
// Visibility graph for the tower and arch pillars. Built only on a tap.
export function route(start: Point, goal: Point, obstacles: Obstacle[]) {
  const end = { x: goal.x, z: goal.z };
  for (const o of obstacles) {
    const d = distance(o, end);
    if (d < o.r + 0.06) {
      const angle = d ? Math.atan2(end.x - o.x, end.z - o.z) : Math.atan2(start.x - o.x, start.z - o.z);
      end.x = o.x + Math.sin(angle) * (o.r + 0.06);
      end.z = o.z + Math.cos(angle) * (o.r + 0.06);
    }
  }
  const clear = (a: Point, b: Point) =>
    obstacles.every((o) => {
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(a.x + t * dx - o.x, a.z + t * dz - o.z) >= o.r - 0.0001;
    });
  if (clear(start, end)) return [end];
  const nodes = [start, end];
  for (const o of obstacles)
    for (let i = 0; i < 12; i++) {
      const x = o.x + (o.r + 0.18) * Math.sin((i * Math.PI) / 6),
        z = o.z + (o.r + 0.18) * Math.cos((i * Math.PI) / 6);
      if (Math.hypot(x, z) < 8.8) nodes.push({ x, z });
    }
  const best = nodes.map(() => Infinity),
    prev = nodes.map(() => -1),
    seen = new Set<number>();
  best[0] = 0;
  while (true) {
    let k = -1;
    for (let i = 0; i < nodes.length; i++) if (!seen.has(i) && best[i] < (k < 0 ? Infinity : best[k])) k = i;
    if (k === 1 || k < 0) break;
    seen.add(k);
    nodes.forEach((n, i) => {
      const cost = best[k] + distance(nodes[k], n);
      if (cost < best[i] && clear(nodes[k], n)) {
        best[i] = cost;
        prev[i] = k;
      }
    });
  }
  const result = [];
  for (let k = 1; k > 0; k = prev[k]) result.unshift(nodes[k]);
  return result;
}
