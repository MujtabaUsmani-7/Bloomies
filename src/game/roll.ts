import Matter from 'matter-js';

// Matter approximates a small circle with very few edges, then scales up its
// polygon inertia. Use the same round contact surface even on the smallest seed.
export function rollingBloom(
  x: number,
  y: number,
  radius: number,
  options: Matter.IChamferableBodyDefinition,
) {
  const body = Matter.Bodies.polygon(x, y, 36, radius, {
    frictionStatic: 0.32,
    ...options,
  });
  body.circleRadius = radius;
  Matter.Body.setInertia(body, 0.58 * body.mass * radius * radius);
  return body;
}

// Apply rolling resistance only to a supported bloom. A wall should never
// slow a falling seed, and a descending bloom must still roll down a slope.
export function settleBlooms(engine: Matter.Engine, dt: number) {
  for (const pair of engine.pairs.list) {
    if (!pair.isActive || pair.isSensor) continue;
    const { normal, parentA, parentB } = pair.collision;
    if (Math.abs(normal.y) < 0.94) continue;
    const top = normal.y < 0 ? parentA : parentB;
    if (!top.circleRadius || top.isStatic || Math.abs(top.velocity.y) > 0.75) continue;
    const speed = Math.abs(top.velocity.x);
    if (speed > 3.5) continue;
    const flat = parentA.isStatic || parentB.isStatic;
    const rest =
      flat &&
      Math.abs(normal.x) < 0.025 &&
      speed < 0.16 &&
      Math.abs(top.angularVelocity * top.circleRadius) < 0.32;
    const damping = rest ? 0 : Math.pow(speed < 0.38 ? 0.72 : 0.9, dt / (1000 / 60));
    Matter.Body.setVelocity(top, { x: top.velocity.x * damping, y: top.velocity.y });
    Matter.Body.setAngularVelocity(top, top.angularVelocity * damping);
  }
}

export function inheritRoll(body: Matter.Body, a: Matter.Body, b: Matter.Body) {
  // Keep some of the incoming spin and the tangential motion of a glancing hit.
  const dx = a.position.x - b.position.x,
    dy = a.position.y - b.position.y;
  const cross = dx * (a.velocity.y - b.velocity.y) - dy * (a.velocity.x - b.velocity.x);
  const spin = (a.angularVelocity + b.angularVelocity) * 0.32 + cross / (8 * body.circleRadius! ** 2);
  Matter.Body.setAngularVelocity(body, Math.max(-0.12, Math.min(0.12, spin)));
}
